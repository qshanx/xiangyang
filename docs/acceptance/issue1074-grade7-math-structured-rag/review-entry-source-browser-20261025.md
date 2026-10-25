# #1074 复核入口与教练原页打开：五宽原始证据

围栏日志仅去除行末空格以符合仓库格式；SHA256 对应原始运行文件字节。
关联 #1074，Spec AC-09。本页是2c78026a阶段证据；当前代码、全部五宽异常恢复及更新截图以 [独立审查后的最终证据](review-final-focus-filters-20261025.md) 为准。本页仅为正式 Vue 页面＋受控合成接口的浏览器证据，未连接生产教材、学生或真实模型。来源窗口夹具是HTML，不证明PDF解码、真实授权或网速；教材复核的原PDF按需入口仍明确不可用，不代人工核准。生产入口和模型验收另按AC-08核对。

复核五宽逐一操作四栏目、定义/原页文本、配图放大关闭、原解折叠、JSON导出、末单元及返回；旧35点课程深链保留，新86点单独显示。覆盖metadata/content403、版本不符、切书/身份/卸载后迟到响应；全部请求只GET且无学生文件通道。旧页面同例明确选中62而非document:522，修复后通过。

初次完整旧回归未为新增GET提供夹具：错误提示改变布局，随后未配置请求挂起。已补充有效元数据及拒权响应、明确旧课程深链；原有审批、原PDF与权限断言保留，最终完整15/15、零跳过。初次新增原解检查错误使用textContent（含折叠隐藏内容），改为innerText核对实际可见性，不改变组件。保留上述失败，不能将它们冒称产品根因。

## source fingerprints

```json
{
  "frontend/src/views/admin/TextbookKnowledgeReview.vue": "774186d6f7c493f9314e4363176110c5c7259bd642d82c0e8d757816f1d80168",
  "frontend/src/views/admin/structured-textbook-review.ts": "b7f8a855d8aa9e111f3f504ac0c4b98dc85350e160724a9826f62de9bcb55657",
  "frontend/src/modules/learning-materials.ts": "c9ac70233018d4aa8ed94396bf82f4366f399d1fb07c2458e11473c173f29080",
  "frontend/src/api/learning-materials.ts": "0eb1e8abdf17a53ca4f99950eb01f68e546444e3cd4148099bbe391a093b62c0",
  "frontend/src/views/student/coach-preview.ts": "45654e87148fcc96a1ea750cb78d8c015365a6db1f9bdeb868f5ce36fbcc3b28",
  "frontend/test/textbook-knowledge-review.spec.mjs": "dee3d24367167b1b40de1b52af8f0b529f352e88fb62b53ea0202fc3b9336f62",
  "frontend/test/ai-teacher-interactions.browser.integration.spec.mjs": "774798691454c2f93516d822567100e489c5a6ca316b20d9bac19e0196ddf9bb"
}
```

## review-native-old-entry-red.log

```text
TAP version 13
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
not ok 1 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 6981.168291
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:626:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + '62'
    - 'document:522'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'document:522'
  actual: '62'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:684:14)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7253.136458
```

## review-native-counterfactual.safe.json

```json
{
  "baseline": "4ae6ba20c9eefa880f82aa40f7d644bf0bc76cfd",
  "method": "same new five-width test and synthetic API fixtures; only review page restored to committed prior version; restored in finally",
  "oldPageSha256": "cdfa01c91a3282978d862c86fd16c8246ea0b2819310416b9cd2c148601ed04b",
  "fixedPageSha256": "774186d6f7c493f9314e4363176110c5c7259bd642d82c0e8d757816f1d80168",
  "restoredPageSha256": "774186d6f7c493f9314e4363176110c5c7259bd642d82c0e8d757816f1d80168",
  "redExitCode": 1
}
```

## review-native-browser.log

```text
TAP version 13
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
not ok 1 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 4696.709542
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:626:1'
  failureType: 'testCodeFailure'
  error: |-
    The input was expected to not match the regular expression /原书例题解答完整保留/. Input:

    '例题原书 第 1 页新版worked_example题干完整保留。独立分问完整保留。合成教材实际裁图夹具对应知识点新版知识点1查看教材原解原书例题解答完整保留。导出本题 JSON'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual: '例题原书 第 1 页新版worked_example题干完整保留。独立分问完整保留。合成教材实际裁图夹具对应知识点新版知识点1查看教材原解原书例题解答完整保留。导出本题 JSON'
  operator: 'doesNotMatch'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:709:14)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4881.570959
```

## review-native-complete-green.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 3.819333
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 1.335
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 0.413292
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.225959
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 0.625708
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 0.600417
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 0.471
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 1.304209
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 0.52975
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 1.288375
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 0.762542
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 1.116709
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
not ok 13 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 5488.015667
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:180:1'
  failureType: 'testCodeFailure'
  error: '工作区应紧接筛选栏：{"topbarHeight":36,"gap":83.796875}'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:282:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 10.839917
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
ok 15 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 19953.272334
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 14
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 25670.448292
```

## review-native-complete-green2.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 2.925916
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 2.4925
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 0.749708
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.608959
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 1.334791
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 1.195
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 0.992833
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 1.79775
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 1.24575
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 1.480916
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 1.604708
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 1.07725
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
not ok 13 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 21678.442541
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:180:1'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `.notice.error` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:504:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 1.891708
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
ok 15 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 15543.741125
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 14
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 37524.637
```

## review-native-complete-green3.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 4.111416
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 1.325792
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 2.012917
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.469584
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 0.501208
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 0.524333
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 1.060292
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 2.113083
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 0.86025
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 1.067667
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 1.039583
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 1.29925
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
ok 13 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 28013.022
  type: 'test'
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 2.110375
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
ok 15 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 14368.515042
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 42665.210125
```

## source-range-final-green.log

```text
TAP version 13
# (node:55460) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: close A then open B: stale result neither overwrites B nor ends its loading
ok 1 - close A then open B: stale result neither overwrites B nor ends its loading
  ---
  duration_ms: 26.475458
  type: 'test'
  ...
# Subtest: newest response wins across both readers even when older request fails last
ok 2 - newest response wins across both readers even when older request fails last
  ---
  duration_ms: 4.154667
  type: 'test'
  ...
# Subtest: close isolates late docx responses
ok 3 - close isolates late docx responses
  ---
  duration_ms: 0.514583
  type: 'test'
  ...
# Subtest: close isolates late pdf responses
ok 4 - close isolates late pdf responses
  ---
  duration_ms: 0.291334
  type: 'test'
  ...
# Subtest: identity isolates late docx responses
ok 5 - identity isolates late docx responses
  ---
  duration_ms: 0.510459
  type: 'test'
  ...
# Subtest: identity isolates late pdf responses
ok 6 - identity isolates late pdf responses
  ---
  duration_ms: 0.515458
  type: 'test'
  ...
# Subtest: dispose isolates late docx responses
ok 7 - dispose isolates late docx responses
  ---
  duration_ms: 0.21575
  type: 'test'
  ...
# Subtest: dispose isolates late pdf responses
ok 8 - dispose isolates late pdf responses
  ---
  duration_ms: 1.235958
  type: 'test'
  ...
# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
ok 9 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
  ---
  duration_ms: 1.217042
  type: 'test'
  ...
# Subtest: HTTP 403 is visible as failed; reopening can recover
ok 10 - HTTP 403 is visible as failed; reopening can recover
  ---
  duration_ms: 0.7755
  type: 'test'
  ...
# Subtest: HTTP 500 is visible as failed; reopening can recover
ok 11 - HTTP 500 is visible as failed; reopening can recover
  ---
  duration_ms: 0.300292
  type: 'test'
  ...
# Subtest: malformed content is a failure instead of an empty successful preview
ok 12 - malformed content is a failure instead of an empty successful preview
  ---
  duration_ms: 1.239292
  type: 'test'
  ...
# Subtest: blocked popup reports failure without starting file request
ok 13 - blocked popup reports failure without starting file request
  ---
  duration_ms: 1.220542
  type: 'test'
  ...
# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior
ok 14 - opening an image cancels text work; attachment PDF retains direct URL behavior
  ---
  duration_ms: 1.1365
  type: 'test'
  ...
# Subtest: PDF object URL expires once after ten minutes
ok 15 - PDF object URL expires once after ten minutes
  ---
  duration_ms: 1.997
  type: 'test'
  ...
# Subtest: PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
ok 16 - PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
  ---
  duration_ms: 0.803292
  type: 'test'
  ...
# Subtest: close isolates late PDF source URLs
ok 17 - close isolates late PDF source URLs
  ---
  duration_ms: 0.498667
  type: 'test'
  ...
# Subtest: identity isolates late PDF source URLs
ok 18 - identity isolates late PDF source URLs
  ---
  duration_ms: 0.217167
  type: 'test'
  ...
# Subtest: dispose isolates late PDF source URLs
ok 19 - dispose isolates late PDF source URLs
  ---
  duration_ms: 3.581334
  type: 'test'
  ...
# Subtest: URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
ok 20 - URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
  ---
  duration_ms: 0.620917
  type: 'test'
  ...
# Subtest: blocked source popup does not request a URL or download a Blob
ok 21 - blocked source popup does not request a URL or download a Blob
  ---
  duration_ms: 0.215083
  type: 'test'
  ...
# Subtest: 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
ok 22 - 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
  ---
  duration_ms: 3.236209
  type: 'test'
  ...
# Subtest: 来源显示卡片只保留完整、去重的安全快照
ok 23 - 来源显示卡片只保留完整、去重的安全快照
  ---
  duration_ms: 0.469625
  type: 'test'
  ...
# Subtest: V1/V2 source cards only consume shared decoded citations before canonical reads
ok 24 - V1/V2 source cards only consume shared decoded citations before canonical reads
  ---
  duration_ms: 0.457875
  type: 'test'
  ...
# Subtest: 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
ok 25 - 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
  ---
  duration_ms: 1.318042
  type: 'test'
  ...
# Subtest: 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
ok 26 - 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
  ---
  duration_ms: 1.256208
  type: 'test'
  ...
# Subtest: 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
ok 27 - 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
  ---
  duration_ms: 1.327667
  type: 'test'
  ...
1..27
# tests 27
# suites 0
# pass 27
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 332.806708
```

## source-navigation-five-width-green.log

```text
Port 5173 is in use, trying another one...
TAP version 13
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

# Subtest: coach citation opens a short-lived same-version source URL and returns on five widths without a whole-file Blob request
ok 1 - coach citation opens a short-lived same-version source URL and returns on five widths without a whole-file Blob request
  ---
  duration_ms: 9411.576458
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 9603.631333
```

## review-native-routing.log

```text
TAP version 13
# Subtest: only the registered textbook tab visual evidence is documentation
ok 1 - only the registered textbook tab visual evidence is documentation
  ---
  duration_ms: 4.5145
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 2 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 0.337208
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 3 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 0.196833
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 4 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 1.001084
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 5 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 592.679542
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 6 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.416292
  type: 'test'
  ...
# Subtest: \#1066 registers only exact synthetic review evidence without narrowing business gates
ok 7 - \#1066 registers only exact synthetic review evidence without narrowing business gates
  ---
  duration_ms: 0.330625
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 8 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.164208
  type: 'test'
  ...
# Subtest: \#1055 registers only inspected synthetic card evidence and preserves business scope
ok 9 - \#1055 registers only inspected synthetic card evidence and preserves business scope
  ---
  duration_ms: 0.3065
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 10 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 0.982
  type: 'test'
  ...
# Subtest: \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
ok 11 - \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
  ---
  duration_ms: 0.415083
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 12 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.111917
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 13 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 1.0265
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 14 - isolated component changes select the component gate
  ---
  duration_ms: 0.823625
  type: 'test'
  ...
# Subtest: photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
ok 15 - photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
  ---
  duration_ms: 0.305042
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 16 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.137917
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 17 - vocabulary changes select the affected component gate
  ---
  duration_ms: 1.056167
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 18 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 266.126834
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook-owned changes to textbook plus config CI
ok 19 - textbook ingestion maps only textbook-owned changes to textbook plus config CI
  ---
  duration_ms: 0.963209
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 20 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.683541
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 21 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.2795
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 22 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.70475
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 23 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.259084
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 24 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.912875
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 25 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.236708
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 26 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 3.63775
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 27 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 677.888583
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 28 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.150583
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 29 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.07725
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 30 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.085375
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 31 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 3753.5055
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 32 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.58875
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 33 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.369
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 34 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.668708
  type: 'test'
  ...
# Subtest: \#984 Grade 9 code evidence registers only the inspected artifact paths
ok 35 - \#984 Grade 9 code evidence registers only the inspected artifact paths
  ---
  duration_ms: 0.123667
  type: 'test'
  ...
# Subtest: composer spacing screenshots are fixed evidence and do not narrow runtime gates
ok 36 - composer spacing screenshots are fixed evidence and do not narrow runtime gates
  ---
  duration_ms: 0.109625
  type: 'test'
  ...
# Subtest: photo compact composer screenshots are fixed evidence and preserve runtime gates
ok 37 - photo compact composer screenshots are fixed evidence and preserve runtime gates
  ---
  duration_ms: 0.106917
  type: 'test'
  ...
1..37
# tests 37
# suites 0
# pass 37
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5440.184083
```

## .runtime/review-native-ui-evidence/results.json

```json
{
  "generatedAt": "2026-10-25T09:39:06.792Z",
  "syntheticOnly": true,
  "checks": [
    {
      "width": 320,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 390,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 430,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 1024,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 1440,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    }
  ],
  "legacyCourseDeepLinkPreserved": true,
  "sourcePDFUnavailableExplicit": true,
  "content403FailsClosed": true,
  "metadata403FailsClosed": true,
  "versionMismatchFailsClosed": true,
  "lateBookResponseIsolated": true,
  "identityChangeIsolated": true,
  "unmountResponseIsolated": true,
  "requests": [
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    }
  ],
  "screenshots": [
    {
      "name": "review-native-knowledge-320.png",
      "sha256": "15c39475c6eec5e9fec611634f3ad1d856a1784a6ccb1b4fc68f6236838b8685",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-320.png",
      "sha256": "a2e579473a267e610a6ba477abf51357b640e167ffebeb3de08dd14bb1ac2fa5",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-320.png",
      "sha256": "a57d2578889bcfcd97cf954aef7b54fae3f96bd03ccb653359a4e94d0de18b64",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-390.png",
      "sha256": "c83377270a00ba92ef45e62b7d18ada68d839281f004d708f7176a0196a3b27a",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-390.png",
      "sha256": "b15a93a4b00407ac82b623af3e2cb0ac659418c10a209021d998030c80bddd7d",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-390.png",
      "sha256": "34569a5c5164067c9e7eb56a64482590782212532e3c8cdeb401892f9658d5e5",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-430.png",
      "sha256": "98487c8842054120ea5f5ca5d365d18629169444d174abbecd7ba6a74cb22584",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-430.png",
      "sha256": "eabd425c3ee8eedb4db8ddfd27dc289cc9a633b1e49346d4023064ef5c3032d6",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-430.png",
      "sha256": "d9636614926642e3af375505b5b3d965f544bd245de280b0b0c8fbd77e465d63",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-1024.png",
      "sha256": "c42f1913209ea389f17ea3f87772981191c3f604127a3766cff81f97b7bd5634",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-1024.png",
      "sha256": "3f65c000311b75f192fdd314756a98d782a4ee1e4608d5cf71931acdf67b4e7b",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-1024.png",
      "sha256": "f26eb523f69e28df3c881245d401e96d4967508c705e8a184a335b943399a961",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-1440.png",
      "sha256": "8ed57e60946b9e42285337068f1048c7e43b3cb67a75ab25a38a55d47d700c22",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-1440.png",
      "sha256": "7301577b6b4c5a12c5218cd13a1d376f05bbfce96a2f3bd87c3202a1c0b74819",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-1440.png",
      "sha256": "55e42f8e752511b4fb2c9e308179bd4ba4f22f68d98f70c41ff38e6816c8b014",
      "syntheticOnly": true
    }
  ],
  "sourceSha256": {
    "src/views/admin/TextbookKnowledgeReview.vue": "774186d6f7c493f9314e4363176110c5c7259bd642d82c0e8d757816f1d80168",
    "src/views/admin/structured-textbook-review.ts": "b7f8a855d8aa9e111f3f504ac0c4b98dc85350e160724a9826f62de9bcb55657",
    "src/components/textbook/StructuredTextbookReader.vue": "90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47",
    "src/components/textbook/TextbookQuestion.vue": "99be565b6ec1f455a90d37b89bfe81dba53583d0ea878268e5c3a974df00637d"
  }
}
```

## .runtime/coach-source-ui-evidence/results.json

```json
{
  "synthetic": true,
  "proves": "real Vue page source URL navigation; fixture is HTML, not PDF decoding or production authorization",
  "results": [
    {
      "width": 320,
      "height": 844,
      "synthetic": true,
      "requestedDocument": 46,
      "requestedVersion": "19",
      "sourcePage": 7,
      "accessRequests": 1,
      "wholeFileRequests": 0,
      "returnedSession": "31",
      "horizontalOverflow": false,
      "errors": []
    },
    {
      "width": 390,
      "height": 844,
      "synthetic": true,
      "requestedDocument": 46,
      "requestedVersion": "19",
      "sourcePage": 7,
      "accessRequests": 1,
      "wholeFileRequests": 0,
      "returnedSession": "31",
      "horizontalOverflow": false,
      "errors": []
    },
    {
      "width": 430,
      "height": 844,
      "synthetic": true,
      "requestedDocument": 46,
      "requestedVersion": "19",
      "sourcePage": 7,
      "accessRequests": 1,
      "wholeFileRequests": 0,
      "returnedSession": "31",
      "horizontalOverflow": false,
      "errors": []
    },
    {
      "width": 1024,
      "height": 844,
      "synthetic": true,
      "requestedDocument": 46,
      "requestedVersion": "19",
      "sourcePage": 7,
      "accessRequests": 1,
      "wholeFileRequests": 0,
      "returnedSession": "31",
      "horizontalOverflow": false,
      "errors": []
    },
    {
      "width": 1440,
      "height": 844,
      "synthetic": true,
      "requestedDocument": 46,
      "requestedVersion": "19",
      "sourcePage": 7,
      "accessRequests": 1,
      "wholeFileRequests": 0,
      "returnedSession": "31",
      "horizontalOverflow": false,
      "errors": []
    }
  ]
}
```

## screenshots

```json
[
  {
    "name": "review-native-knowledge-1024.png",
    "sha256": "c42f1913209ea389f17ea3f87772981191c3f604127a3766cff81f97b7bd5634"
  },
  {
    "name": "review-native-knowledge-1440.png",
    "sha256": "8ed57e60946b9e42285337068f1048c7e43b3cb67a75ab25a38a55d47d700c22"
  },
  {
    "name": "review-native-knowledge-320.png",
    "sha256": "15c39475c6eec5e9fec611634f3ad1d856a1784a6ccb1b4fc68f6236838b8685"
  },
  {
    "name": "review-native-knowledge-390.png",
    "sha256": "c83377270a00ba92ef45e62b7d18ada68d839281f004d708f7176a0196a3b27a"
  },
  {
    "name": "review-native-knowledge-430.png",
    "sha256": "98487c8842054120ea5f5ca5d365d18629169444d174abbecd7ba6a74cb22584"
  },
  {
    "name": "review-native-practice-1024.png",
    "sha256": "f26eb523f69e28df3c881245d401e96d4967508c705e8a184a335b943399a961"
  },
  {
    "name": "review-native-practice-1440.png",
    "sha256": "55e42f8e752511b4fb2c9e308179bd4ba4f22f68d98f70c41ff38e6816c8b014"
  },
  {
    "name": "review-native-practice-320.png",
    "sha256": "a57d2578889bcfcd97cf954aef7b54fae3f96bd03ccb653359a4e94d0de18b64"
  },
  {
    "name": "review-native-practice-390.png",
    "sha256": "34569a5c5164067c9e7eb56a64482590782212532e3c8cdeb401892f9658d5e5"
  },
  {
    "name": "review-native-practice-430.png",
    "sha256": "d9636614926642e3af375505b5b3d965f544bd245de280b0b0c8fbd77e465d63"
  },
  {
    "name": "review-native-thinking-1024.png",
    "sha256": "3f65c000311b75f192fdd314756a98d782a4ee1e4608d5cf71931acdf67b4e7b"
  },
  {
    "name": "review-native-thinking-1440.png",
    "sha256": "7301577b6b4c5a12c5218cd13a1d376f05bbfce96a2f3bd87c3202a1c0b74819"
  },
  {
    "name": "review-native-thinking-320.png",
    "sha256": "a2e579473a267e610a6ba477abf51357b640e167ffebeb3de08dd14bb1ac2fa5"
  },
  {
    "name": "review-native-thinking-390.png",
    "sha256": "b15a93a4b00407ac82b623af3e2cb0ac659418c10a209021d998030c80bddd7d"
  },
  {
    "name": "review-native-thinking-430.png",
    "sha256": "eabd425c3ee8eedb4db8ddfd27dc289cc9a633b1e49346d4023064ef5c3032d6"
  },
  {
    "name": "coach-source-before-1024.png",
    "sha256": "3c188b6ba1ac1cd67a64c3dc6ad465e861b15892eada6bda5f527429348af886"
  },
  {
    "name": "coach-source-before-1440.png",
    "sha256": "a2560b758d34ad295701c17731a0a2e678068e171c1abe6e133de13cfb1a4c42"
  },
  {
    "name": "coach-source-before-320.png",
    "sha256": "53785841359332c736a0a31bdcf7a8ef7a71f947488c18eea4b4d32dc80662e5"
  },
  {
    "name": "coach-source-before-390.png",
    "sha256": "bde8b1e581209d18b5575fcd1d6f0701c6f1e910edfb8bf063fbf43ef172620d"
  },
  {
    "name": "coach-source-before-430.png",
    "sha256": "fbf1f59e1f2a798f731b6a53e5cdb256b083b1d15f15be885672900c24bcaf2b"
  },
  {
    "name": "coach-source-open-1024.png",
    "sha256": "e6c6da27d096c6275ed68304a9e08409396704f84d4bce860f06a30690573df5"
  },
  {
    "name": "coach-source-open-1440.png",
    "sha256": "9fe4191d9becf4c0aec16503b8d86ed64059c8b980231b6755dde4798f4d58d2"
  },
  {
    "name": "coach-source-open-320.png",
    "sha256": "244e67622491f3563ae7a2bce300cc698e1bf3139da72a2addf5e611a7bf29b2"
  },
  {
    "name": "coach-source-open-390.png",
    "sha256": "96e7b7d86ff49826394d728b614c027b28efb6166717101e196483c07a449fb5"
  },
  {
    "name": "coach-source-open-430.png",
    "sha256": "b306d295b23d0a9a700ecb536b5c42bfe55052b659a72b9b06a87d78decd71e5"
  },
  {
    "name": "coach-source-return-1024.png",
    "sha256": "c475479e248c29147bcb11836e65dfd40acabda5c109cd10cda29c7b3a057b97"
  },
  {
    "name": "coach-source-return-1440.png",
    "sha256": "6fc1126c1979cb4e6f3b030bcdfb8c4a8155f4a7fd88a65675e2f71920807fa4"
  },
  {
    "name": "coach-source-return-320.png",
    "sha256": "f435faf0c76e416a955bc04067eaa476af5302ee51aab7fb1484206abd42778f"
  },
  {
    "name": "coach-source-return-390.png",
    "sha256": "a6008f6b25dc2f6e9795a2cadd466653164073d3436b7fa8b58c4a05b36aec24"
  },
  {
    "name": "coach-source-return-430.png",
    "sha256": "78046d8e877c539ff81f3f03fac9722597c3555fb925b06825f08aacba5eedcb"
  }
]
```
