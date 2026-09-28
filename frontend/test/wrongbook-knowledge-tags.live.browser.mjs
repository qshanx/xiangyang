// Called by the PostgreSQL HTTP fixture; student requests go to its real Nest app.
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const { KNOWLEDGE_UI_BASE: base, KNOWLEDGE_API_BASE: api, KNOWLEDGE_TEST_TOKEN: token, KNOWLEDGE_WRONG_ID: id, CHROME_EXECUTABLE_PATH } = process.env
assert.ok(base && api && token && id && CHROME_EXECUTABLE_PATH)
assert.equal(new URL(api).hostname, '127.0.0.1')
const browser = await puppeteer.launch({ executablePath: CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(value => localStorage.setItem('xy-token', value), token)
  await page.setRequestInterception(true)
  page.on('request', async request => {
    const url = new URL(request.url())
    if (!url.pathname.startsWith('/api/')) return void request.continue()
    if (url.pathname === '/api/auth/me') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { activeRole: 'student', availableRoles: ['student'] } }) })
    try {
      const response = await fetch(api + url.pathname.slice(4) + url.search, { method: request.method(), headers: { Authorization: `Bearer ${token}`, 'Content-Type': request.headers()['content-type'] || 'application/json' }, ...(request.postData() ? { body: request.postData() } : {}) })
      const type = response.headers.get('content-type') || ''
      const body = type.startsWith('image/') ? Buffer.from(await response.arrayBuffer()) : JSON.stringify({ code: response.status, data: await response.json() })
      await request.respond({ status: response.status, contentType: type, body })
    } catch { await request.respond({ status: 502, body: 'fixture transport unavailable' }) }
  })
  for (const width of [390, 1440]) {
    await page.setViewport({ width, height: 900 })
    await page.goto(`${base}/student/wrong-book?book=list&status=pending`)
    await page.waitForSelector('.question-row', { visible: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.screenshot({ path: `/tmp/wrongbook-tags-real-db-${width}.png`, fullPage: false })
  }
  await page.setViewport({ width: 390, height: 844 })
  await page.goto(`${base}/student/wrong-book?book=list&status=pending&detail=${id}`)
  await page.waitForSelector('[data-testid=edit-knowledge-tags]:not([disabled])', { visible: true })
  await page.click('[data-testid=edit-knowledge-tags]')
  await page.$eval('[aria-label="编辑知识点标签"]', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.type('[aria-label="编辑知识点标签"]', '浏览器保存标签')
  await page.click('[data-testid=save-knowledge-tags]')
  await page.waitForFunction(() => !document.querySelector('[data-testid=save-knowledge-tags]') && document.querySelector('.knowledge-tag-editor')?.textContent.includes('浏览器保存标签'))
  await page.reload()
  await page.waitForFunction(() => document.querySelector('.knowledge-tag-editor')?.textContent.includes('浏览器保存标签'))
  await page.waitForFunction(() => {
    const rect = document.querySelector('.notebook-detail-drawer')?.getBoundingClientRect()
    return rect && Math.abs(rect.left) < 1 && Math.abs(rect.right - innerWidth) < 1
  })
  await page.screenshot({ path: '/tmp/wrongbook-tags-real-db-detail.png', fullPage: false })
  console.log('Real student API + PostgreSQL browser save/reload passed at 390/1440 widths')
} finally { await browser.close() }
