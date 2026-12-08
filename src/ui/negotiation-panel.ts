import { INCOTERMS, type Incoterm } from '../domain/enums.js';
import { toScenario, toScenarios, toTrade, type ProjectFile } from '../data/project-file.js';
import type { AnalysisResult } from '../engine/analyze.js';
import type { Comparison } from '../engine/compare.js';
import {
  evaluateCounterOffer,
  runTwoWaySensitivity,
  type CounterOfferResult,
  type TwoWayCell,
  type TwoWaySensitivityResult,
} from '../engine/negotiation.js';
import { dec, escapeHtml } from './format.js';

const money = (v: Parameters<typeof dec>[0], currency: string): string => `${dec(v)} ${currency}`;
const pctText = (v: Parameters<typeof dec>[0]): string => `${dec(v)}%`;

export type TwoWayMetric = 'PROFIT' | 'MARGIN_PCT' | 'BUYER_PAYMENT';
export type TwoWayPreset = 'STANDARD' | 'FINE';

export interface NegotiationState {
  counter_quote: string;
  discount_pct: string;
  target_margin_pct: string;
  target_incoterm: '' | Incoterm;
  matrix_enabled: boolean;
  freight_cost_id: string;
  fx_target: string;
  matrix_preset: TwoWayPreset;
  matrix_metric: TwoWayMetric;
}

export const newNegotiationState = (): NegotiationState => ({
  counter_quote: '',
  discount_pct: '5',
  target_margin_pct: '15',
  target_incoterm: '',
  matrix_enabled: false,
  freight_cost_id: '',
  fx_target: '',
  matrix_preset: 'STANDARD',
  matrix_metric: 'PROFIT',
});

const MATRIX_PRESETS: Record<TwoWayPreset, { label: string; freight: string[]; fx: string[] }> = {
  STANDARD: {
    label: '标准 5×5（运费 ±10%，汇率 ±6%）',
    freight: ['-10', '-5', '0', '5', '10'],
    fx: ['-6', '-3', '0', '3', '6'],
  },
  FINE: {
    label: '精细 5×5（运费 ±20%，汇率 ±4%）',
    freight: ['-20', '-10', '0', '10', '20'],
    fx: ['-4', '-2', '0', '2', '4'],
  },
};

export function negotiationFreightOptions(project: ProjectFile): { value: string; label: string }[] {
  return project.items
    .filter(
      (item) =>
        (item.applicable_incoterms === undefined || item.applicable_incoterms.includes(project.incoterm)) &&
        ['MAIN_CARRIAGE', 'INLAND_TRANSPORT', 'DESTINATION_TRANSPORT'].includes(item.cost_category) &&
        !item.is_goods_value &&
        item.source !== 'DERIVED',
    )
    .map((item) => ({ value: item.cost_id, label: `${item.cost_name} · ${item.currency}` }));
}

export function negotiationFxOptions(project: ProjectFile): { value: string; label: string }[] {
  return project.fx_books.flatMap((book) =>
    Object.entries(book.rates)
      .filter(([pair]) => pair.split('/')[0] !== pair.split('/')[1])
      .map(([pair, rate]) => ({
        value: JSON.stringify([book.id, pair]),
        label: `${book.name} · ${book.type} · ${pair} = ${rate}`,
      })),
  );
}

function renderCounterOfferSummary(co: CounterOfferResult): string {
  if (co.error) {
    return `<p class="banner error" role="alert">谈判反推参数有误：${escapeHtml(co.error)}</p>`;
  }
  const cur = co.currency;
  const statusClass =
    co.below_breakeven === true
      ? 'negotiation-alert-danger'
      : co.required_cost_reduction !== null && co.required_cost_reduction.gt(0)
        ? 'negotiation-alert-warn'
        : 'negotiation-alert-ok';
  const statusText =
    co.counter_quote === null
      ? '输入客户还盘价或降价比例后，立即展示利润影响与底线反推。'
      : co.below_breakeven === true
        ? '警告：客户还盘价已跌破静态盈亏平衡线，按当前成本成交将直接亏损。'
        : co.required_cost_reduction !== null && co.required_cost_reduction.gt(0)
          ? `未达目标毛利率：若接受此还盘价，需将采购净价或卖方费用合计压降 ${money(co.required_cost_reduction, cur)}${co.required_reduction_vs_goods_pct !== null ? `（约占采购净价 ${pctText(co.required_reduction_vs_goods_pct)}）` : ''}。`
          : co.counter_profit !== null
            ? '还盘价仍满足当前目标毛利率要求，可结合账期与风险条款谈判。'
            : '当前方案存在待确认费用，暂无法确定绝对盈亏底线。';

  const cards = [
    {
      label: '当前基准报价',
      value: co.baseline_quote !== null ? money(co.baseline_quote, cur) : '未确定',
      sub: `基准毛利率 ${co.baseline_margin_pct !== null ? pctText(co.baseline_margin_pct) : '未知'}`,
    },
    {
      label: '客户还盘报价',
      value: co.counter_quote !== null ? money(co.counter_quote, cur) : '未输入',
      sub:
        co.quote_delta !== null
          ? `变动 ${co.quote_delta.gt(0) ? '+' : ''}${dec(co.quote_delta)}（${co.quote_delta_pct !== null ? `${co.quote_delta_pct.gt(0) ? '+' : ''}${pctText(co.quote_delta_pct)}` : '—'}）`
          : '填写还盘价或降价比例',
    },
    {
      label: '还盘后卖方净利',
      value: co.counter_profit !== null ? money(co.counter_profit, cur) : '待确认',
      sub: `还盘毛利率 ${co.counter_margin_pct !== null ? pctText(co.counter_margin_pct) : '未知'}`,
    },
    {
      label: '目标毛利报价底线',
      value: co.floor_quote_for_target_margin !== null ? money(co.floor_quote_for_target_margin, cur) : '待确认',
      sub: `盈亏平衡价 ${co.breakeven_quote !== null ? money(co.breakeven_quote, cur) : '未知'}`,
    },
  ];

  const termSwitchHtml = co.term_switch
    ? `<div class="negotiation-switch-box">
        <h4>跨术语谈判底牌：${co.term_switch.from_incoterm} → ${co.term_switch.to_incoterm}</h4>
        ${
          !co.term_switch.feasible
            ? `<p class="banner warn">目标术语 ${co.term_switch.to_incoterm} 当前不可行：${escapeHtml(co.term_switch.issues.join('；') || '请补齐对应术语下的费用与报价口径')}</p>`
            : `<dl class="kv">
                <dt>卖方承担净成本变化</dt>
                <dd>${co.term_switch.seller_cost_delta !== null ? `${co.term_switch.seller_cost_delta.gt(0) ? '+' : ''}${money(co.term_switch.seller_cost_delta, cur)}` : '待确认'}</dd>
                <dt>维持同等净利建议报价</dt>
                <dd><strong>${co.term_switch.quote_for_same_profit !== null ? money(co.term_switch.quote_for_same_profit, cur) : '待确认'}</strong></dd>
                <dt>守住目标毛利建议报价</dt>
                <dd><strong>${co.term_switch.quote_for_target_margin !== null ? money(co.term_switch.quote_for_target_margin, cur) : '待确认'}</strong></dd>
                <dt>${co.term_switch.to_incoterm} 现有报价 vs 同等净利底线</dt>
                <dd>${
                  co.term_switch.existing_vs_same_profit_delta !== null
                    ? `${co.term_switch.existing_vs_same_profit_delta.gt(0) ? '+' : ''}${money(co.term_switch.existing_vs_same_profit_delta, cur)}（现有报价 ${co.term_switch.target_existing_quote !== null ? money(co.term_switch.target_existing_quote, cur) : '—'}）`
                    : '未确定'
                }</dd>
              </dl>
              ${co.term_switch.issues.length ? `<p class="hint">目标术语核对事项：${escapeHtml(co.term_switch.issues.slice(0, 3).join('；'))}</p>` : ''}`
        }
      </div>`
    : '';

  return `<div class="negotiation-summary">
    <p class="negotiation-banner ${statusClass}">${escapeHtml(statusText)}</p>
    <div class="kpi-strip">${cards
      .map(
        (c) =>
          `<div class="kpi-card"><span class="kpi-label">${escapeHtml(c.label)}</span><strong class="kpi-value">${escapeHtml(c.value)}</strong><span class="kpi-sub">${escapeHtml(c.sub)}</span></div>`,
      )
      .join('')}</div>
    ${termSwitchHtml}
    ${co.notes.length ? `<p class="hint">${escapeHtml(co.notes.join(' '))}</p>` : ''}
  </div>`;
}

function heatCellClass(cell: TwoWayCell, metric: TwoWayMetric, baselineBuyerPayment: ReturnType<typeof dec> | null, baselineBuyerRaw: TwoWaySensitivityResult['baseline_buyer_payment']): string {
  if (!cell.feasible) return 'heat-cell heat-invalid';
  const base = cell.is_baseline ? ' heat-baseline' : '';
  if (metric === 'PROFIT') {
    if (cell.profit === null) return `heat-cell heat-unknown${base}`;
    if (cell.profit.lt(0)) return `heat-cell heat-loss${base}`;
    if (cell.margin_pct !== null && cell.margin_pct.lt(5)) return `heat-cell heat-thin${base}`;
    return `heat-cell heat-good${base}`;
  }
  if (metric === 'MARGIN_PCT') {
    if (cell.margin_pct === null) return `heat-cell heat-unknown${base}`;
    if (cell.margin_pct.lt(0)) return `heat-cell heat-loss${base}`;
    if (cell.margin_pct.lt(8)) return `heat-cell heat-thin${base}`;
    return `heat-cell heat-good${base}`;
  }
  // BUYER_PAYMENT
  void baselineBuyerPayment;
  if (cell.buyer_payment === null || baselineBuyerRaw === null) return `heat-cell heat-unknown${base}`;
  if (cell.buyer_payment.gt(baselineBuyerRaw.times('1.03'))) return `heat-cell heat-loss${base}`;
  if (cell.buyer_payment.lt(baselineBuyerRaw.times('0.97'))) return `heat-cell heat-good${base}`;
  return `heat-cell heat-thin${base}`;
}

function heatCellText(cell: TwoWayCell, metric: TwoWayMetric): string {
  if (!cell.feasible) return '不可行';
  if (metric === 'PROFIT') return cell.profit !== null ? dec(cell.profit) : '未知';
  if (metric === 'MARGIN_PCT') return cell.margin_pct !== null ? pctText(cell.margin_pct) : '未知';
  return cell.buyer_payment !== null ? dec(cell.buyer_payment) : '未知';
}

function renderTwoWayMatrix(matrix: TwoWaySensitivityResult, metric: TwoWayMetric): string {
  const metricName =
    metric === 'PROFIT'
      ? `卖方净利（${matrix.base_currency}）`
      : metric === 'MARGIN_PCT'
        ? '卖方销售毛利率（%）'
        : `买方含税落地总成本（${matrix.base_currency}）`;
  const baselineStr = matrix.baseline_buyer_payment ? dec(matrix.baseline_buyer_payment) : null;

  return `<div class="two-way-matrix" data-two-way-matrix>
    <p><strong>${escapeHtml(metricName)}</strong> · 纵轴：${escapeHtml(matrix.freight_label)}；横轴：${escapeHtml(matrix.fx_label)}</p>
    <div class="table-scroll">
      <table class="grid heatmap-table">
        <thead>
          <tr>
            <th>运费 \\ 汇率</th>
            ${matrix.fx_shifts.map((x) => `<th class="num">${x === '0' ? '0%（基准）' : `${Number(x) > 0 ? '+' : ''}${x}%`}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${matrix.cells
            .map(
              (row, rIdx) => `<tr>
                <th>${matrix.freight_shifts[rIdx] === '0' ? '0%（基准）' : `${Number(matrix.freight_shifts[rIdx]) > 0 ? '+' : ''}${matrix.freight_shifts[rIdx]}%`}</th>
                ${row
                  .map(
                    (cell) =>
                      `<td class="num ${heatCellClass(cell, metric, baselineStr, matrix.baseline_buyer_payment)}" title="${escapeHtml(
                        cell.error
                          ? cell.error
                          : `运费 ${cell.freight_shift}% / 汇率 ${cell.fx_shift}% · 报价 ${cell.quote ? dec(cell.quote) : '—'} · 利润 ${cell.profit ? dec(cell.profit) : '—'}`,
                      )}">${escapeHtml(heatCellText(cell, metric))}</td>`,
                  )
                  .join('')}
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
    <p class="hint">热力矩阵每格均调用主比较引擎独立重算（当前术语 ${matrix.incoterm}），不近似插值、不修改原项目文件。绿色代表较安全区间，黄色为薄利/警戒区，红色为亏损或买方成本显著攀升区。</p>
  </div>`;
}

export function renderNegotiationPanel(
  project: ProjectFile,
  result: AnalysisResult | null,
  comparison: Comparison | null,
  state: NegotiationState,
): string {
  if (!result) {
    return `<details class="panel" data-evidence-section="negotiation"><summary><span class="panel-title">谈判底牌 · 客户还盘反推与双因素热力矩阵</span></summary><div class="panel-body"><p class="hint">请先完成当前方案有效测算，再使用客户还盘反推与汇率×运价双因素矩阵。</p></div></details>`;
  }

  const counterOffer = evaluateCounterOffer(
    result,
    {
      counter_quote: state.counter_quote,
      discount_pct: state.discount_pct,
      target_margin_pct: state.target_margin_pct,
      target_incoterm: state.target_incoterm || null,
    },
    comparison,
  );

  const freightOpts = negotiationFreightOptions(project);
  const fxOpts = negotiationFxOptions(project);
  const activeFreightId =
    state.freight_cost_id && freightOpts.some((o) => o.value === state.freight_cost_id)
      ? state.freight_cost_id
      : (freightOpts[0]?.value ?? '');
  const activeFxTarget =
    state.fx_target && fxOpts.some((o) => o.value === state.fx_target)
      ? state.fx_target
      : (fxOpts[0]?.value ?? '');

  let matrixHtml = '<p class="hint">勾选下方开关或点击“生成双因素矩阵”，即可按真实引擎重算运费 × 汇率 25 格敏感性热力图。</p>';
  if (state.matrix_enabled) {
    if (!activeFreightId || !activeFxTarget) {
      matrixHtml = '<p class="banner warn">请确保项目内至少包含 1 笔运输费用与 1 行有效异币种汇率后再生成双因素矩阵。</p>';
    } else {
      try {
        const [fxBookId, fxPair] = JSON.parse(activeFxTarget) as [string, string];
        const preset = MATRIX_PRESETS[state.matrix_preset];
        const matrix = runTwoWaySensitivity(
          {
            trade: toTrade(project),
            template: toScenario(project),
            scenarios: toScenarios(project),
            anchor: project.anchor,
            incoterms: [project.incoterm],
            taxProfile: project.tax_profile,
            fxBooks: project.fx_books,
          },
          {
            freight_cost_id: activeFreightId,
            fx_book_id: fxBookId,
            fx_pair: fxPair,
            freight_shifts: preset.freight,
            fx_shifts: preset.fx,
          },
        );
        matrixHtml = renderTwoWayMatrix(matrix, state.matrix_metric);
      } catch (err) {
        matrixHtml = `<p class="banner error" role="alert">双因素矩阵未生成：${escapeHtml(err instanceof Error ? err.message : '参数无效')}</p>`;
      }
    }
  }

  return `<details class="panel" data-evidence-section="negotiation">
    <summary><span class="panel-title">谈判底牌 · 客户还盘反推与双因素热力矩阵</span></summary>
    <div class="panel-body">
      <p class="hint">面向内部商务谈判的实时反推沙盘：不修改原项目文件，也严禁带入客户公开报价导出。</p>
      <div class="negotiation-grid">
        <label>客户要求降价比例（%）
          <input type="text" inputmode="decimal" data-negotiation-field="discount_pct" value="${escapeHtml(state.discount_pct)}" placeholder="例如 5 表示压价 5%">
        </label>
        <label>或直接填客户还盘总价（${escapeHtml(result.base_currency)}，优先）
          <input type="text" inputmode="decimal" data-negotiation-field="counter_quote" value="${escapeHtml(state.counter_quote)}" placeholder="留空则按降价比例计算">
        </label>
        <label>目标销售毛利率（%）
          <input type="text" inputmode="decimal" data-negotiation-field="target_margin_pct" value="${escapeHtml(state.target_margin_pct)}" placeholder="例如 15">
        </label>
        <label>客户要求改换术语（可选）
          <select data-negotiation-field="target_incoterm">
            <option value="">不切换（保持 ${project.incoterm}）</option>
            ${INCOTERMS.filter((t) => t !== project.incoterm)
              .map((t) => `<option value="${t}"${state.target_incoterm === t ? ' selected' : ''}>改为 ${t}</option>`)
              .join('')}
          </select>
        </label>
      </div>
      ${renderCounterOfferSummary(counterOffer)}

      <hr class="section-divider">
      <div class="two-way-header">
        <h4>汇率 × 运价双因素敏感性热力矩阵</h4>
        <div class="inline-actions">
          <button type="button" class="btn-secondary" data-action="toggle-negotiation-matrix">${state.matrix_enabled ? '收起热力矩阵' : '生成 5×5 双因素热力矩阵'}</button>
        </div>
      </div>
      <div class="negotiation-grid">
        <label>运费维度
          <select data-negotiation-field="freight_cost_id">
            ${freightOpts.length ? freightOpts.map((o) => `<option value="${escapeHtml(o.value)}"${o.value === activeFreightId ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('') : '<option value="">无可用运输费用</option>'}
          </select>
        </label>
        <label>汇率维度
          <select data-negotiation-field="fx_target">
            ${fxOpts.length ? fxOpts.map((o) => `<option value="${escapeHtml(o.value)}"${o.value === activeFxTarget ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('') : '<option value="">无可用异币种汇率</option>'}
          </select>
        </label>
        <label>波动档位
          <select data-negotiation-field="matrix_preset">
            ${(Object.entries(MATRIX_PRESETS) as [TwoWayPreset, { label: string }][])
              .map(([k, v]) => `<option value="${k}"${state.matrix_preset === k ? ' selected' : ''}>${escapeHtml(v.label)}</option>`)
              .join('')}
          </select>
        </label>
        <label>热力展示指标
          <select data-negotiation-field="matrix_metric">
            <option value="PROFIT"${state.matrix_metric === 'PROFIT' ? ' selected' : ''}>卖方净利</option>
            <option value="MARGIN_PCT"${state.matrix_metric === 'MARGIN_PCT' ? ' selected' : ''}>卖方销售毛利率</option>
            <option value="BUYER_PAYMENT"${state.matrix_metric === 'BUYER_PAYMENT' ? ' selected' : ''}>买方含税落地成本</option>
          </select>
        </label>
      </div>
      ${matrixHtml}
    </div>
  </details>`;
}
