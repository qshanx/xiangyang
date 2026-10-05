# 产品功能地图核查依据

本文件供后续 Agent 核对产品功能目录。它是只读源码/规格证据，不是功能验收报告。主图不放代码路径或架构模块。

| 范围 | 核查入口 |
|---|---|
| 角色与正式路由 | [路由](<../../frontend/src/router/index.ts:110>) |
| 学生主导航 | [学生布局](<../../frontend/src/layout/StudentLayout.vue:53>) |
| 教师教学及管理导航 | [教师布局](<../../frontend/src/layout/TeacherLayout.vue:21>) |
| 家长主导航 | [家长布局](<../../frontend/src/layout/ParentLayout.vue:28>) |
| 官网 AI 体验 | [官网](<../../frontend/src/views/landing/index.vue:17>) |
| 学生今日学习安排 | [今日安排](<../../frontend/src/views/student/Dashboard.vue:175>) |
| 课程查找、续学 | [自主学习](<../../frontend/src/views/student/SelfDirectedLearning.vue:49>) |
| 章节教练发布条件 | [章节学习](<../../frontend/src/views/student/LearningLesson.vue:41>) |
| 错题录题、移动、进入教练 | [错题本](<../../frontend/src/views/student/WrongBook.vue:169>) |
| 拍照与错题本关系 | [拍照](<../../frontend/src/views/student/PhotoStudy.vue:127>) |
| AI 测试、反思与行动卡 | [AI 教练](<../../frontend/src/views/student/AiTeacher.vue:222>) |
| 词汇新学与复习 | [词汇教练](<../../frontend/src/views/student/VocabularyCoach.vue:13>) |
| 测试结果与错题本 | [学生测试](<../../frontend/src/views/student/TestCenter.vue:25>) |
| 教师测试派发与接入状态 | [教师测试](<../../frontend/src/views/teacher/TestManagement.vue:55>) |
| 教学复盘建议需人工确认任务 | [教学复盘](<../../frontend/src/views/teacher/ReviewDetail.vue:12>) |
| 家长学习报告事实来源 | [家长报告](<../../frontend/src/views/parent/ProgressReport.vue:36>) |
| 家长关系摘要 | [家长个人中心](<../../frontend/src/views/parent/Profile.vue:21>) |
| 协作发送与回执 | [家长协作提醒](<../../frontend/src/views/parent/CollaborationReminders.vue:32>) |
| AI 新版默认隐藏兼容入口 | [入口模式](<../../frontend/src/config/student-ai-entry-mode.ts:1>) |
| DEV 原型与合成预览 | [原型路由](<../../frontend/src/router/index.ts:6>)、[测试预览](<../../frontend/src/modules/test-center-preview.ts:1>) |
| 拍照新规则与分支实施记录 | [当前设计记录](<../../docs/superpowers/specs/2026-10-02-photo-question-routing-design.md:331>) |

地图应随产品功能改变更新；源码搬迁只修改核查入口，不把实现目录名当成功能名。维护时重新核对当前版本及 Issue，不把历史证据自动当当前发布状态。
