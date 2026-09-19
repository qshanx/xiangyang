import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHECKS, evaluateDelivery, hash } from '../scripts/check-delivery.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'benchmark-delivery-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const data = Buffer.from('synthetic evidence: not a real acceptance record')
  writeFileSync(join(root, 'test.txt'), data)
  const target = { baseUrl: 'https://school.example.com', releaseSha: 'a'.repeat(40), role: 'student',
    bookId: 'test-book', sourceSha256: 'b'.repeat(64), courseName: '测试教材', entryPath: '/student/learn' }
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, task: '测试课程可见', target,
    expectations: Object.fromEntries(Object.entries(CHECKS).filter(([, method]) => method === 'browser').map(([id]) => [id, '检查目标教材'])) }))
  const run = { schemaVersion: 1, runId: 'synthetic-test', contractSha256: hash(bytes), target,
    startedAt: '2026-01-01T00:00:00Z', deployedAt: '2026-01-01T01:00:00Z',
    checks: Object.entries(CHECKS).map(([id, method]) => ({ id, method, status: 'PASS',
      summary: 'synthetic test assertion', observedAt: '2026-01-01T02:00:00Z',
      role: 'student', url: 'https://school.example.com/student/learn',
      artifacts: (method === 'browser' ? ['screenshot', 'trace'] : ['log']).map(kind => ({ kind, path: 'test.txt', sha256: hash(data) })) })) }
  return { root, bytes, run, evaluate: () => evaluateDelivery(bytes, run, root, Date.parse('2026-01-02T00:00:00Z')) }
}

test('complete evidence passes only functional delivery, not textbook quality', t => {
  const f = fixture(t)
  assert.equal(f.evaluate().status, 'ONLINE_ACCEPTED')
  assert.equal(f.evaluate().textbookQuality, 'NOT_EVALUATED')
})
test('deployment and health without frontend evidence cannot complete', t => {
  const f = fixture(t)
  f.run.checks = f.run.checks.filter(c => c.method !== 'browser')
  assert.equal(f.evaluate().status, 'DEPLOYED_PENDING_ACCEPTANCE')
  assert.equal(f.evaluate().issues.length, 5)
})
test('frontend blocked is not a product pass or false product failure', t => {
  const f = fixture(t)
  f.run.checks.at(-1).status = 'BLOCKED'
  assert.equal(f.evaluate().status, 'DEPLOYED_PENDING_ACCEPTANCE')
})
test('one failed check cannot be hidden by all other passes', t => {
  const f = fixture(t)
  f.run.checks.at(-1).status = 'FAIL'
  assert.equal(f.evaluate().status, 'FAILED')
})
test('changed contract or stale target version is rejected', t => {
  const f = fixture(t)
  f.run.contractSha256 = 'c'.repeat(64)
  assert.throws(f.evaluate, /RUN_IDENTITY_MISMATCH/)
})
test('stale browser observations and wrong site are rejected', t => {
  const f = fixture(t)
  f.run.checks.at(-1).observedAt = '2026-01-01T00:30:00Z'
  assert.equal(f.evaluate().issues.at(-1).reason, 'NOT_POST_DEPLOY_EVIDENCE')
  f.run.checks.at(-1).observedAt = '2026-01-01T02:00:00Z'
  f.run.checks.at(-1).url = 'http://localhost/student/learn'
  assert.equal(f.evaluate().issues.at(-1).reason, 'BROWSER_PATH_EVIDENCE_MISSING')
})
test('changed evidence and absent screenshots prevent acceptance', t => {
  const f = fixture(t)
  f.run.checks.at(-1).artifacts = f.run.checks.at(-1).artifacts.filter(a => a.kind !== 'screenshot')
  assert.notEqual(f.evaluate().status, 'ONLINE_ACCEPTED')
  writeFileSync(join(f.root, 'test.txt'), 'modified')
  assert.equal(f.evaluate().passed, 0)
})
test('duplicate checks cannot inflate coverage', t => {
  const f = fixture(t)
  f.run.checks.push(f.run.checks[0])
  assert.throws(f.evaluate, /DUPLICATE_OR_UNKNOWN_CHECK/)
})
test('unfilled contract cannot become acceptance evidence', t => {
  const f = fixture(t)
  const contract = JSON.parse(f.bytes)
  contract.target.bookId = 'REPLACE_WITH_ID'
  assert.throws(() => evaluateDelivery(Buffer.from(JSON.stringify(contract)), f.run, f.root), /INVALID_CONTRACT/)
})
