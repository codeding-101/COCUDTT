# 系统架构说明（Architecture）

COCUDTT（`trade-cost-engine`）是一套面向外贸报价与进口成本核算的**零后端、纯前端本地测算系统**。所有交易录入、规则推理、税费计算、文档导出与草稿恢复均在浏览器本机完成，不依赖外部接口或云端存储。

## 分层架构

```mermaid
flowchart TD
  UI["src/ui · 工作台与交互层<br/>app.ts / workspace.ts / views-output.ts / file-io.ts / app-draft.ts"]
  DATA["src/data · 数据契约与隔离投影层<br/>project-validation.ts / customer-quote.ts / customer-pdf.ts / workbook-snapshot.ts"]
  ENGINE["src/engine · 纯函数计算与合规模型<br/>evaluate.ts / compare.ts / trade-metrics.ts / compliance-review.ts"]
  DOMAIN["src/domain · 贸易领域模型与规则<br/>types.ts / incoterms.ts / incoterms-matrix.ts / fee-catalog.ts"]

  UI --> DATA
  UI --> ENGINE
  DATA --> DOMAIN
  DATA --> ENGINE
  ENGINE --> DOMAIN
```

## 目录职责

| 目录 | 核心职责 | 代表模块 |
|---|---|---|
| `src/domain/` | 领域类型、错误/告警编码、Incoterms® 2020 11 术语成本/风险边界与 A2–A9/B2–B9 义务矩阵、费用目录 | `types.ts`, `incoterms.ts`, `incoterms-matrix.ts`, `fee-catalog.ts` |
| `src/engine/` | 无副作用纯函数引擎：费用承担解析、多币种精确计价、中国一般贸易进口税基与税款核算、11 术语对比、单位经济与盈亏平衡、合规提醒、客户还盘反推与双因素热力矩阵、多品目分摊计税、测算 vs 实付偏差归因、CIF/CIP 110% 循环保费精确求解 | `evaluate.ts`, `compare.ts`, `trade-metrics.ts`, `compliance-review.ts`, `negotiation.ts`, `multi-sku.ts`, `variance-review.ts`, `insurance-calc.ts` |
| `src/data/` | 严格 JSON 校验（防原型污染/超限/坏数字）、多版本项目兼容（0.1–0.9）、付款/资金计划（1.0–1.5）、客户公开字段白名单投影、原生 `.xlsx` 与可检索 PDF 生成 | `project-validation.ts`, `customer-quote.ts`, `customer-pdf.ts`, `workbook-snapshot.ts`, `xlsx.ts` |
| `src/ui/` | 新手/专业双模式工作台、运行时状态所有权协调、表单交互与错误定位、文件读写与草稿/异常恢复、内部 HTML 报告生成 | `app.ts`, `workspace.ts`, `views-output.ts`, `file-io.ts`, `app-draft.ts`, `project-report.ts`, `workbench-state.ts` |
| `tools/` | 单文件离线打包、Schema/模板目录生成、静态字段/错误码审计、设计手算夹具校验、文档链接一致性检查 | `build-single.mjs`, `audit.mjs`, `check-workbench-owner.mjs`, `check-capability-evidence.mjs` |

## 核心工程与财务不变量

1. **高精度数值计算**：金额、税率与汇率运算统一使用 `decimal.js`（及独立组件中的精确有理数 / `BigInt`），避免 IEEE-754 二进制浮点误差。
2. **未知不补零（Unknown ≠ 0）**：缺失费用、未确认汇率、未支持税制或未填写关键参数保持 `null` 并生成待办项，不默认补零，也不让未达标方案冒充确定最优解。
3. **内外数据严格隔离**：客户导出（HTML / `.xlsx` / `.pdf`）通过 `src/data/customer-quote.ts` 显式白名单逐字段重建，不复制内部项目对象，严禁泄漏进货成本、利润率、资金假设、合规内部提示或待办元数据。
4. **运行时状态所有权收敛**：核心工作台状态通过 `src/ui/workbench-state.ts` 显式登记绑定，并由 `tools/check-workbench-owner.mjs` 约束参与者边界与模块级状态，确保多面板交互、跨标签存储事件与异常恢复的可预测性。
5. **交互与校验一致性**：`tools/audit.mjs` 静态核对所有 `data-*-field`、`data-action`、`data-path`、`EngineErrorCode` 与 `WarningCode`，防止出现死按钮、未处理字段或未发出的告警码。

## 双轨构建管线

本项目在 `vite.config.ts` 中维护两条面向不同分发场景的构建轨道：

| 构建命令 | Vite 模式 | 输出形态 | 典型用途 |
|---|---|---|---|
| `npm run build` | 默认 ESM 模式 | `dist/` 多分包产物，将 `pdf-lib`、`@pdf-lib/fontkit` 及 1.89 MB 离线中文字体拆分为异步懒加载块（`customer-pdf-*.js`），首屏核心包体积压缩约 85% | 在线 Web 托管（如 GitHub Pages / 内网静态站点） |
| `npm run build:single` | `--mode single` | IIFE 内联构建后经 `tools/build-single.mjs` 封装为根目录单文件 `trade-cost-engine.html` | 无网络环境双击 `file://` 直接离线运行与归档交付 |

两条轨道共享同一套源码、校验逻辑与单元测试；CI 会同时验证两轨构建与跟踪产物一致性。
