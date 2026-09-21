import test from 'node:test'
import assert from 'node:assert/strict'
import { createCoachConnection } from '../src/views/student/coach-connection.ts'
import { createCoachSession } from '../src/modules/coach-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve()}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
function fixture(t){t.mock.timers.enable({apis:['setTimeout']});const probes=[],recoveries=[];const call=(list,signal)=>{const d=deferred();list.push({...d,signal});return d.promise};const m=createCoachConnection({probe:s=>call(probes,s),recover:s=>call(recoveries,s)});t.after(m.dispose);return {m,probes,recoveries}}
for(const action of ['dispose','identity'])test(`${action} during first probe never schedules another poll or recovery`,async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start();await flush();if(action==='identity')invalidateSessionEpoch();else m.dispose();assert.equal(probes[0].signal.aborted,true);probes[0].resolve(true);await p;t.mock.timers.tick(60000);await flush();assert.equal(probes.length,1);assert.equal(recoveries.length,0);assert.equal(m.state.value.status,'idle')
})
test('start/retry are single-flight and schedule from completion, not fixed intervals',async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start();assert.equal(m.start(),p);assert.equal(m.retry(),p);await flush();assert.equal(probes.length,1);probes[0].resolve(true);await flush();assert.equal(recoveries.length,1);assert.equal(m.retry(),p);recoveries[0].resolve(true);await p;assert.equal(m.state.value.recoveries,1);t.mock.timers.tick(14999);await flush();assert.equal(probes.length,1);t.mock.timers.tick(1);await flush();assert.equal(probes.length,2)
})
test('probe timeout aborts; late failure cannot replace a successful later recovery',async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start();await flush();t.mock.timers.tick(10000);await p;assert.equal(m.state.value.failure,'network');assert.equal(probes[0].signal.aborted,true)
 const retry=m.retry();await flush();probes[1].resolve(true);await flush();recoveries[0].resolve(true);await retry;probes[0].reject(Error('old'));await flush();assert.equal(m.state.value.status,'ready');assert.equal(m.state.value.failure,null)
})
test('healthy probe alone does not refresh data or report recovery',async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start();await flush();probes[0].resolve(true);await p;assert.equal(m.state.value.status,'ready');assert.equal(recoveries.length,0);assert.equal(m.state.value.recoveries,0)
})
test('failed data recovery stays distinct and only a successful retry announces recovery',async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start(true);await flush();probes[0].resolve(true);await flush();assert.equal(m.state.value.status,'recovering');assert.equal(m.state.value.recoveries,0);recoveries[0].resolve(false);await p;assert.equal(m.state.value.failure,'data');assert.equal(m.state.value.recoveries,0)
 const retry=m.retry();await flush();probes[1].resolve(true);await flush();recoveries[1].resolve(true);await retry;assert.equal(m.state.value.failure,null);assert.equal(m.state.value.recoveries,1)
})
for(const action of ['dispose','identity','timeout'])test(`${action} during recovery blocks late success`,async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.retry();await flush();probes[0].resolve(true);await flush();if(action==='dispose')m.dispose();else if(action==='identity')invalidateSessionEpoch();else t.mock.timers.tick(30000);await p;assert.equal(recoveries[0].signal.aborted,true);recoveries[0].resolve(true);await flush();assert.equal(m.state.value.recoveries,0);assert.equal(m.state.value.status,action==='timeout'?'failed':'idle')
})
test('a later page-data failure requests recovery on the next scheduled probe',async t=>{
 const {m,probes,recoveries}=fixture(t);const p=m.start();await flush();probes[0].resolve(true);await p;await m.start(true);assert.equal(probes.length,1);t.mock.timers.tick(15000);await flush();probes[1].resolve(true);await flush();assert.equal(recoveries.length,1)
})
test('cancelled session refresh cannot apply late list or model changes',async t=>{
 const d=deferred();let received;const m=createCoachSession({list:signal=>{received=signal;return d.promise},messages:async()=>[],selectModel:async()=>{}});t.after(m.dispose);const controller=new AbortController();const p=m.refresh(controller.signal);assert.equal(received,controller.signal);controller.abort();d.resolve([{id:9,selectedModel:{id:2}}]);assert.equal(await p,false);assert.equal(m.sessions.value.length,0);assert.equal(m.selectedModelId.value,null)
})
