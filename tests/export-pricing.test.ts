import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { d } from '../src/domain/decimal.js';
import { analyze } from '../src/engine/analyze.js';
import { scenarioWithDerivedInclusions } from '../src/engine/compare.js';
import { computeTradeMetrics } from '../src/engine/trade-metrics.js';
import {
  buildExportOfferText,
  computeExportQuotation,
  computePackingSummary,
  EXPORT_QUOTE_TERMS,
} from '../src/engine/export-pricing.js';
import {
  applyExportPricingField,
  defaultExportPricingInput,
  renderExportPricingPanel,
  seedExportPricingFromProject,
} from '../src/ui/export-pricing-panel.js';
import { renderExportRebatePanel } from '../src/ui/views-input.js';
import { createProjectReport } from '../src/ui/project-report.js';
import { internalWorkbook } from '../src/data/workbook-snapshot.js';
import { findTradeCaseStudy, TRADE_CASE_STUDIES } from '../src/data/trade-case-library.js';
import { validateProjectStructure } from '../src/data/project-validation.js';
import { chinaImportSampleProjectFile } from '../src/data/sample-project.js';
import { toScenario, toTrade } from '../src/data/project-file.js';

describe('中国出口正向定价、箱规装柜与换汇成本引擎', () => {
  it('箱规与整柜/空运泡重换算精确无误差', () => {
    const p = computePackingSummary({
      quantity: '15000',
      pcs_per_carton: '20',
      carton_length_cm: '55',
      carton_width_cm: '40',
      carton_height_cm: '35',
      carton_gross_weight_kg: '12.5',
      shipping_mode: 'FCL_40HQ',
    });
    expect(p.total_cartons.toFixed()).toBe('750');
    expect(p.has_partial_carton).toBe(false);
    expect(p.carton_cbm.toFixed(4)).toBe('0.0770');
    expect(p.total_cbm.toFixed(2)).toBe('57.75');
    expect(p.total_gross_weight_kg.toFixed(1)).toBe('9375.0');
    // 55*40*35/6000 * 750 = 9625 kg > 9375 kg -> 空运按体积重计费
    expect(p.air_volumetric_weight_kg.toFixed(2)).toBe('9625.00');
    expect(p.air_chargeable_weight_kg.toFixed(2)).toBe('9625.00');
    const gp40 = p.containers.find((c) => c.code === 'FCL_40GP')!;
    const hq40 = p.containers.find((c) => c.code === 'FCL_40HQ')!;
    expect(gp40.count).toBe(1);
    expect(hq40.count).toBe(1);

    const partial = computePackingSummary({
      quantity: '101',
      pcs_per_carton: '20',
      carton_length_cm: '50',
      carton_width_cm: '40',
      carton_height_cm: '30',
      carton_gross_weight_kg: '10',
      shipping_mode: 'AIR',
    });
    expect(partial.total_cartons.toFixed()).toBe('6');
    expect(partial.has_partial_carton).toBe(true);
    expect(partial.recommended_note).toContain('空运');
  });

  it('外贸企业（免退税）7 术语闭式求解严格满足目标毛利率、110% 循环保费与换汇成本恒等式', () => {
    const inp = defaultExportPricingInput();
    const res = computeExportQuotation(inp);
    expect(res.error).toBeNull();
    expect(res.rows.map((r) => r.incoterm)).toEqual([...EXPORT_QUOTE_TERMS]);
    expect(res.purchase_total_cny.toFixed(2)).toBe('600000.00');
    expect(res.purchase_unit_cny.toFixed(2)).toBe('40.00');

    for (const row of res.rows) {
      expect(row.margin_pct.toFixed(4)).toBe('18.0000');
      expect(row.export_fx_cost).not.toBeNull();
      expect(row.fx_spread).not.toBeNull();
      const checkProfit = row.fx_spread!.times(row.fob_foreign);
      expect(checkProfit.minus(row.profit_cny).abs().lt(d('0.01'))).toBe(true);
    }

    const cif = res.rows.find((r) => r.incoterm === 'CIF')!;
    const expectedIns = cif.quote_total_foreign.times('1.10').times('0.003');
    expect(cif.insurance_foreign.minus(expectedIns).abs().lt(d('0.0001'))).toBe(true);
    expect(cif.quote_total_foreign.gt(res.rows.find((r) => r.incoterm === 'CFR')!.quote_total_foreign)).toBe(true);
    expect(res.rows.find((r) => r.incoterm === 'DDP')!.quote_total_foreign.gt(cif.quote_total_foreign)).toBe(true);
  });

  it('生产企业（免抵退税）闭式求解按 FOB 计退且精确达成目标毛利率', () => {
    const inp = {
      ...defaultExportPricingInput(),
      entity_type: 'MANUFACTURER' as const,
      rebate_rate_pct: '9',
      vat_rate_pct: '13',
      commission_pct: '2',
      target_margin_pct: '15',
    };
    const res = computeExportQuotation(inp);
    expect(res.error).toBeNull();
    for (const row of res.rows) {
      expect(row.margin_pct.toFixed(4)).toBe('15.0000');
      const expectedRebate = row.fob_foreign.times(res.fx_rate).times('0.09');
      expect(row.rebate_cny.minus(expectedRebate).abs().lt(d('0.01'))).toBe(true);
    }
  });

  it('未取得增值税专用发票时自动归零出口退税并提高建议报价', () => {
    const withInv = computeExportQuotation({ ...defaultExportPricingInput(), has_vat_invoice: true });
    const withoutInv = computeExportQuotation({ ...defaultExportPricingInput(), has_vat_invoice: false });
    expect(withoutInv.error).toBeNull();
    expect(withoutInv.effective_rebate_rate_pct.toFixed()).toBe('0');
    expect(withoutInv.warnings.some((w) => w.includes('增值税专用发票'))).toBe(true);
    const fobWith = withInv.rows.find((r) => r.incoterm === 'FOB')!;
    const fobWithout = withoutInv.rows.find((r) => r.incoterm === 'FOB')!;
    expect(fobWithout.rebate_cny.toFixed(2)).toBe('0.00');
    expect(fobWithout.quote_total_foreign.gt(fobWith.quote_total_foreign)).toBe(true);
  });

  it('费率加目标毛利率达到或超过 100% 时返回明确错误而不崩溃', () => {
    const bad = computeExportQuotation({
      ...defaultExportPricingInput(),
      target_margin_pct: '92',
      bank_fee_pct: '5',
      commission_pct: '4',
    });
    expect(bad.error).toContain('100%');
    expect(bad.rows).toHaveLength(0);
  });

  it('公开商务发盘文案（英文与双语）严格隔离内部采购价、退税与毛利', () => {
    const inp = {
      ...defaultExportPricingInput(),
      purchase_price_cny: '83.77',
      seller_name: 'Horizon Apparel Co., Ltd.',
      buyer_name: 'Maple Retail Inc.',
    };
    const res = computeExportQuotation(inp);
    const cif = res.rows.find((r) => r.incoterm === 'CIF')!;
    const enOffer = buildExportOfferText(inp, cif, res.packing, 'en');
    const biOffer = buildExportOfferText(inp, cif, res.packing, 'bilingual');

    for (const text of [enOffer, biOffer]) {
      expect(text).toContain('CIF TORONTO PORT');
      expect(text).toContain('Incoterms® 2020');
      expect(text).toContain(cif.quote_unit_foreign.toFixed(2));
      expect(text).toContain(cif.quote_total_foreign.toFixed(2));
      expect(text).toContain('Horizon Apparel Co., Ltd.');
      expect(text).toContain('Maple Retail Inc.');
      expect(text).not.toContain('83.77');
      expect(text).not.toContain('退税');
      expect(text).not.toContain('换汇成本');
      expect(text).not.toContain('毛利');
      expect(text).not.toContain('采购');
    }
  });

  it('主引擎 computeTradeMetrics 与第 5 套中国出口案例通过结构校验并满足换汇成本恒等式', () => {
    const exportCase = findTradeCaseStudy('cn-export-cif-rebate')!;
    expect(exportCase).toBeDefined();
    expect(TRADE_CASE_STUDIES.length).toBeGreaterThanOrEqual(5);

    const p = exportCase.build();
    expect(() => validateProjectStructure(p)).not.toThrow();

    const trade = toTrade(p);
    const scenario = scenarioWithDerivedInclusions(toScenario(p), trade);
    const result = analyze({ trade, scenario, taxProfile: p.tax_profile, fxBooks: p.fx_books });
    const metrics = computeTradeMetrics(result, p.goods.quantity, p.goods.unit);

    expect(result.rebate.applicable).not.toBe(false);
    expect(metrics.export_fx_currency).toBe('USD');
    expect(metrics.export_fx_cost).not.toBeNull();
    expect(metrics.export_fx_rate?.toFixed(4)).toBe('7.1500');
    expect(metrics.export_fob_foreign).not.toBeNull();
    const reconMargin = metrics.export_fx_spread!.times(metrics.export_fob_foreign!);
    expect(reconMargin.minus(result.seller.margin!).abs().lt(d('0.01'))).toBe(true);

    // 出口退税面板渲染与内部报告快照归档
    const rebateHtml = renderExportRebatePanel(p);
    expect(rebateHtml).toContain('tax_profile.export.rebate.entityType');
    expect(rebateHtml).toContain('tax_profile.export.rebate.rebateLagDays');

    const epState = seedExportPricingFromProject(p);
    applyExportPricingField(epState, 'target_margin_pct', '20');
    const epHtml = renderExportPricingPanel(epState);
    expect(epHtml).toContain('中国出口正向报价与装柜核价');
    expect(epHtml).toContain('data-export-offer-preview');

    const reportHtml = createProjectReport(p, '2026-09-15T00:00:00Z', undefined, undefined, undefined, undefined, {
      exportPricing: epState,
      exportPricingTouched: true,
    });
    expect(reportHtml).toContain('出口换汇成本');
    expect(reportHtml).toContain('中国出口正向报价与装柜核价');

    // 内部 Excel 概览表同步包含出口换汇成本与汇兑盈亏边际
    const wb = internalWorkbook(p, '2026-09-15T00:00:00Z');
    const overviewText = wb.sheets[0]!.rows.map((r) => r.map((c) => c.value).join(':')).join('\n');
    expect(overviewText).toContain('出口换汇成本（CNY/USD）');
    expect(overviewText).toContain('汇兑盈亏边际（CNY/USD）');

    // 中国进口模式下出口换汇成本必须为 null
    const cnImp = chinaImportSampleProjectFile();
    const impTrade = toTrade(cnImp);
    const impResult = analyze({
      trade: impTrade,
      scenario: scenarioWithDerivedInclusions(toScenario(cnImp), impTrade),
      taxProfile: cnImp.tax_profile,
      fxBooks: cnImp.fx_books,
    });
    const impMetrics = computeTradeMetrics(impResult, cnImp.goods.quantity, cnImp.goods.unit);
    expect(impMetrics.export_fx_cost).toBeNull();
    expect(impMetrics.export_fx_spread).toBeNull();
  });
});

describe('出口退税与出口核价工作区端到端交互', () => {
  class ElementStub {
    dataset: Record<string, string> = {};
    innerHTML = '';
    value = '';
    checked = false;
    open = false;
    closest(selector: string) {
      if (selector === '[data-action]' && this.dataset.action) return this;
      return null;
    }
    focus() {}
    scrollIntoView() {}
    classList = { add: () => {}, remove: () => {} };
  }
  class InputStub extends ElementStub {
    type = 'text';
  }
  class SelectStub extends ElementStub {}
  class TextAreaStub extends ElementStub {}

  let html = '';
  let listeners = new Map<string, (e: unknown) => void>();
  let storage = new Map<string, string>();
  let copiedText = '';

  beforeEach(() => {
    storage = new Map<string, string>();
    listeners = new Map<string, (e: unknown) => void>();
    html = '';
    copiedText = '';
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
      querySelector: () => null,
      querySelectorAll: () => [],
      replaceChildren(fragment: { markup: string }) { html = fragment.markup; },
      addEventListener: (name: string, fn: (e: unknown) => void) => { listeners.set(name, fn); },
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
    vi.stubGlobal('window', { addEventListener: () => {} });
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(async (text: string) => { copiedText = text; }) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('在主应用中编辑退税主体、同步 FOB 出口报价、复制英文发盘并撤销还原', async () => {
    vi.resetModules();
    const app = await import('../src/ui/app.js');
    app.start();

    const fireChange = (el: InputStub | SelectStub) => {
      listeners.get('change')?.({ target: el });
    };
    const clickAction = (action: string, extra: Record<string, string> = {}) => {
      const btn = new ElementStub();
      btn.dataset = { action, ...extra };
      listeners.get('click')?.({ target: btn });
    };

    expect(html).toContain('中国出口退税配置');
    expect(html).toContain('中国出口正向报价与装柜核价');

    // 修改出口退税主体为生产企业
    const entitySel = new SelectStub();
    entitySel.dataset = { path: 'tax_profile.export.rebate.entityType' };
    entitySel.value = 'MANUFACTURER';
    fireChange(entitySel);
    expect(html).toContain('生产企业 · 免抵退税');

    // 在出口核价面板选 FOB 并同步写入主工作台
    const marginInput = new InputStub();
    marginInput.dataset = { exportPricingField: 'target_margin_pct' };
    marginInput.value = '20';
    fireChange(marginInput);

    clickAction('export-pricing-select-term', { term: 'FOB' });
    clickAction('export-pricing-apply');
    expect(html).toContain('已将 FOB 建议总价');
    expect(JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project.incoterm).toBe('FOB');

    // 复制英文发盘文案，验证不含内部成本/退税
    clickAction('export-pricing-copy-en');
    await Promise.resolve();
    expect(copiedText).toContain('FOB TORONTO PORT (Incoterms® 2020)');
    expect(copiedText).not.toContain('退税');
    expect(copiedText).not.toContain('换汇成本');

    // 撤销应能顺利还原为同步前的 CIF
    clickAction('undo-edit');
    expect(JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project.incoterm).toBe('CIF');

    // 非整数退税账期输入应给出明确警告提示而不静默损坏数据
    const badLag = new InputStub();
    badLag.dataset = { path: 'tax_profile.export.rebate.rebateLagDays' };
    badLag.value = 'abc';
    fireChange(badLag);
    expect(html).toContain('退税到账周期请填写非负整数天数');

    // 切到空运 AIR + ACTUAL_QUOTES 模式后再同步 CIF 出口报价：应自动切回 SEA、补建费用并写入实际报价而不报错
    const modeSel = new SelectStub();
    modeSel.dataset = { path: 'carriage_mode' };
    modeSel.value = 'AIR';
    fireChange(modeSel);
    const anchorSel = new SelectStub();
    anchorSel.dataset = { path: 'anchor.kind' };
    anchorSel.value = 'ACTUAL_QUOTES';
    fireChange(anchorSel);

    clickAction('export-pricing-select-term', { term: 'CIF' });
    clickAction('export-pricing-apply');
    const synced = JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project;
    expect(synced.carriage_mode).toBe('SEA');
    expect(synced.incoterm).toBe('CIF');
    expect(synced.term_scenarios?.CIF?.quote?.amount).toBeTruthy();
    expect(synced.items.some((i: { cost_category: string }) => i.cost_category === 'ORIGIN_TERMINAL')).toBe(true);
    expect(html).not.toContain('无法计算');
  });
});
