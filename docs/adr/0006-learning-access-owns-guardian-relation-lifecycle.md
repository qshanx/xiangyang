# ADR-0006：LearningAccess 拥有亲子关系生命周期

- status: accepted
- date: 2026-08-24

## 背景

存量 `ParentChild` 只能表示“有一条关系”，无法区分待确认申请、已拒绝、已解绑和有效关系。若直接给该表增加待确认行，存量查询会把申请误当成有效授权；若由角色 Controller 各自维护流程，解绑失效、幂等和审计会分叉。

## 决策

- `LearningAccess.changeRelation` 是唯一公共变更 Interface，支持申请、确认、拒绝和解绑；本切片不新增 HTTP 路由。
- `GuardianRelationState` 是关系状态唯一真相，只允许 `pending -> active | rejected`、`active -> unbound`，以及 `rejected | unbound -> pending`。每次转移递增 `version`，持久化 Adapter 用期望状态与版本防止并发覆盖。
- 申请只能由家长本人发起；学生本人或管理员可确认/拒绝；家长本人、学生本人或管理员可解绑。生产 Adapter 仍二次核对账号状态和数据库真实角色。
- `GuardianRelationEvent` 与成功状态转移同事务追加，记录操作人、动作、前后状态、版本、时间和追踪上下文；合法命令的越权或非法状态失败另写 `AuditLog` 并记录拒绝结果。`actorRef + idempotencyKey` 唯一；同一输入返回原审计引用，不受账号后续状态变化影响；冲突复用返回统一 `idempotency_conflict`。
- 成功结果回传 `correlationId` 和 `stateVersion`；关系失败仅使用核心统一的 `forbidden | invalid_state | idempotency_conflict` 错误码。非规范引用或无法识别操作人的结构性无效命令在进入领域操作前拒绝，由入口安全日志承担原始请求留痕。
- `ParentChild` 保留为“已生效关系”兼容投影：确认时同事务 upsert，拒绝/解绑时同事务删除。待确认、已拒绝和已解绑状态永不进入该投影，因此存量授权查询不会误放行。
- 迁移将存量 `ParentChild` 回填为 `active` 状态，未知历史关系标签归一为 `other`，状态/事件表用 CHECK 约束保护公共字面量契约；同时追加一条系统迁移审计事件，不伪造历史申请过程。

## 后果

- 待确认申请不会授予家长任何学习数据访问；确认后立即获得 `guardian_summary`，解绑后立即失效。
- 三端与未来角色只需依赖 `LearningAccess`，不需知道状态表、事件表或兼容投影。
- `ParentChild` 在兼容窗内仍可作为有效关系读模型，但新业务不得直接写入；旧写入者收口与对外 API Adapter 属于后续票据。

## 未采用方案

- 在 `ParentChild` 中直接混存待确认状态：存量查询默认把行视为有效关系，容易产生越权。
- 只写通用 `AuditLog`：它不能同时承担关系状态版本、幂等凭据和领域历史。
- 由家长申请后直接生效：不符合学生/管理员确认要求，也会把知道学生账号变成数据访问权。
