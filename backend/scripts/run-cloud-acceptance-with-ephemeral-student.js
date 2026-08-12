#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const {
  loadExecutionPlan,
  runAcceptance,
} = require('./run-cloud-textbook-api-acceptance.js')

function parseArgs(argv) {
  const args = new Map()
  const booleanFlags = new Set(['--continue-on-failure'])
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index]
    if (!key.startsWith('--')) continue
    if (booleanFlags.has(key)) {
      args.set(key, true)
      continue
    }
    args.set(key, argv[index + 1])
    index += 1
  }
  return args
}

function makeUrl(baseUrl, apiPath) {
  return new URL(apiPath.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString()
}

function randomPhone() {
  const suffix = String(crypto.randomInt(0, 100_000_000)).padStart(8, '0')
  return `139${suffix}`
}

async function registerStudent(baseUrl) {
  const marker = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const username = `accept_${marker}`
  const password = `A${crypto.randomBytes(24).toString('base64url')}9`
  const response = await fetch(makeUrl(baseUrl, '/api/auth/register'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      username,
      password,
      name: '云端教材验收',
      phone: randomPhone(),
      role: 'student',
    }),
    redirect: 'manual',
  })
  const body = await response.json().catch(() => ({}))
  const payload = body?.data && typeof body.data === 'object' ? body.data : body
  if (!response.ok || !payload.accessToken || !payload.user?.id) {
    throw new Error(`创建验收学生失败：HTTP ${response.status} ${body.message || ''}`.trim())
  }
  return {
    accessToken: payload.accessToken,
    identity: {
      userId: Number(payload.user.id),
      username,
      role: 'student',
      createdAt: new Date().toISOString(),
    },
  }
}

function filteredPlan(plan, predicate) {
  const books = plan.books.filter(predicate)
  return {
    ...plan,
    books,
    summary: {
      uniqueTextbookCount: books.length,
      totalQuestionCount: books.reduce((sum, book) => sum + book.questionCount, 0),
    },
  }
}

function writePrivateJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 })
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
  fs.chmodSync(filePath, 0o600)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const baseUrl = args.get('--base-url')
  const structuralPlanPath = path.resolve(args.get('--structural-plan') || '')
  const contentPlanPath = path.resolve(args.get('--content-plan') || '')
  const evidenceRoot = path.resolve(args.get('--evidence-root') || 'reports/evidence/cloud-api-v5')
  const pilotDocumentId = Number(args.get('--pilot-document-id') || 441)
  const delayMs = Number(args.get('--delay-ms') || 500)
  const requestTimeoutMs = Number(args.get('--request-timeout-ms') || 120_000)
  const suite = args.get('--suite') || 'all'
  const continueOnFailure = args.has('--continue-on-failure')
  if (!baseUrl || !fs.existsSync(structuralPlanPath) || !fs.existsSync(contentPlanPath)) {
    throw new Error('必须提供 --base-url、--structural-plan 和 --content-plan')
  }
  if (!Number.isInteger(pilotDocumentId)) throw new Error('--pilot-document-id 必须是整数')
  if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 1_000) {
    throw new Error('--request-timeout-ms 必须是不小于 1000 的整数')
  }

  const loadedPlan = loadExecutionPlan({
    structuralPlanPath,
    contentPlanPath,
    suite,
  })
  const selectedDocumentIds = String(args.get('--document-id') || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
    .map(Number)
    .filter(Number.isInteger)
  const executionPlan = selectedDocumentIds.length > 0
    ? filteredPlan(loadedPlan, book => selectedDocumentIds.includes(book.sourceDocumentId))
    : loadedPlan
  const pilotPlan = filteredPlan(executionPlan, book => book.sourceDocumentId === pilotDocumentId)
  if (pilotPlan.books.length !== 1) throw new Error(`试点教材 ${pilotDocumentId} 不唯一`)
  const remainderPlan = filteredPlan(executionPlan, book => book.sourceDocumentId !== pilotDocumentId)

  const account = await registerStudent(baseUrl)
  writePrivateJson(path.join(evidenceRoot, 'acceptance-student.json'), account.identity)
  process.stdout.write(`${JSON.stringify({
    stage: 'ACCOUNT_CREATED',
    userId: account.identity.userId,
    username: account.identity.username,
    evidenceRoot,
  })}\n`)

  const pilotSummary = await runAcceptance({
    baseUrl,
    accessToken: account.accessToken,
    executionPlan: pilotPlan,
    ledgerPath: path.join(evidenceRoot, 'pilot-attempts.jsonl'),
    summaryPath: path.join(evidenceRoot, 'pilot-summary.json'),
    runId: `cloud-api-v5-pilot-${pilotDocumentId}`,
    delayMs,
    requestTimeoutMs,
    stopOnFirstFailure: !continueOnFailure,
  })
  process.stdout.write(`${JSON.stringify({ stage: 'PILOT_FINISHED', status: pilotSummary.status, counts: pilotSummary.counts })}\n`)
  if (pilotSummary.status !== 'PASS') {
    process.exitCode = 2
    return
  }

  const remainderSummary = await runAcceptance({
    baseUrl,
    accessToken: account.accessToken,
    executionPlan: remainderPlan,
    ledgerPath: path.join(evidenceRoot, 'full-attempts.jsonl'),
    summaryPath: path.join(evidenceRoot, 'full-summary.json'),
    runId: 'cloud-api-v5-full-remainder',
    delayMs,
    requestTimeoutMs,
    stopOnFirstFailure: !continueOnFailure,
  })
  const combined = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    status: pilotSummary.status === 'PASS' && remainderSummary.status === 'PASS' ? 'PASS' : 'FAIL',
    expected: {
      uniqueTextbookCount: executionPlan.summary.uniqueTextbookCount,
      totalQuestionCount: executionPlan.summary.totalQuestionCount,
    },
    pilot: pilotSummary,
    remainder: remainderSummary,
  }
  writePrivateJson(path.join(evidenceRoot, 'combined-summary.json'), combined)
  process.stdout.write(`${JSON.stringify({
    stage: 'FULL_FINISHED',
    status: combined.status,
    pilot: pilotSummary.counts,
    remainder: remainderSummary.counts,
  })}\n`)
  process.exitCode = combined.status === 'PASS' ? 0 : 1
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${String(error?.message || error)}\n`)
    process.exitCode = 1
  })
}
