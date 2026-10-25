# #1074 浏览器整组计时截断与执行预算修复

关联 #1074；Spec AC-09。本次da5a默认部分CI确实失败，不能推送/发布。后端691秒、配置88秒、前端653秒及构建通过，但35文件浏览器串行组到具名ok422后被18分钟全组watchdog截断。ETIMEDOUT、最终计数null均保留，未把局部用例当整组成功。

仅把该组的有界外层预算调为30分钟，以让当前35文件串行组完成；保留其他suite720000ms、显式timeout、每项超时、串行、清单、0失败/跳过/取消/todo要求。不是阿磊对30分钟数值的单独确认，而是在本轮持续修复授权内基于实际失败调整执行参数。没有跳过或删除业务用例。原18规则历史不抹去。先同一计时合同旧值1080000≠1800000失败，再修改唯一默认值，13/13零跳过，含真实子进程证明单项超时仍不能被组预算放行。

本页仅证明故障及计时契约；新预算的完整默认CI/浏览器组尚待重跑，不能据合同单测声称业务通过。

```json
{
  "testedCommit": "da5a5bd5",
  "priorDefaultGroupBudgetMs": 1080000,
  "finalDefaultGroupBudgetMs": 1800000,
  "testFileCount": 35,
  "highestCompletedNamedOk": 422,
  "visibleNotOk": [],
  "completeSuitePassed": false,
  "priorBrowserLogSha256": "4332664ba95ec6198ec0558ae52245250210c1145391b25cca1a252a6d48d2f6",
  "fileListSha256": "6120b42b4be30fb373ba5ba31e433e3f2b6f19827cef2948c3c661bbf4e56cb9",
  "currentSourceSha256": {
    "scripts/run-core-learning-tests.mjs": "9726653c2fea3e90b305bce4820291c47b16732038c8723c5dffd25d51e1b81b",
    "scripts/test/core-learning-runner.spec.mjs": "955fe5a9fdfc701532ccf2f50782196d0d52ebeb16ed2e1838b5ba546806875f"
  }
}
```

## prior actual browser report

```json
{
  "name": "browser",
  "status": 1,
  "signal": null,
  "error": "spawnSync /Users/daoer/.hermes/node/bin/node ETIMEDOUT",
  "tests": null,
  "passed": null,
  "failed": null,
  "skipped": null,
  "cancelled": null,
  "todo": null,
  "success": false
}
```

## actual incomplete browser log tail

```text
ok 417 - 手机新建本保留失败输入，刷新后按本查看，点题先详情再学习
  ---
  duration_ms: 3216.303
  type: 'test'
  ...
# Subtest: 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
ok 418 - 错题本学习地图和教练英文一键朗读，中文/未完成回复无按钮，切阶段停止
  ---
  duration_ms: 1368.732125
  type: 'test'
  ...
# Subtest: 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
ok 419 - 列表选题在手机和电脑加入已有或新建本，失败保留选择且不改学科和原答
  ---
  duration_ms: 24108.617291
  type: 'test'
  ...
# Subtest: 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
ok 420 - 单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习
  ---
  duration_ms: 1715.36
  type: 'test'
  ...
# Subtest: 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
ok 421 - 收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类
  ---
  duration_ms: 1270.944875
  type: 'test'
  ...
# Subtest: 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
ok 422 - 无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页
  ---
  duration_ms: 1349.600459
  type: 'test'
  ...
```

## prior actual stage summary

```text
PASS repository-safety (16s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (1s)
PASS prisma (3s)
PASS photo-study-migration (51s)
PASS backend (691s)
PASS test-center-postgres (8s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (16s)
PASS install-backend (0s)
PASS configuration (88s)
PASS install-frontend (0s)
PASS frontend (653s)
PASS frontend-build (15s)
FAIL browser (1083s)
```

## browser-budget-30-red.log

```text
TAP version 13
# Subtest: browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
not ok 1 - browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 3.2725
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/scripts/test/core-learning-runner.spec.mjs:10:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected

      [
    +   1080000,
    -   1800000,
        720000,
        720000,
        720000,
        123
      ]

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0: 1800000
    1: 720000
    2: 720000
    3: 720000
    4: 123
  actual:
    0: 1080000
    1: 720000
    2: 720000
    3: 720000
    4: 123
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/scripts/test/core-learning-runner.spec.mjs:21:12)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.start (node:internal/test_runner/test:944:17)
    startSubtestAfterBootstrap (node:internal/test_runner/harness:296:17)
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 2 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 897.595792
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 3 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.462417
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 4 - a child that exits without TAP cannot report success
  ---
  duration_ms: 63.333584
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 5 - strict core gate: passing behavior
  ---
  duration_ms: 125.663958
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 6 - strict core gate: broken behavior
  ---
  duration_ms: 125.953292
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 7 - strict core gate: skipped environment
  ---
  duration_ms: 129.014
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 8 - strict core gate: empty suite
  ---
  duration_ms: 118.475458
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 9 - strict core gate: syntax error
  ---
  duration_ms: 114.920542
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 10 - strict core gate: exit without TAP
  ---
  duration_ms: 123.783
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 11 - strict core gate: todo
  ---
  duration_ms: 134.865291
  type: 'test'
  ...
# Subtest: parent and whole frontend discover browser cases while standalone environments stay excluded
ok 12 - parent and whole frontend discover browser cases while standalone environments stay excluded
  ---
  duration_ms: 986.027958
  type: 'test'
  ...
# Subtest: focused browser groups run their union with protected and newly discovered cases
ok 13 - focused browser groups run their union with protected and newly discovered cases
  ---
  duration_ms: 2376.378708
  type: 'test'
  ...
1..13
# tests 13
# suites 0
# pass 12
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5263.83275
```

## browser-budget-30-green.log

```text
TAP version 13
# Subtest: browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
ok 1 - browser has a 30-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 2.015125
  type: 'test'
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 2 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 855.704125
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 3 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.443666
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 4 - a child that exits without TAP cannot report success
  ---
  duration_ms: 65.161625
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 5 - strict core gate: passing behavior
  ---
  duration_ms: 112.678042
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 6 - strict core gate: broken behavior
  ---
  duration_ms: 94.129667
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 7 - strict core gate: skipped environment
  ---
  duration_ms: 105.456
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 8 - strict core gate: empty suite
  ---
  duration_ms: 104.3735
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 9 - strict core gate: syntax error
  ---
  duration_ms: 100.499958
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 10 - strict core gate: exit without TAP
  ---
  duration_ms: 89.493916
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 11 - strict core gate: todo
  ---
  duration_ms: 92.626584
  type: 'test'
  ...
# Subtest: parent and whole frontend discover browser cases while standalone environments stay excluded
ok 12 - parent and whole frontend discover browser cases while standalone environments stay excluded
  ---
  duration_ms: 821.734833
  type: 'test'
  ...
# Subtest: focused browser groups run their union with protected and newly discovered cases
ok 13 - focused browser groups run their union with protected and newly discovered cases
  ---
  duration_ms: 1886.664209
  type: 'test'
  ...
1..13
# tests 13
# suites 0
# pass 13
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4406.820208
```
