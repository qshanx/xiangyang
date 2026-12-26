import { Prisma } from '@prisma/client'
import { calculationInput, inputLabel, isProseOne, rateAt, readings, readingUnit, requestedUnit, restatesRate, scaledValue, seriesIn, symbolicRelation, unitConversion, type Reading } from './coach-calculation-input'
import { blankWords, calculateStatistics, metrics } from './coach-measurement-comparison'
import { calculatePhotoExpression } from './photo-study/photo-calculator'

const unavailable = '这一步还没能核实。请把要计算的原始数据、算式和单位写完整，我再帮你核算。'
const missingQuantity = '已知的是单价。要算总价，还需要对应的数量。请问购买数量是多少？'
const operation = '引用页码、题号及解释含字母的恒等式请正常查书或讲解，不把编号和系数当成算式。题中的分数或算式若只是操作对象，必须列出完整运算。凡要得出、比较或核对数值（包括应用题、中文数字、换算、统计表和追问），必须调用 calculate。只列原始算式或原始数列，不口算，不填结果，不再用文字改写。缺条件时先问缺少的量，不把孤立的已知数当成算式，不猜测缺失的条件。只提示、留给学生计算、出练习及概念解释不提前作答。'
const sideOperation = '根据最终问题选操作，不用中间步骤替代结论。用三段长度判断能否组成三角形，或已知两边求第三边范围、判断可行性，必须用 triangleSide，不用 compare 或 expressions。按原序照抄两条已知边 sides。只求范围时不传 target，仅在题目给出具体第三边时照抄该数作为 target。'
const select = operation + sideOperation + ' 计算时直接选择 calculate，图文合并时按配图工具约定提交同样的运算。禁止在普通文字里给计算结果或先写正文。'
  + '核对等式时原样传入等式。比较大小必须传 compare 的两个式子，禁止只求差。有单位必须填结果单位 unit，包括元、平方厘米等。无单位请省略 unit。按百分数显示时传完整原式和 percent:true。保留题意中的倍数，格式换算由工具完成，不在式中额外乘100。'
  + '统计只传 series 和 columns，不传 expressions。列全每组。逐项核对原题的排版要求并在参数中填写 table(表格)、title(指定的二级标题)、unit、places、findings(两条发现)、formula(平均值公式)，不能省略。'
const schema = {
  type: 'object', additionalProperties: false, properties: {
    triangleSide: {
      type: 'object', description: '三角形第三边范围与可行性。按原顺序提供两边，给了候选长度才传 target。',
      additionalProperties: false, required: ['sides'], properties: {
        sides: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } },
        target: { type: 'number' },
      },
    },
    compare: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' }, description: '求大小关系时依次传左右两个原始算式，如 ["2/3","5/7"]，工具计算并写出大小关系。' },
    expressions: { type: 'array', items: { type: 'string' }, description: '百分数只传一个未换算的完整原式，例如0.25表示25%，不能附换算步骤。其他问题逐步列数字算式。用原数、括号、+ - * / ^ sqrt() %，不要等号或答案。比较用原始关系式。后一步展开列式，不引用心算的中间值。' },
    series: { type: 'array', description: '统计计算按题面顺序传所有原始组和读数。', items: {
      type: 'object', required: ['values'], properties: {
        name: { type: 'string', description: '照抄原组名，单组可省' },
        values: { type: 'array', items: { type: 'number' } },
      },
    } },
    columns: { type: 'array', description: '只列所求统计项，顺序同题目。mean 平均值，median 中位数，range 极差，variance 总体方差。', items: { type: 'string', enum: metrics } },
    blanks: { type: 'array', description: '留给学生自算的统计列，仍须列入 columns，不能给出答案', items: { type: 'string', enum: metrics } },
    table: { type: 'boolean', description: '要列出表格时必须填 true' }, title: { type: 'string', description: '仅指定的标题原文' },
    unit: { type: 'string', description: '题目要求的结果单位，无单位请省略' },
    places: { type: 'integer', minimum: 0, maximum: 8, description: '要求保留几位小数' },
    percent: { type: 'boolean', description: '将算式的值按百分数显示，保留题目本来的乘数，不为显示另乘100' },
    formula: { type: 'boolean', description: '附平均值公式' }, findings: { type: 'boolean', description: '附两条编号发现或比较结论' },
    betweenFirst: { type: 'boolean' }, fullBorder: { type: 'boolean' }, striped: { type: 'boolean', description: '采用斑马纹表格' },
    original: { type: 'boolean', description: '错题教练仅在核算原题时传 true。只依据原题题干，不用旧作答或参考答案作运算数。' },
    previous: { type: 'boolean', description: '仅明确追问上一题时，沿用上一问的原始数据' },
  },
}
const switchFields = ['percent', 'table', 'formula', 'findings', 'betweenFirst', 'fullBorder', 'striped', 'previous', 'original']
const allowedMath = '0123456789.+-*/^%()[]√×÷−²³=<>!≤≥≠≈ '
const marker = '@calculate'
const protocol = [
  sideOperation + '例如求范围传 {"triangleSide":{"sides":[8,12]}}。已知 8、12，问第三边能否大于 15，计算参数为 {"triangleSide":{"sides":[8,12],"target":15}}，所有参数都放在 triangleSide 内。',
  operation,
  '四则示例 {"expressions":["(12+8)/5"],"unit":"元"}。比较大小用 {"compare":["2/3","5/8"]}。核对等式传原式。输出百分比传完整原式和 percent:true，题目中的乘数照写，不额外乘100。',
  '统计示例 {"series":[{"name":"某组","values":[2,4,5]}],"columns":["min","max","mean","median"],"places":2,"unit":"米","table":true,"title":"指定标题原文","findings":true,"formula":true}。',
  '按题面照抄每个组名与原始读数，columns 按顺序只选所求统计项 ' + metrics.join(',') + '。table 表格，title 只在用户指定二级标题时照抄原文，未指定就省略，findings 两条发现，formula 平均值公式，fullBorder 全边框，blanks 采用与 columns 相同的英文枚举，留空列仍须列入 columns。各开关只填布尔值，绝不写结论。沿用上一问的原数传 previous:true，引用错题原题传 original:true，不用学生旧答或参考答案代替题干。',
].join('\n')
const plain = protocol + '\n需要计算时整条回复只能是 @calculate 紧跟一个 JSON 计算参数对象，严禁 Markdown 围栏和任何正文。其他情况照常教学。'
const finalCheck = '\n【提交前核对】只要需要计算，回复的第一个字符必须是 @，严格使用 @calculate{...}。例如求单价乘数量只能回答 @calculate{"expressions":["2.5*8"],"unit":"元"}，比较两个分数只能回答 @calculate{"compare":["1/3","2/5"]}。不可先解答，不得省略工具。'
const calculationOnly = protocol + '\n只提交计算工具所需的参数。唯一顶层字段是 calculation，例如 {"calculation":{"expressions":["(18+4)/2"]}}。表达式须包含题目要求的完整运算，分数或括号内的式子可能只是操作数。百分数显示只传原式和 percent:true，不添加格式换算步骤。核验等式请照抄原式。核算原题时传 original:true，只用原题数据，不使用旧答案或参考答案。不要输出正文或自行推算的结果。'
const jsonGuidance = protocol + '\n' + [
  '先按学生最新一句选择回复方式，旧题和原答不能覆盖新问题。以下约定优先于自由对话的排版和讲解要求。',
  '要求值、比较、核对结果或整理数据时，只把完整运算交给计算工具。只输出 {"calculation":{计算参数}}，不输出 reply、解释、LaTeX 或结果。',
  '只有一个数也一样。例如翻倍输出 {"calculation":{"expressions":["8*2"]}}，取倒数输出 {"calculation":{"expressions":["1/5"]}}。只有明确引用时才使用原题数据。',
  '只有比较数值大小才提交 compare。问三段材料能否围成三角形，提交 {"calculation":{"triangleSide":{"sides":[8,12],"target":15}}} 这种结构，由工具判断，不能只算两段之和。',
  '无需运算，例如举例、只问概念或交流思路，才用 {"reply":"正文"}。',
].join('\n')

const targets = ['答案', '结果', '得数']
const working = ['解释', '过程', '步骤', '列式', '算式', '推导', '理由', '分析', '讲解']
const negatives = ['别', '不要', '不用', '无需', '不能', '不必', '不需要', '不想知道', '不公布', '不说', '不给']

// Only a complete expression can override the selected operation. If a
// substantive instruction surrounds the expression, it is an operand instead.
function standalone(source: string, start: number, end: number) {
  const trim = (text: string) => [...text].filter(c => c.trim() && !'。,.!?，！？;:：；“”"'.includes(c)).join('')
  let lead = trim(source.slice(0, start))
  for (const word of ['请', '帮我', '直接', '再']) if (lead.startsWith(word)) lead = lead.slice(word.length)
  // Ignore a pure presentation directive, never a further operation.
  // For instance, “的倒数” still changes the requested calculation.
  let tail = trim(source.slice(end))
  if (targets.some(term => tail.endsWith(term))) {
    const style = [...negatives, ...working, ...targets, '请', '直接', '告诉', '给', '我', '只要', '写', '说']
    if (!style.reduce((t, word) => t.replaceAll(word, ''), tail)) tail = ''
  }
  return (['', '问', '计算', '计算一下', '算', '算一算', '算一下', '求', '核对', '核算', '判断', '验证'].includes(lead)
    || lead.endsWith('说') || lead.endsWith('认为'))
    && ['', '=', '等于', '结果是多少', '是多少', '等于多少', '等于几', '得多少', '得几', '多少', '的值', '的和', '的结果', '的结果是多少',
      '对吗', '这话对吗', '成立吗', '是否正确'].includes(tail)
}

// A self-contained expression in the question is stronger evidence than a
// proposed transcription. Only consume a complete run of mathematical tokens.
function sourceCalculation(source: string, nums: Reading[]) {
  // Skip introductory Chinese prose before a parenthesized expression.
  // Never start part-way through an earlier arithmetic run.
  const first = nums.findIndex(n => !n.han)
  if (first > 0) {
    const prefix = source.slice(0, nums[first].start).trimEnd()
    const before = prefix.slice(0, -1).trimEnd()
    if ('(['.includes(prefix.at(-1)!) && before && !'+-*/×÷^√加减乘除以'.includes(before.at(-1)!)) nums = nums.slice(first)
  }
  if (!nums.length) return
  let start = nums[0].start, end = nums.at(-1)!.end
  while (start) {
    if ('(√[-+−负 '.includes(source[start - 1])) start--
    else if (source.slice(start - 4, start) === 'sqrt') start -= 4
    else if (source.slice(start - 2, start) === '根号') start -= 2
    else break
  }
  while (end < source.length && ')]%²³ '.includes(source[end])) end++
  // Never turn a partial function, power, or variable into a different
  // constant expression. Let the structured tool handle it instead.
  const prefix = source[start - 1] || ''
  if (prefix && ('^*/×÷'.includes(prefix) || prefix.toLowerCase() !== prefix.toUpperCase())) return
  const power = source.startsWith('的平方', end) ? '^2' : source.startsWith('的立方', end) ? '^3' : ''
  let input = source.slice(start, end)
  // A single spoken fraction is a value, not a request to turn it into
  // a decimal. The tool remains available if a conversion is requested.
  if (nums.length === 2 && source.slice(nums[0].end, nums[1].start).trim() === '分之'
    && !power && !input.includes('根号') && !input.includes('√') && !input.includes('sqrt')) return
  for (let i = nums.length - 1; i >= 0; i--) {
    const item = nums[i], before = nums[i - 1]
    if (before && source.slice(before.end, item.start).trim() === '分之') {
      // The denominator is spoken first. A sign belongs outside the whole
      // fraction, including a binary + or - attached to its denominator.
      const sign = '+-'.includes(before.literal[0]) ? before.literal[0] : ''
      const denominator = before.literal.slice(sign.length)
      input = input.slice(0, before.start - start) + sign + '(' + item.literal + '/' + denominator + ')' + input.slice(item.end - start)
      i--
    } else if (item.han) input = input.slice(0, item.start - start) + item.literal + input.slice(item.end - start)
  }
  const expression = input.trim().replaceAll('加上', '+').replaceAll('加', '+').replaceAll('减去', '-').replaceAll('减', '-')
    .replaceAll('乘以', '*').replaceAll('除以', '/').replaceAll('乘', '*').replaceAll('等于', '=')
    .replaceAll('负', '-').replaceAll('−', '-').replaceAll('sqrt', '√').replaceAll('根号', '√') + power
  if (nums.length < 2 && !power && !expression.includes('√')) return
  if (![...expression].some(c => '+-*/^%√×÷−²³=<>≤≥≠'.includes(c))) return
  if (expression.length > 256 || ![...expression].every(c => allowedMath.includes(c))) return
  const complete = standalone(source, start, end + (power ? 3 : 0))
  const checked = calculatePhotoExpression(expression)
  if (checked) return { expression, checked, complete }
  const parts = expression.replaceAll('÷', '/').split('/')
  if (parts.length === 2 && calculatePhotoExpression(parts[0]) && calculatePhotoExpression(parts[1])?.values[0] === '0') {
    return { expression, undefinedDivision: true, complete }
  }
}

function material(text: string, textbook = false) {
  const source = text.replaceAll('²', '^2').replaceAll('³', '^3').normalize('NFKC').trim()
  const { nums: mentions, reference, places, math, percentage } = calculationInput(source, textbook)
  // Preserve the tool set offered for an explanation. A numeral in a
  // compound word may not, however, supply an operand to a tool call.
  const nums = mentions.filter(n => !isProseOne(source, n))
  const rows = seriesIn(source, nums)
  const literals = new Set(nums.map(n => n.value.abs().toString()))
  for (const n of nums) {
    if (source[n.end] === '折') literals.add(n.value.div(10).toString())
    if (source[n.end] === '%') literals.add(n.value.div(100).toString())
  }
  // Rebind two simple fractions only when they account for both entire
  // expressions. In particular, never replace 1/2+1 by its 1/2 prefix.
  const fractions: string[] = []
  if (nums.length === 4) {
    for (const i of [0, 2]) {
      const n = nums[i], d = nums[i + 1]
      if (source.slice(n.end, d.start).trim() !== '/') break
      const part = sourceCalculation(source, [n, d])
      const written = n.literal + '/' + d.literal
      if (part?.expression.replaceAll(' ', '') !== written || !part.checked) break
      fractions.push(written)
    }
  }
  const expression = sourceCalculation(math, nums)
  return { source, math, rows, nums, mentionsNumber: mentions.length > 0, literals, fractions, reference, places, percentage, arithmetic: expression, direct: expression?.complete ? expression : undefined }
}

// The exact tool returns bounded rational values or signed roots of
// rationals. Keep guard digits local to the final display conversion.
const DisplayDecimal = Prisma.Decimal.clone({ precision: 220 })
function decimal(value: string) {
  const radical = value.startsWith('√(') || value.startsWith('-√(')
  const [n, d] = (radical ? value.slice(value.indexOf('(') + 1, -1) : value).split('/')
  let number = new DisplayDecimal(n)
  if (d) number = number.div(d)
  if (!radical) return number
  const root = number.sqrt()
  return value.startsWith('-') ? root.negated() : root
}

// A chain such as 1 < 2x + 3 < 7 has one constraint per adjacent pair.
// Each boundary belongs to its own constraint, including reversed notation.
function inequalities(expression: string) {
  const pairs: { left: string; op: string; right: string }[] = []
  let left = '', op = '', start = 0
  for (let i = 0; i <= expression.length; i++) {
    if (i < expression.length && !'<>≤≥'.includes(expression[i])) continue
    const right = expression.slice(start, i)
    if (op) pairs.push({ left, op, right })
    left = right
    op = expression[i]
    start = i + 1
  }
  return pairs
}

// Split sums of constants and first-degree terms only. Coefficients,
// transposition and division all use the same exact calculator as arithmetic.
function solveLinearBounds(expression: string, brief: boolean) {
  const pairs = inequalities(expression)
  if (!pairs.length || pairs.length > 2 || expression.length > 256) return
  const letters = new Set([...expression].filter(c => c.toLowerCase() !== c.toUpperCase()))
  if (letters.size !== 1) return
  const [x] = letters
  function terms(input: string) {
    let start = 0, coefficients = '', constants = ''
    for (let i = 1; i <= input.length; i++) {
      if (i < input.length && !'+-'.includes(input[i])) continue
      const part = input.slice(start, i), variable = part.endsWith(x)
      const sign = '+-'.includes(part[0]) ? part[0] : '+'
      let digits = part.slice('+-'.includes(part[0]) ? 1 : 0, variable ? -1 : undefined)
      if (variable && !digits) digits = '1'
      if (!digits || [...digits].some(c => !'0123456789.'.includes(c))) return
      if (variable) coefficients += sign + digits
      else constants += sign + digits
      start = i
    }
    return input ? { a: coefficients || '0', b: constants || '0' } : undefined
  }
  const value = (s: string) => calculatePhotoExpression(s)?.values[0]
  const flip = (op: string) => '><≥≤'['<>≤≥'.indexOf(op)]
  const steps: string[] = []
  let lower = '', upper = '', last = ''
  for (const { left, right, op } of pairs) {
    const lhs = terms(left), rhs = terms(right)
    if (!lhs || !rhs) return
    const a = value('(' + lhs.a + ')-(' + rhs.a + ')')
    const b = value('(' + rhs.b + ')-(' + lhs.b + ')')
    if (!a || a === '0' || !b) return
    const limit = value('(' + b + ')/(' + a + ')')
    if (!limit) return
    const negative = a.startsWith('-')
    const sign = negative ? flip(op) : op
    const coefficient = a === '1' ? '' : a === '-1' ? '-' : a
    const moved = coefficient + x + op + b
    last = x + sign + limit
    if ('>≥'.includes(sign)) lower = limit + flip(sign)
    else upper = sign + limit
    const divide = negative ? '，两边同除以负数 $' + a + '$，不等号反向' : '，两边同除以 $' + a + '$，不等号方向不变'
    steps.push('$' + left + op + right + '$ 移项合并得 $' + moved + '$' + (a === '1' ? '' : divide + '，得到 $' + last + '$') + '。')
  }
  if (pairs.length === 2 && (!lower || !upper || !calculatePhotoExpression(lower.slice(0, -1) + '<' + upper.slice(1))?.valid)) return
  const solution = pairs.length === 2 ? lower + x + upper : last
  return (brief ? '' : steps.join('\n\n') + '\n\n') + '**解集**　$' + solution + '$'
}

function sideMeasurements(data: ReturnType<typeof material>) {
  // Counts, ordinals and the name of a shape describe the problem.
  // The remaining measurements keep their written order in either script.
  return data.nums.filter(n => {
    const suffix = data.source.slice(n.end).trimStart()
    return !['边', '角形', '条', '根', '段', '个', '道题'].some(word => suffix.startsWith(word))
  })
}

// The model selects the question being asked, never the bounds or verdict.
function triangleSide(data: ReturnType<typeof material>, request: unknown, unit: unknown = '') {
  if (!request || typeof request !== 'object' || Object.keys(request).some(k => k !== 'sides' && k !== 'target')) return
  const { sides, target } = request as Record<string, unknown>
  if (!Array.isArray(sides) || sides.length !== 2) return
  const lengths = sideMeasurements(data)
  const supplied = target === undefined ? sides : [...sides, target]
  if (lengths.length < supplied.length || lengths.length > 3
    || supplied.some((n, i) => typeof n !== 'number' || !lengths[i].value.eq(n))
    || !inputLabel(unit, data.source, 8)
    || lengths.some(n => !n.value.isPositive() || n.value.isZero() || n.value.gte(1e10) || n.value.dp() > 8)) return
  const label = readingUnit(data.source, lengths.map(n => [n]), unit)
  if (label === undefined) return
  const [a, b, limit] = lengths.map(n => n.value)
  const low = calculatePhotoExpression(Prisma.Decimal.max(a, b) + '-' + Prisma.Decimal.min(a, b))
  const high = calculatePhotoExpression(a + '+' + b)
  if (!low || !high) return
  const lower = low.values[0], upper = high.values[0]
  const form = inequalities(symbolicRelation(data.source) ?? '')
  const middle = form.length === 2 ? form[0].right : ''
  const side = middle.length === 1 && middle.toLowerCase() !== middle.toUpperCase() ? middle : '第三边'
  const interval = (side === '第三边' ? '' : '设第三边为 ' + side + '。') + '三角形的第三边要大于另外两边之差的绝对值，小于它们的和。'
    + '\n\n|' + a + ' − ' + b + '| = ' + lower + '，' + a + ' + ' + b + ' = ' + upper + '。'
    + '\n\n所以 **' + lower + ' < ' + side + ' < ' + upper + '**' + (label ? '（' + label + '）' : '') + '。'
  if (!limit) return interval
  // State the entire feasible relation, independent of how the model
  // interpreted the learner's comparison or phrased the yes/no question.
  const straight = limit.eq(lower) || limit.eq(upper)
  const conclusion = limit.gte(upper) ? '第三边一定小于 ' + limit + '，不可以等于或大于 ' + limit
    : limit.lte(lower) ? '第三边一定大于 ' + limit + '，不可以等于或小于 ' + limit
    : '第三边可以取 ' + limit + '，在允许范围内也可以比它大或小'
  return '**' + conclusion + '。**' + interval
    + (straight ? '取 ' + limit + ' 时三个顶点共线，不能围成三角形。' : '')
}

function arithmetic(data: ReturnType<typeof material>, plan: Record<string, unknown>) {
  const { compare, places, percent, unit = '' } = plan
  if (compare && (!Array.isArray(compare) || compare.length !== 2 || compare.some(value => typeof value !== 'string'
    || [...value].some(char => '=<>≤≥≠≈'.includes(char))))) return
  const supplied = data.direct?.checked
  // Bind both halves of a written fraction. Checking only that individual
  // digits occur in the question would silently allow dropping a denominator.
  const comparison = supplied?.operators.length ? undefined
    : compare && data.fractions.length === 2 ? data.fractions : compare
  const proposed = supplied && data.direct ? [data.direct.expression]
    : Array.isArray(comparison) ? [comparison.join('=')] : plan.expressions
  const ratio = percent || unit === '%'
  if (!Array.isArray(proposed) || !proposed.length || proposed.length > 12
    || (unit !== '%' && !inputLabel(unit, data.source, 8)) || !data.nums.length) return
  const conversion = supplied || comparison || ratio ? undefined : unitConversion(data.source, data.nums, unit)
  if (conversion === false) return
  if (conversion) {
    const last = proposed.at(-1)
    if (typeof last !== 'string' || last.length > 256 || ![...last].every(c => allowedMath.includes(c))
      || !calculatePhotoExpression('(' + last + ')=(' + conversion.expression + ')')?.valid) return
  }
  let expressions = conversion ? [conversion.expression] : proposed
  if (ratio && !supplied) {
    // Some providers send both the ratio and its display conversion. Use
    // original operands, never a textual suffix, to identify the ratio.
    const hundreds = data.nums.filter(n => n.value.abs().eq(100)).length
    const raw: string[] = [], extras: string[] = []
    for (const expr of expressions) {
      if (typeof expr !== 'string' || expr.length > 256 || ![...expr].every(c => allowedMath.includes(c))) return
      const count = readings(expr, false).filter(n => n.value.abs().eq(100)).length
      if (count > hundreds) extras.push(expr)
      else raw.push(expr)
    }
    if (extras.length) {
      if (!raw.length && data.nums.length === 1) raw.push(data.nums[0].literal)
      if (!raw.length && data.percentage) {
        // A provider may return just the display conversion. Rebuild
        // the base only from a complete operation in the input, then
        // verify the proposed conversion against it with exact arithmetic.
        const base = data.arithmetic?.checked && !data.arithmetic.checked.operators.length
          ? data.arithmetic.expression : scaledValue(data.source, data.nums)
        if (base) raw.push(base)
      }
      if (extras.some(expr => !raw.some(value =>
        calculatePhotoExpression('(' + expr + ')=(' + value + ')*100')?.valid
        || calculatePhotoExpression('(' + expr + ')*100=(' + value + ')')?.valid))) return
      expressions = raw
    }
  }
  const lines: string[] = []
  for (const [index, raw] of expressions.entries()) {
    if (typeof raw !== 'string' || raw.length > 256) return
    const expression = raw.replaceAll('sqrt', '√').trim()
    if (![...expression].every(c => allowedMath.includes(c))) return
    const operands = readings(expression, false)
    // Do not accept a free-standing proposed answer or model-invented inputs.
    const anchored = operands.filter(n => data.literals.has(n.value.abs().toString()))
    // Converting one given value to a percentage is itself an operation.
    const formatOnly = ratio && data.nums.length === 1 && expression === operands[0]?.literal
      && data.nums[0].value.eq(operands[0].value)
    if (!conversion && (!anchored.length || operands.some(n => !data.literals.has(n.value.abs().toString())
      && ![0, 1, 2, 3, 10, 60, 100, 1000, 3600].includes(n.value.abs().toNumber())))) return
    // Arithmetic constants are not purchase quantities. With only a
    // unit price, bind any price change and currency conversion together.
    const rate = data.nums.length === 1 && rateAt(data.source, data.nums[0])
    let priceUnit = ''
    if (rate && rate.unit === '元' && !data.arithmetic) {
      const requested = requestedUnit(data.source, ['元', '角', '分'])
      if (ratio || comparison || expressions.length !== 1 || requested && unit && unit !== requested) return
      priceUnit = requested || unit || '元'
      if (!['元', '角', '分'].includes(priceUnit)) return
      const change = ['翻倍', '加倍'].some(word => data.source.includes(word)) ? '*2'
        : ['减半', '折半', '对折'].some(word => data.source.includes(word)) ? '/2' : ''
      const scale = priceUnit === '角' ? '*10' : priceUnit === '分' ? '*100' : ''
      if (!change && !scale) return missingQuantity
      const expected = data.nums[0].literal + change + scale
      if (!calculatePhotoExpression('(' + expression + ')=' + expected)?.valid) return
    }
    if (!conversion && !formatOnly && ![...expression].some(c => '+-*/^%√×÷−²³=<>≤≥≠'.includes(c))) return
    const result = supplied ?? calculatePhotoExpression(expression)
    if (!result) return
    let display = expression.replaceAll('*', '×').replaceAll('/', '÷')
    const label = conversion?.unit || priceUnit || unit || (!ratio && !result.operators.length && index === expressions.length - 1 ? requestedUnit(data.source) : '')
    const suffix = label && label !== '%' ? ' ' + label : ''
    if (result.operators.length) {
      if (result.operators.length !== 1 || ratio) return
      const [a, b] = result.values
      const less = calculatePhotoExpression('(' + a + ')<(' + b + ')')
      if (!less) return
      const relation = less.valid ? '<' : a === b ? '=' : '>'
      const sides = Array.isArray(comparison) ? comparison : [a, b]
      const split = Array.from(display).findIndex(c => '=<>!≤≥≠≈'.includes(c))
      const left = display.slice(0, split).trim()
      if (supplied && left !== a) lines.push(left + ' = **' + a + '**')
      if (Array.isArray(comparison)) {
        for (const [i, side] of comparison.entries()) {
          if (side !== result.values[i]) lines.push(side.replaceAll('*', '×') + ' = **' + result.values[i] + '**')
        }
      }
      lines.push('核算得 **' + sides.join(' ' + relation + ' ').replaceAll('*', '×') + '**' + suffix
        + (comparison ? '。' : '，原式' + (result.valid ? '成立' : '不成立') + '。'))
    } else {
      const value = result.values[0]
      let printed = value, sign = ' = '
      if (places !== undefined || ratio) {
        const num = decimal(value).times(ratio ? 100 : 1)
        const p = typeof places === 'number' ? places : Math.min(8, num.dp())
        printed = num.toFixed(p, Prisma.Decimal.ROUND_HALF_UP)
        if (!num.eq(printed)) sign = ' ≈ '
        if (ratio) printed += '%'
      }
      lines.push(display + sign + '**' + printed + '**' + suffix)
    }
  }
  return lines.join('\n\n')
}

// Display-only TeX commands must not hide an equality or its proposed
// solution. Preserve all mathematical groups (including nested fractions).
function stripMathStyling(text: string) {
  const styles = ['\\boxed', '\\mathbf', '\\mathrm', '\\mathsf', '\\boldsymbol', '\\textbf']
  const groups: boolean[] = []
  let plain = ''
  for (const c of text) {
    if (c === '{') {
      const head = plain.trimEnd()
      const style = styles.find(name => head.endsWith(name))
      groups.push(!!style)
      if (style) { plain = head.slice(0, -style.length); continue }
    } else if (c === '}' && groups.pop()) continue
    plain += c
  }
  return plain
}

// Extract coefficients only if the entire side is a sum of first-degree
// terms in the same variable. Never discard a constant or another power.
function linearCoefficients(side: string, variable: string) {
  const parts = side.replaceAll(' ', '').replaceAll('−', '-').split(variable)
  if (parts.pop() !== '' || !parts.length) return
  const terms: string[] = []
  for (const part of parts) {
    const sign = part[0] === '-' || part[0] === '+' ? part[0] : ''
    if (terms.length && !sign) return
    let magnitude = part.slice(sign.length)
    if (magnitude) {
      const product = ['\\times', '\\cdot', '×', '·', '*'].find(op => magnitude.endsWith(op))
      if (product) magnitude = magnitude.slice(0, -product.length)
      if (!magnitude || ![...magnitude].every(c => '0123456789.'.includes(c))) return
    }
    terms.push(sign + (magnitude || '1'))
  }
  return terms
}

// Parentheses enclosing a whole relation or a prose aside do not
// belong to either operand. Keep the balanced groups inside each term.
function relationTerm(term: string) {
  let depth = 0
  for (const c of term) depth += c === '(' ? 1 : c === ')' ? -1 : 0
  while (depth > 0 && term.startsWith('(')) { term = term.slice(1).trimStart(); depth-- }
  while (depth < 0 && term.endsWith(')')) { term = term.slice(0, -1).trimEnd(); depth++ }
  return term
}

// In an explanation the algebra may stay symbolic. Check each complete
// numeric link, including the last two sides of x = 3 + 4 = 7. Never
// evaluate a substring of a term containing a variable, such as 2x + 3.
function verifiedNumericWork(text: string, equation: string) {
  const variables = new Set([...equation].filter(c => c.toUpperCase() !== c.toLowerCase()))
  const singleSide = variables.size === 1 && equation.split('=').some(s => ![...s].some(c => variables.has(c)))
  // Check an explicitly stated solution by substitution, without asking
  // the numerical engine to solve for an unknown or to prove an identity.
  const substitution = (variable: string, value: string, relation = equation) => {
    const typed = [...relation].map((c, i) => {
      if (c !== variable && c !== '(') return c
      const before = relation[i - 1]
      const multiply = before && ('0123456789)'.includes(before) || before === variable) ? '*' : ''
      return multiply + (c === variable ? '(' + value + ')' : c)
    }).join('')
    return calculatePhotoExpression(typed)?.valid
  }
  // A numerical expansion can be embedded entirely in a line containing
  // a variable. Cross-check its steps at fixed inputs with the same exact
  // calculator. This is a check for counterexamples, not symbolic proof.
  const compact = (s: string) => s.replaceAll(' ', '').replaceAll('−', '-')
    .replaceAll('^{2}', '^2').replaceAll('^{3}', '^3')
  const samples = ['0', '1', '-1', '2']
  const [unknown] = variables
  const expansions = variables.size === 1 && !singleSide && !inequalities(equation).length
    && samples.every(v => substitution(unknown, v) === true) ? new Map<string, Set<string>>() : undefined
  const relations = '=<>≤≥≠≈'
  const operators = relations + '+-*/×÷−^·⋅∙'
  // Typography may separate two equations, but an operator still joins
  // its operands. Keep parenthetical prose outside the preceding formula.
  const mathSpace = (token: string, at: number, line: string) => {
    const left = line.slice(0, at).trimEnd().at(-1)
    const right = line.slice(at + token.length).trimStart()[0]
    // A complete TeX run in a parenthetical aside starts a new claim.
    // The number immediately before the aside is not its coefficient.
    if (token === '$' && (left === '(' || right === ')')) return '\n'
    return left && (operators + '([{').includes(left) || right && (operators + ')]}').includes(right) ? ' ' : '\n'
  }
  const lines = stripMathStyling(text).replaceAll('²', '^2').replaceAll('³', '^3').normalize('NFKC')
    .replaceAll('**', '').replaceAll('\\(', '$').replaceAll('\\)', '$')
    .replaceAll('\\times', '×').replaceAll('\\cdot', '×').replaceAll('\\div', '÷')
    .replaceAll('\\[', () => '$$').replaceAll('\\]', () => '$$').replaceAll('&', ' ')
    .replaceAll('\\left', '').replaceAll('\\right', '').replaceAll('\\leq', '≤').replaceAll('\\geq', '≥')
    .replaceAll('\\le ', '≤').replaceAll('\\ge ', '≥')
    .replaceAll('\\approx', '≈').replaceAll('<=', '≤').replaceAll('>=', '≥').replaceAll('!=', '≠')
    .replaceAll('\\qquad', mathSpace).replaceAll('\\quad', mathSpace)
    .replaceAll('\\,', ' ').replaceAll('\\;', ' ').replaceAll('\\!', ' ').replaceAll('\\:', ' ')
    .replaceAll('\\begin{aligned}', '\n').replaceAll('\\end{aligned}', '\n').replaceAll('\\\\', '\n').split('\n')
  // A list bullet belongs to Markdown, whereas the sign inside a display
  // belongs to the number. Line wrapping around an operator is whitespace.
  let source = '', display = false
  for (const raw of lines) {
    let line = raw.trim()
    if (!display) {
      const marker = line.split(' ', 1)[0]
      if (['-', '+', '*'].includes(marker) || (marker.length > 1 && '.)'.includes(marker.at(-1)!)
        && [...marker.slice(0, -1)].every(c => c >= '0' && c <= '9'))) line = line.slice(marker.length).trimStart()
    }
    if (line.split('$$').length % 2 === 0) display = !display
    line = line.replaceAll('$$', '$').replaceAll('$', mathSpace).trim()
    if (!line) continue
    const wrap = operators.includes(source.at(-1)!) || relations.includes(line[0])
    source += (wrap ? ' ' : '\n') + line
  }
  const scalar = (term: string) => {
    let command = false, number = false
    for (const c of term) {
      if (c.toLowerCase() !== c.toUpperCase()) {
        if (!command) return false
      } else {
        command = c === '\\'
        if (c >= '0' && c <= '9') number = true
      }
    }
    return number
  }
  let left = '', op = '', term = ''
  for (const c of source + '\n') {
    const relation = relations.includes(c)
    if (!relation && (allowedMath.includes(c) || '{}\\·⋅∙'.includes(c) || c.toLowerCase() !== c.toUpperCase())) {
      term += c
      continue
    }
    term = relationTerm(term.trim())
    if (term.endsWith('.')) term = term.slice(0, -1)
    if (op && scalar(left) && scalar(term) && !calculatePhotoExpression(left + op + term)?.valid) return false
    if (op === '=' && variables.size === 1) {
      const [variable] = variables
      // A bare variable can introduce a different equation or assignment.
      // Connect only transformations of expressions in the same unknown.
      if (expansions) {
        const lhs = compact(left), rhs = compact(term)
        if (lhs !== variable && rhs !== variable && lhs.includes(variable) && rhs.includes(variable)) {
          for (const [from, to] of [[lhs, rhs], [rhs, lhs]]) {
            if (!expansions.has(from)) expansions.set(from, new Set())
            expansions.get(from)!.add(to)
          }
        }
      }
      const a = linearCoefficients(left, variable), b = linearCoefficients(term, variable)
      // A given equation may hold only at its solution. Check an actual
      // combination of like terms, not a restatement of the original problem.
      if (a && b && (a.length > 1) !== (b.length > 1)
        && ![left + '=' + term, term + '=' + left].some(s => s.replaceAll(' ', '') === equation)
        && !calculatePhotoExpression(a.join('') + '=' + b.join(''))?.valid) return false
    }
    if (op === '=' && singleSide) {
      if (variables.has(left) && scalar(term) && !substitution(left, term)) return false
      if (variables.has(term) && scalar(left) && !substitution(term, left)) return false
    }
    left = relation ? term : ''
    op = relation ? c : ''
    term = ''
  }
  if (expansions) {
    // Either end of a chain can be the original expression. Visit each
    // newly verified step as well, even if it appeared earlier in the text.
    const linked = new Set(compact(equation).split('='))
    for (const from of linked) {
      for (const to of expansions.get(from) ?? []) {
        if (linked.has(to)) continue
        const results = samples.map(v => substitution(unknown, v, from + '=' + to))
        if (results.includes(false)) return false
        if (results.every(ok => ok === true)) linked.add(to)
      }
    }
  }
  return true
}

// This is a disclosure constraint, separate from recognizing arithmetic.
// Even a well-formed calculation must not fill in a learner's exercise.
function answerPolicy(question: string) {
  const compact = [...question].filter(c => c.trim()).join('')
  const blank = blankWords.some(word => compact.includes(word))
  // Negating an explanation or the working does not hide the answer.
  // Keep each negation with its own object, including fronted objects.
  const clauses = [...question].map(c => '。；;，,！？!?\n'.includes(c) ? '\n' : c.trim()).join('').split('\n')
  const hidden = clauses.some(clause => {
    for (const negation of negatives) {
      for (let i = clause.indexOf(negation); i !== -1; i = clause.indexOf(negation, i + negation.length)) {
        const after = clause.slice(i + negation.length)
        if (after.startsWith('只')) continue
        const before = clause.slice(0, i)
        const offset = Math.min(...targets.map(word => after.indexOf(word)).filter(at => at >= 0))
        const object = after.slice(0, offset)
        if (Number.isFinite(offset)) {
          // “不要过程和答案” suppresses both. A new request in the
          // same clause (“不用解释直接说得数”) has its own object.
          const last = Math.max(...working.map(word => object.lastIndexOf(word)))
          if (last >= 0 && ['只要', '直接', '只给', '就给', '告诉', '说出', '报出'].some(word => object.includes(word, last))) continue
          return true
        }
        if (targets.some(word => ['', '先', '暂时', '也', '都', '也先'].some(adverb => before.endsWith(word + adverb)))) return true
      }
    }
    return false
  }) || ['让我自己算', '先让我算', '我想自己算', '只列式', '只讲方法', '只给提示', '只要提示', '只提示'].some(word => compact.includes(word))
  return blank ? 'blank' : hidden ? 'hint' : 'answer'
}

// The two transports share one tool. Provider arguments describe operations,
// not text to show. The tool owns the final answer, including all comparisons.
export function coachCalculator(question: string, previous?: string, cited = false,
  original?: { title?: string; studentOriginalAnswer?: string | null }) {
  const current = material(question, cited)
  const policy = answerPolicy(question)
  const worksheet = policy === 'blank' && current.rows.length > 0
  const hidden = policy !== 'answer' && !worksheet
  const blankExpression = policy === 'blank' && !worksheet
    ? current.arithmetic ?? sourceCalculation(current.source, current.nums.filter(n => !n.han)) : undefined
  const hiddenReply = blankExpression?.checked && !blankExpression.checked.operators.length
    ? '**练习**\n\n' + blankExpression.expression + ' = ____'
    : current.arithmetic?.expression.includes('+')
      ? '在数轴上找到第一个数。看到加号，接下来应该朝哪个方向走？'
      : '先看看题目给出了哪些数，你觉得第一步该做什么运算？'
  const undefinedDivision = '除数不能为 0，所以这个除法没有定义。'
  // A numeral in an ordinal, a count word or a page reference alone
  // is not evidence of a calculation. The tool is offered for prose too.
  const digits = current.nums.filter(n => !n.han).length
  const numeric = digits > 0 || new Set(current.nums.filter(n => n.value.abs().gt(2)).map(n => n.value.toString())).size > 1
  const fragment = !current.direct && !current.rows.length ? symbolicRelation(current.source) : undefined
  // A requested output form or constraint can be just one part of a word
  // problem. Keep all quantities available to the tool in that case.
  const equation = fragment && readings(fragment, false).length >= digits
    && !(current.source.includes('边') && sideMeasurements(current).some(n => n.han))
    ? fragment : undefined
  const symbolic = !!equation
  const linear = !hidden && equation ? solveLinearBounds(equation, ['只要', '只给', '不用解释', '不要过程'].some(t => question.includes(t))) : undefined
  const contextOnly = symbolic || (!current.direct && !current.rows.length && current.reference && !current.nums.length)
  // A number in a new problem is an operand, even if it happens to be the
  // learner's previous answer. Only a reference can bind it to the old work.
  const referred = ['原题', '原答', '我的答案', '这道题', '这题', '上题', '上一题', '刚才', '前面', '上面的'].some(ref => question.includes(ref))
  const submitted = original?.studentOriginalAnswer?.normalize('NFKC').trim()
  const referencesAnswer = current.nums.length === 1 && current.nums[0].literal === submitted
    && ['原答', '我的答案', '我写', '我填', '我选', '我答', '我的作答'].some(ref => question.includes(ref))
  // A count can qualify the previous groups or the act of reviewing.
  // Its magnitude cannot decide whether the learner supplied a new operand.
  const counter = current.nums.length === 1 && ['遍', '组', '道'].includes(current.source[current.nums[0].end])
  const noNewOperands = !current.nums.length || (referred && counter)
  const mayRefer = !contextOnly && !current.direct && !current.rows.length
  // Even one new quantity written in words belongs to this turn. It cannot
  // unlock the old operands through a model-supplied previous flag.
  const prior = mayRefer && previous && !numeric && noNewOperands ? material(previous, cited) : undefined
  const problem = mayRefer && original?.title && (noNewOperands || referencesAnswer) ? material(original.title) : undefined
  const reviewOriginal = !!problem?.direct && (referencesAnswer || referred)
  const formatPrior = !!prior && current.places !== undefined && current.nums.length === 0
  const reviewPrior = (!!prior?.rows.length && referred && noNewOperands) || (formatPrior && !!prior?.direct)
  // Precision is a display property of the entire previous value. Only
  // mathematical operators can change it, never filler words or punctuation.
  const scalar = prior?.direct?.checked && !prior.direct.checked.operators.length ? prior.direct : undefined
  const inverse = scalar && noNewOperands && current.math.includes('倒数')
  const opposite = scalar && noNewOperands && current.math.includes('相反数')
  const formatOnly = formatPrior && scalar && !inverse && !opposite
    && !['平方', '立方', '根号', '开方', '√', '^', '绝对值', '百分', '翻倍', '减半'].some(op => current.math.includes(op))
  const priorExpression = formatOnly ? scalar.expression : undefined
  const grouped = current.rows.length > 1 || reviewPrior && prior!.rows.length > 1
  const properties: Record<string, unknown> = { ...schema.properties }
  if (!problem) delete properties.original
  if (!prior) delete properties.previous
  const parameters = { ...schema, properties }
  const groups = grouped ? '题面有多组原始读数。求统计量或整理表格时必须用 series 和 columns，不能只传各组的求和或除法算式。严格照抄数列，按题意设置标题、精度、单位、表格、发现、公式和留空列。' : ''
  const originalResult = () => {
    if (!problem?.direct?.checked) return unavailable
    const answer = arithmetic(problem, { expressions: [problem.direct.expression] })
    if (!answer) return unavailable
    // An old learner answer can be compared only after the original operation
    // was evaluated. It is never used to reconstruct an operand or a grade.
    const priorAnswer = submitted
    if (!priorAnswer || priorAnswer.length > 64 || ![...priorAnswer].every(c => '0123456789.+-/ '.includes(c))
      || problem.direct.checked.operators.length) return answer
    const comparison = calculatePhotoExpression('(' + problem.direct.expression + ')=(' + priorAnswer + ')')
    return comparison ? answer + '\n\n原答 ' + priorAnswer + ' 与核算结果' + (comparison.valid ? '一致。' : '不一致。') : answer
  }
  const [denominator, numerator] = current.nums
  const fraction = current.nums.length === 2 && !current.direct
    && current.source.slice(denominator.end, numerator.start).trim() === '分之'
    && denominator.value.isInteger() && numerator.value.isInteger() && numerator.value.gte(0) && numerator.value.lt(denominator.value)
  const literalFraction = fraction && (standalone(current.source, denominator.start, numerator.end)
    || ['是什么意思', '表示什么', '怎么理解'].some(phrase => current.source.includes(phrase)))
  const meaning = fraction ? '把一个整体平均分成 **' + denominator.literal + ' 份**，取其中的 **' + numerator.literal
    + ' 份**，就是 ' + numerator.literal + '/' + denominator.literal + '。' : ''
  const render = (raw: string) => {
    try {
      if (hidden) return hiddenReply
      if (linear) return linear
      if (current.direct?.undefinedDivision) return undefinedDivision
      if (raw.length > 8192) return unavailable
      const plan = JSON.parse(raw)
      if (!plan || typeof plan !== 'object' || Array.isArray(plan)
        || (worksheet && !plan.series)
        || Object.keys(plan).some(key => !Object.prototype.hasOwnProperty.call(schema.properties, key))
        || switchFields.some(key => plan[key] !== undefined && typeof plan[key] !== 'boolean')
        || (plan.places !== undefined && (!Number.isInteger(plan.places) || plan.places < 0 || plan.places > 8))
        || (plan.original && (!problem || plan.previous)) || (plan.previous && !prior)) return unavailable
      if (current.places !== undefined) {
        if (!Number.isInteger(current.places) || current.places < 0 || current.places > 8) return unavailable
        plan.places = current.places
      }
      // One relation can be described by both an expression and a comparison.
      // Ignore redundant proposals when the original statement binds both sides.
      if (!plan.previous && !plan.series && (Array.isArray(plan.expressions) || Array.isArray(plan.compare))) {
        if (problem?.direct?.checked) return originalResult()
        if (current.direct?.checked?.operators.length) {
          return arithmetic(current, { expressions: [current.direct.expression] }) || unavailable
        }
      }
      // Some providers include intermediate work with a comparison. Accept
      // it only when it actually supplies a side, and verify every step.
      const combined = Array.isArray(plan.expressions) && Array.isArray(plan.compare)
        && plan.expressions.some((step: unknown) => plan.compare.includes(step))
      if ([plan.series, plan.expressions, plan.compare, plan.triangleSide].filter(value => value !== undefined).length !== (combined ? 2 : 1)) return unavailable
      if (plan.unit === '无单位' || plan.unit === '无') plan.unit = ''
      // A follow-up can omit the source flag. Only the immediately preceding
      // learner input can supply operands, and all arguments are rebound below.
      const usePrior = plan.previous || formatPrior || (!problem && noNewOperands && (prior?.rows.length || referred)) ? prior : undefined
      const data = plan.original ? problem! : usePrior ?? problem ?? current
      if (plan.triangleSide !== undefined) return triangleSide(data, plan.triangleSide, plan.unit) || unavailable
      if (data === prior && plan.places === undefined && data.rows.length && !plan.percent) {
        plan.places = Math.max(...data.rows.flat().map(n => n.literal.split('.')[1]?.length || 0))
      }
      if (data === prior && priorExpression) {
        return arithmetic(data, { expressions: [priorExpression], places: current.places }) || unavailable
      }
      // A reciprocal must multiply the complete previous value to one.
      // An additive inverse must sum with it to zero. Check exact values
      // before rounding, allowing equivalent plans such as 9/13 or 1/(13/9).
      if (data === prior && scalar && (inverse || opposite)) {
        const [expr] = Array.isArray(plan.expressions) ? plan.expressions : []
        if (inverse && opposite || typeof expr !== 'string' || expr.length > 256 || plan.expressions.length !== 1
          || plan.compare || plan.percent || plan.unit) return unavailable
        const next = calculatePhotoExpression(expr.replaceAll('sqrt', '√'))
        if (!next || next.operators.length) return unavailable
        const pair = '(' + scalar.expression + ')' + (inverse ? '*' : '+') + '(' + next.values[0] + ')'
        if (!calculatePhotoExpression(pair + (inverse ? '=1' : '=0'))?.valid) return unavailable
      }
      const input = data === prior && scalar
        ? { ...data, direct: undefined, literals: new Set([...data.literals, scalar.checked.values[0]]) } : data
      const answer = plan.series
        ? calculateStatistics(data.source, data.rows, plan)
        : arithmetic(input, plan)
      if (!answer) return unavailable
      const work = combined ? arithmetic(input, { ...plan, compare: undefined }) : ''
      if (work === undefined) return unavailable
      const result = work ? [...new Set((work + '\n\n' + answer).split('\n\n'))].join('\n\n') : answer
      const response = meaning && data === current ? meaning + '\n\n' + result : result
      return response.length <= 6000 ? response : unavailable
    } catch {
      return unavailable
    }
  }
  // The owner validates page numbers separately. They are not computed results.
  const currentOperation = !contextOnly && (!!current.arithmetic || !!blankExpression || !!current.rows.length
    || current.fractions.length === 2)
  const terminal = currentOperation || reviewPrior || reviewOriginal
  const required = !hidden && !contextOnly && (terminal || (!cited && numeric))
  // A guide about an existing exercise can also be a question or a hint.
  // Verify its numbers without forcing a tool choice solely because the old exercise had numbers.
  const historical = !!problem?.direct || !!problem?.rows.length || !!prior?.rows.length || !!prior?.direct
  // Even a single count can be an operand of an operation expressed in words.
  const single = current.nums.length === 1 ? current.nums[0] : undefined
  const quantities = current.nums.length > 0
  const asksForAmount = requestedUnit(current.source) !== undefined
  // Counts specifying how many examples to give and numerals in shape
  // names are part of a lesson, not measurements supplied for arithmetic.
  const examples = single && current.source.slice(0, single.start).includes('举')
    && ['个', '种', '条', '例'].includes(current.source[single.end])
  const shape = (s: string) => s.startsWith('边形') || s.startsWith('角形')
  const geometry = current.nums.some(n => n.han && shape(current.source.slice(n.end)))
    && current.nums.every(n => n.han && (shape(current.source.slice(n.end)) || current.source.startsWith('个角', n.end)))
  const narrative = !asksForAmount && !currentOperation && (!quantities || examples || geometry)
  // Exempt only the label describing the variables, never the same value
  // repeated as an answer, price or percentage elsewhere on the chart.
  const variables = single && ['个量', '个变量'].some(unit => current.source.startsWith(unit, single.end)) ? single : undefined
  const hold = symbolic || (!contextOnly && (required || hidden || historical || quantities))
  const canCalculate = !contextOnly && !hidden && (hold || current.mentionsNumber || !!prior?.nums.length || !!problem?.nums.length)
  const checkText = (text: string) => {
    // Some text-only models prepend a heading. Never forward that prefix.
    const index = text.indexOf(marker)
    if (index >= 0) return render(text.slice(index + marker.length))
    if (!text.trim()) return text
    // The student may ask for a worked example without giving any data.
    // Verify every numeric equality the coach introduces in the lesson.
    if (!hold) return verifiedNumericWork(text, '') ? text : unavailable
    if (hidden) {
      if (policy === 'blank' || readings(text).some(n => (!n.han || n.value.abs().gt(1))
        && !current.literals.has(n.value.abs().toString())) || [...text].some(c => '=＝<>≤≥≈'.includes(c))) return hiddenReply
      return text
    }
    if (linear) return linear
    if (symbolic) return verifiedNumericWork(text, equation) ? text : unavailable
    if (current.direct?.undefinedDivision) return undefinedDivision
    if (priorExpression) return render(JSON.stringify({ previous: true, expressions: [priorExpression] }))
    // The source owner validates page locators and citation ids. Neither is
    // a computed quantity in the answer.
    const raw = text
    text = text.normalize('NFKC')
    const tokens = cited ? calculationInput(text, true).nums.filter(n => {
      if (text.slice(n.start - 2, n.start) === '[S' && text[n.end] === ']') return false
      // The numeral in a geometric name (四边形) is not a result.
      return !n.han || !shape(text.slice(n.end))
    }) : readings(text)
    // Count actual operands for both numeric claims and equations. A
    // clarification can describe a missing condition and a symbolic formula.
    const numbers = tokens.filter(n => {
      if (isProseOne(text, n)) return false
      if (single && !currentOperation && restatesRate(current.source, single, text, n)) return false
      if (variables && n.value.eq(variables.value)
        && ['个量', '个变量', '种变化'].some(word => text.startsWith(word, n.end))) return false
      return !(n.han && n.literal === '1'
        && ['个条件', '个必要条件', '个关键条件', '个已知条件', '项条件', '项必要条件'].some(word => text.startsWith(word, n.end)))
    })
    if (current.direct?.checked) {
      return render(JSON.stringify({ expressions: [current.direct.expression] }))
    }
    // Distinguish list indices from numerical conclusions in a lesson.
    const list = numbers.filter(n => {
      if (n.han || !['.', '、'].includes(text[n.end]) || n.end + 1 === text.length) return false
      const prefix = text.slice(0, n.start).trimEnd()
      return !prefix || ['。', '：', ':', '；'].includes(prefix.at(-1)!) || text.slice(prefix.length, n.start).includes('\n')
    })
    const numbered = list.length > 1 && list.every((n, i) => n.literal === String(i + 1))
    // Inputs are operands, never proof of a result. Repeating 20 people
    // as 20% or a unit price as a total must also go through the tool.
    const valueClaim = numbers.some(n => {
      // A lesson can cite a paragraph count or repeat an instruction
      // such as adding one on both sides, without asserting a result.
      if (literalFraction && (text.startsWith('份', n.end) && current.literals.has(n.literal)
        || n.literal === '1' && text.startsWith('个整体', n.end))) return false
      if (n.han && !numeric && !asksForAmount && !currentOperation && n.value.abs().lte(2)) {
        if (['段', '处', '边'].includes(text[n.end])) return false
        if (cited && ['加', '减', '乘', '除'].includes(text[n.start - 1])
          && current.source.includes(text.slice(n.start - 1, n.end))) return false
      }
      if (!narrative) return true
      if (numbered && list.includes(n)) return false
      return !current.literals.has(n.value.abs().toString()) && (!n.han || n.value.abs().gt(2))
    })
    const relation = [...text].some(c => '=＝<>≤≥≈'.includes(c))
    if (historical) {
      const claim = valueClaim || relation
      if (reviewOriginal && (referencesAnswer || claim)) return originalResult()
      if (claim) return unavailable
      if (!numeric && !current.rows.length) return raw
    }
    if (terminal || (fraction && !literalFraction)) return unavailable
    if (((required || quantities) && valueClaim) || (numbers.length >= 2 && relation)) {
      // A clarification may be followed by an unchecked formula. Keep
      // the request for the quantity, never the proposed numeric suffix.
      const questionEnd = text.indexOf('?')
      if (single && questionEnd > 0 && numbers[0]?.start > questionEnd
        && numbers.every(n => n.value.eq(single.value))) {
        const rate = rateAt(current.source, single)
        if (rate && rate.unit === '元') return missingQuantity
      }
      // A free explanation can include a conversion or a worked example.
      // Rebuild both the meaning and the value from the original fraction.
      if (literalFraction) {
        const n = numerator.literal, d = denominator.literal
        const checked = calculatePhotoExpression(n + '/' + d)
        if (checked) return meaning
          + (checked.values[0] === n + '/' + d ? '' : '\n\n' + n + ' ÷ ' + d + ' = **' + checked.values[0] + '**')
      }
      return unavailable
    }
    return raw
  }
  const algebraGuidance = symbolic && !hidden
    ? '请正常讲解代数式。解方程、解不等式、展开和因式分解均为明确的求解请求。允许给出答案且学生未要求带练、提示或自己尝试时，直接写清解题过程和最终答案，不要只反问或留空。只要结果时按要求精简。分解或展开时用等号连接原式与结果。解不等式时写出含未知数的解集，代入检验时写出符合实际的比较关系。计算数值、合并同类项系数时分别写出单独、完整的纯数值等式，供计算工具核对。' : undefined
  return {
    name: 'calculate' as const, description: hidden ? '本轮只提供提示或未作答练习，不提供计算结果。'
      : algebraGuidance ?? select + groups, parameters, render,
    answerOptions: canCalculate ? { calculationGuidance: plain + groups + finalCheck } : algebraGuidance ? { algebraGuidance } : {},
    jsonGuidance: jsonGuidance + groups,
    // A reference to a past exercise is not a request to solve it again.
    calculationOnly: canCalculate && (currentOperation || current.percentage && numeric) ? calculationOnly + groups : undefined,
    required, hold, hidden, terminal, canCalculate, checkText,
    filter() {
      let buffer = '', published = 0
      // A cited lesson may ask for an example. Stream its prose, but keep
      // the complete text for validation, including split citation ids.
      let prose = !hold || (cited && single?.han && narrative && !required && !historical && !hidden)
      return (delta: string, final = false) => {
        buffer += delta
        if (final) {
          const checked = checkText(buffer)
          return checked === buffer ? buffer.slice(published) : checked
        }
        if (marker.startsWith(buffer.trimStart()) || buffer.trimStart().startsWith(marker)) return ''
        if (!prose) return ''
        const normalized = delta.normalize('NFKC')
        if ([...normalized].some(c => '@=<>≤≥≈≠'.includes(c)) || readings(normalized, hold).length) {
          // A complete sentence may contain a coefficient such as 2ab.
          // Release it only after checking it in the accumulated context.
          if (hold || !'。！？'.includes(delta.trimEnd().at(-1)!) || delta.includes('@') || checkText(buffer) !== buffer) {
            prose = false
            return ''
          }
        }
        const ready = buffer.slice(published)
        published = buffer.length
        return ready
      }
    },
  }
}
