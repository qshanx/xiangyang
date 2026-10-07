import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'

const candidateId = '11111111-1111-4111-8111-111111111111'
const batchId = '22222222-2222-4222-8222-222222222222'
const pageId = '33333333-3333-4333-8333-333333333333'
const evidence = { complete: true, missing: [], answerStatus: 'readable', source: 'image' }
const card = () => ({
  title: '选出正确项。', type: 'multiple_choice', options: [{ label: 'A', content: '1' }, { label: 'B', content: '2' }, { label: 'C', content: '3' }],
  correctAnswer: 'AC', analysis: 'A和C成立。', difficulty: 1, subject: '数学', userAnswer: 'A', recognitionEvidence: evidence,
  knowledgePoints: [], stepHints: [], pitfalls: [], variants: [], remediation: '', errorReason: '',
})
const candidate = (contractVersion: number) => ({
  id: candidateId, batchId, revision: 1, status: 'located', selected: true, wrongQuestionId: null, session: null, card: null,
  regions: [{ pageId, rect: { x: 0, y: 0, width: 10, height: 10 } }],
  batch: { id: batchId, userId: 7, status: 'draft', contractVersion, revision: 1, acquisitionStatus: 'ended' },
})

test('V2 cropped recognition without Flash retains compact multiple-choice answer normalization', async () => {
  const data = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer()
  const stored = candidate(2)
  const tx = {
    photoStudyCandidate: { findFirst: async () => ({ ...stored, batch: { ...stored.batch, pages: [{ id: pageId, width: 10, height: 10, data }] } }), updateMany: async () => ({ count: 1 }) },
    photoStudyBatch: { updateMany: async () => ({ count: 1 }) },
  }
  const references = { readCurrent: async () => undefined, cancel: async () => {}, withBudget: async (_user: number, _batch: string, _version: number, action: () => Promise<unknown>) => action() }
  let calls = 0
  const ai = { recognizePhotoStudyQuestionSource: async () => {
    calls++
    return { rawCard: card(), displayCard: card(), requiresReference: false, model: { id: 2, provider: 'zhipu', modelCode: 'glm-5.3-flash', apiEndpoint: null, updatedAt: null } }
  } }
  const service = new PhotoRecognitionService({ $transaction: async (action: (client: unknown) => Promise<unknown>) => action(tx) } as any, ai as any, {} as any, references as any)
  // Capture the real recognition decision at its persistence boundary.
  let saved: any
  ;(service as any).settleRecognition = async (_user: number, _id: string, _claimed: unknown, value: unknown) => { saved = value; return value }
  await service.recognize(7, candidateId, 1)
  assert.equal(calls, 1)
  assert.equal(saved.status, 'ready')
  assert.equal(saved.card.correctAnswer, 'A,C')
  assert.equal(saved.card.analysis, 'A和C成立。')
})

function teachingFixture(contractVersion: number) {
  const stored = {
    ...candidate(contractVersion), status: 'ready',
    card: { ...card(), type: 'short_answer', options: [], correctAnswer: '6', analysis: '' },
    verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' }, recognitionEvidence: evidence,
  }
  let created = 0
  const tx = {
    $queryRaw: async () => [],
    photoStudyCandidate: { findFirst: async () => stored, updateMany: async () => ({ count: 1 }) },
    photoStudyBatch: { findUniqueOrThrow: async () => stored.batch, updateMany: async () => ({ count: 1 }) },
    photoStudySession: { create: async () => { created++; return { id: 'created-session' } } },
  }
  const prisma = { photoStudyReceipt: { findUnique: async () => null }, photoStudyCandidate: { findFirst: async () => stored } }
  const references = { waitForReference: async () => undefined, requireReady: async () => undefined }
  const service = new PhotoStudyService(prisma as any, {} as any, {} as any, undefined, references as any)
  // Exercise the full teaching command; receipt storage is irrelevant to this completeness gate.
  ;(service as any).receipt = async (_user: number, _operation: string, _request: string, _fingerprint: string, action: (client: unknown) => Promise<unknown>) => action(tx)
  return { service, created: () => created }
}

test('V2 teaching rejects a verified ready card with an answer but no analysis', async () => {
  const { service, created } = teachingFixture(2)
  await assert.rejects(service.startTeaching(7, candidateId, 'empty-analysis-v2', 1, 1), /题卡不完整|解析|解答未完成/)
  assert.equal(created(), 0)
})

test('V1 teaching retains its existing answer-only card compatibility', async () => {
  const { service, created } = teachingFixture(1)
  assert.deepEqual(await service.startTeaching(7, candidateId, 'empty-analysis-v1', 1, 1), { sessionId: 'created-session', wrongQuestionId: null })
  assert.equal(created(), 1)
})
