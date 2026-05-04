require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const cron = require('node-cron');

// Import services and middleware
const socketService = require('./services/socket.service');
const agentService = require('./services/agent.service');
const { requestLogger } = require('./middleware/logger.middleware');
const { defaultLimiter, authLimiter } = require('./middleware/rateLimit.middleware');

// Import routes
const setupRoutes = require('./routes/setup.routes');
const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const tasksRoutes = require('./routes/tasks.routes');
const leadsRoutes = require('./routes/leads.routes');
const campaignsRoutes = require('./routes/campaigns.routes');
const conversationsRoutes = require('./routes/conversations.routes');
const emailsRoutes = require('./routes/emails.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const settingsRoutes = require('./routes/settings.routes');
const logsRoutes = require('./routes/logs.routes');
const notificationsRoutes = require('./routes/notifications.routes');
const agentRoutes = require('./routes/agent.routes');
const templatesRoutes = require('./routes/templates.routes');
const websiteRoutes = require('./routes/website.routes');

const app = express();
const server = http.createServer(app);

// CORS configuration
const corsOptions = {
  origin: process.env.FRONTEND_URL || ['http://localhost:4200', 'http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
};

// Socket.IO setup
const io = new Server(server, {
  path: '/socket.io',
  cors: corsOptions,
  transports: ['websocket', 'polling'],
});

socketService.init(io);

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);

  socket.on('join_room', (room) => {
    socket.join(room);
    console.log(`[Socket.IO] ${socket.id} joined room: ${room}`);
  });

  socket.on('leave_room', (room) => {
    socket.leave(room);
  });

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id} - ${reason}`);
  });

  socket.on('error', (err) => {
    console.error('[Socket.IO] Socket error:', err);
  });

  // Send current agent status on connect
  const agentState = agentService.getAgentState();
  socket.emit('agent_status', { status: agentState, timestamp: new Date().toISOString() });
});

// Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(requestLogger);
app.use(defaultLimiter);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'NEXUS API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API Routes
app.use('/api/setup', setupRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/campaigns', campaignsRoutes);
app.use('/api/conversations', conversationsRoutes);
app.use('/api/emails', emailsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/templates', templatesRoutes);
app.use('/api/website', websiteRoutes);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    timestamp: new Date().toISOString(),
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    timestamp: new Date().toISOString(),
  });
});

// Initialize Bull queues (only if Redis is available)
let agentQueue, emailQueue, taskQueue;

async function initQueues() {
  try {
    const Bull = require('bull');
    const redisUrl = process.env.REDIS_URL;
    let bullRedis;
    if (redisUrl && redisUrl.startsWith('rediss://')) {
      // Upstash / TLS Redis — parse URL and set tls option
      const parsed = new URL(redisUrl);
      bullRedis = {
        host: parsed.hostname,
        port: parseInt(parsed.port) || 6379,
        password: decodeURIComponent(parsed.password),
        tls: { rejectUnauthorized: false },
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      };
    } else if (redisUrl) {
      const parsed = new URL(redisUrl);
      bullRedis = {
        host: parsed.hostname,
        port: parseInt(parsed.port) || 6379,
        password: decodeURIComponent(parsed.password) || undefined,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      };
    } else {
      bullRedis = {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      };
    }

    agentQueue = new Bull('nexus-agent', { redis: bullRedis });
    emailQueue = new Bull('nexus-email', { redis: bullRedis });
    taskQueue  = new Bull('nexus-task',  { redis: bullRedis });

    const { initAgentWorker } = require('./workers/agent.worker');
    const { initEmailWorker } = require('./workers/email.worker');
    const { initTaskWorker } = require('./workers/task.worker');

    initAgentWorker(agentQueue);
    initEmailWorker(emailQueue);
    initTaskWorker(taskQueue);

    console.log('✅ Bull queues initialized');
    return true;
  } catch (err) {
    console.warn('⚠️  Bull/Redis not available, running without queue workers:', err.message);
    return false;
  }
}

// Cron job for agent loop
async function setupAgentCron() {
  try {
    const { query } = require('./db/pool');
    const { rows } = await query(
      `SELECT value FROM settings WHERE category = 'agent' AND key = 'run_interval_minutes'`
    );
    const intervalMinutes = parseInt(rows[0]?.value) || 60;

    // Default: run every hour
    const cronExpression = `0 */${intervalMinutes >= 60 ? 1 : Math.max(1, intervalMinutes)} * * *`;

    cron.schedule(cronExpression, async () => {
      console.log('[Cron] Triggering scheduled agent loop...');
      try {
        const state = agentService.getAgentState();
        if (!state.running) {
          agentService.runAgentLoop().catch(err => {
            console.error('[Cron] Agent loop error:', err.message);
          });
        }
      } catch (err) {
        console.error('[Cron] Failed to trigger agent:', err.message);
      }
    });

    console.log(`✅ Agent cron scheduled (every ${intervalMinutes} minutes)`);
  } catch (err) {
    console.warn('⚠️  Could not set up agent cron:', err.message);
  }
}

// Scheduled email processor (every 5 minutes)
cron.schedule('*/5 * * * *', async () => {
  try {
    const emailService = require('./services/email.service');
    await emailService.processScheduledEmails();
  } catch (err) {
    // Silently fail if DB not ready
  }
});

// Start server
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, async () => {
  console.log('');
  console.log('╔═══════════════════════════════════════╗');
  console.log('║        NEXUS AI Business OS           ║');
  console.log('║        Backend API Server             ║');
  console.log('╚═══════════════════════════════════════╝');
  console.log(`🚀 Server running on http://${HOST}:${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`📡 Socket.IO enabled at /socket.io`);
  console.log('');

  // Initialize queues
  await initQueues();

  // Setup agent cron
  await setupAgentCron();

  console.log('✅ NEXUS is ready!');
  console.log('');
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  if (agentQueue) await agentQueue.close();
  if (emailQueue) await emailQueue.close();
  if (taskQueue) await taskQueue.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

module.exports = { app, server, io };
