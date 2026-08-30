import MarkdownIt from 'markdown-it'
import { extractMathDiagrams, restoreMathDiagrams } from './mathDiagram.ts'
import { extractMathExpressions, restoreMathExpressions } from './mathMarkdown.ts'

const renderer = new MarkdownIt({ html: false, linkify: true, breaks: true })

/**
 * Single presentation boundary for model-authored teaching content.
 * Raw HTML stays disabled; supported rich blocks are parsed before Markdown
 * and restored only from the platform-owned renderers.
 */
export function renderRichMarkdown(source: string): string {
  if (!source) return ''
  const diagrams = extractMathDiagrams(source)
  const math = extractMathExpressions(diagrams.markdown)
  const markdown = renderer.render(math.markdown)
  return restoreMathDiagrams(
    restoreMathExpressions(markdown, math.expressions),
    diagrams.diagrams,
  )
}
