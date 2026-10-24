# 自动独立 PR 审查

关联 #1012、#1044、#1078。正式入口为 `bash scripts/verified-pr.sh create "标题" 正文文件`；入口在审查和推送前预检签发环境，合并需阿磊独立授权，使用同入口 `merge 编号`。

## PR 事件目标与当前入口

阿磊选择创建 PR 或向 PR 分支推送新提交时自动审查，并进一步确认[复用本地 PR review Skill](https://github.com/qshanx/xiangyang/issues/1078#issuecomment-6342002019)。现有 `verified-pr.sh create/merge` 会调用下述本地执行器；仅接入 Skill 不会新增 GitHub 事件接收器，也不能声称网页创建、其他客户端或后续推送已经自动唤起它。事件接线及真实创建／新 head 验证仍待完成。

此前尝试的原生云端 Code Review 未完成设置和事件验收，结果保留于 [Issue 记录](https://github.com/qshanx/xiangyang/issues/1078#issuecomment-6341530687)。云端进程不能读取本机软链接，也不产出本地双轴凭据，不能据此声称已调用本地 Skill。此接入不替代 `local-ci`、独立验收或 GitHub 分支保护。

## 本地 Skill 与项目资料

审查方法复用已安装 docs-governance 的 `engineering/pr-review/SKILL.md` 及同目录 `verification.md`。每个执行工作树的 `.runtime/pr-review-skills` 软链接指向该插件的 `skills` 根目录；这是被 Git 忽略的本机配置，不把个人绝对路径提交进仓库，也不自动选择或升级插件版本。该目录必须包含上述入口与附件，缺失或断链时停止审查。

宿主沿软链接捕获该包的普通 Markdown 与 LICENSE 文件，保留相对目录和附件链接，连同来源路径、入口及正文纳入 `requirementsHash`，并冻结为 `.pr-review-input/skills/` 内的普通文件。两个 Agent 显式读取同一入口，按问题读取其附件；不依赖自动发现 Skill，不在审查期间追踪本机实时文件。包内软链接拒绝读取，来源在审查中变化会使最终核验失败。快照是本轮证据，不是另一份手工维护的 Skill。

Skill 负责通用审查方法；本文件只承载向阳适配：由此读取 [正式标准](spec-contract.md)、[工程错题本](pr-review-lessons.md)、本 PR 的 Issue／Spec 和受影响模块。默认 Markdown 报告适配为下文 JSON 回执；只读进程核对已有验证证据，不能依据 Skill 扩大到运行 CI、业务接口或发布操作，未运行项照实记录。冻结范围限插件 skills 目录；包外研究、工具脚本等引用若需要但不可用，记录限制，不沿链接读取实时宿主目录。

## 本地双轴审查入口

可在正式 CI 前执行 `node scripts/pr-agent-review.mjs run /absolute/path/pr-body.md`，提前解决审查问题；该只读命令仍要求干净的已提交树，不能替代 CI 或发布入口。

接续任务先运行 `node scripts/pr-agent-review.mjs context`，只读核对实际工作目录、分支、HEAD/tree、缓存的 origin/main、共同基线和规则文件指纹。它不联网刷新主干、不启动审查或 CI；未提交文本的指纹仅表示当前工作区，不能冒充已提交版本。旧工作树没有此命令时，先核对 HEAD 和项目入口版本，再迁入所需治理增量，保留其他任务草稿。

同仓库、HEAD/tree、main/base、完整需求和审查运行配置完全相同时，自动复用 24 小时内的最新通过凭据。脚本自身 SHA256 为 `reviewPolicyHash`，策略变更也需重审。复用前重新读取全部输入，核对原始需求/前置上下文/差异及两个审查输出与回执；过期、损坏、不完整或最新同输入尝试失败/中断时重新执行，不回退旧通过结果。缓存仍是本机可信材料，不防本机写权限持有者重写全部文件；它不减少发布前漂移核验。

正文必须含如下可定位字段，验收范围只列本 PR 交付项，其余明确未完成并保留 Issue：

```text
关联 #1012
Spec: docs/specs/2026-10-02-collaboration-quality-gates.md
验收范围: AC-01, AC-02
```

正式入口核对已提交、干净代码树、local-ci 证明和签发环境。没有可复用结果时，以现有 Codex 登录态运行两个新只读进程。Standards / Spec 各用独立上下文，包含固定 Git 差异、跟踪文件快照、Spec、Issue 全部分页评论和项目标准。进程使用 `--ignore-user-config`，不继承共享用户配置中的模型、MCP 和 Agent 设置，并显式关闭 `features.apps`、`features.multi_agent`；不修改全局配置或凭据。沙箱限制文件写入，审查指令禁止运行 CI、推送、发送消息和读取快照外内容；它不构成仅能读取该目录的操作系统隔离。问题修复仍由实施 Agent 负责。

完整需求和差异原样写入固定快照内 `.pr-review-input/requirements.json`、`diff.patch`。另从完整需求生成 `context.json`，只去掉含实现的 `changeUnits` 和 Skill 库正文；完整 PR、Spec、全部分页 Issue 评论、当前/base 标准与模块、范围合同及 Skill 入口信息均保留。两轴先读 Skill／必要附件及这份前置上下文，记录简短独立思路，再读差异单元、源码和完整 diff。不得直接全文输出 requirements，避免提前看到实现或把无关 Skill 全部载入。

长材料分段或按字段核对，不内联全部历史证据而触发 CLI 单次输入长度限制，不删减、摘要或过滤历史失败。该输入目录已存在时拒绝覆盖。原始完整需求 UTF-8 字节的 SHA256 继续作为 `requirementsHash`；上述三份材料另存于本轮 `.runtime/pr-agent-review/` 供复核，缓存还核对前置上下文与完整需求的派生结果一致。模型、独立进程、判定门槛和最终需求漂移复核保持；摘要、计数或 hash 不能替代正文审阅。

本文件承载项目路由、两轴分工和回执语义，`spec-contract.md` 承载正式验收标准，工程错题本承载经验及标准指针。运行器显式加载这三份文件，须为普通跟踪文件（软链接按缺失拒绝），把当前文本及可用 base 文本纳入固定输入与 `requirementsHash`；当前必需文件缺失、已有基线无法读取必须停止。Skill 或项目规则变化使旧凭据失效。启动提示只指定执行边界、Skill／项目材料位置、审查轴和输出格式。

[PR 工程错题本](pr-review-lessons.md) 是两轴审查固定加载的经验输入。审查员读取当前版本及 base 版本，按每条的触发条件记录适用性、证据或不适用理由；已转正规则同时核对其正式规范主源，不能只看错题本摘要。当前正式增量是 [回归行为证据](spec-contract.md#regression-behavior-evidence)：适用的必需行为缺少验证时，不能给出依赖它的通过结论。候选仅提供复核线索，其本身不新增阻断；发现既有标准、已批准 Spec 违规或实际缺陷仍按原门槛报告。Done right 用于复用正确方法，不充当本次执行证据，也不计入 Seen。

错题本的当前文本及 base 文本都进入固定需求快照和 `requirementsHash`，与其他标准共同绑定凭据；首次引入时 base 无该条目，以固定 base 和基线清单缺项表示，不伪造历史内容。审核器脚本变化仍通过 `reviewPolicyHash` 使旧凭据失效。删除、改写经验输入或正式规范后不能沿用旧通过结论；base 规则用于发现本 PR 自行削弱门槛，不能忽略已确认的规则替代关系。累计发现日达到门槛只触发升级建议，确认后的正式条款以对应规范为准；候选数量不改变已有规则的效力，审查当前 PR 不重跑历史经验扫描。仍复用现有 Standards／Spec 两个进程、快照和回执，不增加第三条审查流水。

审核 CLI 与 Desktop 的模型和推理级别可能不同。2026-10-02 本机 PATH 中 CLI 0.147.0 继承 Desktop 的 `gpt-6.1-sol` / `ultra` 后，实际审查进程失败；原日志保留，失败不能视为通过。旧 CLI 显式使用 `gpt-5.5` / `high` 的最小只读 JSON 探测成功，该记录不代表默认配置或正式审查通过。同一登录态使用已安装 Desktop 中 CLI 0.159.2，以 `gpt-6.1-sol` / `high` 运行最小只读 JSON 探测成功，因此入口以此模型与推理级别为明确默认值。

`PR_REVIEW_CODEX_BIN` 可显式指定 CLI 的绝对路径，优先级最高；未指定时，macOS 优先使用已存在的 `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`，其他环境解析 PATH 中的 `codex`。可用 `PR_REVIEW_MODEL`、`PR_REVIEW_REASONING` 显式指定已在当前账号和 CLI 核验的选择。模型标识不得为空或含空白；推理值只接受已知级别，具体组合是否可用仍由实际 CLI 执行核验，入口不猜模型可用性、不自动换二进制或模型重试。不可用时停止 PR 并保留错误日志，不修改全局配置或登录凭据。

审查必须逐项有证据。无源、进程失败、无法解析、P0/P1、任一轴失败或验收项未验证均停止 PR。通过凭据记录 CLI 二进制绝对路径、版本、明确选择的模型与推理级别，并将这四项纳入需求 hash；同时绑定仓库、head、代码树、base、main 及需求内容。PR 操作前再次核对，二进制路径、模型、推理级别或 CLI 版本变化均需重审。凭据和原始日志保存在 `.runtime/pr-agent-review/`，不是代码提交的一部分。此本地凭据防误用，不具备不可伪造的服务端签名。

创建路径在长审查结束后、推送之前刷新 `origin/main`，重新核对 local-ci、当前 head 和审查凭据；过期时不会继续推送或登记状态。推送后、实际创建/合并操作前仍保留最终复核。远端和网页客户端的原子强制约束仍需服务端保护，本地检查不能冒充该保证。

Codex 原生 hook 的 `agent` / `prompt` handler 当前只被解析而跳过，长审查不能配置为该类型。原生 `command` hook 只拦常见直接 `gh pr create/merge`，同步长审查由入口完成。安装命令：`node scripts/install-pr-review-hook.mjs`，保留并备份其他钩子。用户必须在 `/hooks` 确认信任；配置写入和单测不代表当前会话已激活，Agent 不得伪造 trusted_hash。

这套本地入口和原生工具钩子不能强制网页或其他客户端遵守，不能宣称 GitHub 服务端已强制审查。服务端保护需另行配置可信状态和 ruleset；本次 Skill 接入不更改分支保护或 ruleset。

## 审查方法与分工

两轴遵循冻结的 PR review Skill。先读 `context.json`、形成独立思路，再按字段读取 `requirements.json` 的 `changeUnits` 及完整 diff，不能先通读含实现的 JSON 再声称独立构思。这是材料组织与执行约定，是否遵循仍需核对实际审查日志。需求采用人已确认的规则，后续明确决定优先；当前实现、测试预期或候选补丁新增的“已批准”文字不能自行授权，也不能靠改写当前规范掩盖对基线规则的削弱。

| 审查轴 | 依据及职责 | JSON 回执 |
|---|---|---|
| Standards | 读取当前/base 正式规范及受影响模块入口，判断实际差异是否合规；命名、职责分散、重复与复杂度只是复核线索，以适用标准判断，不重复报告工具已检查的机械问题。 | 在 `findings` 与 `limitations` 记录发现及依据；`criteria`、`changes`、`preservedBehaviors` 返回空数组。 |
| Spec | 按本次 AC 检查缺失、部分实现、错误实现和越界，执行 `spec-contract.md` 的功能保证、证据及原有行为保护要求；按下节覆盖完整差异与必检保护项。 | 每个本次 AC 返回一项 `criteria`，完整填写 `changes` 和 `preservedBehaviors`，并记录发现与限制。 |

两轴均核对完整材料及当前/base 的替代关系。模块清单只是声明，还须沿真实调用关系检查受影响双方；缺失的基线文件不代表可以虚构旧行为。Scope 之外的 AC 保持未交付，不能由局部完成推导父 Issue 全部完成。必需证据及验证层级遵循 `spec-contract.md`；只读审查进程核验已提供的记录，不自行运行 CI 或业务验收。缺证据给出 `not_verified`，由实施流程补足后重审；不能把方案、构建或 Mock 结果改写成实际功能验收。

按运行器给定 schema 返回 JSON。每项结论附可定位的文件/行或真实验证记录；实际标准、需求违反应判 `fail`，可选改进可记 P2/P3。任一轴失败、P0/P1 或必需项未验证均按上文停止流程；不以另一轴通过覆盖缺口。

<a id="scope-contract"></a>

## 范围合同与回执覆盖

引用的 Spec 在实现前根据已确认要求填写一个如下 JSON 块；字段是固定审查输入，业务规则正文仍由 Spec／Issue 承担。此示例只示范格式，不批准新的业务行为：

```review-scope
{
  "moduleEntrypoints": ["docs/agents/wrong-question-book/AGENTS.md"],
  "preservedBehaviors": [{
    "id": "PB-EXAMPLE-01",
    "acIds": ["AC-01"],
    "behavior": "切换到正确会话后，题卡内填写、提交与刷新恢复仍可用",
    "source": "关联 Issue 中已确认的保留要求和对应原版 Spec 条款",
    "verification": "同一入口前后卡内输入、提交、刷新与 owner 回读；保留精确版本和原始结果"
  }],
  "noPreservationReason": ""
}
```

保护 ID 在本 PR 引用的 Spec 间唯一，运行器按本次 AC 选择必检项；无适用项时必须填写具体 `noPreservationReason`。模块入口限项目 `docs/agents/…/AGENTS.md`；存在的同目录 CONTEXT 一并读取，入口以链接引用的根 CONTEXT／CONTRACT／ARCHITECTURE 也按当前与 base 一并捕获，引用越界即停止。必需标准文件必须是普通跟踪文件，软链接按缺失拒绝。首次新增文件可以没有 base 版本；当前声明的源缺失、已有基线读取失败不能视为无材料。当前及基线 Spec、模块规则与原有标准共同绑定需求指纹；审查员核对替代关系和真实调用方，不能从候选修改反推授权。

固定完整 diff 分解为可定位的差异单元，包括文件元数据、模式、删除、二进制和文本 hunk。Spec 回执的 `changes` 对全部单元说明行为、类型、本次 AC、确认依据、必要性和证据；同一 hunk 的不同业务行为分别列出，允许复用单元 ID，不能用 A 有依据掩盖同文件 B 无依据。`direct` 直接满足本次 AC；`supporting` 是完成 AC 必要的适配、测试或文档，须说明必要性；`non_behavioral` 也须说明与当前 AC 的关系。无依据、非必要顺带修改判失败。

`preservedBehaviors` 按原 ID 精确覆盖输入必检项，执行 `spec-contract.md` 的原版/当前行为对照要求。未知单元、漏项、重复保护 ID、范围外 AC、空依据或证据、失败及未验证均不接受为整体通过。Standards 保留独立规范审查，以上两组结果由 Spec 轴承担。

升级后旧回执因审查策略指纹变化失效；原 Spec 缺少范围块时须先按现有确认来源补齐再审，不批量猜写历史保护项。现有两个进程、缓存期限、完整 Issue 评论、CI 和发布授权边界保持。单元覆盖只能防止结构性遗漏；同一段代码的语义越界仍依赖实际审查。三个历史形状及合法对照通过受控回执检查，不据此宣称真实模型、宿主 Hook 或产品行为已验收。

官方依据：[Codex hooks](https://learn.chatgpt.com/docs/hooks)、[原生信任](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)、[非交互执行](https://developers.openai.com/codex/noninteractive)。项目验收合同见 `spec-contract.md`，功能图见 `../product/function-map.md`。
