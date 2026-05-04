import { Injectable, signal, computed } from '@angular/core';

export interface AgentState {
  running: boolean;
  currentStep: string | null;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface AgentStep {
  step: string;
  message: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class AgentStore {
  private _state = signal<AgentState>({
    running: false,
    currentStep: null,
    lastRunAt: null,
    nextRunAt: null,
  });

  private _steps = signal<AgentStep[]>([]);
  private _settings = signal<Record<string, unknown>>({});
  private _memory = signal<Record<string, unknown>>({});

  state = this._state.asReadonly();
  steps = this._steps.asReadonly();
  settings = this._settings.asReadonly();
  memory = this._memory.asReadonly();

  isRunning = computed(() => this._state().running);
  currentStep = computed(() => this._state().currentStep);

  setState(state: Partial<AgentState>): void {
    this._state.update(s => ({ ...s, ...state }));
  }

  addStep(step: AgentStep): void {
    this._steps.update(steps => [step, ...steps].slice(0, 50));
  }

  clearSteps(): void {
    this._steps.set([]);
  }

  setSettings(settings: Record<string, unknown>): void {
    this._settings.set(settings);
  }

  setMemory(memory: Record<string, unknown>): void {
    this._memory.set(memory);
  }
}
