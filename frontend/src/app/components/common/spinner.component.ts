import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-spinner',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="spinner-wrapper" [class.inline]="inline">
      <div class="spinner" [style.width.px]="size" [style.height.px]="size"
           [style.border-width.px]="size > 30 ? 3 : 2"></div>
      <span *ngIf="label" class="spinner-label">{{ label }}</span>
    </div>
  `,
  styles: [`
    .spinner-wrapper {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 24px;

      &.inline {
        flex-direction: row;
        padding: 0;
      }
    }

    .spinner {
      border-radius: 50%;
      border: 2px solid var(--bg-border);
      border-top-color: var(--accent-cyan);
      animation: spin 0.7s linear infinite;
    }

    .spinner-label {
      font-size: 13px;
      color: var(--text-secondary);
      font-family: var(--font-mono);
    }
  `],
})
export class SpinnerComponent {
  @Input() size = 24;
  @Input() label = '';
  @Input() inline = false;
}
