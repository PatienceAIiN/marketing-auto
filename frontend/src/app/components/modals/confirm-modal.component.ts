import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from './modal.component';
import { SpinnerComponent } from '../common/spinner.component';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent, SpinnerComponent],
  template: `
    <app-modal [title]="title" size="sm" (close)="cancel.emit()">
      <div class="confirm-body">
        <div class="confirm-icon" [class]="'icon-' + variant">
          <span class="material-icons">{{ getIcon() }}</span>
        </div>
        <p class="confirm-message">{{ message }}</p>
        <div class="confirm-actions">
          <button class="btn btn-ghost" (click)="cancel.emit()" [disabled]="loading">Cancel</button>
          <button class="btn" [class]="'btn-' + (variant === 'danger' ? 'danger' : 'primary')"
            (click)="confirm.emit()" [disabled]="loading">
            <app-spinner *ngIf="loading" [size]="14" [inline]="true" />
            {{ loading ? 'Processing...' : confirmLabel }}
          </button>
        </div>
      </div>
    </app-modal>
  `,
  styles: [`
    .confirm-body {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      text-align: center;
    }

    .confirm-icon {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;

      &.icon-danger {
        background: var(--accent-crimson-dim);
        .material-icons { color: var(--accent-crimson); font-size: 28px; }
      }
      &.icon-warning {
        background: var(--accent-amber-dim);
        .material-icons { color: var(--accent-amber); font-size: 28px; }
      }
      &.icon-info {
        background: var(--accent-cyan-dim);
        .material-icons { color: var(--accent-cyan); font-size: 28px; }
      }
    }

    .confirm-message {
      font-size: 14px;
      color: var(--text-secondary);
      line-height: 1.6;
      margin: 0;
    }

    .confirm-actions {
      display: flex;
      gap: 12px;
      justify-content: center;
      width: 100%;
    }
  `],
})
export class ConfirmModalComponent {
  @Input() title = 'Confirm Action';
  @Input() message = 'Are you sure you want to proceed?';
  @Input() confirmLabel = 'Confirm';
  @Input() variant: 'danger' | 'warning' | 'info' = 'danger';
  @Input() loading = false;
  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();

  getIcon(): string {
    const icons: Record<string, string> = {
      danger: 'delete_forever',
      warning: 'warning',
      info: 'info',
    };
    return icons[this.variant] || 'help';
  }
}
