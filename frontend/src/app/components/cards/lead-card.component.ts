import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScoreGaugeComponent } from '../common/score-gauge.component';

interface Lead {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  company?: string;
  stage: string;
  score: number;
  is_hot: boolean;
  source?: string;
  created_at: string;
}

@Component({
  selector: 'app-lead-card',
  standalone: true,
  imports: [CommonModule, ScoreGaugeComponent],
  template: `
    <div class="lead-card card" [class.hot]="lead.is_hot" (click)="clicked.emit(lead)">
      <div class="lead-header">
        <div class="lead-avatar">{{ getInitials() }}</div>
        <div class="lead-info">
          <span class="lead-name">{{ lead.first_name }} {{ lead.last_name }}</span>
          <span class="lead-company">{{ lead.company || 'No company' }}</span>
        </div>
        <app-score-gauge [score]="lead.score" [size]="44" />
      </div>

      <div class="lead-meta">
        <span class="lead-email font-mono">{{ lead.email }}</span>
      </div>

      <div class="lead-footer">
        <span class="stage-badge stage-{{ lead.stage }}">{{ lead.stage }}</span>
        @if (lead.is_hot) {
          <span class="hot-badge">
            <span class="material-icons">local_fire_department</span>
            Hot
          </span>
        }
        @if (lead.source) {
          <span class="source-badge">{{ lead.source }}</span>
        }
      </div>
    </div>
  `,
  styles: [`
    .lead-card {
      cursor: pointer;
      transition: all var(--transition-fast);

      &:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-md);
        border-color: var(--accent-cyan-glow);
      }

      &.hot {
        border-color: rgba(239,68,68,0.3);
        background: linear-gradient(135deg, var(--bg-surface), rgba(239,68,68,0.03));
      }
    }

    .lead-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }

    .lead-avatar {
      width: 36px;
      height: 36px;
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

    .lead-info {
      flex: 1;
      overflow: hidden;
    }

    .lead-name {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .lead-company {
      font-size: 11px;
      color: var(--text-secondary);
    }

    .lead-meta {
      margin-bottom: 10px;
    }

    .lead-email {
      font-size: 11px;
      color: var(--text-secondary);
    }

    .lead-footer {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .stage-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: var(--radius-full);
      text-transform: uppercase;

      &.stage-new { background: var(--bg-elevated); color: var(--text-secondary); }
      &.stage-contacted { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.stage-qualified { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.stage-proposal { background: var(--accent-violet-dim); color: var(--accent-violet); }
      &.stage-negotiation { background: rgba(245,158,11,0.2); color: var(--accent-amber); }
      &.stage-won { background: var(--accent-emerald-dim); color: var(--accent-emerald); }
      &.stage-lost { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
    }

    .hot-badge {
      display: flex;
      align-items: center;
      gap: 2px;
      font-size: 10px;
      font-weight: 700;
      color: var(--accent-crimson);
      background: var(--accent-crimson-dim);
      padding: 2px 6px;
      border-radius: var(--radius-full);

      .material-icons { font-size: 12px; }
    }

    .source-badge {
      font-size: 10px;
      color: var(--text-muted);
      background: var(--bg-elevated);
      padding: 2px 6px;
      border-radius: var(--radius-full);
    }
  `],
})
export class LeadCardComponent {
  @Input() lead!: Lead;
  @Output() clicked = new EventEmitter<Lead>();

  getInitials(): string {
    const name = `${this.lead.first_name || ''} ${this.lead.last_name || ''}`.trim();
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || this.lead.email[0].toUpperCase();
  }
}
