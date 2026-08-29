import type {
  PaperAssessmentBatchCreation,
  PaperAssessmentBatchItemAdvance,
  PaperAssessmentBatchState,
  PaperAssessmentBatchTeacherRef,
} from './paper-assessment-batch-state'

/** Module-private persistence seam for #93. It returns decoded aggregate state, never Prisma rows. */
export interface PaperAssessmentBatchStore {
  create(input: PaperAssessmentBatchCreation): Promise<PaperAssessmentBatchCreateResult>
  find(input: { batchRef: string, privacyOwnerRef: PaperAssessmentBatchTeacherRef }): Promise<PaperAssessmentBatchState | undefined>
  advanceItem(input: {
    batchRef: string
    privacyOwnerRef: PaperAssessmentBatchTeacherRef
    itemRef: string
    advance: PaperAssessmentBatchItemAdvance
  }): Promise<PaperAssessmentBatchState>
}

export type PaperAssessmentBatchCreateResult = {
  batch: PaperAssessmentBatchState
  replayed: boolean
}
