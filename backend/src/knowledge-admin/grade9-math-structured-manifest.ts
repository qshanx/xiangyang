import { createHash } from 'node:crypto'
import { readTextbookStructure, type TextbookStructure } from '../courses-admin/textbook-structured-content'

export type Grade9MathStructureDraft = Omit<TextbookStructure, 'source'>
type Outline = { chapterNo: number; pageStart?: number; pageEnd?: number; sections: { sectionNo: string; sectionCode?: string; sectionTitle: string; pageNumber?: number }[] }
const pdfHash = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
const draftSource = { pdfHash, pdfDocumentId: 1, manifestHash: '0'.repeat(64), contentDocumentVersionRef: 'draft', bindingDocumentVersionRef: 'draft', bindingSectionVersionRef: 'draft', sourceMode: 'registered_pdf' as const }
const draftBinding = { documentVersionRef: 'draft', sectionVersionRef: 'draft' }
const keys = new Set(['schemaVersion', 'batchId', 'sectionCode', 'title', 'status', 'blocks', 'figures', 'knowledgePoints', 'questions', 'issues', 'teachingThemes', 'exampleSolutions', 'pagePreviews', 'reviewReferences'])

/** Optional editorial data for the already authorised Grade 9 math source. No client version refs or chunks. */
export function readGrade9MathStructureDrafts(value: unknown, source: { sha256: string; grade: number; subject: string; volume: string; pageCount: number }, outlines: Outline[]): Grade9MathStructureDraft[] {
  if (source.sha256 !== pdfHash || source.grade !== 9 || source.subject !== 'math' || source.volume !== 'upper' || source.pageCount !== 157
    || !Array.isArray(value) || value.length !== 30) throw new Error('九上数学结构清单的原书或小节范围不匹配')
  const sections = outlines.flatMap(outline => outline.sections.map((section, index) => ({
    code: section.sectionCode || `${outline.chapterNo}-${section.sectionNo}`, title: section.sectionTitle,
    start: index === 0 ? outline.pageStart ?? section.pageNumber ?? 1 : section.pageNumber ?? outline.pageStart ?? 1,
    // Adjacent sections can share one PDF page. Their block identities and
    // source text keep the two portions separate; never drop the boundary page.
    end: Math.min(outline.pageEnd ?? 157, Math.max(section.pageNumber ?? 1, outline.sections[index + 1]?.pageNumber ?? outline.pageEnd ?? 157)),
  })))
  if (sections.length !== value.length) throw new Error('九上数学结构小节数量不匹配')
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some(key => !keys.has(key))) throw new Error('结构清单不能指定版本、数据库引用或未知字段')
    const candidate = readTextbookStructure({ textbookStructure: { ...entry, source: draftSource } }, draftBinding)
    const section = sections[index]
    if (!candidate || candidate.sectionCode !== section.code || candidate.title !== section.title || !candidate.knowledgePoints.length
      || !candidate.blocks.some(block => block.text.trim() !== candidate.title.trim())
      || Buffer.byteLength(JSON.stringify(entry)) > 10 * 1024 * 1024
      || candidate.blocks.some(block => block.pageNumber < section.start || block.pageNumber > section.end || !block.text.trim() || typeof block.sourceText !== 'string' || !block.sourceText.trim() || !block.key.startsWith(`${section.code}:block:`)
        || !['source_checked', 'needs_review'].includes(block.state) || block.sourcePages?.some(page => page < section.start || page > section.end))
      || candidate.knowledgePoints.some(point => !point.key.startsWith(`${section.code}:kp:`))
      || candidate.questions.some(question => question.sourcePages?.some(page => page < section.start || page > section.end))
      || [...candidate.figures, ...(candidate.pagePreviews || [])].some(figure => figure.pageNumber < section.start || figure.pageNumber > section.end)) throw new Error(`九上数学结构正文、知识点或原页无效：${section.code}`)
    for (const point of candidate.knowledgePoints) {
      const meaningful = point.blockKeys.map(key => candidate.blocks.find(block => block.key === key)!).filter(block => ['explanation', 'activity', 'example', 'solution', 'review', 'exercise'].includes(block.role))
      if (!meaningful.length) throw new Error(`知识点缺少真实正文块：${point.key}`)
    }
    const { source: _source, ...draft } = candidate
    return draft
  })
}

export function structureDraftHash(draft: Grade9MathStructureDraft) {
  // PostgreSQL JSONB reorders object keys. Array order still represents the
  // textbook reading order and must remain significant.
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, canonical(item)]))
      : value
  return createHash('sha256').update(JSON.stringify(canonical(draft))).digest('hex')
}

export function grade9MathSourceBody(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return null
  const value = metadata as Record<string, unknown>
  const draft = value.textbookStructureDraft as Grade9MathStructureDraft | undefined
  if (!draft || value.structureDraftHash !== structureDraftHash(draft)
    || !readTextbookStructure({ textbookStructure: { ...draft, source: draftSource } }, draftBinding)) return null
  return draft.blocks.map(block => `${block.column ? `### ${block.column}\n\n` : ''}${block.text}`).join('\n\n').trim() || null
}

/** Construct source refs from the actual active binding; metadata never supplies authority. */
export function bindGrade9MathStructureDraft(draft: unknown, source: TextbookStructure['source'], binding: { documentVersionRef: string; sectionVersionRef: string }): TextbookStructure | null {
  if (source.pdfHash !== pdfHash || source.sourceMode !== 'registered_pdf') return null
  return readTextbookStructure({ textbookStructure: { ...(draft as Grade9MathStructureDraft), source } }, binding)
}
