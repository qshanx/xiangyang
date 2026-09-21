import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachMaterialSelection } from '../src/modules/coach-material-selection.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b }); return {promise,resolve,reject} }
function fixture(t, count=0) {
  const context={sessionId:1,session:{id:1,selectedKbIds:'[11]',totalMessages:count},messageCount:0,busy:false,payload:{subject:'数学',grade:'初二'}}
  const calls=[]
  const ports={context:()=>context, update:async(id,kbIds)=>{calls.push('update');return {id,selectedKbIds:JSON.stringify(kbIds)}}, create:async(scope,payload)=>{calls.push('create');context.sessionId=2;return {id:2,selectedKbIds:JSON.stringify(payload.kbIds)}}, confirmNewConversation:async()=>{calls.push('confirm');return true}}
  const module=createCoachMaterialSelection(ports);t.after(module.dispose)
  return {module,context,calls,ports}
}
test('empty conversation updates normalized materials; existing history confirms and creates',async t=>{
  const f=fixture(t); const result=await f.module.select([12,12,-1]);assert.equal(result.kind,'updated');assert.deepEqual(result.kbIds,[12]);assert.deepEqual(f.calls,['update'])
  f.context.session.totalMessages=3;assert.equal((await f.module.select([13])).kind,'created');assert.deepEqual(f.calls,['update','confirm','create'])
})
test('draft selection makes no request; same selection closes as unchanged',async t=>{
  const f=fixture(t); assert.equal((await f.module.select([11])).kind,'unchanged');f.context.sessionId=null;assert.equal((await f.module.select([12])).kind,'draft');assert.deepEqual(f.calls,[])
})
test('learning round creates for existing history even with the same materials, without duplicate confirmation',async t=>{
  const f=fixture(t,1);assert.equal((await f.module.select([11],'learning-round')).kind,'created');assert.deepEqual(f.calls,['create'])
})
test('cancel leaves context intact; server conflict shares creation and does not report null as success',async t=>{
  const f=fixture(t,1);f.ports.confirmNewConversation=async()=>false;assert.equal(await f.module.select([12]),null);assert.equal(f.context.sessionId,1)
  f.context.session.totalMessages=0;f.ports.update=async()=>{throw {response:{data:{errorCode:'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION'}}}};f.ports.create=async()=>null
  assert.equal(await f.module.select([12]),null);assert.equal(f.module.pending.value,false)
})
for (const event of ['navigation','identity','dispose']) test(`${event} fences a late material update`,async t=>{
  const f=fixture(t),d=deferred();f.ports.update=()=>d.promise
  const pending=f.module.select([12]);assert.equal(await f.module.select([13]),null)
  if(event==='navigation')f.context.sessionId=8;else if(event==='identity')invalidateSessionEpoch();else f.module.dispose()
  d.resolve({id:1,selectedKbIds:'[12]'});assert.equal(await pending,null);assert.equal(f.module.pending.value,false)
})
test('update or creation failure preserves selection and releases busy state',async t=>{
  const f=fixture(t);f.ports.update=async()=>{throw Error('offline')};await assert.rejects(f.module.select([12]),/offline/);assert.equal(f.context.session.selectedKbIds,'[11]');assert.equal(f.module.pending.value,false)
})
