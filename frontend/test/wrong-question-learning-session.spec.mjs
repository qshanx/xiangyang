import test from 'node:test'
import assert from 'node:assert/strict'
import { createQuestionLearningSession, isSamePhotoPracticeRequest, questionLearningSteps } from '../src/modules/wrong-question-learning-session.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'
const memory=()=>{const entries=new Map();return {getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)}}
const imageStore=()=>{const records=new Map();return {records,async put(key,value){records.set(key,value)},async get(key){return records.get(key)},async remove(key){records.delete(key)},async clearScope(scope){for(const [key,value]of records)if(value.scope===scope)records.delete(key)}}}
const deferred=()=>{let resolve,reject;const promise=new Promise((done,fail)=>{resolve=done;reject=fail});return {promise,resolve,reject}}
const imageIntent=(bytes='pixels')=>{const body=new FormData();body.set('file',new File([bytes],'answer.png',{type:'image/png',lastModified:1234}));body.set('requestId','same-image');body.set('version','6');return {path:'/image',body,stream:false}}
const targets=[{kind:'wrong-question',id:7},{kind:'photo-session',id:'original-photo',wrongQuestionId:7}]
for(const target of targets)test(`${target.kind}: reading position survives refresh but clears with account-scoped drafts`,()=>{
 const storage=memory(),session=createQuestionLearningSession(target,storage,()=> 'reading-owner')
 const key=session.key+':map-reading',position=JSON.stringify({content:'地图',stepMode:true,position:1})
 storage.setItem(key,position)
 assert.equal(createQuestionLearningSession(target,storage).key,session.key)
 assert.equal(storage.getItem(key),position)
 session.clear();assert.equal(storage.getItem(key),null)
})
const snapshot=(target,stage='guide',version=0)=>target.kind==='wrong-question'
 ?{wrongQuestionId:7,conversation:{revision:version,stage,messages:[]}}
 :{wrongQuestionId:7,sessionId:target.id,version,phase:'guide',viewPhase:stage,messages:[]}
test('错题学生目录结束于变式，历史review状态可恢复',()=>{
 assert.deepEqual(questionLearningSteps.map(step=>step.phase),['guide','explain','practice'])
 for(const target of targets)assert.ok(createQuestionLearningSession(target,memory()).accept(snapshot(target,'review')))
})
for(const target of targets)test(`${target.kind}: completion command replays the same request after reload`,()=>{
 const storage=memory(),session=createQuestionLearningSession(target,storage,()=> 'completion-receipt')
 session.accept(snapshot(target,'practice',6))
 const body=session.completionCommand()
 assert.equal(body.action,target.kind==='wrong-question'?'conversation_complete':'complete')
 const restored=createQuestionLearningSession(target,storage,()=> 'another-receipt')
 restored.accept(snapshot(target,'practice',7))
 assert.deepEqual(restored.completionCommand(),body)
 restored.clearCompletion()
 assert.equal(restored.completionCommand().requestId,'another-receipt')
})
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
test('wrong-question attachment transport does not overwrite legacy PendingSend and commits imageId before deleting bytes',async()=>{
 const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[0],storage,()=>crypto.randomUUID(),images)
 const pending={requestId:'send-original',stage:'practice',message:'图片说明',imagePending:true}
 session.keepPending(pending)
 const intent=imageIntent();intent.body.set('sendRequestId',pending.requestId);intent.body.set('stage',pending.stage);intent.body.set('message',pending.message)
 assert.equal(await session.persistIntent(intent),true)
 assert.deepEqual(JSON.parse(storage.getItem(session.key+':pending')),pending)
 assert.ok(JSON.parse(storage.getItem(session.key+':intent')).imageKey)
 const restored=createQuestionLearningSession(targets[0],storage,()=>crypto.randomUUID(),images)
 assert.deepEqual(restored.pending(),pending);assert.equal((await restored.restoreIntent()).body.get('sendRequestId'),pending.requestId)
 const set=storage.setItem;storage.setItem=(key,value)=>{if(key.endsWith(':intent'))throw Error('metadata full');set(key,value)}
 await assert.rejects(restored.persistIntent({path:'/action',stream:true,body:{requestId:pending.requestId,imageId:19}}),/metadata full/)
 assert.equal(await (await restored.restoreIntent()).body.get('file').text(),'pixels');assert.equal(images.records.size,1)
 storage.setItem=set
 assert.equal(await restored.persistIntent({path:'/action',stream:true,body:{requestId:pending.requestId,imageId:19}}),true)
 assert.equal(images.records.size,0);assert.equal((await restored.restoreIntent()).body.imageId,19)
 assert.deepEqual(restored.pending(),pending)
 restored.clear();assert.equal(storage.getItem(session.key+':pending'),null);assert.equal(storage.getItem(session.key+':intent'),null)
})
test('wrong-question attachment stop, dispose, epoch and explicit discard fence late Blob writes',async()=>{
 for(const cancel of [session=>session.stop(),session=>session.dispose(),session=>session.clearIntent(),()=>invalidateSessionEpoch()]){
  const storage=memory(),images=imageStore(),gate=deferred(),put=images.put
  images.put=async(...args)=>{await gate.promise;await put(...args)}
  const session=createQuestionLearningSession(targets[0],storage,()=>crypto.randomUUID(),images)
  const saving=session.persistIntent(imageIntent());await cancel(session);gate.resolve()
  assert.equal(await saving,false);assert.equal(images.records.size,0);assert.equal(storage.getItem(session.key+':intent'),null)
 }
})
test('photo retries retain the original version and intent',async()=>{
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage,()=> 'receipt')
 session.accept(snapshot(target,'practice',6))
 const intent={path:'/action',body:session.command('answer','A',{questionId:'round-1'}),stream:false}
 assert.equal(await session.persistIntent(intent),true)
 const restored=createQuestionLearningSession(target,storage);assert.deepEqual(await restored.restoreIntent(),intent)
 restored.accept(snapshot(target,'practice',7));assert.equal((await restored.restoreIntent()).body.version,6,'retry reuses original command')
 await restored.clearIntent();assert.equal(await restored.restoreIntent(),null)

})

test('card answer retries preserve the separate composer by source even after remount',async()=>{
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice',6));session.remember('practice','A')
 const intent={path:'/action',body:session.command('answer','A',{questionId:'round-1'}),stream:false,preserveComposer:true}
 await session.persistIntent(intent)
 const restored=createQuestionLearningSession(target,storage)
 assert.deepEqual(await restored.restoreIntent(),intent)
 assert.equal(restored.draft('practice'),'A')
 assert.equal('preserveComposer' in (await restored.restoreIntent()).body,false,'本地来源信息不改变业务请求协议')
})

test('multipart persistence restores the same image and cannot write after stop or identity change',async()=>{
  for(const cancel of [session=>session.stop(),session=>session.dispose(),()=>invalidateSessionEpoch()]){
   const storage=memory(),images=imageStore(),gate=deferred(),put=images.put
   images.put=async(...args)=>{await gate.promise;await put(...args)}
   const session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
   const write=session.persistIntent(imageIntent());cancel(session);gate.resolve()
   assert.equal(await write,false);assert.equal(await session.restoreIntent(),null);assert.equal(images.records.size,0)
  }
  const session=createQuestionLearningSession(targets[1],memory(),()=>crypto.randomUUID(),imageStore())
  assert.equal(await session.persistIntent(imageIntent()),true)
  const restored=(await session.restoreIntent()).body
  assert.equal(restored.get('requestId'),'same-image');assert.equal(restored.get('version'),'6')
  assert.equal(restored.get('file').name,'answer.png');assert.equal(restored.get('file').lastModified,1234);assert.equal(await restored.get('file').text(),'pixels')
})

test('legal 8MiB prepared image persists without exceeding the browser WebStorage quota',async()=>{
  const entries=new Map(),quota=5*1024*1024
  const storage={getItem:key=>entries.get(key)||null,removeItem:key=>entries.delete(key),setItem(key,value){const size=[...entries].filter(([name])=>name!==key).reduce((total,[name,item])=>total+name.length+item.length,0)+key.length+value.length;if(size>quota)throw new DOMException('synthetic browser quota exceeded','QuotaExceededError');entries.set(key,value)}}
  const images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
  const bytes=new Uint8Array(8*1024*1024);bytes[0]=137;bytes[bytes.length-1]=91
  const intent=imageIntent(bytes)
  assert.equal(await session.persistIntent(intent),true)
  assert.ok([...entries.values()].reduce((total,value)=>total+value.length,0)<4096,'WebStorage contains only small intent metadata, never encoded image bytes')
  const restored=await createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images).restoreIntent()
  assert.equal(restored.body.get('requestId'),'same-image');assert.equal(restored.body.get('version'),'6')
  assert.deepEqual(new Uint8Array(await restored.body.get('file').arrayBuffer()),bytes)
})

test('image transaction must commit before metadata permits sending, and clearing fences late writes',async()=>{
 const storage=memory(),images=imageStore(),gate=deferred(),put=images.put
 images.put=async(...args)=>{await gate.promise;await put(...args)}
 const session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
 const write=session.persistIntent(imageIntent())
 assert.equal(storage.getItem(session.key+':pending'),null,'no upload intent before durable commit')
 await session.clearIntent();gate.resolve();assert.equal(await write,false);assert.equal(images.records.size,0)
 assert.equal(await session.restoreIntent(),null)
})

test('failed image writes and missing reads preserve the prepared file and never silently drop attachments',async()=>{
 const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images),intent=imageIntent()
 const put=images.put;images.put=async()=>{throw Error('disk full')}
 await assert.rejects(session.persistIntent(intent),/disk full/)
 for(let refresh=0;refresh<2;refresh++)await assert.rejects(createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images).restoreIntent(),/待发送图片.*停止重试/)
 assert.equal(await intent.body.get('file').text(),'pixels')
 images.put=put;await session.persistIntent(intent)
 const metadata=storage.getItem(session.key+':pending');images.records.clear()
 await assert.rejects(session.restoreIntent(),/记录不完整.*停止重试/)
 assert.equal(storage.getItem(session.key+':pending'),metadata,'failed recovery remains available for explicit retry')
 images.get=async()=>{throw Error('blocked read')}
 await assert.rejects(session.restoreIntent(),/无法读取待发送图片.*停止重试/)
 assert.equal(storage.getItem(session.key+':pending'),metadata)
})

test('metadata write failure cleans its new Blob without replacing the previous retry intent',async()=>{
 const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
 await session.persistIntent(imageIntent('original'))
 const metadata=storage.getItem(session.key+':pending'),setItem=storage.setItem
 storage.setItem=(key,value)=>{if(key.endsWith(':pending'))throw Error('quota');setItem(key,value)}
 await assert.rejects(session.persistIntent(imageIntent('replacement')),/quota/)
 assert.equal(images.records.size,1);assert.equal(storage.getItem(session.key+':pending'),metadata)
 assert.equal(await (await session.restoreIntent()).body.get('file').text(),'original')
})

test('photo failed Blob marker is discarded only explicitly and cannot be written by a stopped request',async()=>{
 const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
 images.put=async()=>{throw Error('disk full')}
 await assert.rejects(session.persistIntent(imageIntent()),/disk full/)
 await assert.rejects(session.restoreIntent(),/待发送图片.*停止重试/)
 await session.clearIntent();assert.equal(await session.restoreIntent(),null)
 const gate=deferred();images.put=()=>gate.promise
 const saving=session.persistIntent(imageIntent());session.stop();gate.reject(Error('late disk full'))
 await assert.rejects(saving,/late disk full/);assert.equal(await session.restoreIntent(),null)
})

test('photo explicit replacement failing Blob persistence cannot restore the previous image and caption',async()=>{
 const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
 const old=imageIntent('original');old.body.set('message','旧图说明');await session.persistIntent(old)
 const replacement=imageIntent('replacement');replacement.body.set('message','新图说明');replacement.body.set('requestId','replacement-request')
 const put=images.put;images.put=async()=>{throw Error('replacement disk full')}
 await assert.rejects(session.persistIntent(replacement),/replacement disk full/)
 const restored=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
 await assert.rejects(restored.restoreIntent(),/待发送图片.*停止重试/)
 images.put=put;await restored.persistIntent(replacement)
 const recovered=(await restored.restoreIntent()).body
 assert.equal(recovered.get('requestId'),'replacement-request');assert.equal(recovered.get('message'),'新图说明');assert.equal(await recovered.get('file').text(),'replacement')
})

test('identity changes clear stored Blobs and fence asynchronous restores without token keys',async()=>{
 const originalStorage=globalThis.localStorage,auth=memory();globalThis.localStorage=auth
 const token=id=>'header.'+btoa(JSON.stringify({sub:id,activeRole:'STUDENT'}))+'.private-signature'
 try{
  auth.setItem('xy-token',token(41))
  const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
  await session.persistIntent(imageIntent());const metadata=storage.getItem(session.key+':pending')
  assert.ok(!metadata.includes(token(41)));assert.ok(![...images.records.keys()].some(key=>key.includes(token(41))))
  const gate=deferred(),get=images.get;images.get=async key=>{const value=await get(key);await gate.promise;return value}
  const restoring=session.restoreIntent();auth.setItem('xy-token',token(42));invalidateSessionEpoch();gate.resolve()
  assert.equal(await restoring,null);assert.equal(images.records.size,0);assert.equal(storage.getItem(session.key+':pending'),null)
  const other=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
  assert.equal(await other.restoreIntent(),null)
 }finally{globalThis.localStorage=originalStorage;invalidateSessionEpoch()}
})

test('temporary sessionStorage login isolates user and role changes without an epoch notification',async()=>{
 const originalLocal=globalThis.localStorage,originalSession=globalThis.sessionStorage,auth=memory()
 globalThis.localStorage=memory();globalThis.sessionStorage=auth
 const token=(id,role)=>'header.'+btoa(JSON.stringify({sub:id,activeRole:role}))+'.private-signature'
 try{
  for(const [id,role]of [[42,'student'],[41,'teacher']]){
   auth.setItem('xy-token',token(41,'student'))
   const storage=memory(),images=imageStore(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
   await session.persistIntent(imageIntent());auth.setItem('xy-token',token(id,role))
   const other=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),images)
   await assert.rejects(other.restoreIntent(),/登录身份已变化/)
   assert.equal(images.records.size,0);assert.equal(await session.persistIntent(imageIntent()),false)
  }
 }finally{globalThis.localStorage=originalLocal;globalThis.sessionStorage=originalSession;invalidateSessionEpoch()}
})

test('previous small data-URL intents remain readable but new saves never emit data URLs',async()=>{
 const storage=memory(),session=createQuestionLearningSession(targets[1],storage,()=>crypto.randomUUID(),imageStore())
 storage.setItem(session.key+':pending',JSON.stringify({path:'/image',stream:false,multipart:true,body:{requestId:'legacy',file:{name:'answer.png',type:'image/png',data:'data:image/png;base64,cGl4ZWxz'}}}))
 const intent=await session.restoreIntent();assert.equal(intent.body.get('requestId'),'legacy');assert.equal(await intent.body.get('file').text(),'pixels')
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
 const restored=await createQuestionLearningSession(target,storage).restoreIntent()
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
 const restored=await createQuestionLearningSession(target,storage).restoreIntent()
 assert.deepEqual(restored.submittedAnswer,submittedAnswer)
 assert.equal('submittedAnswer' in restored.body,false)
 assert.equal('fromComposer' in restored.body,false)
})

for(const source of [false,undefined])test(`restored answer source ${source===false?'explicit composer':'legacy unknown'} keeps its identity without guessing`,async()=>{
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage)
 session.accept(snapshot(target,'practice',6));session.remember('practice','独立草稿')
 const intent={path:'/action',body:session.command('answer','8',{questionId:'round-1'}),stream:false,...(source===false?{preserveComposer:false}:{})}
 await session.persistIntent(intent)
 const restored=createQuestionLearningSession(target,storage),actual=await restored.restoreIntent()
 assert.deepEqual(actual,intent);assert.equal(actual.preserveComposer,source);assert.equal(restored.draft('practice'),'独立草稿')
 assert.equal('preserveComposer' in actual.body,false)
})

test('photo practice can replay only the corresponding saved action', async () => {
 const storage=memory(),target=targets[1],session=createQuestionLearningSession(target,storage,()=> 'original-practice-request')
 session.accept(snapshot(target,'practice',6))
 const command=session.command('answer','8',{questionId:'round-1'})
 const ownIntent={path:'/action',body:command,stream:false,preserveComposer:true}
 await session.persistIntent(ownIntent)
 const restored=await createQuestionLearningSession(target,storage).restoreIntent()
 assert.equal(isSamePhotoPracticeRequest(restored,command),true)
 assert.equal(isSamePhotoPracticeRequest(restored,{...command,requestId:'another-request'}),false)
 assert.equal(isSamePhotoPracticeRequest(restored,{...command,action:'dialogue_pause'}),false)
 assert.equal(isSamePhotoPracticeRequest({...restored,path:'/image'},command),false)
 assert.deepEqual(restored,ownIntent)
})
