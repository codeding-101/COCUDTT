import type Decimal from 'decimal.js';
import { add, d, mul, q, sub, type Numeric } from '../domain/decimal.js';
import type { Incoterm } from '../domain/enums.js';
import type { AnalysisResult } from './analyze.js';
import { compare, type CompareInput, type Comparison, type ComparisonColumn } from './compare.js';
import { computeTradeMetrics } from './trade-metrics.js';

export interface CounterOfferInput {
  /** 客户直接报出的还盘总价（与当前基准币种一致）；与 discount_pct 二选一，优先使用 counter_quote */
  counter_quote?: Numeric | null;
  /** 客户要求降价百分比（如 "5" 表示降价 5%，即报价 × 0.95） */
  discount_pct?: Numeric | null;
  /** 卖方希望守住的目标销售毛利率百分比（如 "15" 表示 15%） */
  target_margin_pct?: Numeric | null;
  /** 可选：客户要求切换到的目标贸易术语（需在 comparison 中存在） */
  target_incoterm?: Incoterm | null;
}

export interface TermSwitchNegotiation {
  from_incoterm: Incoterm;
  to_incoterm: Incoterm;
  feasible: boolean;
  checks_passed: boolean;
  issues: string[];
  target_existing_quote: Decimal | null;
  /** 目标术语下卖方承担费用（扣除出口退税后净成本） */
  target_seller_cost: Decimal | null;
  /** 相比当前术语，卖方需额外承担的成本增量（正值表示卖方负担增加） */
  seller_cost_delta: Decimal | null;
  /** 为维持与当前术语同等卖方净利，目标术语下的建议报价底线 */
  quote_for_same_profit: Decimal | null;
  /** 为守住目标毛利率，目标术语下的建议报价底线 */
  quote_for_target_margin: Decimal | null;
  /** 目标术语现有报价相对“同等净利底线”的差额（正值表示现有报价有盈余，负值表示需加价） */
  existing_vs_same_profit_delta: Decimal | null;
}

export interface CounterOfferResult {
  currency: string;
  incoterm: Incoterm;
  /** 基准报价（基准币种） */
  baseline_quote: Decimal | null;
  /** 基准卖方净成本（含货值与卖方费用、扣退税） */
  baseline_seller_cost: Decimal | null;
  /** 基准卖方利润 */
  baseline_profit: Decimal | null;
  /** 基准卖方销售毛利率（%） */
  baseline_margin_pct: Decimal | null;
  /** 还盘报价（基准币种） */
  counter_quote: Decimal | null;
  /** 报价变动额（counter_quote - baseline_quote） */
  quote_delta: Decimal | null;
  /** 报价变动百分比（%） */
  quote_delta_pct: Decimal | null;
  /** 按还盘价成交后的卖方净利（仅当卖方成本可确定且不含未决费用阻断） */
  counter_profit: Decimal | null;
  /** 按还盘价成交后的卖方销售毛利率（%） */
  counter_margin_pct: Decimal | null;
  /** 利润变化额 */
  profit_delta: Decimal | null;
  /** 是否低于静态盈亏平衡报价 */
  below_breakeven: boolean | null;
  /** 静态盈亏平衡报价（卖方净成本） */
  breakeven_quote: Decimal | null;
  /** 守住目标毛利率所需的最低报价底线：seller_cost / (1 - target_margin_rate) */
  floor_quote_for_target_margin: Decimal | null;
  /** 若必须接受还盘价且守住目标毛利率，卖方采购价或费用需压降的最小金额 */
  required_cost_reduction: Decimal | null;
  /** 需压降金额占基准采购净价的比例（%） */
  required_reduction_vs_goods_pct: Decimal | null;
  /** 跨术语谈判切换分析（仅当指定了 target_incoterm 且不同于当前术语） */
  term_switch: TermSwitchNegotiation | null;
  /** 无法精确测算或需提示业务员的说明 */
  notes: string[];
  /** 输入错误（若非 null 则不产出误导性结论） */
  error: string | null;
}

function parseFinite(value: Numeric | null | undefined, label: string): Decimal | null {
  if (value === null || value === undefined) return null;
  const raw = typeof value === 'string' ? value.trim() : String(value);
  if (raw === '') return null;
  try {
    const parsed = d(raw);
    if (!parsed.isFinite()) throw new Error(`${label}须为有限数字`);
    return parsed;
  } catch {
    throw new Error(`${label}须为有效数字`);
  }
}

function findColumn(comparison: Comparison | null | undefined, incoterm: Incoterm): ComparisonColumn | null {
  if (!comparison) return null;
  return comparison.columns.find((c) => c.incoterm === incoterm) ?? null;
}

function sellerNetCostFromColumn(col: ComparisonColumn | null): Decimal | null {
  if (!col || !col.feasible || !col.result) return null;
  if (col.result.seller.margin === null) return null;
  return sub(col.result.seller.revenue, col.result.seller.margin);
}

/**
 * 客户还盘反推与跨术语谈判底牌计算器。
 * 严守“未知不补零”：若基准卖方利润为 null（如存在未决费用或缺失报价），不猜测成本底线。
 */
export function evaluateCounterOffer(
  result: AnalysisResult,
  input: CounterOfferInput,
  comparison?: Comparison | null,
): CounterOfferResult {
  const currency = result.base_currency;
  const incoterm = result.incoterm;
  const metrics = computeTradeMetrics(result, undefined, '');
  const baselineQuote = result.seller.revenue;
  const baselineProfit = result.seller.margin;
  const baselineSellerCost = baselineProfit !== null ? sub(baselineQuote, baselineProfit) : null;
  const baselineMarginPct = metrics.gross_margin_rate !== null ? q(metrics.gross_margin_rate.times(100)) : null;
  const breakevenQuote = metrics.breakeven_quote_with_rebate ?? metrics.breakeven_quote_ex_rebate;
  const notes: string[] = [];

  const emptyBase = (error: string): CounterOfferResult => ({
    currency,
    incoterm,
    baseline_quote: baselineQuote,
    baseline_seller_cost: baselineSellerCost,
    baseline_profit: baselineProfit,
    baseline_margin_pct: baselineMarginPct,
    counter_quote: null,
    quote_delta: null,
    quote_delta_pct: null,
    counter_profit: null,
    counter_margin_pct: null,
    profit_delta: null,
    below_breakeven: null,
    breakeven_quote: breakevenQuote,
    floor_quote_for_target_margin: null,
    required_cost_reduction: null,
    required_reduction_vs_goods_pct: null,
    term_switch: null,
    notes,
    error,
  });

  let directQuote: Decimal | null = null;
  let discountPct: Decimal | null = null;
  let targetMarginPct: Decimal | null = null;
  try {
    directQuote = parseFinite(input.counter_quote, '客户还盘价');
    discountPct = parseFinite(input.discount_pct, '还盘降价比例');
    targetMarginPct = parseFinite(input.target_margin_pct, '目标销售毛利率');
  } catch (err) {
    return emptyBase(err instanceof Error ? err.message : '谈判参数无效');
  }

  if (directQuote !== null && directQuote.lte(0)) {
    return emptyBase('客户还盘价须大于 0');
  }
  if (discountPct !== null && (discountPct.lte(-100) || discountPct.gte(100))) {
    return emptyBase('降价比例须介于 -100% 与 100% 之间（正数表示客户压价，负数表示加价）');
  }
  if (targetMarginPct !== null && (targetMarginPct.lt(0) || targetMarginPct.gte(100))) {
    return emptyBase('目标销售毛利率须在 0%（含）至 100%（不含）之间');
  }

  let counterQuote: Decimal | null = null;
  if (directQuote !== null) {
    counterQuote = q(directQuote);
  } else if (discountPct !== null) {
    const factor = sub(d(1), discountPct.div(100));
    counterQuote = q(mul(baselineQuote, factor));
  }

  if (baselineSellerCost === null) {
    notes.push('当前方案存在待确认费用或未定项，卖方净成本与底线暂不可确定，不补零估算。');
  } else {
    notes.push('反推假设卖方净成本不随合同报价按比例浮动；若含按报价比例计收的佣金、保险或出口税，请同步在主工作台核对。');
  }

  const quoteDelta = counterQuote !== null ? sub(counterQuote, baselineQuote) : null;
  const quoteDeltaPct =
    quoteDelta !== null && !baselineQuote.isZero()
      ? q(quoteDelta.div(baselineQuote.abs()).times(100))
      : null;

  const counterProfit =
    counterQuote !== null && baselineSellerCost !== null ? sub(counterQuote, baselineSellerCost) : null;
  const counterMarginPct =
    counterProfit !== null && counterQuote !== null && !counterQuote.isZero()
      ? q(counterProfit.div(counterQuote).times(100))
      : null;
  const profitDelta =
    counterProfit !== null && baselineProfit !== null ? sub(counterProfit, baselineProfit) : null;
  const belowBreakeven =
    counterQuote !== null && baselineSellerCost !== null ? counterQuote.lt(baselineSellerCost) : null;

  let floorQuoteForTargetMargin: Decimal | null = null;
  let requiredCostReduction: Decimal | null = null;
  let requiredReductionVsGoodsPct: Decimal | null = null;

  if (targetMarginPct !== null && baselineSellerCost !== null) {
    const retention = sub(d(1), targetMarginPct.div(100));
    floorQuoteForTargetMargin = q(baselineSellerCost.div(retention));
    if (counterQuote !== null) {
      // To achieve targetMarginPct at counterQuote, max allowed seller cost = counterQuote * (1 - targetMarginPct/100)
      const maxAllowedCost = q(mul(counterQuote, retention));
      const reduction = sub(baselineSellerCost, maxAllowedCost);
      requiredCostReduction = reduction.gt(0) ? reduction : d(0);
      if (requiredCostReduction.gt(0) && result.seller.goods_cost !== null && !result.seller.goods_cost.isZero()) {
        requiredReductionVsGoodsPct = q(requiredCostReduction.div(result.seller.goods_cost).times(100));
      }
    }
  }

  let termSwitch: TermSwitchNegotiation | null = null;
  if (input.target_incoterm && input.target_incoterm !== incoterm) {
    const targetCol = findColumn(comparison, input.target_incoterm);
    if (!targetCol) {
      notes.push(`当前方案对比中未包含 ${input.target_incoterm}，无法计算跨术语底线。`);
    } else {
      const targetSellerCost = sellerNetCostFromColumn(targetCol);
      const sellerCostDelta =
        targetSellerCost !== null && baselineSellerCost !== null
          ? sub(targetSellerCost, baselineSellerCost)
          : null;
      const quoteForSameProfit =
        targetSellerCost !== null && baselineProfit !== null
          ? add(targetSellerCost, baselineProfit)
          : null;
      const quoteForTargetMargin =
        targetSellerCost !== null && targetMarginPct !== null
          ? q(targetSellerCost.div(sub(d(1), targetMarginPct.div(100))))
          : null;
      const existingQuote = targetCol.feasible ? targetCol.quote_amount : null;
      const existingVsSameProfit =
        existingQuote !== null && quoteForSameProfit !== null
          ? sub(existingQuote, quoteForSameProfit)
          : null;
      termSwitch = {
        from_incoterm: incoterm,
        to_incoterm: input.target_incoterm,
        feasible: targetCol.feasible,
        checks_passed: targetCol.decision_ready,
        issues: [...(targetCol.infeasible_reason ? [targetCol.infeasible_reason] : []), ...targetCol.decision_issues],
        target_existing_quote: existingQuote,
        target_seller_cost: targetSellerCost,
        seller_cost_delta: sellerCostDelta,
        quote_for_same_profit: quoteForSameProfit,
        quote_for_target_margin: quoteForTargetMargin,
        existing_vs_same_profit_delta: existingVsSameProfit,
      };
    }
  }

  return {
    currency,
    incoterm,
    baseline_quote: baselineQuote,
    baseline_seller_cost: baselineSellerCost,
    baseline_profit: baselineProfit,
    baseline_margin_pct: baselineMarginPct,
    counter_quote: counterQuote,
    quote_delta: quoteDelta,
    quote_delta_pct: quoteDeltaPct,
    counter_profit: counterProfit,
    counter_margin_pct: counterMarginPct,
    profit_delta: profitDelta,
    below_breakeven: belowBreakeven,
    breakeven_quote: breakevenQuote,
    floor_quote_for_target_margin: floorQuoteForTargetMargin,
    required_cost_reduction: requiredCostReduction,
    required_reduction_vs_goods_pct: requiredReductionVsGoodsPct,
    term_switch: termSwitch,
    notes,
    error: null,
  };
}

// ---------- 汇率 × 运价双因素敏感性热力矩阵 ----------

export interface TwoWaySensitivityRequest {
  freight_cost_id: string;
  fx_book_id: string;
  fx_pair: string;
  /** 运费变化百分比数组（例如 ['-10', '-5', '0', '5', '10']），最多 7 档 */
  freight_shifts: readonly string[];
  /** 汇率变化百分比数组（例如 ['-6', '-3', '0', '3', '6']），最多 7 档 */
  fx_shifts: readonly string[];
}

export interface TwoWayCell {
  freight_shift: string;
  fx_shift: string;
  is_baseline: boolean;
  feasible: boolean;
  checks_passed: boolean;
  quote: Decimal | null;
  profit: Decimal | null;
  margin_pct: Decimal | null;
  buyer_payment: Decimal | null;
  import_tax: Decimal | null;
  error: string | null;
}

export interface TwoWaySensitivityResult {
  version: '1.0';
  incoterm: Incoterm;
  base_currency: string;
  freight_label: string;
  fx_label: string;
  freight_shifts: string[];
  fx_shifts: string[];
  /** rows[freightIndex][fxIndex] */
  cells: TwoWayCell[][];
  baseline_profit: Decimal | null;
  baseline_buyer_payment: Decimal | null;
}

function cloneCompareInput(input: CompareInput): CompareInput {
  return JSON.parse(JSON.stringify(input)) as CompareInput;
}

function validateShifts(shifts: readonly string[], label: string, allowMinus100: boolean): string[] {
  if (shifts.length === 0 || shifts.length > 7) {
    throw new Error(`${label}变化档位需为 1–7 个`);
  }
  return shifts.map((raw) => {
    const n = parseFinite(raw, label);
    if (n === null) throw new Error(`${label}存在空档位`);
    if (allowMinus100 ? n.lt(-100) : n.lte(-100)) {
      throw new Error(allowMinus100 ? `${label}不能低于 -100%` : `${label}须大于 -100%`);
    }
    return n.toString();
  });
}

/**
 * 汇率 × 运价双因素敏感性矩阵：每格复用完整 compare() 引擎重算，不近似插值、不修改原项目。
 */
export function runTwoWaySensitivity(
  input: CompareInput,
  request: TwoWaySensitivityRequest,
): TwoWaySensitivityResult {
  const freightShifts = validateShifts(request.freight_shifts, '运费', true);
  const fxShifts = validateShifts(request.fx_shifts, '汇率', false);
  const baseSnapshot = cloneCompareInput(input);
  const incoterm = baseSnapshot.incoterms?.[0] ?? baseSnapshot.template.incoterm;

  const freightItems = baseSnapshot.trade.items.filter((i) => i.cost_id === request.freight_cost_id);
  if (freightItems.length !== 1) throw new Error('所选运费项目不存在或编号重复');
  const freightItem = freightItems[0]!;
  if (
    !['MAIN_CARRIAGE', 'INLAND_TRANSPORT', 'DESTINATION_TRANSPORT'].includes(freightItem.cost_category) ||
    freightItem.is_goods_value ||
    freightItem.source === 'DERIVED'
  ) {
    throw new Error('请选择明确的运输费用项作为运价维度');
  }

  const fxBooks = baseSnapshot.fxBooks.filter((b) => b.id === request.fx_book_id);
  if (fxBooks.length !== 1) throw new Error('所选汇率表不存在或编号重复');
  const fxBook = fxBooks[0]!;
  const baseRateRaw = fxBook.rates[request.fx_pair];
  if (baseRateRaw === undefined) throw new Error('所选汇率行不存在');
  const baseRate = parseFinite(baseRateRaw, '基准汇率');
  if (baseRate === null || baseRate.lte(0)) throw new Error('基准汇率须大于 0');

  const baselineComp = compare({ ...baseSnapshot, incoterms: [incoterm] });
  const baselineCol = baselineComp.columns[0];
  const baselineProfit = baselineCol?.feasible ? baselineCol.seller.margin : null;
  const baselineBuyerPayment = baselineCol?.feasible ? baselineCol.buyer.landed_cost_with_tax : null;

  const cells: TwoWayCell[][] = freightShifts.map((fShift) => {
    const fFactor = add(d(1), d(fShift).div(100));
    return fxShifts.map((xShift) => {
      const xFactor = add(d(1), d(xShift).div(100));
      const isBaseline = d(fShift).isZero() && d(xShift).isZero();
      try {
        const scenarioInput = cloneCompareInput(baseSnapshot);
        scenarioInput.incoterms = [incoterm];
        // Scale freight item
        const item = scenarioInput.trade.items.find((i) => i.cost_id === request.freight_cost_id)!;
        if (item.pricing_method === 'FIXED' || item.pricing_method === 'ACTUAL') {
          if (item.amount === undefined) throw new Error('运费金额未填写');
          const amt = parseFinite(item.amount, '运费金额')!;
          if (amt.lt(0)) throw new Error('不支持对负运费做比例缩放');
          item.amount = q(mul(amt, fFactor)).toString();
        } else if (item.pricing_method === 'TIERED') {
          if (!item.tiers?.length) throw new Error('阶梯运费缺少档位');
          item.tiers = item.tiers.map((tier) => ({
            ...tier,
            rate: q(mul(d(tier.rate), fFactor)).toString(),
          }));
        } else {
          if (item.rate === undefined) throw new Error('运费费率未填写');
          item.rate = q(mul(d(item.rate), fFactor)).toString();
        }
        // Scale FX rate
        const book = scenarioInput.fxBooks.find((b) => b.id === request.fx_book_id)!;
        book.rates[request.fx_pair] = q(mul(baseRate, xFactor)).toString();

        const comp = compare(scenarioInput);
        const col = comp.columns[0];
        if (!col || !col.feasible) {
          return {
            freight_shift: fShift,
            fx_shift: xShift,
            is_baseline: isBaseline,
            feasible: false,
            checks_passed: false,
            quote: null,
            profit: null,
            margin_pct: null,
            buyer_payment: null,
            import_tax: null,
            error: col?.infeasible_reason ?? '该组合下方案不可行',
          };
        }
        const profit = col.seller.margin;
        const quote = col.quote_amount;
        const marginPct =
          profit !== null && quote !== null && !quote.isZero()
            ? q(profit.div(quote).times(100))
            : null;
        return {
          freight_shift: fShift,
          fx_shift: xShift,
          is_baseline: isBaseline,
          feasible: true,
          checks_passed: col.decision_ready,
          quote,
          profit,
          margin_pct: marginPct,
          buyer_payment: col.buyer.landed_cost_with_tax,
          import_tax: col.import_tax_total,
          error: null,
        };
      } catch (err) {
        return {
          freight_shift: fShift,
          fx_shift: xShift,
          is_baseline: isBaseline,
          feasible: false,
          checks_passed: false,
          quote: null,
          profit: null,
          margin_pct: null,
          buyer_payment: null,
          import_tax: null,
          error: err instanceof Error ? err.message : '组合计算失败',
        };
      }
    });
  });

  return {
    version: '1.0',
    incoterm,
    base_currency: baselineComp.base_currency,
    freight_label: `${freightItem.cost_name}（${freightItem.currency}）`,
    fx_label: `${fxBook.name} · ${fxBook.type} · ${request.fx_pair} = ${baseRateRaw}`,
    freight_shifts: freightShifts,
    fx_shifts: fxShifts,
    cells,
    baseline_profit: baselineProfit,
    baseline_buyer_payment: baselineBuyerPayment,
  };
}
