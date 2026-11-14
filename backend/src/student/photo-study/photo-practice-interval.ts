/**
 * Only solve the fully matched positive-denominator template. For x+y=s,
 * the attainable minimum of a/x+m/y is (sqrt(a)+sqrt(m))²/s.
 */
export function solvePhotoPracticeInterval(stem: string) {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = stem.replace(/\s+/g, '').replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\(?:dfrac|tfrac|frac)\{([1-9]\d{0,3}|m)\}\{([xy])\}/g, '$1/$2')
    .replace(/\\(?:geq|ge)(?![a-z])/g, '≥').replace(/>=/g, '≥')
    .replace(/,/g, '，').replace(/\(用区间表示\)/g, '（用区间表示）').replace(/\.$/, '。')
  const match = /^已知m>0，(?:xy>0|x>0，y>0)，(?:当)?x\+y=([1-9]\d{0,3})时，不等式([1-9]\d{0,3})\/x\+m\/y≥([1-9]\d{0,3})恒成立，则m的取值范围是_+（用区间表示）。?$/.exec(text)
  if (!match) return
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
  return { endpoint, lower, explanation }
}
