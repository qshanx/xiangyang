import MarkdownIt from 'markdown-it'
import { extractMathDiagrams, restoreMathDiagrams } from './mathDiagram.ts'
import { extractMathExpressions, restoreMathExpressions } from './mathMarkdown.ts'
import { renderGeometryDiagram } from './geometryDiagram.ts'

const renderer = new MarkdownIt({ html: false, linkify: true, breaks: true })
const inlineRenderer = renderer as unknown as { renderInline(source: string): string }
const quoteBoundary = new WeakMap<object, number>()
// Markdown can misread ** between closing punctuation and a Han character.
// Only repair complete Chinese phrases. Leave code and escaped markers to Markdown.
renderer.inline.ruler.before('emphasis', 'coach_loose_strong', (state, silent) => {
  if (state.src[state.pos - 1] === '*' || !state.src.startsWith('**', state.pos)) return false
  const quoted = state.env?.coachReply
  if (quoted) {
    if (silent || ('linkLevel' in state && state.linkLevel)) return false
    if (state.src[state.pos + 2] !== '“' && !state.env?.coachTermBold) return false
  } else if (!state.env?.repairCoachBold || !/[ \t]/.test(state.src[state.pos + 2] ?? '')) return false
  const pattern = quoted
    ? /^\*\*(“[\p{L}\p{N} \t，。、！？；：‘’（）_-]+”|[\p{L}\p{N}]{1,24}（[\p{L}\p{N} \t、_-]{1,32}）|[\p{L}\p{N}“][\p{L}\p{N} \t“”‘’（），。、！？；：_-]{0,94}[。！？：；，])\*\*(?!\*)/u
    : /^\*\*[ \t]+([^*\\\r\n`<>\[\]]+?)\*\*(?!\*)/
  const source = state.src.slice(state.pos, state.posMax)
  // In a desktop explanation a quotation can begin a longer expression.
  // Markdown otherwise treats ** between a Han character and “ as a closer.
  const match = pattern.exec(source) ?? (quoted && state.env?.coachTermBold
    ? /^\*\*(“[\p{L}\p{N} \t，。、！？；：‘’（）_-]{1,48}”\p{Script=Han}(?:[\p{L}\p{N} \t，、‘’（）_-]{0,42}[\p{L}\p{N}）])?)\*\*(?!\*)/u.exec(source)
    : null)
  const text = match?.[1].trim()
  if (!match || !text) return false
  if (quoted) {
    // Formula markers are restored after Markdown. Admit their underscores
    // only for real inline formulas, never for arbitrary emphasis or links.
    const count = state.env?.formulaCount
    if (text.includes('_') && (!state.env?.coachTermBold || typeof count !== 'number'
      || text.replace(/XY_MATH_EXPRESSION_(\d+)/g, (token, i) => Number(i) < count ? '' : token).includes('_'))) return false
    const after = state.src.slice(state.pos + match[0].length, state.posMax)
    const complete = state.env?.coachTermBold && (text.includes('_') || text.startsWith('“')) && (!after || /^\s/.test(after))
    if (!complete && !/^\p{Script=Han}/u.test(after) && !(state.env?.coachTermBold && /^[，。！？、；：（]/.test(after))) return false
    // In 看**甲**“中间”**乙**, the first ** of the match already closes 甲.
    // Let Markdown decide, without re-pairing earlier repaired quotes.
    const prefix = state.src.slice(quoteBoundary.get(state) ?? 0, state.pos + 2)
    if (prefix.indexOf('**') < prefix.length - 2 && inlineRenderer.renderInline(prefix).endsWith('</strong>')) {
      quoteBoundary.set(state, state.pos + 2)
      return false
    }
    quoteBoundary.set(state, state.pos + match[0].length)
  }
  if (!silent) {
    state.push('strong_open', 'strong', 1)
    state.push('text', '', 0).content = text
    state.push('strong_close', 'strong', -1)
  }
  state.pos += match[0].length
  return true
})
// In coach replies, let Markdown pair valid ** first. Otherwise a closing
// marker followed by whitespace can consume the next opening marker.
renderer.core.ruler.after('inline', 'coach_reply_text', state => {
  if (!state.env?.coachReply) return
  const repair = state.env.repairCoachBold
  for (const [index, block] of state.tokens.entries()) {
    if (block.type !== 'inline' || !block.children) continue
    // At the live edge **word* is parsed as literal * followed by italics.
    // Preview just its text until the closing star arrives. Never edit source.
    const lines = state.env.sourceLines
    if (state.env.streaming && state.env.coachTermBold && Array.isArray(lines) && block.map?.[1] === lines.length) {
      const [lead, open, word, close] = block.children.slice(-4)
      const split = lead?.type === 'text' && lead.content.endsWith('*') && open?.type === 'em_open'
        && open.markup === '*' && word?.type === 'text' && close?.type === 'em_close' && close.markup === '*'
      const tail = split ? lead : block.children[block.children.length - 1]
      if (tail?.type === 'text') {
        const raw = split ? lead.content + '*' + word.content + '*' : tail.content
        // Each short inline formula expands to a long temporary marker. Count
        // it as one symbol at the live edge, then restore the untouched token.
        // After closing punctuation preview Chinese emphasis, without hiding powers such as (x+1)**n.
        const preview = raw.replace(/(^|[\s\p{Script=Han}，。！：；、（“‘—]|[\p{Pe}\p{Pf}](?=\*{1,2}(?:$|[\p{Script=Han}“])))\*(?:\*(?:([\p{L}\p{N}“][^*\x60<>\\\n]{0,511})\*?)?)?$/u,
          (full: string, boundary: string, phrase = '') => {
            const length = phrase.replace(/XY_MATH_EXPRESSION_(\d+)/g,
              (marker: string, i: string) => Number(i) < Number(state.env?.formulaCount) ? 'x' : marker).length
            return length <= 96 ? boundary + phrase : full
          })
        if (raw !== preview && block.content.endsWith(raw)) {
          tail.content = preview
          if (split) block.children.splice(-3)
        }
      }
    }
    const cell = state.tokens[index - 1]?.type === 'td_open'
    if (!cell && !repair) continue
    block.children = block.children.flatMap(token => {
      if (token.type !== 'text') return [token]
      const parts: Array<typeof token> = []
      let offset = 0
      const append = (value: string) => {
        if (value) parts.push(Object.assign(new state.Token('text', '', 0), { content: value, level: token.level }))
      }
      for (const match of token.content.matchAll(/<br ?\/?>|(?<!\*)\*\*([ \t][^*\\\r\n`<>\[\]]+?)\*\*(?!\*)/gi)) {
        const raw = match[1]
        if (raw ? !repair || !raw.trim() : !cell) continue
        append(token.content.slice(offset, match.index))
        if (raw) {
          const word = raw.trim()
          const start = raw.indexOf(word)
          append(raw.slice(0, start))
          parts.push(new state.Token('strong_open', 'strong', 1))
          append(word)
          parts.push(new state.Token('strong_close', 'strong', -1))
          append(raw.slice(start + word.length))
        } else {
          // Only a literal, attribute-free separator in a data cell. HTML stays off.
          parts.push(new state.Token('coach_cell_break', 'br', 0))
        }
        offset = match.index! + match[0].length
      }
      if (!offset) return [token]
      append(token.content.slice(offset))
      return parts
    })
  }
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

/**
 * Single presentation boundary for model-authored teaching content.
 * Raw HTML stays disabled; supported rich blocks are parsed before Markdown
 * and restored only from the platform-owned renderers.
 */
export function renderRichMarkdown(source: string, streaming = false, { repairCoachBold = false, preserveQuestionNumbers = false, preserveTableCells = false, coachReply = false, coachTermBold = false } = {}): string {
  if (!source) return ''
  const diagrams = extractMathDiagrams(source)
  const math = extractMathExpressions(diagrams.markdown)
  const env = { formulaCount: math.expressions.length, sourceLines: math.markdown.split('\n'), streaming, repairCoachBold, preserveQuestionNumbers, coachReply, coachTermBold }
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
export function renderStreamingMarkdown(source: string, options?: { repairCoachBold?: boolean; preserveTableCells?: boolean; coachReply?: boolean }): string {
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
