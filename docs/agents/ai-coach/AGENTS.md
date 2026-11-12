# AI 教练模块入口

适用于普通 AI 教练的会话、私人学习项目、教材/知识点上下文、指令选择、流式交互、共享题卡和呈现，以及相关测试。修改前读根 [AGENTS](../../../AGENTS.md) 与本入口；术语复用根 [CONTEXT](../../../CONTEXT.md) 的学习项目、项目内对话、结构化讲解、待验证学习记录、业务服务、AI 网关、LearningRound、LearningAssessment 和 LearningEvidence。

## 按场景读取

| 场景 | 真实入口与规则来源 |
| --- | --- |
| 普通聊天 | [router](../../../frontend/src/router/index.ts) 的 `/student/ai-teacher` → [AiTeacher.vue](../../../frontend/src/views/student/AiTeacher.vue)；`/student/ai-teacher-v2` → [AiTeacherV2.vue](../../../frontend/src/views/student/AiTeacherV2.vue)。V2 独立存在不表示已替代 V1；兼容线见 [CONTRACT](../../../CONTRACT.md) |
| 私人学习项目、会话教材与学习要求 | [学习项目发布记录入口](../../specs/ai-coach-learning-projects-release-candidate.md)、CONTRACT 的“学生私人学习项目”及 [ARCHITECTURE](../../../ARCHITECTURE.md) 的同名段落；历史验收只证明对应版本 |
| 教材正文与连续追问 | [#1203](https://github.com/qshanx/xiangyang/issues/1203) 的同版同课、正文范围及刷新续问验收；[线上三轮复测](https://github.com/qshanx/xiangyang/issues/1203#issuecomment-6825541267)只覆盖该次普通入口，其他边界和未完成验收查 Issue 后续记录 |
| 教学指令或模型配置 | 指令接口见 [TeachingInstructions](../../../backend/src/prompt-admin/public.ts)，模型管理页面见 [AiModelManage.vue](../../../frontend/src/views/admin/AiModelManage.vue)；实现、兼容和启用条件读 ARCHITECTURE 的 AI 模型配置与 PromptAdmin 段落。旧地图所列两份配置说明在本工作区缺失，不据其标题推断行为或自动重建 |
| 讲解格式、共享题卡 | [#1066 总 Spec](../../specs/2026-10-12-错题学习体验优化-总Spec.md) 及 [结构化讲解 Spec](../../specs/2026-10-12-AI教练结构化讲解-Spec.md)；这是已确认增量的要求，不代表完成上线。题卡历史行为见 [#597 合同](../../wrongbook-conversation/ACCEPTANCE.md) 的题卡补充 |
| 自主工具与互动 UI | [#1082 Agent Spec](../../specs/2026-10-22-ai-coach-agent.md)、[唯一公开协议](../../../backend/src/learning-core/public/v1/coach-agent-ui.ts)；模型能力验证、执行凭证与页面恢复共同构成准入，不以卡片展示证明工具或真实模型已验收 |
| 错题或课程的专属流程 | 分别先读 [错题本入口](../wrong-question-book/AGENTS.md) 或 [课程五步入口](../lesson-five-step/AGENTS.md)；本入口只补公共教练能力的约束，词汇辅导等其他专属场景不能据此迁入普通聊天 |

## 状态与接口

- 普通对话沿用 [StudentChatSessionService](../../../backend/src/student/student-chat-session.service.ts) 与 [TutorConversationHandler](../../../backend/src/learning-core/implementation/tutor-conversation-handler.ts) 的实际路径；私人项目定义从根公开 [LearningProjects](../../../backend/src/learning-core/public/v1/learning-projects.ts) 查找。项目偏好和教材采用会话快照，项目更新不追写历史会话，也不合并其他对话。
- 指令内容、版本与选择能力以 [TeachingInstructions](../../../backend/src/prompt-admin/public.ts) 为接口；ChatSession 的指令版本引用由 StudentChatSessionService 以并发校验写入。普通追问保留已选版本，换目标的切换条件沿用现有契约。
- AI 网络调用边界见 [ChatCompletionPort](../../../backend/src/learning-core/ports/chat-completion.port.ts) 和 [迁移清单](../../AI调用边界迁移清单-2026-08-23.md)。目标为业务服务经无状态网关访问模型；现有直连兼容及试点开关不能被描述成已经全部迁移。
- 聊天消息和题卡反馈不能单独写掌握度、正式错题完成、任务或课程阶段。正式学习记录按对应 LearningUnit、评测、进度和 Evidence owner 保存；共享的是教练能力，不是各场景的完成状态。

## 交互保护

- 普通聊天、错题辅导和五步学习各保留已确认的页面载体与返回路径。修改共享组件、Prompt 或渲染时，列出受影响场景并读取双方入口；不因视觉相似把专属流程嵌入普通教练。
- 会话切换、模型选择、取消、失败、重试和刷新时，保留已有身份校验与旧请求失效机制；不能让前一个会话的回复、教材、草稿或模型选择回填到新会话。
- 普通 V1 停止/失败保留已收到过程并明确未完成，完成身份与事实只在成功事务写入；恢复与上下文过滤按 [#474 过程保存验收](../../acceptance/2026-09-21-issue-474-process-persistence.md)，不恢复旧“不保存半段”的要求。
- 题卡绑定原出题消息与本次提交身份；自然对话保留可操作题卡及原始回答，损坏协议按既有安全降级处理，不能为美化展示丢掉作答记录或暴露原始协议。
- 结构化讲解按内容组织短段落、公式、列表或必要表格；沿用现有安全富文本解析，保留文字/语音入口及题图。表达格式不能改变教学阶段或宣告长期掌握。

## 验证入口

- 会话创建、保存、重命名：[会话服务回归](../../../backend/test/student-chat-session-service.spec.ts)、[对话重命名回归](../../../backend/test/tutor-conversation-rename.spec.ts)、[前端创建](../../../frontend/test/coach-session-creation.spec.mjs)、[会话历史](../../../frontend/test/coach-session-history.spec.mjs)。
- 模型/会话切换：[模型选择竞态](../../../frontend/test/coach-model-selection-race.spec.mjs)；交互和呈现：[AI 教练浏览器交互](../../../frontend/test/ai-teacher-interactions.browser.integration.spec.mjs)、[讲解呈现回归](../../../frontend/test/ai-coach-presentation.browser.integration.spec.mjs)。涉及共享能力还须选择错题、课程各自受影响的回归。
- 在项目根目录按根 AGENTS 运行 `bash scripts/local-ci.sh` 自动分流，退出码 0 才算所选检查通过；完整联调按根规定的 staging 入口执行。Mock/单测、真实模型效果、页面完整路径和线上验收分别报告，改测试预期须引用已确认需求。
