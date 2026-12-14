import { AdapterRegistry } from '../ai-models/adapters/adapter-registry'
import { decrypt } from '../common/crypto.util'
import { type ProxyFetchOptions } from '../common/proxy-fetch'
import { LlmService, ModelCompletionError } from '../rag/llm.service'
import { ChatGatewayRouting } from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import { type ChatCompletionMessage, type ChatCompletionPort, type ChatCompletionRequest } from '../learning-core/ports/chat-completion.port'
import { WrongQuestionAnalysisUnavailableError, wrongQuestionRequestError } from './wrong-question-ai-errors'

type Request = {
  model: any
  messages: ChatCompletionMessage[]
  maxTokens: number
  temperature: number
  purpose: 'recognition' | 'guidance' | 'generation'
  /** Dispatch the supplied checked model instead of reloading it by ID in LlmService. */
  useModelSnapshot?: boolean
  coachCheck?: { expectedRouteRevision: string; coachCheckUntil: number }
  reasoning?: boolean
  streamTiming?: ChatCompletionRequest['streamTiming']
  signal?: AbortSignal
}

/** Owns one provider attempt. Never retries through a different adapter after dispatch. */
export class WrongQuestionAiRequest {
  constructor(
    private readonly adapterRegistry: AdapterRegistry,
    private readonly chatCompletion: ChatCompletionPort,
    private readonly gatewayRouting: ChatGatewayRouting,
    private readonly fetcher: (url: string, options?: ProxyFetchOptions) => Promise<Response>,
    private readonly llm?: Pick<LlmService, 'completeWithModelMessages'>,
  ) {}

  candidates(models: any[]): any[] {
    const seen = new Set<string>()
    return models.filter(model => {
      const alias = this.gatewayRouting.resolve(model)
      const key = alias ? `gateway:${alias}` : `model:${model.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, 2)
  }

  async complete(request: Request): Promise<string> {
    const { model, messages, maxTokens, temperature } = request
    const timeout = request.purpose === 'recognition' ? 45_000 : 90_000
    const lifetime = requestLifetime(request.signal, timeout)
    try {
      return await lifetime.run(async () => {
        const alias = this.gatewayRouting.resolve(model)
        const content = alias
          ? (await this.chatCompletion.complete({ modelAlias: alias, messages, maxTokens, temperature, topP: 1, signal: lifetime.signal })).content
          : request.purpose === 'guidance' && !request.useModelSnapshot && this.llm && Number.isInteger(model.id)
            ? await this.llm.completeWithModelMessages(model.id, messages, maxTokens, temperature, model.modelCode, lifetime.signal)
            : await this.completeWithCompatibilityAdapter(model, messages, maxTokens, temperature, timeout, lifetime.signal, request.reasoning)
        return content
      })
    } catch (error) {
      lifetime.signal.throwIfAborted()
      // Keep the existing safe legacy diagnostic fields, never provider bodies or URLs.
      if (error instanceof ModelCompletionError) {
        throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用，请稍后重试。', error.failure, error.upstreamStatus, error.responseFormat,
          { modelId: model.id, endpointKind: !model.apiEndpoint || /\/chat\/completions\/?$/.test(model.apiEndpoint) ? 'chat_completions' : 'other', ...(error.htmlCategory ? { htmlCategory: error.htmlCategory } : {}) })
      }
      throw wrongQuestionRequestError(error)
    } finally { lifetime.dispose() }
  }

  async *stream(request: Request): AsyncIterable<string> {
    const { model, messages, maxTokens, temperature } = request
    const recognition = request.purpose === 'recognition'
    // Explanation generation may exceed 12 seconds before producing visible text.
    // Keep it within the existing total budget instead of aborting a healthy stream early.
    const totalTimeoutMs = recognition ? 45_000 : 90_000
    const lifetime = requestLifetime(request.signal, totalTimeoutMs, recognition ? 15_000 : 0)
    let iterator: AsyncIterator<string> | undefined
    let contentSeen = false
    try {
      const alias = this.gatewayRouting.resolve(model)
      if (request.coachCheck && alias !== 'coach-deepseek') throw new WrongQuestionAnalysisUnavailableError('验收模型不可用')
      const source = alias ? this.gatewayStream(alias, request, lifetime.signal)
        : this.streamWithCompatibilityAdapter(model, messages, maxTokens, temperature, totalTimeoutMs, lifetime.signal, !recognition)
      iterator = source[Symbol.asyncIterator]()
      while (true) {
        const next = await lifetime.run(() => iterator!.next())
        if (next.done) break
        if (!next.value) continue
        contentSeen = true
        lifetime.contentReceived()
        yield next.value
      }
      if (!contentSeen) throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型返回为空）', 'empty_content')
    } catch (error) {
      lifetime.signal.throwIfAborted()
      throw wrongQuestionRequestError(error)
    } finally {
      lifetime.dispose()
      // Abort wakes the real adapter; do not wait forever for a broken iterator's return.
      void iterator?.return?.().catch(() => {})
    }
  }

  private async *gatewayStream(alias: string, request: Request, signal: AbortSignal): AsyncIterable<string> {
    for await (const event of this.chatCompletion.stream({ modelAlias: alias, messages: request.messages, maxTokens: request.maxTokens,
      temperature: request.temperature, topP: 1, signal,
      ...request.coachCheck,
      ...(request.purpose === 'guidance' && request.streamTiming ? { streamTiming: request.streamTiming } : {}),
    })) {
      signal.throwIfAborted()
      if (event.content) yield event.content
    }
  }

  private async completeWithCompatibilityAdapter(
    model: any,
    promptOrMessages: string | ChatCompletionMessage[],
    maxTokens = 2048,
    temperature = 0.7,
    timeoutMs = 90_000,
    signal?: AbortSignal,
    reasoning = false,
  ): Promise<string> {
    signal?.throwIfAborted()
    const apiKey = decrypt(model.encryptedApiKey)
    if (!apiKey || apiKey.length < 10 || apiKey.includes('placeholder')) {
      throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型未配置）', 'model_unconfigured')
    }
    const adapter = this.adapterRegistry.get(model.provider)
    const request = adapter.buildChatRequest(apiKey, {
      model: model.modelCode,
      messages: (typeof promptOrMessages === 'string'
        ? [{ role: 'user', content: promptOrMessages }]
        : promptOrMessages) as any,
      maxTokens,
      temperature,
      topP: 1,
    })
    if (reasoning && model.provider === 'deepseek' && request.body) {
      (request.body as Record<string, unknown>).thinking = { type: 'enabled' }
    }
    try {
      const response = await this.fetcher(String(model.apiEndpoint || request.url).replace(/\/+$/, ''), {
        method: request.method,
        headers: request.headers,
        body: request.body ? JSON.stringify(request.body) : undefined,
        timeout: timeoutMs,
        signal,
      })
      if (!response.ok) { await response.body?.cancel().catch(() => {}); throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（API错误）', 'upstream_http', response.status) }
      const content = adapter.parseChatResponse(await response.json())
      if (!content || !content.trim() || content === '（模型返回为空）') {
        throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型返回为空）', 'empty_content', response.status)
      }
      return content
    } catch (error) {
      signal?.throwIfAborted()
      throw error
    }
  }

  private async *streamWithCompatibilityAdapter(
    model: any,
    messages: ChatCompletionMessage[],
    maxTokens: number,
    temperature: number,
    totalTimeoutMs = 90_000,
    signal?: AbortSignal,
    requireCompletion = false,
  ): AsyncIterable<string> {
    const apiKey = decrypt(model.encryptedApiKey)
    if (!apiKey || apiKey.length < 10 || apiKey.includes('placeholder')) {
      throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型未配置）', 'model_unconfigured')
    }
    const adapter = this.adapterRegistry.get(model.provider)
    if (!adapter.supportsStreaming()) {
      throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型不支持流式识别）', 'invalid_response')
    }
    const request = adapter.buildStreamRequest(apiKey, { model: model.modelCode, messages: messages as any, maxTokens, temperature, topP: 1 })
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
    const cancelReader = () => { void reader?.cancel().catch(() => {}) }
    try {
      const response = await this.fetcher(String(model.apiEndpoint || request.url).replace(/\/+$/, ''), {
        method: request.method,
        headers: request.headers,
        body: request.body ? JSON.stringify(request.body) : undefined,
        timeout: totalTimeoutMs,
        signal,
        streamResponse: true,
      })
      if (!response.ok) { await response.body?.cancel().catch(() => {}); throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（API错误）', 'upstream_http', response.status) }
      if (!response.body) throw new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用（模型返回为空）', 'empty_content', response.status)
      reader = response.body.getReader()
      signal?.addEventListener('abort', cancelReader, { once: true })
      signal?.throwIfAborted()
      const decoder = new TextDecoder()
      let buffered = ''
      let done = false
      const consume = (line: string): string | null => {
        const chunk = adapter.parseStreamLine(line)
        if (!chunk) return null
        if (chunk.done) { done = true; return null }
        return chunk.content || null
      }
      while (!done) {
        const next = await reader.read()
        if (next.done) break
        buffered += decoder.decode(next.value, { stream: true })
        const lines = buffered.split(/\r?\n/)
        buffered = lines.pop() || ''
        for (const line of lines) {
          const content = consume(line)
          if (content) { yield content }
          if (done) break
        }
      }
      const tail = buffered + decoder.decode()
      if (!done && tail) {
        const content = consume(tail)
        if (content) { yield content }
      }
      if (requireCompletion && !done) throw new WrongQuestionAnalysisUnavailableError('回复连接提前结束，请重试', 'incomplete_stream')
    } catch (error) {
      signal?.throwIfAborted()
      throw error
    } finally {
      signal?.removeEventListener('abort', cancelReader)
      if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock() }
    }
  }


}

/** Covers connection and body consumption, with one cleanup path on every terminal state. */
function requestLifetime(parent: AbortSignal | undefined, timeout: number, firstContentTimeout = 0) {
  const controller = new AbortController()
  const cancel = () => controller.abort(parent?.reason)
  if (parent?.aborted) cancel()
  else parent?.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => controller.abort(new WrongQuestionAnalysisUnavailableError('AI 响应超时，请重试。', 'timeout')), timeout)
  let firstTimer = firstContentTimeout ? setTimeout(() => controller.abort(new WrongQuestionAnalysisUnavailableError('AI 首段答案响应超时，请重试。', 'first_content_timeout')), firstContentTimeout) : undefined
  return {
    signal: controller.signal,
    async run<T>(work: () => Promise<T>): Promise<T> {
      controller.signal.throwIfAborted()
      let onAbort: () => void = () => {}
      try {
        return await Promise.race([work(), new Promise<never>((_, reject) => {
          onAbort = () => reject(controller.signal.reason)
          if (controller.signal.aborted) onAbort()
          else controller.signal.addEventListener('abort', onAbort, { once: true })
        })])
      } finally { controller.signal.removeEventListener('abort', onAbort) }
    },
    contentReceived() { clearTimeout(firstTimer); firstTimer = undefined },
    dispose() {
      clearTimeout(timer); clearTimeout(firstTimer)
      parent?.removeEventListener('abort', cancel)
      controller.abort()
    },
  }
}
