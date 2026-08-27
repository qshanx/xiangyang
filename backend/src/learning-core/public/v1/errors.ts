export type LearningCoreErrorCode =
  | 'unauthenticated'
  | 'feature_disabled'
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
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'LearningCoreError'
  }
}
