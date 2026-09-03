import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LlmService } from '../src/rag/llm.service'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

test('AI 学习教练通过独立系统提示词驱动选择题和填空题', async () => {
  const adapter = new InMemoryChatCompletionAdapter({ 'student-coach': '我们先从教材内容开始做一道练习题。' })
  const service = new LlmService({} as any, {} as any, adapter)
  await service.answerWithGatewayModel(
    '开始学习',
    [{ knowledgeBaseId: 1, documentId: 1, chunkId: 1, fileName: '鲁教版七年级上册.pdf', content: '有理数。', score: 1 }],
    'student-coach',
    8192,
    { subject: '数学', grade: '七年级', promptProfile: 'ai_learning_coach' },
  )
  const systemPrompt = adapter.requests[0].messages[0].content
  assert.match(systemPrompt, /初中数学 AI 学习教练/)
  assert.match(systemPrompt, /single_choice/)
  assert.match(systemPrompt, /fill_blank/)
  assert.match(systemPrompt, /\[AI_COACH_QUESTION\]/)
  assert.match(systemPrompt, /不得声称已写入掌握度/)
})
