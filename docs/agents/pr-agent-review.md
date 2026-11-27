# 自动独立 PR 审查

关联 #1012、#1044、#1078。自动独立审查是项目的可选工具。

需要独立审查时可在正式 CI 前执行 `node scripts/pr-agent-review.mjs run /absolute/path/pr-body.md`。该命令要求干净的已提交树，项目 PR 和发布操作沿用 [本地 CI 与 PR 门禁](../local-ci.md)。

用 `node scripts/pr-agent-review.mjs context` 接续任务时，可只读查看实际工作区、当前分支、HEAD、代码树、缓存的 `origin/main` 和共同祖先。输出还会显示工作区规则的摘要及本地 PR review Skill 的指纹或不可用原因。命令不联网，不生成审查凭据。

同仓库、HEAD/tree、main/base、完整需求和审查运行配置完全相同时，自动复用 24 小时内的最新通过凭据。脚本自身 SHA256 为 `reviewPolicyHash`，策略变更也需重审。复用前重新读取全部输入，核对原始需求/差异及两个审查输出与回执；过期、损坏、不完整或最新同输入尝试失败/中断时重新执行，不回退旧通过结果。缓存仍是本机可信材料，不防本机写权限持有者重写全部文件；它不减少发布前漂移核验。

正文必须含如下可定位字段，验收范围只列本 PR 交付项，其余明确未完成并保留 Issue：

```text
关联 #1012
Spec: docs/specs/2026-10-02-collaboration-quality-gates.md
验收范围: AC-01, AC-02
```

正式入口核对已提交、干净代码树、local-ci 证明和签发环境。没有可复用结果时，以现有 Codex 登录态运行两个新只读进程。Standards / Spec 各用独立上下文，包含固定 Git 差异、跟踪文件快照、Spec、Issue 全部分页评论和项目标准。进程使用 `--ignore-user-config`，不继承共享用户配置中的模型、MCP 和 Agent 设置，并显式关闭 `features.apps`、`features.multi_agent`；不修改全局配置或凭据。沙箱限制文件写入，审查指令禁止运行 CI、推送、发送消息和读取快照外内容；它不构成仅能读取该目录的操作系统隔离。问题修复仍由实施 Agent 负责。

完整需求和差异原样写入固定快照内 `.pr-review-input/requirements.json`、`diff.patch`，默认以短启动提示要求审查员读取全部材料，长内容分段或结构化核对；不内联全部历史证据而触发 CLI 单次输入长度限制，不删减、摘要或过滤历史失败。该目录名已存在时拒绝覆盖。原始 UTF-8 需求字节的 SHA256 继续作为 `requirementsHash`，相同材料另存于本轮 `.runtime/pr-agent-review/` 供复核；模型、独立进程、判定门槛和最终需求漂移复核均保持。

## 带行为边界的审查

在 Spec 中声明 `review-scope` 后，两轴先读取冻结的本地 PR review Skill、附件和项目需求，记录独立思路，再读取实现。工作区的 `.runtime/pr-review-skills` 指向已安装的治理插件 `skills` 根目录。范围审查要求该目录中存在 `engineering/pr-review/SKILL.md`、`verification.md` 和它们的本地附件。固定副本及其字节进入需求指纹，缺失或变动使同一次旧凭据失效。

一个范围块声明 `moduleEntrypoints`、`preservedBehaviors` 和 `noPreservationReason`。保护行为填写稳定的 `PB-` ID、关联 AC、行为、确认来源和验证要求。没有适用保护行为时说明原因。多个关联 Spec 使用范围审查时分别声明。当前及基线的 Spec、模块入口和所指规则随本次审查冻结。新增的模块入口允许基线尚无该文件。

Spec 回执逐项覆盖本次固定差异的文件元数据及各差异块，列出涉及的 AC、确认依据、实际证据和必要适配的理由。当前与基线保护 ID 都要核对。增量复核使用仍适用的原证据，按当前差异单元回填，并逐项复核受影响的行为。范围及回执完整性由脚本检查，需求语义和测试充分性仍由审查员核实。普通 PR 和现有未声明范围的 Spec 继续使用原入口。

[工程经验](../../LESSONS.md) 是两轴审查固定加载的经验输入。审查员读取当前版本及 base 版本，按每条的触发条件记录适用性、证据或不适用理由；详细复盘按需读取 [工程经验复盘证据](pr-review-lessons-evidence.md)。已转正规则同时核对其正式规范主源，不能只看错题本摘要。当前正式增量是 [回归行为证据](spec-contract.md#regression-behavior-evidence)：适用的必需行为缺少验证时，不能给出依赖它的通过结论。候选仅提供复核线索，其本身不新增阻断；发现既有标准、已批准 Spec 违规或实际缺陷仍按原门槛报告。Done right 用于复用正确方法，不充当本次执行证据，也不计入 Seen。

错题本的当前文本及 base 文本都进入固定需求快照和 `requirementsHash`，与其他标准共同绑定凭据；首次引入时 base 无该条目，以固定 base 和基线清单缺项表示，不伪造历史内容。审核器脚本变化仍通过 `reviewPolicyHash` 使旧凭据失效。删除、改写经验输入或正式规范后不能沿用旧通过结论；base 规则用于发现本 PR 自行削弱门槛，不能忽略已确认的规则替代关系。仍复用现有 Standards／Spec 两个进程、快照和回执，不增加第三条审查流水。

审核 CLI 与 Desktop 的模型和推理级别可能不同。2026-10-02 本机 PATH 中 CLI 0.147.0 继承 Desktop 的 `gpt-6.1-sol` / `ultra` 后，实际审查进程失败；原日志保留，失败不能视为通过。旧 CLI 显式使用 `gpt-5.5` / `high` 的最小只读 JSON 探测成功，该记录不代表默认配置或正式审查通过。同一登录态使用已安装 Desktop 中 CLI 0.159.2，以 `gpt-6.1-sol` / `high` 运行最小只读 JSON 探测成功，因此入口以此模型与推理级别为明确默认值。

`PR_REVIEW_CODEX_BIN` 可显式指定 CLI 的绝对路径，优先级最高；未指定时，macOS 优先使用已存在的 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`，其他环境解析 PATH 中的 `codex`。可用 `PR_REVIEW_MODEL`、`PR_REVIEW_REASONING` 显式指定已在当前账号和 CLI 核验的选择。模型标识不得为空或含空白；推理值只接受已知级别，具体组合是否可用仍由实际 CLI 执行核验，入口不猜模型可用性、不自动换二进制或模型重试。不可用时停止 PR 并保留错误日志，不修改全局配置或登录凭据。

审查必须逐项有证据。无源、进程失败、无法解析、P0/P1、任一轴失败或验收项未验证均停止 PR。通过凭据记录 CLI 二进制绝对路径、版本、明确选择的模型与推理级别，并将这四项纳入需求 hash；同时绑定仓库、head、代码树、base、main 及需求内容。PR 操作前再次核对，二进制路径、模型、推理级别或 CLI 版本变化均需重审。凭据和原始日志保存在 `.runtime/pr-agent-review/`，不是代码提交的一部分。此本地凭据防误用，不具备不可伪造的服务端签名。

创建路径在长审查结束后、推送之前刷新 `origin/main`，重新核对 local-ci、当前 head 和审查凭据；过期时不会继续推送或登记状态。推送后、实际创建/合并操作前仍保留最终复核。远端和网页客户端的原子强制约束仍需服务端保护，本地检查不能冒充该保证。

Codex 原生 hook 的 `agent` / `prompt` handler 当前只被解析而跳过，长审查不能配置为该类型。原生 `command` hook 只拦常见直接 `gh pr create/merge`，同步长审查由入口完成。安装命令：`node scripts/install-pr-review-hook.mjs`，保留并备份其他钩子。用户必须在 `/hooks` 确认信任；配置写入和单测不代表当前会话已激活，Agent 不得伪造 trusted_hash。

这套入口和原生工具钩子不能强制网页或其他客户端遵守，不能宣称 GitHub 服务端已强制审查。服务端保护需另行配置可信状态和 ruleset；本次不更改平台策略。

官方依据：[Codex hooks](https://learn.chatgpt.com/docs/hooks)、[原生信任](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)、[非交互执行](https://developers.openai.com/codex/noninteractive)。项目验收合同见 `spec-contract.md`，功能图见 `../product/function-map.md`。

## 修复后的增量复核

默认检查本工作区最近一次正式审查：Issue、Spec 路径和验收范围相同且基线完整、有效、是当前版本祖先时，自动作为增量复核基线；失败结果可作为问题基线，不把旧失败当作通过。不匹配、损坏、过期或不存在时恢复完整审核，不跳过更新的已知问题。可显式设置 `PR_REVIEW_FOLLOWUP` 为审查目录；该显式选择无效时直接停止。设置 `PR_REVIEW_AUTO_FOLLOWUP=0` 可禁用自动选择。

入口校验基线原始材料、需求哈希、Git head/tree/base/策略、运行配置、两轴原始输出、前序复核的逐项解决记录、24 小时有效期及祖先关系。显式指定基线缺失、损坏或不匹配时直接停止；自动选择不满足条件时执行完整审核。新快照保留原 pass/fail/not_verified 和全部问题，追加基线后的代码、主干及结构化需求差异；完整当前材料继续原样保存。

Standards / Spec 仍使用两个独立只读上下文，聚焦原问题、修复及受影响行为。未受变化影响且证据充分的结论可注明基线后继承；原问题必须逐项给出 `resolutions` 证据，未解决问题保持失败。当前全部 AC、P0/P1 和真实验收层级要求不变。只因主干前移或文档整理，不重做无关部分的完整语义审核；具体影响扩大才扩展核对。

增量上下文与两轴新结果共同绑定当前需求哈希、版本及审查策略，只有当前输入完全相同才能复用。CI 签发、推送及创建前漂移核验保持不变；增量复核不授予发布权限，也不将旧失败直接转换为通过。
