# 课程五步学习模块入口

适用于课时五步页面、阶段推进、课前/课后评测接入、反思保存及相应进度投影和测试。修改前读根 [AGENTS](../../../AGENTS.md) 与本入口。普通课程浏览、普通聊天及错题辅导只有在本次变更影响交界时才纳入。

## 读取与真实入口

- 业务规则读 [课时五步 Spec](../../specs/课时五步学习流程-Spec.md)；术语复用根 [CONTEXT](../../../CONTEXT.md) 的课时五步学习、课前复习、引导学习通过、课后小测通过、反思复盘、LearningRound、LearningAssessment 和 LearningEvidence，不另建副本。
- `/student/learning-lessons/:lessonRef/five-step` 在 [router](../../../frontend/src/router/index.ts) 指向 [LessonFiveStep.vue](../../../frontend/src/views/student/LessonFiveStep.vue)，题卡呈现使用 [LessonFiveStepQuizFlow.vue](../../../frontend/src/views/student/components/LessonFiveStepQuizFlow.vue)。
- [lesson-five-step API](../../../frontend/src/api/lesson-five-step.ts) 和 [进度解码](../../../frontend/src/modules/lesson-five-step.ts) 对接 [StudentLessonFiveStepController](../../../backend/src/student/student-lesson-five-step.controller.ts)。HTTP 包装与兼容规则沿用根 [CONTRACT](../../../CONTRACT.md)，不在此复制字段。
- 涉及教练公共能力读 [AI 教练入口](../ai-coach/AGENTS.md)；涉及错题订正或复用错题 UI 读 [错题本入口](../wrong-question-book/AGENTS.md)。共享组件不能改变各自页面的完成条件。

## 职责与状态

- 本模块编排一课的五个阶段，保存阶段事实与其他能力的引用；题目、作答、聊天、判分、反思内容和长期掌握各沿用其 owner。详细边界读 [ARCHITECTURE](../../../ARCHITECTURE.md)。
- 阶段进入、完成和不适用由 [LessonFiveStepProgressHandler](../../../backend/src/learning-core/five-step/implementation/lesson-five-step-progress-handler.ts) 校验证据与 revision，经 [Store Port](../../../backend/src/learning-core/five-step/implementation/lesson-five-step-store.port.ts) 持久化；[GuidedService](../../../backend/src/student/student-lesson-five-step-guided.service.ts) 也记录引导事件和反思关联。不能把当前实现描述成所有写入只经过一个 Handler。
- 当前 Controller 直接依赖该 Handler，这是现有接线；新增跨模块调用先查根 [public/v1](../../../backend/src/learning-core/public/v1/index.ts)，不把内部 Handler 当作已经公开的通用接口。安全摘要定义见 [FiveStepSummary](../../../backend/src/learning-core/five-step/public/v1/five-step-summary.ts)。

## 页面与业务保护

- 保持“课前小测 → 引导学习 → 题型归纳 → 课后小测 → 反思复盘”的课程流程。页面展示当前任务，未来步骤是否可进入以服务端结果为准；跳转、聊天回复、动画或本地计数不能推进阶段。
- 首次学习可按服务端判定跳过课前复习；读取失败、关联不明或题库不足不能伪装成首次学习。
- 学生评测消费已固定、授权且可用的题库；缺题按对应规格返回待准备状态，不能为了页面走通临时生成并当作已发布题目。
- 课后小测的首次成绩、订正结果、未完成判定分开保留；反思保存与第五步完成遵守服务端事务和证据门槛。错题 #1066 的取消强制反思仅作用于错题辅导，不能删除本模块第五步。
- 改 UI 前在本次 Issue 锁定页面载体、课程返回入口、题卡、输入与刷新恢复的保留项。老师/家长只消费授权裁剪的进度摘要，不复制学生私有对话、答案或 AI 内部判断。

## 已确认的引导学习通过规则

修改引导判定、提示词或恢复逻辑时，保留已证明的理解，应用答错后只针对错误提示或补教，改对后继续；不得恢复机械连续两次答对或因应用错误清空理解的旧门槛。计算失误定位后由学生改正，方法错误才回到关键思维节点。正式定义见根 [CONTEXT](../../../CONTEXT.md)，验收场景见 [Spec](../../specs/课时五步学习流程-Spec.md#testing-decisions)。

该规则由阿磊于 2026-09-09「重构章节零基础引导学习」中确认三轮优化后批准部署，依据见 [三轮验收记录](../../specs/2026-09-09-guided-learning-three-rounds.md)与[教学验收标准](../../specs/章节引导学习验收.md)；2026-10-13 再次确认同步文档（[#1067](https://github.com/qshanx/xiangyang/issues/1067)）。历史实施/上线状态仍须结合任务版本核验，不能据此推断当前已上线。

## 验证入口

- 阶段顺序、版本与完成门槛：[进度回归](../../../backend/test/lesson-five-step-progress.spec.ts)、[课后完成证据](../../../backend/test/five-step-completion-evidence.spec.ts)。
- 反思一致性：[反思原子性回归](../../../backend/test/five-step-reflection-atomic.spec.ts)；涉及事务或持久化时再核对 [PostgreSQL 反思回归](../../../backend/test/five-step-reflection-atomic.postgres.integration.spec.ts) 与 [PostgreSQL 完成证据](../../../backend/test/five-step-completion-evidence.postgres.integration.spec.ts) 的隔离环境要求。
- 学生路径：[五步浏览器回归](../../../frontend/test/lesson-five-step-guided.browser.integration.spec.mjs)，重点核对入口、当前步骤、返回课程、失败重试和刷新恢复；修改预期必须有需求依据。
- 项目根目录执行根 AGENTS 规定的 `bash scripts/local-ci.sh` 自动分流，退出码 0 表示实际所选检查通过；真实数据库、模型、浏览器或角色投影未运行时分别报告，不能以构建或文档检查替代。
