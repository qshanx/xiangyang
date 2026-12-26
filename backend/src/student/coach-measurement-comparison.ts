import { Prisma } from '@prisma/client'
import { consistentUnit, inputLabel, type Reading } from './coach-calculation-input'

const names = { min: '最小值', max: '最大值', mean: '平均值', median: '中位数', sum: '总和', range: '极差', variance: '方差', stdev: '标准差', count: '个数' }
type Metric = keyof typeof names
export const metrics = Object.keys(names)
type Decimal = Prisma.Decimal
const sum = (values: Decimal[]) => values.reduce((a, b) => a.plus(b))

// Values are used to bind a selection to the source, never as computed cells.
// Sort a copy for the median. Adjacent changes and paired differences need the
// original order, and all comparisons must precede display rounding.
function describe(values: Decimal[]) {
  const sorted = [...values].sort((a, b) => a.comparedTo(b))
  const min = sorted[0], max = sorted.at(-1)!, length = values.length
  const total = sum(values), mean = total.div(length)
  const median = sorted[Math.floor((length - 1) / 2)].plus(sorted[Math.floor(length / 2)]).div(2)
  const variance = sum(values.map(n => n.minus(mean).pow(2))).div(length)
  const steps = values.slice(1).map((v, i) => v.minus(values[i]))
  return { values, steps: steps.every(v => v.eq(steps[0])) ? steps.slice(0, 1) : steps,
    min, max, mean, median, sum: total, range: max.minus(min), variance, stdev: variance.sqrt(), count: new Prisma.Decimal(length) }
}

// A model can omit the requested blank, or name a different column. Bind
// disclosure to the learner's wording. If the target is ambiguous, hide
// every derived quantity rather than revealing one through an extra column.
export const blankWords = ['留空', '待填', '挖空', '填空练习']
function worksheetColumns(source: string, columns: Metric[]) {
  const named = (part: string) => (Object.keys(names) as Metric[]).filter(k => part.includes(names[k])
    || (k === 'mean' && (part.includes('均值') || part.includes('平均数'))))
  const requested = named(source)
  const clauses = source.replaceAll('，', '。').replaceAll(',', '。').replaceAll('；', '。').split('。')
    .filter(part => blankWords.some(word => part.includes(word)))
  const target = clauses.flatMap(named)
  const keys = [...new Set([...columns, ...requested])].filter(k => !requested.length || requested.includes(k))
  const withheld = target.length && clauses.every(part => named(part).length) ? target : keys
  return { keys, withheld }
}

export function calculateStatistics(source: string, rows: Reading[][], plan: Record<string, unknown>) {
  const { series, columns = [], blanks = [], places, findings, formula, fullBorder, striped, betweenFirst } = plan
  const worksheet = blankWords.some(word => source.replaceAll(' ', '').includes(word))
  const table = worksheet || plan.table
  // A suggested caption cannot replace the title requested by the learner.
  // Discard unsourced decoration without discarding verified arithmetic.
  const title = inputLabel(plan.title, source, 32) ? plan.title : ''
  // A unit must label a reading or be declared as a unit. A substring
  // elsewhere in the question (e.g. 分 in 分别) is not a measurement.
  const label = inputLabel(plan.unit, source, 8) ? plan.unit : ''
  const compact = source.replaceAll(' ', '')
  const labelled = (tail: string) => tail.startsWith(label) && (tail.length === label.length
    || !tail[label.length].trim() || ',.;:、。!?)]'.includes(tail[label.length]))
  const unit = label && (rows.some(row => labelled(source.slice(row.at(-1)!.end).trimStart()))
    || compact.includes('(' + label + ')') || ['单位:', '单位为', '单位是'].some(prefix => {
      const at = compact.indexOf(prefix)
      return at >= 0 && labelled(compact.slice(at + prefix.length))
    })) ? label : ''
  if (!Array.isArray(series) || !series.length || series.length > 8 || series.length !== rows.length
    || !Array.isArray(columns) || (!worksheet && !columns.length) || columns.some(m => !metrics.includes(m))
    || !Array.isArray(blanks) || (!worksheet && blanks.some(m => !metrics.includes(m))) || (blanks.length && !table)
    || new Set(columns).size !== columns.length || (plan.unit !== undefined && typeof plan.unit !== 'string')
    || !consistentUnit(source, rows, unit)) return
  const labels: string[] = []
  for (const [i, row] of rows.entries()) {
    // A model may sort its proposal by name. Match each complete group
    // against the original label and values, and keep the student's order.
    const preceding = source.slice(i ? rows[i - 1].at(-1)!.end : 0, row[0].start)
    // A heading can mention several groups before the first row. Bind
    // only the nearest label, then verify every value against that row.
    const item = series.length === 1 ? series[0] : series
      .filter(candidate => candidate?.name && inputLabel(candidate.name, preceding))
      .sort((a, b) => preceding.lastIndexOf(b.name) - preceding.lastIndexOf(a.name))[0]
    if (series.length > 1 && item && labels.includes(item.name)) return
    if (!item || !Array.isArray(item.values) || item.values.length !== row.length || row.length > 32
      || row.some((r, j) => !['number', 'string'].includes(typeof item.values[j]) || !r.value.eq(String(item.values[j]))
        || r.value.abs().gte(1e10) || r.value.dp() > 8)) return
    labels.push(series.length === 1 ? '数据' : item.name)
  }
  const count = Math.max(...rows.map(row => row.length))
  const equalCounts = rows.every(row => row.length === count)
  const values = rows.map(row => describe(row.map(r => r.value)))
  const precision = Math.max(...rows.flat().map(item => item.literal.split('.')[1]?.length ?? 0))
  const format = (n: Decimal, scale = places) => {
    const digits = typeof scale === 'number' ? scale : Math.max(precision, Math.min(n.dp(), 8))
    const rounded = n.toDecimalPlaces(digits, Prisma.Decimal.ROUND_HALF_UP)
    return rounded.isZero() ? new Prisma.Decimal(0).toFixed(digits) : rounded.toFixed(digits)
  }
  const suffix = unit ? ' ' + unit : ''
  const output: string[] = title ? ['## ' + title] : []
  // A learner worksheet must not acquire computed helper columns that
  // weren't requested (for example sum and count disclosing a blank mean).
  const { keys, withheld } = worksheet ? worksheetColumns(source, columns)
    : { keys: [...new Set<Metric>([...columns, ...blanks])], withheld: blanks }
  if (!keys.length) return
  const cell = (i: number, k: Metric) => withheld.includes(k) ? '待求' : format(values[i][k], k === 'count' ? 0 : places)
  if (table) {
    const readings = Array.from({ length: count }, (_, i) => '第' + ('一二三四五六七八九十'[i] || i + 1) + '次')
    const header = ['组别', ...readings, ...keys.map(m => names[m])]
    const body = [header, header.map(() => '---'), ...values.map((r, i) =>
      [labels[i], ...readings.map((_, j) => j < r.values.length ? format(r.values[j]) : '—'), ...keys.map(m => cell(i, m))])]
      .map(row => '| ' + row.join(' | ') + ' |').join('\n')
    const style = fullBorder ? 'full_border' : striped ? 'striped' : undefined
    output.push(style ? `[xy1-size]: #xy '{"type":"table","style":"${style}","header":true}'\n\n${body}\n\n[xy1-size-end]: #xy` : body)
  } else {
    output.push(values.map((_, i) => (values.length > 1 ? labels[i] + '，' : '') + keys.map(k =>
      '**' + names[k] + '**为 ' + cell(i, k) + (k === 'count' ? '' : suffix + (k === 'variance' && unit ? '²' : ''))).join('，') + '。').join('\n\n'))
  }
  if (withheld.length) return output.join('\n\n')
  if (findings) {
    const changes = values.flatMap((r, i) => r.steps.length ? [labels[i] + ' ' + r.steps.map(s => format(s)).join('、')] : [])
    const within = (changes.length ? '**相邻增量**为' + changes.join('，') + suffix : '各组都只有一个读数，没有**相邻增量**')
      + '，**极差**分别为 ' + values.map(r => format(r.range)).join('、') + suffix + '。'
    const facts = [within]
    if (keys.includes('median') && keys.includes('mean')) {
      facts.push('**平均值与中位数**：' + values.map((r, i) => {
        const cmp = r.sum.comparedTo(r.median.times(r.count))
        if (cmp && format(r.mean) === format(r.median)) return labels[i] + '未舍入的平均值' + (cmp > 0 ? '大于' : '小于') + '中位数'
        return labels[i] + ' ' + format(r.mean) + (cmp === 0 ? ' = ' : cmp > 0 ? ' > ' : ' < ') + format(r.median)
      }).join('，') + '。')
    } else if (values.length === 2 && equalCounts) {
      const diffs = values[0].values.map((v, i) => v.minus(values[1].values[i]))
      const total = sum(diffs).abs(), gap = format(total.div(count))
      facts.push('**' + labels[0] + '减' + labels[1] + '**依次为 ' + diffs.map(n => format(n)).join('、') + suffix
        + '，**平均值**相差' + (new Prisma.Decimal(gap).times(count).eq(total) ? ' ' : '约 ') + gap + suffix + '。')
    } else {
      facts.push('**从小到大**：' + values.map((r, i) => labels[i] + ' ' +
        [...r.values].sort((a, b) => a.comparedTo(b)).map(n => format(n)).join('、')).join('，') + '。')
    }
    if (betweenFirst) facts.reverse()
    output.push(facts.map((text, i) => (i + 1) + '. ' + text).join('\n'))
  }
  if (formula && keys.includes('mean')) {
    const terms = equalCounts ? rows[0].map((_, i) => 'x_' + (i + 1)).join('+') : 'x_1+\\cdots+x_n'
    if (!equalCounts) output.push('每组用各自的读数个数 n 计算平均值。')
    output.push('$$\\bar{x}=\\frac{' + terms + '}{' + (equalCounts ? count : 'n') + '}$$')
  }
  return output.join('\n\n')
}
