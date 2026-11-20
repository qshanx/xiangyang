function solveRadicalDomain(stem: string) {
  const match = /^已知函数y=\\(?:dfrac|tfrac|frac)\{1\}\{\\sqrt\{ax\^2-([1-9]\d{0,3})ax\+([1-9]\d{0,3})\}\}的定义域为\\mathbb(?:R|\{R\})，则实数a的取值范围是_+（用区间表示）。?$/.exec(stem)
  if (!match) return
  const [twiceShift, constant] = match.slice(1).map(Number)
  if (twiceShift % 2) return
  const shift = twiceShift / 2
  const square = shift * shift
  if (constant % square) return
  const upper = constant / square
  const minimum = `${constant}-${square === 1 ? '' : square}a`
  const explanation = `分母中的根式必须对所有实数 $x$ 有意义且不为 0，所以被开方数恒大于 0。当 $a<0$ 时二次项开口向下，不满足条件。当 $a=0$ 时被开方数恒为 $${constant}$。当 $a>0$ 时，在 $x=${shift}$ 处取最小值 $${minimum}$，要求 $${minimum}>0$。因此 $a$ 的范围是 $[0,${upper})$。`
  return { endpoint: 0, lower: '[', upper, target: '函数定义域', explanation }
}

export function solvePhotoPracticeInterval(stem: string, allowRadicalDomain = false) {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = stem.replace(/\s+/g, '').replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\(?:dfrac|tfrac|frac)\{([1-9]\d{0,3}|m)\}\{([xy])\}/g, '$1/$2')
    .replace(/\\(?:geq|ge)(?![a-z])/g, '≥').replace(/>=/g, '≥')
    .replace(/,/g, '，').replace(/\(用区间表示\)/g, '（用区间表示）').replace(/\.$/, '。')
  const match = /^已知m>0，(?:xy>0|x>0，y>0)，(?:当)?x\+y=([1-9]\d{0,3})时，不等式([1-9]\d{0,3})\/x\+m\/y≥([1-9]\d{0,3})恒成立，则m的取值范围是_+（用区间表示）。?$/.exec(text)
  if (!match) return allowRadicalDomain ? solveRadicalDomain(text.replace(/x²|x\^\{2\}/g, 'x^2').replace(/−/g, '-')) : undefined
  // For x+y=s, the attainable minimum of a/x+m/y is (sqrt(a)+sqrt(m))²/s.
  const [sum, coefficient, lowerBound] = match.slice(1).map(Number)
  const product = sum * lowerBound
  const radical = product * coefficient
  const root = Math.floor(Math.sqrt(radical))
  // This narrow path returns exact integer endpoints only. Leave other
  // templates and irrational endpoints to the existing independent grader.
  if (product > coefficient && root * root !== radical) return
  const endpoint = product <= coefficient ? 0 : product + coefficient - 2 * root
  const lower = endpoint === 0 ? '(' : '['
  const interval = `${lower}${endpoint},+∞)`
  const explanation = `由柯西不等式，左边的最小值为 $(\\sqrt{${coefficient}}+\\sqrt{m})^2/${sum}$，当 $x:y=\\sqrt{${coefficient}}:\\sqrt{m}$ 时取到。令最小值不小于 ${lowerBound}，并结合 $m>0$，得 ${interval}。`
  return { endpoint, lower, upper: undefined, target: '参数恒成立', explanation }
}
