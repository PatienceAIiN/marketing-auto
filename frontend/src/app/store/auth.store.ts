import { Injectable, signal, computed } from '@angular/core';
import { User } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private _user = signal<User | null>(null);
  private _token = signal<string | null>(null);
  private _loading = signal<boolean>(false);

  user = this._user.asReadonly();
  token = this._token.asReadonly();
  loading = this._loading.asReadonly();

  isAuthenticated = computed(() => !!this._user() && !!this._token());
  isAdmin = computed(() => this._user()?.role === 'admin');
  userName = computed(() => this._user()?.full_name || '');
  userEmail = computed(() => this._user()?.email || '');

  setUser(user: User | null): void {
    this._user.set(user);
  }

  setToken(token: string | null): void {
    this._token.set(token);
  }

  setLoading(loading: boolean): void {
    this._loading.set(loading);
  }

  clear(): void {
    this._user.set(null);
    this._token.set(null);
    this._loading.set(false);
  }
}
