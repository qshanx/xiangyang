# REGRESSION.md —— 变更影响与回归地图

> 下游关系基于 2026-08-24 对 import、Nest 注入、controller 路由和前端调用的 `rg` 扫描。它是变更选测地图，不代替发布门禁。

## 模块到下游

### #1109 整页拍题 Agent

- `PhotoPageAgentService` 复用 `CoachAgentRunner` 与拍题官方模型 Port；公开契约由 `photo-agent-contract.ts` 供前后端共享。新增 source/review/agentState 为可空字段，旧 region 候选及辅导保持旧路径。
- 对应 TEST-PHOTO-PAGE-AGENT-001：整页候选只能经人工核对和既有收录 owner 写入错题；改题干/选项/原作答清空当前判定但保留模型原始判定。取消、超时、撤销能力、过期结果与重复提交不得产生收录。
- 改 collect 默认路径须同时覆盖旧人工框选、teacher/solve/manual_single、普通教练、错题辅导及原语音浏览器保护。默认 local-ci 依实际文件规划 backend/frontend/config；真实模型质量另验，不把受控上游测试写成模型准确率。

### #1082 AI 教练 Agent 与自主 UI

- A0 独立复核资产与经 local-ci 复跑步骤见 [A0 记录](docs/acceptance/2026-10-23-issue1082-a0-review.md)，对应 TEST-COACH-AGENT-A0-001；补齐主备独立探针、原子证明保存、证据来源与失效，并覆盖普通/错题实际 owner 的恢复绑定；不替代真实供应商和教学质量验收。

- 改工具循环、Port 或网关时覆盖 `coach-agent-runner.spec.ts`、网关 `coach-agent.spec.mjs` 及原纯文本/多模态兼容；模型管理的合成验证不能替代实际供应商能力验证。
- 改公开 UI 协议、持久化或提交时覆盖 `coach-agent-ui-contract.spec.ts`、`coach-agent-owner.spec.ts`、`coach-agent.postgres.integration.spec.ts` 和前端 `coach-agent-ui.spec.mjs`；真实 PG 专项仅接受本机 `coach_agent_test`，由隔离 CI runner 创建。
- 两真实页面的受控 HTTP 浏览器在 `coach-agent-ui.browser.integration.spec.mjs`，已加入核心浏览器清单；`coach-agent-owner.browser.integration.spec.mjs` 使用实际 Controller、业务 owner 和独立 `coach_agent_browser` PostgreSQL，只有身份与上游模型是合成夹具，不拦截聊天、提交和历史请求。共享改动仍运行原单多选、判断、多空、草稿、语音及错题回归。实际模型依 [Agent Spec](docs/specs/2026-10-22-ai-coach-agent.md) VC-05/07 独立登记，不能用合成测试或构建替代。
- 统一运行 `bash scripts/local-ci.sh` 自动选择 backend、frontend、gateway 与必要配置检查；不把部分检查写成全量。对应 TEST-COACH-AGENT-001。

### #1085 本地 CI 细分与复用

- 路径：源码归属/测试清单 → 规划器 → 覆盖核对 → 前端并集执行 → 阶段缓存 → 干净提交证明。父组件必须覆盖其所有子组，包括尚未登记的新学习浏览器用例；数据库与真实服务仍实际执行。
- 最小回归：TEST-CI-FOCUSED-001，通过 `bash scripts/local-ci.sh --check config` 验证控制流、失败及复用边界；无需因此启动业务全量。真实业务变更仍按默认入口选组，不能用配置夹具代替产品验收。
- 配置诊断→提交：成功诊断保留执行证据，默认入口在全仓输入/工具/环境一致时只复用确定性配置阶段；安全、依赖、选组覆盖、干净提交与失败撤证恢复仍须核对。`--check` 自身始终实跑且不签证，configuration-postgres始终实跑。
- configuration-archive每次消费当前HEAD归档；外部shell启动/语言加载及Git配置不能通过同路径字符串复用，真实入口反例验证其失败仍阻断。

### #1066 独立选择题与选项卡

- 当前调用核对：`rg -n 'photoRecognitionCard|reviewPhotoStudyQuestionWithModel|requireReady|requireVerified|resolveReference' backend/src/student/student-wrong-question-ai-analysis.service.ts backend/src/student/photo-study`；定位结果由识别 owner 保存候选，参考服务与收录服务消费同一题卡，客户端 `PhotoStudy`/`PhotoBatchReview` 按 candidate 显示及提交。
- 关联 TEST-PHOTO-INDEPENDENT-CHOICE-001。定位、源识别及参考/收录的单题选项约束变更须联动后端学习模块和前端学习模块；缓存参考与旧候选不能绕过新写入校验。原作答、共享材料、人工调整、版本/幂等及语音入口为保护项。
- 局部复核只在初始候选保存前运行，须检查裁图坐标回原页、单题与共享材料保留、坏分组、取消及有界调用；独立参考的语言规则说明不改变缺条件、未完成参考不可收录的要求。本地快照输入还需联动配置检查 TEST-LOCAL-STAGING-SNAPSHOT-001，保留租约与恢复未完成门禁。
- 回归入口：`bash scripts/local-ci.sh`；原图真实模型及完整用户路径按 Spec 的 V-PHOTO-CHOICE-03 另验，不用合成分组或浏览器响应夹具代替。

### #1066 收录核对的多行题干排版

- `PhotoStudy.vue` → `PhotoBatchReview.vue` 的收录题干预览；只恢复局部普通文本排版，题面数据、富文本渲染器、选项、解题核对分支及后端均不变。
- TEST-PHOTO-RICH-LAYOUT-001 通过生产页面的真实字形坐标捕获多行英文/中文、强调和公式被横向分列；五种手机/桌面宽度、双主题、编辑回看与原操作在既有 `photo-two-entry.browser.integration.spec.mjs` 中验证。
- 最终执行默认 `bash scripts/local-ci.sh`，按可信基线的实际增量选择前端学习模块，保留其语音浏览器保护；本项无新增数据库或模型行为，不能将布局通过等同于整页识题/答案正确。

### #1066 OCR 坐标与发布兼容

- `ocr-service/photo-layout.js` → HTTP 提供者 → `backend/src/ocr/ocr.service.ts` → 拍题定位/人工核对；无数据库迁移，旧文本服务与评测试卷地址为受保护项。
- TEST-PHOTO-OCR-RELEASE-001 覆盖协议、初始化超时、跨栏碎片、发布失败补偿、环境隔离和精确 CI 路径分流。默认 `bash scripts/local-ci.sh` 覆盖自动规划的后端、前端、OCR、配置和文档，不把诊断 `--check` 当发布证明。
- 发布逻辑测试用隔离文件和 Docker 命令夹具验证切换及回滚；Linux 组件检查只验证服务能力，不执行生产入口。另获授权的实际发布及版本复核维护在 [#1066](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6372711910)，不替代实际分题/人工调整/收录的真实页面验收。

### #1066 判断协议、图片传输与收录归档

- 直接消费者经import核对：`wrong-question-card-protocol.ts` → dialogue校验、coaching提交及旧错题题卡；`wrong-question-learning-session.ts` → WrongQuestionCoach、PhotoSessionCoach及新增PhotoStudy捕获队列。2026-10-24 本地增量将个人归本放在WrongBook列表/详情，PhotoStudy不再挂载独立PhotoCollectionArchive；收录成功返回，部分失败/未知结果仍保留回执恢复。未发布状态及真实界面缺口见 #1066。
- 关联测试点：TEST-WRONG-JUDGMENT-SEMANTICS-001、TEST-PHOTO-UPLOAD-RECOVERY-001、TEST-PHOTO-ARCHIVE-CONTROLS-001。
- 手机多图收录/刷新门禁另见TEST-CI-MOBILE-REFRESH-001：原生离页确认只在明确刷新期间处理，绑定新导航后GET，不提高8秒/60秒。单文件复验后仍经默认CI执行原完整浏览器清单。
- 最小检查：backend的 `node --test --require ts-node/register test/wrong-question-dialogue-practice.spec.ts test/wrong-question-card-submission.spec.ts`；frontend的 `node --test --experimental-strip-types test/wrong-question-learning-session.spec.mjs`。真实Chrome串行跑 `photo-image-optimization.browser.integration.spec.mjs`、`wrongbook-subject-archive.browser.integration.spec.mjs` 和受保护 `photo-two-entry.browser.integration.spec.mjs`，同时保留语音相关模块门禁。
- 改公共协议或传输owner须覆盖上述下游，不以单入口成功豁免另外两条。稳定后统一使用默认 `bash scripts/local-ci.sh`，实际范围与未检查项按自动计划记录；完整服务仍仅走local-staging。

### #12 CollaborationReminder（后端）

改动协作提醒核心、授权、Prisma 或三端 HTTP 时运行：
`cd backend && node --test --require ts-node/register test/collaboration-reminder-core.spec.ts test/collaboration-reminder-http.spec.ts test/learning-access-interface.spec.ts && npx prisma validate && npx tsc --noEmit && npm run build`。本票不执行真实 migration 或 PostgreSQL；生产必须配置至少 32 字节 `COLLABORATION_REMINDER_CURSOR_SECRET`。

| 变更区 | 已确认的直接下游 | 最少回归 | 关键 TEST-ID |
|---|---|---|---|
| `backend/src/student/` V1 对话 | `frontend/src/api/student.ts`、`AiTeacher.vue`、V1 来源文件访问 | V1 学生相关 spec + 前端 test/build；普通学习意图建议改动额外选测 `goal-topic-matcher.spec.ts` 与 `learning-unit-http-adapter.spec.ts`，确认 legacy JSON、SSE terminal 与无建议兼容 | TEST-TUTOR-001、TEST-TUTOR-002、TEST-TUTOR-003、TEST-TUTOR-004、TEST-TUTOR-006、TEST-TUTOR-010、TEST-TUTOR-011、TEST-GOAL-SUGGESTION-001 |
| AI 教练提示词、知识点入口或题卡协议 | `backend/src/rag/llm.service.ts`、`ContentCatalog`、Student V1 Controller/Service、`AiTeacher.vue` | 提示词、授权 scope、题目协议、入口源码特征测试 + 前后端 build；确认聊天标记不被当作 LearningEvidence | TEST-AI-COACH-PROMPT-001、TEST-TUTOR-010、TEST-CONTENT-001 |
| `backend/src/student-v2/` | `AiTeacherV2.vue`、V2 反馈与原始教材查询 | V2 messages/feedback/query/section spec + 前端 test/build | TEST-TUTOR-001、TEST-TUTOR-002、TEST-TUTOR-004、TEST-TUTOR-005、TEST-TUTOR-007、TEST-TUTOR-008、TEST-TUTOR-009 |
| `backend/src/learning-core/` Interface / Adapter、`student-learning-round.controller.ts` | V1/V2 Ask、V1 SSE、新旧微测入口、费曼阐述、间隔复测安全读题、task-bound 五题强化恢复与学生窄 GET/POST、错题订正、变式题与旧 HTTP 兼容 | LearningUnit public read/execute 纯度 + 当前 cycle 三题无答案投影/Prisma task-evidence-question 链 + 五题强化 `reinforcement-cycle-recovery` / `handler` / `recheck` 与 `learning-round-http-adapter` 定向集 + HTTP/SSE/练习兼容转换 + 微测/复测/订正/变式题事务与幂等；本切片不单独跑全量或 build，最终部署前统一执行 | TEST-TUTOR-002、TEST-TUTOR-010、TEST-TUTOR-011、TEST-TUTOR-012、TEST-RETEST-001、TEST-TARGETED-PRACTICE-001、TEST-AI-GATEWAY-005、TEST-CORRECTION-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/round/`、Intervention 私有 task-source Port、`LearningRound*` migration、学生轮次 HTTP、`frontend/src/modules/learning-round.ts` | 自主课时目标 preview、显式 start、active/specific read、pause/resume 和确认切换；#73 fixed-three 微测/阐述 claim；#77 到期复测 task-backed round；V1 AI 教练课时入口 | 默认关闭的 owner/DB 零调用；只允许本人课时及一个正式知识点；#77 仅 due `spaced_retest`：固定原 cycle 三题、同键普通微测回普通 replay、effect 必须精确匹配 cycle/schedule/lesson/KP/correlation/causation，绑定后仍比较当前 content/catalog goalVersion；教师任务没有 student-confirmation/learning-closure proof owner 时 `invalid_state`；已持久化 round/receipt replay 的绑定来源缺失/撤权/目标版本按 `not_found`/`forbidden`/`invalid_state` 失败关闭；pending claim 不允许 pause/resume/restart/switch 改写；固定快照判分与阐述不读实时题目；per-learner advisory lock、active partial unique、receipt 重放；生产 Nest 实装；HTTP activeRole/no-store。定向运行 `cd backend && node --test --require ts-node/register test/learning-round-interface.spec.ts test/prisma-learning-round-task-source-resolver.spec.ts test/learning-round-prisma.spec.ts test/learning-cycle-spaced-retest.spec.ts test/learning-round-coaching-policy.spec.ts && npx prisma validate && npx tsc --noEmit` | TEST-ROUND-001、TEST-RETEST-001、TEST-JOURNEY-001、TEST-CONTENT-001、TEST-AUTH-ROLE-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/` Intervention | 学生每日任务完成、LearningPlan 窄物化、未来教师任务/家长支持/业务 Module | Intervention public/v1 纯度 + In-memory 复用 + HTTP 转换 + Prisma 任务/证据事务、幂等与回滚 + 后端全量/build | TEST-INTERVENTION-001、TEST-EVIDENCE-003、TEST-PLAN-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/plan/`、`LearningPlanVersion` / `LearningPlanItem` / `FamilyAgreement` / `StudentPlanChoice` | 学生今日学习单与家庭约定/自主选择入口、Intervention 物化、LearningEvents 订阅 | LearningPlan Interface/In-memory/Prisma（learner+本地日 advisory lock、幂等/候选唯一收敛、消费 task 生命周期、严格 choice 快照 source）+ 窄物化 + 家庭约定状态机 + 学生/家长 HTTP Adapter + Dashboard 投影 todayPlan 移除 + 前端 learning-plan/约定卡/双端 Dashboard + 后端全量/build | TEST-PLAN-001、TEST-PROJECTION-007、TEST-CONTRACT-001 |
| `backend/src/learning-core/calendar/`、LearningPlan 本地日期 facade、既有 `LEARNING_CALENDAR_POLICY` | LearningPlan、PeriodicLearningSummary、间隔复测 Scheduler、教师任务、ParentTaskSummary 与后续受信任 Core Module | 严格 Gregorian/IANA 输入、Shanghai 含首含尾 range、ISO 周/自然月与 DST 23/25h 的下一个本地日零点、内部 trusted Clock 的 closed gate、稳定 DTO/invalid_command 映射、Plan/In-memory 委托、Summary typed fake、根 public token 与 Nest 注入；运行 `learning-calendar-policy.spec.ts`、LearningPlan/公共/Nest 与 periodic-summary 定向集、tsc/build/Prisma validate | TEST-CALENDAR-001、TEST-PLAN-001、TEST-PERIODIC-SUMMARY-001、TEST-CONTRACT-001 |
| 家长家庭约定状态 `guardian_family_agreements` 与私有 snapshot migration | LearningPlan、LearningAccess、Parent HTTP、家长 Dashboard | 家长授权优先/白名单/90 日本地日/改期/稳定排序 + PostgreSQL REPEATABLE READ snapshot、TTL cleanup、cursor 绑定与过期失败关闭 + HTTP + 前端严格解码/epoch + Prisma validate/generate、后端/前端 build | TEST-GUARDIAN-FAMILY-AGREEMENT-001、TEST-PLAN-001、TEST-ACCESS-001 |
| `backend/src/learning-core/evidence/`、`LearningEvidenceRecord` | V1/V2 Ask、微测、费曼阐述、错题订正、变式题、每日任务完成、未来画像/投影 | Evidence Interface/In-memory/Prisma Adapter + Ask/练习/任务事务 + 幂等冲突/重放 + 后端全量/build | TEST-EVIDENCE-001、TEST-EVIDENCE-002、TEST-EVIDENCE-003、TEST-CORRECTION-001、TEST-INTERVENTION-001 |
| `backend/src/learning-core/events/`、`LearningEventOutbox` | 全部新学习事实、未来 LearnerInsight/LearningProjection/Intervention 订阅者 | 公共 Interface 纯度 + 事实/Outbox 原子性 + 提交后分发 + 重试/隐私裁剪 + Prisma Schema/migration + 后端全量/build | TEST-EVENT-001、TEST-EVIDENCE-003、TEST-INTERVENTION-001 |
| `backend/src/learning-core/insight/`、`LearnerInsightSnapshot` | LearningEvidence 事件消费、未来 LearningProjection 与三端授权视图 | Insight 归约/乱序/幂等/重建 + Prisma 事务/回滚/学生隔离 + 事件订阅 + 根公共入口隔离 + Schema/migration + 后端全量/build | TEST-INSIGHT-001、TEST-EVENT-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/access/`、`ParentChild` / `ClassStudent` / `ClassTeacher` / `AuditLog` | 未来 LearningProjection、家长绑定和所有受信任核心 Module | LearningAccess Interface/In-memory/Prisma Adapter + 本人/亲子/可证班级任课范围 + 班主任只读学生清单/审计 + 学科/助教默认拒绝 + 教师排除私密内容字段策略 + 无效请求依赖零调用 + 角色伪造/禁用/范围不可证拒绝 + 审计失败关闭 + 根公共入口纯度 + 后端全量/build | TEST-ACCESS-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/access/` 授权班级读取 | 教师名册、工作台与未来教学范围 | LearningAccess Interface/In-memory/Prisma Adapter + 单次关系查询复核账号/teacher/head_teacher/班级 + 活跃学生人数 + 班级（含零学生）+ invalid_input/forbidden/invalid_state/dependency_failure 脱敏审计 + 教师 HTTP Adapter + build | TEST-ACCESS-001、TEST-ACCESS-002、TEST-CONTRACT-001 |
| `LearningAccess` 家长关系管理、生命周期审计与 Parent HTTP | 家长关系设置、全部依赖亲子授权的读写用例 | active/双方启用过滤、`shared_self` 无管理目标、receipt-first + CAS 解绑/重放/冲突、事件连续性与兼容投影只读审计、严格 GET/DELETE 参数及稳定错误映射；定向 Interface/Prisma/HTTP、真实 PostgreSQL 审计、tsc/build/Prisma validate | TEST-ACCESS-004、TEST-CONTRACT-001 |
| `backend/src/auth/`、学生/家长 Controller、`frontend/src/stores/auth.ts`、路由守卫 | 全部认证请求、角色端 API、角色切换与浏览器会话 | 登录/刷新/切换双 Token 绑定 + Jwt 每请求角色复核 + 学生/家长 Controller activeRole Guard + 前端启动恢复/401 清理/切换重载 + 后端全量和前端 test/build | TEST-AUTH-ROLE-001、TEST-ACCESS-003、TEST-CONTRACT-001 |
| `backend/src/identity-self-account/`、`parent-self-account.controller.ts`、Auth/Guard、`UsersService.assignRoles` | 当前 parent 本人资料与改密；全局 Auth/Guard、`User` / `UserRole` / `AuditLog` | `node --test --require ts-node/register test/identity-self-account.spec.ts test/auth-self-account-contract.spec.ts test/auth-active-role.spec.ts test/users-role-lock-order.spec.ts`；专用 PostgreSQL `identity-self-account-postgres.integration.spec.ts`；`npx tsc --noEmit && npm run build && npx prisma validate` | TEST-SELF-ACCOUNT-001、TEST-AUTH-ROLE-001 |
| `backend/src/learning-core/projection/`、`backend/src/common/learning-core-http.ts`、学生/家长/教师 projection Controller | 学生本人、家长绑定孩子和教师可证任课范围的画像读取；学生首页/学习分析与教师单生学情页；未来其他三端页面 | LearningProjection Interface/Prisma 新鲜度 + 三端字段裁剪 + 教师受信任清单与 `learnerRef` 核对 + 三端 HTTP 身份/引用/追踪/错误转换 + 角色 Adapter 只依赖 `backend/src/learning-core/public/v1` 的静态边界 + 前端三角色 HTTP Adapter/阶段摘要/异步资源 + 真实 HTTP/AppModule 组装 + 前后端全量/build | TEST-PROJECTION-001、TEST-PROJECTION-002、TEST-PROJECTION-003、TEST-PROJECTION-004、TEST-PROJECTION-005、TEST-PROJECTION-006、TEST-ACCESS-001、TEST-CONTRACT-001 |
| `backend/src/learning-core/periodic-summary/`、Access/Projection、学生 Summary Controller | 持久 stage-summary job、immutable audience snapshots、Outbox 停放/恢复、学生历史详情修订 | `periodic-learning-summary-*.spec.ts` + Access/Projection 定向、Prisma validate/generate、后端 build；不跑 migration 或数据库集成 | TEST-PERIODIC-SUMMARY-001、TEST-PERIODIC-SUMMARY-002 |
| `backend/src/learning-core/periodic-summary/`、Evidence committed-fence 私有能力、#28 additive migration | 自动周/月 cursor、迟到 Evidence refresh intent/generation、同一 Summary revision/outbox 链 | `periodic-learning-summary-*.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` + Prisma validate/generate、tsc、backend build；不跑 migration 或数据库集成 | TEST-PERIODIC-SUMMARY-003 |
| 家长错题概览 `guardian_wrong_question_summary` | LearningAccess、Parent HTTP、家长 WrongBook | 授权先行/deny Source 零调用、name-only 绑定清单、Source 完整性 fail-closed、DTO 解码与 epoch/race、后端/前端 build | TEST-WRONG-SUMMARY-001、TEST-ACCESS-001、TEST-CONTRACT-001 |
| 家长安全任务摘要 `ParentTaskSummary` | LearningAccess、Intervention reader Port、Parent HTTP、Notifications | 双家长同摘要、deny/撤权零 source、AES-GCM token 篡改/跨上下文、source-before-task、Prisma select/keyset/asOf/tie-breaker、HTTP 错误 envelope、前端 DTO 白名单/abort/epoch、后端/前端 build | TEST-PARENT-TASK-SUMMARY-001、TEST-ACCESS-001、TEST-CONTRACT-001 |
| 家长历史学习日历 `ParentTaskSummary.calendar_*` | LearningCalendarPolicy、Intervention calendar reader、任务状态/物化/教师发布/复测 writer、Parent HTTP、Dashboard 同页二级视图 | `node --test --require ts-node/register test/parent-task-summary.spec.ts test/parent-task-summary-prisma.spec.ts test/parent-task-summary-http.spec.ts test/parent-task-summary-http.smoke.ts test/parent-task-calendar-reader.spec.ts test/prisma-learning-task-scheduler.spec.ts test/learning-cycle-teachback.spec.ts test/learning-evidence-task-completion.spec.ts test/learning-plan-materialization.spec.ts test/teacher-task-interface.spec.ts test/learning-core-nest-assembly.spec.ts`；`TEST_DATABASE_URL=postgresql://daoer@127.0.0.1:55472/issue57 node --test --require ts-node/register test/parent-learning-calendar-postgres.integration.spec.ts`；`npx tsc --noEmit && npm run build && npx prisma validate`；前端 `node --experimental-strip-types --test test/parent-learning-calendar.spec.mjs`、`npm run build`；正式门禁 `CI=true bash scripts/pre-release-check.sh --ci` | TEST-PARENT-LEARNING-CALENDAR-001 |
| 家长未来学习日历 `ParentTaskSummary.calendarFuture*` | LearningAccess、LearningCalendarPolicy、Intervention calendar reader、Parent HTTP | 7 日/overdue pending-only DTO、全量来源矩阵预检、50+1 keyset、scope/cursor 的角色/授权/午夜/policy/timezone/revision 失效、严格 query/no-store、Nest public seam；`node --test --require ts-node/register test/parent-task-summary.spec.ts test/parent-task-summary-prisma.spec.ts test/parent-task-summary-http.spec.ts test/parent-task-calendar-reader.spec.ts test/learning-plan-interface.spec.ts test/learning-core-public-interface.spec.ts test/learning-core-nest-assembly.spec.ts`；真实特征：`ISSUE63_DATABASE_URL=postgresql://daoer@127.0.0.1:55472/issue63 node --test --require ts-node/register test/parent-learning-calendar-postgres.integration.spec.ts` | TEST-PARENT-CALENDAR-FUTURE-001 |
| `backend/src/learning-core/content/` | V2 semantic/outline/section-location Ask、未来微测/推荐 Module、RAG/来源服务 | ContentSupply Interface/In-memory/Prisma Adapter + 角色隔离的内部 ContentAccess + V2 三种 Ask/HTTP 来源兼容 + RAG/OCR + 后端全量/build | TEST-CONTENT-001、TEST-CONTENT-002、TEST-CONTENT-003、TEST-TUTOR-006、TEST-TUTOR-007、TEST-TUTOR-012 |
| `backend/src/learning-core/content/`、`backend/src/courses-admin/courses-admin.service.ts`、`Question` 审核/selection migration | 已审核的知识点题目选择、审核收据与安全快照；教师已发布题的课时/主要知识点关联、复制新草稿和软停用历史保护；旧生成题与 authoring 手工题隔离 | `question-supply-interface.spec.ts`、`question-authoring-guard.spec.ts`、`question-authoring-scope.spec.ts`、`question-authoring-copy-retire-store.spec.ts`、`courses-admin-question-regeneration.spec.ts`、`teacher-question-authoring-http-adapter.spec.ts`、前端 `teacher-question-authoring.spec.mjs`、`learning-core-public-interface.spec.ts`、Prisma validate、tsc、backend build；不接真实 PG | TEST-QUESTION-SUPPLY-001、TEST-QUESTION-AUTHORING-001 |
| `backend/src/learning-core/implementation/paper-assessment-handler.ts`、`PaperAssessmentAttempt`、本机 OCR Adapter | 学生/教师试卷 intake、三题微测、错题与证据 | `paper-assessment-interface.spec.ts`、`paper-assessment-http-adapter.spec.ts`、`paper-assessment-ocr-adapter.spec.ts`、`paper-assessment-prisma-store.spec.ts` + `ocr-service` 全量 + 微测/错题证据回归 + Prisma validate/generate + 后端 build | 未确认 OCR 候选不得进入 LearningEvidence；原字节只到精确本机目标且随后清理；四种 MIME、魔数与 Paper 10MB 限额均在 OCR 边界失败关闭；确认必须复用微测幂等与错题链 |
| `backend/src/learning-core/implementation/reviewed-whole-paper-*`、`teacher-paper-assessment.controller.ts`、`frontend/src/views/teacher/PaperAssessments.vue` | #110 原 operator 的整卷草稿读取、题目快照、确认/放弃 | `reviewed-whole-paper-workflow.spec.ts`、`reviewed-whole-paper-question-snapshot.spec.ts`、`reviewed-whole-paper-authorized-reader.spec.ts`、`reviewed-whole-paper-store.spec.ts`、`paper-assessment-http-adapter.spec.ts`、`teacher-paper-assessment-navigation.spec.mjs` + Prisma validate、前后端类型检查与构建 | 先用最小 owner scope，再前后两次重验当前 class/learner/course/binding；HTTP 只返回安全 draft 白名单且 `private, no-store`。完整 revision 才进入 `ready_to_confirm`；确认/放弃均带 CAS，前端二次确认后重新读取，失权/越权零敏感投影 |
| `backend/src/learning-core/implementation/paper-assessment-batch-result-*`、`backend/src/learning-core/adapters/prisma/prisma-paper-assessment-batch-result-snapshot-source.ts`、教师结果 projection | #95 整卷 batch availability：scope→当前 roster→repeatable-read snapshot→decision/token 复核；Evidence owner proof；`unavailable`/`failed` 分离 | `node --test --require ts-node/register test/paper-assessment-batch-result-reader.spec.ts test/paper-assessment-batch-result-snapshot-source.spec.ts test/teacher-paper-batch-result-projection.spec.ts test/paper-assessment-batch-result-nest.spec.ts` | 只做本票定向 happy-path/失败关闭集；不得因本读侧运行全量、build、migration 或真实数据库。失权、分页重复、token 漂移和 Evidence 不匹配均不得输出 finalized。 |
| `backend/src/learning-core/ports/`、`backend/src/learning-core/adapters/ai-gateway/` | V2 非流式 Chat、V1 SSE Chat、RAG LLM、境外 AI Gateway | Chat Port/内存 Adapter + V1/V2 Gateway 试点 + AI 边界扫描 + Gateway 契约 + 后端 build | TEST-AI-GATEWAY-001、TEST-AI-BOUNDARY-001、TEST-TUTOR-005、TEST-TUTOR-008、TEST-TUTOR-010 |
| `backend/src/rag/` 检索/引用/LLM | Student V1/V2、Knowledge Admin 解析与重建 | retrieval/source/embedding/LLM/RAG quality + 后端 build | TEST-TUTOR-004、TEST-TUTOR-006、TEST-TUTOR-007、TEST-TUTOR-008 |
| `backend/src/knowledge-admin/`、`backend/src/document-parser/`、`backend/src/outline/`、`backend/src/blockify/` | 知识库管理页、OCR Adapter、RAG 检索和来源 | 教材解析/章节/页码/黄金目录 spec + RAG 质量 dry-run | TEST-TUTOR-006、TEST-TUTOR-007 |
| `backend/src/ai-models/`、`backend/src/rag/llm.service.ts` | Courses Admin、Student V1/V2、网关迁移链 | adapter/LLM/student spec + gateway test | TEST-TUTOR-008、TEST-AI-BOUNDARY-001 |
| `backend/src/rag/embedding.service.ts` | 教材导入、重建、检索就绪判断 | embedding spec + RAG quality + 网关 embedding 契约（待补） | TEST-AI-BOUNDARY-001 |
| `backend/src/knowledge-admin/document-version*`、版本私有 Prisma migration、`audit-document-version-backfill.ts` | 管理端版本只读、旧教材导入/解析/OCR/outline/blockify/embedding/RAG 兼容路径 | #106 版本生命周期/私有 artifact/retrieval CAS、policy dry-run 与 B1 apply 拒绝；三个只读 API 的权限/隐私/cursor；再跑既有教材导入、解析、outline、embedding、检索与来源完整性定向集。不得把 B1 当作旧写入口、课程 binding 或前端切流验收 | TEST-DOCUMENT-VERSIONING-001、TEST-IMPORT-001、TEST-TUTOR-006、TEST-TUTOR-007 |
| `DocumentVersionWriteCutover`、online create/confirm/ZIP、source reservation/command receipt migration | 旧上传、preview confirm、ZIP 导入、版本 generation/immutable source、版本化 root 下载与删除 | 默认关闭零切流；enabled 后相同 KB/hash 单 root、逐命令 receipt、archive member identity；receipt/version/source 原子 begin，claim/reclaim 与 artifact/promote 双 CAS，late worker/bare resume 拒绝；opaque read capability 与 versioned delete 在 source cleanup 前失败关闭；真实 PostgreSQL 定向契约 + tsc/build/Prisma validate | TEST-DOCUMENT-VERSIONING-002、TEST-DOCUMENT-VERSIONING-001、TEST-IMPORT-001 |
| `backend/src/learning-core/learning-asset/`、LearningAsset additive migration | 后续 #49B 聊天附件 claim/delete UoW；不影响 paper intake、DocumentVersioning 或角色 HTTP | 私有 ingress realpath/符号链接/10MB/内容检测、durable receipt/idempotency、opaque scope/capability、单 usage、撤权+delete_pending+intent 原子性、复合 owner FK/target trigger、真实 FS 崩溃恢复、PG 并发/SKIP LOCKED/lease takeover、Nest single-flight/bootstrap/shutdown、tsc/build/Prisma validate | TEST-LEARNING-ASSET-001、TEST-CONTRACT-001 |
| Courses Admin `CourseContentScopeBinding`、idempotency/reassign audit migration 与 dry-run | 后续 #109 教师可发布范围、#23 scope resolution；不影响 DocumentVersioning 写 owner | ready/同源 stable refs、draft/published lesson、archived 拒绝、复合 Restrict FK、permanent+active unique、actor/key advisory lock 重放、固定锁序显式替代/退役、知识点 CAS/审计、HTTP 权限/trace/白名单、只读续跑 dry-run；真实 PG + 定向 service/HTTP + tsc/build/Prisma | TEST-COURSE-CONTENT-BINDING-001、TEST-CONTRACT-001 |
| `ContentCatalog.listTeacherAssignableScopes`、Teacher assignable HTTP | LearningAccess 授权班级、Courses Admin active binding、immutable document version、项目关系；后续 #23 | 授权先于任何内容读取；off/shadow/enabled 与 allowlist 四态；同项目 class/course/KB + ready/active 交集；稀疏搜索与 course/lesson/binding keyset；过期/跨班/跨筛选 cursor；直属 lesson 知识点、严格白名单、HTTP 错误与 Nest 单向依赖；定向 spec + tsc/build/Prisma validate | TEST-TEACHER-ASSIGNABLE-CONTENT-001、TEST-ACCESS-002、TEST-COURSE-CONTENT-BINDING-001、TEST-CONTRACT-001 |
| `frontend/src/api/request.ts`、`frontend/src/api/learning-insight.ts`、`frontend/src/modules/learning-insight.ts`、`LearningInsightCard.vue`、`AppMainLayout.vue` | 所有前端 API 消费者；学生首页/学习分析与教师单生学情；三端手机布局；V1 对话 SSE 降级 | 三角色路径/解包 + 教师受信任清单/越权 URL/身份不匹配 + 投影摘要与资源竞态/test + 共享卡片与布局 typecheck/build + 学生/教师桌面和 390px 真实渲染 | TEST-PROJECTION-006、TEST-CONTRACT-001、TEST-TUTOR-010 |
| `ocr-service/` | Knowledge Admin 文档处理 | OCR test + 后端 OCR/parse 相关 spec | — |
| `prototypes/ai-gateway-prototype/`、`.github/`、`deploy/` | 国内业务服务的 AI 调用和发布链 | gateway test + `ai-boundary.spec.ts` + repository safety + pre-release CI | TEST-AI-BOUNDARY-001 |

## 快速选测

### 核心 CI 外层计时

修改 `scripts/run-core-learning-tests.mjs` 的整组 watchdog 时，先运行 `node --test scripts/test/core-learning-runner.spec.mjs`（TEST-CI-BROWSER-WATCHDOG-001），再按项目默认 `bash scripts/local-ci.sh` 验证实际受影响范围。定向合同测试不能签发统一 CI 证明；全部具名用例及零失败/零跳过门禁仍须满足。

### 单题错题辅导

- 后端：`cd backend && node --test --require ts-node/register test/wrong-question-coaching.spec.ts test/student-uploaded-wrong-question.spec.ts test/wrong-question-list-status.spec.ts test/student-wrong-question-ai-analysis.spec.ts`，随后 backend build。
- 前端：`cd frontend && node --experimental-strip-types --test test/wrong-book-answer-visibility.spec.mjs test/wrong-question-correction-status.spec.mjs test/student-ai-entry.spec.mjs`，随后 frontend build。
- 本地联测只使用新建隔离库 `wrongbook_coaching_acceptance_20260905`，建立本分支 schema 后，以 `WRONGBOOK_PREVIEW_DATABASE_URL` 启动 `node --require ts-node/register test/support/wrong-question-coaching-preview.ts`（固定 loopback 3001）。前端代理保持既有 3001；设置 `WRONGBOOK_LOCAL_ACCEPTANCE=1 TEST_BASE_URL=http://127.0.0.1:5324 CHROME_EXECUTABLE_PATH=<本机Chrome可执行文件> TEST_QUESTION_IMAGE=<合成题图>` 后运行上述 browser integration test。夹具服务不得部署或指向生产数据库。

### #75 V1 goalSuggestion transport

改动普通 V1 Ask 的 suggestion matcher、Legacy compatibility response 或 SSE terminal 时，选测以下两个定向源码；本次按任务约束未执行：

```bash
cd backend && node --test --require ts-node/register \
  test/goal-topic-matcher.spec.ts \
  test/learning-unit-http-adapter.spec.ts
```

### #23 教师任务 V2（后端已实现，默认关闭）

### #43 班级任务批次 V2（默认关闭）

改动 `teacher_task_worklist` V2、批次 Store、cursor、迁移或教师 HTTP 时，运行 `teacher-task-interface.spec.ts`、`prisma-teacher-task-store.spec.ts`、`teacher-learning-projection-http-adapter.spec.ts` 与可用的 `teacher-task-batch-worklist-postgres.integration.spec.ts`，再执行 Prisma validate/generate、tsc 与后端 build。V1 worklist 六字段是兼容窗口，不能由 V2 替代或删除。

改动 `ContentCatalog` scope receipt、Intervention V2 Port、LearningEvents lifecycle/replay、teacher/student/parent V2 Adapter 或 #23 migration 时，只跑 #23 定向契约集与 #11 `teacher-task-interface.spec.ts` 兼容边界，再执行 Prisma validate、tsc、backend build；migration 仅在专用数据库从 `Git 引用 origin/main` schema 建基线后验证本票 migration 与关键约束。当前 Sol 证据为定向 58/58、专用 PostgreSQL migration/约束、Prisma validate/generate、tsc/build 通过；前端另票验收。

```bash
# 后端常规 CI 集（排除需外部数据的验收集）
cd backend && npm run test:ci

# TEST-DOCUMENT-VERSIONING-001：只对临时、专用本机 issue106 数据库执行。
# migration 必须先于 PostgreSQL 契约测试；B1 只验证 expand/dry-run，禁止传入 production 数据库或执行 apply/cutover。
cd backend && DATABASE_URL=postgresql://user:password@127.0.0.1:5432/issue106 \
  npx prisma migrate deploy
cd backend && DATABASE_URL=postgresql://user:password@127.0.0.1:5432/issue106 \
  npx prisma validate
cd backend && npx prisma generate
cd backend && ISSUE106_DATABASE_URL=postgresql://user:password@127.0.0.1:5432/issue106 \
  node --test --require ts-node/register \
    test/document-versioning.service.spec.ts \
    test/document-version-reader.spec.ts \
    test/document-versioning-backfill.spec.ts \
    test/document-versioning-http.spec.ts \
    test/document-versioning-nest-boundary.spec.ts \
    test/document-versioning-postgres.integration.spec.ts
cd backend && node --test --require ts-node/register \
  test/document-import.service.spec.ts \
  test/document-parser-scanned-pdf.spec.ts \
  test/blockify-page-source.spec.ts \
  test/blockify-unicode.spec.ts \
  test/outline-pages.spec.ts \
  test/outline-persistence.spec.ts \
  test/outline-chunk-binding.spec.ts \
  test/embedding.service.spec.ts \
  test/retrieval-formula.spec.ts \
  test/retrieval-textbook-history.spec.ts \
  test/source-citation.service.spec.ts \
  test/source-file-integrity.spec.ts \
  test/textbook-rag-quality.spec.ts

# TEST-GUARDIAN-FAMILY-AGREEMENT-001：只对临时、专用本机 issue65 数据库执行。
# migration 必须先于测试；测试完成后可销毁该隔离数据库，不触及任何生产库。
# 紧急回滚先设置 GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED=false；该开关只停止 #65 读取，
# janitor 须继续运行至最大 TTL 加观察期，删表必须另票通过新增 migration。
cd backend && TEST_DATABASE_URL=postgresql://user:password@127.0.0.1:5432/issue65 \
  DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
cd backend && TEST_DATABASE_URL=postgresql://user:password@127.0.0.1:5432/issue65 \
  node --test --require ts-node/register test/guardian-family-agreement-postgres.integration.spec.ts

# TEST-AI-GATEWAY-005：费曼证据、隐私裁剪与 Gateway/legacy 兼容
cd backend && node --test --require ts-node/register \
  test/llm-teachback-evaluator.spec.ts \
  test/learning-cycle-teachback.spec.ts \
  test/learning-events-outbox.spec.ts \
  test/learning-unit-http-adapter.spec.ts

# 对话、来源和检索的定向回归
cd backend && node --test --require ts-node/register \
  test/learning-unit-interface.spec.ts \
  test/learning-unit-http-adapter.spec.ts \
  test/intervention-interface.spec.ts \
  test/intervention-http-adapter.spec.ts \
  test/learning-evidence-interface.spec.ts \
  test/learning-evidence-ask.spec.ts \
  test/learning-cycle-micro-assessment.spec.ts \
  test/prisma-micro-assessment-grader.spec.ts \
  test/learning-evidence-micro-assessment.spec.ts \
  test/learning-cycle-correction.spec.ts \
  test/learning-evidence-correction.spec.ts \
  test/learning-evidence-variant-practice.spec.ts \
  test/learning-evidence-task-completion.spec.ts \
  test/learning-plan-interface.spec.ts \
  test/learning-plan-prisma.spec.ts \
  test/learning-plan-materialization.spec.ts \
  test/family-agreement.spec.ts \
  test/learning-plan-http-adapter.spec.ts \
  test/learning-events-outbox.spec.ts \
  test/learner-insight-interface.spec.ts \
  test/learner-insight-events.spec.ts \
  test/learner-insight-prisma.spec.ts \
  test/learning-access-interface.spec.ts \
  test/learning-access-prisma.spec.ts \
  test/learning-projection-interface.spec.ts \
  test/learning-projection-prisma.spec.ts \
  test/learning-projection-http-adapter.spec.ts \
  test/parent-learning-projection-http-adapter.spec.ts \
  test/content-supply-interface.spec.ts \
  test/content-supply-ask.spec.ts \
  test/chat-completion-port.spec.ts \
  test/student-v1-sse-gateway-pilot.spec.ts \
  test/student-v2-gateway-pilot.spec.ts \
  test/tutor-compatibility.spec.ts \
  test/ai-boundary.spec.ts \
  test/student-kb-context-switch.spec.ts \
  test/student-kb-access.spec.ts \
  test/student-greeting.spec.ts \
  test/student-v2-messages.spec.ts \
  test/student-v2-feedback.spec.ts \
  test/student-v2-query-knowledge.spec.ts \
  test/student-v2-section-location.spec.ts \
  test/retrieval-textbook-history.spec.ts \
  test/source-citation.service.spec.ts \
  test/source-file-integrity.spec.ts \
  test/source-file-ticket.service.spec.ts

# 学生投影真实 HTTP 烟测（需要允许临时本机回环端口）
node --test --require ts-node/register test/learning-projection-http.smoke.ts

# 前端
cd frontend && npm test && npm run build
```

## 阶段门禁

```bash
# 阶段收口：安全、后端、RAG、前端、OCR、网关和构建
bash scripts/pre-release-check.sh --ci

# 发布前如需真实下游验收，在明确环境和凭据后单独执行
XIANGYANG_ACCEPTANCE_BASE_URL=https://staging.example.com \
  bash scripts/pre-release-check.sh --live
```

`--live` 会触及真实服务，不属于普通本地回归；未获得发布/验收范围时不自动执行。

## 基线与失败处理

- 上次全绿基线：2026-08-23，`f9c7067..HEAD` 的 P0 四个本地提交；工作树干净，详见 `TESTS.md`。
- 任一门禁失败时，先区分代码失败、数据/凭据阻塞和沙箱端口限制，不把后两者伪装为通过。
- 变更造成失败时仅回滚当次变更；不覆盖未归属的工作树内容。


## AI 教练指令库（历史命令，当前不可直接复跑）

本节指令库测试、浏览器测试及数据库夹具在当前快照缺失。以下保留当时的隔离条件与覆盖范围，不作为现行执行清单；需要该专项时先按现行 PromptAdmin/TeachingInstructions 契约补齐可执行测试，禁止将缺文件记为通过。

指令配置、版本或 V1 教练读取变化时，运行 `coach-instruction-library.spec.ts`、`student-kb-context-switch.spec.ts`、`llm-learning-coach-prompt.spec.ts` 和 `student-greeting.spec.ts`，再运行前后端类型检查与构建。数据库测试只接受 `COACH_TEST_DATABASE_URL` 指向本机 `数据库 coach_test`，禁止使用现有业务库。该测试验证 additive migration，会重建其测试库内的版本引用列；不得与浏览器夹具并发运行。

浏览器测试需要 `COACH_UI_BASE_URL`、`COACH_TEST_API_URL`、`CHROME_EXECUTABLE_PATH`；后端夹具由 `历史夹具路径 backend/test/support/coach-instruction-fixture.ts（当前快照缺失）` 的 `createCoachFixture().startHttp()` 提供。只替换认证和上游模型，指令/会话 HTTP 进入真实控制器与 PostgreSQL。测试完成后调用 app.close()/fixture.close()。无需执行生产迁移或改变真实模型配置。

## AI 模型配置（历史命令，当前不可直接复跑）

下列命令中的模型管理测试当前缺失；保留原命令作为历史线索，当前专项覆盖尚需重新定位或恢复验证。不得以仍存在的 Chat Port/KB 测试替代缺失的管理端权限与配置覆盖。

`cd backend && node --test --require ts-node/register test/ai-model-management.spec.ts test/chat-completion-port.spec.ts test/student-kb-context-switch.spec.ts`，以及前后端构建。配置测试使用本机合成上游和内存持久化夹具，权限走真实 Guard/Controller；不读取真实环境或提交真实 Key。指令库夹具已恢复原 alias 模式，数据库回归沿用上节命令。

## 构建缓存与 staging（#1083）

关联 `TEST-BUILD-CACHE-001`。调用点为 `scripts/local-ci.sh` 的编译阶段和仅构建入口、`scripts/local-staging.sh`，以及国内全量/仅前端发布脚本。配置回归：`bash scripts/local-ci.sh --check config`；真实产物检查分别使用 `--build backend` / `--build frontend`，重复运行确认缓存命中。部署切换和业务路径仍需对应环境验收，配置夹具不能替代。

### 本地签名构建包发布（#1083）

关联 `TEST-RELEASE-ARTIFACT-001`，入口 `scripts/local-release.sh`，传输 `deploy/scripts/send-domestic-artifact.sh`，接收 `deploy/server-bootstrap/domestic-release.sh` 与国内两种发布脚本。配置范围回归须覆盖本机直接发布不创建附件/不调度 Actions、最新 CI 失败拒绝、包内 CI 证明验签、旧 SHA 构建兼容、新入口能力探测、错误产物拒绝、前端回滚、Linux 依赖与迁移接线保留；生产验收必须使用精确 main SHA、真实 local-ci 状态及获授权的直接发布或 production 工作流，另记录实际耗时。
