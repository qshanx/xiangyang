# 修复后正式 CI 原始结果

受测提交 2c17059380455733929e056b8fa211b7ae4af767，生产源码保持不变。自动选择 frontend-photo-study，以有效本地6c2b7ba9为基线；330/330浏览器零失败/跳过。后端与配置无新差异，复用之前已通过的对应范围，不声称重新执行。真实HTTP/PG沿用ea759d42的已通过证据：后端未修改、普通候选成功流/API未改；本次前端新增409分支以实际HTTP状态码故障注入核对，控件以真实Vue/浏览器操作核对。

蓝色主题专项复用同一浏览器用例源码，仅在evaluateOnNewDocument的角色初始化后追加localStorage.setItem('xy-student-style-theme', 'smart-blue')，临时文件frontend/.runtime/photo-single-blue.spec.mjs；命令node --test --test-name-pattern="1440px normal"，TEST_BASE_URL=http://127.0.0.1:59142，CORE_CI_ARTIFACTS=/private/tmp/photo-single-smart-blue。没有修改生产代码或正式测试期望。最新1440截图来自此真实Vue/受控API手写测试图，覆盖替换后的Element Plus控件；不冒充真实模型或后端重新验收。

## 计划

```text
{"scope":"partial","components":["frontend-photo-study"],"base":"6c2b7ba99568b0b85e71a8d3d87608de67c022c0","source":"local","files":["docs/acceptance/issue1109-photo-agent/single-fast-path-20261029.md","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1024-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1024-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/320-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/390-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/review-fixes.md","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/source-sha256.json","docs/specs/2026-10-26-photo-page-agent.md","frontend/src/components/photo-study/PhotoCamera.vue","frontend/src/components/photo-study/PhotoSingleCrop.vue","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-region-selection.browser.integration.spec.mjs"]}

```


## 汇总

```text
PASS repository-safety (9s)
PASS install-frontend (1s)
PASS frontend-student-learning (3s)
PASS frontend-build (13s)
PASS student-learning-browser (358s)

```


## 浏览器汇总

```text
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 330,
  "passed": 330,
  "failed": 0,
  "skipped": 0,
  "cancelled": 0,
  "todo": 0,
  "success": true
}

```


## 浏览器原始日志

```text
TAP version 13
# Subtest: Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
ok 1 - Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
  ---
  duration_ms: 16498.32925
  type: 'test'
  ...
# Subtest: Cross-message replacement disables the old draft and keeps the new card submission independent
ok 2 - Cross-message replacement disables the old draft and keeps the new card submission independent
  ---
  duration_ms: 2556.822208
  type: 'test'
  ...
# Subtest: Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
ok 3 - Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
  ---
  duration_ms: 3712.134875
  type: 'test'
  ...
# Subtest: Model management verifies tool streaming and optional synthetic vision separately
ok 4 - Model management verifies tool streaming and optional synthetic vision separately
  ---
  duration_ms: 876.864167
  type: 'test'
  ...
# Subtest: Model management keeps official photo proof separate and requires vision
ok 5 - Model management keeps official photo proof separate and requires vision
  ---
  duration_ms: 947.815708
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 6 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1240.787
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 7 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 691.710917
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 8 - batch restore transient failure retries original solve
  ---
  duration_ms: 659.687375
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 9 - batch restore transient failure retries original teacher
  ---
  duration_ms: 695.39875
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 10 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 970.627959
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 11 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1888.797084
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 12 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 709.959833
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 13 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 943.191916
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 14 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1680.176583
  type: 'test'
  ...
# Subtest: 手机错题本进入整页收录，独立多图拍题保持原图和刷新恢复可用
ok 15 - 手机错题本进入整页收录，独立多图拍题保持原图和刷新恢复可用
  ---
  duration_ms: 2940.83675
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 320px
ok 16 - wrongbook upload, whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 2079.896792
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 390px
ok 17 - wrongbook upload, whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 2120.435666
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 430px
ok 18 - wrongbook upload, whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 2233.601334
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1024px
ok 19 - wrongbook upload, whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 1662.506166
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1440px
ok 20 - wrongbook upload, whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 1574.328292
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 21 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 1092.209416
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 22 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 2140.855667
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
ok 23 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
  ---
  duration_ms: 1128.545208
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
ok 24 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
  ---
  duration_ms: 1275.979542
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
ok 25 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
  ---
  duration_ms: 1089.462125
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
ok 26 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 1104.51825
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
ok 27 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
  ---
  duration_ms: 1078.212167
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
ok 28 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 996.783542
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
ok 29 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 936.973667
  type: 'test'
  ...
# Subtest: a fully reviewed page with no wrong answers completes without collecting anything
ok 30 - a fully reviewed page with no wrong answers completes without collecting anything
  ---
  duration_ms: 1497.316875
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: direct-collect 1440px
ok 31 - photo entry preserves recognition routing: direct-collect 1440px
  ---
  duration_ms: 1094.935125
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: legacy-manual 1440px
ok 32 - photo entry preserves recognition routing: legacy-manual 1440px
  ---
  duration_ms: 1114.439375
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 320px
ok 33 - photo entry preserves recognition routing: wrongbook-button 320px
  ---
  duration_ms: 1344.570208
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 390px
ok 34 - photo entry preserves recognition routing: wrongbook-button 390px
  ---
  duration_ms: 1252.248
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 430px
ok 35 - photo entry preserves recognition routing: wrongbook-button 430px
  ---
  duration_ms: 1217.495
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1024px
ok 36 - photo entry preserves recognition routing: wrongbook-button 1024px
  ---
  duration_ms: 1129.527875
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1440px
ok 37 - photo entry preserves recognition routing: wrongbook-button 1440px
  ---
  duration_ms: 1112.419875
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Subtest: 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
ok 38 - 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
  ---
  duration_ms: 33152.641666
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
ok 39 - 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
  ---
  duration_ms: 10158.769208
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
ok 40 - 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
  ---
  duration_ms: 1099.074459
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
ok 41 - 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
  ---
  duration_ms: 3587.601209
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Subtest: 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
ok 42 - 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
  ---
  duration_ms: 9683.580166
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
ok 43 - 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
  ---
  duration_ms: 1814.879709
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 44 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2545.604459
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 45 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3815.08825
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 46 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2404.377458
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 47 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 2463.726583
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 48 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 1808.845625
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 49 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2540.10275
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 50 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2335.570667
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 51 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2186.465667
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 52 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1635.003166
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 53 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1472.478042
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 320
ok 54 - single intake card reaches existing review and three-step route without repeat recognition 320
  ---
  duration_ms: 949.980875
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 390
ok 55 - single intake card reaches existing review and three-step route without repeat recognition 390
  ---
  duration_ms: 947.963542
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 430
ok 56 - single intake card reaches existing review and three-step route without repeat recognition 430
  ---
  duration_ms: 953.591875
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1024
ok 57 - single intake card reaches existing review and three-step route without repeat recognition 1024
  ---
  duration_ms: 831.165709
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1440
ok 58 - single intake card reaches existing review and three-step route without repeat recognition 1440
  ---
  duration_ms: 892.91375
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 59 - source page order capture page switching preserves original source order
  ---
  duration_ms: 724.292334
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 60 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 787.598666
  type: 'test'
  ...
# PHOTO_CARD_CONTRAST {"width":320,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":320,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# Subtest: 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
ok 61 - 拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留
  ---
  duration_ms: 9958.083333
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 62 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 911.100334
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 63 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 904.152416
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
ok 64 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 987.884083
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 65 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 1263.470041
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed card reconciles the exact assessed request
ok 66 - review \#1057: pause recovery assessed card reconciles the exact assessed request
  ---
  duration_ms: 1264.683292
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed composer reconciles the exact assessed request
ok 67 - review \#1057: pause recovery assessed composer reconciles the exact assessed request
  ---
  duration_ms: 1260.028458
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed card reconciles the exact assessed request
ok 68 - review \#1057: pause recovery unassessed card reconciles the exact assessed request
  ---
  duration_ms: 1088.014625
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed composer reconciles the exact assessed request
ok 69 - review \#1057: pause recovery unassessed composer reconciles the exact assessed request
  ---
  duration_ms: 1034.418833
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy card reconciles the exact assessed request
ok 70 - review \#1057: pause recovery legacy card reconciles the exact assessed request
  ---
  duration_ms: 890.065083
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy composer reconciles the exact assessed request
ok 71 - review \#1057: pause recovery legacy composer reconciles the exact assessed request
  ---
  duration_ms: 891.647167
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery race card reconciles the exact assessed request
ok 72 - review \#1057: pause recovery race card reconciles the exact assessed request
  ---
  duration_ms: 982.087833
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery race composer reconciles the exact assessed request
ok 73 - review \#1057: pause recovery race composer reconciles the exact assessed request
  ---
  duration_ms: 1091.075
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves nonempty discussion draft through refresh
ok 74 - main integration: unassessed card preserves nonempty discussion draft through refresh
  ---
  duration_ms: 1025.451375
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves empty discussion draft through refresh
ok 75 - main integration: unassessed card preserves empty discussion draft through refresh
  ---
  duration_ms: 966.210334
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
ok 76 - upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
  ---
  duration_ms: 978.268041
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
ok 77 - upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
  ---
  duration_ms: 969.384667
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy local retry keeps safe discussion in the card
ok 78 - upgrade recovery: legacy local retry keeps safe discussion in the card
  ---
  duration_ms: 963.022041
  type: 'test'
  ...
# Subtest: upgrade recovery: server pending retry keeps safe discussion in the card
ok 79 - upgrade recovery: server pending retry keeps safe discussion in the card
  ---
  duration_ms: 867.147958
  type: 'test'
  ...
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 80 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 4077.534708
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 81 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 1280.382417
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 82 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 780.740125
  type: 'test'
  ...
# Subtest: splitting a merged automatic frame replaces it with two editable successor frames
ok 83 - splitting a merged automatic frame replaces it with two editable successor frames
  ---
  duration_ms: 704.259166
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 320px normal
ok 84 - single crop overlaps upload and preserves V2 source-first 320px normal
  ---
  duration_ms: 1399.256625
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px normal
ok 85 - single crop overlaps upload and preserves V2 source-first 390px normal
  ---
  duration_ms: 1578.22
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 430px normal
ok 86 - single crop overlaps upload and preserves V2 source-first 430px normal
  ---
  duration_ms: 1560.302
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1024px normal
ok 87 - single crop overlaps upload and preserves V2 source-first 1024px normal
  ---
  duration_ms: 1486.896625
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px normal
ok 88 - single crop overlaps upload and preserves V2 source-first 1440px normal
  ---
  duration_ms: 1314.411708
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
ok 89 - single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
  ---
  duration_ms: 1504.431667
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 320px cancel
ok 90 - single crop overlaps upload and preserves V2 source-first 320px cancel
  ---
  duration_ms: 1069.896667
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px identity
ok 91 - single crop overlaps upload and preserves V2 source-first 390px identity
  ---
  duration_ms: 1172.417541
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 430px conflict
ok 92 - single crop overlaps upload and preserves V2 source-first 430px conflict
  ---
  duration_ms: 1348.150666
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px camera
ok 93 - single crop overlaps upload and preserves V2 source-first 390px camera
  ---
  duration_ms: 1487.246792
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 94 - exclude wrong cropped region editable
  ---
  duration_ms: 1080.837292
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 95 - exclude wrong cropped region learned
  ---
  duration_ms: 739.390584
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 96 - exclude wrong cropped region collected
  ---
  duration_ms: 789.396667
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 97 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 913.185584
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 98 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 3032.695166
  type: 'test'
  ...
# Subtest: 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
ok 99 - 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
  ---
  duration_ms: 1272.483417
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
ok 100 - 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
  ---
  duration_ms: 1073.60125
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
ok 101 - 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
  ---
  duration_ms: 1209.489292
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
ok 102 - 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
  ---
  duration_ms: 708.870875
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
ok 103 - 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
  ---
  duration_ms: 1075.528208
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
ok 104 - 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
  ---
  duration_ms: 1198.204917
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
ok 105 - 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
  ---
  duration_ms: 711.149291
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 106 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 725.433042
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 107 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 1155.467708
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 108 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 849.169791
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 109 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1886.136083
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 110 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 950.130583
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 111 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 862.388167
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 112 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 1063.586875
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 113 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1157.491958
  type: 'test'
  ...
# Subtest: 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
ok 114 - 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
  ---
  duration_ms: 764.191792
  type: 'test'
  ...
# Subtest: 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
ok 115 - 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
  ---
  duration_ms: 735.104667
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 116 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 1063.641625
  type: 'test'
  ...
# Subtest: 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
ok 117 - 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1246.11025
  type: 'test'
  ...
# Subtest: 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
ok 118 - 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1188.904166
  type: 'test'
  ...
# Subtest: 拍题开放题历史版本只读，不允许显式提交或完成
ok 119 - 拍题开放题历史版本只读，不允许显式提交或完成
  ---
  duration_ms: 622.18775
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 120 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1349.887834
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 121 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 1525.584542
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 122 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 1470.089459
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 123 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1217.01575
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 124 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 1969.829334
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 125 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1273.8785
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 126 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1326.332
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 127 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1595.582083
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 128 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 1451.587417
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 129 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1374.5465
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 130 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1609.120125
  type: 'test'
  ...
# Subtest: 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
ok 131 - 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
  ---
  duration_ms: 888.547834
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 132 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2313.233375
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 133 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1875.743292
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 134 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 1820.678291
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 135 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1012.573166
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 136 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 941.383167
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 137 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3024.910709
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 138 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1042.656834
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 139 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 2054.29825
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 140 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3001.187458
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 141 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1942.254083
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 142 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3256.06325
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 143 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3041.076708
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 144 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 985.385458
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 145 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 5671.196
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 garden
ok 146 - multiline rich question keeps reading order 320 garden
  ---
  duration_ms: 1599.525291
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 garden
ok 147 - multiline rich question keeps reading order 390 garden
  ---
  duration_ms: 1407.999
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 garden
ok 148 - multiline rich question keeps reading order 430 garden
  ---
  duration_ms: 1441.653833
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 garden
ok 149 - multiline rich question keeps reading order 1024 garden
  ---
  duration_ms: 1425.168542
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 garden
ok 150 - multiline rich question keeps reading order 1440 garden
  ---
  duration_ms: 1087.938625
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 smart-blue
ok 151 - multiline rich question keeps reading order 320 smart-blue
  ---
  duration_ms: 1414.501333
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 smart-blue
ok 152 - multiline rich question keeps reading order 390 smart-blue
  ---
  duration_ms: 1497.780333
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 smart-blue
ok 153 - multiline rich question keeps reading order 430 smart-blue
  ---
  duration_ms: 1327.795125
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 smart-blue
ok 154 - multiline rich question keeps reading order 1024 smart-blue
  ---
  duration_ms: 1240.450917
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 smart-blue
ok 155 - multiline rich question keeps reading order 1440 smart-blue
  ---
  duration_ms: 973.288583
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 garden
ok 156 - five independent choice questions keep their own option cards 320 garden
  ---
  duration_ms: 2772.534167
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 garden
ok 157 - five independent choice questions keep their own option cards 390 garden
  ---
  duration_ms: 2851.149459
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 garden
ok 158 - five independent choice questions keep their own option cards 430 garden
  ---
  duration_ms: 2789.022875
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 garden
ok 159 - five independent choice questions keep their own option cards 1024 garden
  ---
  duration_ms: 2695.535625
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 garden
ok 160 - five independent choice questions keep their own option cards 1440 garden
  ---
  duration_ms: 2703.519167
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 smart-blue
ok 161 - five independent choice questions keep their own option cards 320 smart-blue
  ---
  duration_ms: 2932.985625
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 smart-blue
ok 162 - five independent choice questions keep their own option cards 390 smart-blue
  ---
  duration_ms: 3073.514875
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 smart-blue
ok 163 - five independent choice questions keep their own option cards 430 smart-blue
  ---
  duration_ms: 2815.829334
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 smart-blue
ok 164 - five independent choice questions keep their own option cards 1024 smart-blue
  ---
  duration_ms: 3028.610666
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 smart-blue
ok 165 - five independent choice questions keep their own option cards 1440 smart-blue
  ---
  duration_ms: 2824.517209
  type: 'test'
  ...
# Subtest: new WrongBook capture enters manual collection before and after choosing a notebook
ok 166 - new WrongBook capture enters manual collection before and after choosing a notebook
  ---
  duration_ms: 1347.379167
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection selected
ok 167 - teacher photo-study keeps notebook through upload and collection selected
  ---
  duration_ms: 1969.37575
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection unselected
ok 168 - teacher photo-study keeps notebook through upload and collection unselected
  ---
  duration_ms: 1884.353125
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 169 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1892.014042
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 170 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 2010.412167
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 171 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1515.052417
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 172 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1613.948333
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 173 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1319.211875
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 174 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1527.018416
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 175 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1131.1355
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 176 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1485.2085
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 177 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1410.34375
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 178 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1534.63225
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 179 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1300.724
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 180 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6740.108125
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 181 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7051.032125
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 1 images
ok 182 - saved region crop layout desktop 1 images
  ---
  duration_ms: 1194.8345
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 3 images
ok 183 - saved region crop layout desktop 3 images
  ---
  duration_ms: 1206.360958
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 1 images
ok 184 - saved region crop layout mobile 1 images
  ---
  duration_ms: 1465.59075
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 3 images
ok 185 - saved region crop layout mobile 3 images
  ---
  duration_ms: 1418.868292
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 186 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 1040.6145
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 187 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1145.680708
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 188 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 1083.638416
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 189 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1184.386542
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 190 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 695.115833
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 191 - simple photo review teacher 320x700
  ---
  duration_ms: 963.11975
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 192 - simple photo review teacher 390x844
  ---
  duration_ms: 1047.129375
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 193 - simple photo review teacher 667x375
  ---
  duration_ms: 933.047167
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 194 - simple photo review teacher 1440x900
  ---
  duration_ms: 956.170833
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 195 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 887.006959
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 196 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 721.502542
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 197 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 781.861458
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 198 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 988.146333
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 199 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 921.032958
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 200 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 964.16375
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 201 - simple photo review collect 320x700
  ---
  duration_ms: 872.014458
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 202 - simple photo review collect 390x844
  ---
  duration_ms: 1001.015875
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 203 - simple photo review collect 667x375
  ---
  duration_ms: 897.754458
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 204 - simple photo review collect 1440x900
  ---
  duration_ms: 954.718334
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 205 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 936.387625
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 206 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 798.820875
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 207 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 1575.554417
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 208 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 977.350792
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 209 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 855.314917
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 210 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 903.446166
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 211 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 1290.707875
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 212 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1056.119459
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 213 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1062.712584
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 214 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1577.81425
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 215 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1461.1875
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 216 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1536.05675
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 217 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1338.123541
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 218 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1314.250917
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 219 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 988.392292
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 220 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1043.997042
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 221 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1453.770375
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 222 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2423.570959
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 223 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 2215.405208
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 224 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1873.024292
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 225 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 2225.411416
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 226 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1689.087958
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 227 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 2059.188542
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 228 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2225.540709
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 229 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 2152.511791
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 230 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1373.061583
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 231 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1186.812125
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 232 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 1158.540083
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 233 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1123.266625
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 234 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 1063.878791
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 235 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 1025.336
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 236 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1216.668708
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 237 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 1074.559208
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
ok 238 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 5028.95225
  type: 'test'
  ...
# Subtest: 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
ok 239 - 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
  ---
  duration_ms: 1613.458209
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 240 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 19382.64775
  type: 'test'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
ok 241 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 17582.6575
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 242 - 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1169.869875
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 243 - 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1162.029542
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 244 - 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 967.507167
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 245 - 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 887.13775
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 246 - 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 968.308375
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 247 - 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 980.267625
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 248 - 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 771.259667
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 249 - 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 910.593208
  type: 'test'
  ...
# Subtest: 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 250 - 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1582.415041
  type: 'test'
  ...
# Subtest: 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 251 - 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1514.126458
  type: 'test'
  ...
# Subtest: 拍题旧开放题拒绝纯空白，保留非空答案原字节
ok 252 - 拍题旧开放题拒绝纯空白，保留非空答案原字节
  ---
  duration_ms: 1173.868375
  type: 'test'
  ...
# Subtest: photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 253 - photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 14970.702042
  type: 'test'
  ...
# Subtest: photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 254 - photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 14744.515834
  type: 'test'
  ...
# Subtest: natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 255 - natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15174.844708
  type: 'test'
  ...
# Subtest: natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 256 - natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15675.272916
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
ok 257 - prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
  ---
  duration_ms: 1481.329834
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
ok 258 - 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
  ---
  duration_ms: 1852.885792
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
ok 259 - 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
  ---
  duration_ms: 954.739333
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: missing prepared attachment blocks text fallback until explicit discard
ok 260 - missing prepared attachment blocks text fallback until explicit discard
  ---
  duration_ms: 1293.540458
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 261 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 789.099084
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 262 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 1026.609583
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 263 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 882.143333
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 264 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 800.137333
  type: 'test'
  ...
# Subtest: 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
ok 265 - 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
  ---
  duration_ms: 1062.745
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 266 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 635.57875
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 267 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 856.763417
  type: 'test'
  ...
# Subtest: 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
ok 268 - 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
  ---
  duration_ms: 761.178541
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 269 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 914.520083
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 270 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 690.191375
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 271 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 673.022125
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 272 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 732.183583
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 273 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 678.16425
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 274 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 631.244834
  type: 'test'
  ...
# Subtest: 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
ok 275 - 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 738.803417
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 276 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 1005.857459
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 277 - 首次进入变式直接出题
  ---
  duration_ms: 1011.317625
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 278 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 961.39975
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 279 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 1270.085292
  type: 'test'
  ...
# Subtest: 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
ok 280 - 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
  ---
  duration_ms: 1138.241208
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 281 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1416.023416
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 282 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1754.560208
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 283 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1694.95975
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 284 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1613.641542
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 285 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1560.752292
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 286 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1505.865
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 287 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3763.884583
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 288 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1359.108917
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 289 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1389.854042
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 290 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 929.451125
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 291 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 945.091542
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 292 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 884.090375
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 293 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 899.729125
  type: 'test'
  ...
# Subtest: 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
ok 294 - 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
  ---
  duration_ms: 1045.672708
  type: 'test'
  ...
# Subtest: 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
ok 295 - 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
  ---
  duration_ms: 2127.495541
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 296 - 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 917.128708
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 297 - 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 966.588083
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 298 - 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 924.854041
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 299 - 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1090.746667
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 300 - 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 841.140333
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 301 - 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1022.200333
  type: 'test'
  ...
# Subtest: 错题题卡提交不上传或清除聊天待发送图片
ok 302 - 错题题卡提交不上传或清除聊天待发送图片
  ---
  duration_ms: 893.383125
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
ok 303 - 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 827.426709
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 已有pending刷新不反填聊天草稿
ok 304 - 复合题卡 true_false 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 919.151917
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
ok 305 - 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 924.539709
  type: 'test'
  ...
# Subtest: 题卡接收后中断重试不改变原请求的聊天图片语义
ok 306 - 题卡接收后中断重试不改变原请求的聊天图片语义
  ---
  duration_ms: 941.893791
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 307 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 840.048583
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 308 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 684.361667
  type: 'test'
  ...
# Subtest: 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
ok 309 - 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
  ---
  duration_ms: 1006.349333
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 310 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1397.069084
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 311 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1578.603792
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 312 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1595.715708
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 313 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1546.527167
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 314 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1535.641709
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 315 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1520.4625
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 316 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3790.835208
  type: 'test'
  ...
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 317 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 6461.373459
  type: 'test'
  ...
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 318 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1178.769333
  type: 'test'
  ...
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 319 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2087.854916
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 320 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 7820.408375
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 321 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1596.980125
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 322 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1095.044042
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 323 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 837.314042
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 324 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 620.117708
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 错题本录入进入整页拍题路径并保留上下文
ok 325 - 错题本录入进入整页拍题路径并保留上下文
  ---
  duration_ms: 1978.686042
  type: 'test'
  ...
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 326 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 22559.131833
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 327 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 1639.72
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 328 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1287.282375
  type: 'test'
  ...
# Subtest: 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
ok 329 - 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
  ---
  duration_ms: 1454.444416
  type: 'test'
  ...
# Subtest: 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
ok 330 - 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
  ---
  duration_ms: 4860.252375
  type: 'test'
  ...
1..330
# tests 330
# suites 0
# pass 330
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 355706.794334

```


## 蓝色主题专项

```text
TAP version 13
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px normal
ok 1 - single crop overlaps upload and preserves V2 source-first 1440px normal
  ---
  duration_ms: 1837.166917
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
# duration_ms 1939.060625

```
