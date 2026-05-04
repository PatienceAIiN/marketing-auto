import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { trigger, transition, style, animate } from '@angular/animations';
import { ToastService, Toast } from '../../services/toast.service';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="toast-container">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="toast toast-{{ toast.type }}"
          [@toastAnimation]
          (click)="toastService.remove(toast.id)"
        >
          <span class="material-icons toast-icon">
            {{ getIcon(toast.type) }}
          </span>
          <div class="toast-content">
            <span class="toast-title">{{ toast.title }}</span>
            <span class="toast-message" *ngIf="toast.message">{{ toast.message }}</span>
          </div>
          <button class="toast-close" (click)="toastService.remove(toast.id)">
            <span class="material-icons">close</span>
          </button>
        </div>
      }
    </div>
  `,
  animations: [
    trigger('toastAnimation', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateX(100%)' }),
        animate('300ms ease', style({ opacity: 1, transform: 'translateX(0)' })),
      ]),
      transition(':leave', [
        animate('200ms ease', style({ opacity: 0, transform: 'translateX(100%)' })),
      ]),
    ]),
  ],
  styles: [`
    .toast-container {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 9000;
      display: flex;
      flex-direction: column;
      gap: 8px;
      pointer-events: none;
    }

    .toast {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 16px;
      border-radius: var(--radius-lg);
      border: 1px solid var(--bg-border);
      background: var(--bg-elevated);
      min-width: 300px;
      max-width: 450px;
      pointer-events: all;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);

      &.toast-success { border-color: rgba(16,185,129,0.3); }
      &.toast-error { border-color: rgba(239,68,68,0.3); }
      &.toast-warning { border-color: rgba(245,158,11,0.3); }
      &.toast-info { border-color: rgba(0,212,255,0.3); }
    }

    .toast-icon {
      font-size: 20px;
      flex-shrink: 0;
      margin-top: 1px;

      .toast-success & { color: var(--accent-emerald); }
      .toast-error & { color: var(--accent-crimson); }
      .toast-warning & { color: var(--accent-amber); }
      .toast-info & { color: var(--accent-cyan); }
    }

    .toast-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .toast-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
    }

    .toast-message {
      font-size: 12px;
      color: var(--text-secondary);
    }

    .toast-close {
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      padding: 2px;
      border-radius: var(--radius-sm);
      display: flex;
      flex-shrink: 0;

      &:hover { color: var(--text-secondary); }
      .material-icons { font-size: 16px; }
    }
  `],
})
export class ToastComponent {
  constructor(public toastService: ToastService) {}

  getIcon(type: string): string {
    const icons: Record<string, string> = {
      success: 'check_circle',
      error: 'error',
      warning: 'warning',
      info: 'info',
    };
    return icons[type] || 'info';
  }
}
