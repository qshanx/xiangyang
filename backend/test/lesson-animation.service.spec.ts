import 'reflect-metadata'
import {test} from 'node:test'
import * as assert from 'node:assert/strict'
import {StudentLessonAnimationService} from '../src/student/student-lesson-animation.service'
import {UNIT1_CATALOG} from '../src/student/animation/english-unit1-catalog'
import {validateAnimationCommand} from '../src/student/animation/lesson-animation-progress'
import {animationBinding} from './lesson-animation-fixture'
function fixture(){
 let records:any[]=[],receipts:any[]=[],fail=false
 const bindings:any[]=[animationBinding()]
 const journey={read:async(input:any)=>{assert.match(input.actorRef,/^student:[1-9]\d*$/);if(input.actorRef==='student:99')throw Error('access denied')}}
 const store:any={courseContentScopeBinding:{findMany:async()=>bindings},
  lessonAnimationProgress:{
   findUnique:async({where}:any)=>records.find(r=>Object.entries(where.learnerId_lessonId_catalogVersion).every(([k,v])=>r[k]===v))||null,
   createMany:async({data}:any)=>{for(const create of data){let row=records.find(r=>r.learnerId===create.learnerId&&r.lessonId===create.lessonId&&r.catalogVersion===create.catalogVersion);if(!row)records.push({id:records.length+1,revision:0,currentClipId:null,clips:{},...create})}return {count:1}},
   findUniqueOrThrow:async(args:any)=>{const row=await store.lessonAnimationProgress.findUnique(args);if(!row)throw Error('missing');return structuredClone(row)},
   updateMany:async({where,data}:any)=>{const row=records.find(r=>Object.entries(where).every(([k,v])=>r[k]===v));if(!row)return {count:0};Object.assign(row,data);return {count:1}},
  },
  lessonAnimationCommandReceipt:{
   findUnique:async({where}:any)=>receipts.find(r=>Object.entries(where.progressId_commandId).every(([k,v])=>r[k]===v))||null,
   create:async({data}:any)=>{if(fail)throw Error('receipt failed');receipts.push(structuredClone(data));return data},
  },
  $transaction:async(fn:any)=>{const before=structuredClone([records,receipts]);try{return await fn(store)}catch(e){[records,receipts]=before;throw e}},
 }
 const service=new StudentLessonAnimationService(store,journey as any)
 const input={learnerId:8,lessonId:92735}
 let sequence=0
 async function write(value:any){
   const read=await service.read(input)
   return service.write({...input,command:{commandId:'command-'+(++sequence),catalogVersion:read!.catalogVersion,clipId:'u1-02',expectedRevision:read!.progress.revision,...value}})
 }
 return {service,input,write,bindings,records:()=>records,receipts:()=>receipts,fail:()=>{fail=true}}
}
test('server clamps unsolved seek and judges checkpoints; passed is latched',async()=>{
 const f=fixture(),clip=UNIT1_CATALOG.clips.find(c=>c.id==='u1-02')!
 const sought=await f.write({kind:'progress',positionMs:clip.durationMs-1})
 assert.equal(sought.progress.clips['u1-02'].positionMs,clip.gateMs)
 assert.equal((await f.write({kind:'checkpoint',optionId:'a'})).correct,false)
 const right=await f.write({kind:'checkpoint',optionId:'c'});assert.equal(right.correct,true);assert.equal(right.progress.clips['u1-02'].passed,true)
 const wrongLater=await f.write({kind:'checkpoint',optionId:'b'});assert.equal(wrongLater.correct,false);assert.equal(wrongLater.progress.clips['u1-02'].passed,true)
 assert.equal(f.records().length,1)
})
test('receipt replay precedes stale revision, conflict rejects, failure rolls back',async()=>{
 const f=fixture(),read=await f.service.read(f.input)
 const command:any={kind:'checkpoint',commandId:'repeat',catalogVersion:read!.catalogVersion,clipId:'u1-02',expectedRevision:0,optionId:'c'}
 const one=await f.service.write({...f.input,command});const replay=await f.service.write({...f.input,command})
 assert.deepEqual(replay,one);assert.equal(f.receipts().length,1);assert.equal(one.progress.clips['u1-02'].attempts,1)
 await assert.rejects(f.service.write({...f.input,command:{...command,optionId:'a'}}),(e:any)=>e.code==='idempotency_conflict')
 await assert.rejects(f.service.write({...f.input,command:{...command,commandId:'stale'}}),(e:any)=>e.code==='invalid_state')
 f.fail();await assert.rejects(f.write({kind:'progress',positionMs:100}),/receipt failed/)
 assert.equal(f.records()[0].revision,1);assert.equal(f.receipts().length,1)
})
test('authorized learner, actual dynamic points and private answers are isolated',async()=>{
 const f=fixture();await f.write({kind:'checkpoint',optionId:'c'})
 const other=await f.service.read({...f.input,learnerId:9});assert.equal(other!.progress.revision,0)
 assert.equal(other!.clips[0].knowledgePointId,22);assert.doesNotMatch(JSON.stringify(other),/correctOptionId|explanation|"hint"/)
 await assert.rejects(f.service.read({...f.input,learnerId:99}),/access denied/)
})
test('source hash, readiness, section, parent and ambiguity fail closed',async()=>{
 for(const mutate of [
  (f:any)=>f.bindings[0].documentVersion.sourceFileHash='0'.repeat(64),
  (f:any)=>f.bindings[0].documentVersion.status='pending',
  (f:any)=>f.bindings[0].lesson.parent.title='UNIT 2',
  (f:any)=>f.bindings[0].sectionVersion.sectionTitle='Section B',
  (f:any)=>f.bindings.push(animationBinding()),
  (f:any)=>f.bindings.length=0,
  (f:any)=>f.bindings[0].lesson.knowledgePoints.push({id:27,name:'K1 现在进行时'}),
 ]){const f=fixture();mutate(f);assert.equal(await f.service.read(f.input),null)}
})
test('invalid position, authority fields, unknown options and version reject without writes',async()=>{
 const f=fixture()
 for(const positionMs of [NaN,Infinity,-1,UNIT1_CATALOG.clips[1].durationMs+1])await assert.rejects(f.write({kind:'progress',positionMs}))
 await assert.rejects(f.write({kind:'checkpoint',optionId:'z'}))
 assert.throws(()=>validateAnimationCommand({kind:'checkpoint',commandId:'x',catalogVersion:'v',clipId:'u1-02',expectedRevision:0,optionId:'c',passed:true}))
 const read=await f.service.read(f.input)
 await assert.rejects(f.service.write({...f.input,command:{kind:'progress',commandId:'v',catalogVersion:'old',clipId:'u1-02',expectedRevision:0,positionMs:1}}),(e:any)=>e.code==='source_version_changed')
 assert.equal(f.records().length,0);assert.equal(read!.progress.revision,0)
})
