import { WholePaperBatchProjectionComposer } from '../src/learning-core/implementation/whole-paper-batch-projection-composer'

const item = (ordinal: number) => `paper-assessment-batch-item:00000000-0000-4000-8000-${String(ordinal).padStart(12, '0')}`
const amount = (minorUnits: string) => ({ minorUnits, scale: 2 as const })
const snapshot = (id: number, version: number, contentHash: string) => ({ questionRef: `question:${id}`, snapshotRef: `question-snapshot:${id}:${version}`, snapshotVersion: version, contentHash })
const base = () => ({
  batch: { batchRef: 'paper-assessment-batch:11111111-1111-4111-8111-111111111111', classRef: 'class:8', bindingRef: 'course-content-binding:22222222-2222-4222-8222-222222222222', courseRef: 'course:9' },
  fixedItemCount: 2,
  redactedItemCount: 0,
  readableItems: [{ itemRef: item(1), state: 'confirmed' }, { itemRef: item(2), state: 'confirmed' }],
  confirmedResults: [{ itemRef: item(1), earned: amount('80'), maximum: amount('100') }, { itemRef: item(2), earned: amount('90'), maximum: amount('100') }],
  questionObservations: [
    { snapshot: snapshot(1, 1, 'a'.repeat(64)), followUpDisposition: 'follow_up' as const, earned: amount('80'), maximum: amount('100') },
    { snapshot: snapshot(1, 1, 'a'.repeat(64)), followUpDisposition: 'follow_up' as const, earned: amount('90'), maximum: amount('100') },
  ],
  knowledgePointObservations: [
    { snapshot: snapshot(1, 1, 'a'.repeat(64)), kpRefs: ['knowledge-point:7'], learnerOrdinal: 1, followUp: true, lostPoint: true },
    { snapshot: snapshot(1, 1, 'a'.repeat(64)), kpRefs: ['knowledge-point:7'], learnerOrdinal: 2, followUp: true, lostPoint: true },
  ],
  sourceVersion: { batchSnapshot: 'b'.repeat(64), wholePaperResults: 'c'.repeat(64), evidenceProof: 'd'.repeat(64), questionSnapshotSetHash: 'e'.repeat(64) },
  accessAuditRef: 'learning-access-audit:4',
  asOf: '2026-08-30T00:00:00.000Z',
})

describe('WholePaperBatchProjectionComposer', () => {
  it('composes only safe aggregate sections with a canonical deterministic revision', () => {
    const composer = new WholePaperBatchProjectionComposer()
    const first = composer.compose(base())
    const second = composer.compose(base())

    expect(first).toMatchObject({
      view: 'teacher_whole_paper_batch_result', scope: 'teacher_class_summary_without_private_answers',
      batch: { classRef: 'class:8', bindingRef: 'course-content-binding:22222222-2222-4222-8222-222222222222', courseRef: 'course:9', fixedItemCount: 2 },
      statusCounts: { confirmedReadableCount: 2, redactedItemCount: 0 },
      resultCoverage: { usableResultCount: 2, unavailableResultCount: 0, completenessCoverage: { decimal: '1.000000' } },
      questions: { items: [{ observedLearnerCount: 2, followUpLearnerCount: 2 }], truncatedCount: 0 },
      knowledgePoints: { items: [{ kpRef: 'knowledge-point:7', observedLearnerCount: 2 }], truncatedCount: 0 },
      learners: { availability: 'unavailable', items: [], truncatedCount: 0 },
      completeness: 'partial', accessAuditRef: 'learning-access-audit:4',
    })
    expect(first.viewRevision).toMatch(/^[a-f0-9]{64}$/)
    expect(first.viewRevision).toBe(second.viewRevision)
    const changedSource = base()
    changedSource.sourceVersion.batchSnapshot = 'f'.repeat(64)
    expect(composer.compose(changedSource).viewRevision).not.toBe(first.viewRevision)
    expect(JSON.stringify(first)).not.toMatch(/student:|answer|ocr|evidence details|storagekey|pathname/i)
  })

  it('reports question truncation and fails closed for extra input fields and noncanonical metadata', () => {
    const composer = new WholePaperBatchProjectionComposer()
    const oversized = base()
    oversized.questionObservations = Array.from({ length: 101 }, (_, index) => [
      { snapshot: snapshot(index + 1, 1, `${String(index % 10)}`.repeat(64)), followUpDisposition: 'follow_up' as const, earned: amount('1'), maximum: amount('2') },
      { snapshot: snapshot(index + 1, 1, `${String(index % 10)}`.repeat(64)), followUpDisposition: 'follow_up' as const, earned: amount('1'), maximum: amount('2') },
    ]).flat()
    const truncated = composer.compose(oversized).questions
    expect(truncated.items).toHaveLength(100)
    expect(truncated.truncatedCount).toBe(1)
    expect(() => composer.compose({ ...base(), learnerRef: 'student:1' } as any)).toThrow('整卷批次安全投影输入不一致')
    expect(() => composer.compose({ ...base(), asOf: '2026-08-30T00:00:00Z' })).toThrow('整卷批次安全投影输入不一致')
    expect(() => composer.compose({ ...base(), accessAuditRef: 'audit:4' })).toThrow('整卷批次安全投影输入不一致')
  })
})
