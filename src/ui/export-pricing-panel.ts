import { d } from '../domain/decimal.js';
import type { CurrencyCode } from '../domain/enums.js';
import type { ProjectFile } from '../data/project-file.js';
import {
  buildExportOfferText,
  computeExportQuotation,
  EXPORT_QUOTE_TERMS,
  isExportQuoteTerm,
  type ExportPricingInput,
  type ExportPricingResult,
  type ExportQuoteTerm,
  type OfferLanguage,
  type PurchasePriceBasis,
  type ShippingModeOption,
} from '../engine/export-pricing.js';
import { dec, escapeHtml } from './format.js';

export interface ExportPricingPanelState {
  input: ExportPricingInput;
  selected_term: ExportQuoteTerm;
  offer_lang: OfferLanguage;
  notice: string | null;
}

export function defaultExportPricingInput(): ExportPricingInput {
  return {
    product_name: '全棉针织女式T恤衫 / Cotton Women T-Shirt',
    specification: '20 PCS/CARTON, 100% Cotton, Export Standard Carton',
    unit_label: 'PCS',
    quantity: '15000',
    pcs_per_carton: '20',
    carton_length_cm: '55',
    carton_width_cm: '40',
    carton_height_cm: '35',
    carton_gross_weight_kg: '12.5',
    purchase_price_cny: '800',
    purchase_basis: 'PER_CARTON',
    has_vat_invoice: true,
    entity_type: 'TRADING',
    vat_rate_pct: '13',
    rebate_rate_pct: '13',
    rebate_lag_days: '60',
    funding_rate_pct: '4.5',
    shipping_mode: 'FCL_40HQ',
    domestic_costs_cny: '12800',
    intl_freight_amount: '3800',
    intl_freight_currency: 'USD',
    dest_ddp_costs_cny: '26000',
    insurance_markup_pct: '110',
    insurance_rate_pct: '0.3',
    bank_fee_pct: '0.25',
    bank_fee_fixed_cny: '1500',
    commission_pct: '0',
    quote_currency: 'USD',
    fx_rate: '7.15',
    target_margin_pct: '18',
    named_place: 'TORONTO PORT',
    payment_terms: 'Irrevocable L/C at sight (or 30% T/T deposit, 70% against B/L copy)',
    shipment_terms: 'Within 25 days after receipt of L/C / deposit',
    validity_terms: 'Valid for 15 days from quotation date',
    seller_name: '',
    buyer_name: '',
  };
}

function pctFromRate(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim();
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return fallback;
  try {
    return d(s).times(100).toDecimalPlaces(2).toString();
  } catch {
    return fallback;
  }
}

export function seedExportPricingFromProject(project?: ProjectFile): ExportPricingPanelState {
  const base = defaultExportPricingInput();
  if (!project) {
    return {
      input: base,
      selected_term: 'CIF',
      offer_lang: 'bilingual',
      notice: null,
    };
  }
  const quoteCur: CurrencyCode = project.quote.currency === 'CNY' ? 'USD' : project.quote.currency;
  // 查找商业/合同汇率
  let fxRate = base.fx_rate;
  for (const book of project.fx_books) {
    if (book.type === 'CUSTOMS') continue;
    const hit = book.rates[`${quoteCur}/CNY`];
    if (hit !== undefined && String(hit).trim()) {
      fxRate = String(hit).trim();
      break;
    }
  }
  const qtyText = String(project.goods.quantity ?? '').trim();
  const qtyValid = /^\d+(\.\d+)?$/.test(qtyText) && d(qtyText).gt(0);
  const costText = String(project.goods.seller_goods_cost.amount ?? '').trim();
  const costValid = /^\d+(\.\d+)?$/.test(costText) && d(costText).gt(0);

  let purchasePrice = base.purchase_price_cny;
  let purchaseBasis: PurchasePriceBasis = base.purchase_basis;
  if (qtyValid && costValid && project.goods.seller_goods_cost.currency === 'CNY') {
    purchasePrice = d(costText).div(d(qtyText)).toDecimalPlaces(4).toString();
    purchaseBasis = 'PER_UNIT';
  }

  // 汇总主运费与国内费用（仅取项目已有用户项）
  let domesticCny = d(0);
  let freightForeign = d(0);
  let foundFreight = false;
  const fxNum = d(fxRate);
  for (const item of project.items) {
    if (item.source !== 'USER' || item.is_goods_value || item.contained_in_cost_id !== undefined) continue;
    const raw = String(item.amount ?? '').trim();
    if (!/^\d+(\.\d+)?$/.test(raw)) continue;
    const amt = d(raw);
    if (item.cost_category === 'MAIN_CARRIAGE') {
      freightForeign = freightForeign.plus(item.currency === 'CNY' ? amt.div(fxNum) : amt);
      foundFreight = true;
    } else if (
      ['INLAND_TRANSPORT', 'EXPORT_CLEARANCE', 'ORIGIN_TERMINAL', 'GOODS_AND_PACKING'].includes(
        item.cost_category,
      ) &&
      ['SELLER_PREMISES', 'INLAND_TRANSPORT', 'EXPORT_CLEARANCE', 'ORIGIN_TERMINAL', 'CARRIER_HANDOVER'].includes(item.trade_node)
    ) {
      domesticCny = domesticCny.plus(item.currency === 'CNY' ? amt : amt.times(fxNum));
    }
  }

  const rebate = project.tax_profile.export.rebate;
  const selectedTerm: ExportQuoteTerm = isExportQuoteTerm(project.incoterm) ? project.incoterm : 'CIF';

  return {
    input: {
      ...base,
      product_name: project.goods.name.trim() || base.product_name,
      unit_label: project.goods.unit.trim() || base.unit_label,
      quantity: qtyValid ? qtyText : base.quantity,
      purchase_price_cny: purchasePrice,
      purchase_basis: purchaseBasis,
      entity_type: rebate.entityType,
      vat_rate_pct: pctFromRate(rebate.vatRates.fallback, String(base.vat_rate_pct)),
      rebate_rate_pct: pctFromRate(rebate.rebateRates.fallback, String(base.rebate_rate_pct)),
      rebate_lag_days: rebate.rebateLagDays !== undefined ? String(rebate.rebateLagDays) : String(base.rebate_lag_days),
      funding_rate_pct: pctFromRate(rebate.sellerFundingRate, String(base.funding_rate_pct)),
      domestic_costs_cny: domesticCny.gt(0) ? domesticCny.toDecimalPlaces(2).toString() : base.domestic_costs_cny,
      intl_freight_amount: foundFreight ? freightForeign.toDecimalPlaces(2).toString() : base.intl_freight_amount,
      intl_freight_currency: quoteCur,
      quote_currency: quoteCur,
      fx_rate: fxRate,
      named_place: project.quote.named_place?.trim() || base.named_place,
    },
    selected_term: selectedTerm,
    offer_lang: 'bilingual',
    notice: null,
  };
}

export function applyExportPricingField(
  state: ExportPricingPanelState,
  field: string,
  value: string,
  checked?: boolean,
): void {
  state.notice = null;
  if (field === 'selected_term') {
    if ((EXPORT_QUOTE_TERMS as readonly string[]).includes(value)) {
      state.selected_term = value as ExportQuoteTerm;
    }
    return;
  }
  if (field === 'offer_lang') {
    if (value === 'en' || value === 'bilingual') state.offer_lang = value;
    return;
  }
  if (field === 'has_vat_invoice') {
    state.input.has_vat_invoice = checked ?? value === 'true';
    return;
  }
  if (field === 'purchase_basis') {
    if (value === 'PER_UNIT' || value === 'PER_CARTON') state.input.purchase_basis = value;
    return;
  }
  if (field === 'entity_type') {
    if (value === 'TRADING' || value === 'MANUFACTURER') state.input.entity_type = value;
    return;
  }
  if (field === 'shipping_mode') {
    if (['FCL_20GP', 'FCL_40GP', 'FCL_40HQ', 'LCL', 'AIR'].includes(value)) {
      state.input.shipping_mode = value as ShippingModeOption;
    }
    return;
  }
  if (field === 'quote_currency' || field === 'intl_freight_currency') {
    if (['USD', 'EUR', 'GBP', 'JPY', 'HKD', 'CNY'].includes(value)) {
      state.input[field] = value as CurrencyCode;
    }
    return;
  }
  const textFields = [
    'product_name',
    'specification',
    'unit_label',
    'quantity',
    'pcs_per_carton',
    'carton_length_cm',
    'carton_width_cm',
    'carton_height_cm',
    'carton_gross_weight_kg',
    'purchase_price_cny',
    'vat_rate_pct',
    'rebate_rate_pct',
    'rebate_lag_days',
    'funding_rate_pct',
    'domestic_costs_cny',
    'intl_freight_amount',
    'dest_ddp_costs_cny',
    'insurance_markup_pct',
    'insurance_rate_pct',
    'bank_fee_pct',
    'bank_fee_fixed_cny',
    'commission_pct',
    'fx_rate',
    'target_margin_pct',
    'named_place',
    'payment_terms',
    'shipment_terms',
    'validity_terms',
    'seller_name',
    'buyer_name',
  ] as const;
  if ((textFields as readonly string[]).includes(field)) {
    const key = field as (typeof textFields)[number];
    state.input[key] = value;
  }
}

function renderPackingStrip(result: ExportPricingResult, unitLabel: string): string {
  const p = result.packing;
  const hq = p.containers.find((c) => c.code === 'FCL_40HQ');
  const gp20 = p.containers.find((c) => c.code === 'FCL_20GP');
  return `
    <div class="kpi-strip">
      <div class="kpi-cell">
        <span>总箱数 / 总数量</span>
        <strong>${p.total_cartons.toFixed()} 箱</strong>
        <small>${p.quantity.toFixed()} ${escapeHtml(unitLabel || 'PCS')}（${p.pcs_per_carton.toFixed()} / 箱）</small>
      </div>
      <div class="kpi-cell">
        <span>总体积 / 总毛重</span>
        <strong>${p.total_cbm.toFixed(2)} CBM</strong>
        <small>毛重 ${p.total_gross_weight_kg.toFixed(1)} kg · 空运计费重 ${p.air_chargeable_weight_kg.toFixed(1)} kg</small>
      </div>
      <div class="kpi-cell">
        <span>整柜参考装量</span>
        <strong>${gp20 ? `${gp20.count}×20GP` : '—'} / ${hq ? `${hq.count}×40HQ` : '—'}</strong>
        <small>40HQ 容积 ${hq ? `${hq.volume_util_pct.toFixed(1)}%` : '—'} · 载重 ${hq ? `${hq.weight_util_pct.toFixed(1)}%` : '—'}</small>
      </div>
      <div class="kpi-cell">
        <span>采购总成本（CNY）</span>
        <strong>${dec(result.purchase_total_cny)}</strong>
        <small>折合 ${result.purchase_unit_cny.toFixed(2)} CNY/${escapeHtml(unitLabel || 'PCS')} · 有效退税 ${result.effective_rebate_rate_pct.toFixed(1)}%</small>
      </div>
    </div>
    <p class="hint block">${escapeHtml(p.recommended_note)}</p>`;
}

export function renderExportPricingPanel(state: ExportPricingPanelState): string {
  const inp = state.input;
  const result = computeExportQuotation(inp);
  const selectedRow = result.rows.find((r) => r.incoterm === state.selected_term) ?? result.rows[0] ?? null;
  const offerText = selectedRow ? buildExportOfferText(inp, selectedRow, result.packing, state.offer_lang) : '';
  const cur = inp.quote_currency;
  const unit = inp.unit_label.trim() || 'PCS';

  const currOptions = (selected: CurrencyCode) =>
    (['USD', 'EUR', 'GBP', 'JPY', 'HKD', 'CNY'] as const)
      .map((c) => `<option value="${c}"${c === selected ? ' selected' : ''}>${c}</option>`)
      .join('');

  return `<details class="panel workbench-panel" data-evidence-section="export-pricing">
    <summary><span class="panel-title">中国出口正向报价与装柜核价（退税 · 换汇成本 · 发盘单）</span><span class="hint">箱规装柜 · 目标毛利一键反推 7 术语外币报价 · 中英发盘文案</span></summary>
    <div class="panel-body">
      <p class="hint block">面向中国出口业务员日常报价：输入工厂含税/不含税采购价、箱规尺寸、国内港杂、海空运保、退税率与目标毛利率，按 <code>decimal.js</code> 闭式精确求解 EXW / FCA / FOB / CFR / CIF / CIP / DDP 建议报价、110% 循环保费与出口换汇成本。仅测算，点击按钮后才同步写入主工作台。</p>

      <div class="panel-actions" style="margin:0 0 12px">
        <button type="button" class="small" data-action="export-pricing-seed">从当前项目载入货量、汇率与费用</button>
        <button type="button" class="primary small" data-action="export-pricing-apply"${selectedRow ? '' : ' disabled'}>将所选 ${escapeHtml(state.selected_term)} 报价与退税同步到主工作台</button>
      </div>
      ${state.notice ? `<p class="banner info" role="status">${escapeHtml(state.notice)}</p>` : ''}

      <h3 class="panel-heading">1. 采购成本、退税口径与箱规装柜</h3>
      <div class="field-grid">
        <label class="field">商品名称（公开发盘用）
          <input type="text" value="${escapeHtml(inp.product_name)}" data-export-pricing-field="product_name" />
        </label>
        <label class="field">规格与包装描述
          <input type="text" value="${escapeHtml(inp.specification)}" data-export-pricing-field="specification" />
        </label>
        <label class="field">订购总数量
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.quantity))}" data-export-pricing-field="quantity" />
        </label>
        <label class="field">销售计量单位
          <input type="text" value="${escapeHtml(inp.unit_label)}" data-export-pricing-field="unit_label" placeholder="PCS" />
        </label>
        <label class="field">每箱件数（PCS/CTN）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.pcs_per_carton))}" data-export-pricing-field="pcs_per_carton" />
        </label>
        <label class="field">工厂采购单价（CNY）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.purchase_price_cny))}" data-export-pricing-field="purchase_price_cny" />
        </label>
        <label class="field">采购计价基准
          <select data-export-pricing-field="purchase_basis">
            <option value="PER_UNIT"${inp.purchase_basis === 'PER_UNIT' ? ' selected' : ''}>按件（CNY / 件）</option>
            <option value="PER_CARTON"${inp.purchase_basis === 'PER_CARTON' ? ' selected' : ''}>按箱（CNY / 箱）</option>
          </select>
        </label>
        <label class="field">出口主体退税方式
          <select data-export-pricing-field="entity_type">
            <option value="TRADING"${inp.entity_type === 'TRADING' ? ' selected' : ''}>外贸企业（免退税）</option>
            <option value="MANUFACTURER"${inp.entity_type === 'MANUFACTURER' ? ' selected' : ''}>生产企业（免抵退税）</option>
          </select>
        </label>
        <label class="field">已取得合法增值税专用发票
          <input type="checkbox"${inp.has_vat_invoice ? ' checked' : ''} data-export-pricing-field="has_vat_invoice" />
        </label>
        <label class="field">增值税征税率（%）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.vat_rate_pct))}" data-export-pricing-field="vat_rate_pct" />
        </label>
        <label class="field">出口退税率（%）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.rebate_rate_pct))}" data-export-pricing-field="rebate_rate_pct" />
        </label>
        <label class="field">退税账期（天） / 年资金率（%）
          <div style="display:flex;gap:6px">
            <input type="text" inputmode="numeric" value="${escapeHtml(String(inp.rebate_lag_days))}" data-export-pricing-field="rebate_lag_days" placeholder="天" />
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.funding_rate_pct))}" data-export-pricing-field="funding_rate_pct" placeholder="%" />
          </div>
        </label>
        <label class="field">外箱长 × 宽 × 高（cm）
          <div style="display:flex;gap:4px">
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.carton_length_cm))}" data-export-pricing-field="carton_length_cm" placeholder="长" />
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.carton_width_cm))}" data-export-pricing-field="carton_width_cm" placeholder="宽" />
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.carton_height_cm))}" data-export-pricing-field="carton_height_cm" placeholder="高" />
          </div>
        </label>
        <label class="field">单箱毛重（kg）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.carton_gross_weight_kg))}" data-export-pricing-field="carton_gross_weight_kg" />
        </label>
        <label class="field">主运输方式参考
          <select data-export-pricing-field="shipping_mode">
            <option value="FCL_20GP"${inp.shipping_mode === 'FCL_20GP' ? ' selected' : ''}>海运整箱 20GP</option>
            <option value="FCL_40GP"${inp.shipping_mode === 'FCL_40GP' ? ' selected' : ''}>海运整箱 40GP</option>
            <option value="FCL_40HQ"${inp.shipping_mode === 'FCL_40HQ' ? ' selected' : ''}>海运整箱 40HQ</option>
            <option value="LCL"${inp.shipping_mode === 'LCL' ? ' selected' : ''}>海运拼箱 LCL</option>
            <option value="AIR"${inp.shipping_mode === 'AIR' ? ' selected' : ''}>国际空运（÷6000 泡重）</option>
          </select>
        </label>
      </div>

      <h3 class="panel-heading">2. 运保杂费、结汇汇率与目标毛利</h3>
      <div class="field-grid">
        <label class="field">国内运杂/报关/商检/产地证（CNY）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.domestic_costs_cny))}" data-export-pricing-field="domestic_costs_cny" />
        </label>
        <label class="field">国际主运费（总金额）
          <div style="display:flex;gap:6px">
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.intl_freight_amount))}" data-export-pricing-field="intl_freight_amount" />
            <select data-export-pricing-field="intl_freight_currency" style="width:82px;flex:none">${currOptions(inp.intl_freight_currency)}</select>
          </div>
        </label>
        <label class="field">目的国清关、关税及派送（DDP 预算，CNY）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.dest_ddp_costs_cny))}" data-export-pricing-field="dest_ddp_costs_cny" />
        </label>
        <label class="field">投保加成（%） / 保险费率（%）
          <div style="display:flex;gap:6px">
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.insurance_markup_pct))}" data-export-pricing-field="insurance_markup_pct" placeholder="110" />
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.insurance_rate_pct))}" data-export-pricing-field="insurance_rate_pct" placeholder="0.3" />
          </div>
        </label>
        <label class="field">银行 / L/C 比例费率（%） / 固定费（CNY）
          <div style="display:flex;gap:6px">
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.bank_fee_pct))}" data-export-pricing-field="bank_fee_pct" placeholder="%" />
            <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.bank_fee_fixed_cny))}" data-export-pricing-field="bank_fee_fixed_cny" placeholder="CNY" />
          </div>
        </label>
        <label class="field">国外代理佣金率（%，无佣填 0）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.commission_pct))}" data-export-pricing-field="commission_pct" />
        </label>
        <label class="field">对外报价币种
          <select data-export-pricing-field="quote_currency">${currOptions(inp.quote_currency)}</select>
        </label>
        <label class="field">商业结汇汇率（CNY / 1 ${escapeHtml(cur)}）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.fx_rate))}" data-export-pricing-field="fx_rate" />
        </label>
        <label class="field">目标销售毛利率（%）
          <input type="text" inputmode="decimal" value="${escapeHtml(String(inp.target_margin_pct))}" data-export-pricing-field="target_margin_pct" />
        </label>
      </div>

      ${result.error ? `<p class="banner error" role="alert">出口核价参数有误：${escapeHtml(result.error)}</p>` : `
        ${renderPackingStrip(result, unit)}
        ${result.warnings.length ? `<ul class="inline-warnings">${result.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
        <h3 class="panel-heading">3. 七大出口术语目标毛利报价矩阵（目标毛利率 ${result.target_margin_pct.toFixed(1)}% · 结汇 ${result.fx_rate.toFixed(4)}）</h3>
        <div class="table-wrap">
          <table class="data-table stackable">
            <thead>
              <tr>
                <th>术语</th>
                <th class="num">建议单价 (${escapeHtml(cur)}/${escapeHtml(unit)})</th>
                <th class="num">建议箱价 (${escapeHtml(cur)}/箱)</th>
                <th class="num">建议总价 (${escapeHtml(cur)})</th>
                <th class="num">110% 保费 (${escapeHtml(cur)})</th>
                <th class="num">出口退税 (CNY)</th>
                <th class="num">出口换汇成本</th>
                <th class="num">预期净利 (CNY)</th>
                <th>发盘选用</th>
              </tr>
            </thead>
            <tbody>
              ${result.rows
                .map((row) => {
                  const isSel = row.incoterm === state.selected_term;
                  const fxCostText =
                    row.export_fx_cost !== null
                      ? `${row.export_fx_cost.toFixed(4)}${row.fx_spread !== null ? ` (${row.fx_spread.gte(0) ? '+' : ''}${row.fx_spread.toFixed(2)})` : ''}`
                      : '—';
                  return `<tr class="${isSel ? 'current-term' : ''}" title="${escapeHtml(row.note)}">
                    <th class="term" data-label="术语"><strong>${row.incoterm}</strong></th>
                    <td class="num" data-label="建议单价 (${escapeHtml(cur)}/${escapeHtml(unit)})"><strong>${row.quote_unit_foreign.toFixed(2)}</strong></td>
                    <td class="num" data-label="建议箱价 (${escapeHtml(cur)}/箱)">${row.quote_carton_foreign.toFixed(2)}</td>
                    <td class="num" data-label="建议总价 (${escapeHtml(cur)})">${dec(row.quote_total_foreign)}</td>
                    <td class="num" data-label="110% 保费 (${escapeHtml(cur)})">${row.insurance_foreign.gt(0) ? dec(row.insurance_foreign) : '—'}</td>
                    <td class="num" data-label="出口退税 (CNY)">${dec(row.rebate_cny)}</td>
                    <td class="num" data-label="出口换汇成本">${fxCostText}</td>
                    <td class="num" data-label="预期净利 (CNY)">${dec(row.profit_cny)} <small>(${row.margin_pct.toFixed(1)}%)</small></td>
                    <td data-label="发盘选用"><button type="button" class="small${isSel ? ' primary' : ''}" data-action="export-pricing-select-term" data-term="${row.incoterm}">${isSel ? '已选定' : '选此术语'}</button></td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        ${selectedRow ? `<p class="hint block"><strong>${selectedRow.incoterm} 实务要点：</strong>${escapeHtml(selectedRow.note)}。${selectedRow.export_fx_cost !== null ? `当前出口换汇成本 ${selectedRow.export_fx_cost.toFixed(4)} CNY/${escapeHtml(cur)}（低于结汇汇率 ${result.fx_rate.toFixed(4)} 即盈利）。` : ''}</p>` : ''}

        <h3 class="panel-heading">4. 客户公开商务发盘文案（严格隔离采购价、退税与毛利）</h3>
        <div class="field-grid">
          <label class="field">指定港口 / 交货地（Named Place）
            <input type="text" value="${escapeHtml(inp.named_place)}" data-export-pricing-field="named_place" placeholder="例如 SHANGHAI / TORONTO PORT" />
          </label>
          <label class="field">付款条款（Payment Terms）
            <input type="text" value="${escapeHtml(inp.payment_terms)}" data-export-pricing-field="payment_terms" />
          </label>
          <label class="field">装运与交期（Shipment）
            <input type="text" value="${escapeHtml(inp.shipment_terms)}" data-export-pricing-field="shipment_terms" />
          </label>
          <label class="field">报价有效期（Validity）
            <input type="text" value="${escapeHtml(inp.validity_terms)}" data-export-pricing-field="validity_terms" />
          </label>
          <label class="field">卖方公开名称（Exporter）
            <input type="text" value="${escapeHtml(inp.seller_name)}" data-export-pricing-field="seller_name" placeholder="选填，如 ABC Trading Co., Ltd." />
          </label>
          <label class="field">买方公开名称（Customer）
            <input type="text" value="${escapeHtml(inp.buyer_name)}" data-export-pricing-field="buyer_name" placeholder="选填，如 Global Buyer LLC" />
          </label>
          <label class="field">发盘语言版式
            <select data-export-pricing-field="offer_lang">
              <option value="bilingual"${state.offer_lang === 'bilingual' ? ' selected' : ''}>中英双语正式发盘单</option>
              <option value="en"${state.offer_lang === 'en' ? ' selected' : ''}>纯英文海外发盘邮件（English Offer）</option>
            </select>
          </label>
        </div>
        <pre class="export-offer-preview" data-export-offer-preview>${escapeHtml(offerText)}</pre>
        <div class="panel-actions">
          <button type="button" class="primary small" data-action="export-pricing-copy-bi">复制中英双语发盘文案</button>
          <button type="button" class="small" data-action="export-pricing-copy-en">复制纯英文发盘邮件</button>
          <span class="hint">白名单字段生成：不含采购成本、退税率、出口换汇成本或任何内部毛利。</span>
        </div>
      `}
    </div>
  </details>`;
}
