const englishUnit = /\bunit\s*(\d{1,2})\b/giu
const unitOrdinal = /第\s*([一二三四五六七八九十]|\d{1,2})\s*单元/gu
const unitTitle = /标题|单元名|\btitle\b/iu

export const calligraphyTopic = /书法|\bcalligraphy\b/iu
export const calligraphyActivity = /练(?:习)?\s*书法|\b(?:practi[cs](?:e|es|ed|ing)|learn(?:s|ed|ing)?|do(?:es|ing)?|try|tried|takes?\s+up)\s+(?:Chinese\s+)?calligraphy\b/iu

// Generic activity language puts examples ahead of vocabulary and directory hits.
export function hasEnglishUnitActivity(text: string): boolean {
  return calligraphyActivity.test(text)
    || /\b(?:play(?:s|ed|ing)?|practi[cs](?:e|es|ed|ing)|read(?:s|ing)?|draw(?:s|ing)?|watch(?:es|ed|ing)?|listen(?:s|ed|ing)?\s+to|go(?:es|ing)?)\s+(?!(?:the|and)\s*[.!?])(?:[a-z]+\s+){0,3}[a-z]{2,}\b/iu.test(text)
}

export function requestedEnglishUnits(text: string): Set<number> {
  return new Set([
    ...Array.from(text.matchAll(englishUnit), ([, number]) => Number(number)),
    ...Array.from(text.matchAll(unitOrdinal), ([, ordinal]) => Number(ordinal) || '一二三四五六七八九十'.indexOf(ordinal) + 1),
  ])
}

export function requestsUnitExample(question: string): boolean {
  return /(?:^|[，,。！？!?；;])\s*(?:请(?:再|并)?|再|并)?(?:列?举)(?:出)?(?:[^，,。！？!?；;\n]{0,24}?)(?:一[种个例]|个|例)/u.test(question)
}

export function englishUnitExample(question: string): number | undefined {
  const units = requestedEnglishUnits(question)
  const [unit] = units
  if (units.size === 1 && unit > 0 && /英语|英文|\b(?:English|Unit)\b/iu.test(question)
    && unitTitle.test(question) && requestsUnitExample(question)) return unit
}

export function englishUnitSourceRecall(current: string, conversation: string): number | undefined {
  if (!/原页|哪(?:一|几)?页|第几页/u.test(current)
    || !calligraphyTopic.test(current) || !unitTitle.test(conversation)) return
  const units = requestedEnglishUnits(conversation)
  const [unit] = units
  if (units.size === 1 && unit > 0) return unit
}

export function englishUnitHeadings(text: string, unit: number): string[] {
  const heading = new RegExp(`(?:^|\\n)[ \\t#*]*Unit[ \\t]+${unit}\\b[ \\t*.:：·–—-]*(?:\\n[ \\t#*]*)?([A-Za-z][A-Za-z'’ -]{1,79})`, 'giu')
  return [...text.matchAll(heading)]
    .map(([, title]) => title.trim().replace(/\s+Section\s+[A-Z]\b.*$/iu, ''))
    .filter(title => !/^Section\s+[A-Z]\b/iu.test(title))
}
