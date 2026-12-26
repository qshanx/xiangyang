# PROJECT_STATUS.md —— 历史状态快照

> 按日期查阅。以下版本、风险和审计结论仅对应记录时点。任务开始无需通读；涉及既往风险时按实际环境复核，不能据此认定风险已解除。

## 2026-10-27 八上数学语义向量与 AI 教练来源页（#1117）

- 生产 `document-version:392:10` 已完成同一不可变审核包的恢复晋级：188 页、1883 contents、1691 稳定实体、25/25 个 `grade8-math-embedding-v1` 1024 维向量、generation ready 和当前 pointer 均已读回；旧 ready `392:3` 保留，抽查的其他教材 KB63/70 检索策略及向量数前后不变。
- 真实会话 1046 的来源卡已是 `392:10`、section `1-1`、PDF 物理第 5 页，但模型正文错误声称无页码；根因为交给模型的初始来源与工具回执丢弃已解析定位字段。当前分支补同一有界模型投影及确定性/真实 PostgreSQL 回归，尚未完成正式 CI、合并发布和修复后线上对话，因此不能称 AI 教练引用整体通过。

## 2026-10-25 七上数学 V18 发布读回（#1074）

- 首次 61ee791c 发布因裁区 JSON 浮点尾差误报清单不一致，应用文件已回滚，数据库未自动恢复；当次公开健康与数据库连接已恢复。修复限定于机器精度坐标比较，固定教材包与图片未改写，真实 HTTP/隔离库及整册 Prisma 往返已保留原始红绿证据。
- 本册实际生效版本、同包重放恢复回执及线上/人工待验项统一查 [Issue #1074](https://github.com/qshanx/xiangyang/issues/1074) 的后续记录；历史回滚和本地通过不能单独表示当前线上状态或整册人工核准。

## 2026-10-23 本机直接部署通道（#1083，待服务器启用）

- 已从共享快照将本票增量合入最新 main 的独立分支，保留主干 staging 占用/来源保护、前端外部类型契约和 PR 独立审查。默认本机受限 SSH 直传，`--via-github` 为可选中转；验收合同见 `docs/specs/2026-10-23-local-build-release.md`。
- 浏览器依赖图修复后的 8a39b32b 正式 backend/config/frontend 部分 CI 已通过，含 browser 400/400；独立 Spec 复审又发现 MCP 预检入口与实际后端启动导入不一致。已复现元数据完整但服务端入口缺失仍越过预检，现补齐 5 个实际运行入口；最终修复版本的正式 CI、双审及合并证据以 Issue #1083 为准。
- 受限部署密钥登录成功，固定入口仍为旧协议；现有本地管理员环境变量与钥匙串认证均被服务器拒绝。阿磊已确认“服务器暂时连不上”，本轮不再尝试管理员登录。代码提交合并及本地准备继续；服务器入口升级、真实上传和发布耗时待通道恢复后执行，不算线上通过。

## 2026-10-23 构建提速实测（#1083，本地工作区，未发布）

- `--build frontend`：最终版本首次构建阶段 14.742 秒、整条命令 15.15 秒；重复命中阶段 0.141 秒、整条命令 0.54 秒。
- `--build backend`：完整编译阶段 9.667 秒、含 Prisma 准备整条命令 11.95 秒；重复命中含 Prisma 准备 3.05 秒。staging 使用的 `--build backend --prepared` 校验依赖/Client 后整条命令 0.56 秒。
- 上述为本机单次实测，首次另一轮前端命令曾因其他 worktree CI 排队耗时 315.53 秒，不能归为编译耗时，也不代表服务器部署速度。
- 配置范围 CI 已通过，报告 `.runtime/local-ci/20261023-213418-99255/`。生产缓存逻辑尚未部署；完整 staging 联调、Linux 发布及本地产物上传通道未验收。当前同目录存在其他 `npm start` 进程，需避免多个编译器同时写 `backend/dist`。

> 本文件只记录“现在怎样”。结构进 `ARCHITECTURE.md`，历史进 `PROJECT_LOG.md`，任务排期不在这里维护。
> 2026-10-03 下述 Git 状态是本次修复前共享工作区的只读快照，其他 checkout 或版本变化后须重新核验；其余带日期的风险和测试指标为历史观测，只有下述明确更新的发布路径已重新核验，不据此解除其他历史阻塞。

## 🔴 历史红线与风险记录

### 删除区（故意删掉，别再重建）

- `frontend/src/stores/student.ts` 与 `frontend/src/mock/data.ts`：已于 2026-08-27 删除。学生个人中心 `Profile.vue` 现只消费 canonical `/student/account` 安全投影，不再展示或拼装“学习天数/完成课时/待复习”等学习事实；这些事实只能由各自权威学习页面呈现。生产页面不得重新引入 `@/mock` 数据、本地伪造学习统计或旧 `/student/profile` 账户读取；如需对照，可从删除前提交只读恢复，不得恢复 Mock 口径。
- `frontend/src/views/student/student/Report.vue`：已于 2026-08-25 删除。引用扫描确认无路由、无导入；替代物为 `/student/report` 唯一指向的 `frontend/src/views/student/Report.vue`，路由/文件唯一性门禁与生产构建通过。无 HTTP 或数据兼容窗；如需对照，可从 Git 固定点 `4823188:frontend/src/views/student/student/Report.vue` 只读恢复，不得重新挂载路由或恢复其正确率掌握口径。
- `frontend/src/mock/reportMock.ts`：已于 2026-08-25 删除。该文件只被正式成长档案导入类型和等级顺序，数据生成器、雷达图、能力变化与建议 Mock 均无调用方；替代物为页面私有数据形状、真实 `/student/report` 请求和共享 `learning-insight` Module。生产页面不得重新导入报告 Mock；如需对照，可从 Git 固定点 `b77c21c:frontend/src/mock/reportMock.ts` 只读恢复。

### 未决违规 / P0 行动

- Git 基线（2026-10-03 共享工作区快照）：当时为 detached HEAD `8267e943`，本地 `main` 为 `8b6d90fe`，`origin/main` 本地缓存为 `39b565dc`；本地 `main` 相对该缓存落后 38 个提交，工作区有未提交改动。本轮未 fetch，缓存不代表实时远端；发布或审查前按对应任务核验实际基线，先保护工作区，本状态记录不指示自动快进。
- P0：已接受的 ADR 要求“业务服务 → 无状态 AI 网关 → 模型提供商”。P1-C/P1-D 已建立默认关闭的 V2 非流式与 V1 SSE Chat Port 试点，开启后不读取/解密模型 Key、不做国内直连 fallback；但 Courses Admin、Embedding、AI Models 管理和默认关闭的兼容路径仍未迁完，且生产未启用。不得宣称 ADR 已完全落地。详见 `docs/AI调用边界迁移清单-2026-08-23.md`。
- P0 历史发布风险仍须逐项核验：2026-10-24 的 [#1066 国内发布记录](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6372711910) 已实际通过受限 SSH/生产参数、网关探针、OCR、报告/Word、备份、业务切换及版本/健康复核，不能再将该路径笼统记为“无法发布”。这不解除其他模型凭据、隔离恢复演练、uploads 异机备份及专项界面验收缺口；原审计见 `docs/audits/2026-08-24-production-release-review.md`。健康页 200 或代码 CI 本身仍不构成完整功能验收。

### 审计保鲜度

上次可复核治理审计：2026-08-23 ｜ 历史基线范围：`f9c7067..origin/main` ｜ 历史计数：之后提交 528（本轮未刷新）｜ 阈值：超过 30 个提交或 30 天必须重审 ｜ 状态：红；完整治理审计仍待执行。

---

## 指标

2026-11-07 #1154 正式站 admin 原卷测速：线上 `9a8e631c`、Firefox，一次成功操作从点击识别到首道完整题面可见 9640ms、整页核对可见 20722ms（9 道候选，未逐题验收质量）；随后两次上传均在创建批次请求约 75 秒超时，未进入模型。补充 Chrome 临时代理流式样本首题4318ms、整页14360ms（9题），仍未达到≤4秒；网络和浏览器不同，不能记为代码优化收益或推算P50/P95，代理已恢复关闭。分段埋点#1158已合并，但最终CI曾因电脑测试失败而未发布；后续剩余失败文件定向复核11/11、40/40、61/61通过，无跳过，仍待最终提交的CI证明与部署。具体计时口径与失败记录见 [#1154 证据](docs/acceptance/photo-study-latency/issue1154.md#2026-11-07-后续分段诊断1154尚未发布)。

2026-10-16 #1055 保存层补查：干净0925745f的002轮预设10次换题10张新卡/0safe，但验收脚本把数值空误填为完整因式，模型正确判unclear，完整流程未通过；修正脚本后003轮第4次换题被owner旧prompt-only防线503拒绝。新增owner正向回归在旧版精确失败（838项818pass/1fail/19skip），据此统一分析与保存层判重；新的完整验收和最终版本证据见 [Issue记录](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206642611)。

2026-10-16 #1055 长历史追加观测：干净587e4ec8预设10次换题8张新卡/2次safe，未完成页面验收；同会话私有诊断再10次有5次safe。后轮7次单选/3次填空初稿均合法JSON且符合服务端选型；单选通用题干相同但实际选项不同，被旧prompt-only判重误报。固定小上下文6/6不能替代此长历史结果；最终修正及干净版本验收状态见 [后续记录](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206247504)。

2026-10-16 #1055 出题回退诊断（独立本地合成环境，非生产）：旧封装预设10次换题9次回退；固定3份实际失败上下文各重复2次，原封装有效新题1/6、仅历史数据5/6、再绑定本轮结构化命令6/6且均初稿通过。所有失败保留，有限样本不证明未来零回退或50/50；历史3次与连续8次未保存原始draft，无法逐条还原。后续干净版本完整页面、部分CI和发布证据统一维护 [Issue #1055](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6205971928)。

2026-10-09 拍题大 PNG 请求副本候选（#1038，未发布）：同服务器官方 DeepSeek Flash、十图两轮40次调用，完整识题P50 3559→1642.5ms、P95 4255.55→2196.85ms。原图/坐标/前端交互不变；后端模块、数据库专项及补充语音浏览器回归通过。指标仅为固定合成题的服务调用，不是线上全体或浏览器端到端；证据 `docs/acceptance/photo-study-latency/image-transfer-20261009.md`。

| 指标 | 现在 | 目标/阈值 | 状态 |
|---|---|---|---|
| Git 基线 | 2026-10-03 共享工作区快照：HEAD `8267e943`（detached）；本地 `main` `8b6d90fe`；`origin/main` 本地缓存 `39b565dc`，本地 main 相对缓存落后 38，工作区有未提交改动；未实时核验远端 | 按任务核验发布或审查基线并保护在制改动 | 红 |
| 最大业务源码文件 | 历史记录的 `backend/src/student/student.service.ts` 为 2523 行，本轮未复核当前版本 | 单一 Module Interface 清晰；实现可内部拆分，外部调用面不扩张 | 红 |
| 并存学生对话实现 | V1 + V2 两套；非流式 Ask 与 V1 SSE 已共用 `LearningUnit` 入口 | 迁移状态所有权，最终收敛两套 Tutor 内部实现 | 红 |
| Git 跟踪后端 Nest Module 文件（含 `*.nest-module.ts`） | 当前合并工作树 43 | 数量不是目标；依赖方向与状态归属可说明 | 黄 |
| 后端测试基线 | #449 当前隔离工作树 `codex/issue-449-mastery-profile` 尚未提交：Insight/Projection/Outbox 定向 21/21、`tsc`、Nest build 通过；未跑无关全量与 CI。#109 教师可发布范围核心/HTTP 定向 13/13、#55 LearningAccess 家长关系管理定向核心/HTTP/Nest 45/45、guardian family 5/5、真实 PostgreSQL 生命周期审计 3/3 通过 | 后续票只跑与改动直接相关的关键集；保持 LearningUnit/LearnerCourseJourney/LearnerCourseProgress/WrongQuestionBook/Intervention/LearningPlan/LearningAccess/LearningProjection/LearningEvidence/LearningEvents/ContentSupply 与内部 Insight Interface 纯度 | 黄 |
| 统一学习事实、事件、洞察与授权投影 | `LearningEvidence` v1 已覆盖 3 题微测—费曼阐述—第 3—7 天复测闭环，同轮再次 3/3 由 LearnerInsight 派生 `stable_mastery`；Outbox 至少一次交付，Insight 可重建；LearningAccess 统一三端范围，LearningProjection 按授权裁剪同一 Insight；Intervention 已承接完成、教师发布/反馈与任务关联家长提醒。LearningPlan 已拥有候选归一化、优先级、版本和家庭约定；中立 Calendar policy 为唯一严格本地日/range 算法 owner，生产固定 Asia/Shanghai；Dashboard 今日学习只读其计划投影 | 继续切换学生其他画像字段及家长看板/通知；学科教师/助教在真实班级—学科映射完成前继续失败关闭；继续收口任务创建/反馈和其他旧进度写入 | 黄 |
| 稳定内容供给 | `ContentSupply` v1、Prisma/In-memory Adapter 已建立；V2 三种 Ask 模式只消费稳定引用和失败态，缺少供给模块时失败关闭；内部 ContentAccess 已按角色隔离学生关系授权，家长/教师 ID 碰撞默认拒绝、显式授权仍可用 | 逐条收口 V1 Ask、原始查询和导入命令；保持解析/RAG/ORM 私有 | 黄 |
| 前端测试基线 | #449 当前隔离工作树的共享画像 Module 类型检查、生产 build 通过；其新增回归通过。`learning-insight-summary.spec.mjs` 另有 4 条既存、与 #449 无关的页面源码断言已落后于当前页面结构，未为使其变绿而修改。当前集成 worktree：9 个文件 63/63 通过，`npx vue-tsc --noEmit` 与 `npm run build` 通过；Chromium 实测 Dashboard 1440×1000、390×844 均无横向溢出、无 console/page error，今日学习标题恰 1 次且 main/optional/承诺计划可见，三张截图已更新 | 继续为家长看板/通知和权限降级路径补回归覆盖 | 绿 |
| OCR 测试基线 | 3 个文件；8/8 通过 | HTTP Adapter 的成功、超时和降级路径持续覆盖 | 绿 |
| AI 网关测试基线 | 网关 9 项 Chat 契约通过；业务侧 Chat Port + V1 SSE/V2 非流式默认关闭试点通过 | 先按发布审批配置灰度；`/v1/embeddings` 仍待迁 | 黄 |
| ADR 索引 | 已建立 | 新难回退决策可发现、状态明确 | 绿 |

## P1 关注项

- #1082 A0 整合候选尚未发布：能力证据升级 v2 后旧证明须重验，旧无 binding 的执行仅保留历史、不自动续跑。主备独立合成核验不代表真实供应商或不可变模型版本已验收；实际启用前仍须核验当前主备配置及教学效果。范围和本地证据见 [A0 记录](docs/acceptance/2026-10-23-issue1082-a0-review.md)。

- 2026-10-07 #1038：完整题面先显示与持久参考任务已在独立分支实现，真实PG任务/版本/并发专项10/10通过。v12 正式源码真实 Vue/Nest/PG/模型验收已完成：主轮22条学习路径通过，收录断言与重载驱动故障保留并修正后通过；6696eeef补测3/3。主轮18次单题首现P75为2443.75ms，全部22次学习点击至首句P75为2117.75ms；不是新的配对提速实验。报告见 `docs/acceptance/photo-study-latency/source-first-production-20261007.md`。首次独立审查要求的原始证据和pending收录入口已补齐。生产4938最终真实模型两宽立即学习/收录4/4且命令exit0，保留前轮清理143；ff44ef09默认业务模块CI已全部通过（Chrome264/264零跳过），生产代码保持4938，随后仅追加证据文档。2026-10-08第二轮独立Standards通过，Spec发现非Flash空解析回落问题；已补持久参考和编辑重识别修复；2bd19a9e默认后端CI通过（PG36/36、后端696通过/16环境跳过、构建通过），前端继承ff44验收。原失败与完整日志已归档，最终独立重审及PR结果继续记录Issue #1038。尚未合并或部署。原型固定模型90单题配对首现P75减少31.775%，不代表整条解题流程或每次请求均快三成。Spec：`docs/specs/2026-10-07-photo-source-first-production.md`。

- 2026-09-05 数据飞轮审查：沿用 cc43f4d0 固定基线，合成复现并发旧计算覆盖新画像（2→1，重复新事件不修复）、强化结果不进入诊断/测评计数、最近 200 条共享上限漏掉旧薄弱点；重复事件仍全历史重算。未做真实数据库并发或生产状态复查；事实更正与推荐版本追溯另有设计缺口。仅评审，未修复/发布，见 `docs/audits/2026-09-05-data-flywheel-adversarial-review.md`。

- 2026-09-05 RAG 对抗性审查：固定已发布 cc43f4d0，7 项合成方法级复现确认新版切片 ID 与旧表冲突导致错误引用、语义新旧混读、旧向量为空时阻断新版，以及完整问题/片段日志；另确认整库就绪与关键词主导排序行为。生产版本表仍为空，未宣称线上已触发新版缺陷；本轮仅评审，未修复或发布。详见 `docs/audits/2026-09-05-rag-adversarial-review.md`。

- 2026-09-05 DeepTutor 隔离教学试验：程序预检索、无依据掌握结论的整句过滤/拒绝、纠错先回应后取题已落在 `prototypes/deeptutor-core-lab/`；12项离线回归通过，真实本机模型四轮运行完成，另完成正反纠错补测。但第三轮将最大公约数与最小公倍数混淆，一次一问及简洁表达也未稳定达标。教学质量仍未通过，不接正式学生路径；正式RAG、评分、画像及生产配置未修改。详见该目录 `PROJECT-RULES-TEST-RESULTS.md`。

- 2026-09-04 模型配置范围收敛：按阿磊要求撤下独立 New API 后台/目录接入/部署模板，保留向阳现有模型页、超级管理员权限、配置变更重测、学生可见设置及默认优先。默认地址已修正为完整提供商调用路径。定向 23/23、原指令库真实测试库回归 15/15、前后端类型检查和构建通过。线上业务健康接口可达，但公开前端包 `index-DQukVVVL.js` 未注册 `/admin/login`，该 URL 会落回普通登录页。工作区已有三文件最小入口修复，已验证点击与直接刷新均进入管理员页；尚未发布、尚未创建线上账号。见 `docs/AI模型与超级管理员配置.md`。

- 2026-09-04 AI 教练指令库：现有超级管理员统一配置通用/教材指令，PromptAdmin 通过窄读取 Interface 提供自动选择与不可变版本，会话 CAS 固定当前版本；V1 SSE/普通问答共用配置路径。独立 PostgreSQL/真实 HTTP/Nest 装配新增 15/15、相关后端定向合计 30/30、前后端类型检查与构建、Chromium 1440/390 发布→新建无教材对话路径通过；模型为确定性夹具，真实模型及线上未验收。生产须先应用 additive migration 并配置现有 V1 Gateway alias；新路径附件尚未接入。既有删除夹具与 Gateway 测试文件类型错误另见 `docs/AI教练指令库配置方案.md`。

- #12 已实现后端 `CollaborationReminder`：三端浅 HTTP 只经根 public/v1；提醒事实、固定回执、senderKind 幂等/own-outbox 隔离、事务内 guardian/head-teacher+任务归属重验、CAS 与安全时间线均归本 Module。additive migration 未实跑，未连真实 PostgreSQL，前端交互验收另行进行；最小核心/HTTP happy-path、Prisma validate、tsc 与 backend build 通过。

- #28 正在实现学生自然周/月自动总结与迟到证据 revision 的后端私有链：Schema/migration 仅 additive；自动 cursor、refresh intent/inbox、job trigger/business key、Evidence committed-fence 与唯一 Summary Pump 均不扩张角色 HTTP、提醒或前端。真实 PostgreSQL migration、shadow student 与部署仍是合并后的 rollout gate，尚未执行。

- #23 教师干预 V2 后端已收口：ContentCatalog scope resolution/claim、Intervention V2 processor、14 路角色 HTTP、完成事件、follow-up 生命周期、replay/reconcile 与 additive migration 已接入；默认/非法 mode 失败关闭，`shadow` 仅服务端 allowlist actor 可用，#11 发布/反馈兼容不受影响。Sol 定向 58/58、Prisma validate/generate、tsc、backend build 通过；专用 PostgreSQL 已从 `origin/main` schema 建基线并验证本票 migration 及三个关键唯一约束。前端和 #24/#20 仍属后续票，生产未切流或发布。
- #43 已实现为默认关闭的教师班级任务批次 V2 读侧：班主任每页重新授权，Prisma Store 在 read-only repeatable-read snapshot 内以数据库 as-of、source fence、keyset 和集合读取返回全班历史批次；V1 worklist 保持兼容字段。显式 V2 仅 enabled；shadow allowlist 仅对省略-contract 的 V1 内部比较并记录脱敏差异。缺 fixed target（包括历史 publication）时 denominator/unknown 为 null、completeness unavailable，历史 display snapshot 为 NULL 时同样不补写；未切生产。上线顺序为 additive migration → 兼容二进制/mode off → 按需 enabled，回滚先 mode off 再回退二进制，保留新增列/索引。

- #109 已在根 `ContentCatalog.listTeacherAssignableScopes` 激活教师授权后的可发布范围读侧：先经 LearningAccess 证明班主任—班级关系，再按 off/shadow/enabled 与服务端 allowlist 读取 active binding、ready immutable version 和同一有效项目 class/course/KB 交集。结果只含 stable refs 与展示白名单；15 分钟 HMAC cursor 绑定班级、规范化搜索和 course/lesson/binding keyset，直属 lesson 知识点才可输出。无 Schema/migration、无前端、无任务发布写入；启用分页必须配置至少 32 字节 `TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET`。

- #48 已交付家长端错题概览：LearningProjection 在授权后聚合 `WrongQuestion` 的学科/知识点去重摘要；未授权 Source 零调用，授权后异常统一 unavailable，孩子展示名只来自 `User.name`。无 Schema/migration；学生端仍是唯一单题错题本和订正入口。

- #108 已由 Courses Admin 拥有 lesson 与 immutable ready versioned range 的正式 binding：管理命令只用 stable refs，新 ready 不自动替代，显式替代/退役保留历史；知识点重绑只影响未来父级。数据库复合 FK/Restrict、active/permanent unique、有效 course/lesson/ready trigger 与 actor/key 幂等失败关闭；runtime/HTTP 6/6、真实 PostgreSQL 3/3、Prisma/tsc/build 通过。教师可发布范围仍待 #109，不能直接读 binding 表。

- #49A 已建立未接 HTTP 的 `LearningAssetOwner` 内核：私有 ingress、内容检测、durable receipt、单 usage、owner-scoped revocation capability 和 intent-only cleanup 统一归属 Learning Core；scope callback 后失效，worker 以数据库租约领取并在删除前复核精确 target。专用真实 PostgreSQL + 文件系统定向 5/5、migration deploy、tsc、backend build、Prisma validate 通过。`PaperAssessmentAttempt` 与 DocumentVersioning 完全隔离；#49B 才能把会话 participant 接入同一 transaction，当前不能称为聊天附件已上线。

- #128 已把默认关闭的版本化创建切换收口到 `DocumentVersionWriteCutover`：普通上传、preview confirm 与 ZIP member 启用后只经该 owner；KB/hash reservation 复用单 logical root，每条 online/archive/member identity 以独立 receipt 管理。receipt、version 与 immutable source 原子 begin，claim/reclaim、artifact、promote/failed 同时 CAS receipt 与 attempt；opaque versioned source 只经受控读取，删除在任何 cleanup 前失败关闭。专用 PostgreSQL migration 与定向契约 8/8、tsc、backend build、Prisma validate 通过；默认仍关闭，未回填生产。

- 八年级数学教材 RAG 学习教练 T1 已在隔离恢复库完成验证：上下册 legacy 教材经 ADR-0016 审计回填为 2 个 ready generation，整本书测试课程有 14 单元、67 课时、67 条 active binding，断链 0；未自动创建 `KnowledgePoint`。聚焦回归 43/43、backend build 与仓库安全检查通过。该结果不是在线生产部署；T2 仍需审核原子知识点目录与教材约束题目供给，T3 才接首次学习判断、课前/课后测、苏格拉底引导、错因补救、反思卡和行动追踪闭环。后端全量当前仍有与本票无关的既有基线失败，不得宣称全量绿。

- #53 已交付家长单孩子安全任务摘要：独立 `ParentTaskSummary` 先经 `parent_task_summary.read` 授权，再通过 Intervention 两个受限 reader 读取同一孩子共享的 reminder/task 事实；`LearningReminder.parentId/message/reply` 不进入新 DTO、cursor 或前端状态。AES-GCM opaque destination/cursor 绑定当前家长、角色、孩子和 view，列表固定 20 条并冻结 asOf；旧 `/parent/reminders` 保持兼容 outbox。

- #57 已增加家长学习概览内的只读历史完成日历：`ParentTaskSummary` 通过 LearningPlan 唯一 `LearningCalendarPolicy` 取得 Shanghai 本地日、窗口、`throughLocalDate` 与稀疏 revision，再经 Intervention 的受限 calendar reader 返回月计数和日期安全详情；scope/日期 cursor 是绑定家长、角色、孩子、view、revision 与 `throughLocalDate` 的 AES-GCM opaque token。`StudyTasksDaily.learningLocalDate/learningTimezone`、`LearningCalendarRevision` 与审计回填 migration 为 additive schema 迁移，并保留滚动发布/旧二进制回滚兼容 trigger：旧 writer 未给日历字段或只改 `task_date` 时按固定 Shanghai policy 补齐；任务完成、计划物化、教师发布和复测排期已在各自事务内写 revision。专用 PostgreSQL `issue57` 实际验证 UTC-naive 15:59/16:00 Shanghai 边界、旧 INSERT/UPDATE trigger、审计/NOT NULL/index/FK、revision rollback 与 reader 排序；Sol 已验证 1440/390 Chromium 无横向溢出和浏览器错误。

- #63 已完成后端家长未来学习日历安全读契约：同一 `ParentTaskSummary` 提供固定 Shanghai 今日+6 总览、日期和逾期详情，公开 future DTO 只含 pending（逾期项额外含 localDate）；scope/cursor 每页重授权并重检 policy/timezone/revision，Intervention 既有 calendar reader 在任何输出前以固定批次集合查询校验截至窗口的 pending/completed/skipped 来源矩阵与完整复测因果链。无 Schema/migration/任务写入。Sol 已以 `ISSUE63_DATABASE_URL=postgresql://daoer@127.0.0.1:55472/issue63` 实跑 #63 PostgreSQL 1/1（同文件 #57 因变量缺失 skip）、定向 91 项为 90 pass/0 fail/1 无关 #57 skip、真实 HTTP smoke 1/1，tsc/build/prisma validate 均通过；受限沙箱 `npm run test:ci` 为 755 项中 747 pass、3 个 loopback EPERM、5 skip，沙箱外三个 loopback 3/3 通过。`pre-release-check --ci` 仍被干净 worktree 缺既有 `backend/reports/**` 教材夹具阻断，非本票修复范围，不能表述为全绿或已发布。

- #65 已增加只读 `guardian_family_agreements`：LearningPlan 是唯一读取用例 owner，先由 LearningAccess 的 `family_agreement.read` 授权，再从 FamilyAgreement 投影脱敏 DTO；首次页以 PostgreSQL REPEATABLE READ 写入 15 分钟私有 snapshot，cursor 只含签名的 snapshotRef+position，续页重新授权并复核 owner/孩子/到期。migration `20260828020000_add_guardian_family_agreement_page_snapshots` 为纯新增，生产须先 migrate、设置签名密钥再发布；专用本机 `/issue65` 库已实际验证 migration 后的跨实例续页、TTL 级联和约束，1440/390 Chromium 验证四态与改期双时间可读且无横向溢出或浏览器错误；未操作生产数据库。

- 试卷评测已建立学生本人和经班级授权教师的同一 `LearningUnit` intake/确认命令；`PaperAssessmentAttempt` 只保存未确认 OCR 候选和操作审计范围，确认后才走既有微测、错题和 LearningEvidence/Outbox 链。生产只在 `OCR_SERVICE_URL=http://localhost:3090/ocr` 时把单个不超过 10MB 的 PDF/JPEG/PNG/WebP 私有临时文件发送给本机 OCR，禁止重定向并在完成或失败后清理；其他目标、目录逃逸、符号链接和超限内容失败关闭。
- `learning-core/public/v1` 已激活 LearningUnit、LearnerCourseJourney、LearnerCourseProgress、WrongQuestionBook、Intervention、LearningPlan、LearningAccess、LearningProjection、ContentSupply、LearningEvidenceReader 和 LearningEvents；未来 Module 可直接完成本人课时、读取课程旅程/错题订正清单、读取/提交今日学习计划与家庭约定、授权投影、读取事实或订阅版本化事件，不经过角色 HTTP。
- LearningPlan（ADR-0009，issue #19）已拥有候选归一化、固定优先级、Asia/Shanghai 本地日期、当日版本、领域 target 与家庭约定生命周期；计划项物化只经 Intervention `materialize_plan_item` 窄命令，任务状态仍由 Intervention 独占。`StudentPlanChoice` 只可复制当前已验证候选的稳定 target：按 learner+`localDate`/`timezone` 保存严格快照，`PrismaStudentChoiceCandidateSource` 只投影未消费记录；`(learner,idempotencyKey)` 和 `(learner,localDate,candidateKey)` 唯一约束配合 transaction advisory lock 收敛同键重放、异键候选复用与 P2002 最后防线。物化回写 task 后 `consumedAt` 防止 choice 回流/二次物化，跨日不屏蔽原候选。学生 Dashboard 的「今日学习」唯一来源为 `GET /student/today-learning`；migration `20260826190000_add_learning_plan` 为纯新增五表，尚未应用生产。
- Intervention 生产装配已由 `LearningCoreNestModule` 拥有，真实 Nest 上下文已验证未来 Module 只导入该核心 Module 即可注入并执行 `INTERVENTION`，任务、LearningEvidence 与 Outbox 共用原始 Prisma 事务；`LearningRuntimeNestModule` 不再 import Intervention Handler/Prisma Processor，仅保留 Legacy LearningUnit 组合。
- V1 SSE 与 V2 非流式已具备 `provider:modelCode → alias` 的默认关闭 Gateway 试点；生产未配置/未切流。
- P2-A/P2-C 已建立 LearningEvidence 单一 Interface 并接入 Ask/微测/阐述/间隔复测/订正/变式题/课时完成/每日任务完成；复测任务以初步掌握事实形成独立 cycle identity，通用完成路由不能绕过复测因果链，不同幂等键并发由 task 级事务锁防重；课时完成已由 LearnerCourseProgress 接管，`StudyRecord`、`lesson_completed` 与 Outbox 同事务，共享完成反馈也不再向 `/student/task-feedback` 写估算画像；错题订正 HTTP 已新增 canonical `resolved` 并保留旧 `isMastered`。后端兼容写路由/旧表、其他任务创建及旧写入仍在，不能表述为全部学习事实已收口。
- #19 第二刀新增 `LearningUnit.read(spaced_retest_questions)`：只在当前学生、pending `spaced_retest` task、lesson/cycle 因果和第 3—7 天窗口全部一致时，从同轮 3/3 微测事实投影恰好三题。`GET /student/lessons/:id/spaced-retest?taskId=&cycleId=` 与 LessonPractice 复测模式只消费这条安全投影；答案、解析和选项正确位不出核心，提交继续走既有 POST。
- P2-B 已建立 ContentSupply 稳定内容引用，V2 semantic、outline、section-location Ask 已统一切入且不再保留角色服务直连旁路；内部 ContentAccess 只有学生身份可继承学生项目/班级教材绑定，家长/教师必须显式授权，避免相同数字 ID 越权；V1 Ask、原始查询和导入编排仍在兼容窗。
- `LearningCoreNestModule` 已导出 `CONTENT_SUPPLY`；模型 Adapter 注册和大纲解析依赖已由 `RagModule` 自身显式装配，不依赖 AppModule 的导入顺序。
- `learning-evidence.recorded.v1` 已通过事务型 Outbox 交付给最小 LearnerInsight；Insight 仍不对角色暴露。LearningProjection 已内部消费 LearningAccess 的 `learner_full | guardian_summary | instructor_summary`、teachingScope 和字段策略，家长不见 evidenceRefs/单证据计数，仅学科教师在缺少可证知识点—学科映射时失败关闭；学生、家长与教师 `learning-insight` 是三个角色 HTTP 生产调用方，只 import 根 `public/v1` 并通过外层 `common/learning-core-http.ts` 转换追踪上下文与 HTTP 错误。#21 阶段总结代码已包含私有 job pump、冻结 Evidence fence、不可变三角色 snapshot、事务 Outbox、授权 Projection 与学生五路 Adapter；本轮未执行 migration、真实 PostgreSQL 或 HTTP 回环，所以尚不能表述为已生产验证。家长/教师 HTTP 与页面、自动周/月调度、通知消费者和前端切流仍未实现；旧 `/student/report` 保留兼容响应并只新增脱敏访问计量。
- 认证 access/refresh Token 已绑定服务端确认的单一 `activeRole` 且严格区分 `type=access|refresh`；登录、刷新、切换和每请求 JwtStrategy 都重新核对数据库角色，学生/家长 Controller 由全局 ActiveRole Guard 失败关闭。前端切换开始进入 transition，阻止所有资源提交；只有对应成功响应能原子替换双 Token 并推进新 epoch，失败、401 或登出才清空会话，旧凭据、家长清单、画像与提醒响应不得回填。普通学生注册创建同一用户的 `student + parent` 角色，前端本地角色只作镜像。LearningAccess 对同 ID 双角色返回 `shared_self` 且不访问亲子关系记录，Dashboard/Report 仅显示本人 `guardian_summary`，独立家长继续返回 `guardian_binding` 多孩清单与选择；两者都只进入 `guardian_summary`。
- `StudentService` 仍同时承担聊天、练习、错题兼容写入、任务、报告和来源文件访问；错题列表、271 行课程旅程读实现与 57 行课时完成/进度写实现已迁出，但 Interface 与剩余实现仍过宽。
- 共享 `AppMainLayout` 已在 768px 以下使用默认收起的导航抽屉，并在遮罩点击或路由切换时关闭；学生与教师 390px 真实渲染已验证不再被固定侧栏挤压。部分旧页面仍需逐页优化自身的窄屏信息密度。
- 多个业务 Module 仍直接注入全局 Prisma；LearningEvidence 与内部 Insight 已拥有单一写入者，旧 `StudentPortrait`、任务创建/反馈和角色投影仍未归一。
- `knowledge-admin`、`document-parser`、`outline`、`blockify`、`rag` 和 `ocr` 形成高耦合导入链，需通过教材导入用例而不是目录名验证改动。
- 文档数量多且存在大量历史交付副本；治理审计将其标为疑似孤儿文档，当前先通过地图声明真相层级，不做批量删除。

### 本地在制｜2026-09-13 错题自然对话（#597）

独立工作区已实现四步自然流式对话、先存原图、消息/草稿恢复与持久后台整理。原版界面适配已完成；真实模型与故障模拟使用不同测试库，验收详情见下文。尚未做线上验收或多学科模型质量评估。最终测试明细见 `docs/wrongbook-conversation/VALIDATION.md`，不以此替代当前生产状态。
