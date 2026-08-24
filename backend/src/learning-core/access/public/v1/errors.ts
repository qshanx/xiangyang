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
