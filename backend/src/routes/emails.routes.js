const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, error, paginated } = require('../utils/response');
const emailService = require('../services/email.service');
const { logActivity } = require('../middleware/logger.middleware');

// GET /api/emails
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, campaignId, leadId, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const params = [];
    let whereConditions = ['1=1'];

    if (status) { params.push(status); whereConditions.push(`status = $${params.length}`); }
    if (campaignId) { params.push(campaignId); whereConditions.push(`campaign_id = $${params.length}`); }
    if (leadId) { params.push(leadId); whereConditions.push(`lead_id = $${params.length}`); }

    params.push(parseInt(limit), offset);

    const { rows } = await query(`
      SELECT e.*,
        l.first_name || ' ' || COALESCE(l.last_name, '') as lead_name,
        c.name as campaign_name
      FROM emails e
      LEFT JOIN leads l ON l.id = e.lead_id
      LEFT JOIN campaigns c ON c.id = e.campaign_id
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY e.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) FROM emails WHERE ${whereConditions.join(' AND ')}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].count),
    });
  } catch (err) {
    return error(res, 'Failed to fetch emails', 500, err.message);
  }
});

// POST /api/emails/send
router.post('/send', authenticate, async (req, res) => {
  try {
    const { to, subject, bodyHtml, bodyText, leadId, campaignId } = req.body;

    if (!to || !subject || !bodyHtml) {
      return badRequest(res, 'to, subject, and bodyHtml are required');
    }

    const result = await emailService.sendEmail({ to, subject, bodyHtml, bodyText, leadId, campaignId });

    await logActivity({
      action: 'EMAIL_SENT',
      actorType: 'user',
      actorId: req.user.id,
      details: { to, subject },
    });

    return created(res, result, 'Email sent successfully');
  } catch (err) {
    return error(res, 'Failed to send email', 500, err.message);
  }
});

// POST /api/emails/schedule
router.post('/schedule', authenticate, async (req, res) => {
  try {
    const { to, subject, bodyHtml, bodyText, scheduledAt, leadId, campaignId } = req.body;

    if (!to || !subject || !bodyHtml || !scheduledAt) {
      return badRequest(res, 'to, subject, bodyHtml, and scheduledAt are required');
    }

    const email = await emailService.scheduleEmail({ to, subject, bodyHtml, bodyText, scheduledAt, leadId, campaignId });

    await logActivity({
      action: 'EMAIL_SCHEDULED',
      actorType: 'user',
      actorId: req.user.id,
      details: { to, subject, scheduledAt },
    });

    return created(res, email, 'Email scheduled');
  } catch (err) {
    return error(res, 'Failed to schedule email', 500, err.message);
  }
});

// GET /api/emails/stats
router.get('/stats/daily', authenticate, async (req, res) => {
  try {
    const stats = await emailService.getDailyEmailStats();
    return success(res, stats);
  } catch (err) {
    return error(res, 'Failed to fetch email stats', 500, err.message);
  }
});

// GET /api/emails/track/:trackingId/open
router.get('/track/:trackingId/open', async (req, res) => {
  try {
    const { trackingId } = req.params;
    await query(
      `UPDATE emails SET status = 'opened', opened_at = NOW() WHERE tracking_id = $1 AND status = 'sent'`,
      [trackingId]
    );

    // Return 1x1 transparent GIF
    const pixel = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    res.set('Content-Type', 'image/gif');
    res.set('Cache-Control', 'no-cache');
    res.send(pixel);
  } catch (err) {
    res.status(200).end();
  }
});

module.exports = router;
