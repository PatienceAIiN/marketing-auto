import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { CampaignCardComponent } from '../../components/cards/campaign-card.component';
import { SpinnerComponent } from '../../components/common/spinner.component';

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
  selector: 'app-campaigns',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, CampaignCardComponent, SpinnerComponent],
  template: `
    <div class="campaigns-page fade-in">
      <div class="page-header">
        <div>
          <h1>Campaigns</h1>
          <p class="text-secondary text-sm">Email campaigns and outreach sequences</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary" (click)="showCreate = !showCreate">
            <span class="material-icons">add</span>
            New Campaign
          </button>
          <button class="btn btn-primary" (click)="generateWithAI()">
            <span class="material-icons">auto_awesome</span>
            Generate with AI
          </button>
        </div>
      </div>

      <!-- Status Filters -->
      <div class="status-filters">
        @for (status of statuses; track status.value) {
          <button class="filter-btn" [class.active]="filterStatus === status.value"
            (click)="filterStatus = status.value; loadCampaigns()">
            {{ status.label }}
          </button>
        }
      </div>

      <!-- Create Campaign -->
      @if (showCreate) {
        <div class="card create-campaign slide-down">
          <h3>Create Campaign</h3>
          <div class="form-grid">
            <div class="form-group">
              <label>CAMPAIGN NAME *</label>
              <input type="text" [(ngModel)]="newCampaign.name" placeholder="Q4 Outreach Campaign">
            </div>
            <div class="form-group">
              <label>TYPE</label>
              <select [(ngModel)]="newCampaign.type">
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="social">Social</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>DESCRIPTION</label>
            <textarea [(ngModel)]="newCampaign.description" rows="2" placeholder="Campaign goal and target audience..."></textarea>
          </div>
          <div class="form-actions">
            <button class="btn btn-ghost" (click)="showCreate = false">Cancel</button>
            <button class="btn btn-primary" (click)="createCampaign()" [disabled]="!newCampaign.name">
              Create Campaign
            </button>
          </div>
        </div>
      }

      @if (loading()) {
        <div style="display:flex; justify-content:center; padding:40px">
          <app-spinner [size]="32" label="Loading campaigns..." />
        </div>
      }

      @if (!loading()) {
        <div class="campaigns-grid">
          @for (campaign of campaigns(); track campaign.id) {
            <app-campaign-card
              [campaign]="campaign"
              (clicked)="openCampaign($event)"
            />
          }
        </div>

        @if (campaigns().length === 0) {
          <div class="empty-state">
            <span class="material-icons empty-icon">campaign</span>
            <h3>No campaigns yet</h3>
            <p>Create your first campaign or let the AI generate one</p>
            <button class="btn btn-primary" (click)="generateWithAI()" style="margin-top: 16px">
              <span class="material-icons">auto_awesome</span>
              Generate with AI
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .campaigns-page { max-width: 1400px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
      h1 { font-size: 1.75rem; }
    }

    .header-actions { display: flex; gap: 12px; }

    .status-filters {
      display: flex;
      gap: 8px;
      margin-bottom: 20px;
    }

    .filter-btn {
      padding: 6px 14px;
      border-radius: var(--radius-full);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      font-size: 12px;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      transition: all var(--transition-fast);

      &:hover { color: var(--text-primary); }
      &.active {
        background: var(--accent-cyan-dim);
        color: var(--accent-cyan);
        border-color: var(--accent-cyan-glow);
      }
    }

    .create-campaign {
      margin-bottom: 20px;
      h3 { margin-bottom: 16px; }
    }

    .form-grid {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 12px;
      margin-bottom: 12px;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      padding-top: 12px;
      border-top: 1px solid var(--bg-border);
    }

    .campaigns-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 16px;
    }
  `],
})
export class CampaignsComponent implements OnInit {
  campaigns = signal<Campaign[]>([]);
  loading = signal(true);
  showCreate = false;
  filterStatus = '';

  newCampaign = { name: '', type: 'email', description: '' };

  statuses = [
    { value: '', label: 'All' },
    { value: 'draft', label: 'Draft' },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'running', label: 'Running' },
    { value: 'completed', label: 'Completed' },
    { value: 'paused', label: 'Paused' },
  ];

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void { this.loadCampaigns(); }

  loadCampaigns(): void {
    this.loading.set(true);
    const params: Record<string, string | number> = { limit: 20 };
    if (this.filterStatus) params['status'] = this.filterStatus;

    this.api.get<Campaign[]>('/campaigns', params).subscribe({
      next: (res) => {
        if (res.success) this.campaigns.set(res.data || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  createCampaign(): void {
    this.api.post<Campaign>('/campaigns', this.newCampaign).subscribe({
      next: (res) => {
        if (res.success) {
          this.toastService.success('Campaign Created', this.newCampaign.name);
          this.showCreate = false;
          this.newCampaign = { name: '', type: 'email', description: '' };
          this.loadCampaigns();
        }
      },
    });
  }

  generateWithAI(): void {
    const name = prompt('What is this campaign for? (e.g., "Q4 SaaS outreach to startup founders")');
    if (!name) return;

    this.api.post<Campaign>('/campaigns', {
      name: name,
      description: name,
      type: 'email',
    }).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.api.post(`/campaigns/${res.data.id}/generate-content`).subscribe({
            next: () => {
              this.toastService.success('AI Campaign Created', 'Content has been generated');
              this.loadCampaigns();
            },
          });
        }
      },
    });
  }

  openCampaign(campaign: Campaign): void {
    window.location.href = `/campaigns/${campaign.id}`;
  }
}
