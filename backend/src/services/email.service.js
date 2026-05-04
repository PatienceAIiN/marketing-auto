const nodemailer = require('nodemailer');
const { query } = require('../db/pool');

let transporter = null;

async function getEmailSettings() {
  const { rows } = await query(`
    SELECT key, value FROM settings WHERE category = 'email'
  `);
  const settings = {};
  rows.forEach(r => { settings[r.key] = r.value; });
  return settings;
}

async function getTransporter() {
  const settings = await getEmailSettings();

  return nodemailer.createTransport({
    host: settings.smtp_host || process.env.SMTP_HOST,
    port: parseInt(settings.smtp_port) || parseInt(process.env.SMTP_PORT) || 587,
    secure: settings.smtp_secure === 'true',
    auth: {
      user: settings.smtp_user || process.env.SMTP_USER,
      pass: settings.smtp_pass || process.env.SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });
}

async function sendEmail({ to, subject, bodyHtml, bodyText, from, campaignId, leadId, conversationId }) {
  const settings = await getEmailSettings();
  const fromName = settings.from_name || 'NEXUS AI';
  const fromEmail = from || settings.from_email || process.env.FROM_EMAIL;

  if (!fromEmail) {
    throw new Error('From email not configured');
  }

  const transport = await getTransporter();

  const trackingId = require('uuid').v4();

  const result = await transport.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject,
    html: bodyHtml,
    text: bodyText || '',
    headers: {
      'X-NEXUS-Tracking': trackingId,
    },
  });

  // Log email to database
  await query(
    `INSERT INTO emails
      (from_email, to_email, subject, body_html, body_text, status, sent_at, tracking_id, campaign_id, lead_id, conversation_id)
     VALUES ($1, $2, $3, $4, $5, 'sent', NOW(), $6, $7, $8, $9)
     RETURNING id`,
    [fromEmail, to, subject, bodyHtml, bodyText, trackingId, campaignId || null, leadId || null, conversationId || null]
  );

  return { messageId: result.messageId, trackingId };
}

async function sendTestEmail(smtpConfig, testTo) {
  const transport = nodemailer.createTransport({
    host: smtpConfig.host,
    port: parseInt(smtpConfig.port) || 587,
    secure: smtpConfig.secure === true || smtpConfig.secure === 'true',
    auth: {
      user: smtpConfig.user,
      pass: smtpConfig.pass,
    },
    tls: { rejectUnauthorized: false },
  });

  await transport.verify();

  await transport.sendMail({
    from: `"NEXUS AI Test" <${smtpConfig.user}>`,
    to: testTo,
    subject: 'NEXUS Email Configuration Test',
    html: `
      <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background: #0D0F12; color: #F0F4F8;">
        <h1 style="color: #00D4FF; font-family: Syne, sans-serif;">NEXUS AI</h1>
        <h2>Email Configuration Successful!</h2>
        <p>Your SMTP settings are correctly configured. NEXUS will use this email account to send automated outreach, campaign emails, and notifications.</p>
        <div style="background: #141619; border: 1px solid #1E2128; border-radius: 8px; padding: 20px; margin: 20px 0;">
          <p style="margin: 0; color: #10B981;">✓ SMTP Connection: OK</p>
          <p style="margin: 0; color: #10B981;">✓ Authentication: Successful</p>
          <p style="margin: 0; color: #10B981;">✓ Email Delivery: Working</p>
        </div>
        <p style="color: #6B7280;">This test was sent by NEXUS AI Business Operating System</p>
      </div>
    `,
    text: 'NEXUS Email Configuration Test - Successful!',
  });

  return true;
}

async function scheduleEmail({ to, subject, bodyHtml, bodyText, scheduledAt, campaignId, leadId }) {
  const settings = await getEmailSettings();
  const fromEmail = settings.from_email || process.env.FROM_EMAIL;

  const { rows } = await query(
    `INSERT INTO emails
      (from_email, to_email, subject, body_html, body_text, status, scheduled_at, campaign_id, lead_id)
     VALUES ($1, $2, $3, $4, $5, 'scheduled', $6, $7, $8)
     RETURNING id`,
    [fromEmail, to, subject, bodyHtml, bodyText, scheduledAt, campaignId || null, leadId || null]
  );

  return rows[0];
}

async function processScheduledEmails() {
  const { rows } = await query(`
    SELECT * FROM emails
    WHERE status = 'scheduled'
    AND scheduled_at <= NOW()
    LIMIT 50
  `);

  const results = [];
  for (const email of rows) {
    try {
      await sendEmail({
        to: email.to_email,
        subject: email.subject,
        bodyHtml: email.body_html,
        bodyText: email.body_text,
        from: email.from_email,
        campaignId: email.campaign_id,
        leadId: email.lead_id,
      });

      await query(
        `UPDATE emails SET status = 'sent', sent_at = NOW() WHERE id = $1`,
        [email.id]
      );

      results.push({ id: email.id, status: 'sent' });
    } catch (err) {
      await query(
        `UPDATE emails SET status = 'failed', metadata = jsonb_set(COALESCE(metadata, '{}'), '{error}', $1) WHERE id = $2`,
        [JSON.stringify(err.message), email.id]
      );
      results.push({ id: email.id, status: 'failed', error: err.message });
    }
  }

  return results;
}

async function getDailyEmailStats() {
  const { rows } = await query(`
    SELECT
      COUNT(*) FILTER (WHERE status = 'sent') as sent,
      COUNT(*) FILTER (WHERE status = 'delivered') as delivered,
      COUNT(*) FILTER (WHERE status = 'opened') as opened,
      COUNT(*) FILTER (WHERE status = 'clicked') as clicked,
      COUNT(*) FILTER (WHERE status = 'bounced') as bounced,
      COUNT(*) FILTER (WHERE status = 'failed') as failed
    FROM emails
    WHERE created_at >= NOW() - INTERVAL '24 hours'
  `);

  return rows[0];
}

module.exports = {
  sendEmail,
  sendTestEmail,
  scheduleEmail,
  processScheduledEmails,
  getDailyEmailStats,
  getEmailSettings,
};
