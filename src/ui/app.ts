import {unknownFileEvidence, openedFileEvidence, savedFileEvidence, type FileEvidence} from './file-evidence.js';
import {WorkbenchStateOwner} from './workbench-state.js';
import { COST_PRESETS, customCostItem, presetToCostItem } from '../data/cost-presets.js';
import {
  parseProject,
  serializeProject,
  toScenario,
  toScenarios,
  toTrade,
  touchProject,
  type ProjectFile,
} from '../data/project-file.js';
import { chinaImportSampleProjectFile, newChinaImportProjectFile, sampleProjectFile } from '../data/sample-project.js';
import { projectJsonSchema } from '../data/project-validation.js';
import { projectTemplateText, PROJECT_TEMPLATES, importedTemplateNote } from '../data/project-templates.js';
import { renderProjectTemplatePanel } from './project-templates.js';
import {feeWorkflowTarget} from './fee-workflow-guide.js';
import {buildFeeWorkflowExercisePack} from '../data/fee-workflow-exercises.js';
import { settlementBinding } from '../data/settlement-context.js';
import { parseSettlementPlan, serializeSettlementPlan } from '../data/settlement-file.js';
import { newSettlementPlan, newPaymentEntry, newBankFeeEntry, enableFundingLedger, enableFundingRates, enableFundingRounding, enableFundingPeriods, type SettlementPlan } from '../domain/settlement.js';
import { renderSettlementPanel } from './settlement.js';
import { newFundingAssumption, newFundingPrincipalEvent, newFundingRateEvent } from '../domain/funding.js';
import { emptyEvidence, evidenceKey, fxEvidenceValues, hsEvidenceValues, invalidateEvidence, taxEvidenceValues, type SourceEvidence } from '../domain/source-evidence.js';
import { eligibilityValues, emptyEligibility, emptyRoute } from '../domain/import-context.js';
import type { BaseRef, CostItem } from '../domain/cost-item.js';
import { INCOTERMS, isIncotermAvailable, type Incoterm } from '../domain/enums.js';
import type { DutyType, HsRateTable } from '../domain/hs-rate.js';
import type {
  CostCategory,
  FxType,
  OccurrenceReason,
  PricingMethod,
  TierBasis,
  TierMode,
  TradeNode,
} from '../domain/enums.js';
import type { ComparisonAnchor } from '../domain/scenario.js';
import { overrideEvidenceValues, quoteEvidenceValues } from '../domain/contract-evidence.js';
import { emptyContractQuote } from './contracts-input.js';
import { emptyInsurancePlan, emptyTransportPlan, insuranceEvidenceValues, transportEvidenceValues } from '../domain/logistics-evidence.js';
import type { ContainerCharge } from '../domain/logistics.js';
import { analyze, type AnalysisResult } from '../engine/analyze.js';
import { compare, scenarioWithDerivedInclusions, type Comparison } from '../engine/compare.js';
import { reviewIncotermCompliance } from '../engine/compliance-review.js';
import { isEngineError } from '../engine/errors.js';
import { booksToRows, fxRowsIssues, rowsToBooks, type FxRow } from './fx-rows.js';
import { escapeHtml } from './format.js';
import { nextCostId, renderFormsRow, renderAdvancedTradeFields, renderExportRebatePanel, renderFxPanel, renderHsPanel, renderImportTaxPanel, renderItemsPanel, type ItemEnrichment } from './views-input.js';
import { buildInternalSummaryText, loadWorkspaceMode, saveWorkspaceMode, renderModeSwitch, renderQuickStart, renderWorkspaceNav, renderCalculationStatus, renderWorkspaceSummary, suggestCleanNumeric, workspaceIssues, focusWorkspaceIssue, workspaceIssueElement, revealWorkspaceElement, type ReplaceMode, type WorkspaceMode, type WorkspaceResult } from './workspace.js';
import { RECENT_PROJECTS_KEY } from '../data/recent-projects.js';
import { RecentProjectsController } from './recent-projects-controller.js';
import { renderRecentProjects, renderRecentProjectsBody } from './recent-projects.js';
import {renderCalculationLearning,focusLearningTarget} from './calculation-learning.js';
import {QuickCostsController} from './quick-costs.js';
import {FieldHelpController} from './field-help.js';
import {MobileSettingsController} from './mobile-settings.js';
import {replaceWorkspaceMarkup,takeSelectedFile} from './file-input-retention.js';
import{OnboardingController}from'./onboarding.js';
import {inputReviews,renderInputReview,inputReviewElement} from './input-review.js';
import { createProjectReport } from './project-report.js';
import { renderKpis, renderOutputColumn } from './views-output.js';
import { newSensitivityControls, projectSensitivity, renderSensitivityPanel, sensitivityOptions } from './sensitivity.js';
import type { SensitivityResult } from '../engine/sensitivity.js';
import { emptyCustomerQuoteFields, CUSTOMER_QUOTE_FIELDS, type CustomerQuote } from '../domain/customer-quote.js';
import { createCustomerQuoteDocument, customerQuoteFileName, projectCustomerQuote, renderCustomerQuotePanel } from './customer-quote.js';
import type{CustomerQuoteView}from'../data/customer-quote-view.js';
import { createBilingualSummaryDocument } from './bilingual-summary.js';
import { createCustomerWorkbook, createInternalWorkbook } from './workbook-export.js';
import { XLSX_MIME } from '../data/xlsx-file.js';
import fontLicense from '../assets/fonts/LICENSE-OFL.txt?raw';
import fontProvenance from '../assets/fonts/provenance.json?raw';
import { inputFailure } from './ui-failure.js';
import { showRecoveryView, clearRecoveryView, type FailureStage } from './recovery.js';
import { inspectRecoveryText, RECOVERY_REVIEW_MAX_BYTES, type RecoveryReview } from '../data/recovery-review.js';
import { renderRecoveryReviewPanel } from './recovery-review.js';
import { inputSections, focusInputSection, inputSectionElement, type InputSection } from './input-location.js';
import { renderRoundingExamplePanel, roundingExampleResource } from './rounding-example.js';
import { renderPeriodExamplePanel, periodExampleResource } from './period-example.js';
import {enableTransportCostLinks,invalidateTransportCostLinks} from '../data/transport-cost-links.js';
import {transportCostLinkEvidenceValues,transportOverlapEvidenceValues,type TransportChargeKind} from '../domain/transport-cost-links.js';
import {renderTransportLinkControls} from './transport-cost-links.js';
import {transportProjectSchema} from '../data/transport-project-schema.js';
import { renderFundingExamplePanel, fundingExampleResource } from './funding-example.js';
import {ContainerBillController} from './container-bill-controller.js';
import {renderContainerBillPanel} from './container-bill.js';
import {ContainerCostPairController} from './container-cost-pair-controller.js';
import {renderContainerCostPairPanel} from './container-cost-pair.js';
import type {ContainerCostPair} from '../domain/container-cost-pair.js';
import {serializeContainerBillDraft} from '../data/container-bill-file.js';
import {serializeContainerCostPair} from '../data/container-cost-pair.js';
import {FeeTaxAttachmentWorkspace} from './fee-tax-attachment-workspace.js';
import {FEE_TAX_ATTACHMENT_STORAGE_KEYS} from './fee-tax-attachment-controller.js';
import {FeePrecisionSelectionWorkspace} from './fee-precision-selection-workspace.js';
import {FEE_PRECISION_SELECTION_STORAGE_KEYS} from './fee-precision-selection-controller.js';
import {FeeEnvelopeWorkspace} from './fee-envelope-workspace.js';
import {FEE_ENVELOPE_STORAGE_KEY} from './fee-envelope-controller.js';
import {createFeeEnvelopeBrowserStorage} from './fee-envelope-storage.js';
import type {FeeEnvelopeSources} from '../domain/fee-envelope.js';
import type {RuntimeFeeWorkbenchCapture} from './fee-workbench-preview.js';
import {captureFeeSemanticBudget} from './fee-workbench-semantic-capture.js';
import {observeFeeSourcePending,observeFeeSourceStorage} from './fee-workbench-source-readers.js';
import {RuntimeFeeWorkbenchCandidatePreparer} from './fee-workbench-candidate.js';
import { downloadBlob, downloadText, safeFileName, saveBlobOrDownload, saveTextOrDownload, writeBillFile, writeFeeTaxFile, type SaveFilePickerWindow } from './file-io.js';
import { buildRecoverySnapshotText, loadDraft, readStorageRecord, safeReadStorage, saveDraft } from './app-draft.js';
import { d } from '../domain/decimal.js';
import { newNegotiationState, renderNegotiationPanel, type NegotiationState, type TwoWayMetric, type TwoWayPreset } from './negotiation-panel.js';
import { newMultiSkuState, renderMultiSkuPanel, type MultiSkuState } from './multi-sku-panel.js';
import { newVarianceState, renderVariancePanel, type VarianceState } from './variance-panel.js';
import { findEditableInsuranceItem, renderInsurancePanel, seedInsuranceStateFromProject, type InsurancePanelState } from './insurance-panel.js';
import { renderCaseLibraryPanel } from './case-library-panel.js';
import { WorkbenchHistoryStack } from './history-stack.js';
import { calculateMarineInsurance, type InsuranceClauseLevel } from '../engine/insurance-calc.js';
import { findTradeCaseStudy } from '../data/trade-case-library.js';
import type { AllocationBasis } from '../engine/multi-sku.js';
import { buildExportOfferText, computeExportQuotation, EXPORT_QUOTE_TERMS, type ExportQuoteTerm } from '../engine/export-pricing.js';
import { applyExportPricingField, renderExportPricingPanel, seedExportPricingFromProject, type ExportPricingPanelState } from './export-pricing-panel.js';

interface AppState {
  project: ProjectFile;
  fxRows: FxRow[];
  result: AnalysisResult | null;
  comparison: Comparison | null;
  error: string | null;
  status: string;
  statusLevel: 'info' | 'warn' | 'error';
  fileEvidence:FileEvidence;
  fileName: string | null;
  savedAt: string | null;
  dirty: boolean;
}

const workbenchState = new WorkbenchStateOwner();
const workflow = {
  pairFxLease: (null as {row_key:string;books:ProjectFile['fx_books']}|null),
  restoredFromDraft: false,
  draftFailure: (null as string | null),
  draftStorageUnavailable: false,
  workspaceMode: ('beginner' as WorkspaceMode),
  workspaceNote: '当前为 CIF 合成示例：货值、运保费、汇率与税率仅用于演示。',
  calculatedAt: '',
  pendingCalculation: false,
  editedControl: (null as HTMLElement|null),
  stateInitialized: false,
  recoveryStage: (null as FailureStage | null),
  boundRoot: (null as HTMLDivElement | null),
  sensitivityControls: newSensitivityControls(),
  sensitivityAnalysis: (null as SensitivityResult | null),
  sensitivityError: (null as string | null),
  customerFields: emptyCustomerQuoteFields(),
  customerView: ('full' as CustomerQuoteView),
  customerReviewed: false,
  projectResourceBusy: false,
  customerSummaryBusy: false,
  customerPreview: (null as CustomerQuote | null),
  customerError: (null as string | null),
  customerPdfBusy: false,
  settlementPlan: (null as SettlementPlan | null),
  settlementBusy: false,
  settlementEpoch: 0,
  inputLocations: ([] as InputSection[]),
  recoveryReview: (null as RecoveryReview | null),
  recoveryReviewError: (null as string | null),
  recoveryReviewBusy: false,
  recoveryReviewEpoch: 0,
  projectReadEpoch: 0,
  projectReadToken: (null as number | null),
  projectSaveBusy: false,
};
workbenchState.bind(workflow, 'workflow');

/** 折叠的面板；跨渲染保留 */
const collapsedSections = new Set<string>();
const expandedEvidenceSections = new Set<string>();
/** 仅用于快速开始与案例库防误替换的内联确认提示；不改变任何业务状态或工作台捕获结构。 */
const uiPrompt: { pendingReplace: ReplaceMode | null; pendingCaseId: string | null } = {
  pendingReplace: null,
  pendingCaseId: null,
};
/** 中期扩展工作区（谈判底牌、多品目分摊、实付对账复盘、保费核对与撤销历史）的独立内存态；不写入主项目 JSON 或客户导出。 */
const midTermPanels: {
  negotiation: NegotiationState;
  multiSku: MultiSkuState;
  multiSkuTouched: boolean;
  variance: VarianceState;
  insurance: InsurancePanelState;
  exportPricing: ExportPricingPanelState;
  exportPricingTouched: boolean;
  history: WorkbenchHistoryStack;
  baselineSnapshot: { project: ProjectFile; fxRows: FxRow[] } | null;
} = {
  negotiation: newNegotiationState(),
  multiSku: newMultiSkuState(),
  multiSkuTouched: false,
  variance: newVarianceState(),
  insurance: seedInsuranceStateFromProject(),
  exportPricing: seedExportPricingFromProject(),
  exportPricingTouched: false,
  history: new WorkbenchHistoryStack(30),
  baselineSnapshot: null,
};

function resetHistoryBaseline(): void {
  midTermPanels.history.clear();
  midTermPanels.baselineSnapshot = {
    project: structuredClone(state.project),
    fxRows: structuredClone(state.fxRows),
  };
  midTermPanels.insurance = seedInsuranceStateFromProject(state.project);
  midTermPanels.exportPricing = seedExportPricingFromProject(state.project);
  midTermPanels.exportPricingTouched = false;
}

const quickCosts=new QuickCostsController();
const fieldHelp=new FieldHelpController();
const onboarding=new OnboardingController();
const mobileSettings=new MobileSettingsController();


function initialState(): AppState {
  const draft = loadDraft();
  const project = draft.payload?.project ?? sampleProjectFile();
  const fxRows = draft.payload?.fxRows ?? booksToRows(project.fx_books);
  workflow.pairFxLease=draft.payload?.pair_fx_row_key===JSON.stringify(fxRows)&&draft.payload.pair_fx_row_key===JSON.stringify(booksToRows(project.fx_books))?{row_key:draft.payload.pair_fx_row_key,books:project.fx_books}:null;
  workflow.restoredFromDraft = draft.payload !== null;
  workflow.workspaceMode = loadWorkspaceMode();
  if (workflow.restoredFromDraft) workflow.workspaceNote = '已恢复本机草稿；按保存的报价、费用与假设继续核对。';
  workflow.draftFailure = draft.failure;
  return {
    project,
    fxRows,
    result: null,
    comparison: null,
    error: null,
    status: '',
    statusLevel: 'info',
    fileEvidence:unknownFileEvidence(),
    fileName: null,
    savedAt: null,
    dirty: draft.payload !== null,
  };
}

let state: AppState;

const boundEvents = new Set<string>();

const containerBill=new ContainerBillController({stateOwner:workbenchState,project:()=>currentProject(),render:()=>render(),blocked:()=>workflow.recoveryStage!==null,write:writeBillFile,onChange:()=>containerPair.cancelReads()});
const containerPair=new ContainerCostPairController({stateOwner:workbenchState,project:()=>currentProject(),bill:()=>containerBill.draft,render:()=>runUi('RENDER',()=>render()),blocked:()=>workflow.recoveryStage!==null,write:writeBillFile,
 inputIssues:pairedFxDraftIssues,
 install:installPair,cancelOtherReads:()=>{workflow.projectReadEpoch++;containerBill.cancelReads();workflow.settlementEpoch++;},afterInstall:()=>runUi('RENDER',()=>{recompute();render();})});
const feeTaxWorkspace=new FeeTaxAttachmentWorkspace({
 stateOwner:workbenchState,
 storage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},
 currentPairText:()=>!workflow.stateInitialized||workflow.pendingCalculation||!containerPair.pair||containerPair.editor||containerPair.reviewEditor||containerPair.liveIssues().length?null:serializeContainerCostPair(containerPair.pair),
 blocked:()=>workflow.recoveryStage!==null,write:writeFeeTaxFile,onChange:()=>{feePrecisionWorkspace.refresh();feeEnvelopeWorkspace.externalChanged();},
});
const feePrecisionWorkspace=new FeePrecisionSelectionWorkspace({
 stateOwner:workbenchState,
 storage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},
 currentSources:()=>{
  if(!workflow.stateInitialized||workflow.pendingCalculation||!containerPair.pair||containerPair.editor||containerPair.reviewEditor||containerPair.liveIssues().length)return null;
  const s=feeTaxWorkspace.controller.state(),a=s.attachment,pair_json=serializeContainerCostPair(containerPair.pair);
  if(!a||s.editor||s.mutation_busy||a.pair_snapshot_json!==pair_json)return null;
  return{pair_json,attachment_json:JSON.stringify(a,null,2)+'\n'};
 },blocked:()=>workflow.recoveryStage!==null,write:writeFeeTaxFile,onChange:()=>feeEnvelopeWorkspace.externalChanged(),
});
const envelopeExclusive = typeof navigator !== 'undefined' && navigator.locks ? <T>(name:string,task:()=>T)=>navigator.locks.request(name,{mode:'exclusive'},()=>task()) : null;
const feeEnvelopeWorkspace=new FeeEnvelopeWorkspace({
 stateOwner:workbenchState,
 storage:createFeeEnvelopeBrowserStorage({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),removeItem:key=>localStorage.removeItem(key)},envelopeExclusive),
 cacheWritable:envelopeExclusive!==null,blocked:()=>workflow.recoveryStage!==null,write:writeFeeTaxFile,currentSources:currentEnvelopeSources,captureWorkbench:captureCurrentFeeWorkbench,
 exerciseExportBusy:()=>workflow.projectResourceBusy,
 prepareCandidate:async preview=>{const summary=await runtimeCandidatePreparer.prepare(preview);return{summary,backup_json:runtimeCandidatePreparer.backup(summary)};},
 applyCandidate:(summary,active)=>runtimeCandidatePreparer.apply(summary,active),discardCandidate:summary=>runtimeCandidatePreparer.discard(summary),
 afterApply:()=>runUi('RENDER',()=>{workflow.calculatedAt=new Date().toLocaleTimeString('zh-CN',{hour12:false});recomputeSensitivity();recomputeCustomerPreview();render();}),
 applicationDisplayFailed:()=>showFatalFailure('RENDER'),
});
const runtimeCandidatePreparer=new RuntimeFeeWorkbenchCandidatePreparer({owner:workbenchState,capture:captureCurrentFeeWorkbench,targets:{get app(){return state;},workflow,bill:containerBill,pair:containerPair,tax:feeTaxWorkspace.controller,precision:feePrecisionWorkspace.controller,envelope:feeEnvelopeWorkspace.controller,taxUi:feeTaxWorkspace,precisionUi:feePrecisionWorkspace,envelopeUi:feeEnvelopeWorkspace}});
/** Read committed sources and unfinished state; a capture never grants application authority. */
function captureCurrentFeeWorkbench():RuntimeFeeWorkbenchCapture{
 return captureFeeSemanticBudget(workbenchState,{
  project:()=>({project:state.project,fxRows:state.fxRows,fileEvidence:state.fileEvidence,fileName:state.fileName,savedAt:state.savedAt,dirty:state.dirty}),
  workflow:()=>({
   stateInitialized:workflow.stateInitialized,pendingCalculation:workflow.pendingCalculation,pairFxLease:workflow.pairFxLease,
   projectReadEpoch:workflow.projectReadEpoch,projectReadToken:workflow.projectReadToken,settlementEpoch:workflow.settlementEpoch,settlementPlan:workflow.settlementPlan,
   sensitivityControls:workflow.sensitivityControls,customerFields:workflow.customerFields,customerView:workflow.customerView,customerReviewed:workflow.customerReviewed,
   recoveryStage:workflow.recoveryStage,recoveryReviewBusy:workflow.recoveryReviewBusy,projectSaveBusy:workflow.projectSaveBusy,projectResourceBusy:workflow.projectResourceBusy,
   settlementBusy:workflow.settlementBusy,customerSummaryBusy:workflow.customerSummaryBusy,customerPdfBusy:workflow.customerPdfBusy,
  }),
  bill:()=>({capture:containerBill.workbenchCapture(),draft:containerBill.draft}),
  pair:()=>({capture:containerPair.workbenchCapture(),pair:containerPair.pair,editor:containerPair.editor,reviewEditor:containerPair.reviewEditor}),
  attachment:()=>feeTaxWorkspace.controller.workbenchCapture(),precision:()=>feePrecisionWorkspace.controller.workbenchCapture(),envelope:()=>feeEnvelopeWorkspace.controller.workbenchCapture(),
  attachment_workspace:()=>feeTaxWorkspace.workbenchCapture(),precision_workspace:()=>feePrecisionWorkspace.workbenchCapture(),envelope_workspace:()=>feeEnvelopeWorkspace.workbenchCapture(),
  pending:()=>observeFeeSourcePending(workflow.editedControl),storage:()=>observeFeeSourceStorage(key=>localStorage.getItem(key)),
 }).capture;
}
function currentEnvelopeSources():FeeEnvelopeSources|null{
 if(!workflow.stateInitialized||workflow.pendingCalculation||!containerBill.draft||containerPair.editor||containerPair.reviewEditor||containerPair.busy||containerBill.busy)return null;
 const tax=feeTaxWorkspace.controller.state(),precision=feePrecisionWorkspace.controller.state();
 if(tax.editor||tax.mutation_busy||precision.editor||precision.mutation_busy||containerPair.pair&&containerPair.liveIssues().length)return null;
 return{project_json:serializeProject(currentProject()),bill_json:serializeContainerBillDraft(containerBill.draft),pair_json:containerPair.pair?serializeContainerCostPair(containerPair.pair):null,attachment_json:tax.attachment?JSON.stringify(tax.attachment,null,2)+'\n':null,precision_json:precision.selection?JSON.stringify(precision.selection,null,2)+'\n':null};
}
function installPair(pair:ContainerCostPair):void {
 // Prepare every potentially failing conversion before replacing either in-memory half.
 const project=structuredClone(pair.project),bill=structuredClone(pair.bill),fxRows=booksToRows(project.fx_books),billText=serializeContainerBillDraft(bill),row_key=JSON.stringify(fxRows);
 const controls=newSensitivityControls(),publicFields=emptyCustomerQuoteFields();
 uiPrompt.pendingReplace=null;
 workflow.projectReadEpoch++;workflow.settlementEpoch++;workflow.recoveryReviewEpoch++;
 state.project=project;state.fxRows=fxRows;workflow.pairFxLease={row_key,books:project.fx_books};
  workflow.workspaceNote='当前来自完整配对文件；账单与核对记录不自动应用为项目费用。';
 containerBill.installPrepared(bill,billText);
 workflow.settlementPlan=null;workflow.sensitivityControls=controls;workflow.customerFields=publicFields;workflow.customerView='full';workflow.customerReviewed=false;workflow.customerPreview=null;
 state.result=null;state.comparison=null;state.fileEvidence=unknownFileEvidence();state.fileName=null;state.savedAt=null;state.dirty=true;
 expandedEvidenceSections.add('container-cost-pair');expandedEvidenceSections.add('container-bill');
}

const recentProjects = new RecentProjectsController({
 storage:{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),removeItem:key=>localStorage.removeItem(key)},
 context:()=>JSON.stringify({project:currentProject(),fxRows:state.fxRows,projectReadEpoch: workflow.projectReadEpoch,settlementEpoch: workflow.settlementEpoch,fileName:state.fileName,savedAt:state.savedAt,dirty:state.dirty,
  settlementPlan: workflow.settlementPlan,sensitivityControls: workflow.sensitivityControls,customerFields: workflow.customerFields,customerReviewed: workflow.customerReviewed,customerView: workflow.customerView,bill:containerBill.draft,billMessage:containerBill.message,
  pair:containerPair.pair,editor:containerPair.editor,reviewEditor:containerPair.reviewEditor,copyName:containerPair.copyName,copyAcknowledged:containerPair.copyAcknowledged,copyCandidate:containerPair.copyCandidate,pairMessage:containerPair.message}),
 capture:()=>serializeProject(currentProject()),captureIssues:pairedFxDraftIssues,
 install:text=>{workflow.projectReadEpoch++;return openProjectFromText(text,'',true);},
 write:writeBillFile,render:()=>render(),blocked:()=>workflow.recoveryStage!==null,id:()=>crypto.randomUUID(),now:()=>new Date().toISOString(),
});
function invalidateRecentProjects():void {
 if(!recentProjects.invalidate())return;
 const host=document.querySelector<HTMLElement>('[data-recent-host]');if(host)host.innerHTML=renderRecentProjectsBody(recentProjects);
}

function showFatalFailure(stage: FailureStage): void {
  recentProjects.invalidate();
  onboarding.dismiss(false,false);
  fieldHelp.dismiss(false);
  mobileSettings.dismiss(false);workflow.editedControl=null;
  workflow.projectReadEpoch++;
  workflow.recoveryStage = stage;
  containerBill.cancelReads();
  containerPair.cancelReads();
  workflow.settlementEpoch++;
  workflow.recoveryReviewEpoch++; workflow.recoveryReviewBusy = false; workflow.inputLocations = [];
  if (workflow.stateInitialized) { state.result = null; state.comparison = null; }
  workflow.customerReviewed = false; workflow.customerPreview = null; workflow.sensitivityAnalysis = null;
  showRecoveryView(stage,recoveryActions());
}
function recoveryActions() {return {retry:retryInterface,backup:backupRecovery,...(feeEnvelopeWorkspace.applicationBackup() ? {appliedBackup:()=>{void feeEnvelopeWorkspace.backupApplication();}} : {})};}
function runUi(stage: FailureStage, operation: () => void): void {
  try { operation(); } catch { showFatalFailure(stage); }
}
function retryInterface(): void {
  const initializing = !workflow.stateInitialized;
  const startupWarning = workflow.stateInitialized && state.status === workflow.draftFailure ? workflow.draftFailure : null;
  workflow.recoveryStage = null;
  runUi('STARTUP',()=>{
    if (!workflow.stateInitialized) initializeAppState();
    containerBill.loadLocal();
    containerPair.loadLocal();
    bind(); recompute(false);
    if ((initializing && workflow.draftFailure) || startupWarning) { state.status = startupWarning ?? workflow.draftFailure!; state.statusLevel = 'warn'; }
    render();
  });
}
function backupRecovery(): void {
  if (!workflow.recoveryStage) return;
  try {
    const taxState = feeTaxWorkspace.controller.state();
    const precisionState = feePrecisionWorkspace.controller.state();
    const envelopeState = feeEnvelopeWorkspace.controller.state();
    const feeTaxRaw = readStorageRecord(FEE_TAX_ATTACHMENT_STORAGE_KEYS);
    const feePrecisionRaw = readStorageRecord(FEE_PRECISION_SELECTION_STORAGE_KEYS);
    const feeEnvelopeRaw = safeReadStorage(FEE_ENVELOPE_STORAGE_KEY);
    const extraSections: Record<string, unknown> = {
      ...(taxState.attachment || taxState.editor || Object.values(feeTaxRaw).some((v) => v && v !== 'null')
        ? { fee_tax_attachment_memory: taxState.attachment, fee_tax_attachment_editor: taxState.editor, fee_tax_attachment_raw: feeTaxRaw }
        : {}),
      ...(precisionState.selection || precisionState.editor || Object.values(feePrecisionRaw).some((v) => v && v !== 'null')
        ? { fee_precision_selection_memory: precisionState.selection, fee_precision_selection_editor: precisionState.editor, fee_precision_selection_raw: feePrecisionRaw }
        : {}),
      ...(envelopeState.current || envelopeState.incoming_raw || feeEnvelopeRaw !== null
        ? { fee_envelope_memory: envelopeState, fee_envelope_raw: feeEnvelopeRaw }
        : {}),
    };
    const text = buildRecoverySnapshotText({
      stage: workflow.recoveryStage,
      workbench_state_owner:workbenchState.status(),
      project: workflow.stateInitialized ? state.project : null,
      fx_rows: workflow.stateInitialized ? state.fxRows : null,
      settlement_plan: workflow.settlementPlan,
      sensitivity: workflow.sensitivityControls,
      customer_fields: workflow.customerFields,
      container_bill: containerBill.draft,
      container_cost_pair: containerPair.pair,
      container_cost_editor: containerPair.editor,
      container_review_editor: containerPair.reviewEditor,
      container_business_copy: containerPair.copyCandidate?.pair,
      extraSections,
    });
    downloadText('internal-recovery-snapshot.json', text);
    showRecoveryView(workflow.recoveryStage, recoveryActions(), '已发起内部恢复备份下载，请确认文件已保存；原项目与草稿未改写');
  } catch {
    showRecoveryView(workflow.recoveryStage, recoveryActions(), '恢复备份下载失败，当前内存输入仍保留；请不要刷新，检查浏览器下载权限后重试');
  }
}

function onSettlementField(target: HTMLInputElement | HTMLSelectElement): void {
  if (!workflow.settlementPlan) return;
  const field = target.dataset.settlementField;
  const kind = target.dataset.settlementRow;
  const index = Number(target.dataset.settlementIndex);
  if (kind === 'payment') {
    const row = workflow.settlementPlan.payments[index];
    if (row && field === 'basis' && ['AMOUNT','PERCENT'].includes(target.value)) row.basis = target.value as typeof row.basis;
    else if (row && (field === 'value' || field === 'date' || field === 'trigger')) row[field] = target.value;
  } else if (kind === 'fee') {
    const row = workflow.settlementPlan.bank_fees[index];
    if (row && field === 'source' && ['EXISTING','EXTRA'].includes(target.value)) {
      row.source = target.value as typeof row.source;
      // Preserve old values; incompatible associations must be cleared explicitly.
      row.not_in_project = false;
    } else if (row && (field === 'bearer' || field === 'payer') && ['UNCONFIRMED','BUYER','SELLER'].includes(target.value)) row[field] = target.value as typeof row.bearer;
    else if (row && field === 'not_in_project') row.not_in_project = target instanceof HTMLInputElement && target.checked;
    else if (row && (field === 'cost_id' || field === 'amount' || field === 'currency' || field === 'date' || field === 'reference')) row[field] = target.value;
  } else if (kind === 'funding-event' && (['1.2','1.3','1.4','1.5'].includes(workflow.settlementPlan.version))) {
    const row = workflow.settlementPlan.funding?.events?.[index];
    if (row && field === 'direction' && ['INCREASE','DECREASE'].includes(target.value)) row.direction = target.value as typeof row.direction;
    else if (row && (field === 'amount' || field === 'currency' || field === 'date' || field === 'reference')) row[field] = target.value;
  } else if(kind==='funding-rate'&&(workflow.settlementPlan.version==='1.3'||workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')){
    const row=workflow.settlementPlan.funding?.rate_events?.[index];
    if(row&&(field==='date'||field==='annual_rate'||field==='reference'))row[field]=target.value;
  } else if(kind==='funding-rounding'&&(workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')){
    const row=workflow.settlementPlan.funding!.rounding!;
    if(field === 'status'&&['UNCONFIRMED','NOT_APPLIED','APPLIED'].includes(target.value))row.status=target.value as typeof row.status;
    else if(field === 'scope'&&(workflow.settlementPlan.version==='1.5'?['UNCONFIRMED','TOTAL','INTERVALS','PERIODS']:['UNCONFIRMED','TOTAL','INTERVALS']).includes(target.value)){row.scope=target.value as typeof row.scope;row.status='UNCONFIRMED';row.intervals_confirmed=false;}
    else if(field === 'mode'&&['UNCONFIRMED','HALF_UP','HALF_EVEN','DOWN'].includes(target.value))row.mode=target.value as typeof row.mode;
    else if(field === 'unit'||field === 'reference')row[field]=target.value;
    else if(field === 'intervals_confirmed')row.intervals_confirmed=target instanceof HTMLInputElement&&target.checked;
  } else if(kind==='funding-period-schedule'&&workflow.settlementPlan.version==='1.5'){
    const row=workflow.settlementPlan.funding!.period_schedule!;
    if(field==='status'&&['UNCONFIRMED','PROVIDED'].includes(target.value))row.status=target.value as typeof row.status;
    else if(field==='reference')row.reference=target.value;
    else if(field === 'periods_confirmed')row.periods_confirmed=target instanceof HTMLInputElement&&target.checked;
  } else if(kind==='funding-period'&&workflow.settlementPlan.version==='1.5'){
    const row=workflow.settlementPlan.funding!.period_schedule!.periods[index];
    if(row&&(field==='start_date'||field==='end_date'||field==='reference'))row[field]=target.value;
  } else if (kind === 'funding' && workflow.settlementPlan.version !== '1.0' && workflow.settlementPlan.funding) {
    const row = workflow.settlementPlan.funding;
    if (field === 'status' && ['UNCONFIRMED','NOT_MODELED','PROVIDED'].includes(target.value)) row.status = target.value as typeof row.status;
    else if (field === 'kind' && ['UNCONFIRMED','FINANCING','OPPORTUNITY'].includes(target.value)) row.kind = target.value as typeof row.kind;
    else if (field === 'party' && ['UNCONFIRMED','BUYER','SELLER'].includes(target.value)) row.party = target.value as typeof row.party;
    else if (field === 'day_basis' && ['UNCONFIRMED','ACT_365F','ACT_360'].includes(target.value)) row.day_basis = target.value as typeof row.day_basis;
    else if (field === 'balance_model' && (['1.2','1.3','1.4','1.5'].includes(workflow.settlementPlan.version)) && ['CONSTANT','EVENTS'].includes(target.value)) { row.balance_model = target.value as typeof row.balance_model; row.status = 'UNCONFIRMED'; }
    else if(field === 'rate_model'&&(workflow.settlementPlan.version==='1.3'||workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')&&['CONSTANT','EVENTS'].includes(target.value)){row.rate_model=target.value as typeof row.rate_model;row.status='UNCONFIRMED';}
    else if (field === 'principal' || field === 'currency' || field === 'start_date' || field === 'end_date' || field === 'annual_rate' || field === 'reference') row[field] = target.value;
  } else if (field === 'method' && ['UNCONFIRMED','TT','LC','OA'].includes(target.value)) workflow.settlementPlan.method = target.value as typeof workflow.settlementPlan.method;
  else if (field === 'bank_status' && ['UNCONFIRMED','NO_FEES','LISTED'].includes(target.value)) workflow.settlementPlan.bank_status = target.value as typeof workflow.settlementPlan.bank_status;
  else if (field === 'notes') workflow.settlementPlan.notes = target.value;
  if((workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')&&((kind==='funding-event'||kind==='funding-rate')&&field==='date'||kind==='funding'&&['start_date','end_date','balance_model','rate_model'].includes(field??'')))workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;
  if(workflow.settlementPlan.version==='1.5'){
    const f=workflow.settlementPlan.funding!;
    if(['funding','funding-event','funding-rate','funding-period','funding-rounding'].includes(kind??'')||kind==='funding-period-schedule'&&field!=='periods_confirmed')f.period_schedule!.periods_confirmed=false;
    if(kind==='funding-rounding'&&['mode','unit','reference'].includes(field??''))f.rounding!.status='UNCONFIRMED';
  }
  workflow.settlementEpoch++;
  render();
}

async function saveSettlement(): Promise<void> {
  if (workflow.settlementBusy) return;
  let writing=false;
  try {
    if (!workflow.settlementPlan) throw Error('请先创建内部付款计划');
    const text = serializeSettlementPlan(workflow.settlementPlan);
    writing=true;
    workflow.settlementBusy = true;
    render();
    const picker = (window as SaveFilePickerWindow).showSaveFilePicker;
    if (picker) {
      const handle = await picker.call(window, { suggestedName: 'internal-settlement-plan.json', types: [{ description: '内部付款计划', accept: { 'application/json': ['.json'] } }] });
      const writable = await handle.createWritable(); await writable.write(text); await writable.close();
      state.status = '已保存内部付款计划快照；项目保存状态未改变，后续付款编辑须再次单独保存';
    } else { downloadText('internal-settlement-plan.json', text); state.status = '已发起内部付款计划下载，请确认已保存；项目文件不包含付款计划'; }
    state.statusLevel = 'warn';
  } catch (error) {
    state.status = error instanceof Error && error.name === 'AbortError' ? '已取消付款计划保存，输入保留' : writing?'付款计划保存失败，请检查浏览器保存权限或存储空间后重试；输入保留':`付款计划保存失败：${error instanceof Error ? error.message : String(error)}`;
    state.statusLevel = 'warn';
  } finally { workflow.settlementBusy = false; render(); }
}

function recomputeCustomerPreview(): void {
  workflow.customerPreview = null;
  workflow.customerError = null;
  try { workflow.customerPreview = projectCustomerQuote(currentProject(), workflow.customerFields); }
  catch (error) { workflow.customerError = error instanceof Error ? error.message : '公开报价数据未完成，请核对'; }
}

function recomputeSensitivity(): void {
  workflow.sensitivityAnalysis = null;
  workflow.sensitivityError = null;
  if (!workflow.sensitivityControls.enabled) return;
  try { workflow.sensitivityAnalysis = projectSensitivity(currentProject(), workflow.sensitivityControls); }
  catch (error) { workflow.sensitivityError = error instanceof Error ? error.message : String(error); }
}

function currentProject(): ProjectFile {
  return { ...state.project, fx_books: workflow.pairFxLease?.row_key===JSON.stringify(state.fxRows)?workflow.pairFxLease.books:rowsToBooks(state.fxRows) };
}
function pairedFxDraftIssues():string[]{
 if(workflow.pairFxLease?.row_key===JSON.stringify(state.fxRows))return[];
 if(state.fxRows.some(r=>!r.from.trim()||!r.to.trim()||!r.rate.trim()))return['汇率行尚未填写完整，请先修正再捕获或另存配对；原行仍在草稿和恢复备份中'];
 const keys=state.fxRows.map(r=>JSON.stringify([r.type,r.date,r.valid_from??'',r.valid_to??'',r.from,r.to]));
 return new Set(keys).size!==keys.length?['汇率行有重复币种对和适用期，请先核对；配对不会静默覆盖其中一行']:[];
}

function recompute(persistDraft = true): void {
  workflow.pendingCalculation = false;
  workflow.inputLocations = [];
  const project = currentProject();
  try {
    const trade = toTrade(project);
    const template = toScenario(project);
    const scenario = scenarioWithDerivedInclusions(template, trade);
    state.result = analyze({
      trade,
      scenario,
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });
    state.comparison = compare({
      trade,
      template,
      scenarios: toScenarios(project),
      anchor: project.anchor,
      taxProfile: project.tax_profile,
      fxBooks: project.fx_books,
    });
    state.error = null;
    const errors = state.result.warnings.filter((warning) => warning.level === 'ERROR').length;
    const warns = state.result.warnings.filter((warning) => warning.level === 'WARN').length;
    const infos = state.result.warnings.filter((warning) => warning.level === 'INFO').length;
    state.status =
      errors > 0 ? `${errors} 条错误级提示` : `${warns} 条提示 · ${infos} 条说明`;
    state.statusLevel = errors > 0 ? 'error' : 'info';
  } catch (error) {
    state.result = null;
    state.comparison = null;
    if (!isEngineError(error)) throw error;
    const failure = inputFailure(error);
    workflow.inputLocations = inputSections(error);
    state.error = `${failure.message}\n${failure.hint}`;
    if (isEngineError(error) && (project.anchor.kind === 'ACTUAL_QUOTES' || project.term_scenarios !== undefined || project.items.some(item => item.applicable_incoterms !== undefined || item.alternative_group?.trim()))) {
      try {
        state.comparison = compare({ trade: toTrade(project), template: toScenario(project), anchor: project.anchor,
          scenarios: toScenarios(project),
          taxProfile: project.tax_profile, fxBooks: project.fx_books });
      } catch { /* 公共输入不完整时仍显示错误，不沿用旧结果。 */ }
    }
    state.status = `输入不足以完成计算：${failure.hint}`;
    state.statusLevel = 'error';
  }
  if (persistDraft) workflow.draftStorageUnavailable = !saveDraft(state.project, state.fxRows, workflow.pairFxLease?.row_key);
  workflow.calculatedAt = new Date().toLocaleTimeString('zh-CN',{hour12:false});
  recomputeSensitivity();
  recomputeCustomerPreview();
}

/** 把计算结果回填到录入区：金额与归属，让用户边录边看到结果 */
function enrichmentMap(): Map<string, ItemEnrichment> {
  const map = new Map<string, ItemEnrichment>();
  if (state.result === null) return map;
  for (const enriched of state.result.items) {
    map.set(enriched.item.cost_id, {
      base_amount: enriched.base_amount,
      responsibility: enriched.responsibility,
      exclusion: enriched.exclusion,
      rule_id: enriched.rule_id,
      note: enriched.note,
    });
  }
  return map;
}

// ---------- 输入绑定 ----------

function focusKeyOf(element: Element): string | null {
  const dataset = (element as HTMLElement).dataset;
  if(dataset.recentField!==undefined)return `recent:${dataset.recentField}`;
  if(dataset.quickCostField!==undefined)return `quick-cost:${dataset.quickCostKind}:${dataset.quickCostField}`;
  if(dataset.pairEditorField!==undefined)return `pair-editor:${dataset.pairEditorField}`;
  if(dataset.pairCopyField!==undefined)return `pair-copy:${dataset.pairCopyField}`;
  if(dataset.pairReviewField!==undefined)return `pair-review:${dataset.pairReviewField}`;
  if(dataset.billField!==undefined)return `bill:${dataset.billRow??''}:${dataset.billTier??''}:${dataset.billField}`;
  if (dataset.negotiationField !== undefined) return `negotiation:${dataset.negotiationField}`;
  if (dataset.multiskuField !== undefined) return `multisku:${dataset.multiskuIndex ?? ''}:${dataset.multiskuField}`;
  if (dataset.varianceField !== undefined) return `variance:${dataset.varianceField}`;
  if (dataset.insuranceField !== undefined) return `insurance:${dataset.insuranceField}`;
  if (dataset.exportPricingField !== undefined) return `export-pricing:${dataset.exportPricingField}`;
  if (dataset.sensitivityField !== undefined) return `sensitivity:${dataset.sensitivityField}`;
  if (dataset.customerField !== undefined) return `customer:${dataset.customerField}`;
  if (dataset.evidenceOwner !== undefined && dataset.evidenceField !== undefined) {
    return `evidence:${dataset.evidenceOwner}:${dataset.evidenceId ?? ''}:${dataset.evidenceField}`;
  }
  if (dataset.path !== undefined) return `path:${dataset.path}`;
  if (dataset.logisticsKind !== undefined) return `logistics:${dataset.logisticsKind}:${dataset.logisticsField}:${dataset.segmentIndex ?? ''}`;
  if (dataset.contractCost !== undefined) return `contract:${dataset.contractCost}:${dataset.contractField}`;
  if (dataset.item !== undefined && dataset.itemField !== undefined) {
    return `item:${dataset.item}:${dataset.itemField}${dataset.term === undefined ? '' : `:${dataset.term}`}`;
  }
  if (dataset.fx !== undefined && dataset.fxField !== undefined) {
    return `fx:${dataset.fx}:${dataset.fxField}`;
  }
  if (dataset.action === 'switch-incoterm' && dataset.incoterm !== undefined && typeof (element as HTMLElement).closest === 'function' && (element as HTMLElement).closest('.incoterm-quick-bar') !== null) {
    return `incoterm-chip:${dataset.incoterm}`;
  }
  return null;
}

function restoreFocus(key: string | null): void {
  if (key === null) return;
  const element = Array.from(document.querySelectorAll<HTMLElement>('[data-path],[data-item],[data-fx],[data-evidence-owner],[data-contract-cost],[data-logistics-kind],[data-sensitivity-field],[data-negotiation-field],[data-multisku-field],[data-variance-field],[data-insurance-field],[data-export-pricing-field],[data-customer-field],[data-bill-field],[data-pair-editor-field],[data-pair-copy-field],[data-pair-review-field],[data-quick-cost-field],[data-recent-field],.incoterm-quick-bar [data-action="switch-incoterm"]')).find(
    (candidate) => focusKeyOf(candidate) === key,
  );
  element?.focus();
}

function setPath(path: string, raw: string): void {
  const parts = path.split('.');
  let cursor = state.project as unknown as Record<string, unknown>;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const key = parts[index];
    if (key === undefined) return;
    const next = cursor[key];
    if (typeof next !== 'object' || next === null) cursor[key] = {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1];
  if (last === undefined) return;
  const trimmed = raw.trim();
  const optional =
    path.startsWith('facts.') || path.endsWith('_date') || path === 'goods.tax_key' || path === 'export_date';
  cursor[last] = optional && trimmed === '' ? undefined : trimmed;
}

function onProjectField(path: string, target: HTMLInputElement | HTMLSelectElement): void {
  if (path.startsWith('term_scenarios.')) {
    const term = path.split('.')[1] as Incoterm;
    if (!INCOTERMS.includes(term)) return;
    const record = (state.project.term_scenarios ??= {})[term] ??= {};
    record.quote ??= emptyContractQuote(state.project);
    invalidateEvidence(record.quote_evidence);
    invalidateEvidence(record.insurance?.evidence);
    if (path.endsWith('.named_place')) invalidateEvidence(record.transport?.evidence);
  }
  if (path.startsWith('goods.') || path.startsWith('facts.') || path === 'base_currency') {
    for (const record of Object.values(state.project.term_scenarios ?? {})) {
      invalidateEvidence(record.quote_evidence);
      invalidateEvidence(record.insurance?.evidence);
      invalidateEvidence(record.transport?.evidence);
      if (path.startsWith('facts.') || path === 'base_currency') Object.values(record.responsibility_overrides ?? {}).forEach(override => invalidateEvidence(override.evidence));
    }
  }
  const rules = state.project.tax_profile.import;
  if (path.startsWith('route.')) state.project.route ??= emptyRoute();
  if (path.startsWith('tax_profile.import.eligibility.')) rules.eligibility ??= emptyEligibility();
  if (path.startsWith('route.') || ['goods.tax_key', 'tax_profile.import.declarationDate', 'tax_profile.import.calculationMode'].includes(path)) {
    invalidateEvidence(rules.eligibility?.duty_evidence);
    invalidateEvidence(rules.eligibility?.vat_evidence);
  }
  if (['tax_profile.import.hsTable.basis', 'tax_profile.import.eligibility.agreement_name'].includes(path)) invalidateEvidence(rules.eligibility?.duty_evidence);
  if (['tax_profile.import.vatDeductibleForBuyer', 'tax_profile.import.eligibility.vat_taxpayer', 'tax_profile.import.eligibility.vat_use'].includes(path)) invalidateEvidence(rules.eligibility?.vat_evidence);
  if (['tax_profile.import.dutyRates.fallback', 'tax_profile.import.vatRate', 'tax_profile.import.consumptionTax.rate'].includes(path)) {
    invalidateEvidence(state.project.tax_profile.import.rateEvidence);
  }
  if (path === 'tax_profile.import.hsTable.basis') {
    ensureHsTable(state.project).entries.forEach((entry) => invalidateEvidence(entry.evidence));
  }
  if (path === 'tax_profile.import.consumptionTax.rate') {
    state.project.tax_profile.import.consumptionTax = target.value.trim() === '' ? null : {
      rate: target.value.trim(), basis: 'DUTIABLE_PLUS_DUTY',
    };
    return;
  }
  if (path === 'tax_profile.import.vatDeductibleForBuyer' && target instanceof HTMLInputElement) {
    state.project.tax_profile.import.vatDeductibleForBuyer = target.checked;
    return;
  }
  if (path === 'tax_profile.export.rebate.rebateLagDays') {
    const trimmed = target.value.trim();
    if (trimmed === '') {
      delete state.project.tax_profile.export.rebate.rebateLagDays;
    } else if (/^\d+$/.test(trimmed)) {
      state.project.tax_profile.export.rebate.rebateLagDays = Number(trimmed);
    }
    return;
  }
  if (
    path === 'tax_profile.export.rebate.sellerFundingRate' ||
    path === 'tax_profile.export.rebate.endingCreditBalance' ||
    path === 'tax_profile.export.rebate.consumption_tax_rebate_rate'
  ) {
    const key = path.split('.').pop() as 'sellerFundingRate' | 'endingCreditBalance' | 'consumption_tax_rebate_rate';
    const trimmed = target.value.trim();
    if (trimmed === '') delete state.project.tax_profile.export.rebate[key];
    else state.project.tax_profile.export.rebate[key] = trimmed;
    return;
  }
  if (path === 'anchor.kind') {
    const kind = target.value as ComparisonAnchor['kind'];
    const fallbackTotal = state.result?.buyer.landed_cost_with_tax.toFixed(2) ?? '900000.00';
    state.project.anchor =
      kind === 'FIXED_MARKET_PRICE'
        ? { kind, buyer_total: fallbackTotal, currency: state.project.base_currency }
        : kind === 'FIXED_MARGIN_RATE'
          ? { kind, margin_rate: '0.2' }
          : kind === 'ACTUAL_QUOTES' ? { kind } : { kind: 'FIXED_QUOTE' };
    return;
  }
  setPath(path, target.value);
}

function onItemField(costId: string, field: string, target: HTMLInputElement | HTMLSelectElement): void {
  const item = state.project.items.find((candidate) => candidate.cost_id === costId);
  if (item === undefined) return;
  for (const record of Object.values(state.project.term_scenarios ?? {})) invalidateEvidence(record.responsibility_overrides?.[costId]?.evidence);
  const value = target.value;
  if (['currency', 'fx_type', 'fx_date'].includes(field)) invalidateEvidence(item.fx_evidence);
  const isCheckbox = target instanceof HTMLInputElement && target.type === 'checkbox';
  switch (field) {
    case 'container_charge': item.container_charge = value.trim() ? value as ContainerCharge : undefined; break;
    case 'container_charge_scope': item.container_charge_scope = value.trim() || undefined; break;
    case 'applicability':
      item.applicable_incoterms = value === 'ALL' ? undefined : value === 'NONE' ? []
        : value === 'SELLER' ? ['CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']
        : value === 'BUYER' ? ['EXW', 'FCA', 'FAS', 'FOB'] : [state.project.incoterm];
      break;
    case 'applicable_term': {
      if (!(target instanceof HTMLInputElement)) break;
      const term = target.dataset.term as Incoterm;
      if (!INCOTERMS.includes(term)) break;
      const terms = new Set(item.applicable_incoterms ?? INCOTERMS);
      if (target.checked) terms.add(term); else terms.delete(term);
      item.applicable_incoterms = INCOTERMS.filter(t => terms.has(t));
      break;
    }
    case 'alternative_group':
      item.alternative_group = value.trim() || undefined;
      break;
    case 'cost_name':
      item.cost_name = value;
      break;
    case 'trade_node':
      item.trade_node = value as TradeNode;
      break;
    case 'cost_category':
      item.cost_category = value as CostCategory;
      break;
    case 'customs_value':
      item.customs_value = value === '' ? undefined : value as CostItem['customs_value'];
      break;
    case 'pricing_method':
      item.pricing_method = value as PricingMethod;
      if (item.pricing_method === 'PERCENT' && item.calculation_base === undefined) {
        item.calculation_base = { kind: 'QUOTE_AMOUNT' };
      }
      if (item.pricing_method === 'TIERED') {
        item.tier_mode ??= 'MARGINAL';
        item.tier_basis ??= 'QUANTITY';
        ensureTiers(item);
      }
      break;
    case 'tier_mode':
      item.tier_mode = value as TierMode;
      break;
    case 'tier_basis':
      item.tier_basis = value as TierBasis;
      break;
    case 'tier_charge_lower':
      item.tier_charge_lower = isCheckbox ? target.checked : value === 'true';
      break;
    case 'tier-up':
    case 'tier-rate': {
      const index = Number(target.dataset.tierIndex ?? '-1');
      const tier = item.tiers?.[index];
      if (tier === undefined) break;
      if (field === 'tier-up') {
        const trimmed = value.trim();
        tier.up_to = trimmed === '' ? null : trimmed;
      } else {
        tier.rate = value.trim();
      }
      break;
    }
    case 'amount':
      item.amount = value.trim();
      break;
    case 'quantity':
      item.quantity = value.trim();
      break;
    case 'rate':
      item.rate = value.trim();
      break;
    case 'days':
      item.days = value.trim();
      break;
    case 'unit':
      item.unit = value.trim();
      break;
    case 'currency':
      item.currency = value.trim();
      break;
    case 'fx_type':
      item.fx_type = value as FxType;
      break;
    case 'fx_date':
      item.fx_date = value.trim() === '' ? undefined : value.trim();
      break;
    case 'occurrence_reason':
      item.occurrence_reason = value === '' ? undefined : (value as OccurrenceReason);
      break;
    case 'contained_in':
      item.contained_in_cost_id = value === '' ? undefined : value;
      break;
    case 'base':
      switch (value) {
        case 'GOODS_VALUE':
          item.calculation_base = { kind: 'GOODS_VALUE' };
          break;
        case 'QUOTE_AMOUNT':
          item.calculation_base = { kind: 'QUOTE_AMOUNT' };
          break;
        case 'CUSTOMS_DUTIABLE_VALUE':
          item.calculation_base = { kind: 'CUSTOMS_DUTIABLE_VALUE' };
          break;
        default:
          break;
      }
      break;
    case 'included_in_quoted_price':
      item.included_in_quoted_price = isCheckbox ? target.checked : value === 'true';
      break;
    case 'is_goods_value':
      item.is_goods_value = isCheckbox ? target.checked : false;
      break;
    case 'includes_port_charges':
      item.includes_port_charges = isCheckbox ? target.checked : false;
      break;
    default:
      break;
  }
}

/** HS 税率表：没有表结构时按需创建，避免用户先手动建一层空壳 */
function ensureHsTable(project: ProjectFile): HsRateTable {
  const rules = project.tax_profile.import;
  rules.hsTable ??= { basis: 'MFN', entries: [] };
  return rules.hsTable;
}

function onHsField(index: number, field: string, target: HTMLInputElement | HTMLSelectElement): void {
  const table = ensureHsTable(state.project);
  const entry = table.entries[index];
  if (entry === undefined) return;
  const value = target.value;
  const trimmed = value.trim();
  invalidateEvidence(entry.evidence);
  switch (field) {
    case 'code':
      entry.code = trimmed;
      break;
    case 'description':
      entry.description = value;
      break;
    case 'duty_type':
      entry.duty_type = value as DutyType;
      break;
    case 'duty_rate': {
      // 只维护当前口径的税率，避免让用户在一个单元格里填四个口径
      entry.duty_rates ??= {};
      if (trimmed === '') delete entry.duty_rates[table.basis];
      else entry.duty_rates[table.basis] = trimmed;
      break;
    }
    case 'vat_rate':
      entry.vat_rate = trimmed === '' ? undefined : trimmed;
      break;
    case 'consumption_tax_rate':
      entry.consumption_tax_rate = trimmed === '' ? undefined : trimmed;
      break;
    case 'specific_amount':
      entry.specific_amount = trimmed === '' ? undefined : trimmed;
      break;
    case 'specific_unit':
      entry.specific_unit = trimmed === '' ? undefined : trimmed;
      break;
    default:
      break;
  }
}

function onFxField(rowId: string, field: string, target: HTMLInputElement | HTMLSelectElement): void {
  const row = state.fxRows.find((candidate) => candidate.row_id === rowId);
  if (row === undefined) return;
  const value = target.value;
  invalidateEvidence(row.evidence);
  switch (field) {
    case 'type':
      row.type = value as FxType;
      break;
    case 'date':
      row.date = value.trim();
      break;
    case 'valid_from':
      row.valid_from = value.trim() === '' ? undefined : value.trim();
      break;
    case 'valid_to':
      row.valid_to = value.trim() === '' ? undefined : value.trim();
      break;
    case 'from':
      row.from = value.trim().toUpperCase();
      break;
    case 'to':
      row.to = value.trim().toUpperCase();
      break;
    case 'rate':
      row.rate = value.trim();
      break;
    default:
      break;
  }
}

function onEvidenceField(owner: string, id: string, field: string, value: string): void {
  if((owner==='transport-link'||owner==='transport-overlap')&&field!=='status'&&value.length>4000){state.status='关联依据字段超过4000字符，未替换原记录';state.statusLevel='warn';return;}
  let evidence: SourceEvidence;
  let values: unknown;
  if(owner==='transport-overlap'){
    if(state.project.schema_version!=='0.9')return;
    const [term,index]=JSON.parse(id) as [Incoterm,number],input=state.project.term_scenarios?.[term]?.transport_cost_links,r=input?.overlap_resolutions?.[index];if(!input||!r)return;
    evidence=r.evidence??=emptyEvidence();values=transportOverlapEvidenceValues(toTrade(state.project),toScenario(state.project,term),input,r);
  }else if(owner==='transport-link'){
    if(state.project.schema_version!=='0.9')return;
    const [term,costId]=JSON.parse(id) as [Incoterm,string];
    const link=state.project.term_scenarios?.[term]?.transport_cost_links?.links.find(l=>l.cost_id===costId),item=state.project.items.find(c=>c.cost_id===costId);if(!link||!item)return;
    evidence=link.evidence??=emptyEvidence();values=transportCostLinkEvidenceValues(item,toScenario(state.project,term),link);
  }else if (owner === 'transport' || owner === 'insurance') {
    const term = id as Incoterm;
    if (!INCOTERMS.includes(term)) return;
    const record = state.project.term_scenarios?.[term];
    if (!record?.[owner]) return;
    evidence = record[owner]!.evidence ??= emptyEvidence();
    const scenario = toScenario(state.project, term);
    values = owner === 'transport' ? transportEvidenceValues(scenario) : insuranceEvidenceValues(scenario, state.project.goods);
  } else if (owner === 'quote') {
    const term = id as Incoterm;
    if (!INCOTERMS.includes(term)) return;
    const record = (state.project.term_scenarios ??= {})[term] ??= {};
    record.quote ??= emptyContractQuote(state.project);
    evidence = record.quote_evidence ??= emptyEvidence();
    values = quoteEvidenceValues(toTrade(state.project), toScenario(state.project, term));
  } else if (owner === 'contract-cost') {
    const [term, costId] = JSON.parse(id) as [Incoterm, string];
    const override = state.project.term_scenarios?.[term]?.responsibility_overrides?.[costId];
    if (!override) return;
    evidence = override.evidence ??= emptyEvidence();
    values = overrideEvidenceValues(toTrade(state.project), toScenario(state.project, term), costId);
  } else if (owner === 'tax') {
    evidence = state.project.tax_profile.import.rateEvidence ??= emptyEvidence();
    values = taxEvidenceValues(state.project.tax_profile.import);
  }
  else if (owner === 'duty-eligibility' || owner === 'vat-eligibility') {
    const rules = state.project.tax_profile.import;
    const eligibility = rules.eligibility ??= emptyEligibility();
    const kind = owner === 'duty-eligibility' ? 'duty' : 'vat';
    evidence = kind === 'duty' ? eligibility.duty_evidence ??= emptyEvidence() : eligibility.vat_evidence ??= emptyEvidence();
    values = eligibilityValues(kind, state.project.route, state.project.goods.tax_key, rules);
  }
  else if (owner === 'fx') {
    const row = state.fxRows.find((candidate) => candidate.row_id === id);
    if (row === undefined) return;
    evidence = row.evidence ??= emptyEvidence();
    values = fxEvidenceValues(row);
  } else if (owner === 'hs') {
    const entry = state.project.tax_profile.import.hsTable?.entries[Number(id)];
    if (entry === undefined) return;
    evidence = entry.evidence ??= emptyEvidence();
    values = hsEvidenceValues(entry, state.project.tax_profile.import.hsTable?.basis);
  } else if (owner === 'cost') {
    const item = state.project.items.find((candidate) => candidate.cost_id === id);
    if (item === undefined) return;
    evidence = item.fx_evidence ??= emptyEvidence();
    values = { from: item.currency, to: state.project.base_currency, rate: item.fx_rate, type: item.fx_type, date: item.fx_date };
  } else return;
  if (field !== 'status') invalidateEvidence(evidence);
  switch (field) {
    case 'reference': evidence.reference = value.trim(); break;
    case 'valid_from': evidence.valid_from = value.trim(); break;
    case 'valid_to': evidence.valid_to = value.trim(); break;
    case 'checked_on': evidence.checked_on = value.trim(); break;
    case 'status':
      evidence.status = value === 'EXAMPLE' || value === 'USER_CONFIRMED' ? value : 'UNVERIFIED';
      if (evidence.status === 'USER_CONFIRMED') {const key=evidenceKey(values,evidence);if((owner==='transport-link'||owner==='transport-overlap')&&key.length>1048576){evidence.status='UNVERIFIED';state.status='关联依据快照过大，不能确认；输入保留，请精简范围后重新核对';state.statusLevel='warn';return;}evidence.values_key=key;}
      break;
  }
}

// ---------- 动作 ----------

function onLogisticsField(kind: string, field: string, target: HTMLInputElement | HTMLSelectElement): void {
  const record = (state.project.term_scenarios ??= {})[state.project.incoterm] ??= {};
  if (kind === 'transport') {
    const plan = record.transport ??= emptyTransportPlan();
    invalidateEvidence(plan.evidence); invalidateEvidence(record.insurance?.evidence);
    if (target.dataset.segmentIndex !== undefined) {
      const segment = plan.segments[Number(target.dataset.segmentIndex)];
      if (segment && ['mode', 'from', 'to', 'carrier', 'contract_reference'].includes(field)) (segment as unknown as Record<string, unknown>)[field] = target.value.trim();
    } else if (['delivery_segment_id', 'delivery_location', 'delivery_at', 'delivery_event', 'handover_basis', 'agreement_note', 'paid_to'].includes(field)) (plan as unknown as Record<string, unknown>)[field] = target.value.trim();
  } else if (kind === 'insurance') {
    const policy = record.insurance ??= emptyInsurancePlan((record.quote ?? state.project.quote).currency);
    invalidateEvidence(policy.evidence);
    if (field === 'sum_insured.amount' || field === 'sum_insured.currency') policy.sum_insured[field === 'sum_insured.amount' ? 'amount' : 'currency'] = target.value.trim();
    else if (['scope_confirmed', 'direct_claim_confirmed'].includes(field) && target instanceof HTMLInputElement) (policy as unknown as Record<string, unknown>)[field] = target.checked;
    else if (['cover', 'clause_version', 'insured_from', 'insured_to', 'insurer', 'policy_reference', 'deductible', 'exclusions', 'agreed_cover_note'].includes(field)) (policy as unknown as Record<string, unknown>)[field] = target.value.trim();
  }
}

function addTransportSegment(): void {
  const record = (state.project.term_scenarios ??= {})[state.project.incoterm] ??= {};
  const plan = record.transport ??= emptyTransportPlan();
  let number = 1; while (plan.segments.some(segment => segment.segment_id === `leg-${number}`)) number++;
  plan.segments.push({ segment_id: `leg-${number}`, mode: 'ROAD', from: plan.segments[plan.segments.length - 1]?.to ?? '', to: '', carrier: '', contract_reference: '' });
  invalidateEvidence(plan.evidence); invalidateEvidence(record.insurance?.evidence);
}

function onContractField(costId: string, field: string, value: string): void {
  if (!state.project.items.some(item => item.cost_id === costId) && value !== 'DEFAULT') return;
  const record = (state.project.term_scenarios ??= {})[state.project.incoterm] ??= {};
  const overrides = record.responsibility_overrides ??= {};
  if (field === 'responsibility' && value === 'DEFAULT') { delete overrides[costId]; return; }
  if (field === 'responsibility' && (value === 'SELLER' || value === 'BUYER')) {
    overrides[costId] = { ...overrides[costId], responsibility: value };
  } else if (field === 'reason' && overrides[costId]) overrides[costId]!.reason = value.trim();
  invalidateEvidence(overrides[costId]?.evidence);
}

function addPresetItem(presetKey: string): void {
  const preset = COST_PRESETS.find((candidate) => candidate.key === presetKey);
  if (preset === undefined) return;
  const costId = nextCostId(state.project, preset.key);
  const isGoods = preset.cost_category === 'GOODS_AND_PACKING';
  const currency = isGoods ? state.project.quote.currency : state.project.base_currency;
  state.project.items.push(
    presetToCostItem(preset, {
      cost_id: costId,
      currency,
      base_currency: state.project.base_currency,
      fx_type: currency === state.project.base_currency ? 'MARKET' : 'CONTRACT',
      ...(preset.pricing_method === 'FIXED' || preset.pricing_method === 'ACTUAL' ? { amount: '' } : {}),
      ...(preset.pricing_method === 'QTY_X_UNIT' ? { quantity: '', rate: '' } : {}),
      ...(preset.pricing_method === 'PER_DAY' ? { days: '', rate: '' } : {}),
      ...(preset.pricing_method === 'PERCENT' ? { rate: '' } : {}),
    }),
  );
  state.status = `已添加：${preset.name}`;
}

function addCustomItem(): void {
  const costId = nextCostId(state.project, 'custom');
  state.project.items.push(
    customCostItem({
      cost_id: costId,
      cost_name: '新自定义费用',
      cost_category: 'CUSTOM',
      trade_node: 'SELLER_PREMISES',
      currency: state.project.base_currency,
      base_currency: state.project.base_currency,
      pricing_method: 'ACTUAL',
      amount: '',
    }),
  );
  state.status = '已添加自定义费用：请填写名称、节点与类别';
}

/** 阶梯档位：没有任何档位时给一个可直接编辑的初始结构 */
function ensureTiers(item: CostItem): NonNullable<CostItem['tiers']> {
  if (item.tiers === undefined || item.tiers.length === 0) {
    item.tiers = [
      { up_to: '100', rate: '0' },
      { up_to: null, rate: '0' },
    ];
  }
  return item.tiers;
}

function addTier(item: CostItem): void {
  const tiers = ensureTiers(item);
  const last = tiers[tiers.length - 1];
  // 只能有一个无上界的档位：追加前先把原来的"以上"档补一个上界
  if (last !== undefined && last.up_to === null) {
    const previous = tiers[tiers.length - 2]?.up_to ?? null;
    last.up_to = previous === null ? '200' : String(Number(previous) * 2);
  }
  tiers.push({ up_to: null, rate: last?.rate ?? '0' });
}

function removeTier(item: CostItem, index: number): void {
  if (item.tiers === undefined) return;
  item.tiers.splice(index, 1);
  // 删掉无上界的那一档后，把最后一档改为无上界，避免计费量落在所有档位之外
  if (item.tiers.length > 0 && !item.tiers.some((tier) => tier.up_to === null)) {
    const last = item.tiers[item.tiers.length - 1];
    if (last !== undefined) last.up_to = null;
  }
}

function removeItem(costId: string): void {
  for (const record of Object.values(state.project.term_scenarios ?? {})) {
    if (record.responsibility_overrides) delete record.responsibility_overrides[costId];
  }
  state.project.items = state.project.items.filter((item) => item.cost_id !== costId);
  state.project.items.forEach((item) => {
    if (item.contained_in_cost_id === costId) item.contained_in_cost_id = undefined;
  });
}

function addFxRow(): void {
  state.fxRows.push({
    row_id: `fx-row-${Date.now()}`,
    type: 'MARKET',
    date: new Date().toISOString().slice(0, 10),
    from: state.project.quote.currency,
    to: state.project.base_currency,
    rate: '',
  });
}

function addHsEntry(): void {
  ensureHsTable(state.project).entries.push({
    code: '',
    description: '新编码',
    duty_type: 'AD_VALOREM',
    duty_rates: {},
  });
}

async function saveProject(): Promise<void> {
  if(workflow.projectSaveBusy)return;workflow.projectSaveBusy=true;
  try {
  const fxIssues = workflow.pairFxLease?.row_key === JSON.stringify(state.fxRows) ? [] : fxRowsIssues(state.fxRows);
  if (fxIssues.length > 0) {
    state.status = `保存已暂停，当前改动尚未写入项目文件：${fxIssues[0]!}`;
    state.statusLevel = 'error';
    expandedEvidenceSections.add('advanced-settings');
    collapsedSections.delete('advanced-settings');
    collapsedSections.delete('fx');
    render();
    return;
  }
  let text: string, suggested: string;
  const saveEpoch=workflow.projectReadEpoch;
  let saveKey:string;
  try {
    saveKey=JSON.stringify({project:currentProject(),fxRows:state.fxRows});
    const project = currentProject();
    text = serializeProject(project); suggested = safeFileName(project.name);
  } catch (error) {
    const failure = inputFailure(error);
    state.status = `保存失败，当前改动尚未写入项目文件：${failure.message}；${failure.hint}`;
    state.statusLevel = 'error'; render(); return;
  }
  const hasPicker = (window as SaveFilePickerWindow).showSaveFilePicker !== undefined;
  let outcome: { status: 'SAVED' | 'DOWNLOAD_STARTED'; fileName: string };
  try {
    outcome = await saveTextOrDownload({ suggestedName: suggested, text, mime: 'application/json', description: '项目文件', extension: '.json' });
  } catch (error) {
    if (hasPicker) {
      if (error instanceof Error && error.name === 'AbortError') {
        state.status = '已取消保存，当前改动尚未写入项目文件';
        state.statusLevel = 'warn';
      } else {
        state.status = '保存失败，当前改动尚未写入项目文件；请检查保存权限或存储空间后重试';
        state.statusLevel = 'error';
      }
    } else {
      state.status = `下载项目文件失败：${String(error)}`;
      state.statusLevel = 'error';
    }
    render();
    return;
  }
  const changed = saveEpoch!==workflow.projectReadEpoch||saveKey!==JSON.stringify({project:currentProject(),fxRows:state.fxRows});
  if (outcome.status === 'SAVED') {
    if (changed) {
      state.status='已保存点击时的项目快照；当前资料已变更，本次保存未改变当前文件与保存状态。';state.statusLevel='warn';render();return;
    }
    state.fileEvidence=savedFileEvidence(text,outcome.fileName);
    state.fileName = outcome.fileName;
    state.savedAt = new Date().toLocaleTimeString();
    state.dirty = false;
    uiPrompt.pendingReplace = null;
    state.status = `已保存到 ${outcome.fileName}`;
    state.statusLevel = 'info';
    render();
    return;
  }
  if (changed) {
    state.status='已发起点击时项目快照下载；当前资料的文件与保存状态保持。';state.statusLevel='warn';render();return;
  }
  state.status = '已发起项目文件下载，请确认落盘；原文件与待保存状态保留';
  state.statusLevel = 'warn';
  render();
  } finally {workflow.projectSaveBusy=false;}
}

async function exportFeeWorkflowExercises():Promise<void> {
 if(workflow.projectResourceBusy)return;
 workflow.projectResourceBusy=true;state.status='正在生成独立合成练习包；当前交易保持。';state.statusLevel='warn';render();
 try{
  const resource=await buildFeeWorkflowExercisePack(),status=await writeFeeTaxFile(resource.name,resource.bytes,'application/zip');
  state.status=status==='SAVED'?'合成练习包已另存；请解压并先读README，项目文件仍须分别保存。':'已发起合成练习包下载，请确认落盘；当前项目和来源确认保持。';state.statusLevel='warn';
 }catch(error){state.status=error instanceof Error&&error.name==='AbortError'?'合成练习包另存已取消；当前交易保持。':'练习包生成或另存未完成；当前交易保持，请重试。';state.statusLevel='warn';}
 finally{workflow.projectResourceBusy=false;render();}
}

async function exportProjectResource(templateId?:string,schemaKind?:string,exampleKind?:string,exampleFamily:'funding'|'rounding'|'period'='funding'):Promise<void> {
  if(workflow.projectResourceBusy)return;
  const label=exampleKind===undefined?'模板或结构文件':'合成案例文件';
  try {
    let text:string,name:string,mime='application/json';
    if(exampleKind!==undefined&&templateId===undefined&&schemaKind===undefined){
      const resource=exampleFamily==='period'?periodExampleResource(exampleKind):exampleFamily==='rounding'?roundingExampleResource(exampleKind):fundingExampleResource(exampleKind);text=resource.text;name=resource.name;mime=resource.mime;
    }else if(templateId!==undefined&&schemaKind===undefined&&exampleKind===undefined){
      if(!PROJECT_TEMPLATES.some(t=>t.id===templateId))throw Error('请选择目录中的模板');
      text=projectTemplateText(templateId);name=templateId+'.json';
    }else if(templateId===undefined&&exampleKind===undefined&&(schemaKind==='current'||schemaKind==='legacy'||schemaKind==='transport')){
      text=JSON.stringify(schemaKind==='transport'?transportProjectSchema():projectJsonSchema(schemaKind==='legacy'),null,2)+'\n';
      name=schemaKind==='transport'?'project-0.9.schema.json':schemaKind==='legacy'?'project-import-0.1-0.8.schema.json':'project-0.8.schema.json';
    }else throw Error('请选择有效的模板或结构文件');
    workflow.projectResourceBusy=true;render();
    const outcome=await saveTextOrDownload({suggestedName:name,text,mime,description:label,extension:mime==='text/html'?'.html':'.json'});
    state.status=outcome.status==='SAVED'?`已导出${label} ${outcome.fileName}；当前项目未替换，项目文件仍需单独保存`:`已发起${label}下载；当前项目未替换，请确认文件已保存`;
    state.statusLevel='warn';
  }catch(error){if(error instanceof Error&&error.name==='AbortError'){state.status=`已取消${label}导出，当前项目未改变`;state.statusLevel='warn';}else{state.status=`${label}导出失败：${exampleKind!==undefined?'文件未写入，请核对案例类型及保存权限':error instanceof Error?error.message:'文件未写入'}`;state.statusLevel='error';}}
  finally{workflow.projectResourceBusy=false;render();}
}

async function exportReport(): Promise<void> {
  try {
    const project = currentProject();
    const html = createProjectReport(
      project,
      undefined,
      workflow.sensitivityControls.enabled ? workflow.sensitivityControls : undefined,
      workflow.settlementPlan ?? undefined,
      containerBill.draft ?? undefined,
      containerPair.pair ?? undefined,
      {
        negotiation: midTermPanels.negotiation,
        multiSku: midTermPanels.multiSku,
        multiSkuTouched: midTermPanels.multiSkuTouched,
        variance: midTermPanels.variance,
        exportPricing: midTermPanels.exportPricing,
        exportPricingTouched: midTermPanels.exportPricingTouched,
      },
    );
    const name = safeFileName(`${project.name || 'trade-cost'}-内部测算报告`, 'html');
    const outcome = await saveTextOrDownload({ suggestedName: name, text: html, mime: 'text/html', description: '内部测算报告', extension: '.html' });
    state.status = outcome.status === 'SAVED'
      ? `已导出报告 ${outcome.fileName}；项目文件仍需单独保存${state.dirty ? '；有未保存改动' : ''}`
      : `已发起报告下载，请确认文件已保存；项目文件仍需单独保存${state.dirty ? '；有未保存改动' : ''}`;
    state.statusLevel = 'warn';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      state.status = '已取消报告导出，项目保存状态未改变'; state.statusLevel = 'warn';
    } else {
      state.status = `报告导出失败：${isEngineError(error) ? error.message : String(error)}`; state.statusLevel = 'error';
    }
  }
  // 报告导出不是项目保存，不更改dirty、fileName、savedAt或草稿。
  render();
}

async function exportWorkbook(customer: boolean): Promise<void> {
  const label = customer ? '客户报价 Excel 草稿' : '内部成本 Excel';
  try {
    if (customer && !workflow.customerReviewed) throw new Error('请先检查客户预览中的公开内容');
    const project = currentProject();
    const quote = customer ? projectCustomerQuote(project, workflow.customerFields) : null;
    const view=workflow.customerView;
    const bytes = quote ? createCustomerWorkbook(quote,undefined,view) : createInternalWorkbook(project, undefined, workflow.sensitivityControls.enabled ? workflow.sensitivityControls : undefined, workflow.settlementPlan ?? undefined,containerBill.draft??undefined,containerPair.pair??undefined);
    const name = quote ? customerQuoteFileName(quote,view).replace(/\.html$/, '.xlsx') : safeFileName(`${project.name || 'trade-cost'}-内部成本`, 'xlsx');
    const blob = new Blob([bytes], { type: XLSX_MIME });
    const outcome = await saveBlobOrDownload({ suggestedName: name, blob, mime: XLSX_MIME, description: label, extension: '.xlsx' });
    state.status = outcome.status === 'SAVED'
      ? `已导出${label} ${outcome.fileName}；项目文件仍需单独保存${state.dirty ? '；有未保存改动' : ''}`
      : `已发起${label}下载，请确认文件已保存；项目保存状态未改变`;
    state.statusLevel = 'warn';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      state.status = `已取消${label}导出，项目保存状态未改变`; state.statusLevel = 'warn';
    } else {
      state.status = `${label}导出失败：${isEngineError(error) ? error.message : String(error)}`; state.statusLevel = 'error';
    }
  }
  render();
}

async function exportCustomerPdf(): Promise<void> {
  if (workflow.customerPdfBusy) return;
  try {
    if (!workflow.customerReviewed) throw new Error('请先检查客户预览中的公开内容');
    const quote = projectCustomerQuote(currentProject(), workflow.customerFields);
    const generatedAt = new Date().toISOString();
    const view=workflow.customerView;
    const name = customerQuoteFileName(quote,view).replace(/\.html$/, '.pdf').replace(/[\u0000-\u001F]/g, '-');
    workflow.customerPdfBusy = true; render();
    // Open the picker while the click still has user activation; generation starts only after selection.
    const picker = (window as SaveFilePickerWindow).showSaveFilePicker;
    const handle = picker === undefined ? null : await picker.call(window, { suggestedName: name, types: [{ description: '客户报价 PDF 草稿', accept: { 'application/pdf': ['.pdf'] } }] });
    const { createCustomerPdf } = await import('./customer-pdf.js');
    const bytes = await createCustomerPdf(quote, generatedAt,view);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    if (handle) {
      const writable = await handle.createWritable(); await writable.write(blob); await writable.close();
      state.status = `已导出客户报价 PDF 草稿 ${handle.name}；项目文件仍需单独保存${state.dirty ? '；有未保存改动' : ''}`;
    } else {
      downloadBlob(name, blob);
      state.status = '已发起客户报价 PDF 草稿下载，请确认文件已保存；项目保存状态未改变';
    }
    state.statusLevel = 'warn';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') { state.status = '已取消客户报价 PDF 导出，项目保存状态未改变'; state.statusLevel = 'warn'; }
    else { state.status = `客户报价 PDF 导出失败：${error instanceof Error ? error.message : '文件未写入'}`; state.statusLevel = 'error'; }
  } finally { workflow.customerPdfBusy = false; render(); }
}

async function exportCustomerQuote(bilingual=false): Promise<void> {
  if(bilingual&&workflow.customerSummaryBusy)return;
  const label=bilingual?'中英文条款摘要':'客户报价';
  try {
    if (!workflow.customerReviewed) throw new Error('请先检查客户预览中的公开内容');
    const quote = projectCustomerQuote(currentProject(), workflow.customerFields);
    const view=workflow.customerView;
    const html = bilingual?createBilingualSummaryDocument(quote):createCustomerQuoteDocument(quote,undefined,view);
    const name = bilingual?customerQuoteFileName(quote).replace('-客户报价草稿.html','-中英文条款摘要草稿.html').replace(/[\u0000-\u001F]/g,'-'):customerQuoteFileName(quote,view);
    if(bilingual){workflow.customerSummaryBusy=true;render();}
    const outcome = await saveTextOrDownload({ suggestedName: name, text: html, mime: 'text/html', description: bilingual ? '中英文条款摘要草稿' : '客户报价说明草稿', extension: '.html' });
    state.status = outcome.status === 'SAVED'
      ? `已导出${label}草稿 ${outcome.fileName}；项目文件仍需单独保存${state.dirty ? '；有未保存改动' : ''}`
      : `已发起${label}草稿下载，请确认文件已保存；项目保存状态未改变`;
    state.statusLevel = 'warn';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') { state.status = `已取消${label}导出，项目保存状态未改变`; state.statusLevel = 'warn'; }
    else { state.status = `${label}导出失败：${error instanceof Error ? error.message : '文件未写入'}`; state.statusLevel = 'error'; }
  }finally{if(bilingual)workflow.customerSummaryBusy=false;}
  render();
}

function showFileError(error: unknown): void {
  const failure = inputFailure(error);
  state.status = isEngineError(error) ? `${failure.message}；${failure.hint}` : `打开失败：${error instanceof Error ? error.message : '文件无法读取，请核对文件内容与读取权限'}`;
  state.statusLevel = 'error';
  render();
}

function openProjectFromText(text: string, fileName: string, fromRecent=false): boolean {
  try {
    const project = parseProject(text);
    // 所有可能失败的准备步骤完成后，才替换当前编辑内容。
    const fxRows = booksToRows(project.fx_books);
    const templateNote=importedTemplateNote(project);
    workflow.pairFxLease=null;containerPair.cancelReads();
    state.project = project;
    workflow.workspaceNote = fromRecent?'已打开本机项目快照；独立付款、账单、配对与客户资料未由快照恢复，请另存项目 JSON。':templateNote??'已打开本地项目；按文件中保存的费用、报价与适用条件核对。';
    containerBill.projectChanged();
    workflow.settlementPlan = null;
    workflow.settlementEpoch++;
    workflow.sensitivityControls = newSensitivityControls();
    workflow.customerFields = emptyCustomerQuoteFields();
    workflow.customerView='full';
    workflow.customerReviewed = false;
    state.fxRows = fxRows;
    state.fileEvidence=fromRecent?unknownFileEvidence():openedFileEvidence(text,fileName);
    state.fileName = fromRecent?null:fileName;
    state.savedAt = null;
    state.dirty = fromRecent;
    uiPrompt.pendingReplace = null;
    uiPrompt.pendingCaseId = null;
    midTermPanels.negotiation = newNegotiationState();
    midTermPanels.variance = newVarianceState();
    resetHistoryBaseline();
  } catch (error) {
    showFileError(error);
    return false;
  }
  recompute();
  render();
  return true;
}

function newProject(mode: 'sample' | 'china-sample' | 'china-blank' = 'sample'): void {
  uiPrompt.pendingReplace = null;
  uiPrompt.pendingCaseId = null;
  midTermPanels.negotiation = newNegotiationState();
  midTermPanels.variance = newVarianceState();
  workflow.pairFxLease=null;containerPair.cancelReads();
  workflow.projectReadEpoch++;
  workflow.settlementPlan = null;
  workflow.settlementEpoch++;
  workflow.sensitivityControls = newSensitivityControls();
  workflow.customerFields = emptyCustomerQuoteFields();
  workflow.customerView='full';
  workflow.customerReviewed = false;
  state.project = mode === 'china-blank' ? newChinaImportProjectFile() : mode === 'china-sample' ? chinaImportSampleProjectFile() : sampleProjectFile();
  workflow.workspaceNote = mode==='china-blank'?'空白中国进口交易：金额、费用、日期、税率与资格均需填写；CIF/海运/人民币仅为可修改起点，无费用不代表零成本。':mode==='china-sample'?'中国进口合成示例：净价100,000、运费8,000、保险300 USD；税率、汇率及申报日期均虚构，真实使用须逐项替换。':'CIF 合成示例：净价100,000、运费8,000、保险300 USD；通用成本口径及虚构税务假设，不是完整中国出口税务流程。';
  state.fxRows = booksToRows(state.project.fx_books);
  containerBill.projectChanged();
  state.fileEvidence=unknownFileEvidence();
  state.fileName = null;
  state.savedAt = null;
  state.dirty = true;
  state.status = mode === 'china-blank' ? '已新建空白中国进口交易，请按录入提示填写' : '已载入示例数据';
  state.statusLevel = 'info';
  resetHistoryBaseline();
  recompute();
  render();
}

function loadCaseStudy(caseId: string): void {
  const study = findTradeCaseStudy(caseId);
  if (!study) return;
  uiPrompt.pendingReplace = null;
  uiPrompt.pendingCaseId = null;
  midTermPanels.negotiation = newNegotiationState();
  midTermPanels.variance = newVarianceState();
  workflow.pairFxLease = null;
  containerPair.cancelReads();
  workflow.projectReadEpoch++;
  workflow.settlementPlan = null;
  workflow.settlementEpoch++;
  workflow.sensitivityControls = newSensitivityControls();
  workflow.customerFields = emptyCustomerQuoteFields();
  workflow.customerView = 'full';
  workflow.customerReviewed = false;
  state.project = study.build();
  workflow.workspaceNote = `${study.title}（${study.badge}）：${study.recommended_checks}`;
  state.fxRows = booksToRows(state.project.fx_books);
  containerBill.projectChanged();
  state.fileEvidence = unknownFileEvidence();
  state.fileName = null;
  state.savedAt = null;
  state.dirty = true;
  state.status = `已载入业务案例：${study.title}`;
  state.statusLevel = 'info';
  expandedEvidenceSections.add('full-results');
  collapsedSections.delete('full-results');
  resetHistoryBaseline();
  recompute();
  render();
}

function applyHistoryStep(direction: 'undo' | 'redo'): void {
  const step =
    direction === 'undo'
      ? midTermPanels.history.undo(state.project, state.fxRows)
      : midTermPanels.history.redo(state.project, state.fxRows);
  if (!step) return;
  containerPair.cancelReads();
  state.project = structuredClone(step.project);
  state.fxRows = structuredClone(step.fxRows);
  midTermPanels.baselineSnapshot = {
    project: structuredClone(state.project),
    fxRows: structuredClone(state.fxRows),
  };
  containerBill.projectChanged();
  workflow.projectReadEpoch++;
  workflow.customerReviewed = false;
  state.dirty = true;
  state.status = direction === 'undo' ? `已撤销上一步修改（剩余可撤销 ${midTermPanels.history.undoCount()} 步）` : `已重做修改（剩余可重做 ${midTermPanels.history.redoCount()} 步）`;
  state.statusLevel = 'info';
  recompute();
  render();
}

// ---------- 渲染 ----------

function saveStateText(): { text: string; className: string } {
  if (state.statusLevel === 'error') return { text: state.status, className: 'save-state error' };
  if (state.statusLevel === 'warn') return { text: state.status, className: 'save-state dirty' };
  const target = state.fileName ?? '尚未保存为文件';
  const when = state.savedAt !== null ? ` · 上次保存 ${state.savedAt}` : '';
  const dirtyMark = state.dirty ? ' · 有未保存改动' : '';
  if (workflow.draftStorageUnavailable) {
    return { text: `${target}${dirtyMark} · 自动草稿保存失败，请保存项目文件`, className: 'save-state dirty' };
  }
  return {
    text: `${target}${when}${dirtyMark}`,
    className: `save-state${state.dirty ? ' dirty' : ''}`,
  };
}

function render(): void {
  if (workflow.recoveryStage) return;
  runUi('RENDER',()=>{ renderApp(); clearRecoveryView(); });
}
function renderApp(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (app === null) return;
  const focused = focusKeyOf(document.activeElement ?? document.body);
  const preserveFileSelections=mobileSettings.isSameProject(state.project);
  const mobileReset=mobileSettings.beforeRender(state.project);
  const saveState = saveStateText();
  const workspace: WorkspaceResult = {project:currentProject(),result:state.result,comparison:state.comparison,error:state.error,
    issues:state.error===null?[]:workspaceIssues(currentProject(),state.fxRows),calculatedAt: workflow.calculatedAt,mode:workflow.workspaceMode};

  const markup = `
    <div class="workspace" data-workspace-mode="${workflow.workspaceMode}" data-calculation-pending="${workflow.pendingCalculation}">
    <header class="app-bar">
      <div class="brand"><svg class="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="#c8a55a" stroke-width="1.6"/><path d="M6.5 9.5H17.5M6.5 14.5H13.5M12 9.5V17.5" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/><rect x="15.4" y="14.4" width="2.8" height="2.8" rx="0.6" fill="#c8a55a"/></svg><div>国际贸易成本核价系统<span class="sub">COCUDTT · LOCAL DESK</span></div></div>
      ${renderModeSwitch(workflow.workspaceMode)}
      <div class="file-actions workspace-file-actions">
        <button type="button" class="undo-redo-btn" data-action="undo-edit" title="撤销上一步修改 (Ctrl+Z)"${midTermPanels.history.canUndo() ? '' : ' disabled'}>撤销</button>
        <button type="button" class="undo-redo-btn" data-action="redo-edit" title="重做修改 (Ctrl+Y)"${midTermPanels.history.canRedo() ? '' : ' disabled'}>重做</button>
        <button class="primary" data-action="save" title="保存项目 JSON (Ctrl+S)">保存项目</button>
        <details class="workspace-export" data-evidence-section="file-menu"><summary data-action="toggle-file-menu">项目与导出</summary><div>
        <button data-action="open" title="打开项目 JSON (Ctrl+O)">打开项目 JSON</button>
        <button data-action="export-report"${state.result === null || state.comparison === null ? ' disabled' : ''}>导出内部测算报告</button>
        <button data-action="export-internal-xlsx"${state.comparison === null ? ' disabled' : ''}>导出内部成本 Excel</button>
        <button data-action="preview-customer-quote">客户报价预览</button>
        </div></details>
        <input type="file" id="file-input" accept=".json,application/json" style="display:none" />
      </div>
      ${renderKpis({ result: state.result, comparison: state.comparison, error: state.error })}
      ${renderCalculationStatus(workspace)}
    </header>
    <main class="layout">
      <div class="workspace-file-state"><span class="${saveState.className}" role="status" aria-live="polite">${escapeHtml(saveState.text)}</span><span class="workspace-shortcuts">本地运行 · Ctrl+S 保存 · Ctrl+O 打开 · Ctrl+Z 撤销</span></div>
      ${renderQuickStart(state.project,workflow.workspaceNote,{dirty:state.dirty,pendingReplace:uiPrompt.pendingReplace})}
      ${renderWorkspaceNav(workspace)}
      <div class="workspace-cockpit">
        <div class="cockpit-inputs">
          ${renderFormsRow(state.project,workflow.workspaceMode==='beginner')}
          <div class="mobile-settings-entry"><button type="button" data-action="show-mobile-settings">高级设置 · 费用、汇率与税务 →</button></div>
          ${renderInputReview(inputReviews(currentProject(),state.fxRows))}
          ${quickCosts.render(state.project,state.result)}
        </div>
        <div class="cockpit-summary">
          ${renderWorkspaceSummary(workspace)}
        </div>
      </div>
      ${renderCalculationLearning(state.result,state.error)}
      <details class="panel workspace-results" data-evidence-section="full-results"${workflow.workspaceMode==='professional'&&!collapsedSections.has('full-results')?' open':''}><summary><span class="panel-title">完整计算过程与方案对比</span><span class="hint">公式、费用归属、财务比率、合规核查与来源</span></summary><div class="panel-body">
      ${renderOutputColumn({ result: state.result, comparison: state.comparison, error: state.error, inputLocations: workflow.inputLocations, interactive: true, currentIncoterm: state.project.incoterm, quantity: state.project.goods.quantity, unit: state.project.goods.unit, ...(state.result ? { compliance: reviewIncotermCompliance({ trade: toTrade(workspace.project), scenario: toScenario(workspace.project), result: state.result, taxProfile: workspace.project.tax_profile }) } : {}) })}
      ${renderSensitivityPanel(currentProject(), state.result, workflow.sensitivityControls, workflow.sensitivityAnalysis, workflow.sensitivityError)}
      ${renderExportPricingPanel(midTermPanels.exportPricing)}
      ${renderNegotiationPanel(currentProject(), state.result, state.comparison, midTermPanels.negotiation)}
      ${renderMultiSkuPanel(midTermPanels.multiSku)}
      ${renderVariancePanel(currentProject(), state.result, midTermPanels.variance)}
      ${renderInsurancePanel(currentProject(), midTermPanels.insurance)}
      </div></details>
      <details class="panel workspace-advanced" data-evidence-section="advanced-settings"${workflow.workspaceMode==='professional'&&!collapsedSections.has('advanced-settings')?' open':''}><summary><span class="panel-title">高级设置</span><span class="hint">运保费、汇率、税务与合同依据</span></summary><div class="panel-body">
      <p class="hint block">适用场景：录入实际费用、进口计税、商业和海关汇率，或核对合同费用约定。收起只改变显示，原字段仍参与计算；没有录入的费用不会自动视为已核实的零费用。</p>
      ${workflow.workspaceMode==='beginner'?renderAdvancedTradeFields(state.project):''}
      ${renderItemsPanel(state.project, enrichmentMap())}
      ${renderFxPanel(state.fxRows)}
      ${renderImportTaxPanel(state.project)}
      ${renderExportRebatePanel(state.project)}
      ${renderHsPanel(state.project)}
      ${renderTransportLinkControls(state.project)}
      ${feeTaxWorkspace.render()}
      ${feePrecisionWorkspace.render()}
      ${feeEnvelopeWorkspace.render()}
      </div></details>
      <details class="panel workspace-handoff" data-evidence-section="business-handoff"${workflow.workspaceMode==='professional'&&!collapsedSections.has('business-handoff')?' open':''}><summary><span class="panel-title">业务资料与交接</span><span class="hint">内部付款计划、集装箱账单、配对与客户报价</span></summary><div class="panel-body">
      <div class="workspace-section-label"><h2>业务资料与交接</h2><p>按实际需要展开。独立账单、付款计划与核对记录不自动写入交易成本。</p><button type="button" data-action="fee-workflow-go" data-fee-workflow-target="guide">费用工作流 · 查看步骤与待办 →</button></div>
      ${renderSettlementPanel(currentProject(), workflow.settlementPlan, state.result, workflow.settlementBusy)}
      ${renderContainerBillPanel(containerBill.draft,currentProject(),containerBill.busy,containerBill.message)}
      ${renderContainerCostPairPanel(containerPair)}
      ${renderCustomerQuotePanel(currentProject(), workflow.customerFields, workflow.customerReviewed, workflow.customerPreview, workflow.customerError, workflow.customerPdfBusy,workflow.customerSummaryBusy,workflow.customerView)}
      </div></details>
      ${renderCaseLibraryPanel(state.dirty, uiPrompt.pendingCaseId)}
      ${renderRecentProjects(recentProjects,expandedEvidenceSections.has('recent-projects'))}
      <details class="panel" data-evidence-section="workspace-help"${workflow.workspaceMode==='professional'&&!collapsedSections.has('workspace-help')?' open':''}><summary><span class="panel-title">帮助、示例与文件模板</span><span class="hint">适用范围、操作引导、假设说明及恢复检查</span></summary><div class="panel-body">
      ${onboarding.entry()}
      <aside class="responsibility-notice" aria-label="责任声明">本工具仅供学习与内部测算参考，不构成法律或专业贸易建议。实际合同请以 Incoterms® 官方文本及当地法规为准。</aside>
      <details class="panel" data-evidence-section="project-introduction">
        <summary><span class="panel-title">项目说明 · 适用范围与使用方法</span></summary>
        <div class="panel-body">
          <p>面向外贸业务人员的本地成本测算工具，当前重点是中国一般贸易进口、单商品一票。录入货物净价与费用，记录税率、汇率及业务条件，再比较贸易术语下的买方支付和费用承担。</p>
          <p>项目以标准 JSON 保存，带版本号；计算、项目文件与内部 HTML 报告均在本机处理。请先打开“中国进口示例”理解口径，再用“新建中国进口”录入自己的数据。</p>
          <p>结果中的费用依据可展开查看归属规则、候选条件与汇总去重；计算过程保留真实操作数、税款舍入和免征前后值。四张费用与税基图使用本次测算，内部报告同步保留解释。</p>
          <p>来源未核对、条件未确认和未知卖方成本会明确提示。客户HTML、Excel、PDF与中英文摘要、内部报告及项目模板均在本机生成。内部付款计划独立保存、按原币逐笔对账，银行费用不重复写回成本；资金占用按明确本金、日期、利率和年基数独立测算。单品目主项目文件之外另提供中国出口退税配置面板、中国出口正向报价与装柜核价（含出口换汇成本与中英文公开发盘文案）、多商品一票（Multi-SKU）分摊测算、谈判底牌与双因素热力矩阵、实付对账复盘、CIF/CIP 110% 循环保费核对及 5 套外贸实战案例库；其他国家专用税制和复杂资金安排仍属后续范围；专业与真实单据验收暂缓。</p>
          <p>工程采用严格 TypeScript、decimal.js、Vite 与 Vitest，分开维护领域类型、规则与计算、文件校验和界面。<a href="project-introduction.html">完整项目介绍</a>介绍设计取舍及验证证据；该独立页面与工具放在同一目录时可打开，本说明无需额外文件。</p>
          <details><summary>PDF 字体许可与来源</summary><pre class="font-license">${escapeHtml(fontProvenance)}\n${escapeHtml(fontLicense)}</pre></details>
        </div>
      </details>
      ${renderProjectTemplatePanel(workflow.projectResourceBusy)}
      ${renderFundingExamplePanel(workflow.projectResourceBusy)}
      ${renderRoundingExamplePanel(workflow.projectResourceBusy)}
      ${renderPeriodExamplePanel(workflow.projectResourceBusy)}
      ${renderRecoveryReviewPanel(workflow.recoveryReview,workflow.recoveryReviewBusy,workflow.recoveryReviewError)}
      </div></details>
      <footer class="app-footer">
        <span>费用 ${state.project.items.length} 项 · 11 术语对比 · 核算币种 ${escapeHtml(state.project.base_currency)}</span>
        <span>数据保存在本机，不上传任何服务器</span>
        <span>仅供学习与内部测算，不构成法律或专业贸易建议</span>
        <a href="project-introduction.html">项目说明与开发记录</a>
      </footer>
    </main>
    ${fieldHelp.render()}
    ${onboarding.render()}
    ${mobileSettings.render(saveState.text,state.status)}
    </div>
  `;
  replaceWorkspaceMarkup(app,markup,preserveFileSelections);

  document.querySelectorAll<HTMLDetailsElement>('details.panel').forEach((element) => {
    const key = element.dataset.section;
    if (key !== undefined && collapsedSections.has(key)) element.open = false;
  });
  document.querySelectorAll<HTMLDetailsElement>('details[data-evidence-section]').forEach((element) => {
    if (element.dataset.evidenceSection !== undefined && expandedEvidenceSections.has(element.dataset.evidenceSection)) element.open = true;
  });
  mobileSettings.afterRender();
  feeTaxWorkspace.afterRender();
  feePrecisionWorkspace.afterRender();
  feeEnvelopeWorkspace.afterRender();
  if(!mobileReset)restoreFocus(focused);
  fieldHelp.afterRender();
  onboarding.afterRender();
}

function commit(): void {
  if (midTermPanels.baselineSnapshot !== null) {
    midTermPanels.history.record(midTermPanels.baselineSnapshot.project, midTermPanels.baselineSnapshot.fxRows, '编辑变更');
  }
  containerPair.cancelReads();
  invalidateTransportCostLinks(state.project);
  containerBill.projectChanged();
  workflow.projectReadEpoch++;
  workflow.customerReviewed = false;
  state.dirty = true;
  midTermPanels.baselineSnapshot = {
    project: structuredClone(state.project),
    fxRows: structuredClone(state.fxRows),
  };
  recompute();
  render();
}

/**
 * 补全"已含于"下拉的候选列表。
 *
 * 费用项可能有几百笔，若在渲染时为每一笔都列出其余全部费用项，
 * 就变成 O(n²) 个 option（300 笔约 9 万个），界面会卡到无法使用。
 * 因此渲染时只放当前值，用户真正要选的时候才把候选填进去。
 */
function populateContainedIn(select: HTMLSelectElement, costId: string): void {
  if (select.dataset.populated === '1') return;
  const current = select.value;
  const fragment = document.createDocumentFragment();
  const none = document.createElement('option');
  none.value = '';
  none.textContent = '未含于他项';
  fragment.append(none);
  for (const candidate of state.project.items) {
    if (candidate.cost_id === costId) continue;
    const option = document.createElement('option');
    option.value = candidate.cost_id;
    option.textContent = candidate.cost_name;
    fragment.append(option);
  }
  select.replaceChildren(fragment);
  select.value = current;
  select.dataset.populated = '1';
}

function bind(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (app === null) return;
  if (workflow.boundRoot !== app) { workflow.boundRoot = app; boundEvents.clear(); }
  const listen = (type: string, listener: (event: Event) => void, capture = false): void => {
    if (boundEvents.has(type)) return;
    app.addEventListener(type,event=>{ if (!workflow.recoveryStage) runUi('INTERACTION',()=>{workbenchState.touch();listener(event);}); },capture);
    boundEvents.add(type);
  };

  const calculationInput = (target: HTMLInputElement): boolean => target.type!=='file' &&
    (target.dataset.quickCostField==='amount'||['path','itemField','fxField','hsField','contractField','logisticsField'].some(key=>target.dataset[key]!==undefined));
  const customerText=(target:unknown):target is HTMLTextAreaElement=>typeof HTMLTextAreaElement!=='undefined'&&target instanceof HTMLTextAreaElement&&CUSTOMER_QUOTE_FIELDS.some(key=>key===target.dataset.customerField);
  const commitsInput=(action:string):boolean=>['save','open','toggle-file-menu','show-field-help','show-quick-costs','show-cost-settings','show-full-results','show-calculation-learning','learning-target','show-mobile-settings','close-mobile-settings','locate-workspace-issue','locate-input','locate-input-review','show-onboarding','customer-view','show-project-templates','apply-calculation','switch-incoterm','quick-cost-pick','jump-section','prepare-replace','cancel-replace','copy-internal-summary','insurance-sync-project','apply-insurance-premium','prepare-case-study','cancel-case-load','toggle-negotiation-matrix','variance-fill-sample','export-pricing-seed','export-pricing-select-term','export-pricing-apply','export-pricing-copy-bi','export-pricing-copy-en'].includes(action)||action.startsWith('mode-')||action.startsWith('recent-')||action.startsWith('fee-tax-')||action.startsWith('fee-precision-')||action.startsWith('fee-envelope-');
  const isTextEditingTarget=(el:EventTarget|null):boolean=>(typeof HTMLInputElement!=='undefined'&&el instanceof HTMLInputElement)||(typeof HTMLTextAreaElement!=='undefined'&&el instanceof HTMLTextAreaElement);
  const flushInput=():void=>{
    const active=document.activeElement;
    if((active instanceof HTMLInputElement||customerText(active))&&(workflow.editedControl===active||active instanceof HTMLInputElement&&workflow.pendingCalculation&&calculationInput(active)))active.dispatchEvent(new Event('change',{bubbles:true}));
  };
  mobileSettings.onReturn=()=>runUi('INTERACTION',()=>{flushInput();if(!workflow.pendingCalculation)mobileSettings.dismiss();});
  if(typeof window.addEventListener==='function'&&!boundEvents.has('mobile-resize')){window.addEventListener('resize',()=>runUi('INTERACTION',()=>mobileSettings.resize()));boundEvents.add('mobile-resize');}
  if(typeof window.addEventListener==='function'&&!boundEvents.has('global-shortcuts')){
    window.addEventListener('keydown',event=>{
      if(workflow.recoveryStage)return;
      const key=event as KeyboardEvent;
      if((key.ctrlKey||key.metaKey)&&!key.altKey&&key.key.toLowerCase()==='s'){
        key.preventDefault();
        runUi('INTERACTION',()=>{flushInput();if(!workflow.pendingCalculation)void saveProject();});
      }else if((key.ctrlKey||key.metaKey)&&!key.altKey&&key.key.toLowerCase()==='o'){
        key.preventDefault();
        runUi('INTERACTION',()=>{flushInput();document.querySelector<HTMLInputElement>('#file-input')?.click();});
      }else if((key.ctrlKey||key.metaKey)&&!key.altKey&&key.key.toLowerCase()==='z'&&!isTextEditingTarget(key.target)){
        if(key.shiftKey){
          if(midTermPanels.history.canRedo()){key.preventDefault();runUi('INTERACTION',()=>applyHistoryStep('redo'));}
        }else{
          if(midTermPanels.history.canUndo()){key.preventDefault();runUi('INTERACTION',()=>applyHistoryStep('undo'));}
        }
      }else if((key.ctrlKey||key.metaKey)&&!key.altKey&&key.key.toLowerCase()==='y'&&!isTextEditingTarget(key.target)){
        if(midTermPanels.history.canRedo()){key.preventDefault();runUi('INTERACTION',()=>applyHistoryStep('redo'));}
      }else if(key.key==='Escape'&&!key.isComposing){
        let changed=false;
        if(expandedEvidenceSections.has('file-menu')){expandedEvidenceSections.delete('file-menu');changed=true;}
        if(uiPrompt.pendingReplace!==null){uiPrompt.pendingReplace=null;changed=true;}
        if(uiPrompt.pendingCaseId!==null){uiPrompt.pendingCaseId=null;changed=true;}
        if(changed)runUi('INTERACTION',()=>render());
      }
    });
    boundEvents.add('global-shortcuts');
  }
  if(typeof window.addEventListener==='function'&&!boundEvents.has('fee-envelope-unload')){window.addEventListener('beforeunload',event=>{const s=feeEnvelopeWorkspace.controller.state();if(s.dirty||s.write_busy||s.cache_busy||s.mutation_busy||s.preview?.source==='MEMORY'||s.incoming_error&&s.incoming_raw){event.preventDefault();event.returnValue='';}});boundEvents.add('fee-envelope-unload');}
  if(typeof window.addEventListener==='function'&&!boundEvents.has('recent-storage')){
    window.addEventListener('storage',event=>runUi('INTERACTION',()=>{
      workbenchState.touch();
      if((event.key===RECENT_PROJECTS_KEY||event.key===null)&&(!event.storageArea||event.storageArea===localStorage))recentProjects.externalChange();
      if(!event.storageArea||event.storageArea===localStorage)feeTaxWorkspace.storageChanged(event.key);
      if(!event.storageArea||event.storageArea===localStorage)feePrecisionWorkspace.storageChanged(event.key);
      if(!event.storageArea||event.storageArea===localStorage)feeEnvelopeWorkspace.storageChanged(event.key);
    }));boundEvents.add('recent-storage');
  }
  listen('input',event=>{
    const target=event.target;if(target instanceof HTMLElement&&target.dataset.recentField!==undefined)return;
    if(target instanceof HTMLInputElement&&target.dataset.feeEnvelopeField!==undefined){feeEnvelopeWorkspace.field(target.value);return;}
    if(target instanceof HTMLInputElement&&target.dataset.feeEnvelopeChoice!==undefined)return;
    feeEnvelopeWorkspace.externalChanged();
    if(target instanceof HTMLInputElement&&target.dataset.feeTaxField!==undefined){workflow.editedControl=target;feeTaxWorkspace.field(target.dataset.feeTaxField,target.value,true);return;}
    if(target instanceof HTMLInputElement&&target.dataset.feePrecisionField!==undefined){workflow.editedControl=target;feePrecisionWorkspace.field(target.dataset.feePrecisionField,target.value,true);return;}
    invalidateRecentProjects();
    if(target instanceof HTMLInputElement&&target.type!=='file'&&target.dataset.customerField!=='reviewed'||customerText(target))workflow.editedControl=target;
    if(customerText(target)){workflow.customerReviewed=false;const reviewed=document.querySelector<HTMLInputElement>('[data-customer-field="reviewed"]');if(reviewed)reviewed.checked=false;document.querySelectorAll<HTMLButtonElement>('[data-action="export-customer-quote"],[data-action="export-customer-xlsx"],[data-action="export-customer-pdf"],[data-action="export-bilingual-summary"]').forEach(e=>e.disabled=true);return;}
    if(!(target instanceof HTMLInputElement)||!calculationInput(target))return;
    workflow.pendingCalculation=true;
    feePrecisionWorkspace.refresh();
    const workspace=document.querySelector<HTMLElement>('[data-workspace-mode]');if(workspace)workspace.dataset.calculationPending='true';
    const status=document.querySelector<HTMLElement>('[data-calculation-status]');if(status)status.textContent='输入已变更 · 待更新';
    document.querySelectorAll<HTMLButtonElement>('[data-action^="export-"],[data-action="preview-customer-quote"]').forEach(button=>button.disabled=true);
  });
  // Keep the active input until a toolbar click can commit it. Otherwise blur
  // replaces the clicked DOM node before mouseup, swallowing the first click.
  listen('mousedown',event=>{
    const rawTarget=event.target;if(!(workflow.pendingCalculation||workflow.editedControl===document.activeElement)||!(rawTarget instanceof HTMLElement)||(event as MouseEvent).button!==0)return;
    const target=(typeof rawTarget.closest==='function'?rawTarget.closest<HTMLElement>('[data-action]'):null)??rawTarget;
    const action=target.dataset.action;if(action&&commitsInput(action)||rawTarget.dataset.recentField!==undefined||rawTarget.dataset.customerField==='reviewed'&&customerText(workflow.editedControl))event.preventDefault();
  });
  listen('keydown',event=>{
    const key=event as KeyboardEvent,target=event.target;
    if(key.key!=='Enter'||key.isComposing||!(target instanceof HTMLInputElement)||!calculationInput(target))return;
    event.preventDefault();target.dispatchEvent(new Event('change',{bubbles:true}));
  });

  listen('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (target.dataset.lazyOptions !== 'contained-in') return;
    const costId = target.dataset.item;
    if (costId !== undefined) populateContainedIn(target, costId);
  });

  // details 的 toggle 不冒泡，用捕获阶段监听
  listen(
    'toggle',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLDetailsElement)) return;
      const evidenceSection = target.dataset.evidenceSection;
      if (evidenceSection !== undefined) {
        if (target.open) expandedEvidenceSections.add(evidenceSection);
        else expandedEvidenceSections.delete(evidenceSection);
        if(['advanced-settings','full-results','workspace-help','business-handoff'].includes(evidenceSection)){
          if(target.open)collapsedSections.delete(evidenceSection);else collapsedSections.add(evidenceSection);
        }
        return;
      }
      const key = target.dataset.section;
      if (key === undefined) return;
      if (target.open) collapsedSections.delete(key);
      else collapsedSections.add(key);
    },
    true,
  );

  listen('change', (event) => {
    const envelopeTarget=event.target;
    if(envelopeTarget instanceof HTMLInputElement&&envelopeTarget.dataset.feeEnvelopeChoice!==undefined){feeEnvelopeWorkspace.choice(envelopeTarget.dataset.feeEnvelopeChoice,envelopeTarget.checked);return;}
    if(envelopeTarget instanceof HTMLInputElement&&envelopeTarget.dataset.feeEnvelopeField!==undefined){feeEnvelopeWorkspace.field(envelopeTarget.value);return;}
    if(envelopeTarget instanceof HTMLInputElement&&envelopeTarget.id==='fee-envelope-file-input'){const file=takeSelectedFile(envelopeTarget);if(file)void feeEnvelopeWorkspace.openFile(file);return;}
    feeEnvelopeWorkspace.externalChanged();
    const target = event.target;
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement)&&target.dataset.feeTaxField!==undefined){if(workflow.editedControl===target)workflow.editedControl=null;feeTaxWorkspace.field(target.dataset.feeTaxField,target.value);return;}
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement)&&target.dataset.feePrecisionField!==undefined){if(workflow.editedControl===target)workflow.editedControl=null;feePrecisionWorkspace.field(target.dataset.feePrecisionField,target.value);return;}
    if(target instanceof HTMLInputElement&&target.id==='fee-precision-file-input'){const file=takeSelectedFile(target);if(file)void feePrecisionWorkspace.controller.openFile(file);return;}
    if(target instanceof HTMLInputElement&&target.id==='fee-tax-file-input'){const file=takeSelectedFile(target);if(file)void feeTaxWorkspace.controller.openFile(file);return;}
    if(target instanceof HTMLInputElement&&target.dataset.recentField!==undefined){
      const {recentField,recentGeneration}=target.dataset,checked=target.checked;
      flushInput();recentProjects.accept(recentField,checked,recentGeneration);return;
    }
    invalidateRecentProjects();
    if(workflow.editedControl===target)workflow.editedControl=null;
    if(target instanceof HTMLInputElement&&target.dataset.onboardingField==='hide'){onboarding.setHidden(target.checked);return;}
    if(target instanceof HTMLInputElement&&target.id==='pair-file-input'){const file=takeSelectedFile(target);if(file)void containerPair.open(file);return;}
    containerPair.cancelReads();
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement)&&target.dataset.quickCostField!==undefined){
      const {quickCostKind,quickCostField,quickCostLease,quickCostId}=target.dataset;
      if(quickCostField==='choose'){if(quickCosts.choose(state.project,quickCostKind,target.value,quickCostLease)){expandedEvidenceSections.add('quick-costs');render();}return;}
      if(quickCostField==='amount'&&target instanceof HTMLInputElement){const id=quickCosts.editTarget(state.project,quickCostKind,quickCostId,quickCostLease);if(id){onItemField(id,'amount',target);commit();}else render();}return;
    }
    if(target instanceof HTMLInputElement&&target.dataset.pairCopyField!==undefined){containerPair.editCopy(target.dataset,target.value,target.checked);return;}
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement||target instanceof HTMLTextAreaElement)&&target.dataset.pairReviewField!==undefined){containerPair.editReview(target.dataset,target.value);return;}
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement||target instanceof HTMLTextAreaElement)&&target.dataset.pairEditorField!==undefined){containerPair.edit(target.dataset,target.value);return;}
    if(target instanceof HTMLInputElement&&target.id==='bill-file-input'){
     const file=takeSelectedFile(target);if(file)void containerBill.open(file);return;
    }
    if((target instanceof HTMLInputElement||target instanceof HTMLSelectElement||target instanceof HTMLTextAreaElement)&&target.dataset.billField!==undefined){containerBill.edit(target.dataset,target.value);return;}

    if (target instanceof HTMLInputElement && target.id === 'recovery-review-input') {
      const file = takeSelectedFile(target);
      if (!file) return;
      const epoch = ++workflow.recoveryReviewEpoch;
      workflow.recoveryReview = null; workflow.recoveryReviewError = null; workflow.recoveryReviewBusy = true;
      expandedEvidenceSections.add('recovery-review'); render();
      const read = async (): Promise<void> => {
        let review: RecoveryReview | null = null, error: string | null = null;
        try {
          if (file.size > RECOVERY_REVIEW_MAX_BYTES) throw Error('恢复文件超过5 MiB检查上限；请保留原文件，分开人工核对');
          const text = await file.text();
          if (epoch !== workflow.recoveryReviewEpoch) return;
          // Inspector errors are controlled messages; file API errors may contain private paths.
          try { review = inspectRecoveryText(text); } catch (failure) { error = failure instanceof Error ? failure.message : '恢复文件无法检查，请保留原文'; }
        } catch { error = file.size > RECOVERY_REVIEW_MAX_BYTES ? '恢复文件超过5 MiB检查上限；请保留原文件，分开人工核对' : '恢复文件读取失败；请保留原文件并核对读取权限'; }
        if (epoch !== workflow.recoveryReviewEpoch || workflow.recoveryStage) return;
        runUi('INTERACTION',()=>{ workflow.recoveryReview = review; workflow.recoveryReviewError = error; workflow.recoveryReviewBusy = false; render(); });
      };
      void read();
      return;
    }

    if (target instanceof HTMLInputElement && target.id === 'settlement-file-input') {
      const file = takeSelectedFile(target);
      if (!file) return;
      const epoch = ++workflow.settlementEpoch;
      void file.text().then(text => {
        if (epoch !== workflow.settlementEpoch) return;
        const parsed = parseSettlementPlan(text);
        workflow.settlementPlan = parsed;
        state.status = '已打开内部付款计划；当前交易未改变，绑定和费用仍按当前项目重新核对';
        state.statusLevel = 'warn';
        expandedEvidenceSections.add('settlement'); render();
      }).catch(error => { if (epoch === workflow.settlementEpoch) showFileError(error); });
      return;
    }

    if (target instanceof HTMLInputElement && target.id === 'file-input') {
      containerPair.cancelReads();
      const file = takeSelectedFile(target);
      if (file === undefined) return;
      const epoch=++workflow.projectReadEpoch;
      workflow.projectReadToken=epoch;
      void file.text().then((text) => { if (epoch===workflow.projectReadEpoch&&!workflow.recoveryStage) runUi('INTERACTION',()=>openProjectFromText(text,file.name)); }).catch(error=>{if(epoch===workflow.projectReadEpoch)showFileError(error)}).finally(()=>{if(workflow.projectReadToken===epoch)workflow.projectReadToken=null;});
      return;
    }

    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;

    if (target.dataset.settlementField !== undefined && (target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) {
      onSettlementField(target); return;
    }

    if (target.dataset.customerField !== undefined) {
      const field = target.dataset.customerField;
      if (field === 'reviewed') {const checked=target instanceof HTMLInputElement&&target.checked;flushInput();workflow.customerReviewed=checked&&workflow.customerPreview!==null;}
      else if (CUSTOMER_QUOTE_FIELDS.some(key => key === field)) {
        workflow.customerFields[field as keyof typeof workflow.customerFields] = target.value;
        workflow.customerReviewed = false;
        recomputeCustomerPreview();
      }
      render();
      return;
    }

    // 客户公开文字使用textarea；其余既有录入仍只接受input/select。
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;

    if (target.dataset.negotiationField !== undefined) {
      const field = target.dataset.negotiationField;
      if (field === 'discount_pct' || field === 'counter_quote' || field === 'target_margin_pct' || field === 'freight_cost_id' || field === 'fx_target') {
        midTermPanels.negotiation[field] = target.value;
      } else if (field === 'target_incoterm') {
        midTermPanels.negotiation.target_incoterm = target.value === '' || INCOTERMS.includes(target.value as Incoterm) ? (target.value as '' | Incoterm) : '';
      } else if (field === 'matrix_preset' && (target.value === 'STANDARD' || target.value === 'FINE')) {
        midTermPanels.negotiation.matrix_preset = target.value as TwoWayPreset;
      } else if (field === 'matrix_metric' && (target.value === 'PROFIT' || target.value === 'MARGIN_PCT' || target.value === 'BUYER_PAYMENT')) {
        midTermPanels.negotiation.matrix_metric = target.value as TwoWayMetric;
      }
      expandedEvidenceSections.add('negotiation');
      render();
      return;
    }

    if (target.dataset.multiskuField !== undefined) {
      const field = target.dataset.multiskuField;
      const idx = Number(target.dataset.multiskuIndex);
      if (field === 'allocation_basis' && ['BY_VALUE', 'BY_WEIGHT', 'BY_VOLUME'].includes(target.value)) {
        midTermPanels.multiSku.allocation_basis = target.value as AllocationBasis;
      } else if (field === 'trade_currency') {
        midTermPanels.multiSku.trade_currency = target.value.trim().toUpperCase() || 'USD';
      } else if (field === 'customs_fx_rate' || field === 'shared_freight' || field === 'shared_insurance' || field === 'shared_port_charges_cny') {
        midTermPanels.multiSku[field] = target.value;
      } else if (Number.isInteger(idx) && midTermPanels.multiSku.lines[idx]) {
        const line = midTermPanels.multiSku.lines[idx]!;
        if (field === 'line_name') line.name = target.value;
        else if (field === 'line_hs') line.hs_code = target.value;
        else if (field === 'line_qty') line.quantity = target.value;
        else if (field === 'line_value') line.goods_value = target.value;
        else if (field === 'line_weight') line.gross_weight_kg = target.value;
        else if (field === 'line_volume') line.volume_cbm = target.value;
        else if (field === 'line_duty') line.duty_rate = target.value;
        else if (field === 'line_vat') line.vat_rate = target.value;
        else if (field === 'line_consumption') line.consumption_tax_rate = target.value;
      }
      midTermPanels.multiSkuTouched = true;
      expandedEvidenceSections.add('multi-sku');
      render();
      return;
    }

    if (target.dataset.exportPricingField !== undefined) {
      const field = target.dataset.exportPricingField;
      const checked = target instanceof HTMLInputElement && target.type === 'checkbox' ? target.checked : undefined;
      applyExportPricingField(midTermPanels.exportPricing, field, target.value, checked);
      midTermPanels.exportPricingTouched = true;
      expandedEvidenceSections.add('export-pricing');
      render();
      return;
    }

    if (target.dataset.insuranceField !== undefined) {
      const field = target.dataset.insuranceField;
      if (field === 'clause' && ['ICC_C', 'ICC_B', 'ICC_A'].includes(target.value)) {
        midTermPanels.insurance.clause = target.value as InsuranceClauseLevel;
      } else if (field === 'currency') {
        midTermPanels.insurance.currency = target.value.trim().toUpperCase() || 'USD';
      } else if (
        field === 'cfr_or_cpt_amount' ||
        field === 'markup_pct' ||
        field === 'base_rate_pct' ||
        field === 'extra_rate_pct'
      ) {
        midTermPanels.insurance[field] = target.value;
      }
      expandedEvidenceSections.add('insurance-calc');
      render();
      return;
    }

    if (target.dataset.varianceField !== undefined) {
      const field = target.dataset.varianceField;
      if (
        field === 'actual_quote' ||
        field === 'actual_freight' ||
        field === 'actual_insurance' ||
        field === 'actual_port_and_local' ||
        field === 'actual_import_tax' ||
        field === 'actual_fx_rate'
      ) {
        midTermPanels.variance[field] = target.value;
      }
      expandedEvidenceSections.add('variance-review');
      render();
      return;
    }

    if (target.dataset.sensitivityField !== undefined) {
      const field = target.dataset.sensitivityField;
      if (field === 'enabled') workflow.sensitivityControls.enabled = target instanceof HTMLInputElement && target.checked;
      else if (field === 'kind' && ['FREIGHT', 'FX', 'RESPONSIBILITY'].includes(target.value)) {
        workflow.sensitivityControls.kind = target.value as typeof workflow.sensitivityControls.kind;
        workflow.sensitivityControls.target = sensitivityOptions(currentProject(), state.result, workflow.sensitivityControls.kind)[0]?.value ?? '';
      } else if (field === 'target' || field === 'from' || field === 'to' || field === 'step') workflow.sensitivityControls[field] = target.value;
      recomputeSensitivity();
      render();
      return;
    }

    if (target.dataset.evidenceOwner !== undefined && target.dataset.evidenceField !== undefined) {
      onEvidenceField(target.dataset.evidenceOwner, target.dataset.evidenceId ?? '', target.dataset.evidenceField, target.value);
      commit();
      return;
    }
    if(target.dataset.overlapField!==undefined&&state.project.schema_version==='0.9'){
      const r=state.project.term_scenarios?.[state.project.incoterm]?.transport_cost_links?.overlap_resolutions?.[Number(target.dataset.overlapIndex)];if(!r)return;
      const field=target.dataset.overlapField;if(field==='first'&&target.value.length<=200)r.cost_ids[0]=target.value;if(field==='second'&&target.value.length<=200)r.cost_ids[1]=target.value;if(field==='note'&&target.value.length<=4000)r.note=target.value;if(field==='basis'&&(target.value==='EXISTING_CONTAINMENT'||target.value==='DISTINCT_BILLING'))r.basis=target.value;commit();return;
    }
    if(target.dataset.linkField!==undefined&&state.project.schema_version==='0.9'){
      const input=state.project.term_scenarios?.[state.project.incoterm]?.transport_cost_links;if(!input)return;
      const field=target.dataset.linkField,id=target.dataset.linkCost,link=input.links.find(l=>l.cost_id===id);
      if(field==='add'&&target.value&&target.value.length<=200&&input.target_cost_ids.length<100&&!input.target_cost_ids.includes(target.value)&&state.project.items.some(c=>c.cost_id===target.value)){input.target_cost_ids.push(target.value);input.links.push({cost_id:target.value,state:'UNCONFIRMED',segment_ids:[],charge_kind:'UNCONFIRMED',scope_id:''});}
      if(link){if(field==='state'&&['UNCONFIRMED','LINKED','NOT_APPLICABLE'].includes(target.value))link.state=target.value as typeof link.state;
       if(field==='charge_kind'&&['UNCONFIRMED','CARRIAGE','HANDLING','DELAY','INSPECTION','OTHER'].includes(target.value))link.charge_kind=target.value as TransportChargeKind;
       if(field==='scope_id'&&target.value.length<=200)link.scope_id=target.value;
       if(field==='segment'&&target instanceof HTMLInputElement){const segment=target.dataset.linkSegment;if(segment){if(target.checked&&!link.segment_ids.includes(segment)&&link.segment_ids.length<100)link.segment_ids.push(segment);if(!target.checked)link.segment_ids=link.segment_ids.filter(s=>s!==segment);}}
      }commit();return;
    }
    if (target.dataset.contractCost !== undefined && target.dataset.contractField !== undefined) {
      onContractField(target.dataset.contractCost, target.dataset.contractField, target.value);
      commit();
      return;
    }
    if (target.dataset.logisticsKind !== undefined && target.dataset.logisticsField !== undefined) {
      onLogisticsField(target.dataset.logisticsKind, target.dataset.logisticsField, target);
      commit();
      return;
    }

    if (target.dataset.action === 'add-preset') {
      if (target.value !== '') addPresetItem(target.value);
      commit();
      return;
    }

    const path = target.dataset.path;
    const itemId = target.dataset.item;
    const itemField = target.dataset.itemField;
    const fxId = target.dataset.fx;
    const fxField = target.dataset.fxField;
    const hsIndex = target.dataset.hs;
    const hsField = target.dataset.hsField;

    if (path !== undefined) {
      if (path === 'tax_profile.export.rebate.rebateLagDays') {
        const trimmed = target.value.trim();
        if (trimmed !== '' && !/^\d+$/.test(trimmed)) {
          state.status = '退税到账周期请填写非负整数天数（如 60），留空表示不计资金占用';
          state.statusLevel = 'warn';
          render();
          return;
        }
      }
      onProjectField(path, target);
    }
    else if (itemId !== undefined && itemField !== undefined) onItemField(itemId, itemField, target);
    else if (fxId !== undefined && fxField !== undefined) onFxField(fxId, fxField, target);
    else if (hsIndex !== undefined && hsField !== undefined) onHsField(Number(hsIndex), hsField, target);
    else return;
    commit();
  });

  const applyCleanedNumeric = (
    target: { kind: 'path'; path: string } | { kind: 'item'; id: string; field: string; tier?: number } | { kind: 'fx'; id: string },
    cleaned: string,
  ): boolean => {
    if (target.kind === 'path') {
      onProjectField(target.path, { value: cleaned } as HTMLInputElement);
    } else if (target.kind === 'item') {
      onItemField(target.id, target.field, {
        value: cleaned,
        dataset: target.tier !== undefined ? { tierIndex: String(target.tier) } : {},
      } as unknown as HTMLInputElement);
    } else {
      onFxField(target.id, 'rate', { value: cleaned } as HTMLInputElement);
    }
    commit();
    return true;
  };

  listen('click', (event) => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof HTMLElement)) return;
    const target = (typeof rawTarget.closest === 'function' ? rawTarget.closest<HTMLElement>('[data-action]') : null) ?? rawTarget;
    const action = target.dataset.action;
    if (action === undefined) return;
    if(action === 'download-fee-exercises') {void exportFeeWorkflowExercises();return;}
    if(action.startsWith('fee-tax-')){flushInput();feeEnvelopeWorkspace.externalChanged();expandedEvidenceSections.add('fee-tax-attachment');void feeTaxWorkspace.action(action,target.dataset);return;}
    if(action.startsWith('fee-precision-')){flushInput();feeEnvelopeWorkspace.externalChanged();expandedEvidenceSections.add('fee-precision-selection');void feePrecisionWorkspace.action(action,target.dataset);return;}
    if(action.startsWith('fee-envelope-')){flushInput();expandedEvidenceSections.add('fee-envelope');void feeEnvelopeWorkspace.action(action,target.dataset);return;}
    if(action === 'fee-workflow-go') {
      const destination=feeWorkflowTarget(target.dataset.feeWorkflowTarget);if(!destination)return;
      mobileSettings.remember(target);flushInput();
      const element=document.querySelector<HTMLElement>(destination.selector);
      if(element){expandedEvidenceSections.add(destination.section);if(typeof element.closest==='function'&&element.closest('[data-evidence-section="business-handoff"]'))expandedEvidenceSections.add('business-handoff');mobileSettings.route(element,target);revealWorkspaceElement(element);if(element.parentElement instanceof HTMLDetailsElement)element.parentElement.open=true;}
      return;
    }
    if(['show-mobile-settings','show-cost-settings','locate-workspace-issue','locate-input','locate-input-review','jump-section'].includes(action))mobileSettings.remember(target);
    if(commitsInput(action))flushInput();
    if(workflow.pendingCalculation&&(action==='save'||action.startsWith('export-')||action==='preview-customer-quote'||action.startsWith('mode-')||action==='show-calculation-learning'||action==='learning-target'))return;
    if(!action.startsWith('pair-')&&!action.startsWith('recent-')&&!['show-onboarding','close-onboarding','onboarding-next','onboarding-back','customer-view','show-project-templates','jump-section','prepare-replace','cancel-replace'].includes(action))containerPair.cancelReads();
    switch (action) {
      case 'apply-calculation': {
        workflow.pendingCalculation = false;
        recompute();
        render();
        break;
      }
      case 'prepare-replace': {
        const mode = target.dataset.replaceMode as ReplaceMode | undefined;
        if (mode === 'sample' || mode === 'china-sample' || mode === 'china-blank' || mode === 'china-export') {
          if (!state.dirty) {
            if (mode === 'china-export') loadCaseStudy('cn-export-cif-rebate');
            else newProject(mode);
          } else {
            uiPrompt.pendingReplace = mode;
            render();
          }
        }
        break;
      }
      case 'cancel-replace': {
        uiPrompt.pendingReplace = null;
        render();
        break;
      }
      case 'switch-incoterm': {
        const term = target.dataset.incoterm as Incoterm | undefined;
        if (term === undefined || !INCOTERMS.includes(term) || !isIncotermAvailable(state.project.carriage_mode, term)) break;
        const fromQuickBar = typeof target.closest === 'function' && target.closest('.incoterm-quick-bar') !== null;
        if (state.project.incoterm !== term) {
          state.project.incoterm = term;
          commit();
          state.status = `已切换到 ${term} 方案`;
          state.statusLevel = 'info';
          render();
        }
        if (!fromQuickBar) {
          const summaryHeading = document.querySelector<HTMLElement>('[aria-labelledby="workspace-result-title"]');
          if (summaryHeading) summaryHeading.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
        break;
      }
      case 'quick-cost-pick': {
        const { quickCostKind, quickCostId, quickCostLease } = target.dataset;
        if (quickCostId && quickCosts.choose(state.project, quickCostKind, quickCostId, quickCostLease)) {
          expandedEvidenceSections.add('quick-costs');
          render();
          const input = [...document.querySelectorAll<HTMLElement>('[data-quick-cost-field="amount"]')].find(
            (el) => el.dataset.quickCostKind === quickCostKind && el.dataset.quickCostId === quickCostId,
          );
          if (input) revealWorkspaceElement(input);
        }
        break;
      }
      case 'clean-workspace-issue': {
        const index = Number(target.dataset.issueIndex);
        const issue = state.error !== null && Number.isInteger(index) ? workspaceIssues(currentProject(), state.fxRows)[index] : undefined;
        if (!issue || issue.cleaned === undefined) break;
        if (issue.path !== undefined) applyCleanedNumeric({ kind: 'path', path: issue.path }, issue.cleaned);
        else if (issue.fxRow !== undefined) applyCleanedNumeric({ kind: 'fx', id: issue.fxRow }, issue.cleaned);
        else if (issue.itemId !== undefined && issue.itemField !== undefined) {
          applyCleanedNumeric({ kind: 'item', id: issue.itemId, field: issue.itemField, ...(issue.tierIndex !== undefined ? { tier: issue.tierIndex } : {}) }, issue.cleaned);
        }
        break;
      }
      case 'clean-input-review': {
        const key = target.dataset.cleanKey;
        const issue = inputReviews(currentProject(), state.fxRows).find((candidate) => candidate.key === key);
        if (!issue || issue.code !== 'FORMAT' || (issue.target.kind === 'item' && issue.target.field === 'cost_name')) break;
        const cleaned = suggestCleanNumeric(issue.raw);
        if (cleaned !== null) applyCleanedNumeric(issue.target, cleaned);
        break;
      }
      case 'toggle-negotiation-matrix': {
        midTermPanels.negotiation.matrix_enabled = !midTermPanels.negotiation.matrix_enabled;
        expandedEvidenceSections.add('negotiation');
        render();
        break;
      }
      case 'multisku-seed-project': {
        midTermPanels.multiSku = newMultiSkuState(currentProject());
        midTermPanels.multiSkuTouched = true;
        expandedEvidenceSections.add('multi-sku');
        render();
        break;
      }
      case 'multisku-add-line': {
        if (midTermPanels.multiSku.lines.length < 50) {
          let nextNum = midTermPanels.multiSku.lines.length + 1;
          while (midTermPanels.multiSku.lines.some((line) => line.sku_id === `SKU-${nextNum}`)) nextNum += 1;
          midTermPanels.multiSku.lines.push({
            sku_id: `SKU-${nextNum}`,
            name: `新增商品品目 ${nextNum}`,
            hs_code: '',
            quantity: '100',
            unit: '件',
            goods_value: '10000',
            gross_weight_kg: '500',
            volume_cbm: '3',
            duty_rate: '0.08',
            vat_rate: '0.13',
            consumption_tax_rate: '0',
          });
        }
        midTermPanels.multiSkuTouched = true;
        expandedEvidenceSections.add('multi-sku');
        render();
        break;
      }
      case 'multisku-remove-line': {
        const idx = Number(target.dataset.multiskuIndex);
        if (Number.isInteger(idx) && midTermPanels.multiSku.lines.length > 1) {
          midTermPanels.multiSku.lines.splice(idx, 1);
          midTermPanels.multiSkuTouched = true;
        }
        expandedEvidenceSections.add('multi-sku');
        render();
        break;
      }
      case 'variance-fill-sample': {
        if (state.result) {
          const r = state.result;
          const zero = r.seller.revenue.minus(r.seller.revenue);
          const freight = r.items.filter((i) => !i.item.is_goods_value && i.item.source !== 'DERIVED' && i.item.cost_category === 'MAIN_CARRIAGE').reduce((a, i) => a.plus(i.base_amount), zero);
          const ins = r.items.filter((i) => !i.item.is_goods_value && i.item.source !== 'DERIVED' && i.item.cost_category === 'INSURANCE').reduce((a, i) => a.plus(i.base_amount), zero);
          const other = r.items.filter((i) => !i.item.is_goods_value && i.item.source !== 'DERIVED' && i.item.cost_category !== 'MAIN_CARRIAGE' && i.item.cost_category !== 'INSURANCE').reduce((a, i) => a.plus(i.base_amount), zero);
          const importTaxTotal = r.import_tax.duty.plus(r.import_tax.consumption_tax).plus(r.import_tax.vat);
          midTermPanels.variance.actual_quote = r.seller.revenue.toFixed(2);
          midTermPanels.variance.actual_freight = freight.times('1.08').toFixed(2);
          midTermPanels.variance.actual_insurance = ins.toFixed(2);
          midTermPanels.variance.actual_port_and_local = other.plus('1850').toFixed(2);
          midTermPanels.variance.actual_import_tax = importTaxTotal.gt(0) ? importTaxTotal.times('1.02').toFixed(2) : '';
          const commBook = currentProject().fx_books.find((b) => b.type !== 'CUSTOMS') ?? currentProject().fx_books[0];
          const firstRate = commBook ? Object.entries(commBook.rates).find(([p]) => p.split('/')[0] !== p.split('/')[1])?.[1] : undefined;
          let sampleFx = '';
          if (firstRate !== undefined) {
            try {
              const parsed = d(String(firstRate).trim());
              if (parsed.isFinite() && parsed.gt(0)) sampleFx = parsed.times('1.015').toDecimalPlaces(4).toString();
            } catch {
              sampleFx = '';
            }
          }
          midTermPanels.variance.actual_fx_rate = sampleFx;
        }
        expandedEvidenceSections.add('variance-review');
        render();
        break;
      }
      case 'variance-clear': {
        midTermPanels.variance = newVarianceState();
        expandedEvidenceSections.add('variance-review');
        render();
        break;
      }
      case 'undo-edit': {
        applyHistoryStep('undo');
        break;
      }
      case 'redo-edit': {
        applyHistoryStep('redo');
        break;
      }
      case 'copy-internal-summary': {
        if (!state.result) break;
        const summaryText = buildInternalSummaryText(currentProject(), state.result);
        const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
        if (clip && typeof clip.writeText === 'function') {
          void clip
            .writeText(summaryText)
            .then(() => {
              state.status = '已复制内部测算摘要到剪贴板（仅供内部沟通，不含客户公开承诺）';
              state.statusLevel = 'info';
              render();
            })
            .catch(() => {
              state.status = '浏览器拒绝自动写入剪贴板，请使用「导出内部测算报告」留存';
              state.statusLevel = 'warn';
              render();
            });
        } else {
          state.status = '当前浏览器环境不支持一键剪贴板，请使用「导出内部测算报告」留存';
          state.statusLevel = 'warn';
          render();
        }
        break;
      }
      case 'insurance-sync-project': {
        midTermPanels.insurance = seedInsuranceStateFromProject(currentProject());
        expandedEvidenceSections.add('insurance-calc');
        render();
        break;
      }
      case 'export-pricing-seed': {
        midTermPanels.exportPricing = seedExportPricingFromProject(currentProject());
        midTermPanels.exportPricing.notice = '已从当前项目载入货量、汇率与费用，请按实际箱规与退税率微调。';
        midTermPanels.exportPricingTouched = true;
        expandedEvidenceSections.add('export-pricing');
        render();
        break;
      }
      case 'export-pricing-select-term': {
        const term = target.dataset.term;
        if (term && (EXPORT_QUOTE_TERMS as readonly string[]).includes(term)) {
          midTermPanels.exportPricing.selected_term = term as ExportQuoteTerm;
          midTermPanels.exportPricing.notice = null;
          midTermPanels.exportPricingTouched = true;
          expandedEvidenceSections.add('export-pricing');
          render();
        }
        break;
      }
      case 'export-pricing-apply': {
        const inp = midTermPanels.exportPricing.input;
        const calc = computeExportQuotation(inp);
        const row = calc.rows.find((r) => r.incoterm === midTermPanels.exportPricing.selected_term);
        if (calc.error !== null || !row) break;
        state.project.incoterm = row.incoterm;
        // 同步兼容的运输方式，避免空运项目同步 FOB/CFR/CIF 触发术语与运输方式冲突
        if (row.incoterm === 'FOB' || row.incoterm === 'CFR' || row.incoterm === 'CIF') {
          state.project.carriage_mode = 'SEA';
        } else if (inp.shipping_mode === 'AIR') {
          state.project.carriage_mode = 'AIR';
        } else if (row.incoterm === 'CIP') {
          state.project.carriage_mode = 'MULTIMODAL';
        } else {
          state.project.carriage_mode = 'SEA';
        }
        state.project.base_currency = 'CNY';
        state.project.tax_profile.import.calculationMode = 'LEGACY';
        state.project.export_date ??= new Date().toISOString().slice(0, 10);
        if (inp.product_name.trim()) state.project.goods.name = inp.product_name.trim();
        state.project.goods.quantity = calc.packing.quantity.toFixed();
        if (inp.unit_label.trim()) state.project.goods.unit = inp.unit_label.trim();
        state.project.goods.seller_goods_cost = { amount: calc.purchase_total_cny.toFixed(2), currency: 'CNY' };
        const goodsValForeign = row.fob_foreign.gt(0) ? row.fob_foreign : row.quote_total_foreign;
        state.project.goods.trade_value = { amount: goodsValForeign.toFixed(2), currency: inp.quote_currency };
        const nextQuote = {
          ...state.project.quote,
          amount: row.quote_total_foreign.toFixed(2),
          currency: inp.quote_currency,
          fx_type: 'CONTRACT' as const,
          ...(inp.named_place.trim() ? { named_place: inp.named_place.trim() } : {}),
        };
        state.project.quote = nextQuote;
        // 若主项目处于「各方案实际报价」基准，同步写入当前术语的 term_scenarios.quote
        if (state.project.anchor.kind === 'ACTUAL_QUOTES') {
          const rec = (state.project.term_scenarios ??= {})[row.incoterm] ??= {};
          rec.quote = { ...nextQuote };
          invalidateEvidence(rec.quote_evidence);
        }
        const vatDec = d(String(inp.vat_rate_pct || '0').trim() || '0').div(100);
        const rebateDec = calc.effective_rebate_rate_pct.div(100);
        const lagStr = String(inp.rebate_lag_days ?? '').trim();
        const fundStr = String(inp.funding_rate_pct ?? '').trim();
        state.project.tax_profile.export.rebate = {
          ...state.project.tax_profile.export.rebate,
          entityType: inp.entity_type,
          vatRates: { ...state.project.tax_profile.export.rebate.vatRates, fallback: vatDec.toString() },
          rebateRates: { ...state.project.tax_profile.export.rebate.rebateRates, fallback: rebateDec.toString() },
        };
        if (/^\d+$/.test(lagStr) && Number(lagStr) > 0) {
          state.project.tax_profile.export.rebate.rebateLagDays = Number(lagStr);
        } else {
          delete state.project.tax_profile.export.rebate.rebateLagDays;
        }
        if (/^\d+(\.\d+)?$/.test(fundStr) && d(fundStr).gt(0)) {
          state.project.tax_profile.export.rebate.sellerFundingRate = d(fundStr).div(100).toString();
        } else {
          delete state.project.tax_profile.export.rebate.sellerFundingRate;
        }
        // 同步更新或补建货值、国内运杂费、国际主运费与保险费项（确保空白项目同步后利润口径一致）
        const goodsItem = state.project.items.find((i) => i.is_goods_value);
        if (goodsItem) {
          goodsItem.amount = goodsValForeign.toFixed(2);
          goodsItem.currency = inp.quote_currency;
        }
        const domesticItem = state.project.items.find(
          (i) =>
            i.source === 'USER' &&
            !i.is_goods_value &&
            (i.cost_id === 'export-domestic' ||
              (i.cost_category === 'ORIGIN_TERMINAL' && i.trade_node === 'ORIGIN_TERMINAL')),
        );
        if (calc.domestic_costs_cny.gt(0)) {
          if (domesticItem) {
            domesticItem.amount = calc.domestic_costs_cny.toFixed(2);
            domesticItem.currency = 'CNY';
          } else {
            state.project.items.push(
              customCostItem({
                cost_id: nextCostId(state.project, 'export-domestic'),
                cost_name: '出口国内运杂、报关与港杂费',
                cost_category: 'ORIGIN_TERMINAL',
                trade_node: 'ORIGIN_TERMINAL',
                currency: 'CNY',
                base_currency: 'CNY',
                fx_type: 'CONTRACT',
                amount: calc.domestic_costs_cny.toFixed(2),
              }),
            );
          }
        }
        const freightItem = state.project.items.find((i) => i.source === 'USER' && i.cost_category === 'MAIN_CARRIAGE' && !i.is_goods_value);
        if (calc.intl_freight_cny.gt(0)) {
          const freightAmt = (inp.intl_freight_currency === 'CNY' ? calc.intl_freight_cny : d(String(inp.intl_freight_amount))).toFixed(2);
          if (freightItem) {
            freightItem.amount = freightAmt;
            freightItem.currency = inp.intl_freight_currency;
          } else {
            state.project.items.push(
              customCostItem({
                cost_id: nextCostId(state.project, 'export-freight'),
                cost_name: '国际主运费',
                cost_category: 'MAIN_CARRIAGE',
                trade_node: 'MAIN_CARRIAGE',
                currency: inp.intl_freight_currency,
                base_currency: 'CNY',
                fx_type: 'CONTRACT',
                amount: freightAmt,
              }),
            );
          }
        }
        const insItem = state.project.items.find((i) => i.source === 'USER' && i.cost_category === 'INSURANCE' && !i.is_goods_value);
        if (row.insurance_foreign.gt(0)) {
          if (insItem) {
            insItem.amount = row.insurance_foreign.toFixed(2);
            insItem.currency = inp.quote_currency;
          } else {
            state.project.items.push(
              customCostItem({
                cost_id: nextCostId(state.project, 'export-insurance'),
                cost_name: '国际货运保险费（110% 投保）',
                cost_category: 'INSURANCE',
                trade_node: 'MAIN_CARRIAGE',
                currency: inp.quote_currency,
                base_currency: 'CNY',
                fx_type: 'CONTRACT',
                amount: row.insurance_foreign.toFixed(2),
              }),
            );
          }
        }
        // 同步商业/合同汇率
        if (inp.quote_currency !== 'CNY') {
          const fxHit = state.fxRows.find((r) => r.type === 'CONTRACT' && r.from === inp.quote_currency && r.to === 'CNY');
          if (fxHit) {
            fxHit.rate = calc.fx_rate.toString();
          } else {
            state.fxRows.push({
              row_id: `fx-export-${Date.now()}`,
              type: 'CONTRACT',
              date: state.project.export_date,
              from: inp.quote_currency,
              to: 'CNY',
              rate: calc.fx_rate.toString(),
            });
          }
        }
        midTermPanels.exportPricing.notice = `已将 ${row.incoterm} 建议总价 ${row.quote_total_foreign.toFixed(2)} ${inp.quote_currency}（单价 ${row.quote_unit_foreign.toFixed(2)} ${inp.quote_currency}/${inp.unit_label || 'PCS'}）与出口退税、运保杂费同步到主工作台（可按撤销还原）。`;
        midTermPanels.exportPricingTouched = true;
        state.status = `已同步 ${row.incoterm} 出口报价至主工作台（可按 Ctrl+Z 撤销）`;
        state.statusLevel = 'info';
        expandedEvidenceSections.add('export-pricing');
        commit();
        break;
      }
      case 'export-pricing-copy-bi':
      case 'export-pricing-copy-en': {
        const lang = action === 'export-pricing-copy-en' ? 'en' : 'bilingual';
        midTermPanels.exportPricing.offer_lang = lang;
        const inp = midTermPanels.exportPricing.input;
        const calc = computeExportQuotation(inp);
        const row = calc.rows.find((r) => r.incoterm === midTermPanels.exportPricing.selected_term);
        if (calc.error !== null || !row) break;
        const offerText = buildExportOfferText(inp, row, calc.packing, lang);
        const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
        expandedEvidenceSections.add('export-pricing');
        if (clip && typeof clip.writeText === 'function') {
          void clip
            .writeText(offerText)
            .then(() => {
              midTermPanels.exportPricing.notice = `已复制${lang === 'en' ? '纯英文' : '中英双语'} ${row.incoterm} 公开报价单到剪贴板（不含任何内部成本、退税或毛利）。`;
              state.status = `已复制 ${row.incoterm} 客户公开报价文案`;
              state.statusLevel = 'info';
              render();
            })
            .catch(() => {
              midTermPanels.exportPricing.notice = '浏览器拒绝自动写入剪贴板，请直接选中下方预览框文字复制。';
              render();
            });
        } else {
          midTermPanels.exportPricing.notice = '当前环境不支持一键剪贴板，请直接选中下方预览框文字复制。';
          render();
        }
        break;
      }
      case 'apply-insurance-premium': {
        const item = findEditableInsuranceItem(state.project, midTermPanels.insurance.currency);
        if (!item) break;
        const calc = calculateMarineInsurance({
          cfr_or_cpt_amount: midTermPanels.insurance.cfr_or_cpt_amount,
          currency: midTermPanels.insurance.currency,
          markup_pct: midTermPanels.insurance.markup_pct,
          base_rate_pct: midTermPanels.insurance.base_rate_pct,
          extra_rate_pct: midTermPanels.insurance.extra_rate_pct,
          clause: midTermPanels.insurance.clause,
          current_project_insurance: item.amount ?? null,
        });
        if (calc.error === null) {
          item.amount = calc.premium.toFixed(2);
          state.status = `已按循环保费公式将「${item.cost_name}」更新为 ${calc.premium.toFixed(2)} ${midTermPanels.insurance.currency}（可按撤销还原）`;
          state.statusLevel = 'info';
          expandedEvidenceSections.add('insurance-calc');
          commit();
        }
        break;
      }
      case 'prepare-case-study': {
        const cid = target.dataset.caseId;
        if (cid && findTradeCaseStudy(cid)) {
          uiPrompt.pendingCaseId = cid;
          expandedEvidenceSections.add('case-library');
          render();
        }
        break;
      }
      case 'cancel-case-load': {
        uiPrompt.pendingCaseId = null;
        render();
        break;
      }
      case 'load-case-study': {
        const cid = target.dataset.caseId;
        if (cid) loadCaseStudy(cid);
        break;
      }
      case 'jump-section': {
        const dest = target.dataset.jumpTarget;
        if (dest === 'forms') {
          mobileSettings.dismiss(false);
          focusInputSection('goods');
        } else if (dest === 'quick-costs') {
          mobileSettings.dismiss(false);
          expandedEvidenceSections.add('quick-costs');
          render();
          const el = document.querySelector<HTMLElement>('[data-evidence-section="quick-costs"] > summary');
          if (el) revealWorkspaceElement(el);
        } else if (dest === 'summary') {
          mobileSettings.dismiss(false);
          const el = document.querySelector<HTMLElement>('[aria-labelledby="workspace-result-title"]');
          if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } else if (dest === 'compare') {
          mobileSettings.dismiss(false);
          expandedEvidenceSections.add('full-results');
          collapsedSections.delete('full-results');
          render();
          const el = document.querySelector<HTMLElement>('[data-compare-section]') ?? document.querySelector<HTMLElement>('[data-evidence-section="full-results"] > summary');
          if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
        } else if (dest === 'export-pricing' || dest === 'negotiation' || dest === 'multi-sku' || dest === 'variance' || dest === 'insurance') {
          mobileSettings.dismiss(false);
          const sectionKey = dest === 'variance' ? 'variance-review' : dest === 'insurance' ? 'insurance-calc' : dest;
          expandedEvidenceSections.add('full-results');
          collapsedSections.delete('full-results');
          expandedEvidenceSections.add(sectionKey);
          render();
          const el = document.querySelector<HTMLElement>(`[data-evidence-section="${sectionKey}"] > summary`);
          if (el) revealWorkspaceElement(el);
        } else if (dest === 'case-library') {
          mobileSettings.dismiss(false);
          expandedEvidenceSections.add('case-library');
          render();
          const el = document.querySelector<HTMLElement>('[data-evidence-section="case-library"] > summary');
          if (el) revealWorkspaceElement(el);
        } else if (dest === 'advanced') {
          expandedEvidenceSections.add('advanced-settings');
          collapsedSections.delete('advanced-settings');
          render();
          if (!mobileSettings.open(target)) focusInputSection('items');
        } else if (dest === 'handoff') {
          mobileSettings.dismiss(false);
          expandedEvidenceSections.add('business-handoff');
          collapsedSections.delete('business-handoff');
          render();
          const el = document.querySelector<HTMLElement>('[data-evidence-section="business-handoff"] > summary');
          if (el) revealWorkspaceElement(el);
        }
        break;
      }
      case 'recent-refresh':
      case 'recent-add':
      case 'recent-backup':
      case 'recent-prepare-open':
      case 'recent-prepare-delete':
      case 'recent-prepare-clear':
      case 'recent-execute':
      case 'recent-cancel':
        expandedEvidenceSections.add('recent-projects');recentProjects.action(action,target.dataset.recentGeneration,target.dataset.recentId);break;
      case 'show-project-templates': {
        expandedEvidenceSections.add('project-templates');render();
        const summary=document.querySelector<HTMLElement>('[data-evidence-section="project-templates"] > summary');if(summary)revealWorkspaceElement(summary);break;
      }
      case 'customer-view': {
        const view=target.dataset.customerView;if(workflow.pendingCalculation||view!=='full'&&view!=='compact')break;
        if(view!==workflow.customerView){workflow.customerView=view;workflow.customerReviewed=false;render();}
        [...document.querySelectorAll<HTMLElement>('[data-action="customer-view"]')].find(e=>e.dataset.customerView===view)?.focus({preventScroll:true});break;
      }
      case 'show-onboarding':if(!workflow.pendingCalculation)onboarding.open(target);break;
      case 'close-onboarding':onboarding.dismiss();break;
      case 'onboarding-next':onboarding.move('next');break;
      case 'onboarding-back':onboarding.move('back');break;
      case 'locate-input-review': {
        if(workflow.pendingCalculation)break;
        const issue=inputReviews(currentProject(),state.fxRows).find(issue=>issue.key===target.dataset.reviewKey);
        const element=issue?inputReviewElement(issue):null;
        if(element){mobileSettings.route(element,target);revealWorkspaceElement(element);}break;
      }
      case 'show-mobile-settings':
        if(!mobileSettings.open(target)){expandedEvidenceSections.add('advanced-settings');collapsedSections.delete('advanced-settings');render();focusInputSection('items');}break;
      case 'close-mobile-settings':
        if(!workflow.pendingCalculation)mobileSettings.dismiss();break;
      case 'show-calculation-learning': {
        expandedEvidenceSections.add('calculation-learning');render();
        const summary=document.querySelector<HTMLElement>('[data-evidence-section="calculation-learning"] > summary');if(summary)revealWorkspaceElement(summary);break;
      }
      case 'learning-target':
        mobileSettings.dismiss(false);
        if(state.error===null)focusLearningTarget(state.result,target.dataset.learningKind,target.dataset.learningId);break;
      case 'show-field-help':
        event.preventDefault();fieldHelp.open(target.dataset.helpTopic,target.dataset.helpAnchor);break;
      case 'close-field-help':fieldHelp.dismiss();break;
      case 'show-quick-costs': {
        mobileSettings.dismiss(false);
        expandedEvidenceSections.add('quick-costs');render();
        const select=document.querySelector<HTMLElement>('[data-quick-cost-field="choose"]');if(select)revealWorkspaceElement(select);break;
      }
      case 'toggle-file-menu':
        event.preventDefault();
        if(expandedEvidenceSections.has('file-menu'))expandedEvidenceSections.delete('file-menu');else expandedEvidenceSections.add('file-menu');
        render();break;
      case 'mode-beginner':
      case 'mode-professional':
        mobileSettings.dismiss(false);
        workflow.workspaceMode=action==='mode-professional'?'professional':'beginner';
        for(const section of ['advanced-settings','full-results','workspace-help','business-handoff']) {
          if(workflow.workspaceMode==='professional'){expandedEvidenceSections.add(section);collapsedSections.delete(section);}
          else{expandedEvidenceSections.delete(section);collapsedSections.add(section);}
        }
        if(!saveWorkspaceMode(workflow.workspaceMode)){state.status='本次模式切换有效；浏览器存储不可用，刷新后会回到标准视图';state.statusLevel='warn';}
        render();break;
      case 'show-full-results': {
        mobileSettings.dismiss(false);
        expandedEvidenceSections.add('full-results');render();
        const summary=document.querySelector<HTMLElement>('[data-evidence-section="full-results"] > summary');if(summary)revealWorkspaceElement(summary);
        break;
      }
      case 'show-cost-settings':
        expandedEvidenceSections.add('advanced-settings');collapsedSections.delete('advanced-settings');render();mobileSettings.open(target);focusInputSection('items');break;
      case 'locate-workspace-issue': {
        const index=Number(target.dataset.issueIndex);
        const issue=state.error!==null&&Number.isInteger(index)?workspaceIssues(currentProject(),state.fxRows)[index]:undefined;
        if(issue){mobileSettings.route(workspaceIssueElement(issue),target);focusWorkspaceIssue(issue);}break;
      }
      case 'pair-review-example':
      case 'pair-review-enable':
      case 'pair-review-start':
      case 'pair-review-edit':
      case 'pair-review-submit':
      case 'pair-review-discard':
      case 'pair-review-confirm':
      case 'pair-review-remove':
      case 'pair-review-next':
      case 'pair-review-prev':
      case 'pair-copy-prepare':
      case 'pair-copy-save':
      case 'pair-copy-discard':
      case 'pair-editor-start':
      case 'pair-editor-facts':
      case 'pair-editor-submit':
      case 'pair-editor-discard':
      case 'pair-confirm-selection':
      case 'pair-new':
      case 'pair-capture':
      case 'pair-add-references':
      case 'pair-remove-selection':
      case 'pair-clear':
      case 'pair-save':
        expandedEvidenceSections.add('container-cost-pair');containerPair.action(action,target.dataset);break;
      case 'pair-open':containerPair.cancelReads();document.querySelector<HTMLInputElement>('#pair-file-input')?.click();break;
      case 'bill-new':
      case 'bill-example':
      case 'bill-clear':
      case 'bill-save':
      case 'bill-rebind':
      case 'bill-schema':
      case 'bill-empty-template':
      case 'bill-example-template':
      case 'bill-add-line':
      case 'bill-remove-line':
      case 'bill-add-tier':
      case 'bill-remove-tier':
      case 'bill-clean-mode':
      case 'bill-confirm-source':
      case 'bill-confirm-reference':
      case 'bill-clear-reference':
        expandedEvidenceSections.add('container-bill');containerBill.action(action,target.dataset);break;
      case 'bill-open':document.querySelector<HTMLInputElement>('#bill-file-input')?.click();break;
      case 'inspect-recovery':
        document.querySelector<HTMLInputElement>('#recovery-review-input')?.click();
        break;
      case 'clear-recovery-review':
        workflow.recoveryReviewEpoch++; workflow.recoveryReview = null; workflow.recoveryReviewError = null; workflow.recoveryReviewBusy = false; render();
        break;
      case 'locate-input': {
        const section = target.dataset.inputSection;
        const valid = workflow.inputLocations.find(key => key === section);
        if(valid){mobileSettings.route(inputSectionElement(valid),target);if(focusInputSection(valid))collapsedSections.delete(valid);}
        break;
      }
      case 'settlement-enable-funding':
        if (workflow.settlementPlan?.version === '1.0') {
          workflow.settlementPlan.version = '1.1'; workflow.settlementPlan.funding = newFundingAssumption();
          workflow.settlementEpoch++; render();
        }
        break;
      case 'settlement-enable-ledger':
        if (workflow.settlementPlan) {
          try { workflow.settlementPlan = enableFundingLedger(workflow.settlementPlan); workflow.settlementEpoch++; state.status = '已升级付款计划1.2；保留原输入，请重新确认资金测算范围'; state.statusLevel = 'warn'; render(); }
          catch (error) { showFileError(error); }
        }
        break;
      case 'settlement-enable-rounding':
        if(workflow.settlementPlan){try{workflow.settlementPlan=enableFundingRounding(workflow.settlementPlan);workflow.settlementEpoch++;state.status='已升级付款计划1.4；请重新确认资金范围与金额舍入依据';state.statusLevel='warn';render();}catch(error){showFileError(error);}}
        break;
      case 'settlement-enable-periods':
        if(workflow.settlementPlan){try{workflow.settlementPlan=enableFundingPeriods(workflow.settlementPlan);workflow.settlementEpoch++;state.status='已升级付款计划1.5；请重新核对资金、舍入与明确期间边界';state.statusLevel='warn';render();}catch(error){showFileError(error);}}
        break;
      case 'settlement-add-period':
      case 'settlement-remove-period': {
        if(workflow.settlementPlan?.version==='1.5'){
          const f=workflow.settlementPlan.funding!,rows=f.period_schedule!.periods;
          if(action==='settlement-add-period'&&rows.length<100){let id=1;while(rows.some(row=>row.id===`period-${id}`))id++;rows.push({id:`period-${id}`,start_date:'',end_date:'',reference:''});}
          else if(action==='settlement-remove-period'){const index=Number(target.dataset.settlementIndex);if(Number.isInteger(index)&&index>=0&&index<rows.length)rows.splice(index,1);}
          f.period_schedule!.periods_confirmed=false;workflow.settlementEpoch++;render();
        }break;
      }
      case 'settlement-enable-rates':
        if(workflow.settlementPlan){try{workflow.settlementPlan=enableFundingRates(workflow.settlementPlan);workflow.settlementEpoch++;state.status='已升级付款计划1.3；请重新确认利率及资金测算范围';state.statusLevel='warn';render();}catch(error){showFileError(error);}}
        break;
      case 'settlement-add-rate-event': {
        if((workflow.settlementPlan?.version==='1.3'||workflow.settlementPlan?.version==='1.4'||workflow.settlementPlan?.version==='1.5')){const rows=workflow.settlementPlan.funding!.rate_events!;if(rows.length<100){let id=1;while(rows.some(row=>row.id===`rate-${id}`))id++;rows.push(newFundingRateEvent(`rate-${id}`));if(workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;if(workflow.settlementPlan.version==='1.5')workflow.settlementPlan.funding!.period_schedule!.periods_confirmed=false;workflow.settlementEpoch++;render();}}
        break;
      }
      case 'settlement-remove-rate-event': {
        const index=Number(target.dataset.settlementIndex),rows=(workflow.settlementPlan?.version==='1.3'||workflow.settlementPlan?.version==='1.4'||workflow.settlementPlan?.version==='1.5')?workflow.settlementPlan.funding?.rate_events:null;
        if(rows&&Number.isInteger(index)&&index>=0&&index<rows.length){rows.splice(index,1);if(workflow.settlementPlan?.version==='1.4'||workflow.settlementPlan?.version==='1.5')workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;if(workflow.settlementPlan?.version==='1.5')workflow.settlementPlan.funding!.period_schedule!.periods_confirmed=false;workflow.settlementEpoch++;render();}break;
      }
      case 'settlement-add-funding-event': {
        if (workflow.settlementPlan && ['1.2','1.3','1.4','1.5'].includes(workflow.settlementPlan.version)) {
          const rows = workflow.settlementPlan.funding!.events!;
          if (rows.length < 100) { let id=1; while(rows.some(row=>row.id===`funding-${id}`))id++; rows.push(newFundingPrincipalEvent(`funding-${id}`)); if(workflow.settlementPlan.version==='1.4'||workflow.settlementPlan.version==='1.5')workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;if(workflow.settlementPlan.version==='1.5')workflow.settlementPlan.funding!.period_schedule!.periods_confirmed=false; workflow.settlementEpoch++; render(); }
        }
        break;
      }
      case 'settlement-remove-funding-event': {
        const index=Number(target.dataset.settlementIndex),rows=(['1.2','1.3','1.4','1.5'].includes(workflow.settlementPlan?.version??''))?workflow.settlementPlan?.funding?.events:null;
        if(rows&&Number.isInteger(index)&&index>=0&&index<rows.length){rows.splice(index,1);if(workflow.settlementPlan?.version==='1.4'||workflow.settlementPlan?.version==='1.5')workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;if(workflow.settlementPlan?.version==='1.5')workflow.settlementPlan.funding!.period_schedule!.periods_confirmed=false;workflow.settlementEpoch++;render();}
        break;
      }
      case 'settlement-create':
      case 'settlement-rebind':
        try {
          const binding = settlementBinding(currentProject());
          if (action === 'settlement-rebind' && workflow.settlementPlan){workflow.settlementPlan.binding=binding;if(workflow.settlementPlan.version==='1.5'){workflow.settlementPlan.funding!.status='UNCONFIRMED';workflow.settlementPlan.funding!.rounding!.status='UNCONFIRMED';workflow.settlementPlan.funding!.rounding!.intervals_confirmed=false;workflow.settlementPlan.funding!.period_schedule!.periods_confirmed=false;}}
          else workflow.settlementPlan = newSettlementPlan(binding);
          workflow.settlementEpoch++; expandedEvidenceSections.add('settlement'); render();
        } catch (error) { showFileError(error); }
        break;
      case 'settlement-add-payment':
      case 'settlement-add-fee': {
        if (workflow.settlementPlan) {
          const rows = action === 'settlement-add-payment' ? workflow.settlementPlan.payments : workflow.settlementPlan.bank_fees;
          if (rows.length < 100) {
            const prefix = action === 'settlement-add-payment' ? 'payment' : 'fee';
            let id = 1; while (rows.some(row => row.id === `${prefix}-${id}`)) id++;
            if (action === 'settlement-add-payment') workflow.settlementPlan.payments.push(newPaymentEntry(`${prefix}-${id}`));
            else workflow.settlementPlan.bank_fees.push(newBankFeeEntry(`${prefix}-${id}`));
          }
          workflow.settlementEpoch++; render();
        }
        break;
      }
      case 'settlement-remove-payment':
      case 'settlement-remove-fee': {
        const index = Number(target.dataset.settlementIndex);
        const rows = action === 'settlement-remove-payment' ? workflow.settlementPlan?.payments : workflow.settlementPlan?.bank_fees;
        if (rows && Number.isInteger(index) && index >= 0 && index < rows.length) { rows.splice(index, 1); workflow.settlementEpoch++; render(); }
        break;
      }
      case 'settlement-save': void saveSettlement(); break;
      case 'settlement-open': document.querySelector<HTMLInputElement>('#settlement-file-input')?.click(); break;
      case 'download-project-template': void exportProjectResource(target.dataset.templateId); break;
      case 'download-funding-example': void exportProjectResource(undefined,undefined,target.dataset.exampleKind ?? ''); break;
      case 'download-rounding-example': void exportProjectResource(undefined,undefined,target.dataset.roundingKind ?? '','rounding'); break;
      case 'download-period-example': void exportProjectResource(undefined,undefined,target.dataset.periodKind ?? '','period'); break;
      case 'download-project-schema': void exportProjectResource(undefined,target.dataset.schemaKind); break;
      case 'preview-customer-quote':
        expandedEvidenceSections.add('business-handoff');
        collapsedSections.delete('business-handoff');
        expandedEvidenceSections.add('customer-quote'); render();
        document.querySelector('[data-evidence-section="customer-quote"]')?.scrollIntoView({ block: 'start' });
        break;
      case 'export-customer-quote': void exportCustomerQuote(); break;
      case 'export-bilingual-summary': void exportCustomerQuote(true); break;
      case 'export-customer-xlsx': void exportWorkbook(true); break;
      case 'export-customer-pdf': void exportCustomerPdf(); break;
      case 'export-internal-xlsx': void exportWorkbook(false); break;
      case 'add-transport-segment': addTransportSegment(); commit(); break;
      case 'enable-transport-links':
        try{state.project=enableTransportCostLinks(state.project);state.status='已显式启用项目0.9；请明确本方案核对范围，旧工具将拒绝读取';state.statusLevel='warn';commit();}catch{state.status='无法启用：旧同名扩展须先保留并核对，未覆盖原输入';state.statusLevel='error';render();}break;
      case 'remove-transport-link':{const input=state.project.schema_version==='0.9'?state.project.term_scenarios?.[state.project.incoterm]?.transport_cost_links:undefined;if(input){input.target_cost_ids=input.target_cost_ids.filter(id=>id!==target.dataset.linkCost);input.links=input.links.filter(l=>l.cost_id!==target.dataset.linkCost);}commit();break;}
      case 'clear-transport-links':{if(state.project.schema_version==='0.9'){const record=state.project.term_scenarios?.[state.project.incoterm];if(record)delete record.transport_cost_links;}commit();break;}
      case 'add-transport-resolution':{const input=state.project.schema_version==='0.9'?state.project.term_scenarios?.[state.project.incoterm]?.transport_cost_links:undefined;if(input){const rows=input.overlap_resolutions??=[];if(rows.length<100)rows.push({cost_ids:['',''],basis:'EXISTING_CONTAINMENT',note:''});}commit();break;}
      case 'remove-transport-resolution':{const rows=state.project.schema_version==='0.9'?state.project.term_scenarios?.[state.project.incoterm]?.transport_cost_links?.overlap_resolutions:undefined;const i=Number(target.dataset.overlapIndex);if(rows&&Number.isInteger(i)&&i>=0&&i<rows.length)rows.splice(i,1);commit();break;}
      case 'remove-transport-segment': {
        const record = state.project.term_scenarios?.[state.project.incoterm]; const plan = record?.transport;
        const index = Number(target.dataset.segmentIndex);
        if (plan && Number.isInteger(index) && index >= 0 && index < plan.segments.length) {
          plan.segments.splice(index, 1); invalidateEvidence(plan.evidence); invalidateEvidence(record?.insurance?.evidence);
        }
        commit(); break;
      }
      case 'clear-transport-plan': {
        const record = state.project.term_scenarios?.[state.project.incoterm];
        if (record) { delete record.transport; invalidateEvidence(record.insurance?.evidence); }
        commit(); break;
      }
      case 'create-insurance-plan': {
        const record = (state.project.term_scenarios ??= {})[state.project.incoterm] ??= {};
        record.insurance ??= emptyInsurancePlan((record.quote ?? state.project.quote).currency);
        commit(); break;
      }
      case 'clear-insurance-plan': {
        const record = state.project.term_scenarios?.[state.project.incoterm]; if (record) delete record.insurance;
        commit(); break;
      }
      case 'add-container-preset': {
        const before = state.project.items.length;
        addPresetItem(target.dataset.preset ?? '');
        if (state.project.items.length > before) state.project.items[state.project.items.length - 1]!.applicable_incoterms = [state.project.incoterm];
        commit(); break;
      }
      case 'remove-contract-override': {
        if (target.dataset.contractCost) onContractField(target.dataset.contractCost, 'responsibility', 'DEFAULT');
        commit();
        break;
      }
      case 'clear-contract-quote': {
        const record = state.project.term_scenarios?.[state.project.incoterm];
        if (record) { delete record.quote; delete record.quote_evidence; }
        commit();
        break;
      }
      case 'add-custom':
        addCustomItem();
        commit();
        break;
      case 'remove-item': {
        const costId = target.dataset.item;
        if (costId !== undefined) removeItem(costId);
        commit();
        break;
      }
      case 'add-tier': {
        const costId = target.dataset.item;
        const item = costId === undefined ? undefined : state.project.items.find((c) => c.cost_id === costId);
        if (item !== undefined) addTier(item);
        commit();
        break;
      }
      case 'remove-tier': {
        const costId = target.dataset.item;
        const index = Number(target.dataset.tierIndex ?? '-1');
        const item = costId === undefined ? undefined : state.project.items.find((c) => c.cost_id === costId);
        if (item !== undefined && index >= 0) removeTier(item, index);
        commit();
        break;
      }
      case 'add-fx':
        addFxRow();
        commit();
        break;
      case 'remove-fx': {
        const rowId = target.dataset.fx;
        if (rowId !== undefined) state.fxRows = state.fxRows.filter((row) => row.row_id !== rowId);
        commit();
        break;
      }
      case 'add-hs':
        addHsEntry();
        commit();
        break;
      case 'remove-hs': {
        const index = Number(target.dataset.hs ?? '-1');
        const table = ensureHsTable(state.project);
        if (index >= 0) table.entries.splice(index, 1);
        commit();
        break;
      }
      case 'save':
        void saveProject();
        break;
      case 'export-report':
        void exportReport();
        break;
      case 'open':
        document.querySelector<HTMLInputElement>('#file-input')?.click();
        break;
      case 'new':
        newProject();
        break;
      case 'new-china-import':
        newProject('china-sample');
        break;
      case 'new-china-blank':
        newProject('china-blank');
        break;
      case 'new-china-export':
        loadCaseStudy('cn-export-cif-rebate');
        break;
      default:
        break;
    }
  });
}

function initializeAppState(): void {
  state = initialState();
  workbenchState.bind(state, 'app');
  workflow.stateInitialized = true;
  resetHistoryBaseline();
}
export function start(): void {
  runUi('STARTUP',startApplication);
}
function startApplication(): void {
  if (!workflow.stateInitialized) initializeAppState();
  containerBill.loadLocal();
  containerPair.loadLocal();
  bind();
  recompute(workflow.draftFailure === null);
  if (workflow.draftFailure !== null) {
    state.status = workflow.draftFailure;
    state.statusLevel = 'warn';
  } else if (workflow.restoredFromDraft) {
    state.status = `已恢复草稿 · ${state.status}`;
  }
  render();
  if(!workflow.recoveryStage)onboarding.start(workflow.draftFailure===null&&!workflow.restoredFromDraft&&workflow.workspaceMode==='beginner');
}
