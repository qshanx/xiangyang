# TESTS.md —— 关键特征与契约测试目录

- #1492 公共呈现。用 `bash scripts/local-ci.sh --check coach-prompts` 核对 02C 原文校验、按用途组合、错题可见阶段、JSON 隔离和拍题兼容，用 `bash scripts/local-ci.sh --check backend-student-learning` 补测固定教学版本、偏好去重、历史保留与关闭回退。使用合成数据，测试结束恢复进程开关。

- #475 普通教练答错自动入本的独立桌面专项：先在同一候选用 `bash scripts/local-ci.sh --build backend` 和 `bash scripts/local-ci.sh --build frontend` 准备构建，再运行 `bash scripts/run-coach-card-wrongbook.sh regression` 检查十道不同题的自动收录、重登、原题订正和失败重试，或用 `smoke` 检查一题。使用真实 Chrome、Nest 和一次性 PostgreSQL，外部模型为受控回包；可用 `CORE_CI_ARTIFACTS` 指定本地截图和结果目录。该入口供手工复验，结果不会签发或代替批次发布证明。
- #477 错题回顾专项：在同一候选准备上述构建后，运行 `bash scripts/run-coach-card-wrongbook.sh scheduled-review`。用三个合成错题、Asia/Shanghai 可控日期验证原题订正、提前回顾、第 3/7 天提醒、合并逾期、判分不确定及答错重排，结果保存截图、录屏和 JSON。
- #683 主动复盘专项：用同一候选构建两端后运行 `bash scripts/run-coach-card-wrongbook.sh active-reflection`。覆盖三段时间切换、旧题今天再错、只读题面、答对和待确认回读、到期状态同步及重复提交。生成截图、录屏和机器可读结果。

## 学生电脑端入口和操作

- `bash scripts/local-ci.sh --check-browser-file frontend/test/student-teaching-class.browser.integration.spec.mjs` 核对首页与学习教练右上角头像菜单、键盘开合、教学班和个人中心入口、邀请码预览与确认、退出后的任务接续和重试。相同入口下的 `student-style-theme.browser.integration.spec.mjs` 检查蓝色默认和显式偏好。
- `bash scripts/local-ci.sh --check-browser-file frontend/test/ai-coach-desktop-first.browser.integration.spec.mjs` 核对普通教练恢复顺序、选句追问、草稿隔离、大图优化、取消和重试。浏览器使用合成接口，不代表真实模型回复质量。
- `wrong-question-stream.browser.integration.spec.mjs` 检查电脑宽窗口及窄窗口展开原题后的大图补传，覆盖放大后继续确认、失败重试与刷新回读。宽度不超过 768 像素的侧栏复现用例按视口规则保留暂停。用 `bash scripts/local-ci.sh --check desktop-browser-postgres` 核对隔离 Nest 与 PostgreSQL 的图片读回、刷新和学习状态，服务端仍执行原有图片上限。

## 教学班共享邀请码（#505）

- `backend/test/teaching-class-invite.postgres.integration.spec.ts` 由后端 CI 在独立 `teaching_class_invite_test` PostgreSQL 中执行真实 Nest 与 JWT 路径，覆盖教师本人读码、跨年级共享、预览无写入、并发成员去重、LearningAccess 名单和预览后邀请码停用或班级归档。邀请码迁移也随现有拍题升级脚本做整链 schema 对照。

## 教学班成员退出与任务边界（#506）

- `backend/test/teaching-class-exit.postgres.integration.spec.ts` 由后端 CI 在独立 `teaching_class_exit_test` PostgreSQL 运行。真实 Nest/JWT、班级成员 owner、LearningAccess、发布、学习轮次及完成凭据覆盖迟加入、发布和退出现有锁的交错、退出不撤销历史、关闭后无法作答以及仍可开启另一条任务。教材范围使用合成输入。

## TEST-PHOTO-PAGE-AGENT-001（#1109）

- `photo-agent-contract.spec.ts` 校验共享机器契约；`photo-page-agent.postgres.integration.spec.ts` 经实际业务服务、Runner 和隔离 PostgreSQL 检查候选、核对、收录、原图、幂等、权限、取消及过期恢复。`photo-agent-model.spec.ts` / `photo-agent-model.postgres.integration.spec.ts` 检查官方 Port、独立图像工具证明及配置失效，不借用聊天证明。
- `frontend/test/photo-agent.browser.integration.spec.mjs` 覆盖五宽页面操作和恢复；`backend/test/photo-page-agent.browser.postgres.integration.spec.ts` 连接真实 Nest HTTP、生产前端和独立 `photo_agent_browser_test` 数据库，模型与身份使用合成夹具。它们不能证明真实模型识别和判定质量。
- #1145 收尾增量沿同一入口验证部分收录后 draft 结果、暂存/刷新、显式结束及错题/收藏辅导保留；共享契约和服务/PG 测试覆盖可选结束意图、旧请求兼容、权限/版本、在途识别和幂等。`photo-two-entry.browser.integration.spec.mjs` 同时保护旧采集、读取失败回执及横屏滚动；实际结果与未通过项只记关联 Issue 和专项证据，不把新增测试本身视为验收通过。
- #1172 电脑版跨页用 `bash scripts/local-ci.sh --check photo-desktop-postgres`：原三页几何和两页共享材料、无法识别页后仍识别下一页、续页不重复出题、教练实际收到关联图和原作答；`PHOTO_CROSS_PAGE_OUT` 可指定截图与逐例结果目录。
- [桌面错题学习闭环](tests/e2e/specs/wrongbook-learning-loop.spec.mjs) 由同一 `photo-desktop-postgres` 专项运行。Chrome 驱动真实页面、Nest 和临时 PostgreSQL，仅模型受控。逐项检查作答中断、恢复、完成和同题重进。标有 TODO 的条目会执行，表示对应的学生操作仍待修复。
- 改拍题或判分时执行 [固定五题回归 Skill](skills/xiangyang-photo-learning-verification/SKILL.md)，逐题确认首答、同题完成、重进回读；上述隔离专项不代替五题逐题结果或真实模型验收。
- `photo-page-agent.real.postgres.integration.spec.ts` 为可选真实官方模型验证，仅在 `PHOTO_AGENT_REAL_CONFIG_FILE`、`PHOTO_AGENT_REAL_IMAGE_FILE` 与独立数据库同时具备时运行；当前授权仅限登记十题样卷。通过 local-ci 的拍题迁移阶段执行，原始转录/判定仅保留于私有本地证据，不能据协议成功宣称数学判定全部正确；未提供配置时明确跳过。
- 统一经 `bash scripts/local-ci.sh` 执行；拍题后端迁移入口为 `backend/scripts/test-photo-study-postgres.sh`，真实浏览器+数据库入口为 `scripts/run-core-learning-ci.sh`。实际模型样本、延迟和质量按 [Spec VC-03](docs/specs/2026-10-26-photo-page-agent.md) 单独留证，实际证据与缺口见 [验收记录](docs/acceptance/issue1109-photo-agent.md)，当前实施不代表上线验收。

## TEST-COACH-DOMESTIC-ROLLOUT-001

- `deploy/scripts/configure-domestic-coach-agent.spec.mjs` 经配置CI执行：实际国内清单/业务alias一致、受控CLI合成凭据迁移、身份/端点/备用漂移拒绝、600权限、错误脱敏、重复发布保留人工关闭，以及真实发布回滚函数恢复两端环境/网关版本。它不连接生产库，不替代正式Agent探针和真实页面生成/提交/刷新；实际证据见 #1082。

## TEST-CI-FOCUSED-001

- 范围：#1085，本地 CI 细组选测、前端阶段复用与失败关闭。资产：`scripts/test/local-ci-modules.spec.mjs`、`local-ci-plan.spec.mjs`、`local-ci-stage-cache.spec.mjs`、`local-ci-focused-gate.spec.mjs`、`core-learning-runner.spec.mjs`，沿用 proof、serial 与入口契约测试。
- 行为：四组明确归属、共享/未知扩大、父覆盖子、新浏览器保守纳入、多组并集仅执行一次；相同字节提交后复用，选组/源码/锁/产物/外部输入变化失效，失败/取消/损坏不复用，脏工作区不签证；干净同 SHA 诊断失败（含环境预检）跨工作区撤证，旧凭据和阶段缓存不得复活成功，修复后实际重跑恢复证明。
- 结果边界：已知生成验收报告/raw JSON/截图的新增、归档后修改和删除不增加 unit/browser 子进程调用；真实 manifest、图片夹具、未知 results 输入与脚本的新增/修改/删除仍失效，具体输出位置见 `docs/local-ci.md`。
- 配置诊断衔接：完整成功的 dirty `--check config` 不签证；提交相同内容后默认入口复用 configuration 执行并核对干净提交证明。全仓输入/安装锁/工具/后端环境变化、真实 npm 生命周期间接加载参数与 script-shell 等外部输入、本地环境文件、损坏日志、漏组及失败撤证恢复均有失效或阻断断言。
- 本机身份：受控 hostname 在阶段前后或独立 CLI 间变化时，同一机器仍能通过并复用；不同机器 ID、身份不可用及旧格式凭据不得误复用。证明基线、阶段缓存、实际 `--verify` 与默认成功快捷路径、身份恢复后的强制实跑、显式/默认校验与另一worktree配置失败交错后的范围并集及实际恢复分别验证，硬件/系统身份原值不进入日志或记录。
- 配置中的 PostgreSQL 集成独立为 configuration-postgres，每次实跑；入口夹具证明 configuration hit 时PG仍执行、PG失败不能签证，原真实PG用例仍由同一本地配置入口收集。
- HEAD归档测试独立为configuration-archive，每次实际读取提交树；夹具对照诊断前后不同归档tree，BASH_ENV同路径内容变化的真实Bash反例必须阻断证明。默认用户/系统Git配置对配置阶段隔离，合成HOME中修改签名配置后既可复用，也须通过强制实跑的真实临时Git提交；实际Git夹具过滤环境后保留系统隔离；实际Python hook元数据查询在合成HOME默认配置损坏后仍拒绝全量。默认npm配置script-shell变化后仍能实际运行npm test，合成配置命中不替代实跑反例。实际ts-node/register读取TS_NODE_PROJECT同路径外部配置变化后必须失败且无证明，其他ts-node外部配置开关禁用复用。Git默认attributes变化仍可命中并实际提交；调用方全局ignore的私有链接不进入指纹。实际shasum的Perl模块变化失败且无证明。默认Python用户site启动代码隔离，使用无pip的临时真实venv确认用户site确实启用后，未隔离对照失败、命中及强制实跑通过。
- 执行：`bash scripts/local-ci.sh --check config`。真实 CLI、规划与证明流程配合合成重命令夹具；这是 CI 控制流验证，不是学生端浏览器、真实数据库或模型专项验收。
- 并发：同 SHA 双工作区共享临时目录，以阶段 ready/release 信号控制两队列交错；晚发生的配置失败必须保留撤证，完整范围实跑后恢复。同提交锁取消后释放，不同提交仍保留独立队列；`CI_EVIDENCE` 输出实际并集、执行/复用和恢复结果供 Issue 原始证据留档。
- 共享用例归属：`photo-image-optimization.browser.integration.spec.mjs` 同时保护拍题图片和普通错题辅导附件失败/刷新/身份恢复，两个细组都须选中，组件选择回归固定该要求。
- 跨页与公共解析：拍题双入口同时覆盖错题本，分本目录同时覆盖辅导返回；`aiCoachQuestion.ts` 走父学习范围，保留普通消息、地图、朗读、课程回退的解析保护，答题控件本体仍使用细组。
- 实际调用环境：独立 CLI 与入口夹具每次改变 `CODEX_TOOL_CALL_ID`，相同测试输入仍复用；四个后端专用验收/证据变量从前端子进程及指纹中隔离，后端原环境保持。其他前端有效环境变化必须实跑；逐项HMAC诊断区分新增、移除、改变及缺历史，执行记录不输出环境值。独占的 `WrongQuestionCoach.css` 使用辅导细组，共享/未知 CSS 继续扩大并保留语音保护。

## TEST-COACH-SINGLE-VOICE-ENTRY-001

- 来源：[#1066 输入区纠正](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6379011293)，阿磊要求为反复重加语音按钮建立防回归。
- 资产：`frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs`。辅导页以电脑尺寸检查输入框和语音交互；拍题页以双主题、真实 MediaRecorder 与 HTTP 接收器验证录音回填和手动发送。手机专项用例按阿磊要求移除，移动端行为未验证。短空格仍可输入，权限和可用性失败继续降级文字。
- 执行：`bash scripts/local-ci.sh` 按受影响学习组件分流。ASR 内容与业务回复受控，不代表真实供应商转写或手机真机验收。测试资产存在不代表当前版本已通过，实际结果留在 Issue。

## TEST-PHOTO-INDEPENDENT-CHOICE-001

- 状态：实现与测试资产已覆盖；真实原图专项、准确版本及执行结果以 #1066 后续记录为准；来源：[拍题修复 Spec](docs/specs/2026-10-22-photo-ocr-release-repair.md) AC-06、[五道独立选择题确认](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6342238353)。
- 集成/回归保护：`backend/test/photo-source-reference-ai.spec.ts`、`backend/test/photo-recognition.spec.ts` 通过实际服务验证单题原始选项在截断前拒绝重复标签、大小写重复及超限；原始选项正文缺失、空白或非字符串在过滤前标为不完整，缓存参考及真实收录同样拒绝空正文；合成五组定位结果只证明裁图/字段映射，不作为自动分题质量证据。
- 集成/关键链路：`backend/test/photo-source-first.postgres.integration.spec.ts` 的 `five independent choice questions persist their own options, references and idempotent collections` 使用真实业务服务和隔离 PostgreSQL，受控模型返回；检查五个独立候选、选项/原答/独立参考归属、逐题核对、五个错题 ID、重放及重读。历史缓存卡与参考任务绕过同一规则需拒绝新增消费。
- E2E/回归保护：`frontend/test/photo-two-entry.browser.integration.spec.mjs` 的 `five independent choice questions keep their own option cards` 在五宽度、双主题检查五题各自三个选项卡、切换/编辑/刷新、勾选数量、收录清单及回执；受控 HTTP 不证明数据库或模型拆题。
- 局部复核：同一服务文件补充密集裁图坐标平移、局部仍为单题、无效局部分组、共享材料保护、取消、最多两次复核及密集子范围优先用例；不使用原卷内容或题数模板。
- 执行：默认 `bash scripts/local-ci.sh` 自动选择受影响后端/前端学习模块；实际退出码、提交和失败记录追加 #1066。独立 local-staging 已配置；用户原图仅在私有临时位置处理，不入 Git，真实完整路径按 V-PHOTO-CHOICE-03 单独验收，不以夹具结果替代。

## TEST-LOCAL-STAGING-SNAPSHOT-001

- 配置回归：`scripts/test/local-staging-snapshot.spec.mjs` 验证本地快照复制、SHA256 及 archive 检查、私有权限和源文件保持；相对路径、缺少/错误哈希、哈希不符及坏 archive 均在数据库消费前失败。
- 执行：由 `scripts/local-ci-config.sh` 纳入默认配置检查。只证明校验入口与保护；真实恢复、租约及精确构建来源按 [隔离环境手册](docs/README-dev.md) 另行记录，不冒充生产新快照。

## TEST-PHOTO-RICH-LAYOUT-001

- 范围：[拍题修复 Spec](docs/specs/2026-10-22-photo-ocr-release-repair.md) AC-05；[授权与保护项](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6341463173)。
- 资产：`frontend/test/photo-two-entry.browser.integration.spec.mjs` 的 `multiline rich question keeps reading order`，沿已有 browser 清单执行。真实生产页面/渲染器，合成题面和受控 HTTP，不读取原始试卷或生产学生数据。
- garden/smart-blue × 320/390/430/1024/1440px：按实际可见字形位置验证换行顺序、行首对齐及行内强调/公式，不以 textContent 或 CSS 字符串代替布局。检查候选切换、完整题面编辑回看、勾选、收录操作可达与返回，浏览不自动核对/识别/收录。
- 原 d99b78de 构建在 390px 的新增断言失败：第二行横向偏移、前三行同时从相同高度开始；截图复现窄列。最终修复结果、截图与精确提交 CI 追加 #1066，不将受控页面验收写成真实模型或正式站验收。

## TEST-PHOTO-OCR-RELEASE-001

- 范围：[OCR 修复 Spec](docs/specs/2026-10-22-photo-ocr-release-repair.md) AC-01 至 AC-04，关联 #1066。
- 提供者测试：`ocr-service/test/photo-layout.test.js`；消费者/分组测试：`backend/test/photo-ocr-layout.spec.ts`、`backend/test/photo-source-reference-ai.spec.ts`；发布补偿：`deploy/scripts/ocr-release.spec.mjs`；CI 路径分流：`scripts/test/local-ci-plan.spec.mjs`；本地端点隔离：`scripts/test/local-staging.spec.mjs`。
- 2026-10-21 已记录的版本 `0f501190`：Linux ARM64 实际容器断网运行新旧 HTTP 协议通过；原始 12,288,079 字节试卷的 OCR 碎片识别约 4.8 秒、52 个碎片，仍有一处宽手写碎片需人工核对。该直接 OCR 实验不经 10MiB HTTP 上传，不证明端侧压缩、实际模型分题或学生收录路径。原图不入 Git。证据与限制见 [Issue 记录](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6316723922)。
- 精确版本的部分 CI、独立审查、AMD64 镜像及另获授权的生产运行证据统一维护在 [#1066](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6372711910)。上述测试资产不自行执行生产入口；服务/部署通过不代表完整真实模型 UI 专项，不以组件通过关闭原十项体验需求。
- macOS Vision 的整页/分块去重尚未以原图完成质量验收：整页宽行可能覆盖细粒度分块结果。Linux 碎片测试不证明该平台效果；仍须人工核对题框，不宣称跨平台自动分题已通过。
- 独立审查发现补白后可重新包含斜向相邻题锚点。`backend/test/photo-source-reference-ai.spec.ts` 的实际服务回归先以同输入失败，再修复通过（全文件 13/13），覆盖四个斜向及反向分组次序，并断言原字形边界完整。确定性模型夹具不替代真实模型页面验收；最终版本仍须正式部分 CI。
- 正式 Standards/Spec 审查另发现材料框绕过，实际服务测试以整页材料先复现未拒绝，再加入最终像素材料检查；同时经实际 `cropRegions` 拼图验证合法共享图表仍保留。该次全文件 14/14；最终提交 CI 与正式复审另记 Issue。

| TEST-ID | 目标 | 文件 | 当前证据 |
| --- | --- | --- | --- |
| TEST-COACH-AGENT-A0-001 | #1082 A0：实际 HTTP 工具往返、主备独立证据/原子保存、模型来源与配置绑定、普通及错题恢复拒绝 | `backend/test/fixtures/coach-agent-roundtrip.cjs`、`backend/test/coach-agent-runner.spec.ts`、`backend/test/coach-agent.postgres.integration.spec.ts` | HTTP 资产由后端 Agent 测试收集；统一 `--check coach-agent` / `--check backend`。两轮实际结果、历史失败与精确源码证据见 [A0 记录](docs/acceptance/2026-10-23-issue1082-a0-review.md)；合成证明不作真实供应商准入 |
| TEST-COACH-GROUP-001 | #1082 v2整组原子提交、v1部分旧回执兼容、答案顺序幂等、DTO/GET协商和失败原消息恢复 | `backend/test/coach-agent-ui-contract.spec.ts`、`coach-agent-owner.spec.ts`、`coach-agent.postgres.integration.spec.ts`、`learning-unit-http-adapter.spec.ts`；`frontend/test/coach-agent-ui.spec.mjs`、`coach-agent-ui.browser.integration.spec.mjs`、`coach-agent-owner.browser.integration.spec.mjs` | 评审增量覆盖延迟GET交错、跨版本SSE/非流式恢复及两页面部分旧v1卡续答刷新，见[回归证据](docs/acceptance/issue1082-group-cards/review-regressions.md)；统一local-ci受影响部分检查；实际结果、真实模型样本和两端截图按[组合Spec](docs/specs/2026-10-28-coach-group-cards.md)记录到Issue，不以资产存在声称验收通过 |
| TEST-COACH-AGENT-001 | #1082：真实工具协议、有界执行、能力准入与失效、UI/凭证原子保存、本人卡片提交/重放/刷新、失败续答及原题型兼容、guide地图Agent卡与分步阅读组合 | `backend/test/coach-agent-runner.spec.ts`、`coach-agent-ui-contract.spec.ts`、`coach-agent-owner.spec.ts`、`coach-agent.postgres.integration.spec.ts`、`coach-answer-binding.spec.ts`、`ai-gateway/coach-agent.spec.mjs`、`frontend/test/coach-agent-ui.spec.mjs`、`coach-agent-ui.browser.integration.spec.mjs`、`coach-agent-owner.browser.integration.spec.mjs` | 固定版本、实际结果及历史失败见[本地记录](docs/acceptance/2026-10-23-issue1082-local-agent.md)与[A0整合记录](docs/acceptance/2026-10-23-issue1082-a0-review.md)。实际PG覆盖原始收据、同消息恢复、并发/停止/迟到写入、原题型、新旧端重放及多卡；普通Chrome覆盖五宽度双主题。04ad0dcf五组件部分CI通过；随后main地图合并新增390/1440 guide组合、阅读无命令及返回原卡/草稿回归，组合专项025104-63150已实际通过（PG页面2/2，零失败/跳过）。精确最终提交CI与审查登记Issue #1082。旧体验实例的DeepSeek样本不能替代v2供应商验收；真实图像、教学质量及线上仍待专项验证 |
| TEST-COACH-VISUAL-001 | #1500 电脑端共用画布、读数、情境插图、撤权及失败回退 | `backend/test/coach-agent-runner.spec.ts`、`backend/test/student-coach-image.postgres.integration.spec.ts`、`frontend/test/ai-coach-natural-layout.browser.integration.spec.mjs`、`backend/test/coach-acceptance.postgres.integration.spec.ts` | 用独立 PostgreSQL 核对本人激活、并发占用与迟到结果。生图传输用本机替身核验，覆盖仅传固定描述与批次限额、手动会话保存和重放。桌面检查覆盖缩放、输入、原答分区与重进。不能据此推断外部图像服务可用或实际教学效果。 |
| TEST-CENTER-UX-20260922 | #780：教师与学生测试中心紧凑交互、失败重试、派发/作答/复核返回和手机布局 | [历史专项记录](docs/向阳学习产品-PRD与决策过程/工作流程/09-测试上线/2026-09-22-测试中心紧凑交互验收.md)；`backend/scripts/test-test-center-browser-e2e.sh`、`frontend/test/test-center-ui.browser.integration.spec.mjs` | 登记既有 XY-TEST-CENTER-UX-20260922 r1 记录；其中构建和两组 1/1 为 2026-09-22 版本证据，AI 为固定夹具。本轮未复跑，不代表当前版本、真实模型或生产验收。 |
| TEST-COLLABORATION-REMINDER-001 | #12：parent/head_teacher 私密发送、student 固定回执、same-user 跨角色 own-outbox 隔离、timeline exact whitelist、head-teacher-only Access 与三端 HTTP 映射 | `collaboration-reminder-core.spec.ts`、`collaboration-reminder-http.spec.ts`、`learning-access-interface.spec.ts` | 最小定向通过；真实 migration/PG 与前端渲染未执行 |
| TEST-COACH-COMPONENTS-001 | 学习教练 V1 和错题单题的可选呈现，含本人只读查询、单人限时与全员续期、到期和撤回、换号与迟到响应隔离、无部署标签、路由与开关、工具及提示隔离、表格、卡片、指标、图形、窄屏和中断恢复 | `backend/test/coach-component-presentation.spec.ts`、`frontend/test/coach-components.browser.integration.spec.mjs`，用 `bash scripts/local-ci.sh --check backend-student-learning` 和 `bash scripts/local-ci.sh --check-browser-file frontend/test/coach-components.browser.integration.spec.mjs` 运行 | 使用合成回复，真实模型选用能力需单独验收 |
| TEST-AI-COACH-PROMPT-001 | AI 教练独立系统提示词、授权知识点入口、知识点命名会话、ABCD/填空题与作答聊天标记 | `llm-learning-coach-prompt.spec.ts`、`learner-knowledge-scope.spec.ts`、`ai-coach-question.spec.mjs`、`student-ai-entry.spec.mjs` | 定向 12/12 通过，前后端 build 通过 |
| TEST-PHOTO-CARD-FORMAT-001 | #1055：默认开始/换题校验实际单选/填空，模型偏离沿用一次修复，持续偏离按拍题owner安全讨论回退且无评估；显式题型/证明与独立检验优先，普通追问不评估换题 | `backend/test/wrong-question-dialogue-practice.spec.ts`、`backend/test/photo-coaching.spec.ts`、`backend/test/photo-coach-entry.browser.postgres.integration.spec.ts` | 合法JSON但缺少换题的provider/owner边界覆盖独立/已收录两入口，成功与耗尽各一次修复、原题/评估/重放保持。旧实现同例三个业务断言失败；首次测试类型错误单独保留，不计业务复现。精确提交的修复、部分 CI 与真实模型页面结果登记 Issue #1055 |
| TEST-PHOTO-CARD-HISTORY-001 | #1055：结构化开始/换题完整保留历史作为参考数据，末条命令绑定动作/题型/历史题干；普通追问与提交判分仍保持原生历史及当前作答绑定 | `backend/test/wrong-question-dialogue-practice.spec.ts` | 真实DeepSeek Adapter请求边界覆盖开始/换题×单选/填空、纯文本初稿的一次修复、输入不变及两项对照；旧实现四个目标失败，修复及真实模型完整页面的精确结果登记 Issue #1055；不以请求夹具断言替代模型稳定性 |
| TEST-PHOTO-CARD-DUPLICATE-001 | #1055：选择题按完整题干与选项内容判重，通用句相同的新数学选项不误报；忽略label/排列，其他类型与缺损旧数据保守拒绝 | `backend/test/wrong-question-dialogue-practice.spec.ts` | 真实失败稿同输入红绿；新选项在分析与owner保存两层通过且重放零新增调用、六种重复/缺损对照及owner安全回退/唯一重放；精确版本与全部失败登记 Issue #1055 |
| TEST-PHOTO-CARD-RECOVERY-001 | #1055：卡内作答在响应丢失、重试409、同步及直接暂停/恢复/刷新后保留独立聊天草稿；unclear卡清除已提交旧值，公共框新补答实际提交，已提交公共文字仍清空，双主题五宽度填写控件边界≥3:1 | `frontend/test/photo-practice-cards.browser.integration.spec.mjs`，已在固定 browser 清单 | 最终Spec复审补公共输入来源P1，真实服务丢评估响应后暂停/恢复/刷新已复现；永久暂停矩阵覆盖两种来源及本地来源持久化；#1066合并后复用共享控件/身份围栏，追加安全讨论成功快照无评估时的双来源草稿恢复，以及旧版缺来源intent的closed/unclear加载/暂停/刷新、未知来源本地/服务端重试安全讨论及显式false持久化回归。三次复审P2均有目标失败，暂停反例同时覆盖同文不同请求、旧投影缺字段与暂停GET/POST间竞态中途刷新；恢复后聊天草稿P1旧行为4项失败，最终同例修复9/9通过；版本及最终部分CI见[恢复证据](docs/acceptance/issue1055/conflict-recovery.md)与 Issue #1055 |

错题本与拍题页面细组使用对应单测子集及既有受影响桌面浏览器集；共享路径仍选择学习父组。拍题 PostgreSQL 专项成功后跳过学习阶段重复加载的未变测试文件（原有真实模型跳过条件不变），教材专用测试库按选择准备；选择器与失败回退见 `scripts/test/local-ci-modules.spec.mjs`、`scripts/test/local-ci-backend-selection.spec.mjs`；单文件浏览器诊断到组内复用见 `scripts/test/local-ci-stage-cache.spec.mjs`。

## CI 调度隔离回归

#877 的 `scripts/test/core-learning-runner.spec.mjs` 经真实独立Node测试进程、临时HTTP和目录，保护受控HTTP文件最多两个并行、互相隔离和任一失败阻断；排他临时资源与错误并发故障注入保护数据库浏览器仍串行。复用本地CI configuration和默认入口，不新增测试入口或TEST-ID；调度夹具不等同于真实Chrome/数据库业务验收，完整结果以Issue为准。

## CI 整组计时回归

### TEST-CI-BROWSER-WATCHDOG-001

- 状态：已覆盖；用途：回归保护、规则保护；层级：单元、集成。
- 来源：[#1066 整组时限授权](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6143861876)，成功标准由 Issue 维护。
- 资产/节点：`scripts/test/core-learning-runner.spec.mjs` 的 `30-minute whole-suite watchdog` 与 `whole-suite watchdog still rejects unfinished runs`；执行组为本地 CI configuration。
- 输入/边界：计时参数通过受控 spawn seam 核对；临时 Node 子进程真实执行三个串行延时用例，分别完整结束、被整组截断或单项超时。没有启动业务服务或模拟业务结果。
- 命令：`node --test scripts/test/core-learning-runner.spec.mjs`。历史18分钟阶段先红 1 失败/1 通过，随后整文件12/12零跳过；2026-10-25 #1074 的30分钟合同保留旧默认值目标红例（1080000≠1800000），修正后13/13、零跳过。实际完整浏览器另行验收，不由该合同单测推导。
- 未验证边界：计时合同通过不代表完整浏览器或新提交 CI 已通过，实际统一门禁结果以 #1066 为准。

### TEST-CI-DOC-SCOPE-001

- 状态：已覆盖；用途：回归保护；层级：单元；来源：[#1066 文档范围阻断](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6143978923)。
- 资产：`scripts/test/local-ci-plan.spec.mjs` 的 `documentation and CI configuration avoid business regression`，已进入 configuration 执行组；核对既有根文档分类、混合业务/配置不收窄及相邻可执行文件仍阻断。
- 命令：`node --test --test-name-pattern='documentation and CI configuration avoid' scripts/test/local-ci-plan.spec.mjs`。原REGRESSION.md返回full先红1/1失败，精确登记后1/1通过；纯分类无外部服务，完整统一门禁仍另验。

## #1066 独立审查缺口保护

### TEST-CI-MOBILE-REFRESH-001

- 来源：[#1066 原生离页确认复现](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6158809640)；原手机多图收录/刷新用例已按阿磊要求移除；对应手机路径目前没有自动化验证。
- 规则：明确刷新须处理原生beforeunload，并以新导航后的新GET验证完成批次；不能误用收录follow-up响应或悬置promise。只有该刷新期间的beforeunload可确认，其他dialog/处理失败仍断言失败；原图片、两题身份、唯一收录/核对、刷新恢复与布局断言不变。
- 实际红绿：仅观察CDP即原例红、beforeunload后无导航；合成首次completed GET延迟1秒同样红。仅改驱动后同延迟输入1/1通过，去除临时注入后原完整文件连续两轮6/6、0skip/cancel、exit0（14666/10126ms）；8秒等待/60秒用例未增。属于真实浏览器+合成HTTP集成，不是生产代码修复；新固定提交统一CI另验。

### TEST-WRONG-JUDGMENT-SEMANTICS-001

- 来源：[#1066 双轴审查失败及修复边界](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6145598966)。规则：判断控件与评分语义一致，保留历史标签、完整理由和原答，不猜坏选项或降低完成条件。
- 资产：`backend/test/wrong-question-dialogue-practice.spec.ts` 的“判断语义”及题型/生成修复/coaching动作回归；明确同义、颠倒顺序、未知/重复/矛盾拒绝、理由失败、原JSON保存、唯一收据/重放与安全回退。
- 层级/状态：公开协议及实际服务的确定性集成，初红9/9失败，修后相关定向50/50、零跳过。命令：在backend运行 `node --test --require ts-node/register --test-name-pattern='判断语义|题型一致性|photo card reason protocol|提交后下一题|客观题按已保存答案' test/wrong-question-dialogue-practice.spec.ts`。真实模型及最终统一门禁另验，不以确定性替代。
- 补查拍题历史兼容：`wrong-question-coach-entry.browser.integration.spec.mjs` 的“拍题会话恢复旧判断题”以缺少 `questionType`、但保留 `responseMode: judgment` 和旧 A/B 选项的 snapshot 进入真实 Vue/Chrome；必须显示“正确／错误”而不是单选 A/B。该用例锁住展示兼容，后端收据与真实模型验收仍由各自专项负责。

### TEST-PHOTO-SESSION-RECOVERY-001

- 来源：[#1066 AC-04 真实 HTTP／PostgreSQL 补验](https://github.com/qshanx/xiangyang/issues/1066)。规则：拍题 session 的显式作答在判分暂时失败后保留同一待处理凭证；同 request 并发、丢弃成功响应后的读取和重放都只能形成一份正确收据，完成只能发生在收据存在之后。
- 资产/层级：`backend/test/photo-coaching.postgres.integration.spec.ts` 的 `photo four-step private state, concurrent start/edit, attachments and linked legacy refresh`，经真实 Nest JWT/HTTP、临时 loopback PostgreSQL、Prisma 和重新实例化的服务回读；模型为确定性夹具。
- 命令/实际结果：`bash backend/scripts/test-photo-study-postgres.sh` 正常退出。覆盖一次 `503` 判分故障后的 `dialoguePending`、同 request 并发、成功 HTTP 响应不消费、刷新读取和同 request 重放、数据库唯一收据、越权拒绝及服务重建后的完成回读；不代表真实模型、生产环境或浏览器端恢复验收。

### TEST-PHOTO-UPLOAD-HTTP-LIMITS-001

- 来源：[#1066 AC-08 三入口服务端图片限制](https://github.com/qshanx/xiangyang/issues/1066)。规则：主拍题页、拍题会话附件和错题教练附件都必须在真实 multipart HTTP 层拒绝超过 10MiB 的图片，拒绝不能留下页面、附件或错题写入；主拍题还必须经实际服务端解码拒绝截断 PNG。
- 资产/层级：`backend/test/photo-study-revision.postgres.integration.spec.ts` 的隔离 Nest/JWT/Prisma 宿主。主拍题发送 64MiB+ PNG MIME 样本，两个附件入口发送 10MiB+ 样本；截断 PNG 发送到主拍题页。三条请求分别断言 413、413、413 与 400，并核对 `photoStudyPage`、`photoStudyCoachingImage` 与 `wrongQuestion` 计数不变。
- 命令/实际结果：`bash backend/scripts/test-photo-study-postgres.sh` 正常退出；临时 PostgreSQL 只监听 loopback，不启动 staging、不执行 `sync`。这验证服务端拒绝层，不替代原始 11MiB 图片、真实压缩后识别质量或线上验收。

### TEST-PHOTO-UPLOAD-RECOVERY-001

- 同一来源及总Spec V-08。资产：`frontend/test/photo-image-optimization.browser.integration.spec.mjs` 的“主拍题失败后刷新”，真实Vue/Chrome/IndexedDB、受控HTTP故障；覆盖8MiB prepared字节、丢响应、上传前失败、缺Blob、存储失败、身份变化、多图剩余队列、建批次旧身份回调和恢复互斥。
- 层级/状态：组件集成。原刷新重试入口缺失先红；新增建批次切身份原上传1次而非0次再红，修后八场景1/1通过约24秒，原8秒等待未加长。共享辅导owner既有26/26仍通过。命令：在frontend、配置Chrome后运行 `node --test --experimental-strip-types --test-name-pattern='^主拍题失败后刷新' test/photo-image-optimization.browser.integration.spec.mjs`。不冒充真实后端、模型或原11MB照片质量验收。
- 补查草稿继续入口：延迟updateRoute期间新图上传先红2次!=1次；入口先锁定并恢复旧队列后，同输入九场景1/1通过（20868ms），完整原文件5/5、0fail/skip/cancel且exit0（35180ms）。原60秒用例和8秒等待不变，保存的同文件/hash/request重试与确认后清理断言保留。
- 补查错题题卡入口：`wrong-question-coach-entry.browser.integration.spec.mjs` 的“待恢复图片阻止题卡提交”复现 `imagePending` 暂存标记，验证题卡填写后、刷新后均不能绕过待恢复附件；只有学生明确放弃后，才可产生一次不带图片的题卡作答。真实 Vue/Chrome/受控 HTTP 回归通过；不替代三入口、真实后端或原始大图验收。

### TEST-PHOTO-ARCHIVE-CONTROLS-001

- #1066/#1101 验收缺陷回归：`frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs`，由前端标准 runner 发现；真实 Vue/Chrome 控件与存储、合成 HTTP/批改响应。覆盖同名学科/个人本筛选、英语原题新旧题卡的作答与讨论隔离、故障恢复，以及两个错题辅导入口完成后鼓励/注意事项的成功和失败边界；另在garden/smart-blue双主题、五档宽度保护答案字符正确但理由未通过时的整体反馈、同题补正、复用题卡ID的消息隔离与完成资格未同步时不在前端解锁。仅需 Chrome 的隔离组件测试，不连接本地真人账号、生产或真实模型；运行结果见 Issue，不替代部署后的人工验收。
- 同一英语原题的真实纵向接线：`backend/test/photo-coach-entry.browser.postgres.integration.spec.ts`，随独立PG模块运行并显式启用`PHOTO_COACH_ENTRY_BROWSER=1`。实际Vue/Nest/JWT/Prisma与模型HTTP确定性替身覆盖两端新旧题卡的are/is、必填理由、讨论不判分、503/刷新原请求恢复、旧is/was历史与pending are、独立草稿和私有收据唯一性；包含incorrect/unclear收据刷新后在同题补正、新作答与失败重试身份区分、实际完成返回列表及鼓励提示，重建HTTP服务、Prisma及前端代理后再刷新读回。不是生产账号或真实供应商教学质量验收；纯空白禁提交负例另由上述组件浏览器回归保护。
- #1101 合成样本的手机/电脑补正与完成截图、HTTP/PG 回读及源码指纹：[固定证据](docs/acceptance/photo-two-entry/results/issue1101-20261024/manifest.json)。实际运行结果与发布版本继续记在 Issue，不代表线上人工验收。

- 真实持久化资产：`backend/test/wrongbook-organizer.browser.postgres.integration.spec.ts`，由 `backend-student-learning` 门禁在临时 loopback PostgreSQL 上发现，须显式设置 `WRONGBOOK_ORGANIZER_BROWSER=1` 激活Chrome/Vite路径；无浏览器的常规后端检查不隐式启动。使用合成学生、真实 Vue/Chrome→JWT/Nest/Prisma，覆盖单题收录自动返回、1440/390px列表加入已有本/新建本、刷新后的归属和学科回读、原题学习字段不变；仅AI供应商确定化，不操作真人账号或生产。结果以对应提交原始回执为准，不是人工验收。
- 同一来源及Element Plus组件合同。资产：`frontend/test/wrongbook-subject-archive.browser.integration.spec.mjs`。2026-10-24 按确认的列表归本流程增量覆盖电脑下拉“整理错题”入口及键盘、原工具栏切换/恢复、列表直接选题、已有/新建本加入、失败重试、取消不写入、刷新和原题字段保护；合成身份的双主题电脑尺寸及44px/不溢出检查，不修改真实账号主题。收录成功改为直接返回错题本，不再要求独立归档页；未知学科保留未分类。
- 层级/状态：真实页面浏览器+受控HTTP，最终本轮执行结果见 #1066；新用例存在不代表已通过。同文件覆盖从单题裁框确认到收录返回、成功响应丢失后的权威回读和恢复已收录草稿不自动启动学习。历史归档组件原native缺el-select红绿及13528ms的2/2结果仅对应旧流程，不作为列表新路径证明；旧独立手工直进教练样例不作为当前收录路径证明。既有题卡详情归本用例仍保留；真实后端与Computer Use验收单列，不以受控HTTP替代。

## #28 PeriodicLearningSummary 自动化

`TEST-PERIODIC-SUMMARY-003` 覆盖自动/late-evidence job 的稳定 business key、同 generation 重放、next generation 新 job、Event inbox 去重、committed Evidence fence 的私有锁序，以及 generated event 无消费者安全停放。测试只经 PeriodicLearningSummary、其私有 automation/refresh handler、Prisma store observable transaction seam 与一个既有 Nest Pump；不引入 HTTP、提醒或数据库连接。

## #23 教师任务 V2（后端实跑证据）

Sol 已在隔离 worktree 运行 #23 定向契约集，覆盖授权 capability、mode/allowlist、scope receipt、V2 processor、家长历史、完成事件、follow-up/replay/reconcile、生产 command adapter 与 #11 兼容边界，共 58/58 通过。可复现最小命令：

```bash
cd backend && TEACHER_TASK_V2_CURSOR_SECRET='<至少32字节专用密钥>' node --test --require ts-node/register \
  test/learning-access-interface.spec.ts \
  test/teacher-task-scope-resolution.spec.ts \
  test/teacher-intervention-v2-mode.spec.ts \
  test/teacher-task-v2-processor.spec.ts \
  test/parent-teacher-task-history.controller.spec.ts \
  test/teacher-task-follow-up.spec.ts \
  test/teacher-task-follow-up-events.spec.ts \
  test/teacher-intervention-worker.spec.ts \
  test/prisma-task-completion-follow-up-event.spec.ts \
  test/prisma-teacher-task-follow-up-command-adapter.spec.ts \
  test/learning-evidence-task-completion.spec.ts \
  test/teacher-task-interface.spec.ts

# 仅专用 issue23 PostgreSQL；从 origin/main schema 建基线后应用本票 migration，绝不使用生产 URL。
cd backend && DATABASE_URL="$ISSUE23_DATABASE_URL" npx prisma validate
```

专用 PostgreSQL 已验证 `Git 引用 origin/main` schema 基线、本票 migration 与 scope receipt、publication-target、feedback ref 三个关键唯一约束；Prisma validate/generate、tsc 和 backend build 通过。14 路后端 HTTP、shadow allowlist 与生产 processor 已实现；前端不在本票范围。

> 本文档管理可复用学习核心的高价值测试资产，不枚举每个单元函数。“已覆盖”表示当前工作树有可重跑证据；“部分覆盖”表示仍有明确兼容窗；“缺口”表示切换对应生产路径前必须先补。

## Interface 级测试资产

### 学生上传错题

| 测试项 | 验收断言 | 覆盖 | 状态 |
|---|---|---|---|
| TEST-UPLOADED-WRONG-QUESTION-001 | 题图通过既有 Chat Gateway 的 GPT/Kimi alias 以 `text + image_url` 发送；不调用 OCR、模型返回必须是完整原题卡与 5 道变式；确认创建私有错题与匿名公共 1+5 题；仅五题全对才能掌握 | `student-wrong-question-ai-analysis.spec.ts`、`student-uploaded-wrong-question.spec.ts`、`wrong-question-legacy-training.postgres.integration.spec.ts`、`chat-completion-multimodal.spec.ts`、`ai-gateway/verify.mjs` | 定向覆盖 |

`backend/test/student-uploaded-wrong-question.spec.ts` 覆盖确认时一题原题加五题变式的匿名公共归因及不完整提交拒绝。`backend/test/wrong-question-legacy-training.postgres.integration.spec.ts` 通过实际 Nest HTTP 与隔离 PostgreSQL 验证五题全对后掌握、答错后保留待巩固状态、进入反思和重读已保存的反思。改动上传、草稿或训练集合时，同时运行相关回归与 `student-wrong-question-ai-analysis.spec.ts`，再执行 Prisma validate 与前端类型检查。

| TEST-ID | 要保护的行为 | 现有证据 | 状态 |
|---|---|---|---|
| TEST-WRONG-SUMMARY-001 | 家长错题摘要必须先经专属 capability 授权；拒绝零 Source 调用，允许后的依赖异常统一 unavailable | `guardian-wrong-question-summary.spec.ts` | 已覆盖 |
| TEST-PARENT-TASK-SUMMARY-001 | 家长任务摘要必须先经 `parent_task_summary.read` 授权；同一孩子的多家长见相同安全 item，deny/撤权零 source；AES-GCM destination/cursor 绑定 actor/role/learner/view，source-before-task、Prisma keyset/asOf/tie-breaker、受限 select 与前端 whitelist/epoch/abort 全部失败关闭 | `parent-task-summary.spec.ts`、`parent-task-summary-prisma.spec.ts`、前端 `parent-task-summaries.spec.mjs` | 已覆盖 |
| TEST-PARENT-LEARNING-CALENDAR-001 | 月/日历只消费 LearningCalendarPolicy + Intervention restricted calendar reader；scope/cursor 的 expiry/revision/throughLocalDate、严格 query、DTO whitelist、Shanghai 本地日、稀疏 revision、任务 writer 和审计门闩均失败关闭 | `parent-task-summary.spec.ts`、`parent-task-summary-http.spec.ts`、`prisma-learning-task-scheduler.spec.ts`、`parent-learning-calendar-postgres.integration.spec.ts`、前端 `parent-learning-calendar.spec.mjs` | PostgreSQL 55472 专用库和 Sol Chromium 1440/390 已实际覆盖 |
| TEST-PARENT-CALENDAR-FUTURE-001 | future 总览固定 Shanghai 今天+6、pending-only DTO/overdue localDate、所有状态与后续页的来源矩阵失败关闭、完整复测证据链、固定批次集合预检/聚合、详情 50+1 keyset、scope/cursor 重授权及 actor/learner/view/partition/date/tamper/expiry/policy/timezone/revision/本地零点失效 | `parent-task-summary.spec.ts`、`parent-task-calendar-reader.spec.ts`、`parent-task-summary-http.spec.ts`、`parent-task-summary-http.smoke.ts`、`parent-learning-calendar-postgres.integration.spec.ts`、`learning-core-nest-assembly.spec.ts` | Sol 实跑：`历史本地连接示例 ISSUE63_DATABASE_URL=postgresql://daoer@127.0.0.1:55472/issue63` 集成 1/1 通过（同文件 #57 因变量缺失 skip）；#63 定向 91 项 90 pass/0 fail/1 无关 #57 skip，真实 HTTP smoke 1/1，tsc/build/prisma validate 通过。受限沙箱 `npm run test:ci` 为 755 项：747 pass、3 个 loopback EPERM、5 skip；沙箱外 loopback 3/3 通过。`pre-release-check --ci` 因干净 worktree 缺既有 `backend/reports/**` 教材夹具失败，非本票范围，不能视作全绿。 |
| TEST-TUTOR-001 | 学生只能读写自己的会话、消息、反馈和有权知识库 | `student-kb-access.spec.ts`、`student-v2-messages.spec.ts`、`student-v2-feedback.spec.ts` | 已覆盖 |
| TEST-TUTOR-002 | V1/V2 会话创建、列表、更名、删除的当前差异不被抽取意外改写 | `tutor-compatibility.spec.ts` 锁定默认创建和 V1 软删/V2 硬删；其余列表/更名由现有 V1/V2 spec 保护 | 已覆盖 |
| TEST-TUTOR-003 | V1 有消息后禁止切库，请求 KB 与会话 KB 不一致时返回稳定 409/errorCode | `student-kb-context-switch.spec.ts` | 已覆盖 |
| TEST-TUTOR-004 | 未选知识库时不用常识猜答；纯问候可本地回复 | `student-greeting.spec.ts`、`student-v2-messages.spec.ts` | 已覆盖 |
| TEST-TUTOR-005 | V2 在生成完整回答后，以一个事务保存用户/助手消息并更新计数 | `student-v2-messages.spec.ts` | 已覆盖 |
| TEST-TUTOR-006 | 回答保存结构化来源快照，来源文件访问受权限和完整性保护 | `source-citation.service.spec.ts`、`source-file-integrity.spec.ts`、`source-file-ticket.service.spec.ts` | 已覆盖 |
| TEST-TUTOR-007 | 指代式追问尽可能锁定上一条已展示的单一教材/章节 | `retrieval-textbook-history.spec.ts`、`student-v2-section-location.spec.ts` | 已覆盖 |
| TEST-TUTOR-008 | 主模型不可用时按明确规则降级，两次失败时返回可理解结果而非泄漏密钥/栈 | `student-v2-messages.spec.ts`、`llm-direct-answer-prompt.spec.ts` 部分覆盖 | 部分覆盖 |
| TEST-TUTOR-009 | V2 只能对 AI 回答反馈，同用户重复提交为 upsert，保留问题/答案/来源快照 | `student-v2-feedback.spec.ts` | 已覆盖 |
| TEST-TUTOR-010 | V1 SSE 与非流式的答案、来源、错误语义兼容 | `tutor-compatibility.spec.ts` 锁定问候、来源与缺失会话；`learning-unit-http-adapter.spec.ts` 锁定 LearningUnit 到 start/delta/done/error 帧、附件和中途失败；`student-v1-sse-gateway-pilot.spec.ts` 锁定持久化顺序 | 已覆盖 |
| TEST-TUTOR-011 | V1 附件类型、字段和上传后问答路径在 Tutor Adapter 下保持兼容 | `tutor-compatibility.spec.ts` + `learning-unit-http-adapter.spec.ts` 覆盖解析、存储和 HTTP 转发 | 已覆盖 |
| TEST-TUTOR-012 | 同一套 Tutor 内核分别经 V1/V2 Adapter 后，对外路由、字段、状态码、删除与持久化语义不变 | `learning-unit-interface.spec.ts`、`learning-unit-http-adapter.spec.ts`、`tutor-compatibility.spec.ts`、`student-v1-sse-gateway-pilot.spec.ts` 已覆盖 V1/V2 当前公开路径、V1 SSE 与差异语义 | 已覆盖 |
| TEST-TUTOR-013 | 学生 AI 教练构建模式仅由一个 parser 决定，缺失/非法回退双入口；V1 主导航、今日任务/自主课时/错题/学习建议只把 canonical hint 交给 V1，V2 深链接仍可用且返回 V1 时不携带 session | `frontend/test/student-ai-entry.spec.mjs` | 本轮定向覆盖 |
| TEST-GOAL-SUGGESTION-001 | 普通 V1 学习意图的服务端授权候选在不丢失不可枚举 compatibility response 的前提下追加 `goalSuggestion`；无建议保持旧 JSON，普通 SSE 只在 terminal `done` 追加，V2 与 round stream 不进入该路径 | `goal-topic-matcher.spec.ts`、`learning-unit-http-adapter.spec.ts` | 本切片新增定向源码；按 #75 约束未实际运行 |
| TEST-CONTRACT-001 | `CONTRACT.md` 的路由/核心 Schema 能由机器校验，不只靠人工目测 | 当前仅有 DTO 和消费端代码 | 缺口 |
| TEST-AI-BOUNDARY-001 | 国内业务服务不新增模型提供商密钥、解密或直连路径 | `ai-boundary.spec.ts` 对照显式遗留清单扫描；`ai-gateway/verify.mjs` 覆盖网关凭据替换 | 已覆盖（遗留路径尚未迁出） |
| TEST-AI-GATEWAY-001 | V2 非流式与 V1 SSE Chat 可按业务 alias 走 Gateway，Port 不接受供应商凭据；Gateway 失败不回国内直连 | `chat-completion-port.spec.ts`、`student-v2-gateway-pilot.spec.ts`、`student-v1-sse-gateway-pilot.spec.ts` | 已覆盖（试点默认关闭） |
| TEST-AI-GATEWAY-002 | Embedding 只经 `EmbeddingPort` 发送 alias、文本、维度和用途；Gateway 替换凭据、固定维度并返回标准向量顺序；默认兼容 Provider 不自动切流 | `embedding-port.spec.ts`、`embedding.service.spec.ts`、`ai-gateway/verify.mjs` | 已覆盖（生产切流待部署配置） |
| TEST-AI-GATEWAY-004 | V1 错题 AI 分析按 alias 走 Gateway 时只传业务参数、不读取模型 Key；错题必须属于认证学生，未映射模型仅能经过一个私有兼容调用器 | `student-wrong-question-ai-analysis.spec.ts`、`ai-boundary.spec.ts` | 已覆盖（试点默认关闭） |
| TEST-AI-GATEWAY-005 | `TEACHBACK_AI_GATEWAY_ENABLED=false` 时费曼评估保持既有 LLM 路径；明确开启后只通过 `TeachbackEvaluator → ChatCompletionPort` 发送业务 alias 与评估消息，alias 缺失或网关失败不回退 legacy；模型不可用或无效输出不写伪完成证据。原始阐述/追问只留内部 Evidence，不进入 Outbox 或家长/教师投影；学生 HTTP Adapter 与 `LearningUnit.execute(explain_reasoning)` 使用同一命令 | `llm-teachback-evaluator.spec.ts`、`learning-cycle-teachback.spec.ts`、`learning-events-outbox.spec.ts`、`learning-unit-http-adapter.spec.ts` | 已覆盖（默认保持 legacy；启用需配置 `TEACHBACK_AI_GATEWAY_ENABLED` 与 alias） |
| TEST-SESSION-001 | Student V1 会话生命周期拥有归属、模型、知识库过滤与并发切库规则；Controller 直接委托深模块，StudentService 不再重持生命周期逻辑 | `student-kb-context-switch.spec.ts`、`tutor-compatibility.spec.ts` | 已覆盖 |
| TEST-DOCUMENT-VERSIONING-001 | #106 B1：版本私有表的唯一键/Restrict/同根 pointer/immutable guard；generation、idempotency/fingerprint、attempt token/stateVersion CAS 与 ready/failed 终态；artifact/retrieval 完整性和 pointer CAS；policy manifest 驱动的 generation-1 dry-run（零写入且 B1 apply 拒绝）；三条管理读 API 的权限、cursor/排序、字段白名单、同文档 ready-only compare 与 Nest 边界。旧导入入口、current pointer、generation 1 和课程 binding 均不得被 B1 激活 | `document-versioning.service.spec.ts`、`document-version-reader.spec.ts`、`document-versioning-backfill.spec.ts`、`document-versioning-http.spec.ts`、`document-versioning-nest-boundary.spec.ts`、`document-versioning-postgres.integration.spec.ts` | B1 专用定向资产；实跑证据和结果数字以本票实际验证记录为准，不能由本目录预填。 |
| TEST-DOCUMENT-VERSIONING-002 | #128 B2b：默认关闭的 online write cutover；上传/confirm/ZIP 只经 Cutover，KB/hash reservation 复用单 root、command/archive/member identity 各自 receipt；receipt/version/immutable source 原子 begin，过期 lease reclaim、late worker 拒绝、artifact 与终态双 CAS 回滚、重启续作且禁止裸 resume；opaque source 只经受控读取，versioned root 删除在任何文件/行删除前拒绝 | `document-version-write-cutover.spec.ts` | 专用真实 PostgreSQL 8/8 通过；migration deploy、tsc、backend build、Prisma validate 通过；默认关闭且无旧数据回填 |
| TEST-LEARNING-ASSET-001 | #49A：chat-only 私有 asset owner；唯一 ingress 移交、内容检测/限制、durable receipt/idempotency、canonical student/owner、单 usage、opaque transaction scope 与 revocation capability、撤权/intent 原子性、关键崩溃恢复、复合 owner FK/target trigger、worker SKIP LOCKED/lease takeover、Nest 生命周期；paper/#107/HTTP 零依赖 | `learning-asset-owner.spec.ts`、`learning-asset-prisma-lifecycle.spec.ts` | 专用真实 PostgreSQL + 真实文件系统 5/5 通过，含 final rename→DB commit 前、intent commit→blob 删除前的 child-process 恢复；tsc/build/Prisma validate 通过。#49B 合并前不表述为聊天附件已上线 |
| TEST-COURSE-CONTENT-BINDING-001 | #108：管理员只把有效 course 的 lesson 显式绑定到 ready 同源 version/outline/section；DB permanent/active unique、Restrict 与 archived trigger；同键串行重放、显式替代/退役保留历史；知识点严格 CAS 重绑不改历史；HTTP stable refs/trace/白名单；dry-run 只读、续跑和脱敏分类 | `course-content-binding.service.spec.ts`、`course-content-binding-http.spec.ts`、`course-content-binding-postgres.integration.spec.ts`、`course-content-binding-audit.spec.ts` | runtime/HTTP 6/6、真实 PostgreSQL 3/3 通过；Prisma validate/generate、tsc、backend build 通过；不含教师发布范围或管理前端 |
| TEST-TEACHER-ASSIGNABLE-CONTENT-001 | #109：教师范围读取必须先授权，再按 off/shadow/enabled 与 allowlist 读取 active binding + ready version + 同项目 class/course/KB 交集；稳定 keyset、搜索、过期/跨范围 cursor、字段白名单、直属 lesson 知识点与无 N+1 | `content-catalog-interface.spec.ts`、`teacher-assignable-learning-scope-http-adapter.spec.ts` | 核心/Source/HTTP 定向 13/13 通过；tsc、backend build、Prisma validate 通过。无 Schema/migration、无前端、无任务发布写入 |
| TEST-EVIDENCE-001 | 未来受信任 Module 只通过 v1 Interface 写入和查询类型化学习事实 | `learning-evidence-interface.spec.ts` 的 In-memory/Prisma Adapter 场景 | 已覆盖 |
| TEST-EVIDENCE-002 | 同一幂等键的相同事实不重复，不同事实返回稳定冲突；并发由数据库唯一约束兜底 | `learning-evidence-interface.spec.ts` + `learning_evidence_records_idempotency_key_key` migration | 已覆盖 |
| TEST-EVIDENCE-003 | V2 LearningUnit Ask 在同一消息事务写入 `tutor_answered`，外部 HTTP 兼容形状不新增字段 | `learning-evidence-ask.spec.ts`、`learning-unit-http-adapter.spec.ts` | 已覆盖 |
| TEST-STATE-OWNERSHIP-001 | `StudyRecord`、错题、任务、学习事实/事件、洞察、亲子关系与教师任务等共享学习状态只能由 Learning Core 及一个字段受限的学生旧掌握兼容 Adapter 写入；角色 Module 不得新增第二写入者 | `learning-state-writer-boundary.spec.ts` | 已覆盖 |
| TEST-INTERVENTION-002 | 教师经授权班级工作清单发现问题后，只通过 `Intervention.dispatch` / `progress` 向全班、投影筛选组或个人发布任务；目标学生必须属于当前授权 roster，批次重放不重复建任务，每人有独立任务和 LearningEvidence。回收结果由后端直接给出完成率、稳定未完成学生引用和完成效果证据；tracer 覆盖发现→发布→学生 `complete_task`→回收 | `teacher-task-interface.spec.ts`、`teacher-learning-projection-http-adapter.spec.ts`、`learning-evidence-task-completion.spec.ts` | 已覆盖 |
| TEST-TEACHER-TASK-WORKLIST-V2-001 | V2 班级任务批次读取先证明当前班主任班级授权；固定 target 分母、完整度、bucket、分页 fence/cursor 与 V1 兼容字段互相隔离，默认关闭且不输出 learner/evidence refs；shadow 不改变 V1 对外结果 | `teacher-task-interface.spec.ts`、`prisma-teacher-task-store.spec.ts`、`teacher-task-batch-worklist-postgres.integration.spec.ts`、`teacher-learning-projection-http-adapter.spec.ts` | 定向覆盖；真实 PostgreSQL 需 `ISSUE43_DATABASE_URL` |
| TEST-TEACHER-TASK-SNAPSHOT-AUDIT-001 | 只读 display snapshot 审计严格验证 cursor/batch/checkpoint/resume，按 present/missing/unprovable/invalid 输出并以 0600 原子 checkpoint 续跑 | `audit-teacher-task-display-snapshots.spec.ts` | 定向覆盖；不写业务表 |
| TEST-RETEST-001 | 只有系统绑定的第 3—7 天间隔复测，且可追溯同轮、同课时、3 道不重复微测 3/3、满分费曼阐述和完整知识点集时，再次 3/3 才形成 `stable_mastery`；读题同样只从该 cycle 投影恰好三题，Prisma select 和前端解码均不得泄漏答案/解析；复测状态/证据原子且任务完成仍由 Intervention 单一拥有 | `learning-cycle-teachback.spec.ts`、`learning-cycle-spaced-retest.spec.ts`、`learning-evidence-spaced-retest.spec.ts`、`spaced-retest-question-reader.spec.ts`、`learning-unit-http-adapter.spec.ts`、前端 `task-completion-entry.spec.mjs` | 已覆盖 |
| TEST-CORRECTION-001 | 错题订正只经 LearningUnit；错题状态、复盘记录与证据同事务，重放/冲突稳定；列表/订正 HTTP 暴露 `resolved` 并保留旧字段兼容，旧掌握位不能覆盖订正事实 | `learning-cycle-correction.spec.ts`、`learning-evidence-correction.spec.ts`、`learning-unit-http-adapter.spec.ts`、`wrong-question-list-status.spec.ts`、前端 `wrong-question-correction-status.spec.mjs` | 已覆盖 |
| TEST-CORRECTION-002 | 未来 Module 通过根 v1 的 WrongQuestionBook 读取稳定引用；仅合法学生本人可读，依赖异常、畸形引用/ISO 时间/计数/状态失败关闭，Prisma 窄 Store 不使用 `any`；旧掌握位只存在学生角色私有兼容 Adapter，旧手工写入只能校验本人并修改 `isMastered` / `masteredAt`，不能覆盖 `resolved`，路由/字段兼容且不再调用 StudentService | `wrong-question-book-interface.spec.ts`、`wrong-question-list-status.spec.ts`、`wrong-question-book-http-adapter.spec.ts`、`student-wrong-question-legacy-mastery.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` | 已覆盖 |
| TEST-PAPER-001 | 学生本人和授权教师共用同一试卷 intake/确认状态；未确认 OCR 候选不是学习事实，确认并发只形成一组微测/错题/证据。原始 PDF/JPEG/PNG/WebP 只发送到精确的本机 `http://localhost:3090/ocr`，禁止重定向、目录逃逸和符号链接，Paper 流在 OCR 进程再次执行 MIME/魔数与 10MB 门禁，完成或失败后清理 | `paper-assessment-interface.spec.ts`、`paper-assessment-http-adapter.spec.ts`、`paper-assessment-ocr-adapter.spec.ts`、`paper-assessment-prisma-store.spec.ts`、`ocr-service/test/image-upload.test.js`、`ocr-service/test/health.test.js`、`learning-evidence-micro-assessment.spec.ts` | 已覆盖 |
| TEST-PAPER-BATCH-RESULT-001 | #95 教师批次结果投影在整卷模式先验证 class/course/binding 后才读 roster；capture 后精确复核 roster/access decision 与 snapshot token。只有 receipt 对应同 learner、同 `reviewed_whole_paper` source、状态已完成的 `paper_assessment_submitted` Evidence 才计 finalized；`unavailable` 与 `failed` 保持不同的安全计数，且公开 DTO 不泄露成员、child、Evidence、评分或题目。 | `paper-assessment-batch-result-reader.spec.ts`、`paper-assessment-batch-result-snapshot-source.spec.ts`、`teacher-paper-batch-result-projection.spec.ts`、`paper-assessment-batch-result-nest.spec.ts` | 本轮定向覆盖 |
| TEST-REVIEWED-WHOLE-PAPER-READ-001 | #110 教师整卷草稿读取只由原 operator 且当前班级/学生/课程/binding 授权通过时可见；返回安全白名单投影，不泄露 owner、scope、asset、hash、OCR 原始数据或题库快照；失权统一失败关闭 | `reviewed-whole-paper-authorized-reader.spec.ts`、`paper-assessment-http-adapter.spec.ts` | 本轮定向覆盖 |
| TEST-REVIEWED-WHOLE-PAPER-SNAPSHOT-001 | #110 整卷题目只由独立 QuestionSupply owner 对已持久化题面/学生作答和当前教师范围做同课时、唯一、已审核的精确匹配；私有快照固定题目/版本/content+answer-rule hash，HTTP 不含正确答案或快照。歧义、未匹配和范围异常不猜测，保持 `score_only`；匹配答错才派生 `follow_up`。 | `reviewed-whole-paper-question-snapshot.spec.ts`、`question-supply-interface.spec.ts` | 本轮定向覆盖 |
| TEST-REVIEWED-WHOLE-PAPER-PUBLISH-001 | #110 仅完整不可变 revision 可转 `ready_to_confirm`；原 operator 在当前授权有效时才可确认或放弃。前端只按服务端状态显示操作，二次确认后调用白名单 HTTP 并重新读取，不乐观切换状态。 | `reviewed-whole-paper-store.spec.ts`、`paper-assessment-http-adapter.spec.ts`、`teacher-paper-assessment-navigation.spec.mjs` | 本轮定向覆盖 |
| TEST-JOURNEY-001 | 未来 Module 只通过根 v1 的 `LearnerCourseJourney.read` 读取本人课程列表/课程/课时；直接与班级项目授权、Prisma 多表拼装、进度和跨章导航隐藏在 Reader；越权详情与畸形依赖结果失败关闭；三条旧 HTTP 路由和数字 ID/`isFree` JSON 保持兼容 | `learner-course-journey-interface.spec.ts`、`learner-course-journey-prisma.spec.ts`、`learner-course-journey-http-adapter.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` | 已覆盖 |
| TEST-ROUND-001 | AI 教练轮次只由 LearningUnit 拥有：默认关闭在 owner/DB 前 404，preview 零写入且本人课时只映射一个正式知识点；开始/暂停/恢复按目标/round version 与同键 receipt 收敛，单 learner 至多一个 active，切换以服务端 `confirm_switch` ref/version 显式确认；#77 task preview/start 当前只接受 due `spaced_retest` 的 `daily-task` stable ref，复用原 cycle 固定三题，普通微测同键 receipt 必须落回普通 replay；完成绑定精确重验 cycle/schedule/effect/lesson/KP/correlation 并在每一步重算 content/catalog goalVersion。教师任务在学生确认或学习闭环 proof owner 落地前必须 `invalid_state`，不可由目标推断完成。#73 的 fixed-three 微测/阐述先持久 claim，pending 时不得 pause/resume/restart/switch，客户端不传题目或阐述绑定，阐述走 immutable snapshot 而不读实时题目；已持久化 round/receipt replay 的绑定课时来源缺失为 `not_found`、撤权为通用 `forbidden`、教材/目录/知识点或资格版本失效为 `invalid_state`，均含 `return_to_lesson`。 | `learning-round-interface.spec.ts`、`prisma-learning-round-task-source-resolver.spec.ts`、`learning-round-owner-contract.spec.ts`、`learner-course-journey-prisma.spec.ts`、`learning-round-prisma.spec.ts`、`learning-round-postgres.integration.spec.ts`（仅显式 `TEST_DATABASE_URL` 的专用本机 issue70 库）、`learning-round-http-adapter.spec.ts`、`learning-round-http.smoke.ts`、`learner-course-journey-interface.spec.ts`、`learning-core-nest-assembly.spec.ts`、`active-role.guard.spec.ts`、前端 `learning-round.spec.mjs`、`learning-round-browser.integration.spec.mjs` | #77 定向 source/replay/causality 由上列两个后端 spec 覆盖；真实 PostgreSQL 路径仍仅在显式 `TEST_DATABASE_URL` 下运行。 |
| TEST-TARGETED-PRACTICE-001 | 五题强化只凭当前学生与 canonical daily-task 恢复同一 selection 的首五题/后三题；严格重验 plan owner、sibling、Evidence source/因果与第 3—7 天窗口，安全投影不含 grades/答案/ORM ID；中断重放继续调度或任务完成收口，opaque source revision 随持久事实变化。学生 GET/POST 只接受窄 task/answers 契约，拒绝身份伪造、业务字段、重复题、空白或超长答案，并固定 `private, no-store` 与稳定错误映射。前端只从已提交的 daily-task 进入，严格解码阶段/题量/来源版本，路由切换清除旧任务，等待复测不重复提交，幂等键稳定且不超过 HTTP 上限 | `reinforcement-cycle-recovery.spec.ts`、`reinforcement-cycle-handler.spec.ts`、`reinforcement-recheck-handler.spec.ts`、`learning-round-http-adapter.spec.ts`、前端 `learning-answer-workspace.spec.mjs`、`learning-plan.spec.mjs`、`task-completion-entry.spec.mjs` | 本轮定向覆盖 |
| TEST-PROGRESS-001 | 未来 Module 只通过根 v1 的 `LearnerCourseProgress.complete` 完成课时；核心反查课程并统一直接/活跃班级项目授权，同学生/课时并发串行，`StudyRecord`、`lesson_completed` 与 Outbox 同事务；同键同输入允许新追踪上下文重放且不二次写，同键不同输入冲突；越权隐藏、内部畸形进度失败关闭；旧 `study-records` JSON 和 0 分钟默认值保持兼容 | `learner-course-progress-interface.spec.ts`、`learner-course-progress-prisma.spec.ts`、`learner-course-progress-http-adapter.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` | 已覆盖 |
| TEST-REFERENCE-001 | Learning Core 所有数字稳定引用只接受 canonical 安全正整数；LearningUnit/Intervention 在依赖调用前拒绝前导零、正号、科学计数法、超安全整数和错前缀；LearningEvidence、ContentSupply 与 LearningUnit 的两类 Adapter 对输入/输出保持一致，畸形依赖或持久化结果不泄漏到公开结果；parser 保持纯且仅在核心内部，不扩张根 `backend/src/learning-core/public/v1` | `learning-core-reference-policy.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-unit-interface.spec.ts` | 已覆盖 |
| TEST-CONTENT-001 | 未来 Module 只通过 v1 Interface 获取稳定内容、来源和修订引用，不接触 ORM/解析/向量/文件路径字段 | `content-supply-interface.spec.ts` 的 In-memory/Prisma Adapter 与纯度检查 | 已覆盖 |
| TEST-CONTENT-002 | 未就绪、无权、处理失败和无效显式来源范围具有稳定且默认拒绝的结果；家长/教师不能因数字 ID 与学生重合而继承学生项目/班级教材绑定，显式用户/角色授权仍有效 | `content-supply-interface.spec.ts` | 已覆盖 |
| TEST-CONTENT-003 | V2 LearningUnit 的 semantic、outline、section-location Ask 只经 ContentSupply 完成授权、就绪、检索模式和来源解析；缺失供给模块时失败关闭，document 级稳定来源经 HTTP 兼容为旧 `chunkId: 0` | `content-supply-ask.spec.ts`、`learning-unit-http-adapter.spec.ts` | 已覆盖 |
| TEST-QUESTION-SUPPLY-001 | 仅完整审核的客观题可进入固定选择；库存不足、非法引用和幂等冲突失败关闭；公开快照不含答案/解析，审核版本与收据不可覆盖 | `question-supply-interface.spec.ts`、`learning-core-public-interface.spec.ts`、Prisma validate、backend build | 已覆盖（未实跑 PostgreSQL） |
| TEST-QUESTION-AUTHORING-001 | 教师仅在当前 class/binding/course/lesson/主要知识点范围内，把自己的 `manual` 已发布未关联题一次性关联为 `published_ready`；命令锁定并写前重验授权事实、所有权与 placement CAS，撤权/退役先提交必须失败关闭，未关联题始终不进入安全选题。已发布题只能复制为独立无 placement 的新草稿；停用以 contentVersion CAS 软迁移为 `retired`，保留原题、选择、作答、错题和证据历史，且不再进入新选择。课程旧重生成器只删除标记为 `generated` 且未进入 authoring 的题，绝不触及手工发布题。 | `question-authoring-guard.spec.ts`、`question-authoring-scope.spec.ts`、`question-authoring-copy-retire-store.spec.ts`、`courses-admin-question-regeneration.spec.ts`、`teacher-question-authoring-http-adapter.spec.ts`、`teacher-question-authoring.spec.mjs` | 本轮定向覆盖；复制与停用已实现。 |
| TEST-ACCESS-001 | 学生本人、已绑定家长和有效任课教师经同一 Interface 获得不同投影范围；班主任授权班级包含零学生班级；伪造角色、禁用账号/班级、无 head_teacher、未绑定和未特授管理员默认拒绝 | `learning-access-interface.spec.ts`、`learning-access-prisma.spec.ts`、`learning-core-public-interface.spec.ts` | #105 定向核心测试 31/31 通过；班级授权使用单次 ClassTeacher 查询同步复核 actor 与班级范围，无逐班 N+1 |
| TEST-ACCESS-002 | 授权班级只审计去重稳定排序后的 classRefs；canonical 非法输入持久 invalid_input，无法 canonicalize 时仅受控进程日志；forbidden、invalid_state、dependency_failure 均记录空 classRefs，关系或审计存储故障不返回无审计 allow | `learning-access-interface.spec.ts`、`learning-access-prisma.spec.ts`、`teacher-learning-projection-http-adapter.spec.ts` | #105 含 HTTP Adapter 定向测试 43/43 与后端 build 通过；固定运维事件日志不含 actor、请求或班级原值，非法输入/依赖故障 HTTP 分别为 invalid_command/400、dependency_unavailable/503；未运行全量 |
| TEST-AUTH-ROLE-001 | 登录、刷新和角色切换只签发绑定服务端确认 `activeRole` 的双 Token；每请求复核角色，权限不跨角色；全部学生/家长 Controller 缺少或错配 activeRole 时失败关闭 | `auth-active-role.spec.ts`、`active-role.guard.spec.ts`、前端 `auth-active-role-session.spec.mjs` | 已覆盖 |
| TEST-SELF-ACCOUNT-001 | IdentitySelfAccount 的两个写边界接收 `unknown` 且只在 Module 内 exact-record 解码；学生读取固定输出安全 account/enrollment 版本、能力和 `grade:<id>` 引用，失效年级不回退；含目标账号引用在 HTTP 边界零调用；资料差异/no-op、改密、角色撤销、有限锁等待和成功/拒绝 AuditLog schema 不泄露字段值 | `identity-self-account.spec.ts`、`student-self-account.controller.spec.ts`、`identity-self-account-postgres.integration.spec.ts`、`parent-self-account-http.spec.ts`、`users-role-lock-order.spec.ts` | 既有 #59 定向 28/28；本轮追加学生投影 available/inactive-grade 与 `Cache-Control: private, no-store` 聚焦验证。前端消费与交互仍另票 #123 |
| TEST-ACCESS-003 | 同 ID 双角色家长只以 `shared_self` 读取本人 guardian_summary，完全不查询 ParentChild；独立家长以 `guardian_binding` 保留多孩，公开清单携带 accessMode | `learning-access-interface.spec.ts`、`learning-access-prisma.spec.ts`、`family-learning-intervention-http.spec.ts` | 已覆盖 |
| TEST-ACCESS-004 | 家长关系管理只列双方启用的 active 绑定，`shared_self` 无解绑目标；解绑 receipt-first、关系版本 CAS、同键重放/异键冲突并立即撤销兼容投影；HTTP 严格拒绝 query/body/非法引用；只读审计验证 state/event 连续性、标签、receipt、兼容投影与 migration baseline | `guardian-relation-interface.spec.ts`、`parent-guardian-relation-management-http-adapter.spec.ts`、`guardian-relation-lifecycle-audit-postgres.integration.spec.ts` | #55 定向核心/HTTP/Nest 45/45、guardian family 5/5；真实 PostgreSQL 审计夹具 3/3 且审计前后四表计数不变；tsc/build/Prisma validate 通过 |
| TEST-PROJECTION-001 | 学生、家长、教师读取同一 Insight 时只获得授权 scope；家长不见单证据计数/evidenceRefs，范围不可证失败关闭 | `learning-projection-interface.spec.ts`、`learning-projection-prisma.spec.ts`、`learning-core-public-interface.spec.ts` | 已覆盖 |
| TEST-PROJECTION-002 | 学生角色 HTTP Adapter 只能用认证学生读取本人画像，非学生不进入 Projection，并保留追踪上下文、投影结果和稳定错误 | `learning-projection-http-adapter.spec.ts` | 已覆盖 |
| TEST-PROJECTION-003 | 家长角色 HTTP Adapter 只把认证家长与正整数孩子引用交给授权 Projection，非家长不进入 Projection | `parent-learning-projection-http-adapter.spec.ts` | 已覆盖（家长 overview/页面待续） |
| TEST-PROJECTION-004 | 学生/家长/教师投影 Adapter 的全部 Learning Core import 严格只能是根 `backend/src/learning-core/public/v1`，并只共用外层 HTTP 转换 | `learning-core-public-interface.spec.ts` 静态依赖边界 | 已覆盖 |
| TEST-PROJECTION-005 | 教师角色 HTTP Adapter 只把认证教师与正整数学生引用交给授权 Projection，非教师不进入 Projection；真实 HTTP 证明三端 JWT、路由、全局响应序列化和 Nest 组装 | `teacher-learning-projection-http-adapter.spec.ts`、`learning-projection-http.smoke.ts`；`AppModule` application context 真实组装 | 已覆盖（HTTP 烟测需允许本机回环端口；教师单生学情页已接入，班级工作清单待续） |
| TEST-PROJECTION-006 | 学生首页、学习分析页和教师单生学情页只把授权投影的稳定阶段码归纳为可展示摘要；数据不足不生成结论，投影落后显式标记更新中；可选画像迟缓/失败不阻塞学生主数据，独立刷新和重试时旧响应不覆盖新结果；三角色 HTTP 路径和解包共用一个 Interface，三页共用同一展示形状 | `frontend/test/learning-insight-summary.spec.mjs`；`LearningInsightHttpAdapter`、`createLearningInsightPageResource`、`LearningInsightCard` | 已覆盖（两个学生页面 + 教师单生学情页） |
| TEST-PROJECTION-007 | 学生 Dashboard 只经 `LearningProjection.read({ view: 'learner_dashboard' })` 获取本人活跃度/进度/待订正聚合；伪造 learner 拒绝，待订正只依赖 canonical `wrongCount > 0`，不读旧 `isMastered` | `learner-dashboard-projection.spec.ts`、后端/前端构建 | 已覆盖 |
| TEST-PROJECTION-008 | 学生学习分析只经 `LearningProjection.read({ view: 'learner_study_analysis' })` 获取本人学习时长、趋势、课程进度与待订正聚合；Controller 只解包兼容 JSON，待订正不读旧 `isMastered` | `learner-dashboard-projection.spec.ts`、后端/前端构建 | 已覆盖 |
| TEST-PROJECTION-009 | 学生智能练习与专项突破只经 `LearningProjection.read({ view: 'learner_practice', kind })` 获取历史练习聚合；Controller 保持旧数组 JSON，报告推荐复用同一投影；正确率不表达掌握阶段 | `learner-dashboard-projection.spec.ts`、后端构建 | 已覆盖 |
| TEST-PROJECTION-010 | 学生同步练习只经 `LearningProjection.read({ view: 'learner_sync_practice' })` 获取有效项目授权、课程目录、题量与练习聚合；Controller 保持旧数组 JSON，最近练习取最新记录 | `learner-dashboard-projection.spec.ts`、后端构建 | 已覆盖 |
| TEST-PERIODIC-SUMMARY-001 | 阶段总结以单事务写 Summary、三份 audience snapshot、completed job 与 Outbox；无订阅事件停放并在首个订阅后恢复 | `periodic-learning-summary-interface.spec.ts`、`periodic-learning-summary-job.spec.ts`、`periodic-learning-summary-prisma.spec.ts`、`periodic-learning-summary-events.spec.ts`、`periodic-learning-summary-nest.spec.ts` | 当前仅内存/Prisma mock 定向；未做真实 PostgreSQL |
| TEST-PERIODIC-SUMMARY-002 | `periodic_learning_summary.read` 只允许当前本人/亲子/教学关系，并由 Projection 历史、详情、revision 仅返回角色不可变快照；学生五路 Adapter 不复用旧 report | `periodic-learning-summary-red-contract.spec.ts`、Access/Projection 定向测试、后端构建 | Access 已定向；真实 HTTP 回环未实跑 |
| TEST-PLAN-001 | 「今天学什么」只由 `LearningPlan.read` / `dispatch` 决定：固定优先级、学生本地日期、main/optional 结构和家庭约定生命周期不进入角色 Adapter；计划项物化只经 Intervention 窄命令，任务状态仍由 Intervention 独占；`StudentPlanChoice` 只快照当前授权候选的严格领域 action，按 learner+本地日事务锁收敛幂等/并发，物化 task 后消费且不再回流；家长候选/约定先经 LearningAccess 授权；Dashboard 投影不再携带 `todayPlan` | `learning-plan-interface.spec.ts`、`learning-plan-prisma.spec.ts`、`learning-plan-materialization.spec.ts`、`family-agreement.spec.ts`、`learning-plan-http-adapter.spec.ts`、`learner-dashboard-projection.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts`、前端 `learning-plan.spec.mjs`、`task-completion-entry.spec.mjs` | 已覆盖 |
| TEST-CALENDAR-001 | Learning Core 内部 calendar policy 严格校验 Gregorian 本地日期与 IANA 时区；含首含尾 range 按各本地零点转半开 UTC，DST 23/25 小时与整日跳过均不按固定 24 小时或静默归一化；生产 Shanghai，`range()` DTO、错误映射、Plan/In-memory 委托和根 token/Nest 注入均保持窄接口 | `learning-calendar-policy.spec.ts`、`learning-plan-interface.spec.ts`、`parent-task-summary.spec.ts`、`prisma-learning-task-scheduler.spec.ts`、`teacher-task-interface.spec.ts`、`learning-cycle-teachback.spec.ts`、`learning-plan-materialization.spec.ts`、`learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` | 已覆盖 |
| TEST-GUARDIAN-FAMILY-AGREEMENT-001 | 家长约定状态先经 `family_agreement.read` 授权，结果只含脱敏白名单；终态状态时间、90 个业务本地自然日、改期双时间、稳定排序、签名 snapshotRef+position cursor、逐页重新授权、TTL/越界/撤权和依赖未就绪均失败关闭。首次页在 PostgreSQL REPEATABLE READ 中原子建立私有 TTL snapshot，续页只按 ordinal 读取且不受并发约定变更影响 | `guardian-family-agreement.spec.ts`、`guardian-family-agreement-prisma.spec.ts`、`guardian-family-agreement-postgres.integration.spec.ts`、`learning-plan-http-adapter.spec.ts`、前端 `learning-plan.spec.mjs` | 已覆盖：公共/HTTP/前端与专用本机 `/issue65` PostgreSQL 的 migration 后实跑；该集在无 `TEST_DATABASE_URL` 的普通环境有意 skip，发布前须按回归命令重跑。Sol 以授权 API fixture 驱动 Chromium 实测 1440×1000 与 390×844：四态、改期原/新时间和失效后另行发起提示均可见，body/约定区横向 overflow=0，console/page error=0；证据位于 `历史本机临时证据目录 /private/tmp/issue65-visual/（当前工作树不提供）`，不以既有 #19 截图替代。 |

## 2026-08-23 P0 实跑基线

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 仓库安全 | `bash scripts/repository-safety-check.sh` | 通过 |
| Prisma Client | `cd backend && npx prisma generate` | 通过 |
| 后端全量 | `cd backend && npm test` | 294/294 通过 |
| RAG 质量特征 | `cd backend && npm run test:rag-quality` | 9/9 通过 |
| RAG 质量配置 | `cd backend && npm run rag:quality -- --dry-run` | 6 个 case 通过 |
| 后端构建 | `cd backend && npm run build` | 通过 |
| 前端测试 | `cd frontend && npm test` | 10/10 通过 |
| 前端构建 | `cd frontend && npm run build` | 通过；保留大 chunk/Sass 告警 |
| OCR | `cd ocr-service && npm test` | 8/8 通过 |
| AI 网关原型 | `cd prototypes/ai-gateway-prototype && npm test` | health、未授权、普通/流式转发、提供商凭据替换全通过 |

说明：后端、OCR 和网关的本地 HTTP 绑定在受限沙箱中会返回 `EPERM`；已在允许本地端口的执行环境中重跑并通过，不记为代码失败。本次未执行 `--live` 真实下游/生产验收。

## 2026-08-24 P1-A 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| LearningUnit Interface / Adapter | `learning-unit-interface.spec.ts`、`learning-unit-http-adapter.spec.ts`、`tutor-compatibility.spec.ts` | 纯 Interface、内存 Adapter、V1/V2 兼容 Adapter 和非流式 HTTP 转换通过 |
| 后端全量 | `cd backend && npm test` | 307/307 通过；其中 `proxy-fetch` 因受限沙箱无法监听回环端口，已在允许本地端口的执行环境单独复测通过 |
| Nest 组装 | 启动 `AppModule` application context 并解析 `LEARNING_UNIT` | 通过 |
| 后端构建 | `cd backend && npm run build` | 通过 |

## 2026-08-24 P1-B 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| V1 SSE 错误兼容 | `tutor-compatibility.spec.ts`、`learning-unit-http-adapter.spec.ts` | 缺失会话与 409 业务异常的 `event: error` 形状和稳定 `errorCode` 通过 |
| AI 边界防回归 | `cd backend && node --test --require ts-node/register test/ai-boundary.spec.ts` | 现有 12 个直连/凭据遗留文件已显式冻结；新增信号会失败 |
| AI Gateway Chat | `cd prototypes/ai-gateway-prototype && npm test` | alias allowlist、默认别名、fallback、上游拒绝、超时、流式及凭据替换通过 |
| 后端全量 / 构建 | `cd backend && npm test && npm run build` | 310/310 通过；构建通过 |

## 2026-08-24 P1-C 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| ChatCompletionPort / V2 试点 | `chat-completion-port.spec.ts`、`student-v2-gateway-pilot.spec.ts`、LearningUnit/V2 定向回归 | HTTP + In-memory Adapter、默认关闭、alias 映射、不读取加密 Key、不回国内直连与原子持久化通过 |
| AI 边界 | `cd backend && node --test --require ts-node/register test/ai-boundary.spec.ts` | 通过；未新增供应商凭据、解密或直连信号 |
| 后端全量 | `cd backend && node --test --test-reporter=dot --require ts-node/register test/*.spec.ts` | 318/318 通过；沙箱内唯一 `proxyFetch` 回环端口 `EPERM` 已在允许端口的环境复测通过 |
| RAG 质量特征 | `cd backend && npm run test:rag-quality` | 9/9 通过 |
| Nest 组装 / 构建 | application context 解析 `CHAT_COMPLETION_PORT`；`cd backend && npm run build` | 通过 |
| AI Gateway Chat | `cd prototypes/ai-gateway-prototype && npm test` | 9 项契约通过；首次沙箱 `EPERM` 后在允许回环端口的环境复测通过 |
| 仓库安全 | `bash scripts/repository-safety-check.sh` | 通过 |

## 2026-08-24 P1-D 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| LearningUnit V1 SSE | `learning-unit-interface.spec.ts`、`learning-unit-http-adapter.spec.ts`、`tutor-compatibility.spec.ts` | 未来 Module 直接消费 Interface、SSE 帧/来源/附件/错误兼容通过 |
| V1 SSE Gateway 试点 | `chat-completion-port.spec.ts`、`student-v1-sse-gateway-pilot.spec.ts` | 流式 alias、稳定错误、不读取加密 Key、不回国内直连、助手持久化后 completed 通过 |
| AI 边界 / 后端构建 | `ai-boundary.spec.ts`；`cd backend && npm run build` | 通过 |
| 后端全量 | `cd backend && node --test --test-reporter=dot --require ts-node/register test/*.spec.ts` | 326/326 通过；本机回环端口项在允许端口的环境执行 |
| Nest 组装 / 仓库安全 | application context 解析 `LEARNING_UNIT`、V1/V2 Gateway routing 与 `CHAT_COMPLETION_PORT`；`bash scripts/repository-safety-check.sh` | 通过 |

## P1 剩余切流条件

- V1 SSE 已切入 `LearningUnit.stream`，Express 只留在 Controller 协议转换层；但底层 Tutor 状态仍由 Student V1 兼容实现持有。
- V1 SSE 与 V2 非流式已定义 `AiModel provider:modelCode` 到网关 alias 的默认关闭映射；正式灰度前仍需生产 URL、独立网关鉴权、alias 配置和发布审批。Embedding 契约与 `URL /v1/embeddings` 仍未实现。
- 任何 TEST-ID 状态变更都必须附上可重跑的文件或命令。

## 2026-08-24 P2-A 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| LearningEvidence Interface / Adapter | `learning-evidence-interface.spec.ts` | 未来 Module、In-memory/Prisma Adapter、duplicate/conflict 和查询语义通过 |
| V2 Ask 事务接入 | `learning-evidence-ask.spec.ts` + LearningUnit/V2 HTTP 定向回归 | 消息、会话计数和 `tutor_answered` 事实同事务；HTTP 兼容形状不变 |
| Prisma migration | `npx prisma validate && npx prisma generate` | 新增表 Schema 与客户端生成通过；未操作生产数据库 |
| 后端全量 / 构建 | `node --test --test-reporter=dot --require ts-node/register test/*.spec.ts`；`npm run build` | 331/331 通过；构建通过 |

P2-A 首批只迁入 V2 Ask 事实；后续已追加 V1 Ask、微测、费曼阐述、错题订正和变式题。旧 `submitPractice` 旁路已收口，任务和其他旧进度写入仍是后续范围。

## 2026-08-25 P2-B 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| ContentSupply Interface / Adapter | `content-supply-interface.spec.ts` | 未来 Module、In-memory/Prisma Adapter、稳定引用、稳定失败态、空范围拒绝、角色隔离的内容授权与公开类型纯度通过 |
| ContentSupply 核心组装 | `learning-core-nest-assembly.spec.ts`、`learning-core-public-interface.spec.ts` | 独立未来 Nest Module 只导入 `LearningCoreNestModule` 即能注入 `CONTENT_SUPPLY`；RagModule 不依赖 AppModule 装配顺序 |
| 学生教材目录、canonical 目录绑定与来源预览最小切片 | `outline-chunk-binding.spec.ts`、`content-catalog-interface.spec.ts`、`student-learning-material-catalog-http.spec.ts` | 目录绑定在事务前拒绝畸形 revision，只写 canonical document/revision ref 与目录白名单并清除被重写 chunk 的旧来源字段；对每个 ready 教材复核 ContentAccess，目录仅返回稳定引用与白名单展示字段；来源预览仅按 document/chunk/revision 返回有界解析文本并在返回前重验授权与版本；HTTP 绑定 active student、拒绝 query/body/ticket/非学生且设置 private no-store |
| V2 三种 Ask 接入 | `content-supply-ask.spec.ts`、`learning-unit-http-adapter.spec.ts` + LearningUnit/V2 定向回归 | 调用方不绕过授权、就绪、检索模式或来源组装；ready/not_ready/not_accessible/failed、document 级 outline 来源与旧响应兼容 |
| 后端全量 / 构建 | `npm test`；沙箱外 `node --test --require ts-node/register test/proxy-fetch.spec.ts`；`npm run build` | 全量 499 项：497 项沙箱内通过，2 项回环端口测试沙箱外 2/2 通过；构建通过 |

P2-B 已迁入 V2 semantic、outline、section-location Ask 的读取链。原始教材查询、V1 Ask 和导入编排仍是兼容范围。

## 2026-08-24 P3 微测—订正—变式题闭环实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| Interface 级完整闭环 | `learning-cycle-micro-assessment.spec.ts`、`learning-cycle-correction.spec.ts` | 2/3 微测返回错题引用，经订正选出确定性变式题，变式题通过后回到新一轮微测；错误分支返回稳定重试动作 |
| 试卷评测公共闭环 | `paper-assessment-interface.spec.ts`、`paper-assessment-http-adapter.spec.ts` | 学生 OCR 只创建 confirmation-required intake、教师需授权、确认后复用微测 Evidence 且同键重放不重复；双 HTTP 入口只构造同一公共命令 |
| 微测事务/幂等 | `learning-evidence-micro-assessment.spec.ts` | `StudyRecord`、可选错题和 `practice_submitted` 同进同退；相同输入重放不重复累计，同键不同答案冲突，证据失败回滚 |
| Prisma 事务/幂等 | `learning-evidence-correction.spec.ts` | `WrongQuestion`、`WrongQuestionReview`、`correction_completed` 同进同退；相同输入重放，不同输入冲突，证据失败回滚 |
| 变式题事务/幂等 | `learning-evidence-variant-practice.spec.ts` | `StudyRecord`、可选新错题和 `practice_submitted` 同进同退；相同输入重放，不同输入冲突，证据失败回滚 |
| 生产题目选择 | `learning-evidence-correction.spec.ts` | 同课时、共享知识点、排除原题并按难度/题号稳定排序；无候选时安全回到微测 |
| 旧 HTTP 兼容 | `learning-unit-http-adapter.spec.ts` | Controller 不再绕过 LearningUnit；旧练习提交成为固定 3 题微测兼容别名并保留原响应，订正保留原字段并可选追加 `variantPractice`，变式题路由只转发公开命令 |
| 后端全量 / 构建 | `node --test --test-reporter=dot --require ts-node/register test/*.spec.ts`；`npm run build` | 365 项中 363 项在受限沙箱通过；2 项 `proxyFetch` 仅因禁止监听回环端口失败，在允许本地端口的环境复测 2/2 通过；构建通过 |

P3 功能闭环及微测、订正、变式题三条原子证据链已通过。旧 `submitPractice` 旁路已删除，新旧微测 HTTP 入口共用同一 LearningUnit 状态机；每日任务完成事实由下方 P2-C Intervention 切片继续收口。

## 2026-08-24 P2-C Intervention 任务完成实跑证据

<a id="TEST-INTERVENTION-001"></a>

`TEST-INTERVENTION-001`：Intervention 完成任务的 Interface、HTTP 兼容、Prisma 事务/幂等与回滚检查。下表为原始历史证据；对应 `backend/test/intervention-interface.spec.ts`、`backend/test/intervention-http-adapter.spec.ts`、`backend/test/learning-evidence-task-completion.spec.ts`。2026-10-13 仅补登记以承接 REGRESSION 引用，未重新执行业务测试，不把下表历史通过视为当前版本通过。

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 未来 Module 直接调用 | `intervention-interface.spec.ts`、`learning-core-public-interface.spec.ts` | 未来 Module 只依赖 `backend/src/learning-core/public/v1` 的 `Intervention.dispatch`；In-memory Adapter 可完成任务和跨请求重放，公开 Interface 不暴露 Prisma、Nest 或内部 Processor |
| 学生 HTTP 兼容 | `intervention-http-adapter.spec.ts` | `URL /student/daily-tasks/:id/complete` 只组装 `complete_task` 命令并保留 `{ message, taskId, completedAt }`；稳定 Learning Core 错误映射为 HTTP 状态和 `errorCode` |
| Prisma 事务/幂等 | `learning-evidence-task-completion.spec.ts` | `StudyTasksDaily` 完成状态与 `task_completed` 同进同退；相同请求重放，同键换任务冲突，证据失败回滚 |
| 暂存区隔离影响集 / 构建 | 37 项 LearningUnit、Intervention、LearningEvidence、HTTP 和任务调度测试；`npm run build` | 37/37 通过；构建通过，不依赖未提交的家庭学习/UI 代码 |
| 当前工作区后端全量 | `node --test --test-reporter=tap --require ts-node/register test/*.spec.ts` | 373 项中 371 项在受限沙箱通过；2 项 `proxyFetch` 在允许回环端口的环境复测 2/2 通过；构建通过 |

本轮提交后的 Git 跟踪范围共有 79 个 `*.spec.ts`、372 项测试；当前工作区另有 1 项未归属本票的未跟踪家庭提醒测试，所以全量 glob 实际运行 373 项。干净 worktree 的教材验收测试仍依赖未纳入 Git 的 `backend/reports/**` 夹具，不能把其 `ENOENT` 当成本票代码失败，也不能据此声称仓库已具备完全自包含的全量测试环境。

教师任务发布、回收 `progress` 与完成后反馈现已复用同一 Intervention 状态机；家长支持仍为独立兼容范围。学习事实的可靠订阅点由下方 P2-D 继续收口。

## 2026-08-24 P2-D LearningEvents Outbox 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 未来 Module 订阅（TEST-EVENT-001） | `learning-events-outbox.spec.ts`、`learning-core-public-interface.spec.ts` | 未来 Module 只依赖 `LearningEvents.subscribe`；事实提交前不分发，提交后收到版本化事件，私密 evidence 详情不进入 payload |
| 事实 / Outbox 原子与幂等 | `learning-events-outbox.spec.ts`、全部 `learning-evidence-*.spec.ts` | 新事实与事件同进同退；相同事实重放不追加第二条事件；所有既有 Ask、微测、订正、变式题和任务链继续通过 |
| 任务 / 事实 / Outbox 三者回滚 | `learning-evidence-task-completion.spec.ts` | Outbox 写入失败时 `StudyTasksDaily` 和 `LearningEvidenceRecord` 同时回滚，外部返回稳定依赖失败 |
| 至少一次与重试 | `learning-events-outbox.spec.ts` | 订阅者失败后保持 pending；重试窗口前不重复尝试，到期后成功交付并标记 published |
| Schema / 构建 | `npx prisma validate`；`npm run build` | Prisma Schema 有效；后端构建通过；未操作生产数据库 |
| 课程生成 AI 边界（TEST-AI-GATEWAY-003） | `course-generation-ai-boundary.spec.ts` | 配置 alias 时只向 Chat Port 发送业务 alias/提示词；课程业务 Service 不得解密 Key、拼 provider endpoint 或直接 fetch |
| 教材导入协调（TEST-IMPORT-001） | `document-import.service.spec.ts` | 低质量 PDF 的自动路径按序 Parser → OCR、完成后统一回写 KB 聚合；普通导入不误触 OCR；同文档并发请求合并为一次运行 |
| 当前工作区后端全量 | `node --test --test-reporter=tap --require ts-node/register test/*.spec.ts` | 377 项中 375 项在受限沙箱通过；2 项 `proxyFetch` 在允许回环端口的环境复测 2/2 通过 |

本轮提交后 Git 跟踪范围共有 80 个 `*.spec.ts`、376 项测试；当前工作区另有 1 项未归属本票的未跟踪家庭提醒测试，因此全量 glob 为 377 项。Outbox migration 尚未应用生产，发布必须先迁表再发布写入/Pump。当前只有进程内 Adapter，没有外部消息代理和持久化消费者 offset。

## 2026-08-24 P4-A LearnerInsight 实跑证据

### #449 知识点掌握指数第一片（未提交隔离工作树）

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| Evidence fence 与掌握指数 | `learner-mastery-diagnostic.spec.ts`、`learner-insight-interface.spec.ts` | 从已提交 3/3 微测、同轮通过阐述与合法延迟复测推导 90/稳定；2/3 为 50/待巩固；篡改 Outbox payload 不写快照 |
| 三端同源安全投影 | `learning-projection-interface.spec.ts` | 学生可读指数/摘要，家长只有安全汇总；Evidence 更新而快照落后时明确 `rebuild_required` |
| 维护恢复与 Outbox | `rebuild-learner-insights-script.spec.ts`、`learning-events-outbox.spec.ts`、`learner-insight-events.spec.ts` | 私有回放命令限制 100 位、支持 cursor/JSONL/失败退出；已提交事实重新读取后才消费事件 |
| 共享页面消费 | `frontend/test/learning-insight-summary.spec.mjs` 的 #449 新增场景、`vue-tsc --noEmit`、`npm run build` | 共享 Module 严格解码新增字段；重建期间不显示旧分组；学生/家长复用同一组件并明确聊天不直接计分。该历史聚合 spec 有 4 条无关页面源码断言已落后于当前主干，未为本票修改 |

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 归约语义（TEST-INSIGHT-001） | `learner-insight-interface.spec.ts` | 不完美微测、普通满分、费曼阐述、纠错、变式题、乱序与同毫秒 evidenceId 顺序均形成确定性阶段；变式/纠错不越权宣称掌握 |
| 幂等与可重建 | `learner-insight-interface.spec.ts` | 重复事件只累计一次；复合游标分页回放得到与在线消费相同快照；重建一个学生不清除其他学生凭证 |
| Prisma 事务与并发 | `learner-insight-prisma.spec.ts` | 同一学生事务级串行；事件凭证与快照同事务；快照失败回滚凭证；替换只影响目标学生 |
| Outbox 自动订阅 | `learner-insight-events.spec.ts`、`learning-events-outbox.spec.ts` | Nest 订阅者消费 committed event；未注册订阅者时事件保持 pending；解绑后不会被误确认 |
| Interface 边界 | `learning-core-public-interface.spec.ts` | Insight 根公共入口不导出；子模块只读 Interface 只有 `snapshot`，不暴露 consume/rebuild/Prisma/Nest/事件载荷 |
| Schema / 构建 | `npx prisma validate`；`npm run build` | Prisma Schema 有效；Nest 构建通过；未操作生产数据库 |
| 聚焦影响集 | 证据、Outbox、Insight、公共边界 6 个 spec | 34/34 通过 |
| 当前工作区 CI | `npm run test:ci` | 330 项中 328 项在受限沙箱通过；2 项 `proxyFetch` 回环端口测试沙箱外复测 2/2 通过 |
| 当前工作区后端全量 | `node --test --test-reporter=dot --require ts-node/register test/*.spec.ts` | 396 项中 394 项在受限沙箱通过；相同 2 项回环端口测试沙箱外复测 2/2 通过 |

本轮提交后 Git 跟踪范围将有 83 个 `*.spec.ts`、395 项测试；当前工作区另有 1 项未归属本票的未跟踪家庭提醒测试，因此全量 glob 为 84 个文件、396 项。Insight migration 尚未应用生产；发布必须依次具备 LearningEvidence、LearningEventOutbox、LearnerInsight 新表后再启动消费者。当前不接角色页面，也不发布 `learner-insight.updated.v1`。

## 2026-08-24 P4-B LearningAccess 实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 授权策略（TEST-ACCESS-001） | `learning-access-interface.spec.ts` | 学生本人 `learner_full`、已绑定家长 `guardian_summary`、可证任课教师 `instructor_summary`；教师决策携带班级/学科 assignment 与排除私密内容的字段策略；范围不可证默认拒绝 |
| Prisma 关系与审计（TEST-ACCESS-002） | `learning-access-prisma.spec.ts` | 复用 User/ParentChild/ClassTeacher/ClassStudent/Class/AuditLog；核对数据库角色；班主任返回可证班级摘要，学科教师和助教在缺少班级—学科关系时默认拒绝；范围进入审计，deny 标记 suspicious |
| 失败关闭 | `learning-access-interface.spec.ts` | 关系查询或审计写入失败统一抛出 `LEARNING_ACCESS_UNAVAILABLE`，不泄露存储错误 |
| Interface 边界 | `learning-core-public-interface.spec.ts` | 根 `backend/src/learning-core/public/v1` 导出 LearningAccess/token；Interface 不暴露 ParentChild/Class/AuditLog/Prisma；根 Nest Module 对未来 Module 导出生产 token |
| 无效请求前置拒绝 | `learning-access-interface.spec.ts` | 非法日期、无时区时间、未知 capability、空 request/correlation 和非规范引用均返回稳定错误，关系/审计依赖零调用 |
| 聚焦影响集 | Access + 公共边界 + Insight 共 6 个 spec | 34/34 通过 |
| Schema / 构建 | `npx prisma validate`；`npm run build` | Prisma Schema 有效；Nest 构建通过；无新 migration，未操作生产数据库 |
| 当前工作区 CI | `npm run test:ci` | 344 项中 342 项在受限沙箱通过；2 项 `proxyFetch` 回环端口测试沙箱外复测 2/2 通过 |
| 当前工作区后端全量 | `node --test --test-reporter=dot --require ts-node/register test/*.spec.ts` | 410 项中 408 项在受限沙箱通过；相同 2 项回环端口测试沙箱外复测 2/2 通过 |

本轮提交后 Git 跟踪范围将有 85 个 `*.spec.ts`、409 项测试；当前工作区另有 1 项未归属本票的家庭提醒测试，所以全量 glob 为 86 个文件、410 项。本票不新增表或 HTTP 路由；亲子申请/确认/解绑与 LearningProjection 仍未激活。

## 2026-08-25 学生页面画像切流实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 前端投影摘要/资源 | `cd frontend && npm test` | 4 个文件、22/22 通过；包含阶段归纳、数据不足、更新中、可选画像不阻塞主页、同步/异步/摘要转换局部失败、独立刷新、三角色路径、教师受信任清单、投影/清单运行时解码、家长/教师 `learnerRef` 不匹配拒绝与清单/画像过期响应丢弃 |
| 前端类型/构建 | `npx vue-tsc --noEmit`、`npm run build` | 通过；仅保留既有 Sass/Rollup/大 chunk 告警 |
| 后端 Projection/Access Seam | Access/Projection Interface、Prisma 与三角色 HTTP 7 个 spec | 36/36 通过；教师清单只返回活跃班主任范围，列表允许/拒绝均经审计，非教师在调用 Access 前被拒绝，关系/审计失败映射为稳定 unavailable |
| 真实 HTTP | `learning-projection-http.smoke.ts` | 学生/家长/教师 JWT、路由和响应包 1/1 通过（需本机回环端口） |
| 浏览器渲染 | Playwright 模拟 Student StudyAnalysis + Teacher Analytics 授权投影 | 学生 StudyAnalysis 在桌面/390px 下主分析约 207–209ms 显示，画像延迟 3.5s 后约 4.0s 独立出现；教师 Analytics 在桌面/390px 下先读取受信任清单，再显示学生上下文和 skeleton，画像更新标记、授权摘要、失败重试与无学生引导均可见。伪造 URL 姓名不显示；越权 `studentId`、无选择和清单失败均不发起画像请求。两页 body/画像卡溢出均为 0、无非预期 page error；共享 `AppMainLayout` 手机端默认收起侧栏，抽屉打开与遮罩关闭状态通过。 |

## 2026-08-25 间隔复测与稳定掌握实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 完整学习周期 | `learning-cycle-teachback.spec.ts`、`learning-cycle-spaced-retest.spec.ts` | 从同轮 3/3 微测、满分费曼阐述、独立 cycle 任务到第 3—7 天复测；再次 3/3 才稳定掌握，未满分回到强化 |
| 可信因果与任务权威 | `learning-evidence-task-completion.spec.ts`、`prisma-learning-task-scheduler.spec.ts` | `spaced_retest` 任务缺 schedule/submission 时失败关闭；task source 指向初步掌握事实，schedule→submission→task_completed 同 cycle；任务状态仍只由 Intervention 写 |
| 原子、幂等与并发 | `learning-evidence-spaced-retest.spec.ts` | `StudyRecord`、可选错题、`retest_submitted` 与 Outbox 同事务；同键重放完整题目结果；`Promise.allSettled` 不同键同 task 在 advisory lock 后只有一次提交 |
| 补偿恢复 | 费曼调度失败与 Intervention 完成失败的同键跨时重试 | 使用原评估、原发生时间、原 correlation 和完整公开 item 继续收口，不重评、不受窗口过期阻断 |
| Insight / 三端展示 | `learner-insight-interface.spec.ts`、前端 `learning-insight-summary.spec.mjs` | `retest_submitted` 3/3 派生 `stable_mastery`，未满分派生 `needs_reinforcement`；共享前端 Module 显示稳定掌握 |
| 对抗审查 | Standards 轴 + 产品 Spec 轴 | 最终 P0/P1/P2 均为 0，scope creep 0 |
| 全量与构建 | `cd backend && npm test`、沙箱外 `proxy-fetch.spec.ts`、`npm run build`、`npx prisma validate`；`cd frontend && npm test && npm run build` | 当前工作区后端 513 项中 511 项沙箱内通过，2 项回环端口沙箱外 2/2 通过；提交后 Git 跟踪 105 个 spec、512 项，另1 项为未跟踪家庭测试；前端 32/32，两端构建和 Prisma 校验通过 |

## 2026-08-25 教师班级工作清单实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| Projection Interface | `learning-projection-interface.spec.ts` | 班主任只以教师、班级稳定引用和追踪上下文读取一个班级；候选学生仅来自经审计班主任清单，未授权班级在读取内部快照前拒绝；按需强化、等待阐述、证据积累、无需优先跟进排序，且结果没有知识点或原始证据引用 |
| 教师 HTTP Adapter | `teacher-learning-projection-http-adapter.spec.ts` | `GET /teacher/classes/:classId/learning-worklist` 仅接受教师身份、只转换稳定引用和追踪上下文；非教师在调用核心前拒绝 |
| 公共 Interface 门禁 | `learning-core-public-interface.spec.ts` | `LearningProjection` 保持根 `backend/src/learning-core/public/v1` 的单一 `read` seam，不暴露内部 Insight、Prisma、Nest 或学习事实存储名称 |
| 前端消费 | `frontend/test/learning-insight-summary.spec.mjs` | 严格解码班级、学生、阶段计数和新鲜度，丢弃额外私密字段；班级切换时过期响应不覆盖新结果，教师学情页不在本地重算掌握状态 |
| 全量与构建 | `cd backend && node --test --test-reporter=dot --require ts-node/register test/*.spec.ts`、沙箱外 `proxy-fetch.spec.ts`、`npm run build`、`npx prisma validate`；`cd frontend && npm test && npm run build` | 后端当前工作区 517 项中 515 项受限沙箱通过，2 项回环端口测试沙箱外 2/2 通过；前端 35/35 通过；两端构建与 Prisma 校验通过。未改 Schema 或 migration。 |

## 2026-08-25 家长学习报告切流实跑证据

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 家长绑定清单 Interface | `learning-access-interface.spec.ts` | 只返回活动家长的活动绑定孩子；未绑定、停用孩子不进入结果，结果带审计引用 |
| Prisma 关系与审计 | `learning-access-prisma.spec.ts` | 只从 `ParentChild` 的启用学生关系读取孩子；父账号状态和角色二次核对，清单审计写为 `learner_insight_children` / `list_bound_learners` |
| 家长 HTTP Adapter | `parent-learning-projection-http-adapter.spec.ts` | `GET /parent/learning-children` 只接受家长，将受信任身份与追踪上下文交给 `LearningAccess`；非家长在调用核心前拒绝 |
| 前端报告消费 | `frontend/test/learning-insight-summary.spec.mjs` | 绑定孩子清单严格解码并丢弃额外字段；列表过期响应不覆盖新结果；报告只经授权清单和共享画像 Module 读取，不本地重算阶段 |
| 全量与构建 | `cd backend && node --test --test-reporter=dot --require ts-node/register test/*.spec.ts`、沙箱外 `proxy-fetch.spec.ts`、`npm run build`、`npx prisma validate`；`cd frontend && npm test && npm run build` | 后端当前工作区 521 项中 519 项受限沙箱通过，2 项回环端口测试沙箱外 2/2 通过；前端 38/38 通过；两端构建与 Prisma 校验通过。未改 Schema 或 migration。 |

## 2026-08-27 LearningPlan 每日决策链实跑证据（issue #19）

| 范围 | 命令 / 证据 | 结果 |
|---|---|---|
| 计划决策与优先级（TEST-PLAN-001） | `learning-plan-interface.spec.ts` | 13/13 通过：候选归一化、六层固定优先级、main/optional、`[start,end)` 日界、choice 写入后重排失败的同键恢复、物化后的唯一 `student_commit` 版本与畸形输入失败关闭 |
| Prisma 持久化与并发 | `learning-plan-prisma.spec.ts` | 12/12 通过：五表落库、`StudentPlanChoice` 的 learner+YYYYMMDD 事务咨询锁、同/异幂等键重放和冲突、同候选并发复用、跨日、消费 task、失败无半成品与严格快照 source |
| 窄物化委托 | `learning-plan-materialization.spec.ts` | 8/8 通过：`commit_plan_item` 与约定确认只经 `materialize_plan_item` 物化正式任务；任务状态仍由 Intervention 独占；任务、事实和 Outbox 同事务，来源快照冲突不留第二份任务 |
| 家庭约定生命周期 | `family-agreement.spec.ts` | 13/13 通过：proposed→confirmed/rejected/invalidated 状态机、`stateVersion` 乐观并发、同键冲突、跨幂等键进行中候选原子复用、丢响应重试与终态后新提议 |
| 权威状态时间（#65 依赖） | `family-agreement.spec.ts` | `proposedAt` 为提议服务端时间；`statusChangedAt` 只在实际迁移时写入（确认/拒绝/惰性失效各覆一）；`confirmedAt`/`confirmedFor` 仅 confirmed 有值，改期保留最初 `proposedFor`；同键重放与纯读取不改变任何时间字段 |
| 角色 HTTP Adapter | `learning-plan-http-adapter.spec.ts` | 6/6 通过：学生 4 条 + 家长 2 条路由只转换身份/引用/追踪上下文；非学生/非家长在调用核心前拒绝；越权统一 `forbidden` |
| 公共边界与 Nest 装配 | `learning-core-public-interface.spec.ts`（22 项）、`learning-core-nest-assembly.spec.ts`（7 项） | 全过：`LEARNING_PLAN` 由根 `backend/src/learning-core/public/v1` 导出；真实 Nest 上下文注入 `PrismaStudentChoiceCandidateSource` 并可执行；角色 Adapter 不 import 核心内部 |
| Dashboard 单一来源 | `learner-dashboard-projection.spec.ts` | Dashboard 投影不再携带 `todayPlan`；fixture 与类型同步删除 |
| 前端 | `cd frontend && npm test` | 9 个文件、63/63 通过：`learning-plan.spec.mjs` 覆盖严格运行时解码、会话 epoch 与无路由领域 target；`task-completion-entry.spec.mjs` 锁定学生首页只消费 today-learning 单一来源，并按 target 进入教师任务/复测/课时/练习既有流程 |
| 当前第一刀聚焦后端 | `learning-plan-interface.spec.ts` + `learning-plan-prisma.spec.ts` + `learning-core-nest-assembly.spec.ts` | 32/32 通过；覆盖 choice lifecycle、Prisma 并发锁/回滚和生产 source 装配。 |
| Schema / 构建 | `DATABASE_URL=<隔离占位连接> npx prisma validate && npx prisma generate`；`cd backend && npm run build` | Prisma validate/generate、后端 build 通过；migration `20260826190000_add_learning_plan` 纯新增五表，未改既有表、未操作生产数据库。 |
| 仓库安全 | `bash scripts/repository-safety-check.sh` | 通过。 |
| 视觉验收 | Chromium 真实渲染学生 Dashboard（mock `/api`） | 已实测 1440×1000、390×844：body 横向 overflow=0，今日学习标题恰 1 次，main/optional/承诺计划均可见，console/page error=0；三张 issue-19 截图已更新。 |
发布注意：migration 尚未应用生产，必须先执行 `20260826190000_add_learning_plan` 再发布读/写代码；回滚先回退读/写代码，再按依赖逆序 drop `student_plan_choices`、`family_agreement_idempotencies`、`family_agreements`、`learning_plan_items`、`learning_plan_versions`；旧 `URL /student/daily-tasks` 兼容入口不受影响。

## LearningCalendarPolicy 已关闭周期契约（issue #139）

| 范围 | 测试 | 断言 |
|---|---|---|
| Calendar 公共 seam | `learning-calendar-policy.spec.ts` | ISO 周、严格 Gregorian 自然月与含首含尾 range 共享本地零点算法；Shanghai 与 DST/整日跳过回归；内部固定 Clock 在 `periodEnd === now` 关闭，未关闭或畸形 selector 失败关闭。 |
| 委托与边界 | `learning-core-public-interface.spec.ts`、`learning-core-nest-assembly.spec.ts` | 根 `backend/src/learning-core/public/v1` 只导出 selector/结果/token，不暴露 Clock 或日历实现；两个 Plan 实现与生产 Nest token 都委托统一 policy。 |
| 阶段总结消费 | `periodic-learning-summary-interface.spec.ts`、`periodic-learning-summary-job.spec.ts`、`periodic-learning-summary-nest.spec.ts` | Stage summary 仅把日期映射为 `normalizeClosedPeriod(range)`；Calendar 独占关闭判定，Summary 保留 366 天、授权、幂等与 job/revision 行为。 |

## 03C 单账号限时验收（#1500）

- `bash scripts/local-ci.sh --check gateway` 用模拟官方服务核验模型元数据、可用人民币余额、路由绑定、请求截止和令牌上限，禁用真实计费探测。
- `bash scripts/local-ci.sh --check backend-student-learning` 含 [隔离数据库用例](backend/test/coach-acceptance.postgres.integration.spec.ts)，覆盖认证、同名账号、并发占用、两种最终请求、断流、撤回与过期。须核实该用例确实执行。
- `bash scripts/local-ci.sh --check-browser-file frontend/test/coach-components.browser.integration.spec.mjs` 覆盖原页面入口、合成回包、表格、双卡、刷新和撤回。可将 `COACH_CHECK_EVIDENCE_DIR` 指向已有的私有空目录录制电脑端合成演示。生产另核版本、账号独占、授权、费用及真实回复，不能将本用例当作线上验收。

## TEST-COACH-INSTRUCTION-001：配置指令驱动教练

以下保留历史验证范围。所列指令库测试及夹具在当前快照缺失，不能按这些旧路径直接复跑，也不能把当时结果作为当前版本门禁；恢复相应覆盖前应按现行 PromptAdmin/TeachingInstructions 契约重新定位测试。

`历史测试路径 backend/test/coach-instruction-library.spec.ts（当前快照缺失）` 在专用 `数据库 coach_test` PostgreSQL 上验证迁移、超级管理员权限、生产 Nest Module 装配、版本发布/固定/停用、通用学习、教材权限与草稿隔离、并发和真实 HTTP。`历史测试路径 frontend/test/coach-instruction-library.browser.integration.spec.mjs（当前快照缺失）` 使用生产控制器与同一真实测试库，验证后台发布、390px 弹窗可见、新建无教材对话与 SSE；认证与模型为测试夹具。真实模型质量、附件路径及线上仍未验收。

## AI 模型配置（2026-09-04）

以下是 2026-09-04 历史证据；对应测试路径当前缺失，23/23 与 15/15 均未在本轮复验，不构成当前模型管理门禁。

`历史测试路径 backend/test/ai-model-management.spec.ts（当前快照缺失）` 经真实 Nest HTTP 检查现有提供商目录、普通管理员拒绝、超级管理员配置加密 Key、调用本机合成上游测试、可见性保持、配置变更清除测试结果、默认模型优先与网关错误脱敏。数据库/身份为隔离夹具，不代表真实 Key 或生产账号验收。与 Chat Port/KB 定向合计 23/23 通过；原指令库专用 PostgreSQL 回归 15/15。原 New API 独立接入测试已随废止方案移除。

## 构建缓存与 staging（#1083）

`TEST-BUILD-CACHE-001`：`scripts/test/local-ci-build.spec.mjs` 覆盖输入失效（含前端消费的学习报告与 Agent 公共契约新增/修改/删除）、输出恢复、损坏缓存、失败/并发/构建中变化拒绝、前后端发布接线；`scripts/local-ci-contract.test.mjs` 保护仅构建不签发或替换 CI 证明；`scripts/test/local-staging.spec.mjs` 保护元数据完整但模块入口缺失（含从真实 MCP 运行时导入提取的逐个服务端子路径）、空依赖及编译失败均不停止现有服务，配置资产通过 `bash scripts/local-ci.sh --check config` 执行。`frontend/test/local-staging-dependencies.spec.mjs` 在 frontend 组件用真实 Vite 验证 CJS 完整但浏览器 ESM 入口或静态子依赖缺失仍拒绝，并检查临时缓存清理。实际结果见 #1083，本条不代表线上发布验收。

`TEST-RELEASE-ARTIFACT-001`：`scripts/test/local-ci-release-artifact.spec.mjs` 覆盖签名包生成/校验、版本/配置及签名 CI 证明绑定、文件路径/摘要/大小/过期拒绝、stdin 中断、本机直传不写 GitHub 与可选 GitHub→SSH 模拟传输、前端部署与 HTTP 失败回滚、全量发布保留 Linux 依赖但跳过编译。由 `bash scripts/local-ci.sh --check config` 执行；临时密钥、模拟传输和合成发布目录不构成真实线上验收。

## 对话中引用 PDF（#1548）

先在同一工作树执行 `bash scripts/local-ci.sh --build frontend`，再执行 `TEXTBOOK_PDF_FLOW_BROWSER=1 bash scripts/local-ci.sh --check backend-textbook`。后者包含 [逐页检索测试](backend/test/coach-pdf-textbook.spec.ts) 和 [电脑端浏览器路径](backend/test/fixtures/coach-pdf-browser.ts)。按需设置 `TEXTBOOK_PDF_FLOW_EVIDENCE` 保存截图及去正文的模型调用范围记录。需本机 Chrome、Poppler 和项目隔离 PostgreSQL 环境。

`backend/test/coach-pdf-textbook.spec.ts` 对照同页不同题、框选边界、原件等长改写、换人、换页、转写失败重试以及无图例题的原页匹配，并对照首次查找与续问回读次数、授权或版次变化、主动换数、等长临界情况、圆心与弧的冲突。另用换数、换序、上下界和反例核对第三边可取范围，检查同轮计算结果和最终教练正文一致。原页回看同时核对唯一引文、重复题面、扫描页可信度与账号隔离。隔离浏览器用合成旧对话、限速网络和真实响应状态核对刷新后重新授权、复用页图与定位。长扫描件检查打开目录不触发 OCR 和查第三章时的实际页号。`backend/test/content-catalog-interface.spec.ts` 核对单书过滤和授权变化。前后端联合夹具检查统一文件选择、同版原件在核对超过三秒或副本校验失败时不重传、同名等长文件改写后重新上传、独立开放题只交付题干且重进后不带提示、私有附件隔离、目录、生成中草稿、停止后同一框选问题的重试与重进、主观自评保存重进和三角形演示。模型响应受控，真实教学质量和首段耗时须另测。

浏览器复用平台教材上传、发布和教练服务，核对滚动不发起提问、跨页清框、发送时的可见页线索、工具所读实际页与整份查询。覆盖历史列表迟到时的选书、底部私有上传、不开原页连续提问、生成中开合和拖动、整页与选区的转写及视觉输入、互动卡、单选判分、交卷后追问时区分原练习与 PDF 例题、损坏题卡的提示与同范围重试、重进、移除及学生隔离。隔离服务还核对选书追问的报告委托次数。常规回归使用合成教材与受控模型，真实教材的定位准确性和真实模型带学效果另验。

## 学生教练按教材原页回答（#1457）

在仓库根目录使用当前源码构建的 `frontend/dist`、本机 Chrome 和 `pdftotext`，运行以下隔离测试。可用 `CORE_CI_FRONTEND_DIST` 指向同版前端，用 `TEXTBOOK_PDF_FLOW_EVIDENCE` 指定保存结果和截图的目录。

```sh
TEXTBOOK_PDF_FLOW_BROWSER=1 LOCAL_CI_TEST_FILES='["test/coach-textbook-flow.browser.postgres.integration.spec.ts"]' bash backend/scripts/test-with-isolated-postgres.sh --ci
TEXTBOOK_PDF_FLOW_BROWSER=1 LOCAL_CI_TEST_FILES='["test/coach-textbook-grade7-topic.browser.postgres.integration.spec.ts"]' bash backend/scripts/test-with-isolated-postgres.sh --ci
```

用例上传两册合成 PDF，经过真实学生页面、Nest 和 PostgreSQL，验证按年级选书、无页码首问和追问、同版原页点击及刷新、指定物理页、越界与无依据零引用、准备中教材。为同一原件发布含新目录的索引版本后，从原会话重新打开此前引用的旧索引版本。回答、质量评估和向量使用确定性替身。

第二条命令独立上传七、八年级两册数学 PDF。学生只问“我想学三角形的三边关系”，再问两边为 3 和 4 时第三边能否等于 7。测试检查两轮的模型输入、首段有用正文耗时、回答和引用，刷新前后分别打开对应 PDF，核对文件哈希和物理第 15 页的正文。

## 七上数学 V18 原生结构（#1074）

教材导入租约模型 `backend/test/document-version-lease-recovery.model.spec.ts` 随 `backend-textbook` 和后端 CI 执行。历史同版本重领在第二次写入时触发反例，现行模型穷举最多三次领取的事件顺序。代码映射与复查方法见 [教材导入形式化验证 Skill](docs/agents/skills/xiangyang-textbook-lease-verification/SKILL.md)。

`backend/test/structured-textbook-package-v3.spec.ts` 覆盖 Unicode 来源跨度、无图号裁图、跨节知识点、嵌套分问、前置材料、原解分离及篡改拒绝；`grade7-math-structured-rag-http.postgres.integration.spec.ts` 在真实 Nest HTTP 与隔离 PostgreSQL 中覆盖 native-v3 版本、完整内容/图片/栏目读回、原页文本、跨课时知识点真实持久化、内容/原书文件grant拒绝、有grant PDF字节一致、历史文件兼容、多角色当前身份/切换/越权拒绝、定义与原解空白来源重建、写入关闭时已ready原件读取和同包重放。`textbook-v18-release-import.spec.ts` 保护限定输入哈希及逐项读回，真实 HTTP/Prisma JSONB 路径覆盖裁区机器尾差，实际裁区、图片哈希和计数篡改仍拒绝；实际生产操作仍须部署后留证。

前端 `structured-textbook-v3-reader.spec.mjs` 操作真实组件和知识库页面，核对四栏、三级分问、递归材料、原解折叠、JSON 导出和可见原页 PDF 弹窗，并检查 1440/390/320 宽度；`textbook-original.spec.mjs` 保护填空横线、数学符号与转义。浏览器夹具不连接生产；JSON 导出捕获生成文件内容，PDF 从本机 HTTP 夹具读取，不将它们写作生产 PDF 或 AI 教练验收。统一经 `bash scripts/local-ci.sh` 及对应组件诊断入口执行，不新增独立部署或全量测试入口。

2026-10-25 #1074 生产验收回归：`retrieval-document-scoped-version-read.spec.ts` 经实际检索和共享目录覆盖七上数学当前PDF首问/带非空历史续问排除旧Markdown、固定版本/原页和来源失效；`retrieval-section-code-dot.spec.ts` 保证图表编号不误判章节码且不抬高无关小节排序；`knowledge-admin-versioned-content.spec.ts` 覆盖共享manifest目录投影、当前角色grant及ready失效拒绝；真实Nest/隔离PostgreSQL在空版本目录表形态验证详情GET、同版页码及有效角色授权。`structured-textbook-v3-reader.spec.mjs` 的五宽真实组件页面从教材浏览进入四栏目、原页和返回；生产会话结果另记录Issue #1074，不以夹具替代。

#1074 `learning-evidence-ask.spec.ts` 经真实PrismaLearningEvidenceAdapter验证临时RAG定位来源不生成负数chunk事实引用，实际正文引用保留，正常/流式完成、同键回放与失败事务原子性保持。

#1074 目录HTTP覆盖带教材catalog的textbook版本与无catalog的generic版本；后者经业务HTTP自然生成空outline表，再验证同代只读投影和角色/grant。测试启动复用main.ts的BigInt序列化语义，不删除ready目录行造夹具。

- #1074 补正：`learning-evidence-ask.spec.ts` 在 ISSUE1074 隔离数据库启用真实消息/Evidence/outbox事务读回；`structured-textbook-v3-reader.spec.mjs` 的完整管理页面逐宽操作四栏目。当前源码指纹与30张合成PNG见 `docs/acceptance/issue1074-grade7-math-structured-rag/review-correction-20261025.md`。

- #1074 目录起页：实际OutlineService/RetrievalService验证早页前置定义保留但章节定位使用本节原栏目；真实Nest/隔离PostgreSQL经业务导入自然创建跨节引用，再核对目录与全部ready内容不变。同页接续保留原栏目末页；同版图清单定位及实际SourceCitation解析保证准确页，图号歧义不伪造定位，不把图片或题卡文本送入通用RAG。

- #1074 学生自然问法：实际RetrievalService保护当前v3精确定义优先、旧解析器排名不扩展、历史定义不覆盖当前追问；正式网页学生问答结果与模型自造例子的错误、纠正分别记录Issue。

- #1074 教练原书按需读取：既有 learning-materials/coach-preview 单测覆盖同版fileUrl与恶意URL/取消/身份/失败恢复/旧Blob兼容；ai-teacher-interactions五宽真实Vue受控接口验证不走整册Blob，生产PDF实际Range与打开另验。

#877 无语音分类沿用网关`transcription.spec.mjs`、后端`http-voice-transcription.adapter.spec.ts`/`student-voice-input.service.spec.ts`及Controller公开multipart HTTP回归和既有AI教练/错题辅导浏览器入口：覆盖严格错误映射与序列化、原关闭/权限/配额/取消保护，以及三种宿主五宽的无语音草稿保留、重录和仅手动发送。`core-learning-runner.spec.mjs`验证端口被占用、旧就绪日志及自身独立端口正例，禁止借用外部应用。受控HTTP响应与真实提供商诊断分别记在Issue #877，不以夹具识别替代实际麦克风验收。

#1117：`backend/test/textbook-grade8-wholebook.spec.ts` 覆盖子问正文回指/图片alt/行首与首个inline编号、图号不冒充子问及p136探究/定理边界，旧实现两个目标断言失败，修复后2/2通过。`scripts/test/local-ci-modules.spec.mjs` 登记两个本地教材工具为backend-textbook并拒绝未登记邻近脚本，14/14通过。固定八上本地批次另保存真实475题JSON逐项读回、188源页指纹、33节点/五宽文件浏览器、同输入复用和错源/改写拒绝；这些是本地内容环境验证，不是生产、数据库或人工核准，也不替代创建PR时的正式部分CI。


#1109 图片兼容和单题Agent：`photo-regions.spec.ts`保护横竖9000px模型副本与原坐标，`photo-model-image.spec.ts`覆盖EXIF、透明、损坏、取消及图形关系工具解码，`photo-study-official-routing.spec.ts`覆盖已核验模型直接Runner与失败不回退，`photo-source-first.postgres.integration.spec.ts`在真实owner最终事务前撤销证明，核对无题面发布和无参考入队。经 `local-ci.sh --check backend-student-learning` 定向诊断，结果与未覆盖项登记于 `docs/acceptance/issue1109-photo-agent/image-recovery-20261029.md`；受控Port不代表真实图片质量或线上验收。

- 配置 CI 细组：已登记的审核、教材工具和隔离环境变更分别运行对应测试；未知、跨组或共享入口变更仍运行完整配置组。细组证明与实际变更绑定，教材组另跑隔离 PostgreSQL。

- 仓库安全入口：`scripts/test/local-ci-repository-safety.spec.mjs` 在隔离仓库核验跟踪文件大小阈值、敏感配置与私钥拦截，并检查特殊文件名、删除文件及符号链接；不读取真实敏感文件。

- CI 证明与取消清理：配置覆盖测试验证共享成功证明恢复与脏工作区拒绝；CI 入口夹具验证恢复不重复跑测试及撤销证明不恢复；进程组夹具验证终止时为自有临时 PostgreSQL 清理留出宽限。强制终止和主机故障后的残留不在本测试保证内。
