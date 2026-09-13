import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  ChatCompletionError,
  type ChatCompletionErrorCode,
  type ChatCompletionPort,
  type ChatCompletionRequest,
  type ChatCompletionResult,
  type ChatCompletionStreamEvent,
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
  'upstream_stream_failed',
  'gateway_request_failed',
])
const FIRST_CONTENT_TIMEOUT_MS = 15_000

export class HttpChatCompletionAdapter implements ChatCompletionPort {
  constructor(
    private readonly config: HttpChatCompletionConfig,
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const response = await this.requestGateway(request, false)

    const responseText = await response.text()
    const data = this.parseJson(responseText)
    if (!response.ok) this.throwGatewayError(data, response.status)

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

  async *stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent> {
    const response = await this.requestGateway(request, true)
    if (!response.ok) {
      this.throwGatewayError(this.parseJson(await response.text()), response.status)
    }
    const reader = response.body?.getReader()
    if (!reader) {
      throw new ChatCompletionError('invalid_gateway_response', 'AI Gateway returned no response stream')
    }

    const decoder = new TextDecoder()
    let buffer = ''
    let receivedContent = false
    const firstContentDeadline = Date.now() + Math.min(this.streamTimeoutMs(), FIRST_CONTENT_TIMEOUT_MS)
    while (true) {
      let readResult: ReadableStreamReadResult<Uint8Array>
      try {
        const timeoutMs = receivedContent
          ? this.streamTimeoutMs()
          : firstContentDeadline - Date.now()
        if (timeoutMs <= 0) {
          void reader.cancel()
          throw new ChatCompletionError('upstream_timeout', 'AI Gateway stream did not return content')
        }
        readResult = await this.readStreamChunk(reader, timeoutMs)
      } catch (error: any) {
        if (error instanceof ChatCompletionError) throw error
        if (error?.name === 'AbortError' || /超时|timed?\s*out/i.test(String(error?.message || ''))) {
          throw new ChatCompletionError('upstream_timeout', 'AI Gateway stream timed out')
        }
        throw new ChatCompletionError('upstream_stream_failed', 'AI Gateway stream failed')
      }
      if (readResult.done) break
      buffer += decoder.decode(readResult.value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        const event = this.parseStreamLine(line)
        if (event === 'done') return
        if (event) {
          receivedContent = true
          yield event
        }
      }
    }
    if (buffer.trim()) {
      const event = this.parseStreamLine(buffer)
      if (event === 'done') return
      if (event) {
        receivedContent = true
        yield event
      }
    }
    throw new ChatCompletionError('upstream_stream_failed', 'AI Gateway stream ended unexpectedly')
  }

  private streamTimeoutMs(): number {
    return this.config.timeoutMs || 45000
  }

  private async readStreamChunk(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    timeoutMs: number,
  ): Promise<ReadableStreamReadResult<Uint8Array>> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const result = await Promise.race<ReadableStreamReadResult<Uint8Array> | null>([
        reader.read(),
        new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), timeoutMs) }),
      ])
      if (result !== null) return result
      void reader.cancel()
      throw new ChatCompletionError('upstream_timeout', 'AI Gateway stream timed out')
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  private async requestGateway(request: ChatCompletionRequest, stream: boolean): Promise<Response> {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret) {
      throw new ChatCompletionError(
        'gateway_not_configured',
        'AI Gateway URL or access secret is not configured',
      )
    }

    try {
      return await this.fetcher(`${baseUrl}/v1/chat/completions`, {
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
          stream,
        }),
        timeout: this.config.timeoutMs || 45000,
        streamResponse: stream,
        signal: request.signal,
        redirect: 'error',
      })
    } catch (error: any) {
      if (error instanceof ChatCompletionError) throw error
      if (error?.name === 'AbortError' || /超时|timed?\s*out/i.test(String(error?.message || ''))) {
        throw new ChatCompletionError('upstream_timeout', 'AI Gateway request timed out')
      }
      throw new ChatCompletionError('gateway_request_failed', 'AI Gateway request failed')
    }
  }

  private parseStreamLine(line: string): ChatCompletionStreamEvent | 'done' | null {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('event:')) return null
    if (!trimmed.startsWith('data:')) return null
    const payload = trimmed.slice('data:'.length).trim()
    if (payload === '[DONE]') return 'done'
    const data = this.parseJson(payload)
    if (!data) {
      throw new ChatCompletionError('invalid_gateway_response', 'AI Gateway returned an invalid stream event')
    }
    if (data.error) this.throwGatewayError(data, 502)
    const content = data?.choices?.[0]?.delta?.content
    return typeof content === 'string' && content.length > 0 ? { content } : null
  }

  private parseJson(value: string): any {
    try {
      return value ? JSON.parse(value) : null
    } catch {
      return null
    }
  }

  private throwGatewayError(data: any, status: number): never {
    const candidateCode = data?.error?.code as ChatCompletionErrorCode | undefined
    const code = candidateCode && gatewayErrorCodes.has(candidateCode)
      ? candidateCode
      : status === 401 || status === 403 ? 'unauthorized'
        : status === 429 ? 'upstream_unavailable'
          : status === 504 ? 'upstream_timeout'
            : status >= 500 ? 'upstream_unavailable' : 'upstream_rejected'
    throw new ChatCompletionError(
      code,
      `AI Gateway request failed (${code})`,
      status,
    )
  }
}
