const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, notFound, error, paginated } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const aiService = require('../services/ai.service');
const emailService = require('../services/email.service');
const socketService = require('../services/socket.service');

// GET /api/conversations
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, channel, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const params = [];
    let whereConditions = ['1=1'];

    if (status) { params.push(status); whereConditions.push(`c.status = $${params.length}`); }
    if (channel) { params.push(channel); whereConditions.push(`c.channel = $${params.length}`); }

    params.push(limit, offset);

    const { rows } = await query(`
      SELECT
        c.*,
        l.first_name || ' ' || COALESCE(l.last_name, '') as lead_name,
        l.email as lead_email,
        l.company as lead_company,
        (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY sent_at DESC LIMIT 1) as last_message
      FROM conversations c
      LEFT JOIN leads l ON l.id = c.lead_id
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY c.last_message_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) FROM conversations c WHERE ${whereConditions.join(' AND ')}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].count),
      pages: Math.ceil(countRows[0].count / limit),
    });
  } catch (err) {
    return error(res, 'Failed to fetch conversations', 500, err.message);
  }
});

// GET /api/conversations/:id/thread
router.get('/:id/thread', authenticate, async (req, res) => {
  try {
    const { rows: convRows } = await query(`
      SELECT c.*, l.first_name, l.last_name, l.email as lead_email, l.company, l.score as lead_score
      FROM conversations c
      LEFT JOIN leads l ON l.id = c.lead_id
      WHERE c.id = $1
    `, [req.params.id]);

    if (convRows.length === 0) return notFound(res, 'Conversation not found');

    const { rows: messages } = await query(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY sent_at ASC`,
      [req.params.id]
    );

    // Mark messages as read
    await query(
      `UPDATE messages SET is_read = TRUE WHERE conversation_id = $1 AND is_read = FALSE`,
      [req.params.id]
    );

    return success(res, { conversation: convRows[0], messages });
  } catch (err) {
    return error(res, 'Failed to fetch thread', 500, err.message);
  }
});

// POST /api/conversations/:id/reply
router.post('/:id/reply', authenticate, async (req, res) => {
  try {
    const { content, contentHtml } = req.body;
    if (!content) return badRequest(res, 'Message content is required');

    const { rows: convRows } = await query(
      `SELECT c.*, l.email as lead_email FROM conversations c LEFT JOIN leads l ON l.id = c.lead_id WHERE c.id = $1`,
      [req.params.id]
    );

    if (convRows.length === 0) return notFound(res, 'Conversation not found');
    const conv = convRows[0];

    // Save message
    const { rows: msgRows } = await query(
      `INSERT INTO messages (conversation_id, sender_type, sender_id, content, content_html, sent_at)
       VALUES ($1, 'human', $2, $3, $4, NOW()) RETURNING *`,
      [req.params.id, req.user.id, content, contentHtml || content]
    );

    // Update conversation
    await query(
      `UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [req.params.id]
    );

    // Send email if channel is email
    if (conv.channel === 'email' && conv.lead_email) {
      await emailService.sendEmail({
        to: conv.lead_email,
        subject: `Re: ${conv.subject || 'Your inquiry'}`,
        bodyHtml: contentHtml || `<p>${content}</p>`,
        bodyText: content,
        conversationId: conv.id,
      });
    }

    await logActivity({
      entityType: 'conversation',
      entityId: conv.id,
      action: 'REPLY_SENT',
      actorType: 'user',
      actorId: req.user.id,
    });

    return created(res, msgRows[0]);
  } catch (err) {
    return error(res, 'Failed to send reply', 500, err.message);
  }
});

// POST /api/conversations/:id/takeover
router.post('/:id/takeover', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      UPDATE conversations SET
        status = 'human_takeover',
        ai_controlled = FALSE,
        assigned_to = $1,
        updated_at = NOW()
      WHERE id = $2 RETURNING *
    `, [req.user.id, req.params.id]);

    if (rows.length === 0) return notFound(res, 'Conversation not found');

    await logActivity({
      entityType: 'conversation',
      entityId: req.params.id,
      action: 'HUMAN_TAKEOVER',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, rows[0], 'Conversation taken over');
  } catch (err) {
    return error(res, 'Failed to take over conversation', 500, err.message);
  }
});

// POST /api/conversations/:id/resume-ai
router.post('/:id/resume-ai', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      UPDATE conversations SET
        status = 'active',
        ai_controlled = TRUE,
        assigned_to = NULL,
        updated_at = NOW()
      WHERE id = $1 RETURNING *
    `, [req.params.id]);

    if (rows.length === 0) return notFound(res, 'Conversation not found');

    await logActivity({
      entityType: 'conversation',
      entityId: req.params.id,
      action: 'AI_RESUMED',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, rows[0], 'AI resumed control');
  } catch (err) {
    return error(res, 'Failed to resume AI', 500, err.message);
  }
});

// GET /api/conversations/:id/ai-suggest
router.get('/:id/ai-suggest', authenticate, async (req, res) => {
  try {
    const { rows: convRows } = await query(`
      SELECT c.*, l.first_name, l.last_name, l.email, l.company, l.stage, l.score
      FROM conversations c LEFT JOIN leads l ON l.id = c.lead_id WHERE c.id = $1
    `, [req.params.id]);

    if (convRows.length === 0) return notFound(res, 'Conversation not found');

    const { rows: messages } = await query(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY sent_at DESC LIMIT 10`,
      [req.params.id]
    );

    const conv = convRows[0];
    const lastMessage = messages[0]?.content || '';

    const suggestion = await aiService.generateReply(
      messages.reverse(),
      lastMessage,
      { first_name: conv.first_name, company: conv.company, stage: conv.stage }
    );

    return success(res, suggestion);
  } catch (err) {
    return error(res, 'Failed to generate AI suggestion', 500, err.message);
  }
});

module.exports = router;
