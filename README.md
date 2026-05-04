# NEXUS — AI Business Operating System

> Dark Industrial Luxury meets Agentic AI. A full-stack autonomous business operations platform built with Angular 18 + Node.js/Express + NeonDB + OpenRouter.

---

## Architecture Overview

```
nexus/
├── backend/          Node.js 20 + Express 4 + Socket.IO + Bull
├── frontend/         Angular 18 (standalone) + Angular Material
├── docker-compose.yml
└── .env.example
```

**Backend stack:** Express · PostgreSQL (NeonDB) · Socket.IO · Bull (Redis queues) · nodemailer · bcryptjs · jsonwebtoken · node-cron

**Frontend stack:** Angular 18 · Angular Material · ng2-charts (Chart.js) · socket.io-client · date-fns · PapaParse

---

## Quick Start

### Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 20.0.0 |
| npm | ≥ 9.0.0 |
| Redis | ≥ 7.0 (optional — queues disabled without it) |
| PostgreSQL | NeonDB (cloud) or local PG ≥ 14 |

### 1. Clone & configure

```bash
git clone <repo> nexus
cd nexus
cp .env.example backend/.env
```

Edit `backend/.env` with your values (see Environment Variables below).

### 2. Start backend

```bash
cd backend
npm install
npm run migrate     # runs DB migrations + seed data
npm start           # starts on port 5000
```

### 3. Start frontend

```bash
cd frontend
npm install
npm start           # starts on http://localhost:4200
```

### 4. First-time setup

Navigate to `http://localhost:4200` — NEXUS will detect no setup and redirect to the **Setup Wizard**:

1. **Database** — Paste your NeonDB connection string, click Test
2. **AI Engine** — Paste your OpenRouter API key, choose model, click Test
3. **Email (SMTP)** — Fill in SMTP details (GoDaddy defaults pre-filled), send test email
4. **Admin Account** — Create your admin credentials (min 12 chars)
5. **Review & Launch** — Initialize NEXUS

After setup, you're redirected to the login page and then the **Command Center**.

---

## Environment Variables

Copy `.env.example` → `backend/.env`

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | NeonDB connection string: `postgresql://user:pass@host/db?sslmode=require` |
| `OPENROUTER_API_KEY` | ✅ | From https://openrouter.ai — `sk-or-v1-...` |
| `AI_MODEL` | ✅ | e.g. `anthropic/claude-3-haiku` or `openai/gpt-4o-mini` |
| `JWT_SECRET` | ✅ | Random 64+ char string |
| `REFRESH_SECRET` | ✅ | Different random 64+ char string |
| `COOKIE_SECRET` | ✅ | Another random string |
| `SMTP_HOST` | ✅ | SMTP server hostname |
| `SMTP_PORT` | ✅ | Usually 465 (SSL) or 587 (TLS) |
| `SMTP_USER` | ✅ | SMTP username / email |
| `SMTP_PASS` | ✅ | SMTP password or app password |
| `FROM_EMAIL` | ✅ | Sender address |
| `REDIS_URL` | ⚪ | `redis://localhost:6379` — queues disabled if absent |
| `FRONTEND_URL` | ⚪ | CORS origin, default `http://localhost:4200` |
| `PORT` | ⚪ | Backend port, default `5000` |
| `NODE_ENV` | ⚪ | `development` or `production` |

### Generate secrets quickly

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## Docker Compose (Production)

```bash
# Set required env vars in a .env at project root
cp .env.example .env
# Edit .env with production values

docker compose up -d
# Backend: http://localhost:5000
# Frontend: http://localhost:80
```

---

## Features

### Command Center (Dashboard)
- Live stat cards with animated counters: Active Campaigns, Pending Tasks, Hot Leads, Emails Today, AI Actions, System Health
- Real-time Activity Feed via Socket.IO
- Pending Approval Queue with bulk approve/reject
- Hot Leads panel (leads score > 70 or stage = 'hot') with amber pulse animation
- AI Agent Status widget with countdown to next run

### AI Agent Engine
- 10-step agentic loop: Goal → Plan → Generate → Score → Create Tasks → Await Approval → Execute → Evaluate → Update Memory → Loop
- Animated SVG flowchart showing current step with cyan glow
- Modes: **Approval Required** (all tasks need human sign-off) / **Full Automation** (auto-executes)
- Quality threshold slider — AI retries content until score ≥ threshold
- Agent Memory: persists learnings across loop iterations
- Manual trigger + Emergency Stop (Founder Override)

### Task Management (Kanban)
- 5 columns: Pending Approval → Approved → Executing → Completed → Failed
- Per-task confidence score bar (red < 50, amber 50–74, cyan 75–89, green ≥ 90)
- AI reasoning visible on each card
- Task Detail Modal: full content editor, execution timeline, retry history
- Bulk approve/reject

### Campaigns
- Types: Newsletter · Outreach · Drip · Follow-up · Social
- AI-generated campaign content with typewriter effect
- Audience targeting: all leads / by stage / by score / by tag / CSV upload
- Drip sequence builder with send-time scheduling
- Per-campaign analytics: open rate, click rate, reply rate, conversion

### Conversations
- Split-pane: list (35%) + thread (65%)
- AI suggestion bar: preview AI reply, click to send or edit
- Human Takeover: locks conversation, pauses AI, sends alert email to admin
- Intent detection on incoming messages (buy / demo / support / human / unsubscribe)
- Hot lead detection with urgent toast notification

### Lead Management
- Views: Table · Card Grid · Pipeline (Kanban by stage)
- Auto-scoring: opens (+10), clicks (+15), replies (+25), intent keywords (+20), time (+5–15)
- CSV import/export (PapaParse)
- Lead detail: full timeline, email history, conversation threads, notes
- Stages: New → Contacted → Warm → Hot → Demo → Converted / Lost

### Analytics
- Date range picker: Today / 7D / 30D / 90D / Custom
- Email Performance: sent vs opened vs clicked vs replied (line chart)
- Campaign Comparison: bar chart
- Lead Funnel: stage conversion
- Task Breakdown: pie chart
- Agent Performance: loop stats, success rates

### Activity Logs
- Real-time via Socket.IO (new rows slide in at top)
- Color-coded: cyan = AI, amber = pending, green = success, red = failed
- Full request/response payload viewer with JSON syntax highlighting
- Retry failed AI actions

### Settings
- **Agent tab**: Work 365 toggle, Emergency Stop, mode, interval, threshold
- **Email tab**: SMTP config with live test (sends real email)
- **AI tab**: API key, model, temperature, max tokens, live test
- **Rate Limits tab**: email/task/AI calls per hour with visual gauges
- **Notifications tab**: toggles per notification type
- **Danger Zone**: clear queues, reset memory, export data, delete all leads

---

## API Reference

All endpoints return `{ success: boolean, data: any, error?: string, meta?: any }`.

### Setup (no auth required)
```
POST /api/setup/test-db          Test NeonDB connection
POST /api/setup/test-ai          Test OpenRouter with real call
POST /api/setup/test-email       Send test email via SMTP
POST /api/setup/initialize       Create admin + write settings + run migrations
GET  /api/setup/status           Check if system initialized
```

### Auth
```
POST /api/auth/login             Returns JWT + user
POST /api/auth/logout
GET  /api/auth/me
POST /api/auth/refresh
```

### Dashboard
```
GET /api/dashboard/stats         activeCampaigns, pendingTasks, hotLeads, emailsToday...
GET /api/dashboard/activity      Last 50 activity log entries
GET /api/dashboard/agent-status  Current agent loop state
```

### Tasks `GET|POST|PUT|PATCH|DELETE /api/tasks`
```
PATCH /api/tasks/:id/approve
PATCH /api/tasks/:id/reject
PATCH /api/tasks/bulk-approve    { taskIds: [...] }
POST  /api/tasks/:id/retry
```

### Leads `GET|POST|PUT|DELETE /api/leads`
```
GET   /api/leads/:id             includes conversations, emails, timeline
PATCH /api/leads/:id/stage
POST  /api/leads/:id/note
POST  /api/leads/import-csv
GET   /api/leads/export-csv
```

### Campaigns `GET|POST|PUT|DELETE /api/campaigns`
```
PATCH /api/campaigns/:id/status  activate|pause|complete
POST  /api/campaigns/:id/generate  AI generates campaign content
```

### Conversations
```
GET   /api/conversations
GET   /api/conversations/:id
POST  /api/conversations/:id/reply
PATCH /api/conversations/:id/takeover
PATCH /api/conversations/:id/resume
POST  /api/conversations/:id/ai-suggest
```

### Agent
```
GET  /api/agent/status
POST /api/agent/trigger           Manually run one loop iteration
POST /api/agent/stop              Founder override stop
PUT  /api/agent/config            Update goal, mode, threshold
```

---

## Socket.IO Events

Connect to `http://localhost:5000` with path `/socket.io`.

### Server → Client
| Event | Payload |
|-------|---------|
| `new_task` | `{ task }` |
| `task_updated` | `{ taskId, status, result }` |
| `new_notification` | `{ notification }` |
| `hot_lead_detected` | `{ lead, conversation }` |
| `human_takeover_requested` | `{ conversation, lead, transcript }` |
| `agent_step` | `{ step: 1-10, label, data }` |
| `activity_log` | `{ log }` |
| `stats_updated` | `{ stats }` |
| `email_sent` | `{ emailId, recipient }` |
| `lead_updated` | `{ lead }` |

---

## Database Schema

Tables created by migrations:

| Table | Description |
|-------|-------------|
| `system_config` | Key-value store for system settings (initialized flag, version) |
| `users` | Admin users with bcrypt hashed passwords |
| `settings` | JSONB settings grouped by category (agent, email, ai, notifications) |
| `leads` | CRM leads with score, stage, tags, metadata |
| `conversations` | Email/chat conversations linked to leads |
| `messages` | Individual messages in conversations |
| `campaigns` | Email campaigns with config and stats JSONB |
| `tasks` | AI-generated tasks with approval workflow |
| `emails` | Email send log with open/click/reply tracking |
| `activity_logs` | Full audit trail of every system action |
| `notifications` | Admin notifications with read status |
| `agent_memory` | Persistent AI agent learnings across loop runs |
| `email_templates` | Reusable email templates |

---

## AI Models (OpenRouter)

Recommended models:

| Model | ID | Best for |
|-------|----|----------|
| Claude 3 Haiku | `anthropic/claude-3-haiku` | Fast, cheap, great for scoring |
| Claude 3.5 Sonnet | `anthropic/claude-3.5-sonnet` | Best quality email generation |
| GPT-4o Mini | `openai/gpt-4o-mini` | Balanced speed/quality |
| Mistral 7B | `mistralai/mistral-7b-instruct` | Budget option |

---

## Development

```bash
# Backend with hot reload
cd backend && npm run dev

# Frontend with hot reload
cd frontend && npm start

# Run migrations manually
cd backend && npm run migrate

# View logs
cd backend && tail -f logs/combined.log
```

---

## Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use strong `JWT_SECRET` and `REFRESH_SECRET` (64+ chars)
- [ ] Configure Redis for Bull queues
- [ ] Set `FRONTEND_URL` to your production domain
- [ ] Enable HTTPS (reverse proxy: nginx/Caddy)
- [ ] Set up database backups (NeonDB handles this automatically)
- [ ] Configure email rate limits in Settings
- [ ] Review agent mode (start with "Approval Required")

---

## License

MIT © NEXUS
