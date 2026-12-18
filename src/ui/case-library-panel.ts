import { TRADE_CASE_STUDIES } from '../data/trade-case-library.js';
import { escapeHtml } from './format.js';

export function renderCaseLibraryPanel(dirty: boolean, pendingCaseId: string | null): string {
  return `<details class="panel" data-evidence-section="case-library">
    <summary><span class="panel-title">进出口业务参考案例库</span><span class="hint">5 套脱敏案例 · 涵盖一般贸易进口、出口退税、FOB/FCA 集装箱与 DDP 税负</span></summary>
    <div class="panel-body">
      <p class="hint">内置 ${TRADE_CASE_STUDIES.length} 套进出口典型脱敏案例，适用于核价口径对照与实务演练。载入会替换当前工作区，若有未保存改动会先弹出确认。</p>
      <div class="case-library-grid">
        ${TRADE_CASE_STUDIES.map((c) => {
          const isPending = pendingCaseId === c.id;
          return `<article class="case-card" data-case-id="${escapeHtml(c.id)}">
            <header class="case-card-head">
              <span class="case-badge">${escapeHtml(c.badge)}</span>
              <span class="case-term">${escapeHtml(c.incoterm_focus)}</span>
            </header>
            <h4>${escapeHtml(c.title)}</h4>
            <p class="case-desc">${escapeHtml(c.scenario_summary)}</p>
            <ul class="case-points">${c.learning_points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}</ul>
            <p class="hint">${escapeHtml(c.recommended_checks)}</p>
            ${
              isPending
                ? `<div class="replace-confirm" role="alert"><p><strong>当前项目有未保存修改</strong>，确认载入「${escapeHtml(c.title)}」？</p><div class="panel-actions"><button type="button" class="primary small" data-action="save">先保存项目</button><button type="button" class="danger small" data-action="load-case-study" data-case-id="${escapeHtml(c.id)}">确认载入案例</button><button type="button" class="small" data-action="cancel-case-load">取消</button></div></div>`
                : `<div class="inline-actions"><button type="button" class="btn-secondary" data-action="${dirty ? 'prepare-case-study' : 'load-case-study'}" data-case-id="${escapeHtml(c.id)}">载入此案例</button></div>`
            }
          </article>`;
        }).join('')}
      </div>
    </div>
  </details>`;
}
