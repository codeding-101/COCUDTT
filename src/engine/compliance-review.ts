import { INCOTERMS_2020_MATRIX, type IncotermObligationProfile } from '../domain/incoterms-matrix.js';
import type { Scenario } from '../domain/scenario.js';
import type { TaxProfile } from '../domain/tax-profile.js';
import type { Trade } from '../domain/trade.js';
import type { AnalysisResult } from './analyze.js';
import { isChinaImport } from './tax/china-import.js';

export interface ComplianceAdvisory {
  id: string;
  level: 'WARN' | 'INFO';
  clause: string;
  title: string;
  detail: string;
  recommendation: string;
}

export interface ComplianceReview {
  profile: IncotermObligationProfile;
  advisories: ComplianceAdvisory[];
}

export interface ComplianceReviewInput {
  trade: Trade;
  scenario: Scenario;
  result: AnalysisResult;
  taxProfile: TaxProfile;
}

/**
 * 基于 ICC Incoterms® 2020 实务指南与当前交易上下文的只读合规核查。
 * 不改变任何计费结果、告警码或决策排名，仅提供专业外贸风控参考。
 */
export function reviewIncotermCompliance(input: ComplianceReviewInput): ComplianceReview {
  const { trade, scenario, result, taxProfile } = input;
  const term = scenario.incoterm;
  const profile = INCOTERMS_2020_MATRIX[term];
  const advisories: ComplianceAdvisory[] = [];
  const china = isChinaImport(taxProfile);

  const hasContainerEvidence =
    scenario.facts?.loading_mode === 'FCL' ||
    scenario.facts?.loading_mode === 'LCL' ||
    trade.items.some((item) => item.container_charge !== undefined);

  if (!profile.container_suitable && hasContainerEvidence && profile.container_alternative !== null) {
    advisories.push({
      id: 'CONTAINER_SEA_RULE_MISUSE',
      level: 'WARN',
      clause: 'Incoterms® 2020 导言 · A2/A3',
      title: `集装箱货物使用 ${term} 存在交货与风险真空`,
      detail: `当前交易已标记整箱/拼箱装载或集装箱收费，而 ${term} 仅以“装运港船边/船上”作为交货与风险转移点。实务中集装箱通常在起运港堆场/场站即交付承运人，采用 ${term} 会导致卖方在失去货物实际控制权后仍承担堆场至装船期间的货损风险。`,
      recommendation: `ICC 官方建议集装箱货物改用 ${profile.container_alternative}（货交承运人 / 运费付至 / 运费和保险费付至），并在合同中明确集装箱堆场交接点。`,
    });
  }

  if (profile.cost_risk_separated) {
    advisories.push({
      id: 'COST_RISK_SEPARATION',
      level: 'INFO',
      clause: 'Incoterms® 2020 C组 A2/A3/A4',
      title: `${term} 属于“风险与费用分离”术语，存在两个临界点`,
      detail: `货损灭失风险在起运地装船或交付第一承运人时即转移给买方，卖方支付运费至指定目的港/目的地并不代表卖方保证货物安全抵达目的地。`,
      recommendation: '合同中应同时明确起运装运港/交货地点与运费支付终点，并核对运单签发与到港后额外费用的归属。',
    });
  }

  if (term === 'CIF') {
    advisories.push({
      id: 'CIF_MINIMUM_COVER',
      level: 'INFO',
      clause: 'Incoterms® 2020 CIF A5',
      title: 'CIF 默认最低险别仅为 ICC(C)（平安险级别）',
      detail: 'Incoterms® 2020 保留 CIF 的最低投保标准为协会货物条款 (C) 及合同价 110%，仅承保列明重大意外风险，不涵盖偷窃、短量、雨淋、破碎等常见货损。',
      recommendation: '若为高货值成品或易损货物，建议在合同中明确要求升级至 ICC(A) 一切险或改用 CIP 术语。',
    });
  } else if (term === 'CIP') {
    advisories.push({
      id: 'CIP_UPGRADED_COVER',
      level: 'INFO',
      clause: 'Incoterms® 2020 CIP A5',
      title: 'CIP 自 2020 版起默认要求 ICC(A) 一切险保障',
      detail: '相比 CIF，CIP 2020 将卖方默认投保义务提高至协会货物条款 (A) 或等效一切险，保额至少为合同价 110% 且应以合同币种投保。',
      recommendation: '请核对保费报价是否按 ICC(A) 费率测算，以及买方是否享有直接向保险人索赔的权利。',
    });
  }

  if (term === 'EXW') {
    advisories.push({
      id: 'EXW_EXPORT_CLEARANCE_RISK',
      level: 'WARN',
      clause: 'Incoterms® 2020 EXW A2/B7',
      title: 'EXW 要求买方承担卖方场所装货与出口清关风险',
      detail: '跨境贸易中，境外买方往往不具备出口国报关主体资格，且在卖方场地由买方操作装货容易产生安全与货损争议。',
      recommendation: '跨境采购建议优先评估改用 FCA（卖方场所交货），由卖方完成装车及出口清关手续。',
    });
  }

  if (term === 'DDP') {
    advisories.push({
      id: 'DDP_IMPORT_ENTITY_AND_VAT',
      level: 'WARN',
      clause: 'Incoterms® 2020 DDP A7/B7',
      title: china ? '中国一般贸易进口下 DDP 存在报关主体与 VAT 抵扣障碍' : 'DDP 下卖方需具备进口国清关与纳税主体资格',
      detail: china
        ? `境外卖方通常无法直接作为中国境内收货人办理一般贸易进口清关；${taxProfile.import.vatDeductibleForBuyer ? '同时当前已勾选“买方进口增值税可抵扣”，DDP 由卖方承担税款时，买方可能无法取得合规抵扣凭证。' : '税款缴纳与报关抬头安排须与代理协议严格一致。'}`
        : '若卖方在进口国无税务登记或进口资质，可能无法合法完成清关或退抵进口环节增值税。',
      recommendation: '实务中若买方为境内进口主体，建议对比改用 DAP 或 DPU，由买方办理进口清关并抵扣进项增值税。',
    });
  }

  if (term === 'FCA' && trade.carriage_mode === 'SEA') {
    advisories.push({
      id: 'FCA_ON_BOARD_BL_OPTION',
      level: 'INFO',
      clause: 'Incoterms® 2020 FCA A6/B6',
      title: '海运 FCA + 信用证结算可启用 2020 版“已装船提单”条款',
      detail: 'Incoterms® 2020 在 FCA A6/B6 中新增机制：双方可约定由买方指示其承运人在装船后向卖方签发带有已装船批注的提单（On-board B/L），以满足银行信用证交单要求。',
      recommendation: '若采用 L/C 结算且计划用 FCA 替代 FOB，请务必在买卖合同中写明该指示条款。',
    });
  }

  if (term === 'DPU') {
    advisories.push({
      id: 'DPU_UNLOADING_CAPABILITY',
      level: 'INFO',
      clause: 'Incoterms® 2020 DPU A2/A9',
      title: 'DPU 是唯一要求卖方负责目的地卸货的术语',
      detail: '货物从到达运输工具卸载完成前，卸货作业费用与卸货过程中的货损风险均由卖方承担。',
      recommendation: '签订合同前请确认卖方在指定卸货地点具备卸货设备/代理能力，并明确免箱期与滞港费责任。',
    });
  }

  if (result.dutiable_value.components.some((c) => c.basis === 'INSURANCE_FALLBACK')) {
    advisories.push({
      id: 'CUSTOMS_INSURANCE_FALLBACK_ONLY',
      level: 'INFO',
      clause: '海关计税估价口径',
      title: '已按比例计提海关估算保费，不代表实际投保保障',
      detail: '完税价格中按（货价+运费）比例计提的估算保险费仅用于估算进口税基，不产生实际商业保单，也未计入买卖双方商业现金成本。',
      recommendation: '如需真实货运保障，请另行核实保单条款并将实际保费录入费用明细。',
    });
  }

  return { profile, advisories };
}
