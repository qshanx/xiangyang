/** Remove only a complete option list repeated at the end of the displayed stem. */
export function photoCardDisplayTitle(title: string, options: Array<{ label: string; content: string }>): string {
  if (options.length < 2 || options.some(option => !/^[A-H]$/i.test(option.label.trim()) || !option.content.trim())) return title
  const markers = [...title.matchAll(/(?:^|\s)([A-H])[.．、:：)）]\s*/gi)]
  if (markers.length !== options.length) return title
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '')
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i]
    if (marker[1].toUpperCase() !== options[i].label.trim().toUpperCase()) return title
    const start = marker.index! + marker[0].length
    const end = i + 1 < markers.length ? markers[i + 1].index! : title.length
    if (normalize(title.slice(start, end)) !== normalize(options[i].content)) return title
  }
  const stem = title.slice(0, markers[0].index).trimEnd()
  return stem.trim() ? stem : title
}

/** Only line-start printed markers are evidence of a part; never split an expression into guesses. */
function numberedParts(text: string) {
  const normalized = text.normalize('NFKC')
  const lines = [...normalized.matchAll(/^[ \t]*\(([1-9]\d?)\)[ \t]*/gm)]
  const parts = new Map<string, string>()
  for (const [i, marker] of lines.entries()) {
    const key = marker[1]
    if (parts.has(key)) return new Map<string, string>()
    parts.set(key, normalized.slice(marker.index + marker[0].length, lines[i + 1]?.index).trim())
  }
  return parts
}

function balancedPlainFormula(value: string) {
  if (!/^[A-Za-z0-9+−×÷*/.=≠<>≤≥^() \t-]+$/.test(value) || !/[\dA-Za-z]/.test(value) || /[A-Za-z]{2}/.test(value)) return false
  let depth = 0
  for (const char of value) {
    if (char === '(') depth++
    else if (char === ')' && --depth < 0) return false
  }
  return depth === 0
}

function inlineReferenceParts(reference: string, count: number) {
  // Pair a joined reference only when its complete numbering matches the prompt.
  // Parentheses and semicolons inside math stay in the value.
  const item = /[ \t]*（([1-9]\d?)）[ \t]*(?:(\$[^$\r\n]+(?<!\\)\$)[ \t]*|([^$；;\s][^$；;\r\n]*))(?:[；;][ \t]*|$)/y
  const parts = new Map<string, string>()
  for (let number = 1; number <= count; number++) {
    const match = item.exec(reference)
    if (!match || Number(match[1]) !== number) return null
    const value = (match[2] ?? match[3]).normalize('NFKC').trim()
    if (match[2] ? !value.slice(1, -1).trim() : !balancedPlainFormula(value)) return null
    parts.set(match[1], value)
  }
  return item.lastIndex === reference.length ? parts : null
}

export function pendingPhotoParts(stem: string, answer: string, reference: string, answerReadable: boolean) {
  const prompts = numberedParts(stem)
  if (prompts.size < 2 || [...prompts.keys()].some((key, index) => Number(key) !== index + 1)) return []
  const given = numberedParts(answer)
  const expected = inlineReferenceParts(reference, prompts.size) ?? numberedParts(reference)
  return [...prompts.keys()].map(number => {
    const a = given.get(number), b = expected.get(number)
    const message = !a ? '未确认这小问的原作答'
      : !b ? '缺少可对照的参考答案'
      : answerReadable && a === b ? '转录与参考答案一致'
      : '请对照原图核对原作答'
    return { number, message }
  })
}
