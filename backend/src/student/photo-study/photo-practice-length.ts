const lengthUnits = { 毫米: 1, 厘米: 10, 米: 1_000, 千米: 1_000_000, 公里: 1_000_000, mm: 1, cm: 10, km: 1_000_000, m: 1_000 }
type LengthUnit = keyof typeof lengthUnits
const unit = Object.keys(lengthUnits).join('|')
const decimal = String.raw`\d{1,4}(?:\.\d{1,3})?`
const numericLength = new RegExp(`^([+-]?\\d{1,6}(?:\\.\\d{1,3})?)(${unit})?$`)
const subject = '[\\p{Script=Han}]{1,8}'
const action = '骑行|行驶|步行'
const signedDistance = new RegExp(
  `^(?<name>${subject})以每天(?<action>${action})(?<baseline>${decimal})(?<unit>${unit})为(?:基准|标准),`
  + `连续(?<days>\\d{1,2})天的实际(?:里程|路程)较(?:基准|标准)的偏差依次为(?<offsets>[+\\-\\d.、,]+)\\k<unit>。`
  + `\\k<name>这\\k<days>天(?:一共|总共)\\k<action>了多少(?<answerUnit>${unit})[?。]?$`,
  'u',
)
const runningDistance = new RegExp(
  `^${subject}连续(?<days>\\d{1,2})天记录每天跑步路程,以(?<baseline>${decimal})(?<unit>${unit})为(?:基准|标准),`
  + `多于\\k<baseline>\\k<unit>记为正,不足记为负,记录如下:(?<offsets>[+\\-\\d.、,]+)\\(单位:\\k<unit>\\)。`
  + `这\\k<days>天(?:一共|总共)跑了多少(?<answerUnit>${unit})[?。]?$`,
  'u',
)
const rectanglePerimeter = new RegExp(
  `^(?:一个|某个|某)?长方形(?:的?(?:花坛|草坪|水池|花园|纸片|纸板|菜地|地块))?(?:的)?长(?:是|为)?(?<length>${decimal})(?<lengthUnit>${unit})[,、]?宽(?:是|为)?(?<width>${decimal})(?<widthUnit>${unit})[。,]`
  + `(?:求(?:(?:它|这个长方形)的)?周长[。?]?|(?:它的|这个长方形的)?周长(?:是)?(?:多少(?<answerUnit>${unit})[?。]?|_+(?<blankUnit>${unit})[。?]?))`
  + `(?:(?:\\(只填数值\\)|只填数值)[。.]?)?$`,
)

type LengthSolution = { value: number; answerUnit: LengthUnit; target: string; explanation: string }
type InconsistentDistance = { invalid: true; target: string }

function normalize(value: string) {
  const unwrapMath = (_match: string, math: string) => ` ${math.replace(/\\ /g, ' ')} `
  const text = value.replace(/[！-～]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xFEE0))
    .replace(/\$([^$]+)\$/g, unwrapMath).replace(/\\\(([^]+?)\\\)/g, unwrapMath)
  if (/\d\s+\d/.test(text)) return
  return text.replace(/\s+/g, '').replace(/[−–﹣]/g, '-').toLowerCase()
}

function toScaledLength(value: string, units: LengthUnit) {
  // Exact integer arithmetic for up to three decimal places in the given unit.
  return Math.round(Number(value) * 1_000) * lengthUnits[units]
}

function readLength(value: string, defaultUnit: LengthUnit) {
  const match = numericLength.exec(normalize(value) ?? '')
  return match ? toScaledLength(match[1], (match[2] as LengthUnit | undefined) ?? defaultUnit) : undefined
}

function explicitLength(value: string) {
  if (value.length > 80 || /[A-ZＡ-Ｚ]/.test(value)) return
  const match = numericLength.exec(normalize(value) ?? '')
  if (!match?.[2]) return
  const name = match[2] as LengthUnit
  return { name, scaled: toScaledLength(match[1], name) }
}

const writtenDivision = new RegExp(
  String.raw`(?:^|[=＝，：:。；;]|(?<!\d),)\s*(\d{1,9})\s*(${unit})\s*[,，;；]?\s*(?:\1\s*|再)?(?:÷|除以)\s*([1-9]\d{0,5}|1000000)\s*(?:=|＝|得到)\s*(\d{1,9})\s*(${unit})\s*(?=$|[，,。？！；;?!])`,
  'u',
)

// Keep arithmetic and unit equivalence separate. Neither proves that the
// student used the right input from the question.
export function writtenLengthDivision(text: string) {
  const match = writtenDivision.exec(text.replace(/\s+/g, ' '))
  if (!match) return
  const [, value, from, divisor, result, to] = match
  const factor = lengthUnits[to as LengthUnit] / lengthUnits[from as LengthUnit]
  if (factor <= 1) return
  const valid = Number(result) * Number(divisor) === Number(value)
  return `数字等式 ${value}÷${divisor}=${result} ${valid ? '成立' : '不成立'}。1${to}=${factor}${from}，${value}${from}=${Number(value) / factor}${to}。若只换单位，应除以${factor}，写出的除数${divisor}${Number(divisor) === factor ? '符合' : '不符合'}该进率。`
}

const requestedLength = new RegExp(`(?:多少|单位[为是:：]?)\\s*(${unit})(?=[?？。）)\\s]|$)`)

// Compare the two quantities, never infer that the recorded reference solves the problem.
export function compareRevisedLength(value: string, reference?: string | null, title?: string) {
  const answer = explicitLength(value)
  if (!answer) return
  const { scaled, name } = answer
  const target = requestedLength.exec(title ?? '')?.[1] as LengthUnit | undefined
  const units: LengthUnit[] = target ? [...new Set([name, target])] : ['毫米', '厘米', '米', '千米']
  const conversions = units
    .map(name => `${scaled / (1_000 * lengthUnits[name])}${name}`).join(' = ')
  const other = reference ? explicitLength(reference)?.scaled : undefined
  if (other === undefined) return { conversions }
  const relation = scaled < other ? '<' : scaled > other ? '>' : '='
  const meters = 1_000 * lengthUnits.米
  return { conversions, comparison: `${scaled / meters}米 ${relation} ${other / meters}米` }
}

function evaluateIntegerExpression(expression: string): number | undefined {
  const tokens = expression.match(/\d{1,6}|[+*()-]/g) ?? []
  if (tokens.length > 64 || tokens.join('') !== expression) return
  let cursor = 0
  const precedence = (operator: string | undefined) => operator === '*' ? 2 : operator === '+' || operator === '-' ? 1 : 0

  function parse(minPrecedence: number): number | undefined {
    let sign = 1
    if (tokens[cursor] === '+' || tokens[cursor] === '-') sign = tokens[cursor++] === '-' ? -1 : 1
    const first = tokens[cursor++]
    let value: number
    if (first === '(') {
      const inside = parse(1)
      if (inside === undefined || tokens[cursor++] !== ')') return
      value = sign * inside
    } else {
      if (!first || !/^\d+$/.test(first)) return
      value = sign * Number(first)
    }
    while (precedence(tokens[cursor]) >= minPrecedence) {
      const operator = tokens[cursor++]
      const right = parse(precedence(operator) + 1)
      if (right === undefined) return
      value = operator === '*' ? value * right : operator === '+' ? value + right : value - right
      if (!Number.isSafeInteger(value)) return
    }
    return value
  }

  const value = parse(1)
  return cursor === tokens.length ? value : undefined
}

const lengthEquation = new RegExp(`^([+*()\\d-]+)=([+-]?\\d{1,6})(${unit})?$`)

function readChoiceLength(value: string, defaultUnit: LengthUnit): number | null | undefined {
  const plain = readLength(value, defaultUnit)
  if (plain !== undefined) return plain
  const text = normalize(value)?.replace(/\\(?:left|right)/g, '').replace(/\\(?:times|cdot)|×/g, '*')
  const equation = lengthEquation.exec(text ?? '')
  if (!equation) return
  const left = evaluateIntegerExpression(equation[1])
  if (left === undefined) return
  if (left !== Number(equation[2])) return null
  return toScaledLength(equation[2], (equation[3] as LengthUnit | undefined) ?? defaultUnit)
}

function solveSignedDistance(text: string): LengthSolution | InconsistentDistance | undefined {
  const groups = (signedDistance.exec(text) ?? runningDistance.exec(text))?.groups
  if (!groups) return
  const target = '带符号的里程偏差'
  const givenUnit = groups.unit as LengthUnit
  const answerUnit = groups.answerUnit as LengthUnit
  const days = Number(groups.days)
  const offsets = groups.offsets.split(/[,、]/)
  const signedOffset = new RegExp(`^(?:[+-]${decimal}|0(?:\\.0{1,3})?)$`)
  const baseline = toScaledLength(groups.baseline, givenUnit)
  if (days < 1 || days > 31 || offsets.length !== days || !offsets.every(offset => signedOffset.test(offset)) || baseline <= 0) return { invalid: true, target }
  const distances = offsets.map(offset => baseline + toScaledLength(offset, givenUnit))
  if (distances.some(distance => distance < 0)) return { invalid: true, target }
  const value = distances.reduce((total, distance) => total + distance, 0)
  const expression = offsets.map(offset => /^[+-]/.test(offset) ? offset : `+${offset}`).join('')
  return { value, answerUnit, target, explanation: `总路程为每天的基准里程乘天数，再加带正负号的偏差：${groups.baseline} × ${days} ${expression}（${givenUnit}），即 ${value / (1_000 * lengthUnits[answerUnit])} ${answerUnit}。` }
}

function solveRectanglePerimeter(text: string): LengthSolution | undefined {
  const groups = rectanglePerimeter.exec(text)?.groups
  if (!groups) return
  const lengthUnit = groups.lengthUnit as LengthUnit
  const widthUnit = groups.widthUnit as LengthUnit
  if (!groups.answerUnit && !groups.blankUnit && lengthUnits[lengthUnit] !== lengthUnits[widthUnit]) return
  const answerUnit = (groups.answerUnit ?? groups.blankUnit ?? lengthUnit) as LengthUnit
  const length = toScaledLength(groups.length, lengthUnit)
  const width = toScaledLength(groups.width, widthUnit)
  if (length <= 0 || width <= 0) return
  const value = 2 * (length + width)
  return { value, answerUnit, target: '长方形周长', explanation: `两条长与两条宽相加，周长为 2 ×（${groups.length} ${lengthUnit} + ${groups.width} ${widthUnit}），即 ${value / (1_000 * lengthUnits[answerUnit])} ${answerUnit}。` }
}

export function solvePhotoPracticeLengthChoice(prompt: string, options: readonly { label: string; content: string }[] | undefined) {
  const text = normalize(prompt)
  if (!text || !options?.length) return
  const solution = solveSignedDistance(text) ?? solveRectanglePerimeter(text)
  if (!solution) return
  if ('invalid' in solution) return { target: solution.target, explanation: '题目的天数、每日偏差或里程条件不完整或不一致。', label: undefined }
  const lengths = options.map(option => readChoiceLength(option.content, solution.answerUnit))
  if (lengths.some(length => length === undefined)) return
  const correct = options.filter((_, index) => lengths[index] === solution.value)
  return { ...solution, label: correct.length === 1 ? correct[0].label : undefined }
}

export function checkPhotoPracticeLengthBlank(prompt: string, answer: string) {
  const text = normalize(prompt)
  if (!text) return
  const solution = solveRectanglePerimeter(text)
  if (!solution) return
  const length = readLength(answer, solution.answerUnit)
  if (length === undefined) return
  return { ...solution, correct: length === solution.value }
}
