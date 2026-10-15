# #1055：409 同步恢复的草稿来源保护

2026-10-15，原PR head `f73464e9ad18f829eb5f8185a4735196cef47333`，本轮整合main `e31504c32cacec3a6b7ea54f23099f550e6e4c7e`。验收沿用 Spec AC-2/AC-3，测试点为 `TEST-PHOTO-CARD-RECOVERY-001`。

## 触发与修复

题卡内填写答案、聊天框另写问题；首次请求响应丢失，后台继续执行；重试开始时尚无完成收据，原请求先保存，重试最终CAS返回409。同步GET确认同requestId已保存后，原load.complete无条件清空聊天内容。恢复分支现与正常完成分支一样，根据本地preserveComposer判断清理文字；图片清理、请求身份、后端协议与owner不变。

真实后端并发时序可达性由非流式控制器、收据检查及CAS源码确认。本轮浏览器以受控HTTP压缩这一时序，只证明真实Vue/Chrome的恢复行为，不能表述为真实PostgreSQL并发实测。原3层题卡持久化证据另见manifest.json与pg-browser.log。

## 同一测试的失败与通过

下列是固定head临时副本通过项目 `bash scripts/local-ci.sh --check frontend-student-learning` 执行的诊断记录。浏览器清单临时限定为现有题卡文件，保留前端277项及构建；不是完整模块浏览器门禁，未签发发布证明。首次驱动定位超时保留在 `/private/tmp/pr1057-review-ky5waare/evidence/driver-initial/`，未作为缺陷复现。

Before与After测试文件SHA256相同：`6cd0e4c4f172133cc89a77d4371f5c622ebe617d630e7f84aecf16ebb37970b6`；该版测试当时已加入PR；后续增补版本和哈希见下文。测试既验证独立草稿保留，也验证公共框提交答案仍清空，并在刷新后再断言。原有五宽度双主题题卡路径同时保留。

### before / 20261015-142921-83173

原始日志SHA256：`cc70ecf109cc55a72476556f0e91b5902fb035b58135476389b1364baaa6ac1a`。以下TAP仅移除Markdown中行尾空白；原始文件保留于临时证据目录。

```text
TAP version 13
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 1 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 9114.88025
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"","sameRequestId":true}
# Subtest: review \#1057: conflict synchronization preserves independent composer
not ok 2 - review \#1057: conflict synchronization preserves independent composer
  ---
  duration_ms: 635.96275
  type: 'test'
  location: '/private/tmp/pr1057-review-ky5waare/repo/frontend/test/photo-practice-cards.browser.integration.spec.mjs:70:39'
  failureType: 'testCodeFailure'
  error: |-
    同步已保存的题卡请求必须按来源保留独立聊天草稿

    '' !== '我还想问中间项的符号'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: '我还想问中间项的符号'
  actual: ''
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///private/tmp/pr1057-review-ky5waare/repo/frontend/test/photo-practice-cards.browser.integration.spec.mjs:111:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: conflict synchronization clears submitted composer
ok 3 - review \#1057: conflict synchronization clears submitted composer
  ---
  duration_ms: 776.629041
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 2
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10669.616417
Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"tests":3,"passed":2,"failed":1,"skipped":0,"cancelled":0,"todo":0,"success":false}
```

### after / 20261015-143015-99260

原始日志SHA256：`8eefe3547cd7edf3df31fc94bd231243f6ec0b779e7a97a005e26340e415e318`。以下TAP仅移除Markdown中行尾空白；原始文件保留于临时证据目录。

```text
TAP version 13
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 1 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 10797.654209
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: conflict synchronization preserves independent composer
ok 2 - review \#1057: conflict synchronization preserves independent composer
  ---
  duration_ms: 696.662666
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: conflict synchronization clears submitted composer
ok 3 - review \#1057: conflict synchronization clears submitted composer
  ---
  duration_ms: 938.443542
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 12581.429167
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":3,"passed":3,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
```

## 最终集成验证与边界

本轮在PR任务分支保留固定浏览器清单，使用默认 `bash scripts/local-ci.sh` 按实际代码树分流。最终head、组件、退出码和完整日志哈希追加 Issue #1055，再执行独立Standards/Spec复审并更新原PR；上述诊断不冒充最终CI。

冲突解决保留main的#984九年级截图白名单及本PR的#1055固定合成证据白名单，PROJECT_LOG保留双方记录。无新增API、数据库迁移、路由或学习事实写入。

全库文档扫描报告294项既有路径/索引问题，包含把HTTP路由和已明确禁止恢复的CI文件当作缺失文件的情况；未据此扩改无关文档，也未声称全库语义审计通过。此次仅按项目要求维护本票Spec、测试点及历史记录。真实模型、ASR、生产验收与真实PG并发未运行。

## 正式复审补充：待补答旧值清理

首轮 `832765a5` 默认部分CI虽通过，正式Standards/Spec双审仍发现unclear恢复遗漏，未推送该轮更新。原已保存回答保持开放时，卡内旧值8在409同步后残留，并会优先于公共框的新补答。两份失败审查输出保留于 `.runtime/pr-agent-review/832765a502ce7abbd69535dfef044fa10b933ebe-1792047548880/`；该轮未作为通过复审记录。

现在正常完成和已保存请求同步共用私有 `clearSubmittedCard`，只清理当前提交对应的开放题草稿；闭合题保留后端回显，独立聊天来源、图片和pending行为保留。最终测试覆盖closed/unclear × 两种输入来源；unclear后刷新检查草稿为空，再从公共框补答9，等待“已作答”与输入解锁后确认实际第三次POST提交9及新的requestId。测试等待已排除busy禁用造成的提前满足。

上文3/3及旧测试哈希对应首轮诊断快照，后续扩展以本节新哈希及5例证据为准。

当前修复源码/测试SHA256：

- `frontend/src/views/student/PhotoSessionCoach.vue`：`7e39523de36dd052c84a203a57caea70cd8da2cb08f87e951265811cb04cbc3c`
- `frontend/test/photo-practice-cards.browser.integration.spec.mjs`：`c31b73e77bd2aa06b9806d44c04f98d567f175b249ab8ff69f3cb5ef21e51e1f`

### unclear before / 20261015-151304-96901

同一最终测试，原始日志SHA256：`ab33f16be0ae8afbd4d63249f236d60cda3178ef4024acdccd152ae1d4312b3a`；TAP摘录仅移除行尾空白。

```text
TAP version 13
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 1 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 8568.827375
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 2 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 771.49675
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 3 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 785.118084
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
not ok 4 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 587.4045
  type: 'test'
  location: '/private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:70:75'
  failureType: 'testCodeFailure'
  error: |-
    同步待补答题卡必须清除已提交的旧草稿

    '8' !== ''

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: ''
  actual: '8'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:117:23)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 5 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 798.322959
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 4
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11634.11
Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"tests":5,"passed":4,"failed":1,"skipped":0,"cancelled":0,"todo":0,"success":false}
```

### unclear after / 20261015-151423-7285

同一最终测试，原始日志SHA256：`ec7e57de5b900f85a88342e30158e60870c535ffc47da67eec8aadba7ac1ebd9`；TAP摘录仅移除行尾空白。

```text
TAP version 13
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 1 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 8397.693584
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 2 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 752.435875
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 3 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 646.800875
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
ok 4 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 771.1915
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 5 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 701.8885
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11396.474375
Core learning browser: PASS — {"name":"browser","status":0,"signal":null,"tests":5,"passed":5,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
```

旧行为5项4通过/1目标断言失败（旧值8未清空），修复后5/5零跳过；两轮前端277项和构建通过。诊断仍只限定本题卡浏览器文件，不冒充完整门禁；随后新提交的默认模块CI和双审结果追加Issue #1055。


## 暂停入口的第三次复审闭环

精确提交 `fe1f53d3feb87c192b127f5835bd7757113a0826` 的独立 Spec 通过，Standards 仍失败：直接暂停会先 GET 已保存 unclear，再替换 answer intent，绕过分散清卡。原失败保留在 `.runtime/pr-agent-review/fe1f53d3feb87c192b127f5835bd7757113a0826-1792049151301/`；不复用该失败提交的评审收据。

当前改为 `apply` 在 `session.accept` 成功后核对实际评估 requestId，统一覆盖所有快照入口。后端仅把已存 requestId 加入原 responses 公开投影；前端字段可选。没有 response 的暂停、历史同文不同 requestId、旧字段缺失均不能判为本次已评估。兼容和更新/回滚顺序见根 CONTRACT；无数据库迁移。原始恢复分支的图片和聊天来源处理保留。

### 同一测试 red/green

诊断副本 `/private/tmp/issue1055-unclear-recovery`，项目入口 `bash scripts/local-ci.sh --check frontend-student-learning`；仅在副本临时限定题卡浏览器文件，**不作为完整模块CI证明**。测试 SHA256 `76b0c2373246823fb4d5fe16ef9957a5e38ca0c88f931b6a42cc25fb77894aed`。Before 使用 fe1f53d3 页面，After 仅切换页面修复；HTTP夹具已携带新投影字段，实际后端投影另由最终服务CI验证。

| 诊断 | 浏览器结果 | 原始浏览器日志 SHA256 |
| --- | --- | --- |
| 20261015-154151-37192 / before | 8项，7通过/1失败/0跳过，直接暂停的已评估答案仍为8 | `bd6f5009c319ce202f3d578d5336ba281bf6a7bcb7b6c679c176a10da625f571` |
| 20261015-154244-47273 / after | 8/8通过，0跳过；未评估同文8与旧字段缺失保留，已评估卡清空后公共9真实提交 | `23ab513bf3d63f6c9f05b587d3683100433d22f5d447de894a847fedc3ceb006` |

两轮前端277/277及构建通过。首次诊断误用不支持参数退出2，未运行测试，不计入任何验证结果。修复页面 SHA256 `f5e9b0ec68861c4f627eeea5b9d551fa3eba92cb7fd8fbf2d4c4fa9f1de362fd`；投影 SHA256 `2b6d3ab42a6a039db1a879828bdbba25fbf39f62b2fc9291f9984e5f7b919203`。最终默认部分CI、后端测试、双审和PR精确head以Issue追加证据为准，以上不表示真实PG并发、实际模型或线上专项验收。

修复前目标失败摘录：

```text
not ok 6 - review \#1057: pause recovery assessed reconciles the exact assessed request
  ---
  duration_ms: 598.176542
  type: 'test'
  location: '/private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:133:61'
  failureType: 'testCodeFailure'
  error: |-
    只有本次请求确实评估过才清理草稿

    '8' !== ''

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: ''
  actual: '8'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:189:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","expected":"8","submitted":"8"}
```

修复后暂停三例：

```text
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","expected":"","submitted":"9"}
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","expected":"8","submitted":"8"}
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","expected":"8","submitted":"8"}
# tests 8
# pass 8
# fail 0
# skipped 0
```


### 暂停预读与提交间隙的并发身份

子Agent进一步审查发现，暂停GET返回未评估、原回答随后完成、暂停POST返回409时，本地pause已替换answer，中央核对仍会丢失原身份。该缺陷另用第9项回归复现；正式Spec/Standards前继续修复。暂停intent现在只在本地持久保留最小 `submittedAnswer={questionId,requestId}`，重复暂停沿用，restore白名单恢复；HTTP仍只发送body。公开投影契约不再扩展。

同一测试 SHA256 `a5a5219f284223644a3a3ff9959af12b882c219b284d10c06bedc29bdc3a7b1c`，受控时序为原answer网络失败→暂停GET未评估→暂停POST前原answer落库模拟→pause409→中途刷新→原pause再409→同步→重新暂停/恢复→新公共9实际提交。Before使用上节集中apply方案（无本地前驱身份），After切换页面与本地intent恢复模块；其余夹具相同。

| 诊断 | 浏览器结果 | 原始日志 SHA256 |
| --- | --- | --- |
| 20261015-154600-75326 / before | 9项8通过/1目标失败/0跳过，中途刷新旧卡仍为8 | `dca6869820737afa062a9cacbf4c9ac4c0343c72d1e87c5122cb90cc211e58f7` |
| 20261015-154659-85168 / after | 9/9通过，0跳过，刷新恢复后实际补答为9 | `aa3dd60a6a7ad5d5e34d35dc1611de265fc3e6c5c898736f66d99172ef53202a` |

After前端278/278（新增本地身份持久契约）及构建通过。当前文件 SHA256：页面 `495f4ff50e95f26b1eb297a3f3d3257e8b85dbc0295303ddd9074432823e149a`，会话模块 `d79a1079ecaf8d5c5e53ea283ef89d4a3f95e49e30b6bb3e5f29e95d83eead40`，会话测试 `1b345472075fefcc3624213a66f7b30565594d3a7a28d30f2684afdcd7ad3930`。旧red/green与失败评审均保留，最终完整固定浏览器清单与后台模块检查由正式部分CI验证，以上诊断不签发证明。

```text
not ok 9 - review \#1057: pause recovery race reconciles the exact assessed request
  ---
  duration_ms: 649.855
  type: 'test'
  location: '/private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:133:69'
  failureType: 'testCodeFailure'
  error: |-
    刷新后的暂停重试仍保留被替换作答身份以核对评估

    '8' !== ''

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: ''
  actual: '8'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///private/tmp/issue1055-unclear-recovery/frontend/test/photo-practice-cards.browser.integration.spec.mjs:197:11)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```

```text
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","expected":"","submitted":"9"}
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","expected":"8","submitted":"8"}
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","expected":"8","submitted":"8"}
# PAUSE_RECOVERY_REVIEW {"outcome":"race","expected":"","submitted":"9"}
# tests 9
# pass 9
# fail 0
# skipped 0
```


提交前后端模块诊断 `20261015-154834-95460` 有1项失败：旧公开投影完整性断言仍期望只含answer/verdict/feedback，实际结果已经含本次新增的requestId。已将既有精确断言更新为同时验证 `complete-partial-0001`，保留全部原字段和私有信息保护，重新执行后端模块；该失败不豁免。配置诊断曾在后端仍运行时被本地锁拒绝，未执行测试，按串行重跑。


提交前复验：config `20261015-155156-8120` 通过；backend-student-learning `20261015-155305-37044` 719项、702通过/17环境跳过/0失败，隔离数据库及后端构建通过；前端诊断如上278/278、题卡9/9零跳过及构建通过。均为诊断，不签发发布证明；最终提交仍执行默认组件计划。文档扫描293项既有诊断、相对fe1无新增；新增日志使用标准事件格式，172条既有可解析事件逐字保留。


## 恢复练习命令的完整草稿保护

精确提交 `16d4dc9dfd06e45d685bf35c2354a9b3e1b1aa91` 的默认部分CI `20261015-160607-82178` 已完成：backend-student-learning、config、frontend-student-learning；后端702通过/17环境跳过/0失败，前端278/278、固定Chromium283/283零跳过、隔离数据库/配置/两端构建通过。plan SHA256 `13de31a70bc39abd1d62ec69d42500e44dfc8a9cbdc3403e07cc9dbda8a9470b`，summary SHA256 `80d0d27b67f61922732873a6f677fb43a5f0ead69daebe25263ad17e728a8ef6`。**CI绿色不抵消以下已确认Spec缺陷，该提交未推送。**

并行双审的Standards静态无可确认违规，但因捕获时CI未完标为not_verified；Spec为fail/P1：dialogue_resume成功后通用清理丢掉未发送聊天草稿。四个暂停场景只断言恢复前，漏查恢复后和刷新后。原报告保留在 `.runtime/pr-agent-review/16d4dc9dfd06e45d685bf35c2354a9b3e1b1aa91-1792051531377/`，不复用为通过。

恢复练习不消费聊天输入，现将dialogue_resume加入原navigate/dialogue_pause的输入清理排除项。仅此一行业务差异；后台评估投影、请求身份、暂停前驱元数据和其他控件语义不变。四个场景都增加恢复完成及恢复后刷新仍保留独立聊天草稿的断言；不扩大宣称所有练习控件都保护草稿。

同例测试SHA256 `f690e48c299973e9240e6692cabf29497c396cf4a76c5b184b628e3fb31a308f`。旧页面来自16d4dc9d，页面SHA256 `495f4ff50e95f26b1eb297a3f3d3257e8b85dbc0295303ddd9074432823e149a`；修复页面SHA256 `f4f5d14246c3c5cd9019e3338b7be562b1fdfc7e3c3b351177112a724e05cff5`。仍通过临时副本的项目CI诊断入口、临时限定题卡浏览器文件，不签发发布证明。

| 诊断 | 浏览器结果 | 原始日志 SHA256 |
| --- | --- | --- |
| 20261015-161750-41939 / before | 9项5通过/4目标失败/0跳过；四个暂停场景恢复后聊天草稿均为空 | `abe1d087e4ab8635ceb07ebfa9097ddac0c24504ba658297cf2e8f8aa8c51bf0` |
| 20261015-162320-85669 / after | 9/9通过，0跳过；恢复和刷新均保留独立聊天草稿，公共9实际提交及未评估8保留均通过 | `a59c153e141479b508914dfd2183a069bce07ea8476d8b01026216c7ae6c2c22` |

两轮前端278/278及构建通过。修复后新提交的默认CI按16d已验证基线选择受影响前端；后端/配置未改变，不把父提交结果写成新head重跑。最终精确版本与双审结果追加Issue。

旧行为目标失败：

```text
not ok 6 - review \#1057: pause recovery assessed reconciles the exact assessed request
    恢复控制命令保留独立聊天草稿
    '' !== '我还想问中间项的符号'
not ok 7 - review \#1057: pause recovery unassessed reconciles the exact assessed request
    恢复控制命令保留独立聊天草稿
    '' !== '我还想问中间项的符号'
not ok 8 - review \#1057: pause recovery legacy reconciles the exact assessed request
    恢复控制命令保留独立聊天草稿
    '' !== '我还想问中间项的符号'
not ok 9 - review \#1057: pause recovery race reconciles the exact assessed request
    恢复控制命令保留独立聊天草稿
    '' !== '我还想问中间项的符号'
```

修复后：

```text
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","expected":"","submitted":"9"}
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","expected":"8","submitted":"8"}
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","expected":"8","submitted":"8"}
# PAUSE_RECOVERY_REVIEW {"outcome":"race","expected":"","submitted":"9"}
# tests 9
# pass 9
# fail 0
# skipped 0
```


## 控件边界Standards闭环与当前V3证据

`bd758f31a8267dffc2ac172dae57c34e700b5ab8` 双审仍未通过：Standards指出新增填写框使用面板边界，实际对白底约1.25/1.30，低于design.md控件边界3:1；Spec未发现可确认的新实现违规，但要求当前实现的真实Vue/Nest/PostgreSQL V3，而非历史记录。失败/未验证结果保留于 `.runtime/pr-agent-review/bd758f31a8267dffc2ac172dae57c34e700b5ab8-1792053309558/`，该head未推送。

只改题卡textarea的边界为 `color-mix(in srgb,var(--color-control-border) 80%,var(--color-text-primary))`。蓝色主题的原control令牌本身只有约2.38:1，组件内混色满足规范，不修改全站palette。现有矩阵用真实computed style经canvas取srgb亮度计算；原CSS同例8/9通过/1目标失败，修复9/9零跳过、10组实际对比度全部≥3。两轮前端278/278及构建通过。

| 诊断 | 原始浏览器日志SHA256 |
| --- | --- |
| 20261015-164546-14263 / before | `2dabbe3c016d12df9374516e34fdb9b96e3dd52ef1d975387d5ef13d1475fb1e` |
| 20261015-164700-24418 / after | `40fb4ce4e75e93f7cf4682de1c3fbe481e59c773dfe71e608cb11b92d4745230` |

同例测试SHA256 `5638394d3a7e045dd59521d9c548f82712feb5e8163140f5eebdbb9d8a443dff`，旧页面SHA256 `f4f5d14246c3c5cd9019e3338b7be562b1fdfc7e3c3b351177112a724e05cff5`，修复页面SHA256 `f1c44b372a6462631f2c7c52e1159f4315f8a008c237a96ea7553cf0f71b910e`。临时诊断仍只限定题卡文件，不签发正式证明；实际截图在 `/private/tmp/issue1055-contrast-screenshots`。

| 宽度 | 主题 | 边界 | 背景 | 实测对比度 |
| --- | --- | --- | --- | --- |
| 320 | garden | `color(srgb 0.37098 0.462745 0.366275)` | `rgb(255, 255, 255)` | 4.9575:1 |
| 320 | smart-blue | `color(srgb 0.483922 0.578824 0.655686)` | `rgb(255, 255, 255)` | 3.1645:1 |
| 390 | garden | `color(srgb 0.37098 0.462745 0.366275)` | `rgb(255, 255, 255)` | 4.9575:1 |
| 390 | smart-blue | `color(srgb 0.483922 0.578824 0.655686)` | `rgb(255, 255, 255)` | 3.1645:1 |
| 430 | garden | `color(srgb 0.37098 0.462745 0.366275)` | `rgb(255, 255, 255)` | 4.9575:1 |
| 430 | smart-blue | `color(srgb 0.483922 0.578824 0.655686)` | `rgb(255, 255, 255)` | 3.1645:1 |
| 1024 | garden | `color(srgb 0.37098 0.462745 0.366275)` | `rgb(255, 255, 255)` | 4.9575:1 |
| 1024 | smart-blue | `color(srgb 0.472157 0.569412 0.670588)` | `rgb(255, 255, 255)` | 3.2625:1 |
| 1440 | garden | `color(srgb 0.37098 0.462745 0.366275)` | `rgb(255, 255, 255)` | 4.9575:1 |
| 1440 | smart-blue | `color(srgb 0.472157 0.569412 0.670588)` | `rgb(255, 255, 255)` | 3.2625:1 |


当前V3验证使用既有 `PHOTO_COACH_ENTRY_BROWSER=1`，通过项目 `bash scripts/local-ci.sh --partial backend-student-learning,frontend-student-learning --reason "当前题卡边界及V3真实Vue/Nest/PostgreSQL验收"`，对新精确提交执行。该开关只激活现有photo-coach-entry专项；框架生成loopback隔离PostgreSQL，真实Nest控制器/授权/Prisma owner、Vue页面和HTTP均运行，只有合成JWT与模型HTTP目的地受控。实际错题本进入拍题、填写8/选择A提交重载及同一owner权威回读，以本次新head的PHOTO_CARD_PERSISTENCE原始日志与CI记录追加Issue为准。此前真实PG记录继续标为历史，不作当前专项验收。真实模型/ASR/生产和真实PG并发时序仍Not run。


## 独立 staging 与默认题型校验追加（2026-10-15）

阿磊授权补齐专用本地环境，并明确允许复用现有私有配置，只供部署钩子使用、不显示或提交。经唯一入口恢复隔离库，PG45555 / backend3055 / frontend5255 / OCR3155。首次 expect 连接未完成、第二次快照下载校验后 PG55555 绑定冲突均保留，第三次改专用端口成功恢复启动；没有接管其他任务实例。

797c2db6 的真实登录、同型合成题图识别/学习地图、收录及错题本重进已完成，权威 sessionId 一致；真实模型 unclear 清卡、保留独立聊天草稿、公共框新补答实际提交、暂停/恢复/刷新和权威回显已通过。一轮换题先非法JSON、修复稿重复旧题而503，原请求同ID重试恢复；首轮失败保留，不称所有模型请求一次成功。默认新题多次实际返回填空，不据有限样本断言随机数故障；追加确定性协议测试证明旧实现确实接受与服务器所选题型不同的回复。

旧业务实现配同一新增测试：20261015-192120-99578，724项704通过/3目标失败/17环境跳过；三个失败分别为 open != choice、choice != open、持续偏离未拒绝。更早191710轮是新增beforeEach类型错误，不计业务复现。修复将默认开始/换题题型写入本轮系统协议并核验实际返回，沿用一次修复，显式题型/证明与独立检验继续优先。精确提交的后续部分CI、真实模型完整页面及PR复审结果登记 Issue #1055。


### 最终 Spec 复审：公共输入来源直接暂停 P1

99f7eaba 最终 Standards 通过，但 Spec 发现公共框答案的响应丢失→直接暂停分支未保护。失败报告位于 `.runtime/pr-agent-review/99f7eabad46456999ae381ad46c155b489c74aa4-1792065333506/spec.json`，不作为通过复用。真实服务/真实模型实际保存 unclear 后，浏览器故障注入仅丢成功响应，暂停/恢复/刷新仍回填 `(x+`；原始红例 `/private/tmp/issue1055-public-pause-red-page/before-fix-result.json`、`before-fix-failure.json`。第一次注入驱动错误地要求 HTTP200，实际正常POST为201，已单列驱动错误，不计产品复现。

最小修复在统一 apply 中按 questionId/requestId 核对明确公共输入来源，清空 input 并显式 remember 空串；暂停本地 metadata 保留该来源，刷新恢复只接受 true，旧未知来源保守保留。现有暂停测试扩至两种来源，并补齐无 pending 时后端保存 pause.message 的夹具语义；来源持久化及旧未知字段另有会话回归。源码未提交时的同一真实页面诊断已验证公共文字和后端 draftAnswer 均为空，新公共答案实际提交；这仅为修复前后诊断，不是新提交的完整部署验收。最终精确版本的部分 CI、重新部署、完整页面和独立复审只维护于 Issue #1055 / PR #1057。
