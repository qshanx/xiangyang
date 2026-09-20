# 教材和 AI 教练切换到 rag（第二阶段）

本变更把 `scope.txt` 中的 33 个教材/RAG 模型映射到 `rag`。其余 Prisma 模型显式保留 `public`。教材 CRUD、解析、向量和目录、版本发布、AI 教练背景/检索通过同一 Prisma Client 使用 `rag`；手写 SQL 的版本锁及教材审计也显式指定 `rag`。不改变检索算法。

## 保留原数据的方式

第一阶段副本是静态快照，不能直接启用。本次迁移在一个事务内：

1. 锁住 33 张原表，等待在途事务结束；只接受空 rag 或带第一阶段标记的副本。
2. 用当前 public 数据刷新 rag 副本，覆盖副本中的过期内容，补齐新增、更新和删除；对所有列做双向 EXCEPT ALL 校验。
3. 交换命名空间：带原 OID 的正式表进入 rag，校验一致的副本留在 public。通过事务内临时命名空间避免表、索引和序列重名，提交后仍只有 public + rag。
4. 正式表的主键、检查约束、外键、触发器、索引及自增序列都随原对象保留。课程、题目证据等 public 外键自动跟随正式表 OID，避免重建漏项。
5. 更新依赖教材表的触发器函数 search_path，使其运行时 SQL 解析到 rag；遇到硬编码 public 的相关函数会拒绝切换、整体回滚。
6. public 副本禁止 INSERT/UPDATE/DELETE/TRUNCATE；不再作为业务数据源，也不会阻塞新业务外键。旧数据未删除。

序列通过事务性 ALTER SEQUENCE RESTART 校准，不用非事务性的 setval。脚本拒绝重复切换、非预期 rag 表、列结构漂移和活动副本触发器。

## 发布门禁：必须停旧进程后再切换

**这不是可在旧后端运行时直接执行的普通迁移。** SQL 要求会话参数 `xiangyang.rag_cutover=on`，默认 `prisma migrate deploy` 将拒绝执行，避免误上线。

国内生产发布脚本已接入维护窗口：目标构建和备份校验完成后，由 `apply-rag-cutover.cjs` 检查迁移状态、此前迁移是否齐全、PM2 进程和应用账号权限，持久化维护标记，停止 `xiangyang-backend`，再通过 psql 执行切换并补录 Prisma 迁移。生产盘点确认教材 worker 和定时任务都由该后端承载；若新增独立写入进程，必须先调整维护方案。脚本拒绝额外的向阳 PM2 进程以及停服后仍活动的数据库连接。

维护标记存在时，发布失败会保持后端停止，禁止自动恢复旧包；只有新应用、静态资源和真实 AI 教练验收全部成功后才清除标记。后续正常发布发现已完整切换则跳过交换。如果 SQL 已提交但迁移记录缺失，必须核对后补录，不能重复执行。

人工恢复时遵循同样的维护步骤：

1. 完成目标提交的相关验证，并获得该提交的发布授权；备份数据库并验证归档。
2. 停止所有旧版本业务服务、教材导入/解析/OCR/重建 worker 和定时写入，暂停请求入口；确保没有其他写入者。**仅暂停网页请求不够。**
3. 用已有生产 owner 凭据，在同一个数据库执行：

   ```sh
   PGOPTIONS='-c xiangyang.rag_cutover=on' psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 \
     -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql
   npx prisma migrate resolve --applied 20260920220000_activate_rag_schema
   ```

   工作目录为 backend。连接串取自私有环境配置，不能写入日志。不要直接依赖 Prisma 引擎读取 PGOPTIONS。
4. 标记迁移后启动该提交的新后端和 worker，验证教材列表、上传/版本发布、课程绑定、AI 背景及检索。验证通过后恢复入口。
5. 保留 public 副本，删除必须另获用户确认。

如果 SQL 失败，事务回滚、旧数据与表身份不变。SQL 成功但 `migrate resolve` 失败时保持维护状态，先核对 rag 正式表和 public 只读标记，再仅补录迁移记录，**不要重跑交换脚本**。

**数据库切换成功后不能自动回滚到旧应用包**：旧包会读到冻结副本、写入被拒绝。此时保持维护状态，修复向前发布；如需数据库恢复或反向迁移必须单独制定和授权，不能以旧快照覆盖切换后的新数据。

## 权限与保留表

迁移保留正式表原有 owner 和 ACL，不授予 DBeaver 账号新权限。应用连接角色还需已有 rag USAGE；生产当前数据库 owner 可使用。若另有独立运行账号，发布前必须核实它的 rag USAGE 和原表读写权限，缺失时单独授权。

public 同名副本不再由 Prisma 模型管理。**禁止在含这些保留副本的环境执行 `prisma db push --accept-data-loss` 或直接执行自动生成的 DROP TABLE**。后续 Prisma 迁移的 diff 必须人工剔除删除保留表的语句，直到用户确认第三阶段清理。

迁移不会移动教材文件或改变 storageObjectRef/filePath，文件仍使用已有存储。词汇学习、课程、章节、教学知识点和学生业务数据继续在 public。

## 定向验证

```sh
cd backend
npx prisma validate
npx prisma generate
npm run build
bash scripts/test-rag-schema-cutover.sh
bash scripts/test-with-isolated-postgres.sh --database-only
node --test --require ts-node/register test/conversation-context.spec.ts \
  test/course-content-binding.service.spec.ts test/document-versioning.service.spec.ts \
  test/document-version-write-cutover.spec.ts
```

切换测试仅创建本机临时 PostgreSQL，覆盖空 rag/已有第一阶段副本两种状态、维护门禁、中途失败回滚、重复执行拒绝、数据增删改补齐、OID/跨域外键、自增、旧副本写保护、实际 AI 上下文及词面检索、ready 版本不可变保护。不调用外部模型，不代表线上真实模型验收。
