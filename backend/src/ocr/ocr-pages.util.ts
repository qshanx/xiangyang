export interface OcrPageContent {
  pageNumber?: number
  content: string
}

export function splitOcrPages(text: string, _totalPages?: number): OcrPageContent[] {
  const normalized = (text || '').trim()
  if (!normalized) return []

  const marker = /^---\s*第\s*(\d+)\s*页\s*---\s*$/gm
  const matches = [...normalized.matchAll(marker)]
  if (matches.length === 0) return [{ pageNumber: undefined, content: normalized }]

  const pages: OcrPageContent[] = []
  for (let index = 0; index < matches.length; index++) {
    const match = matches[index]
    const start = (match.index || 0) + match[0].length
    const end = index + 1 < matches.length ? (matches[index + 1].index || normalized.length) : normalized.length
    const content = normalized.slice(start, end).trim()
    if (content) pages.push({ pageNumber: Number(match[1]), content })
  }
  return pages.length > 0 ? pages : [{ pageNumber: undefined, content: normalized }]
}
