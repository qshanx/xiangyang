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
  if (columns.length > 6 || rows.some(r => r.length !== columns.length || r.some(c => !c || c.length > 64))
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

const statuses = new Map([['达标','success'], ['有误','error'], ['注意','warning'], ['正常','neutral'], ['待确认','pending']])

export function metrics(data: DataSet) {
  if (data.columns.join('|') !== '项目|数值|总量|单位|说明|状态' || data.rows.length > 6) return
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
