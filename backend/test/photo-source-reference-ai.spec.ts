import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

const flash = { id: 2, isActive: 1, allowStudentSelect: 1, provider: 'deepseek', modelCode: 'deepseek-flash', connectionStatus: 1, apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', updatedAt: new Date('2026-10-07T00:00:00.000Z'), encryptedApiKey: 'synthetic-never-dispatched' }
const source = () => ({ title: '解方程组：\\begin{cases}x+y=3\\\\x-y=1\\end{cases}', type: 'short_answer', options: [], subject: '数学', difficulty: 1, userAnswer: '旧作答', correctAnswer: '旧答案', analysis: '旧解析', stepHints: ['旧提示'], diagramDescription: '图中AB平行CD', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
const answer = { solvable: true, correctAnswer: 'x=2，y=1', analysis: '相加得x=2，代回得y=1。' }
const image = { mimeType: 'image/png', data: Buffer.from('synthetic-source-image') }
function fixture(respond: (count: number) => unknown = count => count === 1 ? source() : answer, initial: any = flash) {
  let model = { ...initial }
  const prisma = { aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => model[key] === value) ? [model] : [], findUnique: async () => model }, $executeRaw: async () => 1 }
  const service = new StudentWrongQuestionAiAnalysisService(prisma as any, {} as any, {} as any, ChatGatewayRouting.disabled())
  const requests: any[] = []
  ;(service as any).requests.complete = async (request: any) => { requests.push(request); const result = respond(requests.length); return typeof result === 'string' ? result : JSON.stringify(result) }
  return { service, requests, replace: (next: any) => { model = next } }
}

test('source returns after one call and persists raw cases separately from rendered cases', async () => {
  const { service, requests } = fixture()
  const result = await service.recognizePhotoStudyQuestionSource(image)
  assert.equal(requests.length, 1)
  assert.equal(result.requiresReference, true)
  assert.equal(result.rawCard.title, source().title)
  assert.equal(result.displayCard.title, source().title.replace('\\begin', '$\\begin') + '$')
  assert.equal(result.rawCard.correctAnswer, '')
  assert.equal(result.displayCard.analysis, '')
  assert.deepEqual(result.rawCard.stepHints, [])
  assert.equal(result.rawCard.diagramDescription, source().diagramDescription)
  assert.deepEqual(Object.keys(result.model).sort(), ['apiEndpoint', 'id', 'modelCode', 'provider', 'updatedAt'])
  assert.equal(result.model.updatedAt, flash.updatedAt.toISOString())
  // JSONB reorders object keys; credentials reload must compare fields, not key order.
  const reordered = Object.fromEntries(Object.entries(result.model).reverse()) as typeof result.model
  const reference = await service.reviewPhotoStudySource(result.rawCard, reordered)
  assert.deepEqual(reference, { correctAnswer: answer.correctAnswer, analysis: answer.analysis })
  assert.equal(requests.length, 2)
  assert.deepEqual(JSON.parse(requests[1].messages[1].content), { title: source().title, type: source().type, options: [], diagramDescription: source().diagramDescription })
  assert.equal(requests[1].maxTokens, 6000)
  assert.equal(requests[1].temperature, 0.2)
})

test('whole-page single returns source without reference; regions do not create source', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  const single = fixture(() => ({ kind: 'single', questionCount: 1, question: source() }))
  const located = await single.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.equal(single.requests.length, 1)
  assert.equal(located[0].source?.rawCard.title, source().title)
  assert.deepEqual(located[0].rect, { x: 0, y: 0, width: 20, height: 30 })
  const multiple = fixture(() => ({ kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: 20, pageHeight: 30, questions: [{ rect: { x: 0, y: 0, width: 1000, height: 400 }, materialRects: [] }, { rect: { x: 0, y: 500, width: 1000, height: 500 }, materialRects: [] }] }))
  assert.ok((await multiple.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })).every(region => !region.source))
  assert.equal(multiple.requests.length, 1)
})

test('model version, endpoint, activity and model identity changes fail before dispatch', async () => {
  for (const changed of [{ updatedAt: new Date('2026-10-07T00:00:01Z') }, { apiEndpoint: 'https://other.invalid' }, { provider: 'openai' }, { modelCode: 'different' }, { isActive: 0 }]) {
    const { service, requests, replace } = fixture()
    const result = await service.recognizePhotoStudyQuestionSource(image)
    replace({ ...flash, ...changed })
    await assert.rejects(service.reviewPhotoStudySource(result.rawCard, result.model), /配置已变化/)
    assert.equal(requests.length, 1)
  }
})

test('source evidence and strict independent protocol retain separate failure meanings', async () => {
  const incomplete = fixture(() => ({ ...source(), recognitionEvidence: { ...source().recognitionEvidence, complete: false, missing: ['缺右半图'] } }))
  const result = await incomplete.service.recognizePhotoStudyQuestionSource(image)
  assert.equal(result.rawCard.recognitionEvidence?.complete, false)
  assert.deepEqual(result.rawCard.recognitionEvidence?.missing, ['缺右半图'])
  for (const response of [{ solvable: false }, { solvable: 'true' }, { solvable: true, correctAnswer: '2' }, { ...answer, analysis: 'bad\u0000text' }]) {
    const { service } = fixture(count => count === 1 ? source() : response)
    const recognized = await service.recognizePhotoStudyQuestionSource(image)
    await assert.rejects(service.reviewPhotoStudySource(recognized.rawCard, recognized.model))
    assert.equal(recognized.rawCard.recognitionEvidence?.complete, true)
    assert.deepEqual(recognized.rawCard.recognitionEvidence?.missing, [])
  }
})

test('absence of Flash preserves single-call complete-card fallback', async () => {
  const { service, requests } = fixture(() => source(), { ...flash, provider: 'zhipu', modelCode: 'glm-5.3-flash', apiEndpoint: null })
  const result = await service.recognizePhotoStudyQuestionSource(image)
  assert.equal(result.requiresReference, false)
  assert.equal(result.displayCard.correctAnswer, source().correctAnswer)
  assert.equal(requests.length, 1)
})


test('missing cropped title cannot be disguised by the readable recovery placeholder', async () => {
  const { service } = fixture(() => ({ ...source(), title: undefined }))
  const result = await service.recognizePhotoStudyQuestionSource(image)
  assert.equal(result.rawCard.recognitionEvidence?.complete, false)
  assert.deepEqual(result.rawCard.recognitionEvidence?.missing, ['题干未提供'])
})

test('non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  const glm = { ...flash, provider: 'zhipu', modelCode: 'glm-5.3-flash', apiEndpoint: null }
  for (const path of ['crop', 'page']) {
    const recognized = { ...source(), analysis: '' }
    const { service, requests } = fixture(count => count === 1 ? (path === 'page' ? { kind: 'single', questionCount: 1, question: recognized } : recognized) : answer, glm)
    const result = path === 'page' ? (await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }))[0].source! : await service.recognizePhotoStudyQuestionSource(image)
    assert.equal(requests.length, 1)
    assert.doesNotMatch(requests[0].messages[0].content, /本次只转录题面/)
    assert.match(requests[0].messages[0].content, /analysis 固定为空字符串/)
    assert.equal(result.requiresReference, true, `${path}: empty analysis must not become a ready card`)
    assert.equal(result.rawCard.correctAnswer, '')
    assert.equal(result.rawCard.analysis, '')
    assert.deepEqual(result.rawCard.stepHints, [])
    assert.equal(result.model.provider, 'zhipu')
    assert.deepEqual(await service.reviewPhotoStudySource(result.rawCard, result.model), { correctAnswer: answer.correctAnswer, analysis: answer.analysis })
    assert.deepEqual(JSON.parse(requests[1].messages[1].content), { title: source().title, type: source().type, options: [], diagramDescription: source().diagramDescription })
    assert.equal(requests[1].model.id, glm.id)
    assert.equal(requests.length, 2)
  }
})
