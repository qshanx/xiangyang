/** Display-only strings from an unfinished JSON object. Never used to persist a card. */
export type RecognitionPreview = Partial<Record<'title' | 'userAnswer' | 'subject' | 'diagramDescription', string>>
const fields = new Set(['title', 'userAnswer', 'subject', 'diagramDescription'])

function readString(source: string, start: number) {
  let text = ''
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i]
    if (char === '"') return { text, end: i, complete: true }
    if (char !== '\\') { text += char; continue }
    const escape = source[++i]
    if (escape === 'u') {
      const hex = source.slice(i + 1, i + 5)
      if (!/^[0-9a-f]{4}$/i.test(hex)) break
      text += String.fromCharCode(parseInt(hex, 16)); i += 4
    } else {
      const escaped: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }
      if (!escape || !(escape in escaped)) break
      text += escaped[escape]
    }
  }
  // A split Unicode surrogate pair should not flash a replacement glyph.
  return { text: text.replace(/[\uD800-\uDBFF]$/, ''), end: source.length, complete: false }
}

export function recognitionPreview(source: string): RecognitionPreview {
  const preview: RecognitionPreview = {}
  let depth = 0
  const start = source.indexOf('{')
  if (start < 0) return preview
  for (let i = start; i < source.length; i++) {
    const char = source[i]
    if (char === '{' || char === '[') { depth++; continue }
    if (char === '}' || char === ']') { if (--depth === 0) break; continue }
    if (char !== '"') continue
    const key = readString(source, i)
    i = key.end
    if (!key.complete || depth !== 1) continue
    let next = i + 1
    while (/\s/.test(source[next] || '') && next < source.length) next++
    if (source[next] !== ':') continue
    next++
    while (/\s/.test(source[next] || '') && next < source.length) next++
    if (source[next] !== '"') continue
    const value = readString(source, next)
    if (fields.has(key.text)) preview[key.text as keyof RecognitionPreview] = value.text
    i = value.end
  }
  return preview
}
