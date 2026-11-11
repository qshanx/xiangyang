import { decodePhotoReviewCard } from './photo-agent-contract'
import { validPhotoChoiceOptions } from './photo-choice-options'
import { PHOTO_PAGE_AGENT_TOOLS } from './photo-agent-tools'

/** Only closed questions that the model marks complete become provisional previews.
 * The full proposal still follows the normal validation and persistence path. */
export function photoPagePreview(argumentsText: string, firstOnly = false): string {
  const prefix = /^\s*\{\s*"questions"\s*:\s*\[/.exec(argumentsText)
  if (!prefix || argumentsText.length > 32_000) return ''
  const previews: string[] = []
  let depth = 0, quoted = false, escaped = false, start = -1, index = 0
  for (let position = prefix[0].length; position < argumentsText.length && index < 20; position++) {
    const char = argumentsText[position]
    if (quoted) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') quoted = false
      continue
    }
    if (char === '"') { quoted = true; continue }
    if (char === '[' && depth === 0 || char === ']' && depth === 0) break
    if (char === '{') { if (depth === 0) start = position; depth++ }
    else if (char === '}') {
      if (depth < 1) break
      depth--
      if (depth === 0) {
        try {
          const question = JSON.parse(argumentsText.slice(start, position + 1))
          const card = decodePhotoReviewCard(question.card)
          const labels = card?.options.map(option => option.label.normalize('NFKC').trim().toUpperCase()) || []
          const title = card?.title.normalize('NFKC').toUpperCase() || ''
          const choice = !!card && ['single_choice', 'multiple_choice'].includes(card.type)
          const indicated = choice ? [...title.matchAll(/\b[A-H](?:\s*(?:[,、]|以及|或者|或|和|与|及)\s*[A-H]){1,7}/g)].flatMap(match => match[0].match(/[A-H]/g) || []) : []
          const counts = choice ? [...title.matchAll(/([二三四五六七八2-8])\s*个?\s*选项|(?:以下|下列|上述|这些|所给(?:的)?)\s*([二三四五六七八2-8])\s*项\s*(?:中|里)/g)] : []
          const minimum = Math.max(0, ...counts.filter(match => {
            if (match[1]) return true
            const before = title.slice(0, match.index), after = title.slice(match.index! + match[0].length)
            return !/(?:数列|序列)\s*的?\s*$/.test(before) && !/^\s*[,，、]?\s*求/.test(after) && /(?:选择|选出|正确|错误|不正确)/.test(after.slice(0, 40))
          }).map(match => { const value = match[1] || match[2]; return ({ 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8 } as Record<string, number>)[value] || Number(value) }))
          const explicitlyComplete = indicated.every(label => labels.includes(label)) && labels.length >= minimum
          const contiguous = !labels.every(label => /^[A-Z]$/.test(label)) || labels.every((label, position) => label === String.fromCharCode(65 + position))
          if (contiguous && explicitlyComplete && PHOTO_PAGE_AGENT_TOOLS[0].decode({ questions: [question] }) && !PHOTO_PAGE_AGENT_TOOLS[0].validate?.({ questions: [question] }) && question.complete === true && Array.isArray(question.missing) && question.missing.length === 0 && card && validPhotoChoiceOptions(card.options) && (!['single_choice', 'multiple_choice'].includes(card.type) || card.options.length >= 2)) {
            const number = typeof question.questionNo === 'string' && question.questionNo.trim() && question.questionNo.length <= 80 ? question.questionNo : String(index + 1)
            previews[index] = [`第 ${number} 题`, card.title, ...card.options.map(option => `${option.label}. ${option.content}`)].join('\n')
          }
        } catch { /* Incomplete/malformed arguments never become a preview. */ }
        index++
      }
    }
  }
  const complete = previews.filter(Boolean)
  return firstOnly ? complete[0] || '' : complete.join('\n\n')
}

/** Extracts only independently closed, valid proposal objects from a streaming tool call. */
export function photoPageClosedQuestions(argumentsText: string): import('./photo-agent-tools').PhotoPageProposal[] {
  const prefix = /^\s*\{\s*"questions"\s*:\s*\[/.exec(argumentsText)
  if (!prefix || argumentsText.length > 32_000) return []
  const result: import('./photo-agent-tools').PhotoPageProposal[] = []
  let depth = 0, quoted = false, escaped = false, start = -1
  for (let position = prefix[0].length; position < argumentsText.length && result.length < 20; position++) {
    const char = argumentsText[position]
    if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue }
    if (char === '"') { quoted = true; continue }
    if ((char === '[' || char === ']') && depth === 0) break
    if (char === '{') { if (depth === 0) start = position; depth++ }
    else if (char === '}') {
      if (depth < 1) break
      if (--depth !== 0) continue
      try {
        const question = JSON.parse(argumentsText.slice(start, position + 1))
        const proposal = PHOTO_PAGE_AGENT_TOOLS[0].decode({ questions: [question] })
        if (!proposal || PHOTO_PAGE_AGENT_TOOLS[0].validate?.(proposal) || result.some(item => item.questionKey === question.questionKey)) break
        result.push(question)
      } catch { break }
    }
  }
  return result
}
