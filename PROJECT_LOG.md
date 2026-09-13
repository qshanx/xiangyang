# PROJECT_LOG.md —— 只追加变更历史

## [2026-09-11] fix | 教练未发送草稿的离开保护（本地）

增加刷新/关闭前原生提醒与站内离开确认，覆盖文字、附件、上传中、修改中的问题及其他会话内存草稿，不增加浏览器持久化。Computer Use 发现左侧导航先递增重置版本导致取消离开仍丢草稿，教练入口改为先走路由守卫，重复点击当前入口不重置。真实 Chrome 验证刷新取消保留原文、修复后 Esc 取消离开保留原文、切换其他会话后仍保护后台草稿、明确放弃可离开、空草稿可直接刷新。前端 15/15，构建通过；未部署。

## [2026-09-11] fix | AI 教练第二轮 Computer Use 用户路径修复（本地）

真实操作新建项目、选教材、分数题提示/追问、TXT 上传读取、编辑重问、反馈与历史、重命名和缩放窄屏。修复反馈首次写入提前读取版本、历史投影漏 id；隔离演示库补齐既有迁移要求的延迟外键。修复编辑 Shift+回车误发、重问丢附件/局部历史漂移，保留底部草稿；统一回答操作栏、附件对比度、搜索恢复和输入焦点；修复中等宽度发送按钮挤出、窄屏点当前会话不收起。前端 11/11、后端 21/21，前后端构建及真实用户路径复测通过；移动真机、图片识别及其他文档格式未覆盖，未提交/部署。详见 docs/specs/ai-coach-ux-audit-fixes.md。

## [2026-09-11] fix | AI 教练六项用户体验修复（本地，未部署）

侧栏短标题与日期、选中文字引用追问、几何边长与等长标记、教材弹层键盘与配色、生成中确认停止后切换、项目设置入口已更新。按 UI/UX 技能校验可读性与焦点行为；Chrome 实际调用 DeepSeek 验证引用短讲、完整几何图及历史回放、停止确认与取消路径。8 项前端及 18 项后端定向测试、前后端构建通过。主动停止的半段回答仍不保存，弹窗已明确告知；移动端、上传识图和生产环境未验收。详见 docs/specs/ai-coach-ux-audit-fixes.md。

## [2026-09-11] dev | 隔离本地测试数据库与学生登录

新建独立 PostgreSQL 16 数据目录与 55479 端口，初始化演示库和现有三角色演示种子；未接触原 3001 服务与其数据库。测试后端 3019、前端 5189 均仅监听本机。Vite 支持显式测试 API 地址，后端支持 APP_HOST，默认值保持不变。后端构建通过，Computer Use 用演示学生账号实际登录进入 AI 教练页面。具体入口与重启方式见 docs/local-coach-test-environment.md；真实模型回答未验收，数据仅供临时测试。

## [2026-09-11] fix | 登录失败原因展示（未部署）

用户与管理员登录页不再覆盖全部错误为账号异常，使用白名单映射区分网络、超时、服务异常、频率限制、账号密码和角色不匹配；不透传内部服务诊断，不暴露账号存在性。空输入提示明确，账号栏改为账号或手机号。错误分类测试和前端构建通过；未更改认证规则、凭证或数据库，尚未验证用户账号登录成功。

## [2026-09-11] UI | 对话输出减框与操作细节（未部署）

按确认范围移除普通公式外框；用户编辑改为消息右下 SVG 按钮，键盘聚焦可见、手机常显 44px 触控入口。项目计数明确为“个对话”，展开空项目显示暂无对话，统一折叠图标尺寸。学生输出偏好改为简单问题短答、复杂内容按需分段，保留诊断式教学边界及学生明确格式要求。前端构建、3 项浏览器回归和后端 6 项提示词/流式测试通过，手机常显补充回归通过。截图为合成回答，真实模型遵循效果尚未验收；未部署。

## [2026-09-11] UI | 按确认方案改为项目分组列表（未部署）

参考用户提供的智能少年截图，去掉树形引导线与选中侧边条，项目标题显示实际对话数；组内紧凑缩进，组间增加间距，普通对话标题与学习项目同级对齐。保留右上角统一新建、项目上下文继承以及普通对话折叠。构建与 3 项浏览器回归通过，使用本地合成数据检查桌面截图，未部署。

## [2026-09-11] UI | 左侧项目与对话层级（未部署）

去掉父项目重复选中底色，保留粗体文件夹标题；子对话增加缩进与树形引导线，选中背景归于当前对话行。普通对话与项目区增加分隔线及组间距，不改变新建、切换和折叠逻辑。3 项浏览器测试与构建通过，检查本地桌面截图；测试覆盖手机宽度和深色模式。

## [2026-09-11] UI | AI 教练阅读宽度与导航自查修复（未部署）

限定 AI 教练路由使用统一 SVG 导航图标和绿色选中态，其他学生页面保留原样。回答卡片限制为 900px，解除旧正文 68ch 限宽，公式、提示和几何图居中区域与正文共享卡片宽度；保留已确认的宽输入框。自查修复深色模式导航白底与新建项目文字对比度。构建通过；4 项浏览器集成测试通过，覆盖项目新建路径、富文本、几何图、桌面和手机；深色模式补充断言再次通过。截图使用本地页面与合成 API 内容，不代表真实模型或线上验收。

## [2026-09-11] feat | AI 教练对话接入受限几何 SVG（未提交、未部署）

接入固定 MIT Geometry DSL 源码快照 `c7ee10030c175acad792ba82b53af540f2b578f8`，保留许可证；采用受限计算与安全 SVG 图片输出，兼容旧图协议。补充后端输出格式约束，不改教学业务指令及数据。前端图形/富文本定向 16 项、后端提示词与流式定向 6 项通过，前后端构建通过；浏览器隔离 API 测试验证实际发送、图文混排、刷新回看及 1440/390 宽度。前端全量 256 通过、29 条件项跳过。未连接真实模型、未部署；不宣称自动证明或题图语义校验完成。

## [2026-09-10] UI | 学生端模型名称统一（未提交、未部署）

按用户确认使用 DeepSeek、GPT-5.6、GLM-5.3、Kimi 展示名称，隐藏已确认的直连/ERGO/智谱接入注记；其他版本及有意义的变体名称原样保留。弹窗标题统一为“切换模型”，底部入口、列表、成功及等待提示共用展示命名，Seven 老师身份不变；不修改模型 ID、后端配置与路由。依照 Impeccable clarify 保持术语一致。新增两项命名单元测试；前端回归 247 通过、25 条件项跳过，定向 Chrome 合成 API 测试另行通过，覆盖四种窗口宽度及切换失败/重试，构建通过。已查看桌面和手机宽度截图；未进行实体手机、真实模型或线上验收。

## [2026-09-10] UI | 老师选择面板参照确认截图优化（未部署）

将老师列表改为复用 Element Plus 的居中选择弹窗，名称与后台 usageTag 分行显示；无用途标签时不编造模型能力。选中项改浅绿底与勾号，增加关闭按钮、键盘焦点恢复、切换等待保护。未新增模型、智能体分页或免费标记。合成 API 的浏览器验收覆盖四个选项、切换后的勾选、方向键/Enter/Escape、手机边界、失败保留原模型和重试。常规前端回归与构建通过；未部署，真实教材回答质量不在此次视觉修改范围。

## [2026-09-10] release | 轻量聊天输入区与项目侧栏上线

用户明确确认本次无 CI 前提受限直发后，非强制推送并发布 `61126d719ecdedfe8ab4a1f299b2f80b37be278c`。固定发布程序成功，服务器源码已切到该 SHA；数据库恢复点 `/data/xiangyang-backups/20260910T083248Z-pre-61126d719ecdedfe8ab4a1f299b2f80b37be278c`，dump 61,756,269 bytes；84 个迁移均已应用，无待执行迁移。公网 health operational / database connected；发布程序的临时学生、八年级课程、普通无教材对话、流式和非流式问候验收 PASS。真实线上静态页面通过合成 API 数据的 Chrome 布局与菜单测试（1440/1024/390/320px），不将其当作真实教材 RAG 验收；本次未复验真实教材回答质量。用户共享工作区及其他发布目标未改动。发布日志 `/private/tmp/learning-ui-production-release.log`。

## [2026-09-10] UI | 输入区减重（未部署）

按用户截图反馈使用 Impeccable quieter 流程：快捷提问移到输入框外并弱化为文字入口，去掉双层边框、阴影及工具按钮底色；文本输入在前，上传/教材/老师选择/发送收进下方工具行。保留文件选择、教材范围确认、键盘发送换行、流式停止行为。空白桌面输入框小于 120px，Chrome 四种宽度检查无横向溢出；快捷提问、上传入口、教材/模型面板、普通流式与停止测试通过。未发布，使用合成接口验证，不代表真实教材回答质量验收。

## [2026-09-10] polish | 使用 Impeccable 精修学习侧栏（未部署）

依据既有 Meadow 主题统一菜单、文件夹、展开箭头的图标及文字/焦点色；修复项目内选中态覆盖、菜单展开后入口淡出和重命名未自动选中文本。补齐长名称完整提示、无普通对话提示、手机 44px 展开点击区域、减少动态效果偏好。合成接口 Chrome 测试覆盖 1440/1024/390/320px、长标题、菜单保持高亮、重命名焦点与取消、清空取消不写入；浏览器未捕获脚本错误。常规前端 245 通过、25 条件项跳过，定向浏览器测试单独通过，前端构建通过。无实体手机/其他浏览器/真实教材回答验收；未提交或部署。

## [2026-09-10] UI | 按确认的精简方案重做学习侧栏（未部署）

历史列表改为桌面 40px / 手机 44px 单行；日期仅悬停或聚焦显示。项目使用统一文件夹图标，去掉计数和常驻“要求”；教材与学习要求、会话重命名和删除改用既有 Element Plus 弹出菜单。项目新建保留轻量文字入口；清空所有对话移到对话管理菜单，保留原不可恢复确认。新增菜单打开、重命名取消、清空取消不写数据及项目设置入口浏览器检查。使用 Impeccable 精简流程记录产品约束，未更改后台与发布状态。

## [2026-09-10] fix | 学习项目侧栏与输入区对齐参考交互（未部署）

在独立发布工作树修正项目被长历史埋没的问题：项目置顶、独立展开、项目与普通历史分区滚动，保留项目会话重命名和删除入口；上传、教材计数和老师选择收进紧凑工具栏，保留绿色主题。新增真实 Chrome 布局回归：100 条普通历史场景先复现失败，再验证桌面 1440px / 手机 390px、展开、上传入口、教材面板、模型面板和 Shift+Enter。前端常规测试 245 通过、25 浏览器条件项跳过，新增浏览器项单独执行通过；前端构建通过。使用合成接口数据，未验收真实教材回答质量；未提交、推送或部署，共享工作区未改动。

## [2026-09-10] 发布 | 学习项目与跨学科对话上线

阿磊明确授权接受现有 CI 失败风险后，通过既有受限发布器上线 `8849f7f7`，保留最新生产修复。数据库备份与追加迁移成功，普通/流式问候和真实项目接口快照验收通过；浏览器实际页面与教材问答质量未重新验收，未宣称全仓绿色。恢复点和完整范围见 `artifacts/learning-projects-release-20260910.md`。共享工作区其他改动保留。

## [2026-09-10] 发布候选 | 独立整理学习项目与对话

基于 origin/main `2e1189e9` 移入本次功能，保留主分支流式、教材上下文和教师任务更新，未覆盖共享工作区。前端 245 项、后端定向 33 项、真实 PostgreSQL、追加迁移及 HTTP 项目快照验收通过，前后端构建通过。后端全量仍有共有门禁失败，浏览器连接不可用；未推送或发布。详见 `docs/specs/ai-coach-learning-projects-release-candidate.md`。

> 每个有意义的事件使用一个标题：`## [日期] 类型 | 一句话`。旧事件不改不删；任务、负责人和排期由 Issue Tracker 管理。

## [2026-09-07] feat | 课时五步学习闭环（本地验证，未部署）

五步流程改为同一页、服务端硬门禁：第一步读取同课程实际 AI 学习会话决定固定三题复习或首次学习；第二步逐知识点两次关系表达、AI 判定和刷新恢复都写入进度事件；第三步读取已审核固定题库题型归纳；第四步按整课知识点固定 3—5 题、排除本轮课前题，并复用既有简答判定和错题订正；第五步保存卡点、易错点和下一次行动后才完成。关系答案不会返回浏览器，教师/家长仅可读取安全摘要。题库不足时学生入口失败关闭，不再实时出题。新增 additive migration、ADR-0021 与接口契约。定向后端测试 14/14、Prisma validate、后端 Nest build、前端生产 build 通过；未执行真实数据库迁移、未连接真实模型、未部署。

## [2026-09-05] feat | #511 增加学生画像与测试 RAG 证据数据库底座：已判分作答及其知识点权重以追加式事实保存，画像按学生×知识点生成保留历史的算法版本快照；命名测试的每道题可在发布前绑定同课时 active 教材范围、ready 文档版本和文本块，发布后证据不可改写。迁移为 additive，专用本机 PostgreSQL 题库迁移加本迁移 2/2 通过；未接入学生作答 HTTP、画像聚合或运行时 RAG 读取，未写生产数据。

## [2026-09-05] feat | #511 新增公共题库的教材版本、导入批次与命名测试数据库底座：题目正文继续只存 `Question`，新增可空正秒数预计作答时长以兼容历史题目；`QuestionImportBatch` 记录来源、AI 分类候选与教师确认，`QuestionSet`/版本 item 固定测试编排、排序和内容哈希；批次和测试写入时数据库拒绝跨课程、跨题库和重复编排，已发布测试版本不可改写。迁移为 additive，未写生产数据；专用本机 PostgreSQL 基线加本 migration 验证通过。

## [2026-09-05] feat | #511 教师任务的 Markdown 导入现在要求“命名测试 + 固定 5 题”：同一教师已授权课程、课时和主知识点内，上传后在同一事务创建确认导入批次、已发布题组及版本 item；重复来源文件按批次重放，不新增题目。预览只接受该批次 opaque ref，逐题复核当前内容版本/哈希和授权范围后，按上传顺序建立题组快照并由发布事务认领；不再从同知识点的公共库存重新排序取题。前端在上传时收集单元/期中/期末/自定义测试名称，未导入批次不能生成五题预览。版本化教材范围仍沿用 V2 task target 的 `documentVersionRef`，未部署生产。

## [2026-09-05] fix | 本地补齐错题费曼复述门禁并实测线上延迟

在旧版兼容辅导服务内加入三项学生解释证据和同次分轮复述范围，空泛确认/单独答案不放行，错误回具体补讲，模型评估沿用原一次调用。没有改动数据库 Schema、公共教练接线或模型配置。合成线上识别48.35秒，确认0.293秒，首轮辅导17.412秒后503；只确定等待整套材料、非流式与模型路径差异，具体上游失败仍未定位。详见 `docs/audits/2026-09-05-wrong-question-feynman-latency.md`；本次改动未发布。

## [2026-09-05] release | 按阿磊要求准备旧版错题辅导测试发布

保留错题本弹窗核对与独立单题辅导页，不实施聊天内核对的新建议。后端定向 23/23、前端定向 16/16、双端构建通过；已知题干编辑材料不同步、空泛复述门禁和共享会话接线缺口详见 `docs/audits/2026-09-05-wrong-question-test-release.md`，不宣称完整 Spec 验收通过。发布脚本仅额外移除旧的数据库自动恢复调用，数据库不可用即停止，恢复必须另行授权；`bash -n` 通过。正式切换结果另行记录。

## [2026-09-05] refactor | 生产发布暂收敛为国内中转模式：手工 SHA 发布仅预检、备份/迁移、切换国内业务服务并执行业务验收；不再部署、探测或依赖未启用的国外自建 AI 网关。`FOREIGN_AI_GATEWAY_URL` 保留为国内业务运行时的历史命名中转基地址，模型凭据与路由不进入 GitHub Actions。

## [2026-09-05] feat | 学生错题本新增题图识别私有草稿、确认后公共题库 1+5 入库和五题全对闭环：图片只经现有 Chat Gateway 的 GPT/Kimi 多模态 alias，识别卡 30 分钟有效且可核对；公开题目仅标“学生上传”，学生答案/错因/训练记录保持私有。旧数字订正入口对该来源失败关闭，防止绕过五题规则；生产仍需配置多模态 alias 并应用 additive migration。

## [2026-09-04] fix | 基于生产 Computer Use 实测，AI 教练提示词新增单选题内部唯一正确答案自检：逐项求解 A-D，零个或多个正确答案时必须改写或改用填空题，禁止向学生展示自检过程；题型归纳结束后只能询问是否开始课后小测，学生随后明确确认才可生成第一道课后题卡。

## [2026-09-04] fix | 学生侧栏当前项移除贴边的 3px 单侧强调条，改为四边一致的轻量选中面并保持左右 12px 以上内缩；新增真实 Chrome 桌面回归，桌面与 390px 页面均无横向溢出。同步最新 main 中课程课时跳转携带学科后的旧断言，前端 223 项为 213 pass、0 fail、10 skip，生产构建通过；待走国内前端静态发布。

## [2026-09-03] refactor | AI 学习教练的正式课前/课后测试统一复用公共 `AssessmentAnswerCard`：组件只消费已创建的评测引用，呈现选择、填空、解答、草稿保存与批改结果；昨日小测由 LearningRound preview 签发上一课课时/知识点引用后创建，提交结果保留在答题卡，学生显式继续才进入当前课时苏格拉底学习。课程课时直达该选择页，不再借普通聊天文本或旧微测工作台启动正式小测；草稿队列按评测引用隔离，切换题卡不会让旧保存吞掉新卡首次答案。未发布。

## [2026-09-03] fix | 学生课时页统一通过安全富文本边界渲染 Markdown，标题、重点、列表和分隔线不再裸露作者标记；AI 学习教练将知识库、老师、附件、输入与发送收进单一响应式 composer，保留既有五条高风险交互保护与键盘可访问性。新增源码契约和真实 Chrome 桌面/移动端回归，前端 CI 新增失败 0、生产构建通过

## [2026-09-03] fix | 正式练习从普通 AI 对话收口：教师提示词不再让学生在聊天内回传作答；遗留练习话术会显示“进入可保存答题卡”。有当前学习轮次时入口复用该轮可保存工作台，否则回到课程—课时—知识点选择；题目、作答、批改仍由既有测试/学习轮次持久化，前端不从聊天文本猜题或答案。

## [2026-09-03] fix | 八年级数学历史 RAG 课程的课程树现在补齐课时导航文案，并仅在课时尚无知识点时创建同名学习主题，使学生可进入既有学习轮次和可保存答题卡。该兼容元数据只写课程侧；知识库、原文件、分块、向量和版本表仍只读，且不伪造 `CourseContentScopeBinding`。定向回归覆盖课时可学、学习主题幂等与原 RAG 零变化。

## [2026-09-03] feat | 八年级数学教材课程可在未回填原始 PDF 的前提下，从既有教材 RAG 的唯一已解析文档（有分块且有旧目录）只读建立：发布脚本只创建课程、单元和课时，并以 `defaultKnowledgeBaseId` 指回原知识库；它不修改知识库、原文件、分块、向量或版本化表，不伪造 `CourseContentScopeBinding`。目录或既有课程树歧义时失败关闭；该路径仅面向当前已批准的历史教材课程发布，原文件版本迁移仍是独立、显式审批的操作。

## [2026-09-03] feat | 同时拥有课程编辑与知识库查看权限的管理会话可从八年级数学教材知识库受控建立正式整本书课程：只接收同一知识库 current-ready 且已有目录的 1–2 个版本，所有课时写入 immutable content-scope binding 成功后才发布；课程审计 actor 始终取当前认证用户，不接受前端传入的版本或用户身份。建成的已发布默认教材课程由 LearnerCourseJourney 面向所有学生只读展示。

## [2026-09-03] fix | LearnerCourseJourney 将已发布且绑定默认教材的正式课程纳入所有学生的只读课程范围：课程列表、详情、课时、续学与 LearningRound source fence 均复用同一范围，轮次只读取该课程默认 RAG 教材；项目专属且未绑定教材的课程仍须原有直接/班级项目授权。`projectRef` 对全员教材课程缺席而非伪造项目归属；定向 Prisma 回归覆盖无项目学生的列表、详情、课时、RAG scope 与撤权复核。

## [2026-08-31] feat | 八年级数学教材 RAG 学习教练完成 T1 前置：ADR-0016 规定旧教材必须经审计快照、备份门禁和 DocumentVersioning 生命周期回填，隐藏且未被 chunk 引用的非 RAG noise 才允许确定性排除；隔离恢复库已生成上下册 2 个 ready generation，并建立 14 单元、67 课时、67 条稳定范围 binding 的整本书测试课程，断链 0，未从节标题自动创建知识点。聚焦回归 43/43、backend build、仓库安全检查通过；后端全量基线 1217 项为 1019 pass、174 fail、24 skip，失败包含既有缺失夹具、旧测试类型不兼容与受限环境 loopback EPERM，因此不得表述为全量绿或已部署生产

## [2026-08-29] feat | #108 由 Courses Admin 建立 lesson 与 immutable ready versioned range 的正式 binding：stable refs、固定锁序、幂等显式替代/退役、知识点 CAS 重绑、复合 Restrict/active unique 与只读续跑审计；不含教师发布范围或前端

## [2026-08-29] feat | #49A 建立 LearningAsset 私有附件 owner 内核：durable ingress receipt、内容检测、单 usage、opaque owner transaction、owner-scoped 撤权 capability 与 intent-only cleanup；paper intake、DocumentVersioning、HTTP 和聊天接入保持隔离，#49B 才接会话删除 UoW

## [2026-08-29] feat | #128 增加默认关闭的 DocumentVersionWriteCutover：上传、preview confirm 与 ZIP member 启用后共用 KB/hash reservation 与 durable command receipt，receipt/version/immutable source 原子 begin，claim/reclaim、artifact 和终态双 CAS；opaque versioned source 受控读取且删除在 cleanup 前失败关闭。专用 PostgreSQL migration 与定向契约 8/8、tsc、backend build、Prisma validate 通过

## [2026-08-28] feat | #106 建立 DocumentVersioning B1 不可变文档/retrieval generation、版本私有 artifact、CAS/pointer/数据库不变式、脱敏管理读侧和 policy 驱动的只读回填审计；本票仅 expand/dry-run，未切换旧写入口、未回填或激活 pointer。全新 origin/main baseline 专用 PostgreSQL migration 成功，版本/权限/回填/真实 PG 定向 37/37、既有教材/RAG 影响集 89/89、Prisma validate、后端 build 与仓库安全检查通过

## [2026-08-27] feat | #48 家长错题概览由 LearningProjection 在授权后聚合；公开 HTTP/前端 DTO 不含题目、错题或内部数字 ID，学生端仍独占单题订正

## [2026-08-25] refactor | 增加 Embedding Gateway 纵向切片：业务 `EmbeddingPort` 只接收模型 alias、文本、维度和用途；Gateway `/v1/embeddings` 保管 endpoint/凭据、固定维度、fallback 与响应标准化。默认仍为兼容 Provider，只有显式 `EMBEDDING_PROVIDER=gateway` 才切流；业务端口、边界扫描、后端构建和本地假上游 Gateway 契约通过

## [2026-08-25] test | 增加共享学习状态写入者门禁：`StudyRecord`、错题、任务、事实/事件、洞察、亲子关系和教师任务只能由 Learning Core 写入；学生端仅保留字段受限的旧 `isMastered` 兼容 Adapter，新增角色 Module 直写会失败

## [2026-08-25] refactor | 将旧 `POST /student/wrong-questions/:id/master` 从过宽的 StudentService 迁入学生角色私有兼容 Adapter；该 Adapter 只校验本人并维护遗留 `isMastered/masteredAt`，不再拥有或修改 canonical `resolved/wrongCount`，错题订正继续由 LearningUnit 的事务状态机独占。旧 HTTP 响应保持不变；错题边界测试 25/25 与后端构建通过

## [2026-08-23] init | 引入 docs-governance 脊柱、当前架构契约和 ADR 索引

## [2026-08-23] audit | 记录 151 项未提交状态、学生模块过宽和 AI 网关 ADR 未完全落地三项 P0

## [2026-08-23] refactor | 固化以 Tutor 为第一刀的可复用学习核心渐进迁移方案

## [2026-08-23] audit | 语义审计纠正当前网关源码入口并补齐 Chat、Embedding、模型管理直连范围

## [2026-08-23] audit | P0 预快照的 204 项工作树状态全部归入治理、产品、发布网关和 RAG 可追溯四个互斥变更包

## [2026-08-23] contract | 固化学生对话 V1/V2 对外契约、兼容差异、特征测试目录和下游回归地图

## [2026-08-23] test | P0 代码基线实跑通过后端 294/294、RAG 9/9、前端 10/10、OCR 8/8、全部构建与 AI 网关验证

## [2026-08-23] plan | 冻结国内服务新增模型凭据/直连，记录 Chat、Embedding 和模型管理的分步迁移与回滚边界

## [2026-08-23] baseline | 将 212 项工作树状态收敛为治理、产品 Wayfinder、发布网关和 RAG 可追溯四个本地提交，完整阶段门禁通过且工作树干净；未设 upstream、未推送

## [2026-08-23] design | 将三端产品闭环收敛为五个公开深 Module、四个内部 Module和窄 Interface，明确未来 Module 直接调用契约、三端关联链、状态唯一所有者、真实 Seam、P1–P6 迁移门禁与可抽离性验收

## [2026-08-24] refactor | 完成 P1-A LearningUnit Ask 纯 public/v1 Interface、生产 Legacy/测试 In-memory Adapter 和 V1/V2 非流式 HTTP 兼容切入；保留 V1 SSE 与当前 AI 调用链，后端 307/307、前端 10/10、两端构建及 Nest 组装验证通过

## [2026-08-24] contract | 完成 P1-B V1 SSE 稳定错误帧、AI 调用边界扫描和无状态 Chat 网关 alias/fallback/超时/错误契约；未切业务流量，后端 310/310 与网关 9 类本地契约验证通过

## [2026-08-24] audit | 完成生产发布对抗审查，补齐全局参数/SSH 预检、受管验收 URL 和 PM2 真实切版；因国内 SSH、密钥、DNS/证书、灾备与 staging 缺失保持 NO-GO，未触发生产发布

## [2026-08-24] refactor | 完成 P1-C ChatCompletionPort、HTTP/In-memory Adapter 与默认关闭的 V2 非流式 Gateway alias 试点；开启后不读取模型 Key、不回国内直连，后端 318/318、RAG 9/9、网关 9 项、Nest 组装、构建与安全门禁通过，未切生产流量

## [2026-08-24] refactor | 完成 P1-D V1 SSE 到 `LearningUnit.stream` 的收口，Controller 只保留 HTTP/SSE 转换；ChatCompletionPort 增加流式 alias 能力和默认关闭的 V1 试点，保持来源、附件、稳定错误与先用户后助手的持久化顺序；后端 326/326 通过，未切生产流量

## [2026-08-24] refactor | 完成 P2-A LearningEvidence v1 类型化 `record/query`、Prisma/In-memory Adapter、追加式事实 migration 与 ADR；V2 LearningUnit Ask 已在消息事务内写入 `tutor_answered` 并返回内部 evidenceRefs，外部 HTTP 兼容不变；后端 331/331 与构建通过，未操作生产数据库

## [2026-08-24] refactor | 完成 P2-B ContentSupply v1 稳定内容/来源引用、Prisma/In-memory Adapter 与 V2 语义 Ask 纵向切片；授权、就绪、文档范围、检索和来源组装收进深模块，外部 V2 来源兼容不变；后端 337/337 与构建通过

## [2026-08-24] refactor | 完成 P3 错题订正纵切片；`submit_correction` 由 LearningUnit 统一调度，`WrongQuestion`、`WrongQuestionReview` 与 `correction_completed` 在同一 Prisma 事务写入，支持幂等重放/冲突，旧 HTTP 响应不变；后端 356 项沙箱内通过 + 2 项回环端口沙箱外复测通过，构建通过

## [2026-08-24] refactor | 跑通 P3“2/3 微测 → 错题引用 → 订正 → 确定性变式题 → 再微测”统一 Interface 闭环；变式题的 `StudyRecord`、可选错题和证据同事务，旧订正响应兼容；后端 364 项中 362 项沙箱内通过、2 项回环端口沙箱外复测通过，构建通过；微测原子提交留作下一票

## [2026-08-24] refactor | 将微测 `StudyRecord`、可选 `WrongQuestion` 与 `practice_submitted` 证据收进同一 Prisma 事务；相同输入重放不重复累计，同键不同答案冲突，证据失败整体回滚；LearningUnit 公开 Interface 不变

## [2026-08-24] refactor | 将旧 `/student/practice/submit` 收口为固定 3 题微测兼容 Adapter；删除 StudentService 第二套判题、`StudyRecord` 和错题写入，题目反馈由 LearningUnit 结果提供，新旧入口共用同一命令与事务状态机；后端 365 项中 363 项沙箱内通过、2 项回环端口沙箱外复测通过，构建通过

## [2026-08-24] refactor | 激活 Intervention v1 `complete_task` 首切片；学生每日任务状态与 `task_completed` 事实同事务，支持跨请求重放、同键冲突和证据失败回滚，旧 HTTP 响应与稳定错误语义保留；暂存区影响集 37/37、构建通过，当前工作区后端 373 项中 371 项沙箱内通过、2 项回环端口沙箱外复测通过

## [2026-08-24] refactor | 激活 P2-D `learning-evidence.recorded.v1` 事务型 Outbox 和 `LearningEvents.subscribe`；全部新学习事实与事件同事务，相同事实重放不重复发事件，提交后进程内至少一次分发且失败延迟重试；后端全量 377 项中 375 项沙箱内通过、2 项回环端口沙箱外复测通过，Prisma Schema 与构建通过，未操作生产数据库

## [2026-08-24] refactor | 激活 P4-A 最小 LearnerInsight；按 eventId 幂等消费学习证据事件，以 UTC 时间和数字 evidenceId 抵抗乱序/同毫秒覆盖，使用学生级事务锁与重建版本栅栏避免并发丢更新，并支持从复合游标 LearningEvidence 全量重建；Insight 保持内部且不从根 Nest Module 导出，角色端未接入；后端全量 396 项中 394 项沙箱内通过、2 项回环端口沙箱外复测通过，Prisma Schema 与构建通过，未操作生产数据库

## [2026-08-24] refactor | 激活 P4-B `LearningAccess.authorize`；学生本人、存量亲子绑定和可证任课范围统一返回三种投影范围，教师仅获得排除私密内容的班级/学科摘要，范围不可证默认拒绝；账号/真实角色二次核对，允许与拒绝均追加 AuditLog，无效请求在依赖零调用前拒绝，依赖失败以 `LEARNING_ACCESS_UNAVAILABLE` 失败关闭；不新增表、不改 HTTP、不开放 Insight；后端全量 410 项中 408 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 344 项同口径，Prisma Schema 与构建通过

## [2026-08-25] refactor | 激活 P4-C `LearningAccess.changeRelation`；亲子申请、学生/管理员确认或拒绝、双方/管理员解绑统一进入可重试状态机，成功变更与领域事件、active `ParentChild` 兼容投影同事务，失败操作留 AuditLog；待确认不授权，解绑立即失效，持久化幂等重放不受账号后续状态变化影响；存量 `ParentChild` 回填为 active 并建立迁移审计；不改 HTTP、不开放 Insight；后端全量 419 项中 417 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 353 项同口径，Prisma Schema 与构建通过

## [2026-08-25] refactor | 激活 P4-D `LearningProjection.read`；先由 LearningAccess 授权，再将同一 LearnerInsight 裁剪为学生完整、家长聚合、教师任课三类视图，家长不见 evidenceRefs/单证据计数，仅学科教师在无知识点—学科映射时失败关闭；无证据返回 `insufficient_data/asOf:null`，快照落后返回 `updating`；不改 HTTP、不新增表、不开放内部 Insight；后端当前工作区全量 431 项中 429 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 365 项同口径，后端 build、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] refactor | 将 Intervention 生产装配从 `LearningRuntimeNestModule` 下沉至 `LearningCoreNestModule`；未来业务 Module 只导入核心即可注入并执行 `INTERVENTION`，窄 TaskTransaction 与原始 Prisma 事务分工保证任务、LearningEvidence、Outbox 原子提交；Legacy Runtime 仅保留依赖 Student V1/V2/RAG 的 LearningUnit 组合；公开 Interface、HTTP 与 Schema 不变；后端当前工作区全量 432 项中 430 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 366 项同口径，后端 build、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] refactor | 激活 Seam B 首个角色调用方 `GET /api/student/learning-insight`；学生 HTTP Adapter 只用认证学生身份构造本人 `learner_full` 查询，非学生在进入 Projection 前拒绝，经 LearningAccess 授权与 LearningProjection 裁剪后原样返回，不读取 Insight/Evidence/Prisma、不复算画像，并保持稳定核心错误码；家长/教师 Adapter 与三端页面切流待续；后端当前工作区全量 435 项中 433 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 369 项同口径，真实 HTTP 烟测 1/1，后端 build、Nest 组装、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] refactor | 激活 Seam B 第二个角色调用方 `GET /api/parent/children/:childId/learning-insight`；家长 HTTP Adapter 只把认证家长和孩子稳定引用交给 LearningProjection，亲子绑定、拒绝审计与 `guardian_summary` 隐私裁剪仍由 LearningAccess/Projection 统一负责，非家长在进入投影前拒绝；学生/家长共用追踪上下文转换，不读取 Insight/Evidence/Prisma、不复算画像；家长 overview/页面和教师 Adapter 待续；后端当前工作区全量 437 项中 435 项沙箱内通过、2 项回环端口沙箱外复测通过，CI 371 项同口径，学生/家长真实 HTTP 烟测 1/1，后端 build、Nest 组装、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] refactor | 将 Learning Core 的 HTTP 错误映射与追踪上下文生成迁到外层 `common/learning-core-http.ts`；学生/家长投影 Adapter 只 import 根 `public/v1`，不再穿透核心 `adapters/http`，静态架构测试持续禁止依赖 `adapters/implementation/insight/evidence`；HTTP 行为不变，旧学生 V1 响应兼容 Adapter 继续保留；后端当前工作区全量 438 项中 436 项沙箱内通过、2 项回环端口沙箱外复测 2/2 通过，CI 372 项中 370 项沙箱内通过且同 2 项沙箱外通过，学生/家长真实 HTTP 烟测 1/1，后端 build、Nest 组装、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] feat | 激活三端授权投影的第三个角色调用方 `GET /api/teacher/students/:studentId/learning-insight`；教师 HTTP Adapter 只把认证教师和学生稳定引用交给 LearningProjection，可验证任课范围、拒绝审计、`instructor_summary`、teachingScope 与排除私密内容字段策略仍由 LearningAccess/Projection 统一负责，非教师在进入投影前拒绝；当前仅班主任范围可证，学科教师/助教继续失败关闭，三端页面切流待续；后端当前工作区全量 440 项中 438 项沙箱内通过、2 项回环端口沙箱外复测 2/2 通过，CI 374 项中 372 项沙箱内通过且同 2 项沙箱外通过，三端真实 HTTP 烟测 1/1，后端 build/tsc、Nest 组装、Prisma validate、前端 vue-tsc/build 通过

## [2026-08-25] refactor | 将学生首页画像区域切到 `GET /api/student/learning-insight`；前端 `learning-insight` Module 只将授权投影的稳定阶段码映射为展示摘要，保留 `insufficient_data`/`updating`，并保证可选画像迟缓/失败不阻塞主 Dashboard，不再把旧 `weakPoints` 当成掌握结论；前端 14/14、vue-tsc/build、后端投影影响集 27/27 和三端真实 HTTP 烟测 1/1 通过，四阶段卡片桌面/390px 无溢出，故意延迟画像 4s 时主页约 216ms 先显示、画像约 4.5s 独立出现；现有 `StudentLayout` 手机端固定侧栏挤压主内容已单独记录，未混入本票

## [2026-08-25] refactor | 将学生学习分析页的“薄弱知识”展示切到同一 `GET /api/student/learning-insight`，不再把 `study-analysis.weakKnowledge` 的错题聚合解释为掌握度；前端 `createLearningInsightPageResource` 将两个学生页面重复的加载、局部失败、非阻塞与重试过期响应丢弃收进一个窄 Interface，并抽取只接受 `state` 的共享 `LearningInsightCard` 收口模板/CSS；前端 16/16、vue-tsc/build 与后端投影影响集 27/27 通过，Playwright 桌面/390px 画像卡自身溢出 0、无 console/page error、失败局部降级，故意延迟 3.5s 时主分析约 209–663ms 先显示、画像约 4.0–4.5s 独立出现；全局 `StudentLayout` 手机端侧栏问题仍保持独立票

## [2026-08-25] feat | 激活教师端首个真实画像页面：`LearningAccess.listAuthorizedLearners` 从在职班主任关系生成并审计只读学生清单，教师页不复用全局班级 CRUD、不信任 URL 姓名，清单未授权或响应 `learnerRef` 不匹配时失败关闭。前端 `LearningInsightHttpAdapter` 统一三角色路径并运行时解码投影/清单，清单与画像资源均丢弃过期响应，解码或摘要转换异常收敛为局部失败。共享 `AppMainLayout` 在手机端改为默认收起的导航抽屉；前端 22/22、后端影响集 36/36、前后端 build 通过，学生与教师桌面/390px 真实渲染无溢出，伪造姓名不显示，越权 URL/清单失败均未发起画像请求

## [2026-08-25] refactor | `/student/report` 保留唯一正式成长档案 Module；删除 850 行未路由、无导入且重复以正确率推断掌握/风险的嵌套旧页面，新增路由与文件唯一性门禁；前端 24/24 与生产构建通过，不改 HTTP、数据模型或现有页面行为，旧实现可从 Git 固定点 `4823188` 只读追溯

## [2026-08-25] refactor | 正式 `/student/report` 解除对 `@/mock/reportMock` 的生产依赖，把唯一消费者需要的数据形状内聚到页面并复用既有真实 HTTP 与 `learning-insight` Module；删除 272 行无调用的数据生成器、雷达图、能力变化和建议 Mock，新增生产页面不得依赖或恢复该 Mock 文件的门禁；前端 25/25 与生产构建通过，不改 HTTP、数据模型或页面行为，旧模块可从 Git 固定点 `b77c21c` 只读追溯

## [2026-08-25] refactor | 将两个学生调用方共用的 `GrowthFeedback` 收口为无副作用的学习完成投影：纯 `summarizeLearningCompletion` Interface 只把合法练习计数或课时完成转换为展示与导航，非法计数失败关闭为中性反馈；组件不再因弹窗打开 POST `/student/task-feedback`，也不再自行估算成长指数、能力提升、风险下降或掌握状态；行为测试与纯依赖门禁覆盖该约束，前端 29/29 与生产构建通过；后端兼容路由和旧表暂留，待外部调用证据确认后另票删除

## [2026-08-25] refactor | 将错题订正与知识点掌握语义拆开：错题列表与 `POST /student/wrong-questions/:id/review` 新增 canonical `resolved` 并保留数值型 `isMastered` 兼容，列表从 `wrongCount === 0` 得出订正状态，不受旧手工掌握位影响；前端纯 Adapter 严格解码后只展示“待订正 / 已订正”，删除只改前端内存的手工掌握按钮，拒绝字符串等畸形状态；订正解决继续只作为 LearningEvidence，不越过 LearnerInsight/LearningProjection 提升掌握阶段；后端错题影响集 23/23、前端 32/32 与两端生产构建通过，旧 master 路由待外部调用证据确认后另票删除

## [2026-08-25] refactor | 激活 WrongQuestionBook 读侧深 Module：未来 Module 通过根 `public/v1` 的单一 `list({ actorRef })` 读取稳定错题/题目引用，Handler 对非学生/非安全整数引用、依赖异常和畸形条目失败关闭，Prisma Reader 通过显式窄 Store 内聚错题、题目、学科、章节和知识点批量拼装；独立学生 HTTP Adapter 保持 `GET /student/wrong-questions` 路由与旧 JSON 字段，旧 `isMastered` 由角色端私有兼容 Reader 回填，不穿过根 v1 也不覆盖 canonical `resolved`。删除 StudentService 中 52 行列表实现，学习核心生产装配与未来 Nest Module 注入已验证；对抗审查的 3 个 P2 已全部收口，全量 456 项中 454 项沙箱内通过、2 项回环端口沙箱外通过，后端构建通过；不改表、不删旧写路由，故不新增 ADR

## [2026-08-25] refactor | 激活 LearnerCourseJourney 课程旅程读侧深 Module：未来 Module 通过根 `public/v1` 的单一 `read` 行为读取本人课程列表、课程目录或课时上下文；Handler 在 Reader 前拒绝非学生、畸形/非安全整数引用，对畸形日期/结果和未知依赖失败关闭；Prisma Reader 隐藏直接/活跃班级项目授权、目录、进度、Markdown 内容和跨章导航，缺失与越权详情统一 `not_found`。独立学生 HTTP Adapter 保持三条路由及旧数字 ID、`duration` 和 `0 | 1 isFree` JSON；StudentService 删除 271 行课程旅程读实现。影响集 30/30、后端构建通过；当前工作区全量 472 项中 470 项沙箱内通过、2 项回环端口沙箱外通过；不改 Schema 或难回退数据结构，故不新增 ADR

## [2026-08-25] refactor | 激活 LearnerCourseProgress 课时完成写侧深 Module：未来任务/推荐等 Module 通过根 `public/v1` 的单一 `complete({ actor, context, lessonRef, durationMinutes })` 完成课时，不调学生 HTTP、不传课程身份；Handler 在 Processor 前拒绝伪造 actor、非 canonical/非安全引用、非正整数分钟和非 canonical 追踪上下文，对不可能进度和依赖结果失败关闭。Journey/Progress 共用内部学生课程项目访问策略，防止直接/活跃班级授权口径漂移；Prisma Processor 反查激活课程，以 `contentType=lesson` 限定完成记录，用事务 advisory lock 串行同学生/课时并发，将 `StudyRecord`、`lesson_completed` 证据和 Outbox 同事务提交；同键同业务输入允许新追踪上下文重放且不二次进事务，同键不同输入稳定冲突。独立学生 HTTP Adapter 保持旧 `message/existing/progress/nextLessonId` JSON 与 0 分钟默认 15，但旧 `courseId` 不再用于授权；StudentService 删除 57 行完成/进度实现。并发双命令与证据/Outbox 失败回滚已有行为门禁；全量 486 项中 484 项沙箱内通过、2 项回环端口沙箱外通过，前后端构建通过；不改 Schema 或难回退数据结构，故不新增 ADR

## [2026-08-25] refactor | 将 Learning Core 数字稳定引用收口为纯内部 `canonical-learning-ref` seam，统一拒绝 0/负数/正号/前导零/科学计数/超安全整数/错前缀；命令、持久化状态和依赖结果分别映射稳定错误，parser 不从根 `public/v1` 导出。LearningUnit/Intervention 在依赖前拒绝畸形引用，Ask 会话只接受 `student-v1/v2`；LearningEvidence 除 legacy import source identity 外不放宽数字引用；ContentSupply 把旧 RAG 非正 chunk ID 映射为 document ref；LearningUnit 不再向未来 Module 泄漏畸形 Grader/Recorder/Processor/Evidence/来源引用。Standards/Spec 双轴最终复审均 P1 0、P2 0；提交后 Git 跟踪 103 个 spec、495 项，当前工作区另含 1 项家庭测试，全量 496 项中 494 项沙箱内通过、2 项回环端口沙箱外 2/2 通过，后端 build/tsc 通过；不改 Schema、HTTP 数字字段或难回退数据结构，故不新增 ADR

## [2026-08-25] feat | 完成 LearningUnit 的 3 题微测—费曼阐述—第 3—7 天间隔复测闭环；初步掌握事实生成独立 cycle 任务和 `retest_scheduled`，同轮、同课时、3 道不重复微测、满分阐述与完整知识点集再次 3/3 后，LearnerInsight 才派生 `stable_mastery`，未满分回到强化。复测 StudyRecord/错题/事实同事务，task 级 advisory lock 防不同键并发重复；`StudyTasksDaily`/`task_completed` 仍只由 Intervention 写，并以 task subtype 与完整因果链拒绝通用完成绕过。费曼调度和 Intervention 后续失败均可用同幂等键跨时恢复原评估/时间/周期/完整 item 后继续收口，不重评。Standards/Spec 双轴终审 P0/P1/P2 均 0、scope creep 0；提交后 Git 跟踪 105 个 spec、512 项，当前工作区另含 1 项家庭测试，全量 513 项中 511 项沙箱内通过、2 项回环端口沙箱外 2/2 通过；前端 32/32，两端 build、Prisma validate 通过；不改 Schema，故不新增 ADR

## [2026-08-25] feat | 激活教师班级工作清单：`LearningProjection.read({ view: 'teacher_worklist' })` 只接收认证教师、班级稳定引用与追踪上下文，内部以 LearningAccess 经审计的班主任学生清单为唯一候选集，聚合同源学习投影并排序“需要强化 → 等待阐述 → 证据积累 → 无需优先跟进”；未授权班级在读取内部快照前拒绝，公开结果只含学生名、阶段计数、优先级、新鲜度和最后观察时间，不含知识点、原始证据或私密对话。`GET /api/teacher/classes/:classId/learning-worklist` 与教师学情页均只消费该 Interface，页面不重算掌握状态；后端全量 517 项中 515 项沙箱内通过、2 项回环端口沙箱外 2/2 通过，前端 35/35、两端构建和 Prisma validate 通过；不改 Schema 或 migration，故不新增 ADR

## [2026-08-25] feat | 激活家长学习报告切片：`LearningAccess.listBoundLearners` 从有效亲子绑定返回已启用孩子的稳定引用、姓名与审计引用，家长 HTTP Adapter 不直读关系表；报告页先取该授权清单，再以选中孩子调用既有 `LearningProjection.read` 的 `guardian_summary`。前端深 Module 严格解码、丢弃额外字段与过期列表响应，页面不计算掌握阶段、不展示私密对话或单题答案；无孩子、权限/依赖失败均清晰降级。未改 Schema 或 migration；验证结果见 `TESTS.md`。

## [2026-08-25] refactor | 收口 ContentSupply 的可复用装配：`LearningCoreNestModule` 直接导出 `CONTENT_SUPPLY`，Student V2 只依赖核心 Module 而不了解 ContentSupply 的物理路径。模型 Adapter 注册与大纲依赖声明到 `RagModule` 自身，独立未来 Nest Module 可启动并注入公共 Interface；未改 HTTP、Schema 或内容授权语义。

## [2026-08-25] refactor | 收口 Courses Admin 的 5 处 AI 直连循环：课程方案、课时 V1/V2、练习重生成和模板生成统一只调用私有 `CourseGenerationAiService.completeJson`。开启 `COURSES_ADMIN_AI_GATEWAY_ENABLED` 且配置 `provider:modelCode → alias` 后，业务侧仅向 Chat Port 传 alias、提示词和生成参数，不读取模型 Key；未映射模型暂保留单一 AdapterRegistry 兼容调用器，方便按模型灰度。`TEST-AI-GATEWAY-003`、AI 边界基线、Chat/Embedding Port 影响集 14/14 与后端构建通过；未改 HTTP/Schema，未启用生产开关。

## [2026-08-25] refactor | 在原 Knowledge Admin 模块内收口 OCR/教材导入编排：`DocumentImportService.run` 统一普通上传、ZIP、预览确认、重解析、手动 OCR 与文件替换，标准解析不足的 PDF 才自动 OCR；同文档进程内并发合并、每次完成统一同步 KB 总 chunk/解析状态。Parser 和 OCR 继续各自拥有格式解析/远程识别及产物写入，不新增微服务或数据库表；上传后台执行仍是 best-effort，重启后通过文档状态和既有重试入口恢复。`TEST-IMPORT-001`、OCR 页面、Embedding/AI 边界影响集 9/9 及后端构建通过；未改 HTTP/Schema。

## [2026-08-25] refactor | 将 Student V1 错题 AI 分析从过宽的 `StudentService` 收口为私有 `StudentWrongQuestionAiAnalysisService`：它先以错题 ID 与认证学生 ID 同时校验归属，再统一负责提示词、模型选择与错误兼容。开启 `STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED` 且配置 alias 后，只向 Chat Port 发送 alias、消息和生成参数，不读取模型 Key、不拼 provider endpoint 或直接 fetch；未映射模型暂留该深 Module 内唯一 `AdapterRegistry` 兼容路径，保持既有 `{ analysis }` 和错误提示。`TEST-AI-GATEWAY-004`、Chat/Embedding Port、AI 边界影响集 15/15 与后端 build 通过；未改 HTTP/Schema，默认未切生产流量。

## [2026-08-25] refactor | 在原 Student V1 模块内提取 `StudentChatSessionService`，由它独占会话创建/修改/软删除/清空、模型选择、消息列表和知识库切换不变量；Controller 直接调用这个私有深模块，`StudentService` 删除生命周期实现。为保持 LearningRuntime 的 `LegacyV1Tutor` 兼容面，`StudentService.getMessages` 只作单行薄转发；既有 HTTP、V1 软删除、全清空与 `KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION` 语义不变。会话并发、Tutor 兼容、LearningUnit HTTP、错题 AI 影响集 31/31 与后端 build 通过；未改 HTTP/Schema。

## [2026-08-25] refactor | 激活 LearningProjection 的学生 `learner_dashboard` 视图：`GET /student/dashboard` 只把认证学生与追踪上下文交给核心，私有 Prisma Source 收口活跃度、学习进度、课程与待订正聚合，`StudentService.getDashboard` 已删除。待订正只以 canonical `wrongCount > 0` 统计，不再读取旧 `isMastered`；原 `learningIndex` 前端明确标注为“学习活跃度”，不表达掌握，掌握继续只由 `learner_insight` 表示。后端投影影响集 29/29、前端 40/40 与两端构建通过；未改 Schema 或 HTTP JSON 形状。

## [2026-08-25] refactor | 激活 LearningProjection 的学生 `learner_study_analysis` 视图：`GET /student/study-analysis` 只把认证学生与追踪上下文交给核心，私有 Prisma Source 收口学习时长、正确率趋势、授权课程进度、待订正学科聚合和建议，`StudentService.getStudyAnalysis` 及其课程授权聚合已删除。保留既有 JSON 形状，`weakKnowledge` 改用 canonical `wrongCount > 0`，不表达掌握；学习掌握阶段继续只由 `learner_insight` 表示。投影影响集与后端 build 通过；未改 Schema。

## [2026-08-25] refactor | 激活 LearningProjection 的学生 `learner_practice` 视图：`GET /student/smart-practice` 与 `GET /student/special-practice` 只把认证学生、稳定引用和追踪上下文交给核心，私有 Prisma Source 统一历史练习聚合、可用题量过滤、排序与推荐理由；`StudentService` 中两份重复聚合已删除，`/student/report` 的薄弱项推荐也读取同一投影。保留两条旧路由和原数组 JSON，智能练习不额外暴露专项字段；练习正确率不表达掌握，掌握阶段仍只来自 `learner_insight`。未改 Schema。

## [2026-08-25] refactor | 激活 LearningProjection 的学生 `learner_sync_practice` 视图：`GET /student/sync-practice` 只把认证学生、稳定引用和追踪上下文交给核心，私有 Prisma Source 复用核心学生项目访问策略，统一直接分配与有效班级项目的课程授权、课程去重、目录、题量、练习统计与最近练习时间；`StudentService.getSyncPractice` 已删除。Controller 仅把稳定引用映射回原课程/单元/课时数组 JSON；同课时多次练习时最近时间改为最新记录。练习数据不表达掌握阶段，未改 Schema。

## [2026-08-27] fix | #44 / ADR-0012 的 activeRole 会话实现补齐 access/refresh `type` 分离：Bearer `JwtStrategy` 只接受 access，刷新接口只接受 refresh，缺失或错类型 Token 有意失败关闭；角色切换重新签发双 Token。前端以会话 epoch 阻断 401、登出或切换后较早的 restore/login/switch 与家长学习资源响应回填。`BoundLearningLearner` 运行时严格保留并校验 `accessMode`；`shared_self` 的 Dashboard/Report 只显示本人同源 `guardian_summary`，不显示选择/绑定孩子语义，`guardian_binding` 保留多孩选择。验证边界为后端认证聚焦 8/8、前端 8 文件 53/53、`vue-tsc`/生产 build 与仓库安全检查；Sol 以 API 拦截的 Chromium 在 1440×1000 与 390×844 实测 Dashboard/Report 均无横向溢出，`shared_self` 两页孩子选择控件数均为 0；角色 select 可由 Tab 聚焦，切换中 `aria-busy=true`、`disabled=true`、live 状态为“正在切换身份，请稍候…”，控制台与 pageerror 均为空。

## [2026-08-27] fix | #44 二次安全复审将角色切换改为显式 session transition：切换中旧角色资源和切换后仍迟到的中途请求都不能提交，只有对应成功响应原子写入新双 Token 后才建立新 epoch；失败、401、登出统一取消 transition 并清会话。家长提醒记录改由同一 epoch 资源收口，慢响应不得回填提醒或孩子回复。`GET /api/parent/children` 兼容数组契约已补全，Dashboard 继续依赖它；稳定引用接口 `/learning-children` 保留。前端 8 文件 53/53、类型检查与生产 build 已通过。

## [2026-08-27] fix | #44 最终 Standards 复审将 session transition 的失败关闭前移到 Axios 请求拦截器：切换中所有普通 GET/POST/PATCH/DELETE 都在浏览器本地拒绝，旧 access Token 只允许随实际形状为 `/auth/active-role` 的切换请求发出，避免旧角色副作用；切换完成或失效后普通请求恢复。公开 session gate 回归覆盖切换中普通 GET/POST 拒绝、切换请求允许及完成/失效恢复；前端 8 文件 53/53、`vue-tsc`、生产 build、仓库安全检查与 `git diff --check` 通过。

## [2026-08-27] fix | #19 合入 #44 后，LearningPlan 的今日学习与家庭约定资源以 session epoch 丢弃失效会话响应；家庭约定以 learner 事务锁、进行中候选部分唯一索引和幂等映射收敛，支持丢响应换键重放、同键冲突及终态后新提议。计划 action 持久化为窄领域 target，`student_choice` 因缺少权威事实与合法目标保持失败关闭。前端 9 个文件 63/63、vue-tsc 与 production build 通过；Sol 以 Chromium 实测 Dashboard 1440×1000、390×844 均 overflow=0、今日学习标题恰 1、main/optional/承诺计划可见，console/page error=0，三张截图更新。#19 聚焦后端现为 49/50：物化后的 `student_commit` 重排仍被判等价、未形成下一不可变版本；课程/复测 target 到任务完成命令的写链未获授权，均不得表述为闭环。
## [2026-08-27] refactor | #101 学生个人中心 `Profile.vue` 的三项学习统计（学习天数/完成课时/待复习）从本地 Pinia + `@/mock/data` 假数据切到后端权威投影：`/student/dashboard` 的 `summary.streakDays`、`/student/study-analysis` 的 `stats.lessonCount`、`/student/wrong-questions` 的 canonical `resolved` 未订正计数；任一来源失败或响应形状不合法时仅对应卡显示 `—`，重新读取也不保留旧值。改密成功后的延迟跳转统一调用 `authStore.logout()` 清理完整会话，不再只删除 localStorage；错题畸形 `resolved` 不回退旧 `isMastered`。随之删除唯一被该页引用的 `frontend/src/stores/student.ts` 与唯一被该 store 引用的 `frontend/src/mock/data.ts`，学生端生产页面不再存在 Mock 数据源。`api/student.ts` 仅新增 `getStudyAnalysis`/`getWrongQuestions` 两个读取函数，未改任何既有 HTTP 形状；前端 9 个测试文件 56/56、`vue-tsc --noEmit` 与生产 build 通过。

## [2026-08-27] fix | #19 最终安全恢复收口：学习计划保留主项/optional、学生自主选择、家庭约定失效提示与强化练习的可恢复幂等闭环；计划版本的事务 advisory lock 以 learner + 负 YYYYMMDD 隔离业务日，并与自主选择正 YYYYMMDD 锁域分离。安全恢复 worktree 中，强化练习/计划 HTTP/Prisma 聚焦 28/28、核心 public Interface 与计划物化 43/43、Prisma validate、前后端 build、前端 `vue-tsc --noEmit` 全部通过。API fixture 驱动的 Chromium 在 1440×1000、390×844 真实 Dashboard 渲染中确认横向 overflow=0、`今日学习` 标题唯一、main/optional/自主选择入口与家庭约定 invalidated 状态可见，console/page error 均为 0；三张 issue-19 截图已更新。`20260826190000_add_learning_plan` migration 仍未在任何线上数据库执行。

## [2026-08-28] feat | #65 增加家长只读家庭约定状态：LearningPlan 经 `family_agreement.read` 授权后只投影白名单 DTO，终态缺权威状态时间、撤权、篡改/越界/过期 cursor 和存储依赖异常均失败关闭。首页在 PostgreSQL REPEATABLE READ 中原子创建私有 TTL snapshot，cursor 只签名 snapshotRef+position，续页跨实例只读固定 ordinal 且每页重授；`20260828020000_add_guardian_family_agreement_page_snapshots` 只新增快照表。专用本机 `/issue65` 数据库已实际应用最终 migration 并以两个 Prisma/handler 实例验证固定续页、TTL 级联、伪造/跨绑定/撤权/过期拒绝和 CHECK/UNIQUE/FK；Sol 以授权 API fixture 驱动 Chromium 实测 1440×1000 与 390×844，四态/改期双时间/失效提示可见，body 与约定区 overflow=0、console/page error=0；未操作生产数据库。

## [2026-08-28] feat | #105 激活 `LearningAccess.listAuthorizedClasses`：教师 HTTP 只提交认证 actor 与追踪上下文，核心以一次 ClassTeacher 关系查询同步复核启用账号、teacher 角色、head_teacher 和启用班级，并在同一查询按有效 membership、启用学生账号与 student 角色聚合人数，保留零学生班级且无逐班 N+1。公共结果对相同班级稳定去重；冲突或畸形关系失败为 invalid_state。canonical 非法输入、无权、关系故障分别写入脱敏 invalid_input/forbidden/dependency_failure 审计，无法 canonicalize 或 audit writer 失败只输出不含输入的固定运维事件并统一失败关闭；新列表用例的非法输入和依赖故障经 HTTP 稳定映射为 invalid_command/400 与 dependency_unavailable/503。定向核心测试 31/31、含 HTTP Adapter 43/43 与后端 build 通过；未改 Schema、前端或其他业务状态，回滚只需切回不调用新列表的兼容二进制并保留审计记录。

## [2026-08-28] feat | #59 新增后端 IdentitySelfAccount，当前家长本人资料读取/部分更新与改密统一由深 Module 在 User→parent UserRole 有限锁事务中复核、写入和脱敏审计；access/refresh 严格要求合法 `tver`，Auth 依赖故障稳定区分为 503，角色重分配采用同一锁序。畸形载荷拒绝也先复核并持锁，损坏密码 hash 失败关闭为 `account_unavailable`；后端定向 28/28（含真实 Nest HTTP 1/1）、专用本机 `/issue59` PostgreSQL 7/7、tsc/build/Prisma validate 通过。#59 不含任何前端文件，契约消费与交互已迁至队尾 #123，后端可先合并但在兼容前端完成前不得独立发布全局 Auth 新语义。
## [2026-08-29] feat | #109 激活教师授权后的可发布学习范围：根 `ContentCatalog.listTeacherAssignableScopes` 固定先经 LearningAccess 验证当前班主任—班级授权，再按 off/shadow/enabled 和服务端 allowlist 读取 active binding、ready immutable version 与同一有效项目 class/course/knowledge-base 的交集；新 ready candidate 不替代既有正式 binding。Prisma 私有 Source 以固定两次查询完成项目配对和 course/lesson/binding keyset，无逐项 N+1；搜索下推到授权展示字段，直属 lesson 的知识点才进入严格白名单。教师 GET Adapter 只负责身份、参数、追踪与稳定错误映射；15 分钟 HMAC cursor 绑定班级、规范化筛选和最后排序键。唯一 Sol 审核后，核心/Source/HTTP 定向 13/13、tsc、backend build、Prisma validate 通过；未跑无关全量或 CI，无 Schema/migration、前端和任务发布写入。

## [2026-08-29] feat | #43 在根 `Intervention` 的既有 `teacher_task_worklist` 公共查询上增加默认关闭的 contract=v2 班级批次读模型，V1 兼容查询不改形状。V2 每页仅以 `LearningAccess.listAuthorizedClasses(teacher_class_context.read)` 授权，私有 Prisma Store 在 read-only repeatable-read snapshot 内以固定 target、source fence、集合摘要和 keyset page 构造脱敏卡片；无 fixed target 的历史 publication 固定为 denominator/unknown null、unavailable，绝不从 `StudyTasksDaily` 推断。Additive migration 增加发布者姓名快照和读取索引；历史 NULL 不回填。V2 cursor 使用 active/previous HMAC key、精确 payload/revision/fence 与 15 分钟 TTL。shadow allowlist 对省略-contract V1 请求仅内部比较 V2 并写脱敏计数/完整度/时延/追踪 ID，外部仍是 V1；显式 V2 在 shadow 继续失败关闭。新增只读 snapshot 审计脚本，支持受限 keyset、0600 原子 checkpoint 与 resume，不写业务表。

## [2026-08-29] feat | #139 为 `LEARNING_CALENDAR_POLICY` 增加 `normalizeClosedPeriod()`：ISO 周、严格 Gregorian 自然月和显式含首含尾范围均复用同一 IANA 本地零点算法，且仅由内部受信任时钟在周期关闭后返回半开 UTC 边界。`PeriodicLearningSummary` 只消费该 range seam，继续拥有 366 天、授权、幂等与 Job 规则；不改 Schema、迁移、HTTP、任务或投影状态。#24/#28/#113 仍是等待该日历 seam 的未来下游。

## [2026-08-29] feat | #24 第一阶段新增两个 owner 内部 seam：LearningAccess 以一次关系读取捕获启用班主任—班级与启用学生 roster，返回稳定 roster revision 和同次审计；Intervention 只按该 roster、固定本地日期范围和时区返回任务 completed/pending/skipped 聚合与版本，不返回学生、任务或证据引用。未改 Schema、HTTP、前端、job 或历史；班级复盘的不可变持久化仍是后续阶段。
## [2026-08-31] feat | #449 在 LearnerInsight 内部增加基于已提交 LearningEvidence 的知识点掌握指数第一片：消费者先核验 Outbox 与事实一致，再在同一 opaque source fence 下全量归约；微测、通过阐述与合法延迟复测分别形成 25/50/60/75/90 的可解释证据阶梯，聊天文本不直接评分。LearningProjection 继续是三端唯一读取口：学生读取完整画像，家长只能读取同源的指数、等级、布尔证据摘要和观察时间；旧 fence 或事实版本落后明确标记重建，不把旧结论伪装为当前。共享前端 Adapter 只解码白名单字段，重建期间不显示旧阶段，学生/家长复用同一卡片。新增私有、限 100 人且 cursor/JSONL 可恢复的 Insight 回放命令；不改 Schema、HTTP 路由或 AI Gateway。
## [2026-08-31] test | 收口本地多 worktree 历史现场：先以 `origin/main` 祖先关系、`git cherry` 补丁等价和历史 Issue/PR 为证据，清理已 squash 合并或被正式实现替代的干净分支；含未提交改动、detached 演示现场与根工作区 `benchmark/`、`skills/` 均保留。两条主线尚未吸收的测试提交不随清理丢弃，正式补入家长—学生协作提醒 happy path 与教师发布任务—学生完成—教师回读的跨角色 smoke 覆盖；不改生产源码、Schema、HTTP 或架构边界。

## [2026-09-03] feat | AI 学习教练保留既有课程选择—课前测—学习轮次—课后测闭环：讲解阶段的学生消息以受限 `socratic_guidance` 触发模型的单问题启发式规则，普通问答不受影响；正式课前/课后测若已审核题库缺少所需题型，才在学生本人已获教材知识库授权后生成可追溯、带完整 hash 和 `published_ready` 状态的补充题，再继续走原评测快照、作答和批改链。题库足够时不调用模型、不写入题目；未改 Schema 或另开测试入口。

## [2026-09-03] fix | 修复 AI 教练“开始选择课程”入口错误挂载旧 `Courses.vue` 的回归；`StudentLearningCourses` 现使用 canonical `LearningCourses.vue`，与后续 courseRef/lessonRef 学习旅程一致。新增路由回归，防止入口再次绕开课程—课时—知识点选择；未改 API、学习事实或 Schema。
## [2026-09-03] fix | 学习轮次恢复课程默认教材的只读 RAG 范围

- 学生已授权课程进入 AI 学习轮次时，除项目显式知识库绑定外，也读取该课程已配置的默认教材；仅在课程已授权的范围内用于历史项目缺少继承绑定的兼容。
- ContentAccess 同步以“已授权项目课程 + 课程默认教材”校验只读权限；未引入名称匹配、全局检索或任何教材/学生事实写入。

## [2026-09-03] fix | AI 教练页完成五项用户交互加固：新建对话改为首次发送才持久化并共享在途请求；知识库移除/切换先暂存，有历史消息时明确确认新建对话；学科切换保护未发送文字与附件；输入框支持自动增高及 Enter/Shift+Enter 语义；老师选择器增加键盘焦点、在途禁用和成功反馈。新增 Puppeteer 对抗测试覆盖连续发送只创建一个会话、取消不变更上下文、换行不误发送及模型切换防重。

## [2026-09-03] test | 修复发布门禁与现行实现的三处漂移：`rag/llm.service.ts` 的模型请求已统一经 `proxyFetch` 出口，AI provider 策略将动态直连计数由 1 收紧为 0；发布契约测试同步当前“本地预检 → main 固定 SHA 的 `release-*` 标签 → 国内发布 → 同 SHA 真实 RAG 验收”流程，不再要求已下线的日常 GitHub CI；题目绑定 hash 用例的事务桩显式标记为测试替身以适配扩展后的 Prisma seam。未放宽凭据、端点、main 归属、生产审批、受限 SSH、备份或健康检查边界。

## [2026-09-03] fix | 简化学生教材读取：所有学生均可选择已启用、解析/向量就绪且有合格文档的教材，不再依赖项目、班级、课程或单独知识库 permission；家长、教师与管理员的原有授权边界不变。课程默认教材仍只用于本轮学习范围优先，不写入教材或学生事实。新增真实 `ContentCatalog + ContentAccess` 适配器回归，证明新学生不具备任何课程绑定或权限授予时仍可看到八年级数学教材；定向 20/20 与后端 build 通过。真实临时学生生产验收仍会在未返回已就绪数学教材时失败关闭，未将空目录伪装为可用。

## [2026-09-03] fix | 修复 AI 教练生产发布 smoke 的两项错误假设：临时学生不再依赖教材选择，改以空 `kbIds` 验证真实 SSE 与普通消息模型链路；创建会话同步提交稳定幂等、请求和关联标识，符合当前写接口契约。教材 RAG 仍由独立的发布后真实验收负责。同步删除学生教材访问策略更新后遗留的项目/班级测试桩，恢复后端 CI 编译；生产发布首次尝试已在 smoke 失败后自动回滚。

## [2026-09-03] refactor | 学生 AI 教练页采用 meadow 色系重构：浅草绿画布、叶绿学习状态、暖橙主行动和天蓝资料引用分别落在真实的结构化学习入口、学习轮次、对话、会话历史与统一输入框上；不改课程选择、知识库、模型、会话或附件交互。Puppeteer 在桌面和手机首屏验证五条既有高风险交互及输入区可见性，前端 build 和 CI 基线通过；未部署生产。

## [2026-09-03] feat | 新增国内“仅前端静态发布”受限通道：GitHub 工作流只接受 main 上的完整 SHA，先运行前端回归和构建；服务器固定入口仅归档 `frontend/`、备份并替换两处静态 `dist`，不读取运行时 `.env`、不访问数据库、Prisma、PM2 或后端。前端资源验收失败会自动恢复静态文件；首次启用仍需服务器管理员安装更新后的固定入口并仅增加该目标的 sudo 白名单。
## [2026-09-03] refactor | 将学习测评的选择、填空、解答、自动保存、提交与结果展示下沉为公共 `AssessmentAnswerCard`。组件只消费服务端签发的 `assessmentRef`，不持有课时/知识点/轮次建题参数；既有 `LearningAssessmentWorkspace` 仅保留课前或课后评测的创建编排。AI 教练移除从聊天文本识别练习并跳转答题卡的临时入口，避免正式作答继续被写死在对话层。前端定向回归、类型检查与生产构建通过；未部署。

## [2026-09-03] refactor | 修正 meadow 重构范围：学生 `/student/learn` 自主学习页的真实课程入口改为白色学习面板、叶绿课程身份/进度和暖橙进入课程行动；课程授权、加载/空态、进入课程及“查看全部”导航行为不变。新增窄屏课程单列和进度展示门禁，前端 build 通过；待发布。

## [2026-09-03] feat | 新增一次性教材 OCR/向量重建受限操作员：独立 `rag_rebuild_operator` activeRole 只持有 `rag_rebuild:execute`，每次调用还必须匹配管理员预先写入的用户—文档—动作—到期时间 grant；每条 grant 强制记录非空签发来源。CAS 将 grant 从 pending 领取为 running；调用既有单文档 OCR 或 reembed 后终态化为 completed，异常锁定为 failed，不能静默重试。数据库 trigger 在该操作员所有 grant 均为终态后禁用账号并递增 tokenVersion，令已有会话立即失效。该入口没有教材列表、上传、删除、内容编辑或通用知识库权限，也不读取模型 Key、JWT Secret 或教材正文；Schema 仅新增 grant 审计表，账号与具体生产授权另行受控创建。

## [2026-09-03] refactor | 学生 `/student/learn` 自主学习页按 `style-meadow` 原型恢复品牌三色语义：朝阳橙用于“进入课程”行动，新叶绿只表示学习进度，书本蓝用于课程信息；三张课程卡分别呈橙/蓝/绿信息标签，白卡、田野浅底、圆角与阴影均复用原型令牌。课程授权、加载/空态、进入课程及“查看全部”导航行为不变；待验证与发布。

## [2026-09-03] refactor | 学生端 25 页以 `StudentLayout` 局部 Meadow 主题层统一：朝阳橙只用于开始、进入、提交等行动，新叶绿用于完成与进度，书本蓝用于课程资料、知识库、复测与报告，红色保留错题/错误，黄色保留待处理。Dashboard 删除末尾将 Hero、统计、计划和快捷入口压为 `#41633b` 单绿的局部覆盖，恢复日出、田野和橙/蓝/绿统计条；课程、练习、AI、成长页面以既有结构与业务行为复用同一令牌。新增 25 页主题审计与首页展示契约；未改 API、路由、权限、数据模型或学习流程。

## [2026-09-03] fix | 根据学生端自主学习实页复核，课程选择页移除不承载状态的英文眉标和序号、删除课程列表外层白卡；当仅有一至两门已授权课程时，网格保持 300-360px 的紧凑卡宽而不拉成半屏。橙色只保留“进入课程”行动，学科标签使用橙/蓝/绿，进度继续为绿色；课程读取、授权、加载、空态和导航不变。

## [2026-09-03] fix | 学生端交互对抗审查后修复四类可见故障：Meadow 不再将共享内容区限制为 1200px，AI 学习教练恢复占满可用工作区；Dashboard 与练习中心以内容容器宽度而非整窗宽度收拢，避免固定侧栏后裁切主行动；首页“继续今日闭环”改为进入服务端权威的当日 LearningPlan，加载失败可重试、无计划才进入课程选择；学生侧栏改为键盘可操作按钮，重复点击通过本地重置版本重新挂载页面且不再向 URL 写入 `_navReset`。练习主数据失败改为明确错误/重试，辅助统计或推荐失败不再伪装为真实零值。新增交互韧性回归；未改 API、路由、权限、学习事实或数据模型。

## [2026-09-03] refactor | AI 学习教练将课前测的触发改为助手消息内的公共 `AssessmentAnswerCard`：评测仍由服务端根据已签发的昨日课时/知识点创建，前端只把返回的 `assessmentRef` 交给可保存答题卡；选择、填空、解答、草稿保存与批改均不再由对话层实现或推导。关闭卡片仅收起该条助手动作，完成后从结果卡继续进入本节苏格拉底学习；课后测继续在测试中心复用同一组件。未改题库、评测数据、API 或 Schema。

## [2026-09-04] feat | AI 教练入口收敛为独立系统提示词：页内只选择教材并绑定整本教材，外部知识点以稳定教材/知识点引用经 ContentCatalog 授权后直接创建按知识点命名的学科会话。模型可输出严格 ABCD 单选或填空协议块，学生作答连同结构化标记保存进原聊天记录供后续统计；不新增本地测验状态机，不写掌握度、错题或任务。AI 教练页关闭旧 LearningRound、测试中心和订正练习界面。

## [2026-09-04] fix | 校准既有 Meadow 设计系统的可读性：保留 `style-meadow.html` 的品牌三色、背景、渐变、圆角与层级方向，在全局令牌中加深正文、辅助文字和占位文字，新增达到 3:1 的控件边界与清晰键盘焦点；课程页行动按钮统一回归朝阳橙，学科色只承担识别与进度。新增对比度数值回归；同步校准 10 条已落后于当前页面 Module、统一富文本边界和试卷候选契约的前端断言。定向测试、前端全量 216 项（207 通过、0 失败、9 跳过）、生产构建及 Chromium 1440×1000/390×844 真实渲染通过，两种视口横向溢出和浏览器错误均为 0；未发布。

## [2026-09-04] fix | 修复课程知识点入口仍只携带旧 `lessonRef`、导致提示词 AI 教练恢复历史会话而未进入目标知识点的问题。课程入口同步学科，AI 教练将 canonical `lessonRef` 经已授权 ContentCatalog 范围解析为教材与正式知识点，创建按知识点命名的新会话并自动发起学习；新增跨入口回归覆盖截图中的旧链接兼容路径。

## [2026-09-04] fix | AI 教练系统提示词恢复产品定义的完整学习闭环：课前小测、苏格拉底引导、题型归纳、课后小测、错题管理和行动复盘均进入专用 prompt profile；知识点入口使用目标知识点，教材入口使用整本教材。保留现有 ABCD/填空交互协议和 RAG 事实边界；无持久化能力时禁止虚构独立错题本、任务或跨会话状态。新增直连流式模型回归，验证生产调用链实际收到完整系统提示词。

## [2026-09-04] fix | AI 教练对话流与数学题卡修复：原始产品提示词保持不变，AI 教练调用时追加逐题执行约束，知识点首次进入先询问昨日小测，后续每轮只允许一个可作答问题并等待回答，题目协议必须位于回复末尾。前端只解析第一道完整结构题，流式半截、无效或多题协议均不泄露 JSON；题干和选项统一走安全的行内 KaTeX。`lessonRef + subject` 深链不再依赖学科列表返回，学科为空仍加载教材范围、只创建一次按知识点命名的会话；无匹配范围保留 URL 并提供重试。新增模型网关/直连提示词、协议/公式单测和 API 拦截 Chromium 回归；前后端 build 与既有 AI 教练浏览器回归通过。

## [2026-09-04] fix | 学生首页与高频入口交互审查修正

- 学生侧栏使用带当前页语义的真实链接，保留普通点击归位及修饰键新标签行为；折叠时图标居中并提供悬停/焦点说明，选中文字对比度实测 6.40:1。共享壳层的手机菜单增加显式关闭、背景 inert、Tab 循环、Escape 和焦点归还。
- 首页以服务端真实练习数决定是否展示学习指数，无记录时不渲染兼容默认分数与评价；未修改后端算法、接口、数据库或学习事实。具体学习任务前置到统计之前，手机统计为 2×2，主按钮明确“确认计划并开始”。
- 自主学习补齐服务端课程搜索及 nextCursor 续页；不再用首批三条当课程总数。续页可重试，401/403 清空旧课程。AI 教练补充教材搜索、加载/失败/空态、手机返回自主学习、会话键盘选择和抽屉焦点控制；回复/上传期间禁用发送，不改提示词、学习逻辑或持久化协议。
- 验证：前端 225 项（213 通过、0 失败、12 条需专门环境的用例跳过）；四份定向真实 Chrome 浏览器夹具回归 11/11；vue-tsc + Vite build 与 git diff --check 通过。浏览器覆盖 320/390/768/1024/1440 宽度、导航重置、焦点与对比度、零/有练习、失败重试、课程搜索/续页/授权失效及 AI 原有五条高风险路径。
- 本地真实测试账号只读验证了登录、首页、课程搜索/清除/进入详情、教材搜索和手机会话关闭，无 page error 或业务写入；真实首页当前无计划，任务卡位置使用确定性接口夹具验证。截图保存在 /private/tmp/xiangyang-ui-audit-20260904/fixed。未提交、推送、部署或触发 CI；不声称完成生产或真实 AI 写入验收。

## [2026-09-04] fix | 根据生产对话截图收紧 AI 教练苏格拉底引导：执行约束明确覆盖原提示词中的一次性讲解顺序。学生确认昨日小测后，下一条只允许输出第 1 道交互题；进入引导学习后，在学生作答前只允许一个可回答问题（可附无公式短提示），禁止标题、列表、公式、例题、结论、推导和完整解析。学生作答后先作一句判断或追问，只有连续回答已表达关键关系才允许总结。网关和直连提示词回归与后端 build 通过。

## [2026-09-04] fix | AI 教练对话阅读层级调整：助手正文采用 17px、1.8 行高与更舒展的气泡内边距；标题、加粗重点和练习题使用明确的字号/字重层级，段落和列表按阅读节奏分隔。手机正文保持 16px，避免窄屏换行过密；不改变对话、学习轮次、题目协议、接口或持久化。新增浏览器断言，固定正文大小、行高和气泡留白下限。

## [2026-09-04] fix | AI 教练输入区按孩子的完成路径收拢：已选教材改为“教材 · N 本”与次级“管理教材”，上传入口明确为“上传题目”，输入提示改为中文快捷键说明；未满足发送条件时发送按钮保持可辨识的禁用状态。上传、教材选择、模型切换、发送和附件状态机均未改动；浏览器回归固定入口文案、触达尺寸、快捷键提示和禁用态可见性。

## [2026-09-04] fix | AI 教练空会话栏不再留下无意义的底部留白：桌面端将“新建对话”固定到会话栏底部，空态文字在可用区域居中；已有会话时才显示破坏性“清空所有对话”。手机端保留标题栏的新建入口与抽屉结构，未改会话创建、删除或焦点控制逻辑；浏览器回归固定桌面底部入口的归属与边界。

## [2026-09-04] feat | 按错题本 A 方案将正式学生页面改为目录＋详情，接既有筛选、解析、重做与订正接口，保留 V1 轮次入口；严格区分作答结果/订正状态，旧多选格式兼容、请求失效保护与提交幂等重试。定向 11/11、前端构建及隔离 PostgreSQL/CUA 桌面手机操作通过；全量前端 177 通过/10 项其他页面断言失败/4 跳过。自动入库、上传选五题、回顾提醒与诊断档案已拆为 #475–#478；未操作真实数据，未提交/推送/发布。详见 docs/错题本A方案实施验收.md
## [2026-09-04] fix | 国内业务服务发布在公开健康检查后、AI 教练 smoke 前，新增生产 SPA 静态资源验收：从实际 HTTPS 首页提取当前构建入口脚本并验证该 `/assets/*.js` 可访问。任一步失败即进入既有应用文件回滚，不再把“API 健康但学生端入口脚本被回退为 HTML”宣布为发布成功。发布门禁回归覆盖执行顺序与两项外部资源校验；未发布。

## [2026-09-04] fix | 错题本重新练习固定在页内订正：PR #479 首轮发布后核对发现生产旧轮次开关开启、当前 AI 教练旧界面关闭，重新锁定“页内作答—既有接口落库—重试幂等—刷新回读”单路径并移除失效跳转。线上开关配置下 CUA/隔离 PostgreSQL 验证响应丢失重试只新增一次 Review/Evidence；前端 219 通过/0 失败/15 跳过、生产开关构建及双轴审查通过。用户已授权合并主分支及部署；仅前端静态发布，详情见 docs/错题本A方案实施验收.md。

## 2026-09-04 — 恢复管理员登录入口

线上普通登录仅有学生、家长和教师角色，未注册的 `/admin/login` 会被路由守卫带回普通登录，管理员无法进入专用登录表单。注册现有 AdminLogin 页面为公开路由，在普通登录页增加管理员入口，登录成功进入现有 `/teacher/management`，并兼容旧 `/admin/dashboard` 书签。沿用后端角色校验，不改变账号、密码或权限。阿磊已明确授权发布；通过专用前端静态发布通道按 main SHA 执行。

验证：合入最新 main 后前端 `test:ci` 219 pass / 0 fail / 15 skip，`vue-tsc -b && vite build` 通过；既有本机浏览器验证普通登录页链接、管理员专用页面及刷新保留路由。发布后另验线上真实入口，不将健康页代替登录路径。

## [2026-09-04] fix | 根据线上截图压缩错题本顶部：标题、待订正数与开始订正合为一行，移除大概览卡；目录限宽 240–300px，余宽交给题目，按实际内容宽度切换全宽详情。CUA 1440px 下题目上移约209px、详情加宽约119px，1920/1024/390宽度、选答与返回通过；前端219通过/0失败/15跳过、构建通过。沿用用户对本功能的合并部署授权，接口与业务状态未改。
## [2026-09-04] fix | AI 教练提示词将四步教学闭环收紧为可由当前会话判断的阶段规则：课前小测固定 3 张题卡、未完成不得进入讲解；学生说不会时只可降阶追问；连续表达两个关键关系后才可题型归纳；归纳后固定 3 张包含选择与填空的课后题卡。未新增学习状态模块或持久化事实；网关与直连流式提示词回归通过。

## [2026-09-04] fix | 以真实学生账号从知识点深链完成课前 3 题、降阶苏格拉底追问、两个关键关系与题型归纳的浏览器验收后，收紧引导阶段的答对反馈：不得由教师替学生重复完整定义、规则、公式或结论；确认最多一句，只指出学生已抓住的线索后继续下一道单问。未新增状态或持久化；网关与直连流式提示词回归通过；尚未发布。

## [2026-09-04] change | AI 教练仅替换系统提示词主体为阿磊确认的“指定教材、山东七年级考点、上传习题参考、四步闭环”版本；保留既有苏格拉底单问执行约束、题卡协议和不虚构错题/行动持久化事实的边界。网关与直连流式提示词回归通过；未提交、未发布。

## [2026-09-04] refactor | 将 AI 教练原本在运行时额外拼接的苏格拉底执行 Guard、四步阶段规则与主体提示词收为同一份可替换系统提示词；运行时只追加当前教学信息、富内容格式与 RAG 资料。网关与直连流式测试确认合并前后最终提示词长度一致、规则完整；未提交、未发布。
## [2026-09-04] fix | 错题本答案改为本次答后可见：初始详情隐藏原作答、正确答案、解析和已记录错因，只有本次提交收到服务端有效结果后显示；旧已订正状态不解锁，再练、刷新、切题重新隐藏并失效旧 AI 请求。实际 Vue 模板回归 4/4，前端 223 通过/0 失败/15 跳过，生产开关构建、隔离数据 CUA 提交丢响应重试与隐藏恢复、双轴审查通过。沿用已授权的合并部署流程，仅前端改动。

## [2026-09-04] fix | 错题本选题直接加载既有作答表单，顶部数量、状态计数和下一题遵循当前学科/状态/关键词筛选；顶部入口保留已有作答，下一题按原目录位置继续并处理当前题退出筛选。答后集中展示三组答案对照，解析按需展开，操作栏保持可触达；手机返回目录清除当前作答。正式组件＋隔离 PostgreSQL 浏览器验证读题/提交重试、切题失效、连续作答与390px手机通过；前端223通过/0失败/15跳过、生产配置构建通过。沿用错题本合并部署授权，仅前端交互与文档变更。

## [2026-09-05] fix | 国内发布发现学生上传错题迁移存在失败记录后，保持“备份—迁移—应用切换”顺序不变，并在迁移失败时补充只读诊断：仅回显该迁移的 Prisma 记录（日志截断）与新增列、表、索引、外键是否存在；不自动 resolve、不修改数据或迁移状态，也不切换应用文件。待根据生产诊断结果执行单独恢复决策。

## [2026-09-05] fix | 首次生产只读诊断确认学生上传错题迁移事务未遗留目标对象，失败原因为既有同名 relation 冲突；诊断继续只读输出该 relation 的类型和索引定义，以避免在未确认归属前修改生产对象。

## [2026-09-05] fix | 确认冲突来自 PostgreSQL 63 字符标识符截断：原迁移的两个训练集索引名被截为相同名称，第二个索引失败且整个事务回滚。改为短物理索引名并与 Prisma schema 显式 map 对齐；发布脚本只在失败记录、42P07 指纹及所有目标对象均不存在时执行一次 `migrate resolve --rolled-back` 后重试，其他状态继续失败关闭。

## [2026-09-05] fix | 生产启动验收确认学生上传错题迁移已成功落库，但服务缺少 Prisma provider 的 `@Inject('PRISMA')`，Nest 在切换前失败关闭。补齐与既有 Student providers 一致的注入 token；数据库和旧线上应用均保持不变。

## [2026-09-05] change | 国内服务已完成错题上传版本切换；发布后旧教材 RAG 验收夹具引用生产不存在的知识库 ID，6 项均在绑定前 404，未触发模型调用。按阿磊确认的新流程“不用 CI”，从生产发布工作流移除该数据依赖验收；发布保留备份、迁移、启动、健康及静态资源门禁，教材 RAG 验收改为按生产实际教材范围单独执行。

## [2026-09-04] fix | 错题本答后结果区取消粘滞操作栏，避免展开的题目解析和 AI 深度分析入口被底部按钮遮住。操作区保持在解析之后，浏览器隔离数据验证解析面板与操作栏无重叠；不改判分、作答、答案可见时机或数据接口。

## [2026-09-04] fix | 模型管理列表与测试反馈可读性

`AiModelManage.vue` 将名称、提供商、编码及用途合并展示，完整换行保留长名称；密钥状态和指纹、最近测试及时间分别合并，学生选择列按既有启用/可见/连接条件说明可选或未开放原因。测试过程中阻止重复点击，结果先展示余额不足、鉴权失败等处理建议，原始响应保留在可展开的技术详情中。未更改模型配置、学生筛选规则或 AI 教练选择器；第二张截图的具体修改意图仍待阿磊补充。

CUA 对真实 Vue 组件的隔离模拟预览验证：1440px 桌面表格完整容纳、长名称不截断；390px 页面本身无横向溢出，表格可横向滚动；余额不足、密钥错误及成功三个响应分支显示正确，未配置密钥的测试按钮禁用。前端类型检查与生产构建通过。模拟预览不连接业务服务器或模型服务商，不代表线上验收；未提交、推送或发布。

发布兼容检查补充：页面对未返回 `canTest` 的既有后端使用 `hasKey` / Ollama 能力回退判断。本次仅前端静态发布，不变更业务接口、数据库或模型凭据。

## [2026-09-04] fix | Kimi K3 连接参数兼容

Kimi K3 在真实连接测试中返回 HTTP 400，明确要求 `temperature` 为 1。OpenAI 兼容 Adapter 将 K3 的连接测试与实际聊天请求固定为该值，保留 K2 的既有 thinking 参数规则。新增 K3 回归覆盖；定向 Adapter 测试 3/3 与后端构建通过。无 Schema、迁移、模型 Key 或学生配置变更。

## [2026-09-04] fix | 模型管理测试通过优先

模型管理列表先展示连接测试通过的模型，其余模型继续按管理员拖拽顺序排列；分页在该排序之后执行，确保可用模型不会被留在后续页面。未改学生模型筛选、默认模型或模型调用顺序。

## [2026-09-04] ui | 模型管理单页收拢

AI 模型管理移除本页的标题说明、关键词/状态筛选和分页；模型以单个列表卡片展示，顶部仅保留模型总数、学生可选条件说明和新增入口。一次最多读取 100 个模型，覆盖当前全部配置；编辑、测试、启停、删除与拖拽排序保持原有行为，测试通过优先的服务端排序不变。前端生产构建和隔离模拟预览通过；未读取或改动任何模型 Key。

## [2026-09-04] fix | 教师固定五题任务回收状态

教师任务 V2 回收卡片新增未提交、待订正、已完成、未执行计数；待订正只来自本批次活跃教师任务学习轮次的 correction/variant_practice 阶段。固定题组已由教师预览逐题核对后冻结为 5 题，学生答题工作台的微测提交校验扩展为 3—5 题。定向后端 20/20、前端契约 3/3 和双端构建通过；隔离浏览器已验证教师选择范围、固定五题预览及发布。AI 教练重登恢复与隔离迁移链缺列仍待单独修复。

## 2026-09-05 学生首页与 AI 教练界面精修

- 缩短问候区，学习概况后移，统一教练入口与计划按钮文案；提高教材说明、会话列表及输入提示可读性，保留现有学习状态和接口。
- 修正错题答案可见性测试的模板边界：使用 Vue AST 提取完整详情元素，避免嵌套 article 截断，原答案/解析断言保持。
- 隔离主干版本前端测试 226 pass / 0 fail / 15 skip，生产构建通过；Chromium 首页与教练交互 9/9，桌面和手机截图已人工查看。发布目标为既有前端静态通道。

## 2026-09-05 错题本与单题互动辅导分离（本地验收）

> 后续范围说明：该独立预览不代表新 Spec 要求的共享教练会话与学习状态所有权已收敛。2026-09-05 按阿磊新要求，将本工作区识别、互动辅导及变式生成的指令来源改为 `wrong-question-coach-instructions.ts` 固定 v1，暂不依赖指令库。系统指令和题目数据分开，保留既有模型适配与普通分析行为；无 Schema、公共 HTTP、前端或生产配置变更。新增无指令库识别/变式回归，并将互动测试改为无指令库场景，均先观察失败再修改通过；四文件定向 22/22、后端 Nest build、diff whitespace 检查通过。测试 AI 为夹具，未做真实模型/浏览器复验或发布；完整新 Spec 未验收。

按阿磊“错题本不要冗余、补上来回讲解，先看实际页面”反馈，将错题本收口为收藏、筛选、原作答/知识点与开始/继续辅导入口。上传卡保留原图对照和题面核对，不提前展示整套解析；确认后可直接辅导或先保存。单题工作区挂在 AI 教练下，原题固定、逐步追问、学生复述、逐题五道练习、答错回补讲和反思分阶段；手机原题默认折叠，输入区可见，练习/反思阶段历史对话可按需展开。

复用既有上传服务、指令库与 GPT/Kimi alias/模型兼容 Adapter。新增 nullable `coaching_state` 存本人对话/阶段/反思，以 JSON CAS 防覆盖、requestId 防消息重放；训练判分与阶段同事务更新。公共题库题目和学生私密学习记录分离，五题通过仅显示待复习，不声称稳定掌握，也不新增自动复习任务。

本地后端定向 22/22、前端定向 16/16、双端生产构建通过。专用 PostgreSQL 已验证实际服务的状态持久化和 CAS，新增列 SQL 在临时表事务执行后回滚通过；Chromium 经真实 HTTP+服务+专用数据库验证上传→核对→引导→复述→五题答错→补讲→第二轮通过→反思及刷新恢复，1440×900/390×844 无横向溢出或 page error。Computer Use 另实点错题本入口并发送一轮思路。AI 输出使用确定性夹具，不代表真实 GPT/Kimi 教学质量或生产认证验收；本次未提交、推送、部署。


## [2026-09-05] fix | Issue #508 画像并发一致性前置修复

独立 main 基线 5feae9f 上，复现并修复旧计算晚提交覆盖新画像，以及内存 Store 同一事件并发消费的原子性缺口。消费先读取当前快照，再在既有学生事务锁内比较，冲突回滚凭证并最多三次重算。定向 14/14、专用本机 PostgreSQL 双连接/重复/回滚/重建/跨学生验证、后端类型检查和构建通过。最终原始全量入口 1141 通过/178 失败/25 跳过；同环境基线 1139 通过/178 失败/24 跳过，失败名称集合一致。Standards 和 Spec 独立审查均未发现本前置修复的确定性缺陷；详见 docs/audits/2026-09-05-issue508-insight-execution.md。本次只完成总需求中的一致性前置修复，不代表命名测试、分类、RAG 和画像全闭环完成；无 Schema/API 变更，未部署。

# 2026-09-05 错题完成页与延迟切片（本地，未提交/部署）

- 按阿磊要求只使用现有中转做真实对照；本地目录目前仅有指向官方端点的可用 GPT，真实 A/B 待正确的本地中转配置，未把官方凭据重定向到中转，也未发送用户几何题到官方 API。
- 复现识别成功后仍追加一次变式生成的等待，改为识别原题先返回，确认只存原题，复述通过后复用已有练习准备入口；兼容有效期内旧五题草稿。
- 完成页分阶段提示、保存状态随反思编辑更新；上传/辅导实际请求计时；模型尝试增加不含内容/凭据的耗时、重试与错误分类记录。验收证据见 `docs/audits/2026-09-05-wrong-question-performance-followup.md`。
## [2026-09-07] fix | #534 费曼评估恢复与反馈一致性

- 按阿磊确认的方案修复 explain 阶段缺失/无效评估被视为成功、推进拦截后反复整套复述的问题；原格式修复提示同时补齐 teachBack 契约。
- 经校验的判定统一决定反馈与阶段，私有评估依据与对话同次 CAS 保存；系统失败保留原进度、复述起点及客户端输入重试能力，无 Schema 迁移。
- 新增实际分析服务和辅导服务的失败回归，修复前 11 项中 8 项明确失败；后续发布与 Computer Use 证据见 #534 及 `docs/audits/2026-09-07-feynman-assessment-recovery.md`。此条仅记录代码修复，不提前宣称线上验收完成。


## 2026-09-07｜#539 错题辅导手动下一步

- 阿磊观察完整流程后确认学生可以手动进入下一步；本次只增加 guide→explain、explain→practice 两个入口。
- 保存输入/历史/阶段与手动来源，不调用模型、不把导航选择当掌握；版本与请求号保护重试和并发。保持原五题提交、反思与自动评估行为。
- 新增8项服务行为测试在实现前失败；实现后相关后端40/40、前端8/8及双端构建通过。部署和 Computer Use 验收后附 Issue #539 证据，不将本地检查写作线上完成。

## 2026-09-07 #541 学习地图与单题闭环（实施及本地验证）

阿磊确认完整地图、按需费曼、首题正确即结束、答错补讲再换新题及错题详情直接回看。新增现有服务内的地图/交互/单题/历史用例；几何图保存到变式内容；公式排版及语义判分仅用于新单题路径。采用现有 JSON 与训练表，保留旧接口、历史五题记录，明确旧二进制回退对单题记录的限制。新行为测试先红4项后绿；相关回归61项和前端8项通过，发布与实际页面验收另见 Issue #541，不以本地验证宣称线上完成。

#541 上线页面验收补充：统一上传确认页与新题开场的文案；模型双转义换行仅在学习文本显示处兼容，保留 LaTeX 命令；缩短输入区给完整地图留出阅读空间。具体线上结果继续记录于 Issue。

## [2026-09-07] 撤回错题 GPT 试用

阿磊要求直接从后端切换 GPT 测试。PR #544 / 7bc515ec 发布后，合成错题120实测：首次地图42.250秒成功；费曼19.498秒失败，重试13.185秒成功；单题变式29.655秒失败、重试90.157秒失败。共5次模型调用3次503，当前GPT路径未通过。撤回局部GPT限定，恢复试用前模型选择；不改全局模型、识图、密钥或学生事实。HTTP 503被统一包装，不能据此确定底层失败原因。测试详情见 docs/audits/2026-09-07-wrong-question-gpt-trial.md。

## [2026-09-07] 错题原题引导改为关键思维任务

根据阿磊提供的高效启发式解题规则，将旧“一个小问题/一步计算”替换为关键思维任务，合并辅助计算，卡住才逐级细化，计算失误只定位修改。新地图保留一次完整解析与答案；新 guide 追问使用同一高效规则，费曼提示词和阶段语义保持原行为。加入本人档案的年级名称上下文；未知年级不假定八年级。变式继续按已确认的单题流程执行。相关引导、地图、手动下一步、费曼与异常恢复回归56/56及后端构建通过；线上真实模型验收另行记录。

同轮线上合成四项式121验证：地图4.810秒，关键变形正确后追问2.364秒直接收尾，漏系数错误2.322秒定位到2y中的2，不再微步追问。地图易错点却出现不可验证的中间错因推测并将合法替代分组称为不当；据此局部补充地图规则：核对等式和错误示例，不照抄识别卡矛盾提示，不把等价解法列为错误。历史记录保留，后续新地图验证另记。

## [2026-09-08] fix | 错题解题思路要求标题化呈现

学习地图的完整解题使用思路、关键动作和最终答案子标题；原题对话按相关标题组织，局部纠错仅保留必要栏目。标题不增加提问轮次，费曼协议与历史记录保持原状。

## [2026-09-08] fix | 错题记录加载失败提供对应恢复入口

区分登录失效、记录不可访问、无效链接、服务异常和网络失败；不可访问时返回自己的错题本，避免无效重试，保留权限隔离。只读记录加载限制30秒，加载期间防止重复请求。本次未取得截图对应失败请求，不能将错误恢复优化表述为已确定并修复该请求根因。

## [2026-09-08] perf | 错题完整学习地图流式呈现

完整学习地图改为 Markdown SSE：学生收到“最终答案”后立即阅读，服务端只在答案、关键知识、完整解题、易错点、怎样检查五段齐全且解题思路标题通过校验后保存。首段后发生异常不静默切换模型，避免把两次模型回答拼到同一讲解；首段前仍可尝试下一个可用模型。每次尝试记录 trace、模型、首段耗时、总耗时、结果和上游状态，不记录题图、题目或学生答案。相关后端24项、类型检查与前端构建通过；未调用真实模型或线上服务，尚无新的实测耗时数据。

## [2026-09-08] ui | 错题辅导改为单列对话

按阿磊确认的对话形式，将完整解题作为首条教练消息，原题和图片默认折叠；追问、可选费曼、历次变式记录和当前答题卡在同一滚动区域展示。输入框随文字展开，保留开始变式快捷入口。复用本人 history 投影，处理读取失败和过期响应；答题与阶段判断仍由既有后端命令执行。相关前端测试24通过、5项浏览器集成跳过，类型检查及构建通过；上线界面验收另记。

## [2026-09-08] prompt | 错题完整讲解后自由对话

按阿磊确认，错题本新对话的 guide 模式采用普通追问提示词，替换关键思维问题配额与逐级设问规则：直接承接原题、学习地图和历史发言解释卡点，仅指代不清时简短澄清；不主动要求费曼或切换阶段。可选费曼与旧接口协议保持原状。相关测试20通过，后端构建通过；本次尚未部署和进行新提示词的真实模型验收。

## [2026-09-08] prompt | 完整解析必须展开必要推导

按阿磊提供的对照截图，流式与非流式学习地图共用完整讲解标准：按小问组织，已知与所求分点呈现，关键步骤说明依据、适用理由和结论，重要公式独立成行。最终答案只给结论，完整解题不得退化成提纲；保留讲完后的自由追问。10项相关测试和后端构建通过。尚未部署，未完成真实模型生成验收；旧地图不自动重写。

同轮补充：自由追问先定位具体步骤，按需解释概念、依据与结论，连续追问只展开当前卡点。错题对话的 Markdown 标题、编号列表、段落和独立公式增加明确层次与留白。10项后端测试、前后端构建通过；本地排版示例使用真实渲染器，示例文本手工编写，不作为模型质量验收。尚未部署或完成真实浏览器视觉验收。

## [2026-09-08] ui | 错题完整讲解按证明阅读节奏排版

根据阿磊提供的对照图，完整讲解要求真实 Markdown 标题、短段落、步骤说明与独立 `$$...$$` 公式块，禁止把公式和提纲堆在普通文本中；页面将章节、小问和步骤拉开层级，并为公式保留居中阅读空间。相关后端10项测试、前后端构建通过；旧学习地图不会自动补全缺失推导，新的学习地图使用此格式。尚未完成线上真实模型与浏览器验收。

## [2026-09-08] ui | 错题上传识别状态改为真实处理进度

题图上传后的等待文案从“正在连接 AI”改为“正在识别题目与作答信息”；收到模型首段内容后显示“正在整理题目、作答和知识点，生成核对卡”，避免学生误以为网络正在重连。相关前端测试与构建通过。

## 2026-09-09 引导学习三轮优化（未发布）

通过 CUA 实测线上截图入口，零基础求助返回判定暂不可用。独立工作区修正先教后问、帮助时保留草稿、应用错误不重置概念理解、刷新恢复反馈和错误答案；三轮本地固定样例UI体验完成，实际进入题型归纳。15项后端回归及前后端构建通过。真实AI与PostgreSQL端到端未验收，不称线上修复。记录见 `docs/specs/2026-09-09-guided-learning-three-rounds.md`。

同日补充：第2步从“讲解卡 + 历史折叠 + 作答表单”收敛为同一条 AI 教练对话。首轮讲解、例子、学生消息、教练反馈和当前唯一任务依次可见；未准备内容时显示教练正在准备首轮对话。生成和判定提示词明确逐级提示强度、避免机械计算设问、每轮只推进一个关键思维节点。16项相关后端回归与前后端构建通过；本项尚未重新部署。

同日性能修正：页面进入第2步时此前一次生成本课所有知识点的讲解、例子、练习和判定依据，导致首轮对话长期等待。现在只为当前未完成知识点请求首轮内容，输出上限由4096降至1200 tokens；学生完成该知识点后才生成下一个。现有快照和学生作答不删除，旧的全量快照继续可读。新增按需生成回归后，相关后端17项测试与前后端构建通过；待发布。

同日界面重做：第2步改为专注学习工作区。顶部五步进度收紧为轻量轨道；桌面端左侧显示本课知识点路线，右侧只保留教练讲解、当前问题和作答区；手机端自动折叠为单列。没有修改学习状态、作答协议或 AI 教练提示词。

## [2026-09-09] fix | 错题识图逐步预览（本地验证，未部署）

识别 SSE 新增字段预览，页面在完整卡片返回前显示题干与作答；最终解析、草稿写入与确认入库不变。分片/转义、事件顺序、失败不写入回归及桌面/手机实际组件验收详见 docs/recognition-stream-preview-acceptance.md。未改模型或提示词，未部署。

### 2026-09-09：错题模块 GLM Flash 独立发布候选
- 按阿磊最新范围仅切换错题模块，普通 AI 教练模型选择保持。
- 错题各调用复用同一 Flash 筛选，缺失时返回既有不可用提示，不自动换其他型号。
- 修复学习地图首段已到后误判超时；保留原题卡、提示词和学习数据契约。
- 不包含前序统计功能、数据库迁移或整套教练统一改动。独立构建/回归验证后再发布。

### 2026-09-09：错题优化一期 #559（未部署）
- 对应 Spec #558：有界等待、保留题图重试与调用统计；识别/解题拆分及进一步教学提示优化留在后续实验。
- 本机真实慢流复现 headers 后超时失效，修复直连请求生命周期；手机Chrome验证超时和关闭后的原图保留、手动重试。
- 复用前序未发布统计设计，仅接入错题路径；真实隔离PG新增迁移、聚合和HTTP权限验证通过。
- 扩展地图生命周期测试的3项既存失败在已发布HEAD也复现，未改其业务行为或为变绿重写预期；不宣称完整线上闭环已验收。

## 2026-09-09 错题核对卡选项展示修复

- 在与截图匹配的新版工作树补强题干下的选项区域：逐项展示标签、内容和公式；旧草稿缺选项时明确提示重新识别。
- 识别指令明确 options 对象格式与原图实际数量；原题选择题缺少至少两个选项时不再返回成功核对卡。无接口、Schema 或生产数据改动。
- 验证：前端 4/4、后端识别相关 16/16；前后端构建通过。真实组件以合成识别卡在 Chromium 1440/390 宽度检查，两项公式均渲染且无横向溢出。未做真实模型识别或线上验收，未提交/发布。

## 2026-09-09 #557 错题讲解与流式阅读（本地未发布）

按阿磊授权修复完整讲解生成、公式显示和流式体验。取消短提示拼装地图，精确旧模板可补生成并保留学习记录；追问新增流式入口复用既有 CAS/幂等，失败不保存半回复；公式统一展示并保护流式未闭合表达式。选项已解决、章节页未纳入。后端55/55、前端10/10、两端构建及合成本地页面链路通过，两轴审查问题已修复。真实模型教学质量、真实数据库和生产闭环未验收，未提交/推送/发布。详见 docs/audits/2026-09-09-wrongbook-feedback.md。

## 2026-09-09 — #561 AI 教练交互优化（本地实现）

- 正式 AiTeacher 输入区新增可编辑的起步模板及普通对话快捷追问；已有草稿时禁用，点击不自动发送。结构化题目/学习轮次继续使用原流程。
- 上传与回复显示不同等待提示，按当前请求等待时长计时；未声称识别模型内部阶段。
- 前端类型检查与生产构建通过；真实 Chrome 页面集成测试通过（接口使用合成响应），包含快捷追问填入、草稿保护及既有五条交互路径。未部署，未修改后端或学习事实。

## 2026-09-09 #563 错题核对交互

- 先创建 GitHub Issue #563 并记录六项验收，再实施选项修改/增删、当时作答（单/多选、未作答）、缺选项补齐、更多信息折叠、原图放大及保存/进入辅导独立反馈。共享规则不变。
- 确认服务在写事务外重新核验改过的题面，事务内重验草稿有效期、内容与归属后同存选项、错题卡、答案和辅导上下文；未通过校验不入库。无新增数据库结构。
- 本地：后端相关44/44、前端8/8、浏览器+真实隔离 PostgreSQL 联调1/1，前后端构建通过。浏览器以合成题图、确定性 AI 结果验证1440/390显示、公式、键盘关闭原图、补删选项、识别/核验失败保留修改、保存后导航及读取失败重试不重复入库。
- 联调发现手机固定原图栏遮挡添加按钮，已改为弹窗头部入口并重验；原图权限旧测试夹具补齐 EventEmitter，断言不变。
- 状态：本地实现与联调完成，未提交 Git/合并/部署；真实 AI 供应商识别和核验质量未在本轮实测。Issue 保持打开，等待代码交付。

## [2026-09-10] fix | #564 公式编号完整匹配，消除混排中的数字尾巴（本地验证，未部署）

公式恢复改为单次匹配完整数字编号，避免逐条替换编号 1 时误吞编号 10/12 的前缀，将整块公式插入正文并留下数字。新增 12 个块级公式与正文行内公式混排回归，修复前失败、修复后普通和流式渲染均通过；相关公式、富文本和图示测试 15/15、前端类型检查与生产构建通过。未读取截图原始会话，未执行线上验收、Git 提交或部署。本次只处理显示异常，讲解精简与专项检验仍待讨论。

## [2026-09-10] fix | #564 错题讲解按题目复杂度组织（本地验证，未部署）

同步调整普通与流式学习地图提示词：简单单问题采用必要步骤与具体错因，取消强制内层标题和方法模型；复杂题保留关键推理，必要术语随步骤解释，正负号公式准确对应，不编造学生思考过程。知识与自检已融入正文时省略重复栏目。服务端相应允许可选知识/自检为空、取消强制“解题思路”内层标题，继续检查必要内容；页面沿用现有 Markdown 展示。新增简洁地图接受及缺失/空白必要章节拒绝回归，相关后端测试 57/57 与后端构建通过。真实模型质量、线上路径尚未验收；不自动重写已保存的完整讲解，未提交或部署。

## [2026-09-10] feat | #564 错题页基于上下文的对话练习（本地实现，未部署）

复用错题教练对话入口及模型适配，允许 AI 按知识目标、近期师生对话和已有练习证据灵活出题、反馈和建议结束，总题数与题型不固定。题目/判定依据/回答/提示与状态由既有私有 coachingState 保存；待评估回答先落盘、失败刷新可重试，同键幂等与 CAS 防止交错覆盖，失败也可暂停并保留未评估草稿。前端同一输入框作答，支持暂停继续，结构化内容仅在完整验证后展示；普通追问流式不变。新功能不替代原有变式阶段或长期掌握记录，无 Schema 变更。后端相关 63/63、前端渲染 15/15 与前后端构建通过；合成模型、内存存储及真实页面/控制器/服务的 Chrome 闭环验收覆盖失败重试、刷新恢复、针对性下一题及完成，320/390/1280 宽度无横向溢出。真实模型与真实数据库尚未验收，未 Git 提交、推送或部署。

## [2026-09-10] fix | #564 后端执行对话练习停止标准（本地验证，未部署）

新增按不同题首次评估推导的停止策略：两连独立正确通过、三连错误转补讲、五题上限需巩固，两连对优先。AI 提前结束不放行、达标后的候选新题不保存不展示；暂停保留计数，关键提示清零独立正确而普通追问不清零；正确回答后的讲解不反向否定独立性。第一题独立答对后下一题要求开放作答/解释；新一轮独立计数，历史保留。页面显示 1/2 与已评估数并区分通过/需巩固。相关后端 68/68、前后端构建通过；Chrome 合成模型路径验证一次正确继续、二次正确结束、刷新和失败重试，320/390/1280 宽度无溢出，数学字体加载通过。未进行真实模型或线上验收，未 Git 提交/推送/部署。

## [2026-09-10] fix | #564 对话练习的同次提示不再误计独立答对（本地验证，未部署）

当 AI 在同一次回复中提供关键提示并给出下一题时，新题会继承已提示标记；该题后续答对不进入“两次连续独立答对”的停止计数。补充服务级回归覆盖首题同次提示、答对后独立性与连续正确计数；不改 API、Schema、原有变式流程或长期掌握记录。真实模型与线上路径仍待验收。

## 2026-09-09 — 普通选库对话拒答修复（本地）
定位到固定问候、零片段直接拒答和强制教学提示词。普通选库会话现在每轮携带背景节选及历史，空检索仍调用模型，流式关闭教材直接回答后处理；正式任务保留旧约束。16 项定向回归通过，后端构建通过。尚未进行线上真实模型体验、未部署。背景是有界节选，不宣称完整读取整本教材。

### 普通选库背景完善（本地，未部署）
背景扩展为多文档清单、解析目录和有界正文；普通/流式共用读取，指代追问结合历史检索。新增背景覆盖、预算、空授权范围、索引未就绪及读取失败测试。尚未线上模型验收。

### 2026-09-09 普通选库对话补修（本地，未部署）
- 移除直连、网关及默认模型回退路径对十字以内正常回复的错误拒绝；空白与空响应标记仍拒绝。
- 普通选库非流式模型异常使用可重试提示，并记录模型耗时，避免异常被解释为教材缺失。
- 增加短回复、空白、模型失败、连续两轮背景与历史传递回归。三组定向测试 30/30，后端构建及 diff 检查通过；模型与数据库为测试替身，不代表真实模型或线上用户流程验收。
- 当前未提交、未部署。大知识库仍使用有界背景与相关检索，不能声称每轮全量阅读；真实模型效果与耗时仍待验收。


## 2026-09-09 轻量普通对话上下文（本地实现，未提交/发布）

按阿磊同意的轻量方向抽取 ConversationContext，统一历史、选库背景与有效教师指令，修复早返回漏指令。普通流失败移除前后端自动重试；首正文与整段超时分离，停止/断开经既有 LearningUnit 链路取消模型 HTTP 请求，半段不作为成功落库。保留正式任务和数据库所有权，不新增依赖。功能、真实本机 HTTP 与 Chrome 合成接口交互已验证；本机 Gemma 七轮试聊仍有教学解释错误与风格偏离，GLM 和线上完整路径尚未验收。详见 docs/acceptance/2026-09-09-lightweight-conversation.md。


## 2026-09-10 轻量对话实际 GLM 验收（未发布）

经阿磊明确批准，只读使用服务器 GLM-5.3-Flash 配置，在独立进程执行候选代码及合成上下文。7 次对话完成、1 次取消；首正文 526～815ms、中位639ms，完整回复689～3806ms，取消后迭代2ms结束。分数/完全平方错题的关键结论、连续追问、话题切换和缺失页码边界通过；仍有措辞及风格局限，科普内容不在事实核验范围。未修改部署文件或学生数据，未提交/发布，线上学生完整路径仍待验收。见 docs/acceptance/2026-09-10-glm-lightweight-validation.md。


## 2026-09-10 AI 教练可靠性收口（候选未发布）

已复现 GPT 总期限和首字期限分别在 15 秒截断；线上管理入口将 GPT 与 GLM 总期限改为 60000ms。GLM 3241 字回复 25.693 秒正常结束，验证超过旧期限仍完成。候选代码补齐首字期限、普通 GLM 原图识别、取消/错误传播、普通对话统计及刷新定位。55 项定向回归、后端构建、前端构建和 vue-tsc 均通过。实际三学生并发及跨账号隔离通过。Computer Use 后续连续超时，候选刷新与上传页面验收未完成，新识图链路尚未做线上验收；未提交、推送或部署候选代码。详细证据见 docs/acceptance/2026-09-10-coach-followup-validation.md。

## [2026-09-10] fix | #564 线上错题验收后的讲解与独立作答收口（本地验证，未部署）

真实学生会话复现：简单因式分解题仍被流式服务强制渲染为固定多标题；AI 在首道练习前给出方法提示却把 `hintProvided` 标为 false，导致两道题后提前通过。难度 1/2 的地图现在只保存必要步骤与针对原答案的具体差异，流式模型仍输出旧标题时保存前也会压缩为这两段；难度 3 保持分段讲解。对话练习的首题若可见前言含方法、公式、计算关系或步骤提示，服务端保守标为已提示，不再只信任模型布尔值；提示词同步要求模型如实标记。新增非流式、流式和漏报提示回归，定向后端 36/36 通过。既有本地 `tsc` 因 Prisma 生成类型缺少已上线的 `coachingState` 字段失败，非本次修改引入；尚未重新线上验收、提交或部署。

## 2026-09-11 · #589 四步错题对话落地

在独立分支实现已认可的对话布局、导航与判定分离、结构化选项卡、上下文调题、图片引用及恢复。复用现有错题 AI 通路和共享选项组件，未部署。具体验证边界及迁移说明：docs/specs/589-wrong-book-dialogue.md。


## 2026-09-12 · 书本蓝生产候选移植

- 从 origin/main 53c56c0e 创建 codex/book-blue-production，将阿磊确认的书本蓝视觉迁移至最新聊天样式，保留项目、对话指令及后续业务提交。本地含大量未提交修改的工作区未改动。
- 前端 CI 命令：269 通过、0 失败、33 跳过；构建通过。新增视觉浏览器回归通过，覆盖 320–1440px、主题局部性和导航折叠。现有浏览器选定集 3 通过、2 失败；未修改主分支同样 3 通过、2 失败，旧用例仍定位已替换的 selected-kb-bar / el-dialog__headerbtn 等控件。
- 候选仅准备并本地验证，尚未推送和部署。待明确远程目的地授权、精确 SHA 发布确认及 CI 门禁路径；不宣称线上验收通过。


## 2026-09-12 前端发布浏览器门禁修复

- 更新错题入口浏览器测试以验证当前阶段导航、对话练习命令、原图区域和消息输入框；保留鉴权、答错再练、输入保留、反思保存刷新恢复以及手机布局检查。
- 修复顶部导航显示后错题页面占满视口导致手机输入框越界：页面高度同时受父容器可用高度约束。
- 验证：完整发布浏览器测试 9/9 通过；前端单测 269 通过、34 跳过；生产构建通过。
- Actions 首轮结果：8 项通过，首项在包含 Chrome 冷启动的 10 秒总时限处取消；将首项总预算调整为 30 秒，保持元素等待 8 秒和全部内容断言。


## 2026-09-12 对话大屏留白调整

- 根据阿磊截图反馈，将对话正文、快捷提示和输入框的共享最大宽度从 840px 放宽到 1080px，保留桌面最小边距与现有手机宽度。


## 2026-09-12 合并 AI 教练指令入口

- 移除项目行的指令快捷按钮，对话数明确显示为“X 个对话”；统一从输入区“指令”编辑本次对话或整个项目的默认偏好。
- 项目设置保留名称和教材管理，项目指令使用独立编辑模式，避免重复编辑入口。项目默认仅用于之后新建的对话，保留现有作用范围。
- 桌面/手机浏览器验证项目保存和本次对话偏好不互相覆盖；前端单测与构建通过。


## 2026-09-13 AI 教练新对话学习入口

- 欢迎区增加讲懂一道题、复习知识点、修改作文和练习英语四个入口，沿用书本蓝。
- 点击填入简短提问提纲并聚焦输入框，不自动发送，不覆盖已有草稿；首条消息发送后收起，已有会话不显示。移除欢迎状态重复的快捷提示组，保留对话追问。
- 桌面与手机流程验证通过，项目归属保持，单测和构建通过。


## 2026-09-13 简化 AI 教练顶部标题

- 按阿磊截图移除侧栏品牌副标题及聊天区标题下的小字，保留标题和原有居中布局。


## 2026-09-13 新建对话移至左栏顶部

- 左栏品牌标题替换为书本蓝新建对话按钮，保留折叠操作。侧栏收起或手机抽屉关闭时按钮转到聊天顶部，任何状态只渲染一个新建按钮。
- 沿用当前项目归属、草稿和新建行为；桌面折叠展开、手机及项目归属浏览器检查通过，单测构建通过。


## 2026-09-13 AI 教练排版与控件层级收敛

- 顶部收至 64px，历史标题统一 14px、日期 12px；正文保留桌面 17px / 手机 16px，行距 1.8，收紧段落和列表间距，保留 1080px 内容宽度。
- 回答操作移除分隔线和填充底色；指令、模型及项目设置控件统一书本蓝和灰蓝，保留全站主题。
- 272 项单测、构建及 16 项浏览器检查通过；使用隔离接口数据检查桌面与手机截图，不代表真实学生 AI 服务验收。
