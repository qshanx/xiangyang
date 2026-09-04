import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'

test('HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint', async () => {
  let capturedBody: any = null
  const adapter = new HttpChatCompletionAdapter({
    baseUrl: 'https://gateway.example.com',
    accessSecret: 'gateway-access-secret',
  }, async (_url, options) => {
    capturedBody = JSON.parse(String(options?.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"title":"题目"}' } }] }), { status: 200 })
  })

  await adapter.complete({
    modelAlias: 'wrong-question-kimi-vision',
    messages: [{ role: 'user', content: [
      { type: 'text', text: '识别错题图片' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,cXVlc3Rpb24taW1hZ2U=' } },
    ] }],
    maxTokens: 4096,
    temperature: 0.3,
  })

  assert.equal(capturedBody.model, 'wrong-question-kimi-vision')
  assert.deepEqual(capturedBody.messages[0].content[1], {
    type: 'image_url', image_url: { url: 'data:image/jpeg;base64,cXVlc3Rpb24taW1hZ2U=' },
  })
})
