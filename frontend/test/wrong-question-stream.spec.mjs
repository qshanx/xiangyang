import test from 'node:test'
import assert from 'node:assert/strict'
import { createWrongQuestionStream } from '../src/modules/wrong-question-stream.ts'
import { invalidateSessionEpoch, beginSessionTransition, completeSessionTransition } from '../src/modules/auth-session.ts'

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => key === 'xy-token' ? 'synthetic-token' : null } })
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null } })
const encode = text => new TextEncoder().encode(text)
const event = (name, value) => `event: ${name}\ndata: ${JSON.stringify(value)}\n\n`
const snapshot = { wrongQuestionId: 1, conversation: { revision: 2 } }
const command = { action: 'conversation_send', stage: 'guide', requestId: 'map-1', message: '学习地图' }
const deferred = () => { let resolve, reject; const promise = new Promise((yes,no)=>{resolve=yes;reject=no}); return {promise,resolve,reject} }
function body() {
  let controller, cancelled = 0
  const stream = new ReadableStream({ start(c) { controller = c }, cancel() { cancelled++ } })
  return { stream, controller, get cancelled() { return cancelled } }
}
function fixture(t, fetcher) {
  const calls = []
  const client = createWrongQuestionStream('/api/test/action/stream', async (...args) => { calls.push(args); return fetcher(...args) })
  t.after(()=>client.dispose())
  return { client, calls }
}
const flush = async () => { for(let n=0;n<12;n++) await Promise.resolve() }

test('done returns the snapshot without waiting for EOF and releases the connection', async t => {
  const source = body(), progress = []
  const {client,calls} = fixture(t, ()=>new Response(source.stream))
  source.controller.enqueue(encode(event('accepted',{conversation:{messages:[]}})+event('delta',{content:'答案'})+event('done',snapshot)))
  assert.deepEqual(await client.run(async()=>command,e=>progress.push(e.event)),snapshot)
  assert.deepEqual(progress,['accepted','delta'])
  assert.equal(source.cancelled,1); assert.equal(source.stream.locked,false)
  assert.equal(calls[0][1].signal.aborted,true)
  assert.equal(calls[0][1].headers.Authorization,'Bearer synthetic-token')
  const {traceId,...sent}=JSON.parse(calls[0][1].body)
  assert.match(traceId,/^[0-9a-f-]{36}$/);assert.deepEqual(sent,command)
})

test('UTF-8, CRLF and multi-line data may be split at every byte', async t => {
  const wire=': keepalive\r\n\r\nevent: delta\r\ndata: {\r\ndata: "content":"中文公式"}\r\n\r\n'+event('done',snapshot)
  const source = new ReadableStream({start(c){for(const byte of encode(wire))c.enqueue(Uint8Array.of(byte));c.close()}})
  const {client}=fixture(t,()=>new Response(source)),progress=[]
  assert.deepEqual(await client.run(async()=>command,e=>progress.push(e.value.content)),snapshot)
  assert.deepEqual(progress,['中文公式']);assert.equal(source.locked,false)
})

for(const text of [event('delta',{content:'半段'}),event('done',snapshot).trimEnd()]) {
  test('EOF without a complete done frame is a recoverable protocol failure', async t => {
    const {client}=fixture(t,()=>new Response(text))
    await assert.rejects(client.run(async()=>command,()=>{}),e=>e.kind==='protocol')
  })
}

for(const status of [401,409,503]) {
  test(`HTTP ${status} preserves error classification`, async t => {
    const {client}=fixture(t,()=>Response.json({message:'服务端说明'},{status}))
    await assert.rejects(client.run(async()=>command,()=>{}),e=>e.kind==='server'&&e.status===status&&e.message==='服务端说明')
  })
}

test('SSE error preserves conflict status and releases an open body', async t => {
  const source=body(),{client}=fixture(t,()=>new Response(source.stream))
  source.controller.enqueue(encode(event('error',{message:'版本冲突',status:409})))
  await assert.rejects(client.run(async()=>command,()=>{}),e=>e.status===409)
  assert.equal(source.cancelled,1);assert.equal(source.stream.locked,false)
})

for(const stage of ['prepare','headers','first-content','after-content']) {
  test(`105 second deadline covers ${stage} and closes resources`, async t => {
    t.mock.timers.enable({apis:['setTimeout']})
    const source=body(),pending=deferred()
    const {client}=fixture(t,()=>stage==='headers'?pending.promise:new Response(source.stream))
    if(stage==='after-content')source.controller.enqueue(encode(event('delta',{content:'已收到'})))
    const result=client.run(()=>stage==='prepare'?pending.promise:Promise.resolve(command),()=>{})
    const rejected=assert.rejects(result,e=>e.kind==='timeout')
    await flush();t.mock.timers.tick(105000);await rejected
    assert.equal(source.stream.locked,false)
    if(stage==='first-content'||stage==='after-content')assert.equal(source.cancelled,1)
    if(stage==='headers'){pending.resolve(new Response(source.stream));await flush();assert.equal(source.cancelled,1)}
  })
}

test('cancel during a progress callback prevents remaining frames in the same chunk', async t => {
  const source=body(),{client}=fixture(t,()=>new Response(source.stream)),events=[]
  source.controller.enqueue(encode(event('delta',{content:'第一段'})+event('delta',{content:'迟到'})+event('done',snapshot)))
  await assert.rejects(client.run(async()=>command,e=>{events.push(e.value.content);client.cancel()}),e=>e.kind==='cancelled')
  assert.deepEqual(events,['第一段']);assert.equal(source.cancelled,1)
})

test('new run cancels old run without old cleanup cancelling the new request', async t => {
  const old=body(),fresh=body();let n=0
  const {client}=fixture(t,()=>new Response(n++?fresh.stream:old.stream))
  const first=client.run(async()=>command,()=>{}),cancelled=assert.rejects(first,e=>e.kind==='cancelled')
  await flush()
  const second=client.run(async()=>({...command,requestId:'retry'}),()=>{})
  fresh.controller.enqueue(encode(event('done',snapshot)))
  await cancelled;assert.deepEqual(await second,snapshot)
  assert.equal(old.cancelled,1);assert.equal(fresh.cancelled,1)
})

test('identity invalidation stops the request and prevents late callbacks', async t => {
  const source=body(),{client}=fixture(t,()=>new Response(source.stream))
  const result=client.run(async()=>command,()=>assert.fail('late callback'))
  const rejected=assert.rejects(result,e=>e.kind==='cancelled')
  await flush();invalidateSessionEpoch();await rejected
  assert.equal(source.cancelled,1)
})

test('request during identity transition never reaches transport', async t => {
  const {client,calls}=fixture(t,()=>assert.fail('unexpected request'))
  const transition=beginSessionTransition()
  try {await assert.rejects(client.run(async()=>command,()=>{}),e=>e.kind==='cancelled');assert.equal(calls.length,0)}
  finally {completeSessionTransition(transition,()=>{})}
})

test('dispose cancels pending work and refuses future sends', async t => {
  const source=body(),{client}=fixture(t,()=>new Response(source.stream))
  const result=client.run(async()=>command,()=>{}),rejected=assert.rejects(result,e=>e.kind==='cancelled')
  await flush();client.dispose();await rejected
  await assert.rejects(client.run(async()=>command,()=>{}),e=>e.kind==='cancelled')
})

for(const text of ['event: delta\ndata: {broken}\n\n',event('delta',{content:5}),event('accepted',{})]) {
  test('malformed known events fail rather than becoming saved content', async t => {
    const {client}=fixture(t,()=>new Response(text))
    await assert.rejects(client.run(async()=>command,()=>{}),e=>e.kind==='protocol')
  })
}

test('unfinished HTTP error body times out and releases its reader', async t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const source=body(),{client}=fixture(t,()=>new Response(source.stream,{status:503}))
  const result=client.run(async()=>command,()=>{}),rejected=assert.rejects(result,e=>e.kind==='timeout')
  await flush();t.mock.timers.tick(105000);await rejected
  assert.equal(source.cancelled,1);assert.equal(source.stream.locked,false)
})

test('failed image preparation does not send a model request', async t => {
  const {client,calls}=fixture(t,()=>assert.fail('model request'))
  await assert.rejects(client.run(async()=>{throw new Error('upload failed')},()=>{}),/upload failed/)
  assert.equal(calls.length,0)
})

test('telemetry correlates the attempt and separates first text from done, ignoring empty deltas',async t=>{
 let time=0;const source=body(),records=[]
 const client=createWrongQuestionStream('/api/test/action/stream',async(_url,options)=>{
  assert.match(JSON.parse(options.body).traceId,/^[0-9a-f-]{36}$/);time=20;return new Response(source.stream)
 },m=>records.push(m),()=>time)
 t.after(()=>client.dispose())
 const running=client.run(async()=>{time=10;return {...command,message:'明白了'}},()=>{})
 await flush();time=30;source.controller.enqueue(encode(event('accepted',{conversation:{}})));await flush()
 time=50;source.controller.enqueue(encode(event('delta',{content:''})));await flush()
 time=300;source.controller.enqueue(encode(event('delta',{content:'好的'})));await flush()
 time=3000;source.controller.enqueue(encode(event('done',snapshot)));await running
 assert.equal(records.length,1)
 assert.deepEqual({...records[0],traceId:'id'},{traceId:'id',stage:'guide',messageKind:'acknowledgement',outcome:'success',prepareMs:10,headersMs:20,acceptedMs:30,firstContentMs:300,elapsedMs:3000})
})
test('telemetry records cancellation once without fabricated first content; observer error cannot break cleanup',async t=>{
 const source=body(),records=[]
 const client=createWrongQuestionStream('/api/test/action/stream',async()=>new Response(source.stream),m=>{records.push(m);throw new Error('telemetry unavailable')})
 t.after(()=>client.dispose())
 const running=client.run(async()=>command,()=>{});await flush();client.cancel();await assert.rejects(running)
 assert.equal(records.length,1);assert.equal(records[0].outcome,'cancelled');assert.equal(records[0].firstContentMs,null);assert.equal(source.cancelled,1)
})
test('timeout is separate from retry; each attempt gets a fresh trace without changing the command request ID',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const source=body(),records=[],sent=[];let time=0
 const client=createWrongQuestionStream('/api/test/action/stream',async(_url,options)=>{
  sent.push(JSON.parse(options.body));return sent.length===1?new Response(source.stream):new Response(event('done',snapshot))
 },m=>records.push(m),()=>time)
 t.after(()=>client.dispose())
 const first=client.run(async()=>command,()=>{}),rejected=assert.rejects(first,e=>e.kind==='timeout')
 await flush();time=105000;t.mock.timers.tick(105000);await rejected
 await client.run(async()=>command,()=>{})
 assert.deepEqual(records.map(r=>r.outcome),['timeout','success'])
 assert.equal(records[0].elapsedMs,105000);assert.equal(records[0].firstContentMs,null)
 assert.notEqual(sent[0].traceId,sent[1].traceId)
 assert.deepEqual(sent.map(s=>s.requestId),[command.requestId,command.requestId])
})
