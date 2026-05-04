import { Component, computed } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { UiStore } from '../../store/ui.store';
import { AuthService } from '../../services/auth.service';
import { AgentStore } from '../../store/agent.store';
import { NotificationsStore } from '../../store/notifications.store';
import { NotificationService } from '../../services/notification.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  badge?: number | null;
  accentColor?: string;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, CommonModule],
  template: `
    <aside class="sidebar" [class.collapsed]="uiStore.sidebarCollapsed()">
      <!-- Logo -->
      <div class="sidebar-logo">
        <a routerLink="/dashboard" class="logo-link">
          <span class="logo-icon">⬡</span>
          <span class="logo-text" *ngIf="!uiStore.sidebarCollapsed()">NEXUS</span>
        </a>
        <button class="collapse-btn" (click)="uiStore.toggleSidebarCollapse()" title="Toggle sidebar">
          <span class="material-icons">{{ uiStore.sidebarCollapsed() ? 'chevron_right' : 'chevron_left' }}</span>
        </button>
      </div>

      <!-- Agent Status Indicator -->
      <div class="agent-status" *ngIf="!uiStore.sidebarCollapsed()">
        <div class="agent-status-dot" [class.running]="agentStore.isRunning()"></div>
        <span class="agent-status-text">
          {{ agentStore.isRunning() ? 'Agent Active' : 'Agent Idle' }}
        </span>
        <span class="agent-step" *ngIf="agentStore.currentStep()">
          {{ agentStore.currentStep() }}
        </span>
      </div>

      <!-- Navigation -->
      <nav class="sidebar-nav">
        <div class="nav-section">
          <span class="nav-label" *ngIf="!uiStore.sidebarCollapsed()">MAIN</span>
          @for (item of mainNavItems; track item.route) {
            <a
              class="nav-item"
              [routerLink]="item.route"
              routerLinkActive="active"
              [title]="uiStore.sidebarCollapsed() ? item.label : ''"
            >
              <span class="material-icons nav-icon">{{ item.icon }}</span>
              <span class="nav-label-text" *ngIf="!uiStore.sidebarCollapsed()">{{ item.label }}</span>
              @if (item.badge && item.badge > 0) {
                <span class="nav-badge">{{ item.badge }}</span>
              }
            </a>
          }
        </div>

        <div class="nav-section">
          <span class="nav-label" *ngIf="!uiStore.sidebarCollapsed()">INTELLIGENCE</span>
          @for (item of intelligenceNavItems; track item.route) {
            <a
              class="nav-item"
              [routerLink]="item.route"
              routerLinkActive="active"
              [title]="uiStore.sidebarCollapsed() ? item.label : ''"
            >
              <span class="material-icons nav-icon">{{ item.icon }}</span>
              <span class="nav-label-text" *ngIf="!uiStore.sidebarCollapsed()">{{ item.label }}</span>
            </a>
          }
        </div>

        <div class="nav-section">
          <span class="nav-label" *ngIf="!uiStore.sidebarCollapsed()">SYSTEM</span>
          @for (item of systemNavItems; track item.route) {
            <a
              class="nav-item"
              [routerLink]="item.route"
              routerLinkActive="active"
              [title]="uiStore.sidebarCollapsed() ? item.label : ''"
            >
              <span class="material-icons nav-icon">{{ item.icon }}</span>
              <span class="nav-label-text" *ngIf="!uiStore.sidebarCollapsed()">{{ item.label }}</span>
              @if (item.badge && item.badge > 0) {
                <span class="nav-badge">{{ item.badge }}</span>
              }
            </a>
          }
        </div>
      </nav>

      <!-- User Profile -->
      <div class="sidebar-footer" *ngIf="!uiStore.sidebarCollapsed()">
        <div class="user-profile">
          <div class="user-avatar">
            {{ userInitials() }}
          </div>
          <div class="user-info">
            <span class="user-name">{{ userName() }}</span>
            <span class="user-role">{{ userRole() }}</span>
          </div>
          <button class="logout-btn" (click)="logout()" title="Logout">
            <span class="material-icons">logout</span>
          </button>
        </div>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      background: var(--bg-surface);
      border-right: 1px solid var(--bg-border);
      display: flex;
      flex-direction: column;
      height: 100vh;
      position: sticky;
      top: 0;
      overflow: hidden;
      transition: width var(--transition-normal);
      z-index: 50;
    }

    .sidebar-logo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 16px;
      border-bottom: 1px solid var(--bg-border);
      min-height: 65px;
    }

    .logo-link {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: var(--text-primary);
    }

    .logo-icon {
      color: var(--accent-cyan);
      font-size: 24px;
      line-height: 1;
    }

    .logo-text {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 1.4rem;
      color: var(--accent-cyan);
      letter-spacing: -0.02em;
    }

    .collapse-btn {
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      padding: 4px;
      border-radius: var(--radius-sm);
      display: flex;
      align-items: center;
      transition: color var(--transition-fast);

      &:hover {
        color: var(--text-primary);
        background: var(--bg-elevated);
      }

      .material-icons { font-size: 18px; }
    }

    .agent-status {
      padding: 10px 16px;
      border-bottom: 1px solid var(--bg-border);
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      background: var(--bg-elevated);
    }

    .agent-status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--text-secondary);
      flex-shrink: 0;

      &.running {
        background: var(--accent-emerald);
        animation: pulse 1s infinite;
      }
    }

    .agent-status-text {
      color: var(--text-secondary);
      font-family: var(--font-mono);
      font-size: 10px;
    }

    .agent-step {
      color: var(--accent-cyan);
      font-family: var(--font-mono);
      font-size: 9px;
      opacity: 0.7;
      truncate: true;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100px;
    }

    .sidebar-nav {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 12px 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-section {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-bottom: 16px;
    }

    .nav-label {
      font-size: 9px;
      font-weight: 700;
      color: var(--text-muted);
      letter-spacing: 0.1em;
      padding: 8px 10px 4px;
      text-transform: uppercase;
    }

    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: var(--radius-md);
      text-decoration: none;
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 500;
      transition: all var(--transition-fast);
      position: relative;
      white-space: nowrap;
      overflow: hidden;

      .nav-icon {
        font-size: 18px;
        flex-shrink: 0;
        transition: color var(--transition-fast);
      }

      &:hover {
        background: var(--bg-elevated);
        color: var(--text-primary);

        .nav-icon { color: var(--accent-cyan); }
      }

      &.active {
        background: var(--accent-cyan-dim);
        color: var(--accent-cyan);
        border: 1px solid var(--accent-cyan-glow);

        .nav-icon { color: var(--accent-cyan); }
      }
    }

    .nav-badge {
      margin-left: auto;
      background: var(--accent-crimson);
      color: white;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: var(--radius-full);
      min-width: 18px;
      text-align: center;
      flex-shrink: 0;
    }

    .sidebar-footer {
      border-top: 1px solid var(--bg-border);
      padding: 12px 16px;
    }

    .user-profile {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .user-avatar {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--accent-violet-dim);
      border: 1px solid var(--accent-violet);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: var(--accent-violet);
      flex-shrink: 0;
    }

    .user-info {
      flex: 1;
      overflow: hidden;
    }

    .user-name {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .user-role {
      font-size: 10px;
      color: var(--text-secondary);
      text-transform: capitalize;
      font-family: var(--font-mono);
    }

    .logout-btn {
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      padding: 4px;
      border-radius: var(--radius-sm);
      display: flex;
      align-items: center;

      &:hover {
        color: var(--accent-crimson);
        background: var(--accent-crimson-dim);
      }

      .material-icons { font-size: 18px; }
    }

    .collapsed {
      .nav-item { justify-content: center; }
      .sidebar-logo { justify-content: center; }
    }
  `],
})
export class SidebarComponent {
  constructor(
    public uiStore: UiStore,
    private authService: AuthService,
    public agentStore: AgentStore,
    private notificationService: NotificationService,
  ) {}

  mainNavItems: NavItem[] = [
    { label: 'Dashboard', icon: 'grid_view', route: '/dashboard' },
    { label: 'Agent Engine', icon: 'smart_toy', route: '/agent', accentColor: 'cyan' },
    { label: 'Tasks', icon: 'task_alt', route: '/tasks' },
    { label: 'Leads', icon: 'people', route: '/leads' },
    { label: 'Campaigns', icon: 'campaign', route: '/campaigns' },
    { label: 'Conversations', icon: 'chat', route: '/conversations' },
  ];

  intelligenceNavItems: NavItem[] = [
    { label: 'Analytics', icon: 'insights', route: '/analytics' },
    { label: 'Activity Logs', icon: 'history', route: '/logs' },
  ];

  systemNavItems: NavItem[] = [
    { label: 'Notifications', icon: 'notifications', route: '/notifications' },
    { label: 'Settings', icon: 'settings', route: '/settings' },
  ];

  userInitials = computed(() => {
    const user = this.authService.getUser();
    if (!user?.full_name) return 'N';
    return user.full_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
  });

  userName = computed(() => this.authService.getUser()?.full_name || 'User');
  userRole = computed(() => this.authService.getUser()?.role || 'admin');

  notificationBadge = computed(() => this.notificationService.unreadCount());

  logout(): void {
    this.authService.logout();
  }
}
