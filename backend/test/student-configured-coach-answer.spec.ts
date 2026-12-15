import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import type { ChunkResult } from '../src/rag/retrieval.service'
import { SourceCitationService, type SourceCitation } from '../src/rag/source-citation.service'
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

const textbookChunk: ChunkResult = {
  chunkId: 31, documentId: 21, documentVersionId: 73, knowledgeBaseId: 11, fileName: '合成数学教材.pdf',
  content: '等式两边同时加上同一个数，等式仍成立。', score: 1, pageStart: 17, pageEnd: 17,
}
const textbookCitation: SourceCitation = {
  citationLabel: 'S1', ...textbookChunk, knowledgeBaseName: '合成数学教材',
  documentName: textbookChunk.fileName, fileType: 'pdf', fileHash: 'a'.repeat(64), snippet: textbookChunk.content,
}
function fixture(saved = source(), chunks = [textbookChunk]) {
  const session = { id: 41, userId: 8, status: 1, selectedKbIds: '[11]', selectedModelId: 7, instructionVersionId: 9, subject: '数学', grade: '七年级' }
  const messages: any[] = [saved, ...Array.from({ length: 12 }, (_, index) => ({
    id: 100 + index, sessionId: 41, sequence: 100 + index, role: index % 2 ? 'assistant' : 'user',
    content: '随后另一道题的讨论。'.repeat(100), contentType: null,
  }))]
  const calls: any[] = [], sourceQueries: any[] = [], imageQueries: any[] = []
  const materialQueries: Array<{ question: string, kbIds: number[], history: Array<{ role: string, content: string }> }> = []
  let accessChecks = 0
  let revokeAfterRetrieval = false
  const matches = (message: any, where: any) => message.sessionId === where.sessionId
    && (typeof where.id !== 'number' || message.id === where.id)
    && (where.id?.not === undefined || message.id !== where.id.not)
    && (typeof where.role !== 'string' || message.role === where.role)
    && (!where.role?.in || where.role.in.includes(message.role))
    && (where.sequence?.lt === undefined || message.sequence < where.sequence.lt)
    && (where.requestKey === undefined || message.requestKey === where.requestKey)
    && (where.contentType === undefined || message.contentType === where.contentType)
    && (where.sources === undefined || message.sources?.coachImageRecognition?.version === 1)
    && (!where.OR || !message.contentType?.startsWith('process_'))
  const prisma: any = {
    knowledgeBase: { findMany: async () => {
      accessChecks += 1
      return revokeAfterRetrieval && materialQueries.length ? [] : [{ id: 11, isActive: 1 }]
    } },
    aiModel: { findMany: async () => [{ id: 7, provider: 'openai', modelCode: 'test', maxTokensLimit: 4096 }] },
    chatSession: { findFirst: async ({ where }: any) => where.id === 41 && where.userId === 8 ? session : null, updateMany: async () => ({ count: 1 }), update: async () => session },
    chatMessage: {
      findMany: async ({ where, orderBy, take }: any) => {
        if (where.sources) imageQueries.push({ where, orderBy, take })
        return messages.filter(message => matches(message, where))
          .sort((a, b) => orderBy?.sequence === 'asc' ? a.sequence - b.sequence : b.sequence - a.sequence).slice(0, take)
      },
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
    $executeRaw: async () => 0,
  }
  const adapter = new InMemoryChatCompletionAdapter({ 'test-alias': chunks.length ? '等式两边保持相等。[S1]' : '当前教材资料不足。' })
  const citations = new SourceCitationService(prisma)
  citations.resolve = async results => results
    .filter(result => result.documentVersionId === textbookCitation.documentVersionId)
    .map(() => textbookCitation)
  const llm = new LlmService(prisma, {} as any, adapter)
  const service = new StudentService(prisma, {
    readConversationContext: async (question: string, kbIds: number[], history: Array<{ role: string, content: string }>) => {
      materialQueries.push({ question, kbIds, history })
      return { background: chunks.length ? '教材背景：等式的性质。' : '当前没有可核验的教材片段。', chunks }
    },
  } as any,
    { answerWithGatewayModelStream: async (question: string, chunks: ChunkResult[], model: string, maxTokens: number, options: AnswerOptions) => {
      calls.push({ question, options })
      return llm.answerWithGatewayModelStream(question, chunks, model, maxTokens, options)
    } } as any, {} as any, {} as any, citations,
    new ChatGatewayRouting(true, { 'openai:test': 'test-alias' }), undefined,
    { resolveTeachingInstruction: async () => ({ kind: 'selected', instruction: { instructionId: 4, versionId: 9, name: '合成后台指令', requiresKnowledgeBase: false, systemPrompt: '合成后台配置：只按管理员格式答复。' } }) } as any)
  const ask = async (streaming: boolean, content = submission) => {
    if (!streaming) return service.sendMessage(41, 8, { content })
    const events: any[] = []
    for await (const event of service.streamMessage(41, 8, undefined, { content })) events.push(event)
    return events.find(event => event.type === 'completed')
  }
  return { ask, calls, messages, sourceQueries, imageQueries, materialQueries, prisma, requests: adapter.requests, session,
    revokeMaterialAccess: () => { revokeAfterRetrieval = true }, accessChecks: () => accessChecks }
}

const image = (id: number, sequence: number, text: string | null, sessionId = 41) => ({
  id, sequence, sessionId, role: 'user', contentType: null, content: '请看这张题图。',
  attachments: [{ type: 'image', fileName: 'synthetic-question.png' }],
  sources: { coachImageRecognition: { version: 1, text } },
})

for (const streaming of [false, true]) {
  const transport = streaming ? '流式' : '非流式'
  test(`固定版本${transport}只在受控区加载偏好，关闭后恢复旧消息`, async t => {
    const key = 'STUDENT_COACH_PRESENTATION_V1_ENABLED'
    const previous = process.env[key]
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
    for (const enabled of [false, true]) {
      process.env[key] = String(enabled)
      const f = fixture()
      Object.assign(f.session, { learningRequirements: '合成偏好标记' })
      f.messages.push({ id: 700, sessionId: 41, sequence: 700, role: 'user', content: '项目学习偏好是指什么？', contentType: null })
      await f.ask(streaming, '为什么要保持等式两边相等？')
      const messages = f.requests[0].messages
      const system = String(messages[0].content)
      assert.equal(JSON.stringify(messages).split('合成偏好标记').length - 1, enabled ? 1 : 2)
      assert.match(system, /合成偏好标记/)
      assert.match(system, /不得改变教材范围/)
      assert.ok(messages.some(m => m.content === '项目学习偏好是指什么？'))
      assert.doesNotMatch(system, /合成后台配置/)
      assert.equal(f.session.instructionVersionId, 9)
    }
  })

  test(`有已发布历史版本的教练${transport}仍将内置提示词和原题卡发给模型`, async () => {
    const f = fixture()
    await f.ask(streaming, '为什么解方程要保持等式两边相等？')
    const system = String(f.requests[0].messages[0].content)
    assert.match(system, /一、知识学习闭环/)
    assert.match(system, /【可交互题目协议】/)
    assert.doesNotMatch(system, /合成后台配置/)
    assert.doesNotMatch(system, /5 道代表性/)
    await f.ask(streaming, '开始学习吧')
    const study = String(f.requests.at(-1)!.messages[0].content)
    assert.ok(study.includes('5 道代表性') && !study.includes('课前小测固定为 3 题'))
    assert.doesNotMatch(study, /合成后台配置/)

    await f.ask(streaming)
    const grading = f.requests.at(-1)!.messages
    assert.match(String(grading[0].content), /独立求解以下单选题/)
    assert.doesNotMatch(String(grading[0].content), /课前小测|OUT-\d\d/)
    assert.ok(grading.some(message => String(message.content).includes(card.stem)))
    assert.equal(f.session.instructionVersionId, 9)
  })

  test(`旧通用版本${transport}教材续问发送同版片段并回读来源`, async () => {
    const f = fixture()
    f.messages.push({ id: 700, sessionId: 41, sequence: 700, role: 'user', content: '先解释教材里的等式性质。', contentType: null })
    const result = await f.ask(streaming, '为什么这一步成立？')
    const system = String(f.requests[0].messages[0].content)
    assert.match(system, /等式两边同时加上同一个数，等式仍成立/)
    assert.match(system, /一、知识学习闭环/)
    assert.match(system, /实际由本轮片段支持/)
    assert.doesNotMatch(system, /合成后台配置/)
    assert.deepEqual(f.materialQueries.map(query => query.kbIds), [[11]])
    assert.ok(f.materialQueries[0].history.some(row => row.content === '先解释教材里的等式性质。'))
    assert.deepEqual(result.sources.map(({ documentVersionId, pageStart }: SourceCitation) => [documentVersionId, pageStart]), [[73, 17]])
    assert.equal(f.messages.at(-1).sources[0].documentVersionId, 73)
  })

  test(`旧通用版本${transport}在教材访问失效后不发送模型请求`, async () => {
    const f = fixture()
    f.revokeMaterialAccess()
    await assert.rejects(f.ask(streaming, '为什么这一步成立？'), /当前教材暂不可用/)
    assert.equal(f.requests.length, 0)
    assert.ok(f.accessChecks() >= 2)
  })

  test(`旧通用版本${transport}教材无片段时只使用普通解释边界`, async () => {
    const f = fixture(source(), [])
    const result = await f.ask(streaming, '为什么这一步成立？')
    const system = String(f.requests[0].messages[0].content)
    assert.match(system, /没有可核验的教材片段/)
    assert.match(system, /不得冒充指定教材内容/)
    assert.deepEqual(result.sources, [])
  })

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

  test(`配置教练${transport}模型请求保留超12条历史之外的完整图片和题卡`, async () => {
    const text = '原图有模糊数字[?]，不得补造条件。'.repeat(180) + '最后必要条件：3(x−2)=18。'
    const f = fixture(); f.messages.push(image(1, 1, text))
    await f.ask(streaming)
    const history = f.calls[0].options.historyMessages
    const snapshot = history.find((row: any) => row.contextKind === 'coach-image')
    assert.ok(snapshot.content.includes(text), '图片题面不能按普通历史1500字符裁剪')
    assert.ok(snapshot.content.includes('最后必要条件：3(x−2)=18。'))
    assert.ok(snapshot.content.length > 1500)
    assert.equal(history.at(-1).contextKind, 'coach-answer')
    assert.ok(history.at(-1).content.includes(card.stem))
    assert.equal(f.imageQueries[0].where.sessionId, 41)
    if (streaming) {
      const current = f.messages.find(row => row.role === 'user' && row.content === submission)
      assert.deepEqual(f.imageQueries[0].where.id, { not: current.id })
      assert.deepEqual(f.imageQueries[0].where.sequence, { lt: current.sequence })
    }
  })

  test(`配置教练${transport}图片选择区分最初和最近且不读另一会话`, async () => {
    for (const first of [false, true]) {
      const f = fixture()
      f.messages.push(image(1, 1, '首图完整条件：x+1=3。'), image(2, 2, '最近图完整条件：x+4=9。'), image(900, 900, '另一会话私有条件，不得读取。', 999))
      await f.ask(streaming, first ? '请核对最初上传的题图。' : '请再核对图片的条件。')
      const snapshot = f.calls[0].options.historyMessages.find((row: any) => row.contextKind === 'coach-image')
      assert.ok(snapshot.content.includes(first ? '首图完整条件' : '最近图完整条件'))
      assert.equal(snapshot.content.includes(first ? '最近图完整条件' : '首图完整条件'), false)
      assert.equal(snapshot.content.includes('另一会话私有条件'), false)
      assert.equal(f.imageQueries[0].orderBy.sequence, first ? 'asc' : 'desc')
    }
  })

  test(`配置教练${transport}最近图片未完成时不退回旧图`, async () => {
    const f = fixture(); f.messages.push(image(1, 1, '旧图条件不可替代新图。'), image(2, 2, null))
    await f.ask(streaming, '请继续核对图片的题面。')
    const history = f.calls[0].options.historyMessages
    assert.ok(history.some((row: any) => row.content.includes('该图识别未完成，没有可读取的题面')))
    assert.equal(history.some((row: any) => row.content.includes('旧图条件不可替代新图')), false)
    assert.equal(history.some((row: any) => row.contextKind === 'coach-image'), false)
  })

  test(`配置教练${transport}图片12000预算以内完整保留，超预算不用节选冒充完整题面`, async () => {
    for (const oversized of [false, true]) {
      const text = '条件'.repeat(oversized ? 6000 : 5900) + '不可丢失的尾部条件。'
      const f = fixture(); f.messages.push(image(1, 1, text))
      await f.ask(streaming, '请按这张图片的完整题面核对。')
      const snapshot = f.calls[0].options.historyMessages.find((row: any) => row.contextKind === 'coach-image')
      if (oversized) {
        assert.match(snapshot.content, /超过本轮完整题面预算/)
        assert.equal(snapshot.content.includes('条件条件'), false)
        assert.equal(snapshot.content.includes('不可丢失的尾部条件'), false)
      } else {
        assert.ok(snapshot.content.includes(text))
        assert.ok(snapshot.content.length <= 12000)
      }
    }
  })
}

test('配置教练流式图片快照排除当前轮和之后的消息', async () => {
  const f = fixture(); f.messages.push(image(1, 1, '当前轮之前的完整图条件。'))
  const originalFindMany = f.prisma.chatMessage.findMany
  f.prisma.chatMessage.findMany = async (query: any) => {
    if (query.where.sources) {
      const current = f.messages.find(row => row.role === 'user' && row.content === '请继续核对题图。')
      current.attachments = [{ type: 'image' }]
      current.sources = { coachImageRecognition: { version: 1, text: '当前轮不能作为历史图。' } }
      f.messages.push(image(900, current.sequence + 1, '未来轮题图不能读取。'))
    }
    return originalFindMany(query)
  }
  await f.ask(true, '请继续核对题图。')
  const snapshot = f.calls[0].options.historyMessages.find((row: any) => row.contextKind === 'coach-image')
  assert.ok(snapshot.content.includes('当前轮之前的完整图条件。'))
  assert.equal(snapshot.content.includes('当前轮不能作为历史图'), false)
  assert.equal(snapshot.content.includes('未来轮题图'), false)
})

test('配置教练普通聊天不查题卡，保留原有历史预算', async () => {
  const f = fixture(); await f.ask(false, '请再解释一步。')
  assert.equal(f.sourceQueries.length, 0)
  assert.ok(f.calls[0].options.historyMessages.every((row: any) => !row.contextKind))
})
