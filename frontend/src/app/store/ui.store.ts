import { Injectable, signal, computed } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiStore {
  private _sidebarOpen = signal<boolean>(true);
  private _sidebarCollapsed = signal<boolean>(false);
  private _globalLoading = signal<boolean>(false);
  private _theme = signal<'dark' | 'light'>('dark');
  private _activeModal = signal<string | null>(null);

  sidebarOpen = this._sidebarOpen.asReadonly();
  sidebarCollapsed = this._sidebarCollapsed.asReadonly();
  globalLoading = this._globalLoading.asReadonly();
  theme = this._theme.asReadonly();
  activeModal = this._activeModal.asReadonly();

  hasModal = computed(() => !!this._activeModal());

  toggleSidebar(): void {
    this._sidebarOpen.update(v => !v);
  }

  toggleSidebarCollapse(): void {
    this._sidebarCollapsed.update(v => !v);
  }

  setSidebarOpen(open: boolean): void {
    this._sidebarOpen.set(open);
  }

  setGlobalLoading(loading: boolean): void {
    this._globalLoading.set(loading);
  }

  openModal(modalId: string): void {
    this._activeModal.set(modalId);
  }

  closeModal(): void {
    this._activeModal.set(null);
  }
}
