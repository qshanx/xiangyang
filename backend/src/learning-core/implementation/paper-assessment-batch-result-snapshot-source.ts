/**
 * Private #93/#95 hand-off.  This shape never crosses public/v1: its opaque
 * evidence and snapshot refs are only proof inputs for the later projection.
 */
export type PaperAssessmentBatchResultSnapshotSource = {
  capture(input: {
    actor: { actorId: `teacher:${number}`, role: 'teacher' }
    batchRef: string
    expectedScopeVersion: number
  }): Promise<PaperAssessmentBatchResultSnapshot>
  validateSnapshotToken(input: {
    actor: { actorId: `teacher:${number}`, role: 'teacher' }
    batchRef: string
    expectedScopeVersion: number
    snapshotToken: string
  }): Promise<boolean>
}

export type PaperAssessmentBatchResultSnapshot = {
  batchRef: string
  scopeVersion: number
  snapshotToken: string
  items: Array<{
    itemRef: string
    learnerRef: `student:${number}`
    ordinal: number
    itemVersion: number
    phase: string
    result: { kind: 'not_confirmed' | 'unavailable' } | {
      kind: 'finalized'
      wholePaperChildRef: string
      attemptVersion: number
      receiptRef: string
      evidenceRef: string
      confirmedAt: string
      score: { earnedPointsCenti: number, totalPointsCenti: number }
      questions: Array<{
        questionRef: `question:${number}`
        questionVersion: number
        contentHash: string
        safeSnapshotRef: `question-snapshot:${number}:${number}`
        correct: boolean
      }>
    }
  }>
}
