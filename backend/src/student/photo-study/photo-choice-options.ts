export const PHOTO_CHOICE_OPTIONS_ERROR = '单题选项不完整、重复或超过8项，请核对题目范围后重新识别'
export const PHOTO_CHOICE_ANSWER_ERROR = '参考答案与选项标签或题型不匹配，请重新核对'

export function validPhotoChoiceAnswer(card: { type: string; options: { label: string }[] }, answer: unknown): boolean {
  if (!['choice', 'single_choice', 'multiple_choice'].includes(card.type)) return true
  const labels = typeof answer === 'string' ? answer.toUpperCase().split(/[,，、\s]+/).filter(Boolean) : []
  return labels.length > 0 && new Set(labels).size === labels.length
    && (card.type === 'multiple_choice' || labels.length === 1)
    && labels.every(label => card.options.some(option => option.label.toUpperCase() === label))
}

/** A photo card holds one answerable task; never hide mixed tasks by truncating or deduplicating options. */
export function validPhotoChoiceOptions(options: unknown): boolean {
  if (!Array.isArray(options) || options.length > 8) return false
  const labels = options.map(option => typeof option?.label === 'string' ? option.label.trim().toUpperCase() : '')
  return labels.every(Boolean) && new Set(labels).size === labels.length
    && options.every(option => typeof option?.content === 'string' && !!option.content.trim())
}
