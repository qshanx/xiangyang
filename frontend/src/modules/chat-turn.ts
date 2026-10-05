type TurnRequest = {
  headers: Readonly<Record<string, string>>
  signal: AbortSignal
}

export type ChatTurnResult = {
  content: string
  id?: unknown
  createdAt?: unknown
  sources?: unknown
  attachments?: unknown
  answerRef?: unknown
  goalSuggestion?: unknown
  debug?: unknown
}

export class ChatTurnTimeoutError extends Error {
  constructor() { super('回答请求已超时，请重试。') }
}

/** One user turn keeps its identity across streaming and recovery. */
export async function sendChatTurn(input: {
  requestId?: string
  signal: AbortSignal
  stream(request: TurnRequest): Promise<Pick<Response, 'ok' | 'status' | 'body'>>
  fallback?(request: TurnRequest): Promise<ChatTurnResult>
  onText(content: string): void
  onFallback(): void
}): Promise<ChatTurnResult> {
  const key = input.requestId || globalThis.crypto?.randomUUID?.()
    || `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const controller = new AbortController()
  const request = {
    headers: Object.freeze({ 'Idempotency-Key': key, 'X-Request-Id': key }),
    signal: controller.signal,
  }
  const abort = () => controller.abort(input.signal.reason)
  input.signal.addEventListener('abort', abort, { once: true })
  if (input.signal.aborted) abort()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(new ChatTurnTimeoutError()), ms)
  }
  let rejectAborted: () => void = () => {}
  const aborted = new Promise<never>((_, reject) => {
    rejectAborted = () => reject(controller.signal.reason)
    controller.signal.addEventListener('abort', rejectAborted, { once: true })
    if (controller.signal.aborted) rejectAborted()
  })
  const run = async () => {
    controller.signal.throwIfAborted()
    deadline(75000)
    try {
      const response = await input.stream(request)
      controller.signal.throwIfAborted()
      if (!response.ok || !response.body) throw new Error(`SSE unavailable: ${response.status}`)
      return await readTurnStream(response.body, controller.signal, input.onText)
    } catch (error) {
      controller.signal.throwIfAborted()
      if (!input.fallback) throw error
      deadline(60000)
      input.onFallback()
      const result = await input.fallback(request)
      controller.signal.throwIfAborted()
      return result
    }
  }
  try {
    return await Promise.race([aborted, run()])
  } finally {
    clearTimeout(timer)
    input.signal.removeEventListener('abort', abort)
    controller.signal.removeEventListener('abort', rejectAborted)
    controller.abort()
  }
}

async function readTurnStream(
  body: ReadableStream<Uint8Array>, signal: AbortSignal, onText: (content: string) => void,
): Promise<ChatTurnResult> {
  const reader = body.getReader()
  const cancel = () => { void reader.cancel().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  try {
    while (true) {
      signal.throwIfAborted()
      const chunk = await reader.read()
      signal.throwIfAborted()
      if (chunk.done) throw new Error('回答流结束，但未确认保存完成')
      buffer += decoder.decode(chunk.value, { stream: true })
      let separator: RegExpExecArray | null
      while ((separator = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, separator.index)
        buffer = buffer.slice(separator.index + separator[0].length)
        let event = 'message'
        const data: string[] = []
        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith('event:')) event = line.slice(6).trim()
          if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
        }
        if (!data.length) continue
        const payload = JSON.parse(data.join('\n'))
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('无效回答事件')
        if (event === 'error') throw new Error('回答流失败')
        if (event === 'done') return { ...payload, content }
        if (event === 'message' && typeof payload.t === 'string') {
          content += payload.t
          onText(content)
        }
      }
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}
