import { decodePhotoReviewCard, type PhotoReviewCard } from './photo-agent-contract'
import { validPhotoChoiceOptions } from './photo-choice-options'
import { PHOTO_PAGE_AGENT_TOOLS, type PhotoPageProposal } from './photo-agent-tools'

/** Reads only newly closed objects from the growing arguments of one tool call. */
export class PhotoPageQuestionStream {
  private position = 0
  private start = -1
  private depth = 0
  private quoted = false
  private escaped = false
  private index = 0
  private done = false
  oversized = false

  read(text: string): Array<{ question: PhotoPageProposal | null; index: number }> {
    if (text.length > 32_000) { this.oversized = true; this.done = true }
    if (this.done) return []
    if (this.position === 0) {
      const prefix = /^\s*\{\s*"questions"\s*:\s*\[/.exec(text)
      if (!prefix) return []
      this.position = prefix[0].length
    }
    const closed: Array<{ question: PhotoPageProposal | null; index: number }> = []
    for (; this.position < text.length; this.position++) {
      const char = text[this.position]
      if (this.quoted) {
        if (this.escaped) this.escaped = false
        else if (char === '\\') this.escaped = true
        else if (char === '"') this.quoted = false
      } else if (char === '"') {
        this.quoted = true
      } else if (char === '{') {
        if (this.depth++ === 0) this.start = this.position
      } else if (char === '}') {
        if (this.depth < 1) { this.done = true; break }
        if (--this.depth !== 0) continue
        let question: PhotoPageProposal | null = null
        try { question = JSON.parse(text.slice(this.start, this.position + 1)) } catch { /* Malformed object. */ }
        closed.push({ question, index: this.index++ })
        if (this.index === 20) { this.done = true; break }
      } else if ((char === '[' || char === ']') && this.depth === 0) {
        this.done = true
        break
      }
    }
    return closed
  }
}

export function readClosedPhotoPageQuestion(question: PhotoPageProposal | null): PhotoPageProposal | null {
  const tool = PHOTO_PAGE_AGENT_TOOLS[0]
  const proposal = question && tool.decode({ questions: [question] })
  return proposal && !tool.validate?.(proposal) ? question : null
}

export function photoPageChoiceOptionsComplete(card: PhotoReviewCard): boolean {
  const labels = card.options.map(option => option.label.normalize('NFKC').trim().toUpperCase())
  const title = card.title.normalize('NFKC').toUpperCase()
  const choice = ['single_choice', 'multiple_choice'].includes(card.type)
  const indicated = choice ? [...title.matchAll(/\b[A-H](?:\s*(?:[,、]|以及|或者|或|和|与|及)\s*[A-H]){1,7}/g)].flatMap(match => match[0].match(/[A-H]/g) || []) : []
  const counts = choice ? [...title.matchAll(/([二三四五六七八2-8])\s*个?\s*选项|(?:以下|下列|上述|这些|所给(?:的)?)\s*([二三四五六七八2-8])\s*项\s*(?:中|里)/g)] : []
  const minimum = Math.max(0, ...counts.filter(match => {
    if (match[1]) return true
    const before = title.slice(0, match.index), after = title.slice(match.index! + match[0].length)
    return !/(?:数列|序列)\s*的?\s*$/.test(before) && !/^\s*[,，、]?\s*求/.test(after) && /(?:选择|选出|正确|错误|不正确)/.test(after.slice(0, 40))
  }).map(match => { const value = match[1] || match[2]; return ({ 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8 } as Record<string, number>)[value] || Number(value) }))
  const explicitlyComplete = indicated.every(label => labels.includes(label)) && labels.length >= minimum
  const contiguous = !labels.every(label => /^[A-Z]$/.test(label)) || labels.every((label, position) => label === String.fromCharCode(65 + position))
  return contiguous && explicitlyComplete && validPhotoChoiceOptions(card.options) && (!choice || card.options.length >= 2)
}

/** Only closed questions the model marks complete become provisional previews. */
export function renderPhotoPageQuestion(question: PhotoPageProposal, index: number): string {
  const card = decodePhotoReviewCard(question.card)
  if (card && readClosedPhotoPageQuestion(question) && question.complete === true && !question.missing.length && photoPageChoiceOptionsComplete(card)) {
    const number = typeof question.questionNo === 'string' && question.questionNo.trim() && question.questionNo.length <= 80 ? question.questionNo : String(index + 1)
    return [`第 ${number} 题`, card.title, ...card.options.map(option => `${option.label}. ${option.content}`)].join('\n')
  }
  return ''
}
