export const PHOTO_CHOICE_OPTIONS_ERROR = '单题选项不完整、重复或超过8项，请核对题目范围后重新识别'

/** A photo card holds one answerable task; never hide mixed tasks by truncating or deduplicating options. */
export function validPhotoChoiceOptions(options: unknown): boolean {
  if (!Array.isArray(options) || options.length > 8) return false
  const labels = options.map(option => typeof option?.label === 'string' ? option.label.trim().toUpperCase() : '')
  return labels.every(Boolean) && new Set(labels).size === labels.length
    && options.every(option => typeof option?.content === 'string' && !!option.content.trim())
}
