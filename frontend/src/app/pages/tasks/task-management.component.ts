import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SocketService } from '../../services/socket.service';
import { ToastService } from '../../services/toast.service';
import { TaskCardComponent } from '../../components/cards/task-card.component';
import { SpinnerComponent } from '../../components/common/spinner.component';

interface Task {
  id: string;
  title: string;
  description?: string;
  type: string;
  status: string;
  priority: string;
  ai_generated: boolean;
  agent_action?: Record<string, unknown>;
  created_at: string;
  lead_name?: string;
  assigned_to_name?: string;
}

interface KanbanBoard {
  pending_approval: Task[];
  approved: Task[];
  executing: Task[];
  completed: Task[];
  failed: Task[];
}

@Component({
  selector: 'app-task-management',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TaskCardComponent, SpinnerComponent],
  template: `
    <div class="tasks-page fade-in">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1>Task Management</h1>
          <p class="text-secondary text-sm">AI-generated and manual tasks in your pipeline</p>
        </div>
        <div class="header-actions">
          <div class="filter-row">
            <button class="btn btn-ghost btn-sm"
              [class.active]="viewMode() === 'kanban'"
              (click)="viewMode.set('kanban')">
              <span class="material-icons">view_kanban</span> Kanban
            </button>
            <button class="btn btn-ghost btn-sm"
              [class.active]="viewMode() === 'list'"
              (click)="viewMode.set('list')">
              <span class="material-icons">view_list</span> List
            </button>
          </div>
          @if (pendingCount() > 0) {
            <button class="btn btn-primary" (click)="approveAll()">
              <span class="material-icons">done_all</span>
              Approve All ({{ pendingCount() }})
            </button>
          }
        </div>
      </div>

      <!-- Stats Bar -->
      <div class="task-stats-bar">
        @for (col of columns; track col.id) {
          <div class="stat-chip" [style.borderColor]="col.color + '44'">
            <span class="stat-count font-mono" [style.color]="col.color">{{ getColumnCount(col.id) }}</span>
            <span class="stat-label">{{ col.label }}</span>
          </div>
        }
      </div>

      @if (loading()) {
        <div style="display: flex; justify-content: center; padding: 60px;">
          <app-spinner [size]="32" label="Loading tasks..." />
        </div>
      }

      @if (!loading()) {
        <!-- Kanban Board -->
        @if (viewMode() === 'kanban') {
          <div class="kanban-board">
            @for (col of columns; track col.id) {
              <div class="kanban-column">
                <div class="kanban-header" [style.borderTopColor]="col.color">
                  <h4 [style.color]="col.color">{{ col.label }}</h4>
                  <span class="count" [style.color]="col.color">{{ getColumnCount(col.id) }}</span>
                </div>
                <div class="kanban-cards">
                  @for (task of getColumnTasks(col.id); track task.id) {
                    <app-task-card
                      [task]="task"
                      (clicked)="openTask($event)"
                      (approved)="approveTask($event)"
                      (rejected)="rejectTask($event)"
                    />
                  }
                  @if (getColumnTasks(col.id).length === 0) {
                    <div class="empty-column">
                      <span class="material-icons" [style.color]="col.color" style="font-size: 24px; opacity: 0.3">{{ col.icon }}</span>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- List View -->
        @if (viewMode() === 'list') {
          <div class="card">
            <div class="list-filters">
              <select (change)="filterStatus = $any($event.target).value; loadBoard()">
                <option value="">All Statuses</option>
                @for (col of columns; track col.id) {
                  <option [value]="col.id">{{ col.label }}</option>
                }
              </select>
              <select (change)="filterPriority = $any($event.target).value; loadBoard()">
                <option value="">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <table>
              <thead>
                <tr>
                  <th>TITLE</th>
                  <th>TYPE</th>
                  <th>STATUS</th>
                  <th>PRIORITY</th>
                  <th>SOURCE</th>
                  <th>CREATED</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                @for (task of allTasks(); track task.id) {
                  <tr>
                    <td>
                      <span class="task-title-cell">{{ task.title }}</span>
                    </td>
                    <td><span class="badge badge-gray">{{ task.type }}</span></td>
                    <td>
                      <span class="badge" [class]="getStatusBadge(task.status)">{{ task.status }}</span>
                    </td>
                    <td>
                      <span class="badge" [class]="getPriorityBadge(task.priority)">{{ task.priority }}</span>
                    </td>
                    <td>
                      @if (task.ai_generated) {
                        <span class="badge badge-violet">AI</span>
                      } @else {
                        <span class="badge badge-gray">Manual</span>
                      }
                    </td>
                    <td class="font-mono text-muted" style="font-size: 12px">{{ formatDate(task.created_at) }}</td>
                    <td>
                      <div style="display: flex; gap: 6px">
                        @if (task.status === 'pending_approval') {
                          <button class="btn btn-success btn-sm" (click)="approveTask(task)">
                            <span class="material-icons">check</span>
                          </button>
                          <button class="btn btn-danger btn-sm" (click)="rejectTask(task)">
                            <span class="material-icons">close</span>
                          </button>
                        }
                        <button class="btn btn-ghost btn-sm" (click)="openTask(task)">
                          <span class="material-icons">open_in_new</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .tasks-page { max-width: 1600px; }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 20px;

      h1 { font-size: 1.75rem; }
    }

    .header-actions { display: flex; gap: 12px; align-items: center; }

    .filter-row {
      display: flex;
      background: var(--bg-elevated);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-md);
      padding: 2px;
      gap: 2px;

      .btn.active {
        background: var(--accent-cyan-dim);
        color: var(--accent-cyan);
        border: 1px solid var(--accent-cyan-glow);
      }
    }

    .task-stats-bar {
      display: flex;
      gap: 12px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    .stat-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-lg);
      border-left-width: 3px;
    }

    .stat-count {
      font-size: 18px;
      font-weight: 700;
    }

    .stat-label {
      font-size: 12px;
      color: var(--text-secondary);
    }

    .kanban-board {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 16px;
      overflow-x: auto;
      min-height: 600px;
    }

    .kanban-column {
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-lg);
      border-top: 3px solid var(--bg-border);
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .kanban-header {
      padding: 12px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--bg-elevated);
      border-bottom: 1px solid var(--bg-border);

      h4 { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
      .count { font-size: 12px; font-family: var(--font-mono); font-weight: 600; }
    }

    .kanban-cards {
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 1;
      min-height: 200px;
    }

    .empty-column {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100px;
    }

    .task-title-cell {
      font-size: 13px;
      color: var(--text-primary);
      font-weight: 500;
    }

    .list-filters {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;

      select { max-width: 200px; }
    }
  `],
})
export class TaskManagementComponent implements OnInit, OnDestroy {
  viewMode = signal<'kanban' | 'list'>('kanban');
  loading = signal(true);
  board = signal<KanbanBoard>({
    pending_approval: [], approved: [], executing: [], completed: [], failed: [],
  });

  allTasks = signal<Task[]>([]);
  filterStatus = '';
  filterPriority = '';

  private subscriptions = new Subscription();

  columns = [
    { id: 'pending_approval', label: 'Pending Approval', color: 'var(--accent-amber)', icon: 'pending' },
    { id: 'approved', label: 'Approved', color: 'var(--accent-cyan)', icon: 'check_circle' },
    { id: 'executing', label: 'Executing', color: 'var(--accent-violet)', icon: 'sync' },
    { id: 'completed', label: 'Completed', color: 'var(--accent-emerald)', icon: 'done_all' },
    { id: 'failed', label: 'Failed', color: 'var(--accent-crimson)', icon: 'error' },
  ];

  pendingCount = () => this.board().pending_approval?.length || 0;

  constructor(
    private api: ApiService,
    private socketService: SocketService,
    private toastService: ToastService,
  ) {}

  ngOnInit(): void {
    this.loadBoard();

    this.subscriptions.add(
      this.socketService.newTask$.subscribe(() => this.loadBoard())
    );
    this.subscriptions.add(
      this.socketService.taskUpdated$.subscribe(() => this.loadBoard())
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  loadBoard(): void {
    this.loading.set(true);
    this.api.get<KanbanBoard>('/tasks/board').subscribe({
      next: (res) => {
        if (res.success) {
          this.board.set(res.data);
          const allTasks = Object.values(res.data).flat() as Task[];
          this.allTasks.set(allTasks);
        }
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  getColumnTasks(columnId: string): Task[] {
    return this.board()[columnId as keyof KanbanBoard] || [];
  }

  getColumnCount(columnId: string): number {
    return this.getColumnTasks(columnId).length;
  }

  openTask(task: Task): void {
    // Show task detail - simplified inline
    console.log('Open task:', task);
  }

  approveTask(task: Task): void {
    this.api.post(`/tasks/${task.id}/approve`).subscribe({
      next: () => {
        this.toastService.success('Task Approved', task.title);
        this.loadBoard();
      },
    });
  }

  rejectTask(task: Task): void {
    this.api.post(`/tasks/${task.id}/reject`, { reason: 'Rejected by user' }).subscribe({
      next: () => {
        this.toastService.warning('Task Rejected', task.title);
        this.loadBoard();
      },
    });
  }

  approveAll(): void {
    const pendingIds = this.board().pending_approval.map(t => t.id);
    this.api.post('/tasks/bulk', { action: 'approve', taskIds: pendingIds }).subscribe({
      next: (res) => {
        this.toastService.success('All Tasks Approved', `${pendingIds.length} tasks approved`);
        this.loadBoard();
      },
    });
  }

  getStatusBadge(status: string): string {
    const map: Record<string, string> = {
      pending_approval: 'badge-amber',
      approved: 'badge-cyan',
      executing: 'badge-violet',
      completed: 'badge-emerald',
      failed: 'badge-crimson',
      cancelled: 'badge-gray',
    };
    return map[status] || 'badge-gray';
  }

  getPriorityBadge(priority: string): string {
    const map: Record<string, string> = {
      critical: 'badge-crimson',
      high: 'badge-amber',
      medium: 'badge-cyan',
      low: 'badge-gray',
    };
    return map[priority] || 'badge-gray';
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}
