import type { ProjectFile } from '../data/project-file.js';
import { add, d } from '../domain/decimal.js';
import {
  calculateMarineInsurance,
  INSURANCE_CLAUSES,
  type InsuranceClauseLevel,
} from '../engine/insurance-calc.js';
import { dec, escapeHtml } from './format.js';

export interface InsurancePanelState {
  cfr_or_cpt_amount: string;
  currency: string;
  markup_pct: string;
  base_rate_pct: string;
  extra_rate_pct: string;
  clause: InsuranceClauseLevel;
}

export function seedInsuranceStateFromProject(project?: ProjectFile): InsurancePanelState {
  const currency = project?.goods.trade_value.currency ?? 'USD';
  let cfr = '108000';
  if (project) {
    try {
      const goods = d(String(project.goods.trade_value.amount).trim() || '0');
      const freight = project.items
        .filter(
          (i) =>
            i.cost_category === 'MAIN_CARRIAGE' &&
            i.currency === currency &&
            (i.pricing_method === 'FIXED' || i.pricing_method === 'ACTUAL') &&
            i.amount !== undefined &&
            String(i.amount).trim() !== '',
        )
        .reduce((acc, i) => add(acc, d(String(i.amount).trim())), d(0));
      const sum = add(goods, freight);
      if (sum.gt(0)) cfr = sum.toFixed(2);
    } catch {
      cfr = '108000';
    }
  }
  const clause: InsuranceClauseLevel = project?.incoterm === 'CIP' ? 'ICC_A' : 'ICC_C';
  return {
    cfr_or_cpt_amount: cfr,
    currency,
    markup_pct: '110',
    base_rate_pct: clause === 'ICC_A' ? '0.45' : '0.25',
    extra_rate_pct: '0',
    clause,
  };
}

export function findEditableInsuranceItem(project: ProjectFile, currency: string) {
  return project.items.find(
    (i) =>
      i.cost_category === 'INSURANCE' &&
      i.source === 'USER' &&
      i.currency === currency &&
      (i.pricing_method === 'FIXED' || i.pricing_method === 'ACTUAL') &&
      (i.applicable_incoterms === undefined || i.applicable_incoterms.includes(project.incoterm)),
  );
}

export function renderInsurancePanel(project: ProjectFile, state: InsurancePanelState): string {
  const matchingItem = findEditableInsuranceItem(project, state.currency);
  const calc = calculateMarineInsurance({
    cfr_or_cpt_amount: state.cfr_or_cpt_amount,
    currency: state.currency,
    markup_pct: state.markup_pct,
    base_rate_pct: state.base_rate_pct,
    extra_rate_pct: state.extra_rate_pct,
    clause: state.clause,
    current_project_insurance: matchingItem?.amount ?? null,
  });

  const cur = state.currency;
  const resultHtml = calc.error
    ? `<p class="banner error" role="alert">保费计算未完成：${escapeHtml(calc.error)}</p>`
    : `<div data-insurance-calc-result>
        <div class="kpi-strip">
          <div class="kpi-card">
            <span class="kpi-label">精确循环保费</span>
            <strong class="kpi-value">${dec(calc.premium)} ${escapeHtml(cur)}</strong>
            <span class="kpi-sub">较简化公式多 ${dec(calc.circular_difference)} ${escapeHtml(cur)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">投保金额（${escapeHtml(state.markup_pct)}% 保额）</span>
            <strong class="kpi-value">${dec(calc.insured_amount)} ${escapeHtml(cur)}</strong>
            <span class="kpi-sub">对应 CIF/CIP 价 ${dec(calc.cif_or_cip_price)} ${escapeHtml(cur)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">合并费率</span>
            <strong class="kpi-value">${dec(calc.combined_rate.times(100), 4)}%</strong>
            <span class="kpi-sub">${escapeHtml(calc.clause.en_name)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">与当前项目保费差额</span>
            <strong class="kpi-value">${
              calc.vs_current_delta !== null
                ? `${calc.vs_current_delta.gt(0) ? '+' : ''}${dec(calc.vs_current_delta)} ${escapeHtml(cur)}`
                : '无同币种固定保费项'
            }</strong>
            <span class="kpi-sub">${matchingItem ? `当前项目已录 ${dec(matchingItem.amount)} ${escapeHtml(cur)}` : '可手动核对或新增保险费'}</span>
          </div>
        </div>
        <div class="variance-drivers">
          <h4>ICC Incoterms® 2020 险别与循环保费推导</h4>
          <p class="hint"><strong>${escapeHtml(calc.clause.name)}</strong>：${escapeHtml(calc.clause.incoterms_note)}。${escapeHtml(calc.clause.coverage_summary)}</p>
          <ol class="insurance-steps">${calc.formula_steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
        </div>
        ${
          matchingItem
            ? `<div class="inline-actions"><button type="button" class="btn-secondary" data-action="apply-insurance-premium">按此精确保费（${dec(calc.premium)} ${escapeHtml(cur)}）更新当前保险费</button><span class="hint">点击后仅更新项目费用「${escapeHtml(matchingItem.cost_name)}」，可通过顶部“撤销”还原。</span></div>`
            : ''
        }
      </div>`;

  return `<details class="panel" data-evidence-section="insurance-calc">
    <summary><span class="panel-title">CIF / CIP 110% 加成循环保费核对器（ICC 2020 A5）</span></summary>
    <div class="panel-body">
      <p class="hint">依据 Incoterms® 2020 CIF（最低 ICC C 险）与 CIP（最低 ICC A 一切险）的 110% 默认投保规则，精确求解循环保费 <code>CIF = CFR ÷ (1 − k × r)</code>。仅作内部参考，不会自动篡改项目保费。</p>
      <div class="inline-actions">
        <button type="button" class="btn-secondary" data-action="insurance-sync-project">同步当前项目 CFR/CPT 基数</button>
      </div>
      <div class="negotiation-grid">
        <label>险别条款
          <select data-insurance-field="clause">
            ${(Object.values(INSURANCE_CLAUSES))
              .map((spec) => `<option value="${spec.level}"${state.clause === spec.level ? ' selected' : ''}>${escapeHtml(spec.name)}</option>`)
              .join('')}
          </select>
        </label>
        <label>CFR / CPT 基数（货值 + 主运费，${escapeHtml(state.currency)}）
          <input type="text" inputmode="decimal" data-insurance-field="cfr_or_cpt_amount" value="${escapeHtml(state.cfr_or_cpt_amount)}">
        </label>
        <label>投保加成比例（%，ICC 默认 110）
          <input type="text" inputmode="decimal" data-insurance-field="markup_pct" value="${escapeHtml(state.markup_pct)}">
        </label>
        <label>基本险费率（%，如 0.4 表示千分之四）
          <input type="text" inputmode="decimal" data-insurance-field="base_rate_pct" value="${escapeHtml(state.base_rate_pct)}">
        </label>
        <label>附加险费率（%，如战争/罢工险 0.05）
          <input type="text" inputmode="decimal" data-insurance-field="extra_rate_pct" value="${escapeHtml(state.extra_rate_pct)}">
        </label>
        <label>投保币种
          <input type="text" data-insurance-field="currency" value="${escapeHtml(state.currency)}" maxlength="6">
        </label>
      </div>
      ${resultHtml}
    </div>
  </details>`;
}
