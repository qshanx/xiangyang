/** A PDF bookmark may contain the printed ordinal and title in a single label. */
export function numberedTextbookHeading(value: string): { label: string; title: string } | undefined {
  const text = value.normalize('NFKC').trim()
  const label = text.match(/^(?:(?:(?:bridging\s+)?unit|chapter)\s*\d+(?![\da-z])|第\s*[一二三四五六七八九十百零〇\d]+\s*(?:章|单元))/i)?.[0]
  if (!label) return
  return { label, title: text.slice(label.length).replace(/^[\s.:：·–—-]+/u, '') }
}
