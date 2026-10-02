import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { validateRegions } from '../src/student/photo-study/photo-regions'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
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

test('photo location sends synthetic image only to approved official endpoints', async () => {
  const synthetic = await sharp({ create: { width: 1000, height: 650, channels: 3, background: '#ffffff' } }).png().toBuffer()
  for (const [provider, modelCode, destination] of [
    ['deepseek', 'deepseek-flash', 'https://api.deepseek.com/v1/chat/completions'],
    ['zhipu', 'glm-5.3-flash', 'https://open.bigmodel.cn/api/paas/v4/chat/completions'],
  ]) {
    const model = { id: 1, provider, modelCode, apiEndpoint: destination, isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
    const urls: string[] = [], prompts: string[] = []
    let response = { coordinateSpace: 'normalized_1000', pageWidth: 1000, pageHeight: 650, questions: [{ rect: { x: 49, y: 277, width: 282, height: 45 }, materialRects: [] }] }
    const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => (model as any)[key] === value) ? [model] : [] }, $executeRaw: async () => 1 } as any,
      { get: (name: string) => name === 'deepseek' ? new DeepSeekAdapter() : new GenericOpenAiCompatibleAdapter('zhipu', 'GLM', destination) } as any,
      {} as any, ChatGatewayRouting.disabled(), async (url, options) => {
        urls.push(url); prompts.push(JSON.stringify(JSON.parse(options!.body as string).messages))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(response) } }] }), { status: 200 })
      })
    const result = await service.locateUploadedQuestionImage({ mimeType: 'image/png', data: synthetic })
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

test('photo location rejects an unapproved gateway before any image dispatch', async () => {
  const synthetic = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const model = { id: 1, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, allowStudentSelect: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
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
