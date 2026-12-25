import { Prisma } from '@prisma/client'

// Verify only a self-contained comparison. Do not infer missing readings or
// units from conversation history, a textbook, or the model's own table.
export function measurementComparison(content: string) {
  const raw = content.normalize('NFKC')
  if (/\d[ \t]+\d/u.test(raw)) return
  const question = raw.replace(/[ \t]/gu, '')
  if (!/表格|制表/u.test(question) || !/平均值|均值/u.test(question) || !/发现|结论/u.test(question)) return
  const row = /(?:^|[,;:。!?\n])([\p{Script=Han}a-zA-Z0-9]{1,3}组)(?:分别)?(?:为|是|:)?((?:[+-]?\d{1,7}(?:\.\d{1,4})?[、,]){1,7}[+-]?\d{1,7}(?:\.\d{1,4})?)(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)?(?=$|[;。!?\n]|,(?![+-]?\d)|,\d{1,3}组)/gu
  const matches = [...question.matchAll(row)]
  if (matches.length !== 2 || matches[0][1] === matches[1][1]
    || /\d[、,][+-]?\d|组(?:为|是|:)?[+-]?\d/u.test(question.replace(row, ''))) return
  const heading = /\((?:单位[:为]?)?(毫米|厘米|分米|千米|米|mm|cm|dm|km|m)\)/u.exec(question)?.[1]
  const unit = heading ?? matches[0][3]
  if (!unit || matches.some(m => (m[3] || heading) !== unit)) return
  const units = question.match(/毫米|厘米|分米|千米|米|(?<![a-zA-Z])(?:mm|cm|dm|km|m)(?![a-zA-Z])/gu)
  if (units?.some(value => value !== unit)) return
  const names = matches.map(m => m[1])
  const readings = matches.map(m => m[2].split(/[、,]/u))
  const count = readings[0].length
  if (readings[1].length !== count) return
  const decimals = Math.max(...readings.flat().map(n => n.split('.')[1]?.length ?? 0))
  const precision = /保留(.+?)位小数/u.exec(question)?.[1]
  const digits = precision === undefined ? decimals : ['零', '一', '二', '三', '四'].indexOf(precision.replace('两', '二'))
  const places = precision && /^[0-4]$/u.test(precision) ? Number(precision) : digits
  if (places < 0) return

  if (!question.includes('最小值') || !question.includes('最大值') || !/(?:两|二|2)(?:条|点|个)/u.test(question)) return
  const title = /二级标题[“「"]([^”」"\n<>{}\x60]{1,32})[”」"]/u.exec(question)?.[1]
  // The tool owns the entire answer only when it can render every request.
  // Leave any extra column, explanation or other unhandled instruction intact.
  const remaining = question.replace(row, '。')
    .replace(/\((?:单位[:为]?)?(?:毫米|厘米|分米|千米|米|mm|cm|dm|km|m)\)/gu, '')
    .replace(/二级标题[“「"][^”」"\n<>{}\x60]{1,32}[”」"]开头/u, '')
    .replace(/直接在聊天框中回答这道数学题|限160字|以下是我自己测的|两组(?:长度|数据|读数|测量值)/gu, '')
    .replace(/(?:一张)?(?:七列|7列)?(?:Markdown)?(?:平台全边框)?表格(?:\(full_border\))?|制表|表头为|共七列/giu, '')
    .replace(/分别写出三次甲减乙的差值和平均值之差/gu, '')
    .replace(/组别|第[一二三四五六七八1-8]次|各次|最小值|最大值|平均值|均值|数值|保留[零一二两三四0-4]位小数/gu, '')
    .replace(/(?:两|二|2)(?:条|点|个)|有序列表|编号|发现|结论|关键词|加粗/gu, '')
    .replace(/最后|一个|公式|表示|说明|给出|列出|对比|比较|请|再|用|列|写|并|和|[，、。,:;!?\s]/gu, '')
  if (remaining) return
  const groups = calculateMeasurements(readings, places, precision === undefined)
  const columns = ['组别', ...Array.from('一二三四五六七八'.slice(0, count), n => '第' + n + '次'), '最小值', '最大值', '平均值']
  const table = [
    columns, columns.map(() => '---'),
    ...groups.rows.map((row, i) => [names[i], ...row.cells]),
  ].map(cells => '| ' + cells.join(' | ') + ' |').join('\n')
  const formatted = question.includes('full_border')
    ? `[xy1-size]: #xy '{"type":"table","style":"full_border","header":true}'\n\n${table}\n\n[xy1-size-end]: #xy` : table
  const opening = (title ? '## ' + title + '\n\n' : '') + formatted + '\n\n'
  const within = '**相邻增量**为' + groups.rows.map((row, i) => names[i] + ' ' + row.steps.join('、')).join('，')
    + ' ' + unit + '，**极差**分别为 ' + groups.rows.map(row => row.range).join('、') + ' ' + unit + '。'
  const between = '**' + names[0] + '减' + names[1] + '**依次为 ' + groups.differences.join('、') + ' ' + unit
    + '，**平均值**相差' + groups.gap + ' ' + unit + '。'
  const terms = readings[0].map((_, i) => 'x_' + (i + 1)).join('+')
  const formula = question.includes('公式') ? '\n\n$$\\bar{x}=\\frac{' + terms + '}{' + count + '}$$' : ''

  // Only the pedagogical order is model-selected. No generated calculation,
  // even a partial streamed token, is used for display or persistence.
  return {
    guidance: '你只负责决定两条测量发现的教学顺序，不是答题人。只输出组内或组间两个字。\n【测量计算工具已核算】' + within + between
      + '\n系统负责展示表格、两条发现和公式。根据学生的重点，只返回一个顺序标记：先讲相邻变化返回“组内”，先讲对应差值返回“组间”。不调用其他工具。',
    filter() {
      let started = false, order = '', finished = false
      return (delta: string, final = false) => {
        if (finished) return ''
        let output = ''
        if (!started && delta.trim()) { started = true; output = opening }
        if (order.length < 16) order += delta.slice(0, 16)
        if (!final || !started) return output
        finished = true
        const items = order.trim() === '组间' ? [between, within] : [within, between]
        return output + '1. ' + items[0] + '\n2. ' + items[1] + formula
      }
    },
  }
}

// Input is the original pair of equally sized rows. Round only at display
// time, in particular never subtract two rounded means.
function calculateMeasurements(readings: string[][], places: number, flexible: boolean) {
  const values = readings.map(row => row.map(value => new Prisma.Decimal(value)))
  const format = (value: Prisma.Decimal) => value.toFixed(places, Prisma.Decimal.ROUND_HALF_UP)
  const mean = (total: Prisma.Decimal) => {
    const value = total.div(values[0].length)
    const digits = flexible && value.decimalPlaces() > places ? places + 3 : places
    return value.toFixed(digits, Prisma.Decimal.ROUND_HALF_UP)
  }
  const sum = (row: Prisma.Decimal[]) => row.reduce((a, b) => a.plus(b))
  const rows = values.map(row => {
    const min = Prisma.Decimal.min(...row), max = Prisma.Decimal.max(...row)
    const steps = row.slice(1).map((value, i) => value.minus(row[i]))
    return {
      cells: [...row.map(format), format(min), format(max), mean(sum(row))],
      steps: (steps.every(step => step.eq(steps[0])) ? steps.slice(0, 1) : steps).map(format),
      range: format(max.minus(min)),
    }
  })
  const differences = values[0].map((value, i) => value.minus(values[1][i]))
  const total = sum(differences).abs(), gap = mean(total)
  return { rows, differences: differences.map(format),
    gap: (new Prisma.Decimal(gap).times(differences.length).eq(total) ? ' ' : '约 ') + gap }
}
