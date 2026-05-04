import { Component, Input, Output, EventEmitter, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from './modal.component';
import { SpinnerComponent } from '../common/spinner.component';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';

interface Campaign {
  id?: string;
  name: string;
  type: string;
  status?: string;
  subject?: string;
  content?: string;
  target_audience?: string;
  scheduled_at?: string;
  ai_generated?: boolean;
}

interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
}

@Component({
  selector: 'app-campaign-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, SpinnerComponent],
  template: `
    <app-modal [title]="campaign ? 'Edit Campaign' : 'New Campaign'" size="lg" (close)="close.emit()">
      <form class="campaign-form" (ngSubmit)="save()">
        <!-- Name & Type -->
        <div class="form-grid">
          <div class="field-group full-width">
            <label for="camp-name">Campaign Name *</label>
            <input id="camp-name" type="text" [(ngModel)]="form.name" name="name" required placeholder="e.g., Q4 Follow-Up Sequence">
          </div>
          <div class="field-group">
            <label for="camp-type">Type *</label>
            <select id="camp-type" [(ngModel)]="form.type" name="type">
              <option value="email_sequence">Email Sequence</option>
              <option value="drip">Drip Campaign</option>
              <option value="broadcast">Broadcast</option>
              <option value="follow_up">Follow-Up</option>
              <option value="nurture">Nurture</option>
            </select>
          </div>
          <div class="field-group">
            <label for="camp-audience">Target Audience</label>
            <select id="camp-audience" [(ngModel)]="form.target_audience" name="target_audience">
              <option value="all">All Leads</option>
              <option value="new">New Leads</option>
              <option value="qualified">Qualified Leads</option>
              <option value="hot">Hot Leads (Score ≥ 80)</option>
              <option value="cold">Cold Leads (Score < 40)</option>
              <option value="inactive">Inactive Leads</option>
            </select>
          </div>
        </div>

        <!-- Subject -->
        <div class="field-group">
          <label for="camp-subject">Email Subject *</label>
          <input id="camp-subject" type="text" [(ngModel)]="form.subject" name="subject" required placeholder="Subject line for your emails">
        </div>

        <!-- Content -->
        <div class="field-group">
          <div class="content-header">
            <label for="camp-content">Email Content *</label>
            <button type="button" class="btn btn-ghost btn-sm" (click)="generateAI()" [disabled]="generating()">
              <app-spinner *ngIf="generating()" [size]="12" [inline]="true" />
              <span class="material-icons" *ngIf="!generating()">auto_awesome</span>
              AI Generate
            </button>
          </div>
          <textarea id="camp-content" [(ngModel)]="form.content" name="content" rows="8"
            placeholder="Write your email content here, or use AI Generate to create it automatically..."></textarea>
        </div>

        <!-- Template picker -->
        @if (templates().length > 0) {
          <div class="field-group">
            <label>Use Template</label>
            <div class="template-grid">
              @for (tmpl of templates(); track tmpl.id) {
                <button type="button" class="template-card" (click)="applyTemplate(tmpl)">
                  <span class="tmpl-name">{{ tmpl.name }}</span>
                  <span class="tmpl-subj text-secondary">{{ tmpl.subject }}</span>
                </button>
              }
            </div>
          </div>
        }

        <!-- Schedule -->
        <div class="field-group">
          <label for="camp-schedule">Schedule (optional)</label>
          <input id="camp-schedule" type="datetime-local" [(ngModel)]="form.scheduled_at" name="scheduled_at">
          <p class="field-hint">Leave blank to save as draft</p>
        </div>

        <!-- Actions -->
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" (click)="close.emit()">Cancel</button>
          <button type="button" class="btn btn-secondary" (click)="saveDraft()" [disabled]="saving()">Save Draft</button>
          <button type="submit" class="btn btn-primary" [disabled]="saving() || !form.name || !form.subject">
            <app-spinner *ngIf="saving()" [size]="14" [inline]="true" />
            {{ form.scheduled_at ? 'Schedule Campaign' : 'Create Campaign' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
  styles: [`
    .campaign-form { display: flex; flex-direction: column; gap: 18px; }

    .form-grid {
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

    .content-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;

      label { margin: 0; }
    }

    .field-hint { font-size: 11px; color: var(--text-muted); margin: 0; }

    .template-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }

    .template-card {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      padding: 10px 12px;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      cursor: pointer;
      transition: all var(--transition-fast);
      text-align: left;

      &:hover {
        border-color: var(--accent-cyan-glow);
        background: var(--accent-cyan-dim);
      }
    }

    .tmpl-name { font-size: 12px; font-weight: 600; color: var(--text-primary); }
    .tmpl-subj { font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; width: 100%; }

    .form-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      padding-top: 16px;
      border-top: 1px solid var(--bg-border);
    }
  `],
})
export class CampaignModalComponent implements OnInit {
  @Input() campaign: Campaign | null = null;
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<Campaign>();

  templates = signal<EmailTemplate[]>([]);
  saving = signal(false);
  generating = signal(false);

  form: Campaign = {
    name: '',
    type: 'email_sequence',
    subject: '',
    content: '',
    target_audience: 'all',
  };

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void {
    if (this.campaign) {
      this.form = { ...this.campaign };
    }
    // Load templates
    this.api.get<EmailTemplate[]>('/templates').subscribe({
      next: (res) => {
        if (res.success) this.templates.set(res.data as EmailTemplate[] || []);
      },
    });
  }

  applyTemplate(tmpl: EmailTemplate): void {
    this.form.subject = tmpl.subject;
    this.form.content = tmpl.body;
    this.toastService.info('Template Applied', tmpl.name);
  }

  generateAI(): void {
    if (!this.form.name || !this.form.target_audience) {
      this.toastService.warning('Fill in campaign name and audience first');
      return;
    }
    this.generating.set(true);
    this.api.post('/campaigns/generate', { name: this.form.name, type: this.form.type, audience: this.form.target_audience }).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const data = res.data as { subject: string; content: string };
          this.form.subject = data.subject || this.form.subject;
          this.form.content = data.content || this.form.content;
          this.toastService.success('AI Content Generated');
        }
        this.generating.set(false);
      },
      error: () => this.generating.set(false),
    });
  }

  saveDraft(): void {
    this.doSave('draft');
  }

  save(): void {
    this.doSave(this.form.scheduled_at ? 'scheduled' : 'active');
  }

  private doSave(status: string): void {
    if (!this.form.name || !this.form.subject) return;
    this.saving.set(true);
    const payload = { ...this.form, status };

    const request = this.campaign?.id
      ? this.api.put(`/campaigns/${this.campaign.id}`, payload)
      : this.api.post('/campaigns', payload);

    request.subscribe({
      next: (res) => {
        if (res.success) {
          this.toastService.success(this.campaign ? 'Campaign Updated' : 'Campaign Created');
          this.saved.emit(res.data as Campaign);
          this.close.emit();
        }
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }
}
