#!/usr/bin/env node

import { createHash, randomBytes, randomInt } from 'node:crypto'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const subjects = ['语文', '数学', '英语', '物理', '化学', '生物', '地理']
const prompt = '请只根据当前选择的教材，完整列出教材目录的顶层单元或章节、每章直属小节及 PDF 物理起始页。不要混入其他教材；无法确认时请明确说明。最后给出教材来源。'

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function url(baseUrl, path) {
  return new URL(path.replace(/^\//, ''), `${baseUrl.replace(/\/$/, '')}/`).toString()
}

async function request(baseUrl, path, init = {}, token) {
  const response = await fetch(url(baseUrl, path), {
    ...init,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) },
  })
  const raw = await response.text()
  let body = null
  try { body = raw ? JSON.parse(raw) : null } catch { body = { message: raw } }
  if (!response.ok) throw new Error(`${init.method || 'GET'} ${path}: HTTP ${response.status} ${String(body?.message || '')}`)
  return body && Object.hasOwn(body, 'data') ? body.data : body
}

async function register(baseUrl) {
  const marker = `${Date.now()}${randomBytes(3).toString('hex')}`
  const result = await request(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username: `ragqueue${marker}`,
      password: `RagQueue${randomBytes(12).toString('hex')}9`,
      name: '教材独立复核队列',
      phone: `139${String(randomInt(0, 100_000_000)).padStart(8, '0')}`,
      role: 'student',
    }),
  })
  if (!result?.accessToken) throw new Error('临时学生账号创建失败')
  return result.accessToken
}

function redactSource(source) {
  return {
    citationLabel: source?.citationLabel || null,
    documentId: Number(source?.documentId) || null,
    documentName: source?.documentName || null,
    sectionCode: source?.sectionCode || null,
    pageStart: Number(source?.pageStart) || null,
    pageEnd: Number(source?.pageEnd) || null,
    fileHash: source?.fileHash || null,
  }
}

function writeReport(reportPath, value) {
  mkdirSync(dirname(reportPath), { recursive: true, mode: 0o700 })
  const temporary = `${reportPath}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
  renameSync(temporary, reportPath)
  try { writeFileSync(`${reportPath}.sha256`, `${createHash('sha256').update(JSON.stringify(value)).digest('hex')}\n`, { mode: 0o600 }) } catch {}
}

const baseUrl = argument('--base-url') || 'http://127.0.0.1:3001'
const reportPath = resolve(argument('--report') || 'benchmark/results/local-ui/universal-candidates.json')
const onlyKnowledgeBaseId = Number(argument('--knowledge-base-id') || 0)
const token = await register(baseUrl)
const knowledgeBases = new Map()
for (const subject of subjects) {
  const list = await request(baseUrl, `/api/student/knowledge-bases?subject=${encodeURIComponent(subject)}`, {}, token)
  for (const item of Array.isArray(list) ? list : []) {
    if (item?.studentUsable && Number(item?.id) > 0) knowledgeBases.set(Number(item.id), { ...item, subject })
  }
}

const selectedKnowledgeBases = [...knowledgeBases.values()]
  .filter(item => !onlyKnowledgeBaseId || item.id === onlyKnowledgeBaseId)
  .sort((left, right) => left.id - right.id)
if (onlyKnowledgeBaseId && selectedKnowledgeBases.length !== 1) throw new Error(`当前学生端不可见知识库：${onlyKnowledgeBaseId}`)
const report = { schemaVersion: 1, name: '全部教材统一候选问答', generatedAt: new Date().toISOString(), prompt, total: selectedKnowledgeBases.length, results: [] }
for (const knowledgeBase of selectedKnowledgeBases) {
  let result
  try {
    const session = await request(baseUrl, '/api/student-v2/sessions', { method: 'POST', body: JSON.stringify({ subject: knowledgeBase.subject, title: `教材待复核 ${knowledgeBase.id}` }) }, token)
    await request(baseUrl, `/api/student-v2/sessions/${session.id}/knowledge-base`, { method: 'PATCH', body: JSON.stringify({ knowledgeBaseId: knowledgeBase.id }) }, token)
    const answer = await request(baseUrl, `/api/student-v2/sessions/${session.id}/messages`, { method: 'POST', body: JSON.stringify({ content: prompt }) }, token)
    const assistant = answer?.assistantMessage || {}
    result = {
      status: 'PENDING_REVIEW', knowledgeBaseId: knowledgeBase.id, knowledgeBaseName: knowledgeBase.name,
      subject: knowledgeBase.subject, question: prompt, answer: String(assistant.content || ''),
      sources: (Array.isArray(assistant.sources) ? assistant.sources : []).map(redactSource),
    }
  } catch (error) {
    result = {
      status: 'EXECUTION_ERROR', knowledgeBaseId: knowledgeBase.id, knowledgeBaseName: knowledgeBase.name,
      subject: knowledgeBase.subject, question: prompt, answer: '', sources: [], error: String(error?.message || error),
    }
  }
  report.results.push(result)
  writeReport(reportPath, report)
  process.stdout.write(`${JSON.stringify({ completed: report.results.length, total: report.total, knowledgeBaseId: result.knowledgeBaseId, status: result.status })}\n`)
}
report.completedAt = new Date().toISOString()
writeReport(reportPath, report)
