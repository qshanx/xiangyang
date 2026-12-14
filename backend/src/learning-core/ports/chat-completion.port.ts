export type ChatCompletionRole = 'system' | 'user' | 'assistant' | 'tool'

export type ChatToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } }
export type ChatToolDefinition = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } }
export type ChatToolCallDelta = { index: number; id?: string; type?: 'function'; function?: { name?: string; arguments?: string } }

/** OpenAI-compatible content blocks. Image data is only used by configured multimodal model aliases. */
export type ChatCompletionContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type ChatCompletionMessage = {
  role: ChatCompletionRole
  content: string | ChatCompletionContentPart[]
  tool_calls?: ChatToolCall[]
  tool_call_id?: string
}

export type ChatCompletionRequest = {
  signal?: AbortSignal
  modelAlias: string
  messages: ChatCompletionMessage[]
  maxTokens: number
  temperature: number
  topP?: number
  /** Internal timing policy for a stream with the wrong-question teaching deadline. */
  streamTiming?: 'wrong-question-guidance'
  observeUpstreamModel?: boolean
  tools?: ChatToolDefinition[]
  toolChoice?: 'auto' | 'none' | 'required'
  /** Opaque gateway route revision verified by the administrator; never a provider URL. */
  expectedRouteRevision?: string
  /** Only for an already reserved synthetic presentation check. Fails closed on older gateways. */
  coachCheckUntil?: number
}

export type ChatCompletionResult = {
  content: string
  toolCalls?: ChatToolCall[]
  finishReason?: string
  routeRevision?: string
  model?: string
}

export type ChatCompletionStreamEvent = {
  content: string
  upstreamRoute?: 'primary' | 'fallback' | 'unknown'
  upstreamModelInvalid?: true
  toolCallDeltas?: ChatToolCallDelta[]
  finishReason?: string
  routeRevision?: string
  model?: string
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
  | 'route_revision_mismatch'
  | 'agent_route_unavailable'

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
  checkCoachCredit?(remaining: 1 | 2): Promise<{ routeRevision: string; reserveFen: number }>
  complete(request: ChatCompletionRequest): Promise<ChatCompletionResult>
  stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent>
}

export const CHAT_COMPLETION_PORT = Symbol('CHAT_COMPLETION_PORT')
