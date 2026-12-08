import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chinaImportSampleProjectFile, sampleProjectFile } from '../src/data/sample-project.js';
import { toScenario, toScenarios, toTrade } from '../src/data/project-file.js';
import { analyze } from '../src/engine/analyze.js';
import { compare } from '../src/engine/compare.js';
import { evaluateCounterOffer, runTwoWaySensitivity } from '../src/engine/negotiation.js';
import { evaluateMultiSkuShipment, MultiSkuInputError } from '../src/engine/multi-sku.js';
import { evaluateVarianceReview } from '../src/engine/variance-review.js';
import { projectCustomerQuote } from '../src/data/customer-quote.js';
import { emptyCustomerQuoteFields } from '../src/domain/customer-quote.js';

describe('中期工作台 · 客户还盘反推与双因素热力矩阵', () => {
  it('精确反推客户压价后的卖方净利、目标毛利报价底线与需压降成本', () => {
    const project = sampleProjectFile();
    const trade = toTrade(project);
    const scenario = toScenario(project);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const comparison = compare({
      trade,
      template: scenario,
      scenarios: toScenarios(project),
      anchor: project.anchor,
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });

    expect(result.seller.margin).not.toBeNull();
    const sellerCost = result.seller.revenue.minus(result.seller.margin!);

    // 客户要求压价 10%，目标毛利率 20%
    const co = evaluateCounterOffer(
      result,
      { discount_pct: '10', target_margin_pct: '20', target_incoterm: 'FOB' },
      comparison,
    );
    expect(co.error).toBeNull();
    const expectedCounter = result.seller.revenue.times('0.9').toDecimalPlaces(6);
    expect(co.counter_quote!.toFixed(2)).toBe(expectedCounter.toFixed(2));
    expect(co.counter_profit!.toFixed(2)).toBe(expectedCounter.minus(sellerCost).toFixed(2));

    // 目标毛利率 20% 对应报价底线 = sellerCost / 0.8
    const expectedFloor = sellerCost.div('0.8').toDecimalPlaces(6);
    expect(co.floor_quote_for_target_margin!.toFixed(2)).toBe(expectedFloor.toFixed(2));

    // 跨术语分析：CIF -> FOB
    expect(co.term_switch).not.toBeNull();
    expect(co.term_switch!.from_incoterm).toBe('CIF');
    expect(co.term_switch!.to_incoterm).toBe('FOB');
    if (co.term_switch!.feasible && co.term_switch!.target_seller_cost) {
      // FOB 下卖方不承担国际主运费与保险，因此卖方净成本低于 CIF
      expect(co.term_switch!.seller_cost_delta!.lt(0)).toBe(true);
      expect(co.term_switch!.quote_for_same_profit!.toFixed(2)).toBe(
        co.term_switch!.target_seller_cost.plus(result.seller.margin!).toFixed(2),
      );
    }
  });

  it('当基准卖方采购成本未知（margin 为 null）时严守未知不补零，不臆测底线', () => {
    const project = chinaImportSampleProjectFile();
    project.goods.seller_goods_cost.amount = '';
    const trade = toTrade(project);
    const scenario = toScenario(project);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    expect(result.seller.margin).toBeNull();

    const co = evaluateCounterOffer(result, { discount_pct: '5', target_margin_pct: '15' });
    expect(co.error).toBeNull();
    expect(co.counter_profit).toBeNull();
    expect(co.floor_quote_for_target_margin).toBeNull();
    expect(co.required_cost_reduction).toBeNull();
    expect(co.below_breakeven).toBeNull();
  });

  it('拒绝非法谈判输入（负还盘价、目标毛利率 >= 100%）', () => {
    const project = sampleProjectFile();
    const result = analyze({
      trade: toTrade(project),
      scenario: toScenario(project),
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });
    expect(evaluateCounterOffer(result, { counter_quote: '-100' }).error).toContain('大于 0');
    expect(evaluateCounterOffer(result, { target_margin_pct: '100' }).error).toContain('0%');
  });

  it('双因素热力矩阵中心格 (0%, 0%) 与主比较引擎基准逐分一致，运费上涨压缩卖方利润', () => {
    const project = sampleProjectFile();
    const freightItem = project.items.find((i) => i.cost_category === 'MAIN_CARRIAGE')!;
    const fxBook = project.fx_books.find((b) => Object.keys(b.rates).some((p) => p.split('/')[0] !== p.split('/')[1]))!;
    const fxPair = Object.keys(fxBook.rates).find((p) => p.split('/')[0] !== p.split('/')[1])!;

    const matrix = runTwoWaySensitivity(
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
        freight_shifts: ['-10', '0', '10'],
        fx_shifts: ['-5', '0', '5'],
      },
    );

    expect(matrix.cells).toHaveLength(3);
    expect(matrix.cells[0]).toHaveLength(3);
    const center = matrix.cells[1]![1]!;
    expect(center.is_baseline).toBe(true);
    expect(center.feasible).toBe(true);
    expect(center.profit!.toFixed(2)).toBe(matrix.baseline_profit!.toFixed(2));
    // CIF 下主运费由卖方承担，固定报价口径下运费上涨 10% 导致利润严格下降
    expect(matrix.cells[2]![1]!.profit!.lt(center.profit!)).toBe(true);
    expect(matrix.cells[0]![1]!.profit!.gt(center.profit!)).toBe(true);
  });
});

describe('中期工作台 · 多商品一票（Multi-SKU）显式分摊与逐品目计税', () => {
  it('按货值比例精确分摊运保费并校验中国一般贸易从价关税、消费税与进口增值税', () => {
    const res = evaluateMultiSkuShipment({
      trade_currency: 'USD',
      customs_fx_rate: '7.00',
      shared_freight: '1000',
      shared_insurance: '200',
      shared_port_charges_cny: '3000',
      allocation_basis: 'BY_VALUE',
      lines: [
        {
          sku_id: 'A',
          name: '高端手表',
          hs_code: '9101.1100',
          quantity: '10',
          unit: '只',
          goods_value: '6000', // 60%
          gross_weight_kg: '20',
          volume_cbm: '0.5',
          duty_rate: '0.10',
          vat_rate: '0.13',
          consumption_tax_rate: '0.20',
        },
        {
          sku_id: 'B',
          name: '表带配件',
          hs_code: '9113.9000',
          quantity: '100',
          unit: '条',
          goods_value: '4000', // 40%
          gross_weight_kg: '80',
          volume_cbm: '1.5',
          duty_rate: '0.05',
          vat_rate: '0.13',
          consumption_tax_rate: '0',
        },
      ],
    });

    // 品目 A（60%）：货值 6000 + 运费 600 + 保费 120 = 6720 USD × 7 = 47,040.00 CNY
    const a = res.lines[0]!;
    expect(a.share_pct.toFixed(2)).toBe('60.00');
    expect(a.allocated_freight.toFixed(2)).toBe('600.00');
    expect(a.allocated_insurance.toFixed(2)).toBe('120.00');
    expect(a.dutiable_value_cny.toFixed(2)).toBe('47040.00');
    // 关税 = 47040 * 0.10 = 4704.00
    expect(a.duty_cny.toFixed(2)).toBe('4704.00');
    // 消费税 = (47040 + 4704) / (1 - 0.20) * 0.20 = 51744 / 0.8 * 0.2 = 12936.00
    expect(a.consumption_tax_cny.toFixed(2)).toBe('12936.00');
    // 增值税 = (47040 + 4704 + 12936) * 0.13 = 64680 * 0.13 = 8408.40
    expect(a.vat_cny.toFixed(2)).toBe('8408.40');
    expect(a.total_tax_cny.toFixed(2)).toBe('26048.40');
    // 落地成本 = 47040 + 26048.40 + 1800(60%港杂) = 74888.40; 单位 = 7488.84
    expect(a.landed_cost_cny.toFixed(2)).toBe('74888.40');
    expect(a.unit_landed_cost_cny!.toFixed(2)).toBe('7488.84');

    // 品目 B（40%）：货值 4000 + 运费 400 + 保费 80 = 4480 USD × 7 = 31,360.00 CNY
    const b = res.lines[1]!;
    expect(b.dutiable_value_cny.toFixed(2)).toBe('31360.00');
    expect(b.duty_cny.toFixed(2)).toBe('1568.00');
    expect(b.consumption_tax_cny.toFixed(2)).toBe('0.00');
    expect(b.vat_cny.toFixed(2)).toBe('4280.64');
  });

  it('三等分摊存在 0.01 尾差时显式归集，保证分摊合计与总运费逐分一致', () => {
    const res = evaluateMultiSkuShipment({
      trade_currency: 'USD',
      customs_fx_rate: '7.00',
      shared_freight: '100',
      shared_insurance: '0',
      shared_port_charges_cny: '0',
      allocation_basis: 'BY_VALUE',
      lines: [
        { sku_id: '1', name: 'A', hs_code: '01', quantity: '1', unit: '个', goods_value: '100', gross_weight_kg: '1', volume_cbm: '1', duty_rate: '0', vat_rate: '0.13' },
        { sku_id: '2', name: 'B', hs_code: '02', quantity: '1', unit: '个', goods_value: '100', gross_weight_kg: '1', volume_cbm: '1', duty_rate: '0', vat_rate: '0.13' },
        { sku_id: '3', name: 'C', hs_code: '03', quantity: '1', unit: '个', goods_value: '100', gross_weight_kg: '1', volume_cbm: '1', duty_rate: '0', vat_rate: '0.13' },
      ],
    });
    const sumFreight = res.lines.reduce((acc, l) => acc.plus(l.allocated_freight), res.lines[0]!.allocated_freight.minus(res.lines[0]!.allocated_freight));
    expect(sumFreight.toFixed(2)).toBe('100.00');
    expect(res.reconciliation_note).toContain('尾差');
  });

  it('按毛重分摊时拒绝毛重为 0 的品目输入', () => {
    expect(() =>
      evaluateMultiSkuShipment({
        trade_currency: 'USD',
        customs_fx_rate: '7.1',
        shared_freight: '500',
        shared_insurance: '0',
        shared_port_charges_cny: '0',
        allocation_basis: 'BY_WEIGHT',
        lines: [
          { sku_id: '1', name: 'A', hs_code: '01', quantity: '1', unit: '个', goods_value: '1000', gross_weight_kg: '0', volume_cbm: '1', duty_rate: '0.05', vat_rate: '0.13' },
        ],
      }),
    ).toThrow(MultiSkuInputError);
  });
});

describe('中期工作台 · 测算基准 vs 实付对账偏差归因', () => {
  it('未录入实付的科目保持 UNRECORDED 不补零，已录入科目按绝对偏差排序归因', () => {
    const project = chinaImportSampleProjectFile();
    const result = analyze({
      trade: toTrade(project),
      scenario: toScenario(project),
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });

    const freightPlan = result.items
      .filter((i) => !i.item.is_goods_value && i.item.source !== 'DERIVED' && i.item.cost_category === 'MAIN_CARRIAGE')
      .reduce((acc, i) => acc.plus(i.base_amount), result.seller.revenue.minus(result.seller.revenue));

    const review = evaluateVarianceReview(result, {
      actual_freight: freightPlan.plus('5000').toFixed(2),
      actual_port_and_local: '2000',
      actual_fx_rate: '7.30',
      planned_fx_rate: '7.18',
      fx_pair_label: 'USD/CNY',
    });

    expect(review.error).toBeNull();
    expect(review.recorded_count).toBe(2);
    expect(review.lines.find((l) => l.category === 'QUOTE')!.direction).toBe('UNRECORDED');
    expect(review.lines.find((l) => l.category === 'QUOTE')!.variance).toBeNull();
    expect(review.lines.find((l) => l.category === 'MAIN_FREIGHT')!.variance!.toFixed(2)).toBe('5000.00');
    expect(review.top_drivers[0]).toContain('国际主运费超支 +5000.00');
    expect(review.top_drivers.some((d) => d.includes('汇率波动'))).toBe(true);
    expect(review.fx_variance!.delta.toFixed(2)).toBe('0.12');
  });
});

describe('中期工作台 · app.ts 真实界面交互闭环与客户导出隔离', () => {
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
  class InputStub extends ElementStub {
    type = 'text';
  }
  class SelectStub extends ElementStub {}
  class TextAreaStub extends ElementStub {}
  class DivStub extends ElementStub {
    set innerHTML(v: string) { html = v; }
    get innerHTML() { return html; }
  }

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
    vi.stubGlobal('HTMLDivElement', DivStub);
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

  it('支持谈判热力矩阵生成、多品目增行重算、实付对账示例填充与清空，且不泄漏至客户报价', async () => {
    const app = await import('../src/ui/app.js');
    app.start();

    // 1. 谈判面板：调整降价比例并生成 5×5 双因素热力矩阵
    const discountInput = new InputStub();
    discountInput.dataset = { negotiationField: 'discount_pct' };
    discountInput.value = '8';
    listeners.get('change')!({ target: discountInput });

    clickAction('toggle-negotiation-matrix');
    expect(html).toContain('data-two-way-matrix');
    const heatCells = html.match(/class="num heat-cell/g) ?? [];
    expect(heatCells.length).toBe(25);

    // 2. 多商品一票面板：新增第 3 行品目并切换为按毛重分摊
    clickAction('multisku-add-line');
    expect(html).toContain('整票合计（3 品目）');

    const basisSelect = new SelectStub();
    basisSelect.dataset = { multiskuField: 'allocation_basis' };
    basisSelect.value = 'BY_WEIGHT';
    listeners.get('change')!({ target: basisSelect });
    expect(html).toContain('按毛重（kg）比例分摊');

    // 3. 实付对账复盘面板：一键填入模拟偏差示例，随后清空回到 0 / 5 项
    clickAction('variance-fill-sample');
    expect(html).toContain('主要偏差归因');

    clickAction('variance-clear');
    expect(html).toContain('0 / 5 项');

    // 4. 客户公开报价白名单隔离：不包含谈判底线、多品目内部分摊或实付偏差字段
    const cnProject = chinaImportSampleProjectFile();
    cnProject.anchor = { kind: 'ACTUAL_QUOTES' };
    cnProject.term_scenarios = {
      ...cnProject.term_scenarios,
      [cnProject.incoterm]: {
        ...(cnProject.term_scenarios?.[cnProject.incoterm] ?? {}),
        quote: { amount: '108300', currency: 'USD', named_place: 'Shanghai Port' },
      },
    };
    const quote = projectCustomerQuote(cnProject, emptyCustomerQuoteFields());
    const quoteJson = JSON.stringify(quote);
    expect(quoteJson).not.toContain('counter_quote');
    expect(quoteJson).not.toContain('required_cost_reduction');
    expect(quoteJson).not.toContain('allocated_freight');
    expect(quoteJson).not.toContain('recorded_net_variance');
  });
});
