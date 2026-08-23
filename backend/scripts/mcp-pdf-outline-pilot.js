#!/usr/bin/env node

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')

const EXPECTED = {
  roots: [
    '第一单元',
    '第二单元',
    '第三单元',
    '第四单元',
    '第五单元',
    '第六单元',
    '第七单元',
  ],
  sections: [
    '草原', '丁香结', '诗词三首', '热爱生活热爱写作', '语文园地', '有朋自远方来',
    '七律长征', '狼牙山五壮士', '开国大典', '我的战友邱少云', '多彩的活动', '语文园地',
    '竹节人', '宇宙生命之谜', '故宫博物院', '古代诗歌三首', '让生活更美好', '语文园地',
    '桥', '穷人', '金色的鱼钩', '笔尖流出的故事', '语文园地', '童年消除与经典的隔膜',
    '灯光', '盼', '小站', '写感受最深的人或事', '语文园地',
    '阅读革命传统作品', '毛主席在花山', '十里长街送总理', '飞夺泸定桥', '囚歌',
    '举办阅读分享会', '编辑诗集',
    '表里的生物', '真理诞生于一百个问号之后', '他们那时候多有趣啊', '文言文二则',
    '插上科学的翅膀', '语文园地', '课外古诗词诵读',
  ],
}

function normalize(value) {
  return String(value)
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function inOrder(haystack, needles) {
  let cursor = -1
  for (const needle of needles) {
    const next = haystack.indexOf(normalize(needle), cursor + 1)
    if (next < 0) return false
    cursor = next
  }
  return true
}

function countOccurrences(haystack, needle) {
  let count = 0
  let cursor = 0
  while (cursor < haystack.length) {
    const next = haystack.indexOf(needle, cursor)
    if (next < 0) break
    count += 1
    cursor = next + needle.length
  }
  return count
}

function missingOccurrences(haystack, expectedItems) {
  const required = new Map()
  for (const item of expectedItems) {
    const normalized = normalize(item)
    const entry = required.get(normalized) || { label: item, count: 0 }
    entry.count += 1
    required.set(normalized, entry)
  }
  const missing = []
  for (const [normalized, entry] of required) {
    const missingCount = Math.max(0, entry.count - countOccurrences(haystack, normalized))
    for (let index = 0; index < missingCount; index += 1) missing.push(entry.label)
  }
  return missing
}

function scoreAnswer(answer, pdfText) {
  const normalizedAnswer = normalize(answer)
  const normalizedPdf = normalize(pdfText)
  const fixtureMissingFromPdf = [
    ...missingOccurrences(normalizedPdf, EXPECTED.roots),
    ...missingOccurrences(normalizedPdf, EXPECTED.sections),
  ]
  if (fixtureMissingFromPdf.length > 0) {
    throw new Error(`Pilot标准项未在原PDF目录中找到：${fixtureMissingFromPdf.join('、')}`)
  }

  const missingRoots = missingOccurrences(normalizedAnswer, EXPECTED.roots)
  const missingSections = missingOccurrences(normalizedAnswer, EXPECTED.sections)
  const rootsComplete = missingRoots.length === 0
  const sectionsComplete = missingSections.length === 0
  const orderingAccurate = inOrder(normalizedAnswer, EXPECTED.roots)
  const score = Math.round((
    (EXPECTED.roots.length - missingRoots.length) / EXPECTED.roots.length * 40
    + (EXPECTED.sections.length - missingSections.length) / EXPECTED.sections.length * 50
    + (orderingAccurate ? 10 : 0)
  ) * 10) / 10

  return {
    verdict: rootsComplete && sectionsComplete && orderingAccurate ? 'PASS' : 'FAIL',
    score,
    chapterCompleteness: `${EXPECTED.roots.length - missingRoots.length}/${EXPECTED.roots.length}`,
    sectionCompleteness: `${EXPECTED.sections.length - missingSections.length}/${EXPECTED.sections.length}`,
    orderingAccurate,
    missingRoots,
    missingSections,
  }
}

function latestAnswer(ledgerPath, documentId) {
  const records = fs.readFileSync(ledgerPath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line))
    .filter(record => (
      record.documentId === documentId
      && record.event === 'QUESTION_ATTEMPT'
      && record.evidence?.questionType === 'CONTEXT_FULL_OUTLINE'
    ))
  const answer = records.at(-1)?.evidence?.answer
  if (!answer) throw new Error(`逐题账本中找不到教材 ${documentId} 的完整目录回答`)
  return answer
}

function main() {
  const pdfPath = process.argv[2]
  const ledgerPath = process.argv[3]
  const documentId = Number(process.argv[4])
  if (!pdfPath || !ledgerPath || !Number.isInteger(documentId)) {
    throw new Error('用法：node mcp-pdf-outline-pilot.js <原PDF> <逐题账本> <documentId>')
  }

  const pdfText = execFileSync('pdftotext', [
    '-f', '1',
    '-l', '12',
    '-layout',
    pdfPath,
    '-',
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
  const answer = latestAnswer(ledgerPath, documentId)
  const deliberatelyIncomplete = answer.replace(/第二单元[\s\S]*?(?=第三单元)/, '')

  process.stdout.write(`${JSON.stringify({
    schemaVersion: 1,
    source: {
      kind: 'ORIGINAL_PDF_VIA_MCP',
      pagesRead: '1-12',
      documentId,
    },
    controls: {
      currentWebsiteAnswer: scoreAnswer(answer, pdfText),
      deliberatelyMissingSecondUnit: scoreAnswer(deliberatelyIncomplete, pdfText),
    },
  }, null, 2)}\n`)
}

try {
  main()
} catch (error) {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
}
