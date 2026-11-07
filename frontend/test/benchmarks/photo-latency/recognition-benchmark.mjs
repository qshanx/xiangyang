import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
const root = process.cwd(), require = createRequire(resolve(root, 'frontend/package.json'))
const puppeteer = require('puppeteer-core')
const label = process.argv[2] || 'baseline'
if (!/^[a-z0-9-]+$/.test(label)) throw Error('invalid benchmark label')
if (label.includes('combined')) throw Error('组合采集已停用，不能将分步流式结果标为组合实验')
await mkdir(resolve(root, '.runtime/photo-latency-benchmark'), { recursive: true })
const streamEnabled = label.includes('stream'), combined = label.includes('combined')
const width = Number(process.env.PHOTO_BENCH_WIDTH || 1440), attempts = Number(process.env.PHOTO_BENCH_ATTEMPTS || 3)
if (![390,1440].includes(width) || !Number.isInteger(attempts) || attempts < 1 || attempts > 3) throw Error('invalid benchmark dimensions/count')
const runs = new Map()
const candidateCards = batch => Array.from({length:batch.expectedQuestions},(_,index)=>({
  id:`candidate-${index+1}`,revision:1,selected:true,status:'source_ready',wrongQuestionId:null,sessionId:null,error:null,verification:null,regions:[],
  source:{kind:'whole_page',pageId:batch.pages[0].id,questionKey:`q${index+1}`,questionNo:String(index+1)},
  card:{title:`第 ${index+1} 题：计算 $1+1$。`,type:'fill_blank',subject:'数学',userAnswer:'3',options:[]},
  review:{model:{verdict:'wrong',correctAnswer:'2',analysis:'1+1=2'},current:{verdict:'wrong',correctAnswer:'2',analysis:'1+1=2'},decision:'pending'},
}))
const complete = batch => {batch.candidates=candidateCards(batch);batch.revision++;batch.pages[0].agent={status:'ready',requestId:'fixture',deadlineAt:new Date().toISOString(),message:null};return batch}
const samples = [
  { name: 'synthetic-three', file: resolve(root, 'frontend/test/benchmarks/photo-latency/synthetic-three.png'), width: 1200, height: 1500, type: 'image/png', delay: [1504,4031,1795] },
  { name: 'grade10-weekly', file: process.env.PHOTO_BENCH_ORIGINAL || '/Users/daoer/Downloads/高一数学周测试卷原图.jpg', width: 1280, height: 1707, type: 'image/jpeg', delay: [2137,6620,2314] },
]
const sampleManifest = JSON.parse(await readFile(resolve(root, 'frontend/test/benchmarks/photo-latency/samples.json'), 'utf8'))
for (const sample of samples) {
  const expected = sampleManifest.samples.find(item => item.id === sample.name)
  if (createHash('sha256').update(await readFile(sample.file)).digest('hex') !== expected.sha256) throw Error(`Sample fingerprint mismatch: ${sample.name}`)
}
const dist = resolve(root, 'frontend/dist'), mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2' }
const server = createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(pathname.endsWith('/transcribe/stream')) {
      const run=runs.get(pathname), timers=[]
      if(!run){res.statusCode=404;res.end();return}
      let commandText='';for await(const chunk of req) commandText+=chunk
      const command=JSON.parse(commandText), serviceDelay=command.endAcquisition?50:0
      if(command.endAcquisition){run.batch.acquisitionStatus='ended';run.batch.revision++}
      res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-store');res.flushHeaders()
      const send=(event,value)=>res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
      const titles=candidateCards(run.batch).map(item=>item.card.title)
      timers.push(setTimeout(()=>send('delta',{content:titles[0]}),2000+serviceDelay))
      timers.push(setTimeout(()=>send('delta',{content:titles.join('\n\n')}),run.total-1000+serviceDelay))
      timers.push(setTimeout(()=>{send('done',complete(run.batch));res.end()},run.total+serviceDelay))
      res.once('close',()=>timers.forEach(clearTimeout));return
    }
    let target = resolve(dist, '.'+pathname)
    if (!target.startsWith(dist+'/')) throw Error('outside static root')
    if (!extname(target)) target = resolve(dist,'index.html')
    res.setHeader('Content-Type',mime[extname(target)] || 'application/octet-stream'); res.end(await readFile(target))
  } catch { res.statusCode=404;res.end() }
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const base = `http://127.0.0.1:${server.address().port}`, results=[]
const browser = await puppeteer.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox'] })
try {
  for (const sample of samples) for (let attempt=1;attempt<=attempts;attempt++) {
    const page=await browser.newPage(), image=await readFile(sample.file), errors=[]
    let imageGets=0, collectCalls=0
    const batch={id:randomUUID(),revision:1,contractVersion:2,mode:'collect',collectionStyle:'batch',acquisitionStatus:'collecting',status:'draft',pages:[],candidates:[]}
    batch.expectedQuestions=sample.name==='synthetic-three'?3:9
    const acquisitionDelay=sample.name==='synthetic-three'?1520:2273,total=sample.name==='synthetic-three'?5630:14020
    await page.setViewport({width,height:900});page.setDefaultTimeout(20000)
    await page.evaluateOnNewDocument(({streamEnabled,combined})=>{localStorage.setItem('xy-token',`test.${btoa(JSON.stringify({sub:101,activeRole:'student'}))}.signature`);localStorage.setItem('xy-role','student');sessionStorage.setItem('xy-photo-timing','1');if(streamEnabled)sessionStorage.setItem('xy-photo-stream-preview',combined?'combined':'1')},{streamEnabled,combined})
    page.on('pageerror',e=>errors.push(e.message))
    await page.setRequestInterception(true)
    page.on('request',async request=>{
      const url=new URL(request.url()),path=url.pathname
      if (url.origin!==base && !['blob:','data:'].includes(url.protocol)) return request.abort()
      if (!path.startsWith('/api/')) return request.continue()
      if(path.endsWith('/transcribe/stream'))return request.continue()
      const reply=async(data,delay=0,status=200)=>{if(delay)await new Promise(r=>setTimeout(r,delay));return request.respond({status,contentType:'application/json',body:JSON.stringify({code:200,data})})}
      if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
      if(path==='/api/student/wrong-question-notebooks')return reply([])
      if(path.endsWith('/batches') && request.method()==='POST')return reply(batch,sample.delay[0],201)
      if(path.endsWith('/pages') && request.method()==='POST'){
        batch.pages.push({id:randomUUID(),order:0,width:sample.width,height:sample.height});batch.revision++
        runs.set(`/api/student/photo-study/pages/${batch.pages[0].id}/transcribe/stream`,{batch,total})
        return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id },10,201)
      }
      if(path.endsWith('/image')){imageGets++;await new Promise(r=>setTimeout(r,sample.delay[2]));return request.respond({status:200,contentType:sample.type,body:image})}
      if(path.endsWith('/presentation'))return reply(batch)
      if(path.endsWith('/acquisition')){batch.acquisitionStatus='ended';batch.revision++;return reply(batch,acquisitionDelay)}
      if(path.endsWith('/transcribe')){await new Promise(r=>setTimeout(r,total));return reply(complete(batch))}
      if(path.endsWith('/collect')||path.endsWith('/save'))collectCalls++
      return reply({items:[],nextOffset:null})
    })
    let result={label,sample:sample.name,attempt,environment:'controlled-sse-synthetic-output-not-model-benchmark',evaluator:'visible-content-v2',width,fixtureQuestions:batch.expectedQuestions,acquisitionDelayMs:acquisitionDelay,totalResponseDelayMs:total,firstCardDelayMs:2000,combinedAcquisition:combined,assumedAcquisitionServiceMs:combined?50:null}
    try {
      await page.goto(base+'/student/photo-study?mode=collect',{waitUntil:'networkidle0'})
      const input=await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await input.uploadFile(sample.file)
      await page.waitForFunction(()=>{const img=document.querySelector('.capture-pages .region-stage img'),button=document.querySelector('.capture-recognize');return img?.complete&&img.naturalWidth>0&&button&&!button.disabled})
      const start=performance.now();await page.click('.capture-recognize')
      await page.waitForFunction(()=>{
        const node=document.querySelector('.photo-transcription-preview > div > p')||document.querySelector('.whole-page-review .question-preview .rich-question')
        if(!node?.textContent.includes('1+1'))return false
        const r=node.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
        return r.top>=0&&r.bottom<=innerHeight&&r.width>0&&!!hit&&node.contains(hit)
      })
      const firstContentMs=Math.round(performance.now()-start)
      await page.waitForFunction(count=>document.querySelector('.collection-progress')?.textContent.includes(`待处理 ${count} 道`)&&!document.querySelector('[aria-label="整页识别进度"]'),{},batch.expectedQuestions)
      result={...result,outcome:'success',firstContentMs,completeMs:Math.round(performance.now()-start),imageGets,collectCalls,timings:await page.evaluate(()=>window.__xiangyangPhotoTimings||[]),errors}
    } catch(error){result={...result,outcome:'failed',imageGets,error:error.message,errors}}
    results.push(result);console.log(JSON.stringify({...result,timings:undefined}));await page.close()
  }
} finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
await writeFile(resolve(root,`.runtime/photo-latency-benchmark/${label}.json`),JSON.stringify({label,results},null,2))
