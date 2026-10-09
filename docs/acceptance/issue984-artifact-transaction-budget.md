# #984 教材产物原子事务预算验证

Spec: docs/specs/2026-10-09-textbook-artifact-transaction-budget.md

## 实际检查

2026-10-09，隔离 PostgreSQL xiangyang_staging，合成1字节来源、1正文/1block/1chunk。没有使用生产数据或教材原文。

- 修复前定向：1项失败，P2028；默认5000ms，实际6005ms。正文插入后延迟6秒，产物回滚。
- 修复后：版本单测、PostgreSQL版本契约及cutover非数据库契约共27项通过；当时6项cutover数据库契约未设对应变量而跳过。
- 补齐cutover真实PostgreSQL：11/11通过、0失败/0跳过；包括上述5项非数据库契约及6项真实数据库契约。去重合计33/33，零未执行项。
- AC-01：显式60000ms预算完成同一写入；1正文/1block/1chunk原子保存，状态只前进一次，current pointer保持null。默认预算的故障分支保持0正文，stateVersion不前进。
- AC-02：过期attempt拒绝；receipt/attempt单侧CAS失败回滚，终态回执失败回滚root/pointer，过期lease原子reclaim与重启续跑通过。

脱敏原始输出已附于[专项日志目录](issue984-artifact-budget-logs/artifact-budget-frozen-verification.log.md)，同时保留默认预算失败、首次6项跳过和补齐回执结果。仅替换本机工作区路径，未删测试输出。前期夹具准备失败在私有运行目录留证，不作为服务通过证据。

## 边界

只设置writeArtifacts私有产物事务的有限预算，不修改全局Prisma超时、Schema、认证、pointer或教材内容；不拆分事务。正式部分CI结果与发布/生产版本读回单独记录到Issue。生产浏览器限制尚在，真实AI模型路径未因此完成验收。

## 审查补证与版本绑定

首次Standards失败、Spec为not_verified，原因是AC-02验证合同和快照内原始证据不足；[原审查](issue984-artifact-budget-logs/initial-standards-review.json.md)及[Spec结果](issue984-artifact-budget-logs/initial-spec-review.json.md)保留。已补明确前置/操作/回读/失败/恢复合同；未修改后端实现或测试。

在已提交代码5b11e8ad6f0327f73c5f453937c1e8767e986bbb上（仅本证据文档待提交）正式再次封存33/33零跳过；记录四个实现/测试SHA256，并检查执行前后未变化，时间和退出0见[完整输出](issue984-artifact-budget-logs/artifact-budget-frozen-verification.log.md)。历史日志没有Git SHA，不据此伪造版本绑定；以此次明确封存及该代码提交成功backend CI为实际版本证据。该次仅文档提交不改变这些源码哈希；随后为补齐旧worker实际写入拒绝证据，另修改回执测试并重新封存，旧日志继续保留作为历史结果。生产尚未发布或续跑，不宣称线上通过。

补证轮Standards通过、Spec确认AC-01通过，但发现原reclaim测试仅重试reclaim而未用旧token写入，AC-02仍not_verified。保留[完整结果](issue984-artifact-budget-logs/evidence-spec-review.json.md)。本轮仅在该真实PG测试中用最新stateVersion和旧token实际writeArtifacts，明确要求409 worker-attempt错误，并回读receipt/version未变、三类产物零条及pointer为null；服务实现不变。新的源码哈希/33项执行结果另行封存，未伪造旧证据符合新测试。

最终执行版本fff17851（含旧worker实际写入断言），两个数据库变量均启用：33/33、0失败/0跳过、退出0；[原始封存输出](issue984-artifact-budget-logs/artifact-budget-late-worker-verification.log.md)记录四个源码/测试哈希及执行前后不变。服务实现与5b11保持相同，回执测试hash按新版本记录，不用旧证据冒充新测试。后续本条纯文档提交未改变这些代码。AC-01/02据此完成专项验证，独立重审及正式CI仍按实际结果登记。
