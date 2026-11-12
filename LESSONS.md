# 向阳工程经验

修改代码前，按这次任务查相关经验。每条先给做法，再说明过去发生过什么；详细复盘、计数和证据见[工程经验复盘证据](docs/agents/pr-review-lessons-evidence.md)。正式要求以现有规范为准，候选经验用于排查，不单独新增 PR 阻断或扩大测试。

## 测试与验收

<a id="lesson-001"></a>

**LESSON-001｜验证实际动作和完成后的结果。** 测试要真正走到目标分支，并检查动作后的状态；涉及保存或恢复时，按需要刷新、重进和回读。测试名称或绿色汇总不能证明目标行为已被覆盖。[正式规则](docs/agents/spec-contract.md#regression-behavior-evidence)

- 过去的测试未实际用旧 token 写入；另一次只检查恢复前，漏掉刷新后草稿丢失。[旧 token 补测](https://github.com/qshanx/xiangyang/commit/fff17851ef76376c3bd061fc66d8dec9a2fe7244) · [草稿恢复补测](https://github.com/qshanx/xiangyang/commit/bd758f31a8267dffc2ac172dae57c34e700b5ab8)。已转正式规则。

## 切换、重试与恢复

**LESSON-002｜旧操作失效后，停住整条后续动作链。** 用户切换会话、任务或离开页面后，回调、读写和地址更新都要核对原操作身份，不能只丢弃第一个旧响应。

- 旧会话列表曾覆盖用户刚选的新模型；另一次旧响应改写了新任务状态。[模型切换](https://github.com/qshanx/xiangyang/blob/1be75b5b9cd98cd7eb49561f5af8c80bdcca5a20/docs/specs/2026-09-10-chat-model-selection-race.md) · [任务切换](https://github.com/qshanx/xiangyang/commit/4cfe651256e4b356dc857c40f0c027e8071277ec)。候选。

**LESSON-003｜重试同一请求时，使用原请求快照。** 同一请求的目标、文字和附件应保持原样；新输入不得混进旧重试，清理输入要依据对应回执。

- 一次题卡重试附加了用户后来上传的聊天图片，改变原请求内容并触发冲突。[修复记录](https://github.com/qshanx/xiangyang/commit/ff0840928566612841b46368ff17f9276fcd35ab)。候选。
- 做对的例子：[PR #1209](https://github.com/qshanx/xiangyang/pull/1209) 用原请求重连，本地 Chrome 检查了回答和引用恢复；生产验收另看 [#1181](https://github.com/qshanx/xiangyang/issues/1181)。

**LESSON-006｜检查写入后、完成前中断的恢复。** 对多步保存和任务恢复，在完成标记前制造中断，检查重试不重复写入、不误报完成，旧执行者不能继续提交。

- 教材产物写入后、版本提升前中断，恢复时复写旧产物曾导致冲突。[修复记录](https://github.com/qshanx/xiangyang/commit/e93bda596305a6303aab6b758fccf4bab9084694)。候选。

**LESSON-007｜升级指纹时，检查历史请求还能重放。** 用升级前的成功记录重放相同输入，确认仍使用原身份；真正的业务内容变化才建立新版本。

- 修改身份计算曾使历史成功回执失去原有身份。[修复记录](https://github.com/qshanx/xiangyang/commit/2bb5e10c7d4d6708ac1ed42bcf9c1e7e96ac82d0)。候选。

## 保存与权限

**LESSON-004｜共用判定要覆盖最终保存者。** 沿调用链检查生成、分析和最终保存是否采用相同的业务判断，并在实际保存入口检查正反例，不能只测公共函数。

- 分析层允许同题干不同选项，最终保存处却仍按题干拒绝合法新题。[修复记录](https://github.com/qshanx/xiangyang/commit/7272533cfbd53e5d08bb21c5ad81484c9f85685d)。候选。

**LESSON-005｜同时核对当前角色与目标资源权限。** 列表、预览、下载和写入等实际入口，都要检查当前角色能否访问当前资源；账号的其他角色或全局权限不能替代。

- 教材正文预览曾只检查全局查看权限，遗漏目标知识库授权。[修复记录](https://github.com/qshanx/xiangyang/commit/cbe5f72f88b899c8c680dad76804348bbb50d3ca)。候选。

## AI 教练

**LESSON-008｜检查模型实际收到的内容和失败路径。** 修改提示词、历史消息、模型路由或结构化输出时，在实际模型请求边界核对本轮输入、历史封装和有限重试；改了提示词本身不能证明行为正确。

- 结构化换题沿用旧回复，模型模仿旧格式，导致本轮输出偏离题型。[修复记录](https://github.com/qshanx/xiangyang/commit/587e4ec82e35ed31614aaa843d66b4d4872827c6)。
- 《丑小鸭》先概括再问后续，两条入口可能因为旧回执或检索绕过只讲开头。下次用用户原问题和同版教材检查普通及固定指令入口、模型收到的后续正文和保存后的来源。[PR #1206](https://github.com/qshanx/xiangyang/pull/1206) 的记录是隔离验证，线上同题须另行验收。候选。

## 发布

**LESSON-009｜验证真实交付包和既有使用方。** 修改构建、归档、依赖或发布脚本时，从实际交付包和调用路径验证；开发目录能构建不等于交付包能用。

- macOS 归档管道曾在文件解包后返回异常退出码，导致发布中止。[修复记录](https://github.com/qshanx/xiangyang/commit/6c87d46988ded6044ce8f721a1d16aa7254f096a)。候选。
