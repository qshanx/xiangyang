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
  const coordinates = options.map(({ content }) => /^\(([+-]?\d{1,5}),([+-]?\d{1,5})\)$/.exec(normalizeRotationMath(content)))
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
