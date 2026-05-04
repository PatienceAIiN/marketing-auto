const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, error, paginated } = require('../utils/response');

// GET /api/notifications
router.get('/', authenticate, async (req, res) => {
  try {
    const { unreadOnly, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    let whereClause = 'WHERE user_id = $1';
    const params = [req.user.id];

    if (unreadOnly === 'true') {
      whereClause += ' AND is_read = FALSE';
    }

    params.push(parseInt(limit), offset);

    const { rows } = await query(`
      SELECT * FROM notifications
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*), COUNT(*) FILTER (WHERE is_read = FALSE) as unread FROM notifications WHERE user_id = $1`,
      [req.user.id]
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].count),
      unread: parseInt(countRows[0].unread),
    });
  } catch (err) {
    return error(res, 'Failed to fetch notifications', 500, err.message);
  }
});

// PUT /api/notifications/:id/read
router.put('/:id/read', authenticate, async (req, res) => {
  try {
    await query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    return success(res, null, 'Notification marked as read');
  } catch (err) {
    return error(res, 'Failed to update notification', 500, err.message);
  }
});

// PUT /api/notifications/read-all
router.put('/read-all/mark', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE RETURNING id`,
      [req.user.id]
    );
    return success(res, { updated: rows.length }, `Marked ${rows.length} notifications as read`);
  } catch (err) {
    return error(res, 'Failed to mark all as read', 500, err.message);
  }
});

// DELETE /api/notifications/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    await query(
      `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    return success(res, null, 'Notification deleted');
  } catch (err) {
    return error(res, 'Failed to delete notification', 500, err.message);
  }
});

module.exports = router;
