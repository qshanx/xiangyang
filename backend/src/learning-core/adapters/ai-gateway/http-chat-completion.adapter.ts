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
  'route_revision_mismatch',
  'agent_route_unavailable',
])
const FIRST_CONTENT_TIMEOUT_MS = 15_000
const WRONG_QUESTION_GUIDANCE_TIMEOUT_MS = 90_000

export class HttpChatCompletionAdapter implements ChatCompletionPort {
  constructor(
    private readonly config: HttpChatCompletionConfig,
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async checkCoachCredit(remaining: 1 | 2) {
    const { baseUrl, accessSecret } = this.connection()
    const response = await this.fetcher(`${baseUrl}/v1/coach-presentation/preflight`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessSecret}` },
      body: JSON.stringify({ model: 'coach-deepseek', remaining }), redirect: 'error', timeout: 8000,
    })
    const proof = this.parseJson(await response.text())
    if (!response.ok || typeof proof?.routeRevision !== 'string' || !/^[a-f0-9]{64}$/.test(proof.routeRevision)
      || proof.reserveFen !== 212) throw new ChatCompletionError('model_not_available', 'Coach check not funded or verified')
    return { routeRevision: proof.routeRevision as string, reserveFen: proof.reserveFen as number }
  }

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const response = await this.requestGateway(request, false)

    const responseText = await response.text()
    const data = this.parseJson(responseText)
    if (!response.ok) this.throwGatewayError(data, response.status)

    const choice = data?.choices?.[0]
    const content = choice?.message?.content
    const toolCalls = choice?.message?.tool_calls
    const agent = this.isAgentRequest(request)
    if ((typeof content !== 'string' || content.trim().length === 0) && !(agent && Array.isArray(toolCalls) && toolCalls.length > 0)) {
      throw new ChatCompletionError(
        'invalid_gateway_response',
        'AI Gateway returned an invalid chat response',
        response.status,
      )
    }
    return { content: typeof content === 'string' ? content : '', ...(agent ? {
      ...(Array.isArray(toolCalls) ? { toolCalls } : {}), finishReason: choice?.finish_reason,
      routeRevision: response.headers.get('x-ai-route-revision') || undefined, model: data?.model,
    } : {}) }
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
    const agent = this.isAgentRequest(request)
    const routeRevision = response.headers.get('x-ai-route-revision') || undefined
    let buffer = ''
    let receivedContent = false
    const guidance = request.streamTiming === 'wrong-question-guidance'
    const streamTimeoutMs = guidance ? WRONG_QUESTION_GUIDANCE_TIMEOUT_MS : this.streamTimeoutMs()
    const firstContentTimeoutMs = guidance ? streamTimeoutMs : Math.min(streamTimeoutMs, FIRST_CONTENT_TIMEOUT_MS)
    const check = request.coachCheckUntil !== undefined
    let confirmedModel = false, stopped = false
    const parse = (line: string) => {
      const event = this.parseStreamLine(line, agent, check || request.observeUpstreamModel)
      if (!check || !event) return event
      if (event === 'done') {
        if (!confirmedModel || !stopped) throw new ChatCompletionError('invalid_gateway_response', 'Incomplete coach check')
        return event
      }
      if (event.upstreamModelInvalid || (event.model !== undefined && !['deepseek-flash', 'deepseek-v4-flash'].includes(event.model))
        || event.toolCallDeltas || (event.finishReason && event.finishReason !== 'stop') || (stopped && event.content)) {
        throw new ChatCompletionError('invalid_gateway_response', 'Unexpected coach check response')
      }
      confirmedModel ||= !!event.model
      stopped ||= event.finishReason === 'stop'
      return event
    }
    try {
      if (agent && routeRevision) yield { content: '', routeRevision }
      if (request.observeUpstreamModel) {
        const route = response.headers.get('x-ai-route-result')
        yield { content: '', upstreamRoute: route === 'primary' || route === 'fallback' ? route : 'unknown' }
      }
    while (true) {
      let readResult: ReadableStreamReadResult<Uint8Array>
      try {
        const timeoutMs = receivedContent ? streamTimeoutMs : firstContentTimeoutMs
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
        const event = parse(line)
        if (event === 'done') return
        if (event) {
          receivedContent ||= !!event.content || !!event.toolCallDeltas?.length
          yield event
        }
      }
    }
    if (buffer.trim()) {
      const event = parse(buffer)
      if (event === 'done') return
      if (event) {
        receivedContent ||= !!event.content || !!event.toolCallDeltas?.length
        yield event
      }
    }
    throw new ChatCompletionError('upstream_stream_failed', 'AI Gateway stream ended unexpectedly')
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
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

  private connection() {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret) {
      throw new ChatCompletionError(
        'gateway_not_configured',
        'AI Gateway URL or access secret is not configured',
      )
    }

    return { baseUrl, accessSecret }
  }

  private async requestGateway(request: ChatCompletionRequest, stream: boolean): Promise<Response> {
    const { baseUrl, accessSecret } = this.connection()
    const check = request.coachCheckUntil !== undefined
    if (check && (!stream || !request.expectedRouteRevision || request.modelAlias !== 'coach-deepseek'
      || !Number.isSafeInteger(request.coachCheckUntil) || request.coachCheckUntil! <= Date.now() || request.tools
      || request.toolChoice || !Number.isSafeInteger(request.maxTokens) || request.maxTokens < 1 || request.maxTokens > 2048)) {
      throw new ChatCompletionError('model_not_available', 'Invalid coach check')
    }
    const guidance = stream && request.streamTiming === 'wrong-question-guidance'
    try {
      const path = check ? 'coach-presentation/chat/completions' : 'chat/completions'
      const response = await this.fetcher(`${baseUrl}/v1/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessSecret}`,
          ...(check ? { 'X-Coach-Check-Until': String(request.coachCheckUntil) } : {}),
          ...(guidance ? { 'X-AI-Stream-Timing': 'wrong-question-guidance' } : {}),
          ...(request.expectedRouteRevision ? { 'X-AI-Expected-Route-Revision': request.expectedRouteRevision } : {}),
        },
        body: JSON.stringify({
          model: request.modelAlias,
          messages: request.messages,
          max_tokens: request.maxTokens,
          temperature: request.temperature,
          top_p: request.topP ?? 1,
          stream,
          ...(request.tools ? { tools: request.tools, parallel_tool_calls: false } : {}),
          ...(request.toolChoice ? { tool_choice: request.toolChoice } : {}),
        }),
        timeout: guidance ? WRONG_QUESTION_GUIDANCE_TIMEOUT_MS : this.streamTimeoutMs(),
        streamResponse: stream,
        timeoutUntilHeaders: stream,
        signal: request.signal,
        redirect: 'error',
      })
      if (response.ok && ((request.expectedRouteRevision && response.headers.get('x-ai-route-revision') !== request.expectedRouteRevision)
        || (check && response.headers.get('x-ai-route-result') !== 'primary'))) {
        await response.body?.cancel().catch(() => {})
        throw new ChatCompletionError('route_revision_mismatch', 'AI Gateway route changed; verify its capabilities again')
      }
      return response
    } catch (error: any) {
      if (error instanceof ChatCompletionError) throw error
      if (error?.name === 'AbortError' || /超时|timed?\s*out/i.test(String(error?.message || ''))) {
        throw new ChatCompletionError('upstream_timeout', 'AI Gateway request timed out')
      }
      throw new ChatCompletionError('gateway_request_failed', 'AI Gateway request failed')
    }
  }

  private isAgentRequest(request: ChatCompletionRequest): boolean {
    return !!request.tools?.length || !!request.expectedRouteRevision || request.messages.some(message => message.role === 'tool' || message.tool_calls?.length)
  }

  private parseStreamLine(line: string, agent = false, observeUpstreamModel = false): ChatCompletionStreamEvent | 'done' | null {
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
    const choice = data?.choices?.[0]
    const content = typeof choice?.delta?.content === 'string' ? choice.delta.content : ''
    const model = typeof data.model === 'string' ? data.model : undefined
    const upstreamModelInvalid = observeUpstreamModel && data.model !== undefined && data.model !== null
      && (model === undefined || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(model))
    if (!agent) {
      if (upstreamModelInvalid) return { content, upstreamModelInvalid: true }
      if (observeUpstreamModel && model !== undefined) return { content, model }
      return content ? { content } : null
    }
    const deltas = choice?.delta?.tool_calls
    if (deltas !== undefined && (!Array.isArray(deltas) || deltas.some((delta: any) => !Number.isSafeInteger(delta?.index)
      || (delta.id !== undefined && typeof delta.id !== 'string') || (delta.type !== undefined && delta.type !== 'function')
      || (delta.function?.name !== undefined && typeof delta.function.name !== 'string')
      || (delta.function?.arguments !== undefined && typeof delta.function.arguments !== 'string')))) {
      throw new ChatCompletionError('invalid_gateway_response', 'AI Gateway returned invalid tool fragments')
    }
    if (!content && !deltas?.length && !choice?.finish_reason && model === undefined && !upstreamModelInvalid) return null
    return { content, ...(deltas?.length ? { toolCallDeltas: deltas } : {}),
      ...(choice?.finish_reason ? { finishReason: choice.finish_reason } : {}), ...(model === undefined ? {} : { model }),
      ...(upstreamModelInvalid ? { upstreamModelInvalid: true } : {}) }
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
