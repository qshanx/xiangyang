/**
 * Normalize presentation only; mathematical symbols keep their meaning.
 * Full-width ASCII is converted before punctuation handling, so a full-width
 * decimal point remains a decimal point. Do not use NFKC here: superscripts
 * and subscripts are meaningful in student answers.
 */
export function normalizeAnswer(value: string): string {
  return value
    .replace(/[！-～]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xFEE0))
    .replace(/\\(?:\(|\)|\[|\])|\$/g, '')
    .replace(/\s+/g, '')
    .replace(/。/g, '')
    .toLocaleLowerCase('zh-CN')
}
