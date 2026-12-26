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
    // A metric prefix belongs to the unit, including after an Arabic digit.
    if (text.startsWith('千米', end) || text.startsWith('千克', end)) break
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

// Demonstratives and adverbs can contain 一 without
// reporting a value. Keep this distinction local to the numeral, so another
// number in the very same sentence is still independently verified.
export function isProseOne(text: string, n: Reading) {
  return n.han && n.literal === '1' && (['这', '那', '同', '另'].includes(text[n.start - 1])
    || text.slice(0, n.start).endsWith('任意')
    || (['上', '前'].includes(text[n.start - 1])
      && ['题', '问', '轮', '次', '道题', '个问题', '个结果', '个答案'].some(unit => text.startsWith(unit, n.end)))
    || ['共', '起', '下', '样', '些', '致', '般', '定'].includes(text[n.end]))
}

// Page and question numbers address a source. Precision is a display option.
// Neither supplies an operand, even when the learner writes it with digits.
export function calculationInput(source: string, textbook = false) {
  let places: number | undefined, reference = false, percentage = false
  // The digits in the name of the rounding operation are not operands.
  // Preserve indices so each reading still addresses the original input.
  let math = source.replaceAll('四舍五入', '    ')
  const nums = readings(math).filter(n => {
    const before = source.slice(0, n.start).trimEnd()
    const after = source.slice(n.end).trimStart()
    // 百 in a requested display format is not an operand.
    if (n.han && n.literal === '100' && ['分数', '分比', '分率', '分之几'].some(t => after.startsWith(t))) {
      percentage = true
      return false
    }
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
  return { nums, places, reference, math, percentage }
}

// A variable may occur in a bare expression, an equation or an inequality.
// Keep coefficients inside their mathematical span, outside numeric operands.
export function symbolicRelation(source: string) {
  const math = [...source].filter(c => c.trim()).join('')
    .replaceAll('^{2}', '^2').replaceAll('^{3}', '^3').replaceAll('−', '-')
    .replaceAll('<=', '≤').replaceAll('>=', '≥')
    .replaceAll('\\leq', '≤').replaceAll('\\geq', '≥')
  const letter = (c: string) => !!c && c.toLowerCase() !== c.toUpperCase()
  const relations = '=<>≤≥'
  let start = 0, variable = false, expression: string | undefined
  for (let i = 0; i <= math.length; i++) {
    const c = math[i]
    if (digit(c) || '.+-*/^()×÷'.includes(c) || relations.includes(c)) continue
    if (letter(c) && !letter(math[i - 1]) && !letter(math[i + 1])
      && !(digit(math[i - 1]) && units.includes(c) && !source.includes('方程'))) {
      variable = true
      continue
    }
    if (variable) {
      const span = math.slice(start, i)
      if ([...span].some(s => relations.includes(s))) return span
      if ([...span].some(s => '+-*/^×÷'.includes(s)) && (!expression || span.length > expression.length)) expression = span
    }
    start = i + 1
    variable = false
  }
  return expression
}

export function seriesIn(text: string, tokens: Reading[]) {
  const rows: Reading[][] = []
  let row: Reading[] = []
  const flush = () => {
    if (!row.length) return
    // A single reading needs an explicit group label. A stray price,
    // precision or other number elsewhere in the sentence is not a row.
    const before = text.slice(0, row[0].start).trimEnd()
    const head = before.endsWith(':') ? before.slice(0, -1).trimEnd() : before
    const connector = ['数据为', '数据是', '只有', '仅有', '为', '是'].find(s => head.endsWith(s))
    const label = connector ? head.slice(0, -connector.length).trimEnd() : head
    const id = label.at(-2)
    const named = label.endsWith('组') && id?.trim() && (label.at(-3) === '第'
      || !hanDigits.includes(normal(id)) && !digit(id))
    if (row.length > 1 || named) rows.push(row)
    row = []
  }
  for (const item of tokens) {
    const last = row.at(-1)
    const separator = last && text.slice(last.end, item.start)
    if (!separator || !['', '、', ',', '，', ';', '；', '|'].includes(separator.trim())) flush()
    row.push(item)
  }
  flush()
  return rows
}

// All scales in one row share a base unit. A factor is valid only for
// a conversion between two named units in that row.
const scales: Record<string, number>[] = [
  { 千米: 1000000, 公里: 1000000, km: 1000000, 米: 1000, m: 1000, 分米: 100, dm: 100, 厘米: 10, cm: 10, 毫米: 1, mm: 1 },
  { 周: 604800, 星期: 604800, 天: 86400, 日: 86400, 小时: 3600, 分钟: 60, 秒: 1 },
  { 吨: 1000000, 千克: 1000, 公斤: 1000, kg: 1000, 克: 1, g: 1 },
  { 升: 1000, 毫升: 1 },
  { 平方千米: 1000000000000, 公顷: 10000000000, 平方米: 1000000, 平方分米: 10000, 平方厘米: 100, 平方毫米: 1 },
]
const units = [...scales.flatMap(row => Object.keys(row)), '元'].sort((a, b) => b.length - a.length)

export function unitConversion(source: string, nums: Reading[], label: string) {
  if (nums.length !== 1) return
  const tail = source.slice(nums[0].end).trimStart()
  const from = units.find(u => tail.startsWith(u))
  if (!from) return
  const scale = scales.find(row => from in row)
  if (!scale) return
  // The destination can occur before the reading or after it. Scan full
  // unit tokens (厘米 must not also match 米) and require one destination.
  const destinations = new Set<string>()
  const other = source.slice(0, nums[0].start) + ' ' + tail.slice(from.length)
  for (let i = 0; i < other.length; i++) {
    const token = units.find(u => other.startsWith(u, i))
    if (!token) continue
    if (token !== from && token in scale) destinations.add(token)
    i += token.length - 1
  }
  if (!destinations.size) return
  const [to] = destinations
  if (destinations.size !== 1 || (label && label !== to)) return false
  let a = scale[from], b = scale[to]
  while (b) [a, b] = [b, a % b]
  const factor = scale[from] / a, divisor = scale[to] / a
  return { unit: to, expression: nums[0].literal + (factor === 1 ? '' : '*' + factor) + (divisor === 1 ? '' : '/' + divisor) }
}

// Preserve an explicit output unit even when the calculation plan omits
// it. An input unit, an intermediate value or a ratio is not a result unit.
export function requestedUnit(text: string, choices = [...units, '页', ...counters, '']) {
  const at = text.lastIndexOf('多少')
  if (at < 0) return
  const tail = text.slice(at + 2).trimStart()
  // An empty unit still asks for a value. Undefined means no such request.
  return choices.find(u => tail.startsWith(u)
    && [...tail.slice(u.length)].every(c => !c.trim() || '。.!?！？'.includes(c)))
}

// 倍 attaches to a factor, not to the displayed percentage. Consume
// only the operator between two readings, with no intervening operand.
export function scaledValue(source: string, nums: Reading[]) {
  if (nums.length !== 2) return
  const [base, factor] = nums
  if (!source.slice(factor.end).trimStart().startsWith('倍')) return
  const word = [...source.slice(base.end, factor.start)].filter(c => c.trim() && !'，,'.includes(c)).join('')
  const op = word === '扩大' || word === '放大' ? '*' : word === '缩小' ? '/' : ''
  if (op) return base.literal + op + factor.literal
}

export function rateAt(source: string, given: Reading) {
  const start = Math.max(source.lastIndexOf('每', given.start), source.lastIndexOf('单价', given.start))
  if (start < 0) return false
  const label = source.slice(start, given.start).trimEnd()
  if (label.length < 2 || label.length > 12 || ![...label].every(c => c >= '一' && c <= '鿿')) return false
  const suffix = source.slice(given.end).trimStart()
  const unit = units.find(u => suffix.startsWith(u))
  if (!unit) return false
  return { label, unit }
}

function endsRate(tail: string, unit: string) {
  return tail.startsWith(unit) && (!tail[unit.length] || '，,。；;、）)？?！! ”」'.includes(tail[unit.length]))
}

// A clarification may repeat a rate but must preserve both its per-unit
// label and its amount. A bare amount or a total is a separate claim.
export function restatesRate(source: string, given: Reading, text: string, mention: Reading) {
  if (given.literal !== mention.literal) return false
  const rate = rateAt(source, given)
  if (!rate || !text.slice(0, mention.start).trimEnd().endsWith(rate.label)) return false
  return endsRate(source.slice(given.end).trimStart(), rate.unit)
    && endsRate(text.slice(mention.end).trimStart(), rate.unit)
}

// Preserve a unit written next to a reading even if the plan omitted it.
// A conflict between readings or with the requested label is not a conversion.
export function readingUnit(text: string, rows: Reading[][], unit: string) {
  for (const row of rows) {
    const suffix = text.slice(row.at(-1)!.end).trimStart()
    const value = units.find(u => suffix.startsWith(u))
    if (!value) continue
    if (unit && unit !== value) return
    unit = value
  }
  return unit
}

export function consistentUnit(text: string, rows: Reading[][], unit: string) {
  return readingUnit(text, rows, unit) === unit
}

// Only a short, verbatim, non-markup label may cross the calculator boundary.
export function inputLabel(value: unknown, source: string, limit = 20): value is string {
  return typeof value === 'string' && value.length <= limit && source.includes(value)
    && [...value].every(c => c >= ' ' && c <= '~' && !'<>$\\|{}[]*_!#&`~'.includes(c)
      || c >= '一' && c <= '鿿' || '°℃²³'.includes(c))
}
