import 'reflect-metadata'
import { test, mock } from 'node:test'
import * as assert from 'node:assert/strict'
import { validateRegions } from '../src/student/photo-study/photo-regions'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { encrypt } from '../src/common/crypto.util'
import sharp = require('sharp')

process.env.ENCRYPTION_KEY ||= 'photo-recognition-test-encryption-key-32-characters'

const batchId = '00000000-0000-4000-8000-000000000001'
const pageId = '00000000-0000-4000-8000-000000000002'
const foreignPageId = '00000000-0000-4000-8000-000000000003'

test('photo recognition owner cannot accept duplicate or oversized options from a source or legacy card', async () => {
  for (const sourceFirst of [false, true]) for (const labels of [['A', 'B', 'a'], 'ABCDEFGHI'.split('')]) {
    const card = { title: 'Choose one answer.', type: 'single_choice', options: labels.map(label => ({ label, content: `Choice ${label}` })), correctAnswer: 'A', analysis: 'Reference', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' } }
    const batch = { id: batchId, userId: 7, revision: 1, contractVersion: sourceFirst ? 2 : 1, status: 'draft', candidates: [] }
    const page = { id: pageId, batchId, width: 100, height: 100, mimeType: 'image/png', data: Buffer.from('synthetic-page'), batch }
    const writes: any[] = []
    const tx = { photoStudyPage: { findFirst: async () => page }, photoStudyBatch: { updateMany: async () => ({ count: 1 }) }, photoStudyCandidate: { create: async ({ data }: any) => { writes.push(data); return { id: 'candidate', ...data } } } }
    const prisma = { ...tx, $transaction: async (action: (tx: any) => Promise<unknown>) => action(tx) }
    const detected = [{ rect: { x: 0, y: 0, width: 100, height: 100 }, materialRects: [], recognizedCard: card, ...(sourceFirst ? { source: { rawCard: card, displayCard: card, requiresReference: true } } : {}) }]
    let references = 0
    const service = new PhotoRecognitionService(prisma as any, { locateUploadedQuestionImage: async () => detected, locatePhotoStudyQuestionSource: async () => detected } as any,
      { readBatch: async () => ({ candidates: writes }) } as any,
      sourceFirst ? { withBudget: async (_user: number, _batch: string, _version: number, action: () => Promise<unknown>) => action(), createPending: async () => { references++ }, wake: () => {} } as any : undefined)
    await service.locate(7, pageId, 1)
    assert.equal(writes.length, 1)
    assert.equal(writes[0].status, 'needs_review')
    assert.equal(references, 0)
  }
})

test('manual candidate preserves ordered material from owned pages', () => {
  const pages = [
    { id: 'first', width: 1200, height: 1600 },
    { id: 'second', width: 800, height: 600 },
  ]
  const regions = [
    { pageId: 'first', rect: { x: 0, y: 0, width: 1200, height: 500 } },
    { pageId: 'second', rect: { x: 100, y: 100, width: 700, height: 500 } },
  ]
  assert.deepEqual(validateRegions(regions, pages), regions)
  assert.throws(() => validateRegions([{ pageId: 'foreign', rect: regions[0].rect }], pages))
  assert.throws(() => validateRegions([regions[0], { pageId: 'second', rect: { x: 799, y: 0, width: 2, height: 1 } }], pages))
})

test('manual candidate endpoint forwards caller identity and revision', () => {
  let received: unknown[] = []
  const controller = new PhotoStudyController({ createCandidate: (...args: unknown[]) => { received = args; return 'created' } } as any, {} as any, {} as any)
  const body = { regions: [{ pageId: 'page', rect: { x: 0, y: 0, width: 1, height: 1 } }], expectedRevision: 3, requestId: 'manual-1' }
  assert.equal(controller.createCandidate({ user: { id: 7, roles: ['student'] } }, 'batch', body), 'created')
  assert.deepEqual(received, [7, 'batch', body.regions, 3, 'manual-1'])
  assert.throws(() => controller.createCandidate({ user: { id: 7, roles: [] } }, 'batch', body))
})

test('manual candidate creation checks owned pages and batch revision before persistence', async () => {
  const batch: any = { id: batchId, userId: 7, revision: 2, mode: 'collect', status: 'draft', targetNotebookId: null,
    pages: [{ id: pageId, order: 0, width: 1200, height: 1600 }], candidates: [] }
  let writes = 0
  const tx: any = {
    $queryRaw: async () => [{ '?column?': 1 }],
    photoStudyReceipt: { findUnique: async () => null, create: async () => ({}) },
    photoStudyBatch: {
      findFirst: async ({ where }: any) => where.id === batchId && where.userId === 7 ? batch : null,
      updateMany: async ({ where }: any) => {
        if (where.revision !== batch.revision) return { count: 0 }
        batch.revision++; writes++; return { count: 1 }
      },
    },
    photoStudyCandidate: { create: async ({ data }: any) => {
      writes++; batch.candidates.push({ id: 'candidate', revision: 1, regions: data.regions, selected: true, status: 'located', card: null, wrongQuestionId: null, error: null })
    } },
  }
  const prisma: any = { ...tx, $transaction: async (action: (client: any) => Promise<unknown>) => action(tx) }
  const service = new PhotoStudyService(prisma, {} as any, createPrismaPhotoCollectionOwner(prisma))
  const own = [{ pageId, rect: { x: 0, y: 0, width: 1200, height: 1600 } }]
  await assert.rejects(service.createCandidate(8, batchId, own, 2, 'foreign-user'))
  await assert.rejects(service.createCandidate(7, batchId, [{ pageId: foreignPageId, rect: own[0].rect }], 2, 'foreign-page'))
  assert.equal(writes, 0)
  const result = await service.createCandidate(7, batchId, own, 2, 'manual-own')
  assert.equal(result.revision, 3)
  assert.deepEqual(result.candidates[0].regions, own)
  assert.equal(writes, 2)
  await assert.rejects(service.createCandidate(7, batchId, own, 2, 'stale-revision'))
  assert.equal(writes, 2)
})

test('photo location uses official DeepSeek and rejects a GLM-only configuration', async () => {
  const synthetic = await sharp({ create: { width: 1000, height: 650, channels: 3, background: '#ffffff' } }).png().toBuffer()
  for (const [provider, modelCode, destination] of [
    ['deepseek', 'deepseek-flash', 'https://api.deepseek.com/v1/chat/completions'],
    ['zhipu', 'glm-5.3-flash', 'https://open.bigmodel.cn/api/paas/v4/chat/completions'],
  ]) {
    const model = { id: 1, provider, modelCode, apiEndpoint: destination, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
    const urls: string[] = [], prompts: string[] = [], operations: string[] = []
    let response = { coordinateSpace: 'normalized_1000', pageWidth: 1000, pageHeight: 650, questions: [{ rect: { x: 49, y: 277, width: 282, height: 45 }, materialRects: [] }] }
    const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => (model as any)[key] === value) ? [model] : [] }, $executeRaw: async (_sql: unknown, operation: string) => { operations.push(operation); return 1 } } as any,
      { get: (name: string) => name === 'deepseek' ? new DeepSeekAdapter() : new GenericOpenAiCompatibleAdapter('zhipu', 'GLM', destination) } as any,
      {} as any, ChatGatewayRouting.disabled(), async (url, options) => {
        urls.push(url); prompts.push(JSON.stringify(JSON.parse(options!.body as string).messages))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(response) } }] }), { status: 200 })
      })
    if (provider === 'zhipu') {
      await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }), /DeepSeek/)
      assert.deepEqual(urls, [])
      continue
    }
    const result = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic })
    assert.deepEqual(operations, ['photo_question_locate'])
    assert.equal(result.length, 1)
    assert.deepEqual(result[0].rect, { x: 49, y: 180, width: 282, height: 30 })
    assert.match(prompts[0], /normalized_1000/)
    assert.match(prompts[0], /1000.*650|650.*1000/)
    assert.deepEqual(urls, [destination])
    response = { ...response, pageHeight: 1000 }
    await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }), /题目区域/)
    response = { ...response, pageHeight: 650, coordinateSpace: 'pixels' }
    await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }), /题目区域/)
    model.apiEndpoint = 'https://unapproved.example/chat/completions'
    await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }), /官方接口/)
    assert.deepEqual(urls, [destination, destination, destination])
  }
})

test('photo location rejects an unapproved destination even with the coach gateway enabled', async () => {
  const synthetic = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const model = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key'), apiEndpoint: 'https://unapproved.invalid/chat/completions' }
  let calls = 0
  const routing = new ChatGatewayRouting(true, { 'deepseek:deepseek-flash': 'vision-gateway' })
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any,
    { get: () => new DeepSeekAdapter() } as any,
    { complete: async () => { calls++; return { content: '{}' } } } as any,
    routing, async () => { calls++; return new Response('{}') })
  await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic }), /官方接口/)
  assert.equal(calls, 0)
})

test('photo edited-card review dispatches with the checked official model snapshot', async () => {
  const destination = 'https://api.deepseek.com/v1/chat/completions'
  const model = { id: 9, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: destination, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
  const urls: string[] = []
  let legacyLlmCalls = 0
  const response = JSON.stringify({ choices: [{ message: { content: JSON.stringify({ solvable: true, correctAnswer: 'A', analysis: '依据题干重新计算' }) } }] })
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [{ ...model }] }, $executeRaw: async () => 1 } as any,
    { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(),
    async url => { urls.push(url); return new Response(response, { status: 200 }) },
    { completeWithModelMessages: async () => { legacyLlmCalls++; return JSON.stringify({ solvable: true, correctAnswer: 'A', analysis: 'legacy' }) } } as any)
  const card: any = { title: '修改后的题', type: 'single_choice', options: [{ label: 'A', content: '正确项' }], diagramDescription: '' }
  assert.equal((await service.reviewUploadedQuestion(card, true)).correctAnswer, 'A')
  assert.deepEqual(urls, [destination])
  assert.equal(legacyLlmCalls, 0)
  model.apiEndpoint = 'https://unapproved.example/chat/completions'
  await assert.rejects(service.reviewUploadedQuestion(card, true), /官方接口/)
  assert.deepEqual(urls, [destination])
  assert.equal(legacyLlmCalls, 0)
  assert.equal((await service.reviewUploadedQuestion(card)).analysis, 'legacy')
  assert.equal(legacyLlmCalls, 1)
})


test('photo recognition uses one complete card protocol with evidence in the dispatched example', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  ;(service as any).photoRequests.complete = async ({ messages, purpose }: any) => {
    calls++
    assert.equal(purpose, 'recognition')
    assert.equal(messages[1].content[1].type, 'image_url')
    const examples = messages[0].content.split('\n').flatMap((line: string) => {
      try {
        const value = JSON.parse(line.replace(/。$/, ''))
        return value.title && value.type ? [value] : []
      } catch { return [] }
    })
    assert.equal(examples.length, 1, 'the model must see one complete card object')
    const card = examples[0]
    assert.deepEqual(Object.keys(card.recognitionEvidence || {}).sort(), ['answerStatus', 'complete', 'missing', 'source'])
    assert.equal(typeof card.recognitionEvidence.complete, 'boolean')
    assert.ok(Array.isArray(card.recognitionEvidence.missing))
    assert.ok(['readable', 'blank', 'not_provided', 'unreadable', 'partial'].includes(card.recognitionEvidence.answerStatus))
    assert.equal(card.recognitionEvidence.source, 'image')
    return JSON.stringify({ ...card, title: '求 $1+1$ 的值', type: 'short_answer', userAnswer: '2', correctAnswer: '2', options: [],
      recognitionEvidence: { ...card.recognitionEvidence, complete: true, missing: [], answerStatus: 'readable' } })
  }
  const result = await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') })
  assert.equal(result.title, '求 $1+1$ 的值')
  assert.equal(result.correctAnswer, '2')
  assert.deepEqual(result.recognitionEvidence, { complete: true, missing: [], answerStatus: 'readable', source: 'image' })
  assert.deepEqual(result.variants, [])
  assert.equal(calls, 1)
})

const completePhotoCard = { title: '求 $1+1$ 的值', type: 'short_answer', subject: '数学', difficulty: 1, options: [], userAnswer: '2', correctAnswer: '2', analysis: '', variants: [],
  recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }

test('incomplete option labels retain knowledge metadata without producing a complete photo card', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  ;(service as any).photoRequests.complete = async () => {
    calls++
    return JSON.stringify({ ...completePhotoCard, type: 'single_choice', knowledgePoints: ['整数加法'], options: [{ key: 'A', text: '2' }, { key: 'B', text: '3' }] })
  }
  const card = await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') })
  assert.deepEqual(card.knowledgePoints, ['整数加法'])
  assert.deepEqual(card.options, [], 'unknown option fields do not become a new accepted alias')
  assert.equal(card.recognitionEvidence?.complete, false)
  assert.deepEqual(card.recognitionEvidence?.missing, ['选项不完整'])
  assert.equal(calls, 1)
})

test('missing labels cannot hide repeated readable labels before photo card parsing', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  ;(service as any).photoRequests.complete = async () => {
    calls++
    return JSON.stringify({ ...completePhotoCard, type: 'single_choice', options: [{ label: 'A', content: '2' }, { key: 'B', text: '3' }, { label: ' a ', content: '4' }] })
  }
  await assert.rejects(service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') }), /选项/)
  assert.equal(calls, 1)
})

test('page intake recognizes a confirmed single question in one official model call with the whole image', async () => {
  const image = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const operations: string[] = []
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async (_sql: unknown, operation: string) => { operations.push(operation); return 1 } } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  let response: any = { kind: 'single', questionCount: 1, question: completePhotoCard }
  ;(service as any).photoRequests.complete = async ({ messages }: any) => { calls++; assert.match(messages[0].content, /多道独立题/); return JSON.stringify(response) }
  const result = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true)
  assert.equal(result.length, 1)
  assert.deepEqual(result[0].rect, { x: 0, y: 0, width: 640, height: 480 })
  assert.equal(result[0].recognizedCard?.correctAnswer, '2')
  assert.equal(result[0].recognizedCard?.recognitionEvidence?.complete, true)
  assert.equal(calls, 1)
  assert.deepEqual(operations, ['photo_page_intake'])
  response = { ...response, questionCount: 2 }
  await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true), /题目区域/)
  response = { kind: 'single', questionCount: 1, question: { ...completePhotoCard, recognitionEvidence: undefined } }
  const incomplete = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true)
  assert.equal(incomplete[0].recognizedCard?.recognitionEvidence?.complete, false)
  response = { kind: 'single', questionCount: 1, question: { ...completePhotoCard, title: '' } }
  const untitled = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true)
  assert.equal(untitled[0].recognizedCard?.recognitionEvidence?.complete, false)
})

test('page intake returns multiple regions without inventing a single card or another model call', async () => {
  const image = await sharp({ create: { width: 1000, height: 650, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  let response: any = { kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: 1000, pageHeight: 650,
    questions: [{ rect: { x: 0, y: 0, width: 1000, height: 400 }, materialRects: [] }, { rect: { x: 0, y: 500, width: 1000, height: 500 }, materialRects: [] }] }
  ;(service as any).photoRequests.complete = async () => { calls++; return JSON.stringify(response) }
  const result = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true)
  assert.equal(result.length, 2)
  assert.equal(result[0].recognizedCard, undefined)
  assert.equal(calls, 1)
  response = { ...response, kind: undefined }
  const legacyRegions = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true)
  assert.equal(legacyRegions.length, 2, 'strict legacy coordinates safely fall back to per-question recognition')
  response = { ...response, kind: 'unknown' }
  await assert.rejects(service.locateUploadedQuestionImage({ mimeType: 'image/png', data: image }, undefined, true), /题目区域/)
})
for (const [name, response, complete] of [
  ['root JSON', JSON.stringify(completePhotoCard), true],
  ['fenced JSON', '```json\n' + JSON.stringify(completePhotoCard) + '\n```', true],
  ['missing evidence', JSON.stringify({ ...completePhotoCard, recognitionEvidence: undefined }), false],
  ['malformed evidence', JSON.stringify({ ...completePhotoCard, recognitionEvidence: { complete: 'true', missing: 'none', answerStatus: null } }), false],
  ['split card and evidence', JSON.stringify({ ...completePhotoCard, recognitionEvidence: undefined }) + '\n' + JSON.stringify({ recognitionEvidence: completePhotoCard.recognitionEvidence }), false],
] as const) test(`photo recognition ${name} preserves the evidence gate without a model retry`, async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const operations: string[] = []
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async (_sql: unknown, operation: string) => { operations.push(operation); return 1 } } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let calls = 0
  ;(service as any).photoRequests.complete = async () => { calls++; return response }
  const result = await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') })
  assert.equal(result.userAnswer, '2')
  assert.equal(result.correctAnswer, '2')
  assert.equal(result.recognitionEvidence?.complete, complete)
  if (!complete) {
    assert.deepEqual(result.recognitionEvidence?.missing, ['模型未提供完整性依据'])
    assert.equal(result.recognitionEvidence?.answerStatus, 'unreadable')
  }
  assert.equal(calls, 1)
  assert.deepEqual(operations, ['photo_question_recognize'])
})

test('photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let response: any = completePhotoCard
  ;(service as any).photoRequests.complete = async () => JSON.stringify(response)
  const read = () => service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') })
  for (const field of ['title', 'userAnswer', 'correctAnswer']) {
    response = { ...completePhotoCard, [field]: '图中点' + String.fromCharCode(0) + 'C' }
    await assert.rejects(read(), /无法可靠读取的字符/)
  }
  response = { ...completePhotoCard, options: [{ label: 'A', content: String.fromCharCode(12) + 'rac{1}{2}' }] }
  await assert.rejects(read(), /无法可靠读取的字符/)
  response = { ...completePhotoCard, title: '第一行\n第二行' }
  assert.equal((await read()).title, '第一行\n第二行')
})

// Exercise the public intake path and inspect the actual provider payload.
async function intakeImageRequest(data: Buffer, mimeType = 'image/png', regions = false, signal?: AbortSignal) {
  const metadata = await sharp(data).metadata()
  const model = { id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  let sent = ''
  ;(service as any).photoRequests.complete = async ({ messages }: any) => {
    sent = messages[1].content[1].image_url.url
    return regions ? JSON.stringify({ kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: metadata.width, pageHeight: metadata.height,
      questions: [{ rect: { x: 100, y: 200, width: 500, height: 600 }, materialRects: [] }] })
      : JSON.stringify({ kind: 'single', questionCount: 1, question: completePhotoCard })
  }
  const result = await service.locatePhotoStudyQuestionSource({ mimeType, data }, signal)
  return { sent, result }
}

async function largeOpaquePng() {
  // Fixed textured paper makes a realistic large PNG without a network or random test seed.
  const pixels = Buffer.alloc(1024 * 768 * 3)
  let seed = 7
  for (let i = 0; i < pixels.length; i += 3) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const value = 220 + seed % 36
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value
  }
  return sharp(pixels, { raw: { width: 1024, height: 768, channels: 3 } }).png().toBuffer()
}

test('large opaque PNG intake sends a smaller same-size JPEG while retaining source bytes and region coordinates', async () => {
  const data = await largeOpaquePng(), original = Buffer.from(data)
  assert.ok(data.length > 256 * 1024)
  const { sent, result } = await intakeImageRequest(data, 'image/png', true)
  assert.ok(sent.startsWith('data:image/jpeg;base64,'), 'large PNG must not be transferred unchanged')
  const transmitted = Buffer.from(sent.split(',')[1], 'base64')
  assert.ok(transmitted.length < data.length)
  const metadata = await sharp(transmitted).metadata()
  assert.deepEqual([metadata.width, metadata.height], [1024, 768])
  assert.deepEqual(data, original)
  assert.deepEqual(result[0].rect, { x: 102, y: 153, width: 513, height: 462 })
})

test('intake preserves small PNG, transparent PNG and existing JPEG bytes', async () => {
  const large = await largeOpaquePng()
  const inputs = [
    { mimeType: 'image/png', data: await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer() },
    { mimeType: 'image/png', data: await sharp(large).ensureAlpha(0.5).png().toBuffer() },
    { mimeType: 'image/jpeg', data: await sharp(large).jpeg().toBuffer() },
  ]
  for (const input of inputs) {
    const { sent } = await intakeImageRequest(input.data, input.mimeType)
    assert.equal(sent, `data:${input.mimeType};base64,${input.data.toString('base64')}`)
  }
})

test('optional JPEG encoding failure retains original intake payload', async () => {
  const data = await largeOpaquePng()
  const encoder = mock.method(sharp.prototype, 'jpeg', () => { throw new Error('synthetic encoder failure') })
  try {
    const { sent } = await intakeImageRequest(data)
    assert.equal(sent, `data:image/png;base64,${data.toString('base64')}`)
  } finally { encoder.mock.restore() }
})

test('cancelled page intake does not encode or dispatch another image', async () => {
  const data = await largeOpaquePng()
  const encoder = mock.method(sharp.prototype, 'jpeg', () => { throw new Error('encoder must not run') })
  try {
    await assert.rejects(intakeImageRequest(data, 'image/png', false, AbortSignal.abort(new Error('cancelled by learner'))), /cancelled by learner/)
    assert.equal(encoder.mock.callCount(), 0)
  } finally { encoder.mock.restore() }
})

test('无法辨认的原作答只保留题面和参考答案，不把模型猜测写成原作答', async () => {
  const model = { id: 1, provider: 'zhipu', modelCode: 'glm-5.3-flash', connectionStatus: 1 }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] }, $executeRaw: async () => 1 } as any,
    {} as any, {} as any, ChatGatewayRouting.disabled())
  ;(service as any).photoRequests.complete = async () => JSON.stringify({
    ...completePhotoCard, title: '选择正确答案', type: 'single_choice',
    options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }],
    userAnswer: 'A', correctAnswer: 'B',
    recognitionEvidence: { complete: true, missing: [], answerStatus: 'unreadable' },
  })
  const result = await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic-protocol-image') })
  assert.equal(result.userAnswer, '')
  assert.equal(result.correctAnswer, 'B')
  assert.equal(result.recognitionEvidence?.answerStatus, 'unreadable')
  assert.equal(result.recognitionEvidence?.complete, true)
})
