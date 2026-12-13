// Verify only a self-contained comparison. Do not infer missing readings or
// units from conversation history, a textbook, or the model's own table.
export function measurementComparisonFilter(content: string) {
  const raw = content.normalize('NFKC')
  if (/\d[ \t]+\d/u.test(raw)) return
  const question = raw.replace(/[ \t]/gu, '')
  if (!/表格|制表/u.test(question) || !/平均值|均值/u.test(question) || !/发现|结论/u.test(question)
    || /提示|引导|练习|出题|批改|留空|待填|(?:自行|自己)(?!测|量|采集|收集|记录)|暂时?不|别(?:给|说|公布|算)|不(?:要|给|说|直接)/u.test(question)
    || /代码|翻译|原样|照抄|反例|错误示例|换算|改用|转换|转成|转为|`|~~~|[<>{}]/u.test(question)) return
  const row = /(?:^|[,;:。!?\n])([\p{Script=Han}a-zA-Z0-9]{1,3}组)(?:分别)?(?:为|是|:)?((?:[+-]?\d{1,7}(?:\.\d{1,4})?[、,]){1,7}[+-]?\d{1,7}(?:\.\d{1,4})?)(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)?(?=$|[;。!?\n]|,(?![+-]?\d)|,\d{1,3}组)/gu
  const matches = [...question.matchAll(row)]
  if (matches.length !== 2 || matches[0][1] === matches[1][1]
    || /\d[、,][+-]?\d|组(?:为|是|:)?[+-]?\d/u.test(question.replace(row, ''))) return
  const heading = /\((?:单位[:为]?)?(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)\)/u.exec(question)?.[1]
  const unit = heading ?? matches[0][3]
  if (!unit || matches.some(m => (m[3] || heading) !== unit)) return
  const units = question.match(/毫米|厘米|分米|千米|米|(?<![a-zA-Z])(?:mm|cm|dm|km|m)(?![a-zA-Z])/gu)
  if (units?.some(value => value !== unit)) return
  const unitSuffix = new RegExp('(?<=\\d)' + unit + '(?=[,;。)]|$)', 'gu')
  const names = matches.map(m => m[1])
  const readings = matches.map(m => m[2].split(/[、,]/u))
  const count = readings[0].length
  if (readings[1].length !== count) return
  const decimals = Math.max(...readings.flat().map(n => n.split('.')[1]?.length ?? 0))
  const precision = /保留(.+?)位小数/u.exec(question)?.[1]
  const digits = precision === undefined ? decimals : ['零', '一', '二', '三', '四'].indexOf(precision.replace('两', '二'))
  const places = precision && /^[0-4]$/u.test(precision) ? Number(precision) : digits
  if (places < decimals) return

  // Bounded readings and at most eight samples keep all sums safe integers.
  const scale = 10 ** places
  const values = readings.map(list => list.map(n => Math.round(Number(n) * scale)))
  const format = (n: number) => (n / scale).toFixed(places)
  const steps = values.map(list => list.slice(1).map((n, i) => n - list[i]))
  const ranges = values.map(list => Math.max(...list) - Math.min(...list))
  const differences = values[0].map((n, i) => n - values[1][i])
  const total = Math.abs(differences.reduce((sum, n) => sum + n, 0))
  // Round once, after summing. Without a precision request a fractional
  // mean gap can need more places than any individual reading.
  const extra = precision === undefined && total % count ? 3 : 0
  const numerator = total * 10 ** extra
  const distance = Math.round(numerator / count) / 10 ** (places + extra)
  const meanText = (numerator % count ? '约 ' : ' ') + distance.toFixed(places + extra)

  const normalizeClaim = (text: string) => text.normalize('NFKC').replace(/\*\*|\s/gu, '').replace(unitSuffix, '')
  const rangeText = '**极差**分别为 ' + ranges.map(format).join('、') + ' ' + unit
  const meanGap = '**平均值**相差' + meanText + ' ' + unit

  function incrementText() {
    const increments = steps.map(list => list.every(n => n === list[0]) ? format(list[0]) : list.map(format).join('、'))
    return '**相邻增量**为' + names[0] + ' ' + increments[0] + '，' + names[1] + ' ' + increments[1] + ' ' + unit
  }

  // Do not split a bold span across a replacement boundary.
  const openBold = (part: string) => (part.match(/\*\*/gu)?.length ?? 0) % 2 !== 0

  // Only the opening assertion supplies context. Keep unrelated clauses and
  // formatting intact; never turn a question or a rejected claim into an answer.
  function compoundFinding(body: string) {
    const [sentence, ...rest] = body.split('。')
    const context = normalizeClaim(body)
    if (!sentence || /[！!]/u.test(sentence) || /\?|是否|反例|示例|假设|错误|有误|不(?:正确|成立|准确|对|一定)|是错的/u.test(context)) return body
    // A later clause evaluating the preceding statement must keep that statement verbatim.
    if (/[,;。](?:但|然而)?(?:这[种个句]?|该|上述)(?:说法|结论|表述|判断|话)/u.test(context)) return body
    const parts = sentence.split(/([，,；;])/u)
    if (parts.some(openBold)) return body
    const [first, , second = ''] = parts.map(normalizeClaim)
    const trend = /^两组(?:数据|读数|数值)?(?:均|都)?是?(?:([二两三四五六七八2-8])次(?:测量|读数))?(?:依次|逐次)(增大|递增|减小|递减)$/u.exec(first)
    if (trend) {
      const sign = trend[2].includes('减') ? -1 : 1
      if ((trend[1] && ![String(count), '零一二三四五六七八'[count]].includes(trend[1].replace('两', '二')))
        || !steps.every(list => list.every(n => n * sign > 0))) return body
    }
    const gap = /^每次(?:均|都)?相差(\d+(?:\.\d+)?)$/u.exec(second)
    if (trend && gap) {
      // “每次相差” can also describe corresponding readings across groups.
      const amount = Number(gap[1])
      if (steps.every(list => list.every(n => Math.abs(n) / scale === amount))
        || differences.every(n => Math.abs(n) / scale === amount)) return body
      parts[2] = incrementText()
    } else {
      // Only a verified two-group trend can supply an omitted subject. The
      // shared range may be parenthesized or stated in the following clause.
      const start = trend ? 2 : 0
      const label = trend ? second.replace(/^(?:并且|且|但|而)/u, '') : first
      const spread = /^(两组(?:数据|读数|数值)?的?)?(?:波动幅度|极差)(?:相同|相等|一致)(?:\((?:均|都)(?:为|是)?(\d+(?:\.\d+)?)\))?$/u.exec(label)
      if (!spread || (!trend && !spread[1])) return body
      const following = normalizeClaim(parts[start + 2] ?? '')
      const amount = spread[2] ?? /^(?:均|都)(?:为|是)?(\d+(?:\.\d+)?)$/u.exec(following)?.[1]
      if (!amount || ranges.every(n => n / scale === Number(amount))) return body
      parts.splice(start, spread[2] ? 1 : 3, names.join('、') + '的' + rangeText)

      const next = start + 2
      const overall = /^(?:但|而)?(.{1,3}组)整体比(.{1,3}组)(?:大|小|多|少)\d+(?:\.\d+)?$/u.exec(normalizeClaim(parts[next] ?? ''))
      if (overall && overall[1] !== overall[2] && names.includes(overall[1]) && names.includes(overall[2])) {
        parts[next] = '两组' + meanGap
        // A conjecture based on the replaced comparison does not follow from the readings.
        if (/^(?:这?说明|由此可见|可见).{0,24}(?:可能|或许|也许)/u.test(normalizeClaim(parts[next + 2] ?? ''))) parts.splice(next + 1, 2)
      } else if (ranges[0] !== ranges[1]) {
        // The same inference can follow either a comma or a sentence break.
        const inference = parts[next] ?? rest[0] ?? ''
        if (!openBold(inference) && /^(?:这?说明|由此可见|可见)(?:两组(?:数据)?的?)?(?:变化幅度|波动幅度|极差)(?:相同|相等|一致)$/u.test(normalizeClaim(inference))) {
          if (parts[next] !== undefined) parts.splice(next - 1, 2)
          else rest.shift()
        }
      }
    }
    return [parts.join(''), ...rest].join('。')
  }

  function finding(line: string) {
    const item = /^( {0,3}\d+[.)、][ \t]+)([^\r\n]+)(\r?\n)?$/u.exec(line)
    if (!item) return line
    const claim = normalizeClaim(item[2])
    const shared = /^两组(?:数据|读数|数值)?(?:(?:均|都)?(?:逐次|依次)?(?:递增|递减),)?每次(?:均|都)?(增加|减少|递增|递减)(\d+(?:\.\d+)?)(?:[,;。]极差(?:均|都)(?:为|是)?(\d+(?:\.\d+)?))?。?$/u.exec(claim)
    const range = /^两组(?:数据|读数|数值)?的?极差(?:均|都)(?:为|是)?(\d+(?:\.\d+)?)。?$/u.exec(claim)
    // A verified pair can supply the omitted subject in “平均值也相差…”.
    // Split before normalization so a correct mean keeps its original markup.
    const split = item[2].search(/[，,；;。]/u)
    const suffix = split < 0 ? '' : item[2].slice(split)
    const mean = /^[,;。](?:两组)?(?:平均值|均值)(?:也)?相差(\d+(?:\.\d+)?)。?$/u.exec(normalizeClaim(suffix))
    const comparison = mean ? normalizeClaim(item[2].slice(0, split)) : claim
    const pair = /^(.{1,3}组)(?:每个值|每一?次的?(?:测量值|测量结果|读数)|每项)(?:均|都)?比(.{1,3}组)(?:对应值|对应读数)?(大|小|多|少)(\d+(?:\.\d+)?)。?$/u.exec(comparison)
    const absolute = /^两组(?:各次|每次)?对应(?:值|读数|数据)(?:均|都)相差(\d+(?:\.\d+)?)。?$/u.exec(comparison)
    let text: string
    if (shared || range) {
      const spread = range?.[1] ?? shared?.[3]
      const step = shared && Number(shared[2]) * (shared[1].includes('减') ? -1 : 1)
      if ((!shared || steps.every(list => list.every(n => n / scale === step)))
        && (!spread || ranges.every(n => n / scale === Number(spread)))) return line
      const facts: string[] = []
      if (shared) facts.push(incrementText())
      if (spread) facts.push((shared ? '' : names.join('、') + '的') + rangeText)
      text = facts.join('，') + '。'
    } else if (!pair && !absolute) {
      text = compoundFinding(item[2])
    } else {
      let correct: boolean
      if (pair && pair[1] !== pair[2] && names.includes(pair[1]) && names.includes(pair[2])) {
        const difference = Number(pair[4]) * (pair[1] === names[0] ? 1 : -1) * (/[小少]/u.test(pair[3]) ? -1 : 1)
        correct = differences.every(n => n / scale === difference)
      } else if (absolute) correct = differences.every(n => Math.abs(n) / scale === Number(absolute[1]))
      else return line
      const correctMean = mean && Number(mean[1]) === distance
      if (correct && (!mean || correctMean)) return line
      text = '**' + names[0] + '减' + names[1] + '**依次为 ' + differences.map(format).join('、') + ' ' + unit
      text += correctMean && !openBold(suffix) ? suffix : (mean ? '，' + meanGap : '') + '。'
    }
    return item[1] + text + (item[3] ?? '')
  }

  // Pass the table straight through. Hold at most one candidate list line
  // after both sets of raw cells have matched, before any visible text offsets.
  let line = '', matched = 0
  return (delta: string, final = false) => {
    let output = ''
    for (const part of delta.split(/(?<=\n)/u)) {
      if (matched < 0) { output += part; continue }
      const checking = matched === 2
      line += part
      if (!checking) output += part
      if (line.length > 512 || /^ {0,3}(?:```|~~~)/u.test(line) || (checking && /^\s*[^\s\d#*]/u.test(line))) {
        if (checking) output += line
        matched = -1
      } else if (!part.endsWith('\n') && !final) continue
      else if (checking) {
        const heading = line.trim().replace(/^#{1,6}\s+/u, '').replace(/\*\*/gu, '')
        if (/^\s*[#*]/u.test(line) && !/^(?:两条|两点|主要)?(?:发现|结论)[:：]?$/u.test(heading)) matched = -1
        output += finding(line)
      } else {
        const cells = line.trim().replace(/\*\*/gu, '').replace(/^\||\|$/gu, '').split('|').map(cell => cell.trim())
        const isRow = cells.length === count + 4 && cells[0] === names[matched]
          && cells.slice(1).every(cell => /^[+-]?\d+(?:\.\d+)?$/u.test(cell))
          && values[matched].every((n, i) => Number(cells[i + 1]) === n / scale)
        matched = isRow ? matched + 1 : 0
      }
      line = ''
    }
    return output
  }
}
