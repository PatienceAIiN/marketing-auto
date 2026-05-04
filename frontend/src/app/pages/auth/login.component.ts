import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { SpinnerComponent } from '../../components/common/spinner.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SpinnerComponent],
  template: `
    <div class="login-page">
      <!-- Background grid is in styles.scss -->
      <div class="login-container">
        <!-- Glow effects -->
        <div class="glow-orb glow-orb-1"></div>
        <div class="glow-orb glow-orb-2"></div>

        <div class="login-card">
          <!-- Logo -->
          <div class="login-header">
            <div class="logo-mark">⬡</div>
            <h1 class="logo-name">NEXUS</h1>
            <p class="logo-sub">AI Business Operating System</p>
          </div>

          <!-- Form -->
          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="login-form">
            <div class="form-group">
              <label for="email">EMAIL</label>
              <input
                id="email"
                type="email"
                formControlName="email"
                placeholder="admin@nexus.ai"
                [class.error]="form.get('email')?.invalid && form.get('email')?.touched"
                autocomplete="email"
              >
              @if (form.get('email')?.invalid && form.get('email')?.touched) {
                <span class="field-error">Valid email required</span>
              }
            </div>

            <div class="form-group">
              <label for="password">PASSWORD</label>
              <div class="password-wrapper">
                <input
                  id="password"
                  [type]="showPassword ? 'text' : 'password'"
                  formControlName="password"
                  placeholder="Enter password"
                  [class.error]="form.get('password')?.invalid && form.get('password')?.touched"
                  autocomplete="current-password"
                >
                <button type="button" class="toggle-password" (click)="showPassword = !showPassword">
                  <span class="material-icons">{{ showPassword ? 'visibility_off' : 'visibility' }}</span>
                </button>
              </div>
              @if (form.get('password')?.invalid && form.get('password')?.touched) {
                <span class="field-error">Password required</span>
              }
            </div>

            @if (errorMessage) {
              <div class="error-alert">
                <span class="material-icons">error_outline</span>
                {{ errorMessage }}
              </div>
            }

            <button type="submit" class="btn btn-primary btn-login" [disabled]="loading || form.invalid">
              @if (loading) {
                <app-spinner [size]="16" [inline]="true" />
                Authenticating...
              } @else {
                <span class="material-icons">login</span>
                Access NEXUS
              }
            </button>
          </form>

          <div class="login-footer">
            <span class="text-muted text-xs font-mono">NEXUS v1.0.0 — AI Business OS</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg-void);
      position: relative;
      overflow: hidden;
    }

    .login-container {
      width: 100%;
      max-width: 420px;
      padding: 24px;
      position: relative;
    }

    .glow-orb {
      position: fixed;
      border-radius: 50%;
      filter: blur(80px);
      pointer-events: none;
      opacity: 0.15;

      &-1 {
        width: 400px;
        height: 400px;
        background: var(--accent-cyan);
        top: -100px;
        right: -100px;
      }

      &-2 {
        width: 300px;
        height: 300px;
        background: var(--accent-violet);
        bottom: -100px;
        left: -50px;
      }
    }

    .login-card {
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-xl);
      padding: 40px;
      position: relative;
      z-index: 1;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5);
      animation: fadeIn 0.5s ease;
    }

    .login-header {
      text-align: center;
      margin-bottom: 32px;
    }

    .logo-mark {
      font-size: 40px;
      color: var(--accent-cyan);
      display: block;
      margin-bottom: 8px;
      filter: drop-shadow(0 0 10px var(--accent-cyan));
    }

    .logo-name {
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 2.5rem;
      color: var(--accent-cyan);
      letter-spacing: -0.02em;
      line-height: 1;
      margin: 0;
    }

    .logo-sub {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 8px;
      font-family: var(--font-mono);
    }

    .login-form {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 6px;

      label {
        font-size: 10px;
        font-weight: 700;
        color: var(--text-secondary);
        letter-spacing: 0.1em;
      }

      input {
        padding: 12px 14px;
        font-size: 14px;
      }
    }

    .password-wrapper {
      position: relative;
    }

    .toggle-password {
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      display: flex;
      align-items: center;

      .material-icons { font-size: 18px; }
      &:hover { color: var(--text-primary); }
    }

    .field-error {
      font-size: 11px;
      color: var(--accent-crimson);
    }

    .error-alert {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px 14px;
      background: var(--accent-crimson-dim);
      border: 1px solid rgba(239,68,68,0.3);
      border-radius: var(--radius-md);
      color: var(--accent-crimson);
      font-size: 13px;

      .material-icons { font-size: 18px; }
    }

    .btn-login {
      width: 100%;
      padding: 13px;
      font-size: 15px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .login-footer {
      margin-top: 24px;
      text-align: center;
    }
  `],
})
export class LoginComponent implements OnInit {
  form: FormGroup;
  loading = false;
  showPassword = false;
  errorMessage = '';
  returnUrl = '/dashboard';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private toastService: ToastService,
  ) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required],
    });
  }

  ngOnInit(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';

    if (this.authService.isAuthenticated()) {
      this.router.navigate([this.returnUrl]);
    }
  }

  onSubmit(): void {
    if (this.form.invalid || this.loading) return;

    this.loading = true;
    this.errorMessage = '';

    const { email, password } = this.form.value;

    this.authService.login(email, password).subscribe({
      next: () => {
        this.toastService.success('Welcome back!', 'Login successful');
        this.router.navigate([this.returnUrl]);
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Invalid credentials. Please try again.';
      },
      complete: () => {
        this.loading = false;
      },
    });
  }
}
