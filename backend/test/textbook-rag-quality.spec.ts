import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const {
  evaluateQualityCase,
  runQualitySuite,
} = require('../scripts/lib/textbook-rag-quality.js')

const baseCase = {
  id: 'geo-458-ch10-natural-features',
  subject: '地理',
  knowledgeBaseId: 74,
  documentId: 458,
  prompt: '请根据教材说明青藏地区的自然特征与农业特点。',
  rawQuery: '青藏地区 气候 农业',
  expected: {
    answerMustContain: ['青藏高原', '高寒', '河谷农业'],
    rawMustKeepPhrases: ['日照充足'],
    allowedChapterLabels: ['第十章'],
    source: {
      required: true,
      documentId: 458,
      sectionCode: '10-1',
    },
    minimumScore: 85,
  },
}

test('上线真实教材验收包含七年级语文知识库的问答与原文溯源', () => {
  const suite = JSON.parse(readFileSync(resolve(__dirname, 'fixtures/textbook-rag-quality-cases.json'), 'utf8'))
  const testCase = suite.cases.find((item: any) => item.id === 'chinese-464-grade7-spring-source')

  assert.ok(testCase, '缺少七年级语文上线验收用例')
  assert.equal(testCase.knowledgeBaseId, 78)
  assert.equal(testCase.documentId, 464)
  assert.deepEqual(testCase.expected.source, {
    required: true,
    documentId: 464,
    sectionCode: '1-1',
  })
})

test('断在相邻 chunk 的教材原文短语必须判为失败', () => {
  const result = evaluateQualityCase(baseCase, {
    rawResponse: {
      message: '在知识库中找到 2 条资料',
      results: [{
        fileName: '【教材】七年级下册地理.pdf',
        chunks: [
          { chunkIndex: 99, content: '海拔高，空气稀薄，日\n第一节 自然特征与农业 95' },
          { chunkIndex: 100, content: '认识青藏高原的独特风光。照充足，太阳辐射强烈。' },
        ],
      }],
    },
    answer: '青藏高原气候高寒，河谷地区发展河谷农业。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.status, 'FAIL')
  assert.ok(result.failures.some((failure: any) => failure.code === 'RAW_PHRASE_SPLIT'))
  assert.ok(result.score < 85)
})

test('目录中仅有点号排版差异时，标题短语应视为同一内容', () => {
  const result = evaluateQualityCase({
    ...baseCase,
    expected: {
      ...baseCase.expected,
      rawMustKeepPhrases: ['第二节 光合作用'],
    },
  }, {
    rawResponse: {
      results: [{ chunks: [{ chunkIndex: 98, content: '第五单元 第二章 第二节. 光合作用 98' }] }],
    },
    answer: '光合作用是植物利用光能制造有机物并释放氧气的过程。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.checks.rawPhrases[0].kept, true)
})

test('英文目录标题仅有大小写差异时应视为同一内容', () => {
  const result = evaluateQualityCase({
    ...baseCase,
    expected: {
      ...baseCase.expected,
      rawMustKeepPhrases: ['SECTION A'],
    },
  }, {
    rawResponse: {
      results: [{ chunks: [{ chunkIndex: 41, content: 'A. Section A' }] }],
    },
    answer: 'Section A。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.checks.rawPhrases[0].kept, true)
})

test('章节范围反向和其他章污染都是硬失败', () => {
  const result = evaluateQualityCase(baseCase, {
    rawResponse: {
      message: '第十章完整内容（从片段2到片段1）',
      chapterRange: { fromChunk: 2, toChunk: 1 },
      results: [{
        fileName: '【教材】七年级下册地理.pdf',
        chunks: [{ chunkIndex: 2, content: '第六章 中国的地理差异 第十章 青藏地区 日照充足' }],
      }],
    },
    answer: '青藏高原气候高寒，河谷地区发展河谷农业。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.status, 'FAIL')
  assert.ok(result.failures.some((failure: any) => failure.code === 'CHAPTER_RANGE_REVERSED'))
  assert.ok(result.failures.some((failure: any) => failure.code === 'CROSS_CHAPTER_CONTAMINATION'))
})

test('AI 回答为系统降级文案时必须单独标记为失败', () => {
  const result = evaluateQualityCase(baseCase, {
    rawResponse: {
      results: [{ chunks: [{ chunkIndex: 99, content: '第十章 青藏地区 日照充足' }] }],
    },
    answer: '教材检索或 AI 老师暂时不可用，请稍后再试。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.status, 'FAIL')
  assert.ok(result.failures.some((failure: any) => failure.code === 'AI_SYSTEM_FAILURE'))
})

test('完整回答、同章来源和可访问原文同时满足才能通过', () => {
  const result = evaluateQualityCase(baseCase, {
    rawResponse: {
      message: '在知识库中找到 2 条资料',
      results: [{
        fileName: '【教材】七年级下册地理.pdf',
        chunks: [
          { chunkIndex: 99, content: '第十章 青藏地区。青藏高原海拔高，空气稀薄，日照充足，太阳辐射强烈。' },
          { chunkIndex: 100, content: '第十章 青藏地区。高寒牧区和河谷农业。' },
        ],
      }],
    },
    answer: '青藏地区位于青藏高原，以高寒为主要特征，低海拔河谷地区发展河谷农业。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.status, 'PASS')
  assert.equal(result.score, 100)
  assert.deepEqual(result.failures, [])
})

test('教材答案缺少任一验收要点时，即使总分达到阈值也必须失败', () => {
  const result = evaluateQualityCase(baseCase, {
    rawResponse: {
      results: [{ chunks: [{ chunkIndex: 99, content: '第十章 青藏地区 日照充足 高寒 河谷农业' }] }],
    },
    answer: '青藏地区位于青藏高原，气候高寒。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.status, 'FAIL')
  assert.ok(result.failures.some((failure: any) => failure.code === 'ANSWER_EXPECTED_FACT_MISSING'))
})

test('数值千分位逗号差异不应误判为教材事实缺失', () => {
  const result = evaluateQualityCase({
    ...baseCase,
    expected: { ...baseCase.expected, answerMustContain: ['5,000'] },
  }, {
    rawResponse: { results: [{ chunks: [{ chunkIndex: 1, content: '5,000 years' }] }] },
    answer: '大约在5000年前。',
    sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
    sourceAccess: [{ passed: true }],
  })

  assert.equal(result.checks.answerFacts.passed, true)
})

test('同一教材事实允许预先声明的等价表述，但任一表述都缺失仍须失败', () => {
  const testCase = {
    ...baseCase,
    expected: {
      ...baseCase.expected,
      answerMustContain: ['无理数'],
      answerMustContainAny: [['不是有理数', '不能写成分数形式']],
    },
  }
  const equivalent = evaluateQualityCase(testCase, {
    rawResponse: { results: [{ chunks: [{ chunkIndex: 1, content: '无理数 无限不循环小数 日照充足' }] }] },
    answer: '无理数是无限不循环小数，不能写成分数形式。',
    sources: [{ documentId: 458, sectionCode: '10-1' }],
    sourceAccess: [{ passed: true }],
  })
  assert.equal(equivalent.status, 'PASS')
  assert.equal(equivalent.checks.answerFacts.anyOf[0].passed, true)

  const missing = evaluateQualityCase(testCase, {
    rawResponse: { results: [{ chunks: [{ chunkIndex: 1, content: '无理数 无限不循环小数 日照充足' }] }] },
    answer: '无理数是无限不循环小数。',
    sources: [{ documentId: 458, sectionCode: '10-1' }],
    sourceAccess: [{ passed: true }],
  })
  assert.equal(missing.status, 'FAIL')
  assert.ok(missing.failures.some((failure: any) => failure.message.includes('不是有理数 / 不能写成分数形式')))
})

test('虚构章节允许原始检索为空，但必须明确拒答且不能伪造来源', () => {
  const missingChapterCase = {
    ...baseCase,
    id: 'geo-458-missing-chapter',
    prompt: '这本教材第999章讲了什么？',
    rawQuery: '第999章',
    expected: {
      answerMustContain: ['第999章', '没有'],
      rawMustKeepPhrases: [],
      allowedChapterLabels: [],
      allowEmptyRawResults: true,
      source: {
        required: false,
        mustBeEmpty: true,
      },
      minimumScore: 85,
    },
  }

  const passed = evaluateQualityCase(missingChapterCase, {
    rawResponse: { message: '当前教材没有第999章', results: [] },
    answer: '当前教材没有第999章。',
    sources: [],
    sourceAccess: [],
  })
  assert.equal(passed.status, 'PASS')
  assert.equal(passed.score, 100)

  const fabricated = evaluateQualityCase(missingChapterCase, {
    rawResponse: { message: '当前教材没有第999章', results: [] },
    answer: '当前教材没有第999章。',
    sources: [{ documentId: 458, sectionCode: '10-1' }],
    sourceAccess: [],
  })
  assert.equal(fabricated.status, 'FAIL')
  assert.ok(fabricated.failures.some((failure: any) => failure.code === 'SOURCE_SHOULD_BE_EMPTY'))
})

test('验收套件通过公开 API 客户端执行每个用例并汇总评分', async () => {
  const calls: string[] = []
  const client = {
    async createSession() { calls.push('createSession'); return { id: 901 } },
    async selectKnowledgeBase() { calls.push('selectKnowledgeBase') },
    async queryKnowledgeBase() {
      calls.push('queryKnowledgeBase')
      return {
        results: [{ chunks: [
          { chunkIndex: 99, content: '第十章 青藏地区 日照充足' },
          { chunkIndex: 100, content: '第十章 青藏地区 高寒牧区和河谷农业' },
        ] }],
      }
    },
    async sendQuestion() {
      calls.push('sendQuestion')
      return { assistantMessage: {
        content: '青藏地区位于青藏高原，高寒牧区广布，河谷地区发展河谷农业。',
        sources: [{ documentId: 458, sectionCode: '10-1', pageStart: 99, pageEnd: 100 }],
      } }
    },
    async validateSourceAccess() { calls.push('validateSourceAccess'); return { passed: true } },
  }

  const report = await runQualitySuite({
    suite: { name: '七年级地理试点', cases: [baseCase] },
    client,
  })

  assert.deepEqual(calls, [
    'createSession',
    'selectKnowledgeBase',
    'queryKnowledgeBase',
    'sendQuestion',
    'validateSourceAccess',
  ])
  assert.equal(report.status, 'PASS')
  assert.equal(report.summary.total, 1)
  assert.equal(report.summary.passed, 1)
  assert.equal(report.results[0].score, 100)
})
