import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
function fixture(t){const calls=[];const s=createCoachSession({list:async()=>[],selectModel:async()=>{},messages:(id,page)=>{const d=deferred();calls.push({...d,id,page});return d.promise}});t.after(s.dispose);return {s,calls}}
test('latest page then older pages deduplicate without replacing newly appended replies',async t=>{
 const {s,calls}=fixture(t);const open=s.open(1);assert.deepEqual(calls[0].page,{limit:30,direction:'older'});calls[0].resolve({items:[{id:3},{id:4}],nextCursor:'a'});await open
 const list=s.messages.value,pending=s.loadOlder();assert.equal(await s.loadOlder(),false);list.push({role:'assistant',content:'new'});calls[1].resolve({items:[{id:1},{id:2},{id:3}],nextCursor:null});await pending
 assert.equal(s.messages.value,list);assert.deepEqual(list.map(x=>x.id),[1,2,3,4,undefined]);assert.equal(s.hasOlderHistory.value,false)
})
test('failed older request retains content and retries same cursor; repeated cursor fails closed',async t=>{
 const {s,calls}=fixture(t);const open=s.open(1);calls[0].resolve({items:[{id:3}],nextCursor:'a'});await open
 const a=s.loadOlder();calls[1].reject(Error('offline'));await assert.rejects(a);assert.equal(s.olderHistoryState.value,'failed');assert.equal(s.messages.value.length,1)
 const b=s.loadOlder();assert.equal(calls[2].page.cursor,'a');calls[2].resolve({items:[{id:2}],nextCursor:'a'});await assert.rejects(b,/游标/);assert.equal(s.messages.value.length,1)
 const c=s.loadOlder();calls[3].resolve({items:[{id:1}],nextCursor:null});assert.equal(await c,true)
})
for(const event of ['open','reset','identity','dispose'])test(`${event} isolates a late older page`,async t=>{
 const {s,calls}=fixture(t);const open=s.open(1);calls[0].resolve({items:[{id:3}],nextCursor:'a'});await open;const old=s.loadOlder()
 if(event==='open'){const b=s.open(2);calls[2].resolve({items:[{id:9}],nextCursor:null});await b}else if(event==='identity')invalidateSessionEpoch();else s[event]()
 calls[1].resolve({items:[{id:1}],nextCursor:null});assert.equal(await old,false);assert.deepEqual(s.messages.value.map(x=>x.id),event==='open'?[9]:[])
})
