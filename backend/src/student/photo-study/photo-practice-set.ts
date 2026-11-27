// Every solution must have a in B. Enumerate those candidates and then compare the full sets.
export function solvePhotoPracticeSet(stem: string, question: 'value' | 'cardinality' = 'value'): { values: number[]; explanation: string } | undefined {
  if (/\d\s+\d|\$\$/.test(stem)) return
  const text = normalizeSetMath(stem)
  const formula = question === 'value'
    ? /^已知集合A=\{([^{}]+)\},B=\{([^{}]+)\},且A=B。求实数a的值[。.]?$/.exec(text)
    : /^已知集合A=\{([^{}]+)\},B=\{([^{}]+)\},且A=B。若(?:实数)?a的所有可能取值组成集合(?<set>[A-Z]),则\k<set>中元素的个数为\(\)[。.]?$/.exec(text)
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

export function solvePhotoPracticeSetCardinality(stem: string, options?: Array<{ label: string; content: string }>) {
  const solved = solvePhotoPracticeSet(stem, 'cardinality')
  if (!solved || !options) return
  const count = solved.values.length
  const values = options.map(({ content }) => normalizeSetMath(content).replace(/个$/, ''))
  if (values.some(value => !/^\d{1,4}$/.test(value))) return
  const matching = options.filter((_, index) => Number(values[index]) === count)
  if (matching.length !== 1) return
  return { label: matching[0].label, explanation: solved.explanation + `因此集合中有 ${count} 个元素。`, target: '集合相等' }
}

function normalizeSetMath(value: string) {
  return value.replace(/a²/g, 'a^2').normalize('NFKC').replace(/\s+/g, '').replace(/−/g, '-')
    .replace(/\$([^$]+)\$/g, '$1').replace(/\\[()[\]]/g, '').replace(/\\[{}]/g, match => match[1])
    .replace(/\\(?:left|right)(?=[{}])/g, '').replace(/a\^\{2\}/g, 'a^2')
}
