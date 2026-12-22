import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { objectiveDialogueQuestion, objectivePracticeType, objectivePracticeVerification } from '../src/student/objective-practice-grading'
import { taskFromMessage, type CoachTask } from '../src/student/wrong-question-card-protocol'
import { extractMathDiagrams } from '../src/learning-core/coach-agent/diagram/mathDiagram'
import sharp = require('sharp')
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
function fixture() {
 const row:any={id:7,userId:8,coachingState:{version:0,phase:'practice',messages:[],dialoguePending:{requestId:'old-pending'}},question:{title:'原题',type:'short_answer',options:[],knowledgePoints:[]},userAnswer:'',correctAnswer:''}
 const prisma:any={wrongQuestion:{findFirst:async({where}:any)=>where.id===7&&where.userId===8?structuredClone(row):null,updateMany:async({where,data}:any)=>{if(JSON.stringify(row.coachingState)!==JSON.stringify(where.coachingState.equals))return {count:0};Object.assign(row,structuredClone(data));return {count:1}}},studentWrongQuestionSourceImage:{findFirst:async()=>null},studentUploadedWrongQuestionTrainingSet:{findFirst:async()=>null}}
 const calls:any[]=[]
 const ai:any={discussLearningStream:async function*(input:any){calls.push(input);yield '先核对中间项。';yield '现在试试 $x^2-4x+4$。'},
  verifyConversationObjectiveCard: async (task: CoachTask) => {
   const question = objectiveDialogueQuestion(task)!
   const answer = task.type !== 'open' ? task.options?.find(option => option.text === '4')?.label : undefined
   assert.ok(answer, 'declare a controlled independent check for this fixture card')
   return objectivePracticeVerification(question, objectivePracticeType(question)!, answer)
  },
 }
 const service=new StudentUploadedWrongQuestionService(prisma,ai)
 const command=(action:string,extra:any={})=>service.learningAction(8,7,{action,requestId:'request-'+Math.random().toString(16).slice(2),stage:'practice',message:'我的答案是 A',...extra}) as Promise<any>
 return {row,prisma,ai,service,command,calls}
}

test('练习只要提示时，模型附加的合法开放题卡不写入回复，重进只见原提示', async t => {
 const key = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
 const previous = process.env[key]
 t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
 process.env[key] = 'true'
 const f = fixture()
 const prefix = '中间项的符号是什么？'
 const card = '[AI_COACH_QUESTION]' + JSON.stringify({ id: 'extra-open', type: 'open', stem: '请证明两个连续整数的积是偶数。' }) + '[/AI_COACH_QUESTION]'
 assert.equal(taskFromMessage(prefix + '\n\n' + card)?.type, 'open')
 f.ai.discussLearningStream = async function* () {
  yield prefix + '\n\n' + card.slice(0, 11)
  yield card.slice(11)
 }
 const deltas: string[] = []
 await f.service.learningAction(8, 7, { action: 'conversation_send', stage: 'practice', requestId: 'hint-extra-open', message: '给点提示' },
  { signal: new AbortController().signal, onDelta: text => deltas.push(text) })
 const reply = (await f.service.coaching(8, 7) as any).conversation.messages.at(-1)
 assert.equal(deltas.join('').trim(), prefix)
 assert.equal(reply.status, 'complete')
 assert.equal(f.row.coachingState.conversation.messages.at(-1).content, prefix)
 assert.equal(reply.content, prefix)
})

const equationHint = ['观察', '方程 $3x-', '5=16$', '：要让左边只剩含 $', 'x$ 的项，等号两边应同时进行什么运算？']
const hintQuestion = '要让左边只剩含 x 的项，等号两边应同时进行什么运算？'
const fallbackHint = '题目中哪个已知条件能帮助你确定下一步？'
for (const stage of ['guide', 'explain']) for (const agent of [false, true]) test('已有学习地图时，' + stage + ' 只提示当前一步，拦截追加答案并只保存短提示（' + (agent ? 'Agent' : '普通') + '）', async () => {
 const f = fixture()
 f.row.coachingState.phase = 'guide'
 f.row.question.title = '展开 (x−7)²'
 const map = '学习地图：先观察中间项，再核对常数项。'
 f.ai.discussLearningStream = async function* () { yield map }
 await f.command('conversation_send', { stage: 'guide', message: '请生成学习地图。' })
 if (stage === 'explain') await f.command('conversation_stage', { stage: 'guide', targetStage: stage, message: '' })

 const model: any = { id: 7, isActive: 1, provider: 'openai', modelCode: 'synthetic', capability: 'chat' }
 const revision = 'a'.repeat(64)
 model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
  verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic', evidence: syntheticAgentEvidence('synthetic') }
 const requests: any[] = [], deltas: string[] = []
 const hint = '中间项的符号是什么？'
 const port = { stream: async function* (request: any) {
  requests.push(request)
  yield { model: 'synthetic', content: hint }
  yield { model: 'synthetic', content: '答案是 x²−14x+49。', finishReason: 'stop' }
 } }
 const provider = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any,
  {} as any, port as any, new ChatGatewayRouting(true, { 'openai:synthetic': 'coach' }))
 const service = new StudentUploadedWrongQuestionService(f.prisma, provider)
 await service.learningAction(8, 7, { action: 'conversation_send', stage, requestId: stage + '-hint',
  message: '给点提示但不要告诉我答案。只提示当前一步。', ...(agent ? { agentUiVersion: 2 } : {}) },
  { signal: new AbortController().signal, onDelta: text => deltas.push(text) })
 const { conversation } = await service.coaching(8, 7) as any
 assert.equal(requests.length, 1)
 assert.equal(requests[0].expectedRouteRevision === revision, agent)
 assert.deepEqual(deltas, [hint])
 assert.equal(conversation.messages.at(-1).content, hint)
 assert.equal(conversation.messages.at(-3).content, map)
 assert.equal(conversation.stage, stage)
 assert.equal(conversation.practiceSubmissions, undefined)
 assert.match(requests[0].messages[0].content, /本轮是只给提示的请求/)
 assert.equal(requests[0].tools?.length || 0, 0)
})

for (const [route, message, chunks, expected, interrupted] of [
 ['普通', '给点提示但不要告诉我答案', equationHint, hintQuestion],
 ['Agent', '给点提示但不要告诉我答案', equationHint, hintQuestion],
 ['普通', '给点提示', ['观察等号左边，', '哪一项不含未知数？'], '观察等号左边，哪一项不含未知数？'],
 ['普通', '提示一下', ['观察方程 3x−5=16：', hintQuestion, '解得 x=7。'], hintQuestion],
 ['Agent', '只给提示', ['观察方程 \\(3x-5=16\\)：要让左边只剩含 \\(x\\) 的项，等号两边应同时进行什么运算？'], hintQuestion],
 ['普通', '给我一个小提示', ['答案是：', '7，对吗？'], fallbackHint],
 ['Agent', '给我一点点提示', ['正确选项是：', 'B 吗？'], fallbackHint],
 ['普通', '只要提示，不要答案', ['x 是不是 ', '7？'], fallbackHint],
 ['Agent', '能提示我一下吗？', ['把 7 代入原式后，', '等号成立吗？'], fallbackHint],
 ['普通', '我不会，不要说答案', ['先两边加 5，再除以 3，', '得到 7，对吗？'], fallbackHint],
 ['普通', '能提示我一下吗？', ['观察句子，哪个词提示了动作发生的时间？'], '观察句子，哪个词提示了动作发生的时间？'],
 ['Agent', '给我一个小提示', ['诗句中哪些词写出了色彩？'], '诗句中哪些词写出了色彩？'],
 ['Agent', '只要提示，不要答案', ['图中 $y$ 轴表示哪个量？'], '图中 y 轴表示哪个量？'],
 ['Agent', '给点提示', ['答案是七，', '你能说说为什么吗？'], fallbackHint],
 ['普通', '给点提示', ['把七代入原式后，', '等号是否成立？'], fallbackHint],
 ['Agent', '只给提示', ['你能找出题目给出的单位吗？'], '你能找出题目给出的单位吗？'],
 ['普通', '给点提示', ['你能看出七就是方程的解吗？'], fallbackHint],
 ['普通', '只给提示', ['你发现这个方程的解是负七了吗？'], fallbackHint],
 ['Agent', '提示一下', ['你能看出这个结果为负七吗？'], fallbackHint],
 ['Agent', '只给提示', ['你发现第二项才正确了吗？'], fallbackHint],
 ['Agent', '给我一个小提示', ['你发现第一个选项是对的，为什么？'], fallbackHint],
 ['普通', '只给提示', ['你能看出等号两边有什么共同点吗？'], '你能看出等号两边有什么共同点吗？'],
 ['Agent', '给点提示', ['三角形中哪两条边已知？'], '三角形中哪两条边已知？'],
 ['普通', '提示一下', ['哪一项是常数项？'], '哪一项是常数项？'],
 ['Agent', '给点提示', ['哪一个选项是题干提及的条件？'], '哪一个选项是题干提及的条件？'],
 ['普通', '只提示我下一步怎么想，不要直接告诉我答案。', ['图上距离乘比例尺后，', '得到的是以什么为单位的长度？'], fallbackHint],
 ['Agent', '只提示这一步怎么做', ['把路程除以速度后，得到哪个量？'], fallbackHint],
 ['普通', '只提示下一步', ['比例尺表示哪两个距离的比？'], '比例尺表示哪两个距离的比？'],
 ['Agent', '只提示下一步', ['乘客下车后，车上还剩多少人？'], '乘客下车后，车上还剩多少人？'],
 ['普通', '只给提示', ['$x=', '7$'], fallbackHint],
 ['Agent', '提示一下', ['正确答案是七吗？'], fallbackHint],
 ['普通', '我不会', ['请仔细观察这道变式题的所有已知条件并逐一核对左右两边各项的位置，你会先处理哪一项？'], fallbackHint],
 ['Agent', '给点提示', ['先看方程 $3x-', '5='], '', true],
 ['普通', '我不会做', ['观察方程 3x−', '5='], '', true],
 ['普通', '不要提示，请讲解这道题', equationHint, equationHint.join('')],
] as const) {
 test(`练习回复在每次推送、保存和重进时只对提示过滤泄露内容（${route}，${message}，${chunks[0]}）`, async () => {
  const f = fixture()
  const card = '[AI_COACH_QUESTION]' + JSON.stringify({ id: 'linear-equation', type: 'open', stem: '解方程 3x-5=16。' }) + '[/AI_COACH_QUESTION]'
  f.ai.discussLearningStream = async function* () { yield card }
  await f.command('conversation_send', { message: '请出一道变式题' })
  assert.equal(f.row.coachingState.conversation.messages.at(-1).content, card)

  const saved: string[] = [], pushed: string[] = []
  const update = f.prisma.wrongQuestion.updateMany
  f.prisma.wrongQuestion.updateMany = async (args: any) => {
   const result = await update(args)
   if (result.count) saved.push(f.row.coachingState.conversation.messages.at(-1).content)
   return result
  }
  const calls: string[] = []
  async function* model(name: string) {
   calls.push(name)
   yield* chunks
   if (interrupted) throw new Error('synthetic equation interruption')
  }
  f.ai.discussLearningStream = () => model('普通')
  f.ai.prepareConversationAgent = async () => ({ binding: {} })
  f.ai.runConversationAgent = async function* () {
   for await (const text of model('Agent')) yield { type: 'text_delta', text }
   yield { type: 'completed', waiting: false }
  }
  const pending = f.service.learningAction(8, 7, { action: 'conversation_send', stage: 'practice', message, requestId: 'equation-hint',
   ...(route === 'Agent' ? { agentUiVersion: 2 } : {}) },
   { signal: new AbortController().signal, onDelta: text => pushed.push(text) })
  if (interrupted) await assert.rejects(pending, /synthetic equation interruption/)
  else await pending
  const { conversation } = await f.service.coaching(8, 7) as any
  assert.deepEqual(calls, [route])
  let displayed = ''
  for (const delta of pushed) { displayed += delta; assert.ok(expected.startsWith(displayed), `已推送：${displayed}`) }
  for (const content of saved) assert.ok(expected.startsWith(content), `已保存：${content}`)
  assert.equal(displayed, expected)
  assert.equal(saved.at(-1), expected)
  assert.equal(conversation.messages.at(-1).status, interrupted ? 'failed' : 'complete')
  assert.equal(conversation.messages.at(-1).content, expected)
  assert.equal(conversation.messages.at(-3).content, card)
  assert.equal(conversation.practiceSubmissions, undefined)
 })
}

for (const legacy of [false, true]) test('错题互动卡补充请求提示后中断，重试沿用原提示范围且只提交一次' + (legacy ? '（旧版残留方程）' : ''), async t => {
 const key = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
 const previous = process.env[key]
 t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
 process.env[key] = 'true'
 const f = fixture()
 const model: any = { id: 7, isActive: 1, provider: 'openai', modelCode: 'synthetic', capability: 'chat' }
 model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: 'a'.repeat(64), configFingerprint: modelAgentFingerprint(model),
  verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic', evidence: syntheticAgentEvidence('synthetic') }
 const card = { layout: 'stack', blocks: [{ id: 'difficulty', type: 'choice', purpose: 'diagnostic', prompt: '卡在哪一步？',
  options: [{ id: 'sign', label: '符号' }, { id: 'calc', label: '计算' }], allowNotes: true }] }
 const requests: any[][] = []
 const port = { stream: async function* (request: any) {
  requests.push(structuredClone(request.messages))
  yield { model: 'synthetic', content: '' }
  if (requests.length === 1) {
   yield { content: '', toolCallDeltas: [{ index: 0, id: 'diagnostic-card', function: { name: 'present_learning_ui', arguments: JSON.stringify(card) } }] }
   yield { content: '', finishReason: 'tool_calls' }
  } else if (requests.length === 2) {
   yield { content: '先看' }
   throw new Error('synthetic hint interruption')
  } else {
   assert.equal(requests.length, 3)
   yield { content: '中间项的符号是什么？', finishReason: 'stop' }
  }
 } }
 const provider = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any,
  {} as any, port as any, new ChatGatewayRouting(true, { 'openai:synthetic': 'coach' }))
 f.ai.prepareConversationAgent = provider.prepareConversationAgent.bind(provider)
 const initialContent: (string | undefined)[] = []
 f.ai.runConversationAgent = (agent: any, run: any) => {
  initialContent.push(run.initialContent)
  return provider.runConversationAgent(agent, run)
 }
 await f.command('conversation_send', { message: '帮我找出卡点', requestId: 'hint-diagnostic', agentUiVersion: 2 })
 const presentationId = f.row.coachingState.conversation.messages.at(-1).agentState.ui.presentations[0].id
 const requestId = 'hint-submission'
 const submit = (stream?: Parameters<typeof f.service.learningAction>[3]) => f.service.learningAction(8, 7, {
  action: 'conversation_send', stage: 'practice', requestId, message: '我的回答已通过卡片提交。', agentUiVersion: 2,
  agentSubmission: { version: 2, requestId, presentationId, answers: [{ blockId: 'difficulty', optionId: 'sign', notes: '给点提示' }] } }, stream)
 await assert.rejects(submit, /synthetic hint interruption/)
 const failed = structuredClone(f.row.coachingState.conversation.messages.at(-1))
 assert.equal(failed.status, 'failed')
 assert.equal(failed.content, '先看')
 const stale = '观察方程 $3x-'
 if (legacy) f.row.coachingState.conversation.messages.at(-1).content = stale
 const prefix = legacy ? '' : '先看'
 const accepted: string[] = [], deltas: string[] = []
 await submit({ signal: new AbortController().signal, onAccepted: state => accepted.push(state.messages.at(-1)!.content),
  onDelta: text => deltas.push(text) })
 assert.deepEqual(accepted, [prefix])
 assert.equal(initialContent.at(-1), prefix)
 assert.deepEqual(deltas, ['中间项的符号是什么？'])
 const saved = f.row.coachingState.conversation.messages
 const reply = saved.at(-1)
 assert.equal(reply.id, failed.id)
 assert.notEqual(reply.agentState.runId, failed.agentState.runId)
 assert.equal(reply.status, 'complete')
 assert.equal(reply.content, prefix + '中间项的符号是什么？')
 const reread = (await f.service.coaching(8, 7) as any).conversation
 assert.equal(reread.messages.at(-1).content, accepted[0] + deltas.join(''))
 assert.equal(reread.practiceSubmissions, undefined)
 assert.equal(saved.filter((m: any) => m.requestId === requestId).length, 1)
 assert.equal(saved[1].agentState.ui.presentations[0].submissions.length, 1)
 assert.equal(saved[1].agentState.receipts.length, 1)
 assert.equal(requests.length, 3)
 assert.match(requests[1].at(-1).content, /补充：给点提示$/)
 assert.match(requests[2].at(-1).content, /上次回复中断/)
 assert.ok(!requests[2].some(m => m.role === 'assistant' && m.content?.includes(stale)))
 if (!legacy) assert.ok(requests[2].some(m => m.role === 'assistant' && m.content === '先看'))
 for (const messages of requests.slice(1)) {
  assert.equal(messages.filter(m => m.role === 'tool' && m.tool_call_id === 'diagnostic-card').length, 1)
  assert.deepEqual(messages[0].content.match(/OUT-\d{2}/g), ['OUT-01', 'OUT-04', 'OUT-15', 'OUT-17', 'OUT-18'])
 }
})

for (const type of ['single_choice', 'multiple_choice', 'true_false'] as const) {
 test(`wrong-question ID ${type} stores independent proof and grades the same answer 20 times without a model`, async () => {
  const f = fixture()
  const sets = {
   single_choice: { stem: '下列哪一个是偶数？', options: ['3', '4', '5'], checked: ['B'], answer: 'B', wrong: 'A' },
   multiple_choice: { stem: '下列哪些数大于三？', options: ['5', '3', '7'], checked: ['A', 'C'], answer: 'C,A', wrong: 'A' },
   true_false: { stem: '判断：鲸属于哺乳动物。', options: [], checked: ['正确'], answer: '正确', wrong: '错误' },
  }
  const scenario = sets[type]
  const task = { id: 'verified-native-card', type, stem: scenario.stem,
   ...(scenario.options.length ? { options: scenario.options.map((text, index) => ({ label: 'ABC'[index], text })) } : {}) }
  const modelCalls: string[] = []
  const provider = new StudentWrongQuestionAiAnalysisService({
   aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'controlled-wrong-id', connectionStatus: 1 }] },
   $executeRaw: async () => 1,
  } as any, {} as any, { complete: async (input: any) => {
   modelCalls.push('verify')
   const question = JSON.parse(input.messages.at(-1).content)
   assert.equal(question.prompt, task.stem)
   assert.doesNotMatch(JSON.stringify(question), /studentAnswer|creator-draft-incorrect|rubric/)
   return { content: JSON.stringify({ optionChecks: question.options.map(({ label }: { label: string }) => ({ label, correct: scenario.checked.includes(label) })) }) }
  } } as any, { enabled: true, resolve: () => 'controlled-wrong-id' } as any)
  f.ai.verifyConversationObjectiveCard = provider.verifyConversationObjectiveCard?.bind(provider)
  f.ai.discussLearningStream = async function* () {
   modelCalls.push('generate')
   yield '请独立作答。\n[AI_COACH_QU'
   yield 'ESTION]' + JSON.stringify({ ...task, answer: 'creator-draft-incorrect' }) + '[/AI_COACH_QUESTION]'
  }
  f.ai.assessConversationCard = async (asked: CoachTask, answer: string) => {
   modelCalls.push('independent-legacy')
   assert.equal(asked.id, task.id)
   assert.equal('answer' in asked, false)
   return { verdict: 'unclear', quote: answer, feedback: '题目还缺少独立证据。' }
  }
  const deltas: string[] = []
  await f.service.learningAction(8, 7, { action: 'conversation_send', stage: 'practice', message: '请出这一类题。', requestId: 'native-objective-generate' }, {
   onDelta: delta => deltas.push(delta), signal: new AbortController().signal,
  })
  const snapshot = (await f.service.coaching(8, 7) as any).conversation
  const frozen = structuredClone(f.row.coachingState)
  const generated = snapshot.messages.at(-1)
  assert.ok(generated.content.includes(task.id))
  assert.doesNotMatch(deltas.join(''), /AI_COACH_QU|verified-native-card/)
  assert.doesNotMatch(JSON.stringify(generated), /objectiveVerification|fingerprint|creator-draft-incorrect/)
  const privateProof = frozen.conversation.messages.at(-1).objectiveVerification
  assert.equal(privateProof?.answer, scenario.checked.join(','))
  assert.match(privateProof.fingerprint, /^[a-f0-9]{64}$/)
  assert.ok(Number.isFinite(Date.parse(privateProof.verifiedAt)))
  assert.equal(privateProof.explanation, undefined)
  assert.deepEqual(modelCalls, ['generate', 'verify'])

  const submit = async (answer: string, requestId: string) => {
   f.row.coachingState = structuredClone(frozen)
   await f.command('conversation_send', { requestId, message: '[AI_COACH_ANSWER]' + JSON.stringify({
    questionId: task.id, questionMessageId: generated.id, questionType: task.type, answer,
   }) + '[/AI_COACH_ANSWER]' })
   const reloaded = (await f.service.coaching(8, 7) as any).conversation
   assert.equal(reloaded.practiceSubmissions.length, 1)
   assert.equal(reloaded.practiceSubmissions[0].answer, answer)
   assert.equal(reloaded.practiceSubmissions[0].questionMessageId, generated.id)
   return reloaded
  }
  for (let index = 0; index < 20; index++) {
   const reread = await submit(scenario.answer, `verified-native-check-${index}`)
   assert.equal(reread.practiceSubmissions[0].verdict, 'correct')
   assert.equal(reread.canComplete, true)
  }
  assert.equal((await submit(scenario.wrong, 'verified-native-incorrect')).practiceSubmissions[0].verdict, 'incorrect')
  assert.deepEqual(modelCalls, ['generate', 'verify'])
  frozen.conversation.messages.at(-1).content = generated.content.replace(scenario.stem, '题干已修订。' + scenario.stem)
  assert.equal((await submit(scenario.answer, 'verified-native-stale')).practiceSubmissions[0].verdict, 'unclear')
  assert.deepEqual(modelCalls, ['generate', 'verify', 'independent-legacy'])
 })
}

for (const [wording, stem] of [
 ['说明理由', '判断：鲸是哺乳动物，并说明理由。'],
 ['说说理由', '判断：鲸是哺乳动物，并说说理由。'],
 ['explain why', 'Judge whether whales are mammals and explain why.'],
]) for (const requireReason of [false, undefined]) {
 test(`wrong-question ID honors the written reason (${wording}) when the model flag is ${requireReason ?? 'absent'}`, async () => {
  const f = fixture()
  const task = { id: 'native-judgment-for-reason', type: 'true_false' as const, stem, requireReason }
  const rawCard = '[AI_COACH_QUESTION]' + JSON.stringify(task) + '[/AI_COACH_QUESTION]'
  const historicalProof = objectivePracticeVerification({ prompt: task.stem, answer: '', rubric: '', questionType: task.type,
   responseMode: 'judgment', requireReason, options: ['正确', '错误'].map(label => ({ label, content: label })),
  }, task.type, '正确')
  let verificationCalls = 0, assessmentCalls = 0
  f.ai.discussLearningStream = async function* () { yield rawCard }
  f.ai.verifyConversationObjectiveCard = async () => { verificationCalls++; return historicalProof }
  const justified = JSON.stringify({ answers: [{ id: 'answer', value: '正确' }], reason: '鲸用肺呼吸并哺育幼崽。' })
  f.ai.assessConversationCard = async (asked: CoachTask, answer: string) => {
   assessmentCalls++
   assert.equal(asked.type, 'true_false')
   assert.equal((asked as typeof task).requireReason, true)
   assert.equal(answer, justified)
   return { verdict: 'correct', quote: answer, feedback: '有独立理由支持判断。' }
  }
  await f.command('conversation_send', { message: '请出一道需要解释理由的判断题。', requestId: 'native-reason-generate' })
  const original = structuredClone(f.row.coachingState)
  const questionMessageId = original.conversation.messages.at(-1).id
  const submit = (answer: string, requestId: string) => f.command('conversation_send', { requestId,
   message: '[AI_COACH_ANSWER]' + JSON.stringify({ questionId: task.id, questionMessageId, questionType: task.type, answer }) + '[/AI_COACH_ANSWER]',
  })
  for (const history of [false, true]) {
   f.row.coachingState = structuredClone(original)
   const stored = f.row.coachingState.conversation.messages.at(-1)
   if (history) {
    stored.content = rawCard
    stored.objectiveVerification = historicalProof
   }
   const before = structuredClone(f.row.coachingState)
   const loaded = (await f.service.coaching(8, 7) as any).conversation
   await assert.rejects(submit('正确', `native-reason-bare-${history}`), /完整答案和理由/)
   assert.deepEqual(f.row.coachingState, before, 'reading and a rejected bare answer preserve the prior card')
   assert.equal(assessmentCalls, history ? 1 : 0)
   const rendered = taskFromMessage(loaded.messages.at(-1).content)
   assert.ok(rendered?.type === 'true_false')
   assert.equal(rendered.requireReason, true, 'new and historical cards let the student enter a reason')
   assert.equal(loaded.messages.at(-1).objectiveVerification, undefined)
   if (!history) assert.equal(stored.objectiveVerification, undefined)
   await submit(justified, `native-reason-valid-${history}`)
   const submitted = (await f.service.coaching(8, 7) as any).conversation.practiceSubmissions
   assert.equal(submitted.length, 1)
   assert.equal(submitted[0].answer, justified)
   assert.equal(submitted[0].verdict, 'correct')
  }
  assert.equal(verificationCalls, 0)
  assert.equal(assessmentCalls, 2)
 })
}

test('wrong-question ID keeps rejected cards private and makes at most one replacement', async () => {
 for (const acceptsReplacement of [true, false]) {
  const f = fixture()
  const generated: string[] = [], verified: string[] = [], deltas: string[] = []
  f.ai.discussLearningStream = async function* () {
   const id = generated.length ? 'replacement-card' : 'ambiguous-card'
   generated.push(id)
   yield '请独立作答。\n[AI_COACH_QUESTION]' + JSON.stringify({ id, type: 'single_choice', stem: '选出结果为 4 的算式。',
    options: [{ label: 'A', text: '2+2' }, { label: 'B', text: id === 'ambiguous-card' ? '3+1' : '3+2' }],
   }) + '[/AI_COACH_QUESTION]'
  }
  f.ai.verifyConversationObjectiveCard = async (task: CoachTask) => {
   verified.push(task.id)
   if (!acceptsReplacement || task.id === 'ambiguous-card') return
   const question = objectiveDialogueQuestion(task)!
   return objectivePracticeVerification(question, 'single_choice', 'A')
  }
  await f.service.learningAction(8, 7, { action: 'conversation_send', stage: 'practice', message: '请出一道题。', requestId: 'native-ambiguous-recovery' }, {
   onDelta: delta => deltas.push(delta), signal: new AbortController().signal,
  })
  const reread = (await f.service.coaching(8, 7) as any).conversation
  const content = reread.messages.at(-1).content
  assert.deepEqual(generated, ['ambiguous-card', 'replacement-card'])
  assert.deepEqual(verified, generated)
  assert.doesNotMatch(deltas.join(''), /AI_COACH_QUESTION|ambiguous-card|replacement-card/)
  assert.doesNotMatch(content, /ambiguous-card/)
  assert.match(content, acceptsReplacement ? /replacement-card/ : /继续讨论或换一道练习/)
  assert.equal(reread.canComplete, false)
  assert.equal(!!f.row.coachingState.conversation.messages.at(-1).objectiveVerification, acceptsReplacement)
 }
})
test('完成本题要求持久正确提交，退出聊天与自然语言正确不算完成', async () => {
 const f=fixture()
 await f.command('conversation_send',{message:'我答对了'})
 await assert.rejects(f.command('conversation_complete',{message:''}),/先完成并答对/)
 await f.command('conversation_end',{message:''})
 assert.equal(f.row.coachingState.conversation.completion,undefined)
 f.row.coachingState.conversation.practiceSubmissions=[{questionMessageId:'exercise',questionId:'variant',questionType:'fill_blank',answer:'4',requestId:'submitted-variant',verdict:'incorrect',quote:'4',feedback:'不正确'}]
 await assert.rejects(f.command('conversation_complete',{message:''}),/先完成并答对/)
 f.row.coachingState.conversation.practiceSubmissions[0].verdict='correct'
 const body={action:'conversation_complete',requestId:'complete-stable-request',stage:'practice',message:''}
 const saved:any=await f.service.learningAction(8,7,body)
 assert.ok(saved.conversation.completion.completedAt)
 const again:any=await f.service.learningAction(8,7,body)
 assert.deepEqual(again.conversation.completion,saved.conversation.completion)
 assert.equal(f.row.isMastered,undefined)
 assert.equal(f.row.wrongCount,undefined)
 await assert.rejects(f.service.learningAction(8,7,{...body,message:'changed'}),/同一请求的内容不能改变/)
 await assert.rejects(f.service.learningAction(9,7,body),/错题不存在/)
 assert.deepEqual((await f.service.coaching(8,7) as any).conversation.completion,saved.conversation.completion)
})
test('collected photo conversations use only their crop and official routes in every stage and collection',async()=>{
 const f=fixture()
 const data=await sharp({create:{width:8,height:16,channels:3,background:'white'}}).png().toBuffer()
 const candidate={status:'collected',session:null,regions:[{pageId:'page',rect:{x:0,y:8,width:8,height:8}}],batch:{pages:[{id:'page',width:8,height:16,mimeType:'image/png',data}]}}
 f.prisma.photoStudyCandidate={findFirst:async({where}:any)=>where.wrongQuestionId===7&&where.batch.userId===8?candidate:null}
 const flags:boolean[]=[]
 f.ai.discussLearningStream=async function*(input:any,_signal:any,official:boolean){flags.push(official);const parts=input.messages.flatMap((m:any)=>Array.isArray(m.content)?m.content:[]);const image=parts.find((p:any)=>p.type==='image_url');assert.ok(image);assert.equal((await sharp(Buffer.from(image.image_url.url.split(',')[1],'base64')).metadata()).height,8);yield '已保存的辅导。'}
 for(const stage of ['guide','explain','practice','review']){
  const before=(f.row.coachingState.conversation?.stage||'practice')
  await f.command('conversation_stage',{stage:before,targetStage:stage})
  await f.command('conversation_send',{stage,message:'请解释条件'})
 }
 f.ai.readCoachingImage=async(_image:any,_input:any,official:boolean)=>{flags.push(official);return {transcription:'裁片原题'}}
 f.ai.collectWrongQuestionConversation=async(_input:any,official:boolean)=>{flags.push(official);return {summary:'待核对',items:[]}}
 f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}]
 await f.command('conversation_end',{stage:'review'})
 await f.service.collectConversations()
 assert.deepEqual(flags,[true,true,true,true,true,true])
 assert.equal(f.row.coachingState.conversation.collection.status,'complete')
})
test('whole-page intake sends only the collected question material to the coach', async () => {
 const pageId = '5d6bb92f-e468-41df-8987-7e24dce65d1c', supplementId = 'bfe518bd-16f9-48cf-a07c-4bd8cb9082c1', id = '266c403d-0eae-4aa2-a741-14fb84bf0999'
 const data = await sharp({ create: { width: 26, height: 32, channels: 3, background: 'white' } }).png().toBuffer()
 const region = (page: string, y: number, width: number, height: number) => ({ pageId: page, rect: { x: 0, y, width, height } })
 const source = { kind: 'whole_page', pageId, questionKey: 'question-4', questionNo: '4' }
 const frame = region(pageId, 24, 18, 4)
 const narrowed = region(pageId, 22, 23, 8)
 const diagram = { ...region(supplementId, 8, 15, 5), role: 'material' }
 const pageScope = { ...region(pageId, 0, 26, 32), role: 'stem' }
 const cases = [
  { title: 'no trusted frame', regions: [], expected: undefined },
  { title: 'full-page capture scope', regions: [pageScope], expected: undefined },
  { title: 'confirmed question frame', regions: [pageScope], frames: [frame], expected: [18, 4] },
  { title: 'single candidate in a confirmed manual scope', regions: [narrowed], scope: narrowed.rect, visible: [id], expected: [23, 8] },
  { title: 'multiple candidates sharing a manual scope', regions: [narrowed], scope: narrowed.rect, visible: [id, supplementId], expected: undefined },
  { title: 'persisted frame and explicit cross-page diagram', regions: [pageScope, diagram, diagram], saved: [frame], expected: [18, 9] },
  { title: 'explicit diagram without a trusted stem', regions: [pageScope, diagram], expected: [15, 5] },
  { title: 'bounded combined material', regions: [pageScope, ...Array.from({ length: 19 }, (_, index) => ({ ...region(supplementId, index, 15, 1), role: 'material' }))], saved: [frame, region(pageId, 5, 20, 5)], expected: [18, 23] },
 ]
 for (const scenario of cases) {
  for (const entry of ['conversation', 'learning-map', 'streamed-learning-map']) {
   const f = fixture()
   f.row.coachingState = { version: 0, phase: 'guide', messages: [] }
   f.row.question.title = '解方程 x + 3 = 8'
   const candidate = { id, status: 'collected', session: null, regions: scenario.regions, source: { ...source, displayRegions: scenario.saved }, batch: { pages: [
    { id: pageId, width: 26, height: 32, mimeType: 'image/png', data, agentState: { status: 'ready', requestId: 'recognized-page', deadlineAt: new Date().toISOString(), region: scenario.scope, visibleCandidateIds: scenario.visible || [id], questionFrames: scenario.frames ? [{ candidateId: id, regions: scenario.frames }] : undefined } },
    { id: supplementId, width: 26, height: 32, mimeType: 'image/png', data },
   ] } }
   f.row.photoStudyCandidate = { source: candidate.source, regions: candidate.regions }
   f.prisma.photoStudyCandidate = { findFirst: async ({ where }: any) => where.wrongQuestionId === 7 && where.batch.userId === 8 ? candidate : null }
   let modelCalls = 0
   let receivedImage: Array<number | undefined> | undefined
   async function captureImage(image?: Buffer) {
    modelCalls++
    if (image) { const { width, height } = await sharp(image).metadata(); receivedImage = [width, height] }
   }
   if (entry === 'conversation') {
    f.ai.prepareConversationAgent = async (input: any) => {
     assert.equal(input.photoStudyOrigin, true)
     assert.match(input.messages[0].content, /解方程 x \+ 3 = 8/)
     const attachment = input.messages.flatMap((message: any) => Array.isArray(message.content) ? message.content : []).find((part: any) => part.type === 'image_url')
     await captureImage(attachment && Buffer.from(attachment.image_url.url.split(',')[1], 'base64'))
     return null
    }
    f.ai.discussLearningStream = async function* (_input: any, _signal: unknown, official: boolean) {
     assert.equal(official, true)
     yield '第4题的解法保留在这道题的会话中。'
    }
    const result: any = await f.command('conversation_send', { stage: 'guide', message: '请生成学习地图。', requestId: 'whole-page-map', agentUiVersion: 1 })
    assert.equal(result.conversation.messages.at(-1).status, 'complete')
    assert.equal((await f.service.coaching(8, 7) as any).conversation.messages.at(-1).content, '第4题的解法保留在这道题的会话中。')
   } else if (entry === 'learning-map') {
    f.ai.learningMap = async (reference: any, official: boolean, image?: { data: Buffer }) => {
     assert.equal(official, true); assert.equal(reference.title, f.row.question.title)
     await captureImage(image?.data); return '只讲这一题。'
    }
    await f.service.prepareLearningMap(8, 7)
    assert.equal(f.row.coachingState.learningMap.content, '只讲这一题。')
   } else {
    f.ai.learningMapStream = async function* (reference: any, official: boolean, _signal: unknown, _observation: unknown, image?: { data: Buffer }) {
     assert.equal(official, true); assert.equal(reference.title, f.row.question.title)
     await captureImage(image?.data); yield { type: 'completed', content: '只讲这一题。' }
    }
    for await (const event of f.service.prepareLearningMapStream(8, 7)) assert.equal(event.type, 'completed')
    assert.equal(f.row.coachingState.learningMap.content, '只讲这一题。')
   }
   assert.equal(modelCalls, 1)
   assert.deepEqual(receivedImage, scenario.expected, `${entry}: ${scenario.title}`)
   if (scenario.title === 'no trusted frame') {
    const original = await f.service.sourceImage(8, 7)
    assert.ok(original.data.equals(data), 'the public image is still the original private page')
   }
  }
 }
})
test('wrong-question conversations distinguish the original student answer from the reference answer', async () => {
 for (const referenceAnswer of ['500 米', '']) {
  const f = fixture()
  f.row.coachingState = { version: 0, phase: 'guide', messages: [] }
  f.row.question.title = '学校到公园 200 米，公园到图书馆 300 米，学校到图书馆共多少米？'
  f.row.userAnswer = '400 米'
  f.row.correctAnswer = referenceAnswer
  const pageId = '5d6bb92f-e468-41df-8987-7e24dce65d1c'
  const candidate = {
   status: 'collected',
   session: null,
   source: { kind: 'whole_page', pageId, questionKey: 'question-4', questionNo: '4' },
   regions: [],
   batch: { pages: [{ id: pageId, width: 8, height: 16, mimeType: 'image/png', data: Buffer.alloc(0) }] },
  }
  f.prisma.photoStudyCandidate = { findFirst: async () => candidate }
  const preparedContexts: string[] = []
  f.ai.prepareConversationAgent = async (input: any) => {
   assert.equal(input.photoStudyOrigin, true)
   preparedContexts.push(input.messages[0].content)
   return null
  }
  const result = await f.command('conversation_send', { stage: 'guide', message: '请讲解本题，说明我当时的答案与参考答案。', agentUiVersion: 1 })
  assert.equal(result.conversation.messages.at(-1).status, 'complete')
  assert.equal(preparedContexts.length, 1)
  assert.equal(f.calls.length, 1)
  const prompt = preparedContexts[0]
  assert.equal(f.calls[0].messages[0].content, prompt)
  const context = JSON.parse(prompt.slice(prompt.indexOf('{')))
  assert.equal(context.title, f.row.question.title)
  assert.equal(context.studentOriginalAnswer, '400 米')
  assert.equal(context.referenceAnswer, referenceAnswer || null)
  assert.match(prompt, /不得用学生原作答填补参考答案/)
  assert.match(prompt, /不用于当前变式判分/)
  assert.equal(f.row.userAnswer, '400 米')
  assert.equal(f.row.correctAnswer, referenceAnswer)
 }
})
test('the original page remains available to direct photo-study sessions outside collection', async () => {
 const pageId = '5d6bb92f-e468-41df-8987-7e24dce65d1c'
 const target = { kind: 'photo-session' as const, id: '266c403d-0eae-4aa2-a741-14fb84bf0999' }
 const data = await sharp({ create: { width: 26, height: 32, channels: 3, background: 'white' } }).png().toBuffer()
 for (const mode of ['teacher', 'collect', 'solve']) {
  const candidate = { id: target.id, source: { kind: 'whole_page', pageId, questionKey: 'question-4', questionNo: '4' }, regions: [], batch: { mode, pages: [{ id: pageId, mimeType: 'image/png', width: 26, height: 32, data }] } }
  const prisma = { photoStudySession: { findFirst: async ({ where }: any) => where.id === target.id && where.userId === 8 && where.candidate.batch.userId === 8 ? { candidate } : null } }
  const store = new PrismaQuestionCoachingStore(prisma as any, {} as any)
  const original = await store.readSourceImage(8, target)
  const teaching = await store.readSourceImage(8, target, 'coaching-model')
  assert.ok(original.data.equals(data))
  assert.deepEqual(teaching?.data, mode === 'collect' ? undefined : data, mode)
 }
})
test('photo collector forwards official-only policy to its existing validated model boundary',async()=>{
 const {StudentWrongQuestionAiAnalysisService}=await import('../src/student/student-wrong-question-ai-analysis.service')
 const ai:any=new StudentWrongQuestionAiAnalysisService({} as any,{} as any,{} as any,{} as any)
 const flags:any[]=[]
 ai.learningJson=async(...args:any[])=>{flags.push(args[6]);return {summary:'待核对',items:[]}}
 const input={sessionId:'wrong-question:7',wrongQuestionId:7,previousSummary:'',messages:[],coveredMessageIds:[]}
 await ai.collectWrongQuestionConversation(input,true)
 await ai.collectWrongQuestionConversation(input)
 assert.deepEqual(flags,[true,false])
})
test('photo session authority and uncollected candidates reject natural commands without writes',async()=>{
 for(const photo of [{status:'collected',session:{id:'session'}},{status:'ready',session:null}]){
  const f=fixture();f.prisma.photoStudyCandidate={findFirst:async()=>photo}
  f.prisma.photoStudySession={findFirst:async()=>photo.session ? {id:photo.session.id,userId:8,revision:0,coachingState:{},candidate:{...photo,card:{title:'原题',correctAnswer:''},regions:[]}} : null}
  const before=JSON.stringify(f.row)
  await assert.rejects(f.command('conversation_stage',{targetStage:'explain'}),/拍题四步辅导/)
  assert.equal(JSON.stringify(f.row),before);assert.equal(f.calls.length,0)
 }
})
test('natural practice streams and saves plain speech despite legacy pending JSON',async()=>{
 const f=fixture(), chunks:string[]=[]
 const body={action:'conversation_send',stage:'practice',message:'A',requestId:'natural-answer-01'}
 const result:any=await f.service.learningAction(8,7,body,{signal:new AbortController().signal,onDelta:chunk=>chunks.push(chunk)})
 assert.equal(chunks.join(''),'先核对中间项。现在试试 $x^2-4x+4$。')
 assert.equal(result.conversation.messages.at(-1).status,'complete')
 assert.equal(result.conversation.messages.at(-2).content,'A')
 assert.equal(f.calls[0].mode,'practice')
 assert.equal(f.calls[0].messages.at(-1).content,'A')
 const replay:any=await f.service.learningAction(8,7,body)
 assert.deepEqual(replay.conversation.messages,result.conversation.messages)
 assert.equal(f.calls.length,1)
 assert.equal(f.row.isMastered,undefined)
})
for (const mode of ['compatibility', 'agent']) {
 test(`explicit replacement rejects duplicate practice content and reuses the failed request (${mode})`, async () => {
  const f = fixture()
  const stem = '下列哪一项等于 2 + 2？'
  const card = (id: string, choices: string[]) => '请作答。\n[AI_COACH_QUESTION]' + JSON.stringify({
   id, type: 'single_choice', stem, options: choices.map((text, i) => ({ label: 'ABC'[i], text })),
  }) + '[/AI_COACH_QUESTION]'
  let modelCalls = 0, assessments = 0, repairs = 0
  let reply = card('original-card', ['3', '4', '5'])
  async function* model() {
   modelCalls++
   if (!reply) throw new Error('fixture transport failure')
   yield reply
  }
  f.ai.prepareConversationAgent = async () => mode === 'agent' ? { binding: {} } : null
  f.ai.discussLearningStream = model
  f.ai.runConversationAgent = async function* () {
   for await (const text of model()) yield { type: 'text_delta', text }
   yield { type: 'completed', waiting: false }
  }
  f.ai.repairConversationCard = async () => { repairs++; throw new Error('unexpected repair') }
  f.ai.assessConversationCard = async () => { assessments++; throw new Error('unexpected assessment') }
  const send = (message: string, requestId: string) => f.command('conversation_send', { message, requestId, agentUiVersion: 2 })
  const state = async () => (await f.service.coaching(8, 7) as any).conversation
  const cards = (conversation: any) => conversation.messages.filter((m: any) => m.status === 'complete' && m.content.includes('[AI_COACH_QUESTION]'))

  await send('请出一道练习', 'original-practice')
  const original = cards(await state())[0]
  reply = ''
  await assert.rejects(send('换一道', 'replace-practice'), /fixture transport failure/)
  assert.deepEqual(cards(await state()), [original])

  for (const choices of [['3', '4', '5'], ['5', '3', '4']]) {
   reply = card('new-id-same-content', choices)
   await assert.rejects(send('换一道', 'replace-practice'), /重复|同一道/)
   const rejected = await state()
   assert.deepEqual(cards(rejected), [original])
   assert.equal(rejected.messages.at(-1).status, 'failed')
   assert.doesNotMatch(rejected.messages.at(-1).content, /AI_COACH_QUESTION|new-id-same-content/)
  }

  reply = card('same-stem-new-option', ['3', '4', '6'])
  await send('换一道', 'replace-practice')
  const recovered = await state()
  assert.equal(recovered.sessionId, 'wrong-question:7')
  assert.equal(recovered.stage, 'practice')
  assert.equal(recovered.messages.filter((m: any) => m.requestId === 'replace-practice').length, 1)
  assert.deepEqual(cards(recovered).map((m: any) => m.content), [original.content, reply])
  assert.equal(recovered.practiceSubmissions, undefined)
  const callsBeforeReplay = modelCalls
  await send('换一道', 'replace-practice')
  assert.equal(modelCalls, callsBeforeReplay)
  assert.deepEqual(cards(await state()), cards(recovered))

  reply = card('intentional-repeat', ['3', '4', '6'])
  await send('再做这道题', 'repeat-on-purpose')
  assert.equal(cards(await state()).length, 3)
  for (const message of ['给点提示', '图错了', '难一点', '简单一点']) {
   reply = '我们先继续讨论。'
   await send(message, `discussion-${modelCalls}`)
  }
  assert.equal(cards(await state()).length, 3)
  reply = '```geometry\nA=point(0,0)\nB=point(3,0)\nAB=line(A,B)\n```\n' + card('same-text-with-new-diagram', ['3', '4', '6'])
  await send('换一道', 'replace-with-separate-diagram')
  assert.equal(cards(await state()).length, 4)
  assert.equal(repairs, 0)
  assert.equal(assessments, 0)
 })
}
test('ordinary replacement leaves historical standalone tool figures out of the text-only comparison', async () => {
 for (const storedForm of ['agentUi', 'agentState']) {
  const f = fixture()
  const card = (id: string) => '[AI_COACH_QUESTION]' + JSON.stringify({ id, type: 'single_choice',
   stem: '指出图中的线段长。', options: [{ label: 'A', text: '3' }, { label: 'B', text: '4' }],
  }) + '[/AI_COACH_QUESTION]'
  f.ai.discussLearningStream = async function* () { yield card('original-card') }
  await f.command('conversation_send', { message: '请出一道练习' })
  const previous = f.row.coachingState.conversation.messages.at(-1)
  const ui = { version: 2, presentations: [{ id: 'original-diagram', version: 2, layout: 'stack', status: 'active', afterTextOffset: 0, submissions: [],
   blocks: [{ id: 'geometry', type: 'math', format: 'geometry', title: '原题的独立插图', source: 'A=point(0,0)\nB=point(3,0)\nAB=line(A,B)' }],
  }] }
  if (storedForm === 'agentState') previous.agentState = { version: 1, ui, receipts: [], status: 'completed', runId: 'original-figure' }
  else previous.agentUi = ui
  const original = await f.service.coaching(8, 7) as any
  assert.equal(original.conversation.messages.at(-1).agentUi.presentations[0].id, 'original-diagram')

  f.ai.discussLearningStream = async function* () { yield card('independent-text-card') }
  await f.command('conversation_send', { message: '换一道' })
  const changed = await f.service.coaching(8, 7) as any
  assert.equal(changed.conversation.messages.at(-1).status, 'complete')
  assert.match(changed.conversation.messages.at(-1).content, /independent-text-card/)

  f.ai.prepareConversationAgent = async () => ({ binding: {} })
  f.ai.runConversationAgent = async function* (_agent: unknown, run: any) {
   const oldFigure = ui.presentations[0].blocks[0]
   const figure = { ...oldFigure, source: oldFigure.source.replace('3,0', '4,0') }
   const { presentation } = await run.execute({ callId: 'new-figure', name: 'present_learning_ui', inputFingerprint: 'new-figure', signal: run.signal,
    afterTextOffset: 0, input: { layout: 'stack', blocks: [figure] } })
   yield { type: 'ui', presentation }
   yield { type: 'text_delta', text: card('same-text-with-new-tool-figure') }
   yield { type: 'completed', waiting: false }
  }
  await f.command('conversation_send', { message: '换一道', agentUiVersion: 2 })
  const withFigure = await f.service.coaching(8, 7) as any
  assert.equal(withFigure.conversation.messages.at(-1).status, 'complete')
  assert.match(withFigure.conversation.messages.at(-1).content, /same-text-with-new-tool-figure/)
  assert.match(withFigure.conversation.messages.at(-1).agentUi.presentations[0].blocks[0].source, /B=point\(4,0\)/)
 }
})
test('explicit replacement accepts different accompanying rendered diagrams with the same text card', async () => {
 for (const format of ['bare', 'json', 'unlabeled']) {
  const f = fixture()
  const figure = (endY: number) => {
   const source = JSON.stringify({ lines: [{ from: [0, 0], to: [3, endY] }] })
   if (format === 'bare') return source
   const fence = '```'
   return fence + (format === 'json' ? 'json' : '') + '\n' + source + '\n' + fence
  }
  const first = extractMathDiagrams(figure(0)).diagrams
  const next = extractMathDiagrams(figure(2)).diagrams
  assert.equal(first.length, 1, format)
  assert.equal(next.length, 1, format)
  assert.notEqual(first[0], next[0], format)
  const card = (id: string, endY: number) => figure(endY) + '\n\n[AI_COACH_QUESTION]' + JSON.stringify({
   id, type: 'single_choice', stem: '图中哪一项成立？', options: [{ label: 'A', text: '甲' }, { label: 'B', text: '乙' }],
  }) + '[/AI_COACH_QUESTION]'
  f.ai.discussLearningStream = async function* () { yield card('first-figure', 0) }
  await f.command('conversation_send', { message: '出一道练习' })
  f.ai.discussLearningStream = async function* () { yield card('next-figure', 2) }
  await f.command('conversation_send', { message: '换一道' })
  const saved = await f.service.coaching(8, 7) as any
  assert.equal(saved.conversation.messages.at(-1).status, 'complete')
  assert.match(saved.conversation.messages.at(-1).content, /next-figure/)
 }
})
test('source image is kept for the first learning map and omitted after its complete guide reply',async()=>{
 const f=fixture()
 f.row.coachingState.phase='guide'
 f.row.question={title:'分解因式：x²-6x+9=（ ）',type:'choice',options:[{label:'A',content:'(x-3)²'},{label:'B',content:'(x+3)²'}],knowledgePoints:[]}
 f.prisma.studentWrongQuestionSourceImage.findFirst=async()=>({id:1,mimeType:'image/png',data:Buffer.from('source-image')})
 const send=(message:string,requestId:string)=>f.service.learningAction(8,7,{action:'conversation_send',stage:'guide',message,requestId})
 await send('请根据原题生成学习地图。','guide-map-01')
 const hasSourceImage=(messages:any[])=>messages.some(message=>Array.isArray(message.content)&&message.content.some((part:any)=>part.type==='image_url'))
 assert.equal(hasSourceImage(f.calls[0].messages),true)
 assert.match(f.calls[0].messages[0].content,/分解因式/)
 await send('为什么中间项是负号？','guide-followup-01')
 assert.equal(hasSourceImage(f.calls[1].messages),false)
 assert.ok(f.calls[1].messages.some(message=>message.role==='assistant'&&message.content.includes('先核对中间项。')))
})
test('after a learning map, drawing the original parallelogram reattaches the source image',async()=>{
 const f=fixture()
 f.row.coachingState.phase='guide'
 f.row.question={title:'在△ABC中，D是BC中点，E是AD中点，过A作AF∥BC，CE的延长线交AF于F，连接BF。证明四边形AFBD是平行四边形。',type:'short_answer',options:[],knowledgePoints:[]}
 f.prisma.studentWrongQuestionSourceImage.findFirst=async()=>({id:1,mimeType:'image/png',data:Buffer.from('parallelogram-source-image')})
 const send=(message:string,requestId:string)=>f.service.learningAction(8,7,{action:'conversation_send',stage:'guide',message,requestId})
 const hasSourceImage=(messages:any[])=>messages.some(message=>Array.isArray(message.content)&&message.content.some((part:any)=>part.type==='image_url'))
 await send('请根据原题生成学习地图。','parallelogram-map-01')
 await send('请按原题画出平行四边形 AFBD 的示意图。','parallelogram-diagram-01')
 assert.equal(hasSourceImage(f.calls[1].messages),true)
 await send('请画流程图，并重画原题几何图。','parallelogram-mixed-01')
 assert.equal(hasSourceImage(f.calls[2].messages),true)
})
test('an initial free guide reply does not remove the source image before a learning map exists',async()=>{
 const f=fixture()
 f.row.coachingState.phase='guide'
 f.prisma.studentWrongQuestionSourceImage.findFirst=async()=>({id:1,mimeType:'image/png',data:Buffer.from('source-image')})
 const send=(message:string,requestId:string)=>f.service.learningAction(8,7,{action:'conversation_send',stage:'guide',message,requestId})
 await send('请先看看这张题图。','guide-question-01')
 await send('我还是没看懂。','guide-question-02')
 const hasSourceImage=(messages:any[])=>messages.some(message=>Array.isArray(message.content)&&message.content.some((part:any)=>part.type==='image_url'))
 assert.equal(hasSourceImage(f.calls[1].messages),true)
})
test('long history keeps the latest learning map but sends a bounded coach context',async()=>{
 const f=fixture();f.row.coachingState.phase='guide'
 const now=Date.now(), map=`地图开头${'甲'.repeat(5000)}地图结尾`
 const messages:any[]=[
  {id:'map-question',role:'user',content:'请生成学习地图。',stage:'guide',status:'complete',updatedAt:now},
  {id:'map-answer',replyTo:'map-question',role:'assistant',content:map,stage:'guide',status:'complete',updatedAt:now},
 ]
 for(let i=0;i<8;i++) messages.push(
  {id:`user-${i}`,role:'user',content:`学生历史 ${i} ${'乙'.repeat(1300)}`,stage:'guide',status:'complete',updatedAt:now+i},
  {id:`assistant-${i}`,replyTo:`user-${i}`,role:'assistant',content:`教练历史 ${i} ${'丙'.repeat(3400)}`,stage:'guide',status:'complete',updatedAt:now+i},
 )
 f.row.coachingState.conversation={sessionId:'wrong-question:7',stage:'guide',messages,drafts:{},controls:[],revision:0,collection:{status:'complete',dueAt:0,through:0,attempts:0}}
 await f.service.learningAction(8,7,{action:'conversation_send',stage:'guide',message:'为什么是负号？',requestId:'bounded-context-01'})
 const sent=f.calls.at(-1).messages
 const preserved=sent.find((message:any)=>message.role==='assistant'&&String(message.content).includes('地图开头'))
 assert.match(preserved.content,/地图开头/)
 assert.match(preserved.content,/地图结尾/)
 assert.match(preserved.content,/历史对话已压缩/)
 assert.ok(sent.length<=16)
 assert.equal(sent.at(-1).content,'为什么是负号？')
})
test('switching stage keeps partial reply and draft; late completion cannot change stage',async()=>{
 const f=fixture();let release!:()=>void
 f.ai.discussLearningStream=async function*(){yield '已经收到';await new Promise<void>(r=>release=r);yield '不应该出现'}
 let accepted!:()=>void;const first=new Promise<void>(r=>accepted=r)
 const running=f.service.learningAction(8,7,{action:'conversation_send',stage:'practice',message:'答题',requestId:'switch-answer-01'},{signal:new AbortController().signal,onDelta:()=>accepted()})
 await first
 await f.command('conversation_stage',{targetStage:'review',message:'尚未发送的草稿'})
 release();await running
 const result:any=await f.service.coaching(8,7)
 assert.equal(result.conversation.stage,'review')
 assert.equal(result.conversation.messages.at(-1).content,'已经收到')
 assert.equal(result.conversation.messages.at(-1).status,'stopped')
 assert.equal(result.conversation.drafts.practice,'尚未发送的草稿')
})
test('broken stream preserves text; retry reuses student message and retains interrupted reply',async()=>{
 const f=fixture();f.ai.discussLearningStream=async function*(){yield '部分反馈';throw new Error('broken')}
 const body={action:'conversation_send',stage:'practice',message:'答案',requestId:'broken-answer-01'}
 await assert.rejects(()=>f.service.learningAction(8,7,body))
 let result:any=await f.service.coaching(8,7)
 assert.equal(result.conversation.messages.at(-1).content,'部分反馈')
 assert.equal(result.conversation.messages.at(-1).status,'failed')
 f.ai.discussLearningStream=async function*(){yield '完整反馈'}
 result=await f.service.learningAction(8,7,body)
 assert.equal(result.conversation.messages.filter((m:any)=>m.role==='user').length,1)
 assert.equal(result.conversation.messages.at(-2).content,'部分反馈')
 assert.equal(result.conversation.messages.at(-1).status,'complete')
 await assert.rejects(()=>f.service.learningAction(8,7,{...body,message:'篡改'}))
 await assert.rejects(()=>f.service.learningAction(9,7,body))
})
test('client cancellation exits even if model stalls indefinitely',async()=>{
 const f=fixture();let ready!:()=>void;const started=new Promise<void>(r=>ready=r)
 f.ai.discussLearningStream=async function*(){ready();await new Promise(()=>{});yield 'late'}
 const signal=new AbortController()
 const running=f.service.learningAction(8,7,{action:'conversation_send',stage:'practice',message:'答案',requestId:'cancel-answer-01'},{signal:signal.signal,onDelta:()=>{}})
 await started;signal.abort();await assert.rejects(()=>running)
 const result:any=await f.service.coaching(8,7)
 assert.equal(result.conversation.messages.at(-1).status,'stopped')
})
test('control idempotency binds action, destination and draft',async()=>{
 const f=fixture();const body={action:'conversation_stage',stage:'practice',targetStage:'review',requestId:'control-once-01',message:'草稿'}
 await f.service.learningAction(8,7,body);await f.service.learningAction(8,7,body)
 await assert.rejects(()=>f.service.learningAction(8,7,{...body,message:'另一个草稿'}))
})
test('collection failure cannot block chat; retries preserve source/image coverage and identity',async()=>{
 const f=fixture();let fail=true;const requests:any[]=[]
 f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}]
 f.prisma.studentWrongQuestionSourceImage.findFirst=async()=>({id:1,mimeType:'image/png',data:Buffer.from('synthetic')})
 f.ai.readCoachingImage=async()=>{if(fail)throw new Error('image model down');return {transcription:'原题图片内容',reply:'待核对'}}
 f.ai.collectWrongQuestionConversation=async(input:any)=>{requests.push(input);return {summary:'已记录本次对话',items:[]}}
 await f.command('conversation_send')
 await f.command('conversation_end',{message:''})
 await f.service.collectConversations()
 assert.equal(f.row.coachingState.conversation.collection.through,0)
 assert.equal(f.row.coachingState.conversation.collection.status,'pending')
 f.ai.discussLearningStream = async function* () {
  yield '请核对一道练习。\n[AI_COACH_QUESTION]' + JSON.stringify({ id: 'collection-card', type: 'single_choice', stem: '2 + 2 等于多少？',
   options: [{ label: 'A', text: '3' }, { label: 'B', text: '4' }],
  }) + '[/AI_COACH_QUESTION]'
 }
 await f.command('conversation_send',{message:'后台失败仍可继续学习'})
 const generated = f.row.coachingState.conversation.messages.at(-1)
 assert.equal(generated.objectiveVerification.answer, 'B')
 fail=false;await f.command('conversation_collect',{message:''});await f.service.collectConversations()
 const state:any=(await f.service.coaching(8,7)).conversation
 assert.equal(state.collection.status,'complete');assert.equal(state.collection.through,state.messages.length)
 assert.equal(requests.length,1);assert.match(requests[0].messages[0].content,/原题图片内容/)
 const collected = requests[0].messages.find((message: any) => message.id === generated.id)
 assert.equal(collected.content, generated.content)
 assert.equal('objectiveVerification' in collected, false)
 assert.equal(state.collection.token,undefined)
})
test('background validates exact coverage and source quotes, rejects fabricated/partial matches',async()=>{
 const {StudentWrongQuestionAiAnalysisService}=await import('../src/student/student-wrong-question-ai-analysis.service')
 const input={sessionId:'wrong-question:7',wrongQuestionId:7,previousSummary:'',messages:[{id:'question-1',role:'assistant',content:'计算 1+1',status:'complete'},{id:'answer-1',role:'user',content:'3',status:'complete'}],coveredMessageIds:['question-1','answer-1']}
 let payload:any={summary:'待核对',coveredMessageIds:input.coveredMessageIds,items:[{questionMessageId:'question-1',answerMessageId:'answer-1',questionQuote:'计算 1+1',answerQuote:'3',reason:'加法结果需要核对'}]}
 const ai=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>0} as any,{} as any,{complete:async()=>({content:JSON.stringify(payload)})} as any,{resolve:()=> 'fixture'} as any)
 assert.equal((await ai.collectWrongQuestionConversation(input)).items.length,1)
 payload={...payload,coveredMessageIds:['answer-1']};await assert.rejects(()=>ai.collectWrongQuestionConversation(input))
 payload={...payload,coveredMessageIds:input.coveredMessageIds,items:[{...payload.items[0],answerQuote:'99'}]};await assert.rejects(()=>ai.collectWrongQuestionConversation(input))
})
test('background collection repairs one invalid model payload without changing its evidence',async()=>{
 const {StudentWrongQuestionAiAnalysisService}=await import('../src/student/student-wrong-question-ai-analysis.service')
 const longGuide='完整讲解'.repeat(1000)
 const input={sessionId:'wrong-question:7',wrongQuestionId:7,previousSummary:'',messages:[{id:'guide-1',role:'assistant',content:longGuide,status:'complete'},{id:'question-1',role:'assistant',content:'计算 1+1',status:'complete'},{id:'answer-1',role:'user',content:'3',status:'complete'}],coveredMessageIds:['guide-1','question-1','answer-1']}
 const payload={summary:'待核对',coveredMessageIds:input.coveredMessageIds,items:[{questionMessageId:'question-1',answerMessageId:'answer-1',questionQuote:'计算 1+1',answerQuote:'3',reason:'加法结果需要核对'}]}
 const requests:any[]=[]
 const responses=['这不是 JSON'.repeat(5000),JSON.stringify(payload)]
 const ai=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>0} as any,{} as any,{complete:async(request:any)=>{requests.push(request);return {content:responses.shift()}}} as any,{resolve:()=> 'fixture'} as any)
 const result=await ai.collectWrongQuestionConversation(input)
 assert.equal(requests.length,2)
 assert.equal(requests[0].messages.at(-1).content.includes(longGuide),false)
 assert.match(requests[0].messages.at(-1).content,/内容已截断/)
 assert.match(requests[1].messages.at(-1).content,/coveredMessageIds/)
 assert.match(requests[1].messages.at(-1).content,/草稿过长/)
 assert.deepEqual(result,{summary:payload.summary,items:payload.items})
})
test('successful image transcription checkpoints survive later summary failure',async()=>{
 const f=fixture();let imageCalls=0,failSummary=true
 f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}]
 f.prisma.studentWrongQuestionSourceImage.findFirst=async()=>({id:1,mimeType:'image/png',data:Buffer.from('synthetic')})
 f.ai.readCoachingImage=async()=>{imageCalls++;return {transcription:'图片中的原题',reply:'待核对'}}
 f.ai.collectWrongQuestionConversation=async()=>{if(failSummary)throw new Error('summary failed');return {summary:'完成本批',items:[]}}
 await f.command('conversation_send');await f.command('conversation_end',{message:''});await f.service.collectConversations()
 assert.equal(imageCalls,1);assert.equal(f.row.coachingState.conversation.collection.sourceText,'图片中的原题');assert.equal(f.row.coachingState.conversation.collection.through,0)
 failSummary=false;await f.command('conversation_collect',{message:''});await f.service.collectConversations()
 assert.equal(imageCalls,1,'retry must not transcribe the same image again')
 assert.equal(f.row.coachingState.conversation.collection.status,'complete')
})
test('vision conversation routes images and forwards cancellation to the existing stream port',async()=>{
 const {StudentWrongQuestionAiAnalysisService}=await import('../src/student/student-wrong-question-ai-analysis.service')
 const signal=new AbortController().signal;const requests:any[]=[],queries:any[]=[]
 const ai=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async(q:any)=>{queries.push(q.where);return [{id:1,provider:'zhipu',modelCode:'glm-5.3-flash'}]}},$executeRaw:async()=>0} as any,{} as any,{stream:async function*(r:any){requests.push(r);yield {content:'看到了题目。'}}} as any,{resolve:()=> 'vision'} as any)
 const chunks:string[]=[];for await(const chunk of ai.discussLearningStream({mode:'practice',messages:[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}]},signal))chunks.push(chunk)
 assert.ok(requests[0].signal instanceof AbortSignal);assert.equal(queries[0].modelCode,'glm-5.3-flash');assert.match(requests[0].messages[0].content,/自然对话练习/);assert.equal(chunks.join(''),'看到了题目。')
 const cancel=new AbortController();const pending=ai.discussLearningStream({mode:'practice',messages:[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}]},cancel.signal)[Symbol.asyncIterator]()
 await pending.next();cancel.abort();await assert.rejects(pending.next(),{name:'AbortError'});assert.equal(requests[1].signal.aborted,true)
})
test('small model chunks coalesce durable writes while preserving all displayed text',async()=>{
 const f=fixture();let writes=0;const save=f.prisma.wrongQuestion.updateMany
 f.prisma.wrongQuestion.updateMany=async(input:any)=>{writes++;return save(input)}
 f.ai.discussLearningStream=async function*(){for(let i=0;i<200;i++)yield '字'}
 let displayed='';await f.service.learningAction(8,7,{action:'conversation_send',stage:'practice',message:'请讲解',requestId:'small-chunks-01'},{signal:new AbortController().signal,onDelta:part=>displayed+=part})
 assert.equal(displayed,'字'.repeat(200));assert.ok(writes<20,'do not rewrite the whole conversation for every token')
})
test('malformed, empty and stale-stage commands cannot alter saved state',async()=>{
 const f=fixture(), before=structuredClone(f.row.coachingState)
 for(const extra of [{message:' '},{message:'字'.repeat(4001)},{stage:'missing'},{requestId:'x'},{imageId:-1},{action:'conversation_unknown'},{stage:'guide'}]){
  await assert.rejects(()=>f.command('conversation_send',extra))
  assert.deepEqual(f.row.coachingState,before)
 }
 await assert.rejects(()=>f.command('conversation_stage',{targetStage:'missing'}))
 assert.deepEqual(f.row.coachingState,before)
})
test('simultaneous duplicate send runs one model; a different active send is rejected',async()=>{
 const f=fixture();let release!:()=>void,ready!:()=>void,calls=0
 const started=new Promise<void>(r=>ready=r)
 f.ai.discussLearningStream=async function*(){calls++;yield '部分';ready();await new Promise<void>(r=>release=r);yield '完成'}
 const body={action:'conversation_send',stage:'practice',message:'答案',requestId:'concurrent-answer-01'}
 const running=f.service.learningAction(8,7,body);await started
 await f.service.learningAction(8,7,body)
 await assert.rejects(()=>f.service.learningAction(8,7,{...body,requestId:'concurrent-answer-02'}))
 release();await running
 assert.equal(calls,1);assert.equal(f.row.coachingState.conversation.messages.filter((m:any)=>m.role==='user').length,1)
})
test('CAS collision retries without duplicate messages; exhausted writes do not call AI',async()=>{
 const f=fixture(),save=f.prisma.wrongQuestion.updateMany;let collisions=2
 f.prisma.wrongQuestion.updateMany=async(input:any)=>collisions-->0?{count:0}:save(input)
 await f.command('conversation_send');assert.equal(f.row.coachingState.conversation.messages.length,2);assert.equal(f.calls.length,1)
 const before=structuredClone(f.row.coachingState);f.prisma.wrongQuestion.updateMany=async()=>({count:0})
 await assert.rejects(()=>f.command('conversation_send'));assert.deepEqual(f.row.coachingState,before);assert.equal(f.calls.length,1)
})
test('empty model reply remains failed and can recover under the same request identity',async()=>{
 const f=fixture();f.ai.discussLearningStream=async function*(){}
 const body={action:'conversation_send',stage:'practice',message:'答案',requestId:'empty-reply-01'}
 await f.service.learningAction(8,7,body)
 assert.equal(f.row.coachingState.conversation.messages.at(-1).status,'failed')
 f.ai.discussLearningStream=async function*(){yield '有效反馈'}
 await f.service.learningAction(8,7,body)
 assert.equal(f.row.coachingState.conversation.messages.filter((m:any)=>m.role==='user').length,1)
 assert.equal(f.row.coachingState.conversation.messages.at(-1).status,'complete')
})
test('expired streaming lock recovers after restart without manual JSON repair',async()=>{
 const f=fixture();await f.command('conversation_send')
 const last=f.row.coachingState.conversation.messages.at(-1);last.status='streaming';last.updatedAt=Date.now()-120_000
 const restored:any=await f.service.coaching(8,7);assert.equal(restored.conversation.messages.at(-1).status,'failed')
 await f.command('conversation_send',{message:'恢复后继续'});assert.equal(f.row.coachingState.conversation.messages.at(-1).status,'complete')
})
test('collector lease prevents duplicate work; new messages remain pending for a following batch',async()=>{
 const f=fixture();f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}]
 let ready!:()=>void,release!:()=>void,calls=0;const started=new Promise<void>(r=>ready=r)
 f.ai.collectWrongQuestionConversation=async()=>{calls++;ready();await new Promise<void>(r=>release=r);return {summary:'已覆盖旧消息',items:[]}}
 await f.command('conversation_send');await f.command('conversation_end',{message:''})
 const running=f.service.collectConversations();await started
 await f.service.collectConversations();await f.command('conversation_send',{message:'整理期间的新答案'})
 release();await running
 const job=f.row.coachingState.conversation.collection;assert.equal(calls,1);assert.equal(job.through,2);assert.equal(job.status,'pending');assert.equal(f.row.coachingState.conversation.messages.length,4)
})
test('three collection failures stop automatic retries; explicit retry preserves all evidence',async()=>{
 const f=fixture();f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}];let calls=0
 f.ai.collectWrongQuestionConversation=async()=>{calls++;throw new Error('model unavailable')}
 await f.command('conversation_send');await f.command('conversation_end',{message:''})
 for(let i=0;i<3;i++){f.row.coachingState.conversation.collection.dueAt=0;await f.service.collectConversations()}
 assert.equal(f.row.coachingState.conversation.collection.status,'failed');assert.equal(f.row.coachingState.conversation.collection.through,0)
 await f.service.collectConversations();assert.equal(calls,3)
 f.ai.collectWrongQuestionConversation=async()=>({summary:'重新整理成功',items:[]})
 await f.command('conversation_collect',{message:''});await f.service.collectConversations()
 assert.equal(f.row.coachingState.conversation.collection.status,'complete');assert.equal(f.row.coachingState.conversation.messages.length,2)
})
test('history includes natural messages and image references without exposing internal receipts',async()=>{
 const f=fixture();f.prisma.studentUploadedWrongQuestionTrainingSet.findMany=async()=>[]
 await f.command('conversation_send')
 const messages=f.row.coachingState.conversation.messages;messages[0].imageId=19
 const history=await f.service.learningHistory(8,7)
 assert.equal(history.conversationMessages.length,2);assert.equal(history.conversationMessages[0].imageId,19)
 assert.equal(history.conversationMessages[0].id,messages[0].id);assert.equal((history.conversationMessages[0] as any).requestId,undefined)
 messages.at(-1).status='streaming';messages.at(-1).updatedAt=Date.now()-120_000
 assert.equal((await f.service.learningHistory(8,7)).conversationMessages.at(-1)?.status,'failed','history-only visits recover abandoned streaming state too')
 await assert.rejects(()=>f.service.learningHistory(9,7))
})
test('long sessions collect in bounded batches and resume an expired worker lease',async()=>{
 const f=fixture();f.prisma.wrongQuestion.findMany=async()=>[{id:7,userId:8}];const batches:any[]=[]
 f.ai.collectWrongQuestionConversation=async(input:any)=>{batches.push(input);return {summary:'本批已整理',items:[]}}
 for(let i=0;i<22;i++)await f.command('conversation_send',{message:'答案 '+i})
 const job=f.row.coachingState.conversation.collection;job.status='running';job.token='abandoned-worker';job.dueAt=0
 await f.service.collectConversations()
 assert.equal(f.row.coachingState.conversation.collection.through,40);assert.equal(f.row.coachingState.conversation.collection.status,'pending')
 f.row.coachingState.conversation.collection.dueAt=0;await f.service.collectConversations()
 const state=f.row.coachingState.conversation;assert.equal(state.collection.through,44);assert.equal(state.collection.status,'complete')
 assert.deepEqual(batches.flatMap(b=>b.coveredMessageIds.filter((id:string)=>!id.startsWith('source:'))),state.messages.map((m:any)=>m.id))
 assert.equal(batches[1].messages.length,25,'second batch includes original source plus 20 prior messages and 4 new ones')
})

test('hint-only turn selects narrow guidance without restricting answer grading',async()=>{
 const {StudentWrongQuestionAiAnalysisService}=await import('../src/student/student-wrong-question-ai-analysis.service')
 const requests:any[]=[]
 const ai=new StudentWrongQuestionAiAnalysisService({aiModel:{findMany:async()=>[{id:1,provider:'zhipu',modelCode:'glm-5.3-flash'}]},$executeRaw:async()=>0} as any,{} as any,{stream:async function*(r:any){requests.push(r);yield {content:'观察中间项，它是什么符号？'}}} as any,{resolve:()=> 'test'} as any)
 for(const message of ['[practice] 给点提示','[practice] 我的选择：B'])for await(const _ of ai.discussLearningStream({mode:'practice',messages:[{role:'user',content:message}]})){}
 assert.match(requests[0].messages[0].content,/本轮是只给提示的请求/)
 assert.doesNotMatch(requests[1].messages[0].content,/本轮是只给提示的请求/)
})

for (const action of ['conversation_stop', 'conversation_stage']) {
 test('其他页面暂停或切换阶段后，短提示不再读取后续模型内容：' + action, async () => {
  const f = fixture()
  const deltas: string[] = []
  let pulledAfterStop = false, cancelled = false
  f.ai.discussLearningStream = async function* (_input: unknown, signal: AbortSignal) {
   try {
    yield '观察方程 $'
    await f.command(action, { message: '保留我的草稿', ...(action === 'conversation_stage' ? { targetStage: 'explain' } : {}) })
    yield 'x'.repeat(512)
    pulledAfterStop = true
    yield '是否还要继续？'
   } finally { cancelled = signal.aborted }
  }
  await f.service.learningAction(8, 7, { action: 'conversation_send', stage: 'practice', message: '只给提示', requestId: 'stop-hint-from-other-tab' },
   { signal: new AbortController().signal, onDelta: text => deltas.push(text) })
  const { conversation } = await f.service.coaching(8, 7) as any
  assert.equal(pulledAfterStop, false)
  assert.equal(cancelled, true)
  assert.deepEqual(deltas, [])
  assert.equal(conversation.stage, action === 'conversation_stage' ? 'explain' : 'practice')
  assert.equal(conversation.drafts.practice, '保留我的草稿')
  assert.equal(conversation.messages.at(-1).status, 'stopped')
  assert.equal(conversation.messages.at(-1).content, '')
  assert.equal(conversation.practiceSubmissions, undefined)
 })
}
