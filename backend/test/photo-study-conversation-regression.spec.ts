import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { encrypt } from '../src/common/crypto.util'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { QuestionCoachingService, type CoachingState } from '../src/student/question-coaching/question-coaching.service'
import type { CoachingContext, QuestionCoachingStore } from '../src/student/question-coaching/question-coaching.store'

const question = { responseMode: 'open' as const, prompt: '已知 a1=2，an=1/(1-a(n-1))，求 a100。', answer: '2', rubric: '周期为3，余1对应首项。' }
const message = 'a2=-2分之1 a3=2 a4=-2分之1 100除2=50 所以a100=-2分之1'
const reply = '先检查第一步：1-2=-1，所以 a2=-1；继续代入可得到周期为3。'
const response = { hintProvided: true, target: '用周期定位数列项', reply, decision: 'explain', reason: '补讲递推公式', question: null, assessment: { verdict: 'incorrect', quote: '$a_2=-\\frac{1}{2}$', feedback: '第一步需要检查。' } }
function aiWithResponse(payload: unknown) {
 let calls = 0
 process.env.ENCRYPTION_KEY ||= "photo-conversation-test-encryption-key"
 const ai = new StudentWrongQuestionAiAnalysisService(
  { aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', encryptedApiKey: encrypt('isolated-test-api-key') }] }, $executeRaw: async () => undefined } as any,
  { get: () => new DeepSeekAdapter() } as any, {} as any,
  { enabled: false, resolve: () => null } as any,
  async () => { calls++; return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }) },
 )
 return { ai, calls: () => calls }
}
for (const closed of [true, false]) test(`普通追问忽略模型擅自评估和改写引文，保留讲解（closed=${closed}）`, async () => {
 const f = aiWithResponse(response)
 const result = await f.ai.dialoguePracticeTurn({ intent: 'conversation', message, practice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed, hinted: false, responses: [], question }] } })
 assert.equal(result.reply, reply)
 assert.equal(result.assessment, null)
 assert.equal(result.question, null)
 assert.equal(f.calls(), 1, '普通追问不应因无效作答证据触发修复重试')
})
for (const decision of ['ask', 'finish']) test(`普通追问附带评估和 ${decision} 不替换题目或宣布结束`, async () => {
 const f = aiWithResponse({ ...response, decision, question })
 const result = await f.ai.dialoguePracticeTurn({ intent: 'conversation', message, practice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed: true, hinted: false, responses: [], question }] } })
 assert.equal(result.decision, 'explain'); assert.equal(result.assessment, null); assert.equal(result.question, null)
})
test('正式提交仍拒绝模型改写本次原话作为评估证据', async () => {
 const f = aiWithResponse(response)
 await assert.rejects(() => f.ai.dialoguePracticeTurn({ intent: 'submit_answer', message, practice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed: false, hinted: false, responses: [], question }] } }))
 assert.equal(f.calls(), 2)
})
test('已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问', async () => {
 const f = aiWithResponse(response)
 let state: CoachingState = { version: 3, phase: 'guide', viewPhase: 'practice', messages: [], dialoguePractice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed: true, hinted: false, question, responses: [{ verdict: 'unclear', quote: '-2分之1', feedback: '请补充步骤', answer: '-2分之1', requestId: 'first', independent: true }] }] } }
 const row = (): CoachingContext => ({ id: 'photo', userId: 8, target: { kind: 'photo-session', id: 'photo' }, coachingState: structuredClone(state), question: { title: question.prompt, type: 'open', options: [], knowledgePoints: [] }, userAnswer: '', correctAnswer: '2', difficulty: 2, hasSourceImage: false, readConversation: async () => null, readTraining: async () => null, readHistory: async () => [] })
 const store: QuestionCoachingStore = { load: async () => row(), compareAndSwap: async (_user, _target, expected, next) => { assert.deepEqual(expected, state); state = structuredClone(next); return state }, saveImageAndState: async () => { throw new Error('unused') }, readImage: async () => { throw new Error('unused') }, readSourceImage: async () => { throw new Error('unused') } }
 const service = new QuestionCoachingService(store, f.ai)
 const before = structuredClone(state.dialoguePractice!.rounds)
 const result = await service.learningAction(8, { kind: 'photo-session', id: 'photo' }, { action: 'dialogue_chat', message, version: 3, requestId: 'followup' })
 assert.equal(result.messages.at(-1)?.content, reply)
 assert.equal(result.dialoguePending, undefined)
 assert.deepEqual(state.dialoguePractice!.rounds, before)
 assert.equal(result.dialoguePractice?.progress.assessed, 1)
 assert.equal(state.messages.filter(m => m.role === 'user').length, 1)
 const next = await service.learningAction(8, { kind: 'photo-session', id: 'photo' }, { action: 'dialogue_chat', message: '为什么减出来是负数？', version: state.version, requestId: 'another-followup' })
 assert.equal(next.dialoguePending, undefined)
 assert.equal(next.dialoguePractice?.progress.assessed, 1)
 assert.deepEqual(state.dialoguePractice!.rounds, before)
})

test('普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议', async () => {
 const f = aiWithResponse({ ...response, reply: '' })
 await assert.rejects(() => f.ai.dialoguePracticeTurn({ intent: 'conversation', message, practice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed: true, hinted: false, responses: [], question }] } }))
})
for (const [action, text, status] of [['dialogue_chat', '请继续练习。', 'active'], ['dialogue_start', '', 'complete']] as const) test(`已结束题显式 ${action} 仍以 start_practice 开始新题`, async () => {
 let intent: unknown
 let state: CoachingState = { version: 1, phase: 'guide', messages: [], dialoguePractice: { status, target: '数列周期', rounds: [{ id: 'one', closed: true, hinted: false, responses: [], question }] } }
 const store = { load: async () => ({ id: 7, userId: 8, target: { kind: 'wrong-question', id: 7 }, coachingState: structuredClone(state), question: { title: question.prompt, options: [], knowledgePoints: [] }, readConversation: async () => null, readTraining: async () => null, readHistory: async () => [] }), compareAndSwap: async (_u: unknown, _t: unknown, _e: unknown, next: CoachingState) => { state = structuredClone(next); return state } } as unknown as QuestionCoachingStore
 const ai = { dialoguePracticeTurn: async (context: any) => { intent = context.intent; return { hintProvided: false, target: '数列周期', reply: '请作答', decision: 'ask', reason: '继续练习', assessment: null, question: { ...question, prompt: '已知 a1=5，求 a2025。' } } } } as unknown as StudentWrongQuestionAiAnalysisService
 const result = await new QuestionCoachingService(store, ai).learningAction(8, { kind: 'wrong-question', id: 7 }, { action, message: text, version: 1, requestId: 'continue' })
 assert.equal(intent, 'start_practice'); assert.equal(result.dialoguePractice?.rounds.length, 2)
})

test('普通追问即使模型未给评估但擅自出新题，也不替换当前题', async () => {
 const f = aiWithResponse({ ...response, decision: 'ask', assessment: null, question: { ...question, prompt: '模型擅自出的新题' } })
 const result = await f.ai.dialoguePracticeTurn({ intent: 'conversation', message: '解答这个题目', practice: { status: 'active', target: '数列周期', rounds: [{ id: 'one', closed: true, hinted: false, responses: [], question }] } })
 assert.equal(result.decision, 'explain'); assert.equal(result.question, null); assert.equal(result.reply, reply)
})
