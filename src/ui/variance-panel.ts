import type { ProjectFile } from '../data/project-file.js';
import type { AnalysisResult } from '../engine/analyze.js';
import { evaluateVarianceReview, type VarianceLine } from '../engine/variance-review.js';
import { dec, escapeHtml } from './format.js';

const money = (v: Parameters<typeof dec>[0], currency: string): string => `${dec(v)} ${currency}`;
const pctText = (v: Parameters<typeof dec>[0]): string => `${dec(v)}%`;

export interface VarianceState {
  actual_quote: string;
  actual_freight: string;
  actual_insurance: string;
  actual_port_and_local: string;
  actual_import_tax: string;
  actual_fx_rate: string;
}

export const newVarianceState = (): VarianceState => ({
  actual_quote: '',
  actual_freight: '',
  actual_insurance: '',
  actual_port_and_local: '',
  actual_import_tax: '',
  actual_fx_rate: '',
});

function pickPlannedFx(project: ProjectFile): { pair: string; rate: string } | null {
  const commercial = project.fx_books.find((b) => b.type !== 'CUSTOMS') ?? project.fx_books[0];
  if (!commercial) return null;
  const entry = Object.entries(commercial.rates).find(([pair]) => pair.split('/')[0] !== pair.split('/')[1]);
  return entry ? { pair: entry[0], rate: String(entry[1]) } : null;
}

function directionBadge(line: VarianceLine): string {
  if (line.direction === 'UNRECORDED') return '<span class="pill-muted">未录入实付</span>';
  if (line.direction === 'ON_PLAN') return '<span class="pill-ok">与测算一致</span>';
  if (line.direction === 'UNFAVORABLE') return '<span class="pill-danger">超支</span>';
  return '<span class="pill-good">节约</span>';
}

export function renderVariancePanel(
  project: ProjectFile,
  result: AnalysisResult | null,
  state: VarianceState,
): string {
  if (!result) {
    return `<details class="panel" data-evidence-section="variance-review"><summary><span class="panel-title">实付对账复盘 · 测算基准 vs 实际偏差归因</span></summary><div class="panel-body"><p class="hint">请先完成当前方案测算，再录入货代账单与报关实缴税款进行偏差复盘。</p></div></details>`;
  }

  const plannedFx = pickPlannedFx(project);
  const review = evaluateVarianceReview(result, {
    actual_quote: state.actual_quote,
    actual_freight: state.actual_freight,
    actual_insurance: state.actual_insurance,
    actual_port_and_local: state.actual_port_and_local,
    actual_import_tax: state.actual_import_tax,
    actual_fx_rate: state.actual_fx_rate,
    planned_fx_rate: plannedFx?.rate ?? null,
    fx_pair_label: plannedFx?.pair ?? '商业汇率',
  });

  const cur = result.base_currency;
  const bodyHtml = review.error
    ? `<p class="banner error" role="alert">实付对账输入有误：${escapeHtml(review.error)}</p>`
    : `<div data-variance-results>
        <div class="kpi-strip">
          <div class="kpi-card">
            <span class="kpi-label">已对账科目覆盖</span>
            <strong class="kpi-value">${review.recorded_count} / ${review.total_categories} 项</strong>
            <span class="kpi-sub">未录入项保持空值，不补零</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">已录入项测算合计</span>
            <strong class="kpi-value">${review.recorded_plan_subtotal !== null ? money(review.recorded_plan_subtotal, cur) : '待录入'}</strong>
            <span class="kpi-sub">对应同口径基准金额</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">已录入项实际合计</span>
            <strong class="kpi-value">${review.recorded_actual_subtotal !== null ? money(review.recorded_actual_subtotal, cur) : '待录入'}</strong>
            <span class="kpi-sub">按实付单据汇总</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">净偏差（实际 − 测算）</span>
            <strong class="kpi-value">${
              review.recorded_net_variance !== null
                ? `${review.recorded_net_variance.gt(0) ? '+' : ''}${money(review.recorded_net_variance, cur)}`
                : '待录入'
            }</strong>
            <span class="kpi-sub">${
              review.recorded_net_variance === null
                ? '录入任意实付项即算'
                : review.recorded_net_variance.gt(0)
                  ? '整体高于原测算（净超支）'
                  : review.recorded_net_variance.lt(0)
                    ? '整体低于原测算（净节约）'
                    : '与测算基准完全一致'
            }</span>
          </div>
        </div>

        <div class="table-scroll">
          <table class="grid stackable">
            <thead>
              <tr>
                <th>对账科目</th>
                <th class="num">测算基准（${escapeHtml(cur)}）</th>
                <th class="num">实际发生（${escapeHtml(cur)}）</th>
                <th class="num">偏差额</th>
                <th class="num">偏差率</th>
                <th class="num">占总绝对偏差</th>
                <th>归因状态</th>
              </tr>
            </thead>
            <tbody>
              ${review.lines
                .map(
                  (line) => `<tr>
                    <td><strong>${escapeHtml(line.label)}</strong><br><small>${escapeHtml(line.note)}</small></td>
                    <td data-label="测算基准" class="num">${line.plan !== null ? dec(line.plan) : '不适用/未知'}</td>
                    <td data-label="实际发生" class="num">${line.actual !== null ? dec(line.actual) : '—'}</td>
                    <td data-label="偏差额" class="num">${line.variance !== null ? `${line.variance.gt(0) ? '+' : ''}${dec(line.variance)}` : '—'}</td>
                    <td data-label="偏差率" class="num">${line.variance_pct !== null ? `${line.variance_pct.gt(0) ? '+' : ''}${pctText(line.variance_pct)}` : '—'}</td>
                    <td data-label="占比" class="num">${line.share_of_abs_variance_pct !== null ? pctText(line.share_of_abs_variance_pct) : '—'}</td>
                    <td data-label="状态">${directionBadge(line)}</td>
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>

        ${
          review.top_drivers.length
            ? `<div class="variance-drivers"><h4>主要偏差归因</h4><ul>${review.top_drivers.map((dText) => `<li>${escapeHtml(dText)}</li>`).join('')}</ul></div>`
            : '<p class="hint">在上方录入实际货代账单、海关缴款书或结汇汇率后，系统会自动排序主要偏差来源。</p>'
        }
      </div>`;

  return `<details class="panel" data-evidence-section="variance-review">
    <summary><span class="panel-title">实付对账复盘 · 测算基准 vs 实际偏差归因</span></summary>
    <div class="panel-body">
      <p class="hint">将实际发票、货代账单与海关税款缴款书金额（折算为基准币种 ${escapeHtml(cur)}）与当前测算基准逐项对照。未发生或未核实的科目请保持留空，绝不按零统计。</p>
      <div class="inline-actions">
        <button type="button" class="btn-secondary" data-action="variance-fill-sample">填入模拟偏差示例</button>
        <button type="button" class="btn-secondary" data-action="variance-clear">清空实付输入</button>
      </div>
      <div class="negotiation-grid">
        <label>实际合同金额（${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" data-variance-field="actual_quote" value="${escapeHtml(state.actual_quote)}" placeholder="留空表示未对账">
        </label>
        <label>实付国际主运费（${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" data-variance-field="actual_freight" value="${escapeHtml(state.actual_freight)}" placeholder="留空表示未对账">
        </label>
        <label>实付国际运输保险费（${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" data-variance-field="actual_insurance" value="${escapeHtml(state.actual_insurance)}" placeholder="留空表示未对账">
        </label>
        <label>实付港杂/查验/滞箱等杂费（${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" data-variance-field="actual_port_and_local" value="${escapeHtml(state.actual_port_and_local)}" placeholder="留空表示未对账">
        </label>
        <label>报关实缴进口税费合计（${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" data-variance-field="actual_import_tax" value="${escapeHtml(state.actual_import_tax)}" placeholder="留空表示未对账">
        </label>
        <label>实际结汇/购汇汇率${plannedFx ? `（基准 ${escapeHtml(plannedFx.pair)} = ${escapeHtml(plannedFx.rate)}）` : ''}
          <input type="text" inputmode="decimal" data-variance-field="actual_fx_rate" value="${escapeHtml(state.actual_fx_rate)}" placeholder="可选，用于汇率波动归因">
        </label>
      </div>
      ${bodyHtml}
    </div>
  </details>`;
}
