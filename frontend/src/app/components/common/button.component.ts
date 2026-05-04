import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'app-button',
  standalone: true,
  imports: [CommonModule, SpinnerComponent],
  template: `
    <button
      [type]="type"
      class="btn"
      [class]="'btn btn-' + variant + (size ? ' btn-' + size : '') + (fullWidth ? ' btn-full' : '')"
      [disabled]="disabled || loading"
      (click)="clicked.emit($event)">
      <app-spinner *ngIf="loading" [size]="14" [inline]="true" />
      <span class="material-icons" *ngIf="icon && !loading">{{ icon }}</span>
      <ng-content></ng-content>
    </button>
  `,
  styles: [`
    .btn-full { width: 100%; justify-content: center; }
  `],
})
export class ButtonComponent {
  @Input() variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'primary';
  @Input() size: 'sm' | '' = '';
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() loading = false;
  @Input() disabled = false;
  @Input() icon = '';
  @Input() fullWidth = false;
  @Output() clicked = new EventEmitter<MouseEvent>();
}
