import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, digest, marker, runGate } from '../issue-closure-gate.mjs'
const revision = 'a'.repeat(40)
function fixture(overrides = {}) {
  const issue = { number: 8, title: '学生学习', body: '完成后保存，刷新恢复', state: 'closed', state_reason: 'completed', ...overrides }
  const record = { kind: 'delivered', scope: 'functional', summary: '已实现保存和恢复', requirementsHash: digest(issue), revision, requirements: [{ name: '刷新恢复', result: 'passed', evidence: 'https://github.com/a/b/actions/runs/1' }], tests: [{ command: 'node --test restore.spec.mjs', kind: 'real-integration', result: 'passed', evidence: 'https://github.com/a/b/actions/runs/1' }], remaining: [], parents: [] }
  const evidence = { id: 10, author_association: 'OWNER', user: { login: 'qshanx', type: 'User' }, updated_at: '2026-09-21T10:00:00Z', html_url: 'https://github.com/a/b/issues/8#issuecomment-10', body: marker + '\n' + JSON.stringify(record) }
  const approval = { id: 11, author_association: 'OWNER', user: { login: 'qshanx', type: 'User' }, created_at: '2026-09-21T10:01:00Z', body: `/accept #8 ${revision} 10` }
  const update = () => { evidence.body = marker + '\n' + JSON.stringify(record) }
  return { issue, record, evidence, approval, update, comments: [evidence, approval] }
}
const check = f => assess(f.issue, f.comments, ['qshanx'])
test('requires evidence, not a generic completed comment', () => { const f = fixture(); f.comments = [{ body: '已经完成' }]; assert.match(check(f).errors.join(), /缺少维护者/) })
test('accepts exact approved record with real path evidence', () => assert.deepEqual(check(fixture()).errors, []))
test('rejects body/title changes and edited record after approval', () => {
  const f = fixture(); f.issue.body += ' 新增条件'; assert.match(check(f).errors.join(), /需求标题/)
  f.record.requirementsHash = digest(f.issue); f.update(); f.evidence.updated_at = '2026-09-21T10:02:00Z'; assert.match(check(f).errors.join(), /缺少指定验收人/)
})
test('rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations', () => {
  for (const patch of [{ user: { login: 'other', type: 'User' } }, { user: { login: 'qshanx', type: 'Bot' } }, { body: `/accept #8 ${'b'.repeat(40)} 10` }, { body: `/accept #8 ${revision} 12` }, { body: '可以' }]) {
    const f = fixture(); Object.assign(f.approval, patch); assert.match(check(f).errors.join(), /缺少指定验收人/)
  }
})
test('latest malformed or null record cannot fall back to old approval', () => {
  for (const body of [marker + '\n{', marker + '\nnull']) { const f = fixture(); f.comments.push({ ...f.evidence, id: 12, body }); assert.ok(check(f).errors.length) }
})
test('rejects failed/skipped tests, remaining work and mock-only functional checks', () => {
  for (const status of ['failed', 'skipped', 'not-run']) { const f = fixture(); f.record.tests[0].result = status; f.update(); assert.ok(check(f).errors.length) }
  const f = fixture(); f.record.tests[0].kind = 'mock-browser'; f.update(); assert.match(check(f).errors.join(), /真实集成/)
  f.record.remaining = ['未测试']; f.update(); assert.match(check(f).errors.join(), /未完成项/)
  f.record.tests = {}; f.update(); assert.ok(check(f).errors.length)
})
test('rejects local file evidence and self/cyclic immediate parent', () => {
  const f = fixture(); f.record.tests[0].evidence = '/tmp/results'; f.record.parents = [8]; f.update(); assert.ok(check(f).errors.length >= 2)
})
test('cancellation requires reason, fresh human approval and not_planned closure', () => {
  const f = fixture({ state_reason: 'not_planned' }); f.record.kind = 'not_planned'; delete f.record.tests; delete f.record.revision; f.update(); f.approval.body = '/accept #8 not-planned 10'; assert.deepEqual(check(f).errors, [])
  f.issue.state_reason = 'completed'; assert.ok(check(f).errors.length)
})
function harness(f) {
  const writes = [], parentComments = [], childComments = [...f.comments]
  const api = async (method, path, body) => {
    if (method === 'GET') return structuredClone(path.endsWith('/8') ? f.issue : { number: 7, state: 'open' })
    if (method === 'LIST') return structuredClone(path.includes('/7/') ? parentComments : childComments)
    writes.push({ method, path, body })
    if (method === 'PATCH' && path.endsWith('/8')) Object.assign(f.issue, body)
    if (method === 'POST') { const row = { id: writes.length + 20, user: { type: 'Bot' }, ...body }; (path.includes('/7/') ? parentComments : childComments).push(row) }
    return {}
  }
  return { api, writes, childComments }
}
const options = h => ({ api: h.api, repository: 'a/b', number: 8, approvers: ['qshanx'], verifyCI: async () => {} })
test('missing evidence reopens and always records a reason', async () => {
  const f = fixture(); f.comments = []; const h = harness(f); const r = await runGate(options(h)); assert.ok(r.errors.length); assert.equal(f.issue.state, 'open'); assert.equal(h.writes[0].body.state, 'open'); assert.match(h.writes[1].body.body, /缺少维护者/)
})
test('failed trusted CI reopens even with human approval', async () => {
  const f = fixture(), h = harness(f); await runGate({ ...options(h), verifyCI: async () => { throw new Error('无签名') } }); assert.equal(f.issue.state, 'open')
})
test('successful closure audits and updates parent once; duplicate delivery is idempotent', async () => {
  const f = fixture(); f.record.parents = [7]; f.update(); const h = harness(f); const opts = options(h)
  assert.deepEqual((await runGate(opts)).errors, []); assert.equal(f.issue.state, 'closed'); assert.equal(h.writes.length, 2); await runGate(opts); assert.equal(h.writes.length, 2)
})
test('read-only preflight provides body hash without any mutations', async () => {
  const f = fixture({ state: 'open' }); f.comments = []; const h = harness(f); const r = await runGate({ ...options(h), dryRun: true }); assert.equal(r.requirementsHash, digest(f.issue)); assert.equal(h.writes.length, 0)
})
test('already reopened issue never gets closed automatically', async () => { const f = fixture({ state: 'open' }), h = harness(f); assert.ok((await runGate(options(h))).skipped); assert.equal(h.writes.length, 0) })
test('concurrent record replacement invalidates the original verification', async () => {
  const f = fixture(), h = harness(f); const verifyCI = async () => { h.childComments.push({ ...f.evidence, id: 20 }) }; await runGate({ ...options(h), verifyCI }); assert.equal(f.issue.state, 'open')
})
test('PR numbers are ignored', async () => { const f = fixture({ pull_request: {} }), h = harness(f); assert.ok((await runGate(options(h))).skipped); assert.equal(h.writes.length, 0) })
