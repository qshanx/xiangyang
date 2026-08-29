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
