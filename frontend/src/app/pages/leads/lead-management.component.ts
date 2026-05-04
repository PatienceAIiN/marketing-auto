import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { LeadCardComponent } from '../../components/cards/lead-card.component';
import { ScoreGaugeComponent } from '../../components/common/score-gauge.component';
import { SpinnerComponent } from '../../components/common/spinner.component';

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
  last_contacted_at?: string;
  tags?: string[];
}

@Component({
  selector: 'app-lead-management',
  standalone: true,
  imports: [CommonModule, FormsModule, LeadCardComponent, ScoreGaugeComponent, SpinnerComponent],
  template: `
    <div class="leads-page fade-in">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1>Lead Management</h1>
          <p class="text-secondary text-sm">{{ totalLeads }} leads in pipeline</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-secondary" (click)="exportCSV()">
            <span class="material-icons">download</span> Export CSV
          </button>
          <button class="btn btn-secondary" (click)="showImport = !showImport">
            <span class="material-icons">upload</span> Import
          </button>
          <button class="btn btn-primary" (click)="showAddLead = !showAddLead">
            <span class="material-icons">add</span> Add Lead
          </button>
        </div>
      </div>

      <!-- Filters -->
      <div class="filters-bar">
        <div class="search-box">
          <span class="material-icons">search</span>
          <input type="text" [(ngModel)]="searchQuery" (ngModelChange)="onSearch()" placeholder="Search leads...">
        </div>

        <select [(ngModel)]="filterStage" (ngModelChange)="loadLeads()">
          <option value="">All Stages</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="qualified">Qualified</option>
          <option value="proposal">Proposal</option>
          <option value="negotiation">Negotiation</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
        </select>

        <select [(ngModel)]="filterHot" (ngModelChange)="loadLeads()">
          <option value="">All Leads</option>
          <option value="true">Hot Leads Only</option>
        </select>

        <select [(ngModel)]="sortBy" (ngModelChange)="loadLeads()">
          <option value="created_at">Newest First</option>
          <option value="score">Highest Score</option>
          <option value="last_contacted_at">Recently Contacted</option>
        </select>
      </div>

      <!-- Stage tabs -->
      <div class="stage-tabs">
        @for (stage of stages; track stage.value) {
          <button class="stage-tab"
            [class.active]="filterStage === stage.value"
            (click)="filterStage = stage.value; loadLeads()">
            {{ stage.label }}
            <span class="tab-count">{{ getStageStat(stage.value) }}</span>
          </button>
        }
      </div>

      <!-- Add Lead Form -->
      @if (showAddLead) {
        <div class="card add-lead-form slide-down">
          <h3>Add New Lead</h3>
          <div class="form-grid-3">
            <div class="form-group">
              <label>EMAIL *</label>
              <input type="email" [(ngModel)]="newLead.email" placeholder="lead@company.com">
            </div>
            <div class="form-group">
              <label>FIRST NAME</label>
              <input type="text" [(ngModel)]="newLead.firstName" placeholder="First">
            </div>
            <div class="form-group">
              <label>LAST NAME</label>
              <input type="text" [(ngModel)]="newLead.lastName" placeholder="Last">
            </div>
            <div class="form-group">
              <label>COMPANY</label>
              <input type="text" [(ngModel)]="newLead.company" placeholder="Company Inc">
            </div>
            <div class="form-group">
              <label>SOURCE</label>
              <select [(ngModel)]="newLead.source">
                <option value="manual">Manual</option>
                <option value="website">Website</option>
                <option value="linkedin">LinkedIn</option>
                <option value="referral">Referral</option>
                <option value="cold_outreach">Cold Outreach</option>
                <option value="inbound">Inbound</option>
              </select>
            </div>
            <div class="form-group">
              <label>PHONE</label>
              <input type="tel" [(ngModel)]="newLead.phone" placeholder="+1 234 567 8900">
            </div>
          </div>
          <div class="form-actions">
            <button class="btn btn-ghost" (click)="showAddLead = false">Cancel</button>
            <button class="btn btn-primary" (click)="addLead()" [disabled]="!newLead.email">
              Add Lead
            </button>
          </div>
        </div>
      }

      <!-- Loading -->
      @if (loading()) {
        <div style="display:flex; justify-content:center; padding: 40px">
          <app-spinner [size]="32" label="Loading leads..." />
        </div>
      }

      <!-- Leads Grid -->
      @if (!loading()) {
        <div class="leads-grid">
          @for (lead of leads(); track lead.id) {
            <app-lead-card [lead]="lead" (clicked)="openLead($event)" />
          }
        </div>

        @if (leads().length === 0) {
          <div class="empty-state">
            <span class="material-icons empty-icon">people</span>
            <h3>No leads found</h3>
            <p>{{ searchQuery ? 'Try adjusting your search' : 'Add your first lead to get started' }}</p>
            <button class="btn btn-primary" (click)="showAddLead = true" style="margin-top: 16px">
              Add First Lead
            </button>
          </div>
        }

        <!-- Pagination -->
        @if (totalPages > 1) {
          <div class="pagination">
            <button class="btn btn-ghost btn-sm" (click)="prevPage()" [disabled]="page === 1">← Prev</button>
            <span class="page-info font-mono">{{ page }} / {{ totalPages }}</span>
            <button class="btn btn-ghost btn-sm" (click)="nextPage()" [disabled]="page >= totalPages">Next →</button>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .leads-page { max-width: 1400px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;
      h1 { font-size: 1.75rem; }
    }

    .header-actions { display: flex; gap: 12px; }

    .filters-bar {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;

      select { max-width: 180px; }
    }

    .search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      padding: 0 12px;
      flex: 1;
      max-width: 300px;
      transition: border-color var(--transition-fast);

      &:focus-within { border-color: var(--accent-cyan); }

      .material-icons { font-size: 18px; color: var(--text-secondary); }

      input {
        background: none;
        border: none;
        outline: none;
        color: var(--text-primary);
        font-size: 14px;
        width: 100%;
        padding: 9px 0;
      }
    }

    .stage-tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 20px;
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .stage-tab {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: var(--radius-full);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      font-size: 12px;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      white-space: nowrap;
      transition: all var(--transition-fast);

      &:hover { color: var(--text-primary); border-color: var(--text-muted); }
      &.active {
        background: var(--accent-cyan-dim);
        color: var(--accent-cyan);
        border-color: var(--accent-cyan-glow);
      }
    }

    .tab-count {
      background: var(--bg-border);
      color: var(--text-secondary);
      padding: 1px 6px;
      border-radius: var(--radius-full);
      font-size: 10px;
      font-family: var(--font-mono);

      .stage-tab.active & {
        background: var(--accent-cyan-glow);
        color: var(--accent-cyan);
      }
    }

    .add-lead-form {
      margin-bottom: 20px;

      h3 { margin-bottom: 16px; }
    }

    .form-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }

    .form-actions {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
      padding-top: 12px;
      border-top: 1px solid var(--bg-border);
    }

    .leads-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 16px;
    }

    .pagination {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 24px 0;
    }

    .page-info {
      font-size: 13px;
      color: var(--text-secondary);
    }

    @media (max-width: 768px) {
      .form-grid-3 { grid-template-columns: 1fr; }
      .leads-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class LeadManagementComponent implements OnInit {
  leads = signal<Lead[]>([]);
  loading = signal(true);
  showAddLead = false;
  showImport = false;
  searchQuery = '';
  filterStage = '';
  filterHot = '';
  sortBy = 'created_at';
  page = 1;
  totalLeads = 0;
  totalPages = 1;
  stageStats: Record<string, number> = {};

  newLead = {
    email: '', firstName: '', lastName: '', company: '', phone: '', source: 'manual',
  };

  stages = [
    { value: '', label: 'All' },
    { value: 'new', label: 'New' },
    { value: 'contacted', label: 'Contacted' },
    { value: 'qualified', label: 'Qualified' },
    { value: 'proposal', label: 'Proposal' },
    { value: 'negotiation', label: 'Negotiation' },
    { value: 'won', label: 'Won' },
    { value: 'lost', label: 'Lost' },
  ];

  private searchTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.loadLeads();
    this.loadStageStats();
  }

  loadLeads(): void {
    this.loading.set(true);
    const params: Record<string, string | number> = {
      page: this.page,
      limit: 24,
      sortBy: this.sortBy,
      sortDir: this.sortBy === 'created_at' ? 'DESC' : 'DESC',
    };

    if (this.filterStage) params['stage'] = this.filterStage;
    if (this.filterHot) params['isHot'] = this.filterHot;
    if (this.searchQuery) params['search'] = this.searchQuery;

    this.api.get<Lead[]>('/leads', params).subscribe({
      next: (res) => {
        if (res.success) {
          this.leads.set(res.data || []);
          this.totalLeads = res.pagination?.total || 0;
          this.totalPages = res.pagination?.pages || 1;
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadStageStats(): void {
    this.api.get<{ stage: string; count: number }[]>('/analytics/leads').subscribe({
      next: (res) => {
        if (res.success) {
          const analytics = res.data as unknown as { stageDistribution: { stage: string; count: string }[] };
          this.stageStats = {};
          analytics?.stageDistribution?.forEach(s => {
            this.stageStats[s.stage] = parseInt(s.count);
          });
        }
      },
    });
  }

  getStageStat(stage: string): number {
    if (!stage) return this.totalLeads;
    return this.stageStats[stage] || 0;
  }

  onSearch(): void {
    if (this.searchTimeout) clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.page = 1;
      this.loadLeads();
    }, 400);
  }

  openLead(lead: Lead): void {
    console.log('Open lead:', lead);
  }

  addLead(): void {
    if (!this.newLead.email) return;

    this.api.post<Lead>('/leads', this.newLead).subscribe({
      next: (res) => {
        if (res.success) {
          this.toastService.success('Lead Added', `${this.newLead.email} added successfully`);
          this.showAddLead = false;
          this.newLead = { email: '', firstName: '', lastName: '', company: '', phone: '', source: 'manual' };
          this.loadLeads();
        }
      },
      error: (err) => {
        this.toastService.error('Failed to add lead', err.error?.message);
      },
    });
  }

  exportCSV(): void {
    window.open('/api/leads/export/csv', '_blank');
  }

  prevPage(): void {
    if (this.page > 1) {
      this.page--;
      this.loadLeads();
    }
  }

  nextPage(): void {
    if (this.page < this.totalPages) {
      this.page++;
      this.loadLeads();
    }
  }
}
