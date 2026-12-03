const decimal = String.raw`\d{1,6}(?:\.\d{1,3})?`
const kilometres = '(?:km|千米|公里)'
const dailyBaseline = new RegExp(`以(?:每天行驶)?(${decimal})${kilometres}为(?:标准|基准)`)
const electricityRate = new RegExp(`每(?:行驶)?(${decimal})${kilometres}(?:的)?耗电(?:量)?(?:为|是)?(${decimal})(?:度|千瓦时|kwh|kw·h)`)
const electricityPrice = new RegExp(`每(?:度电?|千瓦时|kwh|kw·h)(?:电价)?(?:为|是)?(${decimal})元`)
const signedDecimal = new RegExp(`^[+-]?${decimal}$`)
const days = [...'一二三四五六七八九十']
const car = '(?:新能源(?:纯电动?)?|纯电动?)?汽车'

/**
 * Solve only the complete daily baseline, signed mileage table and electric
 * driving cost problem. A different or incomplete stem uses the usual coach.
 */
export function solvePhotoMileageLearningMap(title: string): string | undefined {
  const text = title.normalize('NFKC').toLowerCase().replace(/[−–﹣]/g, '-').replace(/[“”‘’"']/g, '')
  const table = [...text.matchAll(/^ *\|[^\n]*\| *$/gm)]
  if (table.length !== 3) return
  const [heading, separator, measurements] = table
  if (text.slice(heading.index! + heading[0].length, separator.index!).trim()
    || text.slice(separator.index! + separator[0].length, measurements.index!).trim()) return

  const [columns, divider, values] = table.map(([row]) => row.trim().slice(1, -1).split('|').map(cell => cell.trim()))
  const dates = columns.slice(1)
  if (dates.length < 2 || dates.length > days.length || !/^(?:日期|时间|天数)?$/.test(columns[0])
    || !dates.every((day, index) => day === `第${days[index]}天` || day === `第${index + 1}天`)
    || divider.length !== columns.length || !divider.every(cell => /^:?-{3,}:?$/.test(cell))
    || values.length !== columns.length || !/^(?:行驶)?(?:路程|里程)(?:偏差|记录)?(?:\((?:km|千米|公里)\)|\/(?:km|千米|公里))$/.test(values[0])
    || !values.slice(1).every(value => signedDecimal.test(value))) return

  const introduction = text.slice(0, heading.index).replace(/\s+/g, '')
  const baseline = dailyBaseline.exec(introduction)
  if (!baseline || !(Number(baseline[1]) > 0)) return
  const standard = baseline[1].replace(/\./g, '\\.')
  const statedConvention = new RegExp(
    `(?:多于|超过)(?:${standard}${kilometres}|标准)(?:的)?记为\\+[,、;]` +
    `(?:不足|少于|低于)(?:${standard}${kilometres}|标准)(?:的)?记为-[,、;]` +
    `(?:刚好|恰好|正好|等于)(?:${standard}${kilometres}|标准)(?:的)?记为0`,
  )
  if (!statedConvention.test(introduction)) return
  const dayCount = `(?:${dates.length}|${days[dates.length - 1]}${dates.length === 2 ? '|两' : ''})`
  const period = `(?:这|该|全部)?${dayCount}天`
  const permittedCount = new RegExp(`^${dayCount}$`)
  const statedPeriods = [...introduction.matchAll(/(?:连续|这|共计)(\d{1,2}|[一二两三四五六七八九十])天/g)]
  if (statedPeriods.some(([, count]) => !permittedCount.test(count))) return
  const owner = /(?:^|[。;,.])([\p{Script=Han}]{1,4})家新换了一辆/u.exec(introduction)?.[1]

  const tail = text.slice(measurements.index! + measurements[0].length).replace(/\s+/g, '')
  const questions = /^\(1\)(.+?)\(2\)(.+?)\(3\)(.+)$/.exec(tail)
  if (!questions) return
  const [, differenceQuestion, totalQuestion, costQuestion] = questions
  const differenceAsk = new RegExp(
    `^(?:请?问)?(?:${period}(?:里|中|内)?)?(?:路程|里程)?最多(?:的一天)?(?:比|与|和)(?:路程|里程)?最少(?:的一天)?` +
    `(?:多行驶|相差)(?:了)?(?:多少|_+)${kilometres}[。;?]?$`,
  )
  const vehicle = owner ? `(?:(?:${owner}家的)?${car})` : car
  const totalAsk = new RegExp(`^(?:请?求(?:出)?|请?问)?(?:${vehicle})?${period}(?:一共|共|总共|总计)行驶(?:了)?(?:多少|_+)${kilometres}[。;?]?$`)
  if (!differenceAsk.test(differenceQuestion) || !totalAsk.test(totalQuestion)) return
  const rate = electricityRate.exec(costQuestion)
  const price = electricityPrice.exec(costQuestion)
  if (!rate || !price || [rate[1], rate[2], price[1]].some(value => Number(value) <= 0)) return
  const afterSwitch = owner ? `(?:${owner}家换成${car}后)?` : ''
  const costAsk = new RegExp(
    `^[,。;]请?(?:求(?:出)?|估计|计算|问)${afterSwitch}` +
    `(?:${period}(?:里|中|内)?的?(?:行驶费用|总电费|电费)|总(?:行驶费用|电费))` +
    `(?:(?:是|为)?多少(?:元钱?)?)?[。;?]?$`,
  )
  if (!new RegExp(`^(?:已知)?(?:${car})?$`).test(costQuestion.slice(0, rate.index))
    || !/^[,、;]$/.test(costQuestion.slice(rate.index + rate[0].length, price.index))
    || !costAsk.test(costQuestion.slice(price.index + price[0].length))) return

  // Work in thousandths of each stated unit. Round the final monetary amount
  // once with integer arithmetic so values such as 1.005 round to 1.01.
  const thousandths = (value: string) => Math.round(Number(value) * 1000)
  const baselineDistance = thousandths(baseline[1])
  const offsets = values.slice(1).map(thousandths)
  const distances = offsets.map(offset => baselineDistance + offset)
  if (distances.some(distance => distance < 0)) return
  const longest = Math.max(...distances)
  const shortest = Math.min(...distances)
  const offsetSum = offsets.reduce((sum, offset) => sum + offset, 0)
  const total = baselineDistance * dates.length + offsetSum
  const costNumerator = BigInt(total) * BigInt(thousandths(rate[2])) * BigInt(thousandths(price[1]))
  const costDenominator = BigInt(thousandths(rate[1])) * 10000n
  const cents = (2n * costNumerator + costDenominator) / (2n * costDenominator)
  const cost = `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
  const show = (value: number) => String(value / 1000)
  const signedOffsets = offsets.map((offset, index) => index && offset >= 0 ? `+${show(offset)}` : show(offset)).join('')

  return [
    '### （1）比较每天的实际路程',
    `每天实际路程等于 ${show(baselineDistance)} 千米加上当天带正负号的偏差。最多的一天是 ${show(longest)} 千米，最少的一天是 ${show(shortest)} 千米，所以相差 $${show(longest)}-${show(shortest)}=${show(longest - shortest)}$ 千米。`,
    '### （2）用基准总量加上总偏差',
    `把表内的正负号保留下来相加，得到总偏差 $${signedOffsets}=${show(offsetSum)}$ 千米。每天的基准都要计入，所以这 ${dates.length} 天共行驶 $${show(baselineDistance)}\\times${dates.length}+(${show(offsetSum)})=${show(total)}$ 千米。偏差取绝对值后相加会丢失正负信息。`,
    '### （3）用总里程计算电费',
    `用第（2）问的 ${show(total)} 千米，先按每 ${Number(rate[1])} 千米耗电 ${Number(rate[2])} 度换算耗电量，再乘每度电价。电费为 $${show(total)}\\div${Number(rate[1])}\\times${Number(rate[2])}\\times${Number(price[1])}\\approx${cost}$ 元，保留两位小数。`,
  ].join('\n\n')
}
