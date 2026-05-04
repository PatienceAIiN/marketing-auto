const agentService = require('../services/agent.service');

let agentQueue = null;

function initAgentWorker(queue) {
  agentQueue = queue;

  queue.process('run_agent_loop', async (job) => {
    console.log('[AgentWorker] Starting agent loop job:', job.id);
    try {
      const result = await agentService.runAgentLoop();
      console.log('[AgentWorker] Agent loop completed:', result);
      return result;
    } catch (err) {
      console.error('[AgentWorker] Agent loop failed:', err.message);
      throw err;
    }
  });

  queue.on('completed', (job, result) => {
    console.log(`[AgentWorker] Job ${job.id} completed`);
  });

  queue.on('failed', (job, err) => {
    console.error(`[AgentWorker] Job ${job.id} failed:`, err.message);
  });

  queue.on('error', (err) => {
    console.error('[AgentWorker] Queue error:', err.message);
  });

  console.log('[AgentWorker] Agent worker initialized');
}

async function scheduleAgentRun(delayMs = 0) {
  if (!agentQueue) {
    throw new Error('Agent worker not initialized');
  }

  return agentQueue.add('run_agent_loop', {}, {
    delay: delayMs,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
  });
}

module.exports = { initAgentWorker, scheduleAgentRun };
