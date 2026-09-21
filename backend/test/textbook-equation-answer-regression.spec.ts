import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { LlmService } from '../src/rag/llm.service'

// Question and supporting passage come from the independently recorded failure.
const failure = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/textbook-equation-regression.json'), 'utf8'))
const source = failure.sources[0]
const chunks = [
  { chunkId: 466, documentId: 6, fileName: '讲义.docx', knowledgeBaseId: 1, score: 1, content: '加减消元法可以消去一个未知数。' },
  { chunkId: source.chunkId, documentId: source.documentId, fileName: source.documentName, knowledgeBaseId: 1, score: 1, pageStart: source.pageStart, pageEnd: source.pageEnd, content: source.snippet },
]
const service = new LlmService({} as any, {} as any, {} as any)
const complete = (answer: string, evidence = chunks) => (service as any).ensureDirectAnswerCompleteness(failure.question, answer, evidence) as string

for (const [name, answer] of [
  ['第二轮原始回答停在追问', failure.rawAnswer],
  ['第四轮停在消元中间式', '两个方程中 y 的系数互为相反数，两式相加得 5x=10。[S2]'],
  ['第五轮只有方法', '因为 +5 与 -5 互为相反数，两式相加可以消去 y。[S2]'],
]) {
  test(`M7B-02 ${name}：真实原文没有重列题干时仍补齐正确解`, () => {
    const result = complete(answer)
    assert.match(result, /x = 2，y = 3。\[S2\]/)
    assert.match(result, /5x=10/)
    assert.match(result, /代入第一个方程/)
    assert.doesNotMatch(result, /最终解：x = 10/)
  })
}

test('M7B-02 第六轮错抽取：不将系数项和题目常数当成最终解', () => {
  const answer = '两式相加消去 y，得到 5x=10。'
  const evidence = [{ ...chunks[1], content: `${failure.question} 两式相加得 5x=10。上一个例题 x=10，y=21。` }]
  assert.equal(complete(answer, evidence), answer)
})

test('M7B-02 不将表达式或更长数值的前缀抽成满足方程的解', () => {
  const answer = '两式相加消去 y。'
  for (const values of ['x=2.5，y=3.5', 'x=2/3，y=3/4', 'x=2+1，y=3+1', '5x=2，6y=3']) {
    assert.equal(complete(answer, [{ ...chunks[1], content: `${failure.question} ${values}` }]), answer, values)
  }
})

test('M7B-02 已有正确完整回答不重复追加，没有来源不补写答案', () => {
  const answer = '因为 y 的系数互为相反数，两式相加得 5x=10，x=2；代入得 y=3。[S2]'
  assert.equal(complete(answer), answer)
  assert.equal(complete('两式相加得 5x=10。', []), '两式相加得 5x=10。')
})

test('M7B-02 网关问答入口使用真实片段补齐，保留来源编号和教材页', async () => {
  const gateway = new LlmService({} as any, {} as any, {
    complete: async (request: any) => {
      const prompt = request.messages[0].content
      assert.match(prompt, /必须完成计算并给出最终结果/)
      assert.ok(prompt.includes(source.snippet))
      assert.match(prompt, /\[S2\].*PDF 第 16 页/)
      return { content: '因为 y 的系数互为相反数，相加消去 y，得 5x=10。[S2]' }
    },
  } as any)
  const result = await gateway.answerWithGatewayModel(failure.question, chunks, 'test', 2048, { responseMode: 'direct_answer' })
  assert.match(result.content, /x = 2，y = 3。\[S2\]/)
  assert.equal(result.sources[1].chunkId, 229)
})

test('方程补齐不依赖固定答案，且对不支持或不唯一的方程组保持原回答', () => {
  const answer = '相加可以消去 y。'
  const evidence = [{ ...chunks[1], content: '两式相加，x=-1，代入得 y=4。' }]
  const result = (service as any).ensureDirectAnswerCompleteness('解方程组：2x+3y=10，x-3y=-13。', answer, evidence)
  assert.match(result, /3x=-3/)
  assert.match(result, /x = -1，y = 4/)
  for (const question of ['解方程组：3.5x+5y=21，2x-5y=-11。', '解方程组：3x+5y=21.5，2x-5y=-11。', '解方程组：x+1y=5，2x+2y=10。']) {
    assert.equal((service as any).ensureDirectAnswerCompleteness(question, answer, chunks), answer)
  }
})

test('M7B-02 直连模型入口与网关入口执行同一补齐校验', async () => {
  const direct = new LlmService({ aiModel: { findUnique: async () => ({
    id: 1, provider: 'ollama', modelCode: 'test', encryptedApiKey: '',
  }) } } as any, {} as any, {} as any)
  ;(direct as any).callAdapterChat = async () => '两式相加消去 y，得 5x=10。[S2]'
  const result = await direct.answerWithModel(failure.question, chunks, 1, { responseMode: 'direct_answer' })
  assert.match(result.content, /x = 2，y = 3。\[S2\]/)
  assert.equal(result.sources[1].chunkId, 229)
})
