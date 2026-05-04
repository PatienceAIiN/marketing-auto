import { Component, Input, Output, EventEmitter, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from './modal.component';
import { SpinnerComponent } from '../common/spinner.component';
import { ScoreGaugeComponent } from '../common/score-gauge.component';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';

interface Lead {
  id: string;
  name: string;
  email: string;
  company?: string;
  title?: string;
  phone?: string;
  source?: string;
  status: string;
  score: number;
  tags?: string[];
  notes?: string;
  created_at: string;
  last_contacted_at?: string;
  custom_fields?: Record<string, unknown>;
}

@Component({
  selector: 'app-lead-detail-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, SpinnerComponent, ScoreGaugeComponent],
  template: `
    <app-modal [title]="lead() ? lead()!.name : 'Lead Details'" size="lg" (close)="close.emit()">
      @if (loading()) {
        <div style="display:flex;justify-content:center;padding:40px">
          <app-spinner [size]="32" label="Loading lead..." />
        </div>
      }

      @if (!loading() && lead()) {
        <div class="lead-detail">
          <!-- Score + Status Header -->
          <div class="lead-header">
            <div class="lead-avatar">{{ lead()!.name[0] }}</div>
            <div class="lead-info">
              <h2 class="lead-name">{{ lead()!.name }}</h2>
              <span class="lead-email text-secondary">{{ lead()!.email }}</span>
              @if (lead()!.company) {
                <span class="lead-company text-secondary text-sm">{{ lead()!.title ? lead()!.title + ' at ' : '' }}{{ lead()!.company }}</span>
              }
            </div>
            <div class="score-wrapper">
              <app-score-gauge [score]="lead()!.score" [size]="80" />
            </div>
          </div>

          <!-- Status & Tags -->
          <div class="tags-row">
            <span class="status-chip status-{{ lead()!.status }}">{{ lead()!.status }}</span>
            @if (lead()!.source) {
              <span class="badge badge-gray">{{ lead()!.source }}</span>
            }
            @for (tag of lead()!.tags || []; track tag) {
              <span class="badge badge-cyan">{{ tag }}</span>
            }
          </div>

          <!-- Edit Form -->
          <div class="detail-grid">
            <div class="field-group">
              <label>Name</label>
              <input type="text" [(ngModel)]="form.name">
            </div>
            <div class="field-group">
              <label>Email</label>
              <input type="email" [(ngModel)]="form.email">
            </div>
            <div class="field-group">
              <label>Company</label>
              <input type="text" [(ngModel)]="form.company">
            </div>
            <div class="field-group">
              <label>Title</label>
              <input type="text" [(ngModel)]="form.title">
            </div>
            <div class="field-group">
              <label>Phone</label>
              <input type="tel" [(ngModel)]="form.phone">
            </div>
            <div class="field-group">
              <label>Status</label>
              <select [(ngModel)]="form.status">
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="negotiating">Negotiating</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            <div class="field-group full-width">
              <label>Notes</label>
              <textarea [(ngModel)]="form.notes" rows="3"></textarea>
            </div>
          </div>

          <!-- Timeline -->
          <div class="timeline-section">
            <h4 class="section-title">Timeline</h4>
            <div class="timeline">
              <div class="timeline-item">
                <span class="t-dot dot-cyan"></span>
                <span class="t-label">Created</span>
                <span class="t-time font-mono">{{ formatDate(lead()!.created_at) }}</span>
              </div>
              @if (lead()!.last_contacted_at) {
                <div class="timeline-item">
                  <span class="t-dot dot-violet"></span>
                  <span class="t-label">Last Contacted</span>
                  <span class="t-time font-mono">{{ formatDate(lead()!.last_contacted_at!) }}</span>
                </div>
              }
            </div>
          </div>

          <!-- Actions -->
          <div class="detail-actions">
            <button class="btn btn-ghost" (click)="close.emit()">Cancel</button>
            <button class="btn btn-secondary" (click)="sendEmail()">
              <span class="material-icons">email</span> Send Email
            </button>
            <button class="btn btn-primary" (click)="save()" [disabled]="saving()">
              <app-spinner *ngIf="saving()" [size]="14" [inline]="true" />
              Save Changes
            </button>
          </div>
        </div>
      }
    </app-modal>
  `,
  styles: [`
    .lead-detail { display: flex; flex-direction: column; gap: 20px; }

    .lead-header {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .lead-avatar {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--accent-violet-dim);
      border: 2px solid var(--accent-violet);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      font-weight: 800;
      color: var(--accent-violet);
      flex-shrink: 0;
    }

    .lead-info {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .lead-name { font-size: 1.25rem; font-weight: 700; margin: 0; }
    .lead-email { font-size: 13px; }
    .lead-company { font-size: 12px; }

    .score-wrapper { flex-shrink: 0; }

    .tags-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }

    .status-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: var(--radius-full);
      text-transform: capitalize;

      &.status-new { background: var(--accent-cyan-dim); color: var(--accent-cyan); }
      &.status-contacted { background: var(--accent-violet-dim); color: var(--accent-violet); }
      &.status-qualified { background: var(--accent-emerald-dim); color: var(--accent-emerald); }
      &.status-negotiating { background: var(--accent-amber-dim); color: var(--accent-amber); }
      &.status-converted { background: var(--accent-emerald-dim); color: var(--accent-emerald); }
      &.status-lost { background: var(--accent-crimson-dim); color: var(--accent-crimson); }
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;

      .full-width { grid-column: 1 / -1; }
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 4px;

      label {
        font-size: 10px;
        font-weight: 700;
        color: var(--text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    }

    .timeline-section { display: flex; flex-direction: column; gap: 10px; }
    .section-title { font-size: 11px; font-weight: 700; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.05em; margin: 0; }

    .timeline { display: flex; flex-direction: column; gap: 8px; }
    .timeline-item {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
    }

    .t-dot {
      width: 8px; height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
      &.dot-cyan { background: var(--accent-cyan); }
      &.dot-violet { background: var(--accent-violet); }
    }

    .t-label { flex: 1; color: var(--text-secondary); }
    .t-time { font-size: 11px; color: var(--text-muted); }

    .detail-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      padding-top: 16px;
      border-top: 1px solid var(--bg-border);
    }
  `],
})
export class LeadDetailModalComponent implements OnInit {
  @Input() leadId!: string;
  @Output() close = new EventEmitter<void>();
  @Output() updated = new EventEmitter<void>();
  @Output() emailRequested = new EventEmitter<Lead>();

  lead = signal<Lead | null>(null);
  loading = signal(true);
  saving = signal(false);

  form: Partial<Lead> = {};

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.api.get<Lead>(`/leads/${this.leadId}`).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const l = res.data as Lead;
          this.lead.set(l);
          this.form = { name: l.name, email: l.email, company: l.company, title: l.title, phone: l.phone, status: l.status, notes: l.notes };
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  save(): void {
    this.saving.set(true);
    this.api.put(`/leads/${this.leadId}`, this.form).subscribe({
      next: (res) => {
        if (res.success) {
          this.lead.update(l => l ? { ...l, ...this.form } : l);
          this.toastService.success('Lead Updated');
          this.updated.emit();
        }
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  sendEmail(): void {
    const l = this.lead();
    if (l) this.emailRequested.emit(l);
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
