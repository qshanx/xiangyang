import type { UploadedWrongQuestionGeometryDiagram } from '../student-wrong-question-ai-analysis.service'

export function missingTriangleBoardOrientation(prompt: string, diagram?: UploadedWrongQuestionGeometryDiagram) {
  const stem = prompt.normalize('NFKC').replace(/\\(?:overrightarrow|mathrm)\{([A-Z]{1,3})\}/g, '$1')
    .replace(/[\s$]|\\[()[\]]/g, '')
  if (!stem.includes('三角板') || !/(?:旋转|转动|转过)(?:的|了|最小)*(?:角度?|多少度|度数)/.test(stem)) return false
  const center = /绕(?:点)?([A-Z])点?,?(?:按|沿)?(?:顺|逆)时针(?:方向)?(?:旋转|转动)/.exec(stem)?.[1]
    ?? /(?:顺|逆)时针(?:方向)?绕(?:点)?([A-Z])点?(?:旋转|转动)/.exec(stem)?.[1]
  const endpoint = /(?:点)?([A-Z])(?:[_^]?(?:\{\d+\}|\d+)|[′’'])?(?:落在|到达|在|位于|落到|转到|转至)(?:射线|直线|线段)?([A-Z])([A-Z])的?反向延长线/.exec(stem)
  if (!center || !endpoint) return false

  const [, moving, rayOrigin, fixed] = endpoint
  // With two different rays about the same center, reflection reverses the turn.
  if (center !== rayOrigin || new Set([center, moving, fixed]).size !== 3) return false

  const fixedRay = center + fixed
  const movingRay = center + moving
  const fixedLine = `(?:${fixedRay}|${fixed}${center})`
  const initial = `(?:点?${moving}|(?:射线|边)?${movingRay})(?:位于|在|处于)`
  const clauseEnd = '(?=[,。;]|$)'
  const raySide = new RegExp(`${initial}射线${fixedRay}的?(?:左侧|右侧|左边|右边)${clauseEnd}`)
  const directedAngle = new RegExp(`从(?:射线)?${fixedRay}(?:开始)?(?:顺|逆)时针(?:旋转|转过|量取)[^,。;]*?(?:到达|得到|到)(?:射线)?${movingRay}${clauseEnd}`)
  const horizontal = new RegExp(`(?:射线)?${fixedLine}水平(?:朝|向)(?:正)?[左右]${clauseEnd}`)
  const aboveOrBelow = new RegExp(`${initial}(?:直线|射线|边)?${fixedLine}的?(?:上方|下方|上侧|下侧)${clauseEnd}`)
  if (raySide.test(stem) || directedAngle.test(stem) || (horizontal.test(stem) && aboveOrBelow.test(stem))) return false
  if (!diagram) return true

  // Only use the diagram that will be saved with this card, with both actual rays drawn.
  const points = [center, moving, fixed].map(label => diagram.points.filter(point => point.label === label))
  if (points.some(matches => matches.length !== 1)) return true
  const [[origin], [initialPoint], [reference]] = points
  const hasRay = (point: typeof origin) => diagram.segments.some(({ from, to }) =>
    (from === origin.id && to === point.id) || (to === origin.id && from === point.id))
  const crossProduct = (initialPoint.x - origin.x) * (reference.y - origin.y) - (initialPoint.y - origin.y) * (reference.x - origin.x)
  return crossProduct === 0 || !hasRay(initialPoint) || !hasRay(reference)
}
