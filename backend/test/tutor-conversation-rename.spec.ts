import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentController } from '../src/student/student.controller'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'

const command = {
  type: 'rename_tutor_conversation' as const,
  actor: { actorId: 'student:8', role: 'student' as const },
  context: {
    requestId: 'rename-request',
    idempotencyKey: 'rename-1',
    correlationId: 'rename-1',
    occurredAt: '2026-08-30T00:00:00.000Z',
  },
  conversationRef: 'student-v1:41',
  title: '一元一次方程复习',
}

const closeCommand = {
  type: 'close_tutor_conversation' as const,
  actor: { actorId: 'student:8', role: 'student' as const },
  context: {
    requestId: 'close-request',
    idempotencyKey: 'close-1',
    correlationId: 'close-1',
    occurredAt: '2026-08-30T00:00:00.000Z',
  },
  conversationRef: 'student-v1:41',
}

const listQuery = {
  view: 'tutor_conversations' as const,
  actor: { actorId: 'student:8', role: 'student' as const },
  context: {
    requestId: 'list-request',
    correlationId: 'list-1',
    occurredAt: '2026-08-30T00:00:00.000Z',
  },
  subject: '数学',
}

const row = (title = command.title) => ({
  id: 41,
  projectId: null,
  title,
  subjectId: null,
  subject: '数学',
  grade: '七年级',
  selectedKbIds: '[73]',
  selectedModelId: 5,
  totalMessages: 4,
  totalTokens: 120,
  status: 1,
  startedAt: new Date('2026-08-30T00:00:00.000Z'),
  endedAt: null,
  createdAt: new Date('2026-08-30T00:00:00.000Z'),
  updatedAt: new Date('2026-08-30T00:01:00.000Z'),
})

test('LearningUnit private TutorConversation owns a V1 title-only rename', async () => {
  let findArgs: any = null
  let updateArgs: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async (args: any) => { findArgs = args; return row('旧标题') },
      update: async (args: any) => { updateArgs = args; return row() },
    },
  })

  const outcome = await handler.rename(command)

  assert.deepEqual(findArgs, { where: { id: 41, userId: 8 } })
  assert.deepEqual(updateArgs, { where: { id: 41 }, data: { title: '一元一次方程复习' } })
  assert.equal(outcome.conversationRef, 'student-v1:41')
  assert.equal(outcome.title, '一元一次方程复习')
})

test('the V1 PATCH adapter routes title-only updates through LearningUnit and preserves the legacy shape', async () => {
  const commands: any[] = []
  const legacySessions = { update: async () => assert.fail('title-only update must not reach StudentChatSessionService') }
  const learningUnit: any = {
    execute: async (value: any) => {
      commands.push(value)
      return {
        conversationRef: 'student-v1:41',
        projectId: null,
        title: '一元一次方程复习',
        subjectId: null,
        subject: '数学',
        grade: '七年级',
        selectedKbIds: '[73]',
        selectedModelId: 5,
        totalMessages: 4,
        totalTokens: 120,
        status: 1,
        startedAt: '2026-08-30T00:00:00.000Z',
        endedAt: null,
        createdAt: '2026-08-30T00:00:00.000Z',
        updatedAt: '2026-08-30T00:01:00.000Z',
      }
    },
    async *stream() {},
  }
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, learningUnit, {} as any,
    undefined, legacySessions as any,
  )
  const result = await controller.updateSession(41, { title: '一元一次方程复习' }, {
    user: { id: 8 },
    headers: { 'x-request-id': 'rename-request', 'idempotency-key': 'rename-1', 'x-correlation-id': 'rename-1' },
  })

  assert.deepEqual(commands[0], {
    ...command,
    context: {
      ...command.context,
      occurredAt: commands[0].context.occurredAt,
    },
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.deepEqual(result, {
    id: 41, userId: 8, projectId: null, title: '一元一次方程复习', subjectId: null,
    subject: '数学', grade: '七年级', selectedKbIds: '[73]', selectedModelId: 5,
    totalMessages: 4, totalTokens: 120, status: 1,
    startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
    createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:01:00.000Z',
  })
})

test('TutorConversation does not disclose another student\'s V1 conversation', async () => {
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => null,
      update: async () => assert.fail('missing conversation must not be renamed'),
    },
  })
  await assert.rejects(
    () => handler.rename(command),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('LearningUnit private TutorConversation closes a V1 conversation without deleting its history', async () => {
  const updates: any[] = []
  const invalidations: any[] = []
  let findArgs: any = null
  const transaction: any = {
    chatSession: {
      findFirst: async (args: any) => { findArgs = args; return row() },
      update: async (args: any) => { updates.push(args); return row() },
    },
    learningRoundStreamAttempt: { updateMany: async () => ({ count: 0 }) },
  }
  const handler = new TutorConversationHandler({
    $transaction: async (work: any) => work(transaction),
    chatSession: transaction.chatSession,
  }, {
    invalidateConversation: async (_transaction: any, input: any) => { invalidations.push(input) },
    assertClearAllSupported: async () => {},
  })

  const outcome = await handler.close(closeCommand)

  assert.deepEqual(findArgs, { where: { id: 41, userId: 8 } })
  assert.equal(updates.length, 2)
  assert.deepEqual(updates[1], { where: { id: 41 }, data: { status: 0 } })
  assert.deepEqual(invalidations, [{ chatSessionId: 41, conversationRef: 'student-v1:41' }])
  assert.deepEqual(outcome, { conversationRef: 'student-v1:41', message: '删除成功' })
})

test('the V1 DELETE adapter closes through LearningUnit and preserves its legacy response', async () => {
  const commands: any[] = []
  const legacySessions = { delete: async () => assert.fail('single session close must not reach StudentChatSessionService') }
  const learningUnit: any = {
    execute: async (value: any) => { commands.push(value); return { conversationRef: 'student-v1:41', message: '删除成功' } },
    async *stream() {},
  }
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, learningUnit, {} as any,
    undefined, legacySessions as any,
  )

  const result = await controller.deleteSession(41, {
    user: { id: 8 },
    headers: { 'x-request-id': 'close-request', 'idempotency-key': 'close-1', 'x-correlation-id': 'close-1' },
  })

  assert.deepEqual(commands[0], {
    ...closeCommand,
    context: { ...closeCommand.context, occurredAt: commands[0].context.occurredAt },
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.deepEqual(result, { message: '删除成功' })
})

test('LearningUnit private TutorConversation lists only the current student\'s active conversations', async () => {
  let findManyArgs: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => null,
      update: async () => assert.fail('list must not update a conversation'),
      findMany: async (args: any) => {
        findManyArgs = args
        return [{
          ...row(),
          _count: { messages: 6 },
          selectedModel: { id: 5, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' },
        }]
      },
    },
  })

  const projection = await handler.list(listQuery)

  assert.deepEqual(findManyArgs, {
    where: { userId: 8, status: 1, subject: '数学' },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { messages: true } },
      selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } },
    },
  })
  assert.deepEqual(projection, {
    view: 'tutor_conversations',
    conversations: [{
      conversationRef: 'student-v1:41', projectId: null, title: '一元一次方程复习', subjectId: null,
      subject: '数学', grade: '七年级', selectedKbIds: '[73]', selectedModelId: 5,
      totalMessages: 4, totalTokens: 120, status: 1,
      startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
      createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:01:00.000Z',
      selectedModel: { id: 5, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' }, messageCount: 6,
    }],
  })
})

test('the V1 GET adapter reads through LearningUnit and restores the legacy session JSON', async () => {
  const queries: any[] = []
  const legacySessions = { list: async () => assert.fail('session list must not reach StudentChatSessionService') }
  const learningUnit: any = {
    read: async (value: any) => {
      queries.push(value)
      return {
        view: 'tutor_conversations',
        conversations: [{
          conversationRef: 'student-v1:41', projectId: null, title: '一元一次方程复习', subjectId: null,
          subject: '数学', grade: '七年级', selectedKbIds: '[73]', selectedModelId: 5,
          totalMessages: 4, totalTokens: 120, status: 1,
          startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
          createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:01:00.000Z',
          selectedModel: { id: 5, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' }, messageCount: 6,
        }],
      }
    },
    async *stream() {},
  }
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, learningUnit, {} as any,
    undefined, legacySessions as any,
  )

  const result = await controller.getSessions({
    user: { id: 8 },
    headers: { 'x-request-id': 'list-request', 'x-correlation-id': 'list-1' },
  }, '数学')

  assert.deepEqual(queries[0], {
    ...listQuery,
    context: { ...listQuery.context, occurredAt: queries[0].context.occurredAt },
  })
  assert.equal(new Date(queries[0].context.occurredAt).toISOString(), queries[0].context.occurredAt)
  assert.deepEqual(result, [{
    id: 41, userId: 8, projectId: null, title: '一元一次方程复习', subjectId: null,
    subject: '数学', grade: '七年级', selectedKbIds: '[73]', selectedModelId: 5,
    totalMessages: 4, totalTokens: 120, status: 1,
    startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
    createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:01:00.000Z',
    selectedModel: { id: 5, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' },
    _count: { messages: 6 },
  }])
})

const messageRow = (id: number, sequence: number, role = 'assistant') => ({
  id,
  role,
  content: `消息 ${id}`,
  attachments: id === 11 ? [{ type: 'pdf', url: '/uploads/chat/math.pdf' }] : null,
  sources: id === 11 ? [{ citationLabel: 'S1', documentId: 73, chunkId: 7 }] : null,
  contentType: null,
  inputTokens: null,
  outputTokens: id,
  latencyMs: null,
  sequence,
  createdAt: new Date(`2026-08-30T00:0${id - 10}:00.000Z`),
})

test('TutorConversation reads only the owner\'s V1 messages with stable keyset pagination', async () => {
  const messageQueries: any[] = []
  const rows = [messageRow(11, 1, 'user'), messageRow(12, 2), messageRow(13, 3)]
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => row(),
      update: async () => assert.fail('message read must not update the conversation'),
    },
    chatMessage: {
      findMany: async (args: any) => {
        messageQueries.push(args)
        return args.where.OR ? [rows[2]] : rows
      },
    },
  }, undefined, 'x'.repeat(32))
  const query = {
    view: 'tutor_conversation_messages' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context: { requestId: 'messages-1', correlationId: 'messages-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41',
    limit: 2,
  }

  const first = await handler.listMessages(query)
  assert.deepEqual(messageQueries[0], {
    where: { sessionId: 41 },
    orderBy: [{ sequence: 'asc' }, { id: 'asc' }],
    take: 3,
  })
  assert.deepEqual(first.messages.map(message => message.messageRef), ['student-v1-message:11', 'student-v1-message:12'])
  assert.deepEqual(first.messages[0].attachments, rows[0].attachments)
  assert.equal(typeof first.nextCursor, 'string')

  const second = await handler.listMessages({ ...query, cursor: first.nextCursor! })
  assert.deepEqual(messageQueries[1].where, {
    sessionId: 41,
    OR: [{ sequence: { gt: 2 } }, { sequence: 2, id: { gt: 12 } }],
  })
  assert.deepEqual(second.messages.map(message => message.messageRef), ['student-v1-message:13'])
  assert.equal(second.nextCursor, null)
})

test('TutorConversation message read does not disclose another student\'s V1 conversation', async () => {
  const handler = new TutorConversationHandler({
    chatSession: { findFirst: async () => null, update: async () => assert.fail('missing conversation must not update') },
    chatMessage: { findMany: async () => assert.fail('missing conversation must not read messages') },
  }, undefined, 'x'.repeat(32))
  await assert.rejects(
    () => handler.listMessages({
      view: 'tutor_conversation_messages', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'messages-2', correlationId: 'messages-2', occurredAt: '2026-08-30T00:00:00.000Z' },
      conversationRef: 'student-v1:41', limit: 30,
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('TutorConversation fails closed when a message continuation cannot be signed', async () => {
  const handler = new TutorConversationHandler({
    chatSession: { findFirst: async () => row(), update: async () => assert.fail('message read must not update') },
    chatMessage: { findMany: async () => [messageRow(11, 1), messageRow(12, 2)] },
  }, undefined, 'short')
  await assert.rejects(
    () => handler.listMessages({
      view: 'tutor_conversation_messages', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'messages-3', correlationId: 'messages-3', occurredAt: '2026-08-30T00:00:00.000Z' },
      conversationRef: 'student-v1:41', limit: 1,
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
})

test('the V1 message GET adapter aggregates the legacy array and exposes explicit cursor pages', async () => {
  const reads: any[] = []
  const firstMessage = {
    messageRef: 'student-v1-message:11', role: 'user', content: '请解释这道题',
    attachments: [{ type: 'pdf', url: '/uploads/chat/math.pdf' }], sources: null,
    contentType: null, inputTokens: null, outputTokens: null, latencyMs: null,
    sequence: 1, createdAt: '2026-08-30T00:01:00.000Z',
  }
  const secondMessage = {
    messageRef: 'student-v1-message:12', role: 'assistant', content: '先看题设。',
    attachments: null, sources: [{ citationLabel: 'S1', documentId: 73, chunkId: 7 }],
    contentType: null, inputTokens: 12, outputTokens: 34, latencyMs: 56,
    sequence: 2, createdAt: '2026-08-30T00:02:00.000Z',
  }
  const learningUnit: any = {
    read: async (value: any) => {
      reads.push(value)
      if (value.cursor === 'next-page') return { view: 'tutor_conversation_messages', messages: [secondMessage], nextCursor: null }
      return { view: 'tutor_conversation_messages', messages: [firstMessage], nextCursor: 'next-page' }
    },
    async *stream() {},
  }
  const legacySessions = { listMessages: async () => assert.fail('message GET must not reach StudentChatSessionService') }
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any, learningUnit, {} as any,
    undefined, legacySessions as any,
  )
  const request = { user: { id: 8 }, headers: { 'x-request-id': 'messages-3', 'x-correlation-id': 'messages-3' } }

  const legacy = await controller.getMessages(41, request, {})
  assert.deepEqual(legacy, [
    { id: 11, sessionId: 41, role: 'user', content: '请解释这道题', attachments: firstMessage.attachments, sources: null, contentType: null, inputTokens: null, outputTokens: null, latencyMs: null, sequence: 1, createdAt: '2026-08-30T00:01:00.000Z' },
    { id: 12, sessionId: 41, role: 'assistant', content: '先看题设。', attachments: null, sources: secondMessage.sources, contentType: null, inputTokens: 12, outputTokens: 34, latencyMs: 56, sequence: 2, createdAt: '2026-08-30T00:02:00.000Z' },
  ])
  assert.equal(reads[0].limit, 100)
  assert.equal(reads[1].cursor, 'next-page')

  const page = await controller.getMessages(41, request, { limit: '2', cursor: 'next-page' })
  assert.deepEqual(page, {
    items: [{ id: 12, sessionId: 41, role: 'assistant', content: '先看题设。', attachments: null, sources: secondMessage.sources, contentType: null, inputTokens: 12, outputTokens: 34, latencyMs: 56, sequence: 2, createdAt: '2026-08-30T00:02:00.000Z' }],
    nextCursor: null,
  })
  assert.equal(reads[2].limit, 2)
  assert.equal(reads[2].cursor, 'next-page')
})
