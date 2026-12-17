import { LIMITS, projectSchema, type DrawingProject } from './model';

/** Bounded transactions: caller commits once per completed gesture, not per pointer move. */
export class ProjectHistory {
  private past: DrawingProject[] = [];
  private future: DrawingProject[] = [];
  private current: DrawingProject;
  constructor(project: DrawingProject) { this.current = projectSchema.parse(project); }
  get value(): DrawingProject { return structuredClone(this.current); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  commit(next: DrawingProject): boolean {
    const checked = projectSchema.parse(next);
    if (JSON.stringify(checked) === JSON.stringify(this.current)) return false;
    this.past.push(this.current);
    if (this.past.length > LIMITS.history) this.past.shift();
    this.current = checked;
    this.future = [];
    return true;
  }
  undo(): DrawingProject { const prev = this.past.pop(); if (prev) { this.future.push(this.current); this.current = prev; } return this.value; }
  redo(): DrawingProject { const next = this.future.pop(); if (next) { this.past.push(this.current); this.current = next; } return this.value; }
}
