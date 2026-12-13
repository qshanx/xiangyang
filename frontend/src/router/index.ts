import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { setupGuards } from './guard'

const routes: RouteRecordRaw[] = [
  ...(import.meta.env.DEV && import.meta.env.MODE === 'ui-preview'
    ? [{
        path: '/prototype/ui-components',
        name: 'UiComponentsPreview',
        component: () => import('@/views/prototype/UiComponentsPreview.vue'),
        meta: { title: '正式组件使用示例 · 开发预览', isPublic: true },
      }, {
        path: '/prototype/coach-answers',
        name: 'CoachAnswerPreview',
        component: () => import('@/views/prototype/coach-answers/CoachAnswerPreview.vue'),
        meta: { title: 'AI 回答排版对照 · 开发预览', isPublic: true },
      }]
    : []),
  ...(import.meta.env.DEV
    ? [
        {
          path: '/prototype/vocabulary-coach',
          name: 'VocabularyCoachPrototype',
          component: () => import('@/views/prototype/VocabularyCoachIntegratedDemo.vue'),
          meta: { title: '单词教练体验', isPublic: true },
        },
        {
          path: '/prototype/learning-loop',
          name: 'LearningLoopPrototype',
          component: () => import('@/views/prototype/LearningHomeDemo.vue'),
          meta: { title: '三端学习闭环原型', isPublic: true },
        },
        {
          path: '/prototype/learning-coach',
          name: 'LearningCoachPrototype',
          component: () => import('@/views/prototype/LearningCoachDemo.vue'),
          meta: { title: 'AI 学习教练原型', isPublic: true },
        },
        {
          path: '/prototype/ai-question-bank-conversation',
          name: 'AiQuestionBankConversationPrototype',
          component: () => import('@/views/prototype/AiQuestionBankConversationDemo.vue'),
          meta: { title: 'AI 自动出题对话原型', isPublic: true },
        },
        {
          path: '/prototype/knowledge-learning-entry',
          name: 'KnowledgeLearningEntryPrototype',
          component: () => import('@/views/prototype/KnowledgeLearningEntryDemo.vue'),
          meta: { title: '知识学习入口原型', isPublic: true },
        },
        {
          path: '/prototype/course-learning-workspace',
          name: 'CourseLearningWorkspacePrototype',
          component: () => import('@/views/prototype/CourseLearningWorkspaceDemo.vue'),
          meta: { title: '课程学习工作台 Demo', isPublic: true },
        },
        {
          path: '/prototype/ai-question-bank-assessment',
          name: 'AiAssessmentPrototype',
          component: () => import('@/views/prototype/AiAssessmentDemo.vue'),
          meta: { title: 'AI 课后小测原型', isPublic: true },
        },
      ]
    : []),
  // ═══════════════ 官网 ═══════════════
  {
    path: '/',
    component: () => import('@/layout/LandingLayout.vue'),
    children: [
      {
        path: '',
        name: 'Home',
        component: () => import('@/views/landing/index.vue'),
        meta: { title: '向阳学力', isPublic: true },
      },
    ],
  },

  // ═══════════════ 认证 ═══════════════
  { path: '/prototype/test-center', name: 'TestCenterPreview', component: () => import('@/views/prototype/TestCenterPreview.vue'), meta: { title: '测试中心 · 交互预览', isPublic: true } },
  {
    path: '/login',
    component: () => import('@/layout/AuthLayout.vue'),
    meta: { isPublic: true },
    children: [
      {
        path: '',
        name: 'Login',
        component: () => import('@/views/auth/login.vue'),
        meta: { title: '登录' },
      },
    ],
  },
  {
    path: '/admin/login',
    component: () => import('@/layout/AuthLayout.vue'),
    meta: { isPublic: true },
    children: [
      {
        path: '',
        name: 'AdminLogin',
        component: () => import('@/views/auth/AdminLogin.vue'),
        meta: { title: '管理员登录' },
      },
    ],
  },
  // Preserve legacy administrator bookmarks while the management workspace lives under /teacher.
  { path: '/admin/dashboard', redirect: '/teacher/management' },
  {
    path: '/register',
    component: () => import('@/layout/AuthLayout.vue'),
    meta: { isPublic: true },
    children: [
      {
        path: '',
        name: 'Register',
        component: () => import('@/views/auth/register.vue'),
        meta: { title: '注册' },
      },
    ],
  },

  // ═══════════════ 学生端 ═══════════════
  {
    path: '/student',
    component: () => import('@/layout/StudentLayout.vue'),
    meta: { roles: ['student'] },
    children: [
      { path: 'dashboard', name: 'StudentDashboard', component: () => import('@/views/student/Dashboard.vue'), meta: { title: '今日学习' } },
      { path: 'mobile-tools', name: 'StudentMobileTools', component: () => import('@/views/student/MobileTools.vue'), meta: { title: '首页' } },
      { path: 'join-class', name: 'StudentJoinTeachingClass', component: () => import('@/views/student/JoinTeachingClass.vue'), meta: { title: '加入教学班' } },
      { path: 'my-classes', name: 'StudentTeachingClassMemberships', component: () => import('@/views/student/TeachingClassMemberships.vue'), meta: { title: '我的教学班' } },
      { path: 'learn', name: 'StudentSelfDirectedLearning', component: () => import('@/views/student/SelfDirectedLearning.vue'), meta: { title: '自主学习' } },
      { path: 'learning-courses', name: 'StudentLearningCourses', component: () => import('@/views/student/LearningCourses.vue'), meta: { title: '我的课程' } },
      { path: 'learning-courses/:courseRef', name: 'StudentLearningCourseDetail', component: () => import('@/views/student/LearningCourseDetail.vue'), meta: { title: '课程详情' } },
      { path: 'learning-lessons/:lessonRef', name: 'StudentLearningLesson', component: () => import('@/views/student/LearningLesson.vue'), meta: { title: '课时学习' } },
      { path: 'learning-lessons/:lessonRef/five-step', name: 'StudentLessonFiveStep', component: () => import('@/views/student/LessonFiveStep.vue'), meta: { title: '五步学习' } },
      { path: 'courses', name: 'StudentCourses', component: () => import('@/views/student/Courses.vue'), meta: { title: '我的课程' } },
      { path: 'courses/:id', name: 'StudentCourseDetail', component: () => import('@/views/student/CourseDetail.vue'), meta: { title: '课程详情' } },
      { path: 'lesson/:id', name: 'StudentLesson', component: () => import('@/views/student/LessonView.vue'), meta: { title: '章节学习' } },
      { path: 'lesson/:id/paper-assessment', name: 'StudentPaperAssessmentUpload', component: () => import('@/views/student/PaperAssessmentUpload.vue'), meta: { title: '上传试卷识别' } },
      { path: 'paper-assessments/:attemptId', name: 'StudentPaperAssessmentReview', component: () => import('@/views/student/PaperAssessmentReview.vue'), meta: { title: '核对试卷题目' } },
      { path: 'answer-workspace/:workspaceKind/:ownerRef', name: 'StudentLearningAnswerWorkspace', component: () => import('@/views/student/LessonPractice.vue'), meta: { title: '答题工作台' } },
      { path: 'lesson/:id/practice', name: 'StudentLessonPractice', component: () => import('@/views/student/LessonPractice.vue'), meta: { title: '课时练习' } },
      { path: 'ai-teacher', name: 'StudentAiTeacher', component: () => import('@/views/student/AiTeacher.vue'), meta: { title: 'AI 学习教练' } },
      { path: 'ai-teacher/vocabulary', name: 'StudentVocabularyCoach', component: () => import('@/views/student/VocabularyCoach.vue'), meta: { title: '词汇学习' } },
      { path: 'photo-study/sessions/:sessionId', name: 'StudentPhotoSessionCoach', component: () => import('@/views/student/PhotoSessionStudy.vue'), meta: { title: '拍题学习' } },
      { path: 'ai-teacher/wrong-question/:id', name: 'StudentWrongQuestionCoach', component: () => import('@/views/student/WrongQuestionCoach.vue'), meta: { title: '错题辅导' } },
      { path: 'ai-teacher/test-center/:attemptId/questions/:questionId', name: 'StudentTestCenterQuestionCoach', component: () => import('@/views/student/TestCenterQuestionCoach.vue'), meta: { title: '测试错题讲解' } },
      { path: 'ai-teacher-v2', name: 'StudentAiTeacherV2', component: () => import('@/views/student/AiTeacherV2.vue'), meta: { title: 'AI对话新版' } },
      { path: 'practice', name: 'StudentPractice', component: () => import('@/views/student/Practice.vue'), meta: { title: '练习中心' } },
      { path: 'sync-practice', name: 'StudentSyncPractice', component: () => import('@/views/student/SyncPractice.vue'), meta: { title: '同步练习' } },
      { path: 'special-practice', name: 'StudentSpecialPractice', component: () => import('@/views/student/SpecialPractice.vue'), meta: { title: '专项突破' } },
      { path: 'smart-practice', name: 'StudentSmartPractice', component: () => import('@/views/student/SmartPractice.vue'), meta: { title: '智能练习' } },
      { path: 'test-center', name: 'StudentTestCenter', component: () => import('@/views/student/TestCenter.vue'), meta: { title: '测试中心' } },
      { path: 'wrong-book', name: 'StudentWrongBook', component: () => import('@/views/student/WrongBook.vue'), meta: { title: '错题本' } },
      { path: 'photo-study', name: 'StudentPhotoStudy', component: () => import('@/views/student/PhotoStudyEntry.vue'), meta: { title: '拍题' } },
      { path: 'report', name: 'StudentReport', component: () => import('@/views/student/Report.vue'), meta: { title: '成长档案' } },
      { path: 'attention-center', name: 'StudentAttentionCenter', component: () => import('@/views/student/Notifications.vue'), meta: { title: '待回应' } },
      { path: 'collaboration-reminders', name: 'StudentCollaborationReminders', component: () => import('@/views/student/CollaborationReminders.vue'), meta: { title: '协作提醒' } },
      { path: 'profile', name: 'StudentProfile', component: () => import('@/views/student/Profile.vue'), meta: { title: '个人中心' } },
      // 学习统计（待开发）
      { path: 'study-records', name: 'StudentStudyRecords', component: () => import('@/views/student/StudyRecords.vue'), meta: { title: '学习记录' } },
      { path: 'practice-history', name: 'StudentPracticeHistory', redirect: { name: 'StudentStudyRecords', query: { tab: 'practice' } }, meta: { title: '练习历史' } },
      { path: 'study-analysis', name: 'StudentStudyAnalysis', component: () => import('@/views/student/StudyAnalysis.vue'), meta: { title: '学习分析' } },
      { path: 'study-calendar', name: 'StudentStudyCalendar', redirect: { name: 'StudentStudyRecords', query: { tab: 'calendar' } }, meta: { title: '学习日历' } },
    ],
  },

  { path: '/vocabulary-preview', name: 'AdminVocabularyDemo', component: () => import('@/views/admin/VocabularyDemo.vue'), meta: { title: '背单词 · 学生视角演示', roles: ['admin_super', 'admin_authorized', 'admin_regular'] } },

  // ═══════════════ 家长端 ═══════════════
  {
    path: '/parent',
    component: () => import('@/layout/ParentLayout.vue'),
    meta: { roles: ['parent'] },
    children: [
      { path: 'dashboard', name: 'ParentDashboard', component: () => import('@/views/parent/ProgressReport.vue'), meta: { title: '学习报告' } },
      { path: 'dashboard/reports/:reportId', name: 'ParentLearningReportDetail', component: () => import('@/views/parent/LearningReportDetail.vue'), meta: { title: '完整学习报告' } },
      { path: 'report', name: 'ParentReport', component: () => import('@/views/parent/ProgressReport.vue'), meta: { title: '学习报告' } },
      { path: 'wrong-book', name: 'ParentWrongBook', component: () => import('@/views/parent/WrongBook.vue'), meta: { title: '错题概览' } },
      { path: 'notifications', name: 'ParentNotifications', component: () => import('@/views/parent/Notifications.vue'), meta: { title: '通知中心' } },
      { path: 'collaboration-reminders', name: 'ParentCollaborationReminders', component: () => import('@/views/parent/CollaborationReminders.vue'), meta: { title: '学习协作提醒' } },
      { path: 'profile', name: 'ParentProfile', component: () => import('@/views/parent/Profile.vue'), meta: { title: '个人中心' } },
    ],
  },

  // ═══════════════ 教师端（统一后台入口） ═══════════════
  // 管理员、教师账号均从 /teacher 进入，通过角色控制菜单显示
  {
    path: '/teacher',
    component: () => import('@/layout/TeacherLayout.vue'),
    meta: { roles: ['teacher', 'admin_super', 'admin_authorized', 'admin_regular'] },
    children: [
      // 教师工作台
      { path: 'dashboard', name: 'TeacherDashboard', component: () => import('@/views/teacher/Dashboard.vue'), meta: { title: '教师工作台', workspace: 'teaching' } },
      { path: 'product-analytics', name: 'ProductAnalytics', component: () => import('@/views/admin/ProductAnalytics.vue'), meta: { title: '客户使用分析', workspace: 'management' } },
      { path: 'management', name: 'TeacherManagement', component: () => import('@/views/admin/ManagementDashboard.vue'), meta: { title: '管理工作区', workspace: 'management' } },
      { path: 'school-organization', name: 'SchoolOrganization', component: () => import('@/views/admin/SchoolOrganization.vue'), meta: { title: '学校与任职', workspace: 'management', roles: ['admin_super'] } },
      // 系统管理
      { path: 'users', name: 'TeacherUsers', component: () => import('@/views/admin/Users.vue'), meta: { title: '用户管理', workspace: 'management' } },
      { path: 'roles', name: 'TeacherRoles', component: () => import('@/views/admin/Roles.vue'), meta: { title: '角色权限', workspace: 'management' } },
      // 基础资料
      { path: 'grades', name: 'TeacherGrades', component: () => import('@/views/admin/GradeManage.vue'), meta: { title: '年级管理', workspace: 'management' } },
      { path: 'subjects', name: 'TeacherSubjects', component: () => import('@/views/admin/SubjectManage.vue'), meta: { title: '学科管理', workspace: 'management' } },
      { path: 'textbooks', name: 'TeacherTextbooks', component: () => import('@/views/admin/TextbookManage.vue'), meta: { title: '教材版本', workspace: 'management' } },
      // 教学资源
      { path: 'course-library', name: 'TeacherCourseLibrary', component: () => import('@/views/admin/CourseLibrary.vue'), meta: { title: '课程模板', workspace: 'management' } },
      { path: 'knowledge-base', name: 'TeacherKnowledgeBase', component: () => import('@/views/admin/KnowledgeBase.vue'), meta: { title: '知识库管理', workspace: 'management' } },
      { path: 'textbook-knowledge-review', name: 'TextbookKnowledgeReview', component: () => import('@/views/admin/TextbookKnowledgeReview.vue'), meta: { title: '教材识别复核', roles: ['teacher', 'admin_super', 'admin_authorized'] } },
      { path: 'vocabulary-demo', redirect: '/vocabulary-preview', meta: { workspace: 'management', roles: ['admin_super', 'admin_authorized', 'admin_regular'] } },
      { path: 'vocabulary', name: 'TeacherVocabulary', component: () => import('@/views/admin/VocabularyManage.vue'), meta: { title: '教材词汇', workspace: 'management' } },
      { path: 'tutor-feedback', name: 'TutorFeedbackReviewManagement', component: () => import('@/views/admin/TutorFeedbackReview.vue'), meta: { title: 'AI 回答质量复核', workspace: 'management' } },
      { path: 'questions', name: 'TeacherQuestions', component: () => import('@/views/admin/Questions.vue'), meta: { title: '题库管理', workspace: 'teaching' } },
      { path: 'lesson-question-banks', name: 'TeacherLessonQuestionBanks', component: () => import('@/views/admin/LessonQuestionBank.vue'), meta: { title: '课时固定题库', workspace: 'teaching' } },
      // 教学管理
      { path: 'my-classes', name: 'TeacherMyClasses', component: () => import('@/views/teacher/MyClasses.vue'), meta: { title: '我的班级', workspace: 'teaching' } },
      { path: 'students', name: 'TeacherStudents', component: () => import('@/views/teacher/Students.vue'), meta: { title: '学生名册', workspace: 'teaching' } },
      { path: 'tasks', name: 'TeacherTasks', component: () => import('@/views/teacher/Tasks.vue'), meta: { title: '班级任务', workspace: 'teaching' } },
      { path: 'test-center', name: 'TeacherTestManagement', component: () => import('@/views/teacher/TestManagement.vue'), meta: { title: '测试管理', workspace: 'teaching' } },
      { path: 'paper-assessments', name: 'TeacherPaperAssessments', component: () => import('@/views/teacher/PaperAssessments.vue'), meta: { title: '试卷代收', workspace: 'teaching' } },
      { path: 'collaboration-reminders', name: 'TeacherCollaborationReminders', component: () => import('@/views/teacher/CollaborationReminders.vue'), meta: { title: '学习协作提醒', workspace: 'teaching' } },
      { path: 'tasks/:publicationId', name: 'TeacherTaskRecovery', component: () => import('@/views/teacher/TaskRecovery.vue'), meta: { title: '任务回收', workspace: 'teaching' } },
      { path: 'reviews', name: 'TeacherReviews', component: () => import('@/views/teacher/Reviews.vue'), meta: { title: '教学复盘', workspace: 'teaching' } },
      { path: 'reviews/:reviewId', name: 'TeacherReviewDetail', component: () => import('@/views/teacher/ReviewDetail.vue'), meta: { title: '复盘详情', workspace: 'teaching' } },
      { path: 'classes', name: 'TeacherClasses', component: () => import('@/views/teacher/Classes.vue'), meta: { title: '班级管理', workspace: 'management' } },
      { path: 'projects', name: 'TeacherProjects', component: () => import('@/views/teacher/Projects.vue'), meta: { title: '教学项目', workspace: 'management' } },
      // AI 中心
      { path: 'analytics', name: 'TeacherAnalytics', component: () => import('@/views/teacher/Analytics.vue'), meta: { title: '学情分析', workspace: 'teaching' } },
      { path: 'models', name: 'TeacherModels', component: () => import('@/views/admin/AiModelManage.vue'), meta: { title: 'AI 模型管理', workspace: 'management' } },
      { path: 'prompts', name: 'TeacherPrompts', component: () => import('@/views/teacher/Prompts.vue'), meta: { title: '指令库管理', workspace: 'management' } },
      // 数据中心
      { path: 'tokens', name: 'TeacherTokens', component: () => import('@/views/admin/Tokens.vue'), meta: { title: 'AI 调用统计', workspace: 'management' } },
      { path: 'login-logs', name: 'TeacherLoginLogs', component: () => import('@/views/admin/LoginLogs.vue'), meta: { title: '登录日志', workspace: 'management' } },
      { path: 'audit-logs', name: 'TeacherAuditLogs', component: () => import('@/views/admin/AuditLogs.vue'), meta: { title: '审计日志', workspace: 'management' } },
      // 个人
      { path: 'profile', name: 'TeacherProfile', component: () => import('@/views/teacher/Profile.vue'), meta: { title: '个人中心' } },
    ],
  },

  // 独立质量审核入口：不授予知识库或管理工作区权限。
  {
    path: '/quality-review',
    component: () => import('@/layout/TeacherLayout.vue'),
    meta: { roles: ['admin_quality_reviewer'] },
    children: [
      { path: '', name: 'TutorFeedbackReview', component: () => import('@/views/admin/TutorFeedbackReview.vue'), meta: { title: 'AI 回答质量复核' } },
    ],
  },

  // ═══════════════ 404 ═══════════════
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/error/NotFound.vue'),
    meta: { title: '页面未找到', isPublic: true },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

setupGuards(router)

export default router
