import MarkdownIt from 'markdown-it'
import { extractMathDiagrams, restoreMathDiagrams } from './mathDiagram.ts'
import { extractMathExpressions, restoreMathExpressions } from './mathMarkdown.ts'
import { renderGeometryDiagram } from './geometryDiagram.ts'

const renderer = new MarkdownIt({ html: false, linkify: true, breaks: true })
// A model may put horizontal whitespace after the opening **. Repair only
// paired plain text in coach replies, at the inline parser boundary (not in code).
renderer.inline.ruler.before('emphasis', 'coach_loose_strong', (state, silent) => {
  if (!state.env?.repairCoachBold || state.src[state.pos - 1] === '*'
    || !state.src.startsWith('**', state.pos) || !/[ \t]/.test(state.src[state.pos + 2] ?? '')) return false
  const match = /^\*\*[ \t]+([^*\\\r\n`<>\[\]]+?)\*\*(?!\*)/.exec(state.src.slice(state.pos, state.posMax))
  const text = match?.[1].trim()
  if (!match || !text) return false
  if (!silent) {
    state.push('strong_open', 'strong', 1)
    state.push('text', '', 0).content = text
    state.push('strong_close', 'strong', -1)
  }
  state.pos += match[0].length
  return true
})
renderer.core.ruler.after('inline', 'original_question_numbers', state => {
  if (!state.env?.preserveQuestionNumbers) return

  for (let index = state.tokens.length - 1; index >= 0; index--) {
    const item = state.tokens[index]!
    if (item.type !== 'list_item_open' || !item.info) continue

    const label = new state.Token('text', '', 0)
    label.content = `${item.info}${item.markup} `
    const firstInline = state.tokens[index + 2]
    if (firstInline?.type === 'inline' && firstInline.level === item.level + 2 && firstInline.children) {
      firstInline.children.unshift(label)
    } else {
      const number = new state.Token('inline', '', 0)
      number.children = [label]
      state.tokens.splice(index + 1, 0, number)
    }
  }
})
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
export function renderRichMarkdown(source: string, streaming = false, { repairCoachBold = false, preserveQuestionNumbers = false, preserveTableCells = false } = {}): string {
  if (!source) return ''
  const diagrams = extractMathDiagrams(source)
  const math = extractMathExpressions(diagrams.markdown)
  const env = { sourceLines: math.markdown.split('\n'), streaming, repairCoachBold, preserveQuestionNumbers }
  let markdown: string
  if (preserveTableCells && math.markdown.includes('|')) {
    // markdown-it pads short rows and discards excess cells. Only a controlled block
    // needs to reject that loss. Its token map already excludes code and masks math.
    const tokens = renderer.parse(math.markdown, env)
    let width = 0
    for (const token of tokens) {
      if (token.type === 'table_open') width = 0
      if (token.type === 'th_open') width++
      if (token.type !== 'tr_open' || !width || !token.map) continue
      const row = env.sourceLines[token.map[0]].trim().split(/(?<!\\)\|/)
      if (row[0] === '') row.shift()
      if (row.at(-1) === '') row.pop()
      if (row.length !== width) return '<pre>' + renderer.utils.escapeHtml(source) + '</pre>'
    }
    markdown = renderer.renderer.render(tokens, renderer.options, env)
  } else markdown = renderer.render(math.markdown, env)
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
export function renderStreamingMarkdown(source: string, options?: { repairCoachBold?: boolean; preserveTableCells?: boolean }): string {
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
  return renderRichMarkdown(opening < 0 ? source : source.slice(0, opening), true, options)
}
