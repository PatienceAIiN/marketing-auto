import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationService, Notification } from '../../services/notification.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="notifications-page fade-in">
      <div class="page-header">
        <div>
          <h1>Notifications</h1>
          <p class="text-secondary text-sm">{{ notificationService.unreadCount() }} unread</p>
        </div>
        @if (notificationService.unreadCount() > 0) {
          <button class="btn btn-secondary" (click)="notificationService.markAllAsRead()">
            <span class="material-icons">done_all</span>
            Mark All Read
          </button>
        }
      </div>

      <div class="notifications-list">
        @for (notif of notificationService.notifications(); track notif.id) {
          <div class="notification-item" [class.unread]="!notif.is_read" [class]="'type-' + notif.type">
            <div class="notif-icon">
              <span class="material-icons">{{ getIcon(notif.type) }}</span>
            </div>
            <div class="notif-content">
              <span class="notif-title">{{ notif.title }}</span>
              <p class="notif-message">{{ notif.message }}</p>
              <span class="notif-time font-mono">{{ formatTime(notif.created_at) }}</span>
            </div>
            <div class="notif-actions">
              @if (!notif.is_read) {
                <button class="btn btn-ghost btn-sm" (click)="notificationService.markAsRead(notif.id)" title="Mark as read">
                  <span class="material-icons">done</span>
                </button>
              }
              <button class="btn btn-ghost btn-sm" (click)="notificationService.delete(notif.id)" title="Delete">
                <span class="material-icons">close</span>
              </button>
            </div>
          </div>
        }

        @if (notificationService.notifications().length === 0) {
          <div class="empty-state">
            <span class="material-icons empty-icon">notifications_none</span>
            <h3>No notifications</h3>
            <p>You're all caught up!</p>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .notifications-page { max-width: 800px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
      h1 { font-size: 1.75rem; }
    }

    .notifications-list { display: flex; flex-direction: column; gap: 8px; }

    .notification-item {
      display: flex;
      gap: 14px;
      padding: 16px;
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-lg);
      border-left: 3px solid var(--bg-border);
      animation: slideInRight 0.3s ease;
      transition: background var(--transition-fast);

      &:hover { background: var(--bg-elevated); }

      &.unread {
        background: var(--bg-elevated);
        &.type-agent { border-left-color: var(--accent-cyan); }
        &.type-lead { border-left-color: var(--accent-emerald); }
        &.type-task { border-left-color: var(--accent-amber); }
        &.type-error { border-left-color: var(--accent-crimson); }
        &.type-success { border-left-color: var(--accent-emerald); }
        &.type-warning { border-left-color: var(--accent-amber); }
        &.type-info { border-left-color: var(--accent-cyan); }
      }
    }

    .notif-icon {
      width: 40px; height: 40px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      .type-agent & { background: var(--accent-cyan-dim); .material-icons { color: var(--accent-cyan); } }
      .type-lead & { background: var(--accent-emerald-dim); .material-icons { color: var(--accent-emerald); } }
      .type-task & { background: var(--accent-amber-dim); .material-icons { color: var(--accent-amber); } }
      .type-error & { background: var(--accent-crimson-dim); .material-icons { color: var(--accent-crimson); } }
    }

    .notif-content { flex: 1; }

    .notif-title {
      display: block;
      font-size: 14px;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 4px;
    }

    .notif-message {
      font-size: 13px;
      color: var(--text-secondary);
      margin-bottom: 6px;
    }

    .notif-time {
      font-size: 11px;
      color: var(--text-muted);
    }

    .notif-actions {
      display: flex;
      gap: 4px;
      align-items: flex-start;
    }
  `],
})
export class NotificationsComponent implements OnInit {
  constructor(public notificationService: NotificationService) {}

  ngOnInit(): void {
    this.notificationService.load();
  }

  getIcon(type: string): string {
    const icons: Record<string, string> = {
      agent: 'smart_toy',
      lead: 'person',
      task: 'task_alt',
      error: 'error',
      success: 'check_circle',
      warning: 'warning',
      info: 'info',
    };
    return icons[type] || 'notifications';
  }

  formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    const diffH = Math.floor(diffMins / 60);
    if (diffH < 24) return `${diffH} hours ago`;
    return date.toLocaleDateString();
  }
}
