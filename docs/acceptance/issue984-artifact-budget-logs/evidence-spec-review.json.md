# 补证轮审查：spec

```json
{
  "head": "4c0dba900943bb4a5c15c35a2a8c5bea36014301",
  "tree": "9e631ccf99a74af9a240436aa94ad7d6237454f7",
  "base": "08fff2cbfc580455e0775ca3365727dd2f79ec1e",
  "requirementsHash": "95a423164176c1609b13c36868fcaae499411edbd509eaf1ddda4be626b38664",
  "reviewPolicyHash": "96aa34b6ceb142466434159a70c64c1f647292dcab158f97f4b46a37538e0af0",
  "verdict": "not_verified",
  "findings": [
    {
      "priority": "P1",
      "message": "AC-02 尚缺真实 PostgreSQL 中 reclaim 后旧 worker 被拒绝的执行证据。对应测试只验证换 token、重复 reclaim 拒绝及状态同步，没有用旧 worker 凭据执行写入。需补充该操作及拒绝后的数据库状态读回，再封存结果。",
      "evidence": "docs/specs/2026-10-09-textbook-artifact-transaction-budget.md:18 要求 reclaim 后旧 worker 拒绝。backend/test/document-version-write-cutover.spec.ts:326-335 实际仅重复调用 reclaimReceiptBound；旧 token 未用于后续写入。backend/test/document-versioning.service.spec.ts:273-295 的旧 worker 写入拒绝使用 Mock，且走 resumeBuilding。封存日志 artifact-budget-frozen-verification.log.md:50-55 虽记录该 PostgreSQL 测试通过，测试名称不能证明未执行的行为。"
    }
  ],
  "criteria": [
    {
      "id": "AC-01",
      "verdict": "pass",
      "evidence": "backend/src/knowledge-admin/document-versioning.service.ts:360-394 保留完整事务，仅设置 timeout: 60_000。backend/test/document-versioning-postgres.integration.spec.ts:22-56 在正文插入后执行 pg_sleep(6)，断言默认预算 P2028、正文回滚及 stateVersion 不变；同输入按修复预算成功，正文/block/chunk 各一条，pointer 保持 null，旧 attempt 重放拒绝。真实隔离 PostgreSQL 封存输出 artifact-budget-frozen-verification.log.md:6、74-79、206-215 记录该用例通过、33/33 零跳过及退出0；四个源码/测试 SHA256 均与当前快照一致。历史失败和首次跳过输出已完整保留。"
    },
    {
      "id": "AC-02",
      "verdict": "not_verified",
      "evidence": "封存日志 artifact-budget-frozen-verification.log.md:38-93、206-215 证明原有数据库契约实际通过，四个源码/测试哈希与快照一致。backend/test/document-version-write-cutover.spec.ts:345-423 检查单侧 CAS 和终态回执失败后的事务回滚；430-463 检查重启复用持久回执、裸 resume 拒绝及新 lease 的后续命令。然而 V-02 要求的 reclaim 后旧 worker 拒绝未实际执行：300-343 的数据库用例没有用旧 token 调用写入，相关 Mock 用例不能替代此真实层级，因此该 AC 尚不能整体通过。"
    }
  ],
  "limitations": [
    "阿磊，已逐段读取完整固定差异、PR、Spec、全部121条捕获评论和项目标准；requirements.json 原始 UTF-8 字节 SHA256 与指定值一致。",
    "本次仅作快照只读审查，未运行测试或CI，未读取快照外文件；实际执行结论依据快照内封存日志及对应测试断言。",
    "生产发布、同回执生产续跑、真实页面及实际AI引用不属于本次两条AC的通过声明；父Issue其余范围保持未完成。"
  ]
}
```
