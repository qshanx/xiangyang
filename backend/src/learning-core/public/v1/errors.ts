export type LearningCoreErrorCode =
  | 'unauthenticated'
  | 'feature_disabled'
  | 'forbidden'
  | 'access_revoked'
  | 'invalid_command'
  | 'textbook_selection_required'
  | 'not_found'
  | 'source_version_changed'
  | 'source_preview_unavailable'
  | 'invalid_range'
  | 'unsupported_assessment_kind'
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
