import { chinaImportSampleProjectFile, sampleProjectFile } from './sample-project.js';
import type { ProjectFile } from './project-file.js';

export interface TradeCaseStudy {
  id: string;
  badge: string;
  title: string;
  incoterm_focus: string;
  scenario_summary: string;
  learning_points: string[];
  recommended_checks: string;
  build: () => ProjectFile;
}

/**
 * 外贸实战与国际贸易教学沙盘案例库（纯合成脱敏教学数据）。
 * 覆盖外贸实务与 ICC Incoterms® 2020 教学中最具代表性的 4 个高频风险与核价场景。
 */
export const TRADE_CASE_STUDIES: readonly TradeCaseStudy[] = [
  {
    id: 'container-fob-vs-fca',
    badge: '集装箱高频误区',
    title: '整箱（FCL）误用 FOB vs 改用 FCA 堆场交货',
    incoterm_focus: 'FOB / FCA',
    scenario_summary: '海运 40HQ 集装箱进口工业机电配件，传统习惯签了 FOB，但货柜在装船前已移交码头堆场，存在装船前货损责任真空与起运港 THC 争议。',
    learning_points: [
      '观察合规核查区触发的「集装箱货物误用 FOB/CFR/CIF」ICC 2020 警示',
      '在 11 术语对比表中一键切换 FCA，对比起运港 THC 与装船前风险转移节点差异',
      '实务应对：信用证（L/C）下可结合 Incoterms® 2020 FCA A6/B6 约定买方指示承运人签发已装船提单',
    ],
    recommended_checks: '载入后请查看「Incoterms® 2020 合规提醒」与「11 术语对比表」',
    build: () => {
      const p = chinaImportSampleProjectFile();
      p.name = '实战案例：集装箱整箱误用 FOB（对比 FCA）';
      p.incoterm = 'FOB';
      p.carriage_mode = 'SEA';
      p.goods.name = '工业机电阀体（40HQ 集装箱整箱）';
      p.goods.quantity = '800';
      p.goods.unit = '台';
      p.goods.trade_value = { amount: '120000', currency: 'USD' };
      p.goods.seller_goods_cost = { amount: '92000', currency: 'USD' };
      p.quote = { ...p.quote, amount: '120000', currency: 'USD', named_place: 'Rotterdam Port' };
      p.facts = {
        ...p.facts,
        loading_mode: 'FCL',
      };
      return p;
    },
  },
  {
    id: 'high-value-cip-vs-cif',
    badge: '险别差异实战',
    title: '高值精密设备 CIP（ICC A 一切险）vs CIF（ICC C 最低险）',
    incoterm_focus: 'CIP / CIF',
    scenario_summary: '多式联运进口高价值精密光学仪器，对比 CIF 仅强制投保最低 (C) 险与 Incoterms® 2020 CIP 强制升级为最高 (A) 一切险的保费及风险覆盖差异。',
    learning_points: [
      'Incoterms® 2020 核心修订：CIP 默认投保标准已从 ICC(C) 提升至 ICC(A) 一切险，保额至少为合同价 110%',
      '在「CIF/CIP 保费核对」面板中测算 110% 循环保费并对比 (C) 险与 (A) 险成本差',
      '注意 C 组术语「费用终点（目的港/目的地）与风险转移点（起运地交承运人）分离」原则',
    ],
    recommended_checks: '载入后请展开「CIF/CIP 110% 保费核对」与「A/B 义务矩阵」',
    build: () => {
      const p = chinaImportSampleProjectFile();
      p.name = '实战案例：高值精密仪器 CIP（ICC A）vs CIF（ICC C）';
      p.incoterm = 'CIP';
      p.carriage_mode = 'MULTIMODAL';
      p.goods.name = '精密光学检测仪（高值防震木箱）';
      p.goods.quantity = '12';
      p.goods.unit = '套';
      p.goods.trade_value = { amount: '240000', currency: 'USD' };
      p.goods.seller_goods_cost = { amount: '185000', currency: 'USD' };
      p.quote = { ...p.quote, amount: '252500', currency: 'USD', named_place: 'Shanghai Pudong Airport / CFS' };
      p.facts = {
        ...p.facts,
        loading_mode: 'FCL',
      };
      return p;
    },
  },
  {
    id: 'ddp-import-tax-trap',
    badge: '进口税负陷阱',
    title: 'DDP 完税后交货：卖方承担进口税与境外清关资格风险',
    incoterm_focus: 'DDP / DAP',
    scenario_summary: '海外卖方应买方要求报出 DDP 含税门到门价，但未充分计入目的国关税、进口增值税（且境外卖方可能无法抵扣进项增值税）与清关资质障碍。',
    learning_points: [
      '对比 DDP 与 DAP 的卖方净利、保本报价与买方落地总支付差异',
      '观察合规核查提示：境外卖方通常无目的国海关进出口权，难以直接作为进口商申报及抵扣进口 VAT',
      '在「谈判底牌」面板中用跨术语切换（DDP → DAP / CIF）一键反推合理调价幅度',
    ],
    recommended_checks: '载入后请查看「谈判底牌 · 跨术语切换」与「合规核查」',
    build: () => {
      const p = chinaImportSampleProjectFile();
      p.name = '实战案例：DDP 含税交货税负与清关资质陷阱';
      p.incoterm = 'DDP';
      p.carriage_mode = 'SEA';
      p.goods.name = '特种工程塑料颗粒（一般贸易进口）';
      p.goods.quantity = '25';
      p.goods.unit = '吨';
      p.goods.trade_value = { amount: '85000', currency: 'USD' };
      p.goods.seller_goods_cost = { amount: '68000', currency: 'USD' };
      p.quote = { ...p.quote, amount: '115000', currency: 'USD', named_place: 'Suzhou Industrial Park Warehouse' };
      p.facts = {
        ...p.facts,
        loading_mode: 'FCL',
      };
      return p;
    },
  },
  {
    id: 'export-margin-negotiation',
    badge: '外贸报价谈判',
    title: '客户压价 6% 谈判沙盘：守住 15% 目标毛利率与海运波动评估',
    incoterm_focus: 'CIF',
    scenario_summary: '标准海运 CIF 报价遇客户还盘压价 6% 且近期海运费与美元汇率剧烈波动，需要迅速算出盈亏底线、最大可让利空间以及运价×汇率双因素风险区间。',
    learning_points: [
      '在「谈判底牌」输入客户压价 6% 与目标毛利率 15%，立即得出需压降的采购/费用底线',
      '点击「生成 5×5 双因素热力矩阵」，直观定位运费上涨与汇率贬值叠加时的亏损红区',
      '在「实付对账复盘」中演练出货后货代加收滞箱费时的偏差归因',
    ],
    recommended_checks: '载入后请点击快捷导航「谈判底牌」并生成 5×5 热力矩阵',
    build: () => {
      const p = sampleProjectFile();
      p.name = '实战案例：CIF 报价客户还盘压价 6% 谈判沙盘';
      p.goods.name = '不锈钢精密泵阀（出口常规单）';
      p.goods.quantity = '1000';
      p.goods.unit = '套';
      p.goods.trade_value = { amount: '100000', currency: 'USD' };
      p.goods.seller_goods_cost = { amount: '78000', currency: 'USD' };
      p.quote = { ...p.quote, amount: '112000', currency: 'USD', named_place: 'Hamburg Port' };
      return p;
    },
  },
  {
    id: 'cn-export-cif-rebate',
    badge: '中国出口退税报价',
    title: '中国外贸出口整柜（40HQ）CIF 含 13% 退税与换汇成本核价',
    incoterm_focus: 'CIF / FOB',
    scenario_summary: '外贸公司向国内工厂含税采购 15,000 件全棉针织服装（750 箱装 1×40HQ），以 L/C + CIF 报美元价，需同步核算 13% 出口退税、退税账期资金占用、110% 循环保费与出口换汇成本。',
    learning_points: [
      '在「财务比率与单位经济」及摘要卡片查看「出口换汇成本（CNY/USD）」并与结汇汇率 7.15 对比盈利安全边际',
      '在高级设置「中国出口退税配置」中切换外贸企业（免退税）与生产企业（免抵退税），或将退税率改 0 观察无专票影响',
      '展开「中国出口正向报价与装柜核价」一键按目标毛利反推 EXW/FCA/FOB/CFR/CIF/CIP/DDP 报价并生成英文发盘邮件',
    ],
    recommended_checks: '载入后请查看「出口换汇成本」并点击快捷导航「出口核价」',
    build: () => {
      const p = sampleProjectFile();
      p.name = '实战案例：中国出口整柜 CIF 含 13% 退税核价';
      p.incoterm = 'CIF';
      p.carriage_mode = 'SEA';
      p.base_currency = 'CNY';
      p.export_date = '2026-09-15';
      p.tax_profile.import.calculationMode = 'LEGACY';
      p.tax_profile.export.rebate = {
        entityType: 'TRADING',
        vatRates: { fallback: '0.13' },
        rebateRates: { fallback: '0.13' },
        rebateLagDays: 60,
        sellerFundingRate: '0.045',
      };
      p.goods.name = '全棉针织服装（750 箱 / 1×40HQ）';
      p.goods.quantity = '15000';
      p.goods.unit = 'PCS';
      p.goods.tax_key = '6109100022';
      p.goods.trade_value = { amount: '98500', currency: 'USD' };
      p.goods.seller_goods_cost = { amount: '600000', currency: 'CNY' };
      p.quote = { amount: '102650', currency: 'USD', fx_type: 'CONTRACT', fx_date: '2026-09-15', named_place: 'Toronto Port' };
      p.fx_books = [
        {
          id: 'fx-contract',
          name: '商业结汇汇率',
          type: 'CONTRACT',
          date: '2026-09-01',
          rates: { 'USD/CNY': '7.1500' },
        },
        {
          id: 'fx-customs',
          name: '海关适用汇率 2026-09',
          type: 'CUSTOMS',
          date: '2026-09-15',
          valid_from: '2026-09-01',
          valid_to: '2026-09-30',
          rates: { 'USD/CNY': '7.1200' },
        },
      ];
      p.items = [
        { ...p.items[0]!, amount: '98500' },
        { ...p.items[1]!, cost_name: '国际海运费（40HQ）', amount: '3800' },
        { ...p.items[2]!, cost_name: '货运保险费（110% 投保）', amount: '350' },
        {
          cost_id: 'domestic-export-pack',
          cost_name: '国内拖车、报关、商检与港杂费',
          cost_category: 'ORIGIN_TERMINAL',
          trade_node: 'ORIGIN_TERMINAL',
          pricing_method: 'FIXED',
          amount: '12800',
          currency: 'CNY',
          fx_type: 'CONTRACT',
          base_currency: 'CNY',
          tax_included: false,
          responsibility: 'SELLER',
          responsibility_source: 'USER_OVERRIDE',
          included_in_quoted_price: true,
          is_custom: true,
          source: 'USER',
        },
      ];
      p.facts = { ...p.facts, loading_mode: 'FCL' };
      return p;
    },
  },
];

export function findTradeCaseStudy(id: string): TradeCaseStudy | undefined {
  return TRADE_CASE_STUDIES.find((c) => c.id === id);
}
