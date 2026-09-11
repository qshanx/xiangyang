# ARCHITECTURE.md —— 当前架构契约

## 对话几何图示（2026-09-11，本地接入，未部署）

`LlmService` 的输出协议允许受限 `geometry` 代码块；原教学指令、模型路由和 `math-diagram` JSON 协议保留。消息正文仍由既有聊天存储持有，无 Schema/API 变化。
前端 `richMarkdown` 通过 `geometryDiagram` 调用固定 Geometry DSL 源码快照，限制操作、长度、嵌套和对象数，计算中点/投影/交点并验证显式几何标记。校验通过才输出隔离的 SVG data image；失败只展示提示，不执行模型 HTML/JS，也不把图形渲染成功当作题意一致或证明正确。流式未闭合图块显示等待，历史正文按相同协议回放。无额外模型调用或自动修复回路；真实模型生成稳定性尚待验收。详见 `docs/specs/ai-coach-geometry-integration.md`。

## 私人学习项目（2026-09-10，发布候选）

`LearningProjects` 由 LearningRuntime 组装私有 Prisma owner，持有 `StudentLearningProject` 的学生归属、默认教材、学习要求和乐观锁版本。学生 Controller 只调用根 public/v1；不复用教师 `Project` 的权限含义。教材发现与校验复用 `ContentCatalog.listAvailableForLearner`。

V1 `TutorConversationHandler` 创建时复核项目所有者、版本与教材，将项目 ID、教材 ID、学习要求快照写入 `ChatSession`。同学生创建请求键唯一，指纹冲突拒绝；项目更新不改写历史。`StudentService` 将会话快照交给既有 `ConversationContext`，以 user-role 偏好加入普通及流式模型历史，不提升为系统指令、不混入其他对话。AI Gateway 仍无状态。

候选基于最新主分支隔离整理，尚未发布。迁移、回滚与验证见 `docs/specs/ai-coach-learning-projects-verification.md`。

2026-09-09 本地实现（未部署）：错题图片识别服务从上游正文流提取未完成 JSON 中的题干、原作答、学科和图形说明，通过 `preview` SSE 投影逐步展示。预览不是学习事实；完整 JSON 经既有卡片解析后，上传服务才创建私有草稿及原图。页面只显示预览文字，最终 `done` 替换成可编辑核对卡，中断不产生可确认的半成品。模型、识别提示词和确认入库流程不变。

> 本文只写当前可由代码、配置或已接受 ADR 验证的事实。未来目标与迁移阶段见 `docs/可复用学习核心模块改造方案.md`；当前 API 与 V1/V2 兼容边界见 `CONTRACT.md`。

## 1. 架构摘要

Issue #508 画像一致性前置修复（本地实现，未部署）：`LearnerInsightHandler.consume` 在读取学习事实前保留当前画像快照，提交时在既有学生事务锁内比较该快照与当前状态；发生交错写入则回滚消费凭证并重新读取事实、重新计算，最多尝试三次，仍冲突时交给既有事件重试机制。比较不依赖题目编号、opaque Evidence token 的排序或掌握分数；较新的错误事实仍可降低掌握评价。内存 Adapter 的状态检查、回调和凭证提交保持同步原子段，以匹配生产事务语义。无 Schema、角色 API 或判分规则变更；#508 的公共题库、命名测试、知识点分类及 RAG 完整流程仍是后续范围。

Issue #530 课时五步学习（本地实现，未部署）：`LessonFiveStepLearning` 与追加式事件是课前小测、引导学习、题型归纳、课后小测、反思复盘的唯一进度脊柱。学生端只可操作服务端确认的当前步骤；revision 用于并发恢复，刷新与重登继续同一轮。第一步仅在同课程存在可读的实际 AI 学习会话时创建固定题库的三题复习，否则明确标记首次学习；第二步的关系答案及判定事实留在服务端，浏览器只读当前知识点和通过进度；第三步只读已审核固定题库摘要；第四步在整课知识点范围固定 3—5 题并排除本轮课前题，简答判定和错题订正仍由 Assessment/WrongQuestion owner 写入。第五步保存三项反思后才完成。教师/家长读取同一事实的安全摘要，不取得对话或作答内容；题库不足时失败关闭，不在学生入口实时出题。详见 ADR-0021。

Issue #511 题库分类与教师命名测试（本地实现，未部署）：公共 `QuestionBank` 继续按课程承载题目，`Grade`、`Subject`、`Chapter`、`KnowledgePoint` 保持教学目录；新增 `TextbookEdition` 表示年级、学科、版本与册别，`Course.textbookEditionId` 可空以兼容旧课程。`Question.estimatedDurationSeconds` 同样可空且仅接受正秒数，避免强迫历史题目回填。`QuestionImportBatch` 记录来源文件、AI 分类候选、教学范围和教师确认，`QuestionSet` 与不可变 `QuestionSetVersion`/item 固定“第一单元测试”、期中或期末的题目引用、排序、内容版本和哈希；新建批次或测试编排时数据库验证课程、课时、知识点和题库范围。Markdown 写入口现要求教师给出命名测试和恰好五题，在同一事务创建 confirmed batch 和 published set/version；教师预览仅以该 batch 的 opaque ref 读取，逐题复核当前版本/hash 和授权范围，然后按上传顺序冻结 `QuestionSelectionDecision` 并由 publication 认领。它们不复制 `Question.content`，学生作答仍引用统一题目；任务教材范围继续由既有 `documentVersionRef` 冻结。AI 分类确认的单独交互、学生五题评分分流和版本化 RAG 运行时读取仍未在本票切换。

2026-09-05 本地错题性能切片（未发布）：识别仅生成原题识别卡和备课解析，不再内联生成/补齐五道变式；确认新空变式卡只保存原题与私有错题记录，继续兼容旧五题草稿。变式生成及入库复用现有 `prepareCoachingPractice`，仅学生通过复述后执行，无新 Module/表/后台任务。模型选择和中转配置不改；增加无内容的单次模型尝试计时与错误分类。UI 等待计时与完成页按阶段显示，不能据此宣称真实中转已提速。

2026-09-05 本地费曼切片（未发布）：既有单题兼容辅导在原模型调用内请求受限 `teachBack` 评估；业务端验证阶段和学生引文，空泛确认/单独答案不放行，错误回补讲。同次复述消息范围由私有 JSON 中可选 `teachBackStartIndex` 标识，支持分轮补充，无 Schema 迁移；不改变尚待收敛的共享教练会话所有权，不代表真实模型语义评估已验收。

2026-09-07 #534 费曼评估恢复：`StudentWrongQuestionAiAnalysisService` 在 explain 阶段强制校验完整评估及本轮引文，协议或来源错误先修复一次，仍失败返回 503；系统评估失败不再生成“学生需要重新复述”的消息。`StudentUploadedWrongQuestionService` 用经校验的 verdict 统一决定回复与阶段；ready 进入 practice、incomplete 只反馈 gap、incorrect 回 guide。既有 `coachingState` 可选 `evaluations` 保存版本、请求、阶段前后、判定、缺口及原消息位置，和消息/阶段一起 CAS 保存；此字段不进入学生 HTTP 快照，失败日志仅记录安全分类并以 requestId 关联模型尝试。旧 JSON 缺少该字段仍可读，无 Schema 迁移；旧应用回滚可忽略该字段，既有消息和进度保持兼容。语义正确性仍需真实模型验收，引用校验本身不等于证明理解。

2026-09-07 #539 手动下一步：按阿磊确认的规则，上传错题兼容辅导提供 `POST /student/wrong-questions/:id/coaching/advance`，仅由当前学生将 guide→explain 或 explain→practice。服务端校验 fromPhase/version/requestId，将未发送输入、阶段、消息和 `evaluations.verdict=manual` 一起 CAS 保存，不调用 AI、不写掌握/订正状态；当前阶段的安全快照新增可选 `manualAdvance` 提示来源，评估明细仍私有。相同命令重放返回当前快照，改内容重用请求号或过期阶段返回冲突。引导进入复述时重新界定本轮证据范围；AI 自动判断路径保留。五题提交/反思与判分规则未改变。本条替代下文“必须经 AI 判定引导和复述才能练习”的限制；没有 Schema 或依赖变更，旧客户端和旧 JSON 兼容。

2026-09-05 发布安全边界：国内固定发布流程遇 PostgreSQL 不可用时直接停止，不再消费历史恢复请求自动恢复数据库；数据库恢复须独立授权。迁移前备份和失败时仅回滚应用的边界不变。

2026-09-05 错题固定指令临时调整（本地未发布）：按阿磊要求，`StudentWrongQuestionAiAnalysisService` 的识别、互动辅导和变式生成改用同目录 `wrong-question-coach-instructions.ts` 中的固定 v1 指令，不读取/修改 KnowledgePrompt 或依赖新公共指令解析接口。三类调用分别使用自己的输出协议；系统指令与题图/对话/训练结果数据分开。模型选择、中转适配、普通错题分析和已有存储不变。后文“复用错题上传教练指令设置”的旧描述暂由本条替代；公共指令版本与正式共享教练接线仍待后续实施，代码版本标签不是持久化会话指令版本。

学生可在学习入口选择任一已启用且已完成解析、向量化并含合格文档的教材；学生读取不再依赖项目、班级、课程或单独知识库授权。课程学习轮次仍可将项目显式知识库绑定与课程 `defaultKnowledgeBaseId` 作为本轮优先范围；它不按名称猜测、扫描或复制知识库，也不写入教材或学生数据。

学生 V1 AI 教练入口由独立系统提示词驱动：页内选择教材时直接把整本教材绑定到新会话；外部知识点入口以稳定 `contentRef + knowledgePointRef` 调用同一页面，既有课程入口的稳定 `lessonRef` 也必须经 `ContentCatalog.listLearnerKnowledgeScopes` 解析为已授权教材和正式知识点，随后直接创建以知识点命名的会话。AI 生成的选择题或填空题及学生作答通过受限标记保存在既有聊天消息中，供后续统计；不直接写入掌握度、错题、任务或 LearningRound 状态。AI 教练页不再开放旧 LearningRound、测试中心或订正练习界面。

> 修正：本文件下方历史文字中 “V2 继续兼容原有私表 upsert” 已失效。TutorQualityFeedback 的 V1/V2 提交现共用 context reader 与 sanitizer，唯一写入 canonical aggregate、不可变 revision 和 submit receipt；`chat_message_feedback_v2` 只在 V2 历史 canonical 缺失时作批量只读兼容回退。

质量审核员仅通过独立前端入口进入 TutorQualityFeedback 复核页，不获得知识库或通用管理工作区权限。关闭决定与 reviewer、decision、reviewedAt 及 actor-scoped Idempotency-Key/请求指纹 receipt 同事务持久化；同键同载荷重放、同键异载荷失败关闭。

会话删除只在已验证本人会话的同一事务内调用 TutorQualityFeedback 私有 deletion participant；V1 单删仅将 identity 标为 `soft_deleted` 并递增 identityVersion，保留 canonical feedback/revision/receipt 但所有读取与提交失败关闭。V1 clearAll/V2 删除先锁定 identity，再按 receipt、revision、aggregate、identity 顺序物理清理后继续消息/会话；失败整单回滚，跨用户会话不触发清理。

reviewed-confirm 在 claim 后把原始追踪上下文、不可变 selection/grading snapshot 的恢复收据、可信服务器时钟签发的 grace/retryAt 与 lease 私有地写入同一 `PaperAssessmentAttempt` JSON。HTTP 微测成功后先以 CAS 记录 `micro_assessment_committed` 的安全 outcome hash/ref，再最终化；运行时私有 Pump 不会在 `validated`/pre-commit 阶段调用微测或写 Evidence，而是只用私有幂等 receipt reader 查验已存在的 `paper-assessment-reviewed:<attemptRef>` 事实：有回执才提交该 phase 并最终化，无回执则安全释放回 selection-ready 等学生重试。所有 lease 的续租、释放、退避、终态与最终化都要求可信 `now < leaseUntil`；永久领域错误直接 terminal failed，只有依赖/lease 异常退避，最多三次。学生现有 `paper_assessment` 读侧仅在 `private, no-store` 响应投影最小 recovery state/retryAt，不返回 worker、内部错误、selection 或 grading 引用。

`CollaborationReminder` 是独立深 Module，拥有协作提醒、固定回执、幂等、CAS 与私密/安全读模型；不复用 `LearningReminder`、Intervention、统一通知或角色 HTTP。根 `learning-core/public/v1` 只导出 `COLLABORATION_REMINDER` 与窄 Interface。发送在 Prisma 单事务内重新证明当前有效 guardian/shared-self 或当前班主任（学科教师、助教拒绝），并重验 canonical `StudyTasksDaily` 归属后写入；提醒正文仅进学生 inbox 与同 senderKind 的发送者 outbox。协作时间线是独立白名单 DTO，仅含类型、时间、受限 task destination 和固定回执，绝不含内部 ref、正文或学习私密数据。四个视图 cursor 为绑定 actor/role/learner/view 的 AES-GCM+HMAC 私有 token，未配置 `COLLABORATION_REMINDER_CURSOR_SECRET` 即失败关闭。Schema/migration 已加入，但尚未执行真实 migration/PG 或前端验收。

LearningUnit 现已接管间隔复测命令和受限读题：`spaced_retest_questions` 只接受学生 actor、课时/任务/cycle 稳定引用与追踪上下文，沿 `retest_scheduled → teachback_submitted → practice_submitted` 因果链读取当前 cycle 恰好 3 题的安全投影。Prisma source 复核 pending `spaced_retest` task 的 learner/sourceId，并只选择题干、类型与选项，绝不输出答案、解析或 option 正确位。复测作答、错题和证据由 LearningUnit 内部事务拥有，`StudyTasksDaily` 完成与 `task_completed` 仍只由 Intervention 写入，LearningUnit 通过公共 Interface 委托它，不形成第二个任务状态写者。

五题强化周期另以 `LearningUnit.read(task_bound_targeted_practice)` 和 `submit_task_bound_targeted_practice` 暴露 task-bound 窄用例：角色 Adapter 只交付当前学生、canonical `daily-task` 与追踪上下文，核心从 `StudyTasksDaily → QuestionSelectionDecision → LearningPlanItem → LearningEvidence` 重新证明 owner、固定八题和阶段，并只投影首五题或第 3—7 天内的后三题。Content 私有 snapshot reader 严格剥离 grades；公开 `sourceRevision` 由持久链派生为不透明修订。任务状态仍只由 Intervention 写入，恢复重放只继续既有 Evidence/调度/完成编排，不新增 session 表或第二状态 owner。

学生本人上传和授权班主任代收的试卷现在共用 `LearningUnit.prepare_paper_assessment / confirm_paper_assessment`。`PaperAssessmentAttempt` 是 OCR intake 的唯一持久状态，保存操作人、学习者、来源、班级授权范围、内容哈希、确认者、候选与幂等凭据；它不是 LearningEvidence。教师代收目前继续使用既有、guard 保护的 multipart 私有临时上传，并按 `head_teacher`—在籍学生校验授权。#90 当前只保留未暴露的 A0：`ContentCatalog.resolveTeacherPaperScope` 可解析当前 class/lesson/binding 快照，nullable `teacherScope` 可作为内部 attempt snapshot；旧 prepare 不要求该 scope，当前没有教师 read/review/select/confirm 的 canonical HTTP。真正的 teacher grant → LearningAsset 暂存 → learner OCR claim 八步链路尚未实现，因此不得让客户端提交 assetRef、不得新增 grant/permit，也不得删除 multipart 或将 scope seam 宣称为已切流。学生本人可通过 `LearningUnit.read({ view:'paper_assessment' })` 重读自己的候选安全投影；HTTP 只返回 `private, no-store` 的候选文字、产品化清晰度、页码、candidate version、学生自己的已核对选项/作答与 `QuestionSupply.suggestForPaperCandidate` 的同课时已审核题建议，不返回 OCR 原始 confidence、题库数字 ID、正确答案、解析或可提交题目引用。学生 `PATCH` 只能以同 attempt 的 opaque `candidateRef`、`expectedCandidateVersion`、规范化题面、可选选项和本人作答核对一个候选；PaperAssessment 在 attempt JSON 内以 CAS 和 idempotency receipt 固定 candidate snapshot，同 key 重放、异输入冲突、旧版本失败。任何未确认 reviewed selection 在候选编辑后删除，已 claim/confirmed attempt 不可编辑。`PAPER_QUESTION_SELECTION_OWNER` 是仅供 PaperAssessment 组合的私有 owner token：它在已核验学生、attempt 与 server-derived OCR 文字后，从同 lesson approved 客观题固定 learner + attempt 的三题及私有判分快照；根 `QuestionSupply` 只保留安全读题能力。学生新入口只提交同 attempt 的 `candidateRef + suggestionRef + answer`，由 PaperAssessment CAS 写入内部 question refs；新确认不接收题目 ID，私有 grader 的 immutable snapshot 连同评分结果交给既有 MicroAssessment 单写作答、错题、订正链和追加式证据，后续题库修改/停用不得影响该次结果，selection/confirmation 重放或并发不得新增事实。旧 `confirm_paper_assessment` 与其裸 `questionRef` 兼容路径仅在尚未建立 reviewed selection 的旧 attempt 保留；selection 已建立时它稳定失败并只能走安全确认入口。OCR Port 只返回 `candidateRef + text` 的待确认候选或稳定失败。原始二进制只存在私有临时目录，OCR 结束或失败后由 Upload Port 清理。生产只在 `OCR_SERVICE_URL` 精确等于 `http://localhost:3090/ocr` 时启用本机 OCR Adapter；请求禁止重定向，目录逃逸、符号链接、超限输入/响应和其他目标全部失败关闭，且不记录原文。不得把未确认候选或原始试卷正文写入证据、画像或 AI 网关。

`ReviewedWholePaperIntake` 是 #110 的 module-private 教师整卷 intake 编排，未从根 `public/v1` 或任何 HTTP Adapter 导出。它只接收可信后端生成并在重试中复用的 attemptRef、教师 actor、稳定 learner/class/course/lesson/binding 与已暂存 asset/hash；先经 `ContentCatalog.resolveTeacherPaperScope` 的 LearningAccess 重验，再以当前 `listTeacherAssignableScopes` 精确绑定 course/lesson/binding/version，随后才调用 `PaperIntakeAssetOwner` 的单次 asset admission 和 ReviewedWholePaper create/replay。若 attempt 创建失败，只有本命令新建的 admission 才走可信 revoke；重放的既有 usage 永不撤销。该链路不读取路径或字节，不创建 OCR/Evidence/Outbox，也不改变现有三题 `PaperAssessmentAttempt`。

#111 的私有 `PaperAssessmentBatch` 与其 durable permit/intake bridge 现在使用同一 sealed `micro_3 | reviewed_whole_paper` scope：旧 permit 省略 kind 时确定为 `micro_3 + unitRef`；整卷 permit 必须固定 `bindingRef + courseRef`，并与 `teachingScopeRef` 精确一致。首次 issuance 的 `expiresAt` 是幂等键的不可变事实，跨整点 replay 复用它；batch 固定 2—60 个成员即固定容量。`TEACHER_WHOLE_PAPER_BATCH_MODE=off|shadow|enabled` 分别门禁 create/upload/read，shadow 还须 allowlist 与 activatedAt。上传 guard 在 Multer 前重验 mode、owner scope、过期与成员 grant；grant 是一成员一条、带短 lease 的 batch CAS 状态。`ReviewedWholePaperBatchCoordinator` 是唯一教师整卷批次组合 owner：创建按有界完整分页的当前可发布 scope 与每名 learner 重验 class/course/lesson/binding；私有 ingress 由服务端安全 display name stage，再调用既有 `ReviewedWholePaperIntake.admit` 创建/replay child，最后 CAS 链接 `wholePaperChildRef`。Controller 不访问 ORM、路径、asset 或 child Store。`GET /api/teacher/paper-assessment-batches/:batchRef` 先取不含成员的 private scope，再重验当前 course/binding，读成员后逐一重验 learner/class/lesson，并在最后再次检查 catalog；安全 progress 仅含批次版本、计数、成员 opaque ref、phase，且仅在同一授权 fence 后可附 child 的 `{attemptRef,state,nextAction}`，绝不返回 asset、OCR、答案或结果。`teacher_paper_batch_result` 现同时支持整卷 availability：先以不含成员 scope 验证当前班级和完整分页 course/binding 唯一性，才读取当前 roster 与单个 repeatable-read snapshot；confirmed child 还必须有对应 learner/source 的已提交 `paper_assessment_submitted` Evidence。授权 decision 或 snapshot token 漂移均丢弃结果并重试一次。公开投影只输出稳定计数，`unavailable` 与 `failed` 分开，绝不输出 child、Evidence、评分或题目。

同一私有 ReviewedWholePaper owner 现保存 OCR page-block 基础：operator-only CAS 将 `created → recognizing → review_required`，或 `recognizing → recognition_failed`。可信 OCR 仅以最多 30 个 page text 输入，规范化总文本最多 200,000 Unicode code points；每一页（包括空页）固定一条私有 block。blockRef 与 segmentation input hash 都由 asset hash、generation、页号和规范化文本 hash 决定；同 generation 的相同 pages 重放既有 block，任一漂移失败关闭。LearningAsset 只可为已 admission 的教师/学习者/attempt/asset/hash 发出单次 OCR read capability，路径、storage key 和 bytes 只交给私有 OCR adapter。当前三题 `PaperAssessmentOcrPort` 只返回单段 text 与可选页标记，不能证明页总数、连续性或空页，故不接入整卷 complete；整卷私有 port 明确要求完整 `pageCount + 1..N` pages 后才可接线。整卷人工复核现在有独立的私有 append-only Store/Schema，不复用评分 revision：它以 teacher privacy owner、attempt/asset/inputHash/source revision/source attempt version 绑定至 page blocks 或上一条 manual revision，最多 25 个 split/merge/edit/remove/insert 操作产生不可变 output snapshot；完整 revision 以同 attempt lock CAS 追加后状态转为 `ready_to_confirm`，后续 revision 仍可覆盖该草稿并产生新不可变 revision。私有 `ReviewedWholePaperManualReviewHandler.apply` 只从可信教师 actor 派生 owner，先按客户端给出的 source fence 重建并复核 OCR/immutable revision 来源，再构造并追加该 revision；该锚点让同一命令在成功后仍可稳定重放，不允许客户端传 owner。它不写 item、发布/确认、Evidence/Outbox 或角色 HTTP，也不暴露原始 OCR JSON。评分时，专用 `ReviewedWholePaperQuestionSnapshotOwner`（不复用强制三题的 `PaperQuestionSelectionOwner`）只接受 owner 已规范化并持久化的题面/学生作答、opaque attempt item 与经双重复验的当前 teacher/class/course/binding/lesson scope；仅唯一的同课时已审核客观题可产出包含题目引用、版本、内容 hash 与 answer-rule hash 的私有不可变快照，绝不输出正确答案。无匹配、歧义或范围异常均不得猜测，项目保持 `score_only`；匹配后由快照内部的答题结果决定 `follow_up` 或 `no_follow_up`，HTTP 既不能提交 correctAnswer/总分也不返回快照。私有授权读取先按 owner 取得仅含 attempt/learner/class/course/binding/version 的 minimal scope，再以 LearningAccess 与 ContentCatalog 有界完整分页重验当前教师、班级、学习者、课程和绑定；仅全部匹配后才读取完整草稿 aggregate，随后重复同一完整 current check，前后两次均允许才返回，任一撤权或依赖失败均丢弃 aggregate 并失败关闭。`GET /api/teacher/whole-paper-assessments/:attemptRef` 仅调用该授权 reader 并输出其安全 draft projection，响应始终 `private, no-store`；projection 只含草稿状态/版本、页面文本块、项目分数与处置、当前汇总，绝不含 operator、学习者/班级/课程/binding、asset、哈希、OCR 原始数据或题库快照。

LearningProjection 已增加班主任班级工作清单：公开查询只含教师 actor、班级稳定引用与追踪上下文。它内部使用经审计的 `LearningAccess.listAuthorizedLearners` 限定班级学生，再聚合各人的同源 LearnerInsight 为需强化、等待阐述、证据积累或无需优先跟进的有序清单。实现不暴露知识点、单题、原始证据或私密对话；未在授权清单中的班级在读取 Insight 前失败关闭。教师 HTTP Adapter 与学情分析页都只消费这条公开投影。教师任务发布在同一授权 roster 内可省略目标（全班），或给出经投影筛选后的学生稳定引用（筛选组/个人）；每名目标学生仍获得独立的 `StudyTasksDaily` 与 LearningEvidence，状态只由 Intervention 管理。`Intervention.progress(teacher_task_worklist)` 的 V2 读侧先由 `LearningAccess.listAuthorizedClasses(teacher_class_context.read)` 证明班主任—班级关系，再由 teacher-task 私有 Store 按固定 target、每日任务、follow-up 投影和反馈归约班级全历史批次；它不读 LearningUnit 私表、不写状态，V1 兼容工作清单保持原有本人/roster 语义。

LearningProjection 的 `guardian_wrong_question_summary` 在 LearningAccess 授权后才调用私有窄 Source，聚合家长可读的错题摘要。公开结果仅含目标 `User.name`、学科/知识点名称、去重订正计数与规范 UTC 时间；不含内部 ID、题目、答案、作答、错因、证据或审计内部键。授权拒绝时 Source 零调用；授权后 Source、完整性或时钟异常统一为 unavailable 空集。学生错题本仍是唯一单题复习和订正入口。`learner_attention_center` 先以专用 `learner_attention.read` 授权收紧为当前 active student 本人的 `learner_full`，拒绝时四个 owner 零读取；获准后才编排 LearningPlan 家庭约定、CollaborationReminder、PeriodicSummary student notification 与 Intervention 家庭支持四个 owner 的只读页/计数。`learner_attention_summary` 使用同一授权，只调用四个 owner 的窄 count 读侧，不读取或返回 item/正文；任一来源不可用时受影响 count 与 total 为 null，并列出不可用来源。legacy 家庭支持的 stable-ref 回复仍由 Intervention 单一 owner 处理：新 Adapter 只提交 opaque `supportRef`、受限回执与 `expectedStateVersion`，owner 从锁定提醒恢复可信业务关联并忽略客户端 correlation 对业务关系的影响；旧数字路由保留并走同一 owner 写入。四个 owner 保持各自状态和 cursor，Projection 不持久化、不切片计数，也不返回正文、答案或证据。Projection 以私有 AES-GCM+HMAC cursor envelope 绑定 student、active role、tab 与 source，使用 `LEARNER_ATTENTION_CURSOR_CURRENT_KEY` 和可选 `LEARNER_ATTENTION_CURSOR_PREVIOUS_KEY` 完成轮换；owner 故障按 source 表示 partial，全部 owner 不可用才失败关闭。学生 HTTP 只接受单一 source 的 opaque cursor/limit，`private, no-store`，可关闭该新入口并保留旧 owner HTTP 兼容路径作为回滚。

`learner_activity_timeline`、`learner_activity_calendar` 与 `learner_activity_detail` 是 #45 的受限读侧：学生本人先经 `learner_activity.read` 授权，再由私有 `LearnerActivityTimelineSource` 从 `LearningEvidenceReader` 读取权威事实。Projection 私有 `LearnerActivityIdentity/IndexState/Inbox` 只保存稳定 UUID、evidence pointer、类型与本地日；所有 `learning-evidence.recorded.v1` 仅入 Inbox，回填通过固定 Evidence source fence 分批建 DISPLAYED identity，非展示事实只确认 fence，随后最多确认 50 条 Inbox，并以当前 sourceVersion 比较失败关闭，绝不复制 payload、答案或业务事实。时间线 cursor、日历 streak 与 canonical detail 输出持久 `learning-activity:<uuid>`；旧 AES-GCM 详情 ref 仅保留兼容读取。HTTP 始终只输出安全标题、摘要、UTC 时间、本地日及月内日摘要，`private, no-store`，索引未追平、跨 learner、策略或事实异常均 unavailable。

`GuardianGuidance` 是独立深 Module：Parent HTTP 必须先经 `LearningProjection.read(guardian_learning_overview)` 完成当前家长—孩子授权与 `guardian_summary` 裁剪，才把 pending/completed task 数、初步掌握数和至多三个薄弱知识点展示名交给该 Module。它以安全输入、提示词版本和模型 alias 的哈希复用私有缓存；默认关闭或 alias 缺失不查缓存也不调用模型。启用时只通过 `ChatCompletionPort` 访问 AI Gateway，并只接受 `focus`、`supportAction`、`communicationScript` 三键 JSON；模型/缓存失败统一返回 unavailable，绝不写学习事实、风险或任务。

`PeriodicLearningSummary` 是学习事实的独立深 Module：学生以幂等 job 请求已结束的阶段范围，私有 worker 以固定 Evidence source fence 读取并归约；成功最终化在同一 Prisma 事务写不可变 Summary、student/guardian/teacher 三份 role snapshot、job completion 与 `periodic-learning-summary.generated.v1` Outbox。生成事件在没有消费者时停放，首个消费者订阅后恢复。根 `public/v1` 只暴露请求/查 job 的窄 Interface 与 token。`LearningProjection` 只能通过私有只读 Summary Source 读取历史、详情和 revision；它先以 `periodic_learning_summary.read` 评估当前 student self、有效亲子关系或可证教师关系，再只返回对应 audience 的 immutable snapshot。Summary 不依赖 Projection 或 Access。#24 的三个非根 owner seam 分别冻结班主任 roster、正式教师任务聚合与每生 Evidence manifest；其中 Intervention Source 对效果只消费 #23 `teacher-task-follow-up.lifecycle.v1` 的白名单 verdict 和既有 canonical projection baseline，在 `periodEnd` 前按 target/knowledge point 选择最高 attempt 的最高状态，不读题目、评分、标题或学习者私表。每个知识点的展示名也只取正式教师任务的 `knowledgePointDisplayNameSnapshot`；它与 8 个期末效果桶一起冻结在私有 task snapshot 中，同一知识点快照冲突失败关闭。Summary 的私有 class-review Job 只用这三份冻结输入，在单一事务内持久化 Job completion、不可变 review payload 与同一 class/range 的 revision chain；相同 input hash 重用版本、变化追加 revision。其 deterministic reducer 只从脱敏 aggregate 生成持久 summary payload；教师 HTTP 以新的窄 Interface dispatch 并读取 latest/history，每次经 roster capture 重验当前班主任授权，响应 `private, no-store`，不反查 learner/Evidence。detail/revisions 可从持久 review 映射生成时刻、冻结完整度计数，以及按知识点冻结的 `effectAtClose` 目标桶和确定性候选；latest/history 仍不公开该细节。它不回读 owner，不公开 learner、答案、Evidence、任务/attempt refs、hash 或备注，也不臆造当前模型未存的 roster/input-cut。`CLASS_TEACHING_REVIEW_MODE` 默认/非法/`off` 使这些新 HTTP 出口失败关闭且私有 worker 不领取 Job，`shadow` 限环境 allowlist 中的规范班主任，`enabled` 才正常开放。生成命令把严格顶层 week anchor、month year-month 或 stage date range 映射给 LearningCalendarPolicy 的受信任关闭期归一化；顶层 selector 与 policy version 一并绑定 fingerprintVersion 2 的 Job 幂等指纹。#28 的自动化 cursor、refresh intent/inbox 与 job trigger/business key 均由本 Module 私有持久化；`learning-evidence.recorded.v1` 先由 event-id inbox 去重，再只为冻结 roster 中、已完成且最新的自然周/月 range 合并 refresh intent。唯一 Pump 领取 intent 后使用该 range 最近完成 Job 的冻结 roster、收件人、时期和日历版本创建 generation-keyed system revision Job；既有 Job finalization 仍是 revision、`class-teaching-review.generated.v1` Outbox 与失败语义的唯一 owner。自然周/月 outbox 由既有通知 owner 创建无 payload 的教师 unread，教师 list/read 接口每次重验当前班级授权；`Reviews` 页面仅消费此提醒、先标记已读再跳转既有详情页，不复制 review 状态。Intervention 在教师任务完成事务内额外写安全的 `teaching-review-input.changed.v1`：只含 classRef、task_completed 与单一 completedAt 归属时点；事件无订阅者时停放，Summary 的私有 subscriber 注册后恢复，并按 eventRef 去重、classRef 与 `affectedAt` 命中已完成且最新的自然范围后提升 refresh intent。发布、效果、反馈、私有备注及 old/new 日期纠正尚未接入，不得把它们当作 refresh 输入。旧 `/student/report` 保持冻结兼容，仅允许当前学生身份与空 query、固定 no-store；环境显式关闭时返回 410，保留路径只记录无身份、无正文的访问计量。

#24 的生成命令仍直接进入 `PeriodicLearningSummary`；job、latest、history、detail 与 revisions 读取已统一进入 `LearningProjection` 的 class-review 窄 query。Projection 每次先以当前 `LearningAccess.listAuthorizedClasses` 验证班主任—班级关系，再调用 Summary 的既有不可变只读接口进行同次 roster 重验；它不触发生成、reducer 或 owner 重算。未知 job/review、他人资源和撤权均收敛为 `not_found`，Controller 只解包已裁剪投影并固定 `private, no-store`。

`ParentTaskSummary` 是家长通知中心的独立深 Module owner，不属于 LearningProjection。它在每次列表、翻页和详情先以 `parent_task_summary.read` 经 LearningAccess 授权；Intervention 只通过三个受限 reader Port 提供 reminder、当前任务与日历任务事实。家长历史日历同样属于该 owner：LearningPlan 仅通过 `LearningCalendarPolicy` 提供唯一 Shanghai 本地日/scope/revision，Intervention calendar reader 只读取持久 `learningLocalDate/learningTimezone` 的 canonical 任务；`taskDate` 仅用于稳定排序、cursor 与持久事实一致性校验，绝不用于推导本地日。月 scope 与日期 keyset cursor 均为绑定 actor/role/learner/view/revision/throughLocalDate 的 AES-GCM opaque token。任务创建、物化和完成与 learner 单调 `calendarRevision` 在原 owner transaction 内提交；回填审计缺失时日历失败关闭。日历不使用 reminder、浏览器日期或任务 destination，且不提供 mutation 或未来安排。旧 `/parent/reminders` 保持兼容 outbox 语义，Notifications 已切到安全摘要入口。

家长学习报告的多孩选择同样不复用角色 CRUD：`LearningAccess.listBoundLearners` 只从有效亲子绑定返回启用孩子的稳定引用、姓名和审计引用；家长 HTTP Adapter 不直读 `ParentChild` 或 Prisma。报告页先消费该清单，再以选中的孩子调用既有 `LearningProjection.read`；前端深 Module 负责响应解码与过期响应丢弃，页面不推断学习阶段，也不接触私密学习内容。

认证会话现在绑定一个服务端确认的 `activeRole`。access/refresh Token 分别固定为 `type=access`/`type=refresh`，每请求 `JwtStrategy` 只接受 access；角色端全局 Guard 与前端启动恢复共同保证当前请求只有一个角色及其权限。切换开始进入前端 session transition：Axios 请求拦截器在本地拒绝所有普通 HTTP 请求，不附带旧 Token；当前 Token 只允许完成 `/auth/active-role` 切换请求。仅对应切换响应能原子写入新双 Token、解除 transition 并推进新 epoch。401、登出或切换失败才清空会话，旧请求不得回填凭据或角色页面数据；`availableRoles` 只用于发起切换，不能替代当前授权。普通学生注册在一个用户上写入 `student + parent` 两条角色，默认以学生角色登录；切换角色必须调用 `/auth/active-role` 重新签发双 Token。共享账号的家长视角由 LearningAccess 识别同一用户的 `parent:<id> → student:<id>`，返回 `accessMode=shared_self` 且只给 `guardian_summary`，完全不创建或读取亲子关系记录；前端只显示本人摘要，不显示选择或绑定孩子控件。既有独立家长仍以 `accessMode=guardian_binding` 使用有效关系和多孩清单。详见 ADR-0012。

根 `public/v1` 同时导出 LearnerCourseJourney、LearnerCourseProgress 及 token。Journey 已接管学生本人课程浏览、课程详情和课时详情的授权、目录、进度、内容与跨章导航：canonical 课程浏览由同一 `read({ view: 'courses' })` 在 Handler 内去重、过滤、按最近完成时间和课程引用排序，并用绑定学生/筛选/版本的 opaque cursor 有界续页；Prisma 的项目、班级、课程与学习记录关系仍不出 Module。已发布且绑定 `defaultKnowledgeBaseId` 的正式教材课程是显式全员可读范围，其 RAG 轮次只读使用该默认教材；未绑定教材的项目课程仍只由直接/班级项目授权进入，且公共结果不伪造 `projectRef`。Progress 通过一个 `complete` 行为接管课时完成、本人授权、并发串行、幂等、进度与 `lesson_completed` 证据事务。Journey 的课时详情和 Progress 用同一课时来源/进度版本生成器：canonical 完成命令带回两版本，Progress 在 learner+lesson 锁内复核，来源或进度冲突失败关闭；首次完成唯一，已完成快照与同键重放不再产生额外学习事实。学生自主学习已由 `/api/student/learning-entry`、`learning-courses`、`learning-lessons` 及完成命令使用稳定引用与 `activeRole=student` 接入两者；canonical 完成 body 不含客户端时长，时长由 Progress owner policy 决定。旧数字 ID、`courseId` 兼容入参与 `0 | 1 isFree` 仍停留在旧学生 HTTP Adapter，未删除，待兼容调用观察后另票退役。两个 Module 均由 `LearningCoreNestModule` 直接装配，未来 Module 不经角色 HTTP 即可调用。

`ContentSupply` 现也由 `LearningCoreNestModule` 直接导出 `CONTENT_SUPPLY`；它的 RAG 依赖由 `RagModule` 内部显式组装，不依赖 AppModule 的装配顺序。学生 V2 和未来 Module 只依赖根公共入口与核心 Nest Module，不知道内容模块的物理路径。

根 `learning-core/public/v1` 还直接导出 `LearningPlan`、`LEARNING_PLAN` 与既有 `LEARNING_CALENDAR_POLICY`：每日计划、家庭约定和领域 action target 的调用方不经角色 HTTP，也不导出 Prisma、Vue 路由或 HTTP 细节。Calendar policy 的 `scope/localDate/range/normalizeClosedPeriod` 统一委托 Learning Core 内部无状态纯算法；后者以内部受信任服务器时钟归一化 ISO 周、自然月或显式范围，并仅返回已关闭的半开 UTC 周期。生产时区固定 Asia/Shanghai，显式 IANA/DST 仅供内部算法验证，不拥有数据库、任务状态或授权。

#24（班级周期复盘）、#28（学生周报/月报）和 #113（教师自然周/月复盘）都是 `normalizeClosedPeriod()` 的未来下游，当前仍等待该 seam 后各自的 Job、调度、通知、修订或角色投影实现；本 Module 不提前拥有这些业务状态。

当前系统是一个 Vue SPA + NestJS 模块化单体 + PostgreSQL 的业务服务，另有独立 OCR 进程和境外 AI 网关。`backend/src/learning-core/public/v1` 是学习核心唯一公共导入入口，统一导出 LearningUnit、WrongQuestionBook、Intervention、LearningAccess、LearningProjection、ContentSupply、TutorQualityFeedback、LearningEvidenceReader、LearningEvents、token 和稳定错误码。核心代码不再 import Student V1/V2；外层 `LearningRuntimeNestModule` 只组合仍依赖旧角色实现的 LearningUnit，WrongQuestionBook 与 Intervention 等核心自有能力由 `LearningCoreNestModule` 直接装配。LearningUnit 已接管 V1/V2 Ask、V1 SSE、3 题微测、费曼阐述、错题订正和变式题提交；其私有 `TutorAnswerIdentityOwner` 为每个已持久化 assistant message 固定 `tutor-answer:<uuid>`，并仅在 V1/V2 历史、发送和 V1 SSE 的安全投影中返回该引用。WrongQuestionBook 已接管学生错题列表的本人校验、稳定引用、题目/学科/章节/知识点批量拼装与订正状态，旧数值字段只在 HTTP Adapter 回填。旧 `/student/practice/submit` 仅作为固定 3 题微测的 HTTP 兼容 Adapter。Intervention 已接管学生 `complete_task`，以及教师向授权班级全班、筛选组或个人发布、回收进度和完成后反馈；每名学生任务状态与 `task_completed` 证据仍同事务提交，教师回收结果在后端权威返回完成率、未完成学生与完成效果证据。TutorQualityFeedback 已接管 V1/V2 学生 AI 回答反馈和管理质量复核：V2 数字路径只在私有 identity owner 内转换为 canonical answerRef；V1 窄 HTTP 只接受同一 opaque 引用。反馈 handler 重验本人身份与 provenance；私有 Adapter 对 V1 冻结 allowlist 问题、回答、附件存在性和来源快照到 canonical aggregate，V2 继续兼容原有私表 upsert。管理端只通过该 public Interface 读取 pending 负反馈和关闭当前 revision；KnowledgeAdmin 不读取反馈 Prisma 表。每次读取或复核在同一事务重新核验启用账号、精确 `admin_quality_reviewer` 角色及 `tutor_feedback:review` 权限，并先写不含正文的审计；结果仅投影受限快照，且不含 learner、会话或附件地址。它不写 LearningEvidence、任务、Insight 或 RAG。每条新学习事实与 `learning-evidence.recorded.v1` Outbox 事件同事务追加，提交后至少一次交付给内部 LearnerInsight；Insight 按 eventId 幂等生成可从事实重建的快照，但不从根公共入口暴露。LearningAccess 已统一本人、已确认亲子关系和可验证任课范围的画像读取决策与审计，亲子申请/确认/拒绝/解绑、幂等和变更审计已收口到同一 Interface；待确认不授权，解绑立即失效。LearningProjection 现在先授权、后读取同一 Insight，按 `learner_full | guardian_summary | instructor_summary` 裁剪学生、家长、教师视图，并显式返回 `insufficient_data` 与 `current | updating` 新鲜度；学生 `GET /api/student/learning-insight`、家长 `GET /api/parent/children/:childId/learning-insight` 与教师 `GET /api/teacher/students/:studentId/learning-insight` 已成为三个只依赖该 Interface 的角色 HTTP Adapter。教师 `GET /api/teacher/learning-students` 另通过 `LearningAccess.listAuthorizedLearners` 返回经审计的班主任学生清单，不暴露通用班级 CRUD。这些 Adapter 只 import `learning-core/public/v1`，追踪上下文与稳定错误到 HTTP 的转换位于外层 `common/learning-core-http.ts`，不再穿透核心内部 Adapter。学生首页、学生学习分析页、成长档案和教师学情分析页已读取该投影；教师页先读取受信任清单并校验 `learnerRef`，只展示授权摘要与字段策略说明。学生其他画像字段与家长看板/通知仍未完成切流；教师班级工作清单与家长学习报告已切流。当前只有可验证班主任范围可读，学科教师/助教继续失败关闭。家长支持和其他旧任务写入仍在兼容窗。ContentSupply 已接管 V2 Ask 的三种内容路径。原始教材查询、导入编排和其他旧学习状态写入仍在兼容窗。

学生首页、学习分析页、成长档案和教师学情分析页已成为四个真实页面消费者；成长档案不再用练习正确率重复判定掌握阶段。`/student/report` 只指向 `frontend/src/views/student/Report.vue`，未被导入且重复计算掌握与风险的嵌套旧页面已删除，路由/文件唯一性由前端门禁固定；正式页面通过真实 HTTP 与共享 `learning-insight` Module 取数，页面私有数据形状不再依赖已删除的报告 Mock Module，并由生产依赖门禁固定。三端前端通过 `LearningInsightHttpAdapter.read({ role, learnerId? })` 选择稳定角色路径并统一解包投影；教师候选学生只来自同一 Adapter 的 `listAuthorizedLearners()`，前端不信任 URL 姓名，并在家长/教师投影响应上核对 `learnerRef`。`learning-insight` 资源 Module 收口独立刷新、局部失败、主数据非阻塞与重试过期响应丢弃，`LearningInsightCard` 收口稳定阶段展示。错题列表与订正响应都公开 canonical `resolved`；前端纯 Adapter 严格解码为页面私有 `isResolved`，只显示“待订正 / 已订正”并移除手工标记掌握，旧 `isMastered` 不能覆盖列表订正事实。知识点掌握阶段继续只由 LearningProjection 表达。学生本人年级只读 Identity `GET /student/account` enrollment；匿名 `/student/grades` 未新增调用方，但在生产遥测前仍是受控兼容路由，严格空 query/body、no-store，显式环境关闭才返回 410，不能作为年级目录或其他角色旁路。`/student-v2/**` 仍是现役 Demo/脚本兼容面，不是新的历史 Archive：所有路由严格当前学生身份与请求形状、no-store；仅显式 `read_only` mode 先于业务依赖围栏其 command，`off` 才全部 410。V2 表和历史事实不写、不迁、不删，真正的 Archive 仍须由 #49/#56/#96 安全读侧前置完成后另切。共享 `GrowthFeedback` 通过纯 `summarizeLearningCompletion` Interface 将已提交的练习计数或课时完成转换为展示与导航；练习计数非法时失败关闭为中性反馈。该 Module 不再 POST `/student/task-feedback`，也不自行估算成长、能力、风险或掌握阶段；后端该兼容路由目前仍保留，删除需另行证明无外部调用。共享 `AppMainLayout` 在手机端改为默认收起的导航抽屉，学生、家长、教师三端不再被固定侧栏挤压。

Learning Core 内部的数字稳定引用统一由纯 `canonical-learning-ref` Module 解析：只接受 `prefix:[1-9]\d*` 且 ID 不超过 JavaScript 安全整数上限。`require-command-learning-ref` 只负责将命令边界的解析失败映射为 `invalid_command`；持久化状态和依赖返回值的畸形引用映射为 `invalid_state`。LearningUnit、Intervention、LearningAccess、LearningProjection、ContentSupply、LearningEvidence、LearnerInsight、WrongQuestionBook、LearnerCourseJourney 与 LearnerCourseProgress 的 Handler/Adapter 不再各自解码，且在输入、Adapter 结果和公开输出三个边界失败关闭。该策略只是核心内部 seam，不从根 `public/v1` 导出；角色 HTTP Adapter 仍只负责数字 ID 与稳定引用之间的兼容转换。

### 已实现：AI 教练结构化学习轮次（#70）

`LearningUnit` 内部的 `LearningRoundHandler` 已拥有自主课时轮次、目标版本、固定三题快照与命令收据；它只组合四个私有窄 capability：`LearnerCourseJourney` 的本人课时资格/撤权复核、`ContentSupply` 的教材修订引用、Teaching Administration 的正式知识点目录，以及 Content 内部的 round-only 题目选择。round 只保存私有题面/判分快照和 claim，不读取角色 HTTP、不复制课程/教材/任务状态，也不直接写聊天消息、`LearningEvidence`、Outbox 或 `StudyTasksDaily`；既有 MicroAssessment 和 Intervention 仍是各自唯一 writer。

`WrongQuestionBook` Stage A 的 lifecycle 安全读在 canonical correction 前提供唯一 owner 的 stable question/content/knowledge-point refs 和 source fence。该 fence 由 lifecycle 状态、已审核或已停用 `Question` 的 review/content version、正式课时归属及完整 question→knowledge-point 关联共同派生；映射或题目版本变化使旧 fence 失效。已停用题保留历史错题只读投影但 action 固定为 `none`，生命周期 writer 不再接受新的订正；它不会重新进入 `QuestionSupply`。该读侧只复用已有 Question 的权威事实，不创建 #73 的 round、assessment、phase 或知识点掌握状态；这是 `Related to #78` 的 A0，而非 #78 完成声明。

- 只读 preview 不写库；学生带 preview 的 `goalVersion` 明确 `start` 后才创建/恢复 `active` 轮次。状态为 `active | paused | completed`；阶段为 `explanation | micro_assessment | correction | variant_practice | teachback | completed`。开始时 Content 私有 selection owner 返回三题，LearningRound 将安全题面与私有判分快照同 round 保存；非满分时同一 round 固定错题绑定，依次 claim 既有 Correction/Variant writer，变式正确后由 Content owner 排除旧题固定新三题并回到可提交的 `micro_assessment`。学生只提交 opaque selection 或 round/version/答案，不提交题目、错题、教材或知识点身份。通过的费曼阐述只经内部 `LearningTaskScheduler → Intervention` bridge 请求调度；Intervention 从不可变 micro/teachback 因果链计算第 3—7 天窗口，并在同一事务创建/恢复唯一 task 与 `retest_scheduled` receipt。
- `learning_rounds` 与 `learning_round_command_receipts` 为追加 migration；按 learner 的 PostgreSQL advisory lock、部分唯一 active index、目标唯一键和 `(learner,idempotencyKey)` 收据共同保证同一学生至多一个 active、同键重放或稳定冲突。开始/暂停/恢复均先复核授权和目标/round version；切换或恢复另一轮必须显式 `confirmSwitch`，旧 active 只会被暂停。
- 轮次目标只允许当前学生的已授权课时和一个既有正式知识点。已持久化轮次（包括 receipt replay）每次都先复核绑定：绑定课时来源已缺失为 `not_found`，撤权为不泄露 owner 细节的 `forbidden`；已绑定课时的教材、目录成员、正式知识点或任一目标版本事实消失/修订为 `invalid_state`；三者都只附白名单 `return_to_lesson` recovery action。微测与阐述都先在 round transaction 内 claim，再由 RoutedLearningUnit 从 immutable snapshot 恢复普通三题微测或费曼阐述命令；进程中断只能以同键重试，不能由不同 key 进入或由题库实时状态改变历史判分。微测 3/3 才进入 `teachback`；阐述通过后才将 round 标记 `completed`，而现有 Teachback/Intervention writer 仍单独生成间隔复测任务。#77 仅把到期 `spaced_retest` 任务接入 round：它保持原 cycle 的固定三题，完成后由 SpacedRetest→Intervention 写链，再以 cycle/schedule/effect/correlation 因果收据重验；之后每一步重新计算当前 content/catalog goalVersion。`teacher_assignment` 没有学生确认或学习闭环证明的 owner contract，必须在 source capability 和 round runtime 都以 `invalid_state` 拒绝，不能以教师目标冒充完成证明。首次查找不存在或不属于本人的 round 同样是 `not_found`，但不能据此推断 owner 内部细节。
- 学生 canonical Journey→Round HTTP handoff 只传 `lesson:<id>`/可选 `knowledge-point:<id>` stable ref：preview、start 与 lesson-scoped current 均委托同一 LearningUnit owner，Controller 不读 Prisma、不从 ref 猜测或转换数字 ID。lesson-scoped current 只在 active round 的已持久化课时与请求 ref 精确相同时返回结果；不匹配统一为 `round:null`，因此不向当前学生页面泄露另一课时目标。旧数字 preview/start 仅保留兼容转换，仍委托同一写者。
- #77 的 canonical `daily-task:<id>` preview/start 只传稳定 task ref。`Intervention` 的 Task Source capability 在 preview、开始和 task-bound round 的每次正常 phase 前重验学生归属、任务/周期版本与窗口；`learning_rounds` 以 additive taskRef/sourceRevision/cycle/effect receipt 冻结该 owner fence，旧 self-lesson row 保持 NULL 兼容。`knowledge_point` target 始终带 lesson/course/KP 三个引用；无 KP 的正式教师 target 使用独立 sealed `teacher_task` target（task/publication/target refs + `student_confirmation`），三列均为 NULL，绝不伪造 KP。学生确认由 `LearningRound → Intervention` 窄 Port 触发，Intervention 同事务写 `StudyTasksDaily`、`task_completed` durable evidence 及安全教学复盘输入事件；round 只保存并复验该 receipt，不复制任务状态。到期 `spaced_retest` 不调用通用 round 选题器：它复用既有 `SpacedRetestQuestionHandler` 从原 cycle 恢复固定三题，并由 `RoutedLearningUnit → SpacedRetestHandler → Intervention` 提交与完成任务；其 `spaced_retest` answer workspace 只以 roundRef 读取安全题面并提交 opaque 答案和 round version，Round 再恢复既有的 typed 提交，HTTP 不接收 task/cycle/source identity。失败后进入 source-specific `spaced_retest_reteach`，不落入普通 correction pool。Intervention 始终独占任务状态，LearningRound 不读任务 Prisma、不开第二会话或题库。
- #31-A 的五题强化由私有 `ReinforcementCycleHandler` 协调：Content `QuestionSupply` 以 learner+businessKey 一次冻结 8 道 reviewed 快照，仅向首期安全投影前 5 道；LearningEvidence 记录前 5 的 5/5 提交，Intervention 安排第 3—7 天的 `reinforcement_retest`，原 practice task 保持 pending/awaiting-recheck，余下 3 道与正式完成留待 #31-B。不新建 cycle 表，不修改旧三题 `ReinforcementPractice`、LearningRound 或 SpacedRetest。
- 默认 `AI_LEARNING_ROUND_ENABLED !== 'true'` 时 handler 在任何 owner 或数据库调用前返回 `feature_disabled`，外层 HTTP 固定为 404。生产 `LearningRuntimeNestModule` 仅把该深 handler 装入既有 `RoutedLearningUnit`；根 `public/v1` 只增加轮次 read/execute 类型，不导出 Journey/Content/Teaching 的私有 Port。
- 本 PR 是 Partial #73：除 fixed-three 微测/阐述协调及 round 级恢复 claim 外，`LearningRoundHandler` 的私有 deterministic `coach-action.v1` matrix 已作为 Ask 的读侧 gate，Intervention 也已收口间隔复测调度。policy 只允许 active/explanation 的普通回答、提示和再教进入既有 Ask owner；开始微测及 micro/teachback 的合法动作仅返回建议，未知、越阶段和 `start_spaced_retest` 统一 `retry_current_step`，不写消息、事实或 phase。低分 correction→固定 variant→新三题现由 round 编排。round-aware SSE 另以 receipt-first claim 和私有安全 journal 持久化 `text_delta | completed | failed`，按 round + 幂等键隔离重放；`Last-Event-ID` 只允许续播既有收据，不能新建模型调用，同 round 仅一个 active stream。每个新 attempt 固化 canonical V1 conversation ref 与 `ChatSession` FK，journal 再以 FK 属于 attempt；单会话软删在会话 owner transaction 内先标记关联 receipt `invalidated`（live claim 同时终态失败），随后 replay/append/settle 均失败关闭。clearAll 在未授权 journal/attempt 物理清理 participant 前会在同一 transaction、删除消息前稳定拒绝存在绑定流记录的会话，绝不留下半删正文。普通非 round SSE 保持原兼容帧；Issue #73 保持开启。
- #75 的普通 V1 Ask 只把现有用户文本交给 LearningUnit 私有的学习意图 gate；命中后，私有 matcher 仅从当前学生已授权课时与正式 Teaching membership 生成 canonical lesson/knowledge-point 候选及 server-derived version fence，HTTP、客户端与模型均不提供这些 ref。候选为空或 matcher 失败时保持既有 outcome。对命中候选，`RoutedLearningUnit` 在原 outcome 上追加可选 `goalSuggestion`，从而保留 Legacy Tutor 的不可枚举 V1 compatibility response；Student V1 Adapter 仅在普通非流响应或普通 SSE `done` 原子附加该安全字段。V2 与 round-aware stream 不走此建议传输路径。
- 学生正式 AI 学习教练 UI 是 V1 `/student/ai-teacher`：构建期 `VITE_STUDENT_AI_ENTRY_MODE=v1` 时主导航只展示这一入口，缺失、空或非法值保留双入口以便无数据回滚；V2 `/student/ai-teacher-v2` 保留旧深链接、会话/API/反馈/删除语义，只显示兼容说明与不携带 V2 session 的 V1 跳转。今日学习里的教师任务/到期复测和自主课时，以及课时、错题和对话建议入口都只把已有 canonical `daily-task`、`lesson` 或 `wrong-question` 提示交给 V1；V1 再经 LearningUnit preview 恢复当前来源、授权和版本。没有 V1 Round source 的既有强化练习仍留在其原有练习页，不伪造为 AI 教练来源。旧数字课时兼容页先从服务端详情取得 `lessonRef`，不由路由 ID 组装。资源层以 session epoch、AbortController 和 run key 丢弃旧响应，并把 active 或 preview-only 的服务端 `completionPath` 显示为可读学习路线。切换由服务端返回带 active round ref/version 的 `confirm_switch` action；前端 dialog 以 `Teleport` 隔离背景、打开时聚焦确认按钮、Tab/Shift+Tab 限于 dialog、Esc 取消并恢复触发按钮焦点；成功后若触发按钮已卸载则聚焦稳定的轮次面板。失败响应只严格解码白名单 recovery action：有 action 时唯一操作是“返回课时”，没有 action 才显示“重试”；不向 V1 聊天写入任何轮次状态。V1/V2 会话并未合并，#78 的错题闭环已完成而 V2 兼容债务仍保留。
- 当学习轮次处于讲解阶段，V1 聊天仅透传受限 `learningMode=socratic_guidance` 给 LearningUnit/Legacy Tutor；LLM 才追加一次一问一答的苏格拉底规则，普通问答不携带该字段。课前/课后 `LearningAssessment` 仍是唯一正式评测 writer；其 HTTP edge 只在当前学生已获该教材默认知识库授权、且正式已审核题库不足所需题型时，调用 Courses Admin 的私有 JSON 生成器补齐题目。补题记录带课程/课时/知识点、可验证 content hash、`published_ready` 与可辨识来源标签，随后由既有 QuestionSupply 选择；题库足够时绝不调用模型或写题。前端 `AssessmentAnswerCard` 是公共的纯作答界面：只接收服务端已创建的 `assessmentRef`，仅负责读取、草稿保存与提交。AI 教练在服务端 preview/创建评测成功后，以明确的 `assessmentRef` 卡片动作把同一组件嵌入助手消息；模型、聊天文本和前端都不能自造题目、范围或评测引用。每日入口由服务端 preview 同时签发昨日课时与知识点稳定引用，编排层据此创建昨日小测，提交后才显式进入当前课时的苏格拉底学习；课后创建仍由完成轮次编排并在测试中心复用同一组件。

教师授权班级读取现由 `LearningAccess.listAuthorizedClasses` 统一拥有：`GET /api/teacher/authorized-classes` 只返回班主任可管理的活跃班级、活跃学生数与固定范围，保留零学生班级；它不从学生清单反推班级，也不暴露学生明细或通用班级 CRUD。

家长关系管理同样只经 `LearningAccess.listGuardianRelationManagement/unbindGuardianRelation`：`GET/DELETE /api/parent/guardian-relations` 是只负责身份、严格输入、追踪与错误映射的浅 HTTP Adapter。列表只暴露启用家长与启用学生之间的 active 关系；`shared_self` 不产生可解绑目标。解绑以 receipt-first、CAS 和既有关系事件完成幂等状态变更，角色 HTTP 不直读或改写关系表。

## 2. Module 权责与状态归属

| Module | 当前唯一职责 | 当前拥有/修改的状态 | 对外 Interface | 允许依赖 | 当前问题 |
|---|---|---|---|---|---|
| Frontend | 学生、家长、教师和管理端页面壳、交互与 HTTP 调用 | 页面临时状态、Pinia 中服务端会话镜像 | `frontend/src/api/learning-insight.ts`、`frontend/src/modules/learning-insight.ts`、`frontend/src/modules/auth-session.ts`、`frontend/src/components/LearningInsightCard.vue`、`frontend/src/modules/learning-completion-feedback.ts`、`frontend/src/components/GrowthFeedback.vue`、`frontend/src/layout/AppMainLayout.vue` | 业务服务 HTTP | 启动经 `/auth/me` 恢复 `activeRole`，切换经服务端重新签发 Token；本地角色不再拥有授权决定；401/登出/切换以 epoch 失效旧请求，防止旧凭据或角色投影回填。#449 的共享画像 Module 只解码 allowlist 内的指数/等级/布尔证据摘要；`rebuild_required` 时不展示旧阶段，学生和家长复用同一卡片。其他学生画像字段仍待切流 |
| Identity & Access | 登录、用户、角色、权限、当前角色凭据和班级成员维护 | `User`、角色权限和班级成员；JWT 携带单一 `activeRole` | `/auth/login`、`/auth/refresh`、`/auth/me`、`/auth/active-role` + Jwt/ActiveRole Guard | Prisma | 每请求复核账号、tokenVersion 与当前角色；不决定学习投影范围，亲子关系生命周期由 LearningAccess 拥有 |
| IdentitySelfAccount | 家长本人资料/改密与学生本人安全账户投影的深 Module；隐藏原始载荷解码、角色复核、锁、密码 hash、tokenVersion 与最小审计 | 只修改当前 `User.name`、`User.phone`、`User.password`、`User.tokenVersion`；只读 StudentProfile/Grade，不拥有 Profile、UserRole、亲子关系或学习事实 | `IdentitySelfAccount.readSelfAccount/readStudentSelfAccount/updateSelfProfile/changeSelfPassword`；两个写用例接收 `unknown`。仅旧 `/student/profile` 可注入私有 `LegacyStudentProfileCompatibility`，将冻结旧投影和 name 写入转接到同一学生显示姓名 CAS | PostgreSQL `User/UserRole/StudentProfile/Grade/AuditLog`、bcrypt；不依赖角色 HTTP 或学习 Module | Student 投影固定提供 account/enrollment 版本、能力与 `grade:<id>` 稳定引用；档案缺失或无年级不会伪造默认值，失效年级失败关闭。旧 compatibility projection 对档案/年级异常显式失败，StudentController 不再通过 StudentService 读写 User/StudentProfile。角色 Controller 只传受信任 actor、原始 body与 IP；不存在 target ID 输入。成功审计只记录固定 changedFields/passwordChanged，拒绝审计只记录有限 reason code |
| Learning Access P4-B/P4-C | 集中管理亲子关系生命周期，并对学习资源做角色、关系和投影范围决策 | `GuardianRelationState/Event`；追加访问 `AuditLog`；`ParentChild` 为 active 兼容投影；`shared_self` 不持久化关系 | `LearningAccess.authorize/listBoundLearners/listAuthorizedLearners/listAuthorizedClasses/listGuardianRelationManagement/unbindGuardianRelation/changeRelation`；仅 #24 内部可用的 roster capture seam | Identity 账号/角色、PostgreSQL/Prisma | 同 ID 双角色返回 `shared_self` 且只限本人且无管理目标；独立家长只管理与启用学生的 active 绑定。解绑 receipt-first、CAS、可重放，立即使兼容投影失效。班主任班级读取在同一关系查询截止点复核账号、teacher 角色、head_teacher 与班级有效性；#24 roster capture 将同一班主任/班级关系与 active learner roster 固定为 revision 并写审计，且不对角色 HTTP 或根入口暴露；管理员特授未激活，学科教师/助教继续失败关闭 |
| Learning Core P1/P3/#70 | 对外提供版本化学习命令、流式事件和统一结果；内部提供学习闭环、轮次 owner 与 Chat 网络 Seam | Ask 仍通过 Legacy Adapter 修改旧聊天表；微测、订正、变式题与复测实现修改旧练习/错题表；`PaperAssessmentAttempt` 保存 OCR intake 及 server-owned reviewed selection；`LearningRound`/receipt 只由 LearningUnit 写 | `LearningUnit.read/execute/stream`；内部轮次 owner Port | ContentSupply、Journey 私有 source、Teaching 私有目录、LearningEvidence、Intervention、AI Gateway；不直接依赖角色 Module | 轮次 preview/start/pause/resume 已接入，默认关闭；它不写消息、证据或任务。微测—阐述—3—7 天复测闭环与安全学生试卷确认复用同一证据链；OCR 候选不是学习事实，任务完成仍委托唯一 Intervention owner |
| LearningAsset #49A | 拥有 AI 教练附件及 `paper_intake` 的 ingress、内容检测、asset identity、单 usage、撤权、cleanup intent、租约 worker 与崩溃恢复 | `LearningAsset/StageReceipt/Usage/CleanupIntent` 与私有对象根；不拥有聊天、消息、试卷 attempt 或教材文档 | internal-only `LearningAssetOwner.withOwnerTransaction/stage/readStaged/claimUsage/authorizeUsageRevocation/revokeUsage/reconcile`，以及私有 `PaperIntakeAssetOwner` 的 stage/attempt claim/one-shot OCR byte read/revoke | Identity 的启用 student 事实、PostgreSQL/Prisma、私有文件系统；不依赖角色 HTTP/Student/knowledge-admin | 学生试卷上传先进入受控 ingress 并只把 opaque `assetRef` 写入 attempt；OCR 先绑定 `paper-assessment:<id>` usage、单次读取内存字节，再在完成或失败时走 revoke/cleanup intent，绝不导出路径/key。已有旧 attempt 与教师收集上传仍是只读兼容边界；scope callback 后失效，物理删除只经已提交 intent；#49B 才把会话 participant 接入同一 transaction |
| WrongQuestionBook P3 读侧 | 为学生本人读取错题订正清单和 Stage A lifecycle 安全投影，隐藏引用校验、题目/学科/章节/知识点批量拼装和依赖失败收敛 | 不修改状态；读取 `WrongQuestion` 与已审核或已停用 `Question` 的正式内容/知识点事实 | `WrongQuestionBook.readLifecycle({ actorRef, wrongQuestionRef })` | PostgreSQL/Prisma；不依赖 Student 角色 Module | Stage A lifecycle 只返回安全 stable refs、`pending|resolved` 与 source fence；题目审核版本、content hash、正式课时归属或题目→知识点映射变化使 fence 失效。已停用题仅保留历史只读投影、action=`none`，不可再订正且不会回流 `QuestionSupply`。此 `Related to #78` A0 不创建 round、assessment 或第二个知识点状态；旧 `isMastered` 的读取与遗留手工写入均由学生角色私有兼容 Adapter 拥有，且不能改写订正状态；家长/教师不得用该 Interface 读取原始答案 |
| LearnerCourseJourney 读侧 | 为学生本人读取课程列表、课程目录和课时学习上下文，隐藏直接/班级项目授权、多表拼装、进度和跨章导航 | 不修改状态；只读项目关系、`Course/Chapter` 与 `StudyRecord` | `LearnerCourseJourney.read(...)` | PostgreSQL/Prisma；不依赖 Student 角色 Module | 当前只允许认证学生本人；缺失与越权详情统一 `not_found`；家长/教师后续应经授权投影复用稳定能力 |
| LearnerCourseProgress 写侧 | 完成本人课时，隐藏课程反查、直接/班级项目授权、并发锁、幂等、进度与下一课时 | `StudyRecord` 课时完成记录；同事务追加 `lesson_completed` 证据与 Outbox | `LearnerCourseProgress.complete(...)` | LearningEvidence、PostgreSQL/Prisma；不依赖 Student 角色 Module | 当前只允许认证学生本人；旧 HTTP 仍接收 `courseId` 但核心不信任它；其他角色与批量完成未激活 |
| Learning Evidence P2-A/P2-D | 类型化记录、原子批量、业务幂等、冲突识别、按学生查询，并为新事实生成版本化事件 | 追加式 `LearningEvidenceRecord`、幂等键、证据来源和同事务 `LearningEventOutbox` | 公共只读 `LearningEvidenceReader`；内部受限 `LearningEvidenceWriter` | PostgreSQL/Prisma；受信任的 LearningUnit/Intervention | 已接入的事实链都有 Outbox；教师任务发布/完成后反馈已收口，其他旧进度写入尚未收口 |
| Learning Events P2-D | 提交后扫描 Outbox、顺序调用进程内订阅者、成功确认、失败或无订阅者时延迟重试 | `LearningEventOutbox` 的交付状态、次数、下次可用时间和错误摘要 | `LearningEvents.subscribe(eventType, subscriber)` | PostgreSQL/Prisma、进程内 subscriber | 当前只有 `learning-evidence.recorded.v1`；已接 Insight，尚无三端投影订阅者或外部消息代理 |
| Learner Insight P4-A | 从追加式 LearningEvidence 归约知识点阶段、掌握指数与活动计数，提供可重建内部快照 | `LearnerInsightSnapshot`、每事件处理凭证与 opaque Evidence fence | 子模块内 `LearnerInsightReader.snapshot`；根 `public/v1` 不导出 | LearningEvidenceReader、LearningEvents、PostgreSQL/Prisma | #449 的在线消费者先重读已提交事实并按同一 fence 重算；3/3 微测、通过阐述、合法延迟复测分别形成 60/75/90 的阶段证据，旧 fence 必须重建；风险/习惯仍未激活 |
| Learning Projection P4-D | 授权后将同一 Insight 或活动读取裁剪为角色视图，隐藏关系查询、内部快照、聚合和证据版本对比 | 不拥有业务真相；当前无独立持久化投影 | `LearningProjection.read` | LearningAccess、内部 LearnerInsight、私有 Prisma Source | 已激活 `learner_insight`、学生 `learner_dashboard`、`learner_study_analysis`、`learner_practice` 与 `learner_sync_practice`、三个角色 HTTP Adapter、三个学生画像页和教师单生学情页；学生可读指数/证据摘要，家长仅读同源安全汇总，活动/待订正/练习正确率不表达掌握 |
| Intervention P2-C/P5 | 完成学习任务并隐藏归属校验、状态转换、幂等、证据和事务 | 拥有 `StudyTasksDaily` 的完成转换；教师发布为同一任务表逐学生创建 | `Intervention.dispatch/ progress`；仅 #24 内部可用的 teaching-review aggregate Source | LearningEvidence、PostgreSQL/Prisma；不依赖角色 Module | 学生完成、教师按全班/筛选组/个人发布、结果清单与完成后反馈已接入；#24 aggregate Source 仅按 Access 固定 roster、本地日期和时区返回 completed/pending/skipped 计数及版本，不泄漏 ref；家长支持仍在兼容窗 |
| FocusSession #13 | 管理已授权任务关联的短时专注会话、最小个人设备信号和受管设备锁定租约 | 内存会话及最小 `page_left`/`offline` 计数；不写任务、证据或掌握度 | `LearningFocus.start/end/recordSignal/read` | 仅通过 `Intervention.progress(learner_today_tasks)` 证明本人待完成任务；受管设备只经可替换 `DeviceFocusPort` | 当前为本地内存 adapter；个人设备不强制锁定，受管设备未授权即失败关闭，超时自动解锁；未来 Module 只能导入根 `public/v1` |
| LearningPlan P6 | 决定「今天先做什么」：行动候选归一化、固定优先级排序、学生本地日期判定、每日计划版本与家庭约定生命周期；普通项通过窄命令委托 Intervention 物化，强化项只委托 LearningUnit 五题周期 | `LearningPlanVersion`、`LearningPlanItem`、`FamilyAgreement`、`StudentPlanChoice` 与幂等映射；私有 `GuardianFamilyAgreementPageSnapshot/Item` 只保存短期脱敏分页展示，不是约定事实或历史；不拥有任务的 pending/completed 状态 | `LearningPlan.read/dispatch`；`LearningCalendarPolicy.scope/localDate/range/month/normalizeClosedPeriod` | LearningAccess、LearningEvents、Intervention、LearningUnit、PostgreSQL/Prisma；内部 calendar pure policy；不依赖角色 Module | 学生今日学习单、家庭约定与自主选择命令已激活；强化 target 是 `lessonRef+chapterRef+knowledgePointRef`，以 `plan-item:<id>` 调用已存在五题周期，周期经 Intervention 只创建或重放一条初始任务；旧三题 JSON 只读为 retired。`guardian_family_agreements` 必须先以 `family_agreement.read` 授权，再在 REPEATABLE READ 中把本家长/孩子的脱敏 DTO 固定为 PostgreSQL TTL 快照，续页重新授权并复核 owner/learner/版本/到期。cursor 只签名 snapshotRef+position；投影 action 仅含领域 target，前端边缘映射既有流程；日历 range 为含首含尾本地日期到半开 UTC 区间，`month()` 由同一 owner 返回完整 Gregorian 自然月本地日；严格日期/IANA 输入失败关闭；`normalizeClosedPeriod` 以同一算法和内部 Clock 判断周期已关闭；生产仍固定 Asia/Shanghai，个人时区未激活 |
| Content Supply P2-B/#109/#31 | 按调用者和稳定内容引用提供可用教材片段与来源身份；在 LearningAccess 授权班级后投影教师可发布的正式内容范围；审核后固定安全题集 | `Question` 的审核字段、不可变 review event 与 selection decision；不拥有学习任务、成绩、错题或学习事实 | `ContentSupply.resolve`；根 `ContentCatalog.listTeacherAssignableScopes`；学生本人 `QuestionSupply.select`；受信任 Projection 的 `QuestionSupply.countAvailableForLessons` | 内部 ContentAccess、LearningAccess、module-private `QuestionSelectionGrader/QuestionReviewOwner`、TeacherAssignableContentSource、Prisma、RAG | `QuestionSupply` 只返回安全题面、选项和快照标识，或按课时的安全可用题量；答案/讲解与判分材料只在 LearningUnit 可注入的私有 grader 中使用。教师 requester 仍失败关闭，等待课程/学生授权用例；既有题默认 pending_review。专项 5+3 会话、任务物化与提交已接入，LearningPlan 只传真实章节/知识点 pointer 与 plan item business key，不构造题目或第二任务 |

`#39` 的受限 `QUESTION_AUTHORING_OWNER` 仅注入教师 Adapter；`GET /api/teacher/questions` 接受规范 `class/binding/course` scope、可选 `state`、`cursor`、`limit`，先复核持久化教师角色的 `question:view` 及当前课程范围。列表以 `id DESC` 和 `q1:<id>` cursor 续页，固定 `Cache-Control: private, no-store`，且仅返回题干摘要、题型、难度、来源、authoring/content/placement version 与 `isOwner`；答案、解析、content JSON、hash、审计和学生数据均不返回。经同一 current scope 的 `GET /api/teacher/questions/:questionId` 才可返回严格白名单的题干、选项、正确答案、解析和管理版本；它不返回任意 `content` JSON、hash、审计或学生数据。`POST /api/teacher/questions` 已接入同一私有 create-draft owner：仅接收 scope 与草稿白名单、必填幂等/追踪上下文，owner 在事务内重验持久 `question:create` 和当前 scope，并以 `teacherRef + idempotencyKey` receipt/canonical command hash 固定首次 `questionRef`；同键漂移冲突，不复用审核事件，响应同样为 private no-store。`POST /api/teacher/questions/:questionId/bind` 由同一 owner 在同一 Prisma 事务内锁定账号、班级/教师关系、binding、课时、主要知识点和项目课程关系后重新验证范围、本人手工题所有权和 `published_unbound` 的 placement CAS；只写同课程课时、主要知识点和对应 relation，迁移到 `published_ready` 后才符合安全 `QuestionSupply` 的新选择门槛。`POST /copy` 在同一锁和当前 scope 内仅复制本人已发布手工题的内容与选项为新 `draft`，不携带审核、placement、选择/作答或其他历史；`POST /retire` 以 contentVersion CAS 软停用本人已发布手工题，保留原题与历史快照但令其不再进入新选择。课程后台旧重生成器仅可删除自身标记、且未进入 authoring 状态的 `generated` 题，不能删除或改写手工题与其发布 placement。
| Student V1 | 学生问答、练习、错题兼容写入、任务、报告与来源访问 | 多个学习相关表、聊天 V1；不再拥有课时完成写侧、Dashboard、学习分析或三种练习聚合 | `/student/*`；会话生命周期由 `StudentChatSessionService`、Dashboard/学习分析/智能/专项/同步练习由 LearningProjection、课程旅程读由 LearnerCourseJourney、课时完成由 LearnerCourseProgress、问答/练习由 LearningUnit、错题列表由 WrongQuestionBook、任务完成由 Intervention 适配；错题 AI 分析由私有深 Module 承担 | Prisma、RAG、Chat Gateway Port、Auth | 内部仍过宽；会话生命周期、Dashboard、学习分析、三种练习、课程旅程读、课时完成、SSE、错题列表、错题 AI 分析与任务完成已迁出复杂性。旧 LearningRuntime 仅保留消息读取薄转发；周期报告、日历和历史等读侧仍待复用 Projection |
| Student V2 | V2 会话、消息、反馈和知识库切换 | `ChatSessionV2`、`ChatMessageV2`、反馈；Ask 成功时事务内委托 LearningEvidence 写事实 | `/student-v2/*` | Prisma、ContentSupply、LearningEvidence、Chat Gateway 路由配置 | Ask 内容读取已统一走 ContentSupply，模块缺失时失败关闭且无直连旁路；原始查询和其他路由仍在兼容窗 |
| Teaching Administration | 教材、课程、班级、项目与教学配置 CRUD；明确确认课时与不可变教材范围的正式 binding；课程方案/课时内容生成只交给私有 `CourseGenerationAiService.completeJson` | 教材、课程、章节、知识点、班级、项目；`CourseContentScopeBinding/Idempotency` 与知识点重绑审计 | 各管理 Controller；`CourseContentBindingService`；受控 `Grade8MathCourseBootstrapService`；内部 `completeJson` | Prisma、DocumentVersioning ready 读事实、RAG、AI Gateway Chat Port、AI 模型兼容 Adapter | binding 只接受 ready 同源 stable refs，新 ready 不自动替代；创建/替代/退役和知识点重绑经固定锁序、幂等与审计。八年级数学的正式版本化建课只取同一知识库的 current-ready 且已有目录版本，并由当前管理员作为 audit actor；历史八年级数学教材则可由受控发布脚本只读既有 RAG 分块与旧目录，创建全员可见的 `defaultKnowledgeBaseId` 课程树。该兼容路径仅在课程侧补齐缺失的课时导航文案，并为无既有知识点的课时建立一个同名学习主题，以定位学习轮次与可保存答题卡；不写入或回填教材/RAG，也不伪造 version binding。#109 仅通过 ContentCatalog 内部受限读侧消费 active binding，不写 binding、不自动采用新 ready version，也不把 Prisma model 暴露给教师 HTTP |
| Knowledge Ingestion | 文档上传、解析、分块、章节树、向量化和重处理编排；`KnowledgeDocumentProcessingService` 拥有 durable receipt、租约与重试，`DocumentImportService.run` 仍是 legacy 产物写入执行器 | 知识库、文档、内容块、章节树、Embedding、`KnowledgeDocumentProcessingJob`、版本质量复核 | `/knowledge-admin/*`；legacy 上传/ZIP/预览确认和单文档重解析/OCR/重向量化只受理任务；受控 `/versioned-pilot/*` 只受理环境精确声明的两份既有文档；内部 `run(documentId, standard | automatic | ocr)`、`rebuildExistingVersion` | Prisma、Parser、Blockify、Outline、RAG、OCR、DocumentVersioning、AI Gateway Chat Port | 管理 HTTP 不等待 OCR/向量化：worker 以 PostgreSQL 任务租约执行 `queued → recognizing → validating → quality_review → embedding → retrieval_validation → published`。`versioned` pilot 在私有 staging/version generation 中完成 OCR/解析、Gateway 质量复核、目标模型/维度向量和锚点检索验收；review、vector pointer 任一未 ready 时 promotion 失败且旧 ready pointer 不动。`DOCUMENT_VERSION_RETRIEVAL_READ=enabled` 时，RAG 只对有 ready pointer 的文档读取 version chunk/vector，其余仍读 legacy；关闭即回退。旧批量 parse/embed/reparse-all、replace 和保存编辑仍为兼容同步入口，未纳入 pilot。|
| Teaching Administration | 教材、课程、班级、项目与教学配置 CRUD；明确确认课时与不可变教材范围的正式 binding；课程方案/课时内容生成只交给私有 `CourseGenerationAiService.completeJson` | 教材、课程、章节、知识点、班级、项目；`CourseContentScopeBinding/Idempotency` 与知识点重绑审计 | 各管理 Controller；`CourseContentBindingService`；受控 `Grade8MathCourseBootstrapService`；内部 `completeJson` | Prisma、DocumentVersioning ready 读事实、RAG、AI Gateway Chat Port、AI 模型兼容 Adapter | binding 只接受 ready 同源 stable refs，新 ready 不自动替代；创建/替代/退役和知识点重绑经固定锁序、幂等与审计。八年级数学的正式版本化建课只取同一知识库的 current-ready 且已有目录版本，并由当前管理员作为 audit actor；历史八年级数学教材则可由受控发布脚本只读既有 RAG 分块与旧目录，创建全员可见的 `defaultKnowledgeBaseId` 课程树。该兼容路径仅在课程侧补齐缺失的课时导航文案，并为无既有知识点的课时建立一个同名学习主题，以定位学习轮次与可保存答题卡；不写入或回填教材/RAG，也不伪造 version binding。#109 仅通过 ContentCatalog 内部受限读侧消费 active binding，不写 binding、不自动采用新 ready version，也不把 Prisma model 暴露给教师 HTTP |
| Knowledge Ingestion | 文档上传、解析、分块、章节树、向量化和重处理编排；`KnowledgeDocumentProcessingService` 拥有 durable receipt、租约与重试，`DocumentImportService.run` 仍是 legacy 产物写入执行器。`RagRebuildOperator` 只消费已有的单文档一次性 grant | 知识库、文档、内容块、章节树、Embedding、`KnowledgeDocumentProcessingJob`、版本质量复核与一次性重建 grant | `/knowledge-admin/*`；`/rag-rebuild-operator/documents/:id/(ocr|reembed)`；受控 `/versioned-pilot/*` 只受理环境精确声明的两份既有文档；内部 `run(documentId, standard | automatic | ocr)`、`rebuildExistingVersion` | Prisma、Parser、Blockify、Outline、RAG、OCR、DocumentVersioning、AI Gateway Chat Port | 管理 HTTP 不等待 OCR/向量化：worker 以 PostgreSQL 任务租约执行 `queued → recognizing → validating → quality_review → embedding → retrieval_validation → published`。`versioned` pilot 在私有 staging/version generation 中完成 OCR/解析、Gateway 质量复核、目标模型/维度向量和锚点检索验收；review、vector pointer 任一未 ready 时 promotion 失败且旧 ready pointer 不动。`DOCUMENT_VERSION_RETRIEVAL_READ=enabled` 时，RAG 只对有 ready pointer 的文档读取 version chunk/vector，其余仍读 legacy；关闭即回退。|
| DocumentVersioning | 不可变 `KnowledgeDocument` generation 的版本私有状态、策略快照、attempt/CAS、管理读侧和受控 generation-1 回填；隐藏 source、artifact 与 retrieval generation 的持久化细节 | version/source/content/block/chunk/outline/section、embedding generation/vector、retrieval pointer 与 backfill/cleanup audit；root ready pointer | 私有 `begin/inspectBuild/resumeBuilding/writeArtifacts/promote/markFailed` 与 retrieval 对等用例；三个 `/knowledge-admin/documents/:documentId/versions*` 管理只读 API；默认关闭的审计回填脚本 | PostgreSQL/Prisma、版本私有 source storage/embedding capability；不依赖课程、班级、教师 HTTP 或 ContentSupply | #128 已提供默认关闭的 B2 创建入口；受控 pilot 只在通过 Gateway 复核、向量完整性和检索验收后原子激活 generation。旧教材回填只复制审核 source、复核完整 artifact digest，并通过同一 lifecycle 激活 generation，禁止手改 pointer。课程 bootstrap 另经 Courses Admin binding，且不从节标题臆造知识点 |
| RAG & Model Calling | Embedding、检索、引用组装和 LLM 请求 | Embedding 与检索派生数据；`TokenUsage` 尚未由当前 RAG 调用链记账 | Nest provider methods、内部 `ChatCompletionPort` / `EmbeddingPort` | Prisma、Outline、AdapterRegistry、AI Gateway | V2 非流式与 V1 SSE 可走 Gateway；Embedding 已有独立 Gateway Port 与 alias/维度契约，但仅显式 `EMBEDDING_PROVIDER=gateway` 时切入，管理端及默认兼容路径仍可在业务服务内持有凭据并直连提供商 |
| OCR | 调用独立 OCR 进程并把结果写回文档处理链 | OCR 结果及后续章节/向量派生状态 | `OcrService` | Prisma、Outline、RAG、Blockify、OCR HTTP | 远程进程是实际 Seam，但 Interface 仍与持久化编排耦合 |
| Persistence | 提供 PostgreSQL 连接和 Prisma Client | 全部业务权威数据 | 全局 `PRISMA` token | PostgreSQL | 几乎所有 Module 可直接写库，领域状态缺少单一拥有者 |
| AI Gateway | 境外鉴权并转发模型请求 | 仅运行配置；不得持久化业务数据 | `/v1/chat/completions`、`/v1/embeddings`：model alias、fallback、超时、稳定错误；Embedding 固定维度并标准化结果 | 模型提供商 | Chat 与 Embedding 契约和业务侧 Port 已验证；V1 SSE/V2 非流式和 Embedding 均未发布生产配置，业务侧保留显式兼容路径 |

DocumentVersionWriteCutover 是默认关闭的创建入口编排 owner。启用后，普通上传、preview confirm 与 ZIP member 必须先由私有 source storage 原子接受为 opaque staging ref，再以 knowledgeBaseId/sourceSha256 的 source reservation 复用唯一 logical root，并以独立 command receipt 记录每个 online identity；ZIP 同名 member 由 archive position 区分。receipt-bound attempt 的 claim/reclaim、artifact write、promote 和 failed 在 DocumentVersioning 的同一事务内同时 CAS receipt lease/state 与 version attempt state，receipt-bound generation 禁止裸 resume。新 root 的 ready projection 仍只由 promote 更新，legacy artifact 不双写。enabled 的 versioned root 文件读取只经受控 source-storage read capability；删除在任何 source 删除前失败关闭，完整 versioned delete 仍属后票。

## 3. 当前代码依赖图

```mermaid
flowchart LR
    FE["Vue Frontend"] --> HTTP["Nest Controllers"]
    HTTP --> CORE["LearningUnit public/v1\nAsk + micro + teachback + correction + variant + retest"]
    HTTP --> INTERVENTION["Intervention public/v1\ncomplete_task + teacher assign/progress/feedback"]
    HTTP --> BOOK["WrongQuestionBook public/v1\nlist own corrections"]
    HTTP --> JOURNEY["LearnerCourseJourney public/v1\nread courses/course/lesson"]
    HTTP --> PROGRESS["LearnerCourseProgress public/v1\ncomplete lesson"]
    HTTP --> PLAN["LearningPlan public/v1\ntoday plan + family agreements"]
    HTTP --> PROJECTION
    HTTP --> S1["Student V1\n其他路由"]
    HTTP --> S2["Student V2\n其他路由"]
    RUNTIME["LearningRuntime\n外层组合根"] --> CORE
    RUNTIME --> CORENEST["LearningCoreNestModule\n核心生产装配"]
    CORENEST --> INTERVENTION
    CORENEST --> BOOK
    CORENEST --> JOURNEY
    CORENEST --> PROGRESS
    CORENEST --> PLAN
    RUNTIME --> LEGACY["Legacy Tutor Adapter"]
    RUNTIME --> S1
    RUNTIME --> S2
    S2 --> EVIDENCE["LearningEvidence v1\nrecord/query"]
    S2 --> SUPPLY["ContentSupply v1\nresolve"]
    HTTP --> ADMIN["Teaching Administration"]
    HTTP --> INGEST["Knowledge Ingestion"]
    S1 --> RAG["RAG & Model Calling"]
    S2 --> RAG
    SUPPLY --> RAG
    SUPPLY --> DB
    S1 --> ROUTING["ChatGatewayRouting"]
    S2 --> ROUTING
    RAG --> CHATPORT["ChatCompletionPort"]
    CHATPORT --> GATEWAY["Stateless AI Gateway"]
    S1 --> AIROUTER["AI Router"]
    MODEL["AI Model Config / Adapters"]
    INGEST --> RAG
    INGEST --> OCR["OCR Orchestration"]
    OCR --> OCRPROC["ocr-service"]
    RAG --> MODEL
    S1 --> DB["Global Prisma"]
    S2 --> DB
    EVIDENCE --> DB
    EVIDENCE --> OUTBOX["LearningEventOutbox\npending / published / retry"]
    PUMP["Outbox Pump"] --> OUTBOX
    PUMP --> EVENTS["LearningEvents public/v1\nsubscribe"]
    EVENTS --> INSIGHT["LearnerInsight internal\nidempotent reduce / rebuild"]
    INSIGHT --> DB
    ACCESS["LearningAccess public/v1\nauthorize + relation lifecycle"] --> DB
    PROJECTION["LearningProjection public/v1\nauthorize + crop + freshness"] --> ACCESS
    PROJECTION --> INSIGHT
    PROJECTION --> DB
    CORE -->|"micro / correction / variant / retest transactions"| EVIDENCE
    CORE -->|"WrongQuestion + Review"| DB
    INTERVENTION -->|"task state + task_completed\none transaction"| EVIDENCE
    INTERVENTION --> DB
    PROGRESS -->|"StudyRecord + lesson_completed\none transaction"| EVIDENCE
    PROGRESS --> DB
    PLAN -->|"materialize_plan_item\nnarrow delegation"| INTERVENTION
    PLAN --> ACCESS
    PLAN --> DB
    EVENTS -->|"task_completed triggers replan"| PLAN
    BOOK --> DB
    JOURNEY --> DB
    ADMIN --> DB
    INGEST --> DB
    RAG --> DB
    OCR --> DB
    MODEL --> PROVIDER["Model Provider / legacy configured URL"]
    GATEWAY --> PROVIDER
    S1 -.->|direct fetch| PROVIDER
    ADMIN -.->|direct fetch| PROVIDER
    RAG -.->|LLM / Embedding direct path| PROVIDER
```

箭头表示左侧代码依赖右侧。虚线标出当前绕过统一 Adapter/网关的直连路径；`Global Prisma` 直连同样是事实，不是目标依赖方向。

## 4. 运行时核心流转

### 学生教材问答

```mermaid
flowchart LR
    STUDENT["学生"] --> FE["学生页面"]
    FE --> API["Student V1/V2 Controller"]
    API -->|"V1/V2 非流式 + V1 SSE"| UNIT["LearningUnit public/v1"]
    UNIT --> ADAPTER["Legacy Tutor Adapter"]
    ADAPTER --> CHAT["Student V1/V2 当前实现"]
    CHAT --> SUPPLY{"V2 Ask 有教材?"}
    SUPPLY -->|"是：三种检索模式"| CONTENT["ContentSupply resolve\n授权 + 就绪 + 范围 + 来源"]
    CONTENT --> RETRIEVE["RAG 检索与引用"]
    SUPPLY -->|"否：问候或未选教材"| CHAT
    RETRIEVE --> DB["PostgreSQL 教材/会话数据"]
    CHAT --> ROUTE{"V2 非流式或 V1 SSE\n对应 Gateway 试点开启?"}
    ROUTE -->|"是：业务 alias"| GATEWAYLLM["LlmService Gateway complete/stream"]
    GATEWAYLLM --> PORT["ChatCompletionPort"]
    PORT --> GATEWAY["无状态 AI Gateway"]
    GATEWAY --> PROVIDER["模型提供商"]
    ROUTE -->|"否：兼容窗"| LEGACYLLM["LlmService 直连 complete/stream"]
    LEGACYLLM --> MODEL["当前模型 Adapter / 直连"]
    PROVIDER --> CHAT
    MODEL --> CHAT
    CHAT --> DB
    CHAT -->|"V1/V2：与消息同事务"| EVIDENCE["LearningEvidence\ntutor_answered"]
    EVIDENCE --> DB
    EVIDENCE -->|"同事务"| OUTBOX["learning-evidence.recorded.v1\nOutbox"]
    OUTBOX -->|"提交后至少一次"| EVENTS["LearningEvents subscribers"]
    CHAT --> FE
```

### 教材导入与重建

```mermaid
flowchart LR
    ADMIN["管理员上传/重处理"] --> KA["Knowledge Admin"]
    KA --> PARSE["Document Parser"]
    KA --> OCR["OCR Orchestration"]
    OCR --> WORKER["ocr-service"]
    KA --> BLOCK["Blockify"]
    KA --> OUTLINE["Outline"]
    KA --> EMBED["Embedding"]
    PARSE --> DB["PostgreSQL / uploads"]
    WORKER --> KA
    BLOCK --> DB
    OUTLINE --> DB
    EMBED --> DB
```

`DocumentVersioning` 已在同一知识域建立版本私有表、管理读侧和默认关闭的 B2 创建入口。它以 `building → ready | failed`、attempt token 和 `stateVersion` CAS 管理 generation；`ready` document/retrieval artifact 由数据库约束与触发器保护为不可变，旧 ready 是否 current 只由 root/retrieval pointer 派生。`textbook | generic` 与 `lexical | vector`（后者连同 model alias/dimension）是 generation 的策略快照，不从运行环境或文件名反推。在线入口通过纯候选编译后调用 begin/writeArtifacts/promote；旧教材 generation 1 则按 ADR-0016 从经过审核的 repeatable-read artifact 快照转换，并仍调用同一 lifecycle。

版本私有 source/content/block/chunk/outline/section 与 retrieval generation/vector 均只归属 `documentVersionId`（或版本私有 parent）。B1 审计脚本继续只接受人工 policy manifest，默认 `--dry-run` 并拒绝 apply；独立 apply 入口还必须同时验证原报告、当前 input fingerprint、批准计数、备份引用和显式 cutover 环境门禁。legacy source 只复制不移动，artifact digest 漂移在分配 generation 前拒绝。课程内容 binding 只能使用 ready outline/section stable refs，不能复用旧数字 ID。

### 课程学习旅程读侧

```mermaid
flowchart LR
    STUDENT["学生"] --> HTTP["GET learning-courses / learning-lessons\ncanonical HTTP Adapter"]
    HTTP --> JOURNEY["LearnerCourseJourney.read\none Interface"]
    JOURNEY --> ACCESS["直接项目 + 班级项目\n本人授权"]
    ACCESS --> CATALOG["Course + Chapter\n目录/内容/跨章导航"]
    ACCESS --> RECORDS["StudyRecord\n完成和进度"]
    CATALOG --> STABLE["稳定 refs + boolean + ISO"]
    RECORDS --> STABLE
    STABLE --> HTTP
    HTTP --> CANONICAL["稳定 refs + 白名单安全 DTO"]
```

`read` 以 `view: courses | course | lesson | continuation` 表达读取；课程浏览的可选 `limit/cursor/status/subjectRef/keyword` 仍是同一个 Journey 用例，不形成第二个课程 Repository。公共边界只接受 `student:<id>` 和稳定课程/课时引用。Prisma Reader 内部统一直接项目与活跃班级项目授权，组装目录、进度、课时内容和前后导航。课程浏览的 cursor 只由 Journey 签发，绑定学生、标准化筛选、首屏 `asOf`、版本与续位；续页重新读取当前授权和版本，变化失败关闭为 stale，撤权课程静默排除。缺失与越权详情都映射为 `not_found`，不暴露课程存在性。自主学习 canonical Adapter 只接受 `activeRole=student`、稳定引用并白名单输出；数字 ID 的旧 `/student/courses*`、`/student/lessons/:id` 继续兼容，家长和教师不直接获取原始课时内容。

### 课时完成写侧

```mermaid
flowchart LR
    STUDENT["学生"] --> HTTP["POST /student/learning-lessons/:lessonRef/complete\ncanonical HTTP Adapter"]
    HTTP --> PROGRESS["LearnerCourseProgress.complete\none Interface"]
    PROGRESS --> AUTH["课时反查课程\n直接 + 活跃班级项目授权"]
    AUTH --> LOCK["student + lesson\ntransaction advisory lock"]
    LOCK --> RECORD["create/update StudyRecord"]
    LOCK --> EVIDENCE["append lesson_completed\n+ Outbox"]
    RECORD --> RESULT["进度 + 下一课时 + evidenceRefs"]
    EVIDENCE --> RESULT
    RESULT --> HTTP
    HTTP --> CANONICAL["安全进度 DTO\n不含 evidenceRefs"]
```

公共命令只接收受信任学生 actor、追踪上下文、`lessonRef` 和正整数分钟；核心从课时反查课程，不信任旧 HTTP 的 `courseId`。canonical Adapter 的 body 严格为 `{ schemaVersion: 1 }`，以服务端 15 分钟过渡 policy 补齐核心需要的时长；它不自行推导课程、进度或证据。相同幂等键与相同业务输入重放原结果，追踪 ID 和重试时间可变；同键不同业务输入冲突。不同幂等键的同课时并发通过事务级锁串行，课时记录、学习证据与 Outbox 同进同退。

### 错题本读取与订正

学生 `WrongBook.vue` 只承担收藏、筛选、原作答/知识点记录与辅导入口，不内嵌讲解或作答表单。本人列表由既有 WrongQuestionBook 读侧提供；`coachingStarted` 仅投影是否已有辅导对话，不代表掌握。UI 状态为待学习、学习中、待复习，后者仍以 canonical resolved 为准。

单题辅导页 `WrongQuestionCoach.vue` 位于 `/student/ai-teacher/wrong-question/:id`，复用 AI 教练导航和现有数学富文本渲染。桌面原题与引导并列，手机原题默认折叠；引导阶段每次一问，学生复述后才进入逐题变式练习，练习及反思阶段折叠历史对话。上传核对后可立即进入辅导，或先保存再从错题本开始。

既有 `StudentUploadedWrongQuestionService` 拥有本人上传草稿、确认、辅导和五题训练闭环；新增 `WrongQuestion.coachingState` 私有 JSONB 保存阶段、版本、用户/助手消息及反思，状态只在业务 PostgreSQL。写入以旧 JSON 状态 CAS 防并发覆盖，消息 requestId 支持同内容重放；该兼容服务没有新建网关/会话 Module。`StudentWrongQuestionAiAnalysisService.guideWrongQuestion` 复用“错题上传教练”指令设置和现有 GPT/Kimi 已配置模型、alias/兼容 Adapter，返回 `{reply,nextStep}`，不建立独立网关契约。当前对话为文字交互，不含语音实时通话。

上传题图仅接受 JPEG/PNG/WebP（≤10MB），临时文件送至既有多模态调用后删除，不调用 OCR。AI 返回私有、可编辑、30 分钟有效的识别卡，确认后创建公共原题和五道变式题；学生作答、错因、辅导对话、反思与结果不公开。知识点仅在学科目录唯一匹配时正式关联，歧义保留标签而不假造关联。新上传必须先经过引导、自己讲解，才能提交当前恰好五道训练；全对才 resolved，UI 仅称“本轮通过/待复习”，不生成稳定掌握事实或自动复习任务。答错回到引导并准备下一组五题；模型生成失败保留补讲进度，下次可重试。旧 upload-training 路由保留，但有 coachingState 的题同样检查 practice 阶段。

迁移 `20260905160000_wrong_question_coaching_state` 只新增 nullable JSONB，无回填/删除；旧记录为空时从首次引导开始，先执行迁移再切换应用。代码回滚保留该列和已有辅导记录；旧客户端不具备新辅导入口，新上传应保留新版前端/后端配套，不能仅回滚前端后继续创建新辅导题。

```mermaid
flowchart LR
    STUDENT --> HTTP["GET/POST /student/learning-wrong-questions/:wrongQuestionRef"]
    HTTP --> BOOK["WrongQuestionBook\nsafe lifecycle projection + command"]
    BOOK --> OWNER["PrismaWrongQuestionLifecycleProcessor"]
    OWNER --> CAS["WrongQuestion stateVersion CAS"]
    CAS --> RECEIPT["immutable lifecycle receipt"]
    LEGACY["旧 /student/wrong-questions"] --> PRIVATE["student private compatibility reader"]
    PRIVATE --> LEGACYDB["WrongQuestion + Question + Subject"]
```

`WrongQuestion` 只拥有 `pending|resolved`、CAS 版本、单调错误次数和 source fence；变式、复测及其阶段仍由 LearningUnit/Round/Intervention 拥有。`PrismaCorrectionAttemptProcessor` 先在既有短事务内提交 grader 判定、Review 和 Evidence；事务释放后以派生 business key、Review identity 和原 source/state fence 调 private lifecycle writer。writer 只写 canonical 状态、receipt 与 learner revision，不再创建第二 Review；同 key 重放先命中 receipt，来源/状态冲突失败关闭。它绝不接收答案或自行判题。根 `public/v1` 只暴露学生本人订正所需的安全读取投影，且没有 writer token。`LearningRound` 只以 stable `wrongQuestionRef` 和 source fence 消费该投影：pending 无正式知识点时只拥有一个 `correction` 阶段的订正专用 round；resolved 无正式知识点不创建 round/receipt/Evidence，而以 `return_to_wrong_book` 恢复；resolved 有知识点时每次启动新建 round 和 Content owner 的新三题快照，绝不复用 completed round 的证据或 assessment。Round 只接受携带同一 Evidence `effectRef`、前后 source revision 的预期订正变更，任一外部 source 变化（包括同状态）均以 `invalid_state` 关闭。后续仍委托既有 Correction、Variant、LearningEvidence 和 Insight owner 写入。canonical `/corrections` HTTP 仅以 source fence 委托 LearningUnit 的 round correction；答案、解析、数字 ID 与内部 receipt hash 不跨出该边界。当前/by-id round 读取按持久 source 返回唯一恢复动作：课时为 `return_to_lesson`，错题为 `return_to_wrong_book`。旧列表和数字订正路由仍在兼容窗，但其含答案的多表读取降为 Student 私有 compatibility reader。

### 初步掌握到稳定掌握

```mermaid
flowchart LR
    MICRO["LearningUnit\n3 题微测 3/3"] --> ME["practice_submitted\n3 题 + 知识点"]
    ME --> TEACH["LearningUnit\n费曼阐述"]
    TEACH --> IE["teachback_submitted\ninitial_mastery"]
    IE --> SCHEDULE["retest_scheduled\n绑定 task + cycle + 第 3—7 天"]
    SCHEDULE --> RETEST["LearningUnit\nsubmit_spaced_retest 3 题"]
    RETEST --> RT["StudyRecord + WrongQuestion?\n+ retest_submitted"]
    RETEST --> INT["Intervention.complete_task"]
    INT --> TC["StudyTasksDaily + task_completed"]
    RT --> INSIGHT{"LearnerInsight"}
    INSIGHT -->|"3/3 且完整覆盖同轮知识点"| STABLE["stable_mastery"]
    INSIGHT -->|"未满分"| REINFORCE["needs_reinforcement"]
```

HTTP 只传学生、课时、每日任务和 3 道回答。LearningUnit 从已提交的微测事实恢复可信 `correlationId`，不信任新 HTTP 请求自带的轮次标识；复测再通过 `retest_scheduled → teachback_submitted → practice_submitted` 因果链核对同学生、同课时、同轮次、3 道不重复题和完整知识点集。每个初步掌握事实都是独立的任务 source identity，同日同课时的多个周期不共用任务；`spaced_retest` 子类任务在缺失调度或复测因果事实时失败关闭，通用完成路由不能绕过真实复测。复测作答与事实是一个原子提交，并在同一任务的事务 advisory lock 内阻止不同幂等键并发重复提交；任务完成仍由 Intervention 单一写入。费曼阐述或 Intervention 后续依赖暂时失败时，同一幂等键会重放原评估、原发生时间、原周期和完整公开结果，再继续调度或委托 Intervention 收口，不重评、不重复累计，也不产生第二个任务状态写者。

### 每日任务完成

```mermaid
flowchart LR
    STUDENT["学生"] --> HTTP["PATCH /student/daily-tasks/:id/complete"]
    HTTP --> INT["Intervention.dispatch\ncomplete_task"]
    INT --> TX["one Prisma transaction"]
    TX --> TASK["StudyTasksDaily\ncompleted + completedAt"]
    TX --> EVIDENCE["LearningEvidence\ntask_completed"]
    TX --> OUTBOX["learning-evidence.recorded.v1\nOutbox"]
    OUTBOX --> EVENTS["提交后进程内分发"]
    INT --> HTTP
```

任务归属、可完成状态、并发锁定、幂等重放和证据原子性都在 Intervention 内；Controller 只把认证用户、追踪头和任务引用转换为命令，再映射旧响应。教师发布、回收与反馈复用同一任务事实；家长支持仍是独立兼容范围。

### 今日学习计划决策与家庭约定

```mermaid
flowchart LR
    STUDENT["学生"] --> HTTP["GET /student/today-learning"]
    HTTP --> PLAN["LearningPlan.read\nlearner_today_plan"]
    PLAN --> STORE["Prisma Store\npg_advisory_xact_lock 串行 replan"]
    STORE --> CAND["候选源归一化\n教师任务 / 复测 / 薄弱巩固 / 课程下一课"]
    CAND --> PRIO["固定六层优先级\n+ 学生本地日期 Asia/Shanghai"]
    PRIO --> VERSION["LearningPlanVersion + Items\nmain × 1 / optional × n"]
    VERSION --> HTTP
    PARENT["家长"] --> PROPOSE["POST /parent/children/:id/family-agreements"]
    PROPOSE --> PLAN
    PLAN --> AGREE["FamilyAgreement 生命周期\nproposed→confirmed/rejected/invalidated"]
    AGREE -->|"confirm / reschedule"| MATERIALIZE["Intervention.dispatch\nmaterialize_plan_item 窄命令"]
    EVENTS["task_completed 事件"] -->|"提交后订阅触发"| STORE
```

「今天先做什么」只在 LearningPlan 内决定；计划项不是任务，普通 `commit_plan_item` 与家庭约定确认通过 `materialize_plan_item` 窄命令委托 Intervention 在同事务物化正式任务并写证据/Outbox。强化 target 则以计划项 business key 调用 LearningUnit 的既有五题周期，后者是唯一经 Intervention 创建/重放初始任务的 writer；存量三题 target 归一为 retired。学生 Dashboard 只消费 `learner_today_plan` 投影，Dashboard 聚合投影不再携带 `todayPlan`。每项 action 持久化窄领域 target，绝不持久化 Vue route/HTTP；页面只把 teacher task、retest、lesson、reinforcement target 映射到已有流程，缺目标失败关闭。

## 5. 已存在的真实 Seam 与 Adapter

| Interface / Seam | 定义位置 | 调用方 | Adapter | 约束唯一来源 |
|---|---|---|---|---|
| 学习核心统一公共入口 | `backend/src/learning-core/public/v1/` | Student V1/V2、家长与教师 Controller；未来业务 Module | `LearningCoreNestModule` 组装 Intervention 及其他核心自有能力；`LearningRuntimeNestModule` 只在外层组合仍依赖 Student/RAG 的 LearningUnit Legacy Adapter；测试使用 In-memory Adapter | 新增业务 Module 不得 import `implementation/`、`adapters/`、`compatibility/`；仅组合根和登记在迁移清单中的 Legacy Adapter 可临时例外 |
| 学习事实 Seam | 公共入口导出 `LearningEvidenceReader`；写入 Interface 保留在 `learning-core/evidence/public/v1` 内部 | 受信任的 LearningUnit/任务 Module 写；未来投影 Module 读 | 生产 `PrismaLearningEvidenceAdapter`；测试 `InMemoryLearningEvidence` | 角色 Controller 不得直接写入；批量写入必须原子化 |
| 学习事件 Seam | 公共入口导出 `LearningEvents` 和 `LEARNING_EVENTS` | 当前 LearnerInsight；未来 LearningProjection 和干预 Module | 生产 `InProcessLearningEvents` + Prisma Outbox；测试使用 In-memory Outbox | 事实与事件同事务；提交后至少一次；无订阅者不确认；订阅者按 `eventId` 幂等；事件不含私密证据详情 |
| 学习者洞察内部 Seam | `backend/src/learning-core/insight/public/v1/` 只导出 Reader；根公共入口不导出 | 后续 LearningProjection，不允许角色 Controller 直接依赖 | 生产 Prisma 快照/凭证 + 事件订阅；测试 In-memory Store | LearningEvidence 是真相；Insight 可重建；角色读取必须经 LearningAccess 和 LearningProjection |
| 学习授权 Seam | 根公共入口导出 `LearningAccess` 和 `LEARNING_ACCESS` | 后续 LearningProjection 与其他受信任核心 Module | 生产 Prisma 关系状态/事件 + active 兼容投影 + AuditLog Adapter；测试 In-memory Adapter | 只接受受信任 ActorContext；关系变更幂等、可审计并核对实际角色/账号；待确认不授权、解绑立即失效；教师决策携带可证范围与排除私密内容字段策略；依赖/审计失败则失败关闭 |
| 三端投影 Seam | 根公共入口导出 `LearningProjection` 和 `LEARNING_PROJECTION` | 当前学生/家长/教师 HTTP Adapter；未来业务 Module | 生产组合 LearningAccess + 内部 LearnerInsight + 私有 Prisma 读取 Source；测试用 In-memory Source/新鲜度 Adapter；外层 `common/learning-core-http.ts` 统一转换 HTTP 错误与追踪上下文 | 必须先授权；`learner_insight` 才可表达掌握阶段，`learner_dashboard` 与 `learner_study_analysis` 只表达活跃度/进度/待订正数，`learner_practice` 只表达历史练习表现与推荐理由，`learner_sync_practice` 内聚有效项目授权、目录与练习进度；教师 `teacher_class_course_progress` 与 `teacher_preparation_workspace` 只在当前班主任班级授权后，以 active roster、active 项目课程和 `lesson_complete` 去重槽位返回聚合；后者的课时题量只能委托 Content owner `QuestionSupply.countAvailableForLessons` 判定，不能返回 learner/题目答案/Evidence 或由角色 Adapter 重算；#95 `teacher_paper_batch_result` 按 sealed kind 选择受限 source：整卷先用不含成员 scope 重验 class/course/binding 的完整分页唯一性，再读当前 roster、受 owner-scoped snapshot 约束的 child，并在输出前重验 decision 与 snapshot token；已确认 receipt 还须对应正确 learner/source 的 committed Evidence。白名单仅输出 batch/version/fixed count 与七桶 availability（`unavailable` 与 `failed` 分离，`access_revoked` 映射 `redactedItemCount`），不返回 learner/attempt/Evidence/OCR/答案/coverage，且不代表完整批改分析；角色 Adapter 只依赖根 `public/v1`，不 import 核心内部路径 |
| 内容供给 Seam | 公共入口导出 `ContentSupply`/`CONTENT_SUPPLY` 与 `ContentCatalog`/`CONTENT_CATALOG` | LearningUnit 与未来测评/推荐 Module；当前调用方是 V2 Ask、学生教材目录、来源 availability/preview/file Adapter | 生产 `PrismaContentSupplyAdapter` 与 `PrismaContentCatalog`；测试 In-memory/窄 Store | 调用方不得读取解析、向量、文件路径或 ORM 字段；学生对已启用、已就绪教材的 `content.read` 不要求课程/班级/项目/单独 permission；目录仍只返回 stable ref、文件展示名、类型和 revision ref，未就绪教材不进入候选。canonical outline 的每份 document 同样携带已验证的 `revisionRef`。`/student/learning-materials`、`/student/learning-sources/availability`、`/preview` 与 `/file` 均为 no-store 只读；preview 只以 document/chunk/revision stable refs 返回最多 20,000 Unicode code points 的解析块，读取前后都复核当前 ContentAccess 与 revision。`/file` 只把 canonical refs 和单 Range 交给 ContentCatalog，后者以私有 descriptor 在首字节前复核授权与 revision；路径、storage key、ticket 和公开 URL 不出 Module。撤权、退役、chunk 不属于 document 或版本漂移均失败关闭。家长/教师原始内容访问仍须显式授权，三端学习摘要走 LearningProjection |
| 错题生命周期 Seam | 公共入口导出 `WrongQuestionBook` 和 `WRONG_QUESTION_BOOK` | canonical 学生错题 lifecycle HTTP Adapter；未来受信任学习 Module | 生产 `PrismaWrongQuestionLifecycleProcessor` + `WrongQuestionLifecycleReceipt`；测试窄 Store，统一经 `WrongQuestionBookHandler` | 只允许合法 `student:<id>` 与 `wrong-question:<id>`；公共投影仅含安全状态/动作/版本/计数/展示文案，答案、选项、解析、数字 ID 和 hash 均不出根 Interface；owner 以 `stateVersion` CAS + immutable receipt 保证重放，旧答案列表仅由 Student 私有 compatibility reader 提供且不是 writer |
| 课程学习旅程 Seam | 公共入口导出 `LearnerCourseJourney` 和 `LEARNER_COURSE_JOURNEY` | 当前学生课程/课时 HTTP Adapter；未来受信任学习 Module | 生产 `PrismaLearnerCourseJourneyReader`；测试 `InMemoryLearnerCourseJourneyReader`，统一经 `LearnerCourseJourneyHandler` | 只允许合法学生本人；直接/班级项目授权与“已发布且绑定默认教材”的全员可读范围均在 Adapter 内裁决，项目专属课程不能因全员教材规则外露；Prisma 多表关系、数字 ID 和旧 `0 | 1` 字段均不进入公共 Interface；越权详情失败关闭 |
| 课时完成 Seam | 公共入口导出 `LearnerCourseProgress` 和 `LEARNER_COURSE_PROGRESS` | 当前学生完成课时 HTTP Adapter；未来任务/推荐等受信任 Module | 生产 `PrismaLearnerCourseProgressProcessor` + 显式窄 Store；测试 `InMemoryLearnerCourseProgress`，统一经 Handler | 只信任 `lessonRef` 并反查课程；直接/班级授权、事务锁、StudyRecord、LearningEvidence/Outbox 均私有；重放不二次写，越权失败关闭 |
| 今日学习计划 Seam | 公共入口导出 `LearningPlan` 和 `LEARNING_PLAN` | 当前学生今日学习/家庭约定、家长行动候选与家长约定状态 HTTP Adapter；未来受信任学习 Module | 生产 `PrismaLearningPlanStore`（`pg_advisory_xact_lock` 串行 replan；私有约定分页为 PostgreSQL REPEATABLE READ snapshot）+ 候选源 Adapter + `LearningEvents` 订阅；强化项经根 `LearningUnit` 启动既有五题周期；测试 `InMemoryLearningPlan`，统一经 `LearningPlanHandler` | 优先级、本地日期与家庭约定规则只在核心实现；家长状态读取先经 `family_agreement.read`，私有快照仅保存白名单展示字段、按 TTL 级联清理；计划项不表达任务完成状态；普通项只经 Intervention `materialize_plan_item`，强化项不创建第二任务 |
| V1 会话生命周期 Seam | `backend/src/student/student-chat-session.service.ts` 私有类 | 当前 Student V1 HTTP Adapter；未来同角色会话入口 | 生产 Prisma；LearningRuntime 仅经 `StudentService.getMessages` 薄转发兼容旧 Tutor Adapter | 归属、学生可选模型、可访问知识库过滤和“已有消息不得原地切换知识库”的并发比较全部内聚；不改变既有 HTTP JSON、V1 软删除或清空语义 |
| AI Chat 网络 Seam | `backend/src/learning-core/ports/chat-completion.port.ts` | V2 非流式、V1 SSE、V1 错题 AI 分析与可选费曼评估 Gateway | 生产 `HttpChatCompletionAdapter`；测试 `InMemoryChatCompletionAdapter` | 调用方只传业务 alias、消息与生成参数；OpenAI 兼容内容允许 `text + image_url`，但图片仅由错题上传的 GPT/Kimi alias 使用；`TEACHBACK_AI_GATEWAY_ENABLED=false` 时费曼评估维持既有 `LlmService` 兼容路径，明确开启后只经 `TeachbackEvaluator → ChatCompletionPort`，失败不回退；ADR-0001 + `docs/AI调用边界迁移清单-2026-08-23.md` |
| 模型提供商适配 Interface | `backend/src/ai-models/adapters/provider-adapter.interface.ts` | RAG、AI 模型管理 | DeepSeek、OpenAI、Anthropic、Ollama 等 Adapter | 代码 Interface |
| OCR 网络 Seam | `backend/src/ocr/ocr.service.ts` 的 OCR 请求行为 | Knowledge Ingestion | `ocr-service/server.js` 的 HTTP 实现 | 代码 + `OCR_SERVICE_URL` |
| 数据库连接 Interface | `backend/src/database/database.module.ts` 的 `PRISMA` token | 多数后端 Module | Prisma/PostgreSQL | Prisma Schema |
| AI 网关部署 Seam | 境外网关 HTTP | 业务服务模型调用 | `prototypes/ai-gateway-prototype/` 当前验证实现 | ADR-0001；正式接入状态见 PROJECT_STATUS |

## 6. 更新与验证

### #23 教师任务 V2（后端已实现，默认关闭）

`Intervention` 仍是 publication、target、取消、共享反馈、私有备注和教师回收投影的唯一 owner；`StudyTasksDaily` 仍是每名学生执行状态唯一来源。`ContentCatalog` 新增 resolve/claim scope receipt 窄用例，只返回稳定 ref、快照和哈希，不把 binding/Prisma 行交给 Intervention。`LearningUnit` 继续拥有题目、评分、teachback、复测窗口和 cycle；两者只能通过 `teacher-task-target.completed.v1` 与 `teacher-task-follow-up.lifecycle.v1` 白名单事件协作，不能互相 import implementation 或读取对方私表。`LearningEvents.replay` 只面向内部 projector/reconciler，不面向角色 HTTP。

根 `Intervention` 通过生产 `TeacherTaskV2Processor` 实现 publication/target、取消、回收、备注、历史与 follow-up 命令/查询，角色 Controller 只依赖公共 Port，不读 Prisma。`TEACHER_INTERVENTION_V2_MODE` 的默认/非法值为 `off`，V2 入口在读取或写入前失败关闭；`shadow` 只允许 `TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST` 内 actor，`enabled` 才允许所有已授权 actor。#11 发布、worklist 与反馈不受该开关影响；#24（周期复盘）和 #20（教师 Vue）仍未交付，生产也未切流。

教师任务发布路由保留 #11 的 V1 `documentId/chapterId/sectionId` 兼容 body 与旧 Intervention V1 链，直至其独立退役；V1 不进入 V2 mode gate。V2 body 严格为 mutually exclusive 的 `bindingRef + knowledgePointRef`，只接受 current `activeRole=teacher`，并在委托 `Intervention.assign` 前经 `ContentCatalog.listTeacherAssignableScopes` 复核当前教师—班级、active binding、ready immutable content version 和知识点归属。V2 的 Prisma resolution receipt 在同一 repeatable-read 事务中按 receipt owner 重验 active 项目—班级—课程—知识库交集，claim/replay 不把先前分页结果当授权凭证。Controller 不读 Prisma；Prisma 仍留在 ContentCatalog/Intervention 私有 Adapter。

#43 将 `Intervention.progress(teacher_task_worklist)` 扩展为单独门禁的 V2 班级批次只读模型：每页先以 `LearningAccess.listAuthorizedClasses(teacher_class_context.read)` 重验班主任班级，私有 Prisma Store 在 read-only repeatable-read snapshot 内同时取得 `transaction_timestamp()`、source fence、摘要、keyset page 和卡片集合，禁止读取 LearningUnit 私表或从 roster/evidence 推断分母。V1 保持原回收字段。V2 cursor 仅由 active/previous 两把 HMAC key 验证，绑定 class、bucket、15 分钟 `issuedAt/expiresAt`、revision 与精确 fence；fence 改变稳定返回 `worklist_view_changed`。`TEACHER_TASK_BATCH_WORKLIST_V2_MODE` 默认/非法 `off`，显式 V2 仅 `enabled` 可读；`shadow` 仅 allowlist 的省略-contract V1 请求内部计算 V2、外部字节语义仍为 V1，并写入不含学生/标题/反馈/note/ref 的比较审计。migration 先增加 nullable `publisherDisplayNameSnapshot` 与索引，再部署兼容读写二进制且 mode 保持 off；历史 publication snapshot 不回填，按 NULL/unavailable 失败关闭。回滚先将 mode 置 off、再回退兼容二进制，保留 additive 列与索引，不执行破坏性 down migration。

- 新增、删除、拆分或合并 Module，或改变状态拥有者、Interface、依赖和核心流转时，同次更新本文。
- 教师任务 V2 的批次卡片另输出只读 `closure`：以 `StudyTasksDaily` 的 pending/completed/skipped 为基线，并仅在同一 target 存在 active `teacher_task` LearningRound 且 phase 为 correction 或 variant_practice 时标为 `correctionPending`；该状态只影响教师回收投影与 cursor source fence，不转移任务状态。固定教师题组可为 5 题，学习轮次微测提交校验接受冻结的 3—5 题。
- `ParentTaskSummary.calendar_future` 是同一深 Module 的只读用例：LearningCalendarPolicy 唯一给出 Shanghai 今天及未来第 6 日，Intervention 既有 calendar reader Port 扩展 future summary/day/overdue 三个读操作并校验 canonical task 来源；Owner 在每个详情页重新授权、重新解析 policy/revision 后才读 reader。该用例不创建第二 reader 或第二 Module，不写任务状态。
- 未来方案不得提前画入当前依赖图；完成一阶段迁移后再把对应边改成事实。
- 审计时抽查 `app.module.ts`、各 `*.module.ts`、构造器注入、Controller 路由、Prisma 写入和环境配置。
- 发现业务代码绕过既定 Interface、多个 Module 同写同一状态或图中 Module 已不存在时，记入 `PROJECT_STATUS.md`；难回退选择同时写 ADR。

## 2026-09-07 #541 错题学习地图与单题练习

学生单题页使用既有 StudentUploadedWrongQuestionService 的 map/action/single-practice 命令：地图是 coachingState.learningMap 的持久内容，生成只执行一次；action 的原始输入、阶段与私有 learningRequests 幂等凭据同次 CAS 保存。按需费曼读取已有学生对话并针对关键理由反馈，不再由旧三项复述协议阻挡新页面导航。旧 messages/advance 和五题提交接口保留供旧客户端兼容，不把新规则扩展到课程学习。

新题组每次仅含一个 Question ID，沿用训练表，每次错误和后续新题独立保存；生成前获取状态版本，事务内先 CAS 再创建题目，重复生成不能创建多个当前轮次。single-practice/answer 以版本、当前题及 attempt 校验，模型判断放在事务外，事务内再次 CAS 并认领 active 题组；重放按持久结果的 requestId/原请求内容验证。本轮正确写 resolved，但 isMastered=0，不宣称长期掌握。旧五题 active 题组在新页面只提交实际首题，未答四题不写结果；旧已交五题保留原记录。

图形是变式 Question.content.diagram 的受限几何结构，读题只投影题干、选项和图形，不提前给答案；图形缺失/失效的依图题拒绝生成交付。单题判分先判断排版等价和客观题标签，其他答案经现有模型通道核对语义，uncertain/协议失败不写学生错误。history 是本人权限内只读投影，展示地图、原对话、历次已提交变式结果与反思，不触发模型、不更改学习状态。

无 Schema/依赖变更。新增 JSON 字段可忽略，但发布前旧二进制仅支持五题题组：应用回退若涉及已生成的新单题记录，必须保留单题读取兼容修复，不能宣称旧二进制可完整恢复新学习流程；不回滚或改造已保存学生记录。

2026-09-07 高效原题引导：地图提示词与原题引导规则集中在 wrong-question-coach-instructions.ts。新 action 的 mode=guide 和旧 guide 引导采用关键思维任务与动态提示粒度；新 explain 保持原可选费曼提示词，旧 explain 保持其原评估协议。本人错题查询仅额外投影关联 StudentProfile.grade.name，作为模型上下文的 grade；缺失返回 null，不猜年级，不读取其他身份字段，也不扩展学生 HTTP 结果。既有学习地图和历史消息不重写，新生成地图及后续追问使用新规则。无模型选择、Schema、阶段推进或单题变式规则变更。

2026-09-08 错题对话呈现：WrongQuestionCoach 将 learningMap 置于对话开头，messages 始终可见，history.practices 按已有练习顺序显示于当前答题卡之前；不推断消息和练习之间未存储的逐条时间。原题折叠置顶，composer 紧凑显示；仅展示层调整，不改变后端阶段、评分、所有权或保存协议。

### 2026-09-09 页内引导学习纠偏（独立工作区，未发布）

第2步专用 GuidedService 在现有事件内持有教学快照（讲解/例子/理解题/应用题，标准答案仅服务端）和教学互动记录。浏览器把首轮讲解、学生作答、教练反馈和当前唯一任务渲染为连续对话，而非资料卡和历史折叠区；服务端保留概念理解证据，应用失误不再重置；仍需按顺序证明理解和应用才能通过。生成调用使用课程年级和默认模型；提示词明确一次只推进一个关键节点，并按求助次数逐级加强提示。首屏只为当前未完成知识点生成首轮内容（1200 tokens），通过后才追加下一个知识点的快照，避免为整课内容阻塞第一轮对话。快照与作答写入通过revision条件更新防并发覆盖；旧快照追加升级，旧事件不删。无Schema变更，不涉及整章跨课时编排。详见 `docs/specs/2026-09-09-guided-learning-three-rounds.md`。

### 2026-09-09：错题教练先切换 GLM Flash
错题分析、上传原图识别、学习地图、引导/复述及变式共用服务私有的模型筛选：已启用的 zhipu/glm-5.3-flash，沿用既有连接或网关资格检查。取消错题识图的 GPT/Kimi 白名单与 Kimi 优先选择；不改变普通 V1/V2 对话模型列表或会话选择。Flash 经兼容适配器显式使用 low reasoning。首段流式期限仅约束首段到达之前。

### 2026-09-09：错题请求期限、取消与耗时观测（#558 / #559，本地候选）
- 当前错题直连识别：非流式/流式总期限45秒，流式首正文等待15秒；学习地图仍保留12秒首正文及90秒总期限。直连 proxyFetch 的计时器延续到响应体完成；调用方取消与消费者退出关闭上游连接。共享代理分支及尚未启用的网关取消协议本期不扩张，网关仍沿用原有超时规则。
- 上传弹窗50秒兜底，从上传到模型处理分阶段显示，关闭/卸载中止当前上传。原图保留；请求序号阻止已取消响应覆盖新结果；不自动重试或改变确认入库契约。
- 业务 PostgreSQL 新增 ai_call_metrics，仅保存错题调用的操作名、模型、路由、状态、首正文/总耗时和时间，不保存用户标识或学习正文。旧版辅导的协议修复计入同次模型选择尝试，其余当前路径一次调用一次记录。写入失败不会替换业务结果。
- 管理员经既有 ai_model:view 权限及管理员角色双重检查访问 GET /ai-models/call-statistics；数据库聚合近1/7/30天、按模型/环节筛选。既有 /teacher/tokens 页面展示观测，历史不补写。总耗时不含浏览器上传/渲染，首次正文只对实际有正文的流式样本统计。

### #563 上传核对编辑与确认

识别卡允许缺少选项/标准答案，仍仅作为本人私有草稿，不等同已可入库题目。核对端支持按原标签编辑、增删选项和原作答；删除不重排剩余标签，原作答涉及被删标签时要求重新确认。更多信息折叠、原图查看及保存反馈不新增学习事实。

既有 `StudentUploadedWrongQuestionService.confirm` 接受可选 `options`，保持旧客户端兼容，但无效/不足选项在服务端阻断确认。先读取本人有效草稿、应用输入并校验；题干、选项或图形说明改变，或原标准答案缺失/不匹配时，经既有 AI service 的答案核验重新得到答案和解析，清除旧提示/错因/变式，模型调用在写事务外。写事务内重新确认草稿内容、状态、归属与有效期并 CAS 抢占，题库选项、错题卡、标准答案及辅导上下文同事务保存。不接收客户端标准答案，无新增 Schema。

API 兼容新增 options 字段；部署需后端先兼容再切前端。回滚需前后端配套回退：旧前端不能补齐新产生的不完整草稿，需重新识别；已确认选项与原图保留，不回滚数据库。公共题库共享规则保持不变，原图及原作答仍通过本人访问控制。保存成功与导航结果在 UI 分开反馈，重试导航不再次发出确认请求。

### 普通选库对话背景
普通会话（无 contentScope/learningMode）每轮通过 RetrievalService 读取已授权知识库的背景节选，再补充本轮检索片段及历史消息。选库不是话题白名单，不命中片段也交给模型交流；指定教材事实仍不得编造。背景按所选知识库均分约24000字预算；每库最多列12份文档、每文档40项目录及8个已解析片段。短资料全部片段能放入时标记为全部已解析正文，否则标记节选。普通/流式消息共用 readConversationContext，指代追问带最近两条用户消息检索，读取/索引失败不当作教材没有内容。正式指定范围/学习任务保留原路径。无数据库结构变化。

#### 轻量普通对话上下文（2026-09-09，本地未发布）

`ConversationContext.prepare` 统一普通/流式的已授权选库指令与最近历史读取，普通聊天额外调用上述 `readConversationContext`；`buildConversationPrompt` 将教师指令、背景与相关资料组装，避免原早返回分支漏传教师指令。模块不拥有持久化、模型路由或任务状态，无新增依赖。最近 12 条消息按时间恢复，单条约1500字符、总约6000字符；只清理旧助手尾注，保留用户内容和不确定说明。教学流程固定要求只在明确任务中适用。

普通流式失败在服务端与页面均不自动重试；半段或空回复不作为成功落库。页面“停止回复”/连接关闭把运行时 AbortSignal 经 LearningUnit 普通 stream 传到模型 HTTP 调用，消费者退出清理 reader；信号不进入持久命令和幂等内容，正式 coaching 事件续播保持原路径。已开始提交的事务不由断开回滚。直连首正文期限到首段即清除，整段时限独立使用模型配置或60秒，正文间隔30秒。验收范围见 `docs/acceptance/2026-09-09-lightweight-conversation.md`；本机小模型教学质量未通过，GLM 与线上完整路径未验收。

### 2026-09-09 #557 完整讲解与追问流式修复（本地未发布）

完整地图不再由识别卡短提示拼装。进入辅导时仍由 map/map-stream 命令生成并通过既有 CAS 保存；读取仅对精确匹配旧短提示模板的缓存隐藏 map 字段，让页面调用生成命令更新，保留阶段、学生对话与作答。真正的完整讲解继续复用；历史读取不调用模型。

新增 `POST /student/wrong-questions/:id/coaching/action/stream` 仅接收 chat，复用 learningAction 的所有权、版本和 requestId 检查；delta 是临时显示，done 仅在完整回复保存后发送。旧 action JSON 接口和阶段切换保持兼容。讨论模型输出 Markdown；兼容流的地图和追问必须收到结束标志，追问公式必须闭合，失败不保存；首段/总耗时继续进入既有统计。前端仅临时隐藏未闭合公式，不修改原始作答或判分；断流保留输入，成功后用权威快照替换预览。未新增数据库字段或改变状态所有权。


### 2026-09-10 普通教练可靠性候选（本地，尚未发布）

- AiModule 引用 RagModule 导出的 LlmService。普通附件处理通过 AiRouter → LlmService.recognizeChatImages 将原图一次交给已启用的 zhipu/glm-5.3-flash，再将识别文本交给会话选定的老师。沿用 AdapterRegistry、proxyFetch、V1 网关路由；配置网关但没有 GLM alias 时失败，不绕过网关。普通识图提示词只转写与描述，不走错题卡生成链路。
- 识图仅接受既有 `/uploads/chat/<数字>-<数字>.(png|jpg|jpeg|webp)` 文件，拒绝软链接、无效文件头、空文件及超过 10MB 的单图。沿用旧上传资产机制，不宣称新增资产 owner 绑定。图片只是对话输入，不写错题或学习事实。
- 模型总超时优先使用所选模型配置；首字默认 30 秒且不超过总超时，显式 DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS 仍生效。识图使用独立 60 秒直连总期限，停止信号贯穿识图与回答，失败不继续伪装无图回答。
- 既有 ai_call_metrics 新增 coach_context、coach_recognition、coach_chat 用途。数据仅含模型/路由/用途/耗时/结果，正文和学生身份不入观测；取消独立于失败。管理员原统计页面提供对应中文标签，历史缺失数据不补造。
- 普通教练 URL 的 chatSubject/chatSession 仅为刷新定位提示。会话内容、所选教材和模型仍通过当前用户授权接口恢复，正式任务/知识点/错题入口忽略这些提示。没有 Schema 迁移。
2026-09-10 #564 对话自适应练习（本地实现，未部署）：错题页复用 `StudentUploadedWrongQuestionService` 会话所有权与 `StudentWrongQuestionAiAnalysisService` 模型适配。私有 `wrong-question-dialogue-practice.ts` 定义出题/评估协议、学生引文校验和安全投影；既有 `coachingState` 增加可选 dialoguePractice 与 dialoguePending，无新表或公共题库写入。出题上下文包含原题、学习地图、近期师生原话与已保存练习轮次；模型决定题型、后续题数及下一步，后端保存提示使用和作答证据，拒绝无当前题的评估、伪造引文及提示后直接声称独立通过。回答先 CAS 保存为待评估命令，完成后 CAS 同步消息、结果和请求回执；失败刷新可重试或暂停保留未评估草稿。独立的 active/paused/complete 不替代原有变式阶段、订正或长期掌握。参考答案与 rubric 不投影给客户端；结构化回复完成校验后展示，普通自由追问继续 SSE 增量输出。旧 JSON 缺省兼容，但旧服务不消费新增练习状态；回滚不等于完成未评估请求。

2026-09-10 #564 停止规则补充（替代上一条模型决定结束的描述）：`dialogueProgress` 从本轮不同题目的首次评估推导计数，后端以连续两道独立正确→passed、连续三道错误或累计五道评估→needs_review 停止；两连对优先于五题上限。AI 仅供题目/评估，finish 建议不拥有状态权，门槛达到后丢弃候选新题。关键提示影响该题独立性，普通追问和暂停不清零；正确回答后的解释不反向算作提示。首次独立正确后下一题限定开放作答或理由解释以避免连续猜选项，但不固定每题复述。可选 sessionStart 保留历史并界定新一轮计数；endReason 区分通过与需巩固；旧响应没有独立性标记时保守不算独立正确。不改变原变式、订正或长期掌握状态。

### #589 四步错题对话

错题页沿用 StudentUploadedWrongQuestionService/StudentWrongQuestionAiAnalysisService 的既有会话与 AI Gateway 通路。viewPhase 是浏览位置，独立于 phase/掌握事实；新版 dialogue_chat、dialogue_adjust、dialogue_answer 分开普通对话、调题和提交。共享 CoachAnswerOptions 提供可访问的单选/多选 UI。消息用 roundId/imageId 引用题卡及独立的私有附件表，附件与消息在同一事务写入，按错题所有权读取；不把图片内联到聊天 JSON。兼容、迁移顺序及验收边界见 docs/specs/589-wrong-book-dialogue.md。
