import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
const base=process.env.LATENCY_TEST_BASE_URL,url=process.env.AI_METRICS_TEST_DATABASE_URL
const enabled=!!base&&!!url

test('browser send -> real controller -> model stream -> PostgreSQL links latency without changing the learning UI',{skip:!enabled,timeout:45000},async()=>{
 assert.equal(new URL(base).hostname,'127.0.0.1');assert.equal(new URL(url).hostname,'127.0.0.1')
 const {default:puppeteer}=await import('puppeteer-core')
 const {PrismaClient}=createRequire(new URL('../../backend/package.json',import.meta.url))('@prisma/client')
 const prisma=new PrismaClient({datasources:{db:{url}}})
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']})
 try{
  const page=await browser.newPage();page.setDefaultTimeout(10000);await page.setViewport({width:1440,height:1000})
  const errors=[],sends=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().endsWith('/action/stream'))sends.push(JSON.parse(r.postData()))})
  const click=async label=>{for(const b of await page.$$('button'))if(await b.evaluate((e,label)=>e.getClientRects().length&&e.textContent.trim()===label,label)){await b.click();return}throw new Error('missing button '+label)}
  await mkdir('/private/tmp/coach-latency-evidence',{recursive:true})
  await page.setContent('<html><body style="background:white;color:black;font:28px sans-serif"><p>分解因式 x² − 6x + 9</p><p>我的答案：(x + 3)²</p></body></html>')
  await page.screenshot({path:'/private/tmp/coach-latency-evidence/source.png'})
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','synthetic-acceptance'))
  await page.goto(base+'/student/wrong-book',{waitUntil:'networkidle0'});await click('上传错题')
  await (await page.waitForSelector('.dialog input[type=file]')).uploadFile('/private/tmp/coach-latency-evidence/source.png');await click('保存并开始辅导')
  await page.waitForSelector('.wrong-coach textarea')
  const completed=()=>page.waitForFunction(()=>!document.querySelector('.thinking')&&Array.from(document.querySelectorAll('.conversation .message.assistant')).at(-1)?.getAttribute('data-status')==='complete')
  await completed();await page.type('textarea[aria-label="给教练的消息"]','明白了');await click('发送');await completed()
  const trace=sends.findLast(s=>s.message==='明白了').traceId
  let rows=[]
  for(let i=0;i<40;i++){
   rows=await prisma.$queryRaw`SELECT operation, details, elapsed_ms, first_content_ms FROM ai_call_metrics WHERE details->>'traceId' = ${trace}`
   if(rows.length===3)break
   await new Promise(r=>setTimeout(r,50))
  }
  assert.deepEqual(rows.map(r=>r.operation).sort(),['guidance','wrongbook_client_guide','wrongbook_server_guide'])
  assert.ok(rows.every(r=>r.details.traceId===trace))
  const client=rows.find(r=>r.operation==='wrongbook_client_guide'),server=rows.find(r=>r.operation==='wrongbook_server_guide')
  assert.equal(client.details.messageKind,'acknowledgement');assert.ok(client.first_content_ms<client.elapsed_ms)
  assert.ok(server.details.acceptedMs<=server.details.contextReadyMs)
  assert.ok(server.details.contextReadyMs<=server.details.modelFirstContentMs)
  assert.ok(server.details.modelFirstContentMs<=server.details.firstDeltaMs)
  assert.ok(server.details.streamSaveMs>=0);assert.ok(server.details.finalSaveMs>=0)
  assert.ok(!JSON.stringify(rows).includes('明白了'))
  await page.screenshot({path:'/private/tmp/coach-latency-evidence/conversation.png',fullPage:true})
  console.log(JSON.stringify({traceId:trace,syntheticModel:true,rows}))
  assert.deepEqual(errors,[])
 }finally{await browser.close();await prisma.$disconnect()}
})
