import { type DataSet, element, quantity } from './coachData'

// Only platform-authored geometry. Labels and exact numbers stay in selectable HTML.
function shape(tag: 'svg' | 'line' | 'circle' | 'polyline' | 'rect', attrs: Record<string, string | number>) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  return node
}

function timeKey(s: string) {
  if (/^\d{1,6}$/.test(s)) return { format: 'number', value: Number(s) }
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return { format: 'month', value: Number(s.slice(0, 4)) * 12 + Number(s.slice(5)) }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const time = new Date(s + 'T00:00:00Z')
    if (Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === s) return { format: 'day', value: time.valueOf() }
  }
}

function trend(labels: string[], values: number[], maximum: number) {
  const keys = labels.map(timeKey)
  if (keys.length < 2 || keys.some((key, i) => !key || key.format !== keys[0]!.format || (i && key.value <= keys[i-1]!.value))) return
  const first = keys[0]!.value, span = keys[keys.length-1]!.value - first
  const points = values.map((n,i) => [6 + (keys[i]!.value - first) / span * 468, 166 - n / maximum * 160])
  const graph = element('div', 'xy-trend')
  const svg = shape('svg', { viewBox:'0 0 480 172', 'aria-hidden':'true' })
  for (const y of [6,46,86,126,166]) svg.append(shape('line',{x1:6,x2:474,y1:y,y2:y}))
  svg.append(shape('polyline',{points:points.map(p=>p.join(',')).join(' ')}))
  for (const [cx,cy] of points) svg.append(shape('circle',{cx,cy,r:4}))
  const ends = element('div','xy-ends')
  ends.append(element('span','',labels[0]),element('span','',labels[labels.length-1]))
  graph.append(element('div','xy-scale',String(maximum)),svg,element('div','xy-scale','0'),ends)
  return graph
}

function donut(values: number[], total: number) {
  const svg = shape('svg', { viewBox:'0 0 112 112', 'aria-hidden':'true' })
  let cumulative = 0
  for (const [i, value] of values.entries()) {
    if (!value) continue
    const part = value / total * 100
    svg.append(shape('circle', { cx:56,cy:56,r:46,pathLength:100,transform:'rotate(-90 56 56)',
      class:'xy-series-' + i,'stroke-dasharray':part + ' ' + Math.max(0, 100 - part),'stroke-dashoffset':-cumulative }))
    cumulative += part
  }
  return svg
}

export function chart(data: DataSet, kind: unknown) {
  if (kind !== 'bar' && kind !== 'line' && kind !== 'pie') return
  if (data.columns.join('|') !== (kind === 'line' ? '时间|数值|单位' : '类别|数值|单位')) return
  const unit = data.rows[0][2]
  if (unit.length > 8 || data.rows.some(row => row[2] !== unit)) return
  const labels = data.rows.map(row=>row[0]), values: number[] = []
  for (const row of data.rows) {
    const value = quantity(row[1])
    if (value === undefined || (unit === '%' && value > 100)) return
    values.push(value)
  }
  const total = values.reduce((a,b)=>a+b,0)
  if (!total || (kind === 'pie' && (values.length > 6 || Math.abs(total - 100) > 1e-7 && unit === '%'))) return
  const maximum = unit === '%' ? 100 : Math.max(...values)
  const figure = element('figure', 'xy-plot xy-' + kind)
  const caption = element('figcaption', 'xy-caption', data.title)
  if (unit !== '—') caption.append(element('span','xy-dimension','单位 · ' + unit))
  const graphic = element('div', 'xy-graphic')
  figure.append(caption,graphic)
  if (kind === 'line') {
    const line = trend(labels, values, maximum)
    if (!line) return
    graphic.append(line)
  }
  if (kind === 'pie') graphic.append(donut(values, total))
  const legend = element('dl', 'xy-legend')
  for (const [i, row] of data.rows.entries()) {
    const item = element('div', 'xy-entry')
    const label = element('dt', 'xy-label', row[0])
    if (kind === 'pie') label.prepend(element('span', 'xy-dot xy-series-' + i))
    item.append(label, element('dd','xy-amount-label', row[1] + (unit === '—' ? '' : unit)))
    if (kind === 'bar') {
      const bar = shape('svg', { viewBox:'0 0 100 8',preserveAspectRatio:'none','aria-hidden':'true' })
      bar.append(shape('rect',{x:0,y:0,width:values[i] / maximum * 100,height:8}))
      item.append(bar)
    }
    legend.append(item)
  }
  graphic.append(legend)
  return figure
}

// One rooted nested list is the edge set. No external IDs, disconnected nodes or cycles.
export function decorateTree(root: Element) {
  if (root.tagName !== 'UL' || root.children.length !== 1 || !root.querySelector('li > ul')
    || root.querySelectorAll('li').length > 24 || root.querySelector('li li li li li,li > :not(ul)')) return false
  for (const list of [root, ...root.querySelectorAll('ul')]) {
    const labels = new Set<string>()
    for (const node of list.children) {
      const label = node.firstChild?.textContent?.trim()
      if (node.tagName !== 'LI' || node.firstChild?.nodeType !== Node.TEXT_NODE || !label
        || label.length > 48 || node.children.length > 1 || labels.has(label)) return false
      labels.add(label)
    }
  }
  root.classList.add('xy-tree')
  return true
}
