const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, created, badRequest, notFound, error } = require('../utils/response');

// GET /api/templates
router.get('/', authenticate, async (req, res) => {
  try {
    const { category, active } = req.query;
    const params = [];
    let whereConditions = ['1=1'];

    if (category) { params.push(category); whereConditions.push(`category = $${params.length}`); }
    if (active !== undefined) { params.push(active === 'true'); whereConditions.push(`is_active = $${params.length}`); }

    const { rows } = await query(
      `SELECT * FROM email_templates WHERE ${whereConditions.join(' AND ')} ORDER BY created_at DESC`,
      params
    );

    return success(res, rows);
  } catch (err) {
    return error(res, 'Failed to fetch templates', 500, err.message);
  }
});

// GET /api/templates/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM email_templates WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Template not found');
    return success(res, rows[0]);
  } catch (err) {
    return error(res, 'Failed to fetch template', 500, err.message);
  }
});

// POST /api/templates
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, subject, bodyHtml, bodyText, variables, category } = req.body;
    if (!name || !subject || !bodyHtml) return badRequest(res, 'name, subject, and bodyHtml are required');

    const { rows } = await query(
      `INSERT INTO email_templates (name, subject, body_html, body_text, variables, category, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [name, subject, bodyHtml, bodyText || '', variables || [], category || 'general', req.user.id]
    );

    return created(res, rows[0]);
  } catch (err) {
    if (err.code === '23505') return error(res, 'Template name already exists', 409);
    return error(res, 'Failed to create template', 500, err.message);
  }
});

// PUT /api/templates/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { name, subject, bodyHtml, bodyText, variables, category, isActive } = req.body;

    const { rows } = await query(`
      UPDATE email_templates SET
        name = COALESCE($1, name),
        subject = COALESCE($2, subject),
        body_html = COALESCE($3, body_html),
        body_text = COALESCE($4, body_text),
        variables = COALESCE($5, variables),
        category = COALESCE($6, category),
        is_active = COALESCE($7, is_active),
        updated_at = NOW()
      WHERE id = $8 RETURNING *
    `, [name, subject, bodyHtml, bodyText, variables, category, isActive, req.params.id]);

    if (rows.length === 0) return notFound(res, 'Template not found');
    return success(res, rows[0]);
  } catch (err) {
    return error(res, 'Failed to update template', 500, err.message);
  }
});

// DELETE /api/templates/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { rows } = await query('DELETE FROM email_templates WHERE id = $1 RETURNING id', [req.params.id]);
    if (rows.length === 0) return notFound(res, 'Template not found');
    return success(res, null, 'Template deleted');
  } catch (err) {
    return error(res, 'Failed to delete template', 500, err.message);
  }
});

module.exports = router;
