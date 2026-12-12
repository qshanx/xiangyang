import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachPreview } from '../src/views/student/coach-preview.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b }); return {promise,resolve,reject} }
const attachment = (name='A',type='txt') => ({kind:'attachment',attachment:{fileName:name,type,url:`/${name}`,size:1,mimeType:'text/plain'}})
const source = (fileType='docx') => ({kind:'source',source:{documentName:'B',documentRef:'document:2',chunkRef:'chunk:3',revisionRef:`sha256:${'a'.repeat(64)}`,documentVersionId:19,fileType,pageStart:7}})
function fixture(t, useFileUrl = false, isDesktop) {
 const calls=[], windows=[], revoked=[]
 const load=(kind,args)=>{const d=deferred();calls.push({kind,args,...d});return d.promise}
 const module=createCoachPreview({privateImage:(...a)=>load('privateImage',a),attachment:(...a)=>load('attachment',a),materials:{...(isDesktop ? {page:(...a)=>load('page',a)} : {}),preview:(...a)=>load('preview',a),file:(...a)=>load('file',a),...(useFileUrl?{fileUrl:(...a)=>load('fileUrl',a)}:{})},browser:{isDesktop:isDesktop ?? (()=>true),open:()=>{const w={closed:false,url:'',close(){this.closed=true},navigate(url){this.url=url}};windows.push(w);return w},createURL:()=> 'blob:test',revokeURL:url=>revoked.push(url)}})
 t.after(module.dispose);return {module,calls,windows,revoked}
}
test('同一保存引用按当前桌面开关选择单页或原阅读器，旧入口不新增站内提示', async t => {
  let desktop = false
  const {module, calls, windows} = fixture(t, true, () => desktop)
  const saved = source('pdf')
  const original = module.open(saved)
  assert.equal(calls[0].kind, 'fileUrl')
  assert.equal(windows.length, 1)
  assert.equal(calls[0].args[3], 19)
  calls[0].resolve('/api/student/source-files/2?ticket=synthetic')
  await original
  assert.equal(windows[0].url, '/api/student/source-files/2?ticket=synthetic#page=7')
  assert.equal(module.state.value.kind, 'file')
  assert.equal(module.state.value.status, 'ready')
  desktop = true
  const inline = module.open(saved)
  assert.equal(calls[1].kind, 'page')
  assert.deepEqual(calls[1].args.slice(2,4), [7,19])
  calls[1].resolve(new Blob(['page'], { type: 'image/png' }))
  await inline
  module.settlePage(module.state.value.url, true)
  assert.equal(module.state.value.kind, 'source-page')
  assert.equal(module.state.value.status, 'ready')
  assert.equal(windows.length, 1)
})
test('close A then open B: stale result neither overwrites B nor ends its loading',async t=>{
 const {module:m,calls}=fixture(t);const a=m.open(attachment());m.close();assert.equal(calls[0].args[1].aborted,true);const b=m.open(source());calls[0].resolve({content:'A'});await a
 assert.equal(m.state.value.title,'B');assert.equal(m.state.value.status,'loading');assert.equal(m.state.value.content,'');calls[1].resolve({content:'B'});await b;assert.equal(m.state.value.content,'B')
})
test('newest response wins across both readers even when older request fails last',async t=>{
 const {module:m,calls}=fixture(t);const a=m.open(source()),b=m.open(attachment('new'));calls[1].resolve({content:'new'});await b;calls[0].reject(Error('old'));await a;assert.equal(m.state.value.content,'new');assert.equal(m.state.value.status,'ready')
})
for(const event of ['close','identity','dispose'])for(const type of ['docx','pdf'])test(`${event} isolates late ${type} responses`,async t=>{
 const {module:m,calls,windows,revoked}=fixture(t);const p=m.open(source(type))
 if(event==='identity')invalidateSessionEpoch();else m[event]()
 calls[0].resolve(type==='pdf'?new Blob(['pdf']):{content:'old'});await p;if(type==='pdf'){assert.equal(windows[0].closed,true);assert.equal(windows[0].url,'');}assert.equal(m.state.value.kind,'closed');assert.deepEqual(revoked,[])
})
test('historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal',async t=>{
 const {module:m,calls,windows,revoked}=fixture(t);const text=m.open(source());assert.equal(calls[0].args[4],19);calls[0].resolve({content:'historical'});await text
 const pdf=m.open(source('pdf'));assert.equal(windows.length,1);assert.equal(calls[1].args[3],19);calls[1].resolve(new Blob(['pdf']));await pdf;assert.equal(windows[0].url,'blob:test#page=7');m.dispose();assert.deepEqual(revoked,['blob:test'])
})
for(const status of [403,500])test(`HTTP ${status} is visible as failed; reopening can recover`,async t=>{
 const {module:m,calls}=fixture(t);const a=m.open(attachment());calls[0].reject({response:{status}});await a;assert.equal(m.state.value.status,'failed');assert.match(m.state.value.content,status===403?/权限/:/500/)
 const b=m.open(attachment());calls[1].resolve({content:''});await b;assert.equal(m.state.value.status,'ready');assert.match(m.state.value.content,/暂无/)
})
test('malformed content is a failure instead of an empty successful preview',async t=>{
 const {module:m,calls}=fixture(t);const a=m.open(attachment());calls[0].resolve({message:'bad'});await a;assert.equal(m.state.value.status,'failed')
})
test('blocked popup reports failure without starting file request',async()=>{
 const m=createCoachPreview({attachment:async()=>({}),materials:{file:()=>{throw Error('must not call')},preview:async()=>({})},browser:{isDesktop:()=>true,open:()=>null,createURL:()=>'',revokeURL(){}}})
 await m.open(source('pdf'));assert.equal(m.state.value.status,'failed');assert.match(m.state.value.content,/新窗口/);m.dispose()
})
test('opening an image cancels text work; attachment PDF retains direct URL behavior',async t=>{
 const {module:m,calls,windows}=fixture(t);const p=m.open(attachment());await m.open(attachment('image','image'));calls[0].resolve({content:'old'});await p;assert.equal(m.state.value.url,'/image');await m.open(attachment('pdf','pdf'));assert.equal(windows[0].url,'/pdf')
})

test('PDF object URL expires once after ten minutes',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {module:m,calls,revoked}=fixture(t);const p=m.open(source('pdf'));calls[0].resolve(new Blob(['pdf']));await p;t.mock.timers.tick(600000);assert.deepEqual(revoked,['blob:test']);m.dispose();assert.deepEqual(revoked,['blob:test'])
})


test('PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob', async t => {
  const {module:m,calls,windows,revoked}=fixture(t,true)
  const p=m.open(source('pdf'))
  assert.equal(windows.length,1)
  assert.equal(calls.length,1)
  assert.equal(calls[0].kind,'fileUrl')
  assert.equal(calls[0].args[0],'document:2')
  assert.equal(calls[0].args[1],`sha256:${'a'.repeat(64)}`)
  assert.equal(calls[0].args[2].aborted,false)
  assert.equal(calls[0].args[3],19)
  calls[0].resolve('/api/student/source-files/2?ticket=synthetic')
  await p
  assert.equal(windows[0].url,'/api/student/source-files/2?ticket=synthetic#page=7')
  assert.equal(m.state.value.kind,'source-file')
  assert.equal(m.state.value.status,'opened')
  m.dispose()
  assert.deepEqual(revoked,[], '短期URL不创建或撤销BlobURL')
})

for(const event of ['close','identity','dispose'])test(`${event} isolates late PDF source URLs`,async t=>{
  const {module:m,calls,windows,revoked}=fixture(t,true)
  const p=m.open(source('pdf'))
  if(event==='identity')invalidateSessionEpoch();else m[event]()
  assert.equal(calls[0].args[2].aborted,true)
  calls[0].resolve('/api/student/source-files/2?ticket=late-synthetic')
  await p
  assert.equal(windows[0].closed,true)
  assert.equal(windows[0].url,'')
  assert.equal(m.state.value.kind,'closed')
  assert.deepEqual(revoked,[])
})

test('URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复',async t=>{
  const {module:m,calls,windows}=fixture(t,true)
  const first=m.open(source('pdf'))
  calls[0].reject({response:{status:403}})
  await first
  assert.equal(m.state.value.status,'failed')
  assert.match(m.state.value.content,/权限/)
  assert.equal(windows[0].closed,true)
  const second=m.retry()
  assert.deepEqual(calls.map(c=>c.kind),['fileUrl','fileUrl'])
  assert.deepEqual(calls.map(({args})=>[args[0],args[1],args[3]]), [
    ['document:2',`sha256:${'a'.repeat(64)}`,19],
    ['document:2',`sha256:${'a'.repeat(64)}`,19],
  ])
  calls[1].resolve('/api/student/source-files/2?ticket=fresh-synthetic')
  await second
  assert.equal(windows[1].url,'/api/student/source-files/2?ticket=fresh-synthetic#page=7')
  assert.equal(m.state.value.status,'opened')
})

test('blocked source popup does not request a URL or download a Blob',async()=>{
  let calls=0
  const m=createCoachPreview({attachment:async()=>({}),materials:{file:()=>{++calls;throw Error('must not call')},fileUrl:()=>{++calls;throw Error('must not call')},preview:async()=>({})},browser:{isDesktop:()=>true,open:()=>null,createURL:()=>'',revokeURL(){}}})
  await m.open(source('pdf'))
  assert.equal(calls,0)
  assert.equal(m.state.value.status,'failed')
  assert.match(m.state.value.content,/新窗口/)
  m.dispose()
})

test('受保护的图片等待同身份 Blob，身份变化立即释放预览', async t => {
 const {module:m,calls,revoked}=fixture(t)
 const path='/student/chat-images/1790000000000-111.png'
 const selected={kind:'attachment',attachment:{...attachment('image','image').attachment,url:path}}
 const preview=m.open(selected)
 assert.equal(m.state.value.status,'loading')
 assert.deepEqual(calls.map(c=>c.kind),['privateImage'])
 assert.equal(calls[0].args[0],path)
 calls[0].resolve(new Blob(['synthetic'],{type:'image/png'}))
 await preview
 assert.equal(m.state.value.url,'blob:test')
 invalidateSessionEpoch()
 assert.equal(m.state.value.kind,'closed')
 assert.deepEqual(revoked,['blob:test'])
 const late=m.open(selected)
 invalidateSessionEpoch()
 assert.equal(calls[1].args[1].aborted,true)
 calls[1].resolve(new Blob(['late']))
 await late
 assert.equal(m.state.value.kind,'closed')
 assert.deepEqual(revoked,['blob:test'])
})

for (const stop of ['close', 'identity']) test(`PDF citation has no retry target after ${stop}`, async t => {
  const {module, calls, windows}=fixture(t,true)
  const opened=module.open(source('pdf'))
  calls[0].resolve('/api/student/source-files/2?ticket=synthetic')
  await opened
  if (stop==='identity') invalidateSessionEpoch()
  else module.close()
  await module.retry()
  assert.equal(module.state.value.kind,'closed')
  assert.equal(calls.length,1)
  assert.equal(windows.length,1)
})
