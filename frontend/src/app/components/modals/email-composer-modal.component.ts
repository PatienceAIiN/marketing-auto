import { Component, Input, Output, EventEmitter, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from './modal.component';
import { SpinnerComponent } from '../common/spinner.component';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';

interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
}

@Component({
  selector: 'app-email-composer-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, SpinnerComponent],
  template: `
    <app-modal title="Compose Email" size="lg" (close)="close.emit()">
      <div class="composer">
        <!-- Recipient -->
        <div class="field-group">
          <label>To *</label>
          <input type="email" [(ngModel)]="to" placeholder="recipient@example.com" [readonly]="!!leadEmail">
        </div>

        <!-- Template Picker -->
        @if (templates().length > 0) {
          <div class="field-group">
            <label>Template (optional)</label>
            <select [(ngModel)]="selectedTemplateId" (ngModelChange)="applyTemplate($event)">
              <option value="">— Select a template —</option>
              @for (tmpl of templates(); track tmpl.id) {
                <option [value]="tmpl.id">{{ tmpl.name }}</option>
              }
            </select>
          </div>
        }

        <!-- Subject -->
        <div class="field-group">
          <div class="field-header">
            <label>Subject *</label>
            <button class="btn btn-ghost btn-sm" (click)="aiSuggest()" [disabled]="suggesting()">
              <app-spinner *ngIf="suggesting()" [size]="12" [inline]="true" />
              <span class="material-icons" *ngIf="!suggesting()">auto_awesome</span>
              AI Suggest
            </button>
          </div>
          <input type="text" [(ngModel)]="subject" placeholder="Email subject line">
        </div>

        <!-- Body -->
        <div class="field-group">
          <label>Message *</label>
          <textarea [(ngModel)]="body" rows="10" placeholder="Write your message here..."></textarea>
        </div>

        <!-- Schedule -->
        <div class="schedule-row">
          <label class="schedule-toggle">
            <input type="checkbox" [(ngModel)]="scheduleEnabled">
            <span>Schedule for later</span>
          </label>
          @if (scheduleEnabled) {
            <input type="datetime-local" [(ngModel)]="scheduledAt" class="schedule-input">
          }
        </div>

        <!-- Actions -->
        <div class="composer-actions">
          <button class="btn btn-ghost" (click)="close.emit()">Cancel</button>
          <button class="btn btn-secondary" (click)="saveDraft()" [disabled]="sending()">
            <span class="material-icons">drafts</span>
            Save Draft
          </button>
          <button class="btn btn-primary" (click)="send()" [disabled]="sending() || !to || !subject || !body">
            <app-spinner *ngIf="sending()" [size]="14" [inline]="true" />
            <span class="material-icons" *ngIf="!sending()">{{ scheduleEnabled ? 'schedule_send' : 'send' }}</span>
            {{ scheduleEnabled ? 'Schedule Send' : 'Send Now' }}
          </button>
        </div>
      </div>
    </app-modal>
  `,
  styles: [`
    .composer { display: flex; flex-direction: column; gap: 16px; }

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

    .field-header {
      display: flex;
      align-items: center;
      justify-content: space-between;

      label { margin: 0; }
    }

    .schedule-row {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .schedule-toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--text-secondary);
      cursor: pointer;
      white-space: nowrap;

      input[type="checkbox"] { width: auto; margin: 0; }
    }

    .schedule-input { flex: 1; max-width: 240px; }

    .composer-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      padding-top: 16px;
      border-top: 1px solid var(--bg-border);
    }
  `],
})
export class EmailComposerModalComponent implements OnInit {
  @Input() leadId?: string;
  @Input() leadEmail?: string;
  @Input() leadName?: string;
  @Output() close = new EventEmitter<void>();
  @Output() sent = new EventEmitter<void>();

  templates = signal<EmailTemplate[]>([]);
  sending = signal(false);
  suggesting = signal(false);

  to = '';
  subject = '';
  body = '';
  selectedTemplateId = '';
  scheduleEnabled = false;
  scheduledAt = '';

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void {
    if (this.leadEmail) this.to = this.leadEmail;

    this.api.get<EmailTemplate[]>('/templates').subscribe({
      next: (res) => {
        if (res.success) this.templates.set(res.data as EmailTemplate[] || []);
      },
    });
  }

  applyTemplate(id: string): void {
    const tmpl = this.templates().find(t => t.id === id);
    if (!tmpl) return;
    this.subject = tmpl.subject;
    this.body = tmpl.body.replace(/\{\{name\}\}/g, this.leadName || 'there');
    this.toastService.info('Template Applied', tmpl.name);
  }

  aiSuggest(): void {
    this.suggesting.set(true);
    this.api.get<{ subject: string; body: string }>(`/emails/ai-compose`, {
      leadId: this.leadId || '',
      name: this.leadName || '',
      context: this.subject,
    }).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const data = res.data as { subject: string; body: string };
          if (data.subject && !this.subject) this.subject = data.subject;
          if (data.body) this.body = data.body;
          this.toastService.success('AI Suggestion Applied');
        }
        this.suggesting.set(false);
      },
      error: () => this.suggesting.set(false),
    });
  }

  saveDraft(): void {
    this.doSend('draft');
  }

  send(): void {
    this.doSend(this.scheduleEnabled ? 'scheduled' : 'sent');
  }

  private doSend(status: string): void {
    if (!this.to || !this.subject || !this.body) return;
    this.sending.set(true);

    const payload = {
      to: this.to,
      subject: this.subject,
      body: this.body,
      lead_id: this.leadId,
      status,
      scheduled_at: this.scheduleEnabled ? this.scheduledAt : undefined,
    };

    this.api.post('/emails/send', payload).subscribe({
      next: (res) => {
        if (res.success) {
          if (status === 'draft') {
            this.toastService.info('Draft Saved');
          } else if (status === 'scheduled') {
            this.toastService.success('Email Scheduled', `Scheduled for ${this.scheduledAt}`);
          } else {
            this.toastService.success('Email Sent', `Delivered to ${this.to}`);
          }
          this.sent.emit();
          this.close.emit();
        }
        this.sending.set(false);
      },
      error: () => this.sending.set(false),
    });
  }
}
