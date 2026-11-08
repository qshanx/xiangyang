import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createServer, type ServerResponse } from 'node:http'
import { LlmService } from '../src/rag/llm.service'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'

const textFrame = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`

async function fixture(handler: (res: ServerResponse) => void, requestTimeout?: number) {
  const server = createServer((req, res) => { req.resume(); res.writeHead(200, { 'Content-Type': 'text/event-stream' }); handler(res) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(server.address() as any).port}/v1/chat/completions`
  const service = new LlmService({ aiModel: { findUnique: async () => ({ id: 7, provider: 'ollama', modelCode: 'synthetic', apiEndpoint: url, maxTokensLimit: 100, timeoutMs: 2000, encryptedApiKey: '' }) } } as any, {
    get: () => ({ displayName: '本地测试', supportsStreaming: () => true,
      buildStreamRequest: () => ({ url, method: 'POST', headers: {}, body: {}, timeout: requestTimeout }),
      parseStreamLine: (line: string) => line === 'data: [DONE]' ? { done: true }
        : line.startsWith('data: ') ? { content: JSON.parse(line.slice(6)).choices[0].delta.content } : null,
    }),
  } as any, {} as any)
  return { service, url, close: async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())) } }
}

test('首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流', async () => {
  const previous = process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS
  process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS = '1000'
  const f = await fixture(res => { res.write(textFrame('先通分')); const timer = setTimeout(() => res.end(textFrame('再相加') + 'data: [DONE]\n\n'), 1200); res.on('close', () => clearTimeout(timer)) })
  try {
    const { stream } = await f.service.answerWithModelStream('怎么算', [], 7, { rawConversation: true })
    const received: string[] = []
    for await (const text of stream) received.push(text)
    assert.deepEqual(received, ['先通分', '再相加'])
  } finally { await f.close(); if (previous === undefined) delete process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS; else process.env.DIRECT_STREAM_FIRST_CONTENT_TIMEOUT_MS = previous }
})

test('配置的流式总期限不再截断健康长回答', { timeout: 5000 }, async () => {
  const f = await fixture(res => {
    res.write(textFrame('开始输出'))
    const timer = setTimeout(() => res.end(textFrame('继续输出') + 'data: [DONE]\n\n'), 2200)
    res.on('close', () => clearTimeout(timer))
  })
  try {
    const { stream } = await f.service.answerWithModelStream('怎么算', [], 7, { rawConversation: true })
    const received: string[] = []
    for await (const text of stream) received.push(text)
    assert.deepEqual(received, ['开始输出', '继续输出'])
  } finally { await f.close() }
})

for (const gateway of [false, true]) {
  test(`${gateway ? '网关' : '直连'}停止信号关闭实际 HTTP 上游连接`, { timeout: 5000 }, async () => {
    let closeConnection!: () => void
    const closed = new Promise<void>(resolve => { closeConnection = resolve })
    const f = await fixture(res => { res.write(textFrame('已开始')); res.on('close', closeConnection) })
    const abort = new AbortController()
    try {
      const stream = gateway
        ? new HttpChatCompletionAdapter({ baseUrl: f.url.replace('/v1/chat/completions', ''), accessSecret: 'synthetic-test' }).stream({ modelAlias: 'test', messages: [{ role: 'user', content: 'test' }], maxTokens: 100, temperature: 0, signal: abort.signal })
        : (await f.service.answerWithModelStream('test', [], 7, { rawConversation: true, signal: abort.signal })).stream
      let received = false
      await assert.rejects(async () => { for await (const _ of stream) { received = true; abort.abort() } })
      assert.equal(received, true, 'a provider timeout without a first chunk is not cancellation')
      assert.equal(abort.signal.aborted, true)
      await closed // The test deadline also covers upstream socket closure.
    } finally { await f.close() }
  })
}

test('消费者结束迭代也关闭上游，不等待总超时', async () => {
  let closed = false
  const f = await fixture(res => { res.write(textFrame('已开始')); res.on('close', () => { closed = true }) })
  try {
    const { stream } = await f.service.answerWithModelStream('test', [], 7, { rawConversation: true })
    for await (const _ of stream) break
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(closed, true)
  } finally { await f.close() }
})

test('上游半段后关闭，不能作为完整回答返回', async () => {
  const f = await fixture(res => res.end(textFrame('半段答案')))
  try {
    const { stream } = await f.service.answerWithModelStream('test', [], 7, { rawConversation: true })
    const received: string[] = []
    await assert.rejects(async () => { for await (const text of stream) received.push(text) }, /ended unexpectedly/)
    assert.deepEqual(received, ['半段答案'])
  } finally { await f.close() }
})

test('配置总期限较长时，首正文不能被适配器默认短期限提前截断', async () => {
  const f = await fixture(res => {
    const timer = setTimeout(() => res.end(textFrame('完整回复') + 'data: [DONE]\n\n'), 150)
    res.on('close', () => clearTimeout(timer))
  }, 40)
  try {
    const { stream } = await f.service.answerWithModelStream('你好', [], 7, { rawConversation: true })
    const received: string[] = []
    for await (const text of stream) received.push(text)
    assert.deepEqual(received, ['完整回复'])
  } finally { await f.close() }
})
