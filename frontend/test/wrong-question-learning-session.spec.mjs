import test from 'node:test'
import assert from 'node:assert/strict'
import { createQuestionLearningSession } from '../src/modules/wrong-question-learning-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const memory=()=>{const entries=new Map();return {getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)}}
const targets=[{kind:'wrong-question',id:7},{kind:'photo-session',id:'original-photo',wrongQuestionId:7}]
const snapshot=(target,stage='guide',version=0)=>target.kind==='wrong-question'
 ?{wrongQuestionId:7,conversation:{revision:version,stage,messages:[]}}
 :{wrongQuestionId:7,sessionId:target.id,version,phase:'guide',viewPhase:stage,messages:[]}
for(const target of targets){
 test(`${target.kind}: stage drafts survive remount and old replies cannot replace newer history`,()=>{
  const storage=memory(),session=createQuestionLearningSession(target,storage,()=> 'stable-request')
  session.accept(snapshot(target));session.remember('guide','还没发送的条件');session.remember('practice','我的作答')
  session.accept(snapshot(target,'practice',2))
  assert.equal(session.accept(snapshot(target,'guide',1)),undefined)
  const restored=createQuestionLearningSession(target,storage)
  assert.equal(restored.draft('guide'),'还没发送的条件');assert.equal(restored.draft('practice'),'我的作答')
  assert.throws(()=>restored.accept({...snapshot(target),wrongQuestionId:8}),/不完整/)
  restored.clear();assert.equal(createQuestionLearningSession(target,storage).draft('practice'),'')
 })
 test(`${target.kind}: the same enter/send intent crosses its production protocol Adapter`,()=>{
  const session=createQuestionLearningSession(target,memory(),()=> 'same-request')
  session.accept(snapshot(target,'guide',3))
  const enter=session.command('enter','草稿',{targetStage:'practice'})
  assert.equal(enter.action,target.kind==='wrong-question'?'conversation_stage':'navigate')
  assert.equal(enter[target.kind==='wrong-question'?'targetStage':'viewPhase'],'practice')
  if(target.kind==='photo-session')assert.equal(enter.version,3)
  const send=session.command('send','回答',{imageId:17})
  assert.equal(send.action,target.kind==='wrong-question'?'conversation_send':'chat')
  assert.equal(send.imageId,17);assert.equal(send.message,'回答')
  session.accept(snapshot(target,'explain',4))
  assert.equal(session.entryMessage('explain'),target.kind==='wrong-question'?'我想用自己的话讲解这道题，请听我说。':'')
  const ticket=session.capture();session.stop();assert.equal(session.current(ticket),false)
  const next=session.capture();invalidateSessionEpoch();assert.equal(session.current(next),false)
 })
}
test('failed legacy send retains the original request and submitted card data across reload',()=>{
 const storage=memory(),target=targets[0],session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice'))
 session.keepPending({requestId:'original',stage:'practice',message:'作答',imageId:19});session.saveCards({q1:'A'})
 const restored=createQuestionLearningSession(target,storage);restored.accept(snapshot(target,'practice'))
 assert.equal(restored.command('send','作答').requestId,'original');assert.equal(restored.pending().imageId,19)
 assert.deepEqual(restored.readCards(),{q1:'A'})
 assert.notEqual(restored.command('send','不同的作答').requestId,'original')
})
test('photo retries retain the original version and intent',async()=>{
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage,()=> 'receipt')
 session.accept(snapshot(target,'practice',6))
 const intent={path:'/action',body:session.command('answer','A',{questionId:'round-1'}),stream:false}
 assert.equal(await session.persistIntent(intent),true)
 const restored=createQuestionLearningSession(target,storage);assert.deepEqual(restored.restoreIntent(),intent)
 restored.accept(snapshot(target,'practice',7));assert.equal(restored.restoreIntent().body.version,6,'retry reuses original command')
 restored.clearIntent();assert.equal(restored.restoreIntent(),null)

})

test('card answer retries preserve the separate composer by source even after remount',async()=>{
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice',6));session.remember('practice','A')
 const intent={path:'/action',body:session.command('answer','A',{questionId:'round-1'}),stream:false,preserveComposer:true}
 await session.persistIntent(intent)
 const restored=createQuestionLearningSession(target,storage)
 assert.deepEqual(restored.restoreIntent(),intent)
 assert.equal(restored.draft('practice'),'A')
 assert.equal('preserveComposer' in restored.restoreIntent().body,false,'本地来源信息不改变业务请求协议')
})

test('multipart persistence restores the same image and cannot write after stop or identity change',async()=>{
 const originalReader=globalThis.FileReader
 const readers=[]
 globalThis.FileReader=class{readAsDataURL(){readers.push(this)}}
 try{
  for(const cancel of [session=>session.stop(),session=>session.dispose(),()=>invalidateSessionEpoch()]){
   const storage=memory(),session=createQuestionLearningSession(targets[1],storage)
   const form=new FormData();form.set('file',new File(['pixels'],'answer.png',{type:'image/png'}));form.set('requestId','same-image')
   const intent={path:'/image',body:form,stream:false}
   const write=session.persistIntent(intent);const reader=readers.shift();cancel(session)
   reader.result='data:image/png;base64,cGl4ZWxz';reader.onload()
   assert.equal(await write,false);assert.equal(session.restoreIntent(),null)
  }
  const session=createQuestionLearningSession(targets[1],memory())
  const form=new FormData();form.set('file',new File(['pixels'],'answer.png',{type:'image/png'}));form.set('version','6');form.set('requestId','same-image')
  const write=session.persistIntent({path:'/image',body:form,stream:false});const reader=readers.shift()
  reader.result='data:image/png;base64,cGl4ZWxz';reader.onload();assert.equal(await write,true)
  const restored=session.restoreIntent().body
  assert.equal(restored.get('requestId'),'same-image');assert.equal(restored.get('version'),'6')
  assert.equal(restored.get('file').name,'answer.png');assert.equal(await restored.get('file').text(),'pixels')
 }finally{globalThis.FileReader=originalReader}
})

for (const target of targets) {
 test(`${target.kind}: request cancellation hides late progress and responses, retry retains draft`, async () => {
  const session=createQuestionLearningSession(target,memory())
  session.accept(snapshot(target));session.remember('practice','未发送的证明')
  let finish, publish, signal
  const seen=[]
  const first=session.perform((input,notify)=>{signal=input;publish=notify;return new Promise(resolve=>finish=resolve)}, {
   complete:value=>seen.push(value),progress:value=>seen.push(value),failed:()=>seen.push('failed'),settled:()=>seen.push('settled'),
  })
  publish('active');session.stop();assert.equal(signal.aborted,true)
  publish('late');finish('late response');assert.equal(await first,false)
  assert.deepEqual(seen,['active'])
  await session.perform(async()=>snapshot(target,'practice',2),{complete:value=>session.accept(value)})
  assert.equal(session.draft('practice'),'未发送的证明')
  assert.equal(session.accept(snapshot(target,'guide',1)),undefined)
 })
 test(`${target.kind}: identity change suppresses failure UI and later requests can retry`, async () => {
  const session=createQuestionLearningSession(target,memory());let reject
  const seen=[]
  const first=session.perform(()=>new Promise((_resolve,fail)=>reject=fail),{complete:()=>seen.push('complete'),failed:()=>seen.push('failed')})
  invalidateSessionEpoch();reject(new Error('disconnected'));await first
  assert.deepEqual(seen,[])
  await session.perform(async()=>{throw new Error('temporary')},{complete:()=>{},failed:error=>seen.push(error.message)})
  assert.deepEqual(seen,['temporary'])
 })
}

test('uncollected photo session retains its identity when explicitly collected',()=>{
 const session=createQuestionLearningSession({kind:'photo-session',id:'uncollected'},memory())
 const initial={sessionId:'uncollected',wrongQuestionId:null,version:1,phase:'guide',messages:[]}
 assert.equal(session.accept(initial),initial)
 session.remember('guide','我的想法')
 const collected={...initial,wrongQuestionId:9,version:2}
 assert.equal(session.accept(collected),collected)
 assert.equal(session.draft('guide'),'我的想法')
 assert.throws(()=>session.accept({...collected,sessionId:'another'}),/不完整/)
})

test('暂停替换作答后的本地评估身份可重载，不进入后端命令',async()=>{
 const storage=memory(),target={kind:'photo-session',id:'photo-pause'}
 const session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice',6))
 const intent={path:'/action',body:session.command('pause',''),stream:false,submittedAnswer:{questionId:'round-1',requestId:'original-answer'}}
 await session.persistIntent(intent)
 const restored=createQuestionLearningSession(target,storage).restoreIntent()
 assert.deepEqual(restored,intent)
 assert.equal('submittedAnswer' in restored.body,false)
})

for (const fromComposer of [true, undefined]) test(`pause recovery persists original composer source ${fromComposer === true ? 'known' : 'legacy unknown'} locally`, async () => {
 const storage=memory(),target={kind:'photo-session',id:'source-recovery'}
 const session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice',3))
 const submittedAnswer={questionId:'round-1',requestId:'original-answer',...(fromComposer === true ? {fromComposer:true} : {})}
 const intent={path:'/action',body:session.command('pause',''),stream:false,submittedAnswer}
 await session.persistIntent(intent)
 const restored=createQuestionLearningSession(target,storage).restoreIntent()
 assert.deepEqual(restored.submittedAnswer,submittedAnswer)
 assert.equal('submittedAnswer' in restored.body,false)
 assert.equal('fromComposer' in restored.body,false)
})
