import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SocketService } from '../../services/socket.service';
import { AgentStore } from '../../store/agent.store';
import { ToastService } from '../../services/toast.service';
import { AgentFlowVizComponent } from '../../components/common/agent-flow-viz.component';
import { SpinnerComponent } from '../../components/common/spinner.component';

interface AgentMemoryEntry {
  key: string;
  value: unknown;
  category: string;
  importance: number;
}

@Component({
  selector: 'app-agent-engine',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AgentFlowVizComponent, SpinnerComponent],
  template: `
    <div class="agent-page fade-in">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1>
            <span class="material-icons" style="color: var(--accent-cyan); vertical-align: middle; margin-right: 8px">smart_toy</span>
            Agent Engine
          </h1>
          <p class="text-secondary text-sm">Monitor and control your AI business agent</p>
        </div>
        <div class="header-actions">
          @if (!agentStore.isRunning()) {
            <button class="btn btn-primary" (click)="triggerAgent()">
              <span class="material-icons">play_arrow</span>
              Run Agent Now
            </button>
          } @else {
            <button class="btn btn-danger" (click)="stopAgent()">
              <span class="material-icons">stop</span>
              Stop Agent
            </button>
          }
        </div>
      </div>

      <!-- Agent Status Banner -->
      <div class="status-banner" [class.running]="agentStore.isRunning()" [class.idle]="!agentStore.isRunning()">
        <div class="status-indicator">
          <div class="status-pulse" [class.active]="agentStore.isRunning()"></div>
          <span class="status-label">{{ agentStore.isRunning() ? 'AGENT RUNNING' : 'AGENT IDLE' }}</span>
        </div>
        @if (agentStore.currentStep()) {
          <span class="current-step font-mono">→ {{ agentStore.currentStep() }}</span>
        }
        @if (agentStore.state().lastRunAt) {
          <span class="last-run font-mono text-muted text-xs">
            Last run: {{ formatTime(agentStore.state().lastRunAt!) }}
          </span>
        }
      </div>

      <!-- Flow Visualization -->
      <div class="card flow-card">
        <h3>Agent Processing Pipeline</h3>
        <p class="text-secondary text-sm" style="margin-bottom: 16px">10-step autonomous decision and execution loop</p>
        <app-agent-flow-viz [currentStep]="agentStore.currentStep() || ''" />
      </div>

      <!-- Main Content Grid -->
      <div class="agent-grid">
        <!-- Live Log -->
        <div class="card log-panel">
          <div class="panel-header">
            <h3>
              <span class="material-icons">terminal</span>
              Live Agent Log
            </h3>
            <button class="btn btn-ghost btn-sm" (click)="agentStore.clearSteps()">
              <span class="material-icons">clear_all</span>
            </button>
          </div>

          <div class="log-container">
            @for (step of agentStore.steps(); track step.timestamp) {
              <div class="log-entry" [class.active]="step.step === agentStore.currentStep()">
                <span class="log-time font-mono">{{ formatTime(step.timestamp) }}</span>
                <span class="log-step font-mono">{{ step.step }}</span>
                <span class="log-message">{{ step.message }}</span>
              </div>
            }
            @if (agentStore.steps().length === 0) {
              <div class="empty-log">
                <span class="material-icons">terminal</span>
                <p>Agent log is empty. Run the agent to see activity.</p>
              </div>
            }
          </div>
        </div>

        <!-- Settings Panel -->
        <div class="settings-panel">
          <!-- Configuration -->
          <div class="card">
            <div class="panel-header">
              <h3>
                <span class="material-icons">tune</span>
                Configuration
              </h3>
              <button class="btn btn-primary btn-sm" (click)="saveConfig()">
                <span class="material-icons">save</span>
                Save
              </button>
            </div>

            <form [formGroup]="configForm" class="config-form">
              <div class="form-group">
                <label>AGENT GOAL</label>
                <textarea formControlName="goal" rows="3"></textarea>
              </div>

              <div class="form-group">
                <label>OPERATING MODE</label>
                <select formControlName="mode">
                  <option value="supervised">Supervised</option>
                  <option value="autonomous">Autonomous</option>
                </select>
              </div>

              <div class="form-grid">
                <div class="form-group">
                  <label>RUN INTERVAL (MIN)</label>
                  <input type="number" formControlName="runIntervalMinutes" min="5" max="1440">
                </div>
                <div class="form-group">
                  <label>MAX TASKS/RUN</label>
                  <input type="number" formControlName="maxTasksPerRun" min="1" max="20">
                </div>
              </div>
            </form>
          </div>

          <!-- Memory Panel -->
          <div class="card">
            <div class="panel-header">
              <h3>
                <span class="material-icons">memory</span>
                Agent Memory
              </h3>
              <span class="text-muted text-xs font-mono">{{ memoryEntries().length }} entries</span>
            </div>

            <div class="memory-list">
              @for (entry of memoryEntries(); track entry.key) {
                <div class="memory-entry">
                  <div class="memory-header">
                    <span class="memory-key font-mono">{{ entry.key }}</span>
                    <span class="memory-importance">
                      @for (i of [1,2,3,4,5]; track i) {
                        <span class="imp-dot" [class.filled]="i <= entry.importance"></span>
                      }
                    </span>
                  </div>
                  <div class="memory-value">
                    {{ formatMemoryValue(entry.value) }}
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .agent-page { max-width: 1400px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;

      h1 { font-size: 1.75rem; }
    }

    .header-actions { display: flex; gap: 12px; }

    .status-banner {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 20px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--bg-border);
      margin-bottom: 20px;
      background: var(--bg-surface);

      &.running {
        border-color: rgba(16,185,129,0.3);
        background: var(--accent-emerald-dim);
      }
    }

    .status-indicator {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .status-pulse {
      width: 10px; height: 10px;
      border-radius: 50%;
      background: var(--text-muted);

      &.active {
        background: var(--accent-emerald);
        animation: pulse 1s infinite;
        box-shadow: 0 0 8px var(--accent-emerald);
      }
    }

    .status-label {
      font-weight: 700;
      font-size: 13px;
      font-family: var(--font-mono);
      letter-spacing: 0.05em;
    }

    .current-step {
      font-size: 12px;
      color: var(--accent-cyan);
    }

    .last-run { margin-left: auto; }

    .flow-card {
      margin-bottom: 20px;

      h3 { margin-bottom: 4px; }
    }

    .agent-grid {
      display: grid;
      grid-template-columns: 1fr 380px;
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
        .material-icons { font-size: 18px; color: var(--accent-cyan); }
      }
    }

    .log-container {
      background: var(--bg-void);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      height: 400px;
      overflow-y: auto;
      font-family: var(--font-mono);
      padding: 8px;
    }

    .log-entry {
      display: flex;
      gap: 8px;
      padding: 5px 8px;
      border-radius: var(--radius-sm);
      font-size: 11px;
      animation: slideDown 0.2s ease;

      &:hover { background: var(--bg-elevated); }
      &.active { background: var(--accent-cyan-dim); }
    }

    .log-time { color: var(--text-muted); min-width: 45px; }
    .log-step { color: var(--accent-cyan); min-width: 120px; }
    .log-message { color: var(--text-secondary); }

    .empty-log {
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
      gap: 8px;

      .material-icons { font-size: 32px; }
      p { font-size: 12px; font-family: var(--font-body); }
    }

    .settings-panel {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .config-form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .memory-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 300px;
      overflow-y: auto;
    }

    .memory-entry {
      padding: 10px 12px;
      background: var(--bg-elevated);
      border-radius: var(--radius-md);
      border: 1px solid var(--bg-border);
    }

    .memory-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }

    .memory-key {
      font-size: 11px;
      color: var(--accent-cyan);
    }

    .memory-importance {
      display: flex;
      gap: 2px;
    }

    .imp-dot {
      width: 6px; height: 6px;
      border-radius: 50%;
      background: var(--bg-border);

      &.filled { background: var(--accent-amber); }
    }

    .memory-value {
      font-size: 11px;
      color: var(--text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @media (max-width: 1100px) {
      .agent-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class AgentEngineComponent implements OnInit, OnDestroy {
  configForm: FormGroup;
  memoryEntries = signal<AgentMemoryEntry[]>([]);
  private subscriptions = new Subscription();

  constructor(
    private api: ApiService,
    private fb: FormBuilder,
    public agentStore: AgentStore,
    private toastService: ToastService,
    private socketService: SocketService,
  ) {
    this.configForm = this.fb.group({
      goal: [''],
      mode: ['supervised'],
      runIntervalMinutes: [60],
      maxTasksPerRun: [10],
    });
  }

  ngOnInit(): void {
    this.loadAgentStatus();

    this.subscriptions.add(
      this.socketService.agentStep$.subscribe((data: unknown) => {
        const payload = data as { step: string; message: string; timestamp: string };
        if (payload) {
          this.agentStore.addStep({
            step: payload.step || '',
            message: payload.message || '',
            timestamp: payload.timestamp || new Date().toISOString(),
          });
        }
      })
    );

    this.subscriptions.add(
      this.socketService.agentStatus$.subscribe((data: unknown) => {
        const payload = data as { status: { running: boolean; step: string } };
        if (payload?.status) {
          this.agentStore.setState({
            running: payload.status.running,
            currentStep: payload.status.step,
          });
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadAgentStatus(): void {
    this.api.get<{ state: { running: boolean; currentStep: string; lastRunAt: string }; settings: Record<string, string> }>('/agent/status').subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.agentStore.setState(res.data.state);

          const settings = res.data.settings;
          if (settings) {
            this.configForm.patchValue({
              goal: settings['goal'],
              mode: settings['mode'],
              runIntervalMinutes: parseInt(settings['runIntervalMinutes'] as string) || 60,
              maxTasksPerRun: parseInt(settings['maxTasksPerRun'] as string) || 10,
            });
          }
        }
      },
    });

    this.api.get<Record<string, unknown>>('/agent/memory').subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const entries = Object.entries(res.data).map(([key, value]) => ({
            key,
            value,
            category: 'general',
            importance: 5,
          }));
          this.memoryEntries.set(entries);
        }
      },
    });
  }

  triggerAgent(): void {
    this.api.post('/agent/trigger').subscribe({
      next: () => {
        this.toastService.info('Agent Started', 'Agent loop is now running');
        this.agentStore.setState({ running: true, currentStep: 'starting' });
        this.agentStore.clearSteps();
      },
      error: (err) => {
        this.toastService.error('Failed to start agent', err.error?.message);
      },
    });
  }

  stopAgent(): void {
    this.api.post('/agent/stop').subscribe({
      next: () => {
        this.toastService.warning('Agent Stopped', 'Agent loop has been stopped');
        this.agentStore.setState({ running: false, currentStep: null });
      },
    });
  }

  saveConfig(): void {
    this.api.put('/agent/config', this.configForm.value).subscribe({
      next: () => {
        this.toastService.success('Configuration Saved', 'Agent settings updated');
      },
    });
  }

  formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m ago`;
    return `${Math.floor(diffMins / 60)}h ago`;
  }

  formatMemoryValue(value: unknown): string {
    if (typeof value === 'string') return value.slice(0, 80);
    try {
      return JSON.stringify(value).slice(0, 80);
    } catch {
      return String(value).slice(0, 80);
    }
  }
}
