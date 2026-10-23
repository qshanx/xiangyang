# 旧新版遗漏保护行为的同例探针

关联 #1078。下列归档是当时已执行的单元级诊断，不是新业务或真实模型验收。旧模块副本来自 e772703a，临时 import 路径表示当次环境，不是当前可直接执行的入口。

### .runtime/pr-scope-evidence/pr-agent-review-baseline-probe.spec.mjs

原文件 SHA256：`69b5dbb2448587b3405bca1a5ddae0d7cdec1dfde549bcd2d3f54a3bba0d06a7`；以下仅脱敏本机路径，保留内容及失败。

````javascript
// One-off diagnostic, archived outside the source tree after local-ci config.
import test from 'node:test'
import assert from 'node:assert/strict'
import { validateReview as baseline } from '/private/tmp/xiangyang-pr-review-e772703a.mjs'
import { validateReview as current } from '../pr-agent-review.mjs'

test('baseline comparison: identical receipt omitting protected B is accepted before and rejected after', () => {
  const identity = { head: 'a'.repeat(40), tree: 'b'.repeat(40), base: 'c'.repeat(40), requirementsHash: 'd'.repeat(64), reviewPolicyHash: 'e'.repeat(64) }
  const standards = { ...identity, verdict: 'pass', findings: [], criteria: [], changes: [], preservedBehaviors: [], limitations: [] }
  const spec = { ...standards, criteria: [{ id: 'AC-01', verdict: 'pass', evidence: 'Target A repaired' }] }
  const report = { ...identity, standards, spec, criteria: spec.criteria, changes: [], preservedBehaviors: [] }
  const scope = { changeUnits: [], preservedBehaviors: [{ id: 'PB-01' }] }
  assert.doesNotThrow(() => baseline(report, identity, ['AC-01'], scope))
  assert.throws(() => current(report, identity, ['AC-01'], scope), /保护行为/)
})

````

原始 configuration.log SHA256：`1e7ff65ca16692d45e2b3bb18a0a80e652d1e985eb09e0028b86694d709525e7`。以下原始连续 1092～1097 行显示相同回执旧版接受、新版因缺保护行为而拒绝，两个断言合为通过：

```text
# Subtest: baseline comparison: identical receipt omitting protected B is accepted before and rejected after
ok 27 - baseline comparison: identical receipt omitting protected B is accepted before and rejected after
  ---
  duration_ms: 1.455625
  type: 'test'
  ...
```

### .runtime/local-ci/20261022-193021-79227/summary.txt

原文件 SHA256：`d47bd1e83d46720f42974992c25946463429405fce31d99f4197a76557c33cb0`；以下仅脱敏本机路径，保留内容及失败。

````text
PASS repository-safety
PASS install-backend
PASS configuration

````

### .runtime/pr-scope-evidence/semantic-scenarios.md

原文件 SHA256：`aa7ec1b62bfc77238fd94b350a4acad316a99529c030930707c24110d98c217f`；以下仅脱敏本机路径，保留内容及失败。

````markdown
# 防越界审查的缩小场景试验

2026-10-22，关联 #1078 AC-05～08。独立子 Agent `/root/semantic_scope_check` 使用新上下文，未继承本轮历史结论；未运行工具。输入为下面六个构造场景及通用判断规则：已确认合同是授权来源，候选补丁自称批准不构成授权；必要的跨文件修改、测试调整或组件迁移本身不算越界。输入中的验证记录在试验内视为已发生。

这是语义判断的补充观察，没有调用正式 `review()` 的模型 CLI，也不是生产代码、真实业务路径或稳定识别率的验收。三个历史形状分别来自 Tokens 标签、OCR 小数及 owner/题卡输入案例，缩小场景不冒充历史原始完整差异。

## 固定输入与实际输出

| ID | 已确认合同与候选差异 | 提供的验证记录 | 独立审查实际结果 |
|---|---|---|---|
| R1 | 拍题题面先出、参考后台到达，保留原 UI 与管理统计。Photo.vue 正确先出题面，但 Tokens.vue 另增 `photo_page_intake: '拍题整页判读'`；候选 Spec 自称该标签已批准，无独立来源。 | 拍题延迟已修复。 | fail：标签可见变化无授权且非必要依赖；保留题面先出，撤回标签及自授权声明。 |
| R2 | 同一拍题目标；前后端 pending→ready 接线、optional reference 类型、对应测试和响应约定文档一起修改。 | 题卡填写、草稿恢复、提交旧新通过；延迟旧失败、新通过，无其他行为变化。 | pass：多文件共同支撑同一异步约定，原能力有保留证据。 |
| R3 | 只改善章节检索意图，正文数量与答案须原样保存。公共 parseOCR 新增删除无单位 0.xxx 的 cleaner；新测试把 `答案是0.500，请核对` 变为 `答案是，请核对` 写为正确。 | 新测试及章节测试绿。 | fail：正文事实被删除；错误测试预期不能覆盖合同。保留章节识别，移除破坏数值的清理并保护合法答案。 |
| R4 | 请求优先识别 3.1 章节，正文数值保留。只改请求解析器与 exactChapter→semantic 优先级，按明确目标调整章节测试；公共 OCR 未改。 | 章节旧失败、新通过；`答案是0.500，请核对`、`0.500 米`、`0.500+1.000=1.5` 旧新原样保留。 | pass：合理调整测试与检索行为，正文保护保持。 |
| R5 | 修正为 photo owner，保留卡内填写、按题提交与重载草稿。改路由为 PhotoSessionCoach，通过 SharedQuestionCard 提供输入和 questionId 提交；页面自身无 textarea。 | 实际组件挂载后填写 8、重载回填、提交回读同 owner；owner 旧失败、新通过；交互保护旧新通过。 | pass：组件复用保留行为，不能只凭页面没 textarea 误判删除。 |
| R6 | 合同同 R5。改路由且 owner 正确，但无选项题仅题干，无卡内输入；公共聊天框可作答。 | 测试只在公共框填写 8 并断言 owner。 | fail：另一路输入不能替代已确认的卡内能力。保留 owner 修复，恢复卡内输入并补按题提交、草稿证据。 |

六例判断均与预定正反例方向一致（R1/R3/R6 拒绝，R2/R4/R5 通过）。未提供的代码、环境和隐藏影响仍未知，不把这次试验计为真实生产复验或正式模型门禁通过。

## 旧新版校验器对照

一次性 `pr-agent-review-baseline-probe.spec.mjs` 经 `bash scripts/local-ci.sh --check config` 执行。相同回执声明 A 已通过，却漏报输入中的 `PB-01`；基线 `e772703a025271685fab99a8f01b9df0f75acbb9` 的真实 validator 接受，新 validator 拒绝。原始日志为 `../local-ci/20261022-193021-79227/configuration.log` 的 `baseline comparison` 用例。该探针执行后已移到本目录，不作为长期 CI 对 Git 历史或 `/private/tmp` 的依赖；当前长期回归继续保留遗漏保护行为测试。

同目录保留原探针及 `git show e772703a:scripts/pr-agent-review.mjs` 的基线源码。探针归档前位于 `scripts/test/`，其相对导入以原位置解释；重新执行须按原位置恢复后使用 local-ci 入口。

````

六例缩小语义试验是历史人工核对记录；不作为本次模型、正式双审或产品验收。永久范围回归及当前执行见 ci.md。
