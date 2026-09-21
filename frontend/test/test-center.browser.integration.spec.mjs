import test from 'node:test'
import assert from 'node:assert/strict'
const base=process.env.TEST_BASE_URL,chrome=process.env.CHROME_EXECUTABLE_PATH
const skip=!base||!chrome||!process.env.TEST_CENTER_BROWSER_FIXTURE

test('teacher upload/correct/dispatch → student answer → teacher review → student published result', {skip,timeout:120000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept())
 async function login(role){await page.evaluateOnNewDocument(r=>{localStorage.setItem('xy-token',r+'-fixture');localStorage.setItem('xy-role',r)},role);await page.setRequestInterception(true);page.removeAllListeners('request');page.on('request',r=>{const u=new URL(r.url());if(!u.pathname.startsWith('/api/')||u.pathname.includes('/test-center/'))return r.continue();const data=u.pathname==='/api/auth/me'?{activeRole:role,availableRoles:[role],id:1,name:'验收用户'}:u.pathname.endsWith('/account')?{username:'fixture',name:'验收用户',createdAt:'2026-09-20T00:00:00Z',accountStateVersion:'A'.repeat(43),capabilities:{},enrollment:{status:'unavailable'}}:[];return r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})});await page.goto(`${base}/${role}/test-center`,{waitUntil:'networkidle0'})}
 async function click(text){await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled).click(),text)}
 async function clickTab(text){await page.waitForFunction(t=>[...document.querySelectorAll('.tabs button')].some(b=>b.textContent.includes(t)&&!b.disabled),{},text);await page.evaluate(t=>[...document.querySelectorAll('.tabs button')].find(b=>b.textContent.includes(t)&&!b.disabled).click(),text)}
 async function waitText(text){await page.waitForFunction(t=>document.body.innerText.includes(t),{},text)}

 try{
  await page.setViewport({width:1360,height:960});await login('teacher');await click('＋ 上传试卷');await page.type('dialog[open] input','浏览器验收卷');await click('创建并上传');await page.waitForSelector('input[type=file]');
  const upload=await page.$('input[type=file]');await upload.uploadFile(process.env.TEST_CENTER_BROWSER_FIXTURE);await waitText('识别完成，请逐题核对');await click('确认无误');await page.$$eval('nav[aria-label="选择校对题目"] button',buttons=>buttons[1].click());await click('确认无误');await click('确认成卷');await waitText('已确认成卷，可以派发');await click('派发');await page.waitForSelector('dialog[open] select');await page.$eval('dialog[open] select',e=>{e.value=e.options[1].value;e.dispatchEvent(new Event('change',{bubbles:true}))});await waitText('已选 2 人');await page.$$eval('.member-list label',labels=>labels.find(l=>l.textContent.includes('不派发学生')).querySelector('input').click());await waitText('已选 1 人');await click('确认派发');await waitText('已派发给 1 位学生');
  await login('student');await click('进入测试');await waitText('答案已保存');await page.click('input[type=radio][value=B]');await page.type('textarea','我把两个一合起来');await waitText('答案已保存');await click('交卷');await waitText('已提交，等待老师复核');assert.equal(await page.evaluate(()=>document.body.innerText.includes('正确答案')),false)
  await login('teacher');await click('已派发测试');await click('复核作答');await click('AI 初评 / 重试');await waitText('AI 初评完成');await click('复核完成并公布成绩');await waitText('成绩已公布，错题已同步');
  await login('student');await clickTab('已完成');await click('查看结果');await waitText('总分 2.5');await waitText('两个一相加得到二');await waitText('已收录到');
  await page.screenshot({path:'/tmp/xiangyang-test-center-student-desktop.png',fullPage:true});await page.setViewport({width:390,height:844});await page.waitForFunction(()=>matchMedia('(max-width: 768px)').matches);if(await page.$('.sidebar-close'))await page.click('.sidebar-close');await page.waitForFunction(()=>!document.querySelector('.main-area')?.hasAttribute('inert') && (document.querySelector('.sidebar')?.getBoundingClientRect().right || 0) <= 1);await page.screenshot({path:'/tmp/xiangyang-test-center-student-mobile.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false)
  const wrongRole=await page.evaluate(async()=>{const r=await fetch('/api/teacher/test-center/papers',{headers:{Authorization:'Bearer student-fixture'}});return r.status});assert.equal(wrongRole,403)
  assert.deepEqual(errors,[])
 }catch(e){console.error('UI state:',await page.evaluate(()=>document.body.innerText));await page.screenshot({path:'/tmp/xiangyang-test-center-browser-failure.png',fullPage:true});throw e}finally{await browser.close()}
})
