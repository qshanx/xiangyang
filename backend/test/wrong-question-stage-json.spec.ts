import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ModelCompletionError } from '../src/rag/llm.service'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'

function fixture(outputs: string[]) {
  const calls: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'deepseek-flash' }] } } as any,
    {} as any,
    { complete: async (request: any) => { calls.push(request); return { content: outputs[Math.min(calls.length - 1, outputs.length - 1)] } } } as any,
    { resolve: () => 'fixture' } as any,
  )
  return { service, calls }
}
const input = { mode: 'explain', messages: [{ role: 'user', content: '请开始费曼提问' }] }

test('阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文', async () => {
  const f = fixture([String.raw`{"reply":"为什么 $\angle A$ 相等？"}`, JSON.stringify({ reply: '为什么 $\\angle A$ 相等？' })])
  assert.equal((await f.service.discussLearning(input)).reply, '为什么 $\\angle A$ 相等？')
  assert.equal(f.calls.length, 2)
  assert.deepEqual(f.calls[1].messages[1], input.messages[0])
})

test('连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡', async () => {
  const f = fixture(['{"reply":'])
  await assert.rejects(f.service.discussLearning(input), (error: any) => {
    assert.doesNotMatch(error.message, /错题卡|重新上传|调整提示词/)
    return true
  })
  assert.equal(f.calls.length, 2)
})

test('合法 JSON 缺少 reply 不伪造回复', async () => {
  const f = fixture(['{"score":100}'])
  await assert.rejects(f.service.discussLearning(input))
  assert.equal(f.calls.length, 1)
})

test('有效阶段回复不额外调用模型', async () => {
  const f = fixture([JSON.stringify({ reply: '你能解释这一步吗？' })])
  assert.equal((await f.service.discussLearning(input)).reply, '你能解释这一步吗？')
  assert.equal(f.calls.length, 1)
})

test('HTML 上游错误保持接口分类，不进行格式修复', async () => {
  let calls = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'deepseek-flash' }] } } as any,
    {} as any, {} as any, { resolve: () => null } as any, undefined,
    { completeWithModelMessages: async () => { calls++; throw new ModelCompletionError('invalid_provider_response', 'invalid', 200, 'html') } },
  )
  await assert.rejects(service.discussLearning(input), (error: any) => {
    assert.equal(error.failure, 'invalid_provider_response')
    assert.equal(error.responseFormat, 'html')
    return true
  })
  assert.equal(calls, 1)
})

test('格式修复失败后停止，不再换模型叠加请求', async () => {
  let calls = 0
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [1, 2].map(id => ({ id, provider: 'deepseek', modelCode: 'deepseek-flash' })) } } as any,
    {} as any, { complete: async () => { calls++; return { content: '{"reply":' } } } as any,
    { resolve: (model: any) => `fixture-${model.id}` } as any,
  )
  await assert.rejects(service.discussLearning(input))
  assert.equal(calls, 2)
})

for (const repaired of [true, false]) test(`真实阶段入口经过 JSON 解析：修复${repaired ? '成功只保存一次' : '失败不改变状态'}`, async () => {
  const f = fixture(repaired ? ['{"reply":', '{"reply":"请解释中间项为什么是负六倍。"}'] : ['{"reply":'])
  const row: any = { id: 7, userId: 8, coachingState: { version: 0, phase: 'guide', viewPhase: 'guide', messages: [{ role: 'user', content: '我理解了平方公式' }] }, userAnswer: 'B', correctAnswer: 'A', question: { title: '分解因式', type: 'single_choice', options: [], knowledgePoints: [], subject: { name: '数学' } } }
  const before = structuredClone(row)
  let saves = 0
  const prisma: any = { wrongQuestion: {
    findFirst: async () => structuredClone(row),
    updateMany: async ({ data }: any) => { saves++; Object.assign(row, structuredClone(data)); return { count: 1 } },
  }, studentWrongQuestionSourceImage: { findFirst: async () => null }, studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null } }
  prisma.$transaction = async (run: any) => run(prisma)
  const service = new StudentUploadedWrongQuestionService(prisma, f.service)
  const command = { action: 'navigate', viewPhase: 'explain', message: '', version: 0, requestId: 'stage-json-test' }
  if (repaired) {
    await service.learningAction(8, 7, command)
    assert.equal(row.coachingState.viewPhase, 'explain')
    await service.learningAction(8, 7, command)
    assert.equal(saves, 1)
    assert.equal(f.calls.length, 2)
  } else {
    await assert.rejects(service.learningAction(8, 7, command))
    assert.deepEqual(row, before)
    assert.equal(saves, 0)
  }
})
