import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { createPrismaPhotoCollectionOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

test('explicit solve returns a complete private solution without enrolling and rejects a stale revision', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const candidate: any = { id, batchId: id, revision: 1, selected: true, status: 'ready', wrongQuestionId: null,
    card: { title: '2 + 3 = ?', type: 'short_answer', subject: '数学', options: [], userAnswer: '4', correctAnswer: 'recognition hint' },
    batch: { id, userId: 7, status: 'draft', revision: 1 }, regions: [], solution: null }
  const receipts = new Map<string, any>()
  const db: any = {
    $transaction: async (fn: any) => fn(db), $queryRaw: async () => [],
    photoStudyCandidate: { findFirst: async ({ where }: any) => where.batch.userId === 7 ? candidate : null,
      updateMany: async ({ where, data }: any) => { if (where.revision !== candidate.revision) return { count: 0 }; Object.assign(candidate, data, { revision: candidate.revision + (data.revision?.increment || 0) }); return { count: 1 } } },
    photoStudyBatch: { findFirst: async () => ({ ...candidate.batch, pages: [], candidates: [candidate] }), updateMany: async () => ({ count: 1 }) },
    photoStudySession: { updateMany: async () => ({ count: 0 }) },
    photoStudyReceipt: { findUnique: async ({ where }: any) => receipts.get(JSON.stringify(where.userId_operation_requestId)) || null,
      create: async ({ data }: any) => receipts.set(JSON.stringify({ userId: data.userId, operation: data.operation, requestId: data.requestId }), data) },
  }
  let calls = 0
  const ai: any = { reviewUploadedQuestion: async (card: any, official: boolean) => { calls++; assert.equal(official, true); assert.equal(card.title, '2 + 3 = ?'); return { correctAnswer: '5', analysis: '从 2 起增加 3，得到 5。' } } }
  const service = new PhotoCollectionService(db, ai, {} as any)
  const result = await service.solve(7, id, 1, 'solve-1')
  assert.equal(result.answer, '5'); assert.equal(result.explanation, '从 2 起增加 3，得到 5。')
  assert.equal(candidate.wrongQuestionId, null)
  assert.deepEqual(await service.solve(7, id, 1, 'solve-1'), result)
  assert.equal(calls, 1)
  await assert.rejects(service.solve(7, id, 99, 'stale'))
  await assert.rejects(service.solve(8, id, 1, 'foreign'))
  assert.equal(calls, 1)
  const view = await new PhotoStudyService(db, {} as any, createPrismaPhotoCollectionOwner(db)).readBatch(7, id)
  assert.doesNotMatch(JSON.stringify(view), /recognition hint|得到 5|correctAnswer|solution/)
})
