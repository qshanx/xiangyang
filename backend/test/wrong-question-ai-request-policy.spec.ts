import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatCompletionError } from '../src/learning-core/ports/chat-completion.port'

const input = { question: { title: 'synthetic' }, phase: 'guide', messages: [{ role: 'user' as const, content: 'help' }] }
const models = [1, 2, 3].map(id => ({ id, provider: 'deepseek', modelCode: `model-${id}` }))
function fixture(complete: (request: any) => Promise<any>, resolve = (model: any) => model.modelCode) {
  let direct = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => models } } as any, {} as any, { complete } as any,
    { resolve } as any, undefined,
    { completeWithModelMessages: async () => { direct++; return JSON.stringify({ reply: 'unexpected direct reply', nextStep: 'guide' }) } } as any,
  )
  return { service, direct: () => direct }
}
test('gateway authentication failure cannot fall through to direct credentials or another model', async () => {
  let calls = 0
  const f = fixture(async () => { calls++; throw new ChatCompletionError('unauthorized', 'private-provider-error', 401) })
  await assert.rejects(f.service.guideWrongQuestion(input), (error: any) => {
    assert.equal(error.getResponse().errors.failure, 'unauthorized')
    assert.equal(error.getResponse().errors.upstreamStatus, 401)
    assert.doesNotMatch(JSON.stringify(error.getResponse()), /private-provider-error/)
    return true
  })
  assert.equal(calls, 1); assert.equal(f.direct(), 0)
})
test('transient gateway failures try at most two distinct candidates without direct fallback', async () => {
  let calls = 0
  const f = fixture(async () => { calls++; throw new ChatCompletionError('upstream_timeout', 'synthetic timeout', 504) })
  await assert.rejects(f.service.guideWrongQuestion(input))
  assert.equal(calls, 2); assert.equal(f.direct(), 0)
})
test('models routed to one gateway alias are not retried as separate targets', async () => {
  let calls = 0
  const f = fixture(async () => { calls++; throw new ChatCompletionError('upstream_unavailable', 'synthetic', 503) }, () => 'same-alias')
  await assert.rejects(f.service.guideWrongQuestion(input))
  assert.equal(calls, 1); assert.equal(f.direct(), 0)
})

test('existing LlmService compatibility call forwards cancellation to its actual fetch', async t => {
  const { LlmService } = await import('../src/rag/llm.service')
  const { WrongQuestionAiRequest } = await import('../src/student/wrong-question-ai-request')
  const model = { id: 1, provider: 'ollama', modelCode: 'test', apiEndpoint: 'http://127.0.0.1/synthetic', encryptedApiKey: '' }
  let upstreamSignal: AbortSignal | undefined, started!: () => void
  const ready = new Promise<void>(resolve => { started = resolve })
  t.mock.method(globalThis, 'fetch', async (_url: any, options: any) => {
    upstreamSignal = options.signal
    started()
    return new Promise((_, reject) => upstreamSignal!.addEventListener('abort', () => reject(upstreamSignal!.reason), { once: true }))
  })
  const registry: any = { get: () => ({ buildChatRequest: () => ({ url: model.apiEndpoint, method: 'POST', headers: {}, body: {} }) }) }
  const llm = new LlmService({ aiModel: { findUnique: async () => model } } as any, registry, {} as any)
  const module = new WrongQuestionAiRequest(registry, {} as any, { resolve: () => null } as any, async () => { throw Error('unexpected') }, llm)
  const controller = new AbortController()
  const pending = module.complete({ model, messages: [{ role: 'user', content: 'synthetic' }], maxTokens: 20, temperature: 0.3, purpose: 'guidance', signal: controller.signal })
  const rejected = assert.rejects(pending, { name: 'AbortError' })
  await ready; controller.abort(); await rejected
  assert.equal(upstreamSignal?.aborted, true)
})
