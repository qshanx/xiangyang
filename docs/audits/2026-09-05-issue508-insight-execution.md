# Issue #508 执行记录：画像并发一致性前置修复

主需求：https://github.com/Seekers2001/xiangyang/issues/508

基线：5feae9f32a12b5c8332a17a7e8f593b3b947a3e3。原工作区的未提交功能未纳入本分支。

## 范围与剩余工作

本次先实现总需求中已确认且不依赖教材分类的“较旧计算不能覆盖新画像”。这不是 #508 全量实现，也不能据此关闭总需求。公共题库教学分类、命名测试上传识别、知识点与教材精确关联、完整逐次作答统计、强化结果到画像的规则及性能优化仍待完成。

Issue 的学生逻辑隔离或独立物理数据库决策尚未收到答复，本次沿用现有隔离结构，不进行数据库拆分。首期教材样本、部分得分与多知识点归因、公共题库审核范围、上传格式等仍在总需求记录中明确待决。

## 变更

- 在读取事实前捕获当前画像；事务内的更新回调比较该画像与最新状态，冲突回滚凭证后重算，最多三次，耗尽后由原 Outbox 重试。
- 比较使用结构等价，不给 opaque token 排序，不以“题目序号”或“成绩只升不降”作为保护条件。
- 内存 Store 去除事务模拟原子段内的 await，避免同时重放同一事件时出现有凭证却读到旧空快照的竞态。
- 保持学习事实的唯一权威，不改画像算法、不新增数据库、Schema 或对外 API。

## 验证

1. 新增旧计算晚提交回归，修复前失败：预期覆盖两条事实，实际退回一条；修复后通过，并验证新的错误作答仍让掌握指数从 60 降为 25。
2. 新增同一事件同时投递回归，内存 Adapter 修复前报 `learner_insight_receipt_without_snapshot`；修复后返回一次 applied、一次 duplicate。
3. 四个定向文件 14/14 通过；后端类型检查与 Nest 构建通过。
4. 专用本机 PostgreSQL 16 按当前完整 Prisma Schema 建库；两个独立 Prisma Client 使用真实 Store，验证旧计算交错、跨学生独立快照、重复消费、重建和事务异常回滚后重试。通过。事实读取使用合成 InMemoryLearningEvidence，这不是从学生页面到真实 Evidence 写入的完整端到端验收。
5. 最终代码全量原始 Node 测试入口：1344 项，1141 通过、178 失败、25 跳过；同环境未修改的基线 5feae9f：1341 项，1139 通过、178 失败、24 跳过。按失败测试名称逐项比较，失败集合一致，无新增或消失的失败。包含缺失教材验收文件、测试运行器兼容及其他未改动测试失败；未将全量标绿。此处使用 `node --test --test-concurrency=4 --require ts-node/register test/*.spec.ts`，不是 CI 排除/基线包装脚本。额外的数据库测试在原始全量入口未配置专用 URL 时跳过，已另行连接专用数据库验证通过。

定向命令：

```sh
node --test --require ts-node/register test/learner-insight-interface.spec.ts test/learner-insight-prisma.spec.ts test/learner-insight-events.spec.ts test/learner-insight-json-roundtrip.spec.ts
node node_modules/typescript/bin/tsc --noEmit --pretty false
npm run build
```

真实数据库回归：先在独立本机 PostgreSQL 中创建 `issue508` 测试库并应用当前 Prisma Schema，再设置 `ISSUE508_TEST_DATABASE_URL` 运行 `test/learner-insight-postgres.integration.spec.ts`。该变量仅接受 `postgresql://127.0.0.1` 对应主机和 `/issue508` 库名（URL 可包含本地合成账号）；未配置时跳过。不使用生产凭据。

## 独立审查

审查固定比较 `5feae9f32a12b5c8332a17a7e8f593b3b947a3e3...5be87b8`，后续仅补充本执行记录的验证结果。

- Standards：0 项规范违反、0 项有实质影响的代码气味；事实只读、锁内比较和凭证回滚符合现有 ADR。
- Spec：本前置修复发现 0 项确定性缺陷或额外范围；#508 全量需求仍部分完成，不能关闭总需求。真实 PostgreSQL 回归使用合成事实源，不代替完整用户路径验收。

## 兼容与回滚

只改变内部消费者的并发冲突处理；无迁移和数据回填。回滚二进制不会丢失事实或改变表结构，但会恢复旧的画像覆盖风险。持续高竞争下三次重算后可能仍失败，由原事件机制保留并重试；本次没有性能压测或新鲜度 SLA 结论。尚未部署生产。

## 发布准备

阿磊随后明确要求部署 PR #509。与最新 main `64c8aaa1ac542d2f353a25ae94377129cb7e8efa` 合并时，仅 `ARCHITECTURE.md` 和 `PROJECT_LOG.md` 的新增记录冲突，保留两侧内容；画像源码无冲突。最终合并工作树画像 14/14、主干错题相关 31/31、前端计时回归 1/1、前后端构建通过。发布前公开健康入口返回 operational、database connected。

沿用已存在的 `deploy-domestic-production.yml` 标签发布通道，保留 main 祖先校验、production 环境、受限发布入口、备份、迁移与健康检查。本次未修改工作流或门禁。这里只记录发布准备，最终 SHA、运行结果及恢复点在 PR #509 与 Issue #508 回填。
