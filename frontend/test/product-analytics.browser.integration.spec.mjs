import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, mkdirSync } from 'node:fs'

const base = process.env.PRODUCT_ANALYTICS_BROWSER_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !base || !executablePath
const api = async (path, token, body) => {
 const response = await fetch(`${base}/api${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) })
 const payload = await response.json(); return { status:response.status, data:payload.data || payload }
}
const login = async username => {
 const result=await api('/auth/login',null,{username,password:'analytics-check-only'})
 assert.equal(result.status,201);return result.data.accessToken
}

test('real student telemetry → database → admin dashboard, role isolation and responsive UI', { skip, timeout:90000 }, async () => {
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath,headless:true,args:['--no-sandbox']})
 try {
  const fixtures=JSON.parse(readFileSync('/private/tmp/xiangyang-product-analytics-check/fixtures.json','utf8'))
  const student=await login('usage-student'), admin=await login('usage-admin')
  for(const user of ['usage-student','usage-teacher','usage-parent','usage-regular']) {
   const token=await login(user);assert.equal((await api('/product-analytics/dashboard',token)).status,403)
  }
  assert.equal((await api('/product-analytics/dashboard')).status,401)
  const before=(await api('/product-analytics/dashboard?days=30',admin)).data
  const page=await browser.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewport({width:1440,height:1050})
  const isEvent=(request,action)=>request.url().endsWith('/product-analytics/events')&&request.method()==='POST'&&JSON.parse(request.postData()).action===action
  const views=[]
  page.on('request',request=>{if(isEvent(request,'question_viewed'))views.push(JSON.parse(request.postData()).questionId)})
  await page.evaluateOnNewDocument(token=>localStorage.setItem('xy-token',token),student)
  await page.goto(`${base}/student/wrong-book`,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('.question-row')
  await page.bringToFront()
  await new Promise(resolve=>setTimeout(resolve,1800))
  assert.deepEqual(views,[],'listing questions must not count as opening one')
  const openQuestion=async()=>{
   await page.click('.question-row')
   await page.waitForSelector('.notebook-detail-drawer [aria-label="关闭错题详情"]',{visible:true})
  }
  const eventResponse=page.waitForResponse(r=>isEvent(r.request(),'question_viewed'),{timeout:8000})
  await openQuestion()
  assert.equal((await eventResponse).status(),201)
  const questionId=Number(new URL(page.url()).searchParams.get('detail'))
  assert.ok(questionId>0)
  await page.click('.notebook-detail-drawer [aria-label="关闭错题详情"]')
  await page.waitForSelector('.notebook-detail-drawer',{hidden:true})
  await openQuestion()
  const aiVisit=page.waitForResponse(r=>isEvent(r.request(),'module_viewed')&&JSON.parse(r.request().postData()).module==='ai_coach')
  await page.goto(`${base}/student/ai-teacher`,{waitUntil:'domcontentloaded'})
  await aiVisit
  await new Promise(resolve=>setTimeout(resolve,500))
  assert.deepEqual(views,[questionId],'reopening the same question during one visit must count only once')
  const after=(await api('/product-analytics/dashboard?days=30',admin)).data
  assert.ok(after.modules[1].timing.seconds >= before.modules[1].timing.seconds + 1)
  assert.equal(after.modules[1].details,before.modules[1].details+1)
  assert.equal(after.modules[1].visits,before.modules[1].visits+1)
  assert.equal(after.modules[0].visits,before.modules[0].visits+1)
  assert.equal(after.modules[0].actions,before.modules[0].actions)
  // A failed telemetry request cannot log a student out or prevent viewing their questions.
  await page.setRequestInterception(true)
  page.on('request',req=>req.url().includes('/product-analytics/events')?req.abort('failed'):req.continue())
  await page.goto(`${base}/student/wrong-book`,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('.question-row')
  await openQuestion()
  assert.equal(await page.evaluate(()=>!!localStorage.getItem('xy-token')),true)
  await page.close()
  const view=await browser.newPage();view.on('pageerror',e=>errors.push(e.message))
  await view.evaluateOnNewDocument(token=>localStorage.setItem('xy-token',token),admin)
  await view.setViewport({width:1440,height:1050})
  await view.goto(`${base}/teacher/management`,{waitUntil:'domcontentloaded'})
  await view.waitForSelector('.actions a[href="/teacher/product-analytics"]')
  await view.click('.actions a[href="/teacher/product-analytics"]')
  await view.waitForSelector('.module-card')
  await view.waitForSelector('.test-flow-card')
  assert.match(await view.$eval('.test-flow-card', el => el.textContent), /测试中心路径/)
  await view.click('.filters button:nth-child(2)')
  await view.waitForFunction(()=>document.querySelector('.filters button:nth-child(2)')?.getAttribute('aria-pressed')==='true'&&document.querySelectorAll('.module-card').length===2)
  assert.match(await view.$eval('.overview',el=>el.textContent),/新增学生账号/)
  const customStart=before.trend[before.trend.length-10].date, customEnd=before.trend[before.trend.length-2].date
  await view.evaluate(({start,end})=>{
    const inputs=document.querySelectorAll('.date-range input')
    inputs[0].value=start;inputs[0].dispatchEvent(new Event('input',{bubbles:true}))
    inputs[1].value=end;inputs[1].dispatchEvent(new Event('input',{bubbles:true}))
  },{start:customStart,end:customEnd})
  await view.click('.date-range button[type=submit]')
  await view.waitForFunction(({start,end})=>document.querySelector('.data-note')?.textContent.includes(start+' 至 '+end),{},{start:customStart,end:customEnd})
  assert.equal(await view.$$eval('.trend-chart g[role=button]',nodes=>nodes.length),9)
  await view.$eval('.trend-chart g[role=button]',el=>el.focus());await view.keyboard.press('Enter')
  assert.equal(await view.$eval('.selected-day strong',el=>el.textContent),customStart)
  assert.match(await view.$eval('.module-card',el=>el.textContent),/3提问次数/)

  await view.waitForSelector('.user-options button')
  await view.type('.users-card input','usage-student')
  await view.click('.users-card form button')
  await view.waitForFunction(()=>document.querySelectorAll('.user-options button').length===1)
  await view.click('.user-options button')
  await view.waitForSelector('.personal-metrics')
  assert.match(await view.$eval('.user-detail',el=>el.textContent),/向 AI 教练提问/)
  assert.match(await view.$eval('.personal-metrics',el=>el.textContent),/3 次提问/)
  assert.equal(await view.$$eval('.record-scroll tbody tr',rows=>rows.length),4)
  await view.click('.trend-card .filters button:nth-child(3)')
  assert.match(await view.$eval('.selected-day',el=>el.textContent),/尚未开始采集/)
  await view.click('.trend-card .filters button:first-child')
  const output=process.env.PRODUCT_ANALYTICS_SCREENSHOTS || '/private/tmp/xiangyang-product-analytics-check'
  mkdirSync(output,{recursive:true})
  await view.$eval('.user-detail',el=>el.scrollIntoView())
  await view.screenshot({path:`${output}/user-detail.png`})
  await view.evaluate(()=>Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{}))))
  await view.$eval('.trend-chart g[role=button]',el=>el.blur())
  await view.setViewport({width:1440,height:1700})
  await view.$eval('.content-body',el=>{el.scrollTop=0;el.scrollLeft=0})
  await view.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  await view.screenshot({path:`${output}/desktop.png`,fullPage:true})
  const chart=await view.$('.trend-card');await chart.screenshot({path:`${output}/range-chart.png`})
  await view.reload({waitUntil:'domcontentloaded'});await view.waitForSelector('.module-card')
  let failDashboard=true
  await view.setRequestInterception(true)
  view.on('request',req=>failDashboard&&req.url().includes('/product-analytics/dashboard')?req.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'test unavailable'})}):req.continue())
  await view.click('.filters button:last-child')
  await view.waitForSelector('[role=alert]')
  assert.equal(await view.$('.overview'),null)
  failDashboard=false
  await view.click('[role=alert] button')
  await view.waitForSelector('.module-card')
  assert.deepEqual(errors,[])
  console.log(JSON.stringify({studentToAdmin:true,deduplicated:true,roleIsolation:true,wrongQuestionId:fixtures.wrongQuestionId}))
 } finally {await browser.close()}
})
