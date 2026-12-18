import type { ProjectFile } from '../data/project-file.js';
import {
  ALLOCATION_BASIS_LABELS,
  evaluateMultiSkuShipment,
  type AllocationBasis,
  type MultiSkuShipmentResult,
} from '../engine/multi-sku.js';
import { dec, escapeHtml } from './format.js';

const pctText = (v: Parameters<typeof dec>[0]): string => `${dec(v)}%`;

export interface MultiSkuLineDraft {
  sku_id: string;
  name: string;
  hs_code: string;
  quantity: string;
  unit: string;
  goods_value: string;
  gross_weight_kg: string;
  volume_cbm: string;
  duty_rate: string;
  vat_rate: string;
  consumption_tax_rate: string;
}

export interface MultiSkuState {
  trade_currency: string;
  customs_fx_rate: string;
  shared_freight: string;
  shared_insurance: string;
  shared_port_charges_cny: string;
  allocation_basis: AllocationBasis;
  lines: MultiSkuLineDraft[];
}

export function newMultiSkuState(project?: ProjectFile): MultiSkuState {
  const tradeCurrency = project?.goods.trade_value.currency ?? 'USD';
  const customsBook = project?.fx_books.find((b) => b.type === 'CUSTOMS') ?? project?.fx_books[0];
  const pairKey = `${tradeCurrency}/CNY`;
  const fxFromProject = customsBook?.rates[pairKey] ?? (tradeCurrency === 'CNY' ? '1' : '7.18');
  const firstFreight = project?.items.find((i) => i.cost_category === 'MAIN_CARRIAGE' && i.amount !== undefined);
  const firstIns = project?.items.find((i) => i.cost_category === 'INSURANCE' && i.amount !== undefined);
  const firstHs = project?.tax_profile.import.hsTable?.entries[0];
  const hsRateBasis = project?.tax_profile.import.hsTable?.basis ?? 'MFN';
  const firstDuty = firstHs?.duty_rates?.[hsRateBasis] ?? firstHs?.duty_rates?.MFN;

  return {
    trade_currency: tradeCurrency,
    customs_fx_rate: String(fxFromProject),
    shared_freight: firstFreight?.amount !== undefined ? String(firstFreight.amount) : '8000',
    shared_insurance: firstIns?.amount !== undefined ? String(firstIns.amount) : '300',
    shared_port_charges_cny: '4500',
    allocation_basis: 'BY_VALUE',
    lines: [
      {
        sku_id: 'SKU-1',
        name: project?.goods.name ? `${project.goods.name}（品目 A）` : '精密阀门组件（品目 A）',
        hs_code: firstHs?.code ?? project?.goods.tax_key ?? '8481.8090',
        quantity: '500',
        unit: project?.goods.unit ?? '台',
        goods_value: '60000',
        gross_weight_kg: '4200',
        volume_cbm: '14.5',
        duty_rate: firstDuty !== undefined ? String(firstDuty) : '0.07',
        vat_rate: firstHs?.vat_rate !== undefined ? String(firstHs.vat_rate) : String(project?.tax_profile.import.vatRate ?? '0.13'),
        consumption_tax_rate:
          firstHs?.consumption_tax_rate !== undefined
            ? String(firstHs.consumption_tax_rate)
            : String(project?.tax_profile.import.consumptionTax?.rate ?? '0'),
      },
      {
        sku_id: 'SKU-2',
        name: '配套密封件与备品（品目 B）',
        hs_code: '4016.9310',
        quantity: '2000',
        unit: '套',
        goods_value: '40000',
        gross_weight_kg: '1800',
        volume_cbm: '9.5',
        duty_rate: '0.10',
        vat_rate: '0.13',
        consumption_tax_rate: '0',
      },
    ],
  };
}

function renderMultiSkuResultTable(res: MultiSkuShipmentResult): string {
  const cur = res.trade_currency;
  return `<div class="multisku-results" data-multisku-results>
    <p class="hint"><strong>分摊口径：</strong>${escapeHtml(res.allocation_basis_label)} · <strong>海关计税汇率：</strong>1 ${escapeHtml(cur)} = ${escapeHtml(res.customs_fx_rate.toString())} CNY。${escapeHtml(res.reconciliation_note)}</p>
    <div class="table-scroll">
      <table class="grid stackable wide-stackable">
        <thead>
          <tr>
            <th>品目 / HS</th>
            <th class="num">分摊占比</th>
            <th class="num">货值（${escapeHtml(cur)}）</th>
            <th class="num">分摊运费</th>
            <th class="num">分摊保费</th>
            <th class="num">完税价格（CNY）</th>
            <th class="num">关税（CNY）</th>
            <th class="num">消费税（CNY）</th>
            <th class="num">进口增值税（CNY）</th>
            <th class="num">综合有效税率</th>
            <th class="num">含税落地成本（CNY）</th>
            <th class="num">单位落地成本（CNY）</th>
          </tr>
        </thead>
        <tbody>
          ${res.lines
            .map(
              (line) => `<tr>
                <td><strong>${escapeHtml(line.name)}</strong><br><small>${escapeHtml(line.hs_code)} · ${dec(line.quantity)} ${escapeHtml(line.unit)}</small></td>
                <td data-label="分摊占比" class="num">${pctText(line.share_pct)}</td>
                <td data-label="货值" class="num">${dec(line.goods_value)}</td>
                <td data-label="分摊运费" class="num">${dec(line.allocated_freight)}</td>
                <td data-label="分摊保费" class="num">${dec(line.allocated_insurance)}</td>
                <td data-label="完税价格" class="num">${dec(line.dutiable_value_cny)}</td>
                <td data-label="关税" class="num">${dec(line.duty_cny)}</td>
                <td data-label="消费税" class="num">${dec(line.consumption_tax_cny)}</td>
                <td data-label="增值税" class="num">${dec(line.vat_cny)}</td>
                <td data-label="有效税率" class="num">${line.effective_tax_rate_pct !== null ? pctText(line.effective_tax_rate_pct) : '—'}</td>
                <td data-label="落地总成本" class="num"><strong>${dec(line.landed_cost_cny)}</strong></td>
                <td data-label="单位落地成本" class="num">${line.unit_landed_cost_cny !== null ? `${dec(line.unit_landed_cost_cny)} / ${escapeHtml(line.unit)}` : '—'}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
        <tfoot>
          <tr>
            <th class="term">整票合计（${res.lines.length} 品目）</th>
            <td data-label="分摊占比" class="num"><strong>100.00%</strong></td>
            <td data-label="货值" class="num"><strong>${dec(res.totals.goods_value)}</strong></td>
            <td data-label="分摊运费" class="num"><strong>${dec(res.totals.shared_freight)}</strong></td>
            <td data-label="分摊保费" class="num"><strong>${dec(res.totals.shared_insurance)}</strong></td>
            <td data-label="完税价格" class="num"><strong>${dec(res.totals.dutiable_value_cny)}</strong></td>
            <td data-label="关税" class="num"><strong>${dec(res.totals.duty_cny)}</strong></td>
            <td data-label="消费税" class="num"><strong>${dec(res.totals.consumption_tax_cny)}</strong></td>
            <td data-label="增值税" class="num"><strong>${dec(res.totals.vat_cny)}</strong></td>
            <td data-label="有效税率" class="num"><strong>${res.totals.effective_tax_rate_pct !== null ? pctText(res.totals.effective_tax_rate_pct) : '—'}</strong></td>
            <td data-label="落地总成本" class="num"><strong>${dec(res.totals.landed_cost_cny)}</strong></td>
            <td data-label="港杂备注" class="num">含港杂 ${dec(res.totals.shared_port_charges_cny)} CNY</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>`;
}

export function renderMultiSkuPanel(state: MultiSkuState): string {
  let resultHtml = '';
  try {
    const evaluated = evaluateMultiSkuShipment({
      trade_currency: state.trade_currency,
      customs_fx_rate: state.customs_fx_rate,
      shared_freight: state.shared_freight,
      shared_insurance: state.shared_insurance,
      shared_port_charges_cny: state.shared_port_charges_cny,
      allocation_basis: state.allocation_basis,
      lines: state.lines,
    });
    resultHtml = renderMultiSkuResultTable(evaluated);
  } catch (err) {
    resultHtml = `<p class="banner error" role="alert">多商品分摊未完成：${escapeHtml(err instanceof Error ? err.message : '输入有误')}</p>`;
  }

  return `<details class="panel" data-evidence-section="multi-sku">
    <summary><span class="panel-title">多商品一票（Multi-SKU）· 运保费显式分摊与逐品目计税</span></summary>
    <div class="panel-body">
      <p class="hint">用于一票进口包含多个 HS 编码、不同关税/增值税率并共用海运费与保费的场景。本工作区独立测算，不覆盖主单品目项目 JSON，不进入客户公开导出。税率请填小数（如 13% 填 0.13）。</p>
      <div class="inline-actions">
        <button type="button" class="btn-secondary" data-action="multisku-seed-project">按当前项目参数初始化两品目</button>
        <button type="button" class="btn-secondary" data-action="multisku-add-line">+ 新增品目行</button>
      </div>
      <div class="negotiation-grid">
        <label>显式分摊口径
          <select data-multisku-field="allocation_basis">
            ${(Object.entries(ALLOCATION_BASIS_LABELS) as [AllocationBasis, string][])
              .map(([k, label]) => `<option value="${k}"${state.allocation_basis === k ? ' selected' : ''}>${escapeHtml(label)}</option>`)
              .join('')}
          </select>
        </label>
        <label>交易币种
          <input type="text" data-multisku-field="trade_currency" value="${escapeHtml(state.trade_currency)}" maxlength="6">
        </label>
        <label>海关计税汇率（1 交易币 = ? CNY）
          <input type="text" inputmode="decimal" data-multisku-field="customs_fx_rate" value="${escapeHtml(state.customs_fx_rate)}">
        </label>
        <label>共同国际主运费（${escapeHtml(state.trade_currency)}）
          <input type="text" inputmode="decimal" data-multisku-field="shared_freight" value="${escapeHtml(state.shared_freight)}">
        </label>
        <label>共同运输保险费（${escapeHtml(state.trade_currency)}）
          <input type="text" inputmode="decimal" data-multisku-field="shared_insurance" value="${escapeHtml(state.shared_insurance)}">
        </label>
        <label>共同目的港杂/清关费（CNY）
          <input type="text" inputmode="decimal" data-multisku-field="shared_port_charges_cny" value="${escapeHtml(state.shared_port_charges_cny)}">
        </label>
      </div>

      <div class="table-scroll">
        <table class="grid multisku-input-table">
          <thead>
            <tr>
              <th>品目名称</th>
              <th>HS 编码</th>
              <th>数量</th>
              <th>货值（${escapeHtml(state.trade_currency)}）</th>
              <th>毛重（kg）</th>
              <th>体积（m³）</th>
              <th>关税率</th>
              <th>增值税率</th>
              <th>消费税率</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${state.lines
              .map(
                (line, idx) => `<tr>
                  <td data-label="品目名称"><input type="text" data-multisku-field="line_name" data-multisku-index="${idx}" value="${escapeHtml(line.name)}"></td>
                  <td data-label="HS 编码"><input type="text" data-multisku-field="line_hs" data-multisku-index="${idx}" value="${escapeHtml(line.hs_code)}"></td>
                  <td data-label="数量"><input type="text" inputmode="decimal" data-multisku-field="line_qty" data-multisku-index="${idx}" value="${escapeHtml(line.quantity)}"></td>
                  <td data-label="货值 (${escapeHtml(state.trade_currency)})"><input type="text" inputmode="decimal" data-multisku-field="line_value" data-multisku-index="${idx}" value="${escapeHtml(line.goods_value)}"></td>
                  <td data-label="毛重 (kg)"><input type="text" inputmode="decimal" data-multisku-field="line_weight" data-multisku-index="${idx}" value="${escapeHtml(line.gross_weight_kg)}"></td>
                  <td data-label="体积 (m³)"><input type="text" inputmode="decimal" data-multisku-field="line_volume" data-multisku-index="${idx}" value="${escapeHtml(line.volume_cbm)}"></td>
                  <td data-label="关税率"><input type="text" inputmode="decimal" data-multisku-field="line_duty" data-multisku-index="${idx}" value="${escapeHtml(line.duty_rate)}"></td>
                  <td data-label="增值税率"><input type="text" inputmode="decimal" data-multisku-field="line_vat" data-multisku-index="${idx}" value="${escapeHtml(line.vat_rate)}"></td>
                  <td data-label="消费税率"><input type="text" inputmode="decimal" data-multisku-field="line_consumption" data-multisku-index="${idx}" value="${escapeHtml(line.consumption_tax_rate)}"></td>
                  <td data-label="操作">${state.lines.length > 1 ? `<button type="button" class="btn-danger" data-action="multisku-remove-line" data-multisku-index="${idx}">删</button>` : '<span class="hint">—</span>'}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
      ${resultHtml}
    </div>
  </details>`;
}
