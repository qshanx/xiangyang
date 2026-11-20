// Fully match the task before deriving the two implications for the closed interval
// p and the strict quadratic inequality that defines q.
export function solvePhotoPracticeCondition(stem: string, options?: Array<{ label: string; content: string }>) {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = stem.replace(/\\leq?(?![a-z])|<=/g, '≤').replace(/\s+/g, '').replace(/\$([^$]+)\$/g, '$1')
    .replace(/x²|x\^\{2\}/g, 'x^2').replace(/−/g, '-')
  const match = /^设p[:：]0≤a≤([1-9]\d{0,3})[;；,，]q[:：]关于x的不等式ax\^2-([1-9]\d{0,3})ax\+([1-9]\d{0,3})>0对任意实数x恒成立[。.]则p是q的(?:（）|\(\))条件[。.]?$/.exec(text)
  if (!match) return
  const [pEnd, twiceShift, constant] = match.slice(1).map(Number)
  if (twiceShift % 2) return
  const relationOptions = options?.map(({ content }) => content.replace(/\s+|而|条件/g, '').replace(/^(?:必要充分|充要)$/, '充分必要'))
  if (!options || relationOptions?.length !== 4 ||
    !['必要不充分', '充分不必要', '充分必要', '既不充分也不必要'].every(relation => relationOptions.includes(relation))) return

  const shift = twiceShift / 2
  const square = shift * shift
  // For a > 0 the minimum is attained at x = shift. The inequality
  // fails for a < 0 and holds for a = 0. Thus q has the open upper bound.
  const sufficient = pEnd * square < constant
  const relation = sufficient ? '充分不必要' : '必要不充分'
  const qEnd = constant % square ? '\\frac{' + constant + '}{' + square + '}' : String(constant / square)
  const bound = '$0\\le a<' + qEnd + '$'
  const conclusion = sufficient ? '$p$ 能推出 $q$，$q$ 不能推出 $p$' : '$q$ 能推出 $p$，$p$ 不能推出 $q$'
  const explanation = '当 $a<0$ 时，二次项向下，不能恒大于 0。当 $a=0$ 时，不等式恒成立。当 $a>0$ 时，在 $x=' + shift +
    '$ 处取最小值 $' + constant + '-' + (square === 1 ? '' : square) + 'a$，所以 $q$ 等价于 ' + bound + '。' +
    conclusion + '，所以 $p$ 是 $q$ 的' + relation + '条件。'
  return { label: options[relationOptions.indexOf(relation)].label, explanation }
}
