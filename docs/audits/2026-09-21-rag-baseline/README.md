# 教材 RAG 初始迁移基线（2026-09-21）

## PR 范围：独立迁移演练工具

重建基线位于 `backend/scripts/fixtures/initial-baseline.sql`，不在正式 Prisma migrations 扫描目录内。重建器只生成该 fixture；演练脚本只将它注入自身创建的临时迁移副本。正式发布不引用或复制该 fixture，仓库既有迁移保持原样。

工具验收与迁移修复验收分开：本 PR 提供隔离重放与失败诊断，不宣称修好了完整链，也不提供生产基线登记。#728 的历史迁移修复、存量结构/账本核对和恢复副本验证继续保持未完成。

当前链包含两条五步学习建表迁移：`20260905170000_add_lesson_five_step_learning` 和 `20260906100000_add_lesson_five_step_learning`。后者重复建表，同时增加事件类型约束，不能简单删除或跳过。演练会在这里非零退出，并留下本次失败日志，不产生 PASS。`latest-main/` 保留此前 103 条链的失败记录；`original-90-migrations/` 仅为历史工作区证据。

演练仅在自建空库配置 RAG cutover 开关；不连接现有数据库，不降低生产搬表门禁。未来正式采用重建基线必须另行完成本文末尾的采用条件，不能直接将 fixture 复制进发布迁移目录。

## 原工作区演练结论与范围

原审计的空库故障已复现：第一条 `20260702010009_add_study_tasks_daily` 因缺少 `users` 报 P3018 / 42P01。当前工作区比原审计多两条迁移，故修复前为 89 条，新增基线后为 90 条。

历史演练向临时迁移集合新增 `20260701000000_initial_baseline/migration.sql`，保持当时增量迁移原文不变。该历史 90 条链已在独立 PostgreSQL 16.14 空库通过；未用 db push、未跳过或 resolve 任何迁移。没有连接生产数据库，没有部署或搬表。当前 rag 迁移仍只保留空命名空间。

## 来源与重建规则

这是**重建的前置结构基线**，不是声称找回了 7 月 1 日的真实数据库备份；目录日期仅保证排序早于第一条增量迁移。

- 固定 Git 提交：`b97bed83b946f74dedf82b1500b0fcd20e5ff0b9`（2026-08-12，Initial private source snapshot）。
- 来源：该提交的 `backend/prisma/schema.prisma`。
- Git blob：`ec0f6229806537f9a2bc8001d756d08958913706`。
- 源文件 SHA-256：`0542b1700facb1158ff16048dd41596b39d374b8383654bd3c2b9ba538b345f9`。
- 生成器：Prisma **5.22.0**，`migrate diff --from-empty --to-schema-datamodel <固定快照> --script`；仅生成 SQL，不连接数据库。
- 快照已包含六条 July 增量：从生成 SQL 排除 `study_tasks_daily`、`task_feedback`、`chat_message_feedback_v2` 的完整建表、索引和外键，以及 `chat_messages` / `chat_messages_v2` 的 `sources` 列。`correction` 随反馈表排除。它们由原六条迁移负责创建。
- 其余快照对象保留；不从当前 schema 生成基线，以免将后续对象提前创建。
- 无业务数据、种子账号、迁移回执或环境角色授权。普通 CREATE 遇到已有对象会失败，不用 IF NOT EXISTS 掩盖结构不一致。

确定性生成程序：`backend/scripts/rebuild-initial-baseline.py`。默认只写入工具 fixture SQL 文件；`--check` 只检查逐字节一致性。依赖 Git 中存在固定提交，浅克隆缺少该提交时会明确失败，不退回当前模型。该 fixture 不是正式迁移，不能直接部署。将来若经独立流程正式采用，已应用的基线不得重新生成后改写。

## 一键重放

需本机 PostgreSQL 的 initdb/pg_ctl/createdb/psql、Node、Python 3、Git 和安装好的 Prisma 5.22.0。正常使用 backend/node_modules/.bin/prisma；也可用绝对路径 `PRISMA_BIN` 指定同版本已安装 CLI。本次复用了本机 `/tmp/xiangyang-rag-729/backend/node_modules/.bin/prisma`，没有修改依赖或 lockfile。

在仓库根目录执行（输出到新的审计目录以保留本次证据）：

```sh
python3 backend/scripts/rebuild-initial-baseline.py --check
bash backend/scripts/rehearse-migrations.sh /tmp/xiangyang-baseline-replay-evidence
```

脚本不接受目标数据库 URL，清除继承的数据库环境变量，复制 schema/迁移到无 .env 的临时目录。它创建仅监听 127.0.0.1 的独立临时集群和两个空库；退出自动停止并删除自己的集群，保留本机 PostgreSQL 日志供失败审计。

1. 暂不带新增基线部署原链，要求出现 P3018、42P01 和 `users` 缺失。
2. 在第二个空库恢复基线并执行全部迁移。
3. 再 deploy 一次，要求 `No pending migrations to apply`，并运行 migrate status。
4. 将数据库中全部成功回执的 SHA-256/名称与磁盘迁移逐条对比；检查没有未完成回执。
5. 断言 live rag 教材表与 public 快照存在，rag 上 11 个版本保护触发器及同根 ready-pointer 外键存在，输出所有非内部触发器清单。
6. 输出与当前 Prisma 模型的只读差异，**不执行差异 SQL**。

## 原工作区证据（original-90-migrations/）

- `source-check.txt`：基线逐字节重建通过。
- `empty-migration-failure.txt`：修复前故障复现。
- `full-chain.txt` / `status.txt`：90 条迁移全部完成。
- `migration-sha256.txt` / `applied-sha256.txt`：磁盘与数据库回执完全一致（也固定了工作区中尚未提交的迁移内容）。
- `replay.txt`：重复 deploy 无待应用迁移。
- `objects.txt`：206 张 public 表（包含 Prisma 回执表），35 个非内部触发器，关键 RAG 结构断言通过。
- `current-schema-diff.txt`：诊断输出，包含 SQL 专有约束/索引差异以及其他历史模型漂移；不能直接作为修复迁移执行。
- `result.txt`：演练总结果。

## 已有数据库采用方案（仅文档，未执行）

新增前置迁移不能直接发布到已有数据库：Prisma 不会自动认定它已应用，普通 CREATE 会与存量表冲突。

1. 先取得目标环境的部署 SHA、完整迁移回执及校验和、只读结构导出（含函数/触发器/权限）、可恢复备份。在隔离恢复副本核验实际状态；本次未取得这些生产事实。
2. 按该库实际已应用的迁移前缀，在空库重放本基线和同一前缀，比较结构、约束、序列、索引与回执。当前完整链仍有模型差异，不能仅凭同名表存在或 migrate status 就认定等价。发现缺失/漂移需逐项归属并形成单独的修复方案。
3. 只有确认基线对象已经由历史方式建立、与已应用前缀匹配且恢复演练通过后，才可在另行批准的发布步骤中使用 `prisma migrate resolve --applied 20260701000000_initial_baseline` 登记基线；该动作只写迁移账本，不会创建对象。先在恢复副本验证。不得批量将未执行的后续迁移标记为 applied。
4. 再执行经审批的待应用增量；保留前后回执、校验和及对象比较结果。登记错误应停止后续发布，按备份/账本修复方案处理，不在生产盲目 reset、db push 或删除迁移历史。

本次验收是“完整 SQL 迁移链可从空库重放”，不是当前 ORM 与历史 SQL 零漂移验收，也不是跨 schema 搬表或生产兼容性验收。历史保护对象存在已确认；其全部业务行为、真实数据回填、生产角色授权、教材规模性能及跨 schema 后函数行为仍需原 RAG 迁移方案继续验证。

## 复跑证据隔离

演练脚本原子创建一个尚不存在的输出目录；已有目录（即使为空）立即拒绝。每次重跑须使用新目录，不覆盖或删除旧审计文件。该修复只约束证据归属，未解除 latest-main 的重复历史迁移阻断。
