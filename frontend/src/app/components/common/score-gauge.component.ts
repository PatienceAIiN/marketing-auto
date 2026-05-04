import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-score-gauge',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="score-gauge" [title]="'Score: ' + score + '/100'">
      <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 100 100">
        <!-- Background circle -->
        <circle
          cx="50" cy="50" r="40"
          fill="none"
          stroke="var(--bg-border)"
          stroke-width="8"
        />
        <!-- Progress arc -->
        <circle
          cx="50" cy="50" r="40"
          fill="none"
          [attr.stroke]="strokeColor"
          stroke-width="8"
          stroke-linecap="round"
          [attr.stroke-dasharray]="circumference"
          [attr.stroke-dashoffset]="dashOffset"
          transform="rotate(-90 50 50)"
          style="transition: stroke-dashoffset 0.8s ease, stroke 0.3s ease"
        />
        <!-- Score text -->
        <text
          x="50" y="50"
          text-anchor="middle"
          dominant-baseline="middle"
          [attr.fill]="strokeColor"
          [attr.font-size]="fontSize"
          font-family="DM Mono, monospace"
          font-weight="600"
        >{{ score }}</text>
      </svg>
    </div>
  `,
  styles: [`
    .score-gauge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  `],
})
export class ScoreGaugeComponent implements OnChanges {
  @Input() score = 0;
  @Input() size = 60;

  circumference = 2 * Math.PI * 40; // 251.33
  dashOffset = this.circumference;
  strokeColor = 'var(--text-secondary)';
  fontSize = 18;

  ngOnChanges(): void {
    const progress = Math.min(100, Math.max(0, this.score)) / 100;
    this.dashOffset = this.circumference * (1 - progress);
    this.fontSize = this.size < 50 ? 14 : 18;

    if (this.score >= 80) {
      this.strokeColor = 'var(--accent-emerald)';
    } else if (this.score >= 60) {
      this.strokeColor = 'var(--accent-amber)';
    } else if (this.score >= 40) {
      this.strokeColor = 'var(--accent-violet)';
    } else {
      this.strokeColor = 'var(--accent-crimson)';
    }
  }
}
