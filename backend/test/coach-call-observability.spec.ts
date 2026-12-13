import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'

function fixture() {
  const rows: any[][] = []
  const prisma: any = {
    $executeRaw: async (_sql: any, ...values: any[]) => { rows.push(values) },
    aiModel: { findUnique: async () => ({ id: 1, provider: 'ollama', modelCode: 'synthetic', encryptedApiKey: '', apiEndpoint: 'http://localhost/test' }) },
    chatMessage: { findMany: async () => [] },
  }
  const service = new LlmService(prisma, { get: () => ({ supportsStreaming: () => true }) } as any, {
    complete: async () => ({ content: '回答' }),
    stream: async function* () { yield { content: '网关回答' } },
  } as any)
  return { rows, prisma, service }
}

test('普通教练上下文及模型分别统计，正文与学生标识不入观测', async () => {
  const { rows, prisma, service } = fixture()
  const turn = await new ConversationContext(prisma, {} as any).prepare({ sessionId: 987654, knowledgeBaseIds: [], question: 'PRIVATE_QUESTION', ordinary: true })
  ;(service as any).callAdapterStream = async function* () { yield 'PRIVATE_ANSWER' }
  const { stream } = await service.answerWithModelStream('PRIVATE_QUESTION', [], 1, turn.options)
  for await (const _ of stream) {}
  assert.deepEqual(rows.map(r => [r[0], r[4], r[5]]), [['coach_context', false, 'success'], ['coach_chat', true, 'success']])
  assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_|987654/)
})

test('普通模型非流式与网关流式各记录一次', async () => {
  const { rows, service } = fixture()
  ;(service as any).callAdapterChat = async () => '回答'
  await service.answerWithModel('问', [], 1, { rawConversation: true, observationOperation: 'coach_chat' })
  const { stream } = await service.answerWithGatewayModelStream('问', [], 'alias-test', 100, { rawConversation: true, observationOperation: 'coach_chat' })
  for await (const _ of stream) {}
  assert.equal(rows.length, 2)
  assert.deepEqual(rows.map(r => [r[0], r[3], r[4], r[5]]), [['coach_chat', 'configured_endpoint', false, 'success'], ['coach_chat', 'gateway', true, 'success']])
})

test('上下文失败仍抛原错，正式任务不被当成普通对话统计', async () => {
  const { rows, prisma } = fixture()
  const context = new ConversationContext(prisma, {} as any)
  await context.prepare({ sessionId: 1, knowledgeBaseIds: [], question: '问', ordinary: false })
  assert.equal(rows.length, 0)
  const failure = new Error('context-private-error')
  prisma.chatMessage.findMany = async () => { throw failure }
  await assert.rejects(context.prepare({ sessionId: 1, knowledgeBaseIds: [], question: '问', ordinary: true }), e => e === failure)
  assert.equal(rows[0][5], 'failed')
  assert.doesNotMatch(JSON.stringify(rows), /context-private-error/)
})

test('普通教练保存同次网关上游型号与回退状态，缺证据和异常不能冒充型号', async () => {
  const traceId = '5ce26379-94d9-4222-abcc-64eeac4292e9'
  const cases = [
    { route: 'primary', models: ['gpt-6.2-sol'], done: true, status: 'reported' },
    { route: 'fallback', models: ['fallback-model'], done: true, status: 'reported' },
    { route: '', models: [undefined], done: true, status: 'missing' },
    { route: 'primary', models: ['gpt-6.2-sol', 'other-model'], done: true, status: 'conflict' },
    { route: 'primary', models: ['private prompt'], done: true, status: 'invalid' },
    { route: 'primary', models: ['gpt-6.2-sol'], done: false, status: 'incomplete' },
  ]
  for (const sample of cases) {
    const { rows, prisma } = fixture()
    const adapter = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'fixture' }, async () => {
      const data = sample.models.map(model => 'data: ' + JSON.stringify({ model, choices: [{ delta: { content: 'PRIVATE_ANSWER' } }] }))
      if (sample.done) data.push('data: [DONE]')
      return new Response(data.join('\n\n') + '\n\n', { headers: { 'x-ai-route-result': sample.route } })
    })
    const service = new LlmService(prisma, {} as any, adapter)
    const { stream } = await service.answerWithGatewayModelStream('PRIVATE_QUESTION', [], 'gpt-6-2-sol', 100, {
      rawConversation: true, upstreamReceipt: { traceId, attempt: sample.route === 'fallback' ? 'fallback' : 'primary' },
    })
    const received: string[] = []
    const consume = async () => { for await (const piece of stream) received.push(piece) }
    if (sample.done) await consume()
    else await assert.rejects(consume(), { code: 'upstream_stream_failed' })
    assert.deepEqual(received, sample.models.map(() => 'PRIVATE_ANSWER'))
    assert.equal(rows.length, 1)
    assert.equal(rows[0][0], 'coach_upstream_model')
    assert.equal(rows[0][5], sample.done ? 'success' : 'failed')
    assert.deepEqual(JSON.parse(rows[0][9]), {
      traceId, attempt: sample.route === 'fallback' ? 'fallback' : 'primary',
      gatewayRoute: sample.route || 'unknown', modelStatus: sample.status,
      ...(sample.status === 'reported' ? { upstreamModel: sample.models[0] } : {}),
    })
    assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_|private prompt/)
  }
})

test('直连回退保留同次关联但不把配置型号写成上游实际型号', async () => {
  const traceId = '5ce26379-94d9-4222-abcc-64eeac4292e9'
  const { rows, service } = fixture()
  ;(service as any).callAdapterStream = async function* () { yield 'PRIVATE_ANSWER' }
  const { stream } = await service.answerWithModelStream('PRIVATE_QUESTION', [], 1, {
    rawConversation: true, upstreamReceipt: { traceId, attempt: 'fallback' },
  })
  for await (const _ of stream) {}
  assert.equal(rows[0][0], 'coach_upstream_model')
  assert.equal(rows[0][5], 'success')
  assert.deepEqual(JSON.parse(rows[0][9]), { traceId, attempt: 'fallback', modelStatus: 'unavailable', gatewayRoute: 'not_used' })
  assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_/)
})
