# ADR-0014：LearningAsset 拥有私有聊天附件生命周期

- 状态：accepted
- 日期：2026-08-29
- 关联：#49A；#49B 后续接入会话删除 UoW

## 决策

`LearningAssetOwner` 是 AI 教练私有附件对象、stage receipt、单一 usage、撤权和 cleanup intent 的唯一 owner。外部调用者只能提交由 `PrivateLearningAssetIngress` 生成的不透明 receipt；不能提交路径、对象 key、URL，也不能自行删除已移交对象。

Owner 的 `withOwnerTransaction` 是资产与后续会话删除 participant 的唯一 PostgreSQL transaction 发起点。私有 scope 在 callback 返回后立即失效；#49B 只能把会话 CAS participant 注册进同一 callback，不能嵌套 transaction 或提交后补写 cleanup intent。

所有物理删除必须来自已提交的精确 `LearningAssetCleanupIntent`。worker 领取租约后重新核对 owner、target、authorization hash、保留期和状态；未知对象只能先进入 quarantine 并提交 receipt/intent。数据库与文件系统不伪装成原子事务，receipt/reconciler 负责在重启后收敛各个崩溃窗口。

## 边界

- 本 ADR 只覆盖 chat-only `tutor_attachment` owner 内核，不代表聊天附件 HTTP 已上线。
- `PaperAssessmentAttempt` 的一次性 OCR intake 完全排除，不复用 LearningAsset。
- `DocumentVersioning` 的 source storage、opaque ref、cleanup capability 和 worker 完全隔离。
- 首版每个 asset 只能有一个 active usage；未来共享语义必须另立决策。

## 后果

Learning Core 获得可恢复、可审计且默认私有的附件生命周期；代价是生产必须显式配置互不重叠的 ingress/storage roots，并运行唯一 Nest cleanup lifecycle。#49B 合并前，没有生产 HTTP、ask 或 delete 路径调用该 owner。
