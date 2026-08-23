import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'

const adapter = new GenericOpenAiCompatibleAdapter(
  'moonshot',
  'Kimi / Moonshot',
  'https://api.moonshot.cn/v1/chat/completions',
)

test('Kimi K2 requests use the provider-required temperature', () => {
  const testRequest = adapter.buildTestConnectionRequest('test-key', 'kimi-k2.6')
  assert.equal((testRequest.body as any).temperature, 1)

  const chatRequest = adapter.buildChatRequest('test-key', {
    model: 'kimi-k2.6',
    messages: [{ role: 'user', content: '测试' }],
    maxTokens: 100,
    temperature: 0.3,
    topP: 1,
  })
  assert.equal((chatRequest.body as any).temperature, 1)
  assert.equal((chatRequest.body as any).top_p, 0.95)
})

test('other OpenAI-compatible models keep their configured temperature', () => {
  const chatRequest = adapter.buildChatRequest('test-key', {
    model: 'deepseek-chat',
    messages: [{ role: 'user', content: '测试' }],
    maxTokens: 100,
    temperature: 0.3,
    topP: 1,
  })
  assert.equal((chatRequest.body as any).temperature, 0.3)
})
