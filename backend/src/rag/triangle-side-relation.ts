function normalizeQuestion(question: string): string {
  return question.normalize('NFKC').replace(/\s+/gu, '')
}

export function isTriangleSideRelationQuestion(question: string): boolean {
  const normalized = normalizeQuestion(question)
  if (/三角形(?:的)?三边(?:之间(?:的)?)?关系|三角不等式/u.test(normalized)) return true

  const threePieces = /三(?:条|根|段)(?:边|线段|木条|小棒|棒子|木棒)/u.test(normalized)
  const makesTriangle = /(?:围|拼|摆|搭|组|构)(?:成|出)(?:一个)?三角形/u.test(normalized)
  return threePieces && makesTriangle
}

export function isTriangleSideRelationFollowUp(question: string): boolean {
  const normalized = normalizeQuestion(question)
  if (/^(?:换|改)(?:个|一个|到|学|讲|成)|^(?:我)?(?:想|要)(?:改|换)/u.test(normalized)) return false
  if (/^(?:那|那么|所以|请问)?[,，]?(?:为什么|为啥|怎么判断|能(?:再)?举(?:个|一个)?例子(?:吗)?)(?:呢|呀|啊)?[?。!]*$/u.test(normalized)) return true

  const comparesSides = /两(?:条)?短(?:边|的)|最短(?:的)?两(?:条)?边|最长(?:的)?(?:一条)?边|第三边/u.test(normalized)
  return comparesSides && /相加|加起来|之和|的和|等于|一样长|同样长|[大小]于/u.test(normalized)
}

export function statesTriangleSideRule(answer: string): boolean {
  const normalized = normalizeQuestion(answer).replace(/,|\*{1,3}|_{1,3}/gu, '')
  const sums = /(?:任意两条|两(?:条)?(?:较短的?)?(?:边|线段)|两根(?:木条|小棒)?|短边)(?:的?长度|长)?(?:的和|之和|和|相加|加起来)(?:都|要|应当|应|需要|需|须|必须|是否|严格|一定)*/gu
  for (const sum of normalized.matchAll(sums)) {
    const comparison = /^(大于|超过|>|比)(?:第三|最长(?:的)?|另一)(?:一?(?:条|根)|边)(?:边|线段|木条|小棒)?(?:的?长度)?(长)?/u
      .exec(normalized.slice(sum.index + sum[0].length))
    if (comparison && (comparison[1] !== '比' || comparison[2])) return true
  }
  return false
}

export const triangleLengthScale = 1_000_000

const lengthSeparator = /^(?:[、,](?:和|与|及)?|和|与|及)$/u

export function readTriangleLengths(text: string, count: number): number[] | undefined {
  const matches = [...text.matchAll(/([+−-]?\d+(?:\.\d+)?)[ \t]*(厘米|毫米|分米|千米|米|cm|mm|dm|km|m)?/giu)]
  if (matches.length !== count || new Set(matches.flatMap(match => match[2] ? [match[2].toLowerCase()] : [])).size > 1) return
  const values: number[] = []
  for (const [i, match] of matches.entries()) {
    const start = match.index
    const end = start + match[0].length
    if (text[start - 1] === '.' || /^[a-z%]/iu.test(text.slice(end))) return
    if (i > 0) {
      const previous = matches[i - 1]
      const separator = text.slice(previous.index + previous[0].length, start).trim()
      if (!lengthSeparator.test(separator)) return
    }
    if (!/^\d{1,7}(?:\.\d{1,6})?$/u.test(match[1])) return
    const [whole, fractional = ''] = match[1].split('.')
    const value = Number(whole) * triangleLengthScale + Number(fractional.padEnd(6, '0'))
    if (value <= 0) return
    values.push(value)
  }
  return values
}

// Only plain, positive, same-unit length triples. Do not infer a missing diagram,
// a unit conversion, or a constraint on the type of triangle from the numbers.
function triangleGroups(stem: string, options: { label: string; text: string }[]) {
  if (!/^(?:以下|下列|下面)?(?:各组(?:边长|长度)中,?)?哪(?:一)?组(?:边长|长度|木棒|线段)?(?:一定)?(?:能|可以)(?:构|组|围|拼)成(?:一个)?三角形[?。]?$/u.test(normalizeQuestion(stem))) return
  const groups: Array<{ label: string; a: number; b: number; c: number }> = []
  for (const { label, text } of options) {
    // JSON decodes a single backslash in \text as TAB. The card itself stays immutable.
    const plain = text.replace(/\$(\d+(?:\.\d+)?) *(?:\\text|\u0009ext)\{ *(厘米|毫米|分米|千米|米|cm|mm|dm|km|m) *\}\$/gu, '$1$2')
      .replace(/，/gu, ',').trim()
    const values = plain.split(/[,、]/u)
    if (values.length !== 3 || !values.every(value => /^\s*\d+(?:\.\d+)? *(?:厘米|毫米|分米|千米|米|cm|mm|dm|km|m)?\s*$/u.test(value))) return
    const units = values.map(value => value.trim().replace(/^[\d.]+ */u, ''))
    if (units[0] !== units[1] || units[0] && units[0] !== units[2]) return
    const lengths = readTriangleLengths(plain, 3)
    if (!lengths || !/^[A-H]$/.test(label)) return
    const [a, b, c] = lengths.sort((x, y) => x - y)
    groups.push({ label, a, b, c })
  }
  return groups
}

export function triangleChoiceCalculations(stem: string, options: { label: string; text: string }[]) {
  const groups = triangleGroups(stem, options)
  if (!groups?.length) return ''
  const show = (n: number) => n / triangleLengthScale
  const checks = groups.map(({ label, a, b, c }) => {
    const relation = a + b === c ? '=' : a + b > c ? '>' : '<'
    return label + '  ' + show(a) + ' + ' + show(b) + ' = ' + show(a + b) + '，' + show(a + b) + ' ' + relation + ' ' + show(c)
  })
  return '\n逐组核算（短边相加，再与最长边比较）：\n' + checks.join('\n')
}

// Veto only. A positive check here never supplies a reference answer to the grader.
export function conflictingTriangleChoice(stem: string, reference: string, options: { label: string; text: string }[]) {
  const groups = triangleGroups(stem, options)
  if (groups) {
    const possible = groups.filter(({ a, b, c }) => a + b > c)
    return possible.length !== 1 || possible[0].label !== reference
  }
  const text = stem.normalize('NFKC').replace(/\s+/gu, '')
  if (!/(?:能否|是否能|能不能|可否|能|可以)(?:围|拼|摆|搭|组|构)(?:成|出)(?:一个|个)?三角形(?:吗|呢)?[?.。!]*$/u.test(text)
    || !/(?:三|3)(?:条|根|段)(?:边|线段|纸条|木条|小棒|棒子|木棒|木棍|绳子)|边长/u.test(text)
    || /折|截|剪|弯|切|拆|改|延长|缩短|增加|减少|至少|至多|大于|小于|超过|约|错误|不正确|如图|不[能可]|[+×÷=<>%/]/u.test(text)) return false
  const sides = readTriangleLengths(text.replace(/(?<![\d.])3(?=(?:条|根|段)(?:边|线段|纸条|木条|小棒|棒子|木棒|木棍|绳子))/gu, '三'), 3)
  if (!sides) return false
  const [short, middle, long] = sides.sort((a, b) => a - b)
  const possible = short + middle > long
  const verdict = (option: string) => {
    const value = option.normalize('NFKC').trim()
    if (/^(?:不能|不可以|无法|不行|否)(?:$|[,。.!]|围|拼|摆|搭|组|构)/u.test(value)) return false
    if (/^(?:能|可以|是)(?:$|[,。.!]|围|拼|摆|搭|组|构)/u.test(value)) return true
  }
  const candidate = options.find(option => option.label === reference)
  if (!candidate) return false
  const claim = verdict(candidate.text)
  if (claim === undefined) return false
  if (claim !== possible) return true
  // A correct verdict does not certify the reason. Check an explicit comparison
  // against the same lengths in fixed-point arithmetic. An ambiguous explanation
  // cannot be used as an answer key or create a mistake record.
  const same = options.filter(option => verdict(option.text) === possible)
  const relation = short + middle === long ? '=' : possible ? '>' : '<'
  const supported = (option: string) => {
    const reason = normalizeQuestion(option).replace(/^(?:不能|不可以|无法|不行|否|能|可以|是)(?:(?:围|拼|摆|搭|组|构)(?:成|出)(?:一个|个)?三角形)?[,。.!]?(?:因为)?/u, '')
      .replace(/[。.!]$/u, '')
    if (!reason) return same.length === 1
    const comparison = /^(?:最|较)?短(?:的)?两(?:条)?边(?:的)?(?:之和|和|相加)(大于|小于|等于)最长(?:的)?边$/u.exec(reason)
    if (comparison) return comparison[1] === (relation === '=' ? '等于' : relation === '>' ? '大于' : '小于')
    const formula = /^(\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?)([=<>])(\d+(?:\.\d+)?)(,三点共线)?$/u.exec(reason)
    if (!formula || formula[3] !== relation || formula[5] && relation !== '=') return false
    const terms = readTriangleLengths([formula[1], formula[2], formula[4]].join('、'), 3)
    return !!terms && terms[2] === long && Math.min(terms[0], terms[1]) === short && Math.max(terms[0], terms[1]) === middle
  }
  const valid = same.filter(option => supported(option.text))
  return valid.length !== 1 || valid[0].label !== reference
}

// Only an authorized question can supply the inputs. The coach identifies
// the three lengths; it cannot set their order, sign or interpretation of '='.
export function sideComparison(excerpts: readonly string[]) {
  const sources: number[][] = []
  for (const excerpt of excerpts) {
    const body = excerpt.normalize('NFKC').trim()
      .replace(/^(?:例(?:题)?\s*\d+|(?:[^\d\n]*\n)?\s*\d+(?:[.、](?!\d)|\s+))/u, '')
    // A count outside a list is not a side. Explicit units take priority.
    // In unitless exercises require a sequence of numeric terms connected
    // by real list separators. A fixed pair can have separate trial questions.
    if (/[+\-−=<>×÷/%≈^°]|\(\s*\d+\s*\)|\n\s*(?:例|\d+[.、](?!\d))/u.test(body)) continue
    const tokens = [...body.matchAll(/\d+(?:\.\d+)?[ \t]*(厘米|毫米|分米|千米|米|cm|mm|dm|km|m)?/giu)]
    if (tokens.length > 24 || tokens.some(m => body[m.index - 1] === '.' || /[a-z²³]/iu.test(body[m.index + m[0].length] || ''))) continue
    const separators = tokens.map((current, i) => {
      if (!i) return ''
      const prev = tokens[i - 1]
      const gap = body.slice(prev.index + prev[0].length, current.index).trim()
      return lengthSeparator.test(gap) || /^(?:或|或者)$/u.test(gap) ? gap : ''
    })
    const measured = tokens.map(m => !!m[1])
    let measurements: typeof tokens
    if (measured.some(Boolean)) {
      // A trailing unit covers the linked values to its left. A comma
      // alone can separate a preceding count from the list of lengths.
      for (let i = measured.length - 1; i > 0; i--) {
        if (measured[i] && separators[i] && separators[i] !== ',') measured[i - 1] = true
      }
      measurements = tokens.filter((_, i) => measured[i])
    } else {
      measurements = tokens.filter((_, i) => separators[i] || separators[i + 1])
      if (measurements.length === 2) {
        const after = measurements[1].index
        // For separate alternatives, accept a bare scalar at a question
        // boundary or parallel slots with the same ending. An isolated noun
        // following a number is not sufficient evidence.
        const trials = tokens.filter(m => m.index > after)
        const endings = trials.map(m => /^(\p{Script=Han}?)\?/u.exec(body.slice(m.index + m[0].length))?.[1])
        measurements.push(...trials.filter((_, i) => endings[i] === ''
          || (endings[i] !== undefined && endings.some((value, j) => j !== i && value === endings[i]))))
      }
    }
    if (measurements.length < 3) continue
    const numbers = readTriangleLengths(measurements.map(m => m[0]).join('、'), measurements.length)
    if (numbers) sources.push(numbers)
  }
  if (!sources.length) return
  return (groups: unknown): string | undefined => {
    if (!Array.isArray(groups) || !groups.length || groups.length > 8) return
    let candidates = sources
    const lines: string[] = []
    for (const group of groups) {
      if (!Array.isArray(group) || group.length !== 3 || !group.every(n => typeof n === 'number' && Number.isFinite(n) && n > 0)) return
      const sides = readTriangleLengths(group.join('、'), 3)
      if (!sides) return
      // All groups must still belong to one question, including repeated sides.
      candidates = candidates.filter(source => {
        const available = [...source]
        for (const value of sides) {
          const i = available.indexOf(value)
          if (i === -1) return false
          available.splice(i, 1)
        }
        return true
      })
      if (!candidates.length) return
      const [a, b, c] = sides.sort((x, y) => x - y)
      const total = a + b
      const show = (n: number) => n / triangleLengthScale
      const sum = show(a) + ' + ' + show(b) + ' = ' + show(total)
      const [comparison, reason] = total === c
        ? ['', '两条短边之和与最长边恰好相等，接起来只能排成一条直线，围不成三角形。']
        : total < c ? [' < ' + show(c), '两条短边拉直也够不到最长边的两端，围不成三角形。']
          : [' > ' + show(c), '两条短边之和大于最长边，可以折起来围成三角形。']
      lines.push('$' + sum + comparison + '$，' + reason)
    }
    return lines.join('\n\n')
  }
}

// Pure arithmetic on explicit measurements. No choice of a student's intended
// case, attribution of a claim, or extraction of numbers from a calculation.
function measurementGroups(value: string) {
  const text = value.normalize('NFKC').replace(/\s+/gu, '')
  const unit = /(\d+(?:\.\d+)?)(厘米|毫米|分米|千米|米|cm|mm|dm|km|m)(?![a-z])/giu
  const groups: Array<{ lengths: number[]; unit: string }> = []
  for (const sentence of text.split(/[。!?;\n]/u)) {
    const matches = [...sentence.matchAll(unit)]
    if (matches.length !== 3 || /[约近≈\d.+\-−=<>×÷/%]/u.test(sentence.replace(unit, ''))) continue
    const list = sentence.replace(/(?:不变)?[,、]第三(?:根|条|段|边)(?:用|改成|换成|取|为|是)/u, '、')
    const lengths = readTriangleLengths(list, 3)
    if (lengths) groups.push({ lengths, unit: matches[0][2] })
  }
  return groups
}

function printedTriangleMeasurements(excerpt: string) {
  const text = normalizeQuestion(excerpt)
  const example = /^例(?:题)?([1-9]\d*)/u.exec(text)
  if (!example || !text.includes('三角形')) return
  const body = text.slice(example[0].length)
  const length = /(\d{1,5}(?:\.\d{1,2})?)(厘米|毫米|分米|米|cm|mm|dm|m)(?![a-z])/giu
  const measurements = [...body.matchAll(length)]
  if (measurements.length !== 4 || new Set(measurements.map(m => m[2].toLowerCase())).size !== 1
    || /[\d+\-]/u.test(body.replace(length, ''))) return
  const [, second, third, fourth] = measurements
  const bridge = body.slice(second.index + second[0].length, third.index)
  const next = body.slice(third.index + third[0].length, fourth.index)
  const alternative = /(?:改?用|换成)(?:一根|一条)?(?:长度?|边长)?(?:为|是)?$/u
  const repeated = alternative.test(bridge) && alternative.test(next) && /[?。]/u.test(next)
  if (!repeated && !/第三(?:根|条|段|边)/u.test(bridge)) return
  const original = readTriangleLengths(measurements.map(m => m[0]).join('、'), 4)
  if (!original || original[2] === original[3]) return
  return { lengths: original, unit: measurements[0][2], example: example[0] }
}

function checkTriangleSum(values: number[], unit: string, numericOnly = false) {
  const [a, b, c] = [...values].sort((x, y) => x - y)
  const show = (n: number) => n / triangleLengthScale
  const compare = (x: number, y: number, z: number) => show(x) + ' + ' + show(y) + ' = ' + show(x + y)
    + (x + y === z ? (numericOnly ? '（等于最大数）' : '（等于第三边）') : x + y > z ? ' > ' + show(z) : ' < ' + show(z))
  // For positive sides only the shortest pair can fail the strict comparison.
  const counts = a + b === c ? '两组大于，一组等于' : a + b < c ? '两组大于，一组小于' : '三组都大于'
  const reason = a + b === c ? '等号不满足严格大于，只能接成同一条直线，没有面积，不能围成'
    : a + b < c ? '拉直也够不到，不能围成' : '可以围成'
  const delta = c - (a + b)
  // A set of three measurements in a preceding exercise is enough to compare
  // numbers, not to infer that the student wants a geometry lesson.
  if (numericOnly) {
    const gap = show(Math.max(c, a + b)) + ' - ' + show(Math.min(c, a + b)) + ' = ' + show(Math.abs(delta))
    return '（' + unit + '）。' + compare(a, b, c) + '。两数之和与最大数相差 ' + gap + ' ' + unit + '。'
  }
  const margin = delta >= 0
    ? '最长边减两短边之和：' + show(c) + ' - ' + show(a + b) + ' = ' + show(delta)
    : '两短边之和超过最长边：' + show(a + b) + ' - ' + show(c) + ' = ' + show(-delta)
  return '（' + unit + '）。两短边 ' + show(a) + '、' + show(b) + '，最长边 ' + show(c)
    + '。三组比较中，' + counts + '。“三组都小于”不成立，“三组都大于”' + (a + b > c ? '成立' : '不成立')
    + '。反例核验：' + compare(a, c, b) + ' 和 ' + compare(b, c, a) + ' 各自就足以推翻“三组都小于”。'
    + '成形核验：' + compare(a, b, c) + '，' + reason + '三角形。' + margin + ' ' + unit + '。'
}

// Both statements are intervals on positive lengths. Test each endpoint and
// one point in every open piece: the truth of either statement is constant
// there. Work in scaled units, including half units for narrow intervals.
function checkSideClaim(raw: unknown, short: number, long: number, unit: string, examples: readonly number[]) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
  const claim = raw as Record<string, unknown>
  const direction = claim.direction
  if (direction !== 'sufficient' && direction !== 'necessary' && direction !== 'equivalent') return
  if (('gt' in claim && 'gte' in claim) || ('lt' in claim && 'lte' in claim)) return
  const bounds: { sign: string; value: number }[] = []
  const signs: Record<string, string> = { gt: '>', gte: '≥', lt: '<', lte: '≤' }
  for (const [op, n] of Object.entries(claim)) {
    if (op === 'direction') continue
    if (!Object.prototype.hasOwnProperty.call(signs, op) || typeof n !== 'number' || !/^-?\d{1,8}(?:\.\d{1,6})?$/u.test(String(n))) return
    bounds.push({ sign: signs[op], value: Math.round(n * triangleLengthScale) })
  }
  if (!bounds.length) return
  const low = long - short, high = long + short
  const makesTriangle = (x: number) => low < x && x < high
  const matches = (x: number) => bounds.every(({ sign, value }) =>
    sign === '>' ? x > value : sign === '≥' ? x >= value : sign === '<' ? x < value : x <= value)
  const cuts = [...new Set([0, low, high, ...bounds.map(b => b.value).filter(x => x > 0)])].sort((a, b) => a - b)
  const candidates = [...examples, ...cuts.slice(1), ...cuts.map((n, i) =>
    i + 1 < cuts.length ? (n + cuts[i + 1]) / 2 : n + triangleLengthScale)]
  const premise = candidates.filter(matches)
  if (!premise.length && direction === 'sufficient') {
    return '没有正的边长能满足这个前提，所以找不到满足前提的反例，也不能用它选出一条边。'
  }
  const outside = premise.find(x => !makesTriangle(x))
  const missing = candidates.find(x => makesTriangle(x) && !matches(x))
  const show = (n: number) => String(n / triangleLengthScale)
  const statement = (x: string) => bounds.map(b => x + ' ' + b.sign + ' ' + show(b.value)).join('$ 且 $')
  const condition = '$' + statement('x') + '$'
  const limits = '$' + show(low) + ' < x < ' + show(high) + '$'
  const take = (x: number) => '取 $x = ' + show(x) + '$（' + unit + '）'
  if (direction !== 'necessary' && outside !== undefined) {
    const [a, b, c] = [short, long, outside].sort((x, y) => x - y)
    const sum = show(a) + ' + ' + show(b) + ' = ' + show(a + b)
    const why = a + b === c ? '$，只能排成一条直线' : ' < ' + show(c) + '$，两根拉直也够不到'
    return condition + (missing === undefined ? ' 是必要条件，这一点对。但只看这一条还不够。' : ' 还不够。')
      + take(outside) + '，满足 $' + statement(show(outside)) + '$，但 $' + sum + why + '，不能围成三角形。'
  }
  if (direction !== 'sufficient' && missing !== undefined) {
    return take(missing) + '，在 ' + limits + ' 这个范围里，能围成三角形，却不满足 ' + condition + '。所以这个条件并非必需。'
  }
  if (direction === 'equivalent') return '在正长度中，' + condition + ' 与能围成三角形的范围 ' + limits + ' 完全一致。'
  return direction === 'necessary' ? '这个必要条件成立。能围成三角形就有 ' + limits + '，因此一定满足 ' + condition + '。'
    : '对正长度来说，' + condition + ' 足以保证第三边落在 ' + limits + ' 内，可以围成三角形。'
}

// All numbers are scaled integers. The unknown side can be either the longest
// or the shortest. Bind both inequalities to the same pair, in either order.
function sideInterval(a: number, b: number, unit: string, examples: readonly number[] = []) {
  const [short, long] = a <= b ? [a, b] : [b, a]
  const show = (n: number) => String(n / triangleLengthScale)
  const low = show(long - short), high = show(long + short)
  const fixed = show(short) + ' ' + unit + ' 和 ' + show(long) + ' ' + unit
  const limits = low + ' < x < ' + high
  const atLow = short === long ? '下限是 0，长度为零不能作边。'
    : '取 ' + low + ' 时，' + show(short) + ' + ' + low + ' = ' + show(long) + '，只能排成一条直线。'
  const atHigh = '取 ' + high + ' 时，' + show(short) + ' + ' + show(long) + ' = ' + high + '，也围不出面积。'
  const endpoints = atLow + atHigh
  const upper = 'x < ' + high + ' 已排除 ' + high + '，不能拿它当反例。'
  const boundary = short === long ? '正边长自动大于零，满足上限就够了。'
    : '只满足其中一个不等式不能保证成形。' + upper + '反例可取 ' + low + '。反过来，x > ' + low + ' 排除了 ' + low + '，反例可取 ' + high + '。'
  const min = Math.floor((long - short) / triangleLengthScale) + 1
  const max = Math.ceil((long + short) / triangleLengthScale) - 1
  return {
    label: '固定两边 ' + fixed,
    fact: '两边固定为 ' + fixed + ' 时，第三边 x（' + unit + '）的完整充要条件是 ' + limits
      + '。下限是两边之差，上限是两边之和，均不能取等号。' + endpoints + boundary,
    checkClaim(claim: unknown) { return checkSideClaim(claim, short, long, unit, examples) },
    explanation: '固定的两条边是 ' + fixed + '。第三边太短，和短边接起来就够不到长边。太长，另外两条边又够不到它。所以它要比两边之差长，比两边之和短，满足 **$'
      + limits + '$**（' + unit + '）。\n\n' + endpoints,
    checkIntegers(values: readonly number[]) {
      // Compare sets, including zero solutions for a narrow open interval. No
      // assumption about which side is longest, or which end was given first.
      const submitted = new Set(values)
      if (submitted.has(Number(low)) || submitted.has(Number(high))) {
        return '再看看你写的边界值。把这三条边摆在一起时，能不能围出一块有面积的地方？'
      }
      if (values.some(n => n < min || n > max)) return '你写的长度里有不能围成三角形的。你能挑出一个来说明原因吗？'
      if (submitted.size !== Math.max(0, max - min + 1)) return '你列的长度还不完整。再找找看，有没有落下的整数？'
      const solution = min > max ? '没有符合条件的整数长度' : (min === max ? '只有 ' + min : '从 ' + min + ' 到 ' + max + ' 的整数') + '（' + unit + '）'
      return '整数答案正确，' + solution + '。固定 ' + fixed + ' 时，第三边满足 $' + limits + '$。' + endpoints
    },
  }
}

// Extract only complete, comparable pairs. Whether the student is asking
// about these measurements, a quotation or a new problem is the coach's job.
function measuredPairs(message: string) {
  const pairs: ReturnType<typeof sideInterval>[] = []
  for (const line of message.normalize('NFKC').split(/[。!?;\n]/u)) {
    const lengths = readTriangleLengths(line, 2)
    const unit = /(?:\d)\s*(厘米|毫米|分米|千米|米|cm|mm|dm|km|m)(?![a-z])/iu.exec(line)?.[1]
    if (lengths && unit && !/[约近≈+\-−=<>×÷/%]/u.test(line)) pairs.push(sideInterval(lengths[0], lengths[1], unit))
  }
  return pairs
}

export function triangleRanges(excerpts: string[], userTurns: string[], priorCoachTurn = '') {
  const ranges = new Map<string, ReturnType<typeof sideInterval>>()
  const add = (item: ReturnType<typeof sideInterval>) => { ranges.set(item.label, item) }
  for (const statement of [userTurns[0], priorCoachTurn, userTurns[1]]) {
    if (statement) for (const pair of measuredPairs(statement).slice(0, 2)) add(pair)
  }
  for (const excerpt of excerpts) {
    const source = printedTriangleMeasurements(excerpt)
    if (source) add(sideInterval(source.lengths[0], source.lengths[1], source.unit, source.lengths.slice(2)))
  }
  return [...ranges.values()].slice(0, 8)
}

export const triangleBoundary = '若解释不能围成的原因，区分两种情况。两条短边之和等于最长边时，放直后恰能连接最长边的两个端点，但三个顶点共线，无法围成三角形。只有两条短边之和小于最长边时才够不到端点。'

// Private checks are facts for the original coach, never an answer to stream,
// a grading key, or an instruction to pick either alternative.
export function triangleChecks(excerpts: string[], userTurns: string[], priorCoachTurn = '', onDemand = false) {
  const checks: string[] = []
  for (const excerpt of excerpts) {
    const source = printedTriangleMeasurements(excerpt)
    if (!source) continue
    // A printed question authorizes the tools, not a worked solution in the
    // opening prompt. Keep any actual attempts or prior exercise independent.
    if (onDemand && !priorCoachTurn) continue
    const [a, b, x, y] = source.lengths
    checks.push(source.example + '。' + sideInterval(a, b, source.unit).fact)
    if (onDemand) continue
    for (const side of [x, y]) {
      const alternative = side === Math.min(x, y) ? '较短' : '较长'
      checks.push(source.example + '第三根选' + alternative + '的 ' + side / triangleLengthScale + checkTriangleSum([a, b, side], source.unit))
    }
  }
  const verifiedProblem = checks.length > 0
  // Keep the immediately preceding exercise separate from the source example.
  // The next answer can contain only the solution, omitting both fixed lengths.
  for (const pair of measuredPairs(userTurns[0] ?? '').slice(0, 2)) checks.push('本轮若以这两个长度为固定边，' + pair.fact)
  for (const pair of measuredPairs(priorCoachTurn).slice(0, 2)) checks.push('上轮教练列出的长度，若为本题固定边，' + pair.fact)
  // A coach-set exercise can be answered without restating the three lengths.
  // Its numbers stay separate from both the book and the student's attempt.
  for (const trial of measurementGroups(priorCoachTurn).slice(0, 2)) {
    checks.push('上轮教练列出的长度，' + checkTriangleSum(trial.lengths, trial.unit, !verifiedProblem))
  }
  if (!verifiedProblem) return checks.join('\n')
  for (const [i, message] of userTurns.slice(0, 5).entries()) {
    const trials = measurementGroups(message)
    if (!trials.length) continue
    for (const trial of trials.slice(0, 2)) {
      checks.push((i === 0 ? '本轮' : '前' + i + '轮') + '给出的长度，' + checkTriangleSum(trial.lengths, trial.unit))
    }
    break
  }
  // A counterexample and a construction check answer different mathematical
  // questions. Neither determines what the student was trying to establish.
  return '\n三个正长度 a ≤ b ≤ c。a + c > b、b + c > a 恒成立。'
    + '否定全称判断只需要一个反例，无须验完其余组合。'
    + '成三角形要求任意两边之和大于第三边，只需验证 a + b > c。两种核验互不替代。\n'
    + checks.join('\n') + '\n' + triangleBoundary
}
