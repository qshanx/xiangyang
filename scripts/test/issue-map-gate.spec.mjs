import test from 'node:test'
import assert from 'node:assert/strict'
import { taskRefs, loadMap, childRows, syncMaps, mapMarker } from '../issue-map-gate.mjs'
import { assess, digest, marker, auditMarker, runGate } from '../issue-closure-gate.mjs'
const repo = 'qshanx/xiangyang', root = `/repos/${repo}`, revision = 'a'.repeat(40)
const bot = { type: 'Bot', login: 'github-actions[bot]' }
const approver = { type: 'User', login: 'qshanx' }
function fixture() {
  const issues = new Map([1,2,3].map(n => [n,{ number:n,title:`任务${n}`,body:'',state:'open',state_reason:null,author_association:'OWNER',repository_url:`https://api.github.com${root}` }]))
  const comments = new Map(), native = new Map(), writes = []
  let id = 50
  const addComment = (n, body, extra = {}) => { const c = {id:id++,body,issue_url:`https://api.github.com${root}/issues/${n}`,author_association:'OWNER',created_at:'2026-09-21T10:03:00Z',updated_at:'2026-09-21T10:03:00Z',...extra}; if(!comments.has(n))comments.set(n,[]);comments.get(n).push(c);return c }
  const accepted = (n, kind = 'delivered') => {
    const issue = issues.get(n)
    issue.state = 'closed'
    issue.state_reason = kind === 'not_planned' ? 'not_planned' : 'completed'
    const r = { kind, requirementsHash: digest(issue), parents: [], remaining: [] }
    if (kind === 'not_planned') Object.assign(r, { summary: '已取消', decision: '维护者已在本单决定取消' })
    else Object.assign(r, {
      scope: 'functional', summary: '完成', revision,
      requirements: [{ name: '完整路径', result: 'passed', evidence: 'https://example.com/record' }],
      tests: [{ command: 'e2e', kind: 'real-integration', result: 'passed', evidence: 'https://example.com/record' }],
    })
    const record = addComment(n, marker+'\n'+JSON.stringify(r), { user: approver, created_at:'2026-09-21T10:00:00Z', updated_at:'2026-09-21T10:00:00Z' })
    record.html_url = `https://github.com/${repo}/issues/${n}#issuecomment-${record.id}`
    const approval = addComment(n, `/accept #${n} ${r.revision || 'not-planned'} ${record.id}`, { user: approver, created_at:'2026-09-21T10:01:00Z', updated_at:'2026-09-21T10:01:00Z' })
    const audit = addComment(n, `${auditMarker}\n关闭校验通过。\n验收记录：${record.html_url}\n确认评论 ID：${approval.id}`, { user: bot })
    return { record, approval, audit }
  }
  const api=async(method,path,body)=>{
    const m=path.match(/\/issues\/(\d+)(.*)$/), n=Number(m?.[1]), suffix=m?.[2]
    if(method==='LIST') {
      if(path===`${root}/issues?state=all`)return structuredClone([...issues.values()])
      if(path===`${root}/issues/comments`)return structuredClone([...comments.values()].flat())
      if(suffix==='/sub_issues')return (native.get(n)||[]).map(i=>structuredClone(issues.get(i)))
      if(suffix==='/comments')return structuredClone(comments.get(n)||[])
    }
    if(method==='GET') {
      if(suffix==='/parent'){for(const [p,cs]of native)if(cs.includes(n))return structuredClone(issues.get(p));throw Object.assign(new Error('no parent'),{status:404})}
      if(issues.has(n))return structuredClone(issues.get(n))
      throw Object.assign(new Error('not found'),{status:404})
    }
    writes.push({method,path,body})
    if(method==='PATCH'&&suffix===''){Object.assign(issues.get(n),body);return issues.get(n)}
    if(method==='POST'&&suffix==='/comments')return addComment(n,body.body,{user:bot,author_association:'NONE'})
    if(method==='PATCH'&&path.includes('/issues/comments/')){for(const cs of comments.values())for(const c of cs)if(c.id===Number(path.split('/').at(-1)))Object.assign(c,body);return {}}
    throw new Error(`unexpected ${method} ${path}`)
  }
  const args=async n=>({api,repository:repo,map:await loadMap(api,repo),number:n,assess,approvers:['qshanx']})
  return {issues,comments,native,writes,api,addComment,accepted,args}
}
test('only explicit checklists, including checked and same-repo links',()=>{
 assert.deepEqual(taskRefs('- [ ] #2 task\n- [x] [task](https://github.com/qshanx/xiangyang/issues/3)\n关联 #4\n> - [ ] #5\n```\n- [ ] #6\n```\n- [ ] https://github.com/other/repo/issues/7',repo),[2,3])
})
test('discovers reverse parent from maintainer comments even if child omitted parents',async()=>{
 const f=fixture();f.addComment(1,'- [ ] #2');const map=await loadMap(f.api,repo);assert.deepEqual(await map.ancestors(2),[1])
})
test('ignores outsider comments and checklist PR references',async()=>{
 const f=fixture();f.addComment(1,'- [ ] #2',{author_association:'NONE'});f.issues.get(3).pull_request={};f.issues.get(1).body='- [x] #3';const map=await loadMap(f.api,repo);assert.deepEqual(await map.descendants(1),[])
})
for (const kind of ['delivered', 'not_planned']) {
  test(`${kind}: verified PR checklist progress survives both gates, unresolved references do not`, async () => {
    const f = fixture()
    const { approval } = f.accepted(1, kind)
    f.issues.get(3).pull_request = {}
    const receipt = f.addComment(1, '- [x] #3 修复已合并', { user: approver })
    const opts = { api: f.api, repository: repo, number: 1, approvers: ['qshanx'], verifyCI: async () => {}, mapChecks: true }
    const check = () => runGate({ ...opts, dryRun: true })
    const pre = await check()
    assert.equal(pre.closureAllowed, true)
    assert.deepEqual(pre.reviewCommentIds, [receipt.id])
    assert.deepEqual(f.writes, [])
    assert.equal((await runGate(opts)).closureAllowed, true)
    assert.equal(f.issues.get(1).state, 'closed')
    receipt.body = '- [x] [已合入](https://github.com/qshanx/xiangyang/pull/3)'
    const later = '2026-09-21T10:04:00Z'
    f.addComment(1, approval.body, { user: approver, created_at: later, updated_at: later })
    assert.equal((await check()).closureAllowed, true)
    receipt.body += '\n请补验另一项要求'
    assert.equal((await check()).closureAllowed, false)
    receipt.body = '- [x] #3'
    const failed = await runGate({ ...opts, dryRun: true, api: async (...args) => {
      if (args[1].endsWith('issues?state=all')) throw new Error('offline')
      return f.api(...args)
    } })
    assert.equal(failed.closureAllowed, false)
    assert.match(failed.errors.join(), /任务地图读取失败/)
    for (const line of ['- [x] #2', '- [x] #99', '- [ ] 新验收条件', '- [x] https://github.com/other/repo/pull/3']) {
      receipt.body = '- [x] #3 已合入\n' + line
      const mixed = await check()
      assert.equal(mixed.closureAllowed, false)
      assert.match(mixed.errors.join(), /任务清单/)
    }
  })
}
test('a child audit accepts known PR progress but rejects mixed tasks and missing IDs', async () => {
  const f = fixture()
  f.native.set(1, [2])
  f.accepted(2)
  f.accepted(3)
  f.issues.set(4, { number: 4, pull_request: {} })
  const checklist = f.addComment(2, '- [x] #4', { user: approver })
  const child = async args => (await childRows(args)).find(row => row.number === 2)
  const args = await f.args(1)
  assert.equal((await child(args)).passed, true)
  checklist.body += '\n- [x] #3'
  assert.equal((await child(await f.args(1))).passed, false)
  checklist.body = '- [x] #4\n- [x] #99'
  assert.equal((await child(args)).passed, false)
  await assert.rejects(childRows(await f.args(1)), { status: 404 })
})
test('native parent and descendants work without any Markdown',async()=>{
 const f=fixture();f.native.set(1,[2]);f.native.set(2,[3]);const map=await loadMap(f.api,repo);assert.deepEqual(await map.ancestors(3),[2,1]);assert.deepEqual(await map.descendants(1),[2,3])
})
test('checked checkbox cannot replace actual state or acceptance',async()=>{
 const f=fixture();f.issues.get(1).body='- [x] #2\n- [x] #3';f.issues.get(3).state='closed';const rows=await childRows(await f.args(1));assert.deepEqual(rows.map(r=>r.status),['未完成','已关闭，但验收凭据不齐或已失效'])
})
test('valid acceptance and actual gate audit count as completed; body edits revoke it',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.accepted(2);assert.equal((await childRows(await f.args(1)))[0].passed,true);f.issues.get(2).body='changed';assert.equal((await childRows(await f.args(1)))[0].passed,false)
})
test('human text impersonating audit is not trusted',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.accepted(2);f.comments.get(2).at(-1).user={login:'qshanx',type:'User'};assert.equal((await childRows(await f.args(1)))[0].passed,false)
})
test('a child needs both exact audit lines and a successful audit after confirmation', async () => {
  const f = fixture()
  f.native.set(1, [2])
  const { record, approval, audit } = f.accepted(2)
  const passed = async () => (await childRows(await f.args(1)))[0].passed
  const exact = audit.body
  for (const invalid of [
    exact.replace(record.html_url, record.html_url + '0'),
    exact.replace('验收记录：', '其他验收记录：'),
    exact.replace(/\n确认评论 ID：.*/, ''),
    exact + '0',
    exact.replace('关闭校验通过。', '关闭校验通过。已撤销'),
  ]) {
    audit.body = invalid
    assert.equal(await passed(), false, invalid)
  }
  audit.body = exact
  audit.created_at = '2026-09-21T10:00:59Z'
  assert.equal(await passed(), false)
  audit.created_at = approval.created_at
  assert.equal(await passed(), true)
  f.addComment(2, `${auditMarker}\n关闭校验未通过，已重新打开。`, { user: bot })
  assert.equal(await passed(), false)
})
test('a new confirmation must get its own audit even for the same record', async () => {
  const f = fixture()
  f.native.set(1, [2])
  const { approval } = f.accepted(2, 'not_planned')
  const child = async () => (await childRows(await f.args(1)))[0]
  assert.equal((await child()).status, '已确认取消/不做')
  f.addComment(2, approval.body, { user: approver })
  assert.equal((await child()).passed, false)
  const result = await runGate({ ...await f.args(2), mapChecks: true })
  assert.deepEqual(result.errors, [])
  assert.equal((await child()).status, '已确认取消/不做')
})
test('losing a child confirmation reopens a delivered parent but preserves a cancelled parent', async () => {
  const f = fixture()
  for (const parent of [1, 3]) f.issues.get(parent).body = '- [ ] #2'
  f.accepted(1)
  f.accepted(3, 'not_planned')
  const { approval } = f.accepted(2)
  await syncMaps(await f.args(2))
  assert.equal(f.issues.get(1).state, 'closed')
  f.comments.set(2, f.comments.get(2).filter(c => c.id !== approval.id))
  await syncMaps(await f.args(2))
  assert.equal(f.issues.get(1).state, 'open')
  assert.equal(f.issues.get(3).state, 'closed')
  for (const parent of [1, 3]) assert.match(f.comments.get(parent).at(-1).body, /待处理 1/)
})
test('reopened child reopens completed parent and refreshes single map comment',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.issues.get(1).state='closed';f.issues.get(1).state_reason='completed';await syncMaps(await f.args(2));assert.equal(f.issues.get(1).state,'open');assert.match(f.comments.get(1)[0].body,/待处理 1/);const count=f.writes.length;await syncMaps(await f.args(2));assert.equal(f.writes.length,count)
 f.accepted(2);await syncMaps(await f.args(2));assert.equal(f.comments.get(1).filter(c=>c.body.startsWith(mapMarker)).length,1);assert.match(f.comments.get(1)[0].body,/已验收完成 1/)
})
test('cancelled parent is not reopened as if delivered',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.issues.get(1).state='closed';f.issues.get(1).state_reason='not_planned';await syncMaps(await f.args(2));assert.equal(f.issues.get(1).state,'closed')
})
test('cycles and cross-repository native children fail instead of silently completing',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.issues.get(2).body='- [ ] #1';await assert.rejects(async()=> (await loadMap(f.api,repo)).descendants(1),/循环/)
 const g=fixture();g.native.set(1,[2]);g.issues.get(2).repository_url='https://api.github.com/repos/other/repo';await assert.rejects(async()=> (await loadMap(g.api,repo)).descendants(1),/跨仓库/)
})
test('closed parent with its own delivery evidence is rejected for unfinished child',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.accepted(1);const r=await runGate({api:f.api,repository:repo,number:1,approvers:['qshanx'],verifyCI:async()=>{},mapChecks:true});assert.match(r.errors.join(),/子任务 #2/);assert.equal(f.issues.get(1).state,'open')
})
test('graph API failure cannot accept a closed issue',async()=>{
 const f=fixture();f.accepted(1);const api=async(m,p,b)=>{if(p.endsWith('?state=all'))throw new Error('rate limited');return f.api(m,p,b)};const r=await runGate({api,repository:repo,number:1,approvers:['qshanx'],verifyCI:async()=>{},mapChecks:true});assert.match(r.errors.join(),/地图读取失败/);assert.equal(f.issues.get(1).state,'open')
})
test('read-only map preflight never edits parent or child',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';f.accepted(1);const r=await runGate({api:f.api,repository:repo,number:1,approvers:['qshanx'],verifyCI:async()=>{},mapChecks:true,dryRun:true});assert.match(r.errors.join(),/子任务 #2/);assert.equal(f.writes.length,0)
})
test('removing a legacy task list clears stale map instead of retaining old blockers',async()=>{
 const f=fixture();f.issues.get(1).body='- [ ] #2';await syncMaps(await f.args(1));f.issues.get(1).body='该关系已撤销';await syncMaps(await f.args(1));const body=f.comments.get(1).find(c=>c.body.startsWith(mapMarker)).body;assert.match(body,/共 0 项/);assert.match(body,/不据此认定/);assert.doesNotMatch(body,/- #2/)
})
