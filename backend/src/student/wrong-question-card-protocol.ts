import { BadRequestException } from '@nestjs/common'

export type CoachBlank = { id: string; label?: string; placeholder?: string }
export type CoachCard = { id: string; type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'; stem: string; options?: Array<{ label: string; text: string }>; blanks?: CoachBlank[]; requireReason?: boolean; placeholder?: string }
export type CoachOpenTask = { id: string; type: 'open'; stem: string }
export type CoachTask = CoachCard | CoachOpenTask
const identifier = /^[A-Za-z0-9:_-]{1,100}$/
const text = (value: unknown, limit: number) => typeof value === 'string' && !!value.trim() && value.length <= limit

/** Only explicit truth-value synonyms are compatible with the fixed judgment controls. */
export function readCoachJudgment(options: unknown, answer?: string) {
  const meaning = (value: unknown) => {
    const normalized = typeof value === 'string' ? value.trim().replace(/[。.!！]+$/, '').trim() : ''
    return normalized === '正确' || normalized === '对' ? '正确' : normalized === '错误' || normalized === '错' ? '错误' : undefined
  }
  if (!Array.isArray(options) || options.length !== 2 || answer !== undefined && !text(answer, 100)) return
  const entries = options.map(option => {
    if (!text(option?.label, 8)) return
    const label = option.label.trim(), value = meaning(option.content ?? option.text), labelMeaning = meaning(label)
    if (!value || labelMeaning && labelMeaning !== value || option.content !== undefined && option.text !== undefined && meaning(option.text) !== value) return
    return { label, value }
  })
  if (entries.some(entry => !entry) || new Set(entries.map(entry => entry!.label)).size !== 2 || new Set(entries.map(entry => entry!.value)).size !== 2) return
  const expected = answer === undefined ? undefined : entries.find(entry => entry!.label === answer.trim())?.value || meaning(answer)
  if (answer !== undefined && !expected) return
  return { options: [{ label: '正确', text: '正确' }, { label: '错误', text: '错误' }], answer: expected }
}

export function readCoachCard(value: any): CoachCard | undefined {
  if (!value || !text(value.id, 100) || !identifier.test(value.id) || !text(value.stem, 2000) || !['single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(value.type)) return
  if (value.requireReason !== undefined && typeof value.requireReason !== 'boolean') return
  const card: CoachCard = { id: value.id, type: value.type, stem: value.stem.trim(), ...(value.requireReason !== undefined ? { requireReason: value.requireReason } : {}) }
  if (['single_choice', 'multiple_choice'].includes(card.type)) {
    if (!Array.isArray(value.options) || value.options.length < 2 || value.options.length > 8 || value.options.some((o: any, i: number) => o?.label !== 'ABCDEFGH'[i] || !text(o.text, 500))) return
    card.options = value.options.map((o: any) => ({ label: o.label, text: o.text.trim() }))
  }
  if (card.type === 'true_false' && value.options !== undefined) {
    const judgment = readCoachJudgment(value.options)
    if (!judgment) return
    card.options = judgment.options
  }
  if (value.blanks !== undefined) {
    if (card.type !== 'fill_blank' || !Array.isArray(value.blanks) || !value.blanks.length || value.blanks.length > 20 || value.blanks.some((b: any) => !text(b?.id, 100) || !identifier.test(b.id) || b.label !== undefined && !text(b.label, 100) || b.placeholder !== undefined && !text(b.placeholder, 100)) || new Set(value.blanks.map((b: any) => b.id)).size !== value.blanks.length) return
    card.blanks = value.blanks.map((b: any) => ({ id: b.id, ...(b.label ? { label: b.label } : {}), ...(b.placeholder ? { placeholder: b.placeholder } : {}) }))
  }
  if (value.placeholder !== undefined && !text(value.placeholder, 100)) return
  if (value.placeholder) card.placeholder = value.placeholder
  return card
}

export function cardFromMessage(content: string): CoachCard | undefined {
  const match = content.match(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]\s*$/)
  if (!match || (content.match(/\[AI_COACH_QUESTION\]/g) || []).length !== 1) return
  try { return readCoachCard(JSON.parse(match[1])) } catch { return }
}

/** Only an explicit complete open-task protocol can create a submit target. */
export function taskFromMessage(content: string): CoachTask | undefined {
  const card = cardFromMessage(content)
  if (card) return card
  const match = content.match(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]\s*$/)
  if (!match || (content.match(/\[AI_COACH_QUESTION\]/g) || []).length !== 1) return
  try {
    const value = JSON.parse(match[1])
    if (!['short_answer', 'essay', 'open', 'open_ended', 'written_response', 'matching', 'irregular'].includes(value?.type) || !text(value.id, 100) || !identifier.test(value.id) || !text(value.stem, 6000)) return
    return { id: value.id, type: 'open', stem: value.stem.trim() }
  } catch { return }
}

export function readCoachAnswer(content: string): { questionId: string; questionMessageId: string; questionType: CoachTask['type']; answer: string } | undefined {
  if (!content.includes('[AI_COACH_ANSWER]')) return
  const fail = (): never => { throw new BadRequestException('题卡答案格式不完整，请重新提交') }
  const match = content.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]\s*$/)
  if (!match) return fail()
  try {
    const value = JSON.parse(match[1])
    if (!text(value.questionId, 100) || !identifier.test(value.questionId) || !text(value.questionMessageId, 100) || !identifier.test(value.questionMessageId) || !text(value.answer, 2000) || !['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'open'].includes(value.questionType)) return fail()
    return { questionId: value.questionId, questionMessageId: value.questionMessageId, questionType: value.questionType, answer: value.answer.trim() }
  } catch { return fail() }
}

/** Keep every blank and reason in the original answer; validate only its envelope. */
export function validateCoachAnswer(card: Pick<CoachCard, 'type' | 'options' | 'blanks' | 'requireReason'>, answer: string) {
  let selected = answer
  if (card.blanks?.length || card.requireReason) {
    let value: any
    try { value = JSON.parse(answer) } catch { throw new BadRequestException('请填写完整答案和理由') }
    const ids = card.blanks?.map(b => b.id) || ['answer']
    if (!Array.isArray(value.answers) || value.answers.length !== ids.length || value.answers.some((a: any) => !ids.includes(a?.id) || !text(a.value, 500)) || new Set(value.answers.map((a: any) => a.id)).size !== ids.length || card.requireReason && !text(value.reason, 1000)) throw new BadRequestException('请填写全部空位和所需理由')
    selected = value.answers[0].value.trim()
  } else if (!text(answer, 2000)) throw new BadRequestException('请填写答案')
  if (card.type === 'single_choice' || card.type === 'multiple_choice') {
    const labels = selected.split(',').map(v => v.trim())
    if (!labels.length || card.type === 'single_choice' && labels.length !== 1 || new Set(labels).size !== labels.length || labels.some(label => !card.options?.some(o => o.label === label))) throw new BadRequestException('请选择有效选项')
  }
  if (card.type === 'true_false') {
    if (card.options !== undefined) {
      const judgment = readCoachJudgment(card.options, selected)
      if (!judgment?.answer) throw new BadRequestException('请选择正确或错误')
      selected = judgment.answer
    }
    if (!['正确', '错误'].includes(selected)) throw new BadRequestException('请选择正确或错误')
  }
  return selected
}
