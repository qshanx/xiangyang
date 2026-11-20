import { createHash } from 'node:crypto'
import { decrypt } from '../../common/crypto.util'
import { proxyFetch, type ProxyFetchOptions } from '../../common/proxy-fetch'
import { modelAgentFingerprint } from '../../learning-core/coach-agent/coach-agent-capability'
import { CoachToolCallCollector } from '../../learning-core/coach-agent/coach-agent-runner'
import { ChatCompletionError, type ChatCompletionPort, type ChatCompletionRequest, type ChatCompletionResult, type ChatCompletionStreamEvent, type ChatToolCallDelta } from '../../learning-core/ports/chat-completion.port'
import { AdapterRegistry } from './adapter-registry'

export const PHOTO_OFFICIAL_AGENT_FETCHER = Symbol('PHOTO_OFFICIAL_AGENT_FETCHER')
export type PhotoOfficialFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>
export type PhotoOfficialModel = {
  id: number; provider: string; modelCode: string; apiEndpoint?: string | null; encryptedApiKey: string
  capability?: string; isActive: number; fallbackModelId?: number | null; maxTokensLimit?: number | null
  temperature?: unknown; topP?: unknown; timeoutMs?: number | null; photoAgentCapability?: unknown
}
const POLICY = 'photo-official-stream-tools-v1:deepseek-thinking-disabled'
// Allow for per-token SSE envelopes while bounding the wire independently of model output.
const MAX_PHOTO_SSE_BYTES = 4 * 1024 * 1024
const ENDPOINTS: Record<string, string> = {
  deepseek: 'https://api.deepseek.com/v1/chat/completions',
  zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
}
const unavailable = () => new ChatCompletionError('agent_route_unavailable', '拍题模型的官方工具通道不可用，请管理员核验；可继续人工框选。')
const invalid = () => new ChatCompletionError('invalid_gateway_response', '拍题模型返回的工具协议不完整，请重试或人工框选。')

/** The checked destination is exactly the destination used by the port, including its request policy. */
export function photoOfficialRoute(model: PhotoOfficialModel) {
  const url = ENDPOINTS[model.provider]
  if (!Number.isSafeInteger(model.id) || model.id < 1 || model.isActive !== 1 || (model.capability ?? 'chat') !== 'chat'
    || !url || (model.apiEndpoint && model.apiEndpoint.replace(/\/+$/, '') !== url) || !model.modelCode?.trim()) throw unavailable()
  const modelAlias = `photo-official:${model.id}`
  const routeRevision = createHash('sha256').update(JSON.stringify([POLICY, url, model.id, modelAgentFingerprint(model)])).digest('hex')
  return { modelAlias, routeRevision, url }
}

/** Official photo-only transport. It never consults a gateway alias or performs provider/model fallback. */
export class PhotoOfficialChatCompletionPort implements ChatCompletionPort {
  private readonly model: PhotoOfficialModel
  readonly route: ReturnType<typeof photoOfficialRoute>
  constructor(model: PhotoOfficialModel, private readonly adapters: AdapterRegistry, private readonly fetcher: PhotoOfficialFetcher = proxyFetch, private readonly observe?: (phase: 'model_request_at' | 'model_headers_at' | 'model_first_chunk_at' | 'model_stream_end_at') => void) {
    this.model = { ...model }
    this.route = photoOfficialRoute(this.model)
  }

  private mark(phase: 'model_request_at' | 'model_headers_at' | 'model_first_chunk_at' | 'model_stream_end_at') { try { this.observe?.(phase) } catch { /* Diagnostics cannot change model execution. */ } }

  async complete(request: ChatCompletionRequest): Promise<ChatCompletionResult> {
    const collector = new CoachToolCallCollector()
    let content = '', model = '', finishReason: string | undefined
    for await (const event of this.stream(request)) {
      content += event.content
      if (event.model) model = event.model
      if (event.toolCallDeltas) collector.add(event.toolCallDeltas)
      if (event.finishReason) finishReason = event.finishReason
    }
    const toolCalls = collector.finish(finishReason)
    return { content, model, finishReason, routeRevision: this.route.routeRevision, ...(toolCalls.length ? { toolCalls } : {}) }
  }

  async *stream(request: ChatCompletionRequest): AsyncIterable<ChatCompletionStreamEvent> {
    request.signal?.throwIfAborted()
    if (request.modelAlias !== this.route.modelAlias || (request.expectedRouteRevision && request.expectedRouteRevision !== this.route.routeRevision)) throw unavailable()
    const apiKey = decrypt(this.model.encryptedApiKey)
    if (!apiKey || apiKey.length < 5 || apiKey.includes('placeholder') || apiKey.startsWith('encrypted:')) throw unavailable()
    const configuredLimit = this.model.maxTokensLimit && this.model.maxTokensLimit > 0 ? this.model.maxTokensLimit : 4096
    const built = this.adapters.get(this.model.provider).buildStreamRequest(apiKey, {
      model: this.model.modelCode, messages: [], maxTokens: Math.min(request.maxTokens, configuredLimit),
      temperature: request.temperature, topP: request.topP ?? 1, stream: true,
    })
    const body = { ...(built.body as Record<string, unknown>), model: this.model.modelCode, messages: request.messages, stream: true,
      ...(request.tools ? { tools: request.tools, tool_choice: request.toolChoice ?? 'auto', parallel_tool_calls: false } : {}),
      ...(this.model.provider === 'deepseek' ? { thinking: { type: 'disabled' } } : {}),
    }
    let response: Response
    try {
      this.mark('model_request_at')
      response = await this.fetcher(this.route.url, { method: 'POST', headers: built.headers, body: JSON.stringify(body),
        redirect: 'error', bypassProxy: true, streamResponse: true, signal: request.signal,
        timeout: Math.min(45_000, this.model.timeoutMs && this.model.timeoutMs > 0 ? this.model.timeoutMs : 45_000),
      })
    } catch {
      request.signal?.throwIfAborted()
      throw new ChatCompletionError('upstream_unavailable', '拍题模型连接未完成，请重试或人工框选。')
    }
    this.mark('model_headers_at')
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      throw new ChatCompletionError('upstream_rejected', '拍题模型暂时无法处理，请重试或人工框选。', response.status)
    }
    const reader = response.body?.getReader()
    if (!reader) throw invalid()
    const decoder = new TextDecoder()
    let buffer = '', model = '', finishReason: string | undefined, bytes = 0, ended = false
    const abort = () => { void reader.cancel().catch(() => {}) }
    request.signal?.addEventListener('abort', abort, { once: true })
    const parse = (line: string): ChatCompletionStreamEvent | 'done' | null => {
      if (!line.trim() || line.startsWith(':') || line.startsWith('event:')) return null
      if (!line.startsWith('data:')) throw invalid()
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') { if (!finishReason || !model) throw invalid(); ended = true; return 'done' }
      let value: any
      try { value = JSON.parse(payload) } catch { throw invalid() }
      if (value?.error || !Array.isArray(value?.choices) || value.choices.length > 1) throw invalid()
      if (value.model !== undefined) {
        if (typeof value.model !== 'string' || !value.model.trim() || (model && model !== value.model)) throw invalid()
        model = value.model
      }
      if (!value.choices.length) return null // Usage-only trailer; it cannot establish completion.
      const choice = value.choices[0], delta = choice?.delta
      if (choice.index !== undefined && choice.index !== 0) throw invalid()
      if (!delta || typeof delta !== 'object' || Array.isArray(delta)) throw invalid()
      const content = delta.content ?? ''
      if (typeof content !== 'string' || (delta.tool_calls !== undefined && !Array.isArray(delta.tool_calls))) throw invalid()
      const calls = delta.tool_calls as ChatToolCallDelta[] | undefined
      if ((content || calls?.length) && (!model || finishReason)) throw invalid()
      if (calls?.some(call => !call || typeof call !== 'object' || !Number.isSafeInteger(call.index)
        || (call.id !== undefined && typeof call.id !== 'string') || (call.type !== undefined && call.type !== 'function')
        || (call.function !== undefined && (!call.function || typeof call.function !== 'object'
          || (call.function.name !== undefined && typeof call.function.name !== 'string')
          || (call.function.arguments !== undefined && typeof call.function.arguments !== 'string'))))) throw invalid()
      if (choice.finish_reason != null) {
        if (finishReason || !['stop', 'tool_calls'].includes(choice.finish_reason)) throw invalid()
        finishReason = choice.finish_reason
      }
      return { content, ...(calls ? { toolCallDeltas: calls } : {}), ...(choice.finish_reason ? { finishReason } : {}),
        ...(model ? { model } : {}), routeRevision: this.route.routeRevision }
    }
    try {
      while (true) {
        request.signal?.throwIfAborted()
        const chunk = await reader.read()
        request.signal?.throwIfAborted()
        if (chunk.done) break
        if (!bytes && chunk.value.byteLength) this.mark('model_first_chunk_at')
        bytes += chunk.value.byteLength
        if (bytes > MAX_PHOTO_SSE_BYTES) throw invalid()
        buffer += decoder.decode(chunk.value, { stream: true })
        const lines = buffer.split('\n'); buffer = lines.pop() || ''
        for (const line of lines) {
          const event = parse(line.replace(/\r$/, ''))
          if (event === 'done') return
          if (event) yield event
        }
      }
      buffer += decoder.decode()
      if (buffer.trim()) {
        const event = parse(buffer.replace(/\r$/, ''))
        if (event === 'done') return
        if (event) yield event
      }
      if (!ended) throw invalid()
    } catch (error) {
      request.signal?.throwIfAborted()
      if (error instanceof ChatCompletionError) throw error
      throw new ChatCompletionError('upstream_stream_failed', '拍题模型回复中断，请重试或人工框选。')
    } finally {
      this.mark('model_stream_end_at')
      request.signal?.removeEventListener('abort', abort)
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
}
