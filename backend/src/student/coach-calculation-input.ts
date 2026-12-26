import { Prisma } from '@prisma/client'

const digit = (ch: string) => ch >= '0' && ch <= '9'
const counters = ['个', '组', '条', '种', '道', '步']
const hanDigits = '零一二三四五六七八九'
const magnitudes = new Map([['十', 10], ['百', 100], ['千', 1000], ['万', 10000]])
const normal = (ch: string) => ch === '两' ? '二' : ch === '〇' ? '零' : ch

// Lex numerical literals, never classify the exercise by the surrounding prose.
function hanNumber(text: string, start: number) {
  let value = 0, part = 0, end = start
  while (end < text.length) {
    const d = hanDigits.indexOf(normal(text[end]))
    const size = magnitudes.get(text[end])
    if (d >= 0) part = part * 10 + d
    else if (size === 10000) { value = (value + part || 1) * size; part = 0 }
    else if (size) { value += (part || 1) * size; part = 0 }
    else break
    end++
  }
  if (end === start) return
  let literal = String(value + part)
  if (text[end] === '点' && text[end + 1] && hanDigits.includes(normal(text[end + 1]))) {
    literal += '.'
    end++
    while (end < text.length && hanDigits.includes(normal(text[end]))) literal += hanDigits.indexOf(normal(text[end++]))
  }
  return { literal, end }
}

export type Reading = { start: number; end: number; literal: string; value: Prisma.Decimal; han: boolean }
export function readings(text: string, chinese = true) {
  const result: Reading[] = []
  for (let i = 0; i < text.length;) {
    const start = i
    const sign = text[i] === '-' || text[i] === '−' || text[i] === '+' || (chinese && text[i] === '负')
    if (sign) i++
    const han = chinese && hanNumber(text, i)
    if (han) i = han.end
    else {
      const first = i
      while (digit(text[i])) i++
      if (text[i] === '.' && digit(text[i + 1])) {
        i++
        while (digit(text[i])) i++
      }
      if (i === first) { i = start + 1; continue }
    }
    const literal = han ? (sign ? text[start] === '+' ? '+' : '-' : '') + han.literal : text.slice(start, i).replace('−', '-').replace('负', '-')
    if (literal.length > 48 || result.length >= 256) return []
    result.push({ start, end: i, literal, value: new Prisma.Decimal(literal), han: !!han })
  }
  return result
}

// Page and question numbers address a source. Precision is a display option.
// Neither supplies an operand, even when the learner writes it with digits.
export function calculationInput(source: string, textbook = false) {
  let places: number | undefined, reference = false
  // The digits in the name of the rounding operation are not operands.
  // Preserve indices so each reading still addresses the original input.
  let math = source.replaceAll('四舍五入', '    ')
  const nums = readings(math).filter(n => {
    const before = source.slice(0, n.start).trimEnd()
    const after = source.slice(n.end).trimStart()
    if (after.startsWith('位小数') || (before.endsWith('小数点后') && after.startsWith('位'))) {
      places = n.value.toNumber()
      // Mask just the display instruction, keeping all token offsets intact.
      const lead = before.endsWith('小数点后') ? before.slice(0, -4).trimEnd() : before
      const command = ['保留到', '保留', '精确到', '四舍五入到', '四舍五入至'].find(word => lead.endsWith(word))
      const from = lead.length - (command?.length ?? 0)
      const to = source.length - after.length + (after.startsWith('位小数') ? 3 : 1)
      math = math.slice(0, from) + ' '.repeat(to - from) + math.slice(to)
      return false
    }
    // An English unit number is the same locator as 第…单元. Discard
    // just that label, not other quantities in the same question.
    const boundary = before.at(-5) || ''
    const unitNumber = textbook && !n.han && n.value.isInteger() && before.slice(-4).toLowerCase() === 'unit'
      && boundary.toLowerCase() === boundary.toUpperCase()
      && (!after || !'+-*/×÷^%=<>'.includes(after[0]))
    const volume = textbook && n.han && ['上', '下'].includes(after[0])
      && (after[1] === '册' || after.includes('教材') || after.includes('课本'))
    if (unitNumber || volume || (before.endsWith('第')
      && ['页', '题', '章', '节', '单元', '课', '段', '行', ...counters].some(s => after.startsWith(s)))) {
      reference = true
      return false
    }
    // A step reference and a request for an exercise are instructions,
    // not a quantity. A classifier on its own never rules out arithmetic.
    if (n.han && n.literal === '1'
      && ((after.startsWith('步') && ['这', '那', '哪', '每', '上', '下'].includes(before.at(-1)!))
        || (after.startsWith('道') && ['出', '试', '练', '做', '来'].includes(before.at(-1)!)))) return false
    // A verb complement (算一下, 算一算) is not a quantity.
    return !n.han || n.literal !== '1' || (source[n.end] !== '下' && !(source[n.start - 1]
      && source[n.start - 1] === source[n.end] && !'+-*/加减乘除'.includes(source[n.end])))
  })
  return { nums, places, reference, math }
}

// A symbolic relation uses variables as operands. Never feed its coefficients
// to the arithmetic tool as if they were a stand-alone numeric statement.
export function symbolicRelation(source: string) {
  source = [...source].filter(c => c.trim()).join('')
  const eq = source.indexOf('=')
  if (eq <= 0) return false
  const vars = (part: string) => [...part].filter((c, i) => c.toLowerCase() !== c.toUpperCase()
    && [part[i - 1], part[i + 1]].every(x => !x || x.toLowerCase() === x.toUpperCase())
    && [part[i - 1], part[i + 1]].some(x => x && '+-*/^=()×÷'.includes(x)))
  const left = vars(source.slice(0, eq + 1)), right = vars(source.slice(eq))
  return left.some(v => right.includes(v))
}

export function seriesIn(text: string, tokens: Reading[]) {
  const rows: Reading[][] = []
  let row: Reading[] = []
  for (const item of tokens) {
    const last = row.at(-1)
    const separator = last && text.slice(last.end, item.start)
    if (!separator || (!['、', ',', '，', ';', '；', '|'].includes(separator.trim()) && separator.trim() !== '')) {
      if (row.length > 1) rows.push(row)
      row = []
    }
    row.push(item)
  }
  if (row.length > 1) rows.push(row)
  return rows
}

const units = ['千米', '厘米', '毫米', '分米', '米', '公里', '毫升', '升', '千克', '克', '分钟', '小时', '秒', '元', 'cm', 'mm', 'dm', 'km', 'kg', 'm', 'g']
// Preserve an explicit output unit even when the calculation plan omits
// it. An input unit, an intermediate value or a ratio is not a result unit.
export function requestedUnit(text: string) {
  const at = text.lastIndexOf('多少')
  if (at < 0) return
  const tail = text.slice(at + 2).trimStart()
  // An empty unit still asks for a value. Undefined means no such request.
  return [...units, '页', ...counters, ''].find(u => tail.startsWith(u)
    && [...tail.slice(u.length)].every(c => !c.trim() || '。.!?！？'.includes(c)))
}

export function consistentUnit(text: string, rows: Reading[][], unit: string) {
  const specified = new Set<string>()
  for (const row of rows) {
    const suffix = text.slice(row.at(-1)!.end).trimStart()
    const value = units.find(u => suffix.startsWith(u))
    if (value) specified.add(value)
  }
  return !specified.size || (specified.size === 1 && specified.has(unit))
}

// Only a short, verbatim, non-markup label may cross the calculator boundary.
export function inputLabel(value: unknown, source: string, limit = 20): value is string {
  return typeof value === 'string' && value.length <= limit && source.includes(value)
    && [...value].every(c => c >= ' ' && c <= '~' && !'<>$\\|{}[]*_!#&`~'.includes(c)
      || c >= '一' && c <= '鿿' || '°℃²³'.includes(c))
}
