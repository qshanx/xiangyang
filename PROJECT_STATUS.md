# PROJECT_STATUS.md —— 当前健康仪表盘

> 本文件只记录“现在怎样”。结构进 `ARCHITECTURE.md`，历史进 `PROJECT_LOG.md`，任务排期不在这里维护。

## 🔴 红线块（每次进会话必读）

### 删除区（故意删掉，别再重建）

暂无已确认的故意删除项。删除旧入口前必须先登记替代物和兼容窗口。

### 未决违规 / P0 行动

- P0：预 P0 的 204 项、收口时的 212 项未提交状态已全部归入治理、产品 Wayfinder、发布网关和 RAG 可追溯 4 个本地提交，当时工作树已干净。P1-A/P1-B 已保存为本地提交；分支 `codex/rag-source-traceability` 仍没有 upstream，且按阿磊选择尚未推送 GitHub。在多人协作或进入发布前应先复核远程差异并建立远程备份。详见 `docs/audits/2026-08-23-p0-worktree-baseline.md`。
- P0：已接受的 ADR 要求“业务服务 → 无状态 AI 网关 → 模型提供商”。Student V1/V2、Courses Admin、RAG LLM、Embedding 和 AI Models 的凭据/直连入口已全量盘点并冻结新增；P1-B 已补网关 Chat 前置契约和扫描基线，但当前业务调用链尚未迁往网关。在 Chat、Embedding、模型管理三条链迁往网关或用新 ADR 明确例外前，不得宣称 ADR 已完全落地。详见 `docs/AI调用边界迁移清单-2026-08-23.md`。
- P0：正式生产发布仍被无效模型 Key、国内 SSH 不可达、域名/证书、GitHub 生产参数、隔离恢复演练和 uploads 异机备份缺失阻断；工作流已改为在发布任何服务器前统一预检，但不得把健康页 200 或代码 CI 当成完整上线成功。详见 `docs/audits/2026-08-24-production-release-review.md`。

### 审计保鲜度

上次治理审计：2026-08-23 ｜ 基线范围：`f9c7067..HEAD`（P0 四个本地提交） ｜ 之后 commit 数：1 ｜ 阈值：超过 30 个 commit 或 30 天未审计时重新运行治理审计。

---

## 指标

| 指标 | 现在 | 目标/阈值 | 状态 |
|---|---|---|---|
| Git 文件级状态项 | 0（2026-08-24；P1-A/P1-B 已保存为本地提交，未推送） | 保持工作树干净；进入协作或发布前建立远程备份 | 绿 |
| 最大业务源码文件 | 3476 行（`backend/src/student/student.service.ts`） | 单一 Module Interface 清晰；实现可内部拆分，外部调用面不扩张 | 红 |
| 并存学生对话实现 | V1 + V2 两套；非流式 Ask 已共用 `LearningUnit` 入口，V1 SSE 仍走旧路径 | 明确兼容窗口并最终收敛到一个 LearningUnit Interface | 红 |
| 后端 Nest Module 文件 | 27 | 数量不是目标；依赖方向与状态归属可说明 | 黄 |
| 后端测试基线 | 58 个 `*.spec.ts`；全量 310/310 通过 | 切 V1 SSE 前补齐错误/结束事件契约；保持 LearningUnit Interface 纯度 | 绿 |
| 前端测试基线 | 3 个文件；10/10 通过；build 通过 | 关键三端投影和权限路径有回归覆盖 | 黄 |
| OCR 测试基线 | 3 个文件；8/8 通过 | HTTP Adapter 的成功、超时和降级路径持续覆盖 | 绿 |
| AI 网关测试基线 | Chat 的 health、认证、alias、fallback、超时、普通/流式转发、凭据替换通过 | 完成 `/v1/embeddings`，再由业务 Chat Port 试点切流 | 黄 |
| ADR 索引 | 已建立 | 新难回退决策可发现、状态明确 | 绿 |

## P1 关注项

- `learning-core/public/v1` 已激活 Ask Interface，V1/V2 非流式 Controller 已接入 Legacy Adapter；当前是兼容切入点，不是状态所有权迁移完成。
- V1 SSE 与 AI Gateway Chat Port 未切换。网关的 model alias、fallback/错误契约与边界扫描已补齐；下一步必须先定义 `AiModel` 到 alias 的映射，再选择 V2 Chat 试点，不得用兼容单 DeepSeek 模式强行替换当前多模型链。
- `StudentService` 同时承担聊天、课程、练习、错题、任务、报告和来源文件访问，Interface 与实现都过宽。
- 多个业务 Module 直接注入全局 Prisma，学习事实和画像状态缺少单一拥有者。
- `knowledge-admin`、`document-parser`、`outline`、`blockify`、`rag` 和 `ocr` 形成高耦合导入链，需通过教材导入用例而不是目录名验证改动。
- 文档数量多且存在大量历史交付副本；治理审计将其标为疑似孤儿文档，当前先通过地图声明真相层级，不做批量删除。
