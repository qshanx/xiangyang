import 'reflect-metadata'
import { Logger } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { OutlineService } from '../src/outline/outline.service'
import { ChunkResult, RetrievalService } from '../src/rag/retrieval.service'
import { SourceCitation, SourceCitationService } from '../src/rag/source-citation.service'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

const FIXTURE_PATH = resolve(__dirname, '../test/fixtures/textbook-historical-regressions.json')
const CASE_ID = 'grade9_chinese_toc_followups'

type Check = {
  id: string
  passed: boolean
  expected: unknown
  actual: unknown
}

type HistoricalCase = {
  id: string
  kbId: number
  documentId: number
  questions: string[]
  assertions: {
    structure: Array<Record<string, any>>
    sources: Array<Record<string, any>>
    forbiddenContent: Array<{ turn?: number; turns?: number[]; patterns: string[] }>
  }
}

type Fixture = {
  schemaVersion: number
  cases: HistoricalCase[]
}

function addCheck(checks: Check[], id: string, passed: boolean, expected: unknown, actual: unknown) {
  checks.push({ id, passed, expected, actual })
}

function findTurn<T extends Record<string, any>>(items: T[], turn: number): T {
  const item = items.find(candidate => candidate.turn === turn || candidate.turns?.includes(turn))
  if (!item) throw new Error(`fixture 缺少第 ${turn} 轮断言`)
  return item
}

function forbiddenPatterns(item: HistoricalCase, turn: number): RegExp[] {
  return item.assertions.forbiddenContent
    .filter(rule => rule.turn === turn || rule.turns?.includes(turn))
    .flatMap(rule => rule.patterns)
    .map(pattern => new RegExp(pattern, 'i'))
}

function evidenceText(results: ChunkResult[], citations: SourceCitation[]): string {
  return [
    ...results.map(result => [result.content, result.chapterPath, result.sectionPath, result.sectionCode].filter(Boolean).join('\n')),
    ...citations.map(source => [source.snippet, source.chapter, source.section, source.sectionCode].filter(Boolean).join('\n')),
  ].join('\n')
}

function normalizedEvidenceIncludes(actual: string, expected: string): boolean {
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '')
  return normalize(actual).includes(normalize(expected))
}

function summarizeResult(result: ChunkResult | undefined) {
  if (!result) return null
  return {
    chunkId: result.chunkId,
    documentId: result.documentId,
    knowledgeBaseId: result.knowledgeBaseId,
    sectionCode: result.sectionCode || null,
    chapterPath: result.chapterPath || null,
    sectionPath: result.sectionPath || null,
    pageStart: result.pageStart || null,
    pageEnd: result.pageEnd || null,
    score: result.score,
    contentPreview: result.content.slice(0, 180),
  }
}

function summarizeCitation(source: SourceCitation | undefined) {
  if (!source) return null
  return {
    citationLabel: source.citationLabel,
    knowledgeBaseId: source.knowledgeBaseId,
    documentId: source.documentId,
    chunkId: source.chunkId,
    sectionCode: source.sectionCode || null,
    chapter: source.chapter || null,
    section: source.section || null,
    pageStart: source.pageStart || null,
    pageEnd: source.pageEnd || null,
    fileHash: source.fileHash || null,
    snippetPreview: source.snippet.slice(0, 180),
  }
}

function coveredPages(sources: SourceCitation[]): number[] {
  const pages = new Set<number>()
  for (const source of sources) {
    if (!source.pageStart) continue
    const pageEnd = source.pageEnd || source.pageStart
    for (let page = source.pageStart; page <= pageEnd; page++) pages.add(page)
  }
  return [...pages].sort((a, b) => a - b)
}

async function main() {
  ConfigModule.forRoot({ envFilePath: resolve(__dirname, '../.env') })
  Logger.overrideLogger(false)
  const fixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as Fixture
  const historicalCase = fixture.cases.find(item => item.id === CASE_ID)
  if (!historicalCase) throw new Error(`fixture 不存在案例 ${CASE_ID}`)

  const locationQuestion = historicalCase.questions[3]
  const followupQuestion = historicalCase.questions[4]
  if (!locationQuestion || !followupQuestion) throw new Error('fixture 缺少《梅岭三章》第 4/5 轮问题')

  const locationExpected = findTurn(historicalCase.assertions.structure, 4)
  const followupExpected = findTurn(historicalCase.assertions.structure, 5)
  const followupSourceExpected = findTurn(historicalCase.assertions.sources, 5)
  const expectedContextualQuestion = `${locationQuestion}\n追问：${followupQuestion}`

  const prisma = new PrismaClient()
  try {
    const document = await prisma.knowledgeDocument.findUnique({
      where: { id: historicalCase.documentId },
      select: {
        id: true,
        knowledgeBaseId: true,
        fileName: true,
        fileHash: true,
        totalPages: true,
        _count: { select: { chunks: true, outlines: true } },
      },
    })

    const lexicalEmbedder = {
      isLexicalMode: () => true,
    }
    const outlineService = new OutlineService(prisma)
    const retrieval = new RetrievalService(prisma, lexicalEmbedder as any, outlineService)
    const citationResolver = new SourceCitationService(prisma)
    const studentService = new StudentV2Service(
      prisma,
      retrieval,
      {} as any,
      citationResolver,
      lexicalEmbedder as any,
    )
    const contextualQuestion = (studentService as any).buildContextualRetrievalQuestion(
      followupQuestion,
      [{ role: 'user', content: locationQuestion }],
    ) as string

    const locationResults = await retrieval.retrieve(
      locationQuestion,
      [historicalCase.kbId],
      8,
      [historicalCase.documentId],
    )
    const followupResults = await retrieval.retrieve(
      contextualQuestion,
      [historicalCase.kbId],
      8,
      [historicalCase.documentId],
    )
    const locationCitations = await citationResolver.resolve(locationResults)
    const followupCitations = await citationResolver.resolve(followupResults)

    const locationTop = locationResults[0]
    const followupTop = followupResults[0]
    const followupSource = followupCitations[0]
    const checks: Check[] = []

    addCheck(
      checks,
      'document_identity',
      Boolean(document) && document!.id === historicalCase.documentId && document!.knowledgeBaseId === historicalCase.kbId,
      { documentId: historicalCase.documentId, knowledgeBaseId: historicalCase.kbId },
      document ? { documentId: document.id, knowledgeBaseId: document.knowledgeBaseId } : null,
    )
    addCheck(checks, 'document_has_chunks', Boolean(document && document._count.chunks > 0), '> 0', document?._count.chunks || 0)
    addCheck(checks, 'document_has_outlines', Boolean(document && document._count.outlines > 0), '> 0', document?._count.outlines || 0)
    addCheck(checks, 'turn5_contextual_query', contextualQuestion === expectedContextualQuestion, expectedContextualQuestion, contextualQuestion)

    addCheck(
      checks,
      'turn4_top_result_identity',
      Boolean(locationTop) && locationTop.documentId === historicalCase.documentId && locationTop.knowledgeBaseId === historicalCase.kbId,
      { documentId: historicalCase.documentId, knowledgeBaseId: historicalCase.kbId },
      locationTop ? { documentId: locationTop.documentId, knowledgeBaseId: locationTop.knowledgeBaseId } : null,
    )
    addCheck(checks, 'turn4_top_result_section', locationTop?.sectionCode === locationExpected.sectionCode, locationExpected.sectionCode, locationTop?.sectionCode || null)
    const locationSectionSources = locationCitations.slice(0, 3).filter(source =>
      source.documentId === historicalCase.documentId && source.sectionCode === locationExpected.sectionCode,
    )
    const locationCoveredPages = coveredPages(locationSectionSources)
    addCheck(
      checks,
      'turn4_citation_page_coverage',
      JSON.stringify(locationCoveredPages) === JSON.stringify(locationExpected.expectedPhysicalPdfPages),
      locationExpected.expectedPhysicalPdfPages,
      locationCoveredPages,
    )

    addCheck(
      checks,
      'turn5_top_result_identity',
      Boolean(followupTop) && followupTop.documentId === historicalCase.documentId && followupTop.knowledgeBaseId === historicalCase.kbId,
      { documentId: historicalCase.documentId, knowledgeBaseId: historicalCase.kbId },
      followupTop ? { documentId: followupTop.documentId, knowledgeBaseId: followupTop.knowledgeBaseId } : null,
    )
    addCheck(checks, 'turn5_top_result_section', followupTop?.sectionCode === followupExpected.sectionCode, followupExpected.sectionCode, followupTop?.sectionCode || null)
    addCheck(
      checks,
      'turn5_citation_exact_page',
      followupSource?.pageStart === followupExpected.expectedPhysicalPdfPage
        && followupSource?.pageEnd === followupExpected.expectedPhysicalPdfPage
        && followupSourceExpected.expectedOpenPhysicalPdfPage === followupExpected.expectedPhysicalPdfPage,
      followupExpected.expectedPhysicalPdfPage,
      followupSource ? { pageStart: followupSource.pageStart || null, pageEnd: followupSource.pageEnd || null } : null,
    )
    addCheck(
      checks,
      'turn5_citation_file_hash',
      Boolean(document?.fileHash && followupSource?.fileHash === document.fileHash),
      document?.fileHash || null,
      followupSource?.fileHash || null,
    )

    const followupText = evidenceText(followupResults.slice(0, 3), followupCitations.slice(0, 3))
    const goldenEvidence = Array.isArray(followupExpected.goldenEvidenceText)
      ? followupExpected.goldenEvidenceText as string[]
      : []
    const goldenEvidenceMatches = goldenEvidence.map(text => ({
      text,
      matched: normalizedEvidenceIncludes(followupText, text),
    }))
    addCheck(
      checks,
      'turn5_golden_evidence',
      goldenEvidenceMatches.length > 0 && goldenEvidenceMatches.every(item => item.matched),
      goldenEvidence.map(text => ({ text, matched: true })),
      goldenEvidenceMatches,
    )

    const turn4Text = evidenceText(locationResults.slice(0, 3), locationCitations.slice(0, 3))
    const turn4ForbiddenHits = forbiddenPatterns(historicalCase, 4)
      .filter(pattern => pattern.test(turn4Text))
      .map(pattern => pattern.source)
    const turn5ForbiddenHits = forbiddenPatterns(historicalCase, 5)
      .filter(pattern => pattern.test(followupText))
      .map(pattern => pattern.source)
    addCheck(checks, 'turn4_forbidden_content', turn4ForbiddenHits.length === 0, [], turn4ForbiddenHits)
    addCheck(checks, 'turn5_forbidden_content', turn5ForbiddenHits.length === 0, [], turn5ForbiddenHits)

    const status = checks.every(check => check.passed) ? 'PASSED' : 'FAILED'
    const report = {
      status,
      mode: 'read-only-real-data-no-model',
      fixture: {
        path: FIXTURE_PATH,
        schemaVersion: fixture.schemaVersion,
        caseId: historicalCase.id,
        knowledgeBaseId: historicalCase.kbId,
        documentId: historicalCase.documentId,
      },
      document: document ? {
        id: document.id,
        knowledgeBaseId: document.knowledgeBaseId,
        fileName: document.fileName,
        fileHash: document.fileHash,
        totalPages: document.totalPages,
        chunks: document._count.chunks,
        outlines: document._count.outlines,
      } : null,
      questions: {
        turn4: locationQuestion,
        turn5: followupQuestion,
        contextualTurn5: contextualQuestion,
      },
      actual: {
        turn4: {
          resultCount: locationResults.length,
          citationCount: locationCitations.length,
          topResults: locationResults.slice(0, 3).map(summarizeResult),
          topCitations: locationCitations.slice(0, 3).map(summarizeCitation),
          coveredSectionPages: locationCoveredPages,
          forbiddenHits: turn4ForbiddenHits,
        },
        turn5: {
          resultCount: followupResults.length,
          citationCount: followupCitations.length,
          topResults: followupResults.slice(0, 3).map(summarizeResult),
          topCitations: followupCitations.slice(0, 3).map(summarizeCitation),
          goldenEvidenceMatches,
          forbiddenHits: turn5ForbiddenHits,
        },
      },
      checks,
    }

    console.log(JSON.stringify(report, null, 2))
    if (status !== 'PASSED') process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.log(JSON.stringify({
    status: 'ERROR',
    mode: 'read-only-real-data-no-model',
    error: error instanceof Error ? error.message : String(error),
  }, null, 2))
  process.exitCode = 1
})
