import type {
  TeacherPaperBatchPermitClaimInput,
  TeacherPaperBatchPermitIssue,
  TeacherPaperBatchPermitState,
} from './teacher-paper-batch-permit-state'

/** LearningAccess-private durable permit seam; it never returns a credential after issuance. */
export interface TeacherPaperBatchPermitStore {
  issue(input: TeacherPaperBatchPermitIssue): Promise<{ permit: TeacherPaperBatchPermitState, replayed: boolean }>
  find(permitRef: string): Promise<TeacherPaperBatchPermitState | undefined>
  claim(input: TeacherPaperBatchPermitClaimInput): Promise<{ permit: TeacherPaperBatchPermitState, replayed: boolean }>
  consume(input: { permitRef: string, expectedVersion: number, batchRef: string, consumedAt: Date }): Promise<{ permit: TeacherPaperBatchPermitState, replayed: boolean }>
  recovery(permitRef: string): Promise<Pick<TeacherPaperBatchPermitState, 'permitRef' | 'actorRef' | 'activeRole' | 'classRef' | 'unitRef' | 'teachingScopeRef' | 'learnerRefs' | 'requestFingerprint' | 'businessKey' | 'stateVersion' | 'expiresAt'>>
  expire(input: { permitRef: string, expectedVersion: number, expiredAt: Date }): Promise<TeacherPaperBatchPermitState>
  revoke(input: { permitRef: string, expectedVersion: number }): Promise<TeacherPaperBatchPermitState>
}
