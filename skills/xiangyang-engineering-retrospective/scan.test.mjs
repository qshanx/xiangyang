import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const start = '2026-12-24T00:00:00Z', end = '2026-12-25T00:00:00Z'
function run(script,input,ok=true) {
  const p=spawnSync(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),start,end],
    {input:JSON.stringify(input),encoding:'utf8'})
  assert.equal(p.status===0,ok,p.stderr)
  return p.stdout
}
const pr={number:2,mergedAt:end,body:'关联 #1，关联 #1'}
const base='https://github.com/qshanx/xiangyang/'
const c={issue:1,url:base+'issues/1#issuecomment-20',updated_at:end,body:'正式站失败 secret 返修 #4'}
const t={id:'T',pr:4,head:'a'.repeat(40),resolved:false,outdated:true,
  comments:[{...c,url:base+'pull/4#discussion_r30'}]}
test('旧输入保留边界、关联和去重，冲突不能静默覆盖',()=>{
  const v=JSON.parse(run('scan.mjs',[pr,pr,{...pr,number:5,mergedAt:start},{...pr,number:6,body:''}]))
  assert.deepEqual(v.issues,{'1':[2]})
  assert.deepEqual(v.missing,[6])
  run('scan.mjs',[pr,{...pr,body:''}],false)
})
test('无合并也回查旧单和审核，留未决状态，不泄露原文',()=>{
  const input={prs:[],feedback:[c,c,{...c,updated_at:start}],threads:[t],watch:[88]}
  const out=run('scan.mjs',input)
  assert.ok(!out.includes('secret'))
  const v=JSON.parse(out)
  assert.deepEqual(v.revisit,[1,88])
  assert.deepEqual(v.events[0].refs,[4])
  assert.equal(v.events.length,2)
  assert.equal(v.unresolved[0].outdated,true)
  assert.equal(JSON.parse(run('scan.mjs',{...input,threads:[{...t,resolved:true}]})).unresolved.length,0)
  run('scan.mjs',{...input,feedback:[{...c,url:'unknown'}]},false)
})
const sent={request:'r',payload:'p'},before={question:'q',receipt:'c',answer:'a',firstAt:'t'}
const frozen=[{question:'a',answer:'x',score:1},{question:'b',answer:'y',score:0}]
for(const [kind,sample,bad] of [
  ['retry',{sent,replay:sent,before,restored:before,writes:1},[{writes:2},{replay:{...sent,payload:'new'}},{restored:{...before,answer:'b'}}]],
  ['publish',{frozen,published:frozen,republished:frozen,release:'v',secondRelease:'v',releaseCount:1},
    [{published:frozen.slice(1)},{republished:[frozen[0],frozen[0]]},{releaseCount:2}]],
  ['median',{values:[10,2,5,4],shown:4.5,reopened:4.5},[{shown:5},{reopened:4}]]
]) test(kind+' 拒绝错误回读和缺证',()=>{
  run('verify.mjs',{kind,samples:[sample]})
  for(const patch of bad) run('verify.mjs',{kind,samples:[{...sample,...patch}]},false)
  run('verify.mjs',{kind,samples:[]},false)
})
