export type ChatCompletionRole = 'system' | 'user' | 'assistant'

/** OpenAI-compatible content blocks. Image data is only used by configured multimodal model aliases. */
export type ChatCompletionContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type ChatCompletionMessage = {
  role: ChatCompletionRole
  content: string | ChatCompletionContentPart[]
}

export type ChatCompletionRequest = {
  signal?: AbortSignal
  modelAlias: string
  messages: ChatCompletionMessage[]
  maxTokens: number
  temperature: number
  topP?: number
}

export type ChatCompletionResult = {
  content: string
}

export type ChatCompletionStreamEvent = {
  content: string
}

export type ChatCompletionErrorCode =
  | 'gateway_not_configured'
  | 'unauthorized'
  | 'model_not_available'
  | 'upstream_timeout'
  | 'upstream_rejected'
  | 'upstream_unavailable'
  | 'upstream_stream_failed'
  | 'gateway_request_failed'
  | 'invalid_gateway_response'

export class ChatCompletionError extends Error {
  constructor(
    readonly code: ChatCompletionErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'ChatCompletionError'
  }
}

export interface ChatCompletionPort {
  complete(request: ChatCompletionRequest): Promise<ChatCompletionResult>
  stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent>
}

export const CHAT_COMPLETION_PORT = Symbol('CHAT_COMPLETION_PORT')
