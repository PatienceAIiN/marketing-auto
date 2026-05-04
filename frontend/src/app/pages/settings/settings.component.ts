import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import { SocketService } from '../../services/socket.service';
import { SpinnerComponent } from '../../components/common/spinner.component';

interface SettingItem {
  value: string;
  label: string;
  description: string;
  inputType: string;
  isSensitive: boolean;
}

interface WebsiteStatus {
  connected: boolean;
  url: string | null;
  lastScan: {
    scannedAt: string;
    pagesScanned: number;
    summary: string;
    techStack: string[];
  } | null;
}

interface ScanProgress {
  scanId: string;
  status: 'started' | 'scanning' | 'complete' | 'error';
  message: string;
  progress: number;
  result?: ScanResult;
}

interface ScanResult {
  url: string;
  hostname: string;
  scannedAt: string;
  pagesFound: number;
  pagesScanned: number;
  errors: number;
  techStack: string[];
  site: {
    title: string | null;
    description: string | null;
    hasContactForm: boolean;
    hasPhone: boolean;
    hasPricing: boolean;
    hasBlog: boolean;
    hasAbout: boolean;
  };
  pages: { url: string; title: string | null; statusCode: number; wordCount: number }[];
  summary: string;
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, SpinnerComponent],
  template: `
    <div class="settings-page fade-in">
      <div class="page-header">
        <div>
          <h1>Settings</h1>
          <p class="text-secondary text-sm">Configure NEXUS for your business</p>
        </div>
        @if (activeCategory() !== 'website') {
          <button class="btn btn-primary" (click)="saveAll()" [disabled]="saving()">
            <app-spinner *ngIf="saving()" [size]="14" [inline]="true" />
            <span class="material-icons" *ngIf="!saving()">save</span>
            {{ saving() ? 'Saving...' : 'Save Settings' }}
          </button>
        }
      </div>

      <!-- Category Tabs -->
      <div class="category-tabs">
        @for (cat of categories; track cat.id) {
          <button class="cat-tab" [class.active]="activeCategory() === cat.id"
            (click)="activeCategory.set(cat.id)">
            <span class="material-icons">{{ cat.icon }}</span>
            {{ cat.label }}
            @if (cat.id === 'website' && websiteStatus()?.connected) {
              <span class="tab-dot connected"></span>
            }
          </button>
        }
      </div>

      <!-- Spinner -->
      @if (loading()) {
        <div style="padding: 40px; text-align: center;">
          <app-spinner [size]="32" label="Loading settings..." />
        </div>
      }

      <!-- ── WEBSITE INTEGRATION TAB ────────────────────────────────── -->
      @if (!loading() && activeCategory() === 'website') {
        <div class="card website-panel fade-in">

          <!-- Status banner if already connected -->
          @if (websiteStatus()?.connected) {
            <div class="connected-banner">
              <span class="material-icons">check_circle</span>
              <div class="connected-info">
                <strong>Connected to {{ websiteStatus()!.url }}</strong>
                @if (websiteStatus()?.lastScan) {
                  <span class="text-secondary text-sm">
                    Last scan: {{ websiteStatus()!.lastScan!.pagesScanned }} pages ·
                    {{ formatDate(websiteStatus()!.lastScan!.scannedAt) }}
                  </span>
                }
              </div>
              <button class="btn btn-danger-ghost" (click)="disconnectWebsite()" [disabled]="scanning()">
                <span class="material-icons">link_off</span>
                Disconnect
              </button>
            </div>
          }

          <!-- URL Input -->
          <div class="website-input-section">
            <h3>
              <span class="material-icons">language</span>
              Website Integration
            </h3>
            <p class="text-secondary" style="font-size:13px; margin-bottom: 20px;">
              Connect your website so NEXUS can scan its content, detect your tech stack,
              find contact forms, and use this context to generate smarter AI campaigns.
            </p>

            <div class="url-input-row">
              <div class="url-field">
                <label>WEBSITE URL</label>
                <div class="url-input-wrap">
                  <span class="material-icons url-icon">public</span>
                  <input
                    type="url"
                    [(ngModel)]="websiteUrl"
                    placeholder="https://yourcompany.com"
                    [disabled]="scanning()"
                    (keydown.enter)="startScan()"
                  >
                </div>
              </div>
              <button
                class="btn btn-primary btn-scan"
                (click)="startScan()"
                [disabled]="scanning() || !websiteUrl.trim()"
              >
                @if (scanning()) {
                  <app-spinner [size]="16" [inline]="true" />
                  Scanning...
                } @else {
                  <span class="material-icons">radar</span>
                  Scan Website
                }
              </button>
            </div>
          </div>

          <!-- Scan Progress -->
          @if (scanning() || scanProgress()) {
            <div class="scan-progress-section" [class.complete]="scanProgress()?.status === 'complete'" [class.error]="scanProgress()?.status === 'error'">
              <div class="progress-header">
                <span class="material-icons">
                  {{ scanProgress()?.status === 'complete' ? 'check_circle' : scanProgress()?.status === 'error' ? 'error' : 'wifi_find' }}
                </span>
                <span class="progress-message">{{ scanProgress()?.message || 'Initializing scan...' }}</span>
                <span class="progress-pct font-mono">{{ scanProgress()?.progress || 0 }}%</span>
              </div>
              <div class="progress-bar-outer">
                <div class="progress-bar-inner"
                  [style.width.%]="scanProgress()?.progress || 0"
                  [class.complete]="scanProgress()?.status === 'complete'"
                  [class.error-bar]="scanProgress()?.status === 'error'">
                </div>
              </div>
            </div>
          }

          <!-- Scan Result -->
          @if (scanResult()) {
            <div class="scan-result fade-in">
              <!-- Success header -->
              <div class="result-success-header">
                <span class="material-icons">check_circle</span>
                <div>
                  <h4>Scan Complete — {{ scanResult()!.site.title || scanResult()!.hostname }}</h4>
                  <p class="text-secondary text-sm">{{ scanResult()!.summary }}</p>
                </div>
              </div>

              <!-- Stats row -->
              <div class="result-stats">
                <div class="result-stat">
                  <span class="stat-num">{{ scanResult()!.pagesFound }}</span>
                  <span class="stat-label">Pages Found</span>
                </div>
                <div class="result-stat">
                  <span class="stat-num">{{ scanResult()!.pagesScanned }}</span>
                  <span class="stat-label">Pages Scanned</span>
                </div>
                <div class="result-stat">
                  <span class="stat-num">{{ scanResult()!.errors }}</span>
                  <span class="stat-label">Errors</span>
                </div>
                <div class="result-stat">
                  <span class="stat-num">{{ formatDate(scanResult()!.scannedAt) }}</span>
                  <span class="stat-label">Scanned At</span>
                </div>
              </div>

              <!-- Site info -->
              @if (scanResult()!.site.description) {
                <div class="result-description">
                  <span class="result-label">SITE DESCRIPTION</span>
                  <p>{{ scanResult()!.site.description }}</p>
                </div>
              }

              <!-- Tech stack -->
              @if (scanResult()!.techStack.length > 0) {
                <div class="result-tech">
                  <span class="result-label">TECH STACK DETECTED</span>
                  <div class="tech-chips">
                    @for (tech of scanResult()!.techStack; track tech) {
                      <span class="tech-chip">{{ tech }}</span>
                    }
                  </div>
                </div>
              }

              <!-- Features detected -->
              <div class="result-features">
                <span class="result-label">FEATURES DETECTED</span>
                <div class="feature-chips">
                  <span class="feature-chip" [class.found]="scanResult()!.site.hasContactForm">
                    <span class="material-icons">{{ scanResult()!.site.hasContactForm ? 'check' : 'close' }}</span>
                    Contact Form
                  </span>
                  <span class="feature-chip" [class.found]="scanResult()!.site.hasPricing">
                    <span class="material-icons">{{ scanResult()!.site.hasPricing ? 'check' : 'close' }}</span>
                    Pricing Page
                  </span>
                  <span class="feature-chip" [class.found]="scanResult()!.site.hasBlog">
                    <span class="material-icons">{{ scanResult()!.site.hasBlog ? 'check' : 'close' }}</span>
                    Blog / Content
                  </span>
                  <span class="feature-chip" [class.found]="scanResult()!.site.hasAbout">
                    <span class="material-icons">{{ scanResult()!.site.hasAbout ? 'check' : 'close' }}</span>
                    About Page
                  </span>
                  <span class="feature-chip" [class.found]="scanResult()!.site.hasPhone">
                    <span class="material-icons">{{ scanResult()!.site.hasPhone ? 'check' : 'close' }}</span>
                    Phone Number
                  </span>
                </div>
              </div>

              <!-- Pages list -->
              @if (showPageList()) {
                <div class="pages-list">
                  <span class="result-label">PAGES DISCOVERED</span>
                  <div class="page-rows">
                    @for (page of scanResult()!.pages.slice(0, 30); track page.url) {
                      <div class="page-row">
                        <span class="status-dot" [class.ok]="page.statusCode < 400" [class.err]="page.statusCode >= 400"></span>
                        <span class="page-url font-mono">{{ page.url }}</span>
                        <span class="page-title text-secondary">{{ page.title || '—' }}</span>
                        <span class="page-status font-mono" [class.err-text]="page.statusCode >= 400">{{ page.statusCode }}</span>
                      </div>
                    }
                  </div>
                  @if (scanResult()!.pages.length > 30) {
                    <p class="text-muted text-sm" style="margin-top: 8px;">
                      + {{ scanResult()!.pages.length - 30 }} more pages
                    </p>
                  }
                </div>
              }

              <div class="result-actions">
                <button class="btn btn-secondary btn-sm" (click)="showPageList.set(!showPageList())">
                  <span class="material-icons">{{ showPageList() ? 'expand_less' : 'list' }}</span>
                  {{ showPageList() ? 'Hide Pages' : 'Show ' + scanResult()!.pages.length + ' Pages' }}
                </button>
                <button class="btn btn-primary btn-sm" (click)="startScan()">
                  <span class="material-icons">refresh</span>
                  Re-scan
                </button>
              </div>
            </div>
          }

          <!-- Empty state (never scanned) -->
          @if (!scanning() && !scanResult() && !websiteStatus()?.connected) {
            <div class="empty-scan">
              <span class="material-icons empty-icon">travel_explore</span>
              <p>Enter your website URL above and click <strong>Scan Website</strong>.</p>
              <p class="text-secondary text-sm">
                NEXUS will crawl up to {{ maxPages }} pages, detect your tech stack,
                find contact forms, and use this context to personalise AI-generated campaigns.
              </p>
            </div>
          }

        </div>
      }

      <!-- ── ALL OTHER SETTINGS TABS ────────────────────────────────── -->
      @if (!loading() && activeCategory() !== 'website' && settings()[activeCategory()]) {
        <div class="settings-panel card fade-in">
          <div class="settings-grid">
            @for (entry of getSettingEntries(activeCategory()); track entry.key) {
              <div class="setting-item" [class.full-width]="entry.value.inputType === 'textarea'">
                <div class="setting-label-row">
                  <label [for]="entry.key">{{ entry.value.label }}</label>
                  @if (entry.value.isSensitive) {
                    <span class="sensitive-badge">
                      <span class="material-icons">lock</span>
                      Sensitive
                    </span>
                  }
                </div>
                @if (entry.value.description) {
                  <p class="setting-description">{{ entry.value.description }}</p>
                }

                @if (entry.value.inputType === 'password') {
                  <input type="password" [id]="entry.key"
                    [(ngModel)]="formValues[activeCategory() + '.' + entry.key]"
                    [placeholder]="entry.value.isSensitive && entry.value.value === '••••••••' ? 'Leave blank to keep current' : ''">
                } @else if (entry.value.inputType === 'textarea') {
                  <textarea [id]="entry.key"
                    [(ngModel)]="formValues[activeCategory() + '.' + entry.key]" rows="3"></textarea>
                } @else if (entry.value.inputType === 'boolean') {
                  <div class="toggle-wrapper">
                    <label class="toggle">
                      <input type="checkbox" [id]="entry.key"
                        [checked]="formValues[activeCategory() + '.' + entry.key] === 'true'"
                        (change)="formValues[activeCategory() + '.' + entry.key] = $any($event.target).checked ? 'true' : 'false'">
                      <span class="toggle-slider"></span>
                    </label>
                    <span class="toggle-label">
                      {{ formValues[activeCategory() + '.' + entry.key] === 'true' ? 'Enabled' : 'Disabled' }}
                    </span>
                  </div>
                } @else if (entry.value.inputType === 'select') {
                  <select [id]="entry.key" [(ngModel)]="formValues[activeCategory() + '.' + entry.key]">
                    @if (entry.key === 'model') {
                      <option value="anthropic/claude-3-haiku">Claude 3 Haiku (Fast)</option>
                      <option value="anthropic/claude-3.5-sonnet">Claude 3.5 Sonnet (Best)</option>
                      <option value="anthropic/claude-3-opus">Claude 3 Opus (Premium)</option>
                      <option value="openai/gpt-4o-mini">GPT-4o Mini</option>
                      <option value="openai/gpt-4o">GPT-4o</option>
                      <option value="google/gemini-flash-1.5">Gemini Flash 1.5</option>
                      <option value="mistralai/mistral-7b-instruct">Mistral 7B (Budget)</option>
                    }
                    @if (entry.key === 'mode') {
                      <option value="supervised">Supervised (Approval Required)</option>
                      <option value="autonomous">Autonomous (Auto-Execute)</option>
                    }
                  </select>
                } @else {
                  <input [type]="entry.value.inputType || 'text'" [id]="entry.key"
                    [(ngModel)]="formValues[activeCategory() + '.' + entry.key]">
                }
              </div>
            }
          </div>

          <!-- Test buttons -->
          @if (activeCategory() === 'ai') {
            <div class="test-row">
              <button class="btn btn-secondary" (click)="testAI()" [disabled]="testing()">
                <app-spinner *ngIf="testing()" [size]="14" [inline]="true" />
                <span class="material-icons" *ngIf="!testing()">bolt</span>
                Test AI Connection
              </button>
              @if (testResult()) {
                <div class="test-result" [class.success]="testResult()!.ok" [class.failure]="!testResult()!.ok">
                  <span class="material-icons">{{ testResult()!.ok ? 'check_circle' : 'cancel' }}</span>
                  {{ testResult()!.message }}
                </div>
              }
            </div>
          }

          @if (activeCategory() === 'email') {
            <div class="test-row">
              <input type="email" [(ngModel)]="testEmail" placeholder="Send test to email...">
              <button class="btn btn-secondary" (click)="testEmailConfig()" [disabled]="testing() || !testEmail">
                <app-spinner *ngIf="testing()" [size]="14" [inline]="true" />
                <span class="material-icons" *ngIf="!testing()">send</span>
                Send Test Email
              </button>
              @if (testResult()) {
                <div class="test-result" [class.success]="testResult()!.ok" [class.failure]="!testResult()!.ok">
                  <span class="material-icons">{{ testResult()!.ok ? 'check_circle' : 'cancel' }}</span>
                  {{ testResult()!.message }}
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .settings-page { max-width: 960px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 24px;
      h1 { font-size: 1.75rem; }
    }

    .category-tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 20px;
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .cat-tab {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      white-space: nowrap;
      transition: all var(--transition-fast);
      position: relative;
      .material-icons { font-size: 16px; }
      &:hover { color: var(--text-primary); }
      &.active {
        background: var(--accent-cyan-dim);
        color: var(--accent-cyan);
        border-color: var(--accent-cyan-glow);
      }
    }

    .tab-dot {
      width: 6px; height: 6px;
      border-radius: 50%;
      background: var(--text-muted);
      &.connected { background: var(--accent-emerald); }
    }

    /* ── Website Panel ──────────────────────────────────── */
    .website-panel { padding: 28px; display: flex; flex-direction: column; gap: 24px; }

    .connected-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      background: var(--accent-emerald-dim);
      border: 1px solid var(--accent-emerald);
      border-radius: var(--radius-md);

      > .material-icons { color: var(--accent-emerald); font-size: 20px; flex-shrink: 0; }

      .connected-info {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
        strong { color: var(--accent-emerald); font-size: 14px; }
      }
    }

    .website-input-section {
      h3 {
        display: flex; align-items: center; gap: 8px;
        font-size: 16px; margin-bottom: 8px;
        .material-icons { color: var(--accent-cyan); font-size: 20px; }
      }
    }

    .url-input-row {
      display: flex;
      gap: 12px;
      align-items: flex-end;
    }

    .url-field {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 6px;

      label {
        font-size: 11px;
        font-weight: 700;
        color: var(--text-secondary);
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
    }

    .url-input-wrap {
      position: relative;
      .url-icon {
        position: absolute;
        left: 12px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--text-muted);
        font-size: 18px;
        pointer-events: none;
      }
      input { padding-left: 40px; width: 100%; }
    }

    .btn-scan {
      flex-shrink: 0;
      height: 40px;
      padding: 0 20px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* ── Scan Progress ──────────────────────────────────── */
    .scan-progress-section {
      padding: 16px;
      border-radius: var(--radius-md);
      border: 1px solid var(--bg-border);
      background: var(--bg-elevated);

      &.complete {
        border-color: var(--accent-emerald);
        background: var(--accent-emerald-dim);
      }
      &.error {
        border-color: var(--accent-crimson);
        background: var(--accent-crimson-dim);
      }
    }

    .progress-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;

      .material-icons { font-size: 18px; color: var(--accent-cyan); }
      .progress-message { flex: 1; font-size: 13px; }
      .progress-pct { font-size: 12px; color: var(--text-secondary); }
    }

    .progress-bar-outer {
      height: 4px;
      background: var(--bg-border);
      border-radius: 2px;
      overflow: hidden;
    }

    .progress-bar-inner {
      height: 100%;
      background: var(--accent-cyan);
      border-radius: 2px;
      transition: width 0.4s ease;
      &.complete { background: var(--accent-emerald); }
      &.error-bar { background: var(--accent-crimson); }
    }

    /* ── Scan Result ──────────────────────────────────── */
    .scan-result {
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding-top: 8px;
      border-top: 1px solid var(--bg-border);
    }

    .result-success-header {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      .material-icons { color: var(--accent-emerald); font-size: 24px; margin-top: 2px; flex-shrink: 0; }
      h4 { font-size: 15px; margin-bottom: 4px; }
    }

    .result-stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }

    .result-stat {
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      padding: 12px;
      text-align: center;

      .stat-num {
        display: block;
        font-size: 20px;
        font-weight: 700;
        color: var(--accent-cyan);
        font-family: var(--font-mono);
        margin-bottom: 2px;
      }

      .stat-label {
        font-size: 10px;
        color: var(--text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    }

    .result-label {
      display: block;
      font-size: 10px;
      font-weight: 700;
      color: var(--text-muted);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 8px;
    }

    .result-description p {
      font-size: 13px;
      color: var(--text-secondary);
      line-height: 1.6;
    }

    .tech-chips, .feature-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .tech-chip {
      padding: 4px 10px;
      background: var(--accent-violet-dim);
      border: 1px solid var(--accent-violet);
      color: var(--accent-violet);
      border-radius: var(--radius-full);
      font-size: 11px;
      font-family: var(--font-mono);
    }

    .feature-chip {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      color: var(--text-muted);
      border-radius: var(--radius-full);
      font-size: 11px;

      .material-icons { font-size: 12px; }

      &.found {
        background: var(--accent-emerald-dim);
        border-color: var(--accent-emerald);
        color: var(--accent-emerald);
      }
    }

    .pages-list { display: flex; flex-direction: column; gap: 4px; }

    .page-rows {
      display: flex;
      flex-direction: column;
      gap: 2px;
      max-height: 300px;
      overflow-y: auto;
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      padding: 8px;
    }

    .page-row {
      display: grid;
      grid-template-columns: 10px 1fr auto 48px;
      gap: 8px;
      align-items: center;
      padding: 5px 6px;
      border-radius: var(--radius-sm);
      font-size: 11px;
      &:hover { background: var(--bg-elevated); }

      .status-dot {
        width: 6px; height: 6px; border-radius: 50%;
        background: var(--text-muted);
        &.ok { background: var(--accent-emerald); }
        &.err { background: var(--accent-crimson); }
      }

      .page-url {
        color: var(--text-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .page-title {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 200px;
      }
      .page-status {
        text-align: right;
        color: var(--accent-emerald);
        &.err-text { color: var(--accent-crimson); }
      }
    }

    .result-actions {
      display: flex;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid var(--bg-border);
    }

    .empty-scan {
      text-align: center;
      padding: 40px 20px;

      .empty-icon {
        font-size: 56px;
        color: var(--text-muted);
        display: block;
        margin-bottom: 16px;
      }

      p { margin-bottom: 8px; }
    }

    /* ── Regular Settings ───────────────────────────────── */
    .settings-panel { padding: 24px; }

    .settings-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
      .full-width { grid-column: 1 / -1; }
    }

    .setting-item { display: flex; flex-direction: column; gap: 6px; }

    .setting-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      label {
        font-size: 11px;
        font-weight: 700;
        color: var(--text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
    }

    .sensitive-badge {
      display: flex; align-items: center; gap: 2px;
      font-size: 9px;
      color: var(--accent-amber);
      background: var(--accent-amber-dim);
      padding: 2px 6px;
      border-radius: var(--radius-full);
      .material-icons { font-size: 10px; }
    }

    .setting-description { font-size: 11px; color: var(--text-muted); margin: 0; }

    .toggle-wrapper { display: flex; align-items: center; gap: 10px; padding: 8px 0; }

    .toggle {
      position: relative;
      display: inline-block;
      width: 44px; height: 22px;
      input { opacity: 0; width: 0; height: 0; }
      &-slider {
        position: absolute; cursor: pointer; inset: 0;
        background: var(--bg-border); border-radius: 22px; transition: .3s;
        &:before {
          content: ''; position: absolute;
          height: 16px; width: 16px; left: 3px; bottom: 3px;
          background: var(--text-secondary); border-radius: 50%; transition: .3s;
        }
      }
      input:checked + .toggle-slider {
        background: var(--accent-cyan);
        &:before { background: var(--bg-void); transform: translateX(22px); }
      }
    }

    .toggle-label { font-size: 13px; color: var(--text-secondary); }

    .test-row {
      display: flex; align-items: center; gap: 12px;
      margin-top: 20px; padding-top: 20px;
      border-top: 1px solid var(--bg-border);
      input { max-width: 280px; }
    }

    .test-result {
      display: flex; align-items: center; gap: 6px;
      font-size: 12px; padding: 6px 12px;
      border-radius: var(--radius-md);
      .material-icons { font-size: 14px; }
      &.success { background: var(--accent-emerald-dim); color: var(--accent-emerald); border: 1px solid var(--accent-emerald); }
      &.failure { background: var(--accent-crimson-dim); color: var(--accent-crimson); border: 1px solid var(--accent-crimson); }
    }

    .btn-danger-ghost {
      display: flex; align-items: center; gap: 6px;
      padding: 6px 14px;
      background: transparent;
      border: 1px solid var(--accent-crimson);
      color: var(--accent-crimson);
      border-radius: var(--radius-md);
      font-size: 13px;
      cursor: pointer;
      transition: all var(--transition-fast);
      &:hover { background: var(--accent-crimson-dim); }
      .material-icons { font-size: 16px; }
    }

    .btn-sm { font-size: 12px; padding: 6px 12px; }
  `],
})
export class SettingsComponent implements OnInit, OnDestroy {
  readonly maxPages = 50;

  settings = signal<Record<string, Record<string, SettingItem>>>({});
  loading = signal(true);
  saving = signal(false);
  testing = signal(false);
  activeCategory = signal('ai');
  formValues: Record<string, string> = {};
  testEmail = '';
  testResult = signal<{ ok: boolean; message: string } | null>(null);

  // Website integration
  websiteUrl = '';
  scanning = signal(false);
  scanProgress = signal<ScanProgress | null>(null);
  scanResult = signal<ScanResult | null>(null);
  websiteStatus = signal<WebsiteStatus | null>(null);
  showPageList = signal(false);

  private subs: Subscription[] = [];

  categories = [
    { id: 'ai',            label: 'AI',            icon: 'smart_toy' },
    { id: 'email',         label: 'Email',         icon: 'email' },
    { id: 'agent',         label: 'Agent',         icon: 'settings_suggest' },
    { id: 'business',      label: 'Business',      icon: 'business' },
    { id: 'notifications', label: 'Notifications', icon: 'notifications' },
    { id: 'website',       label: 'Website',       icon: 'language' },
  ];

  constructor(
    private api: ApiService,
    private toastService: ToastService,
    private socketService: SocketService,
  ) {}

  ngOnInit(): void {
    this.loadSettings();
    this.loadWebsiteStatus();
    this.subscribeSocketEvents();
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }

  private loadSettings(): void {
    this.api.get<Record<string, Record<string, SettingItem>>>('/settings').subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.settings.set(res.data);
          Object.entries(res.data).forEach(([category, items]) => {
            Object.entries(items).forEach(([key, setting]) => {
              // skip the raw scan result JSON blob
              if (key === 'website_scan_result') return;
              this.formValues[`${category}.${key}`] = setting.value || '';
            });
          });
          // pre-fill website url input
          this.websiteUrl = this.formValues['business.website'] || '';
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadWebsiteStatus(): void {
    this.api.get<WebsiteStatus>('/website/status').subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.websiteStatus.set(res.data);
          if (res.data.url) this.websiteUrl = res.data.url;
        }
      },
      error: () => { /* non-fatal */ },
    });
  }

  private subscribeSocketEvents(): void {
    this.subs.push(
      this.socketService.websiteScanProgress$.subscribe((data: unknown) => {
        const p = data as ScanProgress;
        this.scanProgress.set(p);
        if (p.status !== 'complete' && p.status !== 'error') {
          this.scanning.set(true);
        }
      }),

      this.socketService.websiteScanComplete$.subscribe((data: unknown) => {
        const p = data as ScanProgress;
        this.scanning.set(false);
        this.scanProgress.set(p);
        if (p.result) {
          this.scanResult.set(p.result);
          this.websiteStatus.set({
            connected: true,
            url: p.result.url,
            lastScan: {
              scannedAt: p.result.scannedAt,
              pagesScanned: p.result.pagesScanned,
              summary: p.result.summary,
              techStack: p.result.techStack,
            },
          });
          this.toastService.success(
            '✓ Website Connected',
            `${p.result.pagesFound} pages scanned on ${p.result.hostname}`
          );
        }
      }),
    );
  }

  startScan(): void {
    const url = this.websiteUrl.trim();
    if (!url) return;

    this.scanning.set(true);
    this.scanProgress.set({ scanId: '', status: 'started', message: `Connecting to ${url}…`, progress: 0 });
    this.scanResult.set(null);
    this.showPageList.set(false);

    this.api.post('/website/scan', { url }).subscribe({
      next: () => { /* progress arrives via socket */ },
      error: (err) => {
        this.scanning.set(false);
        this.scanProgress.set({ scanId: '', status: 'error', message: err.error?.message || 'Scan failed', progress: 0 });
        this.toastService.error('Scan Failed', err.error?.message || 'Could not start scan');
      },
    });
  }

  disconnectWebsite(): void {
    this.api.delete('/website/disconnect').subscribe({
      next: () => {
        this.websiteStatus.set(null);
        this.scanResult.set(null);
        this.scanProgress.set(null);
        this.websiteUrl = '';
        this.toastService.info('Website Disconnected', '');
      },
      error: () => this.toastService.error('Failed to disconnect', ''),
    });
  }

  getSettingEntries(category: string): { key: string; value: SettingItem }[] {
    const catSettings = this.settings()[category] || {};
    return Object.entries(catSettings)
      .filter(([key]) => key !== 'website_scan_result')
      .map(([key, value]) => ({ key, value }));
  }

  saveAll(): void {
    this.saving.set(true);
    this.testResult.set(null);

    this.api.put('/settings', { settings: this.formValues }).subscribe({
      next: () => {
        this.toastService.success('Settings Saved', 'All settings have been updated');
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  testAI(): void {
    this.testing.set(true);
    this.testResult.set(null);
    const rawKey = this.formValues['ai.openrouter_api_key'];
    const apiKey = (rawKey && rawKey.includes('•')) ? '' : rawKey;
    const model = this.formValues['ai.model'];

    this.api.post('/settings/test/ai', { apiKey, model }).subscribe({
      next: (res: any) => {
        this.testResult.set({ ok: true, message: `✓ OpenRouter authenticated — ${model} responding` });
        this.testing.set(false);
      },
      error: (err) => {
        this.testResult.set({ ok: false, message: err.error?.message || 'Connection failed' });
        this.testing.set(false);
      },
    });
  }

  testEmailConfig(): void {
    this.testing.set(true);
    this.testResult.set(null);

    this.api.post('/settings/test/email', { testTo: this.testEmail }).subscribe({
      next: () => {
        this.testResult.set({ ok: true, message: `✓ Test email delivered to ${this.testEmail}` });
        this.testing.set(false);
      },
      error: (err) => {
        this.testResult.set({ ok: false, message: err.error?.message || 'SMTP connection failed' });
        this.testing.set(false);
      },
    });
  }

  formatDate(iso: string): string {
    if (!iso) return '—';
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return d.toLocaleDateString();
  }
}
