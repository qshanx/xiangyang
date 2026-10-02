import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const {
  createQualityApiClient,
  sanitizeReport,
} = require('../scripts/run-textbook-rag-quality.js')

function jsonResponse(status: number, data: any, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify({ code: status, data }), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

test('公开 API 客户端可完成查询、AI 问答和原文链接校验', async () => {
  const calls: Array<{ url: string; method: string; authorization: string | null }> = []
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET')
    const headers = new Headers(init.headers)
    calls.push({ url, method, authorization: headers.get('authorization') })
    if (url.endsWith('/api/student-v2/sessions') && method === 'POST') {
      return jsonResponse(201, { id: 901 })
    }
    if (url.endsWith('/api/student-v2/sessions/901/knowledge-base') && method === 'PATCH') {
      return jsonResponse(200, { knowledgeBaseId: 74 })
    }
    if (url.endsWith('/api/student-v2/sessions/901/query') && method === 'POST') {
      return jsonResponse(201, { results: [{ chunks: [{ chunkIndex: 99, content: '日照充足' }] }] })
    }
    if (url.endsWith('/api/student-v2/sessions/901/messages') && method === 'POST') {
      return jsonResponse(201, { assistantMessage: { content: '高寒和河谷农业', sources: [] } })
    }
    if (url.includes('/api/student/sources/458/access-url')) {
      return jsonResponse(200, { url: '/api/student/source-files/458?ticket=secret-ticket', expiresInSeconds: 120 })
    }
    if (url.includes('/api/student/source-files/458?ticket=secret-ticket')) {
      return new Response('x', {
        status: 206,
        headers: {
          'content-type': 'application/pdf',
          etag: '"sha256-abc123"',
          'content-range': 'bytes 0-0/100',
        },
      })
    }
    throw new Error(`unexpected request: ${method} ${url}`)
  }
  const client = createQualityApiClient({
    baseUrl: 'http://example.test',
    accessToken: 'private-token',
    fetchImpl,
  })

  const session = await client.createSession({ subject: '地理', id: 'case-1' })
  await client.selectKnowledgeBase(session.id, 74)
  const raw = await client.queryKnowledgeBase(session.id, '青藏地区')
  const answer = await client.sendQuestion(session.id, '青藏地区')
  const source = await client.validateSourceAccess({ documentId: 458, documentVersionId: 19, fileHash: 'abc123', documentName: '教材.pdf' })

  assert.equal(raw.results[0].chunks[0].content, '日照充足')
  assert.equal(answer.assistantMessage.content, '高寒和河谷农业')
  assert.equal(source.passed, true)
  assert.equal(source.sanitizedUrl.includes('secret-ticket'), false)
  assert.equal(calls.some(call => call.url.includes('/api/student/sources/458/access-url?fileHash=abc123&documentVersionId=19')), true)
  assert.equal(calls.slice(0, 5).every(call => call.authorization === 'Bearer private-token'), true)
})

test('报告写入前必须脱敏 Token、ticket 和 Authorization', () => {
  const sanitized = sanitizeReport({
    accessToken: 'top-secret',
    url: '/api/student/source-files/458?ticket=secret-ticket#page=99',
    nested: { authorization: 'Bearer abc.def.ghi' },
  })

  assert.equal(sanitized.accessToken, '[REDACTED]')
  assert.equal(sanitized.nested.authorization, '[REDACTED]')
  assert.equal(sanitized.url.includes('secret-ticket'), false)
  assert.match(sanitized.url, /ticket=REDACTED/)
})
