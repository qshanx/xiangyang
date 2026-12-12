const adjacentCenters = /以(?:该|此)?正方形(?:的)?相邻(?:的)?(?:两个|2个|两)顶点为圆心/
const sideLengthRadius = /以(?:正方形(?:的)?)?边长(?:(?:为)?\d+(?:\.\d+)?(?:厘米|毫米|米|cm|mm|m)?)?为半径/
const quarterArcs = /(?:画|作)(?:出)?(?:两条|2条)(?:四分之一|1\/4)圆弧/
const soleShadedBoundary = /(?:^|[,。;(])阴影(?:区域)?(?:的)?边界(?:只有|仅有|只由|仅由)(?:这)?(?:两条|2条)(?:圆)?弧(?:构成|组成)?(?=$|[,。;)])/

export function detectPhotoPracticeSquareAdjacentArcsContradiction(stem: string): boolean {
  const text = stem.normalize('NFKC')
    .replace(/\\(?:text|mathrm)\{(cm|mm|m|厘米|毫米|米)\}/g, '$1')
    .replace(/\\(?:tfrac|dfrac|frac)\{1\}\{4\}/g, '1/4')
    .replace(/\\(?:left|right)\b|\\[()[\],;!]|[\s$]/g, '')
  const givens = text.split(/下列|以下|下面/, 1)[0]
  // For adjacent centers a side-length radius places only one circle intersection inside the square.
  return /正方形(?:内|中)/.test(givens) && adjacentCenters.test(givens) && sideLengthRadius.test(givens)
    && quarterArcs.test(givens) && soleShadedBoundary.test(givens)
}
