import { parseProject, type ProjectFile } from '../data/project-file.js';
import { validateDraftFxRows } from '../data/project-validation.js';
import { isEngineError } from '../engine/errors.js';
import { BILL_STORAGE_KEY } from './container-bill-controller.js';
import { PAIR_STORAGE_KEY } from './container-cost-pair-controller.js';
import { COST_EDITOR_STORAGE_KEY } from '../data/container-cost-editor.js';
import { REVIEW_EDITOR_STORAGE_KEY } from '../data/container-review-editor.js';
import type { FxRow } from './fx-rows.js';

export const DRAFT_KEY = 'trade-cost-engine:draft-v1';

export interface DraftPayload {
  project: ProjectFile;
  fxRows: FxRow[];
  pair_fx_row_key?: string;
}

export interface DraftLoad {
  payload: DraftPayload | null;
  /** 草稿存在但读不出来时的说明；有值就必须告诉用户 */
  failure: string | null;
}

/**
 * 读取草稿。两种失败要分清：
 * - 浏览器禁用了本地存储 → 草稿功能不可用，与用户数据无关，静默跳过
 * - 草稿存在但解析失败 → 用户的未保存内容丢了，必须明说，不能装作无事发生
 */
export function loadDraft(): DraftLoad {
  let raw: string | null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    return { payload: null, failure: null };
  }
  if (raw === null) return { payload: null, failure: null };

  try {
    const parsed = JSON.parse(raw) as DraftPayload;
    validateDraftFxRows(parsed.fxRows);
    if (parsed.pair_fx_row_key !== undefined && typeof parsed.pair_fx_row_key !== 'string') {
      throw Error('paired FX draft');
    }
    return {
      payload: {
        project: parseProject(JSON.stringify(parsed.project)),
        fxRows: parsed.fxRows,
        ...(parsed.pair_fx_row_key === undefined ? {} : { pair_fx_row_key: parsed.pair_fx_row_key }),
      },
      failure: null,
    };
  } catch (error) {
    const detail = isEngineError(error) ? `（${error.code}）` : '';
    return {
      payload: null,
      failure: `上次的草稿无法读取${detail}，已载入示例数据；原草稿暂未覆盖，请先备份浏览器本地存储。继续编辑或打开其他项目将更新草稿`,
    };
  }
}

export function saveDraft(
  project: ProjectFile,
  fxRows: readonly FxRow[],
  pairFxLeaseRowKey?: string | null,
): boolean {
  try {
    const rowKey = pairFxLeaseRowKey && pairFxLeaseRowKey === JSON.stringify(fxRows) ? pairFxLeaseRowKey : undefined;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ project, fxRows, ...(rowKey === undefined ? {} : { pair_fx_row_key: rowKey }) }),
    );
    return true;
  } catch {
    return false;
  }
}

export function safeReadStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function readStorageRecord(keys: Record<string, string>): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  for (const [slot, key] of Object.entries(keys)) {
    result[slot] = safeReadStorage(key);
  }
  return result;
}

export interface RecoverySnapshotMemory {
  stage: string;
  workbench_state_owner: unknown;
  project: unknown;
  fx_rows: unknown;
  settlement_plan: unknown;
  sensitivity: unknown;
  customer_fields: unknown;
  container_bill: unknown;
  container_cost_pair: unknown;
  container_cost_editor?: unknown;
  container_review_editor?: unknown;
  container_business_copy?: unknown;
  extraSections?: Record<string, unknown>;
}

/** Raw inputs, including uncommitted FX rows and local drafts, without running any calculation/validator. */
export function buildRecoverySnapshotText(memory: RecoverySnapshotMemory): string {
  const draft = safeReadStorage(DRAFT_KEY);
  const billDraftText = safeReadStorage(BILL_STORAGE_KEY);
  const pairDraftText = safeReadStorage(PAIR_STORAGE_KEY);
  const editorDraftText = safeReadStorage(COST_EDITOR_STORAGE_KEY);
  const reviewDraftText = safeReadStorage(REVIEW_EDITOR_STORAGE_KEY);

  return (
    JSON.stringify(
      {
        kind: 'INTERNAL_RECOVERY_SNAPSHOT',
        version: '1.0',
        stage: memory.stage,
        workbench_state_owner: memory.workbench_state_owner,
        project: memory.project,
        fx_rows: memory.fx_rows,
        settlement_plan: memory.settlement_plan,
        sensitivity: memory.sensitivity,
        customer_fields: memory.customer_fields,
        browser_draft_text: draft,
        container_bill: memory.container_bill,
        container_bill_draft_text: billDraftText,
        container_cost_pair: memory.container_cost_pair,
        container_cost_pair_draft_text: pairDraftText,
        ...(memory.container_cost_editor ? { container_cost_editor: memory.container_cost_editor } : {}),
        ...(memory.container_review_editor ? { container_review_editor: memory.container_review_editor } : {}),
        ...(reviewDraftText && reviewDraftText !== 'null'
          ? { container_review_editor_draft_text: reviewDraftText }
          : {}),
        ...(memory.container_business_copy ? { container_business_copy: memory.container_business_copy } : {}),
        ...(memory.extraSections ?? {}),
        ...(editorDraftText && editorDraftText !== 'null'
          ? { container_cost_editor_draft_text: editorDraftText }
          : {}),
      },
      null,
      2,
    ) + '\n'
  );
}
