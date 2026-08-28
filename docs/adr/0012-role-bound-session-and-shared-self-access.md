# ADR-0012：会话绑定 activeRole，共享账号通过 shared_self 授权

- 状态：accepted
- 日期：2026-08-27

## 背景

学生与家长需要共用一个登录账号，但原认证响应把用户的全部角色和全部权限同时放入请求上下文，前端又把 `localStorage` 中的选择角色当作路由依据。这样既不能证明当前请求以哪个角色执行，也可能让一个角色端继承另一个角色的权限。既有独立家长账号则通过 `ParentChild` 访问一个或多个孩子；共享账号若也伪造一条本人亲子关系，会污染关系生命周期，并让后续家庭约定无法区分“本人双角色”和“独立监护人绑定”。

## 决策

- access Token 与 refresh Token 都必须携带一个由服务端确认的实际 `activeRole`，并分别固定为 `type=access` 与 `type=refresh`。Bearer/JwtStrategy 只接受 access，刷新接口只接受 refresh；缺类型或错类型一律失败关闭。登录中的 `role` 只是请求；服务端每次都以数据库 `UserRole` 为准。单角色旧账号可省略，多角色账号必须明确请求。
- 登录、刷新、`GET /auth/me` 与 `POST /auth/active-role` 分别返回 `activeRole` 和 `availableRoles`；兼容字段 `roles` 只包含当前角色，`permissions` 也只来自当前角色。
- `POST /auth/active-role` 重新校验账号状态和角色成员关系，并同时替换 access/refresh Token。`JwtStrategy` 在每个请求重新校验账号、`tokenVersion` 和 `activeRole`；access/refresh 的 `tver` 必须存在、为整数且严格等于当前 `User.tokenVersion`，缺失、畸形或不匹配均失败关闭。旧 Token、缺角色 Token、已撤销角色 Token 全部失败关闭。
- `/student*` 与 `/parent*` Controller 通过显式角色元数据和全局 Guard 要求 Token 的 `activeRole` 与角色端一致。前端启动必须用 `/auth/me` 恢复服务端会话；本地角色只作显示镜像。切换开始进入 transition：Axios 在本地拒绝普通 HTTP 请求，旧 Token 只允许随 `/auth/active-role` 发出；只有对应切换响应能原子替换双 Token、解除 transition 并推进新 epoch；失败、401 或登出才清空会话。较早的 restore/login/switch、孩子清单、画像与提醒响应不得回填凭据、角色或旧投影；切换控件在请求中禁用并以 live status 提示，成功后重载角色端。
- 普通学生注册创建一个 `User`、一个 `StudentProfile` 和 `student + parent` 两条 `UserRole`，默认签发 `activeRole=student` 的凭据。它不创建 `ParentProfile`、`ParentChild`、`GuardianRelationState` 或 `GuardianRelationEvent`。公开独立家长注册关闭，既有独立家长账号继续登录。
- `LearningAccess` 对 `parent:<id> → student:<id>` 且同一启用用户同时具有 `student + parent` 角色时返回 `accessMode=shared_self`，只允许本人并裁剪为 `guardian_summary`；该路径不得查询或写入亲子关系表。既有独立家长继续通过有效关系返回 `accessMode=guardian_binding`，保留多孩能力。

## 后果

- 部署后所有缺少 `activeRole`、`type` 或整数 `tver` 的历史 access/refresh Token 统一失效并要求用户重新登录；这是有意的安全失效，不做灰度兼容或静默刷新。
- 账户自助 UI 或用例可以单独回滚，但严格 `tver` verifier 不得回滚为 optional；已经因部署被拒绝的历史凭据不得重新恢复有效。改密已递增的 `tokenVersion` 也不得通过代码回滚或版本重置恢复旧会话。
- 调用方必须区分 `availableRoles`（可切换集合）和 `roles`（当前授权角色），不能再用本地选择或全部角色推断当前权限。
- #19 的 `FamilyAgreement` 继续使用同一稳定引用 `parent:<id> → student:<id>`：`shared_self` 时两端数字 ID 相同且不得创建关系记录；`guardian_binding` 时按现有关系授权。它不得新增共享账号专用关系表或绕过 LearningAccess。
- 共享家长视角仍只能消费 `guardian_summary`，不得读取私密对话、原始答案、原始证据、学生联系方式或账户资料；用户读取自己的账号资料属于 Identity 自服务，不属于家长投影。

## 未采用方案

- 只在前端切换本地角色：请求可伪造且无法防止权限串用。
- Token 携带全部角色并由 Controller 任意选择：不能证明当前角色，也无法保证权限只来自一个角色。
- 为共享账号创建本人 `ParentChild` 或新的关系表：把身份事实误写成关系事实，并污染关系事件与家庭约定。
- 把 activeRole 存入业务数据库会话表：当前 JWT 会话无需新增服务端会话状态；每请求数据库角色复核已经提供撤销能力。
