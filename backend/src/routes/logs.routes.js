const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, notFound, error, paginated } = require('../utils/response');

// GET /api/logs
router.get('/', authenticate, async (req, res) => {
  try {
    const { level, entityType, actorType, search, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    const params = [];
    let whereConditions = ['1=1'];

    if (level) { params.push(level); whereConditions.push(`level = $${params.length}`); }
    if (entityType) { params.push(entityType); whereConditions.push(`entity_type = $${params.length}`); }
    if (actorType) { params.push(actorType); whereConditions.push(`actor_type = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      whereConditions.push(`(action ILIKE $${params.length} OR details::text ILIKE $${params.length})`);
    }

    params.push(parseInt(limit), offset);

    const { rows } = await query(`
      SELECT
        al.*,
        COALESCE(u.full_name, al.actor_type) as actor_name
      FROM activity_logs al
      LEFT JOIN users u ON u.id::text = al.actor_id::text
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY al.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) FROM activity_logs WHERE ${whereConditions.join(' AND ')}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].count),
      pages: Math.ceil(countRows[0].count / parseInt(limit)),
    });
  } catch (err) {
    return error(res, 'Failed to fetch logs', 500, err.message);
  }
});

// GET /api/logs/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT al.*, u.full_name as actor_name FROM activity_logs al
       LEFT JOIN users u ON u.id::text = al.actor_id::text WHERE al.id = $1`,
      [req.params.id]
    );

    if (rows.length === 0) return notFound(res, 'Log entry not found');
    return success(res, rows[0]);
  } catch (err) {
    return error(res, 'Failed to fetch log', 500, err.message);
  }
});

// GET /api/logs/stats/summary
router.get('/stats/summary', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        level,
        COUNT(*) as count,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours') as last_24h,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') as last_7d
      FROM activity_logs
      GROUP BY level
    `);

    const { rows: topActions } = await query(`
      SELECT action, COUNT(*) as count
      FROM activity_logs
      WHERE created_at >= NOW() - INTERVAL '7 days'
      GROUP BY action
      ORDER BY count DESC
      LIMIT 10
    `);

    return success(res, { byLevel: rows, topActions });
  } catch (err) {
    return error(res, 'Failed to fetch log stats', 500, err.message);
  }
});

module.exports = router;
