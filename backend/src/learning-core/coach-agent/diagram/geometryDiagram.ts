import { evaluate, parse, renderSvg, GeometryDslError, type Expression } from './geometry-dsl/index.ts'

const calls = new Set(['point', 'along', 'line', 'circle', 'project', 'intersect', 'mark', 'text'])
const cache = new Map<string, string>()
const unavailable = '<p class="geometry-diagram-status" role="status">这幅图的几何关系未通过校验或格式不受支持，请让老师重新绘制。文字讲解仍可阅读。</p>'

function normalizeGeometrySource(source: string): string {
  const declared = new Set<string>()
  const names = new Set(source.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])
  let labelIndex = 0
  const repaired: string[] = []
  for (let line of source.split('\n')) {
    // Keep the vendored DSL unchanged; its evaluator checks that x/y belong to a Point.
    const label = line.match(/^\s*(?:([A-Za-z_][A-Za-z0-9_]*)\s*=\s*)?text\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*,\s*("(?:\\.|[^"\\])*")\s*\)\s*(?:#.*)?$/)
    if (label) {
      let target = label[1]
      if (!target) {
        do { target = `coach_label_${labelIndex++}` } while (names.has(target))
        names.add(target)
      }
      line = `${target}=text(${label[2]}.x,${label[2]}.y,${label[3]})`
    }
    const mark = line.match(/^\s*mark\(\s*(?:equal|parallel)\s*,\s*([A-Z]{2})\s*,\s*([A-Z]{2})\s*\)\s*$/)
    if (mark) {
      for (const segment of mark.slice(1)) {
        if (declared.has(segment)) continue
        const [from, to] = segment
        if (!declared.has(from!) || !declared.has(to!)) continue
        repaired.push(`${segment}=line(${from},${to})`)
        declared.add(segment)
      }
    }
    repaired.push(line)
    const assignment = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/)
    if (assignment) declared.add(assignment[1]!)
  }
  return repaired.join('\n')
}

function withoutMarks(source: string): string {
  return source.split('\n').filter(line => !/^\s*mark\(/.test(line)).join('\n')
}

/** Accept a small, bounded geometry language, never model-authored SVG/HTML/JS. */
export function renderGeometryDiagram(source: string, strict = false, onError?: (message: string) => void): string {
  const cached = strict ? undefined : cache.get(source)
  if (cached) return cached
  try {
    if (source.length > 8000) return unavailable
    // Bound parser recursion before parsing, ignoring delimiters inside labels/comments.
    let depth = 0
    for (const char of source.replace(/"(?:\\.|[^"\\])*"|#[^\n]*/g, '')) {
      if (char === '(' || char === '[') depth++
      if (char === ')' || char === ']') depth--
      if (depth < 0 || depth > 12) return unavailable
    }
    const program = parse(normalizeGeometrySource(source))
    if (!program.statements.length || program.statements.length > 80) return unavailable
    let nodes = 0
    function check(expression: Expression): void {
      if (++nodes > 600) throw new Error('complexity')
      if (expression.type === 'call') {
        if (!calls.has(expression.name)) throw new Error('unsupported construction')
        expression.arguments.forEach(argument => check(argument.value))
      } else if (expression.type === 'binary') {
        check(expression.left); check(expression.right)
      } else if (expression.type === 'unary') check(expression.operand)
      else if (expression.type === 'attribute') check(expression.base)
      else if (expression.type === 'list') expression.items.forEach(check)
      else if (expression.type === 'literal') {
        if (typeof expression.value === 'number' && (!Number.isFinite(expression.value) || Math.abs(expression.value) > 10000)) throw new Error('coordinate bound')
        if (typeof expression.value === 'string' && expression.value.length > 40) throw new Error('label bound')
      }
    }
    program.statements.forEach(statement => check(statement.value))
    const scene = evaluate(program)
    if (scene.objects.length > 100 || !scene.objects.some(object => object.style?.visible)) return unavailable
    const points = scene.objects.filter(object => object.type === 'Point')
    const labelRadius = points.length ? Math.max(0.1, (Math.max(...points.map(point => point.x)) - Math.min(...points.map(point => point.x))) * 0.15,
      (Math.max(...points.map(point => point.y)) - Math.min(...points.map(point => point.y))) * 0.15) : 0
    for (const object of scene.objects) {
      if (object.type === 'Point' && (!Number.isFinite(object.x) || !Number.isFinite(object.y) || Math.abs(object.x) > 10000 || Math.abs(object.y) > 10000)) return unavailable
      if (object.type === 'Point' && object.style?.label === 'auto' && scene.objects.some(label =>
        label.type === 'Text' && label.style.visible && label.style.opacity > 0 && label.content === object.labelName
        && label.position.kind === 'fixed' && Math.hypot(label.position.x - object.x, label.position.y - object.y) <= labelRadius,
      )) object.style.label = null
      if (object.style && 'color' in object.style) object.style.color = object.style.color === '#000000' ? '#356442' : object.style.color
      if (object.style && 'width' in object.style) object.style.width = Math.min(4, Math.max(2, object.style.width))
      if (object.style && 'size' in object.style && object.style.size !== null) object.style.size = Math.min(18, Math.max(5, object.style.size))
    }
    const svg = renderSvg(scene, { width: 480, height: 340, padding: 36, labelSize: 22, background: '#ffffff' })
    if (svg.length > 100000 || /(?:NaN|Infinity)/.test(svg)) return unavailable
    // SVG-as-image is inert and isolates IDs between diagrams in the same answer.
    const html = `<figure class="math-diagram geometry-diagram"><figcaption>几何示意图</figcaption><img src="data:image/svg+xml,${encodeURIComponent(svg)}" alt="几何示意图，请结合上下文中的已知条件阅读" width="480" height="340" style="display:block;max-width:100%;height:auto" /><small>示意图不代替证明；以题目已知条件为准。</small></figure>`
    if (!strict) {
      if (cache.size >= 32) cache.delete(cache.keys().next().value!)
      cache.set(source, html)
    }
    return html
  } catch (error) {
    if (strict && error instanceof GeometryDslError && error.message.includes('不是直角') && error.location) {
      const line = normalizeGeometrySource(source).split('\n')[error.location.line - 1] || ''
      const mark = line.match(/^\s*mark\(\s*right\s*,\s*([A-Za-z_][A-Za-z0-9_]*)\s*,\s*([A-Za-z_][A-Za-z0-9_]*)\s*,\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/)
      if (mark) onError?.(`mark(right,${mark[1]},${mark[2]},${mark[3]}) 中间点 ${mark[2]} 为角的顶点，但按当前坐标该角不是直角。请检查直角顶点与坐标后重新调用。`)
    }
    const unmarked = withoutMarks(source)
    if (!strict && unmarked !== source) {
      const fallback = renderGeometryDiagram(unmarked)
      if (!fallback.includes('geometry-diagram-status')) {
        cache.set(source, fallback)
        return fallback
      }
    }
    return unavailable
  }
}

/** Use the actual renderer's bounded parser and evaluator before accepting a new Agent figure. */
export function geometryDiagramError(source: string): string | null {
  let detail = '图形未通过绘制校验。检查点和线已声明、每条构造均赋值，直角或等长标记与坐标真实一致；修正后重新调用。'
  const html = renderGeometryDiagram(source, true, message => { detail = message })
  return html.includes('geometry-diagram-status') ? detail : null
}
