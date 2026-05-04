const { query } = require('../db/pool');
const socketService = require('./socket.service');
const { logActivity } = require('../middleware/logger.middleware');

async function getLeadById(id) {
  const { rows } = await query('SELECT * FROM leads WHERE id = $1', [id]);
  return rows[0] || null;
}

async function updateLeadScore(leadId, adjustment, reason) {
  const lead = await getLeadById(leadId);
  if (!lead) return null;

  const newScore = Math.max(0, Math.min(100, lead.score + adjustment));

  const { rows } = await query(
    `UPDATE leads SET score = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [newScore, leadId]
  );

  const updatedLead = rows[0];

  // Check if lead became hot
  const { rows: settingsRows } = await query(
    `SELECT value FROM settings WHERE category = 'agent' AND key = 'hot_lead_threshold'`
  );
  const threshold = parseInt(settingsRows[0]?.value) || 75;

  if (newScore >= threshold && !lead.is_hot) {
    await query(
      `UPDATE leads SET is_hot = TRUE WHERE id = $1`,
      [leadId]
    );
    updatedLead.is_hot = true;

    socketService.emitHotLeadDetected(updatedLead);

    await createNotification({
      title: 'Hot Lead Detected!',
      message: `${updatedLead.first_name} ${updatedLead.last_name} from ${updatedLead.company} has reached a score of ${newScore}`,
      type: 'lead',
      metadata: { lead_id: leadId, score: newScore },
    });

    await logActivity({
      entityType: 'lead',
      entityId: leadId,
      action: 'HOT_LEAD_DETECTED',
      actorType: 'ai_agent',
      details: { new_score: newScore, threshold, reason },
    });
  }

  await logActivity({
    entityType: 'lead',
    entityId: leadId,
    action: 'SCORE_UPDATED',
    actorType: 'ai_agent',
    details: { old_score: lead.score, new_score: newScore, adjustment, reason },
  });

  socketService.emitLeadUpdate(updatedLead);
  return updatedLead;
}

async function transitionLeadStage(leadId, newStage, reason) {
  const stages = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
  const lead = await getLeadById(leadId);
  if (!lead) return null;

  const oldStageIndex = stages.indexOf(lead.stage);
  const newStageIndex = stages.indexOf(newStage);

  if (newStageIndex === -1) {
    throw new Error(`Invalid stage: ${newStage}`);
  }

  const { rows } = await query(
    `UPDATE leads SET stage = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [newStage, leadId]
  );

  const updatedLead = rows[0];

  // Score adjustments based on stage transitions
  const scoreAdjustments = {
    contacted: 5,
    qualified: 15,
    proposal: 20,
    negotiation: 10,
    won: 25,
    lost: -30,
  };

  if (scoreAdjustments[newStage] && oldStageIndex < newStageIndex) {
    await updateLeadScore(leadId, scoreAdjustments[newStage], `Stage transition to ${newStage}`);
  }

  await logActivity({
    entityType: 'lead',
    entityId: leadId,
    action: 'STAGE_TRANSITION',
    actorType: 'ai_agent',
    details: { old_stage: lead.stage, new_stage: newStage, reason },
  });

  socketService.emitLeadUpdate(updatedLead);
  return updatedLead;
}

async function scoreLeadFromActivity(leadId, activityType) {
  const scoreMap = {
    email_opened: 10,
    email_clicked: 15,
    email_replied: 25,
    meeting_attended: 30,
    website_visit: 5,
    form_submission: 20,
    phone_answered: 15,
    social_engagement: 8,
    intent_keyword: 20,
    time_engagement_short: 5,
    time_engagement_medium: 10,
    time_engagement_long: 15,
    unsubscribed: -25,
    bounced_email: -5,
    no_show: -10,
  };

  const adjustment = scoreMap[activityType] || 0;
  if (adjustment !== 0) {
    await updateLeadScore(leadId, adjustment, `Activity: ${activityType}`);
  }

  return adjustment;
}

async function getLeadStats() {
  const { rows } = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE stage = 'new') as new_count,
      COUNT(*) FILTER (WHERE stage = 'contacted') as contacted_count,
      COUNT(*) FILTER (WHERE stage = 'qualified') as qualified_count,
      COUNT(*) FILTER (WHERE stage = 'proposal') as proposal_count,
      COUNT(*) FILTER (WHERE stage = 'negotiation') as negotiation_count,
      COUNT(*) FILTER (WHERE stage = 'won') as won_count,
      COUNT(*) FILTER (WHERE stage = 'lost') as lost_count,
      COUNT(*) FILTER (WHERE is_hot = TRUE) as hot_count,
      AVG(score) as avg_score
    FROM leads
  `);
  return rows[0];
}

async function createNotification({ userId = null, title, message, type = 'info', metadata = {}, actionUrl = null }) {
  // Get all admin users if no specific user
  let targetUsers = [];
  if (userId) {
    targetUsers = [userId];
  } else {
    const { rows } = await query(`SELECT id FROM users WHERE role = 'admin' AND is_active = TRUE`);
    targetUsers = rows.map(r => r.id);
  }

  const notifications = [];
  for (const uid of targetUsers) {
    const { rows } = await query(
      `INSERT INTO notifications (user_id, title, message, type, metadata, action_url)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [uid, title, message, type, JSON.stringify(metadata), actionUrl]
    );
    notifications.push(rows[0]);
    socketService.emitNewNotification(rows[0]);
  }

  return notifications;
}

async function getLeadsNeedingFollowUp(daysOld = 3) {
  const { rows } = await query(`
    SELECT * FROM leads
    WHERE stage NOT IN ('won', 'lost')
    AND (last_contacted_at IS NULL OR last_contacted_at < NOW() - INTERVAL '${daysOld} days')
    AND score >= 30
    ORDER BY score DESC
    LIMIT 20
  `);
  return rows;
}

async function getHighValueLeads(minScore = 70) {
  const { rows } = await query(`
    SELECT * FROM leads
    WHERE score >= $1
    AND stage NOT IN ('won', 'lost')
    ORDER BY score DESC
    LIMIT 10
  `, [minScore]);
  return rows;
}

module.exports = {
  getLeadById,
  updateLeadScore,
  transitionLeadStage,
  scoreLeadFromActivity,
  getLeadStats,
  createNotification,
  getLeadsNeedingFollowUp,
  getHighValueLeads,
};
