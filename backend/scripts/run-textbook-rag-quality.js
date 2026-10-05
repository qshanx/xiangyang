#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { runQualitySuite } = require('./lib/textbook-rag-quality.js')

const SENSITIVE_KEY = /(?:token|ticket|authorization|password|secret|cookie)/i
const TICKET_PATTERN = /([?&]ticket=)[^&#\s"']+/gi
const JWT_PATTERN = /eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{4,}(?:\.[a-zA-Z0-9_-]{4,})?/g
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi

function sanitizeString(value) {
  return String(value)
    .replace(TICKET_PATTERN, '$1REDACTED')
    .replace(BEARER_PATTERN, 'Bearer REDACTED')
    .replace(JWT_PATTERN, 'REDACTED_JWT')
}

function sanitizeReport(value, key = '') {
  if (SENSITIVE_KEY.test(key)) return '[REDACTED]'
  if (typeof value === 'string') return sanitizeString(value)
  if (Array.isArray(value)) return value.map(item => sanitizeReport(item))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        sanitizeReport(childValue, childKey),
      ]),
    )
  }
  return value
}

function makeUrl(baseUrl, apiPath) {
  const root = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL(apiPath.replace(/^\//, ''), root).toString()
}

async function readJsonResponse(response, label) {
  const text = await response.text()
  let body = null
  if (text) {
    try { body = JSON.parse(text) } catch { body = { message: text } }
  }
  if (!response.ok) {
    throw new Error(`${label}: HTTP ${response.status} ${sanitizeString(body?.message || '')}`.trim())
  }
  return body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')
    ? body.data
    : body
}

function createQualityApiClient({ baseUrl, accessToken, fetchImpl = globalThis.fetch }) {
  if (!baseUrl) throw new Error('缺少 baseUrl')
  if (!accessToken) throw new Error('缺少 accessToken')
  if (typeof fetchImpl !== 'function') throw new Error('当前 Node.js 环境没有 fetch')

  const authorizedJson = async (apiPath, init = {}) => {
    const response = await fetchImpl(makeUrl(baseUrl, apiPath), {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
        ...(init.headers || {}),
      },
      redirect: 'manual',
    })
    return readJsonResponse(response, `${init.method || 'GET'} ${apiPath}`)
  }

  return {
    async createSession(testCase) {
      return authorizedJson('/api/student-v2/sessions', {
        method: 'POST',
        body: JSON.stringify({
          subject: testCase.subject,
          title: `RAG质量验收 ${testCase.id}`,
        }),
      })
    },
    async selectKnowledgeBase(sessionId, knowledgeBaseId) {
      return authorizedJson(`/api/student-v2/sessions/${sessionId}/knowledge-base`, {
        method: 'PATCH',
        body: JSON.stringify({ knowledgeBaseId }),
      })
    },
    async queryKnowledgeBase(sessionId, content) {
      return authorizedJson(`/api/student-v2/sessions/${sessionId}/query`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      })
    },
    async sendQuestion(sessionId, content) {
      return authorizedJson(`/api/student-v2/sessions/${sessionId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      })
    },
    async validateSourceAccess(source) {
      if (!source?.documentId || !source?.fileHash) {
        return { passed: false, reason: '来源缺少 documentId 或 fileHash' }
      }
      const accessParams = new URLSearchParams({ fileHash: source.fileHash })
      if (Number.isInteger(source.documentVersionId) && source.documentVersionId > 0) {
        accessParams.set('documentVersionId', String(source.documentVersionId))
      }
      const accessPath = `/api/student/sources/${source.documentId}/access-url?${accessParams.toString()}`
      const access = await authorizedJson(accessPath)
      if (typeof access?.url !== 'string') return { passed: false, reason: 'access-url 未返回 url' }

      const sourceUrl = new URL(access.url, baseUrl)
      const baseOrigin = new URL(baseUrl).origin
      if (sourceUrl.origin !== baseOrigin) return { passed: false, reason: '原文链接跨域' }
      if (sourceUrl.pathname !== `/api/student/source-files/${source.documentId}`) {
        return { passed: false, reason: '原文链接 documentId 不匹配' }
      }
      if (!sourceUrl.searchParams.get('ticket')) return { passed: false, reason: '原文链接缺少 ticket' }

      const response = await fetchImpl(sourceUrl.toString(), {
        method: 'GET',
        headers: { range: 'bytes=0-0' },
        redirect: 'manual',
      })
      if (response.body && typeof response.body.cancel === 'function') await response.body.cancel()
      const contentType = response.headers.get('content-type') || ''
      const etag = response.headers.get('etag') || ''
      const statusOk = response.status === 200 || response.status === 206
      const contentTypeOk = !/\.pdf$/i.test(source.documentName || '') || /application\/pdf/i.test(contentType)
      const sourceSha256 = etag.match(/^"sha256-([a-f0-9]{64})"$/)?.[1] || null
      const etagOk = etag === `"sha256-${source.fileHash}"`
      return {
        passed: statusOk && contentTypeOk && etagOk,
        sanitizedUrl: `${sourceUrl.pathname}?ticket=REDACTED#page=${source.pageStart || 1}`,
        status: response.status,
        contentType,
        statusOk,
        contentTypeOk,
        etagOk,
        documentId: Number(sourceUrl.pathname.split('/').at(-1)),
        // access-url must provide an actual version reference. Do not substitute
        // the requested citation or infer a generation from documentVersionId.
        documentVersionRef: access.documentVersionRef || null,
        sourceSha256,
      }
    },
  }
}

function parseArgs(argv) {
  const args = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (!arg.startsWith('--')) continue
    if (['--execute', '--ephemeral-student'].includes(arg)) args.set(arg, true)
    else args.set(arg, argv[index += 1])
  }
  return args
}

async function registerEphemeralStudent(baseUrl, fetchImpl = globalThis.fetch) {
  const marker = `${Date.now()}${crypto.randomBytes(3).toString('hex')}`
  const response = await fetchImpl(makeUrl(baseUrl, '/api/auth/register'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      username: `rageval${marker}`,
      password: `RagEval${crypto.randomBytes(12).toString('hex')}9`,
      name: 'RAG质量验收',
      phone: `139${String(crypto.randomInt(0, 100_000_000)).padStart(8, '0')}`,
      role: 'student',
    }),
    redirect: 'manual',
  })
  const payload = await readJsonResponse(response, 'POST /api/auth/register')
  if (!payload?.accessToken) throw new Error('创建临时验收账号失败')
  return payload.accessToken
}

async function login(baseUrl, username, password, fetchImpl = globalThis.fetch) {
  if (!username || !password) throw new Error('验收账号的用户名或密码未配置')
  const response = await fetchImpl(makeUrl(baseUrl, '/api/auth/login'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password, rememberMe: false }),
    redirect: 'manual',
  })
  const payload = await readJsonResponse(response, 'POST /api/auth/login')
  if (!payload?.accessToken) throw new Error('登录响应缺少 accessToken')
  return payload.accessToken
}

function writePrivateJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 })
  const temporary = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(temporary, `${JSON.stringify(sanitizeReport(value), null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(temporary, filePath)
  try { fs.chmodSync(filePath, 0o600) } catch {}
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.has('--token') || args.has('--password')) {
    throw new Error('禁止在命令行传 Token 或密码；请使用环境变量')
  }
  const casesPath = path.resolve(args.get('--cases') || path.resolve(__dirname, '../test/fixtures/textbook-rag-quality-cases.json'))
  const suite = JSON.parse(fs.readFileSync(casesPath, 'utf8'))
  if (!args.has('--execute')) {
    process.stdout.write(`${JSON.stringify({
      mode: 'DRY_RUN',
      suite: suite.name,
      caseCount: suite.cases?.length || 0,
      caseIds: (suite.cases || []).map(testCase => testCase.id),
    }, null, 2)}\n`)
    return
  }

  const baseUrl = args.get('--base-url') || process.env.XIANGYANG_ACCEPTANCE_BASE_URL
  if (!baseUrl) throw new Error('缺少 --base-url 或 XIANGYANG_ACCEPTANCE_BASE_URL')
  const tokenEnv = args.get('--token-env') || 'XIANGYANG_ACCEPTANCE_TOKEN'
  const usernameEnv = args.get('--username-env') || 'XIANGYANG_ACCEPTANCE_USERNAME'
  const passwordEnv = args.get('--password-env') || 'XIANGYANG_ACCEPTANCE_PASSWORD'
  const accessToken = args.has('--ephemeral-student')
    ? await registerEphemeralStudent(baseUrl)
    : process.env[tokenEnv] || await login(baseUrl, process.env[usernameEnv], process.env[passwordEnv])
  const client = createQualityApiClient({ baseUrl, accessToken })
  const report = await runQualitySuite({ suite, client })
  const reportPath = path.resolve(args.get('--report') || path.resolve(__dirname, '../reports/evidence/rag-quality/report.json'))
  writePrivateJson(reportPath, report)
  process.stdout.write(`${JSON.stringify({
    status: report.status,
    reportPath,
    summary: report.summary,
  }, null, 2)}\n`)
  process.exitCode = report.status === 'PASS' ? 0 : 1
}

module.exports = {
  createQualityApiClient,
  sanitizeReport,
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${sanitizeString(error?.message || error)}\n`)
    process.exitCode = 1
  })
}
