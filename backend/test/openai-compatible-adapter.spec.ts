import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'

const adapter = new GenericOpenAiCompatibleAdapter(
  'moonshot',
  'Kimi / Moonshot',
  'https://api.moonshot.cn/v1/chat/completions',
)

test('Kimi K2.6 requests disable thinking for responsive student answers', () => {
  const testRequest = adapter.buildTestConnectionRequest('test-key', 'kimi-k2.6')
  assert.equal((testRequest.body as any).temperature, 0.6)
  assert.deepEqual((testRequest.body as any).thinking, { type: 'disabled' })

  const chatRequest = adapter.buildChatRequest('test-key', {
    model: 'kimi-k2.6',
    messages: [{ role: 'user', content: '测试' }],
    maxTokens: 100,
    temperature: 0.3,
    topP: 1,
  })
  assert.equal((chatRequest.body as any).temperature, 0.6)
  assert.equal((chatRequest.body as any).top_p, 0.95)
  assert.deepEqual((chatRequest.body as any).thinking, { type: 'disabled' })
})

test('Kimi K3 uses max_completion_tokens and omits its fixed sampling parameters', () => {
  const testRequest = adapter.buildTestConnectionRequest('test-key', 'kimi-k3')
  assert.equal((testRequest.body as any).max_completion_tokens, 50)
  assert.equal((testRequest.body as any).max_tokens, undefined)
  assert.equal((testRequest.body as any).temperature, undefined)
  assert.equal((testRequest.body as any).top_p, undefined)

  const chatRequest = adapter.buildChatRequest('test-key', {
    model: 'kimi-k3',
    messages: [{ role: 'user', content: '测试' }],
    maxTokens: 100,
    temperature: 0.3,
    topP: 1,
  })
  assert.equal((chatRequest.body as any).max_completion_tokens, 100)
  assert.equal((chatRequest.body as any).max_tokens, undefined)
  assert.equal((chatRequest.body as any).temperature, undefined)
  assert.equal((chatRequest.body as any).top_p, undefined)
  assert.equal((chatRequest.body as any).reasoning_effort, 'low')
  assert.equal((chatRequest.body as any).thinking, undefined)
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
  assert.equal((chatRequest.body as any).thinking, undefined)
})
