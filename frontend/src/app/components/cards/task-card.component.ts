import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScoreGaugeComponent } from '../common/score-gauge.component';

interface Task {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  priority: string;
  ai_generated: boolean;
  created_at: string;
  lead_name?: string;
  assigned_to_name?: string;
}

@Component({
  selector: 'app-task-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="task-card card" [class]="'priority-' + task.priority" (click)="clicked.emit(task)">
      <div class="task-top">
        <div class="task-meta">
          @if (task.ai_generated) {
            <span class="ai-badge">
              <span class="material-icons">smart_toy</span>
              AI
            </span>
          }
          <span class="type-badge">{{ task.type }}</span>
        </div>
        <div class="priority-dot" [class]="'priority-' + task.priority" [title]="task.priority"></div>
      </div>

      <h4 class="task-title">{{ task.title }}</h4>

      @if (task.description) {
        <p class="task-desc">{{ task.description | slice:0:80 }}{{ task.description.length > 80 ? '...' : '' }}</p>
      }

      <div class="task-footer">
        @if (task.lead_name?.trim()) {
          <div class="task-lead">
            <span class="material-icons">person</span>
            <span>{{ task.lead_name }}</span>
          </div>
        }
        <div class="task-time font-mono">
          {{ formatTime(task.created_at) }}
        </div>
      </div>

      @if (task.status === 'pending_approval') {
        <div class="approval-actions" (click)="$event.stopPropagation()">
          <button class="btn btn-success btn-sm" (click)="approved.emit(task)">
            <span class="material-icons">check</span> Approve
          </button>
          <button class="btn btn-danger btn-sm" (click)="rejected.emit(task)">
            <span class="material-icons">close</span> Reject
          </button>
        </div>
      }
    </div>
  `,
  styles: [`
    .task-card {
      cursor: pointer;
      padding: 14px;
      border-left: 3px solid transparent;
      transition: all var(--transition-fast);

      &:hover {
        transform: translateY(-1px);
        border-color: var(--accent-cyan);
        box-shadow: var(--shadow-sm);
      }

      &.priority-critical { border-left-color: var(--accent-crimson); }
      &.priority-high { border-left-color: var(--accent-amber); }
      &.priority-medium { border-left-color: var(--accent-cyan); }
      &.priority-low { border-left-color: var(--text-muted); }
    }

    .task-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    .task-meta {
      display: flex;
      gap: 6px;
    }

    .ai-badge {
      display: flex;
      align-items: center;
      gap: 3px;
      font-size: 9px;
      font-weight: 700;
      color: var(--accent-violet);
      background: var(--accent-violet-dim);
      border: 1px solid rgba(139,92,246,0.2);
      padding: 2px 6px;
      border-radius: var(--radius-full);

      .material-icons { font-size: 10px; }
    }

    .type-badge {
      font-size: 9px;
      font-weight: 600;
      color: var(--text-secondary);
      background: var(--bg-border);
      padding: 2px 6px;
      border-radius: var(--radius-full);
      text-transform: uppercase;
    }

    .priority-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;

      &.priority-critical { background: var(--accent-crimson); animation: pulse 1s infinite; }
      &.priority-high { background: var(--accent-amber); }
      &.priority-medium { background: var(--accent-cyan); }
      &.priority-low { background: var(--text-muted); }
    }

    .task-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 4px;
      line-height: 1.4;
    }

    .task-desc {
      font-size: 11px;
      color: var(--text-secondary);
      margin-bottom: 8px;
      line-height: 1.5;
    }

    .task-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .task-lead {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      color: var(--text-muted);

      .material-icons { font-size: 12px; }
    }

    .task-time {
      font-size: 10px;
      color: var(--text-muted);
    }

    .approval-actions {
      display: flex;
      gap: 6px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--bg-border);
    }
  `],
})
export class TaskCardComponent {
  @Input() task!: Task;
  @Output() clicked = new EventEmitter<Task>();
  @Output() approved = new EventEmitter<Task>();
  @Output() rejected = new EventEmitter<Task>();

  formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 60) return `${diffMins}m`;
    const diffH = Math.floor(diffMins / 60);
    if (diffH < 24) return `${diffH}h`;
    return `${Math.floor(diffH / 24)}d`;
  }
}
