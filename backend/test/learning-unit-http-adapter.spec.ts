import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'
import { StudentController } from '../src/student/student.controller'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import type { AskLearningCommand, LearningUnit } from '../src/learning-core/public/v1'

test('TEST-TUTOR-012: V2 HTTP Adapter calls LearningUnit and preserves its response contract', async () => {
  const receivedCommands: AskLearningCommand[] = []
  const legacyService: any = {
    sendMessage: async () => assert.fail('V2 Controller must not bypass LearningUnit'),
  }
  const learningUnit: LearningUnit = {
    execute: async command => {
      receivedCommands.push(command)
      return {
        unitId: 'student-v2:52',
        correlationId: 'cycle-1',
        stateVersion: 4,
        state: 'learning',
        answer: {
          content: '先把第一个方程变形。',
          sources: [{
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
          }],
        },
        messages: {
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
        },
        retrieval: {
          performed: true,
          knowledgeBaseRef: 'knowledge-base:6',
          totalFound: 3,
          mode: 'semantic',
        },
        evidenceRefs: [],
        nextAction: 'continue',
      }
    },
    async *stream() {},
  }
  const controller = new StudentV2Controller(legacyService, learningUnit)

  const result = await controller.sendMessage(
    52,
    { content: '二元一次方程组怎么解？', modelId: 7 },
    {
      user: { id: 8 },
      headers: {
        'x-request-id': 'request-1',
        'idempotency-key': 'ask-1',
        'x-correlation-id': 'cycle-1',
      },
    },
  )

  const receivedCommand = receivedCommands[0]
  assert.equal(receivedCommand.conversationRef, 'student-v2:52')
  assert.equal(receivedCommand.actor.actorId, 'student:8')
  assert.equal((receivedCommand as any).modelRef, 'model:7')
  assert.equal(receivedCommand.context.correlationId, 'cycle-1')
  assert.deepEqual(result, {
    userMessage: {
      id: 71,
      sessionId: 52,
      role: 'user',
      content: '二元一次方程组怎么解？',
      sequence: 3,
      createdAt: '2026-08-24T02:00:00.000Z',
    },
    assistantMessage: {
      id: 72,
      sessionId: 52,
      role: 'assistant',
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
      sequence: 4,
      createdAt: '2026-08-24T02:00:01.000Z',
    },
    queryDetail: {
      queryPerformed: true,
      knowledgeBaseId: 6,
      totalFound: 3,
      retrievalMode: 'semantic',
    },
  })
})

test('TEST-TUTOR-012: V1 HTTP Adapter calls LearningUnit without changing attachments or debug fields', async () => {
  const calls: any[] = []
  const legacyResponse = {
    role: 'assistant',
    content: '我们先看 PDF 里的已知条件。',
    sources: [],
    modelName: 'Seven老师',
    debug: {
      llmCalled: true,
      fallbackUsed: false,
      selectedModelId: 7,
      provider: 'gateway',
      modelCode: 'deepseek-chat',
      retrievedChunkCount: 2,
      instructionPromptCount: 1,
      instructionPromptUsed: true,
      instructionPromptNames: ['引导式教学'],
      instructionPromptSource: 'KnowledgeBaseInstruction',
      llmLatencyMs: 120,
      responseLength: 18,
    },
  }
  const v1Tutor: any = {
    sendMessage: async (...args: any[]) => {
      calls.push(args)
      return legacyResponse
    },
    getMessages: async () => [{ sequence: 1 }, { sequence: 2 }],
  }
  const learningUnit = new LegacyTutorLearningUnit(v1Tutor, {} as any)
  const controller = new StudentController(v1Tutor, {} as any, {} as any, learningUnit)
  const attachment = {
    type: 'pdf',
    url: '/uploads/chat/math.pdf',
    fileName: '数学题.pdf',
    mimeType: 'application/pdf',
    size: 1024,
  }

  const result = await controller.sendMessage(
    41,
    { content: '请看这道题', attachments: [attachment], kbIds: [6] },
    {
      user: { id: 8, name: '小满' },
      headers: {
        'x-request-id': 'request-v1',
        'idempotency-key': 'ask-v1',
        'x-correlation-id': 'cycle-v1',
      },
    },
  )

  assert.deepEqual(calls, [[
    41,
    8,
    { content: '请看这道题', attachments: [attachment], kbIds: [6] },
    '小满',
  ]])
  assert.equal(result, legacyResponse)
})

test('TEST-TUTOR-010: V1 SSE HTTP Adapter consumes LearningUnit.stream and preserves frames and sources', async () => {
  const service: any = {
    sendMessageStream: async () => assert.fail('V1 SSE Controller must not bypass LearningUnit'),
  }
  const commands: AskLearningCommand[] = []
  const learningUnit: LearningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream(command) {
      commands.push(command)
      yield { type: 'text_delta', text: '先看' }
      yield { type: 'text_delta', text: '已知条件。' }
      yield {
        type: 'completed',
        outcome: {
          unitId: 'student-v1:41',
          correlationId: command.context.correlationId,
          stateVersion: 2,
          state: 'learning',
          answer: {
            content: '先看已知条件。',
            sources: [{
              citationLabel: 'S1',
              knowledgeBaseRef: 'knowledge-base:6',
              documentRef: 'document:9',
              chunkRef: 'chunk:11',
              documentName: '数学七年级下册.pdf',
              snippet: '已知条件',
            }],
          },
          evidenceRefs: [],
          nextAction: 'continue',
        },
      }
    },
  }
  const controller = new StudentController(service, {} as any, {} as any, learningUnit)
  const writes: string[] = []
  let ended = false
  const response: any = {
    setHeader: () => {},
    write: (chunk: string) => writes.push(chunk),
    end: () => { ended = true },
  }

  await controller.sendMessageStream(
    41,
    {
      content: '请继续讲解',
      kbIds: [6],
      attachments: [{
        type: 'pdf',
        url: '/uploads/chat/math.pdf',
        fileName: '数学题.pdf',
        mimeType: 'application/pdf',
        size: 1024,
      }],
    },
    {
      user: { id: 8, name: '小满' },
      headers: { 'x-request-id': 'request-sse', 'x-correlation-id': 'cycle-sse' },
    },
    response,
  )

  assert.deepEqual(writes, [
    'event: start\ndata: {}\n\n',
    'data: {"t":"先看"}\n\n',
    'data: {"t":"已知条件。"}\n\n',
    'event: done\ndata: {"sources":[{"citationLabel":"S1","knowledgeBaseId":6,"documentId":9,"chunkId":11,"documentName":"数学七年级下册.pdf","snippet":"已知条件"}]}\n\n',
  ])
  assert.equal(commands[0].conversationRef, 'student-v1:41')
  assert.equal(commands[0].context.correlationId, 'cycle-sse')
  assert.equal(commands[0].attachments?.[0].fileName, '数学题.pdf')
  assert.equal(ended, true)
})

test('TEST-TUTOR-010: V1 SSE HTTP Adapter preserves a stable LearningUnit failure code', async () => {
  const service: any = {
    sendMessageStream: async () => assert.fail('V1 SSE Controller must not bypass LearningUnit'),
  }
  const learningUnit: LearningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream() {
      yield {
        type: 'failed',
        code: 'KB_CONTEXT_MISMATCH',
        message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
      }
    },
  }
  const controller = new StudentController(service, {} as any, {} as any, learningUnit)
  const writes: string[] = []
  let ended = false
  const response: any = {
    setHeader: () => {},
    write: (chunk: string) => writes.push(chunk),
    end: () => { ended = true },
  }

  await controller.sendMessageStream(
    41,
    { content: '请继续讲解', kbIds: [6] },
    { user: { id: 8, name: '小满' } },
    response,
  )

  assert.deepEqual(writes, [
    'event: error\ndata: {"errorCode":"KB_CONTEXT_MISMATCH","message":"当前对话的知识库状态已变化，请刷新页面或新建对话"}\n\n',
  ])
  assert.equal(ended, true)
})

test('TEST-TUTOR-010: V1 SSE emits a stable error after partial output without a done frame', async () => {
  const learningUnit: LearningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream() {
      yield { type: 'text_delta', text: '已生成部分' }
      yield { type: 'failed', code: 'upstream_stream_failed', message: '上游流式连接中断' }
    },
  }
  const controller = new StudentController({} as any, {} as any, {} as any, learningUnit)
  const writes: string[] = []
  let ended = false
  const response: any = {
    setHeader: () => {},
    write: (chunk: string) => writes.push(chunk),
    end: () => { ended = true },
  }

  await controller.sendMessageStream(
    41,
    { content: '请继续讲解' },
    { user: { id: 8, name: '小满' } },
    response,
  )

  assert.deepEqual(writes, [
    'event: start\ndata: {}\n\n',
    'data: {"t":"已生成部分"}\n\n',
    'event: error\ndata: {"errorCode":"upstream_stream_failed","message":"上游流式连接中断"}\n\n',
  ])
  assert.equal(writes.some(chunk => chunk.startsWith('event: done')), false)
  assert.equal(ended, true)
})
