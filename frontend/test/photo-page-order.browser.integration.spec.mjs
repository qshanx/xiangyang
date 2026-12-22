import { desktopWidth } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for (const existing of [false, true]) for (const width of (existing ? [760, 1440] : [1440]).filter(desktopWidth)) test(`source page order ${existing ? (desktopWidth(width) ? 'locked after recognition on desktop' : 'locked after recognition with region reading order retained') : 'capture page switching preserves original source order'}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'order-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: existing ? 'ended' : 'collecting', status: 'draft', pages: Array.from({ length: existing ? 1 : 2 }, (_, n) => ({ id: `p${n + 1}`, order: n, width: 100, height: 100 })), candidates: existing ? [{ id: 'c1', revision: 1, status: 'needs_review', selected: true, wrongQuestionId: null, card: { title: '原题缺必要图表', type: 'short_answer', options: [], userAnswer: '' }, recognitionEvidence: { complete: false, missing: ['必要图表'], answerStatus: 'not_provided', source: 'image' }, regions: [{ pageId: 'p1', role: 'stem', rect: { x: 0, y: 0, width: 100, height: 50 } }, { pageId: 'p1', role: 'material', rect: { x: 0, y: 50, width: 100, height: 50 } }] }] : [] }
 const pageOrders = [], regionOrders = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/pages/reorder')) { const ids = JSON.parse(request.postData()).pageIds; pageOrders.push(ids); batch.pages = ids.map((id, order) => ({ ...batch.pages.find(item => item.id === id), order })); batch.revision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = JSON.parse(request.postData()).action === 'resume' ? 'collecting' : 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) { batch.revision++; return reply(batch) }
   if (path.endsWith('/pages') && request.method() === 'POST') { batch.pages.push({ id: 'p2', order: 1, width: 100, height: 100 }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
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
   await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'source.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  }
  await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2)
  assert.equal(await page.$('.capture-pages .original-panel article'), null, 'the source panel does not expose ordering controls')
  assert.deepEqual(batch.pages.map(item => item.id), ['p1', 'p2'])
  await page.waitForSelector('.capture-pages .region-stage img')
  const firstSource = await page.$eval('.capture-pages .region-stage img', image => image.src)
  await page.click('.capture-thumbnails [aria-label="查看第 2 张图片"]'); await page.waitForFunction(() => document.querySelector('.capture-thumbnails [aria-label="查看第 2 张图片"]')?.getAttribute('aria-pressed') === 'true')
  assert.equal(await page.$('.image-preview'), null, 'capture thumbnails switch the main image directly')
  await page.click('.capture-thumbnails [aria-label="查看第 1 张图片"]'); await page.waitForFunction(() => document.querySelector('.capture-thumbnails [aria-label="查看第 1 张图片"]')?.getAttribute('aria-pressed') === 'true')
  await page.waitForFunction(() => document.querySelector('.capture-pages .region-stage img')?.complete)
  const pageOneSource = await page.$eval('.capture-pages .region-stage img', image => image.src)
  if (!existing) assert.equal(pageOneSource, firstSource, 'returning to a thumbnail restores the same source image')
  await page.click('.capture-thumbnails [aria-label="查看第 2 张图片"]'); await page.waitForFunction(source => document.querySelector('.capture-pages .region-stage img')?.complete && document.querySelector('.capture-pages .region-stage img')?.src !== source, {}, pageOneSource)
  await page.click('.capture-thumbnails [aria-label="查看第 1 张图片"]'); await page.waitForFunction(source => document.querySelector('.capture-pages .region-stage img')?.src === source, {}, pageOneSource)
  assert.equal(await page.$$eval('.capture-pages button', buttons => buttons.some(button => ['移除此图', '上移', '下移'].includes(button.textContent.trim()))), false, 'ordinary capture does not expose source-removal or reordering controls')
  assert.deepEqual(batch.pages.map(item => item.id), ['p1', 'p2']); assert.equal(pageOrders.length, 0)
  if (!existing) { assert.equal(batch.acquisitionStatus, 'collecting'); return }
  await page.waitForFunction(() => !!document.querySelector('.capture-pages .region-box') && !document.querySelector('.capture-pages .region-box').disabled)
  await page.click('.capture-pages .region-box')
  if (desktopWidth(width)) {
   await page.waitForSelector('.inline-study .question-actions-row')
   assert.equal(await page.$('.correction-toggle'), null)
   assert.equal(regionOrders.length, 0)
   return
  }
  await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle'); await page.waitForSelector('.region-relation')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await page.$$eval('.region-relation:last-of-type button', buttons => buttons.find(button => button.textContent === '提前阅读').click()); await saved
  assert.equal(regionOrders.length, 1); assert.deepEqual(regionOrders[0].map(region => region.role), ['material', 'stem']); assert.deepEqual(batch.pages.map(item => item.id), ['p1', 'p2'])
 } finally { await browser.close() }
})
