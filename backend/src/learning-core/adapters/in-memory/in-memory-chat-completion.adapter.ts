import {
  ChatCompletionError,
  type ChatCompletionPort,
  type ChatCompletionRequest,
  type ChatCompletionResult,
  type ChatCompletionStreamEvent,
} from '../../ports/chat-completion.port'

type InMemoryResponse = string | ChatCompletionResult | ChatCompletionError

export class InMemoryChatCompletionAdapter implements ChatCompletionPort {
  readonly requests: ChatCompletionRequest[] = []

  constructor(private readonly responses: Readonly<Record<string, InMemoryResponse>>) {}

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const response = this.readResponse(request)
    return typeof response === 'string' ? { content: response } : structuredClone(response)
  }

  async *stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent> {
    const response = this.readResponse(request)
    if (typeof response === 'string') {
      yield { content: response }
      if (request.tools || request.expectedRouteRevision) yield { content: '', finishReason: 'stop' }
    } else {
      yield { content: response.content, ...(response.toolCalls ? { toolCallDeltas: response.toolCalls.map((call, index) => ({ ...call, index })) } : {}),
        finishReason: response.finishReason || (response.toolCalls?.length ? 'tool_calls' : 'stop'), routeRevision: response.routeRevision, model: response.model }
    }
  }

  private readResponse(request: ChatCompletionRequest): string | ChatCompletionResult {
    this.requests.push({
      ...request,
      messages: request.messages.map(message => ({ ...message })),
    })
    const response = this.responses[request.modelAlias]
    if (response instanceof ChatCompletionError) throw response
    if (typeof response !== 'string' && (!response || typeof response !== 'object' || typeof response.content !== 'string')) {
      throw new ChatCompletionError('model_not_available', 'Model alias is not available')
    }
    return response
  }
}
