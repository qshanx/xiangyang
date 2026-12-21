import { compileScene, displayNumber, readSceneArguments, sceneAnswer, sceneBounds, type Scene } from './diagram/coachScene'
import { cross, deg, distance, rotate } from './diagram/geometry-dsl/geometry/math'

const pair = { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } }
export const construction = {
  type: 'object', additionalProperties: false, required: ['lengths', 'goal'],
  description: '两条从同一支点伸出的定长线段，转动其中一条，比较两端的间距、折线路程、能否到达边界。只提交构造条件，坐标、关系、标注和操作由求解器统一生成。',
  properties: {
    lengths: { ...pair, items: { type: 'number', minimum: .001, maximum: 10000 }, description: '两段长度，用同一单位。按已知条件填写，未给长度可自选示意值。' },
    direction: { type: 'number', minimum: -360, maximum: 360, description: '第一段的方向角，单位度，默认0。' },
    goal: { type: 'string', enum: ['path', 'distance'], description: 'path 比较直达与绕行及等号条件；distance 观察距离范围及极值。' },
  },
}
export const inspect = {
  type: 'object', additionalProperties: false, required: ['at', 'relation'],
  properties: {
    at: { ...pair, description: '滑块范围内要比较的两个不同输入值' },
    relation: { type: 'string', enum: ['higher', 'lower', 'equal'], description: '第二个输入的第一个 plot 纵值相对第一个输入的关系。' },
  },
}

function only(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => keys.includes(k))
}

// The moving endpoint and the length plot share one parameter, including the
// collinear endpoints. The half-angle form avoids cancellation for equal arms.
function arms(value: unknown) {
  if (!only(value, ['lengths', 'direction', 'goal'])) return
  const { lengths, direction = 0, goal } = value
  if (goal !== 'path' && goal !== 'distance' || !Array.isArray(lengths) || lengths.length !== 2
      || !lengths.every(n => Number.isFinite(n) && n >= .001 && n <= 10000)
      || typeof direction !== 'number' || !(Math.abs(direction) <= 360)) return
  const [a, b] = lengths as number[]
  const low = Math.abs(a-b), high = a+b
  const B = rotate({ x: a, y: 0 }, deg(direction))
  const fields = {
    title: '定长转动与两端的距离', param: ['t', 0, 360, 60, '转角（度）'],
    let: { u: '(' + direction + '+t)*pi/180', x: b + '*cos(u)', y: b + '*sin(u)',
      s: 'sqrt(' + low + '^2+4*' + a + '*' + b + '*sin(t*pi/360)^2)' },
    views: [
      { marks: [['circle', 0, 0, b], ['line', 0, 0, B.x, B.y], ['line', 0, 0, 'x', 'y'],
        ['line', B.x, B.y, 'x', 'y'], ['point', 0, 0, 'A'], ['point', B.x, B.y, 'B'], ['point', 'x', 'y', 'C']] },
      { axes: ['转角（度）', 'BC'], marks: [['plot', 's']] },
    ],
  }
  const scene = compileScene(JSON.stringify({ type: 'scene', ...fields }))
  if (!scene) return
  const num = (n: number) => Number(n.toPrecision(12))
  const bounds = sceneBounds(scene.samples.map(frame => frame[1]))
  // A small, positive separation must never become zero in the readout.
  // Keep the two stated extrema reproducible at the graph's own precision.
  if ([low, high].some(n => Number(displayNumber(n, bounds.high - bounds.low)) !== num(n))) return
  const close = (x: number, y: number) => Math.abs(x-y) <= 1e-9 * high
  for (const t of [...scene.times, 0, 180, 360]) {
    const frame = scene.at(t)
    if (!frame) return
    const [shape, [plot]] = frame
    const [x, y] = shape[6].values
    const C = { x, y }, n = distance(B, C)
    if (!close(Math.hypot(x, y), b) || !close(n, plot.values[1]) ||
        !close(distance(C, rotate({ x: b, y: 0 }, deg(direction + t))), 0)) return
    if (t % 180 === 0 && (!close(cross(B, C)/a, 0) || !close(n, t === 180 ? high : low))) return
  }
  const heading = goal === 'path' ? '直达与绕行' : '两端间距'
  const explanation = '**图上核对 · ' + heading + '**　从 B 到 C，直线段 BC 最短。绕过不在直线 BC 上的 A，路就更长，所以 **BA + AC > BC**。把任意一边看成直达路线，道理都一样。'
  const observation = '示意中 AB = ' + a + '，AC = ' + b + '。只转动 AC，长度不变。转到 180°，A 在 B、C 之间，BC 最长为 ' +
    num(high) + '，正好等于两段之和。回到 0°，BC 最短为 ' + num(low) + (low ? '' : '（B、C 重合）') +
    '。这两种位置三点共线，围不成三角形。\n\n能围成时，**' + num(low) + ' < BC < ' + num(high) + '**。'
  return { ...fields, explanation, observation }
}

function compare(scene: Scene, input: unknown) {
  if (!only(input, ['at', 'relation']) || !scene.views[0]?.axes || !scene.param) return
  const { at, relation } = input
  if (!Array.isArray(at) || at.length !== 2 || at[0] === at[1] || !at.every(Number.isFinite)) return
  const span = scene.param.max - scene.param.min
  if (at.some(t => Number(displayNumber(t, span)) !== t || Number(t.toPrecision(10)) !== t)) return
  const output = (t: number) => {
    const plots = scene.at(t)?.[0].filter(m => m.kind === 'plot')
    return plots?.length === 1 ? plots[0].values[1] : undefined
  }
  const a = output(at[0]), b = output(at[1])
  if (a === undefined || b === undefined) return
  const { high, low } = sceneBounds(scene.samples.map(frame => frame[0]))
  const left = displayNumber(a, high-low), right = displayNumber(b, high-low)
  const eps = 16 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b))
  const actual = b-a > eps ? 'higher' : b-a < -eps ? 'lower' : 'equal'
  if (actual !== relation || (left === right) !== (actual === 'equal')) return
  const reading = (t: number, y: number, shown: string) =>
    '输入 ' + t + ' 时输出' + (Number(shown) === y ? '为 ' : '约为 ') + shown
  return '**图上核对 · 两次读数**　' + reading(at[0], a, left) + '，' + reading(at[1], b, right) + '。'
}

export function renderLinkedScene(raw: string, prefix: string) {
  const args = readSceneArguments(raw, prefix)
  if (!args) return
  if (!('construction' in args || 'inspect' in args)) return sceneAnswer(raw, prefix, true)
  const { explanation, observation, ...fields } = args
  if (explanation !== undefined && (typeof explanation !== 'string' || explanation.length > 8000)
      || observation !== undefined && (typeof observation !== 'string' || observation.length > 1000)) return
  const fail = [explanation, '图示条件无法核对，未显示这一幅图。'].filter(Boolean).join('\n\n')
  let answer: string | undefined
  if ('construction' in fields) {
    if (Object.keys(fields).length !== 1) return fail
    const linked = arms(fields.construction)
    if (linked) answer = sceneAnswer(JSON.stringify(linked), prefix, true)
  } else {
    const { inspect, ...plot } = fields
    if (!only(plot, ['title', 'param', 'let', 'views'])) return fail
    const scene = compileScene(JSON.stringify({ type: 'scene', ...plot }))
    const reading = scene?.param && compare(scene, inspect)
    if (reading) answer = sceneAnswer(JSON.stringify({ ...plot, explanation: reading,
      observation: '点击输入数值或拖动滑块核对这两个位置。比较仅针对这两次取值。' }), prefix, true)
  }
  if (!answer?.includes('[xy1-scene-inline]')) return fail
  const source = [explanation, observation].filter(Boolean).join('\n\n')
  return source ? answer + '\n\n#### AI 原说明\n\n' + source : answer
}
