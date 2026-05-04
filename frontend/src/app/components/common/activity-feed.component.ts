import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

interface ActivityItem {
  id: string;
  action: string;
  actor_type: string;
  actor_name?: string;
  entity_type?: string;
  level: string;
  created_at: string;
  details?: Record<string, unknown>;
}

@Component({
  selector: 'app-activity-feed',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="activity-feed">
      @if (activities.length === 0) {
        <div class="empty-state" style="padding: 24px">
          <span class="material-icons" style="font-size: 32px; color: var(--text-muted)">history</span>
          <p style="margin-top: 8px; font-size: 13px">No activity yet</p>
        </div>
      }

      @for (activity of activities; track activity.id) {
        <div class="activity-item" [class]="'level-' + activity.level">
          <div class="activity-icon">
            <span class="material-icons">{{ getIcon(activity.actor_type, activity.action) }}</span>
          </div>
          <div class="activity-content">
            <span class="activity-action">{{ formatAction(activity.action) }}</span>
            <div class="activity-meta">
              <span class="actor">{{ activity.actor_name || activity.actor_type }}</span>
              <span class="dot">·</span>
              <span class="time font-mono">{{ formatTime(activity.created_at) }}</span>
            </div>
          </div>
          <div class="activity-level">
            <span class="level-badge level-{{ activity.level }}">{{ activity.level }}</span>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .activity-feed {
      display: flex;
      flex-direction: column;
    }

    .activity-item {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--bg-border);
      animation: fadeIn 0.3s ease;

      &:last-child { border-bottom: none; }
    }

    .activity-icon {
      width: 32px;
      height: 32px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      .material-icons { font-size: 16px; color: var(--text-secondary); }
    }

    .level-error .activity-icon { background: var(--accent-crimson-dim); .material-icons { color: var(--accent-crimson); } }
    .level-warn .activity-icon { background: var(--accent-amber-dim); .material-icons { color: var(--accent-amber); } }

    .activity-content {
      flex: 1;
    }

    .activity-action {
      font-size: 13px;
      color: var(--text-primary);
      font-weight: 500;
      display: block;
    }

    .activity-meta {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 2px;
    }

    .actor, .time, .dot {
      font-size: 11px;
      color: var(--text-secondary);
    }

    .time { font-family: var(--font-mono); }

    .level-badge {
      font-size: 9px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: var(--radius-full);
      text-transform: uppercase;

      &.level-info { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.level-warn { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.level-error { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
      &.level-debug { background: var(--bg-elevated); color: var(--text-secondary); }
    }
  `],
})
export class ActivityFeedComponent {
  @Input() activities: ActivityItem[] = [];

  getIcon(actorType: string, action: string): string {
    if (actorType === 'ai_agent') return 'smart_toy';
    if (action.includes('EMAIL')) return 'email';
    if (action.includes('LEAD')) return 'person';
    if (action.includes('TASK')) return 'task_alt';
    if (action.includes('CAMPAIGN')) return 'campaign';
    if (action.includes('LOGIN')) return 'login';
    return 'history';
  }

  formatAction(action: string): string {
    return action.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
  }

  formatTime(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  }
}
