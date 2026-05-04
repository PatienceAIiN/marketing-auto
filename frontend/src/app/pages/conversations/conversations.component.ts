import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { SpinnerComponent } from '../../components/common/spinner.component';

interface Conversation {
  id: string;
  lead_name: string;
  lead_email: string;
  lead_company?: string;
  channel: string;
  status: string;
  subject?: string;
  last_message?: string;
  last_message_at: string;
  ai_controlled: boolean;
}

interface Message {
  id: string;
  content: string;
  sender_type: string;
  sent_at: string;
  is_read: boolean;
}

@Component({
  selector: 'app-conversations',
  standalone: true,
  imports: [CommonModule, FormsModule, SpinnerComponent],
  template: `
    <div class="conversations-page fade-in">
      <div class="page-header">
        <h1>Conversations</h1>
        <p class="text-secondary text-sm">Manage all customer conversations</p>
      </div>

      <div class="conversations-layout">
        <!-- Conversation List -->
        <div class="conversation-list card">
          <div class="list-header">
            <input type="text" [(ngModel)]="search" placeholder="Search conversations..." class="search-input">
            <select [(ngModel)]="filterStatus" (ngModelChange)="loadConversations()">
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="human_takeover">Human Takeover</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          @if (loading()) {
            <app-spinner [size]="24" label="Loading..." />
          }

          <div class="conv-items">
            @for (conv of conversations(); track conv.id) {
              <div class="conv-item" [class.active]="selectedConv()?.id === conv.id"
                [class.takeover]="conv.status === 'human_takeover'"
                (click)="selectConversation(conv)">
                <div class="conv-avatar">{{ conv.lead_name?.[0] || '?' }}</div>
                <div class="conv-info">
                  <span class="conv-name">{{ conv.lead_name }}</span>
                  <span class="conv-preview">{{ conv.last_message | slice:0:50 }}</span>
                </div>
                <div class="conv-meta">
                  <span class="conv-time font-mono">{{ formatTime(conv.last_message_at) }}</span>
                  <div class="conv-status-dot" [class]="'status-' + conv.status"></div>
                  @if (!conv.ai_controlled) {
                    <span class="human-tag">Human</span>
                  }
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Thread View -->
        <div class="thread-view">
          @if (!selectedConv()) {
            <div class="no-selection">
              <span class="material-icons">chat</span>
              <p>Select a conversation to view</p>
            </div>
          }

          @if (selectedConv()) {
            <div class="thread-header card">
              <div class="thread-contact">
                <div class="contact-avatar">{{ selectedConv()!.lead_name?.[0] }}</div>
                <div>
                  <span class="contact-name">{{ selectedConv()!.lead_name }}</span>
                  <span class="contact-email text-secondary text-sm">{{ selectedConv()!.lead_email }}</span>
                </div>
              </div>
              <div class="thread-actions">
                @if (selectedConv()!.ai_controlled) {
                  <button class="btn btn-secondary btn-sm" (click)="takeOver()">
                    <span class="material-icons">person</span> Take Over
                  </button>
                } @else {
                  <button class="btn btn-secondary btn-sm" (click)="resumeAI()">
                    <span class="material-icons">smart_toy</span> Resume AI
                  </button>
                }
                <button class="btn btn-ghost btn-sm" (click)="getAISuggestion()">
                  <span class="material-icons">auto_awesome</span> AI Suggest
                </button>
              </div>
            </div>

            <div class="messages-container">
              @for (msg of messages(); track msg.id) {
                <div class="message" [class]="'msg-' + msg.sender_type">
                  <div class="msg-bubble">
                    <p>{{ msg.content }}</p>
                    <span class="msg-time font-mono">{{ formatTime(msg.sent_at) }}</span>
                  </div>
                  <span class="msg-sender">{{ msg.sender_type === 'ai' ? '🤖 AI' : msg.sender_type === 'lead' ? '👤 Lead' : '👨 Agent' }}</span>
                </div>
              }
            </div>

            @if (aiSuggestion()) {
              <div class="ai-suggestion card">
                <div class="suggestion-header">
                  <span class="material-icons" style="color: var(--accent-violet)">auto_awesome</span>
                  <span>AI Suggested Reply</span>
                </div>
                <p>{{ aiSuggestion()!.body }}</p>
                <div class="suggestion-actions">
                  <button class="btn btn-ghost btn-sm" (click)="aiSuggestion.set(null)">Dismiss</button>
                  <button class="btn btn-primary btn-sm" (click)="useAISuggestion()">Use This Reply</button>
                </div>
              </div>
            }

            <div class="reply-box card">
              <textarea [(ngModel)]="replyText" placeholder="Type your reply..." rows="3"></textarea>
              <div class="reply-actions">
                <button class="btn btn-primary" (click)="sendReply()" [disabled]="!replyText.trim()">
                  <span class="material-icons">send</span> Send
                </button>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .conversations-page { max-width: 1400px; }

    .page-header { margin-bottom: 20px; h1 { font-size: 1.75rem; } }

    .conversations-layout {
      display: grid;
      grid-template-columns: 340px 1fr;
      gap: 20px;
      height: calc(100vh - 200px);
    }

    .conversation-list {
      padding: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .list-header {
      padding: 12px;
      border-bottom: 1px solid var(--bg-border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .search-input {
      padding: 8px 12px;
    }

    .conv-items {
      overflow-y: auto;
      flex: 1;
    }

    .conv-item {
      display: flex;
      gap: 10px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--bg-border);
      cursor: pointer;
      transition: background var(--transition-fast);

      &:hover { background: var(--bg-elevated); }
      &.active { background: var(--accent-cyan-dim); }
      &.takeover { border-left: 3px solid var(--accent-amber); }
    }

    .conv-avatar {
      width: 36px; height: 36px;
      border-radius: 50%;
      background: var(--accent-violet-dim);
      border: 1px solid var(--accent-violet);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: 700;
      color: var(--accent-violet);
      flex-shrink: 0;
    }

    .conv-info { flex: 1; overflow: hidden; }
    .conv-name { display: block; font-size: 13px; font-weight: 600; color: var(--text-primary); }
    .conv-preview { font-size: 11px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .conv-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .conv-time { font-size: 10px; color: var(--text-muted); }

    .conv-status-dot {
      width: 6px; height: 6px;
      border-radius: 50%;
      &.status-active { background: var(--accent-emerald); }
      &.status-human_takeover { background: var(--accent-amber); }
      &.status-resolved { background: var(--text-muted); }
    }

    .human-tag {
      font-size: 9px;
      background: var(--accent-amber-dim);
      color: var(--accent-amber);
      padding: 1px 4px;
      border-radius: 3px;
    }

    .thread-view {
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow: hidden;
    }

    .no-selection {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted);
      gap: 8px;

      .material-icons { font-size: 48px; opacity: 0.3; }
      p { font-size: 14px; }
    }

    .thread-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
    }

    .thread-contact { display: flex; align-items: center; gap: 12px; }
    .contact-avatar {
      width: 36px; height: 36px; border-radius: 50%;
      background: var(--accent-cyan-dim);
      display: flex; align-items: center; justify-content: center;
      font-weight: 700; color: var(--accent-cyan);
    }
    .contact-name { display: block; font-size: 14px; font-weight: 600; }
    .thread-actions { display: flex; gap: 8px; }

    .messages-container {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 8px 0;
    }

    .message {
      display: flex;
      flex-direction: column;
      gap: 4px;

      &.msg-ai { align-items: flex-start; }
      &.msg-lead { align-items: flex-end; }
      &.msg-human { align-items: flex-start; }
    }

    .msg-bubble {
      max-width: 70%;
      padding: 10px 14px;
      border-radius: var(--radius-lg);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);

      .msg-ai & { border-color: var(--accent-cyan-glow); background: var(--accent-cyan-dim); }
      .msg-lead & { border-color: var(--bg-border); }

      p { font-size: 13px; color: var(--text-primary); margin: 0; }
    }

    .msg-time { font-size: 10px; color: var(--text-muted); display: block; margin-top: 4px; }
    .msg-sender { font-size: 10px; color: var(--text-muted); }

    .ai-suggestion {
      border-color: rgba(139,92,246,0.3);
      background: var(--accent-violet-dim);
    }

    .suggestion-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
      color: var(--accent-violet);
      margin-bottom: 8px;
    }

    .suggestion-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-top: 12px;
    }

    .reply-box {
      textarea { width: 100%; margin-bottom: 8px; }
    }

    .reply-actions { display: flex; justify-content: flex-end; }
  `],
})
export class ConversationsComponent implements OnInit {
  conversations = signal<Conversation[]>([]);
  messages = signal<Message[]>([]);
  selectedConv = signal<Conversation | null>(null);
  aiSuggestion = signal<{ body: string; subject: string } | null>(null);
  loading = signal(true);
  filterStatus = '';
  search = '';
  replyText = '';

  constructor(private api: ApiService, private toastService: ToastService) {}

  ngOnInit(): void { this.loadConversations(); }

  loadConversations(): void {
    this.loading.set(true);
    const params: Record<string, string> = {};
    if (this.filterStatus) params['status'] = this.filterStatus;

    this.api.get<Conversation[]>('/conversations', params).subscribe({
      next: (res) => {
        if (res.success) this.conversations.set(res.data || []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  selectConversation(conv: Conversation): void {
    this.selectedConv.set(conv);
    this.loadThread(conv.id);
    this.aiSuggestion.set(null);
  }

  loadThread(id: string): void {
    this.api.get<{ messages: Message[] }>(`/conversations/${id}/thread`).subscribe({
      next: (res) => {
        if (res.success) this.messages.set((res.data as { messages: Message[] }).messages || []);
      },
    });
  }

  sendReply(): void {
    const conv = this.selectedConv();
    if (!conv || !this.replyText.trim()) return;

    this.api.post(`/conversations/${conv.id}/reply`, { content: this.replyText }).subscribe({
      next: () => {
        this.replyText = '';
        this.loadThread(conv.id);
        this.toastService.success('Reply Sent');
      },
    });
  }

  takeOver(): void {
    const conv = this.selectedConv();
    if (!conv) return;
    this.api.post(`/conversations/${conv.id}/takeover`).subscribe({
      next: (res) => {
        this.selectedConv.set(res.data as Conversation);
        this.toastService.info('Took over conversation');
      },
    });
  }

  resumeAI(): void {
    const conv = this.selectedConv();
    if (!conv) return;
    this.api.post(`/conversations/${conv.id}/resume-ai`).subscribe({
      next: (res) => {
        this.selectedConv.set(res.data as Conversation);
        this.toastService.success('AI resumed control');
      },
    });
  }

  getAISuggestion(): void {
    const conv = this.selectedConv();
    if (!conv) return;
    this.api.get<{ body: string; subject: string }>(`/conversations/${conv.id}/ai-suggest`).subscribe({
      next: (res) => {
        if (res.success) this.aiSuggestion.set(res.data);
      },
    });
  }

  useAISuggestion(): void {
    const suggestion = this.aiSuggestion();
    if (suggestion) {
      this.replyText = suggestion.body;
      this.aiSuggestion.set(null);
    }
  }

  formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h`;
    return date.toLocaleDateString();
  }
}
