export type LearningCoreErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid_command'
  | 'not_found'
  | 'invalid_state'
  | 'idempotency_conflict'
  | 'dependency_unavailable'

export class LearningCoreError extends Error {
  constructor(
    readonly code: LearningCoreErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'LearningCoreError'
  }
}
