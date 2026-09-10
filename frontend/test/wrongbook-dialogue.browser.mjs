import puppeteer from 'puppeteer-core'
import assert from 'node:assert/strict'
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']})
try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:390,height:844})
 const click=async text=>{await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===text&&!b.disabled),{},text);await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text).click(),text)}
 const snapshot=()=>page.evaluate(async()=>await(await fetch('http://127.0.0.1:5328/student/wrong-questions/7/coaching')).json())
 await page.goto('http://127.0.0.1:5327/test/fixtures/wrongbook-feedback.html');await page.waitForFunction(()=>document.querySelector('.learning-map')?.textContent.includes('怎样检查'));await click('针对这里练一下')
 await page.waitForSelector('[aria-label="对话练习进度"]');await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.fonts.check('16px KaTeX_Main')));await page.waitForFunction(()=>document.querySelector('.messages')?.textContent.includes('第 1 道'))
 assert.doesNotMatch(JSON.stringify(await snapshot()),/rubric|"answer":"不能"/)
 await page.reload();await page.waitForSelector('[aria-label="对话练习进度"]');await click('暂停练习');await page.waitForFunction(()=>document.body.textContent.includes('练习已暂停'));await click('继续练习')
 await page.type('#coach-message','失败测试');await click('发送');await page.waitForFunction(()=>document.querySelector('.error-bar'))
 assert.equal((await snapshot()).dialoguePending.message,'失败测试')
 await page.reload();await page.waitForFunction(()=>document.querySelector('#coach-message')?.value==='失败测试');await click('重试练习请求')
 await page.waitForFunction(()=>document.querySelector('.messages')?.textContent.includes('第 2 道'));assert.equal((await snapshot()).dialoguePractice.rounds[0].responses.length,1)
 await page.type('#coach-message','中间项不同');await click('发送');await page.waitForFunction(()=>document.querySelector('[aria-label="对话练习进度"]')?.textContent.includes('1/2'));assert.equal((await snapshot()).dialoguePractice.status,'active');await page.type('#coach-message','中间项不同');await click('发送');await page.waitForFunction(()=>document.querySelector('[aria-label="对话练习进度"]')?.textContent.includes('本次检验通过'))
 const result=await snapshot();assert.equal(result.phase,'guide');assert.equal(result.dialoguePractice.status,'complete');assert.equal(result.dialoguePractice.rounds.length,3)
 await page.reload();await page.waitForFunction(()=>document.body.textContent.includes('本次检验通过'))
 for(const width of [320,390,1280]){await page.setViewport({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 assert.deepEqual(errors,[]);console.log('PASS dialogue: start, refresh, pause/resume, failed answer persisted, reload retry, targeted follow-up, completion and unchanged variant phase; widths 320/390/1280')
}finally{await browser.close()}
