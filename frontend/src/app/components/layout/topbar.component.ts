import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { UiStore } from '../../store/ui.store';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { SocketService } from '../../services/socket.service';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [RouterLink, CommonModule],
  template: `
    <header class="topbar">
      <div class="topbar-left">
        <button class="menu-btn" (click)="uiStore.toggleSidebar()" title="Toggle menu">
          <span class="material-icons">menu</span>
        </button>
        <div class="breadcrumb">
          <span class="text-secondary text-sm font-mono">NEXUS</span>
          <span class="text-muted">/</span>
          <span class="text-primary text-sm">{{ currentPage }}</span>
        </div>
      </div>

      <div class="topbar-right">
        <!-- Socket Status -->
        <div class="socket-status" [class.connected]="socketConnected()">
          <div class="status-dot"></div>
          <span class="status-text">{{ socketConnected() ? 'Live' : 'Offline' }}</span>
        </div>

        <!-- Notifications Bell -->
        <a routerLink="/notifications" class="notif-btn">
          <span class="material-icons">notifications</span>
          @if (unreadCount() > 0) {
            <span class="notif-badge">{{ unreadCount() > 99 ? '99+' : unreadCount() }}</span>
          }
        </a>

        <!-- User Menu -->
        <div class="user-chip">
          <div class="user-avatar-sm">{{ userInitials() }}</div>
          <span class="user-name-sm">{{ userName() }}</span>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      height: 60px;
      border-bottom: 1px solid var(--bg-border);
      background: var(--bg-surface);
      position: sticky;
      top: 0;
      z-index: 40;
    }

    .topbar-left, .topbar-right {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .menu-btn {
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      padding: 6px;
      border-radius: var(--radius-md);
      display: flex;
      align-items: center;
      transition: all var(--transition-fast);

      &:hover {
        color: var(--text-primary);
        background: var(--bg-elevated);
      }

      .material-icons { font-size: 20px; }
    }

    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .socket-status {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--radius-full);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--accent-crimson);
        transition: background var(--transition-normal);
      }

      .status-text {
        font-size: 11px;
        font-family: var(--font-mono);
        color: var(--text-secondary);
      }

      &.connected {
        .status-dot {
          background: var(--accent-emerald);
          animation: pulse 2s infinite;
        }
        .status-text { color: var(--accent-emerald); }
      }
    }

    .notif-btn {
      position: relative;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      color: var(--text-secondary);
      cursor: pointer;
      padding: 6px 8px;
      display: flex;
      align-items: center;
      text-decoration: none;
      transition: all var(--transition-fast);

      &:hover {
        color: var(--text-primary);
        border-color: var(--accent-cyan);
      }

      .material-icons { font-size: 20px; }
    }

    .notif-badge {
      position: absolute;
      top: -4px;
      right: -4px;
      background: var(--accent-crimson);
      color: white;
      font-size: 9px;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: var(--radius-full);
      min-width: 16px;
      text-align: center;
      border: 1px solid var(--bg-surface);
    }

    .user-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 12px 4px 4px;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-full);
    }

    .user-avatar-sm {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--accent-violet-dim);
      border: 1px solid var(--accent-violet);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      color: var(--accent-violet);
    }

    .user-name-sm {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary);
    }
  `],
})
export class TopbarComponent {
  currentPage = 'Dashboard';

  constructor(
    public uiStore: UiStore,
    private authService: AuthService,
    private notificationService: NotificationService,
    public socketService: SocketService,
  ) {}

  socketConnected = computed(() => false); // Will be updated via socket service

  userInitials = computed(() => {
    const user = this.authService.getUser();
    if (!user?.full_name) return 'N';
    return user.full_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  });

  userName = computed(() => this.authService.getUser()?.full_name?.split(' ')[0] || 'User');
  unreadCount = computed(() => this.notificationService.unreadCount());
}
