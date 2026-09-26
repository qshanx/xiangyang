import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createTeacherWorkspaceContextResource } from '../src/modules/teacher-workspace-context.ts'

const classes = { classes: [{ classRef: 'class:2', displayName: '二年级一班', learnerCount: 1, accessScope: { role: 'head_teacher', coverage: 'class_summary' } }], auditRef: 'audit:classes' }
const learners = { learners: [{ learnerRef: 'student:8', displayName: '小明', assignments: [{ classRef: 'class:2', className: '过期班名' }] }], auditRef: 'audit:learners' }
const tick = () => new Promise(resolve => setImmediate(resolve))

test('教师工作区只组合授权班级与学生交集，并保留服务端班级展示名', async () => {
  const resource = createTeacherWorkspaceContextResource({ loadAuthorizedClasses: async () => classes, loadAuthorizedLearners: async () => learners })
  resource.refresh('2'); await tick()
  assert.deepEqual(resource.state.value, { status: 'ready', classes: [{ id: 2, displayName: '二年级一班', learnerCount: 1 }], selectedClass: { id: 2, displayName: '二年级一班', learnerCount: 1 }, learners: [{ id: 8, displayName: '小明' }], notice: null })
  resource.setRosterQuery('不存在'); assert.equal(resource.state.value.status, 'ready'); assert.deepEqual(resource.state.value.learners, [])
  resource.dispose()
})

test('失权或过期请求立即清空，晚到结果不能回填', async () => {
  let resolveClasses
  const resource = createTeacherWorkspaceContextResource({
    loadAuthorizedClasses: () => new Promise(resolve => { resolveClasses = resolve }),
    loadAuthorizedLearners: async () => learners,
  })
  resource.refresh('2'); await Promise.resolve(); resource.invalidate(); resolveClasses(classes); await tick()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  resource.dispose()
})

test('班级 accessScope 不允许时失败关闭', async () => {
  const resource = createTeacherWorkspaceContextResource({
    loadAuthorizedClasses: async () => ({ ...classes, classes: [{ ...classes.classes[0], accessScope: { role: 'assistant', coverage: 'class_summary' } }] }),
    loadAuthorizedLearners: async () => learners,
  })
  resource.refresh('2'); await tick()
  assert.deepEqual(resource.state.value, { status: 'failed' })
  resource.dispose()
})

test('任课老师的有效学科范围可以进入共享教学工作区', async () => {
  const resource = createTeacherWorkspaceContextResource({
    loadAuthorizedClasses: async () => ({ ...classes, classes: [{ ...classes.classes[0], accessScope: { role: 'subject', coverage: 'subject_summary', subjectRefs: ['subject:8'] } }] }),
    loadAuthorizedLearners: async () => learners,
  })
  resource.refresh('2'); await tick()
  assert.equal(resource.state.value.status, 'ready')
  resource.dispose()
})

test('学生清单失败时只保留班级上下文并标记部分结果', async () => {
  const resource = createTeacherWorkspaceContextResource({
    loadAuthorizedClasses: async () => classes,
    loadAuthorizedLearners: async () => { throw new Error('roster unavailable') },
  })
  resource.refresh('2'); await tick()
  assert.deepEqual(resource.state.value, {
    status: 'partial',
    classes: [{ id: 2, displayName: '二年级一班', learnerCount: 1 }],
    selectedClass: { id: 2, displayName: '二年级一班', learnerCount: 1 },
    learners: [],
    notice: 'roster_unavailable',
  })
  resource.dispose()
})

test('教师工作区使用侧栏一级入口和顶部二级导航，旧学生页仍只面向教师', () => {
  const students = readFileSync(new URL('../src/views/teacher/Students.vue', import.meta.url), 'utf8')
  const layout = readFileSync(new URL('../src/layout/TeacherLayout.vue', import.meta.url), 'utf8')
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  const guard = readFileSync(new URL('../src/router/guard.ts', import.meta.url), 'utf8')
  assert.match(students, /createTeacherWorkspaceContextResource/)
  assert.doesNotMatch(students, /learnerRef|classRef|assignments|request\.get|学生管理/)
  assert.match(layout, /#context-navigation/)
  assert.match(layout, /教学导航/)
  assert.match(layout, /label: '看板'/)
  assert.match(layout, /label: '学生名册'/)
  assert.match(layout, /label: '班级任务'/)
  assert.match(layout, /label: '测试管理'/)
  assert.match(layout, /label: '试卷代收'/)
  assert.match(layout, /label: '学情分析'/)
  assert.match(layout, /label: '教学复盘'/)
  assert.match(layout, /<span class="nav-label">教学<\/span>/)
  assert.match(layout, /authStore\.activeRole === 'teacher'/)
  assert.match(router, /path: 'students'[\s\S]*workspace: 'teaching'/)
  assert.match(guard, /workspace === 'teaching' && authStore\.activeRole !== 'teacher'/)
})

test('学情分析复用共享上下文，不在页面拼接班级和学生', () => {
  const analytics = readFileSync(new URL('../src/views/teacher/Analytics.vue', import.meta.url), 'utf8')
  assert.match(analytics, /createTeacherWorkspaceContextResource/)
  assert.match(analytics, /workspace\.dispose\(\)/)
  assert.match(analytics, /workspace\.invalidate\(\)/)
  assert.match(analytics, /workspace\.refresh\(routeClassId\(\)\)/)
  assert.match(analytics, /query: \{ \.\.\.route\.query, classId: String\(current\.selectedClass\.id\) \}/)
  assert.doesNotMatch(analytics, /createAuthorizedLearningLearnerListResource|createAuthorizedTeachingClassListResource|assignments|classRoster/)
})
