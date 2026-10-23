## [2026-10-23] fix | #1066 原图独立题卡与隔离验收续跑

## [2026-10-23] fix | #1083 独立审查闭环与构建环境适配

独立 Standards / Spec 审查指出仅构建失败/取消误删已有测试证明、staging 只看隐藏锁文件而漏掉缺失的 Vite 启动依赖。分别在串行监督进程保留 --build 证明，以及旧服务停止前执行 Vite CLI 和 OCR 启动依赖加载检查；增加对应失败/取消/缺文件回归。同时保持调用方 Node 22 的 PATH 优先级，避免 Homebrew Node 26 覆盖。实现 `b89024c2` 配置回归 316/316 通过，报告 `.runtime/local-ci/20261023-224410-11312/`。正式业务组件证明、复审与合并状态以 #1083 继续记录；服务器仍待连接恢复，未部署。

## [2026-10-23] release | #1083 独立分支整合当前主干，服务器启用等待连接恢复

按阿磊授权继续提交合并、升级固定入口及本机直传验证。独立 worktree 基于 main `9422ec24`，只迁入本票增量，保留主干新增的 staging 占用/来源规则、OCR/Pi 发布保护及独立 PR 审查。实测当前公开静态资源约 66 MiB，包上限调整为压缩 128 MiB / JSON 256 MiB、接收限时 5 分钟，保留有界校验。缓存新增前端所依赖的后端公开契约摘要；修复 staging 拆分后的运行节点路径作用域。config 回归通过，正式部分 CI/PR 与合并证据继续记录 #1083。现有管理员凭据认证失败后，阿磊确认服务器暂时连不上，因此保留升级和线上验证待办，不绕过受限部署账户权限。

## [2026-10-23] release | #1083 按阿磊要求改为本机直接部署，复用现有凭据（未启用）

默认本机 SSH 直传签名产物并执行固定发布程序，--via-github 才使用此前附件/Actions 方案。添加包内同版本的签名 CI 成功证明并在发送前查询最新状态；保留 main、备份、迁移与回滚。按阿磊指引查找本地配置，发现既有部署专用密钥和 CI signer.env；只读 SSH 登录成功、sudo 范围仍仅两个固定目标，服务器 Node 24.15.0，旧入口尚未支持 artifact-protocol。未读取/展示私钥内容，未修改服务器、提交或发布代码。

配置范围回归最终 137 项 Node 测试及既有 Shell/YAML 检查通过（`.runtime/local-ci/20261023-221324-75836/`）。首轮网关回归为沙箱 loopback EPERM，允许本地监听后复验通过。操作文档、架构、地图与状态同步为默认直接发布；真实升级/发布和业务验收仍待完成。关联 https://github.com/qshanx/xiangyang/issues/1083。

## [2026-10-23] release | #1083 本机签名构建包经公网 GitHub 发布（工作区实现，未启用）

按阿磊追加要求打通本机构建后的产物传输；结合在家无法连接公司内网的约束，选择 GitHub Release 附件中转，由现有 production 部署任务传到服务器，家里不持有服务器 SSH 私钥。新增隔离 checkout、仅构建/签名/准备模式、附件上传及既有工作流调度；根受限入口增加版本能力探测和有界数据接收，保留 current main 约束。独立 Ed25519 产物签名绑定 SHA/tree/目标/公开构建开关/有效期/逐文件摘要，服务器校验通过后跳过前后端编译，Linux 依赖和 Prisma、备份/迁移/回滚仍沿用原流程。既有无产物 SHA 发布兼容，坏包不自动回退编译。

配置范围检查 136 项测试及既有 Shell/YAML 检查通过，报告 `.runtime/local-ci/20261023-215842-93919/`；发现并修复 macOS 临时路径符号链接导致 CLI 未执行的问题。包括模拟公网传输和前端发布失败回滚，未执行真实 GitHub 附件上传或生产切换。操作文档、架构边界、地图与回归说明已同步；服务器入口升级和首次上线仍待授权/管理员通道。当前未提交、推送、合并、部署或关闭 Issue。追踪：https://github.com/qshanx/xiangyang/issues/1083。

## [2026-10-23] build | #1083 本地与发布构建复用（工作区实现，未发布）

新增 `local-ci.sh --build backend|frontend`，仅构建与测试证明分离；原 CI 的测试范围不变，编译阶段可复用源码、配置、锁文件、工具链、环境和产物摘要匹配的缓存。staging 校验已安装依赖/Prisma Client 后先编译再切换，避免在旧服务仍运行时重装共享依赖；空依赖目录、失败/并发/输入或产物变化拒绝成功缓存。国内发布复用前后端编译产物，前端命中额外跳过安装，保留 Linux 后端依赖、备份、迁移和回滚。操作说明及回归入口已同步至 `docs/local-ci.md`、`docs/README-dev.md`、`TESTS.md`、`REGRESSION.md`。

最终配置范围检查通过（125 项 Node 测试及既有 Shell/发布契约，报告 `.runtime/local-ci/20261023-213418-99255/`）；前后端真实本机构建与重复命中均通过，实测见 `PROJECT_STATUS.md`。首轮后端出现构建返回后入口暂缺，拒绝保存缓存；同目录另有 `npm start` 进程，未擅自停止，后续完整构建和产物校验通过。未运行全量或整套 staging 用户路径，未提交/推送/发布；既有 SHA 发布入口尚不接收本机打包产物。完整证据与限制记录在 https://github.com/qshanx/xiangyang/issues/1083。

原图五题实际收录和精确提交部分CI通过后，a428c04a的Standards通过而Spec发现空B正文会被解析器过滤、A/C却仍完整的P1。真实解析反例先红，补齐原始正文字符串/非空检查；缺正文保留知识标签并明确不完整，重复标签/超限仍提前拒绝，旧缓存参考和收录沿统一检查拒绝。永久回归覆盖五类缺损正文、整页/裁图入口、提供者调用前拒绝及隔离PostgreSQL历史ready两类缓存，不改UI或Schema。旧成功样本不替代该反例，最终版本CI、原图再验与双轴复审继续登记Issue #1066。

按阿磊要求，自行复用既有本地配置建立独立实例；远端 SSH 超时后，经 canonical hook 的显式本地快照校验入口恢复本地 staging 的只读一致性快照，未接管源实例。真实页面复现整栏混题；同一模型对实际裁图可分别定位独立小题，因此追加最多两处密集范围局部复核，坐标回到原页后才保存候选，保持单次45秒/批次10分钟及共享材料/单题/取消保护。真实原图已得到第九大题五张各有A/B/C的源题卡；独立参考另复现语言题按计算式条件误拦，补充语法、通常语境和常识依据，缺图文与不能区分答案仍拒绝。配置与后端诊断、最终精确提交的原图收录路径、部分CI和正式审查分别追加Issue #1066；诊断不签发布证明，其他题型仍保留实际未验证/需核对边界。不合并、不发布生产、不关闭总单，原图、配置和快照均不入Git。

固定版本复验发现局部仍可按栏目合并，后续把两次总预算优先给仍密集的子范围，避免预算先花在无关下一块。默认CI因新增快照测试未分类在规划阶段退出2，未执行全量；精确纳入config并保留相邻未知文件阻断，规划器35/35与分题服务25/25最小诊断通过。最终默认部分CI、原图收录与正式复审仍按精确版本在Issue记录。

## [2026-10-15] fix | #1055 换题缺题也进入一次协议修复

主线继承的start-only校验遗漏replace_without_assessment，合法explain/null会绕过repair，在owner最终保存前503；原题与pending保留，既非允许讨论/停止，也不解释此前8次HTTP201安全回退。e9精确CI、真实页面与正式双轴均通过后由窄查发现，旧审查不为本补丁背书。先以provider/owner永久用例复现，再将换题ask/完整question/assessment=null要求接入既有一次repair和安全讨论，保留owner兜底及调用预算；后端组件诊断红为800pass/4目标fail/19环境skip，绿为804pass/0fail/19环境skip，构建通过，四个同例确已收集；报告231418-4108与231759-15192均不签发布证明。最终版本CI/页面/复审/PR与生成稳定性限制继续登记Issue #1055，未发布生产或关闭需求。

## [2026-10-15] fix | #1055 旧版作答来源缺字段升级兼容

bcd10e0c 精确部分CI通过、真实模型完整页面33检查点/20布局通过后，正式Standards通过而Spec发现旧版卡内intent无来源字段被误判为公共框，初次加载可清掉独立草稿。自有合成会话的真实staging/HTTP加旧本地intent可靠复现草稿变空；最小三态修复后同例dirty诊断保留草稿，不能替代新干净提交验收。保持true卡内/false公共/缺字段未知，持久恢复显式false，暂停只标明确公共来源，未知安全讨论恢复卡内答案。追加永久跨版本回归，诊断frontend-student-learning通过：310单测、340浏览器零失败/跳过及构建，四个新增浏览器用例确已收集；报告20261015-223526-494不签发布证明。最终版本CI、实际页面、双轴复审及PR更新继续登记Issue #1055；历史失败保留，未部署生产或关闭需求。

## [2026-10-15] fix | #1055 整合 #1066 共享题卡与恢复

231b6b1c Standards/Spec均通过后main推进到bf64523b，最终门禁拒绝旧基线。先在Issue记录范围，再逐块整合共享题卡/异步图片与身份/三阶段主动完成，保留#1055随机默认与评估requestId恢复；默认填空校验明确questionType，未评估安全讨论草稿不按消息消费清除，清空题卡用空键防历史draft复活。公开投影、完整性编码、图片与来源边界统一，双方测试/历史保留。首轮后端诊断PG换题夹具缺明确类型失败，保留原日志，按该用例开放题意图显式请求；未放宽业务断言。最终合并提交CI、真实页面及再次双审需重新记录Issue，不复用231b旧证据，不部署生产或关闭需求。

## [2026-10-15] fix | #1055 同步待补答题卡清除已提交旧值

正式Standards/Spec双审在832765a5上发现unclear恢复遗漏，首轮通过CI未被当作复审通过。已让正常完成与409同步共用按题清理；最终测试覆盖闭合/待补答及两种来源，刷新后再实际提交公共框新补答。旧行为5例中目标断言失败（8未清空），修复5/5通过，且排除busy禁用造成的等待竞态。对应TEST-PHOTO-CARD-RECOVERY-001，失败回执和新红绿证据保留于 `docs/acceptance/issue1055/conflict-recovery.md`；后续最终提交CI、复审及PR更新记录在Issue #1055。未合并、部署或关闭Issue。

## [2026-10-15] fix | #1055 冲突同步保留独立聊天草稿

独立复审发现题卡提交响应丢失、重试409后同步进度会清空未发送的聊天草稿；已补齐恢复分支的 preserveComposer 判断，并将来源不同的两个配对浏览器用例加入既有固定题卡回归。旧行为目标断言失败、最小修复3/3通过，公共输入作答清理与刷新恢复同时受保护。同步 main 时保留双方日志及 #1055/#984 CI证据规则。对应 `TEST-PHOTO-CARD-RECOVERY-001`，受控复现和限制见 `docs/acceptance/issue1055/conflict-recovery.md`；最终代码树的部分CI、复审和PR更新状态追加Issue #1055。未合并或部署。

## [2026-10-13] feat | #1066 八分支错题学习体验集成

按阿磊授权，以main 869481fc为基线在独立工作区集成学科、归档、四种题卡、生成/提交恢复、完成本题、结构化讲解、按需分步地图与图片优化八个分支。既有拍题步骤、课程五步和正式学习事实保持；完成仅表示本题流程结束，须有真实正确作答收据。业务代码dc35605b默认自动部分CI（backend、coach-prompts、config、frontend）通过，核心浏览器324/324、无跳过；分支专项、历史失败和真实边界见 `docs/acceptance/2026-10-13-issue1066-learning-experience.md`。PR审查及主分支合并版本以#1066后续记录为准。用户约160KB试卷副本已私有保留并验证完整解码；原始11MB及三上不规则题未提供，不把合成测试当作原图验收；真实模型教学质量另验。不部署、不自动关闭Issue。

后续独立审查未通过，相关CI失败及取消全部保留；最小补修手机归档命中、44px主题控件、完整验证合同、一次坏协议安全讨论回退及IndexedDB大附件同字节/身份隔离/缺失失败关闭。授权local-staging隔离联调补齐实际桌面归档、五类作答/理由、真实语音服务、完成返回与长图地图刷新；原整页识别、模型错判和缺原样本限制不覆盖。实际提交首次503暴露当次0→1正确后的下一题规则漏过有界校验，复用原进度函数补投影；普通聊天内部题卡标记仅在显示层隐藏、保留只读题干和原历史身份。各最小红绿证据与最终固定提交门禁随后记入#1066，旧通过不证明收尾版本；未部署或关闭需求。

16ef门禁仍未通过：浏览器整组720秒超时、两条间歇等待失败保留，未增加超时或豁免；正式Standards两轮容量失败，Spec指出题型矛盾与普通错题附件刷新丢失两条P1。actual validator红矩阵后最小校验映射及精确修复提示；普通错题复用已有prepared Blob/身份owner，以`:intent`隔离旧`:pending`并先保存imageId action再释放字节，七种故障恢复边界通过。仅有界补浏览器失败诊断，压力长尾未定因；后续正式CI与模型审查分开运行，不把定向绿测当最终门禁。完整证据、未验证项与最终版本继续记入#1066。

## [2026-10-13] docs | #1067 核对 55 条历史引用并修复误导入口

逐项区分 39 条行号格式误报、15 条真实链接问题和 1 条含真实缺登记/编号误判的测试索引告警。当前产品导航改用本工作树链接；历史审计引用固定到首次归档版本，保留原行号和未提交快照限制；缺失 PRD/基线、研究及废止 ADR 明示来源状态，不补造原件或恢复旧规则。Intervention 测试引用补接已有历史证据，不宣称本轮业务复验。首次默认 CI 因 TESTS.md 未登记而规划阻断，定向复现后仅补该文件的精确分流与回归，31/31 通过，未知文件仍阻断。范围及验证合同见[引用修复 Spec](docs/specs/2026-10-13-historical-reference-repair.md)；实际 config CI、独立审查与 PR 状态留在 Issue #1067。仅独立工作树文档及必要 CI 分流改动，未部署，未覆盖其他任务。

## [2026-10-10] fix | #984 学生来源读取复用正式版本目录

生产新版 PDF 首问/续问已验证来源一致，但学生文件接口因缺少显式学习来源根返回503。读取器未配置显式学习根时复用既有版本源根；显式优先及原有文件/权限校验不变。候选待部分CI、独立审查、发布及同版原书文件复验。

## [2026-10-09] fix | #984 九上数学新学习统一当前 PDF

阿磊选择新版 PDF 后，仅修复既有学生入口依赖的知识库衍生状态与本册每轮 RAG 来源范围；正式 ready 回执重放不再覆盖课程或教师记录，新导入仍执行原预检及事务同步。真实隔离 PostgreSQL 验证重复修复、故障回滚、身份冲突与被替代回执拒绝，并逐行保持版本/产物/课程绑定/教师问题记录；同库实际首问/续问各5条检索均为 Doc519/version18，旧 Markdown 读取0。证据见 `docs/acceptance/issue984-current-pdf-coach.md`。候选未发布；独立审查与部分CI、生产回执重放及真实模型待执行，生产浏览器受政策限制未验收。

## [2026-10-09] test | #984 补齐原子写入专项证据

独立审查要求快照内脱敏原始输出及明确验证合同，已保留默认预算失败/首次skip/补测结果；补证轮进一步指出旧reclaim测试没有实际旧token写入，原通过标题不能当作该行为证据。现以最新stateVersion配旧token实际writeArtifacts并验证409、receipt/version不变、零产物和null pointer；fff17851真实PG33/33零跳过封存。仅增加测试与证据，服务仍为5b11的一行有限超时修复。原审查和日志格式失败保留；发布/生产续跑尚未完成。

## [2026-10-09] fix | #1055 拍题来源错题补齐选择/填写题卡

定位截图入口为 PhotoSessionCoach：`2151874b` 恢复原拍题 owner 时该入口没有题卡内填写组件，既有测试只在公共聊天框作答。补齐按题草稿、填写/选择提交与重载，保留普通聊天草稿、语音框作答、补答和旧 owner；新题默认随机建议单选/填空，明确需求与独立检验优先。原误解产生的强制单选补丁已撤回，未进入本次实现。专项真实 Vue/Nest/PostgreSQL（模型夹具）通过，后端练习回归61/61、十组宽度/主题浏览器专项通过。证据及边界见 `docs/specs/2026-10-09-photo-practice-cards.md`，CI/独立审查状态追加 Issue #1055。未合并或部署，真实模型质量与线上验收未完成。

## [2026-10-09] fix | #984 以完整页码项保留来源后的短公式

1ff2b559 Standards通过、Spec发现来源清洗会误删x和运算符，将短公式误当纯页码；未重复跑后端CI。改为完整页码项/列表匹配，不全局删除变量或数学符号。定向39/39，带来源的x≠0/x=1/x²/1/2/0.5在导入、版本正文、绑定读取均有效；纯页码列表/范围/Roman页号仍拒绝，子Agent窄审无阻断。冻结包仍597RAG块/70chunks和30节/82候选主题，零sourceOnly泄漏与页错配；独立审查通过后执行一次最终默认后端门禁。已找到独立验收浏览器，但新会话未登录，生产上传及真实AI验收仍待执行。

## [2026-10-09] fix | #984 保留带来源字段的真实数学正文

5dd2be5f Standards通过、Spec发现来源字段前缀误伤真实讲解，发布停止且未重复跑后端CI。收窄到完整纯来源值，保留“来源：PDF第9页，三角形内角和为180°”等实际讲解；纯标题、纯页码、状态和机器引用仍拒绝。子Agent确认来源误伤关闭，并发现普通括号包标题缺口，亦已修正。定向39/39，导入、版本正文及绑定读取均验证；冻结包复验仍597RAG块/70chunks和30节/82候选主题，零sourceOnly泄漏、页错配和可评分题。审查通过后执行最终默认后端部分门禁；未生产上传或实际AI验收。

## [2026-10-09] fix | #984 中文序号标题不能充当正文

41fc9a08 Standards通过，Spec发现中文序号标题仍可冒充正文，发布停止，未重复跑后端CI。补齐中文大小写/括号/圈号/罗马序号及标题外层方括号；子Agent发现的无冒号来源范围亦统一拒绝。只作正文判定，不改原文。定向39/39，短数值/公式/中文数值/罗马短式和实际讲解仍有效；已哈希中文序号标题实际同步零写入、旧完整描述保持。冻结包再次编译仍597RAG块/70chunks和30节/82候选主题，历史失败保留。需求审查通过后再执行最终默认后端部分门禁；未生产上传或完成实际AI验收。

## [2026-10-09] fix | #984 统一识别纯来源页码列表

c02395cf Standards通过，Spec发现重复第/页标签列表可被误当正文，发布停止且未重复跑后端门禁。改为判断来源标签、数字、连接词和分隔符是否构成纯页码说明，列表/范围/重复PDF标签统一拒绝，真实数学讲解仍保留。定向39/39；哈希页码列表草稿的实际同步零写入，旧完整描述保持，冻结包再编译仍597RAG块/70chunks和30节/82候选主题。历史失败留证；独立审查通过后才执行一次最终默认后端门禁。未生产上传或完成实际AI验收。

## [2026-10-09] fix | #984 纯来源说明不能充当教材正文

15dd77ac后端部分CI和Standards通过，Spec发现标题加纯PDF页码会被误当正文，发布停止。统一来源说明判定，排除页码（空格/括号/范围）、版本/文件/栏目/状态字段和原书导航标签；带来源页码的真实讲解仍保留，短公式和数值不误伤。定向38/38，已哈希页码/版本草稿的实际同步零写入、旧完整描述保持，冻结清单再编译仍597RAG块/70chunks及30节/82候选主题。失败及实际证据留存；本轮先做独立需求审查，稳定后执行一次精确提交默认后端门禁。未生产上传或完成实际AI验收。

## [2026-10-08] fix | #984 按Markdown结构拒绝标题正文降级

62ecbf44后端部分CI和Standards通过，Spec发现Setext下划线仍会被误当正文。改为使用与页面同版本markdown-it结构解析：排除标题、分隔线和纯图片，再检查实际sectionCode/点名/栏目占位；后端锁定依赖由npm生成，前端、数据库和评分路径不变。子Agent窄审发现纯小数可能被编号归一化剥空，已保留0.5/1.2/0.5x并保证实际编码无空格标题拒绝；中间37/38失败保留，最终定向38/38，Setext及编码标题实际同步零写入、旧正文保持，普通短公式/标题后正文/数学代码块有效。冻结内容包复验仍597RAG块/70chunks和全部30节/82候选主题，依赖哈希一并留证，历史失败保留。最终部分CI/审查/发布和生产验收待执行。

## [2026-10-08] fix | #984 使用实际复习/实践小节编码拒绝标题占位

f909f409后端部分CI与Standards通过，Spec发现非纯数字sectionCode（如1-review）仍可把标题当正文。比较集合改为实际小节编码+标题的精确归一化形式，覆盖回顾/综合实践/总复习且不按前缀拒绝真实讲解。定向38/38；实际哈希草稿同步在4种编码下零写入并保留旧正文，子Agent独立只读复核无阻断问题。冻结清单未变，再编译仍597RAG块/70chunks；失败和新证据归档。后端精确提交门禁及正式审查仍待执行，生产未上传或验收。

## [2026-10-08] fix | #984 拒绝格式化标题正文降级

18a065d后端部分CI及Standards通过，Spec发现“1-1 小节标题”可被声明为explanation并覆盖旧完整正文。入口、版本正文生成与绑定读取共用逐点支撑检查，拒绝编号/Markdown/全角标题、点名/栏目和来源占位，保留短公式及真实定义。定向37/37，包括实际读取哈希标题草稿后零写入、旧完整正文保持不变。冻结教材包未改写，再编译仍597RAG块/70chunks/零sourceOnly泄漏与页错配。原失败保留；最终精确提交门禁、独立审查及生产上传/AI验收仍待执行。

## [2026-10-08] fix | #984 结构语义正文不得按原始图注排除

6470295全部backend/config/frontend部分CI通过，Standards通过；Spec发现短定义以图号起始会被原OCR图注规则静默过滤，停止发布。明确结构语义角色优先原始启发式，并检查全部声明支撑块实际进入chunk，否则拒绝编译。新增定义/短公式/原始图注/sourceOnly与丢支撑块反例，定向70/70通过。冻结完整包未改写，重编译全部597规范块进入RAG、70chunks，恢复先前8块漏检，来源页错配及sourceOnly泄漏仍为0，候选题不可评分。旧失败和589块历史证据保留；最终后端门禁、审查、发布和生产验收仍待执行。

## [2026-10-08] fix | #984 发布审查闭环：版本内公开读取与跨页引用

8c3c59a 的 backend/frontend 部分 CI 全部通过，但独立 Standards/Spec 审查发现结构读取错误依赖已清理清单、跨页正文来源集合丢失及五宽合成截图不可读取，停止发布。仅版本内结构改为校验当前同版不可变 PDF，原七/八侧车双源校验保留；导入、Blockify、Compiler、引用保留实际贡献页集合。公开详情/原书/缺失损坏旧版本2/2、来源链路34/34通过；冻结完整包 e4746dc 再编译589RAG块/70chunks/零sourceOnly泄漏与页集合错配。新增五张合成截图，不含真实教材；将这五个精确证据路径加入既有文档分类，配置检查随默认门禁运行。最终新提交证明、独立审查、生产上传与AI同版本引用仍待执行。

## [2026-10-08] fix | #984 完整教材正文复验与发布夹具路径

逐节验收发现137块候选的中后册仍是摘要，停止上传该历史包。根Agent与第二/三章分工直接读取原PDF，补30小节完整栏目/定义/例题原解/逐题练习/原图引用；最终私有包46.8MB、57,290字、597正文块/589RAG块/70chunks/82候选主题/499原题例题活动候选/32原解/156图，两次真实纯编译通过，仍待人工复核。旧包不作为全文验收，原件不进Git。

7cb5b850的backend/frontend部分CI：后端2811通过/66环境跳过及独立PG38/38，前端664通过/352环境跳过、构建/RAG通过；浏览器301/311，10项同一图片发送超时阻断证明。相关页面/会话/测试与origin/main逐字相同，最小复现发现new URL().pathname把中文空格路径编码后交给Chrome，FileReader无法读文件。只修测试fileURLToPath转换，实际10/10失败尺寸用例通过；不改拍题业务源码，不跳过用例。失败及源码身份留证，最终部分CI/审查/发布待精确提交记录。生产浏览器仍无可控窗口，尚未上传或截图，Issue保持开放。

## [2026-10-08] fix | #984 九上数学结构正文发布前审查修复

0e0877dd 的 backend 部分 CI 已通过（2807通过、66环境跳过；独立PG38/38），正式发布审查发现旧格式新导入可把完整正文退回占位、重叠/拆分切片的贡献块映射错误及结构页面误标未入库，因此停止发布。新导入强制完整数学结构、同步缺正文失败关闭；切片保留实际字符跨度并过滤伪造映射；结构页显示待复核可调用并将物理页改为 PDF 页。定向48/48、真实隔离PG同步/回滚/续跑1/1和 Vue 五宽结构交互1/1通过，原始输出与身份证据入验收目录。私有内容包依据原书修正反比例/二次幂及2-2例题练习，30小节继续待人工复核。最终部分CI、审查、部署、生产上传及实际AI引用仍按精确版本留证，本记录不表示生产已完成。

## [2026-10-08] fix | #984 九上数学来源占位补充版本内结构正文

生产手机页暴露九上数学仍只有来源页码占位。沿用既有 verified-import 与教师结构视图，增加固定原书 30 小节可选结构清单；正文与图文关系写入同一版本 contents，原页保留对照但不进 RAG，chunk 教材键由实际贡献块派生。当前绑定版本提供教师结构 source refs，课程同步只替换旧占位或未被编辑的生成正文，保护教师复核/题目/子知识点。私有教材与图片不进 Git，练习仍不可评分。首次 backend 部分 CI（eaab6166）2805通过/1失败/66跳过，数据库 JSONB 字段重排使草稿哈希失效，未签发证明。改用对象键 canonical 排序并保留数组教材顺序，结构专项4/4、真实隔离 PG 同步/回滚/续跑专项1/1通过。实际私有教材纯编译及后续部分 CI、审查、发布和生产正文/原书/AI 验收按精确版本记入 Issue #984；此记录不表示生产已修复。

## [2026-10-08] fix | #1044 教材 Agent 阅读与审查复用

教材 Skill 默认由 Agent 直接阅读原 PDF 页面，先建立逐册结构规则，再按章节分工并保存阅读日志、完整正文及知识实体/图文/题目关系；结构随实际教材调整，默认不运行 OCR。主 Agent 汇总与按哈希续跑，可调用、人工核准、可评分分别记录。发布入口在长审查和推送前预检现有签发环境；相同仓库/代码树/main/需求/策略/运行配置的最新通过审查可在24小时内复用，损坏、过期或失败均重审。合成密钥、CLI和Git夹具验证边界，最终默认config CI结果另记Issue；没有执行实际教材识别、入库、提交、合并或部署。

阿磊随后授权提交与本地/远端PR合并。be383e7f的config249/249通过，但正式审查发现合法空JSON身份回退、最终verify可接受被最新失败/中断否定的旧回执，入口已阻断且未推送。新增反例稳定复现最终verify缺陷（2例中1失败），修复后2/2通过；补完整身份与原始材料一致性检查，并在最终verify核对最新有效回执。新提交的config与正式重审以Issue实际证据为准，既有失败保留，不部署或代填人工验收。

22d0bb14重审两轴及AC-01..06通过，config249/249与原始日志已入Issue，PR#1045已创建。合并入口的gh文本输出附加换行导致正文从末尾1个换行变为2个，误触发重复审查；中断该轮并保留记录。合并改为读取JSON并原样写出body，两个读取位置一致，回归覆盖无末尾换行、1/2换行、CRLF及中文引号，同时保留真实正文变化阻断。最终新head验证与合并结果继续以Issue实录为准。

## [2026-10-08] docs | #1038 同步非 Flash 持久参考回落的架构说明

PR #1041 合并门禁发现 ARCHITECTURE.md 仍将其他既有模型统一描述为完整识别路径；按已实现代码与 Spec 补明：V2 题卡缺答案或解析时也使用同一持久参考任务，答案解析齐全才保留完整结果路径，V1 原兼容保持。只修改架构说明并追加本记录，业务源码、前端交互和验收范围均未变。此前审核连接失败与超时保留；本次文档 CI、重新审查及合并结果按精确版本记入 Issue #1038，不把未完成的门禁写成通过。

## [2026-10-08] fix | #1038 PR 后复核保护既定前端交互

PR #1041 创建后，阿磊再次强调保护前端交互。按此前批准的题面先出、后台参考及原加载等待时序复核，保留原页面、按钮文案/位置、核对与编辑规则、导航、四步学习和录音行为；不把必要状态接线称为前端源码零改动。撤回无关的管理页统计标签，Tokens.vue 与 PR 基线逐字节一致；学生端源码本轮未追加变化。Standards/Spec 两轴只读审查未发现其余明确缺陷。当前提交的自动部分 CI、独立重审和 PR 更新按精确版本追加到 Issue #1038；既有模型及浏览器证据保留原版本，不冒称本轮重跑，未合并或部署。

## [2026-10-08] fix | #1038 非 Flash 空解析回落补全

第二轮独立审查 Standards 通过，Spec 指出非 Flash 原识题协议固定空解析，却直接 ready 且没有参考任务，V2 学习无法继续。保留原模型、提示词、参数和完整参考门槛；source 入口缺答案或解析时复用持久任务，V2 编辑后重识别亦独立补全空解析，V1 原兼容保持。源题缺解析反例先红后绿7/7；真实PG补crop/page→核对→等待同一参考→学习/收录回读，专项11/11。编辑仅改subject/userAnswer的同源反例先4/5（V2失败）后5/5通过；默认后端模块CI与再次独立审查按精确版本留证。原DeepSeek真实模型A～F、前端ff44五宽双主题及语音记录保留其原版本，不冒称新补丁已实跑GLM或线上验收。38150默认后端模块CI的696例通过、16环境跳过且构建通过；历史PG夹具因新识别已补全解析而出现201/400预期差异，该失败未签发证明。仅调整历史测试，先断言新识别解析非空，再显式种入升级前空参考并保留新请求400及历史地图/草稿/错误参考断言，review次数按阶段增量；唯一隔离PG用例1/1通过。首次定向命令缺Prisma运行引擎的环境失败亦保留，固定引擎环境定向PG亦1/1。测试修复提交2bd19a9e的默认后端模块CI `.runtime/local-ci/20261008-004850-54870` 全部通过：PG36/36零跳过、后端696通过/16环境跳过、构建通过；生产源码保持38150，前端继续继承ff44的276/276和Chrome264/264。完整失败及通过原件归档至 `docs/acceptance/photo-study-latency/source-first-fallback-20261008-evidence.md`。随后仅文档归档，独立重审和PR结果记Issue #1038；尚未创建、合并或部署本PR。

# PROJECT_LOG.md —— 只追加变更历史

## [2026-10-13] governance | #1067 将模块入口与规格替代关系整理至最新主干

按阿磊本轮明确要求，以核验的 main `869481fc5c4c03857c627303de98cd0083c41ca6` 建立独立文档工作树，保留源共享目录及其他任务的在制改动。合入此前错题本、课程五步与 AI 教练模块入口，根 AGENTS/CLAUDE/MAP 保留主干已有 UI、双端验收、CI 和独立 PR 审查规则并补按主题读取；产品入口区分历史整体草案、当前确认条款与缺失资料。旧上传/单题/四步/三模式/连续答对规格注明后续来源及局部替代；课程保留理解证据与第五步反思，错题辅导按 #1066 的正确变式前置收尾。词汇沿主干当前 owner，不据旧计划重建；#1066 已确认规格作为入口依赖整理，实施选择及验收继续查其任务记录。验收合同见 `docs/specs/2026-10-13-agent-documentation-sync.md`，实际验证与 PR 状态追加 Issue；本次不改业务代码或部署。

2026-10-13 验证补充：主干 CI 分类器未登记根 CLAUDE.md、CONTEXT.md，将本轮已知文档改动判为未知范围并阻断。已有分类测试先稳定复现 full ≠ docs，随后只登记这两个精确文件，保留未知根文件及业务/配置混合变更门禁；此为本轮文档交付的必要 CI 修正，未改其他工作树的同名脚本。

2026-10-13 独立审查补充：首轮审查发现源工作区手机/桌面分流描述不适用于最新主干。按 router、PhotoStudyEntry 与 PhotoStudy 实际接线更正为统一组件响应视口，并分别登记拍题 session 学习与错题 ID 辅导，避免修改未挂载的 DesktopPhotoStudy。补回仍由项目手册/脚本执行的隔离联调与教材 Skill 读取路标；没有更改页面或服务。最终检查及审查证据随 PR 原始材料提交，不以单句通过摘要替代报告与文件指纹。

## [2026-10-07] feat | #1038 拍题完整题面先显示与持久参考任务

从 main `24b0b945` 建独立集成分支，接入 V2 单页/候选 source_ready 与数据库参考任务，原页面、核对、按钮和完整答案解析收录门槛保持。任务继承原45秒截止和批次10分钟预算；通过代次/租约拒绝旧结果，后台不增加用户编辑revision。题干/区域/拆合/放弃取消旧任务，作答/学科修改保留同一求解。真实PG补测了教学/解答与放弃、教学与编辑交错，修正候选→批次的锁顺序及JSONB键顺序指纹；无Flash多选答案归一化与V2解析缺失教学门槛另加契约回归。

后端定向46/46、PG专项10/10、CI规划48/48与前端构建通过；后续最终正式源码模型/浏览器、默认模块CI与独立PR审查结果记入本票证据及Issue，不以这些局部结果替代。门禁只对精确的PhotoReferenceService DI注册、统计标签与新增PG测试入口差异映射学生学习模块，任何其他共享入口变更仍走原较大范围；配置回归同时运行。无数据库迁移、生产部署或Issue自动关闭。回滚需先停止新任务并处理在途source_ready，旧客户端/旧后端不可直接接手。

- 正式生产源码验收 v12：70d3f5bd 主轮23条路径中的22条学习通过；收录业务已成功，但测试错误读取公共题目 analysis 作为 canonical 解析，另一次重载又触发驱动未处理的 beforeunload。两次失败保留，修正驱动后完整收录/保存/刷新通过。6696eeef 两处前端恢复修复在真实模型路径增量3/3通过；两处修复另有旧版红测0/2→新版完整浏览器10/10。真实模型总计90次调用、所有保存答案与讲解全文复核正确；合成身份不代表正式 JWT/真实学生验收，固定 ASR 与真实 ASR 分开。完整版本、延迟、失败、哈希及限制见 `docs/acceptance/photo-study-latency/source-first-production-20261007.md`。
- 首次最终模块CI `.runtime/local-ci/20261007-220625-90670` 的旧 PostgreSQL 夹具用缺解析题卡创建新 V2 会话，被新完整参考门槛正确拒绝；该轮保留失败且停止，不签发成功证明。修复只调整测试：明确断言新请求400、零会话，并用历史持久会话构造验证旧地图/草稿保留及错误参考失效。隔离真实PG最小复测1/1通过；V2缺解析拒绝/V1兼容/选项答案归一化合同3/3通过。正式默认模块CI及独立PR审查以Issue #1038后续实际记录为准。
- ca618f56 默认学生学习/配置部分CI通过：PG35/35、后端693通过/16环境跳过、前端276/276、配置247/247、Chrome260/260零跳过和双端构建通过。首次独立Standards/Spec审查仍未通过：原始证据在快照外，且普通pending题目尚不能点击收录等待。保留原始结论于 `docs/acceptance/photo-study-latency/source-first-independent-review-20261007.md`；原CI全文及20张五宽双主题原图、v12四轮全部模型正文/PG回读/源码freeze与10张合成原图现已纳入同目录。
- 按AC-24放行完整题面且参考pending/running时的原收录按钮，沿既有核对与loading等待同任务，最终入库仍由后端完整参考门槛保护；失败/取消/无任务未编辑题保持拒绝。旧构建新增3例均红，修复后专项14/14、类型检查与构建通过。实际PG新增选项内容、顺序与两题合并的旧结果拦截，完整专项10/10通过。修复后的正式模型增量、最终模块CI及重审仍须按精确新版本补齐，不能沿用ca618f56冒称已完成。
- 4938b547默认模块CI的PG35/35、后端693通过/16环境跳过、前端276/276及构建通过，Chrome为263/264：旧second-incomplete夹具在原图未加载时提前滚动，图片加载后按钮由553.77px移到767.45px，被775px起的固定底栏遮挡，尚未发生编辑或收录。受控延迟原图稳定复现同一超时；仅让测试先等原图complete/naturalWidth，再执行原滚动、命中和8秒超时断言。受控回归1/1、三分支3/3及source-first14/14通过，生产源码未改；失败记录保留，正式CI需重跑。4938真实模型两宽立即学习/收录四路径均通过且入口reference仍running，但runner清理退出143另记为未定因，不能写成命令退出0。
- ff44ef09默认部分CI实际全部通过：PG35/35、后端693通过/16环境跳过、前端276/276、Chrome264/264零跳过、前后端构建通过，config沿用源码未变的ca618f56配置247/247覆盖。该提交生产源码仍为4938，随后仅追加证据文档。27份原始CI/失败/定向回归材料与20张本轮五宽双主题原图按字节核验入库，见 `docs/acceptance/photo-study-latency/source-first-production-ci-ff44ef09-evidence.md`。
- 4938真实模型最终F轮 `2026-10-07T15-40-51Z-browser` 两宽立即学习/收录4/4，命令自然exit0；四个action入口均reference running，10次模型、完整数学、源题/教练/收录PG正文及刷新、2280源码冻结全部核验通过。E轮4/4页面但exit143仍保留，记“重测通过、原悬留未定因”，不冒称已修未知原因。E/F完整原文与分母见 `source-first-production-20261007-pending-evidence.md`；新旧轮次不混算三成提速。正式独立重审与PR结果继续记入Issue #1038，尚未合并或部署。

## [2026-10-07] fix | #1035 错题本完成路径不等待模型统计

识别、识别流和学习地图流的直接统计 INSERT 改为既有 best-effort 异步提交，保留模型结果校验、业务保存、重试和脱敏规则。统计悬挂复现先红（6 项中 2 失败），修复后四文件 54/54 通过，覆盖原模型错误身份及统计 rejection；固定模型样本不代表线上速度。最终提交与默认部分 CI 证据另记 Issue；未改模型、UI、数据库或部署生产。

## [2026-10-05] chore | #938 / PR #1020 整合最新验算规则与报告同源实现

同步已合入 #1018 的 main `bce5b137`。报告 UTC 查询两侧仅排版不同，保留主干同源实现；测试保留 UTC/上海/加德满都、日界、已读版本、同时间分页及主干真实 publish/家长路径并集。变更日志全部追加保留；错题来源绑定、共享反馈、有界修复与主干验算规则逐项整合，不改变题卡/阶段/计数协议。最小回归、默认自动部分 CI 与语音保护补验以最终提交记录在 Issue；真实模型反例未验收时仍 Draft，不调用生产模型、不部署或关闭父需求。

## [2026-10-05] chore | #1012 / PR #1018 同步最新主干并保留两组配置门禁

同步 main `2aa6d184`（含 #944/#954/#989/#1015）。日志并行追加全部保留；配置 CI 同时保留教材部署验收回归与本 PR 独立审查、环境租约、使用复盘及教学回放回归，规划器两侧条目均保留。其余业务代码自动合并未出现冲突；实际整合版本的默认自动部分 CI、精确提交与未检查范围另记 Issue。未认领或重启他人验收环境、安装原生 hook、部署或代填人工验收。

## [2026-10-05] fix | #1012 / PR #1018 主线状态检查与审查测试依赖兼容

主线同步保留环境租约与完整 provenance/数据库/HTTP 状态检查；任何租约或来源失败仍汇报所有组件，并保持失败退出。相应状态/租约/独立审查/使用分析定向回归 63/63 通过。后端 offline eval 调用真实前端题卡解析器，干净工作树曾因未安装 markdown-it 失败；本地 CI 按实际选中的回归补安装锁定的前端依赖，不扩大未改前端的测试范围。业务定向 64 项及独立 eval 1 项通过，backend 构建通过。正式部分 CI 单独记录；未安装全局 hook、认领/重启环境、部署或代替教师验收。
## [2026-10-05] chore | #1009 / PR #1015 同步已合入教材修复的最新主干

同步 main `f8e8d76f`（含 #944/#954/#989），只解决日志并行追加冲突并保留全部记录，telemetry 埋点、前端计时及数据库迁移相对已测 `9f18cd6a` 未改动。使用默认自动规划重新核验整合版本的实际组件，正式证明与未检查范围记录在 Issue #1009；未执行生产迁移、部署或修改现有本地运行环境。

## [2026-10-04] fix | #1009 / PR #1015 主线同步与耗时数据库回归补齐

同步主线时保留 telemetry 与课时动画两条迁移。独立 PostgreSQL 入口此前未配置 AI_METRICS_TEST_DATABASE_URL，导致三项统计测试全部跳过；启用后复现缺少 telemetry 表，现改为执行实际统计表、索引和 telemetry 迁移，避免把跨 schema 表压平到 public。临时数据库回归 3/3、客户端与普通/配置教练定向 29/29、前端耗时与超时 20/20，以及前后端构建通过。正式部分 CI 与实际浏览器验证单独记录；未部署、未改变现有本地运行环境。

## [2026-10-05] fix | #1033 / PR #989 公共解析与检索分块保留数学事实

同步 main `a85c16bb`，仅变更日志追加冲突并保留 #944/#954/#989 全部记录。合并前补测公共 parseDocument，复现 11 个数值漏删反例；删除无来源标签的数字、算式、金额及泛化页码清理，保留明确元数据标签。真实 Blockify 又复现 3 个 Chunk 丢失反例及 3 项自身中文数值上下文反例；不从数列、百分比或年份形态推断图表噪声，同页中文上下文（含段落自身）中的数字段落不因短长度或数字密度排除。新增完整公共路径专项 20/20、相关回归 115/115 与类型检查通过；纯数值孤页保留原 content/block，不改变最小 Chunk 策略。后续正式部分 CI 与精确提交证据记录在 Issue #1033；未改 OCR 引擎、回填教材或部署。

## [2026-10-04] fix | #1033 / PR #989 章节检索保留真实数字并核对章内范围

移除无来源依据的 OCR 数值清洗与泛化数字噪音筛选，保留教材数量、小数、比例及纯算式；点分节号只在明确章节语境且目录确认后聚焦。同页已明确属于其他小节的块不再串入，无法定位章标题的书头回退明确显示未定位。主线固定版本目录/正文 reader 保留。修复前主要反例 10 项中 3 项失败，两个章内边界另行复现失败；最终相关 RAG/解析回归 90/90、类型检查和差异检查通过。正式部分 CI 单独记录；未运行真实教材 OCR/重建、模型或学生验收。

## [2026-10-05] fix | #951 / PR #954 部署验收核对实际教材版本与字节哈希

门禁从实际返回的 raw/student/sourceAccess 来源读取版本与哈希；缺失、旧版本、错误哈希或引用/PDF不一致均失败关闭，不从预期配置回填。教师原书响应核对实际 X-Document-Version-Ref 及完整字节 SHA256。报告明确 expectedCodeSha 与 observedCodeSha，无可信运行版本读侧时部署代码维度 NOT_VERIFIED，不能 API_VERIFIED。新增反例 26/26、原质量 runner 14/14 通过，backend Prisma 生成与构建通过。学生来源接口当前缺不可反推的 versionRef，实际执行会如实失败；正式部分 CI 另记，未调用真实教材部署验收或操作生产。

## [2026-10-05] fix | #937 / PR #944 候选正文导入保留人工修订

重复导入只填补无正文或已知目录占位的单个课时占位点，已有正文、人工复核、细分或多知识点保留并报告；CAS 防止并发人工修改被覆盖，正文和来源哈希审计同事务，失败全部回滚。候选知识库 disabled、课程 draft 保持不变。旧脚本覆盖人工正文的反例已复现，新脚本相关回归 7/7 通过。登记教材脚本 CI 范围并统一选择 grade*-review 回归，避免分类到模块却漏跑相应测试；路由回归通过。正式部分 CI 单独记录，未执行真实教材导入、人工验收或部署。

## [2026-09-17] fix | #474 AI 教练局部行为修复（本地未提交）

按 #474 2026-09-17 执行评论，仅处理技术失败成功化、普通聊天隐式配置路由、配置教练取消传递、历史原话和默认日志/学生响应脱敏；未重做旧架构清单、未改数据库或生产配置。模型、检索或空正文的技术失败不再伪装为助手成功消息或学习回答事实；普通选库聊天无已固定指令版本时维持轻量上下文；已固定版本仍走既有配置教练兼容路径。`TeachingInstructions.resolve` 增加后向兼容的运行时 `signal`，经会话服务、配置选择与 Gateway 流式请求传递，不写入持久化状态。默认诊断日志改为阶段、计数与受控错误类别，学生成功响应去除内部 `debug` 投影；历史清理仅剥离精确的旧助手元数据，保留学生原话。合成夹具定向回归 34/34 通过；严格 TypeScript 的本票相关 Prisma 类型错误消失，但全仓仍受 MCP SDK/Prisma 生成类型缺失阻断。未提交、未推送、未部署。

## [2026-09-13] 词库 | 按确认方案简化为一张内容表（未迁移）

将本次尚未执行的四表词库方案改为 VocabularyEntry 单表，每行携带年级、教材版本、册别、单元与词条内容；同步新增迁移文件、CSV 上传模板和存储说明，学生复习状态仍独立于公共词库。Prisma validate 通过。本次未连接业务数据库建表、未导入正式词表，上传/发布 API 与学生读侧仍待实现，现有 AI 教练预览不变。

## [2026-09-10] 发布 | 学习项目与跨学科对话上线

阿磊明确授权接受现有 CI 失败风险后，通过既有受限发布器上线 `8849f7f7`，保留最新生产修复。数据库备份与追加迁移成功，普通/流式问候和真实项目接口快照验收通过；浏览器实际页面与教材问答质量未重新验收，未宣称全仓绿色。恢复点和完整范围见 `artifacts/learning-projects-release-20260910.md`。共享工作区其他改动保留。

> 每个有意义的事件使用一个标题：`## [日期] 类型 | 一句话`。旧事件不改不删；任务、负责人和排期由 Issue Tracker 管理。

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
## [2026-09-03] feat | 将学生 AI 教练简化为服务端独立系统提示词：可直接对话或由授权知识点进入，后者以知识点命名并按学科保存；AI 生成的 ABCD/填空题与作答通过受限标记保存在既有聊天消息，删除本地课前/课后测状态机，不新增掌握度、错题或任务状态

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

## [2026-09-02] governance | 新增根 `AGENTS.md` 作为跨 Agent 入口桥接；共享硬规则仍仅由 `CLAUDE.md` 维护，入口文件只规定分级读取 `PROJECT_STATUS.md`、`CLAUDE_MAP.md`、`ARCHITECTURE.md` 与 `PROJECT_LOG.md`，不复制业务或架构规则。

## [2026-09-02] governance | 按 docs-governance 的一文一职收敛治理脊柱：`CLAUDE.md` 只保留读序、长期规则与顶层路标；具体入口、产品基线、验证规范和 Agent 操作下沉到 `CLAUDE_MAP.md`；STATUS 修正 GitHub/main 同步与审计保鲜度、最大源码文件的已量过事实。修复两条已删除产品文档链接，不改业务架构、契约或代码。

## [2026-09-04] feat | AI 教练从统一指令库获取教学提示词

复用现有超级管理员和 PromptAdmin，增加通用/教材场景、草稿/发布/停用、不可变版本和自动选择校验；教练通过 `TeachingInstructions.resolve` 读取，StudentChatSessionService CAS 固定版本，V1 SSE/非流式共用配置路径。升级教练指令脱离旧 1:1 编辑旁路，停用释放旧默认绑定并保留历史。手机配置弹窗提升到页面顶层。独立 PostgreSQL 新增 15 项、相关后端定向 30 项、类型检查/构建及真实浏览器配置到学习路径通过，模型为夹具；未新建真实账号、未修改凭据、未迁移/发布生产。详见 `docs/AI教练指令库配置方案.md`。

## 2026-09-04 — New API 独立模型网关接入

阿磊确认采用 New API 统一配置模型 Key。复用 AI Models 与 ChatCompletionPort，通过独立调用令牌读取模型目录；配置、测试、可见性和默认模型链路已在真实 New API v0.13.2、隔离 PostgreSQL、真实 HTTP 与浏览器中验证。新增提供商 Key 不进入向阳数据库；旧密文未迁移，兼容模式保留。新增独立固定版本 Compose、配置样例与 ADR-0017。未修改真实环境/Key，未提交、推送或发布；测试上游为合成服务，不能当成真实 DeepSeek 或生产验收。

## [2026-09-04] feat | 按错题本 A 方案将正式学生页面改为目录＋详情，接既有筛选、解析、重做与订正接口，保留 V1 轮次入口；严格区分作答结果/订正状态，旧多选格式兼容、请求失效保护与提交幂等重试。定向 11/11、前端构建及隔离 PostgreSQL/CUA 桌面手机操作通过；全量前端 177 通过/10 项其他页面断言失败/4 跳过。自动入库、上传选五题、回顾提醒与诊断档案已拆为 #475–#478；未操作真实数据，未提交/推送/发布。详见 docs/错题本A方案实施验收.md

## 2026-09-04 — 收回独立后台并准备线上超级管理员

阿磊澄清仅需借鉴模型配置模块，由向阳超级管理员在一个后台管理。撤下本轮独立 New API 目录、路由模式、外部入口及部署模板；保留四类既有提供商、超级管理员权限、默认模型优先及管理员可见性设置。ADR-0017 标记 superseded，指令库实现不回退。前后端构建通过；线上新增账号已获明确任务授权，但初始化记录密码登录被自动审批拒绝（凭据来源未授权），操作未执行，等待有效管理员登录会话。未发布、未改真实环境和提供商 Key。

本轮最终定向 23/23、指令库专用 PostgreSQL 15/15 通过；完整默认端点修复避免新配置的测试/聊天请求发往 Base URL。New API 本地实例确认未初始化后停止并保留卷，测试 PostgreSQL 已停止。

## 2026-09-04 — 核实线上管理员入口缺失

阿磊反馈 admin 登录截图。公开线上包 index-DQukVVVL.js 无 /admin/login 路由或 AdminLogin chunk，普通登录只有学生/家长/教师；此前将本地路由当作线上入口的判断错误。工作区已有 router/index.ts、AdminLogin.vue、login.vue 三文件最小修复，本机正式构建静态预览验证普通页管理员链接、专用页面和直接刷新；未输入真实凭据，未提交或发布，未创建线上账号。

## [2026-09-04] fix | 以真实学生账号从知识点深链完成课前 3 题、降阶苏格拉底追问、两个关键关系与题型归纳的浏览器验收后，收紧引导阶段的答对反馈：不得由教师替学生重复完整定义、规则、公式或结论；确认最多一句，只指出学生已抓住的线索后继续下一道单问。未新增状态或持久化；网关与直连流式提示词回归通过；尚未发布。

## [2026-09-04] change | AI 教练仅替换系统提示词主体为阿磊确认的“指定教材、山东七年级考点、上传习题参考、四步闭环”版本；保留既有苏格拉底单问执行约束、题卡协议和不虚构错题/行动持久化事实的边界。网关与直连流式提示词回归通过；未提交、未发布。

## [2026-09-04] refactor | 将 AI 教练原本在运行时额外拼接的苏格拉底执行 Guard、四步阶段规则与主体提示词收为同一份可替换系统提示词；运行时只追加当前教学信息、富内容格式与 RAG 资料。网关与直连流式测试确认合并前后最终提示词长度一致、规则完整；未提交、未发布。
## [2026-09-04] fix | 错题本答案改为本次答后可见：初始详情隐藏原作答、正确答案、解析和已记录错因，只有本次提交收到服务端有效结果后显示；旧已订正状态不解锁，再练、刷新、切题重新隐藏并失效旧 AI 请求。实际 Vue 模板回归 4/4，前端 223 通过/0 失败/15 跳过，生产开关构建、隔离数据 CUA 提交丢响应重试与隐藏恢复、双轴审查通过。沿用已授权的合并部署流程，仅前端改动。

## [2026-09-04] fix | 错题本选题直接加载既有作答表单，顶部数量、状态计数和下一题遵循当前学科/状态/关键词筛选；顶部入口保留已有作答，下一题按原目录位置继续并处理当前题退出筛选。答后集中展示三组答案对照，解析按需展开，操作栏保持可触达；手机返回目录清除当前作答。正式组件＋隔离 PostgreSQL 浏览器验证读题/提交重试、切题失效、连续作答与390px手机通过；前端223通过/0失败/15跳过、生产配置构建通过。沿用错题本合并部署授权，仅前端交互与文档变更。

## [2026-09-04] fix | 错题本答后结果区取消粘滞操作栏，避免展开的题目解析和 AI 深度分析入口被底部按钮遮住。操作区保持在解析之后，浏览器隔离数据验证解析面板与操作栏无重叠；不改判分、作答、答案可见时机或数据接口。
## 2026-09-04 — 教师本地 Markdown 题库导入

教师在任务派发抽屉选定课时和知识点后，可下载本地 `question-bank-markdown` Skill 并上传固定 Markdown。导入 owner 在同一授权、课时和知识点范围内校验格式、选项、答案和解析，将题目直接写入 `approved/published_ready`，记录审核事件和审计，随后可进入既有五题预览与派发链路；不接入在线 OCR 或模型调用。Markdown 格式解析单测与前后端构建通过。此前 Word 的公式主要以嵌入图像保存，Skill 按“不臆造”规则识别为需先转写公式的资料，未把不完整题目导入。

## [2026-09-04] fix | 模型管理列表与测试反馈可读性

`AiModelManage.vue` 将名称、提供商、编码及用途合并展示，完整换行保留长名称；密钥状态和指纹、最近测试及时间分别合并，学生选择列按既有启用/可见/连接条件说明可选或未开放原因。测试过程中阻止重复点击，结果先展示余额不足、鉴权失败等处理建议，原始响应保留在可展开的技术详情中。未更改模型配置、学生筛选规则或 AI 教练选择器；第二张截图的具体修改意图仍待阿磊补充。

CUA 对真实 Vue 组件的隔离模拟预览验证：1440px 桌面表格完整容纳、长名称不截断；390px 页面本身无横向溢出，表格可横向滚动；余额不足、密钥错误及成功三个响应分支显示正确，未配置密钥的测试按钮禁用。前端类型检查与生产构建通过。模拟预览不连接业务服务器或模型服务商，不代表线上验收；未提交、推送或发布。

发布兼容检查补充：页面对未返回 `canTest` 的既有后端使用 `hasKey` / Ollama 能力回退判断。本次仅前端静态发布，不变更业务接口、数据库或模型凭据。

## [2026-09-04] fix | Kimi K3 连接参数兼容

Kimi K3 在真实连接测试中返回 HTTP 400，明确要求 `temperature` 为 1。OpenAI 兼容 Adapter 将 K3 的连接测试与实际聊天请求固定为该值，保留 K2 的既有 thinking 参数规则。新增 K3 回归覆盖；定向 Adapter 测试 3/3 与后端构建通过。无 Schema、迁移、模型 Key 或学生配置变更。

## [2026-09-04] fix | 模型管理测试通过优先

模型管理列表先展示连接测试通过的模型，其余模型继续按管理员拖拽顺序排列；分页在该排序之后执行，确保可用模型不会被留在后续页面。未改学生模型筛选、默认模型或模型调用顺序。
## [2026-09-04] release | 模型管理页优化已上线

隔离分支仅提交模型管理页与记录，PR #493 合并为 `d08793506feffa0883320910fde8ddc04fc71ed2`。GitHub 国内前端静态发布 run `33856055672` 的前端 CI/构建、受限通道预检、备份与发布全部成功；2026-09-04 17:06（北京时间）完成。旧静态资源恢复点为 `/data/xiangyang-backups/20260904T090524Z-frontend-pre-d08793506feffa0883320910fde8ddc04fc71ed2`。CUA 在已登录管理员的线上 `/teacher/models` 刷新后确认新版六列布局、完整模型名称、学生可选原因及测试按钮兼容生效。测试反馈分支此前已用本地模拟响应验证，本轮线上未追加模型调用。无后端部署、数据库迁移或模型凭据变更。

## [2026-09-04] style | 教师 / 管理侧栏恢复 Logo 三色分组：基础资料绿、资源橙、AI 蓝，系统与设置灰；普通文字改中性深灰，图标增加浅色底块，选中项使用完整内缩描边。保留原菜单与路由，适配桌面折叠；本地 Chromium 1440/390 配色、导航切换、对比度与无溢出检查通过（隔离 API 夹具），相关 7/7 回归与前端构建通过；尚未发布

## [2026-09-04] style | 根据“层次感不强”的反馈重做教师 / 管理侧栏视觉权重：白色品牌区、浅灰绿导航底、中文/英文分级标题、普通无底菜单与深色实底白字选中项；撤下首版普通菜单的彩色图标底块。Chromium 1440/390 导航切换、桌面折叠和无溢出检查通过，选中项与导航底对比度最低 5.35:1，菜单文字对比度达标；前端构建通过，未发布

## [2026-09-04] style | 教师 / 管理侧栏重新对齐 Meadow 风格：白底、原有绿墨和圆角，分组以浅绿/浅橙/浅蓝标题带及菜单缩进建立层级，当前项统一暖橙浅底细边框；撤下灰绿底板、深色实底白字与图标降饱和度。完整页面与窄屏截图、四类导航切换、文字对比度、折叠及无溢出检查通过，前端构建通过；本地视觉版本尚未发布

## [2026-09-04] style | 按阿磊选定的 A 版落地教师 / 管理侧栏：260px 展开宽度、整组浅色面板、15px 加粗组标题与 13px 菜单、朝阳橙渐变选中项；64px 折叠态保留图标，手机保持原抽屉。真实源码 Chromium 四类菜单切换、标题/文字对比度、44px 行高、390/320px 无溢出与折叠检查通过，选中项文字最低对比度 5.37:1，前端构建通过；未提交、推送或发布

## [2026-09-04] feat | 学生错题上传闭环接入既有 Chat Gateway 的多模态消息：临时 JPEG/PNG/WebP 题图以标准 `text + image_url` 发送给已映射的 GPT 或 Kimi alias，不再调用 OCR、读取 provider Key 或走直连；缺少 GPT/Kimi alias 时失败关闭。识别卡维持 30 分钟私有草稿，确认后原题和固定五道变式题匿名沉淀到公共题库；五题全对才掌握、错误则保留旧轮并生成新五题。定向后端 10/10、Prisma validate/generate、网关假上游多模态回归和前端生产构建通过；真实模型与生产发布尚未执行。

## [2026-09-05] feat | 本地 Codex/GPT 已审核教材候选入库

Knowledge Admin 新增受 `knowledge_base:edit` 保护的 `POST /knowledge-admin/:kbId/documents/verified-import`。该入口只接受原 PDF 与 schemaVersion=1 的页级识别清单：先校验 SHA-256、七/八年级数学/英语范围、连续物理页与审核状态，再由既有 receipt-bound 版本化编译器完成质量审核、目标模型向量、检索锚点和原子发布；客户端不能提交 embedding 或自由 chunk，重复源哈希复用既有 receipt。八年级上数学不走此入口。新增本地清单生成器与项目 skill，七册现有 OCR 产物都已生成 `pending` 清单，尚未完成重点页复核、认证目标库检查或生产部署；因此未写线上数据、未发布服务。

## 2026-09-05 学生首页与 AI 教练界面精修

- 缩短问候区，学习概况后移，统一教练入口与计划按钮文案；提高教材说明、会话列表及输入提示可读性，保留现有学习状态和接口。
- 修正错题答案可见性测试的模板边界：使用 Vue AST 提取完整详情元素，避免嵌套 article 截断，原答案/解析断言保持。
- 隔离主干版本前端测试 226 pass / 0 fail / 15 skip，生产构建通过；Chromium 首页与教练交互 9/9，桌面和手机截图已人工查看。发布目标为既有前端静态通道。

## [2026-09-05] prototype | 独立 DeepTutor 后端教学核心本地试验

新增 `prototypes/deeptutor-core-lab/`，固定 DeepTutor v1.6.4 源码，复用真实 Chat AgentLoop、提示词组装、工具分派和流事件；向阳适配器仅接本机 Ollama、合成教材查询、固定教学skill和知识点取题。终端可交互，提供锁定依赖、复现脚本与原始场景记录；没有接入正式教材RAG、评分、画像、网关或发布流程。首次实测发现先考后教、过度掌握判断和无资料补讲问题，已加入局部规则与回答检查；复测仍保留技能遵循及资料不足收尾未通过项，详见该目录 `LOCAL-TEST-RESULTS.md`。仅隔离原型完成，不代表正式Agent或教学质量已验收；未提交、推送或部署。

## [2026-09-05] experiment | DeepTutor 核心复用向阳现有教学规则的对照测试

隔离试验新增从源码读取直接问答、苏格拉底、费曼评估常量的分支，每轮固定注入对应规则；原简化规则保留为对照。真实本机模型完成重复正确思路、英文概念、正反费曼与资料不足场景；项目原有费曼解析器接受了实际模型输出。规则可复用，但连续反馈仍存在多问，有限样例不足以证明稳定性提升；资料不足由明确标记的程序兜底处理。正式RAG因本地后端未运行仍未测试；现有后端定向测试被工作树模块缺失/类型错误阻断，未顺手修复。详情见 `prototypes/deeptutor-core-lab/PROJECT-RULES-TEST-RESULTS.md`。未修改正式教学源码、数据库或生产配置，未发布。

## [2026-09-05] fix | 数据库审查后的队列公平性与迁移补齐（未发布）

恢复既有受限生产数据库隧道，但 DBeaver 未提供数据库密码，生产认证尚未完成，未执行生产 SQL 或发布。远端 main 固定点 ea50a37020e759c2f832c7949dab913705495d9f 的隔离副本已修复 Outbox 到期时间优先调度与封顶指数退避，相关测试及后端构建通过；临时 PostgreSQL 复现验证正常事件从持续失败批次后恢复推进。当前工作区另补会话指令版本 nullable 列/外键迁移并通过合成 PostgreSQL 升级与约束验证，该功能尚不在远端固定点，未擅自加到生产。生产 schema、迁移历史、备份、发布与真实用户路径仍待认证后核验。详见 docs/audits/2026-09-05-database-fix-progress.md。

## [2026-09-05] fix | 生产只读核验与 JSONB 学习事件消费修复（待发布）

在本地 .env.local 找到已授权连接并成功认证，纠正此前认证阻塞状态。生产 340 条积压事件与原 Evidence 聚合核验全部一致；定位 JSON.stringify 对对象键顺序敏感导致学习画像误拒。独立 main 基线候选 cc43f4d0d3817b15286aa152a574ab0df47a2327 改结构比较并保留校验，连同队列公平排序和指数退避共六文件；18 项回归、真实本地 PostgreSQL 往返及幂等、后端构建与完整启动健康检查通过。源码/测试同步工作区，候选仅本地提交，未生产写入、推送或发布。生产已有 18 个自定义触发器；空库基线等长期问题仍待处理。详见 docs/audits/2026-09-05-database-fix-progress.md。

## [2026-09-05] fix | DeepTutor 本地连续反馈的程序约束修复

仅修改隔离试验的适配代码、合成资料、回归脚本和说明：用上游预检索入口由程序先提供教材，区分程序查询与模型自主工具调用；扩展已观测掌握措辞检查，删除无依据结论的整句并标记 application_filtered，无法留下有效内容则失败关闭；纠错优先回应后取题，补充最简/带分数资料。按排错流程保留失败尝试与实际拒绝原因，12项离线回归通过；真实四轮最终可运行，13/12确认与取题顺序改善，另完成正反纠错补测，但出现公约数/公倍数事实错误，不能视为教学质量通过。没有修改上游或正式业务代码，没有接入RAG、数据库或发布。详细证据见 `prototypes/deeptutor-core-lab/PROJECT-RULES-TEST-RESULTS.md`。

## [2026-09-05] release | 学习事件 JSONB 与队列重试修复已上线

阿磊明确允许精确 SHA cc43f4d0d3817b15286aa152a574ab0df47a2327 以本地验证为依据发布。既有国内工作流 run 33942456919 全部成功；数据库备份完成、无待应用迁移。线上从 342 pending / 0 消费凭证恢复为 344 published / 344 凭证（期间新增 2 条），pending/parked/error 均为 0；48 个画像齐全且事实计数与 Evidence 全部一致，公开健康正常。未手工清队列、修改 Evidence 或发布原工作区其他功能。备份路径、校验和与遗留架构事项见 docs/audits/2026-09-05-database-fix-progress.md。

## [2026-09-05] review | 数据库与教材 RAG 逐项只读评审

生产元数据核验：12 份文档均在旧结构，新版文档/向量/检索指针/课时绑定表为 0 行；511 分块、405 条 512 维向量，文档 392 有 106 分块无向量，391 解析失败。题库 529 题中仅 3 题 approved 且关联同一知识点，526 题待审核且无知识点关系。合成复现新版语义检索在旧向量为空时提前报错，尚未读取新版向量。另确认 active 草稿知识库仍在学生允许集合、题目直接知识点字段无外键；未据此宣称已发生越权或脏数据。详见 docs/audits/2026-09-05-database-walkthrough.md，已区分事实、风险与待验证事项。本轮未改业务代码或生产。

## [2026-09-05] review | RAG 架构对抗性审查与合成复现

在已发布 cc43f4d0 隔离源码上完成 7 项合成服务方法复现：新旧切片 ID 冲突导致引用跨文档并替换摘要/页码，语义新旧混读，只剩新版向量时提前报错，关键词分主导排序，负相似度无关键词仍返回，完整问题及正文片段进入日志，整库就绪受其他未完成切片影响。生产版本表为空，未将条件性切换缺陷表述为已发生线上事故；提示注入、真实教材质量与模型回答仍待端到端验证。新增审查报告、合成脚本和结果，更新 P1 风险入口；无业务代码、数据库或生产配置改动，未发布。详见 docs/audits/2026-09-05-rag-adversarial-review.md。

## [2026-09-05] review | 数据飞轮与画像对抗性审查

固定 cc43f4d0 基线，以内存持久化桩和实际服务方法复现旧画像计算覆盖新快照、重复事件不修复且重复全历史读取、强化练习与强化复测不进入掌握诊断和测评计数、最近 200 条共享上限遗漏旧薄弱点范围。单进程 Pump 有防重入，未把并发条件性风险写成线上已发生事故。新增审查报告、4 项复现与结果；补充事实更正协议和推荐版本追溯建议。未重新读取生产、未修改业务源码、数据库或配置，未发布。详见 docs/audits/2026-09-05-data-flywheel-adversarial-review.md。

## [2026-09-05] review | 错题频率与多人题库建设

固定 cc43f4d0 静态核对 WrongQuestion 的学生+题目唯一约束、新旧计数含义、订正与微测事实、拍照上传建题和公共题库状态。确认旧 wrongCount 可减少且正确订正更新 lastWrongAt，不能直接作累计错误/最近错误统计；上传确认新建题目，未按内容复用，上传专用哈希与正式题库可用性规则不同。提出逐次作答投影、首答/重复错误率、题目身份与家族区分及受控公共题库审核。未复查生产或进行并发验收，未修改业务代码或发布。详见 docs/audits/2026-09-05-wrong-question-frequency-and-bank-review.md。


## [2026-09-05] spec | 公共题库、命名测试与学生画像总需求留档

按阿磊明确要求，使用 ask-matt 的留痕讨论路线创建 GitHub Issue #508：https://github.com/Seekers2001/xiangyang/issues/508 。正文包含公共题库、七年级数学等教学分类、题型与来源、教材/题目/测试版本、知识点与 RAG、逐次作答统计和画像一致性，以及目标关系图、处理顺序和验收边界。标记 needs-info，学生逻辑隔离或独立物理数据库、首期教材样本及多知识点评分口径仍待确认；未将草案标为 ready-for-agent。引用 #482/#485 并明确上传识别、组卷属于后续范围扩展，不改原首期完成条件。更新本地规格入口和已澄清业务术语；未修改运行代码、数据库或生产配置，未提交或推送代码。

## [2026-09-05] feat | 课时五步学习持久化基础（未迁移、未发布）

依据阿磊确认的课前复习、引导学习、题型归纳、课后小测、反思复盘顺序，新增纯扩展迁移：`lesson_five_step_learnings` 保存当前课时步骤、状态、版本与完成时间，`lesson_five_step_learning_events` 以递增 revision 保存阶段进入、完成或不适用，并仅保留老师、家长可授权查看的小测安全摘要。聊天、LearningRound、LearningAssessment、错题订正、反思卡和掌握事实继续由原 owner 管理；三端未来经 LearningProjection 读取同一份裁剪进度。Prisma schema validate 通过；未执行数据库迁移、未新增角色端接口、未提交、推送或发布。

## [2026-09-06] fix | 学生小测改为固定题库门禁（未发布）

学生创建课前或课后小测时不再调用 AI 补题，也不再写入题库。服务端只接受同课时、同知识点中已审核且内容哈希完整的题目；每个知识点需具备四道选择、三道填空和一道简答，否则以“题库待准备”拒绝开始。后续由老师端主动生成并固定题库，学生学习过程中不触发实时出题。后端 TypeScript 无输出编译通过；五步整课流程、老师生成入口和真实浏览器路径尚未接线，未迁移、提交、推送或发布。

## [2026-09-06] spec | 课时五步学习流程已收束并发布

依据阿磊确认的固定五步、同课程上次对话复习、固定题库、题库待准备、课后订正、反思完成及角色安全投影，形成正式实施规格并发布为 GitHub Issue #530，标签 `ready-for-agent`。Spec 明确以课时五步学习进度作为唯一流程主缝；既有聊天、题库、评测、错题订正和反思继续由各自 owner 保存。未执行数据库迁移、提交、推送或发布；实施票据尚待拆分。

## 2026-09-09 章节引导学习规则纠偏（局部实现）

- 按阿磊要求，默认 AI 教练改为从零先教后问，练习按关键思维节点引导，卡住逐级提示直至讲解，不机械要求连续正确两次；按实际年级教学。
- 默认提示词调用链回归 4/4 通过。绑定教学指令覆盖、截图与本地入口差异、学习轮次完成事实接通尚未处理；不是整章教学交付或线上修复完成。
- 范围与验收记录：`docs/specs/章节引导学习验收.md`。未提交、推送或发布。

## 2026-09-10 学习项目与跨学科对话组织（本地实现）

- 按阿磊确认的 demo 接入正式 AI 教练：普通新对话、私人学习项目、可选教材/学习要求、跨学科最近记录；历史按会话快照恢复。
- 新增独立项目表、项目版本检查、会话创建重试保护；未复用教师 Project 权限，未改写旧会话。
- 使用独立虚构 PostgreSQL 与正式前后端联调，验证项目创建、教材更新、旧会话快照、普通提问、草稿切换和手机抽屉；模型边界为固定本地回复，真实教材检索效果未验收。
- 全仓回归尚非绿色；详细证据、兼容/迁移/保留数据回滚方案见 `docs/specs/ai-coach-learning-projects-verification.md`。未提交、推送、部署或迁移正式数据库。

### 同日继续修复：并发创建重试

- 五个相同创建请求并发复现数据库唯一冲突，修复为按学生和请求键恢复获胜会话，仍校验内容指纹，拒绝不同内容冒充重放。
- 数据库并发/冲突/旧快照验证通过；会话定向 32/32 通过。修正四处过期测试，前端全仓剩余 3 处其他功能断言失败，未扩大修改范围。未提交、推送或发布。

## 2026-09-11 首页与登录按品牌参考重构（本地验收）

- 按阿磊提供的 Word 与首页参考重做蓝天、少年登书本阶梯、橙色行动按钮和底部曲线；使用内置生图工具处理参考背景和三种身份插画。原标识复用，介绍区延续蓝天，学段展示按文档调整。
- 首页导航、登录面板、注册共用视觉同步更新；增加密码显隐、加载锁定、防重复提交、错误重试、回车登录、忘记密码说明与站内回跳检查。账号、权限、短信移除和家长注册规则沿用现有实现。
- 会话回归 11/11、真实浏览器场景 3/3 通过，独立 PostgreSQL 虚构学生完成登录、回跳和刷新会话恢复；桌面、平板、手机截图检查与前端构建通过。家长/教师真实账号及线上环境未验收，无后端、数据库或生产配置改动。
- 图片提示词、路径与验证边界见 `docs/specs/landing-login-reference-rebuild.md`。未提交、推送或部署。

### 2026-09-11 登录页尺寸收紧

按阿磊截图反馈，将普通登录卡片从 650px 收至 460px，同步缩小 Logo、身份插画、按钮和垂直间距；保留可访问标签与原登录功能。注册及管理员页不受这次尺寸覆盖影响。浏览器复核 1366×768、1280×720 和 390×844 的完整显示。

## 2026-09-11 首页背景增强版 4K
- 按阿磊批准采用 Real-ESRGAN x4plus 超分辨率，保留当前构图，输出 3840×2160 PNG 母版及无损 WebP 首页素材。
- 首页已切换新素材，浏览器验证实际加载尺寸 3840×2160；已检查全图与人物书本细节。此为增强版 4K，非原生生成。无部署。

## 2026-09-11 首页登录增强版 4K 已上线
- 经阿磊明确授权，隔离整合并推送 d261a6ac8e3ec3700e4613ef17a0d9e8e3a4f995；仅前端静态发布。
- Actions https://github.com/Seekers2001/xiangyang/actions/runs/34577376235 成功。恢复点 /data/xiangyang-backups/20260911T080626Z-frontend-pre-d261a6ac8e3ec3700e4613ef17a0d9e8e3a4f995。
- https://xiangyang.rippa.com/ 实测 4K 素材 naturalWidth=3840、naturalHeight=2160；登录页标题和账号密码表单正常，1366×768 一屏显示。未执行生产账号登录；未修改后端和数据库。


## 2026-09-12 · AI 学习教练采用确认的书本蓝界面

- 采用阿磊确认的第二版布局与书本蓝配色：浅中性阅读画布、76px 可展开主导航、可折叠历史栏、统一线性图标、17px 桌面正文与清晰发送按钮。新建对话统一到历史栏顶部。
- 合并聊天主体的重复外观规则，主题仅作用于 AI 教练；保留现有教材、附件、历史、反馈和流式发送接口。手机主导航可打开、Escape 关闭并恢复焦点。
- 验证：隔离干净基线 `npm run test:ci` 222 通过、0 失败、16 环境相关跳过；前端生产构建通过。浏览器定向 2/2 覆盖发送防重、取消教材切换、模型切换、手机历史抽屉及 320/390/768/1024/1440 宽度；本地 5173 含未提交功能的页面另通过同一视觉回归，构建通过。
- 交付范围为源码与本地验证，未发布生产。提交只包含此次 UI、对应测试和设计记录，原工作区其他未提交业务修改保留原状。

### 2026-09-13｜#597 错题本四步自然对话（本地实施）

按阿磊后续确认的新方案，保留原版界面和顶部四步目录，接入连续自然流式对话；上传先存原图，进入自动生成学习地图。后台整理与聊天分离，保留消息身份、失败片段、草稿和来源覆盖。工作区 `/private/tmp/xiangyang-wrongbook-natural-conversation`，分支 `codex/wrongbook-natural-conversation`，基线 `01ca575c`。规范与实际验收见 `docs/wrongbook-conversation/`。关联 GitHub #597；新建方案票据被自动审批拒绝，当前仅完成本地关联，未更新 GitHub。未提交、推送或发布。


## 2026-09-21 · #474 普通对话过程持久化

修订失败/取消不保存半段的旧边界：复用 ChatMessage 增量保存，过程状态与成功身份/事实分离，刷新恢复及历史上下文过滤。真实隔离 PostgreSQL + 本地可控模型 HTTP + Chrome 验收通过；迁移/回滚与限制见 `docs/acceptance/2026-09-21-issue-474-process-persistence.md`。未部署或关闭 Issue。

## 2026-09-22

- 新增客户使用分析：采集 AI 教练和错题本的访问、操作与前台活跃时长；管理员可按任意最近 90 天区间查看总览、趋势和单个学生的匿名化使用记录。

## 2026-09-24

- 新增 learning-core 依赖边界棘轮测试 `backend/test/learning-core-import-boundary.spec.ts`（#474 第一刀）：角色层与共享模块不得 import learning-core 下任意深度的 implementation/adapters/compatibility 深路径（含 round/journey/content/correction/intervention/five-step/tutor-quality 等子目录）；learning-core 自身、learning-runtime 组合层与 `*.nest-module.ts` 组合根豁免。现存 34 个文件 67 处存量进入快照白名单，快照只许减不许增：新增直接失败，存量修复后须同步删条目。初版正则只匹配顶层三个目录、漏护子目录深路径（自评审发现，17 文件 27 处漏网），已修正口径并将快照一次性扩全为初始基线。本轮只立边界零产品代码改动，存量按 #474 轮次消化（student.service.ts 等待 #833 合并后推进）。基线 `36c6cd84`，独立 worktree `issue474-import-boundary`。

## 2026-09-26

- 修复 #538 变式判分字符串误判：新增 `answer-normalization.ts` 的 `normalizeAnswer`（先全角 ASCII 转半角保留小数点、去 LaTeX 定界符、去空白、去中文句号、忽略大小写；不做 NFKC 避免上标压平），变式判分（prisma + in-memory）与上传错题五题提交 `submitTraining`（#538 原始复现的真实入口）两处由 `trim().toUpperCase()` 裸比较改为规范化比较。数学正确但 LaTeX 包裹/空白/大小写/全角差异的答案不再误判。数值等价与代数等价明确不在范围；订正与微测判分未动。历经三轮评审修复：改入口、保留半角小数点、去 NFKC、保留全角小数点。基线 `8d0f3066`。

## [2026-10-03] docs | 归档旧仪表盘 Git 基线与测量记录

从 `PROJECT_STATUS.md` 移入以下原文快照，保留当时事实与行动结论供追溯；其中旧版本及快进要求不再作为当前操作指令：

> P0：2026-09-02 核验 GitHub `origin/main` 为 `63ef53c`，本地 `main` 为 `4d6071a`，本地落后 11 个提交。分离当前工作区改动后，必须先 fast-forward 本地 `main`，再把它作为发布或架构审查基线。

| 历史指标 | 原“现在”记录 | 原目标/阈值 | 原状态 |
|---|---|---|---|
| Git 基线 | GitHub `origin/main` 为 `63ef53c`；本地 `main` 落后 11 个提交，当前工作区另有未提交改动 | 分离工作区后保持本地/远程 `main` 同步 | 红 |
| 最大业务源码文件 | GitHub `origin/main` 的 `backend/src/student/student.service.ts` 为 2523 行 | 单一 Module Interface 清晰；实现可内部拆分，外部调用面不扩张 | 红 |

原审计保鲜度记录：上次可复核治理审计：2026-08-23 ｜ 基线范围：`f9c7067..origin/main` ｜ 之后提交：528 ｜ 阈值：超过 30 个提交或 30 天必须重审 ｜ 状态：红；本轮仅完成脊柱收敛与主分支静态复核，完整治理审计仍待执行。

## [2026-10-03] fix | #1023 retro 环境入口修复（本地范围诊断通过，未发布）

关联 [#1023](https://github.com/qshanx/xiangyang/issues/1023)。补齐 `AGENTS.md` 到章程、红线、路径地图和架构的按需入口，澄清 MAP 的规则职责；开发守则与 README 改用 `local-staging.sh` 和默认自动部分 CI，健康检查仅作隔离环境 status 兼容入口。移走旧 main 快进指令，保留历史快照。本轮只读核验的共享工作区快照为 HEAD `8267e94302ce2d9d10442f0159023e5fcfd983d2`、本地 main `8b6d90fe6b936f0e68e31190e1a4d24a48d6b782`、origin/main 本地缓存 `39b565dce6011b8fbd44350f019ffb1cb4d64366`；本地 main 相对缓存落后 38 个提交，工作区有其他在制改动，未实时 fetch、未自动快进。生产阻塞和其他历史测试指标未重新验收。

本次脚本修复：Shell/CMD 健康检查仅委派隔离 staging status；status 查询显式隔离数据库并检查三个服务，任一失败返回非零且继续输出全部状态。新确定性回归接入现有 config 检查，精确登记兼容入口与三份治理文档；保留 staging 整文件原有 critical/backend + config 映射及未知范围阻断。全局 AGENTS 去掉重复澄清规则，完整飞书提醒格式迁入按需偏好文档。

验证：原始脚本在全环境 stopped 夹具上仍返回 0 的故障已确定性复现；修复后定向回归 31/31 通过。`bash scripts/local-ci.sh --check config` 通过（TAP 113/113，报告 `.runtime/local-ci/20261003-192506-29995`），`--check docs` 通过（报告 `.runtime/local-ci/20261003-192731-77748`）。实际 `bash scripts/health-check.sh` 返回 0，隔离 PostgreSQL、backend、frontend、OCR 均 ready。文档链接、导航指针、围栏、旧 Git 指令归档及飞书格式逐字保留核验通过。Windows 原生 CMD 未执行。

限制：当前默认规划因共享工作区其他未知变更被阻断（167 个计划文件）；未运行全量或 backend/frontend/OCR/gateway 业务回归、未签发发布证明、未解除自动 CI 暂停。此次只读基础服务状态不构成业务功能线上验收。未提交、未推送、未创建 PR、未部署；Issue #1023 保持打开，最终关闭仍需独立人工验收。

## [2026-10-03] chore | #1023 发布准备（进行中）

按阿磊“验证，然后发布”的授权，将本任务增量移植到基于最新 `origin/main` `39b565dce6011b8fbd44350f019ffb1cb4d64366` 的隔离分支 `codex/issue1023-retro-environment`，保留主干新 UI、双端与 staging 规则。共享工作区快照不代表此分支 HEAD；正式 CI 证明、PR、合并与发布结果待实际执行后追加到 Issue #1023。


## 2026-10-03 · #995 拍题核对与讲解精简（本地验收）

- 按阿磊反馈精简核对页与四步讲解页：去掉重复说明、单题状态小标签、默认介绍及 AI 身份，保留题面、编辑、人工确认、真实对话及错误恢复；适配手机竖屏和短横屏，原图可折叠，输入区可见。
- 确认题面进入学习地图后自动请求现有 SSE 并展示增量；已有地图刷新复用，历史、其他阶段、未决命令不自动请求，失败/停止仅显式重试。没有改变后端接口、数据库、模型路由或学习事实归属。
- 独立本地测试学生完成浏览器登录、手写题上传、核对、自动地图与刷新恢复；实际模型首段在确认后约 1 秒可见，刷新未产生第二次地图生成请求。320/390 宽竖屏和 667×375 横屏无整页横向溢出，讲解输入区均在视窗内。此为单份样本实测，不作为识别准确率或通用时延结论。
- 真实路径证据保存在本地 `.runtime/photo-map-ui/2026-10-03T11-32-42-225Z/`（产品提交 `275a8cdb`）；构建预览兼容用例及最终模块 CI 结果追加到 Issue #995；规划器补充两份根目录记录 Markdown 的文档分类，保留其他未知范围阻断与规划器自身 config 门禁。未推送、合并、部署或关闭 Issue；手机视窗验证不替代实机相机与键盘验收。

## 2026-10-03 · #995 语音入口与多题核对滚动修复（本地）

- 恢复四步学习输入区的常驻话筒按钮，桌面显示“按住说话”，手机保留至少 44×44 的话筒入口；已有草稿可追加转写，仍需手动发送。保留原空格/长按、取消录音、切阶段与离页保护，加载、未开启、忙和历史状态保持入口可见并准确禁用。
- 将语音浏览器回归写入 AGENTS.md 必测规则，并为拍题/错题本四个页面的模块选测增加门禁断言；语音入口、实际 MediaRecorder 上传、草稿回填、手动发送与取消边界不能由地图或布局验证替代。
- 多题核对页继承了对话布局的 overflow:hidden，长题和底部收录操作被裁掉。只对现有 .photo-capture 路由钩子的工作区开放纵向滚动，四步会话继续使用原内部对话滚动；未改共享布局或后端。
- 修复前已复现常驻按钮缺失与真实滚轮不能移动工作区；修复后新增语音 4/4、原语音 4/4、多题完整专属浏览器 30/30、最终相关滚动 9/9、必测规划断言 1/1 通过。补充双主题/尺寸专项 5/5 通过，覆盖 garden / smart-blue、320/390/430 手机、667×375 横屏、1024/1440 电脑；12 次实际 MediaRecorder 上传与回填无自动发送，真实 mouse/touch 操作可到达编辑区、收录中与完成反馈。主分支同步只解决日志追加和文档分类冲突，保留双方记录/门禁，规划定向 2/2 通过。
- 语音专项通过 Chrome MediaRecorder 与独立 HTTP multipart 接收器验证录音上传，返回确定性文本；这不等于真实 ASR。本地实际 UI 登录测试账号后，语音可用性接口返回 HTTP 200、enabled:false，常驻按钮可见且禁用，因此未发送实际转写请求、未绕过能力门禁；实际 ASR 尚待启用测试账号后验收。证据：.runtime/photo-voice-real/2026-10-03T12-31-32-845Z/、.runtime/photo-scroll/。正式模块 CI 的精确提交及结果追加到 Issue #995。
- 本轮仅本地修复和验收，未推送、合并、部署或关闭 Issue；手机视窗和合成麦克风不替代实机、人声及 Firefox/Safari 验收。

## 2026-10-05 · #1013 英语原书顺序失效轮次恢复修复（PR #1024）

- 同步 main，保留双方前端发布门禁。已失效的 ordered 轮次在当前单元全部内容完成复核后，可通过现有 rounds 接口显式恢复；学生事务锁原子停止旧待执行任务、保留旧作答与冻结内容，并创建绑定当前已发布版本的后继轮次。未复核内容继续阻断，不将首次作答当成已推进而跳词。
- 现有页面提供明确恢复操作，后继轮次的暂停、刷新与继续保留范围。独立复核另复现“恢复后暂停，旧请求迟到会自动取消暂停”；重复恢复现在只返回后继实际状态，不重启会话。
- 定向服务/概览/调度/证据 48/48、真实隔离 PostgreSQL 5/5（0 跳过，含并发只建一轮与迟到请求不改暂停）、迁移 6/6、真实 Chrome 受控接口页面回归 8/8，以及前后端构建通过。浏览器夹具证明页面契约，不替代真实教材与真实学生完整学习验收。
- 未修改当前本地英语部署、真实词条、生产数据或运行学习事实；教材审阅和实机完整链路仍待验收，PR 保持 Draft。未合并、部署或关闭 Issue；最终精确提交的正式部分 CI 结果随后记录到 Issue。

## 2026-10-05 · #938 原生单选核对与待核对重试修复（PR #1020）

- 同步 main 后保留题卡来源绑定与图片快照；私有绑定对象从同会话、当前轮前的已保存完整助手消息恢复题干和选项，不信任客户端重述或歧义题目 ID。
- 五个 LlmService 入口对原生单选只发送题干和选项独立求参考标签，服务端验证协议后比较学生选择，反馈只给一个结果；未知、畸形或调用失败保留待核对，无过程不猜测错因。待核对追加服务端新 ID 的同题卡，学生可手动提交，旧记录保留，不自动重试；取消不产生新反馈或新卡。
- 独立复核复现旧 pending 锁住题卡无法重试，新增红回归后修复。最终来源、上下文、五入口反馈与配置教练定向 57/57 通过，后端构建通过；恢复测试使用真实绑定/服务方法及确定性数据与模型夹具，不作为数学真值证明。
- 原真实模型计划 46 条仅执行 7 条，6 条流程完成不等于语义通过，化学识别待复核及 39 条未执行仍保留；自由过程、负数公式等真实反例尚未在最终版本复验。PR 保持 Draft。未合并、部署、改变现有本地服务或关闭 Issue；正式部分 CI 与精确提交证据随后记录到 Issue。

## 2026-10-04 · #995 拍题两条核对流程（正式页面，本地）

- 按阿磊确认的最小改动范围，复用现有电脑原图/识别结果两栏、手机纵向工作区和四步教练；单题上传后自动框选并识别，先显示题干、选项和修改入口，明确点击“核对无误，进入学习”才保存人工核对、创建会话并自动输出学习地图。多题学习仍需点选具体题框；补拍空页不自动恢复旧会话。
- 错题本上传后自动框选并逐题识别，展示各题正文与选择/修改入口，最终“确认加入错题本 N 道”才依次核对所选完整题的当前版本并收录；不完整、未保存修改、待同步或版本冲突阻断。未知核对结果重试复用请求身份，明确冲突读取最新题面后重新核对。未确认前包括编辑区都不展示参考答案；保留旧裁剪入口、受保护的新版本纠正、历史和语音/草稿切题保护。未修改模型路由、后端接口、数据库或页面样式。
- 隔离本地 staging 5182/3012/55434 经唯一钩子启动。合成学生完成单题真实上传、人工确认及自动地图；受委托的“调研上线前核心功能自动化测试”聊天对一张自制四题 A-01 完成真实自动框选/识别、取消第三题、展开修改入口、选择数学错题本及三题收录，刷新后列表为 Q1/Q2/Q4。1440 桌面和 390 手机没有整页横向溢出，手机 content-body 实际滚动 0→920 可到达确认操作。证据保存在 /private/tmp/photo-review-two-flows-proof/ 和 /private/tmp/xiangyang-acceptance/oct04-5182-review-two-flows-020/；精确提交与最终模块 CI 结果追加到 Issue #995。
- 保留首次质量失败：math-02 原图学生作答 (x+3)² 在自动题框外，讲解数学结论正确但声称未提交作答；此样本原作答完整性未通过，不能记识别质量全部合格。当前范围不扩大到模型/后端定位修复。现有账号语音能力未开启，常驻 44px 入口可见且准确禁用；模块浏览器回归的实际 MediaRecorder/HTTP 上传与确定性 ASR 证据不替代真实语音服务。自制印刷题、浏览器视口和合成麦克风不替代手机实拍、人声、Firefox/Safari 验收。
- 本轮仅本地修复，未合并、部署或关闭 Issue。原型另在临时预览目录删除“演示场景与操作”，不将原型实现带入正式页面。

## 2026-10-05 · #951 / PR #954 同步已合并的教材保护版本

- 同步 main `cf3fb449`（PR #944），唯一冲突为日志追加，保留双方记录；#954 验收脚本、质量库和回归源码相对已测 `cb78d740` 无变化。保留 #944 候选导入保护和教材模块选测。
- 新组合的候选导入回归 7/7、模块选测回归 9/9 通过；最终提交按自动部分 CI 规划验证后再推送和合并。学生来源版本与运行代码证据缺口仍如实失败，不借合并声称实际部署验收通过；未导入教材、修改当前本地部署或关闭 Issue。

## 2026-10-05 · #938 / #1019 首次真实反例与过程证据边界修复（PR #1020）

- 在独立 pr1020-acceptance 实例，以干净版本 `02743fc0` 首次执行四个冻结合成反例；4/4 多轮、原生题卡和刷新路径完成，但独立逐句评审发现所有 challenge 仍猜测学生未提供的步骤，电路题还将猜测当历史事实。原生 C=7 一致正确、两个负数批改正确不抵消该失败；首次结果与所用执行器保留，AC-04 仍 FAIL。
- 将学生本人步骤与孤立结果、老师示范和历史助手判断明确区分；历史后重申过程证据边界，仅引用学生实际步骤诊断，不从数值猜漏算/运算路径。同步平台诊断规则的证据前提，并保留正式阶段的答案披露边界。新增真实请求组装回归，原始用户与助手历史不删改。
- 过程/协议/模型提示及错题固定指令定向 43/43、0 skip 通过；这只验证请求和既有协议，修复后同版本真实反例、pending 恢复和四步验收待继续，未签发新 head CI 证明。首次四步在旧私有执行器按钮名处失败，适配当前真实页面后使用新运行 ID，不覆盖首次 FAIL。
- 原英语环境继续运行；仅使用新增合成学生和手写题图，不修改来源数据库或真实学生。PR 仍 Draft，未合并、部署或关闭 Issue。

## 2026-10-05 · #938 / #1019 第二次真实反例核查（PR #1020）

- `52042e1f` / `pr1020-coach-final-002` 的四个首次答案均正确，原生 C=7 和负数步骤批改的数学内容正确；math-01 与合法负数反例本批通过，但电路回复仍从数值相同推断代反，算术批改仍猜拼接/看串数字。保留两轮所有首次结果，AC-04 仍 FAIL，不以部分改善放行。
- 进一步明确结果差异不等于出错过程，有错误算式也不能推断抄写或心理机制；增加适用的反馈范式，不给模型任何待测题的独立正确答案。定向请求/协议回归再次43/43、0 skip通过，真实复验继续使用新运行ID。
- 四步002实际识别将已算出的 model_reference=x4 与“未提供参考”混在一起，同时框选遗漏学生作答，保留 needs_review 与阻断收录。另准备包含题干、原作答x10、合成教师参考x4的专属完整AC05输入，不能据新输入通过宣称002路径已修复；AC04保持原输入与独立真值不变。未运行全量CI、未合并/部署/关闭Issue。

## 2026-10-05 · #938 / #1019 第三次真实反例的配图条件修复（PR #1020）

- `27dd38e4` / `pr1020-coach-final-003` 的四条多轮与刷新完成；电路和负数算术本批不再无证据猜操作，原生 C=7 正确。但代数题出题前凭空生成直角三角形、把方程数字说成已知边长；独立评审 AC04 仍 FAIL，不能靠最后答案正确放行。所有首次输出及001/002/003完整保留。
- 只补强既有图示的题面忠实性：无几何条件的代数方程不强配几何图，数和运算项不冒充几何条件；历史错误配图不成为本题依据。实际模型请求回归覆盖系统与历史后提醒，不向模型喂四条独立真值，真实复验须使用新运行ID。
- 四步003的合成完整输入经真实 UI 框选、第一次识别ready，原作答x10与参考x4可读；私有验收脚本在核对控件处定位超时，尚未收录或完成四步，继续核对当前DOM。002原图路径的完整性判断失败仍保留，不能据新输入抹去。
- PR继续Draft；AC03真实故障恢复/取消及最终受影响部分CI仍待执行。未合并、部署或关闭Issue，不运行全量CI。

## 2026-10-05 · #938 / #1019 第四次真实反例的完整等式核验（PR #1020）

- `5b195132` / `pr1020-coach-final-004` 四条多轮/保存完成，代数题本批不再虚构几何条件。但合法负数批改末尾再次把“双边减正数”说成会得到另一个解，遗漏左边完整运算；最终答案正确不抵消坏反例，AC04仍FAIL。全部首次结果及独立引用保留。
- 只补强既有核验规则：合法双边同加减不改变解集；反例明确非法动作、保留双方完整式子并验算，不把只改一侧或移项错误冒充双边运算；合法减去负数不要求纠成另一合法表达。不包含待测题独立答案，四条输入/合同不变，继续新005真实验证。
- 拍题004在识别前脚本拖拽错误缩成1像素高，断言阻止识别；改用现有UI键盘范围编辑并等真实PATCH完整保存。独立故障prepare001仅生成/保存/刷新新合成题卡，未改endpoint，不算恢复或取消通过。最终head需重新执行专项及受影响部分CI；继续Draft，不合并/部署/关闭Issue。

## 2026-10-04 · #995 普通文字编辑与最终确认合并（本地）

- 按阿磊最新截图纠正冗余流程：普通修改仅展开题干、选项、原作答，不触发原图数字裁剪、题序、区域用途或双核对；特殊结构工具保留在独立“更多调整”。其他模块与四步教练版面未改。
- 最终学习/收录意图串行保存本批文字草稿，只对所选题重新核验；使用既有人工修正恢复识别服务，并以同步后的权威题面、完整性、版本和原幂等接口完成确认。新正文改变、不完整、未知结果均停止最终动作；未知识别响应先重读批次。
- 独立合成学生在正式本地 staging 页面上传 math-02，修改题干和原作答后只点一次“核对无误，进入学习”，实际进入既有学习地图，讲解使用保存后的 (x+3)² 原作答。原作答在本次首次识别中遗漏，人工补录后成功；不据此宣称自动框选/模型识别质量已稳定。
- 截图及手动路径证据在 /private/tmp/photo-review-simplified/；只验证了该单题修改至学习地图，未实际提交费曼、变式、反思或语音录音。原语音按钮仍可见，此测试账号能力未开启。
- 已补普通编辑一次确认、返回正文改变/不完整/失败/未知结果、多题文字草稿串行保存与未选题仅保存不收录的浏览器回归；未执行本轮 CI，前次自动审批判定存在停测指令而阻断的状态未解除。未提交、推送、部署或关闭 Issue。


### 2026-10-04｜#995 恢复独立四步学习页面（本地）

阿磊核对截图后明确要求学习阶段使用现有独立模板，左答题、右原图，并去掉拍题用途切换/添加图片。PhotoStudy 确认和继续学习统一使用既有 StudentPhotoSessionCoach 路由，删除内联会话容器与专属状态；拍题核对两栏和普通修改一次确认保留。PhotoSessionCoach 只在私有桌面容器调整两栏和目录位置，共享主题及其他模块未修改。

本地 staging 以既有合成批次 8168d270-011f-41df-a494-aedb8297d855 的已保存会话验证“继续学习→独立学习页→返回核对”，四步和语音入口可见，学习页无拍题用途/添加图片；复用已保存地图，无新模型调用。截图 /private/tmp/photo-learning-template/01-learning-desktop.jpg。本轮没有重做上传/编辑后的首次确认、未完成后续三个学习阶段或录音验收；相关路由浏览器断言正在适配，未执行CI、提交或部署。


## 2026-10-04 原四步学习模板纠偏（关联 #995）

阿磊指出右侧“返回核对”和左右翻列不是原版。经展示他最初的四步截图，阿磊明确确认“就是原来的版本”“对对对，就是你那个版本”。此前左答题右原图记录不再作为当前验收依据。展示参照 e56fac9578d224374c031be18945c9ccf8f5f039，只局部恢复 PhotoSessionCoach 的左原题右学习、原顶部四步、左上“本次上传”、AI 标识及原图卡片/字级，不整文件回滚；自动地图、语音、朗读、草稿、幂等和权限逻辑保留。核对后仍进入既有独立学习路由。

本地 staging 复用同一合成批次与保存地图，实际查看原页、“本次上传”返回同批次/候选，再点击“继续学习”恢复同一会话 4c7c0ef4-596c-4220-9e90-9e408d858d09。四步、原图卡片和语音入口可见，无右侧“返回核对”，没有新模型调用。截图 /private/tmp/photo-learning-original/01-original-learning-desktop.jpg。相关四个浏览器测试文件已纠正布局及原返回名称断言，git diff --check 通过；测试/CI 未运行，未复测新上传首次确认、录音或后续三步，没有提交或部署。范围决策：https://github.com/qshanx/xiangyang/issues/995#issuecomment-5981448425。


## 2026-10-05 · #995 新拍题默认解题（本地）

- 阿磊要求仅纠正默认选项、保持版面。实际从错题本“录入错题”复现入口强制 mode=collect；改为 teacher，且无有效 mode 的新链接不再因携带 notebook 回退 collect。显式模式、旧批次权威模式及 manual_single 恢复保持原行为。仅两处业务源码行变化，无模板或样式修改。
- 本地 CUA 沿正式错题本实际按钮核对：未选择错题本、选择数学错题本后均默认解题；仅 notebook 的新 URL 默认解题；手动切换识别题目仍有效。没有上传图片、调用模型或写学习/收录事实。本次补默认入口测试，未运行自动化 CI、未提交/推送/生产部署。


## 2026-10-05 · #995 图形专项回归与手机收录局部修复（本地）

- 阿磊明确要求图形题等自动化测试，增加自绘长方形/柱形图裁剪像素、跨页图形/表格识别正文核对、普通修改一次确认、缺图阻断及保存/SSE几何地图恢复。原语音录音回归保留；受控模型回包与合成图片不作为真实视觉准确率或供应商语音质量证据。
- 测试聊天“调研上线前核心功能自动化测试”中阿磊另明确回复“修复吧”，授权精简收录前列表、手机固定主按钮和回执完成态；范围记于 Issue #995 comment5986571148。在同一集成工作树仅调整 PhotoBatchReview/PhotoStudy 收录呈现，保留人工确认、权威回执、幂等和原四步学习模板。
- 最小红回归复现390px提交前无法看到选本；修复后验证4题取消第3、收录1/2/4、已加入3题及保留剩余入口。新增裁图回归发现细数字JPEG压缩的RGB判定过严，合成源图/裁图局部对比诊断后按蓝色对比度检查，单一失败用例通过。后续统一部分门禁及完整截图结果待追加；没有提交、推送、合并或生产部署。

- 独立真实页面 run021 保留完成态暂停提示残留的首次失败；三处模板条件修复后 run022 五尺寸完成态及390实际滚动复验通过，最后题卡bottom732.16低于固定按钮top788；视图保存后刷新保持权威3题及剩余1题。即时滚动后首次reload等待超时、随后成功的观察保留，不推断确切原因。
- 图形测试审查后进一步补完整题面渲染、语音入口实际可见/视窗/无遮挡/44px，以及数字与cm单位分区像素断言；未删原PATCH顺序、缺图、源图字节、SSE与刷新零新增请求断言。补强版本由统一门禁执行。

- 默认partial首轮迁移25项、backend-student-learning 522通过/15跳过、frontend-student-learning 270通过及双构建通过；浏览器210项172通过/38失败，新增图形7项及简洁收录8项均通过。首轮失败完整保留于.runtime/local-ci/20261005-101034-97151。
- 失败闭环修复：同批回读不再以旧URL题号覆盖当前选择；收录不打断已打开的高级受保护修订，后继成功清旧回执；原学习页手机上传按钮宽度至少44px；修改后题面变化保留具体错误文案。旧测试按普通编辑/更多调整/简洁回执等确定入口更新，文本替换采用真实选择与键盘输入，语音、CAS、幂等及未选题保护保留。核验结果未知仍锁定操作，显式GET同步后才恢复且不重复识别/核对/收录/学习。
- 最小诊断实际业务路径5项通过（另有1个空匹配文件不计业务场景），第二组28项中21通过、7失败；剩余7条失败修复后7/7通过，新错误文案单测1/1通过。正式默认partial重跑结果待追加；未授权全量、提交或发布。

- 第二轮默认partial迁移25/25、后端522通过/15跳过、前端271/271、双构建通过；浏览器210项208通过/2失败，新增图形7项和收录8项及语音专项通过。日志.runtime/local-ci/20261005-103805-83872。两项320px返回后切第二题未发识别请求；最小诊断2/2复现，触摸前题框仍24×24，命中首题禁用44×44角手柄，确认是ResizeObserver布局完成前的测试动作。保留真实触摸、320尺寸及业务断言，仅等待可命中且跨帧稳定的题框；最终统一结果待追加。

- 320px两项最小复测2/2通过，测试辅助等题框跨帧稳定且中心真实命中后再触摸，未扩大8秒超时、未修改题框业务或删除断言。开始最终默认partial相关门禁，结果待追加。

- 最终默认partial（.runtime/local-ci/20261005-110306-3854）实际通过：迁移/数据库6个串行检查合计25/25；后端537项522通过/15跳过；前端271/271；双构建通过；真实组件浏览器210/210，0失败/跳过/取消，276297ms。新增2裁图、7图形浏览器（5识别编辑链路+2地图恢复）和8收录专项均是总数子集。原语音实际MediaRecorder/HTTP上传、取消、回填等全部保留。代码仍为HEAD bb9176604ff96f25275a94fbaaf320bce8d93acd加未提交修改，入口明确未签发提交通过记录；不构成发布证明。
- 已向Issue #995追加实际结果（comment5987444964），委托原测试聊天在冻结源码上复用既有合成批次，只读复核完成页、五尺寸及390真实滚动/刷新；最终独立结果待追加。未提交、推送、合并、部署或关闭Issue。


- 最终独立真实IAB run023复验通过，产品与两个浏览器回归文件前后哈希一致且匹配冻结源码。已有4选3批次完成页干净显示已加入3题，继续入口仅剩Q3；普通修改可展开/收起，当前未选题准确禁用加入0道。完成态与剩余题各测320/390/430/1024/1440，共10次实际viewport观察无横向溢出。390×844滚动到底scrollTop194.5，最后题卡bottom732.156低于footer top775，44px修改入口无遮挡；首次刷新恢复3题及剩余1题，数学本41目录刷新仍仅Q1/Q2/Q4三条，返回恢复正常，控制台warn/error为0。
- 证据 /private/tmp/xiangyang-acceptance/oct05-mobile-collection-023/REPORT.md；汇总与截图索引 /private/tmp/photo-graphics-acceptance-20261005/REPORT.md。run021/022失败观察保留；run023最初430截图捕获为390像素已保留并补拍正确430×844图，实际DOM指标正确。此次不新增上传/识别/收录/学习事实，导航和滚动可能写presentation元数据，未做SQL或请求级审计；不声称绝对零写入。最终6项定向复验通过，不等于重新验证模型准确率、真实ASR或生产完整流程。没有重启/同步/清库、恢复定时测试、提交、推送、合并、部署或关闭Issue。


## 2026-10-05 · #995 部署前恢复按住说话文字

- 阿磊授权部署后反馈四步输入区语音入口仅显示图标。真实本地455px页面确认span仍有“按住说话”，但窄屏规则隐藏；长按事件未改。仅将PhotoSessionCoach窄屏文字恢复为14px不折行，隐藏同按钮图标以保留输入空间，其他布局、能力门禁、录音回填及手动发送不变。
- 原样式最小回归1项失败，标签宽高0；修复后双主题320/390/430/667横屏/1024/1440共12个布局、12次真实MediaRecorder/HTTP回填通过，短按、取消、禁用、转写失焦与切阶段草稿保护共6/6通过，0失败/跳过。测试增强真实文字可见/尺寸/遮挡、按钮内完整显示及输入/上传/发送44px和无溢出，不延长超时。确定性ASR不替代供应商质量。
- 455px真实当前页面文字已可见，按钮74×44、输入框181px、无横向溢出；现有账号语音未开启，仍准确禁用。截图 /private/tmp/photo-hold-to-talk-local-455.jpg 及 /private/tmp/photo-voice-button-*.png。对应Issue comment5987613971；正式提交及合并版本门禁、PR和前端静态生产发布结果待实际追加。

- 发布准备整合最新main a85c16bbb77a14a068325e9e235c8c21dd33d5ef：仅日志追加冲突，双方记录完整保留；17份原在制源码/测试/架构文件逐字节匹配本任务快照。上游教材与CI资产保留，不进入本PR相对main差异。正式干净提交门禁和发布结果仍待实际执行。


## 2026-10-05 · #995 空格语音提示与短按回归

- 阿磊明确要求提示和实际空格录音恢复原样。现有useVoiceInput键盘逻辑与原提示未删除；真实本地服务返回enabled=false，隔离库转写模型存在、启用、默认启用三个布尔检查均true，仍不能排除总开关、账号范围或额度禁用。未读改真实env或密钥；仅三项非密钥本地配置例外待用户明确答复，不把控制回归当真实ASR恢复。
- 只在既有拍题四步语音测试增加完整空草稿placeholder、短按空格正常插入、400ms后无录音/上传且可编辑；继续验证连续长按松开回填和仅手动发送。指定用例1/1通过，0失败/跳过，真实MediaRecorder/HTTP接收器但固定ASR响应。页面结构、共享语音行为不变。
- 整合最新main f8e8d76f7db08274c02d5c08d841f5795d38b733，保留上游教材检索改动；新增专项测试与原产品修复的最终提交门禁待执行。此前ed3fe668正式partial通过：backend-student-learning、frontend-student-learning，数据库25/25、后端522通过/15既存条件跳过、前端271/271、浏览器210/210与双构建。该证明不能代替新提交发布记录。

## 2026-10-05 · #995 本地空格语音真实复验与发布门禁

- 阿磊授权修复本地语音连接，仅调整忽略的本地配置，并通过唯一 local-staging 钩子启动隔离服务；未提交凭据、同步或清空数据库，未修改生产语音配置。正常 UI 登录后的合成会话在真实 MediaRecorder/ASR 上完成两次长按空格，松开后正式接口均返回 201，响应耗时 945/1206ms；转写原样插入光标位置，已有草稿保留，短按空格只输入一个空格且不发起录音。空草稿完整显示“输入想法，按住空格说话”。
- 真实专项运行在 4d044c56f33ffd07c2c90b8e3e8efe32c86e60dc，合成中文音轨 4.702375 秒，约 5 秒采集包含末尾重复片段，只证明关键词及原样回填，不代表全文准确率、人声、物理麦克风、其他浏览器或完整四步教学验收。没有拦截或固定 ASR 回复；未观察到自动学习发送/收录等非读取 HTTP 请求（排除 ASR），不代表数据库零写入。首次驱动错把正常 201 限定为 200 的失败保留，依据现有接口修正测试断言后重新通过，产品代码未因此改动。
- 专项证据 /private/tmp/issue995-space-voice-real-2026-10-05T07-25-59-938Z-metrics.json 与同名前缀六张输入区截图；阿磊指定测试聊天独立复核未发现该桌面最小语音链路新增发布阻碍，审查 /private/tmp/xiangyang-acceptance/oct05-space-voice-evidence-review/REVIEW.md。准备会话的 SSE 完成观测未成功，随后正式 coaching GET 200 证明地图持久化，不能写成 SSE 完整验收通过。
- 同步最新 main 2aa6d184968c1b61b1d675b6765488de87d91983 后的 aafcb464f7e56a9bf276ac31e315b6d4ee154b53 默认部分门禁失败：后端/前端 student-learning、数据库与双构建均通过，浏览器 212 项中 210 通过、2 项失败。teacher-mobile/manual-mobile 的图片加载等待在 active 框不存在时提前成立，造成 locate 数量 0!==2；定向原用例首跑 2/2 通过，确认间歇竞态。仅修测试等待、保留全部数量及业务断言，最终提交门禁结果追加到 Issue #995。失败日志 .runtime/local-ci/20261005-153918-62715，不构成发布证明。
- 最小竞态复现：临时测试副本将第二张合成上传响应延迟 200ms，原等待的 teacher-mobile/manual-mobile 两项均复现 locate 0!==2；修正等待后同条件 2/2 通过。真实测试文件共享该等待的十条入口流程 10/10 通过，0 跳过，node --check 与 git diff --check 通过。只要求原图有效、上传/框选忙态解除和实际对应入口可用，没有增加超时、修改产品代码或降低业务断言。证据 /private/tmp/issue995-photo-mobile.verification.json；默认部分门禁待对最终干净提交重新执行。
- 干净提交 a36209c30044b5899e06a08f425eeca9553c540a 的默认部分门禁（.runtime/local-ci/20261005-160258-58133）保留另一失败：数据库25/25、后端525通过/15既有条件跳过、前端274/274及双构建通过，浏览器211/212通过，原两条框选竞态通过。唯一失败是390×844收录进度已显示，但collect请求尚未进入夹具，releaseCollection仍undefined；并非触摸接口失效，也并非四次verify未完成。
- 最小对照在临时测试副本以原生XHR发送门闩暂停collect：原用例稳定复现undefined，修复版同条件1/1通过；真实八尺寸/主题8/8通过，保留两次390px实际CDP触摸、忙碌滚动、四次核对与收录顺序及完成态。仅点击前建立并等待精确collect POST请求，未等待被夹具暂停的响应、增加超时或修改产品。证据 /private/tmp/issue995-review-scroll.before.verification.json 和 .after.verification.json。首次尝试暂停verify的诊断超时保留，不把它记作竞态复现。
- 同文件补拍分支的旧.capture-pages选择器已存在于teacher核对页，不能证明resume请求到达。原390px缺材料用例在精确resume发送门闩下稳定复现calls为空；同样补点击前精确method/path/action的请求等待后，门闩1/1、四个teacher/collect缺材料/模型证据分支4/4通过。两处合计仅新增四行测试，无产品或超时变化，独立只读审查无阻碍。汇总 /private/tmp/issue995-photo-two-entry-request-waits.verification.json。临时驱动字符串替换误处理$$eval的失败保留，修正驱动后仅重跑该门闩一项。

- 20c136cc920fafd84091cb98f9a4ab6ac60b86c2 的默认部分门禁通过：数据库25/25、后端525通过/15既有条件跳过、前端274/274、双构建及真实组件浏览器212/212，日志.runtime/local-ci/20261005-162849-35518；已推送PR #1034并向Issue #995记录，尚未合并或部署。
- 同步main bce5b137（#1018）后，按新验收合同和独立PR审查门禁归档本PR局部AC-01至AC-05、检查映射、脱敏真实ASR指标与两张合成输入区截图。八份相关源文件与4d真实路径逐字节相同；只支持对应局部证据复用，不代表新后端组合、最终提交或生产完整验收。新干净提交门禁与实际发布仍待追加。


## [2026-10-05] fix | #995 默认核对展示原作答并补当前单题验收

正式独立审查发现简化核对卡只显示题干/选项、没有原作答，且历史单题证据缺运行时指纹。仅补默认原作答行，复用安全富文本渲染，空白与未识别分别提示；不加操作、参考答案或调整两栏和四步页。定向DOM红绿、当前单题一次最终确认至持久地图的真实复测和精确提交部分CI分别记录于对应验收文档与Issue，旧运行版本和限制保留，不将其改写为新版本完整路径。


## [2026-10-05] test | #995 单题精确版本实测归档及手机编辑点击闭环

run025在8497aa0e五产品源冻结状态下真实修改题干/原作答，唯一最终确认后持久地图与刷新读回通过；SSE首驱动观测中断、原作答首次漏定位和元数据不一致保留，独立只读续核0新模型请求，不改写原失败或后端组合归属。8497默认CI浏览器209/212，手机3个编辑用例点击修改中心被固定收录栏遮挡；锁定构建红0/3、仅补测试真实滚动和命中检查后正式用例绿3/3及独立点位3/3，产品源不动。正式门禁与发布版本另记Issue；未自动关闭或代填验收。


## [2026-10-05] fix | #995 空识别原作答提示不推断学生未填写

d84默认前端模块274/274、构建及浏览器212/212通过后，独立审查以真实run025反例确认新增显示问题：模型裁图漏作答而返回blank，不能在核对前显示学生“未填写”。仅改这一句为未识别到原作答、请核对原图，不改状态、题框、业务命令或版面；旧OCR失败/原报告保留。新DOM最小红绿及精确版本纵向单题验收、正式CI另记，不挪用d84证明。


### 2026-10-05 #995 当前单题与语音局部修复最终证据

- b723b60b 默认部分门禁 .runtime/local-ci/20261005-182558-89866 全部PASS：frontend-student-learning 274/274、构建、browser212/212且0跳过；可信基线d84e6625，没有全量或后端重跑。
- 指定测试聊天run026以相同五产品SHA、冻结4d后端，新合成单题普通修改、字段保持焦点、唯一最终确认，完成独立地图DOM/正式GET/刷新同一持久结果，UI路径1/1。当前空识别提示正确；首次原作答0/1、后端answerStatus不一致、rawSSE观测缺口继续单列失败，不称官网/教师人工验收。
- 归档白名单摘要/独立代数复核与4步骤图；旧024/025原版本/失败保持。产品不再修改，归档提交默认门禁及新Standards/Spec后按既有授权仅发布前端静态；Issue保持开放。


### 2026-10-05 #995 指定本teacher上传继承一行修复

- 4b763245正式Standards通过，Spec发现目标本丢失及当前多题真实证据不足；在Issue5992989099记录后修复。
- 后端已支持teacher带目标本/切换保留；PhotoStudy.ensureBatch仅传现有requestedNotebook，保留指定本，版面/后端/旧批次不变。
- 受控旧构建选本红、无本绿；修复同私有构建7/7绿且0跳过，真实请求驱动目标本夹具，上传/同批切换/单次收录/刷新保留7。归档notebook-inheritance-20261005-dom.json。
- 后续干净提交默认部分门禁及指定测试聊天027单题/028真实两题，冻结最终指纹后再正式评审发布。仍未合并/部署，不关闭Issue。

## 2026-10-05 Issue #995 当前源码真实局部复测

干净a5f3d54d的一行指定本继承修复默认部分CI通过：frontend-student-learning274/274、build、browser214/214零失败/跳过。委托既有测试聊天串行真实run027/028，单题普通修改唯一确认进入原四步/GET/刷新，两题指定本默认teacher上传继承41、取消一题普通修改一次收录，目录4→5、回执/刷新无重复。精确五源指纹、白名单摘要、完整地图AI复核和15步骤图归档于docs/acceptance/photo-two-entry；原027SSE观察缺口及028首次原作答1/2保持失败边界，冻结4d后端不冒充当前组合/生产验收。此轮证据归档修正PhotoStudy当前指纹、保留024/025/026历史版本；未修改产品、模型、后端或服务。Issue不关闭；合并与前端静态发布另按精确SHA证明。


## 2026-10-05 · #1013 / PR #1024 同步已合并主干的局部整合准备

- 在初始干净 `128a70d5` 的独立临时工作区同步固定 main `5d62debe`，不覆盖当前本地英语环境及教师词库在制改动。仅解决双方日志追加和隔离 PostgreSQL 测试变量追加两处文本冲突，保留双方完整记录及 AI_METRICS_TEST_DATABASE_URL、VOCABULARY_LEARNING_TEST_DATABASE_URL 两类真实隔离回归配置。
- 保留 telemetry、vocabulary 两项迁移及拍题升级测试链；原序冻结、失效恢复、暂停迟到请求、历史 mixed/NULL 词序兼容保持原实现，无新增学习语义。本阶段只准备可评审补丁并核查差异、Shell 语法与内容保留，不运行正式 CI、业务测试或构建，不把旧提交的通过结果当作联合版本验证。
- 整合后的部分 CI 与独立评审由根任务串行安排；本阶段未提交、推送、合并 PR、部署、发布教材或关闭 Issue。教材真实缺口及教师/学生完整路径未验收限制保持。范围记录：Issue #1013 comment5994519660。


## 2026-10-06 · #1013 / PR #1024 原序来源 canonical 校验及旧轮次兼容

- 按 Issue #1013 comment5998847431 的已批准最小范围，新增同一词汇模块内纯 V1 canonical helper，catalog 初始化统一解析 sourceHash；不新增表、迁移、状态所有者、接口或平行学习流。固定字段顺序、原数组出现顺序及精确字符串以 JSON.stringify/UTF-8（无 BOM/末尾换行）形成序列摘要，PDF/来源产物校验独立保留。
- 两册当前 canonical 摘要 fcf2a2145b0434a0403f7573c6a626aa76b170b4d97ad0676590d60a4642d3b3 / c2930aef35878fe12c81a00fd5bbe8e98b78390601b76b6176cc5161a8ed0efd 仅映射到既有持久化版本 19af6fe9189e859eca13be1c57ffa427f1dbc5ac51995e366a492524c45c6513 / cb405eb65ec7a8defed7a90a62e26dcbb44552422c3b06fdf2affc4d91a096db。其他序列直接使用新摘要，不信任资源旧字面值，不使当前839词及旧轮仅因补证失效；真词头/顺序/位置/来源键/页/单元/scope变化仍触发 source_changed，保留冻结内容和已有作答。旧两个值的生产算法仍未找到，新增 recipe 不声称复现它；Spec据此准确记录历史兼容marker及新校验，AC-01～AC-07及原来源/字段关系要求不缩减。
- 最小内存诊断采用 backend 下 TS_NODE_TRANSPILE_ONLY=true node --test --require ts-node/register，先以 --test-name-pattern="原序 canonical" 运行新增7项，native red为3通过4失败；实现后一次绿前记录6通过1失败，原因是测试的实例catalog注入被真实事务内新建服务覆盖。仅改为调用同一实际 nextForLearner 投影，无业务锁变更或弱化判定，失败原件保留。定向该项1/1通过；增加全部序列字段、两册旧轮续读和数据库UUID/sortOrder不影响校验后，当前整个内存服务文件最终48/48通过、0失败/跳过。最终原始日志 /private/tmp/xiangyang-pr1024-canonical-complete-green-20261006.log，SHA e0674e58798cdf1213ecd204cf0a75653c854499068578476b4f0d4765252d0f；red日志 /private/tmp/xiangyang-pr1024-canonical-red-20261006.log，SHA 661eaea3c148c9052f053cca475b068607a7c1f0411181be7715c17b3a7044dc；绿前失败 /private/tmp/xiangyang-pr1024-canonical-green-20261006.log，SHA 61d95e28c765d03bb7f35325039a7ac5b3179357d460d79000614f5add378819。均为独立wx原生输出，不是正式CI发布证明。
- 在既有完整58词 PostgreSQL 回归中补旧hash继续读取、已有一次作答/冻结/轮次不变及真变更来源摘要的实际事务锁+服务投影阻断用例；未运行PG、未读数据库配置、未操作任何真实DB，由根任务稳定提交后的官方默认部分CI串行执行。此诊断使用transpile-only，正式类型检查、构建、CI、最终版本用户路径及独立评审尚未执行，不能将48项内存结果写为这些层级已通过。
- 新wx安全来源投影报告 .runtime/pr1024-acceptance-preparation-v3/v01-canonical-source-review-20261006.json（SHA a5563be5e88460dfb543cb7fdace21d123d448a92a9df45bf84e63f7538d8eac）及同名md（SHA 5f8162639acb497e82d41ec82e87aa14698e85003d4d4e1a0e3cb8586b549648）绑定基线31e250d2与五实现/测试/Spec源SHA；独立来源白名单投影与运行资源逐字节一致，839次出现、5034字段比较、0差异。两册资源SHA与此前原始提交完全相同，原V01 not_verified报告json/md字节与原SHA不变。source exporter首次根目录ts-node preload失败发生在任何读取/输出之前；修正为显式backend运行依赖后完成，不修改旧产物、报告或源哈希。只读取已授权公开词头/位置及opaque digest，不打开教材PDF正文/图像、不读凭据/真实学生数据，不运行模型、API、服务、CI或Git写入。
### 2026-10-05｜#1020 最终独立评审边界修复

- 关联 #938、#1019；保留 AC-01 至 AC-07 合同。固定候选 `88d48604` 的独立评审发现重复参考字段、默认私有求解失败自动换模型、配置教练未恢复完整图片上下文三项 P1，本轮仅修复这些原范围内缺陷。
- 单选参考协议拒绝重复键；默认单选独立求解首调用失败进入待核对，不自动换模型判分；一般聊天原有模型回退保持。配置教练复用 ConversationContext 的同会话图片快照、首图/最近图选择、未完成图片与完整题面预算规则。
- 新增对应实际 Adapter 请求与失败回归；最终验证按新精确 head 统一记录，旧真实运行及失败不改写。私有原始输入/回复、保存刷新回读与版本证据将经白名单脱敏后提供最终独立评审，不能仅依赖 Issue PASS 摘要。
- 仅运行受影响部分 CI，不执行全量、不部署、不关闭父 Issue；最终独立评审及合并门禁尚未通过前保持 Draft。

### 2026-10-05｜#1020 最终教练数量与过程证据修复

- 关联 #938、#1019；`90da1d51` 的真实模型 006 四条流程完成、语义三通过一失败。电路首答及质疑将学生的总电流当成另一支路，并由结果推测对调过程；原始失败与完整回复保留，未合并。Issue 1019 comment5994423413 / 938 comment5994423932 记录失败、修复范围和边界。
- 仅调整既有核验提示、历史提醒和平台答错策略：认可实际尝试，不评价未展示思路；有逐字学生步骤才定位偏差；按量名、符号、单位对应核对总量与分量，不重配学生标注、不从数值猜对调等过程。未将本次题目数值或独立标准答案写入提示。
- 新增及增强实际流式/非流式模型请求回归四条修前均失败，修后交互协议二十条全部通过，保留原文与请求顺序检查。该确定性检查不替代新精确 head 的真实模型复验。
- 错题 006 已自动首识别 ready，私有执行器随后等待旧按钮失败，未核对收录或完成四步；承接新 UI 的自动首次识别后重验，记录实际裁剪，不能称有全框 PATCH 或将旧失败改成通过。后续默认受影响部分门禁、真实模型与恢复路径、最终独立评审均按新版本记录；不全量、不部署、不关闭 Issue。

### 2026-10-05｜#1020 练习完整 JSON 与来源查询上限闭环

- 关联 #938、#1019；`b17dd80e` 的正式独立 Standards 通过，Spec 阻断 AC-05 截断外层子对象被通用解析器接受，以及 AC-01 旧客户端超限拒绝缺回归。原始报告及修复范围记于 1019 comment5995325690 / 938 comment5995326347；PR 未合并、恢复 Draft。原 b17 的部分 CI、007 模型语义、四步及真实恢复通过证据保留为该版本历史。
- 练习初稿/唯一修复稿改为独立整包 JSON 解析，保留已约定的完整 JSON 围栏，再执行原校验；图片识别的对象抽取不变。仅固定 json.invalid 原因码，无异常原文；单次修复、24000 预算及模型停止边界不变。
- 新增六条实际服务用例修前五失败一通过，修后练习 spec 51/51。两稿坏保留 pending 原回答/requestId、题目、消息、阶段、版本，评估计数为零；完整合法修复只写一次评估。包括嵌套截断、修复稿截断、错 schema、围栏内截断和围栏外解释。
- 仅补旧客户端真实绑定函数的三条边界：201 候选即使唯一匹配也拒绝、200 候选唯一合法仍绑定、显式消息 ID 不受 legacy 上限影响；既有生产逻辑通过，完整绑定 spec 11/11，未伪造红灯。
- 后续以新精确 head 执行默认受影响部分 CI、008 真实模型/错题与新恢复记录，再执行 fresh 双轴审查；不缩减 AC-01 至 AC-07、不改题集或独立答案、不全量、不部署、不关闭 Issue。


### 2026-10-05｜#1020 首次教练回合核验提醒与模型传输闭环

- 关联 #938、#1019；`cb1ce690` 的默认 backend-student-learning 部分 CI 616 通过、15 条件跳过，报告独立 PostgreSQL 专项 38/38。但真实 008 电路首次首评与计算冲突、无过程猜支路看反，AC-04 FAIL；完整首次/追问/回读及失败判定记于 1019 comment5995889144 / 5995889807 / 5995890247 / 5995890699 / 5995891177，不能沿用 007 通过。008 错题四步及反思 14 响应字段相等保留为该版专项，不替代 AC-04。
- 已确认真实无 KB 的普通教练首图走 rawConversation，尚无助手历史时原条件跳过末尾核验提醒；平台 Seven 固定人格在此入口提前 return，不能当作该次已证实根因。仅改为每个启用题卡的教练回合追加既有提醒，并统一可披露时先给可复核依据/各量值，再按学生原量标签比较，最后一次一致判断；不要求内部思维链，不改题值、输入、答案、私有求解范围或模型调用数。
- 移除直连普通/流式两处冗余首 system 参数，已有 messages 为系统信息唯一来源，避免 Anthropic 显式首参数丢失末提醒；不改 Adapter 对其他调用的显式 override 语义。原教学回归按实际完整 messages 验证，保留教学要求。
- 新增服务捕获十条修前八失败、真实 Anthropic 最终请求四条修前四失败；修后最小三份测试 41/41。真实 Adapter 至 mock loopback fetch 的最终 JSON 保留头规则/末提醒各一次、所有用户/图题上下文和顺序，每调用一次 fetch；该证明不等于模型教学语义通过。
- 后续新精确 head 默认受影响部分 CI、009 真实反例/错题/恢复与 fresh 独立双轴门禁仍需执行；008 失败不覆盖、不改预期、不全量、不部署、不关闭 Issue。008 独立 review 曾补身份元数据后重构，操作记录明确未采首次 bytehash；原模型结果和失败判定不变，不宣称该 review 原件从未写入。


### 2026-10-05｜#1020 普通核对的错因/反思偏好边界

- 关联 #938、#1019；`ff257f09` 默认 backend 部分 CI 2585 通过、72 条件跳过、报告 PostgreSQL 38/38，但009真实五维20项17通过3失败。电路无过程数值重配及假设错因二选一，算术追问反例链计算错误仍出现；首次与后续原文/判定记于1019 comment5996351372 / 5996351844 / 5996352384 / 5996352929 / 5996353680，失败概述及首次识别实际区域在comment5996378650。不将流程或CI通过当教学通过。
- 真实合成会话1036的学习偏好含逐题说明错因/结束反思，并在无KB的rawConversation中作为projectInstruction；提醒已经每轮生效，不能再归因缺失提醒或未进入的Seven底座。只增加共享核验约束：按学生原标签的目标量比较，他量同值不能肯定该标注；只有结果时原因待确认，请实际原式，不假设错因二选一。正确解和必要依据已说明差异时不为填满固定栏目加额外错误代入或自造路径，本轮仅核对不推进未请求环节；实际过程仍可正确诊断，阶段披露不变。
- 新增普通/配置、非流式/流式四条真实Anthropic最终请求捕获，保留原teacher/project偏好、用户/历史原文及顺序，末系统证据边界高于格式栏目。新增四条修前全失败、修后目标spec 38/38、零跳过；不新增模型调用、不注入题值或独立答案、不扩原生单选私有求解。此证据只证明传输，010真实语义仍需复验。
- 009错题首定位四框都在页眉、识别needs_review正确阻断，无收录或四步，首次失败保留；四步合同可验证真实人工调框后一次显式重新识别/核对，须单列人工修正，不能以补oracle或勾完整性掩盖。自动定位专项继续pending。恢复新故障窗口尚未执行。
- 009电路原独立notes对OCR保存位置有错误warning，后续只读更正证实user sources.coachImageRecognition保存完整题面；不覆盖旧notes或改变teachingFAIL，新附录单列真实位置与哈希。后续新head部分门禁/真实反例/错题/恢复/fresh审查仍按原AC01-07合同；不全量、不部署、不关闭Issue。

### 2026-10-05｜#1020 明确答案请求与新题介绍一致性

- 关联 #938、#1019；`f96e03ed` 默认 backend 部分 CI 2589 通过、72 条件跳过、报告 PostgreSQL 38/38，但010真实四流程完成后五维20项17通过3失败。首次6234明确要求答案和理由仍只给提示，首次6228把正系数新卡介绍成负系数题；后续正确或唯一正确选项不能回填首次。原首问、全部回复及独立判定保留在1019 comment5996909967 / 5996917512 / 5996918184 / 5996919114 / 5996919825，修复目标先记于comment5996767083。
- 原明确答案请求规则仅在头部，末提醒缺少本轮请求与提示偏好优先级。共享反馈边界只新增两条：普通对话允许披露时，学生明确请求答案和理由优先教师/会话提示偏好，先完成本轮请求，再按学生意愿可选出题；新题介绍的题干、选项、符号和条件与实际JSON一致，不可靠比较省略，不改题卡迁就介绍。正式阶段披露规则保留，不注入题值或独立答案、不增加调用、不扩私有求解。
- 新增普通/配置、chat/stream四条真实Anthropic最终请求捕获，原教师偏好、学生原话与历史顺序保留，头部/末规则完整且每次一fetch。原生红日志四失败，focused绿四通过，完整协议42/42、零跳过，日志均独占写入；此证明只覆盖实际传输，不宣称真实语义消除。
- 010错题本首次正常识别后完成核对、收录、四步与刷新，未执行人工调框辅助；教学内容、实际完整保存字段与过程判分边界单独核查。新最终head的默认部分CI、原四反例、错题四步、完整AC03恢复及fresh双轴门禁仍待执行；原AC01-07不缩减。首次失败不覆盖，不全量、不部署、不关闭Issue。


### 2026-10-06｜#1020 大体量原始证据的独立评审输入修复

- 关联 #1019、#938；cc5c2629 的正式合并入口启动两份评审均因CLI单次输入上限1048576字符失败（实际1688707/1688691），未开始审查、未合并。原始失败日志保留，目标先记录于1019 comment5998211628；不删除历史评论或失败证据，不使用CLI包装器、换模型或改判定规避。
- 完整捕获requirements及差异原样存入临时固定Git快照的专用只读文件；短提示仍要求核对完整PR、Spec、全部分页评论、标准、差异、真实层级和逐项AC。原requirementsHash、身份/运行配置、两独立上下文、P0/P1及漂移重核保持；同样字节另存本轮原始记录，目录冲突拒绝覆盖。
- 实际runtime回归使用超过120万字符的原始评论：修前两CLI输入超限导致1失败/1通过；修后相关6测试全部通过/零跳过。完整历史失败正文、requirementsHash与差异读取校验成功，启动输入低于上限；不支持CLI、Spec失败、运行配置/Issue/脏树漂移与超时进程回收仍覆盖。
- 本次仅脚本、其测试和文档变更，backend/frontend/OCR业务树、依赖、题集及独立答案与cc5c完全相同；已有真实模型/错题/恢复记录仍准确绑定cc5c，不改其执行版本。最终配置部分CI、源码等价与继承范围、新构建来源和fresh双轴评审另附真实结果；不声称此确定性工具测试是新增业务/生产/人工验收，不全量、不部署、不关闭Issue。


### 2026-10-06｜#1020 合法目标量方法与不完整作答状态修复

- 关联 #1019、#938；8d54d533 的精确版本真实 013 四条教练流程完成，但适用语义维度为18通过/2失败：电路数值正确，首次补充说明却误判合法等效电阻法。错题013正常四步/保存重读完成，但要求步骤与代回的开放题只填7被结构判为correct、closed并计首次正确，文字却提示步骤缺失。首次原文及失败完整保留在1019 comment5999875888至5999879386；不以流程或旧CI通过抵消内容/状态错误。
- 共享核验规则要求逐目标量检查方法适用性，不将求另一目标量的合法算法笼统判错；本轮只请求答案和依据时不自行追加假设错误操作的反例。普通/配置、chat/stream的四条完整Anthropic wire捕获在既有用例中增加对应冲突指令及头/末规则核验，原生红四失败、绿四通过，完整协议42/42、零跳过；不加模型调用、不改答案或题集。
- 错题作答只用本轮绑定题和学生原话满足全部明确要求，数值题不强加过程。固定unclear/explain错误码沿现有一次有界JSON修复；既有QuestionCoachingService单独保存反馈并保持当前题开放，必要补讲正常标hint。进度函数与每道题首response统计未修改，补齐不追记首次独立正确、不增加不同题评估数；既有幂等/CAS、暂停、显式换题和2正确/3错/5题门槛保留，无新增owner/接口/Schema。
- 真实AnalysisService到上传服务和coaching owner内存CAS回归：定向红7条2通过/5失败，同组绿7/7；新增无提示补齐及显式换题后最终dialogue文件60/60、零跳过。两稿失败保留pending、重复请求不重复记账、数值题correct/incorrect兼容亦覆盖。原生日志独占写入，最终绿SHA4ce67803dcc30e1abfcaa8c86fff1bc5a42c12d010735ebd1f832262aeac729c；修复工作树backend Nest build实际exit0。以上只是源码传输/确定性状态检查，不证明真实模型语义通过。
- 修复目标及同一owner决策先记于1019 comment5999484942、5999646251、5999705821；ARCH与SPEC-1020 AC05补充相同边界，不缩减AC01–07。新精确head的默认受影响部分CI、四条真实反例、过程不足/同题补答与保存重读、故障恢复及fresh双轴门禁仍必须执行并按实际版本附于Issue；8d54 CI不继承为新head通过，不全量、不部署、不关闭Issue。

## 2026-10-06｜#1013 / PR #1024 正常教师定位补修（尚未最终验收）

- Issue 目标：6001722996。只读 ddc 隔离库诊断：第六词 hold 被 345 条较新词条排出默认最近200列表；原诊断 SHA 8d6713cdf1a2d9c7207c2af603f805d50b0f777bb9692e5882b08ed713077057 保留，不冒充正常浏览器证据。
- 同一 course:edit 读取接口与现有管理页新增可选精确教材身份/单词查找，结果保留200上限；默认列表、发布/失效命令和权限复用。查询失败清除旧结果，防止新查找下操作上次范围的词条。
- 原查询API不支持新参数时，定向原生测试因类型不兼容实际失败（red原件保留）；实现后 vocabulary-learning.service.spec.ts 原生49/49、零跳过。log SHA edc96bee2a82ebcb82305c8d87b5548100ffed3291f26a1a88a6eaf209cf17dc。该运行仅定向诊断，不生成正式CI发布证明。
- 最新main整合、正式部分CI、实际PG、正常学生/教师纵向路径及独立最终审查尚未执行；原AC01–07不缩减，AC08/09仍pending，不发布教材、部署或关闭Issue。

- 同步已合并 #1020 的 main b48251e030b59a0f8e71374295d9f41c8381dd4d，整合提交 c67ea31a；只对独立日志追加作三方并存，双方原段落完整保留。必要修复在5f72df6e可恢复stash及独立binary patch保存后恢复，未删除stash。
- Issue6001839060记录实际PG门禁补齐目标。隔离入口只在选到版本/复习用例时建立vocabulary_专用短命库；既有权限/共享环境不变，不从外部DATABASE_URL绕过入口。PG58词用例修复1correct+4revealed原始记录误断言，并新增实际数据库显式review/有界精确查询用例，源文件7项gated PG；本阶段未执行这些PG，不把静态检查或前18项标题当作通过。
- main同步后定向内存/协议服务原生49/49零跳过，SHA e701157353f8d3bdc6f9b57a46f9d963c610d54972d51c9c4bd87bb0ba10f1d4；Shell语法与diff空白校验通过。新整合候选的统一正式部分CI、正常页面和独立最终审查仍需执行。

- b1cebcfd 默认统一部分CI（20261006-040205-56970）实际 exit1：backend/config/frontend，22文件，基线54732/local；backend2711项中2645通过、1失败、65条件跳过。词汇18项为17通过/1失败/零跳过（其中真实PG16通过/1失败），新learning7项全部通过；前端、构建和真实Chrome259/259均通过，整轮仍不得推送。原日志与独占CORE产物保留，Issue6002129505记录原生失败及最小修复目标。
- 唯一失败是旧选择题升级测试使用未登记的CHOICE-*课时，当前owner正确拒绝。仅将合成mixed fixture的课时改为合法UNIT-1，随机词身份及原作答/升级/第六词断言不变，不放宽产品guard。临时loopback PostgreSQL最小文件诊断实际exit0、2/2、零跳过，原log SHA2063cf7bd46c96f5e25d0cba20128e28a21cff4175e47b1ee361013f38615012；只是修复诊断，不构成发布证明。新提交的统一部分CI、同提交官方隔离构建及实际UI/源码验收仍待执行，原AC与人工待验范围不变。

### 2026-10-06｜#1013 / PR #1024 失效轮次与页面请求保护补修

- 既定 AC-01～07 的补修目标记于 Issue6007473356；9ecd351f 的独立门禁未通过，历史证据仍绑定其原版本。教材原序、内容失效后的停写、显式恢复与查找入口保持原合同，AC-08/09 的真实教材及人工验收仍待完成。
- 后端在原轮次 owner 内补全整轮失效校验，并将暂停恢复纳入同一学生事务锁；不增加接口、Schema 或状态 owner。定向服务 2/2、临时真实 PostgreSQL 三边界 3/3、零跳过；这些为修复诊断，正式部分 CI 将重新记录当前完整源码与实际只读事务快照。
- 查找控件使用 Element Plus 与角色主题；两条受控浏览器用例在五种宽度通过，不冒充真实教师账号验收。学生页面绑定请求的原任务、范围及代次；内容拒绝先关闭失效卡片，内部处理后续读取失败，停止旧队列，清理失效订正状态。16 条相关受控浏览器检查通过、零跳过；新增卸载边界的原生失败证明确认离开后旧响应仍发旧轮次读取，最小修复在卸载时使这些请求失效。
- 207f74c1 的正式部分 CI 在发现页面边界后主动终止，实际 exit143，不是通过证明。新稳定提交仍须完成默认受影响部分 CI、同提交官方隔离构建、真实正常查找与独立最终审查；原生失败均保留，不全量、不部署、不关闭 Issue。
- 卸载边界修复后的单项浏览器诊断实际 1/1、零跳过，覆盖迟到内容拒绝及网络异常。首轮绿诊断另暴露测试夹具将教练页列表错误返回对象，保留原失败后按正式数组契约补齐三个列表；生产代码和错误检查均未放宽。

## [2026-10-06] fix | #1013 / PR #1024 部分 CI 的菜单测试使用真实点击

bfdd0a2a 默认部分 CI 选择 backend、frontend：后端与前端单元、构建通过，严格浏览器 279 项中 278 项通过，词汇学习 28 项全部通过；唯一侧栏重命名用例等待输入框超时，整体失败记录保留，未签发证明或推送。该原用例独立复测 1/1 通过。菜单 helper 原先 DOM 合成 click 省略真实鼠标事件，存在与菜单关闭后焦点恢复竞争的源码依据；仅改为等待同一可见项并用 Puppeteer 真实点击、释放句柄，完整保留自动聚焦、Escape、无警告及零写入断言，修改后独立复测 1/1 通过。Issue #1013 已记录目标和边界，最终提交仍需重新运行默认部分 CI。bfdd 实际隔离 PostgreSQL schema2 九组原始事实独立核对 844/844，通过的是所声明技术边界，不是教材或人工验收；此前审核器对正常暂停结束时间的错误预期及原失败记录保留。

## [2026-10-06] test | #1013 / PR #1024 错题详情标签编辑等待真实可操作状态

99e9ea15 默认部分 CI 仍为 backend、frontend，后端与前端检查、构建通过；浏览器 279 项中 278 项通过，已修侧栏重命名及全部 28 项词汇用例通过，新唯一失败为错题标签编辑按钮可见后立即读取尚未出现的 textarea。原单例独立复测 1/1 通过；真实 Chrome 受控标签 GET 屏障证明原图与标签独立加载、可见禁用按钮提前点击不进入编辑，释放请求后完整原用例通过。仅在原用例增加按钮 enabled 和 textarea visible 两个等待，保留全部原断言、视口、数据及 5s/45s 超时，修改后单例 1/1 通过。Issue #1013 已补充目标及原生事实；整体失败及诊断原件均保留，未签发证明或推送。99e9 PostgreSQL 九组原件独立核对 844/844，仅对应当次版本；新提交仍需默认部分 CI 和固定版本实际验收、独立评审。未改产品错题逻辑或降低 AC01–AC07、教材和人工验收门槛。

### 2026-10-06｜#1013 / #1024 管理员失效与旧页面读取并发修复

- ae519 默认部分 CI 原生通过（backend、frontend；浏览器 279/279 零 skip），之后真实临时 PostgreSQL 复现管理员先失效、旧作答再覆盖 stopped/失效标记的竞态；原生 1/1 FAIL 与完整合成十集合原件保留。目标记录 issuecomment-6008957101。
- 保留 learner 事务锁，按数据库 hashtext 键顺序取得 active ordered 整轮冻结词共享事务锁；ordered start/recover 合并整书稳定身份、锁后重新读取与规划，未锁新身份拒绝并原子回滚。管理员同词排他锁保留，不更改 Schema/API/教学规则；不扩大 mixed/targeted、公用 plan/pause 会话元数据的并发保证。
- 真实当前词与后续冻结词竞争两项 2/2、原词汇 PostgreSQL 12/12、服务行为测试 52/52，均原生 exit 0 / 零 skip；实际 pg_locks/pg_stat_activity/阻塞 PID 证实管理员等待，失效后旧作答 400 且十集合不变。
- 真实 Chrome 受控 fixture 复现正常离开/重入后旧 plan 删除新 roundId、旧 start 响应改写新 URL，原生 0/2 FAIL；前一次监听器自阻塞超时单独保留，不作产品反例。目标 issuecomment-6009071027。
- 在原读取代次上核对页面卸载、外层 plan 回调与开轮响应；保留正常离开、既有卡片拒绝保护、模板与样式原字节。原失败 2/2、词汇浏览器 30/30（含原28项）及前端实际构建均通过；它们为受控 fixture/定向验证，不能代替正式部分 CI 或正常账号真实 HTTP/DB 验收。
- 上述新改动尚待新 clean 提交默认部分 CI、正常隔离五宽页面与独立 Standards/Spec；5194 被另一项目占用，未获停止它授权前不抢占。未推送/合并/部署/关闭 Issue，AC08/09 教材与人工教学验收仍未完成。

### 2026-10-06｜#1013 / #1024 教材复核浏览器测试隔离不同身份

- 4cfe 默认部分 CI 的 backend 2,654 项通过、65 条件 skip，独立 PostgreSQL 38/38；前端教材复核测试因不同模拟身份共用同源 localStorage，触发跨标签角色同步和反复刷新。只读观察四页一秒 document/auth 请求及源码链，随后经官方串行控制器取消，原生 exit143、无残留进程/锁/通过证明；取消原件与该版本 PG 844/844、补充并发402/402原值核对各保留自己的版本边界。
- Issue6009436177 先记录目标；仅让 denied、regular 与 visitAs 角色使用独立 BrowserContext，visitAs 结束关闭其 context，保留生产登录同步、原 mock/断言/路由及60s超时。单文件真实 Chrome 原生5/5、零 skip，8.94秒结束，log SHA979c326570c2b49aa585ac3fb92110b77c6ffba322acf4baf17233d6f4b170c7；新提交仍需默认部分 CI、正常隔离页面及独立最终审查，未推送/合并/部署/关闭 Issue。

### 2026-10-06｜#1013 / #1024 按要求迁移隔离验收前端到 5184

- Issue6010504782 记录阿磊提出使用 5184 的调整；原官方启动拒绝同实例的业务端口变更，原生 exit1 保留。只将实例配置前端端口从5194改为5184，未读取或输出私密配置内容，未同步或重置数据库、未停止旧端口的 saas-web。
- 官方租约增加显式 `start --inherit --rebind-frontend`：仅原任务已释放的同一实例，保持 PG/后端/OCR/gateway/快照身份，探测新端口及原应用，允许不再探测已释放的旧前端端口；仍拒绝隐式迁移、他人任务、其他资源变化、占用和快照漂移。原失败定向3项中2 FAIL/1 PASS保留，修复后包含真实 CLI 子进程凭证的4/4、零 skip通过。
- 待当前干净提交默认配置部分 CI 与官方新入口实际启动；旧端口与旧 head 的证据不重标为当前验收。英语业务源码未改，正常页面/独立DB前后对照与最终评审仍待完成，未合并、部署或关闭 Issue。

### 2026-10-06｜#1013 / #1024 固定快照的可审阅截图补证

- Issue6016525596 先记录目标：最新 Spec 的 AC01–07 全部通过，Standards 因固定快照未包含截图像素而 not_verified/P1；旧通过、超时及登记失败保留原身份，不用旧报告绕过新阻断。
- 原字节加入 2ff8 已采集的 30 张学生两主题五宽三状态 PNG 和 5 张实际管理员查找表单 PNG，35 张 SHA 与原记录一致；清单保存原 head/tree、采集路径、视口及像素尺寸和角色边界，不重标为新执行。业务 backend/frontend 子树未改，真实教材与英音人工验收仍 pending。
- CI 只登记该确切证据目录中 35 个命名 PNG 与 manifest.json；未知文件、脚本及相邻目录仍阻断，规划器本身仍需 config。定向边界测试 26/26、零跳过；稳定提交默认配置部分 CI 和新的固定快照独立门禁仍待执行，未合并、部署或关闭 Issue。

### 2026-10-06 PR #1024 恢复主按钮点击区域补修（关联 #1013）

- 固定 3f7 的 Standards 在实际原图检查中发现恢复按钮仅 32px，违反 design.md 的 44px 要求；该次官方入口退出 1，Spec AC01～07 通过，保留原报告身份。
- 在已有恢复浏览器用例增加 garden/smart-blue × 五宽的实际点击区域、可见性和无溢出检查；原样式定向运行 0 pass/2 fail，两个主题均实测 172×32px。
- 只扩展现有最小高度选择器覆盖 content-pending 的 recover-round；原恢复、暂停与内容逻辑不变。修复后同一定向浏览器运行 2/2 pass、零跳过，覆盖 10 个布局。
- 目标与验收先登记于 #1013 comment 6016930731；正式部分 CI、当前正常只读原图与最终独立评审仍待执行。不部署、不关闭父需求，不冒称 AC08/09 完成。

### 2026-10-06 PR #1024 恢复按钮真实原图补查（关联 #1013）

- 官方 5184 staging start 原生 0，保留原隔离数据库；修复采集版本 3c19244a3e53938e703759b301ef0c15ae567ca2 / tree eb52d1b034eb82537c665278f53099009fe6567b。
- 初次正常只读观察因 helper 等待重复 GET 原生 1，保留失败；v2 在完整限定 data 与失败前相等后正常采集原生 0；v3 在与 v2 后 data 相等的基础上，浏览器重新采集可见区域原图原生 0。未重置、未学习写入、未编辑图片。
- 合成学生 472 正常登录及正式入口真实 pending；两主题五宽 10 张原图，恢复按钮均实测 172×44px、可见且无横向溢出。限定学习事实前后完整 data 相等；正常登录和自动访问统计不冒称全数据库只读。
- 十张原 PNG 共 796,386 字节，固定清单 SHA256 067d3025a1d0c31ccc7e0903c3d6a3d38eb7505ad5d45fe895239b242de2f612；完整安全 UI/HTTP/几何记录及前后限定学习事实随 Git 快照保存，原 35 张历史图未修改。
- CI 文档登记仅扩展本目录十张确切图名和四个确切 JSON；未知相邻内容仍阻断。当前后端源码未变，前端源码仅一行 CSS；正式配置/前端部分 CI 和最终独立审查仍待执行。不部署、不关闭 #1013，AC08/09 待真实人工验收。

### 2026-10-06｜#1035 拍题四步耗时定位

- 拍题独立四步页的学习地图、普通流式对话和练习中非流式文字追问共用浏览器生成的 trace，分别观察浏览器、服务和模型耗时；自动题框定位与逐题识别改用独立操作名。继续复用 `ai_call_metrics` 与管理统计页，报送由本人会话授权，失败不影响已保存学习结果。
- 新增仅约束 `photo_client_%` 指标的部分唯一索引；先迁移后部署，旧客户端与旧识别操作兼容，回退时可保留索引。完整兼容、迁移与回退顺序见 ARCHITECTURE.md 的 #1035 段。
- 本地定向单测、真实浏览器及隔离 PostgreSQL 已验证地图、普通聊天、练习中追问、重复/非法/越权报送和中断记录；最终版本的默认部分 CI、独立双轴审查与 PR 结果仍须按实际完成情况写入 Issue #1035。本项不含生产部署或真实模型速度/识别质量验收，Issue 保持开放。

### 2026-10-06 PR #1024 合并前同步最新 main / #1036（关联 #1013）

- 866fb6db 默认 config/frontend 部分 CI 实际通过：config244/244，frontend648 pass/323 skip，独立 Chrome282/282零 skip，构建通过；推送、签名及精确 SHA 验证成功。
- 官方 merge fetch 检测 main 从 b48251e0 前进至3613e7a511d185630c38624a05ecd1ec1baedbeb（已合并#1036拍题三层耗时），原生退出1，在独立审查与合并前停止，未冒称通过。
- 同步目标先登记 Issue6017376464。PROJECT_LOG 两边原始段落并存；CI 规划器分别保留拍题 PNG 与英语严格原图/JSON 登记。自动整合的 PG 脚本同时保留词汇短命库门禁与新增拍题指标索引；shell语法通过。
- 同步前后 vocabulary 后端及词汇页面/地图/API 源码相同；公共 request 的原默认 Axios 前缀原字节保留，仅增加已合入 main 的拍题专用导出。规划器定向26/26零 skip，非正式 CI 证明。
- 整合提交仍需新身份的官方5184正常只读页面、默认实际 config/backend/frontend 部分 CI、可信签名和固定 Standards/Spec。原3c/866f证据保留原身份，不声明整棵 backend/frontend 与更新后的 main 相同；不全量、不部署、不关闭父 Issue，AC08/09继续待人工验收。

### 2026-10-06 PR #1024 最新 main 整合后的正常只读复查（关联 #1013）

- 实际采集 a0c8e8e8533b77dc0c4bcec166776e964eca0a14 / tree3daf34b47e437448c495d14d3654256957681d7a，已包含 main3613e7a5。官方5184启动0、保留原数据库；现有合成学生472正常登录与正式失效入口，两主题五宽十张原图均172×44px、可见且无横向溢出。
- 初次整合版入口等待超时原生1，保留失败；完整限定 data 与失败前相等后，同一正常路径复查原生0。零学习命令，完整前后限定学习事实相等；登录/自动访问统计不冒称全数据库只读。原3c/2ff8图保留历史身份。
- 新十图原字节796,386B，当前清单SHA256 9f7fe870e78da4c0513e974c8282c9a475e750446ae4dfb24e3f1448be6fab40；安全完整UI/HTTP/几何和限定前后原值入固定快照。词汇源码与866f相同、原默认Axios前缀保留，整棵源码因main拍题改动而变化，不用旧整棵树相等冒称新验收。
- 文档范围只增本目录十个明确merged图名及四个JSON，其他未知内容仍阻断。最终提交默认config/backend/frontend部分CI、可信登记及完整独立审查待执行；不全量、不部署、不关闭#1013，真实教材/人工英音AC08/09继续pending。

## [2026-10-07] fix | #984 七上数学回顾候选的固定恢复与教师复核边界

补齐七上数学 `1-6`、`2-5`、`3-4`、`5-4` 四段“回顾与思考”的固定私有候选，并将三角形候选以教学主题、知识点、题目和原书图的关系供教师复核。Teaching Administration 继续独占私有 `teacher-structure-candidates`、共同提交标记、回执和恢复状态；候选不写正式知识点、题库、RAG、AI 教练或学生事实，始终为 `pending_human_review` 与不可评分。固定 ingress 先持久化回执和恢复状态，再暴露 sidecar；重复导入、中断恢复和共享 immutable 素材引用均按同一回执与逐项 CAS 失败关闭。实际隔离验证、脱敏证据和待人工逐条对照的边界见 #984；未部署生产、未人工批准或关闭 Issue。

- 独立 Standards / Spec 审查在 `8cebaaf9` 发现三项 P1，推送已停止：已有共同标记但缺少 sidecar 时不得补写并形成混合回执；目录读取必须把四段作为同一稳定包处理；知识点栏不得重复渲染公共原书整页。修复将不完整可见包在任何备份、回执或恢复状态创建前失败关闭；读端对 marker、四个 sidecar 和写锁做稳定验证，任一变化、损坏或写入临界区均整体隐藏；正文仅渲染独立裁图，缺裁图时复用唯一的 PDF 原书页对照。
- `932c90b7` 又封闭了“回执已落盘、恢复记录尚未建立”的中断窗口：回执或恢复记录仍存在时导入器失败关闭并保留本次不可变素材；CJS 只在无 marker、无 sidecar、四项首次写入和素材完整的精确窗口接管。真实临时私有根验证了半资产拒绝、补齐后的同回执清理两项素材和第三次零文件写入重试。定向后端 77/77 及独立恢复审查通过；正式部分 CI `.runtime/local-ci/20261007-054906-1992` 对 `backend-textbook + config` 通过。
- 同一提交的隔离 staging 浏览器/API 读回：四段为 46/75/97/158 页和 7/5/5/5 块题顺序，固定整包 SHA 合同与运行时 aggregate `orderAndRelationDigest` 共同绑定来源包和实际顺序。正式/RAG 19 项、私有 sidecar、4 组共 83 项受保护写侧均有独立前后 `{rowCount,rowSetDigest}`，每一项相同。三角形候选完成聚焦页、全节、切页和 PDF 读取。上述承诺不替代人工核对教材正文、OCR 或知识点归属；未部署生产、未人工批准或关闭 Issue。

- `3dfec66e` 补齐三角形候选“回执已写、恢复尚未建立”与“回执删除失败”两个窗口的失败关闭：两种情形都保留回执、备份和素材；同一回执条件完整后才清理，后续重试零写入。当前定向后端联合验证 77/77 通过；正式自动部分 CI 对 `backend-textbook + config` 通过，不代表全量 CI。
- `visuals/final-3dfec66e-pixel-mask/` 的 12 张真实浏览器像素遮蔽图及此前重新绘制的 canvas 图均保留为历史材料，不能作为当前浏览器结论。当前运行版本的独立读回在下节记录；候选始终为人工复核、不可评分，未正式入库或学生可见。
- `3c431817` 处理 AC-04 的中间宽度可读性：内容区收窄时教材目录顶置，避免正文被目录和原书栏同时挤压；若仍并排，规范正文/OCR 至少 385px、原书栏至少 200px，更窄时原书置于正文上方。隔离真实浏览器在 1024 实测正文/OCR 412px、原书栏 200px，在 1440 为 498px、250px；两种宽度均保持 OCR 与原书同屏，候选边界和只读写侧不变。
- `c6132a62` 补齐 AC-01 的教师读取路径：教师只有同时具备 `course:view`、`knowledge_base:view` 与对应教材知识库授权时，才能只读查看教材候选及原书；无授权教师和普通管理员保持拒绝。旧知识点审批写入继续限于超级管理员或具有 `course:edit` 的授权管理员。隔离真实浏览器读回仍显示四段候选为待人工复核、全题不可评分，且受保护写侧零写入。
- `928a2f28` 关闭多角色写入窗口：旧知识点审批接口按当前激活角色再次限制为 `admin_super` 或 `admin_authorized`，因此教师身份即使同一账号另有管理员归属且带有编辑权限，也不能绕过只读边界。后端定点回归 28/28 通过；最终隔离浏览器读回绑定该提交，四段候选、OCR/原书同屏和受保护写侧结论不变。

### 2026-10-07｜#984 当前运行版本证据重采集

- 旧 `3dfec66e`、`928a2f28`、`a9868393` 与 `013857bb` 的浏览器/权限材料均保留原始历史身份，不再作为当前结论。`947bfbed09acce43f1acf78b105e93ffa9e6228a` 的隔离 staging 已重新启动并完成真实 API/浏览器读回：四段候选分别为 46/75/97/158 页和 7/5/5/5 块题，保持 `pending_human_review` 与 `scoreable:false`。
- 当前运行版本在 320/390/430/1024/1440 五种宽度均完成节点切换、刷新和重载且无横向溢出；1024 与 1440 均完成 OCR 和原书同屏。三角形流程完成聚焦、全节、页 9→10 和 PDF 定位。同一临时多角色账号实际完成退出重进及 `admin_super → admin_authorized → admin_super` 切换；四个阶段的 API 与 DOM 都读回人工复核状态和不可评分。
- 当前激活角色实测：自定义角色即使同账号存在管理员归属，列表/候选/原书均 403；无教材知识库授权的有效角色列表为 200/0、候选与原书均 403。正式/RAG 19 项、私有 sidecar 与 83 项学习/AI 教练/练习/词汇受保护写侧前后相同，浏览器没有非读取写请求，临时鉴权夹具已清理。
- 四段的提交后 `disconnect` 故障注入在祖先 `8de2fe4` 的私有文件系统完成：同一 receipt/backup 恢复四段并删除本次创建素材，重试为 `fileWrites=0`、`databaseWrites=0`。三角形回执恢复在 `013857bb` 重采集；两项均不连生产数据库。当前脱敏证据、16 张真实浏览器像素遮蔽派生图和适用边界见 `docs/acceptance/issue984-textbook-review-evidence/`。仍未人工批准、正式入库、学生可见、合并或生产发布。

### 2026-10-07｜#984 发布前教材固定入口校验

- 国内发布在归档、依赖安装、数据库备份和迁移之前，只读校验七上数学三角形与四段回顾候选的受限回执；无回执时校验固定 ingress 的精确三文件、哈希、目录和符号链接。无效回执、缺失、额外文件或哈希不符均失败关闭，避免先执行耗时发布步骤后才发现教材候选无法导入。
- 两份候选回执同时前移校验 PDF 与 manifest 的固定 `sizeBytes` 和布尔 `createdByThisRun`，与后段私有原件校验一致；缺失、类型错误、非正值或字节数不符均在发布前拒绝。辅助结构复核脚本也纳入教材模块 TypeScript 检查。本修复不改服务器权限，不写正式知识点、题库、知识库/RAG、AI 教练或学生侧。

### 2026-10-07｜#984 九年级教材可调用复核版发布入口

- `teacher_reviewable` 入口仅接受已固定的九上数学（KB 70/课程 78）与九年级全一册英语（KB 73/课程 81）原书哈希。版本编译为 ready 后，受控同步课程目录、唯一活跃教材 binding 和课时级待复核来源锚点；版本或目录不匹配、已有不可替换知识点时失败关闭。
- 该入口使待人工复核教材可在教师复核页、课程和 AI 教练读取，但不自动创建题库题目或可评分题目。细粒度数学公式/图形和英语活动级知识点仍待人工复核；生产导入和真实 AI 教练验收尚未执行。

### 2026-10-08：#984 九年级教材发布一致性修复

- 待复核 HTTP 导入额外要求既有 `course:edit` 权限，原书目录按固定指纹校验；占位点和既有来源锚点用完整内容校验，拒绝覆盖教师改动。
- 课程同步加入版本晋升的同一数据库事务，任何同步失败都回滚本次课程与 ready 指针写入；活跃绑定替代仅由九年级受控路径显式开启。
- 临时工作目录中断后不可用，代码恢复到项目内固定工作目录；此前 CI 结果未用于当前发布证明。生产上传、页面截图和实际 AI 教练验收尚未完成。
- 当前固定工作区的导入、版本与绑定定向回归 46/46、TypeScript 检查及后端构建通过；真实 PostgreSQL 事务回滚与正式发布证明仍待本轮受影响组件 CI 确认。

### 2026-10-08：#984 部署前审查补齐既有内容与精确来源保护

- 发布前独立审查发现占位课时正文未纳入保护、目录指纹未覆盖页码、旧绑定未完整核对原书/小节。补齐 `content`/`lessonContent` 检查、章节范围与小节页码指纹，以及 ready/知识库/原书哈希/绑定章节小节位置检查；错误在课程写入前拒绝。
- 恢复丢失的七上数学三角形与回顾固定验证包，字节哈希与旧合同一致；定向 22/22、32/32 通过，未修改固定合同。此前任务提交的后端组件 CI 通过；本轮保护补丁尚需新的发布证明。
- PR 代码验证与部署后 R-01～R-03 的真实生产验收分阶段记录；没有生产上传、截图或 AI 教练证据时，仍不得报告教材上线可用。


### 2026-10-08 #984 发布审查修复：实际绑定与教材身份

独立审查发现同一导入幂等回执可能返回已退役 binding，导致计划数与实际有效绑定不一致；九年级知识库和课程的共同年级/学科错配也未拒绝。九年级同步器补充两侧 `grade_9`/固定学科 code 校验，并在来源锚点写入前复读每课时唯一 active binding 与当前 document/outline/section ID；失败处于版本晋升同一事务，保留旧版。上传页面固定请求目标及详情/文件选择归属，防止退出后误报或覆盖新选择。导入定向 26/26，前端详情归属 11/11 和 build 通过；部分 CI 与独立重审仍需绑定本次最终提交执行。生产部署、上传与 R-01～R-03 尚未执行。

### 2026-10-08 #984 九年级发布专项证据

新增独立 PostgreSQL 数据库回归，使用真实晋升与九年级同步服务，在实际同步完成后注入异常，再由第二个 PrismaClient 读取：数学旧版 30 个、英语旧版 20 个活跃绑定及根投影、课程树、锚点、审计和回执保持不变，新版仍 building 且零绑定；成功重试后才切换到新版。不使用 SAVEPOINT 人工恢复。九年级上传入口补充窄屏按钮换行与基础信息单列；KB70/73、课程78/81在320/390/430/1024/1440px的真实 Vue 页面专项交互通过并保存20张截图，采用安全 API 固定数据，不能代替生产验收。正式发布证明、独立重审及生产 R-01～R-03 仍待完成。

### 2026-10-08 #984 AI 教练来源版本引用

补齐真实 ready 文档行的 versionRef 到 RAG、V1 SSE/V2 回答、持久化与重放及前端共享来源解码器的投影；legacy 无法证明版本时省略，不能由行 ID 推算。后端定向112/112、前端共享解码3/3通过。上一个提交9202bb46的 backend/config/frontend 自动部分 CI 全部通过，含301项浏览器联测；本字段补丁需独立新的自动部分 CI。生产部署、上传和 R-01～R-03 仍未完成。

### 2026-10-08 #984 旧 ready 回执重放保护与可读取验收证据

独立审查发现旧版本仍 ready 但根已晋升时，重放回执可误报课程同步成功。standalone sync 在 Serializable 事务内复用文档 advisory lock 并锁根行，当前版本不匹配在任何课程写入前拒绝；晋升内同步保留候选先同步、再更新根的顺序。定向34/34及真实PostgreSQL1/1通过，两学科旧ready重放拒绝且独立连接回读不变。`docs/acceptance/issue984-grade9-code-evidence/`保存实际小日志与20张原始安全fixture页面截图，并区分2091正式CI、2091截图与三文件补丁定向执行身份，供固定Git快照审查。新提交自动部分CI与独立审查仍需执行；生产上传、真实页面与AI教练尚未验收。


### 2026-10-08 #1038 拍题操作入口位置统一（本地）

- 根据上线截图反馈，对照其他学习页的阶段操作区与输入工具栏，将“保存为反思”移到输入框上方右侧；上传、语音与发送置于文字下方工具栏，文字输入独占一行。修改限定 PhotoSessionCoach.vue 模板及局部样式，按钮标签、禁用条件、事件、API、四步导航与草稿规则保持原有逻辑。
- 真实 Vue/Chrome 合成会话先复现原左下布局失败；修复后 320/390/430/1024/1440px 与 garden/smart-blue 共 10/10 通过，涵盖位置、无遮挡、无溢出、图片选择/发送、反思保存及重载。
- 默认自动部分 CI（config、frontend-student-learning）：配置、前端 276/276 与构建通过；浏览器 273/274 通过，1 项另一 AI 教练页面题卡用例在 25 秒超时取消。该单例在开发页面及同一生产构建分别复跑 1/1 通过，未复现超时原因；整轮 CI 保留失败，不签发发布证明。拍题语音入口、录音/确定性转写、手动发送、取消/切阶段和草稿保护通过。
- 采用合成 API 与确定性 ASR 接收器，不代表真实 ASR 或线上验收。当前基线 2acc2765ba36cfd8ea88b44ee98f4600da9890bb，本地分支 codex/photo-coach-action-placement；修复尚未提交、合并或部署。

- 后续线上只读及可逆输入验证：空输入时反思保存禁用，临时文字输入后启用，清空后再次禁用；未提交测试文字。阿磊确认位置后授权部署；补充局部 Spec 与安全合成截图、保留首轮超时和单例复跑证据，继续以新提交运行正式门禁。
- 新建截图目录触发自动范围规划器的未知路径阻断，未运行测试；归档到既有拍题证据目录（不改规划器、不启动全量）。原始输出以 Markdown 代码块保留，避免仓库忽略日志扩展名，随后重新执行默认门禁。
- 已提交93568版本模块CI：前端276/276、构建通过，浏览器273/274，一项手机多图收录后第二次刷新8秒导航超时；该页面/测试未改，原相同生产构建单例复跑1/1通过，原因未复现。保留整轮失败和8秒门槛，不绕过发布门禁，归档全日志并重新验证模块稳定性。
- 第三轮c64c模块CI：前端276/276与构建通过，浏览器272/274（1失败、1取消），完整失败保留。临时事件诊断复现题卡目标A误点B和提交无请求；只改提交的对照仍失败，随后A/提交都用原生Locator稳定命中5/5，引导学习四次点击同方式3/3。仅修正两个浏览器用例6处等待，业务断言/原超时/生产交互不改；手机多图刷新原因仍未知，继续正式门禁。

### 2026-10-08 #984 生产九年级系统占位识别修复

- 生产2acc版本上传九上数学返回409：课程78仍为自动生成的教材知识库/教材导学，占位正文与 bootstrap 的固定系统文字一致。原占位保护将其误判为已有教师正文，导致教材未入库且复核列表无九年级。
- 修复只允许 lesson.content 与固定系统文字逐字相同，unit 正文及结构化正文仍必须为空；教师修改、题目、子知识点、复核记录和教材绑定保护保留。真实隔离 PostgreSQL 从该占位验证数学/英语晋升、回滚、重试及旧版本重放拒绝，实际1/1通过。
- 实际原始 TAP 与执行源码身份沉淀于 `docs/acceptance/issue984-grade9-code-evidence/README.md`。代码修复尚需部分CI与独立审查发布；生产教材上传/教师页/原书/AI教练 R-01～R-03 未通过，不报告教材上线完成。

- 最新主干e945同步后，41c3cf2c默认前端学习模块门禁正式通过：前端276/276、构建、浏览器274/274零失败/取消/跳过，exit0并签发证明。原失败/中断及完整最终输出已归档；提前Standards通过，Spec仅因缺最终成功证据未验证，补齐后继续独立重审和发布。

### 2026-10-08 #1047 教材增改按内容更新执行

教材 Skill 默认先判断新增、修订、失败续跑及已部署能力，纯内容更新收敛为整理、差异检查、版本化入库、目标读验，省去代码 PR/CI/构建/应用部署；改代码仍执行实际组件门禁。明确章节产物复用、差异失效、完整新版清单与真实页面/AI 引用验证，不把局部整理冒称后端按块增量索引。入口参考纠正不存在的 verified-replace，定点修订使用 verified-import + targetDocumentId，并记录现有年级/学科限制；多学科产物合同不等于通用在线导入已实现。本次仅改流程文档，未修改业务代码、真实教材、数据或线上服务。


### 2026-10-08 #1050 教材结构化阅读共同规范

按阿磊确认，将原目录/主题、教学实体、完整正文、图注、题目及原页关系写成整理→接口→展示的共同合同，并登记Skill和项目地图入口。明确现有TextbookStructure字段对应与跨学科适配缺口、结构缺失/来源失效的原因语义及真实接口/页面验收步骤。本轮只写规范，未修改业务API/前端/数据库，未判定截图节点的实际回退原因，未宣称页面或通用语文导入已通过。

## 2026-10-08 教材服务器上传 CLI（#1051）

按阿磊确认，将已落地的本册维护流程收敛到四个CLI入口；去掉脚本内教材固定值，加入文件级幂等续传、同源内核互斥、数据库目标/版本CAS及严格读回。复用现有版本服务，纯教材更新不再走应用发布。工具故障测试与生产已有候选重放分别记录，网页、向量和人工核准不随数据导入标记完成。

合并准备补验（#1051）：独立 PostgreSQL 与实际 DocumentVersioningService/LocalDocumentVersionSourceStorage 已核对新建、晋升故障事务回滚、同generation续跑、同包重放、同源修订保留旧代及教师编辑拒绝；18项定向检查通过。staging receipt scope使用包哈希，避免依赖批次名字符范围。测试只使用临时合成资料与独立库，不操作生产教材；后续正式配置CI自动执行该回归。

#1051 独立审查修复：预检拒绝重复/空小节键与非法排序/书名；逐字段读回实际来源、块关联、目录和逐页metadata。补齐默认课程绑定及旧指针负样本，21/21通过；修复后生产Doc521预检/重放/verify通过，0教材文件传输。原始脱敏证据归档docs/textbook-ingestion/textbook-upload-evidence.md；继续重审与最终提交部分CI，未部署应用。

#1051 第二轮Spec闭环：所有元数据持有者检查图/实体/块引用及来源物理页，单元限制数据库Int范围；实体合法跨页来源范围保留。22/22通过，原包生产预检/重放/verify通过，旧版与0教材文件传输不变；ac7fb配置CI成功，Standards通过，旧Spec失败不复用。本轮新提交仍需独立重审/部分CI。

## 2026-10-09 拍题大 PNG 请求副本优化（#1038，本地候选）

服务器只读配置及实际响应均确认 DeepSeek 官方 deepseek-flash。十张既有合成题的独立服务器交错实验中，原 PNG 完整识题中位数 3912ms，同尺寸 JPEG（含编码）1674.5ms；20 次调用全部成功。已添加请求副本转换及原图/坐标/小图/透明图/JPEG/取消/失败回退测试。正式源码复测及模块门禁另行补充；未修改线上进程或前端交互，未据单次观察宣称线上长尾已消失。

正式候选在服务器两轮十图交错实测 40/40 成功，完整识题 P50 3559.0→1642.5ms，P95 4255.55→2196.85ms，均超过30%目标；36份单题与12份多题实际裁剪识别保留题设。定向回归19/19。完整证据：`docs/acceptance/photo-study-latency/image-transfer-20261009.md`。模块门禁与发布状态另记。

`e19cfa3a` 默认后端学习CI通过（700 pass/0 fail/16条件skip，PG专项36/36、构建通过）；同版本补充前端学习诊断276/276、浏览器含语音274/274通过。两次执行均退出0；完整日志见 `docs/acceptance/photo-study-latency/image-transfer-20261009-ci.md`。未上线、未关闭总Issue。
## [2026-10-09] fix | #984 限定教材产物原子事务预算

正式认证导入在默认5000ms事务预算后返回P2028，旧ready版本未切换；只将writeArtifacts预算设为60000ms，保留回执/attempt/CAS及完整事务。真实隔离PostgreSQL在插入正文后延迟6秒，默认预算回滚，修复预算成功且pointer不提前切换；过期attempt仍拒绝。相关定向两批测试去重33项全部通过，其中6项真实回执原子性/reclaim检查补齐，零跳过。正式部分CI、独立审查、发布和同回执续跑结果继续记Issue #984，不以测试代替生产或AI验收。

## 2026-10-11 拍题补录失败后的重试恢复（#998，本地修复）

参考答案再次无法确定时，失败回写曾用原图题卡覆盖人工补录；图片接口失败虽保留当次内容，下一次识别却可能将包含参考字段的草稿当作原图结果，丢失补录。识别前保留五个人工可编辑字段作为失败恢复稿，使后续重试继续叠回补录，原始识别结果仍单独保存；不改变参考答案完整性、人工核对、所有权和版本并发门禁。

新增真实 PostgreSQL 回归在修复前复现两条缺陷，修复后两条均完成“初次参考失败→补录→再次失败→读回→重试→核对→收录”，检查题面、原作答、答案、解析、目标本及幂等性。补充真实 Vue 页面、实际 HTTP 控制器及隔离 PostgreSQL 的 390/1440px 浏览器检查，四条恢复路径全部显示“已加入1题”并核对落库；仅外部模型响应与合成登录态受控，未进行真实模型质量或线上验收。部分 CI 与语音门禁结果继续记录于 Issue #998；本轮未提交、推送、部署或关闭 Issue。

2026-10-11 独立审查补充：只修改原作答或学科不会使候选进入located，原恢复判定仍可能忽略这些人工字段。source-first存在参考任务的题卡现在统一作为已保存学生草稿重试；新增三种编辑×两种故障的真实PG回归，六条均完成幂等收录。旧判定新增四条稳定失败，原始红绿与验收驱动失败记录保留在专项证据目录。提交、正式CI和生产结果按后续Issue与PR记录为准。

2026-10-11 再审查确认：仅原作答/学科补录再次无法求解时，旧complete:false会覆盖下一次成功结果；原夹具同题干回执耗尽掩盖needs_review分支。严格夹具准备足量solvable=false响应并断言没有未配置请求，修复前两条稳定停在needs_review；重试仅叠回五个人工字段后，六条PG恢复链均完成幂等收录。历史证据保持原样并明确其边界，当前正式后端门禁与两端12条实际页面专项结果随后更新。


## [2026-10-15] fix | #1055 暂停恢复复审闭环

fe1f53d3 的 Spec 已通过，Standards 发现直接暂停的预读快照绕过分散清卡，已评估 unclear 旧值继续覆盖新补答。将核对集中到 session.accept 后的 apply，公开投影只增加内部已有的评估 requestId，按题号和请求身份清卡；未评估暂停、同文不同请求与旧字段缺失均保守保留。无数据库迁移、新端点或 owner 变更，兼容与更新/回滚顺序已记 CONTRACT 和 Issue。新增同例旧源码8项7通过/1目标失败，修复结果及最终默认部分CI/精确版本双审记录见 Issue #1055 与专项证据。未合并、部署或关闭Issue。


同轮子Agent又发现暂停GET与POST之间原评估完成的竞态：替换pending丢掉原作答身份。暂停intent在本地持久保留最小题号/requestId，恢复不进入HTTP body；新增中途刷新与409同步反例。旧集中方案9项8通过/1目标失败，最终验证随后记录。根CONTRACT此前未被CI分类器识别，本轮只补该精确文档路径及邻近可执行路径仍阻断的回归，不扩大通配或执行全量CI。


## [2026-10-15] fix | #1055 恢复练习保留独立聊天草稿

16d4dc9d 默认后端/配置/前端部分CI通过（后端702通过/17环境跳过、前端278/278、固定浏览器283/283零跳过），但并行Spec发现有效P1：dialogue_resume通用完成清理会丢失独立聊天草稿；四个暂停场景原断言只查恢复前，漏查恢复后和刷新。保留失败报告和同例旧行为9项5通过/4目标失败，不将CI绿色抵消需求失败。恢复命令现与暂停一样保留未发送输入；新增恢复及刷新后断言，同例修复9/9零跳过、前端278/278及构建通过，后台协议/评估身份不变。最终新提交的默认CI、双审及PR更新状态追加Issue #1055；当前未推送、合并或部署。


## [2026-10-15] fix | #1055 控件边界与当前持久化验收

bd758f31双审发现新增填写框用面板色不满足3:1；当前V3只有历史证据，Spec标未验证。题卡控件内使用control/text语义令牌混色，保留全站palette；同例旧CSS8通过/1目标失败，修复9/9零跳过，五宽双主题10组实际computed对比度全部≥3，前端278/278及构建通过。新精确提交用既有PHOTO_COACH_ENTRY_BROWSER开关激活真实Vue/Nest/隔离PostgreSQL专项，后台和前端模块结果、权威保存及双审随后追加Issue；未推送、合并、部署或关闭Issue。


## [2026-10-15] fix | #1055 本地完整验收与默认题型协议

阿磊授权补齐独立 staging 并跑完整页面，私有配置复用另经明确许可；环境在PG45555/backend3055/frontend5255/OCR3155恢复启动。797c2db6 原题录入、学习地图、收录及同一owner重进、真实unclear清卡/新补答和暂停恢复草稿已验，失败与环境边界记Issue。实际模型多次给填空后，确定性测试发现仅传建议会接受错误题型：同例旧实现三个目标失败，首轮测试类型错误另留存。默认开始/换题现由系统协议与返回校验共同约束单选/填空，偏离只沿用原一次修复；显式题型、证明/解释、一次独立正确后的开放检验及其他作答/追问保持。无Schema/端点/工具框架或预算扩展，最终精确版本CI、重新部署验收和PR双审见Issue #1055。


## 2026-10-15 · #1055 公共输入作答暂停恢复 P1

- 最终 Spec 复审发现公共框作答在已评估但响应丢失后直接暂停，会残留已提交旧文字；真实服务/模型丢成功响应后复现。
- 权威快照按原作答身份和明确公共来源同时清理卡值/公共文字，显式持久化空草稿；暂停本地来源刷新可恢复，旧未知来源与未评估答案保守保留，不改 HTTP、后端 owner/CAS。永久暂停矩阵增加公共来源，并补齐后端保存 pause.message 的真实夹具语义。
- 旧失败审查、诊断红绿与最终精确 head 的 CI、重新部署、真实页面及再次审查结果登记 Issue #1055；99f7eaba 主路径通过不替代该分支。

## [2026-10-13] fix | #1066 浏览器整组计时

统一 CI 的 301 个已输出用例均通过但累计约 714 秒，触发 720 秒整组 watchdog，剩余用例未完成。经阿磊明确授权，仅将 browser 整组外层上限设为 18 分钟，单项时限、断言、清单和严格门禁不变；其他 suite 不变。计时回归先红后绿，原文件 12/12 通过；完整 CI 和独立审查结果继续记录 [#1066](https://github.com/qshanx/xiangyang/issues/1066)，不以定向通过替代。

## [2026-10-13] fix | #1066 双轴审查缺口

291f397a默认部分CI完整通过（browser335/335零跳过）后，正式独立审查两轴均失败：判断选项语义与固定控件不一致、主拍题上传队列刷新丢失，以及新增归档基础控件未沿用Element Plus。三处按已确认Spec最小修复：复用严格判断归一化/既有有界修复；复用现有Blob身份owner保存批次剩余页；归档组件只替换基础控件，业务脚本不变。身份与恢复竞态纳入定向保护，不改完成门槛、Schema或HTTP形状。红绿、原失败、最终版本及统一门禁继续记录[#1066](https://github.com/qshanx/xiangyang/issues/1066)，不把291f证明复用到新代码，不部署或关闭需求。

## [2026-10-14] fix | #1066 浏览器明确刷新确认

2eaeb936统一部分CI后端/前端/构建通过，浏览器297/298，手机多图收录后刷新8000ms失败。仅观察CDP即抓到beforeunload后无导航，同一合成延迟读输入亦红；最小仅修测试驱动，在明确刷新期间确认离页框、绑定新导航后新GET并立即消费两个等待。原8秒/60秒及图片/收录/身份/布局断言不变，生产源码完全不变。同输入绿后移除诊断注入，原完整文件6/6通过；最终统一CI与独立审查仍另验。GitHub CLI401已报告，连接器正常留Issue证据，不绕过正式PR门禁。

## [2026-10-14] fix | #1066 收录测试等待原图布局就绪

287b3ed4默认统一部分CI浏览器297/298，唯一compact 430 selected用例在取消勾选时8000ms失败，无PATCH；此前手机刷新用例通过。因果探针延迟夹具原图500ms，确认原图解码挂载后勾选框下移213.688px、旧坐标点击失效。仅在原测试操作前等公开DOM原图complete且naturalWidth>0，同条件红→绿1/1；移除临时注入后原8组合8/8，完整文件和新统一门禁结果继续记录Issue。普通滚轮、真实坐标点击、原8秒/40秒及全部业务断言不变，应用/Schema/依赖与实际联调5dae完全相同。文档审计exit1（293fail/0error，含既有TEST-ID未登记），按项目要求仅追加实际证据；不据此继续候选语义同步或扩改旧债，不声称文档全绿。GitHub CLI401仍阻止正式审查/PR/合并，无部署或关闭需求。

## [2026-10-14] fix | #1066 拍题辅导暂存失败与正式控件补修

7b4fd988默认CI通过（浏览器298/298零跳过）后，登录恢复后的正式双轴审查仍fail：Standards指出两个新增共享组件未用Element Plus；Spec指出拍题辅导图片IDB暂存失败后clearPending导致刷新丢图、纯文字发送放行，AC01—07pass/08fail。Issue6161217886先锁范围。实际Chrome红复现发送disabled=false；只在既有owner保存不可上传的附件阻断marker，失败不清，跨身份双刷新仍阻断，明确弃图/重选才继续。重选后再失败恢复旧图的owner红例也补住，原字节/request正常恢复保持。owner28/28，完整图片文件6/6正常exit0，HTTP为明确合成故障。

共享题卡/分步阅读仅换ElInput/ElButton及局部样式，公开props/events、学习状态与路由不改。控件标准各有红例；焦点probe确认全局0.2秒outline动画导致颜色中间态，局部排除outline动画后原断言通过。去DEBUG后两个原完整组件文件2/2（11987ms）、双主题五宽/Enter防重入/禁用/恢复通过，类型及build通过。隔离预览host的双Vue挂载失败单变量预打包vue后同例通过，旧失败保留、不放宽时限。全仓文档审计仍293fail/0error，只按项目规则补实际记录，停止候选语义同步；不修无关旧债。新应用代码需独立实际补验、默认CI与双轴审查，不能复用7b4f审查失败为通过；无部署或关闭Issue。

## [2026-10-14] fix | #1066 完整前端门禁的测试宿主修正

0a47dc50默认partial frontend发现两失败（711pass/2fail/366条件skip），构建通过，停止已失败轮后续browser、入口回收exit143，无证明。历史题卡原属性选择器忽略ElInput显式type=text；公开DOM原例红确认are/study及只读仍在，仅按input.type取值后原例1/1绿。图片预览第二选图原12秒超时，观察probe确认控件可用后Vite晚优化整页reload、附件丢失；只在隔离host listen前await公开optimizeDeps，绿probe无第二导航，去诊断后原末例及完整图片6/6（47825ms）正常exit0。应用代码/断言/超时不变，696f实际页面证明仍对应相同源码；原失败保留于Issue6161559002及原acceptance，最终默认CI/正式审查继续另验。

## [2026-10-14] fix | #1066 新题型草稿与答案展示审查缺口

2632c697默认partial frontend通过：713pass/0fail/366既有条件skip，browser337/337零skip、622413ms，独立verify通过；后端继承7b4f相同源码证明，不冒称本轮重跑。随后的原配置双轴审查两轴fail：新增页面动作未沿用ElButton，新增题型接收前断网污染原空聊天草稿，拍题复合答案原始JSON进入气泡/朗读源。AC01/02/05/07/08pass，03/04/06fail。完整失败报告保留，Issue6162003934先锁修复范围；尚未推送/PR/合并。此前24views没有排除此复合用户消息路径，不能以旧通过陈述否定本次缺陷。

既有Chrome公共页面/API故障边界红确认6例3fail/3pass（7591ms）：多选/判断/多空含理由，原空聊天草稿分别被题卡展示文案覆盖，非空草稿均保持；单独新增归档控件规范红1/1（3290ms）。原始红日志保留，不放宽时限/断言。继续仅前端草稿恢复、可读展示投影及本轮新增动作控件的最小修复；原HTTP/收据、判分、Schema、owner、路由及原始答案不变。修复后的定向、实际路径、默认CI和正式审查仍待另验，不部署或关闭需求。

后续事实：Issue6162113970和CONTRACT前置补充既有可选roundId的读取投影，私有requestId唯一收据且原答一致才关联，冲突剥离；原state/判分不写。真实生产Controller+Nest HTTP专项（合成Store/鉴权，无DB/模型）2红→2绿，原完整文件25/25、4994ms。Photo实际页面红确认复合用户气泡仍JSON，最小按关联历史round可读投影、与朗读源共用，原raw保存不改；用户消息原无朗读播放入口，不新增或冒称真人朗读验收。

本轮8个新增按钮+3个旧按钮新语义改ElButton及局部样式。定向首次34项32pass/2fail：新增H3多选夹具A,C非法、根Puppeteer组合键调用错误；旧H3真正业务红为判断/填空2项，非3项，原日志保留。仅修合法夹具/正确按键与视口切换后明确展开菜单，不改断言/超时。最终同组34/34、零fail/skip/cancel、57593ms正常exit0；类型/build与公共答案工具21/21通过。全仓文档审计仍293fail，停止候选语义同步，只维护本次明确契约与原始事实。新干净版本的实际只读补验、默认backend/frontend门禁及双轴审查随后另验。

干净262cb6d2/tree1267a5c0唯一staging重建来源2026-10-14T06:26:01.521Z/status匹配，仅复用原快照、合成470、无sync。六份已有真实收据24views在attempt3及补用户气泡截图的attempt5两轮通过：当前真实API精确原request→round、raw answer/receipt不变、完整可读答案/理由无JSON、刷新/历史/原完成保护，业务写/错误/analytics0。WrongBook新增按钮真实两主题五宽10views、键盘打开并取消新本、原题/历史/原图SHA不变，8独立GET、业务写/错误0，12analytics尝试单独阻断记录。初始开发页面初始化超时、私有脚本$$替换错误、误匹配隐藏取消按钮及补拍时另一次15秒超时全部保留；最后记录首HTML约4.3秒，未据此认定环境波动根因或放宽等待。根查看当前实际可读理由气泡；本任务Chrome及staging停止保留库/快照，默认CI与正式审查继续另验。

f131de5f 在不启动 staging、不同步快照的前提下，以 `local-ci --partial backend-student-learning` 的临时 loopback PostgreSQL 补 #1066 AC-04 后端证据：photo-study-migration 中两入口真实 HTTP/JWT/Prisma 2/2 通过，覆盖并发、判分故障恢复、成功响应丢失重放、唯一收据和新 HTTP/Prisma 实例回读；模型固定为确定性夹具。报告 `.runtime/local-ci/20261015-145744-89054` 全部步骤通过，模块回归792 pass/0 fail/19环境性skip，当前提交重新签发 local-CI 证明。该补验不覆盖其他 AC、真实模型、原始11MB/三上样本、真人语音、线上或人工验收，Issue保持开放。

7d95acad 将同一隔离 PG/HTTP 路径补到拍题 session：一次 `503` 后仅保留 `dialoguePending`，同提交恢复成功后才写唯一正确收据；再验证同 request 并发、丢弃成功响应后的读取/重放、越权拒绝和新服务实例回读完成状态。`bash backend/scripts/test-photo-study-postgres.sh` 正常退出；临时库只监听 loopback，未启动 staging、未 sync 或访问生产。该回归补强 AC-04 后端证据，仍不替代真实浏览器、模型质量、线上或人工验收。

`2c07f4d5` 默认 local-CI 由 `.runtime/local-ci/20261015-161924-51719` 签发：repository-safety、依赖、Prisma、真实 loopback PostgreSQL 的 photo-study-migration、backend-student-learning 与 backend-build 均通过。通用回归的 PG 文件未传专用变量时按设计条件跳过，独立迁移阶段已实际执行；本轮增量未修改此前已验证的前端源码。该结果只代表当前精确 head 的本地门禁，正式 PR 审查、线上与人工验收仍未替代。

`758ebb8b` 补 AC-08 的真实服务端入口证据：隔离 Nest/JWT/Prisma 的主拍题、拍题会话附件及错题教练附件三条 multipart HTTP 路径均拒绝超 10MiB 图片；主拍题用64MiB+样本，截断PNG另经实际解码400拒绝。拒绝后 page、coaching image 与 wrong question 的计数不变。`test-photo-study-postgres.sh` 正常退出，只使用临时 loopback库，未启动staging、sync或生产读写；不替代原11MiB、真实识别质量、线上或人工验收。

`3a059377` 仅修正 AC-08 超限 multipart 测试夹具的 `BlobPart` TypeScript 类型：原 `.runtime/local-ci/20261015-170731-15760` 在编译阶段失败、没有到业务断言，保留为失败证据；字节改为精确 ArrayBuffer 后，默认部分 CI `.runtime/local-ci/20261015-200322-30228` 对该精确 HEAD 全部通过（repository-safety、依赖、Prisma、photo-study-migration、backend-student-learning、backend-build）。未运行全量、staging、线上或人工验收。

独立审查发现题卡接收后失败重试会把当前独立聊天图片追加到原 requestId，触发服务端的同请求内容409保护。`ff084092` 只令重试复用原用户消息是否已有 imageId；Chrome回归验证题卡两次请求均无imageId、零上传且图片仍独立保留。实际 Nest/JWT/HTTP/Prisma 的 `wrong-question-current-input` 临时 loopback PG 用例1/1通过：失败题卡已保存无imageId，追加既有聊天图返回409；同文件既有场景继续覆盖同请求模型失败后的成功重试。真实模型、staging、线上和人工验收未由此完成。


## 2026-10-16：#1055 结构化出题与历史对话隔离

同版本原生换题复现历史纯文本助手回复被重复输出、修复稿偏离题型或重复题干。固定失败上下文对照后，开始/换题仅将完整有序历史作为参考数据，末条结构化命令绑定本次动作、默认题型和历史题干；普通追问及提交判分保留原生历史。永久Provider边界回归保护输入不变和初稿加一次修复预算，未增加端点、状态、模型配置或迁移。无效的提示增强实验已撤回，合成账户临时探针全部移除。各轮失败、因果对照、干净版本验收与后续PR/发布状态见 [Issue #1055](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6205971928)，不替代人工最终验收或关闭Issue。


## 2026-10-16：#1055 修正完整选择题去重误报

干净版本原生长历史验收暴露通用题干相同、数学选项不同的新选择题被误判重复。依据实际草稿将去重对象修正为完整题面：仅新旧均为choice且旧选项完整时同时比较题干与选项内容，忽略标签/顺序但保留内容重复次数；其他题型和缺损旧数据仍保守按题干拒绝。同步模型主指令、固定修复提示及末条previousQuestions，保持历史/预算/owner/幂等与公开契约。新增真实失败稿及真重复保护回归；原生失败、首轮夹具错误和最终验收均保留 [Issue #1055](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206247504)。


## 2026-10-16：#1055 统一出题与保存前判重

0925745f的真实页面验收在第4次换题暴露owner仍按通用题干拒绝合法新选项。沿调用链核对仅分析与保存两处准入防线，独立旧变式流程及读侧旧消息关联不在本次范围。新增owner保存合法新选项/旧题仅关闭且不追加评估/唯一重放正向用例，在旧代码仅此例精确失败；将完整题目规则放回既有练习模块并供两处复用，删除失用的owner局部归一化。真重复安全回退、预算、CAS与状态权责不改。此前002轮10/10后脚本误答、003轮owner503及全部红绿/最终干净版完整路径证据保留 [Issue #1055](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206642611)。

## [2026-10-20] fix | #1066 收录结果区分自动学科与个人归档

结果页从既有本人错题列表按已收录 ID 回读学科并独立展示，未知归未分类、回读失败可重试；个人本标注“可选整理”和同名选项的“个人错题本”后缀，不改变收录或归档命令。隔离本地 5266 的已收录题实际显示“数学 · 1题”，同名个人本可辨识；未替代整卷自动定位验收。前端组件 CI、固定版本与后续交付证据留在 #1066；本轮未提交或发布生产。

正式 Standards / Spec 审查要求新增普通动作沿用 Element Plus，已将加框、拆框与分类重试改为 el-button，并保留44px尺寸及草稿禁用条件。补录真实加框201、范围PATCH200、structure200与刷新GET200的前后坐标，原已收录题身份/学习关联未变；双主题五宽的题框及分类截图和范围记录留在 #1066。自动整卷定位仍不属于本增量。
## 2026-10-20 #1074 七上数学结构化教材 RAG 入库入口

七上数学 Agent 逐页阅读产物接入版本化 verified-import：服务端仅在原书 SHA、210 页原文、章节/知识点/题卡/图形引用全部互相一致时，把原文块、待人工语义复核的 AI 知识点文章、图形目录和不可变题卡写入同一 document version。原页仍是 `sourceOnly` 对照；题卡无答案键、不进通用 RAG chunk、不自动进入公开题库或评分。为避免重传同一原书，来源包入口可在同年级、学科一致且已有教材目录不冲突时复用另一知识库的 immutable archive，仍由 manifest SHA 唯一锁定 PDF 并记录来源包 provenance。实际包纯校验与版本 artifact 编译已使用七上数学 210 页样本通过；真实数据库写入、向量完成、生产 AI 教练引用和人工语义核准待部署后分别回读，不能由本记录替代。

独立审查发现正文块曾可分别通过页码和来源页引用校验却互相指向不同物理页；现将两组页集合逐项对齐，任一错页以 `SOURCE_BLOCK_PAGE_LINK` 失败关闭，并补充最小包正反例。教师阅读页面仍是另一套既有候选适配，不把这次版本化 RAG 写入冒充为已完成页面展示。

随后以完整包运行更严格的逐字来源核验，发现候选正文和题卡大量不能在其声明页找到，不满足原书事实的最低要求；这些候选已从可导入范围移出，改由逐页视觉重读提案重建。服务端新增正文文本、题卡正文块/页/图形互相对齐的失败关闭校验；原文块图形引用同时进入检索元数据。没有向知识库、向量、题库或生产数据库写入任何不可信候选。

视觉重读后的 `structured-rag-v7-visual-source-checked` 包覆盖 210 个物理页，含 1159 个精确原文切片、310 个图形关系、38 个课时、488 张无答案题卡和 36 个待语义归纳的课时级候选知识点；61 个边界不清的片段维持原页 `sourceOnly`，第142、156、165页的3张候选题因缺少精确正文块关系不导出。服务端还将同一视觉重读目录写入 import manifest，拒绝包内章节/小节名称、范围或题目绑定正文块与审核目录不一致的输入。服务端解析与实际 artifact 编译读到 1898 contents、1159 blocks、104 个仅来自原文的 RAG chunks、8 outlines、38 sections 和 488 cards。候选知识点/题卡均不进入通用 RAG 或 AI 教练题库。V-02/V-03、服务器数据库写入、向量、AI 教练及人工语义核准均未执行，不能据此声称已上线。

2026-10-21 复审继续收紧 #1074：结构包必须有审核目录；可检索正文块必须恰好绑定一个物理页和一个来源页，且与所属课时的完整正文块集、课时页集和审核目录共同校验；跨页块、跨课时块和缺失/额外块都失败关闭。题卡来源页集合必须精确等于绑定正文块页集合，主页面由核验后的正文块稳定推导；题卡只可绑定本课时正文块；标记 `source_checked` 的知识点还必须与题卡共享同一教材块。题卡图形需同时有题干明确图号和同一正文块关系，其他图形仅保留原文块关联。复用 immutable source bundle 时，目标与来源库须具有相同且非空的教材目录身份，缺失回填也拒绝跨库取原书。视觉重读构建器不再盲信旧候选的课时标签：第74页“习题”按真实页集归入 `2-4`，第159–160页复习题按真实页集归入 `5-5`。最新 `structured-rag-v17-visual-source-checked` 为210页、1159原文块、310图形、38课时、85个直接原文块映射的候选 RAG 知识点、1个待语义映射知识点和488无答案题卡；实际 service parser/artifact compiler 得到1943 contents、1244 blocks、138 RAG chunks（102原文块、36知识点）、8 outlines、38 sections，题卡零进入 RAG。管理员文档内容预览在 root 指向 ready version 后仅读取该版本私有 blocks/contents/chunks，版本不完整即409，不能落回 legacy 旧文本。以上仍只完成本地解析、编译和定向回归；V-02/V-03、服务器数据库、向量、AI教练引用、阅读页面和人工语义核准尚未执行。

## [2026-10-21] fix | #1074 七上数学结构化 RAG 由占位候选升级为可检索知识点

七上数学视觉重读包升级到 `structured-rag-v17-visual-source-checked`：210 个物理页、1159 个单页可追溯原文块、310 个图形锚点、38 个课时、86 条 AI 知识点和488张不可变题卡。仅85条有直接教材块映射的知识点写入候选 RAG 和原文块 `knowledgePointKeys`；1条仅课时级原页证据的语义关系维持待核、不可检索。复习和综合实践以既有课时目录作为调用模块，不制造知识点；488 题都有唯一模块，168题有直接块支撑的知识点关系，其余320题待人工归属。题卡仍无答案、评分或公开发布资格，且不进入 RAG；310 个图形保留在原文块，只有9道题同时具备明确图号和唯一块图形关系才绑定图形。实际解析和 artifact 编译得到1943个contents、1244个RAG blocks、138个chunks（102个原文、36个知识点）、8章和38节。此为本地包编译证据；真实 PostgreSQL/HTTP 入库、向量生成、服务器读回、AI教练使用和人工语义核准仍待执行。

## [2026-10-21] fix | #1074 同回执教材版本恢复

版本化教材在向量门禁失败后原先将同一回执当作终态，重试无法继续。现在只要回执仍严格关联同一失败 generation，恢复会保留失败版本和当前 ready 指针，把回执重开为 `accepted`，并以持久化恢复状态派生新幂等键创建后续 generation；即使重开后进程中断，下一次同回执请求仍派生相同恢复身份。它不复写历史版本，也不把失败当成 ready。定向 23 项（16 通过、7 个未配置隔离 PostgreSQL 的合同用例跳过）和 backend build 通过；实际隔离 PostgreSQL/HTTP 导入与读回仍待执行。

2026-10-21 #1074 以临时 loopback PostgreSQL 和实际 Nest HTTP 执行了结构化教材来源包上传、verified-import、ready 版本/目录读回、无权限拒绝和同包重放。双页夹具写入 5 条私有 contents（含原页、原文块、来源校验的知识点和无答案题卡）及 2 条可检索 blocks/chunks；题卡不进 RAG，图形关系和 `answerKey:null` 保留。正式 `GET /knowledge-admin/documents/:id/content` 从 root 当前 ready generation 读回版本私有 blocks/contents，不会回退 legacy 表；同一原件的后续审核 revision 在向量门禁故意失败后保留旧 current 和失败 generation，同回执重试创建下一 ready generation。验收暴露并修正两项真实写入边界：macOS `/var`/`/private/var` 临时文件别名改为在拒绝符号链接后按 canonical path 核验根目录；教材 `TEXTBOOK_*` 类型超过旧的 `rag.document_version_contents.content_type VARCHAR(20)`，迁移 `20261021010000_expand_document_version_content_type` 扩至 40 并已以旧长度模拟升级验证。用于旧快照升级校验的 photo-study 临时 PostgreSQL 脚本也显式按顺序应用这一迁移。该证据是合成包的正式接口/数据库验收，不是 210 页 V17 包的服务器导入、向量、AI 教练或人工核准。

## [2026-10-21] fix | #1074 版本正文预览复用知识库资源授权

版本正文预览原先只验证全局 `knowledge_base:view`，拥有该能力却没有目标知识库 grant 的管理员仍可读取 ready generation 的私有 blocks、contents 与题卡 JSON。现在该入口在版本 ready 校验后复用 `DocumentVersionReaderService` 的目标知识库 user/role grant 规则；无 grant 固定 403，legacy 预览路径不变。隔离 PostgreSQL/Nest HTTP 用例用真实 `BlockifyService` 编译结构包，证明来源正文和知识点按生产最小块策略合并为 1 条 RAG chunk、题卡仍排除；另以仅有全局查看权限的用户确认正文拒绝。类型检查、版本读侧/内容读侧 9 项及完整隔离用例通过。此记录不代表 210 页 V17 包已经写入服务器、生成生产向量或接通 AI 教练。

## [2026-10-21] fix | #1074 版本教材编辑与中断恢复闭环

已发布版本此前仍能走 legacy 正文保存，接口返回成功但当前读取固定指向版本私有产物，形成不可见的读写分裂。现在管理端隐藏编辑入口，服务端对 versioned root 固定返回 `409 versioned_document_content_immutable`。另将“产物已写入、promotion 前 worker 中断”的过期租约恢复改为：保留旧 generation 并标记 `receipt_lease_expired`，原子重开同一 receipt，派生新 generation 写入；不复写稳定 artifact ref。实际隔离 PostgreSQL/Nest HTTP 用例覆盖两页结构包、真实 Blockify、产物后中断、租约过期和同回执恢复；类型检查与 29 项定向单测通过（7 项未配置数据库合同用例跳过）。真实 210 页 V17 包的服务器导入、生产向量、AI 教练和人工核准仍未由此完成。

同一版本预览在真实 Vue + Chromium 的 320/390/430/1024/1440px 五种宽度专项复验：五档均隐藏旧“内容编辑”入口、显示“通过新的审核导入生成下一版本”提示、正文实际滚动到底、标题关闭按钮可用，弹窗与页面均无横向溢出。截图前明确等待弹窗淡入结束，并记录 `opacity: 1`、可见性、可交互状态和关闭按钮几何尺寸；关闭经真实坐标点击完成。受控 fixture 不访问生产或写入业务数据；截图、DOM 指标、SHA-256 及原始 TAP 见 `docs/acceptance/issue1074-grade7-math-structured-rag/versioned-preview-browser-evidence.md`。该页面验证不替代 V17 的生产导入、向量、AI 教练真实检索或人工内容核准。

为使 #1074 的后端合同可独立复核，隔离 PostgreSQL/Nest HTTP 验收现保存原始 TAP 及脱敏读回：来源归档与 verified-import 均为 201，初始 `building` generation 读回 ready，版本/目录/正文读回为 200、无目标知识库 grant 为403；两种失败恢复分别留下 `failed` 和 `failed(receipt_lease_expired)` generation，重试建立新 ready generation。精确版本、HTTP/数据库读回在 `docs/acceptance/issue1074-grade7-math-structured-rag/isolated-postgres-http-evidence.md`；它仍是两页合成夹具，不能替代 V17 的生产导入、生产向量、AI 教练实测或人工核准。

前端发布的源码归档原先经 `git archive | tar` 在 `pipefail` 下运行；macOS 上 tar 已成功解包后，git 仍可能因管道关闭返回 141，从而错误中止发布。现改为先把同一 commit 的 frontend 与唯一公共契约写入 release 内临时 tar，再解包并删除临时文件；前端归档上下文测试已验证仍不带入 backend runtime、私有输入或遗漏公共契约。

独立复审发现知识点能引用不在其依据正文块内的其他物理页图形并进入候选 RAG，现固定要求每个知识点图形同时属于其 `sourceBlockRefs`；否则 `KNOWLEDGE_POINT_FIGURE_BLOCK_LINK` 失败关闭。原始 16/16 结构包 TAP 与两页合成包摘要已保留在 `docs/acceptance/issue1074-grade7-math-structured-rag/structured-textbook-package-v2-evidence.md`。此修复保证图形关系可追溯，仍不代表 V17 整包生产入库、向量、AI 教练引用或人工核准已经完成。

再次复审发现回执的审核身份包含结构包图形目录，而 generation 幂等键未包含版本 artifact manifest；仅修订图形裁剪会被旧 generation 键挡住。现将服务端注入的回执修订指纹持久化到不可变版本 manifest，并将 manifest 纳入 generation 幂等身份。同一套真实 HTTP/隔离 PostgreSQL 回归新增“仅图形裁剪”版本，确认其创建新 ready generation；版本化文档的 legacy `PUT /content` 返回409，并确认三张 legacy 内容表计数未变化。浏览器验收记录也补齐实际执行提交。该修复仍只覆盖本地两页合成合同；V17 服务器导入、生产向量、AI 教练和人工核准仍待后续回读。

随后复审确认不能更改既有成功回执的 canonical identity。回执指纹恢复为升级前的 `JSON.stringify(parsed)` 哈希（在来源包 provenance 追加前计算），并把这个既有值写入新版 artifact manifest 参与 generation 幂等；因此历史 ready 回执仍返回既有版本，图形裁剪等真正的审核修订仍建立新 generation。定向 47 项与最新两页真实 HTTP/隔离 PostgreSQL 用例均通过；生产 V17 入库、向量、AI 教练与人工核准依然未完成。
## [2026-10-21] fix | #1074 结构化教材重放与题卡解答来源闭合

完成的同包教材导入不再仅回应 `building`：来源归档路由同步复用既有 ready 回执，并返回同一 `versionRef` 与 `reused:true`。题卡的解答来源块新增与题卡课时一致的失败关闭校验，不能再引用同页但其他课时的正文。当前提交的结构包专项 16/16、真实 Nest HTTP＋临时 PostgreSQL 1/1 通过；后者读回 5 条版本私有内容、2 个可检索块/1 个 chunk、题卡不入 RAG、旧编辑接口 409、无目标授权 403，并覆盖成功重放、图形修订、向量失败恢复和租约过期恢复。该证据只覆盖合成两页夹具；210 页 V17 的生产入库、生产向量、AI 教练实际引用和人工语义核准仍待正式发布后执行。
## [2026-10-21] fix | #1074 历史教材回执重放不再误修复新版投影

最终 Spec 审查发现：同一原件的修订 B 已 ready 后，历史成功包 A 的重放仍试图修复 current projection，因 A 不再为 current 而错误 409。现保留 receipt、操作者、知识库、来源哈希与版本的一致性校验；历史 ready 回执直接返回自身版本，只有 current ready 回执修复派生知识库投影。新增真实 HTTP 顺序为 A ready → 图形修订 B ready → 重放 A，读回 A 的 versionRef 与 `reused:true`，current 仍为 B、版本数仍为 2。67 项定向服务/结构包回归和更新的隔离 PostgreSQL/Nest HTTP 1/1 均通过；生产 V17 入库与其余上线验收仍待后续正式步骤。
## [2026-10-21] feat | #1074 课时教学模块索引

七上数学结构包在服务端从已逐页验证的原文块、知识点和题卡确定性投影四类课时模块：知识点、思考与交流、例题与解答、思考与练习。模块以 `TEXTBOOK_LESSON_MODULE` 随版本私有 contents 持久化，节点只保留同课时稳定引用与来源页/图形关系，`ragEligible:false`；题卡继续无答案、无评分、不可检索。固定夹具和实际 V17 只读解析分别验证模块次序/引用与 38 节课的完整覆盖；目标服务器重新导入、向量、正式阅读页、AI 教练与人工审核仍未执行。

提交前审查进一步确认，课时模块属于可重新投影的阅读目录，不能改变历史已完成教材包的回执身份；现保留升级前的教材事实哈希，确保旧 ready 包重放仍返回原版本且不覆盖较新的 current。通用 artifact compiler 同时恢复为后端完整检查范围，教材专项 CI 只缩小教材专属解析与导入路径。隔离 PostgreSQL/Nest HTTP 读回更新为9个私有 contents（含4个模块）、2个可检索 blocks/1个 chunk，题卡和模块均不进入 RAG。
## [2026-10-22] fix | #1066 OCR 坐标约束与发布兼容修复

沿现有 OCR 增加拍题文字坐标，初始化纳入预算并强制回收子进程；大空白拆文字碎片，仍由定位模型判断题目归属并保留人工核对。国内发布候选先探测双协议再切独立拍题地址，保留旧文本 OCR 与试卷评测地址；失败恢复私有回执。CI 明确登记 OCR/发布路径。文档门禁将 API、术语、历史路径与现存文件区分，补 ADR 索引及既有测试登记，未放宽审计器。版本、实际验证与未覆盖路径由 Issue #1066 记录；本轮只准备 PR，不改生产。技术范围见 docs/specs/2026-10-22-photo-ocr-release-repair.md。

## [2026-10-22] fix | #1066 前端发布断言与 Spec 编号门禁

首轮默认部分 CI 的后端、配置、浏览器及 OCR 检查通过，前端唯一失败为旧发布断言仍要求 `git archive | tar`，与 main 已修复的落盘解压流程不符。现同步断言并保留唯一后端公共契约及私有输入排除；静态限制和真实 Git 归档上下文四项通过。Spec 验收编号同步为入口支持的 AC-01 至 AC-04；最终提交仍需重新完成默认部分 CI，不复用失败轮次作为通过凭据。

## [2026-10-22] fix | #1066 独立审查补齐最终题框锚点保护

独立 Agent 以实际定位服务及合成两题复现补白后吞入斜向邻题锚点，定向回归先红后绿。最终题框现在再次核对真实锚点，新增留白冲突时退回已观测文字边界；像素换算后仍冲突则安全拒绝，不裁字形或取消人工调整。四个斜向及反向次序回归和文件其他用例合计 13/13，通过范围为确定性服务夹具，正式 CI 和独立补审仍需绑定新提交。CLI 审查的模型连接超时不是通过证据；本轮仍不动生产。

## [2026-10-22] fix | #1066 材料框沿用最终锚点保护

正式 Standards/Spec 审查恢复后，发现模型可通过整页材料框把另一题拼回当前题。新增实际服务回归先复现未拒绝，再让全部最终像素材料框沿用锚点保护；不含其他独立题锚点的共享图表通过真实裁图拼接保留。定向全文件 14/14，无数据库或生产操作；旧提交 CI 主动取消，不能作为新版本证明，后续按最终提交统一 CI 和正式补审。

## [2026-10-22] fix | #1066 收录核对多行题干恢复阅读顺序

阿磊反馈英语试卷题干挤成窄列，定位为收录预览直接在横向 flex 中渲染换行、强调和公式。仅对该预览恢复普通块排版，保留题目文本、选项、主题及原核对/收录规则。最终同例在 PR 原构建 d99b78de 上因第二行横向偏移失败，修复后五宽度、garden/smart-blue 两主题共 10/10 通过，包含切题、编辑回看、勾选、返回和主操作可达。诊断中修正测试的隐藏 MathML 字形统计、滚动命中及 PATCH 夹具格式，未放松产品断言。对应 AC-05 / TEST-PHOTO-RICH-LAYOUT-001；最终提交的默认部分 CI、独立审查及 PR #1079 追加状态记录 Issue #1066。受控候选验证不代表原试卷混题、漏图或真实解答准确性验收，未部署生产或关闭需求。

## [2026-10-22] fix | #1066 独立选择题与选项卡

阿磊明确第九大题应为五道独立题，每题各自显示 A/B/C 选项卡；原来的多行文本修复仅覆盖排版。定位指令现明确独立作答任务边界，保留共享材料和依赖小问；拍题专用解析在截断前拒绝重复标签、大小写碰撞和超限选项，识别、核对、参考及收录入口沿用同一约束，旧 ready 草稿和缓存参考不能绕过。前端仅给每个候选自己的选项增加卡片边界，无新增答题控件或复合子题 Schema。

三份后端定向文件 49/49 通过，含原始解析、旧 pending/ready 参考和提供者调用前拒绝。新增隔离 PostgreSQL 回归检查五个独立错题 ID、参考归属、重放与旧坏草稿拒绝；新增双主题五宽度浏览器回归检查切题、编辑、刷新、选项卡和五题收录清单。正式部分 CI 的精确版本与结果追加 Issue #1066。原图仅私有读取，实际 macOS OCR 得到 101 行但有选项字符漏识别，因此不增加按字母或固定五题拆分的启发式。当前修复工作树缺已配置的独立 local-staging，默认实例属于另一任务；原图实际模型到收录路径尚未验证，AC-06 不能标记完成，未部署生产。

首轮部分 CI 暴露本增量的两处回归：调整题框会合法清空题卡，却被新选项检查误报为损坏；知识标签后台复用题面识别，缺失标签的模型选项被提前异常中止。前者恢复为空卡走来源失效，后者保留知识点但将题面标记不完整，重复有效标签及超限仍在截断前拒绝，下游完整题卡检查不变。三份服务回归修复后 52/52，原知识标签 PostgreSQL/HTTP 失败文件单独复验 1/1，均无跳过；旧 CI 已停止且不作为通过证据。390px 浏览器完整五题交互通过，测试补齐刷新确认、等待查看位置保存及返回页草稿响应，不修改产品行为。最终提交继续执行默认部分 CI。


## [2026-10-23] fix | #1081 错题本录入恢复学生单题收录

错题本“录入错题”误传 teacher 模式，现改传 collect/manual_single，保留 notebook 与 returnTo；教师多图入口、题卡协议和学习事实不变。相关受控浏览器回归已验证先红后绿，本地部分 CI 361/361 浏览器用例通过。复用获准的 issue:1055 隔离实例，真实模型完成合成题选择/填空出题、提交、刷新恢复及辅导完成后重进；另补 1440px 桌面选本入口、390px 手机首页入口，两端单文件上传、用途及返回参数正确。独立只读审查未发现 P0–P2，修正文档中手机入口步骤与实例 owner 的不准确描述。最终提交的 CI、正式 Standards/Spec 审查和服务器发布结果追加 Issue #1081；本条不代表生产验收或 Issue 关闭。


## [2026-10-23] fix | #1083 正式门禁发现首次前端构建兼容问题

正式部分 CI 在 50ec041b 发现旧测试仍匹配直接 npm build，以及 vue-tsc 首次输出 vite.config.d.ts 导致缓存输入漂移误报。前者保留生产启用断言并改为共享构建入口；后者仅排除已确认的生成声明，继续校验配置源码与其他声明文件。同步将本机包默认开关对齐该版本的生产目标公开配置，避免默认 false 产物被当前 true 的接收端拒绝；显式覆盖及验签匹配要求保留。新增回归覆盖首次声明输出和真实打包参数，后续验证记录追加 Issue #1083，未推进服务器发布。
