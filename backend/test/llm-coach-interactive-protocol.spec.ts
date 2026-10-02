import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { LlmService, type AnswerOptions } from '../src/rag/llm.service'
import { ConversationContext } from '../src/rag/conversation-context'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'

for (const streaming of [false, true]) {
  for (const mode of ['plain', 'material', 'configured'] as const) {
    test(`${mode} 教练${streaming ? '流式' : '非流式'}请求保留可交互题卡协议`, async () => {
      const adapter = new InMemoryChatCompletionAdapter({ fixture: '等待学生选择。' })
      const service = new LlmService({} as any, {} as any, adapter)
      let options: AnswerOptions
      if (mode === 'plain') {
        const context = new ConversationContext({ chatMessage: { findMany: async () => [] } } as any, {} as any)
        options = (await context.prepare({ sessionId: 991, knowledgeBaseIds: [], question: '出一道一元二次方程选择题', ordinary: true })).options
      } else if (mode === 'material') {
        options = { conversationBackground: '已选数学教材', instructionPrompts: ['按学生进度学习。'] }
      } else {
        options = { promptProfile: 'ai_learning_coach', coachInstruction: {
          instructionId: 3, versionId: 7, name: '数学教练', requiresKnowledgeBase: false,
          systemPrompt: '按学生要求讲解数学并练习。',
        } }
      }
      if (streaming) {
        const { stream } = await service.answerWithGatewayModelStream('出一道选择题', [], 'fixture', 8192, options)
        for await (const _ of stream) {}
      } else {
        await service.answerWithGatewayModel('出一道选择题', [], 'fixture', 8192, options)
      }
      const prompt = adapter.requests[0].messages[0].content as string
      assert.ok(prompt.includes('[AI_COACH_QUESTION]'), '模型请求必须包含前端可点击题卡协议')
      assert.match(prompt, /type.*single_choice/)
      assert.match(prompt, /type.*fill_blank/)
      assert.match(prompt, /协议块内不得包含正确答案、解析或评分/)
      assert.match(prompt, /开放题直接在普通正文/)
      if (mode !== 'configured') assert.doesNotMatch(prompt, /课前小测固定为 3 题/)
    })
  }
}
