import { Component, Input, Output, EventEmitter, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from './modal.component';
import { SpinnerComponent } from '../common/spinner.component';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';

interface Task {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  priority: string;
  assigned_to?: string;
  due_date?: string;
  created_at: string;
  updated_at: string;
  lead_id?: string;
  lead_name?: string;
  campaign_id?: string;
  ai_generated: boolean;
  ai_confidence?: number;
  execution_result?: Record<string, unknown>;
}

@Component({
  selector: 'app-task-detail-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, SpinnerComponent],
  template: `
    <app-modal title="Task Details" size="lg" (close)="close.emit()">
      @if (loading()) {
        <div style="display:flex;justify-content:center;padding:40px">
          <app-spinner [size]="32" label="Loading task..." />
        </div>
      }

      @if (!loading() && task()) {
        <div class="task-detail">
          <!-- Header -->
          <div class="detail-header">
            <div class="task-type-badge badge" [class]="'badge-' + getTypeColor(task()!.type)">
              <span class="material-icons">{{ getTypeIcon(task()!.type) }}</span>
              {{ task()!.type | uppercase }}
            </div>
            <div class="task-meta">
              @if (task()!.ai_generated) {
                <span class="ai-badge">
                  <span class="material-icons">smart_toy</span>
                  AI Generated
                  @if (task()!.ai_confidence) {
                    <span class="confidence font-mono">{{ task()!.ai_confidence }}%</span>
                  }
                </span>
              }
              <span class="priority-badge" [class]="'priority-' + task()!.priority">
                {{ task()!.priority }}
              </span>
            </div>
          </div>

          <!-- Title & Description -->
          <div class="detail-section">
            @if (editing()) {
              <input type="text" [(ngModel)]="editTitle" class="edit-title-input">
              <textarea [(ngModel)]="editDescription" rows="4" class="edit-desc-input"></textarea>
            } @else {
              <h2 class="task-title">{{ task()!.title }}</h2>
              @if (task()!.description) {
                <p class="task-desc">{{ task()!.description }}</p>
              }
            }
          </div>

          <!-- Info Grid -->
          <div class="info-grid">
            <div class="info-item">
              <span class="info-label">STATUS</span>
              <span class="status-badge" [class]="'status-' + task()!.status">
                {{ formatStatus(task()!.status) }}
              </span>
            </div>
            <div class="info-item">
              <span class="info-label">CREATED</span>
              <span class="font-mono info-value">{{ formatDate(task()!.created_at) }}</span>
            </div>
            @if (task()!.due_date) {
              <div class="info-item">
                <span class="info-label">DUE DATE</span>
                <span class="font-mono info-value" [class.overdue]="isOverdue(task()!.due_date!)">
                  {{ formatDate(task()!.due_date!) }}
                </span>
              </div>
            }
            @if (task()!.lead_name) {
              <div class="info-item">
                <span class="info-label">LEAD</span>
                <span class="info-value">{{ task()!.lead_name }}</span>
              </div>
            }
          </div>

          <!-- Execution Result -->
          @if (task()!.execution_result) {
            <div class="detail-section">
              <h4 class="section-title">Execution Result</h4>
              <pre class="result-pre font-mono">{{ formatResult(task()!.execution_result) }}</pre>
            </div>
          }

          <!-- Actions -->
          <div class="detail-actions">
            @if (!editing()) {
              <button class="btn btn-ghost" (click)="startEdit()">
                <span class="material-icons">edit</span> Edit
              </button>
            } @else {
              <button class="btn btn-ghost" (click)="cancelEdit()">Cancel</button>
              <button class="btn btn-primary" (click)="saveEdit()" [disabled]="saving()">
                <app-spinner *ngIf="saving()" [size]="14" [inline]="true" />
                Save Changes
              </button>
            }

            @if (task()!.status === 'pending_approval') {
              <button class="btn btn-primary" (click)="approve()" [disabled]="saving()">
                <span class="material-icons">check</span> Approve
              </button>
              <button class="btn btn-danger" (click)="reject()" [disabled]="saving()">
                <span class="material-icons">close</span> Reject
              </button>
            }

            @if (task()!.status === 'approved') {
              <button class="btn btn-secondary" (click)="execute()" [disabled]="saving()">
                <span class="material-icons">play_arrow</span> Execute
              </button>
            }
          </div>
        </div>
      }
    </app-modal>
  `,
  styles: [`
    .task-detail { display: flex; flex-direction: column; gap: 20px; }

    .detail-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }

    .task-type-badge {
      display: flex;
      align-items: center;
      gap: 4px;
      .material-icons { font-size: 12px; }
    }

    .task-meta { display: flex; align-items: center; gap: 8px; }

    .ai-badge {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      color: var(--accent-violet);
      background: var(--accent-violet-dim);
      padding: 3px 8px;
      border-radius: var(--radius-full);
      .material-icons { font-size: 12px; }
      .confidence { color: var(--text-secondary); }
    }

    .priority-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: var(--radius-full);
      text-transform: uppercase;

      &.priority-critical { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
      &.priority-high { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.priority-medium { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.priority-low { background: var(--bg-elevated); color: var(--text-secondary); }
    }

    .detail-section { display: flex; flex-direction: column; gap: 8px; }

    .task-title { font-size: 1.2rem; font-weight: 700; color: var(--text-primary); margin: 0; }
    .task-desc { font-size: 14px; color: var(--text-secondary); line-height: 1.6; margin: 0; }

    .edit-title-input { font-size: 1.1rem; font-weight: 700; margin-bottom: 8px; }
    .edit-desc-input { width: 100%; }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      background: var(--bg-elevated);
      border-radius: var(--radius-lg);
      padding: 16px;
    }

    .info-item { display: flex; flex-direction: column; gap: 4px; }
    .info-label { font-size: 10px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .info-value { font-size: 13px; color: var(--text-primary); }
    .overdue { color: var(--accent-crimson); }

    .status-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      width: fit-content;

      &.status-pending_approval { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.status-approved { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.status-executing { background: var(--accent-violet-dim); color: var(--accent-violet); }
      &.status-completed { background: var(--accent-emerald-dim); color: var(--accent-emerald); }
      &.status-failed { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
    }

    .section-title { font-size: 12px; font-weight: 700; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.05em; margin: 0; }

    .result-pre {
      font-size: 11px;
      color: var(--accent-cyan);
      background: var(--bg-void);
      padding: 12px;
      border-radius: var(--radius-md);
      overflow-x: auto;
      margin: 0;
      border: none;
    }

    .detail-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      padding-top: 16px;
      border-top: 1px solid var(--bg-border);
      flex-wrap: wrap;
    }
  `],
})
export class TaskDetailModalComponent implements OnInit {
  @Input() taskId!: string;
  @Output() close = new EventEmitter<void>();
  @Output() updated = new EventEmitter<void>();

  task = signal<Task | null>(null);
  loading = signal(true);
  saving = signal(false);
  editing = signal(false);

  editTitle = '';
  editDescription = '';

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.api.get<Task>(`/tasks/${this.taskId}`).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.task.set(res.data as Task);
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  startEdit(): void {
    const t = this.task();
    if (!t) return;
    this.editTitle = t.title;
    this.editDescription = t.description || '';
    this.editing.set(true);
  }

  cancelEdit(): void { this.editing.set(false); }

  saveEdit(): void {
    this.saving.set(true);
    this.api.put(`/tasks/${this.taskId}`, { title: this.editTitle, description: this.editDescription }).subscribe({
      next: (res) => {
        if (res.success) {
          this.task.update(t => t ? { ...t, title: this.editTitle, description: this.editDescription } : t);
          this.editing.set(false);
          this.toastService.success('Task Updated');
          this.updated.emit();
        }
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  approve(): void {
    this.saving.set(true);
    this.api.put(`/tasks/${this.taskId}/status`, { status: 'approved' }).subscribe({
      next: () => {
        this.task.update(t => t ? { ...t, status: 'approved' } : t);
        this.toastService.success('Task Approved');
        this.saving.set(false);
        this.updated.emit();
      },
      error: () => this.saving.set(false),
    });
  }

  reject(): void {
    this.saving.set(true);
    this.api.put(`/tasks/${this.taskId}/status`, { status: 'failed' }).subscribe({
      next: () => {
        this.task.update(t => t ? { ...t, status: 'failed' } : t);
        this.toastService.error('Task Rejected');
        this.saving.set(false);
        this.updated.emit();
      },
      error: () => this.saving.set(false),
    });
  }

  execute(): void {
    this.saving.set(true);
    this.api.post(`/tasks/${this.taskId}/execute`).subscribe({
      next: () => {
        this.task.update(t => t ? { ...t, status: 'executing' } : t);
        this.toastService.info('Task Executing');
        this.saving.set(false);
        this.updated.emit();
      },
      error: () => this.saving.set(false),
    });
  }

  getTypeIcon(type: string): string {
    const icons: Record<string, string> = {
      email: 'email', follow_up: 'replay', score_lead: 'analytics',
      create_campaign: 'campaign', qualify_lead: 'verified_user',
    };
    return icons[type] || 'task_alt';
  }

  getTypeColor(type: string): string {
    const colors: Record<string, string> = {
      email: 'cyan', follow_up: 'amber', score_lead: 'violet',
      create_campaign: 'emerald', qualify_lead: 'cyan',
    };
    return colors[type] || 'gray';
  }

  formatStatus(status: string): string {
    return status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  isOverdue(dateStr: string): boolean {
    return new Date(dateStr) < new Date();
  }

  formatResult(result: Record<string, unknown> | undefined): string {
    if (!result) return '';
    return JSON.stringify(result, null, 2);
  }
}
