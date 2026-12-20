export type Mark = {
  kind: 'plot' | 'trace' | 'line' | 'arrow' | 'circle' | 'point' | 'text'
  values: number[]
  label?: string
}
export type Frame = Mark[][]
export type Scene = {
  title: string
  param?: { name: string; min: number; max: number; start: number; label: string }
  views: { axes?: [string, string] }[]
  samples: Frame[]
  times: number[]
  at: (t: number) => Frame | undefined
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid scene')
}

function record(value: unknown, allowed?: string[]): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value))
  const proto = Object.getPrototypeOf(value)
  check(proto === null || proto === Object.prototype)
  const keys = Reflect.ownKeys(value)
  check(keys.length <= 16 && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return typeof key === 'string' && (!allowed || allowed.includes(key)) && field?.enumerable && field.value !== undefined
  }))
  return value as Record<string, unknown>
}

function tuple(value: unknown, min: number, max: number): unknown[] {
  check(Array.isArray(value) && value.length >= min && value.length <= max)
  check(Object.getPrototypeOf(value) === Array.prototype && Reflect.ownKeys(value).length === value.length + 1)
  for (let i = 0; i < value.length; i++) check(Object.getOwnPropertyDescriptor(value, i)?.value !== undefined)
  return value
}

function coordinate(value: unknown): number {
  check(typeof value === 'number' && Math.abs(value) <= 1e6)
  return value
}

function text(value: unknown, limit = 20): string {
  check(typeof value === 'string' && value.length <= limit && value.trim())
  check(/^[\p{L}\p{M}\p{N}\p{Sm} °％%·，。！？（）、：()＋.,:′″^_+*/=\-]+$/u.test(value))
  check(!/[<>]|\/\/|\bon[a-z]+\s*=|\b(?:javascript|data|vbscript)\s*:|\b(?:alert|eval|prompt|fetch|function|confirm|import|setTimeout|setInterval|[a-z]+\.\w+)\s*\(/i.test(value))
  return value.trim()
}

type Range = [number, number]
type Step = (slots: Range[]) => Range
const functions = new Map<string, (x: number) => number>([
  ['sin', Math.sin], ['cos', Math.cos], ['sqrt', Math.sqrt], ['abs', Math.abs],
])

function unary(fn: (x: number) => number, [a, b]: Range): Range {
  const x = fn(a), y = fn(b)
  if (a === b || fn === Math.sqrt) return [x, y]
  if (fn === Math.abs) return [a <= 0 && b >= 0 ? 0 : Math.min(x, y), Math.max(x, y)]
  const peak = fn === Math.sin ? Math.PI / 2 : 0
  const includes = (phase: number) => Math.ceil((a - phase) / (2 * Math.PI)) <= (b - phase) / (2 * Math.PI)
  return [includes(peak + Math.PI) ? -1 : Math.min(x, y), includes(peak) ? 1 : Math.max(x, y)]
}

// A point is [t,t]. Evaluating [t0,t1] also catches poles between consecutive samples.
function binary(op: string, [a, b]: Range, [c, d]: Range): Range {
  if (op === '+') return [a + c, b + d]
  if (op === '-') return [a - d, b - c]
  if (op === '/') check(c > 0 || d < 0)
  if (op === '^') {
    check(a >= 0 || (c === d && Number.isInteger(c)))
    check(a > 0 || b < 0 || c > 0)
  }
  const apply = (x: number, y: number) => op === '*' ? x * y : op === '/' ? x / y : x ** y
  const ends = [apply(a, c), apply(a, d), apply(b, c), apply(b, d)]
  if (op === '^' && a < 0 && b > 0) ends.push(0)
  return [Math.min(...ends), Math.max(...ends)]
}

function expressions() {
  const names = new Map<string, number>([['pi', 1]])
  const steps: Step[] = []
  function add(step: Step) {
    check(steps.length < 192)
    return steps.push(step) + 1
  }
  function declare(name: unknown, slot: number) {
    check(typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(name))
    check(!(name in Object.prototype) && name !== 'prototype' && !names.has(name) && !functions.has(name))
    names.set(name, slot)
    return name
  }
  function compile(source: unknown): number {
    if (typeof source === 'number') {
      const x = coordinate(source)
      return add(() => [x, x])
    }
    check(typeof source === 'string' && source.length <= 128)
    const tokens = source.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9_]*|[^ ]/g)
    check(tokens && tokens.length <= 64)
    let i = 0
    const parse = (min: number, depth: number): number => {
      check(depth <= 16 && i < tokens.length)
      const token = tokens[i++]
      let left: number
      if (token === '-' || token === '+') {
        const arg = parse(2, depth + 1)
        left = token === '+' ? arg : add(s => [-s[arg][1], -s[arg][0]])
      } else if (token === '(' || functions.has(token)) {
        const fn = functions.get(token)
        if (fn) check(tokens[i++] === '(')
        const arg = parse(0, depth + 1)
        check(tokens[i++] === ')')
        left = fn ? add(s => unary(fn, s[arg])) : arg
      } else if (/^[\d.]/.test(token)) {
        const x = coordinate(Number(token))
        left = add(() => [x, x])
      } else {
        const slot = names.get(token)
        check(slot !== undefined)
        left = slot
      }
      for (;;) {
        const op = tokens[i]
        const rank = op === '^' ? 3 : op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : 0
        if (rank <= min) return left
        i++
        const a = left, b = parse(op === '^' ? rank - 1 : rank, depth + 1)
        left = add(s => binary(op, s[a], s[b]))
      }
    }
    const slot = parse(0, 0)
    check(i === tokens.length)
    return slot
  }
  function run(a: number, b: number) {
    const slots: Range[] = [[a, b], [Math.PI, Math.PI]]
    for (const step of steps) {
      const range = step(slots)
      check(Math.abs(range[0]) <= 1e9 && Math.abs(range[1]) <= 1e9)
      slots.push(range)
    }
    return slots
  }
  return { declare, compile, run }
}

const arity: Record<Mark['kind'], number> = { plot: 1, trace: 2, line: 4, arrow: 4, circle: 3, point: 2, text: 2 }

// JSON.parse keeps the last value for repeated keys. Reject ambiguous input
// before compiling, including the same key written with an escape sequence.
function keyCount(json: string) {
  return json.match(/"(?:[^"\\]|\\.)*"\s*:?/g)?.filter(s => s.endsWith(':')).length
}

export function compileScene(raw: string): Scene | undefined {
  try {
    check(raw.length <= 1024)
    const value: unknown = JSON.parse(raw)
    check(keyCount(raw) === keyCount(JSON.stringify(value)))
    const scene = record(value, ['type', 'title', 'param', 'let', 'views'])
    check(scene.type === 'scene')
    const title = scene.title === undefined ? '数学图示' : text(scene.title, 40)
    const { declare, compile, run } = expressions()
    let param: Scene['param']
    if (scene.param !== undefined) {
      const [key, lo, hi, initial = lo, caption = key] = tuple(scene.param, 3, 5)
      const name = declare(key, 0), min = coordinate(lo), max = coordinate(hi), start = coordinate(initial)
      check(min < max && min <= start && start <= max)
      param = { name, min, max, start, label: text(caption) }
    }
    if (scene.let !== undefined) {
      for (const [name, source] of Object.entries(record(scene.let))) declare(name, compile(source))
    }
    const views: Scene['views'] = []
    const coordinates = new Set<number>()
    let count = 0
    const plans = tuple(scene.views, 1, 2).map(raw => {
      const view = record(raw, ['axes', 'marks'])
      if (view.axes === undefined) views.push({})
      else {
        const [x, y] = tuple(view.axes, 2, 2)
        views.push({ axes: [text(x), text(y)] })
      }
      return tuple(view.marks, 1, 16).map(item => {
        const [tag, ...args] = tuple(item, 2, 5)
        check(++count <= 16 && typeof tag === 'string' && Object.prototype.hasOwnProperty.call(arity, tag))
        const kind = tag as Mark['kind']
        if (kind === 'plot' || kind === 'trace') check(param)
        const label = kind === 'text' || (kind === 'point' && args.length === 3) ? text(args.pop()) : undefined
        check(args.length === arity[kind])
        const indices = args.map(compile)
        if (kind === 'plot') indices.unshift(0)
        for (const index of indices) coordinates.add(index)
        return (slots: Range[]): Mark => {
          const values = indices.map(i => {
            const [lo, hi] = slots[i]
            coordinate(hi)
            return coordinate(lo)
          })
          if (kind === 'circle') check(values[2] > 0)
          return label ? { kind, values, label } : { kind, values }
        }
      })
    })
    const { min, max, start } = param ?? { min: 0, max: 0, start: 0 }
    function frame(a: number, b: number) {
      const slots = run(a, b)
      return plans.map(view => view.map(mark => mark(slots)))
    }
    function at(t: number): Frame | undefined {
      if (!Number.isFinite(t) || (param && (t < min || t > max))) return
      try { return frame(t, t) } catch { return }
    }
    const samples: Frame[] = []
    const times: number[] = []
    function append(t: number, slots: Range[]) {
      check(samples.length < 641)
      samples.push(plans.map(view => view.map(mark => mark(slots))))
      times.push(t)
    }
    // A fixed grid can miss a narrow peak or sample a periodic curve only at
    // its zeros. Check the full interval, and refine only where the picture
    // could hide a turn. Reject unresolved detail instead of drawing a false line.
    const countSteps = param ? 160 : 0
    const grid = Array.from({ length: countSteps + 1 }, (_, i) => {
      const t = i === countSteps ? max : min + (max - min) * i / countSteps
      return { t, slots: run(t, t) }
    })
    const first = grid[0]
    const startSlots = run(start, start)
    const scales = [...coordinates].map(index => {
      const points = grid.map(point => point.slots[index][0])
      const initial = startSlots[index][0]
      return { index, span: Math.max(...points, initial) - Math.min(...points, initial) }
    })
    type Sample = typeof first
    function segment(a: Sample, b: Sample, depth: number) {
      check(b.t > a.t && depth <= 12)
      const bounds = run(a.t, b.t)
      for (const view of plans) for (const mark of view) mark(bounds)
      const mid = (a.t + b.t) / 2
      const center = { t: mid, slots: run(mid, mid) }
      const refine = scales.some(({index, span}) => {
        const l = a.slots[index][0], r = b.slots[index][0]
        const [low, high] = bounds[index]
        const error = Math.max(1e-10, span / 320)
        return high - low > Math.max(error, span / 10)
          || low < Math.min(l, r) - error || high > Math.max(l, r) + error
          || Math.abs(center.slots[index][0] - (l + r) / 2) > error
      })
      if (!refine) return append(b.t, b.slots)
      segment(a, center, depth + 1)
      segment(center, b, depth + 1)
    }
    append(first.t, first.slots)
    for (let i = 1; i < grid.length; i++) segment(grid[i - 1], grid[i], 0)
    if (param) check(at(start))
    return { title, param, views, samples, times, at }
  } catch { return }
}

// Convert only the model's own arguments into the same inert scene declaration
// used by older text transports. Never evaluate a script or repair the prose.
export function sceneAnswer(raw: string, prefix: string): string | undefined {
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value) || keyCount(raw) !== keyCount(JSON.stringify(value))) return
    const { explanation, observation, ...fields } = value
    // An embedded card could trigger answer handling or a second repair call.
    if ([prefix, explanation, observation].some(text => typeof text === 'string' && /\[\/?AI_COACH_|\[xy|(?:`{3,}|~{3,})\s*(?:math-diagram|geometry|geom)\b/i.test(text))) return
    if (typeof explanation !== 'string' || !explanation.trim() || explanation.length > 8000) return
    if (!Array.isArray(fields.param) || fields.param.length !== 5 || 'type' in fields || typeof fields.title !== 'string'
      || typeof observation !== 'string' || !observation.trim() || observation.length > 1000) return explanation
    const spec = JSON.stringify({ type: 'scene', ...fields })
    const line = "[xy1-scene-inline]: #xy '" + spec + "'"
    if (line.length > 1024 || !compileScene(spec)) return explanation
    return [explanation, line, observation].filter(Boolean).join('\n\n')
  } catch { return }
}
