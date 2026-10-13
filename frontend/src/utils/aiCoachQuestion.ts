import MarkdownIt from 'markdown-it'

const questionMarkdown = new MarkdownIt({ html: false }) as unknown as {
  parse(source: string, env: object): Array<{ type: string; map: [number, number] | null }>
}

export type AiCoachChoice = {
  label: 'A' | 'B' | 'C' | 'D'
  text: string
}

export type AiCoachQuestion =
  | { id: string; type: 'single_choice'; stem: string; options: AiCoachChoice[] }
  | { id: string; type: 'fill_blank'; stem: string; placeholder?: string }

export type AiCoachAnswer = {
  questionId: string
  questionMessageId?: string
  questionType: AiCoachQuestion['type'] | 'open'
  answer: string
}

const ANSWER_PATTERN = /\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/
const QUESTION_START = '[AI_COACH_QUESTION]'
const QUESTION_END = '[/AI_COACH_QUESTION]'
const ID_PATTERN = /^[A-Za-z0-9:_-]{1,100}$/

function text(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return normalized && normalized.length <= maxLength ? normalized : undefined
}

function readQuestion(value: unknown): AiCoachQuestion | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const source = value as Record<string, unknown>
  const id = text(source.id, 100)
  const stem = text(source.stem, 2000)
  if (!id || !ID_PATTERN.test(id) || !stem) return undefined

  if (source.type === 'single_choice') {
    if (!Array.isArray(source.options) || source.options.length !== 4) return undefined
    const labels = ['A', 'B', 'C', 'D'] as const
    const options: AiCoachChoice[] = []
    for (let index = 0; index < labels.length; index += 1) {
      const option = source.options[index]
      if (!option || typeof option !== 'object' || Array.isArray(option)) return undefined
      const item = option as Record<string, unknown>
      const optionText = text(item.text, 500)
      if (item.label !== labels[index] || !optionText) return undefined
      // Some model cards omit the closing dollar on an otherwise complete power.
      // Repair only this narrow form; currency and prose stay unchanged.
      const displayText = /^\$\([A-Za-z0-9 +\-.*]+\)\^(?:\{[-+]?\d+\}|[-+]?\d+)$/.test(optionText)
        ? `${optionText}$` : optionText
      options.push({ label: labels[index], text: displayText })
    }
    return { id, type: 'single_choice', stem, options }
  }

  if (source.type === 'fill_blank') {
    const placeholder = source.placeholder === undefined ? undefined : text(source.placeholder, 100)
    if (source.placeholder !== undefined && !placeholder) return undefined
    return { id, type: 'fill_blank', stem, ...(placeholder ? { placeholder } : {}) }
  }
  return undefined
}

function normalizeQuestionText(value: string): string {
  const superscripts: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' }
  return value.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, power => '^' + [...power].map(char => superscripts[char]).join(''))
    .normalize('NFKC').replace(/\*\*|\$|\\(?:left|right)|\\[()[\]]/g, '')
    .replace(/\\(?:dfrac|tfrac|frac)\{([A-Za-z0-9]+)\}\{([A-Za-z0-9]+)\}/g, '$1/$2')
    .replace(/\^\{([-+A-Za-z0-9]+)\}/g, '^$1')
    .replace(/\\neq?\b/g, '≠').replace(/−/g, '-').replace(/\s/g, '')
}

// Normalize question framing only. Negation, quantities and mathematical conditions stay intact.
function normalizeChoiceStem(value: string): string {
  return normalizeQuestionText(value).replace(/^#{1,6}/, '').replace(/^(?:题目|选择题|练习题)[:：]/, '')
    .replace(/[?？。]+$/, '').replace(/\(\)$/, '')
    .replace(/([一-龥])[，,](?=[一-龥])/g, '$1').replace(/^(?:以下|下面)/, '下列')
    .replace(/^下列哪(?:一)?[个项](.*?)是(.+)$/, '下列$1中$2')
    .replace(/中(?:哪(?:一)?[个项])?(?:是|属于)/g, '中').replace(/的是$/, '')
}

// A complete matching A-D set anchors the legacy copy. Never guess semantic similarity.
function withoutDuplicateChoice(markdown: string, question: AiCoachQuestion): string {
  if (question.type !== 'single_choice') return markdown
  const lines = markdown.split('\n')
  const protectedLines = lines.map(() => false)
  for (const token of questionMarkdown.parse(markdown, {})) {
    if ((token.type === 'fence' || token.type === 'code_block') && token.map) {
      for (let line = token.map[0]; line < token.map[1]; line += 1) protectedLines[line] = true
    }
  }
  const removals: Array<{ start: number; end: number }> = []
  const stem = normalizeChoiceStem(question.stem)
  for (let index = 0; index < lines.length; index += 1) {
    if (protectedLines[index] || !lines[index].trim()) continue
    for (let optionLine = index; optionLine < Math.min(lines.length, index + 32); optionLine += 1) {
      if (protectedLines[optionLine]) break
      const firstChoice = lines[optionLine].match(/(^|[ \t]+)(?:[-*]\s+)?(?:\*\*)?A(?:\*\*)?[.．、)）:：]/)
      if (!firstChoice) continue
      const prefix = [...lines.slice(index, optionLine), lines[optionLine].slice(0, firstChoice.index)].join('\n')
      if (normalizeChoiceStem(prefix) !== stem) break
      const optionText = [lines[optionLine].slice(firstChoice.index), ...lines.slice(optionLine + 1)].join('\n')
      const markers = [...optionText.matchAll(/(^|\n|[ \t]+)(?:[-*]\s+)?(?:\*\*)?([A-D])(?:\*\*)?[.．、)）:：](?:\*\*)?\s*/g)].slice(0, 4)
      if (markers.length !== 4 || markers.some((marker, order) => marker[2] !== question.options[order].label)) break
      const contentStart = (order: number) => markers[order].index! + markers[order][0].length
      if (markers.slice(0, 3).some((_, order) => normalizeQuestionText(optionText.slice(contentStart(order), markers[order + 1].index)) !== normalizeQuestionText(question.options[order].text))) break
      // Stop at the first complete D option, leaving the following hints/diagrams alone.
      let end = contentStart(3)
      while (end <= optionText.length) {
        const newline = optionText.indexOf('\n', end)
        end = newline < 0 ? optionText.length : newline
        if (normalizeQuestionText(optionText.slice(contentStart(3), end)) === normalizeQuestionText(question.options[3].text)) break
        if (newline < 0 || end - contentStart(3) > 2000) { end = -1; break }
        end += 1
      }
      if (end < 0) break
      const endLine = optionLine + optionText.slice(0, end).split('\n').length
      if (protectedLines.slice(index, endLine).some(Boolean)) break
      let start = index
      let heading = index - 1
      while (heading >= 0 && !lines[heading].trim()) heading -= 1
      if (heading >= 0 && !protectedLines[heading] && /^(?:题目|选择题|练习题)[:：]?$/.test(lines[heading].replace(/\*\*|^#+\s*/g, '').trim())) start = heading
      removals.push({ start, end: endLine })
      index = endLine - 1
      break
    }
  }
  for (const { start, end } of removals.reverse()) lines.splice(start, end - start)
  return removals.length ? lines.join('\n').trim() : markdown
}

export function splitAiCoachMessage(content: string): { markdown: string; question?: AiCoachQuestion; openQuestion?: true } {
  const start = content.indexOf(QUESTION_START)
  if (start < 0) {
    const bracket = content.lastIndexOf('[')
    const suffix = bracket < 0 ? '' : content.slice(bracket)
    const visible = suffix.startsWith('[AI_') && QUESTION_START.startsWith(suffix) ? content.slice(0, bracket) : content
    return { markdown: visible.replace(ANSWER_PATTERN, '').trim() }
  }

  // A question block is required to be the final item in an AI response.
  // While a stream is incomplete, malformed, or unexpectedly contains more
  // blocks, retaining only the prefix prevents protocol JSON from reaching
  // the student-facing Markdown renderer.
  const markdown = content.slice(0, start).replace(ANSWER_PATTERN, '').trim()
  const end = content.indexOf(QUESTION_END, start + QUESTION_START.length)
  if (end < 0) return { markdown }

  let question: AiCoachQuestion | undefined
  try {
    const value = JSON.parse(content.slice(start + QUESTION_START.length, end))
    question = readQuestion(value)
    // Open responses use the existing conversation composer, not choice/fill cards.
    // Recover only the complete stem; never render answer/rubric or raw protocol data.
    if (!question && value && typeof value === 'object' && !Array.isArray(value)
      && ['short_answer', 'essay', 'open', 'open_ended', 'written_response', 'matching', 'irregular'].includes(value.type)) {
      const stem = text(value.stem, 6000)
      if (stem) return { markdown: [markdown, stem].filter(Boolean).join('\n\n'), openQuestion: true }
    }
  } catch {
    question = undefined
  }
  return { markdown: question ? withoutDuplicateChoice(markdown, question) : markdown, ...(question ? { question } : {}) }
}

/** A private open-task submit target; it does not turn prose into a fill card. */
export function parseAiCoachOpenTask(content: string): { id: string; stem: string } | undefined {
  const match = content.match(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]\s*$/)
  if (!match || (content.match(/\[AI_COACH_QUESTION\]/g) || []).length !== 1) return
  try {
    const value = JSON.parse(match[1])
    const id = text(value?.id, 100), stem = text(value?.stem, 6000)
    if (id && ID_PATTERN.test(id) && stem && ['short_answer', 'essay', 'open', 'open_ended', 'written_response', 'matching', 'irregular'].includes(value.type)) return { id, stem }
  } catch { /* No reliable target: ordinary conversation remains available. */ }
}

export function parseAiCoachAnswer(content: string): AiCoachAnswer | undefined {
  const match = content.match(ANSWER_PATTERN)
  if (!match) return undefined
  try {
    const value = JSON.parse(match[1]) as Record<string, unknown>
    const questionId = text(value.questionId, 100)
    const answer = text(value.answer, 2000)
    if (!questionId || !ID_PATTERN.test(questionId) || !answer) return undefined
    if (value.questionType !== 'single_choice' && value.questionType !== 'fill_blank' && value.questionType !== 'open') return undefined
    const questionMessageId = value.questionMessageId === undefined ? undefined : text(value.questionMessageId, 100)
    if (value.questionMessageId !== undefined && (!questionMessageId || !ID_PATTERN.test(questionMessageId))) return undefined
    return { questionId, questionType: value.questionType, answer, ...(questionMessageId ? { questionMessageId } : {}) }
  } catch {
    return undefined
  }
}

export function buildAiCoachAnswerMessage(question: AiCoachQuestion, answer: string, questionMessageId?: string): string {
  const normalized = answer.trim()
  const visible = question.type === 'single_choice' ? `我的选择：${normalized}` : `我的答案：${normalized}`
  const payload: AiCoachAnswer = { questionId: question.id, questionType: question.type, answer: normalized, ...(questionMessageId ? { questionMessageId } : {}) }
  return `${visible}\n\n[AI_COACH_ANSWER]${JSON.stringify(payload)}[/AI_COACH_ANSWER]`
}

/** Bind answers to the saved question message; isolate legacy answers at reused IDs. */
export function findAiCoachSubmission(
  messages: ReadonlyArray<{ id?: string | number; role: string; content: string }>,
  message: { id?: string | number; role: string; content: string },
  receipts?: ReadonlyArray<{ questionId: string; questionMessageId?: string; questionType: string; answer: string; verdict: 'correct' | 'incorrect' | 'unclear' }>,
): AiCoachAnswer | undefined {
  const question = splitAiCoachMessage(message.content).question
  if (!question) return undefined
  const messageId = message.id === undefined ? undefined : String(message.id)
  // The wrong-question conversation owner confirms durable assessment with a
  // receipt. A saved user message alone may still be streaming or have failed.
  if (receipts !== undefined) {
    const receipt = receipts.find(answer => answer.questionMessageId === messageId && answer.questionId === question.id && answer.questionType === question.type)
    return receipt ? { questionId: receipt.questionId, questionMessageId: receipt.questionMessageId, questionType: question.type, answer: receipt.answer } : undefined
  }
  const index = messages.findIndex(item => item === message || (messageId !== undefined && String(item.id) === messageId))
  if (index < 0) return undefined
  const following = messages.slice(index + 1)
  if (messageId !== undefined) {
    const exact = following.filter(item => item.role === 'user').map(item => parseAiCoachAnswer(item.content))
      .find(answer => answer?.questionMessageId === messageId && answer.questionId === question.id && answer.questionType === question.type)
    if (exact) return exact
  }
  for (const item of following) {
    if (item.role === 'assistant' && splitAiCoachMessage(item.content).question?.id === question.id) break
    const answer = item.role === 'user' ? parseAiCoachAnswer(item.content) : undefined
    if (answer && !answer.questionMessageId && answer.questionId === question.id && answer.questionType === question.type) return answer
  }
  return undefined
}
