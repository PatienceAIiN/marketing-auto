const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth.middleware');
const { success, error } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const agentService = require('../services/agent.service');

// GET /api/agent/status
router.get('/status', authenticate, async (req, res) => {
  try {
    const state = agentService.getAgentState();
    const settings = await agentService.getAgentSettings();
    const memory = await agentService.getAgentMemory();

    return success(res, { state, settings, memorySize: Object.keys(memory).length });
  } catch (err) {
    return error(res, 'Failed to get agent status', 500, err.message);
  }
});

// POST /api/agent/trigger
router.post('/trigger', authenticate, async (req, res) => {
  try {
    const state = agentService.getAgentState();
    if (state.running) {
      return error(res, 'Agent is already running', 409);
    }

    // Start agent loop asynchronously
    agentService.runAgentLoop().catch(err => {
      console.error('Agent loop failed:', err);
    });

    await logActivity({
      action: 'AGENT_MANUALLY_TRIGGERED',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, { triggered: true, message: 'Agent loop started' });
  } catch (err) {
    return error(res, 'Failed to trigger agent', 500, err.message);
  }
});

// POST /api/agent/stop
router.post('/stop', authenticate, async (req, res) => {
  try {
    await agentService.stopAgent();

    await logActivity({
      action: 'AGENT_STOPPED',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, { stopped: true }, 'Agent stopped');
  } catch (err) {
    return error(res, 'Failed to stop agent', 500, err.message);
  }
});

// GET /api/agent/memory
router.get('/memory', authenticate, async (req, res) => {
  try {
    const memory = await agentService.getAgentMemory();
    return success(res, memory);
  } catch (err) {
    return error(res, 'Failed to get agent memory', 500, err.message);
  }
});

// PUT /api/agent/config
router.put('/config', authenticate, async (req, res) => {
  try {
    const { goal, mode, runIntervalMinutes, maxTasksPerRun } = req.body;
    const { query } = require('../db/pool');

    const updates = [];
    if (goal !== undefined) {
      await query(`UPDATE settings SET value = $1 WHERE category = 'agent' AND key = 'goal'`, [goal]);
      updates.push('goal');
    }
    if (mode !== undefined) {
      await query(`UPDATE settings SET value = $1 WHERE category = 'agent' AND key = 'mode'`, [mode]);
      updates.push('mode');
    }
    if (runIntervalMinutes !== undefined) {
      await query(`UPDATE settings SET value = $1 WHERE category = 'agent' AND key = 'run_interval_minutes'`, [runIntervalMinutes.toString()]);
      updates.push('run_interval_minutes');
    }
    if (maxTasksPerRun !== undefined) {
      await query(`UPDATE settings SET value = $1 WHERE category = 'agent' AND key = 'max_tasks_per_run'`, [maxTasksPerRun.toString()]);
      updates.push('max_tasks_per_run');
    }

    await logActivity({
      action: 'AGENT_CONFIG_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { updated: updates },
    });

    return success(res, { updated: updates }, 'Agent configuration updated');
  } catch (err) {
    return error(res, 'Failed to update agent config', 500, err.message);
  }
});

module.exports = router;
