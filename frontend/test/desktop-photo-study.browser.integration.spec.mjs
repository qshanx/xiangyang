import assert from 'node:assert/strict'
import test from 'node:test'
const base=process.env.TEST_BASE_URL,chrome=process.env.CHROME_EXECUTABLE_PATH,skip=!base||!chrome
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for(const scenario of ['paste','drop','file','retry','navigation-retry','old-batch','mobile']) test(`desktop direct coaching: ${scenario}`,{skip,timeout:25000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const uploads=[],maps=[],unexpected=[]
 try{
  const page=await browser.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>console.error(e.message))
  await page.setViewport({width:scenario==='mobile'?390:1440,height:900})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token','desktop-test');localStorage.setItem('xy-role','student')})
  const snapshot={wrongQuestionId:42,question:{subject:'数学',title:'合成测试题',userAnswer:'',options:[]},messages:[],conversation:{sessionId:'test',revision:1,stage:'guide',drafts:{},collection:{status:'idle',through:0},messages:[]}}
  await page.setRequestInterception(true)
  page.on('request',async request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path==='/api/student/wrong-question-uploads'){
    const body=await request.fetchPostData();uploads.push(body.startsWith('--')?body:Buffer.from(body,'base64').toString('utf8'))
    if(scenario==='retry'&&uploads.length===1)return request.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'测试保存失败'})})
    return reply({wrongQuestionId:42,startCoaching:true})
   }
   if(path.endsWith('/coaching'))return reply(snapshot)
   if(path.endsWith('/action/stream')){
    maps.push(JSON.parse(request.postData()))
    snapshot.learningMap={content:'原题学习地图'};snapshot.conversation.messages.push({id:'map',role:'assistant',stage:'guide',status:'complete',content:'原题学习地图'})
    return request.respond({status:200,contentType:'text/event-stream',body:`event: done\ndata: ${JSON.stringify(snapshot)}\n\n`})
   }
   if(path.endsWith('/batches/old-batch'))return reply({id:'old-batch',revision:1,mode:'solve',status:'draft',pages:[{id:'old-page',width:1,height:1,order:1}],candidates:[]})
   if(path.endsWith('/pages/old-page/image'))return request.respond({status:200,contentType:'image/png',body:Buffer.from(png,'base64')})
   if(path.endsWith('/drafts'))return reply({items:[],nextOffset:null})
   if(path.includes('/photo-study/')&&request.method()==='POST')unexpected.push(path)
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect${scenario==='old-batch'?'&batch=old-batch':''}`)
  if(scenario==='mobile'){
   await page.waitForSelector('.photo-camera');assert.equal(await page.$('.desktop-photo-study'),null);return
  }
  if(scenario==='old-batch'){
   await page.waitForSelector('[aria-label="已上传的题图"] button');assert.equal(uploads.length,0)
   await page.click('[aria-label="已上传的题图"] button')
  }else{
   await page.waitForSelector('[role=dialog][aria-label="上传错题"]');assert.equal(await page.$('.desktop-modes'),null)
   if(scenario==='file')await page.screenshot({path:'/private/tmp/desktop-photo-upload.png'})
   if(scenario==='navigation-retry')await page.evaluate(async()=>{const router=document.querySelector('#app').__vue_app__.config.globalProperties.$router;const remove=router.beforeEach(to=>{if(to.name==='StudentWrongQuestionCoach'){remove();return false}})})
   await page.evaluate((scenario,png)=>{
    const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0)),file=new File([bytes],'question.png',{type:'image/png'}),transfer=new DataTransfer();transfer.items.add(file)
    if(scenario==='file'){
     const input=document.querySelector('input[aria-label="选择错题图片"]');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
    }else if(scenario==='drop')document.querySelector('.image-picker').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true}))
    else document.querySelector('.dialog').dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true}))
   },scenario,png)
   if(scenario==='retry'){
    await page.waitForSelector('.dialog .error');assert.ok(await page.$('.image-picker img'));await page.click('.dialog .primary')
   }
  }
  if(scenario==='navigation-retry'){await page.waitForSelector('.desktop-photo-study [role=alert]');assert.equal(uploads.length,1);await page.click('[aria-label=继续解题] button')}
  await page.waitForFunction(()=>location.pathname==='/student/ai-teacher/wrong-question/42')
  await page.waitForFunction(()=>document.querySelector('.learning-map')?.textContent.includes('原题学习地图'))
  if(scenario==='file')await page.screenshot({path:'/private/tmp/desktop-photo-coach.png'})
  assert.equal(uploads.length,scenario==='retry'?2:1);assert.equal(maps.length,1);assert.deepEqual(unexpected,[])
  if(scenario==='retry'){
   const id=body=>body.match(/name="requestId"\r\n\r\n([^\r]+)/)?.[1]
   assert.ok(id(uploads[0]));assert.equal(id(uploads[0]),id(uploads[1]))
  }
  if(scenario==='old-batch')assert.match(uploads[0],/desktop-old-page/)
 }finally{await browser.close()}
})
