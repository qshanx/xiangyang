# #1055：409 同步恢复的草稿来源保护

2026-10-15，原PR head `f73464e9ad18f829eb5f8185a4735196cef47333`，本轮整合main `e31504c32cacec3a6b7ea54f23099f550e6e4c7e`。验收沿用 Spec AC-2/AC-3，测试点为 `TEST-PHOTO-CARD-RECOVERY-001`。

## 触发与修复

题卡内填写答案、聊天框另写问题；首次请求响应丢失，后台继续执行；重试开始时尚无完成收据，原请求先保存，重试最终CAS返回409。同步GET确认同requestId已保存后，原load.complete无条件清空聊天内容。恢复分支现与正常完成分支一样，根据本地preserveComposer判断清理文字；图片清理、请求身份、后端协议与owner不变。

真实后端并发时序可达性由非流式控制器、收据检查及CAS源码确认。本轮浏览器以受控HTTP压缩这一时序，只证明真实Vue/Chrome的恢复行为，不能表述为真实PostgreSQL并发实测。原3层题卡持久化证据另见manifest.json与pg-browser.log。

## 同一测试的失败与通过

下列是固定head临时副本通过项目 `bash scripts/local-ci.sh --check frontend-student-learning` 执行的诊断记录。浏览器清单临时限定为现有题卡文件，保留前端277项及构建；不是完整模块浏览器门禁，未签发发布证明。首次驱动定位超时保留在 `/private/tmp/pr1057-review-ky5waare/evidence/driver-initial/`，未作为缺陷复现。

Before与After测试文件SHA256相同：`6cd0e4c4f172133cc89a77d4371f5c622ebe617d630e7f84aecf16ebb37970b6`；该文件已原样加入本PR。测试既验证独立草稿保留，也验证公共框提交答案仍清空，并在刷新后再断言。原有五宽度双主题题卡路径同时保留。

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
