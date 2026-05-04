import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { setupGuard } from './guards/setup.guard';

export const routes: Routes = [
  {
    path: 'setup',
    loadComponent: () => import('./pages/setup/setup-wizard.component').then(m => m.SetupWizardComponent),
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/auth/login.component').then(m => m.LoginComponent),
    canActivate: [setupGuard],
  },
  {
    path: '',
    loadComponent: () => import('./components/layout/shell.component').then(m => m.ShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'dashboard',
        loadComponent: () => import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
        title: 'NEXUS — Dashboard',
      },
      {
        path: 'agent',
        loadComponent: () => import('./pages/agent/agent-engine.component').then(m => m.AgentEngineComponent),
        title: 'NEXUS — Agent Engine',
      },
      {
        path: 'tasks',
        loadComponent: () => import('./pages/tasks/task-management.component').then(m => m.TaskManagementComponent),
        title: 'NEXUS — Tasks',
      },
      {
        path: 'campaigns',
        loadComponent: () => import('./pages/campaigns/campaigns.component').then(m => m.CampaignsComponent),
        title: 'NEXUS — Campaigns',
      },
      {
        path: 'campaigns/:id',
        loadComponent: () => import('./pages/campaigns/campaign-detail.component').then(m => m.CampaignDetailComponent),
        title: 'NEXUS — Campaign Detail',
      },
      {
        path: 'conversations',
        loadComponent: () => import('./pages/conversations/conversations.component').then(m => m.ConversationsComponent),
        title: 'NEXUS — Conversations',
      },
      {
        path: 'leads',
        loadComponent: () => import('./pages/leads/lead-management.component').then(m => m.LeadManagementComponent),
        title: 'NEXUS — Leads',
      },
      {
        path: 'analytics',
        loadComponent: () => import('./pages/analytics/analytics.component').then(m => m.AnalyticsComponent),
        title: 'NEXUS — Analytics',
      },
      {
        path: 'logs',
        loadComponent: () => import('./pages/logs/activity-logs.component').then(m => m.ActivityLogsComponent),
        title: 'NEXUS — Activity Logs',
      },
      {
        path: 'settings',
        loadComponent: () => import('./pages/settings/settings.component').then(m => m.SettingsComponent),
        title: 'NEXUS — Settings',
      },
      {
        path: 'notifications',
        loadComponent: () => import('./pages/notifications/notifications.component').then(m => m.NotificationsComponent),
        title: 'NEXUS — Notifications',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
