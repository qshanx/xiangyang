import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

function fixture(modelResult: unknown) {
  const row: any = {
    id: 7, userId: 8, userAnswer: 'B', correctAnswer: 'A', uploadCoachCard: null,
    coachingState: { version: 1, phase: 'explain', teachBackStartIndex: 2, messages: [
      { role: 'assistant', content: '你当时是怎样想的？' },
      { role: 'user', content: '应该是减3。' },
      { role: 'assistant', content: '请像教同学一样，讲讲怎么做、为什么，以及原来哪里错了。' },
    ] },
    question: { title: '分解 x²-6x+9', type: 'single_choice', options: [{ label: 'A', content: '(x-3)²' }, { label: 'B', content: '(x+3)²' }], analysis: '中间项是-2乘x乘3，所以结果为(x-3)²。', knowledgePoints: [], subject: { name: '数学' } },
  }
  const prisma: any = {
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'fixture' }] },
    wrongQuestion: {
      findFirst: async ({ where }: any) => where.id === row.id && where.userId === row.userId ? structuredClone(row) : null,
      updateMany: async ({ data }: any) => { row.coachingState = structuredClone(data.coachingState); return { count: 1 } },
    },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, {} as any, { complete: async () => ({ content: JSON.stringify(modelResult) }) } as any, { resolve: () => 'fixture-alias' } as any)
  return { service: new StudentUploadedWrongQuestionService(prisma, ai), row, setModelResult(value: unknown) { modelResult = value } }
}

test('费曼复述只说懂了时，即使模型建议通过也不进入练习', async () => {
  const { service } = fixture({ reply: '很好，开始练习。', nextStep: 'practice', teachBack: { verdict: 'ready', stepsQuote: '懂了', reasonQuote: '懂了', correctionQuote: '懂了', gap: '' } })
  const view = await service.coachMessage(8, 7, { version: 1, requestId: 'feynman-001', message: '懂了' })
  assert.equal(view.phase, 'explain')
  assert.match(view.messages.at(-1)?.content || '', /为什么|理由/)
})

test('费曼复述缺少可核对的理由证据时，模型的练习建议不能放行', async () => {
  const { service } = fixture({ reply: '开始练习吧。', nextStep: 'practice' })
  await assert.rejects(() => service.coachMessage(8, 7, { version: 1, requestId: 'feynman-002', message: '答案选A，我已经算完。' }), (error: any) => error.getStatus() === 503)
  assert.equal((await service.coaching(8, 7)).phase, 'explain')
})

test('费曼复述有错误时返回补讲，并指出本次的具体错误', async () => {
  const { service } = fixture({ reply: '开始练习吧。', nextStep: 'practice', teachBack: { verdict: 'incorrect', stepsQuote: '加3', reasonQuote: '末项为正', correctionQuote: '', gap: '末项为正不能确定括号内的符号。展开后，中间项是什么？' } })
  const view = await service.coachMessage(8, 7, { version: 1, requestId: 'feynman-003', message: '加3，因为末项为正，所以括号里面也用加号。' })
  assert.equal(view.phase, 'guide')
  assert.match(view.messages.at(-1)?.content || '', /中间项/)
  assert.doesNotMatch(view.messages.at(-1)?.content || '', /开始练习/)
})

const explanation = '我先找出x和3的平方，中间项是负的两倍x乘3，所以用(x-3)²。我原来只看末项，下次展开检查中间项。'
const ready = { verdict: 'ready', stepsQuote: '先找出x和3的平方', reasonQuote: '中间项是负的两倍x乘3', correctionQuote: '下次展开检查中间项', gap: '' }

test('正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度', async () => {
  const { service } = fixture({ reply: '你把关键理由讲清楚了，我们试着独立练习。', nextStep: 'practice', teachBack: ready })
  const command = { version: 1, requestId: 'feynman-004', message: explanation }
  const view = await service.coachMessage(8, 7, command)
  assert.equal(view.phase, 'practice')
  assert.equal((await service.coaching(8, 7)).phase, 'practice')
  assert.deepEqual((await service.coachMessage(8, 7, command)).messages, view.messages)
})

test('模型引用学生未说过的理由时不能通过', async () => {
  const { service } = fixture({ reply: '可以练习了。', nextStep: 'practice', teachBack: ready })
  await assert.rejects(() => service.coachMessage(8, 7, { version: 1, requestId: 'feynman-005', message: '我先找出x和3的平方，下次展开检查中间项。' }), (error: any) => error.getStatus() === 503)
  assert.equal((await service.coaching(8, 7)).phase, 'explain')
})

test('同次费曼复述可分轮补充，不要求一次背完整段落', async () => {
  const f = fixture({ reply: '这个符号为什么是减号？', nextStep: 'explain', teachBack: { ...ready, verdict: 'incomplete', reasonQuote: '', correctionQuote: '', gap: '为什么取减号？' } })
  const first = await f.service.coachMessage(8, 7, { version: 1, requestId: 'feynman-006', message: '我先找出x和3的平方。' })
  assert.equal(first.phase, 'explain')
  f.setModelResult({ reply: '关键理由和检查方法都说清楚了。', nextStep: 'practice', teachBack: ready })
  const second = await f.service.coachMessage(8, 7, { version: first.version, requestId: 'feynman-007', message: '中间项是负的两倍x乘3，我原来只看末项，下次展开检查中间项。' })
  assert.equal(second.phase, 'practice')
})

test('只报选项时不能用重复的答案充当三项解释证据', async () => {
  const { service } = fixture({ reply: '开始练习。', nextStep: 'practice', teachBack: { verdict: 'ready', stepsQuote: 'A', reasonQuote: 'A', correctionQuote: 'A', gap: '' } })
  const view = await service.coachMessage(8, 7, { version: 1, requestId: 'feynman-008', message: 'A' })
  assert.equal(view.phase, 'explain')
})
