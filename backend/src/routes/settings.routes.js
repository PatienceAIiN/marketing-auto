const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { authenticate } = require('../middleware/auth.middleware');
const { success, badRequest, error } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const aiService = require('../services/ai.service');
const emailService = require('../services/email.service');

// GET /api/settings
router.get('/', authenticate, async (req, res) => {
  try {
    const { category } = req.query;
    let whereClause = '';
    const params = [];

    if (category) {
      params.push(category);
      whereClause = `WHERE category = $1`;
    }

    const { rows } = await query(
      `SELECT category, key, value, label, description, input_type, is_sensitive, sort_order
       FROM settings ${whereClause} ORDER BY category, sort_order, key`,
      params
    );

    // Mask sensitive values
    const settings = rows.map(row => ({
      ...row,
      value: row.is_sensitive && row.value ? '••••••••' : row.value,
    }));

    // Group by category
    const grouped = {};
    settings.forEach(s => {
      if (!grouped[s.category]) grouped[s.category] = {};
      grouped[s.category][s.key] = s;
    });

    return success(res, grouped);
  } catch (err) {
    return error(res, 'Failed to fetch settings', 500, err.message);
  }
});

// GET /api/settings/:category
router.get('/:category', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT key, value, label, description, input_type, is_sensitive, sort_order
       FROM settings WHERE category = $1 ORDER BY sort_order, key`,
      [req.params.category]
    );

    const settings = {};
    rows.forEach(row => {
      settings[row.key] = {
        value: row.is_sensitive && row.value ? '••••••••' : row.value,
        label: row.label,
        description: row.description,
        inputType: row.input_type,
        isSensitive: row.is_sensitive,
      };
    });

    return success(res, settings);
  } catch (err) {
    return error(res, 'Failed to fetch settings', 500, err.message);
  }
});

// PUT /api/settings
router.put('/', authenticate, async (req, res) => {
  try {
    const { settings } = req.body;

    if (!settings || typeof settings !== 'object') {
      return badRequest(res, 'Settings object is required');
    }

    const updated = [];

    for (const [key, value] of Object.entries(settings)) {
      const parts = key.split('.');
      if (parts.length !== 2) continue;

      const [category, settingKey] = parts;

      // Don't overwrite masked values
      if (value === '••••••••') continue;

      const { rows } = await query(
        `UPDATE settings SET value = $1, updated_at = NOW()
         WHERE category = $2 AND key = $3
         RETURNING category, key`,
        [value?.toString() || '', category, settingKey]
      );

      if (rows.length > 0) updated.push(`${category}.${settingKey}`);
    }

    await logActivity({
      action: 'SETTINGS_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { updated_keys: updated },
    });

    return success(res, { updated }, 'Settings saved successfully');
  } catch (err) {
    return error(res, 'Failed to save settings', 500, err.message);
  }
});

// PUT /api/settings/:category
router.put('/:category', authenticate, async (req, res) => {
  try {
    const { category } = req.params;
    const updates = req.body;
    const updated = [];

    for (const [key, value] of Object.entries(updates)) {
      if (value === '••••••••') continue;

      const { rows } = await query(
        `UPDATE settings SET value = $1, updated_at = NOW()
         WHERE category = $2 AND key = $3 RETURNING key`,
        [value?.toString() || '', category, key]
      );

      if (rows.length > 0) updated.push(key);
    }

    await logActivity({
      action: 'SETTINGS_UPDATED',
      actorType: 'user',
      actorId: req.user.id,
      details: { category, updated_keys: updated },
    });

    return success(res, { updated }, 'Settings saved');
  } catch (err) {
    return error(res, 'Failed to save settings', 500, err.message);
  }
});

// POST /api/settings/test/ai
router.post('/test/ai', authenticate, async (req, res) => {
  try {
    const { apiKey, model } = req.body;

    // Treat masked placeholder same as empty — always read real key from DB
    let keyToTest = (apiKey && !apiKey.includes('•')) ? apiKey : null;
    if (!keyToTest) {
      const { rows } = await query(
        `SELECT value FROM settings WHERE category = 'ai' AND key = 'openrouter_api_key'`
      );
      keyToTest = rows[0]?.value;
    }

    if (!keyToTest) return badRequest(res, 'API key is required');

    const connected = await aiService.testConnection(keyToTest, model);
    return success(res, { connected, model: model || 'anthropic/claude-3-haiku' }, 'AI connection successful');
  } catch (err) {
    return error(res, `AI test failed: ${err.message}`, 400);
  }
});

// POST /api/settings/test/email
router.post('/test/email', authenticate, async (req, res) => {
  try {
    const { testTo } = req.body;
    if (!testTo) return badRequest(res, 'Test recipient email is required');

    const emailSettings = await emailService.getEmailSettings();

    await emailService.sendTestEmail({
      host: emailSettings.smtp_host,
      port: emailSettings.smtp_port,
      user: emailSettings.smtp_user,
      pass: emailSettings.smtp_pass,
      secure: emailSettings.smtp_secure === 'true',
    }, testTo);

    return success(res, { sent: true, sentTo: testTo }, 'Test email sent');
  } catch (err) {
    return error(res, `Email test failed: ${err.message}`, 400);
  }
});

module.exports = router;
