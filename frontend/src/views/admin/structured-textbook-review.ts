/** Registered document readers stay separate from the course/KP review workflow. */
export const structuredReviewSource = { knowledgeBaseId: 63, documentId: 522 } as const
export const structuredReviewSources = [structuredReviewSource, { knowledgeBaseId: 56, documentId: 392 }] as const
export type StructuredReviewBook = {
  documentId: number; knowledgeBaseId: number; versionRef: string; title: string
  gradeId: number; gradeName: string; subjectId: number; subjectName: string
}
const object = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const id = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0

export function readStructuredReviewBook(value: unknown, source: { knowledgeBaseId: number; documentId: number } = structuredReviewSource): StructuredReviewBook {
  if (!structuredReviewSources.some(entry => entry.knowledgeBaseId === source.knowledgeBaseId && entry.documentId === source.documentId)
    || !object(value) || value.id !== source.knowledgeBaseId || !Array.isArray(value.documents)) throw Error('结构化新版教材身份无效')
  const document = value.documents.find((row: any) => row.id === source.documentId)
  if (!document || document.structuredTextbookAvailable !== true || !new RegExp(`^document-version:${source.documentId}:[1-9]\\d*$`).test(document.versionRef || '')) throw Error('结构化新版教材当前没有可读取的就绪版本')
  if (!object(value.grade) || !id(value.grade.id) || !text(value.grade.name)
    || !object(value.subject) || !id(value.subject.id) || !text(value.subject.name)
    || !text(value.textbook?.name || value.name)) throw Error('结构化新版教材元数据缺失')
  return { knowledgeBaseId: source.knowledgeBaseId, documentId: source.documentId, versionRef: document.versionRef, title: value.textbook?.name || value.name,
    gradeId: value.grade.id, gradeName: value.grade.name, subjectId: value.subject.id, subjectName: value.subject.name }
}

export function readStructuredReviewContent(value: unknown, book: StructuredReviewBook) {
  if (!object(value) || value.source !== 'version_blocks' || value.fileInfo?.versionRef !== book.versionRef) throw Error('教材版本已变化，请重新读取新版')
  const textbook = value.structuredTextbook
  if (!object(textbook) || textbook.schemaVersion !== 'xiangyang.structured-textbook-rag/v3'
    || !Array.isArray(textbook.chapters) || !textbook.chapters.length || !textbook.chapters.every((chapter: any) => Array.isArray(chapter.lessons))
    || !Array.isArray(textbook.figures) || !Array.isArray(value.contents) || !value.contents.length) throw Error('结构化新版教材内容暂不可用')
  return { textbook, contents: value.contents as any[], versionRef: book.versionRef, counts: {
    chapters: textbook.chapters.length, lessons: textbook.chapters.reduce((sum: number, chapter: any) => sum + chapter.lessons.length, 0),
    knowledgePoints: value.contents.filter((row: any) => row.metadata?.structuredKind === 'knowledge_point').length,
  } }
}
