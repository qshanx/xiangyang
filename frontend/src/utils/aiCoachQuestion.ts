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
  questionType: AiCoachQuestion['type']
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

// Match only a complete copy of the card's stem and all four options.
// Keep teaching text, diagrams, and any different question untouched.
function withoutDuplicateChoice(markdown: string, question: AiCoachQuestion): string {
  if (question.type !== 'single_choice') return markdown
  const normalize = (value: string) => value.normalize('NFKC')
    .replace(/\*\*|\$|\\(?:left|right)/g, '')
    .replace(/\\(?:dfrac|tfrac|frac)\{([A-Za-z0-9]+)\}\{([A-Za-z0-9]+)\}/g, '$1/$2')
    .replace(/\^\{([A-Za-z0-9]+)\}/g, '^$1')
    .replace(/\\neq?\b/g, '≠').replace(/−/g, '-').replace(/\s/g, '')
  const lines = markdown.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    if (normalize(lines[index]) !== normalize(question.stem)) continue
    let end = index + 1
    let matches = true
    for (const option of question.options) {
      while (end < lines.length && !lines[end].trim()) end += 1
      const line = lines[end]?.trim().replace(/^[-*]\s+/, '').replace(/\*\*/g, '')
      const choice = line?.match(/^([A-D])[.．、)）:：]\s*(.*)$/)
      if (!choice || choice[1] !== option.label || normalize(choice[2]) !== normalize(option.text)) {
        matches = false
        break
      }
      end += 1
    }
    if (!matches) continue
    let start = index
    let heading = index - 1
    while (heading >= 0 && !lines[heading].trim()) heading -= 1
    if (heading >= 0 && /^题目[:：]?$/.test(lines[heading].replace(/\*\*|^#+\s*/g, '').trim())) start = heading
    lines.splice(start, end - start)
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  }
  return markdown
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
      && ['short_answer', 'essay', 'open', 'open_ended', 'written_response'].includes(value.type)) {
      const stem = text(value.stem, 6000)
      if (stem) return { markdown: [markdown, stem].filter(Boolean).join('\n\n'), openQuestion: true }
    }
  } catch {
    question = undefined
  }
  return { markdown: question ? withoutDuplicateChoice(markdown, question) : markdown, ...(question ? { question } : {}) }
}

export function parseAiCoachAnswer(content: string): AiCoachAnswer | undefined {
  const match = content.match(ANSWER_PATTERN)
  if (!match) return undefined
  try {
    const value = JSON.parse(match[1]) as Record<string, unknown>
    const questionId = text(value.questionId, 100)
    const answer = text(value.answer, 2000)
    if (!questionId || !ID_PATTERN.test(questionId) || !answer) return undefined
    if (value.questionType !== 'single_choice' && value.questionType !== 'fill_blank') return undefined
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
): AiCoachAnswer | undefined {
  const question = splitAiCoachMessage(message.content).question
  if (!question) return undefined
  const messageId = message.id === undefined ? undefined : String(message.id)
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
