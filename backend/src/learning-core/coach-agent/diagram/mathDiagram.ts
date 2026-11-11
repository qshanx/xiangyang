import { decodeCoachBoxPlot, type CoachBoxPlot } from '../../public/v1/coach-agent-ui.ts'

type PointTuple = [number, number]

interface DiagramPoint {
  x: number
  y: number
  label?: string
  color?: string
}

interface DiagramLine {
  from: PointTuple
  to: PointTuple
  label?: string
  color?: string
  dashed?: boolean
}

interface DiagramPath {
  points: PointTuple[]
  label?: string
  color?: string
  closed?: boolean
  dashed?: boolean
}

interface DiagramCircle {
  center: PointTuple
  radius: number
  label?: string
  color?: string
}

interface MathDiagramSpec {
  title?: string
  xRange?: PointTuple
  yRange?: PointTuple
  grid?: boolean
  axes?: boolean
  points?: DiagramPoint[]
  lines?: DiagramLine[]
  paths?: DiagramPath[]
  circles?: DiagramCircle[]
}

const SAFE_COLORS = new Set(['#248454', '#2f6fdf', '#d04a3a', '#7a5ab5', '#d88921', '#44534b'])
const WIDTH = 560
const HEIGHT = 340
const PADDING = 38

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function tuple(value: unknown): value is PointTuple {
  return Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1])
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function color(value: unknown): string {
  return typeof value === 'string' && SAFE_COLORS.has(value.toLowerCase()) ? value.toLowerCase() : '#248454'
}

function renderBoxPlot(plot: CoachBoxPlot): string {
  const numbers = plot.groups.flatMap(group => group.values)
  const dataMin = Math.min(...numbers), dataMax = Math.max(...numbers)
  const min = dataMin === dataMax ? dataMin - 0.5 : dataMin
  const span = dataMin === dataMax ? 1 : dataMax - dataMin
  const left = 100, right = 510
  const x = (value: number) => left + ((value - min) / span) * (right - left)
  const rows = plot.groups.map((group, i) => {
    const [low, q1, median, q3, high] = group.values
    const y = 50 + i * 85
    const label = [...group.label]
    const shortLabel = label.length > 6 ? `${label.slice(0, 6).join('')}…` : group.label
    return `<text x="90" y="${y + 5}" text-anchor="end" fill="var(--color-text-primary)">${escapeHtml(shortLabel)}</text><line class="box-whisker" x1="${x(low)}" y1="${y}" x2="${x(high)}" y2="${y}" stroke="var(--color-text-secondary)" stroke-width="2"/><line x1="${x(low)}" y1="${y - 12}" x2="${x(low)}" y2="${y + 12}" stroke="var(--color-text-secondary)" stroke-width="2"/><line x1="${x(high)}" y1="${y - 12}" x2="${x(high)}" y2="${y + 12}" stroke="var(--color-text-secondary)" stroke-width="2"/><rect x="${x(q1)}" y="${y - 20}" width="${x(q3) - x(q1)}" height="40" fill="var(--color-primary-bg)" stroke="var(--color-primary-dark)" stroke-width="2"/><line class="box-median" x1="${x(median)}" y1="${y - 20}" x2="${x(median)}" y2="${y + 20}" stroke="var(--color-primary-dark)" stroke-width="3"/>`
  }).join('')
  const yAxis = 50 + plot.groups.length * 85
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const value = min + span * i / 4
    return `<line x1="${x(value)}" y1="${yAxis}" x2="${x(value)}" y2="${yAxis + 5}" stroke="var(--color-text-secondary)"/><text x="${x(value)}" y="${yAxis + 22}" text-anchor="middle" fill="var(--color-text-primary)">${value}</text>`
  }).join('')
  const table = plot.groups.map(group => `<tr><th scope="row">${escapeHtml(group.label)}</th>${group.values.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')
  return `<figure class="math-diagram"><svg viewBox="0 0 560 ${yAxis + 35}" role="img" aria-label="箱线图，具体数值见下表">${rows}<line x1="${left}" y1="${yAxis}" x2="${right}" y2="${yAxis}" stroke="var(--color-text-secondary)"/>${ticks}</svg><table><thead><tr><th>组别</th><th>最小值</th><th>Q1</th><th>中位数</th><th>Q3</th><th>最大值</th></tr></thead><tbody>${table}</tbody></table><figcaption>须表示最小值和最大值。</figcaption></figure>`
}

function renderDiagram(raw: string): string | null {
  let spec: MathDiagramSpec
  try {
    spec = JSON.parse(raw)
  } catch {
    return null
  }
  if (!record(spec)) return null

  if ((spec as unknown as Record<string, unknown>).kind === 'box-plot') {
    const plot = decodeCoachBoxPlot(spec)
    return plot ? renderBoxPlot(plot) : null
  }

  const xRange = tuple(spec.xRange) && spec.xRange[0] < spec.xRange[1] ? spec.xRange : [-5, 5]
  const yRange = tuple(spec.yRange) && spec.yRange[0] < spec.yRange[1] ? spec.yRange : [-4, 4]
  const scaleX = (WIDTH - PADDING * 2) / (xRange[1] - xRange[0])
  const scaleY = (HEIGHT - PADDING * 2) / (yRange[1] - yRange[0])
  const px = (x: number) => PADDING + (x - xRange[0]) * scaleX
  const py = (y: number) => HEIGHT - PADDING - (y - yRange[0]) * scaleY
  const inRange = (point: PointTuple) => point[0] >= xRange[0] && point[0] <= xRange[1] && point[1] >= yRange[0] && point[1] <= yRange[1]
  const parts: string[] = []
  let hasShape = false

  if (spec.grid) {
    const xStart = Math.ceil(xRange[0])
    const yStart = Math.ceil(yRange[0])
    for (let x = xStart; x <= Math.floor(xRange[1]) && x - xStart < 30; x++) {
      parts.push(`<line x1="${px(x)}" y1="${PADDING}" x2="${px(x)}" y2="${HEIGHT - PADDING}" class="math-grid" />`)
    }
    for (let y = yStart; y <= Math.floor(yRange[1]) && y - yStart < 30; y++) {
      parts.push(`<line x1="${PADDING}" y1="${py(y)}" x2="${WIDTH - PADDING}" y2="${py(y)}" class="math-grid" />`)
    }
  }

  if (spec.axes !== false) {
    if (xRange[0] <= 0 && xRange[1] >= 0) parts.push(`<line x1="${px(0)}" y1="${PADDING}" x2="${px(0)}" y2="${HEIGHT - PADDING}" class="math-axis" />`)
    if (yRange[0] <= 0 && yRange[1] >= 0) parts.push(`<line x1="${PADDING}" y1="${py(0)}" x2="${WIDTH - PADDING}" y2="${py(0)}" class="math-axis" />`)
  }

  for (const line of (Array.isArray(spec.lines) ? spec.lines : []).slice(0, 40)) {
    if (!record(line)) continue
    if (!tuple(line.from) || !tuple(line.to) || !inRange(line.from) || !inRange(line.to)) continue
    const stroke = color(line.color)
    parts.push(`<line x1="${px(line.from[0])}" y1="${py(line.from[1])}" x2="${px(line.to[0])}" y2="${py(line.to[1])}" stroke="${stroke}" class="math-shape${line.dashed ? ' math-dashed' : ''}" />`)
    hasShape = true
    if (line.label) {
      const x = (px(line.from[0]) + px(line.to[0])) / 2
      const y = (py(line.from[1]) + py(line.to[1])) / 2 - 8
      parts.push(`<text x="${x}" y="${y}" class="math-label" text-anchor="middle">${escapeHtml(line.label).slice(0, 24)}</text>`)
    }
  }

  for (const path of (Array.isArray(spec.paths) ? spec.paths : []).slice(0, 20)) {
    if (!record(path)) continue
    const points = Array.isArray(path.points) ? path.points.filter(tuple).filter(inRange).slice(0, 120) : []
    if (points.length < 2) continue
    const coords = points.map(point => `${px(point[0])},${py(point[1])}`).join(' ')
    const tag = path.closed ? 'polygon' : 'polyline'
    parts.push(`<${tag} points="${coords}" stroke="${color(path.color)}" class="math-shape${path.dashed ? ' math-dashed' : ''}" />`)
    hasShape = true
    if (path.label) {
      const last = points[points.length - 1]
      const nearRightEdge = px(last[0]) > WIDTH - PADDING - 48
      const labelX = px(last[0]) + (nearRightEdge ? -7 : 7)
      parts.push(`<text x="${labelX}" y="${Math.max(PADDING + 12, py(last[1]) - 7)}" class="math-label" text-anchor="${nearRightEdge ? 'end' : 'start'}">${escapeHtml(path.label).slice(0, 24)}</text>`)
    }
  }

  for (const circle of (Array.isArray(spec.circles) ? spec.circles : []).slice(0, 12)) {
    if (!record(circle)) continue
    if (!tuple(circle.center) || !finite(circle.radius) || circle.radius <= 0 || !inRange(circle.center)) continue
    const radius = circle.radius * Math.min(scaleX, scaleY)
    parts.push(`<circle cx="${px(circle.center[0])}" cy="${py(circle.center[1])}" r="${radius}" stroke="${color(circle.color)}" class="math-shape" />`)
    hasShape = true
    if (circle.label) {
      const offset = radius * .72
      parts.push(`<text x="${px(circle.center[0]) + offset}" y="${py(circle.center[1]) - offset - 7}" class="math-label">${escapeHtml(circle.label).slice(0, 24)}</text>`)
    }
  }

  for (const point of (Array.isArray(spec.points) ? spec.points : []).slice(0, 50)) {
    if (!record(point)) continue
    if (!finite(point.x) || !finite(point.y)) continue
    const coordinate: PointTuple = [point.x, point.y]
    if (!inRange(coordinate)) continue
    parts.push(`<circle cx="${px(point.x)}" cy="${py(point.y)}" r="4" fill="${color(point.color)}" class="math-point" />`)
    hasShape = true
    if (point.label) parts.push(`<text x="${px(point.x) + 7}" y="${py(point.y) - 8}" class="math-label">${escapeHtml(point.label).slice(0, 24)}</text>`)
  }

  if (!hasShape) return null
  const title = spec.title ? `<figcaption>${escapeHtml(spec.title).slice(0, 80)}</figcaption>` : ''
  return `<figure class="math-diagram">${title}<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeHtml(spec.title || '数学题图示').slice(0, 80)}">${parts.join('')}</svg></figure>`
}

export function validateMathDiagram(source: string): boolean {
  let spec: any
  try { spec = JSON.parse(source) } catch { return false }
  if (!record(spec)) return false
  if (spec.kind === 'box-plot') return decodeCoachBoxPlot(spec) !== null
  if (Object.keys(spec).some(key => !['title', 'xRange', 'yRange', 'grid', 'axes', 'points', 'lines', 'paths', 'circles'].includes(key))) return false
  if ((spec.xRange !== undefined && (!tuple(spec.xRange) || spec.xRange[0] >= spec.xRange[1])) || (spec.yRange !== undefined && (!tuple(spec.yRange) || spec.yRange[0] >= spec.yRange[1]))) return false
  if ((spec.title !== undefined && typeof spec.title !== 'string') || (spec.grid !== undefined && typeof spec.grid !== 'boolean') || (spec.axes !== undefined && typeof spec.axes !== 'boolean')) return false
  const x = spec.xRange || [-5, 5], y = spec.yRange || [-4, 4]
  const inside = (point: unknown) => tuple(point) && point[0] >= x[0] && point[0] <= x[1] && point[1] >= y[0] && point[1] <= y[1]
  for (const [key, max] of [['points', 50], ['lines', 40], ['paths', 20], ['circles', 12]] as const) {
    const items = spec[key]
    if (items === undefined) continue
    if (!Array.isArray(items) || items.length > max) return false
    for (const item of items) {
      if (!record(item)) return false
      if (key === 'points' && !inside([item.x, item.y])) return false
      if (key === 'lines' && (!inside(item.from) || !inside(item.to))) return false
      if (key === 'paths' && (!Array.isArray(item.points) || item.points.length < 2 || item.points.length > 120 || !item.points.every(inside))) return false
      if (key === 'circles' && (!inside(item.center) || !finite(item.radius) || item.radius <= 0)) return false
    }
  }
  return renderDiagram(source) !== null
}

export function extractMathDiagrams(markdown: string): { markdown: string; diagrams: string[] } {
  const diagrams: string[] = []
  const markerFor = (diagram: string) => {
    const index = diagrams.push(diagram) - 1
    return `\n\nXY_MATH_DIAGRAM_${index}\n\n`
  }

  const fenced = markdown.replace(/```([^\n`]*)\s*\n([\s\S]*?)```/g, (original, language: string, raw: string) => {
    const normalizedLanguage = language.trim().toLowerCase()
    if (!['math-diagram', 'json', ''].includes(normalizedLanguage)) return original
    const diagram = renderDiagram(raw.trim())
    if (diagram) return markerFor(diagram)
    return normalizedLanguage === 'math-diagram'
      ? '> 图示数据暂时无法显示，请让 Seven 老师重新绘制。'
      : original
  })

  const replaceBareJson = (text: string): string => {
    let result = ''
    let copiedUntil = 0
    let cursor = 0
    while (cursor < text.length) {
      if (text[cursor] !== '{') {
        cursor++
        continue
      }
      let depth = 0
      let inString = false
      let escaped = false
      let end = -1
      for (let index = cursor; index < text.length; index++) {
        const character = text[index]
        if (inString) {
          if (escaped) escaped = false
          else if (character === '\\') escaped = true
          else if (character === '"') inString = false
          continue
        }
        if (character === '"') inString = true
        else if (character === '{') depth++
        else if (character === '}' && --depth === 0) {
          end = index + 1
          break
        }
      }
      if (end < 0) break
      const diagram = renderDiagram(text.slice(cursor, end))
      if (diagram) {
        result += text.slice(copiedUntil, cursor)
        result += markerFor(diagram)
        copiedUntil = end
      }
      cursor = end
    }
    return result + text.slice(copiedUntil)
  }

  const output = fenced
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map(segment => segment.startsWith('`') ? segment : replaceBareJson(segment))
    .join('')

  return { markdown: output, diagrams }
}

export function restoreMathDiagrams(html: string, diagrams: string[]): string {
  return diagrams.reduce((result, diagram, index) => {
    const marker = `XY_MATH_DIAGRAM_${index}`
    return result.replace(`<p>${marker}</p>`, diagram).replace(marker, diagram)
  }, html)
}
