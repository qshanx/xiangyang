import * as assert from 'node:assert/strict'
import { test } from 'node:test'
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

const createBody = {
  classId: 2,
  courseId: 3,
  bindingId: '11111111-1111-4111-8111-111111111111',
  draft: { type: 'choice', title: '题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2, sourceLabel: '手工题' },
}

function controller(publishDraft: (input: unknown) => Promise<unknown>) {
  return new TeacherQuestionAuthoringController({ publishDraft } as never)
}

test('teacher question create derives its trusted actor and command context and rejects non-whitelisted input before the owner', async () => {
  let input: any
  let calls = 0
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    createDraft: async value => { calls += 1; input = value; return { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 } },
  } as never)
  const result = await target.create(createBody, {}, { ...request, headers: { ...request.headers, 'idempotency-key': 'create-19-v1' } }, response)
  assert.deepEqual(input, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', draft: createBody.draft,
    context: { idempotencyKey: 'create-19-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: input.context.occurredAt },
  })
  assert.match(input.context.occurredAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(result, { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 })
  for (const [payload, query, req] of [
    [{ ...createBody, ownerId: 7 }, {}, request],
    [{ ...createBody, draft: { ...createBody.draft, lessonId: 8 } }, {}, request],
    [createBody, { role: 'teacher' }, request],
    [createBody, {}, { ...request, user: { id: 7, activeRole: 'student' } }],
    [createBody, {}, { ...request, headers: {} }],
  ] as const) {
    await assert.rejects(
      () => target.create(payload, query, req, { setHeader() {} }),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
  assert.equal(calls, 1)
})

test('teacher question revision is a thin exact adapter for the existing draft owner', async () => {
  let input: any
  let calls = 0
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    reviseDraft: async value => { calls += 1; input = value; return { questionRef: 'question:19', authoringState: 'draft', contentVersion: 2, placementVersion: 0 } },
  } as never)
  const result = await target.revise('19', { ...createBody, expectedContentVersion: 1 }, {}, { ...request, headers: { ...request.headers, 'idempotency-key': 'revise-19-v1' } }, response)
  assert.deepEqual(input, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:19', classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', expectedContentVersion: 1, draft: createBody.draft,
    context: { idempotencyKey: 'revise-19-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: input.context.occurredAt },
  })
  assert.match(input.context.occurredAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(result, { questionRef: 'question:19', authoringState: 'draft', contentVersion: 2, placementVersion: 0 })
  for (const [questionId, payload, query, req] of [
    ['019', { ...createBody, expectedContentVersion: 1 }, {}, request],
    ['19', { ...createBody, expectedContentVersion: 1, ownerId: 7 }, {}, request],
    ['19', { ...createBody, expectedContentVersion: 1 }, { role: 'teacher' }, request],
    ['19', { ...createBody, expectedContentVersion: 1 }, {}, { ...request, headers: {} }],
  ] as const) {
    await assert.rejects(
      () => target.revise(questionId, payload, query, req, { setHeader() {} }),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
  assert.equal(calls, 1)
})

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

test('teacher question bind accepts only a canonical placement command and keeps the adapter thin', async () => {
  let input: any
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    bindPublished: async value => { input = value; return { questionRef: 'question:9', authoringState: 'published_ready', contentVersion: 1, placementVersion: 1 } },
  } as never)
  const bindBody = { classId: 2, courseId: 3, bindingId: '11111111-1111-4111-8111-111111111111', lessonId: 8, primaryKnowledgePointId: 13, expectedPlacementVersion: 0 }
  const result = await target.bind('9', bindBody, {}, { ...request, headers: { ...request.headers, 'idempotency-key': 'bind-9-v1' } }, response)
  assert.deepEqual(input, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:9', classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13', expectedPlacementVersion: 0,
    context: { idempotencyKey: 'bind-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: input.context.occurredAt },
  })
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.equal((result as any).authoringState, 'published_ready')
  for (const [payload, query, req] of [
    [{ ...bindBody, primaryKnowledgePointId: 0 }, {}, request],
    [{ ...bindBody, expectedPlacementVersion: -1 }, {}, request],
    [{ ...bindBody, ownerId: 7 }, {}, request],
    [bindBody, { state: 'published' }, request],
    [bindBody, {}, { ...request, user: { id: 7, activeRole: 'student' } }],
  ] as const) {
    await assert.rejects(() => target.bind('9', payload, query, req, { setHeader() {} }), error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500)
  }
})

test('teacher question copy and retire keep scope, version, reason, and idempotency at the thin HTTP edge', async () => {
  const received: any[] = []
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    copyAsDraft: async (value: any) => { received.push(value); return { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 } },
    retirePublished: async (value: any) => { received.push(value); return { questionRef: 'question:9', authoringState: 'retired', contentVersion: 1, placementVersion: 1 } },
  } as never)
  const scope = { classId: 2, courseId: 3, bindingId: '11111111-1111-4111-8111-111111111111' }
  await target.copy('9', scope, {}, { ...request, headers: { ...request.headers, 'idempotency-key': 'copy-9-v1' } }, response)
  await target.retire('9', { ...scope, expectedContentVersion: 1, reason: '需要重写' }, {}, { ...request, headers: { ...request.headers, 'idempotency-key': 'retire-9-v1' } }, response)
  assert.deepEqual(received.map(item => ({ ...item, context: { ...item.context, occurredAt: 'time' } })), [
    { actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:9', classRef: 'class:2', courseRef: 'course:3', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', context: { idempotencyKey: 'copy-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: 'time' } },
    { actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:9', classRef: 'class:2', courseRef: 'course:3', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', expectedContentVersion: 1, reason: '需要重写', context: { idempotencyKey: 'retire-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: 'time' } },
  ])
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  for (const [method, body] of [
    ['copy', { ...scope, ownerId: 7 }],
    ['retire', { ...scope, expectedContentVersion: 0, reason: '需要重写' }],
    ['retire', { ...scope, expectedContentVersion: 1, reason: ' ' }],
  ] as const) {
    await assert.rejects(
      () => method === 'copy' ? target.copy('9', body, {}, request, { setHeader() {} }) : target.retire('9', body, {}, request, { setHeader() {} }),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
})

test('teacher question list derives the trusted actor, strictly decodes scope hints, and returns only the owner projection', async () => {
  let received: any
  let calls = 0
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    listQuestions: async value => {
      calls += 1
      received = value
      return { items: [{
        questionRef: 'question:9', title: '题干摘要', type: 'choice', difficulty: 2, origin: 'manual',
        authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true,
      }] }
    },
  } as never)
  const result = await target.list({
    classId: '2', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111', state: 'draft',
  }, request, response)
  assert.deepEqual(received, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', state: 'draft', limit: 20,
  })
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(result, { items: [{
    questionRef: 'question:9', title: '题干摘要', type: 'choice', difficulty: 2, origin: 'manual',
    authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true,
  }] })
  for (const [query, req] of [
    [{ classId: '02', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111' }, request],
    [{ classId: '2', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111', state: 'unknown' }, request],
    [{ classId: '2', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111', ownerId: '7' }, request],
    [{ classId: '2', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111' }, { ...request, user: { id: 7, activeRole: 'student' } }],
  ] as const) {
    await assert.rejects(
      () => target.list(query, req, { setHeader() {} }),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
  assert.equal(calls, 1)
})

test('teacher question detail derives its actor and scope and rejects malformed path or query before the owner', async () => {
  let received: any
  let calls = 0
  const response = { headers: new Map<string, string>(), setHeader(name: string, value: string) { this.headers.set(name, value) } }
  const target = new TeacherQuestionAuthoringController({
    readQuestion: async value => {
      calls += 1
      received = value
      return { questionRef: 'question:9', title: '完整题干', type: 'choice', difficulty: 2, origin: 'manual', authoringState: 'draft', contentVersion: 1, placementVersion: 0, isOwner: true, options: [], correctAnswer: 'A' }
    },
  } as never)
  const query = { classId: '2', courseId: '3', bindingId: '11111111-1111-4111-8111-111111111111' }
  const result = await target.read('9', query, request, response)
  assert.deepEqual(received, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, questionRef: 'question:9', classRef: 'class:2', courseRef: 'course:3',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
  })
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.equal((result as any).correctAnswer, 'A')
  for (const [questionId, value, req] of [
    ['09', query, request],
    ['9', { ...query, state: 'draft' }, request],
    ['9', { ...query, classId: '02' }, request],
    ['9', query, { ...request, user: { id: 7, activeRole: 'student' } }],
  ] as const) {
    await assert.rejects(
      () => target.read(questionId, value, req, { setHeader() {} }),
      error => error instanceof HttpException && error.getStatus() >= 400 && error.getStatus() < 500,
    )
  }
  assert.equal(calls, 1)
})
