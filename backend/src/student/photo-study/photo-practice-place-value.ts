const placeValueStem = /^(?:一个|某个|某)三位数[,，](?:它的|这个三位数的)?(.+?)[。.,，](?:(?:请)?用代数式表示(?:这个|该)三位数(?:[:：]?[_＿]+)?|(?:这个|该)三位数(?:是|为)[:：]?[_＿]+)[。.?？]?$/
const placeValueDigit = /^([百十个])位(?:上的)?(?:数字)?(?:是|为)([A-Za-z])$/

export function readPhotoPracticePlaceValueDigits(prompt: string) {
  const stem = placeValueStem.exec(prompt.replace(/\$\$([A-Za-z])\$\$|\$([A-Za-z])\$|\\\(([A-Za-z])\\\)|\\\[([A-Za-z])\\\]/g, '$1$2$3$4').replace(/\s+/g, ''))
  if (!stem) return
  const parts = stem[1].split(/[,，、]/)
  if (parts.length !== 3) return

  const digits = new Map<string, string>()
  for (const part of parts) {
    const digit = placeValueDigit.exec(part)
    if (!digit) return
    digits.set(digit[1], digit[2])
  }
  const hundreds = digits.get('百'), tens = digits.get('十'), ones = digits.get('个')
  if (!hundreds || !tens || !ones || new Set([hundreds, tens, ones]).size !== 3) return
  return { hundreds, tens, ones }
}

export function checkPhotoPracticePlaceValueBlank(prompt: string, answer: string) {
  const digits = readPhotoPracticePlaceValueDigits(prompt)
  if (!digits || answer.length > 200 || /\d\s+\d/.test(answer)) return
  const { hundreds, tens, ones } = digits
  const expected = new Map([[hundreds, 100], [tens, 10], [ones, 1]])

  const expression = answer.trim()
    .replace(/^\$\$([^$]+)\$\$$|^\$([^$]+)\$$|^\\\(([\s\S]+)\\\)$|^\\\[([\s\S]+)\\\]$/g, '$1$2$3$4')
    .replace(/\\(?:times|cdot)\b|[×·⋅]/g, '*').replace(/\s+/g, '')
  const term = /([+-]?)(?:(\d{1,6})\*?([A-Za-z])|([A-Za-z])(?:\*(\d{1,6}))?)/y
  const actual = new Map<string, number>()
  let offset = 0
  while (offset < expression.length) {
    const match = term.exec(expression)
    if (!match) return
    const [, sign, leading, suffix, prefix, trailing] = match
    const variable = suffix || prefix
    if ((offset > 0 && !sign) || !expected.has(variable)) return
    const coefficient = Number(leading ?? trailing ?? 1) * (sign === '-' ? -1 : 1)
    actual.set(variable, (actual.get(variable) ?? 0) + coefficient)
    offset = term.lastIndex
  }
  if (actual.size !== expected.size) return
  return {
    correct: [...expected].every(([variable, coefficient]) => actual.get(variable) === coefficient),
    target: '三位数的数位表示',
    explanation: `百位乘 100，十位乘 10，个位直接相加，所以这个三位数是 \`100${hundreds}+10${tens}+${ones}\`。`,
  }
}
