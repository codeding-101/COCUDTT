import type Decimal from 'decimal.js';
import { add, d, mul, q, sub, type Numeric } from '../domain/decimal.js';

export type AllocationBasis = 'BY_VALUE' | 'BY_WEIGHT' | 'BY_VOLUME';

export interface MultiSkuLineInput {
  sku_id: string;
  name: string;
  hs_code: string;
  quantity: Numeric;
  unit: string;
  /** 本品目货值（原交易币种，如 USD） */
  goods_value: Numeric;
  /** 本品目毛重（kg），按毛重分摊时须 > 0 */
  gross_weight_kg: Numeric;
  /** 本品目体积（m³），按体积分摊时须 > 0 */
  volume_cbm: Numeric;
  /** 关税税率（小数，如 0.08 表示 8%） */
  duty_rate: Numeric;
  /** 进口增值税税率（小数，如 0.13 表示 13%） */
  vat_rate: Numeric;
  /** 从价消费税税率（小数，如 0 或 0.10；不适用填 0） */
  consumption_tax_rate?: Numeric;
}

export interface MultiSkuShipmentInput {
  /** 交易货币（如 USD） */
  trade_currency: string;
  /** 海关计税汇率（1 交易币种 = ? CNY），须显式填写且 > 0 */
  customs_fx_rate: Numeric;
  /** 共同国际主运费（交易币种，计入完税价格） */
  shared_freight: Numeric;
  /** 共同运输保险费（交易币种，计入完税价格） */
  shared_insurance: Numeric;
  /** 共同目的港港杂/清关/内陆费（CNY，不计入海关完税价格，计入落地总成本） */
  shared_port_charges_cny: Numeric;
  /** 显式分摊口径 */
  allocation_basis: AllocationBasis;
  lines: readonly MultiSkuLineInput[];
}

export interface MultiSkuLineResult {
  sku_id: string;
  name: string;
  hs_code: string;
  quantity: Decimal;
  unit: string;
  goods_value: Decimal;
  /** 分摊权重（货值 / 毛重 / 体积） */
  basis_weight: Decimal;
  /** 分摊占比（%） */
  share_pct: Decimal;
  allocated_freight: Decimal;
  allocated_insurance: Decimal;
  allocated_port_cny: Decimal;
  /** 完税价格（CNY）= (goods_value + allocated_freight + allocated_insurance) × customs_fx_rate */
  dutiable_value_cny: Decimal;
  duty_cny: Decimal;
  consumption_tax_cny: Decimal;
  vat_cny: Decimal;
  total_tax_cny: Decimal;
  /** 品目综合有效进口税负率（%）= total_tax_cny / dutiable_value_cny × 100 */
  effective_tax_rate_pct: Decimal | null;
  /** 品目含税落地总成本（CNY）= dutiable_value_cny + total_tax_cny + allocated_port_cny */
  landed_cost_cny: Decimal;
  /** 品目单位落地成本（CNY / 单位） */
  unit_landed_cost_cny: Decimal | null;
}

export interface MultiSkuShipmentResult {
  trade_currency: string;
  customs_fx_rate: Decimal;
  allocation_basis: AllocationBasis;
  allocation_basis_label: string;
  total_basis_weight: Decimal;
  lines: MultiSkuLineResult[];
  totals: {
    goods_value: Decimal;
    shared_freight: Decimal;
    shared_insurance: Decimal;
    shared_port_charges_cny: Decimal;
    dutiable_value_cny: Decimal;
    duty_cny: Decimal;
    consumption_tax_cny: Decimal;
    vat_cny: Decimal;
    total_tax_cny: Decimal;
    effective_tax_rate_pct: Decimal | null;
    landed_cost_cny: Decimal;
  };
  /** 舍入尾差归集说明（若各品目分摊项保留2位小数后与总额存在0.01级尾差，明确归至最大占比品目） */
  reconciliation_note: string;
}

export class MultiSkuInputError extends Error {}

function parseNum(value: Numeric | undefined, label: string, allowZero = true): Decimal {
  if (value === undefined || String(value).trim() === '') {
    throw new MultiSkuInputError(`${label}未填写`);
  }
  let n: Decimal;
  try {
    n = d(typeof value === 'string' ? value.trim() : value);
  } catch {
    throw new MultiSkuInputError(`${label}须为有效数字`);
  }
  if (!n.isFinite()) throw new MultiSkuInputError(`${label}须为有限数字`);
  if (allowZero ? n.lt(0) : n.lte(0)) {
    throw new MultiSkuInputError(allowZero ? `${label}不能为负数` : `${label}须大于 0`);
  }
  return n;
}

function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2);
}

/**
 * 精确分摊并将 2 位小数舍入尾差显式归集到权重最大的行，确保分摊合计与总额逐分一致。
 */
function allocateWithReconciliation(
  total: Decimal,
  weights: readonly Decimal[],
  totalWeight: Decimal,
): { amounts: Decimal[]; adjustedIndex: number | null; residual: Decimal } {
  const target = round2(total);
  const raw = weights.map((w) => round2(total.times(w).div(totalWeight)));
  const sum = raw.reduce((acc, v) => add(acc, v), d(0));
  const residual = sub(target, sum);
  if (residual.isZero()) {
    return { amounts: raw, adjustedIndex: null, residual };
  }
  let maxIdx = 0;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i]!.gt(weights[maxIdx]!)) maxIdx = i;
  }
  const adjusted = raw.map((v, idx) => (idx === maxIdx ? add(v, residual) : v));
  return { amounts: adjusted, adjustedIndex: maxIdx, residual };
}

export const ALLOCATION_BASIS_LABELS: Record<AllocationBasis, string> = {
  BY_VALUE: '按货值比例分摊',
  BY_WEIGHT: '按毛重（kg）比例分摊',
  BY_VOLUME: '按体积（m³）比例分摊',
};

/**
 * 多商品一票（Multi-SKU）显式运保费分摊与逐品目中国一般贸易进口计税模型。
 *
 * 计税口径严格对齐中国海关一般贸易从价计税公式：
 * - 完税价格（CNY）= (品目货值 + 分摊运费 + 分摊保费) × 海关汇率（四舍五入至分）
 * - 关税 = 完税价格 × 关税率（至分）
 * - 从价消费税 = (完税价格 + 关税) / (1 - 消费税率) × 消费税率（至分）
 * - 进口增值税 = (完税价格 + 关税 + 消费税) × 增值税率（至分）
 */
export function evaluateMultiSkuShipment(input: MultiSkuShipmentInput): MultiSkuShipmentResult {
  if (!input.lines.length) {
    throw new MultiSkuInputError('请至少录入 1 条商品明细');
  }
  if (input.lines.length > 50) {
    throw new MultiSkuInputError('单票多商品测算最多支持 50 条品目');
  }

  const fxRate = parseNum(input.customs_fx_rate, '海关计税汇率', false);
  const sharedFreight = parseNum(input.shared_freight, '共同国际主运费', true);
  const sharedInsurance = parseNum(input.shared_insurance, '共同保险费', true);
  const sharedPortCny = parseNum(input.shared_port_charges_cny, '共同目的港杂费（CNY）', true);

  const parsedLines = input.lines.map((line, idx) => {
    const tag = `第 ${idx + 1} 行（${line.name.trim() || line.sku_id}）`;
    const quantity = parseNum(line.quantity, `${tag}数量`, false);
    const goodsValue = parseNum(line.goods_value, `${tag}货值`, false);
    const weight = parseNum(line.gross_weight_kg, `${tag}毛重`, input.allocation_basis !== 'BY_WEIGHT');
    const volume = parseNum(line.volume_cbm, `${tag}体积`, input.allocation_basis !== 'BY_VOLUME');
    const dutyRate = parseNum(line.duty_rate, `${tag}关税率`, true);
    const vatRate = parseNum(line.vat_rate, `${tag}增值税率`, true);
    const consumptionRate = parseNum(line.consumption_tax_rate ?? 0, `${tag}消费税率`, true);
    if (dutyRate.gte(5) || vatRate.gte(1) || consumptionRate.gte(1)) {
      throw new MultiSkuInputError(`${tag}税率请使用小数（例如 13% 填 0.13），消费税与增值税率须小于 1`);
    }
    const basisWeight =
      input.allocation_basis === 'BY_VALUE'
        ? goodsValue
        : input.allocation_basis === 'BY_WEIGHT'
          ? weight
          : volume;
    return {
      line,
      quantity,
      goodsValue,
      basisWeight,
      dutyRate,
      vatRate,
      consumptionRate,
    };
  });

  const weights = parsedLines.map((p) => p.basisWeight);
  const totalBasisWeight = weights.reduce((acc, w) => add(acc, w), d(0));
  if (totalBasisWeight.lte(0)) {
    throw new MultiSkuInputError(`按「${ALLOCATION_BASIS_LABELS[input.allocation_basis]}」汇总权重须大于 0`);
  }

  const freightAlloc = allocateWithReconciliation(sharedFreight, weights, totalBasisWeight);
  const insuranceAlloc = allocateWithReconciliation(sharedInsurance, weights, totalBasisWeight);
  const portAlloc = allocateWithReconciliation(sharedPortCny, weights, totalBasisWeight);

  const reconciliationParts: string[] = [];
  if (freightAlloc.adjustedIndex !== null) {
    reconciliationParts.push(`运费尾差 ${freightAlloc.residual.toFixed(2)} 归至第 ${freightAlloc.adjustedIndex + 1} 行`);
  }
  if (insuranceAlloc.adjustedIndex !== null) {
    reconciliationParts.push(`保费尾差 ${insuranceAlloc.residual.toFixed(2)} 归至第 ${insuranceAlloc.adjustedIndex + 1} 行`);
  }
  if (portAlloc.adjustedIndex !== null) {
    reconciliationParts.push(`港杂尾差 ${portAlloc.residual.toFixed(2)} CNY 归至第 ${portAlloc.adjustedIndex + 1} 行`);
  }

  const lines: MultiSkuLineResult[] = parsedLines.map((p, idx) => {
    const allocFreight = freightAlloc.amounts[idx]!;
    const allocInsurance = insuranceAlloc.amounts[idx]!;
    const allocPortCny = portAlloc.amounts[idx]!;
    const sharePct = q(p.basisWeight.div(totalBasisWeight).times(100));
    const cifTrade = add(add(p.goodsValue, allocFreight), allocInsurance);
    const dutiableValueCny = round2(mul(cifTrade, fxRate));
    const dutyCny = round2(mul(dutiableValueCny, p.dutyRate));
    const consumptionTaxCny = p.consumptionRate.gt(0)
      ? round2(add(dutiableValueCny, dutyCny).div(sub(d(1), p.consumptionRate)).times(p.consumptionRate))
      : d(0);
    const vatBase = add(add(dutiableValueCny, dutyCny), consumptionTaxCny);
    const vatCny = round2(mul(vatBase, p.vatRate));
    const totalTaxCny = add(add(dutyCny, consumptionTaxCny), vatCny);
    const effectiveTaxRatePct = dutiableValueCny.gt(0)
      ? q(totalTaxCny.div(dutiableValueCny).times(100))
      : null;
    const landedCostCny = add(add(dutiableValueCny, totalTaxCny), allocPortCny);
    const unitLandedCostCny = p.quantity.gt(0) ? q(landedCostCny.div(p.quantity)) : null;

    return {
      sku_id: p.line.sku_id,
      name: p.line.name.trim() || p.line.sku_id,
      hs_code: p.line.hs_code.trim() || '待填 HS',
      quantity: p.quantity,
      unit: p.line.unit.trim() || '件',
      goods_value: p.goodsValue,
      basis_weight: p.basisWeight,
      share_pct: sharePct,
      allocated_freight: allocFreight,
      allocated_insurance: allocInsurance,
      allocated_port_cny: allocPortCny,
      dutiable_value_cny: dutiableValueCny,
      duty_cny: dutyCny,
      consumption_tax_cny: consumptionTaxCny,
      vat_cny: vatCny,
      total_tax_cny: totalTaxCny,
      effective_tax_rate_pct: effectiveTaxRatePct,
      landed_cost_cny: landedCostCny,
      unit_landed_cost_cny: unitLandedCostCny,
    };
  });

  const sum = (pick: (line: MultiSkuLineResult) => Decimal) =>
    lines.reduce((acc, line) => add(acc, pick(line)), d(0));

  const totalGoods = sum((l) => l.goods_value);
  const totalDutiable = sum((l) => l.dutiable_value_cny);
  const totalDuty = sum((l) => l.duty_cny);
  const totalConsumption = sum((l) => l.consumption_tax_cny);
  const totalVat = sum((l) => l.vat_cny);
  const totalTax = sum((l) => l.total_tax_cny);
  const totalLanded = sum((l) => l.landed_cost_cny);

  return {
    trade_currency: input.trade_currency,
    customs_fx_rate: fxRate,
    allocation_basis: input.allocation_basis,
    allocation_basis_label: ALLOCATION_BASIS_LABELS[input.allocation_basis],
    total_basis_weight: totalBasisWeight,
    lines,
    totals: {
      goods_value: totalGoods,
      shared_freight: round2(sharedFreight),
      shared_insurance: round2(sharedInsurance),
      shared_port_charges_cny: round2(sharedPortCny),
      dutiable_value_cny: totalDutiable,
      duty_cny: totalDuty,
      consumption_tax_cny: totalConsumption,
      vat_cny: totalVat,
      total_tax_cny: totalTax,
      effective_tax_rate_pct: totalDutiable.gt(0) ? q(totalTax.div(totalDutiable).times(100)) : null,
      landed_cost_cny: totalLanded,
    },
    reconciliation_note:
      reconciliationParts.length > 0
        ? `分摊保留 2 位小数，已显式做尾差归集：${reconciliationParts.join('；')}。`
        : '各品目分摊合计与总运保/港杂费逐分一致，无舍入尾差。',
  };
}
