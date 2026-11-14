// Every solution must have a in B. Enumerate those candidates and then compare the full sets.
export function solvePhotoPracticeSet(stem: string): { values: number[]; explanation: string } | undefined {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = stem.replace(/a²/g, 'a^2').replace(/\s+/g, '').replace(/−/g, '-')
    .replace(/\$([^$]+)\$/g, '$1').replace(/\\[{}]/g, match => match[1])
    .replace(/\\(?:left|right)(?=[{}])/g, '').replace(/a\^\{2\}/g, 'a^2').replace(/，/g, ',')
  const formula = /^已知集合A=\{([^{}]+)\},B=\{([^{}]+)\},且A=B。求实数a的值[。.]?$/.exec(text)
  if (!formula) return
  const terms = formula[1].split(',')
  if (terms.length !== 3 || terms[0] !== '1') return
  const linearPair = /^1,([2-9])a([+-][1-9]),a([+-][1-9])$/.exec(formula[2])
  const squarePair = /^1,a\^2,a([+-][1-9])$/.exec(formula[2])
  let candidates: number[]
  let pair: (a: number) => [number[], number[]]
  if (terms[1] === 'a' && /^a\^2$/.test(terms[2]) && linearPair) {
    const [, k, b, c] = linearPair.map(Number)
    const root = -b / (k - 1)
    if (!Number.isInteger(root)) return
    candidates = [1, root]
    pair = a => [[1, a, a*a], [1, k*a+b, a+c]]
  } else if (/^-?[1-9]\d?$/.test(terms[1]) && terms[1] !== '1' && terms[2] === 'a' && squarePair) {
    candidates = [0, 1]
    pair = a => [[1, Number(terms[1]), a], [1, a*a, a+Number(squarePair[1])]]
  } else return
  candidates = [...new Set(candidates)].sort((a, b) => a-b)
  const values = candidates.filter(a => {
    const [left, right] = pair(a).map(values => new Set(values))
    return left.size === right.size && [...left].every(n => right.has(n))
  })
  const explanation = `因为 a∈B，候选值只有 ${candidates.join('、')}。逐一代回比较两集合，${values.length ? '满足条件的值为 ' + values.join('、') + '。' : '都不相等，所以无解。'}`
  return { values, explanation }
}
