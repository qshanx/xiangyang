# CONTRACT.md —— 学习核心与兼容接口契约

## #1476 普通 AI 教练上游型号回执

普通 AI 教练的 GPT‑6.2 Sol 文本流沿用页面随机请求号。管理员可用 AI 调用统计的 'coach_upstream_model' 按号核对完成流实际报告的型号、业务尝试和网关回退。网关头缺失或代理内路由无法证实时显示 unknown，型号缺失、异常、冲突或流未完成时不写入型号值。直连回退记录为 unavailable，不把配置型号当作实际型号。工具轮无可见正文时不作有效型号证明。回执只含技术字段，学生回复和模型回退协议不变。


## 拍题性能诊断（#1154，本地增量，未部署）

性能候选新增 `POST pages/:id/transcribe/stream`，同一拍题owner与幂等命令，机器请求契约为 `PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA`。SSE `delta.content` 是当前完整题面卡片的转录预览快照，不含参考答案和判分；`done` 才返回已保存的 BatchView；`error` 明确失败。未完整生成的工具参数不执行、不写库；完整提案继续通过原工具校验与事务。断线后既有有界任务可继续保存，重连读取权威批次；显式停止仍走原cancel接口。旧JSON接口保留，新旧前后端兼容部署需先服务端、后客户端；回退先客户端，无数据迁移。

`PhotoStudyController` 在已授权请求携带合法 UUID v4 `X-Photo-Trace` 时记录请求级技术耗时，并在尚未发送响应头时附加 `X-Photo-Trace` / `Server-Timing`。缺少或非法追踪头沿用原行为；不改变 JSON、权限、状态、幂等键或数据库结构，无迁移。移除诊断代码即可回滚，旧前后端均兼容。追踪号仅用于诊断关联，不用于身份或业务去重。浏览器只在当前标签页显式开启诊断后生成追踪头，不增加遥测网络请求；保留最近 200 条内存记录。

计时起点在 Nest Controller 拦截器，包含 multipart 接收与方法执行，不包括前置代理缓冲、鉴权前处理、响应序列化和回传。`agent_total` 包含工具保存及运行校验，不得与其子阶段直接相加或当作纯模型生成时间；HTTP 成功也不表示识别业务成功。使用方式、样本及真实站点基线见 [性能诊断记录](docs/acceptance/photo-study-latency/issue1154.md)。

## 普通 AI 教练教材原页（#1472）

已保存的 PDF 引用有明确版次及物理页码时，普通 V1 教练电脑端先用[学生教材接口](backend/src/student/student.controller.ts)读取该物理页的 PNG。接口使用已有学生身份、教材可见性、ready 版次和原文件 SHA-256 校验，结果仅供当次原页阅读。原件仍可通过「打开完整 PDF」沿旧票据入口读取，非电脑端及缺少版次或页码的历史引用沿原阅读器入口。测试真源见[真实浏览器与隔离 PostgreSQL](backend/test/coach-textbook-flow.browser.postgres.integration.spec.ts)。

新增接口为只读，旧客户端、票据和 Range 路径保持兼容，无数据库迁移。先升级后端再升级前端，回退时先切回旧前端。

## 普通 AI 教练原生题卡错题收录

- 普通学生教练中的已保存原生单选卡，绑定本人实际作答与独立判错后，才在聊天完成事务中收录。必须具备题干、完整选项、提交选项、独立参考选项与有效提示。正确、不确定、无法建立来源的作答继续原反馈。拍题、课堂、订正练习和互动诊断工具不进入此路径。
- 同一作答消息只记录一次，同卡新的错误作答递增本题发生次数。回合完成事件及刷新回读保留已提交的收录信息，未成功不显示收录。私有题仍为 `status=0`、`pending_review`，正式供给、管理审核和教师题库均按专属来源排除；原题读取与订正只允许本人，订正同时核验 WrongQuestion 归属、来源与题面内容版本。私有题订正的审核、学习证据和生命周期收据同事务提交，旧订正回执的重放不再写入状态。
- 已登录学生本人错题列表可为待订正且通过来源和题面核验的私有单选题返回 `canCorrectOriginal: true`。桌面「待订正」中的「开始订正」沿既有顺序选择这一题时，打开既有原题作答区。详情、跟着学习和其它列表入口照原有方式操作。
- 继续复用已有消息、题目、错题本与生命周期表，无迁移，公开请求字段兼容。启用首条私有写入之前先部署私有题目读取门禁；有记录后，回退写入时继续保留私有读取授权和现存历史。不得回滚到会跨学生读取私有题目的旧版本。

## 整页拍题 Agent（#1109）

新增网络字段与命令的唯一机器契约为 [photo-agent-contract.ts](backend/src/student/photo-study/photo-agent-contract.ts)，由拍题模块维护，前后端直接引用类型/解码；JSON Schema 校验实际序列化投影。旧 BatchView 基础字段仍沿原拍题接口，本文不复制其字段表。最低保证及验证合同见 [Spec](docs/specs/2026-10-26-photo-page-agent.md)。

学生本人使用 `POST /student/photo-study/pages/:id/transcribe` 启动 collect 批量整页转录，以 requestId 和批次版本绑定；相同请求重放读取已存结果，异载荷拒绝。`POST /student/photo-study/pages/:id/transcribe/cancel` 绑定该运行请求并取消；`POST /student/photo-study/candidates/:id/review` 原子提交核对题面、当前评估与处理决定。请求定义与安全 page.agent / candidate.source、review 投影见机器契约；所有响应保留私有缓存与本人权限，私有运行绑定/工具回执不出接口。

整页来源使用显式 source，regions 为空；旧候选 source/review 为空时沿旧管线。正式 collect 仍由原 owner 执行，只消费已核对的当前整页候选，不再为该来源启动独立参考任务。模型建议、勾选及用户处理决定分别保存；改题面/作答使旧确认失效。旧 `complete` 保持逐题处理条件；新 `complete-selection` 明确将未选候选排除并在所选候选均已收录后完成。`review` 允许保存待核对草稿，保留原勾选；显式收录错题仍要求核对完整。

#1145 收尾增量：`complete-selection` 命令新增可选 `discardRemaining` 布尔值，机器类型、Schema 与解码仍只维护在上述契约文件。缺省或 false 保持原条件；仅显式 true 允许 collect 批量批次在停止采集、无在途识别时原子排除全部尚未收录候选并完成，即使候选缺信息、重复或某些页面尚未识别。已收录的错题/收藏、原题、判定及学习事实不变；仍核验本人、期望版本、候选锁与同载荷幂等回执。不同结束意图不能复用同一回执。暂存退出不调用完成接口，确认题面、选择和查看位置已保存后保持 draft；未保存编辑须先保存或取消。无数据库迁移；旧客户端兼容，新前后端一起发布，回滚应用保留已写事实，不删除原图/记录。

PhotoCollectionOwner 新增事务内的本人完整题重复检查；collect 沿用逐候选结果中的 error 返回“已有相同题目”提示，拒绝新收录并保留原错题、作答、掌握状态及本归属。跨本人不同错题本同样检查，用户须排除新候选才完成处理；不做模糊合并，不自动关联旧错题。完整题身份与必要图形边界见 Spec。本人完整题去重同时覆盖独立收藏和错题；不做模糊合并，不自动关联旧题。

#1145 本地变更（未发布、待完整验收）：`POST /student/photo-study/candidates/:id/save-to-book` 接受候选及批次期望版本和 requestId，将已选的答对/待判断整页题保存为独立收藏；`GET /student/photo-study/saved-questions` 只返回本人收藏；`POST /student/photo-study/batches/:id/complete-selection` 完成已选题的收录并排除未选题。新增 BatchView 的可空 `savedQuestionId` 区分收藏和既有 `wrongQuestionId`。原错题 collect 不接受非错题，旧接口保持既有语义；收藏与错题共享完整题去重锁。收藏不写错误次数、订正或成绩，辅导复用本人拍题 session，保留原图和判定。所有新接口私有 no-store，候选和本均核验本人权限，写入以版本、行锁和回执保护。

迁移 [20261101010000](backend/prisma/migrations/20261101010000_photo_saved_questions/migration.sql) 仅新增收藏表并引用现有候选、用户和错题本，不改写历史数据；先应用迁移再部署新后端和前端。回滚前停止新收藏和处理在途收录，保留收藏表、原候选及原图，不将收藏转为错题；旧版本无法显示新收藏，需保留兼容读取或恢复新版本后再操作。不得用破坏性回滚删除收藏记录。

管理员 `POST /ai-models/:id/test-agent` 新增可选 scope=photo；缺省仍为 coach。photo 强制图像工具往返，保存独立 photoAgentCapability；`DELETE /ai-models/:id/agent-capability?scope=photo` 只撤销拍题证明。原教练证明、主备核验与默认接口保持。模型/目的地址/请求策略/证明变化使在途绑定失效，不自动切模型或改用教练 alias。

迁移 [20261026140000](backend/prisma/migrations/20261026140000_photo_page_agent/migration.sql) 只新增可空列，无历史回填。先迁移再更新服务端与前端；回滚保留新列及已写整页数据，使用仍支持新来源的修复版本或暂停新入口，不能让只认识 regions 的旧服务继续操作新候选。具体兼容及回滚条件见 Spec。

## 教练只读呈现扩展

仅普通学习教练 V1 和错题本单题自然对话协商此扩展。它不属于下方 Agent UI 的提交或回执协议。普通模型和已验证的 Agent 都在原消息正文中附加可选 Markdown 引用定义。Agent 的工具、插入偏移、问答卡及保存接口沿用原契约，标记不能跨工具插入点。无新数据库字段。旧客户端按标准 Markdown 显示唯一一份正文。

示例中空行、独占的起止行、单引号和成对的消息内标识均为协议的一部分。

```markdown
[xy1-size]: #xy '{"type":"table","style":"full_border","cols":[1],"align":["left","right"]}'

| 边长 | 面积 |
| --- | --- |
| 3 | 9 |

[xy1-size-end]: #xy
```

- 每个消息正文片段最多允许 12 个独立块。ID 匹配 `[a-z][a-z0-9]{0,15}`，不能嵌套。单行头含标记至多 1024 个 UTF-16 码元，正文至多 12000。代码围栏内为普通代码。未闭合、未知、越界或标识重复时只渲染基础正文。不得传 HTML、CSS、事件或可执行图形。输入经现有 Markdown、数学和图示渲染后，只有校验成功的完整块才增加受控样式。
- `table` 对应一张表，至多 100 行数据和 16 列。行列从 0 开始，不计表头。样式 `horizontal/full_border/striped/grouped`，显式 `border` 的 `outer/rows/all` 覆盖预设，省略或 `auto` 沿用预设。分组仅传严格递增且以 0 开始的组首行 `groups`。可选 `header` 为布尔，`rows/cols` 为不重复的重点索引，`cells` 为至多 32 对不重复的 [行,列]，`align` 按整表列数列出 left/right/center。表头仍为粗体。无标记时默认保持原样。
- 电脑端普通学习教练 V1 取得有效组件资格后，对没有协议标记、已完成且不含题卡与工具分段的回答，可按现有结构排版。对比提问中点名的两个概念可并排呈现，至少两行数据、两列的表格可增强，多步解题可突出有序步骤。只使用原文，不推断数值、来源或生成图表，不改变历史存储。流式生成中、中断、资格撤回和其他入口保持原行为。
- `list` 对应一个有序或无序列表，`style` 为 grouped 或 items，最多 80 项、4 层。标记和层级仍由语义化的 ol/ul/li 承载。
- `cards` 的 `kind` 为 knowledge/formula/example/contrast/mistake/result。用顶层 Markdown 分隔线分开 1–6 张卡，`layout` 为 stack（默认）、compare（正好两张）或 grid。内容可包含标题、段落、公式、列表、引用和表格。只读，不折叠、不承载提交或授权。
- 受控数值区块以四级标题“示例数据 · 范围”或“用户提供 · 范围”和一张明文表组成。前者必须显式标明示例，后者的范围、表头、行值和顺序必须与对应学生输入的连续记录一致。仅接受 `source` 为 example 或 input，不接受模型自称已验证。需要核对的业务状态仍以原有接口为准。
- `metrics` 的表头依次为项目、数值、总量、单位、说明、状态，最多 6 项。状态为达标、有误、注意、正常、待确认。缺失值用 “—”，非负数最大 1000000，最多四位小数。总量为零或数值缺失时只显示待确认。单位为 % 时总量须省略为 “—”，数值不超过 100。其余进度由前端根据分子分母计算。
- `chart` 的 `kind` 为 bar（横向柱状）、line（时间趋势）或 pie（环形）。表头依次为类别、数值、单位，折线首列为时间。1–16 行，标签不重复，单位相同且不超过 8 字。数值边界同上，总量为正，百分比不超过 100。环形最多 6 项，百分比总和为 100。折线至少两个点，首列须统一为按数值递增的 1–6 位整数、YYYY-MM 或合法 YYYY-MM-DD。点位按真实间隔和零基线计算。图题、明文标签、数值与单位保留为文本。无任意 SVG 输入。
- `tree` 只允许一个单根无序列表，2–4 层，至多 24 个纯文字节点，每个最多 48 个码元。同级标签不能重复，父子关系由嵌套确定。
- 电脑端 V1 与错题单题在原资格有效时，随组件头另发 `X-Coach-Figures: scene-v1`。只有已验证路由的可见讲解声明此能力。缺少或不识别扩展头时仍使用原组件版本。错题地图、引导、练习、提示和专用验收请求不声明画布。关停页面协商即可退回原有只读呈现，无数据库迁移。
- 每条完成消息可在独立可读的说明中使用一行 `[xy1-scene-inline]: #xy '…'`。单引号内为 `type: "scene"` 的 JSON，整行最多 1024 个码元。普通回答直接使用该声明。已协商扩展且工具路由已核验时，Agent 可自主选择 `draw_interactive_scene`。单个完整工具调用经共享解码后，讲解、图形声明和观察建议作为一条助手正文返回，不创建作答回执，不续调。图形校验失败只保留独立讲解，工具分段不完整或混合调用时拒绝执行。绘图声明及识别出的残片不进入英文朗读。未完成、拒绝图形、只提示、题卡、静态数学图或缺少资格时不挂载。未知或不合法的图形回退为原说明，不按题目、数值或错句修改模型讲解。
  - `param` 可选，按变量名、最小值、最大值、可选初值、可选标签指定一个共享参数。初值默认取最小值。`let` 可按顺序定义派生量，引用只允许已声明变量和常量 pi。算式仅识别有界四则、幂、括号及 sin、cos、sqrt、abs。断点或越界风险可导致整图回退。
  - `views` 包含一至两个视图，`axes` 可注明横纵轴标签。每个视图的 `marks` 由 plot、trace、line、arrow、circle、point、text 组合，共不超过 16 个图元。组件绘制可信 SVG，不运行输入脚本或加载外部资源。拖动、播放、标记和重置仅改变当前图，重进从声明的初值开始。
  - 选择式绘图工具支持 `construction: { lengths: [a, b], goal: 'distance' | 'path', direction?: number }`。两段同单位的长度各在 0.001 至 10000 间，初始方向角在 −360° 至 360° 间。只开放转动角。若画布精度不足以显示两端距离的实际上下界，保留文字并提示图示未通过核对。操作中的读数若经过舍入，用“≈”标出，标记位置仍取原始值。自由图可带 `inspect: { at: [x1, x2], relation: 'higher' | 'lower' | 'equal' }`，比较第一视图中唯一函数的第二次输出相对第一次的关系。取值须不同、能在页面输入且可见读数支持这一关系。核对失败时给出提示，保留独立讲解，不补图。旧图无需该参数。
- 指标、图表的标题（包含来源标志）和每个单元格至多 64 个码元，标签唯一。指标项目名最多 32 字。输入未核对通过时不绘制增强呈现。没有“业务已核验”之类的模型可写状态。高级块只读，成绩、提交、归档、完成及掌握状态以对应的业务回执为准。
- 登录学生进入普通 V1 或错题单题页，经 `GET /api/student/coach-components` 只读查询本人的可选呈现范围。业务服务拥有[共享返回契约与校验器](backend/src/learning-core/public/v1/coach-agent-ui.ts)（`CoachComponentAccess`、`coachComponentLifetime`），沿用 HTTP 成功信封，`Cache-Control: private, no-store`。不接收目标账号，不返回身份、路由或凭证。未开通只返回两项关闭标志。客户端按服务器剩余时间扣除请求耗时，版本不识别、网络失败、已过期或切换身份时立即降级，不存盘。历史原文、题卡和学习状态不回写。
- 页面 `meta[name=xy-coach-components]`（空格分隔 `learning`、`wrong`，或 `off`）仅能缩小范围。无标签时，未设置构建变量即可采用服务端范围，显式设置的 `VITE_STUDENT_COACH_COMPONENTS_V1_ENABLED` 和 `VITE_WRONG_COACH_COMPONENTS_V1_ENABLED` 仅允许字面值 true。只在获准后声明 `X-Coach-Components: 03c-components-v1`。普通前端先读资格，已启用时每次发题前重查，窗口重新获得焦点时也会复核。服务端对新请求独立判定。查询接口无数据迁移，新页面遇旧后端无接口时保留基础呈现。
- 普通入口由服务端的 `COACH_COMPONENTS_V1_AUDIENCE` 决定学生范围。仅精确的 `all` 对所有登录学生生效，仍须满足下述教练开关与路由条件。此时返回两分钟有效的范围，在原有五个字段上加 `refreshAfterMs: 60000`，空闲时每分钟复核。旧页面不能识别新增字段时降级，刷新加载新版后生效。首次启用时已打开的页面可刷新。回退使用显式 `off` 并重载，任何未知值均关闭，即使保留了单人试用配置。回退旧代码前应同时移除旧试用配置或关闭组件开关。
- 未设置该变量或精确选用 `pilot` 时，沿用原五字段、每 5 秒复核的单账号范围，仅接受服务端指定的一名已登录学生。将 `COACH_COMPONENTS_V1_PILOT_USER_ID` 设为该学生的十进制正整数 ID，`COACH_COMPONENTS_V1_PILOT_UNTIL` 设为本次验收结束时间（十位 Unix 秒）。V1 普通/流式对话、错题地图和错题阶段流式请求均逐次校验。缺少任一配置、格式错误、身份不一致、已到期或能力头不唯一均不协商。身份不从请求正文、浏览器配置或自填身份头读取。两种范围下，撤回生效后下一次请求即使保留原能力头也回到基础路径。撤回后刷新核对历史原文。
- 对应 02C 开关打开后，还须显式设置 `STUDENT_COACH_COMPONENTS_V1_ENABLED=true` 或 `WRONG_COACH_COMPONENTS_V1_ENABLED=true`，并在 `COACH_COMPONENTS_V1_VERIFIED_ROUTES` 中逗号分隔列出经验证的路由。可选键为 `direct:<provider>:<modelCode>`、`gateway:<alias>`、`agent:<alias>:<actualModel>:<routeRevision>`，无通配符。普通模型在业务层换路时重算。普通网关按别名匹配，网关内部重试可沿 `fallbackAlias` 使用同一份消息。登记别名前必须确认它没有备用路由，或主路由与整条备用链都已验证适配该协议。无法确认时不登记。Agent 仍使用现有能力证明，绑定的潜在备选也须在清单中。普通路由的别名或直连配置变化后，应撤掉旧准入、重新验证。配置缺失默认停用。
- 学习地图和引导只声明结构类格式。错题练习、提示、专用机器任务和独立拍题不声明扩展。V2 和其他页面无此入口。关闭页面开关后仍保留原文、旧题卡和既有 Agent 展示。关闭后端开关停用新请求的能力声明，既有工具循环沿原快照完成。

在该扩展内，表格数据行的实际列数必须与表头一致。经过数学占位和转义处理后仍不一致时，保留整块可读原文，不据此绘图。未匹配当前输入的来源声明只显示为待确认，停止、历史重进、非法元数据或关闭扩展时同样适用。Agent 同一次运行重进时取原有版本与本次页面声明的交集，不能凭旧快照向不支持的客户端继续声明扩展，也不为旧运行升级能力。原教材和教学快照、已提交的工具回执保持不变。

### 03C 单账号限时验收（#1500）

电脑端 V1、错题单题页显式进入 `?coachAcceptance=03c`。仅此入口消费 [CoachPresentationCheck](backend/src/learning-core/public/v1/coach-agent-ui.ts)，不会给普通对话、历史、V2、拍题或其他账号打开开关。服务端核对当前学生角色、指定账号与原合成错题归属。一次性凭证只经请求体提交，不写入地址、日志、浏览器存储或仓库。校验值绑定唯一账号、合成题和随机凭证。昵称、请求头和客户端 ID 均无授权效力。

- `/api/student/coach-acceptance` 提供 GET 只读状态、POST `/open` 提交 `{ticket}`、POST `/ask` 提交 `{coach:'learning'|'wrong'}` 和原组件版本头、POST `/revoke` 撤回。均按当前身份返回不缓存的状态。只允许服务端固定两道合成问题，不接受任意消息、附件、模型或学习命令。激活后最多 30 分钟，至北京时间 2026-12-16 00:00 截止。撤回与过期均不再显示回答，禁止重开。拒绝、连接失败或结果未知时不自动转到普通发题。
- 验收复用正式教练提示、网关和只读呈现。独立新增 `coach_presentation_checks`，批次主键唯一。按主体、截止、未撤回和未占用条件原子占用每个教练一次，持久化后才发起一次推理，失败也不返还。只保存合成验收结果供回看，不写聊天、错题进度或学习结果。撤回不追回已经出站的消耗。旧版本忽略新表，回退保留占用记录。旧网关无专用入口时不发题。
- 网关经服务间认证，POST `/v1/coach-presentation/preflight` 核对唯一的直达官方 Flash 文本路由、模型清单与 CNY 余额，仅返回路由修订与每题预留分值。POST `/v1/coach-presentation/chat/completions` 绑定同一修订、期限及文本上限，禁用工具、重试、重定向和备用。普通模型接口的协议不变。按[官方价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)的高峰未缓存上限，以整窗 1,048,576 输入和额外最多 2,048 输出保守预留，每题 212 分，两次合计 424 分，低于授权的 500 分。该上限不代表实扣。价格或型号变化须停用复核。

## Agent 教练 UI v1/v2（#1082，增量实施）

提交有效旧卡片时，即使原消息已离开近期历史窗口，模型仍收到原卡完整内容、选项、辅助流程/步骤及已保存提交；窗口内原消息不重复。Agent 续答保留原工具调用/结果，关闭能力后的既有文字续答读取相同服务端公开 UI 和完整备注。内部 `coach-ui` 仅由 owner 根据已授权会话与 presentation 生成，不开放 HTTP 字段，不改变正式评分或旧题卡核对路径；原上下文不可恢复时保留已存记录并明确失败。无 Schema 迁移，回滚须保留卡片读取及有效提交兼容。

唯一机器契约为 [coach-agent-ui.ts](backend/src/learning-core/public/v1/coach-agent-ui.ts)，包含标准 JSON Schema、共享运行时 decoder 与公开类型；网络消费者和提供方直接复用，字段不在本文复制维护。v1 保持旧逐块提交；声明 v2 的客户端可接收组呈现，同一次呈现中的所有可答块一次提交、原子保存一份完整组回执，并产生一个逻辑续聊轮次。只读块不要求作答，多次呈现不隐式合并；新客户端仍可读取和提交旧v1卡片。组提交不能通过循环旧单块命令实现，完整性、幂等与原始答案上下文都覆盖全组。完整最低保证见 [Agent Spec](docs/specs/2026-10-22-ai-coach-agent.md)及[组合卡片增量](docs/specs/2026-10-28-coach-group-cards.md)。

缺省或v1客户端不能收到不认识的v2 UI/重试载荷：新组历史提供安全文字投影，保留已保存答案；旧卡仍按旧能力协商返回。请求、DTO、LearningUnit入口、两个owner、历史和SSE投影共同遵守版本协商。工具输入仍沿现有块目录，模型自主决定内容/组合，不以UI版本号重配模型或旁路网关。没有数据库迁移和旧历史回填；发布先部署兼容reader/submit，再启用v2前端，回滚先停新组生成并保留能读/提交既存v2的服务。

恢复继续保留已保存的UI版本。旧客户端恢复新版本纯UI时，在原始模型正文持久化之后生成一次安全文字投影，流式和非流式公开正文保持一致，过滤不支持的UI；不把投影回写ChatMessage正文或工具账本。

`math` 块的 `math-diagram` source 可携带箱线图五数概括，校验和输入类型由 [coach-agent-ui.ts](backend/src/learning-core/public/v1/coach-agent-ui.ts) 定义；须表示最小值和最大值。沿用 V1 消息容器，无版本协商新增；不支持该图形的旧渲染器显示既有无法绘制提示，无 Agent UI 的客户端由当前服务端投影五数文本。回退旧前端会失去箱线图显示，回退旧服务端后的新图文字投影不保证包含五数；已保存原始消息不迁移或删除。

普通 V1 教练与错题自然对话使用原发送/历史接口，增加版本协商及显式卡片提交。没有声明版本时保留旧文字路径；新客户端接受 `agent_ui` 过程事件和最终/历史安全投影，过程事件不能当作完成。UI 内容只有在原业务 owner 已持久化后发布；无正文但存在有效 UI 是合法回复。原消息、旧题卡协议、普通文字、语音、图像入口及 V2/拍题专属阶段保留。

#1181 补充：普通 V1 对话的终止原因沿用 [LearningStreamEvent](backend/src/learning-core/public/v1/learning-unit.interface.ts) 定义，由聊天 SSE 透传。已知上游超时保留原错误事件和错误码，增加可选终止原因。新旧前后端可混用，旧前端仍按通用错误显示，刷新读取服务端实际状态。没有迁移或历史回填。

前端按用户、会话、呈现与版本隔离未提交草稿；服务端从保存的卡片校验原始答案、版本及可提交状态，同一请求同载荷重放，同键异载荷拒绝。自由文字继续对话，不自动生成结构化提交。诊断/展示/模型评价不产生正式学习完成事实。

普通教练卡片提交后续答失败/停止时，安全历史投影可返回原 `agentRetry` 提交；页面“继续上次回复”复用同一请求及原消息，只更换执行 runId。已完成卡片提交同键重放读取并返回原 active answerRef，保留原评价入口，不生成新回答身份。保留已存正文、工具结果与卡片，所有迟到写入重验 runId；有后续讨论或成功回答身份时拒绝恢复。能力撤销或教学配置不再支持安全续答时保留原记录并拒绝重生成；恢复本身再次失败也保留页面已有正文/UI。该字段只供本人历史恢复，不公开私有调用凭证。错题自然对话同键恢复也复用原消息和新 runId，已保存等待卡片不再调用模型；原位续写使派生整理从零重建并撤销旧 token，保留原题与图片转写。普通页面在首次出卡后最终事务失败时，仅允许唯一的无数据库 ID assistant 通过已存在的 presentationId/version 匹配权威更新，绑定原消息 ID 并回显收据；歧义不绑定。显式 agentSubmission 的补充原文只作为卡片数据；普通和配置教学组装上下文时均跳过旧 AI_COACH_ANSWER 解析，含有效旧题引用、无效引用或损坏JSON也不能触发批改，失败恢复同样遵守。旧多选、判断、多空练习继续使用既有题卡协议及统一答案校验。

普通 Agent 的初始检索及后续搜索共用本轮唯一来源编号，完整来源身份和元数据与工具收据原子保存到私有 `agentState.sourceCitations`，初始教材上下文与范围保存在私有 `materialContext`，不增加 HTTP 字段。失败续答不先重检索，只构建原消息历史；重验原范围及当前教材权限后沿原上下文和编号恢复，不重复初始或工具搜索；同调用身份先核对指纹及收据，再决定是否执行新检索。缺失任一快照的旧过程保留内容但拒绝续跑，不能用新检索结果重绑定旧引用。无新增迁移或历史回填；回滚保留读取、有效提交和此恢复检查，不删除来源快照。普通聊天含图 Agent 请求要求图文工具证明，配置教学原有文字限定保持。

存储迁移 [20261022150000](backend/prisma/migrations/20261022150000_coach_agent_state/migration.sql) 仅新增 `chat_messages.agent_state` 和 `ai_models.agent_capability` 可空 JSONB。前者私有调用凭证由现有会话 owner 持有，只公开校验后的 UI/提交；错题复用原 JSON/CAS。后者是配置版本与网关实际路由绑定的能力证据，普通连接成功不能替代。旧数据 null 不重写。

模型管理新增 `POST /ai-models/:id/test-agent` 和 `DELETE /ai-models/:id/agent-capability`，均要求当前 `admin_super` 和 `ai_model:edit`。前者用合成文本与图片验证同一路由的流式工具往返并保存能力证据；后者只撤销证据并审计，使后续请求使用文字兼容路径，不删除卡片、提交或模型连接。已开始的请求沿用现有取消机制。模型管理通过 [ChatModelRoute](backend/src/learning-core/public/v1/chat-model-route.ts) 解析现有别名，路由配置仍由网关适配器持有。

A0 证据增量（v2，未发布）：`agentCapability.evidence` 必含独立 UUID、证据格式版本、探针/样本版本、环境、configured modelCode 与 `{source: response.model, assurance: reported-identifier-only, value}`。旧证据不猜测补齐，需重新核验；configured-gateway 只说明经过配置的网关探针，不构成真实供应商质量验收。`local-synthetic-http-only` 证据无法通过业务能力准入。配置了 fallbackModelId 时，test-agent 对两模型独立核验，原子保存并返回原 capability 及新增可空 backupCapability；主证明的 backup 引用绑定当前备用的证据身份/指纹，备用撤销、重验或配置变化后组合失效。用途 capability 纳入配置指纹，主备能力准入均限定 chat；改为 transcription 后旧证明和组合失效。没有备用时仍只核验一模型；整个核验共享 90 秒预算，不增加管理端请求超时；无 Agent 自动故障转移。

既有私有 `agentState` 追加可选 binding，保存本次主备模型 ID 和完整能力证明（只有指纹，不含 endpoint、凭据或业务原文）。普通与错题失败续答必须与当前有效组合完全匹配，包括证据身份、版本来源、路由 revision 和主备关系；缺字段或不匹配保留正文/UI/收据并拒绝续跑，成功历史重放仍可读。普通教练相同请求的消息键和学习证据两种重放均按 agentUiVersion 协商；未协商时只返回卡片的安全文字投影；提交回显与旧端投影转义 Markdown 图片起始符，原卡及原始收据保持原文，不发 agent_ui，不改变幂等身份、answerRef 或再次调用模型。公开 HTTP/UI 协议不新增字段，JSONB 无迁移/历史回填。回滚先撤销能力并停止在途执行，保留兼容读取与绑定检查，不能恢复缺少此检查的续写路径。

Gateway 的 `AI_GATEWAY_MODEL_ROUTES` direct 路由新增可选布尔 `disableThinking`；缺省或false保持原请求，true覆盖上游 `thinking` 为 `{type:"disabled"}`，非法类型启动失败，选项参与不透明路由修订指纹。此配置由网关维护者持有，不新增业务Port字段或公开密钥；撤销选项后必须重新验证能力。

部署顺序为新增列→兼容读写代码/网关→合成能力验证→按配置启用。回滚先关闭新 Agent 调用并处理在途请求，保留新 UI 的兼容读取/有效提交和新增列；不执行破坏性 down migration，不回退到泄露私有状态或不认识新 UI 的旧读取器。真实模型、浏览器、PG 与线上状态分别记入 Issue，不以协议测试代替验收。

## 拍题显式逐题记录接口（#1172，兼容增量）

新客户端创建批次时在现有 `POST /student/photo-study/batches` 请求增加可选 `incremental: true`，仅允许 collect/batch，创建 contractVersion 3；缺省不变，旧批次继续原流程。请求身份包含该标记。

`POST /student/photo-study/candidates/:id/record` 复用 `photo-agent-contract.ts` 的 `PHOTO_RECORD_COMMAND_SCHEMA` 和 `PHOTO_SAVED_RESULT_SCHEMA`。对已持久化且属于本人的整页候选，用户显式记录时保存 `PhotoSavedQuestion`，保留原图、题面与已有判断；空白作答、未完成判断、不完整题面或模型判错均不伪造错题发生，也不以完整性作记录门槛。它不改变旧 `save-to-book` 和批量错题收录语义。请求号以本人、候选、指纹保护回放，候选及批次版本、目标本归属需核对；重复请求不得创建重复记录。新记录由已有 `GET saved-questions` 读取。

`POST /student/photo-study/pages/:id/transcribe/incremental-stream` 接受 `PHOTO_INCREMENTAL_STREAM_COMMAND_SCHEMA`（兼容既有流请求并支持可选原图像素选区）；新 `delta` 的机器形状为 `PHOTO_INCREMENTAL_DELTA_SCHEMA`，默认只通知已持久化 candidateId，客户端读取本人批次取得权威数据。携带请求头 `X-Photo-First-Batch: 1` 时，首条候选通知可附带 `firstBatch`，由服务端按本人权限读取与批次查询相同的 BatchView。客户端校验批次、页面、请求、候选和版本后使用。旧服务端、首读失败或 100 毫秒内未返回时按原方式回读。后续通知合并在途读取，终态到达后停止应用进度读取。最终 `done` 仍返回 BatchView；版本 3 的 Page agent 以可选 `visibleCandidateIds` 标识当前运行已识别的候选，避免上次范围中已录入的题混入当前展示；`region` 记录当前范围。旧 `transcribe/stream` 的预览和原子行为不变。

`incremental-stream` 在带有效 `X-Photo-Trace` 的诊断请求中，另发符合 `PHOTO_TIMING_DELTA_SCHEMA` 的空正文 `delta`，仅包含白名单阶段耗时。首候选结构校验、持久化后通知与最终结果分别可观测。旧客户端可忽略空正文；关掉诊断即保持原有响应，诊断不表示候选已收录。

版本 3 的 Page agent 可选 `questionFrames` 是仅供展示的逐题定位投影，每项以 `candidateId` 关联 `regions: [{pageId, rect}]`，坐标为原图像素。仅可信关联的题生成位置；定位失败、超时或歧义可缺省。此投影不更改候选的原图范围、作答及已保存事实；仅当前运行可更新，客户端读取批次并联动题框。

本地待验增量：录入时若已有属于该题原页且坐标有效的定位框，将其快照保存在候选来源中，批次投影以可选 `displayRegions` 返回；没有快照的旧记录及录入时尚未定位的记录继续使用完整原图。此字段仅用于显示，既有原图来源和裁切供辅导的行为不变；旧客户端可忽略该可选字段，回滚后仍可读取原有来源。跨页来源不属于此增量。

`POST /student/photo-study/candidates/:id/edit-answer` 使用 `PHOTO_EDIT_ANSWER_COMMAND_SCHEMA`，仅由本人修改版本 3 的原作答；保留模型原判定，完整单/多选且作答及参考答案均合法时重算对错，其他情况如实标为待判断。更新候选和批次版本，已有学习会话受保护；新客户端负责失败回读。

桌面「识别题目」中已录入为本人收藏的整页题，即使已进入辅导，更改原作答也须同时提交 `confirmProtectedRevision: true`，否则返回 409。事务保留原作答、原图及原收藏，退役旧候选，创建同源的待核对后继并切换本批次选题引用。已有会话仅保留为历史，同事务递增会话版本以拒绝迟到写入。后继不继承原会话或完成状态。未录入的已学题与正式错题不适用此操作。后继可返回 `revisionNeedsReview: true`，须通过原 `record` 入口提交 `confirmCorrectedSource: true` 后才进入有效收藏。相同请求回放复用原业务结果，历史候选拒绝新的录入请求。此修订不增加正式错题或作答事实，不要求 schema 迁移。回退应用前保留后继数据与旧历史。

`POST /student/photo-study/pages/:id/reselect` 使用 `PHOTO_TRANSCRIBE_COMMAND_SCHEMA`。版本 3 批次须先停止目标页识别；重选后保留已录入题，停止展示旧范围内未录入候选，并递增批次版本；重复请求按本人、页面与请求身份回放。新识别以题号、题型、题干及选项完全匹配已有记录时复用，无法确认时不得猜测归属。

版本 3 的 candidate 可选 `possibleDuplicate: true` 表示同页同题号存在已录入题但不能唯一确认相同；客户端仅提示用户对照原图，不自动合并或阻止录入。缺省表示不提供提示，不代表已排除所有重复。

本增量不改变数据库 schema；新接口与旧客户端并存，先发布支持新接口的服务端再发布新客户端。回退时先停用新客户端再回退服务端，保留已保存数据；旧收藏列表对符合原候选契约的记录仍可读取。逐题实时识别持久化及在途并发另需完整方案和验证，本接口本身不构成首卡提速验收。

## 电脑版解题共用整页识别（#1172）

新电脑版解题批次以 `mode: teacher, incremental: true` 创建 V3 批次，复用现有整页增量转录及取消、重新框选命令；录入和旧批次的调用保持原语义。显示题框只用于定位，不能代替整页输入。已完整识别并仍在该页识别结果中的题，通过既有 `useRecognizedSource: true` 开启或恢复原拍题会话；解析未齐时由学习地图使用已保存题面及原图解答，不写人工核对或录入记录。真正不完整的题仍不能开始学习。无迁移，先部署后端再部署前端；回退前端后，使用旧入口的新批次仍按原路径，新增整页解题批次需兼容新版后端。

### 电脑版解题跨页材料

电脑版 V3 解题逐页使用原转录接口。确定失败或无法识别的页保留自己的状态，后续页继续处理；主动停止或结果未确认仍沿用原恢复规则。后续页的模型可以用当前批次先前页的明确题目身份提交配图、作答及其在当前原图上的 0–1000 坐标。服务端仅更新本人同批次、仍可见、未学习、归属明确的原题；必要材料齐全才解除相应缺项，已有作答、已建会话及其他题目保持原样。原题继续以首个题干页为主；相关页通过既有 `regions` 的 `material` / `answer` 用途返回，原题图片接口合成这些区域供同题教练使用。没有新的 HTTP 路由或数据库迁移；旧客户端可忽略材料展示，录入与手机版仍使用原识别规则。

## 电脑版拍题解题直接学习（#1172）

现有 `POST /student/photo-study/candidates/:id/teacher` 增加可选 `useRecognizedSource: true`。电脑版解题以该字段请求从已识别的题面创建会话：旧题框入口仅允许本人 V2 及以上 teacher 批次的非整页候选，服务端必须确认识别证据完整、题卡合法；仍校验候选和批次版本、采集状态及参考答案和解析。请求不调用核对接口、不写人工核对记录；该字段参与幂等指纹，缺省时保留旧请求形状与新建会话的核对规则。已有此类会话可在其他端继续。无数据库迁移；先发布兼容后端，再启用新版前端；已建会话保留。

## 拍题文字坐标接口（#1066，兼容增量）

拍题单题卡继续使用既有 `title`、`type`、`options`、`userAnswer` 字段及独立 candidate 身份，不增加子题或 HTTP 字段。每张题卡的选项标签按去除首尾空白及大小写归一后必须唯一，最多八项，每项正文须为非空字符串；源响应在旧通用解析截断/过滤前检查，缺失正文保留不完整状态及知识标签。识别、参考及收录新动作同样核对，拒绝混题或缺损选项，不能静默删项或将原作答作为参考答案。合法非选择题仍允许空选项。存量已完成学习/收录事实不回写；坏草稿沿已有编辑/结构修订后重新核对。无 Schema 迁移，回滚应用即可撤回这一限制；实际原图自动分题质量仍须独立验收。

机器契约：[photo-layout.schema.json](ocr-service/photo-layout.schema.json)，版本 1；提供者为既有 OCR 服务，消费者为 OcrService 与拍题定位服务。请求为既有 POST OCR 端点的 multipart 图片，并带 `x-xiangyang-photo-layout: 1`。布局只接受单张 PNG/JPEG/WebP，沿用 10MiB 上传硬上限；成功响应含 `success=true`、`pages=1` 及符合 Schema 的 `layout`。无此请求头的文本/PDF调用保持原协议。服务端与消费者都拒绝非法坐标，模型只选已有行 ID；完整字段与约束不在本文复制。

桌面整页解题的角度选项核对在同一端点用 `x-xiangyang-photo-layout: angle_choices` 请求单张图片。成功响应以最多三个独立的版本 1 布局 `layouts` 代替 `layout`，坐标分别相对于该方向的识别图，仅供当前候选的选项归属核对。同页最多一次请求，共用页面时限且最多 20 秒。已识别选项只匹配到上题选项行且本题待核时，沿用既有题面不完整状态提示重新框选。旧 OCR 未返回 `layouts` 或归属无法验证时保留兼容识别流程。已有布局模式、无此请求头的文本调用、客户端接口及数据库均保持兼容。

独立 `PHOTO_LAYOUT_SERVICE_URL` 只影响拍题坐标，缺省复用 `OCR_SERVICE_URL`。拍题调用拒绝重定向、有 20 秒预算，非成功/非法响应返回不可用，调用方显式取消继续抛取消。OCR 不可用仍可使用现有无坐标定位，不能据此声称已受 OCR 约束。布局服务不写业务数据；手动修正、最终收录及原权限协议不变。

跨题锚点保护覆盖最终像素题框及实际参与拼图的材料框，不只检查补白前的 OCR 包围框。若新增留白包含其他题锚点，则退回完整观测文字边界；若像素换算后的原边界或材料框仍冲突则拒绝该分题结果，保留手动框选，不裁掉已观测字形强行分开。未包含其他独立题锚点的合法共享图表继续保留并拼入各题。

密集范围的局部复核沿用相同机器契约与定位校验，最多两处；裁图坐标映射回原页后才创建 candidate，没有新增 HTTP 字段或持久状态。共享材料范围与局部仍为单题的原范围保持；无效局部分组不直接入库，保留初始候选继续核对，显式取消不吞掉。独立参考允许使用语言规则和日常常识，但缺必要图文、条件不足或答案无法区分仍不准收录；原作答不进入参考输入。

无数据库迁移。发布顺序是候选 OCR 构建及双协议探测 → 切换拍题地址 → 后端启动；构建/启动/探测失败不切换，后续失败按回执还原地址和候选槽位。旧文本 OCR、试卷评测地址和原进程不变。回滚应用可忽略新增变量，回滚部署须使用已有国内入口的补偿路径；不手工执行带真实配置的脚本。验证入口见 TEST-PHOTO-OCR-RELEASE-001。

## 私有错题本接入（2026-09-26，本地，未发布）

- `GET /student/wrong-question-notebooks` 返回本人 `{id,name,count}[]`，首次幂等初始化数学/语文/英语；全部和未分类是视图，不是实体本。
- `POST /student/wrong-question-notebooks {name}` 创建本人本；trim 后 1–24 字符，同用户唯一，系统视图名称保留。重名 409，输入错误 400。
- `PATCH /student/wrong-question-notebooks/:id/questions {wrongQuestionIds}` 通过 correction owner 原子移本，只改分类，不改原题、原图或教学记录；混入他人题/本时拒绝且不部分写入。
- 旧 `GET /student/wrong-questions` 增加 `notebookId:number|null`；旧题未归本为 null，不按前端学科猜测关联。
- #492 本人列表兼容增量见 [私有错题列表类型](backend/src/learning-core/correction/implementation/wrong-question-book-legacy.ts) 和 [HTTP 投影](backend/src/student/student-wrong-question-book.controller.ts)。历史累计采用已知生命周期计数，未迁移旧题返回 null，待订正次数沿用原口径。部署可独立回滚，旧服务缺失该字段时保持可读。
- #492 电脑版可按本人列表中的可选 `catalogKnowledgePoints` 筛选。每项包含正式目录 `ref:knowledge-point:<id>` 与名称，所属章节标题仅在正式绑定指向该题既有章节时提供。私有标签和未核准的识别名称不生成目录引用。按知识点统计待订正题数与累计错误至少两次的题数，缺失累计不用于推断复错。旧列表缺字段时保持普通显示，无数据库迁移或历史回填。
- 新建/移动以服务端确认展示成功；错误保留输入。手机点题先详情，学习显式启动，返回地址仅允许本站 `URL /student/wrong-book` 路径及查询参数。完整多页收录尚未集成，不作已验收承诺。

## 拍题错题练习评估投影（#1055，兼容增量）

拍题填空变式作答（#1471）在本人的学习快照和历史中，为 `dialoguePractice.rounds[].responses[]` 与能唯一绑定该作答的学生消息返回可选字段 `acceptedAt`（UTC ISO 8601）。它记录服务端首次校验并保存该次 `dialogue_answer` 的时间。同请求继续处理或重放沿用原时间，学生主动另交一份答案使用新请求和新时间。仅保存作答尚未判分时，时间不代表已评分或可以完成。客户端传入的时间无效，旧记录缺时间或无法确认归属时省略该字段，不回填。

原 coaching 快照的 `dialoguePractice.rounds[].responses[]` 在 `{answer,verdict,feedback}` 上追加可选 `requestId`，来自该次已保存评估，不暴露题目参考答案、rubric 或内部收据。既有所有权、版本与暂停协议不变。暂停可以消费未评估请求并保存用户消息，但没有对应 response，因此消息或 pending 消失不构成评估完成证据。

拍题辅导出题和换题（#1543）在联网或刷新后回读同一会话。出题请求号与已保存的题卡编号匹配时恢复该题，仍在处理时有限回读，不自动补发。已保存同请求的讨论消息但没有新卡时保留服务端说明和原有题卡。未送达时由学生明确重试原请求。暂停出题不把换题指令当成原题作答草稿，不影响真实作答的暂停恢复。换题与难度快捷操作保留未发送的追问和附件。

电脑端整页解题的普通文字追问通过 `coaching/action/stream` 发送。仅在非练习阶段、正文尚未发出且生成明确失败、未开始保存时，`error` 帧在 `status=503` 和原 `message` 外附 `code=photo_reply_rejected`。电脑端只解除对应 `chat` 的待确认状态，保留草稿和已保存的进度，允许重发、改问或进入练习。连接中断、缺少标记、写入及回读失败仍按原请求号确认。判分、暂停和完成沿用原回执。旧客户端忽略可选字段，旧服务端不返回标记时保留原防重行为。无需迁移，前后端可独立回退。

桌面拍题会话首次恢复到变式练习时显示当前题或最近判分，普通回读不改变阅读位置。同一浏览器、同一学生登录期间可在新标签页恢复未发送追问与未提交答案。追问按阶段保存，答案按题卡保存，旧提交回执只清理对应编辑。关闭的题卡以服务端作答为准。退出或切换身份清理草稿，共享存储不可用时保留本页恢复能力。该副本不含附件或可重放的请求，不上传未发送文字。继续处理其他页面的作答时，本页待处理记录可用 `preserveAnswer: true` 保护独立编辑，刷新和暂停后仍保留该标记，不进入请求正文。缺少该标记的旧记录沿用原回执清理规则。服务端确认本次辅导完成后，桌面不再展示练习快捷操作，保留回看、追问和返回。

拍题会话 `dialogue_pause` 通过可选的 `expectedPendingRequestId` 指明本次观察到的请求。字符串表示该请求，显式 `null` 表示没有待处理请求。请求号或学习版本变化时返回 409，原请求及其回执保持不变。新客户端暂停的 `message` 为空，未发送的追问留在本地，服务端从待处理的真实作答恢复答案，`dialogue_chat` 和旧版 `chat` 的讨论、提示不能覆盖答案。预读发现其他页面已换题时只同步进度，只有当前题刚完成本次作答且有精确回执时可继续暂停。缺字段的旧请求保留原五项指纹和原暂停草稿协议。新字段一并参与并发去重和重放校验。无需迁移，前后端同批发布，分步回退时先回退前端。

题卡恢复在接受快照后按当前待确认 `dialogue_answer` 的题号和字符串 requestId 匹配真实评估：开放题仅清除已评估的本次草稿；关闭题显示权威最后一次答案。暂停 intent 在本地保留被替换作答的最小题号/requestId，另以可选 `fromComposer:true` 标记明确公共输入来源；同一请求已评估时清空已提交公共文字并显式持久化空草稿，独立聊天及来源未知的旧作答/暂停记录保守保留。作答 intent 的本地 `preserveComposer` 使用三态：true 为卡内，false 为明确公共框，缺字段为旧版未知；持久化/恢复保留显式布尔值，不能将缺字段推断成公共框。未知来源重试结构化题的安全讨论快照只恢复题卡，不将旧答灌入公共框。上述本地元数据不进入 HTTP body，刷新后仍能核对暂停预读与提交之间完成的评估。同文不同请求与缺少旧字段均不据此清除。旧客户端忽略增量字段，新客户端对缺字段保守保留，无数据库迁移或历史回填；先更新后端或同步更新，回滚先前端后后端。

默认 start_practice / replace_without_assessment 都要求 ask、完整新题和 assessment=null；合法JSON但缺少新题同样进入既有一次协议修复，固定原因码 replace_without_assessment.question_required，耗尽后沿拍题owner安全讨论；owner最终保存前的兜底仍保留。随机单选/填空要求在既有模型协议内校验；显式题型、证明/解释及一次独立正确后的非选择检验继续优先。 电脑版拍题的首次默认变式若源题明确用三个不同字母表示百位、十位和个位，且是无选项的三位数填空，则要求一道条件完整的同类单空题。服务端在保存前复用数位判分规则核对题面和参考式，偏离时沿用现有修复预算。校验标准化 questionType 与 responseMode，不把旧无类型 open 当作默认填空。不匹配只使用既有一次修复，分析服务仍返回原 503 / wrong_question_ai_unavailable / dialogue_invalid_payload 形状；拍题 owner 按 #1066 将耗尽协议修复转为成功的安全讨论快照，保留未评估 draftAnswer，不伪造 response。网络/权限/判分不可用仍保留待确认请求；固定诊断原因码新增 `question.responseMode.selected_required`，不携带模型正文或学生数据。无 HTTP 字段、Schema 或迁移变化；旧客户端继续按原错误消息恢复，回滚后端即可撤回此校验。

开始练习和换题的 Provider 请求将完整、有序的历史 `{role,content}` 放在 `reference.history` 中作为不可信学习数据，不再作为原生 assistant 输出示例；最后一条 user 数据绑定本次 `intent` / `message`、默认选定的 `requiredQuestionFormat`（显式题型或独立检验优先时省略）和全部 `previousQuestions`（各含 prompt/options）。原 `practice` / `progress` 与历史题干不删减，修复沿用相同请求和题型。仅调整内部模型请求封装，不修改持久化消息或公开快照；普通 conversation、自由/流式讨论及 submit_answer 的原生角色顺序和当前题作答绑定不变。回滚该请求封装即可撤回，无数据恢复或迁移。

分析层校验与owner保存前防线共用 `isRepeatedDialogueQuestion`，完整题目去重沿用 `question.prompt.duplicate` 固定原因码：新旧均为 choice，且旧选项至少两项、每项内容为非空字符串时，规范化题干相同且选项 content 多重集合相同才判重复；内容比较忽略空白、大小写、label 和顺序，复制后排序，不改历史数组。相同通用引导句、不同实际选项允许新题；只换标签/顺序、答案或rubric不算新题。其他题型、跨题型及不完整旧选项仍按题干相同保守拒绝。修复指令与末条完整历史题面保持此规则；耗尽后仍由owner安全回退，未评估旧题与草稿不变。无端点、Schema、迁移或回填，回滚后端即可撤回。

## 学生私人学习项目（2026-09-10）

- `GET /student/learning-projects`：当前学生的 `{id,name,kbIds,requirements,version}[]`；private/no-store。
- `POST /student/learning-projects`：`{name}` 与 `idempotency-key`，按学生隔离重放。
- `PATCH /student/learning-projects/:id`：`{name,kbIds,requirements,version}`；所有权与教材授权复核、乐观锁冲突拒绝。项目名最长 80 字、教材最多 20 项、要求最长 2000 字。
- V1 创建对话追加可选 `learningProjectId`、`learningProjectVersion`，服务端保存项目教材/学习要求快照；显式 `kbIds:[]` 表示不引用教材。创建请求支持同键重放，内容变更需新键。
- 历史隔离教材不可用时，项目列表与新建项目对话按隔离回执解析同版正式教材。来源、书名、年级、学科、教材及版本须一致，正式条目须已发布且对当前学生可用。读取和创建会话不会改写项目绑定。主动保存项目设置以当前界面选择为准，显式取消选书和历史会话快照保持原语义。
- V1 会话投影追加 `learningProjectId`、`learningRequirements`；原教师 `projectId` 不变。省略 subject 读取所有学科会话；旧会话维持原范围，不自动归入项目。

仅应用到本地实现；上线须先应用追加 migration，回退应用时保留新增数据，具体见学习项目验收文档。

> 本文档记录从当前代码反推并验证的对外基线。LearningUnit、LearningEvidence、ContentSupply、LearningAccess、LearningProjection 与内部 LearnerInsight 已激活；学生、家长与教师端已开放授权画像读取 Adapter，对外 HTTP 路由、字段和 V1/V2 存储语义仍以本文兼容线为准。

## 学生 AI 教练提示词入口

- AI 教练页点选教材时，新会话直接绑定整本教材。外部知识点入口优先以 `contentRef + knowledgePointRef + subject` 调用同一页面；既有课程入口的 `lessonRef + subject` 由客户端经 `GET /student/knowledge-bases/:id/learning-scope` 解析为已授权教材与正式知识点，再以知识点命名会话并自动发起学习，不信任路由传入名称。
- AI 可在助手消息中输出单个 `[AI_COACH_QUESTION]` JSON 标记，类型仅为恰好 A—D 四选项的 `single_choice` 或 `fill_blank`；客户端作答以可见文字和 `[AI_COACH_ANSWER]` JSON 一起进入既有聊天记录。
- 教材与知识点入口共用 `ai_learning_coach` 系统提示词；AI 教练页不展示旧 LearningRound、测试中心或订正练习界面。

## CollaborationReminder（#12，后端）

根 `backend/src/learning-core/public/v1` 的 `COLLABORATION_REMINDER` 是三端 HTTP Adapter 唯一依赖。`send` / `listInbox` / `reply` / `listOwnOutbox` / `listTimeline` / `listParentNotificationSafe` 均只接受稳定 ref 与服务端 actor；发送者正文只返回学生和同角色 senderKind 的 own-outbox。timeline 是严格白名单 `{senderKind,sentAt,reminderType,task:{title,destination},receiptStatus,receipt?,repliedAt?}`，不含 reminder/learner/task/sender ID 或正文。cursor 是受密钥配置的 opaque token，跨 actor/role/learner/view 复用或篡改均为 `invalid_command`。

## 全局 HTTP 契约

### 学生 AI 教练

- `GET /api/student/knowledge-bases/:id/learning-scope` 只通过 `ContentCatalog` 返回已授权教材的 `courseRef` / `courseTitle` / `lessonRef` / `lessonTitle` / `knowledgePointRef` / `displayName`。
- AI 教练页点选教材时，新会话直接绑定整本教材。外部知识点入口以 `contentRef + knowledgePointRef` 调用同一页面；客户端必须经授权 scope 重新解析展示名，然后用 `displayName` 作为会话标题并保留所属 `subject`，不信任路由传入的名称。两种入口共用同一 AI 教练提示词。
- AI 可在助手消息中输出单个 `[AI_COACH_QUESTION]` JSON 标记，类型仅为恰好 A–D 四选项的 `single_choice` 或 `fill_blank`；客户端作答以可见文字和 `[AI_COACH_ANSWER]` JSON 一起进入既有聊天记录。

- 业务 API 前缀为 `/api`，默认使用 Bearer Token 认证。
- 请求和响应字段使用 `camelCase`；整数 ID 保持 number；时间序列化为 ISO 8601 字符串。
- 除手动写入的 SSE/文件响应外，成功 JSON 响应由全局 interceptor 统一包装：

```ts
{
  code: number
  message: '操作成功'
  data: unknown
  timestamp: string
}
```

- `frontend/src/api/request.ts` 的 Axios interceptor 只剥掉 Axios 自身的 `response`，因此页面仍通过 `res.data` 取业务 payload；V2 页面的 `authFetch` 也显式返回 `json.data`。
- 非 SSE 失败响应形状为：

```ts
{
  code: number
  errorCode?: string
  message: string
  data: null
  errors?: unknown
  timestamp: string
  path: string
}
```

- DTO 校验使用 whitelist + forbid unknown fields + transform；不能靠忽略未声明字段维持兼容。
- `feature_disabled` 是稳定 HTTP 404（与资源不存在共用状态码但 code 不同）；#70 的轮次开关关闭时必须在任何来源 owner 或数据库调用前返回它。

## 当前认证与角色会话契约：`URL /api/auth`

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| POST | `/register` | 学生 `{ username, password, name, phone, role: 'student', gradeId? }`；教师保持既有审核入口 | 学生原子创建一个用户、学生档案和 `student + parent` 两条角色，不创建亲子关系；返回绑定 `student` 的双 Token、`activeRole`、`availableRoles`。公开 `parent` 注册拒绝，既有家长账号可登录 |
| POST | `/login` | `{ username, password, role?, rememberMe? }` | `role` 只是请求，服务端按数据库角色确认；多角色账号缺少角色或请求未拥有角色时拒绝。返回 `type=access` 的 access Token、`type=refresh` 的 refresh Token、单一 `activeRole`、全部 `availableRoles`、仅当前角色的 `roles` 与 `permissions` |
| POST | `/refresh` | `{ refreshToken }` | refresh Token 必须为 `type=refresh` 且绑定仍有效的 `activeRole` / `tokenVersion`；重新签发双 Token并返回同一角色会话，角色已撤销时拒绝 |
| GET | `/me` | Bearer Token | 每请求复核账号、`tokenVersion` 和 `activeRole` 后返回当前用户、`activeRole`、`availableRoles` 与当前角色权限 |
| POST | `/active-role` | Bearer Token + `{ role }` | 切换期间前端在 Axios 本地拒绝任何普通资源 HTTP 请求，旧 Token 只随本请求发送；服务端重新校验目标数据库角色，成功时原子替换 access/refresh Token 并释放新会话；失败、401 或登出清空会话 |

- access/refresh Token 都绑定一个实际 `activeRole`，且类型严格分离：Bearer/JwtStrategy 只接受 `type=access`，`/refresh` 只接受 `type=refresh`。旧 Token、缺失类型或角色、角色已撤销或角色端不匹配均失败关闭；`/student*` 只接受 `activeRole=student`，`/parent*` 只接受 `activeRole=parent`。
- `availableRoles` 是可发起切换的集合，不是当前权限；兼容字段 `roles` 只含 `activeRole`。前端 `xy-role` 只是显示镜像，启动必须先用 `URL /auth/me` 恢复；切换开始进入 session transition，Axios 在本地拒绝所有普通资源 HTTP 请求，旧 Token 只在该原子切换完成前随 `URL /auth/active-role` 请求发送；成功时仅对应响应原子替换双 Token、解除 transition 并创建新 epoch，失败、401 或登出才清除 access/refresh Token、角色镜像和 Pinia 会话。任何旧异步响应不得回填。

## 当前 V1 契约：`URL /api/student`

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `/available-ai-models` | — | 当前学生可用模型列表 |
| GET | `URL /chat-sessions?subject=` | 可选学科 | 未删除会话，按 `updatedAt` 降序 |
| POST | `/chat-sessions` | `{ subject, grade, title?, kbIds?, modelId? }` | 创建 V1 会话；多知识库；会话级模型 |
| PATCH | `URL /chat-sessions/:id` | `{ title?, kbIds? }` | 更名或在首条消息前更改知识库 |
| DELETE | `URL /chat-sessions/:id` | — | 单会话软删除；同一 transaction 使关联 round stream receipt 失效，返回 `{ message }` |
| DELETE | `/chat-sessions` | — | 硬删当前用户全部 V1 会话及消息，返回 `{ message, deletedCount }`；在 stream participant 的物理清理接入前，存在已绑定 round stream 时稳定返回 409 `ROUND_STREAM_HARD_DELETE_NOT_AVAILABLE`，事务不删除消息或会话 |
| PUT | `URL /chat-sessions/:id/model` | `{ modelId }` | 保存会话级模型，返回 `{ id, selectedModelId }` |
| GET | `URL /chat-sessions/:id/messages` | — | 按 `sequence` 升序的 V1 消息 |
| POST | `URL /chat-sessions/:id/messages` | `{ content, attachments?, kbIds?, roundId?, expectedRoundVersion?, coachIntent? }`；三个 round 字段要么全有要么全无 | 仅认证学生本人。round-aware 非流 Ask 先由服务端 `coach-action.v1` policy 校验；普通讲解/提示/再教才返回 V1 助手消息并附 action，其余只返回 action，不写消息或推进 round。普通 V1 学习意图命中且服务端有授权候选时，只在既有 legacy JSON 原子追加可选 `goalSuggestion`；无候选时 JSON 完全不变 |
| POST | `URL /chat-sessions/:id/messages/stream` | 普通流保持兼容；round coaching 严格接受 `roundId` / `expectedRoundVersion` / `coachIntent` 并要求 `Idempotency-Key` | 普通流为旧 start/text/done/error，terminal `done` 仅可选追加同一 server-derived `goalSuggestion`；round 流为带持久 event id 的 text/done/error，可用 `Last-Event-ID` 续播，且不追加该字段 |
| GET | `/learning-entry` | 严格无 query/body | 仅 `activeRole=student`；经 `LearnerCourseJourney.read({ view: 'courses' })` 返回安全入口 `{ schemaVersion: 1, courseBrowser, destination }`，不含课程事实 |
| GET | `URL /learning-courses?limit=&cursor=&status=&subjectRef=&keyword=` | query 仅可选 `limit`（1–50，默认 20）、不透明 `cursor`、`not_started \| in_progress \| completed`、规范 `subject:<id>` 和 trim 后 1–50 字符的 `keyword`；无 body | 仅 `activeRole=student`；经同一 `LearnerCourseJourney.read({ view: 'courses' })` 返回 `{ schemaVersion, asOf, browseVersion, items, nextCursor }`。items 只含稳定课程/学科/年级/下一课时引用、进度与安全展示名，不暴露 `projectRef` 或数字主键；cursor 绑定学生和标准化筛选，篡改为 400 `learning_course_cursor_invalid`，授权、目录或进度变化为 409 `learning_course_cursor_stale` |
| GET | `URL /learning-courses/:courseRef` | 规范 `course:<id>`；严格无 query/body | 仅 `activeRole=student`；经 `LearnerCourseJourney.read({ view: 'course' })` 返回稳定引用课程目录；缺失与越权统一不暴露存在性 |
| GET | `URL /learning-lessons/:lessonRef` | 规范 `lesson:<id>`；严格无 query/body | 仅 `activeRole=student`；经 `LearnerCourseJourney.read({ view: 'lesson' })` 返回课时、进度、导航，以及完成命令所需的 `lessonSourceVersion`/`progressVersion` 安全投影 |
| POST | `URL /learning-lessons/:lessonRef/complete` | 严格 `{ schemaVersion: 1, expectedLessonSourceVersion, expectedProgressVersion }`，两版本均为 64 位小写 hex；必须传 `Idempotency-Key` | 仅 `activeRole=student`；服务端按课时 owner 时长 policy 完成。来源或进度版本冲突为 409；首次完成唯一，同键重放与已完成快照稳定；不接受客户端课程、项目或时长，也不暴露证据引用 |
| GET | `/courses` | 无 body | 仅认证学生本人；经 `LearnerCourseJourney.read({ view: 'courses' })` 返回旧课程列表 JSON |
| GET | `URL /courses/:id` | 正整数课程 ID | 经 `LearnerCourseJourney.read({ view: 'course' })` 返回旧课程/章节 JSON；缺失与越权统一不暴露存在性 |
| GET | `URL /lessons/:id` | 正整数课时 ID | 经 `LearnerCourseJourney.read({ view: 'lesson' })` 返回旧课时、进度和前后导航 JSON |
| GET | `URL /learning-lessons/:lessonRef/learning-round-preview?knowledgePointRef?` | canonical `lesson:<正整数>`、可选 canonical `knowledge-point:<正整数>`；无未知 query/body；可传 `X-Request-Id`、`X-Correlation-Id` | canonical Journey→Round handoff；仅 `activeRole=student` 本人；`Cache-Control: private, no-store`；原样把 stable refs 交给 `LearningUnit.read({ view: 'learning_round_preview' })`，返回服务端权威 `target`、`goalVersion`、候选正式知识点及 `start_learning` action；零写入，不创建聊天/证据/任务 |
| GET | `URL /learning-tasks/:taskRef/learning-round-preview` | canonical `daily-task:<正整数>`；无 query/body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=student` 本人；HTTP 只交付 stable task ref。LearningUnit 重新授权并只接受当前 pending 的 `teacher_assignment`（恰好一个正式目标）或窗口内 `spaced_retest`（既有因果链），再解析 canonical lesson/knowledge point 和 opaque sourceVersion 并合入 goalVersion；未知、失权、已完成/取消、非正式目标、未到期或过期均失败关闭。preview 零写入。 |
| GET | `URL /learning-tasks/:taskRef/learning-round` | canonical `daily-task:<正整数>`，无 query/body | 仅认证学生本人，`Cache-Control: private, no-store`。返回 `{ view: 'learning_round', round }`，只回读该教师知识点任务的已完成轮次并复核原回执。无本人已完成轮次时 `round:null`，前端随后使用原预览入口。回执或授权校验失败返回既有业务错误。 |
| GET | `URL /learning-wrong-questions/:wrongQuestionRef/learning-round-preview?knowledgePointRef?` | canonical `wrong-question:<正整数>`、可选 canonical `knowledge-point:<正整数>`；无未知 query/body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=student` 本人；LearningUnit 从 WrongQuestionBook 重新授权、读取 current lifecycle/source fence 和正式课时/KP。pending 且无正式知识点时返回仅含 `correction` 的订正目标；resolved 且无知识点只返回 `invalid_state` + `return_to_wrong_book`。多知识点未明确选择失败关闭；preview 零写入，不返回答案或 grader 数据。 |
| GET | `URL /lessons/:lessonId/learning-round-preview?knowledgePointId?` | 正整数课时/可选正式知识点；可传 `X-Request-Id`、`X-Correlation-Id` | 旧数字兼容 Adapter；与 canonical preview 委托同一 `LearningUnit.read`，仅转换边界输入 |
| GET | `URL /learning-lessons/:lessonRef/learning-round` | canonical `lesson:<正整数>`；无 query/body；可传 `X-Request-Id`、`X-Correlation-Id` | canonical lesson-scoped current read；仅 `activeRole=student` 本人；`Cache-Control: private, no-store`；经 `LearningUnit.read({ view:'learning_round', lessonRef })` 重新校验匹配轮次的授权、教材和目标版本。当前 active 不属于该课时或不存在时都返回 `{ view:'learning_round', round:null }`，不泄露另一课时目标 |
| GET | `URL /learning-rounds/current` | 可传 `X-Request-Id`、`X-Correlation-Id`（边界生成 canonical 追踪上下文） | 仅认证学生本人；`Cache-Control: private, no-store`；返回 `{ view:'learning_round', round }`，无 active 为 `round:null`；`correction` phase 仅额外返回当前固化题面的 `{ ordinal,type,stem,options }`，不返回 question/wrong-question ref 或正确答案。每次读取都复核来源和目标版本：课时来源缺失为 `not_found`，撤权为通用 `forbidden`，教材/目录/知识点或目标版本变更为 `invalid_state`；课时来源 recovery 仅为 `return_to_lesson`，错题来源 recovery 仅为 `return_to_wrong_book`。 |
| GET | `URL /learning-rounds/:roundId` | 正整数轮次 ID；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人；`Cache-Control: private, no-store`；不存在或非本人统一 `not_found`；读取按持久 source 复核：课时来源缺失、撤权、内容或目标变更按既有 `not_found` / `forbidden` / `invalid_state` 失败并只带 `return_to_lesson`；错题 lifecycle/source fence 的缺失或变更失败关闭并只带 `return_to_wrong_book`，不泄露 owner 细节。 |
| POST | `URL /learning-lessons/:lessonRef/learning-round` | canonical `lesson:<正整数>`；`{ knowledgePointRef?, expectedGoalVersion, confirmSwitch?: { confirmed:true, activeRoundRef, expectedRoundVersion } }`；body 严格 DTO whitelist，必须传非空 `Idempotency-Key` | canonical Journey→Round handoff；仅 `activeRole=student` 本人；`Cache-Control: private, no-store`；stable refs 原样委托同一 `start_learning_round` 写者。一个学生最多一个 active；若需切换，先返回 `{ view:'learning_round_switch_confirmation', activeRound, action:{ code:'confirm_switch', activeRoundRef, expectedRoundVersion } }`，客户端必须原样回传当前 action；陈旧确认不会暂停更新后的 active。成功才返回服务端权威 `roundRef` / `roundVersion` / `target` / `phase` / `action` |
| POST | `URL /learning-tasks/:taskRef/learning-round` | canonical `daily-task:<正整数>`；严格 `{ expectedGoalVersion, confirmSwitch? }`，不接受 lesson/knowledge-point/subtype/policy/cycle；必须传非空 `Idempotency-Key` | 当前只接受到期 `spaced_retest` 任务：每次由 Intervention 内部 capability 在副作用前重新解析同一 task source，并比较含 opaque sourceVersion 的 goalVersion；task-bound round 持久 taskRef/sourceRevision，复测另持久 cycle 与 owner effect receipt。它复用原 cycle 固定三题，经既有 SpacedRetest/Intervention 写链完成任务，并在绑定和后续每一步重验 cycle/schedule/effect/correlation 因果及当前 content/catalog goalVersion。`teacher_assignment` 在学生确认或学习闭环 proof owner 落地前稳定返回 `invalid_state`，不从教师目标推断完成。 |
| POST | `URL /learning-wrong-questions/:wrongQuestionRef/learning-round` | canonical `wrong-question:<正整数>`；严格 `{ knowledgePointRef?, expectedGoalVersion, confirmSwitch? }`；必须传非空 `Idempotency-Key` | 仅 `activeRole=student` 本人；Round 持久 wrongQuestionRef/source fence。pending 无正式知识点只创建订正专用 round，不创建微测；pending 有知识点从既有订正→变式→新三题微测开始。resolved 有知识点每次显式启动都创建新 round，并由 Content owner 固定全新三题；resolved 无知识点失败为 `invalid_state` + `return_to_wrong_book`，零 round/receipt/Evidence 写入。每个阶段只接受同一订正 effect 的预期 source fence 变化；错题 lifecycle、Evidence 和 Insight 仍由既有 owner 写入。 |
| GET | `URL /learning-answer-workspaces/spaced-retest/:roundRef` | canonical `learning-round:<正整数>`；无 query/body | 仅认证学生本人；`Cache-Control: private, no-store`；只接受由到期 spaced-retest task 创建、仍 active 的同一 round。返回固定三题的安全工作台投影及 `submit_spaced_retest` action，不返回 task/cycle/source、题目 ID、正确答案或解析。 |
| POST | `URL /learning-answer-workspaces/spaced-retest/:roundRef` | canonical `learning-round:<正整数>`；严格 `{ expectedRoundVersion, answers }`，answers 只含 ordinal 与 opaque option/blank refs；必须传非空 `Idempotency-Key` | 仅认证学生本人；`Cache-Control: private, no-store`。Adapter 只提交同一 round 的版本和 opaque 答案给 LearningRound；其已验证的 spaced-retest source 才在内部恢复既有 `submit_spaced_retest`，不接受 task/lesson/cycle/source identity。 |
| POST | `/learning-rounds` | `{ lessonId, knowledgePointId?, expectedGoalVersion, confirmSwitch?: { confirmed:true, activeRoundId, expectedRoundVersion } }`；body 严格 DTO whitelist，必须传非空 `Idempotency-Key` | 旧数字兼容 Adapter；与 canonical start 委托同一 `start_learning_round` 写者 |
| PATCH | `URL /learning-rounds/:roundId/pause` | `{ expectedRoundVersion }`；body 严格 DTO whitelist，必须传非空 `Idempotency-Key` | 仅暂停本人当前 active 轮次；版本陈旧、状态不匹配或来源变更失败关闭，成功返回新版本；receipt replay 同样先复核绑定，不能绕过撤权或失效 |
| PATCH | `URL /learning-rounds/:roundId/resume` | `{ expectedRoundVersion, confirmSwitch?: { confirmed:true, activeRoundId, expectedRoundVersion } }`；body 严格 DTO whitelist，必须传非空 `Idempotency-Key` | 仅恢复本人 paused 轮次；若已有另一 active，先返回同一 `confirm_switch` 契约，确认时在 learner lock 内比对 active ref/version 后才暂停；同键同输入重放原公开结果，同键异输入冲突，且 replay 仍先复核持久化绑定 |
| POST | `URL /learning-rounds/:roundId/micro-assessment` | `{ expectedRoundVersion, selectionRef, answers:[string,string,string] }`；严格 DTO，必须传非空 `Idempotency-Key` | 仅认证学生本人；`Cache-Control: private, no-store`。round 在事务内先 claim 同一 immutable 三题 snapshot，才由内部恢复普通微测命令；客户端不得传题目、课时、教材或知识点引用。同键重放返回既有微测结果，异输入或其他 key 在 pending 时失败关闭。 |
| POST | `URL /learning-rounds/:roundId/correction` | `{ expectedRoundVersion, answer, durationSeconds? }`；严格 DTO，必须传非空 `Idempotency-Key` | 仅认证学生本人；`Cache-Control: private, no-store`。round 从本轮 immutable 错题绑定恢复既有订正命令；客户端不提交错题/题目/教材/知识点身份。 |
| POST | `URL /learning-rounds/:roundId/variant-practice` | `{ expectedRoundVersion, answer }`；严格 DTO，必须传非空 `Idempotency-Key` | 仅认证学生本人；`Cache-Control: private, no-store`。round 从订正后固定的变式快照恢复既有变式命令；客户端不提交题目或错题身份。变式通过后 Content owner 排除旧题固定新三题并返回 `micro_assessment`。 |
| POST | `URL /learning-rounds/:roundId/teachback` | `{ expectedRoundVersion, explanation }`；严格 DTO，必须传非空 `Idempotency-Key` | 仅认证学生本人；`Cache-Control: private, no-store`。round 在事务内先 claim，才从同一 immutable snapshot 和已记录 3/3 微测恢复既有阐述命令；客户端不得传 assessment/content/knowledge-point/题目引用。阐述通过后 round 才 completed；同键重放返回既有结果，异输入或 pending 失败关闭。 |

### 双教练的可选情境插图

- 电脑端有绘图资格的讲解轮还需 v2、独立有效的授权、可用私有卷及相应教学和生图通道检查。默认关闭。可选 `illustrate_context` 只接受目录中的 `subject`、`style` 和可独立阅读的 `explanation`。木条可以组合定长构造，摩天轮可以组合竖直圆周运动。提示、拒图、待答及作答不开放插图。精确图或正文可独立完成。
- 一次性名单授权仅由服务端配置 `COACH_ILLUSTRATION_GRANT`。字段为一次性批次 `id`、本人白名单 `userIds`、截止时间 `expiresAt`（10 位 Unix 秒，不接受毫秒时间戳）、上限 `maxImages`（1 至 64）、`provider`、`verifiedModel` 与 `verifiedRevision`。批次限制张数，金额由授权人员按供应商价格另核。所有实例须共享支持原子创建的私有 `COACH_IMAGE_STORAGE_DIR`。已占名额在失败时不释放，不删除或复用批次作为重试手段。
- 自动插图与手动生图共用回环代理。服务端的独立核验记录 `COACH_IMAGE_VERIFIED_ROUTE` 对照既有绑定核准 `protocol`（`xiangyang-sol-image-v1`）、`origin`、`provider`、`model`、`revision`、`expiresAt`（Unix 秒）、`billing: true`、`n: 1`、`retries: 0`。记录只能由运维在确认对应服务及计费后提供，不能由前端或模型提供。传输就绪不代表上游有权生图。路由变更须先撤销记录再复核，原代理不返回实时路由版本。自动插图只向原 `POST /v1/images/generations` 传固定目录生成的 `{ prompt }`，不传学生文本、题图、身份、网址或模型自拟描述。一次只收一张 1024×1024 PNG，不重试、不切备。一批内同一学生每个教练至多发起一次，追问及并发不另扣。
- 仅已完成、无题卡的 v2 消息可选带 `agentUi.illustration` 引用。先保存主回答，再异步生成并校验 PNG。本人学生 `GET /api/student/coach-illustrations/:reference` 只读返回私有图片（200）、等待中（202）或不可用（404），不缓存。读取、刷新和失败均不能生成。缩放只影响本地显示。结束授权时撤下该批配置即可阻止新调用和后续读取，保留私有卷及已占名额。无数据库迁移，旧消息无此字段，退回旧版前先撤销插图授权。与下方学生手动生图入口分开。

**全员自动配图**沿用仅超级管理员可用的 `POST /api/student/coach-acceptance/illustration/daily`，只收 `{ enabled: boolean }`。默认关闭。开启须未配置上述名单及路由记录，原双教练已是全员模式，已验证无备用的默认 DeepSeek 教学路由并通过对话额度预检，手动生图通道和私有目录已配置。复用既有回环代理及固定说明，一次请求只收一张图片。学习教练 V1 和错题单题教练均不设个人或全站每日配图次数上限。供应商余额和计费另行核对。通道或路由变更前须关闭，复核后再开启。关闭不依赖通道可用。

学生本人 `GET /api/student/coach-acceptance/illustration/daily` 只读返回开关 `enabled`、两个入口的通道资格 `learning` 和 `wrong`。`available` 表示至少一个入口可用。GET 和 POST 保留 `perStudent` 和 `perSite` 两个字段，值由数字改为 `null`，表示不限次。每个具体问题仍在服务端核对所有权、教学阶段及模型绑定。已收录且属于本人批次、未替换、无独立拍题会话的错题仅按原有纯文字讲解条件参与。拒图或模型未选时不发送。主回答保存后按回复引用原子登记，同一回复至多发送一次，失败或结果未知不重试。跨北京时间零点仍可派发。手动生图独立，全员、名单和验收图片各自隔离。

升级先执行[增量迁移](backend/prisma/migrations/20261222153000_coach_illustration_remove_daily_caps/migration.sql)，再切换服务。保留原开关、历史记录和私有图片。新请求的 `site_slot`、`user_slot` 留空，`usage_date` 记录登记时的北京时间日期。回退前先关闭全员模式，保留迁移及数据。旧版读取请求时要求序号非空，兼容空值前保持关闭。

另有隔离的一次性验收窗口。仅在上述两个插图授权配置均不存在时，指定双角色验收人可在超级管理员身份向 `/api/student/coach-acceptance/illustration/open` 提交单字段票据。票据绑定本人和一条已收录的合成错题。服务端核实错题归属、双教练资格、无备用的 DeepSeek 路由与对话额度预检，以及手动生图传输条件。只允许本次验收人自己的学生身份在窗口内新建的普通对话、指定错题讲解中各提交一次图片请求。该例外不证明图像供应方的余额、模型或扣费次数。仅应用端限次，不开放重试。

学生本人可 `GET /api/student/coach-acceptance/illustration` 查看期限、就绪与占用状态，或 `POST /api/student/coach-acceptance/illustration/revoke` 撤回。复用验收表的独立批次，原子占用时仅保存回复引用和时间。撤回后清空引用，保留占用事实，不能续期或再次开通。最长 30 分钟且不晚于 2026-12-22 04:00 UTC。回退前撤回，过期或撤回后不再派发或读取，已发送的请求不能取消扣费。

### 学生 V1 AI 教练生图

- `GET /api/student/generated-images/availability` 返回 `{ enabled }`。`POST /api/student/chat-sessions/:id/generated-images` 接受 `{ prompt }` 和 UUID 格式的 `Idempotency-Key`，成功后返回 `{ imageId }`。已有成功请求的同键、同描述重放返回已保存图片；同键更换描述返回冲突。
- 成功时在授权会话内保存描述与图片消息。消息附件 `generated_image` 包含会话 ID、图片 ID、展示文件名、MIME 类型和字节大小。本人可从 `GET /api/student/chat-sessions/:id/generated-images/:imageId` 读取私有 PNG；已删除或无权访问的会话返回 404。
- 普通「发送」仍走已有聊天流。生图关闭后隐藏新建入口，保留存储目录和原权限时可继续读取已生成图片。

### AI 教练轮次前端 release surface

学生入口与面板默认隐藏。只有前端 **构建/启动环境**的 `VITE_AI_LEARNING_ROUND_SURFACE` 恰为字符串 `true` 才显示；缺失、`false`、大小写变体或其他值都关闭。该变量只控制可见性，不能代替后端 feature gate、学生角色校验、owner 授权或轮次状态校验；后端仍是唯一权威。

学生 AI 教练主导航的构建期 `VITE_STUDENT_AI_ENTRY_MODE` 只接受 `v1 | dual`；`v1` 只显示 `URL /student/ai-teacher`，缺失、空或其他值回退为双入口。无论构建模式，`URL /student/ai-teacher-v2` 都保留深链接兼容表面；其“进入 AI 学习教练”只导航到 V1，绝不携带 V2 session 或迁移状态。今日计划、课时、错题和普通 V1 Ask 建议传给 V1 的只可是既有 canonical source hint，实际 preview/start 每次仍由上述 HTTP 契约重新授权；该构建模式不改变 V1/V2 会话、HTTP 或持久化语义。
| POST | `/study-records` | `{ courseId, lessonId, durationMinutes }`；可传 `X-Request-Id`、`Idempotency-Key`、`X-Correlation-Id` | 经 `LearnerCourseProgress.complete` 完成本人课时；返回旧 `{ message, existing?, progress, nextLessonId }` JSON。`durationMinutes: 0` 仍兼容为 15；`courseId` 仅为旧入参，授权与进度以核心反查的课时所属课程为准 |
| POST | `URL /practice/submit` | `{ lessonId, answers }`，`answers` 固定 3 题；兼容接收 `durationMinutes?`、`practiceType?` | 固定 3 题微测兼容别名；内部调用 `LearningUnit.submit_micro_assessment`，返回旧 `{ total, correct, wrong, accuracy, results }` 形状 |
| POST | `URL /lessons/:lessonId/paper-assessments` | 单个 PDF/JPEG/PNG/WebP（最大 10MB） | 学生本人创建 OCR intake；multipart 临时文件只进入私有 LearningAsset ingress，学习命令与 attempt 仅保存 opaque `assetRef`，OCR 读取前绑定 attempt usage；返回候选安全摘要、`attemptRef` 与 `confirmationRequired`，不写 LearningEvidence |
| GET | `URL /paper-assessments/:attemptId` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅当前认证学生本人；经 `LearningUnit.read({ view:'paper_assessment' })` 重新授权并返回 OCR 状态、候选文字、清晰度、页码及当前 lesson 的 reviewed-question 安全建议；reviewed-confirm 中断时最多额外返回安全的 `{ recovery: { state: pending|processing|failed, retryAt? } }`，不返回 raw confidence、题库数字 ID/题目引用、正确答案、解析、提交 token、worker、内部错误或 private selection/grading 引用；响应 `Cache-Control: private, no-store`。该读侧不创建 selection，也不能用于提交确认。 |
| POST | `URL /paper-assessments/:attemptId/confirm` | `{ answers: [{ questionId, answer }] }`，固定 3 题 | 确认后复用微测判分、错题和证据闭环 |
| POST | `URL /paper-assessments/:attemptId/reviewed-selection` | `{ choices: [{ candidateRef, suggestionRef, answer }] }`，固定 3 项，必传 `Idempotency-Key` | 仅学生本人；候选与建议必须属于同一 private OCR attempt。服务端从固定 OCR 文字解析 approved lesson-safe 三题并返回 opaque `selectionRef`；请求没有且不能携带 `questionId`。响应 `Cache-Control: private, no-store`。 |
| POST | `URL /paper-assessments/:attemptId/reviewed-confirm` | 无 body，必传 `Idempotency-Key` | 仅学生本人；只确认既有 server-owned 三题选择，客户端不能指定题目或答案。复用既有微测、错题和证据单写链，重放返回同一结果，响应 `Cache-Control: private, no-store`。 |
| PATCH | `URL /paper-assessments/:attemptId/candidates/:candidateRef/review` | `{ expectedCandidateVersion, text, options?: [{ label, content }], answer }`，必传 `Idempotency-Key` | 仅学生本人；`candidateRef` 必须属于该 attempt。服务端规范化并 CAS 保存学生核对后的题面、可选选项和作答，返回新 version；不接收/返回 `questionId`、`questionRef` 或 `correctAnswer`。同 key 同输入重放、异输入冲突，旧 version 为 409；响应 `Cache-Control: private, no-store`。未确认三题 selection 被编辑失效，已确认 attempt 不可编辑。 |
| POST | `URL /lessons/:id/spaced-retest` | `{ taskId, answers }`，`answers` 固定 3 题；可传 `X-Request-Id`、`Idempotency-Key`、`X-Correlation-Id` | 通过 `LearningUnit.submit_spaced_retest` 核对系统调度任务、第 3—7 天窗口、同轮 3/3 微测与费曼阐述；再次 3/3 才返回 `stable_mastery`，任务完成内部委托给 `Intervention.complete_task` |
| GET | `URL /lessons/:id/spaced-retest?taskId=&cycleId=` | 三个规范正整数引用；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人；经 `LearningUnit.read({ view: 'spaced_retest_questions' })` 核对 learner/pending task/cycle/课时与有效窗口，返回恰好 3 题 `{ questionRef,type,stem,options }`；不返回 `correctAnswer`、`analysis` 或选项正确位。 |
| GET | `/learning-insight` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 以当前登录学生构造受信任 actor/learner 引用，经 `LearningProjection.read` 返回 `learner_full` 画像；无事实显式返回 `insufficient_data`，派生版本落后返回 `updating` |
| GET | `URL /learning-activity?view=timeline&filter=all|practice&limit=1..20` | 严格只接受 `view` / `filter` / `limit`；`view=timeline` 必填，`filter` 默认 `all` | 仅 `activeRole=student` 的当前本人；经 `LearningProjection.read({ view: 'learner_activity_timeline' })` 返回 `{ schemaVersion: 1, view: 'timeline', filter, timezone, freshness: 'current', items }`。每项仅含类别、安全标题/摘要、规范 UTC `occurredAt`、`localDate` 与 `detailStatus`，不含 activity/evidence/audit/题目/答案/明细引用；响应 `Cache-Control: private, no-store`。 |
| GET | `URL /learning-activity?view=calendar&month=YYYY-MM` | 严格仅 `view` / `month`，月份为规范 Gregorian 年月，仅允许受信任 server clock 的当前月及前 24 个月 | 仅当前 student；经 `LearningProjection.read({ view: 'learner_activity_calendar' })` 返回完整自然月 `days`、`monthActiveDays` 与每条安全活动摘要。首页必须取得非空 Evidence source fence，续页固定使用同一 fence。月历活动的 `activityRef` 是不透明、领域隔离加密且无持久化的 Demo continuation，不能解析或当作内部/永久 ID；响应 `Cache-Control: private, no-store`。 |
| GET | `URL /learning-activity/:activityRef` | 空 query；仅接受月历返回的、15 分钟内未到期不透明引用 | 仅当前 student；经 `LearningProjection.read({ view: 'learner_activity_detail' })` 先复核本人授权，再以原 Evidence 精确查询重验，返回同一安全汇总和 `summary_only | not_applicable`，不返回题答、Evidence、审计或内部引用。伪造、跨学生、过期密钥、超过 15 分钟或已缺失事实统一 `not_found`；响应 `Cache-Control: private, no-store`。 |
| GET | `URL /attention-center/summary` | 无 query/body；可传追踪头 | 仅 active student 本人；经同一 `learner_attention.read` 授权后，Projection 只组合四个 owner 的 count 读侧，返回 `{ countStatus, requiresResponseCount, unreadNotificationCount, totalAttentionCount, unavailableSources, asOf }`，不读取或返回任何 item/正文。全部 count 成功时精确求和；单一来源不可用时仅受影响 count 和总数为 null、`countStatus: partial`，全部来源不可用才 `dependency_unavailable`；响应始终 `Cache-Control: private, no-store`。 |
| GET | `/attention-center` | query 仅 `tab=requires_response|unread|resolved` 与可选 `{ source, cursor, limit:1..20 }`；source 只能是当前 tab 允许的 owner（unread 仅 periodic_reports，其他 tab 排除它）；可传追踪头 | 仅 active student 本人；`LearningProjection` 先以专用 `LearningAccess.authorize(learner_attention.read)` 获得 `learner_full`，拒绝时 owner 零读取，再返回四个安全 source page `{items,nextCursor,count,partial}`。`nextCursor` 是绑定 student/active role/tab/source 的私有 AES-GCM+HMAC continuation；只接受当前 `LEARNER_ATTENTION_CURSOR_CURRENT_KEY` 或轮换期 `LEARNER_ATTENTION_CURSOR_PREVIOUS_KEY` 所签 token，绝不暴露 owner cursor。`requires_response` 只含 proposed/pending/sent，`unread` 只含未读 week/month 报告，`resolved` 只含已处理的家庭约定/协作/家庭支持，绝不含已读报告。单一 owner 不可用只令对应 page `partial:true`，全部 owner 不可用才返回 `dependency_unavailable`；未知、重复、错 source、空/裸/跨上下文 cursor 或越界 limit 均为 `invalid_command`；响应始终 `Cache-Control: private, no-store`。不新增状态或 Schema；旧 `URL /student/learning-reminders` 仅兼容，不再由学生入口消费，可通过撤回本新 Adapter 回滚。 |
| GET | `URL /student/legacy-support-reminders` | query 严格仅可为可选 `{ cursor, status: requires_response\|resolved, limit:1..20 }` | 仅 active student 本人；直接委托 Intervention 的 owner keyset page，按 `sentAt DESC`、稳定 reminder ref 续页，并返回该学生稳定 `{ requiresResponse, resolved }` count。旧无分页 `URL /student/learning-reminders` 形状及其兼容 `take:100` 查询保持不变；新页不在内存中从该旧结果切片。响应 `Cache-Control: private, no-store`。现有 `learning_reminders(child_id, sent_at)` 索引支持 demo 的范围读取；若数据量增长，应另票评估按 child/status/sentAt/ref 的复合索引，当前不引入 Schema 变更。 |
| PATCH | `URL /legacy-support-reminders/:supportRef/reply` | opaque `learning-reminder:<正整数>` 路径；body 严格为 `{ reply: '知道了'|'马上开始'|'需要帮助', expectedStateVersion: 正整数 }`；必须 `Idempotency-Key`，可传追踪头 | 仅 active student 本人；Adapter 不读取提醒正文或状态，只调用 Intervention 的 stable-ref reply command。owner 在本人/当前 sent 状态和版本 CAS 后恢复已有可信业务关联；相同 key+输入重放、同 key 异输入冲突、陈旧版本或已回复为稳定 409。客户端 `X-Correlation-Id` 仅供追踪，不能指定旧提醒的业务关联。旧数字 `URL /student/learning-reminders/:id/reply` 保留兼容并走同一 owner 写入。 |
| GET | `/learning-materials` | 无 body。可省略 query，或仅传 `contentRef=knowledge-base:<正整数>` 实时核对一本；`/outline` 严格仅 `contentRef=knowledge-base:<正整数>` | 仅 active student 本人；经 `ContentCatalog.listAvailableForLearner({ requesterRef })` 对每个 active、已解析/向量就绪且有可用文档的教材复核 `ContentAccess`，只返回 `{ materials: [{ contentRef, title, description, subjectRef, subject, grade, textbook, version, availableDocumentCount }] }`。`/outline` 的每个 document 返回已验证的 `{ documentRef, revisionRef:'sha256:<64 lowercase hex>', title, chapters }`，拒绝缺失或畸形 revision 的整份 outline；正式目录绑定只把已验证的 `document:<id>`、`sha256:<64 lowercase hex>` 及页码/章节白名单写入 chunk metadata，不再透传旧 `sourceUrl` / `fileHash` / `sourcePath`。不返回数字管理 ID、文件路径、原文、chunk、下载 URL 或权限细节。依赖故障 503、畸形请求 400、非学生 403；响应 `Cache-Control: private, no-store`。此为 #96 目录最小切片，旧 `/knowledge-bases` 和原始来源读取仍在兼容窗。 |
| GET | `/learning-sources/availability?documentRef=document:<正整数>` | 严格仅 `documentRef`，无 body | 仅 active student 本人；经 `ContentCatalog.readSourceAvailability` 复核当前 active、ready、未失败 document 所属教材的 `ContentAccess`，未授权/不存在统一 404。成功只返回 `{ documentRef, revisionRef, documentName, fileType, bodyAvailability:'available' }`；不返回数字 ID、contentRef、文件路径、storage key、下载 URL、chunk 或原文。响应 `Cache-Control: private, no-store`。`bodyAvailability` 只描述原文件字节，不能作为 preview 授权凭证。 |
| GET | `/learning-sources/preview?documentRef=document:<正整数>&chunkRef=chunk:<正整数>&revisionRef=sha256:<64 lowercase hex>` | 严格仅 `documentRef`、`chunkRef`、`revisionRef`，无 body、ticket 或路径 | 仅 active student 本人；经 `ContentCatalog.readSourcePreview` 读取当前 active、ready、未失败 document 中属于该 document 的单一 chunk。每次在 chunk 读取前后都复核 `ContentAccess` 与同一 revision；未授权、撤权、教材/文档退役、chunk 归属不符和不存在统一 404，版本漂移 409 `source_version_changed`，空/不可用解析块 422 `source_preview_unavailable`，依赖故障 503。成功只返回 `{ documentRef, chunkRef, revisionRef, documentName, fileType, pageStart?, pageEnd?, content, truncated }`，`content` 最多 20,000 Unicode code points；不返回数字 ID、contentRef、文件路径、storage key、下载 URL、JWT、ticket、文件字节或原始 Prisma 行。响应 `Cache-Control: private, no-store`。 |
| GET/HEAD | `/learning-sources/file?documentRef=document:<正整数>&revisionRef=sha256:<64 lowercase hex>` | 严格仅 `documentRef`、`revisionRef`；可选单一 `Range: bytes=<start>-<end?>` 或 `bytes=-<length>`，无 body、ticket 或路径 | 仅 active student 本人；HTTP Adapter 只解析 canonical refs 和单 Range，再委托 `ContentCatalog.openSourceFile`。Catalog 在私有 descriptor 上完成路径 containment、类型/hash/size 与首字节前的授权/revision 重验；不返回路径、storage key、ticket 或公共 URL。无 Range 为 200，有效 Range 为 206；`bytes=-0`、多 Range、反向、越界或非安全整数为 416 `invalid_range`（越界带 `Content-Range: bytes */<size>`）。响应含 `Accept-Ranges`、精确 `Content-Length`、适用的 `Content-Range`、`ETag`、`Cache-Control: private, no-store`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer` 与安全 `Content-Disposition`；HEAD 不发送 bytes。 |
| GET | `/smart-practice` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人可读；经 `LearningProjection.read({ view: 'learner_practice', kind: 'smart' })` 返回原有数组 JSON。按历史练习正确率推荐薄弱或巩固课时，不表达掌握阶段 |
| GET | `/special-practice` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人可读；经 `LearningProjection.read({ view: 'learner_practice', kind: 'special' })` 返回原有数组 JSON，按历史练习正确率从低到高排序，不表达掌握阶段 |
| GET | `/sync-practice` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人可读；经 `LearningProjection.read({ view: 'learner_sync_practice' })` 返回原有课程/单元/课时数组 JSON。有效直接分配和有效班级项目均可提供课程；目录、题量、练习统计与最近练习时间均由核心聚合 |
| PATCH | `URL /daily-tasks/:id/complete` | 无 body；可传 `X-Request-Id`、`Idempotency-Key`、`X-Correlation-Id` | 通过 `Intervention.complete_task` 完成当前学生自己的每日任务，返回 `{ message, taskId, completedAt }`；响应 `Cache-Control: private, no-store` |
| GET | `/today-learning` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人；经 `LearningPlan.read({ view: 'learner_today_plan' })` 返回今日学习单 `{ planRef, localDate, timezone, version, changeReason, mainItem, optionalItems }`；main 至多 1 条，optional 可为空数组 |
| POST | `URL /today-learning/items/:itemId/commit` | `{ scheduledFor? }`；可传 `Idempotency-Key`、`X-Correlation-Id` | 仅认证学生本人；经 `LearningPlan.dispatch({ type: 'commit_plan_item' })` 提交计划项并返回 `{ kind, itemRef, taskRef, planRef, version, correlationId, replayed }`；普通 target 物化任务，`reinforcement_practice` 只启动既有五题强化周期 |
| GET | `URL /today-learning/choice-candidates` | 无 body | 仅认证学生本人；返回当前已验证、可被自主选择的行动候选，不含自由文本或路由 |
| POST | `URL /today-learning/choices` | `{ candidateKey }`；必须传 `Idempotency-Key` | 仅认证学生本人；只能从当前已验证候选创建带 `localDate`/`timezone` 的 `student_choice` 不可变快照。同键同输入重放、同键异输入冲突；同 learner+本地日+候选在事务内原子复用。未物化选择才替换当日原候选，物化时关联 task 并消费，快照/target 严格解码且不含路由/HTTP。 |
| GET | `/family-agreements` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证学生本人；经 `LearningPlan.read({ view: 'learner_family_agreements' })` 返回 `{ agreements }`，含 `proposed` / `confirmed` / `rejected` / `invalidated` 状态与服务端权威时间 `proposedAt`/`statusChangedAt`/`confirmedAt` |
| PATCH | `URL /family-agreements/:agreementId` | `{ decision: 'confirm' \| 'reschedule' \| 'reject', scheduledFor? }`；可传 `Idempotency-Key`、`X-Correlation-Id` | 仅认证学生本人；经 `LearningPlan.dispatch({ type: 'respond_family_agreement' })` 响应家庭约定；确认/改期会物化正式任务并触发当日 replan |
| GET | `/wrong-questions` | 无 body | 仅认证学生本人可读；经 `WrongQuestionBook.list` 返回列表，canonical `resolved` 由订正状态得出，旧 `isMastered` 原值继续兼容；新调用方不得用旧字段判断订正状态。已排期的已订正题可附 `reviewSchedule` |
| GET | `/wrong-questions/summary` | 无 body | 学生本人错题摘要。可附 `reviewDueCount` 和 `nextReviewWrongRef`。到期数按错题去重，入口引用同一个 `wrong-question:<id>`。有到期题时附同一道原题的 `nextReview: { title, correctionDate, dueDate, round, isDueToday }`，由服务端业务日历提供首页理由所需事实 |
| GET | `/wrong-questions/reflection?range=today\|week\|month` | 无 body，默认 `today` | 只读本人的错题和回顾。近 7、30 天含当天，按业务日期和稳定错题 ID 去重。返回 `range`、`today`、`items`、`recommendedId`。题目项带时间、所属分区、可作答状态、理由及该窗口可见的最近作答回执。 |
| POST | `URL /wrong-questions/:id/review` | `{ answer, durationSeconds?, reflection?: true, review?: { cycleId, completedThrough } }` | 普通订正沿用 `LearningUnit.submit_correction`；独立回顾用 `Idempotency-Key` 与当前周期和进度核对后按原题判分。返回 canonical `resolved`，保留旧 `isMastered` 字段兼容；普通订正有候选时追加 `variantPractice` |
| POST | `URL /wrong-questions/:id/variant-practice` | `{ lessonId, questionId, answer }` | 提交订正后变式题；返回 `repeat_micro_assessment | retry_variant_practice` |
| GET | `URL /learning-wrong-questions/:wrongQuestionRef` | 路径必须为 `wrong-question:<正整数>` | canonical 安全读侧；仅 `activeRole=student` 本人，经已初始化的 WrongQuestion owner 返回 `{ schemaVersion:1, wrongQuestionRef, status:'pending'\|'resolved', stateVersion, sourceVersion, errorOccurrenceCount, lastOccurredAt, title, subject?, question:{ type, stem, options }, action }`。题目投影仅供该学生的订正 workspace；不返回答案、解析或数据库数字 ID。已停用题的历史错题仍返回题目安全投影与新的 source fence，但 `action` 固定为 `none`；Stage A 的未迁移旧行稳定 `dependency_unavailable`，绝不伪装为 pending。响应 `Cache-Control: no-store`。 |
| POST | `URL /learning-wrong-questions/:wrongQuestionRef/corrections` | exact `{ schemaVersion:1, answer, expectedSourceVersion, roundRef, expectedRoundStateVersion }`，必传 `Idempotency-Key` | canonical HTTP 只校验本人、稳定引用和已读取的 source fence；只有 `action=submit_correction` 才委托 `LearningUnit.submit_learning_round_correction`。已停用历史题稳定拒绝，不判题、不写错题状态。Round/LearningUnit 继续拥有变式和复测阶段；WrongQuestion private owner 仅接收其已持久化的受信任判定结果。响应 `Cache-Control: no-store`。 |

#1074 普通教练来源打开的消费类型以 `frontend/src/modules/learning-materials.ts` 的 `LearningMaterialsHttpAdapter` 为唯一机器定义，网络提供方复用 `StudentController.getSourceFileAccessUrl` / `getSourceFileByTicket`，不新增路由或响应字段。新增可选 `fileUrl` 能力保留同一文档、revision与历史版本身份；前端严格验证本次文档的相对同源短期链接，失败不降级为整本重下载，不记录或缓存票据。无该能力的旧消费者保留Blob路径；取消、身份失效与晚回包不导航，真实权限及Range仍由现有提供方负责。契约/消费验证见 `frontend/test/learning-materials.spec.mjs`、`coach-preview.spec.mjs`，正式页面接线另由 `ai-teacher-interactions.browser.integration.spec.mjs` 和生产同版PDF路径验证。

## 当前家长授权投影契约：`URL /api/parent`

### 当前本人账户契约：`URL /api/parent/account`

三条路由仅接受经 access Token 确认且 `activeRole=parent` 的当前用户；不接受 path/query/body 中任何目标用户标识，且只由 `IdentitySelfAccount` 使用受信任 actor 的 `userId` 读写本人。

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `/account` | 无 body、空 query | 精确 `{ username, name, phone: string \| null, createdAt, accountStateVersion }`；存量非空不规范手机号照实只读 |
| PATCH | `/account` | exact `{ name?: string, phone?: string, expectedAccountStateVersion }`，且至少提供一个资料字段与 1–100 字符 `Idempotency-Key` | `name` trim 后为 1–100 字符；phone 必须为大陆 11 位；未知字段、空对象、数组/null 或畸形值拒绝。仅更新当前 User 的变更字段，成功只返回 `{ accountStateVersion }`；有效 no-op 不写 User 或成功审计，但仍保存可重放回执 |
| POST | `URL /account/password` | exact `{ oldPassword, newPassword }` | 新密码为 8–100 字符且至少包含字母、数字；成功只返回精确 `{ changed: true }`，不签发 Token |

- PATCH 与改密的公开写边界均为 `unknown`，只有 `IdentitySelfAccount` 可运行时解码；Controller 不预读字段或使用 DTO transform。含 `id`、`userId` 或 `targetUserId` 的请求在 HTTP 边界拒绝且不调用 Module。PATCH 和学生显示姓名使用同一不透明 `accountStateVersion`、`IdentityAccountMutationReceipt`、User 行锁顺序与审计事务；相同 key/输入重放持久结果，异输入或跨角色复用 key 为 409 `idempotency_conflict`，陈旧版本为 409 `account_version_conflict`。
- Module 在短 PostgreSQL 事务内按 `User → parent UserRole` 锁序执行，且任一业务行锁前 `SET LOCAL lock_timeout = '1500ms'`。锁、死锁、序列化、密码/hash、User 或审计依赖故障不重试，返回 503 `account_unavailable`，不得留下部分 User/UserRole/AuditLog 写入。
- 审计只允许三种 exact schema：资料成功 `self_account_profile_updated/{ changedFields }`，改密成功 `self_account_password_changed/{ passwordChanged: true }`，Module 拒绝 `self_account_request_rejected/{ reasonCode }`；固定 actor/target 为本人、`auditType=identity_self_account`、`targetType=user_account`，合法 IPv4/IPv6 才写 IP。姓名、手机号、密码、hash、tokenVersion、未知字段、原始 body 和 request/correlation metadata 一律省略。
- 失败 envelope 的稳定语义为：认证无效 401 `auth_session_invalid`；认证依赖不可用 503 `auth_unavailable`；非 parent activeRole 403 `active_role_forbidden`；Module 请求无效 400 `account_invalid_request`；旧密码无效 401 `account_invalid_credentials`；角色/账号复核失败 403 `account_forbidden`；账户依赖或审计不可用 503 `account_unavailable`。稳定 message 分别为“登录状态已失效，请重新登录 / 认证服务暂不可用 / 当前角色无权访问 / 账户资料请求无效 / 账户凭据无效 / 当前角色无权管理账户 / 账户服务暂不可用”。

### 当前学生本人账户契约：`URL /api/student/account`

仅接受 access Token 已确认 `activeRole=student` 的当前本人；无 body、无 query 或目标用户标识，响应 `Cache-Control: private, no-store`。`data` 严格为 `{ username, name, maskedPhone, createdAt, accountStateVersion, capabilities, enrollment }`：`createdAt` 是当前 User 注册时间的 ISO 字符串；`capabilities` 固定为显示名/改密可用、手机号/学籍不可编辑；`accountStateVersion` 为不透明版本串。`enrollment` 只可能是：

- `available`：`gradeRef: "grade:<positive-id>" | null`、`gradeName`、`schoolName`、`enrollmentDate` 和不透明 `viewVersion`。档案存在但未分配年级时两个年级字段均为 null，不以默认年级代替。
- `missing`：`student_profile_not_created` 与不透明 `viewVersion`。
- `unavailable`：仅 `grade_reference_invalid` / `student_enrollment_temporarily_unavailable`，不回传旧年级字段或猜测值。

服务端每次同时复核启用账号、student 角色和 trusted activeRole；不得返回裸 gradeId、User ID、角色、tokenVersion、完整手机号或 StudentProfile 原行。

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `/account` | 无 body、空 query | 当前学生的安全账户投影，响应 `Cache-Control: private, no-store`。 |
| PATCH | `/account` | 严格 `{ schemaVersion: 1, displayName, expectedAccountStateVersion }`，必须传 1–100 字符 `Idempotency-Key` | 仅修改当前学生的 `User.name`。显示姓名 NFC 归一化并 trim 后为 1–100 个 Unicode 字符，且不含控制字符；不能修改 phone、grade、school、learningGoal 或其他资料。成功仅返回 `{ accountStateVersion }` 并 `private, no-store`。同 key 同输入重放持久结果，异输入为 409 `idempotency_conflict`；首次请求的账户版本陈旧为 409 `account_version_conflict`。无变化也持久化 replay 结果。|

学生显示姓名写入按 `User → student UserRole` 锁序，在同一事务中先检查当前用户的幂等回执，再校验 `expectedAccountStateVersion`，只在有变化时更新 User 和写入脱敏 `self_account_profile_updated/{ changedFields:['name'] }` 审计；回执不保存姓名或原始 body，仅保存命令种类、指纹、处置、结果版本和 30 天过期时间。家长资料 PATCH 复用同一版本与回执表，但按 `User → parent UserRole` 锁序复核当前 parent 角色；因此共享账户的一端更新后，另一端持旧版本的资料写入必然冲突。

### 旧学生资料兼容契约：`URL /api/student/profile`

该路由仅保留给存量客户端，学生 HTTP Adapter 只经 Identity 私有 compatibility projection 读取，绝不再由 `StudentService` 直接读写 `User` 或 `StudentProfile`。GET 保持精确旧字段 `{ id, username, name, phone, grade, school, learningGoal, createdAt, roles }`，同时返回 `ETag: <accountStateVersion>` 和 `Cache-Control: private, no-store`；版本只在 header 提供，绝不进入 JSON body。档案缺失、年级引用缺失或失效统一为 503 `legacy_student_profile_unavailable`，不伪造资料。PATCH 只接受顶层唯一字段 `{ name }`，必须同时提供未加引号的原始 `If-Match: <accountStateVersion>` 和 1–100 字符 `Idempotency-Key`；缺 `If-Match` 为 428 `account_version_required`，包含 `gradeId`、`school`、`learningGoal`、`settings` 或任何未知字段立即为 410 `legacy_student_profile_field_retired`。有效写入委托学生 canonical 显示姓名 CAS，同 key/输入重放，陈旧版本为 409 `account_version_conflict`，异输入为 409 `idempotency_conflict`；成功保持旧响应 `{ message: '资料更新成功' }`。

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `/children` | 无 body | `learning-overview` Dashboard 兼容入口；仅 `activeRole=parent` 可请求，内部经 `LearningAccess.listBoundLearners` 返回 `{ id, name, avatar, relation, gradeName, accessMode }[]`。共享账号只返回同 ID 本人，独立家长返回有效绑定多孩；`avatar` / `relation` / `gradeName` 当前为兼容字段 |
| GET | `/learning-children` | 无 body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent` 可请求；内部经 `LearningAccess.listBoundLearners` 返回稳定引用、姓名、`shared_self \| guardian_binding` 和审计引用。共享账号只返回同 ID 本人且不查亲子关系；独立家长返回有效绑定多孩 |
| GET | `/guardian-relations` | 无 query/body；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent`；经 `LearningAccess.listGuardianRelationManagement` 返回 `shared_self`（无关系数组）或 `guardian_binding` 的 `{ relationRef, displayName, relationshipLabel? }[]`。只列启用家长与启用学生之间的 active 关系，按数值 relationRef 稳定排序，不暴露内部用户、孩子或审计表 ID |
| DELETE | `URL /guardian-relations/:relationRef` | canonical `guardian-relation:<positive-safe-int>`；无 query/body；必须传 1—100 字符 `Idempotency-Key`，可传追踪头 | 仅解绑当前独立家长名下的 active 关系；成功返回 `{ relationRef, status:'unbound', auditRef, replayed }`。非法命令 400 `invalid_command`，关系已撤权 403 `access_revoked`，幂等冲突 409 `idempotency_conflict`，依赖不可用 503 `dependency_unavailable` |
| GET | `URL /children/:childId/learning-insight` | 正整数 `childId` 路径参数；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent` 可请求；内部以 `parent:<id>` 和 `student:<childId>` 调用 `LearningProjection.read`。`shared_self` 只允许相同 ID，`guardian_binding` 要求有效绑定；两者都只返回 `guardian_summary`，越权统一拒绝 |
| GET | `URL /children/:childId/learning-summaries` | canonical 正整数 `childId`；query 仅 `{ type: 'stage', cursor?, limit? }`；可传追踪头 | 仅 `activeRole=parent`；只经根 `LearningProjection.read({ view: 'periodic_learning_summary_history' })` 读取 `parent:<id> → student:<childId>` 的 `guardian_summary`。成功返回 `{ items, nextCursor }`，响应始终 `Cache-Control: private, no-store` |
| GET | `URL /children/:childId/learning-summaries/:summaryRef` | canonical 正整数 `childId`、`summaryRef`；无 query；可传追踪头 | 仅 `activeRole=parent`；只经根 `LearningProjection.read({ view: 'periodic_learning_summary_detail' })` 读取匹配孩子的 `guardian_summary`。成功返回 summary，响应始终 `Cache-Control: private, no-store` |
| GET | `URL /children/:childId/learning-summaries/:summaryRef/revisions` | canonical 正整数 `childId`、`summaryRef`；无 query；可传追踪头 | 仅 `activeRole=parent`；只经根 `LearningProjection.read({ view: 'periodic_learning_summary_revisions' })` 读取匹配孩子的 `guardian_summary`。成功返回 `{ revisions }`，响应始终 `Cache-Control: private, no-store` |
| GET | `URL /children/:childId/wrong-question-summary` | 正整数 `childId` 路径参数；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent`；先经 `guardian_wrong_question_summary.read` 授权。成功只含孩子姓名、学科/知识点、待订正/已订正去重数和 UTC 时间；授权后数据异常固定为 `{ freshness: 'unavailable', subjects: [] }`，不泄露 ID、题目或依赖细节 |
| GET | `URL /children/:childId/action-candidates` | 正整数 `childId` 路径参数；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent` 可请求；经 `LearningPlan.read({ view: 'guardian_action_candidates' })` 返回当前可约定的稳定候选。`shared_self` 只允许相同 ID 且不查亲子关系，`guardian_binding` 要求有效绑定 |
| POST | `URL /children/:childId/family-agreements` | `{ itemRef, proposedFor }`；可传 `Idempotency-Key`、`X-Correlation-Id` | 仅 `activeRole=parent` 可请求；经 `LearningPlan.dispatch({ type: 'propose_family_agreement' })` 对经授权孩子发起时间约定。`shared_self` 和 `guardian_binding` 均沿用同一 `parent:<id> → student:<id>` 授权；同一 `itemRef` 幂等复用进行中的约定 |
| GET | `URL /children/:childId/family-agreements?cursor?` | 正整数 `childId`，仅可选不透明 cursor；可传 `X-Request-Id`、`X-Correlation-Id` | 仅 `activeRole=parent`；每页先经 `LearningAccess.family_agreement.read` 授权，再经 `LearningPlan.read({ view:'guardian_family_agreements' })` 返回 `{ asOf, items, nextCursor }`。item 只含 `agreementRef`、`candidate:{ safeTitle,type }`、状态、提议/确认/状态时间、`effectiveStatusAt`、`isRescheduled`；不含说明、action、候选键、关系/身份引用、版本或自由文本。cursor 仅签名 `snapshotRef+position`，实际 owner/孩子/到期/版本由私有 PostgreSQL snapshot 行复核 |

## 当前教师授权投影契约：`URL /api/teacher`

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `URL /students/:studentId/learning-insight` | 正整数 `studentId` 路径参数；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证教师可请求；内部以 `teacher:<id>` 和 `student:<studentId>` 调用 `LearningProjection.read`，只有 LearningAccess 能证明教学关系时才返回携带 `teachingScope` 与排除私密内容字段策略的 `instructor_summary`；当前仅班主任班级范围可证，学科教师/助教默认拒绝 |
| GET | `URL /classes/:classId/learning-worklist` | 正整数 `classId` 路径参数；可传 `X-Request-Id`、`X-Correlation-Id` | 仅认证教师可请求；内部以 `teacher:<id>`、`class:<classId>` 调用 `LearningProjection.read({ view: 'teacher_worklist' })`。仅已授权班主任班级可读，返回学生姓名、聚合阶段计数、`needs_reinforcement | awaiting_teachback | insufficient_data | none`、新鲜度和最后观察时间；不返回知识点引用、原始证据或私密对话 |
| GET | `URL /classes/:classId/course-progress` | 正整数 `classId`；空 query；可传追踪头 | 仅 `activeRole=teacher` 的当前班主任可请求；每次经 `LearningAccess.listAuthorizedClasses` 复核班级，`LearningProjection.read({ view:'teacher_class_course_progress' })` 只以 active 项目课程、正式课时和 active roster 的 `lesson_complete` 去重槽位计算。响应固定 `{ classRef, className, courses: [{ courseRef, courseTitle, learnerCount, totalLessons, totalLessonSlots, completedLessonSlots, completionRate }] }`，分母恒为 `learnerCount × totalLessons`，不返回 learner、课时、Evidence、任务、答案或原始记录；响应 `Cache-Control: private, no-store`。失权 403，空/未知 query 400，事实或 roster 不一致 409，依赖不可用 503 |
| GET | `URL /classes/:classId/preparation-workspace` | 正整数 `classId`；空 query；可传追踪头 | 仅 `activeRole=teacher` 的当前班主任可请求；每次经 `LearningAccess.listAuthorizedClasses` 复核。`LearningProjection.read({ view:'teacher_preparation_workspace' })` 在同一 active roster/项目课程范围内返回课程 aggregate 及每课时 `{ lessonRef, lessonTitle, totalLessonSlots, completedLessonSlots, completionRate, availableQuestionCount }`；题量只能经 `QuestionSupply.countAvailableForLessons` 的 approved、完整、可选择题判定得出，不得以裸 `Question.status` 推断。响应不含 learner、题目、答案、Evidence、任务、内容正文或内部 hash，且固定 `Cache-Control: private, no-store`；失权 403，空/未知 query 400，来源不一致 409，依赖不可用 503 |
| GET | `URL /classes/:classId/assignable-learning-scopes` | 正整数 `classId`；query 仅可为 `cursor`、`limit`（1–100，默认 20）、`query`；可传追踪头 | 仅 `activeRole=teacher` 可请求，响应 `Cache-Control: private, no-store`；先经 `LearningAccess.listAuthorizedClasses` 证明当前班主任—班级关系，再由 `ContentCatalog` 返回 active binding、ready immutable version 与同一有效项目班级/课程/知识库关系的交集。结果严格为 `CursorPage<TeacherAssignableScope>` 白名单；opaque cursor 绑定班级、规范化搜索和最后排序键，15 分钟过期，签名依赖至少 32 字节的 `TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET`。未知 query、失权为 400、403 或既有隐匿 404，畸形/跨范围/过期 cursor 为 400，断链为 409，mode off 或依赖故障为 503；不得用空页代替错误 |
| GET | `/questions` | query 必须含规范 `classId`、`bindingId`、`courseId`，可选 `state=draft|published|retired`、`cursor=q1:<正安全整数>` 与 `limit=1..100`（默认 20）；无 body、无未知字段 | 仅 `activeRole=teacher`；owner 复核当前持久教师角色的 `question:view` 和当前 class/binding/course 范围。以 `id DESC` / `q1:<id>` 续页，响应仅白名单题干摘要、题型、难度、来源、authoring/content/placement version 与 `isOwner`，固定 `Cache-Control: private, no-store`；不返回答案、解析、content JSON、hash、审计或学生数据。 |
| POST | `/questions` | body 严格为 `{ classId, courseId, bindingId, draft }`；`draft` 仅允许 `type` / `title` / `content` / `analysis?` / `correctAnswer` / `difficulty` / `sourceLabel?`，query 必须为空，必传非空 `Idempotency-Key` | 仅 `activeRole=teacher`；服务端构造 actor 与 request/correlation context，只调用私有 owner。owner 在事务内重验持久 `question:create` 与当前 class/binding/course scope；同键同 canonical 指纹返回同一 `{ bankRef, questionRef, authoringState:'draft', contentVersion:1, placementVersion:0 }`，同键异输入为 409 `idempotency_conflict`。畸形输入/缺 key 为 400，失权或权限不足按既有安全错误映射；固定 `Cache-Control: private, no-store`。 |
| GET | `URL /questions/:questionId` | 正安全整数路径 ID；query 必须含规范 `classId`、`bindingId`、`courseId`，无 body、无未知字段 | 仅 `activeRole=teacher`；owner 复核当前持久教师角色的 `question:view` 和当前 class/binding/course 范围，跨课程或未知题统一 `not_found`。响应严格限于题干、题型、难度、来源、状态/版本、`isOwner`、排序选项、正确答案和解析，固定 `Cache-Control: private, no-store`；不返回任意 `content` JSON、hash、审计或学生数据。 |
| PATCH | `URL /questions/:questionId` | body 严格为 `{ classId, courseId, bindingId, expectedContentVersion, draft }`；`draft` 与创建一致，query 必须为空，必传非空 `Idempotency-Key` | 仅 `activeRole=teacher`；薄 Adapter 只构造受信任 actor/context 后委托既有 `QuestionAuthoringOwner.reviseDraft`。owner 在事务内重验 `question:edit`、当前 scope、本人手工 draft 与内容版本；同键同 canonical 指纹重放，异输入为 409。成功返回 `{ questionRef, authoringState:'draft', contentVersion, placementVersion:0 }`，固定 `Cache-Control: private, no-store`。 |
| POST | `URL /questions/:questionId/bind` | body 严格为 `{ classId, courseId, bindingId, lessonId, primaryKnowledgePointId, expectedPlacementVersion }`；query 必须为空，必传非空 `Idempotency-Key` | 仅 `activeRole=teacher`；薄 Adapter 只派生受信任 actor/context。owner 在同一事务内重验 `question:edit`、当前 class/binding/course/lesson/主要知识点范围、本人 `manual` 题所有权、`published_unbound` 与 placement CAS。成功一次性写入课时、主要知识点和 relation，返回 `{ questionRef, authoringState:'published_ready', contentVersion, placementVersion }`；已关联或范围/版本变化为稳定冲突，固定 `Cache-Control: private, no-store`。 |
| POST | `URL /questions/:questionId/copy` | body 严格为 `{ classId, courseId, bindingId }`；query 必须为空，必传非空 `Idempotency-Key` | 仅 `activeRole=teacher`；owner 在同一事务锁定并重新授权 `question:create` 与当前 scope，只允许复制本人 `manual` 已发布题。新行返回 `{ bankRef, questionRef, authoringState:'draft', contentVersion:1, placementVersion:0 }`，仅深拷贝题目内容/选项，不复制审核、课时/知识点、选择、作答、错题或其他历史；同键同指纹重放，异输入 409，固定 `Cache-Control: private, no-store`。 |
| POST | `URL /questions/:questionId/retire` | body 严格为 `{ classId, courseId, bindingId, expectedContentVersion, reason }`；reason 1–500 字符，query 必须为空，必传非空 `Idempotency-Key` | 仅 `activeRole=teacher`；owner 在同一事务锁定并重新授权 `question:edit` 与当前 scope，只允许以 contentVersion CAS 软停用本人 `manual` 已发布题。成功返回 `{ questionRef, authoringState:'retired', contentVersion, placementVersion }`；题目行及已有选择/作答/错题/证据快照均保留，`retired` 不进入新的 `QuestionSupply` 选择；同键同指纹重放，异输入 409，固定 `Cache-Control: private, no-store`。 |
| POST | `URL /classes/:classId/learning-tasks` | 严格且互斥的 exact union：V1 `{ documentId?, chapterId?, sectionId?, title, description?, taskType, reason, estimatedMinutes, completionCriteria, nextStep, scheduledFor, dueAt?, learnerIds? }`（`chapterId` / `sectionId` 不得脱离 `documentId`）；或 V2 `{ bindingRef, knowledgePointRef, title, description?, taskType, reason, estimatedMinutes, completionCriteria, nextStep, scheduledFor, dueAt?, learnerIds? }`。混合、半套 V2 或未知字段一律 400。V2 必须传 `Idempotency-Key`，且 `bindingRef` 为 canonical active course-content binding、`knowledgePointRef` 属于该 binding | V1 兼容窗继续走既有教师 membership 与 Intervention V1，直至独立退役，不进入 V2 mode gate。仅 V2 要求 `activeRole=teacher`、响应 `Cache-Control: private, no-store`，先经 `ContentCatalog.listTeacherAssignableScopes` 证明教师—班级、active binding、ready immutable version 与知识点目标，再以 V2 versioned scope 委托 `Intervention.dispatch({ type: 'assign' })`。resolution/claim 在同一 repeatable-read 事务按 receipt owner 重验 active 项目—班级—课程—知识库交集，分页结果不作为授权凭证。省略 `learnerIds` 即向授权班级全员发布；传入时仅向该班级授权 roster 中的筛选组或个人发布，重复 ID 去重，班外学生失败关闭。每名目标学生获得独立任务，发布、证据与回放由 Intervention 原子处理 |
| GET | `URL /classes/:classId/learning-tasks/worklist` | 正整数 `classId`；省略 query 为 V1；V2 只能显式 `?contract=v2` 加可选 `bucket=active|needs_action|ended`、opaque `cursor`、`limit=1..50`；可传追踪头 | 仅认证教师可读。V1 严格保留发布者本人批次与 `completionRate`、`incompleteLearnerRefs`、`effectEvidenceRefs` 六个兼容字段，且不得带 V2 字段。V2 默认关闭，仅经班主任班级授权返回全历史发布批次的安全统计，不返回 learner/evidence/correlation refs，响应 `Cache-Control: private, no-store`。未知、重复、空白、数组 query，或省略 contract 却附带 V2 字段一律稳定 400 `invalid_command`。Controller/前端不得重算 bucket、分母或操作权限。 |
| POST | `URL /learning-tasks/:taskId/feedback` | `{ message }`；必须传 `Idempotency-Key` | 仅原发布教师可对已完成任务反馈；学生今日任务投影读取该反馈，反馈事实写入 LearningEvidence |
| POST | `URL /students/:studentId/lessons/:lessonId/paper-assessments` | 单个 PDF/JPEG/PNG/WebP（最大 10MB） | 仅已验证班主任在文件写入前通过班级授权；与学生入口共用同一 intake Interface |
| POST | `URL /paper-assessments/:attemptId/confirm` | `{ answers: [{ questionId, answer }] }`，固定 3 题 | 重新验证教师范围后确认；不会创建独立教师学习事实 |

V1 附件的当前形状：

```ts
type V1Attachment = {
  type: 'image' | 'pdf' | 'word' | 'excel' | 'csv' | 'txt'
  url: string
  fileName: string
  mimeType: string
  size?: number
}
```

V1 非流式发送响应的 `data` payload：

```ts
{
  role: 'assistant'
  content: string
  sources: SourceCitation[]
  modelName: string
  debug: {
    llmCalled: boolean
    fallbackUsed: boolean
    selectedModelId: number | null
    provider: string | null
    modelCode: string | null
    retrievedChunkCount: number
    instructionPromptCount: number
    instructionPromptUsed: boolean
    instructionPromptNames: string[]
    instructionPromptSource: string | null
    llmLatencyMs: number
    responseLength: number
    error?: string
  }
}
```

V1 SSE 帧：

```text
data: {"t":"<text chunk>"}

event: done
data: {"sources":[...],"goalSuggestion"?:{"contract":"goal-suggestion.v1","action":"preview_goal","candidates":[{"lessonRef":"lesson:<id>","lessonTitle":"<title>","knowledgePointRef":"knowledge-point:<id>","title":"<title>","reasonCode":"exact_name|contained_name|bigram_overlap|section_heading","versionFence":"<server-fence>"}]}}

event: error
data: {"errorCode":"<stable-code>","message":"<message>"}
```

V1 必须保留的特殊语义：

- 会话产生消息后不得更换知识库；返回 HTTP 409 + `KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION`。
- 发送时传入的 `kbIds` 与会话上下文不一致时，返回 HTTP 409 + `KB_CONTEXT_MISMATCH`。
- 流式请求找不到或无权访问会话时，返回 `event: error` + `CHAT_SESSION_NOT_FOUND`；已写出 SSE 头后的业务异常也以同一 `{ errorCode, message }` 形状发送。客户端可据此显示提示或走既有非流式降级，不能依赖错误文案判断。
- 当前实现先持久化用户消息，再产生与持久化助手消息；这是现状，不是未来的事务目标。
- 普通 V1 非流响应和普通 SSE `done` 只有在 LearningUnit 已从当前学生授权范围与正式 membership 选出候选时才带 `goalSuggestion`；它始终由服务端生成，客户端、模型或请求体不能传入 lesson、知识点或 fence。没有建议时不新增字段；V2 与 round-aware SSE 不使用此字段。
- 普通 SSE 在本次已输出文字增量、且已保存答复与增量拼接值不同时，`done` 附可选的 `content`。支持该字段的客户端用它替换草稿，缺少该字段时沿用文字增量。仍在流式生成时即时展示增量。
- `POST /api/student/tutor-answers/feedback` 只接受 opaque `answerRef`、`rating`、（仅不满意时必填的）`category`、可选 `detail` / `correction` 与替换既有反馈时必填的 `expectedStateVersion`；不得接受 V1 数字 message ID。它只允许本人已持久化 assistant 回答，并由 TutorQualityFeedback 在私有 Adapter 内恢复并冻结问题、回答与来源安全快照；不写 LearningEvidence、任务、Insight 或 RAG。每次提交返回 canonical `feedbackRef` / `revisionRef` / `stateVersion`；同键同载荷精确重放原回执、同键异载荷冲突，相同载荷为 no-op，A→B→A 形成不可变 revision。
- `GET /api/knowledge-admin/tutor-feedback` 与 `GET /api/knowledge-admin/tutor-feedback/:feedbackRef` 只对当前启用的精确 `admin_quality_reviewer` 且当前拥有 `tutor_feedback:review` 的账号返回 pending 负反馈；`POST /api/knowledge-admin/tutor-feedback/:feedbackRef/review` 只接受 `{ revisionRef, decision: 'accepted'|'dismissed', expectedStateVersion }`，必须带非空 `Idempotency-Key`。关闭同事务持久化 reviewer、decision、reviewedAt 及 receipt；同键同载荷重放，同键异载荷返回冲突。三条路由都是 `private, no-store`，不返回 learner、用户、会话、附件或下载地址；复核不修改教材、模型或学习状态。旧 `GET /api/knowledge-admin/benchmark/feedback` 仅保留为同一安全投影，不再读取或返回 V2 原始反馈字段。
- 删除已验证为本人的会话时，V1 单会话软删仅将 answer identity 标为 `soft_deleted` 并递增 identityVersion，保留 canonical tutor-quality receipt、revision 与 aggregate；随后 resolve、学生历史覆盖、管理 list/detail/review 与再次提交均不可见或失败关闭。V1 clearAll 与 V2 单删/清空才在同一事务先锁 identity，再按 receipt、revision、aggregate、identity 顺序物理清理，之后继续删除消息/会话；任何 participant 失败整单回滚，跨用户会话不触发清理。

`GET /api/teacher/authorized-classes` 只接受认证教师，并通过 `LearningAccess.listAuthorizedClasses({ capability: 'teacher_class_context.read' })` 返回稳定排序的 `{ classRef, displayName, learnerCount, accessScope }`。仅有效班主任可读，零学生班级是合法结果；学科教师、助教、停用账号、畸形请求或审计失败均失败关闭。允许与拒绝审计分别只记录最终授权的 `classRefs` 或空数组。

## 当前 V2 契约：`URL /api/student-v2`

| Method | Path | 请求 | `data` payload / 语义 |
|---|---|---|---|
| GET | `/models` | — | V2 可用模型列表 |
| GET | `/sessions` | — | V2 会话列表 |
| POST | `/sessions` | `{ subject, title? }` | 创建会话；学科不可后改 |
| PATCH | `URL /sessions/:id` | `{ title? }` | 仅修改标题 |
| DELETE | `URL /sessions/:id` | — | 单会话硬删，返回 `{ deleted: true }` |
| DELETE | `/sessions` | — | 当前用户 V2 会话硬删，返回 `{ deleted }` |
| GET | `URL /sessions/:id/messages` | — | 消息列表；已持久化 assistant 消息额外含 opaque `answerRef`，每条仍可含 `feedback` |
| POST | `URL /sessions/:id/messages` | `{ content, modelId? }` | 原子保存一问一答；assistant 消息额外返回 opaque `answerRef` |
| POST | `URL /messages/:messageId/feedback` | `rating`、负反馈的 `category`、可选 `detail` / `correction` / `expectedStateVersion` | V2 兼容 Adapter 保留数字路径和数值 `id` 字段，但先在私有 answer identity owner 转成 `tutor-answer:<uuid>`；TutorQualityFeedback 是唯一写入者，重验学生—AI 回答归属，并以同一 sanitizer/context reader 持久化 canonical revision 与 submit receipt，不再写 `chat_message_feedback_v2`。|
| GET | `URL /knowledge-bases?subject=` | 必填学科 | 经权限、激活、解析、向量和可用文档筛选后的知识库 |
| PATCH | `URL /sessions/:id/knowledge-base` | `{ knowledgeBaseId?: number \| null }` | 选择或取消单一知识库 |
| POST | `URL /sessions/:id/query` | `{ content }` | 查询原始教材资料，不调用 LLM |

V2 发送响应的 `data` payload：

```ts
{
  userMessage: MessageV2
  assistantMessage: MessageV2 & { sources: SourceCitation[] }
  queryDetail: null | {
    queryPerformed: true
    knowledgeBaseId: number
    totalFound: number
    retrievalMode: 'section_location' | 'outline' | 'semantic'
  }
}
```

V2 反馈请求：`rating` 为 `HELPFUL | NOT_HELPFUL`；不满意时 `category` 必填，值域为 `ANSWER_INCORRECT | CHAPTER_PAGE_WRONG | SOURCE_WRONG | INCOMPLETE | IRRELEVANT | OTHER`；可选 `detail` 和 `correction`。

## 共享来源快照

```ts
type SourceCitation = {
  citationLabel: string
  knowledgeBaseId: number
  knowledgeBaseName: string
  documentId: number
  chunkId: number
  documentName: string
  fileType: string
  fileHash: string
  chapter?: string
  section?: string
  sectionCode?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}
```

`SourceCitation` 是已展示回答与反馈证据的快照契约。不得仅返回临时文件 URL，也不得在不做兼容处理时删除字段。

## V1/V2 差异与兼容决策

| 维度 | V1 | V2 | Tutor 改造约束 |
|---|---|---|---|
| 存储 | `ChatSession` / `ChatMessage` | 独立 V2 表 | P1 首刀不迁表，由 Adapter 维持两套外部契约 |
| 知识库 | 会话多选 | 会话单选 | Tutor 内部用显式 context 表达，不强迫现有客户端立即改参数 |
| 模型 | 会话级 | 消息级 | 模型选择是 Adapter 输入，不泄漏到 Tutor 领域状态 |
| 发送 | 非流 + SSE，支持附件 | 非流，无附件 | 两个入口在兼容窗内继续存在 |
| 持久化 | 用户/助手分步 | 一问一答事务 | 先用特征测试锁住两者，后续单独 ADR 决定是否统一 |
| 删除 | 单条软删，全部硬删 | 单条/全部硬删 | 不在 Tutor 抽取中顺手改语义 |
| 反馈 | 无 | 有，含证据快照 | 反馈属于学习证据，不塞进模型网关 |

## Learning Core 数字稳定引用契约

- 核心数字引用的 canonical 形式固定为 `prefix:[1-9]\d*`，数值必须是 JavaScript 安全正整数。`0`、负数、`+1`、前导零、科学计数法、首尾空格、超安全整数和错前缀均为非法引用。
- LearningUnit 与 Intervention 必须在调用判分、证据、数据库或 LLM 等依赖前拒绝非 canonical actor/业务引用；伪造学生 actor 保持 `forbidden`，其他非法业务引用保持 `invalid_command`。Ask 会话引用当前只接受 `student-v1:<id> | student-v2:<id>`，测试与生产 Adapter 不得自行扩展前缀。
- LearningEvidence 的非 `legacy_import` source、`contentRefs` / `knowledgePointRefs` / `evidence.refs` 及 result 中的数字引用都必须 canonical；`legacy_import` 只保留自由 source identity，不放宽其他数字引用。ContentSupply 的旧 RAG 非正 chunk ID 不得泄漏为 `分块锚点格式 chunk:0/-n`，应映射为 canonical document ref。
- 数字解析只存在于 Learning Core 内部纯 `canonical-learning-ref` seam；命令失败、内部持久化状态和依赖结果分别在调用边界映射为稳定错误。根 `backend/src/learning-core/public/v1` 只传递稳定引用，不导出 parser，不暴露 ORM ID 或角色兼容细节。

## 已激活的 LearningUnit Interface（P1/P3）

当前权威定义是 `backend/src/learning-core/public/v1/`：

```ts
interface LearningUnit {
  read(query: PaperAssessmentQuery): Promise<PaperAssessmentProjection>
  read(query: TaskBoundTargetedPracticeQuery): Promise<TaskBoundTargetedPracticeProjection>
  read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
  read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
  execute(command: CoachLearningCommand): Promise<LearningOutcome | CoachActionProposal>
  execute(command: AskLearningCommand): Promise<LearningOutcome>
  execute(command: SubmitMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundMicroAssessmentCommand): Promise<MicroAssessmentOutcome>
  execute(command: SubmitLearningRoundCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitLearningRoundVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: SubmitLearningRoundTeachbackCommand): Promise<TeachbackOutcome>
  execute(command: PreparePaperAssessmentCommand): Promise<PaperAssessmentPreparation>
  execute(command: ConfirmPaperAssessmentCommand): Promise<PaperAssessmentOutcome> // legacy compatibility only
  execute(command: SelectReviewedPaperAssessmentCommand): Promise<{ attemptRef: string; selectionRef: string; selectedCount: 3 }>
  execute(command: ConfirmReviewedPaperAssessmentCommand): Promise<PaperAssessmentOutcome>
  execute(command: ReviewPaperAssessmentCandidateCommand): Promise<PaperAssessmentCandidateReview>
  execute(command: SubmitCorrectionCommand): Promise<CorrectionOutcome>
  execute(command: SubmitVariantPracticeCommand): Promise<VariantPracticeOutcome>
  execute(command: ExplainReasoningCommand): Promise<TeachbackOutcome>
  execute(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome>
  execute(command: SubmitTaskBoundTargetedPracticeCommand): Promise<ReinforcementCycleOutcome | ReinforcementRecheckOutcome>
  execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
  execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
  execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
  stream(command: AskLearningCommand): AsyncIterable<LearningStreamEvent>
}
```

- `task_bound_targeted_practice` 只接受学生 actor、canonical `daily-task` 与追踪上下文；调用方不得提交 lesson、chapter、knowledge point、selection business key 或阶段。核心从当前学生的强化 practice/retest task、同 learner selection、canonical plan target 与 Evidence 因果链恢复首五题、等待复测、后三题、完成收口或已完成阶段。公开结果只含固定安全题面、opaque selection/source revision 和阶段，不含 grades、答案、解析、ORM ID；后三题读取和提交都重验 schedule 的第 3—7 天窗口。中断重试继续既有 Evidence 与 Intervention 单写任务完成，不创建第二状态 owner。
- 学生 HTTP 只通过 `GET/POST /api/student/learning-answer-workspaces/targeted-practice/:taskRef` 消费该用例。两者都要求当前学生角色、canonical `daily-task`，并设置 `Cache-Control: private, no-store`；GET 只投影安全题面、阶段与 opaque 修订，POST body 严格为 `{ answers: [{ questionRef, answer }] }`，拒绝额外业务字段、重复/非法题目引用、空白答案和超过 20,000 Unicode code points 的答案。POST 只返回 `{ accepted: true }`，后续状态必须重新 GET，不向角色端返回判分、Evidence 或内部恢复结果。

- `prepare_paper_assessment` 只接受学生本人或经班级范围验证的教师，以及单个不超过 10MB 的 PDF/JPEG/PNG/WebP 私有上传引用和 SHA-256 内容哈希。原始字节不进入公开 Interface、LearningEvidence、画像、投影或 AI 网关。
- 生产 OCR 目标固定为 `http://localhost:3090/ocr`，仅当 `OCR_SERVICE_URL` 精确匹配时启用；不跟随重定向，不发送原文件名，不记录正文，识别完成或失败后删除临时原文件。任何其他目标、目录逃逸、符号链接或超限内容均失败关闭。
- OCR 结果只是 `candidateRef + text` 待确认候选；prepare/read 对学生只投影 `clarity: clear | needs_review`，不投影 OCR 小数 confidence。`paper_assessment` 安全读侧逐请求重验学生本人和课时访问，返回 attempt 的 `candidateVersion` 与该学生自己已核对的 options/answer，且只返回 QuestionSupply 的同课时已审核建议。candidate review 必须带同 attempt opaque `candidateRef`、`expectedCandidateVersion` 和 `Idempotency-Key`；它不接受题目 ID/ref/正确答案，规范化内容在 attempt JSON 内 receipt-first CAS 保存。编辑使未确认 reviewed selection 失效，任何已 claim/confirmed 确认均拒绝编辑。学生安全 selection 写侧再以 `candidateRef + suggestionRef + answer` 固定 immutable 三题；QuestionSupply 用 learner + attempt business key 持久化题面/私有判分 snapshot，PaperAssessment 仅保存 server-resolved question refs 与答案。安全确认没有 request body，内部 grader 只能按该 selection 判分并经既有微测、错题和追加式证据链写入一次权威事实；selection 或确认的同键重放/并发不得产生第二条事实。legacy `confirm_paper_assessment` 仍明确提交三道题库 `questionRef + answer`，只为兼容保留并与安全入口隔离。
- 教师 `POST /teacher/students/:studentId/lessons/:lessonId/paper-assessments` 继续接收一个既有 guard 保护的 multipart 私有临时文件，并只以现有 `head_teacher`—在籍学生校验授权；不得要求客户端传 `assetRef` 或 `classId`。`teacherScope`/actor read-review-select-confirm 是未公开的 #90 A0 内部 seam，不能作为旧 prepare 的必填输入。教师 grant → LearningAsset 暂存 → learner OCR claim 的八步链路尚未实现；在该链路落地前，不得新增 assetRef/grant/permit、删除旧 multipart 或把该 scope seam 宣称为已切流。

- `AskLearningCommand` 只暴露受信任 actor、不透明 `conversationRef`、内容、模型/知识库引用、V1 附件和 `requestId` / `idempotencyKey` / `correlationId`，并始终精确返回 `LearningOutcome`。独立的 `CoachLearningCommand` 附带 `roundRef` / `expectedRoundVersion` / `intent`，不含题目、selection、教材或知识点；非流请求可返回 `coach-action.v1`，round-aware 流请求只在 policy 允许时进入既有 Ask owner。
- `LearningOutcome` 返回统一答案、结构化来源、状态版本和关联 ID；V2 需要的消息引用与检索摘要是可选结果。公开类型不 import Nest、Express 或 Prisma。
- 生产 `LEARNING_UNIT` 仍由 `RoutedLearningUnit` 组合 Legacy Tutor 与既有学习闭环；#73 将真实 `LearningRoundHandler` 注入该组合。轮次持久化是 `LearningRound` / `LearningRoundCommandReceipt` 的追加 migration，默认 `AI_LEARNING_ROUND_ENABLED` 关闭。测试可绑定 `InMemoryLearningUnit`，未来 Module 只需依赖 `backend/src/learning-core/public/v1`。
- 轮次 `target` 是严格 sealed `goal-contract.v1` union：既有 `knowledge_point` variant 必须同时携带 lesson/course/KP/教材 stable refs；新增无-KP `teacher_task` variant 只携带 daily task、正式 publication/target refs、`student_confirmation` completionPolicy，禁止混合字段或假 KP。其对应 `learning_rounds` 三个知识目标列均为 NULL；receipt 同样保存 target kind binding。`POST /api/student/learning-rounds/:roundId/complete-teacher-task` 仅接受 `{ expectedRoundVersion }` 且必须有 `Idempotency-Key`，响应 `private, no-store`；它经 LearningRound 后只委托 Intervention 写任务。`teacher_task` 无 KP 确认恢复时，Intervention 从同一幂等键的已提交 `task_completed` receipt 重建 proof，重试仅推进 round；对外 recovery 为 `return_to_tasks`，不伪造课时。单 KP 教师任务为 `learning_closure`：仅同一 learner/task/round 的满分 `practice_submitted → teachback_submitted` 因果链通过后才由 Intervention 完成任务并保存 durable proof receipt。旧 `PATCH /daily-tasks/:id/complete` 在任何写入前拒绝受管理的 `teacher_assignment` 和 `spaced_retest` task。知识点轮次的 `goalVersion` 包含课程资格、教材修订、目录成员与知识点修订，不包含展示文案。round 开始时由 Content 内部私有 selection owner 固定三题题面与私有正确答案快照；公开 `SubmitLearningRoundMicroAssessmentCommand` 只接受 round/version/opaque selection 和按序答案，`SubmitLearningRoundTeachbackCommand` 只接受 round/version 与阐述正文。非满分时 round 固定错题绑定，round-scoped correction/variant 命令只接收 round/version/答案，既有 Correction/Variant owner 仍是错题与证据唯一 writer；变式通过后 Content owner 排除旧题并固定新三题。所有步骤先持久 claim；客户端不提交题目 identity、assessment/content/knowledge-point。
- 轮次 command 在 receipt 查询前校验 canonical 课时/知识点/round 引用、SHA-256 `expectedGoalVersion`、正整数版本和完整 `confirm_switch`；空字符串不是缺失值，指纹以固定字段规范化。失败 HTTP envelope 只可投影 canonical `{ code:'return_to_lesson', lessonRef }`；前端严格解码后有 action 时只显示“返回课时”，无 action 时才显示“重试”。
- Partial #73 在 fixed-three 微测/阐述协调外，增加了确定性 `coach-action.v1` 提议与内部 `schedule_spaced_retest` 命令。只有 active/explanation 的 `answer | hint | reteach` 能继续既有 Ask owner；开始微测、已进入 micro/correction/variant/teachback 和未知/越阶段/`start_spaced_retest` 都只返回 action、失败关闭。调度命令只接收受信 learner、课时/知识点与已接受的 micro/teachback evidence refs、追踪上下文，绝不接收 dueAt、任务状态或完成状态；Intervention 重新验证因果链，在同一事务创建/恢复唯一 `spaced_retest` task 与 `retest_scheduled` receipt。低分 correction→variant→新三题与 round SSE journal 已定义；#49 participant 仍待绑定，Issue 保持开启。
- `/student/.../messages`、`/student-v2/.../messages` 的非流式 POST 和 V1 `URL /messages/stream` 已经调用该 Interface，Controller 只转换 HTTP DTO、SSE 帧与旧响应形状。V1 round stream 先重验当前 round owner/policy/version，再以 receipt-first claim 防并发重复；安全 journal 只保存文本增量、终态、roundVersion、correlation 与幂等绑定，不保存 prompt、正确答案、私有推理或供应商元数据。
- `LearningUnit.stream` 仅输出 `text_delta | completed | failed`；round 事件可附带持久 `eventId`，不暴露 Nest、Express、Prisma 或供应商类型。`Last-Event-ID` 必须连同原幂等键续播；不存在相同收据、同键异 payload 或已变化 round 均失败关闭，绝不因此重跑模型。普通非 round SSE 仍保持“先持久化用户消息、再流式产生、最后持久化助手消息”的兼容顺序和 start 帧。
- AI Gateway 的 `ChatCompletionPort` 同时支持非流式与流式输出；V2 非流式和 V1 SSE 各自通过默认关闭的试点开关接入。Embedding 和其他模型调用仍保持兼容路径。
- `SubmitCorrectionCommand` 只公开学生、追踪上下文、不透明错题引用、答案和可选用时。正确时逐次减少累积错误次数，降为 0 后进入 `variant_practice`；未解决则返回 `retry_correction`。
- 生产订正将 `WrongQuestion` 状态、新 `WrongQuestionReview` 和 `correction_completed` 证据放在同一 Prisma 事务。证据包含题目/微测内容引用、知识点、对错、剩余错误次数、是否解决和输入指纹。
- 独立回顾从可信原题订正成功的业务本地日排第 3 和第 7 天。`reviewSchedule` 包含 `cycleId`、`firstDate`、`finalDate`、`completedThrough: 0|3|7` 及 `next: { round, dueDate, isDue } | null`。提前答对只完成下一轮，第 7 天仍欠两轮时一次答对可同时完成，明确答错后回到待订正，重新成功订正才开始新周期。未判定和陈旧请求返回冲突并保留周期。读取和打开入口无写入。
- 当前周期字段为可空追加迁移，历史行保留原订正事实，新一次成功订正可开始排期。回滚应用版本时保留新增列及已有回顾记录，避免丢失已写状态。
- 主动复盘用 `reflection: true` 提交原题答案并提供有效 `Idempotency-Key`。存在可完成的周期时携带同一 `review` 周期及进度。结果含 `reflection: { id, status, submittedAt, submittedAnswer }`，状态为 `correct`、`incorrect` 或 `pending`。待判定响应的 `isCorrect` 为 `null`，当次作答保留且周期、待订正状态和掌握事实不变。浏览题面和解析无需提交。
- 新回顾记录增加可空作答和反馈快照，历史记录的对错和时间原样读取，旧答案无记录时为空。相同请求重放同一回执及已判定反馈。回顾结果的待判定值只供历史读取，从家长已判订正和学习完成指标排除。应用回滚应保留新列和回顾记录，并使用识别待判定值的读取版本。
- `URL /student/wrong-questions/:id/review` 只是 HTTP 兼容 Adapter；不再调用 `StudentService.reviewWrongQuestion`，也不在 Controller 重复判题或计算状态。Adapter 原样公开核心 `correction.resolved`，同时保留数值型 `isMastered` 旧字段；新调用方必须使用 `resolved` 表达“本题订正已解决”，不得把任一字段解释为知识点掌握。
- 2/3 微测的 `MicroAssessmentOutcome.wrongQuestionRefs` 直接返回已创建/累积的错题引用，调用方不能通过查表推测。
- 3 题微测的题目、用户答案、判定、错误时正确答案和解析由 LearningUnit 结果直接提供；Controller 不查题库、不重新判题。`URL /student/practice/submit` 与 `URL /student/lessons/:id/micro-assessment` 共用同一命令构造和状态机，前者只映射旧响应字段。
- `ExplainReasoningCommand` 只包含学生阐述、可选追问及其回答、稳定内容/知识点引用和幂等追踪上下文；`TeachbackEvaluator` 评估概念、依据、逻辑和追问目的。默认 `TEACHBACK_AI_GATEWAY_ENABLED=false` 保持现有 `LlmService`/模型提供商处理路径；明确开启时，必须以配置的业务 alias 通过 `ChatCompletionPort`，不读取模型密钥、不拼供应商 endpoint，也不向调用方暴露供应商类型。开启后 alias 缺失、网关失败或无效模型输出均返回稳定可恢复的 `dependency_unavailable`，绝不回退 legacy，且不写入 `teachback_submitted` 伪完成证据。
- `SubmitSpacedRetestCommand` 只含学生 actor、追踪上下文、课时引用、每日任务引用和 3 道回答。核心从微测事实恢复可信周期，并通过 `retest_scheduled → teachback_submitted → practice_submitted` 链路验证同课时、同轮次、3 道不重复题与完整知识点集；调用方不提交掌握等级、时间窗或证据引用。
- 复测的 `StudyRecord`、可选错题与 `retest_submitted` 在 LearningUnit 内同事务；同一任务在事务 advisory lock 内重查，不同幂等键并发也只能提交一次。`StudyTasksDaily` 状态与 `task_completed` 仍只由 Intervention 写入；`spaced_retest` 子类任务缺失 schedule，或缺失同 cycle 的 `retest_submitted` 因果时，通用任务完成入口失败关闭。若费曼调度或任务完成依赖暂时失败，必须携带原 `Idempotency-Key` 重试；核心使用已接受事实的原时间、原周期、原评估和完整公开结果继续收口，不重评或丢失正确答案/解析；换键不会重复提交同一任务。
- 订正解决后，实现按同课时、共享知识点、排除原题、难度/题号稳定排序选择可选 `variantPractice`；无候选时返回 `repeat_micro_assessment`，不回滚已完成订正。
- `SubmitVariantPracticeCommand` 仅接受已解决原错题的同课时、共享知识点且非原题的候选。`StudyRecord`、新增/累积变式错题和 `practice_submitted` 证据同事务；正确后回到新一轮 3 题微测。

这是兼容切入点，不表示 Tutor 复杂性已经从 `StudentService` 内部迁完。SSE、错误语义和 AI Gateway 前置契约已完成 P1 验收；后续迁移状态所有权时仍须保持这些契约。

## 已激活的 WrongQuestionBook Interface（P3 读侧）

当前权威定义由 `backend/src/learning-core/public/v1/` 导出：

```ts
interface WrongQuestionBook {
  readLifecycle(query: { actorRef: string; wrongQuestionRef: string }): Promise<WrongQuestionLifecycleView>
}
```

- 只接受合法 `student:<id>`，非学生或畸形引用以稳定 `forbidden` 失败，且不得进入读取 Adapter。
- 公共条目使用 `wrongQuestionRef` / `questionRef`、教材展示字段、作答内容、`wrongCount` / `resolved` 与 ISO 时间；不暴露 Prisma ID、表名或 `isMastered` 字段名。
- 旧数值型 `isMastered` 不进入根 `backend/src/learning-core/public/v1`；学生 HTTP Adapter 通过角色端内部的私有兼容 Reader 回填原值。它不能覆盖 canonical `resolved`，未来业务 Module 也无法从该 Interface 依赖旧掌握位。
- 生产由 `PrismaWrongQuestionBookReader` 通过显式窄 Store 批量拼装错题、题目、学科、章节与知识点，测试使用 In-memory Reader；两者都经同一 Handler。Handler 拒绝非安全整数引用和畸形条目，未知读依赖异常统一为 `dependency_unavailable`。`StudentService.getWrongQuestions` 已删除。
- `GET /student/wrong-questions` 路由和旧 JSON 字段保持兼容；角色 Controller 只 import 根 `backend/src/learning-core/public/v1`。家长和教师未来读取聚合投影，不通过该 Interface 获得学生原始答案。
- Stage A 的 lifecycle 安全读只返回 stable `wrongQuestionRef` / `questionRef`、正式 `contentRefs`、正式 `knowledgePointRefs`、`pending|resolved`、版本与安全展示字段；不返回答案、原始 content hash、题目数字 ID 或写入 token。其 `sourceVersion` 必须同时绑定 lifecycle 自身版本、已审核或已停用题目的 `reviewVersion` / `contentHash`、正式课时归属和完整题目→知识点关联；其中任一权威来源缺失或变化均失败关闭或使旧 fence 失效。已停用题仅供历史读取，action 固定 `none` 且 writer 拒绝新的订正。此为 `Related to #78` 的 A0，尚未创建 round、assessment 或知识点掌握闭环。

该切片只迁移错题本读侧；订正、变式练习继续由 LearningUnit 拥有。旧手工 `POST /student/wrong-questions/:id/master` 由学生角色私有兼容 Adapter 保留。它在一次更新中校验本人和错题有效状态，仅写旧 `isMastered` / `masteredAt`。错题不存在、属于其他学生或已因结构修订退役时，返回既有的 404，退役题也不进入旧掌握投影。`wrongCount` 与 canonical `resolved` 继续由原流程维护。错题 AI 分析由学生角色私有深 Module 承担，其 Gateway/兼容边界见 P1-G。

## 已激活的 LearnerCourseJourney Interface（课程旅程读侧）

当前权威定义由 `backend/src/learning-core/public/v1/` 导出：

```ts
interface LearnerCourseJourney {
  read(query: { view: 'courses'; actorRef: string }): Promise<LearnerCoursesResult>
  read(query: { view: 'course'; actorRef: string; courseRef: string }): Promise<LearnerCourseResult>
  read(query: { view: 'lesson'; actorRef: string; lessonRef: string }): Promise<LearnerLessonResult>
}
```

- 对外只有一个 `read` 行为，用 `view` 区分课程列表、课程详情和课时详情。当前只接受合法安全整数 `student:<id>`；非学生、畸形 actor 或畸形目标引用在进入 Reader 前失败。
- 公共结果只使用 `courseRef`、可选的 `projectRef`、`unitRef` / `lessonRef`、布尔值、分钟数、日期和 canonical ISO 时间；不暴露 Prisma Model、数字主键、`duration: "15min"` 或数字型 `isFree`。`projectRef` 缺席表示全员可读的教材课程，而非伪造项目归属。
- 生产 `PrismaLearnerCourseJourneyReader` 内部统一本人直接项目和活跃班级项目授权；另将“已发布且有 `defaultKnowledgeBaseId`”的正式教材课程作为全体学生可读范围，并以其默认教材作为轮次只读 RAG scope。项目专属且未绑定教材的课程仍须项目授权。Reader 拼装目录、进度、内容与跨章导航；测试使用 In-memory Reader。缺失与越权详情都映射为 `not_found`，未知读依赖异常收敛为 `dependency_unavailable`。
- `GET /student/learning-entry`、`URL /student/learning-courses`、`URL /student/learning-courses/:courseRef` 与 `URL /student/learning-lessons/:lessonRef` 是学生自主学习的 canonical HTTP 边界，只接受 `activeRole=student` 和稳定引用，并白名单输出安全 DTO。课程浏览固定以服务端进度时间、课程引用排序，续页 cursor 绑定学生、筛选、首屏 `asOf` 和 `browseVersion`；它只检测版本变化，不宣称跨请求的数据库快照。`GET /student/courses`、`URL /student/courses/:id` 和 `URL /student/lessons/:id` 仍是兼容 Adapter：把稳定引用转回数字 ID，把分钟转回 `"Nmin"`，把布尔 `isFree` 转回 `0 | 1`；兼容课时详情另携带服务端授权的 `lessonRef`，仅供跳转 V1 学习教练后再次预览校验，前端不得由数字路由 ID 组装它。未删除，待旧调用观察后另票退役。
- 这一 Interface 目前不向家长或教师开放学生原始课时内容；三端后续复用必须在角色授权与字段裁剪之后进行，不能绕过 LearningAccess/LearningProjection 边界。

## 已激活的 LearnerCourseProgress Interface（课时完成写侧）

当前权威定义由 `backend/src/learning-core/public/v1/` 导出：

```ts
interface LearnerCourseProgress {
  complete(command: {
    actor: ActorContext
    context: CommandContext
    lessonRef: string
    durationMinutes: number
  }): Promise<LearnerCourseProgressOutcome>
}
```

- 对外只有一个 `complete` 行为；只接受受信任的合法 `student:<id>`、规范 `lesson:<id>`、正整数分钟和 canonical 追踪上下文。公共命令不接受 `courseRef` / `courseId`，防止调用方伪造课时所属课程。
- 生产 Processor 从课时反查激活课程，内部统一本人直接项目与活跃班级项目授权；缺失、越权或非课时目标统一 `not_found`，不暴露存在性。
- 同一学生/课时在 Prisma 事务内获取 advisory lock；`StudyRecord` 新建或更新、`lesson_completed` 学习证据和 `learning-evidence.recorded.v1` Outbox 同事务提交。证据失败、幂等冲突或结果不可解释时不保留半成品记录。
- 幂等指纹只由学生、课时和学习时长组成；同键同输入可使用新 request/correlation/重试时间重放原结果，不二次进事务；同键不同业务输入返回 `idempotency_conflict`。
- 结果使用 `learnerRef` / `courseRef` / `lessonRef`、`created | updated`、进度、可选 `nextLessonRef`、标准时间与 `evidenceRefs`。Handler 对不可能的零课时进度、非安全引用或空证据失败关闭。
- `POST /student/learning-lessons/:lessonRef/complete` 是学生自主学习的 canonical HTTP 边界：严格只接受 `{ schemaVersion: 1 }`，由服务端当前过渡 policy 固定计入 15 分钟，不接受客户端课程或时长，且不向客户端暴露证据字段。它保留核心原有幂等/授权/事务语义；未来的 source-version 语义需随核心命令一并演进，不能在 Adapter 臆造。`POST /student/study-records` 仍是旧 HTTP Adapter：将数字 `lessonId` 转为稳定引用，将结果转回原 `message` / `existing` / `progress` / `nextLessonId` 形状，不向旧客户端暴露证据字段。`StudentService.createStudyRecord` 与其进度计算已删除。

## 已激活的 Intervention Interface（P2-C/P5）

### ParentTaskSummary v1

- 根 `backend/src/learning-core/public/v1` 导出 `PARENT_TASK_SUMMARY`、`ParentTaskSummary` 与 Intervention 的三个只读 Port（reminder、当前任务、calendar）。公开列表只返回 `safeTitle`、`lastReminderAt` 与 `{ kind: 'parent_task_summary', ref }`；详情额外只返回 canonical taskType/status/plannedAt/dueAt。任何 raw taskRef、reminder parentId、message/reply、标题和描述均不属于 DTO、URL 或 cursor。
- `GET /parent/children/:childId/learning-calendar?month=YYYY-MM` 只接受 `month` 这一个 query key，返回 `{ days: [{ localDate, planned, completed, pending, skipped }], calendarScope }`；日期路由只接受 `calendarScope` 与可选 opaque cursor，固定 50 条 keyset。两路成功或失败均 `Cache-Control: private, no-store`，不含 taskRef、destination、标题说明或写入参数；scope/cursor 绑定 revision 与服务器固化 `throughLocalDate`，过期、revision 或可用日变化返回稳定错误并要求重读月摘要。
- `GET /parent/task-summary-children` 以同一 capability 返回可选择的授权孩子；`GET /parent/children/:childId/task-summaries?cursor=` 与 `GET /parent/children/:childId/task-summaries/destinations/:destinationRef` 都要求可信 `activeRole=parent`。handler 的 deny 为 `not_found:404`，失效/篡改 token 为 `invalid_command:400`，授权或 source/task 完整性故障为 `dependency_unavailable:503`；guard 前 401/403 仍沿既有非 LearningCore envelope。
- destination/cursor 是 actor/role/learner/view 绑定的 AES-GCM token。列表固定 20 条，以首次 `asOf` 和 `sentAt DESC,dailyTaskId DESC` tuple keyset 翻页；详情先验证 reminder source，再读取 task。`StudyTasksDaily.taskDate` 是 plannedAt，teacher_assignment 仅在 publication scheduledFor 一致时给 dueAt，其他任务 dueAt 为 null。

当前权威定义同样由 `backend/src/learning-core/public/v1/` 导出：

```ts
interface Intervention {
  dispatch(command: CompleteTaskCommand): Promise<TaskCompletionOutcome>
  dispatch(command: AssignTaskCommand): Promise<TeacherTaskPublication>
  progress(query: TeacherTaskWorklistQuery): Promise<TeacherTaskWorklistProgress>
}
```

- `complete_task` 由受信任学生 actor、追踪上下文和不透明 `daily-task:<id>` 调用；教师 `assign` 只接受授权班级与其受信任学生稳定引用。调用方不接触 Prisma Model 或学习事实写入 Interface。
- Intervention 内部校验任务归属和可完成状态，把 `StudyTasksDaily.status` / `completedAt` 与 `task_completed` 事实放在同一 Prisma 事务；教师批次为每名目标学生创建同一状态机下的独立任务与 `teacher_task_assigned` 事实。
- 相同幂等键和相同任务返回原结果；同一幂等键改投另一任务返回 `idempotency_conflict`；同一任务用新请求重试也只保留一条完成事实。
- 证据写入失败时任务状态回滚。`not_found` / `forbidden` / `invalid_command` / `invalid_state` / `idempotency_conflict` / `dependency_unavailable` 在 HTTP Adapter 映射为稳定状态码和 `errorCode`。
- 学生旧路由仍返回 `{ message: '任务已完成', taskId, completedAt }`，不向客户端暴露 `evidenceRefs`。未来 Module 可直接注入 `INTERVENTION`，不调用学生 Controller。
- `progress({ view: 'teacher_task_worklist' })` 对授权班级后端权威聚合每批次的完成率、未完成学生稳定引用和已完成任务的效果证据引用；教师任务反馈只在任务完成后可写入。`parent_support` 不属于本票的教师干预闭环。
- `materialize_plan_item`（ADR-0009）是 LearningPlan 专用窄命令：只接收核心已验证的 `learnerRef`、`planSourceRef`、任务类型/标题/排期快照与幂等上下文，在同一原始 Prisma 事务创建（或幂等复用）正式 `StudyTasksDaily`、`plan_item_committed` 证据和对应 Outbox。该事实以 `plan_item` 来源引用 `plan-item:<id>` 或 `family-agreement:<id>`，结果带正式 `taskRef` / `taskType`，并固定以任务 `createdAt` 为发生时间；因此同一业务快照使用新的请求、关联或发生时间重试仍返回原任务且不追加事实/Outbox。它表示学生承诺计划行动而非教师布置或任务完成；排序、优先级与家庭约定规则不进入 Intervention。角色 Controller 不得直接调用该命令。

## 已激活的 LearningPlan Interface（P6）

当前权威定义由 `backend/src/learning-core/public/v1/` 导出：

```ts
interface LearningPlan {
  read(query: LearnerTodayPlanQuery): Promise<LearnerTodayPlanProjection>
  read(query: GuardianActionCandidatesQuery): Promise<GuardianActionCandidatesProjection>
  read(query: LearnerFamilyAgreementsQuery): Promise<LearnerFamilyAgreementsProjection>
  read(query: GuardianFamilyAgreementsQuery): Promise<GuardianFamilyAgreementsProjection>
  dispatch(command: CommitPlanItemCommand): Promise<CommitPlanItemOutcome>
  dispatch(command: ProposeFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
  dispatch(command: RespondFamilyAgreementCommand): Promise<FamilyAgreementOutcome>
}
```

既有根 `LEARNING_CALENDAR_POLICY` 的 `LearningCalendarPolicy` 保持 `scope()`、`localDate()` 与 `range({ startDate, endDate })` 的输入和 DTO 不变。`month({ yearMonth })` 由同一 owner 返回严格 Gregorian 自然月的完整有序 `localDates`、`localStart` / `localEnd` 和半开 UTC 边界，供 Activity 月历使用，消费者不得自行计算月底或日期序列。`normalizeClosedPeriod({ selector })`：`week(anchorDate)` 归一化为 ISO 周一至周日，`month(yearMonth)` 归一化为严格 Gregorian 自然月，`range(startDate,endDate)` 复用原有含首含尾范围；三者均返回 `{ type, timezone, timezoneSource: 'system_default', localStart, localEnd, periodStart, periodEnd, localDayCount, policyVersion }`。`periodStart` / `periodEnd` 是各自本地零点（结束取下一本地日）的 UTC ISO instant，故 DST 可为 23 或 25 小时。只有内部受信任服务器 `CalendarClock` 判定 `periodEnd <= now` 才返回；调用方不能传入时间或时区。生产固定 `IANA 时区 Asia/Shanghai`；内部算法可验证显式 IANA 时区。非法 selector/日期/月、反向范围或未关闭周期统一为 `invalid_command`，时钟缺失或非法值失败关闭为 `dependency_unavailable`，不得回退机器时区、UTC、浏览器或调用方时间。

- `guardian_family_agreements` 是只读家长契约：`proposed`/`confirmed` 始终可查；`rejected`/`invalidated` 按 `asOf` 的 `IANA 时区 Asia/Shanghai` 本地日保留含当天最近 90 日。`effectiveStatusAt` 对 proposed 为 `proposedAt`，其余终态为权威 `statusChangedAt`；终态缺该时间、快照/签名密钥/迁移不可用均失败关闭。授权 allow 必须返回并由用例采用 canonical `parentRef + learnerRef`；首页在同一个 REPEATABLE READ 中取得 PostgreSQL transaction timestamp、投影并写入 module-private TTL snapshot，续页在一个 REPEATABLE READ 原子读取 snapshot+items 并核对期望页长。快照列是 Prisma UTC-naive `timestamp(3)`，janitor 以 PostgreSQL `transaction_timestamp() AT TIME ZONE 'UTC'` 比较，绝不使用应用机或上海墙钟；cursor 仅签名 `{ snapshotRef, position }`；TTL 默认 15 分钟、配置只能缩短，过期、越界、篡改、跨家长/孩子复用或撤权均不回退动态分页。

- migration `20260828020000_add_guardian_family_agreement_page_snapshots` 只新增私有 snapshot 与 item 表、索引和约束。发布必须先执行 migration，再部署读取代码并配置至少 32 字节的 `GUARDIAN_FAMILY_AGREEMENT_CURSOR_SECRET`；`GUARDIAN_FAMILY_AGREEMENT_READ_ENABLED=false` 是只关闭 #65 家长读取 surface 的窄回滚开关，关闭时 HTTP 失败关闭且不触达 LearningPlan，不影响既有 #19 家庭约定写路径；janitor 继续以 PostgreSQL `transaction_timestamp()` 清理。回滚顺序是先关读取、至少保留 janitor 至最大 TTL 加观察期、另票以纯新增 migration 删表，不能手工 drop snapshot 表，因为旧 cursor 应按到期失败关闭而非回退动态分页。

- LearningPlan 拥有「今天先做什么」的完整决策：候选归一化（教师任务/复测到期/薄弱巩固/课程下一课）、固定六层优先级、学生本地日期（首期固定 `IANA 时区 Asia/Shanghai`，无个人时区）、当日计划版本（`LearningPlanVersion` + `LearningPlanItem`，`changeReason` 记录重排原因）与家庭约定生命周期（`FamilyAgreement`，乐观并发由 `stateVersion` 守卫）。
- `learner_today_plan` 至多 1 条 `mainItem`，其余为 `optionalItems`；每条计划项携带稳定 `itemRef`、来源类型、优先级层级/原因和领域 `action`（`enter_task` 已物化任务 / `commit_plan_item` 待学生承诺）。`action.target` 必须为 `teacher_task(taskRef)`、`spaced_retest(taskRef, cycleRef, lessonRef)`、`course_lesson(lessonRef)` 或 canonical `reinforcement_practice(lessonRef, chapterRef, knowledgePointRef)`；`action`、计划项和家庭约定快照均不包含 Vue 路由或 HTTP 细节。存量含三个 `questionRefs` 的 reinforcement JSON 只归一为 retired，不能再提交或恢复题目。前端只能在边缘映射这些领域引用；无权威 target 必须失败关闭。课程课时完成仅在 CTA 显式携带的 `taskRef` 上经 Intervention 完成；复测走既有 spaced-retest 命令，其任务完成仍由 LearningUnit 委托 Intervention。
- 计划项不是任务。普通 `commit_plan_item` 与家庭约定 `confirm` / `reschedule` 通过 Intervention `materialize_plan_item` 窄命令物化正式任务；canonical reinforcement target 以 `plan-item:<id>` 作为 selection business key 调用 `LearningUnit.start_reinforcement_cycle`，由该周期经 Intervention 创建或重放唯一的五题初始任务，LearningPlan 不得再物化第二项任务。强化 target 目前不能进入家庭约定排期，固定以 `dependency_unavailable` 失败关闭，避免以 agreement 再造第二任务。任务完成仍只由 `Intervention.complete_task` 写状态。`task_completed` 事件经 `LearningEvents` 提交后订阅触发当日 replan（主项完成或更高优先级候选出现时版本递增）。
- 并发安全：同一学生的 replan 在 Prisma 事务内以 `pg_advisory_xact_lock(20260826, learnerId)` 串行；家庭约定提议在 learner 事务锁和 `status='proposed'` 的 `(learnerId,candidateKey)` 部分唯一索引下收敛。每个约定幂等键被独立映射到指纹和 agreement：同键不同输入冲突；丢响应换键仍复用同一进行中候选；约定终态后可再次提议。
- 授权边界：学生只能读/写本人计划与约定；家长 `guardian_action_candidates`/`propose_family_agreement` 必须先经 LearningAccess 证明已确认绑定，越权统一 `forbidden`，不暴露关系细节。教师端本票不暴露计划路由。
- 家庭约定时间语义（支撑 #65 家长只读状态追踪）：`proposedAt` 为提议成功写入的服务端时间，初始状态 `proposed`；`statusChangedAt` 只在状态实际离开 `proposed`（进入 confirmed/rejected/invalidated）时写入服务端业务时间，初始为 null；`confirmedAt` 与 `confirmedFor` 仅 confirmed 有值，改期保留最初 `proposedFor` 与最终 `confirmedFor`。同键重放、并发状态收敛和纯读取不得改变 `proposedAt`/`statusChangedAt` 或其他既有状态事实；客户端不得自行推断这些时间。
- 持久化为纯新增四张表（migration `20260826190000_add_learning_plan`），不改既有表；回滚等价于 drop 四表并回退代码，旧 `URL /student/daily-tasks` 兼容入口不受影响。

## P1-C V2 Chat Gateway 试点契约

- `STUDENT_V2_AI_GATEWAY_ENABLED` 默认是 `false`。关闭时，V2 模型可用性、直连和 fallback 行为保持原兼容语义。
- 开启时，`AI_GATEWAY_MODEL_ALIASES` 必须用 JSON 把现有 `provider:modelCode` 映射为网关业务 alias；V2 只把 `isActive + allowStudentSelect + alias 存在` 的模型视为可执行，不读取 `encryptedApiKey`，也不依赖旧供应商连通性状态。
- HTTP Adapter 只发送 `model` alias、`messages`、生成参数和独立网关鉴权；Port 请求类型不接受供应商 Key、URL 或 provider 路由字段。
- 请求一旦由 Gateway 接管，fallback 只允许发生在网关配置的 alias 链内；业务服务不会静默调用国内直连路径。整体回滚方式是关闭试点开关。
- `model_not_available`、`upstream_timeout`、`upstream_rejected`、`upstream_unavailable` 等网关错误在 Chat Seam 保持稳定 code。V2 当前仍按原契约原子保存一问一答，并向学生返回通用“暂时不可用”说明，不泄露网关或供应商细节。
- 本试点不改变 V1 SSE、Embedding、AI Models 管理、数据库 Schema 或生产流量；实际启用还需要网关 URL、独立鉴权和 alias 配置的发布审批。

## P1-D V1 SSE LearningUnit 契约

- `STUDENT_V1_SSE_AI_GATEWAY_ENABLED` 默认是 `false`。关闭时保留 V1 现有模型选择、流式调用和回退语义；开启时用同一 `AI_GATEWAY_MODEL_ALIASES` 解析业务 alias。
- 开启后，V1 SSE 仅读取模型的 `provider` / `modelCode` / `maxTokensLimit` 与业务启用状态，不读取 `encryptedApiKey`；流式失败可在同一 Gateway alias 上做非流式回退，但不得改走国内供应商直连。
- 普通对外 SSE 仍为 `event: start` → 零个或多个 `data: {"t":...}` → `event: done`。round-aware SSE 不输出非持久 start；每个 text/done/error 帧带持久 `id:`，业务失败后不再输出 done。
- `completed` 事件只在助手消息与会话计数已持久化后发出；来源字段、附件命令映射、路由和 SSE 帧形状保持 V1 兼容。
- round-aware SSE 使用 additive `LearningRoundStreamAttempt` 与 `LearningRoundStreamJournal`；attempt 固化 `student-v1:<sessionId>` conversation ref、session FK 和 `replayable | invalidated` 状态，journal 必须以 attempt FK 写入。单会话软删先在同一 Prisma transaction 标记 receipt invalidated，live claim 同时转为 failed，之后 replay/append/settle 失败关闭；普通 V1 SSE 兼容路径不依赖该 journal。clearAll 的物理 journal/attempt participant 尚未接入，遇到绑定流记录时在删除消息前稳定 409，避免半删与孤儿。

## P1-E Embedding Gateway 契约

- 业务侧只通过内部 `EmbeddingPort.embed({ modelAlias, texts, dimension, textType })` 请求向量；该 Interface 不接受 provider、endpoint、API Key 或 SDK 参数。
- Gateway `POST /v1/embeddings` 只接受业务 alias、文本数组、期望维度和 `query | document` 用途；它以配置的真实模型、endpoint、凭据和固定维度请求上游，并返回标准 `{ data: [{ index, embedding }] }`。客户端传来的 `apiKey` / `providerKey` 不会向上游透传。
- 默认 `EMBEDDING_PROVIDER=dashscope` 不变。只有显式配置 `EMBEDDING_PROVIDER=gateway`、`AI_GATEWAY_EMBEDDING_ALIAS` 且 Gateway 已部署对应 alias 时，教材向量化才走 Gateway；本地 Ollama 与 lexical 仍是各自明确的本地模式。
- Gateway alias 不可用、固定维度不匹配、上游超时/拒绝/不可用均返回稳定错误；切流失败以 `EMBEDDING_PROVIDER` 回到已验证的前一模式，不在业务 Module 增加提供商分支。

## P1-F Courses Admin AI Gateway 契约

- `CoursesAdminService` 的课程方案、课时 V1/V2、练习重生成与模板生成只调用私有 `CourseGenerationAiService.completeJson(...)`；业务流程不解密 Key、不拼供应商 endpoint，也不发起 provider `fetch`。
- `COURSES_ADMIN_AI_GATEWAY_ENABLED=false` 为默认值。启用后复用 `AI_GATEWAY_MODEL_ALIASES`，已映射的 `provider:modelCode` 只将业务 alias、提示词和生成参数交给 `ChatCompletionPort`，不读取该模型的 `encryptedApiKey`。
- 未配置 alias 的存量模型暂由调用器内部 `AdapterRegistry` 兼容路径处理，使单个 alias 可以灰度切入而不改变课程生成 HTTP 契约。该兼容路径不得回流到课程业务 Service，也不得再新增第二个直接调用循环。
- 回滚只需关闭该开关或移除对应 alias；网关路径失败会尝试同一排序中的下一模型，未显式映射的模型才可使用兼容路径。

## P1-G Student V1 Wrong-question Analysis Gateway 契约

- `POST /student/wrong-questions/:id/ai-analysis` 的 Controller 只将路由参数、认证学生与 HTTP DTO 交给私有 `StudentWrongQuestionAiAnalysisService.analyze(...)`；服务先以 `id + userId` 查询，越权或不存在均返回既有 not-found 语义，不得读取他人的错题或模型配置。
- `STUDENT_WRONG_QUESTION_AI_GATEWAY_ENABLED=false` 为默认值。开启且 `AI_GATEWAY_MODEL_ALIASES` 含该 `provider:modelCode` 时，分析服务只通过 `ChatCompletionPort` 传业务 alias、提示词和生成参数；此路径不读取 `encryptedApiKey`，不拼 provider endpoint，也不直接发起 provider `fetch`。
- 未映射的存量模型暂由该深 Module 内唯一的 `AdapterRegistry` 兼容路径处理，保留既有 `{ analysis }` 响应和“模型未配置 / API 错误”提示；兼容逻辑不得回流到 `StudentService` 或 Controller。
- 回滚只需关闭开关或移除 alias。Gateway 配置与模型凭据完成迁移、并经灰度验证后，才可另票删除兼容路径。
- 上传错题是该兼容窗之外的失败关闭路径：`POST /student/wrong-question-uploads` 仅允许已启用 `openai`（GPT）或 `moonshot`（Kimi）模型经同一 alias 路由发送标准 `text + image_url` 多模态消息；它不读取 `encryptedApiKey`、不直连 provider、也不调用 OCR。没有 alias、模型不是 GPT/Kimi 或模型返回非完整五题卡时统一失败，临时原图随请求结束删除。

## P2-G Student V1 Chat-session 生命周期契约

- `GET/POST/PATCH/DELETE /student/chat-sessions`、`PUT /student/chat-sessions/:id/model` 与消息列表均只把认证学生、路由参数和 DTO 交给私有 `StudentChatSessionService`；Controller 不直接读写 Prisma、不重算知识库/模型规则。
- 生命周期服务拥有会话归属、学生可选模型、可访问且激活的知识库过滤，以及“已有消息不得原地切换知识库”的规则。首次消息与空会话切库的竞争继续通过 `id + userId + totalMessages + selectedKbIds` 的条件更新失败关闭。
- HTTP 返回、V1 单会话软删除、V1 全部清空语义和 `KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION` 错误码保持不变。LearningRuntime 为兼容现有 `LegacyV1Tutor`，暂只经 `StudentService.getMessages` 薄转发访问读取，不把会话生命周期逻辑带回大 Service。

## P2-F Document Import 生命周期契约

- `DocumentImportService.run(documentId, standard | automatic | ocr)` 是知识库文档进入解析链的唯一协调入口；普通上传、ZIP、预览确认、单文档重解析、手动 OCR 与替换文件均复用它，Controller/CRUD Service 不再自行决定 Parser 与 OCR 的串联。
- `standard` 只走格式解析；`automatic` 先走格式解析，仅当 PDF 的 `totalChunks=0` 或 `qualityStatus=3` 时尝试 OCR；`ocr` 是人工明确触发的 OCR 路径。OCR 仍只负责远程识别与它原有的原子产物替换，不被拆成独立微服务。
- 同一进程内同一文档的并发导入请求复用同一个执行结果；每次结束后由协调器统一回写 KnowledgeBase 的 `totalChunks` / `parseStatus`。Parser/OCR 本身保留可重复执行的清理/原子替换语义，因此可从 `KnowledgeDocument` 的持久状态由既有重解析/OCR端点恢复。
- 上传后的后台执行仍是进程内 best-effort，不宣称为持久队列；若进程在后台执行前或中途退出，应以文档状态和显式重试恢复，而不是将其误认为已完成的异步任务。

## DocumentVersioning 管理读侧契约：`URL /api/knowledge-admin`

`KnowledgeDocument` 仍是 legacy 兼容根。B1 新增版本私有表和 `DocumentVersioning` 生命周期能力：同一 `(documentId, idempotencyKey)` 仅可重放相同 canonical input fingerprint；`building → ready | failed`、失败标记、attempt token 与 `stateVersion` 都经预期版本 CAS 失败关闭。`ready` document version、其 source/artifact 和 ready retrieval generation/vector 不可原地修改或删除；root current 与 retrieval current 分别由同根复合外键保护的 pointer 派生。generation 固化 `documentKind`、`retrievalMode` 以及适用的 model alias/dimension 策略快照，不能从文件名或进程配置推断。

B1 历史迁移只 expand；`audit-document-version-backfill.ts` 继续强制 policy manifest，并且始终只允许 `--dry-run`。#128 已提供默认关闭的在线写切换；旧教材 generation 1 使用 ADR-0016 的独立内部 apply 入口，不新增写 HTTP，也不允许 Controller 或脚本直接设置 `ready`/root current pointer。

以下 API 都要求全局 `knowledge_base:view`，并在读取版本表前按 actor 对目标 logical document 所属知识库重新执行资源级授权；`admin_super` 可管理全部知识库，其余 actor 必须持有目标知识库的 user/role `view|edit|manage|audit` grant，续页逐次复核。Controller 仅做认证 actor、参数/DTO 与 HTTP 适配；不返回正文、source object/path、向量、Parser/Store/Prisma 细节或自动匹配结果。

| 方法 | 路径 | 输入 | 返回与边界 |
|---|---|---|---|
| GET | `URL /knowledge-admin/documents/:documentId/versions?cursor=&limit=` | 正整数 document ID；`limit` 1–100，默认 20 | `VersionPageDto { items, nextCursor }`；generation DESC、versionRef DESC。条目仅含 stable `versionRef`、generation/status、标题/文件名/media type/大小、source/structure hash 摘要、时间与 artifact 完整度计数。 |
| GET | `URL /knowledge-admin/documents/:documentId/versions/:versionRef/outline?cursor=&limit=` | 同上；`versionRef` 必须是 `document-version:<documentId>:<generation>` | `VersionOutlinePageDto`；chapterNo、sortOrder、outlineRef ASC。仅返回 outline/section stable ref、标题、页码、排序、hash 摘要和完整度。 |
| GET | `URL /knowledge-admin/documents/:documentId/versions/compare?leftVersionRef=&rightVersionRef=` | 同一 logical document 的两个不同 version ref | 仅两个 `ready` generation 可比较，返回标题、页/排序/hash/完整度的摘要差异；不返回正文或自动匹配结果。 |

stable ref 固定为 `document-version:<documentId>:<generation>`、`document-outline-version:<versionRef>:<chapterNo>`、`document-section-version:<outlineRef>:<sectionNo>`，不得以数字内部主键作为长期身份。分页 cursor 是绑定 actor/document/(version)/view/sort/limit/last key 的 HMAC opaque token，续页重新读取；签名配置或底层读取不可用为 `503`。畸形 ID/ref/cursor/limit 为 `400`，不存在 document/version 为 `404`，cross-document ref、非 ready compare 或不合法版本数据为 `409`。

`GET /knowledge-admin/documents/:documentId/content` 仍是管理员复核当前版本正文的既有入口。除全局 `knowledge_base:view` 外，它在读取 ready generation 的私有 blocks、contents 或 chunks 前，复用同一目标知识库资源授权；全局权限不构成跨知识库正文读取资格。没有目标知识库 user/role `view|edit|manage|audit` grant 时返回 `403`，版本不完整返回既有 `409`，不得退回 legacy 内容表。

原书文件 `GET documents/:docId/file` 同样要求请求身份及目标知识库 grant，复用文档版本读取授权；版本化内容、文件及版本列表/目录/比较均传递JWT的activeRole，核验当前数据库角色归属，角色grant及admin_super例外只使用当前角色，不合并可切换角色。直接用户grant仍须具有有效当前角色和入口权限。检查在打开不可变来源或历史文件之前执行。有效授权的历史文件仍按原路径返回。已ready原件的读取不依赖版本化写入开关，仍必须校验同一权限和不可变来源。

V18 local-v3 的该响应增加可选 `structuredTextbook`，其 schema 为 `xiangyang.structured-textbook-rag/v3`，与同一 ready generation 的 `contents` 一起提供章节、知识点、题卡、课时模块、来源跨度和已验证图片。`plainText` 使用按物理页合并的原页文本，不以 RAG 摘要替代整册来源；缺原页失败关闭。v2/legacy 响应保持。题卡 `originalText` 和 content 始终保留完整跨度原文；`displayMode=original_text` 时页面采用完整原文兜底，结构化分问仍在 JSON 中保留。覆盖比较仅允许换行位置因分问排版改变，不删除填空空格等水平空白。教材定义、带来源跨度的分问及原解均从已核对跨度重建文本，避免保存输入片段的空白失真。图的 `ownerQuestionRefs`、`solutionOwnerQuestionRefs`、`knowledgePointRefs` 分别与题干、原解、知识点文章的 figureRefs 双向一致；`sourceDeclaredKnowledgePointRefs` 仅保存更宽泛的来源关联，不授权文章显示。题卡导出使用 `xiangyang.textbook-question-card/export-v3`：包含本题、所需配图及完整前置题卡闭包；前置题卡不带其原解。本题教材原解独立保留，仍非评分答案键。所有内容沿用知识库授权，AI 待核状态不表示人工通过或 AI 教练取题资格；没有新增学生题库、评分或审核接口。

`PUT /knowledge-admin/documents/:documentId/content` 仅维护无 ready generation 的 legacy 文档。已发布版本根固定返回 `409 versioned_document_content_immutable`，管理端不得显示旧文本编辑入口；教材正文修改必须经审核导入创建下一 immutable generation，不能向 legacy 内容、chunk 或向量表写出一个读取不到的副本。

### 默认关闭的创建入口切换

DOCUMENT_VERSIONING_WRITE_CUTOVER 只有精确 enabled 才打开；缺失、空或非法值均保持 legacy。enabled 时 POST /knowledge-admin/:kbId/documents 返回既有 201 { total, docs, duplicates?, message? }，新 root 固定 chunkStatus:0,totalChunks:0，不返回 version/source ref 或声称 ready。confirm 仅在 receipt-bound promote 成功后返回既有固定 201 payload，embedStatus:0 不表示 retrieval ready。ZIP 结构合法时返回 201 { total, docs, members }，members 按 archive position 原序且逐项为 accepted/duplicate/failed；仅全部成员因稳定 identity conflict 无法受理时返回 409。异 fingerprint、lease、attempt 或 pointer CAS conflict 均为 409；不安全 source/preview 和 archive 输入为 400，未授权为 403。

enabled 版本化 root 的 opaque immutable object ref 不属于文件系统路径，文件读取不可直接传给 sendFile。versioned root delete 在任何 source cleanup 前稳定返回 409 versioned_document_delete_not_supported；完整删除生命周期不在本票。

receipt-bound worker 在私有产物写入后中断且租约到期时，不得直接续写原 generation：服务把该 generation 固化为 `failed(receipt_lease_expired)` 供审计，将同一 receipt 原子重开为 `accepted`，并以重开后的 receipt state 派生新的幂等键/ generation。旧 ready 指针保持不变；同一回执的重放只会继续这个新 generation，避免稳定 artifact ref 的重复写入。

### 受控 generation-1 回填

`apply-document-version-backfill.ts` 不是 HTTP/API 契约，默认关闭。执行时必须同时提供原 policy、原 dry-run report、audit run ref、备份引用、批准候选数与失败数，并显式设置 `DOCUMENT_VERSIONING_CUTOVER_ENABLED=true`；任一缺失或 drift 失败关闭。

- source 只从 `DOCUMENT_VERSION_BACKFILL_SOURCE_ROOT` 读取并复制到私有 staging，必须匹配审计 hash/size，原文件不移动、不删除；
- legacy artifact 在 repeatable-read 快照中重新计算完整 digest，再转换成 generation stable refs；
- `FAILED` block 默认拒绝；只有未展示、未进入 RAG、类型为 `noise` 且未被 chunk 引用的 block 才可被确定性排除，新 root quality 仅从保留 block 派生；
- apply 只调用 `begin` / `inspectBuild` / `resumeBuilding` / `writeArtifacts` / `promoteDocument`，中断重放仍复用 generation 1；
- audit run/item 记录备份引用、artifact manifest、ready version 或失败码；公开输出只含 documentId、versionRef 和状态，不含文件路径或正文；
- 八年级整本书 bootstrap 只接受两个同知识库的 ready version，所有 Lesson 必须经 `CourseContentScopeBinding` 固定 outline/section；全部绑定成功前课程保持 draft。无 section 的总复习范围绑定 outline。该 bootstrap 不自动创建 `KnowledgePoint`。

## #108 Courses Admin 正式内容绑定契约

以下 `URL /api/courses-admin` 路由沿用管理权限；写请求必须同时携带 `Idempotency-Key`、`X-Request-Id` 与 `X-Correlation-Id`，唯一例外是下述受控的八年级数学建课命令：它只允许同时拥有 `course:edit` 与 `knowledge_base:view` 的管理会话调用，并以知识库、课程名与每课固定 binding 的持久化唯一性安全复用。Controller 只做权限、严格参数、追踪与响应白名单，不注入 Prisma。

| 方法 | 路径 | 输入 | 返回与语义 |
|---|---|---|---|
| GET | `URL /content-bindings?lessonId?` | 可选正整数 lessonId | stable binding 白名单数组；不含内部 ID、FK 或 scope fingerprint |
| POST | `/content-bindings` | `{ lessonId, documentVersionRef, outlineVersionRef?, sectionVersionRef? }` | 仅 draft/published course 下 lesson 与 ready、同源 versioned range；同 actor/key 同命令重放 |
| POST | `URL /content-bindings/:bindingRef/replace` | 上述范围 + `{ reason }` | 显式创建 successor 并退役 predecessor；新 ready 绝不自动替代，历史 scope 保留 |
| POST | `URL /content-bindings/:bindingRef/retire` | `{ reason }` | 幂等退役 active binding，保留历史与审计 |
| POST | `URL /knowledge-points/:id/reassign-lesson` | `{ lessonId, expectedUpdatedAt, reason }` | 只改未来父 lesson；严格 UTC 毫秒乐观并发，不回填历史 publication |
| POST | `/grade8-math-bootstrap` | `{ knowledgeBaseId, courseName }` | 仅同时具有 `course:edit`、`knowledge_base:view` 的管理会话；仅接受八年级数学知识库内 current-ready 且已提取目录的 1–2 个版本，创建或复用整本书课程、每课 immutable scope binding 后才发布；actor 固定为当前认证用户，不接收版本 ref 或 actorId |

binding 输出只可含 `bindingRef` / `lessonRef` / `documentVersionRef` / `outlineVersionRef?` / `sectionVersionRef?` / `generation` / `status` / `stateVersion` / `createdAt` / `retiredAt?` / `retireReason?` / `supersedesBindingRef?`。数据库以同源复合 FK、Restrict、永久 `(scopeFingerprint,generation)` unique、active partial unique、lesson/ready/course trigger 和 actor+idempotency unique 失败关闭；写事务先锁 actor+key，再按 lesson root → active binding → target ready range 固定顺序执行。

`audit-course-content-bindings.ts --dry-run` 在 REPEATABLE READ 只读事务内输出可续跑 checkpoint 和脱敏计数，分类 version missing、unbound、multiple candidates、unit/section parent 与 broken chain；不按名称、标题或 AI 相似度创建 binding。

## #49A LearningAsset 私有内部契约

`backend/src/learning-core/learning-asset/` 只向同一 Learning Core 的受信任实现暴露 `LearningAssetOwner`；根 `backend/src/learning-core/public/v1`、角色 HTTP、前端和客户端 DTO 均不导出。稳定用例为 `withOwnerTransaction`、`stage`、`readStaged`、`claimUsage`、`authorizeUsageRevocation`、`revokeUsage` 与 `reconcile`。

`PaperIntakeAssetOwner` 是同目录私有组合 Port：`stagePaperIntake` 只接收已由私有 ingress 收到的文件并返回 opaque assetRef；`claimPaperIntakeForOcr` 只把该 asset 绑定到规范 `paper-assessment:<id>` usage；`readPaperIntakeOnce` 仅接受前一步进程内 capability，在重验 student、purpose、有效 usage、期限与私有对象后向受信 OCR adapter 返回一次内存字节。它不返回路径、storage key、grant 或 URL；学生 HTTP 已完成 ingress→assetRef→OCR 接线，OCR 完成或失败以 `revokePaperIntake` 复用既有 revoke/cleanup intent。已有 attempt 与教师收集上传保留只读兼容边界，不新建 Blob 或删除管线。

- actor 固定为数据库复核后的 canonical `student:<safe-positive-id>`；错 owner、禁用用户或失去 student 角色失败关闭。
- ingress receipt、asset ref、usage ref 与 revocation capability 均不透明；公开结果不含 URL、路径、对象 key、Prisma row 或内部数字 ID。内容 type/MIME、size 与 SHA-256 由私有 ingress 实测，声明 MIME 不能替代检测；单对象上限 10MB。
- 同 owner + idempotency key + fingerprint 重放同一 asset，异 fingerprint 稳定冲突；不跨 owner hash 去重。每个 asset 首版至多一个 usage。
- `withOwnerTransaction` 是唯一 transaction owner，scope 在 callback 后失效；后续 `TutorConversationTransactionParticipant` 只能复用该 scope，禁止嵌套 transaction。
- usage 撤权、asset `delete_pending` 和精确 cleanup intent 同事务。worker 只删除已提交 intent 授权且通过 owner/target/hash/保留期/状态复核的私有对象；未知对象先 quarantine 并提交 receipt/intent。
- 生产必须显式配置互不重叠、非公开且不位于代码树内的 `LEARNING_ASSET_INGRESS_ROOT` 与 `LEARNING_ASSET_STORAGE_ROOT`，并与 DocumentVersion source/staging roots 物理隔离。#49A 不新增 HTTP 路由，也不接 ChatSession/ChatMessage、paper intake 或 DocumentVersioning。

## P2-A LearningEvidence v1 内部契约

权威定义位于 `backend/src/learning-core/evidence/public/v1/`：

```ts
interface LearningEvidence {
  record(facts: LearningEvidenceFact[], context: LearningEvidenceRecordContext): Promise<LearningEvidenceReceipt>
  query(query: LearningEvidenceQuery): Promise<LearningEvidenceQueryResult>
}
```

- 每条事实必须包含全局幂等键、学生引用、行为类型、来源类型/引用、内容引用、知识点引用、发生时间和类型化结果；`requestId` / `correlationId` / `causationId` 由受信任调用上下文提供。
- `record` 对同一幂等键和相同规范化负载返回原 `evidenceRef` + `duplicate`；同一键不同负载返回原引用 + `conflict`，不会产生第二条事实。数据库唯一约束负责并发竞争下的最终保证。
- `query` 提供按学生、行为、来源和数量裁剪的事实读取，并以 `occurredAt + evidenceId` 复合顺序返回不透明游标；调用方不接触 Prisma Model、表名或裸数据库 ID，事实引用统一为 `learning-evidence:<id>`。
- 这是受信任内部 Module 的 Interface，不是 HTTP Controller 写入口。学生、家长和教师页面不得自行提交事实或直接读取事实表，未来只消费经授权的 `LearningProjection`。
- 当前 V1/V2 `LearningUnit Ask`、微测、费曼阐述、间隔复测、错题订正、变式题、`LearnerCourseProgress.complete`、`Intervention.complete_task`、计划项 `materialize_plan_item` 与教师任务发布/反馈会写入类型化证据。计划项物化只写 `plan_item_committed`，不得伪装为 `teacher_task_assigned` 或 `task_completed`；它的正式任务、事实和 Outbox 同事务，重放不追加第二条事实或事件。Ask、微测、复测、订正、变式题、课时完成与任务完成的业务状态/事实各自同事务；微测、复测与课时完成的相同输入重放不重复创建 `StudyRecord`，同键不同业务输入返回 `idempotency_conflict`。
- V2 HTTP 响应仍严格保持 `userMessage` / `assistantMessage` / `queryDetail` 形状；`evidenceRefs` 只存在于内部 `LearningOutcome`，不新增客户端字段。
- migration 是纯新增 `learning_evidence_records` 表。发布顺序为先 migrate 后代码；应用回滚时旧版忽略新表。事实开始被画像/投影消费后不得删表回滚，详见 ADR-0002。

P2-A 不表示全部学习事实已迁移。旧练习提交旁路、学生每日任务完成和教师任务发布/反馈已收口；家长支持和其他旧进度写入仍处于兼容窗。

<a id="test-center-published-question-attempts"></a>

### 测试中心公布的逐题作答事实（#519）

- 教师首次公布成绩时，从该提交绑定的冻结卷、学生提交答案和教师最终逐题分数生成 `LearnerQuestionAttempt`。来源为 `test_center`，作答事实的 `sourceRef` 为 `test_center:<attemptId>`，错题记录保留 `test-attempt:<attemptId>` 的 `sourceContextRef`。每道题的版本与摘要必须匹配原确认记录。满分、零分、部分得分分别记录，缺答保存 JSON null。
- 作答事实、公布状态、原错题逻辑和审计同事务。重试同一个已公布提交返回原结果。重新派发有新的提交身份。无法核验旧题版的成绩按原兼容路径公布，审计记录未形成事实的题数。实际写入失败会使公布事务回滚。
- 学生本人错题本列表读取测试中心来源的已知累计次数时，按学生、已公布提交和同版原题核对逐题事实。零分和部分分各计一次，满分不计，同次重放不增，重新派发按新提交计。仅当错题绑定的提交可核且已知累计偏低时，返回可证实的未满分次数。更高的历史累计、未知累计、无法核验的记录和其他来源沿用原值。只读核对，不累加两份次数，不回写或改变待订正次数。
- 无冻结知识点和逐题用时的记录保存零个关联和空用时。本期无画像投影、评分更正、旧已公布数据迁移或新 HTTP 字段。发布应先应用数据库检查迁移再切换后端。回退后端时保留已记录的追加式事实与兼容检查。

<a id="test-center-dispatch-correction"></a>

### 测试中心本次派发订正（#879）

- 学生从本人已公布的测试结果提交订正，沿用 `POST /api/student/wrong-questions/:id/review`、原答案字段和 `Idempotency-Key`，额外传 `testCenter: { attemptId, questionId }`。其中 `questionId` 是当前冻结题的 UUID。正式订正服务确认本人、未撤回、已经公布、该题未满分及与错题本题目一致，再用冻结答案评判。无权访问返回 404，同键不同答案或归属返回 409。
- 已核实归属与本次 Review 同事务保存。旧错题本提交沿原路径，其 Review 沿原入口读取。派发订正沿用已有 LearningEvidence 格式，保护原首答、成绩、错题本全局状态、回顾安排和知识点掌握。
- 已公布作答详情的 `corrections` 读取本次冻结题订正状态，本人学生拥有可用的错题引用。已公布的本人任务列表、作答详情与教师逐人进展共用 `correctionState`（`pending` 或 `completed`），公布状态 `state` 保持不变。待订正任务在学生“待完成”中查看结果，通过后归入“已完成”。未公布时无此字段，旧版无该字段时沿用原列表分组。教师派发列表的 `correctionProgress` 统计已完成、待订正和未提交，待复核继续按原作答状态单列。教师仅从本人派发查询此结果。全部题已答且未满分题均通过才计完成。
- 学生教练讲解使用 `GET/POST /api/student/test-center/attempts/:attemptId/questions/:questionId/coach`。服务端验证本人、未撤回、已公布和本次未满分的冻结题。GET 返回核准题面、原答与得分，POST 直接从同一权威来源构造讲解输入，无需客户端传题目或作答。显示题图及本人原答附件沿既有资产授权，模型仅收到题目和原答的文字、选项、参考和已公布得分，不读取学生附件或私聊。模型不可用时返回 503，学生可原题重试讲解或返回同一题继续订正。讲解不写作答、分数、订正或完成事实。
- 先加可空归属列、外键和索引，再升级后端与前端。回退时先切回旧前端，再回退后端并保留新列和已记录的 Review，未来恢复版本仍可读回；历史行的归属保持原值。

## P2-D LearningEvents v1 与事务型 Outbox 契约

`backend/src/learning-core/public/v1/` 公开一个订阅行为，不公开 Outbox 仓储或轮询控制：

```ts
interface LearningEvents {
  subscribe(
    eventType: 'learning-evidence.recorded.v1',
    subscriber: (event: LearningEvidenceRecordedEvent) => void | Promise<void>,
  ): () => void
}
```

- 新增事实、对应 `learning-evidence.recorded.v1` 和业务状态处于同一 Prisma 事务；事实或 Outbox 任一写入失败，整个业务动作回滚。相同事实重放不会生成第二条事件。
- 事件固定包含 `eventId` / `eventType` / `aggregateRef` / `stateVersion` / `correlationId` / `causationId` / `occurredAt` / `payload`。payload 只含证据引用、学生引用、行为/来源、内容/知识点引用和类型化结果，不复制 `evidence.summary` / `inputHash`、私密问答正文或完整答案。
- 事务提交后，`LearningEventOutboxPump` 通过 `InProcessLearningEvents` 至少一次交付。订阅者异常或尚无订阅者时记录尝试次数和错误摘要，5 秒后可重试；只有全部当前订阅者成功后才标记 `published`。
- 至少一次意味着订阅者必须按 `eventId` 幂等。当前事件以不可变 `learning-evidence:<id>` 为 aggregate，每个 aggregate 只有 stateVersion 1 或事实结果版本；不承诺跨 aggregate 全局顺序。
- 当前 Adapter 只覆盖单体进程内订阅，没有持久化消费者 offset，也不是跨服务消息代理。未来拆服务前必须新增数据库 claim/lease 或消息代理 Adapter，不能让角色端轮询 Outbox 表。
- migration 纯新增 `learning_event_outbox` 表；生产发布顺序为先 migrate、再发布写入和 Pump。外部 HTTP 请求/响应无变化。详见 ADR-0003。

## P4-A LearnerInsight 内部读模型契约

权威只读 Interface 位于 `backend/src/learning-core/insight/public/v1/`，但不会从学习核心根 `backend/src/learning-core/public/v1` 导出：

```ts
interface LearnerInsightReader {
  snapshot(query: { learnerRef: string }): Promise<LearnerInsightSnapshot>
}
```

- Nest 组装会订阅 `learning-evidence.recorded.v1`。生产消费者先以 `evidenceRef` 重读已提交的单条事实，逐字段核对事件后再在同一 opaque `sourceVersion` fence 下归约全部事实；核对或分页失败应保留 Outbox 重试。以 eventId 保存处理凭证，并在同一事务更新 Insight 快照；相同事件重复交付返回 duplicate，不重复累计。
- 同一学生的事件在 PostgreSQL 事务级锁内串行归约。状态先后使用 `occurredAt + 数字 evidenceId`，较旧或同毫秒低序号事实不能覆盖较新阶段。
- 当前知识点阶段为 `insufficient_data | needs_reinforcement | awaiting_teachback | initial_mastery | stable_mastery`。普通微测 3/3 进入等待阐述，满分阐述进入初步掌握；只有第 3—7 天内同轮、同知识点集的间隔复测再次 3/3 才进入稳定掌握，未满分回到需要巩固。变式练习或纠错不能单独提升掌握等级。
- 快照返回 `sourceVersion` / `evidenceCount` / `asOf` / `correlationId` / `recentEvidenceRefs`、活动计数和知识点证据计数，以及内部 `masteryThroughSourceVersion` / `masteryAlgorithmVersion`。每个知识点的 `masteryIndex` 仅由可验证事实决定：无有效微测为 `null`；0–1/3 为 25、2/3 为 50、3/3 为 60、通过同轮阐述为 75、合法延迟复测 3/3 为 90，复测未满分回到 50。聊天文本只能进入事实候选，不能直接打分。
- 内部重建逐页回放同一 Evidence fence，并在学生级锁内校验起始 `sourceVersion`后原子替换该学生快照和处理凭证；遇到实时事件竞争则重放，且重建一个学生不能影响其他学生的幂等状态。私有 `backend/scripts/rebuild-learner-insights.ts --cursor=<last learner id>` 每次最多处理 100 位学生、逐行输出 JSONL checkpoint；失败不吞没并以非零退出，HTTP 不暴露该维护命令。
- 学生、家长、教师 Controller 不得注入该 Reader 或读取其 Prisma JSON。三端 `learning-insight` 已只经 `LearningProjection` 间接读取。当前不发布 insight updated 事件。
- migration 纯新增 `learner_insight_snapshots` 和 `learner_insight_processed_events`；生产发布先执行 LearningEvidence、Outbox、Insight 三组新增 migration，再发布消费者。详见 ADR-0004。

## 教学班成员退出与任务边界

教学班生命周期继续写唯一的 `ClassStudent`，退出或移除将本人教学成员关系置为非活跃。学生通过 `GET /api/student/teaching-classes` 读取自己的活跃教学班及班名、年级、老师，通过 `POST /api/student/teaching-classes/:classId/leave` 退出。教师通过 `POST /api/teacher/class-setup/classes/:classId/students/:studentId/remove` 移除自己活跃教学班中的成员。两条命令成功和同关系重放均返回 `{ left: true }`。非归属、非本人或行政班不能操作。

任务发布保留 `StudyTasksDaily` 的接收名单快照，成员退出不删除学习事实或自动闭合任务。已发布批次的本人教师经当前班级授权读取 `GET /api/teacher/learning-task-publications/:publicationId/departed-tasks` 返回 `{ tasks: [{ taskId, learnerName, status }] }`，其中状态为 `pending` 或 `closed`。通过 `POST /api/teacher/learning-task-publications/:publicationId/departed-tasks/:taskId/close` 仅关闭该发布中已退出成员的未完成任务，返回 `{ status: 'closed' }`。拒绝仍在班者、已完成任务、越权访问和错误的任务归属。

`GET /api/student/teaching-class-tasks?beforeId=` 分页读取本人已有已派发任务，返回 `{ tasks: [{ taskId, title, status, scheduledFor, canContinue }], nextBeforeId }`，状态为 `pending`、`completed` 或 `closed`。主动关闭沿已有不可作答的 `skipped` 状态，并在同一任务行记录 `teacherClosedAt` 供独立呈现。可空字段兼容历史任务。退回旧应用时保留列和已写事实，任务仍按 `skipped` 关闭。班级学情继续使用当前有效成员和 LearningAccess，任务清单使用发布时写入的本人记录。

## P4-B LearningAccess v1 授权契约

权威 Interface 从 `backend/src/learning-core/public/v1/` 导出：

```ts
interface LearningAccess {
  authorize(query: AuthorizationQuery): Promise<AuthorizationDecision>
  listAuthorizedClasses(query: AuthorizedClassListQuery): Promise<AuthorizedClassListResult>
  listGuardianRelationManagement(query: GuardianRelationManagementQuery): Promise<GuardianRelationManagementResult>
  unbindGuardianRelation(command: UnbindGuardianRelationCommand): Promise<UnbindGuardianRelationResult>
}
```

- 当前只接受 `learner_insight.read`。请求携带由受信任认证 Adapter 构造的 `ActorContext`、`student:<id>` 学生引用与 `requestId` / `correlationId` / `occurredAt`；客户端不能自由声明角色。
- 生产 Adapter 仍核对账号启用状态和数据库实际角色。仅学生本人获得 `learner_full`；同一用户 ID 同时拥有启用的学生/家长角色时，以 `accessMode=shared_self` 只授权本人 `guardian_summary` 且不查询关系表；存在有效关系的独立家长以 `accessMode=guardian_binding` 获得 `guardian_summary`；教师最多获得 `instructor_summary`，并必须携带可验证的班级/学科 assignment 与 `learning_summary_without_private_content` 字段策略。
- `BoundLearnerListResult.learners[]` 稳定返回 `{ learnerRef, displayName, accessMode }`。#19 FamilyAgreement 必须沿用 `parent:<id> → student:<id>`：`shared_self` 两个数字 ID 相同且不得创建 `ParentChild` / `GuardianRelationState` / `Event`；`guardian_binding` 继续依赖关系生命周期。
- 存量 `ParentChild` 已回填为 active 兼容投影；新关系通过 `LearningAccess.changeRelation` 的申请、学生/管理员确认或拒绝、解绑状态机变更。待确认不授权，解绑后兼容投影立即失效。
- 家长管理清单只返回 active、双方账号启用且拥有对应 `parent` / `student` 角色的绑定，并按 relationRef 数值稳定排序；同 ID 双角色固定返回 `shared_self` 且不暴露可解绑目标。管理解绑必须 receipt-first，并以关系版本 CAS 同事务写状态、事件与兼容投影；同键同指纹可重放，不同指纹稳定冲突。
- `backend/scripts/audit-guardian-relation-lifecycle.ts` 是只读发布审计：核对 state/event 连续版本与合法 from/to、active 兼容投影一致性、receipt 指纹/结果和 migration baseline 唯一有效性；不修复或写入业务表。本票无 Schema migration。
- 任课教师班级范围由 `ClassTeacher + 启用 Class + 启用 ClassStudent` 证明。当前生产 Adapter 只允许 `head_teacher` 的班级摘要；现有 `TeacherProfile.subjects` 只是全局教师学科列表，不能证明具体班级的任课学科，因此 `subject`、`assistant` 在新增可审计的班级—教师—学科关系前默认拒绝。单一教学项目关系不会自动扩大为对学生全部画像的访问。
- 允许和拒绝都追加 `AuditLog`，决策返回不透明 `auditRef`。拒绝理由固定为 `not_authorized`，不用“学生不存在”“未绑定”等差异结果暴露关系。
- `authorize` 与其他既有用例中，非规范 actor/learner 引用、未知 capability、空追踪标识或不能按 UTC ISO 毫秒格式完整往返的时间仍在访问任何存储前抛出 `LEARNING_ACCESS_INVALID_REQUEST`；这是受信任调用方编程错误，不是可忽略的 deny 决策。
- `listAuthorizedClasses` 是受审计的窄例外：shape 校验仍先于关系读取；若教师 actor 可 canonicalize，则先持久记录 `invalid_input`、`classRefs=[]` 再以 `LearningCoreError(code='invalid_command')` 失败，若 actor 无法 canonicalize 则不访问存储，只输出不含输入的固定运维事件。教师 HTTP Adapter 将该错误稳定映射为 `invalid_command`/400；关系读取或该用例审计写入失败统一为 `dependency_unavailable`/503，既有 `forbidden`/403 与 `invalid_state`/409 语义保持不变。
- `authorize` 与其他既有用例的关系读取或审计写入失败仍不会返回 allow，而是抛出稳定 `LEARNING_ACCESS_UNAVAILABLE`；Prisma 错误和数据库细节不进入公共 Interface。
- 管理员在显式的受审计特授流程落地前默认拒绝。学生、家长与教师画像 HTTP Adapter 都调用该授权链，但角色 Controller 仍不得直接读取 Insight；本轮无 Schema migration。详见 ADR-0005。

## P4-D LearningProjection 与学生/家长/教师 HTTP Adapter 契约

权威 Interface 从 `backend/src/learning-core/public/v1/` 导出：

```ts
interface LearningProjection {
  read(query: LearningProjectionQuery): Promise<LearningProjectionResult>
}
```

- #95 教师专用 `LearningProjection.read({ view: 'teacher_paper_batch_result', actor, batchRef, context })` 先读取不含成员的 owner scope；整卷分支随后先验证当前班级、完整分页中唯一的 course/binding，再读取当前 roster，最后执行 owner-scoped repeatable-read snapshot。confirmed child 仅在其 published receipt 指向同 learner、同 `reviewed_whole_paper` source、`status=completed` 的 committed `paper_assessment_submitted` Evidence 时可计 finalized；无 child/未确认计 unconfirmed，child/Evidence/快照缺失或畸形计 unavailable，编排/依赖故障计 failed，abandoned/expired 直映射，失权计 redacted。授权 decision 与 snapshot token 都要在输出前复核，任一漂移丢弃并仅重试一次。公开结果只返回 `batchRef` / `stateVersion` / `fixedItemCount` 和七个稳定 availability 计数（含 `unavailableItemCount`）；绝不返回 learner、attempt、grant、asset、Evidence、题目、答案、OCR、评分、coverage 或原始 receipt。聚合白名单或守恒异常稳定失败关闭；现有教师 HTTP 仅透传该安全投影，不代表 #95 最终分析、共性错题或完整批改闭环已交付。
- #111 的私有 `TeacherPaperBatchPermit`/intake 与 `PaperAssessmentBatch` 共享 sealed kind：兼容 permit 省略 kind 时只能是 `micro_3 + unitRef`；`reviewed_whole_paper` 必须带 `bindingRef + courseRef`，且 binding 等于 teaching scope。kind/scope、成员顺序、指纹和 business key 都进入 claim/recovery/replay 比对；同 key 的跨整点 replay 忽略新候选 expiry 并复用首次 sealed deadline。`TEACHER_WHOLE_PAPER_BATCH_MODE` 的 create/upload/read 独立门禁（shadow 需 allowlist 和 activatedAt）。教师仅可用 `POST /api/teacher/paper-assessment-batches/reviewed-whole-paper`（body 严格为 opaque `classRef` / `bindingRef` / `courseRef` / `learnerRefs`，2—60 人，必带 `Idempotency-Key`）创建固定容量整卷 batch；上传 guard 在 Multer 前校验当前 mode/batch/item/scope/未过期及一成员一 grant 的短 lease，冲突返回 `Retry-After`。`POST /api/teacher/paper-assessment-batches/:batchRef/items/:itemRef/whole-paper` 只接受 opaque UUID path、一个至多 10MB 的私有 PDF/JPEG/PNG/WebP 和必带 `Idempotency-Key`；服务端安全 display name 代替原文件名，Controller 不得读取 ORM、路径、assetRef、hash 或 child Store。创建/上传与 `GET /api/teacher/paper-assessment-batches/:batchRef` 都固定 `Cache-Control: private, no-store`；安全 progress 只含 batch/item/learner opaque refs、版本、计数、严格白名单 phase/uploaded/expired，当前授权二次复验后才可附 child `{attemptRef,state,nextAction}`；不得返回 grant、asset、OCR、答案、Evidence 或结果。batch 仍只允许 `micro_3` 的 `attemptRef` 或整卷的 `wholePaperChildRef` 之一；#95 的安全结果读侧分别按 kind 走各自的受限 source，二者都不得直接暴露 child/outcome。
- `GET /api/teacher/whole-paper-assessments/:attemptRef` 只接受小写 UUID attempt 路径和当前 `activeRole=teacher`；Controller 不读取 ORM、不组装草稿，而是调用 ReviewedWholePaper 的 owner-scoped 授权 reader。读前后均复验当前班级、学生、课程与 binding 范围，失权返回 `403 access_revoked`，不存在或非原 operator 返回 `404`，响应固定 `Cache-Control: private, no-store`。安全 draft projection 仅返回 `attemptRef` / `state` / `attemptVersion` / `activeRevision`、页面 `blockRef` / `pageNumber` / `text`、项目的公开计分/处置状态与当前 revision 汇总；不返回 owner、范围、asset、hash、OCR 原始 payload、题库 snapshot 或私有 revision。
- `POST /api/teacher/whole-paper-assessments/:attemptRef/confirm` 仅接受 `{ expectedAttemptVersion, expectedRevision }` 和现有命令追踪头；`POST .../abandon` 仅接受 `{ expectedAttemptVersion }`。两者均由当前 `activeRole=teacher`、owner-scoped 当前授权读取和 owner CAS 共同判定，响应 `private, no-store`。前端只在 GET 返回的 `ready_to_confirm` 状态显示确认，在可变草稿状态显示放弃；每次操作经显式二次确认后仍重新读取服务器投影，不乐观修改状态。

### PeriodicLearningSummary 阶段总结

```ts
interface PeriodicLearningSummary {
  dispatch(command: RequestStageSummaryCommand): Promise<SummaryGenerationReceipt>
  readJob(query: SummaryJobQuery): Promise<SummaryGenerationReceipt>
}
```

- 根 `backend/src/learning-core/public/v1` 新增 `PeriodicLearningSummary` 与 `PERIODIC_LEARNING_SUMMARY`；公开命令仅允许学生本人 `request_stage_summary`，返回持久 job receipt。持久化、lease、Evidence fence、revision、角色 snapshot 和 Outbox 都是 Module 私有实现。
- 阶段总结把其显式日期无计算地传给根 `LearningCalendarPolicy.normalizeClosedPeriod({ selector: { type: 'range', ... } })`；Calendar 独占通用 Gregorian/timezone/已关闭判定和受信任时钟。Summary 继续独占 366 天上限、学生授权、总结类型、幂等和生成规则，不接收调用方 `asOf`，也不重复解析 `periodEnd`。
- `LearningAccess` capability `periodic_learning_summary.read` 使用当前关系：学生本人、有效亲子绑定家长、可证教师教学关系；`LearningProjection` 在 Source 调用前完成授权，按角色只读 student/guardian/teacher snapshot，不动态重裁剪 payload。
- 学生 Adapter：`POST /api/student/learning-summaries/stage`（活动 job 202、终态复用 200，必须提供 `Idempotency-Key`）；`GET /api/student/learning-summaries/jobs/:jobId`；`GET /api/student/learning-summaries?type=stage&cursor?&limit?`；`GET /api/student/learning-summaries/:summaryRef`；`GET /api/student/learning-summaries/:summaryRef/revisions`。历史路由只接受这三个 query key，`limit` 为 1–50 的无前导零十进制；请求 body 与 route ref 均严格解码。非本人或不存在统一不泄漏内部 job/error/payload。
- 旧 `GET /api/student/report` 仍只为现有正式页面兼容：仅当前 `activeRole=student` 的本人、严格空 query，且固定 `Cache-Control: private, no-store`；`STUDENT_LEGACY_DYNAMIC_REPORT_MODE=off` 时稳定返回 410 `legacy_report_gone`，不混入 Projection 或 Summary 响应。保留响应时只记录无身份、无正文的结构化访问计量，`StudyReport` 仅可由运维聚合审计，不回填或展示为新 Summary。
- 旧匿名 `GET /api/student/grades` 因 Legacy Route Telemetry Foundation 尚未在生产完成 14 日零流量对账而暂留兼容：只接受严格空 query、无 body，并固定 `Cache-Control: private, no-store`；`STUDENT_LEGACY_GRADE_CATALOG_MODE=off` 时稳定返回 410 `legacy_grade_catalog_gone`。它不替代本人账户投影，不新增调用方；学生页面年级只读 `GET /api/student/account` 的 enrollment。待移除前端死 `getGrades()` 导出并取得遥测证据后，物理删除该 public route 与角色 Prisma 读取，保留 Grade/StudentProfile 数据。
- 13 条旧 `/api/student-v2/**` 路由仍被 V2 页面与 QA/诊断脚本使用，且只读 Archive 的 #49/#56/#96 前置未完成，故本阶段不删除、不迁表。所有路由只接受当前 `activeRole=student`、严格各自既有 query/body 形状并固定 `Cache-Control: private, no-store`；`STUDENT_V2_LEGACY_MODE=read_only` 时八条命令在业务依赖前稳定返回 409 `v2_archive_read_only`，五条 GET 仍只读兼容，`off` 时全部稳定 410 `student_v2_gone`。这不是 Archive Interface，也不向 V1/新代码提供 V2 表读取；物理退役须等待遥测与 Archive 前置。
- 部署顺序固定为 expand → compatible Evidence Writer → contract migration → Summary worker/HTTP；应用回退仅可回到 compatible Writer，新增表与已生成总结/快照必须保留。

- 教师班级复盘 Adapter：`POST /api/teacher/classes/:classId/teaching-reviews` 要求当前 `teacher` activeRole 与 `Idempotency-Key`，请求仅为严格互斥顶层 `{ type: 'week', anchorDate } | { type: 'month', yearMonth } | { type: 'stage', startDate, endDate }`。所有 selector 均只由 `LearningCalendarPolicy.normalizeClosedPeriod` 固定 Asia/Shanghai、policy version 与已结束判定；顶层 selector 与 policy version 绑定 fingerprintVersion 2 的 job receipt。响应及 latest/history 均为 `private, no-store`。

- #28 扩展只增加自动化 cursor、refresh intent/inbox 与 job `trigger` / `businessKey`。首期固定 `system_default（使用 IANA 时区 Asia/Shanghai）`；自动和迟到修订不接受客户端幂等键。相同 automatic period 或 refresh generation 重放复用同一 job，下一 generation 才创建新 late-evidence job。Evidence committed fence 仅供 Summary 私有最终事务使用，不成为根公共契约；无 generated-event subscriber 时既有安全停放语义不变。`teaching-review-input.changed.v1` 是 Intervention → Summary 的私有安全输入：当前 sealed payload 仅接受 `schemaVersion: 1`、eventRef、classRef、`changeKind: task_completed` 和单一 `affectedAt`；Summary 以 eventRef inbox 幂等，只提升同 class、覆盖该时点且已完成最新的自然周/月 refresh intent。它不携带、也不复制任何任务状态；未来 changeKind 必须先扩展事件 union、decode 与 Summary owner，不能静默消费。

- #141 学生周期总结提醒是 `PeriodicLearningSummary` 内部的 payload-free inbox，不复用通用通知或家长/教师提醒。仅 `periodic-learning-summary.generated.v1` 的 `week | month` revision 消费时创建一条记录；`stage` 忽略，`summaryRef` 唯一保证至少一次重放不重复。记录只含提醒/总结稳定引用、学生、类型、本地起止日、生成时间与 `readAt`，不复制摘要正文；标记已读前必须再次证明该学生拥有完全匹配的 immutable `student` snapshot。
- #24 教师班级复盘最小出口：`POST /api/teacher/classes/:classId/teaching-reviews` 仅接受严格互斥的 week/month/stage selector 与必需 `Idempotency-Key`，返回 job receipt；`GET` 同路径返回最新安全 aggregate，`GET .../history` 返回不可变 revision 摘要。每次命令或读取均重新经班主任 roster capture 授权，三路固定 `Cache-Control: private, no-store`；响应只含范围、revision 与 reducer 的名单/活动/任务聚合，不含 learner、Evidence、答案或输入 hash。detail/revisions 另返回持久 review `generatedAt`、冻结输入完整度计数、`suggestionCandidates`，以及新 revision 持久的 `knowledgePointTargets`：每项仅含稳定 `knowledgePointRef`、正式任务发布时冻结的安全展示名与同一知识点的 8 个 `effectAtClose` 桶/分母；只把其中 `needsReinforcement`、`incompleteFollowUp` 映射为带该知识点快照的确定性候选。latest/history 不公开知识点明细；读取绝不回查当前知识点名，且不返回 learner、答案、Evidence、任务/attempt refs、hash 或备注。历史 revision 若在该 additive snapshot 之前生成，可只保留总量候选且 `knowledgePointTargets=[]`。`CLASS_TEACHING_REVIEW_MODE` 缺失/非法/`off` 时新出口稳定返回 `feature_disabled` 且 worker 不领取 Job；`shadow` 仅 `CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST` 中规范 `teacher:<id>` 可显式生成和读取，`enabled` 才向全部已授权班主任开放。新生成 revision 的任务聚合保留既有总数，并新增 `tasks.cohortAtClose`：仅计 `dueAt ?? scheduledFor` 落在该半开周期的正式教师任务，按期末冻结为提前完成、按期完成、期内逾期、期末待完成或已跳过；其状态桶与分母守恒。`tasks.effectAtClose` 同样只按期末前 #23 lifecycle 的 latest attempt 返回固定 8 桶与分母；其中 `needsReinforcement`、`incompleteFollowUp` 是确定性需行动事实，但不自动创建任务。旧不可变 revision 可不含这些追加字段。
- #24 的 `POST` 保持 PeriodicLearningSummary 命令入口；`GET latest/history/detail/revisions` 及 `GET /api/teacher/teaching-review-jobs/:jobId` 都只调用 `LearningProjection` 的 class-review 读 query。Projection 先重验当前班主任/班级，再只委托既有 immutable review 读侧；它不生成 Job、不重算 reducer 或读取 learner/Evidence owner。未知、他人和撤权的 job/review 统一为 `not_found`，所有响应仍为 `Cache-Control: private, no-store`。
- `GET /api/teacher/teaching-review-notifications` 只读取当前 active teacher 的未读自然周/月复盘提醒，严格 query 仅为可选 `cursor`/`limit`，返回 `{ items, unreadCount, nextCursor }`，item 只含稳定 notification/review/class refs、周期、revision、变更种类和生成时间；每次读取均经 `teacher_class_context.read` 重新取得可见 class。`PATCH /api/teacher/teaching-review-notifications/:notificationId/read` 不接受 body，先按同一当前授权重验再标记已读；失权、非本人与不存在均收敛为 `404`。两路均为 `Cache-Control: private, no-store`，不返回 review payload、learner、Evidence 或冻结 roster。
- 学生 Adapter：`GET /api/student/periodic-summary-notifications?cursor=` 固定返回最多 20 条，以 `(generatedAt DESC, notificationRef DESC)` keyset 翻页；`POST /api/student/periodic-summary-notifications/:notificationRef/read` 无请求体。两路都只从认证的当前 student 构造 learner，响应均为 `Cache-Control: private, no-store`；重复标记保留第一次 `readAt`。无效 ref/cursor/body 固定 `invalid_command`/400，不存在、非本人或无法复核快照固定 `not_found`/404，持久化不可用固定 `dependency_unavailable`/503。
- `GET /api/student/learning-insight` 只接受认证上下文中带有 `student` 角色的当前用户，并据此构造同一个 `student:<id>` actor/learner 引用；客户端不能传入另一名学生或自行声明角色。
- `GET /api/student/learning-activity` 与 `GET /api/student/learning-activity/:activityRef` 是 #45 的受限 Adapter：只接受 `activeRole=student` 的当前本人、严格 timeline/calendar query 或空详情 query，并经 `learner_activity.read` 的 self-only 授权。Projection 从 `LearningEvidenceReader` 的持久 activity identity index 提供时间线、月历与安全汇总，canonical 列表和详情 ref 固定为 `learning-activity:<uuid>`，timeline cursor 也是该 opaque ref；月历返回本地日期连续 streak。Index 只保存 evidence pointer、展示类型与本地日，所有 Evidence 事件由 Inbox source fence 确认；回填、Inbox 或 sourceVersion 未追平时稳定 `dependency_unavailable`，HTTP 删除 access audit 与内部引用并固定 `Cache-Control: private, no-store`。旧加密详情 ref 仅保留兼容读取，绝不作为新的列表输出。
- `GET /api/student/dashboard` 以同一认证学生构造 `LearningProjection.read({ view: 'learner_dashboard' })`，Controller 不读取 Prisma 或重算指标；返回既有 Dashboard JSON 形状。看板的 `learningIndex` 前端标签为“学习活跃度”，只由练习正确率与连续学习等活跃事实组成，不能解释为知识掌握；掌握阶段继续只读 `learner_insight`。自 P6 起 Dashboard 投影不再携带 `todayPlan`：今日学习单唯一来源是 `GET /api/student/today-learning`（LearningPlan），前端不得再从 Dashboard 聚合推导「今天学什么」。
- `GET /api/student/study-analysis` 以同一认证学生构造 `LearningProjection.read({ view: 'learner_study_analysis' })`，Controller 不读取 Prisma 或重算指标；返回既有 `stats` / `accuracyTrend` / `courseProgress` / `weakKnowledge` / `suggestions` JSON 形状。`weakKnowledge` 仅表示 `wrongCount > 0` 的待订正题目按学科聚合，不表达掌握。
- `GET /api/parent/children/:childId/learning-insight` 只接受认证上下文中带有 `parent` 角色的当前用户；客户端只提供正整数孩子标识，是否存在已确认绑定由 LearningAccess 统一判断，Controller 不查询或泄露关系状态。非目标角色都在调用 Projection 前被拒绝。
- `GET /api/parent/children/:childId/ai-guidance` 只接受当前 `parent`；Controller 先读取并核对 `guardian_learning_overview + guardian_summary + learnerRef`，未授权前不触达 Guidance 缓存。`GUARDIAN_GUIDANCE_AI_GATEWAY_ENABLED` 默认关闭；关闭或 `GUARDIAN_GUIDANCE_MODEL_ALIAS` 缺失时返回 `{ status: 'unavailable' }`，不查缓存、不调模型。启用后唯一输入是 `pendingTasks`、`completedTasks`、`initialMasteryCount` 和至多三个知识点展示名；缓存键为 `guardianId + learnerId + sha256(safeInput + promptVersion + modelAlias)`，模型仅经 `ChatCompletionPort` 且必须返回严格 `focus`、`supportAction`、`communicationScript` 三键 JSON。成功返回 ready 与该三键、`inputVersion`；非法输出、超时、依赖或缓存失败一律 unavailable，不泄露缓存存在或生成学习事实/风险/任务。
- `GET /api/teacher/students/:studentId/learning-insight` 只接受认证上下文中带有 `teacher` 角色的当前用户；客户端只提供正整数学生标识，Controller 不接收任课范围或字段权限，由 LearningAccess 从可验证关系生成 `teachingScope`。非教师在调用 Projection 前被拒绝。
- `GET /api/teacher/learning-students` 只接受受信任教师身份，通过 `LearningAccess.listAuthorizedLearners` 列出当前在职班主任在活跃班级内可读的活跃学生。结果只包含稳定 `learnerRef`、受信任姓名和班级引用，并返回清单审计引用；学科教师/助教在班级—学科关系可证前不进入清单。
- 角色 Adapter 只从 `backend/src/learning-core/public/v1` 导入公共契约，共用外层 `backend/src/common/learning-core-http.ts` 的请求/关联标识生成与稳定错误转换；不导入核心内部 Adapter，不读取关系、Insight、Evidence 或 Prisma，也不重新计算活动计数、知识点阶段或新鲜度。
- 成功结果保持 `LearningProjectionResult` 的 `view` / `scope` / `status` / `sourceVersion` / `asOf` / `correlationId` / `freshness` / `masteryStatus` / `accessAuditRef` / `activity`；知识点可返回 `masteryIndex`、`masteryBand` 与三项布尔证据摘要。学生 `learner_full` 可含知识点证据计数和 `evidenceRefs`；家长 `guardian_summary` 只可含指数、等级、三项摘要和最后观察时间，必须删除 evidenceRefs、单题、答案与聊天内容；教师仍须同时返回可验证 `teachingScope` 和 `learning_summary_without_private_content` 字段策略。
- 无事实不是空白成功：返回 `status: insufficient_data`、`asOf: null` 与 `masteryStatus: insufficient_data`；投影落后于事实版本时返回 `freshness: updating` 与 `masteryStatus: rebuild_required`，不得把旧指数作为当前结论。授权、审计或依赖失败按 Learning Core 稳定错误映射为 HTTP 状态。
- 学生首页、学习分析页和成长档案的画像区域都与各自主数据同时发起读取，但不得阻塞主内容先展示；成长档案不得再用旧 `abilityChanges` 正确率计算掌握阶段。教师学情页必须先经 `listAuthorizedLearners()` 读取受信任只读清单，匹配后才可读取画像，不得复用全局班级 CRUD 或信任 URL 姓名。四处只经前端 `learning-insight` Module 将稳定阶段码映射为“需要强化 / 等待思路阐述 / 初步掌握 / 证据积累中”数量，保留整体 `insufficient_data` 和 `updating` 语义。三端角色路径、清单解包和家长/教师 `learnerRef` 响应校验由单一 `LearningInsightHttpAdapter` 收口，资源 Module 统一处理局部加载/失败、重试时过期响应丢弃和学生页主数据非阻塞；教师页明确提示只展示任课摘要，不包含私密对话或原始证据。不得将 Dashboard 活跃度、旧 `weakPoints`、`study-analysis.weakKnowledge` 或成长档案 `abilityChanges` 回退为掌握结论。家长 `learning-overview`/页面、周期报告和证据详情下钻仍待续；不得因当前切流宣称家庭闭环或三端页面已经完成。

## P2-B ContentSupply v1 内部契约

当前权威定义是 `backend/src/learning-core/content/public/v1/`：

```ts
interface ContentSupply {
  resolve(request: ContentSupplyRequest): Promise<ContentSupplyResolution>
}
```

- 请求只包含受信任 `requesterRef`、不透明 `contentRef`、问题、可选 `sourceRefs` 和结果上限；调用方不传数据库 ID、文件路径、解析状态或向量配置。
- `requesterRef` 的角色语义必须由内部 ContentAccess 明确区分：只有 `student:*` 可继承 `ProjectStudent` / `ClassStudent` 的教材绑定；`parent:*` 与 `teacher:*` 不得因数字 ID 与学生重合而继承学生绑定，只能使用显式用户/角色知识库授权；管理员仍须同时通过持久化管理员角色与启用状态校验。
- `ready` 结果只返回稳定的 content/source/document/excerpt/revision 引用、检索模式、教材片段和来源身份。当前旧 RAG 数字标识的解析只存在于 ContentSupply 内部兼容层，不泄漏给未来调用 Module。
- 不可用结果固定为 `not_ready | not_accessible | failed`，并配套稳定 code；无效的显式来源范围按空范围处理，不能回退成全库检索。
- 教材的就绪检查、正文检索和来源解析使用同一文档快照。来源包含可复查的文档版本与原件身份。只有能核验为该版单一物理原页的依据可作为原页卡片，摘要和没有同页证据的范围保留为普通来源。
- 明确登记为教材、且仅有一个 PDF 原件的旧知识库，教材问答以该 PDF 为范围。同库的 JSON、Markdown 等附件仍保存在知识库中。依旧按原索引检查这份 PDF 是否可读。
- 学生普通新会话可随首次提问传入 `initialTextbookQuestion`。显式 `kbIds`（包括空数组）、学习项目和课程任务保持已有优先级。自动选择以服务端档案年级和授权目录为准。如同年级存在无法区分的版本或仅有准备中的教材，返回 HTTP 409 与 `errorCode=textbook_selection_required`，选择器保留草稿。创建成功后以回执中的 `selectedKbIds` 为本会话范围。
- V1 和 V2 各自在原消息事务内保存教材检索记录。学生消息接口返回最终答复和来源，管理端按有权查看的教材汇总读数。模型故障仅返回错误提示时，引用为空，后台可区分已命中候选与最终引用。老消息保留原有答复、来源和空观测值。
- 生产 `CONTENT_SUPPLY` 必须由 Nest 组装并绑定 `PrismaContentSupplyAdapter`；测试和未来 Module 可使用 `InMemoryContentSupply`。生产调用不得静默绕过该 token。
- V2 `LearningUnit` 的 semantic、outline、section-location 三种 Ask 均只经 `CONTENT_SUPPLY` 读取内容；未注入时失败关闭，不得回退到角色服务内的权限、文档或 RAG 直连。外部 V2 `SourceCitation`、回答、`queryDetail` 和错误语义保持兼容；原始教材查询和导入命令仍在旧路径，不能据此宣称全部内容链已收口。

ContentSupply 不拥有教材业务真相，也不把 OCR、解析、Blockify、Embedding、存储或 ORM 细节变成公共契约；这些实现可以替换而不要求调用 Module 修改。

## #31 Reviewed QuestionSupply 内部契约

- `QUESTION_SUPPLY.select` 当前只接受学生本人、稳定 chapter/primary knowledge-point 引用、目标难度、用途、排除集和业务幂等键；教师选择必须等待具备 learner/course 授权证明的后续内部用例，不能凭 teacher ref 放行。
- `QUESTION_SUPPLY.suggestForPaperCandidate` 是只读、学生本人、`lessonRef + candidateRef + recognizedText` 的窄建议用例。它仅在同一 lesson 中从 approved、启用、版本/hash 完整且可确定判分的客观题返回至多 5 个规范化精确匹配；结果只有 opaque `suggestionRef`、来源标签、题型、题干和选项。该 ref 不是题目 ID、resolution 或 selection，不能接入确认命令；PaperAssessment 只消费它的安全投影，不访问 Question Prisma 表。
- `PAPER_QUESTION_SELECTION_OWNER.fixPaperSelection` 是 content/PaperAssessment 组合的私有 token，不从根 `backend/src/learning-core/public/v1` 导出；它仅在 PaperAssessment 已核验学生本人、当前 OCR attempt 与 server-derived candidate text 后调用。它把三个 opaque candidate/suggestion 对固定为 learner + attempt business key 的 immutable reviewed snapshot；答案和可判分映射仅留在 `QuestionSelectionGrader` 私有 snapshot，根 `QUESTION_SUPPLY` 仍只有安全读题能力。
- 生产选择只使用 approved、启用、来源/主知识点/章节/难度/答案/讲解完整且具备可判分客观结构的题目。选择决定按 learner + business key 持久化，重放返回同一安全快照；同键异输入为 `idempotency_conflict`。
- 公开 selection 只含题面、选项、stable question/snapshot refs 与 snapshot hash，不含 correctAnswer、analysis 或私有判分材料；持久快照按字段白名单重建并拒绝任何额外敏感字段。`QuestionSelectionGrader` 与审核 `QuestionReviewOwner` 均仅为 LearningUnit/管理端内部注入，绝不从根 `backend/src/learning-core/public/v1` 导出；审核会重验在用 `admin_super` 身份、expected review version 与 `(adminRef, idempotencyKey)` 收据。

## #23 教师任务 V2 HTTP 登记（后端已实现，默认关闭）

以下 14 条是冻结并已注册的 V2 路由面；数字 ID 只在 Adapter 转为稳定 ref，命令必须带 request/idempotency/correlation，查询必须带 request/correlation。它们不是“生产已启用”的声明：全部 V2 路由均受 `TEACHER_INTERVENTION_V2_MODE` 门禁，默认/非法值 `off` 返回 `feature_disabled`（HTTP 404）；`shadow` 只允许服务端 `TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST` 内 actor，`enabled` 才允许所有已授权 actor。

| # | 路由 | 角色白名单 | 当前状态 |
| --- | --- | --- | --- |
| 1 | `POST /teacher/classes/:classId/learning-tasks` | 当前授权班主任 | #11 兼容发布已存在 |
| 2 | `POST /teacher/learning-task-publications/:publicationId/cancel` | 教师 | 已注册，V2 mode gate |
| 3 | `GET /teacher/learning-task-publications/:publicationId/recovery` | 当前授权班主任 | 已注册，V2 mode gate |
| 4 | `POST /teacher/learning-task-publications/:publicationId/notes` | 原发布者且当前授权 | 已注册，V2 mode gate |
| 5 | `POST /teacher/learning-tasks/:taskId/feedback` | 原发布教师 | #11 兼容反馈已存在 |
| 6 | `GET /student/learning-task-history` | 学生本人 | 已注册，V2 mode gate |
| 7 | `GET /parent/children/:childId/learning-task-history` | `shared_self` 或当前 guardian binding | 已注册，V2 mode gate |
| 8 | `GET /parent/children/:childId/teacher-task-feedback-deliveries` | 当前家长 | 已注册，先经 LearningAccess，再走 V2 mode gate |
| 9 | `GET /parent/children/:childId/learning-task-history/:taskId` | 当前家长 | 已注册，V2 mode gate |
| 10 | `GET /student/teacher-task-follow-ups/:targetRef` | 学生本人 | 已注册，V2 mode gate |
| 11 | `POST .../:targetRef/knowledge-points/:knowledgePointRef/assessment` | 学生本人 | 已注册，V2 mode gate |
| 12 | `POST .../:targetRef/knowledge-points/:knowledgePointRef/teachback` | 学生本人 | 已注册，V2 mode gate |
| 13 | `POST .../:targetRef/knowledge-points/:knowledgePointRef/retest` | 学生本人 | 已注册，V2 mode gate |
| 14 | `POST .../:targetRef/knowledge-points/:knowledgePointRef/restart` | 学生本人 | 已注册，V2 mode gate |

V2 payload、事件和 replay 不得含 ORM ID、答案、题目正文、讲解正文、私有备注、模型输出、文件路径或内部错误。家长 delivery 只允许 `{ contractVersion, feedbackRef, taskRef, deliveredAt, parentDestination }` 的安全元数据；反馈正文只可由独立详情路由在重新授权、核对 task 属于目标 learner 后返回。delivery/detail 由生产 V2 processor 执行这些授权与白名单约束。

## 普通 AI 教练附件上传

`POST /student/upload` 使用现有学生登录与活动角色校验。JPEG、PNG、WebP 图片经实际解码及重编码后存入上传者的私有存储，输入与输出均限 10 MiB，单边限 20,000 像素，总计限 80,000,000 像素。响应仍为 `url, fileName, mimeType, size, type`，其中图片 `size` 为保存字节数。图片读取、发送时的模型识别、缩略图和大图预览均按当前学生核对该附件归属；受保护的读取响应使用 `Cache-Control: private, no-store`。

已有图片及文档继续通过原引用读取。部署后产生的新图片保持私有；回滚窗口内继续提供该私有读端，或待修复后恢复读端，图片数据保留在私有存储。

### 对话中引用 PDF（#1548）

- 仅说 PDF 物理页时，单本结构化平台教材缺少普通正文片段也可按当前授权版本核对该页的题干和原文区间，原页收起不影响取材。印刷页、跨版本、不匹配的题干和答案键不作为此类证据。

- 电脑端「添加资料」中「上传文件」共用同一个选择器。图片及原有附件仍走原接口，个人 PDF 自动走专用接口。平台教材仍由选书入口绑定。打开原页后默认优先看可见页，框选优先于页。翻页清除旧框。学生可改成只问本页、明确问整份或恢复跟随阅读。收起后保留引用和阅读位置，自动跟随回到整份对话，显式选择的页和框仍有效，直到清除、翻页或移除。
- 读取原页时 PNG 响应可带 `X-Coach-Pdf-Pages` 正整数总页数，新前端遇到旧服务仍可用 `/info`。手动打开目录才请求 `/info?outline=1`，可选 `outline: { page: number, title: string }[]` 只含同一授权文件可定位的物理页，空目录不表示全文没有相关内容。缺目录可逐页导航。目录和页码均不改变选书范围或教材发布状态。
- 客户端带 `X-Coach-Progress: 1` 时普通教练流才发送额外 SSE `event: progress`，数据仅含 `stage`（`material` 正在处理材料，`coach` 已开始请求教练）。客户端按已收到的事件提示，不把进度当正文、计时起点或学习记录，不改变超时及幂等规则。旧端不带请求头时沿用原事件序列。失败后仅当前原问题与附件范围一致时可按原请求标识重试，显式停止不重复发送。文件读取仍逐次授权和验真，数据库不变。可先上后端再上前端，回退时先恢复前端；无数据迁移。

- 内部 `LearnerMaterialCatalogQuery.contentRef` 可选，格式为 `knowledge-base:<正整数>`，与原有年级筛选取交集，沿用 `content.read` 和就绪判断。学生 HTTP 目录查询入参不变。非视觉路径可核对当前授权结构化 v3 版本的同页纯文字例题。明确要任选一道练习的条件时，仅取原栏目、题号与题干核对一致的一题。承接定位仅限本会话相同附件与页面连续完成的普通问答。跨页、选区、图题和不确定情形仍取原图转写。绝不向模型发送题卡元数据或答案键。
- 明确询问学生感受和学习困难的自评使用 `purpose: diagnostic`，选择后显示已保存并允许继续追问。客观单选仍由独立求解核对。明确要求从若干组正数边长中选出唯一能构成三角形的一组时，按同单位复算每组较短两边之和与最长边的关系。没有唯一解、独立参考缺失或与复算冲突时保持待核对。能确定同单位三条边的可行性且独立参考与之矛盾，或同向选项的理由无法区分时，沿用待核对反馈，不判对错、收录或记分。三角形演示的拖动值不参与提交或判分。

- 电脑端选择 1 至 200 MiB 的个人 PDF 时可先发 `POST /student/coach-pdfs/reuse`，正文为 `{sha256, size}`，分别是完整原件的 64 位小写十六进制 SHA-256 和字节数。只在当前学生可打开的已发布同版原件中匹配。命中返回 `{attachment}`，结构同上传成功的私有 PDF，显示名取此次所选文件。未命中返回 `{attachment: null}`。浏览器没有摘要能力、旧服务未提供此入口（404 或 405）或明确未命中时，使用原上传流程。核对慢时等待，结果不明、超时、已匹配但副本无法核验（503）时提示重新选择并重试，不发送原文件。取消和拒绝授权也不转为上传。不新增数据库字段，旧客户端及回滚后仍可用原上传和私有附件读取接口。
- 同版个人文件使用服务端核实的摘要，按当前权限和唯一物理页取已核题干，选区不附整页内容。两个入口按同一教学指令区分了解题意、带练和独立练习，独立练习先只给题面，学生提交后再核对。普通教练的独立开放题由模型调用 `assign_independent_question`，只把题干作为正文交付并结束本轮。学生仍可在输入区作答或主动求助。原有题卡、自评和判分协议不变。
- 电脑端普通 V1 对话底部通过 `POST /student/coach-pdfs` 发送单个 multipart 字段 `file`，只接受可读取的未加密 PDF，上限 200 MiB。原 `POST /student/upload` 保持原限额并复用 PDF 校验与私有保存。响应保留原附件字段，另含物理页数 `pages`。文件名仅供展示。个人文件不进入平台选书目录。
- `GET /student/knowledge-bases/:id/coach-pdfs` 返回学生授权范围内已发布、就绪、同版可读的 PDF 附件列表。学生确认单册后可带 `selected=1`。当清单只有一份可用的版本化原件时，服务可在返回清单的同时核验原件散列，限制并发，不渲染页图、不调用模型。相同学生、版次与文件身份可复用校验结果，每次访问仍重新授权。预检失败时按原有流程重核。省略或忽略该参数均兼容，无数据库迁移。`GET /student/coach-pdfs/:key`、`/info` 和 `/pages/:page` 分别读取原件、页数与识别状态、物理页图，均需学生身份并禁止共享缓存。默认返回 PNG，仅当客户端明确接受 `image/jpeg` 或 `image/webp` 时，才可返回比无损图小的同尺寸 JPEG 或 WebP。两者都接受时优先 JPEG。原件、模型取图和选区裁图不受影响。响应可带 `Server-Timing` 表明源文件准备（`source`）和页图处理（`raster`）耗时。`authorize`、`version`、`integrity`、`catalog` 和 `inspect` 是准备阶段可选的分项，不能再与总时间相加。个人文件仅上传者可读，平台文件必须重新核对文档、版次和散列。
- 具备明确版本的已授权平台书页图在客户端接受 JPEG 或 WebP 时，允许浏览器私有保存，每次重用必须向服务端核验。服务端校验当前学生、权限、原件与版次后，只有同页同表示的 `ETag` 相符才能返回 304。个人 PDF、整份原件和无版本预览仍使用 `private, no-store`。
- `POST /student/coach-pdfs/:key/pages/:page/locate` 在正文接收 `{ quote }`，最长 1200 字符。与读页相同的授权，禁止缓存响应。完整引文能唯一定位时返回 `{ box: [左, 上, 右, 下] }`，单位与选区同为万分比。不能确定时省略 `box`。客户端只用于阅读提示，旧服务或定位失败时仍可打开原页。无需迁移历史消息或数据库。
- 发送仍使用原消息附件协议。一轮最多一份 PDF，URL 无片段表示整份，`#view=2` 表示发送时优先参考物理第 2 页，`#page=2` 指物理第 2 页，`#page=2&box=500,1000,9000,3500` 以原页左上角为起点按万分比记录左、上、右、下边界。单册平台教材整册问答沿用原会话选书与检索。明确的原页、选区和个人 PDF 优先于泛化检索，材料不足不得补造未读内容。指定选区时，两条路径都只发送区域内的像素。视觉输入可附带完整落在框内的词，无法核对词的位置时只发裁图，不补入整页文字。
- 选择单本教材可只复核该书，未指定时仍返回原目录。选书后可预取该书的原件清单，素材清单不授予阅读或提问权限。旧后端若拒绝新参数，客户端可回退到原目录。沿用先后端后前端的发布顺序，无数据库迁移，回滚时先恢复前端。
- 请求头 `x-coach-progress: 1` 启用临时反馈。完成帧可附 `timing`，最多 96 个 [阶段名, 距开始流式处理的毫秒数]，用于区分授权、取材、识别、工具与模型各轮等待。再次请求模型前，可用 `guideSource`、`guideText`、`guideCheck`、`toolInput` 分别标记读题来源不明确、缺少讲解、讲解未通过核验或工具输入无效。只含时间和阶段，不含标识、正文或工具参数，不持久化，客户端可忽略。
- 教练本轮实际核验或读取单一 PDF 物理页时，普通 V1 的完成消息与历史可选返回正整数 `pdfReadPage`。它仅说明本轮查阅位置，需用同轮学生附件定位同版原件，不能据此跨文件授权。未核页、无关联附件、旧消息或整本检索不推猜页号。查看原页只导航，除非学生选择限定范围。字段随原有教练回执保存，旧客户端可忽略，无数据库迁移。回滚时旧版忽略新增投影，原引用和题卡协议不变。
- 原教练工具只接受本轮授权范围。平台整书工具为 \`search_learning_material\`，个人文件、指定页或选区使用 \`read_attached_pdf\`。默认只收检索问题。仅有 `#view` 时，后者可传可选布尔值 `wholeDocument` 表明需要查整份文件。学生指定别页时优先按指定的 PDF 物理页读取。两者均不接受路径、账号、会话或越界范围，明确页和框选不能扩大。原页不足时可以明确提示补充页码或框选。同书同范围续问可复用核验过的节选，切换或权限变化后重新核实。工具回执仅供本次执行和受权恢复，不进入学生消息接口。
- 选用单册教材的普通工具教练可调用无参数的 \`handle_learning_report\` 将原始消息交给报告服务，保留原报告命令、确认、幂等键和消息附件。未核验工具能力的路由沿用既有报告判断。新旧消息兼容，既有教练卡片和作答接口不变。
- 普通教练的 `present_verified_result` 仅接受当前轮已核算的固定边条件，从程序计算结果生成上下界与解释，忽略其他字段，作为普通正文保存。只在教学意图需要完整结论时由模型选择，不是作答或自评。
- 收起原页保留本次引用。移除解除后续引用，历史消息仍保留当时的附件。紧接交卷后的普通追问，若仍在同一 PDF 和范围内，Agent 可同时参考已核对身份的原题、选项和本次作答。课本例题和练习按各自条件解释，追问不触发再次提交。教材回复完成后，损坏的题卡隐藏协议并提示重试。原始消息保留，后续教练上下文不复用损坏的题卡内容。最近一条回复仍对应同一 PDF 和范围时可直接重试。切换平台教材遵守原会话选书规则。历史公开文件保留原预览方式，需重新上传才能使用新的私有提问接口。
- 电脑端普通对话中，原页及个人附件首段等待上限为 240 秒，平台选书检索首段等待上限为 90 秒。无教材时保留原有 30 秒，正文停滞与主动停止规则不变。管理员物理 PDF 导入的模型复核拒绝统一显示 `QUALITY_REVIEW_REJECTED`，模型的具体判断仍由原审核记录保管，失败不替换已就绪版本。
- 无数据库迁移。后端需要私有附件根目录、Poppler 工具和原有识图能力，扫描整册检索还需要配置 OCR 服务。先部署后端再启用新前端。旧版页码和框选仍有效。旧后端不支持 `#view`，回滚时先切回旧前端，历史中的阅读线索由新版读取，继续保留私有文件和受保护的读取端点，禁止回写到公开目录。

## 学生上传错题闭环

| 方法 | 路径 | 请求 | 约束 |
|---|---|---|---|
| POST | `URL /student/wrong-question-uploads` | `MIME multipart/form-data`，`file` 为 JPEG/PNG/WebP，最大 10MB | 仅学生本人；临时图仅在当前请求中作为既有 Chat Gateway 的 GPT/Kimi 多模态消息发送，响应完成后删除。没有已配置的视觉模型 alias 时失败关闭，绝不降级 OCR。返回 30 分钟内只能由上传学生确认的 `draftId` 与结构化卡。 |
| POST | `URL /student/wrong-question-uploads/confirm` | `{ draftId, title?, userAnswer? }` | 仅本人未过期草稿；服务端用保留的 AI 卡创建原题与固定五道变式题。公共题库只标记“学生上传”，身份、原作答、错因和训练结果不公开。 |
| GET | `URL /student/wrong-questions/:id/upload-training` | 无 body | 仅本人；返回当前一轮五道题的安全题面，不返回答案或解析。 |
| POST | `URL /student/wrong-questions/:id/upload-training` | `{ answers: [{ questionId, answer }] }`，恰 5 项 | 仅本人；全对才标记错题已掌握。任意错误保留旧轮结果，并生成下一轮五题。 |

## 变更规则

### ParentTaskSummary calendar_future

- `GET /parent/children/:childId/learning-calendar/future` 不接受 query，返回服务端 `{ todayLocalDate, throughLocalDate, days, overdue, futureScope }`；`days` 固定七个 Shanghai 本地日期且只含 pending 数。
- 日期与 overdue 详情分别只接受 `futureScope` 和可选 cursor；日期 item 不含 localDate，overdue item 必含原计划 localDate。三路均为 `private, no-store`，token 绑定 parent、learner、policy/timezone、today/through、revision、asOf 和查询分区；每页重新授权并在 reader 前检查过期 scope。
- 兼容窗：#57 历史日历路由与语义保持不变；在 #119 合并、前端消费前本新接口可无人消费。本票不含 Schema、migration 或数据变更；回滚为普通代码回滚，新 future 路由不可用而历史日历仍保持可用。

1. 先修改本契约，标明兼容窗、数据迁移与回滚。
2. 同次更新 `TESTS.md` 的 Interface 特征测试和 `REGRESSION.md` 的下游命令。
3. 破坏性路由、存储或语义变更必须新建 ADR；兼容窗结束前不删旧入口。
4. 未通过契约与回归验证，不得将新 Tutor 路径设为默认。


## AI 教练指令库（2026-09-04）

`URL /teacher/prompts` 复用现有指令管理 HTTP。`POST /prompt-admin`、`PUT /prompt-admin/:id`、`DELETE /prompt-admin/:id` 和排序要求服务端当前角色为 `admin_super`；既有角色或权限清单不替代当前角色校验。读取仍要求 `prompt:view`。

创建/修改新增 `coachEnabled?: boolean`、`requiresKnowledgeBase?: boolean`，同时使用已有 `description` 作为适用场景（教练指令必填，最多 1000 字）、`systemPrompt`（1–30000 字）、`knowledgeBaseIds` 和 `status: 0 | 1 | 2`。省略 coachEnabled 保持已有指令用途；前端新建默认为教练指令草稿。通用指令不绑定知识库；教材指令绑定为空时适用于当前学生已授权教材。已发布配置最多 100 条进入选择候选，超限返回 unavailable。

#494 和 #880 的列表行内配置沿用现有创建和更新入口。可选 `coachScope: { subjectId: number | null; materialId: number | null }` 随指令回读，省略时保留原配置。双空适用全局，仅指定学科适用该学科全部教材。选择具体教材时同时提供所属学科；`materialId` 对应学生「选择教材」里所选的具体材料，与教材所属版本字典分组分开。服务端校验材料与学科关系，在原版本发布事务内拒绝同一已发布范围的重复指令。`GET /prompt-admin/coach-scope-options` 仅允许当前超级管理员角色访问，沿用 `prompt:view`，返回 `{ subjects: [{ id, name }], textbooks: [{ id, name, subjectId, gradeName }] }`，其中 `textbooks[].id` 对应 `materialId`，`gradeName` 可为空。未显式配置范围的指令继续使用旧知识库绑定。

`GET /prompt-admin/:id/usage` 要求当前超级管理员及 `prompt:view`，在指令库的生效审计中返回当前发布版本、该版本最近成功采用及所有版本最近一次成功采用。没有对应证据时该项为空。响应只投影版本标签、采用时间和模型路由别名。保存、选择、失败或取消不计为成功采用。接口覆盖经过网关的教材/知识点配置教练流式回答，普通指令列表和历史读取沿原权限。

教学范围取自服务端已授权且所选的材料。新选择按具体教材、学科、全局筛选，再走现有教学选择与版本固定。选中同学科的多册时匹配学科范围；材料范围无法确定时使用全局或现有兼容规则。已有会话沿用固定版本及现行换目标条件。空会话在首条消息写入前换教材时清除旧指令引用，下一次发送重新选择。范围和旧绑定保存在现有配置与不可变 JSON 快照，无需数据库迁移；回滚前可停用显式范围规则，旧版仍能读取旧知识库绑定。

发布在事务中生成不可变 KnowledgePromptVersion，并更新 currentVersionId；同内容保存不生成重复版本。升级为教练指令时脱离旧知识库 1:1 写入口；旧 N:N 默认指令保留兼容。DELETE 语义改为停用并保留历史，不再物理删除；释放默认绑定。停用后下一轮提问停止使用该指令，已经开始的模型请求不做远程撤回。

内部 `TeachingInstructions.resolve` 返回 selected / legacy / clarify / unavailable。服务端会话参与者持久化指令版本引用，客户端不提供指令正文或版本；模型只能选已发布、适用的候选。普通追问使用旧版本，明确换目标后切换；回答落库会重新检查会话版本，另一页面已换目标时不写入旧回答。选择和教学均使用 ChatCompletionPort，复用 `STUDENT_V1_SSE_AI_GATEWAY_ENABLED` 与 `AI_GATEWAY_MODEL_ALIASES`；未配置时新路径失败关闭，不直连模型。

V1 普通问答与 SSE 的响应形状保持兼容。通用学习无教材时也可回答，教材学习继续要求资料。新配置路径暂仅接文字/授权教材，收到附件时返回可理解的文字输入要求。问答事实沿用原 LearningUnit 链，不直接写掌握度或任务完成。

Schema 为 additive migration `20260904090000_pin_coach_instruction_version`，只新增 ChatSession 可空版本 FK。先 migrate 后运行新代码；回滚代码保留字段与版本，旧代码继续原教材行为。生产未应用此迁移。

## AI 模型管理收敛（2026-09-04）

- 沿用 `URL /api/ai-models` 与既有 provider、模型列表、加密 Key 字段，不新增网关后台、账号同步或业务 Schema。
- 写入、删除、排序、刷新模型与测试要求当前 `admin_super`；普通管理员有基础权限也不能写入。
- `URL /api/ai-models/provider-endpoints` 返回各提供商完整调用地址，避免自动填入截短 Base URL 后测试/聊天调用错误。
- 模型投影追加 `canTest`（已配置 Key 或免 Key 的 Ollama），Key 仍只输出指纹。测试不自动开启学生可见；失败写 connectionStatus=2，提供商/模型/Key/地址变更清除连通状态和测试时间。
- V1 学生只选择 active + allowStudentSelect + connectionStatus=1 的模型，默认模型先于排序。
- 本轮曾引入的 `URL /api/ai-models/gateway`、new-api provider 和相关环境开关未发布，现已撤下，无生产兼容窗口。指令库和原 Chat Gateway alias 模式保持。

## 错题本自然对话兼容扩展（#597，本地未发布）

沿用学生鉴权及本人错题权限。旧 API 和历史字段保留；新 UI 使用以下扩展，无 Schema 迁移。

- `POST /student/wrong-question-uploads` multipart 新增 `mode=conversation, requestId, userAnswer`：保存图片并返回 `{wrongQuestionId,startCoaching:true}`，不等待识题 JSON。相同键相同图片/答案重放，改变内容返回 409。
- `GET /student/wrong-questions/:id/coaching` 附加 `conversation`：`sessionId, revision, stage, messages, drafts, collection`。每个消息包含 `id,role,content,stage,status`，以及可选 `requestId,replyTo,imageId`；status 为 `streaming|complete|stopped|failed`。collection 投影不包含租约 token 或内部转录缓存；候选仅本人可见并标为待核对。
- `POST .../coaching/action/stream` 继续支持旧 `chat`，新增 `conversation_send`。新命令字段 `requestId, stage, message, imageId?`。SSE 顺序 `accepted {conversation}` → `delta {content}` → `done {完整快照}`；失败为 `error {message,status}`。正文不依赖题卡 JSON。新命令不以旧 version/dialoguePending 作为闸门；并发和重放由持久消息 ID、stage、收据及 CAS 处理。
- `POST .../coaching/action` 新增 `conversation_stage|conversation_stop|conversation_end|conversation_collect`，共用 `requestId,stage,message`；切步额外 `targetStage`。message 保存当前步骤草稿。切步不调用 AI、不判通过；重复收据校验动作、源/目标阶段、草稿指纹。
- `POST .../coaching/image` multipart 新增 `mode=conversation,requestId`：只保存私有解题图片返回 `{imageId}`，随后通过 conversation_send 引用。同一个请求换图片返回 409。

原始消息和图片先保存；后台错误不回滚前台已保存回复。自然对话候选不转换成固定题组结果，不更新 isMastered、学习画像或正式评分。前端轮询读取后台进度不触发模型请求。

## #1066 错题学习体验增量（2026-10-13）

既有批次收录请求中的 `targetNotebookId` 接受正整数或 null：null 表示先进入总错题本、暂不归档；具体 ID 仍须为当前学生本人拥有的本，并与批次的目标及 expectedBatchRevision 一致。undefined、0、负数或越权 ID 不能被当作 null 兜底。服务端幂等重放保留原收录结果；后续通过既有 notebook questions PATCH 只改变本内归属。此为 additive 请求兼容，原传具体本的客户端继续有效，无数据库迁移。

- 交互题卡支持 single_choice、multiple_choice、true_false、fill_blank。选择题2至8个连续A-H选项；多空提供唯一 id 的 blanks，题目明确要求时 requireReason=true。可见协议不携带答案/rubric。answer 沿用字符串，多空/理由编码为 `{answers:[{id,value}],reason?}`；原始提交整体保存，不截成首空。
- 拍题辅导复合答案的可读展示只消费既有 `messages.roundId` 关联，不按答案相同或当前题猜测历史归属。提供方在 `question-coaching.service.ts` 的既有 `CoachingState` 投影中，已评估作答以用户 `requestId` 精确匹配唯一私有判分收据且原答一致时补全此可选关联；不改存储消息或原始收据，公开 responses 的可选 requestId 仅用于 #1055 已评估作答的精确恢复核对，不暴露标准答案或rubric；此处 messages.roundId 的可读展示关联不依赖它。结构化填空提交已保留且尚无判分收据时，用唯一留存的作答请求核对请求 ID、原答与题卡 ID，再投影同一个可选关联。普通聊天和无证据或关联冲突的消息保持原样。前端气泡与朗读消息源复用同一可读投影，原始答案/理由留在原响应与收据。请求、路由、Schema 和状态owner 不变；旧客户端忽略该既有可选字段仍有效，撤回展示与投影即可回退，无数据恢复步骤。实际HTTP序列化与历史/冲突/普通JSON保护由既有 question-coaching 和 photo-session-math 测试验证；本项目该兼容端尚无独立运行时网络schema，不能将内部类型或单测冒称为完整机器契约覆盖。
- 判断题语义由 `wrong-question-card-protocol.ts` 的 `readCoachJudgment` 统一校验；明确的对/错与正确/错误归一，未知、重复或矛盾选项不猜测，新生成坏协议进入既有一次修复。历史判断的原标签提交仍兼容明确唯一映射，原答/理由与旧判定不回写；需要理由时不能把模型 incorrect/unclear 提升为正确。
- 自然会话显式提交仍走 conversation_send，绑定 questionMessageId/questionId/questionType；开放任务使用 private open 身份与现有对话输入。只有当前已完成的 practice 题目可被核对。practiceSubmissions 持久保存后派生 canComplete；普通发送与模型自然语言“答对”不能赋予完成资格。同键不同内容冲突；失败保留原答案，同键恢复不重复保存或判分。
- 自然会话新增 conversation_complete，拍题辅导新增 complete，均复用现有 coaching action。至少一条真实显式提交已保存且正确才能完成。桌面从本次上传进入时，用既有拍题 `complete` 命令的 `viewPhase: "guide"` 在保存完成时间的同一次写入恢复到同一会话的原题解题页，并保留变式题卡及作答回执；旧请求省略该字段时沿用原完成行为。公开 completion 仅含 completedAt，不暴露内部完成请求键；列表追加可选 coachingCompletedAt。该事实不是 isMastered、原题订正或正式成绩。旧 review 记录可读，课程反思流程不变。
- 学习地图追加可选 steps 数组（短 title 与 Markdown content）；既有 POST map 可为旧图补顺序步骤，并绑定当前题面/地图版本。普通地图持续保留；步骤生成失败不覆盖正文、不暴露协议错误，也不创建新学习阶段。
- 拍题与辅导图片上传统一接受真实 JPEG/PNG/WebP、单帧、完整可解码且不超过10MiB的文件；超像素/尺寸或损坏图片以明确4xx拒绝，不能进入模型。客户端超过8MiB或长边4096像素时先优化至不超过8MiB；重试复用已准备字节与原请求身份。原辅导2MiB限制同步统一为10MiB，不新增上传接口。
- 三入口的本地传输字节复用同一 Blob/身份 owner；主拍题消费者使用 `wrong-question-learning-session.ts` 的 `PhotoCaptureUpload` 与 `createPhotoCaptureUploads`，按批次恢复剩余页和原请求身份，不复制学习事实。缺附件、身份变化或本地事务失败均安全停止；只有明确移除才放弃待办，不自动补新请求或上传其他图片。既有 HTTP 形状及服务端幂等不变。

教材复核新版入口（#1074）：`/teacher/textbook-knowledge-review?reviewDocument=522` 只读登记 KB63/document522；先 GET 知识库元数据，再 GET 同一 ready versionRef 的 content。名称与筛选项读取服务器元数据；无旧深链默认新版，旧 course/point 深链仍走原所有权。新增响应字段为零，不写旧课程绑定、审批结论或评分状态；403/版本不符/身份变化/迟到响应失败关闭。复用 StructuredTextbookReader 四栏目；此教师/管理入口尚无同角色短期 PDF 访问能力，原页动作明确显示位置及限制，不借学生 ticket。

## 语音转写无语音错误（#877，2026-10-25，本地修复）

提供者为 AI 网关和 StudentVoiceInputService，消费者为 HttpVoiceTranscriptionAdapter 及既有三种语音输入宿主。沿用原路由、JSON错误结构和成功响应，仅兼容性新增 `no_speech` 字符串码；内部唯一机器类型见 `backend/src/learning-core/ports/voice-transcription.port.ts`，网关实际序列化约束由 `ai-gateway/transcription.spec.mjs` 校验，学生侧异常映射由后端服务/Adapter回归校验。

仅提供商HTTP成功且明确返回静音20000003或空音频45000002时，网关返回HTTP422、error.code=no_speech；Adapter使用固定可行动中文提示，不透传上游消息，学生接口经既有异常过滤器返回HTTP400、code=400、errorCode=no_speech及固定message。前端保留草稿并允许重录，仅手动发送文字。提供商HTTP失败、限流、认证、超时或未知业务码不能被降级成无语音或成功；原有关闭、所有权、配额、并发与取消保护保持。

网关仅追加上游HTTP状态和八位数字业务码（非法值归unknown）至原关联ID遥测，不记录音频、转写、Key、请求头或原始错误。无新端点、Schema或数据迁移，回滚应用即可恢复旧分类；网关与业务后端须配套发布，旧后端收到新网关422时仍按原失败处理，不能误记成功。当前本地改动不代表已发布或原照片那次根因已还原。

八上单册语义向量（#1117）：仅KB56/Doc392/固定源SHA/native-v3使用release-owned grade8-math-embedding-v1/1024目标。verified-import的同包回执增加策略身份以创建新的immutable vector版本，不修改旧lexical策略或历史引用。查询从本轮ready快照读取同模型/维度generation，缺失或网关故障不能伪报语义通过；其他教材维持原模式。管理员版本列表增加可选retrieval摘要（mode、modelAlias、dimension、generationRef、generationStatus、generationModelAlias、generationDimension、vectorCount、chunkCount），原授权不变且不返回原始向量/凭据。机器qualityReview仍独立于人工复核。

八上向量候选诊断（#1117）：管理员文档版本列表在原目标库权限后可返回失败码与机器qualityReview的状态/策略/低置信/有界原因；不返回原始样本或提供方载荷，不修改审核或当前ready。机器判断缺失不能写成通过。详见八上处理Spec AC-11。
教材引用（#1117）：Agent重复检索复用同一不可变来源的S号，版本/页码不同仍分开；缺章说明依据native目录的正式编号章与附属栏目区分。原图可通过来源按钮查看，模型未接收像素时不冒称看图，也不把页面原图能力说成缺失。
图号工具上下文（#1117）：仅单一`figure_location`结果可带私有`figureContext`，最终owner在有当前解析来源时截断至6000字符并保存原工具回执。Runner及恢复历史接收相同内容；SourceCitation公开正文摘要、输入工具协议、权限和学习事实不变，未解析来源不能携带该上下文。


### #1109 单题 Agent 内部边界（2026-10-29）

整页/单题工具定义和解码唯一来源为 `backend/src/student/photo-study/photo-agent-tools.ts`。单题工具只转录题面、原作答及可准确描述的必要图形关系，或报告不确定，不写参考答案、批次/错题归属和正式收录。私有 `PhotoStudySourceRecognition.agentBinding` 保存当前模型ID与能力证明，候选owner在最终事务中调用分析服务复验；不投影到公开BatchView。未核验模型保留原识别协议，分发后不换模型或通路。模型输入副本通过 `preparePhotoModelImage` 适配，原图和区域身份不变；无新公开字段、端点或数据库迁移。

### #997 手机错题本拍题收录

现有 `locate` 和 `recognize` 的 `mobileSolve: true` 也支持手机 collect 批次，仍校验本人、版本和有效题框。V2 多页非增量转录可将明确匹配的续页材料关联到已完成转录的原候选。对已补齐且存在已关联配图的候选，按题识别复用该候选和区域，保留独立原作答，允许重试。缺必要来源时禁止收录。既有接口字段、数据库结构和请求幂等口径保持兼容。回滚时前后端一起回滚，已保存的题图、题框和单题记录可继续读取。

### #1154 拍题流式诊断候选（未部署）

增量 `POST /student/photo-study/pages/:id/transcribe/stream` 接受原转录命令加 `stage: photo_transcribe`、UUID `traceId`，可选布尔 `endAcquisition`。默认客户端关闭；旧JSON转录命令与响应保持不变。SSE `delta.content` 是替换式临时题面快照，`done` 是原已保存BatchView，`error` 是安全消息与状态码。客户端不得将delta收录或当最终判分。`endAcquisition=true` 明确拒绝且不改动批次；客户端先经原采集接口结束采集，再发送流式转录。无数据库迁移；回滚关闭标签页实验开关或退回原JSON路径。详细复测限制见 [#1154记录](docs/acceptance/photo-study-latency/issue1154.md)。

#### #1154 上传回执兼容补充

上传页面成功响应可增量包含 `uploadedPageId`，明确本次创建或去重命中的本人页面；请求重放返回同一 ID。旧客户端可忽略，旧服务端或历史回执缺字段时，新客户端不以尺寸推断身份，保留待上传状态并安全拒绝无法确认的页面；带 ID 的回执也先回读当前权威批次；页面已移除或无法读回时保留待上传文件，不确认成功。登记前的停止会写入所属页面及请求号的停止回执；转录领取时在页面锁内检查，重放不得调用模型。成功响应可包含 `transcribeCancelled=true`；旧客户端可忽略，新客户端遇旧服务端的明确拒绝时提示未确认。无需 Schema 迁移；前后端应一并回滚，回滚前须停止或等待进行中的识别及停止请求。新增只读 `GET /api/student/photo-study/pages/:id/transcribe/:requestId/outcome`，仅允许本人页面并返回该请求收据状态或 null，不返回题目；旧后端不支持此读取时客户端保持待恢复。识别或停止回执可增量携带 `transcribeOutcome`，按原请求收据表达运行中或终态，旧客户端可忽略；流式增量可增量携带 `first` 标识第一道完整题（旧客户端可忽略；缺字段时新客户端保守检查整个内容）；临时题面只在该题对象已闭合且 `complete=true`、`missing=[]` 时展示与计时，最终结果仍按既有事务校验。

#1154 分段诊断增量：有效 X-Photo-Trace 请求的 SSE delta 可附带可选 photoTiming，机器定义为 photo-agent-contract.ts 的 PHOTO_SERVER_TIMING_SCHEMA / decodePhotoServerTiming。仅传当前请求计时白名单，无题文、身份、地址或模型凭据；空 content 的诊断帧不计作首内容。正常和异常终态前均发送最终诊断快照。旧客户端忽略该字段，新客户端兼容字段缺失；无迁移，可独立回滚，不改变 done 的 BatchView。

该诊断的 `before_handler` 单独表示拍题路由中间件至业务拦截器的耗时（含 guards）；其余 `*_at` 与 `elapsedMs` 仍从业务拦截器开始，避免更改已有计时含义。它不覆盖请求到达应用之前的网络/反向代理，也不能单独等同于鉴权耗时。

仅诊断快照的 delta 带 `diagnosticOnly=true` 和空 content；前端保留当前预览。普通空 content 仍按原有预览重置语义处理，诊断帧不计入首内容时间。


### #1296 桌面拍题完成后返回批次

从桌面上传批次开始的同题辅导在保存后留在原会话，学生可主动返回同一批次。授权后的 `BatchView` 候选可带 `coachingCompleted?: true`，由本人关联拍题会话的已保存完成回执投影。字段定义见 `backend/src/student/photo-study/photo-study.types.ts`。旧响应缺少该字段时照常显示既有的继续学习入口。该投影不改变原题判定、收录状态或掌握度。前后端可独立回滚，无数据迁移。

## 行政班归属学校

超级管理员从管理工作区进入「班级管理」，查看指定行政班并设置归属。已有班级列表、详情及通用编辑接口保持原契约。

| 方法 | 权限 | 结果 |
| --- | --- | --- |
| `GET /api/classes/:id/school` | 当前 `admin_super` 与 `class:view` | `{ school: { id, name, code, status } \| null }` |
| `PUT /api/classes/:id/school` | 当前 `admin_super` 与 `class:edit` | 接收必填的 `{ schoolId: number \| null }`，返回同一投影 |

首次归属或改绑须选择启用的学校。已关联学校停用后仍可回读，重复提交相同归属保持原关系和时间戳。明确保存空值可取消归属。不存在或已停用的新目标返回 400，教学班及不存在的班级返回 404。只有行政班的学校字段变化。

新增可空外键，存量默认空，没有数据回填。回退应用时保留新列与已有归属，旧应用照常读取班级。只有确认可以丢弃已有归属或完成备份后，才可另行移除该列及相关约束。学校维度的 LearningAccess 与教师列表行为沿原合同。

## 学校档案与教师任职

管理工作区的「学校与任职」仅向当前 `admin_super` 开放。`SchoolOrganization` 通过 `/api/admin/school-organization` 提供以下接口，公开字段和输入约束见 `backend/src/school-organization/school-organization.contract.ts`。

| 方法和相对路径 | 操作 |
| --- | --- |
| `GET /schools` | 按 `query` 搜索学校名称或编码，按 `page` 分页 |
| `POST /schools`、`PATCH /schools/:schoolId` | 新增、编辑和启停学校。编码在去除首尾空白后全局唯一 |
| `GET /teachers` | 按 `query` 查询启用教师，返回最多 20 个标识和名称 |
| `GET /schools/:schoolId/appointments` | 按 `page` 回读该校任职，包括离职记录 |
| `PUT /schools/:schoolId/appointments/:teacherId` | 任命或恢复启用教师的任职，重复提交复用该校与教师的唯一关系 |
| `POST /schools/:schoolId/appointments/:teacherId/leave` | 标为离职并保留关系历史，重复离职返回原记录 |

任职 `role` 为 `teacher` 或 `school_admin`，只记录该校职责。学校和任职的 `status` 为 `1` 或 `0`，分别表示启用／停用、在职／离职。停用学校可以回读与办理离职。新表零回填，既有班级、账号和授权保持当前数据库结构。应用回滚时一并撤回新页面与 API，保留新增表及已录入档案，重启旧版本无需降级数据库。

## 教学班共享邀请码

教学班与成员事实由 [TeacherClassSetupService](backend/src/teacher/teacher-class-setup.service.ts) 持有。教师和学生入口的校验从对应 Controller 读取。

| 方法与路径 | 输入及回执 |
| --- | --- |
| `GET /api/teacher/class-setup/classes/:classId/invitation` | 当前启用且为班主任的拥有教师读取 `{ code }`。只有教师自建且启用的教学班提供共享码。返回禁止缓存。 |
| `POST /api/student/teaching-classes/invitation/preview` | `{ code }`。返回 `{ classId, name, gradeName, teacherName, joined }`，预览不变更成员。 |
| `POST /api/student/teaching-classes/invitation/join` | `{ code, classId }`。确认时复核邀请码、班级、负责教师及暂停状态，使用同一成员写入并返回 `joined: true`。 |

共享码接受大小写、空格及分隔连字符，支持多名学生使用。班级年级为展示信息。邀请码不可用、班级停用或确认对象变化时学生收到 404，成员保持原状态。成功只确保唯一 `ClassStudent` 为有效。教师原有直接加入仍返回原回执。二维码只在教师端本地生成，使用本站学生入口的 URL 片段携带共享码。学生需登录并明确确认。退出、移除、暂停、恢复、重置和归档管理操作沿之后的工单。

迁移为教学班补充共享码与暂停字段，行政班保留空码。应用回滚保留新增列、共享码和成员关系。恢复新版后使用原有有效码。

<a id="photo-answer-rejudge"></a>

<a id="wrongbook-verified-objective-answer"></a>

### 错题辅导文本客观题的已核验答案（#1456 阶段 B）

新生成的纯文本单选、多选和判断题在展示前独立核验。同一会话 JSON 保存规范答案、由题型、题干及按序选项计算的指纹、核验时间及可用的简要依据。核验依据文字可缺省。公开题卡及后续模型对话省略私有核验信息。题面指纹匹配时，提交按标签集合或判断值比对并保存结果，无需调用模型。

缺少有效核验记录的旧题仍按其独立核对流程处理。保留可确认的历史核验结果及候选字段缺漏时的安全复核，证据冲突、多解或不足仍可待判。需图形或学生理由的题及开放题继续执行各自的核对规则。题干明确要求理由时，作答必须带理由并独立核对，即使旧记录的理由标记缺漏。字段随现有会话 JSON 保存，无新增公开接口或数据库迁移。应用回退后旧代码仍可读取原题、原作答和既有判分回执，追加字段可由旧代码忽略。

### 拍题会话暂未判定恢复（#1456／#1410）

既有拍题会话的辅导快照按轮返回可执行的作答和继续判定操作。继续判定通过原辅导 action 接口绑定轮次与已保存的原作答请求，客户端不提交替代答案。只对符合独立核对条件的文本单选开放。原作答与复核结果并存，重复操作回读同一次复核，后续轮次和完成记录保留。无法可靠核对时保留待判，学生可前往下一题或返回讲解。跳过不产生新的作答事实。保留既有过关及完成规则。

新增字段和动作可向后兼容。复核结果写入同一拍题会话 JSON，经现有 revision CAS 持久化，无数据库迁移。回滚后原作答和完成记录仍可读取，旧客户端不提供继续判定动作。生产历史批量补判仍须先出脱敏 dry-run 并确认清单。
