import test from 'node:test'
import assert from 'node:assert/strict'
import { courseCoachOpeningFor, courseCoachOpening, courseCoachInstruction, readCourseCoachMode, createCourseCoachSession } from '../src/utils/courseCoach.ts'
const scope = {lessonRef:'lesson:407',courseTitle:'生物',lessonTitle:'基因工程',points:['载体']}
const session = {id:42,selectedKbIds:[7]}
test('switch changes only the existing session instruction and retains mode on failure', async () => {
  const calls=[]; let fail=false
  const coach=createCourseCoachSession(async(...args)=>{calls.push(args);if(fail)throw Error('offline');return {}},scope,session,0)
  assert.equal(await coach.switchMode(1),1)
  assert.equal(calls[0][0],'/student/chat-sessions/42');assert.equal(calls[0][1],'PATCH')
  assert.deepEqual(Object.keys(calls[0][2]),['learningRequirements'])
  assert.equal(readCourseCoachMode(calls[0][2].learningRequirements,'lesson:407'),1)
  assert.equal(readCourseCoachMode(calls[0][2].learningRequirements,'lesson:408'),null)
  await coach.switchMode(1);assert.equal(calls.length,1)
  fail=true;await assert.rejects(coach.switchMode(2),/offline/);assert.equal(coach.mode,1);assert.equal(coach.pending,false)
})
test('in-flight turn blocks mode switching and retries use the same idempotency key', async () => {
  const calls=[];let reject
  const coach=createCourseCoachSession((...args)=>{calls.push(args);return new Promise((_,r)=>reject=r)},scope,session,0)
  const turn=coach.send('载体的作用是什么？');await coach.switchMode(2);assert.equal(calls.length,1)
  reject(Error('timeout'));await assert.rejects(turn,/timeout/)
  await assert.rejects(coach.send('另一条消息'),/上一条消息/)
  const retry=coach.send('载体的作用是什么？');assert.equal(calls[0][3],calls[1][3]);assert.deepEqual(calls[1][2].kbIds,[7]);reject(Error('timeout'));await assert.rejects(retry)
})
test('mode markers are bounded and belong to exactly one lesson',()=>{
 for(let n=0;n<4;n++)assert.equal(readCourseCoachMode(courseCoachInstruction(scope,n),scope.lessonRef),n)
 assert.throws(()=>courseCoachInstruction(scope,4));assert.equal(readCourseCoachMode('','lesson:407'),null)
 assert.ok(courseCoachInstruction({...scope,points:['x'.repeat(9000)]},0).length<2000)
})

test('persisted JSON textbook IDs are sent as integers', async () => {
 const calls=[]
 const coach=createCourseCoachSession(async(...args)=>{calls.push(args);return args[1]==='POST'?{role:'assistant',content:'解释'}:[{id:1,role:'user',content:'载体的作用是什么？'},{id:2,role:'assistant',content:'解释'}]},scope,{id:42,selectedKbIds:'[7]'},0)
 await coach.send('载体的作用是什么？')
 assert.deepEqual(calls[0][2].kbIds,[7])
})

test('empty course starts once; retry after reload uses the same opening key', async () => {
 const calls=[]; let fail=true
 const transport=async(...args)=>{calls.push(args);if(args[0].endsWith('/messages')&&fail)throw Error('timeout');return args[1]==='POST'?{role:'assistant',content:'地图'}:[{id:1,role:'user',content:courseCoachOpeningFor(scope)},{id:2,role:'assistant',content:'地图'}]}
 const persisted={id:71,title:scope.lessonTitle,selectedKbIds:'[7]',learningRequirements:courseCoachInstruction(scope,0)}
 await assert.rejects(createCourseCoachSession(transport,scope,{...persisted},0).resume([]),/timeout/)
 fail=false
 const coach=createCourseCoachSession(transport,scope,{...persisted},0)
 const result=await coach.resume([])
 assert.equal(calls.length,3);assert.equal(calls[0][3],calls[1][3])
 assert.equal(calls[1][2].content,courseCoachOpeningFor(scope))
 assert.equal(await coach.resume([result.userMessage,result.assistantMessage]),null)
 assert.equal(calls.length,3)
})
test('existing history refreshes outdated mode instructions without adding messages',async()=>{
 const calls=[]
 const coach=createCourseCoachSession(async(...args)=>{calls.push(args);return {}},scope,{id:72,selectedKbIds:[7],learningRequirements:'old'},2)
 assert.equal(await coach.resume([{id:1,role:'assistant',content:'原地图'}]),null)
 assert.equal(calls.length,1);assert.equal(calls[0][1],'PATCH')
 assert.deepEqual(Object.keys(calls[0][2]),['learningRequirements','title'])
 assert.equal(calls[0][2].title,scope.lessonTitle)
 assert.equal(readCourseCoachMode(calls[0][2].learningRequirements,scope.lessonRef),2)
})

test('opening names this course and lesson; all stage instructions fit the API limit',()=>{
 const opening=courseCoachOpeningFor(scope)
 assert.ok(opening.includes(scope.courseTitle));assert.ok(opening.includes(scope.lessonTitle))
 for(let mode=0;mode<4;mode++) {
  const prompt=courseCoachInstruction({...scope,courseTitle:'课'.repeat(150),lessonTitle:'节'.repeat(150),points:['点'.repeat(9000)]},mode)
  assert.ok(prompt.length<=2000,`mode ${mode}: ${prompt.length}`)
  assert.match(prompt,/不要展开无关内容/)
 }
})
