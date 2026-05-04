import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { SpinnerComponent } from '../../components/common/spinner.component';

@Component({
  selector: 'app-campaign-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, SpinnerComponent],
  template: `
    <div class="campaign-detail fade-in">
      <div class="page-header">
        <div>
          <a routerLink="/campaigns" class="back-link">
            <span class="material-icons">arrow_back</span> Campaigns
          </a>
          <h1>{{ campaign()?.name || 'Loading...' }}</h1>
        </div>
        <div class="header-actions">
          @if (campaign()?.status === 'draft') {
            <button class="btn btn-secondary" (click)="generateContent()">
              <span class="material-icons">auto_awesome</span> Generate Content
            </button>
            <button class="btn btn-primary" (click)="launch()">
              <span class="material-icons">send</span> Launch Campaign
            </button>
          }
        </div>
      </div>

      @if (loading()) {
        <app-spinner [size]="32" label="Loading campaign..." />
      }

      @if (campaign()) {
        <div class="detail-grid">
          <div class="card">
            <h3>Campaign Overview</h3>
            <div class="stats-row">
              <div class="stat">
                <span class="stat-n font-mono">{{ campaign()!.stats?.sent || 0 }}</span>
                <span class="stat-l">Sent</span>
              </div>
              <div class="stat">
                <span class="stat-n font-mono text-cyan">{{ campaign()!.stats?.opened || 0 }}</span>
                <span class="stat-l">Opened</span>
              </div>
              <div class="stat">
                <span class="stat-n font-mono text-emerald">{{ campaign()!.stats?.clicked || 0 }}</span>
                <span class="stat-l">Clicked</span>
              </div>
              <div class="stat">
                <span class="stat-n font-mono text-violet">{{ campaign()!.stats?.replied || 0 }}</span>
                <span class="stat-l">Replied</span>
              </div>
            </div>

            <div class="detail-meta">
              <div class="meta-row">
                <span class="meta-key">Status</span>
                <span class="badge badge-{{ getStatusColor() }}">{{ campaign()!.status }}</span>
              </div>
              <div class="meta-row">
                <span class="meta-key">Type</span>
                <span class="meta-val">{{ campaign()!.type }}</span>
              </div>
              <div class="meta-row">
                <span class="meta-key">AI Generated</span>
                <span class="meta-val">{{ campaign()!.ai_generated ? 'Yes' : 'No' }}</span>
              </div>
              <div class="meta-row">
                <span class="meta-key">Created</span>
                <span class="meta-val font-mono">{{ formatDate(campaign()!.created_at) }}</span>
              </div>
            </div>
          </div>

          @if (campaign()!.content) {
            <div class="card">
              <h3>Email Content</h3>
              <div class="content-preview">
                <div class="content-subject">
                  <label>SUBJECT</label>
                  <span>{{ getContent('subject') }}</span>
                </div>
                <div class="content-body" [innerHTML]="getContent('body_html')"></div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .campaign-detail { max-width: 1000px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
    }

    .back-link {
      display: flex;
      align-items: center;
      gap: 4px;
      color: var(--text-secondary);
      font-size: 13px;
      text-decoration: none;
      margin-bottom: 8px;

      &:hover { color: var(--text-primary); }
      .material-icons { font-size: 16px; }
    }

    .header-actions { display: flex; gap: 12px; }

    .detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }

    .stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      padding: 16px 0;
      border-bottom: 1px solid var(--bg-border);
      margin-bottom: 16px;
    }

    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }

    .stat-n { font-size: 1.5rem; font-weight: 700; color: var(--text-primary); }
    .stat-l { font-size: 11px; color: var(--text-muted); text-transform: uppercase; }

    .detail-meta { display: flex; flex-direction: column; gap: 10px; }

    .meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .meta-key { font-size: 12px; color: var(--text-secondary); }
    .meta-val { font-size: 13px; color: var(--text-primary); }

    .content-preview {
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      overflow: hidden;
    }

    .content-subject {
      padding: 12px 16px;
      background: var(--bg-elevated);
      border-bottom: 1px solid var(--bg-border);
      display: flex;
      gap: 12px;
      align-items: center;

      label { font-size: 10px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; flex-shrink: 0; }
      span { font-size: 13px; color: var(--text-primary); }
    }

    .content-body {
      padding: 16px;
      font-size: 13px;
      color: var(--text-secondary);
      max-height: 300px;
      overflow-y: auto;
    }
  `],
})
export class CampaignDetailComponent implements OnInit {
  campaign = signal<Record<string, unknown> | null>(null);
  loading = signal(true);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private toastService: ToastService,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.loadCampaign(id);
  }

  loadCampaign(id: string): void {
    this.api.get<Record<string, unknown>>(`/campaigns/${id}`).subscribe({
      next: (res) => {
        if (res.success) this.campaign.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  generateContent(): void {
    const id = this.campaign()?.['id'] as string;
    this.api.post(`/campaigns/${id}/generate-content`, { tone: 'professional' }).subscribe({
      next: () => {
        this.toastService.success('Content Generated', 'AI has created email content');
        this.loadCampaign(id);
      },
    });
  }

  launch(): void {
    const id = this.campaign()?.['id'] as string;
    this.api.post(`/campaigns/${id}/launch`).subscribe({
      next: () => {
        this.toastService.success('Campaign Launched!', 'Emails are being sent');
        this.loadCampaign(id);
      },
    });
  }

  getContent(key: string): string {
    const content = this.campaign()?.['content'] as Record<string, string>;
    return content?.[key] || '';
  }

  getStatusColor(): string {
    const map: Record<string, string> = {
      draft: 'gray', running: 'emerald', completed: 'cyan', failed: 'crimson', scheduled: 'amber',
    };
    return map[this.campaign()?.['status'] as string] || 'gray';
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
}
