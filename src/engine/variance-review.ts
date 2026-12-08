import type Decimal from 'decimal.js';
import { add, d, q, sub, type Numeric } from '../domain/decimal.js';
import type { AnalysisResult } from './analyze.js';

export type VarianceCategory =
  | 'QUOTE'
  | 'MAIN_FREIGHT'
  | 'INSURANCE'
  | 'PORT_AND_LOCAL'
  | 'IMPORT_TAX';

export interface ActualsInput {
  /** 实付/实收合同货款（基准币种），留空表示未录入实付 */
  actual_quote?: Numeric | null;
  /** 实付国际主运费（基准币种） */
  actual_freight?: Numeric | null;
  /** 实付国际运输保险费（基准币种） */
  actual_insurance?: Numeric | null;
  /** 实付港杂/查验/滞箱/清关/内陆等其他费用合计（基准币种） */
  actual_port_and_local?: Numeric | null;
  /** 报关单实缴进口税费合计（关税+消费税+增值税，基准币种） */
  actual_import_tax?: Numeric | null;
  /** 实际结汇/购汇汇率（仅用于偏差提示，不自动改写上方金额） */
  actual_fx_rate?: Numeric | null;
  /** 对应测算基准汇率（如商业汇率） */
  planned_fx_rate?: Numeric | null;
  /** 汇率标签（如 USD/CNY） */
  fx_pair_label?: string;
}

export type VarianceDirection = 'UNFAVORABLE' | 'FAVORABLE' | 'ON_PLAN' | 'UNRECORDED';

export interface VarianceLine {
  category: VarianceCategory;
  label: string;
  plan: Decimal | null;
  actual: Decimal | null;
  /** actual - plan（仅当 plan 与 actual 均有值） */
  variance: Decimal | null;
  /** (actual - plan) / |plan| × 100 */
  variance_pct: Decimal | null;
  /** 对买方总成本或整体超支的影响方向 */
  direction: VarianceDirection;
  /** 该项偏差占全部已录入成本项绝对偏差之和的比重（%） */
  share_of_abs_variance_pct: Decimal | null;
  note: string;
}

export interface VarianceReviewResult {
  currency: string;
  incoterm: string;
  lines: VarianceLine[];
  recorded_count: number;
  total_categories: number;
  /** 已录入实付项对应的测算合计（不含未录入项，严守未知不补零） */
  recorded_plan_subtotal: Decimal | null;
  /** 已录入实付项的实际合计 */
  recorded_actual_subtotal: Decimal | null;
  /** 已录入项净偏差（actual - plan，正数表示净超支） */
  recorded_net_variance: Decimal | null;
  /** 汇率波动提示（若同时填写了计划汇率与实际结汇汇率） */
  fx_variance: {
    pair_label: string;
    plan_rate: Decimal;
    actual_rate: Decimal;
    delta: Decimal;
    delta_pct: Decimal;
  } | null;
  /** 按绝对偏差从大到小排序的主要归因摘要 */
  top_drivers: string[];
  error: string | null;
}

function parseOptional(value: Numeric | null | undefined, label: string): Decimal | null {
  if (value === null || value === undefined) return null;
  const raw = typeof value === 'string' ? value.trim() : String(value);
  if (raw === '') return null;
  let parsed: Decimal;
  try {
    parsed = d(raw);
  } catch {
    throw new Error(`${label}须为有效数字`);
  }
  if (!parsed.isFinite() || parsed.lt(0)) {
    throw new Error(`${label}须为非负有限数字`);
  }
  return parsed;
}

/**
 * 从当前 AnalysisResult 提取测算基准，并与实付对账数据逐项做 Plan vs Actual 差异归因。
 * 严守“未知不补零”：未录入实付的科目保持 null，不按 0 计入节约或超支。
 */
export function evaluateVarianceReview(
  result: AnalysisResult,
  input: ActualsInput,
): VarianceReviewResult {
  const currency = result.base_currency;
  const incoterm = result.incoterm;

  const sumByCategories = (cats: readonly string[]): Decimal =>
    result.items
      .filter((i) => !i.item.is_goods_value && i.item.source !== 'DERIVED' && cats.includes(i.item.cost_category))
      .reduce((acc, i) => add(acc, i.base_amount), d(0));

  const planQuote = result.seller.revenue;
  const planFreight = sumByCategories(['MAIN_CARRIAGE']);
  const planInsurance = sumByCategories(['INSURANCE']);
  const planPortAndLocal = result.items
    .filter(
      (i) =>
        !i.item.is_goods_value &&
        i.item.source !== 'DERIVED' &&
        i.item.cost_category !== 'MAIN_CARRIAGE' &&
        i.item.cost_category !== 'INSURANCE',
    )
    .reduce((acc, i) => add(acc, i.base_amount), d(0));
  const planImportTax = add(add(result.import_tax.duty, result.import_tax.consumption_tax), result.import_tax.vat);

  try {
    const actualQuote = parseOptional(input.actual_quote, '实际合同金额');
    const actualFreight = parseOptional(input.actual_freight, '实付国际主运费');
    const actualInsurance = parseOptional(input.actual_insurance, '实付国际保险费');
    const actualPortAndLocal = parseOptional(input.actual_port_and_local, '实付港杂/查验/滞箱等杂费');
    const actualImportTax = parseOptional(input.actual_import_tax, '实缴进口税费');
    const actualFx = parseOptional(input.actual_fx_rate, '实际结汇/购汇汇率');
    const plannedFx = parseOptional(input.planned_fx_rate, '测算基准汇率');

    const rawEntries: {
      category: VarianceCategory;
      label: string;
      plan: Decimal | null;
      actual: Decimal | null;
      note: string;
    }[] = [
      {
        category: 'QUOTE',
        label: '合同成交金额',
        plan: planQuote,
        actual: actualQuote,
        note: '合同约定报价与最终发票/收付金额核对',
      },
      {
        category: 'MAIN_FREIGHT',
        label: '国际主运费',
        plan: planFreight,
        actual: actualFreight,
        note: '海空运干线运费（货代账单实付 vs 测算）',
      },
      {
        category: 'INSURANCE',
        label: '国际运输保险费',
        plan: planInsurance,
        actual: actualInsurance,
        note: '保单实付保费 vs 测算保费',
      },
      {
        category: 'PORT_AND_LOCAL',
        label: '港杂、清关、内陆与滞箱等费用',
        plan: planPortAndLocal,
        actual: actualPortAndLocal,
        note: '含起运/目的港杂费、THC、查验费、滞箱/滞港费与内陆拖车',
      },
      {
        category: 'IMPORT_TAX',
        label: '进口税费合计（关税+消费税+增值税）',
        plan: planImportTax,
        actual: actualImportTax,
        note: '海关税款缴款书实缴合计 vs 测算税额',
      },
    ];

    const prelim = rawEntries.map((entry) => {
      const hasBoth = entry.plan !== null && entry.actual !== null;
      const variance = hasBoth ? sub(entry.actual!, entry.plan!) : null;
      const variancePct =
        variance !== null && entry.plan !== null && !entry.plan.isZero()
          ? q(variance.div(entry.plan.abs()).times(100))
          : null;
      const direction: VarianceDirection =
        variance === null
          ? 'UNRECORDED'
          : variance.gt(0)
            ? 'UNFAVORABLE'
            : variance.lt(0)
              ? 'FAVORABLE'
              : 'ON_PLAN';
      return { ...entry, variance, variance_pct: variancePct, direction };
    });

    const totalAbsVariance = prelim.reduce(
      (acc, l) => (l.variance !== null ? add(acc, l.variance.abs()) : acc),
      d(0),
    );

    const lines: VarianceLine[] = prelim.map((l) => ({
      ...l,
      share_of_abs_variance_pct:
        l.variance !== null && totalAbsVariance.gt(0)
          ? q(l.variance.abs().div(totalAbsVariance).times(100))
          : null,
    }));

    const recorded = lines.filter((l) => l.variance !== null);
    const recordedPlanSubtotal =
      recorded.length > 0 ? recorded.reduce((acc, l) => add(acc, l.plan!), d(0)) : null;
    const recordedActualSubtotal =
      recorded.length > 0 ? recorded.reduce((acc, l) => add(acc, l.actual!), d(0)) : null;
    const recordedNetVariance =
      recordedPlanSubtotal !== null && recordedActualSubtotal !== null
        ? sub(recordedActualSubtotal, recordedPlanSubtotal)
        : null;

    let fxVariance: VarianceReviewResult['fx_variance'] = null;
    if (actualFx !== null && plannedFx !== null && plannedFx.gt(0)) {
      const fxDelta = sub(actualFx, plannedFx);
      fxVariance = {
        pair_label: input.fx_pair_label?.trim() || '商业/结汇汇率',
        plan_rate: plannedFx,
        actual_rate: actualFx,
        delta: fxDelta,
        delta_pct: q(fxDelta.div(plannedFx).times(100)),
      };
    }

    const topDrivers = [...recorded]
      .filter((l) => l.variance !== null && !l.variance.isZero())
      .sort((a, b) => b.variance!.abs().comparedTo(a.variance!.abs()))
      .slice(0, 3)
      .map((l) => {
        const sign = l.variance!.gt(0) ? '+' : '';
        const tag = l.variance!.gt(0) ? '超支' : '节约';
        const share = l.share_of_abs_variance_pct !== null ? `（占总绝对偏差 ${l.share_of_abs_variance_pct.toFixed(1)}%）` : '';
        return `${l.label}${tag} ${sign}${l.variance!.toFixed(2)} ${currency}${share}`;
      });

    if (fxVariance !== null && !fxVariance.delta.isZero()) {
      const sign = fxVariance.delta.gt(0) ? '+' : '';
      topDrivers.push(
        `汇率波动：${fxVariance.pair_label} 由 ${fxVariance.plan_rate.toString()} 变动至 ${fxVariance.actual_rate.toString()}（${sign}${fxVariance.delta_pct.toFixed(2)}%）`,
      );
    }

    return {
      currency,
      incoterm,
      lines,
      recorded_count: recorded.length,
      total_categories: lines.length,
      recorded_plan_subtotal: recordedPlanSubtotal,
      recorded_actual_subtotal: recordedActualSubtotal,
      recorded_net_variance: recordedNetVariance,
      fx_variance: fxVariance,
      top_drivers: topDrivers,
      error: null,
    };
  } catch (err) {
    return {
      currency,
      incoterm,
      lines: [],
      recorded_count: 0,
      total_categories: 5,
      recorded_plan_subtotal: null,
      recorded_actual_subtotal: null,
      recorded_net_variance: null,
      fx_variance: null,
      top_drivers: [],
      error: err instanceof Error ? err.message : '实付对账输入无效',
    };
  }
}
