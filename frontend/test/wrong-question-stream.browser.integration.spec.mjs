import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import { includeMobile } from './desktop-cases.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { chooseQuestionImage, readQuestionImage } from './helpers/question-image.mjs'

const baseUrl=process.env.TEST_BASE_URL,chrome=process.env.CHROME_EXECUTABLE_PATH
const skip=!baseUrl||!chrome?'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH':false
const input='textarea[aria-label="给教练的消息"]'
const frame=(event,value)=>`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`
const clone=value=>structuredClone(value)
async function button(page,text){for(const item of await page.$$('button'))if(await item.evaluate((el,text)=>el.textContent.trim()===text,text)){await item.click();return}throw new Error('button missing: '+text)}
async function until(predicate){for(let n=0;n<100;n++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,20))}assert.ok(predicate())}

async function fixture(options,verify){
 const snapshot={wrongQuestionId:1,question:{title:'测试原题',userAnswer:'原答案',options:[]},messages:[],conversation:{sessionId:'synthetic',revision:1,stage:options.practice?'practice':options.map?'guide':'explain',drafts:{},collection:{status:'idle',through:0},messages:[]}}
 const sends=[],controls=[],connections=[],practiceMetrics=[]
 const server=createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS')
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
  if(req.url==='/source-image' && options.sourceImage) return options.sourceImage(req,res,snapshot)
  let raw='';for await(const chunk of req)raw+=chunk
  const body=JSON.parse(raw);sends.push(body)
  const connection={closed:false};connections.push(connection);res.on('close',()=>{connection.closed=true})
  if(options.conflict&&sends.length===1){res.writeHead(409,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'版本冲突，请同步后重试'}));return}
  res.writeHead(200,{'Content-Type':'text/event-stream'});res.flushHeaders()
  let user=snapshot.conversation.messages.find(m=>m.requestId===body.requestId)
  if(!user){user={id:'user-'+sends.length,role:'user',content:body.message,requestId:body.requestId,status:'complete',stage:body.stage};snapshot.conversation.messages.push(user)}
  const reply={id:'reply-'+sends.length,role:'assistant',content:'',status:'streaming',stage:body.stage,replyTo:user.id}
  snapshot.conversation.messages.push(reply);snapshot.conversation.revision++
  res.write(frame('accepted',{conversation:clone(snapshot.conversation)}))
  reply.content=options.reply ?? (options.map?'学习地图完整答案':'已保存的回复')
  if (options.practice) {
   if (body.message.includes('[AI_COACH_ANSWER]')) {
    reply.content = '本次作答不正确，请重新计算。'
    snapshot.conversation.practiceSubmissions = [{ requestId: body.requestId, questionId: 'practice-1', questionMessageId: 'reply-1', questionType: 'single_choice', answer: 'B', verdict: 'incorrect', feedback: reply.content }]
   } else {
    reply.content = '[AI_COACH_QUESTION]{"id":"practice-1","type":"single_choice","stem":"2 加 3 等于多少？","options":[{"label":"A","text":"5"},{"label":"B","text":"6"}]}[/AI_COACH_QUESTION]'
   }
  }
  res.write(frame('delta',{content:reply.content}))
  if(options.hang&&sends.length===1){res.on('close',()=>{if(reply.status==='streaming'){reply.status='stopped';snapshot.conversation.revision++}});return}
  reply.status='complete';snapshot.conversation.revision++
  res.write(frame('done',clone(snapshot)))
  // Deliberately no EOF: done must end the client operation and close the stream.
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const streamUrl=`http://127.0.0.1:${server.address().port}/stream`
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage();page.setDefaultTimeout(8000)
  await page.setViewport(options.viewport ?? {width:1440,height:1000})
  await page.evaluateOnNewDocument((streamUrl,fastTimeout,sourceImage)=>{
   localStorage.setItem('xy-token','synthetic-stream-test')
   if (sourceImage) {
    const open = XMLHttpRequest.prototype.open
    XMLHttpRequest.prototype.open = function (method, url, ...args) {
     const target = String(url).endsWith('/student/wrong-questions/1/source-image') ? new URL('/source-image', streamUrl).href : url
     return open.call(this, method, target, ...args)
    }
   }
   const nativeFetch=window.fetch.bind(window)
   window.fetch=(url,init)=>nativeFetch(String(url).endsWith('/coaching/action/stream')?streamUrl:url,init)
   if(fastTimeout){const timer=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>timer(fn,ms===105000?300:ms,...args)}
  },streamUrl,!!options.timeout,!!options.sourceImage)
  await page.setRequestInterception(true)
  page.on('request',async request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   let data=[]
   if(path==='/api/auth/me')data={activeRole:'student',availableRoles:['student']}
   else if (path === '/api/product-analytics/events') {
    const event = JSON.parse(request.postData())
    if (event.details?.entry === 'wrong_coach') practiceMetrics.push(event)
    data = { accepted: true }
   }
   else if(path.endsWith('/coaching/action')){
    const body=JSON.parse(request.postData());controls.push(body)
    for(const m of snapshot.conversation.messages)if(m.status==='streaming')m.status='stopped'
    if(body.targetStage)snapshot.conversation.stage=body.targetStage
    snapshot.conversation.revision++;data=clone(snapshot)
   }else if(path.endsWith('/coaching'))data=clone(snapshot)
   await request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/1`,{waitUntil:'domcontentloaded'})
  await page.waitForSelector(input)
  await verify({page,snapshot,sends,controls,connections,practiceMetrics})
 }catch(error){await captureCoreFailure(browser,'wrong-question-stream').catch(()=>{});throw error}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
}

test('错题辅导记录新题和正确绑定的错答判分耗时', { skip, timeout: 20000 }, async () => {
 await fixture({ practice: true }, async ({ page, practiceMetrics }) => {
  await page.type(input, '给我一道变式题')
  await button(page, '问教练')
  await page.waitForSelector('.question-card input[value="B"]')
  await until(() => practiceMetrics.some(event => event.details.metric === 'practice_question_ready'))
  await page.click('.question-card input[value="B"]')
  await button(page, '提交答案')
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('本次作答不正确'))
  await until(() => practiceMetrics.some(event => event.details.metric === 'practice_feedback_ready'))
  assert.deepEqual(practiceMetrics.map(event => [event.module, event.details.entry, event.details.metric]), [
   ['wrong_book', 'wrong_coach', 'practice_question_ready'], ['wrong_book', 'wrong_coach', 'practice_feedback_ready'],
  ])
 })
})

test('学习地图 done 无需 EOF 即结束等待，刷新只读已保存结果',{skip,timeout:20000},async()=>{
 await fixture({map:true},async({page,sends,connections})=>{
  await page.waitForFunction(()=>document.querySelector('.learning-map')?.textContent.includes('学习地图完整答案')&&!document.querySelector('.thinking'))
  await until(()=>connections[0]?.closed)
  assert.equal(sends[0].requestId,'learning-map-1')
  await page.reload({waitUntil:'networkidle0'})
  assert.match(await page.$eval('.learning-map',el=>el.textContent),/学习地图完整答案/)
  assert.equal(sends.length,1)
 })
})

test('版本冲突保留草稿，手动重试复用命令身份且不重复写入',{skip,timeout:20000},async()=>{
 await fixture({conflict:true},async({page,sends,snapshot})=>{
  await page.type(input,'保留这份思路');await button(page,'问教练')
  await page.waitForFunction(()=>document.querySelector('.error-bar')?.textContent.includes('版本冲突'))
  assert.equal(await page.$eval(input,el=>el.value),'保留这份思路')
  await button(page,'问教练')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已保存的回复')&&!document.querySelector('.thinking'))
  assert.equal(sends.length,2);assert.equal(sends[0].requestId,sends[1].requestId)
  assert.equal(snapshot.conversation.messages.filter(m=>m.role==='user').length,1)
 })
})

test('错题聊天将受控 geometry 回复渲染为图示',{skip,timeout:20000},async()=>{
 const reply='这是三角形示意图。\n\n```geometry\nA=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\n```'
 await fixture({reply},async({page})=>{
  await page.type(input,'帮我画一个三角形');await button(page,'问教练')
  await page.waitForSelector('.conversation .geometry-diagram img')
  assert.match(await page.$eval('.conversation .geometry-diagram img',image=>image.src),/^data:image\/svg\+xml,/)
	  assert.match(await page.$eval('.conversation .geometry-diagram',element=>element.textContent),/几何示意图/)
  assert.doesNotMatch(await page.$eval('.conversation',element=>element.textContent),/A=point/)
 })
})

test('聊天停止释放连接，重试复用身份，切换步骤保留服务端记录',{skip,timeout:20000},async()=>{
 await fixture({hang:true},async({page,sends,connections,controls})=>{
  await page.type(input,'请给提示');await button(page,'问教练')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已保存的回复'))
  await button(page,'停止');await until(()=>connections[0].closed)
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  await button(page,'重新回复')
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(sends.length,2);assert.equal(sends[0].requestId,sends[1].requestId)
  await page.click('.phase-steps button:last-child')
  await page.waitForFunction(()=>document.querySelector('.phase-steps button:last-child')?.getAttribute('aria-current')==='step')
  assert.equal(controls.at(-1).targetStage,'practice')
  await page.reload({waitUntil:'networkidle0'})
  assert.equal(await page.$eval('.phase-steps button:last-child',el=>el.getAttribute('aria-current')),'step')
 })
})

test('超时中止连接并保留 pending，退出页面同样释放流',{skip,timeout:20000},async()=>{
 await fixture({hang:true,timeout:true},async({page,connections,sends})=>{
  await page.type(input,'等待超时的提问');await button(page,'问教练')
  await page.waitForFunction(()=>document.querySelector('.error-bar')?.textContent.includes('超时'))
  await until(()=>connections[0].closed)
  assert.equal(sends.length,1,'timeout must not trigger another model request')
  assert.ok(await page.evaluate(()=>Object.keys(sessionStorage).some(key=>key.endsWith(':pending'))))
 })
 await fixture({hang:true},async({page,connections})=>{
  await page.type(input,'退出前的问题');await button(page,'问教练')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已保存的回复'))
  await button(page,'← 错题本')
  await until(()=>connections[0].closed)
  await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
 })
})

test('桌面旧错题补传原图会先优化大图，确认后上传，失败重试与刷新回读保持同一图片', { skip, timeout: 30000 }, () => verifyOriginalUpload())
test('电脑端窄窗口展开原题后可预览、补传超过 10 MB 的图片并在刷新后查看', { skip, timeout: 30000 }, () => verifyOriginalUpload({ width: 800, height: 724 }))
// The 589px case came from a Mac side panel. The viewport policy reserves all widths <=768 for the paused suite.
if (includeMobile) test('电脑端侧栏小窗口仍能预览、补传超过 10 MB 的旧题原图并在刷新后查看', { skip, timeout: 30000 }, () => verifyOriginalUpload({ width: 589, height: 724 }))

async function verifyOriginalUpload(viewport) {
 const uploads = []
 let reads = 0
 const sourceImage = async (req, res, snapshot) => {
  if (req.method === 'POST') {
   const chunks = []
   for await (const chunk of req) chunks.push(chunk)
   const form = await new Request('http://localhost/source-image', { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }).formData()
   const file = form.get('file')
   uploads.push({ type: file.type, bytes: Buffer.from(await file.arrayBuffer()) })
   if (uploads.length === 1) {
    res.writeHead(503, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ message: '原图未保存，请重试。' }))
   }
   snapshot.question.hasSourceImage = true
   res.writeHead(200, { 'Content-Type': 'application/json' })
   return res.end(JSON.stringify({ code: 200, data: { hasSourceImage: true } }))
  }
  reads++
  res.writeHead(200, { 'Content-Type': uploads.at(-1).type, 'Cache-Control': 'no-store' })
  res.end(uploads.at(-1).bytes)
 }
 await fixture({ sourceImage, viewport }, async ({ page, sends }) => {
  const revealOriginal = async () => {
   if (!viewport) return
   assert.ok(await page.evaluate(() => matchMedia('(pointer: fine)').matches), '使用电脑端鼠标窗口')
   if (viewport.width > 768) {
    await page.click('.source-panel details:not([open]) > summary')
    await page.waitForSelector('.source-panel details[open] .original-image', { visible: true })
    return
   }
   await button(page, '原题')
   await page.waitForSelector('.source-panel[role=dialog]', { visible: true })
  }
  await revealOriginal()
  const choose = kind => chooseQuestionImage(page, kind)
  const image = selector => readQuestionImage(page, selector)
  const preview = '.original-image .candidate img', stored = '.original-image .preview img'
  const small = await choose('small')
  const unchanged = await image(preview)
  assert.deepEqual([unchanged.type, unchanged.size, unchanged.width, unchanged.height], ['image/png', small, 120, 80])
  await page.click('.original-image .candidate button:last-child')
  await page.waitForSelector(preview, { hidden: true })
  const original = await choose('large')
  assert.ok(original > 10 * 1024 * 1024)
  await page.waitForSelector('.original-image .candidate img, .original-image [role=alert]')
  assert.equal(await page.$eval('.original-image', el => el.querySelector('[role=alert]')?.textContent ?? ''), '', '可优化的大图应进入预览')
  const prepared = await image(preview)
  assert.equal(prepared.type, 'image/jpeg')
  assert.ok(prepared.size > 0 && prepared.size <= 8 * 1024 * 1024)
  assert.deepEqual([prepared.width, prepared.height], [2300, 1700])
  await page.click('.candidate-preview')
  await page.waitForSelector('.original-image dialog[open] .zoom-image', { visible: true })
  assert.deepEqual(await image('.original-image dialog[open] .zoom-image'), prepared)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.original-image dialog[open]', { hidden: true })
  assert.ok(await page.$eval('.save-original', el => el.getClientRects().length > 0), '关闭放大预览后仍可确认补传')
  assert.equal(uploads.length, 0)
  // Hold one real decode so cancelling during preparation is deterministic.
  await page.evaluate(() => {
   const decode = HTMLImageElement.prototype.decode
   HTMLImageElement.prototype.decode = async function () {
    HTMLImageElement.prototype.decode = decode
    await decode.call(this)
    await new Promise(resolve => { window.resumeOriginalDecode = resolve })
   }
  })
  await choose('small')
  await page.waitForFunction(() => !!window.resumeOriginalDecode)
  await page.click('.original-image .preparing button')
  await choose('invalid')
  await page.waitForSelector('.original-image [role=alert]')
  await page.evaluate(() => { window.resumeOriginalDecode(); return new Promise(requestAnimationFrame) })
  assert.equal(await page.$(preview), null)
  assert.equal(uploads.length, 0)
  await choose('large')
  assert.deepEqual(await image(preview), prepared)
  await button(page, '确认补传原图')
  await page.waitForFunction(() => document.querySelector('.original-image [role=alert]')?.textContent.includes('请重试'))
  assert.deepEqual(await image(preview), prepared)
  await button(page, '确认补传原图')
  assert.deepEqual(await image(stored), prepared)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector(input)
  await revealOriginal()
  assert.deepEqual(await image(stored), prepared)
  assert.equal(uploads.length, 2)
  assert.equal(uploads[0].type, uploads[1].type)
  assert.ok(uploads[0].bytes.equals(uploads[1].bytes), '重试应复用同一份优化图')
  assert.equal(uploads[1].type, prepared.type)
  assert.equal(uploads[1].bytes.length, prepared.size)
  assert.equal(reads, 2)
  assert.equal(sends.length, 0)
  console.info('错题原图补传', { original, prepared: prepared.size, reads, attempts: uploads.length })
 })
}
