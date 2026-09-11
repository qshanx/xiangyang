import MarkdownIt from 'markdown-it'
import { extractMathDiagrams, restoreMathDiagrams } from './mathDiagram.ts'
import { extractMathExpressions, restoreMathExpressions } from './mathMarkdown.ts'
import { renderGeometryDiagram } from './geometryDiagram.ts'

const renderer = new MarkdownIt({ html: false, linkify: true, breaks: true })
const defaultFence = renderer.renderer.rules.fence!
renderer.renderer.rules.fence = (tokens, index, options, env, self) => {
  const token = tokens[index]
  if (!['geometry', 'geometry-dsl', 'geom'].includes(token.info.trim().toLowerCase())) return defaultFence(tokens, index, options, env, self)
  const lastLine = env.sourceLines?.[(token.map?.[1] ?? 0) - 1]?.trim() ?? ''
  const closed = lastLine.length >= token.markup.length && [...lastLine].every(char => char === token.markup[0])
  if (!closed) return `<p class="geometry-diagram-status" role="status">${env.streaming ? '正在绘制图示…' : '图示未完成，请让老师重新绘制。'}</p>`
  return renderGeometryDiagram(token.content)
}
const inlineRenderer = renderer as unknown as { renderInline(source: string): string }

/**
 * Single presentation boundary for model-authored teaching content.
 * Raw HTML stays disabled; supported rich blocks are parsed before Markdown
 * and restored only from the platform-owned renderers.
 */
export function renderRichMarkdown(source: string, streaming = false): string {
  if (!source) return ''
  const diagrams = extractMathDiagrams(source)
  const math = extractMathExpressions(diagrams.markdown)
  const markdown = renderer.render(math.markdown, { sourceLines: math.markdown.split('\n'), streaming })
  return restoreMathDiagrams(
    restoreMathExpressions(markdown, math.expressions),
    diagrams.diagrams,
  )
}

/** Safe inline renderer for compact model-authored fields such as question cards. */
export function renderRichInline(source: string): string {
  if (!source) return ''
  const math = extractMathExpressions(source)
  return restoreMathExpressions(inlineRenderer.renderInline(math.markdown), math.expressions)
}

/** Hide only an unfinished math expression while the model is still writing it. */
export function renderStreamingMarkdown(source: string): string {
  let code = '', closing = '', opening = -1
  for (const match of source.matchAll(/```|`|\$\$|\$|\\\(|\\\)|\\\[|\\\]/g)) {
    const token = match[0]
    if (code) { if (token === code) code = ''; continue }
    if (closing) {
      if (token === closing) { closing = ''; opening = -1 }
      continue
    }
    if (token === '```' || token === '`') { code = token; continue }
    if (token === '$' || token === '$$' || token === '\\(' || token === '\\[') {
      closing = token === '\\(' ? '\\)' : token === '\\[' ? '\\]' : token
      opening = match.index!
    }
  }
  return renderRichMarkdown(opening < 0 ? source : source.slice(0, opening), true)
}
