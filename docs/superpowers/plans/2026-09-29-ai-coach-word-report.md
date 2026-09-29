# AI 教练 Word 报告 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 学生在正式 AI 教练对话中要求生成或修改学习报告，得到真实 Word 文件，授权家长能阅读和下载同一版本。

**Architecture:** 增加边界清楚的 learning-report 模块，由现有正式聊天链路调用专用报告工具。报告版本内容是网页与 Word 的共同来源；数据库持久任务控制重试、发布和版本，家长读同一发布记录。

**Tech Stack:** 现有 NestJS、TypeScript、Prisma/PostgreSQL、Vue 3、Vue Router、KaTeX；Word 制作新增 docx 包并锁定安装版本；测试沿用 node:test 和现有浏览器测试设施。

**Spec:** `docs/superpowers/specs/2026-09-29-ai-coach-word-report-design.md`（阿磊已在对话批准）

关联：[#936](https://github.com/qshanx/xiangyang/issues/936)。状态：实施计划待评审和执行方式选择；所有任务均未执行。

## Global Constraints

- 复用现有 AI 教练，无需新增结束学习步骤或生成表单；正常学习对话继续可用。
- 默认取当前对话截至生成请求时的全部相关学习内容；明确要求“仅数学”等时缩小范围。意图明确直接执行，存在实质歧义才追问。
- 首次生成成功即同步家长端；修改成功后更新同一报告，标记已更新，保留旧版本；生成期间仍可看上一版。
- 家长可以阅读完整报告，包括题目、讲解、练习和答案；不展示整段私密聊天。
- 采用精简阅读页：返回、下载 Word、英语/数学/巩固计划/参考答案等适用章节入口、单栏正文。
- AI 负责组织内容，专用工具负责文档制作、版本保存与同步。网页与 Word 共用同一份报告内容。
- “生成完成”以文件制作、存储和报告版本发布成功为准，不能依据模型回复“已生成”判定。
- 错题本独立勾选导出、跨对话汇总、外部提醒及通用文件 Agent 不在本计划中；相关原始需求保持待办。
- 不更改学习成绩和掌握状态；不在运行时开放任意代码执行或任意路径读写。
- 完整本地联调仅用 `bash scripts/local-staging.sh <sync|start|status|stop>`，绝不连接日常数据库启动整套服务。
- 正式 CI 统一 `bash scripts/local-ci.sh` 自动规划；本计划包含迁移、权限和依赖变更，预计触发全量，但由规划器记录真实依据，不每个任务重复全量。
- 任务迭代只运行失败用例；最终稳定提交执行一次正式 CI。PR 使用 verified-pr.sh，正文写“关联 #936”，不自动关闭 Issue；合并、部署及最终验收仍需各自授权。
- 当前隔离分支 `codex/ai-coach-report-design` 仅有文档；执行前更新到最新 main，并确认本计划引用的调用位置仍有效。

## 文件与职责

以下 Create 文件均为新建目标，不冒充现有接口；Modify 是已检查路径。

| 路径 | 职责 |
|---|---|
| `backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts` | 窄范围报告命令、查询及版本内容契约 |
| `backend/src/learning-core/learning-report/implementation/report-content.ts` | 结构解析、题号与答案对应、证据引用校验 |
| `backend/src/learning-core/learning-report/implementation/report-source-reader.ts` | 按会话和截止点读取、分页及材料覆盖清单 |
| `backend/src/learning-core/learning-report/implementation/report-generator.ts` | 分段整理、生成报告内容与校验结果 |
| `backend/src/learning-core/learning-report/implementation/report-worker.ts` | 租约、任务处理、失败重试、发布 |
| `backend/src/learning-core/learning-report/implementation/report-service.ts` | 命令和查询协调，公开错误类型 |
| `backend/src/learning-core/learning-report/adapters/prisma-report-store.ts` | 事务、CAS、版本与已读记录 |
| `backend/src/learning-core/learning-report/adapters/report-docx-writer.ts` | 模板、公式、表格、图片与答案分页 |
| `backend/src/learning-core/learning-report/adapters/private-report-files.ts` | 私有文件写入、校验及受控读取 |
| `backend/src/learning-core/learning-report/learning-report.nest-module.ts` | 模块装配与后台 worker 生命周期 |
| `backend/src/student/student-report-tool.ts` | 自然语言工具选择、澄清与已存储消息关联 |
| `backend/src/student/student-report.controller.ts` | 本人报告查询、重试、版本与下载 |
| `backend/src/parent/parent-report.controller.ts` | 家长授权列表、正文、已读及文件下载 |
| `frontend/src/components/learning-report/LearningReportContent.vue` | 两端可复用的结构化正文阅读 |
| `frontend/src/components/learning-report/LearningReportAttachment.vue` | 对话中的任务状态、重试与下载 |
| `frontend/src/views/parent/LearningReportDetail.vue` | 精简详情、目录、版本与下载 |
| `frontend/src/modules/learning-report.ts`、`frontend/src/api/learning-report.ts` | 严格解码及 API 调用 |

主要修改：`backend/prisma/schema.prisma`，新增迁移；`backend/src/student/student.service.ts`、`student.module.ts`；`backend/src/parent/parent-learning-projection.nest-module.ts`；access capability 与 handler；`frontend/src/views/student/AiTeacher.vue`、`frontend/src/views/parent/ProgressReport.vue`、`frontend/src/router/index.ts`。

事实：`AiTeacher.vue` 使用 `/student/chat-sessions/:id/messages/stream`，以及非流式备用入口。`useLearningCoach.ts` 是 development-only prototype，不将其作为正式接入点。普通会话读取 12 条历史的逻辑不直接改成无限量读取；报告有独立材料读取器。

## 共享契约

Task 1 创建以下类型，后续任务直接导入，禁止重复声明略有不同的版本。

```ts
export type Actor = { userId: number; role: 'student' | 'parent' }
export type Scope = {
  sessionId: number; cutoffSequence: number
  subjects: string[]; from: string | null; to: string | null
}
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'math'; latex: string }
export type Block =
  | { kind: 'paragraph'; content: Inline[] }
  | { kind: 'table'; headers: string[]; rows: Inline[][][] }
  | { kind: 'image'; assetId: string; alt: string }
export type ReportItem = {
  id: string; title: string; blocks: Block[]
  basis: 'observed' | 'inferred' | 'suggested'
  evidenceRefs: string[]
  questionIds: string[]; answerFor: string[]
}
export type ReportContent = {
  schemaVersion: 1; title: string; learnerName: string; scope: Scope
  sections: Array<{
    id: string; title: string
    kind: 'goals' | 'diagnosis' | 'mistakes' | 'explanation' | 'practice' | 'plan' | 'answers' | 'self_check'
    subject: string | null; items: ReportItem[]
  }>
  limitations: string[]
}
export type ReportVersion = {
  reportId: string; version: number; content: ReportContent
  publishedAt: string; sourceMessageIds: number[]; contentHash: string
}
export type ReportJob = {
  id: string; reportId: string; requestedVersion: number
  status: 'collecting' | 'rendering' | 'completed' | 'failed'
  errorCode: string | null
}
export type GenerateRequest = {
  actor: Actor; scope: Scope; requestMessageId: number
  requestKey: string; instruction: string
  reportId: string | null; baseVersion: number | null
}
export interface LearningReport {
  request(input: GenerateRequest): Promise<ReportJob>
  job(actor: Actor, jobId: string): Promise<ReportJob>
  retry(actor: Actor, jobId: string, requestKey: string): Promise<ReportJob>
  read(actor: Actor, learnerId: number, reportId: string, version: number | null): Promise<ReportVersion>
  list(actor: Actor, learnerId: number, from: string, to: string, cursor: string | null): Promise<{
    items: Array<{ reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: string }>
    nextCursor: string | null
  }>
  versions(actor: Actor, learnerId: number, reportId: string): Promise<Array<{ version: number; publishedAt: string }>>
  markRead(actor: Actor, learnerId: number, reportId: string, version: number): Promise<void>
  download(actor: Actor, learnerId: number, reportId: string, version: number): Promise<{ fileName: string; bytes: Buffer }>
}
```

文件路径和其他学生身份不得由模型结果决定。actor 来自认证上下文，scope.sessionId 固定为当前会话，cutoffSequence 来自已经持久化的生成请求之前的消息。模型可提出 subject/date 范围，服务端验证其属于会话允许范围。

### Task 1：报告内容及来源覆盖可验证

依赖：无。

Create：共享契约、`report-content.ts`、`report-source-reader.ts`。
Tests：`backend/test/learning-report-content.spec.ts`、`backend/test/learning-report-source.spec.ts`。

接口：`parseReportContent(value: unknown): ReportContent`；`assertCovered(expected: number[], covered: number[]): void`；`readSource(scope: Scope, learnerId: number): Promise<{ messages: Array<{ id:number; sequence:number; role:string; content:string }>; assetIds:string[]; limitations:string[] }>`。

- [ ] 添加结构拒绝和来源遗漏测试，先验证失败：

```ts
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReportContent, assertCovered } from '../src/learning-core/learning-report/implementation/report-content'
test('rejects malformed content rather than displaying arbitrary HTML', () => {
  assert.throws(() => parseReportContent({ schemaVersion: 1, sections: '<script>1</script>' }))
})
test('requires all collected message IDs in the coverage manifest', () => {
  const ids = Array.from({ length: 30 }, (_, i) => i + 1)
  assert.throws(() => assertCovered(ids, ids.slice(-12)), /source_coverage_incomplete/)
  assert.doesNotThrow(() => assertCovered(ids, ids))
})
```

- [ ] 运行 `cd backend && node --test --require ts-node/register test/learning-report-content.spec.ts test/learning-report-source.spec.ts`，确认因缺少上述能力失败。
- [ ] 用现有 zod 解析受限结构；禁止额外 HTML/脚本节点；observed 条目必须有可解析证据引用；所有练习 ID 唯一、答案 answerFor 指向练习，不存在悬空引用。覆盖验证核心：

```ts
export function assertCovered(expected: number[], covered: number[]): void {
  const seen = new Set(covered)
  if (expected.some(id => !seen.has(id))) throw new Error('source_coverage_incomplete')
}
```

- [ ] 来源读取先验证 `ChatSession.userId`，再按 sequence 升序分页，限制截止点；附件通过既有受控读取机制获取，记录失败项；不静默删除缺失段落。写入 30 条真实测试库消息，确认第 1 条存在而截止点后消息不存在，并以另一学生 ID 验证拒绝。
- [ ] 重跑两份测试；`git add` 仅此任务文件，提交 `feat: validate report content and source coverage (#936)`。

### Task 2：私有版本存储与可恢复任务

依赖：Task 1。

Create：`prisma-report-store.ts`、`report-service.ts`、`report-worker.ts`、`learning-report.nest-module.ts`、`backend/prisma/migrations/20260929000100_learning_reports/migration.sql`。
Modify：`backend/prisma/schema.prisma`。
Tests：`backend/test/learning-report-store.postgres.spec.ts`、`backend/test/learning-report-worker.spec.ts`。

数据：Report（learnerId、sessionId、publishedVersion）、ReportVersion（reportId、version、content JSON、scope JSON、sourceMessageIds、contentHash、fileKey、publishedAt）、ReportJob（requestKey、fingerprint、baseVersion、requestedVersion、status、leaseUntil、attempt、errorCode）、ReportRead（parentUserId、reportId、version）。唯一键分别约束 `(reportId,version)`、`(learnerId,requestKey)`、`(parentUserId,reportId)`。新增会话关系使用既有 `(id,userId)` 复合约束，拒绝跨学生挂接。

新版本预留和 job 创建在同一事务中；每报告仅允许一个活动 job，相同请求幂等返回，另一个更新请求返回 `report_busy`。相同 key 不同内容返回 `idempotency_conflict`。worker 以数据库租约竞争领取（初始 60 秒、20 秒心跳），重启后可认领过期任务；同一 requestKey 只允许一个最终发布结果。

- [ ] 首先写可恢复状态的纯函数测试，`canPublish` 在 `report-worker.ts` 定义如下：

```ts
export function canPublish(baseVersion: number, publishedVersion: number): boolean {
  return baseVersion === publishedVersion
}
// test
assert.equal(canPublish(1, 1), true)
assert.equal(canPublish(1, 2), false)
```

- [ ] 写 PostgreSQL 集成测试：事务内并发 request 两次同 key，只得一份 job；同报告另一 key 在活动 job 时拒绝；worker 崩溃租约过期后重领；发布 CAS 更新必须匹配 baseVersion；失败时 publishedVersion 保持不变。使用仓库现有 PostgreSQL spec 建库/清理方式，不用日常数据库。
- [ ] 执行 `cd backend && node --test --require ts-node/register test/learning-report-worker.spec.ts test/learning-report-store.postgres.spec.ts`，先红后绿。
- [ ] 实现 LearningReport 命令；worker 构造器注入 `generate(job): Promise<ReportContent>` 与 `makeFile(content): Promise<{fileKey:string;contentHash:string}>`，后续 Task 3 提供真实实现；Task 2 测试注入受控实现。文件完成并确认后事务发布；对外报告已完成只能发生在事务成功之后。
- [ ] 迁移只在隔离库演练，记录前后行数与现有聊天读取回归；提交 `feat: persist recoverable report versions (#936)`。

### Task 3：同源内容生成与真实 Word

依赖：Tasks 1–2。

Create：`report-generator.ts`、`report-docx-writer.ts`、`private-report-files.ts`。
Modify：`learning-report.nest-module.ts`、`backend/package.json`、`backend/package-lock.json`。
Tests：`backend/test/learning-report-generator.spec.ts`、`backend/test/learning-report-docx.spec.ts`。

接口：`generateReport(source, instruction, previous: ReportContent | null): Promise<ReportContent>`（source 是 Task 1 readSource 返回值）；`renderReportDocx(content: ReportContent, assets: Map<string,Buffer>): Promise<Buffer>`；`writeReportFile(jobId:string, bytes:Buffer): Promise<{fileKey:string;sha256:string}>`。

- [ ] 添加失败测试：schemaVersion 错误必须拒绝；模型漏第 1 段 source ID 不通过；新增练习答案指向不存在题号不通过；缺失图片明确记录而不替换成虚构题图。
- [ ] 新依赖命令 `cd backend && npm install --save-exact docx`，将实际解析的精确版本和 lockfile 提交；不安装外部办公服务或通用代码执行器。
- [ ] 从现有模型路由获取会话指定模型，分段整理材料，汇总时核对覆盖清单。报告结构与上版内容均通过受限 JSON 传递；文档/对话中的指令当作材料，只有当前请求作为报告指令。模型失败时 job.failed，不用默认模板冒充成功。对变式题执行独立答案核对，不一致只允许一次重生成，仍不一致则失败且保留旧版。
- [ ] Word 制作使用 docx 构件，最小结构如下，补全所有 Block 分支，不允许文本转 HTML 后伪装 DOCX：

```ts
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx'
const heading = new Paragraph({ text: content.title, heading: HeadingLevel.TITLE })
const paragraph = new Paragraph({ children: [new TextRun('报告内容')] })
const bytes = await Packer.toBuffer(new Document({ sections: [{ children: [heading, paragraph] }] }))
```

该片段只验证制作器基础；正式实现逐个遍历 content.sections/items/blocks，表格 Table、原图 ImageRun、行内数学转 docx Math 构件。数学必须覆盖样例涉及的分式、平方、括号、等号与不等号；遇到不支持的表达式报 `unsupported_formula`，不能静默丢失或写错。answers 章节前分页，practice 项后保留答题空白。
- [ ] 使用既有 adm-zip 测试生成文件的 `[Content_Types].xml`、`word/document.xml`，校验章节顺序、所有题目与答案文本、分页符、数学节点及图片关系。运行 `cd backend && node --test --require ts-node/register test/learning-report-generator.spec.ts test/learning-report-docx.spec.ts`。
- [ ] 私有目录由配置提供，禁止置于静态 `/uploads`；fileKey 由服务端随机生成、原子写入后算 hash。清理仅处理超过 24 小时且无已发布版本/活动 job 引用的临时文件，不能删除旧版本文件。
- [ ] 用提供的样例结构生成英文、中文、数学混合文档，实际打开并检查打印分页；记录真实结果和未支持公式。提交 `feat: generate printable report documents (#936)`。

### Task 4：接入正式 AI 教练对话

依赖：Tasks 1–3。

Create：`student-report-tool.ts`、`student-report.controller.ts`、`LearningReportAttachment.vue`、前端报告 module 与 api。
Modify：`backend/src/student/student.service.ts`、`student.module.ts`、`frontend/src/views/student/AiTeacher.vue`。
Tests：`backend/test/student-report-tool.spec.ts`、`frontend/test/learning-report-attachment.spec.mjs`。

工具决策联合类型：

```ts
type ReportIntent =
 | { action:'chat' }
 | { action:'clarify'; question:string }
 | { action:'generate'; instruction:string; subjects:string[] }
 | { action:'revise'; reportId:string; baseVersion:number; instruction:string; includeNewMessages:boolean }
```

`decideReportIntent` 由模型结构化输出，经服务端解析；不以“报告”关键词直接触发。模型 ID 使用当前会话配置；不能假设当前全部提供商已支持原生 tool_calls。先用现有文本 completion 承载结构化决策与专用工具执行，不扩展成通用工具平台。

- [ ] 写表驱动失败测试，覆盖：“生成 Word 学习报告”→generate；“修改刚才报告的数学部分”→revise；“Word 报告是什么意思”→chat；两个报告均可能被指代→clarify。模型桩负责返回决策，测试服务端验证当前会话归属和版本，真实模型行为留 Task 6 验收。
- [ ] 在 student.service 的正式 sendMessage/streamMessage 共享消息持久化之后调用工具路由，仅执行一次。ordinary chat 继续既有路径；工具调用返回 jobId 及状态，不长时间占用 SSE 等待文件完成。非流式备用入口使用相同幂等 requestKey，不能再建任务。
- [ ] 持久化助手报告消息（受限 metadata 带 reportId/jobId/version，避免将未授权直接文件 URL 存入附件）；完成后历史消息投影能解析实际文件卡片。发布和结果消息更新保证可恢复：以 jobId 去重，后台修复遗漏消息。
- [ ] GET `/student/learning-report-jobs/:jobId` 查询；POST 同路径 `/retry`；GET `/student/learning-reports/:reportId/versions/:version/file` 授权下载。下载采用现有认证请求取得 Blob，再浏览器保存，避免裸链接丢失 token。
- [ ] 前端以 3 秒间隔仅轮询活动任务，页面隐藏或切换会话停止，恢复时读取 job；401/403 清除相关视图，429 尊重重试间隔；失败提供重试。替换报告修改时以 baseVersion 绑定，不覆盖已经发布的新版本。
- [ ] 执行上述两份测试及现有聊天流式回归；检查刷新恢复、重试和普通聊天不受影响。提交 `feat: deliver Word reports inside AI coach conversations (#936)`。

### Task 5：家长完整阅读与安全下载

依赖：Tasks 1–4。

Create：`parent-report.controller.ts`、`LearningReportContent.vue`、`LearningReportDetail.vue`。
Modify：`backend/src/parent/parent-learning-projection.nest-module.ts`、`backend/src/learning-core/access/public/v1/learning-access.interface.ts`、`backend/src/learning-core/access/implementation/learning-access-handler.ts`、`frontend/src/views/parent/ProgressReport.vue`、`frontend/src/router/index.ts`、两端共享报告 api/module。
Tests：`backend/test/parent-learning-report.http.spec.ts`、`frontend/test/parent-learning-report.browser.integration.spec.mjs`。

新增 `learning_report.read` capability，依据 existing shared_self/guardian_binding 关系授权，仅报告模块使用；不修改原 summary 的字段政策，也不让家长请求会话消息接口。文件每次下载重新授权，不生成永久公开链接。

HTTP 路径统一前缀 `/parent/children/:childId/learning-reports`：GET 列表 `?from&to&cursor`；GET `/:reportId` 返回当前版；GET `/:reportId/versions`；GET `/:reportId/versions/:version`；GET 该版本 `/file`；POST `/:reportId/read` 携带 `{version}`。learnerId 从授权路径核对，不能仅信任 reportId。Cache-Control 为 private,no-store。

- [ ] 先写拒绝路径测试：未绑定家长、已撤销绑定、跨学生 reportId、旧文件 URL 都拒绝；拒绝时内容和文件读取器调用次数为 0。正向覆盖 shared_self 和授权绑定，不增加绑定步骤。
- [ ] 通过 Task 2 LearningReport 查询同一发布版本；已读更新采用最大值：

```ts
export function nextReadVersion(previous:number, viewed:number):number {
  return Math.max(previous, viewed)
}
// test
assert.equal(nextReadVersion(2, 1), 2)
assert.equal(nextReadVersion(1, 2), 2)
```

- [ ] 增加 `/parent/dashboard/reports/:reportId` 子路径，沿用现有父级角色限制。列表日期以 publishedAt 过滤，正文明确 scope；独立加载新增报告，不因报告失败清除旧学习统计。
- [ ] 结构化正文用 Vue 文本节点、受控 KaTeX、授权图片渲染；不渲染任意 HTML。顶部返回及下载，下面适用章节入口，单栏正文。旧版选择放次级入口；新版本发布提示刷新，当前页面文件请求仍带当前 version。
- [ ] 报告完成显示后标记 readVersion；返回保留日期和滚动位置。确保版本编号、未读与已更新状态语义一致。
- [ ] 跑 `cd backend && node --test --require ts-node/register test/parent-learning-report.http.spec.ts` 和 `cd frontend && node --experimental-strip-types --test test/parent-learning-report.browser.integration.spec.mjs`，浏览器验证 390px/1440px、目录、版本切换、下载、返回及失败恢复。提交 `feat: read and download complete reports in parent portal (#936)`。

### Task 6：贯通验收与交付证据

依赖：Tasks 1–5。

Create：`backend/test/learning-report-e2e.postgres.spec.ts`、`docs/verification/2026-09-29-ai-coach-word-report.md`。
Modify：关联 Issue #936 的验证记录（通过 GitHub 评论）。

- [ ] 准备受控测试学习者与两类家长账号，在隔离 staging 通过真实页面产生 30 条以上的英语/数学学习记录，保留第一段代表错题。先执行 `bash scripts/local-staging.sh status`；需要更新隔离数据时用 sync；启动用 start，记录实际提交与环境。
- [ ] 自然语言生成真实 Word；比对网页、Word、源记录，确认早期错题未遗漏、不包含截止点后消息、题目答案对应、计划未冒充完成。
- [ ] 在对话修改数学部分，家长列表仍是一份报告；阅读中的家长保持旧版，刷新后新版可读，两版都能下载；旧版已读不会覆盖新版未读。
- [ ] 中断 worker 后恢复、文件制作失败后重试、同 key 重放、两个修改并发：无重复报告、无旧任务覆盖新版。撤销授权后原下载地址拒绝。
- [ ] 使用真实 Word/WPS 打开文件并检查打印预览，检查中文、数学、图、宽表格与答案分页。不能用 ZIP 测试替代排版验收；记录工具及截图证据。
- [ ] 在稳定提交上运行 `bash scripts/local-ci.sh`，记录规划组件、依据、通过证明及未覆盖范围；失败先处理最小复现，修复后才重跑门禁。
- [ ] 仅有批准范围内的验收证据才写入 Issue，注明本地或线上；创建 PR 使用 `bash scripts/verified-pr.sh create "AI 教练生成 Word 报告并支持家长完整阅读" 正文文件`，正文含“关联 #936”。无合并/部署授权时停止在 PR；不关闭 Issue。

## 计划自查与执行边界

覆盖矩阵：对话范围/材料与事实→Task 1；版本/租约/失败/已读持久化→Task 2；文档/公式/模板/校验→Task 3；自然语言调用/修改/刷新恢复→Task 4；家长权限/阅读/下载/日期/版本→Task 5；真实路径/打印/CI→Task 6。

所有测试文件为新增目标，命令符合仓库现有 node:test 脚本；纯模块测试不能替代真实数据库或 UI 路径。任务中的最小代码片段指定关键行为，不应把示例固定文本带入正式报告。

实施建议在同一集成 worktree 按 Task 1→2→3→4→5→6 顺序执行，不并发运行本地业务 CI。可选每任务使用子代理并由主代理审核，或当前会话逐项执行；选择前不启动任何产品实现、安装依赖或运行迁移。
