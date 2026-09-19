import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const { runAiCoachReleaseSmoke } = require('../scripts/run-ai-coach-release-smoke.js')

test('release smoke registers a student and verifies both streamed and normal coach replies', async () => {
  const requests: Array<{ method: string; path: string; body?: unknown; idempotencyKey: string | null }> = []
  const response = (data: unknown, init?: ResponseInit) => new Response(JSON.stringify({ code: 200, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
  const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input.toString())
    const method = init?.method || 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    const idempotencyKey = new Headers(init?.headers).get('idempotency-key')
    requests.push({ method, path: url.pathname, body, idempotencyKey })
    if (url.pathname === '/api/auth/register') return response({ accessToken: 'temporary-test-token' })
    if (url.pathname === '/api/student/learning-courses') return response({
      schemaVersion: 1, asOf: '2026-09-03T00:00:00.000Z', browseVersion: 'a'.repeat(64), nextCursor: null,
      items: [{ courseRef: 'course:56', safeTitle: '八年级数学', subjectRef: 'subject:2', safeSubjectName: '数学', gradeRef: 'grade:8', safeGradeName: '八年级', completedLessons: 0, totalLessons: 1, progressPercent: 0, lastCompletedAt: null, nextLessonRef: 'lesson:1', nextLessonTitle: '第一课' }],
    })
    if (url.pathname === '/api/student/knowledge-bases') return response([{
      id: 11,
      name: '八年级数学教材',
      subjectName: '数学',
      studentUsable: true,
    }])
    if (url.pathname === '/api/student/chat-sessions') {
      if (!idempotencyKey) return response({ message: '必须提供有效的 Idempotency-Key' }, { status: 400 })
      return response({ id: 27, selectedKbIds: '[]' })
    }
    if (url.pathname === '/api/student/chat-sessions/27/messages/stream') {
      return new Response('event: start\ndata: {}\n\ndata: {"t":"你好，我是Seven老师。"}\n\nevent: done\ndata: {}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    if (url.pathname === '/api/student/chat-sessions/27/messages' && method === 'POST') {
      return response({ content: 'My brother watches TV after dinner.' })
    }
    if (url.pathname === '/api/student/chat-sessions/27/messages' && method === 'GET') {
      return response({ items: [{ id: 29, role: 'assistant', createdAt: '2026-09-19T08:00:00.000Z' }] })
    }
    if (url.pathname === '/api/student/chat-sessions/27/read-aloud-blocks/29') {
      return response({ blocks: [{ id: 'english-block:0' }] })
    }
    if (url.pathname === '/api/student/chat-sessions/27/read-aloud') {
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
    }
    return response({ message: 'unexpected request' }, { status: 404 })
  }

  const report = await runAiCoachReleaseSmoke({
    baseUrl: 'https://acceptance.example.com',
    fetchImpl,
    randomBytes: () => Buffer.from('a1b2c3d4', 'hex'),
    now: () => 1_788_400_000_000,
  })

  assert.deepEqual(report, {
    status: 'PASS',
    summary: {
      registeredStudent: true,
      grade8MathCourseVisible: true,
      unscopedConversation: true,
      streamedGreeting: true,
      normalGreeting: true,
      englishReadAloud: true,
    },
  })
  assert.deepEqual(requests.map(request => `${request.method} ${request.path}`), [
    'POST /api/auth/register',
    'GET /api/student/learning-courses',
    'POST /api/student/chat-sessions',
    'POST /api/student/chat-sessions/27/messages/stream',
    'POST /api/student/chat-sessions/27/messages',
    'GET /api/student/chat-sessions/27/messages',
    'GET /api/student/chat-sessions/27/read-aloud-blocks/29',
    'POST /api/student/chat-sessions/27/read-aloud',
  ])
  assert.deepEqual(requests[2].body, { subject: '数学', grade: '八年级', kbIds: [] })
  assert.match(requests[2].idempotencyKey || '', /^coach-release-smoke-session-/)
  assert.equal((requests[3].body as any).content, '你好')
  assert.equal((requests[4].body as any).content, '请只回复这一句英文，不要解释：My brother watches TV after dinner.')
  assert.deepEqual(requests[7].body, {
    sourceType: 'assistant_message',
    sourceRef: 'chat-message:29',
    readableBlockRef: 'english-block:0',
    contentVersion: '2026-09-19T08:00:00.000Z',
  })
})

test('release smoke rejects an SSE error instead of accepting the generic fallback symptom', async () => {
  const response = (data: unknown, init?: ResponseInit) => new Response(JSON.stringify({ code: 200, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })
  const fetchImpl = async (input: string | URL | Request) => {
    const path = new URL(typeof input === 'string' ? input : input.toString()).pathname
    if (path === '/api/auth/register') return response({ accessToken: 'temporary-test-token' })
    if (path === '/api/student/learning-courses') return response({ items: [{ safeGradeName: '八年级', safeSubjectName: '数学' }] })
    if (path === '/api/student/knowledge-bases') return response([{ id: 11, name: '八年级数学教材', studentUsable: true }])
    if (path === '/api/student/chat-sessions') return response({ id: 27, selectedKbIds: '[11]' })
    if (path.endsWith('/messages/stream')) {
      return new Response('event: error\ndata: {"errorCode":"STREAM_REQUEST_FAILED","message":"learning evidence unavailable"}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    throw new Error(`unexpected request: ${path}`)
  }

  await assert.rejects(
    () => runAiCoachReleaseSmoke({ baseUrl: 'https://acceptance.example.com', fetchImpl }),
    /STREAM_REQUEST_FAILED/,
  )
})

test('release smoke does not require a new student to have a textbook grant', async () => {
  const requests: Array<{ path: string; body?: any }> = []
  const response = (data: unknown) => new Response(JSON.stringify({ code: 200, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
  const fetchImpl = async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(typeof input === 'string' ? input : input.toString()).pathname
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    requests.push({ path, body })
    if (path === '/api/auth/register') return response({ accessToken: 'temporary-test-token' })
    if (path === '/api/student/learning-courses') return response({ items: [{ safeGradeName: '八年级', safeSubjectName: '数学' }] })
    if (path === '/api/student/knowledge-bases') return response([])
    if (path === '/api/student/chat-sessions') return response({ id: 27, selectedKbIds: '[]' })
    if (path.endsWith('/messages/stream')) {
      return new Response('data: {"t":"你好，我是Seven老师。"}\n\nevent: done\ndata: {}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })
    }
    if (path.endsWith('/messages') && init?.method === 'POST') return response({ content: 'My brother watches TV after dinner.' })
    if (path.endsWith('/messages') && (!init?.method || init.method === 'GET')) {
      return response({ items: [{ id: 29, role: 'assistant', createdAt: '2026-09-19T08:00:00.000Z' }] })
    }
    if (path.endsWith('/read-aloud-blocks/29')) return response({ blocks: [{ id: 'english-block:0' }] })
    if (path.endsWith('/read-aloud')) {
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
    }
    throw new Error(`unexpected request: ${path}`)
  }

  const report = await runAiCoachReleaseSmoke({ baseUrl: 'https://acceptance.example.com', fetchImpl })

  assert.equal(report.status, 'PASS')
  assert.equal(requests.some(request => request.path === '/api/student/knowledge-bases'), false)
  assert.deepEqual(requests.find(request => request.path === '/api/student/chat-sessions')?.body?.kbIds, [])
})
