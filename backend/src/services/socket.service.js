let io = null;

function init(socketIo) {
  io = socketIo;
}

function getIo() {
  return io;
}

function emit(event, data) {
  if (io) {
    io.emit(event, { ...data, timestamp: new Date().toISOString() });
  }
}

// alias used by website scanner and other services
const emitToAll = emit;

function emitToRoom(room, event, data) {
  if (io) {
    io.to(room).emit(event, { ...data, timestamp: new Date().toISOString() });
  }
}

function emitNewTask(task) {
  emit('new_task', { task });
}

function emitTaskUpdated(task) {
  emit('task_updated', { task });
}

function emitNewNotification(notification) {
  emit('new_notification', { notification });
}

function emitHotLeadDetected(lead) {
  emit('hot_lead_detected', { lead });
}

function emitHumanTakeoverRequested(conversation, reason) {
  emit('human_takeover_requested', { conversation, reason });
}

function emitAgentStep(step, data) {
  emit('agent_step', { step, ...data });
}

function emitActivityLog(log) {
  emit('activity_log', { log });
}

function emitStatsUpdated(stats) {
  emit('stats_updated', { stats });
}

function emitEmailSent(email) {
  emit('email_sent', { email });
}

function emitAgentStatus(status) {
  emit('agent_status', { status });
}

function emitLeadUpdate(lead) {
  emit('lead_updated', { lead });
}

function emitCampaignUpdate(campaign) {
  emit('campaign_updated', { campaign });
}

module.exports = {
  init,
  getIo,
  emit,
  emitToAll,
  emitToRoom,
  emitNewTask,
  emitTaskUpdated,
  emitNewNotification,
  emitHotLeadDetected,
  emitHumanTakeoverRequested,
  emitAgentStep,
  emitActivityLog,
  emitStatsUpdated,
  emitEmailSent,
  emitAgentStatus,
  emitLeadUpdate,
  emitCampaignUpdate,
};
