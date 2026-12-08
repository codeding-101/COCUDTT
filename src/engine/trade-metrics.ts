import type Decimal from 'decimal.js';
import { add, d, div, sub, sum, type Numeric } from '../domain/decimal.js';
import type { CurrencyCode } from '../domain/enums.js';
import type { AnalysisResult } from './analyze.js';

/**
 * 面向外贸定价与进口核价的财务及单位经济指标。
 * 全部由已完成的 AnalysisResult 按 decimal.js 6位中间精度派生；
 * 分母非正或采购成本未知时明确返回 null，绝不补零或估算。
 */
export interface TradeMetrics {
  quantity: Decimal | null;
  unit: string;
  base_currency: CurrencyCode;
  /** 单位核算报价 = 核算报价 ÷ 商品数量 */
  unit_quote: Decimal | null;
  /** 单位卖方利润（含退税）= 卖方利润 ÷ 商品数量 */
  unit_seller_margin: Decimal | null;
  /** 单位买方落地成本（含税）= 买方总支付 ÷ 商品数量 */
  unit_buyer_landed_with_tax: Decimal | null;
  /** 单位买方落地成本（不含可抵扣增值税）= 不含可抵扣税落地成本 ÷ 商品数量 */
  unit_buyer_landed_ex_deductible: Decimal | null;
  /** 卖方毛利率（含退税，小数表示，如 0.1234 = 12.34%）= 卖方利润 ÷ 报价收入 */
  gross_margin_rate: Decimal | null;
  /** 卖方不含退税毛利率 = 不含退税利润 ÷ 报价收入 */
  gross_margin_rate_ex_rebate: Decimal | null;
  /** 卖方成本加成率（含退税）= 卖方利润 ÷ (采购成本 + 卖方承担费用) */
  markup_rate: Decimal | null;
  /** 卖方承担费用占报价收入比 = 卖方承担费用 ÷ 报价收入 */
  seller_cost_ratio: Decimal | null;
  /** 静态盈亏平衡报价（不含退税）= 采购成本 + 卖方承担费用 */
  breakeven_quote_ex_rebate: Decimal | null;
  /** 静态盈亏平衡报价（含退税与资金占用）= 采购成本 + 卖方承担费用 − 出口退税 + 退税资金占用 */
  breakeven_quote_with_rebate: Decimal | null;
  /** 是否存在以报价金额为基数的激活百分比费用（提示盈亏平衡为当前静态费用参考） */
  has_quote_dependent_fees: boolean;
  /** 进口税费总额（关税 + 消费税 + 增值税，不论承担方） */
  import_tax_total: Decimal;
  /** 综合进口税负率 = 进口税费总额 ÷ 海关完税价格 */
  effective_import_tax_rate: Decimal | null;
  /** 买方实付税费占总支付比 = 买方承担进口税费 ÷ 买方总支付 */
  buyer_tax_share: Decimal | null;
}

function parsePositiveQuantity(quantity: Numeric | undefined): Decimal | null {
  if (quantity === undefined || quantity === null) return null;
  const text = String(quantity).trim();
  if (!text) return null;
  try {
    const parsed = d(text);
    return parsed.isFinite() && parsed.gt(0) ? parsed : null;
  } catch {
    return null;
  }
}

export function computeTradeMetrics(
  result: AnalysisResult,
  quantity: Numeric | undefined,
  unit: string,
): TradeMetrics {
  const qty = parsePositiveQuantity(quantity);
  const s = result.seller;
  const b = result.buyer;
  const revenuePositive = s.revenue.gt(0);

  const unit_quote = qty !== null ? div(s.revenue, qty) : null;
  const unit_seller_margin = qty !== null && s.margin !== null ? div(s.margin, qty) : null;
  const unit_buyer_landed_with_tax = qty !== null ? div(b.landed_cost_with_tax, qty) : null;
  const unit_buyer_landed_ex_deductible = qty !== null ? div(b.landed_cost_ex_deductible, qty) : null;

  const gross_margin_rate = revenuePositive && s.margin !== null ? div(s.margin, s.revenue) : null;
  const gross_margin_rate_ex_rebate =
    revenuePositive && s.margin_ex_rebate !== null ? div(s.margin_ex_rebate, s.revenue) : null;
  const seller_cost_ratio = revenuePositive ? div(s.cost_total, s.revenue) : null;

  const sellerTotalCost = s.goods_cost !== null ? add(s.goods_cost, s.cost_total) : null;
  const markup_rate =
    sellerTotalCost !== null && sellerTotalCost.gt(0) && s.margin !== null
      ? div(s.margin, sellerTotalCost)
      : null;

  const breakeven_quote_ex_rebate = sellerTotalCost;
  const breakeven_quote_with_rebate =
    sellerTotalCost !== null
      ? add(sub(sellerTotalCost, s.rebate_total), s.rebate_lag_cost)
      : null;

  const has_quote_dependent_fees = result.items.some(
    (entry) =>
      entry.exclusion === null &&
      entry.item.pricing_method === 'PERCENT' &&
      entry.item.calculation_base?.kind === 'QUOTE_AMOUNT',
  );

  const import_tax_total = sum([
    result.import_tax.duty,
    result.import_tax.consumption_tax,
    result.import_tax.vat,
  ]);
  const effective_import_tax_rate = result.dutiable_value.value.gt(0)
    ? div(import_tax_total, result.dutiable_value.value)
    : null;

  const buyerTaxTotal = sum([b.duty_total, b.consumption_tax_total, b.vat_total]);
  const buyer_tax_share = b.landed_cost_with_tax.gt(0)
    ? div(buyerTaxTotal, b.landed_cost_with_tax)
    : null;

  return {
    quantity: qty,
    unit: unit.trim(),
    base_currency: result.base_currency,
    unit_quote,
    unit_seller_margin,
    unit_buyer_landed_with_tax,
    unit_buyer_landed_ex_deductible,
    gross_margin_rate,
    gross_margin_rate_ex_rebate,
    markup_rate,
    seller_cost_ratio,
    breakeven_quote_ex_rebate,
    breakeven_quote_with_rebate,
    has_quote_dependent_fees,
    import_tax_total,
    effective_import_tax_rate,
    buyer_tax_share,
  };
}
