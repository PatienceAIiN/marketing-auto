const { query } = require('../db/pool');

async function logActivity({
  entityType = null,
  entityId = null,
  action,
  actorType = 'system',
  actorId = null,
  details = {},
  ipAddress = null,
  userAgent = null,
  level = 'info',
}) {
  try {
    await query(
      `INSERT INTO activity_logs
        (entity_type, entity_id, action, actor_type, actor_id, details, ip_address, user_agent, level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [entityType, entityId, action, actorType, actorId, JSON.stringify(details), ipAddress, userAgent, level]
    );
  } catch (err) {
    console.error('Failed to log activity:', err.message);
  }
}

function requestLogger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
    }
  });

  next();
}

module.exports = { logActivity, requestLogger };
