import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ServiceUnavailableException } from '@nestjs/common'
import { TestCenterAi } from '../src/test-center/test-center.ai'
import { ModelCompletionError } from '../src/rag/llm.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

test('未指定识图模型时优先使用已验证的默认模型', async () => {
  const prior = process.env.TEST_CENTER_VISION_MODEL_ID
  delete process.env.TEST_CENTER_VISION_MODEL_ID
  const model: any = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', maxTokensLimit: 12000 }
  let query: any
  const db: any = { aiModel: { findFirst: async (input: any) => { query = input; return model } } }
  let call: any
  const llm: any = {
    recognizeChatImages: async () => { throw new Error('不应回退到旧识图路由') },
    completeWithModelMessages: async (...input: any[]) => { call = input; return '试卷转写' },
  }
  try {
    const ai = new TestCenterAi(db, llm, {} as any, new ChatGatewayRouting(false, {}))
    assert.equal(await ai.image(Buffer.from('image'), 'image/png'), '试卷转写')
    assert.deepEqual(query.where, { isActive: 1, connectionStatus: 1 })
    assert.deepEqual(query.orderBy, [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }])
    assert.equal(call[0], 1)
    assert.match(call[1][1].content[0].image_url.url, /^data:image\/png;base64,/)
  } finally {
    if (prior === undefined) delete process.env.TEST_CENTER_VISION_MODEL_ID
    else process.env.TEST_CENTER_VISION_MODEL_ID = prior
  }
})

test('图片模型上游失败时返回可重试的服务错误', async () => {
  const model: any = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', maxTokensLimit: 12000 }
  const db: any = { aiModel: { findFirst: async () => model } }
  const llm: any = { completeWithModelMessages: async () => { throw new Error('upstream rejected image') } }
  const ai = new TestCenterAi(db, llm, {} as any, new ChatGatewayRouting(false, {}))
  await assert.rejects(() => ai.image(Buffer.from('image'), 'image/png'), (error: unknown) => {
    assert.ok(error instanceof ServiceUnavailableException)
    assert.match((error as Error).message, /图片识别服务暂不可用/)
    return true
  })
})

test('图片模型限流和凭据错误会返回可操作的提示', async () => {
  const model: any = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', maxTokensLimit: 12000 }
  const db: any = { aiModel: { findFirst: async () => model } }
  let upstreamStatus = 429
  const llm: any = { completeWithModelMessages: async () => { throw new ModelCompletionError('upstream_http', 'provider failure', upstreamStatus) } }
  const ai = new TestCenterAi(db, llm, {} as any, new ChatGatewayRouting(false, {}))
  await assert.rejects(() => ai.image(Buffer.from('image'), 'image/png'), (error: unknown) => {
    assert.ok(error instanceof ServiceUnavailableException)
    const response = (error as ServiceUnavailableException).getResponse() as any
    assert.match(response.message, /服务繁忙/)
    assert.equal(response.retryable, true)
    assert.equal(response.retryAfterSeconds, 60)
    return true
  })
  upstreamStatus = 401
  await assert.rejects(() => ai.image(Buffer.from('image'), 'image/png'), (error: unknown) => {
    assert.ok(error instanceof ServiceUnavailableException)
    const response = (error as ServiceUnavailableException).getResponse() as any
    assert.match(response.message, /凭据不可用/)
    assert.equal(response.retryable, false)
    return true
  })
})
