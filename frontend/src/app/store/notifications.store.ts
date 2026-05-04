import { Injectable, signal, computed } from '@angular/core';
import { Notification } from '../services/notification.service';

@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private _notifications = signal<Notification[]>([]);
  private _unreadCount = signal<number>(0);
  private _loading = signal<boolean>(false);

  notifications = this._notifications.asReadonly();
  unreadCount = this._unreadCount.asReadonly();
  loading = this._loading.asReadonly();

  hasUnread = computed(() => this._unreadCount() > 0);
  unreadNotifications = computed(() => this._notifications().filter(n => !n.is_read));

  setNotifications(notifications: Notification[]): void {
    this._notifications.set(notifications);
  }

  addNotification(notification: Notification): void {
    this._notifications.update(n => [notification, ...n]);
    if (!notification.is_read) {
      this._unreadCount.update(c => c + 1);
    }
  }

  setUnreadCount(count: number): void {
    this._unreadCount.set(count);
  }

  markRead(id: string): void {
    this._notifications.update(notifications =>
      notifications.map(n => n.id === id ? { ...n, is_read: true } : n)
    );
    this._unreadCount.update(c => Math.max(0, c - 1));
  }

  markAllRead(): void {
    this._notifications.update(n => n.map(notif => ({ ...notif, is_read: true })));
    this._unreadCount.set(0);
  }

  setLoading(loading: boolean): void {
    this._loading.set(loading);
  }
}
