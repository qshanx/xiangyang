# Pi Docker 报告服务 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. 不自动派生子 Agent；当前会话串行执行，每个任务独立检查后进入下一项。Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 部署使用公共 DeepSeek 的隔离 Pi 报告服务，复用 #936 权威内容与版本，实现网页和 Word 同源、自由章节与受控布局。

**Architecture:** 业务 PostgreSQL 保留来源、候选、权限和发布权；Pi 两阶段生成内容及布局，执行服务只保存运行状态。固定 launcher 隔离容器，独立校验器检查最终DOCX；现有报告模块适配服务而不是另起一套业务。

**Tech Stack:** TypeScript/NestJS/Prisma/PostgreSQL、Pi 固定版本、Node HTTP、SQLite WAL、Docker、现有 docx 库。

**Spec:** ../specs/2026-09-29-pi-report-service-design.md

## Global Constraints
- 先读spec及review；参考报告提交 `3ba3c17a956c1dd81e4aae6a9bf5fd062bac6d72`，执行时重新核对后续增量。
- 本计划不是生产放行。阿磊随后已授权独立本地分支实施、Docker 本地验证后推送；生产部署不在当前执行范围。
- 复用ReportContent schemaVersion=1，不固定八章；旧contentHash继续表示DOCX哈希。
- 并发1；每阶段180秒、1GiB、CPU1、PID64、输入8MiB、DOCX20MiB、展开100MiB、工具40次、输出token合计32000；超限明确失败。
- 本地完整联调唯一入口 scripts/local-staging.sh；正式CI唯一入口 scripts/local-ci.sh，业务CI串行。原有次数限制未解除；CI不足时先报告，不复用旧证明。
- 工作区所有权：Pi服务目录/部署接线属于本任务；既有报告模块由当前报告任务负责，进入集成前与用户确认的集成状态核对，不覆盖未提交工作。
- 任务步骤中给出的新增函数与测试均是待实现契约；禁止把示例输出当成功记录。

## 文件布局
- `services/pi-report/{server.mjs,store.mjs,launcher-client.mjs}`：内部API、SQLite执行记录、窄launcher协议。
- `services/pi-report/{agent.mjs,model-proxy.mjs,layout-tools.mjs}`：Pi循环、固定路由代理、块级布局工具。
- `services/pi-report/{Dockerfile,package.json,package-lock.json}`：固定可复现运行环境。
- `backend/src/learning-core/learning-report/implementation/report-candidate.ts`：规范哈希/派生块引用。
- 同模块 `adapters/pi-report-client.ts` 与 `adapters/report-artifact-validator.ts`：服务适配和独立OOXML验证。
- 修改同模块 store/worker/lifecycle/docx-writer；保留现有 public/v1 业务身份和授权边界。
- `deploy/pi-report/launcher.mjs`、`deploy/templates/pi-report-compose.yml`：固定任务启动器及内部服务部署。
- `deploy/scripts/deploy-pi-report.sh`：正式入口使用的版本发布步骤；挂接既有国内发布脚本。

## Task 1：冻结候选正文，保留现有哈希兼容性
**Files:** report-candidate.ts、prisma-report-store.ts、report-worker.ts、backend/prisma/schema.prisma、新增迁移 `backend/prisma/migrations/<创建时UTC时间>_report_candidate_snapshot/migration.sql`；测试 `backend/test/report-candidate.spec.ts`、`report-candidate.postgres.spec.ts`。
**Interfaces:** `canonicalReportHash(content:ReportContent):string`；`freezeCandidate(job,content,sourceSnapshot,assetManifest):Promise<void>`；`loadCandidate(job):Promise<ReportContent|null>`，job使用已有ClaimedReportJob。
- [ ] 在现有测试框架中写以下失败场景：
```ts
expect(canonicalReportHash(reorderedObjectKeys)).toBe(canonicalReportHash(original))
expect(canonicalReportHash(changedText)).not.toBe(canonicalReportHash(original))
// PostgreSQL集成：freeze→模拟导出失败→retry/claim→load，正文及哈希必须完全相同。
// 旧attempt freeze/publish必须拒绝；已有published内容不可写；旧DOCX哈希读取继续成功。
```
- [ ] 按项目package脚本运行这两个定向文件，确认缺失接口导致失败，保留日志。
- [ ] 加可空候选字段和单向增量迁移，不改旧contentHash；实现规范对象键排序、数组原序哈希；快照含实际消息与素材导出哈希。
```ts
const candidate = await store.loadCandidate(job)
const content = candidate ?? await generate(job)
if (!candidate) await store.freezeCandidate(job, content, sourceSnapshot, assetManifest)
await store.rendering(job)
await store.publish(job, content, await makeFile(content, job))
```
- [ ] freeze与publish均检查attempt/lease；publish比较候选哈希，不再替换正文。候选校验前复用现有来源/题答验证，不能只parse schema。
- [ ] 跑定向PG测试，验证失败重试generate调用次数为1，成功只切换一次版本。提交 `feat: freeze report candidate before export`。

## Task 2：块级自由布局工具与独立内容验证
**Files:** layout-tools.mjs、report-docx-writer.ts、report-artifact-validator.ts；测试 `backend/test/report-artifact-validator.spec.ts`、`services/pi-report/layout-tools.spec.mjs`。
**Interfaces:** `renderLayout(content,assets,layout):Promise<Buffer>`；`validateReportArtifact(content,assets,bytes):Promise<{docxHash:string}>`。layout仅含blockRef与允许样式，不接受正文；assets含assetId、导出bytes/hash。
- [ ] 先写有效含段落/表格/图片/公式/题答fixture，再写篡改负例：
```ts
await expect(validateReportArtifact(content, assets, extraAdviceDocx)).rejects.toThrow()
await expect(validateReportArtifact(content, assets, missingQuestionDocx)).rejects.toThrow()
await expect(validateReportArtifact(content, assets, swappedImageDocx)).rejects.toThrow()
await expect(validateReportArtifact(content, assets, changedMathDocx)).rejects.toThrow()
```
另测同名标题省略、重复blockRef、未知部件、隐藏文字、external关系、ZIP炸弹拒绝。
- [ ] 运行定向文件，确认失败后实现按冻结内容生成布局工具；基于现有writer扩展允许样式，而非重做固定模板。
- [ ] 校验器独立解析最终OOXML及实际media，逐序比较语义token/表格格位/数学AST；未知XML部件拒绝。不得只核对工具manifest或书签。
- [ ] 限制宽度、字号、图片裁剪、隐藏样式；不能表示的布局返回明确错误供Pi调整。
- [ ] 跑定向测试；用两种不同布局渲染同一内容并验证相同canonical hash、不同docx hash；Word全页及打印预览检查。提交 `feat: validate Pi report layout artifacts`。

## Task 3：内部执行API与持久幂等
**Files:** server.mjs、store.mjs、launcher-client.mjs、package文件；测试 `services/pi-report/server.spec.mjs`。
**Interfaces:** POST/GET遵守spec；`start(jobId)`/`kill(jobId)`/`status(jobId)`只传UUID，其他参数通过服务端固定任务清单取得。
- [ ] 测试同caller/task并发POST只建一个任务、不同inputHash返回409、未认证401、跨caller读404、超限413、未知字段400。
```sql
CREATE TABLE execution_jobs (
 id TEXT PRIMARY KEY, caller_id TEXT NOT NULL, task_id TEXT NOT NULL,
 input_hash TEXT NOT NULL, phase TEXT NOT NULL, state TEXT NOT NULL,
 generation INTEGER NOT NULL DEFAULT 0, container_id TEXT,
 manifest TEXT, error_code TEXT, created_at TEXT NOT NULL,
 UNIQUE(caller_id, task_id)
);
```
- [ ] `node --test services/pi-report/server.spec.mjs` 确认失败；实现事务insert-or-read比较hash，状态转换用generation CAS；验证体不可改变容器配置。
- [ ] 注入崩溃点：临时文件之后、rename之后、succeeded事务之前；重启确认/杀掉旧容器再恢复，不接受旧generation回调。
- [ ] 下载前验证artifact可读与hash；24小时清理排除运行任务与未提取产物。接口永不创建业务报告版本。
- [ ] 重跑测试，提交 `feat: add durable Pi execution API`。

## Task 4：Pi、公共DeepSeek和容器隔离
**Files:** agent.mjs、model-proxy.mjs、Dockerfile、launcher.mjs、compose；测试 `services/pi-report/isolation.spec.mjs`、`model-proxy.spec.mjs`。
**Interfaces:** 内容阶段输出现有ReportContent，布局阶段调用renderLayout；代理仅固定聊天路由，密钥仅在代理环境。拒绝任意baseURL、redirect和模型切换。
- [ ] 固定Pi和依赖版本/lock，读取本地已安装Pi的SDK文档核对实际API，制作仅固定工具的agent；内容工具与布局工具分阶段，生成环境不给shell/write通用工具。
- [ ] 先写代理工具调用透传、401、未知model、超量、重定向拒绝测试；运行 `node --test services/pi-report/model-proxy.spec.mjs`。
- [ ] 实现固定launcher的Unix协议，验证peer身份及job目录无symlink；容器配置完全服务端生成，HTTP服务无Docker socket。
- [ ] 镜像非root/read_only/cap_drop/no-new-privileges及资源上限；每任务关闭网络，通过专用 Unix socket 调用固定模型代理。测试失败不降低限制。
- [ ] 通过本地staging钩子集成受控启动。使用合成秘密标记测试读取其他任务/宿主标记、访问宿主gateway/DB/Redis/公网非代理端点均失败；容器自身/etc/passwd不算宿主越界。
- [ ] 只读核实公共DeepSeek路由后跑真实两阶段工具循环，记录resolvedModel、digest、次数/耗时；不输出凭据。若路由未配置，只完成离线部分并标阻断。
- [ ] 提交 `feat: isolate Pi report execution and model access`。

## Task 5：接入既有报告业务，验证发布恢复
**Files:** pi-report-client.ts、report-lifecycle.ts、report-worker.ts、prisma-report-store.ts、learning-report.nest-module.ts；测试 `backend/test/pi-report-integration.postgres.spec.ts`。
**Interfaces:** client `generate(job,source):Promise<ReportContent>` 和 `export(job,content,assets):Promise<Buffer>`；业务仍通过原ReportCommands、VersionReader和FileReader暴露。
- [ ] 基于现有ReportGenerator拆出可复用的来源/题答验证函数，Pi输出同样调用；不得绕过观察事实引用与练习独立检查。
- [ ] 写真实PG编排测试：导出失败旧版可读；重试不调用内容生成；导出完成后lease丢失不发布；两次并发重试和迟到旧结果仅一个有效发布。
- [ ] 实现client按attempt派生内部taskId，校验manifest与本地hash，容器外validator通过后私有文件安装，再事务发布。
- [ ] 接入开关仅影响报告生成，普通聊天和qwen模型路由不变；默认在联调中开启，生产随指定发布配置开启，不静默fallback。
- [ ] 使用真实登录、真实学习材料跑学生请求→家长在线全文→同版下载→撤权拒绝；长对话/跨天素材/历史版本覆盖，截图320/390/430和1024/1440。
- [ ] 提交 `feat: connect Pi execution to report lifecycle`。

## Task 6：正式CI、发布入口与生产验收
**Files:** deploy-pi-report.sh、deploy-domestic.sh、local-staging.sh、scripts/local-ci-plan.mjs及对应测试、部署文档。
- [ ] 将新增service映射到CI实际检查项，新增迁移/依赖/认证影响按规划器执行；不能把新目录漏出检查范围。定向测试先完成，稳定提交再请求/执行允许次数的正式CI。
- [ ] 发布脚本固定SHA/digest，配置凭据引用、目录和launcher权限，备份执行状态，健康与真实生成失败回滚服务镜像；不回滚业务数据库。
- [ ] 写发布脚本失败模拟测试：缺配置、镜像构建失败、健康失败停止后续发布，回滚使用上版compose和digest。
- [ ] 在允许的正式CI次数内执行 `bash scripts/local-ci.sh`；保存最终提交与组件证明。已有次数限制冲突时报告并等待，不擅自多跑或降级。
- [ ] 通过 `bash scripts/verified-pr.sh create "feat: deploy isolated Pi report service" <正文文件>` 创建关联#936正式PR；attach_artifact，核对head与证明。
- [ ] 精确版本完成评审和发布批准后调用正式发布入口；遵守environment审批，禁止临时SSH绕过。服务器Linux再次执行网络负测与真实DeepSeek Word生成。
- [ ] 按同一发布SHA验证学生/家长路径及Word打印预览，回写Issue证据。未完成时写明具体未验证项，不关闭Issue。

## 自查与交付记录
- spec来源/哈希/候选冻结→Task1；自由布局及篡改校验→Task2；执行幂等恢复→Task3；隔离/模型→Task4；业务同源发布→Task5；正式入口与服务器→Task6。
- 设计中每个新增能力都列为未勾选步骤；本轮未跑测试、未安装依赖、未改产品代码。
- 执行前先确认选定v1的受控布局范围；按当前会话串行执行建议，每项完成检查后继续。若阿磊选择子Agent方式再启用，不提前派发。

## 实施状态补充

实际进展与未完成项以 `docs/verification/2026-09-29-pi-report-progress.md` 为准；未完成整项的步骤继续保留未勾选，不把局部检查标为整体完成。
