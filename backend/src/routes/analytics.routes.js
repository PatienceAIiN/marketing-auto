const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, error } = require('../utils/response');

// GET /api/analytics/overview
router.get('/overview', authenticate, async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    const intervalMap = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '1y': '1 year' };
    const interval = intervalMap[period] || '30 days';

    const [leads, emails, tasks, revenue] = await Promise.all([
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '${interval}') as in_period,
          COUNT(*) FILTER (WHERE stage = 'won') as won,
          COUNT(*) FILTER (WHERE is_hot = TRUE) as hot,
          ROUND(AVG(score), 1) as avg_score,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '${interval}' AND created_at < NOW() - INTERVAL '${interval}' * 2) as prev_period
        FROM leads
      `),
      query(`
        SELECT
          COUNT(*) as total_sent,
          COUNT(*) FILTER (WHERE status = 'opened') as total_opened,
          COUNT(*) FILTER (WHERE status = 'clicked') as total_clicked,
          ROUND(
            CASE WHEN COUNT(*) FILTER (WHERE status IN ('sent','opened','clicked')) > 0
            THEN COUNT(*) FILTER (WHERE status = 'opened')::numeric /
                 COUNT(*) FILTER (WHERE status IN ('sent','opened','clicked')) * 100
            ELSE 0 END, 1
          ) as open_rate,
          ROUND(
            CASE WHEN COUNT(*) FILTER (WHERE status IN ('sent','opened','clicked')) > 0
            THEN COUNT(*) FILTER (WHERE status = 'clicked')::numeric /
                 COUNT(*) FILTER (WHERE status IN ('sent','opened','clicked')) * 100
            ELSE 0 END, 1
          ) as click_rate
        FROM emails
        WHERE created_at >= NOW() - INTERVAL '${interval}'
      `),
      query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'completed') as completed,
          COUNT(*) FILTER (WHERE status = 'failed') as failed,
          COUNT(*) FILTER (WHERE ai_generated = TRUE) as ai_generated
        FROM tasks
        WHERE created_at >= NOW() - INTERVAL '${interval}'
      `),
      query(`
        SELECT COUNT(*) as closed_deals FROM leads WHERE stage = 'won' AND created_at >= NOW() - INTERVAL '${interval}'
      `),
    ]);

    return success(res, {
      period,
      leads: leads.rows[0],
      emails: emails.rows[0],
      tasks: tasks.rows[0],
      closedDeals: revenue.rows[0].closed_deals,
    });
  } catch (err) {
    return error(res, 'Failed to fetch overview analytics', 500, err.message);
  }
});

// GET /api/analytics/leads
router.get('/leads', authenticate, async (req, res) => {
  try {
    const [stageDistribution, scoreDistribution, sourceBreakdown, timeline] = await Promise.all([
      query(`
        SELECT stage, COUNT(*) as count, ROUND(AVG(score), 1) as avg_score
        FROM leads GROUP BY stage ORDER BY count DESC
      `),
      query(`
        SELECT
          CASE
            WHEN score >= 80 THEN 'Hot (80-100)'
            WHEN score >= 60 THEN 'Warm (60-79)'
            WHEN score >= 40 THEN 'Cool (40-59)'
            ELSE 'Cold (0-39)'
          END as range,
          COUNT(*) as count
        FROM leads GROUP BY 1 ORDER BY 1
      `),
      query(`
        SELECT source, COUNT(*) as count
        FROM leads
        WHERE source IS NOT NULL
        GROUP BY source ORDER BY count DESC LIMIT 10
      `),
      query(`
        SELECT
          date_trunc('day', created_at) as date,
          COUNT(*) as new_leads,
          COUNT(*) FILTER (WHERE is_hot = TRUE) as hot_leads
        FROM leads
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY 1 ORDER BY 1
      `),
    ]);

    return success(res, {
      stageDistribution: stageDistribution.rows,
      scoreDistribution: scoreDistribution.rows,
      sourceBreakdown: sourceBreakdown.rows,
      timeline: timeline.rows,
    });
  } catch (err) {
    return error(res, 'Failed to fetch lead analytics', 500, err.message);
  }
});

// GET /api/analytics/campaigns
router.get('/campaigns', authenticate, async (req, res) => {
  try {
    const [performance, emailMetrics] = await Promise.all([
      query(`
        SELECT
          name,
          status,
          (stats->>'sent')::integer as sent,
          (stats->>'opened')::integer as opened,
          (stats->>'clicked')::integer as clicked,
          (stats->>'replied')::integer as replied,
          CASE WHEN (stats->>'sent')::integer > 0
            THEN ROUND((stats->>'opened')::numeric / (stats->>'sent')::integer * 100, 1)
            ELSE 0
          END as open_rate
        FROM campaigns
        ORDER BY created_at DESC
        LIMIT 20
      `),
      query(`
        SELECT
          date_trunc('day', created_at) as date,
          COUNT(*) FILTER (WHERE status = 'sent') as sent,
          COUNT(*) FILTER (WHERE status = 'opened') as opened,
          COUNT(*) FILTER (WHERE status = 'clicked') as clicked
        FROM emails
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY 1 ORDER BY 1
      `),
    ]);

    return success(res, {
      campaignPerformance: performance.rows,
      emailMetrics: emailMetrics.rows,
    });
  } catch (err) {
    return error(res, 'Failed to fetch campaign analytics', 500, err.message);
  }
});

// GET /api/analytics/agent
router.get('/agent', authenticate, async (req, res) => {
  try {
    const [taskStats, memoryStats, actionBreakdown] = await Promise.all([
      query(`
        SELECT
          COUNT(*) as total_created,
          COUNT(*) FILTER (WHERE status = 'completed') as completed,
          COUNT(*) FILTER (WHERE status = 'failed') as failed,
          COUNT(*) FILTER (WHERE status = 'pending_approval') as pending,
          ROUND(
            CASE WHEN COUNT(*) > 0
            THEN COUNT(*) FILTER (WHERE status = 'completed')::numeric / COUNT(*) * 100
            ELSE 0 END, 1
          ) as success_rate
        FROM tasks WHERE ai_generated = TRUE
      `),
      query(`SELECT COUNT(*) as memory_entries, AVG(importance) as avg_importance FROM agent_memory`),
      query(`
        SELECT
          agent_action->>'type' as action_type,
          COUNT(*) as count
        FROM tasks
        WHERE ai_generated = TRUE AND agent_action IS NOT NULL AND agent_action != '{}'
        GROUP BY 1
        ORDER BY 2 DESC
      `),
    ]);

    return success(res, {
      taskStats: taskStats.rows[0],
      memoryStats: memoryStats.rows[0],
      actionBreakdown: actionBreakdown.rows,
    });
  } catch (err) {
    return error(res, 'Failed to fetch agent analytics', 500, err.message);
  }
});

module.exports = router;
