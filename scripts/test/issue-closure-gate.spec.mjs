import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { assess, digest, marker, runGate, ciReceiptMessage, verifyCIReceipt } from '../issue-closure-gate.mjs'
import { issueAttestation } from '../local-ci-attestation.mjs'
const revision = 'a'.repeat(40)
function fixture(overrides = {}) {
  const issue = { number: 8, title: '学生学习', body: '完成后保存，刷新恢复', state: 'closed', state_reason: 'completed', ...overrides }
  const record = { kind: 'delivered', scope: 'functional', summary: '已实现保存和恢复', requirementsHash: digest(issue), revision, requirements: [{ name: '刷新恢复', result: 'passed', evidence: 'https://github.com/a/b/actions/runs/1' }], tests: [{ command: 'node --test restore.spec.mjs', kind: 'real-integration', result: 'passed', evidence: 'https://github.com/a/b/actions/runs/1' }], remaining: [], parents: [] }
  const evidence = { id: 10, author_association: 'OWNER', user: { login: 'qshanx', type: 'User' }, updated_at: '2026-09-21T10:00:00Z', html_url: 'https://github.com/a/b/issues/8#issuecomment-10', body: marker + '\n' + JSON.stringify(record) }
  const update = () => { evidence.body = marker + '\n' + JSON.stringify(record) }
  return { issue, record, evidence, update, comments: [evidence] }
}
const check = f => assess(f.issue, f.comments, ['qshanx'])
test('requires evidence, not a generic completed comment', () => { const f = fixture(); f.comments = [{ body: '已经完成' }]; assert.match(check(f).errors.join(), /缺少维护者/) })
function closure(kind = 'delivered') {
  const f = fixture()
  if (kind === 'not_planned') {
    f.issue.state_reason = 'not_planned'
    Object.assign(f.record, { kind, decision: '重复，依据 https://github.com/a/b/issues/9' })
    delete f.record.revision
    f.update()
  }
  const time = '2026-09-21T10:01:00Z'
  const token = kind === 'delivered' ? revision : 'not-planned'
  f.approval = { id: 11, user: { login: 'qshanx', type: 'User' }, author_association: 'OWNER',
    created_at: time, updated_at: time, body: `/accept #8 ${token} 10` }
  f.comments.push(f.approval)
  return f
}
test('rejects an untrusted record and stale requirements for delivery', () => {
  const f = fixture()
  f.evidence.author_association = 'NONE'
  assert.match(check(f).errors.join(), /缺少维护者/)
  f.evidence.author_association = 'OWNER'
  f.issue.body += ' 新增条件'
  assert.match(check(f).errors.join(), /需求标题/)
})
test('latest malformed or null record cannot fall back to earlier evidence', () => {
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
test('legacy cancellation requires a fresh confirmation from the designated maintainer', () => {
  const f = fixture({ state_reason: 'not_planned' })
  f.record.kind = 'not_planned'
  delete f.record.tests
  delete f.record.revision
  f.update()
  const command = '/accept #8 not-planned 10'
  assert.equal(check(f).command, command)
  assert.match(check(f).errors.join(), /缺少指定验收人/)
  const approval = { id: 11, author_association: 'OWNER', user: { login: 'qshanx', type: 'User' }, created_at: '2026-09-21T10:01:00Z', updated_at: '2026-09-21T10:01:00Z', body: command }
  for (const patch of [{ user: { login: 'other', type: 'User' } }, { user: { login: 'qshanx', type: 'Bot' } }, { body: '/accept #8 not-planned 12' }, { body: '可以' }]) {
    f.comments = [f.evidence, { ...approval, ...patch }]
    assert.match(check(f).errors.join(), /缺少指定验收人/)
  }
  f.comments = [f.evidence, approval]
  assert.deepEqual(check(f).errors, [])
  f.issue.state_reason = 'completed'
  assert.match(check(f).errors.join(), /not_planned/)
  f.issue.state_reason = 'not_planned'
  f.evidence.updated_at = '2026-09-21T10:02:00Z'
  assert.match(check(f).errors.join(), /缺少指定验收人/)
})
function harness(f) {
  const writes = [], parentComments = [], childComments = [...f.comments]
  const api = async (method, path, body) => {
    if (method === 'GET') return structuredClone(path.endsWith('/8') ? f.issue : { number: 7, state: 'open' })
    if (method === 'LIST') return structuredClone(path.includes('/7/') ? parentComments : childComments)
    writes.push({ method, path, body })
    if (method === 'PATCH' && path.endsWith('/8')) Object.assign(f.issue, body)
    if (method === 'POST') { const row = { id: writes.length + 20, user: { type: 'Bot', login: 'github-actions[bot]' }, ...body }; (path.includes('/7/') ? parentComments : childComments).push(row) }
    return {}
  }
  return { api, writes, childComments }
}
const options = h => ({ api: h.api, repository: 'a/b', number: 8, approvers: ['qshanx'], verifyCI: async () => {} })
test('missing evidence reopens and always records a reason', async () => {
  const f = fixture(); f.comments = []; const h = harness(f); const r = await runGate(options(h)); assert.ok(r.errors.length); assert.equal(f.issue.state, 'open'); assert.equal(h.writes[0].body.state, 'open'); assert.match(h.writes[1].body.body, /缺少维护者/)
})
test('failed trusted CI reopens despite complete delivery evidence', async () => {
  const f = closure(), h = harness(f); await runGate({ ...options(h), verifyCI: async () => { throw new Error('无签名') } }); assert.equal(f.issue.state, 'open')
})
test('a signed CI receipt binds the issue and code tree without requiring a second API identity', async () => {
  const f = closure()
  const now = 1800000000
  const tree = 'b'.repeat(40)
  const input = { repository: 'a/b', issue: f.issue.number, requirementsHash: digest(f.issue), revision }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const key = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const registry = { version: 1, signers: [{ id: 'fixture', publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    repositories: ['a/b'], scopes: ['partial'], runners: ['lab'], notBefore: '2020-01-01T00:00:00Z', notAfter: '2099-01-01T00:00:00Z' }] }
  const localCI = issueAttestation({
    repository: 'a/b', sha: revision, tree, scope: 'partial', runner: 'lab', keyId: 'fixture',
    issuedAt: now - 60, expiresAt: now + 600, privateKey: key, registry,
  }).targetUrl
  const receipt = { tree, localCI, checkedAt: now }
  receipt.signature = sign(null, ciReceiptMessage({ ...input, receipt }), key).toString('base64url')
  f.record.ciReceipt = receipt
  f.update()
  const h = harness(f)
  const result = await runGate({ ...options(h), dryRun: true, verifyCI: async (sha, record, issue) => {
    verifyCIReceipt({ ...input, revision: sha, issue: issue.number, receipt: record.ciReceipt }, { registry, now })
  } })
  assert.deepEqual(result.errors, [])
  assert.deepEqual(h.writes, [])
  assert.throws(() => verifyCIReceipt({ ...input, issue: 9, receipt }, { registry, now }), /回执签名无效/)
  assert.throws(() => verifyCIReceipt({ ...input, receipt }, { registry, now: now + 601 }), /已过期/)
  assert.throws(() => verifyCIReceipt({ ...input, receipt: { ...receipt, tree: 'c'.repeat(40) } }, { registry, now }), /签名无效/)
  f.evidence.user.login = 'another-maintainer'
  assert.match(assess(f.issue, [f.evidence], ['qshanx']).errors.join(), /指定维护账号/)
})
test('successful closure audits and updates parent once; duplicate delivery is idempotent', async () => {
  const f = closure(); f.record.parents = [7]; f.update(); const h = harness(f); const opts = options(h)
  assert.deepEqual((await runGate(opts)).errors, []); assert.equal(f.issue.state, 'closed'); assert.equal(h.writes.length, 2); assert.match(h.writes[0].body.body, /关闭校验通过/); await runGate(opts); assert.equal(h.writes.length, 2)
})
test('read-only preflight provides body hash without any mutations', async () => {
  const f = fixture({ state: 'open' }); f.comments = []; const h = harness(f); const r = await runGate({ ...options(h), dryRun: true }); assert.equal(r.requirementsHash, digest(f.issue)); assert.equal(h.writes.length, 0)
})
for (const kind of ['delivered', 'not_planned']) {
  test(`${kind}: evidence alone cannot authorize preflight or closure`, async () => {
    const f = closure(kind)
    f.comments.pop()
    f.record.approvedBy = 'qshanx'
    f.update()
    const h = harness(f)
    let ci = 0
    const opts = { ...options(h), verifyCI: async () => { ci++ } }
    const pre = await runGate({ ...opts, dryRun: true })
    assert.match(pre.errors.join(), /缺少指定验收人/)
    assert.equal(pre.command, f.approval.body)
    assert.equal(pre.evidencePassed, true)
    assert.equal(pre.closureAllowed, false)
    assert.equal(ci, Number(kind === 'delivered'))
    assert.deepEqual(h.writes, [])
    const result = await runGate(opts)
    assert.equal(result.closureAllowed, false)
    assert.equal(f.issue.state, 'open')
    assert.match(h.writes[1].body.body, /重新打开.*[\s\S]*指定验收人/)
  })
  test(`${kind}: exact new confirmation binds the issue, version and comment after its last edit`, () => {
    const f = closure(kind)
    const { body, user } = f.approval
    for (const patch of [
      { id: 10 }, { body: body.replace('#8', '#9') }, { body: body.replace(' 10', ' 12') },
      { body: body.replace(kind === 'delivered' ? revision : 'not-planned', 'b'.repeat(40)) },
      { body: '> ' + body }, { body: '代为确认\n' + body }, { author_association: 'NONE' },
      { user: { ...user, login: 'another' } }, { user: { ...user, type: 'Bot' } },
      { performed_via_github_app: { id: 1 } }, { created_at: f.evidence.updated_at },
      { updated_at: '2026-09-21T10:02:00Z' },
    ]) {
      f.comments[1] = { ...f.approval, ...patch }
      assert.match(check(f).errors.join(), /缺少指定验收人/, JSON.stringify(patch))
    }
    f.comments[1] = f.approval
    f.evidence.updated_at = '2026-09-21T10:02:00Z'
    assert.match(check(f).errors.join(), /缺少指定验收人/)
  })
  test(`${kind}: authenticated review survives progress and bot receipts but not a scope change`, async () => {
    const f = closure(kind)
    const updated_at = '2026-09-21T10:02:00Z'
    f.comments.push({ ...f.approval, id: 12, body: '进度更新，关联 #123', updated_at },
      { id: 13, user: { type: 'Bot' }, body: '自动回执', updated_at })
    const reason = f.issue.state_reason
    Object.assign(f.issue, { state: 'open', state_reason: null, updated_at })
    const h = harness(f)
    const opts = { ...options(h), verifyCI: async () => assert.equal(kind, 'delivered') }
    const pre = await runGate({ ...opts, dryRun: true })
    assert.deepEqual(pre.errors, [])
    assert.equal(pre.closureAllowed, true)
    assert.equal(pre.approval.id, 11)
    assert.deepEqual(pre.reviewCommentIds, [12])
    assert.deepEqual(h.writes, [])
    Object.assign(f.issue, { state: 'closed', state_reason: reason })
    assert.equal((await runGate(opts)).closureAllowed, true)
    assert.equal(f.issue.state, 'closed')
    assert.equal(h.writes.length, 1)
    assert.match(h.writes[0].body.body, /关闭校验通过。[\s\S]*确认评论 ID：11/)
    f.issue.body += ' 追加验收条件'
    const changed = await runGate(opts)
    assert.match(changed.errors.join(), /需求标题/)
    assert.equal(changed.closureAllowed, false)
    assert.equal(f.issue.state, 'open')
  })
  test(`${kind}: a maintenance checklist added after sign-off requires a new review`, async () => {
    const f = closure(kind)
    const updated_at = '2026-09-21T10:02:00Z'
    f.comments.push({ ...f.approval, id: 12, body: '- [ ] #42 新增必须验收的子项', created_at: updated_at, updated_at })
    const h = harness(f)
    const pre = await runGate({ ...options(h), dryRun: true })
    assert.match(pre.errors.join(), /任务清单/)
    assert.deepEqual(h.writes, [])
    assert.equal((await runGate(options(h))).closureAllowed, false)
    assert.equal(f.issue.state, 'open')
    // Repeating the command does not update the original evidence to cover the new child.
    const later = '2026-09-21T10:03:00Z'
    h.childComments.push({ ...f.approval, id: 13, created_at: later, updated_at: later })
    assert.equal((await runGate({ ...options(h), dryRun: true })).closureAllowed, false)
  })
  test(`${kind}: repeating a confirmation does not clear intervening review items`, async () => {
    for (const body of ['再核一下刷新后是否还在', '- [ ] 刷新后也要保留']) {
      const f = closure(kind)
      const later = '2026-09-21T10:02:00Z'
      const repeat = '2026-09-21T10:03:00Z'
      f.comments.push({ ...f.approval, id: 12, body, created_at: later, updated_at: later },
        { ...f.approval, id: 13, created_at: repeat, updated_at: repeat })
      const h = harness(f)
      const pre = await runGate({ ...options(h), dryRun: true })
      assert.deepEqual(pre.reviewCommentIds, [12])
      assert.equal(pre.closureAllowed, false)
      assert.match(pre.errors.join(), /复核/)
      assert.deepEqual(h.writes, [])
      const post = await runGate(options(h))
      assert.deepEqual(post.reviewCommentIds, [12])
      assert.equal(post.closureAllowed, false)
      assert.equal(f.issue.state, 'open')
      assert.match(h.writes.at(-1).body.body, /复核/)
      const revised = '2026-09-21T10:04:00Z'
      h.childComments.push({ ...f.evidence, id: 14, created_at: revised, updated_at: revised })
      assert.equal((await runGate({ ...options(h), dryRun: true })).closureAllowed, false)
      const signed = '2026-09-21T10:05:00Z'
      h.childComments.push({ ...f.approval, id: 15, body: f.approval.body.replace(/ 10$/, ' 14'), created_at: signed, updated_at: signed })
      const recovered = await runGate({ ...options(h), dryRun: true })
      assert.equal(recovered.closureAllowed, true)
      assert.deepEqual(recovered.reviewCommentIds, [])
    }
  })
  test(`${kind}: all discussion since evidence stays visible, including edits to older comments`, () => {
    const f = closure(kind)
    const between = '2026-09-21T10:00:30Z'
    f.comments.unshift({ ...f.approval, id: 9, body: '更新检查进度', created_at: '2026-09-20T10:00:00Z', updated_at: between })
    f.comments.push({ ...f.approval, id: 12, body: '回执', user: { type: 'Bot' } })
    assert.deepEqual(check(f).reviewCommentIds, [9])
    assert.equal(check(f).closureAllowed, true)
    f.comments.shift()
    const repeat = '2026-09-21T10:03:00Z'
    f.comments.push({ ...f.approval, id: 13, created_at: repeat, updated_at: repeat })
    assert.deepEqual(check(f).reviewCommentIds, [])
    assert.equal(check(f).closureAllowed, true)
  })
  test(`${kind}: sign-off is invalid after replacement, amendment or retroactive confirmation`, async () => {
    for (const mode of ['replacement', 'amendment', 'retroactive']) {
      const f = closure(kind)
      if (mode === 'replacement') f.comments.push({ ...f.evidence, id: 12 })
      if (mode === 'amendment') {
        f.record.summary += ' 变更验收边界'
        f.update()
        f.evidence.updated_at = '2026-09-21T10:02:00Z'
      }
      if (mode === 'retroactive') f.issue.closed_at = '2026-09-21T10:00:45Z'
      const h = harness(f)
      const result = await runGate(options(h))
      assert.match(result.errors.join(), /缺少指定验收人/, mode)
      assert.equal(f.issue.state, 'open')
    }
  })
  test(`${kind}: deleting or replacing confirmation during verification blocks closure`, async () => {
    for (const dryRun of [true, false]) for (const replacement of [[], [{ id: 99 }]]) {
      const f = closure(kind), h = harness(f)
      let lists = 0
      const api = async (...args) => {
        if (args[0] === 'LIST' && ++lists === 2)
          h.childComments.splice(1, 1, ...replacement.map(c => ({ ...f.approval, ...c })))
        return h.api(...args)
      }
      const result = await runGate({ ...options(h), dryRun, api })
      assert.match(result.errors.join(), /确认|授权/)
      assert.equal(result.closureAllowed, false)
      if (dryRun) assert.deepEqual(h.writes, [])
      else assert.equal(f.issue.state, 'open')
    }
  })
}
test('only the last official audit can suppress a new success after a failed attempt', async () => {
  const f = closure(), h = harness(f)
  const opts = options(h)
  await runGate(opts)
  await runGate({ ...opts, verifyCI: async () => { throw Error('CI 失败') } })
  assert.equal(f.issue.state, 'open')
  f.issue.state = 'closed'
  await runGate(opts)
  await runGate(opts)
  assert.deepEqual(h.writes.filter(w => w.method === 'POST').map(w => w.body.body.split('\n')[1]),
    ['关闭校验通过。', '关闭校验未通过，已重新打开。', '关闭校验通过。'])
})
test('missing approval cannot mask a failed CI verification', async () => {
  const h = harness(fixture())
  const result = await runGate({ ...options(h), dryRun: true, verifyCI: async () => { throw Error('未通过签名') } })
  assert.match(result.errors.join(), /未通过签名/)
  assert.match(result.errors.join(), /缺少指定验收人/)
  assert.equal(result.evidencePassed, false)
  assert.equal(result.closureAllowed, false)
})
test('rejects malformed cancellation decisions, unauthorized authors and stale scope', () => {
  const f = fixture({ state_reason: 'not_planned' })
  f.record.kind = 'not_planned'
  const decision = '维护者确认关闭，后续由 #9 跟踪'
  for (const invalid of ['', '   ', { decision }, null]) {
    f.record.decision = invalid
    f.update()
    assert.match(check(f).errors.join(), /缺少明确的关闭决定/)
  }
  f.record.decision = decision
  f.update()
  const maintainer = f.evidence.user
  for (const user of [{ login: 'other', type: 'User' }, { ...maintainer, type: 'Bot' }]) {
    f.evidence.user = user
    assert.match(check(f).errors.join(), /须由指定维护账号/)
  }
  f.evidence.user = maintainer
  f.issue.state_reason = 'completed'
  assert.match(check(f).errors.join(), /not_planned/)
  f.issue.state_reason = 'not_planned'
  f.issue.body += ' 新增条件'
  assert.match(check(f).errors.join(), /需求标题/)
})
test('already reopened issue never gets closed automatically', async () => { const f = fixture({ state: 'open' }), h = harness(f); assert.ok((await runGate(options(h))).skipped); assert.equal(h.writes.length, 0) })
test('concurrent record replacement invalidates the original verification', async () => {
  const f = closure(), h = harness(f); const verifyCI = async () => { h.childComments.push({ ...f.evidence, id: 20 }) }; await runGate({ ...options(h), verifyCI }); assert.equal(f.issue.state, 'open')
})
test('PR numbers are ignored', async () => { const f = fixture({ pull_request: {} }), h = harness(f); assert.ok((await runGate(options(h))).skipped); assert.equal(h.writes.length, 0) })

// Evaluate the actual job guard (restricted boolean/contains subset), not a copy.
// GitHub contains is case-insensitive; undefined optional context is empty.
const workflow = readFileSync(new URL('../../.github/workflows/issue-closure-gate.yml', import.meta.url), 'utf8')
const guard = workflow.match(/    if: >-\n([\s\S]*?)    concurrency:/)[1].trim()
function admitted(eventName, event = {}) {
  const issue = { pull_request: undefined, ...event.issue }
  const comment = { body: '', ...event.comment, user: { type: 'User', ...event.comment?.user } }
  return Boolean(vm.runInNewContext(guard, {
    github: { event_name: eventName, event: { ...event, issue, comment } },
    contains: (body, needle) => String(body ?? '').toLowerCase().includes(needle.toLowerCase()),
  }))
}
test('job guard skips ordinary new comments before runner allocation', () => {
  for (const body of ['', '收到，谢谢', '进度更新，关联 #123', '> 普通引用', 'https://example.com']) {
    assert.equal(admitted('issue_comment', { action: 'created', comment: { body } }), false, body)
  }
})
test('job guard preserves evidence, approval and all supported task checkbox forms', () => {
  for (const body of [marker + '\n{', '/accept #8 not-planned 10', '- [ ] #8', '* [x] #8', '+ [X] #8', '- [ ] [任务](https://github.com/qshanx/xiangyang/issues/8)']) {
    assert.equal(admitted('issue_comment', { action: 'created', comment: { body } }), true, body)
  }
})
test('job guard preserves removals, lifecycle events and read-only dispatch', () => {
  for (const action of ['edited', 'deleted']) {
    assert.equal(admitted('issue_comment', { action, comment: { body: '已移除所有标记' } }), true)
  }
  for (const action of ['closed', 'reopened', 'edited']) assert.equal(admitted('issues', { action }), true)
  assert.equal(admitted('workflow_dispatch'), true)
})
test('job guard still excludes PR comments and bots without changing subscriptions', () => {
  for (const action of ['created', 'edited', 'deleted']) {
    assert.equal(admitted('issue_comment', { action, issue: { pull_request: {} }, comment: { body: marker } }), false)
    assert.equal(admitted('issue_comment', { action, comment: { body: marker, user: { type: 'Bot' } } }), false)
  }
  assert.match(workflow, /types: \[closed, reopened, edited\]/)
  assert.match(workflow, /types: \[created, edited, deleted\]/)
  assert.match(workflow, /cancel-in-progress: false/)
})

test('skipped comments cannot enter the workflow-level pending queue', () => {
  assert.doesNotMatch(workflow, /^concurrency:/m)
  assert.match(workflow, /    concurrency:\n      group: issue-closure-\$\{\{ github.event.issue.number \|\| inputs.issue_number \}\}\n      cancel-in-progress: false/)
})
