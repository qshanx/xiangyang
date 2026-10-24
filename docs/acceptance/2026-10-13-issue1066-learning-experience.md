# #1066 错题学习体验实施与验收记录

## 2026-10-24 手测纠偏的发布前证据

本节只证明此次学科/个人本区分、卡内作答恢复和完成反馈增量；不改写下文旧版失败或扩大为整个 Issue 验收。首轮可视证据的产品源码为 `1eefe11e19673dca148397b724f75a94cf505e6b`，其28张图保留该版本来源；续审另补纯空白判空及英语真实纵向证据，不能把旧图的源文件哈希当作新候选哈希。最终 CI、审查、合并及部署 SHA 以 [Issue #1066](https://github.com/qshanx/xiangyang/issues/1066) 的独立记录为准。

- 正式新增专项13/13、0失败/跳过，29204ms。真实 Vue/全新无登录 headless Chrome、合成 API 与批改；不是实际模型、线上账号或物理手机验收。
- 双主题补验 garden / smart-blue 各14/14、0失败/跳过，52779/52506ms；320/390/430/1024/1440px。实际点击同名数学的学科/个人本选项，刷新聚合结果且零归属写入；英语结构化/旧开放题 are 显式提交，讨论不判分，503后刷新沿原 request/题目身份重试；旧历史 is/was 不覆盖 pending are，独立讨论草稿保持；两入口完成失败不鼓励、确认返回后提示、刷新/重入不重复。检查无横溢、开放输入≥44px、提示处于主题根且实际颜色等于当前语义令牌、正文对比度≥4.5。结构化错误 is 的既有负例仍由正式13项及最终CI执行，双主题扩展不冒充真实评分。
- 已保存80张未经编辑的合成截图，选取28张及逐文件 SHA256 进入[证据清单](photo-two-entry/results/issue1066-controls-20261024/manifest.json)。截图中的“合成讨论回复/合成批改”和空错题本均为明确夹具，不包含学生数据；未切换真实账号主题。
- 同一测试对照：旧 main `61fbf918` 的学科分组、英语卡内输入、返回后鼓励分别因目标缺失失败0/3（29792ms），换当前产品源码后3/3（16028ms）。测试 SHA256 `74369070ae1e1f0a96dca41b66519b1e3d857a5a23ea7c7b3e58d58098cec014`。英语先检查题卡输入，未用旧按钮文案失败代替作答缺陷复现。
- 独立审查P1/P2另有严格对照：旧 `f3d3f735` 因历史错答覆盖pending、提示不在主题根失败0/2；只换三份应用文件后2/2、0跳过（15634ms），测试 SHA256 `fae3c1c3b6b3493a93237abd22c68d395d191a7841bd5f2f0f15121fb952c009` 保持。上述首轮应用哈希见清单。
- 可复验入口：`CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node --test test/wrong-question-acceptance-fixes.browser.integration.spec.mjs`（frontend目录，当时13项，续审增加纯空白负例为14项）；双主题扩展是同一夹具的五宽矩阵、实际选项点击、主题参数和截图检查。原始TAP/全部截图留在本任务持久化worktree `.runtime/issue1066-release/`，原始失败与运行边界已[写入Issue](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6383283444)。运行日志不入Git。
- 原 `f3d3` CI因审查真实P1取消退出143；`1eefe` 的 `.runtime/local-ci/20261024-184900-70168` 完成隔离PG专项31秒，后端回归尚未结束时为固定本节证据主动取消，退出143；两者均无最终通过证明。冻结证据后重新运行默认部分CI，实际PG/HTTP持久化与全浏览器结果另记，不用这两轮未完成记录代替。
- 仍未覆盖实际供应商判题质量、缺失原图/OCR识别、物理手机/真人语音及指定人的线上手工确认；不关闭Issue、不代写/accept。本次前端静态发布不改变数据库、后端或OCR运行服务。
- `2087689f` 默认部分CI `.runtime/local-ci/20261024-185247-83034` 退出1：拍题PG56/56、后端846通过/21条件跳过、前端737通过/432条件跳过及构建通过，浏览器414/417、3失败且零跳过。原三个补拍用例最小复跑仍0/3（28225ms）；其三处 `fixture.pathname` 在含空格/中文的持久工作区指向URL编码后的不存在路径，`fileURLToPath(fixture)` 指向同一实际存在的PNG。只改该路径转换，原图字节、真实选择动作、保存坐标/页数/返回/请求及8秒预算不变，原三例3/3、零跳过（4423ms）。应用源码与清单哈希不变；原红绿TAP与失败CI保留，完整拍题文件及最终门禁在新默认CI执行，不把定向绿写成整轮通过。详见[失败定位记录](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6383549391)。

### 续审：纯空白与原英语样本的实际保存恢复

- `7304854b` 的默认CI及verify均通过，浏览器417/417；随后独立审查Standards因纯空白判空失败，Spec的AC01/05通过、AC03/04因英语真实接线不足保持not_verified。正式入口因此退出1，未推送或创建PR，不能把CI绿当作审查通过；[审查缺口记录](https://github.com/qshanx/xiangyang/issues/1066#issuecomment-6383852870)保留。
- 应用只把开放题完整性谓词改为`!!answer.trim()`；原答案字节和4000字符上限不变，模板、样式、接口、评分与其他输入保持。正式浏览器同一负例先因空白仍启用按钮失败，修后两宽通过：空格/换行提示缺答案、禁按钮且零请求，合法带首尾空格的答案仍按原字节发出。最初隔离探针的Meta+A未选中文本失败另留，不算业务复现；正式红绿均用相同textarea.select()驱动，未放宽断言。
- 新增原英语`My brother and I ___ in the same school.`纵向样本：实际Vue/Nest/JWT/Prisma/临时loopback PG，仅外部模型HTTP确定化，已有题面/题卡作为数据库夹具，不声称真实出题或模型质量通过。390/1440各跑新填空卡及旧开放题的is/are与理由；底部讨论不产生评估，必填理由缺失禁提交，are受控503后刷新沿原requestId恢复，实际保存一次；错误is不解锁完成。自然旧开放题先通过真实HTTP保存is/was，再保存are失败，UI旧pending恢复后仍用原requestId完成一次，独立讨论草稿与清空卡缓存后的最新答案保持。
- 重建HTTP控制器/服务/Store、Prisma连接及前端代理后，10份收据经独立HTTP和私有PG各唯一读回；两端再次界面刷新不再判分，原答is、pending订正和未掌握事实不变。反馈不只检查DOM存在：实际滚动后核对消息在屏内且中心命中，截图中可读。新增英语与原数学文件最后2/2、0跳过（15155ms）；仅新增英语部分7869ms。首次夹具把owner phase误写为practice，被真实服务拒绝；只修为实际guide＋viewPhase practice，生产准入及8秒预算不动，原失败保留。
- 当前guard字节的双主题五宽扩展各15/15、零失败/跳过（garden38769ms、smart-blue32997ms），包含纯空白边界；实际后端纵向证据与合成API主题矩阵分开。[新证据清单](photo-two-entry/results/issue1066-english-20261024/manifest.json)保留14张新图、10个真实接线场景和源文件指纹。局部运行时HEAD为730但工作树dirty=true，不能声称未修改的730验证了新增代码；指纹绑定实跑字节，最终干净提交仍需新的默认CI与两轴重审。
- 原始结果保存在`.runtime/issue1066-release/`的blank-canonical红绿、english相关失败/最终TAP、garden-r2/smart-blue-r2及结构化JSON，日志不入Git。新的真实模型/物理手机/线上人工验收限制保持；不关闭总单或代写/accept。

### 首轮可视证据（1eefe，保留来源）

| 宽度 | garden 题卡 / 返回提示 | smart-blue 题卡 / 返回提示 |
| --- | --- | --- |
| 320 | [题卡](photo-two-entry/results/issue1066-controls-20261024/garden/english-input-320-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/garden/completion-natural-320.png) | [题卡](photo-two-entry/results/issue1066-controls-20261024/smart-blue/english-input-320-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/smart-blue/completion-natural-320.png) |
| 390 | [题卡](photo-two-entry/results/issue1066-controls-20261024/garden/english-input-390-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/garden/completion-natural-390.png) | [题卡](photo-two-entry/results/issue1066-controls-20261024/smart-blue/english-input-390-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/smart-blue/completion-natural-390.png) |
| 430 | [题卡](photo-two-entry/results/issue1066-controls-20261024/garden/english-input-430-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/garden/completion-natural-430.png) | [题卡](photo-two-entry/results/issue1066-controls-20261024/smart-blue/english-input-430-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/smart-blue/completion-natural-430.png) |
| 1024 | [题卡](photo-two-entry/results/issue1066-controls-20261024/garden/english-input-1024-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/garden/completion-natural-1024.png) | [题卡](photo-two-entry/results/issue1066-controls-20261024/smart-blue/english-input-1024-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/smart-blue/completion-natural-1024.png) |
| 1440 | [题卡](photo-two-entry/results/issue1066-controls-20261024/garden/english-input-1440-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/garden/completion-natural-1440.png) | [题卡](photo-two-entry/results/issue1066-controls-20261024/smart-blue/english-input-1440-open-are.png) / [提示](photo-two-entry/results/issue1066-controls-20261024/smart-blue/completion-natural-1440.png) |

日期：2026-10-13。关联 #1066。产品约定见 [总 Spec](../specs/2026-10-12-错题学习体验优化-总Spec.md)。

阿磊授权八个独立分支修改，负责人集成、验证并合入 main。当前记录随真实结果更新；“待验证”不能视为通过。

下表保留分支专项及旧版 `dc35605b` 的门禁结果，不证明最新集成提交已通过。最新统一CI、实际路径及剩余失败以本文末尾和 #1066 最新证据为准；失败或运行中版本不得推送、合并。

| 子任务 | 分支 | 交付验收标准 | 状态与证据 |
| --- | --- | --- | --- |
| 学科与总错题本 | codex/1066-subject | 固定学科持久化，未知为未分类；未选本可收录，非本人本拒绝 | d461b445：分支单测21/21、隔离PG21/21；最终集成门禁通过 |
| 分类与归档交互 | codex/1066-archive | 自动学科可见；收录后可选已有/新建本，刷新保持且原记录不变 | 34bbd837：分支状态/布局24项、Chromium17项；最终集成门禁通过 |
| 题卡 | codex/1066-cards | 单选、多选、判断、多空可作答；三上不规则题安全回退对话 | 5ee7a2f9：分支定向37/37、Chromium组件1/1；集成兼容普通教练Chromium10/10、历史只读组件1/1及类型检查；最终集成门禁通过 |
| 生成与提交恢复 | codex/1066-submit | 一次系统自动修复；双击/丢响应/刷新不重复保存，无技术兜底按钮 | d25bb0f0：分支后端99/99、前端2/2；集成边界补测12/12；最终集成门禁通过 |
| 完成本题 | codex/1066-complete | 至少一道变式真实答对后可保存退出；返回错题本，课程反思规则保持 | a5a86474：分支后端45/45、book9/9、真实PG+HTTP1/1；前端15/15与8/8、Chromium4/4；最终集成门禁通过 |
| 讲解可读性 | codex/1066-structured | 简单内容短答，长内容短段、重点与按需列表/表格 | 7e619cc2：定向修订后32/32、前端7/7；真实模型教学质量待验 |
| 分步解题 | codex/1066-stepwise | 地图内第一步/前后翻阅/公式题图完整，保留原题会话 | d5a11d01：分支后端13/13、Chromium组件1/1；按需生成最终集成门禁通过 |
| 图片优化 | codex/1066-image | 超8MiB端侧优化，目标不超8MiB；服务端10MiB上限，数学符号可读 | d071bbe2：分支后端44/44、Chromium2/2；集成后端38/38、图片Chromium2/2及类型检查；真实原图质量待验 |

## 验证边界

- 代码测试、数据库集成、浏览器路径、真实模型质量分别记录。
- 自动 CI 只运行实际影响的模块/组件，在集成工作区串行执行；不运行全量 CI。
- 本次会话中的试卷附件为传输后的约160KB副本，不能代替原始11MB阈值样本。可以用合成大图验证阈值，真实原图的压缩后识别质量单列。
- 三上不规则原题未在本轮提供；可验证不规则/连线类型安全回退与显式提交，但不把合成用例写成该原题的复验。
- 主分支合并不自动部署或关闭 Issue；最终人工确认遵循现有验收门禁。

## 集成门禁迭代

- 首轮代码4e7c4e7f，自动部分范围backend、coach-prompts、config、frontend；报告 `.runtime/local-ci/20261013-100150-99471`。后端2835通过、32失败、68环境跳过，未签发通过证明。失败包括独立工作区缺少固定教材私有夹具、提示词安全句兼容、旧损坏PNG与未绑定题卡测试，以及旧人工学科标签预期；逐项修复，不豁免失败。
- 私有教材夹具仅复制已有内容到测试工作区，七上PDF、manifest、recaps、triangle candidate哈希均与既有固定合同一致；不修改教材业务代码、不写生产，复盘候选专项32/32。提示词恢复原安全句后相关专项52/52。
- 首轮前端692通过、1失败、359环境跳过；唯一失败为未修改的教材PDF弹窗焦点，独立原用例复跑1/1通过，不改其源码或测试。核心浏览器270通过、53失败、0跳过；主要为旧四步/反思断言与旧题卡/2MiB图片模拟。保留用例，改为验证三步、真实作答收据和大图统一策略后重新执行，不作历史失败豁免。
- 长输入/图片/重试及九上目录同步两个真实PG用例2/2，知识点标签独立PG1/1通过。离线嵌套评测入口1/1（内部23项）、CI范围规划31/31；正式集成证明仍待最终门禁。
- 旧浏览器回归按已确认契约适配后，独立拍题学习两文件36/36、收录两入口整文件72/72通过且无跳过。保留原图、题目身份、恢复与真实可点击断言；完成资格仍由正确作答收据驱动。发现并最小修复完成按钮右对齐，图片发送等待端侧准备完成。
- 错题教练入口整文件复验40/40、无跳过，覆盖刷新收据、断流重试、安全修复失败、完成门槛和真实解码的大图。图片用例保留全页无错误提示断言；原图mock由错误JSON修为有效PNG，新增原图加载检查，不改生产行为。
- 第二轮3e39bd34，报告 `.runtime/local-ci/20261013-103622-8172`，同一自动部分范围。后端2867通过、0失败、68环境跳过，补充PG38/38，拍题PG44/44，构建、提示词和配置通过。前端691通过、2失败、360跳过；核心浏览器323通过、1失败、无跳过，未签发证明。
- 两项前端失败为本轮未修改的PDF焦点与UI初次导航超时。PDF子进程在Chrome退出后清理未结束，精确终止该CI所属测试进程，失败如实保留。原测试不改断言和超时，各串行复跑3次均通过、正常退出；证据支持限制并发，但不宣称证明唯一根因。通用前端runner改为文件串行，既有真实runner契约专项9/9通过；PDF与UI生产代码、测试均不修改。
- 浏览器唯一失败为手机多图刷新默认load等待8秒超时，不能据此断言恢复失效。测试改为DOM就绪后明确等待已完成批次响应、两个收录身份及页面结果，仍核对无重复收录/核对和不展开旧题，不增加超时、不改生产；精确用例连续串行3/3通过且无跳过。

## 最终代码门禁

- 业务代码提交：`dc35605b9e9676c8c0e72f4d261d21c6228a6dee`。默认自动部分CI报告 `.runtime/local-ci/20261013-111038-76253`，基线 `869481fc5c4c03857c627303de98cd0083c41ca6`；范围 backend、coach-prompts、config、frontend，全部通过，未运行全量。
- 后端主回归2867通过、0失败、68环境跳过；补充PG38/38、拍题PG44/44通过。前端693通过、0失败、360环境跳过。核心浏览器324/324，0失败、0跳过。后端/前端构建、配置、提示词、RAG及测试中心数据库检查全部通过。
- 前两轮失败记录保留，不能作为发布证明；当前通过版本未豁免失败或取消断言。本文后续变更仅补证据，使用默认门禁按可信成功基线继承实际组件覆盖。
- 用户试卷传输副本私有保存在集成工作区 `.local-staging/acceptance/issue1066/rational-operations-transmitted.jpg`，164253字节、960×1280、完整解码通过；SHA256 `e3c2c7f723e5ce22dbdd45d1cecf3701b3586cb614fb2e1186a358f69b83fb54`。不入Git，仅保留待验样本，不把解码通过当作OCR/数学识别质量通过。
- 本文记录代码门禁，不替代真实模型质量、原始11MB图和三上原题验收。PR审查、主分支合并版本及人工验收状态以 #1066 后续实际记录为准；不部署、不关闭Issue。

## 主分支同步

- 同步主分支 `3af3b1f42b32b0b6702b3c47c77d3cd1ee33f530` 的 #1068 文档导航和CI分类更新，保留双方明确的文档路径及本轮业务契约；相对 `d70102e9` 的 backend、frontend 内容无变化。
- 冲突解决后范围规划专项31/31通过，差异空白检查通过。合并提交的默认门禁、独立PR审查与实际合并结果在 #1066 追加，未执行的检查不提前记为通过。

## 独立审查修复与统一复验

- `82e798db` 的 Standards / Spec 审查未通过。拍题开放题错误地只允许普通聊天，无法生成显式作答收据；已恢复绑定当前round的提交入口，聊天仍不计通过。另补分步阅读刷新位置、会话失效清理、最终待发送图片预览及URL回收，修正共享组件语义主题令牌和使用合同。
- 新增现有真实PG+HTTP专项中的自然错题场景，覆盖四种题卡和不规则开放题：未登录/越权、伪题目绑定、答错门槛、判分失败与同请求重试、并发与成功响应未消费、服务重建后回读、完成不改变原题订正/掌握事实。模型仍是确定性模拟；不能写成真实模型或ASR通过。
- CI `.runtime/local-ci/20261013-114708-26603` 已因审查阻断而终止，退出143，无通过证明。此前最终代码门禁章节只证明 `dc35605b` 对应旧版本，不覆盖这次修复。
- 按阿磊最新要求，所有修改先收齐，再统一执行一次默认CI；本节写入时仅完成实现及静态核对，新的数据库/浏览器用例尚未运行。实际结果与最终版本在 #1066 追加，失败不得豁免。

## 审查修复版本的实际复验

- `7ab94b86` 默认部分CI报告 `.runtime/local-ci/20261013-121603-3364`：后端2867通过、0失败、69环境跳过，补充PG38/38、拍题PG45/45；配置、提示词、构建通过。前端695通过、1失败、364环境跳过；核心浏览器328/329、无跳过。两个门禁的唯一失败均为新增图片预览测试的独立页面未挂载，本轮没有通过证明。
- 原配置专项复现得到浏览器错误 `dayjs.min.js does not provide an export named default`，未发任何业务API请求。仅为禁用自动依赖发现的测试页面补 `optimizeDeps.include: ['element-plus']` 并保留诊断；产品代码、超时和预览/方向/稳定重试断言未改。失败用例连续串行3次通过，同文件全部3项通过；仍需最终默认CI验证，不以专项替代门禁。
- 经阿磊明确授权，通过既有staging入口只读导出生产快照并恢复到本任务独立本地库，运行版本核验为 `7ab94b86`；不写生产业务，不改快照中的真实学生。真实模型验收只使用新注册的专用合成学生。
- 原试卷传输副本整页自动识别失败：模型把整页当一道题，题面仅为试卷总标题，却标为完整，并把模型计算结果写入学生作答。该失败原样保留，不能用手动选题或后续通过结果覆盖，不宣称整页OCR质量通过。
- 按现有手动选题流程选取首题后，真实模型正确转录原式及学生手写24、数学学科，参考结果为-36。真实API归档切片42项通过：先无目标本收录，再新建/已有本归档及独立重读，题目/会话身份、原图、作答和非空学习历史均不变；这不等于整页自动定位或浏览器路径通过。
- 真实地图、费曼反馈及变式出题已通过，提前完成返回400，尚未作答或完成。真实ASR对已解码4.98秒合成语音返回201、1112ms，文本保持“我的答案是24。先算除法和乘法，再做减法。”；仅验证真实接口，不替代真人麦克风、口音及噪声验收。最初本机生成的空音频失败另留证，不作为ASR质量结论。
- 以上证据保存在本任务私有临时目录；最终CI、真实前端完成路径及只读PG核验的具体结果在 #1066 追加。原始11MB及三上原题仍未提供，不提前标记完整交货或人工验收通过。

## f92 统一复验与真实路径补证

- `f92d7186db623e1202230ea625fdf7281a3cac0f` 默认自动部分CI `.runtime/local-ci/20261013-124350-3967` 已结束失败，不签发证明：后端2867通过、0失败、69环境跳过，补充PG38/38、拍题PG45/45；前端696通过、0失败、364跳过；构建、提示词、配置、RAG与测试中心PG通过。核心浏览器328通过、1失败、0跳过；唯一失败为 `compact collection keeps notebook and durable receipt 390 read-failed` 的8000ms超时，不能用其他通过项覆盖。
- 该手机用例保留原交互、超时、全部断言，补充有界请求/响应、阶段、导航和失败DOM诊断；串行原样复现10次均通过，暂未确认偶发超时根因，不以推测修改产品或豁免失败。原CI及逐次日志保留；本次新增仅诊断与记录，产品代码仍与f92/7ab相同。收齐后统一执行默认门禁，最终证明与独立审查结果追加 #1066。
- 实际Chrome无业务接口拦截：错题本进入wrong272的原会话，三阶段、地图第2步刷新恢复、返回全文和公式通过。新变式 `24÷(-6)-(-3)×(-4)` 独立计算-16，显式前端填空request `e6deebff-a7e2-4992-a501-bde88c387416` 取得唯一correct收据；完成request `a66f6241-7649-4dd6-ab2c-ae68a38be574` 于 `2026-10-13T04:47:59.426Z` 保存，再直接返回错题本，刷新仍是本次辅导已结束/待订正。390px无横向溢出，实际截图已查看。
- 后续仅GET+Prisma只读回验25项通过：整会话1条complete command，canonical仍pending/isMastered0/masteredAtnull/wrongCount1/stateVersion1/resolvedAtnull；原答案、来源、图片不变，不制造正式订正或LearningEvidence。验证脚本未补写作答或完成。
- 必须保留真实判分质量失败：旧题 `(-36)÷6-(-4)×(-3)` 独立正确答案-18，request `3fb13191-d07d-4be7-9bff-3cea5af207e3` 被判incorrect，反馈重复“-6-12=-18”却否认答案。错误receipt原样唯一保留；普通追问承认反馈错误也不造correct或解锁。仅一次正常换题后成功，整体状态 `passed-with-model-quality-failure-retained`，不得写真实判分质量全通过。整页自动识别失败同样不能被手动选题通过覆盖。
- 两个明确synthetic的新PNG经正常实际识别/solve/未收录teacher/map/按需steps：英语 `My brother and I` 原答is、正确are、6步骤；直角图AB3/BC4/ABC90、原答7、正确AC5、5步骤。根负责人逐段核对原始输出和全部步骤，公式与条件完整；源图鉴权回读，错题本列表IDs前后不变。无mock/题面编辑/直接DB写入，不能冒充用户原始英语、三上原题或Chrome渲染实样验收。
- 运行来源独立记录确认后端构建和前端来自f92干净tree `e9dcf6e6b4bee5013c607e7166471cb6eeb37dc8`、时间04:42:39.306Z。早期prepare报告的expected7ab/runtimeVersionVerified=false原样保留，由此独立记录补证；不手工改成功标志。
- 真实归档页面、浏览器语音传输及最终统一CI的后续结果在 #1066 记录；本文件不提前标记尚未执行的路径通过。Issue保持开放，不部署、不代写人工验收。

## 手机归档真实点击补修

- 真实390px页面的前两次归档验收均失败，未发新建/归档写请求。菜单的DOM存在、展开状态为true，但“新建错题本并归档”中心命中正文；不能用DOM程序调用click冒充用户可点。
- 单变量探针确认ElementPlus抽屉标题栏默认overflow:hidden裁切绝对定位菜单：只改该标题栏overflow:visible即可实际命中并打开空的新建对话框；恢复即失败。单独提高z-index或调整遮罩不解决。探针不提交、不写业务数据。
- 先把现有浏览器专项改为等待抽屉入场结束、检查完整可见及中心命中并真实page.click；旧样式下确定失败。仅在错题详情移动端标题栏增加overflow:visible后，同文件2/2通过、无跳过。未改服务端、业务状态、超时或既有归档不变量断言。
- 实际Chrome attempt3无接口拦截、真实本地API/数据库，56项通过：新建“归档浏览器验收554530”得notebook39并归档wrong272，刷新保持，再移回已有数学notebook35并刷新。写入严格为1次POST新本和2次PATCH归档；新本题数1→0、数学本恢复原数。独立重读全部其余canonical字段、candidate/pages/question/coaching/history/sessionHistory、两张来源图SHA均不变；学生原答24、原会话、非空历史、完成时间2026-10-13T04:47:59.426Z及待订正状态保持。
- 原失败、探针和实际通过证据均保留。实际前端由既有Vite读取当前工作树，bootstrap来源仍f92，不冒称整个新HEAD已重建：当时HEAD10d64fb9，两个本任务文件dirty，WrongBook.vue实际blob07532c59dbede1366f47f31512bf655c8dece285、SHA2567cb4d187526583950dc34765c8ea4965c3db01c4c186c67b9e33c0d97233afdb，backend差异为空，实际DOM overflowX/Y均visible。提交后核对同一blob；统一CI仍必须在最终干净提交重跑。
- 证据 `/private/tmp/issue1066-real-browser-archive-evidence-attempt3/evidence.json` 及三张实际截图；根负责人已查看菜单截图。Chrome正常关闭。该通过不覆盖整页识别、模型错判、原始11MB/三上资料或真人麦克风的未验/失败。

## 浏览器原生录音、真实ASR与讨论恢复

- 使用上述未收录合成英语session7c5b60c6-1374-43c7-9f9e-1667ffea2c07、实际前端/API，无请求拦截。Chrome原生getUserMedia/MediaRecorder在安全上下文可用，设备源明确为4.984563秒Tingting合成WAV，不是真人麦克风。
- 首次普通讨论真实录制5503ms，ASR201原文“我的答案是24。先算除法和乘法，再做减法。我的答”；只回填草稿，主动发送chat request adb770eb-4560-4468-a6d9-2aa1761f8a8e后真实模型指出英语be题应are。临时脚本强取流式响应body失败，原失败JSON/截图保留。仅GET补查确认该用户消息唯一、模型完整回复已保存；修正临时取证脚本改用实际UI及独立session/history回读，不改产品或超时，不重发该普通消息。
- 最后一次有界续验24项通过：普通已发送消息实际Chrome刷新后唯一恢复；正常进入变式，唯一一次原生录制5501ms、真实ASR201同原文→草稿→主动dialogue_chat request9a44b0cd-2f4d-4753-a12f-a339fcbbd554→反馈保存→浏览器刷新唯一恢复。两条普通讨论均practice responses0、canCompletefalse、completionnull；未发dialogue_answer/complete，不制造正确收据。该验收不能代替前述真实显式答对与完成验收。
- 续验 `/private/tmp/issue1066-real-voice-final-20261013-resume/evidence.private.json`；原失败及仅GET补查位于同名前缀不带resume目录。实际ASR请求transport91403.335/body可见118184字节，但multipart的surface/context无法恢复，明确未验证，不从UI预期补造。口音/噪声、真人设备及英语作答质量均未由此验证。Chrome正常关闭后，根负责人通过唯一local-staging入口停止本任务隔离服务；不影响其他任务，不删除私有证据/快照。

## 427cded7 独立审查阻断与取消检查

- Standards审查fail：分步按钮缺组件内基础控件主题/44px尺寸，八项AC缺完整逐项可执行验证映射。Spec审查进一步定位拍题坏题卡一次修复失败仍技术重试、附件意图完整base64写sessionStorage可能超配额阻断合法大图；按原AC最小修复，不延期或降低标准。
- 默认部分CI `.runtime/local-ci/20261013-132446-10438` 因上述阻断主动停止，退出143，无证明；此前backend、拍题PG、test-center PG、RAG、构建及提示词步骤通过，配置阶段终止，前端及核心浏览器未执行。不能把取消或局部通过记为最终通过，未推送/建PR/合并。
- 总Spec补V-01到V-08的验证合同，覆盖最低保证/保护/复用、身份环境、确定输入、操作与权威回读、通过/失败/恢复、必需层级和证据；这是方法映射，不冒充新增实际结果。修复的红/绿专项及最终固定版本统一CI、独立审查、必要实际路径补验随后追加 #1066。

## 审查补修的有界红绿回归（尚非最终交付）

- 拍题专属题卡协议在一次修复仍无效后，提交安全讨论回执并解除技术pending；保留原答/旧轮次，不制造评分、正确收据或完成资格。认证、传输、未知错误及旧错题入口保持原错误边界。93项定向回归通过；新增真实PostgreSQL回归尚待统一CI执行。前端开放原答/多空编码恢复由实际组件加模拟安全API专项覆盖，不冒充真实模型路径。
- 大图意图从sessionStorage完整base64改为私有IndexedDB prepared Blob，小元数据在sessionStorage；事务提交才允许上传。原实际Chrome 8MiB图片base64配额异常红回归，新Chrome刷新SHA256、requestId/version、文件名/MIME/lastModified一致；清理、迟到事务、sub/role切换、未知身份、缺Blob均保持安全边界。模块单测24/24、Chrome专项2/2、vue-tsc通过。此处为真实浏览器存储专项，不宣称原始11MB照片已获得或真实生产上传已验。
- 分步按钮组件自身补44×44px、语义主题、禁用和焦点样式；原实际22.39px高度红回归后，320/390/430/1024/1440宽度×双主题真实点击专项1/1通过，刷新/身份隔离/图像及公式保留。证据 `/private/tmp/issue1066-map-buttons-green3`，原红与两次中间失败保留；这不代替实际长题联调。
- 桌面归档、长几何题及五种题卡真实前后端补验脚本已准备但本段记录时未执行；不将准备工作记作通过。所有改动收齐后仍需最终干净版本的默认部分CI及独立审查，未推送、未建PR、未合并。

## fdf09d40 固定环境实际补验

- 唯一local-staging入口于2026-10-13T05:50:31.943Z重建：HEAD fdf09d40894cbeb1c78614e96289f928611b10b3、tree4b17b70049b28021d3cceedd78ded16ce26b000e、干净工作树；后端构建/前端启动来源一致。沿用已授权隔离快照，不重新导出或写生产。
- 桌面1440×900正式details归档路径51项通过：wrong272从数学35新建“归档浏览器验收669276”本40→刷新→移回35→刷新；仅1次POST创建+2次PATCH归属。除notebookId外canonical、candidate/pages/question/coaching/history/sessionHistory和两张原图hash全保持，原答24、待订正与完成时间不变，本题数1→0/原本恢复。证据 `/private/tmp/issue1066-real-browser-archive-desktop-evidence/evidence.json` 与3截图，根查看实际桌面截图；空合成本保留。
- 五类真实页面、API、正常模型作答均实际保存/电脑刷新/390手机刷新，PG READ ONLY事务核验每条唯一requestId、用户消息/learningRequest、correct且independent=true，均无completion：单选session4b6b610f-60be-4664-b9da-6fdfb9e2b5bc/reqaa6a0857-981a-482b-bb1a-778902964aeb（C）；多选session19591b96-9978-4c51-a0b4-a7fa316fa348/reqfd7545f4-a601-4b40-a540-182d260d9388（A,D）；判断sessiona893545e-483b-4ec0-af2f-c7f0c3faf68f/reqf0eb8405-49d8-43b4-83da-29702b3dc5fb（错误）；多空session37120c95-2fa2-4737-b5ac-2a838136fe9f/reqdc280256-e8a6-4dbe-b61d-d0ec6ae065a7（blank-1 are、blank-2 is及完整理由）；开放session4c5c9556-7c96-4d50-a429-157963a51e24/reqfe5a8856-b661-4bb4-a74b-be429e2df5d0（两个人复数相当we、are而非is/am）。无API/模型拦截或DB seed。原公共题面、完整答案和原始反馈在 `/private/tmp/issue1066-real-card-types-final/evidence.json`、readonly-pg.json，关联Issue/PR正文附有界原文。
- 上述整体报告仍partial-with-failures-retained：判断两次正常生成都在题干要求理由却遗漏requireReason，因此仅判断选择/保存/刷新通过，实际判断+必填理由分支未通过；不以多空理由或确定性测试冒充。开放首次坏协议触发新安全回退、rounds=[]/canComplete=false，正常讨论和一次换题后才成功。私有脚本曾误点旧关闭轮次，未发作答；定位当前卡后仅补未提交题，原失败记录保留，不重发已保存答案。
- 长几何正常识别5437ms误把1200×1600完整带图题当成标题，仍ready/complete=true/missing=[]。batch72853d8b-c699-4c66-bf8a-e7e506dd17db、candidate98995016-b9b9-44cc-8acc-ef669461cd8c，实际条件/五子问缺失，脚本停止、未求解/开教练/步骤。原失败 `/private/tmp/issue1066-real-long-geometry-evidence/evidence.json` 保留。后续即使人工核对转录成功，也不证明自动识别质量通过。
- 同candidate明确人工核对续验通过：官方学生PATCH card接口只转录原图条件/五子问，保留rawCard、原答14/7/7/28/48与原图SHA；未写正确答案/analysis。真实solve独立返回AC10、AD/DC5、BD5、周长24、面积24，再teacher/map得sessionade2fb41-8499-4400-a80c-dfea9f41dae7。一次lazy map生成9步，1440/390均真实全翻阅、首尾禁用、第2步刷新、回全文/全文刷新、原图1200×1600及hash保持，公式67个无katex-error/横溢，教练事实全字段不变、无作答/阶段/完成写入；根逐段读取原地图与9步并查看手机末步/电脑原图截图。证据 `/private/tmp/issue1066-real-long-geometry-reviewed-evidence-attempt4/evidence.json`、semantic-audit.md与6截图；同fdf09d40组件blobc5e0257a8c7e9660a9e57fb401bfceb07c0204c5，dirty仅验收文档。仅证明人工核对合成样本的AC07实际路径，不证明自动识别或编辑器UI通过：前三次私有driver分别误判crop入口、无效Meta+A组合、未实际全选导致title追加，原失败保留；第三次只发1次PATCH、精确题面断言拦住，无模型调用，最后通过正式API精确修正。

## 最后两处协议与附件保护补修

- 判断理由的只读诊断：parser/public snapshot会保留显式true/false，未发现丢字段；拍题生成prompt把理由说明接在填空段且完整JSON示例遗漏新增字段，共享聊天prompt却有判断理由示例。按可证伪假设仅修producer提示词：四型共用显式布尔、需要/不需要理由两个判断示例、完整填空结构示例；不猜题干、不强制所有判断理由、不改旧payload兼容或评分状态。新增确定性合同先红1失败/2通过（缺共有字段指令），补修后3/3通过；真实模型因果尚需固定版本单次复验，之前两次失败不覆盖。
- 附件恢复失败曾只提示error但可能让记住的caption作为新纯文本发送。新增真实Photo组件+明确模拟API红回归，发送disabled实际false导致断言失败；最小保护让恢复错误阻止发送/Enter/作答及覆盖待办的动作，原metadata/草稿保留，刷新仍受保护。学生明确“放弃待发送图片”才清意图并恢复讨论，或明确重新选图；未自动降为无图发送。
- 该专项一次复验在初次页面等待8000ms超时，原超时未改，原因未确定、不冒称已修复；加入有界失败诊断后同例1/1通过。独立组件host显式预打包已有Element Plus依赖后，prepared Blob/安全回退/缺图保护三项串行3/3通过（0skip），vue-tsc通过。最终默认CI仍需完整执行，专项通过不替代该证明。

## 55f585c6 判断理由实际续验与显示协议红绿

- local-staging于2026-10-13T06:14:46.685Z从干净HEAD55f585c6cfcd3c47121a25914a607ac14243f416/treeb80abd6169a1fe27c86787b85e59134127126eee重建，沿用授权隔离快照及合成学生470。正常识别/求解/教练后仅一次生成判断题：session8f33baac-2e1a-4db3-ac5f-44e7fce1dae6、round21fe2aef-72f0-4ed8-ade0-0556860debdb，题面“My brother and I are in the same class.”要求说明理由，requireReason=true，真实前端显示理由框；不是根据题干猜字段。
- 独立选择“正确”，理由原文“My brother and I表示哥哥和我两个人，整体是复数主语，相当于we，一般现在时应搭配are，因此这句话正确。”，request13ecbb6c-eb1b-420c-b5c4-93384d191a19。首请求实际3373ms返回503“下一题需要检验独立解释或运用”，不是模型100秒无响应；原pending、答案及100秒UI等待失败保留。仅一次正常页面“继续处理”沿用同request/同答案，2729ms返回201并保存。恢复脚本误等:last-of-type新生成的下一题，故再次100秒超时，原记录不改；独立GET确认提交题closed/correct，而最新下一题未答，证明是驱动定位错误，不重发答案。
- 随后两轮纯只读Chrome刷新（第二轮仅补定点截图），1440/390按被提交题干定位已作答、完整理由与反馈，均无横溢；零action/map业务写入。真实PG READ ONLY事务确认response/requestId/learningRequest/用户消息各唯一、correct且independent=true、无completion；canComplete=true。反馈原文：`判断为“正确”无误，理由也准确指出了并列主语指两个人、属于复数，因此搭配 are。`。证据 `/private/tmp/issue1066-real-judgment-reason-fixed/{evidence.json,recovery-evidence.json,readonly-final-evidence.json,recovered-submission-evidence.json,readonly-pg.json}` 与两宽截图。原两份失败保留，derived成功报告不覆盖原始失败；根已目视390实际理由卡。
- 上述实际历史暴露普通assistant协议标记。新增完整/损坏/半截历史及SSE最小浏览器红回归2/2失败；Photo显示层复用splitAiCoachMessage，保留合法题干/只读选项、原始messages/朗读编号/练习提交身份，修复后2/2通过、0skip（27.7秒）。无新增第二提交入口、无模型调用，日志 `/private/tmp/issue1066-photo-protocol-{red,green}.log`。实际只读刷新无内部标记，frontend当时为55+两个授权dirty文件，PhotoSessionCoach.vue blob6c1c3b4d82b638a61234410662208b34edd329f0，后端仍55；不冒称整套服务已从后续提交重建。
- 首次503进一步表明提交当次0→1正确后的下一题类型规则漏过AI有界校验、落在保存前防线。本轮按既有规则补同一有界修复，不降低开放下一题、判分、完成或幂等门槛；实际保存成功来自55的一次同请求恢复，不冒充后续修复的真实模型效果。最终版本仍须统一默认CI及独立重审。
- 此修复的最小red为4失败/3对照通过；复用dialogueProgress投影当前已校验assessment后，新7项+原换题/重复防线3项10/10通过。补收据保存/同request重放fixture初次12/13，错误在legacy目标顶层canComplete投影断言；修正测试seam为权威state及canCompleteCoaching，不改生产或弱化保存断言后，最终13/13、0skip（20325ms）。命令为backend目录 `node --test --require ts-node/register --test-name-pattern='提交后下一题|已有一次独立正确|换题重复历史|换题连续重复|正确作答后的讲解|客观题按已保存答案' test/wrong-question-dialogue-practice.spec.ts`。客观题service后置字符校验若纠正模型verdict仍保留原guard，本切片不复制第二评分规则；不是完整模型质量修复。

## bafce7c2 统一门禁的无序数据库断言修复

- 干净bafce7c2/tree6331e838的默认计划为partial backend/coach-prompts/config/frontend，basee31504c3、baselineVerified=false。报告 `.runtime/local-ci/20261013-143833-68970` 的photo-study-migration失败；已完成仓库安全/安装/pi-report/Prisma，backend尚在执行。准确失败为既有photo-study-revision用例238行：前查`[{id:28,wrongCount:1,errorOccurrenceCount:1},{id:29,...}]`，后查同字段仅顺序`29,28`互换，两次findMany均无orderBy。该失败不写成业务字段变化或通过。
- 为避免失败轮继续消耗，向已核对属于本任务的串行器50479发送TERM，由入口回收自身进程并释放锁；退出143、无成功证明。失败TAP/后端未完日志保留；未执行的后续阶段不补写通过。
- 最小隔离PG准备沿用原升级脚本，仅实际运行该单文件：原样1/1通过，说明此无序断言并非每次复现，不声称确定重现；此前一次process-substitution诊断空执行没有TAP，不计结果。只给前后findMany同加`orderBy:{id:'asc'}`，字段、数量、身份/历史/权限断言及业务源码完全不变，修后原单文件真实PG1/1通过、0skip（3682ms）。用例仍比较每个原ID的wrongCount/errorOccurrenceCount，没有删断言、增超时或豁免。
- 此为测试确定性修复，不宣称模型或产品逻辑改变。全部收齐提交后重跑默认统一CI，固定对象及实际结果记入#1066；baf失败/取消和旧版本通过都不能作为新提交证明。

## 54db7add 统一门禁结果与浏览器最小诊断

- 默认自动partial报告 `.runtime/local-ci/20261013-144628-28418`，固定HEAD54db7addc03ed085854122d0ee4fbf713cbfe5b5/tree304487bc367e8410811bd25f3205cc36f5bca270，basee31504c3、baselineVerified=false。后端2885通过/0失败/69跳过，补充PG38/38、拍题PG45/45；前端706通过/0失败/366跳过，前后端构建、配置、提示词、RAG通过。核心浏览器330通过/4失败/0跳过（334项、535901ms），整轮退出1，无证明、未推送。此前compact collection 390 read-failed本轮原样ok227，但不据此声称已确认或修复其历史间歇根因。
- 三项在刷新后等待`.learning-panel > .error`失败，另一个缺附件用例初次等待全局首个`.error`超时。缺附件原单例先1/1通过、随后带有界错误元素诊断的原单例红0/1：全局第一个error实际是折叠原图区的“原图暂时无法读取”，正确的缺附件保护/恢复提示均已存在，actionCount=0。只把等待绑定到既有discard-unrestorable-image按钮父提示，仍要求“待发送图片”原文；全部草稿、禁用、Enter无发送、刷新、明确放弃及唯一讨论请求断言和8000ms超时保持，原场景串行3/3、0skip。未改产品逻辑。失败诊断保留相关error元素供复核，不泛化为业务恢复失败。
- 另外三项原样最小复现0/3通过：刷新时`question-learning-intent-owner.actor=null`且pending被清除，页面布局未变。原占位photo-test/photo-voice-test不能解析学生身份，新增身份隔离按设计拒绝未知actor跨刷新恢复。只给这三条同学生重试夹具提供含sub41/activeRole student的合成JWT，并新增刷新后actor=`41:student`断言；其余opaque身份分支保持。原选择器、8000ms、失败文本、requestId/version复用、唯一保存和返回断言完全保留，修后原命令3/3通过、0skip（4.07秒）。私有原始日志 `/private/tmp/issue1066-photo-pending-identity-{red,green}.log`；临时DEBUG仪表已移除，fixture/Chrome已停止。生产代码、未知身份清理规则不改，完整统一CI仍待新冻结提交重跑。
- 独立审查命令在执行前被安全审批拒绝，原因是CLI模型审查的数据出站尚需明确授权；未启动审查、未绕过、未生成新通过凭据。已向阿磊请求授权；生产快照、密钥和私有认证文件不在Git快照/Issue审查材料中。此前审查失败与本轮未执行不能视为通过，合并仍被门禁阻止。

## 16ef7f2c 授权恢复后的门禁与两条P1补修

- 阿磊明确授权只读模型审查、统一CI且全部检查通过后合main。默认partial报告 `.runtime/local-ci/20261013-152330-33565`：后端2885/0/69、补充PG38/38与拍题PG45/45，前端/构建/配置/提示词/RAG通过；核心浏览器720000ms父超时，日志仅到314项，无完整汇总/成功证明。完成case累计715290ms，较上轮334项535901ms变慢但不认定原因。两条实际失败为mobile多图核对unhandledRejection/8000ms与photo-inline320 smart-blue8000ms；旧4修复本轮通过。
- 两原场景在原生产dist、原断言/超时串行复验2/2、0skip（7.91秒），补有界诊断后两轮仍2/2通过；一次单页面CPU4探针mobile同类unhandled8秒、inline通过，整体203.62秒长尾。根追加observer探针导致60秒test取消、193.35秒才退出，未捕获确切waiter；只读CDP检查时profile已退出，未取得DOM，不计定位成功。CPU和observer临时改动全部移除；最终保留有界checkpoint/请求/DOM及原unhandledRejection监听诊断（不吞原拒绝）。独立node:test sentinel仍以unhandledRejection退出1，证明监听不伪装绿测。最终原场景2/2通过、0skip（6.89秒），preview/Chrome已停止。根因仍未确定，不改动作、断言、8秒或720秒上限；正式CI不得豁免，后续不并行CLI审查以减少资源干扰，但不把该调整当已证实根因。
- 首次正式审查目录 `16ef7f2c635324331d6502c35375f0e5b21c831d-1791876154783` 两进程容量不足；同配置一次重试 `...-1791876839002` Standards容量失败、Spec真实fail，无通过凭据。Spec两条P1为mode/type矛盾卡与普通错题未确认附件刷新丢失；AC01/02/05/06/07为not_verified，完整原报告保留、不能改写成通过。缺失真实宽度/英语收录/语音context/完整呈现及最终版本证据后续补齐，原图样本限制保持。
- P1题型：actual validator矩阵初红13项5通过8失败；扩展显式single/multiple标记及真实生成owner seam红18项5通过13失败。最小只在ask分支校验choice→single/multiple、judgment→true_false、open→fill_blank及显式标记一致，缺旧multiple由显式多选派生；新增精确reason/hint，非ask/无显式type兼容不变。最终定向23/23、0skip（3268ms）；确定性fetch经实际解析/一次修复/owner保存后A可作答且同request幂等，两坏稿安全回退无题/receipt。未改Prompt/评分/完成/owner，不冒充真实模型通过。
- P1普通错题附件：真实Vue+Chrome/IndexedDB、明确模拟HTTP的有效8MiB PNG原红为上传丢响应→刷新预览缺失（3.48秒）。复用同owner并隔离`:intent`/旧`:pending`，最终七边界1/1通过（11.48秒）：上传丢响应/503同bytes/hash及两ID恢复，丢Blob/身份变化双刷新禁发送与Enter，IDB写失败零上传，确认imageId后stream失败不重传，multipart→action转存失败保留原字节/IDs。owner/session26/26、vue-tsc通过；三入口图片文件先4/4（13.44秒），最后action转存收口后七边界再次通过。私有日志 `/private/tmp/issue1066-wrong-attachment-{red,final,unit,types}.log`及`issue1066-image-three-entries-final.log`。不修改学习事实，模型/原11MB质量不由模拟HTTP覆盖。

## caec4368 整组超时与明确授权的资源上限调整

默认 partial `.runtime/local-ci/20261013-170510-88152` 整轮 exit1：backend2903/0/69、补充PG38/38、frontend709/0/366，拍题PG/配置/提示词/构建均通过；browser只有301个ok、无not ok，累计714115.9ms后触发整组720000ms watchdog，完整汇总为null，没有成功证明。精确源码/真实隔离页面证据及失败边界见 #1066 评论6142120405、6142669791，原日志保留。

阿磊随后明确同意 browser 整组外层12→18分钟，单项超时及断言不变，继续统一CI与同配置只读审查，全过才合main。仅改runTests外层默认条件，保留其他suite720000ms/显式覆盖/全部具名且零失败零skip门禁；不改业务代码或测试清单。新增计时配置回归先红1失败/1通过，修后原runner整文件12/12、零skip通过；实际子进程复现整组截断、完整结束及单项超时仍拒绝。新统一CI/审查仍须独立绑定最终提交，不复用caec失败结果。

新增治理技能全仓文档审计exit1（292项，含既有路由误作路径和ADR状态格式等）；保留 `/private/tmp/issue1066-doc-audit-timeout.log`，不声称全仓文档通过、不扩散改动。文档影响检索仅用于找候选，运行说明与测试索引按实际计时变化同步；业务架构、Schema/API和学习状态无变化。

673d933d首次默认CI仅在规划阶段阻断：根REGRESSION.md未登记为docs，未执行业务测试、无证明。对该精确既有路径补分类，原分类回归先红full!=docs，修后通过，并明确相邻REGRESSION.mjs/sh仍未知阻断；其他业务/配置范围不收窄。最终默认计划及新提交统一门禁继续记录Issue，不运行full或跳过规划。

## 291f397a 统一CI通过、独立审查失败及补修

- 18分钟首次门禁 `.runtime/local-ci/20261013-185830-98200` exit1，browser1080000ms截断且手机三图裁题原8000ms失败；完整汇总缺失，不算通过。原样单例1/1、四裁题4/4、完整photo-two-entry文件72/72随后通过，未证实偶发根因、不豁免。
- 同一干净291f397a/tree1b1c955默认统一部分CI `.runtime/local-ci/20261013-194543-31267` exit0及verify exit0：backend2903/0/69、补充PG38/38、frontend709/0/366、browser335/335且零fail/skip/cancelled/todo（638565.9ms）；其余已选配置/提示词/构建/数据库专项通过。partial backend/coach-prompts/config/frontend、basee31504c3、baselineVerified=false；不声称无关组件检查或本轮新修复已测。
- 随后同配置CLI gpt-6.1-sol/high只读审查目录 `.runtime/pr-agent-review/291f397a536f5a2cb9429c218c9c5032ea0f5c2c-1791893726942` exit1：Standards原生归档基础控件违反Element Plus规范；Spec两条P1为判断题A/对与固定正确/错误控件评分不一致、主拍题failedUploads刷新丢prepared字节及request。AC01/02/05/06/07通过，03/04/08失败，无有效审查凭据。修复前先在Issue评论6145598966锁定范围；未降低Spec、未推送/PR/合并。
- 判断协议仅接受明确对/错同义及唯一标签映射，新生成题卡规范化；未知/重复/矛盾走既有一次修复与安全回退。历史原答案/理由/收据不重写，必填理由仍按实际评估，不能只选对就提高完成资格。确定性真实服务回归先红9/9，修后相关50/50、零skip，后端build通过；不冒充真实模型效果。
- 主拍题复用既有私有IndexedDB/身份owner保存按批次的prepared队列，每页确认后才移除；刷新恢复原字节/request，缺附件或身份变化阻断，明确移除才清除。入口身份、恢复和移除围栏均补；原刷新入口缺失及建批次旧身份上传各有红证据，八场景原8秒等待下通过。原owner26/26；移除临时DEBUG后完整图片文件5/5、零skip、正常exit0（35002ms）。一次更早完整文件只打印五项通过但未退出，已停止exit1、无成功结论；诊断复跑与移除诊断后均正常退出，原因未确定，不使用force-exit掩盖。草稿继续入口前置窗口另补红绿验证，最终结果继续追加Issue。
- 归档组件仅替换正式基础控件并补局部主题、44px和焦点样式，业务script保持。原native控件专项先红，后续动画中间态和程序click未关闭浮层导致驱动失败均保留；改实际键盘选择并等待真实选中/关闭后，双主题五宽、键盘、保存禁用、防重复、失败重试及保护断言原文件2/2、零skip通过（13528ms），不增加6秒/45秒预算。新提交真实联调、默认统一CI与独立重审仍待执行，291旧证明不得复用。
- 文档按实际新增主拍题消费者同步ARCHITECTURE/CONTRACT、TESTS/REGRESSION及LOG；全仓审计仍292个既有fail（0error），不修无关旧债或声称文档全绿。原始11MB与三上样本、真人麦克风、模型错判/长题识别质量限制均保持，不部署、不关闭Issue或代写人工验收。

草稿继续窗口的确定红绿：真实draft-choice→延迟内部updateRoute→选择不同名新图，旧resumeDraft下实际上传2次而非1次，exit1（7900ms）；入口先互斥并优先恢复旧队列后，同输入九场景1/1 exit0（20868ms），完整图片文件5/5、零失败/跳过/取消且正常exit0（35180ms）。原始日志 `/private/tmp/issue1066-draft-capture-{red,green}.log` 与 `/private/tmp/issue1066-image-capture-final.log`；未放宽60秒用例/8秒等待，无force-exit。最终vue-tsc通过。新实际路径及统一门禁仍单独绑定后续干净提交。

## 5dae4a15 新修复的实际隔离补验

- 唯一staging入口从干净5dae4a155c5dfaac8fa0fa9f53fb04ed18579cf3/tree743f6faf834e4235dc64e78632204543cf4164c6重建，后端/前端来源均2026-10-14T00:47:15.688Z且匹配源码；复用已有快照，不sync或重新读取生产，仅合成学生470。其余真实9e证据仍只证明当时版本，新修复另验。
- 主拍题真实Chrome/HTTP14项通过：batch7ba3eb81-ecfa-48ba-946b-87424174b6be，在服务端真实201保存后仅丢弃响应，刷新后按钮实际命中并重试；两次request均0fab9217-3f04-4d93-92a1-26d7edc48def、prepared PNG39028字节、名称/MIME/lastModified/SHA全一致，独立API仍仅原page3cb19edd-da98-4abf-9441-ec5c54f3808d，确认后本地pending清除。无收录/作答/完成、canonical错题清单不变，不模拟服务响应。源SHA075ccd830fccf8e334293e845edabcc772ff971aefd6b1e8021e641ef5cd26c4；证据 `/private/tmp/issue1066-postreview-real-capture-attempt3/evidence.json`，根查看实际截图。前两轮私有driver没有发出重试：首轮把忙时隐藏提示误作确认成功，第二轮未验证实际按钮命中而等待超时；原失败保留，第三轮显式滚动/命中检查及等待持久pending清除后正常exit0，不认定前两轮根因或模型/识别质量通过。
- 实际现代V2英语batchdc7b383f-4cf6-4e56-9040-bd142145394d的新PhotoCollectionArchive（非WrongBook详情）41项通过，garden/smart-blue×320/390/430/1024/1440全部44px/中心可点/不溢出。wrong273由未归本正常UI新建“1066验收-fa194060”本46自动归档→刷新→真实键盘选择同本确认→刷新；恰1POST新本+2PATCH归档、IDs只[273]。所有非notebook字段、question/candidate/pages、原图SHA、coaching/history深比不变；保留合成本46及归属为测试数据，无重收录/模型/学习/完成。证据 `/private/tmp/issue1066-postreview-real-archive-v2-final/evidence.json`，根查看真实截图；script runtimeVersionVerified=false原样保留，源码来源由上述独立status补证，不能手改成功标志。
- 当前构建下六例历史收据HTTP/PG只读6/6、exit0：直接隔离55543/xiangyang_staging，SET TRANSACTION READ ONLY及SHOW确认，仅auth/me+6coaching GET，owner470/candidate绑定、完整原答案/理由/反馈、唯一correct且independent response/learningRequest/用户消息与9e一致。single既有completion如实保持，其他未完成；不重答、模型调用或完成。证据 `/private/tmp/issue1066-real-card-types-final-5dae/readonly-evidence.json`，旧失败质量边界保留；页面刷新、最终默认CI和新独立审查随后另记。

同5dae实际Chrome六例×1440/390×刷新前后共24views全部通过exit0：原round绑定、已作答控件、完整原答案/理由/反馈、无内部协议或页面横溢；blockedBusinessWrites/analyticsRequests/pageErrors均0，无模型/重答/完成。证据 `/private/tmp/issue1066-postreview-six-receipts/evidence-ui.json`及24截图；source/build持续匹配，dirty仅本验收文档。首次私有script全工作区clean守卫因此阻断、尚未启动Chrome，不计业务失败；改为精确核对应用/backend/scripts源码并另记文档dirty后通过，原守卫日志保留。Chrome正常关闭后经唯一入口停止本任务staging，数据库/快照/证据保留；此后的记录提交不改应用源码，最终默认CI和独立审查仍需绑定新HEAD。

## 2eaeb936 手机刷新门禁失败与已证实驱动修复

- 默认partial backend/frontend-student-learning，可信本地基线291f397a，报告`.runtime/local-ci/20261014-085643-67607` exit1无证明。backend2992项2923/0/69（406421ms）、补充PG38/38，frontend学生模块301/301，数据库/RAG及前后端build通过；browser完整298项297/1/0skip/cancel（639751ms），唯一失败手机多图收录后刷新8000ms unhandledRejection，非整组超时。八任务tip均已核对为当前祖先。
- 原样单例1/1通过（4242ms）不足以确认修复。仅加入观察型CDP响应/原生dialog/时间戳即原例再现：收录follow-up GET200在1791940689998，5ms后明确reload出现beforeunload，随后没有导航或新GET。故实证为测试未处理合法离页确认，不凭猜测认定API/模型慢；busy与滚动保存中具体触发项未进一步区分。把合成首次completed GET延迟1秒亦同故障红，原8秒未改。失败复现Chrome按精确PID回收，停止不是通过；原始`/private/tmp/issue1066-mobile-refresh-2ea-probe.log`与`issue1066-mobile-refresh-held-read-red.log`保留。
- 最小仅该test驱动改confirmedReload：明确刷新期间只确认beforeunload、其他dialog及处理错误仍失败；按实际main-frame navigation后新发的批次GET绑定响应，不误吃收录follow-up；Promise.all立即消费两个等待。生产源码、8秒/60秒及全部两图/两题身份/唯一核对收录/刷新恢复/布局断言不变。同延迟输入1/1 exit0（4099ms）；移除临时延迟/CDP探针后原完整mobile-release文件6/6、0skip/cancel、exit0（14666ms）。新固定提交默认CI和独立审查继续另验，2ea失败不转写成功。
- GitHub CLI在留证时返回401，现有qshanx/Seekers2001配置均无效，已请阿磊恢复登录；已有GitHub连接器可读写本Issue，评论6158809640留证成功，但不能替代verified-pr发布/合并入口。未推送/PR/合并/部署或人工验收，不关闭Issue。

最终无注入原完整文件第二轮亦6/6、0skip/cancel、exit0（10126ms），`/private/tmp/issue1066-mobile-refresh-final-full2.log`，与首轮14666ms均保留。临时CDP及1秒延迟已移除，生产应用源码与已实际联调5dae完全相同；本次仅测试驱动及必要记录，MAP/架构/HTTP/Schema/教学状态不变。

## 287b3ed4 收录点击门禁失败与原图布局因果验证

- 默认partial backend/frontend-student-learning、可信本地基线291f，报告`.runtime/local-ci/20261014-093316-65295` exit1无证明。backend2992项2923/0/69（476680ms）、补充PG38/38，frontend学生模块301/301及构建/数据库/RAG通过；browser完整298项297/1/0skip/cancel（448716ms），唯一compact collection 430 selected在deselect-response触发原8000ms超时，未触发18分钟外层。此前mobile刷新用例通过，不覆盖本次失败。
- 原样单例1/1（2166ms）不算修复证明。仅延迟合成原图500ms并观察公开DOM的因果探针复现：取坐标y661.953时原图尚未就绪，解码挂载后y875.641，第三勾选框下移213.688px且始终非disabled；仍点击旧坐标，未发PATCH、原8秒失败。原日志`/private/tmp/issue1066-compact430-source-delay-red.log`。源图HTTP200不能代替解码与实际画布挂载；不归因于接口/模型速度。
- 最小仅测试操作前等待`.photo-workspace .region-stage img`实际挂载且complete/naturalWidth>0，再执行原普通滚轮及真实鼠标坐标操作；全部业务断言、8秒等待与原40秒单项不变。相同延迟输入1/1 exit0（2029ms），`/private/tmp/issue1066-compact430-source-delay-green-retry.log`；首轮Chrome未能启动exit1亦保留，不当业务通过。移除临时延迟及DEBUG后原8组合8/8、零skip/cancel、exit0（9580ms），`/private/tmp/issue1066-compact-source-final-matrix.log`。完整文件及最终统一CI/正式双轴重审随后另验，定向结果不代替门禁。
- 此变更仅既有测试驱动；应用源码/Prisma/依赖与5dae实际隔离补验相同，产品路径、状态、API、MAP及架构无变化。`/private/tmp/issue1066-compact-source-doc-audit.json`全仓审计exit1、293fail/0error/5unverified/1warning/31pass，其中TEST-CENTER-UX-20260922未登记是既有正文问题；仅按项目规则追加实际证据，不在审计失败后继续候选语义同步或修无关旧债，不声称全仓文档通过。Issue评论6159240969已先记录失败及修复范围。CLI认证仍失效，未推送/PR/合并/部署/关闭Issue。

移除注入后原完整photo-two-entry文件72/72、零fail/skip/cancel/todo，正常exit0（98226ms），`/private/tmp/issue1066-photo-two-entry-source-final.log`。独立子任务只读核对两行diff未发现越界，未复跑且不替代正式Standards/Spec审查。后续默认CI须绑定新干净提交，不把287失败或本文件通过改作完整门禁证明。

## 7b4fd988 CI通过后的正式审查与最小补修

- 默认CI`.runtime/local-ci/20261014-100946-48428`及独立verify exit0：partial backend/frontend-student-learning、本地可信基线291f，backend2923/0/69及补充PG38/38，frontend301/301及构建/数据库/RAG通过；browser298/298零fail/skip/cancel/todo、426942ms。此前mobile刷新和compact430用例均通过。仅证明所选范围，不代表无关组件、线上或人工验收。
- CLI登录恢复后实际fetch最新main仍e31504c3且为已测head祖先；原配置CLI0.162.0-alpha.17.2、gpt-6.1-sol/high审查目录`.runtime/pr-agent-review/7b4fd988cdbd7580c369ac7c5dfac418b83d4e55-1791952923351`正常结束exit1，无有效通过凭据：Standards fail/P2为LearningMapSteps/CoachQuestionAnswer新增基础控件未沿用Element Plus，Spec fail/P1为PhotoSessionCoach图片IDB暂存失败后清意图，刷新恢复说明文字并放行纯文字发送。AC01—07pass/08fail，原报告/失败receipt完整保留。Issue6161217886先记录最小修复范围，未推送或合并。
- 暂存失败实际Vue/Chrome/IDB红：刷新后caption保留但submit.disabled=false，0上传/文字动作，2661ms，`/private/tmp/issue1066-photo-quota-browser-red.log`；owner原26项25pass/1fail，restoreIntent未reject。复用既有owner在当前身份/代次下持久不可上传阻断marker，catch不删除，跨身份multipart不在第二刷新清除；明确弃图同时清内存File，重新选图才替换。重选→新put失败→旧Blob重新可读的owner红也复现，修后新marker覆盖旧intent且清旧Blob，不能静默恢复旧图/旧说明/旧request。最终owner28/28、exit0（200ms），`issue1066-photo-quota-owner-final.log`；五场景浏览器1/1（8940ms）覆盖双刷新、Enter零请求、明确弃图后正常文字、重选新request及正常503原字节/request/size/name/type/mtime/SHA恢复，完整图片文件6/6零skip/cancel正常exit0（56874ms），`issue1066-photo-quota-browser-full-final.log`。故障HTTP为合成，不冒称生产或新模型质量验收；WebStorage元数据本身也完全不可写时无法保证跨刷新marker，未另造第二owner，边界保留。
- 共享控件规范红分别在既有真实组件DOM seam抓到未使用正式控件，`/private/tmp/issue1066-controls-{card,map}-red.log`；仅换ElInput/ElButton及局部主题/44px，脚本props/events、编码/阶段/判分/完成及路由不改。新Enter重复按键只提交一次、双主题五宽输入焦点/尺寸通过。地图原焦点颜色断言另红，观察型probe显示outline-color/offset正处0.2秒动画；局部transition-property排除outline后原断言通过，不加等待或放宽断言。去全部DEBUG后两原完整组件文件2/2零skip/cancel、exit0（11987ms），`issue1066-controls-two-final.log`，最终vue-tsc及build exit0（build6.08s），双主题手机截图根已查看。
- 完整图片文件首次5/6、末预览case重复Vue null.ce挂载失败14.3秒均保留。仅隔离host的noDiscovery预打包include加入vue后原末case2157ms通过，确认共享ElButton slot暴露host双Vue runtime；不改12秒/60秒、业务断言或正式生产配置。原红绿`/private/tmp/issue1066-photo-preview-vue-{red,green}.log`。新实际页面/源码版本及最终统一门禁随后另验，不使用旧7b4f CI证明新增应用代码。
- 本次只改变既有本地意图失败分支和两个共享控件，API/Schema/状态权责/公开接口/目录不变。`/private/tmp/issue1066-postreview-controls-quota-doc-audit.json`仍exit1、293fail/0error/5unverified/1warning/31pass；停止候选检索与据此语义同步，仅按项目硬规则补原始实际证据，不扩修旧债、不声称全仓文档通过。此前原11MB/三上样本、模型质量、真人麦克风与独立人工验收限制保持，未部署或关闭Issue。

## 696f0482 当前应用版本实际隔离补验

唯一staging入口从干净696f0482798fb147214abfa24449ff909dafda56/tree3c54ce106d3c750915d5559adb116498f9e32e9a重建，前后端来源2026-10-14T05:11:36.231Z、独立status匹配；只复用原独立库，不sync/重新读生产。合成学生470，正常刷新其本地认证，不输出凭据。未生成新题、地图或模型调用，不作生产或教学质量验收。

- 六份已保存真实模型收据×1440/390×刷新前后24views正常exit0，原完整答案/理由/反馈、round绑定、唯一既有收据及完成状态保持，禁用控件/内部协议隐藏/页面无横溢。browser business writes、analytics、pageErrors均0，根查看新理由输入截图。`/private/tmp/issue1066-controls-quota-six-receipts/evidence-ui.json`及24截图；当前backend相对原5dae逐文件相同，只读脚本改为精确绑定新前端提交，不将旧证据改写版本。
- 实际PhotoSessionCoach/API/已有真实fill会话37120c95-2fa2-4737-b5ac-2a838136fe9f：选合成PNG+说明→仅当前浏览器IDB.put注入QuotaExceeded→双刷新；每次原说明保留，发送按钮及Enter均零请求；明确弃图清marker/内存File，文字保留但不发送，最后独立GET全snapshot深等。5checks/4次真实GET、writes0/pageErrors0、正常exit0，实际服务响应未模拟，根查看阻断截图。`/private/tmp/issue1066-controls-quota-real-page/evidence.json`。这证明真实接线与浏览器故障恢复，不冒称真实磁盘故障或新模型上传成功。
- 当前控件在三份已有英语/短几何/长九步地图的1440/390实际页面复验65checks、28GET、6views，正常exit0，navigation/business writes/blocked/errors均0。第2步刷新恢复、全九步翻阅及前后禁用/回全文、原图SHA、服务端steps和coaching完整snapshot均保持，公式有效且页面不横溢；根查看新按钮实际手机截图。`/private/tmp/issue1066-controls-current-map/evidence.json`及截图。新私有wrapper复用原完整公开UI/API断言并要求guide已存在，不绕过生产路径或调用新模型。

Chrome正常关闭后经唯一入口停止本任务应用，数据库/快照及证据保留。上述补验绑定696f应用源码；后续只记录文档的提交仍须默认CI及正式双轴重审，不复用7b4f的失败审查或旧CI作为新增代码证明。

## 0a47dc50 默认前端门禁失败与已证实测试修正

- 自动partial frontend、本地可信基线7b4f，报告`.runtime/local-ci/20261014-131845-61206`；前端1079项711pass/2fail/366条件skip（152560ms）、构建通过，无成功证明。为节约资源，核对自身serial43863/child61206后TERM，入口回收并清锁、exit143；后续browser仅启动未结束，不补写通过。原日志与Issue6161559002保留，不豁免。
- 历史题卡原例加只读DOM观察稳定红（1835ms）：ElInput文本输入已保存are/study、显式type=text且disabled；旧input:not([type])匹配为空。仅改按公开input.type===text读取，原完整答案、全体:disabled、无按钮/无协议和10秒/30秒不变；去探针后原例1/1正常exit0（1566ms），`/private/tmp/issue1066-history-input-type-{red,green}.log`。
- 图片预览第二选图原12秒超时在最小观察probe复现：848ms首选，879ms第二选控件均可用，918ms第2次主frame导航、1366ms第二DOMContentLoaded，GET重复、预览消失；同时Vite optimized dependencies changed/reloading。明确根因为隔离host晚优化整页reload，不是busy拒绝或模型慢。仅listen前await Vite公开optimizeDeps，原observer绿2583ms且只一次导航/初始GET、第二预览320真实出现；去全部DEBUG后原末例1/1（2474ms），完整图片文件6/6零skip/cancel正常exit0（47825ms），末preview1700ms。原预览File同一性/方向/重试/SHA/URL回收/卸载断言和12秒/60秒未变。`/private/tmp/issue1066-photo-preview-optimizer-{probe,green-probe,final,full-final}.log`。
- 本修正仅两个既有测试及原始证据记录，应用/Prisma/依赖与696f实际补验完全相同；不重读生产、不新模型调用或重做无变化实际页面。文档审计既有293fail边界保持，只按项目规则追加本轮事实，不继续候选语义同步。最终冻结提交仍需默认CI及原配置双轴审查全过才能经wrapper合并，未推送/PR/部署/关闭需求。

## 2632c697 门禁通过但双轴审查失败

- 默认partial frontend `.runtime/local-ci/20261014-133107-19079`、独立verify均exit0；前端1079项713pass/0fail/366既有条件skip，build通过，browser337/337零fail/skip/cancel/todo、622413ms。后端继承可信7b4f未变源码覆盖（2923pass/69环境skip、补充PG38/38），非本轮重跑；不等于全量或专项完整验收。
- 正式原配置CLI0.162.0-alpha.17.2 / gpt-6.1-sol/high，HEAD2632c6979d740394b6e98dd70f4b4c4b0ea0686b、tree3e84c321d9f72d75c5e84c404abb301395ac049c、basee31504c32cacec3a6b7ea54f23099f550e6e4c7e，目录`.runtime/pr-agent-review/2632c6979d740394b6e98dd70f4b4c4b0ea0686b-1791956814289/`，两轴fail、exit1，原报告/失败receipt保留。Standards P2为新增页面原生按钮；Spec两P2为WrongQuestionCoach新增题型失败/刷新污染原空聊天草稿，以及PhotoSessionCoach复合答案JSON原样进入用户消息气泡/朗读消息源。AC01/02/05/07/08pass，03/04/06fail。两缺陷审查为静态完整数据流，不冒称审查员运行浏览器。
- **此前696f的24views虽通过其原断言，未检查并排除复合用户答案JSON气泡/朗读源这一具体路径**；原记录保留但不足以证明本项完整通过。Issue6162003934先登记缺陷、影响范围和验收要求，未创建/合并PR。
- 修复前Chrome2632构建公共页面/API接收前abort，6例3fail/3pass、7591ms、exit1：多选/判断/多空均含必填理由，空聊天草稿分别变为“我的选择：A,C/正确＋理由”或“我的答案：第1空we；第2空are＋理由”，非空草稿保持。原答案编码独立检查通过；日志`/private/tmp/issue1066-card-composer-round3-red.log`。新增归档按钮标准红1/1、3290ms、exit1，`/private/tmp/issue1066-wrongbook-elbutton-red.log`。
- 继续只修前端恢复/展示与本轮新增动作控件，原始answer/response/receipt和HTTP保留；不改变后端、Schema、状态owner、路由、评分、完成门槛。定向绿、实际页面、新默认CI与原配置双轴审查仍须另验。全部历史失败、原11MB/三上缺失、真人麦克风/模型质量、文档全审293项既有失败及平台保护限制保持，不部署或关闭Issue。

## 本轮草稿、展示和新增控件补修的定向证据

- 关联事实缺口核实后，Issue6162113970及CONTRACT#1066前置范围补充：只在coaching读取投影对用户requestId匹配唯一私有receipt且原answer字节一致时补全既有可选roundId；冲突剥离，无证据不猜，不公开responses.requestId。此次确实涉及后端读取投影，覆盖前节“只前端”的初始计划；无新增HTTP字段/路由、Schema或状态写入。真实Controller/Nest JSON HTTP（明确合成鉴权/Store，无DB/模型）红2fail→绿2/2，完整photo-coaching文件25/25、0skip、4994ms。photo-session及wrong-question两个入口重复GET、普通JSON/同答不同键/缺键/重复键/旧错关联/历史题与imageId保护、原state深等/写0/模型0均通过。`/private/tmp/issue1066-round3-provider-{red,green,full}.log`；前两日志如实由原工具stdout留档，未回退生产伪造新红。
- PhotoSessionCoach既有真实页面红1/1、1790ms：无关联的普通JSON原样，两个明确关联的历史多空/判断答案却仍JSON；`/private/tmp/issue1066-photo-answer-projection-round3-red.log`。最小按历史round+保存response一致性调用既有可读函数，气泡与朗读消息源共用；原raw content/answer/response、请求形状/收据不改。用户消息原本无朗读播放入口，不新增入口，不把源码共享投影当独立真人朗读验收。公共展示工具原完整文件21/21、0skip、138ms，仅为辅助，不冒称其复现调用页缺陷。
- WrongQuestionCoach分别保留真空/非空聊天原稿与题卡答案/理由，failed及pending恢复都不反填题卡显示文案；原请求同键重试、唯一用户消息/receipt和快捷文本恢复保持。已有pending旧独立测试实际为判断/填空2个污染红，另多选A,C非连续选项夹具错误（selector超时），不能写成3个业务红；`/private/tmp/issue1066-card-pending-round3-red.log`。仅给该新夹具补合法B、选中A,C/编码/断言/20秒及8秒不变，修后3/3、3735ms正常exit0，`issue1066-card-pending-round3-green.log`。
- 本轮8个真正新增按钮及3个旧按钮承载的新语义统一ElButton/native-type=button，既有事件/disabled/aria/testid/class及语音/发送/导航均保留；局部44px/主题/焦点/窄屏，不迁移其他旧控件。旧构建真实DOM标准红WrongBook1/1、WrongCoach1/1、Photo6/6（6032ms）分别留档。新构建定向首轮34项32pass/2fail、53679ms：H3非法多选夹具及根Puppeteer Shift+Tab调用错误，日志`issue1066-round3-browser-green.log`。组合键改正确down/Tab/up，归档矩阵切回手机因正常菜单收起再次等待失败亦留`issue1066-wrongbook-elbutton-round3-green.log`；驱动明确重开后原归档/刷新及双主题五宽1/1、5560ms正常exit0。没有改单项时限或放宽断言。
- 最终同一组34/34、0fail/skip/cancel/todo、57593ms正常exit0，`/private/tmp/issue1066-round3-browser-final.log`：原单选前/后故障、6个复合卡空/非空、3个pending直接刷新、旧内部草稿/快捷文本、6处错题控件、拍题历史/新复合答案提交/刷新与原raw收据、3拍题控件两主题、原操作区双主题五宽、WrongBook新建归档/两端刷新和两主题五宽键盘/44px命中全部通过。vue-tsc/build正常exit0、build6.97s。定向不代替新默认CI和正式双轴审查。
- 全仓文档前置审计`/private/tmp/issue1066-round3-doc-audit.json`仍exit1、293fail（原路径/TEST-ID等旧债），停止候选语义核查与据此同步，不扩改旧债；只维护本次明确契约决策及项目要求的真实原始记录。原样本/质量/真人/平台保护边界全部保留。新应用源码需实际隔离只读补验及默认backend+frontend门禁，不能复用696f/2632 CI或旧实际页面作为新代码完整证明；未部署或关闭需求。

## 262cb6d2 当前应用的真实隔离只读补验

唯一local-staging入口从干净262cb6d2fa8ca2ffd7aef2b3abfa7e00d146232d/tree1267a5c02d2727b6637b9c36870b34c2b0b77ab5重建，前后端来源2026-10-14T06:26:01.521Z，独立status匹配；只继承10月13日既有快照/独立库，不sync或重读生产。仅合成学生470，正常本地认证刷新，凭据不输出。没有新模型、生成、作答、收录、归档保存或完成请求。

- 当前真实API六份既有模型收据×1440/390×前后刷新24views，两次正常exit0：`/private/tmp/issue1066-round3-six-receipts-attempt3/evidence-ui.json`及补用户气泡截图/最多150条无敏感参数网络时间的`attempt5/evidence-ui.json`。复用原全部完整答案/理由/反馈、历史题round、唯一收据、旧完成状态、只读控件和页面无横溢断言；新增按原requestId定位真实用户消息、由真实receipt投影的roundId精确一致、public raw content仍等于原answer、原始复合JSON不在对应用户气泡出现且全值/理由完整。24项均过，业务写/被阻断写/analytics/pageErrors均0；截图同时保留题卡与用户气泡。根查看judgment_with_reason手机刷新用户气泡，显示正常“正确＋理由”而非answers/id/value/reason JSON；用户消息无朗读播放入口边界不变。此为真实接线与已保存模型记录回读，不是新模型品质/原11MB/三上/真人/线上/独立人工验收。
- WrongBook真实已有wrong272，新建并归档按钮两主题×320/390/430/1024/1440共10views，实际ElButton/type=button、44px/可见命中/键盘焦点、Enter打开名称空白对话框并用当前表单真实取消按钮关闭，保留原详情路由、无横溢。前后8个独立真实GET比对原列表字段、coaching/history完整snapshot与source-image SHA深等；业务写/被阻断业务写/pageErrors0，12次普通analytics尝试单独阻断记录，不冒称所有HTTP均无POST。`/private/tmp/issue1066-round3-wrongbook-controls-attempt3/evidence.json`，正常exit0；不创建或移动任何本/题。
- 全部私有补验失败原样保留：六收据首次15秒初始化超时、WrongBook首次8秒navigation超时，0views，非通过；只读网络probe88响应、无业务错误，实际main.ts单次约6.76秒、初次DOMContentLoaded超时后应用才挂载，不能据此断言环境波动根因已证实。六收据attempt2新增私有wrapper的String.replace将$$转换为$，导致ElementHandle数组断言失败，只改为callback保留双美元，应用与原断言不动后attempt3通过。WrongBook attempt2对全局role=dialog选到隐藏非新本表单取消按钮，实际当前对话框仍开；只精确绑定名称所在表单的真实鼠标取消，attempt3观察证实候选首项hidden/非本表单、第二项visible/本表单，全部原断言和8秒不变后通过。补用户气泡截图的六收据attempt4再次15秒初始化超时/0views，原失败保留；attempt5仅增加有界网络记录、原15秒/所有断言不变，24views通过，首HTML200约4.3秒。不得把后续成功改写为前轮通过或声称初始化不稳定已根治。
- 当前应用源码在全部补验期间固定干净262cb6d2；后续若仅追加本段文档，需逐文件证明应用/Prisma/依赖相同，最终默认CI与原配置双轴仍绑定最终干净head。Chrome正常关闭、经唯一入口停止本任务staging并保留数据库/快照及原始证据，不影响其他任务端口；不部署或关闭Issue。

## f131de5f AC-04 隔离 HTTP／PostgreSQL 续验

- 2026-10-15 在当前干净提交 `f131de5f54900f57935439e7d95e9f6dd4e63a2b` 运行 `bash scripts/local-ci.sh --partial backend-student-learning --reason '补齐 #1066 AC-04 两入口真实 HTTP+PostgreSQL 并发、响应丢失与服务重建验收'`。该入口为临时 loopback PostgreSQL；没有启动 local-staging、没有执行 `sync`、没有读取或写入生产快照。
- 报告 `.runtime/local-ci/20261015-145744-89054` 正常结束并重新签发该提交的 local-CI 证明：repository-safety、依赖、Prisma、photo-study-migration、backend-student-learning、backend-build 均通过。拍题独立库中 `photo four-step private state, concurrent start/edit, attachments and linked legacy refresh` 与 `natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)` 为 2/2、零失败零跳过；后者经实际 JWT/HTTP、Prisma 和新建 HTTP/Prisma 实例回读覆盖多空、单选、多选、判断与开放题，含同 request 并发、一次判分失败后同提交恢复、成功响应不消费、重放与完成收据唯一性。模型是确定性夹具，不能写成真实模型质量通过。
- 同次模块回归为 792 pass、0 fail、19 skip；其中跳过的是未传专用变量时不会在通用 runner 重跑的 PostgreSQL 文件，不替代上段 photo-study-migration 的独立真实 PG 执行。原始日志保留在同一报告目录；此补验只补 AC-04 后端层，不宣称 AC-01/02/03/05/06/07/08 已由当前提交重新完成真实路径验收，也不改变 Issue 继续开放、未部署和不代写人工验收的结论。

## 7d95acad AC-04 拍题 session 失败恢复补验

- `7d95acadfbf33df02a3fbde7a658d15c6dd6b768` 将既有拍题 session 的真实 HTTP／PostgreSQL 用例扩展为一次可控判分 `503` 后的相同提交恢复：失败时必须保存 `dialoguePending` 而不能虚构最终收据；成功重试后的同 request 并发、成功响应未消费后的读取及重放均只能保留一份 `correct` 收据。随后才允许完成，并由新建服务实例和 legacy 错题入口回读同一完成事实。
- 2026-10-15 的 `bash backend/scripts/test-photo-study-postgres.sh` 正常退出；测试数据库只在临时 loopback PostgreSQL 中建立并销毁，使用真实 Nest/JWT/HTTP、Prisma 与确定性模型夹具。没有启动 `local-staging`、没有执行 `sync`，没有读取或写入生产快照。
- 此条补强 AC-04 的拍题入口故障恢复证据，但不是实际浏览器、真实模型、线上环境或人工验收；其余 AC 和最终当前 head 的默认 local-CI／正式审查仍须分别完成。

## 2c07f4d5 默认 local-CI

- 2026-10-15，`bash scripts/local-ci.sh` 对 `2c07f4d50bd9a1f451b01f6e11c3c30ec4d8be63` 按影响范围选择 `partial`，报告为 `.runtime/local-ci/20261015-161924-51719`。`repository-safety`、backend/frontend 锁定依赖、Prisma、`photo-study-migration`、`backend-student-learning` 和 `backend-build` 均通过，并为该精确 head 签发本地 CI 证明。
- `photo-study-migration` 实际执行临时 loopback PostgreSQL 的完整照片专项；通用 `backend-student-learning` 中未传专用变量的 PostgreSQL 文件显示条件跳过，不能替代前者。前端源码自 `20119ac3` 的已通过门禁后未改；本次增量只涉及拍题 PostgreSQL 回归和文档。
- 这是本地 CI 结论，不替代后续受保护 PR 审查、真实浏览器/模型、线上或人工验收。

## 758ebb8b AC-08 三入口 HTTP 限制补验

- `758ebb8b` 在既有临时 PostgreSQL/Nest/JWT 宿主中向主拍题页、拍题会话附件及错题教练附件发出真实 multipart 请求。主拍题使用 64MiB+ PNG MIME 样本，三个入口均在 10MiB 服务端上限返回 413；同一主拍题入口的截断 PNG 经实际解码返回 400。
- 每次拒绝后重新读取数据库：`photoStudyPage`、`photoStudyCoachingImage` 和 `wrongQuestion` 计数均不变，证明拒绝发生在持久化及模型调用之前。`bash backend/scripts/test-photo-study-postgres.sh` 正常退出；数据库为临时 loopback 实例，未启动 staging、未执行 `sync` 或读取生产快照。
- 该补验补足 AC-08 的服务端真实 HTTP 限制证据；原始 11MiB 图片、真实压缩后的识别质量、线上及人工验收仍未完成，不能据此扩大结论。

## 3a059377 AC-08 类型修正后的默认门禁

- `758ebb8b` 的超限 multipart 夹具在 TypeScript 的 `BlobPart` 处暴露编译类型不兼容；此问题没有运行到业务断言，原失败报告 `.runtime/local-ci/20261015-170731-15760` 保留，不能写成通过。`3a059377` 仅将测试字节切为精确的 `ArrayBuffer`，不改变任何生产代码、上限、HTTP 断言或单项超时。
- 默认 partial CI `.runtime/local-ci/20261015-200322-30228` 对精确 HEAD `3a059377de107925fd8a2499f6b5a307f8c15702` 全部通过：repository-safety、依赖安装、Prisma、真实 loopback PostgreSQL 的 photo-study-migration、backend-student-learning 与 backend-build。此前 `bash backend/scripts/test-photo-study-postgres.sh` 也正常退出；未运行全量、staging、线上或人工验收。

## 题卡失败重试与独立聊天图片的契约补修

- 独立 Spec 审查发现：题卡首次提交明确不上传聊天待发送图片，但接收后流中断时，旧 `retry` 会重新读取当前图片，因同一 requestId 的 `imageId` 改变被服务端拒绝为 409。`ff084092` 改为重试只复用原用户消息已保存的附件语义：原消息无 `imageId` 时继续不带图；原消息有已保存 `imageId` 时才复用该 id。
- Chrome 回归在同一题卡首次接收后中断的路径选择独立聊天图片，验证两次请求 requestId 相同、两次均不带 imageId、零图片上传且聊天图片仍保留。该页面用确定性 API fixture，只证明浏览器调用语义。
- `wrong-question-current-input.postgres.integration.spec.ts` 在实际 Nest/JWT/HTTP/Prisma 与临时 loopback PostgreSQL 中补读回：失败题卡用户消息确为无 imageId，而把既有独立聊天附件追加到相同 requestId 必定返回 409；同文件既有场景覆盖同请求模型失败后的成功重试。定向命令 `LOCAL_CI_TEST_FILES='["test/wrong-question-current-input.postgres.integration.spec.ts"]' LOCAL_CI_BUSINESS_MODULE=student-learning bash backend/scripts/test-with-isolated-postgres.sh --ci` 1/1 通过。真实模型、staging、线上和人工验收仍未运行。
