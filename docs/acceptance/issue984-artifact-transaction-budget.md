# #984 教材产物原子事务预算验证

Spec: docs/specs/2026-10-09-textbook-artifact-transaction-budget.md

## 实际检查

2026-10-09，隔离 PostgreSQL xiangyang_staging，合成1字节来源、1正文/1block/1chunk。没有使用生产数据或教材原文。

- 修复前定向：1项失败，P2028；默认5000ms，实际6005ms。正文插入后延迟6秒，产物回滚。
- 修复后：版本单测、PostgreSQL版本契约及cutover非数据库契约共27项通过；当时6项cutover数据库契约未设对应变量而跳过。
- 补齐cutover真实PostgreSQL：11/11通过、0失败/0跳过；包括上述5项非数据库契约及6项真实数据库契约。去重合计33/33，零未执行项。
- AC-01：显式60000ms预算完成同一写入；1正文/1block/1chunk原子保存，状态只前进一次，current pointer保持null。默认预算的故障分支保持0正文，stateVersion不前进。
- AC-02：过期attempt拒绝；receipt/attempt单侧CAS失败回滚，终态回执失败回滚root/pointer，过期lease原子reclaim与重启续跑通过。

原始测试日志在任务私有.runtime/content-tabs目录保存（artifact-budget-before-fix.log、artifact-budget-after-fix.log、artifact-receipt-postgres.log），不提交原始环境/日志。前期夹具准备失败留证，不作为服务回归通过证据。

## 边界

只设置writeArtifacts私有产物事务的有限预算，不修改全局Prisma超时、Schema、认证、pointer或教材内容；不拆分事务。正式部分CI结果与发布/生产版本读回单独记录到Issue。生产浏览器限制尚在，真实AI模型路径未因此完成验收。
