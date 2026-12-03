---
name: xiangyang-textbook-lease-verification
description: Check textbook import recovery when changing receipt claims, lease expiry, immutable artifact writes, or promotion.
---

# 教材导入租约恢复

教材导入在产物写入后中断时，重试必须保留旧版本，并在新 generation 发布。重领旧 generation 会尝试重插同一不可变引用，让导入卡在中断状态。

运行 `bash scripts/local-ci.sh --check backend-textbook`。本地 CI 会发现 `backend/test/document-version-lease-recovery.model.spec.ts` 并执行状态穷举，还会运行真实 Nest HTTP 与隔离 PostgreSQL 的 `backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts`。前者应报告遍历状态数及旧规则反例，后者验证已提交产物、旧版本和同一回执的真实读回。

模型使用一张回执、至多三次领取和两次中断。指针值 `0` 表示领取前的 ready 指针，旧版本的内部状态由真实数据库回归检查。动作与代码的对应关系以 `8eaf7e310e57f9666b267535ba9059a5c4d86ae9` 为基准。

- `backend/src/knowledge-admin/document-versioning.service.ts` 中的 `beginReceiptBound`、`writeArtifacts`、`recoverExpiredReceiptBound` 和 `promoteDocument` 各对应一次成功提交的事务。恢复和再次领取分开。两者之间断开后，重试仍从持久化的 accepted 回执开始。
- `backend/src/knowledge-admin/document-version-write-cutover.service.ts` 的 `compileVerifiedTextbook` 重读已重开的回执后继续编译。`DocumentImportService.compileVersionedCandidate` 每次领取后只调用一次 `writeArtifacts`。
- 历史 `cbe5f72f` 的 `DocumentImportService.compileVersionedCandidate` 调用同版本 `reclaimReceiptBound`，然后再次执行 `writeArtifacts`。模型让 PostgreSQL 的重复引用拒绝表现为失败轨迹。

先看模型失败路径的最后一步，再查看同名事务或对应 HTTP 断言。临时将当前路径的 `check('reopen-receipt')` 改为 `check('reclaim-generation')` 并重跑，当前路径用例应失败。恢复该行并重跑后，两条用例应通过。

模型省略进程内状态、重试键序列化、真实 SQL 锁顺序、网络、不同回执间争用和持续故障。它只验证限定范围内的事件次序。实际租约 token 拒绝、事务回滚、权限及读回由 PostgreSQL 回归验证。上述事务或编译入口改变时，逐个比对动作与原子边界，重跑历史反例与现行规则，再把基准提交更新到已确认版本。
