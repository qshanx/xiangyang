import { createHash } from 'node:crypto'
import { COACH_INDEPENDENT_QUESTION, COACH_SCENE_TOOL, verifiedResultName, verifiedResultTool, type VerifiedResult } from './coach-agent-tools'
import type { ChatCompletionMessage, ChatCompletionPort, ChatCompletionRequest, ChatToolCall, ChatToolCallDelta } from '../ports/chat-completion.port'
import type { CoachUiPresentation } from '../public/v1/coach-agent-ui'

export type CoachAgentTool = { name: string; description: string; parameters: Record<string, unknown>; decode(value: unknown): unknown | null; validate?(value: unknown): unknown | null }
export type CoachAgentExecution = {
  runId: string; callId: string; name: string; input: unknown; inputFingerprint: string
  /** Save with the receipt so cancellation before completed cannot lose the matching call. */
  call: ChatToolCall; assistantMessage: ChatCompletionMessage; transcript: ChatCompletionMessage[]
  afterTextOffset: number; signal: AbortSignal
}
export type CoachAgentToolResult = { output: unknown; presentation?: CoachUiPresentation; waiting?: boolean }
export type CoachAgentEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_status'; callId: string; name: string; status: 'executing' | 'completed' }
  | { type: 'ui'; presentation: CoachUiPresentation }
  | { type: 'completed'; messages: ChatCompletionMessage[]; waiting: boolean; content: string }
export type CoachAgentRun = {
  runId: string; modelAlias: string; routeRevision: string; actualModel: string; messages: ChatCompletionMessage[]
  tools: CoachAgentTool[]; maxTokens: number; signal?: AbortSignal
  initialContent?: string
  /** Let the ordinary coach deliver a standalone exercise as plain text. */
  independentQuestion?: boolean
  /** Only checked, request-local results. Re-evaluate after a material lookup. */
  verifiedResults?(): ReadonlyArray<VerifiedResult>
  /** Only supply the interactive variant while the current route still permits it. */
  sceneSystem?(): string | undefined
  /** Ordinary coaching permits a healthy stream to run beyond the tool budget. */
  allowLongStreaming?: boolean
  streamTiming?: ChatCompletionRequest['streamTiming']
  assertActive?(signal: AbortSignal): Promise<void>
  execute(input: CoachAgentExecution): Promise<CoachAgentToolResult>
}
export const COACH_AGENT_LIMITS = { rounds: 4, calls: 8, milliseconds: 90_000, argumentChars: 32_000, outputChars: 48_000, textChars: 32_000 } as const

export class CoachAgentError extends Error {
  constructor(readonly code: 'invalid_response' | 'budget_exceeded' | 'empty_response', message: string) { super(message); this.name = 'CoachAgentError' }
}

/** Assembles transport fragments; never executes JSON before a complete tool_calls finish. */
export class CoachToolCallCollector {
  private readonly calls = new Map<number, ChatToolCall>()
  add(deltas: ChatToolCallDelta[]) {
    for (const delta of deltas) {
      if (!Number.isSafeInteger(delta.index) || delta.index < 0 || delta.index >= COACH_AGENT_LIMITS.calls) throw invalid()
      const call = this.calls.get(delta.index) || { id: '', type: 'function' as const, function: { name: '', arguments: '' } }
      if (delta.type && delta.type !== 'function') throw invalid()
      if (delta.id) { if (call.id && call.id !== delta.id) throw invalid(); call.id = delta.id }
      if (delta.function?.name) call.function.name += delta.function.name
      if (delta.function?.arguments) call.function.arguments += delta.function.arguments
      if (call.function.arguments.length > COACH_AGENT_LIMITS.argumentChars || call.function.name.length > 100 || call.id.length > 200) throw invalid()
      this.calls.set(delta.index, call)
    }
  }
  get firstName() { return this.calls.get(0)?.function.name || '' }
  finish(reason: string | undefined): ChatToolCall[] {
    const entries = [...this.calls].sort(([a], [b]) => a - b)
    if (entries.length && reason !== 'tool_calls') throw invalid()
    if (!entries.length && reason === 'tool_calls') throw invalid()
    const calls = entries.map(([index, call], expected) => {
      if (index !== expected || !call.id || !/^[A-Za-z0-9_-]+$/.test(call.function.name) || !call.function.arguments) throw invalid()
      return call
    })
    if (new Set(calls.map(call => call.id)).size !== calls.length) throw invalid()
    return calls
  }
}
function invalid() { return new CoachAgentError('invalid_response', 'AI 工具回复不完整，请重试。') }
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`).join(',')}}`
  return JSON.stringify(value)
}
export function coachToolFingerprint(name: string, input: unknown): string { return createHash('sha256').update(`${name}\n${stable(input)}`).digest('hex') }
async function bounded<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted()
  let abort: () => void = () => {}
  try { return await Promise.race([work, new Promise<never>((_, reject) => { abort = () => reject(signal.reason); signal.addEventListener('abort', abort, { once: true }); if (signal.aborted) abort() })]) }
  finally { signal.removeEventListener('abort', abort) }
}

/** Request-local loop. The caller owns authorization, fencing, atomic receipts and replay. */
export class CoachAgentRunner {
  constructor(private readonly port: ChatCompletionPort) {}
  async *run(input: CoachAgentRun): AsyncIterable<CoachAgentEvent> {
    if (!input.routeRevision || !input.actualModel || input.tools.some(tool => tool.name === verifiedResultName || tool.name === COACH_SCENE_TOOL.name || tool.name === COACH_INDEPENDENT_QUESTION.name) || new Set(input.tools.map(tool => tool.name)).size !== input.tools.length) throw invalid()
    const controller = new AbortController()
    const cancel = () => controller.abort(input.signal?.reason)
    input.signal?.addEventListener('abort', cancel, { once: true })
    if (input.signal?.aborted) cancel()
    const timer = input.allowLongStreaming ? undefined : setTimeout(() => controller.abort(new CoachAgentError('budget_exceeded', '本次回答已到时间上限，请继续提问。')), COACH_AGENT_LIMITS.milliseconds)
    const signal = controller.signal, messages = structuredClone(input.messages), transcript: ChatCompletionMessage[] = []
    let content = input.initialContent || '', callsUsed = 0, presentations = 0
    let continuedText = false
    const boundedTool = async <T>(work: Promise<T>) => {
      const deadline = input.allowLongStreaming ? setTimeout(() => controller.abort(new CoachAgentError('budget_exceeded', '本次工具处理已到时间上限，请继续提问。')), COACH_AGENT_LIMITS.milliseconds) : undefined
      try { return await bounded(work, signal) } finally { if (deadline) clearTimeout(deadline) }
    }
    const active = async () => { signal.throwIfAborted(); if (input.assertActive) await boundedTool(input.assertActive(signal)); signal.throwIfAborted() }
    try {
      for (let round = 0; round < COACH_AGENT_LIMITS.rounds; round++) {
        await active()
        const collector = new CoachToolCallCollector()
        let turnText = '', pendingText = '', finishReason: string | undefined, modelVerified = false
        const sceneSystem = !continuedText && !presentations && !input.initialContent ? input.sceneSystem?.() : undefined
        const first = messages[0]
        if (sceneSystem && (first?.role !== 'system' || typeof first.content !== 'string')) throw invalid()
        const standalone = !presentations && !content.trim() && !continuedText
        const canAssign = input.independentQuestion && standalone
        const resultTool = standalone && input.verifiedResults ? verifiedResultTool(input.verifiedResults()) : undefined
        const tools = [...input.tools, ...(canAssign ? [COACH_INDEPENDENT_QUESTION] : []),
          ...(resultTool ? [resultTool] : []), ...(sceneSystem ? [COACH_SCENE_TOOL] : [])]
        const prompt = sceneSystem ? [{ ...first, content: COACH_SCENE_TOOL.instruction + '\n\n' + sceneSystem }, ...messages.slice(1)] : messages
        const iterator = this.port.stream({ modelAlias: input.modelAlias, expectedRouteRevision: input.routeRevision,
          messages: prompt, maxTokens: input.maxTokens, temperature: 0.3, signal,
          ...(input.streamTiming ? { streamTiming: input.streamTiming } : {}),
          ...(tools.length ? { tools: tools.map(tool => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } })), toolChoice: continuedText ? 'none' : 'auto' } : {}),
        })[Symbol.asyncIterator]()
        try {
          while (true) {
            const next = await bounded(iterator.next(), signal)
            if (next.done) break
            const event = next.value
            if (event.model) { if (event.model !== input.actualModel) throw invalid(); modelVerified = true }
            if ((event.content || event.toolCallDeltas?.length) && !modelVerified) throw invalid()
            if (event.toolCallDeltas?.length) {
              if (continuedText) throw invalid()
              collector.add(event.toolCallDeltas)
            }
            if (event.finishReason) { if (finishReason && finishReason !== event.finishReason) throw invalid(); finishReason = event.finishReason }
            // Tool names may be split: "present_" can still be the regular UI.
            // Keep only ambiguous text until we know which protocol owns it.
            const name = collector.firstName
            const standaloneName = name && ((canAssign && COACH_INDEPENDENT_QUESTION.name.startsWith(name))
              ? COACH_INDEPENDENT_QUESTION.name : (resultTool && verifiedResultName.startsWith(name)) ? verifiedResultName : '')
            if (standaloneName) {
              pendingText = name === standaloneName ? '' : pendingText + (event.content || '')
              if (pendingText.length > COACH_AGENT_LIMITS.textChars) throw invalid()
              continue
            }
            if (event.content || pendingText) {
              if (finishReason && finishReason !== 'stop' && finishReason !== 'tool_calls'
                && !(input.allowLongStreaming && finishReason === 'length')) throw invalid()
              const delta = pendingText + (event.content || '')
              pendingText = ''
              turnText += delta; content += delta
              if (content.length > COACH_AGENT_LIMITS.textChars) throw new CoachAgentError('budget_exceeded', '本次回答过长，请缩小问题范围。')
              await active(); yield { type: 'text_delta', text: delta }
            }
          }
        } finally { void iterator.return?.().catch(() => {}) }
        if (pendingText) throw invalid()
        if (input.allowLongStreaming && finishReason === 'length' && turnText.trim()) {
          collector.finish('stop') // Never resume an incomplete tool call as text.
          if (continuedText || round + 1 === COACH_AGENT_LIMITS.rounds) {
            throw new CoachAgentError('budget_exceeded', '本次回答已达输出上限，请继续提问。')
          }
          const partial: ChatCompletionMessage = { role: 'assistant', content: turnText }
          messages.push(partial, { role: 'user', content: '请从上一段的末尾接着完成原问题。直接续写，不要重复已写的内容、题目或开场说明。' })
          transcript.push(partial)
          continuedText = true
          continue
        }
        if (!['stop', 'tool_calls'].includes(finishReason || '')) throw invalid()
        const calls = collector.finish(finishReason)
        // Do not queue a second inference or manufacture a submission receipt.
        // Only one complete, still-authorized call can close a text turn.
        const exercise = calls.some(call => call.function.name === COACH_INDEPENDENT_QUESTION.name)
        const fact = calls.some(call => call.function.name === verifiedResultName)
        if (exercise || fact || calls.some(call => call.function.name === COACH_SCENE_TOOL.name)) {
          if (calls.length !== 1) throw invalid()
          // A mixed response must not become a completed independent exercise.
          if (exercise || fact) {
            if (content.trim() || (exercise ? !canAssign : !resultTool)) throw invalid()
          } else if (!sceneSystem || !input.sceneSystem?.()) throw invalid()
          if (callsUsed >= COACH_AGENT_LIMITS.calls) throw new CoachAgentError('budget_exceeded', '本次工具调用已达上限，请继续提问。')
          const result = exercise ? COACH_INDEPENDENT_QUESTION.render(calls[0].function.arguments)
            : fact ? resultTool?.render(calls[0].function.arguments)
            : COACH_SCENE_TOOL.render(calls[0].function.arguments, content)
          if (!result?.trim()) throw invalid()
          const text = turnText.trim() ? '\n\n' + result : result
          if (content.length + text.length > COACH_AGENT_LIMITS.textChars) throw new CoachAgentError('budget_exceeded', '本次回答过长，请缩小问题范围。')
          transcript.push({ role: 'assistant', content: turnText + text })
          await active()
          yield { type: 'text_delta', text }
          await active()
          yield { type: 'completed', messages: transcript, waiting: false, content: content + text }
          return
        }
        const assistant: ChatCompletionMessage = { role: 'assistant', content: turnText, ...(calls.length ? { tool_calls: calls } : {}) }
        messages.push(assistant); transcript.push(assistant)
        if (!calls.length) {
          if (continuedText && !turnText.trim()) throw new CoachAgentError('empty_response', '续写未返回内容，请继续提问。')
          if (!content.trim() && !presentations) throw new CoachAgentError('empty_response', 'AI 没有返回内容，请重试。')
          yield { type: 'completed', messages: transcript, waiting: false, content }; return
        }
        callsUsed += calls.length
        if (callsUsed > COACH_AGENT_LIMITS.calls) throw new CoachAgentError('budget_exceeded', '本次工具调用已达上限，请继续提问。')
        let waiting = false
        for (const call of calls) {
          await active()
          const tool = input.tools.find(item => item.name === call.function.name)
          let decoded: unknown = null
          try { if (tool) decoded = tool.decode(JSON.parse(call.function.arguments)) } catch { /* invalid arguments are model-visible, never executed */ }
          let result: CoachAgentToolResult
          const validation = tool && decoded !== null ? tool.validate?.(decoded) : null
          if (!tool || decoded === null) result = { output: { error: !tool ? 'unknown_tool' : 'invalid_arguments' } }
          else if (validation) result = { output: validation }
          else {
            yield { type: 'tool_status', callId: call.id, name: tool.name, status: 'executing' }
            result = await boundedTool(input.execute({ runId: input.runId, callId: call.id, name: tool.name, input: decoded,
              inputFingerprint: coachToolFingerprint(tool.name, decoded), call, assistantMessage: assistant,
              transcript: structuredClone(transcript), afterTextOffset: content.length, signal }))
            await active()
          }
          const output = JSON.stringify(result.output)
          if (typeof output !== 'string' || output.length > COACH_AGENT_LIMITS.outputChars || (result.waiting && !result.presentation)) throw invalid()
          const reply: ChatCompletionMessage = { role: 'tool', tool_call_id: call.id, content: output }
          messages.push(reply); transcript.push(reply)
          if (result.presentation) { presentations++; yield { type: 'ui', presentation: result.presentation } }
          if (tool && decoded !== null && !validation) yield { type: 'tool_status', callId: call.id, name: tool.name, status: 'completed' }
          waiting ||= result.waiting === true
        }
        if (waiting) { yield { type: 'completed', messages: transcript, waiting: true, content }; return }
      }
      throw new CoachAgentError('budget_exceeded', '本次处理已达轮数上限，请继续提问。')
    } finally { if (timer) clearTimeout(timer); input.signal?.removeEventListener('abort', cancel); controller.abort() }
  }
}
