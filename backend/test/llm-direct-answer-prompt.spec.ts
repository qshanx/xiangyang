import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'

test('教材直接问答使用精简专用提示词，完整作答且不泄露思考过程', () => {
  const service = new LlmService({} as any, {} as any)
  const prompt = (service as any).buildSystemPrompt('[S1] 5x=10，x=2，y=3。', {
    subject: '数学',
    teacherName: 'Seven老师',
    responseMode: 'direct_answer',
  })

  assert.match(prompt, /必须完成计算并给出最终结果/)
  assert.match(prompt, /不得输出思考过程/)
  assert.match(prompt, /原命题成立不代表它的逆命题必然成立/)
  assert.match(prompt, /复述定义或定理时.*不添加额外条件/)
  assert.match(prompt, /\[S1\] 5x=10，x=2，y=3/)
  assert.doesNotMatch(prompt, /Seven诊断式教学规则/)
  assert.doesNotMatch(prompt, /我先不直接告诉你答案/)
})

test('教材方程组答案不完整时，从命中原文补齐最终解', () => {
  const service = new LlmService({} as any, {} as any)
  const chunks = [
    { chunkId: 1, documentId: 2, fileName: '讲义.docx', knowledgeBaseId: 1, score: 1, content: '加减消元法可以消去一个未知数。' },
    { chunkId: 2, documentId: 1, fileName: '教材.pdf', knowledgeBaseId: 1, score: 2, content: '上一个例题的解是 x = 10，y = 21。3 x + 5 y = 21，2 x - 5 y = -11。两式相加得 5 x = 10，x = 2。将 x = 2 代入得 y = 3。' },
  ]

  const completed = (service as any).ensureDirectAnswerCompleteness(
    '用加减消元法解方程组：3x+5y=21，2x-5y=-11。',
    '两个方程相加后得 5x=10。[S2]',
    chunks,
  )

  assert.match(completed, /x = 2，y = 3。\[S2\]/)
})
