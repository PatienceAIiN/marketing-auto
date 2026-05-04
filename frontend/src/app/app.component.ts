import { Component, OnInit, OnDestroy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ToastComponent } from './components/common/toast.component';
import { SocketService } from './services/socket.service';
import { AuthService } from './services/auth.service';
import { NotificationService } from './services/notification.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, CommonModule, ToastComponent],
  template: `
    <router-outlet />
    <app-toast />
  `,
})
export class AppComponent implements OnInit, OnDestroy {
  constructor(
    private socketService: SocketService,
    private authService: AuthService,
    private notificationService: NotificationService,
  ) {}

  ngOnInit(): void {
    // Initialize socket connection if authenticated
    if (this.authService.isAuthenticated()) {
      this.socketService.connect();
    }

    // Listen for auth changes
    this.authService.authState$.subscribe(user => {
      if (user) {
        this.socketService.connect();
      } else {
        this.socketService.disconnect();
      }
    });
  }

  ngOnDestroy(): void {
    this.socketService.disconnect();
  }
}
