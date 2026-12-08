import type Decimal from 'decimal.js';
import { add, d, q, sub, type Numeric } from '../domain/decimal.js';

export type InsuranceClauseLevel = 'ICC_C' | 'ICC_B' | 'ICC_A';

export interface InsuranceClauseSpec {
  level: InsuranceClauseLevel;
  name: string;
  en_name: string;
  incoterms_note: string;
  typical_rate_range: string;
  coverage_summary: string;
}

export const INSURANCE_CLAUSES: Record<InsuranceClauseLevel, InsuranceClauseSpec> = {
  ICC_C: {
    level: 'ICC_C',
    name: '协会货物条款 (C) · 最低险别',
    en_name: 'Institute Cargo Clauses (C)',
    incoterms_note: 'Incoterms® 2020 CIF A5 强制最低要求（除非合同另有约定）',
    typical_rate_range: '参考区间约 0.15% – 0.35%（因航线/货类/免赔额而异）',
    coverage_summary: '承保火灾爆炸、搁浅沉没、倾覆出轨、碰撞、共同海损牺牲与抛货等列明重大意外风险，不保偷窃提货不着或淡水雨淋。',
  },
  ICC_B: {
    level: 'ICC_B',
    name: '协会货物条款 (B) · 水渍/中等险别',
    en_name: 'Institute Cargo Clauses (B)',
    incoterms_note: '介于 (C) 与 (A) 之间，可由买卖双方在 CIF/CIP 合同中协商选用',
    typical_rate_range: '参考区间约 0.25% – 0.55%',
    coverage_summary: '在 (C) 基础上扩展地震火山雷电、浪击落海、海水/湖水/河水进入船舱或集装箱、装卸整件落海全损。',
  },
  ICC_A: {
    level: 'ICC_A',
    name: '协会货物条款 (A) · 一切险（最高基本险）',
    en_name: 'Institute Cargo Clauses (A)',
    incoterms_note: 'Incoterms® 2020 CIP A5 强制最低要求（较 2010 版显著提高）',
    typical_rate_range: '参考区间约 0.35% – 0.85%（易碎/高值精密货可能更高）',
    coverage_summary: '承保除除外责任（故意不当行为、自然损耗、包装不当、延迟、破产等）外的一切外来原因导致的货损，高值集装箱与空运件推荐采用。',
  },
};

export interface InsuranceCalcInput {
  /** 投保计算基数（CFR 价或 CPT 价，即货值 + 国际主运费），须 > 0 */
  cfr_or_cpt_amount: Numeric;
  /** 币种代码（如 USD） */
  currency: string;
  /** 投保加成比例（%），ICC 2020 A5 默认最低 110%，即加成 10%（此处输入 110 表示 110% 投保） */
  markup_pct: Numeric;
  /** 基本险费率（%），例如输入 "0.4" 表示 0.4%（即 0.004） */
  base_rate_pct: Numeric;
  /** 可选附加险费率（%），例如战争险/罢工险 "0.05" 表示 0.05%，留空或 0 表示不投保附加险 */
  extra_rate_pct?: Numeric;
  /** 选用险别条款 */
  clause: InsuranceClauseLevel;
  /** 当前项目已录入的保险费（同币种，可选，用于差额对照） */
  current_project_insurance?: Numeric | null;
}

export interface InsuranceCalcResult {
  currency: string;
  clause: InsuranceClauseSpec;
  cfr_or_cpt_amount: Decimal;
  /** 投保加成系数（如 110% -> 1.10） */
  markup_factor: Decimal;
  /** 合并保险费率（小数，如 0.45% -> 0.0045） */
  combined_rate: Decimal;
  /** 精确循环反推 CIF / CIP 价 = CFR / (1 - k × r) */
  cif_or_cip_price: Decimal;
  /** 投保金额（保额）= CIF × k */
  insured_amount: Decimal;
  /** 精确保险费 = 保额 × r = CIF - CFR */
  premium: Decimal;
  /** 简化非循环估算保费 = CFR × k × r（供对照循环差异） */
  simple_premium: Decimal;
  /** 循环公式与简化估算的保费差额 */
  circular_difference: Decimal;
  /** 与当前项目已录入保费的差额（precision - current），若未提供或币种不同则为 null */
  vs_current_delta: Decimal | null;
  /** 可审计公式说明 */
  formula_steps: string[];
  error: string | null;
}

function parseField(raw: Numeric | undefined, label: string, allowZero: boolean): Decimal {
  if (raw === undefined || String(raw).trim() === '') {
    throw new Error(`${label}未填写`);
  }
  let n: Decimal;
  try {
    n = d(typeof raw === 'string' ? raw.trim() : raw);
  } catch {
    throw new Error(`${label}须为有效数字`);
  }
  if (!n.isFinite()) throw new Error(`${label}须为有限数字`);
  if (allowZero ? n.lt(0) : n.lte(0)) {
    throw new Error(allowZero ? `${label}不能为负数` : `${label}须大于 0`);
  }
  return n;
}

/**
 * 国际货运保险 CIF / CIP 110% 加成循环保费精确计算器（decimal.js）。
 *
 * 国际实务标准公式：
 * - k = 投保加成比例 / 100（ICC Incoterms® 2020 A5 规定最低 k = 1.10）
 * - r = (基本险费率% + 附加险费率%) / 100
 * - CIF = CFR / (1 - k × r)
 * - 保额 = CIF × k
 * - 保费 = 保额 × r = CIF - CFR
 */
export function calculateMarineInsurance(input: InsuranceCalcInput): InsuranceCalcResult {
  const clause = INSURANCE_CLAUSES[input.clause];
  const emptyErr = (error: string): InsuranceCalcResult => ({
    currency: input.currency,
    clause,
    cfr_or_cpt_amount: d(0),
    markup_factor: d(0),
    combined_rate: d(0),
    cif_or_cip_price: d(0),
    insured_amount: d(0),
    premium: d(0),
    simple_premium: d(0),
    circular_difference: d(0),
    vs_current_delta: null,
    formula_steps: [],
    error,
  });

  try {
    const cfr = parseField(input.cfr_or_cpt_amount, 'CFR/CPT 计算基数（货值+主运费）', false);
    const markupPct = parseField(input.markup_pct, '投保加成比例（%）', false);
    const baseRatePct = parseField(input.base_rate_pct, '基本险费率（%）', true);
    const extraRatePct =
      input.extra_rate_pct !== undefined && String(input.extra_rate_pct).trim() !== ''
        ? parseField(input.extra_rate_pct, '附加险费率（%）', true)
        : d(0);

    if (markupPct.lt(100) || markupPct.gt(200)) {
      return emptyErr('投保加成比例通常在 100% – 200% 之间（Incoterms® 2020 默认最低 110%）');
    }
    const totalRatePct = add(baseRatePct, extraRatePct);
    if (totalRatePct.lte(0) || totalRatePct.gte(20)) {
      return emptyErr('合并保险费率（%）须大于 0% 且小于 20%');
    }

    const k = markupPct.div(100);
    const r = totalRatePct.div(100);
    // 中间系数 k×r 与分母 1-k×r 保持 decimal.js 全精度，避免超巨额货值下第 7 位舍入误差放大
    const kr = k.times(r);
    const denom = d(1).minus(kr);
    if (denom.lte(0)) {
      return emptyErr('加成系数 × 费率须小于 1，无法求解循环保费');
    }

    const cifRaw = cfr.div(denom);
    const cif = q(cifRaw);
    const insuredAmount = q(cifRaw.times(k));
    const premium = q(cifRaw.minus(cfr));
    const simplePremium = q(cfr.times(k).times(r));
    const circularDiff = q(sub(premium, simplePremium));

    let vsCurrentDelta: Decimal | null = null;
    if (
      input.current_project_insurance !== undefined &&
      input.current_project_insurance !== null &&
      String(input.current_project_insurance).trim() !== ''
    ) {
      try {
        const current = d(String(input.current_project_insurance).trim());
        if (current.isFinite() && current.gte(0)) {
          vsCurrentDelta = q(sub(premium, current));
        }
      } catch {
        vsCurrentDelta = null;
      }
    }

    const formulaSteps = [
      `合并费率 r = (${baseRatePct.toString()}% + ${extraRatePct.toString()}%) = ${totalRatePct.toString()}%（小数 ${r.toFixed(6)}）；投保系数 k = ${k.toFixed(2)}`,
      `CIF/CIP 价 = ${cfr.toFixed(2)} ÷ (1 − ${k.toFixed(2)} × ${r.toFixed(6)}) = ${cif.toFixed(2)} ${input.currency}`,
      `投保金额（保额）= ${cif.toFixed(2)} × ${k.toFixed(2)} = ${insuredAmount.toFixed(2)} ${input.currency}`,
      `精确循环保费 = ${cif.toFixed(2)} − ${cfr.toFixed(2)} = ${premium.toFixed(2)} ${input.currency}（较简化公式多 ${circularDiff.toFixed(2)} ${input.currency}）`,
    ];

    return {
      currency: input.currency,
      clause,
      cfr_or_cpt_amount: cfr,
      markup_factor: k,
      combined_rate: r,
      cif_or_cip_price: cif,
      insured_amount: insuredAmount,
      premium,
      simple_premium: simplePremium,
      circular_difference: circularDiff,
      vs_current_delta: vsCurrentDelta,
      formula_steps: formulaSteps,
      error: null,
    };
  } catch (err) {
    return emptyErr(err instanceof Error ? err.message : '保险参数无效');
  }
}
