import { chart, decorateTree } from './coachCharts'
import { element, metrics, readData } from './coachData'
import { renderRichMarkdown, renderStreamingMarkdown } from './richMarkdown'
import { COACH_COMPONENT_VERSION } from '../modules/coach-agent-ui'

export function componentHeaders(enabled: boolean): Record<string, string> {
  return enabled ? { 'X-Coach-Components': COACH_COMPONENT_VERSION } : {}
}

type Options = { enabled: boolean; autoLayout?: boolean; allowData?: boolean; input?: string; streaming?: boolean; repairCoachBold?: boolean }
type Part = { text: string; id?: string; spec?: string; wrapped?: boolean }

// A pair of Markdown reference definitions is invisible to older Markdown readers.
// An ID only binds its own enclosed source, never another message or a DOM selector.
function partsOf(source: string, streaming = false) {
  const parts: Part[] = []
  const seen = new Set<string>(), duplicate = new Set<string>()
  let pending: Part | undefined, depth = 0, fence = '', unknown = false
  let lines: string[] = []
  const flush = (part?: Part, wrapped = unknown) => {
    if (lines.length) parts.push({ ...part, wrapped, text: lines.join('\n') })
    lines = []
  }
  const all = source.split(/\r?\n/)
  for (const [i, line] of all.entries()) {
    if (fence) {
      if (line.trim().length >= fence.length && [...line.trim()].every(c => c === fence[0])) fence = ''
      lines.push(line)
      continue
    }
    fence = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1] || ''
    const last = i === all.length - 1
    if (last && streaming && /^ {0,3}\[xy?$/.test(line)) continue
    if (!/^ {0,3}\[xy\d/.test(line)) {
      lines.push(line)
      continue
    }
    const end = /^ {0,3}\[xy1-([a-z][a-z0-9]{0,15})-end\]: #xy\s*$/.exec(line)
    const start = line.length <= 1024 && /^ {0,3}\[xy1-([a-z][a-z0-9]{0,15})\]: #xy '([^']+)'\s*$/.exec(line)
    if (start) {
      if (!depth++) flush()
      const id = start[1]
      if (seen.has(id)) duplicate.add(id)
      seen.add(id)
      pending = depth === 1 && seen.size <= 12 ? { id, text: '', spec: start[2] } : undefined
    } else if (end && depth) {
      if (!--depth) {
        flush(end[1] === pending?.id ? pending : undefined, true)
        pending = undefined
      }
    } else if (/^ {0,3}\[xy\d+-[^\]\r\n]*\]:\s*#xy(?:\s|$)/.test(line)
      || last && (streaming || depth > 0) && /^ {0,3}\[xy\d+(?:-[a-z0-9-]*)?(?:\]:? ?#?x?y?)?$/.test(line)) {
      // Preserve the boundary even if the header is too long or its version is unknown.
      if (!depth) {
        flush()
        unknown = !/-end\]:/.test(line)
      }
      pending = undefined
    } else lines.push(line)
  }
  flush(undefined, depth > 0 || unknown)
  return parts.map(part => part.id && duplicate.has(part.id) ? { text: part.text, wrapped: true } : part)
}

type Spec = Record<string, unknown>
function fields(spec: Spec, names: string[]) {
  return Object.keys(spec).every(key => key === 'type' || names.includes(key))
}
function index(n: unknown, limit: number): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < limit
}
function indices(value: unknown, limit: number): value is number[] {
  return Array.isArray(value) && value.length <= limit && new Set(value).size === value.length && value.every(v => index(v, limit))
}

function decorateTable(table: HTMLTableElement, spec: Spec) {
  const { style, border = 'auto', rows = [], cols = [], cells = [], groups = [], align = [], header = false } = spec
  const h = table.rows.length - 1, w = table.rows[0]?.cells.length
  if (!fields(spec, ['style', 'border', 'rows', 'cols', 'cells', 'groups', 'align', 'header'])
    || typeof style !== 'string' || !['horizontal', 'full_border', 'striped', 'grouped'].includes(style)
    || typeof border !== 'string' || !['auto', 'outer', 'rows', 'all'].includes(border)
    || !w || w > 16 || h < 1 || h > 100 || typeof header !== 'boolean'
    || !indices(rows, h) || !indices(cols, w) || !indices(groups, h)
    || (style === 'grouped' ? groups[0] !== 0 || groups.some((n, i) => i > 0 && n <= groups[i - 1]) : groups.length)
    || !Array.isArray(align) || (align.length !== 0 && align.length !== w)
    || !align.every(v => typeof v === 'string' && ['left', 'right', 'center'].includes(v))
    || !Array.isArray(cells) || cells.length > 32
    || !cells.every(v => Array.isArray(v) && v.length === 2 && index(v[0], h) && index(v[1], w))
    || new Set(cells.map(v => v.join(','))).size !== cells.length) return false

  const scope = border === 'auto' ? (style === 'full_border' ? 'all' : 'auto') : border
  table.classList.add('xy-table', 'xy-' + style, 'xy-border-' + scope)
  table.tabIndex = 0
  if (header) table.classList.add('xy-header')
  // Indices are zero-based, excluding the one header row. Group starts partition the body.
  for (const [i, row] of Array.from(table.rows).entries()) {
    if (groups.includes(i - 1)) row.classList.add('xy-group')
    for (const [j, cell] of Array.from(row.cells).entries()) {
      if (i && (rows.includes(i - 1) || cols.includes(j) || cells.some(([r, c]) => r === i - 1 && c === j))) cell.classList.add('xy-emphasis')
      if (align[j]) {
        cell.removeAttribute('style') // Markdown column alignment yields to an explicit, validated enum.
        cell.classList.add('xy-' + align[j])
      }
      if (/^[+−-]?\d[\d,.]*(?:%|‰)?$/.test(cell.textContent?.trim() || '')) cell.classList.add('xy-number')
    }
  }
  return true
}

function cards(body: DocumentFragment, spec: Spec) {
  const { layout = 'stack', kind } = spec
  if (!fields(spec, ['kind', 'layout']) || typeof kind !== 'string' || typeof layout !== 'string'
    || !['knowledge', 'formula', 'example', 'contrast', 'mistake', 'result'].includes(kind)
    || !['stack', 'compare', 'grid'].includes(layout) || body.querySelector('li li li li li')) return false
  const grid = element('div', 'xy-cards xy-' + layout)
  let card = element('section', 'xy-card xy-' + kind)
  for (const node of Array.from(body.children)) {
    if (node.tagName === 'HR') {
      if (!card.childElementCount) return false
      grid.append(card)
      card = element('section', 'xy-card xy-' + kind)
    } else {
      if (!/^(H[1-6]|P|UL|OL|TABLE|BLOCKQUOTE|SPAN)$/.test(node.tagName)) return false
      card.append(node)
    }
  }
  if (!card.childElementCount) return false
  grid.append(card)
  if (grid.childElementCount > 6 || (layout === 'compare' && grid.childElementCount !== 2)) return false
  body.replaceChildren(grid)
  return true
}

function decorate(body: DocumentFragment, spec: Spec, data: ReturnType<typeof readData>) {
  if (spec.type === 'cards') return cards(body, spec)
  if (spec.type === 'metrics' && fields(spec, ['source'])
    || spec.type === 'chart' && fields(spec, ['source', 'kind'])) {
    if (!data) return false
    const panel = spec.type === 'chart' ? chart(data, spec.kind) : metrics(data)
    if (!panel) return false
    body.replaceChildren(panel)
    return true
  }
  const root = body.firstElementChild
  if (!root || body.children.length !== 1) return false
  if (spec.type === 'tree' && fields(spec, [])) return decorateTree(root)
  if (spec.type === 'table' && root instanceof HTMLTableElement) return decorateTable(root, spec)
  if (spec.type === 'list' && ['UL', 'OL'].includes(root.tagName) && fields(spec, ['style'])
    && (spec.style === 'grouped' || spec.style === 'items') && root.querySelectorAll('li').length <= 80
    && !root.querySelector('li li li li li')) {
    root.classList.add('xy-list', 'xy-' + spec.style)
    return true
  }
  return false
}

function decodeSpec(raw?: string): Spec | undefined {
  if (!raw) return
  try {
    const spec = JSON.parse(raw)
    if (spec && typeof spec === 'object' && !Array.isArray(spec)) return spec
  } catch { /* Keep the original body when metadata is malformed. */ }
}

// Only reshape existing top-level blocks. Never infer a fact, a chart or a source.
function naturalLayout(html: string, input: string): string {
  const compare = /分不清|区分|辨别|辨析|区别|不同|差异|对比|比较|异同|容易混|怎么分|如何分/.test(input)
  const steps = /怎么解|如何解|怎么做|怎么算|解题|步骤|推导|解方程|分解因式|证明/.test(input)
  if (!html.includes('<table') && !compare && !html.includes('<ol')) return html

  const template = document.createElement('template')
  template.innerHTML = html
  const blocks = Array.from(template.content.children)
  for (const block of blocks) {
    if (block instanceof HTMLTableElement && block.rows.length >= 3 && block.rows[0].cells.length >= 2) {
      if (decorateTable(block, { style: 'full_border', header: true })) block.classList.add('xy-auto-table')
    } else if (block.matches('ol') && block.childElementCount >= 2 && block.childElementCount <= 80
      && !block.querySelector('ol,ul') && (steps || /第[一1]步/.test(block.textContent || ''))) {
      block.classList.add('xy-list', 'xy-items')
    }
  }
  if (compare) pairDefinitions(blocks, input)
  return template.innerHTML
}

function pairDefinitions(blocks: Element[], input: string) {
  for (const block of blocks) {
    const list = block.matches('ul')
    const next = block.nextElementSibling
    const pair = list ? Array.from(block.children) : block.matches('p') && next?.matches('p') ? [block, next] : []
    if (pair.length !== 2 || pair.some(part => part.querySelector('ol,ul,pre,table,code,br'))) continue
    const labels = pair.map(part => /^([^：:，。！？\n]{1,20})[：:]\s*\S/.exec(part.textContent?.trim() || '')?.[1].trim())
    if (labels[0] === labels[1] || !labels.every(label => label && input.includes(label))) continue

    const grid = element('div', 'xy-cards xy-compare')
    block.before(grid)
    for (const part of pair) {
      const card = element('section', 'xy-card xy-contrast')
      if (list) card.append(...Array.from(part.childNodes))
      else card.append(part)
      grid.append(card)
    }
    if (list) block.remove()
    return
  }
}

export function renderCoachMarkdown(source: string, options: Options): string {
  const render = (text: string, preserveTableCells = false) => {
    const config = { coachReply: true, repairCoachBold: options.repairCoachBold, preserveTableCells }
    return options.streaming ? renderStreamingMarkdown(text, config) : renderRichMarkdown(text, false, config)
  }
  if (!source.includes('[xy')) {
    if (!options.autoLayout || !options.enabled || options.streaming || !options.input
      || source.length > 12000 || source.includes('#xy')) return render(source)
    return naturalLayout(render(source, true), options.input)
  }
  return partsOf(source, options.streaming).map(part => {
    const html = render(part.text, part.wrapped)
    if (!part.wrapped) return html
    const spec = part.text.length <= 12000 ? decodeSpec(part.spec) : undefined
    const numeric = spec?.type === 'metrics' || spec?.type === 'chart'
    const allowed = options.enabled && spec && (!numeric || options.allowData !== false)

    // Check provenance even for disabled, malformed, interrupted and historical blocks.
    // The only HTML input is the existing trusted Markdown renderer.
    const template = document.createElement('template')
    template.innerHTML = html
    const body = template.content
    const data = numeric ? readData(body, spec.source, options.input) : undefined
    if (data?.source !== 'input') {
      for (const title of body.querySelectorAll('h4')) {
        const content = title.textContent ?? ''
        const label = content.replace(/^用户提供\s*·\s*/, '数据来源待确认 · ')
        if (label !== content) title.textContent = label
      }
      // A malformed table is shown verbatim rather than dropping its excess cells.
      const raw = body.firstElementChild
      if (raw?.tagName === 'PRE' && !raw.children.length) {
        raw.textContent = raw.textContent?.replace(/^(\s*####\s+)用户提供\s*·\s*/gm, '$1数据来源待确认 · ') ?? ''
      }
    }
    const fallback = template.innerHTML
    return allowed && spec && decorate(body, spec, data) ? template.innerHTML : fallback
  }).join('')
}
