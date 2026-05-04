import { Component, Input, Output, EventEmitter, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onOverlayClick($event)">
      <div class="modal-container" [class]="'modal-' + size" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2 class="modal-title">{{ title }}</h2>
          <button class="modal-close btn btn-ghost btn-sm" (click)="close.emit()">
            <span class="material-icons">close</span>
          </button>
        </div>
        <div class="modal-body">
          <ng-content></ng-content>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(7, 8, 9, 0.8);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.15s ease;
    }

    .modal-container {
      background: var(--bg-surface);
      border: 1px solid var(--bg-border);
      border-radius: var(--radius-xl);
      box-shadow: 0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(0,212,255,0.05);
      display: flex;
      flex-direction: column;
      max-height: 90vh;
      animation: slideDown 0.2s ease;
      overflow: hidden;

      &.modal-sm { width: 420px; }
      &.modal-md { width: 600px; }
      &.modal-lg { width: 800px; }
      &.modal-xl { width: 1000px; }
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 24px;
      border-bottom: 1px solid var(--bg-border);
      flex-shrink: 0;
    }

    .modal-title {
      font-size: 1rem;
      font-weight: 700;
      color: var(--text-primary);
      margin: 0;
    }

    .modal-body {
      padding: 24px;
      overflow-y: auto;
      flex: 1;
    }
  `],
})
export class ModalComponent implements OnInit, OnDestroy {
  @Input() title = '';
  @Input() size: 'sm' | 'md' | 'lg' | 'xl' = 'md';
  @Input() closeOnOverlay = true;
  @Output() close = new EventEmitter<void>();

  ngOnInit(): void {
    document.body.style.overflow = 'hidden';
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') this.close.emit(); };
    document.addEventListener('keydown', handler);
    (this as unknown as { _escHandler: (e: KeyboardEvent) => void })._escHandler = handler;
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
    const handler = (this as unknown as { _escHandler: (e: KeyboardEvent) => void })._escHandler;
    if (handler) document.removeEventListener('keydown', handler);
  }

  onOverlayClick(e: MouseEvent): void {
    if (this.closeOnOverlay && e.target === e.currentTarget) this.close.emit();
  }
}
