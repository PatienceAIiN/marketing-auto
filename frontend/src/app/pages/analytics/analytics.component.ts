import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ScoreGaugeComponent } from '../../components/common/score-gauge.component';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, ScoreGaugeComponent],
  template: `
    <div class="analytics-page fade-in">
      <div class="page-header">
        <div>
          <h1>Analytics</h1>
          <p class="text-secondary text-sm">Business performance insights</p>
        </div>
        <select [(ngModel)]="period" (ngModelChange)="loadAll()">
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
          <option value="1y">Last year</option>
        </select>
      </div>

      <!-- Overview Cards -->
      @if (overview()) {
        <div class="overview-grid">
          <div class="card metric-card">
            <div class="metric-icon" style="background: var(--accent-cyan-dim); color: var(--accent-cyan)">
              <span class="material-icons">people</span>
            </div>
            <div class="metric-data">
              <span class="metric-value">{{ overview()!.leads?.in_period || 0 }}</span>
              <span class="metric-label">New Leads</span>
            </div>
            <div class="metric-trend positive">
              +{{ overview()!.leads?.in_period || 0 }}
            </div>
          </div>

          <div class="card metric-card">
            <div class="metric-icon" style="background: var(--accent-violet-dim); color: var(--accent-violet)">
              <span class="material-icons">email</span>
            </div>
            <div class="metric-data">
              <span class="metric-value">{{ overview()!.emails?.total_sent || 0 }}</span>
              <span class="metric-label">Emails Sent</span>
            </div>
            <div class="metric-trend">
              {{ overview()!.emails?.open_rate || 0 }}% open
            </div>
          </div>

          <div class="card metric-card">
            <div class="metric-icon" style="background: var(--accent-emerald-dim); color: var(--accent-emerald)">
              <span class="material-icons">task_alt</span>
            </div>
            <div class="metric-data">
              <span class="metric-value">{{ overview()!.tasks?.completed || 0 }}</span>
              <span class="metric-label">Tasks Done</span>
            </div>
            <div class="metric-trend">
              {{ getTaskSuccessRate() }}% success
            </div>
          </div>

          <div class="card metric-card">
            <div class="metric-icon" style="background: var(--accent-amber-dim); color: var(--accent-amber)">
              <span class="material-icons">handshake</span>
            </div>
            <div class="metric-data">
              <span class="metric-value">{{ overview()!.closedDeals || 0 }}</span>
              <span class="metric-label">Deals Closed</span>
            </div>
          </div>
        </div>
      }

      <!-- Charts Row -->
      <div class="charts-row">
        <!-- Lead Stage Distribution -->
        @if (leadAnalytics()) {
          <div class="card">
            <h3>Lead Pipeline</h3>
            <div class="stage-chart">
              @for (stage of leadAnalytics()!.stageDistribution; track stage.stage) {
                <div class="chart-bar-item">
                  <div class="bar-label">
                    <span class="stage-name">{{ stage.stage | titlecase }}</span>
                    <span class="stage-count font-mono">{{ stage.count }}</span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill stage-{{ stage.stage }}"
                      [style.width.%]="getBarWidth(stage.count, maxStageCount)">
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Email Performance -->
        @if (campaignAnalytics()) {
          <div class="card">
            <h3>Email Performance (30 days)</h3>
            <div class="email-chart">
              @for (day of campaignAnalytics()!.emailMetrics.slice(-14); track day.date) {
                <div class="day-bar">
                  <div class="bars">
                    <div class="bar sent" [style.height.px]="getBarHeight(day.sent, maxEmailCount)" title="Sent: {{ day.sent }}"></div>
                    <div class="bar opened" [style.height.px]="getBarHeight(day.opened, maxEmailCount)" title="Opened: {{ day.opened }}"></div>
                  </div>
                  <span class="day-label font-mono">{{ formatDay(day.date) }}</span>
                </div>
              }
            </div>
            <div class="chart-legend">
              <span class="legend-item"><span class="dot sent"></span> Sent</span>
              <span class="legend-item"><span class="dot opened"></span> Opened</span>
            </div>
          </div>
        }
      </div>

      <!-- Agent & Lead Score -->
      <div class="bottom-row">
        <!-- Agent Performance -->
        @if (agentAnalytics()) {
          <div class="card">
            <h3>Agent Performance</h3>
            <div class="agent-stats">
              <div class="agent-stat">
                <app-score-gauge [score]="agentAnalytics()!.taskStats?.success_rate || 0" [size]="80" />
                <span class="agent-stat-label">Success Rate</span>
              </div>
              <div class="agent-numbers">
                <div class="number-item">
                  <span class="n-value font-mono text-cyan">{{ agentAnalytics()!.taskStats?.total_created || 0 }}</span>
                  <span class="n-label">Total Tasks</span>
                </div>
                <div class="number-item">
                  <span class="n-value font-mono text-emerald">{{ agentAnalytics()!.taskStats?.completed || 0 }}</span>
                  <span class="n-label">Completed</span>
                </div>
                <div class="number-item">
                  <span class="n-value font-mono text-amber">{{ agentAnalytics()!.taskStats?.pending || 0 }}</span>
                  <span class="n-label">Pending</span>
                </div>
                <div class="number-item">
                  <span class="n-value font-mono text-crimson">{{ agentAnalytics()!.taskStats?.failed || 0 }}</span>
                  <span class="n-label">Failed</span>
                </div>
              </div>
            </div>

            <div class="action-breakdown">
              <h4>Action Types</h4>
              @for (action of agentAnalytics()!.actionBreakdown; track action.action_type) {
                <div class="action-item">
                  <span class="action-type">{{ action.action_type }}</span>
                  <div class="action-bar">
                    <div class="action-fill" [style.width.%]="(action.count / maxActionCount) * 100"></div>
                  </div>
                  <span class="action-count font-mono">{{ action.count }}</span>
                </div>
              }
            </div>
          </div>
        }

        <!-- Source Breakdown -->
        @if (leadAnalytics()) {
          <div class="card">
            <h3>Lead Sources</h3>
            <div class="sources-list">
              @for (source of leadAnalytics()!.sourceBreakdown; track source.source) {
                <div class="source-item">
                  <span class="source-icon material-icons">{{ getSourceIcon(source.source) }}</span>
                  <div class="source-data">
                    <span class="source-name">{{ source.source || 'Unknown' }}</span>
                    <div class="source-bar">
                      <div class="source-fill" [style.width.%]="getBarWidth(source.count, leadAnalytics()!.sourceBreakdown[0]?.count)"></div>
                    </div>
                  </div>
                  <span class="source-count font-mono">{{ source.count }}</span>
                </div>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .analytics-page { max-width: 1400px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
      h1 { font-size: 1.75rem; }

      select { max-width: 160px; }
    }

    .overview-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }

    .metric-card {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .metric-icon {
      width: 44px; height: 44px;
      border-radius: var(--radius-md);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      .material-icons { font-size: 22px; }
    }

    .metric-data { flex: 1; }
    .metric-value { display: block; font-size: 1.6rem; font-weight: 800; color: var(--text-primary); font-family: var(--font-display); }
    .metric-label { font-size: 12px; color: var(--text-secondary); }
    .metric-trend { font-size: 12px; color: var(--accent-emerald); font-family: var(--font-mono); &.positive { color: var(--accent-emerald); } }

    .charts-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 20px;
    }

    .stage-chart { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }

    .chart-bar-item { display: flex; flex-direction: column; gap: 4px; }

    .bar-label {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .bar-track {
      height: 8px;
      background: var(--bg-elevated);
      border-radius: var(--radius-full);
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: var(--radius-full);
      transition: width 0.8s ease;

      &.stage-new { background: var(--text-secondary); }
      &.stage-contacted { background: var(--accent-cyan); }
      &.stage-qualified { background: var(--accent-amber); }
      &.stage-proposal { background: var(--accent-violet); }
      &.stage-negotiation { background: var(--accent-amber); }
      &.stage-won { background: var(--accent-emerald); }
      &.stage-lost { background: var(--accent-crimson); }
    }

    .email-chart {
      display: flex;
      align-items: flex-end;
      gap: 4px;
      height: 120px;
      padding: 8px 0;
      overflow-x: auto;
    }

    .day-bar { display: flex; flex-direction: column; align-items: center; gap: 4px; flex-shrink: 0; }

    .bars {
      display: flex;
      align-items: flex-end;
      gap: 2px;
      height: 80px;
    }

    .bar {
      width: 10px;
      border-radius: 2px 2px 0 0;
      min-height: 2px;
      transition: height 0.5s ease;

      &.sent { background: var(--accent-violet); }
      &.opened { background: var(--accent-cyan); }
    }

    .day-label { font-size: 9px; color: var(--text-muted); }

    .chart-legend {
      display: flex;
      gap: 16px;
      padding-top: 8px;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .dot {
      width: 8px; height: 8px;
      border-radius: 50%;
      &.sent { background: var(--accent-violet); }
      &.opened { background: var(--accent-cyan); }
    }

    .bottom-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }

    .agent-stats {
      display: flex;
      align-items: center;
      gap: 24px;
      padding: 16px 0;
    }

    .agent-stat { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .agent-stat-label { font-size: 11px; color: var(--text-secondary); }

    .agent-numbers {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      flex: 1;
    }

    .number-item { display: flex; flex-direction: column; gap: 2px; }
    .n-value { font-size: 1.5rem; font-weight: 700; }
    .n-label { font-size: 11px; color: var(--text-muted); }

    .action-breakdown { margin-top: 16px; h4 { font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 10px; } }

    .action-item {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 6px;
      font-size: 12px;
    }

    .action-type { color: var(--text-secondary); min-width: 120px; }
    .action-bar { flex: 1; height: 4px; background: var(--bg-elevated); border-radius: 2px; overflow: hidden; }
    .action-fill { height: 100%; background: var(--accent-cyan); transition: width 0.5s ease; }
    .action-count { color: var(--text-muted); font-size: 11px; }

    .sources-list { display: flex; flex-direction: column; gap: 12px; margin-top: 16px; }

    .source-item { display: flex; align-items: center; gap: 10px; }
    .source-icon { color: var(--text-secondary); font-size: 18px; }
    .source-data { flex: 1; }
    .source-name { font-size: 13px; color: var(--text-primary); display: block; margin-bottom: 4px; }
    .source-bar { height: 4px; background: var(--bg-elevated); border-radius: 2px; overflow: hidden; }
    .source-fill { height: 100%; background: var(--accent-violet); transition: width 0.5s ease; }
    .source-count { font-size: 13px; color: var(--text-secondary); min-width: 30px; text-align: right; }

    @media (max-width: 1200px) {
      .overview-grid { grid-template-columns: repeat(2, 1fr); }
      .charts-row, .bottom-row { grid-template-columns: 1fr; }
    }
  `],
})
export class AnalyticsComponent implements OnInit {
  overview = signal<Record<string, unknown> | null>(null);
  leadAnalytics = signal<Record<string, unknown> | null>(null);
  campaignAnalytics = signal<Record<string, unknown> | null>(null);
  agentAnalytics = signal<Record<string, unknown> | null>(null);
  period = '30d';
  maxStageCount = 1;
  maxEmailCount = 1;
  maxActionCount = 1;

  constructor(private api: ApiService) {}

  ngOnInit(): void { this.loadAll(); }

  loadAll(): void {
    this.api.get('/analytics/overview', { period: this.period }).subscribe({
      next: (res) => { if (res.success) this.overview.set(res.data as Record<string, unknown>); },
    });

    this.api.get('/analytics/leads').subscribe({
      next: (res) => {
        if (res.success) {
          this.leadAnalytics.set(res.data as Record<string, unknown>);
          const distribution = (res.data as { stageDistribution: { count: number }[] })?.stageDistribution || [];
          this.maxStageCount = Math.max(1, ...distribution.map((s: { count: number }) => Number(s.count)));
        }
      },
    });

    this.api.get('/analytics/campaigns').subscribe({
      next: (res) => {
        if (res.success) {
          this.campaignAnalytics.set(res.data as Record<string, unknown>);
          const metrics = (res.data as { emailMetrics: { sent: number }[] })?.emailMetrics || [];
          this.maxEmailCount = Math.max(1, ...metrics.map((m: { sent: number }) => Number(m.sent)));
        }
      },
    });

    this.api.get('/analytics/agent').subscribe({
      next: (res) => {
        if (res.success) {
          this.agentAnalytics.set(res.data as Record<string, unknown>);
          const actions = (res.data as { actionBreakdown: { count: number }[] })?.actionBreakdown || [];
          this.maxActionCount = Math.max(1, ...actions.map((a: { count: number }) => Number(a.count)));
        }
      },
    });
  }

  getBarWidth(count: number | string, max: number | string): number {
    const c = Number(count);
    const m = Number(max);
    if (m === 0) return 0;
    return (c / m) * 100;
  }

  getBarHeight(count: number | string, max: number | string): number {
    const c = Number(count);
    const m = Number(max);
    if (m === 0) return 2;
    return Math.max(2, (c / m) * 60);
  }

  getTaskSuccessRate(): number {
    const stats = this.agentAnalytics()?.['taskStats'] as { success_rate?: number } || {};
    return Number(stats?.success_rate) || 0;
  }

  formatDay(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).replace(',', '');
  }

  getSourceIcon(source: string): string {
    const icons: Record<string, string> = {
      linkedin: 'people',
      website: 'language',
      referral: 'share',
      cold_outreach: 'email',
      inbound: 'download',
      manual: 'person_add',
    };
    return icons[source] || 'help_outline';
  }
}
