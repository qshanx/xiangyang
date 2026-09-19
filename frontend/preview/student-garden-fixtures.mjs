// Representative fixtures for visual review only; all requests stay on localhost.
import { learningPreviewResponse } from './student-learning-fixtures.mjs'
const stamp = '2026-09-19T00:00:00.000Z'
const version = 'a'.repeat(64)
let account = {
  username: 'garden-preview', name: '小满', maskedPhone: '138****8000', createdAt: '2026-09-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43), avatarPreset: 'leaf',
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级', schoolName: '向阳中学', enrollmentDate: '2026-09-01T00:00:00.000Z', viewVersion: 'B'.repeat(43) },
}
const courses = [
  ['七年级 · 数学', '数学', 12, 20, '有理数的运算'],
  ['七年级 · 英语', '英语', 8, 16, 'Unit 1 School Life'],
  ['八年级 · 物理', '物理', 5, 18, '光的反射'],
  ['七年级 · 语文', '语文', 3, 15, '古诗文阅读'],
  ['七年级 · 地理', '地理', 0, 12, '地球和地图'],
  ['七年级 · 生物', '生物', 10, 10, '认识生物'],
].map(([title, subject, completed, total, lesson], i) => ({
  courseRef: `course:${i + 1}`, safeTitle: title, subjectRef: `subject:${i + 1}`, safeSubjectName: subject,
  gradeRef: i === 2 ? 'grade:8' : 'grade:7', safeGradeName: i === 2 ? '八年级' : '七年级',
  totalLessons: total, completedLessons: completed, progressPercent: Math.round(completed / total * 100), lastCompletedAt: completed ? stamp : null,
  nextLessonRef: completed < total ? `lesson:${i + 1}` : null, nextLessonTitle: completed < total ? lesson : null,
}))
const questions = [
  ['计算：$(-8) + 12 - (-5)$ 的结果是多少？', '数学', '有理数的加减法', '9', false],
  ['用所给词的适当形式填空：She ____ (go) to school by bus every day.', '英语', '一般现在时', 'goes', false],
  ['一束光射向平面镜，入射角为 $30°$，反射角是多少？', '物理', '光的反射定律', '30', false],
  ['解释“学而时习之，不亦说乎”中“说”的含义。', '语文', '文言文词义理解', '愉快', true],
].map(([title, subject, knowledge, correctAnswer, resolved], i) => ({
  id: i + 1, questionId: i + 1, title, subject, knowledgePoints: [knowledge], knowledgePointStatus: 'matched', questionType: 'short_answer',
  resolved, coachingStarted: false, options: [], userAnswer: '', correctAnswer, analysis: '回看题目条件，再独立试一遍。', errorReason: '练习错误', createdAt: `2026-09-${18 - i}T08:00:00.000Z`, wrongCount: 1,
}))
const insight = { learnerRef: 'student:1', status: 'observed', freshness: 'current', sourceVersion: 1, asOf: stamp,
  knowledgePoints: ['stable_mastery', 'stable_mastery', 'stable_mastery', 'initial_mastery', 'initial_mastery', 'needs_reinforcement', 'awaiting_teachback'].map(stage => ({ stage })) }
function item(id, title) { return { itemRef: `plan-item:${id}`, candidateKey: `course:${id}`, sourceType: 'course_next_lesson', title, description: '按自己的节奏，一次进步一点点', scheduledFor: null, priorityTier: 2, priorityReason: '继续上次的学习', role: id === 1 ? 'main' : 'optional', action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: `lesson:${id}` } } } }

export function previewResponse(url, method = 'GET', body = {}) {
  const path = decodeURIComponent(url.pathname)
  const ok = data => ({ status: 200, data })
  const learning = learningPreviewResponse(url, method, body)
  if (learning) return learning
  if (method === 'PATCH' && path === '/api/student/account') {
    if (!body.displayName?.trim()) return { status: 400, message: '请填写昵称' }
    account = { ...account, name: body.displayName.trim(), accountStateVersion: 'C'.repeat(43) }
    return ok({ accountStateVersion: account.accountStateVersion })
  }
  if (method === 'PATCH' && path === '/api/student/account/avatar') { account = { ...account, avatarPreset: body.avatarPreset }; return ok({ accountStateVersion: account.accountStateVersion }) }
  if (method !== 'GET') return { status: 409, message: '当前为 UI 预览，此操作不会提交学习记录。', data: null }
  if (path === '/api/auth/me') return ok({ activeRole: 'student', availableRoles: ['student'] })
  if (path === '/api/student/account') return ok(account)
  if (path === '/api/student/dashboard') return ok({
    profile: { name: account.name, gradeName: '七年级', greeting: new Date().getHours() < 12 ? '早上好' : new Date().getHours() < 18 ? '下午好' : '晚上好', learningGoal: '' },
    summary: { learningIndex: 82, learningIndexText: '学习状态良好，继续保持', totalPracticeQuestions: 128, accuracy: 85, weekStudyMinutes: 750, streakDays: 24 },
    quickEntries: { courses: { count: courses.length, badge: '继续学习' }, practice: { badge: '开始学习' }, teacherChat: { count: 0 }, wrongBook: { count: 4, badge: '4 道待复习' }, profile: { completionRate: 100 } }, recentCourses: [],
  })
  if (path === '/api/student/today-learning') return ok({ planRef: 'learning-plan:1', localDate: '2026-09-19', timezone: 'Asia/Shanghai', version: 1, changeReason: 'urgent_teacher_task', coachAction: null, mainItem: item(1, '七年级·数学　第2章 有理数的运算'), optionalItems: [item(2, '英语词汇　Unit 1 School Life')] })
  if (path === '/api/student/learning-insight') return ok(insight)
  if (path === '/api/student/family-agreements') return ok({ agreements: [] })
  if (path === '/api/student/learning-entry') return ok({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: { courseRef: 'course:1', lessonRef: 'lesson:1', progress: { completedLessons: 12, totalLessons: 20, percent: 60 }, lessonSourceVersion: version, continuationVersion: version } })
  if (path === '/api/student/learning-courses') return ok({ schemaVersion: 1, asOf: stamp, browseVersion: version, items: courses, nextCursor: null })
  if (/^\/api\/student\/learning-courses\/course:\d+$/.test(path)) {
    const course = courses.find(c => path.endsWith(c.courseRef))
    if (course) return ok({ schemaVersion: 1, course: { courseRef: course.courseRef, name: course.safeTitle, subject: course.safeSubjectName, grade: course.safeGradeName, totalLessons: course.totalLessons, completedLessons: course.completedLessons, progress: course.progressPercent, units: [{ unitRef: 'chapter:1', title: '课程目录', type: 'text', durationMinutes: 20, isFree: true, lessons: [{ lessonRef: course.nextLessonRef || 'lesson:1', title: course.nextLessonTitle || '课程回顾', type: 'text', durationMinutes: 20, isFree: true, completed: false, hasContent: true }] }] } })
  }
  if (path === '/api/student/courses') return ok(courses.map((c, i) => ({ id: i + 1, name: c.safeTitle, subject: c.safeSubjectName, grade: c.safeGradeName, totalLessons: c.totalLessons, completedLessons: c.completedLessons, progress: c.progressPercent })))
  if (path === '/api/student/wrong-questions') return ok(questions)
  if (/^\/api\/student\/questions\/\d+$/.test(path)) { const q = questions.find(q => path.endsWith('/' + q.id)); return ok(q ? { id: q.id, title: q.title, type: q.questionType, options: [] } : null) }
  if (path.endsWith('/upload-training')) return ok(null)
  if (path === '/api/student/periodic-summary-notifications') return ok({ items: [], nextCursor: null })
  if (path === '/api/student/learning-summaries') return ok({ items: [0, 1].map(i => ({
    summaryRef: `periodic-learning-summary:${i + 1}`, generatedAt: stamp, revision: 1, type: url.searchParams.get('type') || 'week', status: 'completed', localStart: `2026-09-${i ? '01' : '08'}`, localEnd: `2026-09-${i ? '07' : '14'}`, timezone: 'Asia/Shanghai', revised: false, revisionCount: 1,
    payload: { status: 'completed', activityCount: 28, activeDateCount: 6, behaviorCounts: { practice: 28 }, contentRefs: [], knowledgePointRefs: [], activityByLocalDate: {} },
  })), nextCursor: null })
  if (path === '/api/student/study-analysis') return ok({ stats: { totalMinutes: 750, lessonCount: 28, completionRate: 60, accuracy: 85 }, accuracyTrend: [62, 70, 66, 79, 81, 85, 90].map((accuracy, i) => ({ date: `2026-09-${i + 12}`, accuracy })), courseProgress: courses.map((c, i) => ({ courseId: i + 1, courseName: c.safeTitle, completed: c.completedLessons, total: c.totalLessons, percent: c.progressPercent })), weakKnowledge: [] })
  if (path === '/api/student/teachback-tasks') return ok([])
  return { status: 501, message: '这个功能暂未配置本地预览数据。', data: null }
}
