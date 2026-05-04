import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { SidebarComponent } from './sidebar.component';
import { TopbarComponent } from './topbar.component';
import { UiStore } from '../../store/ui.store';
import { NotificationService } from '../../services/notification.service';
import { SocketService } from '../../services/socket.service';
import { AgentStore } from '../../store/agent.store';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, CommonModule, SidebarComponent, TopbarComponent],
  template: `
    <div class="shell" [class.sidebar-collapsed]="uiStore.sidebarCollapsed()">
      <app-sidebar />
      <div class="shell-main">
        <app-topbar />
        <main class="shell-content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [`
    .shell {
      display: grid;
      grid-template-columns: 260px 1fr;
      min-height: 100vh;
      background: var(--bg-void);
      transition: grid-template-columns var(--transition-normal);
    }

    .shell.sidebar-collapsed {
      grid-template-columns: 64px 1fr;
    }

    .shell-main {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
      overflow: hidden;
    }

    .shell-content {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 24px;
    }

    @media (max-width: 768px) {
      .shell {
        grid-template-columns: 1fr;
      }
    }
  `],
})
export class ShellComponent implements OnInit {
  constructor(
    public uiStore: UiStore,
    private notificationService: NotificationService,
    private socketService: SocketService,
    private agentStore: AgentStore,
  ) {}

  ngOnInit(): void {
    this.notificationService.load();

    // Listen for agent steps
    this.socketService.agentStep$.subscribe((data: unknown) => {
      const payload = data as { step: string; message: string; timestamp: string };
      if (payload?.step) {
        this.agentStore.addStep({
          step: payload.step,
          message: payload.message || '',
          timestamp: payload.timestamp || new Date().toISOString(),
        });
      }
    });

    // Listen for agent status
    this.socketService.agentStatus$.subscribe((data: unknown) => {
      const payload = data as { status: { running: boolean; step: string; error?: string } };
      if (payload?.status) {
        this.agentStore.setState({
          running: payload.status.running,
          currentStep: payload.status.step || null,
        });
      }
    });
  }
}
