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
await mkdir(resolve(root, '.runtime/photo-latency-benchmark'), { recursive: true })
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
  for (const sample of samples) for (let attempt=1;attempt<=3;attempt++) {
    const page=await browser.newPage(), image=await readFile(sample.file), errors=[]
    let imageGets=0
    const batch={id:randomUUID(),revision:1,contractVersion:2,mode:'collect',collectionStyle:'batch',acquisitionStatus:'collecting',status:'draft',pages:[],candidates:[]}
    await page.setViewport({width:1440,height:900});page.setDefaultTimeout(20000)
    await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token',`test.${btoa(JSON.stringify({sub:101,activeRole:'student'}))}.signature`);localStorage.setItem('xy-role','student');sessionStorage.setItem('xy-photo-timing','1')})
    page.on('pageerror',e=>errors.push(e.message))
    await page.setRequestInterception(true)
    page.on('request',async request=>{
      const url=new URL(request.url()),path=url.pathname
      if (url.origin!==base && !['blob:','data:'].includes(url.protocol)) return request.abort()
      if (!path.startsWith('/api/')) return request.continue()
      const reply=async(data,delay=0,status=200)=>{if(delay)await new Promise(r=>setTimeout(r,delay));return request.respond({status,contentType:'application/json',body:JSON.stringify({code:200,data})})}
      if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
      if(path==='/api/student/wrong-question-notebooks')return reply([])
      if(path.endsWith('/batches') && request.method()==='POST')return reply(batch,sample.delay[0],201)
      if(path.endsWith('/pages') && request.method()==='POST'){
        batch.pages.push({id:randomUUID(),order:0,width:sample.width,height:sample.height});batch.revision++
        return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id },sample.delay[1],201)
      }
      if(path.endsWith('/image')){imageGets++;await new Promise(r=>setTimeout(r,sample.delay[2]));return request.respond({status:200,contentType:sample.type,body:image})}
      if(path.endsWith('/presentation'))return reply(batch)
      return reply({items:[],nextOffset:null})
    })
    let result={label,sample:sample.name,attempt,environment:'controlled-http-replay-not-production',injectedDelayMs:sample.delay}
    try {
      await page.goto(base+'/student/photo-study?mode=collect',{waitUntil:'networkidle0'})
      const input=await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      const start=performance.now();await input.uploadFile(sample.file)
      await page.waitForFunction(()=>{const img=document.querySelector('.capture-pages .region-stage img'),button=document.querySelector('.capture-recognize');return img?.complete&&img.naturalWidth>0&&button&&!button.disabled})
      result={...result,outcome:'success',previewReadyMs:Math.round(performance.now()-start),imageGets,timings:await page.evaluate(()=>window.__xiangyangPhotoTimings||[]),errors}
    } catch(error){result={...result,outcome:'failed',imageGets,error:error.message,errors}}
    results.push(result);console.log(JSON.stringify({...result,timings:undefined}));await page.close()
  }
} finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
await writeFile(resolve(root,`.runtime/photo-latency-benchmark/${label}.json`),JSON.stringify({label,results},null,2))
