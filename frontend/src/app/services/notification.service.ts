import { Injectable, signal } from '@angular/core';
import { ApiService } from './api.service';
import { SocketService } from './socket.service';
import { ToastService } from './toast.service';
import { tap } from 'rxjs';

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'agent' | 'lead' | 'task';
  is_read: boolean;
  action_url?: string;
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  notifications = signal<Notification[]>([]);
  unreadCount = signal<number>(0);

  constructor(
    private api: ApiService,
    private socketService: SocketService,
    private toastService: ToastService,
  ) {
    // Listen for real-time notifications
    this.socketService.newNotification$.subscribe((data: unknown) => {
      const payload = data as { notification: Notification };
      if (payload?.notification) {
        this.notifications.update(n => [payload.notification, ...n]);
        this.unreadCount.update(c => c + 1);

        // Show toast for new notifications
        this.toastService.info(payload.notification.title, payload.notification.message);
      }
    });
  }

  load(): void {
    this.api.get<Notification[]>('/notifications', { limit: 50 }).subscribe(response => {
      if (response.success) {
        this.notifications.set(response.data || []);
        this.unreadCount.set(response.pagination?.unread || 0);
      }
    });
  }

  markAsRead(id: string): void {
    this.api.put(`/notifications/${id}/read`).subscribe(() => {
      this.notifications.update(notifications =>
        notifications.map(n => n.id === id ? { ...n, is_read: true } : n)
      );
      this.unreadCount.update(c => Math.max(0, c - 1));
    });
  }

  markAllAsRead(): void {
    this.api.put('/notifications/read-all/mark').subscribe(() => {
      this.notifications.update(notifications =>
        notifications.map(n => ({ ...n, is_read: true }))
      );
      this.unreadCount.set(0);
    });
  }

  delete(id: string): void {
    this.api.delete(`/notifications/${id}`).subscribe(() => {
      this.notifications.update(n => n.filter(notif => notif.id !== id));
    });
  }
}
