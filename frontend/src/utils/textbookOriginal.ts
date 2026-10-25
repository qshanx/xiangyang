import { extractMathExpressions, restoreMathExpressions } from './mathMarkdown.ts'

/** Textbook transcription is literal text, not model-authored Markdown. */
export function renderTextbookOriginal(source: string): string {
  const math = extractMathExpressions(source || '')
  const escaped = math.markdown.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\n/g, '<br>')
  return restoreMathExpressions(escaped, math.expressions)
}
