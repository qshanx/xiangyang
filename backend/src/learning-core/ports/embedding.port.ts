export type EmbeddingTextType = 'query' | 'document'

export type EmbeddingRequest = {
  modelAlias: string
  texts: string[]
  dimension: number
  textType: EmbeddingTextType
}

export type EmbeddingErrorCode =
  | 'gateway_not_configured'
  | 'unauthorized'
  | 'model_not_available'
  | 'upstream_timeout'
  | 'upstream_rejected'
  | 'upstream_unavailable'
  | 'gateway_request_failed'
  | 'invalid_gateway_response'

export class EmbeddingError extends Error {
  constructor(
    readonly code: EmbeddingErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'EmbeddingError'
  }
}

export interface EmbeddingPort {
  embed(request: EmbeddingRequest): Promise<number[][]>
}

export const EMBEDDING_PORT = Symbol('EMBEDDING_PORT')
