#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const {
  buildRemediationPlan,
  executeRemediationPlan,
} = require('./lib/textbook-remediation-loop')
const {
  loadExecutionPlan,
  runAcceptance,
} = require('./run-cloud-textbook-api-acceptance')

function parseArgs(argv) {
  const args = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index]
    if (!key.startsWith('--')) continue
    if (key === '--execute') args.set(key, true)
    else args.set(key, argv[index += 1])
  }
  return args
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8'))
}

function readJsonLines(filePath) {
  return fs.readFileSync(path.resolve(filePath), 'utf8')
    .split('\n')
    .filter(line => line.trim())
    .map(line => JSON.parse(line))
}

function flattenResults(paths) {
  return paths.flatMap(filePath => readJson(filePath).results || [])
}

function writeJson(filePath, value) {
  const absolute = path.resolve(filePath)
  fs.mkdirSync(path.dirname(absolute), { recursive: true, mode: 0o700 })
  fs.writeFileSync(absolute, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
  return absolute
}

function makeUrl(baseUrl, apiPath) {
  return new URL(apiPath.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString()
}

async function jsonRequest(baseUrl, apiPath, init = {}) {
  const response = await fetch(makeUrl(baseUrl, apiPath), {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers || {}),
    },
    redirect: 'manual',
  })
  const body = await response.json().catch(() => ({}))
  const payload = body?.data && typeof body.data === 'object' ? body.data : body
  if (!response.ok) throw new Error(`${init.method || 'GET'} ${apiPath}: HTTP ${response.status}`)
  return payload
}

async function loginAdmin(baseUrl) {
  const username = process.env.XIANGYANG_REMEDIATION_ADMIN_USERNAME
  const password = process.env.XIANGYANG_REMEDIATION_ADMIN_PASSWORD
  if (!username || !password) {
    throw new Error('执行自动修复需要 XIANGYANG_REMEDIATION_ADMIN_USERNAME/PASSWORD')
  }
  const payload = await jsonRequest(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, rememberMe: false }),
  })
  if (!payload.accessToken) throw new Error('管理员登录响应缺少 accessToken')
  return payload.accessToken
}

function randomPhone() {
  return `139${String(crypto.randomInt(0, 100_000_000)).padStart(8, '0')}`
}

async function registerStudent(baseUrl) {
  const marker = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const password = `A${crypto.randomBytes(24).toString('base64url')}9`
  const payload = await jsonRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `repair_accept_${marker}`,
      password,
      name: '教材修复复测',
      phone: randomPhone(),
      role: 'student',
    }),
  })
  if (!payload.accessToken) throw new Error('复测学生注册响应缺少 accessToken')
  return payload.accessToken
}

function failedBooks(summary) {
  return (summary.books || []).filter(book => book.status === 'FAILED')
}

function selectedPlan(executionPlan, documentIds) {
  const selected = new Set(documentIds.map(Number))
  const books = executionPlan.books.filter(book => selected.has(book.sourceDocumentId))
  return {
    ...executionPlan,
    books,
    summary: {
      uniqueTextbookCount: books.length,
      totalQuestionCount: books.reduce((sum, book) => sum + book.questionCount, 0),
    },
  }
}

function failedQuestionPlan(executionPlan, documentIds, failedQuestionIds) {
  const selected = new Set(documentIds.map(Number))
  const books = executionPlan.books
    .filter(book => selected.has(book.sourceDocumentId))
    .map(book => {
      const questionIds = new Set(failedQuestionIds.get(book.sourceDocumentId) || [])
      const groups = book.groups
        .map(group => ({
          ...group,
          questions: group.questions.filter(question => questionIds.has(question.id)),
        }))
        .filter(group => group.questions.length > 0)
      return {
        ...book,
        groups,
        questionCount: groups.reduce((sum, group) => sum + group.questions.length, 0),
      }
    })
  return {
    ...executionPlan,
    books,
    summary: {
      uniqueTextbookCount: books.length,
      totalQuestionCount: books.reduce((sum, book) => sum + book.questionCount, 0),
    },
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const baseUrl = args.get('--base-url')
  const summaryPath = args.get('--summary')
  const ledgerPath = args.get('--ledger')
  const pdfAuditPath = args.get('--pdf-audit')
  const approvalPaths = String(args.get('--approval-reports') || '')
    .split(',')
    .filter(Boolean)
  const structuralPlanPath = args.get('--structural-plan')
  const contentPlanPath = args.get('--content-plan')
  const outputDir = path.resolve(args.get('--output-dir') || 'reports/evidence/remediation')
  if (!baseUrl || !summaryPath || !ledgerPath || !pdfAuditPath || approvalPaths.length === 0) {
    throw new Error('必须提供 base-url、summary、ledger、pdf-audit 和 approval-reports')
  }

  const summary = readJson(summaryPath)
  if (summary.status === 'IN_PROGRESS') throw new Error('验收仍在运行，禁止提前修复')
  const pdfAudit = readJson(pdfAuditPath)
  const plan = buildRemediationPlan({
    failedBooks: failedBooks(summary),
    attempts: readJsonLines(ledgerPath),
    approvals: flattenResults(approvalPaths),
    pdfAudits: pdfAudit.results || [],
  })
  const planPath = writeJson(path.join(outputDir, 'remediation-plan.json'), plan)
  if (!args.has('--execute') || plan.summary.automatic === 0) {
    process.stdout.write(`${JSON.stringify({
      mode: args.has('--execute') ? 'NO_AUTOMATIC_ACTION' : 'DRY_RUN',
      planPath,
      summary: plan.summary,
    }, null, 2)}\n`)
    return
  }
  if (!structuralPlanPath || !contentPlanPath) {
    throw new Error('--execute 还必须提供 structural-plan 和 content-plan')
  }

  const adminToken = await loginAdmin(baseUrl)
  const executionPlan = loadExecutionPlan({
    structuralPlanPath: path.resolve(structuralPlanPath),
    contentPlanPath: path.resolve(contentPlanPath),
    suite: 'all',
  })
  const result = await executeRemediationPlan({
    plan,
    reoutline: documentId => jsonRequest(
      baseUrl,
      `/api/knowledge-admin/documents/${documentId}/reoutline`,
      { method: 'POST', headers: { authorization: `Bearer ${adminToken}` } },
    ),
    rerun: async (documentIds, failedQuestionIds) => {
      const studentToken = await registerStudent(baseUrl)
      const exactResult = await runAcceptance({
        baseUrl,
        accessToken: studentToken,
        executionPlan: failedQuestionPlan(executionPlan, documentIds, failedQuestionIds),
        ledgerPath: path.join(outputDir, 'same-question-rerun-attempts.jsonl'),
        summaryPath: path.join(outputDir, 'same-question-rerun-summary.json'),
        runId: `remediation-same-question-${new Date().toISOString().replace(/[:.]/g, '-')}`,
        delayMs: 100,
        requestTimeoutMs: 120_000,
      })
      if (exactResult.status !== 'PASS') return exactResult
      return runAcceptance({
        baseUrl,
        accessToken: studentToken,
        executionPlan: selectedPlan(executionPlan, documentIds),
        ledgerPath: path.join(outputDir, 'book-regression-attempts.jsonl'),
        summaryPath: path.join(outputDir, 'book-regression-summary.json'),
        runId: `remediation-book-regression-${new Date().toISOString().replace(/[:.]/g, '-')}`,
        delayMs: 100,
        requestTimeoutMs: 120_000,
      })
    },
  })
  const resultPath = writeJson(path.join(outputDir, 'remediation-result.json'), result)
  process.stdout.write(`${JSON.stringify({ resultPath, ...result }, null, 2)}\n`)
  process.exitCode = result.status === 'PASS' ? 0 : 1
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${String(error?.message || error)}\n`)
    process.exitCode = 1
  })
}
