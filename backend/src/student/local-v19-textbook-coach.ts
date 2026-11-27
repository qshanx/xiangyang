import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { PrismaClient } from '@prisma/client'
import type { ChunkResult } from '../rag/retrieval.service'
import type { SourceCitation } from '../rag/source-citation.service'
import { isTriangleSideRelationFollowUp, isTriangleSideRelationQuestion } from '../rag/triangle-side-relation'

export const LEGACY_LOCAL_TEXTBOOK_KB_ID = 51

type BookIdentity = { kbId: number; documentId: number; versionId: number; fileHash: string }
const LEGACY_BOOK: BookIdentity = {
  kbId: LEGACY_LOCAL_TEXTBOOK_KB_ID, documentId: 397, versionId: 19,
  fileHash: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',
}

type Passage = { contentId: number; start: number; end: number; sha256: string }
type Excerpt = { corePage: number; passages: Passage[]; queryTerms?: string[] }
type ApprovedModel =
  | { kind: 'local_direct'; id: number; provider: string; modelCode: string; endpointSha256: string }
  | { kind: 'gateway'; id: number; alias: string; routeRevision: string }

export type Approval = {
  routeEvidence: string
  excerptEvidence: string
  studentUserId: number
  model: ApprovedModel
  book: BookIdentity
  legacyTriangle: boolean
  excerpts: Excerpt[]
}

const isHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const isPositiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isNonemptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const conflictingTriangleTopic = /(?:内角|外角)(?:的|之)?总?和|勾股定理|(?:全等|相似)三角形|三角形(?:的)?(?:全等|相似)判定/u
const lengthScale = 1_000_000

export function isLocalV19TriangleSideQuestion(question: string): boolean {
  const text = question.normalize('NFKC').replace(/\s+/gu, '')
  if (conflictingTriangleTopic.test(text)) return false
  if (isTriangleSideRelationQuestion(text)) return true
  const buildsTriangle = /(?:做|围|拼|摆|搭|组|构)(?:成|出)(?:一个|个)?三角形/u.test(text)
  const givesSides = /边长|首尾相接|(?:三|3)(?:条|根|段)(?:边|线段|纸条|木条|小棒|棒子|木棒|木棍|绳子)/u.test(text)
  return buildsTriangle && (givesSides || readLengths(text, 3) !== undefined)
}

export function isLocalV19TriangleSideFollowUp(question: string): boolean {
  return !conflictingTriangleTopic.test(question.normalize('NFKC').replace(/\s+/gu, ''))
    && isTriangleSideRelationFollowUp(question)
}

function readLengths(text: string, count: number): number[] | undefined {
  const matches = [...text.matchAll(/([+−-]?\d+(?:\.\d+)?)[ \t]*(厘米|毫米|分米|千米|米|cm|mm|dm|km|m)?/giu)]
  if (matches.length !== count || new Set(matches.flatMap(match => match[2] ? [match[2].toLowerCase()] : [])).size > 1) return
  const values: number[] = []
  for (const [i, match] of matches.entries()) {
    const start = match.index
    const end = start + match[0].length
    if (text[start - 1] === '.' || /^[a-z%]/iu.test(text.slice(end))) return
    if (i > 0) {
      const previous = matches[i - 1]
      const separator = text.slice(previous.index + previous[0].length, start).trim()
      if (!/^(?:[、,](?:和|与|及)?|和|与|及)$/u.test(separator)) return
    }
    if (!/^\d{1,7}(?:\.\d{1,6})?$/u.test(match[1])) return
    const [whole, fractional = ''] = match[1].split('.')
    const value = Number(whole) * lengthScale + Number(fractional.padEnd(6, '0'))
    if (value <= 0) return
    values.push(value)
  }
  return values
}

export function localV19TriangleMathFacts(question: string): string | undefined {
  const text = question.normalize('NFKC')
  const format = (value: number) => String(value / lengthScale)
  if (/第三(?:条)?边/u.test(text) && /整数/u.test(text)) {
    const sides = readLengths(text, 2)
    if (!sides) return
    const [a, b] = sides
    const lower = Math.abs(a - b)
    const upper = a + b
    const first = Math.floor(lower / lengthScale) + 1
    const last = Math.ceil(upper / lengthScale) - 1
    const integers = first <= last ? `整数从 ${first} 到 ${last}，共 ${last - first + 1} 个` : '没有可取的整数'
    return `给定边长 ${format(a)}、${format(b)}，第三边 x 的取值范围为 ${format(lower)} < x < ${format(upper)}，${integers}。`
  }

  const sides = readLengths(text, 3)
  if (!sides) return
  const [a, b, c] = sides.sort((left, right) => left - right)
  const pairs = [[a, b, c], [a, c, b], [b, c, a]]
  const comparisons = pairs.map(([left, right, rest]) => {
    const sum = left + right
    const relation = sum > rest ? '>' : sum < rest ? '<' : '='
    const total = sum === rest ? '' : ` = ${format(sum)}`
    return `${format(left)} + ${format(right)}${total} ${relation} ${format(rest)}`
  })
  const passing = pairs.filter(([left, right, rest]) => left + right > rest).length
  const conclusion = a + b > c ? '能围成三角形' : a + b === c ? '三点共线，无法围成三角形' : '无法围成三角形'
  return `给定三条边的逐项比较为 ${comparisons.join('；')}。${passing} 组满足严格大于第三边的条件，${conclusion}。`
}

export function hasIncorrectLocalV19Arithmetic(answer: string): boolean {
  const normalized = answer.normalize('NFKC')
    .replace(/\\(?:leq?|geq?|lt|gt)\b/gu, operator => {
      if (operator.startsWith('\\le')) return '≤'
      if (operator.startsWith('\\ge')) return '≥'
      return operator === '\\lt' ? '<' : '>'
    })
  const comparisons = /(?<![\d.])(\d{1,7}(?:\.\d{1,6})?)\s*\+\s*(\d{1,7}(?:\.\d{1,6})?)\s*([=<>≤≥])\s*(\d{1,7}(?:\.\d{1,6})?)(?:\s*([=<>≤≥])\s*(\d{1,7}(?:\.\d{1,6})?))?(?![\d.])/gu
  const scaled = (value: string) => Math.round(Number(value) * lengthScale)
  const compare = (left: number, operator: string, right: number) => {
    switch (operator) {
      case '=': return left === right
      case '<': return left < right
      case '>': return left > right
      case '≤': return left <= right
      case '≥': return left >= right
    }
    return false
  }
  for (const [, left, right, operator, result, nextOperator, nextResult] of normalized.matchAll(comparisons)) {
    if (!compare(scaled(left) + scaled(right), operator, scaled(result))
      || (nextOperator && !compare(scaled(result), nextOperator, scaled(nextResult)))) return true
  }
  return false
}

export function localTextbookPilotPath(): string | undefined {
  if (process.env.APP_HOST !== '127.0.0.1') return
  if (/^postgresql:\/\/xiangyang_staging@127\.0\.0\.1:\d{4,5}\/xiangyang_staging\?schema=public$/.test(process.env.DATABASE_URL || '')) {
    return process.env.LOCAL_V19_COACH_APPROVAL_PATH
  }
}

function normalizeTopic(text: string): string {
  return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
}

function parseBook(value: unknown): BookIdentity | undefined {
  if (!isRecord(value)) return
  const { kbId, documentId, versionId, fileHash } = value
  if (!isPositiveInt(kbId) || !isPositiveInt(documentId) || !isPositiveInt(versionId) || !isHash(fileHash)) return
  return { kbId, documentId, versionId, fileHash }
}

function parseModel(value: Record<string, unknown>, kind: ApprovedModel['kind']): ApprovedModel | undefined {
  if (!isPositiveInt(value.id)) return
  if (kind === 'gateway') {
    if (!isNonemptyString(value.alias) || !isHash(value.routeRevision)) return
    return { kind, id: value.id, alias: value.alias, routeRevision: value.routeRevision }
  }
  if (!isNonemptyString(value.provider) || !isNonemptyString(value.modelCode) || !isHash(value.endpointSha256)) return
  return { kind, id: value.id, provider: value.provider, modelCode: value.modelCode, endpointSha256: value.endpointSha256 }
}

function parseApproval(value: unknown, legacyTriangle: boolean, kind: ApprovedModel['kind']): Approval | undefined {
  if (!isRecord(value)) return
  const { routeEvidence, excerptEvidence, studentUserId, model, excerpts } = value
  if (!isNonemptyString(routeEvidence) || !isNonemptyString(excerptEvidence) || !isPositiveInt(studentUserId)
    || !isRecord(model) || !Array.isArray(excerpts) || !excerpts.length) return
  const approvedModel = parseModel(model, kind)
  if (!approvedModel || (legacyTriangle && ('book' in value || kind !== 'local_direct'))) return
  const book = legacyTriangle ? LEGACY_BOOK : parseBook(value.book)
  if (!book) return

  const parsedExcerpts: Excerpt[] = []
  const seenPages = new Set<number>()
  for (const entry of excerpts) {
    if (!isRecord(entry)) return
    const { corePage, passages, queryTerms } = entry
    if (!isPositiveInt(corePage) || seenPages.has(corePage)
      || !Array.isArray(passages) || !passages.length || passages.length > 2) return
    const parsedPassages: Passage[] = []
    for (const passage of passages) {
      if (!isRecord(passage)) return
      const { contentId, start, end, sha256 } = passage
      if (!isPositiveInt(contentId) || typeof start !== 'number' || !Number.isSafeInteger(start) || start < 0
        || !isPositiveInt(end) || end <= start || end - start > 1500 || !isHash(sha256)) return
      parsedPassages.push({ contentId, start, end, sha256 })
    }

    const excerpt: Excerpt = { corePage, passages: parsedPassages }
    if (!legacyTriangle) {
      if (!Array.isArray(queryTerms) || !queryTerms.length) return
      const terms = new Set<string>()
      for (const term of queryTerms) {
        if (typeof term !== 'string') return
        const normalized = normalizeTopic(term)
        if ((normalized.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2) return
        terms.add(normalized)
      }
      excerpt.queryTerms = Array.from(terms)
    }
    parsedExcerpts.push(excerpt)
    seenPages.add(corePage)
  }

  return { routeEvidence, excerptEvidence, studentUserId, model: approvedModel,
    book, legacyTriangle, excerpts: parsedExcerpts }
}

export async function readTextbookPilotApprovals(path: string, kind: ApprovedModel['kind']): Promise<Approval[] | undefined> {
  try {
    const value: unknown = JSON.parse(await readFile(path, 'utf8'))
    if (!isRecord(value)) return
    if (!('approvals' in value)) {
      const legacy = parseApproval(value, true, kind)
      return legacy ? [legacy] : undefined
    }
    if (!Array.isArray(value.approvals) || !value.approvals.length) return
    const approvals: Approval[] = []
    const seen = new Set<string>()
    for (const candidate of value.approvals) {
      const approval = parseApproval(candidate, isRecord(candidate) && !('book' in candidate), kind)
      if (!approval) return
      const key = `${approval.studentUserId}:${approval.book.kbId}`
      if (seen.has(key)) return
      seen.add(key)
      approvals.push(approval)
    }
    return approvals
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    return undefined
  }
}

export async function selectTextbookPilot(
  userId: number,
  sessionId: number,
  kbIds: number[],
): Promise<{ approval?: Approval } | undefined> {
  const localPath = localTextbookPilotPath()
  if (localPath) {
    if (!kbIds.length) return
  } else {
    const sessionPrefix = `${userId}:${sessionId}:`
    const registrations = (process.env.TEXTBOOK_COACH_PILOT_TARGETS || '').split(',')
      .map(target => target.trim()).filter(target => target.startsWith(sessionPrefix))
    if (!registrations.length) return
    if (registrations.length !== 1 || kbIds.length !== 1 || registrations[0] !== sessionPrefix + kbIds[0]) return {}
  }

  const path = localPath || process.env.TEXTBOOK_COACH_PILOT_APPROVAL_PATH
  if (!path) return {}
  const approvals = await readTextbookPilotApprovals(path, localPath ? 'local_direct' : 'gateway')
  if (!approvals?.length) return {}
  if (localPath && !approvals.some(approval => approval.studentUserId === userId)) return

  return kbIds.length === 1
    ? { approval: approvals.find(approval => approval.studentUserId === userId && approval.book.kbId === kbIds[0]) }
    : {}
}

export function isLocalTextbookContextualFollowUp(question: string): boolean {
  const text = normalizeTopic(question).replace(/ /gu, '')
  return /^(?:(?:那么|那|所以)[,，]?)?(?:为什么|为啥|怎么来的|怎么得出的|能(?:再)?举(?:一个|个)?例子(?:吗)?)(?:呢|呀|啊)?[?!.。]*$/u.test(text)
}

function containsTopic(question: string, term: string): boolean {
  const word = /[a-z0-9]/u
  for (let offset = question.indexOf(term); offset >= 0; offset = question.indexOf(term, offset + 1)) {
    const last = term.length - 1
    const joinsPrevious = word.test(term[0]) && word.test(question[offset - 1] ?? '')
    const joinsNext = word.test(term[last]) && word.test(question[offset + term.length] ?? '')
    if (!joinsPrevious && !joinsNext) return true
  }
  return false
}

export function matchLocalTextbookTopics(approval: Approval, question: string): number[] {
  const normalized = normalizeTopic(question)
  return approval.excerpts.filter(excerpt => excerpt.queryTerms?.some(term => containsTopic(normalized, term)))
    .map(excerpt => excerpt.corePage)
}

export function hasLocalTextbookSource(sources: unknown, approval: Approval): boolean {
  const { book } = approval
  return Array.isArray(sources) && sources.some(source => isRecord(source)
    && source.knowledgeBaseId === book.kbId && source.documentId === book.documentId
    && source.documentVersionId === book.versionId && source.fileHash === book.fileHash
    && approval.excerpts.some(excerpt => source.pageStart === excerpt.corePage))
}

export async function retrieveLocalTextbookExcerpt(
  prisma: PrismaClient,
  lookup: (documentId: number) => Promise<SourceCitation | undefined>,
  approval: Approval,
  eligibleCorePages?: number[],
): Promise<{ chunks: ChunkResult[]; sources: SourceCitation[] } | undefined> {
  if (!approval.legacyTriangle && !eligibleCorePages?.length) return
  const { book } = approval
  const hit = await lookup(book.documentId)
  if (!hit || hit.documentId !== book.documentId || hit.knowledgeBaseId !== book.kbId
    || hit.documentVersionId !== book.versionId || hit.fileHash !== book.fileHash || hit.fileType !== 'pdf') return
  const start = hit.pageStart
  const end = hit.pageEnd ?? start
  if (!isPositiveInt(start) || !isPositiveInt(end) || start > end) return
  const matching = approval.excerpts.filter(excerpt => excerpt.corePage >= start && excerpt.corePage <= end
    && (!eligibleCorePages || eligibleCorePages.includes(excerpt.corePage)))
  if (matching.length !== 1) return
  const { corePage, passages } = matching[0]
  const rows = await prisma.documentVersionContent.findMany({
    where: {
      id: { in: passages.map(p => p.contentId) }, contentType: 'PAGE', documentVersionId: book.versionId,
      documentVersion: { documentId: book.documentId, status: 'ready', sourceFileHash: book.fileHash,
        document: { knowledgeBaseId: book.kbId, currentReadyVersionId: book.versionId, qualityStatus: { not: 3 } } },
    },
    select: { id: true, pageNumber: true, content: true },
  })
  const chunks: ChunkResult[] = []
  const sources: SourceCitation[] = []
  for (const passage of passages) {
    const row = rows.find(row => row.id === passage.contentId)
    const page = row?.pageNumber
    if (!row || !isPositiveInt(page) || Math.abs(page - corePage) > 1 || passage.end > row.content.length) return
    const content = row.content.slice(passage.start, passage.end)
    if (!content.trim() || createHash('sha256').update(content).digest('hex') !== passage.sha256) return
    chunks.push({ chunkId: 0, documentId: book.documentId, documentVersionId: book.versionId,
      knowledgeBaseId: book.kbId, fileName: hit.documentName, content, score: 1, pageStart: page, pageEnd: page })
    sources.push({ ...hit, chunkId: 0, citationLabel: `S${sources.length + 1}`,
      pageStart: page, pageEnd: page, snippet: content.slice(0, 240) })
  }
  if (!sources.some(source => source.pageStart === corePage)) return
  return { chunks, sources }
}
