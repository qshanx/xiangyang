import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'

const candidateId = '11111111-1111-4111-8111-111111111111'
const batchId = '22222222-2222-4222-8222-222222222222'
const pageId = '33333333-3333-4333-8333-333333333333'
const evidence = { complete: true, missing: [] as string[], answerStatus: 'readable', source: 'image' }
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

async function recognizeEditedCard(contractVersion: number) {
  const data = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer()
  const recognized = { ...card(), analysis: '' }
  const edited = { title: recognized.title, type: recognized.type, options: recognized.options, subject: '物理', userAnswer: 'C' }
  const stored = { ...candidate(contractVersion), card: edited }
  const tx = {
    photoStudyCandidate: { findFirst: async () => ({ ...stored, batch: { ...stored.batch, pages: [{ id: pageId, width: 10, height: 10, data }] } }), updateMany: async () => ({ count: 1 }) },
    photoStudyBatch: { updateMany: async () => ({ count: 1 }) },
  }
  const references = { readCurrent: async () => undefined, cancel: async () => {}, withBudget: async (_user: number, _batch: string, _version: number, action: () => Promise<unknown>) => action() }
  let recognitionCalls = 0
  const reviewedCards: unknown[] = []
  let legacyReviewCalls = 0
  const ai = {
    recognizePhotoStudyQuestionImage: async (_image: string, _signal: AbortSignal | undefined, useIntakeModel: boolean) => {
      recognitionCalls++
      assert.equal(useIntakeModel, contractVersion >= 2)
      return recognized
    },
    reviewPhotoStudyQuestion: async (input: unknown) => {
      reviewedCards.push(structuredClone(input))
      return { correctAnswer: 'A,C', analysis: '分别核对三个选项，A和C成立，B不成立。' }
    },
    reviewUploadedQuestion: async () => { legacyReviewCalls++; throw new Error('An unchanged V1 source must retain its existing review behavior') },
  }
  const service = new PhotoRecognitionService({ $transaction: async (action: (client: unknown) => Promise<unknown>) => action(tx) } as any, ai as any, {} as any, references as any)
  // Keep source recognition, edit merging and completeness decisions real; capture the persistence boundary.
  let saved: any
  ;(service as any).settleRecognition = async (_user: number, _id: string, _claimed: unknown, value: unknown) => { saved = value; return value }
  await service.recognize(7, candidateId, 1)
  assert.equal(recognitionCalls, 1)
  assert.equal(legacyReviewCalls, 0)
  assert.equal(saved.status, 'ready')
  assert.equal(saved.card.correctAnswer, 'A,C')
  assert.equal(saved.card.subject, edited.subject)
  assert.equal(saved.card.userAnswer, edited.userAnswer)
  assert.equal(saved.rawCard.analysis, '')
  return { saved, edited, reviewedCards }
}

test('V2 edited subject and student answer still require reference analysis when source facts match', async () => {
  const { saved, edited, reviewedCards } = await recognizeEditedCard(2)
  assert.equal(reviewedCards.length, 1)
  const reviewed = reviewedCards[0] as ReturnType<typeof card>
  assert.deepEqual({ title: reviewed.title, type: reviewed.type, options: reviewed.options, subject: reviewed.subject, userAnswer: reviewed.userAnswer }, edited)
  assert.equal(reviewed.analysis, '')
  assert.equal(saved.card.analysis, '分别核对三个选项，A和C成立，B不成立。')
})

test('V1 edited subject and student answer retain answer-only recognition compatibility', async () => {
  const { saved, reviewedCards } = await recognizeEditedCard(1)
  assert.equal(reviewedCards.length, 0)
  assert.equal(saved.card.analysis, '')
})

function teachingFixture(contractVersion: number) {
  const stored = {
    ...candidate(contractVersion), status: 'ready',
    batch: { ...candidate(contractVersion).batch, mode: 'teacher' },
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
  return { service, stored, created: () => created }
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

test('explicit recognized-source teaching uses complete evidence without writing a human check', async () => {
  const { service, stored, created } = teachingFixture(2)
  Object.assign(stored, { verification: null })
  stored.card.analysis = '将等式化简。'
  await assert.rejects(service.startTeaching(7, candidateId, 'legacy-no-check', 1, 1), /请核对/)
  stored.recognitionEvidence = { ...evidence, complete: false, missing: ['图表'] }
  await assert.rejects(service.startTeaching(7, candidateId, 'missing-diagram', 1, 1, true), /尚未完整识别/)
  stored.recognitionEvidence = evidence
  stored.batch.mode = 'collect'
  await assert.rejects(service.startTeaching(7, candidateId, 'collect-no-check', 1, 1, true), /尚未完整识别/)
  stored.batch.mode = 'teacher'
  assert.equal(created(), 0)
  assert.deepEqual(await service.startTeaching(7, candidateId, 'recognized-source', 1, 1, true), { sessionId: 'created-session', wrongQuestionId: null })
  assert.equal(stored.verification, null)
  assert.equal(created(), 1)
  Object.assign(stored, { session: { id: 'created-session' } })
  assert.deepEqual(await service.startTeaching(7, candidateId, 'resume-other-device', 1, 1), { sessionId: 'created-session', wrongQuestionId: null })
  assert.equal(created(), 1)
})
