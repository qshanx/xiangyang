import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const baseUrl=process.env.TEST_BASE_URL,chromeExecutablePath=process.env.CHROME_EXECUTABLE_PATH
const skipReason=!baseUrl||!chromeExecutablePath
async function clickButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value && getComputedStyle(button).display !== 'none'), {}, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value && getComputedStyle(item).display !== 'none')
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.click()
  }, label)
}

test('管理员调用统计在手机宽度展示样本、筛选空态和错误重试', { skip: skipReason, timeout: 20000 }, async () => {
 const { default: puppeteer }=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chromeExecutablePath,headless:true,args:['--no-sandbox']})
 try {
  const page=await browser.newPage();await page.setViewport({width:390,height:844})
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','statistics-browser-test'))
  let fail=false
  const traceId='d5286f7b-caa1-4b9e-9f50-550ceec3a113',queries=[]
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());if(!url.pathname.startsWith('/api/'))return void request.continue()
   let data={}
   if(url.pathname==='/api/auth/me')data={activeRole:'admin_super',availableRoles:['admin_super'],permissions:['*']}
   else if(url.pathname==='/api/ai-models/call-statistics'){
    queries.push(url.searchParams)
    if(fail)return void request.respond({status:503,contentType:'application/json',body:'{}'})
    data={asOf:new Date().toISOString(),options:[{operation:'recognition',modelCode:'glm-5.3-flash'},{operation:'photo_question_locate',modelCode:'glm-5.3-flash'},{operation:'photo_question_recognize',modelCode:'glm-5.3-flash'}],recent:[],groups:url.searchParams.get('days')==='1'?[]:[{operation:'recognition',modelCode:'glm-5.3-flash',route:'configured_endpoint',streaming:true,count:3,succeeded:2,failed:1,cancelled:0,averageMs:4000,p95Ms:8000,firstContentMs:300,firstContentSamples:2},{operation:'photo_question_locate',modelCode:'glm-5.3-flash',route:'configured_endpoint',streaming:false,count:1,succeeded:1,failed:0,cancelled:0,averageMs:1500,p95Ms:1500,firstContentMs:null,firstContentSamples:0},{operation:'photo_question_recognize',modelCode:'glm-5.3-flash',route:'configured_endpoint',streaming:false,count:1,succeeded:1,failed:0,cancelled:0,averageMs:2200,p95Ms:2200,firstContentMs:null,firstContentSamples:0}]}
    if(data.groups.length){
     data.groups[0].firstContentP95Ms=600
     data.recent=[{id:1,operation:'wrongbook_client_guide',modelCode:'acknowledgement',outcome:'success',elapsedMs:3000,firstContentMs:500,createdAt:new Date().toISOString(),details:{traceId,prepareMs:10,firstContentMs:500}}]
    }
   }
   void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${baseUrl}/teacher/tokens`,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.body.innerText.includes('66.7%'))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await page.waitForFunction(()=>document.body.innerText.includes('0.30 秒 / 0.60 秒')&&document.body.innerText.includes('短确认')&&document.body.innerText.includes('浏览器首次正文：0.50 秒'))
  assert.ok(await page.evaluate(()=>document.body.innerText.includes('拍题自动定位')&&document.body.innerText.includes('拍题题目识别')))
  await page.select('.filters label:nth-child(2) select','photo_question_locate')
  await page.waitForFunction(()=>document.body.innerText.includes('拍题自动定位'))
  assert.equal(queries.at(-1).get('operation'),'photo_question_locate')
  await clickButton(page,traceId)
  await page.waitForFunction(()=>document.body.innerText.includes('66.7%'))
  assert.equal(queries.at(-1).get('traceId'),traceId)
  assert.equal(queries.at(-1).has('model'),false)
  await page.select('.filters select','1');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
  fail=true;await clickButton(page,'刷新');await page.waitForFunction(()=>document.body.innerText.includes('暂时无法读取'))
  fail=false;await clickButton(page,'重试');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
 } catch (error) { await captureCoreFailure(browser, 'ai-call-statistics').catch(() => {}); throw error } finally {await browser.close()}
})
