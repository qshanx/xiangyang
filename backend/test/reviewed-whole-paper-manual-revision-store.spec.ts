import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaReviewedWholePaperManualRevisionStore } from '../src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-manual-revision-store'
import { createReviewedWholePaperManualRevision, createReviewedWholePaperManualSourceFromOcr } from '../src/learning-core/implementation/reviewed-whole-paper-manual-revision'
import { createReviewedWholePaperPageBlocks } from '../src/learning-core/implementation/reviewed-whole-paper-state'

const attemptRef = 'reviewed-whole-paper:11111111-1111-1111-1111-111111111111'
const assetRef = '22222222-2222-2222-2222-222222222222'
const assetContentHash = 'a'.repeat(64)

function fixture() {
  const attempt = {
    id: 1, attemptRef, operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1', learnerRef: 'student:2',
    classRef: 'class:3', bindingRef: 'course-content-binding:33333333-3333-3333-3333-333333333333',
    courseRef: 'course:4', assetRef, assetContentHash, state: 'review_required', attemptVersion: 3,
    activeRevision: 0, ocrGeneration: 2,
  }
  const oldBlocks = createReviewedWholePaperPageBlocks({ assetContentHash, ocrGeneration: 1, pages: [{ pageNumber: 1, text: '旧代' }] })
  const blocks = createReviewedWholePaperPageBlocks({ assetContentHash, ocrGeneration: 2, pages: [{ pageNumber: 1, text: '甲乙丙丁' }] })
  const observedGenerations: number[] = []
  const rows: any[] = []
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    reviewedWholePaperAttempt: {
      findUnique: async () => attempt,
      updateMany: async ({ where, data }: any) => {
        if (where.attemptVersion !== attempt.attemptVersion || !where.state.in.includes(attempt.state)) return { count: 0 }
        attempt.attemptVersion = data.attemptVersion
        return { count: 1 }
      },
    },
    reviewedWholePaperOcrPageBlock: {
      findMany: async ({ where }: any) => {
        observedGenerations.push(where.ocrGeneration)
        return [...oldBlocks, ...blocks].filter(block => block.ocrGeneration === where.ocrGeneration)
      },
    },
    reviewedWholePaperManualRevision: {
      findUnique: async ({ where }: any) => rows.find(row => row.revisionRef === where.revisionRef) || null,
      findFirst: async ({ where }: any) => rows.filter(row => Object.entries(where).every(([key, value]) => row[key] === value)).sort((left, right) => right.revision - left.revision)[0] || null,
      create: async ({ data }: any) => { const row = { id: rows.length + 1, ...data }; rows.push(row); return row },
    },
  }
  const store = new PrismaReviewedWholePaperManualRevisionStore({ $transaction: async (work: any) => work(tx) } as any)
  const source = createReviewedWholePaperManualSourceFromOcr({ attemptRef, assetRef, assetContentHash, attemptVersion: 3, blocks })
  return { store, attempt, rows, source, observedGenerations, revision: createReviewedWholePaperManualRevision({ source, operations: [{ kind: 'split', segmentRef: source.pages[0].segmentRefs[0], offset: 2 }] }) }
}

test('manual revision Store 以 attempt lock 的 source hash/version CAS 追加，并稳定重放', async () => {
  const { store, attempt, rows, source, observedGenerations, revision } = fixture()
  await assert.rejects(
    () => store.readSource({ attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 2 }),
    /来源已变化/,
  )
  await assert.rejects(
    () => store.readSource({ attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 4 }),
    /来源已变化/,
  )
  assert.equal((await store.readSource({ attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 3 })).inputHash, source.inputHash)
  assert.deepEqual(observedGenerations, [2])
  assert.equal((await store.append({ privacyOwnerRef: 'teacher:1', revision })).replayed, false)
  assert.deepEqual(observedGenerations, [2, 2])
  assert.equal(attempt.attemptVersion, 4)
  assert.equal(rows.length, 1)
  assert.equal((await store.readSource({ attemptRef, privacyOwnerRef: 'teacher:1', sourceRevision: 0, sourceAttemptVersion: 3 })).inputHash, source.inputHash)
  assert.deepEqual(observedGenerations, [2, 2, 2])
  assert.equal((await store.append({ privacyOwnerRef: 'teacher:1', revision })).replayed, true)
  assert.equal(rows.length, 1)
  const stale = createReviewedWholePaperManualRevision({ source, operations: [{ kind: 'edit', segmentRef: source.pages[0].segmentRefs[0], text: '已变化' }] })
  await assert.rejects(() => store.append({ privacyOwnerRef: 'teacher:1', revision: stale }), /内容已更新/)
})
