import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';

interface FlowStep {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'completed' | 'error';
}

@Component({
  selector: 'app-agent-flow-viz',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flow-viz">
      <svg [attr.width]="width" [attr.height]="height" [attr.viewBox]="'0 0 ' + width + ' ' + height">
        <!-- Connections -->
        @for (step of steps; track step.id; let i = $index) {
          @if (i < steps.length - 1) {
            <line
              [attr.x1]="getX(i) + nodeRadius"
              [attr.y1]="centerY"
              [attr.x2]="getX(i + 1) - nodeRadius"
              [attr.y2]="centerY"
              [attr.stroke]="getLineColor(i)"
              stroke-width="2"
              [attr.stroke-dasharray]="steps[i + 1].status === 'pending' ? '4,4' : 'none'"
            />
          }
        }

        <!-- Nodes -->
        @for (step of steps; track step.id; let i = $index) {
          <g [attr.transform]="'translate(' + getX(i) + ',' + centerY + ')'">
            <!-- Glow effect for active -->
            @if (step.status === 'active') {
              <circle r="24" [attr.fill]="getGlowColor(step.status)" opacity="0.3">
                <animate attributeName="r" values="20;28;20" dur="1.5s" repeatCount="indefinite"/>
                <animate attributeName="opacity" values="0.3;0.1;0.3" dur="1.5s" repeatCount="indefinite"/>
              </circle>
            }

            <!-- Main circle -->
            <circle
              [attr.r]="nodeRadius"
              [attr.fill]="getNodeFill(step.status)"
              [attr.stroke]="getNodeStroke(step.status)"
              stroke-width="2"
            />

            <!-- Icon -->
            <text
              text-anchor="middle"
              dominant-baseline="middle"
              font-size="14"
              [attr.fill]="getIconColor(step.status)"
              font-family="Material Icons"
            >{{ getStepIcon(step.id) }}</text>

            <!-- Label -->
            <text
              [attr.y]="nodeRadius + 16"
              text-anchor="middle"
              font-size="9"
              fill="var(--text-secondary)"
              font-family="DM Mono, monospace"
            >{{ step.label }}</text>
          </g>
        }
      </svg>
    </div>
  `,
  styles: [`
    .flow-viz {
      overflow-x: auto;
      padding: 8px 0 24px;
    }
  `],
})
export class AgentFlowVizComponent implements OnChanges {
  @Input() steps: FlowStep[] = [];
  @Input() currentStep = '';

  width = 900;
  height = 100;
  centerY = 40;
  nodeRadius = 18;
  padding = 80;

  get defaultSteps(): FlowStep[] {
    return [
      { id: 'read_goal', label: 'READ', status: 'pending' },
      { id: 'fetch_memory', label: 'MEMORY', status: 'pending' },
      { id: 'plan_actions', label: 'PLAN', status: 'pending' },
      { id: 'generate_content', label: 'GENERATE', status: 'pending' },
      { id: 'score_quality', label: 'SCORE', status: 'pending' },
      { id: 'create_tasks', label: 'TASKS', status: 'pending' },
      { id: 'emit_events', label: 'EMIT', status: 'pending' },
      { id: 'execute_tasks', label: 'EXECUTE', status: 'pending' },
      { id: 'evaluate_outcome', label: 'EVALUATE', status: 'pending' },
      { id: 'update_memory', label: 'UPDATE', status: 'pending' },
    ];
  }

  ngOnChanges(): void {
    if (!this.steps || this.steps.length === 0) {
      this.steps = this.defaultSteps;
    }

    // Update step statuses based on currentStep
    const stepOrder = ['read_goal', 'fetch_memory', 'analyze_stats', 'plan_actions', 'generate_content',
      'retry_generation', 'create_tasks', 'emit_events', 'execute_tasks', 'evaluate_outcome', 'update_memory', 'complete'];

    const currentIndex = stepOrder.indexOf(this.currentStep);

    this.steps = this.steps.map((step, i) => ({
      ...step,
      status: i < currentIndex ? 'completed' :
              i === currentIndex ? 'active' : 'pending',
    }));

    this.width = Math.max(900, this.steps.length * 90);
  }

  getX(index: number): number {
    const spacing = (this.width - this.padding * 2) / (this.steps.length - 1);
    return this.padding + index * spacing;
  }

  getNodeFill(status: string): string {
    switch (status) {
      case 'active': return 'var(--accent-cyan-dim)';
      case 'completed': return 'var(--accent-emerald-dim)';
      case 'error': return 'var(--accent-crimson-dim)';
      default: return 'var(--bg-elevated)';
    }
  }

  getNodeStroke(status: string): string {
    switch (status) {
      case 'active': return 'var(--accent-cyan)';
      case 'completed': return 'var(--accent-emerald)';
      case 'error': return 'var(--accent-crimson)';
      default: return 'var(--bg-border)';
    }
  }

  getIconColor(status: string): string {
    switch (status) {
      case 'active': return 'var(--accent-cyan)';
      case 'completed': return 'var(--accent-emerald)';
      case 'error': return 'var(--accent-crimson)';
      default: return 'var(--text-muted)';
    }
  }

  getGlowColor(status: string): string {
    return status === 'active' ? '#00D4FF' : 'transparent';
  }

  getLineColor(fromIndex: number): string {
    const step = this.steps[fromIndex];
    if (step.status === 'completed') return 'var(--accent-emerald)';
    if (step.status === 'active') return 'var(--accent-cyan)';
    return 'var(--bg-border)';
  }

  getStepIcon(stepId: string): string {
    const icons: Record<string, string> = {
      read_goal: '⊕', fetch_memory: '⊙', plan_actions: '⊞',
      generate_content: '⊟', score_quality: '⊛', create_tasks: '⊕',
      emit_events: '⊗', execute_tasks: '▶', evaluate_outcome: '⊘',
      update_memory: '⊙',
    };
    return icons[stepId] || '●';
  }
}
