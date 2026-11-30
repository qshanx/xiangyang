import type { UploadedWrongQuestionGeometryDiagram } from '../student-wrong-question-ai-analysis.service'

const coordinateOption = /^\(([+-]?\d{1,5}),([+-]?\d{1,5})\)$/
const angleCorrespondence = String.raw`点?\k<point>的对应点是点?\k<point>',点?\k<other>的对应点是点?\k<other>'`
const triangleAngleQuestion = new RegExp(
  String.raw`^(?:如图(?:所示)?[,。])?(?:将|把)△(?<center>[A-Z])(?<point>[A-Z])(?<other>[A-Z])绕点\k<center>(?:按)?(?:顺|逆)时针旋转(?<rotation>\d{1,3})°(?:后)?得到△\k<center>'?\k<point>'\k<other>'` +
  String.raw`(?:\(${angleCorrespondence}\)|[。,]${angleCorrespondence})?[。,]连接(?:线段)?\k<point>\k<point>'[。,]` +
  String.raw`(?:若|已知|如果)∠(?:\k<point>'\k<point>\k<other>|\k<other>\k<point>\k<point>')=(?<offset>\d{1,3})°[,。]` +
  String.raw`(?:则|求)∠(?:\k<center>\k<point>\k<other>|\k<other>\k<point>\k<center>|\k<point>\k<point>'\k<other>'|\k<other>'\k<point>'\k<point>)(?:的大小)?(?:是|为|等于)?(?:\(\))?[。?]?$`,
)

export function detectPhotoPracticeAngleAmbiguity(stem: string, diagram?: UploadedWrongQuestionGeometryDiagram) {
  const prompt = normalizeRotationMath(stem.replace(/\\(?:triangle|Delta)\b/g, '△').replace(/\\angle\b/g, '∠'))
  const match = triangleAngleQuestion.exec(prompt)?.groups
  if (!match || new Set([match.center, match.point, match.other]).size !== 3) return false
  const rotation = Number(match.rotation)
  const offset = Number(match.offset)
  if (rotation <= 0 || rotation >= 180 || offset <= 0 || offset >= 180) return false
  // Check whether either reflected ray makes the original triangle collinear.
  // When both triangles are possible, they give different angles at either vertex.
  const originalBaseAngle = (180 - rotation) / 2
  if (originalBaseAngle === offset || originalBaseAngle + offset === 180) return false
  return !(diagram && showsTriangleAnglePosition(diagram, match.point, [match.center, `${match.point}'`, match.other]))
}

function showsTriangleAnglePosition(diagram: UploadedWrongQuestionGeometryDiagram, vertex: string, ends: string[]) {
  const matches = [vertex, ...ends].map(label => diagram.points.filter(point => normalizeRotationMath(point.label) === label))
  if (matches.some(points => points.length !== 1)) return false
  const [[origin], ...endpoints] = matches
  const points = endpoints.flat()
  const hasRay = (point: typeof origin) => diagram.segments.some(({ from, to }) =>
    (from === origin.id && to === point.id) || (to === origin.id && from === point.id))
  if (!points.every(hasRay)) return false

  const [first, rotated, last] = points.map(point => ({ x: point.x - origin.x, y: point.y - origin.y }))
  const nonCollinear = (a: typeof first, b: typeof first) =>
    Math.abs(a.x * b.y - a.y * b.x) > 1e-9 * Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)
  return nonCollinear(first, rotated) && nonCollinear(rotated, last) && nonCollinear(first, last)
}

// A rotation that preserves a segment's vector cannot move its endpoints.
// Coordinate-only choices leave no valid answer for a nonzero translation.
export function detectPhotoPracticeTranslationContradiction(stem: string, options: Array<{ content: string }>) {
  if (!options.length || options.some(({ content }) => !coordinateOption.test(normalizeRotationMath(content)))) return false
  const text = normalizeRotationMath(stem)
  if (!/(?:则|问|求出?)(?:该)?旋转中心(?:的?坐标)?(?:是|为)?(?:[(。.?？:：]|$)/.test(text)) return false
  const points = new Map<string, [number, number]>()
  for (const [, label, prime, x, y] of text.matchAll(/点?([A-Z])('?)\(([+-]?\d{1,4}),([+-]?\d{1,4})\)/g)) {
    const coordinate: [number, number] = [Number(x), Number(y)]
    const known = points.get(label + prime)
    if (known && (known[0] !== coordinate[0] || known[1] !== coordinate[1])) return false
    points.set(label + prime, coordinate)
  }
  const base = [...points.keys()].filter(label => !label.endsWith("'"))
  if (base.length !== 2 || !base.every(label => points.has(label + "'"))) return false
  const [[ax, ay], [bx, by]] = base.map(label => points.get(label)!)
  if (ax === bx && ay === by) return false
  const [[apx, apy], [bpx, bpy]] = base.map(label => points.get(label + "'")!)
  return apx - ax === bpx - bx && apy - ay === bpy - by && (apx !== ax || apy !== ay)
}

// Solve only when the complete stem specifies the two points and a directed quarter turn.
export function solvePhotoPracticeRotation(stem: string, options?: Array<{ label: string; content: string }>) {
  if (!options || /\d\s+\d/.test(stem)) return
  const normalizedStem = normalizeRotationMath(stem)
  const match = /^在平面直角坐标系中,点(?<point>[A-Z])\(([+-]?\d{1,4}),([+-]?\d{1,4})\),点(?<center>[A-Z])\(([+-]?\d{1,4}),([+-]?\d{1,4})\)。将点\k<point>绕点\k<center>(顺|逆)时针旋转90°得到点\k<point>',则点\k<point>'的坐标是\(\)[。.]?$/.exec(normalizedStem)
    ?? /^点(?<point>[A-Z])\(([+-]?\d{1,4}),([+-]?\d{1,4})\)绕点(?<center>[A-Z])\(([+-]?\d{1,4}),([+-]?\d{1,4})\)(顺|逆)时针旋转90°后?得到点\k<point>',则(?:点)?\k<point>'的坐标是\(\)[。.]?$/.exec(normalizedStem)
  if (!match || match[1] === match[4]) return
  const [, point, px, py, center, cx, cy, direction] = match
  const dx = Number(px) - Number(cx)
  const dy = Number(py) - Number(cy)
  const [x, y] = direction === '逆' ? [-dy, dx] : [dy, -dx]
  const result = [Number(cx) + x, Number(cy) + y]
  const coordinates = options.map(({ content }) => coordinateOption.exec(normalizeRotationMath(content)))
  if (coordinates.some(value => !value)) return
  const matching = options.filter((_, index) => Number(coordinates[index]?.[1]) === result[0] && Number(coordinates[index]?.[2]) === result[1])
  if (matching.length !== 1) return
  const explanation = `点 ${point} 相对旋转中心 ${center} 的向量为 $(${dx},${dy})$，${direction}时针旋转 90° 后为 $(${x},${y})$，加回中心坐标，得到 $(${result.join(',')})$。`
  return { label: matching[0].label, explanation, target: '坐标旋转' }
}

function normalizeRotationMath(value: string) {
  return value.normalize('NFKC').replace(/−/g, '-').replace(/[′’]/g, "'")
    .replace(/\^\{?\\circ\}?/g, '°').replace(/\^\{?\\prime\}?/g, "'")
    .replace(/\\(?:left|right)\b/g, '').replace(/\\[()[\]]/g, '').replace(/[\s$]/g, '')
}

const segmentOverlap = new RegExp(
  String.raw`绕点?[A-Z](?:按)?(?:(?:顺|逆)时针(?:方向)?)?旋转(?:了?\d{1,3}(?:\.\d+)?°)?` +
  String.raw`(?:后[,。]?(?:使得?|让)?|[,。]?(?:使得?|让))(?:(?:两条)?线段|边)?([A-Z]'?[A-Z]'?)(?:与|和)(?:线段|边)?([A-Z]'?[A-Z]'?)(?:完全)?重合(?=[,。.;]|$)`,
)
const segmentLength = /(?:^|[,.。;:!?、(]|已知|且|其中|及|和|与)(?:线段|边)?([A-Z]'?[A-Z]'?)=(\d{1,6})(?:\.(\d{1,3}))?(毫米|厘米|米|mm|cm|m)(?=$|[,。;:!?、)及且和与])/g
const micrometersPerUnit = { 毫米: 1_000, 厘米: 10_000, 米: 1_000_000, mm: 1_000, cm: 10_000, m: 1_000_000 }

function segmentKey(label: string) {
  return label.split(/(?=[A-Z])/).sort().join('')
}

export function detectPhotoPracticeSegmentOverlapContradiction(stem: string): boolean {
  const text = normalizeRotationMath(stem.replace(/\\(?:[,;! ]|qquad\b|quad\b)|~/g, ''))
    .replace(/\\(?:text|mathrm)\{(毫米|厘米|米|mm|cm|m)\}/g, '$1')
    .replace(/\\overline\{([A-Z]'?[A-Z]'?)\}/g, '$1')
  // A question about whether coincidence is possible may have a valid negative answer.
  if (/(?:能否|可否|能不能|可不可以|是否(?:能|可以|可行|成立|可能)|(?:可行|可能|成立|可以|能做到|能实现)吗|(?:无法|不能|不可能|未能)(?:将|把))/.test(text)) return false

  const overlap = segmentOverlap.exec(text)
  if (!overlap) return false
  const first = segmentKey(overlap[1]), second = segmentKey(overlap[2])
  if (first === second) return false

  const lengths = new Map<string, number>()
  const givens = text.slice(0, overlap.index)
  for (const [, label, whole, fraction = '', unit] of givens.matchAll(segmentLength)) {
    const key = segmentKey(label)
    if (key !== first && key !== second) continue
    // Use integer micrometers so equivalent decimal lengths compare exactly.
    const length = Number(whole + fraction) * micrometersPerUnit[unit as keyof typeof micrometersPerUnit] / 10 ** fraction.length
    const previous = lengths.get(key)
    if (length === 0 || (previous !== undefined && previous !== length)) return false
    lengths.set(key, length)
  }
  return lengths.size === 2 && lengths.get(first) !== lengths.get(second)
}
