import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleProjectFile, chinaImportSampleProjectFile } from '../src/data/sample-project';
import { serializeProject, parseProject, toScenario, toScenarios, toTrade } from '../src/data/project-file';
import { analyze } from '../src/engine/analyze';
import { compare, conditionalSensitivity, scenarioWithDerivedInclusions } from '../src/engine/compare';
import { booksToRows, fxRowsIssues, rowsToBooks, type FxRow } from '../src/ui/fx-rows';
import {
  renderCalculationStatus,
  renderQuickStart,
  renderWorkspaceNav,
  renderWorkspaceSummary,
  suggestCleanNumeric,
  workspaceIssues,
  workspaceIssueElement,
  type WorkspaceResult,
} from '../src/ui/workspace';
import { QuickCostsController } from '../src/ui/quick-costs';
import { inputReviews, renderInputReview } from '../src/ui/input-review';
import { renderOutputColumn } from '../src/ui/views-output';
import { renderFormsRow } from '../src/ui/views-input';
import { makeCostItem } from './helpers/factory';

describe('易用性增强 · 输入清理建议、错误定位与防误操作', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('suggestCleanNumeric 仅对常见千分位、空格与货币符号给出纯数字建议', () => {
    expect(suggestCleanNumeric('100,000.50')).toBe('100000.50');
    expect(suggestCleanNumeric('$8,000')).toBe('8000');
    expect(suggestCleanNumeric('￥1 250.25')).toBe('1250.25');
    expect(suggestCleanNumeric('+42.5')).toBe('42.5');
    expect(suggestCleanNumeric('100000')).toBeNull();
    expect(suggestCleanNumeric('')).toBeNull();
    expect(suggestCleanNumeric('abc')).toBeNull();
    expect(suggestCleanNumeric('1e3')).toBeNull();
  });

  it('workspaceIssues 覆盖当前启用的费用项缺失/格式错误，并可精准定位到具体字段', () => {
    const project = sampleProjectFile();
    project.items = [
      makeCostItem({ cost_id: 'freight', cost_name: '国际运费', pricing_method: 'FIXED', amount: '$8,000' }),
      makeCostItem({ cost_id: 'qty-fee', cost_name: '件数费', pricing_method: 'QTY_X_UNIT', quantity: '', rate: '1,200' }),
      makeCostItem({ cost_id: 'inactive-fee', cost_name: '未启用项', pricing_method: 'FIXED', amount: 'BAD', applicable_incoterms: ['FOB'] }),
    ];
    const issues = workspaceIssues(project, []);
    const freightIssue = issues.find((i) => i.itemId === 'freight' && i.itemField === 'amount');
    expect(freightIssue?.cleaned).toBe('8000');
    expect(issues.some((i) => i.itemId === 'qty-fee' && i.itemField === 'quantity')).toBe(true);
    expect(issues.find((i) => i.itemId === 'qty-fee' && i.itemField === 'rate')?.cleaned).toBe('1200');
    expect(issues.some((i) => i.itemId === 'inactive-fee')).toBe(false);

    const mockEl = { dataset: { item: 'freight', itemField: 'amount' } };
    vi.stubGlobal('document', { querySelectorAll: () => [mockEl] });
    expect(workspaceIssueElement(freightIssue!)).toBe(mockEl);
  });

  it('输入核对面板仅对可清理的 FORMAT 提醒提供显式清理按钮，不影响原有 data-review-key 计数', () => {
    const project = sampleProjectFile();
    project.goods.trade_value.amount = '$100,000';
    const html = renderInputReview(inputReviews(project, []));
    expect(html).toContain('data-action="clean-input-review"');
    expect(html).toContain('清理为 100000');
    expect(html.match(/data-review-key=/g)).toHaveLength(1);
  });

  it('快速开始区在有未保存改动时启用两步内联确认，无改动时一键直达', () => {
    const project = sampleProjectFile();
    const cleanHtml = renderQuickStart(project, 'demo', { dirty: false });
    expect(cleanHtml).toContain('data-action="new-china-blank"');
    expect(cleanHtml).not.toContain('data-action="prepare-replace"');

    const dirtyHtml = renderQuickStart(project, 'demo', { dirty: true, pendingReplace: 'china-blank' });
    expect(dirtyHtml).toContain('data-action="prepare-replace"');
    expect(dirtyHtml).toContain('确认替换当前交易');
    expect(dirtyHtml).toContain('data-action="cancel-replace"');
    expect(dirtyHtml).toContain('data-action="new-china-blank"');
  });

  it('快捷导航条与状态栏提供「立即计算」按钮及待修正徽章', () => {
    const project = chinaImportSampleProjectFile();
    const result = analyze({
      trade: toTrade(project),
      scenario: scenarioWithDerivedInclusions(toScenario(project), toTrade(project)),
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });
    const ws: WorkspaceResult = { project, result, comparison: null, error: null, issues: [], calculatedAt: '10:00:00', mode: 'beginner' };
    expect(renderCalculationStatus(ws)).toContain('data-action="apply-calculation"');
    expect(renderWorkspaceSummary(ws)).toContain('workspace-pending-bar');
    const nav = renderWorkspaceNav(ws);
    expect(nav).toContain('data-jump-target="compare"');
    expect(nav).toContain(`${project.items.length}项`);
  });

  it('快捷运保面板在单项可编辑时提供显式快速选中按钮，但仍不自动选中或改动数据', () => {
    const project = sampleProjectFile();
    const controller = new QuickCostsController();
    const html = controller.render(project, null);
    expect(html).toContain('data-action="quick-cost-pick"');
    expect(html).not.toContain('data-quick-cost-field="amount"');
    expect(html).toContain('请先选择');
  });

  it('11 术语对比表在交互模式提供一键切换按钮，在静态报告模式不渲染死按钮', () => {
    const project = sampleProjectFile();
    const trade = toTrade(project);
    const template = toScenario(project);
    const result = analyze({ trade, scenario: scenarioWithDerivedInclusions(template, trade), taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const comparison = compare({ trade, template, scenarios: toScenarios(project), anchor: project.anchor, taxProfile: project.tax_profile, fxBooks: project.fx_books });

    const interactiveHtml = renderOutputColumn({ result, comparison, error: null, interactive: true, currentIncoterm: 'CIF' });
    expect(interactiveHtml).toContain('class="is-current-term"');
    expect(interactiveHtml).toContain('data-action="switch-incoterm" data-incoterm="FOB"');
    expect(interactiveHtml).not.toContain('data-action="switch-incoterm" data-incoterm="CIF"');

    const staticHtml = renderOutputColumn({ result, comparison, error: null });
    expect(staticHtml).not.toContain('data-action="switch-incoterm"');
  });

  it('fxRowsIssues 检出残缺/重复汇率行，rowsToBooks 避免归一化后的 book.id 碰撞', () => {
    const rows: FxRow[] = [
      { row_id: 'r1', type: 'MARKET', date: '2026/09/01/', from: 'USD', to: 'CNY', rate: '7.1' },
      { row_id: 'r2', type: 'MARKET', date: '2026年09月01日', from: 'EUR', to: 'CNY', rate: '7.8' },
    ];
    const books = rowsToBooks(rows);
    expect(books).toHaveLength(2);
    expect(new Set(books.map((b) => b.id)).size).toBe(2);

    expect(fxRowsIssues([{ row_id: 'r3', type: 'MARKET', date: '2026-09-01', from: 'USD', to: 'CNY', rate: '' }])).toHaveLength(1);
    expect(fxRowsIssues([
      { row_id: 'a', type: 'MARKET', date: '2026-09-01', from: 'USD', to: 'CNY', rate: '7.1' },
      { row_id: 'b', type: 'MARKET', date: '2026-09-01', from: 'usd', to: 'cny', rate: '7.2' },
    ])).toHaveLength(1);
  });

  it('conditionalSensitivity 不将已含于父项的费用误列为待确认敏感度项', () => {
    const project = sampleProjectFile();
    project.items.push(
      makeCostItem({
        cost_id: 'child-thc',
        cost_name: '含于主运费的目的港杂费',
        trade_node: 'DESTINATION_TERMINAL',
        cost_category: 'DESTINATION_TERMINAL',
        amount: '500',
        contained_in_cost_id: 'freight',
      }),
    );
    const trade = toTrade(project);
    const scenario = scenarioWithDerivedInclusions(toScenario(project), trade);
    const sens = conditionalSensitivity(
      { trade, template: scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books },
      scenario,
    );
    expect(sens.some((row) => row.cost_id === 'child-thc')).toBe(false);
  });

  it('项目结构校验拦截字典中的原型保留属性名', () => {
    const project = sampleProjectFile();
    const raw = JSON.parse(serializeProject(project));
    raw.fx_books[0].rates = JSON.parse('{"__proto__":"7.0"}');
    expect(() => parseProject(JSON.stringify(raw))).toThrow('保留属性名');
  });
});

describe('易用性增强 · app.ts 真实交互闭环', () => {
  class ElementStub {
    dataset: Record<string, string> = {};
    scrollIntoView = vi.fn();
    focus = vi.fn();
    click = vi.fn();
    classList = { add: vi.fn(), remove: vi.fn() };
  }
  class InputStub extends ElementStub {
    id = '';
    value = '';
    checked = false;
    type = 'text';
    files: unknown[] = [];
  }

  let html = '';
  let listeners: Map<string, (event: unknown) => void>;
  let winListeners: Map<string, (event: unknown) => void>;
  let storage: Map<string, string>;
  const draftKey = 'trade-cost-engine:draft-v1';

  beforeEach(() => {
    vi.resetModules();
    html = '';
    listeners = new Map();
    winListeners = new Map();
    storage = new Map();
    const app = {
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
    vi.stubGlobal('HTMLSelectElement', class extends ElementStub {});
    vi.stubGlobal('document', {
      querySelector: (sel: string) => (sel === '#app' ? app : null),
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

  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  function clickAction(action: string, extra: Record<string, string> = {}) {
    const btn = new ElementStub();
    btn.dataset = { action, ...extra };
    listeners.get('click')!({ target: btn });
  }

  it('对比表一键切换术语、防误替换内联确认、一键清理千分位及保存前拦截残缺汇率行', async () => {
    const app = await import('../src/ui/app');
    app.start();

    // 1. 对比表一键切换术语到 FOB
    clickAction('switch-incoterm', { incoterm: 'FOB' });
    expect(JSON.parse(storage.get(draftKey)!).project.incoterm).toBe('FOB');
    expect(html).toContain('已切换到 FOB 方案');

    // 2. 此时 state.dirty === true，点击 prepare-replace 出现内联确认而不立即覆盖
    clickAction('prepare-replace', { replaceMode: 'china-blank' });
    expect(html).toContain('确认替换当前交易');
    expect(JSON.parse(storage.get(draftKey)!).project.incoterm).toBe('FOB');
    // 按 Escape 取消确认
    winListeners.get('keydown')!({ key: 'Escape', isComposing: false, preventDefault: vi.fn() });
    expect(html).not.toContain('确认替换当前交易');

    // 3. 录入带千分位的报价后点击 clean-workspace-issue 一键清理并恢复计算
    const quoteInput = new InputStub();
    quoteInput.dataset = { path: 'quote.amount' };
    quoteInput.value = '$108,300';
    listeners.get('change')!({ target: quoteInput });
    expect(html).toContain('无法计算');
    expect(html).toContain('清理为 108300');
    clickAction('clean-workspace-issue', { issueIndex: '0' });
    expect(JSON.parse(storage.get(draftKey)!).project.quote.amount).toBe('108300');
    expect(html).not.toContain('无法计算');

    // 4. 添加空汇率行后，点击保存项目被暂停拦截，不静默丢行
    clickAction('add-fx');
    const picker = vi.fn();
    vi.stubGlobal('window', {
      addEventListener: (name: string, fn: (e: unknown) => void) => winListeners.set(name, fn),
      showSaveFilePicker: picker,
    });
    clickAction('save');
    expect(picker).not.toHaveBeenCalled();
    expect(html).toContain('保存已暂停');
    expect(html).toContain('汇率行尚未填写完整');
  }, 15_000);
});

describe('桌面核价台专业易用性 · 11 术语快切条、币种补全与隐含单价防呆', () => {
  it('核心表单内置 11 术语快切条（按运输方式禁海运专用术语）、ISO 币种补全与隐含单价提示', () => {
    const project = sampleProjectFile();
    project.carriage_mode = 'AIR';
    project.incoterm = 'CIP';
    project.goods.quantity = '2000';
    project.goods.unit = '件';
    project.goods.trade_value = { amount: '100000', currency: 'USD' };
    project.quote = { ...project.quote, amount: '110000', currency: 'USD' };

    const html = renderFormsRow(project, true);
    expect(html).toContain('class="incoterm-quick-bar"');
    expect(html).toContain('data-action="switch-incoterm" data-incoterm="CIP" aria-pressed="true"');
    expect(html).toMatch(/data-incoterm="FOB" aria-pressed="false" disabled/);
    expect(html).toContain('id="currency-code-options"');
    expect(html).toContain('list="currency-code-options"');
    expect(html).toContain('折合 50.00 USD/件');
    expect(html).toContain('折合 55.00 USD/件');

    // 大额单价带千分位、微小单价（如紧固件/电子元件）保留 4 位小数
    project.goods.quantity = '10';
    project.goods.trade_value = { amount: '125000', currency: 'USD' };
    expect(renderFormsRow(project, true)).toContain('折合 12,500.00 USD/件');

    project.goods.quantity = '100000';
    project.goods.trade_value = { amount: '350', currency: 'USD' };
    expect(renderFormsRow(project, true)).toContain('折合 0.0035 USD/件');

    const quickHtml = renderQuickStart(project, 'demo', { dirty: false });
    expect(quickHtml).toContain('data-action="new-china-export"');
  });
});
