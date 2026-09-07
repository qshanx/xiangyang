import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

const steps = '先找出x和3的平方'
const reason = '中间项是负的两倍x乘3'
const correction = '下次展开检查中间项'
const ready = { verdict: 'ready', stepsQuote: steps, reasonQuote: reason, correctionQuote: correction, gap: '' }
const complete = { reply: '还要再讲一次。', nextStep: 'practice', teachBack: ready }
const generic = /请像教同学一样，用自己的话讲讲：你怎么做/

function fixture(responses: unknown[]) {
  const row: any = {
    id: 7, userId: 8, userAnswer: 'B', correctAnswer: 'A', uploadCoachCard: null,
    coachingState: { version: 3, phase: 'explain', teachBackStartIndex: 2, messages: [
      { role: 'assistant', content: '先做原题。' }, { role: 'user', content: '我不确定。' },
      { role: 'assistant', content: '请讲讲你的做法。' }, { role: 'user', content: `${steps}，${reason}，所以用(x-3)²。` },
      { role: 'assistant', content: '下次怎样检查？' }, { role: 'user', content: `${correction}。` },
      { role: 'assistant', content: '收到。' },
    ] },
    question: { title: '分解 x²-6x+9', type: 'single_choice', options: [{ label: 'A', content: '(x-3)²' }], analysis: '核对中间项。', knowledgePoints: [], subject: { name: '数学' } },
  }
  const requests: any[] = []
  let conflict = false
  const prisma: any = {
    aiModel: { findMany: async () => [{ id: 1, provider: 'openai', modelCode: 'fixture' }] },
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
    wrongQuestion: { findFirst: async () => structuredClone(row), updateMany: async ({ data }: any) => {
      if (conflict) return { count: 0 }
      row.coachingState = structuredClone(data.coachingState); return { count: 1 }
    } },
  }
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, {} as any, { complete: async (input: any) => {
    requests.push(input)
    const response = responses[Math.min(requests.length - 1, responses.length - 1)]
    return { content: typeof response === 'string' ? response : JSON.stringify(response) }
  } } as any, { resolve: () => 'fixture' } as any)
  const service = new StudentUploadedWrongQuestionService(prisma, ai)
  return { row, service, requests, conflict() { conflict = true } }
}
const command = { version: 3, requestId: 'assessment-001', message: '我还缺哪一点才能进入练习？' }

test('缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致', async () => {
  const f = fixture([{ reply: '可以练习了。', nextStep: 'practice' }, complete])
  const view = await f.service.coachMessage(8, 7, command)
  assert.equal(f.requests.length, 2)
  assert.equal(view.phase, 'practice')
  assert.doesNotMatch(view.messages.at(-1)!.content, /再讲一次/)
  assert.match(view.messages.at(-1)!.content, /变式练习/)
  assert.match(f.requests[1].messages.at(-1).content, /teachBack/)
  assert.ok(f.requests[1].messages.some((message: any) => message.content.includes(steps) && message.content.includes(reason)))
  assert.deepEqual((await f.service.coaching(8, 7)).messages, view.messages)
  await f.service.coachMessage(8, 7, command)
  assert.equal(f.requests.length, 2, 'same request replay must not reevaluate')
})

for (const [label, first] of [
  ['字段格式错误', { ...complete, teachBack: { ...ready, gap: null } }],
  ['判定类型错误', { ...complete, teachBack: { ...ready, verdict: ['ready'], gap: '请讲理由。' } }],
  ['缺失具体缺口', { ...complete, teachBack: { ...ready, verdict: 'incomplete', gap: '' } }],
  ['通过但仍有缺口', { ...complete, teachBack: { ...ready, gap: '这里还没解释。' } }],
  ['引用被改写', { ...complete, teachBack: { ...ready, stepsQuote: '先找出 x 和 3 的平方' } }],
  ['非结构化回复', '你讲清楚了，可以开始练习。'],
  ['空回复', ''],
] as const) {
  test(`${label}不当作学生不合格，补评估后正常通过`, async () => {
    const f = fixture([first, complete])
    const view = await f.service.coachMessage(8, 7, command)
    assert.equal(f.requests.length, 2)
    assert.equal(view.phase, 'practice')
    assert.doesNotMatch(view.messages.at(-1)!.content, generic)
  })
}

test('补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示', async () => {
  const responses: unknown[] = [{ reply: '开始练习。', nextStep: 'practice' }]
  const f = fixture(responses)
  const before = structuredClone(f.row.coachingState)
  await assert.rejects(() => f.service.coachMessage(8, 7, command), (error: any) => error.getStatus() === 503 && error.getResponse().errors.failure === 'teach_back_assessment_missing')
  assert.equal(f.requests.length, 2)
  assert.deepEqual(f.row.coachingState, before)
  assert.doesNotMatch(JSON.stringify(f.row.coachingState), generic)
  responses.push(complete)
  const retried = await f.service.coachMessage(8, 7, command)
  assert.equal(retried.phase, 'practice')
  assert.equal(retried.messages.length, before.messages.length + 2)
  assert.equal(f.requests.length, 3)
  await f.service.coachMessage(8, 7, command)
  assert.equal(f.requests.length, 3)
})

test('有效评估不增加调用，ready优先于相反的nextStep和聊天话术', async () => {
  const f = fixture([{ ...complete, nextStep: 'guide' }])
  const view = await f.service.coachMessage(8, 7, command)
  assert.equal(f.requests.length, 1)
  assert.equal(view.phase, 'practice')
  assert.doesNotMatch(view.messages.at(-1)!.content, /再讲一次/)
})

test('incomplete只显示具体缺口，即使话术和nextStep声称通过', async () => {
  const gap = '请说明展开后怎样核对中间项。'
  const f = fixture([{ reply: '已通过，开始练习。', nextStep: 'practice', teachBack: { ...ready, verdict: 'incomplete', correctionQuote: '', gap } }])
  const view = await f.service.coachMessage(8, 7, command)
  assert.equal(view.phase, 'explain')
  assert.equal(view.messages.at(-1)!.content, gap)
  const acknowledged = await f.service.coachMessage(8, 7, { version: view.version, requestId: 'assessment-002', message: '懂了' })
  assert.equal(acknowledged.messages.at(-1)!.content, gap, 'bare acknowledgement must keep the concrete gap')
  assert.equal(f.requests.length, 1)
})

test('后来出现错误时用新的错误判断覆盖早先完整证据', async () => {
  const gap = '原式中间项是负6x，你写成了正6x。请核对这个符号。'
  const f = fixture([{ ...complete, teachBack: { ...ready, verdict: 'incorrect', stepsQuote: '我改成(x+3)²', reasonQuote: '', correctionQuote: '', gap } }])
  const view = await f.service.coachMessage(8, 7, { ...command, message: '我改成(x+3)²，中间项是正6x。' })
  assert.equal(view.phase, 'guide')
  assert.equal(view.messages.at(-1)!.content, gap)
})

test('保存可复核证据定位与决定，但不把内部评估暴露到页面快照', async () => {
  const f = fixture([complete])
  const view = await f.service.coachMessage(8, 7, command)
  const audit = f.row.coachingState.evaluations.at(-1)
  assert.equal(audit.requestId, command.requestId)
  assert.equal(audit.phaseBefore, 'explain')
  assert.equal(audit.phaseAfter, 'practice')
  assert.equal(audit.verdict, 'ready')
  assert.ok(audit.protocolVersion)
  for (const [key, text] of Object.entries({ stepsQuote: steps, reasonQuote: reason, correctionQuote: correction })) {
    const ref = audit.evidence[key]
    assert.equal(f.row.coachingState.messages[ref.messageIndex].role, 'user')
    assert.equal(f.row.coachingState.messages[ref.messageIndex].content.slice(ref.start, ref.end), text)
  }
  assert.equal('evaluations' in view, false)
  assert.equal('evaluations' in await f.service.coaching(8, 7), false)
})

test('并发冲突不能单独保存评估或推进', async () => {
  const f = fixture([complete])
  const before = structuredClone(f.row.coachingState)
  f.conflict()
  await assert.rejects(() => f.service.coachMessage(8, 7, command), /学习进度已更新/)
  assert.deepEqual(f.row.coachingState, before)
})

test('正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文', async () => {
  const f = fixture([
    { ...complete, teachBack: { ...ready, correctionQuote: '这是旧轮次的错因' } },
    complete,
  ])
  const view = await f.service.coachMessage(8, 7, command)
  assert.equal(view.phase, 'practice')
  const firstTail = f.requests[0].messages.at(-1).content
  assert.match(firstTail, /本次费曼复述的学生原话/)
  assert.ok(firstTail.includes(steps) && firstTail.includes(reason) && firstTail.includes(correction))
  const repairTail = f.requests[1].messages.at(-1).content
  assert.match(repairTail, /本次费曼复述的学生原话/)
  const sourceList = repairTail.slice(repairTail.lastIndexOf('本次费曼复述的学生原话'))
  assert.ok(sourceList.includes(steps) && sourceList.includes(reason) && sourceList.includes(correction))
  assert.doesNotMatch(sourceList, /这是旧轮次的错因/)
  assert.match(sourceList, /清单外|清单以外/)
})
