import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withVoiceReceiver, voiceBrowserArgs } from './helpers/voice-input-browser.mjs'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const imagePath = fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
const image = readFileSync(imagePath)

for (const [width, theme] of [[1024,'garden'], [1440,'garden'], [1024,'smart-blue'], [1440,'smart-blue']]) test(`boxed review to original study, draft isolation and scrolling ${width} ${theme}`, { skip: !base || !chrome, timeout: 40000 }, async () => {
 await withVoiceReceiver(async ({ setupVoice, received }) => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', ...voiceBrowserArgs] })
  const calls = [], streams = [], actions = [], snapshots = {}, loads = [], mapRequests = []
  let checkpoint = 'create page'
  const events = [], pageErrors = []
  const record = event => { events.push(event); if(events.length>60)events.shift() }
  const locatedCandidates = [1,2].map(n=>({id:`c${n}`,revision:1,status:'located',selected:true,card:null,wrongQuestionId:null,regions:[{pageId:'p1',role:'stem',rect:{x:100,y:n===1?200:760,width:800,height:420}}]}))
  const batch = { id:'inline-batch', revision:1, contractVersion:2, acquisitionStatus:'collecting', decisionRevision:1, mode:'teacher', collectionStyle:'batch', targetNotebookId:null, status:'draft', pages:[], candidates:[] }
  let releaseLocate, locateStarted
  const locating = new Promise(resolve=>{locateStarted=resolve})
  const mapWaiters = []
  const nextMap = () => new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('selected map request did not arrive')),8000);mapWaiters.push(sid=>{clearTimeout(timeout);resolve(sid)})})
  const server = createServer(async (request, response) => {
   response.setHeader('Access-Control-Allow-Origin', new URL(base).origin); response.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type'); response.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
   if(request.method==='OPTIONS'){response.writeHead(204);response.end();return}
   assert.equal(request.method,'POST');const sid=new URL(request.url,'http://fixture').pathname.slice(1);assert.ok(snapshots[sid],'map stream must target an existing selected session');mapRequests.push(sid);for await(const chunk of request){}
   response.writeHead(200,{'Content-Type':'text/event-stream'});response.flushHeaders()
   streams.push({response,send(event,data){if(!response.destroyed)response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)}})
   mapWaiters.shift()?.(sid)
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  try {
   const page=await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({width,height:width<768?844:900,isMobile:width<768,hasTouch:width<768})
   page.on('pageerror',error=>{pageErrors.push(error.message);if(pageErrors.length>5)pageErrors.shift()})
   page.on('requestfailed',request=>record({event:'requestfailed',path:new URL(request.url()).pathname,error:request.failure()?.errorText}))
   await setupVoice(page)
   if(width===1024)await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
   await page.evaluateOnNewDocument(theme=>{localStorage.setItem('xy-token','photo-inline-test');localStorage.setItem('xy-role','student');localStorage.setItem('xy-student-style-theme',theme)},theme)
   await page.setRequestInterception(true)
   page.on('request',request=>{
    const path=new URL(request.url()).pathname
    if(!path.startsWith('/api/'))return request.continue()
    record({event:'request',method:request.method(),path})
    const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
    if(path.endsWith('/voice-input/availability'))return reply({enabled:true})
    if(path.endsWith('/image')||path.endsWith('/source-image'))return request.respond({status:200,contentType:'image/png',body:image})
    if(path.endsWith('/inline-batch'))return reply(batch)
    if(request.method()==='POST'&&path.endsWith('/pages')){calls.push('upload:p1');batch.pages.push({id:'p1',order:0,width:1024,height:1536});batch.revision++;return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id })}
    if(path.endsWith('/locate')){calls.push('locate:p1');releaseLocate=()=>{if(width===1024&&calls.filter(call=>call==='locate:p1').length===1)return request.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'框选暂时失败，请重试'})});batch.candidates=locatedCandidates;batch.revision++;return reply(batch)};locateStarted();return}
    if(path.endsWith('/presentation')){batch.viewState=JSON.parse(request.postData()).viewState;batch.revision++;return reply(batch)}
    if(path.endsWith('/acquisition')){batch.acquisitionStatus=JSON.parse(request.postData()).action==='end'?'ended':'collecting';batch.revision++;return reply(batch)}
    if(request.method()==='PATCH'&&path.includes('/candidates/')){const c=batch.candidates.find(c=>path.includes(c.id));Object.assign(c,JSON.parse(request.postData()).patch);c.revision++;batch.revision++;calls.push(`patch:${c.id}`);return reply(batch)}
    if(path.endsWith('/recognize')){const c=batch.candidates.find(c=>path.includes(c.id));calls.push(`recognize:${c.id}`);Object.assign(c,{status:'ready',revision:c.revision+1,card:{title:`第${c.id}题：解方程 $x+3=8$`,type:'short_answer',subject:'数学',options:[],userAnswer:''},recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}});batch.revision++;return reply(c)}
    if(path.endsWith('/verify')){const c=batch.candidates.find(c=>path.includes(c.id)),body=JSON.parse(request.postData());assert.equal(body.expectedRevision,c.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.equal(body.verification.complete,true);assert.equal(body.verification.structureConfirmed,true);calls.push(`verify:${c.id}`);c.verification=body.verification;c.revision++;batch.revision++;return reply(batch)}
    if(path.endsWith('/teacher')){const c=batch.candidates.find(c=>path.includes(c.id));const body=JSON.parse(request.postData());assert.equal(body.useRecognizedSource,c.sessionId ? undefined : true);assert.equal(body.expectedRevision,c.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.equal(c.verification,undefined);calls.push(`teacher:${c.id}`);c.sessionId=`11111111-1111-4111-8111-11111111111${c.id.slice(-1)}`;snapshots[c.sessionId]??={sessionId:c.sessionId,wrongQuestionId:null,version:1,phase:'guide',question:{title:c.card.title,hasSourceImage:true},messages:[]};return reply({sessionId:c.sessionId,wrongQuestionId:null})}
    if(path.endsWith('/map/stream'))return request.continue({url:`http://127.0.0.1:${server.address().port}/${path.split('/')[5]}`})
    if(path.endsWith('/coaching')){const sid=path.split('/').at(-2);loads.push(sid);assert.ok(snapshots[sid]);return reply(snapshots[sid])}
    if(path.endsWith('/action/stream')||path.endsWith('/action')){const sid=path.split('/')[5],snapshot=snapshots[sid],body=JSON.parse(request.postData());actions.push(body);snapshot.version++;if(body.action==='navigate')snapshot.viewPhase=body.viewPhase;if(body.message)snapshot.messages.push({role:'user',content:body.message});return path.endsWith('/stream')?request.respond({status:200,contentType:'text/event-stream',body:`event: done\ndata: ${JSON.stringify(snapshot)}\n\n`}):reply(snapshot)}
    return reply([])
   })
   checkpoint='open photo study'
   await page.goto(`${base}/student/photo-study?mode=teacher&batch=inline-batch`)
   await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
   checkpoint='upload and locate image'
   await (await page.$('input[aria-label="选择题图"]')).uploadFile(imagePath)
   await locating;await page.waitForFunction(()=>{const img=document.querySelector('.capture-pages .region-picker img');return img?.complete&&img.naturalWidth>0})
   if(process.env.PHOTO_LAYOUT_SCREENSHOTS){mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`photo-locating-${width}-${theme}.png`),fullPage:true})}
   assert.equal(await page.$('.inline-study'),null,'before selecting a question, locating keeps the original image without an empty teaching panel')
   assert.equal(await page.$('.inline-status,.inline-placeholder'),null,'technical page progress is not rendered as a large card')
   assert.ok(await page.$('.original-panel [role="status"]'),'image-side waiting feedback remains accessible')
   assert.equal(await page.$eval('.capture-wait',el=>getComputedStyle(el).pointerEvents),'none','waiting feedback does not intercept the image')
   if(width===1024)assert.equal(await page.$eval('.capture-wait',el=>getComputedStyle(el,'::before').animationName),'none','reduced motion disables the waiting animation')
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'waiting state fits the viewport')
   assert.deepEqual(calls,['upload:p1','locate:p1'],'upload and a single locate run without premature recognition or teaching')
   checkpoint='release locate and wait for enabled boxes'
   await releaseLocate()
   if(width===1024){
    await page.waitForSelector('.original-panel .capture-retry button:not(:disabled)')
    assert.equal(await page.$('.inline-study'),null,'failed locating does not create an empty teaching panel')
    assert.equal(await page.$eval('.simple-empty button',el=>el.disabled),false,'failed locating preserves manual selection')
    const retry=page.waitForRequest(request=>new URL(request.url()).pathname.endsWith('/locate'))
    await page.click('.original-panel .capture-retry button');await retry;await releaseLocate()
    assert.equal(calls.filter(call=>call==='locate:p1').length,2,'retry remains available once requested by the user')
    assert.equal(calls.some(call=>call.startsWith('teacher:')),false,'retry does not open the coach')
   }
   await page.waitForSelector('.capture-pages .gesture-handle.resize:not(:disabled)');await page.waitForSelector('.capture-pages .region-box.active:not(:disabled)')
   await page.waitForSelector('.inline-study .start-recognized-learning:not(:disabled)')
   assert.deepEqual(calls.filter(c=>c.startsWith('recognize:')),['recognize:c1'],'the first card appears automatically')
   assert.equal(await page.$('.original-panel [role="status"]'),null,'waiting feedback ends when locating finishes')
   assert.equal(await page.$$eval('.capture-pages .region-index', labels => labels.every(label => { const number=label.getBoundingClientRect(), image=label.parentElement.querySelector('img').getBoundingClientRect(), stage=label.parentElement.getBoundingClientRect(); return number.width>0 && number.right<=image.left && number.top>=stage.top && number.bottom<=stage.bottom })),true,'visible question numbers stay outside the image at every breakpoint')
   // Mouse movement must save a crop without triggering identification or teaching.
   checkpoint='drag first crop and wait for PATCH response'
   const originalRect={...batch.candidates[0].regions[0].rect};const patch=page.waitForResponse(response=>response.request().method()==='PATCH'&&response.url().includes('/candidates/c1'));const crop=await page.waitForSelector('.region-box.active:not(:disabled)')
   await crop.evaluate(el=>el.scrollIntoView({block:'center'}))
   const bounds=await (await page.waitForFunction(async el=>{
    const before=el.getBoundingClientRect()
    await new Promise(resolve=>requestAnimationFrame(resolve))
    const after=el.getBoundingClientRect()
    return !el.disabled && before.x===after.x && before.y===after.y && before.width===after.width && before.height===after.height && document.elementFromPoint(after.x+after.width/2,after.y+after.height/2)===el ? after.toJSON() : false
   },{},crop)).jsonValue()
   await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2+14,bounds.y+bounds.height/2+8,{steps:5});await page.mouse.up()
   await patch;await page.waitForFunction(()=>!document.querySelector('.capture-pages .region-box.active')?.disabled);assert.notDeepEqual(batch.candidates[0].regions[0].rect,originalRect);assert.equal(calls.filter(c=>c==='patch:c1').length,1)
   assert.deepEqual(calls.filter(c=>/recognize|teacher/.test(c)),['recognize:c1'],'dragging the frame never opens a coach or repeats recognition by itself')
   checkpoint='review the first crop'
   await page.click('.region-box.active');await page.waitForSelector('.inline-study .start-recognized-learning:not(:disabled)')
   assert.deepEqual(calls.filter(c=>/verify|teacher/.test(c)),[],'selecting a box only recognizes its question; no human confirmation is inferred')
   assert.deepEqual(mapRequests,[],'the learning map cannot start before the review action')
   assert.equal(await page.$('.inline-study .learning-map,.inline-study .phase-tabs'),null,'three-step learning appears after review')
   assert.equal(await page.$eval('.inline-study .start-recognized-learning',el=>el.textContent),'开始学习')
   assert.equal(await page.$('.inline-study .verification,.inline-study .correction-toggle,.inline-study button.manual-title-preview'),null)
   if(process.env.PHOTO_LAYOUT_SCREENSHOTS){mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`recognized-first-${width}-${theme}.png`)})}
   async function activate(selector) {
    const element=await page.waitForSelector(selector);await element.evaluate(el=>el.scrollIntoView({block:'center'}))
    if(width<768){
     let point
     try {
      const settled=await page.waitForFunction(async el=>{
       const before=el.getBoundingClientRect()
       await new Promise(resolve=>requestAnimationFrame(resolve))
       const after=el.getBoundingClientRect(),x=after.x+after.width/2,y=after.y+after.height/2
       return el.isConnected&&!el.disabled&&after.width>0&&after.height>0&&['x','y','width','height'].every(key=>before[key]===after[key])&&el.contains(document.elementFromPoint(x,y))?{x,y}:false
      },{polling:'raf',timeout:8000},element)
      point=await settled.jsonValue();await settled.dispose()
     } catch(cause) {
      const geometry=await element.evaluate(el=>{const rect=el.getBoundingClientRect(),hit=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2);return{target:rect.toJSON(),regionStage:el.closest('.region-stage')?.getBoundingClientRect().toJSON(),hit:hit?.outerHTML.slice(0,500),activeLabel:document.querySelector('.region-box.active')?.getAttribute('aria-label')}})
      throw new Error(`Touch target did not settle or receive its center hit: ${selector}; ${JSON.stringify(geometry)}`,{cause})
     }
     await page.touchscreen.tap(point.x,point.y)
    }else await element.click()
   }
   async function returnToReview() {
    await activate('[aria-label="返回本次上传"]')
    await page.waitForFunction(()=>location.pathname==='/student/photo-study'&&!document.querySelector('.photo-session-coach'))
    await page.waitForSelector('.capture-pages .region-box.active:not(:disabled)')
   }
   async function openLearned(label) {
    await activate(`.region-box[aria-label="核对${label}"]:not(:disabled)`)
    assert.equal(await page.$('.photo-session-coach'),null,'selecting a learned question shows its card without opening the coach')
    const resume = '.question-actions-row .resume-question:not(:disabled)'
    await page.waitForSelector(resume)
    assert.equal(await page.$$eval('.photo-study button', nodes=>nodes.filter(el=>el.textContent.trim()==='继续学习').length),1)
    if(label==='第 1 题'){
     await page.evaluate(()=>{const panel=document.querySelector('.content-body');if(panel)panel.scrollTop=0;window.scrollTo(0,0)})
     assert.ok(await page.$eval('.question-actions-row', row=>{
      const actions=['.resume-question','.correct-recognition'].map(selector=>row.querySelector(selector)?.getBoundingClientRect())
      return actions.every(rect=>rect && rect.width>0 && rect.bottom<=innerHeight && Math.abs(rect.top-actions[0].top)<1) && actions[0].left<actions[1].left
     }), 'continue and correct are visible in one row')
     assert.ok(await page.$$eval('.solve-question-nav button', buttons=>buttons.length===2 && buttons.every(button=>button.offsetWidth===button.offsetHeight && getComputedStyle(button).borderRadius==='50%')), 'question numbers are circular')
     if(process.env.PHOTO_LAYOUT_SCREENSHOTS){
      mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true})
      await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`resume-${width}-${theme}.png`)})
     }
    }
    await activate(resume)
   }
   async function assertOriginalStudy(sessionId) {
    await page.waitForSelector('.photo-session-coach:not(.is-embedded) .learning-map')
    assert.equal(new URL(page.url()).pathname,`/student/photo-study/sessions/${sessionId}`,'confirmation opens the original independent learning route')
    assert.equal(await page.$eval('.photo-session-coach .coach-back',el=>el.getAttribute('aria-label')),'返回本次上传','the original upload-return accessible name remains');assert.equal(await page.$eval('.photo-session-coach .coach-back',el=>el.textContent.trim()),'← 本次上传','the original upload-return text remains')
    assert.equal(await page.$('.capture-intent,.capture-toolbar,.inline-study,.region-box'),null,'capture controls and purpose choices do not carry into learning')
    assert.equal(await page.$$eval('button',buttons=>buttons.some(button=>button.textContent.includes('继续添加图片'))),false,'learning does not show the capture add-image action')
    assert.deepEqual(await page.$$eval('.phase-steps > button',buttons=>buttons.map(button=>button.textContent.replace(/\s/g,''))),['1学习地图','2费曼（可选）','3变式练习'],'the approved three steps remain without a mandatory reflection stage')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1||[...document.querySelectorAll('.workspace,.learning-panel')].some(el=>el.scrollWidth>el.clientWidth+1)),false)
    if(width>=900){const placement=await page.evaluate(()=>{const learning=document.querySelector('.workspace>.learning-panel').getBoundingClientRect(),source=document.querySelector('.workspace>aside').getBoundingClientRect(),back=document.querySelector('.coach-back').getBoundingClientRect(),steps=document.querySelector('.phase-steps').getBoundingClientRect();return{learningLeft:learning.left,learningRight:learning.right,learningTop:learning.top,learningWidth:learning.width,sourceLeft:source.left,sourceRight:source.right,sourceWidth:source.width,backLeft:back.left,backRight:back.right,stepsLeft:steps.left,stepsTop:steps.top}});assert.ok(placement.learningLeft>=placement.sourceRight-1,'the original desktop template keeps source left and learning right');assert.ok(placement.learningWidth>placement.sourceWidth&&placement.sourceWidth>0);assert.ok(placement.learningRight<=width+1);assert.ok(placement.backLeft<=placement.sourceLeft+1&&placement.stepsLeft>=placement.backRight-1,'the original upload return stays upper left with the four steps beside it');assert.ok(placement.stepsTop<placement.learningTop,'the original four steps stay above learning')}
   }
   checkpoint='confirm first question and wait for map stream'
   const firstMap=nextMap();await activate('.inline-study .start-recognized-learning')
   assert.equal(await firstMap,batch.candidates[0].sessionId,'the map stream belongs to the selected first question')
   const sid1=batch.candidates[0].sessionId
   await assertOriginalStudy(sid1)
   assert.deepEqual(calls.filter(c=>c.startsWith('recognize:')),['recognize:c1'])
   assert.equal(batch.candidates[1].card,null,'other detected questions remain untouched')
   await page.waitForFunction(()=>!!document.querySelector('.map-stream')||document.querySelector('.learning-map')?.textContent.includes('正在生成'))
   assert.equal(streams.length,1)
   streams[0].send('delta',{content:'第一题先移项，'})
   await page.waitForFunction(()=>document.querySelector('.map-stream')?.textContent.includes('第一题先移项'))
   assert.equal(await page.$('.region-box'),null,'question selection remains in review instead of displacing a generating map')
   const firstMapContent='第一题先移项，得到 $x=5$。\n\n'+Array.from({length:18},(_,index)=>`第 ${index+1} 步：检查等式两边的变化，代回原式验证。`).join('\n\n')
   snapshots[sid1]={...snapshots[sid1],version:2,learningMap:{content:firstMapContent}}
   streams[0].send('done',snapshots[sid1]);streams[0].response.end()
   await page.waitForSelector('.photo-session-coach textarea:not([readonly])')
   const conversation=await (await page.$('.conversation')).boundingBox();assert.ok(conversation)
   await page.mouse.move(conversation.x+conversation.width/2,conversation.y+conversation.height/2);await page.mouse.wheel({deltaY:400})
   await page.waitForFunction(()=>document.querySelector('.conversation').scrollTop>0)
   if(width<768){const beforeTouch=await page.$eval('.conversation',el=>el.scrollTop),touch=await page.createCDPSession(),x=conversation.x+conversation.width/2,y=conversation.y+Math.min(40,conversation.height/4);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(const distance of [30,60,90,120])await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+distance}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(before=>document.querySelector('.conversation').scrollTop<before,{},beforeTouch);await touch.detach()}
   assert.ok(await page.$eval('[aria-label="给教练的消息"]',el=>el.getBoundingClientRect().bottom<=innerHeight+1),'the original composer stays visible while the learning conversation scrolls')
   const draft='第一题保留的草稿'
   await page.$eval('.photo-session-coach textarea',(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},draft)
   await returnToReview()
   checkpoint='recognize selected second crop'
   const secondRecognition=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/candidates/c2/recognize'))
   await activate('.region-box[aria-label="核对第 2 题"]:not(:disabled)');await secondRecognition
   await page.waitForSelector('.inline-study .start-recognized-learning:not(:disabled)')
   assert.equal(await page.$eval('.region-box.active',el=>el.getAttribute('aria-label')),'核对第 2 题','the selected second question survives acquisition and recognition batch reloads')
   assert.match(await page.$eval('.inline-study .manual-question',el=>el.textContent),/第c2题/,'the second review shows the requested question')
   assert.equal(batch.candidates[1].verification,undefined,'another question does not inherit the first human check')
   assert.deepEqual(calls.filter(c=>c.startsWith('verify:')),[]);assert.deepEqual(calls.filter(c=>c.startsWith('teacher:')),['teacher:c1']);assert.deepEqual(mapRequests,[sid1])
   assert.equal(await page.$('.photo-session-coach,.inline-study .learning-map'),null,'the second question stays in review until its own confirmation')
   const reviewPlacement=await page.evaluate(()=>{const source=document.querySelector('.region-picker').getBoundingClientRect(),review=document.querySelector('.inline-study').getBoundingClientRect();return{sourceRight:source.right,sourceBottom:source.bottom,reviewLeft:review.left,reviewTop:review.top,reviewRight:review.right}})
   if(width<768)assert.ok(reviewPlacement.reviewTop>=reviewPlacement.sourceBottom-1,'phone recognition stays below its image');else {assert.ok(reviewPlacement.reviewLeft>=reviewPlacement.sourceRight-1,'only the capture review has image left and recognition right');assert.ok(reviewPlacement.reviewRight<=width+1)}
   if(process.env.PHOTO_LAYOUT_SCREENSHOTS)await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`recognized-second-${width}-${theme}.png`)})
   checkpoint='start learning for the second question and wait for map stream'
   const secondMap=nextMap();await activate('.inline-study .start-recognized-learning')
   assert.equal(await secondMap,batch.candidates[1].sessionId,'wait for the second HTTP stream before sending its result')
   const sid2=batch.candidates[1].sessionId
   await assertOriginalStudy(sid2)
   assert.equal(streams.length,2)
   snapshots[sid2]={...snapshots[sid2],version:2,learningMap:{content:'第二题的学习地图'}};streams[1].send('done',snapshots[sid2]);streams[1].response.end()
   await page.waitForSelector('.photo-session-coach textarea:not([readonly])')
   assert.equal(await page.$eval('.photo-session-coach textarea',el=>el.value),'','second question does not inherit the first draft')
   await returnToReview();await openLearned('第 1 题');await page.waitForFunction(draft=>document.querySelector('.photo-session-coach textarea')?.value===draft,{},draft)
   await assertOriginalStudy(sid1)
   assert.equal(streams.length,2,'returning reuses the authoritative saved map');assert.deepEqual(mapRequests,[sid1,sid2]);assert.deepEqual(loads,[sid1,sid2,sid1]);assert.deepEqual(calls.filter(c=>c.startsWith('teacher:')),['teacher:c1','teacher:c2','teacher:c1'])
   assert.deepEqual(calls.filter(c=>c.startsWith('recognize:')),['recognize:c1','recognize:c2'])
   const voice=await page.$('.photo-session-coach textarea[aria-label="给教练的消息"]');assert.ok(voice,'the original independent coaching page preserves voice input')
   await voice.evaluate(el=>el.scrollIntoView({block:'center'}))
   if(width===1440&&theme==='garden'){
    await page.waitForSelector('.photo-session-coach textarea:not([readonly])')
    // Fake microphone, real MediaRecorder/HTTP transport; ASR is the fixed receiver above.
    const loadsBeforeRecording=loads.length,teachersBeforeRecording=calls.filter(call=>call.startsWith('teacher:')).length
    await voice.focus();await page.keyboard.down('Space');await page.waitForSelector('.voice-recording-feedback')
    // Keep Space held while the original return handler cancels and leaves.
    await page.$eval('[aria-label="返回本次上传"]',el=>el.click())
    await page.waitForFunction(()=>location.pathname==='/student/photo-study'&&!document.querySelector('.photo-session-coach')&&!document.querySelector('.voice-recording-feedback'));await page.keyboard.up('Space')
    await page.waitForSelector('.capture-pages .region-box.active:not(:disabled)')
    assert.equal(loads.length,loadsBeforeRecording);assert.equal(calls.filter(call=>call.startsWith('teacher:')).length,teachersBeforeRecording,'returning does not open another coaching session')
    assert.equal(received.length,0,'returning cancels the held recording without uploading old audio')
    await openLearned('第 2 题');await page.waitForFunction(()=>document.querySelector('.learning-map')?.textContent.includes('第二题的学习地图'));await assertOriginalStudy(sid2)
    assert.equal(await page.$eval('.photo-session-coach textarea',el=>el.value),'','cancelled recording cannot contaminate the second draft')
    await returnToReview();await openLearned('第 1 题');await page.waitForFunction(draft=>document.querySelector('.photo-session-coach textarea')?.value===draft,{},draft)
    assert.equal(received.length,0);assert.equal(actions.length,0,'cancel, return and selection do not send a learner message');assert.deepEqual(mapRequests,[sid1,sid2],'cached sessions do not request new maps')
    const returnedVoice=await page.waitForSelector('.photo-session-coach textarea:not([readonly])');await returnedVoice.evaluate(el=>el.scrollIntoView({block:'center'}))
    await page.$eval('.photo-session-coach textarea',el=>{el.setSelectionRange(el.value.length,el.value.length)})
    await returnedVoice.focus();await page.keyboard.down('Space');await page.waitForSelector('.voice-recording-feedback');await page.keyboard.up('Space')
    await page.waitForFunction(()=>document.querySelector('.photo-session-coach textarea')?.value.includes('音频已接收'))
    assert.equal(received.length,1);assert.equal(received[0].contextId,sid1);assert.equal(received[0].surface,'photo_session');assert.ok(received[0].size>0);assert.equal(actions.length,0,'dictation stays draft until send')
    await page.click('.photo-session-coach button[type=submit]');await page.waitForFunction(()=>!document.querySelector('.photo-session-coach textarea')?.value);assert.equal(actions.length,1);assert.equal(actions[0].action,'chat');assert.equal(actions[0].message,draft+'音频已接收')
   }
   if(process.env.PHOTO_LAYOUT_SCREENSHOTS){mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`photo-session-${width}-${theme}.png`),fullPage:true})}
   await returnToReview();await page.waitForSelector('.inline-study .resume-question:not(:disabled)')
   assert.equal(await page.$('.inline-study .photo-session-coach'),null,'returning restores the original review panel')
   assert.ok(await page.$('.inline-study .batch-review'),'recognized question remains accessible after learning')
  } catch(error) {console.error({checkpoint,events,pageErrors,calls,mapRequests,loads,streams:streams.length});for(const page of await browser.pages()){console.error(await page.evaluate(()=>({body:document.body.innerText.slice(-3000),activeCrop:[...document.querySelectorAll('.region-box.active')].map(node=>{const bounds=node.getBoundingClientRect(),hit=document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2);return{bounds:bounds.toJSON(),disabled:node.disabled,hit:hit?.outerHTML.slice(0,500)}})})))};throw error} finally {await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
 })
})

for (const width of [1024, 1440]) test(`single choice intake opens three-step learning without repeat recognition ${width}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const calls=[]
 const card={title:'分解因式：$x^2-6x+9=($　$)$',type:'single_choice',subject:'数学',options:[{label:'A',content:'$(x-3)^2$'},{label:'B',content:'$(x+3)^2$'}],userAnswer:'B',correctAnswer:'A',analysis:'这是一个完全平方。',recognitionEvidence:{complete:true,missing:[],answerStatus:'readable',source:'image'}}
 const candidate={id:'c1',revision:1,status:'ready',selected:true,card,rawCard:card,recognitionEvidence:card.recognitionEvidence,verification:null,wrongQuestionId:null,regions:[{pageId:'p1',role:'stem',rect:{x:0,y:0,width:1024,height:1536}}]}
 const batch={id:'single-intake',revision:1,contractVersion:2,acquisitionStatus:'collecting',decisionRevision:1,mode:'teacher',collectionStyle:'batch',status:'draft',pages:[],candidates:[]}
 const sid='11111111-1111-4111-8111-111111111111'
 const snapshot={sessionId:sid,wrongQuestionId:null,version:1,phase:'guide',question:{title:card.title,hasSourceImage:true},messages:[],learningMap:{content:'先明确加法的含义'}}
 try {
  const page=await browser.newPage();page.setDefaultTimeout(8000);await page.setViewport({width,height:900,isMobile:width<768,hasTouch:width<768})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token','single-intake-test');localStorage.setItem('xy-role','student')})
  await page.setRequestInterception(true)
  page.on('request',request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path.endsWith('/image')||path.endsWith('/source-image'))return request.respond({status:200,contentType:'image/png',body:image})
   if(path.endsWith('/single-intake'))return reply(batch)
   if(path.endsWith('/pages')){calls.push('upload');batch.pages=[{id:'p1',order:0,width:1024,height:1536}];batch.revision++;return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id })}
   if(path.endsWith('/locate')){calls.push('intake');batch.candidates=[candidate];batch.revision++;return reply(batch)}
   if(path.endsWith('/acquisition')){batch.acquisitionStatus='ended';batch.revision++;return reply(batch)}
   if(path.endsWith('/presentation')){batch.viewState=JSON.parse(request.postData()).viewState;batch.revision++;return reply(batch)}
   if(path.endsWith('/recognize')){calls.push('unexpected-recognition');return request.respond({status:500,body:'{}'})}
   if(path.endsWith('/verify')){calls.push('verify');candidate.verification=JSON.parse(request.postData()).verification;candidate.revision++;batch.revision++;return reply(batch)}
   if(path.endsWith('/teacher')){assert.equal(JSON.parse(request.postData()).useRecognizedSource,true);assert.equal(candidate.verification,null);calls.push('teacher');candidate.sessionId=sid;return reply({sessionId:sid,wrongQuestionId:null})}
   if(path.endsWith('/coaching'))return reply(snapshot)
   if(path.endsWith('/map/stream'))return request.respond({status:200,contentType:'text/event-stream',body:`event: done\ndata: ${JSON.stringify(snapshot)}\n\n`})
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=teacher&batch=single-intake`)
  await (await page.waitForSelector('input[aria-label="选择题图"]')).uploadFile(imagePath)
  await page.waitForSelector('.region-box:not(:disabled)');await page.click('.region-box')
  await page.waitForSelector('.inline-study .start-recognized-learning:not(:disabled)')
  assert.deepEqual(calls,['upload','intake']);assert.equal(candidate.verification,null)
  assert.equal(await page.$('.photo-session-coach'),null)
  assert.match(await page.$eval('.manual-title-preview',el=>el.textContent),/分解因式/)
  assert.deepEqual(await page.$$eval('span.manual-option-preview b', nodes=>nodes.map(node=>node.textContent)),['A','B'])
  if(process.env.PHOTO_LAYOUT_SCREENSHOTS){mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`recognized-single-${width}.png`)})}
  await page.click('.inline-study .start-recognized-learning')
  await page.waitForSelector('.photo-session-coach:not(.is-embedded) .learning-map')
  assert.equal(new URL(page.url()).pathname,`/student/photo-study/sessions/${sid}`)
  assert.deepEqual(await page.$$eval('.phase-steps > button',nodes=>nodes.map(node=>node.textContent.replace(/\s/g,''))),['1学习地图','2费曼（可选）','3变式练习'])
  assert.deepEqual(calls,['upload','intake','teacher'])
  await page.waitForFunction(()=>{const img=document.querySelector('.workspace aside .preview img');return img?.complete && img.naturalWidth>0});assert.equal(candidate.wrongQuestionId,null)
 } finally {await browser.close()}
})
