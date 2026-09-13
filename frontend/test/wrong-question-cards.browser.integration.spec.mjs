import {test} from 'node:test'
import assert from 'node:assert/strict'
const enabled=process.env.WRONG_QUESTION_NATURAL_ACCEPTANCE==='1'
test('错题本题卡可点选提交，刷新保留作答且聊天仍能继续',{skip:!enabled,timeout:60000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
 const page=await browser.newPage();page.setDefaultTimeout(6000);await page.setViewport({width:1440,height:1000})
 const click=async(text)=>{for(const b of await page.$$('button'))if(await b.evaluate((e,t)=>e.getClientRects().length&&!e.disabled&&e.textContent.trim()===t,text)){await b.click();return}throw new Error('Missing button '+text)}
 try{
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','synthetic-acceptance'))
  await page.goto('http://127.0.0.1:55453/student/wrong-book',{waitUntil:'networkidle0'});await click('＋ 上传错题')
  await (await page.waitForSelector('.dialog input[type=file]')).uploadFile('/private/tmp/wrongbook-linear-real-test.png');await click('保存并开始辅导')
  await page.waitForSelector('.learning-map[data-status=complete]')
  await page.type('textarea[aria-label="给教练的消息"]','选择题卡测试');await click('发送')
  await page.waitForSelector('[aria-label="练习题卡"] input[value="B"]')
  assert.equal(await page.$$eval('[aria-label="练习题卡"] input[type=radio]',es=>es.length),4)
  await page.click('[aria-label="练习题卡"] input[value="B"]');await page.reload();await page.waitForSelector('[aria-label="练习题卡"] input[value="B"]');assert.equal(await page.$eval('[aria-label="练习题卡"] input[value="B"]',e=>e.checked),true);await click('提交答案')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已收到题卡答案 B'))
  await page.reload();await page.waitForSelector('[aria-label="练习题卡"]');assert.ok(await page.$eval('[aria-label="练习题卡"]',e=>e.textContent.includes('已作答')))
  assert.equal(await page.$eval('[aria-label="练习题卡"] input[value="B"]',e=>e.checked),true)
  assert.doesNotMatch(await page.$eval('.conversation',e=>e.textContent),/AI_COACH_QUESTION|AI_COACH_ANSWER/)
  await page.type('textarea[aria-label="给教练的消息"]','填空题卡测试');await click('发送')
  await page.waitForSelector('[aria-label="题卡答案"]');await page.type('[aria-label="题卡答案"]','42');await page.reload();await page.waitForSelector('[aria-label="题卡答案"]');assert.equal(await page.$eval('[aria-label="题卡答案"]',e=>e.value),'42');await click('提交答案')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('已收到题卡答案 42'))
  // The model may repeat its own question ID; the message identity must keep cards separate.
  for(let n=0;n<2;n++){await page.type('textarea[aria-label="给教练的消息"]','选择题卡测试');await click('发送');await page.waitForFunction(count=>document.querySelectorAll('[aria-label="练习题卡"]').length===count,{},3+n)}
  const cards=await page.$$('[aria-label="练习题卡"]');await (await cards.at(-1).$('input[value="B"]')).click();await click('提交答案')
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.equal(await cards[2].evaluate(e=>e.textContent.includes('已作答')),false)
  assert.equal(await cards[3].evaluate(e=>e.textContent.includes('已作答')),true)
  // Two stale windows submit the same unanswered card; one answer is saved.
  await page.type('textarea[aria-label="给教练的消息"]','选择题卡测试');await click('发送');await page.waitForFunction(()=>document.querySelectorAll('[aria-label="练习题卡"]').length===5)
  const other=await browser.newPage();await other.goto(page.url(),{waitUntil:'domcontentloaded',timeout:8000});await other.waitForSelector('[aria-label="练习题卡"]')
  await (await (await other.$$('[aria-label="练习题卡"]')).at(-1).$('input[value="B"]')).click()
  await page.bringToFront();await (await (await page.$$('[aria-label="练习题卡"]')).at(-1).$('input[value="B"]')).click();await click('提交答案');await page.waitForFunction(()=>!document.querySelector('.thinking'))
  await other.bringToFront();await (await (await other.$$('[aria-label="练习题卡"]')).at(-1).$('button')).click();await other.waitForFunction(()=>!document.querySelector('.thinking'));await other.close()
  await page.reload();await page.waitForSelector('[aria-label="练习题卡"]')
  assert.equal(await page.$$eval('.message.user',es=>es.filter(e=>e.textContent.trim()==='我的选择：B').length),3)
  await page.type('textarea[aria-label="给教练的消息"]','损坏题卡测试');await click('发送')
  await page.waitForFunction(()=>document.querySelector('.conversation')?.textContent.includes('题卡暂未生成完整'))
  assert.doesNotMatch(await page.$eval('.conversation',e=>e.textContent),/AI_COACH_QUESTION|not-json/)
  await page.type('textarea[aria-label="给教练的消息"]','还能正常追问');await click('发送')
  await page.waitForFunction(()=>!document.querySelector('.thinking'))
  assert.ok(await page.$eval('textarea[aria-label="给教练的消息"]',e=>!e.disabled))

 }finally{await browser.close()}
})
