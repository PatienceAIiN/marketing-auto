const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { testConnection, query } = require('../db/pool');
const aiService = require('../services/ai.service');
const emailService = require('../services/email.service');
const { hashPassword } = require('../utils/crypto');
const { success, badRequest, error } = require('../utils/response');

// GET /api/setup/status
router.get('/status', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT key, value FROM system_config WHERE key IN ('initialized', 'version', 'setup_completed_at')`
    );
    const config = {};
    rows.forEach(r => { config[r.key] = r.value; });

    return success(res, {
      initialized: config.initialized === 'true',
      version: config.version || '1.0.0',
      setupCompletedAt: config.setup_completed_at,
    });
  } catch (err) {
    // If DB not connected yet, return not initialized
    return success(res, { initialized: false, version: '1.0.0' });
  }
});

// POST /api/setup/test-db
router.post('/test-db', async (req, res) => {
  try {
    const { databaseUrl } = req.body;

    if (!databaseUrl) {
      return badRequest(res, 'Database URL is required');
    }

    // Temporarily test the connection
    const { Pool } = require('pg');
    const testPool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('neon.tech') ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 10000,
    });

    try {
      const client = await testPool.connect();
      const result = await client.query('SELECT 1 as connected, version() as db_version');
      client.release();
      await testPool.end();

      return success(res, {
        connected: true,
        version: result.rows[0].db_version,
      }, 'Database connection successful');
    } catch (dbErr) {
      await testPool.end().catch(() => {});
      return error(res, `Database connection failed: ${dbErr.message}`, 400);
    }
  } catch (err) {
    return error(res, `Test failed: ${err.message}`, 500);
  }
});

// POST /api/setup/test-ai
router.post('/test-ai', async (req, res) => {
  try {
    const { apiKey, model } = req.body;

    if (!apiKey) {
      return badRequest(res, 'API key is required');
    }

    const connected = await aiService.testConnection(apiKey, model || 'anthropic/claude-3-haiku');

    if (connected) {
      return success(res, { connected: true, model: model || 'anthropic/claude-3-haiku' }, 'AI connection successful');
    } else {
      return error(res, 'AI connection test failed - unexpected response', 400);
    }
  } catch (err) {
    return error(res, `AI connection failed: ${err.message}`, 400);
  }
});

// POST /api/setup/test-email
router.post('/test-email', async (req, res) => {
  try {
    const { host, port, user, pass, secure, testTo } = req.body;

    if (!host || !user || !pass || !testTo) {
      return badRequest(res, 'SMTP host, username, password, and test recipient are required');
    }

    await emailService.sendTestEmail({ host, port, user, pass, secure }, testTo);

    return success(res, { sent: true, sentTo: testTo }, `Test email sent to ${testTo}`);
  } catch (err) {
    return error(res, `Email test failed: ${err.message}`, 400);
  }
});

// POST /api/setup/initialize
router.post('/initialize',
  body('adminEmail').isEmail(),
  body('adminPassword').isLength({ min: 8 }),
  body('adminName').notEmpty(),
  body('companyName').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return badRequest(res, 'Validation failed', errors.array());
    }

    try {
      // Check if already initialized
      const { rows: configRows } = await query(
        `SELECT value FROM system_config WHERE key = 'initialized'`
      );

      if (configRows[0]?.value === 'true') {
        return error(res, 'System is already initialized', 409);
      }

      const {
        adminEmail,
        adminPassword,
        adminName,
        companyName,
        openrouterApiKey,
        aiModel,
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        smtpSecure,
        fromEmail,
        agentGoal,
        agentMode,
      } = req.body;

      // Create admin user
      const passwordHash = await hashPassword(adminPassword);
      await query(
        `INSERT INTO users (email, password_hash, full_name, role)
         VALUES ($1, $2, $3, 'admin')
         ON CONFLICT (email) DO UPDATE SET password_hash = $2, full_name = $3`,
        [adminEmail, passwordHash, adminName]
      );

      // Save settings
      const settingsToUpdate = [
        ['ai', 'openrouter_api_key', openrouterApiKey || ''],
        ['ai', 'model', aiModel || 'anthropic/claude-3-haiku'],
        ['email', 'smtp_host', smtpHost || ''],
        ['email', 'smtp_port', smtpPort || '587'],
        ['email', 'smtp_user', smtpUser || ''],
        ['email', 'smtp_pass', smtpPass || ''],
        ['email', 'smtp_secure', smtpSecure ? 'true' : 'false'],
        ['email', 'from_email', fromEmail || smtpUser || ''],
        ['email', 'from_name', companyName],
        ['business', 'company_name', companyName],
        ['agent', 'goal', agentGoal || 'Generate qualified leads and close deals through AI-driven outreach'],
        ['agent', 'mode', agentMode || 'supervised'],
        ['notifications', 'alert_email', adminEmail],
      ];

      for (const [category, key, value] of settingsToUpdate) {
        await query(
          `UPDATE settings SET value = $1 WHERE category = $2 AND key = $3`,
          [value, category, key]
        );
      }

      // Mark system as initialized
      await query(
        `UPDATE system_config SET value = 'true' WHERE key = 'initialized'`
      );
      await query(
        `UPDATE system_config SET value = $1 WHERE key = 'setup_completed_at'`,
        [new Date().toISOString()]
      );

      return success(res, {
        initialized: true,
        adminEmail,
        message: 'NEXUS initialized successfully',
      }, 'Setup completed successfully');

    } catch (err) {
      console.error('Setup initialization error:', err);
      return error(res, `Initialization failed: ${err.message}`, 500);
    }
  }
);

module.exports = router;
