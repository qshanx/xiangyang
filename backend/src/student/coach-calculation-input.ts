import { Prisma } from '@prisma/client'

const digit = (ch: string) => ch >= '0' && ch <= '9'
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
