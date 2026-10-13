import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import type { CoachTarget, QuestionCoachingStore } from '../src/student/question-coaching/question-coaching.store'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'

function fixture(target: CoachTarget, photoStudyOrigin = false) {
  let state: any = newCoaching()
  const calls: any[] = []
  const store: QuestionCoachingStore = {
    async load(userId, requested) {
      assert.equal(userId, 8); assert.deepEqual(requested, target)
      return { id: target.id, userId, target, photoStudyOrigin, coachingState: structuredClone(state), userAnswer: 'B', correctAnswer: 'A', difficulty: 2,
        question: { title: '展开平方', type: 'short_answer', options: [], knowledgePoints: [], subject: { name: '数学' }, analysis: '展开验证' },
        user: { studentProfile: { grade: { name: '七年级' } } }, hasSourceImage: true,
        readConversation: async () => null, readTraining: async () => null, readHistory: async () => [],
      }
    },
    async compareAndSwap(userId, requested, expected, next) {
      assert.equal(userId, 8); assert.deepEqual(requested, target); assert.deepEqual(state, expected)
      state = JSON.parse(JSON.stringify(next)); return structuredClone(state)
    },
    async saveImageAndState() { throw new Error('unused') },
    async readImage() { throw new Error('unused') },
    async readSourceImage() { throw new Error('unused') },
  }
  let round = 0
  const ai: any = {
    discussLearning: async (input: any) => { calls.push(input); return { reply: '为什么中间项是两数乘积的两倍？' } },
    dialoguePracticeTurn: async (input: any) => { calls.push(input); round++; return { target: '平方公式', hintProvided: false, reply: '请独立说明。', decision: 'ask', reason: '',
      assessment: round === 1 ? null : { verdict: 'correct', quote: input.message, feedback: '正确。' },
      question: { responseMode: 'open', prompt: `独立展开第${round}题`, answer: '内部答案', rubric: '内部评分规则' },
    } },
  }
  return { common: new QuestionCoachingService(store, ai), calls, ai, store }
}

test('完成本题只消费显式正确作答，保存后可重放恢复，保存失败不完成', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-1' }, f = fixture(target)
  let snapshot = await f.common.coaching(8, target)
  const act = async (action: string, message = '', extra = {}) => snapshot = await f.common.learningAction(8, target, { action, message, version: snapshot.version, requestId: `complete-path-${snapshot.version}`, ...extra })
  assert.equal(snapshot.canComplete, false)
  await act('navigate', '', { viewPhase: 'practice' })
  assert.equal(snapshot.canComplete, false)
  await assert.rejects(act('complete'), /先完成并答对/)
  await act('dialogue_chat', '我答对了')
  assert.equal(snapshot.canComplete, false, 'ordinary chat never creates an assessment receipt')
  await act('dialogue_answer', '我的独立解释', { questionId: snapshot.dialoguePractice!.rounds[0].id })
  assert.equal(snapshot.canComplete, true)
  assert.equal(snapshot.completion, undefined)
  const command = { action: 'complete', message: '', version: snapshot.version, requestId: 'completion-stable-request' }
  const save = f.store.compareAndSwap
  f.store.compareAndSwap = async () => { throw new Error('storage temporarily unavailable') }
  await assert.rejects(f.common.learningAction(8, target, command), /storage temporarily/)
  assert.equal((await f.common.coaching(8, target)).completion, undefined)
  f.store.compareAndSwap = save
  const completed = await f.common.learningAction(8, target, command)
  assert.ok(completed.completion?.completedAt)
  const calls = f.calls.length
  assert.deepEqual((await f.common.learningAction(8, target, command)).completion, completed.completion)
  assert.deepEqual((await f.common.coaching(8, target)).completion, completed.completion)
  assert.equal(f.calls.length, calls, 'completion and replay never invoke a model')
  assert.doesNotMatch(JSON.stringify(completed.completion), /requestId|mastered|resolved/)
  await assert.rejects(f.common.learningAction(8, target, { ...command, message: 'changed' }), /请求内容已变化/)
})

test('未答对或历史聊天评估不能开放完成本题，旧反思记录仍可读取', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-1' }, f = fixture(target)
  await f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'complete-wrong-start' })
  let snapshot = await f.common.coaching(8, target)
  f.ai.dialoguePracticeTurn = async (input: any) => ({ target: '平方公式', hintProvided: false, reply: '再检查。', decision: 'explain', reason: '', question: null, assessment: { verdict: 'incorrect', quote: input.message, feedback: '还需要检查。' } })
  snapshot = await f.common.learningAction(8, target, { action: 'dialogue_answer', message: '错误作答', questionId: snapshot.dialoguePractice!.rounds[0].id, version: snapshot.version, requestId: 'complete-wrong-answer' })
  assert.equal(snapshot.canComplete, false)
  await assert.rejects(f.common.learningAction(8, target, { action: 'complete', message: '', version: snapshot.version, requestId: 'complete-wrong-attempt' }), /先完成并答对/)
  const row = await f.store.load(8, target)
  const state = structuredClone(row.coachingState!)
  state.viewPhase = 'review'; state.reflection = '以前保存的反思'
  state.dialoguePractice!.rounds[0].responses[0].verdict = 'correct'
  state.learningRequests = [{ requestId: 'complete-wrong-answer', fingerprint: JSON.stringify([1, 'dialogue_chat', '错误作答', null, state.dialoguePractice!.rounds[0].id]) }]
  await f.store.compareAndSwap(8, target, row.coachingState, state)
  const restored = await f.common.coaching(8, target)
  assert.equal(restored.reflection, '以前保存的反思')
  assert.equal(restored.canComplete, false)
})

test('同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致', async () => {
  const results: any[] = []
  for (const target of [{ kind: 'wrong-question', id: 7 }, { kind: 'photo-session', id: 'session-1' }] as CoachTarget[]) {
    const f = fixture(target)
    let snapshot = await f.common.coaching(8, target)
    const act = async (action: string, message = '', extra = {}) => snapshot = await f.common.learningAction(8, target, { action, message, version: snapshot.version, requestId: `request-${snapshot.version}`, ...extra })
    await act('navigate', '', { viewPhase: 'explain' })
    await act('navigate', '', { viewPhase: 'practice' })
    await act('dialogue_answer', '我的独立解释', { questionId: snapshot.dialoguePractice!.rounds[0].id })
    await act('dialogue_answer', '第二个独立解释', { questionId: snapshot.dialoguePractice!.rounds[1].id })
    assert.equal(snapshot.dialoguePractice!.endReason, 'passed')
    assert.equal(snapshot.dialoguePractice!.rounds.length, 2)
    assert.doesNotMatch(JSON.stringify(snapshot), /内部答案|内部评分规则|modelMessages|evaluations/)
    await act('navigate', '', { viewPhase: 'review' })
    snapshot = await f.common.reflectCoaching(8, target, { reflection: '代回原式检查' })
    results.push({ messages: snapshot.messages, phase: snapshot.phase, viewPhase: snapshot.viewPhase, reflection: snapshot.reflection, practice: snapshot.dialoguePractice, calls: f.calls })
  }
  assert.deepEqual(results[0], results[1])
})

test('先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型', async () => {
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const target: CoachTarget = { kind: 'wrong-question', id: 7 }, f = fixture(target, true)
  let transports = 0
  const ai = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://unapproved.example/chat/completions', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic') }] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async () => { transports++; throw Error('transport forbidden') },
    { completeWithModelMessages: async () => { transports++; throw Error('legacy transport forbidden') } } as any)
  const common = new QuestionCoachingService(f.store, ai)
  const body = { action: 'chat', message: '解释一下', version: 0, requestId: 'legacy-photo-guard' }
  const stream = { signal: new AbortController().signal, onDelta() {} }
  const methods = [
    () => common.learningAction(8, target, body),
    () => common.learningAction(8, target, body, stream),
    () => common.prepareLearningMap(8, target),
    async () => { for await (const event of common.prepareLearningMapStream(8, target)) void event },
    () => common.coachingImage(8, target, { path: '', mimetype: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=', 'base64') }, { version: '0', requestId: 'legacy-photo-image' }),
    () => common.learningAction(8, target, { ...body, action: 'dialogue_start' }),
  ]
  for (const method of methods) await assert.rejects(method(), /官方接口/)
  assert.equal(transports, 0)
})

test('独立会话保留原校验、请求重放和取消重试规则', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-1' }, f = fixture(target)
  await assert.rejects(f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'explain', version: 0, requestId: 'nav-1' }))
  await assert.rejects(f.common.learningAction(8, target, { action: 'conversation_send', message: '你好', version: 0, requestId: 'natural-0001' }))
  const command = { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'navigate-0001' }
  await f.common.learningAction(8, target, command)
  await f.common.learningAction(8, target, command)
  assert.equal(f.calls.length, 1)
  await assert.rejects(f.common.learningAction(8, target, { ...command, message: '改过的内容' }))
  const cancellation = new AbortController()
  f.ai.discussLearningStream = async function* () { yield '未保存片段'; cancellation.abort(); yield '结束' }
  const chat = { action: 'chat', message: '解释一下', version: 1, requestId: 'stream-chat-0001' }
  await assert.rejects(f.common.learningAction(8, target, chat, { signal: cancellation.signal, onDelta: () => {} }))
  assert.equal((await f.common.coaching(8, target)).version, 1)
  await f.common.learningAction(8, target, chat)
  assert.equal((await f.common.coaching(8, target)).version, 2)
  const practice = { action: 'dialogue_start', message: '', version: 2, requestId: 'practice-0001' }
  await assert.rejects(f.common.learningAction(8, target, practice, { signal: cancellation.signal, onDelta: () => {} }))
  assert.equal((await f.common.coaching(8, target)).dialoguePending?.requestId, practice.requestId)
  await f.common.learningAction(8, target, practice)
  assert.equal((await f.common.coaching(8, target)).dialoguePractice?.rounds.length, 1)
})

test('复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-1' }, f = fixture(target)
  const before = await f.store.load(8, target)
  await f.store.compareAndSwap(8, target, before.coachingState, { ...before.coachingState!,
    modelMessages: [{ role: 'user', content: JSON.stringify({ correctAnswer: '旧答案', analysis: '旧解析' }) }, { role: 'assistant', content: '旧讲解\\n旧答案' }],
    learningMap: { content: '旧讲解\\n旧答案', recordedAt: '2026-09-26T00:00:00Z' },
  })
  f.ai.discussLearning = async (input: any) => { assert.doesNotMatch(JSON.stringify(input.messages), /旧讲解|旧答案/); return { reply: '使用当前题卡继续。' } }
  const result = await f.common.learningAction(8, target, { action: 'chat', message: '继续解释', version: 0, requestId: 'stale-map-context' })
  assert.equal(result.learningMap, undefined)
  assert.equal(result.learningMapNeedsRefresh, true)
  assert.doesNotMatch(JSON.stringify(result), /learningMapContext|learningMapHistory|previousLearningMaps|旧讲解|旧答案/)
  assert.equal((await f.common.learningHistory(8, target)).previousLearningMaps?.[0].content, '旧讲解\n旧答案')
})

test('地图流取消不落库，同请求上下文可重新生成', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-1' }, f = fixture(target)
  const cancellation = new AbortController()
  f.ai.learningMapStream = async function* (_reference: unknown, official: boolean) {
    assert.equal(official, true)
    yield { type: 'delta', content: '片段' }; cancellation.abort(); yield { type: 'completed', content: '完整讲解' }
  }
  await assert.rejects(async () => { for await (const event of f.common.prepareLearningMapStream(8, target, cancellation.signal)) void event })
  assert.equal((await f.common.coaching(8, target)).learningMap, undefined)
  f.ai.learningMapStream = async function* () { yield { type: 'completed', content: '完整讲解' } }
  for await (const event of f.common.prepareLearningMapStream(8, target)) void event
  assert.equal((await f.common.coaching(8, target)).learningMap?.content, '完整讲解')
})

test('每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照', async () => {
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const destination = 'https://api.deepseek.com/v1/chat/completions'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: destination, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-test-key') }
  let llmCalls = 0, gatewayCalls = 0, route: string | null = null
  const urls: string[] = []
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ ...model }] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, { complete: async () => { gatewayCalls++; return { content: '{}' } } } as any,
    { resolve: () => route } as unknown as ChatGatewayRouting,
    async url => { urls.push(url); return new Response(JSON.stringify({ choices: [{ message: { content: urls.length === 1 ? '{"reply":' : '{"reply":"请解释这个关系。"}' } }] }), { status: 200 }) },
    { completeWithModelMessages: async () => { llmCalls++; return '{"reply":"legacy"}' } } as any)
  const discussion = { mode: 'explain', messages: [{ role: 'user', content: '问题上下文' }] }
  assert.equal((await service.discussLearning(discussion, true)).reply, '请解释这个关系。')
  assert.deepEqual(urls, [destination, destination]); assert.equal(llmCalls, 0)
  const drain = async (events: AsyncIterable<unknown>) => { for await (const event of events) void event }
  const methods = [
    () => service.discussLearning(discussion, true),
    () => drain(service.discussLearningStream(discussion, undefined, true)),
    () => service.learningMap({ title: '几何题' }, true),
    () => drain(service.learningMapStream({ title: '几何题' }, true)),
    () => service.readCoachingImage({ mimeType: 'image/png', data: Buffer.from('synthetic') }, {}, true),
    () => service.dialoguePracticeTurn({ message: '练习', practice: { status: 'active', target: '', rounds: [] }, intent: 'start_practice' }, true),
  ]
  for (const forbidden of ['custom', 'gateway']) {
    model.apiEndpoint = forbidden === 'custom' ? 'https://unapproved.example/chat/completions' : destination
    route = forbidden === 'gateway' ? 'unapproved-alias' : null
    for (const method of methods) await assert.rejects(method(), /官方接口/)
  }
  assert.equal(urls.length, 2); assert.equal(llmCalls, 0); assert.equal(gatewayCalls, 0)
  route = null
  assert.equal((await service.discussLearning(discussion)).reply, 'legacy')
  assert.equal(llmCalls, 1)
})

for (const [provider, modelCode, destination] of [
  ['deepseek', 'deepseek-flash', 'https://api.deepseek.com/v1/chat/completions'],
  ['zhipu', 'glm-5.3-flash', 'https://open.bigmodel.cn/api/paas/v4/chat/completions'],
]) for (const operation of ['chat', 'map']) for (const collected of [false, true]) test(`${provider} ${collected ? '先收录拍题' : '拍题'}${operation}流缺结束标记不保存，原请求可重试完整回复`, async () => {
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const model = { id: 9, provider, modelCode, apiEndpoint: destination, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-stream-test-key') }
  const urls: string[] = []
  let complete = false, llmCalls = 0
  // Well-formed prose with closed math is deliberately insufficient as a completion signal.
  const content = '先检查题目条件，中间项应当为两数乘积的两倍，即 $2ab$。'
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ ...model }] }, $executeRaw: async () => 1 } as any,
    { get: () => provider === 'deepseek' ? new DeepSeekAdapter() : new GenericOpenAiCompatibleAdapter('zhipu', 'GLM', destination) } as any,
    {} as any, ChatGatewayRouting.disabled(), async url => {
      urls.push(url)
      return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n' + (complete ? 'data: [DONE]\n\n' : ''))
    }, { completeWithModelMessages: async () => { llmCalls++; throw Error('must use checked snapshot') } } as any)
  const target: CoachTarget = collected ? { kind: 'wrong-question', id: 7 } : { kind: 'photo-session', id: 'session-1' }, f = fixture(target, collected)
  const common = new QuestionCoachingService(f.store, service), previews: string[] = []
  const command = { action: 'chat', message: '请解释关键关系', version: 0, requestId: 'retry-eof-0001' }
  const run = async () => {
    if (operation === 'chat') return common.learningAction(8, target, command, { signal: new AbortController().signal, onDelta: chunk => previews.push(chunk) })
    for await (const event of common.prepareLearningMapStream(8, target)) if (event.type === 'delta') previews.push(event.content)
    return common.coaching(8, target)
  }
  const before = (await f.store.load(8, target)).coachingState
  await assert.rejects(run(), (error: any) => error.failure === 'incomplete_stream')
  assert.deepEqual(previews, [content])
  assert.deepEqual((await f.store.load(8, target)).coachingState, before)
  assert.equal((await f.store.load(8, target)).coachingState?.learningRequests, undefined)
  complete = true
  const saved = await run()
  assert.equal(saved.version, 1)
  if (operation === 'chat') assert.equal(saved.messages.at(-1)?.content, content)
  else assert.equal(saved.learningMap?.content, content)
  await run()
  assert.equal((await common.coaching(8, target)).version, 1)
  assert.deepEqual(urls, [destination, destination]); assert.equal(llmCalls, 0)
})
