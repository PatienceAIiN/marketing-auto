const express = require('express');
const router = express.Router();
const { parse } = require('csv-parse/sync');
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, notFound, error, paginated } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const leadService = require('../services/lead.service');
const socketService = require('../services/socket.service');

// GET /api/leads
router.get('/', authenticate, async (req, res) => {
  try {
    const { stage, search, minScore, maxScore, isHot, page = 1, limit = 20, sortBy = 'created_at', sortDir = 'DESC' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    let whereConditions = ['1=1'];

    if (stage) {
      params.push(stage);
      whereConditions.push(`stage = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      whereConditions.push(`(email ILIKE $${params.length} OR first_name ILIKE $${params.length} OR last_name ILIKE $${params.length} OR company ILIKE $${params.length})`);
    }

    if (minScore) {
      params.push(parseInt(minScore));
      whereConditions.push(`score >= $${params.length}`);
    }

    if (maxScore) {
      params.push(parseInt(maxScore));
      whereConditions.push(`score <= $${params.length}`);
    }

    if (isHot === 'true') {
      whereConditions.push('is_hot = TRUE');
    }

    const whereClause = `WHERE ${whereConditions.join(' AND ')}`;
    const allowedSortFields = ['created_at', 'score', 'last_contacted_at', 'first_name', 'company'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'created_at';
    const safeSortDir = sortDir === 'ASC' ? 'ASC' : 'DESC';

    params.push(parseInt(limit), offset);

    const { rows } = await query(`
      SELECT l.*, u.full_name as assigned_to_name
      FROM leads l
      LEFT JOIN users u ON u.id = l.assigned_to
      ${whereClause}
      ORDER BY ${safeSortBy} ${safeSortDir}
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    const { rows: countRows } = await query(
      `SELECT COUNT(*) as total FROM leads ${whereClause}`,
      params.slice(0, -2)
    );

    return paginated(res, rows, {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countRows[0].total),
      pages: Math.ceil(countRows[0].total / parseInt(limit)),
    });
  } catch (err) {
    return error(res, 'Failed to fetch leads', 500, err.message);
  }
});

// GET /api/leads/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT l.*, u.full_name as assigned_to_name
      FROM leads l
      LEFT JOIN users u ON u.id = l.assigned_to
      WHERE l.id = $1
    `, [req.params.id]);

    if (rows.length === 0) return notFound(res, 'Lead not found');

    // Get related conversations, emails, and tasks
    const [conversations, emails, tasks] = await Promise.all([
      query(`SELECT id, channel, status, subject, last_message_at FROM conversations WHERE lead_id = $1 ORDER BY last_message_at DESC LIMIT 5`, [req.params.id]),
      query(`SELECT id, subject, status, sent_at, opened_at FROM emails WHERE lead_id = $1 ORDER BY created_at DESC LIMIT 10`, [req.params.id]),
      query(`SELECT id, title, status, priority, created_at FROM tasks WHERE related_lead_id = $1 ORDER BY created_at DESC LIMIT 5`, [req.params.id]),
    ]);

    return success(res, {
      ...rows[0],
      conversations: conversations.rows,
      emails: emails.rows,
      tasks: tasks.rows,
    });
  } catch (err) {
    return error(res, 'Failed to fetch lead', 500, err.message);
  }
});

// POST /api/leads
router.post('/', authenticate, async (req, res) => {
  try {
    const { email, firstName, lastName, company, phone, website, source, stage, tags, customFields, notes } = req.body;

    if (!email) return badRequest(res, 'Email is required');

    const { rows } = await query(
      `INSERT INTO leads (email, first_name, last_name, company, phone, website, source, stage, tags, custom_fields, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [email, firstName, lastName, company, phone, website, source || 'manual', stage || 'new', tags || [], JSON.stringify(customFields || {}), notes]
    );

    const lead = rows[0];
    socketService.emitLeadUpdate(lead);

    await logActivity({
      entityType: 'lead',
      entityId: lead.id,
      action: 'LEAD_CREATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { email, company },
    });

    return created(res, lead);
  } catch (err) {
    if (err.code === '23505') return error(res, 'Lead with this email already exists', 409);
    return error(res, 'Failed to create lead', 500, err.message);
  }
});

// PUT /api/leads/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { email, firstName, lastName, company, phone, website, stage, tags, customFields, notes, assignedTo } = req.body;

    const { rows: existing } = await query('SELECT * FROM leads WHERE id = $1', [req.params.id]);
    if (existing.length === 0) return notFound(res, 'Lead not found');

    const lead = existing[0];
    const newStage = stage || lead.stage;

    const { rows } = await query(
      `UPDATE leads SET
        email = COALESCE($1, email),
        first_name = COALESCE($2, first_name),
        last_name = COALESCE($3, last_name),
        company = COALESCE($4, company),
        phone = COALESCE($5, phone),
        website = COALESCE($6, website),
        stage = COALESCE($7, stage),
        tags = COALESCE($8, tags),
        custom_fields = COALESCE($9, custom_fields),
        notes = COALESCE($10, notes),
        assigned_to = COALESCE($11, assigned_to),
        updated_at = NOW()
       WHERE id = $12 RETURNING *`,
      [email, firstName, lastName, company, phone, website, stage, tags, customFields ? JSON.stringify(customFields) : null, notes, assignedTo, req.params.id]
    );

    const updatedLead = rows[0];

    // Handle stage transition scoring
    if (stage && stage !== lead.stage) {
      await leadService.transitionLeadStage(req.params.id, stage, 'Manual update');
    }

    socketService.emitLeadUpdate(updatedLead);

    await logActivity({
      entityType: 'lead',
      entityId: updatedLead.id,
      action: 'LEAD_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { changes: req.body },
    });

    return success(res, updatedLead);
  } catch (err) {
    return error(res, 'Failed to update lead', 500, err.message);
  }
});

// DELETE /api/leads/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query('DELETE FROM leads WHERE id = $1 RETURNING id, email', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Lead not found');

    await logActivity({
      entityType: 'lead',
      entityId: req.params.id,
      action: 'LEAD_DELETED',
      actorType: 'user',
      actorId: req.user.id,
    });

    return success(res, null, 'Lead deleted');
  } catch (err) {
    return error(res, 'Failed to delete lead', 500, err.message);
  }
});

// POST /api/leads/import
router.post('/import', authenticate, async (req, res) => {
  try {
    const { csvData } = req.body;
    if (!csvData) return badRequest(res, 'CSV data is required');

    const records = parse(csvData, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    let imported = 0;
    let skipped = 0;
    const errors = [];

    for (const record of records) {
      try {
        const email = record.email || record.Email || record.EMAIL;
        if (!email) { skipped++; continue; }

        await query(
          `INSERT INTO leads (email, first_name, last_name, company, phone, source, stage)
           VALUES ($1, $2, $3, $4, $5, 'csv_import', 'new')
           ON CONFLICT (email) DO NOTHING`,
          [
            email.toLowerCase().trim(),
            record.first_name || record['First Name'] || record.firstName || '',
            record.last_name || record['Last Name'] || record.lastName || '',
            record.company || record.Company || '',
            record.phone || record.Phone || '',
          ]
        );
        imported++;
      } catch (err) {
        errors.push({ record, error: err.message });
        skipped++;
      }
    }

    await logActivity({
      action: 'LEADS_IMPORTED',
      actorType: 'user',
      actorId: req.user.id,
      details: { total: records.length, imported, skipped },
    });

    return success(res, { total: records.length, imported, skipped, errors: errors.slice(0, 10) }, `Imported ${imported} leads`);
  } catch (err) {
    return error(res, 'Failed to import leads', 500, err.message);
  }
});

// GET /api/leads/export
router.get('/export/csv', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT email, first_name, last_name, company, phone, stage, score, source, created_at
      FROM leads ORDER BY created_at DESC
    `);

    const headers = ['email', 'first_name', 'last_name', 'company', 'phone', 'stage', 'score', 'source', 'created_at'];
    const csvRows = [headers.join(',')];

    rows.forEach(row => {
      csvRows.push(headers.map(h => `"${(row[h] || '').toString().replace(/"/g, '""')}"`).join(','));
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="nexus_leads.csv"');
    return res.send(csvRows.join('\n'));
  } catch (err) {
    return error(res, 'Failed to export leads', 500, err.message);
  }
});

module.exports = router;
