import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts = signal<Toast[]>([]);

  private addToast(toast: Omit<Toast, 'id'>): void {
    const id = Math.random().toString(36).slice(2);
    const newToast: Toast = { ...toast, id };

    this.toasts.update(toasts => [...toasts, newToast]);

    setTimeout(() => {
      this.remove(id);
    }, toast.duration || 4000);
  }

  success(title: string, message?: string): void {
    this.addToast({ type: 'success', title, message });
  }

  error(title: string, message?: string): void {
    this.addToast({ type: 'error', title, message, duration: 6000 });
  }

  warning(title: string, message?: string): void {
    this.addToast({ type: 'warning', title, message });
  }

  info(title: string, message?: string): void {
    this.addToast({ type: 'info', title, message });
  }

  remove(id: string): void {
    this.toasts.update(toasts => toasts.filter(t => t.id !== id));
  }

  clear(): void {
    this.toasts.set([]);
  }
}
