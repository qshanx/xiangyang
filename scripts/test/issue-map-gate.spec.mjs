import test from 'node:test'
import assert from 'node:assert/strict'
import { taskRefs, loadMap, childRows, syncMaps, mapMarker } from '../issue-map-gate.mjs'
import { assess, digest, marker, auditMarker, runGate } from '../issue-closure-gate.mjs'
const repo = 'qshanx/xiangyang', root = `/repos/${repo}`, revision = 'a'.repeat(40)
const bot = { type: 'Bot', login: 'github-actions[bot]' }
function fixture() {
  const issues = new Map([1,2,3].map(n => [n,{ number:n,title:`任务${n}`,body:'',state:'open',state_reason:null,author_association:'OWNER',repository_url:`https://api.github.com${root}` }]))
  const comments = new Map(), native = new Map(), writes = []
  let id = 50
  const addComment = (n, body, extra = {}) => { const c = {id:id++,body,issue_url:`https://api.github.com${root}/issues/${n}`,author_association:'OWNER',created_at:'2026-09-21T10:03:00Z',updated_at:'2026-09-21T10:03:00Z',...extra}; if(!comments.has(n))comments.set(n,[]);comments.get(n).push(c);return c }
  const accepted = n => {
    const issue=issues.get(n);issue.state='closed';issue.state_reason='completed'
    const r={kind:'delivered',scope:'functional',summary:'完成',revision,requirementsHash:digest(issue),parents:[],remaining:[],requirements:[{name:'完整路径',result:'passed',evidence:'https://example.com/record'}],tests:[{command:'e2e',kind:'real-integration',result:'passed',evidence:'https://example.com/record'}]}
    const c=addComment(n,marker+'\n'+JSON.stringify(r),{updated_at:'2026-09-21T10:00:00Z'});c.html_url=`https://github.com/${repo}/issues/${n}#issuecomment-${c.id}`
    addComment(n,`/accept #${n} ${revision} ${c.id}`,{user:{login:'qshanx',type:'User'}})
    addComment(n,`${auditMarker}\n关闭校验通过。\n验收记录：${c.html_url}`,{user:bot})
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
test('closed parent with its own approval is rejected for unfinished child',async()=>{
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
