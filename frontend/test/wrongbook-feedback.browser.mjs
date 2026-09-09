import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width:390,height:844});
 await page.goto('http://127.0.0.1:5327/test/fixtures/wrongbook-feedback.html');
 await page.waitForFunction(()=>document.querySelector('.learning-map')?.textContent.includes('怎样检查'));
 await page.waitForFunction(()=>!document.querySelector('.thinking'));
 await page.type('textarea[placeholder="哪里不懂，直接问…"]','常数项是什么？');await page.keyboard.press('Enter');
 await page.waitForSelector('[aria-label="正在回复"]');
 const partial=await page.$eval('[aria-label="正在回复"]',el=>el.innerText);assert.match(partial,/没有字母/);assert.doesNotMatch(partial,/\$|\^/);
 await page.waitForFunction(()=>!document.querySelector('[aria-label="正在回复"]'));
 assert.equal(await page.$eval('textarea[placeholder="哪里不懂，直接问…"]',el=>el.value),'');
 const saved=await page.evaluate(async()=>await (await fetch('http://127.0.0.1:5328/student/wrong-questions/7/coaching')).json());
 assert.equal(saved.messages.length,2);assert.match(saved.messages[1].content,/\$9=3\^2\$/);
 await page.reload();await page.waitForFunction(()=>document.querySelector('.messages')?.textContent.includes('没有字母'));
 assert.equal(await page.$$eval('.message.user',els=>els.length),1);
 await page.type('textarea[placeholder="哪里不懂，直接问…"]','断流测试');await page.keyboard.press('Enter');await page.waitForSelector('[aria-label="正在回复"]');
 await page.waitForFunction(()=>!document.querySelector('[aria-label="正在回复"]'));
 assert.equal(await page.$eval('textarea[placeholder="哪里不懂，直接问…"]',el=>el.value),'断流测试');
 const after=await page.evaluate(async()=>await (await fetch('http://127.0.0.1:5328/student/wrong-questions/7/coaching')).json());assert.deepEqual(after.messages,saved.messages);
 for(const width of [320,390,1280]){await page.setViewport({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await page.setViewport({width:390,height:844});await page.screenshot({path:'../artifacts/wrongbook-feedback/stream-mobile.png',fullPage:true});assert.deepEqual(errors,[]);console.log('PASS: streamed partial text, completed formula, persisted conversation, refresh, interrupted input retention, no partial save; widths 320/390/1280')
} finally {await browser.close()}
