import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { OllamaAdapter } from '../src/ai-models/adapters/providers/ollama.adapter'

test('Ollama chat disables thinking for responsive student answers', () => {
  const adapter = new OllamaAdapter()
  const request = adapter.buildChatRequest('', {
    model: 'qwen3:30b',
    messages: [{ role: 'user', content: '解释加减消元法' }],
    system: '你是数学老师',
    maxTokens: 800,
    temperature: 0.2,
    topP: 0.9,
  })
  const body = request.body as any

  assert.equal(body.think, false)
  assert.equal(body.options.num_predict, 800)
})

test('Ollama direct answers can use a reproducible zero-temperature seed', () => {
  const adapter = new OllamaAdapter()
  const request = adapter.buildChatRequest('', {
    model: 'gemma4:latest',
    messages: [{ role: 'user', content: '解方程组' }],
    system: '只根据教材回答',
    maxTokens: 800,
    temperature: 0,
    topP: 1,
  })
  const body = request.body as any

  assert.equal(body.options.temperature, 0)
  assert.equal(body.options.seed, 42)
})
