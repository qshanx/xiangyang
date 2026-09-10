# 后端全库回归修复记录 · 2026-09-10

## 范围和基线

本次按“修复发布记录中的 182 项回归失败”执行，在独立工作区、已部署提交 `d73854d3f506cff7e756398d90798f0494d58200` 上复现。没有改动主工作区的其他任务，也没有连接生产数据库、切换模型、修改生产 Key 或再次部署。

原记录中的“既有失败”仅表示发布时观察到的问题，不能等同于全部都是无害的旧测试。本次区分了实际缺陷、接口演进造成的测试失配和未准备好的测试环境。

## 实际修复

- 学习足迹：活动权限校验错误地要求 `learner_insight.read`，导致已获 `learner_activity.read` 的合法请求被拒绝。按实际视图校验对应能力，保留本人和授权范围检查。
- 错题追问：普通及流式追问补入当前年级名称；不传学生档案对象，也不将年级快照固化到历史消息中。
- 错题学习地图：简单题采用分节格式时，缺少“完整解题”或“易错点”的响应不能再被当成完整讲解保存；保留无分节的简明回答支持。
- 教学复盘游标：释放租约时真正删除可选字段，避免内存持久化对象留下值为 `undefined` 的键。

## 模块边界修复

- 上传错题的状态写入、课后错题入库移入纠错模块；保留原事务、学生归属条件和并发版本比较，不改掌握判定规则。
- 旧错题列表使用专用兼容接口，不再用公开生命周期 token 调用未声明的答题数据方法。旧页面返回格式保留，答案字段不进入公共生命周期接口。
- 五步学习提供只读的安全概览接口，教师、家长控制器不再自行实例化持久化实现；原有权限检查保留。
- 教师题组列表与预览由学习核心统一处理。授权教材范围、学生名单、固定五题、版本校验、选题快照和幂等预览收据保持原语义。新增测试覆盖越权学生、错误知识点、过期题目及重复请求。
- 精确收窄持久化依赖类型；修正注释、同模块端口被架构扫描误判的情况，保留对外部持久化依赖的禁用检查。

## 测试修复原则

补齐真实接口新增的依赖、鉴权上下文、证据签名、日历策略、投影版本与持久化身份；将不适用于当前 Node 测试运行器的 Jest 断言和导入改为原生测试断言。测试数据按现行契约修正，未通过重写业务规则、制造教材文件、增加跳过或增加失败豁免来获得通过。

## 验证结果

| 阶段 | 测试数 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: | ---: |
| 已部署版本复现 | 1588 | 1375 | 182 | 31 |
| 第二轮完整回归 | 1671 | 1575 | 65 | 31 |
| 第三轮完整回归 | 1843 | 1783 | 28 | 32 |
| 第四轮完整回归 | 1875 | 1843 | **0** | 32 |

测试数增加主要来自原先被编译、加载错误挡住的测试重新执行，另新增 4 项教师预览回归。完整回归使用 `npm test`，未使用“减去已知失败”后的成功状态充当全绿。

- 模块边界、装配与相关接口：70/70。
- 教师预览新增回归：4/4。
- PostgreSQL #107：3/3；实际迁移约束、同源引用、防篡改及失败回滚在独立临时 PostgreSQL 验证。
- CI 独有家长日历 HTTP 验收：1/1；保留真实 JWT、角色守卫、异常过滤器和禁止共享缓存检查。
- 最终后端构建：通过。
- 无历史失败豁免 CI：1810 项，1778 通过、0 失败、32 跳过；包含 CI 独有 HTTP 验收，剔除的 10 个教材数据测试文件已在上面的完整回归中执行。
- `git diff --check`：通过。

## 本机复现

要求已安装 Node 依赖、可执行 `pg_ctl/initdb/createdb/psql`，并保留 Git 历史。全量教材验收还依赖本机真实的 `backend/reports` 证据文件；这些含教材或历史会话的资料不提交 Git。当前独立工作区使用已有真实证据目录的链接，没有生成替代样本。

在 `backend` 目录执行：

```sh
# 完整回归，包含教材证据测试
bash scripts/test-with-isolated-postgres.sh

# CI 代码回归，另包含家长日历 HTTP 验收
bash scripts/test-with-isolated-postgres.sh --ci

# 单独验证数据库启动、迁移约束、用例和自动清理
bash scripts/test-with-isolated-postgres.sh --database-only

npm run build
```

脚本每次建立新的本机临时 PostgreSQL 集群和数据库，绑定回环地址，退出后停止并清理，不使用外部 `DATABASE_URL`。因仓库迁移起点不含完整建库结构，先用 B1 之前的真实 schema 初始化，应用 B1/#107 的真实迁移，再补齐当前字段，并恢复被 Prisma 结构同步替换的三条迁移约束。脚本不重新生成共享 Prisma Client。

已清空 `ci-known-failure-baseline.txt` 的历史失败条目，并用新建临时库完整复跑 `--ci` 验证零失败。直接执行 `npm run test:ci` 时必须自行提供正确的 `ISSUE107_DATABASE_URL`；缺少独立数据库应失败，不能再依靠历史豁免放行。上述 `--ci` 入口会自动提供该环境。

## 未执行的可选验收

32 项仍按原测试的 opt-in 条件跳过。这不代表以下真实数据库、并发或浏览器场景已验收。本次没有新增跳过条件；多显示的一项是身份游标测试恢复加载后显示的旧 opt-in 项。

- isolated PostgreSQL persists observations and computes filtered aggregates
- course-content binding audit is dry-run only, emits a resumable redacted checkpoint and never writes
- PostgreSQL #108 binding migration enforces ready ranges, same-source scope and durable audit receipts
- PostgreSQL #108 concurrent active binding inserts converge to one scope row
- PostgreSQL reservation makes two online commands with one KB/hash share exactly one root（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume（ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract）
- opt-in PostgreSQL integration fixes cross-instance pages, TTL cleanup, cursor binding and database constraints
- lifecycle audit is read-only, accepts a migration baseline and rejects a broken event chain
- opt-in dedicated PostgreSQL locks User then UserRole with a 1500ms failure boundary and no partial account writes
- opt-in dedicated PostgreSQL accepts at most one concurrent same-old-password change
- opt-in dedicated PostgreSQL rejects an account command after committed parent-role revocation
- opt-in dedicated PostgreSQL lets an account command holding User and UserRole finish before revocation commits
- opt-in dedicated PostgreSQL serializes same-field, cross-field and profile-password account commands without lost writes
- opt-in dedicated PostgreSQL rolls back successful writes when audit fails and maps rejection-audit failure to unavailable
- opt-in dedicated PostgreSQL keeps two parent actors isolated while a shared account reads the same User fact
- PostgreSQL: delayed consumption retries without losing new facts or crossing learners
- PostgreSQL: learner attempt facts and published question RAG evidence keep profiles and textbook evidence replayable
- issue #49A PostgreSQL lifecycle: owner FK, locks, leases and crash recovery（ISSUE49_DATABASE_URL is required）
- opt-in dedicated PostgreSQL integration serializes durable round commands and rolls back a failed switch
- opt-in PostgreSQL integration proves cross-target and resume races plus database constraints
- opt-in PostgreSQL validates #57 Shanghai backfill expression, audit gate, constraints, revision and calendar keyset
- opt-in PostgreSQL validates #63 future pending partition, revision invalidation and overdue composite keyset
- PostgreSQL: question taxonomy migration preserves normalized textbook editions, import batches, and versioned test sets
- private learning projects retain conversation snapshots and retries across reloads
- PostgreSQL #43 migration preserves legacy publications and adds bounded worklist support
- PostgreSQL #23 migration enforces scope, target, and feedback durable identities
- 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL
- PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认

## 交付状态

这是本地回归修复及验证，尚未部署、未做本批变更的线上页面验收。完整回归日志：`/private/tmp/xiangyang-regression-round4.log`；基线：`/private/tmp/xiangyang-regression-baseline.log`；独立数据库脚本验收：`/private/tmp/regression-postgres-runner.log`；无豁免 CI：`/private/tmp/xiangyang-regression-ci-final.log`。

本地分支：`codex/backend-regression-182-fixes`。
