import * as assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { test } from 'node:test'

const {
  createApiClient,
  loadExecutionPlan,
  runAcceptance,
  sanitizeEvidence,
  fetchWithTimeout,
  expectedSource,
  findMatchingSources,
  isAllowedSupportingSource,
} = require('../scripts/run-cloud-textbook-api-acceptance.js')

const structuralPlanPath = resolve(
  __dirname,
  '../reports/textbook-acceptance-plan-84-books-8-plus-4.json',
)
const contentPlanPath = resolve(
  __dirname,
  '../reports/textbook-content-context-plan-84-books.json',
)

const response = (status: number, body: any, headers: Record<string, string> = {}) => new Response(
  body == null ? null : JSON.stringify(body),
  {
    status,
    headers: {
      ...(body == null ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
  },
)

test('合并计划后每个唯一教材执行 8+4 和去重后的 6 个正文/上下文问题', () => {
  const plan = loadExecutionPlan({
    structuralPlanPath,
    contentPlanPath,
    suite: 'all',
  })

  assert.equal(plan.books.length, 84)
  assert.equal(plan.summary.totalQuestionCount, 1512)
  assert.equal(new Set(plan.books.map((book: any) => book.fileHash)).size, 84)
  assert.ok(plan.books.every((book: any) => book.questionCount === 18))
  assert.ok(plan.books.every((book: any) => book.groups.length === 5))
  assert.ok(plan.books.every((book: any) => (
    book.groups.flatMap((group: any) => group.questions)
      .filter((question: any) => question.type === 'CONTENT_MIDDLE').length === 0
  )))
})

test('默认全量入口固定使用 v5 目录金标准和 v8 过滤后正文计划', () => {
  const plan = loadExecutionPlan({ suite: 'all' })
  const book = plan.books.find((item: any) => item.sourceDocumentId === 441)
  const biologyBook = plan.books.find((item: any) => item.sourceDocumentId === 421)
  const outline = book.groups.find((group: any) => group.key === 'structural-main').questions[0]
  const content = book.groups.find((group: any) => group.key === 'content-first').questions[0]
  const biologyLast = biologyBook.groups.find((group: any) => group.key === 'content-last').questions[0]
  const titles = outline.assertions.outlineNodeSequence.map((node: any) => node.sectionTitle).filter(Boolean)

  assert.ok(titles.includes('女娲补天'))
  assert.ok(titles.includes('我和____过一天'))
  assert.ok(!titles.includes('女娲补夭'))
  assert.equal(content.assertions.sectionCode, '1-1')
  assert.equal(content.assertions.sourceClick.matchPolicy, 'SAME_SECTION')
  assert.match(biologyLast.assertions.goldenEvidenceText, /园林工人/)
  assert.doesNotMatch(biologyLast.assertions.goldenEvidenceText, /绿\s*色\s*印\s*刷|提供照片|致谢/)
})

test('脱敏器递归移除 bearer、密码、JWT 与 access-url ticket', () => {
  const sanitized = sanitizeEvidence({
    password: 'client-secret',
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature',
    url: '/api/student/source-files/458?ticket=raw-ticket-value#page=6',
    nested: ['eyJhbGciOiJIUzI1NiJ9.payload.signature'],
  })

  const serialized = JSON.stringify(sanitized)
  assert.doesNotMatch(serialized, /client-secret|raw-ticket-value|eyJhbGci/)
  assert.match(serialized, /REDACTED/)
  assert.equal(sanitized.password, '[REDACTED]')
})

test('单次云端请求超时会中止并返回可记录错误，不会无限阻塞全量验收', async () => {
  await assert.rejects(
    fetchWithTimeout(
      (_input: string | URL | Request, init: RequestInit = {}) => new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
      }),
      'https://example.invalid/slow',
      {},
      5,
    ),
    /请求超时（5ms）/,
  )
})

test('正文题允许同一教材同一章节的多个支持来源，但不接受相邻章节来源', () => {
  const expected = expectedSource({
    documentId: 394,
    knowledgeBaseId: 56,
    fileHash: 'a'.repeat(64),
    chunkId: 37590,
    sectionCode: '4-3',
    pageRange: { start: 122, end: 122 },
    sourceClick: { required: true, mustOpenOriginal: true, matchPolicy: 'SAME_SECTION' },
  })
  const sameSection = [
    { documentId: 394, knowledgeBaseId: 56, fileHash: 'a'.repeat(64), chunkId: 37584, sectionCode: '4-3', pageStart: 116, pageEnd: 116 },
    { documentId: 394, knowledgeBaseId: 56, fileHash: 'a'.repeat(64), chunkId: 37585, sectionCode: '4-3', pageStart: 117, pageEnd: 117 },
  ]
  const adjacentSection = { documentId: 394, knowledgeBaseId: 56, fileHash: 'a'.repeat(64), chunkId: 37583, sectionCode: '4-2', pageStart: 115, pageEnd: 115 }

  assert.deepEqual(findMatchingSources([...sameSection, adjacentSection], expected), sameSection)
  assert.equal(expected.matchPolicy, 'SAME_SECTION')
  assert.equal(isAllowedSupportingSource(sameSection[0], expected), true)
  assert.equal(isAllowedSupportingSource({ ...sameSection[0], sectionCode: '4' }, expected), true)
  assert.equal(isAllowedSupportingSource({ ...sameSection[0], sectionCode: '0', chunkId: 0 }, expected), true)
  assert.equal(isAllowedSupportingSource(adjacentSection, expected), false)
  assert.equal(isAllowedSupportingSource({ ...sameSection[0], documentId: 999 }, expected), false)
})

test('正文精确来源以文件哈希、章节和物理页为稳定身份，不因重建后的 chunkId 变化误报', () => {
  const expected = expectedSource({
    documentId: 439,
    knowledgeBaseId: 63,
    fileHash: 'c'.repeat(64),
    chunkId: 49668,
    sectionCode: '12',
    pageRange: { start: 120, end: 120 },
    sourceClick: { required: true, mustOpenOriginal: true },
  })
  const rebuiltChunkSource = {
    documentId: 439,
    knowledgeBaseId: 63,
    fileHash: 'c'.repeat(64),
    chunkId: 50580,
    sectionCode: '12',
    pageStart: 120,
    pageEnd: 120,
  }
  const wrongPageSource = { ...rebuiltChunkSource, pageStart: 121, pageEnd: 121 }

  assert.deepEqual(findMatchingSources([rebuiltChunkSource], expected), [rebuiltChunkSource])
  assert.deepEqual(findMatchingSources([wrongPageSource], expected), [])
})

test('目录题验证同一教材的目录快照与可打开原文，不强绑目录印刷页', () => {
  const expected = expectedSource({
    documentId: 414,
    knowledgeBaseId: 59,
    fileHash: 'b'.repeat(64),
    pageRange: { start: 4, end: 4 },
    sourceClick: { required: true, mustOpenOriginal: true },
  }, 'FULL_OUTLINE_AND_STATS')
  const source = {
    documentId: 414,
    knowledgeBaseId: 59,
    fileHash: 'b'.repeat(64),
    chunkId: 0,
    pageStart: 15,
    pageEnd: 134,
  }

  assert.equal(expected.matchPolicy, 'OUTLINE_DOCUMENT')
  assert.deepEqual(findMatchingSources([source], expected), [source])
})

test('来源 access-url 的瞬时网络失败会有限重试，不重发模型问答', async () => {
  let accessCalls = 0
  const client = createApiClient({
    baseUrl: 'https://example.invalid',
    accessToken: 'test-token',
    fetchImpl: async (input: string | URL | Request) => {
      const url = String(input)
      if (url.includes('/access-url')) {
        accessCalls += 1
        if (accessCalls === 1) throw new TypeError('fetch failed')
        return response(200, { data: { url: '/api/student/source-files/394?ticket=short-ticket' } })
      }
      if (url.includes('/api/student/source-files/394')) {
        return new Response(new Uint8Array([0x25]), {
          status: 206,
          headers: { 'content-type': 'application/pdf', etag: `"sha256-${'a'.repeat(64)}"` },
        })
      }
      throw new Error(`unexpected URL: ${url}`)
    },
  })

  const access = await client.validateSourceAccess({
    documentId: 394,
    fileHash: 'a'.repeat(64),
    documentName: '教材.pdf',
    pageStart: 122,
  }, 122)

  assert.equal(accessCalls, 2)
  assert.equal(access.passed, true)
})

test('通过学生 API 留下 append-only 证据，验证精确来源和原文 Range 响应且不落 ticket', async (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'cloud-textbook-acceptance-'))
  const ledgerPath = resolve(dir, 'attempts.jsonl')
  const summaryPath = resolve(dir, 'summary.json')
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const calls: Array<{ url: string; method: string; body?: any }> = []
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    const method = init.method || 'GET'
    calls.push({
      url,
      method,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    })
    if (url.endsWith('/api/student-v2/sessions') && method === 'POST') {
      return response(201, { code: 201, message: '操作成功', data: { id: 701, subject: '语文' } })
    }
    if (url.endsWith('/api/student-v2/sessions/701/knowledge-base')) {
      return response(200, { code: 200, message: '操作成功', data: { knowledgeBaseId: 73, knowledgeBaseName: '九年级语文' } })
    }
    if (url.endsWith('/api/student-v2/sessions/701/messages')) {
      return response(201, {
        code: 201,
        message: '操作成功',
        data: {
          assistantMessage: {
            id: 9002,
            sessionId: 701,
            role: 'assistant',
            content: '这段原文说明了测试要点。[S1]',
            sources: [{
              citationLabel: 'S1',
              knowledgeBaseId: 73,
              documentId: 479,
              chunkId: 12345,
              documentName: '【教材】九年级语文.pdf',
              fileHash: 'a'.repeat(64),
              chapter: '第一单元',
              section: '第一单元 / 1 沁园春·雪',
              sectionCode: '1-1',
              pageStart: 9,
              pageEnd: 10,
              snippet: '原文证据',
            }],
            sequence: 2,
          },
          queryDetail: { queryPerformed: true, retrievalMode: 'semantic' },
        },
      })
    }
    if (url.includes('/api/student/sources/479/access-url')) {
      return response(200, {
        code: 200,
        message: '操作成功',
        data: {
          url: '/api/student/source-files/479?ticket=super-secret-ticket',
          expiresInSeconds: 300,
        },
      })
    }
    if (url.includes('/api/student/source-files/479?ticket=super-secret-ticket')) {
      return new Response(new Uint8Array([0x25]), {
        status: 206,
        headers: {
          'content-type': 'application/pdf',
          etag: `"sha256-${'a'.repeat(64)}"`,
          'accept-ranges': 'bytes',
          'content-range': 'bytes 0-0/100',
          'content-disposition': "inline; filename*=UTF-8''book.pdf",
        },
      })
    }
    throw new Error(`unexpected request: ${method} ${url}`)
  }

  const executionPlan = {
    schemaVersion: 1,
    summary: { uniqueTextbookCount: 1, totalQuestionCount: 1 },
    books: [{
      sourceDocumentId: 479,
      canonicalDocumentId: 479,
      knowledgeBaseId: 73,
      subjectLabel: '语文',
      fileHash: 'a'.repeat(64),
      fileName: '【教材】九年级语文.pdf',
      questionCount: 1,
      groups: [{
        key: 'content-first',
        mode: 'INDEPENDENT',
        questions: [{
          id: 'doc-479-content-first',
          type: 'CONTENT_FIRST',
          order: 1,
          prompt: '请概括这段教材原文。',
          assertions: {
            documentId: 479,
            knowledgeBaseId: 73,
            fileHash: 'a'.repeat(64),
            chunkId: 12345,
            sectionCode: '1-1',
            chapterPath: '第一单元',
            sectionPath: '第一单元 / 1 沁园春·雪',
            pageRange: { start: 9, end: 10 },
            goldenEvidenceText: '原文证据',
            sourceClick: { required: true, mustOpenOriginal: true },
          },
        }],
      }],
    }],
  }

  const summary = await runAcceptance({
    baseUrl: 'https://example.invalid',
    accessToken: 'secret-bearer-token',
    executionPlan,
    ledgerPath,
    summaryPath,
    fetchImpl,
    runId: 'unit-run',
    delayMs: 0,
  })

  const ledger = readFileSync(ledgerPath, 'utf8')
  assert.equal(summary.status, 'PASS', JSON.stringify(summary, null, 2))
  assert.equal(summary.books[0].status, 'PASSED')
  assert.equal(summary.books[0].sessionIds[0], 701, ledger)
  assert.deepEqual(calls.map((call) => call.method), ['POST', 'PATCH', 'POST', 'GET', 'GET'])
  assert.equal(calls[4].url.includes('super-secret-ticket'), true)

  assert.doesNotMatch(ledger, /secret-bearer-token|super-secret-ticket/)
  assert.match(ledger, /ticket=REDACTED/)
  const events = ledger.trim().split('\n').map((line) => JSON.parse(line))
  assert.deepEqual(events.map((event) => event.event), ['SESSION_CREATED', 'QUESTION_ATTEMPT'])
  assert.equal(events[1].status, 'PASSED')
  assert.equal(events[1].evidence.sources[0].chunkId, 12345)
  assert.equal(events[1].evidence.sourceAccess[0].fileResponse.status, 206)
  assert.equal(events[1].evidence.sourceAccess[0].sanitizedUrl.includes('#page=9'), true)
})

test('开启首错即停时不再创建下一本教材的会话', async (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'cloud-textbook-stop-first-'))
  const ledgerPath = resolve(dir, 'attempts.jsonl')
  const summaryPath = resolve(dir, 'summary.json')
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  let requestCount = 0
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    requestCount += 1
    const url = String(input)
    const method = init.method || 'GET'
    if (url.endsWith('/api/student-v2/sessions') && method === 'POST') {
      return response(201, { data: { id: 801, subject: '化学' } })
    }
    if (url.endsWith('/api/student-v2/sessions/801/knowledge-base')) {
      return response(200, { data: { knowledgeBaseId: 56 } })
    }
    if (url.endsWith('/api/student-v2/sessions/801/messages')) {
      return response(201, {
        data: {
          assistantMessage: { id: 1, content: '回答存在，但没有教材来源。', sources: [] },
          queryDetail: { queryPerformed: true },
        },
      })
    }
    throw new Error(`unexpected request: ${method} ${url}`)
  }
  const makeBook = (documentId: number) => ({
    sourceDocumentId: documentId,
    canonicalDocumentId: documentId,
    knowledgeBaseId: 56,
    subjectLabel: '化学',
    fileHash: String(documentId).padStart(64, '0'),
    fileName: `教材-${documentId}.pdf`,
    questionCount: 1,
    groups: [{
      key: 'content-first',
      mode: 'INDEPENDENT',
      questions: [{
        id: `q-${documentId}`,
        type: 'CONTENT_FIRST',
        order: 1,
        prompt: '请回答并给出来源。',
        assertions: {
          documentId,
          knowledgeBaseId: 56,
          fileHash: String(documentId).padStart(64, '0'),
          sectionCode: '1-1',
          sourceClick: { required: true, mustOpenOriginal: true, matchPolicy: 'SAME_SECTION' },
        },
      }],
    }],
  })

  const summary = await runAcceptance({
    baseUrl: 'https://example.invalid',
    accessToken: 'secret',
    executionPlan: {
      schemaVersion: 1,
      summary: { uniqueTextbookCount: 2, totalQuestionCount: 2 },
      books: [makeBook(394), makeBook(395)],
    },
    ledgerPath,
    summaryPath,
    fetchImpl,
    delayMs: 0,
    stopOnFirstFailure: true,
  })

  assert.equal(requestCount, 3)
  assert.deepEqual(summary.counts, { PASSED: 0, FAILED: 1, IN_PROGRESS: 0, NOT_STARTED: 1 })
})

test('完整通过的 group 再次运行时不发请求，并从 append-only ledger 重建每本状态', async (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'cloud-textbook-resume-'))
  const ledgerPath = resolve(dir, 'attempts.jsonl')
  const summaryPath = resolve(dir, 'summary.json')
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const book = {
    sourceDocumentId: 479,
    canonicalDocumentId: 479,
    knowledgeBaseId: 73,
    subjectLabel: '语文',
    fileHash: 'a'.repeat(64),
    fileName: '【教材】九年级语文.pdf',
    questionCount: 1,
    groups: [{
      key: 'content-first',
      mode: 'INDEPENDENT',
      questions: [{ id: 'q1', type: 'CONTENT_FIRST', order: 1, prompt: '问题', assertions: {} }],
    }],
  }
  writeFileSync(ledgerPath, [
    JSON.stringify({ event: 'SESSION_CREATED', documentId: 479, groupKey: 'content-first', epoch: 1, sessionId: 701 }),
    JSON.stringify({ event: 'QUESTION_ATTEMPT', documentId: 479, groupKey: 'content-first', epoch: 1, sessionId: 701, questionId: 'q1', status: 'PASSED' }),
    '',
  ].join('\n'))

  let requestCount = 0
  const summary = await runAcceptance({
    baseUrl: 'https://example.invalid',
    accessToken: 'unused',
    executionPlan: {
      schemaVersion: 1,
      summary: { uniqueTextbookCount: 1, totalQuestionCount: 1 },
      books: [book],
    },
    ledgerPath,
    summaryPath,
    fetchImpl: async () => {
      requestCount += 1
      throw new Error('should not call API')
    },
    runId: 'resume-run',
    delayMs: 0,
  })

  assert.equal(requestCount, 0)
  assert.equal(summary.status, 'PASS')
  assert.equal(summary.books[0].status, 'PASSED')
  assert.equal(readFileSync(ledgerPath, 'utf8').trim().split('\n').length, 2)
})

test('连续会话有完整 PASS 前缀时使用原 session 从下一题续跑', async (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'cloud-textbook-prefix-resume-'))
  const ledgerPath = resolve(dir, 'attempts.jsonl')
  const summaryPath = resolve(dir, 'summary.json')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const questions = [
    { id: 'q1', type: 'CONTEXT_FULL_OUTLINE', order: 1, prompt: '第一题', assertions: {} },
    { id: 'q2', type: 'CONTEXT_PARENT_FOLLOWUP', order: 2, prompt: '第二题', assertions: {} },
  ]
  const book = {
    sourceDocumentId: 479,
    canonicalDocumentId: 479,
    knowledgeBaseId: 73,
    subjectLabel: '语文',
    fileHash: 'a'.repeat(64),
    fileName: '【教材】九年级语文.pdf',
    questionCount: 2,
    groups: [{ key: 'content-context', mode: 'CONTINUOUS_FIXED_4_TURNS', questions }],
  }
  writeFileSync(ledgerPath, [
    JSON.stringify({ event: 'SESSION_CREATED', documentId: 479, groupKey: 'content-context', epoch: 1, sessionId: 701 }),
    JSON.stringify({ event: 'QUESTION_ATTEMPT', documentId: 479, groupKey: 'content-context', epoch: 1, sessionId: 701, questionId: 'q1', status: 'PASSED' }),
    '',
  ].join('\n'))

  const calls: string[] = []
  const summary = await runAcceptance({
    baseUrl: 'https://example.invalid',
    accessToken: 'unused',
    executionPlan: {
      schemaVersion: 1,
      summary: { uniqueTextbookCount: 1, totalQuestionCount: 2 },
      books: [book],
    },
    ledgerPath,
    summaryPath,
    fetchImpl: async (input: string | URL | Request, init: RequestInit = {}) => {
      calls.push(`${init.method || 'GET'} ${String(input)}`)
      assert.equal(String(input).endsWith('/api/student-v2/sessions/701/messages'), true)
      assert.equal(JSON.parse(String(init.body)).content, '第二题')
      return response(201, {
        assistantMessage: { id: 3, sessionId: 701, content: '这是第二轮的完整回答。', sources: [] },
        queryDetail: { queryPerformed: true },
      })
    },
    runId: 'prefix-resume-run',
    delayMs: 0,
  })

  assert.equal(summary.status, 'PASS')
  assert.equal(summary.books[0].sessionIds[0], 701)
  assert.equal(calls.length, 1)
  assert.equal(readFileSync(ledgerPath, 'utf8').trim().split('\n').length, 3)
})

test('上一 epoch 任一题失败时创建新 session，从连续会话第一题重放', async (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'cloud-textbook-failed-replay-'))
  const ledgerPath = resolve(dir, 'attempts.jsonl')
  const summaryPath = resolve(dir, 'summary.json')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const questions = [
    { id: 'q1', type: 'CONTEXT_FULL_OUTLINE', order: 1, prompt: '重放第一题', assertions: {} },
    { id: 'q2', type: 'CONTEXT_PARENT_FOLLOWUP', order: 2, prompt: '重放第二题', assertions: {} },
  ]
  const book = {
    sourceDocumentId: 479,
    canonicalDocumentId: 479,
    knowledgeBaseId: 73,
    subjectLabel: '语文',
    fileHash: 'a'.repeat(64),
    fileName: '【教材】九年级语文.pdf',
    questionCount: 2,
    groups: [{ key: 'content-context', mode: 'CONTINUOUS_FIXED_4_TURNS', questions }],
  }
  writeFileSync(ledgerPath, [
    JSON.stringify({ event: 'SESSION_CREATED', documentId: 479, groupKey: 'content-context', epoch: 1, sessionId: 701 }),
    JSON.stringify({ event: 'QUESTION_ATTEMPT', documentId: 479, groupKey: 'content-context', epoch: 1, sessionId: 701, questionId: 'q1', status: 'FAILED' }),
    '',
  ].join('\n'))

  const prompts: string[] = []
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    if (url.endsWith('/api/student-v2/sessions') && init.method === 'POST') return response(201, { id: 702 })
    if (url.endsWith('/api/student-v2/sessions/702/knowledge-base')) return response(200, { knowledgeBaseId: 73 })
    if (url.endsWith('/api/student-v2/sessions/702/messages')) {
      prompts.push(JSON.parse(String(init.body)).content)
      return response(201, {
        assistantMessage: { id: 10 + prompts.length, sessionId: 702, content: '本轮回答完整且可核验。', sources: [] },
        queryDetail: { queryPerformed: true },
      })
    }
    throw new Error(`unexpected request: ${init.method || 'GET'} ${url}`)
  }
  const summary = await runAcceptance({
    baseUrl: 'https://example.invalid',
    accessToken: 'unused',
    executionPlan: {
      schemaVersion: 1,
      summary: { uniqueTextbookCount: 1, totalQuestionCount: 2 },
      books: [book],
    },
    ledgerPath,
    summaryPath,
    fetchImpl,
    runId: 'failed-replay-run',
    delayMs: 0,
  })

  assert.equal(summary.status, 'PASS')
  assert.deepEqual(prompts, ['重放第一题', '重放第二题'])
  assert.deepEqual(summary.books[0].sessionIds, [702])
  assert.equal(summary.books[0].groups[0].epoch, 2)
})
