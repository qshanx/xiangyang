# 本地 CI 与 GitHub Actions 部署

## 执行与授权

已有任务循环负责推进时复用在途检查及有效证明，不再启动第二轮。已知范围的部分 CI 有持续授权；范围未知或缺少必要组件时停止核对，不自动扩为全量。全量或恢复云端 CI 须阿磊本次明确同意。只在涉及语音时运行语音回归。诊断不能替代发布证明。

以实际启用的钩子和脚本为准。普通任务分支推送不保证自动运行 CI。创建和合并走 `scripts/verified-pr.sh`，先核对专项、原路径、强制检查及非作者独验对应的候选版本；已有额外钩子不得绕过。合并后对最终主线提交验证并登记，部署核验同一提交。不得把本地检查当作平台强制保护。

## 分工

本地 Node 22 执行锁定依赖安装、仓库检查、Prisma、后端回归、RAG 配置验证、前后端构建、前端回归、Chrome 关键交互、OCR 和 AI 网关验证。严格模式不豁免历史失败。

GitHub Actions 校验部署 SHA 的 `local-ci` commit status 后调用已有受限部署入口，保留生产参数预检、备份、回滚和健康检查。默认 SHA 发布仍在服务器构建；签名产物通道可复用本机生成的前端静态文件和后端 JavaScript，Linux 原生依赖及 Prisma 仍在服务器准备。已删除 ci.yml 与 core-learning-ci.yml，不再提供云端 CI 入口；生产数据与真实 AI 验收仍是独立手动流程。

## 首次安装（每个 worktree）

要求 Node 22、npm、PostgreSQL 16（或兼容版本）、Chrome、Git。登记 GitHub 状态还需已登录的 `gh`，账号应有仓库 commit status 写权限。

```bash
bash scripts/setup-local-ci.sh --check
bash scripts/setup-local-ci.sh
```

安装器按 package-lock 安装 backend/frontend/ocr-service 依赖，在当前 worktree 设置钩子，并串联原先的 pre-commit/pre-push 保护。现有主分支集成规则继续生效。新建 worktree 后需要单独运行安装器。

## 电脑端与手机端

日常 CI 运行电脑端检查；`frontend/test/mobile-*.spec.mjs` 属于后续单独处理的手机测试，默认测试入口不会运行。若本次提交修改这些文件，自动规划会停止并提示先配置独立手机验证，不会登记电脑检查已覆盖手机端。默认、模块、单文件和发布入口均保留混合文件中的电脑用例。手机用例留在原文件，暂停期间不执行。浏览器测试在设置视口前拒绝宽度不超过 768 像素、移动设备模式或触控模拟，成功后按文件和宽度记录 `XY_VIEWPORT`。

后端拍题切题和判分测试在 `photo-source-reference-ai.spec.ts` 和 `photo-coaching.spec.ts` 内按用例区分端别。电脑和错题本路径正常执行，手机专属用例在 TAP 日志中标记 `# SKIP 手机端专项暂停（#1500）`。同一组数据里的电脑端严格裁区、文字核验和判分断言独立运行。核对报告时单列暂停项，不把它们计入通过数。

## 修复与开发时的快速检查

明确获阿磊授权只验证电脑端时，可用 `bash scripts/local-ci.sh --desktop-only` 执行自动规划的部分发布检查。纯前端变更也追加后端学习组件，以执行桌面真实数据库门禁。该模式保留真实数据库、桌面浏览器及数据安全检查，在本地覆盖记录和 GitHub 状态标明 `desktop-only`、`mobile-not-run`；不代表手机或全量检查通过，也不能作为未声明桌面模式的 CI 证明复用。签发上述两项标记前，核对选中浏览器文件和桌面数据库阶段的实际视口记录。缺项或混入手机记录会阻断证明。默认发布仍使用原证明类型。桌面真实数据库浏览器诊断使用 `bash scripts/local-ci.sh --check desktop-browser-postgres`，诊断本身不签发发布证明。

仅修改已登记的电脑浏览器测试文件（可含文档）时，正式自动规划只运行这些实际修改的文件和前端构建，证明标记 `frontend-browser-files` 与具体文件；源代码、依赖、配置、数据库、未登记测试、删除测试或手机文件混入时保持原规划。诊断与正式检查分别记录，失败仍阻止证明。

复测一个已登记的电脑浏览器测试文件：`bash scripts/local-ci.sh --check-browser-file frontend/test/文件名.mjs`。该诊断运行该文件的全部电脑端用例，不签发发布证明；成功时保存最近一次单文件证据。后续对应浏览器组在源码、依赖、构建、浏览器及有效环境均相同时复用该文件，并运行其余选中用例；输入改变、日志损坏、失败、强制重跑或外部数据输入时全部正常执行。组报告保留复用文件及独立原始日志，正式 CI 仍按受影响范围签发证明。

学习报告定向诊断：`bash scripts/local-ci.sh --check learning-report`。只检查报告相关逻辑和本地 staging 入口，不签发 CI 证明。

电脑端拍题和错题本快速诊断：`bash scripts/local-ci.sh --check desktop-smoke`。只运行电脑快捷入口单测、拍题、错题本与归档浏览器用例及前端构建，不签发 CI 证明。

只需在本机生成构建产物时可运行 `bash scripts/local-ci.sh --build backend` 或 `bash scripts/local-ci.sh --build frontend`。该模式只准备锁定依赖、后端 Prisma Client 及编译产物，不启动业务服务或数据库、不运行测试、不签发/覆盖 CI 证明，也不要求安装 Chrome/PostgreSQL。它仍加入本机任务排队及 worktree 锁；不能把“仅构建完成”当成允许推送或部署。完整/部分 CI 仍核对原范围证据，测试阶段按后述复用规则执行；编译阶段可以复用 `.runtime/build-cache/` 中经校验的产物。

本地发布的隔离构建与当前工作区共用构建缓存，仍逐项校验输入和产物，不匹配即重建。缓存按实际文件内容及 Node/npm/平台、构建环境参数校验，每个组件只保留一份成功产物。输入改变、缓存损坏或缺少入口时重建；构建期间源码改变、编译失败时不会留下成功缓存。该目录只保存 `dist` 和摘要，不保存 `.env`、依赖或业务数据。回退时停用缓存调用即可恢复原始编译方式，无数据库迁移。

staging 内部使用 `--build backend --prepared`，只复用已安装依赖和生成的 Prisma Client，避免在旧后端仍运行时重装共享 `node_modules`。依赖或 Schema 变化时先停止 staging，再执行普通后端构建准备。其他绕过入口的 `nest start`/watch 编译不会遵守构建锁，不能与本入口同时写同一个 `dist`；缓存保存会复核输出，发现变化即失败，不登记不完整产物。

国内全量和仅前端发布共用服务器 `/data/xiangyang-source/.runtime/release-build-cache/frontend`。前端源码、依赖锁、构建配置及 `VITE_*` 参数均一致时，校验并恢复静态产物，跳过前端 `npm ci` 和编译；未命中时照常在 Linux 上安装与构建。全量发布也复用同目录 `backend` 中未变化的后端编译产物，后端 Linux 完整依赖仅在锁文件、运行环境和配置一致且缓存完整时复用，否则重新安装；Prisma 生成、应用回滚副本、迁移与切换仍执行；运行依赖裁剪跳过在线审计，同一文件系统内通过目录移动准备切换，跨文件系统回退复制；数据库备份由管理员独立安排。服务器与 Mac 的缓存目录不会混用。新增签名产物通道默认由本机经 SSH 直接上传，仅传 dist；--via-github 可选附件中转；需先将新代码合入 main 并升级服务器固定入口，操作见 [发布手册](GitHub-CI-CD发布手册.md#本机构建与公网产物发布)。

干净工作区缺少本地 CI 记录时，默认入口可从 Git 共享目录恢复同机器、同提交、覆盖范围匹配且未撤销的成功证明；也可使用 `bash scripts/local-ci.sh --restore-proof` 单独恢复。恢复不重新执行测试或重建原始日志；日志以原工作区是否仍存在为准。旧版单文件证明若没有文件明细、证明被撤销或模式/范围不匹配，不能恢复，默认入口继续执行必要检查。

修复过程中先做最小失败复现。普通 PR 按[交接分工](#对话任务的-pr-衔接)验证目标行为。只有新改动、失败或未覆盖的具体风险才重跑或扩大检查，不要求先诊断再重复跑正式门禁。`--check` 强制实际执行所选范围，失败立即停止；成功不签发发布证明，干净同提交的失败或取消会撤销旧证明，脏工作区诊断不会撤销共享的干净基线。诊断不需要联网查找 CI 基准。

```bash
bash scripts/local-ci.sh --check frontend # 前端回归、构建及浏览器
bash scripts/local-ci.sh --check backend  # 后端回归、RAG 和构建
bash scripts/local-ci.sh --check gateway  # 只检查 AI 网关
bash scripts/local-ci.sh --check config   # CI 脚本与部署契约
bash scripts/local-ci.sh --check frontend-wrongbook # 错题本细组；强制实跑
bash scripts/local-ci.sh --check read-aloud # 朗读服务、缓存、HTTP 契约及后端构建
bash scripts/local-ci.sh --check browser-postgres # 构建两端并定向运行真实业务/隔离数据库浏览器诊断
bash scripts/local-ci.sh --check coach-agent # Agent 专项、构建与真实业务 PG 浏览器诊断，不签发证明
```

还支持 `docs`、`ocr`、`coach-prompts`。显式选择仅用于诊断，不代表系统已证明其他组件不受影响。单一失败用例优先直接运行对应测试；直接启动测试不经过下面的排队器，不能同时启动多个大型套件。

## 本机端口预检

CI 计划包含浏览器、临时 PostgreSQL 或其他本机 HTTP 测试时，入口在安装依赖和构建前，通过当前执行权限尝试监听 `127.0.0.1` 的随机端口，成功后立即关闭。只查看计划、只构建、纯文档检查及直接复用有效证明时无需监听。诊断可直接用 `--check` 或 `--check-browser-file`，已有 PR 且需要绑定其远端 head 时才加 `--pr`。CI 自建临时测试服务，无需先启动或同步本地 staging。

遇到 `FAIL loopback-preflight` 且日志有 `EPERM` 或 `EACCES`，在 Codex 为原 CI 命令申请本次执行所需的监听权限，或在已配置向阳 CI 的本机终端重跑原命令。阶段详情见报告目录的 `loopback-preflight.log`。预检失败会退出并沿用现有失败记录和证明规则。预检成功后照常执行计划中的检查和签名流程。

## 日常使用

以下是运行受影响范围检查的默认入口。普通 PR 先按[批次发布流程](#批次发布流程)确定本单检查，不把默认入口作为每次交审的前置步骤。

```bash
bash scripts/local-ci.sh
```

默认先复用同仓库各 worktree 已完成的本地成功证明，保存到共享 Git 目录的 `local-ci-proofs/`。证明记录提交 SHA、代码树、Node、系统及主机信息；仅执行到一半的日志和 `--check` 结果不能直接成为基线。配置诊断的完整成功执行可按下述阶段缓存规则复用，但提交证明仍须经过默认入口。工作区删除或尚未推送远端不会丢失已保存的证明。

按完整代码树差异（含暂存、未暂存和未跟踪文件）选择范围，因此 rebase/合并只改变 SHA、代码未变时也能复用。相同 SHA 的失败或取消（包括环境预检失败）会撤销其证明，并要求覆盖上次失败范围；其他工作区的旧凭据也不能通过 `--verify` 或默认快捷复用。仅本地部分发布重试可复用本工作区输入一致、完整通过的阶段，失败或取消的阶段仍须实跑。运行器退出、进程清理和最终检查完成后才能保存新证明。

没有适用本地证明时，再最多回查 10 个主线祖先的远端成功状态；跨组件改动依次执行每个受影响组件的部分检查。数据库结构/迁移、认证权限、公共接口契约、依赖与编译配置也按已知影响组件运行部分 CI。未知路径阻断并列出原因，先确定范围。只有阿磊对本次任务明确同意才能显式运行全量。没有可信基准时，按本任务相对 main 的差异执行部分 CI，记录 `baselineVerified: false` 和未检查范围。

- 文档：仓库安全及格式检查。
- CI 配置：脚本契约、部署门禁、YAML 和 Shell 语法检查。
- 单一前端、后端、OCR 或网关改动：执行对应组件检查，前端包含浏览器检查。
- 错题教练图示提示词及其限定测试：运行 Prisma 生成、两组提示词专项测试和后端编译。该范围只接受预先列出的纯指令常量；提示词以外的服务逻辑运行 backend，页面、API、路由运行 frontend；同时修改则组合运行部分 CI。
- 朗读音色缓存版本：只有 `student-read-aloud.service.ts` 的 `PREPROCESSING_VERSION` 单个字符串值变化（其余文件字节完全一致）才允许 `read-aloud` 专项；新增、删除文件或同时修改其他逻辑仍要求原门禁。专项覆盖 AI 教练、错题本、持久缓存、HTTP 错误契约、网关适配器和后端编译。对应的五个测试文件采用闭合白名单。音色网关代码仍运行 gateway；受版本管理的国内音色配置和示例配置运行 config。本次跨层改动组合执行 config、frontend、gateway、read-aloud，不是全量验证或真实供应商验收。
- 数据库结构/迁移按 backend；认证权限与公共接口契约按 backend、frontend；依赖与编译配置按所属组件运行部分 CI。未知文件阻断默认入口；先确定影响组件，确需全量须阿磊对本次任务明确同意。

```bash
bash scripts/local-ci.sh --plan # 查看范围，不执行测试
bash scripts/local-ci.sh --full --reason "建立新的完整基线" # 显式例外；原因写入报告
```

同一干净提交与 Node 版本已有通过记录时直接复用。依赖安装复用同时核对锁文件、package.json、Node/npm、操作系统和上次安装的文件清单。安装锁变化、清单缺失或清单文件缺失时重新安装。Prisma 生成产物由独立检查处理。GitHub 状态描述记录实际检查范围，不把组件检查标成全量。

报告位于被 Git 忽略的 `.runtime/local-ci/<时间>-<进程号>/`，每个阶段独立日志，`summary.txt` 汇总结果和阶段耗时；前端阶段的 `*-execution.json` 区分实际执行、复用及原始日志来源，复用日志标记 `REUSE`。失败继续收集其他可运行阶段，最终返回非零。Chrome 自动发现 macOS Chrome，也可以指定 `CHROME_EXECUTABLE_PATH`。

组件阶段串行执行；受控HTTP浏览器文件固定最多两个独立测试进程并行，数据库浏览器文件仍串行。受控 HTTP 浏览器整组上限为 30 分钟，数据库浏览器整组上限为 12 分钟。所有具名用例仍须在各自时限内通过，调度合同与真实浏览器结果分别验证，见[核心回归说明](core-learning-ci.md)。

严格浏览器预览默认使用独立端口（`CORE_CI_PREVIEW_PORT`可显式指定），只采用本轮进程宣布就绪的URL；显式端口被占用即停止，不能用既有HTTP响应替代启动成功。PG浏览器同样等待自身fixture就绪。启动先清空旧就绪日志，结束只回收本轮启动的进程；不改其他任务实例或业务用例时限。

后端使用随机端口、仅监听 127.0.0.1 的临时 PostgreSQL。退出后停止并删除测试数据库，不接入业务库。与原 CI 一样，缺少专用验收环境的集成测试仍可能跳过；依赖本地教材的 10 个验收文件不属于代码 CI。核心学习阶段复用已安装依赖与构建，运行 AI 教练/错题本完整专项回归（含受控 HTTP 浏览器及真实 Nest + 隔离 PostgreSQL 浏览器链路），不依赖线上站点。核心用例不允许缺环境跳过；详细矩阵见 [核心回归说明](core-learning-ci.md)。

跨前后端的部分 CI 在后端（`backend` 或 `backend-student-learning`）与前端均成功构建后，追加现有 `browser-postgres` 集合；内部 `--prepared-browser-postgres` 模式只准备隔离数据库并复用构建，不重复跑普通浏览器及核心单元集合。Agent 页面专项使用独立 `coach_agent_browser` 数据库，只有身份与上游模型是合成夹具，实际 Controller/业务 owner/持久化路径仍执行。该阶段失败同样阻断部分 CI 证明；不扩大为未经授权的全量 CI。 `coach-agent-owner.browser.integration.spec.mjs` 登记为独立服务用例，不放入普通预览浏览器组；修改该资产同时选择前后端学习组件，仍经实际隔离 PostgreSQL 门禁执行。

任务分支推送前要求工作区干净，不自动运行 CI；正式 main 与发布标签的直接推送仍要求 CI。合并后，在最终 main 的干净工作区执行一次实际受影响的定向检查；只有通过才生成与 HEAD SHA 和 Node 版本绑定的证明。未知范围或全量需求停止并说明，未经阿磊明确同意不得运行全量。

批次负责人的命令及发布基线见[批次发布流程](#批次发布流程)。

登记脚本向 GitHub 写当前 SHA 的 `local-ci=success` 和 Ed25519 签名证明，不上传日志、环境文件或数据。证明绑定仓库、提交、Git tree、范围、受控 runner、签发人和有效期；配置及威胁边界见 [`security/issue-695-local-ci-trust.md`](security/issue-695-local-ci-trust.md)。同一 SHA 以 GitHub 返回的最新 `local-ci` 状态为准；新的等待、失败或错误状态会撤销历史成功，重跑通过后必须重新登记签名成功状态。普通 git push 不会自动登记：登记失败可在同一提交重试。登记成功后才能手动触发部署；使用 release 标签自动部署时，先推送提交并登记，再推送标签。合并生成的新提交也必须在集成 worktree 经入口验证与登记，按代码树及实际输入判定可复用证据。 对后端学生学习模块，如果合并提交与已通过定向检查的第二父提交代码树完全一致，且在同一工作区、依赖和检查环境均未变化，入口可复用原检查结果，为合并提交登记对应范围；条件不满足时按合并实际影响重新检查。旧记录缺少环境指纹时不会复用。 同样条件下，纯发布流程配置的 `release-flow` 检查也可复用；证据不完整或环境变化时重新执行。

本地钩子仍是开发工作流约束；commit status 只有携带受信 Ed25519 证明时才可进入发布门禁。直接修改主分支、发布工作流或可信公钥仍需由 GitHub 分支规则与 production Environment 审批阻断，当前平台缺口记录在 #695 安全文档中。

## 维护

同一用户、同一临时目录下的新版 CI 将业务与纯配置检查分队列跨 worktree 排队，每 15 秒报告等待。同仓库同 SHA 的正式 CI 或干净工作区诊断在共享 Git 目录使用 `local-ci-run-<SHA>.lock`；脏工作区诊断不能签证或撤销干净提交，不占用此锁，直到进程清理、成功录证或失败撤证完成才释放，防止早启动的检查覆盖后发生的失败；不同 SHA 仍可分别使用两条队列。排队后重算计划，期间提交改变则拒绝执行。取消时先向测试进程组发送终止信号并给临时 PostgreSQL 最长五秒正常清理，之后才强制终止；强制终止或机器意外关机仍可能留下临时实例，不能自动接管其他任务。取消时回收测试进程组后才释放锁；锁拥有者异常退出或子进程未清理时保留锁并报错，先确认没有测试/临时数据库进程，再清理锁。工作区自身仍保留 `.runtime/local-ci/lock`。

验签后的 `local-release.sh` 在独立的 `.runtime/local-release/source` 检出目标版本。仅该目录使用本批构建缓存、持有发布锁时的前后端 `--build` 共用独立的 `release-build` 队列。普通业务测试继续串行，已有任务不被中断。日志将锁等待和构建执行分别计时，上传与发布沿用原日志。受控 HTTP 浏览器在每个测试文件结束后退出工作进程，超时、失败、取消或缺少完整测试报告仍阻断发布。

已启动的旧版 CI 和绕过入口直接执行的命令不会自动加入队列。升级脚本后应等旧任务退出，再使用新入口，不要主动杀掉其他任务。

卸载只恢复当前 worktree 原来的钩子路径（先检查记录的路径）：

```bash
git config --get xiangyang.previousHooksPath
# 项目已启用 extensions.worktreeConfig：
git config --worktree core.hooksPath "$(git config --get xiangyang.previousHooksPath)"
```

## 强制执行规范

- 默认入口按规划运行：文档→docs，CI 配置→config，独立前端→frontend，独立后端→backend，OCR→ocr，网关→gateway；跨标准组件改动→partial。直接推 main 或标签时 pre-push 只自动运行非全量、未阻断的计划；任务分支不自动运行 CI。
- 数据库结构/迁移、认证权限、公共接口契约、依赖与编译配置默认部分 CI；未知路径阻断，既有全量失败记录不能自动触发新的全量。分类由 `local-ci-plan.mjs` 和行为测试维护。
- 全量须阿磊对本次任务明确同意：`--full` 必须同时传 `--reason`，原因写入该次 plan.json。
- 缺少可信基线时：已知局部范围运行部分 CI，仅签发已完成组件的证明；未知范围仍阻断。未完成测试不得登记成功状态。


## 对话任务的 PR 衔接

派单或续派时引用本节。开发端在下一次检查或提交前，核对任务工作树的 `scripts/verified-pr.sh` 和生效的推送钩子，先查已有进程和同版结果。

- **普通 PR** 按[批次发布流程](#批次发布流程)先看计划。计划只说明影响范围。完成本单专项、强制回归、适用的原路径证据和非作者独验。创建与发布已分离时，不例行追加无参整组检查或 `--desktop-only`，也不要求预先登记发布签名。
- **扩大验证** 涉及数据库迁移、权限、公共契约、共享依赖等高风险改动，或有明确检查要求时，提交前按[强制执行规范](#强制执行规范)补齐验证。范围不明、检查失败或必要证据缺失时，先解决再交审。旧版脚本或额外钩子要求证明时按实执行，不跳过钩子或改暂停标记。
- **交接** 按候选提交和代码树列出本单已测及复用依据、交给 D 的批次检查、未覆盖项及原因。换头后复核差异和证据。D 复核授权和实际版本，锁批后对最终 main 统一执行累计影响检查、登记签名并验签。批次 CI 入队后新就绪的 PR 留到下一批。正式检查失败时暂停合入和发布。

干净任务分支使用 `bash scripts/verified-pr.sh create "标题" /absolute/path/pr-body.md` 创建关联 Issue 的 PR。创建草稿时在正文路径后加 `--draft`，执行同样的关联 Issue、UI 证据和推送检查。已获授权时以 `bash scripts/verified-pr.sh merge PR编号` 合并，入口锁定最新 main 与精确 head。任务分支推送不触发 CI，用户已有自定义推送钩子仍执行；创建 PR 的推送不改写分支上游配置，避免使已验证环境指纹失效。自动独立审查为可选工具，不阻塞普通 PR。

合并后由发布负责人按[批次发布流程](#批次发布流程)统一准备最终 main。失败或未检查的范围必须如实说明。只涉及发布流程封闭文件集时，自动规划为 `partial` 并运行发布入口、队列、规划、缓存及契约定向测试；服务器发布脚本只有经过逐字核对、仅增加本轮计时与 npm 缓存参数的差异可采用该范围，其他发布脚本变化、混入其他文件或需要恢复失败范围时使用原组件检查。诊断只运行所选项、不重复安全扫描且不签发证明；正式 CI 仍运行仓库安全扫描。

`frontend/src/modules/chat-turn.ts` 是已审查的前端聊天生命周期模块，使用前端测试、构建及核心浏览器回归。其他 modules、路由与 API 按所属组件；鉴权与跨端公共契约按 backend、frontend。

图示窄范围不再按整个服务文件放行：仅允许 `llm.service.ts` 的 `MATH_DIAGRAM_OUTPUT_RULES`，以及 `wrong-question-coach-instructions.ts` 的 `WRONG_QUESTION_CHAT_DIAGRAM_PROMPT`、`WRONG_QUESTION_GEOMETRY_DIAGRAM_SCHEMA` 的无插值模板文本变化。声明、其他指令、插值表达式、执行逻辑、新增或删除文件变化均不采用该例外。

2026-09-21 核验：main 分支保护未启用，API 返回套餐限制。统一脚本是本地执行约束，GitHub 网页/API 仍可能绕开它。保护审计现在要求严格的 `local-ci` 必需检查，但代码修复不等于平台功能已启用；#695 继续保留平台限制。

### 批次发布流程

1. PR 终端用 `bash scripts/local-ci.sh --plan` 确认影响范围。用已登记的模块或单浏览器文件验证本次变更，在关联 Issue 或 PR 记录实际提交、执行项、复用项和剩余范围。只复测一个失败文件时使用 `bash scripts/local-ci.sh --check-browser-file frontend/test/文件名.mjs`。已有开放 PR 后可用 `bash scripts/local-ci.sh --pr 123 --check-browser-file frontend/test/文件名.mjs` 或 `bash scripts/local-ci.sh --pr 123 --check 组件`，把诊断绑定到该 PR 的远端完整 head。需要干净工作区。排队或执行期间发现同一个 PR 的 head 已更新，旧诊断以状态码 `75` 退出，运行中的子进程会先清理，再释放队列；它不会撤销既有有效证明。独立 PR 和主干发布检查继续原流程。
2. 相关 PR 分别审阅、按现有入口合并。同一批由一个发布负责人确认上次成功生产发布的完整 SHA，以及本次最终的 `origin/main` 完整 SHA。在该版本的干净工作区执行以下命令。签发环境沿用现有本机 CI 配置。

   ```bash
   bash scripts/prepare-release-ci.sh --production <最终main的SHA>
   ```

3. 入口读取实际运行的前后端版本，取两个版本中经祖先关系核实的较早版本来计算累积影响，再验证该基线签名和待发布 SHA 的 CI。首次尚无版本回执时，可沿用 `bash scripts/prepare-release-ci.sh <已核实的上次生产SHA> <最终main的SHA>`。同一用户和临时目录内，同批次并发准备只由一个终端执行和登记，后续调用复用仍有效的证明。期间 main 前移时，核对新增改动后按新 SHA 重来。成功后按[生产发布手册](GitHub-CI-CD发布手册.md)触发已获授权的部署。

同机各终端可将已实际启动过的 Chrome for Testing 完整路径保存为 `${XDG_CONFIG_HOME:-$HOME/.config}/xiangyang/local-ci/chrome-path` 的一行文本。任务明确提供 `CHROME_EXECUTABLE_PATH` 时优先使用该值。需要 Chrome 的计划（含单文件诊断）在端口预检和前端依赖准备后，用 Puppeteer 启动独立临时浏览器、打开空白页并执行脚本。启动或控制连接失败可再试一次，详见本轮 `chrome-startup.log`。连续失败先核对上述路径和 Chrome 安装。预检通过只证明浏览器可控。

受控 HTTP 浏览器组仅在报告完整、所有失败都是 Puppeteer 启动等待调试地址超时或控制连接关闭时，在原 30 分钟内按原文件清单重跑一次。首次失败保存在测试产物目录的 `browser.<进程号>.attempt-1.log` 和 `browser.<进程号>.attempt-1.json`。断言失败、页面脱离、用例超时、取消、跳过或混合失败仍阻断，数据库用例不自动重放。排查时先复测受影响文件，正式发布仍须通过原 CI 和签名校验。

`read-ci-terminal.sh` 对当前 main 的同一 SHA、同一轮运行仅展示 GitHub Actions 运行编号最大的成功投递，保留不同轮次。后到的失败同样覆盖旧提示。回执只用于唤醒协调流程，部署仍由 `require-successful-ci.sh` 独立验签。

### 桌面上传记录续学试跑

手动启动时指定同仓库的草稿 PR、试跑分支和独立的 detached Git 工作树。本机程序读取 GitHub PR 的 head，发现新提交后用现有 `--pr` 拍题桌面诊断执行续学试跑。日志按提交分别保存，处理结果前再次核对 PR 的 head。

```bash
python3 scripts/watch-photo-upload-resume.py --repo qshanx/xiangyang \
  --pr <草稿PR编号> --branch <试跑分支> --worktree <独立工作树> \
  --output <私有证据目录> --after <试跑前SHA> --once
```

录屏由 Puppeteer 在本机 Chrome 里录，从打开错题本的「上传记录」开始，覆盖继续学习、刷新返回以及回看完成记录。测试使用真实 Nest 和只监听本机的临时 PostgreSQL。外部模型回包受控，题图和账号都是合成数据。输出包含当前提交的 PNG、MP4 和诊断日志。

试跑由本机进程轮询 GitHub，需要 Python 3、gh、Node 22、Chrome、PostgreSQL、ffmpeg。上面的命令只处理一次有效提交。证据保存在指定的私有目录，钉钉等外发保持禁用。正式 CI 继续按批次运行。

### 拍题原图来源检查

当 PR 改到拍题入口、题卡与错题辅导相关代码，`verified-pr.sh merge` 在合并前检查 UI 证据清单中的 `photoSource` 回执。该检查也适用于声明「无可见变化」的相应代码改动。用 `bash scripts/verified-pr.sh merge PR编号 --check` 可只运行同一套合并前检查。普通 PR 与创建流程沿用原门禁。

- 主干 `.github/photo-acceptance-sources.json` 登记允许的用例 ID 与图片 SHA-256。默认用例为微信第 23 题。添加其他用户原图时只登记哈希和 ID，私有题图留在已登记的素材目录。
- 录屏驱动从 `scripts/photo-source-evidence.mjs` 导入 `uploadRegisteredPhoto(page, input, { imagePath, caseId, repository, head })`，从实际受测版本调用。函数将校验过的同一缓冲区交给浏览器，收到业务上传页回执后才签发来源回执。使用现有本机 CI 签发配置。回执只记录摘要、题号、上传页标识和版本。
- 将函数返回值保存为私有 JSON。用 `node scripts/pr-ui-evidence.mjs record 对照图URL H5_URL [录屏URL] --photo-source 回执文件` 生成证据清单，沿下方流程链接固定提交。合并时从主干读取登记表和签发人公钥，校验来源、签名、有效期和精确 PR head。受阻结果保留在验收记录。

### UI 验收证据

关联 [#1283](https://github.com/qshanx/xiangyang/issues/1283)。前端源码、公开资源、入口、Vite/TypeScript 配置及依赖清单，或 `backend/src/` 源码有改动时，在 PR 正文填写一个 `## UI 验收`。按用户可观察的结果选择类型，包括由后端引起的界面或操作变化。若没有可见变化，在该节填 `类型：无可见变化`、`版本：<完整提交 SHA>` 和 `原因：<为什么页面或操作结果未变>`。

```markdown
## UI 验收

- 类型：视觉
- 版本：<git rev-parse HEAD 输出的完整 SHA>
- 环境：隔离 staging，Chrome 1440 px，合成测试数据
- 对照图：![关键状态的改前改后对照](https://github.com/组织/仓库/blob/证据提交SHA/目录/comparison.png?raw=true)
- H5：[打开完整验收](https://github.com/组织/仓库/blob/证据提交SHA/目录/README.md)
- 证据清单：[对应版本和材料](https://github.com/组织/仓库/blob/证据提交SHA/目录/ui-evidence.json)
```

交互改动填写 `类型：交互` 并加上录屏链接，录下改变的入口、关键操作和可观察结果。图、H5 与录屏可用本仓库内固定提交的链接或 GitHub 原生附件。完整场景放在 H5，可在固定页面中附团队预览链接。使用合成数据或已脱敏的画面。

在实际运行过的干净 PR 工作区用下列命令生成清单。视觉改动省略最后的录屏地址。先固定图、H5 和录屏的链接，可以先发布素材提交或原生附件。再将生成的 `ui-evidence.json` 保存到证据分支的新提交，把清单的固定提交地址填回 PR 正文。证据提交和候选代码提交各有独立的 SHA，清单里的 `head` 对应候选代码。

```bash
mkdir -p .runtime
node scripts/pr-ui-evidence.mjs record "$comparison_url" "$h5_url" "$recording_url" > .runtime/ui-evidence.json
```

创建 PR 推送前和合并前，门禁都会读取固定版本的清单并核对其 `head` 和正文中的三类材料。代码提交变化后，需要核对并生成新版本的材料及清单。审阅人仍须实际查看图、页面和录屏，确认分享权限及演示轨迹。候选证据按原约定补正式环境验收。

## 已知影响范围默认部分 CI（2026-10-01 更新）

阿磊已明确：所有已知影响范围默认走部分 CI，只有他对本次任务明确同意才跑全量。默认入口优先复用可信成功证明；若旧证明引入与本任务无关的上游差异，或没有可信证明，则按本任务相对 main 的实际差异选择组件，并将证明标为 partial、计划标记 `baselineVerified: false`。这只证明所列组件通过，不表示未检查组件或整个 main 已通过。纯文档保留 docs 检查。

已知关键变更按受影响组件运行，未知范围先确定；当前提交已经失败或取消的组件检查不能借此跳过。经阿磊对本次任务明确同意的全量使用 `--full --reason`。CI 流程修复属于 config，采用部分配置检查后提交 PR。

## 2026-09-27 普通功能部分 CI 规则（关联 #898）

普通学生功能按已登记细组或业务模块运行，未登记的词汇、API、路由、状态等按 frontend/backend 组件运行；前后端一起修改为 partial。需要签发证明时仅覆盖实际通过的范围，不要求补全量。普通 PR 按[交接分工](#对话任务的-pr-衔接)执行。所选范围保留共享契约与必要的跨入口保护，不等于仅运行单条功能测试。

推送钩子先清理继承的 Git 工作区覆盖变量，再定位当前推送工作区。需要证明时复用该工作区已经通过的提交证明，不能误读主工作区后启动额外检查。

PR #900 评审修复：手工 `--partial` 必须覆盖自动规划的必需组件，不能缩小为单独前端而漏掉后端；未知范围不能通过此参数猜测组件。正式证明同时保存 SHA、Node、代码树、组件和固定基线，`--verify` 按该基线重新计算当前代码树要求的组件。旧的部分 CI 证明若缺少组件覆盖信息，不再作为可信基线或推送证明。`roles/`、`users/`、`permissions/` 的服务、控制器及 DTO 均按 backend、frontend 处理。


仅 config/docs 的检查使用独立的短任务锁，彼此串行；业务全量与前端、后端、浏览器等组件仍使用原重任务锁。config 与任何业务组件混合时仍进入重队列。每个 worktree 的本地锁继续防止同时安装或运行测试。此调整避免小型配置检查被多轮业务全量长期阻塞，不允许两个业务全量并发。


## 业务模块检查（关联 #898）

拍照、AI 错题本和 AI 教练的后端学习链路选择 `backend-student-learning`；前端按 `scripts/local-ci-frontend-suites.json` 登记的源码与依赖关系细分，选择器由 `scripts/local-ci-modules.mjs` 维护。各细组保留共享的便宜学习契约测试，浏览器按下表取组，两端保留构建，后端继续使用隔离 PostgreSQL。拍题 PostgreSQL 专项成功后，后续学生学习阶段不再重复加载专项已运行且内容未变化的测试文件（原有真实模型跳过条件不变）；专项失败、文件变化或外部数据库配置存在时保守保留。教材专用隔离库仅在相关测试被选中或宽范围检查时准备；`bash scripts/local-ci.sh --check backend-db-selection` 可在隔离数据库定向检查这两种情况，不签发发布证明。部分证明只覆盖列出的模块；模块证明不能覆盖整个组件。

| 前端范围 | 组件 | 当前浏览器文件数 |
| --- | --- | --- |
| 自主学习与课程目录导航 | `frontend-course-navigation` | 12 |
| 错题本与分本目录 | `frontend-wrongbook` | 15 |
| 拍题、核对、收录及拍题辅导 | `frontend-photo-study` | 24 |
| 错题辅导、历史及呈现 | `frontend-wrong-coach` | 17 |
| 题卡答题控件 | `frontend-question-card` | 13 |
| 跨组学习模块 | `frontend-student-learning` | 36 |

课程导航组只登记 `SelfDirectedLearning.vue`、`LearningCourseDetail.vue` 及相应测试，保留账号、导航、课程动画和共享浏览器保护。用 `bash scripts/local-ci.sh --check frontend-course-navigation` 实跑专项，路由、公共依赖等变化仍扩大范围。

表中为本次 #1085 复核时的文件数，可用 `node scripts/local-ci-modules.mjs --browser 组件` 核对当前清单。跨错题本/拍题/辅导的录入、目录返回及附件恢复测试同时登记到实际消费者。公共消息解析器 `aiCoachQuestion.ts` 影响普通教练、课程回退、错题及拍题，使用父学习范围；`CoachQuestionAnswer.vue` 控件仍可使用细组。错题本与拍题页面细组仅运行本人账号、错题与拍题相关的学习单测（拍题额外保留题卡与学习行为单测），共享源码变化仍走父级范围；每个细组保留语音入口、数学输入与题卡草稿保护；新发现的学习浏览器用例先保守纳入，评审归属后再登记。既有独立环境用例仍由其专用入口验收，不能把受控 HTTP 检查当成真实后端或模型验收。多个前端细组取测试并集，安装、构建、单测与浏览器各执行一次；父范围覆盖子范围时不重复跑子组。报告中的 `frontend-modules.json`、测试清单及 browser 的 `browser-files.json` 保留实际范围。

修改认证、数据库、公共服务或依赖时仍按实际影响选择组件；混合改动合并范围，同一组件已完整检查时不重复执行它的模块。尚未登记的业务路径仍按组件检查，不能声称所有业务已完成模块拆分。未知范围阻断。模块列表不是任意少跑用例的授权。

`WrongQuestionCoach.css` 只由同名页面的 scoped style 引用，与该页面选择 `frontend-wrong-coach`，保留该组的语音、输入和草稿保护。共享主题及未登记 CSS 仍选择整个 frontend；不按扩展名或相似文件名自动缩小。

学习报告的已登记生成、生命周期实现与测试使用 `backend-learning-report`，运行报告单测、隔离 PostgreSQL 专项与后端构建；认证、公共接口、数据库 schema 和其他共享改动仍按实际范围扩大检查。

教材后端新增 `backend-textbook`，已登记的专属目录、正文与导入改动自动选择教材回归，保留隔离数据库和后端构建。公共 RAG、通用版本服务、schema、认证和依赖仍扩大范围；教材前端暂按 frontend。自动暂停状态保留，不新增真实模型 benchmark。

## 阶段复用与配置诊断衔接（关联 #1085）

本工作区可复用完整通过的后端回归、确定性前端单测、已登记单文件和受控 HTTP 浏览器阶段的结果。后端回归绑定隔离 PostgreSQL 工具、Prisma 生成产物、后端与其实际使用的前端依赖。后端和浏览器阶段从指纹中排除顶层 CI 入口与只验证 CI 机制的两份自测。后端入口每次单独运行直接读取该入口的发布门禁契约，且 CI 配置自测仍按规划运行。缓存绑定源码、测试、选组、运行脚本、依赖锁、实际安装锁、Node/npm、操作系统、环境及 Chrome；浏览器还核对本次构建产物。测试子进程和阶段指纹都排除仅用于发布基线、复核和签发的变量。外层仍用实际生产基线计算累计范围，强制重查仍实跑，最终 main 单独签发和验签。构建与其他必要阶段仍执行；干净 SHA 和覆盖范围继续由原入口核对。

配置执行也使用同一包装器，报告名为 `configuration-execution.json`。配置脚本既有的发布和签名专用变量在计算指纹与启动测试前一并移除。缺少 `GIT_CONFIG_COUNT` 时，配置阶段同时清理失效的 `GIT_CONFIG_KEY_n` 和 `GIT_CONFIG_VALUE_n`。仍有有效计数时保留配置并禁用阶段复用。配置与后端阶段对 `.agents/skills/` 下指向仓库 `skills/` 内且目标文件已纳入校验的链接，同时校验链接和目标内容。实际测试使用的外部输入仍禁用复用，正式发布签验继续使用调用方环境。`--check config` 仍强制实跑且不签证；完整成功后可保存本工作区配置阶段证据。提交相同内容后，默认入口重新执行安全检查、依赖校验及自动覆盖核对，仅在内容/环境/工具/日志一致时复用配置执行，再由既有干净 HEAD 流程签发证明。诊断记录本身不能用于 `--verify`、发布或作为规划基线；它也不能替代其他必需组件。

证明和阶段缓存共用稳定本机身份：macOS 读取 `IOPlatformUUID`，Linux 读取 `/etc/machine-id`，仅保存项目专用 HMAC 摘要，不保存或输出原值。网络 hostname 变化不再使相同机器失配；不同机器、Node/系统、真实输入变化仍失效。身份不可读取或无效时不建立复用、拒绝保存证明，不回退到 hostname。证明环境格式为 v3；默认成功快捷路径与 `--verify` 同时核对共享凭据及覆盖元数据的当前本机环境。旧格式或缺少完整环境元数据的 stamp 不导入、不静默迁移；旧记录保留，升级后重新经过正常门禁。身份不可用时保留撤证标记，恢复后必须实跑才能重新签证。显式 `--verify` 与默认成功快捷校验沿用同 SHA 锁，避免身份失败覆盖另一工作区的撤证范围；仅校验不占全局配置/业务执行队列、不运行测试或重录成功。

配置变更中，只有审核工具、教材上传工具或隔离环境工具的已登记文件（可附文档）分别执行对应测试组；跨组、共享入口、未登记或删除文件保持完整配置检查。细组证明记录组名并在验证时重新核对实际差异；教材组仍运行隔离 PostgreSQL，失败重试和全量不使用细组。测试夹具使用短定时模拟心跳，不改变正式提示间隔。

配置中的真实 PostgreSQL 上传/回滚集成用例由同一入口拆为 `configuration-postgres`，始终实跑且不进入缓存；内部通过 `local-ci-config.sh --postgres` 选择。即使 `configuration` 命中，它失败也会阻断/撤销正式证明。数据库、迁移及真实业务验收不因配置复用而跳过。

消费当前提交树的前端发布归档检查单列为 `configuration-archive`，内部使用 `local-ci-config.sh --archive`，每次核对实际 HEAD，不缓存。脏诊断检查的旧 HEAD 不可代替提交后的归档验证。`BASH_ENV`/`ENV`、Node/Python 加载参数、大小写不敏感的 npm node-options/script-shell/cafile 外部入口、ts-node的PROJECT/CWD/COMPILER/COMPILER_OPTIONS、证书/动态库及 Git 外部配置等外部文件入口也禁用配置复用，不读取文件内容；配置子进程将默认用户/系统 Git 和用户 npm 配置隔离到 `/dev/null`，默认全局 npm 配置使用保留的不存在路径（该处一旦出现文件即禁用缓存），Git测试夹具清理环境后及Python hook的Git元数据查询也保留系统隔离，不继承本机默认签名、hooks 或 npm script-shell；不能仅绑定路径字符串。

配置的 Git 子进程及清理环境的消费者禁用系统属性并固定空的用户 attributes，不改调用方工作区忽略规则；指纹枚举保留调用方 Git ignore，避免读取全局忽略的私有文件。实际 shasum 的 Perl 模块注入变量 PERL5OPT/PERL5LIB/PERLLIB 存在时禁用缓存。

配置子进程强制 `PYTHONNOUSERSITE=1`，不加载默认用户 site 的启动代码；不读取私有启动文件。

配置指纹保守绑定整个仓库的已跟踪及非忽略文件（排除私有区、依赖和构建目录），不沿用前端较窄根目录或生成证据排除；另绑定后端安装锁、其他已安装组件的安装锁及 Node/npm/主机环境和所用 Bash/Git/Python/PostgreSQL/shasum/Perl 等工具及其绝对 shebang 解释器字节。未知内容变化仍失效。配置或夹具新增宿主命令或解释器时，须同步工具绑定清单，或保留为独立实跑。发现本地环境文件或外部路径/文件/目录输入时禁用配置复用，不读取这些私有输入。失败/取消/损坏日志、执行中输入变化与共享证明撤销恢复继续实跑；安全检查、队列及提交覆盖门禁没有跳过。

`docs/acceptance/photo-two-entry/results/<run>/` 下已知生成输出不参与阶段缓存：`final-ci.json`、`http-pg-result.json`、`review-correction.json`、`verification.json`、`raw/*.json` 和 `images/*.{png,jpg,jpeg,webp}`（均为该层直接文件）。新增、归档、改写或删除这些报告/截图不改变测试输入。真实 `manifest.json`、根 `images/` 夹具、验收脚本及未识别的 results 文件仍绑定；不可将测试输入放入这些生成输出位置，新增测试消费者时须同时核对缓存边界。该排除不改变选组、构建缓存、外部输入禁用或失败/取消撤证。

每次终端调用变化的 `CODEX_TOOL_CALL_ID` 属于执行元数据，不参与测试输入摘要。只由后端 PostgreSQL 测试消费的浏览器开关及 #1074 外部证据参数，由前端阶段包装器从子进程环境和缓存指纹同时移除，后端阶段收到这些参数时会实跑。其他未知变量、前端开关、测试选组及工具环境继续参与校验，不能整体忽略 `CODEX_*`、`ISSUE*` 或环境。独立 CLI 与真实入口夹具覆盖后端开关切换后复用，并确认前端语义环境变化仍实跑。

前端单测和受控 HTTP 浏览器在未引用后端教材引用服务时，允许复用仅 `backend/src/rag/source-citation.service.ts` 实现变化前的成功结果。显式消费该服务时恢复完整指纹。其他后端源码、共享契约、依赖、测试和浏览器构建产物继续参与原检查。后端和配置的校验范围不变，复用不跨工作树，也不代替最终主线验签。

输入变化、失败、取消、日志损坏或执行期间文件变化使阶段结果失效。外部 manifest/图片、验收或真实服务模式、外部 URL/数据库以及本地前端环境文件存在时禁用复用，不读取私有输入来生成缓存。独立数据库与迁移检查、真实模型和服务验收始终实跑。后端阶段有外部回执或本地报告目录时也实跑。`--check` 会实跑所选范围，但可复用输入完全一致的单文件浏览器结果。发布批次的部分 CI 在同一工作区重试时，允许复用输入一致且已通过的后端、前端单测和浏览器阶段，失败阶段与配置仍实跑。远端状态要求重验、主机身份异常、其他工作区的失败记录和获授权的 `--full` 强制实跑。

阶段缓存位于被忽略的 `.runtime/local-ci/stage-cache/`，删除它只导致下次重新执行，不影响版本化源码。维护者新增外部测试输入时须同步禁用规则及配置行为测试。正常迭代不要把强制实跑当成固定前置步骤；报告实际执行、复用及未验证范围。

`*-execution.json` 的 `result=reused` 和 `cacheDecision=hit` 才表示命中；`cached=true` 仅表示此次实际执行后写入了可复用记录。未命中的 `cacheDecision` 区分 `forced-execution`、`no-record`、`environment-changed`、`inputs-changed`、`invalid-record`/`invalid-log` 等；`local-env-file`、`external-input` 等表示禁用复用。`cacheWriteReason` 说明实际执行后是否存储成功，或因阶段失败、不完整日志、输入不稳定而未存储。环境变化时，`environmentChanges` 列出新增、移除、值改变的变量名，`environmentSourceLog` / `environmentCompletedAt` 指向比较的前次成功记录；不输出变量值或外部地址。每轮 execution 与缓存记录的 `environmentFingerprint` 仅保存按变量名生成的 HMAC；随机诊断密钥在本工作区被忽略的 `stage-cache/environment-hmac-key`（权限0600），不进入报告或版本库，避免对敏感值进行离线字典猜测。诊断摘要不代替原有完整输入与日志校验。旧记录缺少逐项历史或诊断密钥变化时，`environmentChanges.available=false`、`reason=missing-history`，不能恢复旧值或编造变量归因；实际失效仍保守实跑。指纹失败只输出固定原因码，不输出异常内容。

## 正式发布 CI 终态和批次隔离

正式发布入口完成一轮带 `release-batch` 计划的正式检查后，把实际主线 SHA、运行号和终态提交给 `ci-terminal-relay.yml`。Actions 保留结果线索，原总控用 `bash scripts/read-ci-terminal.sh` 读取后回查实际日志及签名。Action 自身成功只代表收件。终态投递失败会保留原 CI 退出码和报告，原巡检可照常恢复。需要重投时，在实际被测的可信检出运行 `bash scripts/publish-ci-terminal.sh <SHA> <summary.txt> <原正式入口退出码>`。

单张 PR 独验失败或证据过期，验收班退回该票及依赖它的票，其他已授权且独立的候选继续验证和预合。若组合验证才失败，先在集成工作树用同一失败检查缩小到最小触发组合，移出相关票后复验剩余候选。最终共享主线出现正式红灯时，该主线的合入和发布按原批次暂停，独立票继续准备。主线恢复、实际 SHA 验签且发布工位空闲后，原验收端按授权续跑。每个冻结批次只对实际最终 main 运行一次正式 CI，先查同 SHA 的在途或既有证明。
