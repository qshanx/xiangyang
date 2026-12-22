import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { cropRegions, mobileQuestionBands, validateLocatedQuestions } from '../src/student/photo-study/photo-regions'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import type { Region } from '../src/student/photo-study/photo-study.types'
import { WrongQuestionAnalysisUnavailableError } from '../src/student/wrong-question-ai-errors'

// Keep phone cases visible as skipped TAP entries until phone testing resumes.
const mobileOnly = { skip: '手机端专项暂停（#1500）' }

const flash = { id: 2, isActive: 1, allowStudentSelect: 1, provider: 'deepseek', modelCode: 'deepseek-flash', connectionStatus: 1, apiEndpoint: 'https://api.deepseek.com/v1/chat/completions', updatedAt: new Date('2026-10-07T00:00:00.000Z'), encryptedApiKey: 'synthetic-never-dispatched' }
const source = () => ({ title: '解方程组：\\begin{cases}x+y=3\\\\x-y=1\\end{cases}', type: 'short_answer', options: [], subject: '数学', difficulty: 1, userAnswer: '旧作答', correctAnswer: '旧答案', analysis: '旧解析', stepHints: ['旧提示'], diagramDescription: '图中AB平行CD', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
const answer = { solvable: true, correctAnswer: 'x=2，y=1', analysis: '相加得x=2，代回得y=1。' }
const image = { mimeType: 'image/png', data: Buffer.from('synthetic-source-image') }
function fixture(respond: (count: number) => unknown = count => count === 1 ? source() : answer, initial: any = flash, ocr?: any) {
  let model = { ...initial }
  const prisma = { aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => model[key] === value) ? [model] : [], findUnique: async () => model }, $executeRaw: async () => 1 }
  const service = new StudentWrongQuestionAiAnalysisService(prisma as any, {} as any, {} as any, ChatGatewayRouting.disabled(), undefined, undefined, ocr)
  const requests: any[] = []
  ;(service as any).photoRequests.complete = async (request: any) => { requests.push(request); const result = respond(requests.length); return typeof result === 'string' ? result : JSON.stringify(result) }
  return { service, requests, replace: (next: any) => { model = next } }
}

test('OCR-grounded page location uses actual line coordinates and rejects a crop swallowing another question anchor', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '(1) first', confidence: 0.9, rect: { x: 100, y: 150, width: 300, height: 30 } },
    { id: 2, text: 'first student work', confidence: 0.8, rect: { x: 100, y: 200, width: 300, height: 50 } },
    { id: 3, text: '(3) next independent question', confidence: 0.9, rect: { x: 100, y: 300, width: 300, height: 30 } },
  ]
  let groups = [{ anchorLineId: 1, lineIds: [1, 2], materialRects: [] }, { anchorLineId: 3, lineIds: [3], materialRects: [] }]
  const { service, requests } = fixture(() => ({ kind: 'regions', questions: groups }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.deepEqual(result.map(item => item.rect), [{ x: 84, y: 130, width: 332, height: 140 }, { x: 84, y: 280, width: 332, height: 70 }])
  assert.match(requests[0].messages[0].content, /anchorLineId/)
  const misclassified = fixture(() => ({ kind: 'single', questionCount: 1, question: source() }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  await assert.rejects(misclassified.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /文字位置|题目区域/)
  groups = [{ anchorLineId: 1, lineIds: [1, 2, 3], materialRects: [] }, { anchorLineId: 3, lineIds: [3], materialRects: [] }]
  await assert.rejects(service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /文字位置|题目区域/)
  groups = [{ anchorLineId: 1, lineIds: [1, 999], materialRects: [] }]
  await assert.rejects(service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /文字位置|题目区域/)
})

test('OCR location preserves five independent choice tasks under one shared section instruction', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const shared = { x: 100, y: 50, width: 700, height: 40 }
  const lines = [{ id: 1, text: 'Read the notice and choose an answer for each question.', confidence: 0.95, rect: shared }]
  const groups = Array.from({ length: 5 }, (_, index) => {
    const y = 150 + index * 150, anchorLineId = 2 + index * 4
    lines.push({ id: anchorLineId, text: `${index + 1}. Choose the word for sentence ${index + 1}.`, confidence: 0.95, rect: { x: 100, y, width: 650, height: 30 } })
    for (const [offset, label] of ['A', 'B', 'C'].entries()) lines.push({ id: anchorLineId + offset + 1, text: `${label}. word ${index + 1}-${label}`, confidence: 0.95, rect: { x: 120 + offset * 220, y: y + 45, width: 180, height: 30 } })
    return { anchorLineId, lineIds: [anchorLineId, anchorLineId + 1, anchorLineId + 2, anchorLineId + 3], materialRects: [shared] }
  })
  const { service, requests } = fixture(() => ({ kind: 'regions', questions: groups }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const located = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.equal(located.length, 5)
  assert.equal(requests.length, 1)
  assert.match(requests[0].messages[0].content, /独立作答任务/)
  assert.match(requests[0].messages[0].content, /每小题各有自己一套 A\/B\/C/)
  assert.match(requests[0].messages[0].content, /共用说明、阅读材料或图表不是另一道题/)
  assert.match(requests[0].messages[0].content, /必须沿用前一小问结果的相互依赖小问才保留同题/)
  for (const [index, item] of located.entries()) {
    assert.equal(item.source, undefined, 'each crop is recognized separately, never as a compound source card')
    assert.deepEqual(item.materialRects, [shared])
    const own = lines.filter(line => groups[index].lineIds.includes(line.id))
    assert.ok(own.every(line => item.rect.x <= line.rect.x && item.rect.y <= line.rect.y && item.rect.x + item.rect.width >= line.rect.x + line.rect.width && item.rect.y + item.rect.height >= line.rect.y + line.rect.height))
    if (index < located.length - 1) assert.ok(item.rect.y + item.rect.height < located[index + 1].rect.y, 'adjacent tasks and their option groups do not mix')
  }
})

async function denseGroundedFixture(refined?: unknown, options: { shared?: boolean; signal?: AbortController } = {}) {
  const data = await sharp({ create: { width: 1000, height: 2000, channels: 3, background: '#fff' } }).png().toBuffer()
  const rootLines = Array.from({ length: 16 }, (_, index) => ({ id: index + 1, text: `visible task fragment ${index + 1}`, confidence: 0.9, rect: { x: 200, y: 200 + index * 12, width: 400, height: 10 } }))
  const localLines = rootLines.map((line, index) => ({ ...line, rect: { x: 50, y: 50 + index * 50, width: 800, height: 20 } }))
  const ids = rootLines.map(line => line.id)
  let ocrCalls = 0
  const initial = { kind: 'regions', questions: [{ anchorLineId: 1, lineIds: ids, materialRects: options.shared ? [{ x: 50, y: 50, width: 100, height: 100 }] : [] }] }
  const response = refined || { kind: 'regions', questions: [
    { anchorLineId: 1, lineIds: ids.slice(0, 8), materialRects: [] },
    { anchorLineId: 9, lineIds: ids.slice(8), materialRects: [] },
  ] }
  const value = fixture(count => {
    if (count === 1) { options.signal?.abort(new Error('cancelled by caller')); return initial }
    return response
  }, flash, { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: ++ocrCalls === 1 ? rootLines : localLines }) })
  return { ...value, data, ids, ocrCalls: () => ocrCalls }
}

test('dense grounded regions receive a local visual check and map child coordinates to the original page', async () => {
  const f = await denseGroundedFixture()
  const result = await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data: f.data })
  assert.equal(result.length, 2)
  assert.equal(f.requests.length, 2)
  assert.equal(f.ocrCalls(), 2)
  const preview = f.requests[1].messages[1].content.find((item: any) => item.type === 'image_url').image_url.url
  const dimensions = await sharp(Buffer.from(preview.split(',')[1], 'base64')).metadata()
  assert.equal(dimensions.width, 400)
  assert.equal(dimensions.height, 380)
  assert.deepEqual(result[0].rect, { x: 214, y: 411, width: 332, height: 154 })
  assert.deepEqual(result[1].rect, { x: 214, y: 565, width: 332, height: 155 })
})

test('local recognition of one dependent task preserves its original full region', async () => {
  const f = await denseGroundedFixture({ kind: 'regions', questions: [{ anchorLineId: 1, lineIds: Array.from({ length: 16 }, (_, i) => i + 1), materialRects: [] }] })
  assert.deepEqual(await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data: f.data }), [{ rect: { x: 200, y: 400, width: 400, height: 380 }, materialRects: [] }])
})

test('invalid local grouping keeps the original candidate and never admits duplicate source IDs', async () => {
  const f = await denseGroundedFixture({ kind: 'regions', questions: [
    { anchorLineId: 1, lineIds: [1, 2, 9], materialRects: [] },
    { anchorLineId: 9, lineIds: [9, 10], materialRects: [] },
  ] })
  assert.deepEqual(await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data: f.data }), [{ rect: { x: 200, y: 400, width: 400, height: 380 }, materialRects: [] }])
  assert.equal(f.requests.length, 2)
})

test('dense candidates with shared materials are not recropped automatically', async () => {
  const f = await denseGroundedFixture(undefined, { shared: true })
  const result = await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data: f.data })
  assert.equal(f.requests.length, 1)
  assert.deepEqual(result[0].materialRects, [{ x: 50, y: 100, width: 100, height: 200 }])
})

test('caller cancellation prevents any local OCR or provider request after initial location', async () => {
  const signal = new AbortController(), f = await denseGroundedFixture(undefined, { signal })
  await assert.rejects(f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data: f.data }, signal.signal), /cancelled by caller/)
  assert.equal(f.requests.length, 1)
  assert.equal(f.ocrCalls(), 1)
})

test('local visual checks are capped at two dense regions per page', async () => {
  const data = await sharp({ create: { width: 1000, height: 4000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = Array.from({ length: 48 }, (_, index) => ({ id: index + 1, text: `task fragment ${index}`, confidence: 0.9, rect: { x: 200, y: 100 + Math.floor(index / 16) * 300 + index % 16 * 8, width: 300, height: 6 } }))
  const groups = Array.from({ length: 3 }, (_, index) => ({ anchorLineId: 1 + index * 16, lineIds: lines.slice(index * 16, (index + 1) * 16).map(line => line.id), materialRects: [] }))
  const local = lines.slice(0, 16).map((line, index) => ({ ...line, rect: { x: 100, y: 50 + index * 50, width: 500, height: 20 } }))
  let ocrCalls = 0
  const f = fixture(count => ({ kind: 'regions', questions: count === 1 ? groups : [{ anchorLineId: 1, lineIds: local.map(line => line.id), materialRects: [] }] }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: ++ocrCalls === 1 ? lines : local }) })
  assert.equal((await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })).length, 3)
  assert.equal(f.requests.length, 3)
  assert.equal(ocrCalls, 3)
})

test('the remaining local check prioritizes a dense child over an unrelated next region', async () => {
  const data = await sharp({ create: { width: 1000, height: 4000, channels: 3, background: '#fff' } }).png().toBuffer()
  const first = Array.from({ length: 32 }, (_, index) => ({ id: index + 1, text: `first section ${index}`, confidence: 0.9, rect: { x: 100, y: 100 + index * 6, width: 400, height: 5 } }))
  const second = Array.from({ length: 16 }, (_, index) => ({ id: index + 33, text: `next section ${index}`, confidence: 0.9, rect: { x: 650, y: 650 + index * 8, width: 200, height: 6 } }))
  // The first crop is (84,320,432,924); these rows observe the same glyphs.
  const local = first.map((line, index) => ({ ...line, rect: { x: 37, y: 86 + index * 26, width: 926, height: 22 } }))
  const group = (ids: number[]) => ({ anchorLineId: ids[0], lineIds: ids, materialRects: [] })
  let ocrCalls = 0
  const f = fixture(count => ({ kind: 'regions', questions: count === 1 ? [group(first.map(line => line.id)), group(second.map(line => line.id))]
    : count === 2 ? [group(local.slice(0, 4).map(line => line.id)), group(local.slice(4).map(line => line.id))]
      : [group(local.slice(4, 18).map(line => line.id)), group(local.slice(18).map(line => line.id))] }), flash,
  { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: ++ocrCalls === 1 ? [...first, ...second] : local }) })
  const result = await f.service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.equal(result.length, 4)
  assert.equal(f.requests.length, 3, 'two total local checks even when descending into a child')
  const preview = f.requests[2].messages[1].content.find((item: any) => item.type === 'image_url').image_url.url
  assert.ok((await sharp(Buffer.from(preview.split(',')[1], 'base64')).metadata()).width! > 300, 'the remaining check must inspect the first region child, not the narrow unrelated next region')
  assert.equal(result.at(-1)!.rect.width, 232, 'the unrelated original region remains unchanged when the budget is used')
})

test('OCR-grounded location carries visible option glyphs missing from OCR through a checked supplement region', async () => {
  const data = await sharp({ create: { width: 1000, height: 500, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '1. Choose a word.', confidence: 0.9, rect: { x: 100, y: 100, width: 300, height: 30 } },
    { id: 2, text: 'A. first', confidence: 0.9, rect: { x: 100, y: 180, width: 100, height: 30 } },
    { id: 3, text: 'B. second', confidence: 0.9, rect: { x: 400, y: 180, width: 100, height: 30 } },
    { id: 4, text: '2. Next independent task.', confidence: 0.9, rect: { x: 100, y: 400, width: 600, height: 30 } },
  ]
  const supplement = { x: 700, y: 175, width: 200, height: 50 }
  const { service, requests } = fixture(() => ({ kind: 'regions', questions: [
    { anchorLineId: 1, lineIds: [1, 2, 3], materialRects: [supplement] },
    { anchorLineId: 4, lineIds: [4], materialRects: [] },
  ] }), flash, { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.deepEqual(result[0].materialRects, [{ x: 700, y: 87, width: 200, height: 26 }])
  assert.deepEqual(result[1].materialRects, [])
  assert.match(requests[0].messages[0].content, /OCR漏识别但原图清楚可见的选项、题干或作答/)
  assert.match(requests[0].messages[0].content, /不覆盖相邻独立题的题号、题干和选项/)
})

test('OCR page furniture is excluded from question grouping without discarding numeric student answers', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '(10) calculate', confidence: 0.9, rect: { x: 580, y: 760, width: 200, height: 35 } },
    { id: 2, text: '42', confidence: 0.9, rect: { x: 590, y: 840, width: 60, height: 25 } },
    { id: 3, text: '3', confidence: 0.9, rect: { x: 545, y: 983, width: 12, height: 12 } },
  ]
  let ids = [1, 2]
  const { service, requests } = fixture(() => ({ kind: 'regions', questions: [{ anchorLineId: 1, lineIds: ids, materialRects: [] }] }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.ok(result[0].rect.y + result[0].rect.height >= 865, 'numeric work stays inside the crop')
  const sent = requests[0].messages[1].content[0].text
  assert.ok(!sent.includes('"id":3,'), 'isolated centered page number must not be offered as question work')
  ids = [1, 2, 3]
  await assert.rejects(service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /文字位置|题目区域/)
})

test('OCR-grounded crops never shrink observed glyph bounds when adjacent OCR boxes slightly overlap', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '(1) first', confidence: 0.9, rect: { x: 100, y: 150, width: 300, height: 30 } },
    { id: 2, text: 'student work last row', confidence: 0.8, rect: { x: 100, y: 280, width: 300, height: 20 } },
    { id: 3, text: '(3) next fraction', confidence: 0.9, rect: { x: 100, y: 295, width: 300, height: 35 } },
  ]
  const { service } = fixture(() => ({ kind: 'regions', questions: [
    { anchorLineId: 1, lineIds: [1, 2], materialRects: [] },
    { anchorLineId: 3, lineIds: [3], materialRects: [] },
  ] }), flash, { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.ok(result[0].rect.y + result[0].rect.height >= 301, 'first OCR glyph bounds retain a pixel guard, not the next top')
  assert.ok(result[1].rect.y <= 294, 'fraction numerator bounds retain a pixel guard, not a guessed midpoint')
})

test('OCR padding cannot swallow a diagonally adjacent anchor and preserves observed glyphs', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  for (const [x, y] of [[405, 185], [85, 185], [405, 135], [85, 135]]) {
    for (const reversed of [false, true]) {
      const lines = [
        { id: 1, text: '(1) first', confidence: 0.9, rect: { x: 100, y: 150, width: 300, height: 30 } },
        { id: 2, text: '(2)', confidence: 0.9, rect: { x, y, width: 10, height: 10 } },
      ]
      const ordered = reversed ? [...lines].reverse() : lines
      const { service } = fixture(() => ({ kind: 'regions', questions: ordered.map(line => ({ anchorLineId: line.id, lineIds: [line.id], materialRects: [] })) }), flash,
        { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
      const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
      for (const [index, item] of result.entries()) {
        const own = ordered[index].rect, other = ordered[1 - index].rect
        const cx = other.x + other.width / 2, cy = other.y + other.height / 2
        assert.ok(!(cx > item.rect.x && cx < item.rect.x + item.rect.width && cy > item.rect.y && cy < item.rect.y + item.rect.height), `padding swallowed other anchor at ${x},${y}`)
        assert.ok(item.rect.x <= own.x && item.rect.y <= own.y && item.rect.x + item.rect.width >= own.x + own.width && item.rect.y + item.rect.height >= own.y + own.height, 'all observed glyph bounds survive')
      }
    }
  }
})

test('OCR material crops reject other question anchors but retain legitimate shared diagrams', async t => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '(1) first', confidence: 0.9, rect: { x: 100, y: 150, width: 300, height: 30 } },
    { id: 2, text: '(2) next', confidence: 0.9, rect: { x: 100, y: 400, width: 300, height: 30 } },
  ]
  const shared = { x: 50, y: 30, width: 900, height: 50 }
  const groups = lines.map(line => ({ anchorLineId: line.id, lineIds: [line.id], materialRects: [shared] }))
  const { service } = fixture(() => ({ kind: 'regions', questions: groups }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  for (const group of groups) {
    group.materialRects = [{ x: 0, y: 0, width: 1000, height: 1000 }]
    await assert.rejects(service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /文字位置|题目区域/, 'whole-page material must not bypass cross-question protection')
    group.materialRects = [shared]
  }
  const located = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  await t.test('mobile shared geometry', mobileOnly, async () => {
    const mobileLocated = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }, undefined, true)
    assert.deepEqual(mobileLocated, located, 'shared material preceding both stems retains the existing mobile geometry')
  })
  const page = { id: 'paper', width: 1000, height: 1000, data }
  const regions = validateLocatedQuestions(located, page)
  for (const [index, item] of located.entries()) {
    assert.deepEqual(item.materialRects, [shared], 'legal shared diagram must not be dropped')
    const cropped = await cropRegions(regions[index], [page])
    const metadata = await sharp(cropped.data).metadata()
    assert.equal(metadata.width, shared.width)
    assert.equal(metadata.height, shared.height + item.rect.height, 'shared diagram remains in actual composite')
  }
})

test('mobile preserves the non-OCR figure below a short stem, without including the next question', mobileOnly, async () => {
  const svg = '<svg width="400" height="300"><rect width="400" height="300" fill="white"/><rect x="10" y="35" width="80" height="10" fill="black"/><circle cx="260" cy="100" r="20" fill="#ee0000"/><rect x="10" y="200" width="100" height="10" fill="black"/></svg>'
  const page = { id: 'page', width: 400, height: 300, data: await sharp(Buffer.from(svg)).png().toBuffer() }
  const stem = { x: 10, y: 30, width: 90, height: 25 }
  const next = { x: 10, y: 195, width: 110, height: 20 }
  const located = validateLocatedQuestions([{ rect: stem, materialRects: [] }, { rect: next, materialRects: [] }], page)
  const bands = mobileQuestionBands(located, page)
  const crop = await cropRegions(bands[0], [page])
  const { data, info } = await sharp(crop.data).raw().toBuffer({ resolveWithObject: true })
  const offset = ((100 - stem.y) * info.width + 260) * info.channels
  assert.ok(data[offset] > 200 && data[offset + 1] < 30 && data[offset + 2] < 30, 'unreadable by OCR, but the figure pixels are in the actual crop')
  assert.equal(info.height + stem.y, next.y, 'does not include the next question')
  const twoColumns = validateLocatedQuestions([{ rect: stem, materialRects: [] }, { rect: { ...stem, x: 220 }, materialRects: [] }], page)
  assert.deepEqual(mobileQuestionBands(twoColumns, page), twoColumns)
  const shared = validateLocatedQuestions([{ rect: stem, materialRects: [{ x: 120, y: 5, width: 50, height: 20 }] }, { rect: next, materialRects: [] }], page)
  assert.deepEqual(mobileQuestionBands(shared, page), shared, 'shared source stays separate')
})

test('mobile keeps local diagrams on either side of a verified crop without widening the verified crop again', mobileOnly, () => {
  const page = { id: 'page', width: 1000, height: 1000 }
  const previous = { x: 174, y: 110, width: 222, height: 65 }
  const verified = { x: 174, y: 380, width: 826, height: 290 }
  const following = { x: 174, y: 669, width: 222, height: 46 }
  const questions = validateLocatedQuestions([previous, verified, following].map(rect => ({ rect, materialRects: [] })), page)
  const flags = [false, true, false]

  assert.deepEqual(mobileQuestionBands(questions, page), questions, 'ordinary overlapping crops are left alone')
  const widened = mobileQuestionBands(questions, page, flags)
  assert.deepEqual(widened.map(parts => parts[0].rect), [
    { x: 0, y: 110, width: 1000, height: 270 }, verified, { x: 0, y: 670, width: 1000, height: 330 },
  ])
  const deepOverlap = validateLocatedQuestions([previous, verified, { ...following, y: 660 }]
    .map(rect => ({ rect, materialRects: [] })), page)
  assert.deepEqual(mobileQuestionBands(deepOverlap, page, flags), deepOverlap, 'a larger overlap does not authorize widening')
})

async function boundedMaterialFixture() {
  const width = 1000, height = 1000
  const svg = `<svg width="1000" height="1000"><rect width="1000" height="1000" fill="white"/>
    <rect x="72" y="328" width="650" height="12" fill="#0000dd"/>
    <circle cx="285" cy="465" r="74" fill="#ee0000"/>
    <rect x="65" y="594" width="815" height="15" fill="#0000dd"/>
    <rect x="720" y="958" width="70" height="19" fill="#00bb00"/></svg>`
  const data = await sharp(Buffer.from(svg)).png().toBuffer()
  const lines = [
    { id: 2, text: '1. 数一数苹果。', rect: { x: 61, y: 91, width: 432, height: 34 } },
    { id: 3, text: '2. 看钟面填一填。', rect: { x: 59, y: 328, width: 794, height: 32 } },
    { id: 4, text: '12', rect: { x: 273, y: 395, width: 33, height: 17 } },
    { id: 15, text: '3. 求长方形周长。', rect: { x: 59, y: 593, width: 880, height: 31 } },
    { id: 19, text: '4. 看图求总距离。', rect: { x: 53, y: 812, width: 666, height: 37 } },
  ].map(line => ({ ...line, confidence: 0.5 }))
  const groups = lines.filter(line => line.id !== 4).map(line => ({ anchorLineId: line.id, lineIds: [line.id], materialRects: [] as Array<{ x: number; y: number; width: number; height: number }> }))
  groups[0].materialRects.push({ x: 95, y: 135, width: 410, height: 240 })
  groups[1].materialRects.push({ x: 160, y: 382, width: 266, height: 244 })
  groups[3].materialRects.push({ x: 80, y: 847, width: 860, height: 163 })
  const { service, requests } = fixture(() => ({ kind: 'regions', questions: groups }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  const image = { mimeType: 'image/png', data }
  const page = { id: 'paper', width, height, data }
  return { service, requests, image, page, groups, height }
}

test('desktop rejects out-of-bounds OCR material without salvaging the crop', async () => {
  const { service, image } = await boundedMaterialFixture()
  await assert.rejects(service.locatePhotoStudyQuestionSource(image), /文字位置|题目区域/, 'desktop keeps strict coordinate validation')
})

test('mobile OCR location salvages bounded material errors and crops each independently numbered task once', mobileOnly, async () => {
  const { service, requests, image, page, groups, height } = await boundedMaterialFixture()
  const located = await service.locatePhotoStudyQuestionSource(image, undefined, true)
  assert.equal(located.length, 4)
  assert.equal(requests.length, 1, 'independent ink proof can recover a rough material box on the first attempt')
  assert.ok(located.every(group => group.materialRects.length === 0), 'one actual source crop per task')
  const crops = mobileQuestionBands(validateLocatedQuestions(located, page), page)
  const clock = await cropRegions(crops[1], [page])
  const pixels = await sharp(clock.data).raw().toBuffer({ resolveWithObject: true })
  const rgb = (x: number, pageY: number) => Array.from(pixels.data.subarray(((pageY - crops[1][0].rect.y) * pixels.info.width + x) * 3, ((pageY - crops[1][0].rect.y) * pixels.info.width + x) * 3 + 3))
  assert.ok(rgb(100, 332)[2] > 175 && rgb(100, 332)[0] < 45, 'current stem is in the clock crop')
  assert.ok(rgb(285, 465)[0] > 200 && rgb(285, 465)[1] < 40, 'clock is in the image sent to recognition')
  assert.ok(crops[1][0].rect.y + pixels.info.height < 594, 'following question ink is outside the source')
  assert.equal(crops.at(-1)![0].rect.y + crops.at(-1)![0].rect.height, height, 'last visible figure stays in bounds')

  groups[3].materialRects[0].height = 350
  await assert.rejects(service.locatePhotoStudyQuestionSource(image, undefined, true), /文字位置|题目区域/, 'grossly invalid material is not treated as a minor overrun')
})

test('mobile OCR keeps the formula and right choices when the model omits a later printed question', mobileOnly, async () => {
  const width = 1000, height = 1000
  const lines = [
    { id: 1, text: '3. 求式子的值。', rect: { x: 150, y: 170, width: 290, height: 28 } },
    { id: 2, text: '学生演算', rect: { x: 12, y: 240, width: 205, height: 30 } },
    { id: 3, text: '4. 判断条件。', rect: { x: 155, y: 359, width: 218, height: 30 } },
    { id: 4, text: 'A. 充分条件', rect: { x: 157, y: 412, width: 155, height: 34 } },
    { id: 5, text: 'y=1/√(x²+a)', rect: { x: 460, y: 364, width: 244, height: 24 } },
    { id: 6, text: 'B. 必要条件', rect: { x: 500, y: 417, width: 228, height: 26 } },
    { id: 7, text: '5. 求参数范围。', rect: { x: 140, y: 553, width: 203, height: 34 } },
  ].map(line => ({ ...line, confidence: 0.95 }))
  const questions = [
    { anchorLineId: 1, lineIds: [1, 2], materialRects: [] },
    { anchorLineId: 3, lineIds: [3, 4], materialRects: [] },
    { anchorLineId: 7, lineIds: [7], materialRects: [] },
  ]
  const locate = async (omittedRect: (typeof lines)[number]['rect']) => {
    const { x, y, width: inkWidth, height: inkHeight } = omittedRect
    const svg = `<svg width="1000" height="1000"><rect width="1000" height="1000" fill="white"/>
      <rect x="460" y="365" width="244" height="20" fill="red"/>
      <rect x="500" y="420" width="228" height="20" fill="#00dd00"/>
      <rect x="141" y="560" width="200" height="20" fill="blue"/>
      <rect x="${x}" y="${y}" width="${inkWidth}" height="${inkHeight}" fill="magenta"/></svg>`
    const data = await sharp(Buffer.from(svg)).png().toBuffer()
    const batch = { id: '00000000-0000-4000-8000-000000000001', userId: 7, revision: 1, contractVersion: 2, mode: 'solve', status: 'draft', candidates: [] }
    const page = { id: '00000000-0000-4000-8000-000000000002', batchId: batch.id, width, height, mimeType: 'image/png', data, batch }
    const returnedGroups = x > 800
      ? [{ ...questions[0], lineIds: [questions[0].anchorLineId] }, ...questions.slice(1)] : questions
    const { service } = fixture(() => ({ kind: 'regions', questions: returnedGroups }), flash, {
      recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
        ...lines, { id: 8, text: '6. 另一道题。', rect: omittedRect, confidence: 0.95 },
      ] }),
    })
    const candidates: Array<{ id: string; regions: Region[] }> = []
    const tx = {
      photoStudyPage: { findFirst: async () => page },
      photoStudyBatch: { updateMany: async () => ({ count: 1 }) },
      photoStudyCandidate: { create: async ({ data }: { data: { regions: Region[] } }) => {
        const candidate = { id: String(candidates.length + 1), regions: data.regions }
        candidates.push(candidate)
        return candidate
      } },
    }
    const prisma = { ...tx, $transaction: async (action: (client: typeof tx) => Promise<unknown>) => action(tx) }
    const recognition = new PhotoRecognitionService(prisma as any, service, { readBatch: async () => ({ candidates }) } as any,
      { withBudget: async (_userId: number, _batchId: string, _version: number, action: () => Promise<unknown>) => action() } as any)
    const batchView = await recognition.locate(batch.userId, page.id, batch.revision, true)
    return Promise.all(batchView.candidates.map(async question => {
      const crop = await cropRegions(question.regions, [page])
      return sharp(crop.data).removeAlpha().raw().toBuffer()
    }))
  }
  const contains = (pixels: Buffer, ink: (r: number, g: number, b: number) => boolean) => {
    for (let i = 0; i < pixels.length; i += 3) if (ink(pixels[i], pixels[i + 1], pixels[i + 2])) return true
    return false
  }
  const red = (r: number, g: number, b: number) => r > 220 && g < 35 && b < 35
  const green = (r: number, g: number, b: number) => r < 35 && g > 175 && b < 35
  const blue = (r: number, g: number, b: number) => r < 35 && g < 35 && b > 220
  const magenta = (r: number, g: number, b: number) => r > 220 && g < 35 && b > 220

  const [, fourth, fifth] = await locate({ x: 146, y: 747, width: 214, height: 26 })
  assert.ok(contains(fourth, red), 'question 4 formula pixels reach the recognition crop')
  assert.ok(contains(fourth, green), 'question 4 right-choice pixels reach the recognition crop')
  assert.ok(!contains(fourth, blue), 'question 5 stays outside question 4')
  assert.ok(!contains(fifth, magenta), 'the omitted question stays outside question 5')

  const [, beside] = await locate({ x: 808, y: 370, width: 84, height: 28 })
  assert.ok(!contains(beside, magenta), 'an independent stem in another column stays outside question 4')
})

test('desktop retains narrow OCR bounds for the registered Q4 worksheet', async t => {
  const width = 1280, height = 1707
  // OCR geometry from the registered worksheet, with synthetic pixels in place of the original photo.
  // Tesseract drops the punctuation after 3 and 4, and detects no formula or options past x=375 for Q4.
  const lines = [
    { id: 13, text: '3 CRRKA A={1,2,}, B', rect: { x: 197, y: 226, width: 207, height: 25 } },
    { id: 14, text: 'J', rect: { x: 479, y: 247, width: 3, height: 3 } },
    { id: 15, text: '1', rect: { x: 263, y: 256, width: 16, height: 31 } },
    { id: 16, text: 'df', rect: { x: 402, y: 262, width: 27, height: 16 } },
    { id: 17, text: '0', rect: { x: 199, y: 254, width: 236, height: 39 } },
    { id: 18, text: '4 “0sas1" 是 "函数 宕', rect: { x: 190, y: 299, width: 185, height: 25 } },
    { id: 19, text: '四', rect: { x: 334, y: 327, width: 29, height: 10 } },
    { id: 20, text: '人', rect: { x: 192, y: 315, width: 135, height: 42 } },
    { id: 21, text: '5. Bfm>0, ws', rect: { x: 184, y: 365, width: 157, height: 16 } },
    { id: 22, text: 'A. [V2it)', rect: { x: 204, y: 398, width: 114, height: 25 } },
    { id: 24, text: '6. 已 知 22E 及 天 网 下', rect: { x: 176, y: 454, width: 178, height: 14 } },
  ]
  const questions = [
    { anchorLineId: 13, lineIds: [13, 14, 15, 16, 17], materialRects: [] },
    { anchorLineId: 18, lineIds: [18, 19, 20], materialRects: [] },
    { anchorLineId: 21, lineIds: [21, 22], materialRects: [] },
  ]
  const formula = { x: 678, y: 316, width: 24, height: 10, color: [220, 15, 15] }
  const optionB = { x: 426, y: 343, width: 24, height: 8, color: [0, 130, 165] }
  const optionC = { x: 629, y: 348, width: 22, height: 8, color: [110, 15, 200] }
  const optionD = { x: 913, y: 362, width: 16, height: 2, color: [0, 150, 20] }
  const next = { x: 190, y: 366, width: 23, height: 7, color: [20, 30, 220] }
  const nextContinuation = { ...next, x: 740, y: 381 }
  const parallel = { x: 810, y: 305, width: 36, height: 10, color: [225, 115, 0] }
  const parallelLine = { id: 30, text: '8. 右栏独立题。', rect: { x: 800, y: 297, width: 95, height: 25 } }

  const cropQuestion = async (mobile: boolean, parallelAnchor?: 'selected' | 'omitted' | 'bare') => {
    const marks = [formula, optionB, optionC, optionD, next, nextContinuation, ...(parallelAnchor ? [parallel] : [])]
    const marksSvg = marks.map(mark => `<rect x="${mark.x}" y="${mark.y}" width="${mark.width}" height="${mark.height}" fill="rgb(${mark.color.join(',')})"/>`).join('')
    const svg = `<svg width="${width}" height="${height}" viewBox="0 0 1000 1000" preserveAspectRatio="none"><rect width="1000" height="1000" fill="white"/>${marksSvg}</svg>`
    const data = await sharp(Buffer.from(svg)).png().toBuffer()
    const parallelText = parallelAnchor === 'bare' ? '8.' : '8 右栏独立题。'
    const groups = parallelAnchor === 'selected' ? [...questions, { anchorLineId: 30, lineIds: [30], materialRects: [] }] : questions
    const { service } = fixture(() => ({ kind: 'regions', questions: groups }), flash, {
      recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000',
        lines: (parallelAnchor ? [...lines, parallelAnchor === 'selected' ? parallelLine : { ...parallelLine, text: parallelText }] : lines)
          .map(line => ({ ...line, confidence: 0.5 })) }),
    })
    const page = { id: 'paper', width, height, data }
    const located = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }, undefined, mobile)
    const regions = validateLocatedQuestions(located, page)
    const fourth = regions.find(parts => parts.some(({ rect }) =>
      rect.x <= width * 0.203 && rect.x + rect.width > width * 0.203
      && rect.y <= height * 0.307 && rect.y + rect.height > height * 0.307))
    assert.ok(fourth, 'locate the printed Q4 anchor in the resulting question regions')
    const crop = await cropRegions(fourth, [page])
    const pixels = await sharp(crop.data).removeAlpha().raw().toBuffer()
    return ({ color: [r, g, b] }: typeof formula) => {
      for (let i = 0; i < pixels.length; i += 3) {
        if (Math.abs(pixels[i] - r) < 35 && Math.abs(pixels[i + 1] - g) < 35 && Math.abs(pixels[i + 2] - b) < 35) return true
      }
      return false
    }
  }

  const desktop = await cropQuestion(false)
  assert.ok(!desktop(formula) && !desktop(optionD), 'desktop retains the existing OCR bounds')
  await t.test('mobile crop keeps the registered worksheet Q4 pixels when OCR only reads the left side', mobileOnly, async () => {
    const mobile = await cropQuestion(true)
    assert.ok(mobile(formula), 'Q4 crop supplies the right-hand formula to recognition')
    assert.ok(mobile(optionB) && mobile(optionC) && mobile(optionD), 'Q4 crop supplies all right-hand choices including the end of D')
    assert.ok(!mobile(next), 'the following Q5 stays outside the Q4 crop')
    for (const parallelAnchor of ['selected', 'omitted', 'bare'] as const) {
      const separateColumn = await cropQuestion(true, parallelAnchor)
      assert.ok(!separateColumn(parallel), `the Q4 crop excludes the ${parallelAnchor} parallel-column stem`)
    }
  })
})

test('full-width OCR fallback still rejects material that contains another stem', mobileOnly, async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 1, text: '数一数苹果。', rect: { x: 0, y: 100, width: 1000, height: 35 }, confidence: 0.8 },
    { id: 2, text: '看钟面填一填。', rect: { x: 0, y: 350, width: 1000, height: 36 }, confidence: 0.8 },
  ]
  const questions = [
    { anchorLineId: 1, lineIds: [1], materialRects: [{ x: 40, y: 160, width: 700, height: 226 }] },
    { anchorLineId: 2, lineIds: [2], materialRects: [] },
  ]
  const { service } = fixture(() => ({ kind: 'regions', questions }), flash,
    { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) })
  await assert.rejects(service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }, undefined, true), /题目区域/)
})

async function overlappingMaterialFixture() {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  const lines = [
    { id: 21, text: '1. 数一数苹果。', rect: { x: 100, y: 100, width: 560, height: 32 }, confidence: 0.9 },
    { id: 34, text: '2. 看钟面填一填。', rect: { x: 110, y: 350, width: 600, height: 34 }, confidence: 0.9 },
  ]
  const group = (material: { x: number; y: number; width: number; height: number }) => ({
    kind: 'regions', questions: [
      { anchorLineId: 21, lineIds: [21], materialRects: [material] },
      { anchorLineId: 34, lineIds: [34], materialRects: [] },
    ],
  })
  const invalid = group({ x: 90, y: 180, width: 630, height: 250 })
  const corrected = group({ x: 90, y: 180, width: 630, height: 125 })
  const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) }
  const image = { mimeType: 'image/png', data }
  return { image, ocr, group, invalid, corrected }
}

test('desktop rejects overlapping material in one call', async () => {
  const { image, ocr, invalid } = await overlappingMaterialFixture()
  const desktop = fixture(() => invalid, flash, ocr)
  await assert.rejects(desktop.service.locatePhotoStudyQuestionSource(image), /未返回有效的题目区域/)
  assert.equal(desktop.requests.length, 1)
})

test('mobile location corrects a material frame over a different question anchor at most once', mobileOnly, async () => {
  const { image, ocr, group, invalid, corrected } = await overlappingMaterialFixture()
  const mobile = fixture(attempt => attempt === 1 ? invalid : corrected, flash, ocr)
  const signal = new AbortController().signal
  const located = await mobile.service.locatePhotoStudyQuestionSource(image, signal, true)
  assert.equal(located.length, 2)
  assert.equal(mobile.requests.length, 2)
  assert.strictEqual(mobile.requests[1].signal, signal)
  assert.match(mobile.requests[1].messages[0].content, /OCR 行 ID 21.*OCR 行 ID 34/)
  assert.ok(located[0].rect.y + located[0].rect.height <= located[1].rect.y)

  const stillInvalid = fixture(() => invalid, flash, ocr)
  await assert.rejects(stillInvalid.service.locatePhotoStudyQuestionSource(image, undefined, true), /未返回有效的题目区域/)
  assert.equal(stillInvalid.requests.length, 2)

  // The material reaches beyond the next heading, but the original image
  // has a blank separator and the overlapping ink belongs to the next question.
  const boundedOverlap = group({ x: 90, y: 155, width: 630, height: 245 })
  const coloredPage = (extraInk = '') => sharp(Buffer.from(`<svg width="1000" height="1000">
    <rect width="1000" height="1000" fill="white"/>
    <rect x="110" y="193" width="500" height="136" fill="red"/>
    <rect x="110" y="350" width="600" height="30" fill="blue"/>
    ${extraInk}
  </svg>`)).png().toBuffer()
  const repeatedOverlap = fixture(() => boundedOverlap, flash, ocr)
  const paper = { id: 'paper', width: 1000, height: 1000, data: await coloredPage() }
  const recovered = await repeatedOverlap.service.locatePhotoStudyQuestionSource({ ...image, data: paper.data }, signal, true)
  assert.equal(repeatedOverlap.requests.length, 1)
  assert.deepEqual(recovered.map(item => item.rect.y), [98, 348])
  const bands = validateLocatedQuestions(recovered, paper)
  const crop = await cropRegions(bands[0], [paper])
  const { data: pixels, info } = await sharp(crop.data).raw().toBuffer({ resolveWithObject: true })
  const figure = ((290 - bands[0][0].rect.y) * info.width + 400) * info.channels
  assert.ok(pixels[figure] > 230 && pixels[figure + 1] < 25 && pixels[figure + 2] < 25, 'the crop retains the first question figure')
  assert.equal(bands[0][0].rect.y + info.height, bands[1][0].rect.y)
  assert.ok(bands[1][0].rect.y < 350)
  for (const extraInk of [
    '<rect x="300" y="315" width="15" height="50" fill="red"/>',
    '<rect x="300" y="391" width="60" height="7" fill="red"/>',
  ]) {
    const ambiguous = fixture(() => boundedOverlap, flash, ocr)
    await assert.rejects(ambiguous.service.locatePhotoStudyQuestionSource({ ...image, data: await coloredPage(extraInk) }, signal, true), /未返回有效的题目区域/)
    assert.equal(ambiguous.requests.length, 2)
  }

  const besideStem = { x: 850, y: 155, width: 100, height: 245 }
  const sideMaterial = fixture(attempt => attempt === 1 ? invalid : group(besideStem), flash, ocr)
  const separate = await sideMaterial.service.locatePhotoStudyQuestionSource({ ...image, data: paper.data }, signal, true)
  assert.deepEqual(separate[0].materialRects, [besideStem], 'side material that misses the next anchor stays whole')

  const dropsQuestion = fixture(attempt => attempt === 1 ? invalid : { ...corrected, questions: corrected.questions.slice(0, 1) }, flash, ocr)
  await assert.rejects(dropsQuestion.service.locatePhotoStudyQuestionSource(image, undefined, true), /未返回有效的题目区域/)
  const dropsMaterial = fixture(attempt => attempt === 1 ? invalid : {
    ...corrected, questions: corrected.questions.map(group => ({ ...group, materialRects: [] })),
  }, flash, ocr)
  await assert.rejects(dropsMaterial.service.locatePhotoStudyQuestionSource(image, undefined, true), /未返回有效的题目区域/)

  const controller = new AbortController()
  const cancelled = fixture(() => { controller.abort(new Error('定位已取消')); return invalid }, flash, ocr)
  await assert.rejects(cancelled.service.locatePhotoStudyQuestionSource(image, controller.signal, true), /定位已取消/)
  assert.equal(cancelled.requests.length, 1)
})

test('mobile correction separates a narrow clock crop that covers the next stem and figure without its center', mobileOnly, async () => {
  const width = 1000, height = 1000
  const paper = (extraInk = '') => sharp(Buffer.from(`<svg width="1000" height="1000">
    <rect width="1000" height="1000" fill="white"/>
    <rect x="64" y="342" width="760" height="21" fill="black"/>
    <circle cx="285" cy="470" r="90" fill="red"/>
    <rect x="64" y="594" width="830" height="20" fill="blue"/>
    <rect x="182" y="637" width="360" height="122" fill="green"/>
    ${extraInk}
  </svg>`)).png().toBuffer()
  const lines = [
    { id: 3, text: '2. 看钟面填一填。', rect: { x: 48, y: 336, width: 810, height: 33 } },
    { id: 7, text: '3. 求长方形周长。', rect: { x: 46, y: 592, width: 900, height: 28 } },
    { id: 8, text: '5 厘米', rect: { x: 540, y: 734, width: 53, height: 27 } },
  ].map(line => ({ ...line, confidence: 0.9 }))
  const questions = [
    { anchorLineId: 3, lineIds: [3], materialRects: [{ x: 159, y: 369, width: 291, height: 292 }] },
    { anchorLineId: 7, lineIds: [7, 8], materialRects: [{ x: 182, y: 621, width: 360, height: 138 }] },
  ]
  const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines }) }
  const location = () => ({ kind: 'regions', questions })
  const data = await paper(), image = { mimeType: 'image/png', data }
  const mobile = fixture(location, flash, ocr)
  const recovered = await mobile.service.locatePhotoStudyQuestionSource(image, undefined, true)
  assert.equal(mobile.requests.length, 1)
  assert.deepEqual(recovered.map(({ rect, materialRects }) => ({ rect, materialRects })), [
    { rect: { x: 0, y: 334, width, height: 256 }, materialRects: [] },
    { rect: { x: 0, y: 590, width, height: 410 }, materialRects: [] },
  ])
  const page = { id: 'paper', width, height, data }
  const regions = validateLocatedQuestions(recovered, page)
  const clock = await cropRegions(regions[0], [page]), rectangle = await cropRegions(regions[1], [page])
  const ownClock = await sharp(clock.data).extract({ left: 285, top: 470 - 334, width: 1, height: 1 }).raw().toBuffer()
  const ownFigure = await sharp(rectangle.data).extract({ left: 220, top: 655 - 590, width: 1, height: 1 }).raw().toBuffer()
  assert.ok(ownClock[0] > 200 && ownClock[1] < 30, 'the clock remains in its own crop')
  assert.ok(ownFigure[1] > 100 && ownFigure[0] < 30, 'the following figure remains in its own crop')
  for (const extraInk of [
    '<rect x="200" y="575" width="20" height="35" fill="red"/>',
    '<rect x="200" y="625" width="20" height="5" fill="red"/>',
  ]) {
    const ambiguous = fixture(location, flash, ocr)
    await assert.rejects(ambiguous.service.locatePhotoStudyQuestionSource({ ...image, data: await paper(extraInk) }, undefined, true), /未返回有效的题目区域/)
    assert.equal(ambiguous.requests.length, 2)
  }

  // The provider assigns the second diagram only as material, without any
  // OCR lines on that diagram. Its strokes continue below the first box.
  const bounded = () => ({ kind: 'regions', questions: [
    { ...questions[0], materialRects: [{ ...questions[0].materialRects[0], height: 278 }] },
    { ...questions[1], lineIds: [7] },
  ] })
  const separateMaterial = fixture(bounded, flash, ocr)
  assert.deepEqual(await separateMaterial.service.locatePhotoStudyQuestionSource(image, undefined, true), recovered)
  assert.equal(separateMaterial.requests.length, 1, 'the original image also proves the next question’s unlabelled figure')
  const isolatedInk = fixture(bounded, flash, ocr)
  const withIsolatedInk = await paper('<rect x="200" y="625" width="20" height="5" fill="red"/>')
  await assert.rejects(isolatedInk.service.locatePhotoStudyQuestionSource({ ...image, data: withIsolatedInk }, undefined, true), /未返回有效的题目区域/)
  assert.equal(isolatedInk.requests.length, 2)
})

test('desktop reference receives only text after recognition', async () => {
  const { service, requests } = fixture()
  const recognized = await service.recognizePhotoStudyQuestionSource(image)
  const result = await service.reviewPhotoStudySource(recognized.rawCard, recognized.model)
  assert.equal(result.correctAnswer, answer.correctAnswer)
  assert.equal(requests.length, 2)
  assert.equal(typeof requests[1].messages[1].content, 'string')
})

test('mobile reference sends the original question crop while the existing reference stays text-only', mobileOnly, async () => {
  const { service, requests } = fixture()
  const recognized = await service.recognizePhotoStudyQuestionSource(image)
  const crop = { mimeType: 'image/jpeg', data: await sharp({ create: { width: 21, height: 35, channels: 3, background: '#eee' } }).jpeg().toBuffer() }
  const result = await service.reviewPhotoStudySource(recognized.rawCard, recognized.model, undefined, crop)
  assert.equal(result.correctAnswer, answer.correctAnswer)
  const [text, picture] = requests[1].messages[1].content
  assert.equal(JSON.parse(text.text).title, source().title)
  assert.equal(picture.image_url.url, 'data:image/jpeg;base64,' + crop.data.toString('base64'))
  assert.match(requests[1].messages[0].content, /原裁图/)
  assert.match(requests[1].messages[0].content, /圆心到针尖的长度.*较长分针和较短时针.*分针指向12是0分/)
  await service.reviewPhotoStudySource(recognized.rawCard, recognized.model)
  assert.equal(typeof requests[2].messages[1].content, 'string')
})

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

test('photo source rejects mixed choice groups before option truncation on crop and whole-page paths', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  for (const labels of [['A', 'B', 'A', 'B'], ['A', 'B', 'a'], 'ABCDEFGHI'.split('')]) {
    const card = { ...source(), title: 'Choose one answer.', type: 'single_choice', options: labels.map(label => ({ label, content: `Choice ${label}` })) }
    for (const wholePage of [false, true]) {
      const { service, requests } = fixture(() => wholePage ? { kind: 'single', questionCount: 1, question: card } : card)
      await assert.rejects(wholePage ? service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }) : service.recognizePhotoStudyQuestionSource(image), /选项|独立题/)
      assert.equal(requests.length, 1, 'invalid single-card structure never starts reference solving')
    }
  }
  const options = 'ABCDEFGH'.split('').map(label => ({ label, content: `Choice ${label}` }))
  const { service } = fixture(() => ({ ...source(), type: 'single_choice', options }))
  assert.deepEqual((await service.recognizePhotoStudyQuestionSource(image)).rawCard.options, options)
})

test('missing option bodies stay incomplete before filtering on crop and whole-page paths', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  for (const content of ['', '  \n ', undefined, null, 7]) for (const wholePage of [false, true]) {
    const card = { ...source(), type: 'single_choice', knowledgePoints: ['Synthetic grammar'], options: [{ label: 'A', content: 'one' }, { label: 'B', content }, { label: 'C', content: 'three' }] }
    const { service, requests } = fixture(() => wholePage ? { kind: 'single', questionCount: 1, question: card } : card)
    const recognized = wholePage ? (await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }))[0].source! : await service.recognizePhotoStudyQuestionSource(image)
    for (const parsed of [recognized.rawCard, recognized.displayCard]) {
      assert.equal(parsed.recognitionEvidence?.complete, false, 'filtering an unreadable B must not promote A/C to a complete question')
      assert.deepEqual(parsed.recognitionEvidence?.missing, ['选项不完整'])
      assert.deepEqual(parsed.knowledgePoints, ['Synthetic grammar'])
    }
    assert.equal(requests.length, 1, 'incomplete source must not start reference solving')
  }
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

test('desktop keeps the grouped strip for left-only OCR', async t => {
  const width = 1057, height = 118
  const data = await sharp({ create: { width, height, channels: 3, background: '#fff' } }).png().toBuffer()
  const image = { mimeType: 'image/png', data }
  const lines = [
    { id: 1, text: '4 判断定义域', confidence: 0.32, rect: { x: 19, y: 76, width: 225, height: 255 } },
    { id: 2, text: 'AR', confidence: 0, rect: { x: 22, y: 288, width: 175, height: 585 } },
  ]
  const grouped = { kind: 'regions', questions: [{ anchorLineId: 1, lineIds: [1, 2], materialRects: [] }] }
  const question = { ...source(), title: '根式的定义域是否为实数集？', type: 'single_choice',
    options: ['充分不必要', '必要不充分', '充分必要', '既不充分也不必要'].map((content, index) => ({ label: 'ABCD'[index], content })) }
  const single = { kind: 'single', questionCount: 1, question }
  const locate = (visual: unknown, ocrLines = lines) => fixture(count => {
    if (count === 1) return grouped
    if (visual instanceof Error) throw visual
    return visual
  }, flash, {
    recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: ocrLines }),
  })
  const desktop = locate(single)
  const [original] = await desktop.service.locatePhotoStudyQuestionSource(image)
  assert.ok(original.rect.width < width / 2)
  assert.equal(desktop.requests.length, 1)
  await t.test('a mobile single-question strip with left-only OCR can be verified from the uncropped photo', mobileOnly, async () => {
    const mobile = locate(single)
    const [verified] = await mobile.service.locatePhotoStudyQuestionSource(image, undefined, true)
    assert.deepEqual(verified.rect, { x: 0, y: 0, width, height }, 'verified single question uses the full photo')
    assert.deepEqual(verified.source?.displayCard.options, question.options)
    assert.equal(verified.source?.displayCard.correctAnswer, '', 'reference answer remains independently verified')
    assert.equal(mobile.requests.length, 2)
    const fullImage = mobile.requests[1].messages[1].content.find((part: any) => part.type === 'image_url').image_url.url
    assert.deepEqual(Buffer.from(fullImage.split(',')[1], 'base64'), data)

    const rightText = locate(single, [...lines, { id: 3, text: '另一段文字', confidence: 0.88, rect: { x: 650, y: 120, width: 250, height: 300 } }])
    assert.deepEqual((await rightText.service.locatePhotoStudyQuestionSource(image, undefined, true))[0].rect, original.rect)
    assert.equal(rightText.requests.length, 1, 'right-side OCR evidence uses the normal grouped path')
    const otherStem = locate(single, [...lines, { id: 3, text: '5.', confidence: 0.9, rect: { x: 385, y: 715, width: 59, height: 150 } }])
    assert.deepEqual((await otherStem.service.locatePhotoStudyQuestionSource(image, undefined, true))[0].rect, original.rect)
    assert.equal(otherStem.requests.length, 1, 'an unassigned printed marker blocks whole-image promotion')
    const lowBudget = locate(single)
    assert.deepEqual((await lowBudget.service.locatePhotoStudyQuestionSource(image, undefined, true, Date.now() + 19_000))[0].rect, original.rect)
    assert.equal(lowBudget.requests.length, 1, 'an optional reread cannot consume time reserved for the authoritative result')

    const multiple = { kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: width, pageHeight: height, questions: [
      { rect: { x: 0, y: 0, width: 450, height: 1000 }, materialRects: [] },
      { rect: { x: 550, y: 0, width: 450, height: 1000 }, materialRects: [] },
    ] }
    const invalidGateway = new WrongQuestionAnalysisUnavailableError('网关返回了空结果', 'invalid_gateway_response')
    const incomplete = { ...single, question: { ...question, recognitionEvidence: { complete: false, missing: ['题干不全'] } } }
    for (const visual of [multiple, '{', incomplete, invalidGateway]) {
      const uncertain = locate(visual)
      const [kept] = await uncertain.service.locatePhotoStudyQuestionSource(image, undefined, true)
      assert.deepEqual(kept.rect, original.rect, 'uncertain visual checks never promote the entire image to one question')
      assert.equal(kept.source, undefined)
      assert.equal(uncertain.requests.length, 2)
    }
  })
})

async function necessaryConditionFixture() {
  const data = await sharp({ create: { width: 1057, height: 118, channels: 3, background: '#fff' } }).png().toBuffer()
  const photo = { mimeType: 'image/png', data }
  const title = String.raw`“0≤a≤1”是“函数 y=\frac{1}{\sqrt{ax^2-2ax+1}} 的定义域为 \mathbf{R}”的（  ）条件。`
  const options = ['充分不必要', '必要不充分', '充分必要', '既不充分也不必要']
    .map((content, index) => ({ label: 'ABCD'[index], content }))
  const question = { ...source(), title, type: 'single_choice', options, diagramDescription: '' }
  const reversed = { solvable: true, correctAnswer: 'A', analysis: '定义域为实数要求 0≤a<1，因此 0≤a≤1 是充分不必要条件。' }
  const { service, requests } = fixture(count => count === 1 ? { kind: 'single', questionCount: 1, question } : reversed)
  return { service, requests, data, photo, title }
}

test('desktop necessary-condition reference stays on the text-only model route', async () => {
  const { service, requests, photo, title } = await necessaryConditionFixture()
  const [located] = await service.locatePhotoStudyQuestionSource(photo)
  assert.ok(located.source)
  const desktop = await service.reviewPhotoStudySource({ ...located.source.rawCard, title }, located.source.model)
  assert.equal(desktop.correctAnswer, 'A')
  assert.equal(requests.length, 2)
  assert.equal(typeof requests[1].messages[1].content, 'string')
})

test('mobile photo reference preserves the crop and corrects a reversed necessary-condition conclusion', mobileOnly, async () => {
  const { service, requests, data, photo, title } = await necessaryConditionFixture()
  const [located] = await service.locatePhotoStudyQuestionSource(photo, undefined, true)
  assert.ok(located.source)
  const mobile = await service.reviewPhotoStudySource(located.source.rawCard, located.source.model, undefined, photo)
  assert.equal(mobile.correctAnswer, 'B')
  assert.match(mobile.analysis, /必要不充分/)
  assert.match(mobile.analysis, /\$q\$ 能推出 \$p\$/)
  assert.match(located.source.displayCard.title, /\$y=\\frac/)
  assert.match(located.source.displayCard.title, /\$\\(?:mathbb|mathbf)\{R\}\$/)
  const payload = requests[1].messages[1].content.find((part: any) => part.type === 'image_url').image_url.url
  assert.deepEqual(Buffer.from(payload.split(',')[1], 'base64'), data, 'the independent reference still receives the original question image')

  const desktop = await service.reviewPhotoStudySource({ ...located.source.rawCard, title }, located.source.model)
  assert.equal(desktop.correctAnswer, 'A', 'the mobile image-backed verification does not alter the desktop reference route')
  const unresolved = await service.reviewPhotoStudySource({ ...located.source.rawCard, title: title.replace('2ax', '3ax') }, located.source.model, undefined, photo)
  assert.equal(unresolved.correctAnswer, 'A', 'format-only matches outside the existing deterministic solver stay on the reference model')
})

test('photo reference rejects historical mixed or empty-body choice cards before provider dispatch', async () => {
  const invalid = [['A', 'B', 'C', 'A', 'B', 'C'], ['A', 'B', ' a '], 'ABCDEFGHI'.split('')].map(labels => labels.map(label => ({ label, content: `Choice ${label}` })))
  invalid.push([{ label: 'A', content: 'one' }, { label: 'B', content: '  ' }, { label: 'C', content: 'three' }])
  for (const options of invalid) {
    const { service, requests } = fixture()
    const recognized = await service.recognizePhotoStudyQuestionSource(image)
    const card = { ...recognized.rawCard, type: 'single_choice' as const, options }
    await assert.rejects(service.reviewPhotoStudySource(card, recognized.model), /选项/)
    await assert.rejects(service.reviewPhotoStudyQuestion(card), /选项/)
    assert.equal(requests.length, 1, 'neither source receipt nor edited-card review may dispatch the mixed card')
  }
})

test('automatic worksheet crops stop before the next same-column question without clipping another column or shared material', async () => {
  const data = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: '#fff' } }).png().toBuffer()
  // Captured failure pattern: questions 2/3 extend into independently located
  // questions 4/5. The long left-column answer is not bounded by right-column 4.
  const material = { x: 50, y: 40, width: 900, height: 50 }
  const rects = [
    { x: 540, y: 140, width: 300, height: 170 },
    { x: 170, y: 280, width: 300, height: 180 },
    { x: 540, y: 280, width: 300, height: 100 },
    { x: 170, y: 440, width: 300, height: 100 },
    { x: 170, y: 100, width: 300, height: 170 },
  ]
  const original = structuredClone(rects)
  const { service } = fixture(() => ({ kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: 1000, pageHeight: 1000,
    questions: rects.map(rect => ({ rect, materialRects: [material] })) }))
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.deepEqual(result.map(item => item.rect), [
    { x: 524, y: 120, width: 332, height: 160 },
    { x: 154, y: 275, width: 332, height: 165 },
    { x: 524, y: 280, width: 332, height: 120 },
    { x: 154, y: 440, width: 332, height: 120 },
    { x: 154, y: 80, width: 332, height: 195 },
  ])
  assert.ok(result.every(item => !item.source && JSON.stringify(item.materialRects) === JSON.stringify([material])))
  assert.deepEqual(rects, original, 'model result and source coordinates remain immutable')
})

test('automatic multi-question crops retain edge glyphs with bounded whitespace, not the neighbouring question', async () => {
  const data = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><rect width="1000" height="1000" fill="white"/><rect x="100" y="184" width="8" height="10"/><rect x="100" y="312" width="8" height="6"/></svg>')).png().toBuffer()
  const rects = [{ x: 100, y: 200, width: 300, height: 100 }, { x: 100, y: 320, width: 300, height: 100 }]
  const { service } = fixture(() => ({ kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: 1000, pageHeight: 1000,
    questions: rects.map(rect => ({ rect, materialRects: [] })) }))
  const result = await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data })
  assert.deepEqual(result.map(item => item.rect), [
    { x: 84, y: 180, width: 332, height: 130 },
    { x: 84, y: 310, width: 332, height: 130 },
  ], 'small localization error must not cut a fraction numerator; padding meets only in the gap')
  for (const item of result) {
    const cropped = await cropRegions([{ pageId: 'paper', rect: item.rect }], [{ id: 'paper', width: 1000, height: 1000, data }])
    const pixels = await sharp(cropped.data).greyscale().raw().toBuffer()
    assert.ok(pixels.filter(value => value < 128).length >= 40, 'edge numerator pixels survive the actual crop')
  }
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

test('absence of Flash rejects new source recognition without a GLM fallback', async () => {
  const { service, requests } = fixture(() => source(), { ...flash, provider: 'zhipu', modelCode: 'glm-5.3-flash', apiEndpoint: null })
  await assert.rejects(service.recognizePhotoStudyQuestionSource(image), /DeepSeek/)
  assert.equal(requests.length, 0)
})

test('an existing reference keeps its saved GLM binding after new recognition moves to DeepSeek', async () => {
  const model = { ...flash, provider: 'zhipu', modelCode: 'glm-5.3-flash', apiEndpoint: null }
  const { service, requests } = fixture(() => answer, model)
  const identity = { id: model.id, provider: model.provider, modelCode: model.modelCode, apiEndpoint: null, updatedAt: model.updatedAt.toISOString() }
  assert.deepEqual(await service.reviewPhotoStudySource(source() as any, identity), { correctAnswer: answer.correctAnswer, analysis: answer.analysis })
  assert.equal(requests.length, 1)
  assert.equal(requests[0].model.provider, 'zhipu')
})


test('missing cropped title cannot be disguised by the readable recovery placeholder', async () => {
  const { service } = fixture(() => ({ ...source(), title: undefined }))
  const result = await service.recognizePhotoStudyQuestionSource(image)
  assert.equal(result.rawCard.recognitionEvidence?.complete, false)
  assert.deepEqual(result.rawCard.recognitionEvidence?.missing, ['题干未提供'])
})

test('unreadable cropped and whole-page stems keep the specific reshoot reason without starting a solution', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  const missing = ['题干和选项严重模糊']
  for (const title of ['', '  ']) for (const wholePage of [false, true]) {
    const card = { ...source(), title, recognitionEvidence: { ...source().recognitionEvidence, complete: false, missing: ['  ', ...missing], answerStatus: 'unreadable' } }
    const { service, requests } = fixture(() => wholePage ? { kind: 'single', questionCount: 1, question: card } : card)
    const result = wholePage ? (await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }))[0].source! : await service.recognizePhotoStudyQuestionSource(image)
    for (const actual of [result.rawCard, result.displayCard]) {
      assert.equal(actual.recognitionEvidence?.complete, false)
      assert.deepEqual(actual.recognitionEvidence?.missing, missing)
      assert.equal(actual.userAnswer, '')
      assert.equal(actual.correctAnswer, '')
    }
    assert.equal(requests.length, 1)
  }
})

test('DeepSeek source with empty analysis uses the durable reference on crop and page paths', async () => {
  const data = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#fff' } }).png().toBuffer()
  for (const path of ['crop', 'page']) {
    const recognized = { ...source(), analysis: '' }
    const { service, requests } = fixture(count => count === 1 ? (path === 'page' ? { kind: 'single', questionCount: 1, question: recognized } : recognized) : answer)
    const result = path === 'page' ? (await service.locatePhotoStudyQuestionSource({ mimeType: 'image/png', data }))[0].source! : await service.recognizePhotoStudyQuestionSource(image)
    assert.equal(requests.length, 1)
    assert.match(requests[0].messages[0].content, /本次只转录题面/)
    assert.equal(result.requiresReference, true, `${path}: empty analysis must not become a ready card`)
    assert.equal(result.rawCard.correctAnswer, '')
    assert.equal(result.rawCard.analysis, '')
    assert.deepEqual(result.rawCard.stepHints, [])
    assert.equal(result.model.provider, 'deepseek')
    assert.deepEqual(await service.reviewPhotoStudySource(result.rawCard, result.model), { correctAnswer: answer.correctAnswer, analysis: answer.analysis })
    assert.deepEqual(JSON.parse(requests[1].messages[1].content), { title: source().title, type: source().type, options: [], diagramDescription: source().diagramDescription })
    assert.equal(requests[1].model.id, flash.id)
    assert.equal(requests.length, 2)
  }
})
