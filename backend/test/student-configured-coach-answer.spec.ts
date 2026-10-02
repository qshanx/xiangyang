import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentService } from '../src/student/student.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

const card = {
  id: 'linear-1', type: 'single_choice', stem: '解方程：3(x−2)=15，x是多少？',
  options: [{ label: 'A', text: '3' }, { label: 'B', text: '5' }, { label: 'C', text: '7' }, { label: 'D', text: '9' }],
}
const source = (question = card, sessionId = 41, sequence = 3) => ({
  id: 42, sessionId, sequence, role: 'assistant', contentType: null,
  content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]',
})
const submission = '我的选择：C\n[AI_COACH_ANSWER]' + JSON.stringify({
  questionId: card.id, questionType: card.type, answer: 'C', questionMessageId: '42',
}) + '[/AI_COACH_ANSWER]'

function fixture(saved = source()) {
  const session = { id: 41, userId: 8, status: 1, selectedKbIds: '[11]', selectedModelId: 7, instructionVersionId: 9, subject: '数学', grade: '七年级' }
  const messages: any[] = [saved, ...Array.from({ length: 12 }, (_, index) => ({
    id: 100 + index, sessionId: 41, sequence: 100 + index, role: index % 2 ? 'assistant' : 'user',
    content: '随后另一道题的讨论。'.repeat(100), contentType: null,
  }))]
  const calls: any[] = [], sourceQueries: any[] = []
  const matches = (message: any, where: any) => message.sessionId === where.sessionId
    && (typeof where.id !== 'number' || message.id === where.id)
    && (where.id?.not === undefined || message.id !== where.id.not)
    && (typeof where.role !== 'string' || message.role === where.role)
    && (!where.role?.in || where.role.in.includes(message.role))
    && (where.sequence?.lt === undefined || message.sequence < where.sequence.lt)
    && (where.requestKey === undefined || message.requestKey === where.requestKey)
    && (where.contentType === undefined || message.contentType === where.contentType)
    && (!where.OR || !message.contentType?.startsWith('process_'))
  const prisma: any = {
    knowledgeBase: { findMany: async () => [{ id: 11, isActive: 1 }] },
    aiModel: { findMany: async () => [{ id: 7, provider: 'openai', modelCode: 'test', maxTokensLimit: 4096 }] },
    chatSession: { findFirst: async ({ where }: any) => where.id === 41 && where.userId === 8 ? session : null, updateMany: async () => ({ count: 1 }), update: async () => session },
    chatMessage: {
      findMany: async ({ where, take }: any) => messages.filter(message => matches(message, where)).sort((a, b) => b.sequence - a.sequence).slice(0, take),
      findFirst: async ({ where, orderBy }: any) => {
        if (typeof where.id === 'number') sourceQueries.push({ where })
        const rows = messages.filter(message => matches(message, where))
        return (orderBy ? rows.sort((a, b) => b.sequence - a.sequence) : rows)[0] || null
      },
      findUniqueOrThrow: async ({ where }: any) => messages.find(message => message.id === where.id),
      count: async ({ where }: any) => messages.filter(message => matches(message, where)).length,
      create: async ({ data }: any) => {
        const message = { id: Math.max(...messages.map(row => row.id)) + 1, createdAt: new Date(), ...data }
        messages.push(message); return message
      },
      updateMany: async ({ where, data }: any) => {
        const rows = messages.filter(message => (where.sessionId === undefined || message.sessionId === where.sessionId) && message.id === where.id && (where.contentType === undefined || message.contentType === where.contentType))
        rows.forEach(message => Object.assign(message, data)); return { count: rows.length }
      },
    },
    $transaction: async (work: any) => work(prisma),
  }
  const service = new StudentService(prisma, { retrieve: async () => assert.fail('配置不要求教材检索') } as any,
    { answerWithGatewayModelStream: async (question: string, _chunks: unknown[], _model: string, _maxTokens: number, options: any) => {
      calls.push({ question, options }); return { stream: (async function* () { yield '已核对本题。' })() }
    } } as any, {} as any, {} as any, { selectForAnswer: () => [] } as any,
    new ChatGatewayRouting(true, { 'openai:test': 'test-alias' }), undefined,
    { resolveTeachingInstruction: async () => ({ kind: 'selected', instruction: { versionId: 9, requiresKnowledgeBase: false, systemPrompt: '教学指令' } }) } as any)
  const ask = async (streaming: boolean, content = submission) => {
    if (!streaming) return service.sendMessage(41, 8, { content })
    const events: any[] = []
    for await (const event of service.streamMessage(41, 8, undefined, { content })) events.push(event)
    return events.find(event => event.type === 'completed')
  }
  return { ask, calls, messages, sourceQueries }
}

for (const streaming of [false, true]) {
  const transport = streaming ? '流式' : '非流式'
  test(`配置教练${transport}入口绑定超出最近12条的服务端题卡`, async () => {
    const f = fixture(); await f.ask(streaming)
    assert.equal(f.calls.length, 1)
    assert.equal(f.calls[0].question, submission)
    const bound = f.calls[0].options.historyMessages.at(-1)
    assert.equal(bound.contextKind, 'coach-answer')
    assert.ok(bound.content.includes(card.stem))
    assert.ok(bound.content.includes('"selectedOption":"7"'))
    assert.equal(f.sourceQueries[0].where.sessionId, 41)
    assert.equal(f.sourceQueries[0].where.role, 'assistant')
    if (streaming) assert.deepEqual(f.sourceQueries[0].where.sequence, { lt: 112 })
  })

  test(`配置教练${transport}入口在历史裁剪后保留完整长题面和选项`, async () => {
    const longCard = { ...card, stem: '前置条件；'.repeat(300) + '最终必要条件：必须保留这个尾部。', options: card.options.map(option => ({ ...option, text: option.text + '选项中的必要说明；'.repeat(40) })) }
    const f = fixture(source(longCard, 41, 111)); await f.ask(streaming)
    const bound = f.calls[0].options.historyMessages.at(-1)
    assert.equal(bound.contextKind, 'coach-answer')
    assert.ok(bound.content.includes(JSON.stringify(longCard)), '长题卡应完整传递，不能只传普通历史的1500字节选')
    assert.ok(bound.content.includes('最终必要条件：必须保留这个尾部。'))
    assert.ok(bound.content.length > 3000)
    const ordinary = f.calls[0].options.historyMessages.filter((row: any) => !row.contextKind)
    assert.ok(ordinary.every((row: any) => row.content.length <= 1500))
    assert.ok(ordinary.reduce((sum: number, row: any) => sum + row.content.length, 0) <= 6000)
  })

  test(`配置教练${transport}入口拒绝另一会话的同ID题卡且不调用模型`, async () => {
    const f = fixture(source(card, 999))
    await assert.rejects(f.ask(streaming), /题目已变化|无法读取/)
    assert.equal(f.calls.length, 0)
    assert.equal(f.sourceQueries[0].where.sessionId, 41)
    if (streaming) assert.equal(f.messages.at(-1).contentType, 'process_failed')
  })
}

test('配置教练普通聊天不查题卡，保留原有历史预算', async () => {
  const f = fixture(); await f.ask(false, '请再解释一步。')
  assert.equal(f.sourceQueries.length, 0)
  assert.ok(f.calls[0].options.historyMessages.every((row: any) => !row.contextKind))
})
