import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService, ModelCompletionError } from '../src/rag/llm.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

const cases = [
  ...[400, 401, 429, 502].map(status => ({ status, body: 'private-provider-body', failure: 'upstream_http', format: undefined as string | undefined })),
  ...[
    { body: '<html>private-provider-body</html>', format: 'html' },
    { body: 'data: {"content":"private-provider-body"}\n\n', format: 'sse' },
    { body: '{"private-provider-body":', format: 'json' },
    { body: '', format: 'empty' },
  ].map(value => ({ ...value, status: 200, failure: 'invalid_provider_response' })),
]
for (const { status, body, failure, format } of cases) {
  test(`single variant preserves safe failure category: HTTP ${status} ${format || ''}`, async () => {
    const model = { id: 17, provider: 'ollama', modelCode: 'test', encryptedApiKey: '', apiEndpoint: 'http://127.0.0.1/provider' }
    const prisma: any = { aiModel: { findMany: async () => [model], findUnique: async () => model } }
    const registry: any = { get: () => ({ displayName: 'test', buildChatRequest: () => ({ url: model.apiEndpoint, method: 'POST', headers: {}, body: {} }), parseChatResponse: () => '' }) }
    const llm = new LlmService(prisma, registry, {} as any)
    const coach = new StudentWrongQuestionAiAnalysisService(prisma, registry, {} as any, ChatGatewayRouting.disabled(), undefined, llm)
    const original = globalThis.fetch
    globalThis.fetch = async () => new Response(body, { status })
    try {
      await assert.rejects(coach.generateSingleVariant({ question: { title: '合成几何题' } }), (error: any) => {
        const response = error.getResponse()
        assert.equal(response.errors.failure, failure)
        assert.equal(response.errors.upstreamStatus, status)
        assert.equal(response.errors.responseFormat, format)
        assert.doesNotMatch(JSON.stringify(response), /private-provider-body|127\.0\.0\.1/)
        return true
      })
    } finally { globalThis.fetch = original }
  })
}

const validVariant = { title: '计算 2+3', type: 'fill_blank', difficulty: 1, correctAnswer: '5', analysis: '相加得5', options: [], requiresDiagram: false, diagram: null }
function variantCoach(complete: (id: number, messages: any[]) => Promise<string>) {
  return new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 17, provider: 'deepseek', modelCode: 'deepseek-flash' }, { id: 10, provider: 'deepseek', modelCode: 'deepseek-flash' }] } } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled(), undefined,
    { completeWithModelMessages: complete } as any,
  )
}
test('single variant repairs invalid structured output once on the responding model before trying an old connection', async () => {
  const calls: any[] = []
  const coach = variantCoach(async (id, messages) => {
    calls.push({ id, messages })
    if (id !== 17) throw new ModelCompletionError('invalid_provider_response', 'bad envelope', 200, 'html')
    return JSON.stringify(calls.length === 1 ? { ...validVariant, type: 'single_choice' } : validVariant)
  })
  const result = await coach.generateSingleVariant({ question: { title: '合成原题' } })
  assert.equal(result.correctAnswer, '5')
  assert.deepEqual(calls.map(call => call.id), [17, 17])
  assert.match(calls[1].messages.at(-1).content, /变式选项或答案不完整/)
  assert.equal(calls[1].messages.at(-2).role, 'assistant')
})
test('a later HTML connection error does not hide a completed model response that failed variant validation', async () => {
  const calls: number[] = []
  const coach = variantCoach(async id => {
    calls.push(id)
    if (id === 10) throw new ModelCompletionError('invalid_provider_response', 'bad envelope', 200, 'html')
    return JSON.stringify({ ...validVariant, requiresDiagram: true })
  })
  await assert.rejects(coach.generateSingleVariant({}), (error: any) => {
    assert.equal(error.getResponse().errors.failure, 'invalid_response')
    assert.match(error.message, /变式题缺少必要图形/)
    return true
  })
  assert.deepEqual(calls, [17, 17, 10], 'repair has a single bounded budget')
})
