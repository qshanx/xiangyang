# CLAUDE_MAP.md —— 非显然路径地图

> 这里只记录仅看文件树容易判断错的内容，不复制目录结构或架构正文。

## 当前真相与非显然入口

- AI 任务推进、结果复用与审核收敛 → [AI 任务工作流](docs/agents/ai-task-workflow.md)；具体 CI 与 PR 命令仍见 `docs/local-ci.md`。
- 协作流程、授权与 CI 门禁 → `AGENTS.md`；项目章程与架构规则 → `CLAUDE.md`；当前红线 → `PROJECT_STATUS.md`
- 当前 Module 权责、依赖和核心流转 → `ARCHITECTURE.md`
- 产品资料与按主题确认的规则 → [产品规则入口](docs/product/README.md)；产品全貌用已有 [功能地图](docs/product/function-map.md)。旧整体 V1 是历史草案，不能把其全文当成当前已确认基线。
- 教材结构化产物 → 接口 → 阅读展示的共同规范（规范已写，适配与页面未据此验收）→ `docs/textbook-ingestion/2026-10-08-structured-reading-contract.md`
- 教师教学班与学生关联 → [已确认需求](docs/需求-教师班级与学生关联.md)、[对应规格](docs/specs/教师教学班与学生关联.md)及根 CONTEXT/CONTRACT 的教师授权条款；原“教师端首期实施规格”“教师端学情设计讨论”在本主干缺失，不据标题重建或推断未确认规则。
- 错题上传至 AI 教练的单题辅导 Spec（主路径与验收范围已确认，技术前置待核对）→ `docs/specs/错题上传与AI教练单题辅导-Spec.md`；旧上传规格中“错题本内训练/五题即长期掌握”等冲突约定以新 Spec 为准，不代表已上线。
- 错题本、拍题收录与辅导 → [错题本入口](docs/agents/wrong-question-book/AGENTS.md)及其 [CONTEXT](docs/agents/wrong-question-book/CONTEXT.md)；课程五步 → [课程入口](docs/agents/lesson-five-step/AGENTS.md)；普通 AI 教练 → [教练入口](docs/agents/ai-coach/AGENTS.md)。根 AGENTS 负责修改前的显式读取路由。
- 错题体验已确认增量 → [#1066 总 Spec](docs/specs/2026-10-12-错题学习体验优化-总Spec.md)，沿其子 Spec 核对本轮变更点，实施与验收状态查 Issue；不能据确认规格推断已上线。
- 拍题模式、页面载体与完整题面 → [双入口规格](docs/superpowers/specs/2026-10-02-photo-question-routing-design.md)及 [#1038 时序保护](docs/specs/2026-10-07-photo-source-first-production.md)；旧三模式仅对应未被替代部分，不恢复旧按钮数量或替换学习页。
- 本主干拍题页面统一由 PhotoStudyEntry 挂载 PhotoStudy；拍题 session 学习经 PhotoSessionStudy → PhotoSessionCoach，错题 ID 辅导经 WrongQuestionCoach。完整路由及状态区分见[错题本入口](docs/agents/wrong-question-book/AGENTS.md)，不能把旧工作树的手机/桌面分流当作当前接线。
- AI 模型与超级管理员入口 → [AiModelManage.vue](frontend/src/views/admin/AiModelManage.vue)及 ARCHITECTURE 的模型配置段落；New API 独立后台已废止（ADR-0017）。旧配置说明在本主干缺失，不自动重建。
- 普通 AI 教练电脑端 PDF 引用（#1548）→ [会话与阅读位置](frontend/src/views/student/coach-pdf.ts)、[原页与框选](frontend/src/views/student/components/CoachPdfReader.vue)、[连续滚页和相邻页加载](frontend/src/views/student/coach-pdf-pages.ts)、[等待与暂停提示](frontend/src/views/student/components/CoachReplyWait.vue)、[三边实验](frontend/src/views/student/components/CoachTriangleExplorer.vue)、[文件与提问范围](backend/src/student/coach-pdf.ts)、[物理页索引](backend/src/student/coach-pdf-index.ts)、[同版原页题干](backend/src/rag/printed-textbook-question.ts)，授权与教练接入由 `StudentService` 负责。
- AI 教练指令与兼容/启用条件 → ARCHITECTURE 的 PromptAdmin 段落；运行 Interface → [TeachingInstructions](backend/src/prompt-admin/public.ts)。旧指令库配置说明在本主干缺失。
- 两个教练的可选只读呈现（#1500）→ [契约](CONTRACT.md#教练只读呈现扩展)、账号协商 `backend/src/student/coach-component-request.ts`、后端 `backend/src/rag/coach-component.prompt.ts`、普通页资格 `frontend/src/composables/useCoachComponents.ts`、前端 `frontend/src/utils/coachComponents.ts`、`coachData.ts`、`coachCharts.ts` 和 `frontend/src/views/student/coachProse.css`。电脑端通用绘图见[工具声明](backend/src/learning-core/coach-agent/coach-agent-tools.ts)、[前后端共享算式与采样](backend/src/learning-core/coach-agent/diagram/coachScene.ts)、[投影](frontend/src/utils/coachSceneLayout.ts)、[正文挂载](frontend/src/views/student/coachAnswerLayout.ts)和[交互画布](frontend/src/components/student/CoachScene.vue)。
- 电脑端双教练共用[定长构造与读数核对](backend/src/learning-core/coach-agent/coach-construction.ts)。可选情境插图见[权限与回退](CONTRACT.md#双教练的可选情境插图)、[工具和情境目录](backend/src/learning-core/coach-agent/coach-illustration-tool.ts)、[共用生图传输](backend/src/student/coach-image-transport.ts)、[批次与归属](backend/src/student/coach-illustration.ts)、[限时验收](backend/src/student/coach-illustration-trial.ts)和[只读展示](frontend/src/components/student/CoachIllustration.vue)。
- 03C 单账号限时验收（#1500）→ [入口与停止条件](CONTRACT.md#03c-单账号限时验收1500)、[原教练路由验收视图](frontend/src/views/student/CoachAcceptance.vue)、[鉴权与次数控制](backend/src/student/coach-acceptance.controller.ts)、[网关余额核对](ai-gateway/server.mjs)。普通会话与全局开关不走该入口。
- 双教练数值计算和表格比较 → [计算工具与输入绑定](backend/src/student/coach-calculator.ts)、[读数提取](backend/src/student/coach-calculation-input.ts)、[十进制统计与结论](backend/src/student/coach-measurement-comparison.ts)。精确算式复用 [拍题计算工具](backend/src/student/photo-study/photo-calculator.ts)。
- AI 教练自主工具、互动 UI 与能力准入 → [#1082 Spec](docs/specs/2026-10-22-ai-coach-agent.md)；运行循环 `backend/src/learning-core/coach-agent/`，公开协议 `backend/src/learning-core/public/v1/coach-agent-ui.ts`，普通持久化 owner `backend/src/student/student-coach-agent.ts`，错题沿原 conversation owner；真实模型及发布状态查 Issue。
- collect 整页 Agent 与整页来源核对/收录 → [#1109 Spec](docs/specs/2026-10-26-photo-page-agent.md)、[验收记录](docs/acceptance/issue1109-photo-agent.md)；唯一增量接口契约 `backend/src/student/photo-study/photo-agent-contract.ts`，实际状态与证据查 Issue。
- 拍题性能诊断开关、对照样本与正式站基线 → [#1154 诊断记录](docs/acceptance/photo-study-latency/issue1154.md)；计时实现位于 `frontend/src/modules/photo-study-timing.ts` 与 `backend/src/student/photo-study/photo-timing.ts`，部署状态查 Issue；受控 benchmark 与合成样本入口 `frontend/test/benchmarks/photo-latency/`。
- 整页题目人工核对界面 → `frontend/src/components/photo-study/PhotoWholePageReview.vue`，由既有 `PhotoBatchReview.vue` 按来源选择呈现；官方模型 Port 在 `backend/src/ai-models/adapters/photo-official-chat-completion.adapter.ts`。
- 可复用学习核心迁移路线 → `docs/可复用学习核心模块改造方案.md`
- 深 Module、窄 Interface、状态所有权与 P1 票据 → `docs/深模块窄接口-可复用学习核心详细设计方案.md`
- 稳定领域词汇 → `CONTEXT.md`
- 难回退架构决策 → `docs/adr/README.md`
- 对外 API、字段和 V1/V2 兼容线 → `CONTRACT.md`
- 关键特征测试与缺口 → `TESTS.md`
- 拍题和判分固定五题的浏览器复测 → [向阳拍题回归 Skill](skills/xiangyang-photo-learning-verification/SKILL.md)。
- 下游影响和回归命令 → `REGRESSION.md`
- 开发规范 → `docs/DEV-STANDARDS.md`；隔离本地环境 → `docs/README-dev.md`；检查范围、证明与 PR 衔接 → `docs/local-ci.md`
- 修改代码前查相关经验 → [工程经验](LESSONS.md)；案例、详细复盘、Seen／Done right → [复盘证据](docs/agents/pr-review-lessons-evidence.md)。已转正规则回到 [验收合同](docs/agents/spec-contract.md)，[独立 PR 审查](docs/agents/pr-agent-review.md) 也读取相关经验。此处与学生错题本业务模块分开。
- AI 凭据/直连迁移清单 → `docs/AI调用边界迁移清单-2026-08-23.md`
- 无语音恢复及测试服务来源保护（#877）→ `docs/specs/2026-10-25-voice-no-speech-recovery.md`；真实语音诊断、CI与发布状态以Issue为准。
- 生产与 CI 当前风险 → `docs/AI全权CI-CD审查-2026-08-23.md`
- Issue、分流标签与领域文档操作 → `docs/agents/issue-tracker.md`、`docs/agents/triage-labels.md`、`docs/agents/domain.md`

## 不好找的东西在哪

| 要找 | 去 | 备注 |
|---|---|---|
| 后端真实组装入口 | `backend/src/app.module.ts` | 当前是扁平 NestJS 模块组装，不以旧架构报告为准 |
| 学习核心 P1 公开 Interface | `backend/src/learning-core/public/v1/` | Ask 与 V1 SSE 已激活；生产由 Legacy Adapter 调 V1/V2，不要把它误判为已完成状态迁移 |
| 学习事实 P2-A Interface | `backend/src/learning-core/evidence/public/v1/`、`backend/src/learning-core/evidence/adapters/` | `record` / `query` 是受信任内部 Module 的稳定 Seam，不是角色 Controller API；V2 Ask 已事务内写入，旧学习事实尚未迁完 |
| 内容供给 P2-B Interface | `backend/src/learning-core/content/public/v1/`、`backend/src/learning-core/content/adapters/` | `resolve` 只暴露稳定 content/source/document/excerpt refs 和稳定失败态；Prisma、解析/OCR、向量和文件路径留在 Adapter 内 |
| AI Chat 网络 Seam | `backend/src/learning-core/ports/chat-completion.port.ts`、`backend/src/learning-core/adapters/ai-gateway/` | V2 非流式与 V1 SSE 试点均默认关闭；HTTP Adapter 只接受业务 alias，内存 Adapter 用于确定性测试 |
| 数据模型与状态载体 | `backend/prisma/schema.prisma` | 状态归属仍需结合写入方判断，不能只看模型名 |
| 学生端 V1 业务入口 | `backend/src/student/` | 同时承载问答、课程、练习、错题、任务和报告，当前不是理想边界 |
| 学生端 V2 对话入口 | `backend/src/student-v2/` | 与 V1 并存，不能默认它已替代 V1 |
| RAG 与模型调用链 | `backend/src/rag/`、`backend/src/ai-models/adapters/` | 仍有部分业务代码绕过 Adapter 直接请求模型 |
| 教材导入编排 | `backend/src/knowledge-admin/` | 解析、Blockify、章节树、Embedding 和 OCR 在这里汇合 |
| 当前主题产品规则 | [产品规则入口](docs/product/README.md) | 按已确认范围及替代链定位 Spec；整体草案、Phase 报告不自动成为当前需求 |
| 错题本 A 方案历史与现行入口 | [A 方案验收](docs/错题本A方案实施验收.md)、[模块入口](docs/agents/wrong-question-book/AGENTS.md) | A 方案只覆盖对应旧直接订正路径；私人本、拍题与独立辅导分别核对。内存原型不代表当前完整行为或上线证据 |

## 树真实但会骗你的

| 路径 | 真相 |
|---|---|
| `生成目录 backend/dist/（构建后生成）`、`生成目录 frontend/dist/（构建后生成）` | 构建产物，禁止手改；修改对应源码后重新构建 |
| `deploy-package/` | 已跟踪的部署快照/副本，不是日常开发源码入口；变更前先确认发布流程是否仍消费它 |
| `忽略目录 deliverables/（不随 Git 提供）` | 交接副本和历史证据，已被 `.gitignore` 忽略；不要从这里反向覆盖主工作区 |
| `ai-gateway/` | 正式网关源码及构建、运行清单。国内与德国发布从选定提交归档该目录；迁移前的提交仍保留原路径及其发布入口 |
| `历史隔离实验目录 prototypes/deeptutor-core-lab/（当前快照缺失）` | 真正的隔离后端试验：固定 DeepTutor chat 核心 + 本机 Ollama + 合成教材/题库。`历史实验入口 run.sh（随上述实验目录缺失）` 为终端入口；没有接入正式 RAG、批改、画像、网关或发布流程，不能据此判断正式 Agent 已上线 |
| `docs/Phase*.md`、历史设计报告 | 历史阶段材料，可能与当前代码和 PRD 漂移；先查当前架构、状态和 ADR |
| `.github/`、`deploy/` | 当前尚未纳入本分支基线的发布资产；不能因本地存在就认定已进入主干 |
| `历史本地草稿目录 .scratch/xiangyang-learning-product-wayfinder/（当前快照不提供）` | 产品架构任务的决策地图与候选 Issue，不是运行代码；在收敛为 Spec/PRD 前保留原样，不与工程实施状态混写 |

## 别碰区

- 真实 `.env`、API Key、SSH 私钥、数据库口令和生产凭据 —— 不读值、不改、不提交。
- `运行期业务数据目录 backend/uploads/（不随 Git 提供）`、数据库 dump、教材原文和学生数据 —— 属于业务数据，不得进入 Git 或境外 AI 网关。
- `backend/package-lock.json`、`frontend/package-lock.json` —— 只允许包管理器因明确依赖变更而更新，禁止手改。
- `frontend/vite.config.*` 的 `/api` 代理、生产发布脚本和 Prisma 迁移 —— 改动前先说明影响、回滚和验证方式。

错题四步自然对话（#597）：现有上传服务 `backend/src/student/student-uploaded-wrong-question.service.ts` 内组合私有 `wrong-question-conversation.ts`，前端仍为 `frontend/src/views/student/WrongQuestionCoach.vue`。验收合同/兼容边界/本地真实模型与故障模拟浏览器证据见 `docs/wrongbook-conversation/`；不进入课程五步或教师题组逻辑。

- 拍题完整题面/后台参考（#1038）：`backend/src/student/photo-study/photo-reference.service.ts` 管任务、租约、预算和等待；`photo-recognition.service.ts` 同事务提交题面/任务；`photo-study.service.ts` 管核对/学习；`photo-collection.service.ts` 复用参考并保留收录门槛。入口与验收：`docs/specs/2026-10-07-photo-source-first-production.md`。

教材服务器上传 CLI（#1051）：`scripts/textbook-upload.mjs`，四个入口 preflight/upload/status/verify；包契约、文件级续跑及验证边界见 `docs/textbook-ingestion/textbook-upload-cli.md`。仅封装现有服务器版本化服务，不启动应用或安装 MCP。

八上已有政策本地复跑（#1117）：`skills/xiangyang-textbook-rag-ingestion/scripts/run_grade8_review.py`；核对固定 PDF/188原页和政策指纹，调用已有编译器，独立导出知识点、题卡 JSON 与离线阅读页，凭完整输入及输出哈希续跑。入口与限制见八上整册候选记录，不接生产或正式向量。

## 本地签名产物发布入口（#1083）

- `scripts/prepare-release-ci.sh` 负责多 PR 的批次 CI 准备与证明登记，流程见[本地 CI](docs/local-ci.md#批次发布流程)。
- `scripts/local-release.sh`：干净版本的独立构建及本机 SSH 直传部署；`--prepare` 准备并校验原包，`--deploy-prepared` 按摘要发布，`--via-github` 可选附件中转。
- `deploy/scripts/release-version.cjs`：实际生产版本回读、静态入口摘要和样式发布判断。
- `scripts/release-artifact.mjs`：签名包格式、校验、受限解包；`deploy/scripts/send-domestic-artifact.sh`：本机/GitHub→服务器传输。
- `deploy/server-bootstrap/domestic-release.sh`：固定受限接收程序，须由管理员安装后启用。
- `.runtime/local-release/`：生成的隔离源码、依赖缓存与构建包，不是维护源码，不提交。操作文档为 `docs/GitHub-CI-CD发布手册.md`。

八上单册语义向量（#1117）：`backend/src/rag/textbook-embedding-policy.ts` 固定来源范围及目标；实际导入门禁、回执与查询分别由原Import/Cutover/Retrieval owner执行。国内Gateway route位于现有runtime.domestic.env；不全局切换其他教材。
