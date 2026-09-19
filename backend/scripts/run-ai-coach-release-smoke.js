#!/usr/bin/env node

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const GENERIC_FAILURE = '抱歉，暂时无法回复，请稍后再试。'

function makeUrl(baseUrl, apiPath) {
  const root = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  return new URL(apiPath.replace(/^\//, ''), root).toString()
}

function sanitize(value) {
  return String(value)
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer REDACTED')
    .replace(/eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{4,}(?:\.[a-zA-Z0-9_-]{4,})?/g, 'REDACTED_JWT')
}

async function readJson(response, label) {
  const text = await response.text()
  let body = null
  try { body = text ? JSON.parse(text) : null } catch { body = { message: text } }
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status} ${sanitize(body?.message || '')}`.trim())
  return body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data') ? body.data : body
}

function parseSse(text) {
  const chunks = text.split('\n\n').filter(Boolean)
  let hasDone = false
  let reply = ''
  for (const chunk of chunks) {
    const event = chunk.match(/^event:\s*(.+)$/m)?.[1]?.trim()
    const rawData = chunk.match(/^data:\s*(.+)$/m)?.[1]
    if (event === 'error') {
      let error = null
      try { error = rawData ? JSON.parse(rawData) : null } catch {}
      const code = typeof error?.errorCode === 'string' ? error.errorCode : 'STREAM_REQUEST_FAILED'
      const message = typeof error?.message === 'string' ? error.message : '流式教练问答失败'
      throw new Error(`${code}: ${sanitize(message)}`)
    }
    if (event === 'done') hasDone = true
    if (!event && rawData) {
      try {
        const payload = JSON.parse(rawData)
        if (typeof payload.t === 'string') reply += payload.t
      } catch {}
    }
  }
  if (!hasDone) throw new Error('STREAM_INCOMPLETE: 流式教练问答未完成')
  if (!reply.trim() || reply.trim() === GENERIC_FAILURE) throw new Error('STREAM_EMPTY_REPLY: 流式教练未返回可用答复')
}

async function runAiCoachReleaseSmoke(input) {
  const baseUrl = input.baseUrl
  const fetchImpl = input.fetchImpl || globalThis.fetch
  const randomBytes = input.randomBytes || crypto.randomBytes
  const now = input.now || Date.now
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(baseUrl || '')) {
    throw new Error('验收地址必须是不带路径的 HTTPS 基础地址')
  }
  if (typeof fetchImpl !== 'function') throw new Error('当前 Node.js 环境没有 fetch')

  const marker = `${now()}${randomBytes(4).toString('hex')}`
  const registered = await readJson(await fetchImpl(makeUrl(baseUrl, '/api/auth/register'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      username: `coachsmoke${marker}`,
      password: `CoachSmoke${randomBytes(12).toString('hex')}9`,
      name: '教练发布验收',
      phone: `139${String(Number(marker.slice(-8).replace(/\D/g, '') || 0) % 100_000_000).padStart(8, '0')}`,
      role: 'student',
    }),
  }), 'POST /api/auth/register')
  if (typeof registered?.accessToken !== 'string' || !registered.accessToken) throw new Error('创建临时学生失败')

  const authorized = async (apiPath, init = {}) => readJson(await fetchImpl(makeUrl(baseUrl, apiPath), {
    ...init,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${registered.accessToken}`,
      ...(init.headers || {}),
    },
  }), `${init.method || 'GET'} ${apiPath}`)

  // A published textbook course is deliberately global for new students.  Do
  // not treat a successful chat request as proof that the learning entry is
  // usable: it must also be visible from the student's course browser.
  const coursePage = await authorized('/api/student/learning-courses?limit=50')
  const hasGrade8Math = Array.isArray(coursePage?.items) && coursePage.items.some(item => (
    item?.safeGradeName === '八年级' && item?.safeSubjectName === '数学'
  ))
  if (!hasGrade8Math) throw new Error('GRADE8_MATH_COURSE_UNAVAILABLE: 新注册学生未看到八年级数学教材课程')

  const session = await authorized('/api/student/chat-sessions', {
    method: 'POST',
    headers: {
      'idempotency-key': `coach-release-smoke-session-${marker}`,
      'x-request-id': `coach-release-smoke-session-${marker}`,
      'x-correlation-id': `coach-release-smoke-${marker}`,
    },
    body: JSON.stringify({ subject: '数学', grade: '八年级', kbIds: [] }),
  })
  if (!Number.isInteger(session?.id) || session.id <= 0) throw new Error('教练会话创建失败')

  const stream = await fetchImpl(makeUrl(baseUrl, `/api/student/chat-sessions/${session.id}/messages/stream`), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${registered.accessToken}`,
      'idempotency-key': `coach-release-smoke-stream-${marker}`,
      'x-request-id': `coach-release-smoke-stream-${marker}`,
      'x-correlation-id': `coach-release-smoke-${marker}`,
    },
    body: JSON.stringify({ content: '你好', kbIds: [] }),
  })
  if (!stream.ok) throw new Error(`POST /messages/stream: HTTP ${stream.status}`)
  parseSse(await stream.text())

  const normal = await authorized(`/api/student/chat-sessions/${session.id}/messages`, {
    method: 'POST',
    headers: {
      'idempotency-key': `coach-release-smoke-normal-${marker}`,
      'x-request-id': `coach-release-smoke-normal-${marker}`,
      'x-correlation-id': `coach-release-smoke-${marker}`,
    },
    body: JSON.stringify({ content: '请只回复这一句英文，不要解释：My brother watches TV after dinner.', kbIds: [] }),
  })
  if (typeof normal?.content !== 'string' || !normal.content.trim() || normal.content.trim() === GENERIC_FAILURE) {
    throw new Error('NORMAL_EMPTY_REPLY: 普通教练问答未返回可用答复')
  }

  const history = await authorized(`/api/student/chat-sessions/${session.id}/messages?limit=10`)
  const messages = Array.isArray(history) ? history : history?.items
  const assistantMessage = Array.isArray(messages)
    ? [...messages].reverse().find(message => message?.role === 'assistant' && Number.isInteger(message?.id) && typeof message?.createdAt === 'string')
    : undefined
  if (!assistantMessage) throw new Error('READ_ALOUD_MESSAGE_UNAVAILABLE: 未找到可朗读的助手消息')

  const blocks = await authorized(`/api/student/chat-sessions/${session.id}/read-aloud-blocks/${assistantMessage.id}?contentVersion=${encodeURIComponent(assistantMessage.createdAt)}`)
  const block = Array.isArray(blocks?.blocks) ? blocks.blocks[0] : undefined
  if (typeof block?.id !== 'string') throw new Error('READ_ALOUD_BLOCK_UNAVAILABLE: 助手消息未产生英文朗读块')

  const audioResponse = await fetchImpl(makeUrl(baseUrl, `/api/student/chat-sessions/${session.id}/read-aloud`), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${registered.accessToken}`,
    },
    body: JSON.stringify({
      sourceType: 'assistant_message',
      sourceRef: `chat-message:${assistantMessage.id}`,
      readableBlockRef: block.id,
      contentVersion: assistantMessage.createdAt,
    }),
  })
  const audio = new Uint8Array(await audioResponse.arrayBuffer())
  if (!audioResponse.ok || !audioResponse.headers.get('content-type')?.startsWith('audio/') || audio.byteLength === 0) {
    throw new Error(`READ_ALOUD_SYNTHESIS_FAILED: 英文朗读未返回有效音频（HTTP ${audioResponse.status}）`)
  }

  return {
    status: 'PASS',
    summary: {
      registeredStudent: true,
      grade8MathCourseVisible: true,
      unscopedConversation: true,
      streamedGreeting: true,
      normalGreeting: true,
      englishReadAloud: true,
    },
  }
}

function parseArgs(argv) {
  const args = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--base-url' || arg === '--report') args.set(arg, argv[index += 1])
  }
  return args
}

function writeReport(reportPath, report) {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true, mode: 0o700 })
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
  try { fs.chmodSync(reportPath, 0o600) } catch {}
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const baseUrl = args.get('--base-url') || process.env.XIANGYANG_ACCEPTANCE_BASE_URL
  const report = await runAiCoachReleaseSmoke({ baseUrl })
  if (args.get('--report')) writeReport(path.resolve(args.get('--report')), report)
  process.stdout.write(`${JSON.stringify(report)}\n`)
}

module.exports = { runAiCoachReleaseSmoke, parseSse }

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${sanitize(error?.message || error)}\n`)
    process.exitCode = 1
  })
}
