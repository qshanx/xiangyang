# 按模块与用户路径选择 CI 的设计

关联 #898。状态：设计稿；本文件不表示以下能力已全部实现。

## 目标与已确定规则

阿磊要求：纯前端改动检查受影响的前端部分，纯后端改动检查受影响的后端部分；涉及完整功能链路时，只运行相关端到端路径。避免一次普通修改触发两千多个无关测试，也避免修复少量失败后重复整包执行。

所有检查继续通过 `bash scripts/local-ci.sh`，使用本地串行队列。部分 CI 已有持续授权。整仓全量只能在阿磊对本次任务明确同意后执行；数据库、公共代码、缺少基线、合并、部署、上次失败都不自动授予全量权限。未知影响阻断，不能猜测测试范围。

本设计调整测试调度、覆盖证明和测试组织；不改变业务行为，不删除现有测试，不恢复云端 CI。真实学生、真实模型及生产数据验收继续单独记录。

## 当前问题

现有 backend/frontend 组件入口整包枚举测试。已补的 student-learning 模块把拍照、错题本、教练及部分共享契约组合为一个集合，但仍偏粗，且部分测试发现依靠文件名规则。`core-learning-suites.json` 已列出各层用例，尚未形成源码、依赖和用户路径之间的完整关系。

最近拍照修复的一轮执行包含后端 2420 个测试；仅浏览器失败后，下一轮又重跑后端。另一个发布对话把缺少提交证明误解为必须补全量，旧工作区仍有关键文件自动映射 full 的规则。前者是执行粒度问题，后者是授权和入口版本问题。

浏览器测试也需区分：使用 Mock API 验证页面交互，是前端浏览器检查；连接真实隔离后端与数据库，才是本地端到端。不能把前者或源码字符串断言写成后者的通过证据。

## 方案选择

| 方案 | 优点 | 局限 |
| --- | --- | --- |
| 显式模块清单 + 依赖分析补充（采用） | 易审查，能表达动态路由、数据库和用户路径 | 需要维护清单及检查漏登记 |
| 完全依赖静态 import 图 | 普通代码可自动追踪 | 无法完整识别动态加载、源码读取测试、数据库关系及运行时连接 |
| 每次人工列测试文件 | 起步快 | 容易遗漏、不同对话选择不一致，不能作为正式默认门禁 |

模块清单是权威定义；静态依赖分析只增加受影响模块，不能以“没找到 import”删除清单指定的覆盖。第一阶段用已有目录与显式共享依赖即可落地，静态分析作为后续补充，不阻碍清单方案实施。

## 模块、检查与路径分开登记

建议新增 `scripts/local-ci-modules.json`，取代不断扩展的文件名正则。每个模块登记：稳定 ID、前端源码、后端源码、接口/数据库依赖、共享模块依赖，以及各层检查 ID。测试文件可以归属多个模块，执行时按检查 ID 去重。

每个检查登记：类型、准确测试文件或受审核的文件集合、输入依赖、执行环境、是否允许跳过。入口根据检查类型选择固定执行器，清单不能注入任意 shell 命令。文件集合使用受审核的目录/模式；新增测试必须匹配清单或触发漏登记错误，不能静默漏跑。

检查类型为 `frontend-unit`、`frontend-browser`、`backend-unit`、`backend-api`、`database`、`contract`、`e2e`、`build`、`config`。不再以一个 backend 标签同时代表这些检查。

端到端路径独立登记路径 ID、参与模块、依赖接口/表、测试文件和环境。例如 `wrongbook.exit-and-resume` 表示进入学习、退出保存、返回错题本、再次打开。它不能被单测或 Mock 浏览器检查代替。

首批模块按现有业务结构登记：拍照采集、错题本列表与笔记本、AI 错题教练、学习状态与家长投影、朗读、词汇、课程学习与目录、教材/RAG、题库、认证权限、公共导航。前后端分别登记归属，不因同属“学生端”就绑定为一个大集合。此清单是迁移顺序，不表示当前已完成所有归属审查。

## 自动选择规则

```mermaid
flowchart LR
  A[基线与当前代码树差异] --> B[模块归属]
  B --> C[共享依赖与接口/表影响]
  C --> D[所需各层检查与端到端路径]
  D --> E[去重并核对可复用证据]
  E --> F[本地串行执行]
  F --> G[按实际覆盖签发证明]
```

1. 使用完整代码树差异，包含新增、修改、删除和重命名；不只读取最后一次提交。优先已有可信本地基线，缺少基线则按任务相对 main 的差异规划，明确标记未验证的上游范围。
2. 每个业务文件必须有归属。共享文件可以属于多个模块；共享服务改动计算已登记消费者的依赖闭包。发现未登记消费者、文件或动态依赖时阻断对应范围，给出待补清单。
3. 按文件性质选择层级：前端实现不默认选择后端单测；后端实现不默认选择前端单测。跨模块共享依赖会扩大到相关模块，不能扩大为“所有学生端”。
4. 页面交互改动选择相关前端浏览器检查。后端行为、状态持久化、接口语义或前后端衔接改动选择受影响的端到端路径。只有前端改动，也可能影响完整用户路径；此时端到端环境会启动后端，但不因此执行整套后端回归。
5. 接口响应结构、鉴权、错误语义变化加入契约及消费者检查。数据库结构修改按表、关系、读写服务及其消费者规划；只写课程目录数据的脚本不等同于全库结构修改。
6. 所属组件依赖/编译配置变化可覆盖该组件全部模块及必要消费者，并明确说明规模。它仍是部分范围；若推导结果等于整仓全量，停止并等待本次明确授权，不用 partial 标签掩盖 full。
7. 测试文件本身改动必须执行该文件；清单、执行器、证明协议改动执行对应调度合同检查及受影响执行器检查。构建暂按所属组件执行，因为编译边界仍是 backend/frontend；不为减少构建而虚构模块编译隔离。

## 典型执行范围

| 改动 | 所需检查 | 默认不加入 |
| --- | --- | --- |
| 错题本卡片排版 | 对应前端检查、卡片浏览器路径、前端构建 | 后端回归、教材导入、词汇 |
| 拍照识别后的页面跳转 | 拍照前端检查、识别到教练的相关路径、前端构建 | 无关后台页面、整套后端单测 |
| 错题学习退出时保存状态 | 状态后端单测/API/数据库检查、退出再打开路径、后端构建 | 无关教材与题库检查 |
| 前后端一起调整退出保存 | 两端相关检查、数据库检查、退出再打开路径、两端构建 | 其他学习路径 |
| 某课程目录写入脚本 | 目录结构、真实隔离数据库的写入/重复执行/漂移回滚检查、后端构建 | 无关前端回归 |
| 发布入口新增目录写入 | 上一行 + 发布配置/入口检查 | 整仓回归；生产实际写入仍需独立验收 |

## 环境和跳过规则

数据库检查使用临时隔离 PostgreSQL，执行对应实际迁移或写入脚本。不同用例有专属库名/环境变量时，由执行器显式提供，不能把未配置导致的 skip 当成数据库检查通过。模块间避免共享可变数据，退出后清理。

正式门禁要求被选中的必要检查实际运行；缺失浏览器、数据库、种子数据或必要用例跳过均阻断。依赖外部真实教材/模型的专项验收在清单中标记为独立验收，不偷偷算作本地通过，部署/验收规则继续核对它们的真实证据。

前端普通测试与真实浏览器检查分开执行，避免同一浏览器文件先被整包扫描再正式执行一次。宽泛文件如 mobile-release 中的多个业务场景逐步拆成独立测试文件；尚未拆分时运行整个相关文件，并如实说明额外范围，不声称已精确到单场景。

## 失败迭代与证据复用

开发阶段执行失败用例及直接相关检查，不签发完整发布证明。变更稳定后只执行一次最终自动计划。失败后定位日志并修复；最终门禁可复用未受修复影响的成功检查，其余重新执行。没有完成的、取消的、失败的记录都不能复用。

第一阶段继续使用现有相同 SHA/代码树证明复用，不增加跨提交缓存。第二阶段才引入逐检查输入指纹：源文件及共享依赖、测试与 fixtures、接口/数据库定义、组件锁文件、执行器/清单版本和工具链环境共同组成指纹。新增、删除依赖也必须改变指纹；依赖无法可靠枚举时禁止跨提交复用。

逐检查复用不直接沿用旧提交证明。最终监督器必须核对当前干净 HEAD、完整计划、全部必要检查及输入指纹，再为当前 SHA 签发新的聚合证明。失败只使相关检查失效，但聚合证明在任何必要检查未通过时均无效。测试期间代码树变化、脏工作区不签发证明。

证明包含 SHA、代码树、基线及其可信状态、清单版本、模块、实际测试文件/路径、各检查执行或复用来源、未检查范围。模块证明不能冒充整个组件；本地端到端证明不能冒充线上验收。

## 入口与多工作区

保留 `--plan`、默认自动执行、`--verify`、`--check`、`--partial` 与明确授权后的 `--full`。正式默认入口由清单生成检查集合；手工部分选择只能增加覆盖或等效覆盖，不能遗漏自动计划所需检查。`--check` 继续是诊断。

推送入口只核对/执行该任务的最终计划，不因缺少远端状态启动整仓测试。部署要求精确部署提交具有覆盖该提交变更的可信 local-ci 证明，不要求它必须标为 full；合并提交需重新规划和聚合，相关输入不变时可复用检查证据。

为清单与证明协议登记版本。旧 worktree 不理解新版模块或证明时，明确要求同步入口，不能退回整组件/整仓重跑。共享 Git 与 Codex 钩子检查计划范围和版本；钩子是防误操作措施，不能声称它覆盖所有终端执行方式。

正常部分 CI 不增加人工确认或要求用户手工执行。`--partial` 的覆盖校验只由正式入口负责，外层钩子直接放行，不重复调用规划器或用跨版本模块规则拒绝已知部分范围。默认计划为已知部分范围时允许执行。入口过旧、计划失败或缺少证明由 AI 更新入口、核对范围和补齐验证；只有确实需要本次全量授权或外部权限时才向阿磊提出具体问题。

## 实施顺序与验收

1. 建立清单及归属审计，把现有错题学习大集合拆成拍照、错题本、教练、状态四个模块；先保持现有证明机制。验证代表性文件、新增/删除文件、共享依赖和漏登记均按规则规划。
2. 接入各层执行器及所需隔离环境，把对应浏览器路径和必要数据库检查变成真实必跑。验证纯前端不启动整后端测试；跨端只选择对应链路；环境缺失/必要 skip 阻断。
3. 逐项登记朗读、词汇、课程、教材/RAG、题库、认证和导航；拆宽泛端到端文件。未登记业务保持明确限制，不偷偷用大组件兜底。
4. 调度与覆盖稳定后加入逐检查指纹复用。用真实临时 Git 仓库验证只修浏览器测试时复用未变后端检查；共享依赖、锁文件、数据库、执行器变化均使相关证据失效。
5. 同步推送/发布验证和旧工作区版本门禁。验证数据库改动、缺少基线、合并或部署都不会自动运行 full；推送与部署不能接受遗漏必要模块的证明。

成功以实际选择与执行证据衡量：选中模块/文件数、实际测试及 skip 数、数据库/浏览器启动次数、耗时和复用原因。不给尚未测量的节省比例；不以“测试少了”代替覆盖正确。整个迁移过程只跑改动关联的调度检查和试点路径，全量仍需阿磊本次明确同意。

## 首批模块的具体清单

以下是按当前工作区文件核对的设计映射，列出的代表性文件均已确认存在。它不是完整覆盖证明；实施时要将每个剩余文件归属到清单，并审计 imports、动态入口与 fixture 依赖。当前工作区包含其他任务的未提交改动，清单不授权把这些业务改动一并提交。自动 CI 仍处于阿磊要求的临时暂停状态。

### 1. photo-capture：拍照采集

前端范围：`usePhotoCamera.ts`、`components/photo-study/` 的相机与选区组件、`DesktopPhotoStudy.vue`、`PhotoStudyEntry.vue`，以及 `photo-study-image.ts`、`photo-study-navigation.ts`。后端范围：`photo-recognition.service.ts`、`photo-regions.ts`，及拍照批次创建/识别的 API。

| 检查 | 现有文件 |
| --- | --- |
| 前端状态 | `frontend/test/photo-study-state.spec.mjs` |
| 前端浏览器 | `frontend/test/photo-study-camera.browser.integration.spec.mjs`、`desktop-photo-study.browser.integration.spec.mjs` |
| 后端识别/区域 | `backend/test/photo-recognition.spec.ts`、`photo-regions.spec.ts` |
| 真实数据库 | `backend/test/photo-study-batch.postgres.integration.spec.ts` |

用户路径 `photo.recognize-to-coach`：拍摄/选择图片 → 识别 → 直接进入学习教练，不能多出未要求的手工“开始学习”步骤。该路径同时依赖 photo-capture 与 ai-coach；只有相机布局改动不自动选教练全部单测，入口跳转或识别响应变化则加入这条衔接路径。

### 2. wrongbook-management：错题本管理

前端范围：学生端 `WrongBook.vue`、`WrongQuestionThumbnail.vue`、`wrong-question-notebooks.ts`。后端范围：`student/notebooks/`、错题本列表/归属控制器，以及 `learning-core/correction/implementation/` 中的 book reader/handler。家长端同名页面单独登记消费者，不能仅凭文件名相同认定属于学生页面测试。

| 检查 | 现有文件 |
| --- | --- |
| 前端卡片/本分类 | `frontend/test/wrong-book-compact-layout.spec.mjs`、`wrong-book-answer-visibility.spec.mjs`、`wrong-question-notebooks.spec.mjs` |
| 前端浏览器 | `frontend/test/wrongbook-notebooks.browser.integration.spec.mjs`、`wrongbook-picker.browser.integration.spec.mjs`、`wrong-question-cards.browser.integration.spec.mjs` |
| 后端列表/本分类 | `backend/test/student-notebooks.spec.ts`、`wrong-question-list-status.spec.ts`、`wrong-question-book-interface.spec.ts`、`wrong-question-book-http-adapter.spec.ts` |
| 真实数据库 | `backend/test/student-notebooks.postgres.integration.spec.ts` |

用户路径 `wrongbook.organize`：新建笔记本 → 收录题目 → 刷新 → 按笔记本找到题目。路径 `wrongbook.open-coach`：从题目进入正确学习会话。前者归属管理模块；后者还依赖教练模块，不绑定全部拍照测试。

### 3. ai-coach：AI 教练

前端范围：`WrongQuestionCoach.vue`、教练 workspace 样式、`wrong-question-stream.ts`、`wrong-question-coach-route.ts`、`wrong-question-load-failure.ts`、`aiCoachQuestion.ts` 和 `wrongCoachPresentation.ts`。后端范围：对话、练习、教学响应、评估及 AI 请求策略；拍照辅导接口也是该模块消费者。

| 检查 | 现有文件 |
| --- | --- |
| 前端状态/流式 | `frontend/test/wrong-question-stream.spec.mjs`、`wrong-question-coach-route.spec.mjs`、`wrong-question-load-failure.spec.mjs`、`wrong-question-request-elapsed.spec.mjs` |
| 前端浏览器 | `frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs`、`wrong-question-stream.browser.integration.spec.mjs` |
| 后端对话/评估 | `backend/test/wrong-question-conversation.spec.ts`、`wrong-question-manual-next.spec.ts`、`wrong-question-dialogue-practice.spec.ts`、`wrong-question-assessment-recovery.spec.ts`、`wrong-question-model-failures.spec.ts` |
| 拍照教练/数据库 | `backend/test/photo-coaching.spec.ts`、`photo-coaching.postgres.integration.spec.ts` |

用户路径 `coach.answer-and-advance`：进入学习 → 回答 → 评估 → 按产品规则进入下一阶段。路径 `coach.stream-failure-and-retry` 检查流式失败、错误展示与重试。阶段规则与持久化改动还选择 learning-state，单纯气泡排版不运行数据库写入测试。

### 4. learning-state：学习状态与投影

前端范围：`wrong-question-correction.ts`、学习历史展示，以及退出/恢复状态的消费逻辑。后端范围：错题 lifecycle writer/coordination、progress history/conversation progress，以及对应家长进度投影。`student-uploaded-wrong-question.service.ts` 涉及上传、教练和持久化多个职责，整个文件暂归属多个模块；不能凭改了几行就宣称只有一个模块受影响。

| 检查 | 现有文件 |
| --- | --- |
| 前端状态 | `frontend/test/wrong-question-correction-status.spec.mjs` |
| 后端生命周期 | `backend/test/wrong-question-lifecycle-stage-a.spec.ts`、`wrong-question-lifecycle-coordination.spec.ts`、`wrong-question-conversation-progress.spec.ts` |
| 后端数据库 | `backend/test/wrong-question-conversation-progress.postgres.spec.ts`、`five-step-completion-evidence.postgres.integration.spec.ts`、`five-step-reflection-atomic.postgres.integration.spec.ts` |
| 家长投影消费者 | `backend/test/guardian-progress-report.spec.ts`、`guardian-progress-report.http.spec.ts`、`guardian-progress-report.postgres.spec.ts` |

用户路径 `learning.exit-and-resume`：学习过程中退出 → 错题本保留 → 刷新/重新连接 → 打开后恢复权威状态。路径 `learning.complete-and-project`：完成 → 完成证据落库 → 错题状态及相关家长投影一致。家长页面只有在其实际展示/接口受影响时才增加前端检查。

## 端到端路径与现有用例的衔接

现有 `frontend/test/integration/core-learning.browser-postgres.spec.mjs` 是真实后端/数据库浏览器执行入口的候选基础。上述路径 ID 是新清单设计，不代表已经存在独立同名测试。实施时从现有场景提取并补足缺失路径，每条路径必须在真实隔离环境验收后才能登记为正式检查。

`backend/test/wrong-question-full-flow.postgres.integration.spec.ts` 是后端完整流程检查，不代表浏览器已完成同样路径；它要求专属数据库和图片输入。现有 photo/coach 浏览器文件是否 Mock 后端，必须逐个审计后标为 frontend-browser 或 e2e，不能依据文件名中的 integration 判定。

所需专属数据库环境已发现 `PHOTO_STUDY_TEST_DATABASE_URL`、`WRONGBOOK_PROGRESS_DATABASE_URL` 和 `WRONG_QUESTION_ACCEPTANCE_DATABASE_URL`。执行器负责创建正确的隔离库并提供合成图片；环境缺失造成的 skip 在必要检查中算未执行，不算成功。

## 规划结果的验收例子

| 改动 | 必须选中 | 不应选中 |
| --- | --- | --- |
| 学生错题本卡片样式 | wrongbook-management 前端检查、相关卡片浏览器用例、前端构建 | 后端全部测试、识别数据库、词汇 |
| 识别完成后跳转 | photo-capture 前端检查、`photo.recognize-to-coach`、前端构建 | 全部教练/后台浏览器路径 |
| 错题退出保存后端逻辑 | learning-state 后端/API/数据库、`learning.exit-and-resume`、后端构建；共享服务必要消费者 | 无关教材导入和题库 |
| 修改笔记本归属接口 | wrongbook-management 后端/API/数据库、接口消费者前端检查、`wrongbook.organize` | 全部 AI 教练练习测试 |
| 只修改某条端到端用例 | 该用例、对应执行器合同；最终证明重核对覆盖 | 输入未变的全部后端检查重复执行 |

手工选项不能绕过这些必需项。所有代表性变化都用临时仓库和模拟执行器验证规划，业务路径再在隔离环境验证一次；目前只交付设计，不启动这些检查。


## 教材模块部分 CI

阿磊本次要求是把教材接入 CI，并非增加 benchmark。新增 `backend-textbook`：教材专属源码、目录/正文/导入脚本和对应回归测试自动选教材模块。复用现有按文件执行器，保留隔离数据库和后端构建；不调用真实模型、不重新 OCR、不自动评测全部教材。

七年级教材正文修复脚本 `apply-reviewed-lesson-knowledge-point-catalog.ts` 及正文 catalog 实现选该模块。公共 RAG 服务、通用文档版本服务、共享课程服务、schema、认证和依赖变更仍按实际消费者扩大组件。教材模块证明可被整个 backend 证明覆盖，但教材模块不能证明整个 backend 或学生学习模块。

当前实现为后端教材模块；教材前端仍按 frontend 检查，尚未声称前端教材也完全模块化。生产部署脚本本身仍按既有 backend/config/frontend 范围检查。自动 CI 暂停状态保持；调度合同验证不等于教材内容、真实 RAG 或线上专项验收。
