import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

for (const status of [400, 401, 429, 502]) {
  test(`single variant preserves upstream HTTP ${status} without exposing provider content`, async () => {
    const model = { id: 17, provider: 'ollama', modelCode: 'test', encryptedApiKey: '', apiEndpoint: 'http://127.0.0.1/provider' }
    const prisma: any = { aiModel: { findMany: async () => [model], findUnique: async () => model } }
    const registry: any = { get: () => ({ displayName: 'test', buildChatRequest: () => ({ url: model.apiEndpoint, method: 'POST', headers: {}, body: {} }), parseChatResponse: () => '' }) }
    const llm = new LlmService(prisma, registry, {} as any)
    const coach = new StudentWrongQuestionAiAnalysisService(prisma, registry, {} as any, ChatGatewayRouting.disabled(), undefined, llm)
    const original = globalThis.fetch
    globalThis.fetch = async () => new Response('private-provider-body', { status })
    try {
      await assert.rejects(coach.generateSingleVariant({ question: { title: '合成几何题' } }), (error: any) => {
        const response = error.getResponse()
        assert.equal(response.errors.failure, 'upstream_http')
        assert.equal(response.errors.upstreamStatus, status)
        assert.doesNotMatch(JSON.stringify(response), /private-provider-body|127\.0\.0\.1/)
        return true
      })
    } finally { globalThis.fetch = original }
  })
}
