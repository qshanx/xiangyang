import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for (const existing of [false, true]) test(`source page order ${existing ? 'locked after recognition with region reading order retained' : 'editable before recognition'}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'order-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: existing ? 'ended' : 'collecting', status: 'draft', pages: Array.from({ length: existing ? 1 : 2 }, (_, n) => ({ id: `p${n + 1}`, order: n, width: 100, height: 100 })), candidates: existing ? [{ id: 'c1', revision: 1, status: 'needs_review', selected: true, wrongQuestionId: null, card: { title: '原题缺必要图表', type: 'short_answer', options: [], userAnswer: '' }, recognitionEvidence: { complete: false, missing: ['必要图表'], answerStatus: 'not_provided', source: 'image' }, regions: [{ pageId: 'p1', role: 'stem', rect: { x: 0, y: 0, width: 100, height: 50 } }, { pageId: 'p1', role: 'material', rect: { x: 0, y: 50, width: 100, height: 50 } }] }] : [] }
 const pageOrders = [], regionOrders = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/pages/reorder')) { const ids = JSON.parse(request.postData()).pageIds; pageOrders.push(ids); batch.pages = ids.map((id, order) => ({ ...batch.pages.find(item => item.id === id), order })); batch.revision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = JSON.parse(request.postData()).action === 'resume' ? 'collecting' : 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/pages') && request.method() === 'POST') { batch.pages.push({ id: 'p2', order: 1, width: 100, height: 100 }); batch.revision++; return reply(batch) }
   if (path.includes('/candidates/') && request.method() === 'PATCH') { const regions = JSON.parse(request.postData()).patch.regions; regionOrders.push(regions); batch.candidates[0].regions = regions; batch.candidates[0].revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/order-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=order-batch`)
  if (existing) {
   await page.waitForSelector('.review-footer'); await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click())
   await page.waitForSelector('.capture-pages')
   await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'source.png', { type: 'image/png' })); const input = document.querySelector('.desktop-upload input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  }
  await page.waitForFunction(() => document.querySelectorAll('.capture-pages article').length === 2 && !document.querySelector('.capture-pages > button')?.disabled)
  const removals = await page.$$eval('.capture-pages article button', buttons => buttons.filter(button => button.textContent === '移除').map(button => button.disabled))
  assert.deepEqual(removals, existing ? [true, true] : [false, false])
  const arrows = await page.$$eval('.capture-pages article button', buttons => buttons.filter(button => ['上移', '下移'].includes(button.textContent)).map(button => button.disabled))
  if (!existing) {
   assert.deepEqual(arrows, [true, false, false, true])
   await page.$$eval('.capture-pages article:first-of-type button', buttons => buttons.find(button => button.textContent === '下移').click()); await page.waitForFunction(() => document.querySelector('.capture-pages article:first-of-type img')?.src.includes('blob:') && !document.querySelector('.capture-pages > button')?.disabled)
   assert.deepEqual(pageOrders, [['p2', 'p1']]); return
  }
  assert.deepEqual(arrows, [true, true, true, true]); assert.equal(pageOrders.length, 0); assert.deepEqual(batch.pages.map(item => item.id), ['p1', 'p2'])
  assert.match(await page.$eval('.capture-pages', node => node.textContent), /已识别的照片保留原顺序/)
  await page.click('.capture-pages article:first-of-type button:first-of-type'); await page.waitForSelector('[aria-label="图片预览"]')
  assert.equal(await page.$eval('.image-preview button:last-of-type', button => button.disabled), true); await page.click('.image-preview button:first-of-type')
  await page.$$eval('.capture-pages > button', buttons => buttons.find(button => button.textContent === '手动框选题目').click()); await page.waitForSelector('.region-relation')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await page.$$eval('.region-relation:last-of-type button', buttons => buttons.find(button => button.textContent === '提前阅读').click()); await saved
  assert.equal(regionOrders.length, 1); assert.deepEqual(regionOrders[0].map(region => region.role), ['material', 'stem']); assert.deepEqual(batch.pages.map(item => item.id), ['p1', 'p2'])
 } finally { await browser.close() }
})
