import { Injectable, OnDestroy } from '@angular/core';
import { Subject, BehaviorSubject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../environments/environment';

export interface SocketEvent {
  type: string;
  data: unknown;
}

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {
  private socket: Socket | null = null;
  private readonly serverUrl = environment.socketUrl || '';

  private _connected = new BehaviorSubject<boolean>(false);
  connected$ = this._connected.asObservable();

  // Event subjects
  newTask$ = new Subject<unknown>();
  taskUpdated$ = new Subject<unknown>();
  newNotification$ = new Subject<unknown>();
  hotLeadDetected$ = new Subject<unknown>();
  humanTakeoverRequested$ = new Subject<unknown>();
  agentStep$ = new Subject<unknown>();
  activityLog$ = new Subject<unknown>();
  statsUpdated$ = new Subject<unknown>();
  emailSent$ = new Subject<unknown>();
  agentStatus$ = new Subject<unknown>();
  leadUpdated$ = new Subject<unknown>();
  campaignUpdated$ = new Subject<unknown>();
  websiteScanProgress$ = new Subject<unknown>();
  websiteScanComplete$ = new Subject<unknown>();

  connect(): void {
    if (this.socket?.connected) return;

    this.socket = io(this.serverUrl, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] Connected:', this.socket?.id);
      this._connected.next(true);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      this._connected.next(false);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[Socket] Connection error:', err.message);
      this._connected.next(false);
    });

    // Register event listeners
    this.socket.on('new_task', (data) => this.newTask$.next(data));
    this.socket.on('task_updated', (data) => this.taskUpdated$.next(data));
    this.socket.on('new_notification', (data) => this.newNotification$.next(data));
    this.socket.on('hot_lead_detected', (data) => this.hotLeadDetected$.next(data));
    this.socket.on('human_takeover_requested', (data) => this.humanTakeoverRequested$.next(data));
    this.socket.on('agent_step', (data) => this.agentStep$.next(data));
    this.socket.on('activity_log', (data) => this.activityLog$.next(data));
    this.socket.on('stats_updated', (data) => this.statsUpdated$.next(data));
    this.socket.on('email_sent', (data) => this.emailSent$.next(data));
    this.socket.on('agent_status', (data) => this.agentStatus$.next(data));
    this.socket.on('lead_updated', (data) => this.leadUpdated$.next(data));
    this.socket.on('campaign_updated', (data) => this.campaignUpdated$.next(data));
    this.socket.on('website_scan_progress', (data) => this.websiteScanProgress$.next(data));
    this.socket.on('website_scan_complete', (data) => this.websiteScanComplete$.next(data));
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this._connected.next(false);
    }
  }

  emit(event: string, data: unknown): void {
    this.socket?.emit(event, data);
  }

  joinRoom(room: string): void {
    this.socket?.emit('join_room', room);
  }

  leaveRoom(room: string): void {
    this.socket?.emit('leave_room', room);
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
