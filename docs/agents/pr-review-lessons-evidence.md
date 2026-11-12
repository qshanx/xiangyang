# 工程经验复盘证据

此文件保存经验的案例、复盘、计数和详细证据；开发前的可执行经验见 [LESSONS.md](../../LESSONS.md)。正文中的 HTML 注释保留原 LESSON 编号，便于按本文件追溯。

维护时，先从具体事故提炼出同类任务可复用的判断与做法：去掉项目名、事故名和提交号后，经验仍应说明何时适用、如何行动及为什么。`LESSONS.md` 每条保留简短原则和必要条件；具体案例、修复经过、验收状态与计数写在本文件，避免把缩短的事故报告当成经验。

2026-11-12 阅读整理：将用户原路径与两轮追问的提醒前置，收窄 LESSON-008 到本轮输入与旧上下文的错配、LESSON-009 到归档交付命令。复用下列已确认案例；开头的用户场景提示与 LESSON-008 引用同一事故，不新增事件或发现日，不变更正式规则。

关联 #1078。这里记录工程复盘经验，与学生业务的错题本无关；正式审核入口见 [自动独立 PR 审查](pr-agent-review.md)。本轮于 2026-10-22 回溯核对，历史证据基线为 `76ffcd5d`；日期来自下列当日复盘记录，不把 commit 时间当作复盘时间。

## 记录、计数与转正

- 复盘关注修复后返工、不该合入的变更、验证未触达目标三类事件；值得复用的正确做法另记 **Done right**。
- **Seen** 只累计同一教训在 Asia/Shanghai 不同自然日发生的独立问题复盘。同日多轮只记一次；同一事故的连续补丁、重复归档、分支继承或合并不重复计数。只有 commit、没有可确认的问题复盘日时记为待核线索，不增加 Seen。
- Done right 有自己的日期和证据，不作为重犯次数。计数是已确认的下限，不表示穷尽全部历史。历史执行结果只证明其原版本与声明范围，本轮未重跑这些业务测试。
- 同一教训达到三个不同复盘日后，先核对事件独立性，再纳入正式规范；错题本仅保留摘要、证据和规范指针，不重复维护条款。本次仅 LESSON-001 已获转正授权，其余均保留候选。
- 候选是按变更触发的检查线索，不能仅凭候选身份新增 PR 阻断；若发现违反已有标准、已批准 Spec 或实际缺陷，按其原依据报告。已有正式规则不会因本表 Seen 不足而失效。
- 新事件沿用稳定 ID，补日期、错误原因、commit／Issue 和可复核材料，再重算 Seen；无证据不加数。仍由现有任务复盘及 PR 流程维护，本次没有启用夜间自动任务。

| ID | 摘要 | 状态 | Seen |
|---|---|---|---|
| LESSON-001 | 测试实际触达目标动作、分支与完成后状态 | 已转正 | 3× |
| LESSON-002 | 旧异步操作失效后停止整条副作用链 | 候选 | 2× |
| LESSON-003 | 重试复用原请求快照 | 候选 | 1× |
| LESSON-004 | 共享判定覆盖最终保存者 | 候选 | 1× |
| LESSON-005 | 读取和写入均检查当前角色及目标资源授权 | 候选 | 2× |
| LESSON-006 | 恢复覆盖已持久化、尚未完成的中间态 | 候选 | 2× |
| LESSON-007 | 幂等指纹升级验证历史重放 | 候选 | 1× |
| LESSON-008 | 本轮输入匹配当前任务，避免旧上下文干扰 | 候选 | 2× |
| LESSON-009 | 从源码归档验证实际交付命令 | 候选 | 1× |

<a id="lesson-001"></a>

## 一、测试要覆盖用户真正关心的行为

### LESSON-001｜测试实际触达目标行为

**通俗地说：** 测试变绿之前，要确认真的做了要保护的操作，并检查完成后的结果。

状态：已转正；Seen：3×。触发：修复缺陷，或新增、修改、删除回归测试及其夹具。

教训摘要：测试标题和绿色结果不能代替目标行为证据；正式条款只维护在 [回归行为证据](spec-contract.md#regression-behavior-evidence)。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-09 | #984：旧 worker 保护测试未实际使用旧 token 写入，原通过标题不能证明拒绝旧写入。 | [当日复盘](https://github.com/qshanx/xiangyang/blob/205e659212fd161389b1f0a2c8ee7c002082e0a3/PROJECT_LOG.md)、[补测 fff17851](https://github.com/qshanx/xiangyang/commit/fff17851ef76376c3bd061fc66d8dec9a2fe7244) |
| 2026-10-11 | #998：Mock 同题干回执耗尽，另一种失败掩盖真正的 needs_review 恢复分支。 | [当日复盘与修复 3dfbe00e](https://github.com/qshanx/xiangyang/commit/3dfbe00e6280fdb1b62069111ac8a0626d527142) |
| 2026-10-15 | #1055：CI 全绿，但暂停场景仅断言恢复前，漏掉恢复后和刷新后的聊天草稿丢失。 | [当日复盘与修复 bd758f31](https://github.com/qshanx/xiangyang/commit/bd758f31a8267dffc2ac172dae57c34e700b5ab8) |

**Done right：** 10-09 用最新 stateVersion 配旧 token 实际调用 writeArtifacts，断言 409、零产物和指针不变（[测试](https://github.com/qshanx/xiangyang/blob/fff17851ef76376c3bd061fc66d8dec9a2fe7244/backend/test/document-version-write-cutover.spec.ts)）；10-11 为目标失败准备足量响应并拒绝未配置请求（[测试](https://github.com/qshanx/xiangyang/blob/3dfbe00e6280fdb1b62069111ac8a0626d527142/backend/test/photo-source-first.postgres.integration.spec.ts)）；10-15 增加恢复及刷新后的草稿断言，保留同例旧行为 4 项目标失败及修复后 9/9 的原记录（[测试](https://github.com/qshanx/xiangyang/blob/bd758f31a8267dffc2ac172dae57c34e700b5ab8/frontend/test/photo-practice-cards.browser.integration.spec.mjs)）。这些是历史专项证据，不是本轮或线上复验。

## 二、切换和重试时保护当前操作

### LESSON-002｜旧异步操作失效后停止副作用链

**通俗地说：** 用户切换页面或会话后，旧请求及其后续动作不能覆盖新的状态。

状态：候选；Seen：2×。触发：异步请求、切换任务／会话、页面卸载、排队命令及 catch/finally 清理。

教训：请求过期后，后续回调、读取、写入和 URL 更新都要核对原操作身份；仅丢弃首个响应不足以保护新页面。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-09-10 | #581：切换模型后，旧会话列表响应将新选择覆盖为旧模型。 | [原因、原样复现及修复](https://github.com/qshanx/xiangyang/blob/1be75b5b9cd98cd7eb49561f5af8c80bdcca5a20/docs/specs/2026-09-10-chat-model-selection-race.md) |
| 2026-10-06 | #1013：离开／重入后，旧 plan 删除新 roundId，旧 start 响应改写新 URL；同日卸载及队列补修合并计一次。 | [当日复盘与修复 4cfe6512](https://github.com/qshanx/xiangyang/commit/4cfe651256e4b356dc857c40f0c027e8071277ec) |

**Done right：** 2026-09-13 #618 将 run/cancel/dispose、流读取取消和操作代次集中管理，并覆盖卸载、取消和交错回调（[验收边界与测试入口](https://github.com/qshanx/xiangyang/blob/b75d60e64905f8dbef02ea971de468c3a332394d/docs/acceptance/2026-09-13-wrong-question-stream-618.md)）。该日作为正确做法，不计第三次问题复盘；浏览器使用合成服务端状态，不证明真实模型或线上效果。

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

### LESSON-004｜共享判定覆盖最终保存者

**通俗地说：** 多个环节共用判断规则时，要检查最终保存的地方是否也遵守。

状态：候选；Seen：1×。触发：判重、准入、身份或有效性规则有多个调用方，尤其涉及生成与最终保存。

教训：沿调用链核对最终状态所有者使用同一业务判定，并在实际保存路径验证正反例，不能只测共享 helper。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-16 | #1055：分析层已允许同题干、不同选项，保存 owner 仍按题干拒绝合法新题；同日连续修复只计一次。 | [当日复盘与修复 7272533c](https://github.com/qshanx/xiangyang/commit/7272533cfbd53e5d08bb21c5ad81484c9f85685d)、[实际验收记录](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6206642611) |

**Done right：** 2026-10-16 将完整题目判重留在既有练习模块供分析与保存两处消费；owner 正向用例在旧代码精确失败，同时保护旧题关闭、评估不追加及唯一重放（[测试](https://github.com/qshanx/xiangyang/blob/7272533cfbd53e5d08bb21c5ad81484c9f85685d/backend/test/wrong-question-dialogue-practice.spec.ts)）。本轮未复跑；10-13 集成线索不足以另计一次。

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

### LESSON-006｜恢复覆盖已写入但未完成的窗口

**通俗地说：** 操作中途已经写入部分数据时，要验证中断后可以安全恢复。

状态：候选；Seen：2×。触发：多步持久化、任务租约、回执、版本晋升及中断恢复。

教训：在写入完成标记之前注入中断，核对重试不重复写、不误报完成，也不让旧执行者继续提交。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-07 | #984：回执已落盘、恢复记录尚未建立的窗口会破坏恢复；同日四段与三角形入口的补修合并计一次。 | [复盘归档 7e900088](https://github.com/qshanx/xiangyang/commit/7e9000885814a74587ca1dde95f96fb45d333e93)、[修复 932c90b7](https://github.com/qshanx/xiangyang/commit/932c90b700c919f4048a8a775e36ba4b88b9fe6f) |
| 2026-10-21 | #1074：产物写入后、promotion 前 worker 中断，过期租约恢复若复写原 generation 会撞到不可变产物。 | [当日复盘与修复 e93bda59](https://github.com/qshanx/xiangyang/commit/e93bda596305a6303aab6b758fccf4bab9084694) |

**Done right：** 10-07 对真实临时私有根注入提交后 disconnect，按同回执恢复并检查再次重试零文件／数据库写入（上述复盘归档）；10-21 实际隔离 PostgreSQL/Nest HTTP 覆盖产物后中断、租约过期、新 generation 恢复及旧版本保留（[测试](https://github.com/qshanx/xiangyang/blob/e93bda596305a6303aab6b758fccf4bab9084694/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts)）。9-20、10-03 仅 commit 线索不计 Seen；历史合成验收不证明生产内容入库。

### LESSON-007｜指纹升级保留历史幂等身份

**通俗地说：** 调整数据指纹后，要检查旧记录重新提交时是否仍能识别。

状态：候选；Seen：1×。触发：哈希、序列化、manifest／metadata 字段或幂等键升级。

教训：用升级前的成功记录重放相同输入，确认仍复用原身份；真正业务内容变化才应建立新版本。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-21 | #1074：修改 canonical identity 会使历史成功回执失去原身份；同日图形修订、指纹纠正及后续重放补修不重复计数。 | [修复 2bb5e10c](https://github.com/qshanx/xiangyang/commit/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0)、[当日复审归档 bed3e649](https://github.com/qshanx/xiangyang/commit/bed3e6491e28aeada0ec0fc0f77782314e585e88) |

**Done right：** 2026-10-21 保留升级前 JSON.stringify(parsed) 的计算时机和摘要，把既有值写入新版 manifest；[service 单测](https://github.com/qshanx/xiangyang/blob/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0/backend/test/verified-textbook-import.service.spec.ts#L500-L538)验证指纹兼容，[HTTP/PG 回归](https://github.com/qshanx/xiangyang/blob/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts#L355-L379)确认同一输入重放不新增版本、仅图形审核修订会建立新 ready generation。归档记录的定向及隔离 HTTP/PG 通过仅属其历史版本，本轮未复跑。

## 五、AI 功能要核对模型实际收到什么

### LESSON-008｜本轮输入匹配当前任务

**通俗地说：** 新一轮任务要核对模型实际收到什么，旧回复和旧材料不能直接代替。

状态：候选；Seen：2×。触发：历史消息封装、结构化换题、教材检索及连续追问变化。

教训：在实际 Provider 边界核对本轮任务、格式要求和正文材料。换题时防止旧回复格式干扰当前题型；追问后续时检查本轮检索正文是否足够，不能默认旧回执仍然适用。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-16 | #1055：结构化换题沿用历史 assistant 回复，模型模仿旧纯文本，初稿或修复稿偏离本轮题型。 | [当日复盘与修复 587e4ec8](https://github.com/qshanx/xiangyang/commit/587e4ec82e35ed31614aaa843d66b4d4872827c6)、[失败上下文对照](https://github.com/qshanx/xiangyang/issues/1055#issuecomment-6205971928) |
| 2026-11-11 | #1203：用户原场景是同版英语教材先概括《丑小鸭》、再问后续。隔离回归发现普通入口重放旧教材工具回执，固定指令入口绕过精确检索，两条路径都可能只讲开头。按同一事故记一次。 | [PR #1206 的复现及验证](https://github.com/qshanx/xiangyang/pull/1206)、[修复 6894ecea](https://github.com/qshanx/xiangyang/commit/6894ecea6e61b71a5d164851aa211ab730bd66b7) |

**下次做法（教材追问）：** 按用户原两轮问题和同版教材验证普通及固定指令入口，在模型请求边界核对本轮正文覆盖后续情节、旧回执不作本轮材料，并核对答复保存后的同版来源。#1206 记录的是隔离验证；线上同题及刷新回读须另凭发布版本证据判定。

**Done right：** 2026-10-16 以固定失败上下文做实际模型因果对照，并用永久 Provider 边界回归保护当前输入、历史数据封装和初稿加一次修复预算（[测试](https://github.com/qshanx/xiangyang/blob/587e4ec82e35ed31614aaa843d66b4d4872827c6/backend/test/wrong-question-dialogue-practice.spec.ts)）。有限模型样本不证明未来零回退；9-28、10-02 的其他模型问题未证明是同一教训的独立复盘，不合并凑数。

## 六、发布前检查实际交付物

### LESSON-009｜从源码归档验证实际交付命令

**通俗地说：** 从实际归档走交付命令，检查文件生成后脚本是否仍会失败。

状态：候选；Seen：1×。触发：源码归档、解包、构建上下文及相关发布入口变化。

教训：用同一提交生成的源码归档走实际解包及构建入口，核对命令链各步退出结果；开发目录可构建或文件已经解包，都不能证明发布脚本能继续执行。

| 复盘日 | 独立事件与原因 | 证据 |
|---|---|---|
| 2026-10-21 | #1074：macOS 下 git archive 管道在 tar 已解包后仍可能返回 141，pipefail 错误中止前端发布。 | [当日复盘与修复 6c87d469](https://github.com/qshanx/xiangyang/commit/6c87d46988ded6044ce8f721a1d16aa7254f096a) |

**Done right：** 2026-10-21 改为同一 commit 先归档再解包，已有归档上下文回归检查公共契约在包内、backend runtime 和私有输入不在包内（[测试](https://github.com/qshanx/xiangyang/blob/6c87d46988ded6044ce8f721a1d16aa7254f096a/deploy/scripts/frontend-build-context.spec.mjs)）。本条已确认的问题证据只覆盖归档执行；本轮未执行发布或重跑测试。
