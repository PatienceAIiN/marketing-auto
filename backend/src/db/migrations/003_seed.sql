-- NEXUS AI Business Operating System
-- Migration 003: Seed data

-- Admin user (password: Test@134, bcrypt 12 rounds)
INSERT INTO users (id, email, password_hash, full_name, role)
SELECT uuid_generate_v4(), 'growth@patienceai.in', '$2a$12$MgFGpSGfSd6Yfzf8PNltK.iNubLLhIz6uByIvDDg9ZxSgCC7YxW8S', 'Patience AI Admin', 'admin'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'growth@patienceai.in');

-- Sample leads (insert only if email not already present)
INSERT INTO leads (email, first_name, last_name, company, stage, score, source, tags)
SELECT * FROM (VALUES
  ('john.doe@techcorp.com',     'John',   'Doe',      'TechCorp Inc',      'qualified',   72, 'website',       ARRAY['enterprise','saas']),
  ('sarah.smith@growthco.io',   'Sarah',  'Smith',    'GrowthCo',          'contacted',   45, 'linkedin',      ARRAY['startup','b2b']),
  ('mike.johnson@bigfirm.com',  'Mike',   'Johnson',  'BigFirm Ltd',       'new',         30, 'referral',      ARRAY['enterprise']),
  ('emma.wilson@startup.ai',    'Emma',   'Wilson',   'Startup.ai',        'proposal',    88, 'inbound',       ARRAY['ai','startup','hot']),
  ('david.brown@solutions.com', 'David',  'Brown',    'Digital Solutions', 'negotiation', 91, 'cold_outreach', ARRAY['enterprise','hot'])
) AS v(email, first_name, last_name, company, stage, score, source, tags)
WHERE NOT EXISTS (SELECT 1 FROM leads l WHERE l.email = v.email);

-- Email templates (unique by name)
INSERT INTO email_templates (name, subject, body_html, body_text, variables, category)
SELECT 'welcome_lead',
  'Welcome to Patience AI - Let''s Connect!',
  '<h2>Hi {{first_name}},</h2><p>Thank you for your interest in Patience AI. We''d love to learn more about your needs and explore how we can help you.</p><p>I''d like to schedule a quick 15-minute call to understand your current challenges.</p><p>Best regards,<br>{{sender_name}}<br>Patience AI</p>',
  'Hi {{first_name}}, Thank you for your interest in Patience AI...',
  ARRAY['first_name','sender_name'], 'outreach'
WHERE NOT EXISTS (SELECT 1 FROM email_templates WHERE name='welcome_lead');

INSERT INTO email_templates (name, subject, body_html, body_text, variables, category)
SELECT 'follow_up',
  'Quick follow-up - Patience AI',
  '<p>Hi {{first_name}},</p><p>I wanted to follow up on my previous message. Would you be open to a brief conversation this week?</p><p>Best,<br>{{sender_name}}<br>Patience AI</p>',
  'Hi {{first_name}}, I wanted to follow up...',
  ARRAY['first_name','lead_company','sender_name'], 'follow_up'
WHERE NOT EXISTS (SELECT 1 FROM email_templates WHERE name='follow_up');

INSERT INTO email_templates (name, subject, body_html, body_text, variables, category)
SELECT 'proposal',
  'Proposal for {{lead_company}} - Patience AI',
  '<p>Hi {{first_name}},</p><p>I''m excited to share our tailored proposal for {{lead_company}}.</p><p><strong>Investment:</strong> {{price}}<br><strong>Timeline:</strong> {{timeline}}</p>',
  'Hi {{first_name}}, please find our proposal...',
  ARRAY['first_name','lead_company','price','timeline'], 'proposal'
WHERE NOT EXISTS (SELECT 1 FROM email_templates WHERE name='proposal');

-- Agent memory (unique by key)
INSERT INTO agent_memory (key, value, category, importance)
SELECT 'primary_goal',
  '"Generate qualified leads, nurture prospects through personalized AI-driven outreach, and drive conversions for Patience AI"',
  'goals', 10
WHERE NOT EXISTS (SELECT 1 FROM agent_memory WHERE key='primary_goal');

INSERT INTO agent_memory (key, value, category, importance)
SELECT 'company_context',
  '{"name":"Patience AI","website":"https://patienceai.in","industry":"AI / SaaS","target_market":"B2B companies seeking AI automation"}',
  'context', 9
WHERE NOT EXISTS (SELECT 1 FROM agent_memory WHERE key='company_context');

INSERT INTO agent_memory (key, value, category, importance)
SELECT 'target_personas',
  '{"ideal_customer":"B2B companies 10-500 employees","pain_points":["manual processes","poor lead quality","slow follow-up"],"decision_makers":["CEO","VP Sales","Head of Growth"]}',
  'context', 8
WHERE NOT EXISTS (SELECT 1 FROM agent_memory WHERE key='target_personas');

INSERT INTO agent_memory (key, value, category, importance)
SELECT 'performance_metrics',
  '{"total_leads_processed":0,"emails_sent":0,"replies_received":0,"meetings_booked":0,"deals_closed":0}',
  'metrics', 9
WHERE NOT EXISTS (SELECT 1 FROM agent_memory WHERE key='performance_metrics');

INSERT INTO agent_memory (key, value, category, importance)
SELECT 'last_run_summary', '"Agent initialized. Ready to begin operations for Patience AI."', 'state', 6
WHERE NOT EXISTS (SELECT 1 FROM agent_memory WHERE key='last_run_summary');

-- System config
INSERT INTO system_config (key, value) VALUES ('initialized', 'true') ON CONFLICT (key) DO UPDATE SET value='true';
INSERT INTO system_config (key, value) VALUES ('version', '1.0.0') ON CONFLICT (key) DO UPDATE SET value='1.0.0';
INSERT INTO system_config (key, value) VALUES ('setup_completed_at', NOW()::TEXT) ON CONFLICT (key) DO UPDATE SET value=NOW()::TEXT;
INSERT INTO system_config (key, value) VALUES ('agent_running', 'false') ON CONFLICT (key) DO NOTHING;
INSERT INTO system_config (key, value) VALUES ('company_name', 'Patience AI') ON CONFLICT (key) DO UPDATE SET value='Patience AI';
INSERT INTO system_config (key, value) VALUES ('website', 'https://patienceai.in') ON CONFLICT (key) DO UPDATE SET value='https://patienceai.in';

-- Activity log
INSERT INTO activity_logs (entity_type, action, actor_type, details, level) VALUES
  ('system', 'NEXUS initialized for Patience AI', 'system', '{"version":"1.0.0","company":"Patience AI","website":"patienceai.in"}', 'info'),
  ('system', 'Database seeded with initial data', 'system', '{"tables_seeded":["leads","email_templates","agent_memory"]}', 'info');

-- Business settings
UPDATE settings SET value='Patience AI'           WHERE category='business' AND key='company_name';
UPDATE settings SET value='AI / SaaS'             WHERE category='business' AND key='industry';
UPDATE settings SET value='https://patienceai.in' WHERE category='business' AND key='website';
UPDATE settings SET value='growth@patienceai.in'  WHERE category='notifications' AND key='alert_email';

-- Email settings (SMTP pre-filled)
UPDATE settings SET value='smtpout.secureserver.net' WHERE category='email' AND key='smtp_host';
UPDATE settings SET value='465'                       WHERE category='email' AND key='smtp_port';
UPDATE settings SET value='growth@patienceai.in'      WHERE category='email' AND key='smtp_user';
UPDATE settings SET value='true'                      WHERE category='email' AND key='smtp_secure';
UPDATE settings SET value='growth@patienceai.in'      WHERE category='email' AND key='from_email';
UPDATE settings SET value='Patience AI'               WHERE category='email' AND key='from_name';

-- AI model
UPDATE settings SET value='anthropic/claude-3-haiku' WHERE category='ai' AND key='model';

-- Agent goal
UPDATE settings SET value='Generate qualified leads for Patience AI, nurture prospects through personalized AI-driven outreach, and drive demo bookings and conversions' WHERE category='agent' AND key='goal';
