# 数据库整体架构与对抗性审查

审查日期：2026-09-05。对象：向阳当前工作区，Git HEAD `2e144703`，分支 `codex/bootstrap-notification-cursor-secrets`，包含未提交改动。

> 历史记录，非当前整改清单。2026-10-13 仅修正引用：以下源码链接固定到首次收录本报告的归档提交 `906857f9`，原行号作为历史线索保留，不作为归档或当前源码的精确行号。原审查含未提交改动，归档提交不能完整重建当时工作区；本轮没有复跑数据库实验或认定问题仍存在。当前边界查根 [ARCHITECTURE](../../ARCHITECTURE.md)，执行前重核版本与 Issue。

**结论：保留 PostgreSQL 模块化单体架构，优先修复迁移与异步消费可靠性。当前代码体现了较好的领域一致性设计，但还不能证明数据库能在新环境被完整重建、在持续故障下继续推进、或在整机损失后完整恢复。**

本次读取源码、Prisma schema、74 个迁移的相关定义、部署与备份脚本；在独立临时 PostgreSQL 16 中使用合成数据做故障实验。没有读取真实环境变量、学生数据、教材原文或生产备份，没有连接线上数据库，也没有修改业务代码。下述优先级针对整改顺序，不表示线上已经发生事故。

## 1. 当前架构判断

当前 schema 有 **175 个模型、85 个 Json/Json? 字段**，模型文件 4,252 行；头部“42 个模型”说明已过时。这些是代码规模统计，不是线上表数或数据量。

```mermaid
flowchart TD
    U[学生 / 家长 / 教师 / 管理端] --> A[NestJS 授权与业务模块]
    A --> C[课程 / 知识库 / 题库 / 身份关系]
    A --> L[学习流程 / 作答 / 任务 / 错题]
    L --> T[同一数据库事务]
    T --> E[LearningEvidence 学习事实]
    T --> O[LearningEventOutbox 事件]
    O --> P[应用进程中的定时分发器]
    P --> I[画像 / 周期总结 / 通知等派生状态]
    I --> V[授权后按角色裁剪的读视图]
    C --> D[逻辑文档 / 不可变版本 / 当前检索指针]
    D --> R[RAG 检索]
    F[本地文件与私有附件存储] --- D
```

上图是相关核心链路，并非所有旧入口都已完成迁移。业务表、事实、队列和派生状态共用 PostgreSQL；文件字节另存。独立 AI Gateway 不是业务数据权威。

值得保留的设计：

- 学习事实与 Outbox 在同一事务写入；幂等键配合载荷指纹，避免重试悄悄改写原请求。见 [Evidence adapter（原行 174）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/learning-core/evidence/adapters/prisma-learning-evidence.ts)。
- 每个学生的 Evidence 流有顺序号和行锁；Insight 消费使用学生级 advisory lock，并把消费凭证与快照同事务提交。不能把事件重复投递直接推导为画像重复累计。见 [Insight store（原行 58）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/learning-core/insight/adapters/prisma/prisma-learner-insight-store.ts)。
- 文档版本、检索代次、当前指针分离，并在迁移中用触发器保护 ready 版本。历史引用、重建和回退有合理基础。
- 三端通过授权后投影共享学习事实，比每个端各自维护一套成绩与任务状态更容易保持一致。

175 个模型本身不是拆库依据。现阶段优先维护“哪些模块可以写哪些表”，尤其区分事实、工作流状态、派生视图和临时回执；不建议仅因表多引入微服务、分库或独立消息中间件。

## 2. 已确认问题

### F1 · P1：当前会话字段缺少可部署迁移

**触发方式：在没有人工补列的旧库上，仅运行仓库迁移，再部署当前生成的 Prisma Client。**

当前 schema 新增 `ChatSession.instructionVersionId`，映射 `chat_sessions.instruction_version_id`；`StudentChatSessionService` 的会话读取和 CAS 更新已使用它。扫描当前迁移目录，没有创建该列的 SQL。部署执行的是 `prisma migrate deploy`，不会根据 schema 自动补列。因此会话读取可能直接因缺列失败，影响范围不局限于指令切换。

证据：[schema（原行 1593）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/prisma/schema.prisma)、[会话读取与更新（原行 30）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/student/student-chat-session.service.ts)、[部署迁移（原行 145）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/deploy/scripts/deploy-domestic.sh)。这是当前未提交工作区的发布缺口，未确认线上缺列。

建议：补增量迁移及外键，先迁移再发布应用。验收必须从旧版本结构升级后执行会话创建、列表、指令绑定，不能用当前 schema 建出的新库代替升级验证。

### F2 · P1：迁移链缺少基础建库基线

**触发方式：用仓库迁移在空 PostgreSQL 中重建数据库。**

首个迁移创建 `study_tasks_daily` 后立即引用 `users`，但当前迁移历史没有创建 `users` 的基础步骤。在临时 PostgreSQL 16 实际执行首个迁移，结果为：

```text
CREATE TABLE
CREATE INDEX
CREATE INDEX
ERROR: relation "users" does not exist
```

证据：[首个迁移的外键（原行 31）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/prisma/migrations/20260702010009_add_study_tasks_daily/migration.sql)。

这意味着环境重建依赖额外旧库结构或未固化步骤。它不证明已有生产库升级一定失败，但说明仅靠现有迁移链不能重建系统。

建议：固化“引入迁移前”的准确基础 schema，建立 baseline；对已有库先核验结构，再登记相应基线状态。不要直接把最终 schema 当成初始迁移后再重放全部增量。验收：空库完整迁移成功，以及旧库升级成功，两条路径都保留证据。

### F3 · P1：开发建库路径绕过数据库级业务保护

**触发方式：按开发文档使用 `prisma db push` 创建环境，然后把它当作完整生产结构测试。**

开发文档第 83 行要求 `db push`，但文档版本不可变、课程范围校验、部分唯一索引等保护写在手工 migration SQL 中，不在 Prisma schema 中。临时库按当前 Prisma schema 生成 SQL 并建库成功，共有 175 个模型对应的表结构，但查询非内部触发器数量为 **0**。该实验没有执行迁移，正是用来验证 schema-only 路径的保护缺失。

证据：[开发初始化（原行 80）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/docs/README-dev.md)、[ready 版本不可变触发器（原行 157）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/prisma/migrations/20260828110000_add_document_versioning_b1/migration.sql)、[课程范围保护（原行 39）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/prisma/migrations/20260829120000_add_course_content_scope_bindings/migration.sql)。Prisma 官方也要求将 schema 不支持的数据库功能纳入自定义迁移：[官方说明](https://docs.prisma.io/docs/orm/prisma-migrate/workflows/unsupported-database-features)。

建议：集成测试库和预发布环境统一走完整迁移，`db push` 仅用于明确标记的临时原型。CI 除结构差异外，还需检查 `pg_trigger`、关键 CHECK、部分唯一索引，并实际尝试修改 ready 文档、写入非法范围和重复 active scope，确认数据库拒绝。

### F4 · P1：持续失败事件可以阻塞后续正常事件

**触发方式：至少一个批次的旧事件在消费时持续抛错。**

Outbox 按 `occurredAt, id` 选择最旧的 100 条，失败后固定延迟 5 秒再试，Pump 同样每 5 秒运行。普通消费异常没有最大尝试次数或自动隔离；已存在的 parked 逻辑主要处理未知事件、非法载荷或部分无订阅者场景，不能解决这个问题。

临时 PostgreSQL 使用当前 Prisma Outbox adapter 和 dispatcher，放入 100 条持续失败事件及随后 1 条正常事件。将分发时钟每轮推进 6 秒，三轮结果均为：

```text
selected=100, published=0, failed=100
正常事件：status=pending, attempts=0, 实际投递次数=0
```

只要这一失败条件持续，最旧批次会反复占满候选，后面的正常事件无法推进；画像或通知可能长期停留在旧状态，业务写入本身仍成功。

证据：[候选排序（原行 39）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/learning-core/events/adapters/prisma/prisma-learning-event-outbox.ts)、[失败重试（原行 38）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/learning-core/events/implementation/learning-event-outbox-dispatcher.ts)、[Pump 参数（原行 13）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/learning-core/events/adapters/nest/learning-event-outbox-pump.ts)。

建议：加入退避、失败预算、隔离与人工重放；调度需要让新事件得到处理机会。隔离后，依赖顺序的消费者仍须检测缺口，不能跳过必要前置事实后宣称投影完整。监控 pending 最长等待时间、parked 数量及投影新鲜度。验收使用同一故障场景，要求正常事件在约定时间内处理，故障事件保留且可重放。

### F5 · P2：RAG 查询成本随候选数据和历史版本增长

**触发方式：同一知识库逐渐积累更多教材分块、ready 历史版本和检索代次，并发生并发提问。**

旧向量保存在 JSON metadata，新向量也使用 Json 字段。检索通过 `findMany` 读取候选向量及正文，在 Node 中计算相似度并排序。新版本路径在 SQL 中筛选 ready 状态，拉回结果后才按 current-ready pointer 和 retrieval pointer 过滤；历史 ready 数据也可能先传输到应用再被丢弃。词法检索同样拉回候选正文计算。

证据：[旧向量读取与应用内计算（原行 349）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/rag/retrieval.service.ts)、[版本向量读取后过滤（原行 603）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/src/rag/retrieval.service.ts)、[向量 Json 字段（原行 1045）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/prisma/schema.prisma)。

判断限度：这是源码可确认的扩展性风险，未测生产数据量、执行计划或延迟，不能据此宣称线上已慢或必须立即迁移向量数据库。

建议：先将当前版本、当前检索代次及课时范围下推到数据库，减少无效候选与正文传输；再用合成规模数据量测。若仍超出容量目标，再评估数据库内全文/向量检索与索引。不要简单对未排序结果加 `take`，那会静默损害召回。

## 3. 需要区分的架构边界

| 对抗场景 | 本次判断 | 后续验收 |
|---|---|---|
| 两个分发器同时领取同一事件 | 临时 PG 已复现：1 行事件投递 2 次，两个分发器都报告 published=1。目前无数据库领取租约；但至少一次投递本就允许重复，不能据此认定事实重复 | 扩多实例前检验每个消费者的事务幂等；需要降低重复负载时增加租约/CAS 领取，完成统计须依据实际更新数 |
| 运行脚本直接 UPDATE/DELETE 学习事实 | Evidence 的追加式约束主要由模块入口维持；迁移中未发现对应不可变触发器或独立 DML 权限收敛。文档版本有更强的数据库保护 | 明确运行账号、迁移账号、审计维护账号；对审计事实采用受控更正事件，必要时限制直接改写。未读取生产角色权限，不能断言生产账号权限 |
| 将知识库或 Project 当作租户安全边界 | 当前学生策略明确允许读所有 active 教材，且已有测试固定这一行为；它是当前产品语义，不是本次发现的越权漏洞 | 在引入私有学校资料或付费内容前，新增明确可见范围及授权模型。不要把现有 Project 关系误认为租户隔离 |
| 大量 JSON 与软引用 | 快照、命令回执使用 JSON 有合理原因；175 张模型和 85 个 JSON 字段不自动代表设计错误 | 区分不可变快照与需要查询约束的业务字段；例如学习流程的 learner/lesson/course 引用，应逐项确认是否需要 FK、同属关系约束或受控历史保留 |
| 线上恢复到故障前状态 | 仓库证明发布前有逻辑 dump、大小与哈希校验及 `pg_restore --list`，另有恢复脚本；这些不能证明完整恢复演练、异机备份或数据库与附件一致恢复已经完成 | P1 待核验：验证异机保存、附件/不可变文档对象清单、隔离恢复、恢复后用户路径，并量出允许丢失时间与恢复耗时 |

备份证据：[备份生成与校验（原行 121）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/backend/scripts/backup-postgres.ts)、[发布前备份（原行 143）](https://github.com/qshanx/xiangyang/blob/906857f9edcbd524eebd6175111b9a44797bd41d/deploy/scripts/deploy-domestic.sh)。发布失败脚本主要恢复应用文件；数据库变更须按各迁移的兼容方案处理，不能默认恢复旧应用就等于数据库回滚。**不要为回滚应用而直接恢复旧 dump 覆盖发布期间的新写入。** 若业务需要时间点恢复，应另建物理基础备份与连续 WAL 归档，现有逻辑 dump 不能替代它：[PostgreSQL 16 官方说明](https://www.postgresql.org/docs/16/continuous-archiving.html)。

## 4. 建议整改顺序与通过条件

1. **先收敛建库与升级链路。** 补 F1 的会话列迁移、F2 的 baseline，统一 F3 的环境初始化。通过条件：空库重建、旧库升级、关键约束拒绝非法写入、会话用户路径均通过。
2. **修复事件持续失败下的推进能力。** 保留现有事务 Outbox，补隔离、退避、公平调度与告警。通过条件：100 条失败事件不阻塞后续正常事件；并发与宕机重放不重复改变业务结果。
3. **完成一次数据库与文件联合恢复。** 在隔离环境恢复合成或经批准的数据，核验事实、画像重建、教材引用和附件读取，记录恢复耗时与可恢复时间点。
4. **最后依据负载优化检索。** 先下推当前版本筛选，再对候选规模、历史版本数、并发数做量测；依据结果决定索引或存储升级。

建议维持一个 PostgreSQL 权威业务库，按身份授权、内容版本、学习事实与流程、派生视图、基础设施队列五个责任域整理表所有权。先做表与写入模块的映射、约束目录和保留策略，不必立即移动 SQL schema 或拆服务。

## 5. 验证记录与限制

- 临时 PostgreSQL 16：首个迁移在空库因缺少 `users` 失败，已复现。
- schema-only 结构加载：成功；非内部触发器数量为 0。
- 当前源码 + 临时 PostgreSQL 合成队列：持续失败批次导致正常事件三轮未被选中，已复现。
- 当前源码 + 临时 PostgreSQL 双分发器：一条事件投递两次，已复现；未推断消费者一定重复入账。
- 现有定向测试：`learning-events-outbox.spec.ts`、`learning-evidence-range-snapshot.spec.ts`、`student-kb-access.spec.ts`，**9/9 通过，无跳过**。这也说明已有成功路径测试没有覆盖本次构造的持续故障。
- 未进行全量回归、生产结构比对、线上角色权限审计、生产执行计划/容量测试或灾备演练。未确定的线上情况均按待核验处理。

审查产物只新增本报告；已有工作区改动保持原样。
