import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'

const params = {
  model: 'deepseek-v4-pro',
  messages: [{ role: 'user', content: '解释提公因式法' }],
  system: '你是数学老师',
  maxTokens: 800,
  temperature: 0.3,
  topP: 1,
}

test('DeepSeek V4 teaching requests disable hidden reasoning before student-visible content', () => {
  const adapter = new DeepSeekAdapter()

  const chatRequest = adapter.buildChatRequest('test-key', params)
  const streamRequest = adapter.buildStreamRequest('test-key', params)

  assert.deepEqual((chatRequest.body as any).thinking, { type: 'disabled' })
  assert.deepEqual((streamRequest.body as any).thinking, { type: 'disabled' })
})

test('the configured deepseek-chat alias also disables hidden reasoning', () => {
  const adapter = new DeepSeekAdapter()
  const aliasParams = { ...params, model: 'deepseek-chat' }

  const chatRequest = adapter.buildChatRequest('test-key', aliasParams)
  const streamRequest = adapter.buildStreamRequest('test-key', aliasParams)

  assert.deepEqual((chatRequest.body as any).thinking, { type: 'disabled' })
  assert.deepEqual((streamRequest.body as any).thinking, { type: 'disabled' })
})
