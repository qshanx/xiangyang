import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'

const glm = { id: 1, isActive: 1, allowStudentSelect: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
const flash = { id: 2, isActive: 1, allowStudentSelect: 1, provider: 'deepseek', modelCode: 'deepseek-flash', connectionStatus: 1 }
const image = { mimeType: 'image/png', data: Buffer.from('synthetic-reference-test') }
const source = () => ({ title: '解方程 $2x+5=17$。', type: 'short_answer', options: [], subject: '数学', knowledgePoints: ['一元一次方程'], difficulty: 1,
  userAnswer: '旧学生答案', correctAnswer: '错误的旧参考答案', analysis: '图片模型错误解析', stepHints: ['错误提示'], diagramDescription: '', diagram: null, variants: [],
  recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
const reference = { solvable: true, analysis: '$2x=12$，所以 $x=6$。', correctAnswer: '$x=6$' }
function fixture(models: any[] = [glm, flash], respond: (request: any, count: number) => unknown = (_request, count) => count === 1 ? source() : reference, routing = ChatGatewayRouting.disabled()) {
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async ({ where }: any) => models.filter(model => Object.entries(where).every(([key, value]) => model[key] === value)) }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, routing)
  const requests: any[] = []
  ;(service as any).photoRequests.complete = async (request: any) => { requests.push(request); const value = await respond(request, requests.length); return typeof value === 'string' ? value : JSON.stringify(value) }
  return { service, requests }
}

test('V2 intake uses Flash twice and supplies only source facts to independent calculation', async () => {
  const { service, requests } = fixture()
  const controller = new AbortController()
  const card = await service.recognizePhotoStudyQuestionImage(image, controller.signal, true)
  assert.equal(requests.length, 2)
  assert.ok(requests.every(request => request.model.id === flash.id && request.signal === controller.signal))
  assert.match(requests[0].messages[0].content, /本次只转录题面/)
  assert.deepEqual(JSON.parse(requests[1].messages[1].content), { title: source().title, type: 'short_answer', options: [], diagramDescription: '' })
  assert.equal(card.correctAnswer, reference.correctAnswer)
  assert.equal(card.analysis, reference.analysis)
  assert.deepEqual(card.stepHints, [])
  assert.equal(card.userAnswer, source().userAnswer)
})

test('single full-page V2 path waits for independent reference before returning its card', async () => {
  const synthetic = await sharp({ create: { width: 12, height: 10, channels: 3, background: '#fff' } }).png().toBuffer()
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  const { service, requests } = fixture([glm, flash], async (_request, count) => {
    if (count === 1) return { kind: 'single', questionCount: 1, question: source() }
    await pending; return reference
  })
  let resolved = false
  const result = service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }, undefined, true).then(value => { resolved = true; return value })
  while (requests.length < 2) await new Promise(resolve => setImmediate(resolve))
  assert.equal(resolved, false)
  release()
  const regions = await result
  assert.equal(regions[0].recognizedCard?.analysis, reference.analysis)
  assert.deepEqual(regions[0].rect, { x: 0, y: 0, width: 12, height: 10 })
})

test('legacy recognition and edited-card review use the same DeepSeek route as intake', async () => {
  const { service, requests } = fixture()
  await service.recognizePhotoStudyQuestionImage(image)
  await service.reviewPhotoStudyQuestion(source() as any)
  assert.deepEqual(requests.map(request => request.model.id), [flash.id, flash.id])
  assert.doesNotMatch(requests[0].messages[0].content, /本次只转录题面/)
  assert.match(requests[1].messages[0].content, /^用户有来源地补录并核对题面/)
})

test('photo recognition does not silently switch to GLM when Flash is absent or inactive', async () => {
  for (const models of [[glm], [glm, { ...flash, isActive: 0 }]]) {
    const { service, requests } = fixture(models)
    await assert.rejects(service.recognizePhotoStudyQuestionImage(image, undefined, true), /DeepSeek/)
    await assert.rejects(service.recognizePhotoStudyQuestionImage(image), /DeepSeek/)
    await assert.rejects(service.recognizePhotoStudyQuestionSource(image), /DeepSeek/)
    await assert.rejects(service.reviewPhotoStudyQuestion(source() as any), /DeepSeek/)
    await assert.rejects(service.reviewUploadedQuestion(source() as any, true), /DeepSeek/)
    assert.equal(requests.length, 0)
  }
})

test('an unapproved Flash destination is rejected before source dispatch', async () => {
  const { service, requests } = fixture([glm, { ...flash, apiEndpoint: 'https://unapproved.invalid/chat/completions' }])
  await assert.rejects(service.recognizePhotoStudyQuestionImage(image, undefined, true), /官方接口/)
  assert.equal(requests.length, 0)
})

test('V2 keeps source and reference on the official channel while the coach gateway is enabled', async () => {
  const routing = new ChatGatewayRouting(true, { 'zhipu:glm-5.3-flash': 'vision-gateway', 'deepseek:deepseek-flash': 'flash-gateway' })
  const { service, requests } = fixture([glm, flash], undefined, routing)
  const card = await service.recognizePhotoStudyQuestionImage(image, undefined, true)
  assert.equal(card.correctAnswer, reference.correctAnswer)
  assert.equal(requests.length, 2)
  assert.ok(requests.every(request => request.model.provider === 'deepseek' && request.model.modelCode === 'deepseek-flash'))
})

test('incomplete source keeps its evidence and cannot carry hallucinated references', async () => {
  const incomplete = { ...source(), recognitionEvidence: { ...source().recognitionEvidence, complete: false, missing: ['题干缺必要条件'] } }
  const { service, requests } = fixture([flash], () => incomplete)
  const card = await service.recognizePhotoStudyQuestionImage(image, undefined, true)
  assert.equal(requests.length, 1)
  assert.equal(card.correctAnswer, '')
  assert.equal(card.analysis, '')
  assert.deepEqual(card.stepHints, [])
  assert.deepEqual(card.recognitionEvidence?.missing, ['题干缺必要条件'])
})

test('unsolvable independent calculation returns review evidence with source preserved', async () => {
  const { service, requests } = fixture([flash], (_request, count) => count === 1 ? source() : { solvable: false })
  const card = await service.recognizePhotoStudyQuestionImage(image, undefined, true)
  assert.equal(requests.length, 2)
  assert.equal(card.title, source().title)
  assert.equal(card.correctAnswer, '')
  assert.equal(card.analysis, '')
  assert.equal(card.recognitionEvidence?.complete, false)
  assert.ok(card.recognitionEvidence?.missing.length)
})

test('aborting after transcription prevents independent dispatch', async () => {
  const controller = new AbortController()
  const { service, requests } = fixture([flash], () => { controller.abort(); return source() })
  await assert.rejects(service.recognizePhotoStudyQuestionImage(image, controller.signal, true), { name: 'AbortError' })
  assert.equal(requests.length, 1)
})

test('independent malformed, missing-field, control-character and network responses fail without retry', async () => {
  for (const response of ['{', {}, { solvable: 'true' }, { solvable: true, correctAnswer: '6' }, { ...reference, analysis: 'bad\u0000analysis' }, { ...reference, correctAnswer: '6\u0000' }, { ...reference, analysis: '\u000crac{1}{2}' }, { ...reference, correctAnswer: '\u000b6' }, new Error('synthetic upstream failure')]) {
    const { service, requests } = fixture([flash], (_request, count) => {
      if (count === 1) return source()
      if (response instanceof Error) throw response
      return response
    })
    await assert.rejects(service.recognizePhotoStudyQuestionImage(image, undefined, true))
    assert.equal(requests.length, 2)
  }
})

test('independent choice labels must belong to the source options', async () => {
  const { service, requests } = fixture([flash], (_request, count) => count === 1 ? { ...source(), type: 'single_choice', options: [{ label: 'A', content: '6' }, { label: 'B', content: '7' }] } : { ...reference, correctAnswer: 'C' })
  await assert.rejects(service.recognizePhotoStudyQuestionImage(image, undefined, true), /标签不匹配/)
  assert.equal(requests.length, 2)
})

test('independent reference preserves ordinary newlines', async () => {
  const analysis = '$2x=12$。\n所以 $x=6$。'
  const { service } = fixture([flash], (_request, count) => count === 1 ? source() : { ...reference, analysis })
  assert.equal((await service.recognizePhotoStudyQuestionImage(image, undefined, true)).analysis, analysis)
})


test('verified intake delimits complete bare cases without changing the source sent for calculation', async () => {
  const bare = '解方程组：\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}'
  const expected = '解方程组：$\\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}$'
  const { service, requests } = fixture([flash], (_request, count) => count === 1 ? { ...source(), title: bare } : reference)
  const card = await service.recognizePhotoStudyQuestionImage(image, undefined, true)
  assert.equal(JSON.parse(requests[1].messages[1].content).title, bare)
  assert.equal(card.title, expected)
})

test('verified intake leaves explicit math, code, nested and incomplete cases unchanged', async () => {
  for (const title of [
    '$\\begin{cases}x=1\\end{cases}$',
    '\\[\\begin{cases}x=1\\end{cases}\\]',
    '`\\begin{cases}x=1\\end{cases}`',
    '\\begin{cases}\\begin{aligned}x=1\\end{aligned}\\end{cases}',
    '\\begin{cases}\\begin{cases}x=1\\end{cases}\\end{cases}',
    '\\begin{cases}x=1',
  ]) {
    const { service } = fixture([flash], (_request, count) => count === 1 ? { ...source(), title } : reference)
    assert.equal((await service.recognizePhotoStudyQuestionImage(image, undefined, true)).title, title)
  }
})
