import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  ChatCompletionError,
  type ChatCompletionErrorCode,
  type ChatCompletionPort,
  type ChatCompletionRequest,
  type ChatCompletionResult,
} from '../../ports/chat-completion.port'

type GatewayFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

export type HttpChatCompletionConfig = {
  baseUrl?: string
  accessSecret?: string
  timeoutMs?: number
}

const gatewayErrorCodes = new Set<ChatCompletionErrorCode>([
  'unauthorized',
  'model_not_available',
  'upstream_timeout',
  'upstream_rejected',
  'upstream_unavailable',
  'gateway_request_failed',
])

export class HttpChatCompletionAdapter implements ChatCompletionPort {
  constructor(
    private readonly config: HttpChatCompletionConfig,
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret) {
      throw new ChatCompletionError(
        'gateway_not_configured',
        'AI Gateway URL or access secret is not configured',
      )
    }

    let response: Response
    try {
      response = await this.fetcher(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessSecret}`,
        },
        body: JSON.stringify({
          model: request.modelAlias,
          messages: request.messages,
          max_tokens: request.maxTokens,
          temperature: request.temperature,
          top_p: request.topP ?? 1,
          stream: false,
        }),
        timeout: this.config.timeoutMs || 45000,
      })
    } catch (error: any) {
      if (error instanceof ChatCompletionError) throw error
      if (error?.name === 'AbortError' || /超时|timed?\s*out/i.test(String(error?.message || ''))) {
        throw new ChatCompletionError('upstream_timeout', 'AI Gateway request timed out')
      }
      throw new ChatCompletionError('gateway_request_failed', 'AI Gateway request failed')
    }

    const responseText = await response.text()
    let data: any = null
    try {
      data = responseText ? JSON.parse(responseText) : null
    } catch {}

    if (!response.ok) {
      const candidateCode = data?.error?.code as ChatCompletionErrorCode | undefined
      const code = candidateCode && gatewayErrorCodes.has(candidateCode)
        ? candidateCode
        : 'gateway_request_failed'
      throw new ChatCompletionError(
        code,
        data?.error?.message || 'AI Gateway request failed',
        response.status,
      )
    }

    const content = data?.choices?.[0]?.message?.content
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new ChatCompletionError(
        'invalid_gateway_response',
        'AI Gateway returned an invalid chat response',
        response.status,
      )
    }
    return { content }
  }
}
