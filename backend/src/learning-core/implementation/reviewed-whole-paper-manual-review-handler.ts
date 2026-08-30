import { LearningCoreError } from '../public/v1/errors'
import {
  createReviewedWholePaperManualRevision,
  type ReviewedWholePaperManualOperation,
  type ReviewedWholePaperManualRevision,
} from './reviewed-whole-paper-manual-revision'
import type { ReviewedWholePaperManualRevisionAppendResult, ReviewedWholePaperManualRevisionStore } from './reviewed-whole-paper-manual-revision-store'
import type { ReviewedWholePaperTeacherActor } from './reviewed-whole-paper-handler'
import type { ReviewedWholePaperTeacherRef } from './reviewed-whole-paper-state'

export type ReviewedWholePaperManualReviewApplyInput = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  expectedSourceRevision: number
  expectedSourceAttemptVersion: number
  expectedInputHash: string
  operations: ReviewedWholePaperManualOperation[]
}

/** Private owner for immutable OCR-text split/merge/edit/remove/insert commands. */
export class ReviewedWholePaperManualReviewHandler {
  constructor(private readonly store: ReviewedWholePaperManualRevisionStore) {}

  async apply(input: ReviewedWholePaperManualReviewApplyInput): Promise<ReviewedWholePaperManualRevisionAppendResult> {
    const privacyOwnerRef = this.ownerOf(input.actor)
    const source = await this.store.readSource({
      attemptRef: input.attemptRef,
      privacyOwnerRef,
      sourceRevision: input.expectedSourceRevision,
      sourceAttemptVersion: input.expectedSourceAttemptVersion,
    })
    if (source.sourceRevision !== input.expectedSourceRevision
      || source.sourceAttemptVersion !== input.expectedSourceAttemptVersion
      || source.inputHash !== input.expectedInputHash) {
      throw new LearningCoreError('invalid_state', '整卷人工复核来源已变化，请重新读取')
    }
    const revision: ReviewedWholePaperManualRevision = createReviewedWholePaperManualRevision({ source, operations: input.operations })
    return this.store.append({ privacyOwnerRef, revision })
  }

  private ownerOf(actor: unknown): ReviewedWholePaperTeacherRef {
    if (!actor || typeof actor !== 'object' || (actor as { role?: unknown }).role !== 'teacher'
      || typeof (actor as { actorId?: unknown }).actorId !== 'string'
      || !/^teacher:[1-9]\d*$/.test((actor as { actorId: string }).actorId)) {
      throw new LearningCoreError('not_found', '整卷批改不存在')
    }
    return (actor as { actorId: ReviewedWholePaperTeacherRef }).actorId
  }
}
