import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createTeacherTaskComposerResource } from '../src/modules/teacher-task-composer.ts'

const iso = '2026-08-30T08:00:00.000Z'
const bindingRef = 'course-content-binding:11111111-1111-1111-1111-111111111111'
const scope = {
  bindingRef, bindingVersion: 1, contentRef: 'knowledge-base:9', contentTitle: '教材', courseRef: 'course:3', courseTitle: '数学',
  lessonRef: 'lesson:7', lessonTitle: '分数', documentRef: 'document:4', documentVersionRef: 'document-version:4:1', documentVersionGeneration: 1, documentTitle: '分数.pdf',
  subject: '数学', grade: null, textbook: null, knowledgePoints: [{ knowledgePointRef: 'knowledge-point:8', displayName: '分数意义' }],
}
const publication = {
  publicationRef: 'teacher-task-publication:12', classRef: 'class:4', title: '分数练习', taskType: 'practice',
  guidance: { reason: '巩固基础', estimatedMinutes: 20, completionCriteria: '完成练习', nextStep: '查看回收' }, scheduledFor: iso, dueAt: null,
  learnerCount: 2, correlationId: 'teacher-task-request', stateVersion: 1, createdAt: iso, replayed: false,
}
const input = { bindingRef, knowledgePointRef: 'knowledge-point:8', title: '分数练习', taskType: 'practice', reason: '巩固基础', estimatedMinutes: 20, completionCriteria: '完成练习', nextStep: '查看回收', scheduledFor: iso }
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

test('教师任务 composer 只提交 V2 exact body，整班省略 learnerIds，选人稳定排序', async () => {
  const calls = []
  const resource = createTeacherTaskComposerResource({
    listScopes: async () => ({ items: [scope] }),
    publish: async (_classId, body, key) => { calls.push({ body, key }); return publication },
  })
  let succeeded = 0
  resource.submit(4, input, () => { succeeded++ })
  await tick()
  resource.submit(4, { ...input, learnerIds: [9, 2, 9] }, () => { succeeded++ })
  await tick()
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['bindingRef', 'completionCriteria', 'estimatedMinutes', 'knowledgePointRef', 'nextStep', 'reason', 'scheduledFor', 'taskType', 'title'])
  assert.deepEqual(calls[1].body.learnerIds, [2, 9])
  resource.submit(4, { ...input, questionPreviewRef: 'teacher-task-question-preview:11111111-1111-1111-1111-111111111111' }, () => { succeeded++ })
  await tick()
  assert.equal(calls[2].body.questionPreviewRef, 'teacher-task-question-preview:11111111-1111-1111-1111-111111111111')
  assert.equal(succeeded, 3)
  resource.dispose()
})

test('教师任务 composer 仅在同一失败会话重用 key，字段变化、关闭和重开都换 key', async () => {
  const keys = []
  let fail = true
  const resource = createTeacherTaskComposerResource({
    listScopes: async () => ({ items: [scope] }),
    publish: async (_classId, _body, key) => { keys.push(key); if (fail) throw new Error('offline'); return publication },
  })
  resource.beginSession()
  resource.submit(4, input, () => {})
  await tick()
  resource.submit(4, input, () => {})
  await tick()
  resource.submit(4, { ...input, title: '分数复习' }, () => {})
  await tick()
  assert.equal(keys[0], keys[1])
  assert.notEqual(keys[1], keys[2])
  resource.endSession()
  resource.beginSession()
  fail = false
  resource.submit(4, input, () => {})
  await tick()
  assert.notEqual(keys[0], keys[3])
  assert.equal(resource.submitState.value.status, 'succeeded')
  resource.dispose()
})

test('教师任务 composer 丢弃关闭后的教材范围迟到响应并清空敏感状态', async () => {
  let resolveScopes
  const resource = createTeacherTaskComposerResource({
    listScopes: () => new Promise(resolve => { resolveScopes = resolve }),
    publish: async () => publication,
  })
  resource.beginSession()
  resource.refreshScopes(4)
  resource.endSession()
  resolveScopes({ items: [scope] })
  await tick()
  assert.deepEqual(resource.scopeState.value, { status: 'idle' })
  resource.dispose()
})

test('教师任务 composer 接受没有 nextCursor 的单页教材范围', async () => {
  const resource = createTeacherTaskComposerResource({
    listScopes: async () => ({ items: [scope] }),
    publish: async () => publication,
  })
  resource.refreshScopes(4)
  await tick()
  assert.equal(resource.scopeState.value.status, 'ready')
  assert.equal(resource.scopeState.value.status === 'ready' && resource.scopeState.value.scopes[0].bindingRef, bindingRef)
  resource.dispose()
})

test('教师任务页面要求确认且只消费 canonical V2 范围和发布入口', async () => {
  const page = await readFile(new URL('../src/views/teacher/Tasks.vue', import.meta.url), 'utf8')
  const api = await readFile(new URL('../src/api/teacher-task-v2.ts', import.meta.url), 'utf8')
  const markdownImport = await readFile(new URL('../src/api/teacher-question-markdown-import.ts', import.meta.url), 'utf8')
  assert.match(page, /composer\.value\.confirmed/)
  assert.match(page, /targetMode === 'learners' && current\.status !== 'ready'/)
  assert.match(api, /assignable-learning-scopes/)
  assert.match(api, /learning-tasks/)
  assert.match(api, /learning-task-question-previews/)
  assert.match(page, /生成 5 题校验预览/)
  assert.match(page, /参考答案：\{\{ question\.correctAnswer \}\}/)
  assert.match(page, /我已逐题核对题干、选项、参考答案和发布对象/)
  assert.match(page, /questionPreviewRef/)
  assert.match(api, /Idempotency-Key/)
  assert.match(markdownImport, /question-markdown-import/)
  assert.match(markdownImport, /bindingRef/)
  assert.match(markdownImport, /courseRef/)
  assert.match(markdownImport, /lessonRef/)
  assert.match(markdownImport, /knowledgePointRef/)
  assert.match(markdownImport, /form\.append\('file', input\.file\)/)
})
