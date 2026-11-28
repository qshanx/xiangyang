const coordinateOption = /^\(([+-]?\d{1,5}),([+-]?\d{1,5})\)$/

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
