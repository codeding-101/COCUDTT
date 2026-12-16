import type Decimal from 'decimal.js';
import { d, type Numeric } from '../domain/decimal.js';
import type { CurrencyCode, Incoterm, RebateEntityType } from '../domain/enums.js';

export type PurchasePriceBasis = 'PER_UNIT' | 'PER_CARTON';
export type ShippingModeOption = 'FCL_20GP' | 'FCL_40GP' | 'FCL_40HQ' | 'LCL' | 'AIR';
export type ExportQuoteTerm = 'EXW' | 'FCA' | 'FOB' | 'CFR' | 'CIF' | 'CIP' | 'DDP';

export const EXPORT_QUOTE_TERMS: readonly ExportQuoteTerm[] = [
  'EXW',
  'FCA',
  'FOB',
  'CFR',
  'CIF',
  'CIP',
  'DDP',
];

export interface ContainerSpec {
  code: 'FCL_20GP' | 'FCL_40GP' | 'FCL_40HQ';
  label: string;
  /** 实务可用装货容积（CBM） */
  usable_cbm: number;
  /** 实务限重（kg） */
  max_weight_kg: number;
}

export const CONTAINER_SPECS: Record<'FCL_20GP' | 'FCL_40GP' | 'FCL_40HQ', ContainerSpec> = {
  FCL_20GP: { code: 'FCL_20GP', label: '20GP 普柜', usable_cbm: 28, max_weight_kg: 21500 },
  FCL_40GP: { code: 'FCL_40GP', label: '40GP 普柜', usable_cbm: 58, max_weight_kg: 26500 },
  FCL_40HQ: { code: 'FCL_40HQ', label: '40HQ 高柜', usable_cbm: 68, max_weight_kg: 26500 },
};

export interface ExportPricingInput {
  /** 商品及箱规参数 */
  product_name: string;
  specification: string;
  unit_label: string;
  quantity: Numeric;
  pcs_per_carton: Numeric;
  carton_length_cm: Numeric;
  carton_width_cm: Numeric;
  carton_height_cm: Numeric;
  carton_gross_weight_kg: Numeric;
  /** 采购与退税参数 */
  purchase_price_cny: Numeric;
  purchase_basis: PurchasePriceBasis;
  has_vat_invoice: boolean;
  entity_type: RebateEntityType;
  vat_rate_pct: Numeric;
  rebate_rate_pct: Numeric;
  rebate_lag_days: Numeric;
  funding_rate_pct: Numeric;
  /** 费用与运保参数 */
  shipping_mode: ShippingModeOption;
  domestic_costs_cny: Numeric;
  intl_freight_amount: Numeric;
  intl_freight_currency: CurrencyCode;
  dest_ddp_costs_cny: Numeric;
  insurance_markup_pct: Numeric;
  insurance_rate_pct: Numeric;
  bank_fee_pct: Numeric;
  bank_fee_fixed_cny: Numeric;
  commission_pct: Numeric;
  /** 定价与结汇参数 */
  quote_currency: CurrencyCode;
  fx_rate: Numeric;
  target_margin_pct: Numeric;
  /** 对外发盘公开条款（仅用于生成客户发盘文本，绝不混入内部成本） */
  named_place: string;
  payment_terms: string;
  shipment_terms: string;
  validity_terms: string;
  seller_name: string;
  buyer_name: string;
}

export interface PackingSummary {
  quantity: Decimal;
  pcs_per_carton: Decimal;
  total_cartons: Decimal;
  has_partial_carton: boolean;
  carton_cbm: Decimal;
  total_cbm: Decimal;
  total_gross_weight_kg: Decimal;
  air_volumetric_weight_kg: Decimal;
  air_chargeable_weight_kg: Decimal;
  /** 三种常见整柜所需柜数与装载率 */
  containers: {
    code: ContainerSpec['code'];
    label: string;
    count: number;
    volume_util_pct: Decimal;
    weight_util_pct: Decimal;
    limiting: 'VOLUME' | 'WEIGHT';
  }[];
  recommended_note: string;
}

export interface ExportTermQuoteRow {
  incoterm: ExportQuoteTerm;
  quote_total_foreign: Decimal;
  quote_unit_foreign: Decimal;
  quote_carton_foreign: Decimal;
  quote_total_cny: Decimal;
  fob_foreign: Decimal;
  insurance_foreign: Decimal;
  insurance_cny: Decimal;
  rebate_cny: Decimal;
  lag_cost_cny: Decimal;
  bank_and_comm_cny: Decimal;
  seller_fixed_cost_cny: Decimal;
  profit_cny: Decimal;
  margin_pct: Decimal;
  export_fx_cost: Decimal | null;
  fx_spread: Decimal | null;
  note: string;
}

export interface ExportPricingResult {
  packing: PackingSummary;
  purchase_total_cny: Decimal;
  purchase_unit_cny: Decimal;
  intl_freight_cny: Decimal;
  domestic_costs_cny: Decimal;
  dest_ddp_costs_cny: Decimal;
  quote_currency: CurrencyCode;
  fx_rate: Decimal;
  target_margin_pct: Decimal;
  effective_rebate_rate_pct: Decimal;
  rows: ExportTermQuoteRow[];
  warnings: string[];
  error: string | null;
}

function parseNonNeg(raw: Numeric, label: string, positive = false): Decimal {
  const s = String(raw ?? '').trim();
  if (!s) {
    if (positive) throw new Error(`「${label}」未填写`);
    return d(0);
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    throw new Error(`「${label}」请填纯数字，不要包含逗号或货币符号`);
  }
  const n = d(s);
  if (!n.isFinite()) throw new Error(`「${label}」不是有效数字`);
  if (positive ? n.lte(0) : n.lt(0)) {
    throw new Error(`「${label}」必须${positive ? '大于 0' : '不小于 0'}`);
  }
  return n;
}

export function computePackingSummary(input: Pick<
  ExportPricingInput,
  | 'quantity'
  | 'pcs_per_carton'
  | 'carton_length_cm'
  | 'carton_width_cm'
  | 'carton_height_cm'
  | 'carton_gross_weight_kg'
  | 'shipping_mode'
>): PackingSummary {
  const quantity = parseNonNeg(input.quantity, '订购数量', true);
  const pcsPerCarton = parseNonNeg(input.pcs_per_carton, '每箱件数', true);
  const len = parseNonNeg(input.carton_length_cm, '外箱长(cm)');
  const wid = parseNonNeg(input.carton_width_cm, '外箱宽(cm)');
  const hei = parseNonNeg(input.carton_height_cm, '外箱高(cm)');
  const cartonWeight = parseNonNeg(input.carton_gross_weight_kg, '单箱毛重(kg)');

  const exactCartons = quantity.div(pcsPerCarton);
  const totalCartons = exactCartons.ceil();
  const hasPartialCarton = !exactCartons.eq(totalCartons);

  const cartonCbm = len.times(wid).times(hei).div(1_000_000);
  const totalCbm = cartonCbm.times(totalCartons);
  const totalGrossWeight = cartonWeight.times(totalCartons);
  // 国际空运体积重常用系数 L×W×H(cm) ÷ 6000 = CBM × 166.6667
  const airVolWeight = len.times(wid).times(hei).div(6000).times(totalCartons);
  const airChargeable = totalGrossWeight.gte(airVolWeight) ? totalGrossWeight : airVolWeight;

  const containers = (['FCL_20GP', 'FCL_40GP', 'FCL_40HQ'] as const).map((code) => {
    const spec = CONTAINER_SPECS[code];
    const byVol = totalCbm.gt(0) ? totalCbm.div(spec.usable_cbm).ceil().toNumber() : 1;
    const byWeight = totalGrossWeight.gt(0) ? totalGrossWeight.div(spec.max_weight_kg).ceil().toNumber() : 1;
    const count = Math.max(1, byVol, byWeight);
    const volUtil = totalCbm.div(d(spec.usable_cbm).times(count)).times(100);
    const weightUtil = totalGrossWeight.div(d(spec.max_weight_kg).times(count)).times(100);
    return {
      code,
      label: spec.label,
      count,
      volume_util_pct: volUtil,
      weight_util_pct: weightUtil,
      limiting: (weightUtil.gt(volUtil) ? 'WEIGHT' : 'VOLUME') as 'VOLUME' | 'WEIGHT',
    };
  });

  let recommendedNote = '';
  if (totalCbm.lte(0) && totalGrossWeight.lte(0)) {
    recommendedNote = '填写外箱尺寸与单箱毛重后，将自动核算 20GP / 40GP / 40HQ 装载率与空运计费重。';
  } else if (input.shipping_mode === 'AIR') {
    recommendedNote = airVolWeight.gt(totalGrossWeight)
      ? `空运按体积重计费（泡货）：计费重 ${airChargeable.toFixed(2)} kg（高于实重 ${totalGrossWeight.toFixed(2)} kg）。`
      : `空运按实际毛重计费（重货）：计费重 ${airChargeable.toFixed(2)} kg。`;
  } else if (totalCbm.lt(15) && totalGrossWeight.lt(10000)) {
    recommendedNote = `总体积 ${totalCbm.toFixed(2)} CBM、总毛重 ${totalGrossWeight.toFixed(1)} kg，未满 20GP 常规经济线（约 15 CBM），建议对比海运拼箱（LCL）与 20GP 整箱成本。`;
  } else if (totalCbm.lte(28) && totalGrossWeight.lte(21500)) {
    recommendedNote = `可装 1×20GP（体积利用率 ${containers[0]!.volume_util_pct.toFixed(1)}%，重量利用率 ${containers[0]!.weight_util_pct.toFixed(1)}%）。`;
  } else if (totalCbm.lte(58) && totalGrossWeight.lte(26500)) {
    recommendedNote = `建议 1×40GP 或 1×40HQ（40GP 体积利用率 ${containers[1]!.volume_util_pct.toFixed(1)}%）。`;
  } else if (totalCbm.lte(68) && totalGrossWeight.lte(26500)) {
    recommendedNote = `建议 1×40HQ 高柜（体积利用率 ${containers[2]!.volume_util_pct.toFixed(1)}%，重量利用率 ${containers[2]!.weight_util_pct.toFixed(1)}%）。`;
  } else {
    const hq = containers[2]!;
    recommendedNote = `货量超过单个 40HQ，约需 ${hq.count}×40HQ（受${hq.limiting === 'WEIGHT' ? '限重' : '容积'}约束，单柜平均利用率 ${(hq.limiting === 'WEIGHT' ? hq.weight_util_pct : hq.volume_util_pct).toFixed(1)}%）。`;
  }

  return {
    quantity,
    pcs_per_carton: pcsPerCarton,
    total_cartons: totalCartons,
    has_partial_carton: hasPartialCarton,
    carton_cbm: cartonCbm,
    total_cbm: totalCbm,
    total_gross_weight_kg: totalGrossWeight,
    air_volumetric_weight_kg: airVolWeight,
    air_chargeable_weight_kg: airChargeable,
    containers,
    recommended_note: recommendedNote,
  };
}

export function computeExportQuotation(input: ExportPricingInput): ExportPricingResult {
  const zeroPacking: PackingSummary = {
    quantity: d(0),
    pcs_per_carton: d(1),
    total_cartons: d(0),
    has_partial_carton: false,
    carton_cbm: d(0),
    total_cbm: d(0),
    total_gross_weight_kg: d(0),
    air_volumetric_weight_kg: d(0),
    air_chargeable_weight_kg: d(0),
    containers: [],
    recommended_note: '',
  };

  try {
    const packing = computePackingSummary(input);
    const purchasePrice = parseNonNeg(input.purchase_price_cny, '工厂采购单价(CNY)', true);
    const vatRatePct = parseNonNeg(input.vat_rate_pct, '增值税征税率(%)');
    const rawRebateRatePct = parseNonNeg(input.rebate_rate_pct, '出口退税率(%)');
    const lagDays = parseNonNeg(input.rebate_lag_days, '退税周期(天)');
    const fundingRatePct = parseNonNeg(input.funding_rate_pct, '年化资金成本率(%)');

    const domesticCostsCny = parseNonNeg(input.domestic_costs_cny, '国内运杂/报关费(CNY)');
    const intlFreightRaw = parseNonNeg(input.intl_freight_amount, '国际主运费');
    const destDdpCostsCny = parseNonNeg(input.dest_ddp_costs_cny, '目的国清关关税及派送(CNY)');
    const insMarkupPct = parseNonNeg(input.insurance_markup_pct, '投保加成(%)', true);
    const insRatePct = parseNonNeg(input.insurance_rate_pct, '保险费率(%)');
    const bankFeePct = parseNonNeg(input.bank_fee_pct, '银行/L/C 费率(%)');
    const bankFeeFixedCny = parseNonNeg(input.bank_fee_fixed_cny, '银行固定费用(CNY)');
    const commissionPct = parseNonNeg(input.commission_pct, '国外佣金率(%)');
    const fxRate = parseNonNeg(input.fx_rate, '商业结汇汇率', true);
    const targetMarginPct = parseNonNeg(input.target_margin_pct, '目标销售毛利率(%)');

    if (vatRatePct.gte(100)) throw new Error('增值税征税率应小于 100%');
    if (rawRebateRatePct.gte(100)) throw new Error('出口退税率应小于 100%');
    if (targetMarginPct.gte(95)) throw new Error('目标销售毛利率过高（须小于 95%）');

    const purchaseTotalCny =
      input.purchase_basis === 'PER_CARTON'
        ? purchasePrice.times(packing.total_cartons)
        : purchasePrice.times(packing.quantity);
    const purchaseUnitCny = purchaseTotalCny.div(packing.quantity);

    const intlFreightCny =
      input.intl_freight_currency === 'CNY' ? intlFreightRaw : intlFreightRaw.times(fxRate);

    const vatRate = vatRatePct.div(100);
    const effectiveRebatePct = input.has_vat_invoice ? rawRebateRatePct : d(0);
    const rebateRate = effectiveRebatePct.div(100);
    const lagFactor =
      lagDays.gt(0) && fundingRatePct.gt(0)
        ? fundingRatePct.div(100).times(lagDays).div(365)
        : d(0);
    if (lagFactor.gte(1)) {
      throw new Error('退税账期资金占用系数已达到或超过 100%，请核对退税周期（天）与年化资金成本率（%）');
    }
    const netRebateFactor = d(1).minus(lagFactor);

    const m = targetMarginPct.div(100);
    const b = bankFeePct.div(100);
    const c = commissionPct.div(100);
    const k = insMarkupPct.div(100);
    const r = insRatePct.div(100);
    const kr = k.times(r);

    const warnings: string[] = [];
    if (!input.has_vat_invoice) {
      warnings.push('未勾选「取得增值税专用发票」：已自动按 0% 出口退税测算，避免虚增预期利润。');
    }
    if (packing.has_partial_carton) {
      warnings.push(
        `订购数量 ${packing.quantity.toFixed()} 不能被每箱 ${packing.pcs_per_carton.toFixed()} 整除，已向上取整为 ${packing.total_cartons.toFixed()} 箱核算体积与装柜。`,
      );
    }
    if (rawRebateRatePct.gt(vatRatePct) && input.has_vat_invoice) {
      warnings.push('录入的出口退税率高于增值税征税率，请核对商品退税政策。');
    }
    if (input.shipping_mode.startsWith('FCL_') && intlFreightRaw.gt(0)) {
      warnings.push('集装箱整箱货物按 ICC Incoterms® 2020 建议优先使用 FCA / CPT / CIP，慎用 FOB / CFR / CIF。');
    }

    const tradingRebateBase =
      input.entity_type === 'TRADING' && rebateRate.gt(0)
        ? purchaseTotalCny.div(d(1).plus(vatRate)).times(rebateRate)
        : d(0);

    const rows: ExportTermQuoteRow[] = [];

    for (const term of EXPORT_QUOTE_TERMS) {
      const hasSellerDomestic = term !== 'EXW';
      const hasSellerFreight = term === 'CFR' || term === 'CIF' || term === 'CIP' || term === 'DDP';
      const hasSellerIns = term === 'CIF' || term === 'CIP';
      const hasSellerDest = term === 'DDP';

      const insCoeff = hasSellerIns ? kr : d(0);
      const sellerFixedCost = purchaseTotalCny
        .plus(hasSellerDomestic ? domesticCostsCny : d(0))
        .plus(hasSellerFreight ? intlFreightCny : d(0))
        .plus(hasSellerDest ? destDdpCostsCny : d(0))
        .plus(bankFeeFixedCny);

      const postFixed = (hasSellerFreight ? intlFreightCny : d(0)).plus(
        hasSellerDest ? destDdpCostsCny : d(0),
      );

      // EXW 实务中由买方负责出口报关，卖方通常难以直接凭自有出口报关单退税；
      // 为稳健起见 EXW 行提示风险但仍给出含退税测算（若无专票则自动为 0）。
      let quoteCny: Decimal;
      let rebateCny: Decimal;

      if (input.entity_type === 'TRADING') {
        rebateCny = tradingRebateBase;
        const netRebate = rebateCny.times(netRebateFactor);
        const denom = d(1).minus(m).minus(b).minus(c).minus(insCoeff);
        if (denom.lte(0)) {
          throw new Error(
            `${term} 方案下（目标毛利率 + 银行费率 + 佣金率${hasSellerIns ? ' + 投保系数' : ''}）合计达到或超过 100%，无法求解报价`,
          );
        }
        quoteCny = sellerFixedCost.minus(netRebate).div(denom);
      } else {
        // 生产企业免抵退税：Rebate = FOB_cny * rebateRate
        const oneMinusIns = d(1).minus(insCoeff);
        const denom = d(1)
          .minus(m)
          .minus(b)
          .minus(c)
          .minus(insCoeff)
          .plus(netRebateFactor.times(rebateRate).times(oneMinusIns));
        if (denom.lte(0)) {
          throw new Error(`${term} 方案下费率与目标毛利率组合无有效正数解`);
        }
        const numerator = sellerFixedCost.plus(netRebateFactor.times(rebateRate).times(postFixed));
        quoteCny = numerator.div(denom);
        const rawFob = oneMinusIns.times(quoteCny).minus(postFixed);
        if (rawFob.lte(0)) {
          const fallbackDenom = d(1).minus(m).minus(b).minus(c).minus(insCoeff);
          if (fallbackDenom.lte(0)) {
            throw new Error(`${term} 方案下无有效解`);
          }
          quoteCny = sellerFixedCost.div(fallbackDenom);
          rebateCny = d(0);
        } else {
          rebateCny = rawFob.times(rebateRate);
        }
      }

      if (quoteCny.lte(0)) {
        throw new Error(`${term} 求解出的报价非正，请检查退税率与采购成本输入`);
      }

      const insuranceCny = insCoeff.times(quoteCny);
      const bankAndCommCny = b.plus(c).times(quoteCny).plus(bankFeeFixedCny);
      const lagCostCny = rebateCny.times(lagFactor);
      const totalSellerOutflow = sellerFixedCost
        .plus(insuranceCny)
        .plus(b.plus(c).times(quoteCny));
      const profitCny = quoteCny.minus(totalSellerOutflow).plus(rebateCny).minus(lagCostCny);
      const marginPct = profitCny.div(quoteCny).times(100);

      const quoteTotalForeign =
        input.quote_currency === 'CNY' ? quoteCny : quoteCny.div(fxRate);
      const quoteUnitForeign = quoteTotalForeign.div(packing.quantity);
      const quoteCartonForeign = quoteTotalForeign.div(packing.total_cartons);
      const insuranceForeign =
        input.quote_currency === 'CNY' ? insuranceCny : insuranceCny.div(fxRate);

      const fobCny = quoteCny.minus(postFixed).minus(insuranceCny);
      const fobForeign =
        input.quote_currency === 'CNY' ? fobCny : fobCny.div(fxRate);

      let exportFxCost: Decimal | null = null;
      let fxSpread: Decimal | null = null;
      if (input.quote_currency !== 'CNY' && fobForeign.gt(0)) {
        // 出口总净成本(CNY) = 采购 + 国内费 + 银行/佣金 - 退税 + 资金占用
        const exportNetCostCny = totalSellerOutflow
          .minus(postFixed)
          .minus(insuranceCny)
          .minus(rebateCny)
          .plus(lagCostCny);
        exportFxCost = exportNetCostCny.div(fobForeign);
        fxSpread = fxRate.minus(exportFxCost);
      }

      const note =
        term === 'EXW'
          ? '买方自提并办理出口清关；注意核实卖方能否凭出口报关单享受退税'
          : term === 'FCA'
            ? '集装箱/空运出口推荐基准术语，卖方负责出口清关并交货给承运人'
            : term === 'FOB'
              ? '传统海运装运港船上交货，外贸最常用比价基准'
              : term === 'CFR'
                ? '卖方付主运费至目的港，装船后需及时发装船通知供买方投保'
                : term === 'CIF'
                  ? `含 ${insMarkupPct.toFixed(0)}% 循环保费（默认 ICC(C) 险）`
                  : term === 'CIP'
                    ? `含 ${insMarkupPct.toFixed(0)}% 循环保费（Incoterms® 2020 默认最高级 ICC(A) 险）`
                    : destDdpCostsCny.gt(0)
                      ? '含目的国清关、进口税费与派送预算，须核实卖方境外清关资质'
                      : '未填目的国清关与税费预算，DDP 报价暂未覆盖境外税费';

      rows.push({
        incoterm: term,
        quote_total_foreign: quoteTotalForeign,
        quote_unit_foreign: quoteUnitForeign,
        quote_carton_foreign: quoteCartonForeign,
        quote_total_cny: quoteCny,
        fob_foreign: fobForeign,
        insurance_foreign: insuranceForeign,
        insurance_cny: insuranceCny,
        rebate_cny: rebateCny,
        lag_cost_cny: lagCostCny,
        bank_and_comm_cny: bankAndCommCny,
        seller_fixed_cost_cny: sellerFixedCost,
        profit_cny: profitCny,
        margin_pct: marginPct,
        export_fx_cost: exportFxCost,
        fx_spread: fxSpread,
        note,
      });
    }

    return {
      packing,
      purchase_total_cny: purchaseTotalCny,
      purchase_unit_cny: purchaseUnitCny,
      intl_freight_cny: intlFreightCny,
      domestic_costs_cny: domesticCostsCny,
      dest_ddp_costs_cny: destDdpCostsCny,
      quote_currency: input.quote_currency,
      fx_rate: fxRate,
      target_margin_pct: targetMarginPct,
      effective_rebate_rate_pct: effectiveRebatePct,
      rows,
      warnings,
      error: null,
    };
  } catch (err) {
    return {
      packing: zeroPacking,
      purchase_total_cny: d(0),
      purchase_unit_cny: d(0),
      intl_freight_cny: d(0),
      domestic_costs_cny: d(0),
      dest_ddp_costs_cny: d(0),
      quote_currency: input.quote_currency,
      fx_rate: d(0),
      target_margin_pct: d(0),
      effective_rebate_rate_pct: d(0),
      rows: [],
      warnings: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export type OfferLanguage = 'en' | 'bilingual';

/**
 * 严格白名单生成对外商务报价发盘文本（Quotation / Offer）。
 * 绝不输出采购单价、退税率、出口换汇成本、预期毛利或任何内部费用拆解。
 */
export function buildExportOfferText(
  input: ExportPricingInput,
  row: ExportTermQuoteRow,
  packing: PackingSummary,
  lang: OfferLanguage = 'bilingual',
): string {
  const cur = input.quote_currency;
  const unit = input.unit_label.trim() || 'PCS';
  const product = input.product_name.trim() || 'Export Commodity';
  const spec = input.specification.trim() || `${packing.pcs_per_carton.toFixed()} ${unit} / CARTON`;
  const port = input.named_place.trim() || '[Named Port / Place]';
  const payment = input.payment_terms.trim() || '30% T/T deposit, 70% balance against copy of B/L (or L/C at sight)';
  const shipment = input.shipment_terms.trim() || 'Within 25 days after receipt of deposit / L/C';
  const validity = input.validity_terms.trim() || 'Valid for 15 days from quotation date';
  const seller = input.seller_name.trim() || 'Exporter';
  const buyer = input.buyer_name.trim() || 'Valued Customer';
  const qtyText = `${packing.quantity.toFixed()} ${unit} (${packing.total_cartons.toFixed()} Cartons${packing.total_cbm.gt(0) ? `, approx. ${packing.total_cbm.toFixed(2)} CBM` : ''}${packing.total_gross_weight_kg.gt(0) ? `, G.W. ${packing.total_gross_weight_kg.toFixed(1)} kg` : ''})`;
  const unitPrice = `${cur} ${row.quote_unit_foreign.toFixed(2)} / ${unit}`;
  const totalAmount = `${cur} ${row.quote_total_foreign.toFixed(2)}`;
  const termLine = `${row.incoterm} ${port} (Incoterms® 2020)`;

  if (lang === 'en') {
    return [
      `Dear ${buyer},`,
      '',
      `Thank you for your inquiry. We are pleased to submit our quotation as follows:`,
      '',
      `1. Commodity: ${product}`,
      `2. Specification & Packing: ${spec}`,
      `3. Quantity & Volume: ${qtyText}`,
      `4. Unit Price: ${unitPrice} (${termLine})`,
      `5. Total Amount: ${totalAmount}`,
      `6. Payment Terms: ${payment}`,
      `7. Shipment: ${shipment}`,
      `8. Validity: ${validity}`,
      '',
      `Note: This quotation is subject to final confirmation and written sales contract under ICC Incoterms® 2020.`,
      '',
      `Best regards,`,
      seller,
    ].join('\n');
  }

  return [
    `【正式出口报价单 / EXPORT QUOTATION】`,
    `致 / To: ${buyer}`,
    `报价方 / From: ${seller}`,
    '',
    `1. 品名 / Commodity: ${product}`,
    `2. 规格与包装 / Specification & Packing: ${spec}`,
    `3. 数量与货量 / Quantity: ${qtyText}`,
    `4. 贸易术语 / Trade Term: ${termLine}`,
    `5. 单价 / Unit Price: ${unitPrice}`,
    `6. 总金额 / Total Amount: ${totalAmount}`,
    `7. 付款方式 / Payment Terms: ${payment}`,
    `8. 装运期 / Shipment: ${shipment}`,
    `9. 报价有效期 / Validity: ${validity}`,
    '',
    `说明 / Note: 本报价单依据 ICC Incoterms® 2020 编制，最终条款以双方正式签署的书面销售合同为准。`,
  ].join('\n');
}

export function isExportQuoteTerm(term: Incoterm): term is ExportQuoteTerm {
  return (EXPORT_QUOTE_TERMS as readonly string[]).includes(term);
}
