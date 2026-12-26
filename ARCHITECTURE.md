# ARCHITECTURE.md —— 当前架构契约

## 拍题逐题录入与定位（#1172，实施中）

版本 3 的桌面拍题收录在业务服务中逐题持久化候选，学生主动录入后创建本人收藏记录；空白、答对与未判断不伪造成错题。选区重识别保留已录入记录，并用运行身份和批次版本隔离迟到结果。定位通过 OCR 和定位模型生成与候选 ID 关联的 `questionFrames` 显示投影；可靠关联失败时不猜测，投影不改变候选和已保存题目的原图来源。新旧客户端及接口兼容、回滚边界见 [CONTRACT](CONTRACT.md)；真实模型与原卷定位效果仍待验证。

带图题本地变更（未发布、待完整验收）：桌面题卡使用本页 `questionFrames` 展示原题区域，缺框时显示整页来源；录入时把有效的题框快照保存到候选来源中，保留完整原图，缺框时回退原图，快照不替代原始来源或保证图形完整。拍题来源的学习地图由业务服务按本人权限读取原图，发送给视觉模型；原图不写入对话或公开题库。跨页关联、真实模型与端到端效果仍需验证。

电脑版解题（#1172）沿用整页识别题面与原作答；首轮模型判定留作原始证据，题卡先显示未判断。拍题业务服务在同一页预算内，用既有官方模型通道只发送转录后的题面和选项做独立验算，并在既有工具事务内发布核实结果；未验算或无法可靠比较的作答保持未判断，完整题面仍可开始学习。手机版、录入及已开始的学习会话沿用原流程。

手机版解题（#1227，本地）：仅在 solve 批次显式选择手机解题时使用保留配图的定位，并由既有参考答案任务按本人批次和当前题框生成裁图，随题面发送给视觉模型。裁图不另存到任务回执，题框或题面变化使旧任务失效。桌面与未选择手机解题的请求仍沿用原流程；无数据库迁移。

## 拍题识别模型选择（#1109，2026-10-28，未发布增量）

拍题旧单题、v2 裁图题面、人工补录复核、定位和整页 Agent 共用 `photoStudyRecognitionModel`，只选择启用的官方 DeepSeek Flash；缺配置或失败不隐式切至智谱。输入模式只决定返回协议，不再决定提供商。普通教练选择不变；已有参考任务继续使用已保存且逐次校验的模型快照，不能通过改默认路由重写历史任务。v2 的 `source_ready` 与后台 reference owner 保留，旧单题仍返回完整卡。大图本地选框/上传重叠和整页渐进呈现尚未实现，专项耗时与发布状态查 #1109。

## 教练公共呈现（#1492，本地候选）

02C 候选（`02c-v1`）按原文顺序组合 `backend/src/rag/teaching-presentation-v1.prompt.ts` 的 OUT-01 至 OUT-18。错题普通与工具提示仅取目标、长度、答题保护、能力降级和质量检查。

V1 与错题本单题在业务确定用途后选择 `rag/teaching-presentation.prompt.ts` 的版本化规则。仅字面值 `true` 打开对应后端进程开关 `STUDENT_COACH_PRESENTATION_V1_ENABLED` 或 `WRONG_COACH_PRESENTATION_V1_ENABLED`。默认沿用旧组装，关闭后新请求恢复旧路径。固定版本的偏好只在新版受控区出现。工具仍由现有前端协议、阶段和已验证模型绑定共同限制。独立拍题、V2 和机器任务不接入新呈现；不改变教材授权、教学版本保护或学习事实。

## 教练只读呈现（#1500，03C 候选，默认关闭）

学习教练 V1 与错题本单题教练在本轮 HTTP 请求头协商可选版本。普通页只读查询当前学生可用范围，服务端时间控制有效期。授权只在当前页面与登录会话中生效，切换身份时丢弃迟到的响应。两个学生控制器在资格查询与实际请求中共用服务端范围判定。默认沿用单账号限时准入，显式选择全员后向登录学生返回短期可续期的范围，关闭则不协商。能力头本身不授予资格。业务层沿用 02C 用途与答案保护，选择实际模型后才将已验证的呈现能力附加到系统消息。普通路由按每次尝试选择，Agent 以本轮绑定可用能力的交集为准。机器请求和其他入口不加入该协商。配置与降级见 [只读呈现契约](CONTRACT.md#教练只读呈现扩展)。

模型只提供 Markdown 原文与可选的成对元数据。现有会话保存原文，Agent 的偏移仍以原文计。两个页面的助手文本区域共用局部解码器，经原富文本渲染和字段、索引、阶段、来源校验后生成只读节点。未知或不完整的块保留基础内容。只读呈现无法提交作答、授予完成资格或写入学习记录。

电脑端 V1 与错题单题通过原资格及模型路由协商同一种可选绘图能力。普通回答由模型声明图元、变量与表达式。已核验的 Agent 路由另外提供一个可选终态工具，一次收齐原讲解和绘图参数，验证后写入同一种正文声明。它不执行学习操作，不占用答题回执，也不要求模型续调。`coachComponents` 只识别独立声明，`coachScene` 校验受限算式并采样，`CoachScene` 负责绘制与本地交互。模型讲解和声明保存在原消息，页面不推断题意、不核改数学原文。移除消息或撤权后释放图形与播放状态，刷新从原参数开始。沿用原有静态工具和题卡，不新增工具续调、判分、学习记录或数据表。

电脑端两教练已获交互绘图资格、不需要检索、报告或专项验算的全新讲解轮，在同一次模型请求中选择文字、交互图或原教学工具。学习教练仍按原条件提供独立练习。`required` 要求作出选择，具体形式由模型决定。`reply_in_text` 逐段解码学生正文，完整校验后沿原消息保存。服务端把匀速竖直圆周运动的单幅高度图和联动图展开为同一种画布声明。时间以秒或周期数表示，高度以地面为零，标出一圈首尾及最高点。新生成的这两种图在声明前附上由运动参数得到的等高时刻和极值范围。原讲解与观察建议单列保留。电脑端仅在图已挂载、图形参数与核对说明完整匹配且原讲解是独立的文末段落时提供展开，不按模型措辞修改正文。只有新绘图调用检查滑块与对应横轴是否混用时间和角度，冲突时保留模型讲解。旧图按原声明解释。文字与交互图均不触发工具续调。既有教学工具仍按原回执和待答规则执行。提示、拒图、旧客户端、检索、提交、特殊文本过滤及中断恢复保留原路径。资格撤回时同步撤销新增选择，沿用现有消息结构，无需数据迁移。

[构造与读数](backend/src/learning-core/coach-agent/coach-construction.ts)从共支点定长段、方向和唯一转角求位置、距离、极限和可操作范围。自由图仍可独立使用。需要核对两次读数时，校验器和页面复用相同的采样、边界和显示精度。核对说明与原讲解分区保留。连续讲解时，模型根据已有对话判断是否换例、留出尝试或结束。课堂进度及判分仍由业务服务决定。

两教练的[全员自动配图](backend/src/student/coach-illustration-daily.ts)由业务端保存独立授权。超级管理员显式打开后，绑定已核对的教学模型、路由修订和已有生图通道。仅在全员组件资格有效且未配置名单批次时使用。全员模式不设个人或全站日限额。业务服务在 PostgreSQL 事务内以共享锁核对开关版本，按回复唯一引用登记请求，防止同一回复重复发送。北京时间日期仅用于记录，跨日不阻断派发。图片保存在独立私有目录，网关不存授权或请求记录。

两教练可在上述选择中另用[情境插图](backend/src/learning-core/coach-agent/coach-illustration-tool.ts)。学习核心只把已知场景与风格映射成固定描述。[学生服务](backend/src/student/coach-illustration.ts)独立核对学生、教学路由和生图服务授权，在主回答完整保存后派发。一次性名单模式另按本人、教练和批次占用名额。生成与手动生图共用[已有本机传输](backend/src/student/coach-image-transport.ts)，只发一次固定描述，不调用手动写消息的接口。教学数据库和私有文件由业务端管理。图片只用于建立情境，精确图、读数、证明和判分不依赖它。未授权、撤回、失败或重启均保留可读的正文。[单次验收](backend/src/student/coach-illustration-trial.ts)复用独立的验收批次，按本人身份、目标和时限另核权限，数据库先行占用每个教练的请求次数，不改变常规授权。

限时合成验收走[单账号契约](CONTRACT.md#03c-单账号限时验收1500)。指定学生只能在两个原路由的显式验收模式中启用，不挂载普通会话、自动学习地图或恢复任务。学生服务按一次性绑定和原题归属授权，以 PostgreSQL 的唯一批次、每教练一次原子占用和截止条件控制请求。验收只发送两个服务端固定合成输入，复用 V1 对话、错题原题讲解与正式只读渲染。回看来自独立验收记录，撤回清除回答、保留占用。无状态网关只做官方路由、可用额度、模型和文本边界检查，不持有学生标识，不访问业务库，不尝试备用。

## AI 教练轻量 Agent（#1082，实现候选，未发布）

电脑端双教练在业务后端共用 [计算工具](backend/src/student/coach-calculator.ts)（#1602）。普通问答、学习项目和错题自然讲解由模型提交原始算式、数列和显示要求。Agent 使用终结工具 “calculate”，兼容文本和同步接口提交相同结构。工具核对当前题干或允许沿用的上一问、原题，复用精确算式引擎和十进制统计，在输出前生成数值、比较结论与表格。仅保存核算后的正文或无法核实的提示，不新增工具副作用、数据库字段或对外消息协议。提示、分步、题卡判分和整页拍题保留各自流程。

图形工具的输入在共享 Runner 中执行前验证，普通教练和错题自然对话复用相同受限几何及图表规则；无效图只向模型反馈错误，不产生展示回执。前端渲染复用 `learning-core/coach-agent/diagram` 规则，旧 Markdown 图形保留兼容解析；发布归档及构建指纹包含共享目录。整页算式只对明确的纯计算格式要求独立候选，共同条件或依赖有歧义时不按编号强制拆分。旧整页记录通过原图建立独立待核对批次，保留原记录和历史；收录仍由原 owner 和用户确认控制。验收和线上状态见 [合同](docs/specs/2026-10-30-coach-diagram-photo-split.md)及 #1082、#1109。

国内发布配套（#1082）：固定发布入口首次将已批准的默认 `deepseek-direct / deepseek-flash` 凭据在服务器内迁入权限600的网关配置，配置 `coach-deepseek` direct 非思考路由并接通 V1/错题入口；不改原模型记录，不给网关数据库访问。校验默认身份、官方端点及无备用关系后才写配置，后续发布按私有配置标记跳过提取，不重开管理员关闭的开关。发布失败恢复两端环境与原网关版本；正式能力探针仍是启用前提，配置成功不等于业务验收。普通聊天识图使用独立 `STUDENT_CHAT_IMAGE_AI_GATEWAY_ENABLED`：缺省兼容继承V1，国内这次仅启用文字工具时显式关闭识图迁移，保留既有GLM通道；显式启用识图网关后仍需自身alias，错误不跨通道回退。

拍题仍保留原有 DeepSeek/智谱官方目的地校验，其模型选择不受普通/错题教练的网关开关影响；按请求用途在发送前确定通道，失败不跨通道回退。拍题专属辅导阶段沿原阶段与官方模型快照执行；collect 整页录入的新增工具入口见下方 #1109。普通和错题自然对话继续使用已验证的网关 Agent 绑定。

卡片提交上下文由业务 owner 按原 presentation 身份从已授权会话的服务端消息独立恢复，不受普通 12 条/错题 14 条历史窗口影响。Agent 路径按消息 ID 去重并保留完整工具调用/结果配对；普通与配置教学的文字兼容路径通过内部 `coach-ui` 上下文保留完整公开 UI 和原始收据，不沿用普通对话裁剪或题目长度上限。该标记不属于公开协议，客户端不能指定；不传私有模型绑定或工具执行凭证。

普通教练的初始检索与后续工具检索共用本轮来源编号；完整来源元数据、初始教材上下文及其范围与工具收据在 owner 事务内保存。失败恢复仅构建历史，重验原范围与教材授权后沿原上下文及编号读取，不重复初始检索或已完成工具检索；旧缺失快照的过程保留内容但拒绝续跑。

同版课文续讲在普通 V1 与固定指令入口共用同一份精确 RAG 正文。该轮只向模型提供当前片段和来源标识，不回放旧轮的教材检索回执及基于该检索生成的旧答复，不用来源卡预览替代正文，不开放宽泛检索工具；范围随初始上下文保存，同轮重试继续沿用。其他工具、历史保存和会话授权照旧。

普通 V1 单册数学 PDF 的性质与判定问答在检索层分别核对同版页级定理，来源解析重验文档身份和原页。模型只接收已核对的本轮片段，引用卡由服务端依据这些页生成。紧接的原页追问直接展示已核对的物理页，任一方向证据不足时返回教材依据缺口。沿用现有会话保存和原件授权接口。见 [#1404](https://github.com/qshanx/xiangyang/issues/1404)。

普通 V1 教练与错题自然对话复用 `CoachAgentRunner`，由模型自主选择 `search_learning_material` 和 `present_learning_ui`，也可直接回复。Runner 只持有单次执行上下文、工具声明和预算，经 ChatCompletionPort / 无状态 Gateway 访问模型；会话归属、检索授权、消息和提交仍由原业务 owner 管理。拍题专属辅导阶段、课程五步及 V2 独立聊天不迁移到该循环；没有可用教材范围时不开放检索。

`StudentCoachAgent` 在本人 ChatSession 的事务锁内保存 ChatMessage 的可空私有 `agentState`；错题沿用 conversation JSON 与原 CAS。工具执行凭证和 UI 一起保存后才发布，取消与迟到结果重验当前执行身份；卡片提交从持久化卡片还原选项或填空，绑定用户、会话、卡片、块、版本和请求身份。诊断及练习卡片收据不产生正式评分、订正、课程完成或掌握事实。

普通教练和错题自然对话已保存提交的失败续答在原消息上恢复：原 owner 的事务锁或 CAS 内领取新 runId，继续原正文/工具结果，普通教练保持 create-only 回答身份与证据事务。错题原位恢复清除派生整理结果、重置游标并撤销旧整理租约，保留原题文本与图片转写后重新分批整理。前端从安全投影恢复原提交，复用消息与独立输入框草稿；配置不支持继续时保留原内容并拒绝文字降级覆盖。原练习协议复用既有多选、判断、多空题卡解析和校验，不把诊断选择改作正式题型。

组合卡片增量（#1082，2026-10-28，未发布）：v2 同一次呈现的可答块构成一个完整答案组，原两个 owner 全组校验后一次原子保存回执与一个逻辑对话轮次；幂等指纹规范化答案顺序，保留原始回答。未知提交结果先读取权威历史，失败续答复用原消息。v1 历史继续逐块提交且保留旧指纹；缺省/v1 客户端仅获得含已保存回答的安全文字投影，不发送无法消费的 v2 UI 或重试数据。工具输入目录、模型配置、数据库边界和学习事实不变；兼容与验收见 [组合卡片 Spec](docs/specs/2026-10-28-coach-group-cards.md)。 普通页历史回读与发送共享操作代次，迟到回读不得替换较新的消息；跨版本恢复的旧端文字投影仅发生在raw持久化之后的公开输出层，原消息身份、模型正文与工具账本保留。

原生单选提交继续走既有 LlmService 独立核对链，不进入 Agent 对话生成；普通与配置教学两路均以绑定题卡识别。求解仅提供原题干与实际选项标签集合，原答案/理由保留，服务端使用规范化选择标签比较；无法核对返回带相同作答要求的新尝试，不让对话历史影响参考标签。

唯一公开协议为 `learning-core/public/v1/coach-agent-ui.ts`，包含 JSON Schema、解码、文本投影及类型。客户端显式协商 `agentUiVersion: 1 | 2`，通过新增非终态 `agent_ui` 事件及原结束/历史消息读取安全 `agentUi`；私有工具凭证不出业务层。Vue 共享组件按正文偏移渲染受控选项、填空、流程、步骤和现有数学图形，草稿按用户/会话/卡片/版本隔离。旧端继续文字投影，已有多选、判断、多空、语音和专属学习流程保持。

超级管理员通过现有模型管理的合成工具探针生成可空 `AiModel.agentCapability`。准入绑定模型配置指纹、alias、Gateway route revision 和实际模型；相关配置改变后证据失效。工具调用及工具历史禁止自动 fallback；首期仅启用已验证的 direct 网关路由，未验证的 LiteLLM 转发拒绝 Agent 请求，普通聊天兼容路径保持。direct 路由可显式配置 `disableThinking: true`，仅该路由在上游请求中固定 `thinking.type=disabled`，并将此选项纳入 route revision；默认不改请求。DeepSeek 默认思考模式不支持 required 探针，首期工具路由使用非思考模式，不在业务 Port 中接入推理轨迹。含图请求另验图文工具能力。关闭能力后保留 UI 历史和原始提交，不删除新增 JSONB 列；部署顺序与验收合同见 [Spec](docs/specs/2026-10-22-ai-coach-agent.md)，实际模型及完整路径验证结果登记 Issue #1082。

A0 补齐（2026-10-23，PR 候选，未发布）：模型 owner 在配置了备用模型时分别执行两份独立工具探针，以两行 updatedAt CAS 在同一事务保存证明，并由主证明引用备用证据身份和指纹。开始 Agent 执行时复核当前主备关系、两份证据和 alias；备用撤销、重验、配置变化使组合失效，不新增自动切备。模型用途也纳入指纹，非 chat 模型不能持有可运行的主备能力。证据 v2 记录探针/样本版本、运行来源与 configured modelCode；`response.model` 仅标为供应商报告标识，不证明不可变模型版本。本机 HTTP 合成证据禁止作为业务准入。

既有普通消息/错题 owner 将模型 ID 和完整主备能力快照存入私有 `agentState.binding`。失败续答在模型调用或等待卡片结果复用前比对原快照与当前有效组合；重新核验也不能悄悄迁移旧执行。无绑定的历史仍可读，但不自动续跑。没有新增 Schema、公开 UI 字段、工具或 A1 业务入口；兼容与回滚见 [契约](CONTRACT.md)，本地证据见 [A0 记录](docs/acceptance/2026-10-23-issue1082-a0-review.md)。

原生错题自然对话的拍题来源仅约束官方候选模型与主备目的地，不等于拍题 session 专属阶段。`WrongQuestionConversationSession.owned()` 继续拒绝现代拍题 session；已收录且无 session 的原生对话可使用已验证 Agent，含图仍要求独立图文证明。已有完整学习地图后，流程图请求不重新附原题图；明确重画原题几何关系仍附原图。Agent 提示使用工具的诊断、流程、步骤和数学图形协议；专属拍题辅导阶段、旧裁图识别/参考及原生练习判分继续原路径。collect 整页录入按 #1109 接入。

## 整页拍题 Agent（#1109，实施分支，未发布）

#997 手机从错题本发起的收录共用既有单题结果页。单页复用手机题框定位和按题解答。多页由拍题 Agent 顺序归并明确属于同一题的配图和原作答，保留三页及同一候选身份。完整候选沿现有按区域识别与参考答案链路处理；本人校验、版本、回执和正式收录仍由拍题业务服务负责。用户主动点「加错题本」才写入错题。


#1145 本地变更（未发布、待完整验收）：整页核对保留同一页面和拍题候选 owner；答错题仍由 WrongQuestion owner 保存，答对或待判断的显式收藏由 `photo_saved_questions` 独立引用本人候选及目标错题本。收藏不创建错题生命周期和错误次数；错题本投影将其标为收藏题，辅导复用本人 PhotoStudySession 与原图，不把辅导显示当作订正或掌握。批次、回执、版本检查和本人授权仍由拍题业务服务负责。新旧接口、迁移和回滚见 [CONTRACT](CONTRACT.md) 的整页拍题 Agent。

collect 批量录入复用 CoachAgentRunner，模型通过拍题工具提交全页候选或无法处理的原因；该入口直接替换自动定位，失败提示人工框选。错题本桌面、手机和空列表的新录入按钮统一进入此 collect 批量路径；继续草稿及上传记录按保存的 collectionStyle 恢复，显式 manual_single 链接仍走原单题流程。原 solve/teacher/manual_single 和拍题专属学习阶段保留原流程。页面仍是 PhotoStudyEntry → PhotoStudy 与 PhotoBatchReview，没有新增聊天会话或另造学习 owner。

拍题辅导暂停（#1543）由 PhotoSessionCoach 核对点击和预读时的待处理请求，QuestionCoachingService 在写入前再校验该请求身份及学习版本。保存仍沿用拍题会话的原子版本校验。桌面端由 PhotoSessionCoach 在读回本人会话后恢复本浏览器中的文字草稿，按学生、角色、会话和阶段或题卡隔离。附件和待重试操作仍由原标签页管理。暂停不将提问或提示转成答案。兼容规则见 [CONTRACT](CONTRACT.md#拍题错题练习评估投影1055兼容增量)。

桌面整页识别（#1543）沿用 PhotoStudy 的事务与候选身份。解题首题先于文字识别返回时，在后续模型输出间隙复核已有文字证据，核实后可提前显示，学习仍等整页核验结束。增量流可按客户端请求随首个候选返回一次本人批次视图，其他通知合并刷新，终态优先。旧客户端继续按候选编号回读，无数据库迁移。

拍题页运行、模型绑定和工具回执由 PhotoStudy 批次服务持有。整页候选使用显式 source，不生成伪裁图；原图、候选、原始模型评估、人工核对和正式错题保留各自身份。用户核对命令与正式收录分别受版本和幂等保护，题面/作答修改使旧确认失效。原收录 owner 消费已经核对的整页参考，不再额外调用旧独立参考；旧 regions 来源仍按原时序。

#1145 的部分收录收尾仍由同一拍题批次 owner 管理：前端结果投影分别显示成功、待处理和勾选数量；暂存退出只等待既有草稿与位置写入并返回，不产生正式收录或终态。明确确认“结束本次”才通过既有 complete-selection 的可选结束意图，在同一事务中保留已收录候选、排除其余并进入 completed。使用完成态而非 abandoned，保留已收录题的原图与辅导入口。旧完成条件与其他采集/学习模式不变；不新增状态 owner 或数据库表。

跨批次完整题检查由既有 PhotoCollectionOwner 持有，收录服务在创建 Question 前于同一事务调用；按学生及完整题身份加事务锁，查询本人各错题本的既有记录，包括已掌握题。只匹配完整内容，不忽略符号、选项差异或必要图形；学生作答和参考答案不作身份。命中后收录事务拒绝，不新增 Question、不改原错题/归属、不把新候选绑定原错题；用户可排除新候选再完成批次。该能力与同请求回执幂等独立，不新增持久化 owner 或数据库列。

官方拍题模型使用绑定实际配置与官方地址的 ChatCompletionPort，独立 photoAgentCapability 验证图像、流式及工具往返；原教练 configured-gateway 证明不能借用。模型、路由策略或证明变化拒绝在途迟到写入；没有自动换模型。调用仍受拍题单页 45 秒/整批 10 分钟约束，Runner 上限不放宽业务预算。工具只写草稿，人工确认后的 collect 才创建正式错题，不产生成绩或掌握事实。

新增列、公开接口和兼容回滚见 [契约](CONTRACT.md#整页拍题-agent1109)；完整最低保证见 [Spec](docs/specs/2026-10-26-photo-page-agent.md)。实际模型、数据库、浏览器与发布证据分别记录 #1109，源码接通不表示模型质量已验收。

## 构建产物发布边界（#1083，本地实现，未上线）

`scripts/local-release.sh` 在独立源码 checkout 中经 local-ci 构建，仅打包 dist；`scripts/release-artifact.mjs` 持有发布包格式、版本/参数绑定、Ed25519 验签和受限文件写入。默认由本机经受限 SSH 直接传包，发布权限来自操作人执行命令及 SSH 授权；发送前查询 GitHub 最新 local-ci 状态，包内携带同 SHA/tree 的签名 CI 成功证明，服务器独立验签。可选 --via-github 仍由原有 production 工作流审批及传包。服务器负责 current main、摘要/签名、Linux 依赖、Prisma 和原有备份/迁移/应用回滚。Mac 原生依赖及业务数据不跨此边界；签名产物失败不回退编译。无需数据库/API 迁移，旧 SHA 发布兼容；启用和操作边界见 `docs/GitHub-CI-CD发布手册.md`。 国内前后端签名产物可声明仅替换应用；服务器核对已部署依赖和 Prisma，不一致时停止，不回退常规发布。该路径只切换 dist，失败只回滚应用。 后端健康接口从当前进程读出启动时加载的提交，前端回执与 dist 同步切换，从公开入口校验首页和入口 JS/CSS。两份版本记录随各自组件回滚。打包校验后的压缩包可按 SHA256 原样进入既有传输通道。自动样式发布以两个实际运行版本的累积差异为依据，并在服务器重新判定。


仅前端源码发布与前端构建缓存共用 `scripts/local-ci-build.mjs` 声明的仓库内共享输入。源码发布从同一部署提交归档 `frontend/` 和该范围，构建缓存按同一组输入内容失效。前端构建和本地归档验证共用 TypeScript 的相对共享导入解析，错误给出导入方和应加入的边界。签名产物入口继续直接使用已验证的构建产物。

## 拍题 OCR 坐标约束（#1066，已部署基线，专项验收待完成）

同一栏目下的独立选择任务仍逐题生成 candidate，每题沿已有单题 card、reference 和收录目标流转；不引入组内子题 Schema。定位模型按独立作答任务区分共享栏目与依赖小问，OCR 字母/编号不作为确定的题目身份。拍题专用解析、识别及参考/收录消费入口复核单组选项，避免重复标签或超限选项被旧通用解析截断后继续使用；历史题卡不回填，只在新的消费动作中拒绝坏结构。收录页面按各 candidate 的 options 显示选项卡，前端不从混合 title 临时拆出新的学习对象。验证与未完成原图路径见 TEST-PHOTO-INDEPENDENT-CHOICE-001。

拍题定位通过现有 OcrService 的只读 `recognizeImageLayout` 调用既有 OCR HTTP 服务；不调用教材入库，也不写知识库、题目或学习事实。契约入口见 [CONTRACT](CONTRACT.md)，本切片验收见 [OCR 修复 Spec](docs/specs/2026-10-22-photo-ocr-release-repair.md)。OCR 返回真实文字碎片坐标，定位模型选择行 ID；`photo-grounded-regions.ts` 校验重复 ID、锚点和跨题覆盖，业务服务再生成像素题框。文字碎片不等于独立题目，OCR 字符识别不作为参考答案真值。坐标不可用时仍沿用既有定位分支；无法可靠分题时保留人工调整，不承诺自动全对。

Linux 使用可强制结束的子进程运行现有 Tesseract；20 秒预算包含模型初始化，取消时 SIGKILL 回收进程。macOS 保留 Vision 优先及同预算回退。图片处理不新增数据库、外部供应商或学习状态 owner。

桌面整页解题由 `PhotoPageAgentService` 接收首轮视觉模型题卡。模型明确从当前图片看到原题、题面完整且选项齐全时，最终保存不依赖 OCR 或再次读图。已取得的高置信仅作答证据可以否决新题，缺关键条件的题不会进入参考求解。旧模型回包仍沿用原题干核验，题框定位与续页关联沿用既有入口。此变化仅涉及内部模型工具字段，无客户端或数据库迁移。

桌面整页解题首次识别四选角度题时，业务服务可从已闭合的模型候选提前发起单次 OCR 布局核对，复用整页预算。印刷题号或匹配的题干开头确认本题起点，相邻印刷题号确认下一题起点。各方向独立核对边界内的选项，只采信唯一完整行；少量选项字母模糊时须有同一行的四个高置信角度值及对应的排版与字母证据。模型选项只匹配到上题行且本题行无法核实时，候选保留待核，提示重新框选本题。原图、历史会话与客户端接口维持兼容，无数据库迁移。

整页定位后，拍题 AI owner 对包含至少 16 个完整 OCR 碎片、且裁图长边小于原图长边 80% 的范围最多追加两次局部复核。密度只决定是否值得放大，不决定题目身份；沿既有裁图、OCR 与同一定位模型重新分组，局部像素坐标精确平移回原页后才交识别 owner 一次性保存候选。仍密集的子范围优先于下一处原范围，总复核次数不因层级增加。已有共享材料的范围不自动重裁；局部仍是一题时保留原范围，无效分组保留原候选供核对，取消与超时继续抛出。所有调用共用原单次 45 秒和批次 10 分钟预算。原图可见但 OCR 漏掉的内容仍须由模型以既有材料框补充，不能据 OCR 字母推测正文。

独立参考仍只消费不可变题干、题型、选项与图形条件，不读取学生原作答。语言类最佳选项按句意、语法及通常语境判断，不强求计算等式；明确依赖缺失图文或同样合理选项无法区分时继续拒绝参考完成，不放宽收录门槛。

部署复用现有 OCR 镜像源码，增加只服务拍题坐标的双槽候选实例。发布前以合成图片检查坐标及旧文本 HTTP 能力，再切换 `PHOTO_LAYOUT_SERVICE_URL`；原 `OCR_SERVICE_URL` 和试卷评测批准的地址保持不变。未配置独立地址时拍题兼容使用旧 OCR 地址。local-staging 将两个地址都固定到该实例的隔离 OCR 端口。失败通过私有回执恢复上个拍题地址和槽位，不停止原文本 OCR；操作仅由固定国内发布入口调用。2026-10-24 已部署基线及服务/入口只读复核见 [#1066 发布记录](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6372711910)；运行通过不代表原图分题、人工调整或学生端专项验收完成。

## 错题学习体验（#1066，2026-10-13，集成中）

#1543 的换题保护由原生错题辅导页和拍题会话页分别执行。一次快速连点只发送一次换题请求，独立追问和解题图片不随快捷换题发出。复网和恢复前台时通过原辅导记录核对进度。拍题会话对尚未确认的操作限次回查，按请求标识、题卡和回执确认。原生错题核对同阶段的原请求与用户消息，再确认对应助手回复或与题卡、答案一致的判分回执。自动回填的追问随原请求记录，回读确认后只清除尚未编辑的自动回填。没有回执时保留待确认的输入，手动重试仍复用原请求。判分和完成以原服务端记录为准。

拍题识别与收录复用私有 `photo-subject.ts` 的固定学科归一化；不可靠或目录不存在的学科落为可空 `Question.subjectId`，不默认数学。`CollectionCommand.targetNotebookId` 与 `PhotoCollectionOwner.create.notebookId` 接受 null，表示先收录到总错题本；非 null 仍复核本人本归属，批次版本和目标同一事务 fencing。后续归档仍只由现有 notebook owner 修改归属，不能修改题目身份、作答或学习事实。沿用已有可空列，无 Schema 迁移；旧客户端传具体本的行为兼容。

2026-10-24 修复：WrongBook 列表在手机/电脑共用显式选题归本状态，由错题本下拉底部“整理错题”进入并替换原工具栏，调用既有 notebook questions PATCH；新建本复用既有对话框及 POST，创建确认后再归本，归本失败保留选择和新目标供重试。筛选不产生归属写入，身份变化清除选择。PhotoStudy 确认本次所选题全部收录成功后返回错题本，不再挂载个人归档组件；单题与批量成功回执后的读取失败仅重读，部分失败或未知结果保留恢复。返回携带的成功ID只作列表回读完整性标记，缺行提示重读，身份变化清除；学科、归属、题目及学习事实仍只取自本人服务端记录，不由路由标记或识别草稿提供。精确版本的发布与界面验收结果另记 #1066。

单题辅导继续由现有 coaching owner 保存状态。私有 `wrong-question-card-protocol.ts` 绑定已完成的当前 practice 助手题目；自然会话的显式作答经独立核对后将反馈和 `practiceSubmissions` 同一 CAS 保存，客户端仅凭服务端收据锁定提交。开放/不规则题只保留任务身份和题干，以对话输入显式提交，不猜造选项。损坏题卡自动修复一次，失败保留普通讨论/换题出口。

拍题兼容 owner 仅把完成一次协议修复仍无效的 `dialogue_invalid_payload` 转为保存的安全讨论回执，清除技术 pending、保留原答和旧轮次，不产生评分或完成资格；传输、权限、取消和未知失败保持原恢复边界，旧错题入口不改变其错误协议。

拍题填空变式的作答接受时间由 `QuestionCoachingService` 在首次保存 `dialoguePending` 时生成，随后随同一请求转存到 `learningRequests`。快照按请求、题卡与原答核对后读取该时间，判分模型和完成条件不使用它。沿用原有 JSON 存储，旧版本可忽略新增的可选字段，无需改表或迁移。

练习模型回复的有界校验复用 `dialogueProgress` 对本次已校验 assessment 作只读投影，提交当次首次独立正确后的下一题仍须开放作答；规则不再只检查开始/换题时的旧进度。保存 owner 的判分、结束及防线不变。拍题普通聊天只在显示层复用共有题卡拆分器隐藏协议，合法题干/选项只读展示，不改原始历史、朗读身份或新增提交目标。

`validateDialogueTurn` 在 ask 分支先校验显式题型与 responseMode/单多选标记一致，再保存同一份可作答字段；矛盾输出触发既有一次修复，不保存无法提交的题目。无显式题型的旧协议仍按原规则推导，非 ask 的附带题目仍忽略，不改变评分、停止或完成规则。

错题辅导学生目录收敛为讲解、费曼、变式三个阶段，历史 review 数据和课程五步保持兼容。`completion` 只表示本次辅导结束；自然会话与拍题会话各由自己的 owner 核验真实正确作答收据后保存，不能写长期掌握或原题订正。错题本 reader 只投影 `coachingCompletedAt` 摘要。

`learningMap.steps` 是原地图的可选顺序阅读产物，使用既有 POST map 和状态 owner 保存；首次点按钮按已保存正文重组，后续复用，原地图流式完成不额外等待步骤模型调用。无可靠顺序或生成失败时保留原图。CAS 拒绝旧版本回包；不建立第二条学习状态或逐步判分链路。普通讲解仅调整表达提示词和完整性保存，不固定栏目模板。

拍题和两种辅导图片入口复用端侧 `photo-upload-image.ts`：超过8MiB或长边4096像素时优化，目标不超过8MiB；成功结果按原始 File 身份复用，网络重试不重新编码。服务端各入口统一10MiB硬上限、80百万像素与单边20000像素限制，并校验真实格式、单帧和完整像素解码；仅验证原始字节，不改变请求哈希。端侧处理失败保留原图供重试或移除，不静默上传失败产物。

`wrong-question-learning-session.ts` 拥有辅导附件与主拍题的本地传输意图：prepared Blob 经同一私有 IndexedDB 事务持久化后才允许发送，sessionStorage 只存小元数据、请求身份及随机作用域。拍题辅导仍用既有`:pending`传输键；普通错题的旧PendingSend保留`:pending`，其multipart/action传输用独立`:intent`键。主拍题通过 `createPhotoCaptureUploads` 按 batch 保存剩余页上传队列，确认一页后持久移除该项；丢响应仍用原 requestId 重放，恢复或明确移除期间锁住新上传。普通错题的上传requestId、发送requestId、阶段、说明与准备字节一起恢复；确认imageId后先持久action元数据再释放Blob，成功发送才清意图。恢复保留文件字节/名称/MIME/mtime；sub/role变化、身份失效、取消和迟到回调由同一身份与代次围栏隔离，建批次返回前也检查入口身份。缺失或无法读取附件明确停止恢复，阻断标记跨刷新保持，只有学生明确放弃或重新选图才清除；临时字节不是学习状态或事实权威，已上传辅导附件仍复用服务端imageId。

## 原生单选题作答核对（#938，2026-10-04，修复候选）

StudentService / ConversationContext 从同会话、当前轮之前的已完成助手消息解析题卡，私有 BoundCoachAnswer 保留题目来源与本次选择。LlmService 对原生单选作答只把绑定的题干与选项传给现有模型 Adapter 或 ChatCompletionPort 独立求参考标签，不传学生答案、历史评语、教师提示或 RAG 节选；再由服务端比较标签并输出一个固定结论。求解协议不合格、答案不唯一或调用失败保留待核对，取消保持取消。待核对回复通过现有题卡协议追加同题的新尝试，ID 由服务端生成；仅用户显式提交后重新绑定保存来源并核对，不自动重试或覆盖历史结果。该路径不新增成绩、掌握、题库或数据库状态；填空及自由过程仍走原有对话，真实模型语义验收单独记录，不能把标签协议回归称为数学真值证明。

错题三阶段入口（旧四步兼容）的对话练习仍由私有 `QuestionCoachingService` 单独保存 `dialoguePractice`、请求收据与版本。分析层的新题校验与owner保存前防线共用既有练习模块的完整题目判重函数；合法新选项与真重复采用同一规则，避免准入通过后再次按通用题干误拒。题目明确要求步骤或检验时，只有本轮学生原话满足全部要求才能完整答对；数值正确但要求未完成使用 `unclear`，严格 JSON 验证要求 `explain`，同一 owner 保存反馈并保留当前题供补答，不另建状态或改用老师示范补足学生证据。公开练习投影只增量携带已保存评估的 requestId；PhotoSessionCoach 在接受权威快照后统一按题号和请求编号清除已评估草稿，覆盖提交、同步和暂停预读；暂停替换作答时本地保留明确公共输入来源，核对已评估后清空并持久化空草稿，避免被暂停命令再存回后端。独立聊天及来源未知旧记录保守保留；暂停消费但未评估的答案仍保留，字段缺失时不推断评估。进度仍按每道不同题的第一条 response 派生，同题补答不追记首次独立正确、不新增评估题数；两题独立正确、三错及五题上限和显式换题、暂停规则保持不变。此修复候选的真实模型及界面路径需按 SPEC-1020 最终精确版本另行验证。

默认开始或换题（#1055）由既有出题服务随机选定单选或填空，并将本轮要求同时传入系统协议与返回校验；校验标准化 questionType 与 responseMode，保证默认填空进入共享题卡而非旧无类型开放讨论。模型偏离题型只沿用原有一次修复；耗尽后分析服务失败，拍题 owner 按 #1066 安全讨论回退，保留未评估答案，不制造评估。当前输入明确要求题型/证明/解释时保留优先级，已有一次独立正确仍要求开放检验；普通追问和作答后的教学判断不套用默认换题校验。电脑版拍题明确可独立验算的三位数数位填空在首次默认变式沿用单空，出题和判分共用题面解析，具体规则见 [CONTRACT](CONTRACT.md#拍题错题练习评估投影1055兼容增量)。其他默认题的随机选择不绑定原题类型，也不承诺有限样本均分。没有新增状态、端点、工具框架或调用预算。

## 私有错题本容器接入（2026-09-26，本地，未发布）

学生 notebook controller/service 负责本人本目录与名称创建；`WrongQuestionNotebookOwner` 在 correction owner 内事务化修改题目 `notebookId`，复合外键限制题与本同用户。实体本不是学科或生命周期 revision。旧列表 reader/兼容 DTO 增加可空 notebookId，保留其原授权和学习事实。手机目录消费真实 ID；详情再显式进入既有教练，不以查看详情记为学习完成。拍题三模式、改名/删本与题面版本管理仍为待集成范围，不能据此段宣称已实现。

## 学生选书与 PDF 原页问答（#1457，本地候选）

教材后台接收 PDF 原件，按物理页建立不可变的候选版本。文字层保留原页边界，只有需要识别的页进入 OCR。基础版本在原件、逐页来源、向量代次和抽页检索都验证后才发布。教师复核的知识点、图题关系和完整正文属于同册的增强版本。旧版数据的回填继续执行 ADR-0016，已保存的引用保留它原来指向的文件和版本。

普通教练从首问识别学科，由会话服务读取学生档案年级，并在该学生有权访问的已发布教材中选择。课程、任务、学习项目和学生明确设置的教材沿用各自绑定。多版匹配时沿用该学生本学科最近一次仍可选的教材，否则请学生选择。各端通过 ContentCatalog 读取相同的可用性判断。ContentSupply 的就绪检查与检索共享文档版本和向量代次，引用保留能够核实的 PDF 物理页。知识库的发布状态、存在检索候选、答案最终附有原页是三个独立事实。

学生 V1 的普通问答、学习和 Agent，以及 V2 的教材问答，都在保存答复时记录教材范围、读取方式、候选数、最高分、已核实原页数和最终引用数。最近一次检索最多保留五个候选的文档、版本、分块编号和物理页范围，原文和学生问题不会复制到统计字段。缺少引用时记录原因，Agent 重连复用已有记录。旧消息的未知字段保留为空。教材后台按管理权限汇总两版教练最近七天的使用，每册引用由最终保存的同版原页归属确定。AI Gateway 继续只承担模型调用。

### 电脑端 V1 的对话教材（#1548）

学生可以直接聊天，也可以在输入区引用平台教材或一份个人 PDF。平台出版流程、会话选书及整册来源卡仍由原模块负责。业务服务在每次读取平台原件前复核学生权限、发布状态、文档读取策略、当前版本及文件摘要。个人 PDF 沿用私有附件存储，按登录学生分目录，不进入平台教材库。消息附件保存文件标识和提问当时的物理页或选区。阅读器只负责视图，开合与拖动不会重建教练、重置流或改写历史消息。

`StudentService` 在组装本轮请求时解析授权材料。个人 PDF 上传前，电脑端可用原文件的完整摘要和长度查询当前学生本就能打开的同版教材。业务服务复核目录、版本和原件后，在本人私有目录内保存一份独立副本。摘要不授予权限，个人文件不变成平台选书。已匹配但无法核实副本时返回可重试的错误，不降为未命中。普通上传按物理页预取文字层，命中同版副本时按需建立索引，打开目录和查看进度不会触发整册 OCR。实际检索缺少的扫描及混排图片时，由已配置的 OCR 服务补充。同版文件共享进行中的索引，识别失败后允许重试。章节定位取自整份索引中的章节标题，只有识别到连续的下一章且没有冲突时才提供推定的章节范围，节选末页不能作为章末。询问页码时，业务服务补充实际送入模型的节选中有辨识度的词及其物理页码，图号或印刷页码不作为文件页码。具体页及选区由业务服务从原件渲染和裁剪。管理员物理 PDF 导入保留文字层按位置排好的换行，模型质量复核、抽页检索与版本切换门槛沿用原流程。平台解析和个人文件的逐页补识别共用保守的空白页判定，允许全白纸的最外两像素内有一条连续、单像素宽且长度至少半页的浅色裁切线，正文区域有任何标记就继续识别。原教练所用主备路由都已验证视觉能力且没有可复用的选区或题干时，首次请求使用指定原页的图片及可用的同页文字层，明确题号时优先定位同页对应段落，框选时仅使用裁图及原页坐标完全落在选区内的文字，无法核对位置时只用裁图。原教练可按需使用同版原页文字或现有图片识别入口提供转写。不支持工具的旧客户端和模型沿用原有材料解析与教学路径。每次重试重新核权，禁止把内嵌图片写入消息或 Agent 状态。材料进入原教学指令、上下文、Agent 或普通模型路径，原生单选仍由既有独立核对流程判分。普通教练由模型决定何时布置独立开放题，`CoachAgentRunner` 只呈现题干并结束当轮，不增加推理请求或作答记录。AI Gateway 不保存教材、会话或学习状态，协议见 [普通 AI 教练附件上传](CONTRACT.md#普通-ai-教练附件上传)。

电脑端只在当前登录的教练实例内共享书库请求，按最近使用和年级排序，只展示可提问的版本。展示目录不授予教材读取权。选一本时按该书实时核对，浏览器可提前取得其原件清单。阅读器将输入中的页码草稿、主动跳转目标和实际可见页分开。先加载目标页，再限量预取邻页，当前阅读器仅保留附近的图像。收起保留当前页，离开文件时清理。跨对话仅可恢复同一学生、同一版平台原件的阅读坐标、缩放与分栏宽度，不带入选区或提问限制。阅读位置、提问范围和发送时的快照分开保存。滚动、开合、拖宽、缩放和框选均不启动教练。发送时可见页为优先线索，明确页和框选为硬边界。教练可根据学生原话改查同一文件的其他页或整份。无工具模型收到当前页内容和可用的跨页相关节选。

电脑端恢复指定会话时，消息和教材目录并行读取。平台书经当前学生的清单核对后，阅读器可准备本标签页上次确实读过的一页，打开时只接管同一版本、同一页的请求。未使用的准备结果在 15 秒后或离开会话时丢弃。平台版次页图可在浏览器私有 HTTP 缓存中等待重新验证，个人上传和整份原件仍禁止存储。应用存储只记阅读状态，不写入页图。

点击读题引用时，原会话中独立的题面引文只是定位候选。业务端复核原件后只在引用的物理页匹配。优先使用原文字层的坐标，扫描页可使用现有版面识别服务。唯一、可信的匹配可短暂高亮，其他情况保留页级导航。高亮不成为框选，不写入提问或阅读限制，也不触发模型。默认比例随分栏适应页宽，保留已记住的手动比例。

教材的访问决策不缓存。存储层与教练在核权后可按学生、原件版本、摘要、路径、设备、文件身份、长度和纳秒级改动时间短期共用完整性核验结果，文件变化或校验失败立即失效。展示页转码成功但未比原 PNG 更小时，仅在该无损页的内存生命周期内按编码格式记住比较结果。刷新仍重新核权，识图与框选继续使用无损图。原教练首轮可取得已核验的同页题干、同范围识别结果或对应物理页文字层，框选只带完全落在框内的文字。缺图或需要其他证据时仍由教练调用教材工具。耗时仅以流内相对时间点回到请求方，不进入学习记录。

有已核对的教材题干时，原教练在同一轮根据师生对话选择读题、讲解、取材或原有教学工具。教练自己向学生解释题意或两题共同的判断方法和条件变化，留一步让学生尝试。读题工具按题型与唯一的印刷题号绑定当前题，另附可核对的题面，不按出现顺序猜题。正文不依赖固定句式。单次读题调用中，来源明确且首个完整知识点已通过核验时，可沿原流先显示这段讲解。模型还可补充本题具体条件、回顾上题或留给学生一步尝试。各段按所属题面分别核验，未核实的补充不覆盖已显示的讲解。工具结束时再核对选题和已发内容，只追加尚未显示的部分。来源或已发讲解发生冲突须中止，不能覆盖正文、提交选题或保存为成功回复。无其他工具回执的读题中途停止时，私有状态仅为待重试的读题记录题号和依据摘要。学生主动重试后，核权并复核页码、前后题材料及题号，在同一条回复上重做原读题，成功才登记原页并清除待重试标记。缺少明确来源、正文缺失、数值或算式无法核对时，工具将原因交回教练，最多纠正一次。合格的讲解无需额外推理。页码和题号按同一份已核来源配对校验，不作为题目里的已知量。读题工具成功选题后，即使教材索引或近期材料已直接提供题面，也把当轮题目的物理页随回答保存，供原页直达和刷新回看。仅浏览时不产生引用。原页转录只自动引用可独立分离的问句及其连续试选，问句前已混有其他整句的转录留在原始材料中供按需核对。教练选中的题面只在成功保存回复后随当轮材料短期保留。普通翻页对照时，核实紧邻的上轮发言、学生、会话、原附件、教材权限与版次，分别核对上题回顾和本题的数值。框选或明确限定当前页时不引入其他页的对照材料。旧题不改变本题的来源、计算条件或引用。需要逐组核对三边时，教练选出同一题干里的三个原始量，程序区分数量和长度，核对数值和出现次数，按相同精度计算两短边之和，生成对应的比较式和理由。补读后重新确定可用的计算依据。概念追问和其他讲解沿用流式正文，不对学生原话或教练正文做关键词改写。

程序根据同一题面中可核实的边长计算第三边的严格上下界。模型决定是否讲清完整范围，选择与当前条件相符的验算结果后，由原教练直接呈现同一份计算产生的解释和公式，不再发起推理或写入作答。普通问答、分步指导、题卡和独立出题仍走原有协议。

学生点开单本教材时，业务服务把已知的 `contentRef` 传给原 `ContentCatalog.listAvailableForLearner`，只对该书重新核权和检查就绪状态。未指定时保留完整目录。目录只读，平台优先使用同版物理页目录，个人材料使用已有页索引。业务进程最多复用 15 分钟内的已验摘要和页数、渲染结果、同页文字层及选区裁图。阅读器优先复用显示图，原页识别和框选仍用同一份无损像素。每次先解析受权的原件，核对版次和文件状态，变动时原缓存不可用。个人 PDF 明确指定单页时，可按服务端核实的文件摘要和当前权限取相同版次已逐字核对的题干。续问复用题干前重查版次和授权，撤权后仍可从学生自己的原件取材。框选只读选区。只复用材料，不复用用户问题、对话、作答或授权结果。原件存储的独立完整性检查不变。

普通教练沿用 \`CoachAgentRunner\`。模型根据年级、教学指令、最近的分角色对话、学习材料和当前问题选择直接讲解、澄清、查询资料或调用 \`present_learning_ui\`。单本已就绪、已锁定版本的 v1 分页或 v3 结构化平台 PDF 按需提供 \`search_learning_material\`。已有明确物理页、课文、教材定理和单元的取证契约继续生效。平台例题只在工具查找时按题干检索，唯一匹配后逐字核对同版原页跨度。紧邻的连续追问可以直接复核该页。学生查学习报告时，支持工具的单册普通教练可将学生原始消息交还原报告服务，由它确认意图、身份和范围，不在每轮教学之前调用报告模型。

指定页、选区和个人文件只提供 \`read_attached_pdf\`，文件、页码及框选边界由服务端锁定。指定平台原页可附带同版核验的独立文字题干。跨段题干必须按序逐段比对同一物理页原文，不拼入段间内容。同页已有转录只能作为补充，不能覆盖已核对的题号或替代选区证据。不附解答、题卡对象或答案键。连续完成的同一用户、会话、版次和范围可在短期内复用节选，不重放前次检索回执。切换、停止、未完成或权限变化中断复用。检索后的教练正文只有在对应来源逐项核权、核版且与回执一致后才能作为普通历史续用。学生换数时，程序仅对可明确提取的同单位长度做计算校验，教练根据发言角色和当前问题选用。原有 `present_verified_result` 可选传 `claim`，由模型表示原主张的边界和推理方向。程序在正长度域内检验蕴含，只用满足前提且违反结论的值举反例。省略该参数时保留原有范围与整数核对协议，不改变题卡判分。独立练习和自评沿用原协议，自评不计对错。三角形操作演示只按当前讲解中的边长提供试摆，不生产评分和学习记录。

## 教材原页问答试点（#1216）

试点复用 V1 学生聊天的身份、选书权限、流式过程和保存。按测试账号、单册教材、就绪版本和原件哈希约束检索，校验获准段落的页码、位置及内容哈希后才形成模型输入。试点没有依据时保存无引用的回复。正式教练的候选来源兜底沿用原行为。

非本地试点默认关闭。启用时以 `TEXTBOOK_COACH_PILOT_TARGETS` 登记试点的账号、会话和单册教材（`账号ID:会话ID:教材ID`，多条以逗号分隔），并使用私有 `TEXTBOOK_COACH_PILOT_APPROVAL_PATH` 核对教材版本、片段和主模型 alias／路由指纹。同账号的其他会话沿用普通 AI 教练及其原页入口。登记会话跳过普通报告意图分流，选书或审批不匹配时停止本轮。获批请求经现有国内 AI 网关调用，主模型不匹配、路由变化或请求失败时停止本轮。仅隔离 staging 保留获准的旧直连测试入口。撤下试点登记可恢复会话的普通入口，无数据迁移。

## 普通 AI 教练过程保存（#474，2026-09-21）

StudentService 在普通 V1 SSE 生成前锁定本人 ChatSession，先写入用户原话与助手过程消息；每块正文提交后才推送。ChatMessage 的可空 requestKey/requestHash 约束一次操作身份，contentType 的 process_pending/process_failed/process_stopped 表示未完成过程。原成功事务更新同一消息并记录回答身份与 tutor_answered；取消仅能结束 pending，不能降级已提交成功。刷新读取现有授权投影；pending 明示未完成，不自动重发。ConversationContext 和配置教练历史排除未完成助手正文，保留用户原话。正式任务持久流不变；网关无状态。迁移、回滚限制和实际验收见 `docs/acceptance/2026-09-21-issue-474-process-persistence.md`。

#1181、#1543 的普通 V1 对话沿用已有 SSE、存储和模型路由。遇到网络错误、未收到完成事件就断流，或浏览器等不到首字或后续正文时，使用原会话、原请求体和原幂等键重连一次。浏览器离线时最多等 60 秒。已完成的请求复用持久化结果，允许续写时沿原消息继续。重连正文必须承接屏幕上已有的文本，否则保留已显示的内容并提示尚未完成。用户主动停止、明确切换会话并停止、身份失效、服务端明确报错和卡片提交均不触发自动重发。上游明确超时时保留已持久化正文及停止状态，事件语义见 [CONTRACT](CONTRACT.md) 的 #1181 补充。

学生在应用内离开普通教练页面时，已发出的普通对话请求可在同一登录期间继续。页面重进按原会话关联尚在执行的请求，完成后读回服务端历史。刷新或浏览器恢复前台时，已保存的未完成回复按原消息查询，不把查询当成一次提问。学习模式、诊断卡、错题辅导仍由各自的会话处理。

#884 错题本目标的学习地图、引导和讲解沿用业务侧 90 秒总期限。兼容讲解和已绑定模型能力的错题 Agent 共用 ChatCompletionPort 的 `wrong-question-guidance` 流式等待策略。已鉴权的 AI 网关据此允许较晚到达的正文。独立拍题会话、普通教练、变式、回顾、识图和非流式继续使用各自的计时，Agent 工具预算和取消不变。新业务服务与旧网关兼容，可在网关先更新后完整取得较长等待。

## 词库内容结构（2026-09-13，迁移文件已准备）

2026-09-13 的初始结构为 VocabularyEntry（vocabulary_entries），每行保存单词目标义项及年级、教材版本、册别、单元、顺序与内容版本；当时仅准备内容表迁移。当前运行入口以 `backend/src/vocabulary/vocabulary-learning.service.ts` 与词汇 Controller 为准，`VocabularyLearningService` 已持有内容发布/失效及词汇学习轮次、任务与方向状态，不替代 LearningEvidence 或 LearningPlan。

2026-10-04 原序恢复（#1013，独立工作区实现）：既有开始轮次命令可携带本人失效轮次的 `recoverRoundId`。owner 在现有 learner advisory lock 事务内复核当前整单元的已审核版本与原序后，将旧轮次终结为 `invalidated`、中断会话并保留冻结内容/作答；后继任务持有 `recoveredFromRoundId`。缺词或未核准内容不终结旧轮次、不绕过单元。曾有原序任务的词仅以有效推进事实计首次完成，旧“已答未推进”状态不能因恢复而跳词。无新增 Schema/migration，API、回滚及验收限制见 `docs/acceptance/2026-10-03-english-ordered-vocabulary.md`；未发布或验收两册真实教材。

2026-10-06 教师词条定位（#1013）：原词汇管理读取接口可按年级、版别、册别、单元和精确单词过滤，仍使用既有 `course:edit` 权限与 200 条上限；无过滤保持最近词条行为。页面在同一列表查找旧词条，再调用原修订、发布与失效命令，不新增内容或学习状态所有者。

## 私人学习项目（2026-09-10，本地实现）

`LearningProjects` 由 LearningRuntime 组装私有 Prisma owner，持有 `StudentLearningProject` 的学生归属、默认教材、学习要求和乐观锁版本。学生 Controller 仅通过 public/v1 Interface 调用；不能复用教师教学方案 `Project` 的权限含义。教材发现与校验复用 `ContentCatalog.listAvailableForLearner`。项目读取和新建对话可把已登记的历史隔离教材解析为授权可用的同版正式教材，读取列表和创建会话都不回写项目，只有主动保存项目设置才会保存界面当前所选教材。

V1 `TutorConversationHandler` 创建时复核项目所有者、版本与教材，将项目 ID、教材 ID、学习要求快照写入原 `ChatSession`。同学生的创建请求键唯一，指纹冲突拒绝；项目更新不改写历史会话。`StudentService` 仅把当前会话快照作为学生偏好加入模型历史，不合并其他对话，也不提升为系统指令。AI Gateway 仍无状态。迁移与本地验证见 `docs/specs/ai-coach-learning-projects-verification.md`。

> 本文只写当前可由代码、配置或已接受 ADR 验证的事实。未来目标与迁移阶段见 `docs/可复用学习核心模块改造方案.md`；当前 API 与 V1/V2 兼容边界见 `CONTRACT.md`。

## 1. 架构摘要

课时五步当前接线说明（2026-10-13 文档核对）：下方 9 月 5/6 日段落是早期基础和固定题库门禁的实施时点，不代表现在仍只有表结构。当前页面、Controller、阶段 Handler 与 GuidedService 入口见[课程模块](docs/agents/lesson-five-step/AGENTS.md)，引导判定与[9 月 9 日三轮记录](docs/specs/2026-09-09-guided-learning-three-rounds.md)一致；数据库迁移、整课及角色投影上线情况须按任务版本另验，不据本段追加上线声明。

2026-09-05 Outbox 故障公平性修复（工作区已实现，生产未发布）：pending 候选按 `availableAt → occurredAt → id` 选择，失败后指数退避，默认从 5 秒增加并封顶 5 分钟；失败事件保留 pending，依赖恢复后继续至少一次交付。分发顺序不是事实因果顺序，消费者仍须通过自身幂等凭证、source fence 或版本归约处理重试与乱序。此改动没有增加数据库列、删除事件或改变学习事实的事务写入。

2026-09-05 课时五步学习数据库基础（工作区已实现，未迁移生产）：`LessonFiveStepLearning` 保存学生某课时某次五步学习的当前步骤、版本、活动/完成状态与时间；`LessonFiveStepLearningEvent` 按 revision 追加每步进入、完成或不适用，并且只允许保存安全阶段摘要和小测计数。它不替代聊天、`LearningRound`、`LearningAssessment`、错题订正、反思卡或掌握事实。学生、任课老师和家长未来均只能经 `LearningProjection` 读取同一份授权裁剪投影；角色页面不直接读表、不自行写状态或拼装学习结论。迁移为纯新增表、索引和外键；回滚应用时保留已写历史。

2026-09-06 固定题库学生侧门禁（工作区已实现，未发布）：既有课前/课后评测入口只读取已审核、可发布且内容哈希完整的课程题库题目，不再因学生进入而调用 AI 或写入题目。每个知识点须具备四道选择、三道填空和一道简答的固定基线；不足时服务端以“题库待准备”拒绝开始，供老师端后续的“AI 生成本课题库”补足。现有评测选择仍是旧单知识点组合，五步整课的三到五题编排尚未接线。

AI 模型配置统一使用向阳现有 `URL /teacher/models` 与 AiModelsService / AdapterRegistry，支持 DeepSeek、千问、OpenAI 和 Gemini。模型写入与测试要求当前 `admin_super`；配置保存后测试，测试不覆盖管理员的学生可见选择，模型/提供商/Key/地址变更清除旧测试结果，新会话优先选择可用的默认模型。阿磊已收回独立 New API 后台范围，ADR-0017 已废止；不再注册 new-api provider、目录代理或独立管理入口。现有模型 Key 加密存储及直连兼容路径仍是既存迁移债务，ADR-0001 的无状态网关目标不变，配置指令教练仍需既有 ChatCompletionPort 网关试点配置。

> 修正：本文件下方历史文字中 “V2 继续兼容原有私表 upsert” 已失效。TutorQualityFeedback 的 V1/V2 提交现共用 context reader 与 sanitizer，唯一写入 canonical aggregate、不可变 revision 和 submit receipt；`chat_message_feedback_v2` 只在 V2 历史 canonical 缺失时作批量只读兼容回退。

学生 V1 AI 教练是一个提示词能力，不另建本地测试状态机。页内教材入口直接把整本教材绑定到新会话；外部知识点入口通过稳定 `contentRef + knowledgePointRef` 调用同一页面，再由 `ContentCatalog.listLearnerKnowledgeScopes` 授权解析展示名，直接创建以知识点命名的会话。两种入口共用服务端提示词读取路径，会话保留所属学科。现有 PromptAdmin 深 Module 经 `TeachingInstructions.resolve` 提供已发布的教练指令：超级管理员配置适用场景与通用/教材资料规则，选择器只经 ChatCompletionPort 请求已配置的 AI Gateway，并校验候选、发布状态及适用范围。其可选运行参数仅传递请求级取消信号，不进入指令、幂等指纹或会话状态。`StudentChatSessionService` 独占新增 `ChatSession.instructionVersionId` 的 CAS 写入；指令正文和版本由 PromptAdmin 独占，普通追问保留不可变版本，明确换目标才更换引用。学生 V1 既有 AI 教练在授权教材路径使用内置教学提示词，包括非流式、SSE 和 Agent。普通追问仍按当前意图回应，学生明确进入教学时再应用内置闭环。历史指令版本继续用于既有会话和资料边界，采用后台正文需要独立场景由调用方显式传入。教材指令仍要求授权和有效检索；无教材的普通对话沿用原路径。AI 生成的选择/填空题与学生作答通过受限标记保存在既有聊天消息中，只用于交互和后续统计，不直接写掌握度、错题、任务或 LearningRound 状态。

指令库的生效审计由 `GET /prompt-admin/:id/usage` 供当前超级管理员查看。教材或知识点的配置教练实发网关流式回答后，在已有 AI 调用指标中附指令与不可变版本 ID、模型路由别名和观察时间。仅成功并收到正文的记录用于展示实际采用；保存配置和选择指令都不产生采用记录。当前版本和跨版本最近采用分别读取，旧会话续聊不会把旧版调用归给新版。审计不记录提示词、对话、学生标识或凭据。

PromptAdmin 持有教练指令的适用范围、发布和版本。行内配置复用原发布事务，将显式教材、学科或全局范围随不可变指令版本冻结。具体教材使用学生教材选择器同一份材料的身份，教材版本字典只用于分组。新选择从会话已授权的所选材料派生范围，按教材、学科、全局的顺序缩小已有选择器的候选范围。省略范围的旧指令继续使用旧绑定，固定版本、普通对话入口和模型边界沿用现有流程。

质量审核员仅通过独立前端入口进入 TutorQualityFeedback 复核页，不获得知识库或通用管理工作区权限。关闭决定与 reviewer、decision、reviewedAt 及 actor-scoped Idempotency-Key/请求指纹 receipt 同事务持久化；同键同载荷重放、同键异载荷失败关闭。

会话删除只在已验证本人会话的同一事务内调用 TutorQualityFeedback 私有 deletion participant；V1 单删仅将 identity 标为 `soft_deleted` 并递增 identityVersion，保留 canonical feedback/revision/receipt 但所有读取与提交失败关闭。V1 clearAll/V2 删除先锁定 identity，再按 receipt、revision、aggregate、identity 顺序物理清理后继续消息/会话；失败整单回滚，跨用户会话不触发清理。

reviewed-confirm 在 claim 后把原始追踪上下文、不可变 selection/grading snapshot 的恢复收据、可信服务器时钟签发的 grace/retryAt 与 lease 私有地写入同一 `PaperAssessmentAttempt` JSON。HTTP 微测成功后先以 CAS 记录 `micro_assessment_committed` 的安全 outcome hash/ref，再最终化；运行时私有 Pump 不会在 `validated`/pre-commit 阶段调用微测或写 Evidence，而是只用私有幂等 receipt reader 查验已存在的 `paper-assessment-reviewed:<attemptRef>` 事实：有回执才提交该 phase 并最终化，无回执则安全释放回 selection-ready 等学生重试。所有 lease 的续租、释放、退避、终态与最终化都要求可信 `now < leaseUntil`；永久领域错误直接 terminal failed，只有依赖/lease 异常退避，最多三次。学生现有 `paper_assessment` 读侧仅在 `private, no-store` 响应投影最小 recovery state/retryAt，不返回 worker、内部错误、selection 或 grading 引用。

`CollaborationReminder` 是独立深 Module，拥有协作提醒、固定回执、幂等、CAS 与私密/安全读模型；不复用 `LearningReminder`、Intervention、统一通知或角色 HTTP。根 `backend/src/learning-core/public/v1` 只导出 `COLLABORATION_REMINDER` 与窄 Interface。发送在 Prisma 单事务内重新证明当前有效 guardian/shared-self 或当前班主任（学科教师、助教拒绝），并重验 canonical `StudyTasksDaily` 归属后写入；提醒正文仅进学生 inbox 与同 senderKind 的发送者 outbox。协作时间线是独立白名单 DTO，仅含类型、时间、受限 task destination 和固定回执，绝不含内部 ref、正文或学习私密数据。四个视图 cursor 为绑定 actor/role/learner/view 的 AES-GCM+HMAC 私有 token，未配置 `COLLABORATION_REMINDER_CURSOR_SECRET` 即失败关闭。Schema/migration 已加入，但尚未执行真实 migration/PG 或前端验收。

LearningUnit 现已接管间隔复测命令和受限读题：`spaced_retest_questions` 只接受学生 actor、课时/任务/cycle 稳定引用与追踪上下文，沿 `retest_scheduled → teachback_submitted → practice_submitted` 因果链读取当前 cycle 恰好 3 题的安全投影。Prisma source 复核 pending `spaced_retest` task 的 learner/sourceId，并只选择题干、类型与选项，绝不输出答案、解析或 option 正确位。复测作答、错题和证据由 LearningUnit 内部事务拥有，`StudyTasksDaily` 完成与 `task_completed` 仍只由 Intervention 写入，LearningUnit 通过公共 Interface 委托它，不形成第二个任务状态写者。

五题强化周期另以 `LearningUnit.read(task_bound_targeted_practice)` 和 `submit_task_bound_targeted_practice` 暴露 task-bound 窄用例：角色 Adapter 只交付当前学生、canonical `daily-task` 与追踪上下文，核心从 `StudyTasksDaily → QuestionSelectionDecision → LearningPlanItem → LearningEvidence` 重新证明 owner、固定八题和阶段，并只投影首五题或第 3—7 天内的后三题。Content 私有 snapshot reader 严格剥离 grades；公开 `sourceRevision` 由持久链派生为不透明修订。任务状态仍只由 Intervention 写入，恢复重放只继续既有 Evidence/调度/完成编排，不新增 session 表或第二状态 owner。

学生本人上传和授权班主任代收的试卷现在共用 `LearningUnit.prepare_paper_assessment / confirm_paper_assessment`。`PaperAssessmentAttempt` 是 OCR intake 的唯一持久状态，保存操作人、学习者、来源、班级授权范围、内容哈希、确认者、候选与幂等凭据；它不是 LearningEvidence。教师代收目前继续使用既有、guard 保护的 multipart 私有临时上传，并按 `head_teacher`—在籍学生校验授权。#90 当前只保留未暴露的 A0：`ContentCatalog.resolveTeacherPaperScope` 可解析当前 class/lesson/binding 快照，nullable `teacherScope` 可作为内部 attempt snapshot；旧 prepare 不要求该 scope，当前没有教师 read/review/select/confirm 的 canonical HTTP。真正的 teacher grant → LearningAsset 暂存 → learner OCR claim 八步链路尚未实现，因此不得让客户端提交 assetRef、不得新增 grant/permit，也不得删除 multipart 或将 scope seam 宣称为已切流。学生本人可通过 `LearningUnit.read({ view:'paper_assessment' })` 重读自己的候选安全投影；HTTP 只返回 `private, no-store` 的候选文字、产品化清晰度、页码、candidate version、学生自己的已核对选项/作答与 `QuestionSupply.suggestForPaperCandidate` 的同课时已审核题建议，不返回 OCR 原始 confidence、题库数字 ID、正确答案、解析或可提交题目引用。学生 `PATCH` 只能以同 attempt 的 opaque `candidateRef`、`expectedCandidateVersion`、规范化题面、可选选项和本人作答核对一个候选；PaperAssessment 在 attempt JSON 内以 CAS 和 idempotency receipt 固定 candidate snapshot，同 key 重放、异输入冲突、旧版本失败。任何未确认 reviewed selection 在候选编辑后删除，已 claim/confirmed attempt 不可编辑。`PAPER_QUESTION_SELECTION_OWNER` 是仅供 PaperAssessment 组合的私有 owner token：它在已核验学生、attempt 与 server-derived OCR 文字后，从同 lesson approved 客观题固定 learner + attempt 的三题及私有判分快照；根 `QuestionSupply` 只保留安全读题能力。学生新入口只提交同 attempt 的 `candidateRef + suggestionRef + answer`，由 PaperAssessment CAS 写入内部 question refs；新确认不接收题目 ID，私有 grader 的 immutable snapshot 连同评分结果交给既有 MicroAssessment 单写作答、错题、订正链和追加式证据，后续题库修改/停用不得影响该次结果，selection/confirmation 重放或并发不得新增事实。旧 `confirm_paper_assessment` 与其裸 `questionRef` 兼容路径仅在尚未建立 reviewed selection 的旧 attempt 保留；selection 已建立时它稳定失败并只能走安全确认入口。OCR Port 只返回 `candidateRef + text` 的待确认候选或稳定失败。原始二进制只存在私有临时目录，OCR 结束或失败后由 Upload Port 清理。生产只在 `OCR_SERVICE_URL` 精确等于 `http://localhost:3090/ocr` 时启用本机 OCR Adapter；请求禁止重定向，目录逃逸、符号链接、超限输入/响应和其他目标全部失败关闭，且不记录原文。不得把未确认候选或原始试卷正文写入证据、画像或 AI 网关。

`ReviewedWholePaperIntake` 是 #110 的 module-private 教师整卷 intake 编排，未从根 `backend/src/learning-core/public/v1` 或任何 HTTP Adapter 导出。它只接收可信后端生成并在重试中复用的 attemptRef、教师 actor、稳定 learner/class/course/lesson/binding 与已暂存 asset/hash；先经 `ContentCatalog.resolveTeacherPaperScope` 的 LearningAccess 重验，再以当前 `listTeacherAssignableScopes` 精确绑定 course/lesson/binding/version，随后才调用 `PaperIntakeAssetOwner` 的单次 asset admission 和 ReviewedWholePaper create/replay。若 attempt 创建失败，只有本命令新建的 admission 才走可信 revoke；重放的既有 usage 永不撤销。该链路不读取路径或字节，不创建 OCR/Evidence/Outbox，也不改变现有三题 `PaperAssessmentAttempt`。

#111 的私有 `PaperAssessmentBatch` 与其 durable permit/intake bridge 现在使用同一 sealed `micro_3 | reviewed_whole_paper` scope：旧 permit 省略 kind 时确定为 `micro_3 + unitRef`；整卷 permit 必须固定 `bindingRef + courseRef`，并与 `teachingScopeRef` 精确一致。首次 issuance 的 `expiresAt` 是幂等键的不可变事实，跨整点 replay 复用它；batch 固定 2—60 个成员即固定容量。`TEACHER_WHOLE_PAPER_BATCH_MODE=off|shadow|enabled` 分别门禁 create/upload/read，shadow 还须 allowlist 与 activatedAt。上传 guard 在 Multer 前重验 mode、owner scope、过期与成员 grant；grant 是一成员一条、带短 lease 的 batch CAS 状态。`ReviewedWholePaperBatchCoordinator` 是唯一教师整卷批次组合 owner：创建按有界完整分页的当前可发布 scope 与每名 learner 重验 class/course/lesson/binding；私有 ingress 由服务端安全 display name stage，再调用既有 `ReviewedWholePaperIntake.admit` 创建/replay child，最后 CAS 链接 `wholePaperChildRef`。Controller 不访问 ORM、路径、asset 或 child Store。`GET /api/teacher/paper-assessment-batches/:batchRef` 先取不含成员的 private scope，再重验当前 course/binding，读成员后逐一重验 learner/class/lesson，并在最后再次检查 catalog；安全 progress 仅含批次版本、计数、成员 opaque ref、phase，且仅在同一授权 fence 后可附 child 的 `{attemptRef,state,nextAction}`，绝不返回 asset、OCR、答案或结果。`teacher_paper_batch_result` 现同时支持整卷 availability：先以不含成员 scope 验证当前班级和完整分页 course/binding 唯一性，才读取当前 roster 与单个 repeatable-read snapshot；confirmed child 还必须有对应 learner/source 的已提交 `paper_assessment_submitted` Evidence。授权 decision 或 snapshot token 漂移均丢弃结果并重试一次。公开投影只输出稳定计数，`unavailable` 与 `failed` 分开，绝不输出 child、Evidence、评分或题目。

同一私有 ReviewedWholePaper owner 现保存 OCR page-block 基础：operator-only CAS 将 `created → recognizing → review_required`，或 `recognizing → recognition_failed`。可信 OCR 仅以最多 30 个 page text 输入，规范化总文本最多 200,000 Unicode code points；每一页（包括空页）固定一条私有 block。blockRef 与 segmentation input hash 都由 asset hash、generation、页号和规范化文本 hash 决定；同 generation 的相同 pages 重放既有 block，任一漂移失败关闭。LearningAsset 只可为已 admission 的教师/学习者/attempt/asset/hash 发出单次 OCR read capability，路径、storage key 和 bytes 只交给私有 OCR adapter。当前三题 `PaperAssessmentOcrPort` 只返回单段 text 与可选页标记，不能证明页总数、连续性或空页，故不接入整卷 complete；整卷私有 port 明确要求完整 `pageCount + 1..N` pages 后才可接线。整卷人工复核现在有独立的私有 append-only Store/Schema，不复用评分 revision：它以 teacher privacy owner、attempt/asset/inputHash/source revision/source attempt version 绑定至 page blocks 或上一条 manual revision，最多 25 个 split/merge/edit/remove/insert 操作产生不可变 output snapshot；完整 revision 以同 attempt lock CAS 追加后状态转为 `ready_to_confirm`，后续 revision 仍可覆盖该草稿并产生新不可变 revision。私有 `ReviewedWholePaperManualReviewHandler.apply` 只从可信教师 actor 派生 owner，先按客户端给出的 source fence 重建并复核 OCR/immutable revision 来源，再构造并追加该 revision；该锚点让同一命令在成功后仍可稳定重放，不允许客户端传 owner。它不写 item、发布/确认、Evidence/Outbox 或角色 HTTP，也不暴露原始 OCR JSON。评分时，专用 `ReviewedWholePaperQuestionSnapshotOwner`（不复用强制三题的 `PaperQuestionSelectionOwner`）只接受 owner 已规范化并持久化的题面/学生作答、opaque attempt item 与经双重复验的当前 teacher/class/course/binding/lesson scope；仅唯一的同课时已审核客观题可产出包含题目引用、版本、内容 hash 与 answer-rule hash 的私有不可变快照，绝不输出正确答案。无匹配、歧义或范围异常均不得猜测，项目保持 `score_only`；匹配后由快照内部的答题结果决定 `follow_up` 或 `no_follow_up`，HTTP 既不能提交 correctAnswer/总分也不返回快照。私有授权读取先按 owner 取得仅含 attempt/learner/class/course/binding/version 的 minimal scope，再以 LearningAccess 与 ContentCatalog 有界完整分页重验当前教师、班级、学习者、课程和绑定；仅全部匹配后才读取完整草稿 aggregate，随后重复同一完整 current check，前后两次均允许才返回，任一撤权或依赖失败均丢弃 aggregate 并失败关闭。`GET /api/teacher/whole-paper-assessments/:attemptRef` 仅调用该授权 reader 并输出其安全 draft projection，响应始终 `private, no-store`；projection 只含草稿状态/版本、页面文本块、项目分数与处置、当前汇总，绝不含 operator、学习者/班级/课程/binding、asset、哈希、OCR 原始数据或题库快照。

LearningProjection 已增加班主任班级工作清单：公开查询只含教师 actor、班级稳定引用与追踪上下文。它内部使用经审计的 `LearningAccess.listAuthorizedLearners` 限定班级学生，再聚合各人的同源 LearnerInsight 为需强化、等待阐述、证据积累或无需优先跟进的有序清单。实现不暴露知识点、单题、原始证据或私密对话；未在授权清单中的班级在读取 Insight 前失败关闭。教师 HTTP Adapter 与学情分析页都只消费这条公开投影。教师任务发布在同一授权 roster 内可省略目标（全班），或给出经投影筛选后的学生稳定引用（筛选组/个人）；每名目标学生仍获得独立的 `StudyTasksDaily` 与 LearningEvidence，状态只由 Intervention 管理。`Intervention.progress(teacher_task_worklist)` 的 V2 读侧先由 `LearningAccess.listAuthorizedClasses(teacher_class_context.read)` 证明班主任—班级关系，再由 teacher-task 私有 Store 按固定 target、每日任务、follow-up 投影和反馈归约班级全历史批次；它不读 LearningUnit 私表、不写状态，V1 兼容工作清单保持原有本人/roster 语义。

教学班退出后的任务查询和关闭由 TeacherTask 的公开 `TeachingClassTaskLifecycle` 提供。学生与教师 HTTP 入口通过同一个注入令牌调用，数据库事务和授权判断留在现有实现，具体类只由组合模块装配。

LearningProjection 的 `guardian_wrong_question_summary` 在 LearningAccess 授权后才调用私有窄 Source，聚合家长可读的错题摘要。公开结果仅含目标 `User.name`、学科/知识点名称、去重订正计数与规范 UTC 时间；不含内部 ID、题目、答案、作答、错因、证据或审计内部键。授权拒绝时 Source 零调用；授权后 Source、完整性或时钟异常统一为 unavailable 空集。学生错题本仍是唯一单题复习和订正入口。`learner_attention_center` 先以专用 `learner_attention.read` 授权收紧为当前 active student 本人的 `learner_full`，拒绝时四个 owner 零读取；获准后才编排 LearningPlan 家庭约定、CollaborationReminder、PeriodicSummary student notification 与 Intervention 家庭支持四个 owner 的只读页/计数。`learner_attention_summary` 使用同一授权，只调用四个 owner 的窄 count 读侧，不读取或返回 item/正文；任一来源不可用时受影响 count 与 total 为 null，并列出不可用来源。legacy 家庭支持的 stable-ref 回复仍由 Intervention 单一 owner 处理：新 Adapter 只提交 opaque `supportRef`、受限回执与 `expectedStateVersion`，owner 从锁定提醒恢复可信业务关联并忽略客户端 correlation 对业务关系的影响；旧数字路由保留并走同一 owner 写入。四个 owner 保持各自状态和 cursor，Projection 不持久化、不切片计数，也不返回正文、答案或证据。Projection 以私有 AES-GCM+HMAC cursor envelope 绑定 student、active role、tab 与 source，使用 `LEARNER_ATTENTION_CURSOR_CURRENT_KEY` 和可选 `LEARNER_ATTENTION_CURSOR_PREVIOUS_KEY` 完成轮换；owner 故障按 source 表示 partial，全部 owner 不可用才失败关闭。学生 HTTP 只接受单一 source 的 opaque cursor/limit，`private, no-store`，可关闭该新入口并保留旧 owner HTTP 兼容路径作为回滚。

`learner_activity_timeline`、`learner_activity_calendar` 与 `learner_activity_detail` 是 #45 的受限读侧：学生本人先经 `learner_activity.read` 授权，再由私有 `LearnerActivityTimelineSource` 从 `LearningEvidenceReader` 读取权威事实。Projection 私有 `LearnerActivityIdentity` / `IndexState` / `Inbox` 只保存稳定 UUID、evidence pointer、类型与本地日；所有 `learning-evidence.recorded.v1` 仅入 Inbox，回填通过固定 Evidence source fence 分批建 DISPLAYED identity，非展示事实只确认 fence，随后最多确认 50 条 Inbox，并以当前 sourceVersion 比较失败关闭，绝不复制 payload、答案或业务事实。时间线 cursor、日历 streak 与 canonical detail 输出持久 `learning-activity:<uuid>`；旧 AES-GCM 详情 ref 仅保留兼容读取。HTTP 始终只输出安全标题、摘要、UTC 时间、本地日及月内日摘要，`private, no-store`，索引未追平、跨 learner、策略或事实异常均 unavailable。

`GuardianGuidance` 是独立深 Module：Parent HTTP 必须先经 `LearningProjection.read(guardian_learning_overview)` 完成当前家长—孩子授权与 `guardian_summary` 裁剪，才把 pending/completed task 数、初步掌握数和至多三个薄弱知识点展示名交给该 Module。它以安全输入、提示词版本和模型 alias 的哈希复用私有缓存；默认关闭或 alias 缺失不查缓存也不调用模型。启用时只通过 `ChatCompletionPort` 访问 AI Gateway，并只接受 `focus`、`supportAction`、`communicationScript` 三键 JSON；模型/缓存失败统一返回 unavailable，绝不写学习事实、风险或任务。

`PeriodicLearningSummary` 是学习事实的独立深 Module：学生以幂等 job 请求已结束的阶段范围，私有 worker 以固定 Evidence source fence 读取并归约；成功最终化在同一 Prisma 事务写不可变 Summary、student/guardian/teacher 三份 role snapshot、job completion 与 `periodic-learning-summary.generated.v1` Outbox。生成事件在没有消费者时停放，首个消费者订阅后恢复。根 `backend/src/learning-core/public/v1` 只暴露请求/查 job 的窄 Interface 与 token。`LearningProjection` 只能通过私有只读 Summary Source 读取历史、详情和 revision；它先以 `periodic_learning_summary.read` 评估当前 student self、有效亲子关系或可证教师关系，再只返回对应 audience 的 immutable snapshot。Summary 不依赖 Projection 或 Access。#24 的三个非根 owner seam 分别冻结班主任 roster、正式教师任务聚合与每生 Evidence manifest；其中 Intervention Source 对效果只消费 #23 `teacher-task-follow-up.lifecycle.v1` 的白名单 verdict 和既有 canonical projection baseline，在 `periodEnd` 前按 target/knowledge point 选择最高 attempt 的最高状态，不读题目、评分、标题或学习者私表。每个知识点的展示名也只取正式教师任务的 `knowledgePointDisplayNameSnapshot`；它与 8 个期末效果桶一起冻结在私有 task snapshot 中，同一知识点快照冲突失败关闭。Summary 的私有 class-review Job 只用这三份冻结输入，在单一事务内持久化 Job completion、不可变 review payload 与同一 class/range 的 revision chain；相同 input hash 重用版本、变化追加 revision。其 deterministic reducer 只从脱敏 aggregate 生成持久 summary payload；教师 HTTP 以新的窄 Interface dispatch 并读取 latest/history，每次经 roster capture 重验当前班主任授权，响应 `private, no-store`，不反查 learner/Evidence。detail/revisions 可从持久 review 映射生成时刻、冻结完整度计数，以及按知识点冻结的 `effectAtClose` 目标桶和确定性候选；latest/history 仍不公开该细节。它不回读 owner，不公开 learner、答案、Evidence、任务/attempt refs、hash 或备注，也不臆造当前模型未存的 roster/input-cut。`CLASS_TEACHING_REVIEW_MODE` 默认/非法/`off` 使这些新 HTTP 出口失败关闭且私有 worker 不领取 Job，`shadow` 限环境 allowlist 中的规范班主任，`enabled` 才正常开放。生成命令把严格顶层 week anchor、month year-month 或 stage date range 映射给 LearningCalendarPolicy 的受信任关闭期归一化；顶层 selector 与 policy version 一并绑定 fingerprintVersion 2 的 Job 幂等指纹。#28 的自动化 cursor、refresh intent/inbox 与 job trigger/business key 均由本 Module 私有持久化；`learning-evidence.recorded.v1` 先由 event-id inbox 去重，再只为冻结 roster 中、已完成且最新的自然周/月 range 合并 refresh intent。唯一 Pump 领取 intent 后使用该 range 最近完成 Job 的冻结 roster、收件人、时期和日历版本创建 generation-keyed system revision Job；既有 Job finalization 仍是 revision、`class-teaching-review.generated.v1` Outbox 与失败语义的唯一 owner。自然周/月 outbox 由既有通知 owner 创建无 payload 的教师 unread，教师 list/read 接口每次重验当前班级授权；`Reviews` 页面仅消费此提醒、先标记已读再跳转既有详情页，不复制 review 状态。Intervention 在教师任务完成事务内额外写安全的 `teaching-review-input.changed.v1`：只含 classRef、task_completed 与单一 completedAt 归属时点；事件无订阅者时停放，Summary 的私有 subscriber 注册后恢复，并按 eventRef 去重、classRef 与 `affectedAt` 命中已完成且最新的自然范围后提升 refresh intent。发布、效果、反馈、私有备注及 old/new 日期纠正尚未接入，不得把它们当作 refresh 输入。旧 `URL /student/report` 保持冻结兼容，仅允许当前学生身份与空 query、固定 no-store；环境显式关闭时返回 410，保留路径只记录无身份、无正文的访问计量。

#24 的生成命令仍直接进入 `PeriodicLearningSummary`；job、latest、history、detail 与 revisions 读取已统一进入 `LearningProjection` 的 class-review 窄 query。Projection 每次先以当前 `LearningAccess.listAuthorizedClasses` 验证班主任—班级关系，再调用 Summary 的既有不可变只读接口进行同次 roster 重验；它不触发生成、reducer 或 owner 重算。未知 job/review、他人资源和撤权均收敛为 `not_found`，Controller 只解包已裁剪投影并固定 `private, no-store`。

`ParentTaskSummary` 是家长通知中心的独立深 Module owner，不属于 LearningProjection。它在每次列表、翻页和详情先以 `parent_task_summary.read` 经 LearningAccess 授权；Intervention 只通过三个受限 reader Port 提供 reminder、当前任务与日历任务事实。家长历史日历同样属于该 owner：LearningPlan 仅通过 `LearningCalendarPolicy` 提供唯一 Shanghai 本地日/scope/revision，Intervention calendar reader 只读取持久 `learningLocalDate` / `learningTimezone` 的 canonical 任务；`taskDate` 仅用于稳定排序、cursor 与持久事实一致性校验，绝不用于推导本地日。月 scope 与日期 keyset cursor 均为绑定 actor/role/learner/view/revision/throughLocalDate 的 AES-GCM opaque token。任务创建、物化和完成与 learner 单调 `calendarRevision` 在原 owner transaction 内提交；回填审计缺失时日历失败关闭。日历不使用 reminder、浏览器日期或任务 destination，且不提供 mutation 或未来安排。旧 `URL /parent/reminders` 保持兼容 outbox 语义，Notifications 已切到安全摘要入口。

家长学习报告的多孩选择同样不复用角色 CRUD：`LearningAccess.listBoundLearners` 只从有效亲子绑定返回启用孩子的稳定引用、姓名和审计引用；家长 HTTP Adapter 不直读 `ParentChild` 或 Prisma。报告页先消费该清单，再以选中的孩子调用既有 `LearningProjection.read`；前端深 Module 负责响应解码与过期响应丢弃，页面不推断学习阶段，也不接触私密学习内容。

认证会话现在绑定一个服务端确认的 `activeRole`。access/refresh Token 分别固定为 `type=access`/`type=refresh`，每请求 `JwtStrategy` 只接受 access；角色端全局 Guard 与前端启动恢复共同保证当前请求只有一个角色及其权限。切换开始进入前端 session transition：Axios 请求拦截器在本地拒绝所有普通 HTTP 请求，不附带旧 Token；当前 Token 只允许完成 `URL /auth/active-role` 切换请求。仅对应切换响应能原子写入新双 Token、解除 transition 并推进新 epoch。401、登出或切换失败才清空会话，旧请求不得回填凭据或角色页面数据；`availableRoles` 只用于发起切换，不能替代当前授权。普通学生注册在一个用户上写入 `student + parent` 两条角色，默认以学生角色登录；切换角色必须调用 `URL /auth/active-role` 重新签发双 Token。共享账号的家长视角由 LearningAccess 识别同一用户的 `parent:<id> → student:<id>`，返回 `accessMode=shared_self` 且只给 `guardian_summary`，完全不创建或读取亲子关系记录；前端只显示本人摘要，不显示选择或绑定孩子控件。既有独立家长仍以 `accessMode=guardian_binding` 使用有效关系和多孩清单。详见 ADR-0012。

根 `backend/src/learning-core/public/v1` 同时导出 LearnerCourseJourney、LearnerCourseProgress 及 token。Journey 已接管学生本人课程浏览、课程详情和课时详情的授权、目录、进度、内容与跨章导航：canonical 课程浏览由同一 `read({ view: 'courses' })` 在 Handler 内去重、过滤、按最近完成时间和课程引用排序，并用绑定学生/筛选/版本的 opaque cursor 有界续页；Prisma 的项目、班级、课程与学习记录关系仍不出 Module。Progress 通过一个 `complete` 行为接管课时完成、本人授权、并发串行、幂等、进度与 `lesson_completed` 证据事务。Journey 的课时详情和 Progress 用同一课时来源/进度版本生成器：canonical 完成命令带回两版本，Progress 在 learner+lesson 锁内复核，来源或进度冲突失败关闭；首次完成唯一，已完成快照与同键重放不再产生额外学习事实。学生自主学习已由 `URL /api/student/learning-entry`、`learning-courses`、`learning-lessons` 及完成命令使用稳定引用与 `activeRole=student` 接入两者；canonical 完成 body 不含客户端时长，时长由 Progress owner policy 决定。旧数字 ID、`courseId` 兼容入参与 `0 | 1 isFree` 仍停留在旧学生 HTTP Adapter，未删除，待兼容调用观察后另票退役。两个 Module 均由 `LearningCoreNestModule` 直接装配，未来 Module 不经角色 HTTP 即可调用。

`ContentSupply` 现也由 `LearningCoreNestModule` 直接导出 `CONTENT_SUPPLY`；它的 RAG 依赖由 `RagModule` 内部显式组装，不依赖 AppModule 的装配顺序。学生 V2 和未来 Module 只依赖根公共入口与核心 Nest Module，不知道内容模块的物理路径。

根 `backend/src/learning-core/public/v1` 还直接导出 `LearningPlan`、`LEARNING_PLAN` 与既有 `LEARNING_CALENDAR_POLICY`：每日计划、家庭约定和领域 action target 的调用方不经角色 HTTP，也不导出 Prisma、Vue 路由或 HTTP 细节。Calendar policy 的 `scope` / `localDate` / `range` / `normalizeClosedPeriod` 统一委托 Learning Core 内部无状态纯算法；后者以内部受信任服务器时钟归一化 ISO 周、自然月或显式范围，并仅返回已关闭的半开 UTC 周期。生产时区固定 Asia/Shanghai，显式 IANA/DST 仅供内部算法验证，不拥有数据库、任务状态或授权。

#24（班级周期复盘）、#28（学生周报/月报）和 #113（教师自然周/月复盘）都是 `normalizeClosedPeriod()` 的未来下游，当前仍等待该 seam 后各自的 Job、调度、通知、修订或角色投影实现；本 Module 不提前拥有这些业务状态。

当前系统是一个 Vue SPA + NestJS 模块化单体 + PostgreSQL 的业务服务，另有独立 OCR 进程和境外 AI 网关。`backend/src/learning-core/public/v1` 是学习核心唯一公共导入入口，统一导出 LearningUnit、WrongQuestionBook、Intervention、LearningAccess、LearningProjection、ContentSupply、TutorQualityFeedback、LearningEvidenceReader、LearningEvents、token 和稳定错误码。核心代码不再 import Student V1/V2；外层 `LearningRuntimeNestModule` 只组合仍依赖旧角色实现的 LearningUnit，WrongQuestionBook 与 Intervention 等核心自有能力由 `LearningCoreNestModule` 直接装配。LearningUnit 已接管 V1/V2 Ask、V1 SSE、3 题微测、费曼阐述、错题订正和变式题提交；其私有 `TutorAnswerIdentityOwner` 为每个已持久化 assistant message 固定 `tutor-answer:<uuid>`，并仅在 V1/V2 历史、发送和 V1 SSE 的安全投影中返回该引用。WrongQuestionBook 已接管学生错题列表的本人校验、稳定引用、题目/学科/章节/知识点批量拼装与订正状态，旧数值字段只在 HTTP Adapter 回填。旧 `URL /student/practice/submit` 仅作为固定 3 题微测的 HTTP 兼容 Adapter。Intervention 已接管学生 `complete_task`，以及教师向授权班级全班、筛选组或个人发布、回收进度和完成后反馈；每名学生任务状态与 `task_completed` 证据仍同事务提交，教师回收结果在后端权威返回完成率、未完成学生与完成效果证据。TutorQualityFeedback 已接管 V1/V2 学生 AI 回答反馈和管理质量复核：V2 数字路径只在私有 identity owner 内转换为 canonical answerRef；V1 窄 HTTP 只接受同一 opaque 引用。反馈 handler 重验本人身份与 provenance；私有 Adapter 对 V1 冻结 allowlist 问题、回答、附件存在性和来源快照到 canonical aggregate，V2 继续兼容原有私表 upsert。管理端只通过该 public Interface 读取 pending 负反馈和关闭当前 revision；KnowledgeAdmin 不读取反馈 Prisma 表。每次读取或复核在同一事务重新核验启用账号、精确 `admin_quality_reviewer` 角色及 `tutor_feedback:review` 权限，并先写不含正文的审计；结果仅投影受限快照，且不含 learner、会话或附件地址。它不写 LearningEvidence、任务、Insight 或 RAG。每条新学习事实与 `learning-evidence.recorded.v1` Outbox 事件同事务追加，提交后至少一次交付给内部 LearnerInsight；Insight 按 eventId 幂等生成可从事实重建的快照，但不从根公共入口暴露。LearningAccess 已统一本人、已确认亲子关系和可验证任课范围的画像读取决策与审计，亲子申请/确认/拒绝/解绑、幂等和变更审计已收口到同一 Interface；待确认不授权，解绑立即失效。LearningProjection 现在先授权、后读取同一 Insight，按 `learner_full | guardian_summary | instructor_summary` 裁剪学生、家长、教师视图，并显式返回 `insufficient_data` 与 `current | updating` 新鲜度；学生 `GET /api/student/learning-insight`、家长 `GET /api/parent/children/:childId/learning-insight` 与教师 `GET /api/teacher/students/:studentId/learning-insight` 已成为三个只依赖该 Interface 的角色 HTTP Adapter。教师 `GET /api/teacher/learning-students` 另通过 `LearningAccess.listAuthorizedLearners` 返回经审计的班主任学生清单，不暴露通用班级 CRUD。这些 Adapter 只 import `backend/src/learning-core/public/v1`，追踪上下文与稳定错误到 HTTP 的转换位于外层 `backend/src/common/learning-core-http.ts`，不再穿透核心内部 Adapter。学生首页、学生学习分析页、成长档案和教师学情分析页已读取该投影；教师页先读取受信任清单并校验 `learnerRef`，只展示授权摘要与字段策略说明。学生其他画像字段与家长看板/通知仍未完成切流；教师班级工作清单与家长学习报告已切流。当前只有可验证班主任范围可读，学科教师/助教继续失败关闭。家长支持和其他旧任务写入仍在兼容窗。ContentSupply 已接管 V2 Ask 的三种内容路径。原始教材查询、导入编排和其他旧学习状态写入仍在兼容窗。

学生首页、学习分析页、成长档案和教师学情分析页已成为四个真实页面消费者；成长档案不再用练习正确率重复判定掌握阶段。`URL /student/report` 只指向 `frontend/src/views/student/Report.vue`，未被导入且重复计算掌握与风险的嵌套旧页面已删除，路由/文件唯一性由前端门禁固定；正式页面通过真实 HTTP 与共享 `learning-insight` Module 取数，页面私有数据形状不再依赖已删除的报告 Mock Module，并由生产依赖门禁固定。三端前端通过 `LearningInsightHttpAdapter.read({ role, learnerId? })` 选择稳定角色路径并统一解包投影；教师候选学生只来自同一 Adapter 的 `listAuthorizedLearners()`，前端不信任 URL 姓名，并在家长/教师投影响应上核对 `learnerRef`。`learning-insight` 资源 Module 收口独立刷新、局部失败、主数据非阻塞与重试过期响应丢弃，`LearningInsightCard` 收口稳定阶段展示。错题列表与订正响应都公开 canonical `resolved`；前端纯 Adapter 严格解码为页面私有 `isResolved`，只显示“待订正 / 已订正”并移除手工标记掌握，旧 `isMastered` 不能覆盖列表订正事实。知识点掌握阶段继续只由 LearningProjection 表达。学生本人年级只读 Identity `GET /student/account` enrollment；匿名 `URL /student/grades` 未新增调用方，但在生产遥测前仍是受控兼容路由，严格空 query/body、no-store，显式环境关闭才返回 410，不能作为年级目录或其他角色旁路。`/student-v2/**` 仍是现役 Demo/脚本兼容面，不是新的历史 Archive：所有路由严格当前学生身份与请求形状、no-store；仅显式 `read_only` mode 先于业务依赖围栏其 command，`off` 才全部 410。V2 表和历史事实不写、不迁、不删，真正的 Archive 仍须由 #49/#56/#96 安全读侧前置完成后另切。共享 `GrowthFeedback` 通过纯 `summarizeLearningCompletion` Interface 将已提交的练习计数或课时完成转换为展示与导航；练习计数非法时失败关闭为中性反馈。该 Module 不再 POST `URL /student/task-feedback`，也不自行估算成长、能力、风险或掌握阶段；后端该兼容路由目前仍保留，删除需另行证明无外部调用。共享 `AppMainLayout` 在手机端改为默认收起的导航抽屉，学生、家长、教师三端不再被固定侧栏挤压。

Learning Core 内部的数字稳定引用统一由纯 `canonical-learning-ref` Module 解析：只接受 `prefix:[1-9]\d*` 且 ID 不超过 JavaScript 安全整数上限。`require-command-learning-ref` 只负责将命令边界的解析失败映射为 `invalid_command`；持久化状态和依赖返回值的畸形引用映射为 `invalid_state`。LearningUnit、Intervention、LearningAccess、LearningProjection、ContentSupply、LearningEvidence、LearnerInsight、WrongQuestionBook、LearnerCourseJourney 与 LearnerCourseProgress 的 Handler/Adapter 不再各自解码，且在输入、Adapter 结果和公开输出三个边界失败关闭。该策略只是核心内部 seam，不从根 `backend/src/learning-core/public/v1` 导出；角色 HTTP Adapter 仍只负责数字 ID 与稳定引用之间的兼容转换。

### 已实现：AI 教练结构化学习轮次（#70）

`LearningUnit` 内部的 `LearningRoundHandler` 已拥有自主课时轮次、目标版本、固定三题快照与命令收据；它只组合四个私有窄 capability：`LearnerCourseJourney` 的本人课时资格/撤权复核、`ContentSupply` 的教材修订引用、Teaching Administration 的正式知识点目录，以及 Content 内部的 round-only 题目选择。round 只保存私有题面/判分快照和 claim，不读取角色 HTTP、不复制课程/教材/任务状态，也不直接写聊天消息、`LearningEvidence`、Outbox 或 `StudyTasksDaily`；既有 MicroAssessment 和 Intervention 仍是各自唯一 writer。

`WrongQuestionBook` Stage A 的 lifecycle 安全读在 canonical correction 前提供唯一 owner 的 stable question/content/knowledge-point refs 和 source fence。该 fence 由 lifecycle 状态、已审核或已停用 `Question` 的 review/content version、正式课时归属及完整 question→knowledge-point 关联共同派生；映射或题目版本变化使旧 fence 失效。已停用题保留历史错题只读投影但 action 固定为 `none`，生命周期 writer 不再接受新的订正；它不会重新进入 `QuestionSupply`。该读侧只复用已有 Question 的权威事实，不创建 #73 的 round、assessment、phase 或知识点掌握状态；这是 `Related to #78` 的 A0，而非 #78 完成声明。

普通 AI 教练原生单选卡的结构化独立判错，由 Correction 私有收录 owner 在聊天完成事务中保存。来源绑定本人会话中已保存的原卡和实际作答消息，错题本沿用现有 WrongQuestion 生命周期、回执和列表版本。私有题目保持未公开、待审核，只有完整可核验的来源和本人错题可用于订正，无公共题库发布、课时、小测或知识点掌握写入。

错题回顾（#477）由 Correction 在原题订正事务中维护。每个 WrongQuestion 最多保留一个当前周期。已判定的原题订正成功后按现有业务日历排期，独立回顾沿用原题判分和事实写入。WrongQuestionBook 将同一周期投影到错题本和学生摘要，学生首页与今日学习消费该摘要。课程间隔复测继续由 Intervention 管理。

主动复盘（#683）从错题本读取同一 WrongQuestion 的收录、最近错误和历史回顾记录，并按学习日历划分时间范围。独立原题作答仍由 Correction 写入同一回顾记录。原题有到期安排时，沿用周期和进度校验。待判定保留作答回执和历史，排期、订正与掌握继续以已判定事实为准。

- 只读 preview 不写库；学生带 preview 的 `goalVersion` 明确 `start` 后才创建/恢复 `active` 轮次。状态为 `active | paused | completed`；阶段为 `explanation | micro_assessment | correction | variant_practice | teachback | completed`。开始时 Content 私有 selection owner 返回三题，LearningRound 将安全题面与私有判分快照同 round 保存；非满分时同一 round 固定错题绑定，依次 claim 既有 Correction/Variant writer，变式正确后由 Content owner 排除旧题固定新三题并回到可提交的 `micro_assessment`。学生只提交 opaque selection 或 round/version/答案，不提交题目、错题、教材或知识点身份。通过的费曼阐述只经内部 `LearningTaskScheduler → Intervention` bridge 请求调度；Intervention 从不可变 micro/teachback 因果链计算第 3—7 天窗口，并在同一事务创建/恢复唯一 task 与 `retest_scheduled` receipt。
- `learning_rounds` 与 `learning_round_command_receipts` 为追加 migration；按 learner 的 PostgreSQL advisory lock、部分唯一 active index、目标唯一键和 `(learner,idempotencyKey)` 收据共同保证同一学生至多一个 active、同键重放或稳定冲突。开始/暂停/恢复均先复核授权和目标/round version；切换或恢复另一轮必须显式 `confirmSwitch`，旧 active 只会被暂停。
- 轮次目标只允许当前学生的已授权课时和一个既有正式知识点。已持久化轮次（包括 receipt replay）每次都先复核绑定：绑定课时来源已缺失为 `not_found`，撤权为不泄露 owner 细节的 `forbidden`；已绑定课时的教材、目录成员、正式知识点或任一目标版本事实消失/修订为 `invalid_state`；三者都只附白名单 `return_to_lesson` recovery action。微测与阐述都先在 round transaction 内 claim，再由 RoutedLearningUnit 从 immutable snapshot 恢复普通三题微测或费曼阐述命令；进程中断只能以同键重试，不能由不同 key 进入或由题库实时状态改变历史判分。微测 3/3 才进入 `teachback`；阐述通过后才将 round 标记 `completed`，而现有 Teachback/Intervention writer 仍单独生成间隔复测任务。#77 仅把到期 `spaced_retest` 任务接入 round：它保持原 cycle 的固定三题，完成后由 SpacedRetest→Intervention 写链，再以 cycle/schedule/effect/correlation 因果收据重验；之后每一步重新计算当前 content/catalog goalVersion。`teacher_assignment` 没有学生确认或学习闭环证明的 owner contract，必须在 source capability 和 round runtime 都以 `invalid_state` 拒绝，不能以教师目标冒充完成证明。首次查找不存在或不属于本人的 round 同样是 `not_found`，但不能据此推断 owner 内部细节。
- 学生 canonical Journey→Round HTTP handoff 只传 `lesson:<id>`/可选 `knowledge-point:<id>` stable ref：preview、start 与 lesson-scoped current 均委托同一 LearningUnit owner，Controller 不读 Prisma、不从 ref 猜测或转换数字 ID。lesson-scoped current 只在 active round 的已持久化课时与请求 ref 精确相同时返回结果；不匹配统一为 `round:null`，因此不向当前学生页面泄露另一课时目标。旧数字 preview/start 仅保留兼容转换，仍委托同一写者。
- #77 的 canonical `daily-task:<id>` preview/start 只传稳定 task ref。`Intervention` 的 Task Source capability 在 preview、开始和 task-bound round 的每次正常 phase 前重验学生归属、任务/周期版本与窗口；`learning_rounds` 以 additive taskRef/sourceRevision/cycle/effect receipt 冻结该 owner fence，旧 self-lesson row 保持 NULL 兼容。`knowledge_point` target 始终带 lesson/course/KP 三个引用；无 KP 的正式教师 target 使用独立 sealed `teacher_task` target（task/publication/target refs + `student_confirmation`），三列均为 NULL，绝不伪造 KP。学生确认由 `LearningRound → Intervention` 窄 Port 触发，Intervention 同事务写 `StudyTasksDaily`、`task_completed` durable evidence 及安全教学复盘输入事件；round 只保存并复验该 receipt，不复制任务状态。到期 `spaced_retest` 不调用通用 round 选题器：它复用既有 `SpacedRetestQuestionHandler` 从原 cycle 恢复固定三题，并由 `RoutedLearningUnit → SpacedRetestHandler → Intervention` 提交与完成任务；其 `spaced_retest` answer workspace 只以 roundRef 读取安全题面并提交 opaque 答案和 round version，Round 再恢复既有的 typed 提交，HTTP 不接收 task/cycle/source identity。失败后进入 source-specific `spaced_retest_reteach`，不落入普通 correction pool。Intervention 始终独占任务状态，LearningRound 不读任务 Prisma、不开第二会话或题库。
- #31-A 的五题强化由私有 `ReinforcementCycleHandler` 协调：Content `QuestionSupply` 以 learner+businessKey 一次冻结 8 道 reviewed 快照，仅向首期安全投影前 5 道；LearningEvidence 记录前 5 的 5/5 提交，Intervention 安排第 3—7 天的 `reinforcement_retest`，原 practice task 保持 pending/awaiting-recheck，余下 3 道与正式完成留待 #31-B。不新建 cycle 表，不修改旧三题 `ReinforcementPractice`、LearningRound 或 SpacedRetest。
- 默认 `AI_LEARNING_ROUND_ENABLED !== 'true'` 时 handler 在任何 owner 或数据库调用前返回 `feature_disabled`，外层 HTTP 固定为 404。生产 `LearningRuntimeNestModule` 仅把该深 handler 装入既有 `RoutedLearningUnit`；根 `backend/src/learning-core/public/v1` 只增加轮次 read/execute 类型，不导出 Journey/Content/Teaching 的私有 Port。
- 本 PR 是 Partial #73：除 fixed-three 微测/阐述协调及 round 级恢复 claim 外，`LearningRoundHandler` 的私有 deterministic `coach-action.v1` matrix 已作为 Ask 的读侧 gate，Intervention 也已收口间隔复测调度。policy 只允许 active/explanation 的普通回答、提示和再教进入既有 Ask owner；开始微测及 micro/teachback 的合法动作仅返回建议，未知、越阶段和 `start_spaced_retest` 统一 `retry_current_step`，不写消息、事实或 phase。低分 correction→固定 variant→新三题现由 round 编排。round-aware SSE 另以 receipt-first claim 和私有安全 journal 持久化 `text_delta | completed | failed`，按 round + 幂等键隔离重放；`Last-Event-ID` 只允许续播既有收据，不能新建模型调用，同 round 仅一个 active stream。每个新 attempt 固化 canonical V1 conversation ref 与 `ChatSession` FK，journal 再以 FK 属于 attempt；单会话软删在会话 owner transaction 内先标记关联 receipt `invalidated`（live claim 同时终态失败），随后 replay/append/settle 均失败关闭。clearAll 在未授权 journal/attempt 物理清理 participant 前会在同一 transaction、删除消息前稳定拒绝存在绑定流记录的会话，绝不留下半删正文。普通非 round SSE 保持原兼容帧；Issue #73 保持开启。
- #75 的普通 V1 Ask 只把现有用户文本交给 LearningUnit 私有的学习意图 gate；命中后，私有 matcher 仅从当前学生已授权课时与正式 Teaching membership 生成 canonical lesson/knowledge-point 候选及 server-derived version fence，HTTP、客户端与模型均不提供这些 ref。候选为空或 matcher 失败时保持既有 outcome。对命中候选，`RoutedLearningUnit` 在原 outcome 上追加可选 `goalSuggestion`，从而保留 Legacy Tutor 的不可枚举 V1 compatibility response；Student V1 Adapter 仅在普通非流响应或普通 SSE `done` 原子附加该安全字段。V2 与 round-aware stream 不走此建议传输路径。
- 学生正式 AI 学习教练 UI 是 V1 `URL /student/ai-teacher`：构建期 `VITE_STUDENT_AI_ENTRY_MODE=v1` 时主导航只展示这一入口，缺失、空或非法值保留双入口以便无数据回滚；V2 `URL /student/ai-teacher-v2` 保留旧深链接、会话/API/反馈/删除语义，只显示兼容说明与不携带 V2 session 的 V1 跳转。今日学习里的教师任务/到期复测和自主课时，以及课时、错题和对话建议入口都只把已有 canonical `daily-task`、`lesson` 或 `wrong-question` 提示交给 V1；V1 再经 LearningUnit preview 恢复当前来源、授权和版本。没有 V1 Round source 的既有强化练习仍留在其原有练习页，不伪造为 AI 教练来源。旧数字课时兼容页先从服务端详情取得 `lessonRef`，不由路由 ID 组装。资源层以 session epoch、AbortController 和 run key 丢弃旧响应，并把 active 或 preview-only 的服务端 `completionPath` 显示为可读学习路线。切换由服务端返回带 active round ref/version 的 `confirm_switch` action；前端 dialog 以 `Teleport` 隔离背景、打开时聚焦确认按钮、Tab/Shift+Tab 限于 dialog、Esc 取消并恢复触发按钮焦点；成功后若触发按钮已卸载则聚焦稳定的轮次面板。失败响应只严格解码白名单 recovery action：有 action 时唯一操作是“返回课时”，没有 action 才显示“重试”；不向 V1 聊天写入任何轮次状态。V1/V2 会话并未合并，#78 的错题闭环已完成而 V2 兼容债务仍保留。

教师授权班级读取现由 `LearningAccess.listAuthorizedClasses` 统一拥有：`GET /api/teacher/authorized-classes` 只返回班主任可管理的活跃班级、活跃学生数与固定范围，保留零学生班级；它不从学生清单反推班级，也不暴露学生明细或通用班级 CRUD。

教师自建教学班沿用教师端「我的班级」和 `/api/teacher/class-setup`。创建时在同一个事务中保存 `Class.teachingOwnerId` 和 `ClassTeacher(head_teacher)`，学生加入写入唯一的 `ClassStudent`，重复请求只恢复或保留原关系。LearningAccess、教师任务和学情仍读取这些原关系。管理端班级目录、用户的行政班分配和项目的行政班绑定只接受没有教学班归属的班级。历史班级没有可靠创建来源时保留空归属和原路径；迁移只增加可空字段、外键和教师内名称约束。一旦创建了教师自建班，发布回退版本仍须识别归属字段并隔离管理端；保留归属数据，不回退该字段。

共享邀请码由同一教学班生命周期维护，并按启用状态及当前拥有教师的班主任关系提供。学生确认和教师直接加入都由 `TeacherClassSetupService` 写入同一唯一成员关系，教材、任务和学情继续经既有 LearningAccess 读取。具体边界见 [教学班共享邀请码](CONTRACT.md#教学班共享邀请码)。

#506 通过同一 owner 管理学生退出与教师移除，保留原 ClassStudent 行。成员写入和任务发布获取同一班级行锁，发布事务保存每人的 StudyTasksDaily 固定接收记录。教师按原发布范围关闭已退出学生的一条未完成任务，沿用不可作答的跳过状态并保存教师关闭时间。学生按本人派发记录回看，班级学情仍通过 LearningAccess 读取当前有效成员。

家长关系管理同样只经 `LearningAccess.listGuardianRelationManagement` / `unbindGuardianRelation`：`GET/DELETE /api/parent/guardian-relations` 是只负责身份、严格输入、追踪与错误映射的浅 HTTP Adapter。列表只暴露启用家长与启用学生之间的 active 关系；`shared_self` 不产生可解绑目标。解绑以 receipt-first、CAS 和既有关系事件完成幂等状态变更，角色 HTTP 不直读或改写关系表。

## 2. Module 权责与状态归属

Test Center 保有试卷确认、冻结版本、派发、学生提交与教师公布。首次公布使用同一 PostgreSQL 事务保存经冻结卷与原确认题库记录双重核验的 `LearnerQuestionAttempt`，并通过既有订正适配器写入未得满分的错题。已公布重放不再写入。订正模块在本人错题本列表读取时，以逐题事实和已公布提交绑定核对测试来源的累计错题次数，保留历史记录和订正状态。作答事实不改写题库原题，也不为无标签试卷填充知识点、逐题用时或画像。Test Center 与订正服务共用 `backend/src/common/test-center-correction-scope.ts` 校验冻结题和公布分、规范化订正答案。由既有订正服务在 Review/Evidence 事务中记录已验证的派发作答与冻结题归属，Test Center 读取同一 Review 构建学生任务状态和教师进展，原卷成绩和通用错题本生命周期各沿自己的 owner。本次派发讲解由 Test Center 授权并读冻结题及首次公布作答，复用学生错题教练的分析模型入口。讲解不生成订正或完成事实。细则见 [测试中心公布的逐题作答事实](CONTRACT.md#test-center-published-question-attempts)和[本次派发订正](CONTRACT.md#test-center-dispatch-correction)。

| Module | 当前唯一职责 | 当前拥有/修改的状态 | 对外 Interface | 允许依赖 | 当前问题 |
|---|---|---|---|---|---|
| TeachingInstructions（现有 PromptAdmin） | 统一配置、发布版本、场景选择和生效校验 | KnowledgePrompt、KnowledgePromptVersion、其 N:N 教材绑定；会话引用仍由现有会话参与者维护 | 管理 `/prompt-admin`；教练仅消费 `TEACHING_INSTRUCTIONS` / `TeachingInstructions.resolve` | Prisma、ChatCompletionPort；不拥有学习事实和任务 | 新路径复用 V1 Gateway 开关与 alias；需先迁移，真实上游和生产尚未验收；目前支持文字及授权教材，附件未接入新路径 |
| Frontend | 学生、家长、教师和管理端页面壳、交互与 HTTP 调用 | 页面临时状态、Pinia 中服务端会话镜像 | `frontend/src/api/learning-insight.ts`、`frontend/src/modules/learning-insight.ts`、`frontend/src/modules/auth-session.ts`、`frontend/src/components/LearningInsightCard.vue`、`frontend/src/modules/learning-completion-feedback.ts`、`frontend/src/components/GrowthFeedback.vue`、`frontend/src/layout/AppMainLayout.vue` | 业务服务 HTTP | 启动经 `URL /auth/me` 恢复 `activeRole`，切换经服务端重新签发 Token；本地角色不再拥有授权决定；401/登出/切换以 epoch 失效旧请求，防止旧凭据或角色投影回填。#449 的共享画像 Module 只解码 allowlist 内的指数/等级/布尔证据摘要；`rebuild_required` 时不展示旧阶段，学生和家长复用同一卡片。其他学生画像字段仍待切流 |
| Identity & Access | 登录、用户、角色、权限、当前角色凭据和班级成员维护 | `User`、角色权限和班级成员；JWT 携带单一 `activeRole` | `URL /auth/login`、`URL /auth/refresh`、`URL /auth/me`、`URL /auth/active-role` + Jwt/ActiveRole Guard | Prisma | 每请求复核账号、tokenVersion 与当前角色；不决定学习投影范围，亲子关系生命周期由 LearningAccess 拥有 |
| SchoolOrganization（#878 一期管理入口） | 管理学校档案和教师任职，维护一校一教师的一条可恢复任职关系 | `School`、`SchoolTeacher` | 超级管理员 `/admin/school-organization`，由 [HTTP 契约](CONTRACT.md#学校档案与教师任职) 登记 | Identity 的启用用户与教师角色、PostgreSQL | 任职事实和学籍／任课事实分开。一校离职不改另一校，局部 `school_admin` 任职与平台角色独立。班级归属及 LearningAccess 接入以行政班与教学班边界为前置。 |
| 行政班管理（Classes） | 保留行政班 CRUD 及既有成员、任课关系；按权限读写行政班的学校归属 | `Class.schoolId` 引用 `School` | 现有「班级管理」，归属接口见 [学校归属](CONTRACT.md#行政班归属学校) | School 档案、当前超级管理员角色、PostgreSQL | 空归属为合法状态。教学班用 `Class.teachingOwnerId`，数据库约束禁止它同时有学校归属。归属保存不触发成员、任课或 LearningAccess 变更。 |
| IdentitySelfAccount | 家长本人资料/改密与学生本人安全账户投影的深 Module；隐藏原始载荷解码、角色复核、锁、密码 hash、tokenVersion 与最小审计 | 只修改当前 `User.name`、`User.phone`、`User.password`、`User.tokenVersion`；只读 StudentProfile/Grade，不拥有 Profile、UserRole、亲子关系或学习事实 | `IdentitySelfAccount.readSelfAccount` / `readStudentSelfAccount` / `updateSelfProfile` / `changeSelfPassword`；两个写用例接收 `unknown`。仅旧 `URL /student/profile` 可注入私有 `LegacyStudentProfileCompatibility`，将冻结旧投影和 name 写入转接到同一学生显示姓名 CAS | PostgreSQL `User` / `UserRole` / `StudentProfile` / `Grade` / `AuditLog`、bcrypt；不依赖角色 HTTP 或学习 Module | Student 投影固定提供 account/enrollment 版本、能力与 `grade:<id>` 稳定引用；档案缺失或无年级不会伪造默认值，失效年级失败关闭。旧 compatibility projection 对档案/年级异常显式失败，StudentController 不再通过 StudentService 读写 User/StudentProfile。角色 Controller 只传受信任 actor、原始 body与 IP；不存在 target ID 输入。成功审计只记录固定 changedFields/passwordChanged，拒绝审计只记录有限 reason code |
| Learning Access P4-B/P4-C | 集中管理亲子关系生命周期，并对学习资源做角色、关系和投影范围决策 | `GuardianRelationState` / `Event`；追加访问 `AuditLog`；`ParentChild` 为 active 兼容投影；`shared_self` 不持久化关系 | `LearningAccess.authorize` / `listBoundLearners` / `listAuthorizedLearners` / `listAuthorizedClasses` / `listGuardianRelationManagement` / `unbindGuardianRelation` / `changeRelation`；仅 #24 内部可用的 roster capture seam | Identity 账号/角色、PostgreSQL/Prisma | 同 ID 双角色返回 `shared_self` 且只限本人且无管理目标；独立家长只管理与启用学生的 active 绑定。解绑 receipt-first、CAS、可重放，立即使兼容投影失效。班主任班级读取在同一关系查询截止点复核账号、teacher 角色、head_teacher 与班级有效性；#24 roster capture 将同一班主任/班级关系与 active learner roster 固定为 revision 并写审计，且不对角色 HTTP 或根入口暴露；管理员特授未激活，学科教师/助教继续失败关闭 |
| Learning Core P1/P3/#70 | 对外提供版本化学习命令、流式事件和统一结果；内部提供学习闭环、轮次 owner 与 Chat 网络 Seam | Ask 仍通过 Legacy Adapter 修改旧聊天表；微测、订正、变式题与复测实现修改旧练习/错题表；`PaperAssessmentAttempt` 保存 OCR intake 及 server-owned reviewed selection；`LearningRound`/receipt 只由 LearningUnit 写 | `LearningUnit.read` / `execute` / `stream`；内部轮次 owner Port | ContentSupply、Journey 私有 source、Teaching 私有目录、LearningEvidence、Intervention、AI Gateway；不直接依赖角色 Module | 轮次 preview/start/pause/resume 已接入，默认关闭；它不写消息、证据或任务。微测—阐述—3—7 天复测闭环与安全学生试卷确认复用同一证据链；OCR 候选不是学习事实，任务完成仍委托唯一 Intervention owner |
| LearningAsset #49A | 拥有 AI 教练附件及 `paper_intake` 的 ingress、内容检测、asset identity、单 usage、撤权、cleanup intent、租约 worker 与崩溃恢复 | `LearningAsset` / `StageReceipt` / `Usage` / `CleanupIntent` 与私有对象根；不拥有聊天、消息、试卷 attempt 或教材文档 | internal-only `LearningAssetOwner.withOwnerTransaction` / `stage` / `readStaged` / `claimUsage` / `authorizeUsageRevocation` / `revokeUsage` / `reconcile`，以及私有 `PaperIntakeAssetOwner` 的 stage/attempt claim/one-shot OCR byte read/revoke | Identity 的启用 student 事实、PostgreSQL/Prisma、私有文件系统；不依赖角色 HTTP/Student/knowledge-admin | 学生试卷上传先进入受控 ingress 并只把 opaque `assetRef` 写入 attempt；OCR 先绑定 `paper-assessment:<id>` usage、单次读取内存字节，再在完成或失败时走 revoke/cleanup intent，绝不导出路径/key。已有旧 attempt 与教师收集上传仍是只读兼容边界；scope callback 后失效，物理删除只经已提交 intent；#49B 才把会话 participant 接入同一 transaction |
| WrongQuestionBook P3 读侧 | 为学生本人读取错题订正清单和 Stage A lifecycle 安全投影，隐藏引用校验、题目/学科/章节/知识点批量拼装和依赖失败收敛 | 不修改状态；读取 `WrongQuestion` 与已审核或已停用 `Question` 的正式内容/知识点事实 | `WrongQuestionBook.readLifecycle({ actorRef, wrongQuestionRef })` | PostgreSQL/Prisma；不依赖 Student 角色 Module | Stage A lifecycle 只返回安全 stable refs、`pending|resolved` 与 source fence；题目审核版本、content hash、正式课时归属或题目→知识点映射变化使 fence 失效。已停用题仅保留历史只读投影、action=`none`，不可再订正且不会回流 `QuestionSupply`。此 `Related to #78` A0 不创建 round、assessment 或第二个知识点状态；旧 `isMastered` 的读取与遗留手工写入均由学生角色私有兼容 Adapter 拥有，且不能改写订正状态；家长/教师不得用该 Interface 读取原始答案 |
| LearnerCourseJourney 读侧 | 为学生本人读取课程列表、课程目录和课时学习上下文，隐藏直接/班级项目授权、多表拼装、进度和跨章导航 | 不修改状态；只读项目关系、`Course` / `Chapter` 与 `StudyRecord` | `LearnerCourseJourney.read(...)` | PostgreSQL/Prisma；不依赖 Student 角色 Module | 当前只允许认证学生本人；缺失与越权详情统一 `not_found`；家长/教师后续应经授权投影复用稳定能力 |
| LearnerCourseProgress 写侧 | 完成本人课时，隐藏课程反查、直接/班级项目授权、并发锁、幂等、进度与下一课时 | `StudyRecord` 课时完成记录；同事务追加 `lesson_completed` 证据与 Outbox | `LearnerCourseProgress.complete(...)` | LearningEvidence、PostgreSQL/Prisma；不依赖 Student 角色 Module | 当前只允许认证学生本人；旧 HTTP 仍接收 `courseId` 但核心不信任它；其他角色与批量完成未激活 |
| Learning Evidence P2-A/P2-D | 类型化记录、原子批量、业务幂等、冲突识别、按学生查询，并为新事实生成版本化事件 | 追加式 `LearningEvidenceRecord`、幂等键、证据来源和同事务 `LearningEventOutbox` | 公共只读 `LearningEvidenceReader`；内部受限 `LearningEvidenceWriter` | PostgreSQL/Prisma；受信任的 LearningUnit/Intervention | 已接入的事实链都有 Outbox；教师任务发布/完成后反馈已收口，其他旧进度写入尚未收口 |
| Learning Events P2-D | 提交后扫描 Outbox、顺序调用进程内订阅者、成功确认、失败或无订阅者时延迟重试 | `LearningEventOutbox` 的交付状态、次数、下次可用时间和错误摘要 | `LearningEvents.subscribe(eventType, subscriber)` | PostgreSQL/Prisma、进程内 subscriber | 当前只有 `learning-evidence.recorded.v1`；已接 Insight，尚无三端投影订阅者或外部消息代理 |
| Learner Insight P4-A | 从追加式 LearningEvidence 归约知识点阶段、掌握指数与活动计数，提供可重建内部快照 | `LearnerInsightSnapshot`、每事件处理凭证与 opaque Evidence fence | 子模块内 `LearnerInsightReader.snapshot`；根 `backend/src/learning-core/public/v1` 不导出 | LearningEvidenceReader、LearningEvents、PostgreSQL/Prisma | #449 的在线消费者先重读已提交事实并按同一 fence 重算；3/3 微测、通过阐述、合法延迟复测分别形成 60/75/90 的阶段证据，旧 fence 必须重建；风险/习惯仍未激活 |
| Learning Projection P4-D | 授权后将同一 Insight 或活动读取裁剪为角色视图，隐藏关系查询、内部快照、聚合和证据版本对比 | 不拥有业务真相；当前无独立持久化投影 | `LearningProjection.read` | LearningAccess、内部 LearnerInsight、私有 Prisma Source | 已激活 `learner_insight`、学生 `learner_dashboard`、`learner_study_analysis`、`learner_practice` 与 `learner_sync_practice`、三个角色 HTTP Adapter、三个学生画像页和教师单生学情页；学生可读指数/证据摘要，家长仅读同源安全汇总，活动/待订正/练习正确率不表达掌握 |
| Intervention P2-C/P5 | 完成学习任务并隐藏归属校验、状态转换、幂等、证据和事务 | 拥有 `StudyTasksDaily` 的完成转换；教师发布为同一任务表逐学生创建 | `Intervention.dispatch/ progress`；仅 #24 内部可用的 teaching-review aggregate Source | LearningEvidence、PostgreSQL/Prisma；不依赖角色 Module | 学生完成、教师按全班/筛选组/个人发布、结果清单与完成后反馈已接入；#24 aggregate Source 仅按 Access 固定 roster、本地日期和时区返回 completed/pending/skipped 计数及版本，不泄漏 ref；家长支持仍在兼容窗 |
| FocusSession #13 | 管理已授权任务关联的短时专注会话、最小个人设备信号和受管设备锁定租约 | 内存会话及最小 `page_left`/`offline` 计数；不写任务、证据或掌握度 | `LearningFocus.start` / `end` / `recordSignal` / `read` | 仅通过 `Intervention.progress(learner_today_tasks)` 证明本人待完成任务；受管设备只经可替换 `DeviceFocusPort` | 当前为本地内存 adapter；个人设备不强制锁定，受管设备未授权即失败关闭，超时自动解锁；未来 Module 只能导入根 `backend/src/learning-core/public/v1` |
| LearningPlan P6 | 决定「今天先做什么」：行动候选归一化、固定优先级排序、学生本地日期判定、每日计划版本与家庭约定生命周期；普通项通过窄命令委托 Intervention 物化，强化项只委托 LearningUnit 五题周期 | `LearningPlanVersion`、`LearningPlanItem`、`FamilyAgreement`、`StudentPlanChoice` 与幂等映射；私有 `GuardianFamilyAgreementPageSnapshot` / `Item` 只保存短期脱敏分页展示，不是约定事实或历史；不拥有任务的 pending/completed 状态 | `LearningPlan.read` / `dispatch`；`LearningCalendarPolicy.scope` / `localDate` / `range` / `month` / `normalizeClosedPeriod` | LearningAccess、LearningEvents、Intervention、LearningUnit、PostgreSQL/Prisma；内部 calendar pure policy；不依赖角色 Module | 学生今日学习单、家庭约定与自主选择命令已激活；强化 target 是 `lessonRef+chapterRef+knowledgePointRef`，以 `plan-item:<id>` 调用已存在五题周期，周期经 Intervention 只创建或重放一条初始任务；旧三题 JSON 只读为 retired。`guardian_family_agreements` 必须先以 `family_agreement.read` 授权，再在 REPEATABLE READ 中把本家长/孩子的脱敏 DTO 固定为 PostgreSQL TTL 快照，续页重新授权并复核 owner/learner/版本/到期。cursor 只签名 snapshotRef+position；投影 action 仅含领域 target，前端边缘映射既有流程；日历 range 为含首含尾本地日期到半开 UTC 区间，`month()` 由同一 owner 返回完整 Gregorian 自然月本地日；严格日期/IANA 输入失败关闭；`normalizeClosedPeriod` 以同一算法和内部 Clock 判断周期已关闭；生产仍固定 Asia/Shanghai，个人时区未激活 |
| Content Supply P2-B/#109/#31 | 按调用者和稳定内容引用提供可用教材片段与来源身份；在 LearningAccess 授权班级后投影教师可发布的正式内容范围；审核后固定安全题集 | `Question` 的审核字段、不可变 review event 与 selection decision；不拥有学习任务、成绩、错题或学习事实 | `ContentSupply.resolve`；根 `ContentCatalog.listTeacherAssignableScopes`；学生本人 `QuestionSupply.select`；受信任 Projection 的 `QuestionSupply.countAvailableForLessons` | 内部 ContentAccess、LearningAccess、module-private `QuestionSelectionGrader` / `QuestionReviewOwner`、TeacherAssignableContentSource、Prisma、RAG | `QuestionSupply` 只返回安全题面、选项和快照标识，或按课时的安全可用题量；答案/讲解与判分材料只在 LearningUnit 可注入的私有 grader 中使用。教师 requester 仍失败关闭，等待课程/学生授权用例；既有题默认 pending_review。专项 5+3 会话、任务物化与提交已接入，LearningPlan 只传真实章节/知识点 pointer 与 plan item business key，不构造题目或第二任务 |

`#39` 的受限 `QUESTION_AUTHORING_OWNER` 仅注入教师 Adapter；`GET /api/teacher/questions` 接受规范 `class` / `binding` / `course` scope、可选 `state`、`cursor`、`limit`，先复核持久化教师角色的 `question:view` 及当前课程范围。列表以 `id DESC` 和 `q1:<id>` cursor 续页，固定 `Cache-Control: private, no-store`，且仅返回题干摘要、题型、难度、来源、authoring/content/placement version 与 `isOwner`；答案、解析、content JSON、hash、审计和学生数据均不返回。经同一 current scope 的 `GET /api/teacher/questions/:questionId` 才可返回严格白名单的题干、选项、正确答案、解析和管理版本；它不返回任意 `content` JSON、hash、审计或学生数据。`POST /api/teacher/questions` 已接入同一私有 create-draft owner：仅接收 scope 与草稿白名单、必填幂等/追踪上下文，owner 在事务内重验持久 `question:create` 和当前 scope，并以 `teacherRef + idempotencyKey` receipt/canonical command hash 固定首次 `questionRef`；同键漂移冲突，不复用审核事件，响应同样为 private no-store。`POST /api/teacher/questions/:questionId/bind` 由同一 owner 在同一 Prisma 事务内锁定账号、班级/教师关系、binding、课时、主要知识点和项目课程关系后重新验证范围、本人手工题所有权和 `published_unbound` 的 placement CAS；只写同课程课时、主要知识点和对应 relation，迁移到 `published_ready` 后才符合安全 `QuestionSupply` 的新选择门槛。`POST /copy` 在同一锁和当前 scope 内仅复制本人已发布手工题的内容与选项为新 `draft`，不携带审核、placement、选择/作答或其他历史；`POST /retire` 以 contentVersion CAS 软停用本人已发布手工题，保留原题与历史快照但令其不再进入新选择。课程后台旧重生成器仅可删除自身标记、且未进入 authoring 状态的 `generated` 题，不能删除或改写手工题与其发布 placement。
| Student V1 | 学生问答、练习、错题兼容写入、任务、报告与来源访问 | 多个学习相关表、聊天 V1；不再拥有课时完成写侧、Dashboard、学习分析或三种练习聚合 | `/student/*`；会话生命周期由 `StudentChatSessionService`、Dashboard/学习分析/智能/专项/同步练习由 LearningProjection、课程旅程读由 LearnerCourseJourney、课时完成由 LearnerCourseProgress、问答/练习由 LearningUnit、错题列表由 WrongQuestionBook、任务完成由 Intervention 适配；错题 AI 分析由私有深 Module 承担 | Prisma、RAG、Chat Gateway Port、Auth | 内部仍过宽；会话生命周期、Dashboard、学习分析、三种练习、课程旅程读、课时完成、SSE、错题列表、错题 AI 分析与任务完成已迁出复杂性。旧 LearningRuntime 仅保留消息读取薄转发；周期报告、日历和历史等读侧仍待复用 Projection |
| Student V2 | V2 会话、消息、反馈和知识库切换 | `ChatSessionV2`、`ChatMessageV2`、反馈；Ask 成功时事务内委托 LearningEvidence 写事实 | `/student-v2/*` | Prisma、ContentSupply、LearningEvidence、Chat Gateway 路由配置 | Ask 内容读取已统一走 ContentSupply，模块缺失时失败关闭且无直连旁路；原始查询和其他路由仍在兼容窗 |
| Teaching Administration | 教材、课程、班级、项目与教学配置 CRUD；明确确认课时与不可变教材范围的正式 binding；教师私有教材结构候选及其固定 ingress/回退；课程方案/课时内容生成只交给私有 `CourseGenerationAiService.completeJson` | 教材、课程、章节、知识点、班级、项目；`CourseContentScopeBinding` / `Idempotency` 与知识点重绑审计；课程私有 `teacher-structure-candidates/<courseId>` 下的候选 sidecar、全组 commit marker、receipt/backup 与 SHA 绑定 recovery state | 各管理 Controller；`CourseContentBindingService`；内部 `completeJson`；私有 `TextbookStructure` 读侧、固定候选 importer 与 receipt-bound deploy rollback | Prisma、DocumentVersioning ready 读事实、私有 immutable source storage、RAG、AI Gateway Chat Port、AI 模型兼容 Adapter | binding 只接受 ready 同源 stable refs，新 ready 不自动替代；创建/替代/退役和知识点重绑经固定锁序、幂等与审计。教师候选先在任何 sidecar 可见前持久化 receipt/recovery，只有每段 source hash、当前 binding、全组 commit marker 和教师权限同时成立才可读取；读侧在返回候选及打开 PDF 前都校验实际 PDF/manifest，任一损坏失败关闭。回滚只消费同一 receipt/backup，逐项 CAS，进程中断后仅在确认死持锁者时接管 recovery；不得覆盖第三态文件或删除被其他候选引用的 immutable asset。#109 仅通过 ContentCatalog 内部受限读侧消费 active binding，不写 binding、不自动采用新 ready version，也不把 Prisma model 暴露给教师 HTTP。`TextbookStructure.teachingThemes` 和原书独立回顾内容只供教师人工复核，不创建或重归属正式内容，绝不进入学生、题库、AI 教练或正式知识库 |
| Knowledge Ingestion | 文档上传、解析、分块、章节树、向量化和重处理编排；`KnowledgeDocumentProcessingService` 拥有 durable receipt、租约与重试，`DocumentImportService.run` 仍是 legacy 产物写入执行器 | 知识库、文档、内容块、章节树、Embedding、`KnowledgeDocumentProcessingJob`、版本质量复核 | `/knowledge-admin/*`；legacy 上传/ZIP/预览确认和单文档重解析/OCR/重向量化只受理任务；受控 `/versioned-pilot/*` 只受理环境精确声明的两份既有文档；内部 `run(documentId, standard | automatic | ocr)`、`rebuildExistingVersion` | Prisma、Parser、Blockify、Outline、RAG、OCR、DocumentVersioning、AI Gateway Chat Port | 管理 HTTP 不等待 OCR/向量化：worker 以 PostgreSQL 任务租约执行 `queued → recognizing → validating → quality_review → embedding → retrieval_validation → published`。`versioned` pilot 在私有 staging/version generation 中完成 OCR/解析、Gateway 质量复核、目标模型/维度向量和锚点检索验收；review、vector pointer 任一未 ready 时 promotion 失败且旧 ready pointer 不动。`DOCUMENT_VERSION_RETRIEVAL_READ=enabled` 时，RAG 只对有 ready pointer 的文档读取 version chunk/vector，其余仍读 legacy；关闭即回退。旧批量 parse/embed/reparse-all、replace 和保存编辑仍为兼容同步入口，未纳入 pilot。|
| DocumentVersioning B1 | 不可变 `KnowledgeDocument` generation 的版本私有状态、策略快照、attempt/CAS 和管理读侧；隐藏 source、artifact 与 retrieval generation 的持久化细节 | 新增 version/source/content/block/chunk/outline/section、embedding generation/vector、retrieval pointer 与 backfill/cleanup audit；root 的 nullable ready pointer | 私有 `begin` / `resumeBuilding` / `writeArtifacts` / `promote` / `markFailed` 与 retrieval 对等用例；三个 `/knowledge-admin/documents/:documentId/versions*` 管理只读 API；管理员文档内容预览在 root 有 ready pointer 时读取该版本私有 artifacts | PostgreSQL/Prisma、版本私有 source storage/embedding capability；不依赖课程、班级、教师 HTTP 或 ContentSupply | 有 ready pointer 的预览只读取该版本的 blocks、contents 或 chunks，缺失即失败关闭，绝不回退 legacy 表显示旧 generation。#107-A 仍是未接生产的私有候选编排，上传、确认、解析、OCR、reoutline、保存和替换仍写 legacy 表。它不满足 #108/#109 的 B2 前提；只有后续 B2 全入口切流与 generation-1 apply 票完成后才能解除该依赖，课程 binding 与前端仍不在本票范围 |
| RAG & Model Calling | Embedding、检索、引用组装和 LLM 请求 | Embedding 与检索派生数据；`TokenUsage` 尚未由当前 RAG 调用链记账 | Nest provider methods、内部 `ChatCompletionPort` / `EmbeddingPort` | Prisma、Outline、AdapterRegistry、AI Gateway | V2 非流式与 V1 SSE 可走 Gateway；Embedding 已有独立 Gateway Port 与 alias/维度契约，但仅显式 `EMBEDDING_PROVIDER=gateway` 时切入，管理端及默认兼容路径仍可在业务服务内持有凭据并直连提供商 |
| OCR | 调用独立 OCR 进程；文档处理链编排写回，拍题只读文字坐标 | 文档链维护 OCR 结果及后续章节/向量派生状态；拍题布局读取不写业务状态 | `OcrService` | Prisma、Outline、RAG、Blockify、OCR HTTP | 远程进程是实际 Seam；拍题只读入口与既有文档持久化编排分开 |
| Persistence | 提供 PostgreSQL 连接和 Prisma Client | 全部业务权威数据 | 全局 `PRISMA` token | PostgreSQL | 几乎所有 Module 可直接写库，领域状态缺少单一拥有者 |
| AI Gateway | 境外鉴权并转发模型请求 | 仅运行配置；不得持久化业务数据 | `URL /v1/chat/completions`、`URL /v1/embeddings`：model alias、fallback、超时、稳定错误；Embedding 固定维度并标准化结果 | 模型提供商 | Chat 与 Embedding 契约和业务侧 Port 已验证；V1 SSE/V2 非流式和 Embedding 均未发布生产配置，业务侧保留显式兼容路径 |

DocumentVersionWriteCutover 是默认关闭的创建入口编排 owner。启用后，普通上传、preview confirm 与 ZIP member 必须先由私有 source storage 原子接受为 opaque staging ref，再以 knowledgeBaseId/sourceSha256 的 source reservation 复用唯一 logical root，并以独立 command receipt 记录每个 online identity；ZIP 同名 member 由 archive position 区分。receipt-bound attempt 的 claim、artifact write、promote 和 failed 各自在单个事务内同时 CAS receipt lease/state 与 version attempt state。租约过期后，DocumentVersioning 在一个事务内封存旧 generation 并重开原回执，下一次 claim 在独立事务内分配新 generation。receipt-bound generation 禁止裸 resume。新 root 的 ready projection 仍只由 promote 更新，legacy artifact 不双写。enabled 的 versioned root 文件读取只经受控 source-storage read capability；删除在任何 source 删除前失败关闭，完整 versioned delete 仍属后票。

九上数学当前 PDF 读取修复（#984，2026-10-09，候选）：正式已 ready 导入重放仍验证实际文件、清单指纹、用户和目标身份，但不再执行可替换性预检或课程同步。`DocumentVersionWriteCutover` 将匹配的重放交给 `DocumentVersioning.reconcileReadyImport`，后者在 Serializable 事务内重验回执与当前 root/version，只重算知识库衍生状态，不修改不可变产物、binding 或教师记录。状态汇总区分合法 ready 根与没有任何 generation、实际 legacy chunks 完整的兼容根；混合库不伪造向量完成状态。仅 KB70 / Doc519 / 已确认 PDF 哈希的新问答在 RAG 每轮快照中排除旧 Markdown，背景与检索共用该快照，当前来源失效即拒绝；历史引用及其他教材政策保留。仍复用现有课程知识点入口，不新增 PDF 目录 UI；实际线上模型和页面验收另记。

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

`DocumentVersioning B1` 已在同一知识域建立版本私有表与管理读侧，但尚未接入 legacy 写入口。它以 `building → ready | failed`、attempt token 和 `stateVersion` CAS 管理 generation；`ready` document/retrieval artifact 由数据库约束与触发器保护为不可变，旧 ready 是否 current 只由 root/retrieval pointer 派生。`textbook | generic` 与 `lexical | vector`（后者连同 model alias/dimension）是 generation 的策略快照，不从运行环境或文件名反推。受 `knowledge_base:edit` 保护的 `URL /knowledge-admin/:kbId/documents/verified-import` 是唯一例外：默认只接收原 PDF 与本地已审核的连续页级清单，先核对 SHA-256，再经 receipt-bound `compileVerifiedTextbookCandidate` 复用相同的 begin/writeArtifacts/quality/vector/promote 流程；客户端不得提交向量或任意 chunk。仅九上数学（KB 70、课程 78、固定原书哈希）和九年级全一册英语（KB 73、课程 81、固定原书哈希）可声明 `teacher_reviewable`，该模式还要求 `course:edit`：待复核清单编译为 ready 后，由课程同步器受控同步课程目录、以审计 binding 替代旧 active binding，并创建或更新带来源标记的课时级待复核锚点；不写题库题目也不自动评分。其它教材继续适用已审核或私有候选门禁；包含章节页范围和小节页码的原书目录指纹、知识库和目标课程的九年级/固定学科 code、既有绑定的 ready/原书哈希/知识库/精确小节范围，以及占位课时正文和知识点先在版本晋升前预检；课程目录、binding 与来源锚点同步加入版本晋升的同一个 Serializable 事务，不匹配或同步失败时回滚课程写入并保留旧 ready/binding。来源锚点写入前复读每课时唯一活跃绑定的 document/outline/section ID，拒绝已退役幂等回执造成的缺失或错误绑定；普通教材 bootstrap 不自动替代活跃绑定。

九上数学的同一固定原书在上述 `teacher_reviewable` 新导入中必须提供覆盖 30 小节的 `structureSections`；它复用现有教师结构 DTO，不能提交 source/version refs、chunks 或向量。原页 contents 保留为 `sourceOnly` 对照，只有对应的正文块进入 RAG；显式语义角色优先于原始 OCR 图注/噪声分类，编译器拒绝任一已声明语义支撑块未进入实际 chunk 的假成功；白名单块键/知识点键/栏目角色由实际 `blockIdRange` 推导 chunk 映射，客户端 chunk 映射不可信；切片、拆分和重叠文本按实际字符跨度保留所有贡献块，不能复制整组映射或丢失重叠块。缺少有效结构正文时失败；使用与页面同版本的 markdown-it 解析结构，标题、分隔线和纯图片不能作为正文；完整来源页码项及列表、版本、完整纯来源字段值与原书导航标签不能单独充当语义支撑；页码判定不全局删除变量或数学符号；不能只因来源字段前缀而排除随后真实讲解。按实际小节编码归一化的阿拉伯/中文/圈号/罗马编号及Markdown标题、点名/栏目标题与来源占位不能作为知识点的唯一语义支撑；入口、版本正文生成和绑定读取共用此门禁，不能将已生成正文退回来源占位。结构草稿及哈希保存在同一不可变版本的 contents metadata，教师读侧先核有效当前绑定、原书与知识库身份，再按该版本章/节读取并由服务端填入 source refs；版本内草稿的清单哈希是审计指纹，不要求已删除的上传清单成为存储对象，仅校验同版本不可变 PDF。七/八年级原侧车路径仍要求 PDF 与清单双对象。跨页正文块的 sourcePages 集合随块保存，chunk 与引用页范围来自实际贡献块，不能只取块起始页。课程同步以同版本结构块生成小节完整正文；旧来源占位或与旧绑定版本生成正文逐字相同者可替换，教师修改、复核记录、关联题目或子知识点阻止替换。该修复不新增学生/AI 公共接口或评分权限；结构候选仍待人工复核，发布验收须核对生产正文、原书及 AI 实际引用。

七上数学等已完成 Agent 逐页阅读的教材可随同 verified-import 提交受限的 `bookPackage` 与 `questionCards` JSON。服务端逐页比对 package 原文与 approved manifest、原书 SHA、章节/知识点/题卡/图形引用，并只把验证后的原文块、带精确教材摘录的 AI 知识点文章及不可变题卡写入同一版本私有 contents。每个课时另由这些已验证实体确定性投影四个 `TEXTBOOK_LESSON_MODULE`：知识点、思考与交流、例题与解答、思考与练习；模块节点只保存同课时知识点/原文块/图形/题卡稳定引用，是阅读和后续受控调用目录，不复制正文或新增存储边界。只有具备直接教材块映射的知识点可进入候选 RAG，且原文块同步带有 `knowledgePointKeys`；课时级语义候选保持待核且不可检索。知识点仍为 `pending_human_review`，不能被表述为人工核准或学生发布。没有独立概念的复习、综合实践以原课时目录作为题卡调用模块，不制造知识点；题卡只能绑定本课时正文块，若声明 `source_checked` 知识点还必须与题卡共用其教材块。所有物理页继续以 `sourceOnly` 留作对照。题卡和课时模块都不会进入通用 RAG chunk，题卡没有生成答案键且不会自动写入公开题库、评分或学生端。版本 manifest 保留 package 哈希、图形目录、数量和来自 immutable source bundle 的 archive/member 来源。`URL /knowledge-admin/:kbId/source-bundles/:bundleRef/verified-textbook-import` 仅在目标和归档库的年级、学科与非空教材目录身份完全相同时，才可用 `sourceKnowledgeBaseId` 复用服务端已归档 PDF；仍须以清单 SHA 在压缩包中唯一锁定 PDF，不能跨教材读取任意资料，也不再重新上传原 PDF。

V18 的 `xiangyang.textbook-local-review/v3` 与 `xiangyang.textbook-question-cards/local-v3` 走独立解码器，保留上述 v2 校验。v3 以同版连续页正文的 Unicode codepoint 跨度核对定义、题干、分问、前置情境与原解；允许同册跨节知识点关联及没有印刷图号的原书裁图，图与题干、原解及知识点文章须分别有双向一致的归属；更宽泛的原始概念关联独立保留，不混作文章配图。题卡全文由跨度生成并完整持久化；结构片段未覆盖全文或丢失水平空白时按原文呈现，JSON 仍保留分问树；教材定义、带跨度分问及原解由原文跨度重建。原书裁图使用附带 SHA256 的无损 WebP 内嵌在同一不可变版本 manifest，由服务器验证格式、大小和解码；不接受远程图片地址。题卡/活动/例解及解答块不进通用 RAG；AI 讲解与精确教材定义继续标记人工待核。服务器维护 CLI 可成对传入 `--book-package`/`--question-cards`，仍调用 VerifiedTextbookImportService，不直接 SQL 写指针。知识库管理预览及原书文件读取均复用目标文档授权；文件授权在打开来源前执行。共享文档读取器仅使用JWT当前角色的有效数据库归属、当前角色grant或直接用户grant；当前admin_super才适用例外，版本化内容/文件及版本读接口均传入同一角色上下文；已有ready原件的不可变读取不受写入开关影响。知识库管理预览经授权后，从同一 current-ready generation 返回结构 manifest 与 contents，按章节及四栏目展示；原解折叠、前置材料不自动带出原解。没有新增数据库 Schema、学生题库或评分入口。已锁定包也可经现有发布上下文的单册步骤进入同一版本服务：真实备份之后才接受固定哈希的三份JSON，复用已留存原书，逐项读回后记录回执；没有通用命令或SQL入口，重放不会把已被后续修订替代的版本切回。

教师知识库的版本化教材目录和结构化正文弹窗通过 `GET /knowledge-admin/documents/:docId/pages/:page` 读取指定物理原页。请求携带目录对应的 `versionRef`，服务端核对当前角色、目标知识库和同一文档的当前就绪版本，再用已校验的私有 PDF 生成单页 PNG。非版本化教材沿用既有原件读取入口。

版本私有 source/content/block/chunk/outline/section 与 retrieval generation/vector 均只归属 `documentVersionId`（或版本私有 parent）；旧 artifact 表继续是 legacy 兼容 owner，直到后续 B2 全入口切流与 generation-1 apply 票完成。#107-A 的私有 seam 不解除 #108/#109 的 B2 依赖。B1 的回填脚本只接受人工 policy manifest，默认 `--dry-run` 以 document ID 稳定分页、读取并核验 legacy source/artifact 后输出脱敏候选/失败报告；本二进制拒绝 `--apply`。没有新增前端或课程内容 binding，不能以旧 outline/section 数字 ID 作为 versioned 教材的长期 binding 身份。

七上数学 V18 的管理浏览与 RAG 章节定位共用 OutlineService，从 current-ready structured manifest 与 source-block 页关系只读投影，有本节sourceOnly原栏目时以其页域定位入口，无此来源才回退全部来源页；前置知识依据保持真实原页；原栏目末页保留同页小节接续，不按下节起页减一截断。当前v3的唯一图号只读清单定位物理页，挂接同版覆盖该页的真实chunk并明确未传像素，不引入题卡或图描述；来源解析保留该准确页。管理入口先核验当前角色和 grant，不要求把不可变版本回填到 legacy 或版本 outline 表；目录保留原稳定引用，四栏目仍复用同版内容预览。新学习的 RAG 快照仅对 KB63 的同源 document522/v3 加入现有固定 PDF 切流，排除该库旧 Markdown，失效失败关闭；其他教材及历史来源读取保持原规则。图表编号与章节码分开识别；当前v3的自然定义问法在既有候选中优先精确原定义，历史问法不覆盖本轮追问，其他解析器保持排名。普通 V1 教练电脑端对物理页和版次明确的 PDF 引用，先使用同一份学生文档授权和整文件校验，从不可变原件生成单页图；非电脑端、完整 PDF 和版次或页码不齐的旧引用沿原短期票据打开，前端校验同源相对 URL。单页仅保留当前预览所需的浏览器对象 URL，取消、切换会话或身份时清理，晚响应不得出现在新会话。普通教练持久化适配仅将正整数来源ID组成正式contentRefs；确定性定位的临时负数chunk不伪造实体，原对话来源仍保留，Evidence核心校验不放宽。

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

`read` 以 `view: courses | course | lesson | continuation` 表达读取；课程浏览的可选 `limit` / `cursor` / `status` / `subjectRef` / `keyword` 仍是同一个 Journey 用例，不形成第二个课程 Repository。公共边界只接受 `student:<id>` 和稳定课程/课时引用。Prisma Reader 内部统一直接项目与活跃班级项目授权，组装目录、进度、课时内容和前后导航。课程浏览的 cursor 只由 Journey 签发，绑定学生、标准化筛选、首屏 `asOf`、版本与续位；续页重新读取当前授权和版本，变化失败关闭为 stale，撤权课程静默排除。缺失与越权详情都映射为 `not_found`，不暴露课程存在性。自主学习 canonical Adapter 只接受 `activeRole=student`、稳定引用并白名单输出；数字 ID 的旧 `/student/courses*`、`URL /student/lessons/:id` 继续兼容，家长和教师不直接获取原始课时内容。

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

学生 `WrongBook.vue` 当前使用 A 方案：桌面目录与详情并列，手机点入题目后收起概览与筛选；题面/选项/解析复用共享安全数学富文本渲染。默认兼容路径仍读取 `URL /student/wrong-questions`，重新作答由既有数字订正路由进入 LearningUnit；学习轮次开关开启时保留携带 `wrongQuestionRef` 跳转 V1 的路径。前端严格解码服务端 `isCorrect` / `resolved`，两者独立显示，网络重试复用本次答案的幂等键；不将会下降的兼容 `wrongCount` 说成历史错误累计。本人列表从同一读侧取得已知累计次数。桌面先展示待订正和已知复错，同组保留原收录次序。多选只兼容无歧义的旧标签序列化格式，不在前端判分。结构化 AI 错题自动入库、上传选五题、诊断档案和回顾排期不由该页面创建，验收边界见 `docs/错题本A方案实施验收.md`。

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

`WrongQuestion` 只拥有 `pending|resolved`、CAS 版本、单调错误次数和 source fence；变式、复测及其阶段仍由 LearningUnit/Round/Intervention 拥有。`PrismaCorrectionAttemptProcessor` 先在既有短事务内提交 grader 判定、Review 和 Evidence；事务释放后以派生 business key、Review identity 和原 source/state fence 调 private lifecycle writer。writer 只写 canonical 状态、receipt 与 learner revision，不再创建第二 Review；同 key 重放先命中 receipt，来源/状态冲突失败关闭。它绝不接收答案或自行判题。根 `backend/src/learning-core/public/v1` 只暴露学生本人订正所需的安全读取投影，且没有 writer token。`LearningRound` 只以 stable `wrongQuestionRef` 和 source fence 消费该投影：pending 无正式知识点时只拥有一个 `correction` 阶段的订正专用 round；resolved 无正式知识点不创建 round/receipt/Evidence，而以 `return_to_wrong_book` 恢复；resolved 有知识点时每次启动新建 round 和 Content owner 的新三题快照，绝不复用 completed round 的证据或 assessment。Round 只接受携带同一 Evidence `effectRef`、前后 source revision 的预期订正变更，任一外部 source 变化（包括同状态）均以 `invalid_state` 关闭。后续仍委托既有 Correction、Variant、LearningEvidence 和 Insight owner 写入。canonical `/corrections` HTTP 仅以 source fence 委托 LearningUnit 的 round correction；答案、解析、数字 ID 与内部 receipt hash 不跨出该边界。当前/by-id round 读取按持久 source 返回唯一恢复动作：课时为 `return_to_lesson`，错题为 `return_to_wrong_book`。旧列表和数字订正路由仍在兼容窗，但其含答案的多表读取降为 Student 私有 compatibility reader。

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
| 学习核心统一公共入口 | `backend/src/learning-core/public/v1/` | Student V1/V2、家长与教师 Controller；未来业务 Module | `LearningCoreNestModule` 组装 Intervention 及其他核心自有能力；`LearningRuntimeNestModule` 只在外层组合仍依赖 Student/RAG 的 LearningUnit Legacy Adapter；测试使用 In-memory Adapter | 新增业务 Module 不得 import `backend/src/learning-core/implementation/`、`backend/src/learning-core/adapters/`、`backend/src/learning-core/compatibility/`；仅组合根和登记在迁移清单中的 Legacy Adapter 可临时例外 |
| 学习事实 Seam | 公共入口导出 `LearningEvidenceReader`；写入 Interface 保留在 `backend/src/learning-core/evidence/public/v1` 内部 | 受信任的 LearningUnit/任务 Module 写；未来投影 Module 读 | 生产 `PrismaLearningEvidenceAdapter`；测试 `InMemoryLearningEvidence` | 角色 Controller 不得直接写入；批量写入必须原子化 |
| 学习事件 Seam | 公共入口导出 `LearningEvents` 和 `LEARNING_EVENTS` | 当前 LearnerInsight；未来 LearningProjection 和干预 Module | 生产 `InProcessLearningEvents` + Prisma Outbox；测试使用 In-memory Outbox | 事实与事件同事务；提交后至少一次；无订阅者不确认；订阅者按 `eventId` 幂等；事件不含私密证据详情 |
| 学习者洞察内部 Seam | `backend/src/learning-core/insight/public/v1/` 只导出 Reader；根公共入口不导出 | 后续 LearningProjection，不允许角色 Controller 直接依赖 | 生产 Prisma 快照/凭证 + 事件订阅；测试 In-memory Store | LearningEvidence 是真相；Insight 可重建；角色读取必须经 LearningAccess 和 LearningProjection |
| 学习授权 Seam | 根公共入口导出 `LearningAccess` 和 `LEARNING_ACCESS` | 后续 LearningProjection 与其他受信任核心 Module | 生产 Prisma 关系状态/事件 + active 兼容投影 + AuditLog Adapter；测试 In-memory Adapter | 只接受受信任 ActorContext；关系变更幂等、可审计并核对实际角色/账号；待确认不授权、解绑立即失效。教师班级上下文可表达班主任全班范围，或由 `ClassTeacher.subjectId` 证明的任课学科范围；缺失学科关联不授权。教师决策携带可证范围与排除私密内容字段策略；依赖/审计失败则失败关闭 |
| 三端投影 Seam | 根公共入口导出 `LearningProjection` 和 `LEARNING_PROJECTION` | 当前学生/家长/教师 HTTP Adapter；未来业务 Module | 生产组合 LearningAccess + 内部 LearnerInsight + 私有 Prisma 读取 Source；测试用 In-memory Source/新鲜度 Adapter；外层 `backend/src/common/learning-core-http.ts` 统一转换 HTTP 错误与追踪上下文 | 必须先授权；`learner_insight` 才可表达掌握阶段，`learner_dashboard` 与 `learner_study_analysis` 只表达活跃度/进度/待订正数，`learner_practice` 只表达历史练习表现与推荐理由，`learner_sync_practice` 内聚有效项目授权、目录与练习进度；教师 `teacher_class_course_progress` 与 `teacher_preparation_workspace` 只在当前班主任班级授权后，以 active roster、active 项目课程和 `lesson_complete` 去重槽位返回聚合；后者的课时题量只能委托 Content owner `QuestionSupply.countAvailableForLessons` 判定，不能返回 learner/题目答案/Evidence 或由角色 Adapter 重算；#95 `teacher_paper_batch_result` 按 sealed kind 选择受限 source：整卷先用不含成员 scope 重验 class/course/binding 的完整分页唯一性，再读当前 roster、受 owner-scoped snapshot 约束的 child，并在输出前重验 decision 与 snapshot token；已确认 receipt 还须对应正确 learner/source 的 committed Evidence。白名单仅输出 batch/version/fixed count 与七桶 availability（`unavailable` 与 `failed` 分离，`access_revoked` 映射 `redactedItemCount`），不返回 learner/attempt/Evidence/OCR/答案/coverage，且不代表完整批改分析；角色 Adapter 只依赖根 `backend/src/learning-core/public/v1`，不 import 核心内部路径 |
| 内容供给 Seam | 公共入口导出 `ContentSupply`/`CONTENT_SUPPLY` 与 `ContentCatalog`/`CONTENT_CATALOG` | LearningUnit 与未来测评/推荐 Module；当前调用方是 V2 Ask、学生教材目录、来源 availability/preview/file Adapter | 生产 `PrismaContentSupplyAdapter` 与 `PrismaContentCatalog`；测试 In-memory/窄 Store | 调用方不得读取解析、向量、文件路径或 ORM 字段；目录与来源元数据逐教材经内部 ContentAccess 后只返回 stable ref、文件展示名、类型和 revision ref；canonical outline 的每份 document 同样携带已验证的 `revisionRef`。学生 AI 回答中的 `documentVersionRef` 只可从同一已解析的 ready `KnowledgeDocumentVersion.versionRef` 投影；legacy 或不能证明版本化来源的引用省略该字段，绝不由 `documentVersionId` 或其他行 ID 推算 generation。`URL /student/learning-materials`、`URL /student/learning-sources/availability`、`/preview` 与 `/file` 均为 no-store 只读；preview 只以 document/chunk/revision stable refs 返回最多 20,000 Unicode code points 的解析块，读取前后都复核当前 ContentAccess 与 revision。`/file` 只把 canonical refs 和单 Range 交给 ContentCatalog，后者以私有 descriptor 在首字节前复核授权与 revision；路径、storage key、ticket 和公开 URL 不出 Module。撤权、退役、chunk 不属于 document 或版本漂移均失败关闭。受信任 Projection 可通过 `QuestionSupply.countAvailableForLessons` 获取已审核安全题量，但不能读取答案或题目正文；旧 file/ticket 路径仍为兼容窗，未在本阶段退役。家长/教师原始内容访问仍须显式授权，三端学习摘要走 LearningProjection |
| 错题生命周期 Seam | 公共入口导出 `WrongQuestionBook` 和 `WRONG_QUESTION_BOOK` | canonical 学生错题 lifecycle HTTP Adapter；未来受信任学习 Module | 生产 `PrismaWrongQuestionLifecycleProcessor` + `WrongQuestionLifecycleReceipt`；测试窄 Store，统一经 `WrongQuestionBookHandler` | 只允许合法 `student:<id>` 与 `wrong-question:<id>`；公共投影仅含安全状态/动作/版本/计数/展示文案，答案、选项、解析、数字 ID 和 hash 均不出根 Interface；owner 以 `stateVersion` CAS + immutable receipt 保证重放，旧答案列表仅由 Student 私有 compatibility reader 提供且不是 writer |
| 课程学习旅程 Seam | 公共入口导出 `LearnerCourseJourney` 和 `LEARNER_COURSE_JOURNEY` | 当前学生课程/课时 HTTP Adapter；未来受信任学习 Module | 生产 `PrismaLearnerCourseJourneyReader`；测试 `InMemoryLearnerCourseJourneyReader`，统一经 `LearnerCourseJourneyHandler` | 只允许合法学生本人；直接/班级项目授权、Prisma 多表关系、数字 ID 和旧 `0 | 1` 字段均不进入公共 Interface；越权详情失败关闭 |
| 课时完成 Seam | 公共入口导出 `LearnerCourseProgress` 和 `LEARNER_COURSE_PROGRESS` | 当前学生完成课时 HTTP Adapter；未来任务/推荐等受信任 Module | 生产 `PrismaLearnerCourseProgressProcessor` + 显式窄 Store；测试 `InMemoryLearnerCourseProgress`，统一经 Handler | 只信任 `lessonRef` 并反查课程；直接/班级授权、事务锁、StudyRecord、LearningEvidence/Outbox 均私有；重放不二次写，越权失败关闭 |
| 今日学习计划 Seam | 公共入口导出 `LearningPlan` 和 `LEARNING_PLAN` | 当前学生今日学习/家庭约定、家长行动候选与家长约定状态 HTTP Adapter；未来受信任学习 Module | 生产 `PrismaLearningPlanStore`（`pg_advisory_xact_lock` 串行 replan；私有约定分页为 PostgreSQL REPEATABLE READ snapshot）+ 候选源 Adapter + `LearningEvents` 订阅；强化项经根 `LearningUnit` 启动既有五题周期；测试 `InMemoryLearningPlan`，统一经 `LearningPlanHandler` | 优先级、本地日期与家庭约定规则只在核心实现；家长状态读取先经 `family_agreement.read`，私有快照仅保存白名单展示字段、按 TTL 级联清理；计划项不表达任务完成状态；普通项只经 Intervention `materialize_plan_item`，强化项不创建第二任务 |
| V1 会话生命周期 Seam | `backend/src/student/student-chat-session.service.ts` 私有类 | 当前 Student V1 HTTP Adapter；未来同角色会话入口 | 生产 Prisma；LearningRuntime 仅经 `StudentService.getMessages` 薄转发兼容旧 Tutor Adapter | 归属、学生可选模型、可访问知识库过滤和“已有消息不得原地切换知识库”的并发比较全部内聚；不改变既有 HTTP JSON、V1 软删除或清空语义 |
| AI Chat 网络 Seam | `backend/src/learning-core/ports/chat-completion.port.ts` | V2 非流式、V1 SSE、V1 错题 AI 分析与可选费曼评估 Gateway | 生产 `HttpChatCompletionAdapter`；测试 `InMemoryChatCompletionAdapter` | 调用方只传业务 alias、消息与生成参数；消息可为纯文本或 OpenAI 兼容的 `text + image_url` 块。错题上传只在映射到 GPT/Kimi 多模态 alias 时发送题图；`TEACHBACK_AI_GATEWAY_ENABLED=false` 时费曼评估维持既有 `LlmService` 兼容路径，明确开启后只经 `TeachbackEvaluator → ChatCompletionPort`，失败不回退；ADR-0001 + `docs/AI调用边界迁移清单-2026-08-23.md` |
| 模型提供商适配 Interface | `backend/src/ai-models/adapters/provider-adapter.interface.ts` | RAG、AI 模型管理 | DeepSeek、OpenAI、Anthropic、Ollama 等 Adapter | 代码 Interface |
| OCR 网络 Seam | `backend/src/ocr/ocr.service.ts` 的 OCR 请求行为 | Knowledge Ingestion | `ocr-service/server.js` 的 HTTP 实现 | 代码 + `OCR_SERVICE_URL` |
| 数据库连接 Interface | `backend/src/database/database.module.ts` 的 `PRISMA` token | 多数后端 Module | Prisma/PostgreSQL | Prisma Schema |
| AI 网关部署 Seam | 网关 HTTP | 业务服务模型调用 | 现有发布脚本部署 `ai-gateway/`；独立 New API 接入已按用户缩减范围撤下 | ADR-0001；生产切流状态见 PROJECT_STATUS |

## 学生上传错题闭环

`StudentUploadedWrongQuestionService` 是上传错题闭环唯一 owner：临时题图读取后委托 `StudentWrongQuestionAiAnalysisService`，后者读取已发布的本地提示词“错题上传教练”，经既有 `ChatCompletionPort` 和模型 alias 路由把标准 `text + image_url` 多模态消息送到 GPT/Kimi。没有映射 alias 或模型错误时失败关闭，绝不调用 OCR 或提供商直连。确认后，它在同一事务中创建学生私有 `WrongQuestion`、公共题库原题和固定五道变式题，并持久化每轮训练。公共题仅归因“学生上传”；身份、原作答、错因和成绩仅按授权读取。临时题图不进入公共题库或网关持久层，并在识别后删除。

## 6. 更新与验证

### #23 教师任务 V2（后端已实现，默认关闭）

`Intervention` 仍是 publication、target、取消、共享反馈、私有备注和教师回收投影的唯一 owner；`StudyTasksDaily` 仍是每名学生执行状态唯一来源。`ContentCatalog` 新增 resolve/claim scope receipt 窄用例，只返回稳定 ref、快照和哈希，不把 binding/Prisma 行交给 Intervention。`LearningUnit` 继续拥有题目、评分、teachback、复测窗口和 cycle；两者只能通过 `teacher-task-target.completed.v1` 与 `teacher-task-follow-up.lifecycle.v1` 白名单事件协作，不能互相 import implementation 或读取对方私表。`LearningEvents.replay` 只面向内部 projector/reconciler，不面向角色 HTTP。

根 `Intervention` 通过生产 `TeacherTaskV2Processor` 实现 publication/target、取消、回收、备注、历史与 follow-up 命令/查询，角色 Controller 只依赖公共 Port，不读 Prisma。`TEACHER_INTERVENTION_V2_MODE` 的默认/非法值为 `off`，V2 入口在读取或写入前失败关闭；`shadow` 只允许 `TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST` 内 actor，`enabled` 才允许所有已授权 actor。#11 发布、worklist 与反馈不受该开关影响；#24（周期复盘）和 #20（教师 Vue）仍未交付，生产也未切流。

教师任务发布路由保留 #11 的 V1 `documentId` / `chapterId` / `sectionId` 兼容 body 与旧 Intervention V1 链，直至其独立退役；V1 不进入 V2 mode gate。V2 body 严格为 mutually exclusive 的 `bindingRef + knowledgePointRef`，只接受 current `activeRole=teacher`，并在委托 `Intervention.assign` 前经 `ContentCatalog.listTeacherAssignableScopes` 复核当前教师—班级、active binding、ready immutable content version 和知识点归属。V2 的 Prisma resolution receipt 在同一 repeatable-read 事务中按 receipt owner 重验 active 项目—班级—课程—知识库交集，claim/replay 不把先前分页结果当授权凭证。Controller 不读 Prisma；Prisma 仍留在 ContentCatalog/Intervention 私有 Adapter。

#43 将 `Intervention.progress(teacher_task_worklist)` 扩展为单独门禁的 V2 班级批次只读模型：每页先以 `LearningAccess.listAuthorizedClasses(teacher_class_context.read)` 重验班主任班级，私有 Prisma Store 在 read-only repeatable-read snapshot 内同时取得 `transaction_timestamp()`、source fence、摘要、keyset page 和卡片集合，禁止读取 LearningUnit 私表或从 roster/evidence 推断分母。V1 保持原回收字段。V2 cursor 仅由 active/previous 两把 HMAC key 验证，绑定 class、bucket、15 分钟 `issuedAt` / `expiresAt`、revision 与精确 fence；fence 改变稳定返回 `worklist_view_changed`。`TEACHER_TASK_BATCH_WORKLIST_V2_MODE` 默认/非法 `off`，显式 V2 仅 `enabled` 可读；`shadow` 仅 allowlist 的省略-contract V1 请求内部计算 V2、外部字节语义仍为 V1，并写入不含学生/标题/反馈/note/ref 的比较审计。migration 先增加 nullable `publisherDisplayNameSnapshot` 与索引，再部署兼容读写二进制且 mode 保持 off；历史 publication snapshot 不回填，按 NULL/unavailable 失败关闭。回滚先将 mode 置 off、再回退兼容二进制，保留 additive 列与索引，不执行破坏性 down migration。

- 新增、删除、拆分或合并 Module，或改变状态拥有者、Interface、依赖和核心流转时，同次更新本文。
- `ParentTaskSummary.calendar_future` 是同一深 Module 的只读用例：LearningCalendarPolicy 唯一给出 Shanghai 今天及未来第 6 日，Intervention 既有 calendar reader Port 扩展 future summary/day/overdue 三个读操作并校验 canonical task 来源；Owner 在每个详情页重新授权、重新解析 policy/revision 后才读 reader。该用例不创建第二 reader 或第二 Module，不写任务状态。
- 未来方案不得提前画入当前依赖图；完成一阶段迁移后再把对应边改成事实。
- 审计时抽查 `app.module.ts`、各 `*.module.ts`、构造器注入、Controller 路由、Prisma 写入和环境配置。
- 发现业务代码绕过既定 Interface、多个 Module 同写同一状态或图中 Module 已不存在时，记入 `PROJECT_STATUS.md`；难回退选择同时写 ADR。

### 2026-09-05 学习事件数据库往返修复（已发布）

生产只读审计确认 JSONB 对象键顺序会使画像事件的字符串一致性判断误拒。已在本地将 source/result 改为严格结构比较，并验证 PostgreSQL 往返、重复消费和篡改拒绝；与 Outbox 公平重试修复共同发布至 cc43f4d0；线上 344 条事件均完成投递并持有消费凭证，48 个画像事实计数与 Evidence 一致，积压归零。此项不改变 Evidence 权威事实、流围栏或至少一次投递语义。进度见 docs/audits/2026-09-05-database-fix-progress.md。

### 错题本自然对话实现（关联 #597，本地实施，未发布）

新的错题辅导仍由 `StudentUploadedWrongQuestionService` 管理本人授权、原图、学习记录与快照；其私有 `WrongQuestionConversationSession` 将自然对话的消息、阶段、草稿、请求收据和后台整理进度保存在既有 `WrongQuestion.coachingState.conversation`。不新增数据库表、独立微服务、模型账户或四个阶段 Agent。原有结构化练习记录保留为历史兼容数据，新的前端不再驱动五题、单题和 dialoguePractice 三条推进流程。

学习地图、可选费曼、变式练习、反思回顾共用现有 AI Coach `discussLearningStream`，练习题与教学反馈直接流式返回正文。涉及原图或学生解题图片时使用既有可视模型路由；普通文字仍使用既有错题教练路由。学习 JSON 解析仅留给兼容功能与后台整理，不是新前台聊天成功的条件。

原图上传使用同一入口的 `mode=conversation`：先在事务中保存私有图片、未公开题目占位及错题关联，再开始对话。相同用户/上传请求用事务锁与持久 sourceContextRef 去重；原题占位保持 `status=0` / `pending_review`，不以未经核对的识别结果发布公共题目。会话沿用错题既有生命周期引用，消息/请求 ID 在程序侧生成；变式候选用出题消息与作答消息组成稳定身份。

每次对话先持久化学生消息和待生成回复，后续按消息 ID 保存正文。切步/停止保存草稿并将该回复标为 stopped；CAS 重读合并防止晚到输出覆盖新阶段。服务端 100 秒期限及中断等待防止模型无响应永久锁住学习；失联遗留的 streaming 消息在 110 秒后可恢复为 failed。重试保留原用户消息，追加新的回复尝试，旧片段保持可查。

后台任务与原始消息同处一份权威状态。服务内单一 30 秒 Pump 扫描已到期的持久标记：反思、主动退出、暂停或切步触发整理，其他记录无活动 5 分钟后整理。CAS 租约允许多个实例竞争但仅当前 token 最终化；一次处理最多 40 条消息，90 秒超时、120 秒租约、连续无新进展最多 3 次尝试。每张图片转录按当前租约单独保存检查点；超时后停止发起后续调用，重试复用已完成转录。新消息不会被旧任务结果覆盖；重启后过期任务可重新领取。图片先由现有视觉能力产生待核对转录，失败则不推进覆盖进度。AI 摘要必须声明本批完整消息 ID 列表，候选题目/作答引用、顺序和原话由程序核对；图片转录及 AI 错因保持 unverified，不写正式成绩、订正通过或掌握事实。

此版本仍需后续真实模型质量验收；JSON 覆盖检查只能证明来源关联与处理范围，不证明 AI 没有遗漏语义或推理正确。长期更大规模时可将私有队列标记迁到既有持久任务基础设施，当前不新建通用任务平台。
### 拍题原图至学习地图（关联 #995）

#### #1591 电脑端拍题讲解核算

电脑端整页解题会话在新生成学习地图、整理分步讲解和原题文字追问时，由业务后端调用受限数值工具核对可计算的算式与比较。三边问题按题面各组长度核算，再核对讲解中的比较和结论。追问按学生明确修改后的条件核算。回复明确对照原题或上一轮时，分别复核对应条件，旧比较不能替代当前证明。教练仍负责理解题意和组织解释。工具不执行任意代码，不对原作答重新判分，也不改写历史。

沿用原 SSE 和非流式入口。桌面普通追问生成阶段明确拒绝时，SSE 的可选错误码按 [拍题会话契约](CONTRACT.md) 允许恢复编辑。新讲解正文通过核对才可展示和保存。发现矛盾时，在原请求时限内把核算结果交给同一模型，最多纠正一次。仍有矛盾就保留原图、会话和进度并提示重试。可选分步内容无法核对时，继续使用原讲解。变式题卡和完成条件沿用现有流程。

#### #1035 拍题学习耗时观测

#1154 本地诊断增量（未部署）：上传/整页识别由 `PhotoStudyController` 内的请求级 `PhotoTimingInterceptor` 观测。合法 `X-Photo-Trace` 启用 AsyncLocalStorage 阶段计时及结构化日志；尚可写的响应附加 Server-Timing。前端当前标签页显式 opt-in 后保留最近200条内存耗时，不发送独立遥测请求，不写入学习事实或指标表。原服务继续拥有授权、状态与事务；不改变 AI Gateway 或数据库依赖。旧客户端无追踪头时保持原行为，无迁移，移除诊断增量可回滚。计时边界、样本和实测证据见 [#1154 诊断记录](docs/acceptance/photo-study-latency/issue1154.md)。

正式四步学习页的地图和普通文字对话继续使用现有 SSE 接口；练习题进行中的文字追问继续使用现有非流式 `URL /coaching/action`。前端对每次请求生成 UUID trace，后端在现有 PhotoCoaching Controller 记录服务耗时，并把同一 trace 传给现有模型调用指标。本人会话授权的 `URL /coaching/map/latency` 与 `URL /coaching/action/latency` 仅收有界、无正文的浏览器耗时；指标写入失败不改变学习结果。练习中非流式追问的 client/server/model 三层也共用 trace，首个正文时间以完整响应到达时间表示，模型非流式调用不伪造首帧。指标都留在已有 `ai_call_metrics`，没有新的学习事实 owner 或数据表。自动定位、逐题识别分别使用 `photo_question_locate` 和 `photo_question_recognize`；旧上传识别仍为 `recognition`。整页 Agent 在官方模型流尝试结束时记录 `photo_page_agent`，沿用有效的拍题 trace，或使用 UUID 格式的识别请求编号。首次正文只计可读正文，纯工具输出没有首次正文样本。后台任务的重复读取不增加模型调用记录。

兼容与迁移：旧客户端可不传 trace，原地图、对话和练习响应格式不变；新报送接口只在新客户端调用。先在低流量窗口运行 `20261006090000_photo_study_client_latency_trace`，为新的 `photo_client_%` 操作加部分唯一索引，再部署后端和前端。旧数据没有这些新操作，不回填耗时；管理员页面保留旧操作及旧记录。部署回退先回退前端和后端到兼容版本，索引可保留且不影响旧业务；如需移除，仅在写入新客户端指标停止后单独删除该索引，不做破坏性数据回滚。索引建立期间观察 `ai_call_metrics` 写入锁等待，失败则停止发布并保持旧代码。

普通解题入口在上传、拍摄后定位原图中的独立题框；一道或多道题都保留在原图上。刚上传页面仅有一道未学习题时自动识别，多题由用户点选具体题框识别；两者都先在右侧显示题干、选项与修改入口，明确点击“核对无误，进入学习”后才保存人工核对并建立既有四步会话。确认或继续学习后使用现有 `StudentPhotoSessionCoach` 独立路由承载四步学习，不在拍题页嵌入教练。拍题核对保留左原图、右识别结果；独立学习页沿用阿磊确认的原模板：电脑端左原题、右学习，保留原顶部四步目录、左上“本次上传”、原图卡片、对话、语音及手机布局；不增加右侧“返回核对”或其他版面。学习页不显示拍题用途切换、继续添加图片或可调整题框。拖动、缩放、结束相机采集或重试定位不启动学习，多题不自动学习第一题，补拍空页不自动恢复旧会话。继续拍摄、多图素材关联、编辑与不完整题面的恢复沿用原能力。

点框表示选择该题的范围；正常学习仍需模型返回完整题面依据，缺失条件时留在原页补拍或调整。模型完整性结果不等于学生逐字核对识别正文，未确认前不展示参考答案。新拍题入口默认“解题”（teacher），错题本新录入显式进入 collect 整页 Agent，历史 manual_single 草稿按原模式恢复，其他仅携带 notebook 的新链接仍按默认解题；有效显式 mode 与已保存批次的 mode 仍保持原意图。主动选择“识别题目”后，上传整页并点击“识别全部题目”，通过上文 #1109 Agent 提出候选，展示可选择、修改的识别正文；点击“加入错题本（N道）”才依次保存所选完整题的人工核对，随后按最新版本收录。未知核对结果重试复用请求身份；明确版本冲突要求读取最新题面后重新核对。普通文字修改只展开题干、选项与原作答，不联动展开高级裁剪、题序与区域关系；特殊结构操作由独立“更多调整”入口展开。修改后的最终学习或收录意图先保存文字草稿，必要时在同页重新核验，再以最新版本保存人工核对并开始学习或收录，不增加中间确认按钮。重新核验仍由既有识别服务叠回人工修正并重新计算参考答案；返回题面改变、不完整或结果未知时停止最终动作，未知结果先重读权威批次。题面修改使旧答案与人工核对失效，未完成保存和不完整题面不能收录。已建立会话或收录的题面仍通过受保护的新版本纠正，不直接改写旧题或学习历史。 桌面「识别题目」中已录入为本人收藏的题，明确确认纠正原作答时由 PhotoStudy 在同一事务保留旧候选及收藏历史，将已有辅导会话转为只读历史，切换同源待核对后继和页面引用。有效收藏只读当前已录入候选，后继经显式核对才重新录入；此步骤不写正式作答或错题计数。旧 `manual_single` 与直接解答链接继续兼容；普通“解题”映射到教学能力，不调用同名的直接答案模式。 收录不要求预先选择个人错题本，候选列表紧凑呈现、仅当前题展开一个修改入口；手机底部固定收录主按钮，补拍靠近原图。本次所选题全部收录确认后直接返回错题本；部分失败或未知结果按权威状态及回执保留已加入数和重试入口，未选题仍保存在原批次。收到收录回执后的批次读取失败保留结果，只重试读取，禁止重复提交收录；刷新依据已保存批次恢复完成呈现。 重新打开已完成的批量上传可查看本次上传，再通过既有修改/更多调整进入受保护结构纠正；不能编辑已保存原题，受保护合并成功后清理旧回执并核对后继题面。首次进入使用链接或保存视图的题号，其后同批回读保持当前有效选题，不被旧链接题号覆盖。

`PhotoSessionCoach` 首次读取有效 `guide` 快照、没有已保存地图及待确认命令时，自动请求既有 coaching map SSE 展示增量；已有地图直接恢复，其他阶段或未决命令不自动生成，失败或停止只允许显式重试。学习页读取同一服务端会话及版本契约，文字草稿按会话保存；原“本次上传”入口使用原批次与候选地址，离开时沿用现有独立教练的请求停止和录音取消行为。账号失效、离开与会话切换沿用请求代次围栏拒绝迟到结果，不持有第二份领域状态。

#### #1172 电脑版解题和录入共用整页识别

电脑版新解题批次调用现有整页识别 Agent。整页或用户选定的范围是模型输入，题框定位只提供展示坐标。解题以候选题身份创建原拍题学习会话，完整题面但无参考解析时由教练用原图和题面生成学习地图；录入继续由原收录入口保存。旧批次和手机版保留原路径。

电脑版 V3 解题按页保存成功、失败或不确定结果，单页失败不会中断余页。后续页识别在同批次已确认来源的候选范围内关联明确的配图及原作答，沿用原题身份和来源区域；已有学习会话冻结，录入不参与此关联。教练原图读取本人该题关联的区域并合成，避免将续页误建为独立题。

#### #1038 完整题面先显示与持久参考任务

V2 正常整页单题在同一次视觉请求完成页内定位与题面转录；多题仍保留题框，候选按原顺序识别。使用原独立求解模型的路径，把通过完整性校验的原始题卡、显示副本和区域与 `source_ready` 在短事务内提交，然后返回原核对页面。原始求解输入保留图形说明和选项顺序；显示公式处理只作用于显示副本。其他既有模型保留原模型与识题提示词；V2 题卡缺少答案或解析时也进入同一持久参考任务，答案与解析齐全时才沿用完整结果路径。V1 继续原完整识别路径。

私有 `PhotoReferenceService` 是参考任务与模型预算的唯一 owner，使用现有 `PhotoStudyReceipt` 的 `candidate:reference:<id>/current` 保存 source 代次、模型/协议指纹、原 45 秒截止、租约和结果。后台生命周期扫描恢复 pending/过期租约；正常一次参考调用，多实例由短事务领取围住，旧代次或租约不能提交。故障重试可能再次调用提供商，不承诺跨故障的提供商 exactly-once。批次原 10 分钟准入继续适用于整页；用完后仅既有桌面增量框选命令可申请同一批次租约下的补扫，每次最多 45 秒并预扣一次额度，每批最多 13 次。不重开整批、不清除已经处理的候选或学习事实。补扫使用既有区域/请求号指纹与回执；重放已保存请求不重新计费，真实并发仍由同一租约阻挡。等待旧参考释放预算发生在业务事务之外，多题不引入并行求解。旧预算记录缺少计数时从零起；回退代码会恢复旧的 10 分钟拦截，不影响已保存题目。无需 schema 迁移，任务不保存模型密钥。

后台只更新参考回执，不增加 candidate/batch 的编辑 revision，不覆盖学生核对、作答或图形事实。批次读取投影 `referenceStatus` 与完成后的 `referenceAnswer`；前端单次在途轮询已有 GET，保存队列、用户 revision watcher、离开/切批次的迟到响应围栏保持。完整题面允许原核对；显式学习、求解、收录在事务外等待同一个任务，随后短事务复验本人、题源、版本、入口要求的完整性及答案解析。#1172 电脑版解题直接学习用服务端的完整识别证据替代人工核对，录入与原入口继续各自的核对规则；会话仍由同一 owner 创建。学习和收录再保存完整题卡，pending 不回退到另一次模型调用。

题干/题型/选项/区域变更、拆合及放弃取消旧任务；仅 subject/userAnswer 修改复用参考，同时遵守原用户 revision 和核对失效。人工改题后的重新核验沿用原同步识别/修正核算路径；完整新结果保存后退役已取消任务。任务消费者不在持有候选/批次行锁时反向领取 task 锁，后台调用模型也不持有数据库事务。

本次为应用状态与时序兼容变更。前后端需协调部署；旧客户端不理解 `source_ready`。回滚前停止新入队，处理或保留并终结在途任务后再回退应用；不能直接让旧应用继续处理 `source_ready`，不能删除回执或伪造答案。Spec 与逐项验收见 `docs/specs/2026-10-07-photo-source-first-production.md`；原型速度证据不能替代正式源码验证，也不保证每次快三成。

### 客户使用分析

`ProductAnalyticsModule` 是浏览行为与客户使用统计的唯一 Module。其 Interface 只有采集学生事件、读取总览、检索学生和读取单个学生明细四种意图；权限校验、上海日期窗口、业务记录投影、活跃时长估算及可重复读快照都留在实现中。浏览遥测不写入学习事实，用户明细不返回对话或错题正文。

学生事件分三类：行为事件（浏览、查看、进入辅导）只有事件身份；活跃计时事件带 `usage_id` 与秒数；体验时延事件（`ai_answer` 仅教练对话 V2、`render_timing` 两模块四个页面入口）在 `details` 携带受限的扁平数值（入口、结局、耗时里程碑与回答字符数），服务端按模块-入口一致性白名单校验，不接收学生内容。体验事件只进总览的“学生端体验时延”聚合，不计入活跃、操作或激活口径；V1 流式回答与错题辅导的回答链路时延由既有 JourneyLatency 与服务端耗时通道（`wrongbook_client_*`）记录，不在本通道重复采集。

## 服务器教材数据维护入口（#1051）

`scripts/textbook-upload.mjs` 拥有本机配置、SSH认证、文件哈希/缺失传输与脱敏回执；私有 `textbook-upload-server.cjs` 在书级 flock 下编排已部署 DocumentVersioningService，不形成第二套版本权威。仅新增未启用无课程绑定候选，或以精确当前版本维护同源候选；晋升和逐页兼容投影在原服务同一事务提交。包及关系契约由 `textbook-upload-contract.cjs` 核对，教师正文漂移拒绝覆盖。不存在 MCP服务、新Schema、HTTP入口、向量或人工审核旁路。详见 `docs/textbook-ingestion/textbook-upload-cli.md`。

### 错题辅导文本客观题的核验与判分

拍题辅导和普通错题会话共用文本客观题的核验与比较规则。出题后先以该题题面独立核验，再由原会话 owner 保存题卡和私有核验证据。提交时服务端绑定本人的当前题卡，指纹匹配即可在原会话内比较答案并保存作答。持久化仍由各自的会话 revision CAS 控制。适用题型和旧题兼容见 [CONTRACT](CONTRACT.md#wrongbook-verified-objective-answer)。

### 拍题会话内的原作答复核

QuestionCoachingService 同时拥有轮次操作投影与复核命令。命令按目标题卡和持久化原作答绑定，经独立选项核对后向该轮追加结果，写入仍由原会话的 revision CAS 保护。既有后续轮次、出题计数与完成记录不由复核重建。交互恢复和历史批量补判的兼容边界见 [CONTRACT](CONTRACT.md#photo-answer-rejudge)。

### 拍题模型输入副本（#1038，2026-10-09，本地候选）

整页识题服务在调用现有官方模型前，仅将大于 256 KiB 的不透明 PNG 转为同尺寸 quality=90、4:4:4 JPEG 推理副本；副本更小时采用，转换失败回退原图。该副本只存在于当前调用内，不改变持久原图、原图哈希、题框坐标、源题/参考任务状态或前端契约。小 PNG、透明 PNG 与 JPEG 原样发送。编码耗时计入原 attempt。模型、提示词、后台参考与完整答案收录门槛不变；十图服务器对照与正式集成证据分别记录，不以体积下降替代时延验收。

教材复核入口补齐（#1074）：TextbookKnowledgeReview 将明确登记的结构化文档 KB63/document522 与旧 course/KP 记录分开选择；前者只消费现有 KnowledgeAdmin 元数据与同版内容，复用 StructuredTextbookReader，无新写入和后端端点。旧课程深链、绑定和审批状态维持原所有权。文档版本不符或授权失效拒绝展示；教师原 PDF 短链能力未提供，此入口仅提示原页位置和限制。

## 语音输入失败边界（#877，2026-10-25，本地修复）

语音仍沿既有浏览器录音→学生业务服务→无状态网关→提供商链路；网关负责识别明确的静音/空音频业务码，VoiceTranscriptionPort增加no_speech错误语义，业务服务给出可重新录音的输入错误，既有宿主保留草稿且只手动发送。权限、配额及学习事实写入者不变。未知/认证/服务失败保持失败，不通过模糊文案推断无语音；具体契约和回滚边界见CONTRACT.md“语音转写无语音错误”。本段描述本地候选，不代表正式环境已切换。

八上数学 native-v3 当前来源切流（#1117）：仅 KB56/Doc392/固定 aa361d… 来源的新问答采用当前 ready native-v3 快照，背景、正文与引用排除同库旧稿；来源不符失败关闭，历史引用不改写。该登记不改变生产 Embedding provider 或代表向量已生成。

八上单册向量（#1117）：RAG的精确textbook-embedding-policy仅选择固定来源；Import继续拥有候选编译、机器质量门禁与owner版本/向量发布，Gateway仅计算，无数据库状态。当前版snapshot钉住目标与完整generation，查询经EmbeddingPort选择相同alias/维度，非scope仍使用原全局provider。verified-import回执包含索引策略，旧generation不可原地改写；VersionReader仅增加安全索引摘要。

### 单题本地选框与上传重叠（#1109）

桌面拍题「解题」使用统一选图入口，系统自动定位题目并准备当前页首题，用户通过题号或原图题框切换，每题使用相同的核对题卡；只有显式确认后才进入该题的既有教练会话。手机沿用已有拍题入口和解题流程。范围和验收见 [#1172 本轮约定](https://github.com/qshanx/xiangyang/issues/1172#issuecomment-6855581760)。

「识别题目」保留上传后对已保存原图的单题框选，复用当前 V2 批次，不创建旧 manual_single。PhotoSingleCrop 确认后按原图坐标新增候选并调用现有 recognize，跳过整页 locate/transcribe。旋转只影响显示，选框逆变换回已保存原图，不改上传字节；未知创建回执保留固定请求重试，身份变化或离开拒绝迟到响应。无新 API、表或任务 owner。


### #1109 单题 Agent 与图片兼容（2026-10-29，待验证候选）

已核验官方拍题模型的单题题面转录复用 CoachAgentRunner、PhotoOfficialChatCompletionPort、原45秒预算和取消，不先调用旧JSON再重试。单题/整页工具共用私有catalog；候选及参考任务仍由原owner拥有。候选最终事务锁定模型行并核对绑定，撤销结果不发布。未核验模型保留原兼容协议；不在失败后切换模型。

Agent整页输入和单题合成题区使用统一模型副本，处理EXIF、透明底与8192px/10MiB输出限制；编码计入调用预算，不修改持久原图、哈希或框选坐标。此规则扩展上述#1038模型副本，仅影响Agent和题区合成消费处，旧识别器的其他编码策略保留。损坏/超限图片明确失败，尺寸适配不保证模糊、缺条件或超窄题区可识别。

### 拍题首段预览实验 #1154（本地候选）

PhotoStudy沿已有WrongQuestionStream处理认证代次、SSE分帧与断流，专属适配器为 `frontend/src/modules/photo-study-stream.ts`。PhotoPageAgentService装饰本次模型Port，只在Runner已接收校验的增量中提取已闭合且模型标记完整、无缺失的题面；完整提案的校验、原子保存、收录与学习事实所有权不变。流式控制器只转发临时快照和最终BatchView，断连不会提前完成或取消业务运行。组合采集入口停用；客户端先结束采集，再经原 transcribe owner 流式识别，原请求编号和回执继续负责恢复。上传回执给出已创建或去重命中的页面 ID，客户端回读当前批次确认页面仍存在后才可复用本地图像。实验默认关闭，未上线；回滚与证据见 [#1154](docs/acceptance/photo-study-latency/issue1154.md)。


拍题整页识别的提前停止使用业务服务持久化的页面和请求号回执，与任务领取共用页面锁；本人可按页面和原请求号只读查询回执结局以恢复跨标签页追踪；已领取任务按相同请求号终止并维持权威结果。回执不引入 Gateway 状态或新增数据库表，部署兼容与回滚见 `CONTRACT.md` 的 #1154 补充。
