# 贡献指南（Contributing）

欢迎为 COCUDTT（`trade-cost-engine`）提交缺陷修复、文档完善、易用性优化或合规规则改进。为保证外贸核算口径的严谨性与离线交付物的可靠性，请在提交变更前阅读以下约定。

## 开发环境

建议使用与 CI 一致的 **Node.js 24**：

```bash
npm ci
npm run dev
```

## 编码与财务核算原则

1. **禁止普通浮点做金额运算**：所有金额、单价、汇率、税基与税款计算必须使用 `decimal.js`（或对应模块约定的精确分数结构），不得将金融中间值转回原生 `number` 参与加减乘除。
2. **严守“未知不补零”**：遇到缺失费用、未知汇率、空税率或未支持场景时，必须保留 `null` 与明确待办告警，切勿静默填充 `0`。
3. **严守客户导出白名单隔离**：任何内部成本、利润、毛利率、资金假设、合规内部审查建议或来源证据都**不得**进入 `customer-quote.ts`、`customer-pdf.ts` 及客户版 `.xlsx` / HTML。
4. **避免原生阻塞弹窗**：交互确认统一使用页面内联确认状态与清晰的撤销/取消入口，禁止引入 `window.alert` / `window.confirm` / `window.prompt`。
5. **保持 UI 绑定与状态所有权契约**：
   - 新增或删除界面字段、动作、错误码或告警码后，必须同步通过 `npm run audit`。
   - 修改 `src/ui/app.ts` 或状态持有者时，必须遵守 `tools/check-workbench-owner.mjs` 的参与者与单根绑定约束。

## 提交前必跑检查

请在发起 Pull Request 前在本地完整运行以下检查：

```bash
# 1. 全量 TypeScript 类型检查（包含 src / tests / tools）
npm run typecheck:tools

# 2. UI 字段、动作、错误码与告警码静态审计
npm run audit

# 3. 单元测试与交互闭环回归
npm test

# 4. 设计手算夹具与文档证据链接检查
npm run check:funding-period-design
npm run check:container-review-design
node tools/check-fee-tax-components-design.mjs
node tools/check-fee-tax-attachment-design.mjs
node tools/check-fee-precision-design.mjs
node tools/check-fee-precision-selection-design.mjs
node tools/check-fee-application-design.mjs
node tools/check-fee-envelope-design.mjs
node tools/build-import-walkthrough.mjs --check
node tools/check-capability-evidence.mjs

# 5. 双轨构建与 Schema/模板目录同步
npm run build
npm run build:single
npm run build:catalog
```

若修改了源码，请确保同步提交重建后的 `trade-cost-engine.html`（以及如有变动的 `schemas/`、`templates/`），以便通过 CI 的产物一致性检查。

## Pull Request 建议

- 在 PR 说明中明确列出**变更范围、核算口径影响（如有）与边界限制**。
- 涉及 Incoterms® 2020 条款或中国进口税费规则调整时，请附带可复核的手算用例或单元测试，切勿把真实客户合同、真实报关单或敏感价格表提交到仓库。
