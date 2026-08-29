export type LearningCoreErrorCode =
  | 'unauthenticated'
  | 'feature_disabled'
  | 'forbidden'
  | 'access_revoked'
  | 'invalid_command'
  | 'not_found'
  | 'source_version_changed'
  | 'source_preview_unavailable'
  | 'invalid_range'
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
