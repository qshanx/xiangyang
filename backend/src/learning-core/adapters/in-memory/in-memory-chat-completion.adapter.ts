import {
  ChatCompletionError,
  type ChatCompletionPort,
  type ChatCompletionRequest,
  type ChatCompletionResult,
  type ChatCompletionStreamEvent,
} from '../../ports/chat-completion.port'

type InMemoryResponse = string | ChatCompletionError

export class InMemoryChatCompletionAdapter implements ChatCompletionPort {
  readonly requests: ChatCompletionRequest[] = []

  constructor(private readonly responses: Readonly<Record<string, InMemoryResponse>>) {}

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const response = this.readResponse(request)
    return { content: response }
  }

  async *stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent> {
    yield { content: this.readResponse(request) }
  }

  private readResponse(request: ChatCompletionRequest): string {
    this.requests.push({
      ...request,
      messages: request.messages.map(message => ({ ...message })),
    })
    const response = this.responses[request.modelAlias]
    if (response instanceof ChatCompletionError) throw response
    if (typeof response !== 'string') {
      throw new ChatCompletionError('model_not_available', 'Model alias is not available')
    }
    return response
  }
}
