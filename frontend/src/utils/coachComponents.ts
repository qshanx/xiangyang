import { chart, decorateTree } from './coachCharts'
import { element, emphasizeScore, metrics, readData, scoreSeries } from './coachData'
import { renderRichMarkdown, renderStreamingMarkdown } from './richMarkdown'
import { extractMathDiagrams } from './mathDiagram'
import { declinesCoachGraphics, onlyTable, prefersPlain, COACH_COMPONENT_VERSION, COACH_SCENE_VERSION, decodeCoachAgentUi, maskSceneDeclarations } from '../modules/coach-agent-ui'

export function componentHeaders(enabled: boolean, desktop = false): Record<string, string> {
  if (!enabled) return {}
  return { 'X-Coach-Components': COACH_COMPONENT_VERSION, ...(desktop ? { 'X-Coach-Figures': COACH_SCENE_VERSION } : {}) }
}

type Options = { enabled: boolean; fullReply?: string; agentUi?: unknown; autoLayout?: boolean; allowData?: boolean; input?: string; streaming?: boolean; repairCoachBold?: boolean }
type Part = { text: string; standalone?: boolean; id?: string; spec?: string; wrapped?: boolean }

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
  const singleMarker = source.indexOf('[xy') === source.lastIndexOf('[xy')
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
    // A complete, self-contained scene has a distinct, reserved
    // marker. Never infer its end from a missing close on a paired block.
    const standalone = singleMarker && !depth && line.length <= 1024
      && /^ {0,3}\[xy1-scene-inline\]: #xy '([^']+)'\s*$/.exec(line)
    if (standalone) {
      flush()
      parts.push({ text: '', spec: standalone[1], standalone: true, wrapped: true })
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

function decorateList(root: Element, style: unknown) {
  if (!root.matches('ul,ol') || (style !== 'grouped' && style !== 'items')
    || root.querySelectorAll('li').length > 80 || root.querySelector('li li li li li')) return false
  root.classList.add('xy-list', 'xy-' + style)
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
  if (spec.type === 'list' && fields(spec, ['style'])) return decorateList(root, spec.style)
  return false
}

function decodeSpec(raw?: string): Spec | undefined {
  if (!raw) return
  try {
    const spec = JSON.parse(raw)
    if (spec && typeof spec === 'object' && !Array.isArray(spec)) return spec
  } catch { /* Keep the original body when metadata is malformed. */ }
}

// Reuse the registered read-only renderers. Keep the original table selectable
// and copyable, even when the student also asked for a chart.
// A request for comparison cards can limit the contents to text and formulas.
// This exception never enables other components or automatic layout.
function requestsFormulaCards(input: string) {
  const text = input.replace(/\s+/g, '')
  const rest = text.replace(/只用文字(?:和|及|与|、)(?:数学)?公式/, '')
  if (rest === text || prefersPlain(rest) || rest.includes('提示')) return false
  const requested = /(?:用|给我?|给出|生成|做成|制作|做|提供|展示|整理成|想看|需要|输出)(?:一组|一对|两张|两个|2张)?(?:左右)?(?:并排)?的?对[比照]卡/
  const declined = /(?:不|别|勿|没|禁止|取消|无需|无须|拒绝)[^，,。.!！?？；;]{0,16}卡|卡片?(?:就|也|还是|请)?(?:不|别|取消|算了|去掉|省略|删掉|免了)/
  return requested.test(text) && !declined.test(text)
}

function dataPanel(table: HTMLTableElement, input: string, automatic: boolean) {
  if (declinesCoachGraphics(input) || onlyTable.test(input)) return
  const kinds = [
    /柱状图|条形图/.test(input) && 'bar',
    /折线图/.test(input) && 'line',
    /饼图|环形图/.test(input) && 'pie',
    /指标卡|成绩卡|分数卡/.test(input) && 'metrics',
  ].filter(Boolean)
  if (kinds.length > 1 || (!automatic && !kinds.length)) return
  const heading = table.previousElementSibling
  let data: ReturnType<typeof readData>
  if (heading?.matches('h2,h3,h4') && !heading.childElementCount) {
    const source = document.createDocumentFragment()
    const title = (heading.textContent || '').trim().replace(/^用户提供\s*·\s*/, '')
    source.append(element('h4', '', '用户提供 · ' + title), table.cloneNode(true))
    data = readData(source, 'input', input)
  }
  if (!data && (!kinds.length || kinds[0] === 'bar')) data = scoreSeries(table, input)
  if (!data) return
  // Only infer the shape of an already verified dataset, never its meaning,
  // denominator or status. Plain two-value comparisons need no second view.
  if (!kinds.length && data.rows.length < 3 && data.columns.length < 6) return
  const kind = kinds[0] || (data.columns.length === 6 ? 'metrics' : data.columns[0] === '时间' ? 'line' : 'bar')
  const panel = kind === 'metrics' ? metrics(data) : chart(data, kind)
  if (panel) table.after(panel)
}

function naturalLayout(html: string, input: string, allowData: boolean, unique: boolean): string {
  if (!/<(?:table|ol|ul|p)\b/.test(html)) return html
  const tableOnly = onlyTable.test(input)
  const group = /分组|分类清单/.test(input)

  const template = document.createElement('template')
  template.innerHTML = html
  const blocks = Array.from(template.content.children)
  const tableCount = template.content.querySelectorAll('table').length
  const singleTable = unique && tableCount === 1
  for (const block of blocks) {
    if (block instanceof HTMLTableElement && block.rows.length >= 2 && block.rows[0].cells.length >= 2) {
      if (block.rows.length === 2 && !/[绿蓝红]|指标卡|成绩卡|分数卡/.test(input)) continue
      if (!decorateTable(block, { style: 'full_border', header: true })) continue
      block.classList.add('xy-auto-table')
      if (singleTable && allowData) dataPanel(block, input, true)
      continue
    }
    if (tableOnly || !block.matches('ul,ol')) continue
    if (!group && !declinesCoachGraphics(input) && decorateTree(block)) continue
    if (block.childElementCount < 2) continue
    if (group) decorateList(block, 'grouped')
    else if (block.matches('ol')
      && (block.querySelector('.katex') || Array.from(block.children).every(li => (li.textContent?.trim().length ?? 0) >= 4))) {
      decorateList(block, 'items')
    } else if (block.matches('ul') && block.childElementCount >= 3
      && Array.from(block.children).every(li => li.firstElementChild?.matches('strong:first-child') && /[：:]/.test(li.textContent || ''))) {
      decorateList(block, 'grouped')
    }
  }
  if (unique && tableCount <= 1) emphasizeScore(template.content, input)
  if (!group && !tableOnly && !declinesCoachGraphics(input)) pairDefinitions(blocks, input)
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

function compatibleWithScene(fullReply: string, agentUi: unknown) {
  if (fullReply.length > 12000 || fullReply.indexOf('[xy') !== fullReply.lastIndexOf('[xy')) return false
  if (/^ {0,3}(?:\x60{3,}|~{3,})\s*(?:math-diagram|geometry|geom)\b/im.test(fullReply)) return false
  // The legacy renderer also recognizes bare and unlabelled JSON.
  const prose = fullReply.replace(/^ {0,3}\[xy1-scene-inline\]:.*$/gm, '')
  if (prose.includes('{') && extractMathDiagrams(prose).diagrams.length) return false
  if (agentUi == null) return true
  const ui = decodeCoachAgentUi(agentUi)
  return ui?.presentations.every(card => card.blocks.every(block => block.type === 'steps' || block.type === 'flow')) ?? false
}

function hasOtherData(text: string) {
  return text.includes('|') || (text.includes('分') && /\d/.test(text))
}

export function renderCoachMarkdown(source: string, options: Options): string {
  const answer = renderCoachBody(source, options)
  if (!options.agentUi || !options.enabled || !options.autoLayout || options.allowData === false || options.streaming ||
      !options.input?.trim() || prefersPlain(options.input) || onlyTable.test(options.input) || declinesCoachGraphics(options.input) ||
      !source.trim() || source.includes('[AI_COACH_QUESTION]')) return answer
  const reference = decodeCoachAgentUi(options.agentUi)?.illustration
  if (!reference) return answer
  // Only the owner's saved UI can identify a private illustration. Never
  // recognize a model's URL, a user-supplied tag or an example in the text.
  const slot = document.createElement('div')
  slot.dataset.coachIllustration = reference
  // Keep the verified reading, figure and optional original explanation
  // contiguous. A late image must not become part of that explanation.
  return answer.includes('<div data-coach-scene=') ? slot.outerHTML + answer : answer + slot.outerHTML
}

function renderCoachBody(source: string, options: Options): string {
  const request = options.enabled && options.autoLayout ? options.input : undefined
  const plain = !!request && prefersPlain(request)
  const render = (text: string, preserveTableCells = false) => {
    const config = { coachReply: true, coachTermBold: options.enabled && options.autoLayout,
      repairCoachBold: options.repairCoachBold, preserveTableCells }
    if (!options.streaming) return renderRichMarkdown(text, false, config)
    const html = renderStreamingMarkdown(text, config)
    if (!request || plain || !html.includes('&lt;') || !/[绿蓝红]/.test(request)) return html
    const template = document.createElement('template')
    template.innerHTML = html
    emphasizeScore(template.content, request, true)
    return template.innerHTML
  }
  const input = !options.streaming && source.length <= 12000 && !plain ? request : undefined
  // The tool renders each side independently. Never attribute the same request
  // to multiple tables before and after the tool in a single answer.
  const rest = options.fullReply?.replace(source, '') ?? ''
  const unique = !hasOtherData(rest)
  if (!source.includes('[xy')) {
    if (!input || source.includes('#xy')) return render(source)
    return naturalLayout(render(source, true), input, options.allowData !== false, unique)
  }
  const parts = partsOf(maskSceneDeclarations(source, []), options.streaming)
  // A scene is local to one explicit declaration. Never infer geometry from
  // the question, modify the prose, or combine a split or pending tool turn.
  const scene = parts.find(part => part.standalone)
  if (scene?.spec && input?.trim() && options.allowData !== false
    && !onlyTable.test(input) && !declinesCoachGraphics(input)
    && parts.some(part => /\p{L}/u.test(part.text))
    && compatibleWithScene(options.fullReply ?? source, options.agentUi)) {
    const slot = document.createElement('div')
    slot.dataset.coachScene = scene.spec
    return parts.map(part => part === scene ? slot.outerHTML : render(part.text)).join('')
  }
  // Introductory prose is common. An additional block or table makes a
  // request such as “mark the chemistry score” ambiguous.
  const single = unique && parts.filter(part => part.wrapped).length === 1
    && parts.every(part => part.wrapped || !hasOtherData(part.text))
  return parts.map(part => {
    const html = render(part.text, part.wrapped)
    if (!part.wrapped || part.standalone) return html
    const spec = part.text.length <= 12000 ? decodeSpec(part.spec) : undefined
    const numeric = spec?.type === 'metrics' || spec?.type === 'chart'
    const formulaCards = plain && request && spec?.type === 'cards' && spec.layout === 'compare'
      && spec.kind === 'contrast' && requestsFormulaCards(request)
    const allowed = options.enabled && spec && (!plain || formulaCards) && (!numeric || options.allowData !== false)
      && (!request || spec.type === 'table' || (!onlyTable.test(request) && !declinesCoachGraphics(request)))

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
    if (!allowed || !spec || !decorate(body, spec, data)) return fallback
    // The rendered text alone cannot distinguish literal escaped stars from
    // an unpaired **label：** before Han text. Check the original card first.
    if (input && spec.type === 'cards' && spec.kind === 'contrast' && spec.layout === 'compare'
      && part.text.includes('：**') && !part.text.includes('\\*')) {
      const lines = part.text.split('\n')
      for (const p of body.querySelectorAll('.xy-contrast > p:first-child')) {
        const first = p.firstChild
        if (first instanceof Text && first.data.startsWith('**') && lines.some(line => line.startsWith(first.data))) {
          p.setAttribute('data-coach-label', '')
        }
      }
    }
    if (input && single && spec.type === 'table' && options.allowData !== false) {
      const table = body.querySelector('table')
      if (table) dataPanel(table, input, false)
    }
    if (input && single && (spec.type === 'table' || spec.type === 'list' || data?.source === 'input')) emphasizeScore(body, input)
    return template.innerHTML
  }).join('')
}
