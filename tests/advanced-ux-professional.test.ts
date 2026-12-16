import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calculateMarineInsurance } from '../src/engine/insurance-calc.js';
import { TRADE_CASE_STUDIES } from '../src/data/trade-case-library.js';
import { validateProjectStructure } from '../src/data/project-validation.js';
import { toScenario, toTrade } from '../src/data/project-file.js';
import { analyze } from '../src/engine/analyze.js';
import { reviewIncotermCompliance } from '../src/engine/compliance-review.js';
import { WorkbenchHistoryStack } from '../src/ui/history-stack.js';
import { sampleProjectFile } from '../src/data/sample-project.js';
import { booksToRows } from '../src/ui/fx-rows.js';
import { createProjectReport } from '../src/ui/project-report.js';
import { newNegotiationState } from '../src/ui/negotiation-panel.js';
import { newMultiSkuState } from '../src/ui/multi-sku-panel.js';
import { newVarianceState } from '../src/ui/variance-panel.js';
import { buildInternalSummaryText } from '../src/ui/workspace.js';

describe('专业性增强 · CIF / CIP 110% 加成循环保费精确计算器', () => {
  it('按标准循环公式 CIF = CFR / (1 - k*r) 精确求解保额、保费及与简化公式的差额', () => {
    const res = calculateMarineInsurance({
      cfr_or_cpt_amount: '100000',
      currency: 'USD',
      markup_pct: '110',
      base_rate_pct: '0.4',
      extra_rate_pct: '0.05',
      clause: 'ICC_A',
      current_project_insurance: '300',
    });

    expect(res.error).toBeNull();
    // 100000 / (1 - 1.1 * 0.0045) = 100000 / 0.99505 = 100497.462439...
    expect(res.cif_or_cip_price.toFixed(2)).toBe('100497.46');
    expect(res.insured_amount.toFixed(2)).toBe('110547.21');
    expect(res.premium.toFixed(2)).toBe('497.46');
    // 简化估算 = 100000 * 1.1 * 0.0045 = 495.00
    expect(res.simple_premium.toFixed(2)).toBe('495.00');
    expect(res.circular_difference.toFixed(2)).toBe('2.46');
    expect(res.vs_current_delta!.toFixed(2)).toBe('197.46');
    expect(res.clause.en_name).toBe('Institute Cargo Clauses (A)');
    expect(res.formula_steps).toHaveLength(4);
  });

  it('拒绝非法投保加成比例或零费率', () => {
    expect(
      calculateMarineInsurance({
        cfr_or_cpt_amount: '100000',
        currency: 'USD',
        markup_pct: '90',
        base_rate_pct: '0.3',
        clause: 'ICC_C',
      }).error,
    ).toContain('100%');
    expect(
      calculateMarineInsurance({
        cfr_or_cpt_amount: '100000',
        currency: 'USD',
        markup_pct: '110',
        base_rate_pct: '0',
        clause: 'ICC_C',
      }).error,
    ).toContain('大于 0%');
  });
});

describe('专业性与教学增强 · 外贸实战沙盘案例库', () => {
  it('全部 4 套实战沙盘通过结构校验并可完整计算，且精准触发对应 ICC 2020 合规提醒', () => {
    expect(TRADE_CASE_STUDIES).toHaveLength(4);
    for (const study of TRADE_CASE_STUDIES) {
      const project = study.build();
      expect(() => validateProjectStructure(project)).not.toThrow();
      const trade = toTrade(project);
      const scenario = toScenario(project);
      const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
      expect(result.buyer.landed_cost_with_tax.gt(0)).toBe(true);

      const compliance = reviewIncotermCompliance({ trade, scenario, result, taxProfile: project.tax_profile });
      if (study.id === 'container-fob-vs-fca') {
        expect(compliance.advisories.some((a) => a.title.includes('集装箱'))).toBe(true);
      }
      if (study.id === 'ddp-import-tax-trap') {
        expect(compliance.advisories.some((a) => a.title.includes('DDP'))).toBe(true);
      }
    }
  });
});

describe('易用性增强 · 撤销/重做历史栈与内部报告中期快照整合', () => {
  it('历史栈支持多步撤销、重做并在新写入时清空旧重做分支', () => {
    const stack = new WorkbenchHistoryStack(5);
    const p1 = sampleProjectFile();
    const r1 = booksToRows(p1.fx_books);
    const p2 = structuredClone(p1);
    p2.incoterm = 'FOB';
    const p3 = structuredClone(p2);
    p3.incoterm = 'DDP';

    stack.record(p1, r1, '改术语为 FOB');
    stack.record(p2, r1, '改术语为 DDP');
    expect(stack.undoCount()).toBe(2);

    const u1 = stack.undo(p3, r1);
    expect(u1!.project.incoterm).toBe('FOB');
    expect(stack.canRedo()).toBe(true);

    const redone = stack.redo(u1!.project, r1);
    expect(redone!.project.incoterm).toBe('DDP');

    const u2 = stack.undo(p3, r1);
    stack.record(u2!.project, r1, '分支新改动');
    expect(stack.canRedo()).toBe(false);
  });

  it('内部离线 HTML 测算报告在启用中期工作区时归档谈判底牌、多品目与实付复盘快照', () => {
    const project = sampleProjectFile();
    const neg = newNegotiationState();
    neg.counter_quote = '102000';
    const multi = newMultiSkuState(project);
    const variance = newVarianceState();
    variance.actual_freight = '9200';

    const htmlWithMidTerm = createProjectReport(project, '2026-12-08T00:00:00Z', undefined, undefined, undefined, undefined, {
      negotiation: neg,
      multiSku: multi,
      multiSkuTouched: true,
      variance,
    });
    expect(htmlWithMidTerm).toContain('data-report-section="midterm-workbench"');
    expect(htmlWithMidTerm).toContain('谈判底牌');
    expect(htmlWithMidTerm).toContain('多商品一票');
    expect(htmlWithMidTerm).toContain('实付对账复盘');

    // 未传 midTerm 参数时保持原有精简结构
    const htmlLegacy = createProjectReport(project, '2026-12-08T00:00:00Z');
    expect(htmlLegacy).not.toContain('data-report-section="midterm-workbench"');
  });

  it('buildInternalSummaryText 生成完整内部核价摘要纯文本', () => {
    const project = sampleProjectFile();
    const result = analyze({
      trade: toTrade(project),
      scenario: toScenario(project),
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });
    const text = buildInternalSummaryText(project, result);
    expect(text).toContain('【内部测算摘要 · 仅供内部核价参考】');
    expect(text).toContain('卖方净利');
    expect(text).toContain('买方含税落地总成本');
  });
});

describe('易用性与专业性增强 · app.ts 真实交互闭环', () => {
  let html = '';
  const listeners = new Map<string, (e: unknown) => void>();
  const winListeners = new Map<string, (e: unknown) => void>();
  const storage = new Map<string, string>();
  let copiedText = '';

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
    copiedText = '';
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
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn(async (text: string) => { copiedText = text; }),
      },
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

  it('渲染成本构成占比条、支持复制摘要、单步撤销/重做、保费公式写回与防误替换案例载入', async () => {
    const app = await import('../src/ui/app.js');
    app.start();

    // 1. 买方落地成本构成条渲染
    expect(html).toContain('data-cost-structure-bar');

    // 2. 一键复制内部测算摘要
    clickAction('copy-internal-summary');
    await Promise.resolve();
    expect(copiedText).toContain('【内部测算摘要 · 仅供内部核价参考】');

    // 3. 切换术语到 FOB，随后撤销回 CIF，再重做到 FOB
    clickAction('switch-incoterm', { incoterm: 'FOB' });
    expect(JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project.incoterm).toBe('FOB');

    clickAction('undo-edit');
    expect(JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project.incoterm).toBe('CIF');

    clickAction('redo-edit');
    expect(JSON.parse(storage.get('trade-cost-engine:draft-v1')!).project.incoterm).toBe('FOB');

    // 4. 在脏状态下点击实战案例先弹出内联确认，确认后载入集装箱 FOB 误区案例
    clickAction('prepare-case-study', { caseId: 'container-fob-vs-fca' });
    expect(html).toContain('确认载入案例');

    clickAction('load-case-study', { caseId: 'container-fob-vs-fca' });
    expect(html).toContain('实战案例：集装箱整箱误用 FOB（对比 FCA）');
    expect(html).toContain('集装箱');

    // 5. 多品目删行后再增行不产生重复 SKU 编号
    clickAction('multisku-add-line');
    clickAction('multisku-remove-line', { multiskuIndex: '1' });
    clickAction('multisku-add-line');
    expect(html).toContain('新增商品品目 4');

    // 6. 即使最小 DOM 环境未定义 HTMLTextAreaElement，Ctrl+Z 快捷键也不抛 ReferenceError
    vi.stubGlobal('HTMLTextAreaElement', undefined);
    clickAction('switch-incoterm', { incoterm: 'FCA' });
    expect(() =>
      winListeners.get('keydown')!({
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        key: 'z',
        target: new ElementStub(),
        preventDefault: vi.fn(),
      }),
    ).not.toThrow();
  });
});
