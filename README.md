# COCUDTT · 国际贸易成本与贸易术语方案分析系统

面向外贸与进出口业务人员的**零后端、纯前端本地测算工具**：录入单票交易、合同报价与费用，追踪费用承担依据、买方落地成本、中国一般贸易进口税费、单位经济与盈亏平衡指标，并横向比较 11 种 **Incoterms® 2020** 方案。

**不登录、不上传交易数据。所有计算、项目文件、内部审计报告与客户报价导出均在浏览器本机完成。**

> 本工具仅供学习与内部测算参考，不构成法律、报关或专业贸易建议。实际合同、归类与计税请以 ICC Incoterms® 2020 官方文本及当地海关法规为准。

---

## 快速开始

### 1. 直接使用（无需安装 Node.js）

| 入口 | 说明 |
|---|---|
| [在线演示](https://codeding-101.github.io/COCUDTT/) | 在线体验版（默认新手工作台，可随时切换专业模式，计算仍在本地浏览器执行） |
| 离线单文件 `trade-cost-engine.html` | 下载 [main 源码 ZIP](https://github.com/codeding-101/COCUDTT/archive/refs/heads/main.zip) 解压后双击根目录 `trade-cost-engine.html` 即可在 `file://` 下完全离线运行 |
| [项目说明页](project-introduction.html) | 产品工作流、设计取舍与能力边界说明，可随离线包一同打开 |

**首次使用建议**：载入“中国进口 · 合成示例”查看推导公式与合规提示，再点击“中国进口 · 开始录入”填入自己的交易；按 `Ctrl+S` 保存项目 JSON（浏览器自动草稿不能替代正式备份）。

### 2. 本地开发与双轨构建

建议使用与 CI 一致的 **Node.js 24**：

```bash
git clone https://github.com/codeding-101/COCUDTT.git cocudtt
cd cocudtt
npm ci
npm run dev              # 启动本地开发服务器
npm test                 # 运行单元测试与交互闭环回归
npm run typecheck:tools  # 全量 TypeScript 类型检查（src + tests + tools）
npm run audit            # 静态核对界面字段、动作、错误码与告警码绑定
npm run build            # 在线 ESM 分包构建（PDF 与 1.89 MB 中文字体按需懒加载）
npm run build:single     # 离线单文件构建（更新根目录 trade-cost-engine.html）
npm run build:catalog    # 同步项目 JSON Schema 与预设模板
```

---

## 核心能力

| 能力域 | 核心特性 |
|---|---|
| **Incoterms® 2020 成本与风险引擎** | 覆盖全部 11 种术语、6 种费用计价方式、互斥运价组、合同约定承担方及运输交货点/风险转移点分离建模；支持 11 术语对比表一键切换并重算 |
| **中国一般贸易进口计税** | 独立申报日期、商业汇率与海关汇率分离校验及适用期提醒、支持范围内的完税价格/关税/消费税/进口增值税计算与舍入追踪 |
| **财务与单位经济分析** | 自动计算单位买方落地成本、单件净利、卖方销售毛利率、成本加成率、静态盈亏平衡报价、综合进口有效税负率与税费占比，同步进入工作台、内部 HTML 报告与内部 Excel |
| **谈判底牌与双因素热力矩阵** | 客户还盘压价实时反推净利、盈亏底线、目标毛利所需最小采购/费用压降空间与跨术语报价底线；支持运费 × 汇率 5×5 真实引擎重算热力矩阵 |
| **多商品一票（Multi-SKU）分摊** | 支持单票多 HS 编码显式选择按货值 / 毛重 / 体积分摊共同运保费与港杂费，自动尾差归集并逐品目计算中国一般贸易完税价格、关税、从价消费税、进口增值税与单位落地成本 |
| **实付对账与偏差归因复盘** | 测算基准 vs 实际合同款/运费/保费/港杂滞箱/实缴税额/实际汇率并排对账，严守未知不补零，自动排序主要超支/节约驱动因素 |
| **CIF / CIP 110% 循环保费核对器** | 依据 ICC Incoterms® 2020 A5 规则，精确求解 `CIF = CFR ÷ (1 − k×r)` 循环保费与 110% 投保保额，展示 ICC(C)/(B)/(A) 险别差异并支持显式一键更新保费 |
| **外贸实战与教学沙盘案例库** | 内置 4 套经典脱敏实战案例（集装箱整箱误用 FOB vs FCA、高值精密设备 CIP A 险 vs CIF C 险、DDP 税负与清关障碍、客户压价 6% 谈判沙盘），防误替换一键载入 |
| **Incoterms® 2020 义务矩阵与合规提醒** | 内置 ICC 11 术语 A2–A9 / B2–B9 买卖双方义务对照矩阵与上下文合规引擎（含集装箱误用 FOB/CFR/CIF、C 组风险与费用分离、CIF 险别 C 级 vs CIP 险别 A 级、EXW/DDP 进出口清关障碍等结构化提醒） |
| **工作台易用性与防误保护** | 新手/专业双模式无缝切换、30 步撤销/重做（`Ctrl+Z` / `Ctrl+Y`）、`Ctrl+S` / `Ctrl+O` / `Esc` 快捷键、买方四段成本构成占比条、一键复制内部测算摘要、快捷导航直达全部工作区、千分位一键清理与非阻塞内联防误替换确认 |
| **内外严格隔离交付** | 内部存档支持完整 HTML 报告（同步归档谈判底牌/多品目/实付对账快照）与 6 页原生 `.xlsx` 快照；客户导出（HTML / `.xlsx` / 可检索 `.pdf`）经白名单逐字段重建，严格隔离成本、利润、毛利率、资金假设与合规内部备注 |
| **高级专题模块** | 独立集装箱滞箱/滞港账单（逐日/阶梯审计）、项目+账单配对交接（0.9 / 1.1）、独立税务成分与精度核对工作区、TT/L/C/OA 付款与资金占用单利假设（1.1–1.5）、异常恢复备份检查 |

---

## 架构概览与双轨构建

```mermaid
flowchart LR
  A["交易、报价与人工依据"] --> B["结构与业务校验<br/>src/data"]
  B --> C["费用责任、计价与税费<br/>src/engine + src/domain"]
  C --> D["单位经济、合规矩阵与方案对比"]
  D --> E["工作台与内部审计报告<br/>HTML / XLSX"]
  A --> F["公开字段白名单<br/>customer-quote.ts"]
  F --> G["客户报价草稿<br/>HTML / XLSX / 懒加载 PDF"]
```

- **在线 ESM 构建（`npm run build`）**：将 `pdf-lib`、`@pdf-lib/fontkit` 与 1.89 MB 离线中文字体拆分为异步按需块，首屏 JS 核心包 gzip 体积由 ~2.27 MB 降至 **~334 KB**（缩减约 85%），仅在点击导出客户 PDF 时加载。
- **离线单文件构建（`npm run build:single`）**：使用 Vite `--mode single` 产出全内联 IIFE 并经 `tools/build-single.mjs` 打包为独立 `trade-cost-engine.html`，确保 `file://` 无网络场景零外部依赖可用。
- 更多模块职责、数据不变量与工程约束详见 [docs/architecture.md](docs/architecture.md)。

---

## 原则与能力边界

**稳优先原则**：金额与税费运算使用 `decimal.js`（及独立组件中的精确有理数），严守 **未知不补零**；缺失费用、未确认汇率或超边界税制保持 `null` 并显式列出待办，软件通过检查不等于专业或报关认证。

当前版本**明确不提供**以下能力：
- 不对接实时海空运价、实时牌价汇率或自动 HS 编码商品归类；
- 不声称自动适配全部国家税制、原产地协定特惠或银行真实结息规则；
- 不提供云端账号同步或多人实时协作（跨设备请通过项目 JSON 交接）。

---

## 文档导航

| 文档 | 内容 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | 分层架构、核心财务/隔离不变量与双轨构建管线 |
| [CHANGELOG.md](CHANGELOG.md) | 按时间倒序的完整版本变更记录 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 本地开发环境、编码与财务规范及提交前必跑检查清单 |
| [SECURITY.md](SECURITY.md) | 零上传隐私模型、XSS/Excel 公式/原型污染防护与漏洞报告通道 |
| [docs/project-format.md](docs/project-format.md) | 项目 JSON 格式规范与版本演进（0.1–0.9） |
| [docs/capability-evidence-matrix.md](docs/capability-evidence-matrix.md) | 能力边界与可复核验证证据矩阵 |
| [docs/releases/history.md](docs/releases/history.md) | 第 1–127 轮完整历史开发记录与验收边界归档 |

---

## 许可证

源码采用 [Apache-2.0](LICENSE) 许可。离线中文字体另附 [OFL 许可与来源](src/assets/fonts)，分发离线包或二次构建时请一并保留。
