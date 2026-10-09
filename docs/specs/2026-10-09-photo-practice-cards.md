# 拍题来源错题的按需交互题卡

关联 #1055。范围依据阿磊“随机出选择、填空，相当于一个工具按需调用”及提交 PR 的授权。

## Problem Statement

拍题收录的错题在 `2151874b`（2026-09-28）切回原拍题会话 owner 后使用 PhotoSessionCoach。该页面有选择组件，无选项练习却只有公共聊天框，缺少原入口约定的题卡内填写能力。原测试仅在公共聊天框作答，因此未发现缺口。截图中的“已换题，未计作答”来自该页面，但关闭的旧题卡不证明新题也缺选项。

## Solution

在原拍题会话的既有出题协议和题卡内恢复填写、选择与按题草稿。服务端给新题随机建议单选或填空，教练按需出卡，明确题型要求及独立检验规则优先。保留其他入口与原记录 owner。

## User Stories

学生从错题本进入已收录拍题的变式练习，可直接选择或在题卡填写答案；刷新后找回同题草稿和已提交答案，也可继续在聊天框提问或语音作答。

## Acceptance Criteria

| AC | 最低保证 | 受保护行为 | 复用决定 |
| --- | --- | --- | --- |
| AC-1 | 新题请求随机建议 single_choice / fill_blank，不跟随原题类型；普通追问不触发评估/换题 | 一次独立正确后的非选择检验、证明/解释兼容、显式题型要求优先；不承诺有限样本50/50 | 既有 JSON ask/question；choice 为单选，open 承载填空和文字作答 |
| AC-2 | 两类卡均可在卡内作答并绑定题号提交；草稿按题保存，重载后已提交答案从权威快照回显 | 卡片提交保留另写的聊天草稿，待补答不把已提交文字塞回新草稿，旧题只读 | CoachAnswerOptions、createQuestionLearningSession 的 readCards/saveCards、原 dialogue_answer |
| AC-3 | 当前错题仍归原拍题会话；暂停、重试、补答和原聊天框作答保持可用 | 不更改版本/幂等/权限/完成规则；不写第二份学习事实 | QuestionCoachingService、原 CAS 和请求收据 |
| AC-4 | 320/390/430/1024/1440px 两套学生主题均可填写/选择并重载，无横向溢出 | 原四步、返回、语音和输入可用性保留 | 当前设计系统与页面样式 |

## Implementation Decisions

- 不新增公开 API、数据库字段或工具框架。随机建议进入已有模型请求上下文；JSON 验证继续负责选项与答案格式，模型负责具体内容。
- 题卡值优先；空白文字题卡仍可从公共输入框提交，保留现有语音回填路径。普通发送保持提问语义。
- 未提交值按题号保存在现有窗口级会话存储；已关闭题卡只读显示后端最后一次作答。unclear 后清空本次已提交的本地值，允许补答。
- 当前 PR 修复 UI/请求契约，不声称真实模型始终遵守建议或实现统计均衡。实际模型输出质量另需采样，生产未验收。

## Testing Decisions / Verification Contract

| 验证 | 身份/环境/输入与步骤 | 通过/失败标准与恢复 | 层级/证据 |
| --- | --- | --- | --- |
| V1 / AC-1 | 出题服务，原题单选；随机值0.1/0.9，开始练习、已有一次正确、普通追问 | 请求分别建议单选/填空；一次正确仍非选择；追问不评估/换题；其他结果失败 | 服务测试 `wrong-question-dialogue-practice.spec.ts`，模型为夹具，不替代真实模型质量 |
| V2 / AC-2,4 | 合成学生、真实Vue；完全平方题；在卡内填写、重载草稿、提交不完整回答后补答、提交完整回答、重载；选择另一张题卡后提交重载 | 两类卡存在、请求绑定题号、聊天草稿独立、旧卡只读、无溢出；未保存/串卡/重复旧答即失败 | `photo-practice-cards.browser.integration.spec.mjs`；5宽×2主题，API夹具；截图 |
| V3 / AC-2,3 | 隔离PG、真实Nest/Vue、合成学生；从实际错题本打开已收录拍题，填写8、重载并提交；新选择卡选A、重载提交；数据库回读 | 两种答案由同一PhotoStudySession保存；原历史、暂停/停止/重试、非法图片恢复、他人404保留 | `photo-coach-entry.browser.postgres.integration.spec.ts`，模型HTTP夹具；原始日志 `PHOTO_CARD_PERSISTENCE` |
| V4 / AC-3,4 | 默认模块CI，现有练习/浏览器及语音回归 | 部分CI所选门禁全部通过；失败先修复，不将跳过算通过 | CI版本与输出追加Issue；真实ASR和线上不在本次证据中 |

失败复现：修复前浏览器 V2 找不到 `.question-card textarea[aria-label="本题答案"]`。修复后 V1 61/61、V2 十组组合、V3 1/1（零跳过）通过。浏览器驱动曾误以“提交中禁用”为“已保存”，等待条件已改为后端结果回显和输入解锁，原失败不作为产品失败隐藏。

本地原始日志：`/private/tmp/issue1055-before.log`、`issue1055-dialogue.log`、`issue1055-browser.log`、`issue1055-pg-browser.log`；截图目录 `/private/tmp/issue1055-screenshots`。正式提交版本、文件哈希和最终CI结果写入Issue及PR。当前真实模型配置库未运行，尚无本次实际模型输出样本，不宣称模型质量或线上验收通过。

## Out of Scope

不绑定原题强制单选，不取消证明题，不改路由/掌握标准，不引入新模型工具系统，不合并/部署/关闭Issue。问题修复与人工最终验收分别记录。

可随PR复核的[原始日志与截图](../acceptance/issue1055/manifest.json)记录了受测源码/测试SHA256；[失败复现](../acceptance/issue1055/before.log)、[61项服务回归](../acceptance/issue1055/dialogue.log)、[十组浏览器组合](../acceptance/issue1055/browser.log)、[真实PG浏览器](../acceptance/issue1055/pg-browser.log)。
