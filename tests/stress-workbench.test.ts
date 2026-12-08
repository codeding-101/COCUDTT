import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { d } from '../src/domain/decimal.js';
import type { CostItem } from '../src/domain/cost-item.js';
import type { Scenario } from '../src/domain/scenario.js';
import { analyze } from '../src/engine/analyze.js';
import { compare } from '../src/engine/compare.js';
import { evaluateCounterOffer, runTwoWaySensitivity } from '../src/engine/negotiation.js';
import { evaluateMultiSkuShipment, MultiSkuInputError, type AllocationBasis } from '../src/engine/multi-sku.js';
import { evaluateVarianceReview } from '../src/engine/variance-review.js';
import { calculateMarineInsurance } from '../src/engine/insurance-calc.js';
import { parseProject, toScenario, toScenarios, toTrade } from '../src/data/project-file.js';
import { sampleProjectFile, chinaImportSampleProjectFile } from '../src/data/sample-project.js';
import { TRADE_CASE_STUDIES } from '../src/data/trade-case-library.js';
import { createProjectReport } from '../src/ui/project-report.js';
import { createInternalWorkbook } from '../src/ui/workbook-export.js';
import { newNegotiationState } from '../src/ui/negotiation-panel.js';
import { newMultiSkuState } from '../src/ui/multi-sku-panel.js';
import { newVarianceState } from '../src/ui/variance-panel.js';
import { WorkbenchHistoryStack } from '../src/ui/history-stack.js';
import { booksToRows } from '../src/ui/fx-rows.js';
import { VIRTUAL_FX_BOOKS, VIRTUAL_TAX_PROFILE, VIRTUAL_TRADE } from './fixtures/virtual-trade.js';
import { makeCostItem, makeTrade } from './helpers/factory.js';

function ms(fn: () => void): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

function buildStressItems(count: number): CostItem[] {
  const items: CostItem[] = [];
  for (let i = 0; i < count; i += 1) {
    const v = i % 6;
    const base = {
      cost_id: `stress-item-${i}`,
      cost_name: `大单费用 ${i}`,
      currency: i % 2 === 0 ? 'USD' : 'CNY',
      fx_type: (i % 2 === 0 ? 'CONTRACT' : 'MARKET') as 'CONTRACT' | 'MARKET',
      base_currency: 'CNY',
    };
    if (v === 0) items.push(makeCostItem({ ...base, pricing_method: 'FIXED', amount: '1234.56', cost_category: 'CUSTOM' }));
    else if (v === 1) items.push(makeCostItem({ ...base, pricing_method: 'QTY_X_UNIT', quantity: '12', rate: '45.5', unit: 'CTN', cost_category: 'INLAND_TRANSPORT', trade_node: 'INLAND_TRANSPORT' }));
    else if (v === 2) items.push(makeCostItem({ ...base, pricing_method: 'PERCENT', rate: '0.005', currency: 'CNY', fx_type: 'MARKET', calculation_base: { kind: 'GOODS_VALUE' }, cost_category: 'MAIN_CARRIAGE', trade_node: 'MAIN_CARRIAGE' }));
    else if (v === 3) items.push(makeCostItem({ ...base, pricing_method: 'PER_DAY', days: '21', rate: '95', cost_category: 'DESTINATION_TERMINAL', trade_node: 'DESTINATION_TERMINAL' }));
    else if (v === 4) {
      items.push(
        makeCostItem({
          ...base,
          pricing_method: 'TIERED',
          quantity: '80',
          cost_category: 'ORIGIN_TERMINAL',
          trade_node: 'ORIGIN_TERMINAL',
          tiers: [
            { up_to: '30', rate: '40' },
            { up_to: '70', rate: '32.5' },
            { up_to: null, rate: '25' },
          ],
        }),
      );
    } else {
      items.push(makeCostItem({ ...base, pricing_method: 'ACTUAL', amount: '688.88', cost_category: 'EXPORT_CLEARANCE', trade_node: 'EXPORT_CLEARANCE' }));
    }
  }
  return items;
}

const BASE_SCENARIO: Scenario = {
  id: 'stress-1000',
  trade_id: VIRTUAL_TRADE.id,
  incoterm: 'CIF',
  base_currency: 'CNY',
  quote: { amount: '500000', currency: 'USD', incoterm: 'CIF', included_cost_ids: [], fx_type: 'CONTRACT' },
};

describe('全系统压力测试 · 1. 核心引擎超大规模与持续吞吐', () => {
  it('1,000 笔费用单方案分析与 11 术语全量对比在合理时限内完成且无重复计费', () => {
    const trade = makeTrade({
      items: buildStressItems(1000),
      goods: {
        name: '1000项费用超大型机电整单',
        quantity: '25000',
        unit: 'PCS',
        trade_value: { amount: '400000', currency: 'USD' },
        seller_goods_cost: { amount: '2100000', currency: 'CNY' },
        tax_key: '851830',
      },
    });

    let singleRes: ReturnType<typeof analyze> | undefined;
    const tSingle = ms(() => {
      singleRes = analyze({ trade, scenario: BASE_SCENARIO, taxProfile: VIRTUAL_TAX_PROFILE, fxBooks: VIRTUAL_FX_BOOKS });
    });
    expect(singleRes!.items).toHaveLength(1003); // 1000 用户费用 + 3 项派生税
    // 不变量：没有任何一笔费用同时既计入卖方又计入买方
    expect(singleRes!.items.every((i) => !(i.counts_to_seller && i.counts_to_buyer))).toBe(true);

    let compRes: ReturnType<typeof compare> | undefined;
    const tCompare = ms(() => {
      compRes = compare({ trade, template: BASE_SCENARIO, taxProfile: VIRTUAL_TAX_PROFILE, fxBooks: VIRTUAL_FX_BOOKS });
    });
    expect(compRes!.columns).toHaveLength(11);
    expect(compRes!.columns.every((c) => c.feasible)).toBe(true);

    console.log(`    [STRESS] 1000 笔费用单方案：${tSingle.toFixed(1)} ms | 11 术语对比：${tCompare.toFixed(1)} ms`);
    expect(tSingle).toBeLessThan(1500);
    expect(tCompare).toBeLessThan(8000);
  });

  it('连续 100 轮完整分析 + 11 术语对比热循环吞吐稳定', () => {
    const project = chinaImportSampleProjectFile();
    const trade = toTrade(project);
    const scenario = toScenario(project);
    const scenarios = toScenarios(project);

    const elapsed = ms(() => {
      for (let i = 0; i < 100; i += 1) {
        const comp = compare({
          trade,
          template: scenario,
          scenarios,
          anchor: project.anchor,
          taxProfile: project.tax_profile,
          fxBooks: project.fx_books,
        });
        expect(comp.columns).toHaveLength(11);
      }
    });
    console.log(`    [STRESS] 100 轮 11 术语全量对比：${elapsed.toFixed(1)} ms（均值 ${(elapsed / 100).toFixed(2)} ms/轮）`);
    expect(elapsed).toBeLessThan(5000);
  });
});

describe('全系统压力测试 · 2. 谈判底牌与满格 7×7（49 格）双因素热力矩阵', () => {
  it('100 笔费用项目跑满格 7×7=49 格双因素矩阵，验证性能、中心格精确对齐与单调性', () => {
    const project = sampleProjectFile();
    const extra = buildStressItems(96).map((item, idx) => ({ ...item, cost_id: `extra-${idx}` }));
    project.items.push(...extra);
    const freightItem = project.items.find((i) => i.cost_category === 'MAIN_CARRIAGE')!;
    const fxBook = project.fx_books.find((b) => Object.keys(b.rates).some((p) => p.split('/')[0] !== p.split('/')[1]))!;
    const fxPair = Object.keys(fxBook.rates).find((p) => p.split('/')[0] !== p.split('/')[1])!;

    let matrix: ReturnType<typeof runTwoWaySensitivity> | undefined;
    const elapsed = ms(() => {
      matrix = runTwoWaySensitivity(
        {
          trade: toTrade(project),
          template: toScenario(project),
          scenarios: toScenarios(project),
          anchor: project.anchor,
          incoterms: [project.incoterm],
          taxProfile: project.tax_profile,
          fxBooks: project.fx_books,
        },
        {
          freight_cost_id: freightItem.cost_id,
          fx_book_id: fxBook.id,
          fx_pair: fxPair,
          freight_shifts: ['-30', '-20', '-10', '0', '10', '20', '30'],
          fx_shifts: ['-15', '-10', '-5', '0', '5', '10', '15'],
        },
      );
    });

    expect(matrix!.cells).toHaveLength(7);
    expect(matrix!.cells.every((row) => row.length === 7)).toBe(true);
    const center = matrix!.cells[3]![3]!;
    expect(center.is_baseline).toBe(true);
    expect(center.profit!.toFixed(2)).toBe(matrix!.baseline_profit!.toFixed(2));
    // 同一汇率列上，运费从 -30% 单调升至 +30%，卖方利润应单调非增
    for (let r = 1; r < 7; r += 1) {
      expect(matrix!.cells[r]![3]!.profit!.lte(matrix!.cells[r - 1]![3]!.profit!)).toBe(true);
    }
    console.log(`    [STRESS] 100 笔费用 × 49 格双因素矩阵：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(3000);
  });

  it('极端金额与 99.99% 压价/毛利率反推无 NaN、无 Infinity、无异常崩溃', () => {
    const project = sampleProjectFile();
    project.goods.trade_value.amount = '1000000000'; // 10 亿美元
    project.goods.seller_goods_cost.amount = '750000000';
    project.quote.amount = '1100000000';
    const trade = toTrade(project);
    const scenario = toScenario(project);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const comparison = compare({ trade, template: scenario, scenarios: toScenarios(project), anchor: project.anchor, taxProfile: project.tax_profile, fxBooks: project.fx_books });

    const extreme = evaluateCounterOffer(
      result,
      { discount_pct: '99.99', target_margin_pct: '99.99', target_incoterm: 'DDP' },
      comparison,
    );
    expect(extreme.error).toBeNull();
    expect(extreme.below_breakeven).toBe(true);
    expect(extreme.floor_quote_for_target_margin!.isFinite()).toBe(true);
    expect(extreme.required_cost_reduction!.gt(0)).toBe(true);
  });
});

describe('全系统压力测试 · 3. 多商品一票（Multi-SKU）50 品目极限与守恒定律', () => {
  it('50 品目质数权重 × 3 种分摊口径：逐分守恒（零分差）、高性能且拒绝第 51 行', () => {
    const primes = [
      3, 7, 11, 13, 17, 19, 23, 29, 31, 37,
      41, 43, 47, 53, 59, 61, 67, 71, 73, 79,
      83, 89, 97, 101, 103, 107, 109, 113, 127, 131,
      137, 139, 149, 151, 157, 163, 167, 173, 179, 181,
      191, 193, 197, 199, 211, 223, 227, 229, 233, 239,
    ];
    const lines = primes.map((p, idx) => ({
      sku_id: `SKU-${idx + 1}`,
      name: `高精密度品目 ${idx + 1}`,
      hs_code: `${8400 + idx}.0000`,
      quantity: String(p * 10),
      unit: '件',
      goods_value: String(p * 137.13),
      gross_weight_kg: String(p * 7.31),
      volume_cbm: String((p * 0.19).toFixed(3)),
      duty_rate: idx % 5 === 0 ? '0.25' : '0.08',
      vat_rate: '0.13',
      consumption_tax_rate: idx % 10 === 0 ? '0.15' : '0',
    }));

    const bases: AllocationBasis[] = ['BY_VALUE', 'BY_WEIGHT', 'BY_VOLUME'];
    const elapsed = ms(() => {
      for (const basis of bases) {
        const res = evaluateMultiSkuShipment({
          trade_currency: 'USD',
          customs_fx_rate: '7.2345',
          shared_freight: '19876.53',
          shared_insurance: '1234.57',
          shared_port_charges_cny: '34567.89',
          allocation_basis: basis,
          lines,
        });
        expect(res.lines).toHaveLength(50);
        // 守恒定律：50 行分摊合计必须与总额逐分一致
        const sumFreight = res.lines.reduce((a, l) => a.plus(l.allocated_freight), d(0));
        const sumIns = res.lines.reduce((a, l) => a.plus(l.allocated_insurance), d(0));
        const sumPort = res.lines.reduce((a, l) => a.plus(l.allocated_port_cny), d(0));
        expect(sumFreight.toFixed(2)).toBe('19876.53');
        expect(sumIns.toFixed(2)).toBe('1234.57');
        expect(sumPort.toFixed(2)).toBe('34567.89');
        expect(res.totals.landed_cost_cny.gt(res.totals.dutiable_value_cny)).toBe(true);
      }
    });

    console.log(`    [STRESS] 50 品目 × 3 种分摊口径（150 项计税与尾差守恒）：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(200);

    // 超过 50 品目上限必须明确拒绝
    expect(() =>
      evaluateMultiSkuShipment({
        trade_currency: 'USD',
        customs_fx_rate: '7.1',
        shared_freight: '100',
        shared_insurance: '10',
        shared_port_charges_cny: '100',
        allocation_basis: 'BY_VALUE',
        lines: [...lines, lines[0]!],
      }),
    ).toThrow(MultiSkuInputError);
  });
});

describe('全系统压力测试 · 4. 循环保费不动点恒等式与实付对账批量压测', () => {
  it('100 组极端费率/大额保费满足循环不动点恒等式（CIF - CFR ≡ Insured × r）', () => {
    const cfrs = ['0.01', '1000', '108000.55', '9999999.99', '999999999.99'];
    const markups = ['100', '110', '115.5', '150', '200'];
    const rates = ['0.0001', '0.15', '0.45', '2.5', '19.5'];

    let checked = 0;
    const elapsed = ms(() => {
      for (const cfr of cfrs) {
        for (const markup of markups) {
          for (const rate of rates) {
            const res = calculateMarineInsurance({
              cfr_or_cpt_amount: cfr,
              currency: 'USD',
              markup_pct: markup,
              base_rate_pct: rate,
              extra_rate_pct: '0.05',
              clause: 'ICC_A',
            });
            expect(res.error).toBeNull();
            // 不动点校验：premium === insured_amount * combined_rate（6 位精度舍入差不超过 0.000005）
            const checkPremium = res.insured_amount.times(res.combined_rate);
            expect(res.premium.minus(checkPremium).abs().lte('0.000005')).toBe(true);
            // 恒等式校验：cif - cfr === premium
            expect(res.cif_or_cip_price.minus(res.cfr_or_cpt_amount).minus(res.premium).abs().lte('0.000002')).toBe(true);
            checked += 1;
          }
        }
      }
    });
    expect(checked).toBe(125);
    console.log(`    [STRESS] 125 组极端循环保费不动点校验：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(200);
  });

  it('500 次实付对账压测：占比守恒 100% 且零基准不除零崩溃', () => {
    const project = chinaImportSampleProjectFile();
    const result = analyze({
      trade: toTrade(project),
      scenario: toScenario(project),
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });

    const elapsed = ms(() => {
      for (let i = 0; i < 500; i += 1) {
        const rev = evaluateVarianceReview(result, {
          actual_quote: String(780000 + i * 100),
          actual_freight: String(60000 + i * 50),
          actual_insurance: '2500',
          actual_port_and_local: String(1200 + i * 10),
          actual_import_tax: String(145000 + i * 20),
          actual_fx_rate: '7.28',
          planned_fx_rate: '7.18',
          fx_pair_label: 'USD/CNY',
        });
        expect(rev.error).toBeNull();
        expect(rev.recorded_count).toBe(5);
        const shareSum = rev.lines.reduce((a, l) => a.plus(l.share_of_abs_variance_pct ?? d(0)), d(0));
        expect(shareSum.minus(100).abs().lte('0.01')).toBe(true);
      }
    });
    console.log(`    [STRESS] 500 次实付对账与偏差归因：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(1000);
  });
});

describe('全系统压力测试 · 5. 满配离线 HTML 报告 / 原生 Excel 导出与恶意输入抗压', () => {
  it('200 笔费用 + 5×5 热力矩阵 + 50 品目 + 实付复盘：内部 HTML 报告与原生 Excel 导出性能与安全转义', () => {
    const project = sampleProjectFile();
    project.name = '压测项目 <script>alert("xss")</script> =SUM(A1:A9)';
    project.goods.name = '"><img src=x onerror=alert(1)> 精密阀';
    project.items.push(...buildStressItems(196).map((item, idx) => ({ ...item, cost_id: `rep-${idx}` })));

    const neg = newNegotiationState();
    neg.matrix_enabled = true;
    neg.counter_quote = '102000';
    const multi = newMultiSkuState(project);
    while (multi.lines.length < 50) {
      multi.lines.push({ ...multi.lines[0]!, sku_id: `SKU-${multi.lines.length + 1}`, name: `品目 ${multi.lines.length + 1}` });
    }
    const variance = newVarianceState();
    variance.actual_freight = '9500';
    variance.actual_port_and_local = '3200';

    let html = '';
    const tReport = ms(() => {
      html = createProjectReport(project, '2026-12-08T00:00:00Z', undefined, undefined, undefined, undefined, {
        negotiation: neg,
        multiSku: multi,
        multiSkuTouched: true,
        variance,
      });
    });
    // XSS 必须被彻底转义，不得出现原始可执行标签
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('data-report-section="midterm-workbench"');
    expect(html).toContain('整票合计（50 品目）');

    let xlsxBytes: Uint8Array = new Uint8Array();
    const tXlsx = ms(() => {
      xlsxBytes = createInternalWorkbook(project, '2026-12-08T00:00:00Z');
    });
    expect(xlsxBytes.byteLength).toBeGreaterThan(5000);
    // ZIP 文件头魔数 PK\x03\x04
    expect(xlsxBytes[0]).toBe(0x50);
    expect(xlsxBytes[1]).toBe(0x4b);

    console.log(
      `    [STRESS] 200 笔费用满配报告：HTML ${tReport.toFixed(1)} ms (${(html.length / 1024).toFixed(1)} KB) | Excel ${tXlsx.toFixed(1)} ms (${(xlsxBytes.byteLength / 1024).toFixed(1)} KB)`,
    );
    expect(tReport).toBeLessThan(3000);
    expect(tXlsx).toBeLessThan(3000);
  });

  it('原型污染、畸形 JSON 与超深嵌套载荷全部被严格拦截', () => {
    // 原型污染
    const protoPayload = '{"schema_version":"0.8","__proto__":{"polluted":true}}';
    expect(() => parseProject(protoPayload)).toThrow();
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();

    // 超深嵌套 JSON（100 层）
    const deepJson = '{"a":'.repeat(100) + '1' + '}'.repeat(100);
    expect(() => parseProject(deepJson)).toThrow();

    // 截断/非法数字
    expect(() => parseProject('{"schema_version":"0.8", broken')).toThrow();
  });

  it('WorkbenchHistoryStack 连续 200 次写入严格封顶 30 步且深拷贝零串改', () => {
    const stack = new WorkbenchHistoryStack(30);
    const project = sampleProjectFile();
    const rows = booksToRows(project.fx_books);

    const elapsed = ms(() => {
      for (let i = 0; i < 200; i += 1) {
        project.quote.amount = String(100000 + i);
        stack.record(project, rows, `edit-${i}`);
      }
    });
    expect(stack.undoCount()).toBe(30);

    // 修改当前对象不应污染历史栈中快照
    project.quote.amount = '999999';
    let current = structuredClone(project);
    let currentRows = structuredClone(rows);
    for (let step = 0; step < 30; step += 1) {
      const prev = stack.undo(current, currentRows);
      expect(prev).not.toBeNull();
      expect(prev!.project.quote.amount).toBe(String(100000 + 199 - step));
      current = prev!.project;
      currentRows = prev!.fxRows;
    }
    expect(stack.canUndo()).toBe(false);
    expect(stack.redoCount()).toBe(30);

    for (let step = 0; step < 30; step += 1) {
      const next = stack.redo(current, currentRows);
      expect(next).not.toBeNull();
      current = next!.project;
      currentRows = next!.fxRows;
    }
    expect(current.quote.amount).toBe('999999');
    console.log(`    [STRESS] 历史栈 200 次快照写入 + 60 次撤销/重做：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(500);
  });
});

describe('全系统压力测试 · 6. app.ts 高频交互连击稳定性', () => {
  let html = '';
  const listeners = new Map<string, (e: unknown) => void>();
  const winListeners = new Map<string, (e: unknown) => void>();
  const storage = new Map<string, string>();

  class ElementStub {
    dataset: Record<string, string> = {};
    classList = { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() };
    style: Record<string, string> = {};
    open = false;
    value = '';
    checked = false;
    closest(selector: string) {
      if (selector === '[data-action]' && this.dataset.action) return this;
      return null;
    }
    focus = vi.fn();
    scrollIntoView = vi.fn();
    querySelectorAll() { return []; }
    addEventListener(name: string, fn: (e: unknown) => void) { listeners.set(name, fn); }
  }
  class InputStub extends ElementStub { type = 'text'; }
  class SelectStub extends ElementStub {}
  class TextAreaStub extends ElementStub {}

  beforeEach(() => {
    vi.resetModules();
    html = '';
    listeners.clear();
    winListeners.clear();
    storage.clear();
    const root = {
      hidden: false,
      ownerDocument: {
        createElement: () => {
          const content = { markup: '', querySelectorAll: () => [] };
          return {
            content,
            get innerHTML() { return content.markup; },
            set innerHTML(v: string) { content.markup = v; },
          };
        },
      },
      querySelectorAll: () => [],
      replaceChildren(fragment: { markup: string }) { html = fragment.markup; },
      addEventListener: (name: string, fn: (e: unknown) => void) => listeners.set(name, fn),
      insertAdjacentElement: vi.fn(),
    };
    vi.stubGlobal('HTMLElement', ElementStub);
    vi.stubGlobal('HTMLInputElement', InputStub);
    vi.stubGlobal('HTMLSelectElement', SelectStub);
    vi.stubGlobal('HTMLTextAreaElement', TextAreaStub);
    vi.stubGlobal('HTMLDetailsElement', ElementStub);
    vi.stubGlobal('document', {
      querySelector: (sel: string) => (sel === '#app' ? root : null),
      querySelectorAll: () => [],
      activeElement: null,
      body: new ElementStub(),
      createElement: vi.fn(() => new ElementStub()),
    });
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    });
    vi.stubGlobal('window', {
      addEventListener: (name: string, fn: (e: unknown) => void) => winListeners.set(name, fn),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function clickAction(action: string, extra: Record<string, string> = {}) {
    const btn = new ElementStub();
    btn.dataset = { action, ...extra };
    listeners.get('click')!({ target: btn });
  }

  it('连续 40 次高频工作台交互连击（案例切换、术语切换、撤销/重做、5×5热力矩阵、多品目增行、实付对账）零异常崩溃', async () => {
    const app = await import('../src/ui/app.js');
    app.start();

    const terms = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];
    const elapsed = ms(() => {
      // 1. 依次载入全部 4 套实战案例
      for (const study of TRADE_CASE_STUDIES) {
        clickAction('load-case-study', { caseId: study.id });
        expect(html).not.toContain('无法继续显示页面');
      }
      // 2. 连续切换 10 个贸易术语
      for (const t of terms) {
        clickAction('switch-incoterm', { incoterm: t });
      }
      // 3. 连续 10 步撤销 + 10 步重做
      for (let i = 0; i < 10; i += 1) clickAction('undo-edit');
      for (let i = 0; i < 10; i += 1) clickAction('redo-edit');
      // 4. 开启 5×5 热力矩阵 + 连加 5 行多品目 + 填入并清空实付
      clickAction('toggle-negotiation-matrix');
      for (let i = 0; i < 5; i += 1) clickAction('multisku-add-line');
      clickAction('variance-fill-sample');
      clickAction('variance-clear');
    });

    expect(html).toContain('data-two-way-matrix');
    expect(html).toContain('整票合计（7 品目）');
    expect(html).not.toContain('无法继续显示页面');
    console.log(`    [STRESS] 40+ 次真实 UI 交互连击（含 4 案例 + 10 术语 + 20 步撤回重做 + 25 格矩阵）：${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(6000);
  });
});
