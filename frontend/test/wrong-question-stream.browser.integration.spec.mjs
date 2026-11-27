import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'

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
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS')
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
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
  await page.setViewport({width:1440,height:1000})
  await page.evaluateOnNewDocument((streamUrl,fastTimeout)=>{
   localStorage.setItem('xy-token','synthetic-stream-test')
   const nativeFetch=window.fetch.bind(window)
   window.fetch=(url,init)=>nativeFetch(String(url).endsWith('/coaching/action/stream')?streamUrl:url,init)
   if(fastTimeout){const timer=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>timer(fn,ms===105000?300:ms,...args)}
  },streamUrl,!!options.timeout)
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
