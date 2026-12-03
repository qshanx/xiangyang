const englishUnit = /\bunit\s*(\d{1,2})\b/giu
const englishUnitPageMarker = /^[ \t#*]*Unit\s+(\d{1,2})\b/gimu
const unitOrdinal = /第\s*([一二三四五六七八九十]|\d{1,2})\s*单元/gu
const unitTitle = /标题|单元名|\btitle\b/iu
const readingDirections = /(^|[.!?;。！？；\n])\s*(?:please\s+)?read\s+(?:(?:the|these)\s+)?(?:following\s+)?(?:instructions?|directions?)\b[^.!?;。！？；\n]*/giu
const leisureContext = /\b(?:after\s+school|for\s+fun|as\s+(?:a|my|your|his|her|our|their)\s+hobby|on\s+(?:the\s+)?weekends?|in\s+(?:my|your|his|her|our|their)\s+(?:free|spare)\s+time)\b/iu
const personalStatement = /(?:^|\n)\s*,?\s*(?:i|we|you|he|she|they|(?:the\s+)?(?:students?|children|class|friends?))\s+([a-z][^.!?;。！？；]{1,139})/iu
const nonActivityStatement = /\b(?:not|never|cannot|[a-z]+n['’]t|homework|assignments?|instructions?|directions?)\b|^(?:am|is|are|was|were|feel|feels|seem|seems)\b(?!\s+[a-z]+ing\b)/iu

export const calligraphyTopic = /书法|\bcalligraphy\b/iu
export const calligraphyActivity = /练(?:习)?\s*书法|\b(?:practi[cs](?:e|es|ed|ing)|learn(?:s|ed|ing)?|do(?:es|ing)?|try|tried|takes?\s+up)\s+(?:Chinese\s+)?calligraphy\b/iu

// Generic activity language puts examples ahead of vocabulary and directory hits.
export function hasEnglishUnitActivity(text: string): boolean {
  const passage = text.replace(readingDirections, '$1')
  return calligraphyActivity.test(passage)
    || /\b(?:play(?:s|ed|ing)?|practi[cs](?:e|es|ed|ing)|read(?:s|ing)?|draw(?:s|ing)?|watch(?:es|ed|ing)?|listen(?:s|ed|ing)?\s+to|go(?:es|ing)?)\s+(?!(?:the|and)\s*[.!?])(?:[a-z]+\s+){0,3}[a-z]{2,}\b/iu.test(passage)
    || passage.split(/[.!?;。！？；]/u).some(sentence => {
      // An explicit leisure setting supports ordinary descriptions without a fixed list of actions.
      if (!leisureContext.test(sentence)) return false
      const action = personalStatement.exec(sentence.replace(leisureContext, ''))?.[1]
      return Boolean(action && !nonActivityStatement.test(action))
    })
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

export function englishUnitPageNumbers(text: string): number[] {
  return Array.from(text.normalize('NFKC').matchAll(englishUnitPageMarker), ([, number]) => Number(number))
}

export function englishUnitHeadings(text: string, unit: number): string[] {
  // Older PDF imports can contain the exact same one-line bookmark as both label and title.
  const normalized = text.normalize('NFKC').replace(/^([ \t]*Unit\s+\d+\b[^\r\n]{1,200}?)\s+\1$/iu, '$1')
  const markers = [...normalized.matchAll(englishUnitPageMarker)]
  return markers.flatMap((marker, index) => {
    if (Number(marker[1]) !== unit) return []
    const suffix = normalized.slice(marker.index + marker[0].length, markers[index + 1]?.index)
    const [, rawTitle] = suffix.match(/^[ \t*.:：·–—-]*(?:\r?\n[ \t#*]*)?([A-Za-z][A-Za-z'’ -]{1,79})/iu) ?? []
    const title = rawTitle?.trim().replace(/\s+Section\s+[A-Z]\b.*$/iu, '')
    return title && !/^Section\s+[A-Z]\b/iu.test(title) ? [title] : []
  })
}
