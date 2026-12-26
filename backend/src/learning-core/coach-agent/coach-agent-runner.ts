import { createHash } from 'node:crypto'
import { ADAPT_EXPLANATION, COACH_ILLUSTRATION_TOOL, illustrationReply, type IllustrationChoice } from './coach-illustration-tool'
import {
  COACH_INDEPENDENT_QUESTION, COACH_LINKED_SCENE_TOOL, coachReplyChoice, COACH_SCENE_TOOL, COACH_SEARCH_TOOL, COACH_TEXT_TOOL, COACH_UI_TOOL,
  COACH_GUIDE_TOOL, readingTool, type ReadingOpening, type ReadingSource, comparisonTool, sideComparisonName, verifiedResultName, verifiedResultTool, type VerifiedResult,
} from './coach-agent-tools'
import type { ChatCompletionMessage, ChatCompletionPort, ChatCompletionRequest, ChatToolCall, ChatToolCallDelta, ChatToolDefinition } from '../ports/chat-completion.port'
import { maskSceneDeclarations, type CoachUiPresentation } from '../public/v1/coach-agent-ui'
import { compileScene, readSceneArguments } from './diagram/coachScene'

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
  | { type: 'completed'; messages: ChatCompletionMessage[]; waiting: boolean; content: string; illustration?: IllustrationChoice }
export type CoachAgentRun = {
  runId: string; modelAlias: string; routeRevision: string; actualModel: string; messages: ChatCompletionMessage[]
  tools: CoachAgentTool[]; maxTokens: number; signal?: AbortSignal
  initialContent?: string
  textbookOpening?: string
  /** Let the ordinary coach deliver a standalone exercise as plain text. */
  independentQuestion?: boolean
  /** A terminal arithmetic action. Numeric coursework must not stream unverified prose. */
  calculator?: ChatToolDefinition['function'] & {
    name: 'calculate'; render(raw: string): string; required: boolean; hold: boolean; terminal: boolean; canCalculate: boolean; checkText(text: string): string
    filter(): (delta: string, final?: boolean) => string
  }
  /** Only checked, request-local results. Re-evaluate after a material lookup. */
  verifiedResults?(): ReadonlyArray<VerifiedResult>
  /** A current, authorized problem can support a question instead of a solution. */
  problemStep?(): {
    questions: readonly string[]
    page?: number
    previous?: ReadingSource
    onSelected?: (source: string, stem: string) => void
    onOpening?: (source: string) => void
    retrySource?: string
    compare?: (groups: unknown) => string | undefined
  } | undefined
  /** Only supply the interactive variant while the current route still permits it. */
  sceneSystem?(): string | undefined
  /** Business owner may offer an approved catalogue. No image I/O in the runner. */
  canIllustrate?(): boolean
  /** Preserve the original transport when the owner needs raw content deltas. */
  directText?: boolean
  /** A final text reply must not require a separate owner-side repair call. */
  acceptTextReply?(text: string): boolean
  /** Receipt signal only. No tool arguments or student text leave the runner. */
  onFinalReplyValidated?(): void
  /** Fixed timing labels only. Never include model output or tool arguments. */
  onRetry?(reason: 'guideSource' | 'guideText' | 'guideCheck' | 'toolInput'): void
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
  get single() { return this.calls.size === 1 ? this.calls.get(0) : undefined }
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

// Preview only complete characters from {"text":"..."}. Never expose the
// envelope, a partial escape, or arguments belonging to any other function.
class TextReplyStream {
  private offset = 0
  private high = ''
  private held = ''
  read(raw: string) {
    if (!this.offset) {
      const head = /^\s*\{\s*"text"\s*:\s*"/.exec(raw)
      if (!head) return ''
      this.offset = head[0].length
    }
    const encoded = /^(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*/.exec(raw.slice(this.offset))![0]
    this.offset += encoded.length
    const value: string = this.high + JSON.parse('"' + encoded + '"')
    this.high = /[\uD800-\uDBFF]$/.exec(value)?.[0] || ''
    const text = this.held + value.slice(0, value.length - this.high.length)
    if (/[\uD800-\uDFFF]/u.test(text)) throw invalid()
    // Never publish a nested scene. A legacy card must be complete and
    // accepted by its owner before it can appear in a saved partial reply.
    const scene = '[xy1-scene-inline]:', card = '[AI_COACH_QUESTION]'
    if (text.includes(scene)) throw invalid()
    const start = text.indexOf(card)
    const bracket = text.lastIndexOf('[')
    const tail = bracket < 0 ? '' : text.slice(bracket)
    this.held = start >= 0 ? text.slice(start) : card.startsWith(tail) || scene.startsWith(tail) ? tail : ''
    return text.slice(0, text.length - this.held.length)
  }
  // Only resume visible prose from the text envelope. A token boundary
  // may split an escape, but must not turn another field or a card into text.
  canContinue(raw: string) {
    return !!this.offset && !this.held && !this.high &&
      /^(?:\\(?:u[\da-fA-F]{0,3})?|"\s*(?:\}\s*)?)?$/.test(raw.slice(this.offset))
  }
  finish(raw: string, published: string) {
    const text = published + this.held
    if (!text.trim() || this.high || !/^"\s*\}\s*$/.test(raw.slice(this.offset))) throw invalid()
    let decoded: unknown
    try { decoded = JSON.parse(raw).text } catch { throw invalid() }
    if (decoded !== text) throw invalid()
    return text
  }
}

// Only the solver owns computed readings. Model-written captions and labels
// must pass the same checks as an ordinary answer, before the first delta.
function checkedDrawing(raw: string, prefix: string, calculator: CoachAgentRun['calculator']):
  { raw: string; blocked?: never } | { raw?: never; blocked: string } {
  if (!calculator) return { raw }
  const fields = readSceneArguments(raw, prefix)
  if (!fields) throw invalid()
  const plan = typeof fields.explanation === 'string' && fields.explanation.trimStart().startsWith('@calculate')
  // The chart's title and observation can repeat operands or assert an
  // unchecked result. A calculated figure can use neutral captions instead.
  if (plan) {
    for (const [key, fallback] of [['title', '数量关系'], ['observation', '拖动滑块，观察图中各个量的变化。']]) {
      const label = fields[key]
      if (typeof label === 'string' && calculator.checkText(label) !== label) fields[key] = fallback
    }
  }
  const labels = [prefix, fields.title, fields.observation]
  if (Array.isArray(fields.param)) labels.push(fields.param[4])
  if (Array.isArray(fields.views)) for (const view of fields.views) {
    if (Array.isArray(view?.axes)) labels.push(...view.axes)
    if (Array.isArray(view?.marks)) for (const mark of view.marks) {
      if (Array.isArray(mark) && (mark[0] === 'text' || (mark[0] === 'point' && mark.length === 4))) labels.push(mark[3])
    }
  }
  const prose = labels.filter(label => typeof label === 'string').join('\n')
  const verified = calculator.checkText(prose)
  if (plan && typeof fields.explanation === 'string') {
    // If a caption cannot be verified, discard the drawing. Do not lose
    // an independently checked calculation along with its presentation.
    const explanation = calculator.checkText(fields.explanation)
    return verified === prose ? { raw: JSON.stringify({ ...fields, explanation }) } : { blocked: explanation }
  }
  if (verified !== prose) return { blocked: verified }
  if (typeof fields.explanation === 'string') {
    const explanation = calculator.checkText(fields.explanation)
    if (explanation !== fields.explanation) return { blocked: explanation }
  }
  return { raw }
}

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

// Only an actual prior assistant diagram can be reused. A quoted example, a
// broken declaration or text supplied by the student is not a rendered scene.
function previousScene(messages: ChatCompletionMessage[]) {
  const content = [...messages].reverse().find(m => m.role === 'assistant')?.content
  if (typeof content !== 'string' || content.length > 12000 || !content.includes('[xy1-scene-inline]')
      || content.indexOf('[xy') !== content.lastIndexOf('[xy')) return false
  const line = /^ {0,3}\[xy1-scene-inline\]: #xy '([^'\r\n]+)'[ \t]*$/m.exec(content)
  if (!line || line[0].length > 1024) return false
  const prose = maskSceneDeclarations(content, 'speech')
  if (prose === content || !/\p{L}/u.test(prose)) return false
  // A mixed answer may be rendered as a static diagram instead. Stay
  // conservative without importing the browser's Markdown implementation.
  if (/\{\s*"|^ {0,3}(?:\x60{3,}|~{3,})\s*(?:math-diagram|geometry|geom)\b/im.test(prose)) return false
  return !!compileScene(line[1])?.param
}

/** Request-local loop. The caller owns authorization, fencing, atomic receipts and replay. */
export class CoachAgentRunner {
  constructor(private readonly port: ChatCompletionPort) {}
  async *run(input: CoachAgentRun): AsyncIterable<CoachAgentEvent> {
    const reserved = ['calculate', COACH_GUIDE_TOOL.name, sideComparisonName, verifiedResultName, COACH_SCENE_TOOL.name, COACH_INDEPENDENT_QUESTION.name, COACH_TEXT_TOOL.name, COACH_ILLUSTRATION_TOOL.name]
    if (!input.routeRevision || !input.actualModel || input.tools.some(tool => reserved.includes(tool.name))
      || new Set(input.tools.map(tool => tool.name)).size !== input.tools.length) throw invalid()
    const controller = new AbortController()
    const cancel = () => controller.abort(input.signal?.reason)
    input.signal?.addEventListener('abort', cancel, { once: true })
    if (input.signal?.aborted) cancel()
    const timer = input.allowLongStreaming ? undefined : setTimeout(() => controller.abort(new CoachAgentError('budget_exceeded', '本次回答已到时间上限，请继续提问。')), COACH_AGENT_LIMITS.milliseconds)
    const signal = controller.signal, messages = structuredClone(input.messages), transcript: ChatCompletionMessage[] = []
    // Saved prose can share its assistant message with a trailing teaching card.
    // Check the input only, before this turn adds any lookup or tool receipts.
    const hasPriorReply = input.messages.some(message => message.role === 'assistant'
      && typeof message.content === 'string' && !!message.content.trim())
    // The service already emitted this verified source. It counts toward the
    // saved text and card offsets, but it is not a partly answered question.
    const preface = input.initialContent === undefined ? input.textbookOpening || '' : ''
    let content = input.initialContent || '', callsUsed = 0, presentations = 0
    let textbookRounds = 0
    let continuedText = false
    let rejectedReading: string | undefined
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
        const fresh = !presentations && !content.trim() && !continuedText
        const standalone = fresh && !preface
        const resultTool = standalone && input.verifiedResults ? verifiedResultTool(input.verifiedResults()) : undefined
        const problem = standalone && input.initialContent === undefined && !input.directText ? input.problemStep?.() : undefined
        // After three search-only rounds, spend the remaining completion on the
        // answer. Never bypass an active checked problem or a pending UI action.
        const finishLookup = round + 1 === COACH_AGENT_LIMITS.rounds && textbookRounds === round
          && !problem && !resultTool && !presentations && !input.directText
        const verifier = !problem && !resultTool && !input.directText && input.initialContent === undefined
          ? input.calculator : undefined
        const calculator = fresh ? verifier : undefined
        // An explanation can introduce an example even when the question
        // supplied no operands. Keep streaming its non-numeric introduction.
        const before = content
        let example = verifier && !verifier.hold ? verifier.filter() : undefined
        let published = 0
        const finishCalculation = finishLookup && calculator?.hold && calculator.canCalculate
        const textOnly = continuedText || (finishLookup && !finishCalculation)
        const canAssign = !finishLookup && input.independentQuestion && standalone && !calculator?.terminal
        const sceneSystem = !calculator?.terminal && !finishLookup && !continuedText && !presentations && !input.initialContent && !preface ? input.sceneSystem?.() : undefined
        const first = messages[0]
        if (sceneSystem && (first?.role !== 'system' || typeof first.content !== 'string')) throw invalid()
        // Apply lookup guidance only to this model request. Neither the
        // learner's turn nor the saved tool transcript includes it.
        const lookupGuidance = [
          finishLookup ? '查阅到此结束。仅依据本轮已核实的资料直接回答原问题，不重复已写的开场和正文。依据不足时说明缺口，请我补充或选择已确认的内容，不编造。' : '',
          textbookRounds > 0 && calculator?.hold && calculator.canCalculate
            ? '回到学生的原问题。若题面已经给全数值和运算关系，立即按原问题调用 calculate。出处是否完整不影响题面本身的计算。不得用单元号、页码等定位信息参与运算，也不得据此声称已经核实教材原文。只有计算确实缺少必要条件、现有资料也无法补足时才说明缺口。这时不调用计算工具，不复述题目、数字或公式。例如只有单价而缺少购买数量，不能提交单价或假设买了一件，应直接向学生询问数量。只问一句简短的问题，请学生补充具体缺少的条件。' : '',
        ].filter(Boolean).join('\n')
        const guide = problem && readingTool(problem.questions, hasPriorReply ? problem.previous : undefined, problem.onSelected, problem.page, problem.retrySource)
        const steps = problem && guide ? [guide, ...(problem.compare ? [comparisonTool(problem.compare)] : [])] : []
        let opening: ReadingOpening | undefined
        // The model chooses the teaching action and its arguments in a single
        // completion. A source lookup may change the options for the next round.
        const choose = !problem && !!sceneSystem && !round && input.initialContent === undefined && !input.directText && !resultTool
          && input.tools.length === 1 && input.tools[0].name === COACH_UI_TOOL.name
        let reply: TextReplyStream | undefined
        let finalSuffix: string | undefined
        let readingError: { error: string; message: string } | undefined
        let illustration: IllustrationChoice | undefined
        const offerImage = choose && input.canIllustrate?.() === true
        const adapt = choose && messages.some(message => message.role === 'assistant')
        const revisit = adapt && previousScene(messages)
        const scene = choose ? COACH_LINKED_SCENE_TOOL : COACH_SCENE_TOOL
        // Numeric figures have one source of answer text. Avoid conflicting
        // requests for a free-form solution in the drawing tool's own schema.
        const drawingRule = sceneSystem && calculator?.required && calculator.canCalculate
          ? '学生要画图求值时选 draw_interactive_scene。explanation 只填 @calculate 紧接合法的计算参数 JSON。图题、标签、观察提示都不写数字、算式或答案。其他不求值的图照常教学。' : ''
        const sceneTool = drawingRule ? { ...scene,
          description: scene.description + drawingRule + '求值配图示例：' + JSON.stringify({
            explanation: '@calculate{"expressions":["8*6"],"unit":"元"}', title: '购买数量与总价',
            param: ['n', 0, 6, 6, '数量'], views: [{ axes: ['数量', '总价'], marks: [['plot', '8*n']] }],
            observation: '拖动滑块，观察总价随数量的变化。',
          }) + '只用本题数据。直接用滑块变量写算式，能省略 let 就省略。变量名只用英文字母。',
          parameters: { ...scene.parameters, properties: { ...scene.parameters.properties,
            explanation: { type: 'string', description: '求值时是 @calculate 加计算参数 JSON。仅定性解说时可用普通文字。' },
          } },
        } : scene
        const textTool = revisit ? { ...COACH_TEXT_TOOL,
          description: '借用已有图解答追问、换种讲法、给一步操作或结束本次交流。也可直接回答其他问题。不要生成新图或复述图形代码。' } : COACH_TEXT_TOOL
        const chooseReply = choose || !!problem || !!calculator?.required
        const allowReply = () => !!problem || !!calculator?.required || (choose && !!input.sceneSystem?.())
        const ordinary = calculator?.terminal || finishCalculation ? [] : canAssign ? [...input.tools, COACH_INDEPENDENT_QUESTION] : input.tools
        // A rejected explanation must go through the same checks again. An
        // ambiguous source, in contrast, can require a lookup or a clarification.
        const rewrite = !!problem?.retrySource || (!!rejectedReading && rejectedReading !== 'unresolved_source')
        const tools: ChatToolDefinition['function'][] = rewrite ? steps.filter(tool => tool.name === COACH_GUIDE_TOOL.name) : choose
          ? [sceneTool, ...ordinary, textTool, ...(offerImage ? [COACH_ILLUSTRATION_TOOL] : [])]
          : [...steps, ...ordinary, ...(resultTool ? [resultTool] : []), ...(sceneSystem ? [sceneTool] : []),
            ...(problem ? [{ ...COACH_TEXT_TOOL, description: '日常交流、概念解释、澄清或其他普通讲解。保留公式、表格与题卡。有题面时，读题与对照用 guide_problem，三边代入核算使用计算工具。' }] : [])]
        if (calculator?.canCalculate) {
          tools.push(calculator)
          if (!choose && calculator.required) tools.push(COACH_TEXT_TOOL)
        }
        const prompt = sceneSystem ? [{ ...first, content: choose
          ? sceneSystem + '\n\n' + coachReplyChoice(revisit, offerImage) + (adapt ? '\n' + ADAPT_EXPLANATION : '')
          : COACH_SCENE_TOOL.instruction + '\n\n' + sceneSystem }, ...messages.slice(1)] : messages
        const system = prompt[0]
        const instructions = calculator && (calculator.canCalculate || calculator.hold) && system?.role === 'system' && typeof system.content === 'string'
          ? [{ ...system, content: system.content + '\n' + calculator.description + drawingRule }, ...prompt.slice(1)] : prompt
        const iterator = this.port.stream({ modelAlias: input.modelAlias, expectedRouteRevision: input.routeRevision,
          messages: lookupGuidance ? [...instructions, { role: 'user', content: lookupGuidance }] : instructions,
          maxTokens: input.maxTokens, temperature: 0.3, signal,
          ...(input.streamTiming ? { streamTiming: input.streamTiming } : {}),
          ...(tools.length ? { tools: tools.map(tool => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } })), toolChoice: textOnly ? 'none' : chooseReply ? 'required' : 'auto' } : {}),
        })[Symbol.asyncIterator]()
        try {
          while (true) {
            const next = await bounded(iterator.next(), signal)
            if (next.done) break
            const event = next.value
            if ((finalSuffix !== undefined || readingError) && (event.content || event.toolCallDeltas?.length)) throw invalid()
            if (event.model) { if (event.model !== input.actualModel) throw invalid(); modelVerified = true }
            if ((event.content || event.toolCallDeltas?.length) && !modelVerified) throw invalid()
            let delta = event.content
            // A renewed route may already have withdrawn the choice and sent auto.
            if (event.content && (reply || (choose && input.sceneSystem?.()))) throw invalid()
            if (event.toolCallDeltas?.length) {
              if (textOnly) throw invalid()
              collector.add(event.toolCallDeltas)
              const call = collector.single
              if (call?.function.name === COACH_TEXT_TOOL.name) {
                if (!allowReply() || event.content || (!reply && turnText)) throw invalid()
                reply ??= new TextReplyStream()
                delta = reply.read(call.function.arguments)
              } else if (reply) throw invalid()
            }
            if (event.finishReason) { if (finishReason && finishReason !== event.finishReason) throw invalid(); finishReason = event.finishReason }
            // Tool names may be split: "present_" can still be the regular UI.
            // Keep only ambiguous text until we know which protocol owns it.
            const name = collector.firstName
            if (rewrite && name && !COACH_GUIDE_TOOL.name.startsWith(name)) throw invalid()
            // Let the student read the checked explanation while the coach
            // writes the follow-up. No tool effects, answer or receipt yet.
            if (opening && collector.single?.function.name !== COACH_GUIDE_TOOL.name) throw invalid()
            // A lookup or UI receipt already has its own continuation protocol.
            // Only a direct, recoverable reading can publish before the tool ends.
            if (!opening && guide && problem?.onOpening && callsUsed === 0 && name === guide.name
              && collector.single?.id && !finishReason && event.toolCallDeltas?.length) {
              opening = guide.opening(collector.single.function.arguments)
              if (opening) {
                await active()
                problem.onOpening(opening.source)
                yield { type: 'text_delta', text: opening.prose }
              }
            }
            const standaloneName = name && ((canAssign && COACH_INDEPENDENT_QUESTION.name.startsWith(name))
              ? COACH_INDEPENDENT_QUESTION.name : (resultTool && verifiedResultName.startsWith(name)) ? verifiedResultName
                : calculator?.name.startsWith(name) ? calculator.name : steps.find(step => step.name.startsWith(name))?.name)
            // Prose can precede the UI tool name. Preserve it for a real card,
            // but never publish it as the prefix of a checked result.
            const pendingUi = problem && (!name || (name !== COACH_UI_TOOL.name && COACH_UI_TOOL.name.startsWith(name)))
            if (standaloneName || pendingUi) {
              pendingText = standaloneName && name === standaloneName ? '' : pendingText + (event.content || '')
              if (pendingText.length > COACH_AGENT_LIMITS.textChars) throw invalid()
              if (!standaloneName || name !== standaloneName || event.finishReason !== 'tool_calls') continue
              delta = ''
            } else if (problem && (event.content || pendingText) && name !== COACH_UI_TOOL.name) throw invalid()
            if (pendingText) {
              delta = pendingText + (delta || '')
              pendingText = ''
            }
            if (delta) {
              if (finishReason && finishReason !== 'stop' && finishReason !== 'tool_calls'
                && !((input.allowLongStreaming || reply) && finishReason === 'length')) throw invalid()
              turnText += delta; content += delta
              if (preface.length + content.length > COACH_AGENT_LIMITS.textChars) throw new CoachAgentError('budget_exceeded', '本次回答过长，请缩小问题范围。')
              if (!calculator?.hold) {
                const ready = example ? example(delta) : delta
                if (ready) { published += ready.length; await active(); yield { type: 'text_delta', text: ready } }
              }
            }
            // Validate at the tool boundary so an upstream receipt can distinguish
            // a visible answer from a tool-only round. Still wait for clean EOF
            // before publishing a scene, a held card or the completion event.
            const call = collector.single
            if (event.finishReason === 'tool_calls' && finalSuffix === undefined && !readingError && call
              && (standaloneName || reply || call.function.name === COACH_SCENE_TOOL.name || call.function.name === COACH_ILLUSTRATION_TOOL.name)) {
              if (!call.id) throw invalid()
              if (standaloneName) {
                if (standaloneName === calculator?.name && calculator.hold) turnText = content = ''
                if (content.trim() || !call.function.arguments) throw invalid()
                if (callsUsed >= COACH_AGENT_LIMITS.calls) throw new CoachAgentError('budget_exceeded', '本次工具调用已达上限，请继续提问。')
                const raw = call.function.arguments
                const step = steps.find(tool => tool.name === standaloneName)
                if (step && problem) {
                  let args: unknown
                  try { args = JSON.parse(raw) } catch { throw invalid() }
                  if (!args || typeof args !== 'object' || Array.isArray(args)) throw invalid()
                  const result = step.render(args as Record<string, unknown>, opening)
                  if (typeof result === 'object') {
                    if (opening) throw invalid()
                    readingError = result
                    continue
                  }
                  finalSuffix = result
                } else if (standaloneName === calculator?.name) finalSuffix = calculator.render(raw)
                else finalSuffix = standaloneName === COACH_INDEPENDENT_QUESTION.name
                  ? COACH_INDEPENDENT_QUESTION.render(raw) ?? undefined : resultTool?.render(raw)
                if (!finalSuffix?.trim()) throw invalid()
              } else if (reply) {
                if (!allowReply()) throw invalid()
                const text = reply.finish(call.function.arguments, turnText)
                if (input.acceptTextReply && !input.acceptTextReply(text)) throw invalid()
                finalSuffix = text.slice(turnText.length)
              } else {
                const image = call.function.name === COACH_ILLUSTRATION_TOOL.name
                if (!sceneSystem || !input.sceneSystem?.() || (image && (!offerImage || turnText || !choose))) throw invalid()
                if (!image && callsUsed >= COACH_AGENT_LIMITS.calls) throw new CoachAgentError('budget_exceeded', '本次工具调用已达上限，请继续提问。')
                const drawing = checkedDrawing(call.function.arguments, content, verifier)
                if (drawing.blocked !== undefined) {
                  // Keep the safe preamble already on screen, not the
                  // unverified example that was still in the buffer.
                  turnText = turnText.slice(0, published)
                  content = before + turnText
                  example = undefined
                  finalSuffix = drawing.blocked
                } else if (image) {
                  const result = illustrationReply(drawing.raw)
                  if (!result || (input.acceptTextReply && !input.acceptTextReply(result.content))) throw invalid()
                  finalSuffix = result.content
                  illustration = result.illustration
                } else {
                  const result = sceneTool.render(drawing.raw, content)
                  if (!result?.trim()) throw invalid()
                  finalSuffix = turnText.trim() ? '\n\n' + result : result
                }
              }
              if (preface.length + content.length + finalSuffix.length > COACH_AGENT_LIMITS.textChars) throw new CoachAgentError('budget_exceeded', '本次回答过长，请缩小问题范围。')
              input.onFinalReplyValidated?.()
            }
          }
        } finally { void iterator.return?.().catch(() => {}) }
        if (pendingText) throw invalid()
        if (finishReason === 'length' && (calculator?.hold || (example && published < turnText.length))) throw invalid()
        if (reply && finishReason === 'length') {
          const call = collector.single
          if (!problem || !input.allowLongStreaming || !turnText.trim() || !call?.id || !reply.canContinue(call.function.arguments)
            || (input.acceptTextReply && !input.acceptTextReply(turnText))) {
            throw new CoachAgentError('budget_exceeded', '回答达到长度上限，内容未完，请继续提问。')
          }
        }
        if (input.allowLongStreaming && finishReason === 'length' && turnText.trim()) {
          if (!reply) collector.finish('stop') // Never resume other tool calls as text.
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
        if (finishCalculation && calls.some(call => call.function.name !== calculator.name)) throw invalid()
        if (calculator?.terminal && calls.some(call => call.function.name !== calculator.name && call.function.name !== COACH_TEXT_TOOL.name)) throw invalid()
        if ((problem || (choose && input.sceneSystem?.())) && (calls.length !== 1 || !tools.some(tool => tool.name === calls[0].function.name))) throw invalid()
        if (readingError) {
          // Only a rejected guide is returned to the coach, never displayed or
          // persisted as a learner turn. Valid replies need no extra completion.
          if (rejectedReading || calls.length !== 1 || calls[0].function.name !== COACH_GUIDE_TOOL.name) throw invalid()
          rejectedReading = readingError.error
          input.onRetry?.(rejectedReading === 'unresolved_source' ? 'guideSource'
            : rejectedReading === 'missing_explanation' ? 'guideText' : 'guideCheck')
          callsUsed++
          messages.push({ role: 'assistant', content: '', tool_calls: calls },
            { role: 'tool', tool_call_id: calls[0].id, content: JSON.stringify(readingError) })
          continue
        }
        if (calls.some(call => reserved.includes(call.function.name))) {
          if (finalSuffix === undefined || calls.length !== 1) throw invalid()
          if ([COACH_SCENE_TOOL.name, COACH_ILLUSTRATION_TOOL.name].includes(calls[0].function.name) && !input.sceneSystem?.()) throw invalid()
        }
        const lookup = calls.length > 0 && calls.every(call => call.function.name === COACH_SEARCH_TOOL.name)
          && input.tools.some(tool => tool.name === COACH_SEARCH_TOOL.name)
        // The buffered lookup preamble isn't an answer. Neither display nor
        // persist it, so subsequent rounds still have the same verification.
        if (lookup && calculator?.hold) turnText = content = ''
        if (calculator?.hold && (turnText || reply)) {
          const checked = calculator.checkText(turnText + (reply ? finalSuffix || '' : ''))
          if (reply) finalSuffix = ''
          turnText = content = checked
          if (checked) { await active(); yield { type: 'text_delta', text: checked } }
        } else if (example && (turnText || reply)) {
          const rest = example(reply ? finalSuffix || '' : '', true)
          if (reply) finalSuffix = ''
          turnText = turnText.slice(0, published) + rest
          content = before + turnText
          if (rest) { await active(); yield { type: 'text_delta', text: rest } }
        }
        if (finalSuffix !== undefined) {
          const remaining = opening ? finalSuffix.slice(opening.prose.length) : finalSuffix
          if (remaining) {
            await active()
            yield { type: 'text_delta', text: remaining }
          }
          transcript.push({ role: 'assistant', content: turnText + finalSuffix })
          await active()
          yield { type: 'completed', messages: transcript, waiting: false, content: preface + content + finalSuffix,
            ...(illustration && input.canIllustrate?.() ? { illustration } : {}) }
          return
        }
        const assistant: ChatCompletionMessage = { role: 'assistant', content: turnText, ...(calls.length ? { tool_calls: calls } : {}) }
        messages.push(assistant); transcript.push(assistant)
        if (!calls.length) {
          if (textOnly && !turnText.trim()) throw new CoachAgentError('empty_response', finishLookup ? '查阅后未返回回答，请重试。' : '续写未返回内容，请继续提问。')
          if (!content.trim() && !presentations) throw new CoachAgentError('empty_response', 'AI 没有返回内容，请重试。')
          yield { type: 'completed', messages: transcript, waiting: false, content: preface + content }; return
        }
        if (lookup) textbookRounds++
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
          if (!tool || decoded === null || validation) input.onRetry?.('toolInput')
          if (!tool || decoded === null) result = { output: { error: !tool ? 'unknown_tool' : 'invalid_arguments' } }
          else if (validation) result = { output: validation }
          else {
            yield { type: 'tool_status', callId: call.id, name: tool.name, status: 'executing' }
            result = await boundedTool(input.execute({ runId: input.runId, callId: call.id, name: tool.name, input: decoded,
              inputFingerprint: coachToolFingerprint(tool.name, decoded), call, assistantMessage: assistant,
              transcript: structuredClone(transcript), afterTextOffset: preface.length + content.length, signal }))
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
        if (waiting) { yield { type: 'completed', messages: transcript, waiting: true, content: preface + content }; return }
      }
      throw new CoachAgentError('budget_exceeded', '本次处理已达轮数上限，请继续提问。')
    } finally { if (timer) clearTimeout(timer); input.signal?.removeEventListener('abort', cancel); controller.abort() }
  }
}
