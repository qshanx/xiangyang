import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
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
  const layouts=[]
  for(const [width,height] of [[320,800],[390,844],[430,932],[1024,768],[1440,900]]){
   await page.setViewport({width,height})
   const layout=await page.evaluate(()=>{
    const refresh=[...document.querySelectorAll('button')].find(button=>button.textContent?.trim()==='刷新')
    const table=document.querySelector('.table-scroll')
    if(!(refresh instanceof HTMLButtonElement)||!(table instanceof HTMLElement))return null
    refresh.scrollIntoView({block:'center'})
    const bounds=refresh.getBoundingClientRect(),target=document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+bounds.height/2)
    const scrollable=table.scrollWidth>table.clientWidth
    table.scrollLeft=100
    const reached=table.scrollLeft>0
    table.scrollLeft=0
    const content=document.querySelector('.content-body')
    const verticalScroll=content instanceof HTMLElement && content.scrollHeight>content.clientHeight
    return {width:innerWidth,noPageOverflow:document.documentElement.scrollWidth<=innerWidth,refreshReachable:refresh.contains(target),verticalScroll,tableReachable:table.getBoundingClientRect().width>0,tableScrollable:!scrollable||reached,returnNavigation:!!document.querySelector('a[href="/teacher/management"]'),labelsVisible:document.body.innerText.includes('拍题自动定位')&&document.body.innerText.includes('拍题题目识别')}
   })
   assert.ok(layout,`统计页 ${width}px 未渲染主操作或数据表`)
   assert.ok(Object.entries(layout).every(([key,value])=>key==='width'||value),`统计页 ${width}px 布局检查失败：${JSON.stringify(layout)}`)
   layouts.push(layout)
   if(process.env.PHOTO_LATENCY_SCREENSHOT_DIR && (width===390||width===1440)){
    await mkdir(process.env.PHOTO_LATENCY_SCREENSHOT_DIR,{recursive:true})
    await page.evaluate(()=>{const content=document.querySelector('.content-body');if(content)content.scrollTop=0})
    await page.screenshot({path:join(process.env.PHOTO_LATENCY_SCREENSHOT_DIR,`admin-statistics-${width}-top.png`)})
    await page.evaluate(()=>document.querySelector('.table-scroll')?.scrollIntoView({block:'start'}))
    await page.screenshot({path:join(process.env.PHOTO_LATENCY_SCREENSHOT_DIR,`admin-statistics-${width}-table.png`)})
   }
   if(width<=430){
    await page.click('button[aria-label="打开导航"]')
    assert.ok(await page.evaluate(()=>{const link=document.querySelector('a[href="/teacher/management"]');return link instanceof HTMLAnchorElement&&!link.closest('[inert]')&&link.getBoundingClientRect().width>0}),`统计页 ${width}px 无法打开返回导航`)
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.querySelector('button[aria-label="打开导航"]')?.getAttribute('aria-expanded')==='false')
   }
  }
  console.log('ADMIN_STATISTICS_LAYOUT',JSON.stringify(layouts))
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
