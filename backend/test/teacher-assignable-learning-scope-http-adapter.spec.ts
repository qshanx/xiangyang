import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type { ContentCatalog } from '../src/learning-core/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { TeacherAssignableLearningScopeController } from '../src/teacher/teacher-assignable-learning-scope.controller'

function controller(contentCatalog: ContentCatalog) {
  return new TeacherAssignableLearningScopeController(contentCatalog)
}

test('the teacher assignable-scope Adapter delegates only the trusted identity, stable class ref, paging, search and trace context', async () => {
  const queries: Parameters<ContentCatalog['listTeacherAssignableScopes']>[0][] = []
  const contentCatalog = {
    listTeacherAssignableScopes: async (query: Parameters<ContentCatalog['listTeacherAssignableScopes']>[0]) => {
      queries.push(query)
      return {
        items: [{
          bindingRef: 'course-content-binding:9',
          bindingVersion: 2,
          contentRef: 'content:4',
          contentTitle: '数学五年级上册',
          courseRef: 'course:3',
          courseTitle: '五年级数学',
          lessonRef: 'lesson:7',
          lessonTitle: '分数的意义',
          documentRef: 'document:8',
          documentVersionRef: 'document-version:12',
          documentVersionGeneration: 3,
          documentTitle: '第五单元',
          subject: '数学',
          grade: '五年级',
          textbook: '人教版',
          knowledgePoints: [{ knowledgePointRef: 'knowledge-point:1', displayName: '分数' }],
          internalPath: '/private/content.pdf',
          answer: '不得泄露',
        }],
        nextCursor: 'opaque-next-cursor',
        internalCursorState: 'must_not_leak',
      } as any
    },
  } as unknown as ContentCatalog
  const result = await controller(contentCatalog).list(5, {
    cursor: 'opaque-cursor',
    limit: 20,
    query: '分数',
  }, {
    user: { id: 21, roles: ['teacher'], activeRole: 'teacher' },
    headers: {
      'x-request-id': 'request-assignable-scope-1',
      'x-correlation-id': 'correlation-assignable-scope-1',
    },
  })

  assert.deepEqual(queries, [{
    actor: { actorId: 'teacher:21', role: 'teacher' },
    classRef: 'class:5',
    cursor: 'opaque-cursor',
    limit: 20,
    query: '分数',
    context: {
      requestId: 'request-assignable-scope-1',
      correlationId: 'correlation-assignable-scope-1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
  assert.deepEqual(result, {
    items: [{
      bindingRef: 'course-content-binding:9',
      bindingVersion: 2,
      contentRef: 'content:4',
      contentTitle: '数学五年级上册',
      courseRef: 'course:3',
      courseTitle: '五年级数学',
      lessonRef: 'lesson:7',
      lessonTitle: '分数的意义',
      documentRef: 'document:8',
      documentVersionRef: 'document-version:12',
      documentVersionGeneration: 3,
      documentTitle: '第五单元',
      subject: '数学',
      grade: '五年级',
      textbook: '人教版',
      knowledgePoints: [{ knowledgePointRef: 'knowledge-point:1', displayName: '分数' }],
    }],
    nextCursor: 'opaque-next-cursor',
  })
})

test('the teacher assignable-scope Adapter rejects a non-teacher before reading ContentCatalog', async () => {
  let reads = 0
  const contentCatalog = {
    listTeacherAssignableScopes: async () => {
      reads += 1
      throw new Error('must_not_read')
    },
  } as unknown as ContentCatalog

  await assert.rejects(
    () => controller(contentCatalog).list(5, {}, { user: { id: 3, roles: ['parent'], activeRole: 'parent' }, headers: {} }),
    (error: unknown) => error instanceof HttpException
      && (error as HttpException).getStatus() === 403
      && assert.deepEqual((error as HttpException).getResponse(), {
        code: 'forbidden',
        message: '仅当前教师身份可读取可发布学习范围',
      }) === undefined,
  )
  assert.equal(reads, 0)
})

test('the teacher assignable-scope Adapter rejects a teacher membership with another active role before reading ContentCatalog', async () => {
  let reads = 0
  const contentCatalog = {
    listTeacherAssignableScopes: async () => { reads += 1; throw new Error('must_not_read') },
  } as unknown as ContentCatalog

  await assert.rejects(
    () => controller(contentCatalog).list(5, {}, { user: { id: 21, roles: ['teacher', 'parent'], activeRole: 'parent' }, headers: {} }),
    (error: unknown) => error instanceof HttpException && (error as HttpException).getStatus() === 403,
  )
  assert.equal(reads, 0)
})

test('the teacher assignable-scope Adapter rejects unknown and malformed query values before reading ContentCatalog', async () => {
  let reads = 0
  const contentCatalog = {
    listTeacherAssignableScopes: async () => { reads += 1; throw new Error('must_not_read') },
  } as unknown as ContentCatalog
  const request = { user: { id: 21, roles: ['teacher'], activeRole: 'teacher' }, headers: {} }

  for (const query of [{ unexpected: 'value' }, { limit: '0' }, { cursor: ['not', 'opaque'] }]) {
    await assert.rejects(
      () => controller(contentCatalog).list(5, query, request),
      (error: unknown) => error instanceof HttpException && (error as HttpException).getStatus() === 400,
    )
  }
  assert.equal(reads, 0)
})

for (const [code, status] of [
  ['not_found', 404],
  ['forbidden', 403],
  ['invalid_command', 400],
  ['invalid_state', 409],
  ['dependency_unavailable', 503],
] as const) {
  test(`the teacher assignable-scope Adapter maps ${code} to its stable HTTP response`, async () => {
    const contentCatalog = {
      listTeacherAssignableScopes: async () => {
        throw new LearningCoreError(code, `stable ${code}`)
      },
    } as unknown as ContentCatalog

    await assert.rejects(
      () => controller(contentCatalog).list(5, {}, { user: { id: 21, roles: ['teacher'], activeRole: 'teacher' }, headers: {} }),
      (error: unknown) => error instanceof HttpException
        && (error as HttpException).getStatus() === status
        && assert.deepEqual((error as HttpException).getResponse(), { code, message: `stable ${code}` }) === undefined,
    )
  })
}
