import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { AnthropicAdapter } from '../src/ai-models/adapters/providers/anthropic.adapter'

test('Anthropic adapter preserves embedded system prompts and converts platform image data URLs', () => {
  const adapter = new AnthropicAdapter()
  const request = adapter.buildChatRequest('synthetic-key', {
    model: 'synthetic-model',
    maxTokens: 100,
    temperature: 0.1,
    topP: 1,
    messages: [
      { role: 'system', content: 'Keep the page order.' },
      { role: 'user', content: [
        { type: 'image_url', image_url: { url: 'data:image/png;base64,aGVsbG8=' } },
        { type: 'text', text: 'Read the synthetic page.' },
      ] as any },
    ],
  })
  const body = request.body as any
  assert.equal(body.system, 'Keep the page order.')
  assert.deepEqual(body.messages, [{ role: 'user', content: [
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGVsbG8=' } },
    { type: 'text', text: 'Read the synthetic page.' },
  ] }])
})

test('Anthropic adapter reads text after a reasoning block', () => {
  const adapter = new AnthropicAdapter()
  assert.equal(adapter.parseChatResponse({ content: [
    { type: 'thinking', thinking: 'internal reasoning' },
    { type: 'text', text: '题目转写结果' },
  ] }), '题目转写结果')
})
