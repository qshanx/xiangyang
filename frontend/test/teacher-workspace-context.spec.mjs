import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createTeacherWorkspaceContextResource } from '../src/modules/teacher-workspace-context.ts'

const classes = { classes: [{ classRef: 'class:2', displayName: '二年级一班', learnerCount: 1 }], auditRef: 'audit:classes' }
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

test('学生名册仅消费共享上下文，入口和路由只面向教师', () => {
  const students = readFileSync(new URL('../src/views/teacher/Students.vue', import.meta.url), 'utf8')
  const layout = readFileSync(new URL('../src/layout/TeacherLayout.vue', import.meta.url), 'utf8')
  const router = readFileSync(new URL('../src/router/index.ts', import.meta.url), 'utf8')
  assert.match(students, /createTeacherWorkspaceContextResource/)
  assert.doesNotMatch(students, /learnerRef|classRef|assignments|request\.get|学生管理/)
  assert.match(layout, /学生名册/)
  assert.match(layout, /authStore\.activeRole === 'teacher'/)
  assert.match(router, /beforeEnter: teacherOnly/)
})
