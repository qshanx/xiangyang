import assert from 'node:assert/strict'
import test from 'node:test'
import { HttpException } from '@nestjs/common'
import { TeacherQuestionAuthoringController } from '../src/teacher/teacher-question-authoring.controller'

const body = {
  classId: 2,
  courseId: 3,
  bindingId: '11111111-1111-4111-8111-111111111111',
  expectedContentVersion: 1,
}
const request = {
  user: { id: 7, activeRole: 'teacher' },
  headers: { 'idempotency-key': 'publish-9-v1', 'x-request-id': 'request-1', 'x-correlation-id': 'correlation-1' },
}

function controller(publishDraft: (input: unknown) => Promise<unknown>) {
  return new TeacherQuestionAuthoringController({ publishDraft } as never)
}

test('teacher question publish accepts only its bounded command and derives every trusted field', async () => {
  let input: unknown
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const result = await controller(async value => {
    input = value
    return { questionRef: 'question:9', authoringState: 'published_unbound', contentVersion: 1, reviewVersion: 1, contentHash: 'a'.repeat(64) }
  }).publish('9', body, {}, request, response)
  assert.deepEqual(input, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:9', classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', expectedContentVersion: 1,
    context: { idempotencyKey: 'publish-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: (input as any).context.occurredAt },
  })
  assert.match((input as any).context.occurredAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.equal((result as any).authoringState, 'published_unbound')
})

test('teacher question publish rejects injected fields, malformed ids, inactive roles, and a missing retry key before the owner', async () => {
  let calls = 0
  const target = controller(async () => { calls += 1; return {} })
  const response = { setHeader() {} }
  for (const [questionId, payload, query, req] of [
    ['09', body, {}, request],
    ['9', { ...body, ownerId: 7 }, {}, request],
    ['9', { ...body, bindingId: 'UPPERCASE-INVALID' }, {}, request],
    ['9', body, { role: 'teacher' }, request],
    ['9', body, {}, { ...request, user: { id: 7, activeRole: 'student' } }],
    ['9', body, {}, { ...request, headers: {} }],
  ] as const) {
    await assert.rejects(
      () => target.publish(questionId, payload, query, req, response),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
  assert.equal(calls, 0)
})
