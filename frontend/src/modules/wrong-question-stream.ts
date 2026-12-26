import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'
import { decodeCoachAgentUi, type CoachAgentUi } from './coach-agent-ui.ts'

export type StreamLatency = { traceId: string; stage: string; messageKind: string; outcome: 'success' | 'failed' | 'cancelled' | 'timeout'; prepareMs: number | null; headersMs: number | null; acceptedMs: number | null; firstContentMs: number | null; elapsedMs: number }

type Progress = { event: 'accepted'; value: any } | { event: 'delta'; value: { content: string; first?: string } } | { event: 'agent_ui'; value: { agentUi: CoachAgentUi; agentUiUpdates?: unknown } }
export class WrongQuestionStreamError extends Error {
  readonly kind: 'cancelled' | 'timeout' | 'protocol' | 'server'
  readonly status?: number
  readonly code?: string
  constructor(message: string, kind: WrongQuestionStreamError['kind'], status?: number, code?: string) {
    super(message)
    this.kind = kind
    this.status = status
    if (typeof code === 'string') this.code = code
    this.name = 'WrongQuestionStreamError'
  }
}

/** Transport lifecycle shared by the learning map and follow-up conversation.
 * prepare includes the existing optional image upload in the same client wait budget.
 * Only a done event returns a saved snapshot; progress never implies completion.
 */
export function createWrongQuestionStream(endpoint: string, transport: typeof fetch = globalThis.fetch, observe?: (metric: StreamLatency) => void, now = () => performance.now(), waiting = { timeout: 105_000, timeoutErrorMessage: '回复等待超时，内容已保留，请重试。' }) {
  let active: AbortController | undefined
  let disposed = false
  const cancel = () => active?.abort(new WrongQuestionStreamError('回复已中断，内容已保留。', 'cancelled'))
  const unsubscribe = subscribeSessionEpoch(cancel)

  async function run(prepare: (signal: AbortSignal) => Promise<unknown>, onProgress: (event: Progress) => void, traceId?: string) {
    if (disposed) throw new WrongQuestionStreamError('回复已中断，内容已保留。', 'cancelled')
    cancel()
    const started = now()
    const elapsed = () => Math.max(0, Math.round(now() - started))
    const metric: StreamLatency = { traceId: traceId || crypto.randomUUID(), stage: '', messageKind: 'other', outcome: 'failed', prepareMs: null, headersMs: null, acceptedMs: null, firstContentMs: null, elapsedMs: 0 }
    const controller = new AbortController(), epoch = captureSessionEpoch()
    active = controller
    const { signal } = controller
    const check = () => {
      if (!isSessionEpochCurrent(epoch)) controller.abort(new WrongQuestionStreamError('登录状态已变化，请重新进入。', 'cancelled'))
      signal.throwIfAborted()
    }
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
    let rejectAbort: (reason: unknown) => void = () => {}
    const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
    void aborted.catch(() => {})
    const onAbort = () => rejectAbort(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    const wait = <T>(work: Promise<T>): Promise<T> => Promise.race([work, aborted])
    const timeout = setTimeout(() => controller.abort(new WrongQuestionStreamError(waiting.timeoutErrorMessage, 'timeout')), waiting.timeout)
    try {
      check()
      const prepared = await wait(prepare(signal))
      const body = prepared && typeof prepared === 'object' ? { ...prepared, traceId: metric.traceId } : prepared
      const command = prepared as { stage?: string; message?: string } | null
      metric.prepareMs = elapsed(); metric.stage = command?.stage || ''
      const message = command?.message || ''
      metric.messageKind = /^(明白了|懂了|知道了|好的|好|我学会了|理解了)[。！!\s]*$/.test(message.trim()) ? 'acknowledgement' : /^我的选择[:：]/.test(message) ? 'card_answer' : message.trim().length <= 20 ? 'short_message' : 'long_message'
      check()
      const token = localStorage.getItem('xy-token') || localStorage.getItem('token') || sessionStorage.getItem('xy-token') || ''
      const response = await wait(transport(endpoint, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      }).then(response => {
        if (signal.aborted) void response.body?.cancel().catch(() => {})
        return response
      }))
      check()
      metric.headersMs = elapsed()
      reader = response.body?.getReader()
      if (!response.ok) {
        // Read error bodies through the same owned reader so cancellation also
        // releases a server that sends headers but never finishes its error body.
        let detail: any, text = ''
        const decoder = new TextDecoder()
        if (reader) {
          while (true) {
            const part = await wait(reader.read())
            check()
            text += decoder.decode(part.value, { stream: !part.done })
            if (part.done) break
          }
        }
        try { detail = JSON.parse(text) } catch { /* Keep the HTTP status for non-JSON errors. */ }
        throw new WrongQuestionStreamError(typeof detail?.message === 'string' ? detail.message : '回复请求未成功，请重试。', 'server', response.status)
      }
      if (!reader) throw new WrongQuestionStreamError('未收到回复', 'protocol')
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const part = await wait(reader.read())
        check()
        buffer += decoder.decode(part.value, { stream: !part.done })
        // Match CRLF as a frame boundary only after buffering: CR and LF may
        // arrive in different chunks. Splitting decoded chunks first loses it.
        let boundary: RegExpExecArray | null
        while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
          const frame = buffer.slice(0, boundary.index)
          buffer = buffer.slice(boundary.index + boundary[0].length)
          const lines = frame.split(/\r?\n/)
          const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim()
          const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n')
          if (!data || !['accepted', 'delta', 'agent_ui', 'done', 'error'].includes(event || '')) continue
          check()
          let value: any
          try { value = JSON.parse(data) } catch { throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol') }
          if (!value || typeof value !== 'object') throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol')
          if (event === 'error') throw new WrongQuestionStreamError(value.message || '回复暂未完成', 'server', value.status, value.code)
          if (event === 'done') { metric.outcome = 'success'; return value }
          if (event === 'agent_ui') {
            const agentUi = decodeCoachAgentUi(value.agentUi)
            if (!agentUi) throw new WrongQuestionStreamError('互动内容暂时无法读取，请同步记录后重试。', 'protocol')
            metric.firstContentMs ??= elapsed()
            onProgress({ event, value: { agentUi, ...(value.agentUiUpdates ? { agentUiUpdates: value.agentUiUpdates } : {}) } })
          }
          if (event === 'accepted') {
            if (!value.conversation || typeof value.conversation !== 'object') throw new WrongQuestionStreamError('学习记录不完整', 'protocol')
            metric.acceptedMs ??= elapsed()
            onProgress({ event, value })
          } else if (event === 'delta') {
            if (typeof value.content !== 'string') throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol')
            if (value.content) metric.firstContentMs ??= elapsed()
            onProgress({ event, value })
          }
          check()
        }
        if (part.done) throw new WrongQuestionStreamError('连接中断，已经收到的内容已保留。', 'protocol')
      }
    } catch (error) {
      metric.outcome = signal.aborted ? (signal.reason?.kind === 'timeout' ? 'timeout' : 'cancelled') : 'failed'
      throw error
    } finally {
      metric.elapsedMs = elapsed()
      if (isSessionEpochCurrent(epoch) && metric.stage) { try { observe?.(metric) } catch { /* Observability must not change chat results. */ } }
      clearTimeout(timeout)
      signal.removeEventListener('abort', onAbort)
      if (reader) {
        void reader.cancel().catch(() => {})
        reader.releaseLock()
      }
      controller.abort()
      if (active === controller) active = undefined
    }
  }

  function dispose() { disposed = true; cancel(); unsubscribe() }
  return { run, cancel, dispose }
}
