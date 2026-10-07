# 正式独立审查记录：保留各轮结论

关联 #1038。审查对象 ca618f5694c2e4ccaa21d3178d13bc34d3f424a2 / tree 068cbb1168282fba772a9cea08c2d632e01465e2。官方入口退出1，未推送或创建PR。以下仅保存两轴最终结构化结论；内部过程日志保留本地。后续修复及新版本验证另列，不覆盖这些结果。

## standards

原始文件 SHA256：`a3c641fbe1fdc7a12f99d8a98a5fc31f66241954a89eda0aaf644aaf5fddd822`。以下 JSON 原文未脱敏或删节。

````json
{
  "head": "ca618f5694c2e4ccaa21d3178d13bc34d3f424a2",
  "tree": "068cbb1168282fba772a9cea08c2d632e01465e2",
  "base": "24b0b9458b69c4e8f5ce85f30844a5e284c18c88",
  "requirementsHash": "ec30e162167665766c26f8451e32125479d85980b2bb67f7da62a363bee8494e",
  "verdict": "not_verified",
  "findings": [
    {
      "priority": "P1",
      "message": "必需验证的原始证据未包含在固定快照中，无法独立核验模块 CI、双主题五宽与语音回归，以及实际模型全文审查；补齐可读证据后重审。",
      "evidence": "AGENTS.md:20、35、49 要求双端截图、证据门禁和语音浏览器回归。requirements.json 中 Issue 评论 6040569634 引用的 .runtime/local-ci/20261007-224138-92217、.runtime/photo-layout-final/、browser.log/json 均不在快照中。docs/acceptance/photo-study-latency/source-first-production-20261007.md:7 明确原始日志、模型全文及源码归档位于快照外；快照仅含报告与390/1440两张代表截图。源码和测试不能替代这些实际层级的核验。"
    }
  ],
  "criteria": [],
  "limitations": [
    "阿磊，已完整读取捕获的 PR、Spec、18条 Issue 评论、项目标准和3667行固定差异，并核验 requirements.json 的 SHA256；未发现可确认的其他 Standards 违反。",
    "已检查两张代表截图及其哈希，并保留历史实验、浏览器驱动和首次 CI 失败的审查上下文；未读取快照外证据或运行验证。",
    "结论仅覆盖 Standards 轴及 AC-21～26；不认定其余 AC 或父 Issue 已交付，也不构成人工最终验收。"
  ]
}````

## spec

原始文件 SHA256：`069cff38d44cb341a57e1c7ab2aedd69e5c918a1333d436e60f7e4ff95cc926d`。以下 JSON 原文未脱敏或删节。

````json
{
  "head": "ca618f5694c2e4ccaa21d3178d13bc34d3f424a2",
  "tree": "068cbb1168282fba772a9cea08c2d632e01465e2",
  "base": "24b0b9458b69c4e8f5ce85f30844a5e284c18c88",
  "requirementsHash": "ec30e162167665766c26f8451e32125479d85980b2bb67f7da62a363bee8494e",
  "verdict": "fail",
  "findings": [
    {
      "priority": "P1",
      "message": "普通 source_ready 题目无法立即发起收录并沿原加载状态等待参考，缺少 AC-24 要求的用户路径。应区分允许发起收录与允许最终入库，继续保留答案、解析齐全的入库门槛。",
      "evidence": "docs/specs/2026-10-07-photo-source-first-production.md:11、41 要求点击收录后复用任务等待，并验证 source_ready 立即收录。frontend/src/components/photo-study/PhotoBatchReview.vue:86-89、109 将未编辑且参考 pending/running 的题目排除出 readyIds，:52 因此禁用收录按钮；frontend/src/views/student/PhotoStudy.vue:626 也拒绝尚无完整参考的普通候选。frontend/test/photo-source-first.browser.integration.spec.mjs:133-145 固化了等待 ready 才点击的行为。实际模型报告 docs/acceptance/photo-study-latency/source-first-production-20261007.md:145 明确未验收 pending 收录点击。后端 photo-collection.service.ts:81 支持等待，不能替代缺失的前端入口。"
    },
    {
      "priority": "P1",
      "message": "恢复、竞争、编辑隔离、五宽布局及语音保护所需实际执行证据未包含在固定快照中，相关 AC 不能确认通过。",
      "evidence": "Spec:39-42 要求真实 PG 和模块浏览器验证。requirements.json 中 Issue #1038 评论 6040569634 引用 .runtime/local-ci/20261007-224138-92217、artifacts/core-learning/browser.{log,json}、.runtime/photo-layout-final/，这些产物在快照中均不存在。现有测试源码包含相应断言，但执行记录只有评论中的汇总。实际模型报告:234-235 明确其矩阵不覆盖这些门禁，且关闭了语音能力。"
    },
    {
      "priority": "P1",
      "message": "实际模型全文、逐请求观察及权威数据库回读仅提供快照外路径和摘要，不足以完成 AC-21、AC-26 的真实模型与全文核验。",
      "evidence": "docs/acceptance/photo-study-latency/source-first-production-20261007.md:7 明确原始日志、模型全文和源码归档未全部纳入仓库；:86 将全文审查依据指向各运行 independent-audit/full-math-review.json；:162-194 仅列出快照外产物路径及哈希。快照内两张截图只能证明局部呈现，不能核验全部模型输出、保存一致性和精确运行版本。"
    }
  ],
  "criteria": [
    {
      "id": "AC-21",
      "verdict": "not_verified",
      "evidence": "photo-recognition.service.ts:66-84、127-129、232-242 实现完整题面与任务同事务保存后返回；photo-reference.service.ts 使用保存的 rawCard 求解。真实模型报告:69-86 提供十二题事实与推导摘要，:155 声明 raw 输入一致；但原始图片、请求、输出及 PG 回读不在快照，无法完成 V21 的全部真实层级核验。"
    },
    {
      "id": "AC-22",
      "verdict": "not_verified",
      "evidence": "photo-reference.service.ts 实现持久回执、恢复扫描、租约续期、代次围栏及原截止时间。photo-reference.spec.ts:111、131、166 包含旧租约、关闭重启和截止测试；photo-source-first.postgres.integration.spec.ts:347、370 包含真实 PG 恢复与预算场景。Issue 评论记录专项及最终 PG 门禁通过，但对应原始执行日志未随快照提供，不能以测试存在或通过计数确认 V22。"
    },
    {
      "id": "AC-23",
      "verdict": "not_verified",
      "evidence": "photo-study.service.ts:425-443 区分求解字段与 subject/userAnswer，保留图形字段、使核对失效并取消旧源；:290、454 处理结构变更与放弃。PG 测试:207-262 覆盖非求解编辑及题干/regions/拆分/放弃，浏览器测试:114、149 覆盖刷新和编辑。缺少实际执行、权威回读证据，也未见选项变更和合并的专项真实层级记录，V23 尚不能确认完整通过。"
    },
    {
      "id": "AC-24",
      "verdict": "fail",
      "evidence": "photo-study.service.ts:73、76-108 与 photo-collection.service.ts:81-100 实现事务外等待、事务内复验及完整参考门槛；PG 测试包含 pending 收录、幂等和失败拒绝。但普通未编辑 source_ready 的 pending/running 候选被 PhotoBatchReview.vue:86-89、109 排除，收录按钮在:52 禁用，PhotoStudy.vue:626 再次阻止动作，违反 Spec:11、41 的立即收录等待路径。实际模型报告:145 明确只测了参考 ready 后点击。"
    },
    {
      "id": "AC-25",
      "verdict": "not_verified",
      "evidence": "PhotoStudy.vue:211-232 保留保存队列协调、单次在途轮询和导航代次防护；PhotoBatchReview.vue:119 保留 revision watcher。新增浏览器用例包含核对/草稿保存、迟到批次、导航取消和手机补拍。最终 Issue 评论声明双主题五宽及固定 ASR 回归通过，但 TAP、JSON、五宽截图和录音/草稿执行记录不在快照；两张代表截图不足以完成 V25。"
    },
    {
      "id": "AC-26",
      "verdict": "not_verified",
      "evidence": "实际模型报告:26-40 区分 70d3f5bd 主轮与 6696eeef 增量；:108-143 列出逐路径时延，:149-150 保留两次驱动失败及补测，明确多题长尾和非新 A/B。已查看两张实际页面截图，局部数学呈现正确。但模型/教学全文、逐请求观察、PG 保存回读和源码冻结材料仅有外部路径与哈希，无法完成 V26 要求的全文及保存一致性审查。"
    }
  ],
  "limitations": [
    "阿磊，本次仅审查 AC-21～26；其余 AC 保持未完成，不能据此宣称父 Issue #1038 整体交付。",
    "已完整读取 PR、Spec、全部 18 条捕获评论、项目标准及固定差异；requirements.json 原始 UTF-8 SHA256 与指定值一致。",
    "本次仅静态只读审查，未运行 CI、测试或业务接口，未读取快照外文件。",
    "历史失败与补测分别保留；证据不足标为 not_verified，不将其推定为业务失败或验收通过。"
  ]
}````


## 第二次正式审查：Standards pass，Spec P1 待修复

本轮正式审查对象：`f623bac63f3266dd5a81096d016b441459a7b242` / tree `f609318a19bfd664d4376b57bc6f9ba49dc2bd85`；base `24b0b9458b69c4e8f5ce85f30844a5e284c18c88`；原始 requirements.json SHA-256 `8b21bb3303f0fd4e8eb0c692c0586f4c5c0c677c306942ea32a3fb9220959bd1`，与两个结论的 requirementsHash 一致。本轮目录：`.runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322`。

截至本次归档：**Standards pass；Spec fail，1 项 P1 待修复**。Spec 的 AC-21、AC-24 为 fail，AC-22、AC-23、AC-25、AC-26 为 pass。P1 是非 DeepSeek Flash 的 V2 回落按原提示生成空 analysis，却保存 ready 且无参考任务，导致原学习操作被解析完整性门槛拒绝；现有非空解析回落夹具未覆盖真实协议状态。根因与修复工作由后续版本记录；本文件保留此次失败原判，不将实施中或局部测试写成已解决。依正式门禁，存在 P1 / Spec fail 时不能通过 PR 审查，修复后须以新 head 重审。

以下两份最终 JSON **没有内容脱敏、删改或摘要替代**。原件均无末尾换行，使用可逆 JSON 行数组保存所有原始字节；拼接数组元素并 UTF-8 编码即可恢复原文件（保留是否含末尾换行），SHA-256 按原件计算。原文涉及合成验收、文件路径及审查结论，检查未发现凭证或实际学生信息。

| 原始文件 | 字节数 | 原始 mtime（Asia/Shanghai） | 原始 SHA-256 |
|---|---:|---|---|
| `.runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/standards.json` | 1104 | `2026-10-08T00:19:11.279338+08:00` | `5056c8346f233509ce3afb81870823939fef4bfe461554d0b2cce3642c90c8bd` |
| `.runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/spec.json` | 5598 | `2026-10-08T00:20:21.039780+08:00` | `f4e7d465464e1685def65a64d73d41d769d7cdc87972f646a8baa18662d13437` |

仅凭此文档即可复算第二轮原件：

```python
from pathlib import Path
import hashlib, json, re
text = Path('docs/acceptance/photo-study-latency/source-first-independent-review-20261007.md').read_text()
pattern = r'<!-- BEGIN SECOND REVIEW JSON LINES (.*?) -->\n````json\n(.*?)\n````\n<!-- END SECOND REVIEW JSON LINES \1 -->'
items = re.findall(pattern, text, re.S)
assert len(items) == 2
for path, body in items:
    raw = ''.join(json.loads(body)).encode('utf-8')
    expected = re.search(r'\| `' + re.escape(path) + r'` \| (\d+) \| `[^`]+` \| `([0-9a-f]{64})`', text)
    assert expected and len(raw) == int(expected[1])
    assert hashlib.sha256(raw).hexdigest() == expected[2]
    print(path, expected[2], 'PASS')
```

### 第二轮 standards：pass

<!-- BEGIN SECOND REVIEW JSON LINES .runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/standards.json -->
````json
[
  "{\n",
  "  \"head\": \"f623bac63f3266dd5a81096d016b441459a7b242\",\n",
  "  \"tree\": \"f609318a19bfd664d4376b57bc6f9ba49dc2bd85\",\n",
  "  \"base\": \"24b0b9458b69c4e8f5ce85f30844a5e284c18c88\",\n",
  "  \"requirementsHash\": \"8b21bb3303f0fd4e8eb0c692c0586f4c5c0c677c306942ea32a3fb9220959bd1\",\n",
  "  \"verdict\": \"pass\",\n",
  "  \"findings\": [],\n",
  "  \"criteria\": [],\n",
  "  \"limitations\": [\n",
  "    \"阿磊，本结论仅为 AC-21～26 固定快照的 Standards 审查，不代表父 Issue #1038 整体交付或人工最终验收。\",\n",
  "    \"未运行 CI、模型或线上验收；已核对快照内完整需求、固定差异、原始验证记录及历史失败后的修复证据。\",\n",
  "    \"实际模型验证使用合成身份与题目；语音回归使用确定性 ASR，不覆盖生产 JWT、真实学生、真实 ASR 或线上性能保证。参见 docs/specs/2026-10-07-photo-source-first-production.md:42。\",\n",
  "    \"E 轮清理退出 143 的原因仍未确定；F 轮自然退出 0 的补测不能证明该未知原因已修复。材料已明确保留此边界，参见 docs/acceptance/photo-study-latency/source-first-production-20261007-evidence-f.md:1648。\"\n",
  "  ]\n",
  "}"
]
````
<!-- END SECOND REVIEW JSON LINES .runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/standards.json -->

### 第二轮 spec：fail

<!-- BEGIN SECOND REVIEW JSON LINES .runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/spec.json -->
````json
[
  "{\n",
  "  \"head\": \"f623bac63f3266dd5a81096d016b441459a7b242\",\n",
  "  \"tree\": \"f609318a19bfd664d4376b57bc6f9ba49dc2bd85\",\n",
  "  \"base\": \"24b0b9458b69c4e8f5ce85f30844a5e284c18c88\",\n",
  "  \"requirementsHash\": \"8b21bb3303f0fd4e8eb0c692c0586f4c5c0c677c306942ea32a3fb9220959bd1\",\n",
  "  \"verdict\": \"fail\",\n",
  "  \"findings\": [\n",
  "    {\n",
  "      \"priority\": \"P1\",\n",
  "      \"message\": \"非 DeepSeek Flash 的 V2 回落路径无法完成原学习操作。原识题提示词要求 analysis 为空，该路径却直接保存 ready、不创建参考任务；核对后点击学习必然被新的解析门槛拒绝。按提示重新识别仍走同一路径，无法恢复。这违反完整题面到原学习入口的闭环保证；现有回落测试使用非空解析，掩盖了实际协议产生的状态。\",\n",
  "      \"evidence\": \"backend/src/student/student-wrong-question-ai-analysis.service.ts:978 保留缺配置回落；:195、:206 将非 Flash 结果标为 requiresReference=false；backend/src/student/wrong-question-coach-instructions.ts:177 明确 analysis 固定为空；backend/src/student/photo-study/photo-recognition.service.ts:18、:66、:128 接受空解析并保存 ready，未创建任务；backend/src/student/photo-study/photo-reference.service.ts:155 无任务直接返回；backend/src/student/photo-study/photo-study.service.ts:97 拒绝空解析。backend/test/photo-source-first-contract.spec.ts:14 的回落夹具提供非空解析，而 :68 单独证明空解析 V2 无法创建会话。需求依据：捕获的 #1038 评论 6034224977、6038525163，以及 Spec AC-21、AC-24。\"\n",
  "    }\n",
  "  ],\n",
  "  \"criteria\": [\n",
  "    {\n",
  "      \"id\": \"AC-21\",\n",
  "      \"verdict\": \"fail\",\n",
  "      \"evidence\": \"DeepSeek 路径的源题先保存、原始求解输入及顺序处理有正式服务、真实 PG 和模型记录支持：source-first-production-ci-ff44ef09-evidence.md:160；source-first-production-20261007-evidence-a.md:63、:4094。但保留的非 Flash 回落会把空解析题卡直接标为 ready，且不安排参考补全，不能满足全部 V2 路径的完整题面与后续参考闭环，详见 P1。\"\n",
  "    },\n",
  "    {\n",
  "      \"id\": \"AC-22\",\n",
  "      \"verdict\": \"pass\",\n",
  "      \"evidence\": \"photo-reference.service.ts:59、:125、:212、:260、:277 实现持久任务恢复、租约竞争、代次及提交保护，并沿用原预算截止。backend/test/photo-source-first.postgres.integration.spec.ts 的关闭后恢复、双实例竞争、过期 45 秒及后续预算 token 保护断言，与 source-first-production-ci-ff44ef09-evidence.md:160 的实际 PG 日志对应通过；专项 10/10，无跳过。\"\n",
  "    },\n",
  "    {\n",
  "      \"id\": \"AC-23\",\n",
  "      \"verdict\": \"pass\",\n",
  "      \"evidence\": \"真实 PG 专项逐项验证题干、选项内容/顺序、regions、拆分、合并、放弃拒收旧结果，以及 subject/userAnswer 保留任务和图形但使旧核对失效；证据为 backend/test/photo-source-first.postgres.integration.spec.ts 和 source-first-production-ci-ff44ef09-evidence.md:160。该文 :8230 的正式 Vue 浏览器记录同时验证同 revision 刷新保留 dirty/checks，用户编辑仍清除核对，迟到响应不覆盖当前页面。\"\n",
  "    },\n",
  "    {\n",
  "      \"id\": \"AC-24\",\n",
  "      \"verdict\": \"fail\",\n",
  "      \"evidence\": \"DeepSeek 路径的事务外等待、本人/来源/版本复验、重复请求和失败零入库已有真实 PG 与浏览器证据：photo-study.service.ts:62；photo-collection.service.ts:81、:130；source-first-production-20261007-evidence-f.md:1513 记录两宽学习及收录入口均处于 running，随后保存回读成功。但非 Flash 回落无参考任务且解析为空，学习直接返回解析不完整，原重新识别不能恢复，违反本 AC 的学习闭环及失败恢复要求。\"\n",
  "    },\n",
  "    {\n",
  "      \"id\": \"AC-25\",\n",
  "      \"verdict\": \"pass\",\n",
  "      \"evidence\": \"PhotoStudy.vue:213、:231 保留刷新代次防护并通过保存队列 reconcile；正式浏览器记录覆盖补拍、编辑、核对、导航取消和迟到响应。source-first-production-ci-ff44ef09-evidence.md:8230 的最终 Chrome 264/264、零跳过包含录音、multipart 上传、回填、手动发送、取消及阶段草稿保护；:67 保存五宽双主题截图。已核对截图原字节及尺寸。旧 263/264 失败与迟图复现、仅测试就绪等待修复均保留，未用重跑掩盖。ASR 为固定接收器。\"\n",
  "    },\n",
  "    {\n",
  "      \"id\": \"AC-26\",\n",
  "      \"verdict\": \"pass\",\n",
  "      \"evidence\": \"已核对 A～F 全部 110 次模型输出正文、保存内容和历史失败。A 的 10 图/12 题矩阵包含立即点击与核对后点击；当前生产 4938 的 F 记录正式 Vue/Nest/隔离 PG/DeepSeek 四条路径通过、自然退出 0，保留源题首现、点击至首批文字/完整首句/完整结果及刷新一致性：source-first-production-20261007-evidence-f.md:77、:1513、:1745。pending-evidence.md:32 的 2280 项生产文件清单与当前快照逐项一致。A/B 驱动失败和 E 退出 143 均保留；没有把历史速度实验当作当前提交的新 A/B。\"\n",
  "    }\n",
  "  ],\n",
  "  \"limitations\": [\n",
  "    \"阿磊，本次仅只读审查固定快照及捕获记录，未运行 CI、业务接口或重新进行运行时验收；requirements.json 原始字节 SHA256 与指定值一致。\",\n",
  "    \"真实模型验收使用合成身份和题目、DeepSeek 路径，不代表生产 JWT、真实学生、非 Flash 模型验收或真实 ASR 服务。\",\n",
  "    \"E 轮退出 143 的原因仍未确定；F 轮自然退出 0 不构成该未知原因已修复的证明。\",\n",
  "    \"仅评估 AC-21～26；其余 AC 保持未完成，本结果不表示父 Issue 整体交付或人工最终验收。\"\n",
  "  ]\n",
  "}"
]
````
<!-- END SECOND REVIEW JSON LINES .runtime/pr-agent-review/f623bac63f3266dd5a81096d016b441459a7b242-1791388871322/spec.json -->
