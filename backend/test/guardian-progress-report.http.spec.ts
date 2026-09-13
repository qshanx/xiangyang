import { test } from 'node:test'
import * as assert from 'node:assert/strict'

const base = process.env.PARENT_REPORT_ACCEPTANCE_HTTP_URL
test('real HTTP login, role authorization, date validation and private report response', { skip: !base }, async () => {
  const url = new URL(base!)
  assert.equal(url.origin, 'http://127.0.0.1:55307')
  const unpack = (v: any) => v?.data?.data ?? v?.data ?? v
  const login = async (role: string) => {
    const response = await fetch(`${url.origin}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: '19900000602', password: 'ParentReport602!', role }) })
    assert.equal(response.status, 201)
    return unpack(await response.json())
  }
  const parent = await login('parent'), student = await login('student')
  assert.ok(parent.accessToken); assert.ok(student.accessToken)
  const headers = { Authorization: `Bearer ${parent.accessToken}` }
  const childrenResponse = await fetch(`${url.origin}/api/parent/task-summary-children`, { headers })
  const children = unpack(await childrenResponse.json())
  assert.equal(children.length, 1); assert.equal(children[0].accessMode, 'shared_self')
  const endpoint = `${url.origin}/api/parent/children/${children[0].id}/progress-report`
  const response = await fetch(endpoint, { headers })
  assert.equal(response.status, 200); assert.match(response.headers.get('cache-control')!, /private, no-store/)
  const report = unpack(await response.json())
  assert.equal(report.summary.completed, 1); assert.equal(report.backlog.length, 1)
  assert.deepEqual(report.items.map((i: any) => i.practiceResult).sort(), ['needs_review', 'passed', 'unverified'])
  const labeled = report.items.find((i: any) => i.knowledgePointSource === 'ai')
  assert.ok(labeled); assert.equal(labeled.knowledgePoint, '分数比较')
  assert.equal(labeled.practiceBasis, 'dialogue_needs_review')
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE|userAnswer|coachingState|reflection/)
  assert.equal((await fetch(endpoint)).status, 401)
  assert.equal((await fetch(endpoint, { headers: { Authorization: `Bearer ${student.accessToken}` } })).status, 403)
  assert.equal((await fetch(`${url.origin}/api/parent/children/${children[0].id + 9999}/progress-report`, { headers })).status, 403)
  for (const query of ['from=2026-02-30&to=2026-03-01', 'from=2026-09-13', 'debug=true', 'from=2026-01-01&to=2026-09-13']) assert.equal((await fetch(`${endpoint}?${query}`, { headers })).status, 416)
})
