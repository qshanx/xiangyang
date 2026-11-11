# 最终正式 CI 原始输出

受测提交 ea759d420c18596489b5020768104b67f1a82c4f。

## 计划

```text
{"scope":"partial","components":["backend-student-learning","config","frontend-photo-study"],"base":"c62bf8cd2fc9dd8937c8a0061209729cf51e2009","source":"unverified","files":["ARCHITECTURE.md","PROJECT_LOG.md","backend/test/photo-page-agent.browser.postgres.integration.spec.ts","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029.md","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1024-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1024-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1440-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/1440-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/320-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/320-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/390-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/390-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/430-crop.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/430-review.png","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/acquisition-response-loss-before.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/coordinates.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/final-boundaries.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/first-browser.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/first-http-postgres.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/old-build-boundary-run.log","docs/acceptance/issue1109-photo-agent/single-fast-path-20261029/source-sha256.json","docs/product/function-map.md","docs/product/product-function-map.json","docs/specs/2026-10-26-photo-page-agent.md","frontend/src/components/photo-study/PhotoCamera.vue","frontend/src/components/photo-study/PhotoCameraCrop.vue","frontend/src/components/photo-study/PhotoSingleCrop.vue","frontend/src/modules/photo-camera-crop.ts","frontend/src/views/student/PhotoStudy.vue","frontend/test/photo-camera-crop.spec.mjs","frontend/test/photo-region-selection.browser.integration.spec.mjs","scripts/local-ci-frontend-suites.json","scripts/local-ci-plan.mjs","scripts/test/local-ci-plan.spec.mjs"],"baselineVerified":false,"reason":"已知变更按实际影响执行部分 CI；缺少可信基线，仅证明列出的组件，不覆盖未检查范围。"}

```


## 阶段汇总

```text
PASS repository-safety (9s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (3s)
PASS photo-study-migration (89s)
PASS backend-student-learning (173s)
PASS backend-build (0s)
PASS install-backend (0s)
PASS configuration (176s)
PASS configuration-archive (2s)
PASS configuration-postgres (4s)
PASS install-frontend (0s)
PASS frontend-student-learning (4s)
PASS frontend-build (12s)
PASS student-learning-browser (358s)
PASS core-learning-browser-postgres (53s)

```


## 浏览器结果

```text
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 328,
  "passed": 328,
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
  duration_ms: 16735.419542
  type: 'test'
  ...
# Subtest: Cross-message replacement disables the old draft and keeps the new card submission independent
ok 2 - Cross-message replacement disables the old draft and keeps the new card submission independent
  ---
  duration_ms: 2410.811292
  type: 'test'
  ...
# Subtest: Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
ok 3 - Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
  ---
  duration_ms: 3544.851875
  type: 'test'
  ...
# Subtest: Model management verifies tool streaming and optional synthetic vision separately
ok 4 - Model management verifies tool streaming and optional synthetic vision separately
  ---
  duration_ms: 944.548542
  type: 'test'
  ...
# Subtest: Model management keeps official photo proof separate and requires vision
ok 5 - Model management keeps official photo proof separate and requires vision
  ---
  duration_ms: 936.066458
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer new old-link upload
ok 6 - desktop legacy solve preserves direct answer new old-link upload
  ---
  duration_ms: 1530.160291
  type: 'test'
  ...
# Subtest: desktop legacy solve preserves direct answer restored v1 batch
ok 7 - desktop legacy solve preserves direct answer restored v1 batch
  ---
  duration_ms: 651.00175
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original solve
ok 8 - batch restore transient failure retries original solve
  ---
  duration_ms: 704.774292
  type: 'test'
  ...
# Subtest: batch restore transient failure retries original teacher
ok 9 - batch restore transient failure retries original teacher
  ---
  duration_ms: 794.233
  type: 'test'
  ...
# Subtest: 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
ok 10 - 错题本首屏加载失败可重试，窄屏和桌面各自保留入口
  ---
  duration_ms: 1058.82275
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 11 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 1885.520125
  type: 'test'
  ...
# Subtest: 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
ok 12 - 手机默认进入 AI 教练，四栏按教练、错题本、工具、我的排列
  ---
  duration_ms: 737.302291
  type: 'test'
  ...
# Subtest: 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
ok 13 - 手机从官网进入独立四栏首页，游客登录后不返回旧体验布局
  ---
  duration_ms: 1091.7325
  type: 'test'
  ...
# Subtest: 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
ok 14 - 手机四栏与拍题入口复用最新流程，桌面仍为今日学习
  ---
  duration_ms: 1661.227166
  type: 'test'
  ...
# Subtest: 手机错题本进入整页收录，独立多图拍题保持原图和刷新恢复可用
ok 15 - 手机错题本进入整页收录，独立多图拍题保持原图和刷新恢复可用
  ---
  duration_ms: 2910.56675
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 320px
ok 16 - wrongbook upload, whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 2212.217958
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 390px
ok 17 - wrongbook upload, whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 2146.444
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 430px
ok 18 - wrongbook upload, whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 2216.332417
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1024px
ok 19 - wrongbook upload, whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 1487.630166
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1440px
ok 20 - wrongbook upload, whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 1675.5975
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 21 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 1219.703958
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 22 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 1968.3955
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
ok 23 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
  ---
  duration_ms: 1045.211
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
ok 24 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
  ---
  duration_ms: 1160.115417
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
ok 25 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
  ---
  duration_ms: 1249.874125
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
ok 26 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 1135.984583
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
ok 27 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
  ---
  duration_ms: 1165.858375
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
ok 28 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 1113.092875
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
ok 29 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 974.831584
  type: 'test'
  ...
# Subtest: a fully reviewed page with no wrong answers completes without collecting anything
ok 30 - a fully reviewed page with no wrong answers completes without collecting anything
  ---
  duration_ms: 1524.88225
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: direct-collect 1440px
ok 31 - photo entry preserves recognition routing: direct-collect 1440px
  ---
  duration_ms: 1046.612375
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: legacy-manual 1440px
ok 32 - photo entry preserves recognition routing: legacy-manual 1440px
  ---
  duration_ms: 1095.589792
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 320px
ok 33 - photo entry preserves recognition routing: wrongbook-button 320px
  ---
  duration_ms: 1312.590916
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 390px
ok 34 - photo entry preserves recognition routing: wrongbook-button 390px
  ---
  duration_ms: 1230.317792
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 430px
ok 35 - photo entry preserves recognition routing: wrongbook-button 430px
  ---
  duration_ms: 1330.240291
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1024px
ok 36 - photo entry preserves recognition routing: wrongbook-button 1024px
  ---
  duration_ms: 1343.552833
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1440px
ok 37 - photo entry preserves recognition routing: wrongbook-button 1440px
  ---
  duration_ms: 1151.158667
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
ok 38 - 主拍题失败后刷新恢复同一prepared图片和request，缺附件或身份变化明确阻断
  ---
  duration_ms: 34850.774541
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
ok 39 - 普通错题附件上传丢响应后刷新保留prepared图片和两个请求身份
  ---
  duration_ms: 10200.181042
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
ok 40 - 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
  ---
  duration_ms: 1202.786292
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
ok 41 - 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
  ---
  duration_ms: 3035.041458
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
ok 42 - 拍题辅导附件暂存失败与身份变化在双刷新后仍阻断说明单发，明确弃图或重选才能继续
  ---
  duration_ms: 8542.46275
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Subtest: 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
ok 43 - 拍题辅导预览最终上传图，方向正确且替换、重试、卸载清理对象URL
  ---
  duration_ms: 1912.4695
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 garden
ok 44 - boxed review to original study, draft isolation and scrolling 320 garden
  ---
  duration_ms: 2729.069625
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 garden
ok 45 - boxed review to original study, draft isolation and scrolling 390 garden
  ---
  duration_ms: 3767.557375
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 garden
ok 46 - boxed review to original study, draft isolation and scrolling 430 garden
  ---
  duration_ms: 2751.828917
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 garden
ok 47 - boxed review to original study, draft isolation and scrolling 1024 garden
  ---
  duration_ms: 1834.799084
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 garden
ok 48 - boxed review to original study, draft isolation and scrolling 1440 garden
  ---
  duration_ms: 2017.381958
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 49 - boxed review to original study, draft isolation and scrolling 320 smart-blue
  ---
  duration_ms: 2654.493875
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 50 - boxed review to original study, draft isolation and scrolling 390 smart-blue
  ---
  duration_ms: 2307.740542
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 51 - boxed review to original study, draft isolation and scrolling 430 smart-blue
  ---
  duration_ms: 2400.274583
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 52 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
  ---
  duration_ms: 1635.533
  type: 'test'
  ...
# Subtest: boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 53 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
  ---
  duration_ms: 1513.606083
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 320
ok 54 - single intake card reaches existing review and three-step route without repeat recognition 320
  ---
  duration_ms: 957.169167
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 390
ok 55 - single intake card reaches existing review and three-step route without repeat recognition 390
  ---
  duration_ms: 986.72075
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 430
ok 56 - single intake card reaches existing review and three-step route without repeat recognition 430
  ---
  duration_ms: 1096.798584
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1024
ok 57 - single intake card reaches existing review and three-step route without repeat recognition 1024
  ---
  duration_ms: 846.747666
  type: 'test'
  ...
# Subtest: single intake card reaches existing review and three-step route without repeat recognition 1440
ok 58 - single intake card reaches existing review and three-step route without repeat recognition 1440
  ---
  duration_ms: 941.887917
  type: 'test'
  ...
# Subtest: source page order capture page switching preserves original source order
ok 59 - source page order capture page switching preserves original source order
  ---
  duration_ms: 796.2295
  type: 'test'
  ...
# Subtest: source page order locked after recognition with region reading order retained
ok 60 - source page order locked after recognition with region reading order retained
  ---
  duration_ms: 760.178959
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
  duration_ms: 10874.300542
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization preserves independent composer
ok 62 - review \#1057: closed conflict synchronization preserves independent composer
  ---
  duration_ms: 911.105875
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: closed conflict synchronization clears submitted composer
ok 63 - review \#1057: closed conflict synchronization clears submitted composer
  ---
  duration_ms: 958.14825
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":true,"expected":"我还想问中间项的符号","actual":"我还想问中间项的符号","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization preserves independent composer
ok 64 - review \#1057: unclear conflict synchronization preserves independent composer
  ---
  duration_ms: 1119.269209
  type: 'test'
  ...
# CONFLICT_SYNC_REVIEW {"fromCard":false,"expected":"","actual":"","sameRequestId":true}
# Subtest: review \#1057: unclear conflict synchronization clears submitted composer
ok 65 - review \#1057: unclear conflict synchronization clears submitted composer
  ---
  duration_ms: 1121.04925
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed card reconciles the exact assessed request
ok 66 - review \#1057: pause recovery assessed card reconciles the exact assessed request
  ---
  duration_ms: 976.855375
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"assessed","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery assessed composer reconciles the exact assessed request
ok 67 - review \#1057: pause recovery assessed composer reconciles the exact assessed request
  ---
  duration_ms: 1317.516125
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed card reconciles the exact assessed request
ok 68 - review \#1057: pause recovery unassessed card reconciles the exact assessed request
  ---
  duration_ms: 954.987583
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"unassessed","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery unassessed composer reconciles the exact assessed request
ok 69 - review \#1057: pause recovery unassessed composer reconciles the exact assessed request
  ---
  duration_ms: 1048.998917
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":true,"expected":"8","expectedComposer":"我还想问中间项的符号","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy card reconciles the exact assessed request
ok 70 - review \#1057: pause recovery legacy card reconciles the exact assessed request
  ---
  duration_ms: 844.953791
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"legacy","fromCard":false,"expected":"","expectedComposer":"8","submitted":"8"}
# Subtest: review \#1057: pause recovery legacy composer reconciles the exact assessed request
ok 71 - review \#1057: pause recovery legacy composer reconciles the exact assessed request
  ---
  duration_ms: 918.447542
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":true,"expected":"","expectedComposer":"我还想问中间项的符号","submitted":"9"}
# Subtest: review \#1057: pause recovery race card reconciles the exact assessed request
ok 72 - review \#1057: pause recovery race card reconciles the exact assessed request
  ---
  duration_ms: 1007.307667
  type: 'test'
  ...
# PAUSE_RECOVERY_REVIEW {"outcome":"race","fromCard":false,"expected":"","expectedComposer":"","submitted":"9"}
# Subtest: review \#1057: pause recovery race composer reconciles the exact assessed request
ok 73 - review \#1057: pause recovery race composer reconciles the exact assessed request
  ---
  duration_ms: 1031.3015
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves nonempty discussion draft through refresh
ok 74 - main integration: unassessed card preserves nonempty discussion draft through refresh
  ---
  duration_ms: 937.1665
  type: 'test'
  ...
# Subtest: main integration: unassessed card preserves empty discussion draft through refresh
ok 75 - main integration: unassessed card preserves empty discussion draft through refresh
  ---
  duration_ms: 826.967917
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
ok 76 - upgrade recovery: legacy answer source remains unknown (unclear) and preserves independent composer
  ---
  duration_ms: 1147.717542
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
ok 77 - upgrade recovery: legacy answer source remains unknown (closed) and preserves independent composer
  ---
  duration_ms: 1081.982042
  type: 'test'
  ...
# Subtest: upgrade recovery: legacy local retry keeps safe discussion in the card
ok 78 - upgrade recovery: legacy local retry keeps safe discussion in the card
  ---
  duration_ms: 963.734291
  type: 'test'
  ...
# Subtest: upgrade recovery: server pending retry keeps safe discussion in the card
ok 79 - upgrade recovery: server pending retry keeps safe discussion in the card
  ---
  duration_ms: 852.465875
  type: 'test'
  ...
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 80 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 3993.727625
  type: 'test'
  ...
# Subtest: consecutive coordinate edits retain region 2 after each saved batch response
ok 81 - consecutive coordinate edits retain region 2 after each saved batch response
  ---
  duration_ms: 953.46475
  type: 'test'
  ...
# Subtest: adding a sorted-first region selects the new candidate and leaves four originals intact
ok 82 - adding a sorted-first region selects the new candidate and leaves four originals intact
  ---
  duration_ms: 732.389833
  type: 'test'
  ...
# Subtest: splitting a merged automatic frame replaces it with two editable successor frames
ok 83 - splitting a merged automatic frame replaces it with two editable successor frames
  ---
  duration_ms: 766.659541
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 320px normal
ok 84 - single crop overlaps upload and preserves V2 source-first 320px normal
  ---
  duration_ms: 1627.992041
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px normal
ok 85 - single crop overlaps upload and preserves V2 source-first 390px normal
  ---
  duration_ms: 1500.557041
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 430px normal
ok 86 - single crop overlaps upload and preserves V2 source-first 430px normal
  ---
  duration_ms: 1706.47775
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1024px normal
ok 87 - single crop overlaps upload and preserves V2 source-first 1024px normal
  ---
  duration_ms: 1814.721125
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px normal
ok 88 - single crop overlaps upload and preserves V2 source-first 1440px normal
  ---
  duration_ms: 1659.194125
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
ok 89 - single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
  ---
  duration_ms: 1484.600166
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 320px cancel
ok 90 - single crop overlaps upload and preserves V2 source-first 320px cancel
  ---
  duration_ms: 1211.389875
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px identity
ok 91 - single crop overlaps upload and preserves V2 source-first 390px identity
  ---
  duration_ms: 1244.519917
  type: 'test'
  ...
# Subtest: exclude wrong cropped region editable
ok 92 - exclude wrong cropped region editable
  ---
  duration_ms: 1201.927125
  type: 'test'
  ...
# Subtest: exclude wrong cropped region learned
ok 93 - exclude wrong cropped region learned
  ---
  duration_ms: 803.598667
  type: 'test'
  ...
# Subtest: exclude wrong cropped region collected
ok 94 - exclude wrong cropped region collected
  ---
  duration_ms: 796.875166
  type: 'test'
  ...
# Subtest: independent photo session route loads math styles and hides accessible MathML visually
ok 95 - independent photo session route loads math styles and hides accessible MathML visually
  ---
  duration_ms: 944.082
  type: 'test'
  ...
# Subtest: 拍题会话两端专注学习，返回错题本后恢复主导航
ok 96 - 拍题会话两端专注学习，返回错题本后恢复主导航
  ---
  duration_ms: 3005.036417
  type: 'test'
  ...
# Subtest: 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
ok 97 - 拍题复合作答按历史题号可读展示，提交刷新不改原编码收据
  ---
  duration_ms: 1557.131916
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
ok 98 - 拍题新增控件使用正式按钮且不隐式提交 discard 320 garden
  ---
  duration_ms: 1095.019667
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
ok 99 - 拍题新增控件使用正式按钮且不隐式提交 complete 320 garden
  ---
  duration_ms: 1380.50925
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
ok 100 - 拍题新增控件使用正式按钮且不隐式提交 optimize 320 garden
  ---
  duration_ms: 1028.958625
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
ok 101 - 拍题新增控件使用正式按钮且不隐式提交 discard 1440 smart-blue
  ---
  duration_ms: 936.267667
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
ok 102 - 拍题新增控件使用正式按钮且不隐式提交 complete 1440 smart-blue
  ---
  duration_ms: 1140.163833
  type: 'test'
  ...
# Subtest: 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
ok 103 - 拍题新增控件使用正式按钮且不隐式提交 optimize 1440 smart-blue
  ---
  duration_ms: 731.56525
  type: 'test'
  ...
# Subtest: 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
ok 104 - 核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求
  ---
  duration_ms: 1116.276
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，直接恢复 1440
ok 105 - 拍题独立学习保存的几何图关系完整，直接恢复 1440
  ---
  duration_ms: 849.5245
  type: 'test'
  ...
# Subtest: 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
ok 106 - 拍题独立学习保存的几何图关系完整，SSE完成后重载 390
  ---
  duration_ms: 1277.271917
  type: 'test'
  ...
# Subtest: 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
ok 107 - 已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成
  ---
  duration_ms: 1948.224708
  type: 'test'
  ...
# Subtest: 读取失败不发地图请求，首次成功重试读取后才自动生成
ok 108 - 读取失败不发地图请求，首次成功重试读取后才自动生成
  ---
  duration_ms: 830.849375
  type: 'test'
  ...
# Subtest: 地图失败后保留显式重试，同步进度不循环自动发起
ok 109 - 地图失败后保留显式重试，同步进度不循环自动发起
  ---
  duration_ms: 880.132541
  type: 'test'
  ...
# Subtest: 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
ok 110 - 主动停止地图、重试和离开页面均不会接受旧流的迟到结果
  ---
  duration_ms: 742.802458
  type: 'test'
  ...
# Subtest: 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
ok 111 - 只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留
  ---
  duration_ms: 1208.495459
  type: 'test'
  ...
# Subtest: 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
ok 112 - 拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号
  ---
  duration_ms: 814.818209
  type: 'test'
  ...
# Subtest: 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
ok 113 - 拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项
  ---
  duration_ms: 902.711333
  type: 'test'
  ...
# Subtest: 登录失效清除持久化会话并取消地图，不接受旧账号流结果
ok 114 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 959.178292
  type: 'test'
  ...
# Subtest: 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
ok 115 - 拍题开放证明题显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1234.5155
  type: 'test'
  ...
# Subtest: 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
ok 116 - 拍题三上不规则题对话回退显式提交当前题，聊天不计答题且刷新可安全重试
  ---
  duration_ms: 1139.404292
  type: 'test'
  ...
# Subtest: 拍题开放题历史版本只读，不允许显式提交或完成
ok 117 - 拍题开放题历史版本只读，不允许显式提交或完成
  ---
  duration_ms: 741.361542
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 118 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1371.554041
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
ok 119 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 1382.680792
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 garden
ok 120 - 拍题操作区位置统一 1024 garden
  ---
  duration_ms: 1387.847792
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 garden
ok 121 - 拍题操作区位置统一 430 garden
  ---
  duration_ms: 1256.217375
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 garden
ok 122 - 拍题操作区位置统一 390 garden
  ---
  duration_ms: 1561.357333
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 garden
ok 123 - 拍题操作区位置统一 320 garden
  ---
  duration_ms: 1222.272209
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 smart-blue
ok 124 - 拍题操作区位置统一 1440 smart-blue
  ---
  duration_ms: 1481.245083
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1024 smart-blue
ok 125 - 拍题操作区位置统一 1024 smart-blue
  ---
  duration_ms: 1407.09525
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 430 smart-blue
ok 126 - 拍题操作区位置统一 430 smart-blue
  ---
  duration_ms: 1547.226416
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 390 smart-blue
ok 127 - 拍题操作区位置统一 390 smart-blue
  ---
  duration_ms: 1397.1385
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 320 smart-blue
ok 128 - 拍题操作区位置统一 320 smart-blue
  ---
  duration_ms: 1276.717417
  type: 'test'
  ...
# Subtest: 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
ok 129 - 拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁
  ---
  duration_ms: 1001.174292
  type: 'test'
  ...
# Subtest: pending source can be checked immediately and keeps original loading while teacher waits
ok 130 - pending source can be checked immediately and keeps original loading while teacher waits
  ---
  duration_ms: 2391.408
  type: 'test'
  ...
# Subtest: same revision reference refresh preserves checks and dirty text, a user save still clears checks
ok 131 - same revision reference refresh preserves checks and dirty text, a user save still clears checks
  ---
  duration_ms: 1978.040042
  type: 'test'
  ...
# Subtest: a same revision complete reference can be collected without a source edit
ok 132 - a same revision complete reference can be collected without a source edit
  ---
  duration_ms: 2067.275417
  type: 'test'
  ...
# Subtest: final learning after title edit accepts source-ready recheck and reuses answer-only work
ok 133 - final learning after title edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 899.327292
  type: 'test'
  ...
# Subtest: final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
ok 134 - final learning after userAnswer edit accepts source-ready recheck and reuses answer-only work
  ---
  duration_ms: 1095.969125
  type: 'test'
  ...
# Subtest: a delayed old batch poll is single-flight and cannot replace the newly selected batch
ok 135 - a delayed old batch poll is single-flight and cannot replace the newly selected batch
  ---
  duration_ms: 3150.2155
  type: 'test'
  ...
# Subtest: a final collection edit rechecks the complete source and lets the same collect action wait for its reference
ok 136 - a final collection edit rechecks the complete source and lets the same collect action wait for its reference
  ---
  duration_ms: 1123.589042
  type: 'test'
  ...
# Subtest: a cancelled navigation resumes current reference polling
ok 137 - a cancelled navigation resumes current reference polling
  ---
  duration_ms: 1893.412083
  type: 'test'
  ...
# Subtest: phone camera stays open when a pending reference poll returns and later completes
ok 138 - phone camera stays open when a pending reference poll returns and later completes
  ---
  duration_ms: 3016.088792
  type: 'test'
  ...
# Subtest: failed reference keeps unedited collection disabled but a source edit can use the original final action
ok 139 - failed reference keeps unedited collection disabled but a source edit can use the original final action
  ---
  duration_ms: 1852.13675
  type: 'test'
  ...
# Subtest: pending reference starts collection immediately and keeps original loading until it completes
ok 140 - pending reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3313.240959
  type: 'test'
  ...
# Subtest: running reference starts collection immediately and keeps original loading until it completes
ok 141 - running reference starts collection immediately and keeps original loading until it completes
  ---
  duration_ms: 3166.178084
  type: 'test'
  ...
# Subtest: pending collection reference failure reports zero saved and keeps the original question available
ok 142 - pending collection reference failure reports zero saved and keeps the original question available
  ---
  duration_ms: 1004.793709
  type: 'test'
  ...
# Subtest: cancelled, unsolvable and missing reference tasks keep unedited collection disabled
ok 143 - cancelled, unsolvable and missing reference tasks keep unedited collection disabled
  ---
  duration_ms: 5543.762458
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 garden
ok 144 - multiline rich question keeps reading order 320 garden
  ---
  duration_ms: 1613.110666
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 garden
ok 145 - multiline rich question keeps reading order 390 garden
  ---
  duration_ms: 1326.352041
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 garden
ok 146 - multiline rich question keeps reading order 430 garden
  ---
  duration_ms: 1515.924083
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 garden
ok 147 - multiline rich question keeps reading order 1024 garden
  ---
  duration_ms: 1106.778875
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 garden
ok 148 - multiline rich question keeps reading order 1440 garden
  ---
  duration_ms: 1235.52975
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 320 smart-blue
ok 149 - multiline rich question keeps reading order 320 smart-blue
  ---
  duration_ms: 1359.058208
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 390 smart-blue
ok 150 - multiline rich question keeps reading order 390 smart-blue
  ---
  duration_ms: 1455.877541
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 430 smart-blue
ok 151 - multiline rich question keeps reading order 430 smart-blue
  ---
  duration_ms: 1505.476125
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1024 smart-blue
ok 152 - multiline rich question keeps reading order 1024 smart-blue
  ---
  duration_ms: 1099.449917
  type: 'test'
  ...
# Subtest: multiline rich question keeps reading order 1440 smart-blue
ok 153 - multiline rich question keeps reading order 1440 smart-blue
  ---
  duration_ms: 1165.451875
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 garden
ok 154 - five independent choice questions keep their own option cards 320 garden
  ---
  duration_ms: 2801.445708
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 garden
ok 155 - five independent choice questions keep their own option cards 390 garden
  ---
  duration_ms: 2738.350542
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 garden
ok 156 - five independent choice questions keep their own option cards 430 garden
  ---
  duration_ms: 2842.951792
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 garden
ok 157 - five independent choice questions keep their own option cards 1024 garden
  ---
  duration_ms: 2703.647625
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 garden
ok 158 - five independent choice questions keep their own option cards 1440 garden
  ---
  duration_ms: 2705.580875
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 320 smart-blue
ok 159 - five independent choice questions keep their own option cards 320 smart-blue
  ---
  duration_ms: 2928.716042
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 390 smart-blue
ok 160 - five independent choice questions keep their own option cards 390 smart-blue
  ---
  duration_ms: 3107.800333
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 430 smart-blue
ok 161 - five independent choice questions keep their own option cards 430 smart-blue
  ---
  duration_ms: 2923.956958
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 smart-blue
ok 162 - five independent choice questions keep their own option cards 1024 smart-blue
  ---
  duration_ms: 2795.1755
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 smart-blue
ok 163 - five independent choice questions keep their own option cards 1440 smart-blue
  ---
  duration_ms: 2841.436667
  type: 'test'
  ...
# Subtest: new WrongBook capture enters manual collection before and after choosing a notebook
ok 164 - new WrongBook capture enters manual collection before and after choosing a notebook
  ---
  duration_ms: 1194.58525
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection selected
ok 165 - teacher photo-study keeps notebook through upload and collection selected
  ---
  duration_ms: 1731.050417
  type: 'test'
  ...
# Subtest: teacher photo-study keeps notebook through upload and collection unselected
ok 166 - teacher photo-study keeps notebook through upload and collection unselected
  ---
  duration_ms: 1511.171583
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification desktop
ok 167 - two-entry acquisition and explicit verification desktop
  ---
  duration_ms: 1901.836584
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification mobile
ok 168 - two-entry acquisition and explicit verification mobile
  ---
  duration_ms: 1969.496041
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-desktop
ok 169 - two-entry acquisition and explicit verification teacher-desktop
  ---
  duration_ms: 1852.572375
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification teacher-mobile
ok 170 - two-entry acquisition and explicit verification teacher-mobile
  ---
  duration_ms: 1486.82575
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-desktop
ok 171 - two-entry acquisition and explicit verification manual-desktop
  ---
  duration_ms: 1442.04325
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification manual-mobile
ok 172 - two-entry acquisition and explicit verification manual-mobile
  ---
  duration_ms: 1304.403083
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-desktop
ok 173 - two-entry acquisition and explicit verification single-desktop
  ---
  duration_ms: 1183.4725
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification single-mobile
ok 174 - two-entry acquisition and explicit verification single-mobile
  ---
  duration_ms: 1390.536708
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-desktop
ok 175 - two-entry acquisition and explicit verification incomplete-desktop
  ---
  duration_ms: 1438.2715
  type: 'test'
  ...
# Subtest: two-entry acquisition and explicit verification incomplete-mobile
ok 176 - two-entry acquisition and explicit verification incomplete-mobile
  ---
  duration_ms: 1531.37475
  type: 'test'
  ...
# Subtest: single uploaded question recognizes automatically and enters the independent learning route only after review
ok 177 - single uploaded question recognizes automatically and enters the independent learning route only after review
  ---
  duration_ms: 1374.06975
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session before collection
ok 178 - all upload sources restore the same learning session before collection
  ---
  duration_ms: 6784.100917
  type: 'test'
  ...
# Subtest: all upload sources restore the same learning session after collection
ok 179 - all upload sources restore the same learning session after collection
  ---
  duration_ms: 7082.8595
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 1 images
ok 180 - saved region crop layout desktop 1 images
  ---
  duration_ms: 1094.303333
  type: 'test'
  ...
# Subtest: saved region crop layout desktop 3 images
ok 181 - saved region crop layout desktop 3 images
  ---
  duration_ms: 1150.161958
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 1 images
ok 182 - saved region crop layout mobile 1 images
  ---
  duration_ms: 1626.981333
  type: 'test'
  ...
# Subtest: saved region crop layout mobile 3 images
ok 183 - saved region crop layout mobile 3 images
  ---
  duration_ms: 1420.68375
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 1440
ok 184 - synthetic geometry source survives recognition, editing and original study 1440
  ---
  duration_ms: 1178.511708
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390
ok 185 - synthetic geometry source survives recognition, editing and original study 390
  ---
  duration_ms: 1145.396666
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 1440
ok 186 - synthetic chart source survives recognition, editing and original study 1440
  ---
  duration_ms: 884.474375
  type: 'test'
  ...
# Subtest: synthetic chart source survives recognition, editing and original study 390
ok 187 - synthetic chart source survives recognition, editing and original study 390
  ---
  duration_ms: 1477.10075
  type: 'test'
  ...
# Subtest: synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
ok 188 - synthetic geometry source survives recognition, editing and original study 390 missing essential diagram
  ---
  duration_ms: 717.066583
  type: 'test'
  ...
# Subtest: simple photo review teacher 320x700
ok 189 - simple photo review teacher 320x700
  ---
  duration_ms: 957.226208
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844
ok 190 - simple photo review teacher 390x844
  ---
  duration_ms: 1089.631875
  type: 'test'
  ...
# Subtest: simple photo review teacher 667x375
ok 191 - simple photo review teacher 667x375
  ---
  duration_ms: 926.17525
  type: 'test'
  ...
# Subtest: simple photo review teacher 1440x900
ok 192 - simple photo review teacher 1440x900
  ---
  duration_ms: 882.534708
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing material remains blocked
ok 193 - simple photo review teacher 390x844 missing material remains blocked
  ---
  duration_ms: 943.852917
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 missing model evidence remains blocked
ok 194 - simple photo review teacher 390x844 missing model evidence remains blocked
  ---
  duration_ms: 729.249958
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
ok 195 - simple photo review teacher 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 811.480708
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
ok 196 - simple photo review teacher 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 882.865125
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
ok 197 - simple photo review teacher 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 981.901167
  type: 'test'
  ...
# Subtest: simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
ok 198 - simple photo review teacher 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 904.602583
  type: 'test'
  ...
# Subtest: simple photo review collect 320x700
ok 199 - simple photo review collect 320x700
  ---
  duration_ms: 893.880584
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844
ok 200 - simple photo review collect 390x844
  ---
  duration_ms: 1118.621667
  type: 'test'
  ...
# Subtest: simple photo review collect 667x375
ok 201 - simple photo review collect 667x375
  ---
  duration_ms: 833.654292
  type: 'test'
  ...
# Subtest: simple photo review collect 1440x900
ok 202 - simple photo review collect 1440x900
  ---
  duration_ms: 963.07025
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing material remains blocked
ok 203 - simple photo review collect 390x844 missing material remains blocked
  ---
  duration_ms: 849.386792
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 missing model evidence remains blocked
ok 204 - simple photo review collect 390x844 missing model evidence remains blocked
  ---
  duration_ms: 896.313625
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck changed cannot infer confirmation
ok 205 - simple photo review collect 390x844 edited recheck changed cannot infer confirmation
  ---
  duration_ms: 799.745166
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
ok 206 - simple photo review collect 390x844 edited recheck incomplete cannot infer confirmation
  ---
  duration_ms: 816.24875
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck failed cannot infer confirmation
ok 207 - simple photo review collect 390x844 edited recheck failed cannot infer confirmation
  ---
  duration_ms: 1051.202042
  type: 'test'
  ...
# Subtest: simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
ok 208 - simple photo review collect 390x844 edited recheck rejected cannot infer confirmation
  ---
  duration_ms: 909.582959
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions complete
ok 209 - one final collection action saves every dirty text before rechecking selected questions complete
  ---
  duration_ms: 998.957084
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-incomplete
ok 210 - one final collection action saves every dirty text before rechecking selected questions second-incomplete
  ---
  duration_ms: 1063.303417
  type: 'test'
  ...
# Subtest: one final collection action saves every dirty text before rechecking selected questions second-unselected
ok 211 - one final collection action saves every dirty text before rechecking selected questions second-unselected
  ---
  duration_ms: 1205.231625
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 320 selected
ok 212 - compact collection keeps notebook and durable receipt 320 selected
  ---
  duration_ms: 1418.118291
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 selected
ok 213 - compact collection keeps notebook and durable receipt 390 selected
  ---
  duration_ms: 1651.460459
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 430 selected
ok 214 - compact collection keeps notebook and durable receipt 430 selected
  ---
  duration_ms: 1316.257083
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1024 selected
ok 215 - compact collection keeps notebook and durable receipt 1024 selected
  ---
  duration_ms: 1497.9605
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 1440 selected
ok 216 - compact collection keeps notebook and durable receipt 1440 selected
  ---
  duration_ms: 1157.944792
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 partial
ok 217 - compact collection keeps notebook and durable receipt 390 partial
  ---
  duration_ms: 1094.622125
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 all
ok 218 - compact collection keeps notebook and durable receipt 390 all
  ---
  duration_ms: 1006.266167
  type: 'test'
  ...
# Subtest: compact collection keeps notebook and durable receipt 390 read-failed
ok 219 - compact collection keeps notebook and durable receipt 390 read-failed
  ---
  duration_ms: 1433.308208
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1440x600
ok 220 - multi-question review scroll reaches editing and collection 1440x600
  ---
  duration_ms: 2401.514
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768
ok 221 - multi-question review scroll reaches editing and collection 1024x768
  ---
  duration_ms: 2186.114625
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 320x700
ok 222 - multi-question review scroll reaches editing and collection 320x700
  ---
  duration_ms: 1833.681167
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844
ok 223 - multi-question review scroll reaches editing and collection 390x844
  ---
  duration_ms: 2198.767708
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 430x844
ok 224 - multi-question review scroll reaches editing and collection 430x844
  ---
  duration_ms: 1672.541584
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 667x375
ok 225 - multi-question review scroll reaches editing and collection 667x375
  ---
  duration_ms: 2242.298542
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 390x844 smart-blue
ok 226 - multi-question review scroll reaches editing and collection 390x844 smart-blue
  ---
  duration_ms: 2163.939458
  type: 'test'
  ...
# Subtest: multi-question review scroll reaches editing and collection 1024x768 smart-blue
ok 227 - multi-question review scroll reaches editing and collection 1024x768 smart-blue
  ---
  duration_ms: 2220.849208
  type: 'test'
  ...
# Subtest: photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
ok 228 - photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt
  ---
  duration_ms: 1308.700208
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 229 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1294.555875
  type: 'test'
  ...
# Subtest: photo wait state: delayed recognition describes the active question as recognizing
ok 230 - photo wait state: delayed recognition describes the active question as recognizing
  ---
  duration_ms: 941.227833
  type: 'test'
  ...
# Subtest: photo wait state: recognition success followed by batch-read failure retries only the canonical read
ok 231 - photo wait state: recognition success followed by batch-read failure retries only the canonical read
  ---
  duration_ms: 1089.809792
  type: 'test'
  ...
# Subtest: photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
ok 232 - photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails
  ---
  duration_ms: 931.086333
  type: 'test'
  ...
# Subtest: pointing at a user-edited question preserves recognition provenance
ok 233 - pointing at a user-edited question preserves recognition provenance
  ---
  duration_ms: 939.927625
  type: 'test'
  ...
# Subtest: final collection verification retries the original unknown receipt
ok 234 - final collection verification retries the original unknown receipt
  ---
  duration_ms: 1137.301667
  type: 'test'
  ...
# Subtest: final collection verification reloads a changed version before creating a new receipt
ok 235 - final collection verification reloads a changed version before creating a new receipt
  ---
  duration_ms: 915.369875
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
ok 236 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 4770.350416
  type: 'test'
  ...
# Subtest: 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
ok 237 - 同名数学学科聚合新旧题，个人数学本独立筛选，刷新不写归属
  ---
  duration_ms: 1716.407791
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 238 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 19964.73975
  type: 'test'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
ok 239 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 17223.241416
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 240 - 英语原题 390/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 947.819334
  type: 'test'
  ...
# Subtest: 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 241 - 英语原题 390/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 787.822
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 242 - 英语原题 390/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 966.053875
  type: 'test'
  ...
# Subtest: 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 243 - 英语原题 390/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 803.856417
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
ok 244 - 英语原题 1440/结构化/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 879.505542
  type: 'test'
  ...
# Subtest: 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
ok 245 - 英语原题 1440/结构化/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 737.566042
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
ok 246 - 英语原题 1440/旧开放题/are 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 890.541834
  type: 'test'
  ...
# Subtest: 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
ok 247 - 英语原题 1440/旧开放题/is 作答与讨论隔离、503刷新原请求重试
  ---
  duration_ms: 1065.288917
  type: 'test'
  ...
# Subtest: 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 248 - 自然对话开放题新作答，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1311.262417
  type: 'test'
  ...
# Subtest: 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
ok 249 - 自然对话开放题升级恢复旧待提交请求，失败后保留题卡和独立讨论草稿，刷新同身份重试
  ---
  duration_ms: 1766.473875
  type: 'test'
  ...
# Subtest: 拍题旧开放题拒绝纯空白，保留非空答案原字节
ok 250 - 拍题旧开放题拒绝纯空白，保留非空答案原字节
  ---
  duration_ms: 1109.136375
  type: 'test'
  ...
# Subtest: photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 251 - photo garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 14732.605125
  type: 'test'
  ...
# Subtest: photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 252 - photo smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15109.071375
  type: 'test'
  ...
# Subtest: natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 253 - natural garden 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15661.510583
  type: 'test'
  ...
# Subtest: natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
ok 254 - natural smart-blue 完成失败不庆祝，成功后两秒烟花与鼓励随返回保留，重入不重复
  ---
  duration_ms: 15596.173417
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
ok 255 - prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries
  ---
  duration_ms: 1242.370209
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
ok 256 - 拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题
  ---
  duration_ms: 1860.991792
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
ok 257 - 拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件
  ---
  duration_ms: 939.802666
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Subtest: missing prepared attachment blocks text fallback until explicit discard
ok 258 - missing prepared attachment blocks text fallback until explicit discard
  ---
  duration_ms: 1310.298417
  type: 'test'
  ...
# Subtest: 错题教练去除折行改写的旧题，保留提示且可作答
ok 259 - 错题教练去除折行改写的旧题，保留提示且可作答
  ---
  duration_ms: 831.575875
  type: 'test'
  ...
# Subtest: 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
ok 260 - 错题本 single_choice 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 970.389042
  type: 'test'
  ...
# Subtest: 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
ok 261 - 错题本 fill_blank 题卡可操作，草稿与提交结果刷新不丢失
  ---
  duration_ms: 911.067125
  type: 'test'
  ...
# Subtest: 错题本的带图变式同时显示平行四边形图示和可作答题卡
ok 262 - 错题本的带图变式同时显示平行四边形图示和可作答题卡
  ---
  duration_ms: 657.051083
  type: 'test'
  ...
# Subtest: 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
ok 263 - 完整解答题保留正文与题图，通过独立作答区提交并刷新恢复
  ---
  duration_ms: 1070.671417
  type: 'test'
  ...
# Subtest: 证明步骤分段加粗，桌面与手机均自然换行
ok 264 - 证明步骤分段加粗，桌面与手机均自然换行
  ---
  duration_ms: 644.720166
  type: 'test'
  ...
# Subtest: 损坏的题卡不会泄露协议或阻断继续对话
ok 265 - 损坏的题卡不会泄露协议或阻断继续对话
  ---
  duration_ms: 1008.377
  type: 'test'
  ...
# Subtest: 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
ok 266 - 题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮
  ---
  duration_ms: 699.883417
  type: 'test'
  ...
# Subtest: 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
ok 267 - 学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关
  ---
  duration_ms: 1004.224458
  type: 'test'
  ...
# Subtest: 错题学习地图显示保存的标准几何示意图
ok 268 - 错题学习地图显示保存的标准几何示意图
  ---
  duration_ms: 662.427292
  type: 'test'
  ...
# Subtest: 历史纯文字学习地图可补绘标准几何示意图
ok 269 - 历史纯文字学习地图可补绘标准几何示意图
  ---
  duration_ms: 577.651542
  type: 'test'
  ...
# Subtest: 代数题不显示不可用的补绘入口
ok 270 - 代数题不显示不可用的补绘入口
  ---
  duration_ms: 828.295875
  type: 'test'
  ...
# Subtest: 只有对话讲解的几何题不显示不可用的补绘入口
ok 271 - 只有对话讲解的几何题不显示不可用的补绘入口
  ---
  duration_ms: 779.442083
  type: 'test'
  ...
# Subtest: 空白地图的几何题不显示不可用的补绘入口
ok 272 - 空白地图的几何题不显示不可用的补绘入口
  ---
  duration_ms: 575.462417
  type: 'test'
  ...
# Subtest: 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
ok 273 - 三步保留右侧下一步与完成动作，操作区紧凑且桌面手机不溢出
  ---
  duration_ms: 936.390416
  type: 'test'
  ...
# Subtest: 进入费曼主动开场，原讲解与未发送草稿仍可恢复
ok 274 - 进入费曼主动开场，原讲解与未发送草稿仍可恢复
  ---
  duration_ms: 970.875292
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题
ok 275 - 首次进入变式直接出题
  ---
  duration_ms: 993.388584
  type: 'test'
  ...
# Subtest: 首次进入变式直接出题，失败请求历史不能阻断
ok 276 - 首次进入变式直接出题，失败请求历史不能阻断
  ---
  duration_ms: 829.692
  type: 'test'
  ...
# Subtest: 返回已有变式不重复出题，再练一道沿用换题且保留旧题
ok 277 - 返回已有变式不重复出题，再练一道沿用换题且保留旧题
  ---
  duration_ms: 1037.90575
  type: 'test'
  ...
# Subtest: 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
ok 278 - 完成本题保存失败留在当前页，刷新重试保持身份并返回错题本
  ---
  duration_ms: 1190.961833
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 279 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1509.2735
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 280 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1764.408167
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 281 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1646.744959
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 282 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1691.548625
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 283 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1476.446084
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 284 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1606.325125
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 285 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3739.742042
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 286 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1265.897834
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 287 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1354.042792
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与空输入框，刷新可重试
ok 288 - 题卡提交接收前断网保留答案与空输入框，刷新可重试
  ---
  duration_ms: 880.29625
  type: 'test'
  ...
# Subtest: 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
ok 289 - 题卡提交接收前断网保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 884.263084
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与空输入框，刷新可重试
ok 290 - 题卡提交接收后中断保留答案与空输入框，刷新可重试
  ---
  duration_ms: 842.460333
  type: 'test'
  ...
# Subtest: 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
ok 291 - 题卡提交接收后中断保留答案与原文字草稿，刷新可重试
  ---
  duration_ms: 952.890583
  type: 'test'
  ...
# Subtest: 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
ok 292 - 待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答
  ---
  duration_ms: 856.391041
  type: 'test'
  ...
# Subtest: 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
ok 293 - 错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约
  ---
  duration_ms: 1771.582208
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 294 - 复合题卡 multiple_choice 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1254.615625
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 295 - 复合题卡 multiple_choice 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1094.295541
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 296 - 复合题卡 true_false 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1004.799458
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 297 - 复合题卡 true_false 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1091.266041
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
ok 298 - 复合题卡 fill_blank 接收前断网保留空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1156.460667
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
ok 299 - 复合题卡 fill_blank 接收前断网保留非空聊天草稿和理由，刷新同请求重试
  ---
  duration_ms: 1114.759667
  type: 'test'
  ...
# Subtest: 错题题卡提交不上传或清除聊天待发送图片
ok 300 - 错题题卡提交不上传或清除聊天待发送图片
  ---
  duration_ms: 952.4
  type: 'test'
  ...
# Subtest: 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
ok 301 - 复合题卡 multiple_choice 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 908.544
  type: 'test'
  ...
# Subtest: 复合题卡 true_false 已有pending刷新不反填聊天草稿
ok 302 - 复合题卡 true_false 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 961.819875
  type: 'test'
  ...
# Subtest: 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
ok 303 - 复合题卡 fill_blank 已有pending刷新不反填聊天草稿
  ---
  duration_ms: 942.536792
  type: 'test'
  ...
# Subtest: 题卡接收后中断重试不改变原请求的聊天图片语义
ok 304 - 题卡接收后中断重试不改变原请求的聊天图片语义
  ---
  duration_ms: 931.495959
  type: 'test'
  ...
# Subtest: 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
ok 305 - 旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露
  ---
  duration_ms: 890.671667
  type: 'test'
  ...
# Subtest: 快捷提示断网时保留原有文字重试方式
ok 306 - 快捷提示断网时保留原有文字重试方式
  ---
  duration_ms: 708.81675
  type: 'test'
  ...
# Subtest: 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
ok 307 - 拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求
  ---
  duration_ms: 835.88175
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 308 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1459.213375
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 309 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1547.315
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 310 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1530.585
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 311 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1556.471541
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 312 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1450.625791
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 313 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1588.267542
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 314 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3692.604667
  type: 'test'
  ...
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 315 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 6553.460959
  type: 'test'
  ...
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 316 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1109.207208
  type: 'test'
  ...
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 317 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2179.431417
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 318 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 7950.832917
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 319 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1615.9535
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 320 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1057.889208
  type: 'test'
  ...
# Subtest: 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
ok 321 - 拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见
  ---
  duration_ms: 854.843792
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 322 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 595.887334
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: 错题本录入进入整页拍题路径并保留上下文
ok 323 - 错题本录入进入整页拍题路径并保留上下文
  ---
  duration_ms: 2164.720709
  type: 'test'
  ...
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 324 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 22152.457416
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 325 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 1863.755958
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 326 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1292.407542
  type: 'test'
  ...
# Subtest: 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
ok 327 - 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
  ---
  duration_ms: 1500.997417
  type: 'test'
  ...
# Subtest: 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
ok 328 - 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
  ---
  duration_ms: 5024.701166
  type: 'test'
  ...
1..328
# tests 328
# suites 0
# pass 328
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 355368.395958

```


## 真实 HTTP/PostgreSQL 原始日志

```text
TAP version 13
# [Nest] 54248  - 10/29/2026, 12:59:24 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 21147.7125
  type: 'test'
  ...
# single-fast real HTTP/PostgreSQL 390px garden: one persisted V2 candidate, source/card read back, no auto collection
# single-fast real HTTP/PostgreSQL 1440px smart-blue: one persisted V2 candidate, source/card read back, no auto collection
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"3c0cb02a-b1f1-4b25-a175-fb3af2ab23a7","targetNotebookId":4,"result":[{"candidateId":"4a1d5e51-4885-44ca-8587-8b8e20754c19","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"e8a64695-987a-4cec-9697-59e1ee76a6c0","targetNotebookId":5,"result":[{"candidateId":"63a7bedf-a2cb-48f2-b492-08bc3c2e9541","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"984f0218-0cb0-4063-8352-75348891d258","targetNotebookId":5,"result":[{"candidateId":"e69529e3-b4a3-43e6-aeb5-c173a808ce84","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"36268b9a-7754-4af9-b12b-48ea4c981db6","targetNotebookId":5,"result":[{"candidateId":"1b2ced6c-20a4-44e0-89e0-9680ddd76fc9","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"7f4cf281-81b2-4b57-a6e7-66a86156529c","targetNotebookId":4,"result":[{"candidateId":"ddaa32b1-b7e2-4044-a350-671d71f9c0ad","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"44b998f9-b4c3-4f66-b130-cfad2e7d7daa","targetNotebookId":5,"result":[{"candidateId":"a2f80825-be22-4aae-9742-74fac4d337fa","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 32697.384167

```
