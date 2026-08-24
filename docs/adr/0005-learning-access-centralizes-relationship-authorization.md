# ADR-0005：LearningAccess 集中关系授权与访问审计

- status: accepted
- date: 2026-08-24

## 背景

学生、家长和教师将读取同一份 LearnerInsight，但可见范围不同。现有 `ParentChild`、`ClassStudent` 和 `ClassTeacher` 能表达基础关系，如果由各角色 Controller 自行查表判断，规则会分叉，拒绝访问也无法形成统一审计链。

## 决策

- 在学习核心根 `public/v1` 入口导出 `LearningAccess.authorize`；角色 Module 不再以直接 Prisma 查询代替授权。
- 当前只激活 `learner_insight.read`：学生本人获得 `learner_full`，已绑定家长获得 `guardian_summary`；教师最多获得 `instructor_summary`，决策携带可验证的班级/学科 assignment 和排除私密内容的固定字段策略。
- `ActorContext.role` 只能由受信任认证 Adapter 构造，但生产 Adapter 仍会核对数据库中的账号状态和实际角色，防止混淆代理人。
- 授权和拒绝都写入现有 `AuditLog`，返回稳定 `auditRef`；拒绝只返回 `not_authorized`，不泄露学生是否存在或关系类型。
- 非规范引用、未知 capability、空追踪上下文或不能往返为 UTC ISO 毫秒格式的时间，都在访问存储前以 `LEARNING_ACCESS_INVALID_REQUEST` 拒绝。
- 当前生产 Adapter 只允许 `head_teacher` 的班级摘要范围。`TeacherProfile.subjects` 只能证明教师的全局学科列表，不能证明具体班级的任课学科；因此 `subject`、`assistant` 在新增可审计的班级—教师—学科关系前默认拒绝。
- 关系读取或审计写入失败时抛出稳定 `LEARNING_ACCESS_UNAVAILABLE`，整个授权失败关闭，不返回无审计的 allow。
- 当前 `ParentChild` 行视为存量有效绑定；绑定申请、双方确认、解绑和绑定变更审计留给独立 migration 与 `changeRelation` 切片。
- 管理员不因角色自动获得学生画像；在显式的受审计运维授权落地前默认拒绝。

## 后果

- 三端将可通过同一个决策获得可机器执行的投影范围，关系表、角色核验和审计存储均留在 Module 内部。
- 本次复用现有关系表和 `AuditLog`，无 Schema migration，也不改变 HTTP 路由。
- `LearningProjection` 必须消费 allow 决策中的 `projectionScope`；教师还必须同时消费 `teachingScope.assignments` 和 `fieldPolicy`，不能只把 decision 当布尔值后返回同一份字段。
- 家长投影开放前仍需先完成亲子绑定状态机；当前不将存量关系表扩大解读为已完成申请/确认/撤销流程。

## 未采用方案

- 各 Controller 自行查亲子或班级关系：接口浅、审计分散，无法保证三端同一口径。
- 只依赖 JWT 声明角色：不能证明具体学生关系，也无法在禁用、转班或解绑后立即失效。
- 先开放 LearnerInsight Reader 再由页面裁剪：会将私密字段和内部 JSON 变成事实公开契约。
