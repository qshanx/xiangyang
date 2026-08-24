import type { LearningCoreErrorCode } from '../../../public/v1/errors'

export class LearningAccessInvalidRequestError extends Error {
  readonly code = 'LEARNING_ACCESS_INVALID_REQUEST' as const

  constructor() {
    super('Learning access request is invalid')
    this.name = 'LearningAccessInvalidRequestError'
  }
}

export class LearningAccessUnavailableError extends Error {
  readonly code = 'LEARNING_ACCESS_UNAVAILABLE' as const

  constructor() {
    super('Learning access authorization is unavailable')
    this.name = 'LearningAccessUnavailableError'
  }
}

export type LearningRelationChangeErrorCode = Extract<
  LearningCoreErrorCode,
  'forbidden' | 'invalid_state' | 'idempotency_conflict'
>

export class LearningRelationChangeError extends Error {
  constructor(readonly code: LearningRelationChangeErrorCode) {
    super('Guardian relation change was not accepted')
    this.name = 'LearningRelationChangeError'
  }
}
