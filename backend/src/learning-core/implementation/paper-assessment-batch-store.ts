import type {
  PaperAssessmentBatchCreation,
  PaperAssessmentBatchItemAdvance,
  PaperAssessmentBatchState,
  PaperAssessmentBatchTeacherRef,
} from './paper-assessment-batch-state'

/** Module-private persistence seam for #93. It returns decoded aggregate state, never Prisma rows. */
export interface PaperAssessmentBatchStore {
  create(input: PaperAssessmentBatchCreation): Promise<PaperAssessmentBatchCreateResult>
  findScope(input: { batchRef: string, privacyOwnerRef: PaperAssessmentBatchTeacherRef }): Promise<PaperAssessmentBatchScope | undefined>
  find(input: { batchRef: string, privacyOwnerRef: PaperAssessmentBatchTeacherRef }): Promise<PaperAssessmentBatchState | undefined>
  advanceItem(input: {
    batchRef: string
    privacyOwnerRef: PaperAssessmentBatchTeacherRef
    itemRef: string
    advance: PaperAssessmentBatchItemAdvance
  }): Promise<PaperAssessmentBatchState>
}

/** Authorization-only owner scope; batch members and child refs never cross this read. */
export type PaperAssessmentBatchScope = {
  batchRef: string
  privacyOwnerRef: PaperAssessmentBatchTeacherRef
  classRef: `class:${number}`
  unitRef: `lesson:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  stateVersion: number
}

export type PaperAssessmentBatchCreateResult = {
  batch: PaperAssessmentBatchState
  replayed: boolean
}
