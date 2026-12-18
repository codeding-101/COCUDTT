import type { ProjectFile } from '../data/project-file.js';
import type { AnalysisResult } from '../engine/analyze.js';
import type { Comparison } from '../engine/compare.js';
import type { FxRow } from './fx-rows.js';
import { d } from '../domain/decimal.js';
import { computeTradeMetrics } from '../engine/trade-metrics.js';
import { dec, escapeHtml as h, ratePct } from './format.js';
import type { InputSection } from './input-location.js';

export type WorkspaceMode = 'beginner' | 'professional';
export const WORKSPACE_MODE_KEY = 'trade-cost-engine:workspace-mode-v1';
export function loadWorkspaceMode(): WorkspaceMode {
  try { return localStorage.getItem(WORKSPACE_MODE_KEY) === 'professional' ? 'professional' : 'beginner'; }
  catch { return 'beginner'; }
}
export function saveWorkspaceMode(mode: WorkspaceMode): boolean {
  try { localStorage.setItem(WORKSPACE_MODE_KEY, mode); return true; } catch { return false; }
}

export interface WorkspaceIssue {
  message: string;
  section: InputSection;
  path?: string;
  fxRow?: string;
  itemId?: string;
  itemField?: string;
  tierIndex?: number;
  cleaned?: string;
}

const PLAIN_NUMERIC = /^-?\d+(\.\d+)?$/;

/**
 * 识别常见可清理格式（千分位逗号、空格、前导货币符号）并给出纯数字建议。
 * 仅用于显式按钮提示，绝不静默改写用户原始输入。
 */
export function suggestCleanNumeric(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || PLAIN_NUMERIC.test(trimmed)) return null;
  let candidate = trimmed
    .replace(/^[\s$€£¥￥]+/, '')
    .replace(/[\s,，_]+/g, '');
  if (candidate.startsWith('+')) candidate = candidate.slice(1);
  if (!PLAIN_NUMERIC.test(candidate) || candidate === trimmed) return null;
  return candidate;
}

/** More than one repair can be shown. These hints never replace engine validation or change inputs. */
export function workspaceIssues(project: ProjectFile, fxRows: readonly FxRow[]): WorkspaceIssue[] {
  const issues: WorkspaceIssue[] = [];
  const checkNumeric = (
    value: unknown,
    label: string,
    target: Pick<WorkspaceIssue, 'section' | 'path' | 'fxRow' | 'itemId' | 'itemField' | 'tierIndex'>,
    positive = false,
  ): void => {
    const text = String(value ?? '').trim();
    if (!text) {
      issues.push({ message: `${label}未填写`, ...target });
      return;
    }
    if (!PLAIN_NUMERIC.test(text)) {
      const cleaned = suggestCleanNumeric(text);
      issues.push({
        message: `${label}请填纯数字，不带千分位或货币符号`,
        ...target,
        ...(cleaned !== null ? { cleaned } : {}),
      });
      return;
    }
    if (positive && d(text).lte(0)) {
      issues.push({ message: `${label}必须大于零`, ...target });
    }
  };
  const numeric = (value: unknown, label: string, path: string, section: InputSection, positive = false): void =>
    checkNumeric(value, label, { path, section }, positive);

  numeric(project.goods.quantity, '商品数量', 'goods.quantity', 'goods', true);
  numeric(project.goods.trade_value.amount, '成交货值', 'goods.trade_value.amount', 'goods');
  const china = project.tax_profile.import.calculationMode === 'CN_GENERAL_TRADE';
  if (!china || String(project.goods.seller_goods_cost.amount).trim()) {
    numeric(project.goods.seller_goods_cost.amount, '卖方采购成本', 'goods.seller_goods_cost.amount', 'goods');
  }
  if (project.anchor.kind !== 'ACTUAL_QUOTES') numeric(project.quote.amount, '报价金额', 'quote.amount', 'quote');
  if (project.anchor.kind === 'FIXED_MARGIN_RATE') {
    numeric(project.anchor.margin_rate, '目标毛利率', 'anchor.margin_rate', 'quote');
    const text = String(project.anchor.margin_rate).trim();
    if (PLAIN_NUMERIC.test(text) && (d(text).lte(0) || d(text).gte(1))) {
      issues.push({ message: '目标毛利率应大于0且小于1，例如0.2表示20%', path: 'anchor.margin_rate', section: 'quote' });
    }
  }
  if (project.anchor.kind === 'FIXED_MARKET_PRICE') {
    numeric(project.anchor.buyer_total, '买方总支付', 'anchor.buyer_total', 'quote');
  }
  if (china && !project.tax_profile.import.declarationDate?.trim()) {
    issues.push({ message: '中国进口申报日期未填写', path: 'tax_profile.import.declarationDate', section: 'import-tax' });
  }
  for (const item of project.items) {
    if (item.source !== 'USER' || (item.applicable_incoterms !== undefined && !item.applicable_incoterms.includes(project.incoterm))) continue;
    const feeTarget = (itemField: string, tierIndex?: number) => ({
      section: 'items' as const,
      itemId: item.cost_id,
      itemField,
      ...(tierIndex !== undefined ? { tierIndex } : {}),
    });
    const prefix = `费用「${item.cost_name || item.cost_id}」`;
    if (item.pricing_method === 'FIXED' || item.pricing_method === 'ACTUAL') {
      checkNumeric(item.amount, `${prefix}金额`, feeTarget('amount'));
    } else if (item.pricing_method === 'QTY_X_UNIT') {
      checkNumeric(item.quantity, `${prefix}数量`, feeTarget('quantity'));
      checkNumeric(item.rate, `${prefix}单价`, feeTarget('rate'));
    } else if (item.pricing_method === 'PERCENT') {
      checkNumeric(item.rate, `${prefix}比率`, feeTarget('rate'));
    } else if (item.pricing_method === 'PER_DAY') {
      checkNumeric(item.days, `${prefix}天数`, feeTarget('days'));
      checkNumeric(item.rate, `${prefix}日费率`, feeTarget('rate'));
    } else if (item.pricing_method === 'TIERED') {
      const basisField = item.tier_basis === 'DAYS' ? 'days' : 'quantity';
      checkNumeric(item[basisField], `${prefix}${basisField === 'days' ? '天数' : '数量'}`, feeTarget(basisField));
      item.tiers?.forEach((tier, tierIndex) => {
        if (tier.up_to !== null) checkNumeric(tier.up_to, `${prefix}第${tierIndex + 1}档上界`, feeTarget('tier-up', tierIndex), true);
        checkNumeric(tier.rate, `${prefix}第${tierIndex + 1}档费率`, feeTarget('tier-rate', tierIndex));
      });
    }
  }
  for (const row of fxRows) {
    const value = row.rate.trim();
    if (!value) continue;
    if (!PLAIN_NUMERIC.test(value)) {
      const cleaned = suggestCleanNumeric(value);
      issues.push({
        message: `${row.from}/${row.to} ${row.type}汇率请填纯数字`,
        section: 'fx',
        fxRow: row.row_id,
        ...(cleaned !== null ? { cleaned } : {}),
      });
    } else if (d(value).lte(0)) {
      issues.push({ message: `${row.from}/${row.to} ${row.type}汇率必须大于零`, section: 'fx', fxRow: row.row_id });
    }
  }
  return issues;
}

export type ReplaceMode = 'sample' | 'china-sample' | 'china-blank' | 'china-export';

const REPLACE_MODE_LABELS: Record<ReplaceMode, { title: string; action: string }> = {
  'china-blank': { title: '新建中国进口', action: 'new-china-blank' },
  'china-sample': { title: '中国进口示例', action: 'new-china-import' },
  'china-export': { title: '中国出口退税示例', action: 'new-china-export' },
  sample: { title: '通用运保演示', action: 'new' },
};

export interface QuickStartOptions {
  dirty?: boolean;
  pendingReplace?: ReplaceMode | null;
}

export function renderModeSwitch(mode: WorkspaceMode): string {
  return `<div class="mode-switch" role="group" aria-label="界面模式"><button data-action="mode-beginner" aria-pressed="${mode==='beginner'}">标准视图</button><button data-action="mode-professional" aria-pressed="${mode==='professional'}">专业全量</button></div>`;
}
export function renderQuickStart(project: ProjectFile, note: string, options: QuickStartOptions = {}): string {
  const dirty = options.dirty === true;
  const pending = options.pendingReplace ?? null;
  const startButton = (mode: ReplaceMode): string => {
    const meta = REPLACE_MODE_LABELS[mode];
    return dirty
      ? `<button type="button" data-action="prepare-replace" data-replace-mode="${mode}">${meta.title}</button>`
      : `<button type="button" data-action="${meta.action}">${meta.title}</button>`;
  };
  return `<section class="quick-start" aria-labelledby="quick-start-title">
    <div class="quick-start-bar">
      <div class="quick-start-meta">
        <h1 id="quick-start-title">${h(project.name || '未命名交易项目')}</h1>
        <span class="workspace-scope">${h(project.incoterm)} · ${project.tax_profile.import.calculationMode==='CN_GENERAL_TRADE'?'中国一般贸易进口':'通用 / 中国出口口径'}</span>
        <span class="quick-start-note">${h(note)}</span>
      </div>
      <div class="start-options">
        ${startButton('china-blank')}${startButton('china-sample')}${startButton('china-export')}${startButton('sample')}
        <button type="button" class="template-guide-link" data-action="show-project-templates">模板与口径</button>
      </div>
    </div>
    ${pending ? `<div class="replace-confirm" role="alert"><p><strong>确认替换当前交易？</strong>当前交易有未保存改动，载入「${REPLACE_MODE_LABELS[pending].title}」会替换当前工作区内容。</p><div class="panel-actions"><button type="button" class="primary small" data-action="save">先保存项目</button><button type="button" class="danger small" data-action="${REPLACE_MODE_LABELS[pending].action}">确认替换</button><button type="button" class="small" data-action="cancel-replace">取消</button></div></div>` : ''}
  </section>`;
}

export function renderWorkspaceNav(state: WorkspaceResult): string {
  const blocked = state.error !== null || state.result === null;
  const issueCount = state.issues.length;
  const checkCount = state.result?.decision.issues.length ?? 0;
  return `<nav class="workspace-nav" aria-label="工作区快捷导航">
    <div class="nav-group">
      <button type="button" data-action="jump-section" data-jump-target="forms">交易与报价</button>
      <button type="button" data-action="jump-section" data-jump-target="summary">核价单${blocked ? `<span class="nav-badge is-warn">${issueCount ? `${issueCount}项待修` : '待修'}</span>` : checkCount ? `<span class="nav-badge">${checkCount}待核</span>` : ''}</button>
      <button type="button" data-action="jump-section" data-jump-target="quick-costs">快捷运保</button>
      <button type="button" data-action="jump-section" data-jump-target="compare">11术语对比</button>
    </div>
    <span class="nav-sep" aria-hidden="true"></span>
    <div class="nav-group">
      <button type="button" data-action="jump-section" data-jump-target="export-pricing">出口核价</button>
      <button type="button" data-action="jump-section" data-jump-target="negotiation">谈判底牌</button>
      <button type="button" data-action="jump-section" data-jump-target="multi-sku">多品目分摊</button>
      <button type="button" data-action="jump-section" data-jump-target="variance">实付对账</button>
      <button type="button" data-action="jump-section" data-jump-target="insurance">保费核对</button>
    </div>
    <span class="nav-sep" aria-hidden="true"></span>
    <div class="nav-group">
      <button type="button" data-action="jump-section" data-jump-target="advanced">高级设置<span class="nav-badge">${state.project.items.length}项</span></button>
      <button type="button" data-action="jump-section" data-jump-target="handoff">业务与导出</button>
      <button type="button" data-action="jump-section" data-jump-target="case-library">案例库</button>
    </div>
  </nav>`;
}

/** 构造可供微信/邮件直接发送的纯文本内部测算摘要（仅供内部沟通，不含客户公开承诺）。 */
export function buildInternalSummaryText(project: ProjectFile, result: AnalysisResult): string {
  const metrics = computeTradeMetrics(result, project.goods.quantity, project.goods.unit);
  const unitSuffix = metrics.unit ? `/${metrics.unit}` : '/单位';
  const cur = result.base_currency;
  const lines = [
    `【内部测算摘要 · 仅供内部核价参考】`,
    `项目：${project.name || '未命名交易'}`,
    `商品：${project.goods.name || '未填'}（${project.goods.quantity} ${project.goods.unit}）`,
    `方案：${result.incoterm} · 核算币种 ${cur}`,
    `报价收入：${dec(result.seller.revenue)} ${cur}`,
    `卖方净利：${result.seller.margin === null ? '未知（采购成本未填或有待确认项）' : `${dec(result.seller.margin)} ${cur}${metrics.gross_margin_rate !== null ? `（毛利率 ${ratePct(metrics.gross_margin_rate)}）` : ''}`}`,
    ...(metrics.breakeven_quote_ex_rebate !== null ? [`静态保本报价（不含退税）：${dec(metrics.breakeven_quote_ex_rebate)} ${cur}`] : []),
    ...(metrics.export_fx_cost !== null && metrics.export_fx_currency !== null && metrics.export_fx_rate !== null ? [`出口换汇成本：${metrics.export_fx_cost.toFixed(4)} ${cur}/${metrics.export_fx_currency}（结汇汇率 ${metrics.export_fx_rate.toFixed(4)}）`] : []),
    `买方含税落地总成本：${dec(result.buyer.landed_cost_with_tax)} ${cur}${metrics.unit_buyer_landed_with_tax !== null ? `（单位落地 ${dec(metrics.unit_buyer_landed_with_tax)} ${cur}${unitSuffix}）` : ''}`,
    `买方不含可抵扣税落地成本：${dec(result.buyer.landed_cost_ex_deductible)} ${cur}`,
    ...(metrics.effective_import_tax_rate !== null ? [`综合进口有效税负率：${ratePct(metrics.effective_import_tax_rate)}`] : []),
    `核验状态：${result.decision.ready ? '满足当前程序检查条件（仍需结合合同复核）' : `参考测算（尚有 ${result.decision.issues.length} 项待核对）`}`,
  ];
  return lines.join('\n');
}

function renderCostStructureBar(result: AnalysisResult): string {
  const total = result.buyer.landed_cost_with_tax;
  if (total.lte(0)) return '';
  const zero = d(0);
  const quotePart = result.buyer.quote_amount.gt(0) ? result.buyer.quote_amount : zero;
  const buyerFreightIns = result.items
    .filter((i) => i.counts_to_buyer && !i.item.is_goods_value && i.item.source !== 'DERIVED' && (i.item.cost_category === 'MAIN_CARRIAGE' || i.item.cost_category === 'INSURANCE'))
    .reduce((acc, i) => acc.plus(i.base_amount), zero);
  const buyerTax = result.buyer.duty_total.plus(result.buyer.consumption_tax_total).plus(result.buyer.vat_total);
  const buyerOther = result.buyer.additional_cost_total.minus(buyerFreightIns).minus(buyerTax);
  const segments = [
    { key: 'quote', label: '合同报价支付', amount: quotePart, cls: 'seg-quote' },
    { key: 'freight', label: '买方另付运保', amount: buyerFreightIns.gt(0) ? buyerFreightIns : zero, cls: 'seg-freight' },
    { key: 'other', label: '港杂/清关/内陆等', amount: buyerOther.gt(0) ? buyerOther : zero, cls: 'seg-other' },
    { key: 'tax', label: '买方承担进口税', amount: buyerTax.gt(0) ? buyerTax : zero, cls: 'seg-tax' },
  ].filter((s) => s.amount.gt(0));
  if (segments.length === 0) return '';
  const barTotal = segments.reduce((acc, s) => acc.plus(s.amount), zero);

  return `<div class="cost-structure-box" data-cost-structure-bar>
    <div class="cost-structure-title"><span>买方含税落地成本构成（${h(result.base_currency)}）</span><span>总计 ${dec(total)}</span></div>
    <div class="cost-structure-bar" role="img" aria-label="买方落地成本构成占比条">
      ${segments
        .map((s) => {
          const widthShare = s.amount.div(barTotal).times(100);
          const share = s.amount.div(total).times(100);
          return `<span class="cost-seg ${s.cls}" style="width:${widthShare.toFixed(2)}%" title="${h(s.label)}：${dec(s.amount)}（${share.toFixed(1)}%）"></span>`;
        })
        .join('')}
    </div>
    <div class="cost-structure-legend">
      ${segments
        .map((s) => {
          const share = s.amount.div(total).times(100);
          return `<span><i class="legend-dot ${s.cls}"></i>${h(s.label)} <b>${share.toFixed(1)}%</b>（${dec(s.amount)}）</span>`;
        })
        .join('')}
    </div>
  </div>`;
}

export interface WorkspaceResult {
  project: ProjectFile; result: AnalysisResult|null; comparison: Comparison|null; error: string|null;
  issues: readonly WorkspaceIssue[]; calculatedAt: string; mode: WorkspaceMode;
}
export function renderCalculationStatus(state: WorkspaceResult): string {
  const blocked=state.error!==null||state.result===null;
  return `<div class="calculation-status ${blocked?'is-blocked':state.result!.decision.ready?'is-complete':'is-reference'}" role="status" aria-live="polite"><div class="calculation-status-text"><strong data-calculation-status>${blocked?'无法计算':state.result!.decision.ready?'计算完成':'计算完成 · 参考测算'}</strong><span>${h(state.project.base_currency)} · 更新于 ${h(state.calculatedAt)}</span></div><button type="button" class="small calc-apply-btn" data-action="apply-calculation" title="立即提交当前输入并重新计算">立即计算</button></div>`;
}
export function renderWorkspaceSummary(state: WorkspaceResult): string {
  const r=state.result;
  const pendingBar=`<div class="workspace-pending-bar"><span>输入已变更，点击更新或按回车立即重算</span><button type="button" class="primary small" data-action="apply-calculation">立即计算</button></div>`;
  if(state.error!==null||!r) return `<section class="workspace-summary is-blocked" aria-labelledby="workspace-result-title">${pendingBar}<div class="workspace-heading"><h2 id="workspace-result-title">先补全这些输入</h2><span>无法计算</span></div><p>输入保留在原处。修正后会自动重算，不沿用上次结果。</p>
    ${state.issues.length?`<ul class="workspace-issues">${state.issues.map((issue,i)=>`<li><button type="button" data-action="locate-workspace-issue" data-issue-index="${i}">${h(issue.message)} →</button>${issue.cleaned!==undefined?`<button type="button" class="small clean-num-btn" data-action="clean-workspace-issue" data-issue-index="${i}">清理为 ${h(issue.cleaned)}</button>`:''}</li>`).join('')}</ul>`:''}
    <p class="engine-failure">${h(state.error??'暂无可显示的结果')}</p><button data-action="show-full-results">查看完整错误说明与修正入口</button></section>`;
  const metrics = computeTradeMetrics(r, state.project.goods.quantity, state.project.goods.unit);
  const unitSuffix = metrics.unit ? `/${h(metrics.unit)}` : '/单位';
  const marginNeg = r.seller.margin !== null && r.seller.margin.lt(0);
  const statusTag = r.decision.ready
    ? '<span class="ledger-status is-ready">程序检查通过</span>'
    : `<span class="ledger-status is-ref">参考测算 · ${r.decision.issues.length}项待核</span>`;
  return `<section class="workspace-summary" aria-labelledby="workspace-result-title">${pendingBar}<div class="workspace-heading"><div><h2 id="workspace-result-title">${h(r.incoterm)} 核价单</h2></div><div class="workspace-heading-meta">${statusTag}<span class="workspace-currency">${h(r.base_currency)}</span></div></div>
    <div class="workspace-result-values"><div class="${marginNeg?'is-loss':'is-profit'}"><span>卖方净利（${r.rebate.applicable===false?'未计境外税':'含出口退税'}）</span><strong>${r.seller.margin===null?'无法评估':dec(r.seller.margin)}</strong><small>${r.seller.margin===null?'采购成本未知，买方测算可继续':`${metrics.gross_margin_rate!==null?`毛利率 ${ratePct(metrics.gross_margin_rate)}`:''}${metrics.markup_rate!==null?` · 加成率 ${ratePct(metrics.markup_rate)}`:''}`}</small></div><div><span>买方含税落地总成本</span><strong>${dec(r.buyer.landed_cost_with_tax)}</strong><small>抵扣后 ${dec(r.buyer.landed_cost_ex_deductible)}${metrics.unit_buyer_landed_with_tax!==null?` · 单价 ${dec(metrics.unit_buyer_landed_with_tax)}${unitSuffix}`:''}</small></div></div>
    <dl class="profit-strip ledger-breakdown">
      <div><dt>合同报价收入</dt><dd>${dec(r.seller.revenue)}</dd></div>
      <div><dt>减：卖方承担费用</dt><dd>− ${dec(r.seller.cost_total)}</dd></div>
      <div><dt>减：商品采购成本</dt><dd>${r.seller.goods_cost===null?'未知':`− ${dec(r.seller.goods_cost)}`}</dd></div>
      <div><dt>加：中国出口退税</dt><dd>${r.rebate.applicable===false?'不适用':`+ ${dec(r.seller.rebate_total)}`}</dd></div>
      ${r.seller.rebate_lag_cost.isZero()?'':`<div><dt>减：退税资金占用</dt><dd>− ${dec(r.seller.rebate_lag_cost)}</dd></div>`}
    </dl>
    <div class="metrics-strip"><span>单位落地（含税） <b>${metrics.unit_buyer_landed_with_tax===null?'—':`${dec(metrics.unit_buyer_landed_with_tax)}${unitSuffix}`}</b></span><span>单位落地（抵扣后） <b>${metrics.unit_buyer_landed_ex_deductible===null?'—':`${dec(metrics.unit_buyer_landed_ex_deductible)}${unitSuffix}`}</b></span><span>综合进口税负率 <b>${ratePct(metrics.effective_import_tax_rate)}</b></span>${metrics.export_fx_cost!==null&&metrics.export_fx_currency!==null?`<span>出口换汇成本 <b>${metrics.export_fx_cost.toFixed(4)} ${h(r.base_currency)}/${h(metrics.export_fx_currency)}</b></span>`:metrics.breakeven_quote_ex_rebate!==null?`<span>保本报价（不含退税） <b>${dec(metrics.breakeven_quote_ex_rebate)}</b></span>`:''}</div>
    ${renderCostStructureBar(r)}
    <p class="workspace-result-note">${r.decision.ready?'通过当前程序检查，仍需按合同与实际单据复核。':`当前尚有 ${r.decision.issues.length} 项依据待核对；金额可供内部测算参考。`}${state.project.anchor.kind==='FIXED_MARGIN_RATE'||state.project.anchor.kind==='FIXED_MARKET_PRICE'?' 本核价单按当前录入报价计算；目标基准的反推结果请查看完整方案对比。':''}</p><div class="panel-actions"><button type="button" data-action="copy-internal-summary">复制内部摘要</button><button type="button" data-action="show-calculation-learning">计算公式与依据</button><button type="button" data-action="show-full-results">展开完整明细与对比</button></div></section>`;
}

/** Open every containing disclosure so a repair never focuses an invisible control. */
export function revealWorkspaceElement(element: HTMLElement): void {
  for(let parent=element.parentElement;parent;parent=parent.parentElement) if(parent.tagName==='DETAILS') (parent as HTMLDetailsElement).open=true;
  element.focus({preventScroll:true});element.scrollIntoView({block:'center',behavior:'smooth'});
  if(element.classList){
    element.classList.remove('is-located-flash');
    void element.offsetWidth;
    element.classList.add('is-located-flash');
    if(typeof setTimeout==='function') setTimeout(()=>element.classList?.remove('is-located-flash'),1400);
  }
}
export function workspaceIssueElement(issue:WorkspaceIssue):HTMLElement|null{
  return [...document.querySelectorAll<HTMLElement>('[data-path],[data-fx-field],[data-item-field]')].find(el=>{
    if(issue.path!==undefined)return el.dataset.path===issue.path;
    if(issue.fxRow!==undefined)return el.dataset.fx===issue.fxRow&&el.dataset.fxField==='rate';
    if(issue.itemId!==undefined&&issue.itemField!==undefined){
      return el.dataset.item===issue.itemId&&el.dataset.itemField===issue.itemField&&(issue.tierIndex===undefined||el.dataset.tierIndex===String(issue.tierIndex));
    }
    return false;
  })??null;
}
export function focusWorkspaceIssue(issue: WorkspaceIssue): boolean {
  const element=workspaceIssueElement(issue);
  if(!element)return false;revealWorkspaceElement(element);return true;
}
