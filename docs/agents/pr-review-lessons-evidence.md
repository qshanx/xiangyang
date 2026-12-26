# 工程经验复盘证据

此文件保存经验的编号、案例、复盘、计数和详细证据；开发前的可执行经验见 [LESSONS.md](../../LESSONS.md)，按经验主题查阅对应来源。

维护时，先从具体事故提炼出同类任务可复用的判断与做法：去掉项目名、事故名和提交号后，经验仍应说明何时适用、如何行动及为什么。`LESSONS.md` 每条保留简短原则和必要条件；具体案例、修复经过、验收状态与计数写在本文件，避免把缩短的事故报告当成经验。

2026-11-12 阅读整理：将用户原路径与两轮追问的提醒前置，收窄 LESSON-008 到本轮输入与旧上下文的错配、LESSON-009 到归档交付命令。复用下列已确认案例；开头的用户场景提示与 LESSON-008 引用同一事故，不新增事件或发现日，不变更正式规则。

关联 #1078。这里记录工程复盘经验，与学生业务的错题本无关；正式审核入口见 [自动独立 PR 审查](pr-agent-review.md)。初始回溯于 2026-10-22 核对，历史证据基线为 `76ffcd5d`；日期来自下列当日复盘记录，不把 commit 时间当作复盘时间。

## 记录、计数与转正

- 复盘关注修复后返工、不该合入的变更、验证未触达目标三类事件；值得复用的正确做法另记 **Done right**。
- **Seen** 累计同一教训在 Asia/Shanghai 有新独立事件证据的不同复查发现日。同日多起只记一天；同一事故的连续补丁、多来源和隔天重读不增加发现日。首次确认历史案例按本轮发现日计，不按 commit 时间追补；只有可定位的历史逐日复盘记录才能恢复旧发现日。日期或事件独立性无法确认时先留待核。
- Done right 有自己的日期和证据，不作为重犯次数。计数是已确认的下限，不表示穷尽全部历史。历史执行结果只证明其原版本与声明范围，本轮未重跑这些业务测试。
- 同一教训达到三个不同发现日后，先核对事件独立性，再提出有证据的规则升级建议；不自动纳入正式规范。已转正且无新增范围的规则不重复建议。当前仅 LESSON-001 已获转正授权，其余均保留候选；正式条款只在其规范主源维护。
- 候选是按变更触发的检查线索，不能仅凭候选身份新增 PR 阻断；若发现违反已有标准、已批准 Spec 或实际缺陷，按其原依据报告。已有正式规则不会因本表 Seen 不足而失效。
- 新事件沿用稳定 ID，补日期、错误原因、commit／Issue 和可复核材料，再重算 Seen；无证据不加数。2026-10-22 初建时未启用夜间任务；后续手动或定时运行沿用相同分工，实际执行及续查位置见本文件各轮记录。

| ID | 摘要 | 状态 | Seen |
|---|---|---|---|
| LESSON-001 | 测试实际触达目标动作、分支与完成后状态 | 已转正 | 4× |
| LESSON-002 | 旧异步操作失效后停止整条副作用链 | 候选 | 2× |
| LESSON-003 | 重试复用原请求快照 | 候选 | 1× |
| LESSON-004 | 共享判定覆盖最终保存者 | 候选 | 1× |
| LESSON-005 | 读取和写入均检查当前角色及目标资源授权 | 候选 | 2× |
| LESSON-006 | 恢复覆盖已持久化、尚未完成的中间态 | 候选 | 2× |
| LESSON-007 | 幂等指纹升级验证历史重放 | 候选 | 1× |
| LESSON-008 | 本轮输入匹配当前任务，避免旧上下文干扰 | 候选 | 3× |
| LESSON-009 | 核对实际归档的依赖与交付命令 | 候选 | 2× |
| LESSON-010 | 依赖变化后重新判定派生结果 | 候选 | 1× |
| LESSON-011 | 回读失败保留已确认事实 | 候选 | 1× |
| LESSON-012 | 默认值保留显式选择 | 候选 | 1× |
| LESSON-013 | 恢复行为先确认历史基准 | 候选 | 1× |
| LESSON-014 | 流式超时区分进展与停滞 | 候选 | 1× |
| LESSON-015 | 先确认测试跑在预期环境里 | 候选 | 1× |
| LESSON-016 | 重跑前先看哪些输入变了 | 候选 | 1× |
| LESSON-017 | 证据不足只限制依赖它的动作 | 候选 | 1× |
| LESSON-018 | 保留首答事实与回执归属 | 候选 | 1× |
| LESSON-019 | 数值、单位与量纲一起判 | 候选 | 1× |
| LESSON-020 | 发布学习结果时核对逐题事实 | 候选 | 1× |
| LESSON-021 | 来源卡必须支持当前结论 | 候选 | 1× |
| LESSON-022 | 过期重框也要更新实际题图 | 候选 | 1× |
| LESSON-023 | 校验既要拦错也要允许正确追问 | 候选 | 1× |
| LESSON-024 | 工具只覆盖部分要求时单验剩余部分 | 候选 | 1× |
| LESSON-025 | 测试夹具要跟上运行依赖 | 候选 | 1× |
| LESSON-026 | 空流、未判定和答错要分别验证 | 候选 | 1× |
| LESSON-027 | 重试成功后同步更新所有可见状态 | 候选 | 1× |
| LESSON-028 | 对照实际差异核对定向测试选择 | 候选 | 1× |

<a id="lesson-001"></a>

## 一、测试要覆盖用户真正关心的行为

### LESSON-001｜测试实际触达目标行为

**通俗地说：** 测试变绿之前，要确认真的做了要保护的操作，并检查完成后的结果。

状态：已转正；Seen：4×。触发：修复缺陷，或新增、修改、删除回归测试及其夹具。

教训摘要：测试标题和绿色结果不能代替目标行为证据；正式条款只维护在 [回归行为证据](spec-contract.md#regression-behavior-evidence)。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-09 | #984：旧 worker 保护测试未实际使用旧 token 写入，原通过标题不能证明拒绝旧写入。 | [当日复盘](https://github.com/qshanx/xiangyang/blob/205e659212fd161389b1f0a2c8ee7c002082e0a3/PROJECT_LOG.md)、[补测 fff17851](https://github.com/qshanx/xiangyang/commit/fff17851ef76376c3bd061fc66d8dec9a2fe7244) |
| 2026-10-11 | #998：Mock 同题干回执耗尽，另一种失败掩盖真正的 needs_review 恢复分支。 | [当日复盘与修复 3dfbe00e](https://github.com/qshanx/xiangyang/commit/3dfbe00e6280fdb1b62069111ac8a0626d527142) |
| 2026-10-15 | #1055：CI 全绿，但暂停场景仅断言恢复前，漏掉恢复后和刷新后的聊天草稿丢失。 | [当日复盘与修复 bd758f31](https://github.com/qshanx/xiangyang/commit/bd758f31a8267dffc2ac172dae57c34e700b5ab8) |

| 2026-11-18 | 事件 `photo-first-answer-model-1233`：受控回放验证了页面和落库，真实模型却将原卷第 5 题的正确首答判错，导致原题完成按钮不可用。同题后续首答、完成及重进得到生产回执。 | [受控回放](https://github.com/qshanx/xiangyang/issues/1233#issuecomment-6875902257)、[生产失败](https://github.com/qshanx/xiangyang/issues/1233#issuecomment-6876211824)、[生产复验](https://github.com/qshanx/xiangyang/issues/1233#issuecomment-6879128826) |

**Done right：** 10-09 用最新 stateVersion 配旧 token 实际调用 writeArtifacts，断言 409、零产物和指针不变（[测试](https://github.com/qshanx/xiangyang/blob/fff17851ef76376c3bd061fc66d8dec9a2fe7244/backend/test/document-version-write-cutover.spec.ts)）；10-11 为目标失败准备足量响应并拒绝未配置请求（[测试](https://github.com/qshanx/xiangyang/blob/3dfbe00e6280fdb1b62069111ac8a0626d527142/backend/test/photo-source-first.postgres.integration.spec.ts)）；10-15 增加恢复及刷新后的草稿断言，保留同例旧行为 4 项目标失败及修复后 9/9 的原记录（[测试](https://github.com/qshanx/xiangyang/blob/bd758f31a8267dffc2ac172dae57c34e700b5ab8/frontend/test/photo-practice-cards.browser.integration.spec.mjs)）。这些是历史专项证据，不是本轮或线上复验。

## 二、切换和重试时保护当前操作

<a id="lesson-002"></a>

### LESSON-002｜旧异步操作失效后停止副作用链

**通俗地说：** 用户切换页面或会话后，旧请求及其后续动作不能覆盖新的状态。

状态：候选；Seen：2×。触发：异步请求、切换任务／会话、页面卸载、排队命令及 catch/finally 清理。

教训：请求过期后，后续回调、读取、写入和 URL 更新都要核对原操作身份；仅丢弃首个响应不足以保护新页面。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-09-10 | #581：切换模型后，旧会话列表响应将新选择覆盖为旧模型。 | [原因、原样复现及修复](https://github.com/qshanx/xiangyang/blob/1be75b5b9cd98cd7eb49561f5af8c80bdcca5a20/docs/specs/2026-09-10-chat-model-selection-race.md) |
| 2026-10-06 | #1013：离开／重入后，旧 plan 删除新 roundId，旧 start 响应改写新 URL；同日卸载及队列补修合并计一次。 | [当日复盘与修复 4cfe6512](https://github.com/qshanx/xiangyang/commit/4cfe651256e4b356dc857c40f0c027e8071277ec) |

**Done right：** 2026-09-13 #618 将 run/cancel/dispose、流读取取消和操作代次集中管理，并覆盖卸载、取消和交错回调（[验收边界与测试入口](https://github.com/qshanx/xiangyang/blob/b75d60e64905f8dbef02ea971de468c3a332394d/docs/acceptance/2026-09-13-wrong-question-stream-618.md)）。该日作为正确做法，不计第三次问题复盘；浏览器使用合成服务端状态，不证明真实模型或线上效果。

<a id="lesson-003"></a>

### LESSON-003｜重试复用原请求快照

**通俗地说：** 同一次请求重试时，继续使用原来的文字和附件，不混入后来输入。

状态：候选；Seen：1×。触发：请求重试、流中断恢复、输入附件及 pending 命令。

教训：同一 requestId 的目标、文字和附件语义应来自原提交快照；新输入不能混入旧重试，清理输入须依据对应权威回执。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-15 | #1066：题卡重试追加当前独立聊天图片，改变原 requestId 的内容并触发 409。 | [修复 ff084092](https://github.com/qshanx/xiangyang/commit/ff0840928566612841b46368ff17f9276fcd35ab)、[当日复盘及 HTTP/PG 补证 82ada01a](https://github.com/qshanx/xiangyang/commit/82ada01a991ccecbcb8a73c8e803d47a78fa64ae) |

**Done right：** 2026-09-13 #618 保留稳定请求 ID、手动重试和服务端事实回读（[记录](https://github.com/qshanx/xiangyang/blob/b75d60e64905f8dbef02ea971de468c3a332394d/docs/acceptance/2026-09-13-wrong-question-stream-618.md)）；2026-09-21 #617/#619 的可选恢复复用幂等键和正文，并由行为测试覆盖（[记录及测试入口](https://github.com/qshanx/xiangyang/blob/4b35f99c9271b0828a450958a16b32dc218030aa/docs/acceptance/2026-09-21-chat-turn-reliability.md)）。二者不计问题次数；历史本地夹具不等于线上验收。

**Done right（2026-11-11 复查）：** [PR #1209](https://github.com/qshanx/xiangyang/pull/1209) 使用原会话、原请求体和原请求编号重连一次；本地 Chrome 检查答复与引用恢复、再次断流保留已显示内容、主动停止不重连。生产断流和刷新回读仍按 [#1181](https://github.com/qshanx/xiangyang/issues/1181) 单独验收；该记录不增加 Seen。

## 三、从入口到保存保持规则和权限一致

<a id="lesson-004"></a>

### LESSON-004｜共享判定覆盖最终保存者

**通俗地说：** 多个环节共用判断规则时，要检查最终保存的地方是否也遵守。

状态：候选；Seen：1×。触发：判重、准入、身份或有效性规则有多个调用方，尤其涉及生成与最终保存。

教训：沿调用链及适用的并列入口核对同一业务判定，直到最终状态所有者，并在实际路径验证正反例，不能只测共享 helper。2026-11-12 将这条扩展为开发前的同类路径检查，另据 LESSON-008 中普通／固定指令入口共同漏取正文的已登记事故；仅补充适用范围，两条历史记录的 Seen 均不增加。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-16 | #1055：分析层已允许同题干、不同选项，保存 owner 仍按题干拒绝合法新题；同日连续修复只计一次。 | [当日复盘与修复 7272533c](https://github.com/qshanx/xiangyang/commit/7272533cfbd53e5d08bb21c5ad81484c9f85685d)、[实际验收记录](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206642611) |

**Done right：** 2026-10-16 将完整题目判重留在既有练习模块供分析与保存两处消费；owner 正向用例在旧代码精确失败，同时保护旧题关闭、评估不追加及唯一重放（[测试](https://github.com/qshanx/xiangyang/blob/7272533cfbd53e5d08bb21c5ad81484c9f85685d/backend/test/wrong-question-dialogue-practice.spec.ts)）。本轮未复跑；10-13 集成线索不足以另计一次。

<a id="lesson-005"></a>

### LESSON-005｜当前角色与目标资源共同授权

**通俗地说：** 访问资源时，同时核对当前角色和对该资源的权限。

状态：候选；Seen：2×。触发：新增或复用列表、预览、下载、编辑入口，或调整多角色和资源授权。

教训：每个实际入口核对当前激活角色与具体资源权限；拥有全局能力或账号另有管理员角色不能代替当前授权。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-07 | #984：教材复核需以当前角色限制访问，不能借同账号其他管理员归属越权；同日多角色及资源补修合并计一次。 | [修复 e4bb2b8c](https://github.com/qshanx/xiangyang/commit/e4bb2b8c1f5928e9c8a9528b430618e85005a261)、[当日复盘与当前版本证据 7e900088](https://github.com/qshanx/xiangyang/commit/7e9000885814a74587ca1dde95f96fb45d333e93) |
| 2026-10-21 | #1074：版本正文预览只有全局 knowledge_base:view 检查，缺少目标知识库 grant。 | [当日复盘与修复 cbe5f72f](https://github.com/qshanx/xiangyang/commit/cbe5f72f88b899c8c680dad76804348bbb50d3ca) |

**Done right：** 10-07 实测同账号其他管理员归属不能让当前自定义角色通过，未获知识库授权的有效角色也被拒绝（上述 7e900088 的脱敏验收记录）；10-21 用仅有全局查看权限的用户实际请求预览并断言 403（[测试](https://github.com/qshanx/xiangyang/blob/cbe5f72f88b899c8c680dad76804348bbb50d3ca/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts)）。9-29 设计修订不计问题复盘；本轮未读取私有内容或复跑业务路径。

## 四、恢复和版本升级要照顾已有记录

<a id="lesson-006"></a>

### LESSON-006｜恢复覆盖已写入但未完成的窗口

**通俗地说：** 操作中途已经写入部分数据时，要验证中断后可以安全恢复。

状态：候选；Seen：2×。触发：多步持久化、任务租约、回执、版本晋升及中断恢复。

教训：在写入完成标记之前注入中断，核对重试不重复写、不误报完成，也不让旧执行者继续提交。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-07 | #984：回执已落盘、恢复记录尚未建立的窗口会破坏恢复；同日四段与三角形入口的补修合并计一次。 | [复盘归档 7e900088](https://github.com/qshanx/xiangyang/commit/7e9000885814a74587ca1dde95f96fb45d333e93)、[修复 932c90b7](https://github.com/qshanx/xiangyang/commit/932c90b700c919f4048a8a775e36ba4b88b9fe6f) |
| 2026-10-21 | #1074：产物写入后、promotion 前 worker 中断，过期租约恢复若复写原 generation 会撞到不可变产物。 | [当日复盘与修复 e93bda59](https://github.com/qshanx/xiangyang/commit/e93bda596305a6303aab6b758fccf4bab9084694) |

**Done right：** 10-07 对真实临时私有根注入提交后 disconnect，按同回执恢复并检查再次重试零文件／数据库写入（上述复盘归档）；10-21 实际隔离 PostgreSQL/Nest HTTP 覆盖产物后中断、租约过期、新 generation 恢复及旧版本保留（[测试](https://github.com/qshanx/xiangyang/blob/e93bda596305a6303aab6b758fccf4bab9084694/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts)）。9-20、10-03 仅 commit 线索不计 Seen；历史合成验收不证明生产内容入库。

<a id="lesson-007"></a>

### LESSON-007｜指纹升级保留历史幂等身份

**通俗地说：** 调整数据指纹后，要检查旧记录重新提交时是否仍能识别。

状态：候选；Seen：1×。触发：哈希、序列化、manifest／metadata 字段或幂等键升级。

教训：用升级前的成功记录重放相同输入，确认仍复用原身份；真正业务内容变化才应建立新版本。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-21 | #1074：修改 canonical identity 会使历史成功回执失去原身份；同日图形修订、指纹纠正及后续重放补修不重复计数。 | [修复 2bb5e10c](https://github.com/qshanx/xiangyang/commit/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0)、[当日复审归档 bed3e649](https://github.com/qshanx/xiangyang/commit/bed3e6491e28aeada0ec0fc0f77782314e585e88) |

**Done right：** 2026-10-21 保留升级前 JSON.stringify(parsed) 的计算时机和摘要，把既有值写入新版 manifest；[service 单测](https://github.com/qshanx/xiangyang/blob/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0/backend/test/verified-textbook-import.service.spec.ts#L500-L538)验证指纹兼容，[HTTP/PG 回归](https://github.com/qshanx/xiangyang/blob/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts#L355-L379)确认同一输入重放不新增版本、仅图形审核修订会建立新 ready generation。归档记录的定向及隔离 HTTP/PG 通过仅属其历史版本，本轮未复跑。

## 五、AI 功能要核对模型实际收到什么

<a id="lesson-008"></a>

### LESSON-008｜本轮输入匹配当前任务

**通俗地说：** 新一轮任务要核对模型实际收到什么，旧回复和旧材料不能直接代替。

状态：候选；Seen：3×。触发：历史消息封装、结构化换题、教材检索及连续追问变化。

教训：在实际 Provider 边界核对本轮任务、格式要求和正文材料。换题时防止旧回复格式干扰当前题型；追问后续时检查本轮检索正文是否足够，不能默认旧回执仍然适用。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-16 | #1055：结构化换题沿用历史 assistant 回复，模型模仿旧纯文本，初稿或修复稿偏离本轮题型。 | [当日复盘与修复 587e4ec8](https://github.com/qshanx/xiangyang/commit/587e4ec82e35ed31614aaa843d66b4d4872827c6)、[失败上下文对照](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6205971928) |
| 2026-11-11 | #1203：用户原场景是同版英语教材先概括《丑小鸭》、再问后续。隔离回归发现普通入口重放旧教材工具回执，固定指令入口绕过精确检索，两条路径都可能只讲开头。按同一事故记一次。 | [PR #1206 的复现及验证](https://github.com/qshanx/xiangyang/pull/1206)、[修复 6894ecea](https://github.com/qshanx/xiangyang/commit/6894ecea6e61b71a5d164851aa211ab730bd66b7) |
| 2026-12-26 | `step-context-1598`：当前题分步请求混入旧题完整解法，分步指令已在请求中仍提前给出多步。按题卡截取本题材料后，核对提示、错答与追问。 | [复现与改动](https://github.com/qshanx/xiangyang/pull/1598)、[正式站复验](https://github.com/qshanx/xiangyang/issues/1593#issuecomment-7992349088) |

**下次做法（教材追问）：** 按用户原两轮问题和同版教材验证普通及固定指令入口，在模型请求边界核对本轮正文覆盖后续情节、旧回执不作本轮材料，并核对答复保存后的同版来源。#1206 记录的是隔离验证；线上同题及刷新回读须另凭发布版本证据判定。

**2026-11-12 手动复查补充：** [自然续问失败](https://github.com/qshanx/xiangyang/issues/1203#issuecomment-6797396675)及[候选修复记录](https://github.com/qshanx/xiangyang/issues/1203#issuecomment-6797576844)仍是本轮可见的最新后续；项目对话最后两轮也明确三本教材连续解答标准未达成。继续沿用上轮已登记的这组待验材料，未重复计为新的发现日。特定问法曾通过，不能覆盖自然问法的失败；本轮未检验候选工作区或生产环境，保持待验。

**Done right：** 2026-10-16 以固定失败上下文做实际模型因果对照，并用永久 Provider 边界回归保护当前输入、历史数据封装和初稿加一次修复预算（[测试](https://github.com/qshanx/xiangyang/blob/587e4ec82e35ed31614aaa843d66b4d4872827c6/backend/test/wrong-question-dialogue-practice.spec.ts)）。有限模型样本不证明未来零回退；9-28、10-02 的其他模型问题未证明是同一教训的独立复盘，不合并凑数。

## 六、发布前检查实际交付物

<a id="lesson-009"></a>

### LESSON-009｜核对实际归档的依赖与交付命令

**通俗地说：** 从实际发布包检查依赖是否齐全、交付命令能否走完。

状态：候选；Seen：2×（2026-10-21、2026-11-12）。触发：源码归档、解包、构建上下文及相关发布入口变化。

教训：用同一提交生成的实际归档核对构建依赖，并走实际解包及构建入口，检查各步退出结果；开发目录可构建或部分文件已经解包，都不能证明发布脚本能继续执行。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-21 | #1074：macOS 下 git archive 管道在 tar 已解包后仍可能返回 141，pipefail 错误中止前端发布。 | [当日复盘与修复 6c87d469](https://github.com/qshanx/xiangyang/commit/6c87d46988ded6044ce8f721a1d16aa7254f096a) |
| 2026-11-12 | 事件 `frontend-archive-missing-choice-options-1152`：前端已导入共享选项文件，源码发布归档却未带入，正式构建报 TS2307。这是新核实的依赖遗漏，与上行管道退出码事件不同；历史发生日为 11-06，本轮不追补该日计数。 | [#1152](https://github.com/qshanx/xiangyang/issues/1152)、[修复 99f9914b](https://github.com/qshanx/xiangyang/commit/99f9914b076eb16e2b16dba3ed55abe5adaf6de3)、[PR #1153](https://github.com/qshanx/xiangyang/pull/1153) |

**Done right：** 2026-10-21 改为同一 commit 先归档再解包，已有归档上下文回归检查公共契约在包内、backend runtime 和私有输入不在包内（[测试](https://github.com/qshanx/xiangyang/blob/6c87d46988ded6044ce8f721a1d16aa7254f096a/deploy/scripts/frontend-build-context.spec.mjs)）。该记录保留为当时的正确做法，不因本轮重读增加 Seen。

**本轮核对（2026-11-12）：** 修复前 `frontend/src/modules/photo-study.ts` 第 4 行已有导入，而 `deploy/scripts/deploy-domestic-frontend.sh` 的归档清单遗漏该文件；`99f9914b` 只补归档及相关夹具，`68781d04c084d7f9b3e6bed4c416bc9de47750db` 追加原始验收记录。PR #1153 的 head 为后者，合并版本为 `e28626e25a75cbee5e5bc9271c8c2bcb36d123bb`。

- 实际读取的[旧版发布日志](https://github.com/qshanx/xiangyang/actions/runs/42229134655/job/127930382151)在 `2026-11-06T13:55:56Z` 报 `src/modules/photo-study.ts(4,65): error TS2307`，缺失 `photo-choice-options.ts`，退出码为 1。
- 实际读取的[修复后发布日志](https://github.com/qshanx/xiangyang/actions/runs/42236638980/job/127956093914)在 `2026-11-06T14:48:13Z` 记录同一合并版本的前端静态资源发布成功。它证明历史发布修复，不代表完整业务验收或当前生产版本。
- **Done right：** 既有归档检查实际加载归档中的前端消费者，核对共享文件来自同一提交，并排除不相关后端服务和私有输入。[固定版本 Spec](https://github.com/qshanx/xiangyang/blob/68781d04c084d7f9b3e6bed4c416bc9de47750db/docs/specs/2026-11-06-frontend-archive-repair.md)保留修复后 2/2 原始结果，也明确同测试旧版对照未执行及原因。本轮只读这些历史证据，没有重跑部署或业务测试；本轮新增有效复验数为 0，Done right 不增加发现日。
- **旧措施核验与去重：** 旧版本已有归档扫描和消费者加载检查；缺少本次故障之前这些检查在对应提交上的实际执行记录，不能据源码存在认定已执行，更不能推断 Agent 忽略经验。归档遗漏与 LESSON-010 的缓存键遗漏分别影响交付输入和缓存失效；本轮只给 009 补这个新事件，010 不加数。Issue、PR、两个提交及发布日志合并为同一事件；以后重读也沿用这个 ID。

## 七、从真实案例补充的开发经验

以下五条首次在 2026-11-12（Asia/Shanghai）这轮回查中登记，各记一个发现日；历史提交日期不另加次数。来源中的测试与验收只证明各自原版本，本轮检查了差异和断言，未重跑这些业务测试，也未作线上复验。

<a id="lesson-010"></a>

### LESSON-010｜依赖变化后重新判定派生结果

状态：候选；Seen：1×。触发：配置用途、共享依赖、缓存键或能力证明变化。

教训：列出结果真正依赖的输入及使用方，只失效并重算受影响的派生结果；不能用遗漏依赖的指纹继续复用旧证明或旧产物。

2026-11-12 复查确认两处独立缺口：模型用途由聊天改为转写后，原能力指纹未覆盖用途；前端直接使用的共享选项文件未进入构建缓存键。前者在 [9a02f12c](https://github.com/qshanx/xiangyang/commit/9a02f12c9a88a2bcc37a731129a7623277c75bae) 将用途纳入指纹并拒绝非聊天模型，后者在 [e14df9f1](https://github.com/qshanx/xiangyang/commit/e14df9f12052308d2b77cd13d38ccec9fd5988b8) 补齐共享文件依赖。两案同轮发现，Seen 仍为 1。

证据：前者的 PostgreSQL 回归检查用途变化后绑定失效，手工放回旧证明仍被拒绝；后者的构建缓存测试检查共享文件新增、改动导致重建，未变再次命中。前者[历史复审记录](https://github.com/qshanx/xiangyang/blob/9a02f12c9a88a2bcc37a731129a7623277c75bae/docs/acceptance/2026-10-23-issue1082-a0-review.md)明确旧实现负例未运行，不能把静态确认写成运行复现。

<a id="lesson-011"></a>

### LESSON-011｜回读失败保留已确认事实

状态：候选；Seen：1×。触发：写入返回回执后回读失败，或操作结果尚未确认。

教训：成功回执、明确失败和未知结果分开处理；回读失败不清空已确认事实，不以新写入代替结果查询。

2026-11-12 复查 [97aafa0a](https://github.com/qshanx/xiangyang/commit/97aafa0ac211189812c6b14a4bb0d846e491c3c6)：整页题目收录／收藏成功后，批次读取失败会使页面失去成功依据。修复先保存每题成功回执，再同步批次；未知项保留未知，已知成功项可查看，重试按钮只重新读取。

证据：[浏览器回归](https://github.com/qshanx/xiangyang/blob/97aafa0ac211189812c6b14a4bb0d846e491c3c6/frontend/test/photo-agent.browser.integration.spec.mjs)覆盖错题／正确题两个保存入口、连续读取失败、成功数量保留及查看／重读，核对没有额外写入。两入口属于同一事故。此案支持读取结果的区分，未据此声称项目发生过解析或哈希失败被当作空值的事故。

<a id="lesson-012"></a>

### LESSON-012｜默认值保留显式选择

状态：候选；Seen：1×。触发：新入口默认模式、初始化、模式切换及已有记录恢复。

教训：默认只填未指定的内容，入口传入的用户选择和已保存归属必须继续传到实际创建者；默认模式变化不能顺带清空其他字段。

2026-11-12 回查 [a5f3d54d](https://github.com/qshanx/xiangyang/commit/a5f3d54d9de29e6134932f40b8cb3a61ea75361b)：用户从指定错题本进入默认解题，创建批次时却只有收录模式传入目标本，导致归属丢失。修复让创建入口统一传入明确的目标本，无选择时仍保留空值。

证据：[当时验收记录](https://github.com/qshanx/xiangyang/blob/a5f3d54d9de29e6134932f40b8cb3a61ea75361b/docs/acceptance/photo-two-entry/2026-10-05-ui-repair-verification.md#第二轮正式审查指定错题本继承修复)保留旧版指定本失败、修复后 7/7 组件检查通过，覆盖创建、上传、切模式及收录刷新；它明确使用 HTTP 夹具，不能当作真实模型或生产全路径验收。本轮不追补历史发现日。

<a id="lesson-013"></a>

### LESSON-013｜恢复行为先确认历史基准

状态：候选；Seen：1×。触发：用户要求恢复原样、回退界面或恢复先前行为。

教训：先将用户所指时间、截图与实际发布版本对应，再按差异恢复受影响部分；不能任选旧提交并把当时的状态当作用户认可的目标。

2026-11-12 对话中，用户说明待订正宽度应参考昨天修改之前的版本。前一轮却用了更早的全宽布局。核对历史发布基准后，[PR #1214](https://github.com/qshanx/xiangyang/pull/1214) 恢复原 1140px 居中宽度，并保留收藏题与抽屉；[0e73bf96](https://github.com/qshanx/xiangyang/commit/0e73bf96b3934aaf971580347a85b155cccb04d5)移除全宽覆盖，浏览器断言从铺满内容区改为固定宽度、居中、三列及切换后保持。按一次基准选择错误记录，用户随后对留白的讨论不另算事故。

证据边界：PR 正文记录本地 1920px Chrome 使用六道示例题；对话中的生产截图为空列表，只能辅助核对容器布局，不能证明生产有题时的三列布局。这轮只核对记录，不重新宣称线上验收。

<a id="lesson-014"></a>

### LESSON-014｜流式超时区分进展与停滞

状态：候选；Seen：1×。触发：长回答、流式输出、工具调用或跨多层的超时调整。

教训：允许持续输出的请求应按有效进展判断停滞，逐层检查前端、服务和网关的计时条件，同时保留取消、无进展超时及工具预算；仅延长一个总时限不能覆盖整条路径。

2026-11-12 复查 [a1e3aa0d](https://github.com/qshanx/xiangyang/commit/a1e3aa0df16ae0eb9270013c1cacc1b5528a057c)及后续 [7161bdc3](https://github.com/qshanx/xiangyang/commit/7161bdc34929d7416ab37bcf6809ccca14273bbd)：持续输出的 AI 教练回答仍会受固定时间上限截断。后续修复覆盖 Agent runner、HTTP adapter、网关和浏览器，区分正文／工具进展与空心跳，并保留工具预算及取消。这是同一问题链的补全，只记一次。

证据：上述提交含前端超时、runner、gateway 及持久化测试，检查有进展的长流继续、无进展退出和主动取消。近期对话另有未取得服务端日志的线上断流，未证明同因，未并入本条；这些历史测试也不能代替那次线上故障的验收。

## 测试环境与结果复用

两条候选均于 2026-12-12（北京时间）首次复盘，各计一个发现日。下列修正和后续复验不另计。候选只供排查，不新增审核门禁。

<a id="lesson-015"></a>

### LESSON-015｜先确认测试跑在预期环境里

新工作区启动失败时，先区分配置、依赖和监听权限。[启动故障记录](https://github.com/qshanx/xiangyang/issues/1495#issuecomment-7627319376)中，测试误读本地开关与缺少依赖是两个问题。[离线对照](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7642727532)另证实，锁文件和安装记录未变时，旧检查在整包或入口文件缺失后仍报告可复用。该对照不能反推历史缺包的原因。

**Done right**　隔离启动配置，再核对安装记录所列文件并实际加载依赖。[#1501](https://github.com/qshanx/xiangyang/pull/1501) 修正后，两种缺失均拒绝复用，重装可恢复加载，[完整安装仍能复用](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7642997303)。安装检查通过后仍要重走原失败步骤。

<a id="lesson-016"></a>

### LESSON-016｜重跑前先看哪些输入变了

同一代码树再次执行时，先区分强制检查、有效输入变化和缓存未命中。[#1501 合入后的配置报告](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7643345807)仍为 `external-input`。仅凭这个原因码无法确定具体变量。复用整次提交证明时，若根本没进入配置阶段，也不能算作该阶段命中。

**Done right**　先核对测试进程实际接收的输入。配置脚本已清除的发布参数不影响测试。[#1503 的复验](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7644071517)进一步确认，只有缺少 `GIT_CONFIG_COUNT` 时才可忽略残留编号项。有效的外部配置仍阻止复用，仓库内技能链接的目标内容变化仍触发重跑。

[#1503 合入首轮](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7644370753)只证实配置结果已存储。同版另一次本地对照中，两轮计划和环境指纹一致，第二轮 `reused / hit` 的来源日志指回第一轮。[#1530 的后续实测](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-7668844909)也记录了配置命中，归档和隔离数据库检查仍各自执行。两次对照均不能推断其他组件的复用效果。

<details>
<summary>核对全部索引、验收入口及原有来源</summary>

在当前版本仓库根目录执行。只读本地文件，不替代行为验收。

```bash
node --input-type=module <<'NODE'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(p,'utf8')
const source = read('docs/agents/pr-review-lessons-evidence.md')
const ids = (s,re) => [...s.matchAll(re)].map(m=>m[1]).sort()
const table = ids(source,/^\| LESSON-(\d{3}) \|/gm)
assert.ok(table.length>=28)
assert.deepEqual(table,[...new Set(table)])
assert.deepEqual(ids(source,/^### LESSON-(\d{3})｜/gm),table)
assert.deepEqual(ids(source,/<a id="lesson-(\d{3})"><\/a>/g),table)
assert.deepEqual(ids(read('LESSONS.md'),/\b(\d{3})\b/g),table)
assert.deepEqual(ids(read('skills/xiangyang-scenario-verification/SKILL.md'),/^- (\d{3}) /gm),table)
for (const [n,c] of [['015','7642727532'],['016','7644370753']]) {
  const section=source.split('### LESSON-'+n+'｜')[1].split(/^#|^<details>/m)[0]
  assert.ok(section.includes('/issues/1085#issuecomment-'+c))
  assert.ok(source.split('| LESSON-'+n+' |')[1].split('\n')[0].includes('| 候选 |'))
}
console.log(table.length,'项索引一致')
NODE
```

</details>

## 2026-11-12 本轮回查范围与续查位置

- 轮次：`2026-11-12-magpie-principles`；固定主线 `7ebe15c95e4486ed5509ba57674b3829c29979cb`，更新前 PR #1211 head `5d612f7cdbd666020741cef934e5b8a81d84a5ca`。先筛选 2026-10-22 至本基线的 425 个非合并提交标题，再按相关性读取差异及验证材料；不代表逐个审查了 425 个实现。
- 差异选查：`0da3f0d88ad01a41d8beb967802077bac5a507b7`、`9a02f12c9a88a2bcc37a731129a7623277c75bae`、`e158f1df94a89fcba88d69f9d2b53c6f6849f3c0`、`e14df9f12052308d2b77cd13d38ccec9fd5988b8`、`97aafa0ac211189812c6b14a4bb0d846e491c3c6`、`7161bdc34929d7416ab37bcf6809ccca14273bbd`、`0e73bf96b3934aaf971580347a85b155cccb04d5`；沿默认值线索回查 `a5f3d54d9de29e6134932f40b8cb3a61ea75361b`。相近的本地重试状态保留、编辑快照保护已有 LESSON-002/003，不另建经验或增加 Seen。
- 对话各读最近 10 轮：`减少错题本和 AI 教练测试`（`01a1b3da-b76d-7390-bad0-d14cb31ed9e1`，从 `01a1cde2-1bfd-7cc2-84f3-5be0087534b5` 至 `01a1ce02-dffc-74c0-80ab-88086c0e401b`）；`梳理 AI 教练优先处理事项`（`01a1b0d3-87ca-7692-8c87-d91f2b9b4c17`，从 `01a1b1a5-9fe8-7512-9c9a-6de6c210f714` 至 `01a1cab4-be75-74b0-afeb-69a717254b52`）；`检查聊天 Agent 的剩余问题`（`01a1baf3-0279-7082-bce5-023dea89d513`，从 `01a1be1e-f8b6-7700-9405-bf61e14618a9` 至 `01a1cae6-4ed8-78a1-aac4-5f78a7d225b6`）。更早分页未读；列表标题与摘要未当作对话证据。
- 对话只用于确认用户意图和定位记录。Agent 的完成说明需交叉核对差异与验收材料；自然问法追问仍失败的线索见 [#1203 后续记录](https://github.com/qshanx/xiangyang/issues/1203#issuecomment-6797576844)，候选修复未纳入本基线，不记作已修好。#1030 的人工复核与生产导入仍属待验工作，不把未完成任务自动归为新错误。
- 借鉴 [Magpie 代码规范](https://github.com/yetone/magpie/blob/main/docs/code-standards.md) 的四个方向：同类入口归入已有 LESSON-004（并参考 008）；依赖与派生结果为 010；读取未知为 011；默认值为 012。新增 013、014 来自本项目回查。经验正文使用本项目已证实的适用范围，不把来源文章当作本项目事故证据。
- 后续优先核对上述未验线索及主线基线之后的变更；未展开的其余提交、更早对话和 PR 全部评论仍未覆盖。原九条历史计数及正式规范不变；新增五条只作开发排查提示，不建立新审核门禁、不自动扩大测试。

## 2026-11-12 夜间流程手动试跑

- **轮次与执行方式：** `2026-11-12-nightly-manual-01`，Asia/Shanghai。按当前 `automation-7` 的提示词和当前安装的 `docs-governance:lessons-loop` 手动执行一轮；不是调度器触发，没有改变每日 23:00 的任务。先读项目入口、两份文档及上轮记录，再核对真实材料并写入以下结果。
- **固定基线：** 本轮重新 fetch 远端 main 后，`origin/main` 与独立工作区 HEAD 均为 `3c583f46abf1c5c8802f371a9b5d337bda1539ea`。分支 `codex/lessons-loop-manual-20261112`，工作区 `/private/tmp/xiangyang-lessons-manual-20261112`；试跑结束时只改根 `LESSONS.md` 和本来源文档，尚未提交；后续交付状态以承载本记录的 PR 和主线版本为准。
- **预算与实际范围：** 核对上轮基线 `7ebe15c95e4486ed5509ba57674b3829c29979cb` 至本轮基线的 14 个提交标题、13 文件差异清单，展开其中 CI 分类和审查入口及测试差异；它们属于 PR #1211 的经验文档接入，未据此新增事故。深查 1 组尚未登记的历史发布故障（#1152、PR #1153、修复及其后证据提交、两次发布日志），续查 1 组待验线索（#1203 的最后两条评论与相关对话最后两轮）。未穷尽其余历史代码或 PR 讨论。

### 真实材料与处理结果

| 对象 | 固定位置／修订 | 本轮结论与下一轮位置 |
|---|---|---|
| 发布归档遗漏 | #1152 正文 `updated_at=2026-11-06T14:50:23Z`；读到的全部 5 条评论：6686722476、6686976533、6687224062、6687383475、6687665213；连接器未提供各评论更新时间 | 确认一个新独立案例，归并 LESSON-009；后续需比较正文与各评论内容，不能只按最后评论 ID 跳过编辑 |
| 修复与发布 | `99f9914b076eb16e2b16dba3ed55abe5adaf6de3` 及其父版本；`68781d04c084d7f9b3e6bed4c416bc9de47750db`；PR #1153 `updated_at=2026-11-06T14:42:38Z`，head 为 `68781d04`；运行 42229134655 / 42236638980 的发布 job 日志 | 核对差异、验收材料及真实失败／成功日志；PR 评论与 review 全时间线未展开，不推进其检查点 |
| 自然语言续问 | #1203 评论 6797396675、6797576844；均属上轮已记录的自然续问线索；连接器未提供评论更新时间 | 未出现可判定修复上线的新证据；LESSON-008 保持 2 日，不重复计数，不写成已修好 |
| 用户目标与任务状态 | “梳理 AI 教练优先处理事项”会话 `01a1b0d3-87ca-7692-8c87-d91f2b9b4c17`；回读 `01a1cab2-c7a9-75c2-9294-9c59f09dbefc`、`01a1cab4-be75-74b0-afeb-69a717254b52` 两轮的用户消息与最终答复 | 用户要求三本教材连续正常解答；记录仍承认英语未通过。是上轮已读材料，续查位置不前移；更早分页保持未覆盖 |

**归并与计数：** 正文只补充发布经验中的“核对实际归档所需共享依赖”；不新增经验编号。009 的发现日集合为 `{2026-10-21, 2026-11-12}`，Seen 由 1 改为 2；其余十三条的状态、证据和发现日数不变。同一事故的 Issue、PR、提交和日志不分别计数；此次历史案例不回填 11-06 为发现日。正确做法和历史成功运行不算本轮有效复验。

**升级判断：** 本轮没有新达到三个发现日的候选。001 已转正且没有新适用范围，不重复提出相同建议。来源顶部的旧措辞同步明确为“三日触发建议”，不自动改正式规则或增加门禁。

**待查与边界：** #1203 仍需候选实际发布版本及原自然问法的线上复验；#1030 人工复核／生产导入本轮未展开，保留上轮待验状态。除上述对象外的历史提交、更早对话、其他 PR 评论和生产数据未查，不把未完成工作本身当作错误。试跑结束时两份输出尚未进入主线；只有核对到包含本轮记录的已合并版本后，定时任务才采用以下续查位置。

**实际检查结果：通过。** 正文没有案例、编号、次数、状态或 HTML 标记，只更新一段经验；来源索引与 14 个条目的状态和计数一致，只有 009 的发现日数由 1 改为 2，008 的待验记录未重复计数。原有证据链接全部保留，两份文档的 5 处直接本地链接及显式锚点可读；只有目标两文件发生修改，`git diff --check` 通过。此检查证明本轮输出格式与记录一致性，不证明历史业务本轮复验、调度器触发或长期效果。

**本轮读取的流程版本：** 提示词 SHA-256 `8b9d502950c119856a6a0d9c86d65aebf90ab56c96e4399aed4b4a908f76e79c`；`SKILL.md` 为 `7ca111e3cde7132db181a1c7fb8031ac2c91725d3eca107546ee00f5c31d1ae8`；`records.md` 为 `f0a252f778f4c97e8d4035461f4eca9059814c001306a6881e9353fb095a6759`。


### 下一轮接续

本轮 ID 为 `2026-11-12-nightly-manual-01`。合入后，夜间复盘先读取最新主线中的本来源文档；有更新轮次就续接其记录，不固定重跑本轮。主线增量从已检查基线 `3c583f46abf1c5c8802f371a9b5d337bda1539ea` 之后核对；发布本轮文档本身不算新的问题事件。

- `frontend-archive-missing-choice-options-1152` 已归入 LESSON-009。重读其提交、Issue、PR 或发布日志不再次增加 Seen；正文或评论出现有意义的修改时再核对，沿用同一事件 ID。
- 优先续查 #1203 的后续发布与原自然问法验收，以及 #1030 尚未展开的人工复核／生产导入记录。缺少新证据就保留待验，不将上轮候选测试通过改写为线上修复。
- 上表未读的 PR review、较早对话及历史提交仍未覆盖；新增、修订内容分别按来源推进检查点，不用本轮结束时间跨过未读材料。


## 2026-11-18 交付复盘

- 范围为北京时间 2026-10-19 14:36:25 至 11-18 14:36:25。核对 GitHub 中该窗内开出、合并、关闭或更新的 147 个 PR，146 个合并与主线第一父链逐项对齐。按耗时和事件线索深查相关评论、差异及发布日志。基线 `e31720e4f88b655deadbf7423b415e8838c635f1`。历史本机发布、早期聊天和全部 PR 行级讨论仍无完整清单。
- LESSON-001 新增一个独立发现日。#1233 已将固定五题录入 Skill；本轮补入需要对应环境的原始失败复验，避免把受控回放覆盖率作为真实模型或真机结果。#1227 的手机前后端版本错配与裁图重叠分别有原始反馈和局部复现，支持补充同一 Skill 的预检及样本约定；两条线索不额外增加发现日。[上传回执缺字段](https://github.com/qshanx/xiangyang/issues/1227#issuecomment-6892706554) · [真机反馈与复现边界](https://github.com/qshanx/xiangyang/issues/1227#issuecomment-6965737692)。
- 长尾 PR #1136 在首日多次补齐原始回执，之后近两周才同步主线及合并；时间线没有足够记录归属等待。#1084 有明确浏览器超时和输入漂移拒签。已有定向复核和同树证明复用，最小改动是在[任务工作流](ai-task-workflow.md#阻塞与停止条件)记录可接续的阻塞、实际版本和失败阶段，复用原报告。#1152 已归入 LESSON-009，重读不增加 Seen。[#1136](https://github.com/qshanx/xiangyang/pull/1136) · [#1084 CI](https://github.com/qshanx/xiangyang/issues/1082#issuecomment-6397286434) · [#1152](https://github.com/qshanx/xiangyang/issues/1152)。
- 复查位置为本轮固定主线及上述外部记录。文档接入可以核对原失败与适用反例，后续以真实任务是否发现错配、保留首答和减少重复 CI 复验。此次未运行生产专项或重新执行历史 CI，有效复验次数保持原记录。


## 2026-12-26 工程复盘与续查位置

北京时间 11 月 18 日 14:36:25 后至 12 月 26 日 02:42:32（含 #1600），按合并时间去重扫描 290 个 PR 正文，均有“关联 #”格式，提及 121 个不同编号，60 个编号关联多次。175 份正文命中返修、复现、回滚或未验等筛查词，不能当作缺陷数。未逐单核对全部关联有效性、差异、评审与录像。另按下面的链接补读上线反馈。以本段截止时刻续扫合并记录，旧单后续评论继续独立补查。

新条目均为本轮发现的候选，日期 2026-12-26，各计一个发现日。编号与首个 PR 组成事件索引；同一提交的不同失效行为分别核对，同一行为的返修不重复计数。以下检查是下次验收建议，非本轮业务复测。历史阶段数据只代表当时记录。

- 008 新增独立事件，累计三个发现日，提请评估“切题隔离旧上下文、同题保留必要材料”。未自动转正。#1255 为 #1203 后续，未重复计数。
- Done right：[#1498](https://github.com/qshanx/xiangyang/pull/1498) 保留首次日志，只对明确浏览器启动故障受控重跑；[#1534](https://github.com/qshanx/xiangyang/pull/1534) 将发布变量与测试指纹隔离，作为 016 的正例。[#1441](https://github.com/qshanx/xiangyang/pull/1441) 先保留旧版，等学生再次确认再切换有效收藏。以上不加 Seen。
- 既有 001 记录的是测试未触达行为；本轮 #1600 有本地追问测试，单凭生产失败不能推断未测试。保留 001 原计数。待查早期未读评审、#1030 和后续生产回执。

<a id="lesson-017"></a>

### LESSON-017｜证据不足只限制依赖它的动作

候选 · Seen 1× · [#1467](https://github.com/qshanx/xiangyang/pull/1467)、[#1488](https://github.com/qshanx/xiangyang/pull/1488)

完整题面缺参考答案被拒，反过来缺阅读原文却能显示讲解。两种缺失对应不同前置条件。

**下次检查（拍题验收 Skill）**　对照空参考、无效非空参考和缺题面三组输入。完整题面可依规进入辅导，缺必要原文先补拍，不能编造。

<a id="lesson-018"></a>

### LESSON-018｜保留首答事实与回执归属

候选 · Seen 1× · [#1299](https://github.com/qshanx/xiangyang/pull/1299)、[#1493](https://github.com/qshanx/xiangyang/pull/1493)

同题多次提交需要分别显示判分；首答中断后用判分完成时间会混淆首次受理时点。

**下次检查（持久化回归）**　同题提交两次，中间断线重试并重进，按题、轮次和请求回读答案、反馈与首次受理时间。旧记录缺时间就保留未知。

<a id="lesson-019"></a>

### LESSON-019｜数值、单位与量纲一起判

候选 · Seen 1× · [#1588](https://github.com/qshanx/xiangyang/pull/1588)

100 米用时 20 秒，回答 5 千米每小时曾被判对且允许完成。数字相同掩盖了单位错误。

**下次检查（确定性测试）**　对照 5 米每秒、18 千米每小时和 5 千米每小时，区分题目指定单位与可等值换算。核对判分与完成资格。

<a id="lesson-020"></a>

### LESSON-020｜发布学习结果时核对逐题事实

候选 · Seen 1× · [#1433](https://github.com/qshanx/xiangyang/pull/1433)

教师首次公布评分后，逐题作答未进入可追溯的学习事实表。总分可见无法证明每题都已写入。

**下次检查（数据库集成测试）**　以冻结卷、提交答案和最终评分逐题回读，包括满分题。再公布一次核对没有重复记录。

<a id="lesson-021"></a>

### LESSON-021｜来源卡必须支持当前结论

候选 · Seen 1× · [#1528](https://github.com/qshanx/xiangyang/pull/1528)

回答教材未收录某日期，却附上无关导读页，刷新后依旧存在。引用选择未覆盖该否定表述。

**下次检查（教材验收 Skill）**　比较教材没写、教材证明否定结论、原文直接引语三类回答，分别核对正文、来源页及刷新结果。禁止按一个否定词删除全部来源。

<a id="lesson-022"></a>

### LESSON-022｜过期重框也要更新实际题图

候选 · Seen 1× · [#1519](https://github.com/qshanx/xiangyang/pull/1519)

批次到期后补齐题面仍待核对，扩框后旧裁图可能仍缺配图。

**下次检查（拍题验收 Skill）**　在过期批次扩大框选并重进，核对预览、原答和题卡身份。配图仍无法确认时继续待核对。

<a id="lesson-023"></a>

### LESSON-023｜校验既要拦错也要允许正确追问

候选 · Seen 1× · [#1600](https://github.com/qshanx/xiangyang/pull/1600) · [正式站原路径](https://github.com/qshanx/xiangyang/issues/1591#issuecomment-8079734406)

固定五题和本地换边测试通过；上线后原题可用，三种换边追问均未得到答复。第一问未写入，不能判定后续是否正确继承条件。

**下次检查（真实模型验收）**　同一会话依次试改一边、再改另一边、回到原题；每轮分别验算、检查有无回复及保存次数。另用错单位和旧条件作反例。

<a id="lesson-024"></a>

### LESSON-024｜工具只覆盖部分要求时单验剩余部分

候选 · Seen 1× · [#1601](https://github.com/qshanx/xiangyang/pull/1601) · [中位数复验](https://github.com/qshanx/xiangyang/issues/1500#issuecomment-8073909773)

正式站原七列表和改数通过，额外要求中位数时出现错误结论。仅验证工具支持的表格无法覆盖扩展要求。

**下次检查（工具与模型联合验证）**　同一数据分别要求基础表、附加列、只给提示。逐列独立验算，核对工具未处理的部分和刷新后的结论。

<a id="lesson-025"></a>

### LESSON-025｜测试夹具要跟上运行依赖

候选 · Seen 1× · [#1445](https://github.com/qshanx/xiangyang/pull/1445)、[#1461](https://github.com/qshanx/xiangyang/pull/1461)

快捷方式测试依赖实现字符串，独立加载器遗漏新导入。另一套隔离报告库漏跑迁移，五项读写失败。

**下次检查（测试基础设施）**　分别执行真实路由守卫与从历史库升级的报告用例，检查模块接线及迁移清单。不要为了变绿而降低行为断言。

<a id="lesson-026"></a>

### LESSON-026｜空流、未判定和答错要分别验证

候选 · Seen 1× · [#1353](https://github.com/qshanx/xiangyang/pull/1353)、[#1488](https://github.com/qshanx/xiangyang/pull/1488)

坐标旋转题正确首答曾保存为暂未判定；另有带图学习地图遇空流中断。两者都不能推断学生答错。

**下次检查（故障注入与业务验收）**　对照条件完备且唯一、条件不足、服务空流三种输入。检查失败阶段、首答是否保留及允许的恢复操作。


## 2026-12-26 反馈与审核补查

合并断点为北京时间 13:33:50。复用 11 月 18 日 14:36:25 之后的 290 个合并正文并核对 12 月 25 日起合并查询，没有晚于上轮断点的新合并。121 个关联编号，缺格式 0，关键词命中 175，均不代表事故数量。补查 12 月 25 日起更新的 13 个 Issue，取其中 12 月 24 日 UTC 起更新的 114 条评论及 #1603、#1604 共 5 条审核讨论。以上轮断点 02:42:32 为界，增量为 48 条 Issue 评论和 5 条审核评论。按 URL 去重，编辑按更新时间计算。未全量回查 121 个编号的历史评论、录像或全部差异，不据此计算通过率。

### 保持跟进

- 023 / [#1591](https://github.com/qshanx/xiangyang/issues/1591#issuecomment-8085532400) 已有候选验证。[#1604 多问小结](https://github.com/qshanx/xiangyang/issues/1591#issuecomment-8085640991) 仍发现分问指向错误。保留首次失败，待修订版本、复核和同路径正式复验。
- 024 / [#1500](https://github.com/qshanx/xiangyang/issues/1500#issuecomment-8084098191) 转 [#1602](https://github.com/qshanx/xiangyang/issues/1602#issuecomment-8085306498)。#1603 旧头四条审核讨论未解决，新工作树局部结果不代替发布验收。
- 026 / [#475](https://github.com/qshanx/xiangyang/issues/475#issuecomment-8073909446) 有单次未出卡，换问法成功不能覆盖首次结果。未证实为空流，暂不增加 Seen。
- 继续追踪 #1543、#1085 及旧单 #1030、#1203。反馈和审核只完成以上专项，后续从原单与旧待验清单继续，不能按合并断点截断未结事项。

<a id="lesson-027"></a>

### LESSON-027｜重试成功后同步更新所有可见状态

候选 · Seen 1× · 2026-12-26 · report-retry-1543 · [正式站](https://github.com/qshanx/xiangyang/issues/1543#issuecomment-8080310668) · [本地对照](https://github.com/qshanx/xiangyang/issues/1543#issuecomment-8081075660)

报告重试已能下载，旧聊天提示仍写失败，刷新才一致。卡片与消息显示不同步，未验证下载内容。受控对照已更新提示，仍需确认真实路径。验收同时看卡片、正文、引用操作、重进和无卡反例。

<a id="lesson-028"></a>

### LESSON-028｜对照实际差异核对定向测试选择

候选 · Seen 1× · 2026-12-26 · suite-selection-1598 · [阶段报告复查](https://github.com/qshanx/xiangyang/issues/1085#issuecomment-8081149383)

服务与会话实现同时改动，定向阶段只选到呈现测试。实际选择与登记套件不同，不能推断其他阶段未测。用同一差异核对计划、实际运行清单与日志，检查无关改动不会扩大范围。

### 保护措施

[按编号执行](../../skills/xiangyang-scenario-verification/SKILL.md)覆盖 001–028。008、019、023 新增[计算层回归](../../backend/test/photo-review-lessons.spec.ts)，008 的模型输入仍需原有 structured-presentation 用例与真实对话。003、006、007、011、018、020、024 可用[脱敏记录检查](../../skills/xiangyang-engineering-retrospective/verify.mjs)核对部分结果。暂不自动转正或增加门禁。
