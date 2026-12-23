import { decodeCoachAgentUi, type CoachAgentUi } from './coach-agent-ui.ts'
import { subscribeSessionEpoch } from './auth-session.ts'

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
  pdfReadPage?: number
  goalSuggestion?: unknown
  debug?: unknown
  agentUi?: CoachAgentUi
  agentUiUpdates?: unknown
}

export class ChatTurnTimeoutError extends Error {
  constructor() { super('回答请求已超时，请重试。') }
}

export class ChatTurnConflictError extends Error {}
export class ChatTurnMaterialError extends Error {}
export class ChatTurnRoundLimitError extends Error {}

class ChatTurnTransportError extends Error {}

const STREAM_FIRST_CONTENT_TIMEOUT_MS = 30_000
const STREAM_IDLE_CONTENT_TIMEOUT_MS = 45_000
const STREAM_RECONNECT_WAIT_MS = 60_000

function waitForNetwork(signal: AbortSignal) {
  if (typeof window === 'undefined' || navigator.onLine) return
  return new Promise<void>(resolve => {
    const ready = () => {
      if (!navigator.onLine && !signal.aborted) return
      window.removeEventListener('online', ready)
      window.removeEventListener('pageshow', ready)
      document.removeEventListener('visibilitychange', ready)
      signal.removeEventListener('abort', ready)
      resolve()
    }
    window.addEventListener('online', ready)
    window.addEventListener('pageshow', ready)
    document.addEventListener('visibilitychange', ready)
    signal.addEventListener('abort', ready, { once: true })
    if (navigator.onLine || signal.aborted) ready()
  })
}

// An ordinary turn may outlive its SPA page, never the authenticated student.
// Retain just the live transport and completion signal. History owns the text.
const ordinaryReplies = new Map<number, { stop(): void; finished: Promise<void> }>()

export function pendingOrdinaryReply(sessionId: number) {
  return ordinaryReplies.get(sessionId)
}

export function startOrdinaryReply(sessionId: number) {
  const transport = new AbortController()
  let finish!: () => void
  const finished = new Promise<void>(resolve => { finish = resolve })
  const reply = { stop: () => transport.abort(), finished }
  ordinaryReplies.get(sessionId)?.stop()
  ordinaryReplies.set(sessionId, reply)
  const unsubscribe = subscribeSessionEpoch(reply.stop)
  function release() {
    unsubscribe()
    if (ordinaryReplies.get(sessionId) === reply) ordinaryReplies.delete(sessionId)
    finish()
  }
  transport.signal.addEventListener('abort', release, { once: true })
  return { signal: transport.signal, stop: reply.stop, release }
}

/** One user turn keeps its identity across streaming and recovery. */
export async function sendChatTurn(input: {
  requestId?: string
  signal: AbortSignal
  stream(request: TurnRequest): Promise<Pick<Response, 'ok' | 'status' | 'body'>>
  reconnect?: boolean
  /** Retrieval or OCR may precede the first token. Stop and the normal idle deadline still apply. */
  onProgress?: (stage: 'material' | 'coach') => void
  readingMaterial?: 'pdf' | 'textbook'
  fallback?(request: TurnRequest): Promise<ChatTurnResult>
  onText(content: string): void
  onAgentUi?(value: CoachAgentUi, updates?: unknown): void
  onFallback(): void
}): Promise<ChatTurnResult> {
  const key = input.requestId || globalThis.crypto?.randomUUID?.()
    || `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const controller = new AbortController()
  // A client-side stall cancels one transport. Server errors and Stop are terminal.
  const initial = input.reconnect ? new AbortController() : controller
  if (initial !== controller) controller.signal.addEventListener('abort', () => initial.abort(controller.signal.reason))
  const request = {
    headers: Object.freeze({ 'Idempotency-Key': key, 'X-Request-Id': key }),
    signal: initial.signal,
  }
  const abort = () => controller.abort(input.signal.reason)
  input.signal.addEventListener('abort', abort, { once: true })
  if (input.signal.aborted) abort()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = (ms: number, reason: Error = new ChatTurnTimeoutError()) => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(reason), ms)
  }
  let rejectAborted: () => void = () => {}
  const aborted = new Promise<never>((_, reject) => {
    rejectAborted = () => reject(controller.signal.reason)
    controller.signal.addEventListener('abort', rejectAborted, { once: true })
    if (controller.signal.aborted) rejectAborted()
  })
  let streamTimeout: ReturnType<typeof setTimeout> | undefined
  const clearStreamTimeout = () => {
    if (streamTimeout) clearTimeout(streamTimeout)
    streamTimeout = undefined
  }
  const armStreamTimeout = (ms: number, connection: AbortController) => {
    clearStreamTimeout()
    streamTimeout = setTimeout(() => {
      clearStreamTimeout()
      connection.abort(new ChatTurnTimeoutError())
    }, ms)
  }
  const openStream = async (onText: (text: string) => void, deadlineOwner: AbortController) => {
    controller.signal.throwIfAborted()
    const signal = initial.signal.aborted ? controller.signal : initial.signal
    signal.throwIfAborted()
    const first = input.readingMaterial === 'pdf' ? 240_000
      : input.readingMaterial === 'textbook' ? 90_000 : STREAM_FIRST_CONTENT_TIMEOUT_MS
    armStreamTimeout(first, deadlineOwner)
    let response: Awaited<ReturnType<typeof input.stream>>
    try {
      response = await input.stream(signal === request.signal ? request : { ...request, signal })
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof TypeError) throw new ChatTurnTransportError('回答连接中断')
      throw error
    }
    if (signal.aborted) {
      void response.body?.cancel().catch(() => undefined)
      signal.throwIfAborted()
    }
    if (!response.ok || !response.body) throw new Error(`SSE unavailable: ${response.status}`)
    return readTurnStream(
      response.body,
      signal,
      onText,
      input.onAgentUi,
      () => armStreamTimeout(STREAM_IDLE_CONTENT_TIMEOUT_MS, deadlineOwner),
      input.onProgress,
    )
  }
  const run = async () => {
    let displayed = ''
    const showText = (text: string) => {
      displayed = text
      input.onText(text)
    }
    try {
      if (!input.reconnect) return await openStream(showText, controller)
      const stalled = new Promise<never>((_, reject) => {
        initial.signal.addEventListener('abort', () => reject(initial.signal.reason), { once: true })
      })
      return await Promise.race([openStream(showText, initial), stalled])
    } catch (error) {
      controller.signal.throwIfAborted()
      if (input.reconnect && (error instanceof ChatTurnTransportError || initial.signal.aborted)) {
        // The existing server owner replays the completed turn or resumes it with
        // this same key. Do not erase visible text while its prefix is replayed.
        clearStreamTimeout()
        input.onFallback()
        deadline(STREAM_RECONNECT_WAIT_MS, error instanceof Error ? error : new ChatTurnTimeoutError())
        await waitForNetwork(controller.signal)
        clearTimeout(timer)
        const recovered = await openStream(text => {
          if (text.length > displayed.length && text.startsWith(displayed)) showText(text)
        }, controller)
        if (!recovered.content.startsWith(displayed)) throw new Error('恢复的回答与已显示的内容不一致')
        return recovered
      }
      if (!input.fallback) throw error
      clearStreamTimeout()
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
    clearStreamTimeout()
    input.signal.removeEventListener('abort', abort)
    controller.signal.removeEventListener('abort', rejectAborted)
    controller.abort()
  }
}

async function readTurnStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onText: (content: string) => void,
  onAgentUi?: (value: CoachAgentUi, updates?: unknown) => void,
  onContentReceived?: () => void,
  onProgress?: (stage: 'material' | 'coach') => void,
): Promise<ChatTurnResult> {
  const reader = body.getReader()
  const cancel = () => { void reader.cancel().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  const decoder = new TextDecoder()
  let buffer = ''
  let content = ''
  let agentUi: CoachAgentUi | undefined
  try {
    while (true) {
      signal.throwIfAborted()
      const chunk = await reader.read().catch(() => {
        signal.throwIfAborted()
        throw new ChatTurnTransportError('回答连接中断')
      })
      signal.throwIfAborted()
      if (chunk.done) throw new ChatTurnTransportError('回答流结束，但未确认保存完成')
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
        if (event === 'error') {
          if (payload.reason === 'upstream_timeout') throw new ChatTurnTimeoutError()
          if (payload.errorCode === 'idempotency_conflict') throw new ChatTurnConflictError('原回复需要同步')
          if (payload.errorCode === 'dependency_unavailable' && payload.message === '本次处理已达轮数上限，请继续提问。') {
            throw new ChatTurnRoundLimitError(payload.message)
          }
          if (payload.errorCode === 'source_preview_unavailable' && typeof payload.message === 'string') {
            throw new ChatTurnMaterialError(payload.message.slice(0, 240))
          }
          throw new Error('回答流失败')
        }
        if (event === 'progress') {
          if (payload.stage === 'material' || payload.stage === 'coach') onProgress?.(payload.stage)
          continue
        }
        if (event === 'agent_ui') {
          const decoded = decodeCoachAgentUi(payload.agentUi)
          if (!decoded) throw new Error('互动内容暂时无法读取，请同步记录后重试')
          if (decoded.presentations.length && JSON.stringify(decoded) !== JSON.stringify(agentUi)) onContentReceived?.()
          agentUi = decoded
          onAgentUi?.(decoded, payload.agentUiUpdates)
        }
        if (event === 'done') {
          const decoded = payload.agentUi === undefined ? agentUi : decodeCoachAgentUi(payload.agentUi)
          if (payload.agentUi !== undefined && !decoded) throw new Error('互动内容暂时无法读取，请同步记录后重试')
          return { ...payload, content: typeof payload.content === 'string' ? payload.content : content, ...(decoded ? { agentUi: decoded } : {}) }
        }
        if (event === 'message' && typeof payload.t === 'string') {
          content += payload.t
          onText(content)
          if (payload.t.length > 0) onContentReceived?.()
        }
      }
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}
