import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentController } from '../src/student/student.controller'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { PrismaTutorConversationKnowledgeBaseAccess } from '../src/learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access'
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

test('TutorConversation preserves a legacy empty PATCH as an owner-scoped no-op', async () => {
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => ({ ...row(), _count: { messages: 4 } }),
      update: async () => assert.fail('empty PATCH must not write the conversation'),
    },
  })

  const outcome = await handler.updateContext({
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'empty-patch-1', idempotencyKey: 'empty-patch-1', correlationId: 'empty-patch-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41',
  })

  assert.equal(outcome.conversationRef, 'student-v1:41')
  assert.equal(outcome.title, '一元一次方程复习')
})

test('TutorConversation stores a bounded instruction on only the current conversation', async () => {
  let updateArgs: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => ({ ...row(), learningRequirements: '项目默认要求', _count: { messages: 4 } }),
      update: async (args: any) => {
        updateArgs = args
        return { ...row(), learningRequirements: args.data.learningRequirements, _count: { messages: 4 } }
      },
    },
  })

  const outcome = await handler.updateContext({
    type: 'update_tutor_conversation_context',
    actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'instruction-1', idempotencyKey: 'instruction-1', correlationId: 'instruction-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41',
    learningRequirements: '先给一个提示，再让我自己完成步骤。',
  })

  assert.deepEqual(updateArgs, { where: { id: 41 }, data: { learningRequirements: '先给一个提示，再让我自己完成步骤。' } })
  assert.equal(outcome.learningRequirements, '先给一个提示，再让我自己完成步骤。')
})

test('TutorConversation accepts clearing the current conversation instruction', async () => {
  let updateArgs: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => ({ ...row(), learningRequirements: '先提示', _count: { messages: 4 } }),
      update: async (args: any) => { updateArgs = args; return { ...row(), learningRequirements: null, _count: { messages: 4 } } },
    },
  })

  await handler.updateContext({
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'instruction-clear', idempotencyKey: 'instruction-clear', correlationId: 'instruction-clear', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41', learningRequirements: null,
  })

  assert.equal(updateArgs.data.learningRequirements, null)
})

test('the V1 empty PATCH adapter does not reach StudentChatSessionService', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (command: any) => { commands.push(command); return row() },
    async *stream() {},
  }
  const legacySessions = { update: async () => assert.fail('empty PATCH must not reach StudentChatSessionService') }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, legacySessions as any)
  const result = await controller.updateSession(41, {}, {
    user: { id: 8 }, headers: { 'x-request-id': 'empty-patch-2', 'idempotency-key': 'empty-patch-2', 'x-correlation-id': 'empty-patch-2' },
  })

  assert.deepEqual(commands[0], {
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'empty-patch-2', idempotencyKey: 'empty-patch-2', correlationId: 'empty-patch-2', occurredAt: commands[0].context.occurredAt },
    conversationRef: 'student-v1:41',
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.equal(result.id, 41)
})

test('the V1 PATCH adapter passes a trimmed current-conversation instruction through LearningUnit', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (value: any) => {
      commands.push(value)
      return { ...row(), learningRequirements: '先提示，再让我独立完成' }
    },
    async *stream() {},
  }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, {} as any)
  const result = await controller.updateSession(41, { learningRequirements: '  先提示，再让我独立完成  ' }, {
    user: { id: 8 }, headers: { 'x-request-id': 'instruction-patch', 'idempotency-key': 'instruction-patch', 'x-correlation-id': 'instruction-patch' },
  })

  assert.equal(commands[0].type, 'update_tutor_conversation_context')
  assert.equal(commands[0].conversationRef, 'student-v1:41')
  assert.equal(commands[0].learningRequirements, '先提示，再让我独立完成')
  assert.equal(result.learningRequirements, '先提示，再让我独立完成')
})

test('the V1 create adapter carries a pre-first-message instruction into a new conversation', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (value: any) => {
      commands.push(value)
      return { ...row(), learningRequirements: value.learningRequirements, selectedModel: null, conversationRef: 'student-v1:41' }
    },
    async *stream() {},
  }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, {} as any)
  const result = await controller.createSession({ subject: '数学', grade: '七年级', learningRequirements: '  先问我思路，再给提示  ' }, {
    user: { id: 8 }, headers: { 'x-request-id': 'instruction-create', 'idempotency-key': 'instruction-create', 'x-correlation-id': 'instruction-create' },
  })

  assert.equal(commands[0].learningRequirements, '先问我思路，再给提示')
  assert.equal(result.learningRequirements, '先问我思路，再给提示')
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

test('TutorConversation soft-closes only the current student\'s active V1 conversations and invalidates their streams', async () => {
  const updates: any[] = []
  const invalidations: any[] = []
  let findManyArgs: any = null
  const transaction: any = {
    chatSession: {
      findFirst: async () => assert.fail('clear-all must not read one conversation'),
      findMany: async (args: any) => { findManyArgs = args; return [{ id: 41 }, { id: 42 }] },
      update: async (args: any) => { updates.push(args); return row() },
    },
    learningRoundStreamAttempt: { updateMany: async () => ({ count: 0 }) },
  }
  const handler = new TutorConversationHandler({
    $transaction: async (work: any) => work(transaction),
    chatSession: transaction.chatSession,
  }, {
    invalidateConversation: async (_transaction: any, input: any) => { invalidations.push(input) },
    assertClearAllSupported: async () => assert.fail('soft close must not reject bound round streams'),
  })

  const outcome = await handler.closeAll({
    type: 'close_all_tutor_conversations', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'clear-1', idempotencyKey: 'clear-1', correlationId: 'clear-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  })

  assert.deepEqual(findManyArgs, { where: { userId: 8, status: 1 }, select: { id: true } })
  assert.deepEqual(invalidations, [
    { chatSessionId: 41, conversationRef: 'student-v1:41' },
    { chatSessionId: 42, conversationRef: 'student-v1:42' },
  ])
  assert.deepEqual(updates.map(update => update.data), [
    { updatedAt: updates[0].data.updatedAt }, { status: 0 },
    { updatedAt: updates[2].data.updatedAt }, { status: 0 },
  ])
  assert.ok(updates[0].data.updatedAt instanceof Date)
  assert.ok(updates[2].data.updatedAt instanceof Date)
  assert.deepEqual(outcome, { closedCount: 2 })
})

test('the V1 clear-all adapter routes through LearningUnit without physically deleting history', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (command: any) => { commands.push(command); return { closedCount: 2 } },
    async *stream() {},
  }
  const legacySessions = { clearAll: async () => assert.fail('clear-all must not reach StudentChatSessionService') }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, legacySessions as any)
  const result = await controller.clearAllSessions({
    user: { id: 8 }, headers: { 'x-request-id': 'clear-2', 'idempotency-key': 'clear-2', 'x-correlation-id': 'clear-2' },
  })

  assert.deepEqual(commands[0], {
    type: 'close_all_tutor_conversations', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'clear-2', idempotencyKey: 'clear-2', correlationId: 'clear-2', occurredAt: commands[0].context.occurredAt },
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.deepEqual(result, { message: '已关闭所有AI会话，共关闭 2 条会话', deletedCount: 2 })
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
  sources: id === 11 ? [{ citationLabel: 'S1', documentId: 73, chunkId: 7, documentVersionId: 29, documentVersionRef: 'document-version:73:4' }] : null,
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
    include: { tutorAnswerIdentity: { select: { publicId: true, availability: true, deletedAt: true } } },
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
    attachments: null, sources: [{ citationLabel: 'S1', documentId: 73, chunkId: 7, documentVersionId: 29, documentVersionRef: 'document-version:73:4' }],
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
    { id: 11, sessionId: 41, role: 'user', content: '请解释这道题', attachments: firstMessage.attachments, sources: null, contentType: null, inputTokens: null, outputTokens: null, latencyMs: null, sequence: 1, createdAt: '2026-08-30T00:01:00.000Z', feedback: null },
    { id: 12, sessionId: 41, role: 'assistant', content: '先看题设。', attachments: null, sources: secondMessage.sources, contentType: null, inputTokens: 12, outputTokens: 34, latencyMs: 56, sequence: 2, createdAt: '2026-08-30T00:02:00.000Z', feedback: null, feedbackUnavailable: true },
  ])
  assert.equal((legacy[1].sources as any)[0].documentVersionRef, 'document-version:73:4')
  assert.equal(reads[0].limit, 100)
  assert.equal(reads[1].cursor, 'next-page')

  const page = await controller.getMessages(41, request, { limit: '2', cursor: 'next-page' })
  assert.deepEqual(page, {
    items: [{ id: 12, sessionId: 41, role: 'assistant', content: '先看题设。', attachments: null, sources: secondMessage.sources, contentType: null, inputTokens: 12, outputTokens: 34, latencyMs: 56, sequence: 2, createdAt: '2026-08-30T00:02:00.000Z', feedback: null, feedbackUnavailable: true }],
    nextCursor: null,
  })
  assert.equal(reads[2].limit, 2)
  assert.equal(reads[2].cursor, 'next-page')
})

test('TutorConversation creation-time KB access exposes every active textbook to students', async () => {
  const student = new PrismaTutorConversationKnowledgeBaseAccess({
    userRole: { findMany: async () => assert.fail('student textbook access must not require role lookup') },
    knowledgeBase: { findMany: async () => [{ id: 7 }] },
    knowledgeBasePermission: { findMany: async () => assert.fail('student textbook access must not require direct grants') },
    projectStudent: { findMany: async () => assert.fail('student textbook access must not require a project') },
    classStudent: { findMany: async () => assert.fail('student textbook access must not require a class') },
    projectClass: { findMany: async () => assert.fail('student textbook access must not require a class') },
    projectKnowledgeBase: { findMany: async () => assert.fail('student textbook access must not require project bindings') },
  } as any)
  assert.deepEqual(await student.filterActiveAccessible({ actorRef: 'student:8', knowledgeBaseRefs: ['knowledge-base:7', 'knowledge-base:9'] }), ['knowledge-base:7'])
})

test('TutorConversation owns V1 creation defaults and initial authorized KB context', async () => {
  const modelQueries: any[] = []
  let createArgs: any = null
  let accessInput: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => assert.fail('create must not read an existing conversation'),
      update: async () => assert.fail('create must not update a conversation'),
      create: async (args: any) => {
        createArgs = args
        return {
          ...row('关于数学的对话'), id: 51, selectedKbIds: '[7]', selectedModelId: 4,
          selectedModel: { id: 4, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' },
        }
      },
    },
    aiModel: { findFirst: async (args: any) => { modelQueries.push(args); return modelQueries.length === 1 ? null : { id: 4 } } },
  }, undefined, undefined, {
    filterActiveAccessible: async (input: any) => { accessInput = input; return ['knowledge-base:7'] },
  })

  const outcome = await handler.create({
    type: 'create_tutor_conversation', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'create-1', idempotencyKey: 'create-1', correlationId: 'create-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    subject: '数学', grade: '七年级', modelRef: 'model:9', knowledgeBaseRefs: ['knowledge-base:7', 'knowledge-base:9', 'knowledge-base:7'],
  })

  assert.deepEqual(modelQueries, [
    { where: { id: 9, isActive: 1, allowStudentSelect: 1, connectionStatus: 1 } },
    { where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 }, orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }], select: { id: true } },
  ])
  assert.deepEqual(accessInput, { actorRef: 'student:8', knowledgeBaseRefs: ['knowledge-base:7', 'knowledge-base:9'] })
  assert.deepEqual(createArgs, {
    data: { userId: 8, title: '关于数学的对话', subject: '数学', grade: '七年级', selectedModelId: 4, selectedKbIds: '[7]', learningRequirements: null },
    include: { selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } } },
  })
  assert.equal(outcome.conversationRef, 'student-v1:51')
  assert.deepEqual(outcome.selectedModel, { id: 4, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' })
})

test('the V1 POST adapter routes creation through LearningUnit and restores the legacy JSON', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (command: any) => {
      commands.push(command)
      return {
        conversationRef: 'student-v1:51', projectId: null, title: '关于数学的对话', subjectId: null,
        subject: '数学', grade: '七年级', selectedKbIds: '[7]', selectedModelId: 4,
        totalMessages: 0, totalTokens: 0, status: 1,
        startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
        createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:00:00.000Z',
        selectedModel: { id: 4, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' },
      }
    },
    async *stream() {},
  }
  const legacySessions = { create: async () => assert.fail('creation must not reach StudentChatSessionService') }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, legacySessions as any)
  const result = await controller.createSession({ subject: '数学', grade: '七年级', kbIds: [7, -1, 7], modelId: 0 }, {
    user: { id: 8 }, headers: { 'x-request-id': 'create-2', 'idempotency-key': 'create-2', 'x-correlation-id': 'create-2' },
  })

  assert.deepEqual(commands[0], {
    type: 'create_tutor_conversation', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'create-2', idempotencyKey: 'create-2', correlationId: 'create-2', occurredAt: commands[0].context.occurredAt },
    subject: '数学', grade: '七年级', knowledgeBaseRefs: ['knowledge-base:7', 'knowledge-base:7'],
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.deepEqual(result, {
    id: 51, userId: 8, projectId: null, title: '关于数学的对话', subjectId: null,
    subject: '数学', grade: '七年级', selectedKbIds: '[7]', selectedModelId: 4,
    totalMessages: 0, totalTokens: 0, status: 1,
    startedAt: '2026-08-30T00:00:00.000Z', endedAt: null,
    createdAt: '2026-08-30T00:00:00.000Z', updatedAt: '2026-08-30T00:00:00.000Z',
    selectedModel: { id: 4, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐' },
  })
})

test('TutorConversation switches an empty V1 conversation to authorized KBs and clears its old instruction pin', async () => {
  const sessionQueries: any[] = []
  let accessInput: any = null
  let updateManyArgs: any = null
  let current = { ...row('旧标题'), totalMessages: 0, instructionVersionId: 9, _count: { messages: 0 } }
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async (args: any) => {
        sessionQueries.push(args)
        return { ...current }
      },
      update: async () => assert.fail('a changed KB context must use compare-and-set'),
      updateMany: async (args: any) => {
        updateManyArgs = args
        current = { ...current, ...args.data }
        return { count: 1 }
      },
    },
  }, undefined, undefined, {
    filterActiveAccessible: async (input: any) => {
      accessInput = input
      return ['knowledge-base:73', 'knowledge-base:62']
    },
  })

  const outcome = await handler.updateContext({
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'scope-1', idempotencyKey: 'scope-1', correlationId: 'scope-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41', title: '新标题', knowledgeBaseRefs: ['knowledge-base:73', 'knowledge-base:62', 'knowledge-base:73'],
  })

  assert.deepEqual(sessionQueries, [
    { where: { id: 41, userId: 8 }, include: { _count: { select: { messages: true } } } },
    { where: { id: 41, userId: 8 } },
  ])
  assert.deepEqual(accessInput, { actorRef: 'student:8', knowledgeBaseRefs: ['knowledge-base:62', 'knowledge-base:73'] })
  assert.equal(current.instructionVersionId, null, 'the old instruction must not survive the scope change')
  assert.deepEqual(updateManyArgs, {
    where: { id: 41, userId: 8, totalMessages: 0, selectedKbIds: '[73]', messages: { none: {} } },
    data: { title: '新标题', selectedKbIds: '[62,73]', instructionVersionId: null },
  })
  assert.equal(outcome.title, '新标题')
})

test('TutorConversation blocks an in-place KB change whenever the conversation has a message', async () => {
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => ({ ...row(), totalMessages: 0, _count: { messages: 1 } }),
      update: async () => assert.fail('a message-bearing context must not update'),
      updateMany: async () => assert.fail('a message-bearing context must not compare-and-set'),
    },
  }, undefined, undefined, {
    filterActiveAccessible: async () => ['knowledge-base:62'],
  })

  await assert.rejects(
    () => handler.updateContext({
      type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'scope-2', idempotencyKey: 'scope-2', correlationId: 'scope-2', occurredAt: '2026-08-30T00:00:00.000Z' },
      conversationRef: 'student-v1:41', knowledgeBaseRefs: ['knowledge-base:62'],
    }),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'invalid_state'
      && error.details?.compatibilityCode === 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
  )
})

test('TutorConversation keeps a same empty KB scope compatible after messages exist', async () => {
  let updateArgs: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => ({ ...row(updateArgs ? '新标题' : '旧标题'), selectedKbIds: updateArgs ? '[]' : null, totalMessages: 2, _count: { messages: 2 } }),
      update: async () => assert.fail('same scope also requires compare-and-set'),
      updateMany: async (args: any) => { updateArgs = args; return { count: 1 } },
    },
  })

  const outcome = await handler.updateContext({
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'scope-2b', idempotencyKey: 'scope-2b', correlationId: 'scope-2b', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41', title: '新标题', knowledgeBaseRefs: [],
  })

  assert.deepEqual(updateArgs, { where: { id: 41, userId: 8, selectedKbIds: null }, data: { title: '新标题', selectedKbIds: '[]' } })
  assert.equal(outcome.title, '新标题')
})

test('the V1 PATCH adapter preserves an atomic title and KB context update', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (command: any) => {
      commands.push(command)
      return { ...row('新标题'), selectedKbIds: '[62,73]' }
    },
    async *stream() {},
  }
  const legacySessions = { update: async () => assert.fail('KB context update must not reach StudentChatSessionService') }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, legacySessions as any)
  const result = await controller.updateSession(41, { title: '新标题', kbIds: [73, -1, 62, 73] }, {
    user: { id: 8 }, headers: { 'x-request-id': 'scope-3', 'idempotency-key': 'scope-3', 'x-correlation-id': 'scope-3' },
  })

  assert.deepEqual(commands[0], {
    type: 'update_tutor_conversation_context', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'scope-3', idempotencyKey: 'scope-3', correlationId: 'scope-3', occurredAt: commands[0].context.occurredAt },
    conversationRef: 'student-v1:41', title: '新标题', knowledgeBaseRefs: ['knowledge-base:73', 'knowledge-base:62', 'knowledge-base:73'],
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.equal(result.title, '新标题')
  assert.equal(result.selectedKbIds, '[62,73]')
})

test('the V1 PATCH adapter restores the legacy KB switch conflict envelope', async () => {
  const learningUnit: any = {
    execute: async () => {
      throw new LearningCoreError('invalid_state', '切换知识库需要新建对话，旧对话记录将保留', {
        compatibilityCode: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
      })
    },
    async *stream() {},
  }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)

  await assert.rejects(
    () => controller.updateSession(41, { kbIds: [73] }, {
      user: { id: 8 }, headers: { 'x-request-id': 'scope-4', 'idempotency-key': 'scope-4', 'x-correlation-id': 'scope-4' },
    }),
    (error: unknown) => {
      assert.ok(error instanceof Error && 'getStatus' in error)
      const conflict = error as any
      assert.equal(conflict.getStatus(), 409)
      assert.deepEqual(conflict.getResponse(), {
        code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
        message: '切换知识库需要新建对话，旧对话记录将保留',
      })
      return true
    },
  )
})

test('TutorConversation changes a model only for the owning student and an eligible model', async () => {
  let sessionQuery: any = null
  let modelQuery: any = null
  let updateQuery: any = null
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async (args: any) => { sessionQuery = args; return row() },
      update: async (args: any) => { updateQuery = args; return { ...row(), selectedModelId: 7 } },
    },
    aiModel: { findFirst: async (args: any) => { modelQuery = args; return { id: 7 } } },
  })
  const outcome = await handler.setModel({
    type: 'set_tutor_conversation_model', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'model-1', idempotencyKey: 'model-1', correlationId: 'model-1', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:41', modelRef: 'model:7',
  })

  assert.deepEqual(sessionQuery, { where: { id: 41, userId: 8 } })
  assert.deepEqual(modelQuery, { where: { id: 7, isActive: 1, allowStudentSelect: 1, connectionStatus: 1 } })
  assert.deepEqual(updateQuery, {
    where: { id: 41 }, data: { selectedModelId: 7 }, select: { id: true, selectedModelId: true },
  })
  assert.deepEqual(outcome, { conversationRef: 'student-v1:41', modelRef: 'model:7' })
})

test('TutorConversation lists only the V1-safe eligible model projection in legacy order', async () => {
  let modelQuery: any = null
  const handler = new TutorConversationHandler({
    chatSession: { findFirst: async () => assert.fail('model catalog must not query a conversation'), update: async () => assert.fail('model catalog must not update a conversation') },
    aiModel: {
      findFirst: async () => assert.fail('model catalog must not select one model'),
      findMany: async (args: any) => {
        modelQuery = args
        return [{
          id: 7, name: 'gpt-5', displayName: 'GPT-5', usageTag: '推荐',
          provider: 'openai', modelCode: 'gpt-5', apiKey: 'secret', endpoint: 'https://provider.invalid', sortOrder: 1, adminNote: 'internal',
        }]
      },
    },
  } as any)

  const projection = await handler.listModels({
    view: 'tutor_conversation_models', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'models-1', correlationId: 'models-1', occurredAt: '2026-08-30T00:00:00.000Z' },
  })

  assert.deepEqual(modelQuery, {
    where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
    orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, displayName: true, usageTag: true },
  })
  assert.deepEqual(projection, {
    view: 'tutor_conversation_models',
    models: [{ modelRef: 'model:7', displayName: 'GPT-5', usageTag: '推荐', label: 'GPT-5 - 推荐' }],
  })
  assert.deepEqual(Object.keys(projection.models[0]).sort(), ['displayName', 'label', 'modelRef', 'usageTag'])
})

test('the V1 available model adapter reads the safe catalog through LearningUnit', async () => {
  const reads: any[] = []
  const learningUnit: any = {
    read: async (query: any) => {
      reads.push(query)
      return { view: 'tutor_conversation_models', models: [{ modelRef: 'model:7', displayName: 'GPT-5', usageTag: '推荐', label: 'GPT-5 - 推荐' }] }
    },
    async *stream() {},
  }
  const legacyService = { getAvailableModels: async () => assert.fail('model catalog must not reach StudentService') }
  const controller = new StudentController(legacyService as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const result = await controller.getAvailableModels({
    user: { id: 8 }, headers: { 'x-request-id': 'models-2', 'x-correlation-id': 'models-2' },
  })

  assert.deepEqual(reads[0], {
    view: 'tutor_conversation_models', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'models-2', correlationId: 'models-2', occurredAt: reads[0].context.occurredAt },
  })
  assert.equal(new Date(reads[0].context.occurredAt).toISOString(), reads[0].context.occurredAt)
  assert.deepEqual(result, [{ id: 7, displayName: 'GPT-5', usageTag: '推荐', label: 'GPT-5 - 推荐' }])
})

test('TutorConversation rejects an ineligible model without mutating the conversation', async () => {
  const handler = new TutorConversationHandler({
    chatSession: {
      findFirst: async () => row(),
      update: async () => assert.fail('ineligible model must not update the conversation'),
    },
    aiModel: { findFirst: async () => null },
  })
  await assert.rejects(
    () => handler.setModel({
      type: 'set_tutor_conversation_model', actor: { actorId: 'student:8', role: 'student' },
      context: { requestId: 'model-2', idempotencyKey: 'model-2', correlationId: 'model-2', occurredAt: '2026-08-30T00:00:00.000Z' },
      conversationRef: 'student-v1:41', modelRef: 'model:7',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('the V1 PUT model adapter routes through LearningUnit and preserves the legacy response', async () => {
  const commands: any[] = []
  const learningUnit: any = {
    execute: async (command: any) => { commands.push(command); return { conversationRef: 'student-v1:41', modelRef: 'model:7' } },
    async *stream() {},
  }
  const legacySessions = { setModel: async () => assert.fail('model selection must not reach StudentChatSessionService') }
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any, undefined, legacySessions as any)
  const result = await controller.setSessionModel(41, { modelId: 7 }, {
    user: { id: 8 }, headers: { 'x-request-id': 'model-3', 'idempotency-key': 'model-3', 'x-correlation-id': 'model-3' },
  })

  assert.deepEqual(commands[0], {
    type: 'set_tutor_conversation_model', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'model-3', idempotencyKey: 'model-3', correlationId: 'model-3', occurredAt: commands[0].context.occurredAt },
    conversationRef: 'student-v1:41', modelRef: 'model:7',
  })
  assert.equal(new Date(commands[0].context.occurredAt).toISOString(), commands[0].context.occurredAt)
  assert.deepEqual(result, { id: 41, selectedModelId: 7 })
})

test('older message pages start at the latest records, bind cursor direction and retain chronological display order', async () => {
  const all = [messageRow(11, 1), messageRow(12, 2), messageRow(13, 2), messageRow(14, 3)]
  const queries: any[] = []
  const handler = new TutorConversationHandler({
    chatSession: { findFirst: async () => row(), update: async () => assert.fail('read only') },
    chatMessage: { findMany: async (args: any) => {
      queries.push(args)
      const before = args.where.OR
      return [...all].reverse().filter(item => !before || item.sequence < before[0].sequence.lt
        || (item.sequence === before[1].sequence && item.id < before[1].id.lt)).slice(0, args.take)
    } },
  }, undefined, 'x'.repeat(32))
  const query = { view: 'tutor_conversation_messages' as const, actor: { actorId: 'student:8', role: 'student' as const },
    context: { requestId: 'older', correlationId: 'older', occurredAt: '2026-09-21T00:00:00Z' }, conversationRef: 'student-v1:41', limit: 2, direction: 'older' as const }
  const first = await handler.listMessages(query)
  assert.deepEqual(first.messages.map(m => m.messageRef), ['student-v1-message:13', 'student-v1-message:14'])
  assert.deepEqual(queries[0].orderBy, [{ sequence: 'desc' }, { id: 'desc' }])
  const second = await handler.listMessages({ ...query, cursor: first.nextCursor! })
  assert.deepEqual(second.messages.map(m => m.messageRef), ['student-v1-message:11', 'student-v1-message:12'])
  assert.equal(second.nextCursor, null)
  for (const altered of [{ direction: undefined }, { actor: { actorId: 'student:9', role: 'student' as const } }, { conversationRef: 'student-v1:42' }]) {
    await assert.rejects(handler.listMessages({ ...query, ...altered, cursor: first.nextCursor! }), (e: any) => e.code === 'invalid_command')
  }
})

test('V1 message adapter forwards explicit older direction and rejects unknown directions', async () => {
  const reads: any[] = []
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, {
    read: async (query: any) => { reads.push(query); return { messages: [], nextCursor: null } },
  } as any, {} as any)
  await controller.getMessages(41, { user: { id: 8 } }, { limit: '30', direction: 'older' })
  assert.equal(reads[0].direction, 'older')
  await assert.rejects(controller.getMessages(41, { user: { id: 8 } }, { direction: 'random' }))
})

for (const messageCount of [0, 2]) {
  test(`TutorConversation rejects a late same-KB write after another page switches context (${messageCount} messages)`, async () => {
    let current = { ...row('原标题'), totalMessages: 0, _count: { messages: 0 } }
    let resume!: () => void, entered!: () => void
    const gate = new Promise<void>(resolve => { resume = resolve })
    const reading = new Promise<void>(resolve => { entered = resolve })
    const handler = new TutorConversationHandler({
      chatSession: {
        findFirst: async () => ({ ...current }),
        update: async ({ data }: any) => (current = { ...current, ...data }),
        updateMany: async ({ where, data }: any) => {
          if (where.selectedKbIds !== current.selectedKbIds) return { count: 0 }
          current = { ...current, ...data }
          return { count: 1 }
        },
      },
    }, undefined, undefined, {
      filterActiveAccessible: async () => { entered(); await gate; return ['knowledge-base:73'] },
    })
    const pending = handler.updateContext({
      type: 'update_tutor_conversation_context', actor: command.actor, context: command.context,
      conversationRef: 'student-v1:41', title: '迟到标题', knowledgeBaseRefs: ['knowledge-base:73'],
    })
    await reading
    current = { ...current, title: '另页新标题', selectedKbIds: '[62]', totalMessages: messageCount, _count: { messages: messageCount } }
    resume()
    await assert.rejects(pending, (error: unknown) => error instanceof LearningCoreError
      && error.details?.compatibilityCode === 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION')
    assert.equal(current.selectedKbIds, '[62]')
    assert.equal(current.title, '另页新标题')
  })
}
