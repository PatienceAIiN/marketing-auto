const { query } = require('../db/pool');
const aiService = require('./ai.service');
const emailService = require('./email.service');
const socketService = require('./socket.service');
const leadService = require('./lead.service');
const { logActivity } = require('../middleware/logger.middleware');

let agentRunning = false;
let agentCurrentStep = null;
let agentLastRunAt = null;
let agentNextRunAt = null;

async function getAgentSettings() {
  const { rows } = await query(`SELECT key, value FROM settings WHERE category = 'agent'`);
  const settings = {};
  rows.forEach(r => { settings[r.key] = r.value; });
  return {
    enabled: settings.enabled === 'true',
    mode: settings.mode || 'supervised',
    goal: settings.goal || 'Generate and nurture leads',
    runIntervalMinutes: parseInt(settings.run_interval_minutes) || 60,
    maxTasksPerRun: parseInt(settings.max_tasks_per_run) || 10,
    autoScoreLeads: settings.auto_score_leads === 'true',
    hotLeadThreshold: parseInt(settings.hot_lead_threshold) || 75,
  };
}

async function getAgentMemory() {
  const { rows } = await query(`
    SELECT key, value FROM agent_memory
    WHERE (expires_at IS NULL OR expires_at > NOW())
    ORDER BY importance DESC
    LIMIT 20
  `);
  const memory = {};
  rows.forEach(r => {
    try {
      memory[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value;
    } catch {
      memory[r.key] = r.value;
    }
  });
  return memory;
}

async function updateAgentMemory(key, value, category = 'general', importance = 5) {
  await query(
    `INSERT INTO agent_memory (key, value, category, importance)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (key) DO UPDATE SET value = $2, category = $3, importance = $4, updated_at = NOW()`,
    [key, JSON.stringify(value), category, importance]
  );
}

async function getCurrentStats() {
  const [leadsStats, emailStats, taskStats] = await Promise.all([
    query(`
      SELECT
        COUNT(*) as total_leads,
        COUNT(*) FILTER (WHERE is_hot = TRUE) as hot_leads,
        AVG(score) as avg_score,
        COUNT(*) FILTER (WHERE stage = 'won') as won_leads,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') as new_last_7_days
      FROM leads
    `),
    query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'sent' AND created_at >= NOW() - INTERVAL '7 days') as sent_last_7_days,
        COUNT(*) FILTER (WHERE status = 'opened') as total_opened,
        COUNT(*) FILTER (WHERE status = 'clicked') as total_clicked,
        COUNT(*) FILTER (WHERE status = 'replied') as total_replied
      FROM emails
    `),
    query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'pending_approval') as pending_approval,
        COUNT(*) FILTER (WHERE status = 'completed' AND created_at >= NOW() - INTERVAL '7 days') as completed_last_7_days,
        COUNT(*) FILTER (WHERE status = 'failed') as failed
      FROM tasks
    `),
  ]);

  return {
    leads: leadsStats.rows[0],
    emails: emailStats.rows[0],
    tasks: taskStats.rows[0],
  };
}

async function createTask(action, settings) {
  const status = settings.mode === 'autonomous' && action.auto_execute
    ? 'approved'
    : 'pending_approval';

  const { rows } = await query(
    `INSERT INTO tasks
      (title, description, type, status, priority, ai_generated, agent_action, due_at)
     VALUES ($1, $2, $3, $4, $5, TRUE, $6, NOW() + INTERVAL '24 hours')
     RETURNING *`,
    [
      action.title,
      action.description,
      action.type,
      status,
      action.priority || 'medium',
      JSON.stringify(action),
    ]
  );

  const task = rows[0];
  socketService.emitNewTask(task);

  if (status === 'pending_approval') {
    await leadService.createNotification({
      title: 'Task Requires Approval',
      message: `AI created task: "${action.title}"`,
      type: 'task',
      metadata: { task_id: task.id },
      actionUrl: `/tasks/${task.id}`,
    });
  }

  return task;
}

async function executeAction(task, action) {
  await query(
    `UPDATE tasks SET status = 'executing', started_at = NOW() WHERE id = $1`,
    [task.id]
  );
  socketService.emitTaskUpdated({ ...task, status: 'executing' });

  try {
    let result = {};

    switch (action.type) {
      case 'send_email': {
        const leadId = action.target?.id || action.parameters?.lead_id;
        if (leadId) {
          const { rows: leadRows } = await query('SELECT * FROM leads WHERE id = $1', [leadId]);
          const lead = leadRows[0];
          if (lead) {
            const emailContent = await aiService.generateContent('email', {
              lead,
              goal: action.description,
              type: 'outreach',
            });

            await emailService.sendEmail({
              to: lead.email,
              subject: `Follow-up from ${action.parameters?.company_name || 'Our Team'}`,
              bodyHtml: `<p>${emailContent}</p>`,
              leadId: lead.id,
            });

            await query(
              `UPDATE leads SET last_contacted_at = NOW() WHERE id = $1`,
              [leadId]
            );

            result = { email_sent: true, to: lead.email };
          }
        }
        break;
      }

      case 'follow_up': {
        const followUpLeads = await leadService.getLeadsNeedingFollowUp(3);
        let emailsSent = 0;

        for (const lead of followUpLeads.slice(0, 5)) {
          try {
            const emailContent = await aiService.generateReply([], 'Following up on our previous conversation', {
              first_name: lead.first_name,
              company: lead.company,
              stage: lead.stage,
            });

            await emailService.sendEmail({
              to: lead.email,
              subject: emailContent.subject || 'Quick follow-up',
              bodyHtml: `<p>${emailContent.body || emailContent}</p>`,
              leadId: lead.id,
            });

            await query(
              `UPDATE leads SET last_contacted_at = NOW() WHERE id = $1`,
              [lead.id]
            );

            emailsSent++;
          } catch (err) {
            console.error(`Failed to send follow-up to ${lead.email}:`, err.message);
          }
        }

        result = { emails_sent: emailsSent, leads_processed: followUpLeads.length };
        break;
      }

      case 'score_lead': {
        const leadId = action.target?.id || action.parameters?.lead_id;
        if (leadId) {
          const updatedLead = await leadService.updateLeadScore(
            leadId,
            action.parameters?.adjustment || 10,
            'Agent scoring action'
          );
          result = { lead_scored: true, new_score: updatedLead?.score };
        }
        break;
      }

      case 'create_campaign': {
        const campaignContent = await aiService.generateEmailCampaign(
          action.description,
          action.parameters?.target_audience || {},
          action.parameters?.tone || 'professional'
        );

        const { rows: campRows } = await query(
          `INSERT INTO campaigns (name, description, type, status, content, ai_generated)
           VALUES ($1, $2, 'email', 'draft', $3, TRUE) RETURNING *`,
          [action.title, action.description, JSON.stringify(campaignContent)]
        );

        result = { campaign_created: true, campaign_id: campRows[0].id };
        socketService.emitCampaignUpdate(campRows[0]);
        break;
      }

      case 'qualify_lead': {
        const leadId = action.target?.id || action.parameters?.lead_id;
        if (leadId) {
          const updatedLead = await leadService.transitionLeadStage(
            leadId,
            action.parameters?.new_stage || 'qualified',
            'Agent qualification'
          );
          result = { lead_qualified: true, new_stage: updatedLead?.stage };
        }
        break;
      }

      default:
        result = { executed: true, action_type: action.type };
    }

    await query(
      `UPDATE tasks SET status = 'completed', completed_at = NOW(), result = $1 WHERE id = $2`,
      [JSON.stringify(result), task.id]
    );

    socketService.emitTaskUpdated({ ...task, status: 'completed', result });
    return { success: true, result };

  } catch (err) {
    await query(
      `UPDATE tasks SET status = 'failed', result = $1 WHERE id = $2`,
      [JSON.stringify({ error: err.message }), task.id]
    );

    socketService.emitTaskUpdated({ ...task, status: 'failed' });
    return { success: false, error: err.message };
  }
}

async function runAgentLoop() {
  if (agentRunning) {
    console.log('Agent already running, skipping...');
    return;
  }

  const settings = await getAgentSettings();
  if (!settings.enabled) {
    console.log('Agent is disabled, skipping...');
    return;
  }

  agentRunning = true;
  agentLastRunAt = new Date();
  const runId = require('uuid').v4();

  await query(`UPDATE system_config SET value = 'true' WHERE key = 'agent_running'`);
  socketService.emitAgentStatus({ running: true, step: 'starting', runId });

  try {
    // STEP 1: READ goal
    agentCurrentStep = 'read_goal';
    socketService.emitAgentStep('READ_GOAL', { message: 'Reading primary goal from database' });

    const goal = settings.goal;
    await logActivity({ action: 'AGENT_LOOP_START', actorType: 'ai_agent', details: { goal, runId }, level: 'info' });

    // STEP 2: FETCH memory
    agentCurrentStep = 'fetch_memory';
    socketService.emitAgentStep('FETCH_MEMORY', { message: 'Retrieving agent memory and context' });

    const memory = await getAgentMemory();

    // STEP 3: GET current stats
    agentCurrentStep = 'analyze_stats';
    socketService.emitAgentStep('ANALYZE_STATS', { message: 'Analyzing current business metrics' });

    const currentStats = await getCurrentStats();

    // STEP 4: PLAN actions
    agentCurrentStep = 'plan_actions';
    socketService.emitAgentStep('PLAN_ACTIONS', { message: 'Planning next best actions with AI' });

    let plannedActions;
    try {
      plannedActions = await aiService.planAgentActions(goal, memory, currentStats, {
        mode: settings.mode,
        maxTasks: settings.maxTasksPerRun,
      });
    } catch (err) {
      console.error('AI planning failed:', err.message);
      plannedActions = [];
    }

    const actionsToExecute = plannedActions.slice(0, settings.maxTasksPerRun);

    // STEP 5: GENERATE content & SCORE quality
    const processedActions = [];
    for (const action of actionsToExecute) {
      agentCurrentStep = 'generate_content';
      socketService.emitAgentStep('GENERATE_CONTENT', { message: `Generating content for: ${action.title}`, action });

      let attempts = 0;
      let qualityScore = 0;
      let finalAction = action;

      while (attempts < 3 && qualityScore < 70) {
        attempts++;

        if (action.type === 'send_email' || action.type === 'follow_up' || action.type === 'create_campaign') {
          try {
            const scoreResult = await aiService.scoreContent(
              JSON.stringify(action),
              { relevance: true, clarity: true, persuasiveness: true, personalization: true }
            );
            qualityScore = scoreResult.score;

            if (qualityScore < 70 && attempts < 3) {
              socketService.emitAgentStep('RETRY_GENERATION', {
                message: `Quality score ${qualityScore}/100, retrying (attempt ${attempts}/3)`,
                action: action.title,
              });
              continue;
            }
          } catch {
            qualityScore = 75; // Default if scoring fails
          }
        } else {
          qualityScore = 80; // Non-content actions don't need scoring
        }

        break;
      }

      finalAction.quality_score = qualityScore;
      processedActions.push(finalAction);
    }

    // STEP 6: CREATE tasks
    agentCurrentStep = 'create_tasks';
    socketService.emitAgentStep('CREATE_TASKS', { message: `Creating ${processedActions.length} tasks`, count: processedActions.length });

    const createdTasks = [];
    for (const action of processedActions) {
      const task = await createTask(action, settings);
      createdTasks.push(task);
    }

    // STEP 7: EMIT socket events
    agentCurrentStep = 'emit_events';
    socketService.emitAgentStep('EMIT_EVENTS', { message: 'Broadcasting real-time updates', tasks_created: createdTasks.length });
    socketService.emitStatsUpdated(await getCurrentStats());

    // STEP 8: EXECUTE approved tasks (autonomous mode)
    agentCurrentStep = 'execute_tasks';
    const executionResults = [];

    if (settings.mode === 'autonomous') {
      socketService.emitAgentStep('EXECUTE_TASKS', { message: 'Executing approved tasks autonomously' });

      for (const task of createdTasks.filter(t => t.status === 'approved')) {
        const action = task.agent_action;
        const result = await executeAction(task, action);
        executionResults.push({ task_id: task.id, ...result });
      }
    } else {
      socketService.emitAgentStep('AWAITING_APPROVAL', { message: 'Tasks created, awaiting human approval', pending: createdTasks.length });
    }

    // STEP 9: EVALUATE outcome
    agentCurrentStep = 'evaluate_outcome';
    socketService.emitAgentStep('EVALUATE_OUTCOME', { message: 'Evaluating action outcomes and learning' });

    let evaluation = { success: true, score: 80, lessons_learned: [] };
    if (executionResults.length > 0) {
      try {
        evaluation = await aiService.evaluateOutcome(
          { actions: processedActions, mode: settings.mode },
          executionResults,
          `Achieve: ${goal}`
        );
      } catch (err) {
        console.error('Evaluation failed:', err.message);
      }
    }

    // STEP 10: UPDATE memory and LOG
    agentCurrentStep = 'update_memory';
    socketService.emitAgentStep('UPDATE_MEMORY', { message: 'Updating agent memory with new insights' });

    await updateAgentMemory('last_run_summary', {
      run_id: runId,
      ran_at: new Date().toISOString(),
      actions_planned: plannedActions.length,
      tasks_created: createdTasks.length,
      tasks_executed: executionResults.length,
      evaluation_score: evaluation.score,
    }, 'state', 8);

    if (evaluation.memory_updates) {
      for (const [key, value] of Object.entries(evaluation.memory_updates)) {
        await updateAgentMemory(`learned_${key}`, value, 'learning', 7);
      }
    }

    await query(
      `UPDATE agent_memory SET value = jsonb_set(COALESCE(value, '{}'), '{total_runs}',
       COALESCE((value->>'total_runs')::integer + 1, 1)::text::jsonb)
       WHERE key = 'performance_metrics'`
    );

    const finalStats = await getCurrentStats();
    socketService.emitAgentStep('COMPLETE', {
      message: 'Agent loop completed successfully',
      tasks_created: createdTasks.length,
      tasks_executed: executionResults.length,
      evaluation_score: evaluation.score,
    });

    socketService.emitAgentStatus({ running: false, step: 'idle', lastRunAt: agentLastRunAt });
    socketService.emitStatsUpdated(finalStats);

    await logActivity({
      action: 'AGENT_LOOP_COMPLETE',
      actorType: 'ai_agent',
      details: {
        run_id: runId,
        actions_planned: plannedActions.length,
        tasks_created: createdTasks.length,
        tasks_executed: executionResults.length,
        evaluation_score: evaluation.score,
      },
      level: 'info',
    });

    return {
      runId,
      actionsPlanned: plannedActions.length,
      tasksCreated: createdTasks.length,
      tasksExecuted: executionResults.length,
      evaluationScore: evaluation.score,
    };

  } catch (err) {
    console.error('Agent loop error:', err);

    socketService.emitAgentStep('ERROR', { message: `Agent error: ${err.message}`, error: err.message });
    socketService.emitAgentStatus({ running: false, step: 'error', error: err.message });

    await logActivity({
      action: 'AGENT_LOOP_ERROR',
      actorType: 'ai_agent',
      details: { error: err.message, step: agentCurrentStep },
      level: 'error',
    });

    await leadService.createNotification({
      title: 'Agent Error',
      message: `Agent encountered an error: ${err.message}`,
      type: 'error',
      metadata: { error: err.message, step: agentCurrentStep },
    });

    throw err;

  } finally {
    agentRunning = false;
    agentCurrentStep = null;
    await query(`UPDATE system_config SET value = 'false' WHERE key = 'agent_running'`);
  }
}

async function stopAgent() {
  agentRunning = false;
  agentCurrentStep = null;
  await query(`UPDATE system_config SET value = 'false' WHERE key = 'agent_running'`);
  socketService.emitAgentStatus({ running: false, step: 'stopped' });
}

function getAgentState() {
  return {
    running: agentRunning,
    currentStep: agentCurrentStep,
    lastRunAt: agentLastRunAt,
    nextRunAt: agentNextRunAt,
  };
}

module.exports = {
  runAgentLoop,
  stopAgent,
  getAgentState,
  getAgentSettings,
  getAgentMemory,
  updateAgentMemory,
  executeAction,
  createTask,
};
