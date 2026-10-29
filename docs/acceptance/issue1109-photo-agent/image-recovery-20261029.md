# 图片兼容与单题Agent回归

来源：阿磊2026-10-29截图反馈及不同图片规格应自动处理的要求，Issue #1109 评论6500463159。当前实施中，未创建PR、合并或部署，不将已查到的尺寸兼容缺口称为这张学生图的已证实根因。真实原图只在本机浏览器诊断，未外发或提交。

## 固定旧行为红例

当前临时隔离worktree基于主干1fc043c0，保留组合卡片实现与修复。只增加下列测试后，从local-ci标准入口执行`--check backend-student-learning`，报告`20261029-232608-74332`，退出1。数据库迁移/隔离服务组通过；模块966项921通过、4目标失败、41条件跳过。四个失败分别为9000px横/竖图超过官方限制、已核验单题没有走Agent、Agent通道失败不能阻断旧通路。没有把编译/依赖错误当作业务红例。

同一测试文件SHA256：

```text
backend/test/photo-regions.spec.ts 933b2b2a85a3d214c245d8ab3b568cadec2b89efec55ed2295aae5c8c8635bd5
backend/test/photo-study-official-routing.spec.ts 41caa1a72cda9bffd70039e734cd9855e216978897f82723eca9082c032c31be
```

## 首轮四个原始失败

```text
# Subtest: model image copy fits official limits without changing 9000x120 source coordinates
not ok 404 - model image copy fits official limits without changing 9000x120 source coordinates
  ---
  duration_ms: 69.001917
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-regions.spec.ts:125:26'
  failureType: 'testCodeFailure'
  error: 'model input must fit the official per-side limit'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-regions.spec.ts:136:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: model image copy fits official limits without changing 120x9000 source coordinates
not ok 405 - model image copy fits official limits without changing 120x9000 source coordinates
  ---
  duration_ms: 44.354459
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-regions.spec.ts:125:26'
  failureType: 'testCodeFailure'
  error: 'model input must fit the official per-side limit'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-regions.spec.ts:136:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: verified single-question intake uses the existing official Agent without a legacy JSON dispatch or premature answer
not ok 467 - verified single-question intake uses the existing official Agent without a legacy JSON dispatch or premature answer
  ---
  duration_ms: 11.716917
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-study-official-routing.spec.ts:96:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    1 !== 0

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 1
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-study-official-routing.spec.ts:118:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# [Nest] 90089  - 10/29/2026, 11:31:25 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 90089  - 10/29/2026, 11:31:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5916ea44-d625-45c4-a749-cdee42eb4c81","attempt":1,"modelId":17,"elapsedMs":1,"outcome":"success"}
# Subtest: a verified Agent transport failure never falls back to legacy JSON or another model
not ok 468 - a verified Agent transport failure never falls back to legacy JSON or another model
  ---
  duration_ms: 10.84375
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-study-official-routing.spec.ts:124:22'
  failureType: 'testCodeFailure'
  error: 'Missing expected rejection.'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  operator: 'rejects'
  stack: |-
    async TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-study-official-routing.spec.ts:128:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```

## 受保护边界

只处理发给模型的副本，保留原始图像、题框、作答、人工核对和正式收录条件。已验证官方模型单题直接复用Agent，不先付费调用固定JSON；未验证模型保留原兼容路径，不给未验证模型注册工具，已发送后不回退/换模型。模型绑定须在原owner的落库事务校验；参考答案由原reference owner独立生成。当前绿色、真实图片供应商和线上验证尚待完成。


## 当前补丁与验证边界

代码接入：统一模型输入副本、已核验模型单题直接Runner、严格转录工具、候选最终事务内绑定复验；原图/坐标、独立参考答案、人工确认及收录owner保留。新增透明底、EXIF、损坏/取消与图形关系解码用例；新增真实PostgreSQL能力撤销后拒绝发布用例。

当前后端标准构建入口 `bash scripts/local-ci.sh --build backend` 已成功（2026-10-29；此记录只证明编译）。修复后同测试定向验证 `20261029-235553-5041` 在数据库启动前失败：`listen EPERM 127.0.0.1`，没有执行到业务绿例。随后请求本机隔离端口权限，自动审批流断开，明确返回动作未执行；这不是代码失败，也不是审批认定动作不安全。不能将本轮称为回归通过、正式CI证明或已部署。原始4个业务红例保留。


端口审批重试已恢复，`20261030-000014-18378` 实际进入数据库组；首个既有安全诊断断言失败：测试预期旧泛化提示“识别失败，请重试”，实际为本次AC-16批准的“模型没有返回完整题目，原图已保留，可重试识别或调整题框”。保留原始运行日志，调整该断言为新固定提示，并额外断言整份响应不含注入的provider secret/sk-private-token；没有放宽保密保护或删除断言。原四个业务红例文件保持相同SHA。待重跑，不称通过。


## 修复后同测试结果（2026-10-30）

标准入口 `bash scripts/local-ci.sh --check backend-student-learning`，报告 `20261030-000246-30457`，退出0。拍题隔离数据库组73项：72通过、0失败、1条件跳过（未授权/未配置的真实图片提供商试验）。模块970项：928通过、0失败、42按环境条件跳过；该模块重复收录的PG用例在数据库组真实运行，不把跳过当作模型验收。后端构建通过。仅诊断，不签发发布证明。

原四个红例在完全相同SHA256的两个测试文件上全部转绿。新增透明底、EXIF、损坏/取消、必要图形关系工具解码均通过；真实PostgreSQL撤销能力后保存拒绝用例通过（30项source-first组全部通过）。这证明程序边界和受控工具通路，不证明实际供应商图片识别质量；真实模型和浏览器专项继续独立登记。


## 前端浏览器首轮保留失败

`20261030-000842-44893`：前端1263项772通过、491条件跳过、0失败，前端构建通过；浏览器480项479通过、1失败、0跳过。新增迟到历史/并行预读的两项评审回归均通过，唯一失败为原有 `saved region crop layout mobile 1 images`，在补拍后等待两页布局8000ms超时（photo-two-entry:765）。没有将其忽略或改为通过。

该用例在文件选择后仅等待原本已经启用的识别按钮，没有等待本次新图片的上传回执；可能在输入change/响应式更新完成前点击，使业务保护拒绝动作。修正测试先等待所选新图POST/pages的真实响应并断言200和两页，再执行原识别/版式/坐标保留断言，不增超时、不删断言、不改产品代码。此为测试流程时序修正，不能据此宣称修复了学生页面缺陷。定向复验待执行。

原始失败：

```text
not ok 288 - saved region crop layout mobile 1 images
  ---
  duration_ms: 9771.015042
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/frontend/test/photo-two-entry.browser.integration.spec.mjs:667:72'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    TestContext.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/test/photo-two-entry.browser.integration.spec.mjs:765:15)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```


拍题细组复验 `20261030-002809-74562`：原补拍裁图用例通过（mobile 1 images，1543ms），335项334通过、另1项失败，0跳过。新失败为未改产品的既有个人错题本选择用例，点击后等待URL notebook=7超时。不能用本轮替代完整浏览器通过。该用例只等待选项可见，仓库已有 `wrongbook-notebooks.browser.integration.spec.mjs` 对同一Element Plus菜单明确等待动画结束及elementFromPoint可命中；本次沿用同样同步条件后仍执行原鼠标点击和URL断言，不改产品代码、不换成程序直接选值、不延长超时。仍为测试时序修正，不能宣称真实页面缺陷已证实或已修。

原始第二次失败：

```text
not ok 171 - new WrongBook capture enters manual collection before and after choosing a notebook
  ---
  duration_ms: 9338.772958
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/frontend/test/photo-two-entry.browser.integration.spec.mjs:274:1'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    TestContext.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/test/photo-two-entry.browser.integration.spec.mjs:301:20)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```


## 拍题浏览器定向绿色结果

`20261030-003834-96045` 经标准 `--check frontend-photo-study` 退出0：拍题单测与构建通过，真实Vue浏览器335/335通过、0失败/跳过。两个既有时序用例均通过；原手势/键盘调框、补拍页数与保存坐标、个人错题本URL选择和页面返回断言全部保留。未修改拍题产品UI，未增加超时、跳过或历史豁免。该检查仍为诊断，不代替当前提交最终部分CI签证、真实供应商图像质量或线上验收。


## AC-15/16正式评审修复回归

正式两轴原始结果见[当前评审](../issue1082-group-cards/review-20261030.md)。仅新增真实PG/Port/Runner回归后、修复前，标准入口报告20261030-010711-39169退出1：source-first组34项31通过3失败；单题report_uncertain已执行并持久化needs_review、具体缺失原因，刷新回读一致，零参考入队/正式错题。三个错误提示用例分别在model_unconfigured、empty_response和invalid_response返回旧泛化提示上失败。不是编译或依赖失败。

同例测试SHA256：`307f5bf7a2c593bd8267ebafce8eaf9fcaeed623ac7876b8c37132f56a889096`。原始业务失败：

```text
not ok 8 - single-source unconfigured returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 57.882208
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:814:26'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + '识别失败，请重试'
    - '识别服务的模型配置未通过，请联系管理员检查；原图已保留'
         ^

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: '识别服务的模型配置未通过，请联系管理员检查；原图已保留'
  actual: '识别失败，请重试'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:783:51)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# [Nest] 50245  - 10/30/2026, 1:08:01 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 50245  - 10/30/2026, 1:08:01 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fa718bad-3a4c-447c-af66-474951fe27d5","attempt":1,"modelId":30,"elapsedMs":1,"outcome":"gateway_or_internal_failure"}
# Subtest: single-source empty_response returns a safe actionable failure through the actual owner and PostgreSQL
not ok 9 - single-source empty_response returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 58.712083
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:814:26'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + '识别失败，请重试'
    - '模型没有返回完整题目，原图已保留，可重试识别或调整题框'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: '模型没有返回完整题目，原图已保留，可重试识别或调整题框'
  actual: '识别失败，请重试'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:783:51)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# [Nest] 50245  - 10/30/2026, 1:08:01 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 50245  - 10/30/2026, 1:08:01 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d5168cef-c768-4708-91b9-d3edcadcb48e","attempt":1,"modelId":31,"elapsedMs":2,"outcome":"gateway_or_internal_failure"}
# Subtest: single-source invalid_response returns a safe actionable failure through the actual owner and PostgreSQL
not ok 10 - single-source invalid_response returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 58.885958
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:814:26'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + '识别失败，请重试'
    - '模型没有返回完整题目，原图已保留，可重试识别或调整题框'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: '模型没有返回完整题目，原图已保留，可重试识别或调整题框'
  actual: '识别失败，请重试'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/coach-group-cards-release/backend/test/photo-source-first.postgres.integration.spec.ts:783:51)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..10
# tests 34
# suites 0
# pass 31
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7921.177625

```


修复后相同测试文件的标准入口 `20261030-011016-51730` 退出0：source-first真实PG组34/34通过、0跳过，含report_uncertain回读、配置缺失和Runner空/非法输出三类恢复提示，无参考入队或正式收录；拍题PG阶段整体77项76通过、1真实图片条件跳过。模块974项928通过、46环境条件跳过，0失败；后端构建通过。测试SHA256仍为 `307f5bf7a2c593bd8267ebafce8eaf9fcaeed623ac7876b8c37132f56a889096`，未改红例断言。下面保留新增四个实际链路用例原始结果；完整当前提交证明与线上质量分别记录。

```text
# Subtest: single-source report_uncertain uses the actual Runner and official Port then restores the review reason without reference enrollment
ok 7 - single-source report_uncertain uses the actual Runner and official Port then restores the review reason without reference enrollment
  ---
  duration_ms: 73.89575
  type: 'test'
  ...
# [Nest] 62807  - 10/30/2026, 1:11:07 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: single-source unconfigured returns a safe actionable failure through the actual owner and PostgreSQL
ok 8 - single-source unconfigured returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 61.095583
  type: 'test'
  ...
# [Nest] 62807  - 10/30/2026, 1:11:07 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 62807  - 10/30/2026, 1:11:07 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e066ac5a-97a0-417f-b1ce-0cb842e01552","attempt":1,"modelId":30,"elapsedMs":1,"outcome":"gateway_or_internal_failure"}
# Subtest: single-source empty_response returns a safe actionable failure through the actual owner and PostgreSQL
ok 9 - single-source empty_response returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 63.919333
  type: 'test'
  ...
# [Nest] 62807  - 10/30/2026, 1:11:07 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 62807  - 10/30/2026, 1:11:07 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4e651a39-2671-416d-bc70-92f5b9f31ce4","attempt":1,"modelId":31,"elapsedMs":2,"outcome":"gateway_or_internal_failure"}
# Subtest: single-source invalid_response returns a safe actionable failure through the actual owner and PostgreSQL
ok 10 - single-source invalid_response returns a safe actionable failure through the actual owner and PostgreSQL
  ---
  duration_ms: 89.970958
  type: 'test'
  ...
1..10
# tests 34
# suites 0
# pass 34
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 8013.974333
```
