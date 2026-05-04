const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, notFound, error, paginated } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const socketService = require('../services/socket.service');
const agentService = require('../services/agent.service');

// GET /api/tasks
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, priority, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (status) {
      params.push(status);
      whereClause += ` AND t.status = $${params.length}`;
    }

    if (priority) {
      params.push(priority);
      whereClause += ` AND t.priority = $${params.length}`;
    }

    params.push(limit, offset);

    const { rows } = await query(`
      SELECT
        t.*,
        u.full_name as assigned_to_name,
        l.first_name || ' ' || COALESCE(l.last_name, '') as lead_name,
        l.email as lead_email
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assigned_to
      LEFT JOIN leads l ON l.id = t.related_lead_id
      ${whereClause}
      ORDER BY
        CASE t.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
        t.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) as total FROM tasks t ${whereClause}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].total),
      pages: Math.ceil(countRows[0].total / limit),
    });
  } catch (err) {
    return error(res, 'Failed to fetch tasks', 500, err.message);
  }
});

// GET /api/tasks/board
router.get('/board', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        t.*,
        u.full_name as assigned_to_name,
        l.first_name || ' ' || COALESCE(l.last_name, '') as lead_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assigned_to
      LEFT JOIN leads l ON l.id = t.related_lead_id
      ORDER BY t.position ASC, t.created_at DESC
    `);

    // Group by status
    const board = {
      pending_approval: [],
      approved: [],
      executing: [],
      completed: [],
      failed: [],
    };

    rows.forEach(task => {
      if (board[task.status]) {
        board[task.status].push(task);
      }
    });

    return success(res, board);
  } catch (err) {
    return error(res, 'Failed to fetch board', 500, err.message);
  }
});

// GET /api/tasks/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT t.*, u.full_name as assigned_to_name, l.email as lead_email
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assigned_to
      LEFT JOIN leads l ON l.id = t.related_lead_id
      WHERE t.id = $1
    `, [req.params.id]);

    if (rows.length === 0) return notFound(res, 'Task not found');
    return success(res, rows[0]);
  } catch (err) {
    return error(res, 'Failed to fetch task', 500, err.message);
  }
});

// POST /api/tasks
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, type, priority, assignedTo, relatedLeadId, relatedCampaignId, dueAt } = req.body;

    if (!title) return badRequest(res, 'Title is required');

    const { rows } = await query(
      `INSERT INTO tasks (title, description, type, priority, assigned_to, related_lead_id, related_campaign_id, due_at, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'approved') RETURNING *`,
      [title, description, type || 'general', priority || 'medium', assignedTo || null, relatedLeadId || null, relatedCampaignId || null, dueAt || null]
    );

    const task = rows[0];
    socketService.emitNewTask(task);

    await logActivity({
      entityType: 'task',
      entityId: task.id,
      action: 'TASK_CREATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { title, priority },
    });

    return created(res, task);
  } catch (err) {
    return error(res, 'Failed to create task', 500, err.message);
  }
});

// PUT /api/tasks/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { title, description, status, priority, assignedTo, dueAt } = req.body;
    const { rows: existing } = await query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);

    if (existing.length === 0) return notFound(res, 'Task not found');

    const { rows } = await query(
      `UPDATE tasks SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        status = COALESCE($3, status),
        priority = COALESCE($4, priority),
        assigned_to = COALESCE($5, assigned_to),
        due_at = COALESCE($6, due_at),
        updated_at = NOW()
       WHERE id = $7 RETURNING *`,
      [title, description, status, priority, assignedTo, dueAt, req.params.id]
    );

    const task = rows[0];
    socketService.emitTaskUpdated(task);

    await logActivity({
      entityType: 'task',
      entityId: task.id,
      action: 'TASK_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { changes: req.body },
    });

    return success(res, task);
  } catch (err) {
    return error(res, 'Failed to update task', 500, err.message);
  }
});

// POST /api/tasks/:id/approve
router.post('/:id/approve', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      UPDATE tasks SET
        status = 'approved',
        approved_by = $1,
        approved_at = NOW(),
        updated_at = NOW()
      WHERE id = $2 AND status = 'pending_approval'
      RETURNING *
    `, [req.user.id, req.params.id]);

    if (rows.length === 0) {
      return notFound(res, 'Task not found or not in pending_approval status');
    }

    const task = rows[0];
    socketService.emitTaskUpdated(task);

    await logActivity({
      entityType: 'task',
      entityId: task.id,
      action: 'TASK_APPROVED',
      actorType: 'user',
      actorId: req.user.id,
    });

    // If task should be auto-executed
    if (req.body.executeNow) {
      const action = task.agent_action;
      agentService.executeAction(task, action).catch(err => {
        console.error('Task execution error:', err);
      });
    }

    return success(res, task, 'Task approved');
  } catch (err) {
    return error(res, 'Failed to approve task', 500, err.message);
  }
});

// POST /api/tasks/:id/reject
router.post('/:id/reject', authenticate, async (req, res) => {
  try {
    const { reason } = req.body;

    const { rows } = await query(`
      UPDATE tasks SET
        status = 'cancelled',
        metadata = jsonb_set(COALESCE(metadata, '{}'), '{rejection_reason}', $1::jsonb),
        updated_at = NOW()
      WHERE id = $2 AND status = 'pending_approval'
      RETURNING *
    `, [JSON.stringify(reason || 'Rejected by user'), req.params.id]);

    if (rows.length === 0) return notFound(res, 'Task not found or not pending approval');

    const task = rows[0];
    socketService.emitTaskUpdated(task);

    await logActivity({
      entityType: 'task',
      entityId: task.id,
      action: 'TASK_REJECTED',
      actorType: 'user',
      actorId: req.user.id,
      details: { reason },
    });

    return success(res, task, 'Task rejected');
  } catch (err) {
    return error(res, 'Failed to reject task', 500, err.message);
  }
});

// POST /api/tasks/bulk
router.post('/bulk', authenticate, async (req, res) => {
  try {
    const { action, taskIds } = req.body;

    if (!action || !taskIds || !Array.isArray(taskIds)) {
      return badRequest(res, 'action and taskIds array are required');
    }

    let updateQuery = '';
    const results = [];

    for (const taskId of taskIds) {
      switch (action) {
        case 'approve':
          await query(
            `UPDATE tasks SET status = 'approved', approved_by = $1, approved_at = NOW() WHERE id = $2 AND status = 'pending_approval'`,
            [req.user.id, taskId]
          );
          break;
        case 'reject':
          await query(
            `UPDATE tasks SET status = 'cancelled' WHERE id = $1 AND status = 'pending_approval'`,
            [taskId]
          );
          break;
        case 'delete':
          await query(`DELETE FROM tasks WHERE id = $1`, [taskId]);
          break;
        default:
          return badRequest(res, `Unknown action: ${action}`);
      }
      results.push(taskId);
    }

    await logActivity({
      action: `BULK_TASK_${action.toUpperCase()}`,
      actorType: 'user',
      actorId: req.user.id,
      details: { taskIds, action },
    });

    return success(res, { processed: results.length }, `Bulk ${action} completed`);
  } catch (err) {
    return error(res, 'Bulk action failed', 500, err.message);
  }
});

// DELETE /api/tasks/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query('DELETE FROM tasks WHERE id = $1 RETURNING id', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Task not found');
    return success(res, null, 'Task deleted');
  } catch (err) {
    return error(res, 'Failed to delete task', 500, err.message);
  }
});

module.exports = router;
