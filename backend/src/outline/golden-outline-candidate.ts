import { createHash } from 'node:crypto'
import { OutlineEntry } from './outline.service'

type CurrentDocument = {
  id: number
  fileHash: string
  totalPages: number
}

type GoldenRecord = {
  documentId: number
  status: string
  fileHash: string
  totalPages: number
  bodyAnchorCount: number
  goldenOutlineHash: string
  outline: any[]
}

function text(value: unknown): string {
  return String(value ?? '').trim()
}

function codePrefix(sectionCode: string, fallback: string): string {
  const parts = text(sectionCode).split('-').filter(Boolean)
  return parts.length >= 2 ? parts.slice(0, -1).join('-') : fallback
}

function labelNumber(label: string, fallback: number): number {
  const arabic = label.match(/\d+/)?.[0]
  if (arabic) return Number(arabic)
  const chinese: Record<string, number> = {
    '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
    '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
  }
  const match = label.match(/第\s*([一二三四五六七八九十])\s*(?:章|单元)/)
  return match ? chinese[match[1]] || fallback : fallback
}

export function goldenOutlineHash(outline: unknown): string {
  return createHash('sha256').update(JSON.stringify(outline)).digest('hex')
}

export function entriesFromGoldenRecord(record: GoldenRecord): OutlineEntry[] {
  if (!Array.isArray(record.outline) || record.outline.length === 0) {
    throw new Error('金标准 outline 为空')
  }
  return record.outline.map((parent: any, parentIndex: number) => {
    const sections = Array.isArray(parent?.sections) ? parent.sections : []
    const fallbackCode = String(labelNumber(text(parent?.chapterLabel), parentIndex + 1))
    const chapterCode = codePrefix(text(sections[0]?.sectionCode), fallbackCode)
    return {
      chapterNo: parentIndex + 1,
      chapterCode,
      chapterLabel: text(parent?.chapterLabel),
      chapterTitle: text(parent?.chapterTitle),
      pageStart: Number(parent?.pageStart),
      pageEnd: Number(parent?.pageEnd),
      sourceText: '目录布局 + 正文标题锚点金标准',
      confidence: 'high',
      sections: sections.map((section: any) => ({
        sectionNo: text(section?.sectionNo),
        sectionTitle: text(section?.sectionTitle),
        sectionCode: text(section?.sectionCode),
        pageNumber: Number(section?.pageNumber),
      })),
    }
  })
}

export function resolveGoldenOutlineCandidate(
  report: any,
  document: CurrentDocument,
): { record: GoldenRecord; entries: OutlineEntry[]; candidateHash: string } {
  const matches = (Array.isArray(report?.results) ? report.results : [])
    .filter((item: any) => Number(item?.documentId) === document.id)
  if (matches.length !== 1) {
    throw new Error(`文档 ${document.id} 的金标准记录数必须为 1，实际为 ${matches.length}`)
  }
  const record = matches[0] as GoldenRecord
  if (record.status !== 'GOLDEN_READY') throw new Error(`文档 ${document.id} 金标准未就绪`)
  if (text(record.fileHash) !== document.fileHash) throw new Error(`文档 ${document.id} 金标准 fileHash 不一致`)
  if (Number(record.totalPages) !== document.totalPages) throw new Error(`文档 ${document.id} 金标准 PDF 页数不一致`)
  if (!Number.isInteger(record.bodyAnchorCount) || record.bodyAnchorCount < 3) {
    throw new Error(`文档 ${document.id} 金标准正文锚点少于 3`)
  }
  const actualGoldenHash = goldenOutlineHash(record.outline)
  if (!text(record.goldenOutlineHash) || record.goldenOutlineHash !== actualGoldenHash) {
    throw new Error(`文档 ${document.id} goldenOutlineHash 不一致`)
  }
  const entries = entriesFromGoldenRecord(record)
  return {
    record,
    entries,
    candidateHash: createHash('sha256').update(JSON.stringify(entries)).digest('hex'),
  }
}
