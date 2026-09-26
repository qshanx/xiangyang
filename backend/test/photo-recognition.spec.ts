import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { validateRegions } from '../src/student/photo-study/photo-regions'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'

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
  const controller = new PhotoStudyController({ createCandidate: (...args: unknown[]) => { received = args; return 'created' } } as any)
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
  const service = new PhotoStudyService(prisma, {} as any)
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
