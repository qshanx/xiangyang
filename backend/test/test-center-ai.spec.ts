import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { TestCenterAi } from '../src/test-center/test-center.ai'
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
