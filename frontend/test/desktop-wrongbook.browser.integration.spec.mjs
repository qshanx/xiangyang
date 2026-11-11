import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
test('电脑端错题本保留入口', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width:1440, height:1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'desktop-book-fixture'))
    let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/wrong-questions' && fail) return void r.respond({ status:503, contentType:'application/json', body:JSON.stringify({message:'测试断网'}) })
      const data = path === '/api/auth/me' ? { activeRole:'student', availableRoles:['student'] } : path === '/api/student/wrong-question-notebooks' ? [{id:1,name:'数学',count:0}] : []
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('.page-message[role=alert]', {visible:true})
    fail = false
    await page.click('.page-message button')
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    for (const width of [1024,1440]) {
    await page.setViewport({width,height:1000})
    assert.equal(await page.$eval('.mobile-book-overview', e => getComputedStyle(e).display), 'none')
    await page.waitForSelector('.book-toolbar .upload', {visible:true})
    assert.equal(await page.$$eval('.statuses button', els => els.filter(e => e.getBoundingClientRect().width > 0).length), 4)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 桌面无横向溢出`)
    }
  } finally { await browser.close() }
})
