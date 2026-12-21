import type { PrismaClient } from '@prisma/client'
import type { RetrievalDocument } from './retrieval.service'
import type { SourceCitation } from './source-citation.service'

type PrintedQuestionRow = { contentType: string; content: string; metadata: unknown }
export function printedQuestion(rows: PrintedQuestionRow[], page: number, request: number | 'exercise') {
  const pages = rows.filter(row => row.contentType === 'PAGE')
  if (pages.length !== 1 || !pages[0].content) return
  const chars = Array.from(pages[0].content)
  const matches: Array<{ start: number; text: string }> = []
  for (const row of rows) {
    if (row.contentType !== 'TEXTBOOK_QUESTION_CARD') continue
    if (request !== 'exercise' && Number(/^\s*例(?:题)?\s*([1-9]\d*)/u.exec(row.content.normalize('NFKC'))?.[1]) !== request) continue
    const item = printedExcerpt(row, chars, page, request)
    if (item) matches.push(item)
    else if (request !== 'exercise') return
  }
  matches.sort((a, b) => a.start - b.start)
  if (matches.length > 1 && (request !== 'exercise' || matches[0].start === matches[1].start)) return
  return matches[0]?.text
}

function printedExcerpt({ content, metadata }: PrintedQuestionRow, chars: string[], page: number, request: number | 'exercise') {
  const card = (metadata as { questionCard?: {
    role?: string; figureRefs?: unknown[]; contextQuestionRefs?: unknown[]; contextSourceSpans?: unknown[]; contextText?: string; originalNumber?: string | number; sourceColumn?: string
    sourceSpans?: { physicalPageNumber: number; start: number; end: number }[]
  } } | null)?.questionCard
  if (!card || card.role !== (request === 'exercise' ? 'exercise' : 'example') || !Array.isArray(card.figureRefs) || card.figureRefs.length
    || !Array.isArray(card.contextQuestionRefs) || card.contextQuestionRefs.length
    || card.contextSourceSpans?.length || card.contextText?.trim()
    || !Array.isArray(card.sourceSpans) || !card.sourceSpans.length || card.sourceSpans.length > 100
    || content.trim().length < 5 || content.length > 2000 || /图|表格|如上|如下|上题|下题|前例|解[：:]|答案|[=∠√∑∫^\\]/u.test(content)) return
  // The v3 importer joins a question's source spans with a newline. Keep
  // their exact order and never include gaps, neighbouring answers or pages.
  const parts: string[] = []
  let end = 0
  for (const part of card.sourceSpans) {
    if (part?.physicalPageNumber !== page || !Number.isInteger(part.start) || !Number.isInteger(part.end)
      || part.start < end || part.end <= part.start || part.end > chars.length) return
    parts.push(chars.slice(part.start, part.end).join(''))
    end = part.end
  }
  const span = card.sourceSpans[0]
  const text = parts.join('\n')
  if (text !== content) return
  if (request !== 'exercise') return { start: span.start, text }
  const heading = chars.slice(0, span.start).join('').trimEnd().split('\n').at(-1)?.trim()
  const number = /^\s*([1-9]\d{0,2})[.、\s]/u.exec(text.normalize('NFKC'))?.[1]
  if (!heading || heading !== card.sourceColumn || !/^[\u3400-\u9fff]{0,10}(?:练习|习题|复习题)$/u.test(heading)
    || !number || number !== String(card.originalNumber)) return
  return { start: span.start, text: heading + '\n' + text }
}

// Give the coach the verified question bodies on the selected page. The
// student, not a routing pattern, decides which item to discuss. Never send keys.
export function printedPageQuestions(rows: PrintedQuestionRow[], page: number) {
  const numbers = new Set<number>()
  for (const row of rows) {
    if (row.contentType !== 'TEXTBOOK_QUESTION_CARD') continue
    const match = /^\s*例(?:题)?\s*([1-9]\d*)/u.exec(row.content.normalize('NFKC'))
    if (match) numbers.add(Number(match[1]))
  }
  const prompts = [...numbers].map(number => printedQuestion(rows, page, number))
  prompts.push(printedQuestion(rows, page, 'exercise'))
  return prompts.filter((text): text is string => !!text).slice(0, 8)
}

/** A physical page can contain verified questions even when it has no indexable prose. */
export async function readPrintedPageQuestions(prisma: Pick<PrismaClient, 'documentVersionContent'>, documentId: number,
  versionId: number, fileHash: string, kbIds: number[], page: number) {
  const rows = await prisma.documentVersionContent.findMany({
    where: {
      documentVersionId: versionId, pageNumber: page,
      documentVersion: { documentId, status: 'ready', sourceFileHash: fileHash,
        parserVersion: 'codex-structured-textbook-rag/v3',
        document: { currentReadyVersionId: versionId, knowledgeBaseId: { in: kbIds }, qualityStatus: { not: 3 } } },
      contentType: { in: ['PAGE', 'TEXTBOOK_QUESTION_CARD'] },
    },
    select: { contentType: true, content: true, metadata: true }, take: 65,
  })
  return rows.length <= 64 ? printedPageQuestions(rows, page) : []
}

// Source lookup for an initially selected book. Match literal words shared by
// the query and one printed example, without classifying the student's intent.
function matchedPairs(text: string, query: string) {
  const compact = text.normalize('NFKC').replace(/\s+/gu, '')
  const pairs = new Set<string>()
  for (const match of compact.matchAll(/(?=([\u3400-\u9fff]{2}))/gu)) {
    if (query.includes(match[1])) pairs.add(match[1])
  }
  return pairs.size
}

/** Direct original-page reading, separate from semantic retrieval. Question cards never enter the generic index. */
export async function readPrintedExample(prisma: Pick<PrismaClient, 'documentVersionContent'>, documentId: number,
  document: RetrievalDocument, question: string, prior?: SourceCitation) {
  if (document.parserVersion !== 'codex-structured-textbook-rag/v3' || !document.versionId
    || !/^(?:pdf|application\/pdf)$/iu.test(document.fileType) || !/^[a-f0-9]{64}$/iu.test(document.fileHash)) return
  const query = question.normalize('NFKC').replace(/\s+/gu, '').slice(0, 600)
  const previous = prior?.verifiedPdfPage === true && typeof prior.snippet === 'string'
    && prior.documentId === documentId && prior.documentVersionId === document.versionId && prior.fileHash === document.fileHash
    && prior.knowledgeBaseId === document.knowledgeBaseId && prior.pageStart && prior.pageStart === prior.pageEnd
    && /^\s*例(?:题)?\s*[1-9]\d*/u.test(prior.snippet) ? prior : undefined
  if (prior && !previous) return
  const scope = {
    documentVersionId: document.versionId,
    documentVersion: { documentId, status: 'ready', sourceFileHash: document.fileHash, parserVersion: document.parserVersion,
      document: { currentReadyVersionId: document.versionId, knowledgeBaseId: document.knowledgeBaseId, qualityStatus: { not: 3 } } },
  }
  let page = previous?.pageStart
  let excerpt = previous?.snippet
  if (!page) {
    // Search bounded question bodies, never load every original page or the solution metadata.
    const candidates = await prisma.documentVersionContent.findMany({
      where: { ...scope, contentType: 'TEXTBOOK_QUESTION_CARD', content: { contains: '例' } },
      select: { content: true, pageNumber: true }, take: 301,
    })
    if (candidates.length > 300) return
    const ranked = candidates.filter(row => /^\s*例(?:题)?\s*[1-9]\d*/u.test(row.content.normalize('NFKC')))
      .map(row => ({ ...row, score: matchedPairs(row.content, query) }))
      .sort((left, right) => right.score - left.score)
    if (!ranked.length || ranked[0].score < 3 || ranked[0].score === ranked[1]?.score) return
    page = ranked[0].pageNumber ?? undefined
    excerpt = ranked[0].content
  }
  if (!page || !Number.isSafeInteger(page) || page < 1 || !excerpt) return
  const rows = await prisma.documentVersionContent.findMany({
    where: { ...scope, pageNumber: page, contentType: { in: ['PAGE', 'TEXTBOOK_QUESTION_CARD'] } },
    select: { contentType: true, content: true, metadata: true }, take: 65,
  })
  if (rows.length > 64) return
  const number = Number(/^\s*例(?:题)?\s*([1-9]\d*)/u.exec(excerpt.normalize('NFKC'))?.[1])
  const text = printedQuestion(rows, page, number)
  if (!text || text !== excerpt) return
  return { page, text }
}
