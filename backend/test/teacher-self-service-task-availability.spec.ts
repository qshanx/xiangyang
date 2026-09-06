import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTeacherAssignableContentSource } from '../src/learning-core/content/adapters/prisma-teacher-assignable-content-source'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { TeacherAssignableCursorCodec } from '../src/learning-core/content/implementation/teacher-assignable-cursor'
import { requireTeacherInterventionV2Mode, requireTeacherTaskBatchWorklistV2Mode } from '../src/learning-core/teacher-task/implementation/teacher-intervention-v2-mode'
import { resolveTeacherTaskWorklistCursorKeys } from '../src/learning-core/teacher-task/implementation/teacher-task-assignment-handler'

test('教师自建班级在没有旧项目配置时按年级读取已发布课程教材范围', async () => {
  const calls: Array<{ name: string; input: any }> = []
  const source = new PrismaTeacherAssignableContentSource({
    class: { findFirst: async (input: any) => { calls.push({ name: 'class', input }); return { gradeId: 3 } } },
    projectCourse: { findMany: async (input: any) => { calls.push({ name: 'projectCourse', input }); return [] } },
    course: { findMany: async (input: any) => { calls.push({ name: 'course', input }); return [{ id: 9, defaultKnowledgeBaseId: 12 }] } },
    courseContentScopeBinding: { findMany: async (input: any) => {
      calls.push({ name: 'binding', input })
      return [{
        bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', stateVersion: 1,
        lesson: { id: 6, title: '提公因式', type: 'lesson', course: { id: 9, name: '八年级数学', subject: { name: '数学' }, grade: { name: '八年级' }, textbook: { name: '人教版' } }, knowledgePoints: [{ id: 7, name: '提公因式', chapterId: 6 }] },
        documentVersion: { versionRef: 'document-version:10:1', generation: 1, status: 'ready', sourceFileNameSnapshot: '八上数学.pdf', document: { id: 10, knowledgeBase: { id: 12, name: '八上数学教材' } } }, outlineVersion: null, sectionVersion: null,
      }]
    } },
  } as any)

  const scopes = await source.list({ classRef: 'class:5', normalizedQuery: '', limit: 20 })
  assert.equal(scopes.length, 1)
  assert.equal(scopes[0]?.courseRef, 'course:9')
  assert.deepEqual(calls.map(call => call.name), ['projectCourse', 'class', 'course', 'binding'])
  assert.match(JSON.stringify(calls[2]?.input), /"gradeId":3/)
  assert.match(JSON.stringify(calls[3]?.input), /"courseId":9/)
  assert.match(JSON.stringify(calls[3]?.input), /"knowledgeBaseId":12/)
})

test('教师任务链在没有遗留开关配置时可供已授权教师使用', () => {
  const intervention = process.env.TEACHER_INTERVENTION_V2_MODE
  const worklist = process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
  try {
    delete process.env.TEACHER_INTERVENTION_V2_MODE
    delete process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
    assert.equal(requireTeacherInterventionV2Mode('teacher:7'), 'enabled')
    assert.doesNotThrow(() => requireTeacherTaskBatchWorklistV2Mode())
  } finally {
    if (intervention === undefined) delete process.env.TEACHER_INTERVENTION_V2_MODE
    else process.env.TEACHER_INTERVENTION_V2_MODE = intervention
    if (worklist === undefined) delete process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE
    else process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE = worklist
  }
})

test('教材范围在没有遗留开关配置时可供已授权教师读取', async () => {
  const catalog = new PrismaContentCatalog({} as any, {} as any, {
    listAuthorizedClasses: async () => ({ classes: [{ classRef: 'class:5' }], auditRef: 'audit:5' }),
  } as any, {
    list: async () => [{
      bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', bindingVersion: 1,
      contentRef: 'knowledge-base:12', contentTitle: '八上数学教材', courseRef: 'course:9', courseTitle: '八年级数学',
      lessonRef: 'lesson:6', lessonTitle: '提公因式', documentRef: 'document:10', documentVersionRef: 'document-version:10:1',
      documentVersionGeneration: 1, documentTitle: '八上数学.pdf', subject: '数学', grade: '八年级', textbook: '人教版', knowledgePoints: [],
    }],
  } as any, new TeacherAssignableCursorCodec('x'.repeat(32)))
  const result = await catalog.listTeacherAssignableScopes({
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:5',
    context: { requestId: 'self-service-scope', correlationId: 'self-service-scope', occurredAt: '2026-09-06T00:00:00.000Z' },
  })
  assert.equal(result.items.length, 1)
})

test('任务列表没有专用游标密钥时使用服务端 JWT 密钥派生签名密钥', () => {
  const keys = resolveTeacherTaskWorklistCursorKeys('', 'test-jwt-secret')
  assert.equal(keys.length, 1)
  assert.equal(keys[0]?.kid, 'derived')
  assert.ok((keys[0]?.key.length || 0) >= 32)
})
