import { includeMobile } from './desktop-cases.mjs'
import { withVoiceReceiver, voiceBrowserArgs, verifyHoldSpace, verifyNoSpeechRecovery } from './helpers/voice-input-browser.mjs'
import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const baseUrl = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chrome ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false
const card = '[aria-label="练习题卡"]'

// Isolated component/module host, not a deployed learning service. IndexedDB is
// the actual Chrome implementation; the fallback test labels its API fixture.
async function withIntentHost(source, run) {
 const {createServer}=await import('vite'),{default:vue}=await import('@vitejs/plugin-vue'),{default:puppeteer}=await import('puppeteer-core')
 const {fileURLToPath}=await import('node:url'),{mkdtemp}=await import('node:fs/promises'),{tmpdir}=await import('node:os')
 const root=fileURLToPath(new URL('..',import.meta.url)),cacheDir=await mkdtemp(tmpdir()+'/xiangyang-intent-')
 const server=await createServer({root,cacheDir,envDir:cacheDir,configFile:false,optimizeDeps:{include:['element-plus']},resolve:{alias:{'@':root+'/src'}},plugins:[vue(),{
  name:'intent-storage-regression',configureServer(server){server.middlewares.use((req,res,next)=>{if(!req.url?.startsWith('/__intent'))return next();res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div><script type="module" src="/@id/virtual:intent"></script>')})},
  resolveId(id){if(id==='virtual:intent')return '\0virtual:intent'},load(id){if(id==='\0virtual:intent')return source},
 }],server:{host:'127.0.0.1',port:0}})
 let browser
 try{await server.listen();browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']});await run(browser,`http://127.0.0.1:${server.httpServer.address().port}/__intent`)}
 finally{await browser?.close();await server.close()}
}

test('prepared image intent uses real IndexedDB across quota, refresh, identity and clear boundaries',{skip:!chrome,timeout:45000},async()=>{
 await withIntentHost(`import {createQuestionLearningSession} from '/src/modules/wrong-question-learning-session.ts';
import {invalidateSessionEpoch} from '/src/modules/auth-session.ts';
window.make=()=>createQuestionLearningSession({kind:'photo-session',id:'blob-transport'});window.invalidate=invalidateSessionEpoch;window.ready=true;`,async(browser,url)=>{
  const page=await browser.newPage();page.setDefaultTimeout(8000);await page.goto(url);await page.waitForFunction(()=>window.ready)
  const before=await page.evaluate(async()=>{
   sessionStorage.setItem('xy-token','header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature')
   window.session=window.make()
   const bytes=new Uint8Array(8*1024*1024);bytes[0]=137;bytes[bytes.length-1]=91
   const file=new File([bytes],'prepared-boundary.png',{type:'image/png',lastModified:1234}),form=new FormData();form.set('file',file);form.set('requestId','stable-large-image');form.set('version','6')
   const encoded=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(file)})
   let quotaError='';try{sessionStorage.setItem('old-base64-format',encoded)}catch(error){quotaError=error.name}finally{sessionStorage.removeItem('old-base64-format')}
   const committed=await window.session.persistIntent({path:'/image',body:form,stream:false})
   const metadata=sessionStorage.getItem(window.session.key+':pending')
   return {quotaError,committed,metadataSize:metadata.length,hasBytes:metadata.includes('data:image'),hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join(',')}
  })
  assert.equal(before.quotaError,'QuotaExceededError','old base64 representation exceeds actual Chrome WebStorage quota')
  assert.equal(before.committed,true);assert.ok(before.metadataSize<2048);assert.equal(before.hasBytes,false)
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ready)
  const restored=await page.evaluate(async()=>{
   window.session=window.make();const intent=await window.session.restoreIntent(),file=intent.body.get('file')
   return {requestId:intent.body.get('requestId'),version:intent.body.get('version'),name:file.name,size:file.size,type:file.type,lastModified:file.lastModified,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).join(',')}
  })
  assert.deepEqual(restored,{requestId:'stable-large-image',version:'6',name:'prepared-boundary.png',size:8*1024*1024,type:'image/png',lastModified:1234,hash:before.hash})
  const cleared=await page.evaluate(async()=>{await window.session.clearIntent();return await window.session.restoreIntent()})
  assert.equal(cleared,null)
  const late=await page.evaluate(async()=>{const form=new FormData();form.set('file',new File(['late'],'late.png',{type:'image/png'}));const saving=window.session.persistIntent({path:'/image',body:form,stream:false});await window.session.clearIntent();return await saving})
  assert.equal(late,false,'clear fences the real transaction that finishes later')
  async function records(){return page.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('xiangyang-question-intents',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});try{return await new Promise((resolve,reject)=>{const transaction=db.transaction('images'),request=transaction.objectStore('images').count();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}finally{db.close()}})}
  assert.equal(await records(),0,'clear deletes prepared Blob records, not only metadata')
  for(const identity of [{sub:42,activeRole:'student'},{sub:42,activeRole:'teacher'},null]){
   await page.evaluate(async identity=>{window.session=window.make();const body=new FormData();body.set('file',new File(['private'],'private.png',{type:'image/png'}));body.set('requestId','private');await window.session.persistIntent({path:'/image',body,stream:false});if(identity)sessionStorage.setItem('xy-token','header.'+btoa(JSON.stringify(identity))+'.synthetic-signature');else sessionStorage.removeItem('xy-token')},identity)
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ready)
   const failure=await page.evaluate(async()=>{window.session=window.make();try{return await window.session.restoreIntent()}catch(error){return error.message}})
   assert.match(failure,/登录身份已变化或无法确认/)
   assert.equal(await records(),0,'another subject/role or unknown identity cannot retain old prepared images')
  }
  const missing=await page.evaluate(async()=>{
   const body=new FormData();body.set('file',new File(['missing'],'missing.png',{type:'image/png'}));await window.session.persistIntent({path:'/image',body,stream:false})
   const metadata=sessionStorage.getItem(window.session.key+':pending'),{imageKey}=JSON.parse(metadata)
   const db=await new Promise(resolve=>{const request=indexedDB.open('xiangyang-question-intents',1);request.onsuccess=()=>resolve(request.result)})
   await new Promise(resolve=>{const transaction=db.transaction('images','readwrite');transaction.objectStore('images').delete(imageKey);transaction.oncomplete=resolve});db.close()
   try{await window.session.restoreIntent();return null}catch(error){return {message:error.message,retained:sessionStorage.getItem(window.session.key+':pending')===metadata}}
  })
  assert.match(missing.message,/记录不完整.*停止重试/);assert.equal(missing.retained,true)
  await page.evaluate(()=>window.invalidate());assert.equal(await records(),0)
 })
})

test('拍题评分安全回退保留开放原答与多空编码，刷新后可讨论和换题',{skip:!chrome,timeout:45000},async()=>{
 await withIntentHost(`import {createApp,h} from 'vue';import {createRouter,createWebHistory} from 'vue-router';import Coach from '/src/views/student/PhotoSessionCoach.vue';const router=createRouter({history:createWebHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});const app=createApp({render:()=>h(Coach,{sessionId:'safe-fallback'})});app.use(router);router.isReady().then(()=>app.mount('#app'));`,async(browser,url)=>{
  for(const structured of [false,true]){
   const page=await browser.newPage();page.setDefaultTimeout(8000)
   let snapshot={sessionId:'safe-fallback',wrongQuestionId:null,version:1,phase:'practice',canComplete:false,question:{title:'合成回退测试',hasSourceImage:false},messages:[],dialoguePractice:{status:'active',rounds:[{id:'current-round',prompt:structured?'填写两空并说明理由':'请解释计算过程',questionType:structured?'fill_blank':'open',...(structured?{blanks:[{id:'first'},{id:'second'}],requireReason:true}:{}),options:[],multiple:false,closed:false,responses:[]}]}}
   const actions=[]
   await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature'))
   await page.setRequestInterception(true);page.on('request',request=>{
    const path=new URL(request.url()).pathname;if(!path.startsWith('/api/'))return request.continue()
    const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({data})})
    if(path.endsWith('/coaching'))return reply(snapshot)
    if(path.endsWith('/action')){
     const body=JSON.parse(request.postData());actions.push(body)
     if(body.action==='dialogue_answer')snapshot={...snapshot,version:snapshot.version+1,dialoguePractice:{...snapshot.dialoguePractice,draftAnswer:body.message},messages:[...snapshot.messages,{role:'assistant',content:'这次作答暂时无法可靠核对，你的回答已保留。可以继续和教练讨论，或换一道练习。'}]}
     else if(body.action==='dialogue_chat')snapshot={...snapshot,version:snapshot.version+1,messages:[...snapshot.messages,{role:'user',content:body.message},{role:'assistant',content:'我们继续讨论。'}]}
     else if(body.action==='dialogue_adjust')snapshot={...snapshot,version:snapshot.version+1,dialoguePractice:{status:'active',rounds:[{...snapshot.dialoguePractice.rounds[0],closed:true},{id:'next-round',prompt:'新题',questionType:'open',options:[],closed:false,responses:[]}]}}
     else throw Error('unexpected fixture action '+body.action)
     return reply(snapshot)
    }
    return reply({enabled:false})
   })
   try{
    await page.goto(url);await page.waitForSelector('[aria-label="练习题卡"]')
    if(structured){await page.type('[aria-label="题卡第1空"]','are');await page.type('[aria-label="题卡第2空"]','is');await page.type('[aria-label="题卡理由"]','复数主语用are')}
    else await page.type('.question-card [aria-label="题卡答案"]','先算乘除，再做减法，保留我自己的证明。')
    await page.click('.question-card > .primary');await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('无法可靠核对'))
    const assertDraft=async()=>{
     if(structured){assert.equal(await page.$eval('[aria-label="题卡第1空"]',el=>el.value),'are');assert.equal(await page.$eval('[aria-label="题卡第2空"]',el=>el.value),'is');assert.equal(await page.$eval('[aria-label="题卡理由"]',el=>el.value),'复数主语用are');assert.equal(await page.$eval('[aria-label="给教练的消息"]',el=>el.value),'')}
     else assert.equal(await page.$eval('.question-card [aria-label="题卡答案"]',el=>el.value),'先算乘除，再做减法，保留我自己的证明。')
     assert.equal(await page.$eval('.stage-next',el=>el.disabled),true);assert.equal(snapshot.canComplete,false);assert.deepEqual(snapshot.dialoguePractice.rounds[0].responses,[])
    }
    await assertDraft();await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[aria-label="练习题卡"]');await assertDraft()
    if(structured)assert.deepEqual(JSON.parse(actions[0].message),{answers:[{id:'first',value:'are'},{id:'second',value:'is'}],reason:'复数主语用are'})
    await page.type('[aria-label="给教练的消息"]','请讨论我的思路')
    await page.click('.input-row button[type=submit]');await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('我们继续讨论'))
    await page.$$eval('.practice-actions button',buttons=>buttons.find(button=>button.textContent==='再练一道').click());await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('新题'))
    assert.deepEqual(actions.map(body=>body.action),['dialogue_answer','dialogue_chat','dialogue_adjust']);assert.equal(snapshot.canComplete,false)
   }finally{await page.close()}
  }
 })
})

test('拍题会话恢复旧判断题时按 responseMode 显示正确或错误控件',{skip:!chrome,timeout:45000},async()=>{
 await withIntentHost(`import {createApp,h} from 'vue';import {createRouter,createWebHistory} from 'vue-router';import Coach from '/src/views/student/PhotoSessionCoach.vue';const router=createRouter({history:createWebHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});const app=createApp({render:()=>h(Coach,{sessionId:'legacy-judgment'})});app.use(router);router.isReady().then(()=>app.mount('#app'));`,async(browser,url)=>{
  const page=await browser.newPage();page.setDefaultTimeout(8000)
  const snapshot={sessionId:'legacy-judgment',wrongQuestionId:null,version:1,phase:'practice',canComplete:false,question:{title:'旧判断题',hasSourceImage:false},messages:[],dialoguePractice:{status:'active',rounds:[{id:'legacy-round',prompt:'判断 $1+1=2$ 是否正确。',responseMode:'judgment',options:[{label:'A',content:'对'},{label:'B',content:'错'}],multiple:false,closed:false,responses:[]}]}}
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature'))
  await page.setRequestInterception(true);page.on('request',request=>{
   const path=new URL(request.url()).pathname;if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({data})})
   if(path.endsWith('/coaching'))return reply(snapshot)
   return reply({enabled:false})
  })
  try{
   await page.goto(url);await page.waitForSelector('[aria-label="练习题卡"]')
   assert.equal(await page.$eval('[aria-label="练习题卡"] legend',node=>node.textContent),'判断题 · 选择正确或错误')
   assert.deepEqual(await page.$$eval('[aria-label="练习题卡"] input',nodes=>nodes.map(node=>node.value)),['正确','错误'])
   assert.equal(await page.$('[aria-label="练习题卡"] strong'),null,'判断题不应恢复为 A/B 单选题')
   await page.click('[aria-label="练习题卡"] input[value="错误"]')
   assert.equal(await page.$eval('[aria-label="练习题卡"] input[value="错误"]',node=>node.checked),true)
  }finally{await page.close()}
 })
})

test('missing prepared attachment blocks text fallback until explicit discard',{skip:!chrome,timeout:45000},async()=>{
 await withIntentHost(`import {createApp,h} from 'vue';import {createRouter,createWebHistory} from 'vue-router';import Coach from '/src/views/student/PhotoSessionCoach.vue';const router=createRouter({history:createWebHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});const app=createApp({render:()=>h(Coach,{sessionId:'missing-blob'})});app.use(router);router.isReady().then(()=>app.mount('#app'));`,async(browser,url)=>{
  const page=await browser.newPage();page.setDefaultTimeout(8000)
  const key='photo-coach-draft:missing-blob:pending',caption='这是图片里的解题过程，不能只发这段说明。',pageErrors=[]
  page.on('pageerror',error=>pageErrors.push(error.message))
  let snapshot={sessionId:'missing-blob',wrongQuestionId:null,version:1,phase:'practice',canComplete:false,question:{title:'合成附件恢复边界',hasSourceImage:false},messages:[],learningMap:{content:'已保存的学习地图'},dialoguePractice:{status:'active',rounds:[{id:'current-round',prompt:'说明你的过程',responseMode:'open',options:[],closed:false,responses:[]}]}}
  const actions=[]
  await page.evaluateOnNewDocument(({key,caption})=>{
   localStorage.setItem('xy-token','header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature')
   if(!sessionStorage.getItem('missing-image-fixture')){
    sessionStorage.setItem('missing-image-fixture','set')
    sessionStorage.setItem('question-learning-intent-owner',JSON.stringify({scope:'missing-image-owner',actor:'41:student'}))
    sessionStorage.setItem('photo-coach-draft:missing-blob',JSON.stringify({practice:caption}))
    sessionStorage.setItem(key,JSON.stringify({path:'/image',stream:false,multipart:true,owner:'missing-image-owner',imageKey:'missing-image-record',body:{file:{name:'prepared.png',type:'image/png',size:10,lastModified:1234},message:caption,requestId:'same-image-request',version:'1'}}))
   }
  },{key,caption})
  await page.setRequestInterception(true);page.on('request',request=>{
   const path=new URL(request.url()).pathname;if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({data})})
   if(path.endsWith('/coaching'))return reply(snapshot)
   if(path.endsWith('/action')){const body=JSON.parse(request.postData());actions.push(body);snapshot={...snapshot,version:2,messages:[{role:'user',content:body.message},{role:'assistant',content:'已明确放弃附件后继续讨论。'}]};return reply(snapshot)}
   return reply({enabled:false})
  })
  try{
   await page.goto(url);await page.waitForFunction(()=>document.querySelector('[data-testid="discard-unrestorable-image"]')?.parentElement?.textContent.includes('待发送图片'))
   assert.equal(await page.$eval('[aria-label="给教练的消息"]',node=>node.value),caption)
   assert.equal(await page.$eval('.input-row button[type=submit]',node=>node.disabled),true)
   assert.equal(await page.$eval('.question-card > .primary',node=>node.disabled),true)
   await page.focus('[aria-label="给教练的消息"]');await page.keyboard.press('Enter')
   assert.deepEqual(actions,[]);assert.ok(await page.evaluate(key=>sessionStorage.getItem(key),key))
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('[data-testid="discard-unrestorable-image"]')
   assert.equal(await page.$eval('.input-row button[type=submit]',node=>node.disabled),true)
   await page.click('[data-testid="discard-unrestorable-image"]')
   assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),key),null)
   assert.equal(await page.$eval('[aria-label="给教练的消息"]',node=>node.value),caption)
   assert.equal(await page.$eval('.input-row button[type=submit]',node=>node.disabled),false)
   await page.click('.input-row button[type=submit]');await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已明确放弃附件'))
   assert.equal(actions.length,1);assert.equal(actions[0].action,'dialogue_chat');assert.equal(actions[0].message,caption)
  }catch(error){console.error(JSON.stringify({case:'missing-prepared-attachment',pageErrors,body:await page.evaluate(()=>document.body.innerText.slice(0,3000)),errors:await page.$$eval('.error',nodes=>nodes.map(node=>node.outerHTML.slice(0,1200))),actionCount:actions.length}));await page.screenshot({path:'/private/tmp/issue1066-missing-image-failure.png',fullPage:true});throw error}finally{await page.close()}
 })
})

test('错题教练去除折行改写的旧题，保留提示且可作答', {skip, timeout:25000}, async () => {
  const question = {id:'wrapped', type:'single_choice', stem:'下列方程中，是一元二次方程的是（ ）', options:['x+1=0','x^2-1=0','x^2+y=0','1/x=2'].map((text,i)=>({label:'ABCD'[i],text}))}
  const body = '讲解保留。\n\n题目：\n以下方程中，\n哪一个属于一元二次方程？\nA. x+1=0    B. x^2-1=0    C. x^2+y=0    D. 1/x=2\n\n提示：关注未知数次数。\n[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]'
  await withConversation(body, async (page) => {
    await page.waitForSelector(card)
    const text = await page.$eval('.conversation', e=>e.innerText)
    assert.doesNotMatch(text,/以下方程中|哪一个属于/)
    assert.match(text,/讲解保留/)
    assert.match(text,/提示：关注未知数次数/)
    assert.equal(await page.$eval('.message.assistant > .rich-copy', e=>e.innerText.includes('A.')),false)
    await page.click(`${card} input[value=B]`)
    await page.click(`${card} button`)
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
    await page.reload(); await page.waitForSelector(card)
    assert.equal(await page.$eval(`${card} input[value=B]`, e=>e.checked && e.matches(':disabled')),true)
  })
})

for (const type of ['single_choice', 'fill_blank']) {
  test(`错题本 ${type} 题卡可操作，草稿与提交结果刷新不丢失`, {skip, timeout: 25000}, async () => {
    const question = type === 'single_choice'
      ? {id:'q1', type, stem:'$1+1$ 等于多少？', options:['1','2','3','4'].map((text,i)=>({label:'ABCD'[i],text}))}
      : {id:'q1', type, stem:'$6 \\times 7$ 等于多少？', placeholder:'填写答案'}
    await withConversation('展开：\n\n$$ (x-3)^2=x^2-6x+9 $$\n\n请作答。\n[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]', async (page, requests, {submissions}) => {
      await page.waitForSelector(card)
      const geometry=await page.evaluate(()=>{
        const bounds=selector=>document.querySelector(selector).getBoundingClientRect()
        const messages=bounds('.messages'),composer=bounds('.input-row'),question=bounds('[aria-label="练习题卡"]'),text=bounds('.message.assistant > .rich-copy')
        return {centerDifference:Math.abs((messages.left+messages.right-composer.left-composer.right)/2),width:messages.width,panelWidth:bounds('.learning-panel').width,cardDifference:Math.abs(question.left-text.left)}
      })
      assert.ok(geometry.centerDifference<2,'messages and composer share one center line')
      assert.ok(geometry.panelWidth-geometry.width<70,'desktop content uses available width without large side gutters')
      assert.ok(geometry.cardDifference<2,'card and assistant text share a left edge')
      assert.ok(await page.$(`${card} .katex`))
      assert.equal(await page.$eval('.message.assistant > .rich-copy',e=>!!e.querySelector('.katex-display')),true,'authored display formula stays independent without merging separate paragraphs')
      if(type==='single_choice') {
        assert.equal((await page.$$(`${card} input[type=radio]`)).length,4)
        await page.click(`${card} input[value=B]`)
      } else await page.type('[aria-label="题卡答案"]','42')
      await page.reload(); await page.waitForSelector(card)
      const value = () => type==='single_choice' ? page.$eval(`${card} input[value=B]`,e=>e.checked) : page.$eval('[aria-label="题卡答案"]',e=>e.value)
      assert.equal(await value(),type==='single_choice'?true:'42')
      await page.click(`${card} button`)
      await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
      await page.reload(); await page.waitForSelector(card)
      assert.equal(await value(),type==='single_choice'?true:'42')
      assert.equal(await page.$eval(`${card} button`,e=>e.disabled),true)
      assert.match(await page.$eval(card,e=>e.textContent),/本次作答已通过/)
      assert.doesNotMatch(await page.$eval('.conversation',e=>e.textContent),/AI_COACH_QUESTION|AI_COACH_ANSWER/)
      assert.equal(requests.length,1)
      assert.match(requests[0].requestId,/^[0-9a-f-]{36}$/i)
      assert.match(requests[0].message,/"questionMessageId":"question-message"/)
      assert.deepEqual(submissions().map(({requestId,questionMessageId,questionId,questionType,answer,verdict})=>({requestId,questionMessageId,questionId,questionType,answer,verdict})),[{requestId:requests[0].requestId,questionMessageId:'question-message',questionId:'q1',questionType:type,answer:type==='single_choice'?'B':'42',verdict:'correct'}])
    })
  })
}

test('错题本的带图变式同时显示平行四边形图示和可作答题卡', {skip, timeout:25000}, async () => {
  const question={id:'parallelogram-1',type:'single_choice',stem:'如图，四边形 $AFBD$ 的一组对边是？',options:[{label:'A',text:'$AF$ 与 $BD$'},{label:'B',text:'$AB$ 与 $BF$'},{label:'C',text:'$AD$ 与 $AF$'},{label:'D',text:'$AB$ 与 $BD$'}]}
  const diagram='先观察题图中的已知关系。\n\n```geometry\nA=point(5,4)\nB=point(0,0)\nD=point(3,0)\nC=point(6,0)\nE=along(A,D,0.5)\nF=point(2,4)\nAB=line(A,B)\nBC=line(B,C)\nBD=line(B,D)\nDC=line(D,C)\nAD=line(A,D)\nAE=line(A,E)\nED=line(E,D)\nAF=line(A,F)\nBF=line(B,F)\nCE=line(C,E)\nEF=line(E,F,dashed=true)\nmark(equal,BD,DC)\nmark(equal,AE,ED)\nmark(parallel,AF,BC)\n```\n\n'+`[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`
  await withConversation(diagram, async page => {
    await page.waitForSelector('.conversation .geometry-diagram img')
    await page.waitForSelector(card)
    assert.match(await page.$eval('.conversation .geometry-diagram img',image=>image.src),/^data:image\/svg\+xml,/)
    assert.match(await page.$eval(card,element=>element.textContent),/四边形/)
    assert.doesNotMatch(await page.$eval('.conversation',element=>element.textContent),/A=point|AI_COACH_QUESTION/)
  })
})

test('完整解答题保留正文与题图，通过独立作答区提交并刷新恢复', {skip, timeout:25000}, async () => {
  const question={id:'proof-1',type:'short_answer',stem:'已知 $AB=AC$，求证三角形 ABC 的两个底角相等。',answer:'不应展示的参考答案',rubric:'不应展示的评分依据'}
  const content='请完成证明。\n\n```geometry\nA=point(0,3)\nB=point(-2,0)\nC=point(2,0)\nAB=line(A,B)\nAC=line(A,C)\nBC=line(B,C)\n```\n'+`[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`
  await withConversation(content, async (page, requests) => {
    await page.waitForSelector('.conversation .geometry-diagram img')
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('两个底角相等'))
    assert.ok(await page.$(card))
    assert.doesNotMatch(await page.$eval('.conversation',e=>e.textContent),/题卡暂未生成完整|重新生成题卡|AI_COACH_QUESTION|参考答案|评分依据/)
    assert.ok(await page.$('.message.assistant .katex'))
    const answer='作顶角平分线 AD，由边角边证明两个三角形全等，所以两个底角相等。'
    await page.type('.question-card [aria-label="题卡答案"]',answer)
    await page.click('.question-card button.primary')
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
    assert.equal(requests.length,1)
    assert.equal(JSON.parse(requests[0].message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1]).answer,answer)
    await page.reload()
    await page.waitForSelector('.conversation .geometry-diagram img')
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
    const saved=await page.$eval('.conversation',e=>e.textContent)
    assert.match(saved,/两个底角相等/)
    assert.ok(saved.includes(answer))
    assert.doesNotMatch(saved,/题卡暂未生成完整|AI_COACH_QUESTION|参考答案/)
  })
})

test('证明步骤分段加粗，桌面自然换行', {skip,timeout:20000}, async()=>{
 await withConversation('第一步：先证平行四边形。\n已知 $AF=BD$。\n第二步：再证明一个角是直角。\n第三步：得出矩形的结论。',async page=>{
  await page.waitForSelector('.message.assistant > .rich-copy strong')
  for(const width of [1440]){
   await page.setViewport({width,height:900})
   const rows=await page.$$eval('.message.assistant > .rich-copy p',els=>els.map(e=>({text:e.textContent,bold:e.querySelector('strong')?.textContent,top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom})))
   assert.equal(rows.length,3)
   assert.deepEqual(rows.map(r=>r.bold),['第一步','第二步','第三步'])
   assert.ok(rows[1].top>=rows[0].bottom&&rows[2].top>=rows[1].bottom)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  }
 })
})

test('桌面单题辅导回复的动词表分隔相邻词，刷新后仍保持逐格显示', {skip,timeout:20000}, async()=>{
  const content = [
    '| 原形 | 过去式 | 原形 | 过去式 |',
    '| --- | --- | --- | --- |',
    '| be | was / were | catch | caught |',
  ].join('\n')
  await withConversation(content, async page => {
    const selector = '.message.assistant > .rich-copy table'
    const verifyTable = async () => {
      await page.waitForSelector(selector)
      const result = await page.$eval(selector, table => {
        const cells = Array.from(table.tBodies[0].rows[0].cells)
        const textBounds = cell => {
          const range = document.createRange()
          range.selectNodeContents(cell)
          return range.getBoundingClientRect()
        }
        return {
          values: cells.map(cell => cell.textContent),
          gap: textBounds(cells[2]).left - textBounds(cells[1]).right,
        }
      })
      assert.deepEqual(result.values, ['be', 'was / were', 'catch', 'caught'])
      assert.ok(result.gap >= 12, `相邻词的实际间隔只有 ${result.gap}px`)
    }
    await verifyTable()
    await page.reload({waitUntil:'domcontentloaded'})
    await verifyTable()
  }, {question: {subject:'英语', title:'对照动词的原形和过去式。'}})
})

test('损坏的题卡不会泄露协议或阻断继续对话', {skip,timeout:20000}, async()=>{
  await withConversation('先想想怎么算。\n[AI_COACH_QUESTION]not-json[/AI_COACH_QUESTION]',async page=>{
    await page.waitForFunction(()=>document.body.textContent.includes('这道练习暂时没准备好'))
    assert.equal((await page.$$(card)).length,0)
    assert.doesNotMatch(await page.$eval('.conversation',e=>e.textContent),/not-json|AI_COACH_QUESTION|重新生成题卡/)
    assert.ok((await page.$$eval('.conversation button',buttons=>buttons.map(button=>button.textContent))).includes('换一道练习'))
    await page.type('textarea[aria-label="给教练的消息"]','给我一个提示')
    await page.click('.input-row button[type=submit]')
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  })
})

test('题卡内部修复失败后的安全回复仍允许讨论，不显示技术重试按钮', {skip,timeout:20000}, async()=>{
  await withConversation('这道练习暂时没准备好。你可以继续和教练讨论，或换一道练习。',async page=>{
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('这道练习暂时没准备好'))
    assert.equal(await page.$(card),null)
    assert.doesNotMatch(await page.$eval('.conversation',element=>element.textContent),/AI_COACH_QUESTION|重新生成题卡/)
    await page.type('textarea[aria-label="给教练的消息"]','给我一个提示')
    await page.click('.input-row button.primary')
    await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  })
})

test('学习输入框自动增高，粘贴和拖图可预览移除，默认流式且不显示开关',{skip,timeout:20000},async()=>{
 await withConversation('可以继续提问。',async page=>{
  const selector='textarea[aria-label="给教练的消息"]'
  await page.waitForSelector(selector)
  await page.focus(selector)
  assert.equal(await page.$eval(selector,e=>{const s=getComputedStyle(e);return parseFloat(s.borderTopWidth)===0&&s.outlineStyle==='none'&&s.boxShadow==='none'}),true,'textarea has no nested focus frame')
  const composerSurface=await page.$eval('.composer',e=>({background:getComputedStyle(e).backgroundColor,rowHeight:e.querySelector('.input-row').getBoundingClientRect().height}))
  assert.equal(composerSurface.background,'rgba(0, 0, 0, 0)','composer itself is not a second card')
  assert.ok(composerSurface.rowHeight<76,'the single input card stays compact before the student types')
  const before=await page.$eval(selector,e=>e.getBoundingClientRect().height)
  for(let i=0;i<5;i++){await page.type(selector,'这是第'+i+'行');await page.keyboard.down('Shift');await page.keyboard.press('Enter');await page.keyboard.up('Shift')}
  await page.waitForFunction((s,h)=>document.querySelector(s).getBoundingClientRect().height>h,{},selector,before)
  for(const kind of ['paste','drop']){
   await page.evaluate(kind=>{
    const transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],'test.png',{type:'image/png'}))
    const event=kind==='paste'?new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}):new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer})
    document.querySelector('.composer').dispatchEvent(event)
   },kind)
   await page.waitForSelector('.preview-draft');await page.click('.preview-draft')
   await page.waitForSelector('dialog[open] img')
   await page.click('dialog[open] button')
   await page.click('.image-draft > button.quiet')
   assert.equal(await page.$('.preview-draft'),null)
  }
  assert.equal(await page.$('.composer-preferences input[type=checkbox]'),null)
 })
})

const learningMapDiagram={
  points:[{id:'A',label:'A',x:20,y:78,labelPosition:'nw'},{id:'B',label:'B',x:80,y:78,labelPosition:'ne'},{id:'C',label:'C',x:44,y:22,labelPosition:'n'}],
  segments:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'A'}],
}

test('错题学习地图显示保存的标准几何示意图',{skip,timeout:20000},async()=>{
  await withConversation('这是已保存的学习地图。',async page=>{
    await page.waitForSelector('.learning-map .geometry-diagram svg')
    assert.match(await page.$eval('.learning-map .geometry-diagram',element=>element.textContent),/标准示意图/)
  },{stage:'guide',learningMap:{content:'这是已保存的学习地图。',recordedAt:'2026-09-15T00:00:00.000Z',diagram:learningMapDiagram}})
})

test('历史纯文字学习地图可补绘标准几何示意图',{skip,timeout:20000},async()=>{
  await withConversation('这是历史保存的学习地图。',async(page,_requests,{diagramRequests})=>{
    await page.waitForSelector('.learning-map button.secondary')
    await page.evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.textContent?.trim()==='补绘示意图')?.click())
    await page.waitForSelector('.learning-map .geometry-diagram svg')
    assert.equal(diagramRequests(),1)
  },{stage:'guide',learningMap:{content:'这是历史保存的学习地图。',recordedAt:'2026-09-15T00:00:00.000Z'},backfillDiagram:learningMapDiagram,question:{diagram:learningMapDiagram}})
})

for (const scenario of [
  {name:'代数题',question:{title:'分解因式：$x^2-6x+9$'},learningMap:{content:'由完全平方公式得到 $(x-3)^2$。'}},
  {name:'只有对话讲解的几何题',question:{diagram:learningMapDiagram},conversationMap:true},
  {name:'空白地图的几何题',question:{diagram:learningMapDiagram},learningMap:{content:'   '}},
]) {
  test(`${scenario.name}不显示不可用的补绘入口`,{skip,timeout:20000},async()=>{
    await withConversation('由完全平方公式得到 $(x-3)^2$。',async(page,_requests,{diagramRequests})=>{
      await page.waitForSelector('.learning-map .rich-copy')
      assert.equal(await page.$$eval('.learning-map button',buttons=>buttons.some(button=>button.textContent.includes('补绘示意图'))),false)
      assert.equal(diagramRequests(),0)
    },{stage:'guide',...scenario})
  })
}

test('三步保留右侧下一步与完成动作，操作区紧凑且桌面不溢出',{skip,timeout:25000},async()=>{
  await withConversation('先对照完全平方公式。',async page=>{
    for(const stage of ['guide','explain','practice']){
      await page.waitForFunction(stage=>document.querySelector('.phase-steps button[aria-current="step"]')?.textContent.includes({guide:'学习地图',explain:'费曼',practice:'变式练习'}[stage]),{},stage)
      assert.equal(await page.$('.stage-continue > span'),null,'顶部导航已显示步骤，底部不重复')
      const layout=await page.evaluate(()=>{
        const composer=document.querySelector('.composer').getBoundingClientRect()
        const next=document.querySelector('.stage-continue button').getBoundingClientRect()
        const quick=document.querySelector('.quick-actions')?.getBoundingClientRect()
        const text=document.querySelector('.message.assistant .rich-copy')
        return {height:composer.height,right:composer.right-next.right,sameRow:!quick||Math.abs(quick.top+quick.height/2-next.top-next.height/2)<2,textWidth:text.getBoundingClientRect().width,font:parseFloat(getComputedStyle(text).fontSize)}
      })
      assert.ok(layout.height<140,`操作区不额外占据两行操作栏：${stage} ${JSON.stringify(layout)}`)
      assert.ok(Math.abs(layout.right)<2,'下一步仍靠右')
      assert.ok(layout.sameRow,'练习快捷操作与下一步同一行')
      assert.ok(layout.textWidth<=1001&&layout.font>=17,'限制过长行宽，保留大字号')
      assert.equal(await page.$eval('.desktop-upload',button=>button.textContent.trim()),'＋ 上传解题过程')
      if(stage!=='practice')await page.click('.stage-continue button')
      else assert.equal(await page.$eval('.stage-continue button',button=>button.disabled&&button.textContent==='完成本题'),true)
    }
  },{stage:'guide',learningMap:{content:'先对照完全平方公式。'}})
})

const entryQuestion = (id, stem) => `请作答。\n[AI_COACH_QUESTION]${JSON.stringify({id,type:'single_choice',stem,options:['4','9','16','25'].map((text,index)=>({label:'ABCD'[index],text}))})}[/AI_COACH_QUESTION]`

test('进入费曼主动开场，原讲解与未发送草稿仍可恢复',{skip,timeout:20000},async()=>{
 await withConversation('原来的讲解记录',async(page,requests)=>{
  const input='textarea[aria-label="给教练的消息"]'
  await page.waitForSelector(input)
  await page.type(input,'尚未发送的解题想法')
  await page.click('.phase-steps button:nth-child(2)')
  await page.waitForFunction(()=>document.querySelector('.message.assistant')?.parentElement.textContent.includes('请用自己的话讲讲关键理由'))
  assert.equal(requests.length,1)
  assert.equal(requests[0].stage,'explain')
  assert.equal(requests[0].message,'我想用自己的话讲解这道题，请听我说。')
  await page.click('.phase-steps button:first-child')
  await page.waitForFunction(s=>document.querySelector(s)?.value==='尚未发送的解题想法',{},input)
  await page.reload()
  await page.waitForFunction(s=>document.querySelector(s)?.value==='尚未发送的解题想法',{},input)
  assert.match(await page.$eval('.conversation',el=>el.textContent),/原来的讲解记录/)
  assert.equal(requests.length,1)
 },{stage:'guide',learningMap:{content:'已保存的完整学习地图'},streamReply:()=> '请用自己的话讲讲关键理由。'})
})

for(const failedHistory of [false,true])test(`首次进入变式直接出题${failedHistory?'，失败请求历史不能阻断':''}`,{skip,timeout:20000},async()=>{
 const history=[{id:'old-guide',role:'assistant',stage:'guide',status:'complete',content:'原来的讲解记录'},...(failedHistory?[{id:'old-request',role:'user',stage:'practice',status:'complete',content:'请出题'},{id:'old-failed',role:'assistant',stage:'practice',status:'failed',content:''}]:[])]
 await withConversation('',async(page,requests)=>{
  await page.waitForSelector('.phase-steps')
  await page.click('.phase-steps button:nth-child(3)')
  await page.waitForSelector('[aria-label="练习题卡"]')
  assert.equal(requests.length,1)
  assert.equal(requests[0].stage,'practice')
  assert.match(requests[0].message,/出一道条件完整的变式题/)
  await page.reload()
  await page.waitForSelector('[aria-label="练习题卡"]')
  assert.match(await page.$eval('.conversation',el=>el.textContent),/原来的讲解记录/)
  assert.equal(requests.length,1,'刷新不重复出题')
 },{stage:'explain',initialMessages:history,streamReply:()=>entryQuestion('entry-1','新变式：2的平方是多少？')})
})

test('返回已有变式不重复出题，再练一道沿用换题且保留旧题',{skip,timeout:20000},async()=>{
 await withConversation(entryQuestion('old-1','原来的变式题'),async(page,requests)=>{
  await page.waitForSelector('[aria-label="练习题卡"]')
  await page.click('.phase-steps button:first-child')
  await page.waitForFunction(()=>document.querySelector('.phase-steps button:first-child')?.getAttribute('aria-current')==='step')
  await page.click('.phase-steps button:nth-child(3)')
  await page.waitForFunction(()=>document.querySelector('.phase-steps button:nth-child(3)')?.getAttribute('aria-current')==='step')
  assert.equal(requests.length,0,'恢复原题，不自动换题')
  await page.waitForFunction(()=>[...document.querySelectorAll('.quick-actions button')].some(el=>el.textContent==='再练一道'))
  for(const button of await page.$$('.quick-actions button'))if(await button.evaluate(el=>el.textContent==='再练一道'))await button.click()

  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('下一道变式题'))
  assert.equal(requests.length,1)
  assert.equal(requests[0].message,'换一道','沿用原换题请求')
  await page.reload()
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('下一道变式题'))
  assert.match(await page.$eval('.conversation',el=>el.textContent),/原来的变式题/)
  assert.equal(requests.length,1)
 },{learningMap:{content:'原学习地图'},streamReply:()=>entryQuestion('next-1','下一道变式题')})
})

const changePractice = page => page.$$eval('.quick-actions button', buttons => buttons.find(b => b.textContent === '再练一道').click())

// #1543: measure before clicking or typing, which would scroll the field into view.
async function checkDesktopCard(page, selector, step, long = false) {
  await page.waitForSelector(selector + ':enabled')
  const view = await page.$eval(selector, async field => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const clip = field.closest('.conversation').getBoundingClientRect()
    const card = field.closest('.question-card').getBoundingClientRect()
    const box = field.getBoundingClientRect()
    const within = rect => rect.top >= clip.top && rect.bottom <= clip.bottom
    return { long: card.height > clip.height, whole: within(card), visible: within(box),
      hit: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === field,
      top: box.top, bottom: box.bottom, clip: [clip.top, clip.bottom] }
  })
  const directory = process.env.PHOTO_CARD_EVIDENCE_DIR
  if (directory) {
    await mkdir(directory, { recursive: true })
    await page.screenshot({ path: join(directory, 'native-' + step + '.png') })
  }
  assert.equal(view.long, long, '题卡高度必须覆盖指定场景')
  assert.ok(view.visible && view.hit, step + ' 第一空应完整可见并可点击 ' + JSON.stringify(view))
  if (!long) assert.ok(view.whole, step + ' 短题卡应整张可见')
}

test('原生错题桌面长历史刷新、重进和切回直达未提交题，翻阅历史时轮询不抢位置', { skip, timeout: 25000 }, async () => {
  const history = Array.from({ length: 16 }, (_, i) => ({
    id: 'step-' + i, role: 'assistant', stage: 'explain', status: 'complete', content: '第 ' + (i + 1) + ' 步，检查长方形的两组对边。'
  }))
  history.push({ id: 'current', role: 'assistant', stage: 'practice', status: 'complete',
    content: '[AI_COACH_QUESTION]{"id":"perimeter","type":"fill_blank","stem":"长 12 米、宽 7 米，长方形的周长是多少米？"}[/AI_COACH_QUESTION]' })
  await withConversation('', async (page, requests) => {
    const field = '[data-message-id="current"] input[aria-label="题卡答案"]'
    const composer = 'textarea[aria-label="给教练的消息"]'
    const draft = '为什么要乘二？'
    const url = page.url()
    await page.waitForSelector(field)
    await page.reload()
    await checkDesktopCard(page, field, 'refresh')
    await page.type(field, '38')
    await page.type(composer, draft)
    await page.goto('about:blank')
    await page.goto(url)
    await checkDesktopCard(page, field, 'reopen')
    const readHistory = async () => {
      const box = await page.$eval('.conversation', log => {
        const rect = log.getBoundingClientRect()
        return [rect.left + rect.width / 2, rect.top + rect.height / 2]
      })
      if (await page.$eval('.conversation', log => log.scrollTop > 0)) {
        await page.mouse.move(...box)
        await page.mouse.wheel({ deltaY: -10000 })
        await page.waitForFunction(() => document.querySelector('.conversation').scrollTop === 0)
      }
      assert.ok(await page.$eval(field, el => el.getBoundingClientRect().top > el.closest('.conversation').getBoundingClientRect().bottom))
    }
    await readHistory()
    const poll = await page.waitForResponse(r => r.request().method() === 'GET' && new URL(r.url()).pathname.endsWith('/coaching'))
    await poll.text()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.$eval('.conversation', log => log.scrollTop), 0, '静默回读不应跳离历史')
    await page.click('.phase-steps button:first-child')
    await page.waitForSelector('.phase-steps button:first-child[aria-current="step"]:enabled')
    await readHistory()
    await page.click('.phase-steps button:nth-child(3)')
    await page.waitForSelector('.phase-steps button:nth-child(3)[aria-current="step"]:enabled')
    await checkDesktopCard(page, field, 'return')
    assert.equal(await page.$eval(field, el => el.value), '38')
    assert.equal(await page.$eval(composer, el => el.value), draft)
    assert.equal(requests.length, 0, '恢复现有题卡不能重新出题或提交')
  }, { initialMessages: history, learningMap: { content: '先找到两组对边。' } })
})

test('原生错题桌面在首题出题中暂停，重进后可直接重新回复', { skip, timeout: 15000 }, async () => {
  const initialMessages = [
    { id: 'history', stage: 'explain', role: 'assistant', status: 'complete', content: '先算长和宽的和。\n\n'.repeat(55) },
    { id: 'ask', stage: 'practice', role: 'user', status: 'complete', content: '出一道变式题。', requestId: 'first' },
    { id: 'paused', stage: 'practice', role: 'assistant', status: 'stopped', content: '', replyTo: 'ask' },
  ]
  await withConversation('', async (page, requests) => {
    const retry = '[data-message-id="paused"] .incomplete button'
    await page.waitForSelector(retry + ':enabled')
    assert.ok(await page.$eval(retry, button => {
      const { left, top, width, height } = button.getBoundingClientRect()
      return button.textContent.includes('重新回复') && document.elementFromPoint(left + width / 2, top + height / 2) === button
    }))
    assert.equal(requests.length, 0)
  }, { initialMessages })
})

for (const change of [false, true]) test('原生错题桌面超长题卡第一空可操作 · ' + (change ? '换题' : '首次出题'), { skip, timeout: 15000 }, async () => {
  const question = { id: 'long', type: 'fill_blank', stem: '依次填入 1 到 14 的平方。', blanks: Array.from({ length: 14 }, (_, i) => ({ id: 'n' + i })) }
  await withConversation(change ? entryQuestion('old', '2 的平方是多少？') : '准备进入变式练习。', async (page, requests) => {
    await page.waitForSelector('.conversation')
    if (change) await page.locator('aria/再练一道').click()
    else await page.click('.phase-steps button:nth-child(3)')
    const field = '[data-message-id="reply-message-1"] input[aria-label="题卡第1空"]'
    await checkDesktopCard(page, field, change ? 'change' : 'first', true)
    assert.equal(requests.length, 1)
    assert.match(requests[0].message, change ? /^换一道$/ : /出一道条件完整的变式题/)
    assert.equal(await page.$$eval(card, cards => cards.length), change ? 2 : 1)
  }, { stage: change ? 'practice' : 'explain', streamReply: () => '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' })
})

async function capturePractice(page,name){
 const directory=process.env.INVARIANT_EVIDENCE_DIR
 if(!directory)return
 await mkdir(directory,{recursive:true})
 await page.screenshot({path:join(directory,'wrong-coach-'+name+'.png')})
}

test('原生错题首次读取短暂失败自动恢复，重读不触发出题',{skip,timeout:20000},async()=>{
 let reads=0
 await withConversation(entryQuestion('first','首读恢复原题'),async(page,requests)=>{
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('首读恢复原题'),{timeout:3500})
  assert.equal(reads,2)
  assert.equal(requests.length,0)
 },{failRead:()=>++reads===1})
})

test('再练一道快速回包后的连续点击只换一次，稍后主动换题正常',{skip,timeout:20000},async()=>{
 let generated=0
 await withConversation(entryQuestion('first','原来的题目'),async(page,requests)=>{
  await page.waitForSelector(card)
  await changePractice(page)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('新练习第1题')&&!document.querySelector('.thinking'))
  await changePractice(page)
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(requests.length,1,'快速回包后紧跟的点击不能再次出题')
  for(let i=0;i<5;i++){
   await new Promise(resolve=>setTimeout(resolve,210))
   await changePractice(page)
  }
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(requests.length,1,'持续一秒的连击也只换一次')
  await capturePractice(page,'rapid')
  await new Promise(resolve=>setTimeout(resolve,550))
  await changePractice(page)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('新练习第2题'))
  assert.equal(requests.length,2)
  assert.notEqual(requests[0].requestId,requests[1].requestId)
  await page.reload()
  await page.waitForFunction(()=>document.querySelectorAll('[aria-label="练习题卡"]').length===3)
  assert.equal(requests.length,2)
 },{streamReply:()=>entryQuestion('next-'+(++generated),'新练习第'+generated+'题')})
})

test('换题已保存但回包和首次回读丢失，复网唤醒只查原结果，下一次换题不用旧请求',{skip,timeout:20000},async()=>{
 let readable=false, failedReads=0, generated=0
 const input='textarea[aria-label="给教练的消息"]'
 await withConversation(entryQuestion('first','原来的题目'),async(page,requests)=>{
  await page.waitForSelector(card)
  await page.type(input,'没发出的追问')
  await changePractice(page)
  await page.waitForFunction(()=>document.querySelector('.error-bar')&&!document.querySelector('.thinking'))
  assert.equal(failedReads,1,'已保存后首个 GET 故意失败')
  await capturePractice(page,'offline')
  readable=true
  await page.evaluate(()=>{
   window.dispatchEvent(new Event('online'))
   document.dispatchEvent(new Event('visibilitychange'))
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('恢复的第1题'),{timeout:2000})
  assert.equal(requests.length,1,'复网只允许 GET')
  assert.equal(await page.$('.error-bar'),null)
  assert.equal(await page.$eval(input,e=>e.value),'没发出的追问')
  await capturePractice(page,'recovered')
  await new Promise(resolve=>setTimeout(resolve,550))
  await changePractice(page)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('恢复的第2题'))
  assert.equal(requests.length,2)
  assert.notEqual(requests[0].requestId,requests[1].requestId,'已确认的换题请求不能吞掉下一次换题')
  await page.reload()
  await page.waitForFunction(()=>document.querySelectorAll('[aria-label="练习题卡"]').length===3)
  assert.equal(await page.$eval(input,e=>e.value),'没发出的追问')
  assert.equal(requests.length,2)
 },{streamFailure:'saved',failRead:sends=>{if(sends&&!readable){failedReads++;return true}},streamReply:()=>entryQuestion('recovered-'+(++generated),'恢复的第'+generated+'题')})
})

for(const reloadFirst of [false,true])for(const edited of [false,true])test(`普通追问已保存但回包丢失，${reloadFirst?'确认前刷新，':''}读回后${edited?'保留重新编辑的相同文字':'清除自动回填的原追问'}`,{skip,timeout:20000},async()=>{
 const input='textarea[aria-label="给教练的消息"]', question='为什么先算乘法？'
 let readable=!edited&&!reloadFirst
 await withConversation(entryQuestion('first','初始题目'),async(page,requests)=>{
  await page.waitForSelector(card)
  await page.type(input,question)
  await page.click('.input-row button.primary')
  if(!readable){
   await page.waitForFunction(()=>document.querySelector('.error-bar')&&!document.querySelector('.thinking'))
   assert.equal(await page.$eval(input,e=>e.value),question)
   if(edited){
    await page.type(input,'补')
    await page.keyboard.press('Backspace')
   }
   readable=true
   if(reloadFirst)await page.reload()
   else await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  }
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已保存的途中回复')&&!document.querySelector('.thinking'))
  assert.equal(await page.$eval(input,e=>e.value),edited?question:'')
  if(!edited){await page.focus(input);await page.keyboard.press('Enter')}
  await page.reload()
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已保存的途中回复'))
  assert.equal(await page.$eval(input,e=>e.value),edited?question:'')
  assert.equal(requests.length,1)
 },{streamFailure:'saved',failRead:sends=>sends&&!readable,streamReply:()=> '已保存的途中回复'})
})

if (includeMobile) test('手机恢复页面时，挂起的换题连接在首查失败后再次读回同一请求的完整回复',{skip,timeout:20000},async()=>{
 let resumedReads=0
 const input='textarea[aria-label="给教练的消息"]'
 await withConversation(entryQuestion('first','最初的题目'),async(page,requests)=>{
  await page.setViewport({width:390,height:844})
  await page.waitForSelector(card)
  await page.type(input,'回到前台继续写')
  await page.click('.mobile-more')
  const pending=page.waitForRequest(r=>r.url().endsWith('/action/stream'))
  await changePractice(page)
  await pending
  await page.waitForSelector('.thinking')
  const firstRead=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).pathname.endsWith('/coaching'))
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
  await firstRead
  assert.ok(await page.$('.thinking'),'首查失败时不能把回复当作完成')
  await page.waitForFunction(()=>!document.querySelector('.thinking')&&document.querySelector('.conversation')?.textContent.includes('后台完成的新题'),{timeout:7500})
  assert.equal(resumedReads,2,'唤醒后首查失败，再次读取真实结果')
  assert.equal(requests.length,1,'唤醒后不能重新生成')
  assert.equal(await page.$eval(input,e=>e.value),'回到前台继续写')
  assert.equal(await page.$eval(`${card} input[value=A]`,e=>e.disabled),false)
  await capturePractice(page,'mobile-wake')
 },{streamFailure:'hanging',failRead:sends=>sends&&++resumedReads===1,streamReply:()=>entryQuestion('background','后台完成的新题')})
})

async function attachPracticeImage(page){
 await page.evaluate(()=>{
  const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
  const transfer=new DataTransfer();transfer.items.add(new File([bytes],'chat-draft.png',{type:'image/png'}))
  const field=document.querySelector('.composer input[type=file]');field.files=transfer.files;field.dispatchEvent(new Event('change',{bubbles:true}))
 })
 await page.waitForSelector('.image-draft img')
 await page.waitForSelector('.input-row button.primary:enabled')
}

test('快捷换题回包丢失，首次读回已完成时不发送或移除独立聊天图文',{skip,timeout:20000},async()=>{
 const input='textarea[aria-label="给教练的消息"]'
 await withConversation(entryQuestion('first','初始题目'),async(page,requests,{imageUploads})=>{
  await page.waitForSelector(card)
  await page.type(input,'这张图的追问还没发')
  await attachPracticeImage(page)
  await changePractice(page)
  await page.waitForFunction(()=>!document.querySelector('.thinking')&&document.querySelector('.conversation')?.textContent.includes('已生成的新题'))
  assert.equal(requests.length,1)
  assert.equal(imageUploads(),0)
  assert.equal(requests[0].imageId,undefined)
  assert.equal(await page.$('.error-bar'),null)
  assert.equal(await page.$eval(input,e=>e.value),'这张图的追问还没发')
  assert.ok(await page.$('.image-draft img'))
 },{streamFailure:'saved',streamReply:()=>entryQuestion('next','已生成的新题')})
})

test('上次带图提问未确认时换题不覆盖原请求，手动重试复用图片和请求身份',{skip,timeout:20000},async()=>{
 await withConversation(entryQuestion('first','初始题目'),async(page,requests,{imageUploads})=>{
  await page.waitForSelector(card)
  await page.type('textarea[aria-label="给教练的消息"]','请看我的步骤')
  await attachPracticeImage(page)
  await page.click('.input-row button.primary')
  await page.waitForFunction(()=>!document.querySelector('.thinking')&&document.querySelector('.incomplete button'))
  assert.equal(requests[0].imageId,88)
  await changePractice(page)
  await page.waitForFunction(()=>document.querySelector('.error-bar')?.textContent.includes('带图提问尚未确认'))
  assert.equal(requests.length,1)
  await page.click('.incomplete button')
  await page.waitForFunction(()=>!document.querySelector('.thinking')&&document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  assert.equal(requests.length,2)
  assert.equal(requests[1].requestId,requests[0].requestId)
  assert.equal(requests[1].message,requests[0].message)
  assert.equal(requests[1].imageId,88)
  assert.equal(imageUploads(),1)
  assert.equal(await page.$('.image-draft img'),null)
 },{streamFailure:'before',imageId:88})
})

test('完成本题保存失败留在当前页，刷新重试保持身份并返回错题本', {skip,timeout:25000}, async()=>{
 await withConversation('这道变式的作答已保存为正确。',async(page,requests)=>{
  await page.waitForSelector('.stage-continue button')
  assert.equal((await page.$$('.phase-steps button')).length,3)
  await page.click('.stage-continue button')
  await page.waitForFunction(()=>document.querySelector('.error-bar')?.textContent.includes('完成状态未保存'))
  assert.match(page.url(),/wrong-question\/1/)
  const first=requests.find(body=>body.action==='conversation_complete')
  assert.ok(first)
  await page.reload();await page.waitForSelector('.stage-continue button')
  await page.click('.stage-continue button')
  await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
  const completed=requests.filter(body=>body.action==='conversation_complete')
  assert.equal(completed.length,2)
  assert.equal(completed[1].requestId,first.requestId)
  await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/1`)
  await page.waitForSelector('.coaching-completed')
  assert.equal(await page.$eval('.stage-continue button',button=>button.textContent),'返回错题本')
 },{canComplete:true,completionFailure:true})
})

async function withConversation(content,verify,{stage='practice',learningMap,backfillDiagram,setupVoice,question={},conversationMap=false,initialMessages,streamReply,streamFailure,failRead,setupDraft,canComplete=false,completionFailure=false,imageId,voiceAvailabilityFailure=false,sourceImage}={}) {
  const {default:puppeteer}=await import('puppeteer-core')
  const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox',...(setupVoice?voiceBrowserArgs:[])]})
  try {
    const page=await browser.newPage();page.setDefaultTimeout(8000)
    await page.setViewport({width:1920,height:1080})
    await setupVoice?.(page)
    await setupDraft?.(page)
    await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','card-regression'))
    if(sourceImage && !sourceImage.body){
      const png=await page.evaluate(()=>{
        const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024
        const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,768,1024)
        return canvas.toDataURL('image/png').split(',')[1]
      })
      sourceImage={contentType:'image/png',body:Buffer.from(png,'base64')}
    }
    const wrongQuestionId=sourceImage?145:1
    const snapshot={wrongQuestionId,question:{subject:'数学',title:'如图，三角形 ABC 中求角。',userAnswer:'',options:[],...question},messages:[],...(learningMap?{learningMap}:{}),conversation:{sessionId:'test',revision:1,stage,drafts:{},collection:{status:'idle',through:0},messages:initialMessages || (conversationMap?[{id:'map-prompt',role:'user',stage:'guide',status:'complete',content:'查看讲解',requestId:'learning-map-1'},{id:'map-reply',role:'assistant',stage:'guide',status:'complete',content,replyTo:'map-prompt'}]:[{id:'question-message',role:'assistant',stage,status:'complete',content}])}}
    const requests=[]
    let diagramRequestCount=0, completionCalls=0, imageUploadCount=0, voiceAvailabilityRequests=0
    snapshot.conversation.canComplete=canComplete
    snapshot.conversation.practiceSubmissions=[]
    await page.setRequestInterception(true)
    page.on('request',async request=>{
      const path=new URL(request.url()).pathname
      if(!path.startsWith('/api/'))return request.continue()
      let data=[]
      if(path==='/api/student/voice-input/availability')data=voiceAvailabilityFailure && ++voiceAvailabilityRequests===1 ? {enabled:false,reason:'temporarily_unavailable'} : {enabled:!!setupVoice}
      else if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
      else if(sourceImage && /\/(source-image|thumbnail)$/.test(path))return request.respond({status:200,...sourceImage})
      else if(sourceImage && path==='/api/student/wrong-questions')data=[{ id:wrongQuestionId,questionId:wrongQuestionId,wrongCount:1,resolved:false,...snapshot.question }]
      else if(path.endsWith('/coaching')){
        if(failRead?.(requests.length))return request.abort('failed')
        data=snapshot
      }
      else if(path.endsWith('/action/stream')){
        const body=JSON.parse(request.postData());requests.push(body)
        if(streamFailure==='before'&&requests.length===1)return request.abort('failed')
        const existing=snapshot.conversation.messages.find(message=>message.requestId===body.requestId)
        const userId=existing?.id||'answer-message-'+requests.length,replyId='reply-message-'+requests.length
        if(!existing)snapshot.conversation.messages.push({id:userId,role:'user',stage:body.stage,status:'complete',content:body.message,requestId:body.requestId,imageId:body.imageId})
        snapshot.conversation.messages.push({id:replyId,role:'assistant',stage:body.stage,status:'complete',content:streamReply?.(body) || '作答已收到',replyTo:userId})
        snapshot.conversation.revision++
        if(streamFailure==='hanging'&&requests.length===1)return // Saved, but this HTTP response never arrives.
        if(streamFailure==='saved'&&requests.length===1)return request.abort('failed')
        if(streamFailure==='after'&&requests.length===1){
          snapshot.conversation.messages.at(-1).status='failed'
          return request.respond({status:200,contentType:'text/event-stream',body:'event: accepted\ndata: '+JSON.stringify({conversation:snapshot.conversation})+'\n\nevent: error\ndata: '+JSON.stringify({message:'连接中断，已经收到的内容已保留。'})+'\n\n'})
        }
        const submitted=body.message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)
        if(submitted){
          const answer=JSON.parse(submitted[1])
          const source=snapshot.conversation.messages.find(message=>message.id===answer.questionMessageId)
          assert.equal(body.stage,'practice')
          assert.equal(source?.role,'assistant')
          assert.equal(source?.stage,'practice')
          assert.equal(source?.status,'complete')
          const target=JSON.parse(source.content.match(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]/)[1])
          assert.equal(answer.questionId,target.id)
          assert.equal(answer.questionType,['short_answer','essay','open_ended','written_response','matching','irregular'].includes(target.type)?'open':target.type)
          if(!snapshot.conversation.practiceSubmissions.some(receipt=>receipt.requestId===body.requestId))snapshot.conversation.practiceSubmissions.push({...answer,requestId:body.requestId,verdict:'correct',quote:answer.answer,feedback:'作答已收到'})
          snapshot.conversation.canComplete=true
        }
        return request.respond({status:200,contentType:'text/event-stream',body:'event: done\ndata: '+JSON.stringify(snapshot)+'\n\n'})
      }
      else if(path.endsWith('/coaching/action')){
        const body=JSON.parse(request.postData())
        if(body.action==='conversation_complete'){
          requests.push(body);completionCalls++
          if(completionFailure&&completionCalls===1)return request.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'完成状态未保存，请重试。'})})
          if(!snapshot.conversation.canComplete)return request.respond({status:400,contentType:'application/json',body:JSON.stringify({message:'先完成并答对一道变式题'})})
          snapshot.conversation.completion={completedAt:'2026-10-13T00:00:00.000Z'}
        }
        if(body.action==='conversation_stage')snapshot.conversation.stage=body.targetStage
        snapshot.conversation.revision++
        data=snapshot
      }
      else if(path.endsWith('/coaching/map/diagram')){
        assert.equal(request.method(),'POST')
        diagramRequestCount++
        snapshot.learningMap={...snapshot.learningMap,diagram:backfillDiagram}
        snapshot.conversation.revision++
        data=snapshot
      }
      else if(path.endsWith('/coaching/image')){
        imageUploadCount++
        data={imageId: imageId || 1}
      }
      return request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    if(sourceImage){
      await page.goto(`${baseUrl}/student/wrong-book?book=list&status=pending`)
      await page.waitForSelector('.question-row',{visible:true})
      await page.click('.question-row')
      await page.waitForSelector('[data-testid="learn-question"]',{visible:true})
      await page.click('[data-testid="learn-question"]')
      await page.waitForFunction(id=>location.pathname===`/student/ai-teacher/wrong-question/${id}`,{},wrongQuestionId)
    }else await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/${wrongQuestionId}`,{waitUntil:'domcontentloaded'})
    await verify(page,requests,{diagramRequests:()=>diagramRequestCount,imageUploads:()=>imageUploadCount,submissions:()=>snapshot.conversation.practiceSubmissions})
  } catch (error) { await captureCoreFailure(browser, 'wrong-question-coach-entry').catch(() => {}); throw error } finally {await browser.close()}
}

test('错题原图关图后恢复焦点', { skip, timeout: 30_000 }, async () => {
  const fixturePath = process.env.WRONG_SOURCE_VIEWER_FIXTURE
  const evidenceDir = process.env.WRONG_SOURCE_VIEWER_EVIDENCE_DIR
  const sourceImage = fixturePath
    ? { contentType: 'image/jpeg', body: await readFile(fixturePath) }
    : {}
  const stem = '蓝色铅笔17支，红色铅笔比蓝色铅笔少8支，两种铅笔共有多少支？'
  const content = `[AI_COACH_QUESTION]${JSON.stringify({id:'chocolate-same-skill',type:'short_answer',stem})}[/AI_COACH_QUESTION]`
  const mobileSource = '.mobile-source-button'
  const openImage = '[aria-label="放大查看原图"]'
  const viewer = 'dialog[aria-label="查看错题原图"][open]'
  const image = `${viewer} img`
  const browserArea = `${viewer} [aria-label="原图浏览区域"]`
  const draftSelector = `${card} [aria-label="题卡答案"]`
  const exercise = `.message.assistant:has(${card})`
  let recording
  const showRecordingStep = async () => { if (recording) await new Promise(resolve => setTimeout(resolve, 700)) }
  if (evidenceDir) await mkdir(evidenceDir, { recursive: true, mode: 0o700 })
  await withConversation(content, async (page, requests) => {
    const sameUrl = page.url()
    const draft = '先用减法求红色铅笔的支数。'
    await page.waitForSelector(draftSelector, { visible: true })
    await page.type(draftSelector, draft)
    const sameExercise = await page.$eval(exercise, node => node.textContent)
    assert.match(sameExercise, /蓝色铅笔17支/)
    if (includeMobile) {
      await showRecordingStep()
      await page.tap(mobileSource)
      await page.waitForSelector(openImage, { visible: true })
      await page.tap(openImage)
      await page.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0, {}, image)
      const fit = await page.$eval(image, el => ({width:el.clientWidth,height:el.clientHeight,naturalWidth:el.naturalWidth}))
      assert.ok(fit.width >= 320 && fit.height > 180, `expected a readable initial portrait, got ${JSON.stringify(fit)}`)
      if(evidenceDir)await page.screenshot({path:join(evidenceDir,'mobile-fit.png')})
      await showRecordingStep()
      await page.tap(`${viewer} [aria-label="放大一级"]`)
      await page.waitForFunction((selector, width) => document.querySelector(selector).clientWidth > width, {}, image, fit.width)
      const enlarged = await page.$eval(image, el => el.clientWidth)
      if(evidenceDir)await page.screenshot({path:join(evidenceDir,'mobile-zoomed.png')})
      await showRecordingStep()
      await page.tap(`${viewer} [aria-label="缩小原图"]`)
      await page.waitForFunction((selector, width) => document.querySelector(selector).clientWidth === width, {}, image, fit.width)
      await page.tap(`${viewer} button::-p-text(原始尺寸)`)
      await page.waitForFunction(selector => document.querySelector(selector).clientWidth === document.querySelector(selector).naturalWidth, {}, image)
      const offsets = () => page.$eval(browserArea, el => ({x:el.scrollLeft,y:el.scrollTop}))
      const bounds = await page.$eval(browserArea, el => { const r = el.getBoundingClientRect(); return {x:r.left+r.width*0.75,y:r.top+r.height*0.65} })
      const beforeSwipe = await offsets()
      await page.touchscreen.touchStart(bounds.x,bounds.y)
      for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(bounds.x-18*i,bounds.y-18*i)
      await page.touchscreen.touchEnd()
      await page.waitForFunction((selector, before) => {const area=document.querySelector(selector);return area.scrollLeft>before.x+20 || area.scrollTop>before.y+20}, {}, browserArea, beforeSwipe)
      const afterSwipe = await offsets()
      await showRecordingStep()
      await page.tap(`${viewer} button::-p-text(关闭原图)`)
      await page.waitForFunction(selector => document.activeElement?.matches(selector), {}, mobileSource)
      assert.equal(await page.$(viewer),null)
      assert.equal(await page.$('.source-panel.mobile-open'),null)
      assert.equal(page.url(),sameUrl)
      assert.equal(await page.$eval(exercise, el => el.textContent),sameExercise)
      assert.equal(await page.$eval(draftSelector, el => el.value),draft)
      assert.deepEqual(requests,[])
      if(evidenceDir){
        await page.screenshot({path:join(evidenceDir,'mobile-back-to-practice.png')})
        await writeFile(join(evidenceDir,'mobile-checks.json'),JSON.stringify({fit,enlarged,beforeSwipe,afterSwipe,originalFixture:Boolean(fixturePath),sameExercise:true,sameUrl:true,draftPreserved:true,focusRestored:true},null,2)+'\n')
      }
      await showRecordingStep()
      await recording?.stop()
    }
    await page.setViewport({width:1440,height:900})
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForSelector(openImage,{visible:true})
    await page.click(openImage)
    await page.waitForSelector(`${viewer} [aria-label="放大一级"]`,{visible:true})
    await page.keyboard.press('Escape')
    await page.waitForFunction(selector => document.activeElement?.matches(selector), {}, openImage)
    assert.equal(await page.$(viewer),null)
  }, { question:{title:'这两种巧克力一共有多少块？（列综合算式解答）',hasSourceImage:true}, sourceImage,
    setupDraft:async page=>{
      if (!includeMobile) return page.setViewport({ width: 1440, height: 900 })
      await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
      if(evidenceDir && process.env.WRONG_SOURCE_VIEWER_RECORD === '1') {
        recording=await page.screencast({path:join(evidenceDir,'recording.webm'),ffmpegPath:process.env.FFMPEG_PATH||'ffmpeg'})
      }
    } })
})


test('错题辅导输入4001字时保留原草稿并阻止发送，缩到4000字后原样发送', { skip, timeout: 20_000 }, async () => {
  await withConversation('请说说你的思路', async (page, requests) => {
    await page.setViewport(includeMobile ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1440, height: 900 })
    const editor = 'textarea[aria-label="给教练的消息"]'
    const send = '.composer button[type="submit"]'
    const withinLimit = '甲'.repeat(4000)
    const rawDraft = withinLimit + '终'
    const evidence = process.env.WRONG_QUESTION_DRAFT_EVIDENCE
    await page.waitForSelector(editor, { visible: true })
    await page.focus(editor)
    await page.keyboard.sendCharacter(rawDraft)
    if (evidence) await page.screenshot({ path: evidence + '/before-refresh.png' })
    assert.equal(await page.$eval(editor, el => el.value.length), 4001, '输入框必须保留所有 4001 字')
    assert.equal(await page.$eval(editor, el => el.value), rawDraft)
    await page.waitForSelector('#wrong-draft-limit', { visible: true })
    assert.equal(await page.$eval(send, el => el.disabled), true)
    await page.keyboard.press('Enter')
    assert.equal(requests.length, 0)

    await page.reload()
    await page.waitForSelector('#wrong-draft-limit', { visible: true })
    assert.equal(await page.$eval(editor, el => el.value), rawDraft)
    assert.equal(await page.$eval(send, el => el.disabled), true)
    if (evidence) await page.screenshot({ path: evidence + '/after-refresh.png' })
    await page.$eval(editor, el => { el.focus(); el.setSelectionRange(4000, 4001) })
    await page.keyboard.press('Backspace')
    await page.waitForSelector(send + ':not(:disabled)', { visible: true })
    await page.click(send)
    await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('作答已收到'))
    assert.equal(requests.length, 1)
    assert.equal(requests[0].message, withinLimit)
  })
})

test('错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复', { skip, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    await withConversation('请说说你的思路', async (page, requests) => {
      const selector = 'textarea[aria-label="给教练的消息"]'
      await page.waitForFunction(() => document.querySelector('textarea[aria-label="给教练的消息"]')?.placeholder.includes('按住空格'))
      await page.$eval(selector, el => { el.value = '甲'.repeat(3995); el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); el.setSelectionRange(3995, 3995) })
      await page.keyboard.down('Space')
      await page.waitForFunction(() => document.querySelector('.voice-recording-feedback[role="status"]')?.textContent.includes('松开空格'))
      await page.keyboard.up('Space')
      await page.waitForFunction(selector => document.querySelector(selector)?.value.length === 4015 && !document.querySelector(selector)?.readOnly, {}, selector)
      assert.equal(received.length, 1)
      assert.equal(await page.$eval(selector, el => el.value), '甲'.repeat(3995) + '乙'.repeat(20))
      assert.equal(await page.$eval('.composer button[type="submit"]', el => el.disabled), true)
      await page.waitForSelector('#wrong-draft-limit', { visible: true })
      assert.match(await page.$eval('#wrong-draft-limit', el => el.textContent), /4000.*缩短/)
      await page.click('.composer button[type="submit"]')
      await page.focus(selector)
      await page.keyboard.press('Enter')
      assert.equal(requests.length, 0)
      assert.equal(await page.$eval(selector, el => el.value.length), 4015)
      await page.$eval(selector, el => { el.setSelectionRange(4000, 4015); el.focus() })
      await page.keyboard.press('Backspace')
      await page.waitForFunction(() => !document.querySelector('.composer button[type="submit"]').disabled)
      assert.equal(await page.$eval(selector, el => el.value.length), 4000)
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('作答已收到'))
      assert.equal(requests.length, 1)
      assert.equal(requests[0].message, '甲'.repeat(3995) + '乙'.repeat(5))
    }, { setupVoice })
  }, { text: '乙'.repeat(20) })
})

for (const width of [1024, 1440]) test(`错题辅导无语音提示保留草稿并可重录 ${width}`, { skip, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    await withConversation('可以继续提问。', async (page, requests) => {
      await page.setViewport({ width, height: 900 })
      await verifyNoSpeechRecovery(page, 'textarea[aria-label="给教练的消息"]', received, () => requests.length, '.composer button[type="submit"]')
    }, { setupVoice })
  }, { noSpeechOnce: true })
})

test('错题教练按住空格录音，松开经真实 multipart 上传回填草稿', { skip, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    await withConversation('请说说你的思路', async (page, requests) => {
      await page.waitForFunction(() => document.querySelector('textarea[aria-label="给教练的消息"]')?.placeholder.includes('按住空格'))
      const hold = await verifyHoldSpace(page, 'textarea[aria-label="给教练的消息"]', received, 'wrong_question', '1')
      assert.equal(requests.length, 0, 'voice draft is never sent automatically')
      await page.click('.composer button[type="submit"]')
      await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('作答已收到'))
      await page.waitForFunction(() => !document.querySelector('.thinking'))
      await page.focus('textarea[aria-label="给教练的消息"]')
      await hold('音频已接收')
    }, { setupVoice })
  })
})

test('错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送', { skip, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    await withConversation('可以继续提问。', async (page, requests) => {
      const selector = 'textarea[aria-label="给教练的消息"]'
      await page.waitForSelector('.voice-availability button')
      await page.type(selector, '保留的草稿')
      assert.equal(await page.$eval('.input-row button[type="submit"]', e => e.disabled), false)
      for (const width of [1440]) {
        await page.setViewport({ width, height: 900 })
        assert.equal(await page.$eval('.voice-availability button', e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }), true)
      }
      await page.click('.voice-availability button')
      await page.waitForFunction(() => !document.querySelector('.voice-availability'))
      assert.equal(await page.$eval(selector, e => e.value), '保留的草稿')
      await page.$eval(selector, e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })) })
      await page.waitForFunction(s => document.querySelector(s)?.placeholder.includes('按住空格'), {}, selector)
      await page.type(selector, '保留的草稿')
      await page.keyboard.down('Space')
      await page.waitForSelector('.voice-recording-feedback')
      await page.keyboard.up('Space')
      await page.waitForFunction(s => document.querySelector(s)?.value === '保留的草稿恢复语音' && !document.querySelector(s)?.readOnly, {}, selector)
      assert.equal(received.length, 1)
      assert.equal(requests.length, 0, '恢复后的语音仍只回填，不自动发送')
      await page.click('.input-row button[type="submit"]')
      await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('作答已收到'))
      assert.equal(requests.length, 1)
      assert.equal(requests[0].message, '保留的草稿恢复语音')
    }, { setupVoice, voiceAvailabilityFailure: true })
  }, { text: '恢复语音' })
})




for(const failure of ['before','after'])for(const draft of ['', '还没发出的解题想法'])test(`题卡提交${failure==='before'?'接收前断网':'接收后中断'}保留答案与${draft?'原文字草稿':'空输入框'}，刷新可重试`,{skip,timeout:25000},async()=>{
 const selector='textarea[aria-label="给教练的消息"]'
 await withConversation(entryQuestion('retry-question','请选择正确的结果'),async(page,requests,{submissions})=>{
  await page.waitForSelector(card)
  if(draft)await page.type(selector,draft)
  await page.click(`${card} input[value=A]`)
  await page.click(`${card} button.primary`)
  await page.waitForSelector('.error-bar')
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(await page.$eval(selector,e=>e.value),draft,'internal card protocol never becomes a text draft')
  assert.equal(await page.$eval(`${card} input[value=A]`,e=>e.checked),true)
  if(failure==='before')assert.doesNotMatch(await page.$eval('.error-bar',e=>e.textContent),/Failed to fetch|NetworkError/)
  await page.reload();await page.waitForSelector(card)
  assert.equal(await page.$eval(selector,e=>e.value),draft,'reload preserves only the student text draft')
  assert.equal(await page.$eval(`${card} input[value=A]`,e=>e.checked),true)
  assert.equal(submissions().length,0,'accepted or failed replies do not confirm an answer without a durable receipt')
  assert.doesNotMatch(await page.$eval(card,element=>element.textContent),/已作答|本次作答已通过/)
  if(failure==='after')await page.click('.incomplete button')
  else await page.click(`${card} button.primary`)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  await page.waitForFunction(selector=>document.querySelector(selector)?.disabled,{},`${card} button.primary`)
  assert.equal(requests.length,2)
  assert.equal(requests[0].requestId,requests[1].requestId,'retry retains the original idempotent request id')
  assert.equal(requests[0].message,requests[1].message,'retry keeps the exact selected answer')
  assert.equal(await page.$$eval('.messages .message.user',els=>els.length),1,'only one saved answer')
  assert.equal(submissions().length,1,'successful retry writes one receipt for the original request')
  assert.doesNotMatch(await page.$eval(selector,e=>e.value),/AI_COACH_ANSWER|questionMessageId/)
 },{streamFailure:failure})
})

test('待恢复图片阻止题卡提交，刷新后仅明确放弃才可继续作答',{skip,timeout:25000},async()=>{
 const draftKey='wrong-question-draft:pending-image-card:1'
 await withConversation(entryQuestion('pending-image-card','请选择正确的结果'),async(page,requests,{imageUploads})=>{
  await page.waitForSelector(card)
  await page.click(`${card} input[value=A]`)
  assert.equal(await page.$eval(`${card} button.primary`,button=>button.disabled),true,'图片仍待恢复时不能以题卡绕过附件')
  await page.reload();await page.waitForSelector(card)
  assert.equal(await page.$eval(`${card} button.primary`,button=>button.disabled),true,'刷新后仍保留附件保护')
  assert.equal(requests.length,0)
  await page.click('[data-testid="discard-unrestorable-image"]')
  await page.click(`${card} input[value=A]`)
  await page.waitForFunction(selector=>!document.querySelector(selector)?.disabled,{},`${card} button.primary`)
  await page.click(`${card} button.primary`)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  assert.equal(requests.length,1)
  assert.equal(imageUploads(),0,'明确放弃后题卡不上传或清除其他聊天附件')
 },{setupDraft:page=>page.evaluateOnNewDocument(draftKey=>{
  if(sessionStorage.getItem('pending-image-card-seeded'))return
  sessionStorage.setItem('pending-image-card-seeded','1')
  sessionStorage.setItem('wrong-question-draft-session','pending-image-card')
  sessionStorage.setItem(draftKey,JSON.stringify({practice:'图片说明仍待恢复'}))
  sessionStorage.setItem(draftKey+':pending',JSON.stringify({requestId:'pending-image-request',stage:'practice',message:'图片说明仍待恢复',imagePending:true}))
 },draftKey)})
})

test('错题辅导六处新增语义控件复用正式ElButton并保持双端主题键盘契约',{skip,timeout:25000},async()=>{
 const inspect=async(page,selector)=>{
  const state=await page.$eval(selector,node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node),color=document.createElement('span').style;color.color=s.getPropertyValue(node.disabled?'--color-text-secondary':'--color-secondary-dark').trim();return{element:node.tagName,formal:node.classList.contains('el-button'),type:node.type,height:r.height,width:r.width,color:s.color,expectedColor:color.color,bg:s.backgroundColor,outline:s.outlineStyle,disabled:node.disabled,visible:r.width>0&&r.height>0}})
  assert.equal(state.element,'BUTTON');assert.equal(state.formal,true,`${selector} 必须复用正式ElButton`);assert.equal(state.type,'button','工具动作不可隐式提交聊天form')
  if(state.visible){assert.ok(state.height>=44&&state.width>=44,`${selector} 至少44px: ${JSON.stringify(state)}`);assert.equal(state.color,state.expectedColor,'控件文字消费当前主题');await page.keyboard.press('Tab');await page.focus(selector);if(!state.disabled)assert.notEqual(await page.$eval(selector,node=>getComputedStyle(node).outlineStyle),'none')}
 }
 const open='[AI_COACH_QUESTION]'+JSON.stringify({id:'open-controls',type:'short_answer',stem:'请说明你的过程'})+'[/AI_COACH_QUESTION]'
 await withConversation(open,async(page,requests)=>{
  await page.waitForSelector('[data-testid="discard-unrestorable-image"]')
  for(const theme of ['garden','smart-blue']){
   await page.evaluate(theme=>localStorage.setItem('xy-student-style-theme',theme),theme);await page.reload();await page.waitForSelector('[data-testid="discard-unrestorable-image"]')
   for(const width of [1024,1440]){
   await page.setViewport({width,height:900})
   await inspect(page,'[data-testid="discard-unrestorable-image"]');await inspect(page,'.question-card .learning-action-button');await inspect(page,'.stage-continue button');await inspect(page,'.mobile-stage-continue button')
   assert.equal(await page.$eval('.question-card .learning-action-button',node=>node.disabled),true,'缺失附件仍阻止开放作答')
   }
  }
  await page.click('[data-testid="discard-unrestorable-image"]');assert.deepEqual(requests,[],'放弃附件不顺带提交文字')
  await page.evaluate(()=>{const input=document.querySelector('.composer input[type=file]'),transfer=new DataTransfer();transfer.items.add(new File(['invalid image'],'invalid.png',{type:'image/png'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})
  await page.waitForFunction(()=>[...document.querySelectorAll('.image-draft button')].some(node=>node.textContent==='重试优化'))
  const retry='.image-draft button:last-child';await inspect(page,retry);await page.click(retry);await page.waitForFunction(()=>[...document.querySelectorAll('.image-draft button')].some(node=>node.textContent==='重试优化'));assert.deepEqual(requests,[],'重试优化不顺带提交文字')
 },{canComplete:true,setupDraft:page=>page.evaluateOnNewDocument(()=>{if(sessionStorage.getItem('controls-seeded'))return;sessionStorage.setItem('controls-seeded','1');sessionStorage.setItem('wrong-question-draft-session','controls');sessionStorage.setItem('wrong-question-draft:controls:1',JSON.stringify({practice:'保留图片说明'}));sessionStorage.setItem('wrong-question-draft:controls:1:pending',JSON.stringify({requestId:'controls-image',stage:'practice',message:'保留图片说明',imagePending:true}))})})
 await withConversation('[AI_COACH_QUESTION]{broken}[/AI_COACH_QUESTION]',async(page,requests)=>{await page.waitForSelector('.question-card[role=status] button');await inspect(page,'.question-card[role=status] button');await page.click('.question-card[role=status] button');await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'));assert.equal(requests.length,1);assert.equal(requests[0].message,'请围绕同一知识目标换一道练习。')})
})

for(const type of ['multiple_choice','true_false','fill_blank'])for(const draft of ['', '聊天草稿不能被题卡答案替换'])test(`复合题卡 ${type} 接收前断网保留${draft?'非空':'空'}聊天草稿和理由，刷新同请求重试`,{skip,timeout:25000},async()=>{
 const selector='textarea[aria-label="给教练的消息"]',reason='这是我自己填写的完整理由。'
 const question={id:'compound-retry',type,stem:'请完成这道合成练习并说明理由',requireReason:true,...(type==='fill_blank'?{blanks:[{id:'subject',label:'第1空'},{id:'verb',label:'第2空'}]}:type==='multiple_choice'?{options:[{label:'A',text:'第一项'},{label:'B',text:'第二项'},{label:'C',text:'第三项'}]}:{})}
 await withConversation('[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]',async(page,requests,{submissions})=>{
  await page.waitForSelector(card)
  if(draft)await page.type(selector,draft)
  if(type==='fill_blank'){await page.type(`${card} [aria-label="题卡第1空"]`,'we');await page.type(`${card} [aria-label="题卡第2空"]`,'are')}
  else if(type==='multiple_choice'){await page.click(`${card} input[value=A]`);await page.click(`${card} input[value=C]`)}
  else await page.click(`${card} input[value="正确"]`)
  await page.type(`${card} [aria-label="题卡理由"]`,reason)
  const expected=type==='fill_blank'?{answers:[{id:'subject',value:'we'},{id:'verb',value:'are'}],reason}:{answers:[{id:'answer',value:type==='multiple_choice'?'A,C':'正确'}],reason}
  const assertInputs=async()=>{
   assert.equal(await page.$eval(selector,node=>node.value),draft,'聊天草稿（包括真正空字符串）不能被题卡显示文案或编码污染')
   assert.equal(await page.$eval(`${card} [aria-label="题卡理由"]`,node=>node.value),reason)
   if(type==='fill_blank'){assert.equal(await page.$eval(`${card} [aria-label="题卡第1空"]`,node=>node.value),'we');assert.equal(await page.$eval(`${card} [aria-label="题卡第2空"]`,node=>node.value),'are')}
   else for(const value of type==='multiple_choice'?['A','C']:['正确'])assert.equal(await page.$eval(`${card} input[value="${value}"]`,node=>node.checked),true)
  }
  await page.click(`${card} button.primary`);await page.waitForSelector('.error-bar');await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(requests.length,1);const original=requests[0]
  assert.deepEqual(JSON.parse(JSON.parse(original.message.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1]).answer),expected)
  await assertInputs();assert.equal(submissions().length,0)
  await page.reload();await page.waitForSelector(card);await assertInputs()
  assert.doesNotMatch(await page.$eval(card,node=>node.textContent),/已作答|本次作答已通过/)
  await page.click(`${card} button.primary`);await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  await page.waitForFunction(selector=>document.querySelector(selector)?.disabled,{},`${card} button.primary`)
  assert.equal(requests.length,2);assert.equal(requests[1].requestId,original.requestId);assert.equal(requests[1].message,original.message)
  assert.equal(submissions().length,1);assert.equal(await page.$$eval('.messages .message.user',nodes=>nodes.length),1)
  await assertInputs();await page.reload();await page.waitForSelector(card);await assertInputs()
 },{streamFailure:'before'})
})

test('错题题卡提交不上传或清除聊天待发送图片',{skip,timeout:25000},async()=>{
 const selector='textarea[aria-label="给教练的消息"]'
 const question={id:'card-keeps-chat-image',type:'fill_blank',stem:'填写两空并说明理由',requireReason:true,blanks:[{id:'subject',label:'第1空'},{id:'verb',label:'第2空'}]}
 await withConversation('[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]',async(page,requests,{imageUploads})=>{
  await page.waitForSelector(card)
  await page.type(selector,'这是独立的聊天草稿')
  await page.evaluate(()=>{
   const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
   const transfer=new DataTransfer();transfer.items.add(new File([bytes],'chat-draft.png',{type:'image/png'}))
   const input=document.querySelector('.composer input[type=file]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
  })
  await page.waitForSelector('.image-draft img')
  await page.type(`${card} [aria-label="题卡第1空"]`,'we')
  await page.type(`${card} [aria-label="题卡第2空"]`,'are')
  await page.type(`${card} [aria-label="题卡理由"]`,'两个主语使用复数形式')
  await page.click(`${card} button.primary`)
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  assert.equal(requests.length,1)
  assert.equal(requests[0].imageId,undefined,'题卡答案不会占用聊天图片附件')
  assert.equal(imageUploads(),0,'题卡答案不触发聊天图片上传')
  assert.equal(await page.$eval(selector,node=>node.value),'这是独立的聊天草稿')
  assert.ok(await page.$('.image-draft img'),'题卡提交后聊天图片仍可由学生另行发送')
 },{imageId:88})
})

for(const type of ['multiple_choice','true_false','fill_blank'])test(`复合题卡 ${type} 已有pending刷新不反填聊天草稿`,{skip,timeout:20000},async()=>{
 const reason='保留已有理由',question={id:'pending-compound',type,stem:'已保存的合成题卡',requireReason:true,...(type==='fill_blank'?{blanks:[{id:'subject'},{id:'verb'}]}:type==='multiple_choice'?{options:[{label:'A',text:'第一项'},{label:'B',text:'第二项'},{label:'C',text:'第三项'}]}:{})}
 const answer=JSON.stringify({answers:type==='fill_blank'?[{id:'subject',value:'we'},{id:'verb',value:'are'}]:[{id:'answer',value:type==='multiple_choice'?'A,C':'正确'}],reason})
 const visible=type==='fill_blank'?'我的答案：第1空：we；第2空：are\n理由：'+reason:'我的选择：'+(type==='multiple_choice'?'A,C':'正确')+'\n理由：'+reason
 const protocol=visible+'\n\n[AI_COACH_ANSWER]'+JSON.stringify({questionId:question.id,questionType:type,answer,questionMessageId:'question-message'})+'[/AI_COACH_ANSWER]'
 await withConversation('[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]',async(page,requests,{submissions})=>{
  await page.waitForSelector(card);assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',node=>node.value),'','仅pending中卡作答不能被当作聊天草稿')
  assert.equal(await page.$eval(`${card} [aria-label="题卡理由"]`,node=>node.value),reason)
  await page.reload();await page.waitForSelector(card);assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',node=>node.value),'')
  await page.click(`${card} button.primary`);await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  assert.equal(requests.length,1);assert.equal(requests[0].requestId,'pending-original');assert.equal(submissions().length,1)
 },{setupDraft:page=>page.evaluateOnNewDocument(({protocol,answer})=>{if(sessionStorage.getItem('compound-seeded'))return;sessionStorage.setItem('compound-seeded','1');sessionStorage.setItem('wrong-question-draft-session','compound-session');sessionStorage.setItem('wrong-question-draft:compound-session:1',JSON.stringify({practice:''}));sessionStorage.setItem('wrong-question-draft:compound-session:1:cards',JSON.stringify({'question-message':answer}));sessionStorage.setItem('wrong-question-draft:compound-session:1:pending',JSON.stringify({requestId:'pending-original',message:protocol,stage:'practice'}))},{protocol,answer})})
})

test('题卡接收后中断重试不改变原请求的聊天图片语义',{skip,timeout:25000},async()=>{
 const question={id:'card-retry-keeps-image-separate',type:'single_choice',stem:'选择正确结果',options:['4','9','16','25'].map((text,index)=>({label:'ABCD'[index],text}))}
 await withConversation('[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]',async(page,requests,{imageUploads,submissions})=>{
  await page.waitForSelector(card)
  await page.evaluate(()=>{
   const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
   const transfer=new DataTransfer();transfer.items.add(new File([bytes],'chat-draft.png',{type:'image/png'}))
   const input=document.querySelector('.composer input[type=file]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
  })
  await page.waitForSelector('.image-draft img')
  await page.click(`${card} input[value=A]`);await page.click(`${card} button.primary`)
  await page.waitForSelector('.error-bar');await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(requests.length,1);assert.equal(requests[0].imageId,undefined);assert.equal(imageUploads(),0)
  await page.click('.incomplete button');await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('作答已收到'))
  assert.equal(requests.length,2);assert.equal(requests[1].requestId,requests[0].requestId)
  assert.equal(requests[1].imageId,undefined,'重试不能把独立聊天图片附加到原题卡请求')
  assert.equal(imageUploads(),0);assert.equal(submissions().length,1);assert.ok(await page.$('.image-draft img'),'聊天图片仍独立保留')
 },{streamFailure:'after'})
})

test('旧版本遗留的内部题卡草稿不会在刷新或切换步骤时泄露',{skip,timeout:20000},async()=>{
 const protocol='我的选择：A\n\n[AI_COACH_ANSWER]'+JSON.stringify({questionId:'retry-question',questionType:'single_choice',answer:'A',questionMessageId:'question-message'})+'[/AI_COACH_ANSWER]'
 await withConversation(entryQuestion('retry-question','保留已有题目'),async page=>{
  await page.waitForSelector(card)
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',e=>e.value),'')
  assert.equal(await page.$eval(`${card} input[value=A]`,e=>e.checked),true)
  await page.reload();await page.waitForSelector(card)
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',e=>e.value),'')
  await page.click('.phase-steps button:nth-child(2)')
  await page.waitForFunction(()=>document.querySelector('.phase-steps button[aria-current=step]')?.textContent.includes('费曼'))
  await page.click('.phase-steps button:nth-child(3)')
  await page.waitForSelector(card)
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',e=>e.value),'')
 },{setupDraft:page=>page.evaluateOnNewDocument(protocol=>{
  if(sessionStorage.getItem('legacy-seeded'))return
  sessionStorage.setItem('legacy-seeded','1');sessionStorage.setItem('wrong-question-draft-session','legacy-session')
  sessionStorage.setItem('wrong-question-draft:legacy-session:1',JSON.stringify({practice:protocol}))
  sessionStorage.setItem('wrong-question-draft:legacy-session:1:cards',JSON.stringify({'question-message':'A'}))
  sessionStorage.setItem('wrong-question-draft:legacy-session:1:pending',JSON.stringify({requestId:'card-question-message',message:protocol,stage:'practice'}))
 },protocol)})
})


test('快捷提示断网时保留原有文字重试方式',{skip,timeout:20000},async()=>{
 await withConversation(entryQuestion('prompt-retry','请选择结果'),async page=>{
  await page.waitForSelector(card)
  await page.$$eval('.quick-actions button',buttons=>buttons.find(button=>button.textContent==='给点提示').click())
  await page.waitForSelector('.error-bar')
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',e=>e.value),'给点提示','ordinary quick text remains recoverable')
 },{streamFailure:'before'})
})

async function withPhotoVoice(setupVoice, verify, capabilities=false, options={}) {
  const {default:puppeteer}=await import('puppeteer-core')
  const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox',...voiceBrowserArgs]})
  try {
    const page=await browser.newPage();page.setDefaultTimeout(8000)
    await page.setViewport({width:1440,height:900});await setupVoice(page)
    await page.evaluateOnNewDocument(direct=>localStorage.setItem('xy-token',direct
      ? 'header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature' : 'photo-voice-test'),options.direct)
    const snapshot={sessionId:'11111111-1111-4111-8111-111111111111',wrongQuestionId:1,version:1,phase:'guide',viewPhase:'guide',question:{title:'计算 2 + 3',hasSourceImage:false},messages:[]}
    if(options.practice){snapshot.viewPhase='practice';snapshot.canComplete=options.canComplete===true}
    if(options.openPractice)snapshot.dialoguePractice={status:'active',rounds:[{id:'practice-1398',prompt:'计算 3 + 2',responseMode:'open',options:[],multiple:false,closed:false,responses:[]}]}
    if(capabilities){snapshot.learningMap={content:'She goes to school.'};snapshot.messages=[{role:'assistant',content:'She goes to school.'}]}
    if(options.historical)snapshot.historicalVersion=true
    const actions=[];let gatewayAvailable=!['recover','disabled'].includes(capabilities),completeCalls=0,availabilityRequests=0
    const sourceImage=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32
      const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,32,32)
      return canvas.toDataURL('image/png').split(',')[1]
    }),'base64')
    await page.setRequestInterception(true)
    page.on('request',request=>{
      const path=new URL(request.url()).pathname
      if(!path.startsWith('/api/'))return void request.continue()
      let data=[]
      if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
      else if(path==='/api/student/voice-input/availability'){
        availabilityRequests++
        if(capabilities==='loading')return
        data=gatewayAvailable?{enabled:true}:{enabled:false,reason:capabilities==='disabled'?'not_configured':'temporarily_unavailable'}
      }
      else if(options.busy&&path.endsWith('/map/stream'))return
      else if(path.endsWith('/source-image'))return void request.respond({status:200,contentType:'image/png',body:sourceImage})
      else if(path.endsWith('/read-aloud-blocks'))data={contentVersion:'saved-content-hash',blocks:[{id:'english-0',text:'She goes to school.',displayText:'She goes to school.'}]}
      else if(path.endsWith('/coaching'))data=snapshot
      else if(path.endsWith('/action')||path.endsWith('/action/stream')){
        const body=JSON.parse(request.postData());actions.push(body)
        if(body.action==='complete'){
          completeCalls++
          if(options.completionFailure&&completeCalls===1)return void request.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'完成状态未保存，请重试。'})})
          if(!snapshot.canComplete)return void request.respond({status:400,contentType:'application/json',body:JSON.stringify({message:'先完成并答对一道变式题'})})
          snapshot.completion={completedAt:'2026-10-13T00:00:00.000Z'}
        }
        if(body.action==='navigate')snapshot.viewPhase=body.viewPhase
        if(body.action==='dialogue_answer'&&options.openPractice){
          const round=snapshot.dialoguePractice.rounds[0]
          round.responses.push({answer:body.message,requestId:body.requestId,verdict:'correct',feedback:'答案已核对'})
          round.closed=true
          snapshot.canComplete=true
        }
        if(body.action==='chat'||body.action==='dialogue_chat')snapshot.messages.push({role:'user',content:body.message,requestId:body.requestId})
        snapshot.version++
        if(path.endsWith('/stream'))return void request.respond({status:200,contentType:'text/event-stream',body:'event: done\ndata: '+JSON.stringify(snapshot)+'\n\n'})
        data=snapshot
      }
      void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(options.direct ? `${baseUrl}/student/photo-study/sessions/${snapshot.sessionId}?returnTo=/student/photo-study` : `${baseUrl}/student/ai-teacher/wrong-question/1`)
    await page.waitForSelector('.photo-session-coach textarea')
    await verify(page,actions,()=>{gatewayAvailable=true},()=>availabilityRequests)
  } finally {await browser.close()}
}

test('拍题完成本题仅在服务端确认后返回错题本，失败重试复用请求', {skip,timeout:25000},async()=>{
 await withPhotoVoice(async()=>{},async(page,actions)=>{
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','header.'+btoa(JSON.stringify({sub:41,activeRole:'student'}))+'.synthetic-signature'))
  await page.reload()
  await page.waitForSelector('.learning-controls .stage-next')
  await page.click('.learning-controls .stage-next')
  await page.waitForFunction(()=>document.querySelector('.learning-panel > .error')?.textContent.includes('完成状态未保存'))
  assert.match(page.url(),/wrong-question\/1/)
  await page.reload();await page.waitForSelector('.learning-panel > .error')
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('question-learning-intent-owner')).actor),'41:student','刷新重试仍是同一合成学生')
  await page.$$eval('.learning-panel > .error button',buttons=>buttons.find(button=>button.textContent==='重试原请求').click())
  await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
  const completed=actions.filter(body=>body.action==='complete')
  assert.equal(completed.length,2)
  assert.equal(completed[1].requestId,completed[0].requestId)
  assert.equal(completed[1].version,completed[0].version)
 },false,{practice:true,canComplete:true,completionFailure:true})
})

// #1066: the composer itself is the only voice entrance. Keep this negative
// assertion across both adapters so a layout refactor cannot re-add a mic button.
async function assertSingleVoiceEntry(page) {
 await page.waitForSelector('.input-row textarea[aria-label="给教练的消息"]')
 assert.equal(await page.$$eval('.input-row textarea[aria-label="给教练的消息"]',nodes=>nodes.length),1)
 assert.equal(await page.$$eval('.input-row button',nodes=>nodes.filter(node=>
  /按住.*说话|语音|录音/.test((node.getAttribute('aria-label')||'')+' '+node.textContent)
  || node.classList.contains('voice-input-button')).length),0,'不得重新添加独立语音按钮，语音只通过输入框进入')
}

test('防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮',{skip,timeout:25000},async()=>{
 const verify=async page=>{
  for(const width of [1024,1440]){
   await page.setViewport({width,height:900})
   await assertSingleVoiceEntry(page)
  }
 }
 await withConversation('可以继续提问。',verify,{stage:'guide'})
 await withPhotoVoice(async()=>{},verify,true)
})

for (const width of [1024, 1440]) test(`拍题辅导无语音提示保留草稿并可重录 ${width}`, { skip, timeout: 20_000 }, async () => {
  await withVoiceReceiver(async ({ setupVoice, received }) => {
    await withPhotoVoice(setupVoice, async (page, actions) => {
      await page.setViewport({ width, height: 900 })
      await verifyNoSpeechRecovery(page, 'textarea[aria-label="给教练的消息"]', received, () => actions.length, '.input-row .primary')
    })
  }, { noSpeechOnce: true })
})

test('拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送',{skip,timeout:25000},async()=>{
  await withVoiceReceiver(async({setupVoice,received})=>{
    await withPhotoVoice(setupVoice,async(page,actions)=>{
      const input='textarea[aria-label="给教练的消息"]'
      assert.equal(await page.$eval(input,e=>e.value),'')
      assert.equal(await page.$eval(input,e=>e.placeholder),'输入想法，按住空格说话')
      await page.focus(input);await page.keyboard.press('Space')
      assert.equal(await page.$eval(input,e=>e.value),' ','短按空格正常输入空格')
      await new Promise(resolve=>setTimeout(resolve,400))
      assert.equal(await page.$('.voice-recording-feedback'),null,'短按释放后超过录音阈值仍不录音')
      assert.equal(received.length,0,'短按空格不上传音频')
      assert.equal(await page.$eval(input,e=>e.readOnly),false)
      await page.$eval(input,e=>{e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));e.setSelectionRange(0,0)})
      await verifyHoldSpace(page,input,received,'photo_session','11111111-1111-4111-8111-111111111111')
      assert.equal(actions.length,0,'转写不能自动提交学习请求')
      const draft=await page.$eval('textarea',e=>e.value)
      await page.click('.input-row .primary')
      await page.waitForFunction(()=>document.querySelector('textarea')?.value==='')
      assert.equal(actions.length,1);assert.equal(actions[0].message,draft.trim());assert.equal(actions[0].action,'chat')
    })
  })
})

test('拍题输入框在双主题电脑端可录音回填且不自动发送',{skip,timeout:30000},async()=>{
 await withVoiceReceiver(async({setupVoice,received})=>{
  await withPhotoVoice(setupVoice,async(page,actions)=>{
   const client=await page.createCDPSession(),input='textarea[aria-label="给教练的消息"]'
   const viewports=[{width:1024,height:768},{width:1440,height:900}]
   const themes=[]
   for(const theme of ['garden','smart-blue']){
    if(theme==='smart-blue'){
     await page.evaluate(()=>localStorage.setItem('xy-student-style-theme','smart-blue'))
     await page.reload()
    }
    for(const viewport of viewports){
     const mobile=viewport.width<900
     await page.setViewport({...viewport,isMobile:mobile,hasTouch:mobile})
     await page.waitForSelector(input+':not([readonly])')
     await page.$eval(input,node=>{node.value='';node.dispatchEvent(new Event('input',{bubbles:true}))})
     await page.waitForFunction(selector=>document.querySelector(selector)?.placeholder.includes('按住'),{},input)
     await assertSingleVoiceEntry(page)
     const composer=await page.evaluate(()=>{
      const inspect=selector=>{
       const node=document.querySelector(selector),r=node.getBoundingClientRect(),style=getComputedStyle(node)
       return{x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height,
        inViewport:r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,
        visible:style.display!=='none'&&style.visibility==='visible',unobscured:node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
        color:style.color,border:style.borderTopColor,theme:node.closest('[data-student-style]')?.getAttribute('data-student-style')}
      }
      return{input:inspect('.input-row textarea'),upload:inspect('.input-row .desktop-upload'),send:inspect('.input-row button[type=submit]')}
     })
     const context=`${theme} ${viewport.width}×${viewport.height}`
     for(const [name,entry] of Object.entries(composer))assert.ok(entry.visible&&entry.unobscured&&entry.inViewport&&entry.width>=44&&entry.height>=44,`${context}：${name} 完整可操作 ${JSON.stringify(entry)}`)
     assert.equal(composer.input.theme,theme)
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${context}：无横向溢出`)
     if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:composer.input.x,y:composer.input.y}]})
     else{await page.focus(input);await page.keyboard.down('Space')}
     await page.waitForSelector('.voice-recording-feedback')
     if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
     else await page.keyboard.up('Space')
     await page.waitForFunction(selector=>document.querySelector(selector)?.value==='音频已接收',{},input)
     if(viewport.width===1440)themes.push({color:composer.input.color,border:composer.input.border})
     await page.screenshot({path:`/private/tmp/photo-voice-input-${theme}-${viewport.width}x${viewport.height}.png`})
    }
   }
   assert.notDeepEqual(themes[0],themes[1],'输入框实际消费当前主题')
   assert.equal(received.length,2 * viewports.length);assert.equal(actions.length,0,'双主题电脑端识别只回填草稿')
   assert.ok(received.every(item=>item.surface==='photo_session'&&item.contextId==='11111111-1111-4111-8111-111111111111'&&item.size>0))
   await client.detach()
  },true)
 })
})

test('拍题空格录音结束后转写期间失焦仍保留回填',{skip,timeout:15000},async()=>{
 await withVoiceReceiver(async({setupVoice,received})=>{
  let releaseTranscript
  const transcriptGate=new Promise(resolve=>{releaseTranscript=resolve})
  await withPhotoVoice(async page=>{
   await setupVoice(page)
   const responseGate=await page.createCDPSession()
   await responseGate.send('Fetch.enable',{patterns:[{urlPattern:'http://127.0.0.1:*/voice',requestStage:'Response'}]})
   responseGate.on('Fetch.requestPaused',async event=>{
    if(event.request.method==='POST')await transcriptGate
    await responseGate.send('Fetch.continueRequest',{requestId:event.requestId}).catch(error=>{
     if(!error.message.includes('Invalid InterceptionId'))throw error
    })
   })
  },async(page,actions)=>{
   const input='textarea[aria-label="给教练的消息"]'
   await page.type(input,'我的想法');await page.keyboard.down('Space')
   await page.waitForSelector('.voice-recording-feedback');await page.keyboard.up('Space')
   await page.waitForFunction(()=>document.querySelector('textarea')?.placeholder==='正在识别语音…')
   await page.focus('.phase-steps button:first-child');releaseTranscript()
   await page.waitForFunction(selector=>document.querySelector(selector)?.value==='我的想法音频已接收',{},input)
   assert.equal(received.length,1);assert.equal(actions.length,0,'转写期间失焦不发送也不丢失已完成录音')
  },true)
 })
})



test('拍题输入框语音在加载、不可用、忙和历史状态不误录音',{skip,timeout:25000},async()=>{
 for(const [capabilities,options] of [['loading',{}],['disabled',{}],['recover',{}],[false,{busy:true}],[true,{historical:true}]]){
  await withPhotoVoice(async()=>{},async(page,actions)=>{
   const input='textarea[aria-label="给教练的消息"]'
   for(const viewport of [{width:1440,height:900}]){
    await page.setViewport(viewport);await assertSingleVoiceEntry(page)
    await page.focus(input);await page.keyboard.down('Space')
    await new Promise(resolve=>setTimeout(resolve,450))
    assert.equal(await page.$('.voice-recording-feedback'),null,'按住期间也不能误录音')
    await page.keyboard.up('Space')
    assert.equal(await page.$('.voice-recording-feedback'),null);assert.equal(actions.length,0)
    assert.equal(await page.$eval(input,node=>node.readOnly),!!(options.busy||options.historical))
    if(!options.busy&&!options.historical){
     await page.type(input,'文字输入');assert.match(await page.$eval(input,node=>node.value),/文字输入/)
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   }
  },capabilities,options)
 }
})

test('拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿',{skip,timeout:20000},async()=>{
  await withVoiceReceiver(async({setupVoice,received})=>{
    await withPhotoVoice(setupVoice,async(page,actions)=>{
      await page.setViewport({width:1440,height:900})
      const selector='textarea[aria-label="给教练的消息"]'
      const box=await page.$eval(selector,e=>{const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})
      await page.mouse.move(box.x,box.y);await page.mouse.down();await page.waitForSelector('.voice-recording-feedback');await page.mouse.up()
      await page.waitForFunction(s=>document.querySelector(s)?.value==='音频已接收',{},selector)
      assert.equal(received.length,1);assert.equal(actions.length,0)
      await page.focus(selector);await page.keyboard.down('Space');await page.waitForSelector('.voice-recording-feedback')
      await page.click('.phase-steps button:nth-child(2)');await page.keyboard.up('Space')
      await page.waitForFunction(()=>document.querySelector('[aria-current=step]')?.textContent.includes('费曼'))
      assert.equal(await page.$('.voice-recording-feedback'),null);assert.equal(await page.$eval(selector,e=>e.value),'')
      assert.equal(received.length,1,'阶段切换取消录音，不上传旧阶段音频')
      await page.click('.phase-steps button:nth-child(1)')
      await page.waitForFunction(s=>document.querySelector(s)?.value==='音频已接收',{},selector)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    })
  })
})

test('拍题语音超过4000字保留全文、阻止发送，缩短后恢复',{skip,timeout:20000},async()=>{
  await withVoiceReceiver(async({setupVoice,received})=>{
    await withPhotoVoice(setupVoice,async(page,actions)=>{
      const selector='textarea[aria-label="给教练的消息"]'
      await page.$eval(selector,e=>{e.value='字'.repeat(3995);e.dispatchEvent(new Event('input',{bubbles:true}));e.focus();e.setSelectionRange(3995,3995)})
      await page.keyboard.down('Space');await page.waitForSelector('.voice-recording-feedback');await page.keyboard.up('Space')
      await page.waitForFunction(s=>document.querySelector(s)?.value.length===4015,{},selector)
      assert.equal(received.length,1);await page.waitForSelector('#photo-coach-draft-limit')
      assert.equal(await page.$eval('.input-row .primary',e=>e.disabled),true)
      await page.keyboard.press('Enter');assert.equal(actions.length,0)
      await page.$eval(selector,e=>{e.value=e.value.slice(0,4000);e.dispatchEvent(new Event('input',{bubbles:true}))})
      await page.waitForFunction(()=>!document.querySelector('.input-row .primary')?.disabled)
      assert.equal(await page.$('#photo-coach-draft-limit'),null)
    })
  },{text:'语'.repeat(20)})
})


test('拍题学习补齐原记录英文朗读与粘贴拖入图片，双端保持主操作可见',{skip,timeout:25000},async()=>{
 await withPhotoVoice(async()=>{},async page=>{
  await page.waitForSelector('.inline-read-aloud')
  await page.waitForFunction(()=>document.querySelector('.original-image img')?.naturalWidth>0)
  for(const width of [1024,1440]){
   await page.setViewport({width,height:900})
   await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1)
   if(width===390 || width===1440)await page.screenshot({path:`/private/tmp/issue905-five-layout-${width}.png`})
   assert.ok(await page.$eval('.coach-back',element=>element.getBoundingClientRect().width>=44))
   assert.ok(await page.$eval('.input-row button[type=submit]',element=>element.getBoundingClientRect().height>=44))
  }
  for(const fixture of [
   {kind:'paste',name:'pasted.png',type:'image/png'},
   {kind:'drop',name:'dropped.webp',type:'image/webp'},
   {kind:'drop',name:'large.png',type:'image/png',bytes:2*1024*1024+1},
   {kind:'drop',name:'oversized.png',type:'image/png',bytes:8*1024*1024+1,preparedName:'oversized.jpg'},
  ]){
   await page.evaluate(async({kind,name,type,bytes})=>{
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32
    const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,32,32);context.fillStyle='#000';context.fillText('2+3',2,16)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,type))
    // PNG permits trailing bytes: keep a decodable fixture while exercising byte thresholds.
    const file=new File(bytes?[blob,new Uint8Array(bytes-blob.size)]:[blob],name,{type:blob.type})
    const transfer=new DataTransfer();transfer.items.add(file)
    document.querySelector('.photo-session-coach .composer').dispatchEvent(kind==='paste'
     ?new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true})
     :new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}))
   },fixture)
   await page.waitForFunction(name=>document.querySelector('.composer').textContent.includes(name)&&!document.querySelector('.input-row button[type=submit]').disabled,{},fixture.preparedName||fixture.name)
   assert.deepEqual(await page.$$eval('.photo-session-coach [role="alert"]',elements=>elements.map(element=>element.textContent)),[],`valid image ${fixture.name} is prepared without errors`)
  }
  await page.evaluate(()=>{
   const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array([137,80,78,71,13,10,26,10])],'corrupted.png',{type:'image/png'}))
   document.querySelector('.photo-session-coach .composer').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}))
  })
  await page.waitForFunction(()=>[...document.querySelectorAll('.photo-session-coach [role="alert"]')].some(element=>element.textContent.includes('原始选择已保留')))
  assert.ok(await page.$eval('.composer',element=>element.textContent.includes('corrupted.png')),'decode failure preserves the original selected file for retry or removal')
  assert.equal(await page.$eval('.input-row button[type=submit]',element=>element.disabled),true,'undecodable images cannot be sent')
  await page.$$eval('.composer button',buttons=>buttons.find(button=>button.textContent==='移除').click())
  await page.waitForFunction(()=>!document.querySelector('.composer').textContent.includes('corrupted.png'))
 },true)
})


test('拍题变式辅导仅长按后检查语音，失败可继续打字、重试后须再长按',{skip,timeout:25000},async()=>{
 await withVoiceReceiver(async ({setupVoice,received})=>{
  await withPhotoVoice(async page=>{
   await setupVoice(page)
   await page.evaluateOnNewDocument(()=>{
    const open=XMLHttpRequest.prototype.open
    XMLHttpRequest.prototype.open=function(method,target,...rest){
     if(method==='GET'&&new URL(target,document.baseURI).pathname==='/api/student/voice-input/availability'){
      this.addEventListener('loadend',()=>{
       if(this.status===200&&JSON.parse(this.responseText).data?.enabled===true){
        // Let the response handler and render microtasks finish before the next gesture.
        setTimeout(()=>{window.photoVoiceAvailabilitySettled=true},0)
       }
      },{once:true})
     }
     return open.call(this,method,target,...rest)
    }
   })
  },async (page,actions,recoverGateway,availabilityRequests)=>{
   const input='.photo-session-coach textarea[aria-label="给教练的消息"]'
   const hold=async()=>{await page.focus(input);await page.keyboard.down('Space')}
   assert.equal(availabilityRequests(),0,'打开拍题辅导不检查语音')
   assert.equal(await page.$('.voice-availability'),null)
   await page.type('.question-card [aria-label="题卡答案"]','5')
   await page.click('.question-card > .primary')
   await page.waitForSelector('[aria-label="本题作答反馈"]')
   assert.equal(actions[0]?.action,'dialogue_answer')
   assert.equal(actions[0]?.message,'5')
   await page.type(input,'保留我的证明')
   await page.keyboard.press('Space')
   await page.type(input,'再补一步')
   assert.equal(availabilityRequests(),0,'提交文字、打字和短按空格不检查语音')
   await hold()
   await page.waitForSelector('.voice-availability button')
   await page.keyboard.up('Space')
   assert.equal(availabilityRequests(),1)
   assert.match(await page.$eval('.composer .voice-availability',field=>field.textContent),/语音暂时不可用，可以继续打字/)
   assert.equal(await page.$eval(input,field=>field.value),'保留我的证明 再补一步')
   await page.type(input,'，还能打字')
   recoverGateway()
   await page.click('.voice-availability button')
   // The failure hint also disappears while the retry is still loading.
   await page.waitForFunction(()=>window.photoVoiceAvailabilitySettled&&!document.querySelector('.voice-availability'))
   assert.equal(availabilityRequests(),2,'重试只重新检查')
   assert.equal(received.length,0)
   assert.equal(await page.$('.voice-recording-feedback'),null)
   await hold()
   await page.waitForSelector('.voice-recording-feedback')
   await page.keyboard.up('Space')
   await page.waitForFunction(selector=>document.querySelector(selector)?.value==='保留我的证明 再补一步，还能打字音频已接收',{},input)
   assert.equal(received.length,1)
   assert.equal(actions.length,1,'语音回填不自动发送')
   await page.click('.input-row button[type=submit]')
   await page.waitForFunction(selector=>document.querySelector(selector)?.value==='',{},input)
   assert.equal(actions[1]?.message,'保留我的证明 再补一步，还能打字音频已接收')
  },'recover',{direct:true,practice:true,openPractice:true})
 })
})

test('拍题变式辅导麦克风被拒后说明如何开启权限，保留草稿',{skip,timeout:15000},async()=>{
 await withPhotoVoice(async page=>{
  await page.evaluateOnNewDocument(()=>{
   if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
    value:()=>Promise.reject(new DOMException('Permission denied','NotAllowedError')),
   })
  })
 },async(page,actions,_recover,availabilityRequests)=>{
  const input='.photo-session-coach textarea[aria-label="给教练的消息"]'
  await page.type(input,'保留草稿')
  await page.keyboard.down('Space')
  await page.waitForFunction(()=>document.querySelector('.learning-panel > .error')?.textContent?.includes('在网站权限中允许录音'))
  await page.keyboard.up('Space')
  assert.equal(availabilityRequests(),1)
  assert.equal(await page.$eval(input,field=>field.value),'保留草稿')
  assert.equal(await page.$eval(input,field=>field.readOnly),false)
  assert.equal(await page.$('.voice-recording-feedback'),null)
  assert.equal(actions.length,0)
 },true,{direct:true,practice:true})
})
