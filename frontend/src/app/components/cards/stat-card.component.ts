import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stat-card card" [class.card-glow]="glowing">
      <div class="stat-header">
        <div class="stat-icon" [style.background]="iconBg" [style.color]="iconColor">
          <span class="material-icons">{{ icon }}</span>
        </div>
        @if (trend !== null) {
          <div class="trend" [class.positive]="trend > 0" [class.negative]="trend < 0">
            <span class="material-icons">{{ trend > 0 ? 'trending_up' : trend < 0 ? 'trending_down' : 'trending_flat' }}</span>
            <span>{{ Math.abs(trend) }}%</span>
          </div>
        }
      </div>

      <div class="stat-value font-display">
        {{ prefix }}{{ displayValue | number }}{{ suffix }}
      </div>
      <div class="stat-label">{{ label }}</div>

      @if (subValue !== null) {
        <div class="stat-sub">
          <span class="sub-label">{{ subLabel }}</span>
          <span class="sub-value font-mono">{{ subValue }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .stat-card {
      display: flex;
      flex-direction: column;
      gap: 12px;
      transition: all var(--transition-normal);

      &:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-md);
      }
    }

    .stat-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .stat-icon {
      width: 40px;
      height: 40px;
      border-radius: var(--radius-md);
      display: flex;
      align-items: center;
      justify-content: center;

      .material-icons { font-size: 20px; }
    }

    .trend {
      display: flex;
      align-items: center;
      gap: 2px;
      font-size: 12px;
      font-weight: 600;
      font-family: var(--font-mono);
      padding: 2px 8px;
      border-radius: var(--radius-full);

      .material-icons { font-size: 14px; }

      &.positive {
        color: var(--accent-emerald);
        background: var(--accent-emerald-dim);
      }
      &.negative {
        color: var(--accent-crimson);
        background: var(--accent-crimson-dim);
      }
    }

    .stat-value {
      font-size: 2rem;
      font-weight: 800;
      color: var(--text-primary);
      line-height: 1;
      animation: counterUp 0.5s ease;
    }

    .stat-label {
      font-size: 12px;
      color: var(--text-secondary);
      font-weight: 500;
    }

    .stat-sub {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 8px;
      border-top: 1px solid var(--bg-border);
    }

    .sub-label {
      font-size: 11px;
      color: var(--text-muted);
    }

    .sub-value {
      font-size: 12px;
      color: var(--text-secondary);
    }
  `],
})
export class StatCardComponent implements OnChanges {
  @Input() value = 0;
  @Input() label = '';
  @Input() icon = 'bar_chart';
  @Input() iconColor = 'var(--accent-cyan)';
  @Input() iconBg = 'var(--accent-cyan-dim)';
  @Input() trend: number | null = null;
  @Input() prefix = '';
  @Input() suffix = '';
  @Input() subLabel = '';
  @Input() subValue: string | null = null;
  @Input() glowing = false;

  displayValue = 0;
  protected Math = Math;

  ngOnChanges(): void {
    this.animateValue(this.displayValue, this.value);
  }

  private animateValue(from: number, to: number): void {
    const duration = 800;
    const steps = 30;
    const increment = (to - from) / steps;
    let current = from;
    let step = 0;

    const timer = setInterval(() => {
      step++;
      current += increment;
      this.displayValue = Math.round(current);

      if (step >= steps) {
        this.displayValue = to;
        clearInterval(timer);
      }
    }, duration / steps);
  }
}
