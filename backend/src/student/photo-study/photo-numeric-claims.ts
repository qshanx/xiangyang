import { calculatePhotoExpression, photoNumerals } from './photo-calculator'

const units: Record<string, [dimension: string, factor: number]> = {
  mm: ['length', 1], cm: ['length', 10], dm: ['length', 100], m: ['length', 1000], km: ['length', 1_000_000],
  毫米: ['length', 1], 厘米: ['length', 10], 分米: ['length', 100], 米: ['length', 1000], 千米: ['length', 1_000_000], 公里: ['length', 1_000_000],
  克: ['mass', 1], 千克: ['mass', 1000], 公斤: ['mass', 1000], 吨: ['mass', 1_000_000], g: ['mass', 1], kg: ['mass', 1000],
  元: ['price', 100], 角: ['price', 10], 分钱: ['price', 1],
  秒: ['time', 1], 分钟: ['time', 60], 小时: ['time', 3600], s: ['time', 1], min: ['time', 60], h: ['time', 3600],
  升: ['volume', 1_000_000], 毫升: ['volume', 1000], L: ['volume', 1_000_000], mL: ['volume', 1000],
  '千米/时': ['speed', 5], '千米/小时': ['speed', 5], '公里/小时': ['speed', 5], 'km/h': ['speed', 5], '米/秒': ['speed', 18], 'm/s': ['speed', 18],
}
for (const [name, [kind, factor]] of Object.entries(units)) {
  if (kind !== 'length') continue
  const symbol = /^[a-z]+$/.test(name)
  units[symbol ? name + '²' : '平方' + name] = ['area', factor ** 2]
  units[symbol ? name + '³' : '立方' + name] = ['volume', factor ** 3]
}
// Counters can label every operand. Do not consume the start of prose
// like “本身不成立” as the unit of a preceding expression.
const counters = '个支只本张人件辆盒袋瓶根块台棵颗枚条套份箱包把朵粒间名次双杯桶盘'
const price = '(?:元|角|分钱)'
const counter = '[' + counters + '](?![一-龥])'
const unit = '(?:' + price + '/)?' + counter + '|' + Object.keys(units).sort((a, b) => b.length - a.length).join('|')
const priceSlash = new RegExp('(' + price + ')[ \\t]*/[ \\t]*(?=' + counter + ')', 'g')
const unitPrice = new RegExp(price + '/' + counter)
for (const word of counters) {
  units[word] = ['count', 1]
  for (const money of ['元', '角', '分钱']) units[money + '/' + word] = ['price/' + word, units[money][1]]
}
// A counter followed immediately by a spoken operator is still a unit,
// even though the next character belongs to the same Chinese sentence.
const spoken = new RegExp('([\\d)\\]}](?:[ \\t]*(?:' + unit + '|[' + counters + ']))?)[ \\t]*(?:,[ \\t]*(?=等于|约等于|得))?'
  + '(加上?|减去?|乘以?|除以|不等于|大于等于|小于等于|大于|小于|等于|约等于|得(?:到)?|的(?:和|差|积|商|结果)(?:为|是))[ \\t]*(?=[+\\-]?\\d)', 'g')
// “是” and “为” alone also connect prose, e.g. 3米是6米的一半.
// Require an arithmetic operation before treating them as a measured result.
const spokenResult = new RegExp('([+\\-−*×·⋅∙÷/][ \\t]*' + String.raw`(?:\d+(?:\.\d+)?|\.\d+)[ \t]*`
  + '(?:' + unit + '|[' + counters + ']))[ \\t]*,?[ \\t]*(?:结果|得数|和|差|积|商)?(?:就是|为|是)[ \\t]*(?=[+\\-]?\\d)', 'g')
const parenthesizedUnit = new RegExp('\\(\\s*(' + unit + ')\\s*\\)', 'g')
const measurement = new RegExp('(?<![a-zA-Z])(' + unit + ')(?![A-Za-z])', 'g')
const explicitResultUnit = new RegExp('(' + unit + ')$')
const initialUnit = new RegExp('^[ \\t]*(' + unit + ')(?![A-Za-z])')
const relation = /[=<>≤≥≠≈]|\\(?:[lg]eq?|neq?|[lg]t|approx)\b/
const operation = /[+\-−*×·⋅∙÷/^²³√%]|\\(?:[dt]?frac|sqrt|times|cdot|div)/
const numericRun = new RegExp(String.raw`(?:[0-9.\t =<>≤≥!≠≈+\-−*×·⋅∙÷/^²³√%()[\]{}]|\\(?:[dt]?frac|sqrt|times|cdot|div|[lg]eq?|neq?|[lg]t|approx|%)|(?<![a-zA-Z])(?:${unit})(?![a-zA-Z]))+`, 'g')

// Collapse adjacent measures before replacing unit labels. Otherwise the
// conversion factor and the next literal run together (e.g. “÷60” + “30”).
const amountValue = String.raw`(\d+(?:\.\d+)?|\.\d+)[ \t]*`
const amountPattern = amountValue + `(${unit})(?![a-zA-Z])`
// In a condition a counter may be followed by the item name, as in 3本书.
const statedAmount = new RegExp(amountValue + `(?:(${unit}|[${counters}])(?![a-zA-Z]))?`, 'g')
const amount = new RegExp(amountPattern, 'g')
const compound = new RegExp('(?<![\\d.])(?:' + amountPattern + ')(?:[ \\t]*' + amountPattern + ')+', 'g')

function compoundAmount(raw: string) {
  if (raw.length > 512) return raw
  const terms = [...raw.matchAll(amount)]
  const labels = terms.map(m => m[2])
  const [kind] = units[labels[0]]
  if (kind === 'count' || labels.some(name => units[name][0] !== kind)) return raw
  const smallest = labels.reduce((a, b) => units[a][1] <= units[b][1] ? a : b)
  const steps = terms.map(([, n, label]) => n + '×' + units[label][1] + '÷' + units[smallest][1])
  const value = calculatePhotoExpression(steps.join('+'))?.values[0]
  return value && !value.includes('/') ? value + smallest : raw
}

// Keep the colon between both operands of a ratio. Times and numbered
// headings use the same punctuation but do not assert a quotient.
function ratioSeparator(mark: string, at: number, line: string) {
  // Only an ordinary colon can delimit a heading or a time.
  if (mark.trim() !== ':') return '÷'
  const before = line.slice(Math.max(0, at - 32), at)
  const after = line.slice(at + mark.length, at + mark.length + 32)
  if (/[a-zA-Z]{2}$/.test(before) || /^[a-zA-Z]{2}/.test(after)) return mark
  if (/(?:步骤|第|例|图|解法|方法|题|Step)\s*\d+$/i.test(before)) return mark
  if (/(?:^|[。;,:!?\n])\s*\(\d{1,2}\)$/.test(before)) return mark
  if (/\d{1,2}$/.test(before) && /^\d{2}(?!\d)/.test(after)
    && (/(?:时间|时刻|从|到|在|早上|上午|下午|晚上|出发|抵达)[^\d]{0,5}\d{1,2}$/.test(before)
      || /^\d{2}\s*(?:开始|结束|上课|下课|出发|到达)/.test(after))) return mark
  return '÷'
}

// Strip only math layout commands. Physical newlines inside a row are
// spaces. A TeX line break starts a new claim unless it continues a relation.
function mathRows(text: string) {
  let depth = 0
  const layout = /\\(begin|end)\s*\{(?:(?:align|gather|equation|multline)\*?|aligned|gathered|split)\}|\\\\(?:\[[^\]\n]*\])?[\s&]*|[&\r\n]/g
  return text.replace(layout, (mark, edge, offset) => {
    if (edge === 'begin') { depth++; return ' ' }
    if (!depth) return mark
    if (edge === 'end') { depth--; return ' ' }
    if (!mark.startsWith('\\\\')) return ' '
    return /^(?:[=<>≤≥≠≈]|\\(?:[lg]eq?|neq?|[lg]t|approx)\b)/.test(text.slice(offset + mark.length, offset + mark.length + 10)) ? ' ' : '\n'
  })
}

export function numericText(text: string) {
  return mathRows(photoNumerals(text).replace(/```(?:geometry|geometry-dsl|geom|math-diagram)\b[\s\S]*?```/g, '\n'))
    .replace(/^\s*(?:[-*]\s+|>{1,3}\s*)/gm, '')
    .replace(/&(?=[=<>])|\\(?:displaystyle|textstyle)\b/g, '')
    .replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, '$1')
    .replace(/(?<![a-zA-Z])([cdmk]?m)\s*\^(?:\{([23])\}|([23])(?!\d))/g,
      (_, name, grouped, plain) => name + ((grouped || plain) === '2' ? '²' : '³'))
    .replace(priceSlash, '$1/')
    .replace(parenthesizedUnit, '$1')
    .replace(/\\boxed\s*\{([^{}]+)\}/g, '$1')
    .replace(/\\([dt]?frac)\s*(\d)\s*(\d)/g, '\\$1{$2}{$3}')
    .replace(/\\q?quad\b/g, ',')
    // Split a subquestion label from a following formula before removing
    // math delimiters. Within a formula (2)(3+4) still means 2×(3+4).
    .replace(/(?:^|[。;,!?\n])[\t ]*\(\d{1,2}\)[\t ]*(?=\$|\\[(\[]|[(\[])/g,
      (mark, at, line) => /[ \t]$/.test(mark) || /[$\\]/.test(line[at + mark.length])
        || /(?:^|[。;,!?\n])[ \t]*\(\d{1,2}\)/.test(line.slice(0, at)) ? mark + '\n' : mark)
    // Keep a boundary at the prose side of a delimited formula. A display
    // unit immediately after the closing delimiter still belongs to the value.
    .replace(/(?<=[a-zA-Z])[ \t]*(?:\$+|\\[(\[])(?=[ \t]*[\d(\\])/g, ',')
    .replace(/(?:\$+|\\[)\]])(?=[ \t]*[a-zA-Z])/g, (mark, at, line) =>
      initialUnit.test(line.slice(at + mark.length)) ? '' : ',')
    .replace(/\\(?:left|right|,|;|!| |[()[\]])|\$|\*\*|`/g, '')
    .replace(/(?<=[\d)}\]a-zA-Z])[ \t]*(?::|∶|\\colon\b)[ \t]*(?=[\d.(\[+\-−√a-zA-Z]|\\(?:[dt]?frac|sqrt))/g, ratioSeparator)
    // Separate prose and counts from a displayed equality. Preserve
    // parentheses that group arithmetic, e.g. (15+5)×0.3.
    .replace(/\(([^()\n]+)\)/g, (whole, inner) =>
      relation.test(inner) || (/^\s*\p{Script=Han}/u.test(inner) && !operation.test(inner))
        ? ' ' + inner + ' ' : whole)
    .replace(/(?<=\d)[ \t]*[, ]?(?:结果|得数|和|差|积|商)?(?:就是|等于|为|是)[ \t]*(?=[+\-]?\d)/g, '=')
    .replace(spoken, (_, operand, word: string) => operand +
      ({ 加: '+', 减: '-', 乘: '×', 除: '÷', 不: '≠', 约: '≈', 大: word.includes('等') ? '≥' : '>', 小: word.includes('等') ? '≤' : '<' }[word[0]] || '='))
    .replace(spokenResult, '$1=')
    // Normalize adjacency only for displayed math, after parenthesized
    // units and explanations. The calculator still consumes strict input.
    .replace(/(?<=[\d)\]²³%])[ \t]*(?=[(\[])/g, '×')
}

// Use eighteenth-millimetres and seconds so both km/h and m/s have exact
// integer factors. Only products with the reported dimension can be compared.
type Powers = Record<string, number>
function productMeasure(name: string): { powers: Powers; factor: bigint } | undefined {
  const [kind, scale] = units[name]
  const factor = BigInt(scale)
  if (kind === 'length') return { powers: { length: 1 }, factor: factor * 18n }
  if (kind === 'area') return { powers: { length: 2 }, factor: factor * 18n ** 2n }
  if (kind === 'volume') return { powers: { length: 3 }, factor: factor * 18n ** 3n }
  if (kind === 'time') return { powers: { time: 1 }, factor }
  if (kind === 'speed') return { powers: { length: 1, time: -1 }, factor: factor * 1000n }
  if (kind === 'price') return { powers: { price: 1 }, factor }
  if (kind === 'count') return { powers: { [name]: 1 }, factor }
  if (kind.startsWith('price/')) return { powers: { price: 1, [kind.slice(6)]: -1 }, factor }
}

function samePowers(a: Powers, b: Powers) {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => a[key] === b[key])
}

// A measured factor can be a number, grouped expression or a fraction.
// Preserve the grouping when converting it to calculator input. In particular
// a divisor's entire dimension changes sign, including nested fractions.
const productToken = new RegExp(String.raw`\d+(?:\.\d+)?|\.\d+|\\(?:[dt]?frac|times|cdot|div)|${unit}|\S`, 'g')
type Quantity = { powers: Powers; expression: string }

function measuredExpression(input: string) {
  const tokens = input.match(productToken) ?? []
  if (tokens.length > 128) return
  let pos = 0

  function combine(a: Quantity, op: string, b: Quantity): Quantity | undefined {
    if (op === '+' || op === '-' || op === '−') {
      if (!samePowers(a.powers, b.powers)) return
      return { ...a, expression: '(' + a.expression + op + b.expression + ')' }
    }
    const divide = op === '÷' || op === '/' || op === '\\div'
    const sign = divide ? -1 : 1
    const powers = { ...a.powers }
    for (const [key, exponent] of Object.entries(b.powers)) {
      powers[key] = (powers[key] ?? 0) + sign * exponent
      if (!powers[key]) delete powers[key]
    }
    return { powers, expression: '(' + a.expression + (divide ? '÷' : '×') + b.expression + ')' }
  }

  function factor(): Quantity | undefined {
    const token = tokens[pos++]
    let value: Quantity | undefined
    if (token === '(' || token === '[' || token === '{') {
      value = parse(1)
      if (tokens[pos++] !== (token === '(' ? ')' : token === '[' ? ']' : '}')) return
    } else if (/^\\[dt]?frac$/.test(token)) {
      if (tokens[pos++] !== '{') return
      const numerator = parse(1)
      if (!numerator || tokens[pos++] !== '}' || tokens[pos++] !== '{') return
      const denominator = parse(1)
      if (!denominator || tokens[pos++] !== '}') return
      value = combine(numerator, '÷', denominator)
    } else if (/^[\d.]/.test(token)) {
      value = { powers: {}, expression: token }
    } else if (token === '+' || token === '-' || token === '−') {
      const arg = factor()
      return arg && { ...arg, expression: '(' + token + arg.expression + ')' }
    }
    if (!value) return
    if (units[tokens[pos]]) {
      const measure = productMeasure(tokens[pos++])
      if (!measure || Object.keys(value.powers).length) return
      value = { powers: measure.powers, expression: '(' + value.expression + '×' + measure.factor + ')' }
    }
    const suffix = tokens[pos]
    if (suffix !== '^' && suffix !== '²' && suffix !== '³') return value
    pos++
    let exponent = suffix === '²' ? '2' : '3'
    if (suffix === '^') {
      const grouped = tokens[pos] === '{'
      if (grouped) pos++
      exponent = tokens[pos++]
      if (exponent !== '2' && exponent !== '3' || grouped && tokens[pos++] !== '}') return
    }
    const powers: Powers = {}
    for (const [key, power] of Object.entries(value.powers)) powers[key] = power * Number(exponent)
    return { powers, expression: '(' + value.expression + ')^' + exponent }
  }

  function parse(min: number): Quantity | undefined {
    let value = factor()
    while (value && pos < tokens.length) {
      const op = tokens[pos]
      const precedence = /^[+\-−]$/.test(op) ? 1 : /^(?:[×·⋅∙*÷/]|\\(?:times|cdot|div))$/.test(op) ? 2 : 0
      if (precedence < min) break
      pos++
      const next = parse(precedence + 1)
      if (!next) return
      value = combine(value, op, next)
    }
    return value
  }

  const result = parse(1)
  if (pos === tokens.length) return result
}

function normalizeProduct(expression: string, resultUnit: string) {
  const target = productMeasure(resultUnit)
  if (!target || expression.length > 512) return
  const parts = expression.split(new RegExp('(' + relation.source + ')'))
  for (let i = 0; i < parts.length; i += 2) {
    const part = parts[i].trim()
    if (part.search(measurement) < 0) continue
    const value = measuredExpression(part)
    if (!value || !samePowers(value.powers, target.powers)) return
    // Keep all written digits on the right of an approximate equality.
    const literal = part.replace(measurement, '').trim()
    const name = explicitResultUnit.exec(part)?.[1]
    parts[i] = name && productMeasure(name)?.factor === target.factor && /^[+\-−]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(literal)
      ? literal : value.expression + '÷' + target.factor
  }
  return parts.join('')
}

// A unitless bound such as “>0” does not erase the result unit.
function resultMeasure(expression: string) {
  const parts = expression.split(/(?:[<>≤≥≠]|\\(?:[lg]eq?|neq?|[lg]t)\b)/)
  for (let i = parts.length - 1; i >= 0; i--) {
    const name = explicitResultUnit.exec(parts[i].trimEnd())?.[1]
    if (name) return name
  }
}

// A trailing display unit applies to the full expression. Convert individually
// labelled measures to the same scale before comparing, never just strip two different units.
function normalizeUnits(expression: string) {
  const product = /[×·⋅∙*÷/]|\\(?:times|cdot|div)/
  // A price per item carries the inverse of its own counter. Keep both
  // labels until the purchased quantity cancels that exact denominator.
  if (unitPrice.test(expression)) {
    const result = resultMeasure(expression)
    return result ? normalizeProduct(expression, result) : undefined
  }
  if (product.test(expression)) {
    expression = expression.replace(measurement, name => units[name][0] === 'count' ? '' : name)
  }
  const matches = [...expression.matchAll(measurement)]
  if (!matches.length) return expression
  const [dimension, scale] = units[matches[0][0]]
  // Identical labels do not cancel automatically. For example, speed
  // multiplied by another speed does not have the dimension of speed.
  const result = resultMeasure(expression)
  const measuredProduct = result && productMeasure(matches[0][0]) && matches.some((m, i) => {
    if (!i) return false
    const previous = matches[i - 1]
    const between = expression.slice(previous.index + previous[0].length, m.index)
    const divided = /\\[dt]?frac\s*\{/.test(expression) && /\}\s*\{/.test(between)
    return (product.test(between) || divided) && !relation.test(between) && !/[+\-−]/.test(between)
  })
  const measuredPower = matches.some(m => /^\s*[)\]}]*\s*[\^²³]/.test(expression.slice(m.index + m[0].length)))
  if (measuredPower || measuredProduct || matches.some(m => units[m[0]][0] !== dimension)) {
    return result ? normalizeProduct(expression, result) : undefined
  }
  if (matches.every(m => units[m[0]][1] === scale)) return expression.replace(measurement, '')
  const target = units[matches.at(-1)![0]][1]
  return expression.replace(measurement, name => units[name][1] === target ? '' : '×' + units[name][1] + '÷' + target)
}

export type NumericClaim = {
  start: number; end: number; expression: string
  result: ReturnType<typeof calculatePhotoExpression>
  attributed: boolean
  resultUnit?: string
  normalizedUnit?: string
}

const answerRun = new RegExp('^' + numericRun.source)
type ReportedNumber = { value?: string; literal?: string; label?: string }

// A bound is a check, not the computed answer. Find the first equation
// in the chain and keep its input as well as its final displayed value.
function equationValues({ values, operators }: NonNullable<NumericClaim['result']>) {
  const equation = (op: string) => op === '=' || op === '≈'
  const start = Math.max(0, operators.findIndex(equation))
  let end = start
  while (end < operators.length && equation(operators[end])) end++
  return { exact: values[start], displayed: values[end] }
}

export function exactResult(result: NonNullable<NumericClaim['result']>) {
  return equationValues(result).exact
}

// A new labelled equation can continue an existing solution. Check the
// actual operands on the left, including evaluated subexpressions; neither
// a matching substring nor a number on the right proves that dependency.
export function continuesCalculation(previous: NumericClaim, next: NumericClaim) {
  const operands = new Set<string>()
  const left = next.expression.split(relation, 1)[0]
  if (!calculatePhotoExpression(left, operands)?.valid) return false
  const { exact, displayed } = equationValues(previous.result!)
  return operands.has(exact) || operands.has(displayed)
}

// Only the written operands can confirm a given. Conversion factors added
// during unit normalization are not numbers supplied by the learner.
export function matchesRestatedInput(text: string, index: number, givens: string, next: NumericClaim): boolean | undefined {
  const first = text.slice(index).matchAll(statedAmount).next().value
  if (!first || first.index || !first[2]) return
  const [, number, name] = first
  if (next.resultUnit && units[name][0] === units[next.resultUnit][0]) return
  const supplied = [...givens.matchAll(statedAmount)]
  const left = text.slice(next.start, next.end).split(relation, 1)[0]
  const operands = [...left.matchAll(statedAmount)]
  // If a count is labelled, an unlabelled price cannot stand in for it.
  function uses(value: string, label: string) {
    if (!supplied.some(m => m[1] === value && m[2] === label)) return false
    const typed = operands.filter(m => m[2] && (units[m[2]][0] === units[label][0] || m[2] === label + '/' + name))
    const candidates = typed.length ? typed : operands.filter(m => !m[2])
    const match = candidates.find(m => m[1] === value && (!m[2] || m[2] === label || m[2] === label + '/' + name))
    if (!match) return false
    operands.splice(operands.indexOf(match), 1)
    return true
  }
  // A rate can come from the problem even when the explanation omits
  // both the rate and the unit of the result. Never count it twice.
  function rateIn(section: string) {
    const rates = [...section.matchAll(statedAmount)].flatMap(m => {
      const item = /每\s*([一-龥a-zA-Z²³]{1,7})\s*$/.exec(section.slice(0, m.index))?.[1]
      return item && m[2] ? [{ item, value: m[1], label: m[2] }] : []
    })
    return rates.find(r => r.item.startsWith(name)) ?? (rates.length === 1 ? rates[0] : undefined)
  }
  const givenRate = rateIn(givens)
  const rate = rateIn(text.slice(index, next.start)) ?? givenRate
  if (!next.resultUnit && (!rate || units[rate.label][0] === units[name][0])) return
  if (!uses(number, name)) return false
  if (!rate) return true
  if (givenRate && (givenRate.value !== rate.value || givenRate.label !== rate.label)) return false
  return rate.item.startsWith(name) && uses(rate.value, rate.label)
}

// Use the whole expression after an answer label, including a fraction bar
// or a LaTeX command. A bare decimal retains its written rounding precision.
export function reportedNumber(text: string, claim?: NumericClaim): ReportedNumber | undefined {
  if (claim?.attributed) return
  const raw = answerRun.exec(text)?.[0].trimEnd().replace(/[.!]+$/, '').trimEnd()
  if (!raw || !/\d/.test(raw) || /^[a-zA-Z]/.test(raw)) return
  const measured = raw.replace(compound, compoundAmount)
  let label = resultMeasure(measured)
  if (!label && /^\s*(?:[a-zA-Zπ]|\\[a-zA-Z]|[:：,、]\d|[项种问道步组个]?解|个(?:方法|步骤|条件|问题|选项))/.test(text.slice(raw.length))) return
  // A noun following a counter (12本书) cannot turn a count into 12元.
  const counter = text.slice(raw.length).trimStart()[0]
  if (!label && units[counter]?.[0] === 'count' && /^\d+(?:\.\d+)?$/.test(raw)) label = counter
  const expression = claim?.expression ?? normalizeUnits(measured)
  const result = claim?.result ?? (expression ? calculatePhotoExpression(expression) : undefined)
  if (!result?.valid) return {}
  const literal = expression && /^[+−\-]?(?:\d+(?:\.\d+)?|\.\d+)(?:\\?%)?$/.test(expression.trim())
    ? expression.trim() : undefined
  return { value: exactResult(result), literal, label }
}

// Both the calculation and the reported answer must specify a unit before
// applying a conversion. No inference from a unit elsewhere in the question.
export function agreesWithResult(claim: NumericClaim, { value, literal, label }: ReportedNumber, precision: 'exact' | 'rounded' | 'unspecified') {
  if (!value) return false
  const result = claim.result!
  const from = claim.resultUnit && units[claim.resultUnit]
  const to = label && units[label]
  if (from && to && (from[0] !== to[0] || from[0] === 'count' && claim.resultUnit !== label)) return false
  const left = from && to ? from[1] : 1
  const right = from && to ? to[1] : 1
  const convert = (n: string) => '(' + n + ')*' + left + '/' + right
  const matches = (n: string) => calculatePhotoExpression(convert(n) + '=(' + value + ')')?.valid
  const exact = exactResult(result)
  if (matches(exact)) return true
  // A rounded decimal can repeat verified rounding, never replace the exact
  // fraction of another claim. Check all written digits against the original.
  if (precision === 'exact' || !literal) return false
  if (precision === 'unspecified' && !(result.operators.includes('≈') && matches(equationValues(result).displayed))) return false
  return calculatePhotoExpression(convert(exact) + '≈' + literal)?.valid === true
}

// Do not suppress the entire line containing a quotation. A second expression
// in the very same sentence is still an assertion that must be verified.
function attributedError(before: string, after: string, expression: string, source: string) {
  const prefix = before.slice(-38).trimEnd()
  const suffix = after.slice(0, 38).trimStart()
  const refuted = /^[”"’」]?[, ]*(?:(?:这个|这里|这一步|这(?:个)?算式|它|这|写法|这样写|这个等式|的说法)[, ]*)?(?:本身|显然|其实|是|并|就|算|写|说|并非|并不是)?(?:不对|错|有误|不正确|错误|算错|写错|不成立|不符合|并不成立)/.test(suffix)
  const marked = /(?:错误(?:的)?(?:示例|写法|算式|例子)|反例|误写(?:成|为)|(?:不能|不应|不要|切勿|(?:^|[\s。,!?:;]|注意|千万|请)别)(?:误)?写(?:成|为)|错在|而不是)[: “"「]*$/.test(prefix)
  const quoted = /(?:你|同学|学生|原题|题目|题干|小[明华红亮])[^，,。;；\n]{0,13}[“"「]?$/.test(prefix)
  if (marked) return true
  const supplied = source.replace(/\s/g, '').includes(expression.replace(/\s/g, ''))
  const question = supplied && quoted && /^[”"’」]?(?:对吗|正确吗|是否正确|[?？])/.test(suffix)
  return question || (refuted && (quoted || supplied || /[“"「]$/.test(prefix)))
}

export function numericClaims(text: string, source = ''): NumericClaim[] {
  const claims: NumericClaim[] = []
  for (const match of text.matchAll(numericRun)) {
    const run = match[0]
    // Exclude list labels, sentence punctuation and a leading '=' in "S = 2 × 3 = 6".
    const raw = run.trim().replace(/^(?:\(\d+\)\s*(?=\d)|\d+\.\s+(?=\d)|[=<>]+\s*)/, '').replace(/[.!]+$/, '').trim()
    // A slash in a speed unit alone is not an independent calculation.
    if (!/\d/.test(raw) || (!relation.test(raw) && !operation.test(raw.replace(measurement, '')))) continue
    const start = match.index + run.indexOf(raw), end = start + raw.length
    const before = text.slice(Math.max(0, start - 48), start)
    const after = text.slice(end, end + 48)
    // Do not treat a coefficient or exponent inside a symbolic equation as a complete number.
    // A separated word belongs to the surrounding sentence. A single
    // variable, adjacent letters and LaTeX commands can still be operands
    // on the same line, never across the boundary between two rows.
    if (/[π\\_][ \t]*$|\p{Script=Latin}$|(?<!\p{Script=Latin})\p{Script=Latin}[ \t]+$/u.test(before)
      || /^[a-zA-Z]|^[ \t]*(?:π|\\[a-zA-Z])|^[ \t]+[a-zA-Z](?![a-zA-Z])/.test(after)) continue
    if (!relation.test(raw) && !/[0-9].*\d|[√%²³]|\\sqrt/.test(raw)) continue
    if (!relation.test(raw) && (/^\d{4}-\d{1,2}(?:-\d{1,2})?$/.test(raw)
      || /^\d+\s*-\s*\d+$/.test(raw) && (/第\s*$/.test(before) || /^(?:段|页|行|题|年|月|日|节)/.test(after)))) continue
    // A unit needs a value. A lone letter on the left of an equation
    // without any other unit can be a variable, e.g. s + 3 = 5 or 2s + 3 = 5.
    // In “8 是 4 的倍数” the normalized connector denotes divisibility,
    // not equality. Use an exact quotient, never a rounded float.
    const factor = /^\s*的(倍数|因数|约数)/.exec(after)
    const integers = factor && /^(\d+)\s*=\s*(\d+)$/.exec(raw)
    if (factor && integers) {
      const [, a, b] = integers
      const expression = factor[1] === '倍数' ? a + '/' + b : b + '/' + a
      const quotient = calculatePhotoExpression(expression)
      const result = quotient && { ...quotient, valid: quotient.valid && /^\d+$/.test(quotient.values[0]) }
      claims.push({ start, end, expression, result, attributed: attributedError(before, after, raw, source) })
      continue
    }
    // Limit compounding to the claim itself. Three separate stick lengths
    // in the question must remain three distinct conditions.
    const measured = raw.replace(compound, compoundAmount)
    const labels = measured.match(measurement) ?? []
    const resultUnit = resultMeasure(measured)
    if (/^[a-zA-Z]/.test(raw) || (labels.length === 1 && /^[a-zA-Z]$/.test(labels[0]) && !resultUnit)) continue
    const expression = normalizeUnits(measured)
    const result = expression ? calculatePhotoExpression(expression) : undefined
    if (!result && !relation.test(raw)) continue
    claims.push({ start, end, expression: expression || raw, result, resultUnit, normalizedUnit: labels.at(-1),
      attributed: attributedError(before, after, raw, source) })
    if (claims.length > 128) break
  }
  return claims
}
