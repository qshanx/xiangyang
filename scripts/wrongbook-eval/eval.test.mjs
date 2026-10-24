import test from 'node:test'
import assert from 'node:assert/strict'
import { consumeSse, stateOf, replyOf, preserved, collectionValid, answerFor, splitAiCoachMessage, latencySummary } from './lib.mjs'
import { reportFor, rubric, suite, runScenario, createClient } from './run.mjs'
import { validateReview, finalize } from './review.mjs'
import { createServer } from 'node:http'
const sse=chunks=>new Response(new ReadableStream({start(controller){for(const chunk of chunks)controller.enqueue(typeof chunk==='string'?new TextEncoder().encode(chunk):chunk);controller.close()}}),{headers:{'content-type':'text/event-stream'}})
const event=(name,data)=>`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`
test('SSE correctly handles split Chinese bytes, CRLF, padding, empty deltas and timing',async()=>{
 const raw=event('accepted',{}).replaceAll('\n','\r\n')+': padding\n\n'+event('delta',{content:''})+event('delta',{content:'你好'})+event('done',{ok:true})
 const bytes=new TextEncoder().encode(raw)
 const result=await consumeSse(sse([...bytes].map(x=>new Uint8Array([x]))),{started:performance.now()})
 assert.equal(result.content,'你好');assert.notEqual(result.firstMs,null);assert.deepEqual(result.done,{ok:true})
})
for(const [name,body] of [
 ['HTTP 200 without done',event('delta',{content:'你好'})],
 ['truncated done',event('delta',{content:'你好'})+'event: done\ndata: {'],
 ['error before done',event('error',{message:'secret',status:503})+event('done',{})],
 ['duplicate done',event('done',{})+event('done',{})],
 ['bad JSON','event: delta\ndata: {\n\n']
]) test(name,async()=>{await assert.rejects(consumeSse(sse([body]),{started:performance.now()}))})
const request={requestId:'request-1',message:'A',stage:'practice'}
const conversation={sessionId:'wrong-question:1',stage:'practice',messages:[{id:'u',role:'user',requestId:'request-1',content:'A',stage:'practice',status:'complete'},{id:'a',role:'assistant',replyTo:'u',content:'回答正确',stage:'practice',status:'complete'}]}
test('200/done is not business success: reject empty, failed, duplicate and wrong-stage replies',()=>{
 assert.equal(replyOf(conversation,request).id,'a')
 for(const mutate of [s=>s.messages[1].status='failed',s=>s.messages[1].content='',s=>s.messages[1].stage='guide',s=>s.messages.push({...s.messages[0]})]){const s=structuredClone(conversation);mutate(s);assert.throws(()=>replyOf(s,request))}
 assert.throws(()=>stateOf({wrongQuestionId:2,conversation},1))
 assert.throws(()=>stateOf({wrongQuestionId:1,conversation:{...conversation,sessionId:'wrong-question:2'}},1))
})
test('reload cannot silently change or lose original records',()=>{
 preserved(conversation,structuredClone(conversation))
 const changed=structuredClone(conversation);changed.messages[0].content='B';assert.throws(()=>preserved(conversation,changed))
 assert.throws(()=>preserved(conversation,{messages:[]}))
})
test('collection complete must cover all records, original error and real matching IDs',()=>{
 const state={...conversation,collection:{status:'complete',through:2,summary:'错误原因',items:[{id:'wrong-question:1:source:1:source-answer:1',wrongQuestionId:1,sessionId:'wrong-question:1',questionMessageId:'source:1',answerMessageId:'source-answer:1'}]}}
 collectionValid(state,1)
 for(const mutate of [s=>s.collection.through=1,s=>s.collection.items=[],s=>s.collection.items[0].wrongQuestionId=2,s=>s.collection.items[0].answerMessageId='unknown',s=>s.collection.items.push({...s.collection.items[0]})]){const s=structuredClone(state);mutate(s);assert.throws(()=>collectionValid(s,1))}
})
test('reuse actual UI card parser: accept consecutive 2-8 options, reject broken labels, accept fill',()=>{
 const c={id:'q',type:'single_choice',stem:'分解',options:['(x+5)^2','(x-5)^2','x+10','x-10'].map((text,i)=>({label:'ABCD'[i],text}))}
 const parse=value=>splitAiCoachMessage(`[AI_COACH_QUESTION]${JSON.stringify(value)}[/AI_COACH_QUESTION]`).question
 assert.equal(answerFor(parse(c),suite.cases[0]),'A')
 assert.throws(()=>answerFor({...c,options:c.options.map(x=>({...x,text:x.text.replace('^2','^3')}))},suite.cases[0]))
 assert.equal(answerFor(parse({...c,options:c.options.slice(0,3)}),suite.cases[0]),'A')
 assert.equal(parse({...c,options:[c.options[0],c.options[2],c.options[3]]}),undefined)
 assert.equal(parse({id:'f',type:'fill_blank',stem:'填写答案'}).type,'fill_blank')
 assert.throws(()=>answerFor({...c,options:[...c.options,{label:'X',text:'(x+5)^2'}]},suite.cases[0]))
})
test('speed samples exclude retries; controlled latency never becomes production score',()=>{
 const runs=[{turns:[{status:'complete',label:'ack',category:'short',firstMs:2000,totalMs:5000},{status:'complete',label:'normal_question',category:'short',firstMs:3000,totalMs:7000},{status:'complete',replay:true,label:'ack',category:'short',firstMs:0,totalMs:0}]}]
 assert.equal(latencySummary(runs,rubric,true).score,20)
 assert.equal(latencySummary(runs,rubric,false).score,null)
 assert.equal(latencySummary(runs,rubric,true).groups.short.samples,2)
 assert.deepEqual(latencySummary(runs,rubric,true).turns.ack,{samples:1,firstP50Ms:2000,firstP95Ms:2000,totalP50Ms:5000,totalP95Ms:5000})
 assert.deepEqual(latencySummary(runs,rubric,true).turns.normal_question,{samples:1,firstP50Ms:3000,firstP95Ms:3000,totalP50Ms:7000,totalP95Ms:7000})
})
function packet(){return {evidenceSha256:'hash',report:{runs:[{id:'r',transcript:conversation.messages}],environment:{modelKind:'real'},backendStatus:'pass',scores:{autoSubtotal:65,latency:20},coverage:{fullMatrix:true}}}}
function review(){return {evidenceSha256:'hash',reviewer:'test',runs:[{runId:'r',criteria:rubric.teaching.map(x=>({id:x.id,score:x.max,reason:'依据a',evidenceMessageIds:['a']})),hardFailures:[]}]}}
const browser={evidenceSha256:'hash',tester:'人工测试者',checks:['choice_click','fill_submit','stream_visible','upload_and_composer','steps_and_reload'].map(id=>({id,passed:true,evidence:'本地浏览器截图路径及操作说明'}))}
test('review must cite existing evidence; reject made-up IDs, scores and missing runs',()=>{
 validateReview(packet(),review())
 for(const mutate of [r=>r.evidenceSha256='stale',r=>r.runs=[],r=>r.runs[0].criteria[0].score=99,r=>r.runs[0].criteria[0].evidenceMessageIds=['fake'],r=>r.runs[0].criteria[0].evidenceMessageIds=[]]){const r=review();mutate(r);assert.throws(()=>validateReview(packet(),r))}
})
test('hard failures override total; missing UI, matrix or model evidence never passes',()=>{
 assert.equal(finalize(packet(),review(),browser).status,'pass')
 assert.equal(finalize(packet(),review()).status,'pending')
 const p=packet();p.report.backendStatus='fail';assert.equal(finalize(p,review(),browser).status,'fail')
 p.report.backendStatus='pass';p.report.environment.modelKind='controlled';assert.equal(finalize(p,review(),browser).total,null)
 const r=review();r.runs[0].hardFailures=[{reason:'数学错误',evidenceMessageIds:['a']}];assert.equal(finalize(packet(),r,browser).status,'fail')
 const partial=packet();partial.report.coverage.fullMatrix=false;assert.equal(finalize(partial,review(),browser).status,'pending')
})
test('actual HTTP boundary: failures become a recorded failed scenario, not success',async()=>{
 const server=createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({wrongQuestionId:1}))})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
   const client=createClient({baseUrl:`http://127.0.0.1:${server.address().port}`,token:'synthetic'})
   const result=await runScenario(client,suite.cases[0],'normal',new Uint8Array([1]),{collectionWaitMs:1000})
   assert.equal(result.status,'failed');assert.ok(result.failures.includes('wrong_question_or_session_mismatch'))
   const report=reportFor([result],{baseUrl:'http://localhost',runId:'r',modelKind:'real'})
   assert.equal(report.backendStatus,'fail');assert.equal(report.scores.total,null)
 }finally{await new Promise(r=>server.close(r))}
})

test('collection IDs alone cannot prove correct quotes or roles',()=>{
 const item={id:'wrong-question:1:source:1:source-answer:1',wrongQuestionId:1,sessionId:'wrong-question:1',questionMessageId:'source:1',answerMessageId:'source-answer:1',questionQuote:'原题',answerQuote:'B'}
 const s={...conversation,collection:{status:'complete',through:2,summary:'错因',sourceText:'原题内容',items:[item]}}
 collectionValid(s,1,'B')
 assert.throws(()=>collectionValid(s,1,'A'))
 s.collection.items[0].questionQuote='捏造的题目';assert.throws(()=>collectionValid(s,1,'B'))
})
