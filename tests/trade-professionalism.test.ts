import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { INCOTERMS } from '../src/domain/enums';
import { INCOTERMS_2020_MATRIX } from '../src/domain/incoterms-matrix';
import { chinaImportSampleProjectFile, sampleProjectFile } from '../src/data/sample-project';
import { toScenario, toScenarios, toTrade } from '../src/data/project-file';
import { internalWorkbook } from '../src/data/workbook-snapshot';
import { serializeWorkbook } from '../src/data/xlsx-file';
import { analyze } from '../src/engine/analyze';
import { compare, scenarioWithDerivedInclusions } from '../src/engine/compare';
import { computeTradeMetrics } from '../src/engine/trade-metrics';
import { reviewIncotermCompliance } from '../src/engine/compliance-review';
import { createProjectReport } from '../src/ui/project-report';
import { projectCustomerQuote } from '../src/data/customer-quote';
import { emptyCustomerQuoteFields } from '../src/domain/customer-quote';
import { createCustomerQuoteDocument } from '../src/ui/customer-quote';
import { createCustomerWorkbook } from '../src/ui/workbook-export';
import { actualQuotesProject } from './fixtures/actual-quotes';
import { renderOutputColumn } from '../src/ui/views-output';
import { renderWorkspaceSummary } from '../src/ui/workspace';

describe('外贸财务比率与单位经济指标引擎', () => {
  it('按精确十进制计算单位落地成本、毛利率、加成率、保本报价与综合税负率', () => {
    const project = sampleProjectFile();
    const trade = toTrade(project);
    const scenario = scenarioWithDerivedInclusions(toScenario(project), trade);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const metrics = computeTradeMetrics(result, project.goods.quantity, project.goods.unit);

    expect(metrics.quantity?.toFixed()).toBe(String(project.goods.quantity));
    expect(metrics.unit_buyer_landed_with_tax?.toFixed(6)).toBe(
      result.buyer.landed_cost_with_tax.div(project.goods.quantity).toDecimalPlaces(6).toFixed(6),
    );
    expect(metrics.unit_buyer_landed_ex_deductible?.toFixed(6)).toBe(
      result.buyer.landed_cost_ex_deductible.div(project.goods.quantity).toDecimalPlaces(6).toFixed(6),
    );
    expect(metrics.gross_margin_rate?.toFixed(6)).toBe(
      result.seller.margin!.div(result.seller.revenue).toDecimalPlaces(6).toFixed(6),
    );
    expect(metrics.markup_rate).not.toBeNull();
    expect(metrics.breakeven_quote_ex_rebate?.toFixed(6)).toBe(
      result.seller.goods_cost!.plus(result.seller.cost_total).toDecimalPlaces(6).toFixed(6),
    );
    expect(metrics.effective_import_tax_rate?.toFixed(6)).toBe(
      metrics.import_tax_total.div(result.dutiable_value.value).toDecimalPlaces(6).toFixed(6),
    );
    expect(metrics.buyer_tax_share).not.toBeNull();
  });

  it('采购成本未知或报价为零时返回 null，不补零或伪造比率', () => {
    const project = chinaImportSampleProjectFile();
    project.goods.seller_goods_cost.amount = '';
    const trade = toTrade(project);
    const scenario = scenarioWithDerivedInclusions(toScenario(project), trade);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const metrics = computeTradeMetrics(result, project.goods.quantity, project.goods.unit);

    expect(metrics.unit_seller_margin).toBeNull();
    expect(metrics.gross_margin_rate).toBeNull();
    expect(metrics.gross_margin_rate_ex_rebate).toBeNull();
    expect(metrics.markup_rate).toBeNull();
    expect(metrics.breakeven_quote_ex_rebate).toBeNull();
    expect(metrics.breakeven_quote_with_rebate).toBeNull();
    // 买方与进口税负指标仍正常可用
    expect(metrics.unit_buyer_landed_with_tax).not.toBeNull();
    expect(metrics.effective_import_tax_rate).not.toBeNull();
  });

  it('DDP 模式下卖方承担进口税，买方实付税负占比为 0，综合进口税负率仍反映实际税负', () => {
    const project = chinaImportSampleProjectFile();
    project.incoterm = 'DDP';
    const trade = toTrade(project);
    const scenario = scenarioWithDerivedInclusions(toScenario(project), trade);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const metrics = computeTradeMetrics(result, project.goods.quantity, project.goods.unit);

    expect(metrics.import_tax_total.gt(0)).toBe(true);
    expect(metrics.effective_import_tax_rate!.gt(0)).toBe(true);
    expect(metrics.buyer_tax_share?.isZero()).toBe(true);
  });
});

describe('Incoterms® 2020 官方义务矩阵与合规核查', () => {
  it('覆盖全部 11 个术语且海运专用 4 术语均标记集装箱替代建议', () => {
    for (const term of INCOTERMS) {
      const profile = INCOTERMS_2020_MATRIX[term];
      expect(profile.incoterm).toBe(term);
      expect(profile.delivery_obligation.length).toBeGreaterThan(5);
      if (['FAS', 'FOB', 'CFR', 'CIF'].includes(term)) {
        expect(profile.mode_scope).toBe('SEA_AND_INLAND_WATERWAY');
        expect(profile.container_suitable).toBe(false);
        expect(profile.container_alternative).not.toBeNull();
      } else {
        expect(profile.mode_scope).toBe('ANY');
        expect(profile.container_suitable).toBe(true);
        expect(profile.container_alternative).toBeNull();
      }
    }
  });

  it('集装箱货使用 CIF / FOB 时触发 ICC 2020 误用告警并建议改用 CIP / FCA', () => {
    const project = chinaImportSampleProjectFile();
    project.incoterm = 'CIF';
    project.facts = { ...project.facts, loading_mode: 'FCL' };
    const trade = toTrade(project);
    const scenario = scenarioWithDerivedInclusions(toScenario(project), trade);
    const result = analyze({ trade, scenario, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const review = reviewIncotermCompliance({ trade, scenario, result, taxProfile: project.tax_profile });

    const misuse = review.advisories.find((a) => a.id === 'CONTAINER_SEA_RULE_MISUSE');
    expect(misuse?.level).toBe('WARN');
    expect(misuse?.recommendation).toContain('CIP');
    expect(review.advisories.some((a) => a.id === 'COST_RISK_SEPARATION')).toBe(true);
    expect(review.advisories.some((a) => a.id === 'CIF_MINIMUM_COVER')).toBe(true);
  });

  it('中国一般贸易进口下 DDP 触发进口主体与 VAT 抵扣合规告警；EXW 触发出口清关告警', () => {
    const ddpProject = chinaImportSampleProjectFile();
    ddpProject.incoterm = 'DDP';
    ddpProject.tax_profile.import.vatDeductibleForBuyer = true;
    const ddpTrade = toTrade(ddpProject);
    const ddpScenario = scenarioWithDerivedInclusions(toScenario(ddpProject), ddpTrade);
    const ddpResult = analyze({ trade: ddpTrade, scenario: ddpScenario, taxProfile: ddpProject.tax_profile, fxBooks: ddpProject.fx_books });
    const ddpReview = reviewIncotermCompliance({ trade: ddpTrade, scenario: ddpScenario, result: ddpResult, taxProfile: ddpProject.tax_profile });
    expect(ddpReview.advisories.some((a) => a.id === 'DDP_IMPORT_ENTITY_AND_VAT' && a.detail.includes('抵扣凭证'))).toBe(true);

    const exwProject = sampleProjectFile();
    exwProject.incoterm = 'EXW';
    const exwTrade = toTrade(exwProject);
    const exwScenario = scenarioWithDerivedInclusions(toScenario(exwProject), exwTrade);
    const exwResult = analyze({ trade: exwTrade, scenario: exwScenario, taxProfile: exwProject.tax_profile, fxBooks: exwProject.fx_books });
    const exwReview = reviewIncotermCompliance({ trade: exwTrade, scenario: exwScenario, result: exwResult, taxProfile: exwProject.tax_profile });
    expect(exwReview.advisories.some((a) => a.id === 'EXW_EXPORT_CLEARANCE_RISK')).toBe(true);
  });
});

describe('专业指标与合规矩阵在 UI、内部报告与 Excel 中的透出及客户隔离', () => {
  it('摘要卡片、完整详览与离线内部 HTML 报告均展示财务比率、单位成本与合规核查', () => {
    const project = chinaImportSampleProjectFile();
    project.facts = { ...project.facts, loading_mode: 'FCL' };
    const trade = toTrade(project);
    const template = toScenario(project);
    const result = analyze({ trade, scenario: scenarioWithDerivedInclusions(template, trade), taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const comparison = compare({ trade, template, scenarios: toScenarios(project), anchor: project.anchor, taxProfile: project.tax_profile, fxBooks: project.fx_books });
    const compliance = reviewIncotermCompliance({ trade, scenario: template, result, taxProfile: project.tax_profile });

    const summaryHtml = renderWorkspaceSummary({ project, result, comparison, error: null, issues: [], calculatedAt: '10:00:00', mode: 'beginner' });
    expect(summaryHtml).toContain('单位落地（含税）');
    expect(summaryHtml).toContain('综合进口税负率');

    const outputHtml = renderOutputColumn({ result, comparison, error: null, quantity: project.goods.quantity, unit: project.goods.unit, compliance });
    expect(outputHtml).toContain('data-report-section="financial-metrics"');
    expect(outputHtml).toContain('data-report-section="incoterm-compliance"');
    expect(outputHtml).toContain('CONTAINER_SEA_RULE_MISUSE');
    expect(outputHtml).toContain('毛利率');

    const reportHtml = createProjectReport(project, '2026-12-08T00:00:00Z');
    expect(reportHtml).toContain('财务比率与单位经济指标');
    expect(reportHtml).toContain('Incoterms® 2020 义务对照与专业合规核查');
  });

  it('内部 Excel 保持 6 张工作表与原列序，同时导出财务比率与合规核查；客户报价文件严格隔离', () => {
    const project = actualQuotesProject();
    project.incoterm = 'CIF';
    project.facts = { ...project.facts, loading_mode: 'FCL' };

    const workbook = internalWorkbook(project, '2026-12-08T00:00:00Z');
    expect(workbook.sheets).toHaveLength(6);
    expect(workbook.sheets[0]!.rows.some((r) => r[0]?.value === '摘要分组 · 财务比率与单位经济指标')).toBe(true);
    expect(workbook.sheets[0]!.rows.some((r) => r[0]?.value.includes('集装箱货物使用 CIF'))).toBe(true);
    expect(workbook.sheets[1]!.headers.slice(-4)).toEqual([
      '卖方毛利率(%)',
      '单位落地成本（含税）',
      '单位落地成本（抵扣后）',
      '综合进口税负率(%)',
    ]);
    const internalXml = Object.values(unzipSync(serializeWorkbook(workbook))).map((b) => strFromU8(b)).join('\n');
    expect(internalXml).not.toMatch(/<f[ >]/);

    // 客户报价单（HTML + Excel）绝不泄露内部毛利率、保本报价或内部财务摘要
    const quote = projectCustomerQuote(project, emptyCustomerQuoteFields());
    const customerHtml = createCustomerQuoteDocument(quote, '2026-12-08T00:00:00Z');
    const customerXlsx = Object.values(unzipSync(createCustomerWorkbook(quote, '2026-12-08T00:00:00Z'))).map((b) => strFromU8(b)).join('\n');
    for (const content of [customerHtml, customerXlsx]) {
      expect(content).not.toContain('财务比率与单位经济指标');
      expect(content).not.toContain('卖方毛利率');
      expect(content).not.toContain('保本报价');
    }
  });
});
