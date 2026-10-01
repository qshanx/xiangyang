import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { LlmService } from '../src/rag/llm.service'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

function verifyPresentation(prompt: string) {
  assert.match(prompt, /【教学回复排版】/)
  assert.ok(prompt.includes('\\boxed{...}'))
  assert.match(prompt, /只给提示、等待学生作答时，不提前给出或加框答案/)
}

for (const mode of ['guide', 'explain', 'practice']) {
  test(`错题教练 ${mode} 模型请求包含排版规范但不改变答案披露规则`, async () => {
    const calls: any[] = []
    const service = new StudentWrongQuestionAiAnalysisService(
      { aiModel: { findMany: async () => [{ provider: 'openai', modelCode: 'fixture' }] } } as any,
      {} as any,
      { complete: async (request: any) => { calls.push(request); return { content: JSON.stringify({ reply: '请先观察中间项。' }) } } } as any,
      { resolve: () => 'fixture' } as any,
    )
    await service.discussLearning({ mode, messages: [{ role: 'user', content: '给我一点提示' }] })
    verifyPresentation(calls[0].messages[0].content)
  })
}

test('未选教材但启用富内容的普通教练也收到排版规范', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'layout': '分段讲解。' })
  const service = new LlmService({} as any, {} as any, adapter)
  await service.answerWithGatewayModel('解释方差', [], 'layout', 8192, { rawConversation: true, richContentOutput: true })
  verifyPresentation(adapter.requests[0].messages[0].content as string)
})
