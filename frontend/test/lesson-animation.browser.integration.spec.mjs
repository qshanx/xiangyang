import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer as createNetServer} from 'node:net'
const base=process.env.TEST_BASE_URL,chrome=process.env.CHROME_EXECUTABLE_PATH
test('actual MP4 player: five viewports, guarded seek, choice/confirm/continue, save failure and owner reset',{skip:!base||!chrome,timeout:120000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const manifest=JSON.parse(readFileSync(process.env.ANIMATION_MANIFEST || new URL('../public/learning-media/english-unit1/v1/media-manifest.json',import.meta.url)))
 const clip=manifest.clips.find(c=>c.id==='u1-02'),version=manifest.catalogVersion
 let progress={revision:0,currentClipId:null,clips:{}},fail=false,failCheckpoint=false,checkpointCalls=0
 let componentServer
 const responses=[]
 const directory=process.env.ANIMATION_ARTIFACT_DIR
 if(directory)mkdirSync(directory,{recursive:true})
 try{
  const {createServer}=await import('vite')
  const frontendRoot=fileURLToPath(new URL('../',import.meta.url))
  const port=await new Promise((resolve,reject)=>{const listener=createNetServer();listener.on('error',reject);listener.listen(0,'127.0.0.1',()=>{const value=listener.address().port;listener.close(error=>error?reject(error):resolve(value))})})
  componentServer=await createServer({root:frontendRoot,configFile:path.join(frontendRoot,'vite.config.ts'),server:{host:'127.0.0.1',port,strictPort:true,hmr:false},logLevel:'error'})
  await componentServer.listen()
  const componentBase=componentServer.resolvedUrls.local[0]
  for(const width of [1024, 1440]){
   progress={revision:0,currentClipId:null,clips:{}}
   const page=await browser.newPage();page.setDefaultTimeout(10000);await page.setViewport({width,height:950})
   page.on('pageerror',e=>console.error('HARNESS',e.message))
   page.on('response',r=>{if(r.status()>=500&&!r.url().includes('/animation/progress'))console.error('HTTP',r.status(),r.url())})
   await page.setRequestInterception(true)
   page.on('request',async request=>{
    const pathname=new URL(request.url()).pathname
    if(!pathname.startsWith('/api/'))return void request.continue()
    let data
    if(pathname.endsWith('/animation')){
     data={catalogVersion:version,lessonRef:'lesson:92735',clips:[clip],source:{documentId:1,documentVersionId:1,fileHash:manifest.sourcePdfSha256,physicalPages:clip.physicalPages},progress}
    }else if(/\/animation\/(progress|checkpoint)$/.test(pathname)){
     const c=JSON.parse(request.postData());responses.push(c)
     if(fail||(failCheckpoint&&c.kind==='checkpoint'))return void request.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'模拟保存失败'})})
     assert.equal(c.expectedRevision,progress.revision)
     const old=progress.clips[c.clipId]||{positionMs:0,passed:false,attempts:0},checkpoint=c.kind==='checkpoint',correct=checkpoint&&c.optionId==='c'
     if(checkpoint)checkpointCalls++
     const next={positionMs:checkpoint?old.positionMs:Math.min(c.positionMs,old.passed?clip.durationMs:clip.gateMs),passed:old.passed||correct,attempts:old.attempts+(checkpoint?1:0)}
     progress={revision:progress.revision+1,currentClipId:c.clipId,clips:{...progress.clips,[c.clipId]:next}}
     data={progress,...(checkpoint?{correct,feedback:correct?'两个部分都在，句子才完整。':'They 表示他们，再找搭档。'}:{})}
    }else return void request.respond({status:404,body:'{}'})
    await request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   })
   await page.goto(new URL('test/lesson-animation-harness.html',componentBase).href)
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1).catch(async e=>{console.error(await page.evaluate(()=>({text:document.body.innerText,video:document.querySelector('video')?.outerHTML})));throw e})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   await page.select('select[aria-label="播放倍速"]','2')
   await page.click('.play-control')
   await page.evaluate(gate=>{const v=document.querySelector('video');v.currentTime=(gate+5000)/1000},clip.gateMs)
   await page.waitForSelector('[aria-label="暂停练习"]')
   assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   assert.ok(Math.abs(await page.evaluate(()=>document.querySelector('video').currentTime*1000)-clip.gateMs)<100)
   const before=checkpointCalls
   const choose=async label=>{
    await page.waitForSelector(label+' input:enabled')
    await page.click(label)
    await page.waitForSelector(label+' input:checked')
    await page.waitForSelector('.checkpoint .primary:enabled')
   }
   await choose('.options label:first-child')
   assert.equal(checkpointCalls,before);assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   await page.click('.checkpoint .primary')
   await page.waitForFunction(()=>document.querySelector('.feedback')?.textContent.includes('再找搭档'))
   await choose('.options label:last-child');failCheckpoint=true;await page.click('.checkpoint .primary')
   await page.waitForSelector('.save-error')
   assert.equal((await page.$$('.feedback.correct')).length,0)
   assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   failCheckpoint=false;await page.click('.save-error button')
   await page.waitForSelector('.feedback.correct')
   const retried=responses.filter(c=>c.kind==='checkpoint'&&c.optionId==='c').slice(-2)
   assert.equal(retried[0].commandId,retried[1].commandId)
   assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   assert.match(await page.$eval('.checkpoint .primary',e=>e.textContent),/继续/)
   await page.waitForFunction(()=>document.querySelector('video').readyState>=2&&!document.querySelector('video').seeking)
   if(directory)await page.screenshot({path:path.join(directory,'checkpoint-'+width+'.png'),fullPage:true})
   await page.click('.checkpoint .primary');await page.waitForFunction(()=>!document.querySelector('video').paused)
   assert.equal(await page.evaluate(()=>document.querySelector('video').playbackRate),2)
   await page.click('.play-control')
   await page.waitForFunction(()=>!document.querySelector('.primary')?.textContent.includes('正在保存'))
   await page.reload();await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1)
   assert.ok(await page.evaluate(()=>document.querySelector('video').currentTime)>0)
   fail=true;await page.click('.relisten')
   await page.waitForSelector('.save-error');assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   fail=false;await page.click('.save-error button');await page.waitForFunction(()=>!document.querySelector('.save-error'))
   await page.evaluate(()=>window.animationSession.switchAccount())
   await page.waitForFunction(()=>!document.querySelector('video'))
   await page.close()
  }
 assert.ok(responses.length>=16)
 }finally{await browser.close();await componentServer?.close()}
})

test('native course entry embeds animation without changing coach session or formal completion',{skip:!base||!chrome,timeout:60000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const {courseCoachInstruction}=await import('../src/utils/courseCoach.ts')
 const manifest=JSON.parse(readFileSync(process.env.ANIMATION_MANIFEST||new URL('../public/learning-media/english-unit1/v1/media-manifest.json',import.meta.url)))
 const clip=manifest.clips.find(c=>c.id==='u1-02'),lessonId=92735
 const scope={lessonRef:'lesson:'+lessonId,courseTitle:'七年级英语',lessonTitle:'1-A Section A',points:[]}
 const session={id:51,title:scope.lessonTitle,selectedKbIds:[12],learningRequirements:courseCoachInstruction(scope,0)}
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 let createdSessions=0,formalCompletionCalls=0,materialsAvailable=true
 try{
  for(const width of [1024, 1440]){
   const page=await browser.newPage();page.setDefaultTimeout(10000);await page.setViewport({width,height:950})
   page.on('pageerror',e=>console.error('ENTRY',e.message,e.stack?.split('\n').slice(0,3).join(' ')))
   page.on('console',e=>{if(e.type()==='error')console.error('ENTRY-CONSOLE',e.text().slice(0,500))})
   await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','animation-entry-fixture'))
   await page.setRequestInterception(true)
   page.on('request',r=>{
    const url=new URL(r.url()),p=decodeURIComponent(url.pathname)
    if(!p.startsWith('/api/'))return void r.continue()
    if(/complete|five-step|assessment/.test(p)&&r.method()!=='GET')formalCompletionCalls++
    let data={}
    if(p==='/api/auth/me')data={activeRole:'student',availableRoles:['student'],permissions:[]}
    else if(p==='/api/student/account')data={name:'测试学生',capabilities:{},enrollment:{status:'available',gradeRef:'grade:7',gradeName:'七年级'}}
    else if(p==='/api/student/dashboard')data={recentCourses:[],courseProgress:[],courses:[],activeCourses:[],recentActivities:[],today:{studyMinutes:0},statistics:{}}
    else if(p==='/api/student/learning-courses/course:91')data={schemaVersion:1,course:{courseRef:'course:91',name:'七年级英语',grade:'七年级',subject:'英语',totalLessons:3,completedLessons:0,progress:0,units:[{unitRef:'chapter:91',title:'UNIT 1 Here and Now',type:'unit',durationMinutes:10,isFree:true,lessons:[{lessonRef:scope.lessonRef,title:scope.lessonTitle,type:'lesson',durationMinutes:3,isFree:true,completed:false,hasContent:false},{lessonRef:'lesson:92736',title:'动画来源不匹配',type:'lesson',durationMinutes:3,isFree:true,completed:false,hasContent:false},{lessonRef:'lesson:92737',title:'原有正文课时',type:'lesson',durationMinutes:3,isFree:true,completed:false,hasContent:true}]}]}}
    else if(p.endsWith('/coach-context'))data={materials:materialsAvailable?[{contentRef:'kb:12',subject:'英语',grade:'七年级'}]:[]}
    else if(/\/learning-lessons\/lesson:[0-9]+$/.test(p))data={lesson:{title:p.includes(String(lessonId))?'1-A Section A':'其他课时',courseRef:'course:91',courseName:'七年级英语'}}
    else if(p.endsWith('/animation'))data=p.includes(String(lessonId))?{catalogVersion:manifest.catalogVersion,lessonRef:scope.lessonRef,clips:[clip],source:{documentId:1,documentVersionId:1,fileHash:manifest.sourcePdfSha256,physicalPages:clip.physicalPages},progress:{revision:0,currentClipId:null,clips:{}}}:null
    else if(p==='/api/student/chat-sessions'){if(r.method()==='POST'&&JSON.parse(r.postData()).learningRequirements.includes(scope.lessonRef))createdSessions++;data=r.method()==='POST'?session:[session]}
    else if(p.endsWith('/chat-sessions/51/messages'))data=[{id:1,role:'assistant',content:'原有教练对话'}]
    else if(p.endsWith('/chat-sessions/51'))data=session
    else if(p.includes('/animation/progress'))data={progress:{revision:JSON.parse(r.postData()).expectedRevision+1,currentClipId:clip.id,clips:{}}}
    else if(p.includes('/notifications'))data={items:[]}
    else if(p.endsWith('/available-ai-models')||p.endsWith('/learning-projects'))data=[]
    return void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,message:'ok',data,timestamp:new Date().toISOString()})})
   })
   await page.goto(base+'/student/learning-courses/course:91')
   await page.waitForFunction(()=>document.querySelector('.garden-course-detail .lesson')?.disabled===false)
   assert.match(await page.$eval('.garden-course-detail button.lesson',e=>e.textContent),/1 段动画/)
   assert.equal(await page.$eval('.garden-course-detail button.lesson:nth-of-type(2)',e=>e.disabled),true)
   assert.equal(await page.$eval('.garden-course-detail button.lesson:nth-of-type(3)',e=>e.disabled),false)
   await page.click('.garden-course-detail button.lesson')
   await page.waitForSelector('[aria-label="动画课堂"]')
   assert.equal(new URL(page.url()).pathname,'/student/lesson/'+lessonId)
   await page.goto(base+'/student/lesson/'+lessonId+'?from=today&planTaskRef=plan-task:test')
   await page.waitForSelector('[aria-label="动画课堂"]')
   assert.equal(new URL(page.url()).pathname,'/student/lesson/'+lessonId)
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)){console.error('OVERFLOW',await page.evaluate(()=>[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,class:e.className,r:e.getBoundingClientRect()})).filter(x=>x.r.right>innerWidth+2&&x.r.width>0).map(x=>({tag:x.tag,class:x.class,left:x.r.left,right:x.r.right,width:x.r.width})).slice(-18)));if(process.env.ANIMATION_ARTIFACT_DIR)await page.screenshot({path:path.join(process.env.ANIMATION_ARTIFACT_DIR,'entry-overflow.png'),fullPage:true})}
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   assert.equal(await page.$eval('.coach-pane',e=>e.open),false)
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1)
   await page.click('.play-control');await page.waitForFunction(()=>!document.querySelector('video').paused)
   await page.click('.mission .text-button');await page.waitForSelector('.composer textarea',{visible:true})
   assert.equal(await page.evaluate(()=>document.querySelector('video').paused),true)
   await page.type('.composer textarea','我想练电话邀请')
   assert.match(await page.$eval('.coach-conversation',e=>e.textContent),/原有教练对话/)
   assert.equal((await page.$$('.coach-modes button')).length,4)
   await page.click('.coach-pane summary');await page.click('.coach-pane summary')
   assert.equal(await page.$eval('.composer textarea',e=>e.value),'我想练电话邀请')
   if(process.env.ANIMATION_ARTIFACT_DIR)await page.screenshot({path:path.join(process.env.ANIMATION_ARTIFACT_DIR,'course-entry-'+width+'.png'),fullPage:true})
   await page.click('.coach-header button');await page.waitForFunction(()=>location.pathname==='/student/dashboard').catch(async e=>{console.error('BACK',await page.evaluate(()=>({url:location.href,text:document.body.innerText.slice(-600)})));throw e})
   await page.goto(base+'/student/lesson/92736?returnTo=%2Fstudent%2Flearning-courses%2Fcourse%3A91')
   await page.waitForSelector('.coach-modes')
   assert.equal((await page.$$('[aria-label="动画课堂"]')).length,0)
   assert.equal(await page.$eval('.coach-pane',e=>e.open),true)
   materialsAvailable=false
   await page.goto(base+'/student/lesson/'+lessonId)
   await page.waitForSelector('[aria-label="动画课堂"]')
   await page.click('.coach-pane summary')
   await page.waitForFunction(()=>document.querySelector('.coach-pane .error')?.textContent.includes('可以继续看动画'))
   assert.equal((await page.$$('.mission .text-button')).length,0)
   materialsAvailable=true
   await page.close()
  }
  assert.equal(formalCompletionCalls,0);assert.equal(createdSessions,0)
 }finally{await browser.close()}
})
