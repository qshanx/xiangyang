import type { UploadedWrongQuestionGeometryDiagram } from '../student-wrong-question-ai-analysis.service'

const rotatedLabelSuffix = String.raw`(?:[_^]?(?:\{\d{1,3}\}|\d{1,3})|[′’'])`
const pointLabel = `[A-Z]${rotatedLabelSuffix}?`
const collinearRelation = '(?:(?:在|位于)(?:同一|一)(?:条)?直线上|共线)'
const collinearPoints = new RegExp(`(?:点)?(${pointLabel})(?:、|,|与|和)(?:点)?(${pointLabel})(?:、|,|与|和)(?:点)?(${pointLabel})(?:三点)?(依次)?${collinearRelation}`)

export function missingTriangleBoardOrientation(prompt: string, diagram?: UploadedWrongQuestionGeometryDiagram) {
  const stem = prompt.normalize('NFKC').replace(/\\(?:overrightarrow|mathrm)\{([A-Z]{1,3})\}/g, '$1')
    .replace(/[\s$]|\\[()[\]]/g, '')
  if (!stem.includes('三角板') || !/(?:旋转|转动|转过)(?:的|了|最小)*(?:角度?|多少度|度数)|(?:求|问)(?:最小)?转角|转角(?:等于|是多少)/.test(stem)) return false
  const center = /绕(?:点)?([A-Z])点?,?(?:按|沿)?(?:顺|逆)时针(?:方向)?(?:旋转|转动)/.exec(stem)?.[1]
    ?? /(?:顺|逆)时针(?:方向)?绕(?:点)?([A-Z])点?(?:旋转|转动)/.exec(stem)?.[1]
  if (!center) return false

  const endpoint = /(?:点)?([A-Z])(?:[_^]?(?:\{\d+\}|\d+)|[′’'])?(?:落在|到达|在|位于|落到|转到|转至)(?:射线|直线|线段)?([A-Z])([A-Z])的?反向延长线/.exec(stem)
  const collinear = collinearPoints.exec(stem)
  const rayAlignment = new RegExp(
    `(?:射线)?${center}(${pointLabel})(?:与|和)(?:射线)?${center}(${pointLabel})(?:(同向|反向|重合)|${collinearRelation})`,
  ).exec(stem)
  const onLine = collinear?.slice(1, 4) ?? (rayAlignment ? [center, rayAlignment[1], rayAlignment[2]] : [])
  const rotated = onLine.filter(label => label.length > 1)
  const rotatedPoint = rotated.length === 1 && onLine.includes(center) ? rotated[0] : undefined
  const moving = endpoint?.[1] ?? rotatedPoint?.[0]
  const fixed = endpoint?.[3] ?? onLine.find(label => label.length === 1 && label !== center)
  // With two different rays about the same center, reflection reverses the turn.
  if (!moving || !fixed || (endpoint && endpoint[2] !== center) || new Set([center, moving, fixed]).size !== 3) return false

  // Collinearity alone admits both directions on the line, even with a known initial pose.
  const shortestTurn = /最小的?(?:旋转|转动)角(?:度)?|(?:旋转|转动)(?:的|了)?最小角(?:度)?|(?:旋转角(?:度)?|转角)(?:小于|不到)180(?:°|度)/.test(stem)
  const fixedRay = center + fixed
  const movingRay = center + moving
  const clauseEnd = '(?=[,。;]|$)'
  const rotatedLabel = rotatedPoint?.replace(/[{}^]/g, '\\$&')
  const explicitFinalRay = rotatedLabel && new RegExp(
    `(?:(?:点)?${rotatedLabel}(?:在|位于|落在)射线${fixedRay}上?|射线${center}${rotatedLabel}与(?:射线)?${fixedRay}(?:同向|反向|重合))${clauseEnd}`,
  ).test(stem)
  const finalRayKnown = !!endpoint || !!collinear?.[4] || !!rayAlignment?.[3] || shortestTurn || explicitFinalRay

  const fixedLine = `(?:${fixedRay}|${fixed}${center})`
  const initial = `(?:点?${moving}|(?:射线|边)?${movingRay})(?:位于|在|处于)`
  const raySide = new RegExp(`${initial}射线${fixedRay}的?(?:左侧|右侧|左边|右边)${clauseEnd}`)
  const directedAngle = new RegExp(`从(?:射线)?${fixedRay}(?:开始)?(?:顺|逆)时针(?:旋转|转过|量取)[^,。;]*?(?:到达|得到|到)(?:射线)?${movingRay}${clauseEnd}`)
  const horizontal = new RegExp(`(?:射线)?${fixedLine}水平(?:朝|向)(?:正)?[左右]${clauseEnd}`)
  const aboveOrBelow = new RegExp(`${initial}(?:直线|射线|边)?${fixedLine}的?(?:上方|下方|上侧|下侧)${clauseEnd}`)
  if (finalRayKnown && (raySide.test(stem) || directedAngle.test(stem) || (horizontal.test(stem) && aboveOrBelow.test(stem)))) return false
  if (!diagram) return true

  // Only use the diagram saved with this card. Both initial rays and any missing terminal ray must be drawn.
  const points = [center, moving, fixed].map(label => diagram.points.filter(point => point.label === label))
  if (points.some(matches => matches.length !== 1)) return true
  const [[origin], [initialPoint], [reference]] = points
  const hasRay = (point: typeof origin) => diagram.segments.some(({ from, to }) =>
    (from === origin.id && to === point.id) || (to === origin.id && from === point.id))
  const crossProduct = (initialPoint.x - origin.x) * (reference.y - origin.y) - (initialPoint.y - origin.y) * (reference.x - origin.x)
  if (crossProduct === 0 || !hasRay(initialPoint) || !hasRay(reference)) return true
  if (finalRayKnown) return false
  if (!rotatedPoint) return true

  const normalizePoint = (label: string) => label.normalize('NFKC').replace(/[_^{}]/g, '').replace(/[′’]/g, "'")
  const finalPoints = diagram.points.filter(point => normalizePoint(point.label) === normalizePoint(rotatedPoint))
  if (finalPoints.length !== 1 || !hasRay(finalPoints[0])) return true
  const [finalPoint] = finalPoints
  const finalX = finalPoint.x - origin.x, finalY = finalPoint.y - origin.y
  const referenceX = reference.x - origin.x, referenceY = reference.y - origin.y
  return (finalX === 0 && finalY === 0)
    || Math.abs(finalX * referenceY - finalY * referenceX) > 1e-9 * Math.hypot(finalX, finalY) * Math.hypot(referenceX, referenceY)
}
