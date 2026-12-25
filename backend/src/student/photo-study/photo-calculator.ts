type Fraction = [numerator: bigint, denominator: bigint]
// Store an irrational intermediate as the signed square root of a reduced
// fraction. Products can then simplify exactly without a floating-point step.
type Value = Fraction | { square: Fraction; negative: boolean }
const limit = 10n ** 96n
const decimal = /^(?:\d+(?:\.\d+)?|\.\d+)$/
const relations = new Set(['=', '<', '>', '<=', '>=', '!=', '≈'])
const symbols = new Map([
  ['−', '-'], ['﹣', '-'], ['×', '*'], ['·', '*'], ['⋅', '*'], ['∙', '*'], ['÷', '/'],
  ['≤', '<='], ['≥', '>='], ['≠', '!='], ['\\times', '*'], ['\\cdot', '*'], ['\\div', '/'],
  ['\\le', '<='], ['\\leq', '<='], ['\\ge', '>='], ['\\geq', '>='], ['\\ne', '!='], ['\\neq', '!='],
  ['\\lt', '<'], ['\\gt', '>'], ['\\approx', '≈'], ['\\%', '%'], ['\\sqrt', '√'], ['sqrt', '√'],
  ['\\dfrac', '\\frac'], ['\\tfrac', '\\frac'],
])

function unsupported(): never {
  throw new RangeError('Unsupported photo calculation')
}

function abs(n: bigint) { return n < 0n ? -n : n }

function fraction(n: bigint, d = 1n): Fraction {
  if (!d) unsupported()
  if (d < 0n) { n = -n; d = -d }
  let a = abs(n), b = d
  while (b) [a, b] = [b, a % b]
  if (abs(n / a) >= limit || d / a >= limit) unsupported()
  return [n / a, d / a]
}

function format(value: Value): string {
  if (!Array.isArray(value)) return (value.negative ? '-' : '') + '√(' + format(value.square) + ')'
  const [n, d] = value
  const sign = n < 0n ? '-' : ''
  let digits = sign + (abs(n) / d).toString()
  let remainder = abs(n) % d
  if (remainder) digits += '.'
  while (remainder && digits.length < 100) {
    remainder *= 10n
    digits += remainder / d
    remainder %= d
  }
  return remainder ? n + '/' + d : digits
}

function rational([a, b]: Fraction, op: string, [c, d]: Fraction): Fraction {
  switch (op) {
    case '+': return fraction(a * d + c * b, b * d)
    case '-': return fraction(a * d - c * b, b * d)
    case '*': return fraction(a * c, b * d)
    case '/': return fraction(a * d, b * c)
    case '^':
      if (d !== 1n || abs(c) > 64n || (!a && c <= 0n)) unsupported()
      return c < 0n ? fraction(b ** -c, a ** -c) : fraction(a ** c, b ** c)
    default: return unsupported()
  }
}

function integerRoot(scaled: bigint) {
  let root = scaled
  while (root) {
    const next = (root + scaled / root) / 2n
    if (next >= root) break
    root = next
  }
  return root
}

function squareRoot(value: Value, negative = false): Value {
  if (!Array.isArray(value) || value[0] < 0n) unsupported()
  const [n, d] = value
  const root = integerRoot(n * d)
  if (root * root === n * d) return fraction(negative ? -root : root, d)
  return { square: value, negative }
}

function isNegative(value: Value) {
  return Array.isArray(value) ? value[0] < 0n : value.negative
}

function negate(value: Value): Value {
  return Array.isArray(value) ? [-value[0], value[1]] : { ...value, negative: !value.negative }
}

function square(value: Value): Fraction {
  return Array.isArray(value) ? rational(value, '*', value) : value.square
}

function binary(left: Value, op: string, right: Value): Value {
  if (Array.isArray(left) && Array.isArray(right)) return rational(left, op, right)
  if (op === '*' || op === '/') {
    return squareRoot(rational(square(left), op, square(right)), isNegative(left) !== isNegative(right))
  }
  if (op === '^') {
    if (!Array.isArray(right)) unsupported()
    return squareRoot(rational(square(left), '^', right), isNegative(left) && right[0] % 2n !== 0n)
  }
  if (op !== '+' && op !== '-') unsupported()
  if (Array.isArray(left) && !left[0]) return op === '+' ? right : negate(right)
  if (Array.isArray(right) && !right[0]) return left
  // Sums can stay in this representation only for like radicals.
  if (Array.isArray(left) || Array.isArray(right)) unsupported()
  const ratio = binary(left, '/', right)
  if (!Array.isArray(ratio)) unsupported()
  return binary(rational(ratio, op, [1n, 1n]), '*', right)
}

function compare(left: Value, op: string, right: Value, scale?: bigint): boolean {
  if (!Array.isArray(left) || !Array.isArray(right)) {
    if (op === '≈') {
      if (!scale || Array.isArray(left) || !Array.isArray(right)) unsupported()
      const [n, d] = left.square
      const scaled = n * d * scale ** 2n
      const floor = integerRoot(scaled) / d
      const rounded = 4n * scaled >= ((2n * floor + 1n) * d) ** 2n ? floor + 1n : floor
      return (left.negative ? -rounded : rounded) * right[1] === right[0] * scale
    }
    if (isNegative(left) !== isNegative(right)) return compare([isNegative(left) ? -1n : 1n, 1n], op, [0n, 1n])
    return isNegative(left) ? compare(square(right), op, square(left)) : compare(square(left), op, square(right))
  }
  const [a, b] = left, [c, d] = right
  const delta = a * d - c * b
  switch (op) {
    case '=': return delta === 0n
    case '!=': return delta !== 0n
    case '<': return delta < 0n
    case '>': return delta > 0n
    case '<=': return delta <= 0n
    case '>=': return delta >= 0n
    case '≈': {
      if (!scale) unsupported()
      const rounded = (2n * abs(a) * scale + b) / (2n * b)
      return (a < 0n ? -rounded : rounded) * d === c * scale
    }
    default: return unsupported()
  }
}

// Process grouped digits before folding Chinese punctuation. A Chinese
// comma separates claims even when the next one begins with three digits.
export function photoNumerals(text: string) {
  return text.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/(?<![\d.])\d{1,3}(?:,\d{3})+(?!\d|,\d)/g, number => number.replace(/,/g, ''))
    .replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
}

/** Consume a whole numeric expression or relation chain. Unknown syntax never verifies a substring. */
export function calculatePhotoExpression(expression: string, operands?: Set<string>): {
  values: string[]; operators: string[]; valid: boolean
} | undefined {
  if (typeof expression !== 'string' || expression.length > 512) return undefined
  const tokens = photoNumerals(expression)
    .replace(/\\(?:left(?=\s*[(\[])|right(?=\s*[)\]])|[,;! ])/g, ' ')
    .match(/\d+(?:\.\d+)?|\.\d+|\\[a-zA-Z]+|\\%|[a-zA-Z]+|<=|>=|!=|\S/g)
    ?.map(token => symbols.get(token) ?? token) ?? []
  if (!tokens.length || tokens.length > 128) return undefined
  let pos = 0

  // Round half away from zero, at the precision written on the right (including trailing zeros).
  function precision(start: number): bigint {
    let i = start
    if (tokens[i] === '-' || tokens[i] === '+') i++
    const literal = tokens[i++]
    if (!decimal.test(literal)) unsupported()
    let places = literal.split('.')[1]?.length ?? 0
    if (tokens[i] === '%') { places += 2; i++ }
    if (i < tokens.length && !relations.has(tokens[i])) unsupported()
    return 10n ** BigInt(places)
  }

  function atom(): Value {
    const token = tokens[pos++]
    if (token === '(' || token === '[' || token === '{') {
      const value = parse(0)
      if (tokens[pos++] !== (token === '(' ? ')' : token === '[' ? ']' : '}')) unsupported()
      return value
    }
    if (token === '\\frac') {
      if (tokens[pos] !== '{') unsupported()
      const numerator = atom()
      if (tokens[pos] !== '{') unsupported()
      return binary(numerator, '/', atom())
    }
    if (token === '√') return squareRoot(atom())
    if (!decimal.test(token)) unsupported()
    return fraction(BigInt(token.replace('.', '')), 10n ** BigInt(token.split('.')[1]?.length ?? 0))
  }

  function parse(min: number): Value {
    const sign = tokens[pos]
    let value: Value
    if (sign === '-' || sign === '+') {
      pos++
      const operand = parse(3)
      value = sign === '-' ? negate(operand) : operand
    } else {
      value = atom()
      const suffix = tokens[pos]
      if (suffix === '%' || suffix === '²' || suffix === '³') {
        pos++
        value = suffix === '%' ? binary(value, '/', [100n, 1n])
          : binary(value, '^', [suffix === '²' ? 2n : 3n, 1n])
      }
    }
    while (pos < tokens.length) {
      const op = tokens[pos]
      const precedence = op === '^' ? 3 : op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : -1
      if (precedence < min) break
      pos++
      const right = parse(op === '^' ? precedence : precedence + 1)
      if (operands) {
        operands.add(format(value))
        operands.add(format(right))
      }
      value = binary(value, op, right)
    }
    return value
  }

  try {
    let last = parse(0)
    const values = [format(last)]
    const operators: string[] = []
    let valid = true
    while (pos < tokens.length) {
      const op = tokens[pos++]
      if (!relations.has(op)) return undefined
      const scale = op === '≈' ? precision(pos) : undefined
      const next = parse(0)
      if (!compare(last, op, next, scale)) valid = false
      operators.push(op)
      values.push(format(next))
      last = next
    }
    return { values, operators, valid }
  } catch (error) {
    if (error instanceof RangeError) return undefined
    throw error
  }
}
