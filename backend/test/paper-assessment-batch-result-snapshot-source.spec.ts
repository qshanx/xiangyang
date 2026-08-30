import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaPaperAssessmentBatchResultSnapshotSource } from '../src/learning-core/adapters/prisma/prisma-paper-assessment-batch-result-snapshot-source'

const refs = {
  batch: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111',
  itemOne: 'paper-assessment-batch-item:22222222-2222-4222-8222-222222222222',
  itemTwo: 'paper-assessment-batch-item:33333333-3333-4333-8333-333333333333',
  child: 'reviewed-whole-paper:44444444-4444-4444-8444-444444444444',
}
const input = { actor: { actorId: 'teacher:7' as const, role: 'teacher' as const }, batchRef: refs.batch, expectedScopeVersion: 4 }

function batch(overrides: Record<string, unknown> = {}) {
  return { id: 1, batchRef: refs.batch, privacyOwnerRef: 'teacher:7', assessmentKind: 'reviewed_whole_paper', stateVersion: 4, itemCount: 2, classRef: 'class:8', courseRef: 'course:9', bindingRef: 'course-content-binding:55555555-5555-4555-8555-555555555555', ...overrides }
}
function items(overrides: Record<string, unknown> = {}) {
  return [
    { id: 1, itemRef: refs.itemOne, learnerRef: 'student:10', ordinal: 1, itemVersion: 3, orchestrationPhase: 'attempt_linked', wholePaperChildRef: refs.child, ...overrides },
    { id: 2, itemRef: refs.itemTwo, learnerRef: 'student:11', ordinal: 2, itemVersion: 1, orchestrationPhase: 'awaiting_grant', wholePaperChildRef: null },
  ]
}
function child(overrides: Record<string, unknown> = {}) {
  const question = (id: number, correct: boolean) => ({ state: 'active', itemOrdinal: id, questionRef: `question:${id}`, questionSnapshotRef: `question-snapshot:${id}:2`, questionSnapshotVersion: 2, questionSnapshotHash: 'a'.repeat(64), answerIsCorrect: correct, studentAnswer: 'private', questionText: 'private' })
  return {
    attemptRef: refs.child, privacyOwnerRef: 'teacher:7', learnerRef: 'student:10', classRef: 'class:8', courseRef: 'course:9', bindingRef: 'course-content-binding:55555555-5555-4555-8555-555555555555',
    state: 'confirmed', activeRevision: 1, attemptVersion: 6,
    items: [question(1, true), question(2, false), question(3, true)],
    revisions: [{ id: 8, revision: 1, itemCount: 3, totalEarnedPointsCenti: 200, totalMaxPointsCenti: 300 }],
    publicationReceipts: [{ receiptRef: '66666666-6666-4666-8666-666666666666', revisionId: 8, status: 'published', evidenceRef: 'learning-evidence:10', finalizedAt: new Date('2026-08-30T00:00:00.000Z') }],
    ...overrides,
  }
}
function evidence(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    learnerId: 10,
    behaviorType: 'paper_assessment_submitted',
    sourceType: 'reviewed_whole_paper',
    sourceRef: refs.child,
    result: { status: 'completed', stateVersion: 6, itemCount: 3, totalEarnedPointsCenti: 200, totalMaxPointsCenti: 300 },
    ...overrides,
  }
}
function source(rows: { batch?: any, items?: any[], children?: any[], evidence?: any[] }) {
  const calls: string[] = []
  const store: any = {
    $transaction: async (work: any, options: any) => { calls.push(`transaction:${options?.isolationLevel}`); return work(store) },
    paperAssessmentBatch: { findFirst: async () => { calls.push('batch'); return rows.batch ?? batch() } },
    paperAssessmentBatchItem: { findMany: async () => { calls.push('items'); return rows.items ?? items() } },
    reviewedWholePaperAttempt: { findMany: async () => { calls.push('children'); return rows.children ?? [child()] } },
    learningEvidenceRecord: { findMany: async () => { calls.push('evidence'); return rows.evidence ?? [evidence()] } },
  }
  return { source: new PrismaPaperAssessmentBatchResultSnapshotSource(store), calls }
}

test('PaperAssessmentBatchResultSnapshotSource captures only the confirmed receipt and immutable safe question snapshot', async () => {
  const fixture = source({})
  const snapshot = await fixture.source.capture(input)
  assert.deepEqual(fixture.calls, ['transaction:RepeatableRead', 'batch', 'items', 'children', 'evidence'])
  assert.equal(snapshot.items[0].result.kind, 'finalized')
  if (snapshot.items[0].result.kind !== 'finalized') return
  assert.deepEqual(snapshot.items[0].result.score, { earnedPointsCenti: 200, totalPointsCenti: 300 })
  assert.deepEqual(snapshot.items[0].result.questions.map(item => ({ questionRef: item.questionRef, questionVersion: item.questionVersion, correct: item.correct })), [
    { questionRef: 'question:1', questionVersion: 2, correct: true }, { questionRef: 'question:2', questionVersion: 2, correct: false }, { questionRef: 'question:3', questionVersion: 2, correct: true },
  ])
  assert.equal(snapshot.items[1].result.kind, 'not_confirmed')
  assert.doesNotMatch(JSON.stringify(snapshot), /studentAnswer|questionText|correctAnswer|analysis|ocr/i)
})

test('PaperAssessmentBatchResultSnapshotSource fails a linked child closed when its receipt is missing or not published', async () => {
  for (const publicationReceipts of [[], [{ ...child().publicationReceipts[0], status: 'pending' }]]) {
    const snapshot = await source({ children: [child({ publicationReceipts })] }).source.capture(input)
    assert.equal(snapshot.items[0].result.kind, 'unavailable')
  }
})

test('PaperAssessmentBatchResultSnapshotSource never finalizes without the matching committed evidence fact', async () => {
  for (const rows of [
    { evidence: [] },
    { evidence: [evidence({ learnerId: 99 })] },
    { evidence: [evidence({ sourceRef: 'reviewed-whole-paper:99999999-9999-4999-8999-999999999999' })] },
    { evidence: [evidence({ result: { status: 'completed', stateVersion: 5, itemCount: 3, totalEarnedPointsCenti: 200, totalMaxPointsCenti: 300 } })] },
  ]) {
    const snapshot = await source(rows).source.capture(input)
    assert.equal(snapshot.items[0].result.kind, 'unavailable')
  }
})

test('PaperAssessmentBatchResultSnapshotSource rejects batch member counts outside its fixed 2..60 fence before child reads', async () => {
  const fixture = source({ batch: batch({ itemCount: 61 }), items: items() })
  await assert.rejects(fixture.source.capture(input), (error: any) => error?.code === 'dependency_unavailable')
  assert.deepEqual(fixture.calls, ['transaction:RepeatableRead', 'batch', 'items'])
})

test('PaperAssessmentBatchResultSnapshotSource never finalizes a child from another learner and rejects duplicate child bindings', async () => {
  const mismatched = await source({ children: [child({ learnerRef: 'student:99' })] }).source.capture(input)
  assert.equal(mismatched.items[0].result.kind, 'unavailable')
  assert.doesNotMatch(JSON.stringify(mismatched), /"kind":"finalized"/)

  const duplicateItems = items()
  duplicateItems[1] = { ...duplicateItems[1], orchestrationPhase: 'attempt_linked', wholePaperChildRef: refs.child }
  await assert.rejects(source({ items: duplicateItems }).source.capture(input), (error: any) => error?.code === 'dependency_unavailable')
})
