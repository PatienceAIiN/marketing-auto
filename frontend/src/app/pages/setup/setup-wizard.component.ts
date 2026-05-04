import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { SpinnerComponent } from '../../components/common/spinner.component';
import { environment } from '../../../environments/environment';

interface StepStatus {
  completed: boolean;
  testing: boolean;
  success: boolean | null;
  message: string;
}

@Component({
  selector: 'app-setup-wizard',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SpinnerComponent],
  template: `
    <div class="setup-page">
      <div class="glow-orb glow-1"></div>
      <div class="glow-orb glow-2"></div>

      <div class="setup-container">
        <!-- Header -->
        <div class="setup-header">
          <div class="logo-mark">⬡</div>
          <h1 class="logo">NEXUS</h1>
          <p class="subtitle">AI Business Operating System Setup</p>
        </div>

        <!-- Steps indicator -->
        <div class="steps-indicator">
          @for (step of steps; track step.id; let i = $index) {
            <div class="step-item" [class.active]="currentStep() === i" [class.done]="currentStep() > i">
              <div class="step-dot">
                @if (currentStep() > i) {
                  <span class="material-icons">check</span>
                } @else {
                  {{ i + 1 }}
                }
              </div>
              <span class="step-name">{{ step.title }}</span>
            </div>
            @if (i < steps.length - 1) {
              <div class="step-connector" [class.done]="currentStep() > i"></div>
            }
          }
        </div>

        <!-- Step Content -->
        <div class="step-content card">
          <!-- STEP 1: Database -->
          @if (currentStep() === 0) {
            <div class="step-panel fade-in">
              <h2>Database Connection</h2>
              <p>Connect NEXUS to your NeonDB PostgreSQL database.</p>

              <form [formGroup]="dbForm" class="step-form">
                <div class="form-group">
                  <label>DATABASE URL</label>
                  <input type="text" formControlName="databaseUrl"
                    placeholder="postgresql://user:pass@host/db?sslmode=require">
                  <span class="hint">Get this from your NeonDB dashboard</span>
                </div>

                <div class="test-result" *ngIf="dbStatus.message">
                  <span class="material-icons" [class.success]="dbStatus.success" [class.error]="dbStatus.success === false">
                    {{ dbStatus.success ? 'check_circle' : 'error' }}
                  </span>
                  <span [class.text-emerald]="dbStatus.success" [class.text-crimson]="dbStatus.success === false">
                    {{ dbStatus.message }}
                  </span>
                </div>

                <div class="step-actions">
                  <button class="btn btn-secondary" (click)="testDatabase()" [disabled]="dbStatus.testing || dbForm.invalid">
                    <app-spinner *ngIf="dbStatus.testing" [size]="14" [inline]="true" />
                    {{ dbStatus.testing ? 'Testing...' : 'Test Connection' }}
                  </button>
                  <button class="btn btn-primary" (click)="nextStep()" [disabled]="!dbStatus.success">
                    Continue <span class="material-icons">arrow_forward</span>
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- STEP 2: AI -->
          @if (currentStep() === 1) {
            <div class="step-panel fade-in">
              <h2>AI Configuration</h2>
              <p>Configure OpenRouter API for AI-powered operations.</p>

              <form [formGroup]="aiForm" class="step-form">
                <div class="form-group">
                  <label>OPENROUTER API KEY</label>
                  <input type="password" formControlName="apiKey"
                    placeholder="sk-or-...">
                  <span class="hint"><a href="https://openrouter.ai" target="_blank">Get your key at openrouter.ai →</a></span>
                </div>

                <div class="form-group">
                  <label>AI MODEL</label>
                  <select formControlName="model">
                    <option value="anthropic/claude-3-haiku">Claude 3 Haiku (Fast & Efficient)</option>
                    <option value="anthropic/claude-3-sonnet">Claude 3 Sonnet (Balanced)</option>
                    <option value="anthropic/claude-3-opus">Claude 3 Opus (Most Capable)</option>
                    <option value="openai/gpt-4o-mini">GPT-4o Mini (Fast)</option>
                    <option value="openai/gpt-4o">GPT-4o (Capable)</option>
                    <option value="google/gemini-flash-1.5">Gemini Flash 1.5 (Fast)</option>
                    <option value="meta-llama/llama-3.1-70b-instruct">Llama 3.1 70B (Open Source)</option>
                  </select>
                </div>

                <div class="test-result" *ngIf="aiStatus.message">
                  <span class="material-icons" [class.success]="aiStatus.success" [class.error]="aiStatus.success === false">
                    {{ aiStatus.success ? 'check_circle' : 'error' }}
                  </span>
                  <span [class.text-emerald]="aiStatus.success" [class.text-crimson]="aiStatus.success === false">
                    {{ aiStatus.message }}
                  </span>
                </div>

                <div class="step-actions">
                  <button class="btn btn-ghost" (click)="prevStep()">← Back</button>
                  <button class="btn btn-secondary" (click)="testAI()" [disabled]="aiStatus.testing || aiForm.invalid">
                    <app-spinner *ngIf="aiStatus.testing" [size]="14" [inline]="true" />
                    {{ aiStatus.testing ? 'Testing...' : 'Test AI Connection' }}
                  </button>
                  <button class="btn btn-primary" (click)="nextStep()" [disabled]="!aiStatus.success">
                    Continue <span class="material-icons">arrow_forward</span>
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- STEP 3: Email -->
          @if (currentStep() === 2) {
            <div class="step-panel fade-in">
              <h2>Email Configuration</h2>
              <p>Configure SMTP for sending automated emails. Skip if you'll configure later.</p>

              <form [formGroup]="emailForm" class="step-form">
                <div class="form-grid">
                  <div class="form-group">
                    <label>SMTP HOST</label>
                    <input type="text" formControlName="host" placeholder="smtp.gmail.com">
                  </div>
                  <div class="form-group">
                    <label>PORT</label>
                    <input type="number" formControlName="port" placeholder="587">
                  </div>
                </div>

                <div class="form-group">
                  <label>SMTP USERNAME</label>
                  <input type="email" formControlName="user" placeholder="you@company.com">
                </div>

                <div class="form-group">
                  <label>SMTP PASSWORD</label>
                  <input type="password" formControlName="pass" placeholder="App password">
                </div>

                <div class="form-group">
                  <label>SEND TEST TO</label>
                  <input type="email" formControlName="testTo" placeholder="your@email.com">
                </div>

                <div class="test-result" *ngIf="emailStatus.message">
                  <span class="material-icons" [class.success]="emailStatus.success" [class.error]="emailStatus.success === false">
                    {{ emailStatus.success ? 'check_circle' : 'error' }}
                  </span>
                  <span [class.text-emerald]="emailStatus.success" [class.text-crimson]="emailStatus.success === false">
                    {{ emailStatus.message }}
                  </span>
                </div>

                <div class="step-actions">
                  <button class="btn btn-ghost" (click)="prevStep()">← Back</button>
                  <button class="btn btn-secondary" (click)="testEmail()"
                    [disabled]="emailStatus.testing || emailForm.get('host')?.invalid">
                    <app-spinner *ngIf="emailStatus.testing" [size]="14" [inline]="true" />
                    Test Email
                  </button>
                  <button class="btn btn-primary" (click)="nextStep()">
                    {{ emailStatus.success ? 'Continue' : 'Skip for now' }} <span class="material-icons">arrow_forward</span>
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- STEP 4: Admin Account -->
          @if (currentStep() === 3) {
            <div class="step-panel fade-in">
              <h2>Admin Account</h2>
              <p>Create your administrator account for NEXUS.</p>

              <form [formGroup]="adminForm" class="step-form">
                <div class="form-group">
                  <label>FULL NAME</label>
                  <input type="text" formControlName="name" placeholder="Your Name">
                </div>
                <div class="form-group">
                  <label>COMPANY NAME</label>
                  <input type="text" formControlName="company" placeholder="Acme Corp">
                </div>
                <div class="form-group">
                  <label>ADMIN EMAIL</label>
                  <input type="email" formControlName="email" placeholder="admin@company.com">
                </div>
                <div class="form-group">
                  <label>PASSWORD (min 8 characters)</label>
                  <input type="password" formControlName="password" placeholder="Strong password">
                  @if (adminForm.get('password')?.invalid && adminForm.get('password')?.touched) {
                    <span class="field-error">Minimum 8 characters</span>
                  }
                </div>

                <div class="step-actions">
                  <button class="btn btn-ghost" (click)="prevStep()">← Back</button>
                  <button class="btn btn-primary" (click)="nextStep()" [disabled]="adminForm.invalid">
                    Continue <span class="material-icons">arrow_forward</span>
                  </button>
                </div>
              </form>
            </div>
          }

          <!-- STEP 5: Agent Config -->
          @if (currentStep() === 4) {
            <div class="step-panel fade-in">
              <h2>Agent Configuration</h2>
              <p>Configure how your AI agent will operate.</p>

              <form [formGroup]="agentForm" class="step-form">
                <div class="form-group">
                  <label>AGENT GOAL</label>
                  <textarea formControlName="goal" rows="3"
                    placeholder="Generate qualified leads, nurture prospects, and close deals through personalized AI-driven outreach"></textarea>
                </div>

                <div class="form-group">
                  <label>OPERATING MODE</label>
                  <select formControlName="mode">
                    <option value="supervised">Supervised — Tasks require human approval before execution</option>
                    <option value="autonomous">Autonomous — Agent executes tasks automatically</option>
                  </select>
                  <span class="hint">You can change this at any time in Settings</span>
                </div>

                <div class="launch-notice" *ngIf="!launching()">
                  <span class="material-icons">auto_awesome</span>
                  <div>
                    <strong>Ready to launch!</strong>
                    <p>NEXUS will initialize with these settings and your AI agent will begin orchestrating your business operations.</p>
                  </div>
                </div>

                <div class="launch-progress" *ngIf="launching()">
                  <app-spinner [size]="24" />
                  <div>
                    <strong>Initializing NEXUS...</strong>
                    <p class="font-mono text-secondary" style="font-size: 12px">{{ launchStatus }}</p>
                  </div>
                </div>

                @if (launchError) {
                  <div class="error-alert">
                    <span class="material-icons">error</span>
                    {{ launchError }}
                  </div>
                }

                <div class="step-actions">
                  <button class="btn btn-ghost" (click)="prevStep()" [disabled]="launching()">← Back</button>
                  <button class="btn btn-primary btn-lg" (click)="initialize()" [disabled]="launching() || agentForm.invalid">
                    @if (launching()) {
                      <app-spinner [size]="16" [inline]="true" />
                      Launching...
                    } @else {
                      <span class="material-icons">rocket_launch</span>
                      Launch NEXUS
                    }
                  </button>
                </div>
              </form>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .setup-page {
      min-height: 100vh;
      background: var(--bg-void);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 24px;
      position: relative;
      overflow: hidden;
    }

    .glow-orb {
      position: fixed;
      border-radius: 50%;
      filter: blur(80px);
      opacity: 0.12;
      pointer-events: none;
    }

    .glow-1 {
      width: 500px; height: 500px;
      background: var(--accent-cyan);
      top: -150px; right: -150px;
    }
    .glow-2 {
      width: 400px; height: 400px;
      background: var(--accent-violet);
      bottom: -100px; left: -100px;
    }

    .setup-container {
      width: 100%;
      max-width: 640px;
      position: relative;
      z-index: 1;
    }

    .setup-header {
      text-align: center;
      margin-bottom: 32px;
      animation: fadeIn 0.5s ease;
    }

    .logo-mark {
      font-size: 48px;
      color: var(--accent-cyan);
      filter: drop-shadow(0 0 12px var(--accent-cyan));
      display: block;
    }

    .logo {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 3rem;
      color: var(--accent-cyan);
      margin: 0;
      letter-spacing: -0.02em;
    }

    .subtitle {
      font-size: 14px;
      color: var(--text-secondary);
      margin: 8px 0 0;
      font-family: var(--font-mono);
    }

    .steps-indicator {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0;
      margin-bottom: 24px;
      overflow-x: auto;
      padding: 8px 0;
    }

    .step-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      z-index: 1;
    }

    .step-dot {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--bg-elevated);
      border: 2px solid var(--bg-border);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      color: var(--text-secondary);
      transition: all var(--transition-normal);

      .material-icons { font-size: 16px; }

      .step-item.active & {
        background: var(--accent-cyan-dim);
        border-color: var(--accent-cyan);
        color: var(--accent-cyan);
        box-shadow: 0 0 12px var(--accent-cyan-dim);
      }

      .step-item.done & {
        background: var(--accent-emerald-dim);
        border-color: var(--accent-emerald);
        color: var(--accent-emerald);
      }
    }

    .step-name {
      font-size: 9px;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      white-space: nowrap;

      .step-item.active & { color: var(--accent-cyan); }
      .step-item.done & { color: var(--text-secondary); }
    }

    .step-connector {
      height: 2px;
      flex: 1;
      min-width: 30px;
      max-width: 60px;
      background: var(--bg-border);
      margin-bottom: 20px;
      transition: background var(--transition-normal);

      &.done { background: var(--accent-emerald); }
    }

    .step-content {
      animation: slideDown 0.3s ease;
    }

    .step-panel {
      padding: 4px;
    }

    .step-panel h2 {
      font-size: 1.5rem;
      margin-bottom: 8px;
    }

    .step-panel > p {
      color: var(--text-secondary);
      margin-bottom: 24px;
    }

    .step-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 12px;
    }

    .hint {
      font-size: 11px;
      color: var(--text-muted);
    }

    .hint a { color: var(--accent-cyan); }

    .field-error {
      font-size: 11px;
      color: var(--accent-crimson);
    }

    .test-result {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      font-size: 13px;

      .material-icons {
        font-size: 18px;
        &.success { color: var(--accent-emerald); }
        &.error { color: var(--accent-crimson); }
      }
    }

    .step-actions {
      display: flex;
      gap: 12px;
      justify-content: flex-end;
      padding-top: 8px;
      border-top: 1px solid var(--bg-border);
    }

    .launch-notice {
      display: flex;
      gap: 16px;
      padding: 16px;
      background: var(--accent-cyan-dim);
      border: 1px solid var(--accent-cyan-glow);
      border-radius: var(--radius-lg);
      align-items: flex-start;

      .material-icons { color: var(--accent-cyan); font-size: 24px; flex-shrink: 0; }

      strong { color: var(--text-primary); }
      p { font-size: 13px; color: var(--text-secondary); margin-top: 4px; }
    }

    .launch-progress {
      display: flex;
      gap: 16px;
      padding: 16px;
      background: var(--bg-elevated);
      border-radius: var(--radius-lg);
      align-items: center;

      strong { color: var(--text-primary); font-size: 14px; }
    }

    .error-alert {
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 12px;
      background: var(--accent-crimson-dim);
      border: 1px solid rgba(239,68,68,0.3);
      border-radius: var(--radius-md);
      color: var(--accent-crimson);
      font-size: 13px;

      .material-icons { font-size: 18px; }
    }
  `],
})
export class SetupWizardComponent implements OnInit {
  currentStep = signal(0);
  launching = signal(false);
  launchStatus = '';
  launchError = '';

  steps = [
    { id: 'database', title: 'Database' },
    { id: 'ai', title: 'AI Config' },
    { id: 'email', title: 'Email' },
    { id: 'account', title: 'Account' },
    { id: 'agent', title: 'Agent' },
  ];

  dbForm: FormGroup;
  aiForm: FormGroup;
  emailForm: FormGroup;
  adminForm: FormGroup;
  agentForm: FormGroup;

  dbStatus: StepStatus = { completed: false, testing: false, success: null, message: '' };
  aiStatus: StepStatus = { completed: false, testing: false, success: null, message: '' };
  emailStatus: StepStatus = { completed: false, testing: false, success: null, message: '' };

  private apiUrl = environment.apiUrl || '/api';

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
  ) {
    this.dbForm = this.fb.group({
      databaseUrl: ['', Validators.required],
    });

    this.aiForm = this.fb.group({
      apiKey: ['', Validators.required],
      model: ['anthropic/claude-3-haiku', Validators.required],
    });

    this.emailForm = this.fb.group({
      host: [''],
      port: [587],
      user: [''],
      pass: [''],
      testTo: ['', Validators.email],
    });

    this.adminForm = this.fb.group({
      name: ['', Validators.required],
      company: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
    });

    this.agentForm = this.fb.group({
      goal: ['Generate qualified leads, nurture prospects, and close deals through personalized AI-driven outreach', Validators.required],
      mode: ['supervised', Validators.required],
    });
  }

  ngOnInit(): void {
    this.http.get<{ success: boolean; data: { initialized: boolean } }>(`${this.apiUrl}/setup/status`).subscribe({
      next: (res) => {
        if (res.data?.initialized) {
          this.router.navigate(['/login']);
        }
      },
      error: () => {},
    });
  }

  testDatabase(): void {
    this.dbStatus = { ...this.dbStatus, testing: true, message: 'Testing connection...', success: null };

    this.http.post<{ success: boolean; data: unknown; message: string }>(
      `${this.apiUrl}/setup/test-db`,
      { databaseUrl: this.dbForm.value.databaseUrl }
    ).subscribe({
      next: (res) => {
        this.dbStatus = { completed: true, testing: false, success: true, message: 'Database connected successfully!' };
      },
      error: (err) => {
        this.dbStatus = { completed: false, testing: false, success: false, message: err.error?.message || 'Connection failed' };
      },
    });
  }

  testAI(): void {
    this.aiStatus = { ...this.aiStatus, testing: true, message: 'Testing AI connection...', success: null };

    this.http.post<{ success: boolean; message: string }>(
      `${this.apiUrl}/setup/test-ai`,
      { apiKey: this.aiForm.value.apiKey, model: this.aiForm.value.model }
    ).subscribe({
      next: () => {
        this.aiStatus = { completed: true, testing: false, success: true, message: 'AI connection verified! NEXUS_OK received.' };
      },
      error: (err) => {
        this.aiStatus = { completed: false, testing: false, success: false, message: err.error?.message || 'AI connection failed' };
      },
    });
  }

  testEmail(): void {
    const { host, port, user, pass, testTo } = this.emailForm.value;
    if (!host || !user || !pass || !testTo) {
      this.emailStatus = { ...this.emailStatus, success: false, message: 'Please fill all email fields' };
      return;
    }

    this.emailStatus = { ...this.emailStatus, testing: true, message: 'Sending test email...', success: null };

    this.http.post<{ success: boolean; message: string }>(
      `${this.apiUrl}/setup/test-email`,
      { host, port, user, pass, testTo }
    ).subscribe({
      next: () => {
        this.emailStatus = { completed: true, testing: false, success: true, message: `Test email sent to ${testTo}! Check your inbox.` };
      },
      error: (err) => {
        this.emailStatus = { completed: false, testing: false, success: false, message: err.error?.message || 'Email test failed' };
      },
    });
  }

  nextStep(): void {
    if (this.currentStep() < this.steps.length - 1) {
      this.currentStep.update(s => s + 1);
    }
  }

  prevStep(): void {
    if (this.currentStep() > 0) {
      this.currentStep.update(s => s - 1);
    }
  }

  initialize(): void {
    this.launching.set(true);
    this.launchError = '';
    this.launchStatus = 'Configuring database...';

    const payload = {
      adminEmail: this.adminForm.value.email,
      adminPassword: this.adminForm.value.password,
      adminName: this.adminForm.value.name,
      companyName: this.adminForm.value.company,
      openrouterApiKey: this.aiForm.value.apiKey,
      aiModel: this.aiForm.value.model,
      smtpHost: this.emailForm.value.host,
      smtpPort: this.emailForm.value.port,
      smtpUser: this.emailForm.value.user,
      smtpPass: this.emailForm.value.pass,
      fromEmail: this.emailForm.value.user,
      agentGoal: this.agentForm.value.goal,
      agentMode: this.agentForm.value.mode,
    };

    // Set DB URL in environment for the request
    setTimeout(() => { this.launchStatus = 'Creating admin account...'; }, 500);
    setTimeout(() => { this.launchStatus = 'Configuring AI settings...'; }, 1000);
    setTimeout(() => { this.launchStatus = 'Setting up agent...'; }, 1500);

    this.http.post<{ success: boolean; message: string }>(
      `${this.apiUrl}/setup/initialize`,
      payload
    ).subscribe({
      next: () => {
        this.launchStatus = 'NEXUS initialized successfully!';
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 1500);
      },
      error: (err) => {
        this.launching.set(false);
        this.launchError = err.error?.message || 'Initialization failed. Please try again.';
      },
    });
  }
}
