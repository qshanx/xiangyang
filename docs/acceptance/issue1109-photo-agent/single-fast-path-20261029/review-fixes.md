# 独立审核后修复与定向验证

完整审核基线 6c2b7ba99568b0b85e71a8d3d87608de67c022c0；修复明确409、控件规范及相机/重置证据。当前10/10场景通过，0失败/跳过；实际相机为canvas摄像头流，非物理手机真机。普通按钮已使用Element Plus，五宽最新截图及实际浏览器动作保留。

旧409失败运行的三个生产源码指纹逐一与基线提交核对一致，构建PhotoStudy资源指纹同时保存；相同新增目标断言修复后通过。历史结束采集丢回执旧运行缺版本指纹，仍不宣称其完整旧版对照通过。

## 409旧版指纹

```text
{
  "baseCommit": "6c2b7ba99568b0b85e71a8d3d87608de67c022c0",
  "productionSources": {
    "frontend/src/views/student/PhotoStudy.vue": "3798c26675988daeb4398b8bfb03dc45fd8ad6b49af577c845195125d744e586",
    "frontend/src/components/photo-study/PhotoSingleCrop.vue": "737810f3e0f0d5ac9fb49aab3bb5f99406769ca64e8fdd960d5ea83d9eebab8b",
    "frontend/src/components/photo-study/PhotoCamera.vue": "28fadb59ea876ec5a7ff6c4fb6e59ababbabda95badf3632f70ba36b3ed92add"
  },
  "testSha256": "4010cab2f28b55a6aa6726f823b0e815fe3438d594b9cd644149bd1c44a5272a",
  "servedPhotoAssets": {}
}
```


## 409旧版目标断言失败

```text
TAP version 13
# Subtest: single crop overlaps upload and preserves V2 source-first 430px conflict
not ok 1 - single crop overlaps upload and preserves V2 source-first 430px conflict
  ---
  duration_ms: 1652.553208
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/photo-region-selection.browser.integration.spec.mjs:140:282'
  failureType: 'testCodeFailure'
  error: |-
    a definite conflict reads the current batch and offers a fresh confirmation
    
    false !== true
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/photo-region-selection.browser.integration.spec.mjs:251:11)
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
# duration_ms 1744.987583

```


## 修复后十场景原始结果

```text
TAP version 13
# Subtest: single crop overlaps upload and preserves V2 source-first 320px normal
ok 1 - single crop overlaps upload and preserves V2 source-first 320px normal
  ---
  duration_ms: 1920.807875
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px normal
ok 2 - single crop overlaps upload and preserves V2 source-first 390px normal
  ---
  duration_ms: 1158.723917
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 430px normal
ok 3 - single crop overlaps upload and preserves V2 source-first 430px normal
  ---
  duration_ms: 1146.245833
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1024px normal
ok 4 - single crop overlaps upload and preserves V2 source-first 1024px normal
  ---
  duration_ms: 1197.810542
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px normal
ok 5 - single crop overlaps upload and preserves V2 source-first 1440px normal
  ---
  duration_ms: 1094.576
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
ok 6 - single crop overlaps upload and preserves V2 source-first 1440px acquisition-loss
  ---
  duration_ms: 1100.297958
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 320px cancel
ok 7 - single crop overlaps upload and preserves V2 source-first 320px cancel
  ---
  duration_ms: 779.127875
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px identity
ok 8 - single crop overlaps upload and preserves V2 source-first 390px identity
  ---
  duration_ms: 942.113542
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 430px conflict
ok 9 - single crop overlaps upload and preserves V2 source-first 430px conflict
  ---
  duration_ms: 1157.56125
  type: 'test'
  ...
# Subtest: single crop overlaps upload and preserves V2 source-first 390px camera
ok 10 - single crop overlaps upload and preserves V2 source-first 390px camera
  ---
  duration_ms: 998.273125
  type: 'test'
  ...
1..10
# tests 10
# suites 0
# pass 10
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11598.45

```
