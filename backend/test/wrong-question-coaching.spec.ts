import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

function fixture() {
  const row: any = { id: 7, userId: 8, coachingState: null, uploadCoachCard: null, userAnswer: 'B', correctAnswer: 'A', question: { title: '分解因式 x²-6x+9', type: 'single_choice', options: [], knowledgePoints: [], subject: { name: '数学' }, analysis: '隐藏完整解析' } }
  let calls = 0, nextStep = 'guide', rejectWrite = false
  const prisma: any = { wrongQuestion: { findFirst: async ({ where }: any) => where.id === 7 && where.userId === 8 ? structuredClone(row) : null, updateMany: async ({ data }: any) => { if (rejectWrite) return { count: 0 }; row.coachingState = data.coachingState; return { count: 1 } } }, studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null } }
  const service = new StudentUploadedWrongQuestionService(prisma, { guideWrongQuestion: async () => { calls++; return { reply: '请讲清中间项的符号。', nextStep, teachBack: { verdict: 'ready', stepsQuote: '首尾分别是x和3的平方', reasonQuote: '中间是-2乘x乘3', correctionQuote: '原来把符号看错', gap: '' } } } } as any)
  prisma.studentWrongQuestionSourceImage = { findFirst: async () => null }
  return { row, service, setStep(value: string) { nextStep = value }, setConflict() { rejectWrite = true }, calls: () => calls }
}

function practiceFixture() {
  const row: any = {
    id: 7,
    userId: 8,
    coachingState: { version: 3, phase: 'practice', messages: [{ role: 'assistant', content: '现在独立完成五道变式题。' }] },
    uploadCoachCard: null,
    userAnswer: 'B',
    correctAnswer: 'A',
    question: { title: '分解因式 x²-6x+9', type: 'single_choice', options: [], knowledgePoints: [], subject: { name: '数学' }, analysis: '解析' },
  }
  const questions = [101, 102, 103, 104, 105].map(id => ({ id, title: `变式 ${id}`, options: [], correctAnswer: 'A', analysis: `解析 ${id}` }))
  const set: any = { id: 17, userId: 8, wrongQuestionId: 7, attempt: 1, questionIds: questions.map(question => question.id), status: 'active', submittedAnswers: null }
  const prisma: any = {
    $queryRaw: async () => [{ coachingState: structuredClone(row.coachingState) }],
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    wrongQuestion: {
      findFirst: async ({ where }: any) => where.id === row.id && where.userId === row.userId ? structuredClone(row) : null,
      updateMany: async ({ data }: any) => { Object.assign(row, structuredClone(data)); return { count: 1 } },
    },
    studentUploadedWrongQuestionTrainingSet: {
      findFirst: async ({ where }: any) => !where.status || where.status === set.status ? structuredClone(set) : null,
      updateMany: async ({ data }: any) => { Object.assign(set, structuredClone(data)); return { count: 1 } },
      update: async ({ data }: any) => { Object.assign(set, structuredClone(data)); return structuredClone(set) },
    },
    question: { findMany: async () => structuredClone(questions) },
  }
  prisma.$transaction = async (work: any) => work(prisma)
  return { row, set, service: new StudentUploadedWrongQuestionService(prisma, {} as any) }
}
test('辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示', async () => {
  const row: any = { id: 7, userId: 8, coachingState: { version: 3, phase: 'practice', messages: [] }, uploadCoachCard: { knowledgePoints: ['完全平方公式'], stepHints: ['核对中间项'], pitfalls: ['忽略负号'], remediation: '展开检验' }, userAnswer: 'B', correctAnswer: 'A', question: { title: '分解因式', type: 'single_choice', options: [], knowledgePoints: [], subject: { name: '数学' }, analysis: '完全平方公式' } }
  let set: any = null
  const questions: any[] = [], requests: any[] = []
  const prisma: any = {
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    wrongQuestion: { findFirst: async () => structuredClone(row), update: async ({ data }: any) => Object.assign(row, data), updateMany: async ({ data }: any) => { Object.assign(row, data); return { count: 1 } } },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => set, create: async ({ data }: any) => { set = data } },
    questionBank: { findFirst: async () => ({ id: 1 }), update: async () => ({}) },
    question: { create: async ({ data }: any) => { const question = { ...data, id: questions.length + 1, options: data.options.create }; questions.push(question); return question }, findMany: async () => questions },
    $transaction: async (work: any) => work(prisma),
  }
  const ai = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'fixture' }] } } as any, {} as any,
    { complete: async (request: any) => { requests.push(request); return { content: JSON.stringify({ variants: Array.from({ length: 5 }, (_, i) => ({ title: `计算${i}+1`, type: 'fill_blank', correctAnswer: String(i + 1), analysis: '加1', options: [], difficulty: i < 2 ? 1 : i < 4 ? 2 : 3, level: i < 2 ? 'basic' : i < 4 ? 'intermediate' : 'advanced' })) }) } } } as any,
    { resolve: () => 'fixture' } as any)
  const service = new StudentUploadedWrongQuestionService(prisma, ai)
  const before = await service.coaching(8, 7)
  assert.equal(before.training, null)
  const after = await service.prepareCoachingPractice(8, 7)
  assert.deepEqual(after.question.knowledgePoints, ['完全平方公式'])
  assert.equal(after.training?.questions.length, 5)
  const reference = JSON.parse(requests[0].messages[1].content).question
  assert.deepEqual(reference.stepHints, ['核对中间项'])
  const restored = await service.prepareCoachingPractice(8, 7)
  assert.deepEqual(restored.training, after.training)
  assert.equal(requests.length, 1)
})
test('未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析', async () => {
  const { service } = fixture(); const view = await service.coaching(8, 7)
  assert.equal(view.phase, 'guide'); assert.equal(view.version, 0); assert.equal(view.training, null)
  assert.equal('correctAnswer' in view.question, false); assert.doesNotMatch(JSON.stringify(view), /隐藏完整解析/)
})
test('越权与直接跳到练习在调用 AI 前失败', async () => {
  const f = fixture()
  await assert.rejects(() => f.service.coachMessage(9, 7, { version: 0, requestId: 'request-001', message: '我要答案' }), /错题不存在/)
  await assert.rejects(() => f.service.prepareCoachingPractice(8, 7), /先完成引导/)
  await assert.rejects(() => f.service.submitCoachingPractice(8, 7, { answers: [] }), /先完成引导/)
  assert.equal(f.calls(), 0)
})
test('引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息', async () => {
  const f = fixture(); f.setStep('practice')
  const first = { version: 0, requestId: 'request-001', message: '中间项是负6x，应使用减法的完全平方。' }
  const one = await f.service.coachMessage(8, 7, first)
  assert.equal(one.phase, 'explain'); assert.equal(one.messages.length, 3)
  const replay = await f.service.coachMessage(8, 7, first)
  assert.equal(replay.messages.length, 3); assert.equal(f.calls(), 1)
  const two = await f.service.coachMessage(8, 7, { version: 1, requestId: 'request-002', message: '首尾分别是x和3的平方，中间是-2乘x乘3，所以是(x-3)²，原来把符号看错。' })
  assert.equal(two.phase, 'practice'); assert.equal(two.messages.length, 5)
  assert.deepEqual((await f.service.coaching(8, 7)).messages, two.messages)
})
test('旧版本和并发写入不覆盖已经保存的对话', async () => {
  const f = fixture()
  await assert.rejects(() => f.service.coachMessage(8, 7, { version: 2, requestId: 'request-001', message: '中间项' }), /进度已更新/)
  assert.equal(f.calls(), 0)
  f.setConflict()
  await assert.rejects(() => f.service.coachMessage(8, 7, { version: 0, requestId: 'request-001', message: '中间项' }), /进度已更新/)
  assert.equal(f.row.coachingState, null)
})
test('学生思路不足时保持引导阶段，未完成练习不能保存完成反思', async () => {
  const f = fixture()
  const view = await f.service.coachMessage(8, 7, { version: 0, requestId: 'request-001', message: '我还不会' })
  assert.equal(view.phase, 'guide')
  await assert.rejects(() => f.service.reflectCoaching(8, 7, { reflection: '都懂了' }), /请先进入反思回顾/)
})

test('五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态', async () => {
  const { row, set, service } = practiceFixture()
  const view = await service.submitCoachingPractice(8, 7, {
    answers: [101, 102, 103, 104, 105].map(questionId => ({ questionId, answer: questionId === 102 ? 'B' : 'A' })),
  })
  assert.equal(view.phase, 'review')
  assert.ok(Array.isArray(view.results))
  assert.equal(view.results.filter((result: any) => !result.correct).length, 1)
  assert.equal(row.correctionStatus, 'pending')
  assert.equal(set.status, 'retry_required')
  const reflected = await service.reflectCoaching(8, 7, { reflection: '我漏看了中间项的负号，下次先展开检查。' })
  assert.equal(reflected.reflection, '我漏看了中间项的负号，下次先展开检查。')
})
test('未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令', async () => {
  const requests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService({ knowledgePrompt: { findFirst: async () => { throw new Error('本轮不能读取指令库') } }, aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'test-model' }] } } as any, {} as any, { complete: async (input: any) => { requests.push(input); return { content: JSON.stringify({ reply: '展开后，中间项的符号是什么？', nextStep: 'guide' }) } } } as any, { resolve: () => 'existing-alias' } as any)
  const result = await service.guideWrongQuestion({ question: { title: 'x²-6x+9' }, phase: 'guide', messages: [{ role: 'user', content: '我选B因为末项是加号' }] })
  assert.equal(result.nextStep, 'guide'); assert.equal(requests[0].modelAlias, 'existing-alias')
  assert.equal(requests[0].messages[0].role, 'system')
  assert.match(requests[0].messages[0].content, /错题辅导固定指令 v1/)
  assert.match(requests[0].messages[0].content, /一个问题对应一个关键思维节点/)
  assert.equal(requests[0].messages.at(-1).content, '我选B因为末项是加号')
})

test('非 JSON 的辅导草稿会先修复为可持久化的阶段回复', async () => {
  const requests: any[] = []
  const responses = [
    '现在请你用自己的话，把关键步骤和理由讲给我听。',
    JSON.stringify({ reply: '请像教同学一样讲讲关键步骤和理由。', nextStep: 'explain' }),
  ]
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'test-model' }] } } as any, {} as any, {
    complete: async (input: any) => { requests.push(input); return { content: responses.shift() } },
  } as any, { resolve: () => 'existing-alias' } as any)

  const result = await service.guideWrongQuestion({ question: { title: 'x²-6x+9' }, phase: 'guide', messages: [{ role: 'user', content: '我先看中间项。' }] })
  assert.equal(result.nextStep, 'explain')
  assert.equal(requests.length, 2)
  assert.match(requests[1].messages.at(-1).content, /没有按 JSON 协议输出/)
})

test('格式修复仍失败时不展示“已进入练习”的假进度', async () => {
  const responses = ['接下来我们做一道同类练习巩固一下。', '开始练习吧。']
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'test-model' }] } } as any, {} as any, {
    complete: async () => ({ content: responses.shift() }),
  } as any, { resolve: () => 'existing-alias' } as any)

  const result = await service.guideWrongQuestion({ question: { title: 'x²-6x+9' }, phase: 'guide', messages: [{ role: 'user', content: '我已经会了。' }] })
  assert.equal(result.nextStep, 'explain')
  assert.doesNotMatch(result.reply, /开始练习|同类练习/)
})
