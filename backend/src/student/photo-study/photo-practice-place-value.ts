const placeValueStem = /^(?:一个|某个|某)三位数[,，](?:它的|这个三位数的)?百位(?:上的)?(?:数字)?(?:是|为)([A-Za-z])[,，、]十位(?:上的)?(?:数字)?(?:是|为)([A-Za-z])[,，、]个位(?:上的)?(?:数字)?(?:是|为)([A-Za-z])[。.,，](?:请)?用代数式表示(?:这个|该)三位数(?:[:：]?_+)?[。.?？]?$/

export function checkPhotoPracticePlaceValueBlank(prompt: string, answer: string) {
  const stem = placeValueStem.exec(prompt.replace(/\$([A-Za-z])\$|\\\(([A-Za-z])\\\)/g, '$1$2').replace(/\s+/g, ''))
  if (!stem) return
  const [, hundreds, tens, ones] = stem
  const expected = new Map([[hundreds, 100], [tens, 10], [ones, 1]])
  if (expected.size !== 3 || answer.length > 200 || /\d\s+\d/.test(answer)) return

  const expression = answer.replace(/\\(?:times|cdot)\b|[×·⋅]/g, '*').replace(/\s+/g, '')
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
