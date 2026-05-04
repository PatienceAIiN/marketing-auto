-- NEXUS AI Business Operating System
-- Migration 002: Settings table

CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category VARCHAR(100) NOT NULL,
  key VARCHAR(255) NOT NULL,
  value TEXT,
  value_json JSONB,
  label VARCHAR(255),
  description TEXT,
  input_type VARCHAR(50) DEFAULT 'text',
  is_sensitive BOOLEAN DEFAULT FALSE,
  is_public BOOLEAN DEFAULT FALSE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(category, key)
);

CREATE INDEX IF NOT EXISTS idx_settings_category ON settings(category);

DROP TRIGGER IF EXISTS update_settings_updated_at ON settings;
CREATE TRIGGER update_settings_updated_at
  BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default settings
INSERT INTO settings (category, key, value, label, description, input_type, is_sensitive, sort_order) VALUES
-- AI Settings
('ai', 'openrouter_api_key', '', 'OpenRouter API Key', 'API key for OpenRouter AI service', 'password', TRUE, 1),
('ai', 'model', 'anthropic/claude-3-haiku', 'AI Model', 'Default AI model to use', 'select', FALSE, 2),
('ai', 'max_tokens', '2000', 'Max Tokens', 'Maximum tokens per AI response', 'number', FALSE, 3),
('ai', 'temperature', '0.7', 'Temperature', 'AI creativity level (0.0 - 1.0)', 'number', FALSE, 4),
('ai', 'quality_threshold', '70', 'Quality Threshold', 'Minimum quality score (0-100) before task approval', 'number', FALSE, 5),

-- Email Settings
('email', 'smtp_host', '', 'SMTP Host', 'Email server hostname', 'text', FALSE, 1),
('email', 'smtp_port', '587', 'SMTP Port', 'Email server port', 'number', FALSE, 2),
('email', 'smtp_user', '', 'SMTP Username', 'Email account username', 'text', FALSE, 3),
('email', 'smtp_pass', '', 'SMTP Password', 'Email account password', 'password', TRUE, 4),
('email', 'smtp_secure', 'false', 'Use TLS', 'Enable TLS/SSL connection', 'boolean', FALSE, 5),
('email', 'from_name', 'NEXUS AI', 'From Name', 'Sender display name', 'text', FALSE, 6),
('email', 'from_email', '', 'From Email', 'Sender email address', 'email', FALSE, 7),
('email', 'daily_send_limit', '500', 'Daily Send Limit', 'Maximum emails per day', 'number', FALSE, 8),

-- Agent Settings
('agent', 'enabled', 'true', 'Agent Enabled', 'Enable/disable the AI agent', 'boolean', FALSE, 1),
('agent', 'mode', 'supervised', 'Agent Mode', 'supervised = require approval, autonomous = auto-execute', 'select', FALSE, 2),
('agent', 'goal', 'Generate qualified leads, nurture prospects, and close deals through personalized AI-driven outreach', 'Primary Goal', 'The main objective for the AI agent', 'textarea', FALSE, 3),
('agent', 'run_interval_minutes', '60', 'Run Interval (minutes)', 'How often the agent loop runs', 'number', FALSE, 4),
('agent', 'max_tasks_per_run', '10', 'Max Tasks Per Run', 'Maximum tasks created per agent cycle', 'number', FALSE, 5),
('agent', 'auto_score_leads', 'true', 'Auto Score Leads', 'Automatically score leads based on activity', 'boolean', FALSE, 6),
('agent', 'hot_lead_threshold', '75', 'Hot Lead Threshold', 'Score above which a lead is marked hot', 'number', FALSE, 7),

-- Business Settings
('business', 'company_name', 'My Company', 'Company Name', 'Your company name', 'text', FALSE, 1),
('business', 'industry', 'Technology', 'Industry', 'Your business industry', 'text', FALSE, 2),
('business', 'timezone', 'UTC', 'Timezone', 'Default timezone', 'select', FALSE, 3),
('business', 'currency', 'USD', 'Currency', 'Default currency', 'select', FALSE, 4),
('business', 'website', '', 'Website URL', 'Your company website', 'url', FALSE, 5),

-- Notification Settings
('notifications', 'email_alerts', 'true', 'Email Alerts', 'Receive email notifications', 'boolean', FALSE, 1),
('notifications', 'hot_lead_alert', 'true', 'Hot Lead Alerts', 'Alert when lead score exceeds threshold', 'boolean', FALSE, 2),
('notifications', 'task_approval_alert', 'true', 'Task Approval Alerts', 'Alert when tasks need approval', 'boolean', FALSE, 3),
('notifications', 'agent_error_alert', 'true', 'Agent Error Alerts', 'Alert when agent encounters errors', 'boolean', FALSE, 4),
('notifications', 'daily_summary', 'true', 'Daily Summary', 'Receive daily activity summary', 'boolean', FALSE, 5),
('notifications', 'alert_email', '', 'Alert Email', 'Email address for admin alerts', 'email', FALSE, 6)

ON CONFLICT (category, key) DO NOTHING;
