const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, error } = require('../utils/response');
const agentService = require('../services/agent.service');

// GET /api/dashboard/stats
router.get('/stats', authenticate, async (req, res) => {
  try {
    const [leadsStats, emailStats, taskStats, campaignStats] = await Promise.all([
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE is_hot = TRUE) as hot,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') as new_this_month,
          COUNT(*) FILTER (WHERE stage = 'won') as won,
          ROUND(AVG(score), 1) as avg_score
        FROM leads
      `),
      query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'sent') as total_sent,
          COUNT(*) FILTER (WHERE status = 'opened') as total_opened,
          COUNT(*) FILTER (WHERE status = 'clicked') as total_clicked,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days' AND status = 'sent') as sent_this_week,
          ROUND(
            CASE WHEN COUNT(*) FILTER (WHERE status = 'sent') > 0
            THEN COUNT(*) FILTER (WHERE status = 'opened')::numeric / COUNT(*) FILTER (WHERE status = 'sent') * 100
            ELSE 0 END, 1
          ) as open_rate
        FROM emails
      `),
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'pending_approval') as pending_approval,
          COUNT(*) FILTER (WHERE status = 'completed' AND created_at >= NOW() - INTERVAL '7 days') as completed_this_week,
          COUNT(*) FILTER (WHERE status = 'failed') as failed
        FROM tasks
      `),
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'running') as running,
          COUNT(*) FILTER (WHERE status = 'completed') as completed
        FROM campaigns
      `),
    ]);

    const agentState = agentService.getAgentState();

    return success(res, {
      leads: leadsStats.rows[0],
      emails: emailStats.rows[0],
      tasks: taskStats.rows[0],
      campaigns: campaignStats.rows[0],
      agent: agentState,
    });
  } catch (err) {
    return error(res, 'Failed to fetch dashboard stats', 500, err.message);
  }
});

// GET /api/dashboard/activity
router.get('/activity', authenticate, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;

    const { rows } = await query(`
      SELECT
        al.*,
        COALESCE(u.full_name, 'System') as actor_name
      FROM activity_logs al
      LEFT JOIN users u ON u.id = al.actor_id::uuid
      ORDER BY al.created_at DESC
      LIMIT $1
    `, [limit]);

    return success(res, rows);
  } catch (err) {
    return error(res, 'Failed to fetch activity', 500, err.message);
  }
});

// GET /api/dashboard/agent-status
router.get('/agent-status', authenticate, async (req, res) => {
  try {
    const agentState = agentService.getAgentState();
    const agentSettings = await agentService.getAgentSettings();
    const memory = await agentService.getAgentMemory();

    const { rows: recentTasks } = await query(`
      SELECT id, title, status, priority, created_at
      FROM tasks
      WHERE ai_generated = TRUE
      ORDER BY created_at DESC
      LIMIT 5
    `);

    return success(res, {
      state: agentState,
      settings: agentSettings,
      recentTasks,
      lastSummary: memory.last_run_summary || null,
    });
  } catch (err) {
    return error(res, 'Failed to fetch agent status', 500, err.message);
  }
});

// GET /api/dashboard/funnel
router.get('/funnel', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT stage, COUNT(*) as count, AVG(score) as avg_score
      FROM leads
      GROUP BY stage
      ORDER BY
        CASE stage
          WHEN 'new' THEN 1
          WHEN 'contacted' THEN 2
          WHEN 'qualified' THEN 3
          WHEN 'proposal' THEN 4
          WHEN 'negotiation' THEN 5
          WHEN 'won' THEN 6
          WHEN 'lost' THEN 7
        END
    `);

    return success(res, rows);
  } catch (err) {
    return error(res, 'Failed to fetch funnel data', 500, err.message);
  }
});

module.exports = router;
