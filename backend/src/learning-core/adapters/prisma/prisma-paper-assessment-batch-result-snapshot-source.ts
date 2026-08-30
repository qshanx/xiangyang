import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type { PaperAssessmentBatchResultSnapshot, PaperAssessmentBatchResultSnapshotSource } from '../../implementation/paper-assessment-batch-result-snapshot-source'

type Store = {
  $transaction<T>(work: (tx: Store) => Promise<T>, options?: { isolationLevel: 'RepeatableRead' }): Promise<T>
  paperAssessmentBatch: { findFirst(args: unknown): Promise<any> }
  paperAssessmentBatchItem: { findMany(args: unknown): Promise<any[]> }
  reviewedWholePaperAttempt: { findMany(args: unknown): Promise<any[]> }
  learningEvidenceRecord: { findMany(args: unknown): Promise<any[]> }
}

const BATCH = /^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const CHILD = /^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ITEM = /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const QUESTION = /^question:[1-9]\d*$/
const SNAPSHOT = /^question-snapshot:[1-9]\d*:[1-9]\d*$/
const HASH = /^[a-f0-9]{64}$/

/** One bounded, repeatable-read capture owned by PaperAssessment. */
export class PrismaPaperAssessmentBatchResultSnapshotSource implements PaperAssessmentBatchResultSnapshotSource {
  constructor(private readonly prisma: Store) {}

  async capture(input: Parameters<PaperAssessmentBatchResultSnapshotSource['capture']>[0]): Promise<PaperAssessmentBatchResultSnapshot> {
    this.assertInput(input)
    try {
      return await this.prisma.$transaction(async tx => {
        const batch = await tx.paperAssessmentBatch.findFirst({ where: { batchRef: input.batchRef, privacyOwnerRef: input.actor.actorId } })
        if (!batch) throw new LearningCoreError('not_found', '试卷批次不存在')
        if (batch.assessmentKind !== 'reviewed_whole_paper') throw new LearningCoreError('unsupported_assessment_kind', '该批次尚不支持整卷结果快照')
        if (batch.stateVersion !== input.expectedScopeVersion) throw new LearningCoreError('invalid_state', '试卷批次范围已更新')
        if (!/^class:[1-9]\d*$/.test(batch.classRef) || !/^course:[1-9]\d*$/.test(batch.courseRef) || !/^course-content-binding:[0-9a-f-]{36}$/.test(batch.bindingRef)) this.invalid()
        const items = await tx.paperAssessmentBatchItem.findMany({ where: { batchId: batch.id, assessmentKind: 'reviewed_whole_paper' }, orderBy: [{ ordinal: 'asc' }, { id: 'asc' }] })
        this.assertFixedItems(batch, items)
        const childRefs = items.flatMap(item => typeof item.wholePaperChildRef === 'string' ? [item.wholePaperChildRef] : [])
        const children = childRefs.length === 0 ? [] : await tx.reviewedWholePaperAttempt.findMany({
          where: { attemptRef: { in: childRefs }, privacyOwnerRef: input.actor.actorId, classRef: batch.classRef, bindingRef: batch.bindingRef, courseRef: batch.courseRef },
          include: { items: true, revisions: true, publicationReceipts: true },
        })
        const byRef = new Map(children.map(child => [child.attemptRef, child]))
        if (byRef.size !== children.length || children.some(child => !CHILD.test(child.attemptRef) || !childRefs.includes(child.attemptRef))) this.invalid()
        const evidenceRefs = [...new Set(children.flatMap(child => child.publicationReceipts
          .filter((receipt: any) => receipt.status === 'published' && typeof receipt.evidenceRef === 'string' && /^learning-evidence:[1-9]\d*$/.test(receipt.evidenceRef))
          .map((receipt: any) => receipt.evidenceRef)))]
        const evidence = evidenceRefs.length === 0 ? [] : await tx.learningEvidenceRecord.findMany({
          where: { id: { in: evidenceRefs.map(ref => Number(ref.slice('learning-evidence:'.length))) } },
          select: { id: true, learnerId: true, behaviorType: true, sourceType: true, sourceRef: true, result: true },
        })
        const evidenceByRef = new Map(evidence.map(record => [`learning-evidence:${record.id}`, record]))
        if (evidenceByRef.size !== evidence.length) this.invalid()
        const snapshot = {
          batchRef: batch.batchRef,
          scopeVersion: batch.stateVersion,
          items: items.map(item => this.item(item, byRef.get(item.wholePaperChildRef), evidenceByRef)),
        }
        return { ...snapshot, snapshotToken: this.token(snapshot) }
      }, { isolationLevel: 'RepeatableRead' })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '试卷批次结果快照暂不可用')
    }
  }

  async validateSnapshotToken(input: Parameters<PaperAssessmentBatchResultSnapshotSource['validateSnapshotToken']>[0]): Promise<boolean> {
    if (!HASH.test(input.snapshotToken)) throw new LearningCoreError('invalid_command', '试卷批次结果快照令牌无效')
    return (await this.capture(input)).snapshotToken === input.snapshotToken
  }

  private item(item: any, child: any, evidenceByRef: ReadonlyMap<string, any>): PaperAssessmentBatchResultSnapshot['items'][number] {
    const base = { itemRef: item.itemRef, learnerRef: item.learnerRef, ordinal: item.ordinal, itemVersion: item.itemVersion, phase: item.orchestrationPhase }
    if (!item.wholePaperChildRef || item.orchestrationPhase !== 'attempt_linked') return { ...base, result: { kind: 'not_confirmed' } }
    if (!child || child.learnerRef !== item.learnerRef) return { ...base, result: { kind: 'unavailable' } }
    const receipt = child.publicationReceipts.filter((value: any) => value.status === 'published' && value.revisionId && typeof value.evidenceRef === 'string' && value.evidenceRef && value.finalizedAt instanceof Date && !Number.isNaN(value.finalizedAt.getTime()))
    if (child.state !== 'confirmed' || receipt.length !== 1 || child.activeRevision < 1 || !Number.isSafeInteger(child.attemptVersion) || child.attemptVersion < 1) return { ...base, result: { kind: 'unavailable' } }
    const revision = child.revisions.find((value: any) => value.id === receipt[0].revisionId && value.revision === child.activeRevision)
    const questions = [...child.items].filter((value: any) => value.state === 'active').sort((a: any, b: any) => a.itemOrdinal - b.itemOrdinal)
    if (!revision || !Number.isSafeInteger(revision.totalEarnedPointsCenti) || revision.totalEarnedPointsCenti < 0 || !Number.isSafeInteger(revision.totalMaxPointsCenti) || revision.totalMaxPointsCenti < revision.totalEarnedPointsCenti || questions.length !== 3 || revision.itemCount !== 3) return { ...base, result: { kind: 'unavailable' } }
    const safe = questions.map((value: any) => ({ questionRef: value.questionRef, questionVersion: value.questionSnapshotVersion, contentHash: value.questionSnapshotHash, safeSnapshotRef: value.questionSnapshotRef, correct: value.answerIsCorrect }))
    if (new Set(safe.map(value => value.questionRef)).size !== 3 || safe.some(value => !QUESTION.test(value.questionRef) || !Number.isSafeInteger(value.questionVersion) || value.questionVersion < 1 || !HASH.test(value.contentHash) || !SNAPSHOT.test(value.safeSnapshotRef) || typeof value.correct !== 'boolean')) return { ...base, result: { kind: 'unavailable' } }
    if (!this.provesCommittedSubmission(evidenceByRef.get(receipt[0].evidenceRef), child, revision)) return { ...base, result: { kind: 'unavailable' } }
    return { ...base, result: { kind: 'finalized', wholePaperChildRef: child.attemptRef, attemptVersion: child.attemptVersion, receiptRef: receipt[0].receiptRef, evidenceRef: receipt[0].evidenceRef, confirmedAt: receipt[0].finalizedAt.toISOString(), score: { earnedPointsCenti: revision.totalEarnedPointsCenti, totalPointsCenti: revision.totalMaxPointsCenti }, questions: safe } }
  }

  private provesCommittedSubmission(record: any, child: any, revision: any): boolean {
    const learnerId = Number(String(child.learnerRef).slice('student:'.length))
    const result = record?.result
    return Number.isSafeInteger(record?.id) && Number.isSafeInteger(record?.learnerId) && record.learnerId === learnerId
      && record.behaviorType === 'paper_assessment_submitted'
      && record.sourceType === 'reviewed_whole_paper' && record.sourceRef === child.attemptRef
      && result && typeof result === 'object' && !Array.isArray(result)
      && result.status === 'completed' && result.stateVersion === child.attemptVersion
      && result.itemCount === revision.itemCount
      && result.totalEarnedPointsCenti === revision.totalEarnedPointsCenti
      && result.totalMaxPointsCenti === revision.totalMaxPointsCenti
  }

  private assertFixedItems(batch: any, items: any[]) {
    const childRefs = items.flatMap(item => item.wholePaperChildRef === null || item.wholePaperChildRef === undefined ? [] : [item.wholePaperChildRef])
    if (!Number.isSafeInteger(batch.stateVersion) || batch.stateVersion < 1 || !Number.isSafeInteger(batch.itemCount) || batch.itemCount < 2 || batch.itemCount > 60 || items.length !== batch.itemCount || new Set(items.map(item => item.itemRef)).size !== items.length || new Set(items.map(item => item.learnerRef)).size !== items.length || new Set(items.map(item => item.ordinal)).size !== items.length || new Set(childRefs).size !== childRefs.length || childRefs.some(ref => typeof ref !== 'string' || !CHILD.test(ref)) || items.some(item => !ITEM.test(item.itemRef) || !/^student:[1-9]\d*$/.test(item.learnerRef) || !Number.isSafeInteger(item.ordinal) || item.ordinal < 1 || item.ordinal > items.length || !Number.isSafeInteger(item.itemVersion) || item.itemVersion < 1)) this.invalid()
  }

  private assertInput(input: Parameters<PaperAssessmentBatchResultSnapshotSource['capture']>[0]) {
    if (!input || input.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(input.actor.actorId) || !BATCH.test(input.batchRef) || !Number.isSafeInteger(input.expectedScopeVersion) || input.expectedScopeVersion < 1) throw new LearningCoreError('invalid_command', '试卷批次结果快照输入无效')
  }
  private token(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private invalid(): never { throw new LearningCoreError('dependency_unavailable', '试卷批次结果快照关联不一致') }
}
