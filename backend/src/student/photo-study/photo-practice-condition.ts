// Fully match the task before comparing the two parameter intervals.
export function solvePhotoPracticeCondition(stem: string, options?: Array<{ label: string; content: string }>) {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = stem.replace(/\\leq?(?![a-z])|<=/g, '≤').replace(/\s+/g, '').replace(/\$([^$]+)\$/g, '$1')
    .replace(/x²|x\^\{2\}/g, 'x^2').replace(/−/g, '-')
  const inequality = /^设p[:：]0≤(?<parameter>[a-z])(≤)([1-9]\d{0,3})[;；,，]q[:：]关于x的不等式\k<parameter>x\^2-([1-9]\d{0,3})\k<parameter>x\+([1-9]\d{0,3})>0对任意实数x恒成立[。.]则p是q的(?:（）|\(\))条件[。.]?$/.exec(text)
  const match = inequality ?? /^“0≤(?<parameter>[a-z])([<≤])([1-9]\d{0,3})”是“函数y=\\(?:dfrac|tfrac|frac)\{1\}\{\\sqrt\{\k<parameter>x\^2-([1-9]\d{0,3})\k<parameter>x\+([1-9]\d{0,3})\}\}的定义域为\\mathbb(?:R|\{R\})”的(?:（）|\(\))条件[。.]?$/.exec(text)
  if (!match) return
  const [, parameter, pUpperSign] = match
  const [pEnd, twiceShift, constant] = match.slice(3).map(Number)
  if (twiceShift % 2 || ['p', 'q', 'x'].includes(parameter)) return
  const relationOptions = options?.map(({ content }) => content.replace(/\s+|而|条件/g, '').replace(/^(?:必要充分|充要)$/, '充分必要'))
  if (!options || relationOptions?.length !== 4 ||
    !['必要不充分', '充分不必要', '充分必要', '既不充分也不必要'].every(relation => relationOptions.includes(relation))) return

  const shift = twiceShift / 2
  const square = shift * shift
  // For a > 0 the minimum is attained at x = shift. The inequality
  // fails for a < 0 and holds for a = 0. Thus q has the open upper bound.
  const scaledEnd = pEnd * square
  const equivalent = scaledEnd === constant && pUpperSign === '<'
  const strictlyNarrower = scaledEnd < constant
  const relation = equivalent ? '充分必要' : strictlyNarrower ? '充分不必要' : '必要不充分'
  const qEnd = constant % square ? '\\frac{' + constant + '}{' + square + '}' : String(constant / square)
  const bound = '$0\\le ' + parameter + '<' + qEnd + '$'
  const conclusion = equivalent ? '$p$ 与 $q$ 互相推出'
    : strictlyNarrower ? '$p$ 能推出 $q$，$q$ 不能推出 $p$' : '$q$ 能推出 $p$，$p$ 不能推出 $q$'
  const premise = inequality ? '' : '依次记两个命题为 $p$、$q$。函数的定义域为实数集等价于分母的被开方数对所有实数 $x$ 恒大于 0。'
  const explanation = premise + '当 $' + parameter + '<0$ 时，二次项向下，不能恒大于 0。当 $' + parameter +
    '=0$ 时，不等式恒成立。当 $' + parameter + '>0$ 时，在 $x=' + shift +
    '$ 处取最小值 $' + constant + '-' + (square === 1 ? '' : square) + parameter + '$，所以 $q$ 等价于 ' + bound + '。' +
    conclusion + '，所以 $p$ 是 $q$ 的' + relation + '条件。'
  return { label: options[relationOptions.indexOf(relation)].label, explanation }
}

/** Accept the visual transcription of the same radical-domain condition. */
export function solveMobilePhotoPracticeCondition(stem: string, options: Array<{ label: string; content: string }>) {
  if (!stem.includes('定义域为')) return
  const latex = stem.replace(/1\s*\/\s*√\(([^()]+)\)/g, (_, radicand: string) => `\\frac{1}{\\sqrt{${radicand.replace(/x²/g, 'x^2')}}}`)
  const canonical = latex
    .replace(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]|\$\$([^$]+)\$\$/g, (_, inline, display, dollars) => `$${inline ?? display ?? dollars}$`)
    .replace(/\\(?:mathbf|mathrm)\s*(?:\{\s*R\s*\}|R\b)/g, '\\mathbb{R}')
    .replace(/(定义域为\s*\$?\s*)[Rℝ](?=\s*\$?\s*”)/g, '$1\\mathbb{R}')
  const solved = solvePhotoPracticeCondition(canonical, options)
  if (!solved) return
  const title = latex.replace(/(\$\$[^$]*\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])|(?:y\s*=\s*)?\\(?:dfrac|tfrac|frac)\s*\{\s*1\s*\}\s*\{\s*\\sqrt\s*\{(?:[^{}]|\{\s*2\s*\})+\}\s*\}|\\(?:mathbb|mathbf|mathrm)\s*(?:\{\s*R\s*\}|R\b)/g,
    (part, delimited) => delimited ? part : `$${part}$`)
  return { ...solved, title }
}
