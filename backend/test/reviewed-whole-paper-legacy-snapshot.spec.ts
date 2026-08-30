import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaReviewedWholePaperStore } from '../src/learning-core/adapters/prisma/prisma-reviewed-whole-paper-store'

const itemRef = 'reviewed-whole-paper-item:11111111-1111-1111-1111-111111111111'

test('legacy persisted snapshot rows remain readable as score-only and cannot synthesize new snapshot material', () => {
  const store = new PrismaReviewedWholePaperStore({} as any, {} as any) as any
  const item = store.toItem({
    itemRef, itemOrdinal: 1, state: 'active', itemVersion: 1,
    maxPointsCenti: 100, earnedPointsCenti: 50, followUpDisposition: 'follow_up', questionText: null, studentAnswer: null,
    questionRef: null, answerRuleHash: null, answerIsCorrect: null,
    questionSnapshotRef: 'question-snapshot:1:2', questionSnapshotVersion: 2, questionSnapshotHash: 'a'.repeat(64),
    lessonRef: 'lesson:1', knowledgePointRef: 'knowledge-point:1',
  })
  assert.deepEqual(item, {
    itemRef, ordinal: 1, state: 'active', itemVersion: 1,
    maxPointsCenti: 100, earnedPointsCenti: 50, followUpDisposition: 'score_only',
  })
})

test('legacy private revision snapshots do not make the rollout reader fail', () => {
  const store = new PrismaReviewedWholePaperStore({} as any, {} as any) as any
  const attempt = {
    attemptRef: 'reviewed-whole-paper:22222222-2222-2222-2222-222222222222', operatorRef: 'teacher:1', privacyOwnerRef: 'teacher:1',
    learnerRef: 'student:2', classRef: 'class:3', bindingRef: 'course-content-binding:22222222-2222-2222-2222-222222222222', courseRef: 'course:4',
    assetRef: '33333333-3333-3333-3333-333333333333', assetContentHash: 'c'.repeat(64), state: 'ready_to_confirm', attemptVersion: 2, activeRevision: 1, ocrGeneration: 1,
  }
  assert.equal(store.toRevision({
    revision: 1, privacyOwnerRef: 'teacher:1', itemCount: 1, totalMaxPointsCenti: 100, totalEarnedPointsCenti: 50, followUpItemCount: 1, snapshotHash: 'd'.repeat(64),
    privateSnapshot: { schemaVersion: 1, items: [{
      itemRef, ordinal: 1, state: 'active', itemVersion: 1, maxPointsCenti: 100, earnedPointsCenti: 50, followUpDisposition: 'follow_up',
      snapshotBinding: { snapshotRef: 'question-snapshot:1:2', snapshotVersion: 2, snapshotHash: 'a'.repeat(64), lessonRef: 'lesson:1', knowledgePointRef: 'knowledge-point:1' },
    }] },
  }, attempt).revision, 1)
})
