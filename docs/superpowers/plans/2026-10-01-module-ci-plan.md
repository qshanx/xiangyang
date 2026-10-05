# 模块 CI 实施计划

关联 #898。依据 `docs/superpowers/specs/2026-10-01-module-ci-design.md`。状态：实施计划，尚未执行以下完整迁移。执行方式为单个负责工作区串行推进，不派生多个会话同时跑测试。

## 交付边界

首个交付只落地 photo-capture、wrongbook-management、ai-coach、learning-state 四个模块的清单、自动规划及各层执行。后续再登记其他业务、拆宽泛端到端文件和实现跨提交缓存。不将当前 student-learning 大集合改个名字就称为四模块隔离。

阿磊要求的自动 CI 暂停继续有效：实现阶段可以编辑清单和执行器、做静态审查，但不得自动恢复钩子或启动业务门禁。下面列出的检查是恢复验证后的验收要求，不表示现在已运行。实现授权与恢复自动 CI 是两个独立动作。

当前主工作区有多个任务的未提交业务改动，不能整包提交。沿用独立 CI 工作区，先同步最新 main，再只移植本任务所需改动。保留已有教材发布的精确范围规则，不把它们替换为过时版本。

## 第一阶段：建立清单与覆盖审计

修改/新增：

- `scripts/local-ci-modules.json`：模块、源码归属、共享依赖、检查和路径定义。
- `scripts/local-ci-modules.mjs`：解析及校验清单，替代临时 learningTest 文件名分类。
- `scripts/test/local-ci-module-registry.spec.mjs`：清单完整性及边界检查。

模块记录 `id`、`frontendSources`、`backendSources`、`dependsOn`、`checks`、`paths`。检查记录 `id`、`kind`、`owner`、`files`、`inputs`、`environment`、`required`。路径记录 `id`、`modules`、`checks`。检查仅引用固定执行器，禁止任意命令字段。

首先登记已有设计列出的文件，再逐个审计四模块相关的 imports、控制器路由、fixtures 和数据库访问。其他已知组件暂保留原范围；若变更属于一个未审计模块，计划必须显示“模块尚未细分，组件范围检查”，不能偷偷当成精细模块通过。若影响未知则阻断。第一阶段不声称其他业务已精细化。

验收：引用文件存在；检查有非空集合；模块/路径 ID 唯一；依赖引用有效且无意外环；新增用例不能漏登记；删除文件不能留下空检查；一个文件多模块归属能够正确表示。宽泛共享服务不得按修改行号猜测归属。

## 第二阶段：规划器生成具体检查集合

修改：`scripts/local-ci-plan.mjs`；新增 `scripts/test/local-ci-module-impact.spec.mjs`。

流程为完整树差异 → 文件归属 → 已登记共享依赖消费者闭包 → 所需检查/路径 → 去重。继续输出既有 scope/components，同时增加 `policyVersion`、`modules`、`checks`、`paths`、逐项 `selectionReasons`、`unverifiedBaseline`、`unchecked`，方便旧证明流程过渡。

不在这个阶段引入跨提交结果缓存。前端只选择前端检查及受影响用户路径，后端只选择后端检查及受影响用户路径；端到端启动后端不等于选择后端全部单测。暂按所属组件保留构建。

使用临时 Git 仓库构造新增、删除、重命名和跨提交变化，验证设计中的代表性例子：卡片样式、识别跳转、退出保存、笔记本接口、共享认证、迁移、依赖更新。计划必须解释扩大范围的具体依赖；缺基线、失败记录、发布操作均不自动升级 full。

完成条件：每个代表性变化得到确定的检查 ID 集合，既不漏掉必需项，也不加入无关业务模块；未知路径有明确错误及待补归属。

## 第三阶段：接入各层执行器

修改：`scripts/local-ci.sh`、前后端 `scripts/run-ci-tests.js`、`scripts/run-core-learning-tests.mjs`、`scripts/run-core-learning-browser.sh`。新增 `scripts/test/local-ci-module-execution.spec.mjs`。

监督器从计划传递准确文件集合，清空外部继承的选择变量。普通前端测试不再次执行浏览器文件。相同检查只运行一次；共享构建与环境准备复用一次，业务检查仍串行。执行器不能收到空集合后退回整个目录扫描。

先用临时目录、少量合成测试和模拟环境验证选择与失败传播，不跑业务套件。选中用例失败、执行器异常或必要环境缺失必须使整体失败；手工缩小范围必须被覆盖校验拒绝。

完成条件：输出报告能核对计划中的每个检查及实际执行文件；没有额外整包调用；诊断不签发证明；脏工作区/测试期间变化不签发证明。

## 第四阶段：补真实数据库环境与独立路径

先审计 `backend/scripts/test-photo-study-postgres.sh`、`backend/scripts/test-with-isolated-postgres.sh` 及现有 core-learning 隔离服务器，不盲目替换原迁移/约束验证。新增或调整专属隔离环境入口，由 `local-ci.sh` 串行调用。

为 photo、wrongbook progress、notebooks 等检查提供准确库名、合成用户与图片、迁移和清理。独立真实模型/教材验收另行标识，不能把没有运行的专项验收加入本地成功计数。

从现有浏览器与 browser-postgres 场景提取独立文件：

1. `photo.recognize-to-coach`：识别后进入正确学习入口，不增加未要求的手工按钮。
2. `wrongbook.organize`：新建本、归类、刷新后的权威归属一致。
3. `wrongbook.open-coach`：题目打开到正确会话。
4. `coach.answer-and-advance`：回答、评估与阶段推进。
5. `coach.stream-failure-and-retry`：失败展示与重试。
6. `learning.exit-and-resume`：退出保留、刷新、再次进入恢复。
7. `learning.complete-and-project`：完成证据、错题状态和相关投影一致。

Mock API 的浏览器文件保留为 frontend-browser；真实 e2e 连接隔离后端/数据库，只在 AI 外部边界使用确定性替身，并如实记录。路径必要用例 skip 必须失败。

完成条件：每条路径都有实际跑过的对应证据；任意路径改动不会自动选中其他所有路径。自动 CI 暂停期间仅完成场景设计/文件准备，真实执行留到获准恢复验证后。

## 第五阶段：升级证明与推送衔接

修改：`scripts/local-ci-coverage.mjs`、`scripts/local-ci-proof.mjs`、`scripts/publish-local-ci.sh`、`scripts/require-successful-ci.sh`、`.githooks/pre-push`；相应扩展 proof、coverage、pre-push 合同检查。

清单版本、实际检查及路径写入覆盖记录。外部签名继续绑定 SHA/代码树，签发前必须核对当前完整必需检查。先保留相同 SHA/代码树复用能力，旧记录缺少检查粒度时不能推断成新模块证明。

正常部分 CI 不增加人工确认；生产入口接受真实 partial 证明。合并后使用精确合并 SHA 重新规划，不要求用户去终端补证明。暂停标记优先于自动执行，并在升级钩子时保留；不能因为本次交付覆盖了脚本就自行恢复。

完成条件：漏模块、错路径、旧版本、脏树和失效记录均拒绝；真实完整部分记录可以推送/发布；缺少远端状态不触发 full；暂停状态下钩子不跑 CI。

## 后续阶段：逐检查缓存与其他模块迁移

只在上述覆盖稳定后引入 `scripts/local-ci-check-cache.mjs` 及指纹合同检查。指纹包括源码与共享依赖、测试/fixtures、接口/数据库定义、组件锁文件、清单、执行器和环境版本。依赖不完整的检查不参与跨提交复用。

每个提交重新聚合当前计划，缓存只复用检查结果，不直接复用旧 SHA 的发布证明。验证浏览器修复不使未变后端检查重跑；公共依赖、迁移、测试环境变化必定使对应缓存失效。

随后逐项迁移朗读、词汇、课程目录、教材/RAG、题库、认证与公共导航。每次提交只迁移一个边界清楚的模块，附其消费者审计和必要真实路径证据，不一次重写所有业务测试。

## 每阶段的工作记录

教材模块先接入 `backend-textbook` 的自动分流、测试文件选择、隔离数据库/构建和证明覆盖合同。公共服务仍扩大范围，前端暂保留组件检查；此任务不新增真实模型 benchmark。

实施前更新 Issue #898 的当前阶段、范围和验收；完成后记录实际文件、选择范围、实际执行/未执行项及限制。暂不关闭 Issue。恢复验证时先跑失败或新增的调度用例，稳定后只跑一次对应最终部分门禁；全量仍需阿磊对本次任务明确同意。

首个可交付成果是第一、二阶段：可审查清单与准确计划。它可以让人核对哪些检查将被执行，但在执行器和真实路径验收完成前不能称为业务 CI 全面可用。
