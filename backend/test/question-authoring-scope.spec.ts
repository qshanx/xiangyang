import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionAuthoringOwner } from '../src/learning-core/content/implementation/question-authoring-owner'

const noDraftWrites = {
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
  createDraft: async () => assert.fail('not used'),
  reviseDraft: async () => assert.fail('not used'),
  publishDraft: async () => assert.fail('not used'),
  bindPublished: async () => assert.fail('not used'),
  copyAsDraft: async () => assert.fail('not used'),
  retirePublished: async () => assert.fail('not used'),
  listQuestions: async () => assert.fail('not used'),
  readQuestion: async () => assert.fail('not used'),
}

test('content publish does not require placement refs', async () => {
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, { authorizeContentScope: async () => ({ teacherRef: 'teacher:7', classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' }), authorizePlacementScope: async () => assert.fail('not used') }, noDraftWrites)
  await owner.authorizeContentPublish({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' })
})

test('placement rejects a scope proof from another class', async () => {
  const command = { actor: { actorId: 'teacher:7' as const, role: 'teacher' as const }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13' }
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('not used'),
    authorizePlacementScope: async () => ({ ...command, teacherRef: 'teacher:7', classRef: 'class:9' }),
  }, noDraftWrites)
  await assert.rejects(() => owner.authorizePlacement(command), (error: any) => error?.code === 'invalid_state')
})

test('create draft delegates only whitelisted content to its transaction-scoped writer', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('writer owns the transaction-scoped authorization'),
    authorizePlacementScope: async () => assert.fail('not used'),
  }, {
    copyAsDraft: async () => assert.fail('unexpected copyAsDraft'),
    retirePublished: async () => assert.fail('unexpected retirePublished'),
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
    createDraft: async input => { writes.push(input); return { bankRef: 'question-bank:3', questionRef: 'question:9', authoringState: 'draft', contentVersion: 1, placementVersion: 0 } },
    reviseDraft: async () => assert.fail('not used'),
    publishDraft: async () => assert.fail('not used'),
    bindPublished: async () => assert.fail('not used'),
    listQuestions: async () => assert.fail('not used'),
    readQuestion: async () => assert.fail('not used'),
  })
  await owner.createDraft({
    actor: { actorId: 'teacher:7', role: 'teacher' },
    classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
    courseRef: 'course:3',
    context: { idempotencyKey: 'create-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    draft: { type: 'choice', title: '题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2, sourceLabel: '手工题' },
  })
  assert.deepEqual(writes, [{ command: { actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', permission: 'question:create', context: { idempotencyKey: 'create-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' }, draft: { type: 'choice', title: '题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2, sourceLabel: '手工题' } }, draft: { type: 'choice', title: '题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2, sourceLabel: '手工题' } }])
  await assert.rejects(() => owner.createDraft({
    actor: { actorId: 'teacher:7', role: 'teacher' },
    classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111',
    courseRef: 'course:3',
    context: { idempotencyKey: 'create-10-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    draft: { type: 'choice', title: '题干', content: {}, correctAnswer: 'A', difficulty: 2, chapterRef: 'lesson:8' } as any,
  }), (error: any) => error?.code === 'invalid_command')
  assert.equal(writes.length, 1)
})

test('revise draft delegates the normalized payload with the persistent edit capability', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('writer owns the transaction-scoped authorization'),
    authorizePlacementScope: async () => assert.fail('not used'),
  }, {
    copyAsDraft: async () => assert.fail('unexpected copyAsDraft'),
    retirePublished: async () => assert.fail('unexpected retirePublished'),
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
    createDraft: async () => assert.fail('not used'),
    reviseDraft: async input => {
      writes.push(input)
      return { questionRef: input.command.questionRef, authoringState: 'draft', contentVersion: 2, placementVersion: 0 }
    },
    publishDraft: async () => assert.fail('not used'),
    bindPublished: async () => assert.fail('not used'),
    listQuestions: async () => assert.fail('not used'),
    readQuestion: async () => assert.fail('not used'),
  })
  await owner.reviseDraft({
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    questionRef: 'question:9', expectedContentVersion: 1,
    context: { idempotencyKey: 'revise-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    draft: { type: 'choice', title: '新题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2 },
  })
  assert.deepEqual(writes, [{ command: {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', permission: 'question:edit',
    questionRef: 'question:9', expectedContentVersion: 1,
    context: { idempotencyKey: 'revise-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    draft: { type: 'choice', title: '新题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2 },
  }, draft: { type: 'choice', title: '新题干', content: { format: 'rich-text' }, correctAnswer: 'A', difficulty: 2 } }])
})

test('publish draft delegates its course scope command to the transaction-scoped writer', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('writer owns the transaction-scoped authorization'),
    authorizePlacementScope: async () => assert.fail('not used'),
  }, {
    copyAsDraft: async () => assert.fail('unexpected copyAsDraft'),
    retirePublished: async () => assert.fail('unexpected retirePublished'),
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
    createDraft: async () => assert.fail('not used'),
    reviseDraft: async () => assert.fail('not used'),
    publishDraft: async input => { writes.push(input); return { questionRef: input.command.questionRef, authoringState: 'published_unbound', contentVersion: 1, reviewVersion: 1, contentHash: 'a'.repeat(64) } },
    bindPublished: async () => assert.fail('not used'),
    listQuestions: async () => assert.fail('not used'),
    readQuestion: async () => assert.fail('not used'),
  })
  await owner.publishDraft({
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    questionRef: 'question:9', expectedContentVersion: 1,
    context: { idempotencyKey: 'publish-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  })
  assert.deepEqual(writes, [{ command: {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    questionRef: 'question:9', expectedContentVersion: 1,
    context: { idempotencyKey: 'publish-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  } }])
})

test('published content binds once through the same owner with a transaction-scoped placement command', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('not used'),
    authorizePlacementScope: async () => assert.fail('writer owns the transaction-scoped authorization'),
  }, {
    copyAsDraft: async () => assert.fail('unexpected copyAsDraft'),
    retirePublished: async () => assert.fail('unexpected retirePublished'),
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
    createDraft: async () => assert.fail('not used'), reviseDraft: async () => assert.fail('not used'), publishDraft: async () => assert.fail('not used'),
    bindPublished: async input => { writes.push(input); return { questionRef: input.command.questionRef, authoringState: 'published_ready', contentVersion: 1, placementVersion: 1 } },
    listQuestions: async () => assert.fail('not used'), readQuestion: async () => assert.fail('not used'),
  })
  await owner.bindPublished({
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13', questionRef: 'question:9', expectedPlacementVersion: 0,
    context: { idempotencyKey: 'bind-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  })
  assert.deepEqual(writes[0].command, {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13', permission: 'question:edit', questionRef: 'question:9', expectedPlacementVersion: 0,
    context: { idempotencyKey: 'bind-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  })
})

test('published question copy and retire delegate only normalized owner commands', async () => {
  const writes: any[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('writer owns the transaction-scoped authorization'),
    authorizePlacementScope: async () => assert.fail('not used'),
  }, {
    importMarkdown: async () => assert.fail('unexpected importMarkdown'),
    createDraft: async () => assert.fail('not used'), reviseDraft: async () => assert.fail('not used'), publishDraft: async () => assert.fail('not used'), bindPublished: async () => assert.fail('not used'),
    copyAsDraft: async input => { writes.push(input); return { bankRef: 'question-bank:11', questionRef: 'question:19', authoringState: 'draft', contentVersion: 1, placementVersion: 0 } },
    retirePublished: async input => { writes.push(input); return { questionRef: input.command.questionRef, authoringState: 'retired', contentVersion: 1, placementVersion: 1 } },
    listQuestions: async () => assert.fail('not used'), readQuestion: async () => assert.fail('not used'),
  })
  const command = { actor: { actorId: 'teacher:7' as const, role: 'teacher' as const }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', questionRef: 'question:9', context: { idempotencyKey: 'copy-9-v1', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' } }
  await owner.copyAsDraft(command)
  await owner.retirePublished({ ...command, expectedContentVersion: 1, reason: ' 需要重写 ' , context: { ...command.context, idempotencyKey: 'retire-9-v1' } })
  assert.deepEqual(writes.map(item => item.command), [
    { ...command, permission: 'question:create' },
    { ...command, permission: 'question:edit', expectedContentVersion: 1, reason: '需要重写', context: { ...command.context, idempotencyKey: 'retire-9-v1' } },
  ])
  await assert.rejects(() => owner.retirePublished({ ...command, expectedContentVersion: 0, reason: 'x' }), (error: any) => error?.code === 'invalid_command')
})
