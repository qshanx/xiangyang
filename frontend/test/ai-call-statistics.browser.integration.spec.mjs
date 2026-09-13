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
  await page.setRequestInterception(true);page.on('request',request=>{
   const url=new URL(request.url());if(!url.pathname.startsWith('/api/'))return void request.continue()
   let data={}
   if(url.pathname==='/api/auth/me')data={activeRole:'admin_super',availableRoles:['admin_super'],permissions:['*']}
   else if(url.pathname==='/api/ai-models/call-statistics'){
    if(fail)return void request.respond({status:503,contentType:'application/json',body:'{}'})
    data={asOf:new Date().toISOString(),options:[{operation:'recognition',modelCode:'glm-5.3-flash'}],recent:[],groups:url.searchParams.get('days')==='1'?[]:[{operation:'recognition',modelCode:'glm-5.3-flash',route:'configured_endpoint',streaming:true,count:3,succeeded:2,failed:1,cancelled:0,averageMs:4000,p95Ms:8000,firstContentMs:300,firstContentSamples:2}]}
   }
   void request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
  })
  await page.goto(`${baseUrl}/teacher/tokens`,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.body.innerText.includes('66.7%'))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await page.select('.filters select','1');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
  fail=true;await clickButton(page,'刷新');await page.waitForFunction(()=>document.body.innerText.includes('暂时无法读取'))
  fail=false;await clickButton(page,'重试');await page.waitForFunction(()=>document.body.innerText.includes('暂无调用记录'))
 } catch (error) { await captureCoreFailure(browser, 'ai-call-statistics').catch(() => {}); throw error } finally {await browser.close()}
})
