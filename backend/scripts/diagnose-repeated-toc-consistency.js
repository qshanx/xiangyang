#!/usr/bin/env node

const crypto = require('node:crypto')

function makeUrl(baseUrl, apiPath) {
  return new URL(apiPath.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString()
}

async function jsonRequest(baseUrl, apiPath, init = {}, token = '') {
  const response = await fetch(makeUrl(baseUrl, apiPath), {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  })
  const body = await response.json().catch(() => ({}))
  const payload = body?.data && typeof body.data === 'object' ? body.data : body
  if (!response.ok) throw new Error(`${init.method || 'GET'} ${apiPath}: HTTP ${response.status} ${body.message || ''}`.trim())
  return payload
}

async function registerStudent(baseUrl) {
  const suffix = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const result = await jsonRequest(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `toc_diag_${suffix}`,
      password: `A${crypto.randomBytes(24).toString('base64url')}9`,
      name: '目录一致性诊断',
      phone: `139${String(crypto.randomInt(0, 100_000_000)).padStart(8, '0')}`,
      role: 'student',
    }),
  })
  if (!result.accessToken) throw new Error('注册响应缺少 accessToken')
  return result.accessToken
}

function summarizeAnswer(answer) {
  const content = String(answer?.content || '')
  return {
    content,
    hasUpper: /六年级上册|上册语文/.test(content),
    hasLower: /六年级下册|下册语文/.test(content),
    sourceDocumentIds: [...new Set((answer?.sources || []).map(source => Number(source.documentId)).filter(Number.isInteger))],
  }
}

async function main() {
  const baseUrl = process.argv[2] || process.env.XIANGYANG_ACCEPTANCE_BASE_URL
  const knowledgeBaseId = Number(process.argv[3] || 73)
  const attempts = Number(process.argv[4] || 4)
  const question = process.argv[5] || '帮我输出本册学习的章节目录'
  if (!baseUrl || !Number.isInteger(knowledgeBaseId) || attempts < 2) {
    throw new Error('用法: node diagnose-repeated-toc-consistency.js <baseUrl> [knowledgeBaseId] [attempts] [question]')
  }

  const token = await registerStudent(baseUrl)
  const results = []
  for (let index = 0; index < attempts; index += 1) {
    const session = await jsonRequest(baseUrl, '/api/student-v2/sessions', {
      method: 'POST',
      body: JSON.stringify({ subject: '语文', title: `目录一致性诊断 #${index + 1}` }),
    }, token)
    await jsonRequest(baseUrl, `/api/student-v2/sessions/${session.id}/knowledge-base`, {
      method: 'PATCH',
      body: JSON.stringify({ knowledgeBaseId }),
    }, token)
    const response = await jsonRequest(baseUrl, `/api/student-v2/sessions/${session.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content: question }),
    }, token)
    results.push({
      attempt: index + 1,
      sessionId: session.id,
      queryDetail: response.queryDetail || null,
      ...summarizeAnswer(response.assistantMessage),
    })
  }

  const variants = [...new Set(results.map(result => JSON.stringify({
    hasUpper: result.hasUpper,
    hasLower: result.hasLower,
    sourceDocumentIds: result.sourceDocumentIds,
    content: result.content.replace(/\s+/g, ' ').trim(),
  })))]
  const completeCombinedScope = results.every(result => (
    result.hasUpper
    && result.hasLower
    && result.sourceDocumentIds.length >= 2
  ))
  const passed = variants.length === 1 && completeCombinedScope
  process.stdout.write(`${JSON.stringify({ passed, knowledgeBaseId, question, variants: variants.length, results }, null, 2)}\n`)
  process.exitCode = passed ? 0 : 2
}

main().catch(error => {
  process.stderr.write(`${String(error?.message || error)}\n`)
  process.exitCode = 1
})
