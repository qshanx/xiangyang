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
  const unitSuffix = new RegExp('(?<=\\d)' + unit + '(?=[,;。]|$)', 'gu')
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

  function finding(line: string) {
    const item = /^( {0,3}\d+[.)、][ \t]+)([^\r\n]+)(\r?\n)?$/u.exec(line)
    if (!item) return line
    const claim = item[2].normalize('NFKC').replace(/\*\*|\s/gu, '').replace(unitSuffix, '')
    const shared = /^两组(?:数据|读数|数值)?(?:(?:均|都)?(?:逐次|依次)?(?:递增|递减),)?每次(?:均|都)?(增加|减少|递增|递减)(\d+(?:\.\d+)?)(?:[,;。]极差(?:均|都)(?:为|是)?(\d+(?:\.\d+)?))?。?$/u.exec(claim)
    const range = /^两组(?:数据|读数|数值)?的?极差(?:均|都)(?:为|是)?(\d+(?:\.\d+)?)。?$/u.exec(claim)
    const mean = /[,;。]两组(?:平均值|均值)(?:也)?相差(\d+(?:\.\d+)?)。?$/u.exec(claim)
    const comparison = mean ? claim.slice(0, mean.index) : claim
    const pair = /^(.{1,3}组)(?:每个值|每次读数|每项)(?:均|都)?比(.{1,3}组)(?:对应值|对应读数)?(大|小|多|少)(\d+(?:\.\d+)?)。?$/u.exec(comparison)
    const absolute = /^两组(?:各次|每次)?对应(?:值|读数|数据)(?:均|都)相差(\d+(?:\.\d+)?)。?$/u.exec(comparison)
    let text: string
    if (shared || range) {
      const spread = range?.[1] ?? shared?.[3]
      const step = shared && Number(shared[2]) * (shared[1].includes('减') ? -1 : 1)
      if ((!shared || steps.every(list => list.every(n => n / scale === step)))
        && (!spread || ranges.every(n => n / scale === Number(spread)))) return line
      const facts: string[] = []
      if (shared) {
        const increments = steps.map(list => list.every(n => n === list[0]) ? format(list[0]) : list.map(format).join('、'))
        facts.push('**相邻增量**为' + names[0] + ' ' + increments[0] + '，' + names[1] + ' ' + increments[1] + ' ' + unit)
      }
      if (spread) facts.push((shared ? '' : names.join('、') + '的') + '**极差**分别为 ' + ranges.map(format).join('、') + ' ' + unit)
      text = facts.join('，') + '。'
    } else {
      let correct: boolean
      if (pair && pair[1] !== pair[2] && names.includes(pair[1]) && names.includes(pair[2])) {
        const difference = Number(pair[4]) * (pair[1] === names[0] ? 1 : -1) * (/[小少]/u.test(pair[3]) ? -1 : 1)
        correct = differences.every(n => n / scale === difference)
      } else if (absolute) correct = differences.every(n => Math.abs(n) / scale === Number(absolute[1]))
      else return line
      if (correct && (!mean || Number(mean[1]) === distance)) return line
      text = '**' + names[0] + '减' + names[1] + '**依次为 ' + differences.map(format).join('、') + ' ' + unit
        + (mean ? '，**平均值**相差' + meanText + ' ' + unit : '') + '。'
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
