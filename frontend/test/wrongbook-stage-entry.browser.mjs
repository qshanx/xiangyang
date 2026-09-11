import puppeteer from 'puppeteer-core'
import assert from 'node:assert/strict'
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({width:1440,height:960})
  await page.goto('http://127.0.0.1:5327/test/fixtures/wrongbook-feedback.html')
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(b => b.textContent.includes(text) && !b.disabled), {}, text)
    await page.evaluate(text => [...document.querySelectorAll('button')].find(b => b.textContent.includes(text) && !b.disabled).click(), text)
  }
  await page.waitForSelector('.conversation')
  await click('学习地图')
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('中间项'))
  await click('继续下一步')
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('为什么中间项是负的'))
  await click('继续下一步')
  await page.waitForSelector('[aria-label="练习题卡"]')
  await click('继续下一步')
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('下次你会怎样检查'))
  await page.reload()
  await page.waitForFunction(() => document.querySelector('[aria-current="step"]')?.textContent.includes('反思'))
  for (const width of [375,844,1440]) {
    await page.setViewport({width,height:960})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.screenshot({path:'/tmp/wrongbook-stage-entry.png',fullPage:true})
  assert.deepEqual(errors, [])
  console.log('PASS: automatic stage questions, practice entry, review entry, reload recovery, widths 375/844/1440')
} finally { await browser.close() }
