# 产品功能地图核查依据

本文件供后续 Agent 核对产品功能目录。它是只读源码/规格证据，不是功能验收报告。主图不放代码路径或架构模块。链接指向本工作树文件，不保留会随编辑漂移的旧行号；当前需求先读[产品规则入口](README.md)和对应模块入口，源码存在不构成业务批准或已上线证据。

| 范围 | 核查入口 |
|---|---|
| 角色与正式路由 | [路由](<../../frontend/src/router/index.ts>) |
| 学生主导航 | [学生布局](<../../frontend/src/layout/StudentLayout.vue>) |
| 教师教学及管理导航 | [教师布局](<../../frontend/src/layout/TeacherLayout.vue>) |
| 家长主导航 | [家长布局](<../../frontend/src/layout/ParentLayout.vue>) |
| 官网 AI 体验 | [官网](<../../frontend/src/views/landing/index.vue>) |
| 学生今日学习安排 | [今日安排](<../../frontend/src/views/student/Dashboard.vue>) |
| 课程查找、续学 | [自主学习](<../../frontend/src/views/student/SelfDirectedLearning.vue>) |
| 章节教练发布条件 | [章节学习](<../../frontend/src/views/student/LearningLesson.vue>) |
| 错题录题、移动、进入教练 | [错题本](<../../frontend/src/views/student/WrongBook.vue>) |
| 拍照与错题本关系 | [拍照](<../../frontend/src/views/student/PhotoStudy.vue>) |
| AI 测试、反思与行动卡 | [AI 教练](<../../frontend/src/views/student/AiTeacher.vue>) |
| 词汇新学与复习 | [词汇教练](<../../frontend/src/views/student/VocabularyCoach.vue>) |
| 测试结果与错题本 | [学生测试](<../../frontend/src/views/student/TestCenter.vue>) |
| 教师测试派发与接入状态 | [教师测试](<../../frontend/src/views/teacher/TestManagement.vue>) |
| 教学复盘建议需人工确认任务 | [教学复盘](<../../frontend/src/views/teacher/ReviewDetail.vue>) |
| 家长学习报告事实来源 | [家长报告](<../../frontend/src/views/parent/ProgressReport.vue>) |
| 家长关系摘要 | [家长个人中心](<../../frontend/src/views/parent/Profile.vue>) |
| 协作发送与回执 | [家长协作提醒](<../../frontend/src/views/parent/CollaborationReminders.vue>) |
| AI 新版默认隐藏兼容入口 | [入口模式](<../../frontend/src/config/student-ai-entry-mode.ts>) |
| DEV 原型与合成预览 | [原型路由](<../../frontend/src/router/index.ts>)、[测试预览](<../../frontend/src/modules/test-center-preview.ts>) |
| 拍照新规则与分支实施记录 | [当前设计记录](<../../docs/superpowers/specs/2026-10-02-photo-question-routing-design.md>) |

地图应随产品功能改变更新；源码搬迁只修改核查入口，不把实现目录名当成功能名。维护时重新核对当前版本及 Issue，不把历史证据自动当当前发布状态。
