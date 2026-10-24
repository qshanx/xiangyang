import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir } from 'node:fs/promises'
const enabled=process.env.WRONG_QUESTION_NATURAL_ACCEPTANCE==='1'
test('real HTTP + PostgreSQL: image entry, three streamed stages, stop/retry/reload and background collection', {skip:!enabled,timeout:90_000},async()=>{
 const {default:puppeteer}=await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']})
 const page=await browser.newPage();page.setDefaultTimeout(10_000)
 const errors=[];page.on('pageerror',error=>errors.push(error.message))
 const artifacts='/private/tmp/xiangyang-wrongbook-natural-conversation/docs/wrongbook-conversation/evidence';await mkdir(artifacts,{recursive:true})
 const click=async(label)=>{const handles=await page.$$('button');for(const button of handles)if(await button.evaluate((el,label)=>el.getClientRects().length>0&&el.textContent.trim()===label,label)){await button.click();return}throw new Error('missing button '+label)}
 try{
  await page.setViewport({width:1440,height:1000})
  await page.setContent('<html><body style="font:28px sans-serif;padding:30px;background:white;color:#222"><h2>完全平方公式</h2><p>分解因式：x² − 6x + 9</p><p>我的答案：(x + 3)²</p></body></html>')
  await page.screenshot({path:artifacts+'/source.png'})
  await page.evaluateOnNewDocument(()=>localStorage.setItem('xy-token','synthetic-acceptance'))
  await page.goto('http://127.0.0.1:55453/student/wrong-book',{waitUntil:'networkidle0'})
  await click('＋ 上传错题');assert.equal(await page.$eval('input[capture]',el=>el.getAttribute('capture')),'environment');assert.ok(await page.$('.picker-actions')); await (await page.waitForSelector('.dialog input[type=file]')).uploadFile(artifacts+'/source.png');await page.click('.image-picker img');await page.waitForSelector('dialog[open]');await click('关闭原图');await click('保存并开始辅导')
  await page.waitForSelector('.wrong-coach textarea');const coachUrl=page.url(),wrongId=Number(new URL(coachUrl).pathname.split('/').at(-1))
  assert.equal(await page.$('.app-main-layout > .sidebar'),null)
  await page.waitForSelector('.source-panel .preview');await page.click('.source-panel .preview');await page.waitForSelector('dialog[open]');await click('关闭原图')
  const send=async(text)=>{await page.type('textarea[aria-label="给教练的消息"]',text);await click('发送')}
  const complete=()=>page.waitForFunction(()=>!document.querySelector('.thinking')&&Array.from(document.querySelectorAll('.conversation .message.assistant')).at(-1)?.getAttribute('data-status')==='complete')
  await complete();assert.ok(await page.$('.learning-map .rich-copy'),'map starts automatically after upload')
  await page.type('textarea[aria-label="给教练的消息"]','未切步直接刷新草稿');await page.reload();await page.waitForFunction(()=>document.querySelector('textarea')?.value==='未切步直接刷新草稿');await page.$eval('textarea',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await send('请讲解原题');await page.waitForSelector('.thinking');await complete()
  await click('2费曼（可选）').catch(async()=>page.click('nav button:nth-child(2)'))
  await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'))
  await send('我会展开并检查中间项');await complete()
  await page.click('.phase-steps button:nth-child(3)');await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('变式练习'))
  await complete();await click('简单一点');await complete();assert.match(await page.$eval('.conversation',el=>el.textContent),/x\^2-4x\+4|如何分解因式/)
  await send('慢速回复测试');await page.waitForFunction(()=>document.querySelector('.conversation .message.assistant:last-of-type')?.textContent.includes('请先核对'))
  await page.type('textarea[aria-label="给教练的消息"]','这个草稿要保留')
  await page.click('.phase-steps button:nth-child(2)');await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'))
  await new Promise(r=>setTimeout(r,3000));assert.ok(await page.$('.message[data-status=stopped]'))
  await page.click('.phase-steps button:nth-child(3)');await page.waitForFunction(()=>document.querySelector('textarea')?.value==='这个草稿要保留')
  await page.reload();await page.waitForFunction(()=>document.querySelector('textarea[aria-label="给教练的消息"]')?.value==='这个草稿要保留')
  await page.$eval('textarea[aria-label="给教练的消息"]',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}))})
  // A stage change from another tab must not move a practice draft into teach-back.
  await page.type('textarea[aria-label="给教练的消息"]','练习阶段专属草稿')
  const other=await browser.newPage();await other.goto(coachUrl);await other.waitForSelector('.phase-steps button:nth-child(2)');await other.click('.phase-steps button:nth-child(2)');await page.bringToFront()
  await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'))
  assert.equal(await page.$eval('textarea',el=>el.value),'')
  await page.click('.phase-steps button:nth-child(3)');await page.waitForFunction(()=>document.querySelector('textarea')?.value==='练习阶段专属草稿');await other.close()
  await page.$eval('textarea',el=>{el.value='';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await send('断流测试');await page.waitForSelector('.message[data-status=failed]');await page.click('.phase-steps button:nth-child(2)');await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'));await page.click('.message[data-status=failed] .incomplete button');await complete();assert.match(await page.$eval('nav button[aria-current]',el=>el.textContent),/变式练习/)
  // Exercise image-only student answer through actual upload and streamed vision input.
  await (await page.$('.composer input[type=file]')).uploadFile(artifacts+'/source.png');await click('发送');await complete();assert.ok(await page.$('.message.user .original-image'))
  // Changing the chosen image after a failed reply is a new intent, even with identical text.
  await (await page.$('.composer input[type=file]')).uploadFile(artifacts+'/source.png');await send('断流换图');await page.waitForFunction(()=>!document.querySelector('.thinking')&&Array.from(document.querySelectorAll('.conversation .message.assistant')).at(-1)?.getAttribute('data-status')==='failed')
  await (await page.$('.composer input[type=file]')).uploadFile(artifacts+'/source.png');await send('断流换图');await complete()
  const imageState=await page.evaluate(async()=>await(await fetch('/api/acceptance/state')).json());const imageAnswers=imageState.find(row=>row.id===wrongId).coachingState.conversation.messages.filter(m=>m.role==='user'&&m.content==='断流换图');assert.equal(imageAnswers.length,2);assert.notEqual(imageAnswers[0].imageId,imageAnswers[1].imageId)
  await send('丢失确认');await page.waitForFunction(()=>!document.querySelector('.thinking')&&document.querySelector('textarea')?.value==='丢失确认');await click('发送');await complete();const saved=await page.evaluate(async()=>await(await fetch('/api/acceptance/state')).json());assert.equal(saved.find(row=>row.id===wrongId).coachingState.conversation.messages.filter(m=>m.role==='user'&&m.content==='丢失确认').length,1)
  await page.click('.phase-steps button:nth-child(2)');await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'))
  await send('下次我会展开并核对中间项。');await complete()
  await page.evaluate(()=>fetch('/api/acceptance/collect',{method:'POST'}));const collected=await page.evaluate(async()=>await(await fetch('/api/acceptance/state')).json());assert.equal(collected.find(row=>row.id===wrongId).coachingState.conversation.collection.status,'complete')
  await page.screenshot({path:artifacts+'/desktop.png',fullPage:true})
  await page.setViewport({width:390,height:844});await page.screenshot({path:artifacts+'/mobile.png',fullPage:true});assert.ok(await page.$eval('.input-row',el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0}),'mobile composer must remain visible');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  await send('离开页面前保留这份思路');await complete();await page.click('button[aria-label="返回错题本"]');await page.waitForFunction(()=>location.pathname==='/student/wrong-book')
  await page.goto(coachUrl);await page.waitForFunction(()=>document.querySelector('nav button[aria-current]')?.textContent.includes('费曼'))
  const finalState=await page.evaluate(async()=>await(await fetch('/api/acceptance/state')).json());const finalConversation=finalState.find(row=>row.id===wrongId).coachingState.conversation;assert.ok(finalConversation.messages.some(m=>m.role==='user'&&m.stage==='explain'&&m.content==='离开页面前保留这份思路'));assert.equal(finalConversation.completion,undefined,'leaving without a correct submitted variant is not completion');assert.deepEqual(errors,[])
 }catch(error){console.error('PAGE',page.url(),await page.$eval('body',el=>el.innerText));await page.screenshot({path:artifacts+'/failure.png',fullPage:true});throw error}finally{await browser.close()}
})
