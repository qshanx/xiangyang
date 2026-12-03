import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'
import { StudentController } from '../src/student/student.controller'
import { LegacyTutorLearningUnit } from '../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'
import { LearningCoreError, type AskLearningCommand, type LearningUnit } from '../src/learning-core/public/v1'
import { attachLegacyV1Response } from '../src/learning-core/adapters/http/v1-legacy-response'

const sseStartFrames = [
  `:${' '.repeat(8192)}\n\n`,
  'event: start\ndata: {}\n\n',
]

test('TEST-TUTOR-012: V2 HTTP Adapter calls LearningUnit and preserves its response contract', async () => {
  const receivedCommands: AskLearningCommand[] = []
  const legacyService: any = {
    sendMessage: async () => assert.fail('V2 Controller must not bypass LearningUnit'),
  }
  const learningUnit = {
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
            documentVersionId: 19,
            documentVersionRef: 'document-version:9:2',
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
  } as unknown as LearningUnit
  const controller = new StudentV2Controller(legacyService, learningUnit)

  const result = await controller.sendMessage(
    52,
    { content: '二元一次方程组怎么解？', modelId: 7, taskId: 77 },
    {
      user: { id: 8, activeRole: 'student', roles: ['student'] },
      headers: {
        'x-request-id': 'request-1',
        'idempotency-key': 'ask-1',
        'x-correlation-id': 'cycle-1',
      },
    },
    {},
  )

  const receivedCommand = receivedCommands[0]
  assert.equal(receivedCommand.conversationRef, 'student-v2:52')
  assert.equal(receivedCommand.actor.actorId, 'student:8')
  assert.equal((receivedCommand as any).modelRef, 'model:7')
  assert.equal(receivedCommand.taskRef, 'daily-task:77')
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
        documentVersionId: 19,
        documentVersionRef: 'document-version:9:2',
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

test('TEST-TUTOR-012: V2 HTTP Adapter preserves document-scoped outline sources as chunkId zero', async () => {
  const learningUnit = {
    execute: async () => ({
      unitId: 'student-v2:52',
      correlationId: 'cycle-outline',
      stateVersion: 4,
      state: 'learning',
      answer: {
        content: '第七章 南方地区。\n\n教材来源：[S1]',
        sources: [{
          citationLabel: 'S1',
          knowledgeBaseRef: 'knowledge-base:6',
          documentRef: 'document:9',
          documentName: '地理七年级下册.pdf',
          snippet: '第七章 南方地区',
        }],
      },
      messages: {
        learner: {
          messageRef: 'student-v2-message:71',
          conversationRef: 'student-v2:52',
          role: 'user',
          content: '请列出完整目录',
          sequence: 3,
          occurredAt: '2026-08-24T02:00:00.000Z',
        },
        tutor: {
          messageRef: 'student-v2-message:72',
          conversationRef: 'student-v2:52',
          role: 'assistant',
          content: '第七章 南方地区。\n\n教材来源：[S1]',
          sequence: 4,
          occurredAt: '2026-08-24T02:00:01.000Z',
        },
      },
      retrieval: {
        performed: true,
        knowledgeBaseRef: 'knowledge-base:6',
        totalFound: 1,
        mode: 'outline',
      },
      evidenceRefs: [],
      nextAction: 'continue',
    }),
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentV2Controller({} as any, learningUnit)

  const result = await controller.sendMessage(
    52,
    { content: '请列出完整目录' },
    { user: { id: 8, activeRole: 'student', roles: ['student'] }, headers: {} },
    {},
  )

  assert.equal(result.assistantMessage.sources[0].chunkId, 0)
  assert.equal(result.queryDetail?.retrievalMode, 'outline')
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
  const controller = new StudentController(
    v1Tutor,
    {} as any,
    {} as any,
    {} as any,
    learningUnit as unknown as LearningUnit,
    {} as any,
  )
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

  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].slice(0, 4), [
    41,
    8,
    { content: '请看这道题', attachments: [attachment], kbIds: [6] },
    '小满',
  ])
  assert.deepEqual(calls[0][4], {
    requestId: 'request-v1',
    idempotencyKey: 'ask-v1',
    correlationId: 'cycle-v1',
    occurredAt: calls[0][4].occurredAt,
    conversationRef: 'student-v1:41',
  })
  assert.match(calls[0][4].occurredAt, /^\d{4}-\d{2}-\d{2}T/)
  assert.deepEqual(result, legacyResponse)
})

test('TEST-TUTOR-012: V1 HTTP Adapter appends a server-derived goal suggestion without losing legacy fields', async () => {
  const outcome: any = {
    unitId: 'student-v1:41', correlationId: 'cycle-v1', stateVersion: 2, state: 'learning',
    answer: { content: '先理解分数的意义。', sources: [] }, evidenceRefs: [], nextAction: 'continue',
    goalSuggestion: {
      contract: 'goal-suggestion.v1', action: 'preview_goal',
      candidates: [{ lessonRef: 'lesson:4', lessonTitle: '分数', knowledgePointRef: 'knowledge-point:9', title: '分数意义', reasonCode: 'exact_name', versionFence: 'server-fence' }],
    },
  }
  attachLegacyV1Response(outcome, {
    role: 'assistant', content: '先理解分数的意义。', sources: [], modelName: 'Seven老师',
    debug: { llmCalled: true, selectedModelId: 7 },
  })
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any,
    { execute: async () => outcome, async *stream() {} } as unknown as LearningUnit,
    {} as any,
  )

  const result = await controller.sendMessage(
    41,
    { content: '请讲解分数' },
    { user: { id: 8, name: '小满' }, headers: {} },
  )

  assert.deepEqual(result, {
    role: 'assistant', content: '先理解分数的意义。', sources: [], modelName: 'Seven老师',
    debug: { llmCalled: true, selectedModelId: 7 },
    goalSuggestion: {
      contract: 'goal-suggestion.v1', action: 'preview_goal',
      candidates: [{ lessonRef: 'lesson:4', lessonTitle: '分数', knowledgePointRef: 'knowledge-point:9', title: '分数意义', reasonCode: 'exact_name', versionFence: 'server-fence' }],
    },
  })
})

test('TEST-TUTOR-012: V1 non-streaming adapter preserves LearningUnit failure status', async () => {
  const controller = new StudentController(
    {} as any, {} as any, {} as any, {} as any,
    {
      execute: async () => {
        throw new LearningCoreError('invalid_state', '当前对话的知识库状态已变化，请刷新页面或新建对话')
      },
      async *stream() {},
    } as unknown as LearningUnit,
    {} as any,
  )

  await assert.rejects(
    () => controller.sendMessage(
      41,
      { content: '请继续讲解' },
      { user: { id: 8, name: '小满' }, headers: { 'x-request-id': 'request-v1-error', 'idempotency-key': 'ask-v1-error', 'x-correlation-id': 'cycle-v1-error' } },
    ),
    (error: unknown) => {
      assert.ok(error instanceof Error && 'getStatus' in error)
      const httpError = error as any
      assert.equal(httpError.getStatus(), 409)
      assert.deepEqual(httpError.getResponse(), {
        code: 'invalid_state',
        message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
      })
      return true
    },
  )
})

test('TEST-TUTOR-012: student teachback HTTP Adapter forwards the public reasoning command unchanged', async () => {
  const commands: any[] = []
  const learningUnit = {
    execute: async (command: any) => {
      commands.push(command)
      return {
        unitId: 'lesson:41',
        correlationId: 'cycle-1',
        stateVersion: 2,
        state: 'checking',
        teachback: {
          passed: false,
          score: 75,
          dimensions: {
            conceptCorrect: true,
            evidenceUsed: true,
            logicalSteps: true,
            followUpHandled: false,
          },
          feedback: '请补充关键依据。',
          followUpQuestion: '代入后为什么能消元？',
        },
        mastery: 'awaiting_teachback',
        evidenceRefs: ['learning-evidence:2'],
        nextAction: 'explain_reasoning',
      }
    },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    learningUnit,
    {} as any,
  )

  const result = await controller.submitTeachback(41, {
    assessmentRef: 'micro-assessment:41-cycle-1',
    explanation: '先把一个未知数表示出来，再代入另一个方程。',
    followUpQuestion: '代入后为什么能消元？',
    followUpAnswer: '同类项合并后只剩另一个未知数。',
    knowledgePointIds: [12],
    modelId: 9,
  }, {
    user: { id: 8 },
    headers: {
      'x-request-id': 'teachback-request-1',
      'idempotency-key': 'teachback-key-1',
      'x-correlation-id': 'cycle-1',
    },
  })

  assert.equal(commands.length, 1)
  assert.deepEqual(commands[0], {
    type: 'explain_reasoning',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'teachback-request-1',
      idempotencyKey: 'teachback-key-1',
      correlationId: 'cycle-1',
      causationId: 'micro-assessment:41-cycle-1',
      occurredAt: commands[0].context.occurredAt,
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-cycle-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    explanation: '先把一个未知数表示出来，再代入另一个方程。',
    followUpQuestion: '代入后为什么能消元？',
    followUpAnswer: '同类项合并后只剩另一个未知数。',
    modelRef: 'model:9',
  })
  assert.equal(result.nextAction, 'explain_reasoning')
  assert.equal(result.teachback.followUpQuestion, '代入后为什么能消元？')
})

test('TEST-TUTOR-010: V1 SSE HTTP Adapter consumes LearningUnit.stream and preserves frames and sources', async () => {
  const service: any = {
    sendMessageStream: async () => assert.fail('V1 SSE Controller must not bypass LearningUnit'),
  }
  const commands: AskLearningCommand[] = []
  const learningUnit = {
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
              documentVersionId: 19,
              documentVersionRef: 'document-version:9:2',
              documentName: '数学七年级下册.pdf',
              snippet: '已知条件',
            }],
          },
          evidenceRefs: [],
          nextAction: 'continue',
        },
      }
    },
  } as unknown as LearningUnit
  const controller = new StudentController(service, {} as any, {} as any, {} as any, learningUnit, {} as any)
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
      taskId: 77,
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
    ...sseStartFrames,
    'data: {"t":"先看"}\n\n',
    'data: {"t":"已知条件。"}\n\n',
    'event: done\ndata: {"sources":[{"citationLabel":"S1","knowledgeBaseId":6,"documentId":9,"chunkId":11,"documentVersionId":19,"documentVersionRef":"document-version:9:2","documentName":"数学七年级下册.pdf","snippet":"已知条件"}]}\n\n',
  ])
  assert.equal(commands[0].conversationRef, 'student-v1:41')
  assert.equal(commands[0].context.correlationId, 'cycle-sse')
  assert.equal(commands[0].taskRef, 'daily-task:77')
  assert.equal(commands[0].attachments?.[0].fileName, '数学题.pdf')
  assert.equal(ended, true)
})

test('普通 V1 SSE 完成帧在保存正文不同于流式草稿时返回保存正文', async () => {
  const draft = '性质见 PDF 第 33 页。'
  const saved = '性质请点开教材原页。'
  const learningUnit = {
    execute: async () => assert.fail('应通过流式 Interface 完成'),
    async *stream(command: AskLearningCommand) {
      yield { type: 'text_delta', text: draft }
      yield { type: 'completed', outcome: {
        unitId: 'student-v1:41', correlationId: command.context.correlationId, stateVersion: 2,
        state: 'learning', answer: { content: saved, sources: [] }, evidenceRefs: [], nextAction: 'continue',
      } }
    },
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const writes: string[] = []
  const response: any = { setHeader() {}, write: (chunk: string) => writes.push(chunk), end() {} }

  await controller.sendMessageStream(41, { content: '解释教材中的定理' }, { user: { id: 8, name: '合成学生' }, headers: {} }, response)

  assert.deepEqual(writes, [
    ...sseStartFrames,
    `data: ${JSON.stringify({ t: draft })}\n\n`,
    `event: done\ndata: ${JSON.stringify({ sources: [], content: saved })}\n\n`,
  ])
})

test('TEST-TUTOR-010: V1 SSE sends its start frame before an upstream model produces a delta', async () => {
  let release!: () => void
  const waitingForModel = new Promise<void>(resolve => { release = resolve })
  const learningUnit = {
    async *stream() {
      await waitingForModel
      yield {
        type: 'completed',
        outcome: {
          unitId: 'student-v1:41', correlationId: 'cycle-start', stateVersion: 2, state: 'learning',
          answer: { content: '', sources: [] }, evidenceRefs: [], nextAction: 'continue',
        },
      }
    },
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const writes: string[] = []
  const response: any = { setHeader: () => {}, write: (chunk: string) => writes.push(chunk), end: () => {} }

  const pending = controller.sendMessageStream(
    41,
    { content: '请继续讲解' },
    { user: { id: 8, name: '小满' }, headers: {} },
    response,
  )

  await Promise.resolve()
  assert.deepEqual(writes, sseStartFrames)
  release()
  await pending
})

test('TEST-TUTOR-010: V1 SSE terminal appends a goal suggestion while retaining legacy sources', async () => {
  const outcome: any = {
    unitId: 'student-v1:41', correlationId: 'cycle-sse', stateVersion: 2, state: 'learning',
    answer: { content: '先理解分数的意义。', sources: [] }, evidenceRefs: [], nextAction: 'continue',
  }
  attachLegacyV1Response(outcome, {
    content: '先理解分数的意义。',
    sources: [{ citationLabel: 'S1', documentId: 9, snippet: '分数表示整体的一部分' }],
  })
  const legacyLearningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream() {
      yield { type: 'completed', outcome }
    },
  }
  const learningUnit = new RoutedLearningUnit(
    legacyLearningUnit as any,
    {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined,
    { suggest: async () => [{ lessonRef: 'lesson:4', lessonTitle: '分数', knowledgePointRef: 'knowledge-point:9', title: '分数意义', reasonCode: 'exact_name', versionFence: 'server-fence' }] } as any,
  ) as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const writes: string[] = []
  let ended = false

  await controller.sendMessageStream(
    41,
    { content: '请讲解分数' },
    { user: { id: 8, name: '小满' }, headers: {} },
    { setHeader: () => {}, write: (chunk: string) => writes.push(chunk), end: () => { ended = true } } as any,
  )

  assert.deepEqual(writes, [
    ...sseStartFrames,
    'event: done\ndata: {"sources":[{"citationLabel":"S1","documentId":9,"snippet":"分数表示整体的一部分"}],"goalSuggestion":{"contract":"goal-suggestion.v1","action":"preview_goal","candidates":[{"lessonRef":"lesson:4","lessonTitle":"分数","knowledgePointRef":"knowledge-point:9","title":"分数意义","reasonCode":"exact_name","versionFence":"server-fence"}]}}\n\n',
  ])
  assert.equal(ended, true)
})

test('TEST-TUTOR-010: V1 SSE HTTP Adapter preserves a stable LearningUnit failure code', async () => {
  const service: any = {
    sendMessageStream: async () => assert.fail('V1 SSE Controller must not bypass LearningUnit'),
  }
  const learningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream() {
      yield {
        type: 'failed',
        code: 'invalid_state',
        message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
      }
    },
  } as unknown as LearningUnit
  const controller = new StudentController(service, {} as any, {} as any, {} as any, learningUnit, {} as any)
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
    ...sseStartFrames,
    'event: error\ndata: {"errorCode":"invalid_state","message":"当前对话的知识库状态已变化，请刷新页面或新建对话"}\n\n',
  ])
  assert.equal(ended, true)
})

test('TEST-TUTOR-010: V1 SSE emits a stable error after partial output without a done frame', async () => {
  const learningUnit = {
    execute: async () => assert.fail('V1 SSE must use the streaming Interface'),
    async *stream() {
      yield { type: 'text_delta', text: '已生成部分' }
      yield { type: 'failed', code: 'dependency_unavailable', message: '上游流式连接中断' }
    },
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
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
    ...sseStartFrames,
    'data: {"t":"已生成部分"}\n\n',
    'event: error\ndata: {"errorCode":"dependency_unavailable","message":"上游流式连接中断"}\n\n',
  ])
  assert.equal(writes.some(chunk => chunk.startsWith('event: done')), false)
  assert.equal(ended, true)
})

test('student daily task HTTP output includes teacher feedback only from the learner task projection', async () => {
  const intervention: any = {
    progress: async () => ({
      view: 'learner_today_tasks',
      learnerRef: 'student:8',
      tasks: [{
        taskRef: 'daily-task:77',
        taskType: 'practice',
        title: '完成第一章练习',
        description: null,
        status: 'completed',
        scheduledFor: '2026-08-25T00:00:00.000Z',
        correlationId: 'teacher-cycle-11',
        teacherFeedback: [{
          feedbackRef: 'teacher-task-feedback:15',
          teacherRef: 'teacher:4',
          taskRef: 'daily-task:77',
          message: '步骤完整，下一步进入微测。',
          correlationId: 'teacher-cycle-11',
          stateVersion: 1,
          createdAt: '2026-08-25T08:10:00.000Z',
        }],
      }],
    }),
  }
  const controller = new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    intervention,
  )

  assert.deepEqual(await controller.getDailyTasks({ user: { id: 8 }, headers: {} }), [{
    id: 77,
    taskType: 'practice',
    title: '完成第一章练习',
    description: null,
    status: 'completed',
    taskDate: '2026-08-25T00:00:00.000Z',
    correlationId: 'teacher-cycle-11',
    teacherFeedback: [{
      feedbackRef: 'teacher-task-feedback:15',
      teacherRef: 'teacher:4',
      taskRef: 'daily-task:77',
      message: '步骤完整，下一步进入微测。',
      correlationId: 'teacher-cycle-11',
      stateVersion: 1,
      createdAt: '2026-08-25T08:10:00.000Z',
    }],
  }])
})

test('legacy practice submit adapts the three-question LearningUnit result without regrading', async () => {
  const commands: any[] = []
  const service: any = {
    submitPractice: async () => assert.fail('Controller must not bypass LearningUnit'),
  }
  const learningUnit = {
    execute: async (command: any) => {
      commands.push(command)
      return {
        unitId: 'lesson:41',
        correlationId: command.context.correlationId,
        stateVersion: 1,
        state: 'correcting',
        assessment: {
          assessmentRef: command.assessmentRef,
          total: 3,
          correct: 2,
          score: 67,
          items: [
            {
              questionRef: 'question:1',
              title: '1 + 1 = ?',
              type: 'choice',
              userAnswer: 'B',
              correct: true,
              analysis: '基础加法。',
            },
            {
              questionRef: 'question:2',
              title: '2 + 2 = ?',
              type: 'choice',
              userAnswer: 'A',
              correctAnswer: 'B',
              correct: false,
              analysis: '两个 2 相加等于 4。',
            },
            {
              questionRef: 'question:3',
              title: '3 + 3 = ?',
              type: 'choice',
              userAnswer: 'C',
              correct: true,
              analysis: null,
            },
          ],
        },
        mastery: 'reinforcing',
        wrongQuestionRefs: ['wrong-question:9'],
        evidenceRefs: ['learning-evidence:9'],
        nextAction: 'correction',
      }
    },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController(service, {} as any, {} as any, {} as any, learningUnit, {} as any)

  const result = await controller.submitPractice(
    {
      lessonId: 41,
      answers: [
        { questionId: 1, answer: 'B' },
        { questionId: 2, answer: 'A' },
        { questionId: 3, answer: 'C' },
      ],
    },
    {
      user: { id: 8 },
      headers: {
        'x-request-id': 'request-practice-1',
        'idempotency-key': 'practice-1',
        'x-correlation-id': 'cycle-1',
      },
    },
  )

  assert.deepEqual(commands[0], {
    type: 'submit_micro_assessment',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-practice-1',
      idempotencyKey: 'practice-1',
      correlationId: 'cycle-1',
      occurredAt: commands[0].context.occurredAt,
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41:request-practice-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: [],
    responses: [
      { questionRef: 'question:1', answer: 'B' },
      { questionRef: 'question:2', answer: 'A' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  })
  assert.deepEqual(result, {
    total: 3,
    correct: 2,
    wrong: 1,
    accuracy: 67,
    results: [
      {
        questionId: 1,
        title: '1 + 1 = ?',
        type: 'choice',
        userAnswer: 'B',
        correctAnswer: undefined,
        isCorrect: true,
        analysis: '基础加法。',
      },
      {
        questionId: 2,
        title: '2 + 2 = ?',
        type: 'choice',
        userAnswer: 'A',
        correctAnswer: 'B',
        isCorrect: false,
        analysis: '两个 2 相加等于 4。',
      },
      {
        questionId: 3,
        title: '3 + 3 = ?',
        type: 'choice',
        userAnswer: 'C',
        correctAnswer: undefined,
        isCorrect: true,
        analysis: null,
      },
    ],
  })
})

test('student spaced-retest HTTP Adapter passes only task identity and three answers to LearningUnit', async () => {
  const commands: any[] = []
  const learningUnit = {
    execute: async (command: any) => {
      commands.push(command)
      return {
        unitId: 'lesson:41',
        correlationId: command.context.correlationId,
        stateVersion: 3,
        state: 'completed',
        retest: {
          taskRef: 'daily-task:77',
          total: 3,
          correct: 3,
          score: 100,
          items: [],
        },
        mastery: 'stable_mastery',
        wrongQuestionRefs: [],
        evidenceRefs: ['learning-evidence:21', 'learning-evidence:22'],
        nextAction: 'continue',
      }
    },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    learningUnit,
    {} as any,
  )

  const result = await controller.submitSpacedRetest(
    41,
    {
      taskId: 77,
      answers: [
        { questionId: 1, answer: 'A' },
        { questionId: 2, answer: 'B' },
        { questionId: 3, answer: 'C' },
      ],
    },
    {
      user: { id: 8 },
      headers: {
        'x-request-id': 'request-retest-1',
        'idempotency-key': 'retest-1',
        'x-correlation-id': 'cycle-1',
      },
    },
  )

  assert.deepEqual(commands[0], {
    type: 'submit_spaced_retest',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-retest-1',
      idempotencyKey: 'retest-1',
      correlationId: 'cycle-1',
      occurredAt: commands[0].context.occurredAt,
    },
    unitRef: 'lesson:41',
    taskRef: 'daily-task:77',
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'B' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  })
  assert.equal(result.mastery, 'stable_mastery')
})

test('student spaced-retest question HTTP Adapter passes only canonical cycle identity before core read', async () => {
  const queries: any[] = []
  const learningUnit = {
    read: async (query: any) => {
      queries.push(query)
      return { view: 'spaced_retest_questions', lessonRef: 'lesson:41', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21', questions: [] }
    },
    execute: async () => assert.fail('GET must not execute a command'),
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const projection = await controller.readSpacedRetestQuestions('41', '77', '21', {
    user: { id: 8 }, headers: { 'x-request-id': 'read-retest', 'x-correlation-id': 'cycle-browser' },
  })
  assert.equal(projection.view, 'spaced_retest_questions')
  assert.deepEqual(queries[0], {
    view: 'spaced_retest_questions', actor: { actorId: 'student:8', role: 'student' },
    context: { requestId: 'read-retest', correlationId: 'cycle-browser', occurredAt: queries[0].context.occurredAt },
    lessonRef: 'lesson:41', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21',
  })
  await assert.rejects(
    controller.readSpacedRetestQuestions('041', '77', '21', { user: { id: 8 }, headers: {} }),
    /规范正整数/,
  )
  assert.equal(queries.length, 1)
})

test('student reinforcement HTTP Adapter forwards only canonical task and knowledge-point identity to LearningUnit', async () => {
  const calls: any[] = []
  const learningUnit = {
    read: async (query: any) => { calls.push(['read', query]); return {
      view: 'reinforcement_practice_questions', lessonRef: 'lesson:41', taskRef: 'daily-task:77', knowledgePointRef: 'knowledge-point:5', questions: [],
    } },
    execute: async (command: any) => { calls.push(['execute', command]); return {
      unitId: 'lesson:41', correlationId: command.context.correlationId, stateVersion: 1, state: 'completed',
      reinforcement: { taskRef: 'daily-task:77', total: 3, correct: 2, score: 67, items: [] },
      wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:9'], nextAction: 'continue',
    } },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
  const req = { user: { id: 8 }, headers: { 'x-request-id': 'reinforce-read', 'idempotency-key': 'reinforce-write', 'x-correlation-id': 'reinforce-cycle' } }
  const readHeaders: Record<string, string> = {}
  const writeHeaders: Record<string, string> = {}
  await controller.readReinforcementPracticeQuestions('41', { taskId: '77', knowledgePointId: '5' }, req, { setHeader(name, value) { readHeaders[name] = value } })
  await controller.submitReinforcementPractice('41', {
    taskId: 77, knowledgePointId: 5,
    answers: [{ questionId: 31, answer: 'A' }, { questionId: 32, answer: 'B' }, { questionId: 33, answer: 'C' }],
  }, {}, req, { setHeader(name, value) { writeHeaders[name] = value } })
  assert.deepEqual(calls[0][1].lessonRef, 'lesson:41')
  assert.deepEqual(calls[0][1].taskRef, 'daily-task:77')
  assert.deepEqual(calls[0][1].knowledgePointRef, 'knowledge-point:5')
  assert.deepEqual(calls[1][1].responses.map((item: any) => item.questionRef), ['question:31', 'question:32', 'question:33'])
  assert.equal(calls[1][1].context.idempotencyKey, 'reinforce-write')
  assert.equal(readHeaders['Cache-Control'], 'private, no-store')
  assert.equal(writeHeaders['Cache-Control'], 'private, no-store')
  await assert.rejects(controller.readReinforcementPracticeQuestions('041', { taskId: '77', knowledgePointId: '5' }, req, { setHeader() {} }), /规范正整数/)
  await assert.rejects(controller.readReinforcementPracticeQuestions('41', { taskId: '77', knowledgePointId: '5', lessonId: '41' }, req, { setHeader() {} }), /参数无效/)
  await assert.rejects(controller.readReinforcementPracticeQuestions('41', { taskId: '77', knowledgePointId: '5' }, { ...req, headers: { ...req.headers, 'content-length': '1' } }, { setHeader() {} }), /不接受请求体/)
  await assert.rejects(controller.submitReinforcementPractice('41', { taskId: 77, knowledgePointId: 5, answers: [{ questionId: 31, answer: 'A' }, { questionId: 32, answer: 'B' }, { questionId: 33, answer: 'C' }], extra: true }, {}, req, { setHeader() {} }), /参数无效/)
  await assert.rejects(controller.submitReinforcementPractice('41', { taskId: 77, knowledgePointId: 5, answers: [{ questionId: 31, answer: 'A' }, { questionId: 32, answer: 'B' }, { questionId: 33, answer: 'C' }] }, {}, { ...req, headers: {} }, { setHeader() {} }), /Idempotency-Key/)
  assert.equal(calls.length, 2)
})

test('wrong-question review exposes resolved while preserving legacy fields and optional variant practice', async () => {
  const commands: any[] = []
  let correctionResolved = true
  const service: any = {
    reviewWrongQuestion: async () => assert.fail('Controller must not bypass LearningUnit'),
  }
  const learningUnit = {
    execute: async (command: any) => {
      commands.push(command)
      return {
        unitId: 'wrong-question:9',
        correlationId: command.context.correlationId,
        stateVersion: 3,
        state: 'checking',
        correction: {
          wrongQuestionRef: 'wrong-question:9',
          questionRef: 'question:2',
          correct: true,
          correctAnswer: 'B',
          analysis: null,
          wrongCount: 0,
          resolved: correctionResolved,
        },
        variantPractice: {
          questionRef: 'question:7',
          type: 'choice',
          title: '下列哪一步移项正确？',
          difficulty: 2,
          options: [{ label: 'B', content: 'x = 5 - 2' }],
        },
        evidenceRefs: ['learning-evidence:7'],
        nextAction: 'variant_practice',
      }
    },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController(service, {} as any, {} as any, {} as any, learningUnit, {} as any)

  const result = await controller.reviewWrongQuestion(
    9,
    { answer: 'b', durationSeconds: 35 },
    {
      user: { id: 8 },
      headers: {
        'x-request-id': 'request-correction-1',
        'idempotency-key': 'correction-1',
        'x-correlation-id': 'cycle-1',
      },
    },
  )

  assert.deepEqual(commands[0], {
    type: 'submit_correction',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-correction-1',
      idempotencyKey: 'correction-1',
      correlationId: 'cycle-1',
      occurredAt: commands[0].context.occurredAt,
    },
    wrongQuestionRef: 'wrong-question:9',
    answer: 'b',
    durationSeconds: 35,
  })
  assert.deepEqual(result, {
    isCorrect: true,
    correctAnswer: 'B',
    analysis: '',
    wrongCount: 0,
    resolved: true,
    isMastered: 1,
    variantPractice: {
      questionRef: 'question:7',
      type: 'choice',
      title: '下列哪一步移项正确？',
      difficulty: 2,
      options: [{ label: 'B', content: 'x = 5 - 2' }],
    },
  })

  correctionResolved = false
  const unresolvedResult = await controller.reviewWrongQuestion(
    9,
    { answer: 'a' },
    { user: { id: 8 }, headers: {} },
  )
  assert.equal(unresolvedResult.resolved, false)
  assert.ok('isMastered' in unresolvedResult, 'ordinary correction retains its legacy mastery field')
  assert.equal(unresolvedResult.isMastered, 0)
})

test('variant-practice HTTP Adapter forwards the reusable LearningUnit outcome', async () => {
  const commands: any[] = []
  const outcome = {
    unitId: 'lesson:41',
    correlationId: 'cycle-1',
    stateVersion: 4,
    state: 'checking',
    variantPractice: {
      wrongQuestionRef: 'wrong-question:9',
      questionRef: 'question:7',
      correct: true,
      correctAnswer: 'B',
      analysis: '移项后符号要改变。',
    },
    mastery: 'reinforcing',
    evidenceRefs: ['learning-evidence:8'],
    nextAction: 'repeat_micro_assessment',
  }
  const learningUnit = {
    execute: async (command: any) => { commands.push(command); return outcome },
    async *stream() {},
  } as unknown as LearningUnit
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)

  const result = await controller.submitVariantPractice(
    9,
    { lessonId: 41, questionId: 7, answer: 'b' },
    {
      user: { id: 8 },
      headers: {
        'x-request-id': 'request-variant-1',
        'idempotency-key': 'variant-1',
        'x-correlation-id': 'cycle-1',
      },
    },
  )

  assert.deepEqual(commands[0], {
    type: 'submit_variant_practice',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-variant-1',
      idempotencyKey: 'variant-1',
      correlationId: 'cycle-1',
      causationId: 'wrong-question:9',
      occurredAt: commands[0].context.occurredAt,
    },
    unitRef: 'lesson:41',
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:7',
    answer: 'b',
  })
  assert.equal(result, outcome)
})

for (const learningMode of [undefined, 'socratic_guidance'] as const) {
  test(`V1 ${learningMode || 'plain'} reply and replay expose persisted identity without history reads`, async () => {
    const message = { messageRef: 'student-v1-message:901', conversationRef: 'student-v1:41', role: 'assistant', content: 'Hello world.', sequence: 2, occurredAt: '2026-09-21T00:00:00.000Z' }
    const outcome: any = { answer: { content: message.content, sources: [] }, messages: { tutor: message }, evidenceRefs: [] }
    attachLegacyV1Response(outcome, { content: message.content, sources: [] })
    const learningUnit: any = {
      execute: async () => outcome,
      async *stream() { yield { type: 'text_delta', text: message.content }; yield { type: 'completed', outcome } },
      read: async () => assert.fail('reply must not query conversation history'),
    }
    const controller = new StudentController({} as any, {} as any, {} as any, {} as any, learningUnit, {} as any)
    const dto: any = { content: 'Hello', ...(learningMode ? { learningMode, learningTarget: '英语' } : {}) }
    const req: any = { user: { id: 8, name: '小满' }, headers: { 'idempotency-key': 'identity-replay' } }
    for (let attempt = 0; attempt < 2; attempt++) {
      const writes: string[] = []
      await controller.sendMessageStream(41, dto, req, { setHeader() {}, write: (frame: string) => writes.push(frame), end() {} } as any)
      const frame = writes.find(frame => frame.includes('event: done'))
      assert.ok(frame, writes.join(''))
      const done = JSON.parse(frame.split('data: ')[1])
      assert.equal(done.id, 901)
      assert.equal(done.createdAt, message.occurredAt)
      const reply: any = await controller.sendMessage(41, dto, req)
      assert.equal(reply.id, done.id)
      assert.equal(reply.createdAt, done.createdAt)
      assert.equal(reply.content, message.content)
    }
  })
}


test('group UI HTTP ingress validates the actual DTO and preserves v2 through Controller, LearningUnit and legacy adapter', async () => {
  const { ValidationPipe } = await import('@nestjs/common')
  const { SendMessageDto } = await import('../src/student/dto/chat-session.dto')
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })
  const received: any[] = []
  const tutor: any = { sendMessage: async (_session: number, _user: number, dto: any) => {
    received.push(dto); return { content: '已收到整组回答', sources: [], stateVersion: 2 }
  }, getMessages: async () => [{ sequence: 2 }] }
  const unit = new RoutedLearningUnit(new LegacyTutorLearningUnit(tutor, {} as any), {} as any)
  const controller = new StudentController({} as any, {} as any, {} as any, {} as any, unit as any, {} as any)
  const submission = { presentationId: 'group', version: 2, requestId: 'group-submit', answers: [
    { blockId: 'first', optionId: 'yes' }, { blockId: 'second', values: { value: '原始回答' }, notes: '补充' },
  ] }
  const request = { content: '', agentUiVersion: 2, agentSubmission: submission }
  const transform = (body: any) => pipe.transform(body, { type: 'body' as const, metatype: SendMessageDto })
  const req = { user: { id: 8, name: '小满' }, headers: {} }
  const dto = await transform(request)
  await controller.sendMessage(41, dto, req)
  assert.equal(received[0].agentUiVersion, 2); assert.deepEqual(received[0].agentSubmission, submission)
  for (const agentUiVersion of [0, 3, '2']) await assert.rejects(transform({ ...request, agentUiVersion }))
  for (const body of [
    { ...request, agentUiVersion: 1 }, { content: '', agentSubmission: submission },
    { ...request, agentSubmission: { ...submission, answers: [submission.answers[0], submission.answers[0]] } },
    { ...request, agentSubmission: { ...submission, answers: undefined } },
  ]) await assert.rejects(controller.sendMessage(41, await transform(body), req))
  assert.equal(received.length, 1, 'invalid submissions never reach the owner')
  const old = await transform({ content: '', agentUiVersion: 2, agentSubmission: { presentationId: 'old', version: 1, blockId: 'first', optionId: 'yes', requestId: 'old-submit' } })
  await controller.sendMessage(41, old, req)
  assert.equal(received[1].agentSubmission.version, 1, 'a new client can still submit old v1 cards')
})
