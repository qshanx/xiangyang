import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { LearningCoreError } from '../src/learning-core/public/v1'
import type { AskLearningCommand, LearningStreamEvent } from '../src/learning-core/public/v1'

const askCommand: AskLearningCommand = {
  type: 'ask',
  actor: { actorId: 'student:8', role: 'student' },
  context: {
    requestId: 'request-1',
    idempotencyKey: 'ask-1',
    correlationId: 'cycle-1',
    occurredAt: '2026-08-24T02:00:00.000Z',
  },
  conversationRef: 'student-v1:41',
  content: '二元一次方程组怎么解？',
}

test('a future Module can execute an Ask command through public/v1 only', async () => {
  const learningUnit = new InMemoryLearningUnit({
    content: '先用代入消元法，把一个未知数表示出来。',
    sources: [{ citationLabel: 'S1', documentRef: 'document:9', snippet: '代入消元法' }],
  })

  const outcome = await learningUnit.execute(askCommand)

  assert.deepEqual(outcome, {
    unitId: 'student-v1:41',
    correlationId: 'cycle-1',
    stateVersion: 1,
    state: 'learning',
    answer: {
      content: '先用代入消元法，把一个未知数表示出来。',
      sources: [{ citationLabel: 'S1', documentRef: 'document:9', snippet: '代入消元法' }],
    },
    evidenceRefs: [],
    nextAction: 'continue',
  })
})

test('streaming completes with the same observable LearningOutcome as execute', async () => {
  const learningUnit = new InMemoryLearningUnit({
    content: '先找到一个可以表示的未知数。',
  })
  const expected = await learningUnit.execute(askCommand)
  const events: LearningStreamEvent[] = []

  for await (const event of learningUnit.stream(askCommand)) {
    events.push(event)
  }

  assert.deepEqual(events, [
    { type: 'text_delta', text: '先找到一个可以表示的未知数。' },
    { type: 'completed', outcome: expected },
  ])
})

test('a future Module can consume the production V1 stream without an HTTP Controller', async () => {
  const v1Tutor: any = {
    sendMessage: async () => assert.fail('stream must not fall back to the non-streaming tutor method'),
    async *streamMessage() {
      yield { type: 'text_delta', text: '先找已知条件。' }
      yield { type: 'text_delta', text: '再列方程。' }
      yield {
        type: 'completed',
        content: '先找已知条件。再列方程。',
        sources: [{
          citationLabel: 'S1',
          knowledgeBaseId: 3,
          documentId: 9,
          chunkId: 11,
          documentName: '数学七年级下册.pdf',
          snippet: '代入消元法',
        }],
        stateVersion: 4,
      }
    },
  }
  const learningUnit = new LegacyTutorLearningUnit(v1Tutor, {} as any)
  const events: LearningStreamEvent[] = []

  for await (const event of learningUnit.stream({
    ...askCommand,
    conversationRef: 'student-v1:41',
  })) {
    events.push(event)
  }

  assert.deepEqual(events.slice(0, 2), [
    { type: 'text_delta', text: '先找已知条件。' },
    { type: 'text_delta', text: '再列方程。' },
  ])
  assert.equal(events[2].type, 'completed')
  if (events[2].type !== 'completed') assert.fail('expected completed event')
  assert.ok(events[2].outcome)
  assert.equal(events[2].outcome.answer.content, '先找已知条件。再列方程。')
  assert.equal(events[2].outcome.stateVersion, 4)
  assert.equal(events[2].outcome.answer.sources[0].documentRef, 'document:9')
})

test('the production compatibility Adapter normalizes a V1 answer behind LearningUnit', async () => {
  const v1Tutor: any = {
    sendMessage: async () => ({
      role: 'assistant',
      content: '用代入法先表示 x。',
      sources: [{
        citationLabel: 'S1',
        knowledgeBaseId: 3,
        documentId: 9,
        chunkId: 11,
        documentVersionId: 19,
        documentVersionRef: 'document-version:9:2',
        documentName: '数学七年级下册.pdf',
        snippet: '代入消元法',
      }],
    }),
    getMessages: async () => [{ sequence: 1 }, { sequence: 2 }],
  }
  const learningUnit = new LegacyTutorLearningUnit(v1Tutor, {} as any)

  const outcome = await learningUnit.execute({
    ...askCommand,
    conversationRef: 'student-v1:41',
  })

  assert.deepEqual(outcome, {
    unitId: 'student-v1:41',
    correlationId: 'cycle-1',
    stateVersion: 2,
    state: 'learning',
    answer: {
      content: '用代入法先表示 x。',
      sources: [{
        citationLabel: 'S1',
        knowledgeBaseRef: 'knowledge-base:3',
        documentRef: 'document:9',
        chunkRef: 'chunk:11',
        documentVersionId: 19,
        documentVersionRef: 'document-version:9:2',
        documentName: '数学七年级下册.pdf',
        snippet: '代入消元法',
      }],
    },
    evidenceRefs: [],
    nextAction: 'continue',
  })
})

test('the same production compatibility Adapter normalizes a V2 answer', async () => {
  const v2Tutor: any = {
    sendMessage: async () => ({
      userMessage: {
        id: 71,
        sessionId: 52,
        role: 'user',
        content: '二元一次方程组怎么解？',
        sequence: 3,
        createdAt: new Date('2026-08-24T02:00:00.000Z'),
      },
      assistantMessage: {
        id: 72,
        sessionId: 52,
        role: 'assistant',
        sequence: 4,
        content: '先把第一个方程变形。',
        sources: [{
          citationLabel: 'S1',
          knowledgeBaseId: 6,
          knowledgeBaseName: '七年级数学',
          documentId: 9,
          chunkId: 11,
          documentName: '数学七年级下册.pdf',
          fileType: 'pdf',
          fileHash: 'book-hash',
          chapter: '第七章',
          pageStart: 13,
          pageEnd: 14,
          snippet: '代入消元法',
        }],
        createdAt: new Date('2026-08-24T02:00:01.000Z'),
      },
      queryDetail: {
        queryPerformed: true,
        knowledgeBaseId: 6,
        totalFound: 3,
        retrievalMode: 'semantic',
      },
    }),
  }
  const learningUnit = new LegacyTutorLearningUnit({} as any, v2Tutor)

  const outcome = await learningUnit.execute({
    ...askCommand,
    conversationRef: 'student-v2:52',
  })

  assert.equal(outcome.unitId, 'student-v2:52')
  assert.equal(outcome.stateVersion, 4)
  assert.equal(outcome.answer.content, '先把第一个方程变形。')
  assert.deepEqual(outcome.answer.sources, [{
    citationLabel: 'S1',
    knowledgeBaseRef: 'knowledge-base:6',
    knowledgeBaseName: '七年级数学',
    documentRef: 'document:9',
    chunkRef: 'chunk:11',
    documentName: '数学七年级下册.pdf',
    fileType: 'pdf',
    fileHash: 'book-hash',
    chapter: '第七章',
    pageStart: 13,
    pageEnd: 14,
    snippet: '代入消元法',
  }])
  assert.deepEqual(outcome.messages, {
    learner: {
      messageRef: 'student-v2-message:71',
      conversationRef: 'student-v2:52',
      role: 'user',
      content: '二元一次方程组怎么解？',
      sequence: 3,
      occurredAt: '2026-08-24T02:00:00.000Z',
    },
    tutor: {
      messageRef: 'student-v2-message:72',
      conversationRef: 'student-v2:52',
      role: 'assistant',
      content: '先把第一个方程变形。',
      sequence: 4,
      occurredAt: '2026-08-24T02:00:01.000Z',
    },
  })
  assert.deepEqual(outcome.retrieval, {
    performed: true,
    knowledgeBaseRef: 'knowledge-base:6',
    totalFound: 3,
    mode: 'semantic',
  })
})

test('the compatibility Adapter forwards a selected content scope to either tutor generation path', async () => {
  const v1Calls: any[] = []
  const v2Calls: any[] = []
  const v1Tutor: any = {
    sendMessage: async (_sessionId: number, _userId: number, dto: any) => {
      v1Calls.push(dto)
      return { content: 'V1', sources: [] }
    },
    getMessages: async () => [{ sequence: 2 }],
  }
  const v2Tutor: any = {
    sendMessage: async (_sessionId: number, _userId: number, dto: any) => {
      v2Calls.push(dto)
      return {
        userMessage: { id: 1, sessionId: 52, role: 'user', content: '问题', sequence: 1, createdAt: new Date() },
        assistantMessage: { id: 2, sessionId: 52, role: 'assistant', content: 'V2', sequence: 2, sources: [], createdAt: new Date() },
        queryDetail: null,
      }
    },
  }
  const learningUnit = new LegacyTutorLearningUnit(v1Tutor, v2Tutor)
  const contentScope = {
    documentRef: 'document:9',
    chapterRef: 'document-outline:7',
    sectionRef: 'document-section:3',
  }

  await learningUnit.execute({ ...askCommand, contentScope })
  await learningUnit.execute({ ...askCommand, conversationRef: 'student-v2:52', contentScope })

  assert.deepEqual(v1Calls[0].contentScope, contentScope)
  assert.deepEqual(v2Calls[0].contentScope, contentScope)
})

test('LearningUnit rejects a non-student actor with a stable public error', async () => {
  const learningUnit = new InMemoryLearningUnit({ content: '不应生成回答' })

  await assert.rejects(
    () => learningUnit.execute({
      ...askCommand,
      actor: { actorId: 'parent:9', role: 'parent' },
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningCoreError)
      assert.equal(error.code, 'forbidden')
      return true
    },
  )
})

test('the production Adapter rejects malformed opaque references with a stable public error', async () => {
  const learningUnit = new LegacyTutorLearningUnit({} as any, {} as any)

  await assert.rejects(
    () => learningUnit.execute({
      ...askCommand,
      actor: { actorId: 'user:8', role: 'student' },
      conversationRef: 'student-v1:41',
    }),
    (error: unknown) => {
      assert.ok(error instanceof LearningCoreError)
      assert.equal(error.code, 'forbidden')
      return true
    },
  )
})

test('the production stream maps framework and provider failures to stable public error codes', async () => {
  const v1Tutor: any = {
    async *streamMessage() {
      throw {
        code: 'PROVIDER_SECRET_ERROR',
        message: '上游暂时不可用',
        getStatus: () => 503,
      }
    },
  }
  const learningUnit = new LegacyTutorLearningUnit(v1Tutor, {} as any)
  const events: LearningStreamEvent[] = []

  for await (const event of learningUnit.stream({
    ...askCommand,
    conversationRef: 'student-v1:41',
  })) {
    events.push(event)
  }

  assert.deepEqual(events, [{
    type: 'failed',
    code: 'dependency_unavailable',
    message: '上游暂时不可用',
  }])
})
