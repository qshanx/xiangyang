#!/usr/bin/env node

const fs = require('node:fs')
const path = require('node:path')

require('dotenv').config({ path: path.resolve(__dirname, '../.env') })

function cleanText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const FORMAL_SECTION_CODE = /^(?:[A-Z]+\d*|\d+)(?:-(?:[A-Z]+(?:\s+\d+)?|\d+))+$/i
const NON_BODY_PATH = /(?:教材(?:目录与章节结构|前置内容|附录内容)|附录|索引|后记|出版|印刷|封面|目录|识字表|写字表|词语表|参考答案|编写说明|appendix|index|glossary|vocabulary|irregular\s+verbs?|word\s+list|credits?|copyright|imprint)/i
const NON_BODY_CONTENT = /(?:^后\s*记(?:\s|$)|本册封面及单元页图片说明|识\s*字\s*表|写\s*字\s*表|词\s*语\s*表|绿\s*色\s*印\s*刷\s*产\s*品|谨向.{0,80}(?:提供照片|致谢)|义\s*务\s*教\s*育\s*教\s*科\s*书|普通\s*高中\s*教科书|YIWU\s+JIAOYU\s+JIAOKESHU|SHENGWUXUE\s+PUTONG\s+GAOZHONG\s+JIAOKESHU|WUSI\s+XUEZHI|ISBN|责任编辑|出版发行|印刷厂|定价)/i

function hasMeaningfulBodyText(content) {
  const substantiveCharacters = content.match(/[\p{L}\p{N}]/gu) || []
  return content.length >= 24 && substantiveCharacters.length >= 16
}

function looksLikeVocabularyList(content) {
  const tokens = content.split(/\s+/).filter(Boolean)
  const cjkTerms = tokens.filter(token => /^\p{Script=Han}{1,6}$/u.test(token))
  const punctuationCount = (content.match(/[。！？；：，.!?;:,]/g) || []).length
  return content.length >= 100
    && cjkTerms.length >= 20
    && cjkTerms.length / tokens.length >= 0.55
    && punctuationCount <= 1
}

function looksLikePronunciationList(content) {
  const tokens = content.split(/\s+/).filter(Boolean)
  const hanTerms = tokens.filter(token => /^\p{Script=Han}{1,2}$/u.test(token))
  const latinTerms = tokens.filter(token => /^[A-Za-z]{1,6}$/.test(token))
  const punctuationCount = (content.match(/[。！？；：，.!?;:,]/g) || []).length
  return content.length >= 60
    && hanTerms.length >= 8
    && latinTerms.length >= 8
    && punctuationCount <= 1
}

function isBodyChunk(chunk) {
  const metadata = chunk?.metadata && typeof chunk.metadata === 'object' ? chunk.metadata : {}
  const chapterPath = cleanText(metadata.chapterPath)
  const sectionPath = cleanText(metadata.sectionPath)
  const sectionCode = cleanText(metadata.sectionCode)
  const content = cleanText(chunk?.content)
  const compactPath = `${chapterPath} ${sectionPath}`.replace(/\s+/g, '')
  return Number.isInteger(metadata.pageStart)
    && hasMeaningfulBodyText(content)
    && Boolean(chapterPath)
    && Boolean(sectionPath)
    && FORMAL_SECTION_CODE.test(sectionCode)
    && !NON_BODY_PATH.test(chapterPath)
    && !NON_BODY_PATH.test(sectionPath)
    && !NON_BODY_PATH.test(compactPath)
    && !NON_BODY_CONTENT.test(content)
    && !looksLikeVocabularyList(content)
    && !looksLikePronunciationList(content)
    && !content.includes('【教材目录】')
}

function evidenceSnippet(content) {
  const normalized = cleanText(content)
    .replace(/^[#*\-\d.\s]+/, '')
  return normalized.slice(0, 72)
}

function contentTarget(chunk, position) {
  const metadata = chunk.metadata
  const pageStart = Number(metadata.pageStart)
  const pageEnd = Number.isInteger(metadata.pageEnd) && metadata.pageEnd >= pageStart
    ? Number(metadata.pageEnd)
    : pageStart
  return {
    position,
    chunkId: chunk.id,
    chunkIndex: chunk.chunkIndex,
    chapterPath: cleanText(metadata.chapterPath),
    sectionPath: cleanText(metadata.sectionPath),
    sectionCode: cleanText(metadata.sectionCode),
    pageRange: { start: pageStart, end: pageEnd },
    goldenEvidenceText: evidenceSnippet(chunk.content),
  }
}

function selectContentTargets(chunks) {
  const candidates = chunks
    .filter(isBodyChunk)
    .sort((left, right) => (
      Number(left.metadata.pageStart) - Number(right.metadata.pageStart)
      || Number(left.chunkIndex) - Number(right.chunkIndex)
    ))
  if (candidates.length < 3) {
    throw new Error(`CONTENT_TARGETS_MISSING:expected>=3:actual=${candidates.length}`)
  }
  const indices = [0, Math.floor((candidates.length - 1) / 2), candidates.length - 1]
  if (new Set(indices).size !== 3) throw new Error('CONTENT_TARGETS_NOT_DISTINCT')
  return ['FIRST', 'MIDDLE', 'LAST'].map((position, index) => (
    contentTarget(candidates[indices[index]], position)
  ))
}

function commonAssertions(book, target = null, sourceMatchPolicy = 'EXACT_CHUNK_PAGE') {
  return {
    documentId: book.sourceDocumentId,
    knowledgeBaseId: book.knowledgeBaseId,
    fileHash: book.fileHash,
    chunkId: target?.chunkId || null,
    chunkIndex: target?.chunkIndex ?? null,
    sectionCode: target?.sectionCode || null,
    chapterPath: target?.chapterPath || null,
    sectionPath: target?.sectionPath || null,
    pageRange: target?.pageRange || null,
    goldenEvidenceText: target?.goldenEvidenceText || null,
    sourceClick: {
      required: Boolean(target),
      mustOpenOriginal: Boolean(target),
      matchPolicy: target ? sourceMatchPolicy : null,
    },
  }
}

function contentQuestion(book, target) {
  const label = { FIRST: '开头', MIDDLE: '中段', LAST: '末尾' }[target.position]
  return {
    id: `doc-${book.sourceDocumentId}-content-${target.position.toLowerCase()}`,
    type: `CONTENT_${target.position}`,
    prompt: `请只根据《${book.fileName}》回答：教材${label}的“${target.sectionPath}”中，原文是怎样说明“${target.goldenEvidenceText}”的？请概括原文要点，并给出可点击的教材来源。`,
    assertions: commonAssertions(book, target, 'SAME_SECTION'),
    coveredByContinuousTurn: target.position === 'MIDDLE' ? 3 : null,
  }
}

function buildSupplementalBookPlan(book, targets) {
  if (!Array.isArray(targets) || targets.length !== 3) throw new Error('CONTENT_TARGETS_INVALID')
  const [first, middle, last] = targets
  const contentQuestions = [first, middle, last].map(target => contentQuestion(book, target))
  const continuousQuestions = [
    {
      id: `doc-${book.sourceDocumentId}-context-01`,
      type: 'CONTEXT_FULL_OUTLINE',
      prompt: `请完整列出《${book.fileName}》的全部根级目录和全部小节。`,
      assertions: commonAssertions(book),
    },
    {
      id: `doc-${book.sourceDocumentId}-context-02`,
      type: 'CONTEXT_PARENT_FOLLOWUP',
      prompt: `其中“${middle.chapterPath}”一共有哪些小节？请按教材顺序完整列出。`,
      assertions: commonAssertions(book),
    },
    {
      id: `doc-${book.sourceDocumentId}-context-03`,
      type: 'CONTEXT_CONTENT_FOLLOWUP',
      prompt: `刚才这一章中“${middle.sectionPath}”的教材原文讲了什么？请只根据教材概括。`,
      assertions: commonAssertions(book, middle, 'SAME_SECTION'),
    },
    {
      id: `doc-${book.sourceDocumentId}-context-04`,
      type: 'CONTEXT_SOURCE_FOLLOWUP',
      prompt: '请告诉我刚才这段内容属于哪个父节点、章节编号和 PDF 物理页范围，并给出可点击的原文来源。',
      // 追问需要证明“刚才这一节”的来源可打开；模型可合理地列出该节的
      // 多个支撑页，因此不能错误限定为首轮采样到的单一 chunk。
      assertions: commonAssertions(book, middle, 'SAME_SECTION'),
    },
  ]
  return {
    canonicalDocumentId: book.canonicalDocumentId,
    sourceDocumentId: book.sourceDocumentId,
    knowledgeBaseId: book.knowledgeBaseId,
    fileHash: book.fileHash,
    fileName: book.fileName,
    contentQuestions,
    continuousDialogue: {
      sessionMode: 'CONTINUOUS_FIXED_4_TURNS',
      questions: continuousQuestions,
    },
  }
}

async function generateSupplementalPlan(client, basePlan) {
  const books = []
  for (const book of basePlan.books) {
    const chunks = await client.knowledgeChunk.findMany({
      where: { documentId: book.sourceDocumentId },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true, chunkIndex: true, content: true, metadata: true },
    })
    books.push(buildSupplementalBookPlan(book, selectContentTargets(chunks)))
  }
  if (books.length !== 84) throw new Error(`SUPPLEMENTAL_BOOK_COUNT_INVALID:${books.length}`)
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    coverage: {
      perTextbook: ['CONTENT_FIRST', 'CONTENT_MIDDLE', 'CONTENT_LAST', 'CONTINUOUS_FIXED_4_TURNS'],
      executionPolicy: '首、末正文独立提问；中段正文由四轮连续对话第 3 轮覆盖，每本实际执行 6 问',
    },
    summary: {
      uniqueTextbookCount: books.length,
      contentCoverageItemsPerTextbook: 3,
      continuousTurnsPerTextbook: 4,
      uniqueExecutionQuestionsPerTextbook: 6,
      totalExecutionQuestionCount: books.length * 6,
    },
    books,
  }
}

async function main() {
  const basePath = path.resolve(process.argv[process.argv.indexOf('--base') + 1] || path.resolve(__dirname, '../reports/textbook-acceptance-plan-84-books-8-plus-4.json'))
  const outputPath = path.resolve(process.argv[process.argv.indexOf('--output') + 1] || path.resolve(__dirname, '../reports/textbook-content-context-plan-84-books.json'))
  const basePlan = JSON.parse(fs.readFileSync(basePath, 'utf8'))
  const { PrismaClient } = require('@prisma/client')
  const client = new PrismaClient()
  try {
    const plan = await generateSupplementalPlan(client, basePlan)
    fs.mkdirSync(path.dirname(outputPath), { recursive: true })
    fs.writeFileSync(outputPath, `${JSON.stringify(plan, null, 2)}\n`, 'utf8')
    process.stdout.write(`${JSON.stringify({ outputPath, ...plan.summary })}\n`)
  } finally {
    await client.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.stack || error.message)
    process.exitCode = 1
  })
}

module.exports = {
  buildSupplementalBookPlan,
  generateSupplementalPlan,
  selectContentTargets,
}
