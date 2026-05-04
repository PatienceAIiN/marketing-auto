import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SocketService } from '../../services/socket.service';
import { AgentStore } from '../../store/agent.store';
import { AuthService } from '../../services/auth.service';
import { StatCardComponent } from '../../components/cards/stat-card.component';
import { ActivityFeedComponent } from '../../components/common/activity-feed.component';
import { AgentFlowVizComponent } from '../../components/common/agent-flow-viz.component';
import { SpinnerComponent } from '../../components/common/spinner.component';
import { ScoreGaugeComponent } from '../../components/common/score-gauge.component';

interface DashboardStats {
  leads: { total: number; hot: number; new_this_month: number; won: number; avg_score: number };
  emails: { total_sent: number; total_opened: number; total_clicked: number; sent_this_week: number; open_rate: number };
  tasks: { total: number; pending_approval: number; completed_this_week: number; failed: number };
  campaigns: { total: number; running: number; completed: number };
  agent: { running: boolean; currentStep: string | null; lastRunAt: string | null };
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, StatCardComponent, ActivityFeedComponent, AgentFlowVizComponent, SpinnerComponent, ScoreGaugeComponent],
  template: `
    <div class="dashboard fade-in">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1>Command Center</h1>
          <p class="text-secondary text-sm">Welcome back, {{ userName }}. Here's your business at a glance.</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary" (click)="loadStats()" [disabled]="loading()">
            <span class="material-icons" [class.spinning]="loading()">refresh</span>
            Refresh
          </button>
          <a routerLink="/agent" class="btn btn-primary">
            <span class="material-icons">smart_toy</span>
            Agent Engine
          </a>
        </div>
      </div>

      <!-- Loading state -->
      @if (loading() && !stats()) {
        <div class="loading-grid">
          @for (i of [1,2,3,4]; track i) {
            <div class="skeleton" style="height: 120px; border-radius: 12px;"></div>
          }
        </div>
      }

      @if (stats()) {
        <!-- Stat Cards -->
        <div class="stats-grid">
          <app-stat-card
            [value]="stats()!.leads.total"
            label="Total Leads"
            icon="people"
            iconColor="var(--accent-cyan)"
            iconBg="var(--accent-cyan-dim)"
            [subValue]="stats()!.leads.new_this_month + ' this month'"
            subLabel="New"
          />
          <app-stat-card
            [value]="stats()!.leads.hot"
            label="Hot Leads"
            icon="local_fire_department"
            iconColor="var(--accent-crimson)"
            iconBg="var(--accent-crimson-dim)"
            [glowing]="stats()!.leads.hot > 0"
          />
          <app-stat-card
            [value]="stats()!.emails.total_sent"
            label="Emails Sent"
            icon="email"
            iconColor="var(--accent-violet)"
            iconBg="var(--accent-violet-dim)"
            [subValue]="stats()!.emails.open_rate + '% open rate'"
            subLabel="Rate"
          />
          <app-stat-card
            [value]="stats()!.tasks.pending_approval"
            label="Pending Approval"
            icon="pending_actions"
            iconColor="var(--accent-amber)"
            iconBg="var(--accent-amber-dim)"
            [subValue]="stats()!.tasks.completed_this_week + ' done this week'"
            subLabel="Completed"
          />
        </div>

        <!-- Agent Status + Activity -->
        <div class="main-grid">
          <!-- Agent Panel -->
          <div class="card agent-panel">
            <div class="panel-header">
              <h3>
                <span class="material-icons">smart_toy</span>
                AI Agent Status
              </h3>
              <div class="agent-indicator" [class.active]="agentStore.isRunning()">
                <div class="indicator-dot"></div>
                <span>{{ agentStore.isRunning() ? 'Running' : 'Idle' }}</span>
              </div>
            </div>

            <!-- Flow visualization -->
            <app-agent-flow-viz [currentStep]="agentStore.currentStep() || ''" />

            <!-- Recent steps -->
            <div class="agent-steps">
              @for (step of agentStore.steps().slice(0, 5); track step.timestamp) {
                <div class="agent-step-item">
                  <div class="step-badge">{{ step.step }}</div>
                  <span class="step-message">{{ step.message }}</span>
                  <span class="step-time font-mono">{{ formatTime(step.timestamp) }}</span>
                </div>
              }
              @if (agentStore.steps().length === 0) {
                <div class="empty-state" style="padding: 20px">
                  <p style="font-size: 13px; color: var(--text-muted)">No agent activity yet. Trigger a run from the Agent Engine.</p>
                </div>
              }
            </div>

            <a routerLink="/agent" class="btn btn-ghost btn-sm" style="margin-top: 12px; width: 100%; justify-content: center">
              View Agent Engine →
            </a>
          </div>

          <!-- Activity Feed -->
          <div class="card activity-panel">
            <div class="panel-header">
              <h3>
                <span class="material-icons">history</span>
                Recent Activity
              </h3>
              <a routerLink="/logs" class="btn btn-ghost btn-sm">View all</a>
            </div>
            <app-activity-feed [activities]="activities" />
          </div>
        </div>

        <!-- Funnel + Hot Leads -->
        <div class="bottom-grid">
          <!-- Funnel -->
          <div class="card">
            <div class="panel-header">
              <h3>
                <span class="material-icons">filter_alt</span>
                Lead Funnel
              </h3>
              <a routerLink="/leads" class="btn btn-ghost btn-sm">View leads</a>
            </div>
            <div class="funnel-chart">
              @for (stage of funnelData; track stage.stage) {
                <div class="funnel-stage">
                  <div class="funnel-label">
                    <span class="stage-name">{{ stage.stage | titlecase }}</span>
                    <span class="stage-count font-mono">{{ stage.count }}</span>
                  </div>
                  <div class="funnel-bar">
                    <div class="funnel-fill stage-{{ stage.stage }}"
                      [style.width.%]="getFunnelWidth(stage.count)"></div>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Quick Stats -->
          <div class="card">
            <div class="panel-header">
              <h3>
                <span class="material-icons">insights</span>
                Performance
              </h3>
            </div>
            <div class="perf-grid">
              <div class="perf-item">
                <app-score-gauge [score]="stats()!.leads.avg_score || 0" [size]="70" />
                <span class="perf-label">Avg Lead Score</span>
              </div>
              <div class="perf-item">
                <app-score-gauge [score]="stats()!.emails.open_rate || 0" [size]="70" />
                <span class="perf-label">Email Open Rate</span>
              </div>
              <div class="perf-item">
                <div class="perf-number text-emerald">{{ stats()!.leads.won }}</div>
                <span class="perf-label">Deals Won</span>
              </div>
              <div class="perf-item">
                <div class="perf-number text-cyan">{{ stats()!.campaigns.running }}</div>
                <span class="perf-label">Active Campaigns</span>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .dashboard { max-width: 1400px; }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 28px;

      h1 { font-size: 1.75rem; margin-bottom: 4px; }
    }

    .header-actions { display: flex; gap: 12px; }

    .spinning { animation: spin 1s linear infinite; }

    .loading-grid, .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 24px;
    }

    .main-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 20px;
      margin-bottom: 20px;
    }

    .bottom-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;

      h3 {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 15px;
        font-weight: 700;

        .material-icons { font-size: 18px; color: var(--accent-cyan); }
      }
    }

    .agent-indicator {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--text-secondary);
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);

      .indicator-dot {
        width: 6px; height: 6px;
        border-radius: 50%;
        background: var(--text-muted);
      }

      &.active {
        border-color: rgba(16,185,129,0.3);
        .indicator-dot { background: var(--accent-emerald); animation: pulse 1s infinite; }
        color: var(--accent-emerald);
      }
    }

    .agent-steps {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 200px;
      overflow-y: auto;
    }

    .agent-step-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      animation: slideInLeft 0.3s ease;
    }

    .step-badge {
      font-size: 9px;
      font-weight: 700;
      color: var(--accent-cyan);
      background: var(--accent-cyan-dim);
      padding: 2px 6px;
      border-radius: var(--radius-full);
      white-space: nowrap;
      font-family: var(--font-mono);
    }

    .step-message {
      flex: 1;
      font-size: 12px;
      color: var(--text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .step-time {
      font-size: 10px;
      color: var(--text-muted);
      flex-shrink: 0;
    }

    .funnel-chart {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .funnel-stage {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .funnel-label {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .stage-name { text-transform: capitalize; }
    .stage-count { font-family: var(--font-mono); color: var(--text-primary); }

    .funnel-bar {
      height: 6px;
      background: var(--bg-elevated);
      border-radius: var(--radius-full);
      overflow: hidden;
    }

    .funnel-fill {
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

    .perf-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }

    .perf-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 16px;
      background: var(--bg-elevated);
      border-radius: var(--radius-lg);
    }

    .perf-number {
      font-family: var(--font-display);
      font-size: 2rem;
      font-weight: 800;
    }

    .perf-label {
      font-size: 11px;
      color: var(--text-secondary);
      text-align: center;
    }

    @media (max-width: 1200px) {
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
      .main-grid { grid-template-columns: 1fr; }
      .bottom-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class DashboardComponent implements OnInit, OnDestroy {
  stats = signal<DashboardStats | null>(null);
  loading = signal(true);
  activities: unknown[] = [];
  funnelData: { stage: string; count: number }[] = [];

  private subscriptions = new Subscription();

  get userName(): string {
    return this.authService.getUser()?.full_name?.split(' ')[0] || 'there';
  }

  constructor(
    private api: ApiService,
    private socketService: SocketService,
    public agentStore: AgentStore,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.loadStats();
    this.loadActivity();
    this.loadFunnel();

    // Real-time stats update
    this.subscriptions.add(
      this.socketService.statsUpdated$.subscribe(() => {
        this.loadStats();
      })
    );

    this.subscriptions.add(
      this.socketService.activityLog$.subscribe(() => {
        this.loadActivity();
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadStats(): void {
    this.loading.set(true);
    this.api.get<DashboardStats>('/dashboard/stats').subscribe({
      next: (res) => {
        if (res.success) {
          this.stats.set(res.data);
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadActivity(): void {
    this.api.get<unknown[]>('/dashboard/activity', { limit: 20 }).subscribe({
      next: (res) => {
        if (res.success) {
          this.activities = res.data || [];
        }
      },
    });
  }

  loadFunnel(): void {
    this.api.get<{ stage: string; count: number }[]>('/dashboard/funnel').subscribe({
      next: (res) => {
        if (res.success) {
          this.funnelData = res.data || [];
        }
      },
    });
  }

  getFunnelWidth(count: number): number {
    const maxCount = Math.max(...this.funnelData.map(s => parseInt(s.count as unknown as string)));
    if (maxCount === 0) return 0;
    return (parseInt(count as unknown as string) / maxCount) * 100;
  }

  formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    return `${Math.floor(diffMins / 60)}h`;
  }
}
