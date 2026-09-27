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
  return { markdown, ...(question ? { question } : {}) }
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
