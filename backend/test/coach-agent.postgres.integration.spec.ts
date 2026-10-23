import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { StudentService } from '../src/student/student.service'
import { StudentController } from '../src/student/student.controller'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentCoachAgentOwner } from '../src/student/student-coach-agent'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import { coachAgentHistory, newCoachAgentState } from '../src/student/coach-agent-state'
import { modelAgentFingerprint, readVerifiedCoachAgentCapability } from '../src/learning-core/coach-agent/coach-agent-capability'
import { coachToolFingerprint, type CoachAgentExecution } from '../src/learning-core/coach-agent/coach-agent-runner'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { CoachUiInput, CoachUiSubmission } from '../src/learning-core/public/v1/coach-agent-ui'
import { TutorAnswerIdentityTransactionParticipant } from '../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { LlmService } from '../src/rag/llm.service'

const url = process.env.COACH_AGENT_TEST_DATABASE_URL
const card: CoachUiInput = { layout: 'stack', blocks: [{ id: 'difficulty', type: 'choice', purpose: 'diagnostic', prompt: '卡在哪一步？',
  options: ['读题', '条件', '公式', '计算', '检查'].map((label, i) => ({ id: `o${i}`, label })), allowNotes: true }] }

function assertPublicProjection(value: unknown): void {
  if (!value || typeof value !== 'object') return
  if (Array.isArray(value)) { value.forEach(assertPublicProjection); return }
  for (const [key, nested] of Object.entries(value)) {
    assert.equal(['agentState', 'receipts', 'fingerprint', 'tool_calls', 'tool_call_id', 'encryptedApiKey'].includes(key), false, `private field: ${key}`)
    assertPublicProjection(nested)
  }
}

function assertLegacyCard(message: any): void {
  assert.equal(message.role, 'assistant')
  assert.equal('agentUi' in message, false)
  for (const text of ['卡在哪一步？', '读题', '条件', '公式', '计算', '检查']) assert.equal(message.content.split(text).length - 1, 1)
  assert.doesNotMatch(message.content, /present_learning_ui|tool_calls|<script|\[AI_COACH_QUESTION\]/)
  assertPublicProjection(message)
}

test('Agent owners: real PostgreSQL receipts, Controller compatibility, replacement, capability revoke, replay and cancellation', { skip: !url, timeout: 120_000 }, async () => {
  assert.match(url!, /^postgresql:\/\/codex@127\.0\.0\.1:\d+\/coach_agent_test$/)
  const db = new PrismaClient({ datasources: { db: { url } } })
  const observer = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID()
  const student = await db.user.create({ data: { username: `agent-${suffix}`, password: 'synthetic-unused', name: 'Agent 合成学生' } })
  const other = await db.user.create({ data: { username: `agent-other-${suffix}`, password: 'synthetic-unused', name: '其他合成学生' } })
  const modelCode = `agent-${suffix}`
  let model = await db.aiModel.create({ data: { name: modelCode, provider: 'ollama', modelCode, encryptedApiKey: 'synthetic-unused', maxTokensLimit: 2000, allowStudentSelect: 1, connectionStatus: 1 } })
  model = await db.aiModel.update({ where: { id: model.id }, data: { agentCapability: { protocolVersion: 1, alias: modelCode, routeRevision: 'a'.repeat(64), configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: modelCode } } })
  const routing = new ChatGatewayRouting(true, { [`ollama:${modelCode}`]: modelCode })
  let response: 'card' | 'text' | 'fail' = 'card'
  let toolCard = card
  let calls = 0
  const requests: any[] = []
  const port: any = { stream: async function* (request: any) {
    calls++; requests.push(request)
    yield { content: '', model: modelCode }
    if (response === 'fail') throw new Error('synthetic upstream interruption')
    if (response === 'card') {
      yield { content: '', toolCallDeltas: [{ index: 0, id: `call-${calls}`, function: { name: 'present_learning_ui', arguments: JSON.stringify(toolCard) } }] }
      yield { content: '', finishReason: 'tool_calls' }
    } else { yield { content: '一起检查符号。' }; yield { content: '', finishReason: 'stop' } }
  } }
  const sessions = new StudentChatSessionService(db, {} as any)
  const identity = new TutorAnswerIdentityTransactionParticipant()
  const registry = new AdapterRegistry()
  const service = new StudentService(db, {} as any, new LlmService(db, registry, port), {} as any, {} as any,
    { selectForAnswer: () => [], resolve: async () => [] } as any, routing, undefined, sessions, undefined,
    identity, undefined, undefined, port)
  const history = new TutorConversationHandler(db as any, undefined, 'synthetic-agent-history-cursor-secret-with-enough-length')
  const controller = new StudentController(service, {} as any, {} as any, {} as any,
    { read: (query: any) => history.listMessages({ ...query, direction: query.direction || 'older' }) } as any, {} as any)
  const req = { user: { id: student.id, name: student.name, roles: ['student'] }, headers: {} }
  const read = (id: number) => observer.chatMessage.findMany({ where: { sessionId: id }, orderBy: { sequence: 'asc' } })
  const session = () => db.chatSession.create({ data: { userId: student.id, selectedKbIds: '[]', selectedModelId: model.id, title: 'Agent 持久化验收' } })
  const send = async (id: number, dto: any, signal?: AbortSignal) => {
    const events: any[] = []
    for await (const event of service.streamMessage(id, student.id, student.name || undefined, dto, undefined, signal)) events.push(event)
    return events
  }
  try {
    const ordinary = await session()
    const initial = await send(ordinary.id, { content: '帮我定位卡点', agentUiVersion: 1 })
    const done = initial.at(-1)
    assert.equal(done.type, 'completed'); assert.equal(done.content, '')
    assert.equal(initial.some(event => event.type === 'agent_ui'), true)
    const saved = await read(ordinary.id), firstState = saved[1].agentState as any
    assert.equal(saved[1].contentType, null); assert.equal(firstState.status, 'waiting'); assert.equal(firstState.receipts.length, 1)
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: saved[1].id } }), 1)
    assert.equal(JSON.stringify(done).includes('agentState'), false)
    const refreshed = await sessions.listMessages(ordinary.id, student.id)
    assert.equal(JSON.stringify(refreshed).includes('agentState'), false)
    assert.equal(refreshed[1].agentUi!.presentations[0].blocks[0].type, 'choice')
    // These are the production GET Controller methods backed by the real PG readers.
    const legacyHistory = await controller.getMessages(ordinary.id, req, undefined) as any[]
    assert.equal(legacyHistory.length, 2); assertLegacyCard(legacyHistory[1]); assertPublicProjection(legacyHistory)
    const uiHistory = await controller.getMessages(ordinary.id, req, { agentUiVersion: '1', limit: '30' }) as any
    assert.equal(uiHistory.items.length, 2); assert.equal(uiHistory.nextCursor, null)
    assert.equal(uiHistory.items[1].content, '')
    assert.deepEqual(uiHistory.items[1].agentUi, firstState.ui); assertPublicProjection(uiHistory)
    const submission: CoachUiSubmission = { presentationId: firstState.ui.presentations[0].id, blockId: 'difficulty', version: 1, requestId: `submit-${suffix}`, optionId: 'o3', notes: '符号总错' }
    response = 'text'
    const continued = await send(ordinary.id, { content: '不信任客户端标签', agentUiVersion: 1, agentSubmission: submission })
    const after = await read(ordinary.id)
    assert.match(after[2].content, /我的回答：计算/); assert.match(after[2].content, /符号总错/)
    assert.equal((after[1].agentState as any).ui.presentations[0].submissions.length, 1)
    assert.equal(continued[0].type, 'agent_ui'); assert.equal(continued[0].agentUiUpdates[0].messageId, saved[1].id)
    assert.equal(requests.at(-1).messages.some((m: any) => m.role === 'tool'), true)
    const beforeReplay = calls
    await send(ordinary.id, { content: '不同客户端展示文案', agentUiVersion: 1, agentSubmission: submission })
    assert.equal(calls, beforeReplay); assert.equal((await read(ordinary.id)).length, 4)
    await assert.rejects(send(ordinary.id, { content: '', agentUiVersion: 1, agentSubmission: { ...submission, optionId: 'o0' } }), /不同回答/)
    await assert.rejects(async () => { for await (const _ of service.streamMessage(ordinary.id, other.id, '', { content: '跨用户', agentUiVersion: 1, agentSubmission: submission })) {} }, /无权/)
    const otherSession = await session()
    await assert.rejects(send(otherSession.id, { content: '', agentUiVersion: 1, agentSubmission: submission }), /无权/)

    // Replacement spans two committed assistant messages, so it exercises the PG JSON lookup.
    const replacementSession = await session()
    response = 'card'
    await send(replacementSession.id, { content: '第一张卡片', agentUiVersion: 1 })
    const originalRows = await read(replacementSession.id)
    const oldCardId = (originalRows[1].agentState as any).ui.presentations[0].id
    toolCard = { ...card, replaces: oldCardId }
    const replacementEvents = await send(replacementSession.id, { content: '换一张卡片', agentUiVersion: 1 })
    toolCard = card
    const replacedRows = await read(replacementSession.id)
    const oldCard = (replacedRows[1].agentState as any).ui.presentations[0]
    const newCard = (replacedRows[3].agentState as any).ui.presentations[0]
    assert.equal(oldCard.status, 'superseded'); assert.equal(oldCard.submissions.length, 0)
    assert.equal(newCard.status, 'active'); assert.notEqual(newCard.id, oldCard.id)
    assert.equal(newCard.replaces, oldCard.id); assert.equal(newCard.submissions.length, 0)
    assert.equal((replacedRows[3].agentState as any).receipts.length, 1)
    const replacementUpdate = replacementEvents.flatMap(event => event.agentUiUpdates || []).find(update => update.messageId === originalRows[1].id)
    assert.ok(replacementUpdate)
    assert.equal(replacementUpdate.agentUi.presentations[0].status, 'superseded')
    const replacementSubmission = { ...submission, presentationId: newCard.id, requestId: `replacement-${suffix}` }
    const callsBeforeStale = calls
    await assert.rejects(send(replacementSession.id, { content: '', agentUiVersion: 1, agentSubmission: { ...replacementSubmission, presentationId: oldCard.id } }), /卡片已变化/)
    assert.equal(calls, callsBeforeStale); assert.equal((await read(replacementSession.id)).length, 4)
    response = 'text'
    await send(replacementSession.id, { content: '', agentUiVersion: 1, agentSubmission: replacementSubmission })
    const submittedReplacement = await read(replacementSession.id)
    assert.equal(submittedReplacement.length, 6)
    assert.equal((submittedReplacement[1].agentState as any).ui.presentations[0].submissions.length, 0)
    assert.equal((submittedReplacement[3].agentState as any).ui.presentations[0].submissions[0].requestId, replacementSubmission.requestId)
    assert.match(submittedReplacement[4].content, /我的回答：计算/)

    // A later turn can commit while the earlier turn is still preparing its model.
    // The old turn must not initialize an Agent after that newer owner epoch.
    const raced = await session(), beforeRace = calls
    const prepare = (service as any).prepareTeachingInstruction.bind(service)
    let reached!: () => void, release!: () => void
    const entered = new Promise<void>(resolve => { reached = resolve })
    const gate = new Promise<void>(resolve => { release = resolve })
    ;(service as any).prepareTeachingInstruction = async (...args: any[]) => {
      if (args[2].content === 'old preparing turn') { reached(); await gate }
      return prepare(...args)
    }
    const older = send(raced.id, { content: 'old preparing turn', agentUiVersion: 1 })
    const oldRejected = assert.rejects(older, /新的回复/)
    await entered
    await send(raced.id, { content: 'new turn', agentUiVersion: 1 })
    release(); await oldRejected
    ;(service as any).prepareTeachingInstruction = prepare
    assert.equal(calls, beforeRace + 1)
    const raceRows = await read(raced.id)
    assert.equal(raceRows[1].agentState, null); assert.equal(raceRows[1].contentType, 'process_failed')
    assert.equal(raceRows[3].contentType, null)

    // Terminal status, assistant body and answer identity commit or roll back together.
    const failedFinal = await session(), recordIdentity = identity.recordV1.bind(identity)
    response = 'card'
    identity.recordV1 = async () => { throw new Error('synthetic final evidence failure') }
    try { await assert.rejects(send(failedFinal.id, { content: 'save failure', agentUiVersion: 1 }), /evidence failure/) }
    finally { identity.recordV1 = recordIdentity }
    const failedRows = await read(failedFinal.id)
    assert.equal(failedRows[1].contentType, 'process_failed'); assert.equal((failedRows[1].agentState as any).status, 'failed')
    assert.equal((failedRows[1].agentState as any).receipts.length, 1)
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: failedRows[1].id } }), 0)
    const cancelledFinal = await session(), cancellation = new AbortController()
    identity.recordV1 = async (...args: Parameters<typeof identity.recordV1>) => { const result = await recordIdentity(...args); cancellation.abort(); return result }
    try { await assert.rejects(send(cancelledFinal.id, { content: 'cancel final commit', agentUiVersion: 1 }, cancellation.signal)) }
    finally { identity.recordV1 = recordIdentity }
    const cancelledRows = await read(cancelledFinal.id)
    assert.equal(cancelledRows[1].contentType, 'process_stopped'); assert.equal((cancelledRows[1].agentState as any).status, 'stopped')
    assert.equal(await observer.tutorAnswerIdentity.count({ where: { v1MessageId: cancelledRows[1].id } }), 0)

    const pending = await session()
    const assistant = await db.chatMessage.create({ data: { sessionId: pending.id, role: 'assistant', sequence: 1, content: '', contentType: 'process_pending', agentState: newCoachAgentState('pg-run') as any } })
    const owner = new StudentCoachAgentOwner(db, student.id, pending.id, assistant.id, 'pg-run', '[]')
    const invocation = (input: CoachUiInput = card): CoachAgentExecution => {
      const call = { id: 'pg-call', type: 'function' as const, function: { name: 'present_learning_ui', arguments: JSON.stringify(input) } }
      const assistantMessage = { role: 'assistant' as const, content: '', tool_calls: [call] }
      return { runId: 'pg-run', callId: call.id, name: call.function.name, input, inputFingerprint: coachToolFingerprint(call.function.name, input), call, assistantMessage, transcript: [assistantMessage], afterTextOffset: 0, signal: new AbortController().signal }
    }
    const failedDb: any = { $transaction: (work: any) => db.$transaction(async tx => {
      const result = await work(tx)
      const state = (await tx.chatMessage.findUniqueOrThrow({ where: { id: assistant.id } })).agentState as any
      if (state.receipts.length) throw new Error('synthetic transaction rollback')
      return result
    }) }
    await assert.rejects(new StudentCoachAgentOwner(failedDb, student.id, pending.id, assistant.id, 'pg-run', '[]').execute(invocation(), async () => null), /rollback/)
    assert.equal(((await read(pending.id))[0].agentState as any).receipts.length, 0)
    const firstReceipt = await owner.execute(invocation(), async () => null)
    const replayReceipt = await owner.execute(invocation(), async () => null)
    assert.deepEqual(replayReceipt, firstReceipt)
    const persisted = (await read(pending.id))[0].agentState as any
    assert.equal(persisted.receipts.length, 1)
    assert.equal(coachAgentHistory('', persisted)[1].tool_call_id, 'pg-call')
    const abort = new AbortController()
    await assert.rejects(owner.execute({ ...invocation(), callId: 'cancelled-search', name: 'search_learning_material', input: { query: '合成检索' }, signal: abort.signal }, async () => { abort.abort(); return { sources: [] } }))
    assert.equal(((await read(pending.id))[0].agentState as any).receipts.length, 1)
    await db.chatMessage.update({ where: { id: assistant.id }, data: { contentType: 'process_stopped' } })
    await assert.rejects(owner.execute({ ...invocation(), callId: 'late-call' }, async () => null), /已结束/)
    assert.equal(((await read(pending.id))[0].agentState as any).ui.presentations.length, 1)

    const bank = await db.questionBank.create({ data: { name: `Agent ${suffix}`, createdById: student.id } })
    const question = await db.question.create({ data: { questionBankId: bank.id, type: 'fill', title: '合成题 1+1', content: {}, correctAnswer: '2', createdById: student.id } })
    const wrong = await db.wrongQuestion.create({ data: { userId: student.id, questionId: question.id, sourceType: 'manual', userAnswer: '3', correctAnswer: '2' } })
    const ai = new StudentWrongQuestionAiAnalysisService(db, {} as any, port, routing)
    const conversation = new WrongQuestionConversationSession(db, ai)
    const wrongController = new StudentUploadedWrongQuestionController(new StudentUploadedWrongQuestionService(db, ai))
    response = 'card'
    const request = { action: 'conversation_send', stage: 'guide', requestId: `wrong-${suffix}`, message: '帮我理解', agentUiVersion: 1 }
    await conversation.action(student.id, wrong.id, request)
    const first = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.equal(first.messages[1].status, 'complete'); assert.equal(first.messages[1].content, '')
    assert.equal('agentState' in first.messages[1], false)
    const legacyWrong = await wrongController.coaching(wrong.id, req)
    assert.equal(legacyWrong.conversation.messages.length, 2)
    assertLegacyCard(legacyWrong.conversation.messages[1]); assertPublicProjection(legacyWrong)
    const uiWrong = await wrongController.coaching(wrong.id, { ...req, query: { agentUiVersion: '1' } })
    assert.equal(uiWrong.conversation.messages[1].content, '')
    assert.deepEqual(uiWrong.conversation.messages[1].agentUi, first.messages[1].agentUi); assertPublicProjection(uiWrong)
    const answer = { ...submission, presentationId: first.messages[1].agentUi!.presentations[0].id, requestId: `wrong-submit-${suffix}` }
    response = 'text'
    await Promise.all([1, 2].map(() => conversation.action(student.id, wrong.id, { ...request, requestId: answer.requestId, agentSubmission: answer })))
    const restored = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.equal(restored.messages.length, 4); assert.equal(restored.messages[1].agentUi!.presentations[0].submissions.length, 1)
    assert.match(restored.messages[2].content, /我的回答：计算/)
    const storedWrong = await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    assert.equal((storedWrong.coachingState as any).conversation.practiceSubmissions, undefined)
    assert.equal(storedWrong.isMastered, 0)
    await assert.rejects(conversation.action(other.id, wrong.id, request), /不存在/)

    // Revoke through the actual model admin service. Neither owner nor preparation is mocked.
    const ordinaryBeforeRevoke = await read(ordinary.id)
    const wrongBeforeRevoke = await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })
    assert.ok(readVerifiedCoachAgentCapability(await observer.aiModel.findUniqueOrThrow({ where: { id: model.id } }), modelCode))
    await new AiModelsService(db, registry, port, routing).revokeAgentCapability(model.id, student.id, '127.0.0.1')
    const revokedModel = await observer.aiModel.findUniqueOrThrow({ where: { id: model.id } })
    assert.equal(revokedModel.agentCapability, null); assert.equal(readVerifiedCoachAgentCapability(revokedModel, modelCode), null)
    assert.equal(await observer.auditLog.count({ where: { userId: student.id, targetId: model.id, action: 'revoke_agent' } }), 1)
    assert.deepEqual(await read(ordinary.id), ordinaryBeforeRevoke)
    assert.deepEqual((await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState, wrongBeforeRevoke.coachingState)
    const retainedOrdinary = await controller.getMessages(ordinary.id, req, { agentUiVersion: '1' }) as any[]
    const retainedWrong = await wrongController.coaching(wrong.id, { ...req, query: { agentUiVersion: '1' } })
    assert.deepEqual(retainedOrdinary[1].agentUi, (ordinaryBeforeRevoke[1].agentState as any).ui)
    assert.deepEqual(retainedWrong.conversation.messages[1].agentUi, restored.messages[1].agentUi)
    assertPublicProjection(retainedOrdinary); assertPublicProjection(retainedWrong)

    const callsBeforeRevokedReplay = calls
    const replayedOrdinary = await send(ordinary.id, { content: '', agentUiVersion: 1, agentSubmission: submission })
    await conversation.action(student.id, wrong.id, { ...request, requestId: answer.requestId, agentSubmission: answer })
    assert.equal(replayedOrdinary.at(-1).type, 'completed'); assert.equal(replayedOrdinary.at(-1).content, after[3].content)
    assert.equal(calls, callsBeforeRevokedReplay)
    assert.deepEqual(await read(ordinary.id), ordinaryBeforeRevoke)
    const replayedWrong = await new WrongQuestionConversationSession(observer, ai).read(student.id, wrong.id)
    assert.deepEqual(replayedWrong.messages, restored.messages)

    response = 'text'
    const downgraded = await send(ordinary.id, { content: '继续解释刚才选的计算', agentUiVersion: 1 })
    assert.equal(downgraded.at(-1).type, 'completed'); assert.equal(downgraded.at(-1).content, '一起检查符号。')
    assert.equal(downgraded.some(event => event.type === 'agent_ui'), false)
    assert.equal(calls, callsBeforeRevokedReplay + 1)
    const plainOrdinaryRequest = requests.at(-1)
    assert.equal(plainOrdinaryRequest.tools, undefined)
    assert.equal(plainOrdinaryRequest.messages.some((message: any) => message.role === 'tool' || message.tool_calls), false)
    assert.ok(plainOrdinaryRequest.messages.some((message: any) => message.role === 'assistant' && message.content.includes('卡在哪一步？')))
    const plainOrdinaryRows = await read(ordinary.id)
    assert.equal(plainOrdinaryRows.length, 6); assert.equal(plainOrdinaryRows[5].agentState, null)
    assert.deepEqual(plainOrdinaryRows[1].agentState, ordinaryBeforeRevoke[1].agentState)

    await conversation.action(student.id, wrong.id, { ...request, requestId: `wrong-revoked-${suffix}`, message: '继续解释刚才选的计算' })
    assert.equal(calls, callsBeforeRevokedReplay + 2)
    const plainWrongRequest = requests.at(-1)
    assert.equal(plainWrongRequest.tools, undefined)
    assert.equal(plainWrongRequest.messages.some((message: any) => message.role === 'tool' || message.tool_calls), false)
    assert.ok(plainWrongRequest.messages.some((message: any) => message.role === 'assistant' && message.content.includes('卡在哪一步？')))
    const plainWrongStored = (await observer.wrongQuestion.findUniqueOrThrow({ where: { id: wrong.id } })).coachingState as any
    assert.equal(plainWrongStored.conversation.messages.length, 6)
    assert.equal(plainWrongStored.conversation.messages[5].status, 'complete')
    assert.equal(plainWrongStored.conversation.messages[5].content, '一起检查符号。')
    assert.equal(plainWrongStored.conversation.messages[5].agentState, undefined)
    assert.deepEqual(plainWrongStored.conversation.messages[1].agentState, (wrongBeforeRevoke.coachingState as any).conversation.messages[1].agentState)
  } finally { await observer.$disconnect(); await db.$disconnect() }
})
