#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_STRUCTURAL_PLAN = path.resolve(
  __dirname,
  '../reports/textbook-acceptance-plan-84-books-8-plus-4-v5.json',
)
const DEFAULT_CONTENT_PLAN = path.resolve(
  __dirname,
  '../reports/textbook-content-context-plan-84-books-v8-filtered-body.json',
)
const DEFAULT_EVIDENCE_DIR = path.resolve(
  __dirname,
  '../reports/evidence/cloud-api-final',
)

const SENSITIVE_KEY = /(?:^|_)(?:password|passwd|secret|token|ticket|authorization|cookie|set-cookie|accessToken|refreshToken)(?:$|_)/i
const JWT_PATTERN = /eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{4,}(?:\.[a-zA-Z0-9_-]{4,})?/g
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi
const TICKET_PATTERN = /([?&]ticket=)[^&#\s"']+/gi
const GENERIC_FAILURE_PATTERN = /(?:教材检索或 AI 老师暂时不可用|语义索引尚未就绪|请稍后再试|当前没有可查询的课程资料|当前教材中没有找到足以支持这个问题的内容|当前没有可用的 AI 老师)/

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function normalizeQuestion(question, order) {
  return {
    id: question.id,
    type: question.type,
    order: question.order || order,
    prompt: question.prompt,
    assertions: question.assertions || {},
  }
}

function normalizeStructuralGroups(book) {
  return [
    {
      key: 'structural-main',
      mode: book.mainSession.sessionMode || 'CONTINUOUS',
      questions: book.mainSession.questions.map(normalizeQuestion),
    },
    {
      key: 'structural-fresh',
      mode: book.freshSession.sessionMode || 'FRESH',
      questions: book.freshSession.questions.map(normalizeQuestion),
    },
  ]
}

function normalizeContentGroups(book) {
  const independent = book.contentQuestions
    .filter(question => question.coveredByContinuousTurn == null)
    .map(question => ({
      key: question.type === 'CONTENT_FIRST' ? 'content-first' : 'content-last',
      mode: 'INDEPENDENT',
      questions: [normalizeQuestion(question, 1)],
    }))
  return [
    ...independent,
    {
      key: 'content-context',
      mode: book.continuousDialogue.sessionMode || 'CONTINUOUS_FIXED_4_TURNS',
      questions: book.continuousDialogue.questions.map(normalizeQuestion),
    },
  ]
}

function loadExecutionPlan({
  structuralPlanPath = DEFAULT_STRUCTURAL_PLAN,
  contentPlanPath = DEFAULT_CONTENT_PLAN,
  suite = 'all',
} = {}) {
  if (!['all', '8-plus-4', 'content-context'].includes(suite)) {
    throw new Error(`不支持的验收集: ${suite}`)
  }
  const structural = readJson(structuralPlanPath)
  const content = readJson(contentPlanPath)
  const structuralByHash = new Map(structural.books.map(book => [book.fileHash, book]))
  const contentByHash = new Map(content.books.map(book => [book.fileHash, book]))
  const hashes = suite === 'content-context'
    ? content.books.map(book => book.fileHash)
    : structural.books.map(book => book.fileHash)

  const books = hashes.map(fileHash => {
    const structuralBook = structuralByHash.get(fileHash)
    const contentBook = contentByHash.get(fileHash)
    if (!structuralBook) throw new Error(`正文计划找不到结构计划的教材: ${fileHash}`)
    if (suite !== '8-plus-4' && !contentBook) {
      throw new Error(`结构计划找不到正文计划的教材: ${fileHash}`)
    }
    if (contentBook && (
      contentBook.sourceDocumentId !== structuralBook.sourceDocumentId
      || contentBook.knowledgeBaseId !== structuralBook.knowledgeBaseId
    )) {
      throw new Error(`两份计划的 documentId/knowledgeBaseId 不一致: ${fileHash}`)
    }
    const groups = [
      ...(suite === 'content-context' ? [] : normalizeStructuralGroups(structuralBook)),
      ...(suite === '8-plus-4' ? [] : normalizeContentGroups(contentBook)),
    ]
    return {
      canonicalDocumentId: structuralBook.canonicalDocumentId,
      sourceDocumentId: structuralBook.sourceDocumentId,
      knowledgeBaseId: structuralBook.knowledgeBaseId,
      subjectKey: structuralBook.subjectKey,
      subjectLabel: structuralBook.subjectLabel,
      fileHash,
      fileName: structuralBook.fileName,
      groups,
      questionCount: groups.reduce((sum, group) => sum + group.questions.length, 0),
    }
  })

  const uniqueHashes = new Set(books.map(book => book.fileHash))
  if (uniqueHashes.size !== books.length) throw new Error('执行计划包含重复 fileHash')
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    suite,
    sourcePlans: {
      structuralPlanPath,
      contentPlanPath,
      structuralGeneratedAt: structural.generatedAt,
      contentGeneratedAt: content.generatedAt,
    },
    summary: {
      uniqueTextbookCount: books.length,
      totalQuestionCount: books.reduce((sum, book) => sum + book.questionCount, 0),
    },
    books,
  }
}

function sanitizeString(value) {
  return String(value)
    .replace(TICKET_PATTERN, '$1REDACTED')
    .replace(BEARER_PATTERN, 'Bearer REDACTED')
    .replace(JWT_PATTERN, 'REDACTED_JWT')
}

function sanitizeEvidence(value, key = '') {
  if (SENSITIVE_KEY.test(key)) return '[REDACTED]'
  if (typeof value === 'string') return sanitizeString(value)
  if (Array.isArray(value)) return value.map(item => sanitizeEvidence(item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        sanitizeEvidence(childValue, childKey),
      ]),
    )
  }
  return value
}

function ensurePrivateDirectory(directoryPath) {
  fs.mkdirSync(directoryPath, { recursive: true, mode: 0o700 })
  try { fs.chmodSync(directoryPath, 0o700) } catch {}
}

function appendLedgerEvent(ledgerPath, event) {
  ensurePrivateDirectory(path.dirname(ledgerPath))
  const line = `${JSON.stringify(sanitizeEvidence(event))}\n`
  const buffer = Buffer.from(line, 'utf8')
  const fd = fs.openSync(ledgerPath, fs.constants.O_CREAT | fs.constants.O_WRONLY | fs.constants.O_APPEND, 0o600)
  try {
    let offset = 0
    while (offset < buffer.length) {
      offset += fs.writeSync(fd, buffer, offset, buffer.length - offset, null)
    }
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  try { fs.chmodSync(ledgerPath, 0o600) } catch {}
}

function readLedger(ledgerPath) {
  if (!fs.existsSync(ledgerPath)) return []
  const lines = fs.readFileSync(ledgerPath, 'utf8').split('\n')
  const events = []
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].trim()) continue
    try {
      events.push(JSON.parse(lines[index]))
    } catch (error) {
      throw new Error(`验收账本第 ${index + 1} 行损坏，已停止以避免误判`)
    }
  }
  return events
}

function writePrivateJson(filePath, value) {
  ensurePrivateDirectory(path.dirname(filePath))
  const tempPath = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(tempPath, `${JSON.stringify(sanitizeEvidence(value), null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(tempPath, filePath)
  try { fs.chmodSync(filePath, 0o600) } catch {}
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, '').replace(/[\u201c\u201d「」『』"']/g, '').trim()
}

function sourceSnapshot(source) {
  return {
    citationLabel: source.citationLabel || null,
    knowledgeBaseId: Number(source.knowledgeBaseId) || null,
    knowledgeBaseName: source.knowledgeBaseName || null,
    documentId: Number(source.documentId) || null,
    chunkId: Number.isFinite(Number(source.chunkId)) ? Number(source.chunkId) : null,
    documentName: source.documentName || null,
    fileType: source.fileType || null,
    fileHash: source.fileHash || null,
    chapter: source.chapter || null,
    section: source.section || null,
    sectionCode: source.sectionCode || null,
    pageStart: Number(source.pageStart) || null,
    pageEnd: Number(source.pageEnd) || null,
    snippet: source.snippet || null,
  }
}

function expectedSource(assertions, questionType = '') {
  const click = assertions.sourceClick || {}
  const outlineQuestion = /^(?:FULL_OUTLINE|PARENT_OUTLINE|CONTEXT_FULL_OUTLINE|CONTEXT_PARENT_FOLLOWUP)/.test(questionType)
  return {
    required: click.required === true,
    mustOpenOriginal: click.mustOpenOriginal === true,
    documentId: Number(click.documentId || assertions.documentId) || null,
    knowledgeBaseId: Number(click.knowledgeBaseId || assertions.knowledgeBaseId) || null,
    fileHash: click.fileHash || assertions.fileHash || null,
    chunkId: Number.isFinite(Number(assertions.chunkId)) ? Number(assertions.chunkId) : null,
    sectionCode: assertions.sectionCode || null,
    pageRange: click.pageRange || assertions.pageRange || null,
    matchPolicy: outlineQuestion
      ? 'OUTLINE_DOCUMENT'
      : click.matchPolicy === 'SAME_SECTION' ? 'SAME_SECTION' : 'EXACT_CHUNK_PAGE',
  }
}

function findMatchingSources(sources, expected) {
  return sources.filter(source => {
    if (expected.documentId && source.documentId !== expected.documentId) return false
    if (expected.knowledgeBaseId && source.knowledgeBaseId !== expected.knowledgeBaseId) return false
    if (expected.fileHash && source.fileHash !== expected.fileHash) return false
    if (expected.sectionCode && source.sectionCode !== expected.sectionCode) return false
    if (expected.matchPolicy === 'OUTLINE_DOCUMENT' && source.chunkId !== 0) return false
    if (expected.matchPolicy === 'EXACT_CHUNK_PAGE' && expected.pageRange) {
      if (source.pageStart !== expected.pageRange.start) return false
      if (source.pageEnd !== expected.pageRange.end) return false
    }
    return true
  })
}

function isAllowedSupportingSource(source, expected) {
  if (expected.documentId && source.documentId !== expected.documentId) return false
  if (expected.knowledgeBaseId && source.knowledgeBaseId !== expected.knowledgeBaseId) return false
  if (expected.fileHash && source.fileHash !== expected.fileHash) return false
  if (expected.matchPolicy === 'OUTLINE_DOCUMENT') return source.chunkId === 0
  if (expected.matchPolicy !== 'SAME_SECTION') return true
  if (source.sectionCode === expected.sectionCode) return true
  if (source.sectionCode === '0') return true
  return Boolean(source.sectionCode && expected.sectionCode?.startsWith(`${source.sectionCode}-`))
}

function checkOutlineSequence(answer, nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0) return { passed: true, missing: [] }
  const normalizedAnswer = normalizeText(answer)
  let cursor = 0
  const missing = []
  for (const node of nodes) {
    const labels = node.nodeType === 'PARENT'
      ? [`${node.chapterLabel || ''}${node.chapterTitle || ''}`]
      : [node.sectionCode, node.sectionTitle]
    const tokens = labels.map(normalizeText).filter(Boolean)
    const positions = tokens.map(token => normalizedAnswer.indexOf(token, cursor))
    if (positions.some(position => position < 0)) {
      missing.push({
        nodeType: node.nodeType,
        sectionCode: node.sectionCode || null,
        label: `${node.chapterLabel || ''} ${node.chapterTitle || ''} ${node.sectionNo || ''} ${node.sectionTitle || ''}`.trim(),
      })
      continue
    }
    cursor = Math.max(...positions.map((position, index) => position + tokens[index].length))
  }
  return { passed: missing.length === 0, missing }
}

function evaluateAnswer(question, answer, sources) {
  const assertions = question.assertions || {}
  const failures = []
  const checks = {}
  if (!answer || normalizeText(answer).length < 4) failures.push('回答为空或过短')
  if (GENERIC_FAILURE_PATTERN.test(answer)) failures.push('回答是系统降级/失败文案')

  if (assertions.refusal?.required) {
    const missingLabel = assertions.refusal.missingLabel
    const explicitAbsent = answer.includes(missingLabel) && /(?:没有|不存在|未找到|缺少|无法找到)/.test(answer)
    checks.refusal = { passed: explicitAbsent && sources.length === 0, missingLabel, sourceCount: sources.length }
    if (!checks.refusal.passed) failures.push('不存在章节未明确拒答，或仍返回了来源')
    return { failures, checks }
  }

  if (/^(?:FULL_OUTLINE|PARENT_OUTLINE)/.test(question.type) && assertions.outlineNodeSequence) {
    checks.outlineSequence = checkOutlineSequence(answer, assertions.outlineNodeSequence)
    if (!checks.outlineSequence.passed) failures.push('目录顺序或节点不完整')
  }
  if (assertions.expectedStats) {
    const root = assertions.expectedStats.rootNodeCount
    const section = assertions.expectedStats.sectionNodeCount
    const rootHit = new RegExp(`(?:全部根级目录项|根级目录项|根级目录)[^\\d]{0,12}${root}(?:\\s*个)?`).test(answer)
    const sectionHit = new RegExp(`(?:全部子目录项|小节总数|子目录项)[^\\d]{0,12}${section}(?:\\s*个)?`).test(answer)
    checks.statistics = { passed: rootHit && sectionHit, expected: assertions.expectedStats, rootHit, sectionHit }
    if (!checks.statistics.passed) failures.push('根级/小节统计未同时命中')
  }
  if (question.type.startsWith('SECTION_LOCATION_') && assertions.sectionCode) {
    const parentNode = (assertions.outlineNodeSequence || []).find(node => node.nodeType === 'PARENT')
    const sectionNode = (assertions.outlineNodeSequence || []).find(node => node.nodeType === 'SECTION')
    const codeHit = normalizeText(answer).includes(normalizeText(assertions.sectionCode))
    const parentHit = !parentNode || normalizeText(answer).includes(normalizeText(`${parentNode.chapterLabel || ''}${parentNode.chapterTitle || ''}`))
    const titleHit = !sectionNode?.sectionTitle || normalizeText(answer).includes(normalizeText(sectionNode.sectionTitle))
    const pageHit = !assertions.outlinePageRange || normalizeText(answer).includes(String(assertions.outlinePageRange.start))
    checks.sectionLocation = { passed: codeHit && parentHit && titleHit && pageHit, codeHit, parentHit, titleHit, pageHit }
    if (!checks.sectionLocation.passed) failures.push('回答未同时命中父节点、sectionCode 和 PDF 页')
  }
  return { failures, checks }
}

function makeUrl(baseUrl, apiPath) {
  const root = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL(apiPath.replace(/^\//, ''), root).toString()
}

async function fetchWithTimeout(fetchImpl, input, init = {}, timeoutMs = 120_000) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(input, { ...init, signal: controller.signal })
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`请求超时（${timeoutMs}ms）`)
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

async function retrySourceAccess(operation, maxAttempts = 3) {
  let lastError = null
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      lastError = error
      const status = Number(error?.status)
      if (attempt === maxAttempts || (Number.isInteger(status) && status < 500)) throw error
      await sleep(attempt * 300)
    }
  }
  throw lastError
}

async function readJsonResponse(response, requestLabel) {
  const text = await response.text()
  let body = null
  if (text) {
    try { body = JSON.parse(text) } catch { body = { message: text } }
  }
  if (!response.ok) {
    const message = body?.message || body?.error || `HTTP ${response.status}`
    const error = new Error(`${requestLabel}: ${sanitizeString(message)}`)
    error.status = response.status
    throw error
  }
  return body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')
    ? body.data
    : body
}

function createApiClient({ baseUrl, accessToken, fetchImpl, requestTimeoutMs = 120_000 }) {
  const authorizedJson = async (apiPath, init = {}) => {
    const response = await fetchWithTimeout(fetchImpl, makeUrl(baseUrl, apiPath), {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
        ...(init.headers || {}),
      },
      redirect: 'manual',
    }, requestTimeoutMs)
    return readJsonResponse(response, `${init.method || 'GET'} ${apiPath}`)
  }
  return {
    async createSession(book, group, epoch) {
      return authorizedJson('/api/student-v2/sessions', {
        method: 'POST',
        body: JSON.stringify({
          subject: book.subjectLabel,
          title: `云端验收 ${book.sourceDocumentId} ${group.key} #${epoch}`,
        }),
      })
    },
    async selectKnowledgeBase(sessionId, knowledgeBaseId) {
      return authorizedJson(`/api/student-v2/sessions/${sessionId}/knowledge-base`, {
        method: 'PATCH',
        body: JSON.stringify({ knowledgeBaseId }),
      })
    },
    async sendQuestion(sessionId, prompt) {
      return authorizedJson(`/api/student-v2/sessions/${sessionId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: prompt }),
      })
    },
    async validateSourceAccess(source, pageStart) {
      return retrySourceAccess(async () => {
        const accessParams = new URLSearchParams({ fileHash: source.fileHash })
        if (Number.isInteger(source.documentVersionId) && source.documentVersionId > 0) {
          accessParams.set('documentVersionId', String(source.documentVersionId))
        }
        const accessPath = `/api/student/sources/${source.documentId}/access-url?${accessParams.toString()}`
        const accessResponse = await authorizedJson(accessPath)
        const rawUrl = accessResponse?.url
        if (typeof rawUrl !== 'string') throw new Error('原文 access-url 未返回 url')
        const sourceUrl = new URL(rawUrl, baseUrl)
        const baseOrigin = new URL(baseUrl).origin
        if (sourceUrl.origin !== baseOrigin) throw new Error('原文 access-url 跨域，已拒绝访问')
        if (sourceUrl.pathname !== `/api/student/source-files/${source.documentId}`) {
          throw new Error('原文 access-url 的 documentId 路径不匹配')
        }
        const ticket = sourceUrl.searchParams.get('ticket')
        if (!ticket) throw new Error('原文 access-url 缺少短期 ticket')
        const fileResponse = await fetchWithTimeout(fetchImpl, sourceUrl.toString(), {
          method: 'GET',
          headers: { range: 'bytes=0-0' },
          redirect: 'manual',
        }, requestTimeoutMs)
        if (fileResponse.body) await fileResponse.body.cancel()
        const statusOk = fileResponse.status === 200 || fileResponse.status === 206
        const contentType = fileResponse.headers.get('content-type') || ''
        const etag = fileResponse.headers.get('etag') || ''
        const expectedEtag = `sha256-${source.fileHash}`
        const etagOk = etag.includes(expectedEtag)
        const contentTypeOk = !/\.pdf$/i.test(source.documentName || '') || /application\/pdf/i.test(contentType)
        const sanitizedPath = sanitizeString(`${sourceUrl.pathname}${sourceUrl.search}`)
        const sanitizedUrl = `${sanitizedPath}#page=${pageStart || source.pageStart || 1}&view=FitH`
        return {
          passed: statusOk && etagOk && contentTypeOk,
          accessEndpoint: {
            path: accessPath,
            expiresInSeconds: accessResponse.expiresInSeconds || null,
            structureValid: true,
          },
          sanitizedUrl,
          fileResponse: {
            status: fileResponse.status,
            contentType,
            etag,
            acceptRanges: fileResponse.headers.get('accept-ranges'),
            contentRange: fileResponse.headers.get('content-range'),
            contentDisposition: fileResponse.headers.get('content-disposition'),
            statusOk,
            etagOk,
            contentTypeOk,
          },
        }
      })
    },
  }
}

async function login({ baseUrl, username, password, fetchImpl, requestTimeoutMs = 120_000 }) {
  if (!username || !password) {
    throw new Error('未配置验收账号：请设置 Bearer Token，或同时设置用户名/密码环境变量')
  }
  const response = await fetchWithTimeout(fetchImpl, makeUrl(baseUrl, '/api/auth/login'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password, rememberMe: false }),
    redirect: 'manual',
  }, requestTimeoutMs)
  const body = await readJsonResponse(response, 'POST /api/auth/login')
  if (!body?.accessToken) throw new Error('登录响应缺少 accessToken')
  return body.accessToken
}

function groupEvents(events, documentId, groupKey) {
  return events.filter(event => event.documentId === documentId && event.groupKey === groupKey)
}

function latestGroupState(events, book, group) {
  const relevant = groupEvents(events, book.sourceDocumentId, group.key)
  const epoch = relevant.reduce((max, event) => Math.max(max, Number(event.epoch) || 0), 0)
  if (epoch === 0) return { epoch: 0, complete: false, resumable: false, passedPrefix: 0, sessionId: null }
  const current = relevant.filter(event => Number(event.epoch) === epoch)
  const session = current.find(event => event.event === 'SESSION_CREATED')
  const attempts = current.filter(event => event.event === 'QUESTION_ATTEMPT')
  const latestByQuestion = new Map()
  for (const attempt of attempts) latestByQuestion.set(attempt.questionId, attempt)
  const statuses = group.questions.map(question => latestByQuestion.get(question.id)?.status || null)
  const complete = statuses.every(status => status === 'PASSED')
  let passedPrefix = 0
  while (statuses[passedPrefix] === 'PASSED') passedPrefix += 1
  const hasFailure = statuses.some(status => status === 'FAILED')
    || current.some(event => event.event === 'SESSION_SETUP_FAILED')
  const onlyPrefix = statuses.slice(passedPrefix).every(status => status == null)
  const lastFailure = [...current].reverse().find(event => (
    event.event === 'SESSION_SETUP_FAILED'
    || (event.event === 'QUESTION_ATTEMPT' && event.status === 'FAILED')
  ))
  return {
    epoch,
    complete,
    resumable: Boolean(session?.sessionId) && !hasFailure && onlyPrefix,
    passedPrefix,
    sessionId: session?.sessionId || null,
    lastError: lastFailure?.error || lastFailure?.failedChecks || null,
  }
}

function summarize(executionPlan, events, runId, startedAt) {
  const books = executionPlan.books.map(book => {
    const groups = book.groups.map(group => {
      const state = latestGroupState(events, book, group)
      return {
        key: group.key,
        mode: group.mode,
        epoch: state.epoch,
        status: state.complete
          ? 'PASSED'
          : state.epoch === 0
            ? 'NOT_STARTED'
            : state.resumable
              ? 'IN_PROGRESS'
              : 'FAILED',
        passedQuestions: state.complete ? group.questions.length : state.passedPrefix,
        totalQuestions: group.questions.length,
        sessionId: state.sessionId,
        lastError: state.lastError || null,
      }
    })
    const status = groups.every(group => group.status === 'PASSED')
      ? 'PASSED'
      : groups.some(group => group.status === 'FAILED')
        ? 'FAILED'
        : groups.some(group => group.status === 'IN_PROGRESS')
          ? 'IN_PROGRESS'
          : 'NOT_STARTED'
    return {
      canonicalDocumentId: book.canonicalDocumentId,
      sourceDocumentId: book.sourceDocumentId,
      knowledgeBaseId: book.knowledgeBaseId,
      fileHash: book.fileHash,
      fileName: book.fileName,
      status,
      sessionIds: [...new Set(groups.map(group => group.sessionId).filter(Boolean))],
      groups,
    }
  })
  const counts = Object.fromEntries(['PASSED', 'FAILED', 'IN_PROGRESS', 'NOT_STARTED'].map(status => [
    status,
    books.filter(book => book.status === status).length,
  ]))
  return {
    schemaVersion: 1,
    runId,
    startedAt,
    summarizedAt: new Date().toISOString(),
    plan: executionPlan.summary,
    status: counts.PASSED === books.length ? 'PASS' : counts.FAILED > 0 ? 'FAIL' : 'IN_PROGRESS',
    counts,
    books,
  }
}

function sleep(ms) {
  return ms > 0 ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve()
}

async function runAcceptance({
  baseUrl,
  accessToken,
  username,
  password,
  executionPlan,
  ledgerPath,
  summaryPath,
  fetchImpl = globalThis.fetch,
  runId = `cloud-api-${new Date().toISOString().replace(/[:.]/g, '-')}`,
  delayMs = 1000,
  requestTimeoutMs = 120_000,
  maxGroupEpochs = 3,
  stopOnFirstFailure = false,
}) {
  if (!baseUrl) throw new Error('缺少 baseUrl')
  if (typeof fetchImpl !== 'function') throw new Error('当前 Node.js 环境没有 fetch')
  const startedAt = new Date().toISOString()
  const token = accessToken || await login({ baseUrl, username, password, fetchImpl, requestTimeoutMs })
  const client = createApiClient({ baseUrl, accessToken: token, fetchImpl, requestTimeoutMs })
  let events = readLedger(ledgerPath)

  for (const book of executionPlan.books) {
    for (const group of book.groups) {
      let state = latestGroupState(events, book, group)
      if (state.complete) continue
      if (state.epoch >= maxGroupEpochs && !state.resumable) continue

      let epoch = state.epoch
      let sessionId = state.sessionId
      let startIndex = state.passedPrefix
      if (!state.resumable) {
        epoch += 1
        startIndex = 0
        try {
          const session = await client.createSession(book, group, epoch)
          sessionId = Number(session.id)
          if (!sessionId) throw new Error('创建会话未返回 sessionId')
          await client.selectKnowledgeBase(sessionId, book.knowledgeBaseId)
          appendLedgerEvent(ledgerPath, {
            schemaVersion: 1,
            event: 'SESSION_CREATED',
            eventId: crypto.randomUUID(),
            runId,
            recordedAt: new Date().toISOString(),
            documentId: book.sourceDocumentId,
            knowledgeBaseId: book.knowledgeBaseId,
            fileHash: book.fileHash,
            groupKey: group.key,
            groupMode: group.mode,
            epoch,
            sessionId,
          })
          events = readLedger(ledgerPath)
        } catch (error) {
          appendLedgerEvent(ledgerPath, {
            schemaVersion: 1,
            event: 'SESSION_SETUP_FAILED',
            eventId: crypto.randomUUID(),
            runId,
            recordedAt: new Date().toISOString(),
            documentId: book.sourceDocumentId,
            knowledgeBaseId: book.knowledgeBaseId,
            fileHash: book.fileHash,
            groupKey: group.key,
            groupMode: group.mode,
            epoch,
            status: 'FAILED',
            error: sanitizeString(error?.message || error),
          })
          events = readLedger(ledgerPath)
          writePrivateJson(summaryPath, summarize(executionPlan, events, runId, startedAt))
          continue
        }
      }

      for (let questionIndex = startIndex; questionIndex < group.questions.length; questionIndex += 1) {
        const question = group.questions[questionIndex]
        const attemptStarted = Date.now()
        let evidence = null
        let status = 'FAILED'
        let failedChecks = []
        let errorMessage = null
        try {
          const result = await client.sendQuestion(sessionId, question.prompt)
          const assistant = result?.assistantMessage || {}
          const sources = Array.isArray(assistant.sources) ? assistant.sources.map(sourceSnapshot) : []
          const answer = String(assistant.content || '')
          const evaluated = evaluateAnswer(question, answer, sources)
          failedChecks = [...evaluated.failures]
          const expected = expectedSource(question.assertions || {}, question.type)
          const matchingSources = expected.required ? findMatchingSources(sources, expected) : []
          const validSourceCount = expected.matchPolicy === 'SAME_SECTION' || expected.matchPolicy === 'OUTLINE_DOCUMENT'
            ? matchingSources.length >= 1
            : matchingSources.length === 1
          if (expected.required && !validSourceCount) {
            failedChecks.push(expected.matchPolicy === 'SAME_SECTION' || expected.matchPolicy === 'OUTLINE_DOCUMENT'
              ? `${expected.matchPolicy === 'OUTLINE_DOCUMENT' ? '教材目录' : '同一教材章节'}的来源数量少于 1：${matchingSources.length}`
              : `精确来源数量不是 1：${matchingSources.length}`)
          }
          if (expected.required && (expected.matchPolicy === 'SAME_SECTION' || expected.matchPolicy === 'OUTLINE_DOCUMENT')) {
            if (sources.some(source => !isAllowedSupportingSource(source, expected))) {
              failedChecks.push(expected.matchPolicy === 'OUTLINE_DOCUMENT'
                ? '回答包含目标教材以外的目录来源'
                : '回答包含目标教材小节、父章节或目录以外的来源')
            }
            if (matchingSources.some(source => !Number.isInteger(source.pageStart) || source.pageStart < 1)) {
              failedChecks.push(expected.matchPolicy === 'OUTLINE_DOCUMENT'
                ? '教材目录来源缺少有效 PDF 物理页'
                : '同章节来源缺少有效 PDF 物理页')
            }
          }
          const sourceAccess = []
          if (expected.required && expected.mustOpenOriginal && validSourceCount) {
            for (const source of matchingSources) {
              const access = await client.validateSourceAccess(
                source,
                expected.matchPolicy === 'EXACT_CHUNK_PAGE' ? expected.pageRange?.start : source.pageStart,
              )
              sourceAccess.push(access)
              if (!access.passed) failedChecks.push('原文 access-url/Range/ETag 验证失败')
            }
          }
          evidence = {
            questionId: question.id,
            questionType: question.type,
            prompt: question.prompt,
            answer,
            assistantMessageId: assistant.id || null,
            queryDetail: result?.queryDetail || null,
            expected,
            checks: evaluated.checks,
            sources,
            exactSourceCount: expected.matchPolicy === 'EXACT_CHUNK_PAGE' ? matchingSources.length : null,
            matchingSourceCount: matchingSources.length,
            sourceAccess,
          }
          status = failedChecks.length === 0 ? 'PASSED' : 'FAILED'
        } catch (error) {
          errorMessage = sanitizeString(error?.message || error)
          failedChecks.push('请求或证据验证异常')
        }
        appendLedgerEvent(ledgerPath, {
          schemaVersion: 1,
          event: 'QUESTION_ATTEMPT',
          eventId: crypto.randomUUID(),
          runId,
          recordedAt: new Date().toISOString(),
          documentId: book.sourceDocumentId,
          knowledgeBaseId: book.knowledgeBaseId,
          fileHash: book.fileHash,
          fileName: book.fileName,
          groupKey: group.key,
          groupMode: group.mode,
          epoch,
          sessionId,
          questionId: question.id,
          questionType: question.type,
          questionOrder: question.order || questionIndex + 1,
          status,
          durationMs: Date.now() - attemptStarted,
          failedChecks,
          evidence,
          error: errorMessage,
        })
        events = readLedger(ledgerPath)
        writePrivateJson(summaryPath, summarize(executionPlan, events, runId, startedAt))
        if (status !== 'PASSED') {
          if (stopOnFirstFailure) {
            const summary = summarize(executionPlan, events, runId, startedAt)
            writePrivateJson(summaryPath, summary)
            return summary
          }
          break
        }
        await sleep(delayMs)
      }
    }
  }
  events = readLedger(ledgerPath)
  const summary = summarize(executionPlan, events, runId, startedAt)
  writePrivateJson(summaryPath, summary)
  return summary
}

function parseArgs(argv) {
  const args = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!arg.startsWith('--')) continue
    if (['--execute', '--dry-run'].includes(arg)) args.set(arg, true)
    else args.set(arg, argv[index += 1])
  }
  return args
}

function filterExecutionPlan(plan, args) {
  const ids = String(args.get('--document-id') || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
    .map(value => Number(value))
    .filter(Number.isInteger)
  let books = ids.length > 0
    ? plan.books.filter(book => ids.includes(book.sourceDocumentId))
    : [...plan.books]
  const limit = Number(args.get('--limit-books'))
  if (Number.isInteger(limit) && limit > 0) books = books.slice(0, limit)
  return {
    ...plan,
    books,
    summary: {
      uniqueTextbookCount: books.length,
      totalQuestionCount: books.reduce((sum, book) => sum + book.questionCount, 0),
    },
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.has('--token') || args.has('--password')) {
    throw new Error('禁止把 Token/密码直接放在命令行；请使用环境变量')
  }
  const suite = args.get('--suite') || 'all'
  const plan = filterExecutionPlan(loadExecutionPlan({
    suite,
    structuralPlanPath: path.resolve(args.get('--structural-plan') || DEFAULT_STRUCTURAL_PLAN),
    contentPlanPath: path.resolve(args.get('--content-plan') || DEFAULT_CONTENT_PLAN),
  }), args)
  if (!args.has('--execute')) {
    process.stdout.write(`${JSON.stringify({
      mode: 'DRY_RUN',
      message: '未发起任何 API 请求；加 --execute 才会创建验收会话',
      suite,
      summary: plan.summary,
      documentIds: plan.books.map(book => book.sourceDocumentId),
    }, null, 2)}\n`)
    return
  }
  const baseUrl = args.get('--base-url') || process.env.XIANGYANG_ACCEPTANCE_BASE_URL
  const tokenEnv = args.get('--token-env') || 'XIANGYANG_ACCEPTANCE_TOKEN'
  const usernameEnv = args.get('--username-env') || 'XIANGYANG_ACCEPTANCE_USERNAME'
  const passwordEnv = args.get('--password-env') || 'XIANGYANG_ACCEPTANCE_PASSWORD'
  const evidenceDir = path.resolve(args.get('--evidence-dir') || DEFAULT_EVIDENCE_DIR)
  const summary = await runAcceptance({
    baseUrl,
    accessToken: process.env[tokenEnv],
    username: process.env[usernameEnv],
    password: process.env[passwordEnv],
    executionPlan: plan,
    ledgerPath: path.resolve(args.get('--ledger') || path.join(evidenceDir, 'attempts.jsonl')),
    summaryPath: path.resolve(args.get('--summary') || path.join(evidenceDir, 'summary.json')),
    runId: args.get('--run-id'),
    delayMs: Number(args.get('--delay-ms') || 1000),
    maxGroupEpochs: Number(args.get('--max-group-epochs') || 3),
  })
  process.stdout.write(`${JSON.stringify({
    runId: summary.runId,
    status: summary.status,
    counts: summary.counts,
  }, null, 2)}\n`)
  process.exitCode = summary.status === 'PASS' ? 0 : 1
}

module.exports = {
  createApiClient,
  evaluateAnswer,
  filterExecutionPlan,
  latestGroupState,
  loadExecutionPlan,
  readLedger,
  runAcceptance,
  sanitizeEvidence,
  summarize,
  expectedSource,
  fetchWithTimeout,
  findMatchingSources,
  isAllowedSupportingSource,
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${sanitizeString(error?.message || error)}\n`)
    process.exitCode = 1
  })
}
