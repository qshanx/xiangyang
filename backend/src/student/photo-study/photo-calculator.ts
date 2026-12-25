type Fraction = [numerator: bigint, denominator: bigint]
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

function format([n, d]: Fraction): string {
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

function binary([a, b]: Fraction, op: string, [c, d]: Fraction): Fraction {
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

// Integer Newton iteration. A non-rational root may only finish a standalone ≈ calculation.
function squareRoot([n, d]: Fraction, scale?: bigint): Fraction {
  if (n < 0n) unsupported()
  const multiplier = scale ?? 1n
  const scaled = n * d * multiplier ** 2n
  let root = scaled
  while (root) {
    const next = (root + scaled / root) / 2n
    if (next >= root) break
    root = next
  }
  if (root * root === scaled) return fraction(root, d * multiplier)
  if (!scale) unsupported()
  const floor = root / d
  const roundUp = 4n * scaled >= ((2n * floor + 1n) * d) ** 2n
  return fraction(floor + (roundUp ? 1n : 0n), scale)
}

function compare([a, b]: Fraction, op: string, [c, d]: Fraction, scale?: bigint): boolean {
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

/** Consume a whole numeric expression or relation chain. Unknown syntax never verifies a substring. */
export function calculatePhotoExpression(expression: string): {
  values: string[]; operators: string[]; valid: boolean
} | undefined {
  if (typeof expression !== 'string' || expression.length > 512) return undefined
  const tokens = expression.replace(/[！-～]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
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

  function atom(): Fraction {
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
    if (token === '√') {
      const standalone = pos === 1
      const value = atom()
      return squareRoot(value, standalone && tokens[pos] === '≈' ? precision(pos + 1) : undefined)
    }
    if (!decimal.test(token)) unsupported()
    return fraction(BigInt(token.replace('.', '')), 10n ** BigInt(token.split('.')[1]?.length ?? 0))
  }

  function parse(min: number): Fraction {
    const sign = tokens[pos]
    let value: Fraction
    if (sign === '-' || sign === '+') {
      pos++
      const [n, d] = parse(3)
      value = [sign === '-' ? -n : n, d]
    } else {
      value = atom()
      const suffix = tokens[pos]
      if (suffix === '%' || suffix === '²' || suffix === '³') {
        pos++
        value = suffix === '%' ? fraction(value[0], 100n * value[1])
          : binary(value, '^', [suffix === '²' ? 2n : 3n, 1n])
      }
    }
    while (pos < tokens.length) {
      const op = tokens[pos]
      const precedence = op === '^' ? 3 : op === '*' || op === '/' ? 2 : op === '+' || op === '-' ? 1 : -1
      if (precedence < min) break
      pos++
      value = binary(value, op, parse(op === '^' ? precedence : precedence + 1))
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
