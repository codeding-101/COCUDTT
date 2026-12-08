import type { ProjectFile } from '../data/project-file.js';
import type { FxRow } from './fx-rows.js';

export interface HistorySnapshot {
  project: ProjectFile;
  fxRows: FxRow[];
  label: string;
}

/**
 * 轻量不可变历史栈（支持单步撤销 / 重做，最多保留 30 步）。
 * 仅保存用户主动提交的业务编辑前后快照，不污染本地存储或工作台运行时所有者契约。
 */
export class WorkbenchHistoryStack {
  private undoStack: HistorySnapshot[] = [];
  private redoStack: HistorySnapshot[] = [];
  private readonly maxDepth: number;

  constructor(maxDepth = 30) {
    this.maxDepth = maxDepth;
  }

  record(project: ProjectFile, fxRows: readonly FxRow[], label: string): void {
    const snap: HistorySnapshot = {
      project: structuredClone(project),
      fxRows: structuredClone(fxRows) as FxRow[],
      label,
    };
    this.undoStack.push(snap);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo(currentProject: ProjectFile, currentFxRows: readonly FxRow[]): HistorySnapshot | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push({
      project: structuredClone(currentProject),
      fxRows: structuredClone(currentFxRows) as FxRow[],
      label: prev.label,
    });
    return prev;
  }

  redo(currentProject: ProjectFile, currentFxRows: readonly FxRow[]): HistorySnapshot | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push({
      project: structuredClone(currentProject),
      fxRows: structuredClone(currentFxRows) as FxRow[],
      label: next.label,
    });
    return next;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undoCount(): number {
    return this.undoStack.length;
  }

  redoCount(): number {
    return this.redoStack.length;
  }
}
