type Source = 'input' | 'example'
export type DataSet = { title: string; columns: string[]; rows: string[][]; source: Source }

const clean = (s: string) => s.trim().replace(/[ \t]+/g, ' ')
function readRow(row: HTMLTableRowElement) {
  return Array.from(row.cells, cell => clean(cell.textContent || ''))
}

// Reference the immediately preceding request, never a model-provided "verified" flag.
// A real input must contain this exact contiguous scope + data. No scores are inferred.
export function readData(body: DocumentFragment, source: unknown, input?: string): DataSet | undefined {
  if (body.children.length !== 2 || (source !== 'input' && source !== 'example')) return
  const [heading, table] = body.children
  if (heading.tagName !== 'H4' || heading.childElementCount || !(table instanceof HTMLTableElement)
    || table.querySelector('td *,th *') || table.rows.length < 2 || table.rows.length > 17) return
  const title = clean(heading.textContent || '')
  const prefix = source === 'input' ? '用户提供 · ' : '示例数据 · '
  if (!title.startsWith(prefix) || title.length <= prefix.length || title.length > 64) return
  const [columns, ...rows] = Array.from(table.rows, readRow)
  if (columns.length > 6 || columns.some(c => c.includes('|'))
    || rows.some(r => r.length !== columns.length || r.some(c => !c || c.length > 64 || c.includes('|')))
    || new Set(rows.map(row => row[0])).size !== rows.length) return
  if (source === 'input') {
    const expected = [title.slice(prefix.length), columns.join('|'), ...rows.map(row => row.join('|'))]
    const lines = (input || '').split(/\r?\n/).map(s => s.trim().replace(/^\||\|$/g, '').split('|').map(clean).join('|'))
      .filter(s => s && !/^:?-+:?(\|:?-+:?)+$/.test(s))
    // A prefix of a longer source table would misstate the total and slice proportions.
    if (!lines.some((line, i) => line === expected[0] && expected.every((v, j) => lines[i + j] === v)
      && !lines[i + expected.length]?.includes('|'))) return
  }
  return { title, source, columns, rows }
}

export function element(tag: string, className: string, text?: string) {
  const el = document.createElement(tag)
  el.className = className
  if (text) el.textContent = text
  return el
}

export function quantity(raw: string) {
  if (!/^(?:0|[1-9]\d{0,6})(?:\.\d{1,4})?$/.test(raw) || Number(raw) > 1000000) return
  return Number(raw)
}

const subjectColumn = /^(?:科目|学科|课程|科目名称|学科名称)$/
const scoreColumn = /^(?:得分|分数|成绩|考分)(?:[（(]分[)）])?$/
const scoreValue = (text: string) => text.trim().replace(/\s*分$/, '')

// A subject score is a display target, never a grade or an assessment status.
type ScoreCell = { label: string; value: string; cell: HTMLElement }
const metricsHeader = '项目|数值|总量|单位|说明|状态'
function scoreFields(fields: string[]) {
  if (fields.length === 6 && fields.join('|') === metricsHeader) return {subject:0, score:1, unit:3}
  const subject = fields.findIndex(s => subjectColumn.test(s))
  const score = fields.findIndex(s => scoreColumn.test(s))
  if (subject < 0 || score < 0 || fields.filter(s => subjectColumn.test(s) || scoreColumn.test(s)).length !== 2) return
  return {subject, score, unit:-1}
}

export function scoreCells(table: HTMLTableElement): ScoreCell[] {
  const [header, ...rows] = Array.from(table.rows)
  if (!header) return []
  const fields = readRow(header)
  const positions = scoreFields(fields)
  if (!positions || rows.some(r => r.cells.length !== fields.length)) return []
  const {subject,score,unit} = positions
  return rows.filter(row => unit < 0 || row.cells[unit].textContent?.trim() === '分').map(row => ({
    label: row.cells[subject].textContent?.trim() ?? '',
    value: scoreValue(row.cells[score].textContent ?? ''),
    cell: row.cells[score],
  }))
}

// A follow-up may name only a subject. With numbers in this turn, require one
// unambiguous value from the original text or a labelled source column.
function matchesInputScore(input: string, label: string, value: string) {
  if (!/\p{N}/u.test(input)) return true
  const values: string[] = []
  let header: string[] | undefined
  for (const line of input.split(/\r?\n/)) {
    if (line.includes('|')) {
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(clean)
      if (!header || scoreFields(cells)) { header = cells; continue }
      if (!cells.includes(label)) continue
      const fields = scoreFields(header)
      if (!fields || cells.length !== header.length || cells[fields.subject] !== label
        || (fields.unit >= 0 && cells[fields.unit] !== '分')) return false
      values.push(scoreValue(cells[fields.score]))
      continue
    }
    header = undefined
    for (const part of line.split(/[，,、；;。！？!?]/)) {
      if (!part.includes(label) || !/\p{N}/u.test(part)) continue
      const after = part.split(label)
      if (after.length !== 2 || !/^(?:我)?(?:这次|本次|这回)?(?:考试)?(?:成绩|分数)?[：:]?$/.test(after[0].trim())) return false
      const match = /^\s*(?:考了?|得了?|拿了?|成绩|分数|得分)?\s*[是为：:]?\s*(\d+(?:\.\d+)?)\s*分?\s*$/.exec(after[1])
      if (!match) return false
      values.push(match[1])
    }
  }
  return values.length === 1 && values[0] === value
}

// Only project complete, unambiguous subject/value pairs from this turn.
// A sorted answer or an extra explanation column must not change attribution.
export function scoreSeries(table: HTMLTableElement, input: string): DataSet | undefined {
  if (table.rows.length < 3 || table.rows.length > 17 || readRow(table.rows[0]).join('|') === metricsHeader
    || table.querySelector('td :not(strong,b)')) return
  const cells = scoreCells(table)
  if (cells.length !== table.rows.length - 1 || new Set(cells.map(c => c.label)).size !== cells.length) return
  const request = input.trim().replace(/^(?:我)?(?:这次|本次|这回)?(?:考试)?(?:成绩|分数)?[：:]?/, '')
  const entries = request.split(/[，,、；;。\n]/).map(s => s.trim()).filter(s => /\d/.test(s))
  if (entries.length !== cells.length) return
  const source = new Map<string, string>()
  for (const entry of entries) {
    const pair = /^(\p{L}{1,12})\s*[：:]?\s*(\d+(?:\.\d+)?)\s*分$/u.exec(entry)
    if (!pair || source.has(pair[1]) || quantity(pair[2]) === undefined) return
    source.set(pair[1], pair[2])
  }
  if (cells.some(c => source.get(c.label) !== c.value)) return
  return { title:'用户提供 · 各科成绩', source:'input', columns:['类别','数值','单位'], rows:cells.map(c=>[c.label,c.value,'分']) }
}

// Some models wrap a bare score in a literal colour tag. Match only the
// escaped text of that exact numeric form. Never import a model's style.
function unstyledScore(text: string, streaming: boolean) {
  const value = /^<span style=(["'])color:\s*(?:red|blue|green)\s*;?\1>(\d+(?:\.\d+)?\s*分?)<\/span>$/i.exec(text)?.[2]
  if (value) return value
  // Hold a possible style fragment only while that value is still arriving.
  const tag = '<span style='
  if (streaming && text.startsWith('<') && text.length < 90 && (tag.startsWith(text) || text.startsWith(tag))) return ''
  return text
}

function listScores(body: DocumentFragment, streaming: boolean) {
  const scores: ScoreCell[] = []
  const seen = new Set<string>()
  for (const line of body.querySelectorAll('li')) {
    const pair = /^(\p{L}{1,12})\s*[：:]\s*(.+)$/u.exec(line.textContent?.trim() ?? '')
    if (!pair) continue
    // Count mentions before checking markup. **68**分 must conflict with 88分.
    const [,label,raw] = pair
    if (!streaming && /\d/.test(raw)) {
      if (seen.has(label)) return
      seen.add(label)
    }
    if (line.querySelector(':not(b,strong,p)')) continue
    const text = unstyledScore(raw, streaming)
    const value = scoreValue(text)
    if (text && (!text.endsWith('分') || quantity(value) === undefined)) continue
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node instanceof Text; node = walker.nextNode()) {
      const whole = node.data.includes(raw)
      if (!whole && (!value || node.data.trim() !== value)) continue
      const token = whole ? raw : value
      const start = node.data.indexOf(token)
      const cell = element('span','xy-score',whole ? text : value)
      node.replaceWith(node.data.slice(0,start),cell,node.data.slice(start+token.length))
      scores.push({ label, value, cell })
      break
    }
  }
  return scores
}

const tints = { 绿:'green', 蓝:'blue', 红:'red' } as const
export function emphasizeScore(body: DocumentFragment, input: string, streaming = false) {
  if (!/[绿蓝红]/.test(input)) return
  const request = input.replace(/[ \t]/g, '').replace(/\n/g, '，')
  const tables = Array.from(body.querySelectorAll<HTMLTableElement>(streaming ? 'table' : 'table.xy-table'))
  const listed = listScores(body, streaming)
  if (!listed || (tables.length && listed.length)) return
  const targets = tables.length ? tables.flatMap(scoreCells) : listed
  for (const target of targets) {
    if (target.cell.childElementCount) continue
    const plain = unstyledScore(target.value, streaming)
    if (plain !== target.value) {
      target.cell.textContent = plain
      target.value = scoreValue(plain)
    }
  }
  if (streaming || /(?:别|不|无需|不要|取消|撤销)[^，。；]{0,18}(?:标|色|高亮|绿|蓝|红)/.test(request)) return
  for (const row of body.querySelectorAll<HTMLElement>('.xy-metric,.xy-entry')) {
    const metric = row.classList.contains('xy-metric')
    const label = metric ? row.querySelector('.xy-metric-name')?.firstChild?.textContent : row.querySelector('.xy-label')?.textContent
    const cell = row.querySelector<HTMLElement>(metric ? '.xy-amount' : '.xy-amount-label')
    if (!label || !cell || (metric ? row.querySelector('.xy-unit')?.textContent !== '分' : !cell.textContent?.endsWith('分'))) continue
    targets.push({label,value:scoreValue(cell.textContent ?? ''),cell})
  }
  for (const target of targets) {
    const { label, value, cell } = target
    if (!/^\p{L}{1,12}$/u.test(label) || quantity(value) === undefined || cell.querySelector(':not(strong,b)')) continue
    if (targets.some(t => t !== target && t.label === label && t.cell.closest('table,.xy-data,.xy-plot') === cell.closest('table,.xy-data,.xy-plot'))) continue
    const mentions = request.split(label)
    const colors = mentions.slice(1).flatMap((after, i) => {
      const before = mentions[i]
      if (!/(?:^|[，,。；;！!？?、]|把|将|给|请|并|再|只|让|和|对)$/.test(before)) {
        const prefix = /用([绿蓝红])色?(?:标出|标注|标记|突出|显示)$/.exec(before)
        return prefix && /^的?(?:分数|成绩|得分)(?:[，,。；;！!、]|$)/.test(after) ? [prefix[1] as keyof typeof tints] : []
      }
      const match = /^(?:那一?科|这一?科|那)?的?(?:分数|成绩|得分)?(?:标成|标为|标个|标注为|标记为|标|改成|显示为|用)([绿蓝红])色?(?:标出(?:来)?|标注|显示)?(?:[，,。；;！!、]|$)/.exec(after)
      return match ? [match[1] as keyof typeof tints] : []
    })
    if (colors.length !== 1 || !matchesInputScore(input, label, value)) continue
    cell.classList.add('xy-mark-' + tints[colors[0]])
  }
}

const statuses = new Map([['达标','success'], ['有误','error'], ['注意','warning'], ['正常','neutral'], ['待确认','pending']])

export function metrics(data: DataSet) {
  if (data.columns.length !== 6 || data.columns.join('|') !== metricsHeader || data.rows.length > 6) return
  const section = element('section', 'xy-data')
  const grid = element('div', 'xy-metrics')
  section.append(element('div', 'xy-caption', data.title), grid)
  for (const [label, raw, total, unit, note, status] of data.rows) {
    if (!statuses.has(status) || unit.length > 8 || label.length > 32) return
    const value = quantity(raw), max = quantity(total)
    const percent = unit === '%'
    if ((value === undefined && raw !== '—') || (max === undefined && total !== '—')
      || (percent && (total !== '—' || (value !== undefined && value > 100)))
      || (max && value !== undefined && value > max)) return
    const card = element('div', 'xy-metric')
    const missing = value === undefined || max === 0
    const state = missing ? '待确认' : status
    const heading = element('div', 'xy-metric-name', label)
    heading.append(element('span', 'xy-status xy-' + statuses.get(state), state))
    card.append(heading)
    if (missing) {
      card.append(element('div', 'xy-note', '暂无数据'))
    } else {
      const number = element('div', 'xy-value')
      number.append(element('span', 'xy-amount', raw))
      if (max) number.append(element('span', 'xy-total', ' / ' + total))
      if (unit !== '—') number.append(element('span', 'xy-unit', unit))
      card.append(number)
      const denominator = percent ? 100 : max
      if (denominator) {
        const bar = document.createElement('progress')
        bar.className = 'xy-' + statuses.get(state)
        bar.max = denominator
        bar.value = value
        bar.setAttribute('aria-label', label)
        card.append(bar)
        if (!percent) {
          const tenths = Math.round(Math.round(value * 10000) * 1000 / Math.round(denominator * 10000))
          const label = value > 0 && !tenths ? '<0.1%' : value < denominator && tenths === 1000 ? '>99.9%' : tenths / 10 + '%'
          number.append(element('span', 'xy-ratio', label))
        }
      }
    }
    if (note !== '—') card.append(element('div', 'xy-note', note))
    grid.append(card)
  }
  return section
}
