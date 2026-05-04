const agentService = require('../services/agent.service');
const { query } = require('../db/pool');

function initTaskWorker(queue) {
  queue.process('execute_task', async (job) => {
    const { taskId } = job.data;
    console.log(`[TaskWorker] Executing task: ${taskId}`);

    const { rows } = await query('SELECT * FROM tasks WHERE id = $1', [taskId]);
    if (rows.length === 0) throw new Error(`Task ${taskId} not found`);

    const task = rows[0];
    if (!['approved'].includes(task.status)) {
      throw new Error(`Task ${taskId} is not in approved status: ${task.status}`);
    }

    const action = task.agent_action || {};
    const result = await agentService.executeAction(task, action);
    return result;
  });

  queue.process('bulk_execute', async (job) => {
    const { taskIds } = job.data;
    const results = [];

    for (const taskId of taskIds) {
      try {
        const { rows } = await query('SELECT * FROM tasks WHERE id = $1', [taskId]);
        if (rows.length > 0 && rows[0].status === 'approved') {
          const result = await agentService.executeAction(rows[0], rows[0].agent_action || {});
          results.push({ taskId, ...result });
        }
      } catch (err) {
        results.push({ taskId, success: false, error: err.message });
      }
    }

    return results;
  });

  queue.on('completed', (job) => {
    console.log(`[TaskWorker] Job ${job.id} completed`);
  });

  queue.on('failed', (job, err) => {
    console.error(`[TaskWorker] Job ${job.id} failed:`, err.message);
  });

  console.log('[TaskWorker] Task worker initialized');
}

module.exports = { initTaskWorker };
