import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

interface Campaign {
  id: string;
  name: string;
  description?: string;
  status: string;
  type: string;
  stats: { sent: number; opened: number; clicked: number; replied: number };
  ai_generated: boolean;
  created_at: string;
}

@Component({
  selector: 'app-campaign-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="campaign-card card" (click)="clicked.emit(campaign)">
      <div class="campaign-header">
        <div class="campaign-type-icon">
          <span class="material-icons">{{ getTypeIcon() }}</span>
        </div>
        <div class="campaign-info">
          <span class="campaign-name">{{ campaign.name }}</span>
          @if (campaign.ai_generated) {
            <span class="ai-tag">AI Generated</span>
          }
        </div>
        <span class="status-badge status-{{ campaign.status }}">{{ campaign.status }}</span>
      </div>

      @if (campaign.description) {
        <p class="campaign-desc">{{ campaign.description | slice:0:80 }}{{ campaign.description.length > 80 ? '...' : '' }}</p>
      }

      <div class="campaign-stats">
        <div class="stat-item">
          <span class="stat-value font-mono">{{ campaign.stats?.sent || 0 }}</span>
          <span class="stat-name">Sent</span>
        </div>
        <div class="stat-item">
          <span class="stat-value font-mono text-cyan">{{ openRate() }}%</span>
          <span class="stat-name">Open Rate</span>
        </div>
        <div class="stat-item">
          <span class="stat-value font-mono text-emerald">{{ clickRate() }}%</span>
          <span class="stat-name">Click Rate</span>
        </div>
        <div class="stat-item">
          <span class="stat-value font-mono text-violet">{{ campaign.stats?.replied || 0 }}</span>
          <span class="stat-name">Replies</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .campaign-card {
      cursor: pointer;
      transition: all var(--transition-fast);

      &:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-md);
      }
    }

    .campaign-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }

    .campaign-type-icon {
      width: 36px;
      height: 36px;
      border-radius: var(--radius-md);
      background: var(--accent-cyan-dim);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;

      .material-icons { font-size: 18px; color: var(--accent-cyan); }
    }

    .campaign-info {
      flex: 1;
      overflow: hidden;
    }

    .campaign-name {
      display: block;
      font-size: 14px;
      font-weight: 600;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .ai-tag {
      font-size: 10px;
      color: var(--accent-violet);
      font-weight: 500;
    }

    .status-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: var(--radius-full);
      text-transform: uppercase;
      flex-shrink: 0;

      &.status-draft { background: var(--bg-elevated); color: var(--text-secondary); }
      &.status-running { background: var(--accent-emerald-dim); color: var(--accent-emerald); }
      &.status-scheduled { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.status-completed { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.status-paused { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.status-failed { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
    }

    .campaign-desc {
      font-size: 12px;
      color: var(--text-secondary);
      margin-bottom: 12px;
    }

    .campaign-stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      padding-top: 12px;
      border-top: 1px solid var(--bg-border);
    }

    .stat-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }

    .stat-value {
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .stat-name {
      font-size: 10px;
      color: var(--text-muted);
      text-transform: uppercase;
    }
  `],
})
export class CampaignCardComponent {
  @Input() campaign!: Campaign;
  @Output() clicked = new EventEmitter<Campaign>();

  openRate(): string {
    const sent = this.campaign.stats?.sent || 0;
    const opened = this.campaign.stats?.opened || 0;
    if (sent === 0) return '0';
    return ((opened / sent) * 100).toFixed(1);
  }

  clickRate(): string {
    const sent = this.campaign.stats?.sent || 0;
    const clicked = this.campaign.stats?.clicked || 0;
    if (sent === 0) return '0';
    return ((clicked / sent) * 100).toFixed(1);
  }

  getTypeIcon(): string {
    const icons: Record<string, string> = {
      email: 'email',
      sms: 'sms',
      social: 'share',
      mixed: 'merge_type',
    };
    return icons[this.campaign.type] || 'campaign';
  }
}
