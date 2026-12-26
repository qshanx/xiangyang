# 错题本模块入口

适用于学生错题本、拍题收录、单题辅导及其后端和回归测试。修改前读根 [AGENTS](../../../AGENTS.md)、本入口及同目录 [CONTEXT](CONTEXT.md)；公共教练能力同时读 [AI 教练入口](../ai-coach/AGENTS.md)，影响课程流程时再读 [课程五步入口](../lesson-five-step/AGENTS.md)。

## 按路径找基线

真实路由见 [router](../../../frontend/src/router/index.ts)。以下源码说明当前工作区接线，不代表生产验收。

| 修改对象 | 入口与适用依据 |
| --- | --- |
| 本目录、归属、题目详情 | [WrongBook.vue](../../../frontend/src/views/student/WrongBook.vue)；[CONTRACT](../../../CONTRACT.md) 的“私有错题本接入”；[数据模型](../../../backend/prisma/schema.prisma) 中 WrongQuestion.notebookId 可为空，按用户和本 ID 共同关联 StudentWrongQuestionNotebook |
| 拍题收录 | `/student/photo-study` → [PhotoStudyEntry.vue](../../../frontend/src/views/student/PhotoStudyEntry.vue) → [PhotoStudy.vue](../../../frontend/src/views/student/PhotoStudy.vue)；本主干在同一组件内响应视口，DesktopPhotoStudy.vue 未由此路由挂载，不能按文件名选取桌面实现 |
| 拍题学习会话 | `/student/photo-study/sessions/:sessionId` → [PhotoSessionStudy.vue](../../../frontend/src/views/student/PhotoSessionStudy.vue) → [PhotoSessionCoach.vue](../../../frontend/src/views/student/PhotoSessionCoach.vue)；PhotoStudy 的核对后教学/续学走此路径，独立保留 session 身份与返回本次上传路径；不能与错题 ID 路径混用 |
| 单题辅导 | `/student/ai-teacher/wrong-question/:id` → [WrongQuestionCoach.vue](../../../frontend/src/views/student/WrongQuestionCoach.vue)；错题本及 PhotoStudy 的原题对话入口通过 [wrong-question-coach-route.ts](../../../frontend/src/modules/wrong-question-coach-route.ts) 进入；产品路径见 [单题辅导 Spec](../../specs/错题上传与AI教练单题辅导-Spec.md) |
| 既有直接订正 | [A 方案验收](../../错题本A方案实施验收.md) 保留当时列表、作答、答后可见和幂等验证依据；只适用于对应旧直接订正路径，不覆盖后续归本、拍题和独立辅导 |

- 自然对话与题卡的历史验收边界见 [#597 验收合同](../../wrongbook-conversation/ACCEPTANCE.md)。涉及分类、题卡、辅导收尾、讲解、分步学习或图片优化，先读 [#1066 总 Spec](../../specs/2026-10-12-错题学习体验优化-总Spec.md)，再沿其表格读对应子 Spec；其已确认增量仅覆盖明确变更点，实施与验收查 Issue 最新记录，不能据文档推断已上线。
- 自然对话的自主工具与互动 UI 读 [#1082 Agent Spec](../../specs/2026-10-22-ai-coach-agent.md) 及 [公开协议](../../../backend/src/learning-core/public/v1/coach-agent-ui.ts)。呈现、工具凭证和提交保存在既有 conversation JSON/CAS；不迁移 PhotoSessionCoach 专属阶段，不把诊断卡提交转换为旧练习判分或完成事实。
- 拍题模式与页面载体同时核对[双入口规格](../../superpowers/specs/2026-10-02-photo-question-routing-design.md)及[#1038 后续保护](../../specs/2026-10-07-photo-source-first-production.md)；旧三模式、旧布局或同名技术接口不得覆盖已确认入口和学习页。
- collect 批量整页识别与候选核对按 [#1109 Spec](../../specs/2026-10-26-photo-page-agent.md) 和 [机器契约](../../../backend/src/student/photo-study/photo-agent-contract.ts)；新来源不要求逐题裁图，用户确认后收录。旧来源及专属学习阶段继续原规则，实际验收查 Issue。
- 桌面拍题卡片交互和逐题录入的后续范围查 [#1172](https://github.com/qshanx/xiangyang/issues/1172)；错题本桌面待订正布局基准见[用户确认](https://github.com/qshanx/xiangyang/issues/1172#issuecomment-6824334326)。该确认不代表整单验收完成，其他范围查 Issue 后续记录。
- #1066 的“取消错题辅导强制反思”不适用于课程五步学习；“完成本题”依根术语区分本次辅导完成、正式订正、错题流程完成和长期掌握。
- [完整错题本交互 Spec](../../向阳学习产品-PRD与决策过程/产品发现与战略/00-主题档案/错题学习体验与入口/06-PRD/2026-09-26-完整错题本交互Spec.md) 是待审阅扩展方案，未明确采纳的路径不作为实施依据。来源冲突时先核对任务范围与确认记录，保留冲突证据。

## UI 与范围保护

- 用户明确“只改 X、其余保持原样”时，X 以外的页面载体、路由、布局、已有控件、语音/输入入口和学习流程均为受保护项。实施前在 Issue 或任务记录列出本次可改项、保留项及其原版依据（页面、路由、截图、Spec 或已通过测试）。
- 不得仅因功能相似就把错题本、拍题页和 AI 教练互相嵌入、替换路由或迁移版面；复用组件不等于可以更换学生正在使用的页面载体。
- 不得把旧代码、历史原型或未采纳 Spec 当作恢复 UI、重加按钮或改变流程的授权。新增按钮、次级工具、页面跳转、全局样式或状态入口，须有本次已确认需求依据。
- 连续两次被指出 UI/范围偏离时，停止继续叠加补丁和发布；先对照原版、实际路由、当前运行版本和受保护测试重新定位，再等待新的明确范围。

## 状态与接口

字段沿用 [CONTRACT](../../../CONTRACT.md) 及以下代码定义。学习核心对外能力从根 [public/v1](../../../backend/src/learning-core/public/v1/index.ts) 查找；定义位置不构成绕过公共边界的授权。

| 责任 | 代码证据与边界 |
| --- | --- |
| 本内归属 | [WrongQuestionNotebookOwner](../../../backend/src/learning-core/correction/public/v1/wrong-question-notebook-owner.interface.ts) 的 assign；只改变分类，不改题目身份、原图或学习记录 |
| 拍题收录 | [PhotoCollectionOwner](../../../backend/src/learning-core/correction/public/v1/photo-collection-owner.interface.ts)；由 [PhotoCollectionService](../../../backend/src/student/photo-study/photo-collection.service.ts) 在收录事务内调用 |
| 辅导状态 | [WrongQuestionCoachingOwner](../../../backend/src/learning-core/correction/public/v1/wrong-question-coaching-owner.interface.ts) 保存错题侧状态；[PrismaQuestionCoachingStore](../../../backend/src/student/question-coaching/prisma-question-coaching.store.ts) 还会解析关联的 photo-session，并按其 revision 保存拍题会话状态。不能把两种目标当作同一行数据或宣称所有辅导都只写错题表 |
| 正式订正与学习事实 | 核对 WrongQuestion、LearningUnit、评测与 Evidence 的实际写入和[术语定义](../../../CONTEXT.md)；页面展示、分类移动或辅导结束不能代替判分和完成事实 |

## 验证

- 本目录、详情、转入辅导和选本读 [notebooks 浏览器回归](../../../frontend/test/wrongbook-notebooks.browser.integration.spec.mjs)（含下拉选择、搜索、新建与双端场景）；旧直接订正布局读 [compact-layout 回归](../../../frontend/test/wrong-book-compact-layout.spec.mjs)。跨到拍题或辅导时，沿实际调用补查相应测试。
- 改测试预期前，必须在 Issue、已确认 Spec 或本次明确需求中定位依据；不能为当前实现变绿而改掉受保护行为。
- 在项目根目录按根 AGENTS 使用 `bash scripts/local-ci.sh` 自动分流，退出码为 0 才算所选检查通过；UI 变更还须验证实际入口、原版保留项、返回及恢复路径，报告运行版本与未验证范围。文档链接或局部测试通过不代表生产验收。
