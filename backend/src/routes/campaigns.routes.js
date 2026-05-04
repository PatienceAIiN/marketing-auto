const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, notFound, error, paginated } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const aiService = require('../services/ai.service');
const emailService = require('../services/email.service');
const socketService = require('../services/socket.service');

// GET /api/campaigns
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const params = [];
    let whereClause = '';

    if (status) {
      params.push(status);
      whereClause = `WHERE status = $${params.length}`;
    }

    params.push(limit, offset);

    const { rows } = await query(`
      SELECT c.*, u.full_name as created_by_name
      FROM campaigns c
      LEFT JOIN users u ON u.id = c.created_by
      ${whereClause}
      ORDER BY c.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) as total FROM campaigns ${whereClause}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].total),
      pages: Math.ceil(countRows[0].total / limit),
    });
  } catch (err) {
    return error(res, 'Failed to fetch campaigns', 500, err.message);
  }
});

// GET /api/campaigns/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT c.*, u.full_name as created_by_name
      FROM campaigns c
      LEFT JOIN users u ON u.id = c.created_by
      WHERE c.id = $1
    `, [req.params.id]);

    if (rows.length === 0) return notFound(res, 'Campaign not found');

    const { rows: emails } = await query(`
      SELECT id, to_email, subject, status, sent_at, opened_at, clicked_at
      FROM emails WHERE campaign_id = $1 ORDER BY created_at DESC LIMIT 50
    `, [req.params.id]);

    return success(res, { ...rows[0], emails });
  } catch (err) {
    return error(res, 'Failed to fetch campaign', 500, err.message);
  }
});

// POST /api/campaigns
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, description, type, targetAudience, content, scheduleAt } = req.body;

    if (!name) return badRequest(res, 'Campaign name is required');

    const { rows } = await query(
      `INSERT INTO campaigns (name, description, type, target_audience, content, schedule_at, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7) RETURNING *`,
      [name, description, type || 'email', JSON.stringify(targetAudience || {}), JSON.stringify(content || {}), scheduleAt || null, req.user.id]
    );

    const campaign = rows[0];
    socketService.emitCampaignUpdate(campaign);

    await logActivity({
      entityType: 'campaign',
      entityId: campaign.id,
      action: 'CAMPAIGN_CREATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { name, type },
    });

    return created(res, campaign);
  } catch (err) {
    return error(res, 'Failed to create campaign', 500, err.message);
  }
});

// PUT /api/campaigns/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { name, description, status, targetAudience, content, scheduleAt } = req.body;

    const { rows } = await query(`
      UPDATE campaigns SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        status = COALESCE($3, status),
        target_audience = COALESCE($4, target_audience),
        content = COALESCE($5, content),
        schedule_at = COALESCE($6, schedule_at),
        updated_at = NOW()
      WHERE id = $7 RETURNING *
    `, [name, description, status, targetAudience ? JSON.stringify(targetAudience) : null, content ? JSON.stringify(content) : null, scheduleAt, req.params.id]);

    if (rows.length === 0) return notFound(res, 'Campaign not found');

    const campaign = rows[0];
    socketService.emitCampaignUpdate(campaign);

    await logActivity({
      entityType: 'campaign',
      entityId: campaign.id,
      action: 'CAMPAIGN_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { changes: req.body },
    });

    return success(res, campaign);
  } catch (err) {
    return error(res, 'Failed to update campaign', 500, err.message);
  }
});

// POST /api/campaigns/:id/generate-content
router.post('/:id/generate-content', authenticate, async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM campaigns WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Campaign not found');

    const campaign = rows[0];
    const { tone, additionalContext } = req.body;

    const generatedContent = await aiService.generateEmailCampaign(
      campaign.description || campaign.name,
      campaign.target_audience || {},
      tone || 'professional'
    );

    // Update campaign with generated content
    await query(
      `UPDATE campaigns SET content = $1, updated_at = NOW() WHERE id = $2`,
      [JSON.stringify({ ...campaign.content, ...generatedContent, ai_generated: true }), campaign.id]
    );

    await logActivity({
      entityType: 'campaign',
      entityId: campaign.id,
      action: 'AI_CONTENT_GENERATED',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, generatedContent, 'AI content generated successfully');
  } catch (err) {
    return error(res, 'Failed to generate content', 500, err.message);
  }
});

// POST /api/campaigns/:id/launch
router.post('/:id/launch', authenticate, async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM campaigns WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Campaign not found');

    const campaign = rows[0];
    if (!['draft', 'scheduled'].includes(campaign.status)) {
      return badRequest(res, `Campaign cannot be launched from status: ${campaign.status}`);
    }

    await query(
      `UPDATE campaigns SET status = 'running', started_at = NOW() WHERE id = $1`,
      [campaign.id]
    );

    // Get leads to send to based on target audience
    const targetStage = campaign.target_audience?.stage || 'qualified';
    const { rows: leads } = await query(
      `SELECT * FROM leads WHERE stage = $1 OR stage = 'contacted' LIMIT 100`,
      [targetStage]
    );

    const emailContent = campaign.content;
    let emailsSent = 0;

    for (const lead of leads) {
      try {
        const personalizedSubject = (emailContent.subject || 'Hello from NEXUS')
          .replace('{{first_name}}', lead.first_name || '')
          .replace('{{company}}', lead.company || '');

        const personalizedBody = (emailContent.body_html || '<p>Hello!</p>')
          .replace(/\{\{first_name\}\}/g, lead.first_name || '')
          .replace(/\{\{company\}\}/g, lead.company || '');

        await emailService.sendEmail({
          to: lead.email,
          subject: personalizedSubject,
          bodyHtml: personalizedBody,
          bodyText: emailContent.body_text || '',
          campaignId: campaign.id,
          leadId: lead.id,
        });
        emailsSent++;
      } catch (sendErr) {
        console.error(`Failed to send to ${lead.email}:`, sendErr.message);
      }
    }

    await query(
      `UPDATE campaigns SET
        stats = jsonb_set(stats, '{sent}', $1::text::jsonb),
        status = 'completed',
        completed_at = NOW()
       WHERE id = $2`,
      [emailsSent, campaign.id]
    );

    socketService.emitCampaignUpdate({ ...campaign, status: 'completed' });

    await logActivity({
      entityType: 'campaign',
      entityId: campaign.id,
      action: 'CAMPAIGN_LAUNCHED',
      actorType: 'user',
      actorId: req.user.id,
      details: { leads_targeted: leads.length, emails_sent: emailsSent },
    });

    return success(res, { emailsSent, leadsTargeted: leads.length }, 'Campaign launched');
  } catch (err) {
    return error(res, 'Failed to launch campaign', 500, err.message);
  }
});

// DELETE /api/campaigns/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query('DELETE FROM campaigns WHERE id = $1 RETURNING id', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Campaign not found');
    return success(res, null, 'Campaign deleted');
  } catch (err) {
    return error(res, 'Failed to delete campaign', 500, err.message);
  }
});

module.exports = router;
