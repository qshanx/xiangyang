import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

type Progress = { event: 'accepted'; value: any } | { event: 'delta'; value: { content: string } }
export class WrongQuestionStreamError extends Error {
  readonly kind: 'cancelled' | 'timeout' | 'protocol' | 'server'
  readonly status?: number
  constructor(message: string, kind: WrongQuestionStreamError['kind'], status?: number) {
    super(message)
    this.kind = kind
    this.status = status
    this.name = 'WrongQuestionStreamError'
  }
}

/** Transport lifecycle shared by the learning map and follow-up conversation.
 * prepare includes the existing optional image upload in the same 105-second budget.
 * Only a done event returns a saved snapshot; progress never implies completion.
 */
export function createWrongQuestionStream(endpoint: string, transport: typeof fetch = globalThis.fetch) {
  let active: AbortController | undefined
  let disposed = false
  const cancel = () => active?.abort(new WrongQuestionStreamError('回复已中断，内容已保留。', 'cancelled'))
  const unsubscribe = subscribeSessionEpoch(cancel)

  async function run(prepare: (signal: AbortSignal) => Promise<unknown>, onProgress: (event: Progress) => void) {
    if (disposed) throw new WrongQuestionStreamError('回复已中断，内容已保留。', 'cancelled')
    cancel()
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
    const timeout = setTimeout(() => controller.abort(new WrongQuestionStreamError('回复等待超时，内容已保留，请重试。', 'timeout')), 105_000)
    try {
      check()
      const body = await wait(prepare(signal))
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
          if (!data || !['accepted', 'delta', 'done', 'error'].includes(event || '')) continue
          check()
          let value: any
          try { value = JSON.parse(data) } catch { throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol') }
          if (!value || typeof value !== 'object') throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol')
          if (event === 'error') throw new WrongQuestionStreamError(value.message || '回复暂未完成', 'server', value.status)
          if (event === 'done') return value
          if (event === 'accepted') {
            if (!value.conversation || typeof value.conversation !== 'object') throw new WrongQuestionStreamError('学习记录不完整', 'protocol')
            onProgress({ event, value })
          } else if (event === 'delta') {
            if (typeof value.content !== 'string') throw new WrongQuestionStreamError('回复格式不完整，请同步记录后重试。', 'protocol')
            onProgress({ event, value })
          }
          check()
        }
        if (part.done) throw new WrongQuestionStreamError('连接中断，已经收到的内容已保留。', 'protocol')
      }
    } finally {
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
