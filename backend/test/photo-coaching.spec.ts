import { incorrectPhotoMileageMap, photoMileageStem } from './fixtures/photo-mileage-learning-map'
import { englishPhotoChoices, liveConditionExplanation, liveConditionOptions, liveConditionStem, liveIntervalMistake, liveIntervalStem } from './fixtures/photo-practice-first-answer'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PhotoReplyRejected, QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import type { CoachTarget, QuestionCoachingStore } from '../src/student/question-coaching/question-coaching.store'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { detectPhotoPracticeAngleAmbiguity, detectPhotoPracticeRightVertexContradiction, detectPhotoPracticeTranslationContradiction } from '../src/student/photo-study/photo-practice-rotation'
import { missingTriangleBoardOrientation } from '../src/student/photo-study/photo-practice-triangle-board'
import { detectPhotoPracticeSquareAdjacentArcsContradiction } from '../src/student/photo-study/photo-practice-square-arcs'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'
import { WrongQuestionAnalysisUnavailableError } from '../src/student/wrong-question-ai-errors'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { objectivePracticeVerification } from '../src/student/objective-practice-grading'

function fixture(target: CoachTarget, photoStudyOrigin = false, mobilePhotoSolve = false) {
  let state: any = newCoaching()
  const calls: any[] = []
  const store: QuestionCoachingStore = {
    async load(userId, requested) {
      assert.equal(userId, 8); assert.deepEqual(requested, target)
      return { id: target.id, userId, target, photoStudyOrigin, mobilePhotoSolve, coachingState: structuredClone(state), userAnswer: 'B', correctAnswer: 'A', difficulty: 2,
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
    async readSourceImage(userId, requested) { assert.equal(userId, 8); assert.deepEqual(requested, target); return { mimeType: 'image/png', data: Buffer.from('synthetic-source-image') } },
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

test('#1591 只标记桌面追问生成阶段的明确拒绝，已输出、写入后丢回执和中断均不能解锁', async () => {
  const target = { kind: 'photo-session', id: 'rejected-reply' } as const
  const command = { action: 'chat', message: '为什么还要加上中间项？', version: 0, requestId: 'photo-reply-1591' }
  for (const when of ['refused', 'empty', 'partial', 'aborted', 'after-save']) {
    const { common, store, ai } = fixture(target)
    const load = store.load, save = store.compareAndSwap
    store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
    const failure = new WrongQuestionAnalysisUnavailableError('回复不完整，请重试')
    const controller = new AbortController()
    let writes = 0, calls = 0
    ai.discussLearningStream = async function* () {
      calls++
      if (when === 'empty') return
      if (when === 'partial' || when === 'after-save') yield '交叉相乘会产生两个相同的项。'
      if (when === 'aborted') controller.abort()
      if (when !== 'after-save') throw failure
    }
    store.compareAndSwap = async (...args) => {
      writes++
      await save(...args)
      throw failure
    }
    const send = () => common.learningAction(8, target, command, { signal: controller.signal, onDelta() {} })
    await assert.rejects(send(), error => when === 'refused' || when === 'empty'
      ? error instanceof PhotoReplyRejected : error === failure, when)
    assert.equal(writes, when === 'after-save' ? 1 : 0, when)
    if (when === 'after-save') {
      assert.equal((await send()).messages.filter(m => m.requestId === command.requestId).length, 1)
      assert.equal(calls, 1)
      assert.equal(writes, 1)
    }
  }
})

for (const target of [{ kind: 'photo-session', id: 'receipt-projection' }, { kind: 'wrong-question', id: 7 }] as const) test(`receipt-bound user round projection is read-only across actual ${target.kind} HTTP serialization`, { timeout: 15000 }, async () => {
  const f = fixture(target, target.kind === 'wrong-question')
  const answer = JSON.stringify({ answers: [{ id: 'subject', value: 'are' }, { id: 'verb', value: 'is' }], reason: '两个主语共同作主语，使用复数。' })
  const round = (id: string, requestId: string, value = answer) => ({ id, closed: true, hinted: false,
    question: { responseMode: 'open', questionType: 'fill_blank', prompt: `历史题目 ${id}`, answer: 'PRIVATE_REFERENCE', rubric: 'PRIVATE_RUBRIC', blanks: [{ id: 'subject' }, { id: 'verb' }], requireReason: true },
    responses: [{ requestId, answer: value, verdict: 'correct', quote: value, feedback: '保留的反馈', independent: true }] })
  const pendingRound = { ...round('pending-round', 'unused'), closed: false, responses: [] }
  const fingerprint = (action: string, questionId = pendingRound.id) => JSON.stringify([16, action, answer, 'practice', questionId])
  const state: any = { version: 17, phase: 'practice', viewPhase: 'practice', modelMessages: [{ role: 'assistant', content: 'PRIVATE_MODEL_CONTEXT' }],
    learningRequests: [
      { requestId: 'failed-submit', fingerprint: fingerprint('dialogue_answer') },
      { requestId: 'failed-conflict', fingerprint: fingerprint('dialogue_answer') },
      { requestId: 'ordinary-json-receipt', fingerprint: fingerprint('dialogue_chat') },
      { requestId: 'duplicated-submit', fingerprint: fingerprint('dialogue_answer') },
      { requestId: 'duplicated-submit', fingerprint: fingerprint('dialogue_answer', 'old-round') },
    ],
    messages: [
      { role: 'assistant', content: '历史题目 old-round' },
      { role: 'user', content: answer, requestId: 'old-answer' },
      { role: 'user', content: answer, requestId: 'other-answer' },
      { role: 'user', content: answer, requestId: 'ordinary-json-chat' },
      { role: 'user', content: answer + ' ', requestId: 'old-answer' },
      { role: 'user', content: answer, roundId: 'old-round' },
      { role: 'user', content: answer, requestId: '  ', roundId: 'old-round' },
      { role: 'user', content: answer, requestId: '', roundId: 'old-round' },
      { role: 'user', content: answer, requestId: 'old-answer', roundId: 'wrong-existing-round' },
      { role: 'user', content: answer, requestId: 'old-answer', roundId: 'old-round' },
      { role: 'user', content: answer, requestId: 'duplicate-request', roundId: 'duplicate-round-a' },
      { role: 'user', content: answer, requestId: 'conflicting-answer-request' },
      { role: 'assistant', content: answer, requestId: 'old-answer' },
      { role: 'user', content: answer, requestId: 'old-answer', imageId: 9 },
      { role: 'user', content: answer, requestId: 'failed-submit' },
      { role: 'user', content: answer, requestId: 'failed-conflict', roundId: 'other-round' },
      { role: 'user', content: answer, requestId: 'ordinary-json-receipt' },
      { role: 'user', content: answer, requestId: 'duplicated-submit' },
    ],
    dialoguePractice: { status: 'active', target: '复数主语', rounds: [round('old-round', 'old-answer'), round('other-round', 'other-answer'),
      round('duplicate-round-a', 'duplicate-request'), round('duplicate-round-b', 'duplicate-request'),
      round('conflict-a', 'conflicting-answer-request'), round('conflict-b', 'conflicting-answer-request', '不同原答'),
      { ...round('current-unsolved', 'unused'), closed: false, responses: [] }, pendingRound] } }
  const before = structuredClone(state), load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), coachingState: state })
  let writes = 0
  f.store.compareAndSwap = f.store.saveImageAndState = async () => { writes++; throw new Error('read projection must never write') }
  const legacy = new StudentUploadedWrongQuestionService({} as any, f.ai, f.common)
  @Module({ controllers: [PhotoCoachingController, StudentUploadedWrongQuestionController], providers: [
    { provide: PhotoStudyService, useValue: {} }, { provide: QuestionCoachingService, useValue: f.common }, { provide: StudentUploadedWrongQuestionService, useValue: legacy },
  ] }) class ProjectionHttpModule {}
  const app = await NestFactory.create(ProjectionHttpModule, { logger: false })
  // Authentication is an explicit fixture; actual production controllers,
  // service projection and Nest JSON serialization are exercised here.
  app.use((req: any, _res: any, next: () => void) => { req.user = { id: 8, roles: ['student'], activeRole: 'student' }; next() })
  try {
    await app.listen(0, '127.0.0.1')
    const path = target.kind === 'photo-session' ? `/student/photo-study/sessions/${target.id}/coaching` : `/student/wrong-questions/${target.id}/coaching`
    const expected = ['old-round', 'old-round', 'other-round', undefined, undefined, undefined, undefined, undefined, undefined, 'old-round',
      undefined, undefined, undefined, 'old-round', 'pending-round', undefined, undefined, undefined]
    for (let read = 0; read < 2; read++) {
      const response = await fetch((await app.getUrl()) + path)
      assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store')
      const body = await response.json() as any
      assert.deepEqual(body.messages.map((message: any) => message.roundId), expected, 'only unique exact receipt binding may reach the client; conflicts and ordinary JSON remain unbound')
      assert.deepEqual(body.messages.map((message: any) => message.content), state.messages.map((message: any) => message.content), 'raw compound answers and reasons must remain unchanged')
      assert.equal(body.messages[13].imageId, 9)
      assert.equal(body.version, before.version)
      for (const item of body.dialoguePractice.rounds) assert.deepEqual(item.responses.map((receipt: any) => receipt.requestId), state.dialoguePractice.rounds.find((round: any) => round.id === item.id)!.responses.map((receipt: any) => receipt.requestId), 'only the existing assessment request identity is projected for exact recovery')
      assert.doesNotMatch(JSON.stringify(body), /PRIVATE_REFERENCE|PRIVATE_RUBRIC|PRIVATE_MODEL_CONTEXT/)
      assert.deepEqual(state, before, 'reading history cannot migrate, mutate or regrade stored state')
      assert.equal(writes, 0); assert.equal(f.calls.length, 0)
    }
  } finally { await app.close() }
})

function brokenPhotoDialogue(f: ReturnType<typeof fixture>, reply: (body: any) => string = () => '{broken dialogue') {
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const requests: any[] = []
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-dialogue-repair') }
  const ai = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const body = JSON.parse(init!.body as string)
      requests.push(body)
      return Response.json({ choices: [{ message: { content: reply(body) } }] })
    })
  return { common: new QuestionCoachingService(f.store, ai), requests, ai }
}

const placeValueStem = '一个三位数，百位数字是 m，十位数字是 n，个位数字是 p。请用代数式表示这个三位数：____。'
const placeValueAnswer = (value: string) => JSON.stringify({ answers: [{ id: 'answer', value }] })

function wx1887OriginalPracticeFixture() {
  const original = '一个三位数，个位数字是 a，十位数字是 b，百位数字是 c。这个三位数是____。'
  const target = { kind: 'photo-session', id: 'wx1887-original-practice' } as const
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => {
    const row = await load(...args)
    return { ...row, desktopPhotoSolve: true, correctAnswer: '100c+10b+a', question: { ...row!.question, title: original, type: 'fill_blank' } }
  }
  return { original, target, f }
}

test('#1471 WX1887 original place-value fill blank reaches a new deterministic practice card', async t => {
  t.mock.method(Math, 'random', () => 0.1)
  const { f, target, original } = wx1887OriginalPracticeFixture()
  const choice = { prompt: '用 m、n、p 表示这个三位数，应选哪个代数式？', questionType: 'single_choice', responseMode: 'choice',
    multiple: false, answer: 'A', rubric: '按数位相加。', options: [
      { label: 'A', content: '100m+10n+p' }, { label: 'B', content: '100m+10p+n' }, { label: 'C', content: '100n+10m+p' },
    ] }
  const blank = { prompt: placeValueStem, questionType: 'fill_blank', responseMode: 'open', multiple: false,
    requireReason: false, blanks: [{ id: 'answer' }], options: [], answer: '$100m+10n+p$', rubric: '按数位相加。' }
  const { common, requests } = brokenPhotoDialogue(f, body => {
    if (body.messages[0].content.includes('"optionChecks"')) {
      return JSON.stringify({ optionChecks: choice.options.map(({ label }) => ({ label, correct: label === 'A' })) })
    }
    const reference = JSON.parse(body.messages[1].content)
    const command = JSON.parse(body.messages.at(-1).content)
    assert.equal(reference.question.title, original)
    assert.equal(reference.question.type, 'fill_blank')
    const question = command.requiredQuestionFormat === 'fill_blank' ? blank : choice
    return JSON.stringify({ target: '三位数的数位表示', hintProvided: false, reply: '请填出这个三位数。', reason: '开始练习',
      assessment: null, decision: 'ask', question })
  })
  const started = await common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'start-original-practice' })
  const round = started.dialoguePractice?.rounds[0]
  assert.equal(round?.questionType, 'fill_blank', 'the new card must let the student enter the expression')
  assert.equal(round?.prompt, placeValueStem)
  assert.deepEqual(round?.responses, [])
  const answered = await common.learningAction(8, target, { action: 'dialogue_answer', questionId: round!.id, version: started.version,
    message: placeValueAnswer('p+10*n+100*m'), requestId: 'answer-original-practice' })
  assert.equal(answered.dialoguePractice?.rounds[0].responses[0]?.verdict, 'correct')
  assert.equal(answered.canComplete, true)
  assert.equal(requests.length, 1, 'only question generation should need a model')
})

test('#1471 WX1887 source leaves an explicit single-blank request for a different topic intact', async () => {
  const { f, target } = wx1887OriginalPracticeFixture()
  const prompt = '计算 18÷3 的商：____。'
  const { common, requests } = brokenPhotoDialogue(f, () => JSON.stringify({
    target: '除法', hintProvided: false, reply: '请填出商。', reason: '开始练习', assessment: null, decision: 'ask',
    question: { type: 'fill_blank', questionType: 'fill_blank', responseMode: 'open', prompt, multiple: false,
      requireReason: false, options: [], blanks: [{ id: 'answer' }], answer: '6', rubric: '计算除法。' },
  }))
  const started = await common.learningAction(8, target, { action: 'navigate', message: `请出一道单空，无理由，无配图：${prompt}`,
    viewPhase: 'practice', version: 0, requestId: 'explicit-blank-practice' })
  assert.equal(started.dialoguePractice?.rounds[0]?.prompt, prompt)
  assert.equal(requests.length, 1, 'the explicit question should not be subjected to place-value repair')
})

async function placeValueCard(id: string, prompt = placeValueStem) {
  const target = { kind: 'photo-session', id } as const
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const state = (await f.store.load(8, target))!.coachingState as ReturnType<typeof newCoaching>
  const question = { prompt, questionType: 'fill_blank' as const, responseMode: 'open' as const,
    requireReason: false, blanks: [{ id: 'answer' }], options: [], answer: '100m+10p+n', rubric: '不可信的生成草稿' }
  await f.store.compareAndSwap(8, target, state, { ...state, viewPhase: 'practice',
    dialoguePractice: { status: 'active', target: '数位', rounds: [{ id, question, closed: false, hinted: false, responses: [] }] } })
  return { f, target, version: state.version }
}

for (const { answer, verdict } of [
  { answer: '100m+10n+p', verdict: 'correct' },
  { answer: 'p + 10×n + 100m', verdict: 'correct' },
  { answer: '100m+10p+n', verdict: 'incorrect' },
]) test(`#1471 WX1887 desktop place-value first answer ${verdict}: ${answer}`, async () => {
  const id = 'wx1887-place-value'
  const { f, target, version } = await placeValueCard(id)
  const { common, requests, ai } = brokenPhotoDialogue(f)
  const message = placeValueAnswer(answer)
  const command = { action: 'dialogue_answer', questionId: id, version, message, requestId: 'original-submit' }
  const result = await common.learningAction(8, target, command)
  assert.equal(result.dialoguePractice?.rounds[0].responses[0]?.verdict, verdict)
  assert.equal(requests.length, 0, 'the known place-value expression requires no model or repair')
  assert.equal(result.canComplete, verdict === 'correct')
  assert.equal(result.dialoguePractice?.rounds[0].responses[0]?.answer, message)
  const reopened = new QuestionCoachingService(f.store, ai)
  assert.deepEqual(await reopened.coaching(8, target), result)
  assert.deepEqual(await reopened.learningAction(8, target, command), result)
  if (verdict === 'correct') {
    const finished = await reopened.learningAction(8, target, { action: 'complete', version: result.version, message: '', requestId: 'finish-place-value' })
    assert.ok(finished.completion?.completedAt)
    assert.deepEqual(await reopened.coaching(8, target), finished)
  }
})

test('#1471 WX1887 accepted time survives a failed transport, replay and completion without dating legacy requests', async t => {
  const first = '2026-11-25T10:00:00.000Z'
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(first) })
  for (const legacy of [false, true]) {
    const id = legacy ? 'old-card' : 'fresh-card'
    const { f, target, version } = await placeValueCard(id)
    const command = { action: 'dialogue_answer', questionId: id, version, requestId: 'original',
      message: placeValueAnswer('100m+10n+p'), acceptedAt: '2000-01-01T00:00:00.000Z' }
    f.ai.dialoguePracticeTurn = async () => { throw new Error('transport interrupted') }
    await assert.rejects(f.common.learningAction(8, target, command), /transport interrupted/)
    const saved = (await f.store.load(8, target)).coachingState as ReturnType<typeof newCoaching>
    const pending = saved.dialoguePending!
    if (legacy) {
      const original = structuredClone(saved)
      delete pending.acceptedAt
      await f.store.compareAndSwap(8, target, original, saved)
    } else assert.equal(pending.acceptedAt, first)
    t.mock.timers.tick(60_000)
    const { common } = brokenPhotoDialogue(f)
    const waiting = await common.coaching(8, target)
    assert.equal('acceptedAt' in waiting.dialoguePending!, false)
    const graded = await common.learningAction(8, target, command)
    assert.equal(graded.dialoguePractice!.rounds[0].responses[0].acceptedAt, legacy ? undefined : first)
    assert.deepEqual(await common.learningAction(8, target, command), graded)
    await assert.rejects(common.learningAction(8, target, { ...command, message: placeValueAnswer('100p+10n+m') }), /请求内容已变化/)
    const done = await common.learningAction(8, target, { action: 'complete', version: graded.version, message: '', requestId: 'complete' })
    const history = await common.learningHistory(8, target)
    assert.equal(history.dialoguePractice!.rounds[0].responses[0].acceptedAt, legacy ? undefined : first)
    assert.deepEqual(done.dialoguePractice!.rounds, graded.dialoguePractice!.rounds)
  }
})

test('#1471 WX1887 missing place survives bounded failure and refresh before an actual retry', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-25T11:00:00.000Z') })
  const id = 'wx1887-missing-place'
  const { f, target, version } = await placeValueCard(id, placeValueStem.replace('，个位数字是 p', ''))
  const { common, requests, ai } = brokenPhotoDialogue(f)
  const message = placeValueAnswer('100m+10n+p')
  const command = { action: 'dialogue_answer', questionId: id, version, message, requestId: 'first-uncertain' }
  const first = await common.learningAction(8, target, command)
  assert.equal(requests.length, 2, 'conditions insufficient for deterministic grading')
  assert.match(requests[1].messages.at(-1).content, /json.invalid/)
  assert.equal(first.canComplete, false)
  assert.equal(first.dialoguePractice?.draftAnswer, message)
  assert.equal(first.dialoguePractice?.rounds[0].responses.length, 0)
  assert.match(first.messages.at(-1)!.content, /暂时无法可靠判定/)
  assert.equal(first.messages.find(item => item.requestId === command.requestId)?.roundId, id)
  const reopened = new QuestionCoachingService(f.store, ai)
  assert.deepEqual(await reopened.coaching(8, target), first)
  assert.deepEqual(await reopened.learningAction(8, target, command), first)
  assert.equal(requests.length, 2)
  t.mock.timers.tick(60_000)
  const retry = await reopened.learningAction(8, target, { ...command, version: first.version, requestId: 'retry-saved-answer' })
  assert.deepEqual(retry.messages.filter(item => item.role === 'user').map(item => item.acceptedAt),
    ['2026-11-25T11:00:00.000Z', '2026-11-25T11:01:00.000Z'])
  const history = await reopened.learningHistory(8, target)
  assert.deepEqual(history.messages.filter(item => item.role === 'user').map(item => item.acceptedAt),
    ['2026-11-25T11:00:00.000Z', '2026-11-25T11:01:00.000Z'])
  assert.doesNotMatch(JSON.stringify(requests), /acceptedAt|2026-11-25T11:/)
  assert.equal(requests.length, 4)
  assert.equal(retry.canComplete, false)
  assert.deepEqual(retry.messages.filter(item => item.role === 'user').map(item => [item.requestId, item.roundId, item.content]),
    [[command.requestId, id, message], ['retry-saved-answer', id, message]])
})

const phaseBQuestionFixtures = [
  { questionType: 'single_choice', responseMode: 'choice', multiple: false,
    prompt: 'The guests ___ before dinner yesterday. Choose the correct form.',
    options: [{ label: 'A', content: 'arrive' }, { label: 'B', content: 'arrived' }, { label: 'C', content: 'arriving' }], answer: 'B', wrong: 'A' },
  { questionType: 'multiple_choice', responseMode: 'choice', multiple: true,
    prompt: 'Which of these numbers are prime?',
    options: [{ label: 'A', content: '11' }, { label: 'B', content: '15' }, { label: 'C', content: '17' }], answer: 'A,C', wrong: 'A' },
  { questionType: 'true_false', responseMode: 'judgment', multiple: false,
    prompt: '判断：任意两个奇整数的和是偶整数。',
    options: [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }], answer: '正确', wrong: '错误' },
] as const

for (const entrance of ['desktop', 'mobile', 'wrong-question'] as const) {
  for (const { wrong, ...source } of phaseBQuestionFixtures) {
    test(`phase B persisted objective grading: ${entrance} ${source.questionType}`, { skip: entrance === 'mobile' && '手机端专项暂停（#1500）' }, async () => {
      const target: CoachTarget = entrance === 'wrong-question'
        ? { kind: 'wrong-question', id: 7 } : { kind: 'photo-session', id: 'phase-b-' + entrance }
      const f = fixture(target, false, entrance === 'mobile')
      if (entrance === 'desktop') {
        const load = f.store.load
        f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
      }
      const question = { ...source, rubric: 'CREATOR_DRAFT_RUBRIC', requireReason: false }
      const checks = source.options.map(({ label }) => ({ label, correct: source.answer.split(',').includes(label) }))
      const { common, requests, ai } = brokenPhotoDialogue(f, body => {
        const system: string = body.messages[0].content
        if (system.includes('"optionChecks"')) {
          const payload = body.messages.at(-1).content
          assert.doesNotMatch(payload, /CREATOR_DRAFT_RUBRIC|studentAnswer/)
          assert.equal(JSON.parse(payload).prompt, source.prompt)
          return JSON.stringify({ optionChecks: checks })
        }
        if (system.includes('独立判分，只使用 currentQuestion')) {
          const { studentAnswer } = JSON.parse(body.messages.at(-1).content)
          return JSON.stringify({ target: '当前题', hintProvided: false, reply: '核对', decision: 'explain', reason: '已核对学生选择',
            question: null, verifiedAnswers: [source.answer], optionChecks: checks, explanation: '模型参与提交才会返回此说明。',
            assessment: { verdict: 'correct', quote: studentAnswer, feedback: '回放反馈' } })
        }
        return JSON.stringify({ target: '当前题', hintProvided: false, reply: '请作答', decision: 'ask', reason: '开始练习',
          assessment: null, question })
      })
      const started = await common.learningAction(8, target, { action: 'dialogue_start', message: '请出一道' +
        ({ single_choice: '单选题', multiple_choice: '多选题', true_false: '判断题' }[source.questionType]),
        version: 0, requestId: 'phase-b-start' })
      assert.equal(started.dialoguePractice?.rounds[0]?.prompt, source.prompt)
      assert.doesNotMatch(JSON.stringify(started), /verifiedObjectiveAnswer|verifiedAt|fingerprint|CREATOR_DRAFT_RUBRIC/)
      const read = async () => (await f.store.load(8, target))!.coachingState as ReturnType<typeof newCoaching>
      const initial = await read()
      const round = initial.dialoguePractice!.rounds[0]
      const { verifiedObjectiveAnswer: proof } = round.question as typeof round.question & {
        verifiedObjectiveAnswer?: { answer: string; fingerprint: string; verifiedAt: string; explanation?: string }
      }
      assert.ok(proof, '可信答案须随题保存，即使核验结果缺讲解')
      assert.equal(proof.answer, source.answer)
      assert.ok(proof.fingerprint)
      assert.ok(Number.isFinite(Date.parse(proof.verifiedAt)))
      assert.equal(proof.explanation, undefined)
      assert.equal(requests.length, 2, '生成与独立核验各调用一次')
      const modelCallsAtStart = requests.length
      const restarted = new QuestionCoachingService(f.store, ai)
      const repeatedAnswer = source.multiple ? 'C,A' : source.answer
      for (const [index, answer] of [...Array(20).fill(repeatedAnswer), wrong].entries()) {
        const answered = await restarted.learningAction(8, target, { action: 'dialogue_answer', questionId: round.id,
          message: answer, version: started.version, requestId: 'phase-b-answer-' + index })
        const receipt = answered.dialoguePractice!.rounds[0].responses[0]
        assert.equal(receipt.verdict, index < 20 ? 'correct' : 'incorrect')
        assert.equal(receipt.answer, answer)
        assert.equal(answered.canComplete, index < 20)
        assert.deepEqual((await restarted.coaching(8, target)).dialoguePractice!.rounds[0].responses, [receipt])
        await f.store.compareAndSwap(8, target, await read(), initial)
      }
      assert.equal(requests.length, modelCallsAtStart, '21 次独立首答均不调用模型，含错选和逆序多选')
    })
  }
}

test('phase B legacy wrong-question ID keeps unclear when independent evidence cannot substantiate the creator key', async () => {
  const target = { kind: 'wrong-question', id: 7 } as const
  const f = fixture(target)
  const initial = (await f.store.load(8, target))!.coachingState as ReturnType<typeof newCoaching>
  const { wrong: _wrong, ...source } = phaseBQuestionFixtures[0]
  const round = { id: 'legacy-objective', question: { ...source, options: [...source.options], rubric: 'CREATOR_DRAFT_RUBRIC' },
    closed: false, hinted: false, responses: [] }
  await f.store.compareAndSwap(8, target, initial, { ...initial, viewPhase: 'practice',
    dialoguePractice: { status: 'active', target: '当前题', rounds: [round] } })
  const { common, requests } = brokenPhotoDialogue(f, () => JSON.stringify({
    target: '当前题', hintProvided: false, reply: '没有充足依据', reason: '信息不足', decision: 'explain', question: null,
    verifiedAnswers: null, assessment: { verdict: 'unclear', quote: 'B', feedback: '不能确认。' },
  }))
  const answered = await common.learningAction(8, target, { action: 'dialogue_answer', questionId: round.id, message: 'B',
    version: initial.version, requestId: 'legacy-unverified-first-answer' })
  assert.equal(answered.dialoguePractice!.rounds[0].responses[0].verdict, 'unclear')
  assert.equal(answered.canComplete, false)
  assert.equal(requests.length, 1)
  assert.doesNotMatch(JSON.stringify(requests), /CREATOR_DRAFT_RUBRIC/)
})

for (const [action, message, choice] of [
  ['navigate', '', true], ['navigate', '', false], ['dialogue_chat', '请继续练习。', true], ['dialogue_adjust', '换一道', false],
] as const) test(`#938 桌面阴影首题${message || '首次进入'}核对半圆弧长，拦截${choice ? '错误的复合阴影题' : '错误的填空参考值'}并回读新卡`, async t => {
  t.mock.method(Math, 'random', () => choice ? 0.1 : 0.9)
  const target = { kind: 'photo-session', id: 'shaded-first-variant' } as const
  const f = fixture(target)
  const load = f.store.load
  const title = '如图，求阴影部分的周长和面积。'
  f.store.load = async (...args) => {
    const row = await load(...args)
    return { ...row, desktopPhotoSolve: true, correctAnswer: '', question: { ...row!.question, title, analysis: '' } }
  }
  await f.store.compareAndSwap(8, target, newCoaching(), { ...newCoaching(),
    dialoguePractice: message ? { status: 'active', target: '', rounds: [] } : undefined,
    learningMap: { content: '右边是半圆的直径，另一条弧是四分之一圆弧。', recordedAt: '2026-12-10T00:00:00Z' },
    learningMapContext: JSON.stringify({ sourceCheck: 'shaded-geometry', title, options: [], answer: '', analysis: '' }) })
  let drafts = 0
  const { common, requests } = brokenPhotoDialogue(f, body => {
    if (body.messages[0].content.includes('"optionChecks"')) {
      return JSON.stringify({ optionChecks: ['A', 'B', 'C'].map(label => ({ label, correct: label === 'A' })) })
    }
    drafts++
    const { requiredPrompt } = JSON.parse(body.messages[2].content)
    const prompt = requiredPrompt || '一个半圆的直径是 24 厘米，弧长为 ____π 厘米。'
    const radius = Number(prompt.match(/(\d+)\s*厘米/)![1]) / 2
    const question = choice
      ? { prompt: drafts === 1 ? '求正方形内、半圆外且四分之一圆弧外的阴影周长。' : prompt,
          questionType: 'single_choice', responseMode: 'choice', multiple: false, answer: 'A',
          options: [radius, 2 * radius, 4 * radius].map((n, i) => ({ label: 'ABC'[i], content: String(n) })) }
      : { prompt, questionType: 'fill_blank', responseMode: 'open', multiple: false, blanks: [{ id: 'length' }],
          answer: String(drafts === 1 ? 2 * radius : radius), options: [] }
    return JSON.stringify({ target: '半圆弧长', hintProvided: false, reply: '请独立作答。', reason: '开始练习',
      assessment: null, decision: 'ask', question: { ...question, rubric: '圆周长除以二。' } })
  })
  const command = { action, message, ...(message ? {} : { viewPhase: 'practice' }), version: 0, requestId: 'arc-practice' }
  const started = await common.learningAction(8, target, command)
  assert.equal(drafts, 2, '不能把错误的初稿存成可作答题卡')
  assert.equal(requests.length, choice ? 3 : 2, '只有合格的单选稿还需独立核对全部选项')
  assert.equal(started.dialoguePractice?.rounds.length, 1)
  const round = started.dialoguePractice!.rounds[0]
  assert.match(round.prompt, /半圆.*直径.*弧长/)
  assert.equal(round.questionType, choice ? 'single_choice' : 'fill_blank')
  assert.deepEqual(round.responses, [])
  assert.equal(started.canComplete, false)
  assert.deepEqual(await common.coaching(8, target), started)
})

for (const retrySucceeds of [true, false]) test(`桌面拍题首次进变式只重新出题一次，${retrySucceeds ? '保存首题并回读' : '坏题仍安全降级'}`, async t => {
  t.mock.method(Math, 'random', () => 0.9)
  const target = { kind: 'photo-session' as const, id: 'first-desktop-practice' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const question = { prompt: '计算 $(x+4)^2$ 的展开式____。', questionType: 'fill_blank', responseMode: 'open', multiple: false,
    answer: 'x^2+8x+16', rubric: '使用完全平方公式。', blanks: [{ id: 'answer' }], options: [] }
  const freshTurn = { target: '平方公式', hintProvided: false, reply: '请独立作答。', reason: '开始练习', assessment: null, decision: 'ask', question }
  const invalidTurn = { ...freshTurn, question: { ...question, prompt: '图中用面积表示 $(x+3)^2$，展开式为____。', requiresDiagram: true } }
  const { common, requests } = brokenPhotoDialogue(f, body => {
    const regenerates = body.messages.at(-1).content.includes('丢弃上一份题稿，重新出一道题')
    return JSON.stringify(regenerates && retrySucceeds ? freshTurn : invalidTurn)
  })
  const command = { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'first-practice-1354' }
  const started = await common.learningAction(8, target, command)
  assert.equal(started.viewPhase, 'practice')
  assert.equal(started.canComplete, false)
  assert.equal(started.dialoguePending, undefined)
  if (retrySucceeds) {
    assert.equal(started.dialoguePractice?.rounds.length, 1, '首次点击应返回纠正后的一道可作答新题')
    const [round] = started.dialoguePractice!.rounds
    assert.equal(round.id, command.requestId)
    assert.equal(round.prompt, question.prompt)
    assert.equal(round.questionType, 'fill_blank')
    assert.deepEqual(round.responses, [])
    assert.doesNotMatch(started.messages.at(-1)!.content, /暂时没准备好/)
  } else {
    assert.equal(started.dialoguePractice?.rounds.length, 0)
    assert.match(started.messages.at(-1)!.content, /暂时没准备好/)
  }
  assert.equal(requests.length, 2)
  assert.equal(JSON.parse(requests[0].messages.at(-1).content).requiredQuestionFormat, 'fill_blank')
  assert.deepEqual(requests[1].messages.slice(0, -1), requests[0].messages)
  const repair = requests[1].messages.at(-1).content
  assert.match(repair, /本次校验原因码：question\.diagram\.required/)
  assert.doesNotMatch(repair, /图中用面积表示/)
  assert.deepEqual(await common.learningAction(8, target, command), started)
  assert.deepEqual(await common.coaching(8, target), started)
  assert.equal(requests.length, 2, '请求重放和刷新不再调用出题')
})

for (const collected of [false, true]) test(`拍题${collected ? '已收录' : '独立会话'}练习连续坏稿只修复一次，然后保存安全对话且释放等待，不伪造题卡和通过`, async () => {
  const target: CoachTarget = collected ? { kind: 'wrong-question', id: 7 } : { kind: 'photo-session', id: 'broken-photo' }, f = fixture(target, collected), broken = brokenPhotoDialogue(f)
  const command = { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'broken-start' }
  const snapshot = await broken.common.learningAction(8, target, command)
  assert.equal(broken.requests.length, 2)
  assert.match(broken.requests[1].messages.at(-1).content, /本次校验原因码：json.invalid/)
  assert.equal(snapshot.dialoguePending, undefined)
  assert.equal(snapshot.viewPhase, 'practice')
  assert.equal(snapshot.dialoguePractice?.rounds.length, 0)
  assert.equal(snapshot.canComplete, false)
  assert.match(snapshot.messages.at(-1)!.content, /继续和教练讨论.*换一道练习/)
  assert.doesNotMatch(JSON.stringify(snapshot), /broken dialogue|dialogue_invalid_payload|重新生成题卡/)
  assert.deepEqual(await broken.common.learningAction(8, target, command), snapshot)
  assert.equal(broken.requests.length, 2, '同请求重放不再调用模型或修复')
  assert.deepEqual(await broken.common.coaching(8, target), snapshot)
  let intent = ''
  f.ai.dialoguePracticeTurn = async (context: any) => { intent = context.intent; return { target: '平方公式', hintProvided: false, reply: '我们先讨论原题条件。', decision: 'explain', question: null, assessment: null } }
  const discussed = await f.common.learningAction(8, target, { action: 'dialogue_chat', message: '我想先讨论原题', version: snapshot.version, requestId: 'after-broken-chat' })
  assert.equal(intent, 'conversation')
  assert.equal(discussed.dialoguePending, undefined); assert.equal(discussed.canComplete, false)
})

for (const action of ['dialogue_adjust', 'dialogue_answer']) test(`拍题${action}修复仍失败保留当前题和原答，既不评估也不关闭题`, async () => {
  const target: CoachTarget = { kind: 'photo-session', id: action }, f = fixture(target)
  const before = await f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'valid-start' })
  const broken = brokenPhotoDialogue(f), message = action === 'dialogue_answer' ? '我自己的完整证明' : '换一道'
  const command = { action, message, questionId: before.dialoguePractice!.rounds[0].id, version: before.version, requestId: 'broken-next' }
  const after = await broken.common.learningAction(8, target, command)
  assert.equal(broken.requests.length, 2)
  assert.equal(after.dialoguePending, undefined); assert.equal(after.phase, before.phase); assert.equal(after.viewPhase, before.viewPhase)
  assert.deepEqual(after.dialoguePractice?.rounds, before.dialoguePractice?.rounds)
  assert.equal(after.canComplete, false); assert.equal(after.completion, undefined)
  assert.equal(after.messages.at(-2)!.content, message)
  if (action === 'dialogue_answer') assert.equal(after.dialoguePractice?.draftAnswer, message)
  assert.match(after.messages.at(-1)!.content, /继续和教练讨论.*换一道练习/)
  await assert.rejects(f.common.learningAction(8, target, { action: 'complete', message: '', version: after.version, requestId: 'must-not-complete' }), /先完成并答对/)
  await broken.common.learningAction(8, target, command); assert.equal(broken.requests.length, 2)
  f.ai.dialoguePracticeTurn = async (context: any) => {
    assert.equal(context.intent, 'replace_without_assessment')
    return { target: '平方公式', hintProvided: false, reply: '请独立作答。', decision: 'ask', assessment: null, question: { responseMode: 'open', prompt: '独立展开一道新题', answer: '内部答案', rubric: '内部评分规则' } }
  }
  const replaced = await f.common.learningAction(8, target, { action: 'dialogue_adjust', message: '换一道', version: after.version, requestId: 'safe-replacement' })
  assert.equal(replaced.dialoguePractice?.rounds.length, 2); assert.equal(replaced.canComplete, false)
  assert.equal(replaced.dialoguePractice?.rounds[0].responses.length, 0)
  assert.equal(replaced.dialoguePractice?.rounds[1].id, 'safe-replacement')
})

for (const [action, message] of [
  ['navigate', ''], ['dialogue_start', '请根据原题出一道变式题。'], ['dialogue_chat', '请继续练习。'],
  ['dialogue_chat', '给我一点提示'], ['dialogue_chat', '这一步是怎么来的？'], ['chat', '这个符号怎么读？'],
  ['dialogue_adjust', '换一道'], ['dialogue_adjust', '难一点'], ['dialogue_answer', '我认为中间项是两倍乘积'],
] as const) test(`拍题暂停待处理的${action}「${message}」只把真实作答保存为答案草稿`, async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'pause-photo-practice' }, f = fixture(target)
  const act = (command: object) => f.common.learningAction(8, target, command)
  const hasRound = ['dialogue_adjust', 'dialogue_answer', 'dialogue_chat', 'chat'].includes(action)
  const draft = '我先把平方展开'
  if (hasRound) {
    await act({ action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'initial-card' })
    await act({ action: 'dialogue_pause', message: draft, version: 1, requestId: 'save-draft' })
    const resumed = await act({ action: 'dialogue_resume', message: '', version: 2, requestId: 'resume-draft' })
    assert.equal(resumed.dialoguePractice?.draftAnswer, draft)
  }
  const before = await f.common.coaching(8, target)
  f.ai.dialoguePracticeTurn = async () => { throw new WrongQuestionAnalysisUnavailableError('请求未确认', 'upstream_http', 503) }
  const request = { action, message, version: before.version, requestId: 'pending-command',
    ...(action === 'navigate' ? { viewPhase: 'practice' } : {}), ...(action === 'dialogue_answer' ? { questionId: 'initial-card' } : {}) }
  await assert.rejects(act(request), /请求未确认/)
  const waiting = await f.common.coaching(8, target)
  assert.equal(waiting.dialoguePending?.requestId, request.requestId)
  const pause = { action: 'dialogue_pause', message: '', version: waiting.version, requestId: 'pause-command', expectedPendingRequestId: request.requestId }
  for (const expectedPendingRequestId of [null, 'other-command']) {
    await assert.rejects(act({ ...pause, expectedPendingRequestId }), /学习进度已更新/)
    assert.deepEqual(await f.common.coaching(8, target), waiting)
  }
  const paused = await act(pause)
  assert.equal(paused.dialoguePending, undefined)
  assert.equal(paused.dialoguePractice?.status, 'paused')
  assert.equal(paused.dialoguePractice?.draftAnswer, action === 'dialogue_answer' ? message : before.dialoguePractice?.draftAnswer)
  assert.equal(paused.messages.at(-1)?.content.includes('尚未评估'), action === 'dialogue_answer')
  assert.deepEqual(await act(request), paused)
  assert.deepEqual(await act(pause), paused)
  await assert.rejects(act({ ...pause, expectedPendingRequestId: null }), /请求内容已变化/)
  await assert.rejects(act({ ...pause, expectedPendingRequestId: undefined }), /请求内容已变化/)
  const resumed = await act({ action: 'dialogue_resume', message: '', version: paused.version, requestId: 'resume-command' })
  assert.deepEqual(resumed.dialoguePractice?.rounds, before.dialoguePractice?.rounds || [])
  assert.equal(resumed.dialoguePractice?.draftAnswer, paused.dialoguePractice?.draftAnswer)
  assert.deepEqual(await f.common.coaching(8, target), resumed)
})

for (const status of [503, 403]) test(`拍题模型网络或权限失败${status}不能伪装成已完成的安全回复，原等待请求保留`, async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'network-error' }, f = fixture(target)
  f.ai.dialoguePracticeTurn = async () => { throw new WrongQuestionAnalysisUnavailableError('请求未确认', 'upstream_http', status) }
  await assert.rejects(f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'network-start' }), /请求未确认/)
  const snapshot = await f.common.coaching(8, target)
  assert.equal(snapshot.dialoguePending?.requestId, 'network-start')
  assert.equal(snapshot.canComplete, false); assert.equal(snapshot.dialoguePractice, undefined)
})

test('拍题请求取消后不保存安全回退回复或假评估', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'cancelled-dialogue' }, f = fixture(target), controller = new AbortController()
  f.ai.dialoguePracticeTurn = async () => { controller.abort(); throw new WrongQuestionAnalysisUnavailableError('协议失败', 'dialogue_invalid_payload') }
  await assert.rejects(f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'cancelled-start' }, { signal: controller.signal, onDelta: () => undefined }))
  const snapshot = await f.common.coaching(8, target)
  assert.equal(snapshot.dialoguePending?.requestId, 'cancelled-start')
  assert.equal(snapshot.messages.length, 1); assert.equal(snapshot.canComplete, false)
})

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

test('拍题答错后“好了”仍能继续练习，显式答对后才可完成并回读', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'practice-acknowledgement' }, f = fixture(target)
  const question = (prompt: string) => ({ prompt, answer: 'A', rubric: '展开验证', responseMode: 'choice', questionType: 'single_choice', options: [{ label: 'A', content: '8' }, { label: 'B', content: '6' }] })
  f.ai.dialoguePracticeTurn = async (input: any) => {
    f.calls.push(input)
    const base = { target: '平方公式', hintProvided: false, reply: '请选择。', decision: 'ask', reason: '变式练习', assessment: null }
    if (input.intent === 'conversation') return { ...base, decision: 'explain', reply: '好的，练习先到这里。', question: null }
    if (input.intent === 'submit_answer') return { ...base, decision: 'explain', question: null, assessment: { verdict: input.message === 'A' ? 'correct' : 'incorrect', quote: input.message, feedback: '作答反馈' } }
    return { ...base, question: input.practice.rounds.length ? question('计算 3+5 的结果。')
      : { prompt: '计算 2+3 的结果。', answer: '5', rubric: '相加得到5', responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'blank-1' }] } }
  }
  let snapshot = await f.common.coaching(8, target)
  const act = async (action: string, message = '', extra = {}) => snapshot = await f.common.learningAction(8, target, { action, message, version: snapshot.version, requestId: `practice-flow-${snapshot.version}`, ...extra })
  await act('navigate', '', { viewPhase: 'practice' })
  assert.equal(snapshot.dialoguePractice!.rounds[0].questionType, 'fill_blank')
  await act('dialogue_answer', JSON.stringify({ answers: [{ id: 'blank-1', value: '0' }] }), { questionId: snapshot.dialoguePractice!.rounds[0].id })
  assert.equal(snapshot.dialoguePractice!.rounds[0].responses[0].verdict, 'incorrect')
  const rounds = snapshot.dialoguePractice!.rounds
  await assert.rejects(act('complete'), /先完成并答对/)

  const command = { action: 'dialogue_chat', message: '好了', version: snapshot.version, requestId: 'practice-ack' }
  const callsBeforeAck = f.calls.length
  snapshot = await f.common.learningAction(8, target, command)
  assert.match(snapshot.messages.at(-1)!.content, /继续练习/)
  assert.doesNotMatch(snapshot.messages.at(-1)!.content, /先到这里/)
  assert.equal(f.calls.length, callsBeforeAck, '纯确认不需要模型决定下一步')
  assert.deepEqual(snapshot.dialoguePractice!.rounds, rounds)
  assert.equal(snapshot.dialoguePractice?.canContinue, true)
  assert.equal(snapshot.dialoguePending, undefined)
  assert.equal(snapshot.canComplete, false)
  assert.deepEqual(await f.common.learningAction(8, target, command), snapshot)

  await act('dialogue_chat', '请继续练习。')
  const next = snapshot.dialoguePractice!.rounds.at(-1)!
  assert.notEqual(next.id, rounds[0].id)
  assert.equal(next.questionType, 'single_choice')
  assert.equal(next.closed, false)
  await act('dialogue_chat', '好了！')
  assert.match(snapshot.messages.at(-1)!.content, /提交答案/)
  assert.equal(snapshot.dialoguePractice!.rounds.at(-1)!.closed, false)
  await act('dialogue_answer', 'A', { questionId: next.id })
  await act('dialogue_chat', '好了')
  assert.match(snapshot.messages.at(-1)!.content, /完成本题/)
  assert.equal(snapshot.canComplete, true)
  await act('complete')
  assert.ok(snapshot.completion?.completedAt)
  assert.deepEqual((await f.common.coaching(8, target)).completion, snapshot.completion)
})

test('电脑版两道集合变式直接判分，保持换题、完成和原作答记录', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'desktop-set-fast-grade' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const stems = [
    '已知集合 A={1,a,a²}，B={1,2a−1,a+1}，且 A=B。求实数 a 的值。',
    '已知集合 $A=\\{1,2,a\\}$，$B=\\{1,a^{2},a+2\\}$，且 $A=B$。求实数 $a$ 的值。',
  ]
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => { throw new Error('集合判分不能请求模型') } } } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  const grade = coach.dialoguePracticeTurn.bind(coach)
  coach.dialoguePracticeTurn = async (input, official) => {
    if (input.intent === 'submit_answer') return grade(input, official)
    assert.ok(['start_practice', 'replace_without_assessment'].includes(String(input.intent)))
    return { target: '集合相等', hintProvided: false, reply: '请作答。', decision: 'ask', reason: '集合相等', assessment: null,
      question: { prompt: stems[input.practice.rounds.length], answer: '故意错误的参考答案', rubric: '不可信草稿', responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'answer' }], requireReason: false } }
  }
  const common = new QuestionCoachingService(f.store, coach)
  let state = await common.coaching(8, target)
  let number = 0
  const act = async (action: string, message = '', extra = {}) => state = await common.learningAction(8, target, {
    action, message, version: state.version, requestId: 'set-fast-' + (++number), ...extra,
  })
  await act('navigate', '', { viewPhase: 'practice' })
  assert.equal(state.desktopPhotoSolve, true)
  const submit = (answer: string) => act('dialogue_answer', JSON.stringify({ answers: [{ id: 'answer', value: answer }] }),
    { questionId: state.dialoguePractice!.rounds.at(-1)!.id })
  await submit('0')
  assert.equal(state.dialoguePractice!.rounds[0].responses[0].verdict, 'incorrect')
  assert.match(state.messages.at(-1)!.content, /再练一道/)
  assert.equal(state.canComplete, false)
  await act('dialogue_adjust', '换一道')
  assert.equal(state.dialoguePractice!.rounds[1].prompt, stems[1])
  await submit('0')
  assert.equal(state.dialoguePractice!.rounds[1].responses[0].verdict, 'correct')
  assert.equal(state.canComplete, true)
  await act('complete')
  const reopened = await common.coaching(8, target)
  assert.ok(reopened.completion?.completedAt)
  assert.deepEqual(reopened.dialoguePractice?.rounds, state.dialoguePractice?.rounds)
  const noSolution = await grade({ intent: 'submit_answer', desktopPhotoSolve: true, message: '无解',
    practice: { status: 'active', target: '集合相等', rounds: [{ id: 'no-solution', question: { prompt: stems[0], answer: '0', rubric: '', questionType: 'fill_blank', responseMode: 'open' }, hinted: false, closed: false, responses: [] }] } }, true)
  assert.equal(noSolution.assessment?.verdict, 'correct')
})

test('电脑版已判错题的补交待核对时仍可继续，完成后原题关闭且不能再提交', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'desktop-correction-no-post-completion' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async (input: any) => {
    const base = { target: '计算', hintProvided: false, reply: '请作答。', reason: '核对计算' }
    if (input.intent === 'submit_answer') {
      const verdict = input.message === '5' ? 'correct' : input.message === '9' ? 'incorrect' : 'unclear'
      return { ...base, decision: 'explain', question: null, assessment: { verdict, quote: input.message, feedback: '已核对。' } }
    }
    return { ...base, decision: 'ask', assessment: null, question: { responseMode: 'open',
      prompt: input.intent === 'start_practice' ? '计算 2+3。' : '用分数表示六个苹果中的两个。',
      answer: input.intent === 'start_practice' ? '5' : '1/3', rubric: '按题意核对' } }
  }
  let state = await f.common.coaching(8, target)
  let command = 0
  const act = async (action: string, message = '', extra = {}) => state = await f.common.learningAction(8, target, {
    action, message, version: state.version, requestId: 'completed-correction-' + (++command), ...extra,
  })
  await act('navigate', '', { viewPhase: 'practice' })
  await act('dialogue_answer', '5', { questionId: state.dialoguePractice!.rounds[0].id })
  await act('dialogue_adjust', '换一道')
  const questionId = state.dialoguePractice!.rounds[1].id
  await act('dialogue_answer', '9', { questionId })
  await act('dialogue_answer', '还需计算', { questionId })
  assert.equal(state.dialoguePractice!.rounds[1].closed, false)
  assert.deepEqual(state.dialoguePractice!.rounds[1].responses.map(receipt => receipt.verdict), ['incorrect', 'unclear'])
  assert.match(state.messages.at(-1)!.content, /补充答案后重新提交/)
  await act('complete')
  assert.ok(state.completion?.completedAt)
  assert.equal(state.dialoguePractice!.rounds[1].closed, true)
  await assert.rejects(act('dialogue_answer', '1/3', { questionId }), /题目已变化/)
})

test('电脑版集合变式独立判分，无法判定时提示可换题且不计通过', async t => {
  t.mock.method(Math, 'random', () => 0.9)
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const target: CoachTarget = { kind: 'photo-session', id: 'desktop-set-variant' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async () => ({
    target: '集合相等', hintProvided: false, reply: '请作答。', decision: 'ask', reason: '集合相等',
    question: { prompt: '已知集合 A={a,1,a²}，B={1,2a−1,a+1}，且 A=B。求实数 a 的值。', answer: '旧答案', rubric: '旧评分规则', responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'blank-1' }], requireReason: false }, assessment: null,
  })
  const started = await f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'set-start' })
  const answer = JSON.stringify({ answers: [{ id: 'blank-1', value: '无解' }] })
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-set-variant') }
  let verifiedAnswers: string[] | null = null, judgeCalls = 0
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages, thinking } = JSON.parse(String(init?.body))
      assert.equal(thinking?.type, 'enabled')
      const bound = JSON.parse(messages.at(-1).content)
      assert.match(bound.currentQuestion.stem, /2a−1/)
      assert.equal(bound.studentAnswer, answer)
      assert.doesNotMatch(JSON.stringify(messages), /旧答案|旧评分规则/)
      judgeCalls++
      const feedback = '由 a∈B 只能得 a=1，代回两集合不等，所以无解。'
      return Response.json({ choices: [{ message: { content: JSON.stringify({ target: '集合相等', hintProvided: false, reply: feedback, decision: 'explain', reason: feedback, question: null, verifiedAnswers, explanation: feedback, assessment: { verdict: verifiedAnswers ? 'incorrect' : 'unclear', quote: '无解', feedback } }) } }] })
    })
  const common = new QuestionCoachingService(f.store, coach)
  const act = (version: number, requestId: string) => common.learningAction(8, target, { action: 'dialogue_answer', message: answer, questionId: started.dialoguePractice!.rounds[0].id, version, requestId })
  const unclear = await act(started.version, 'set-unclear')
  assert.equal(unclear.dialoguePractice!.rounds[0].responses[0].verdict, 'unclear')
  assert.equal(unclear.dialoguePractice!.rounds[0].closed, false)
  assert.match(unclear.messages.at(-1)!.content, /再练一道/)
  assert.equal(unclear.canComplete, false)
  await assert.rejects(common.learningAction(8, target, { action: 'complete', message: '', version: unclear.version, requestId: 'set-too-early' }), /先完成并答对/)
  verifiedAnswers = ['∅']
  const passed = await act(unclear.version, 'set-correct')
  assert.equal(passed.dialoguePractice!.rounds[0].responses[1].answer, answer)
  assert.equal(passed.dialoguePractice!.rounds[0].responses[1].verdict, 'correct')
  assert.equal(passed.canComplete, true)
  const completed = await common.learningAction(8, target, { action: 'complete', message: '', version: passed.version, requestId: 'set-complete' })
  assert.ok(completed.completion?.completedAt)
  assert.deepEqual((await common.coaching(8, target)).completion, completed.completion)
  assert.equal(judgeCalls, 2)
})

test('同一待处理题卡作答重发只调用一次模型判分', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'same-inflight-answer' }, f = fixture(target)
  let snapshot = await f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'start-practice' })
  let entered!: () => void, release!: () => void, evaluations = 0
  const started = new Promise<void>(resolve => { entered = resolve })
  const unblock = new Promise<void>(resolve => { release = resolve })
  f.ai.dialoguePracticeTurn = async (input: any) => {
    evaluations++; entered(); await unblock
    return { target: '平方公式', hintProvided: false, reply: '核对完成。', decision: 'explain', reason: '', question: null,
      assessment: { verdict: 'correct', quote: input.message, feedback: '正确。' } }
  }
  const command = { action: 'dialogue_answer', message: '我的独立解释', questionId: snapshot.dialoguePractice!.rounds[0].id, version: snapshot.version, requestId: 'same-inflight-answer' }
  const first = f.common.learningAction(8, target, command)
  await started
  const replay = f.common.learningAction(8, target, command)
  await Promise.resolve()
  assert.equal(evaluations, 1, 'pending receipt exists before the evaluator runs, so an exact retry joins it')
  release()
  const [firstSnapshot, replaySnapshot] = await Promise.all([first, replay])
  assert.equal(evaluations, 1)
  assert.equal(firstSnapshot.canComplete, true)
  assert.equal(replaySnapshot.canComplete, true)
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

test('#1456 picture interpretation, explanation and review omit private keys and keep the learner context', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'private-practice-model-context' }, f = fixture(target)
  const loaded = await f.store.load(8, target)
  const publicQuestion = { prompt: '哪个等式成立？', responseMode: 'choice' as const, questionType: 'single_choice' as const,
    options: [{ label: 'A', content: '1+1=2' }, { label: 'B', content: '1+1=3' }], multiple: false }
  const proof = { answer: 'A', fingerprint: 'PRIVATE_VERIFIED_FINGERPRINT', verifiedAt: '2026-01-01T00:00:00.000Z', explanation: 'PRIVATE_VERIFIED_EXPLANATION' }
  const oldProof = { fingerprint: 'PRIVATE_LEGACY_FINGERPRINT', explanation: 'PRIVATE_LEGACY_EXPLANATION' }
  const diagram = { type: 'geometry' as const, points: [{ id: 'A', label: 'A', x: 0, y: 0 }], segments: [] }
  const response = { requestId: 'saved-image-practice-answer', answer: 'B', quote: 'B', verdict: 'incorrect' as const, feedback: '请核对等式。', independent: true }
  const seeded: ReturnType<typeof newCoaching> = { ...newCoaching(), phase: 'practice', viewPhase: 'practice', reflection: '先计算再核对。',
    messages: [{ role: 'user', content: '我之前选了 B。' }, { role: 'assistant', content: response.feedback }],
    dialoguePractice: { status: 'active', target: '核对等式', rounds: [
      { id: 'geometry-practice', question: { prompt: '请核对几何条件。', responseMode: 'open', answer: 'PRIVATE_CREATOR_ANSWER', rubric: 'PRIVATE_CREATOR_RUBRIC', diagram }, hinted: false, closed: true, responses: [] },
      { id: 'active-practice', question: { ...publicQuestion, answer: 'A', rubric: 'PRIVATE_CREATOR_RUBRIC', independentChoiceCheck: oldProof, verifiedObjectiveAnswer: proof }, hinted: false, closed: false, responses: [response] },
    ] } }
  await f.store.compareAndSwap(8, target, loaded.coachingState, seeded)
  f.store.saveImageAndState = async (userId, id, image, expected, next) => {
    assert.equal(image.mimeType, 'image/png')
    return f.store.compareAndSwap(userId, id, expected, next)
  }
  const imageInputs: any[] = []
  f.ai.readCoachingImage = async (_image: unknown, context: unknown, officialOnly: boolean) => {
    assert.equal(officialOnly, true)
    imageInputs.push(context)
    return { transcription: '图片上的作答步骤。', reply: '请确认图片转录。' }
  }
  const privateContext = /verifiedObjectiveAnswer|independentChoiceCheck|verifiedAt|fingerprint|PRIVATE_CREATOR|PRIVATE_VERIFIED|PRIVATE_LEGACY/
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=', 'base64')
  let snapshot = await f.common.coachingImage(8, target, { path: '', mimetype: 'image/png', buffer: png },
    { version: '0', requestId: 'private-practice-image', message: '结合我的实际步骤。' })
  assert.equal(imageInputs.length, 1)
  assert.doesNotMatch(JSON.stringify(imageInputs[0]), privateContext)
  assert.deepEqual(JSON.parse(JSON.stringify(imageInputs[0].current)), publicQuestion)
  assert.deepEqual(imageInputs[0].messages, seeded.messages)
  assert.equal(imageInputs[0].message, '结合我的实际步骤。')
  for (const stage of ['explain', 'review']) {
    snapshot = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: stage, message: '',
      version: snapshot.version, requestId: `private-practice-${stage}` })
    const request = f.calls.at(-1)
    assert.equal(request.mode, stage)
    assert.doesNotMatch(JSON.stringify(request), privateContext)
    const modelEvent = JSON.parse(request.messages.at(-1).content)
    assert.equal(modelEvent.event, 'stage_entered')
    assert.equal(modelEvent.reflection, seeded.reflection)
    assert.deepEqual(modelEvent.practice.rounds[0].question.diagram, diagram)
    assert.deepEqual(modelEvent.practice.rounds[1].question, publicQuestion)
    assert.deepEqual(modelEvent.practice.rounds[1].responses, [response])
  }
  assert.equal(f.calls.length, 2)
  const saved = (await f.store.load(8, target)).coachingState as ReturnType<typeof newCoaching>
  assert.deepEqual(saved.dialoguePractice!.rounds[1].question.verifiedObjectiveAnswer, proof)
  assert.deepEqual(saved.dialoguePractice!.rounds[1].question.independentChoiceCheck, oldProof)
})

for (const target of [{ kind: 'photo-session', id: 'legacy-reason-field' }, { kind: 'wrong-question', id: 7 }] as const) {
  test(`#1456 ${target.kind} honors an explicit reason requirement when the saved objective flag is stale`, async () => {
    const f = fixture(target)
    const isPhoto = target.kind === 'photo-session'
    const options = isPhoto ? [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }]
      : [{ label: 'A', content: '1+1=3' }, { label: 'B', content: '1+1=2' }]
    const correct = isPhoto ? '正确' : 'B', creatorDraft = isPhoto ? '错误' : 'A'
    const prompt = isPhoto ? '判断：1+1=2，并说明理由。' : '选择成立的等式，并说明理由。'
    const question = { prompt, responseMode: isPhoto ? 'judgment' as const : 'choice' as const, options, answer: creatorDraft, rubric: 'PRIVATE_CREATOR_RUBRIC',
      ...(isPhoto ? { questionType: 'true_false' as const, requireReason: false } : {}) }
    const proof = objectivePracticeVerification(question, isPhoto ? 'true_false' : 'single_choice', creatorDraft)
    const initial = (await f.store.load(8, target)).coachingState
    const seeded: ReturnType<typeof newCoaching> = { ...newCoaching(), viewPhase: 'practice', dialoguePractice: { status: 'active', target: '解释等式', rounds: [
      { id: 'legacy-reason-objective', question: { ...question, verifiedObjectiveAnswer: proof }, hinted: false, closed: false, responses: [] },
    ] } }
    await f.store.compareAndSwap(8, target, initial, seeded)
    const originalReason = '一加一等于二。'
    const message = JSON.stringify({ answers: [{ id: 'answer', value: correct }], reason: originalReason })
    const model = brokenPhotoDialogue(f, request => {
      const input = JSON.parse(request.messages.at(-1).content)
      assert.match(request.messages[0].content, /独立判分，只使用 currentQuestion/)
      assert.equal(input.currentQuestion.stem, prompt)
      assert.equal(input.currentQuestion.requireReason, true)
      assert.equal(input.studentAnswer, message)
      assert.doesNotMatch(JSON.stringify(request), /PRIVATE_CREATOR_RUBRIC|verifiedObjectiveAnswer/)
      return JSON.stringify({ target: '解释等式', hintProvided: false, reply: '理由成立。', decision: 'explain', reason: originalReason, question: null,
        verifiedAnswers: [correct], explanation: originalReason, assessment: { verdict: 'correct', quote: originalReason, feedback: '理由成立。' } })
    })
    const current = await model.common.coaching(8, target)
    assert.equal(current.dialoguePractice!.rounds[0].requireReason, true)
    const command = { action: 'dialogue_answer', questionId: 'legacy-reason-objective', message: correct, version: current.version, requestId: 'legacy-reason-answer' }
    await assert.rejects(model.common.learningAction(8, target, command), /请填写完整答案和理由/)
    assert.equal(model.requests.length, 0)
    assert.deepEqual((await f.store.load(8, target)).coachingState, seeded)
    const compound = { ...command, message }
    const submitted = await model.common.learningAction(8, target, compound)
    assert.deepEqual(submitted.dialoguePractice!.rounds[0].responses[0], { answer: message, verdict: 'correct', feedback: '理由成立。', requestId: command.requestId })
    assert.deepEqual(await model.common.learningAction(8, target, compound), submitted)
    assert.equal(model.requests.length, 1)
  })
}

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

test('#1332 桌面第 23 题用原题带符号偏差为三个小问提供一致的讲解', async () => {
  const target = { kind: 'photo-session' as const, id: 'mileage-learning-map' }
  const f = fixture(target, true)
  const load = f.store.load
  let enriched = false, historical = false
  f.store.load = async (...args) => {
    const row = await load(...args)
    const coachingState = historical ? { ...row.coachingState!, historicalVersion: true } : row.coachingState
    return { ...row, coachingState, desktopPhotoSolve: true, userAnswer: '第三问：以绝对值合计 122 千米', correctAnswer: enriched ? '33.60 元' : '',
      question: { ...row.question, title: photoMileageStem, analysis: enriched ? '已补参考解析' : '' } }
  }
  const recognized = await f.store.load(8, target)
  const previous = { ...recognized.coachingState!, learningMapContext: JSON.stringify(['', '']),
    learningMap: { content: incorrectPhotoMileageMap, recordedAt: '2026-11-29T01:00:00.000Z' } }
  await f.store.compareAndSwap(8, target, recognized.coachingState, previous)
  historical = true
  assert.equal((await f.common.coaching(8, target)).learningMap?.content, incorrectPhotoMileageMap)
  historical = false
  f.ai.learningMap = async () => assert.fail('可核对的表格使用题设计算')
  f.ai.learningMapStream = async function* () { yield { type: 'completed', content: incorrectPhotoMileageMap } }
  const events: string[] = []
  for await (const event of f.common.prepareLearningMapStream(8, target)) events.push(event.type)
  assert.deepEqual(events, ['completed'])
  const state = (await f.store.load(8, target)).coachingState!
  assert.match(state.learningMap!.content, /49/)
  assert.match(state.learningMap!.content, /400/)
  assert.match(state.learningMap!.content, /33\.60/)
  assert.doesNotMatch(state.learningMap!.content, /10\.25/)
  assert.equal(state.learningMapHistory?.[0].content, incorrectPhotoMileageMap)
  const readback = await f.common.coaching(8, target)
  assert.equal(readback.learningMap?.content, state.learningMap?.content)
  assert.equal((await f.common.prepareLearningMap(8, target)).version, state.version)
  enriched = true
  assert.equal((await f.common.coaching(8, target)).learningMap?.recordedAt, readback.learningMap?.recordedAt)
})

test('拍题学习地图按学生身份读取原题图并传给视觉识别', async () => {
  const target: CoachTarget = { kind: 'photo-session', id: 'session-figure' }, f = fixture(target, true)
  const image = { mimeType: 'image/png', data: Buffer.from('figure-evidence') }
  let reads = 0
  f.store.readSourceImage = async (userId, requested) => { assert.equal(userId, 8); assert.deepEqual(requested, target); reads++; return image }
  f.ai.learningMapStream = async function* (_reference: unknown, official: boolean, _signal: unknown, _observation: unknown, received: unknown) {
    assert.equal(official, true); assert.deepEqual(received, image)
    yield { type: 'completed', content: '依据原图讲解。' }
  }
  for await (const _event of f.common.prepareLearningMapStream(8, target)) void _event
  assert.equal(reads, 1)
  assert.equal((await f.common.coaching(8, target)).learningMap?.content, '依据原图讲解。')
})

test('只给错题本目标的学习地图和追问延长网关等待，拍题会话沿用原预算', async () => {
  const targets: CoachTarget[] = [{ kind: 'photo-session', id: 'session-1' }, { kind: 'wrong-question', id: 7 }]
  for (const target of targets) {
    const { store } = fixture(target, true)
    const requests: Array<{ official: boolean; timing: unknown }> = []
    const model = { modelCode: 'synthetic', provider: 'deepseek' }
    const ai: any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
    Object.assign(ai, {
      prisma: { $executeRaw: async () => 1 }, logger: { log() {} },
      uploadedCoachModels: async () => [model], uploadedCoachVisionModels: async () => [model], assertPhotoStudyOfficialDestination() {},
      async *streamLearningMapContent(_model: unknown, _messages: unknown, _maxTokens: number, _signal: unknown, official: boolean, timing: unknown) {
        requests.push({ official, timing })
        yield '已知长为8厘米，宽为5厘米，所以周长是26厘米。'
      },
    })
    const common = new QuestionCoachingService(store, ai)
    for await (const event of common.prepareLearningMapStream(8, target)) void event
    const state = await common.coaching(8, target)
    await common.learningAction(8, target, { action: 'chat', message: '为什么是26厘米？', version: state.version, requestId: 'timing-guide-001' },
      { signal: new AbortController().signal, onDelta() {} })
    const timing = target.kind === 'wrong-question' ? 'wrong-question-guidance' : undefined
    assert.deepEqual(requests, [{ official: true, timing }, { official: true, timing }], target.kind)
  }
})

test('每条拍题教学模型入口拒绝非官方地址；教练网关不改变已核验拍题快照', async () => {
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
  for (const gatewayAlias of [null, 'coach-alias']) {
    model.apiEndpoint = 'https://unapproved.example/chat/completions'
    route = gatewayAlias
    for (const method of methods) await assert.rejects(method(), /官方接口/)
  }
  assert.equal(urls.length, 2); assert.equal(llmCalls, 0); assert.equal(gatewayCalls, 0)
  model.apiEndpoint = destination; route = 'coach-alias'
  assert.equal((await service.discussLearning(discussion, true)).reply, '请解释这个关系。')
  assert.deepEqual(urls, [destination, destination, destination]); assert.equal(gatewayCalls, 0); assert.equal(llmCalls, 0)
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

for (const collected of [false,true]) for (const repairSucceeds of [false,true]) test(`拍题换题缺少新题沿用一次repair (${collected?'已收录':'独立会话'},${repairSucceeds?'修复成功':'安全回退'})`,async t=>{
  t.mock.method(Math,'random',()=>0.9)
  const target:CoachTarget=collected?{kind:'wrong-question',id:7}:{kind:'photo-session',id:'missing-replacement'},f=fixture(target,collected)
  const before=await f.common.learningAction(8,target,{action:'navigate',message:'',viewPhase:'practice',version:0,requestId:'replacement-before'})
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const requests:any[]=[]
  const missing={hintProvided:false,target:'平方公式',reply:'这里先说明概念。',decision:'explain',reason:'继续练习',question:null,assessment:null}
  const repaired={...missing,reply:'请作答。',decision:'ask',question:{responseMode:'open',questionType:'fill_blank',prompt:'计算 $3+5=$（ ）。',answer:'8',rubric:'相加得到8',options:[],multiple:false,blanks:[{id:'blank-1',label:'答案'}],requireReason:false}}
  const model={id:9,provider:'deepseek',modelCode:'deepseek-flash',apiEndpoint:'https://api.deepseek.com/v1/chat/completions',isActive:1,allowStudentSelect:1,connectionStatus:1,encryptedApiKey:encrypt('synthetic-missing-replacement')}
  const coach=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[model]},$executeRaw:async()=>1} as any,
    {get:()=>new DeepSeekAdapter()} as any,{} as any,ChatGatewayRouting.disabled(),async(_url,init)=>{
      requests.push(JSON.parse(init!.body as string))
      return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(repairSucceeds&&requests.length===2?repaired:missing)}}]}),{status:200})
    })
  const common=new QuestionCoachingService(f.store,coach)
  const command={action:'dialogue_adjust',message:'换一道',version:before.version,requestId:'replacement-missing'}
  const after=await common.learningAction(8,target,command)
  assert.equal(requests.length,2,'合法JSON但缺新题仍须使用且仅使用一次协议修复')
  assert.match(requests[1].messages.at(-1).content,/replace_without_assessment\.question_required/)
  assert.equal(after.dialoguePending,undefined);assert.equal(after.canComplete,false)
  assert.equal(after.dialoguePractice?.progress.assessed,0)
  if(repairSucceeds){
    assert.equal(after.dialoguePractice?.rounds.length,2);assert.equal(after.dialoguePractice?.rounds[0].closed,true)
    assert.equal(after.dialoguePractice?.rounds[1].questionType,'fill_blank');assert.equal(after.dialoguePractice?.rounds[1].responses.length,0)
  }else{
    assert.deepEqual(after.dialoguePractice?.rounds,before.dialoguePractice?.rounds)
    assert.match(after.messages.at(-1)!.content,/继续和教练讨论.*换一道练习/)
  }
  assert.deepEqual(await common.learningAction(8,target,command),after);assert.equal(requests.length,2,'重放不追加模型调用')
})

const liveRadicalDomainStem = String.raw`已知函数 $y=\dfrac{1}{\sqrt{ax^2-2ax+1}}$ 的定义域为 $\mathbb R$，则实数 $a$ 的取值范围是______（用区间表示）。`
const liveRadicalConditionStem = String.raw`“$0\le a<1$”是“函数 $y=\dfrac{1}{\sqrt{ax^2-2ax+1}}$ 的定义域为 $\mathbb R$”的（　）条件`
const liveRadicalConditionOptions = [
  { label: 'A', content: '充分不必要' },
  { label: 'B', content: '必要不充分' },
  { label: 'C', content: '充分必要' },
  { label: 'D', content: '既不充分也不必要' },
]

const liveSetCardinalityStem = String.raw`已知集合 $A=\{1,a,a^2\}$，$B=\{1,2a-1,a+1\}$，且 $A=B$。若 $a$ 的所有可能取值组成集合 $S$，则 $S$ 中元素的个数为（　　）`
const liveSetCardinalityOptions = [
  { label: 'A', content: '$0$' }, { label: 'B', content: '$1$' },
  { label: 'C', content: '$2$' }, { label: 'D', content: '$3$' },
]
const liveRotationStem = String.raw`在平面直角坐标系中，点 $P(2,-1)$，点 $M(1,3)$。将点 $P$ 绕点 $M$ 逆时针旋转 $90^\circ$ 得到点 $P'$，则点 $P'$ 的坐标是（　　）`
const liveRotationOptions = [
  { label: 'A', content: '$(4,1)$' }, { label: 'B', content: '$(5,4)$' },
  { label: 'C', content: '$(-3,2)$' }, { label: 'D', content: '$(3,-2)$' },
]

const compactRotationStem = String.raw`点 $P(2,-1)$ 绕点 $M(1,3)$ 逆时针旋转 $90^\circ$ 后得到点 $P'$，则 $P'$ 的坐标是（　）`
const compactRotationOptions = [
  { label: 'A', content: '$(-3,4)$' }, { label: 'B', content: '$(5,4)$' },
  { label: 'C', content: '$(5,2)$' }, { label: 'D', content: '$(-3,2)$' },
]

for (const scenario of [
  { name: '1227-radical-domain-first-answer', type: 'fill_blank', stem: liveRadicalDomainStem,
    key: '错误草稿', submitted: '[0,1)', verified: ['[0,1)'], verdict: 'correct', feedback: '独立判分回包字段不合法。',
    invalidProvider: true, solvedLocally: true },
  { name: '1227-desktop-radical-domain-first-answer', type: 'fill_blank', stem: liveRadicalDomainStem,
    key: '错误草稿', submitted: '[0,1)', verified: ['[0,1)'], verdict: 'correct', feedback: '独立判分回包字段不合法。',
    invalidProvider: true, solvedLocally: true, desktopPhotoSolve: true },
  { name: '1227-radical-domain-signed-zero', type: 'fill_blank', stem: liveRadicalDomainStem,
    key: '错误草稿', submitted: '[-0.0,1)', verified: ['[0,1)'], verdict: 'correct', feedback: '负零与零相等。',
    invalidProvider: true, solvedLocally: true },
  { name: '1227-radical-domain-excludes-upper-bound', type: 'fill_blank', stem: liveRadicalDomainStem,
    key: '错误草稿', submitted: '[0,1]', verified: ['[0,1)'], verdict: 'incorrect', feedback: '上界 1 不可取。',
    expected: 'incorrect', solvedLocally: true },
  { name: '1227-radical-domain-other-entry', type: 'fill_blank', stem: liveRadicalDomainStem,
    key: '错误草稿', submitted: '[0,1)', verified: ['[0,1)'], verdict: 'correct', feedback: '沿用模型独立判分。' },
  { name: '1227-radical-domain-different-domain', type: 'fill_blank', stem: liveRadicalDomainStem.replace(String.raw`的定义域为 $\mathbb R$`, '在 $[0,1]$ 上有定义'),
    key: '错误草稿', submitted: '(-∞,1)', verified: ['(-∞,1)'], verdict: 'correct', feedback: '只要求在指定定义域上分母为正。' },
  { name: '1227-radical-condition-first-answer', type: 'single_choice', stem: liveRadicalConditionStem,
    options: liveRadicalConditionOptions, key: 'A', submitted: 'C', verified: ['B'], verdict: 'incorrect',
    feedback: '本次选项不正确。', modelExplanation: '定义域为 R 的充要条件是 0≤a<1，故应选 C。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /1-a.*充分必要条件/ },
  { name: '1227-radical-condition-renamed-parameter', type: 'single_choice',
    stem: String.raw`“$0\le m\le 2$”是“函数 $y=\dfrac{1}{\sqrt{mx^{2}-2mx+2}}$ 的定义域为 $\mathbb{R}$”的（　　）条件`,
    options: liveRadicalConditionOptions, key: 'D', submitted: 'B', verified: ['D'], verdict: 'incorrect',
    feedback: '本次选项不正确。', modelExplanation: '模型误以为 m 为负仍有定义，故选 D。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /2-m.*必要不充分条件/ },
  { name: '1227-radical-condition-mismatched-parameter', type: 'single_choice',
    stem: liveRadicalConditionStem.replace('a<1', 'm<1'),
    options: liveRadicalConditionOptions, key: 'D', submitted: 'D', verified: ['D'], verdict: 'correct',
    feedback: '两个参数互相独立。' },
  { name: '1227-radical-condition-closed-upper-bound', type: 'single_choice',
    stem: liveRadicalConditionStem.replace('a<1', String.raw`a\le 1`), options: liveRadicalConditionOptions,
    key: 'C', submitted: 'C', verified: ['C'], verdict: 'correct', feedback: '闭区间条件等价。',
    expected: 'incorrect', solvedLocally: true, feedbackPattern: /1-a.*必要不充分条件/ },
  { name: '1227-radical-condition-compares-different-bounds', type: 'single_choice',
    stem: liveRadicalConditionStem.replace('-2ax+1', '-4ax+12'), options: liveRadicalConditionOptions,
    key: 'C', submitted: 'A', verified: ['C'], verdict: 'incorrect', feedback: '未比较两个上界。',
    solvedLocally: true, feedbackPattern: /12-4a.*充分不必要条件/ },
  { name: '1227-radical-condition-different-domain', type: 'single_choice',
    stem: liveRadicalConditionStem.replace(String.raw`的定义域为 $\mathbb R$`, '在 $[0,0.5]$ 上有定义'),
    options: liveRadicalConditionOptions, key: 'C', submitted: 'A', verified: ['A'], verdict: 'correct',
    feedback: '只需核对限定区间上的分母。' },
  { name: 'choice', type: 'single_choice', stem: '下列等式正确的是？', options: [{ label: 'A', content: '2+2=5' }, { label: 'B', content: '2+2=4' }], key: 'A', submitted: 'B', verified: ['B'], verdict: 'correct', feedback: 'B 中的等式正确。' },
  { name: '1227-condition-correct-choice', type: 'single_choice', stem: liveConditionStem, options: liveConditionOptions, key: 'B', submitted: 'A', verified: ['B'], verdict: 'correct', feedback: liveConditionExplanation, modelExplanation: liveConditionExplanation, solvedLocally: true },
  { name: '1227-condition-incorrect-choice', type: 'single_choice', stem: liveConditionStem, options: liveConditionOptions, key: 'B', submitted: 'B', verified: ['B'], verdict: 'incorrect', feedback: liveConditionExplanation, modelExplanation: liveConditionExplanation, expected: 'incorrect', solvedLocally: true },
  { name: '1227-condition-compares-bounds-and-option-text', type: 'single_choice', stem: liveConditionStem.replace('-2ax+2>0', '-4ax+11>0'),
    options: [liveConditionOptions[0], { ...liveConditionOptions[2], label: 'B' }, { ...liveConditionOptions[1], label: 'C' }, liveConditionOptions[3]],
    key: 'A', submitted: 'C', verified: ['A'], verdict: 'incorrect', feedback: '出题标签需要核验。', solvedLocally: true },
  { name: '1227-condition-comma-between-propositions', type: 'single_choice', stem: liveConditionStem.replace('；', '，').replace('-2ax+2>0', '-2ax+1>0'),
    options: [{ label: 'A', content: '充分不必要' }, { label: 'B', content: '必要不充分' }, liveConditionOptions[2], liveConditionOptions[3]],
    key: 'A', submitted: 'B', verified: ['A'], verdict: 'incorrect', feedback: '本次选项不正确，选 A。', solvedLocally: true, feedbackPattern: /1-a.*必要不充分条件/ },
  { name: '1326-set-cardinality-correct-first-answer', type: 'single_choice', stem: liveSetCardinalityStem, options: liveSetCardinalityOptions,
    key: 'B', submitted: 'A', verified: ['B'], verdict: 'incorrect', feedback: '选项不正确。',
    modelExplanation: '只有 a=1 可能，但代回两集合并不相等，所以无解，应选 A。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /无解.*0/ },
  { name: '1326-set-cardinality-compares-choice-content', type: 'single_choice',
    stem: liveSetCardinalityStem.replace('2a-1', '2a-2').replace('a+1', 'a+2'),
    options: [liveSetCardinalityOptions[1], liveSetCardinalityOptions[0]].map((option, index) => ({ ...option, label: ['A', 'B'][index] })),
    key: 'B', submitted: 'A', verified: ['B'], verdict: 'incorrect', feedback: '判分依据错误。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /满足条件的值为 2.*有 1 个元素/ },
  { name: '1326-coordinate-rotation-correct-first-answer', type: 'single_choice', stem: liveRotationStem, options: liveRotationOptions,
    key: 'C', submitted: 'B', verified: ['C'], verdict: 'incorrect', feedback: '选项不正确。',
    modelExplanation: '逆时针转得 $(4,1)$，加回中心得到 $(5,4)$，所以选 B。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /\(1,-4\).*\(4,1\).*\(5,4\)/ },
  { name: '1326-compact-coordinate-rotation-correct-first-answer', type: 'single_choice',
    stem: compactRotationStem, options: compactRotationOptions, key: 'C', submitted: 'B', verified: null,
    verdict: 'unclear', feedback: '模型无法可靠判定。',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /\(1,-4\).*\(4,1\).*\(5,4\)/ },
  { name: '1326-compact-rotation-mismatched-point-falls-back', type: 'single_choice',
    stem: compactRotationStem.replace("则 $P'$", "则 $Q'$"), options: compactRotationOptions, key: 'C', submitted: 'B',
    verified: null, verdict: 'unclear', expected: 'unclear', feedback: '题干没有定义 Q′。', desktopPhotoSolve: true },
  { name: '1326-clockwise-rotation-preserves-incorrect-verdict', type: 'single_choice', stem: liveRotationStem.replace('逆时针', '顺时针'),
    options: liveRotationOptions,
    key: 'B', submitted: 'B', verified: ['B'], verdict: 'correct', feedback: '选对了。', expected: 'incorrect',
    solvedLocally: true, desktopPhotoSolve: true, feedbackPattern: /\(1,-4\).*\(-4,-1\).*\(-3,2\)/ },
  { name: '1326-other-rotation-falls-back-to-independent-review', type: 'single_choice', stem: liveRotationStem.replace('90', '45'),
    options: liveRotationOptions, key: 'A', submitted: 'C', verified: ['C'], verdict: 'correct', feedback: '沿用独立核对。', desktopPhotoSolve: true },
  { name: 'judgment-synonym', type: 'true_false', stem: '判断：2+2=4。', options: [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }], key: '正确', submitted: '正确', verified: ['对'], verdict: 'correct', feedback: '等式成立。' },
  { name: 'fraction-grouping', type: 'fill_blank', stem: '用分式写出 $9/4$，可保留幂。', key: '9/4', submitted: '$3/2^{2}$', verified: ['$\\frac{3}{2}^{2}$'], verdict: 'incorrect', feedback: '分母平方后是 4，提交的值是 3/4。', expected: 'incorrect' },
  { name: '1233-live-interval', type: 'fill_blank', stem: liveIntervalStem, key: '错误草稿', submitted: '[1,+∞)', verified: ['∅'], verdict: 'incorrect', feedback: liveIntervalMistake, solvedLocally: true },
  { name: '1233-interval-whitespace', type: 'fill_blank', stem: liveIntervalStem, key: '错误草稿', submitted: '[1, +∞ )', verified: ['∅'], verdict: 'incorrect', feedback: liveIntervalMistake, solvedLocally: true },
  { name: '1233-interval-latex', type: 'fill_blank', stem: liveIntervalStem, key: '错误草稿', submitted: String.raw`\left[1, +\infty \right)`, verified: ['∅'], verdict: 'incorrect', feedback: liveIntervalMistake, solvedLocally: true },
  { name: '1233-interval-equivalent-expression', type: 'fill_blank', stem: liveIntervalStem, key: '错误草稿', submitted: '[(2-1)^2,+∞)', verified: ['[1,+∞)'], verdict: 'correct', feedback: '左端点等于 1。' },
  { name: '1233-open-endpoint', type: 'fill_blank', stem: liveIntervalStem, key: '错误草稿', submitted: '(1,+∞)', verified: ['(1,+∞)'], verdict: 'correct', feedback: '误判开区间。', expected: 'incorrect', solvedLocally: true },
  { name: '1233-other-constants', type: 'fill_blank', stem: '已知 m>0，xy>0，当 x+y=6 时，不等式 3/x+m/y≥2 恒成立，则 m 的取值范围是 ______（用区间表示）。', key: '错误草稿', submitted: '[3,+∞)', verified: ['∅'], verdict: 'incorrect', feedback: '误判无解。', solvedLocally: true },
  { name: '1233-missing-positive-domain', type: 'fill_blank', stem: liveIntervalStem.replace('$xy>0$，', ''), key: '错误草稿', submitted: '[1,+∞)', verified: ['∅'], verdict: 'incorrect', feedback: '不保证分母为正。', expected: 'incorrect' },
  { name: 'interval', type: 'fill_blank', stem: '求 2x²−5x+3≤0 的解集。', key: '错误草稿', submitted: '[1, 3/2]', verified: ['[1,3/2]'], verdict: 'incorrect', feedback: '误称区间顺序错误。' },
  { name: 'positive-infinity-bound', type: 'fill_blank', stem: 'a,b>0，a+b=1。若 1/a+k/b≥9 恒成立，求 k 的范围。', key: '错误草稿', submitted: '[4,+∞)', verified: ['\\left[4,+\\infty\\right)'], verdict: 'incorrect', feedback: '误判等号边界。' },
  { name: 'incorrect-open-bound', type: 'fill_blank', stem: 'a,b>0，a+b=1。若 1/a+k/b≥9 恒成立，求 k 的范围。', key: '错误草稿', submitted: '(4,+∞)', verified: ['[4,+∞)'], verdict: 'incorrect', feedback: '遗漏等号边界。', expected: 'incorrect' },
  { name: 'union', type: 'fill_blank', stem: '求 (x+2)/(x−3)>0 的解集。', key: '错误草稿', submitted: '(-∞,-2)∪(3,+∞)', verified: ['(-∞,-2) ∪ (3,+∞)'], verdict: 'incorrect', feedback: '反馈说区间一致。' },
  { name: 'whole-number', type: 'fill_blank', stem: '长9米宽4米，周长是多少米？', key: '旧生成草稿', submitted: '26', verified: ['26'], verdict: 'incorrect', feedback: '算得 26，却说不一致。' },
  { name: 'required-reason', type: 'fill_blank', stem: '长9米宽4米，求周长并说明理由。', key: '26', submitted: '26', verified: ['26'], reason: '因为长方形只有一条边。', verdict: 'incorrect', feedback: '数值正确，理由错误。' },
] as const) test(`拍题独立判分后按本次答案与理由保存完成事实：${scenario.name}`, async () => {
  const target: CoachTarget = { kind: 'photo-session', id: `independent-${scenario.name}` }
  const f = fixture(target, false, scenario.name.startsWith('1227-radical-domain') && scenario.name !== '1227-radical-domain-other-entry')
  if ('desktopPhotoSolve' in scenario) {
    const load = f.store.load
    f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true, mobilePhotoSolve: false })
  }
  const options = 'options' in scenario ? scenario.options : undefined
  const reason = 'reason' in scenario ? scenario.reason : undefined
  f.ai.dialoguePracticeTurn = async () => ({ target: '独立判分', hintProvided: false, reply: '请作答。', decision: 'ask', reason: '当前变式', assessment: null,
    question: { prompt: scenario.stem, responseMode: scenario.type === 'true_false' ? 'judgment' : options ? 'choice' : 'open', questionType: scenario.type, answer: scenario.key, rubric: '出题时的旧依据', options,
      ...(options ? {} : { blanks: [{ id: 'blank-1' }], requireReason: !!reason }) } })
  const opened = await f.common.learningAction(8, target, { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'independent-open' })
  if ('desktopPhotoSolve' in scenario) assert.equal(opened.desktopPhotoSolve, true)
  const questionId = opened.dialoguePractice!.rounds[0].id
  const message = options ? scenario.submitted : JSON.stringify({ answers: [{ id: 'blank-1', value: scenario.submitted }], ...(reason ? { reason } : {}) })
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const requests: any[] = []
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-independent-grading') }
  const ai = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const request = JSON.parse(init!.body as string)
      requests.push(request)
      if (scenario.name === 'judgment-synonym' && request.messages[0].content.includes('不使用出题者参考答案')) {
        assert.equal(JSON.parse(request.messages[1].content).prompt, scenario.stem)
        assert.doesNotMatch(request.messages[1].content, /studentAnswer|旧依据/)
        const content = JSON.stringify({
          optionChecks: [{ label: '正确', correct: true }, { label: '错误', correct: false }],
          explanation: '等式左边等于 4。',
        })
        return Response.json({ choices: [{ message: { content } }] })
      }
      const content = { target: '独立判分', hintProvided: false, reply: '核对完成。', decision: 'explain', reason: '已独立求解', question: null,
        assessment: { verdict: scenario.verdict, quote: scenario.submitted, feedback: scenario.feedback },
        optionChecks: scenario.type === 'single_choice' ? options?.map(({ label }) => ({ label, correct: label === scenario.verified?.[0] })) : undefined,
        verifiedAnswers: 'invalidProvider' in scenario ? { range: scenario.verified?.[0] } : scenario.verified, explanation: 'modelExplanation' in scenario ? scenario.modelExplanation : scenario.name === '1233-live-interval' ? liveIntervalMistake : '根据完整题干独立求解。' }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status: 200 })
    })
  const common = new QuestionCoachingService(f.store, ai)
  const command = { action: 'dialogue_answer', message, questionId, version: opened.version, requestId: 'independent-submit' }
  const assessed = await common.learningAction(8, target, command)
  const expected = 'expected' in scenario ? scenario.expected : reason ? 'incorrect' : 'correct'
  assert.equal(assessed.dialoguePractice?.rounds[0].responses[0]?.verdict, expected, '首答必须产生权威判分回执')
  assert.equal(assessed.canComplete, expected === 'correct')
  if (scenario.name.startsWith('1227-condition') || 'feedbackPattern' in scenario) {
    const feedback = assessed.dialoguePractice!.rounds[0].responses[0].feedback
    assert.match(feedback, expected === 'correct' ? /^选对了。/ : /^本次选项不正确。/)
    const expectedFeedback = scenario.name === '1227-condition-compares-bounds-and-option-text'
      ? /11-4a.*充分不必要条件/ : /2-a.*必要不充分条件/
    assert.match(feedback, ('feedbackPattern' in scenario ? scenario.feedbackPattern : undefined) ?? expectedFeedback)
  }
  const calls = 'solvedLocally' in scenario ? 0 : scenario.name === 'judgment-synonym' ? 2 : 1
  assert.equal(requests.length, calls)
  if (calls) {
    assert.equal(requests[0].messages.length, 2, '不把旧参考答案和前面轮次送入独立评分')
    assert.doesNotMatch(JSON.stringify(requests[0].messages[1]), /错误草稿|旧依据|请作答/)
    assert.equal(JSON.parse(requests[0].messages[1].content).studentAnswer, message)
  }
  assert.deepEqual(await common.learningAction(8, target, command), assessed)
  assert.equal(requests.length, calls, '请求重放不重复判分')
  const completion = { action: 'complete', version: assessed.version, requestId: 'independent-complete', message: '' }
  if (expected !== 'correct') await assert.rejects(common.learningAction(8, target, completion), /先完成并答对/)
  else {
    const done = await common.learningAction(8, target, completion)
    assert.ok(done.completion?.completedAt)
    const reopened = await common.coaching(8, target)
    assert.deepEqual(reopened.completion, done.completion)
    assert.deepEqual(reopened.dialoguePractice?.rounds, assessed.dialoguePractice?.rounds)
    assert.equal(reopened.dialoguePractice?.rounds[0].id, questionId)
    assert.equal(reopened.dialoguePractice?.rounds.length, 1)
  }
})

for (const outcome of ['rejected', 'repaired', 'transport-failure']) test(`#1343 拍题单选独立核验 ${outcome}`, async () => {
  const target = { kind: 'photo-session' as const, id: 'single-choice-1343' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const stem = '下列哪一个算式的计算结果是 5？'
  const oldOptions = ['2+3', '10÷2', '7−1', '2×4']
  const validOptions = ['2+3', '12÷2', '7−1', '2×4']
  const cases = { generated: 0, verified: 0 }
  const model = {
    id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
    isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-choice-uniqueness'),
  }
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      const current = messages.at(-1).content
      let response: unknown
      if (messages[0].content.includes('不使用出题者参考答案')) {
        cases.verified++
        assert.ok(init?.signal)
        if (outcome === 'transport-failure' && cases.verified === 2) throw new Error('scope fixture transport failure')
        const data = JSON.parse(current)
        assert.equal(data.prompt, stem)
        assert.equal(data.answer, undefined)
        response = { optionChecks: data.options.map(option => ({ label: option.label, correct: ['2+3', '10÷2'].includes(option.content) })) }
      } else {
        cases.generated++
        const options = outcome === 'repaired' && cases.generated === 2 ? validOptions : oldOptions
        if (cases.generated === 2) assert.match(current, /question\.options\.correctness_not_unique/)
        response = { target: '计算', hintProvided: false, reply: '请独立作答。', reason: '开始练习', assessment: null, decision: 'ask',
          question: { prompt: stem, questionType: 'single_choice', responseMode: 'choice', answer: 'A', rubric: '逐项计算。',
            options: options.map((content, index) => ({ label: 'ABCD'[index], content })) } }
      }
      return Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'navigate', viewPhase: 'practice', message: '请出单选题', version: 0, requestId: 'issue-1343-start' }
  if (outcome === 'transport-failure') {
    await assert.rejects(() => service.learningAction(8, target, command),
      (error: any) => error.failure === 'choice_verification_unavailable')
    const pending = await service.coaching(8, target)
    assert.equal(pending.dialoguePending?.requestId, command.requestId)
    assert.equal(pending.dialoguePractice?.rounds.length ?? 0, 0)
    assert.deepEqual(cases, { generated: 2, verified: 2 })
    return
  }
  const started = await service.learningAction(8, target, command)
  assert.equal(started.canComplete, false)
  if (outcome === 'repaired') {
    assert.deepEqual(started.dialoguePractice?.rounds.map(round => round.options.map(option => option.content)), [validOptions])
    assert.deepEqual(started.dialoguePractice?.rounds[0].responses, [])
  } else {
    assert.equal(started.dialoguePractice?.rounds.length, 0)
    assert.match(started.messages.at(-1)?.content || '', /换一道练习/)
  }
  assert.deepEqual(cases, { generated: 2, verified: 2 })
  assert.deepEqual(await service.learningAction(8, target, command), started)
  assert.deepEqual(await service.coaching(8, target), started)
  assert.deepEqual(cases, { generated: 2, verified: 2 })
})

for (const typed of [false, true]) test(`#1343 历史歧义单选提交 B，保留待确认回执且不扣错（${typed ? '显式题型' : '旧无题型'}）`, async () => {
  const target = { kind: 'photo-session' as const, id: 'historical-choice-1343' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async () => ({ target: '计算', hintProvided: false, reply: '请作答。', reason: '旧题', decision: 'ask',
    assessment: null, question: { prompt: '下列哪一个算式的计算结果是 5？', responseMode: 'choice', ...(typed ? { questionType: 'single_choice' } : {}),
      answer: 'A', rubric: '旧草稿仅记录 A', options: [{ label: 'A', content: '2+3' }, { label: 'B', content: '10÷2' }] } })
  const started = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'old-1343-open' })
  let checks = 0
  let gradingPrompt = ''
  const coach = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  coach.learningJsonMessages = async (_name, prompt, _messages, validate) => {
    gradingPrompt = prompt
    checks++
    return validate({ target: '计算', hintProvided: false, reply: '核对完成。', reason: '发现多解', decision: 'explain', question: null,
      verifiedAnswers: ['A'], optionChecks: [{ label: 'A', correct: true }, { label: 'B', correct: true }],
      explanation: '两项都等于 5。', assessment: { verdict: 'incorrect', quote: 'B', feedback: '旧判分会称作答有误。' } })
  }
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'dialogue_answer', message: 'B', questionId: 'old-1343-open', version: started.version, requestId: 'old-1343-submit' }
  const saved = await service.learningAction(8, target, command)
  assert.equal(saved.dialoguePractice?.rounds[0].responses.length, 1)
  assert.equal(saved.dialoguePractice?.rounds[0].responses[0].answer, 'B')
  assert.equal(saved.dialoguePractice?.rounds[0].responses[0].verdict, 'unclear')
  assert.equal(saved.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(saved.canComplete, false)
  assert.match(gradingPrompt, /optionChecks 包含全部选项/)
  assert.deepEqual(await service.coaching(8, target), saved)
  assert.deepEqual(await service.learningAction(8, target, command), saved)
  assert.equal(checks, 1)
})

const rotationAngleStem = String.raw`将 $\triangle ABC$ 绕点 $A$ 顺时针旋转 $60^\circ$ 得到 $\triangle AB'C'$（点 $B$ 的对应点是 $B'$，点 $C$ 的对应点是 $C'$），连接 $BB'$。若 $\angle B'BC=25^\circ$，则 $\angle ABC$ 的大小是（　　）`
const rotationAngleOptions = ['60°', '85°', '35°', '55°'].map((content, index) => ({ label: 'ABCD'[index], content }))
const rotationAngleQuestion = { prompt: rotationAngleStem, responseMode: 'choice', questionType: 'single_choice',
  options: rotationAngleOptions, answer: 'B', rubric: '按旋转性质核对角度。' }
const rotatedAngleStem = String.raw`将 $\triangle ABC$ 绕点 $A$ 逆时针旋转 $60^\circ$ 得到 $\triangle A′B′C′$，点 $B$ 的对应点是 $B′$，点 $C$ 的对应点是 $C′$。连接 $BB′$，若 $\angle B′BC=25^\circ$，则 $\angle BB′C′$ 的大小是（ ）`
const rotatedAngleQuestion = { ...rotationAngleQuestion, prompt: rotatedAngleStem, answer: 'A',
  options: ['95°', '85°', '60°', '35°'].map((content, index) => ({ label: 'ABCD'[index], content })) }
const rotationAngleDraft = { target: '三角形旋转', hintProvided: false, reply: '请独立作答。', reason: '开始练习', assessment: null,
  decision: 'ask', question: rotationAngleQuestion }
const unrelatedRotationDiagram = { type: 'geometry', points: [
  { id: 'D', label: 'D', x: 30, y: 66 }, { id: 'E', label: 'E', x: 62, y: 66 }, { id: 'F', label: 'F', x: 49, y: 36 },
], segments: [{ from: 'D', to: 'E' }, { from: 'D', to: 'F' }, { from: 'E', to: 'F' }] }
const positionedRotationDiagram = { type: 'geometry' as const, points: [
  { id: 'B', label: 'B', x: 52, y: 66 }, { id: 'A', label: 'A', x: 82, y: 66 },
  { id: 'Bp', label: 'B′', x: 67, y: 40 }, { id: 'C', label: 'C', x: 54.6, y: 36.1 },
], segments: [{ from: 'B', to: 'A' }, { from: 'B', to: 'Bp' }, { from: 'C', to: 'B' }] }

test('#1343 旋转后角按原三角形区分共线退化与有效解', () => {
  const angles = (rotation: number, given: number) => rotatedAngleStem
    .replace('60^', `${rotation}^`).replace('25^', `${given}^`)
  assert.equal(detectPhotoPracticeAngleAmbiguity(angles(90, 45)), false, '一个候选使原三角形共线，另一候选唯一')
  assert.equal(detectPhotoPracticeAngleAmbiguity(angles(80, 80)), true, '转后角等于 180° 的候选仍可能来自有效三角形')
  assert.equal(detectPhotoPracticeAngleAmbiguity(rotatedAngleStem, positionedRotationDiagram), false, '原顶点清晰三射线能确定方位')
})

for (const { description, originalDiagram, repair, rotated } of [
  { description: '纠正后仍有两个成立答案时不下发', originalDiagram: undefined, repair: null },
  { description: '补充方位文字后可判对并完成', originalDiagram: undefined, repair: 'text' },
  { description: '无关配图也不能下发', originalDiagram: unrelatedRotationDiagram, repair: null },
  { description: '只标出点但没有画出第三条射线也不能下发', originalDiagram: { ...positionedRotationDiagram, segments: positionedRotationDiagram.segments.slice(0, 2) }, repair: null },
  { description: '有效配图明确三条射线后可判对并完成', originalDiagram: undefined, repair: 'diagram' },
  { description: '生产旋转后角有 95° 和 145°，只列出 95° 仍不能下发', originalDiagram: undefined, repair: null, rotated: true },
  { description: '生产旋转后角补足方位后可判对并完成', originalDiagram: undefined, repair: 'text', rotated: true },
]) test(`#1343 无方位旋转单选 ${description}`, async () => {
  const target = { kind: 'photo-session' as const, id: 'rotation-angle-1343' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const question = rotated ? rotatedAngleQuestion : rotationAngleQuestion
  const positioned = rotated
    ? rotatedAngleStem.replace('，则', '，且点 C 和点 A 位于直线 BB′ 的同一侧，则')
    : rotationAngleStem.replace(String.raw`则 $\angle ABC$`, String.raw`且射线 $BB'$ 位于 $\angle ABC$ 的内部，则 $\angle ABC$`)
  const illustrated = `如图，${question.prompt}`
  const originalQuestion = { ...question, ...(originalDiagram ? { prompt: illustrated, diagram: originalDiagram } : {}) }
  const repairedQuestion = repair === 'text' ? { ...question, prompt: positioned }
    : repair === 'diagram' ? { ...question, prompt: illustrated, diagram: positionedRotationDiagram } : originalQuestion
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
    isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-rotation-angle-1343') }
  const answer = question.answer
  const optionChecks = question.options.map(({ label }) => ({ label, correct: label === answer }))
  let drafted = 0
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      const system = messages[0].content as string
      let response: unknown
      if (system.includes('不使用出题者参考答案')) response = { optionChecks }
      else if (system.includes('独立判分，只使用 currentQuestion')) {
        const explanation = rotated ? '由 C 与 A 同侧可知，旋转后所求角为 180°−(60°+25°)=95°。'
          : '射线 BB′ 在角 ABC 内部，两个角相加得到 85°。'
        response = { target: '三角形旋转', hintProvided: false, reply: '核对完成。', reason: explanation, decision: 'explain', question: null,
          verifiedAnswers: [answer], optionChecks, explanation, assessment: { verdict: 'correct', quote: answer, feedback: explanation } }
      } else {
        drafted++
        response = { ...rotationAngleDraft, question: drafted === 2 ? repairedQuestion : originalQuestion }
      }
      return Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const started = await service.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '请出单选题', version: 0, requestId: 'rotation-angle-start' })
  if (!repair) {
    assert.equal(started.dialoguePractice?.rounds.length, 0, '条件不足的题不能作为单选题发放')
    assert.match(started.messages.at(-1)?.content || '', /换一道练习/)
    return
  }
  const round = started.dialoguePractice!.rounds[0]
  assert.equal(round.prompt, repairedQuestion.prompt, '学生只能收到补齐方位的题卡')
  assert.deepEqual(round.diagram, repair === 'diagram' ? positionedRotationDiagram : undefined)
  const graded = await service.learningAction(8, target, { action: 'dialogue_answer', message: answer, questionId: round.id,
    version: started.version, requestId: 'rotation-angle-answer' })
  assert.equal(graded.dialoguePractice?.rounds[0].responses[0].verdict, 'correct')
  assert.equal(graded.canComplete, true)
  const completed = await service.learningAction(8, target, { action: 'complete', version: graded.version, requestId: 'rotation-angle-complete', message: '' })
  assert.ok(completed.completion)
  assert.deepEqual(await service.coaching(8, target), completed)
})

for (const { question, diagram, description } of [
  { question: rotationAngleQuestion, diagram: undefined, description: '无图' },
  { question: rotationAngleQuestion, diagram: unrelatedRotationDiagram, description: '无关配图' },
  { question: rotatedAngleQuestion, diagram: undefined, description: '生产旋转后角 95°／145°' },
]) test(`#1343 历史无方位旋转单选提交 C 保留待确认回执且不解锁完成（${description}）`, async () => {
  const target = { kind: 'photo-session' as const, id: 'old-rotation-angle-1343' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async () => ({ ...rotationAngleDraft, question: { ...question, ...(diagram ? { diagram } : {}) } })
  const started = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'old-rotation-open' })
  const coach = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  coach.learningJsonMessages = async (_name, _prompt, _messages, validate) => {
    const explanation = `未核对方位，假设只有选项 ${question.answer} 成立。`
    return validate({ target: '三角形旋转', hintProvided: false, reply: '核对完成。', reason: explanation, decision: 'explain', question: null,
      verifiedAnswers: [question.answer], optionChecks: question.options.map(({ label }) => ({ label, correct: label === question.answer })), explanation,
      assessment: { verdict: 'incorrect', quote: 'C', feedback: explanation } })
  }
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'dialogue_answer', message: 'C', questionId: started.dialoguePractice!.rounds[0].id,
    version: started.version, requestId: 'old-rotation-submit' }
  const graded = await service.learningAction(8, target, command)
  const responses = graded.dialoguePractice!.rounds[0].responses
  assert.equal(responses.length, 1)
  assert.equal(responses[0].answer, 'C')
  assert.equal(responses[0].verdict, 'unclear')
  assert.equal(graded.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(graded.canComplete, false)
  assert.deepEqual(await service.coaching(8, target), graded)
  assert.deepEqual(await service.learningAction(8, target, command), graded)
  await assert.rejects(service.learningAction(8, target, { action: 'complete', version: graded.version, requestId: 'old-rotation-complete', message: '' }), /先完成并答对/)
})

const translationStem = String.raw`在平面直角坐标系中，点 $A(0,0)$，点 $B(2,0)$ 绕同一点旋转后分别得到 $A'(1,1)$，$B'(3,1)$，则旋转中心的坐标是（　　）`
const translationOptions = [
  { label: 'A', content: '$(1,1)$' }, { label: 'B', content: '$(2,0)$' },
  { label: 'C', content: '$(0,1)$' }, { label: 'D', content: '$(-1,0)$' },
]

test('#1344 同向平移矛盾检测只拦截题面自相矛盾的旋转中心题', () => {
  const ask = (body: string) => String.raw`点 $A(0,0)$，点 $B(2,0)$ ${body}，则旋转中心的坐标是（　　）`
  const contradicted = (stem: string) => detectPhotoPracticeTranslationContradiction(stem, translationOptions)
  assert.equal(contradicted(translationStem), true)
  const noCenterOptions = [...translationOptions.slice(0, 3), { label: 'D', content: '不存在旋转中心' }]
  assert.equal(detectPhotoPracticeTranslationContradiction(translationStem, noCenterOptions), false, '有「不存在」选项的题可正常作答')
  const correspondingPoints = '点 A(0,0)、B(2,0) 分别对应 A′(1,1)、B′(3,1)'
  assert.equal(contradicted(correspondingPoints + '，问是否存在旋转中心使这两组对应点由同一次旋转得到？'), false, '询问存在性是有效的单选题')
  assert.equal(contradicted(correspondingPoints + '，问旋转中心是否存在？'), false, '问旋转中心是否存在时也允许答不存在')
  assert.equal(contradicted('点 A(0,0)、B(2,0) 绕同一点旋转后分别变成 A′(1,1)、B′(3,1)，求旋转中心坐标。'), true)
  assert.equal(contradicted('A(0,0)、B(2,0) 绕同一点旋转后分别变成 A′(1,1)、B′(3,1)，问旋转中心。'), true)
  assert.equal(contradicted(ask(String.raw`绕点 $O$ 旋转后分别得到 $A'(1,1)$，$B'(1,-1)$`)), false, '对应点位移相反的旋转合法')
  assert.equal(contradicted(ask(String.raw`绕某点旋转后分别得到 $A'(2,0)$，$B'(0,0)$`)), false, '180° 旋转存在中心')
  assert.equal(contradicted(ask(String.raw`绕某点旋转后分别得到 $A(0,0)$，$B(2,0)$`)), false, '位移为零不判定')
  assert.equal(contradicted(String.raw`点 $A(1,1)$，点 $B(1,1)$ 绕同一点旋转后分别得到 $A'(2,2)$，$B'(2,2)$，则旋转中心的坐标是（　　）`), false, '线段退化时不判定')
  assert.equal(contradicted(String.raw`点 $A(0,0)$，点 $B(2,0)$ 绕旋转中心 $O(1,2)$ 旋转后分别得到 $A'(1,1)$，$B'(3,1)$，则旋转角度是（　　）`), false, '已给中心坐标的题不在本单范围')
  assert.equal(contradicted(ask(String.raw`绕同一点旋转后分别得到 $A'(1,1)$，$B'(4,1)$`)), false, '位移不同留给独立核对')
  assert.equal(contradicted(String.raw`点 $A(0,0)$，点 $B(2,0)$ 平移后分别得到 $A'(1,1)$，$B'(3,1)$，则平移的距离是（　　）`), false, '没有旋转中心字样不拦截')
})

for (const outcome of ['rejected', 'repaired']) test(`#1344 桌面单选同向平移矛盾题 ${outcome === 'rejected' ? '一次纠正仍拦截并保留重试' : '纠正为合法旋转题后交付'}`, async () => {
  const target = { kind: 'photo-session' as const, id: 'translation-contradiction-1344' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const counts = { generated: 0, verified: 0 }
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-translation-contradiction') }
  const legitStem = String.raw`在平面直角坐标系中，点 $A(0,0)$，点 $B(2,0)$ 绕点 $O$ 旋转后分别得到 $A'(1,1)$，$B'(1,-1)$，则旋转中心的坐标是（　　）`
  const legitOptions = [{ label: 'A', content: '$(1,0)$' }, { label: 'B', content: '$(0,1)$' }, { label: 'C', content: '$(1,1)$' }, { label: 'D', content: '$(1,-1)$' }]
  const draft = (stem: string, options: Array<{ label: string; content: string }>) => ({ target: '坐标旋转', hintProvided: false, reply: '请独立作答。', reason: '变式练习', assessment: null, decision: 'ask',
    question: { prompt: stem, questionType: 'single_choice', responseMode: 'choice', answer: 'A', rubric: '按旋转性质核对对应点。', options } })
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      if (messages[0].content.includes('不使用出题者参考答案')) {
        counts.verified++
        const data = JSON.parse(messages.at(-1).content)
        const checks = { optionChecks: data.options.map((option: any) => ({ label: option.label, correct: option.label === 'A' })) }
        return Response.json({ choices: [{ message: { content: JSON.stringify(checks) } }] })
      }
      counts.generated++
      if (counts.generated === 2) assert.match(messages.at(-1).content, /question\.rotation\.translation_contradiction/)
      return Response.json({ choices: [{ message: { content: JSON.stringify(outcome === 'repaired' && counts.generated === 2
        ? draft(legitStem, legitOptions) : draft(translationStem, translationOptions)) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'navigate', viewPhase: 'practice', message: '请出单选题', version: 0, requestId: 'issue-1344-start' }
  const started = await service.learningAction(8, target, command)
  assert.equal(started.canComplete, false)
  assert.deepEqual(counts, outcome === 'rejected' ? { generated: 2, verified: 0 } : { generated: 2, verified: 1 }, '矛盾题稿本地拦截，不消耗独立核对')
  if (outcome === 'repaired') {
    assert.deepEqual(started.dialoguePractice?.rounds.map(round => round.options.map(option => option.content)), [legitOptions.map(option => option.content)])
    assert.deepEqual(started.dialoguePractice?.rounds[0].responses, [])
  } else {
    assert.equal(started.dialoguePractice?.rounds.length, 0)
    assert.match(started.messages.at(-1)?.content || '', /换一道练习/)
  }
  assert.deepEqual(await service.learningAction(8, target, command), started)
  assert.deepEqual(await service.coaching(8, target), started)
  assert.deepEqual(counts, outcome === 'rejected' ? { generated: 2, verified: 0 } : { generated: 2, verified: 1 }, '重放不追加模型调用')
})

test('#1344 历史同向平移矛盾题提交后保留一条暂未判定回执且不扣错', async () => {
  const target = { kind: 'photo-session' as const, id: 'historical-translation-1344' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async () => ({ target: '坐标旋转', hintProvided: false, reply: '请作答。', reason: '旧题', decision: 'ask', assessment: null,
    question: { prompt: translationStem, questionType: 'single_choice', responseMode: 'choice', answer: 'A', rubric: '旧草稿仅记录 A', options: translationOptions } })
  const started = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'old-1344-open' })
  let gradingCalls = 0
  const coach = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  coach.learningJsonMessages = async () => { gradingCalls++; throw new Error('矛盾题判分必须本地落 unclear，不应再调用模型') }
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'dialogue_answer', message: 'A', questionId: 'old-1344-open', version: started.version, requestId: 'old-1344-submit' }
  const saved = await service.learningAction(8, target, command)
  assert.equal(saved.dialoguePractice?.rounds[0].responses.length, 1)
  assert.equal(saved.dialoguePractice?.rounds[0].responses[0].answer, 'A')
  assert.equal(saved.dialoguePractice?.rounds[0].responses[0].verdict, 'unclear')
  assert.match(saved.dialoguePractice?.rounds[0].responses[0].feedback || '', /平移/)
  assert.equal(saved.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(saved.canComplete, false)
  assert.deepEqual(await service.coaching(8, target), saved)
  assert.deepEqual(await service.learningAction(8, target, command), saved)
  assert.equal(gradingCalls, 0)
  await assert.rejects(service.learningAction(8, target, { action: 'complete', version: saved.version, requestId: 'old-1344-complete', message: '' }), /先完成并答对/)
})

test('#1344 历史不等长线段重合题选择 B 保留暂未判定且不能完成', async () => {
  const target = { kind: 'photo-session' as const, id: 'historical-segment-overlap-1344' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const prompt = '在 △ABC 中，AB = 6 cm，AC = 4 cm，∠BAC = 80°。将 △ABC 绕点 A 逆时针旋转，使 AB 与 AC 重合，点 B 的对应点为 B′，点 C 的对应点为 C′。下列结论正确的是（　）。'
  const options = ['旋转角为100°', 'AB′=6 cm', 'AC′=6 cm', '∠B′AC′=100°']
    .map((content, index) => ({ label: 'ABCD'[index], content }))
  f.ai.dialoguePracticeTurn = async () => ({ target: '旋转性质', hintProvided: false, reply: '请作答。', reason: '旧题', decision: 'ask', assessment: null,
    question: { prompt, questionType: 'single_choice', responseMode: 'choice', answer: 'B', rubric: '旧题记录 B', options } })
  const started = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'old-segment-open' })
  const { common, requests } = brokenPhotoDialogue(f, () => JSON.stringify({
    target: '旋转性质', hintProvided: false, reply: '选对了。', reason: '旋转保持长度。', decision: 'explain', question: null,
    verifiedAnswers: ['B'], explanation: 'AB′=6 cm。',
    optionChecks: options.map(({ label }) => ({ label, correct: label === 'B' })),
    assessment: { verdict: 'correct', quote: 'B', feedback: '选对了。' },
  }))
  const command = { action: 'dialogue_answer', message: 'B', questionId: 'old-segment-open', version: started.version, requestId: 'old-segment-submit' }
  const saved = await common.learningAction(8, target, command)
  const responses = saved.dialoguePractice?.rounds[0].responses
  assert.equal(responses?.length, 1)
  assert.equal(responses?.[0].answer, 'B')
  assert.equal(responses?.[0].verdict, 'unclear')
  assert.match(responses?.[0].feedback || '', /不等长的线段/)
  assert.equal(saved.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(saved.canComplete, false)
  assert.deepEqual(await common.coaching(8, target), saved)
  assert.deepEqual(await common.learningAction(8, target, command), saved)
  assert.equal(requests.length, 0)
  await assert.rejects(common.learningAction(8, target, { action: 'complete', version: saved.version, requestId: 'old-segment-complete', message: '' }), /先完成并答对/)
})

const liveTriangleFillIn = '将一块含 30° 角的直角三角板 ABC（∠C=90°，∠B=30°）绕点 A 按顺时针方向旋转到 △AB₁C₁ 的位置，使点 C、A、B₁ 在同一条直线上。旋转角等于 ______ 度。'
const liveTriangleFillInCard = { prompt: liveTriangleFillIn, questionType: 'fill_blank' as const, responseMode: 'open' as const,
  answer: '120', rubric: '按三角板方位计算旋转角。', blanks: [{ id: 'angle' }] }
const liveTriangleFillInDraft = { target: '旋转角度', hintProvided: false, reply: '请独立作答。', reason: '开始练习',
  assessment: null, decision: 'ask' as const, question: liveTriangleFillInCard }

test('#1354 生产首张共线旋转填空在一次点击内重新出题并回读', async t => {
  t.mock.method(Math, 'random', () => 0.9)
  const target = { kind: 'photo-session' as const, id: 'first-rotation-fill-in-1354' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const ordered = '从射线 AC 顺时针转过 60° 到达射线 AB。' + liveTriangleFillIn
    .replace('B₁ 在', 'B₁ 依次在').replace('旋转到', '旋转不到一周，到')
  const positioned = { ...liveTriangleFillInCard, prompt: ordered }
  const { common, requests } = brokenPhotoDialogue(f, body => {
    const regenerates = body.messages.at(-1).content.includes('丢弃上一份题稿，重新出一道题')
    return JSON.stringify({ ...liveTriangleFillInDraft, question: regenerates ? positioned : liveTriangleFillInCard })
  })
  const command = { action: 'navigate', message: '', viewPhase: 'practice', version: 0, requestId: 'first-rotation-fill-in' }
  const opened = await common.learningAction(8, target, command)
  assert.deepEqual(opened.dialoguePractice?.rounds.map(round => round.prompt), [ordered], '不得展示缺少初始方位和终止射线的生产坏题')
  assert.equal(opened.canComplete, false)
  assert.equal(requests.length, 2)
  assert.match(requests[1].messages.at(-1).content, /question\.rotation\.initial_orientation_required/)
  assert.deepEqual(await common.learningAction(8, target, command), opened)
  assert.deepEqual(await common.coaching(8, target), opened)
  assert.equal(requests.length, 2)
})

test('#1354 三角板共线题需要初始方位及确定的终止射线', () => {
  const initial = '从射线 AC 顺时针转过 60° 到达射线 AB。'
  const fixed = liveTriangleFillIn.replace('在同一条直线上。', '在同一条直线上，射线 AB₁ 与射线 AC 反向。')
  const diagram = {
    type: 'geometry' as const,
    points: [
      { id: 'a', label: 'A', x: 50, y: 50 }, { id: 'b', label: 'B', x: 70, y: 85 },
      { id: 'c', label: 'C', x: 90, y: 50 }, { id: 'b1', label: 'B₁', x: 10, y: 50 },
    ],
    segments: [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'a', to: 'b1' }],
  }
  const rayWords = liveTriangleFillIn.replace('点 C、A、B₁ 在同一条直线上', '射线 AB₁ 与 AC 共线')
  const alignedRays = rayWords.replace('射线 AB₁ 与 AC 共线', '射线 AB₁ 与射线 AC 反向')
  assert.equal(missingTriangleBoardOrientation(liveTriangleFillIn.replace(/旋转角等于.*$/, '求转角。')), true)
  assert.equal(missingTriangleBoardOrientation(rayWords), true)
  assert.equal(missingTriangleBoardOrientation(alignedRays), true)
  assert.equal(missingTriangleBoardOrientation(initial + alignedRays), false)
  assert.equal(missingTriangleBoardOrientation(initial + liveTriangleFillIn), true)
  assert.equal(missingTriangleBoardOrientation(fixed), true)
  assert.equal(missingTriangleBoardOrientation(initial + fixed), false)
  assert.equal(missingTriangleBoardOrientation(liveTriangleFillIn, { ...diagram, segments: diagram.segments.slice(0, 2) }), true)
  assert.equal(missingTriangleBoardOrientation(liveTriangleFillIn, diagram), false)
  assert.equal(missingTriangleBoardOrientation('将三角板绕点 A 顺时针旋转 30°，求点 B 的坐标。'), false)
})

test('#1354 历史共线旋转填空保留作答且不强行判分', async () => {
  const target = { kind: 'photo-session' as const, id: 'historical-rotation-fill-in-1354' }
  const f = fixture(target)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  f.ai.dialoguePracticeTurn = async () => liveTriangleFillInDraft
  const opened = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '',
    version: 0, requestId: 'old-rotation-fill-in-open' })
  const answer = JSON.stringify({ answers: [{ id: 'angle', value: '60' }] })
  let gradingCalls = 0
  const coach = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  coach.learningJsonMessages = async (_name, _prompt, _messages, validate) => {
    gradingCalls++
    return validate({ ...liveTriangleFillInDraft, question: null, decision: 'explain', reply: '核对完成。',
      verifiedAnswers: ['120'], explanation: '假定旋转后的射线与 AC 反向。',
      assessment: { verdict: 'incorrect', quote: answer, feedback: '本次答案不正确。' } })
  }
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'dialogue_answer', message: answer, questionId: opened.dialoguePractice!.rounds[0].id,
    version: opened.version, requestId: 'old-rotation-fill-in-submit' }
  const saved = await service.learningAction(8, target, command)
  const responses = saved.dialoguePractice!.rounds[0].responses
  assert.equal(responses.length, 1)
  assert.equal(responses[0].answer, answer)
  assert.equal(responses[0].verdict, 'unclear')
  assert.match(responses[0].feedback, /初始方位/)
  assert.equal(saved.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(saved.canComplete, false)
  assert.deepEqual(await service.coaching(8, target), saved)
  assert.deepEqual(await service.learningAction(8, target, command), saved)
  assert.equal(gradingCalls, 0)
})

const triangleAroundA = '将一块含 30° 角的直角三角板 ABC（∠BAC=30°，∠ACB=90°）绕点 A 按顺时针方向旋转到△AB₁C₁的位置。若点 B、A、C₁ 在同一条直线上，且 C₁ 落在射线 AB 的反向延长线上，则旋转角等于（ ）'
const triangleAroundC = '在直角三角板 ABC 中，∠ACB=90°。将三角板绕点 C 顺时针旋转，使点 B 落在 CA 的反向延长线上。求顺时针旋转的角度。'
const triangleOptions = ['90°', '60°', '120°', '150°'].map((content, index) => ({ label: 'ABCD'[index], content }))

for (const { prompt, submitted, typed } of [
  { prompt: triangleAroundC, submitted: 'A', typed: false },
  { prompt: triangleAroundA, submitted: 'D', typed: true },
]) test(`#1354 历史缺方位三角板保留待确认回执（${submitted}）`, async () => {
  const target = { kind: 'photo-session' as const, id: 'historical-triangle-1354' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const question = { prompt, responseMode: 'choice', ...(typed ? { questionType: 'single_choice' } : {}),
    answer: 'B', rubric: '旧判据', options: triangleOptions }
  f.ai.dialoguePracticeTurn = async () => ({ target: '旋转角度', hintProvided: false, reply: '请作答。', reason: '旧题',
    decision: 'ask', assessment: null, question })
  const opened = await f.common.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'old-triangle-open' })
  let checks = 0
  const coach = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  coach.learningJsonMessages = async (_name, _prompt, _messages, validate) => {
    checks++
    return validate({ target: '旋转角度', hintProvided: false, reply: '核对完成。', reason: '已求解', decision: 'explain', question: null,
      verifiedAnswers: ['B'], optionChecks: triangleOptions.map(({ label }) => ({ label, correct: label === 'B' })),
      explanation: '180°−90°=60°。', assessment: { verdict: 'incorrect', quote: submitted, feedback: '选错了。' } })
  }
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'dialogue_answer', message: submitted, questionId: opened.dialoguePractice!.rounds[0].id,
    version: opened.version, requestId: 'old-triangle-submit' }
  const saved = await service.learningAction(8, target, command)
  const responses = saved.dialoguePractice!.rounds[0].responses
  assert.equal(responses.length, 1)
  assert.equal(responses[0].answer, submitted)
  assert.equal(responses[0].verdict, 'unclear')
  assert.match(responses[0].feedback, /初始方位/)
  assert.doesNotMatch(responses[0].feedback, /180°−90°=60°/)
  assert.equal(saved.dialoguePractice?.progress.incorrectStreak, 0)
  assert.equal(saved.canComplete, false)
  assert.deepEqual(await service.coaching(8, target), saved)
  assert.deepEqual(await service.learningAction(8, target, command), saved)
  assert.equal(checks, 0)
})

for (const { description, orientation, figure, correct, degrees } of [
  { description: '修复仍缺方位', orientation: '', figure: '', correct: '', degrees: 0 },
  { description: '上方但没有基准方向', orientation: '点 C 位于直线 AB 的上方。', figure: '', correct: '', degrees: 0 },
  { description: '向右基准的上方', orientation: '射线 AB 水平向右，点 C 位于直线 AB 的上方。', figure: '', correct: 'C', degrees: 210 },
  { description: '向右基准的下方', orientation: '射线 AB 水平向右，点 C 位于直线 AB 的下方。', figure: '', correct: 'D', degrees: 150 },
  { description: '从 AB 逆时针到 AC', orientation: '从射线 AB 逆时针转过 30° 到达射线 AC。', figure: '', correct: 'C', degrees: 210 },
  { description: '变式题图', orientation: '', figure: 'ABC', correct: 'C', degrees: 210 },
  { description: '无关题图', orientation: '', figure: 'DEF', correct: '', degrees: 0 },
]) test(`#1354 新三角板单选先核对方位（${description}）`, async () => {
  const target = { kind: 'photo-session' as const, id: 'new-triangle-1354' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  const repaired = triangleAroundA.replace('若点', `${orientation}若点`)
  const repairedOptions = triangleOptions.map(option => option.label === 'C' ? { ...option, content: '210°' } : option)
  const diagram = figure ? {
    type: 'geometry',
    points: Array.from(figure, (id, index) => ({ id, label: id, x: [20, 80, 65][index], y: [50, 50, 24][index] })),
    segments: [{ from: figure[0], to: figure[1] }, { from: figure[0], to: figure[2] }],
  } : undefined
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
    isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-triangle-orientation') }
  const cases = { generated: 0, verified: 0, graded: 0 }
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      const system = messages[0].content as string
      const input = messages.at(-1).content as string
      const optionChecks = (answer: string) => triangleOptions.map(({ label }) => ({ label, correct: label === answer }))
      let response: unknown
      if (system.includes('不使用出题者参考答案')) {
        cases.verified++
        const { prompt, diagram: cardDiagram } = JSON.parse(input)
        if (cases.generated === 2) {
          assert.equal(prompt, repaired)
          if (figure === 'ABC') assert.deepEqual(cardDiagram, diagram)
        }
        response = { optionChecks: optionChecks(cases.generated === 1 ? 'D' : correct || 'D'),
          ...(!figure && correct ? { explanation: `根据 C 的初始方位，顺时针转 ${degrees}°。` } : {}),
        }
      } else if (system.includes('独立判分，只使用 currentQuestion')) {
        cases.graded++
        const { currentQuestion } = JSON.parse(input)
        assert.equal(currentQuestion.stem, repaired)
        if (figure === 'ABC') assert.deepEqual(currentQuestion.diagram, diagram)
        const explanation = `根据 C 的初始方位，顺时针转 ${degrees}°。`
        response = { target: '旋转角度', hintProvided: false, reply: '核对完成。', reason: explanation, question: null,
          decision: 'explain', verifiedAnswers: [correct], optionChecks: optionChecks(correct), explanation,
          assessment: { verdict: 'correct', quote: correct, feedback: explanation } }
      } else {
        cases.generated++
        if (cases.generated === 2) assert.match(input, /question\.rotation\.initial_orientation_required/)
        response = { target: '旋转角度', hintProvided: false, reply: '请作答。', reason: '开始练习', question: {
          prompt: cases.generated === 1 ? triangleAroundA : repaired, responseMode: 'choice', questionType: 'single_choice',
          options: cases.generated === 1 ? triangleOptions : repairedOptions,
          answer: cases.generated === 1 ? 'D' : correct || 'D', rubric: '按方位核对转角。',
          ...(cases.generated === 2 && diagram ? { diagram } : {}),
        }, decision: 'ask', assessment: null }
      }
      return Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'navigate', viewPhase: 'practice', message: '请出单选题', version: 0, requestId: 'triangle-open' }
  const opened = await service.learningAction(8, target, command)
  assert.equal(opened.canComplete, false)
  assert.equal(cases.generated, 2)
  if (!correct) {
    assert.equal(cases.verified, 0)
    assert.equal(opened.dialoguePractice?.rounds.length, 0)
    assert.match(opened.messages.at(-1)?.content || '', /换一道练习/)
    assert.deepEqual(await service.coaching(8, target), opened)
    return
  }
  assert.equal(cases.verified, 1)
  const rounds = opened.dialoguePractice!.rounds
  assert.deepEqual(rounds.map(round => round.prompt), [repaired])
  if (figure === 'ABC') assert.deepEqual(rounds[0].diagram, diagram)
  const saved = await service.learningAction(8, target, { action: 'dialogue_answer', message: correct,
    version: opened.version, questionId: rounds[0].id, requestId: 'triangle-submit' })
  const responses = saved.dialoguePractice!.rounds[0].responses
  assert.equal(responses.length, 1)
  assert.equal(responses[0].verdict, 'correct')
  assert.ok(responses[0].feedback.includes(`${degrees}°`))
  assert.equal(saved.canComplete, true)
  assert.deepEqual(await service.coaching(8, target), saved)
  assert.equal(cases.graded, diagram ? 1 : 0)
})

test('#1456 rejudges deterministic answers with a reason only for a unique solution', async () => {
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions',
    isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-deterministic-rejudge') }
  const ai = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async () => assert.fail('已有独立验算无需请求模型'))
  const condition = { prompt: liveConditionStem, options: liveConditionOptions, answer: 'B', rubric: '旧草稿', responseMode: 'choice' as const }
  const correct = await ai.rejudgePhotoChoice(condition, 'A')
  const incorrect = await ai.rejudgePhotoChoice(condition, 'B')
  assert.equal(correct.verdict, 'correct')
  assert.equal(incorrect.verdict, 'incorrect')
  assert.match(correct.feedback, /2-a.*必要不充分条件/)
  assert.equal(incorrect.feedback, correct.feedback)

  const length = { ...condition, prompt: '长方形长9米，宽4米。求周长。', options: [{ label: 'A', content: '26 米' }, { label: 'B', content: '13 米' }] }
  const calculated = await ai.rejudgePhotoChoice(length, 'A')
  assert.equal(calculated.verdict, 'correct')
  assert.match(calculated.feedback, /26 米/)
  const ambiguous = await ai.rejudgePhotoChoice({ ...length, options: [{ label: 'A', content: '26 米' }, { label: 'B', content: '26 米' }] }, 'A')
  assert.equal(ambiguous.verdict, 'unclear')
})

test('#1456 rejudges only the selected original receipt, including an older or last round', async () => {
  const target = { kind: 'photo-session', id: 'historical-english' } as const
  const { common, ai, store } = fixture(target, true)
  const exercises = englishPhotoChoices.map((item, index) => ({ ...item,
    id: index === 0 ? 'sang-round' : 'saw-round', attempt: index === 0 ? 'sang-attempt' : 'saw-attempt',
  }))
  const state = newCoaching()
  state.viewPhase = 'practice'
  state.dialoguePractice = {
    status: 'active', target: '一般过去时',
    rounds: exercises.map((item, index) => ({
      id: item.id, hinted: false, closed: index === 0,
      question: { prompt: item.stem, answer: 'A', rubric: '旧草稿', questionType: 'single_choice',
        responseMode: 'choice', options: item.words.map((content, i) => ({ label: 'ABCD'[i], content })) },
      responses: [{ verdict: 'unclear', feedback: '证据不足', quote: item.correct, answer: item.correct, requestId: item.attempt,
        submittedAt: '2026-11-30T10:00:00.000Z' }],
    })),
  }
  state.learningRequests = exercises.map((item, index) => ({
    requestId: item.attempt, fingerprint: JSON.stringify([index, 'dialogue_answer', item.correct, null, item.id]),
  }))
  await store.compareAndSwap(8, target, newCoaching(), state)
  const calls: string[] = []
  ai.rejudgePhotoChoice = async (question: any, answer: string) => {
    const item = exercises.find(item => item.stem === question.prompt)!
    assert.equal(answer, item.correct)
    calls.push(item.id)
    return { verdict: 'correct', quote: answer, feedback: '原题时间状语要求过去式。' }
  }
  const initial = await common.coaching(8, target)
  const action = (index: number, requestId: string, version: number) => ({
    action: 'dialogue_rejudge', questionId: exercises[index].id, message: exercises[index].attempt, version, requestId,
  })
  await assert.rejects(common.learningAction(8, target, { ...action(0, 'wrong-context', 0), message: 'saw-attempt' }), /找不到这张题卡/)
  assert.deepEqual(calls, [])
  const first = action(0, 'retry-sang', initial.version)
  await Promise.all([common.learningAction(8, target, first), common.learningAction(8, target, first)])
  const afterFirst = await common.coaching(8, target)
  assert.deepEqual(afterFirst.dialoguePractice!.rounds[1], initial.dialoguePractice!.rounds[1])
  assert.deepEqual(afterFirst.dialoguePractice!.progress, initial.dialoguePractice!.progress)
  assert.equal(afterFirst.canComplete, true)
  const completed = await common.learningAction(8, target, { action: 'complete', message: '',
    requestId: 'explicit-complete', version: afterFirst.version })
  assert.ok(completed.completion?.completedAt)
  const second = action(1, 'retry-saw', completed.version)
  await common.learningAction(8, target, second)
  await common.learningAction(8, target, { ...second, requestId: 'second-click' })
  const persisted = (await store.load(8, target)).coachingState!
  assert.deepEqual(calls, ['sang-round', 'saw-round'])
  assert.deepEqual(persisted.completion, { requestId: 'explicit-complete', completedAt: completed.completion!.completedAt })
  for (const [index, round] of persisted.dialoguePractice!.rounds.entries()) {
    assert.deepEqual(round.responses[0], state.dialoguePractice.rounds[index].responses[0])
    assert.equal(round.responses.length, 2)
    assert.equal(round.responses[1].rejudges, exercises[index].attempt)
    assert.equal(round.responses[1].answer, exercises[index].correct)
    assert.equal(round.responses[1].verdict, 'correct')
  }
})

test('#938 直角顶点矛盾检测只拒绝同一三角形明确给定的非 90° 角', () => {
  const stem = (given: string) => `将△ABC（直角顶点是 A）绕点 A 旋转 30°，${given}，求∠ABB′的度数。`
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('∠CAB=60.5°')), true)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem(String.raw`$\angle{BAC}=60^\circ$`)), true)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('∠BAC=90°')), false)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('∠ABC=60°')), false)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('∠CAD=60°')), false)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('在另一个△ADE中，∠DAE=60°')), false)
  assert.equal(detectPhotoPracticeRightVertexContradiction(stem('假设∠BAC=60°')), false)
  assert.equal(detectPhotoPracticeRightVertexContradiction('将△ABC（直角顶点 A）旋转，问是否可以有∠BAC=60°？'), false)
})

for (const outcome of ['reject', 'repair'] as const) test(`#938 直角顶点矛盾的桌面变式不能成为可提交题卡（${outcome}）`, async t => {
  t.mock.method(Math, 'random', () => 0.1)
  const target = { kind: 'photo-session' as const, id: 'right-vertex-contradiction-938' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-right-vertex-contradiction') }
  const counts = { generation: 0, verification: 0 }
  const options = ['30°', '60°', '90°', '120°'].map((content, index) => ({ label: 'ABCD'[index], content }))
  const invalid = '在直角三角形 ABC 中，直角顶点 A，已知 $\\angle BAC=60^\\circ$。将 $\\triangle ABC$ 绕点 A 顺时针旋转 60° 得到 $\\triangle AB′C′$，求 $\\angle ABB′$ 的大小。'
  const valid = invalid.replace('BAC=60', 'ABC=60')
  const repairs: string[] = []
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      if (messages[0].content.includes('不使用出题者参考答案')) {
        counts.verification++
        return Response.json({ choices: [{ message: { content: JSON.stringify({ optionChecks: options.map(({label}) => ({ label, correct: label === 'B' })) }) } }] })
      }
      counts.generation++
      if (counts.generation === 2) repairs.push(messages.at(-1).content)
      const prompt = outcome === 'repair' && counts.generation === 2 ? valid : invalid
      const draft = { target: '旋转性质', hintProvided: false, reply: '请独立作答。', reason: '开始练习', assessment: null, decision: 'ask',
        question: { prompt, questionType: 'single_choice', responseMode: 'choice', answer: 'B', rubric: '绕点 A 旋转 60°，等腰三角形底角为 60°。', options } }
      return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'issue-938-right-vertex' }
  const started = await service.learningAction(8, target, command)
  assert.deepEqual(started.dialoguePractice?.rounds.map(round => round.prompt), outcome === 'repair' ? [valid] : [], '不能发布同时把 A 指定为直角和 60° 的题面')
  assert.equal(started.canComplete, false)
  assert.deepEqual(counts, { generation: 2, verification: Number(outcome === 'repair') })
  assert.match(repairs[0], /question\.rotation\.right_vertex_contradiction/)
  assert.deepEqual(await service.coaching(8, target), started)
  assert.deepEqual(await service.learningAction(8, target, command), started)
})

test('#938 两条四分之一圆弧的条件保护合法圆弧题和等价格式', () => {
  const boundary = '阴影边界只有这两条弧'
  const stem = `在正方形内部，分别以正方形相邻的2个顶点为圆心，以正方形的边长为半径作出2条1/4圆弧。两弧相交并声称围成阴影（${boundary}）。下列结论中正确的是`
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem), true)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.replace('边长为半径', String.raw`边长 $6\,\mathrm{cm}$ 为半径`).replace('1/4', String.raw`$\tfrac{1}{4}$`)), true)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.replace('相邻', '相对')), false)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.replace(boundary, '阴影边界由两条弧的一部分和正方形的一条边构成')), false)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.replace(boundary, '是否可以仅由这两条弧围成阴影？')), false)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.replace('正方形的边长', '3 cm')), false)
  assert.equal(detectPhotoPracticeSquareAdjacentArcsContradiction(stem.split('两弧相交')[0] + '求每条弧的弧长。'), false)
})

for (const outcome of ['reject', 'repair-opposite', 'repair-edge'] as const) test(`#938 相邻圆心的两条四分之一圆弧不能单独围成阴影（${outcome}）`, async t => {
  t.mock.method(Math, 'random', () => 0.1)
  const target = { kind: 'photo-session' as const, id: 'square-quarter-arcs-938' }
  const f = fixture(target, true)
  const load = f.store.load
  f.store.load = async (...args) => ({ ...await load(...args), desktopPhotoSolve: true })
  process.env.ENCRYPTION_KEY ||= 'photo-coaching-test-key-32-characters'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('synthetic-square-quarter-arcs') }
  const options = ['每条四分之一圆弧长为 $3\\pi$ cm', '每条四分之一圆弧长为 $6\\pi$ cm', '每条四分之一圆弧长为 $9\\pi$ cm', '每条四分之一圆弧长为 $12\\pi$ cm'].map((content, index) => ({ label: 'ABCD'[index], content }))
  const invalid = '一个边长为 6 cm 的正方形内，分别以正方形相邻的两个顶点为圆心、以边长 6 cm 为半径画两条四分之一圆弧，两条弧在正方形内部围成一个“梭形”阴影区域（阴影边界只有这两条弧）。下列结论中正确的是（ ）'
  const valid = outcome === 'repair-opposite'
    ? invalid.replace('相邻', '相对')
    : invalid.replace('两条弧在正方形内部围成一个“梭形”阴影区域（阴影边界只有这两条弧）',
      '两条弧在正方形内相交，交点至两个圆心的两段圆弧和两个圆心之间的正方形边围成阴影')
  const generation: string[] = []
  let verified = 0
  const coach = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
      const { messages } = JSON.parse(String(init?.body))
      if (messages[0].content.includes('不使用出题者参考答案')) {
        verified++
        const optionChecks = options.map(({ label }) => ({ label, correct: label === 'A' }))
        return Response.json({ choices: [{ message: { content: JSON.stringify({ optionChecks }) } }] })
      }
      generation.push(messages.at(-1).content)
      const prompt = outcome !== 'reject' && generation.length === 2 ? valid : invalid
      const draft = { target: '圆弧长度与阴影边界', hintProvided: false, reply: '请独立作答。', reason: '开始练习', assessment: null, decision: 'ask',
        question: { prompt, questionType: 'single_choice', responseMode: 'choice', answer: 'A', rubric: '半径为 6 cm，四分之一的圆周长为 3π cm。', options } }
      return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] })
    })
  const service = new QuestionCoachingService(f.store, coach)
  const command = { action: 'navigate', viewPhase: 'practice', message: '', version: 0, requestId: 'issue-938-square-quarter-arcs' }
  const started = await service.learningAction(8, target, command)
  assert.deepEqual(started.dialoguePractice?.rounds.map(round => round.prompt), outcome === 'reject' ? [] : [valid], '不能发布仅一处相交却声称两弧单独围成封闭阴影的题面')
  assert.equal(started.canComplete, false)
  assert.equal(verified, Number(outcome !== 'reject'))
  assert.equal(generation.length, 2)
  assert.match(generation[1], /question\.geometry\.square_adjacent_arcs_contradiction/)
  if (outcome === 'reject') assert.match(started.messages.at(-1)?.content || '', /换一道练习/)
  assert.deepEqual(await service.coaching(8, target), started)
  assert.deepEqual(await service.learningAction(8, target, command), started)
  assert.equal(generation.length, 2)
})
