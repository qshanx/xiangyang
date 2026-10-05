import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
test('consecutive coordinate edits retain region 2 after each saved batch response', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const material = { pageId: 'p1', role: 'material', rect: { x: 10, y: 20, width: 100, height: 110 } }
 const stem = { pageId: 'p1', role: 'stem', rect: { x: 200, y: 300, width: 400, height: 500 } }
 const batch = { id: 'region-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', pages: [{ id: 'p1', order: 0, width: 1000, height: 1200 }], candidates: [{ id: 'c1', revision: 1, status: 'located', selected: true, wrongQuestionId: null, regions: [structuredClone(material), stem], card: null }] }
 const patches = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (request.method() === 'PATCH' && path.endsWith('/candidates/c1')) { const body = JSON.parse(request.postData()); patches.push(body); batch.candidates[0].regions = body.patch.regions; batch.candidates[0].revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/region-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=region-batch`); await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle')
  await page.waitForSelector('[aria-label="当前题的材料区域"] button:last-child'); await page.click('[aria-label="当前题的材料区域"] button:last-child')
  for (const [index, value] of [210, 310, 410, 510].entries()) {
   const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/c1'))
   await page.$$eval('.region-fields input', (inputs, index, value) => { inputs[index].value = String(value); inputs[index].dispatchEvent(new Event('change', { bubbles: true })) }, index, value)
   await saved; await page.waitForFunction(() => !document.querySelector('.region-fields input')?.disabled)
  }
  assert.equal(patches.length, 4)
  const expected = { ...stem.rect }
  for (const [index, key] of ['x', 'y', 'width', 'height'].entries()) {
   expected[key] = [210, 310, 410, 510][index]
   assert.deepEqual(patches[index].patch.regions[0], material, `region 1 must remain unchanged after ${key}`)
   assert.deepEqual(patches[index].patch.regions[1].rect, expected, `region 2 must receive ${key}`)
  }
  assert.equal(await page.$eval('[aria-label="当前题的材料区域"] button:last-child', node => node.getAttribute('aria-pressed')), 'true')
  const box = await (await page.$('.region-box.active')).boundingBox()
  const dragged = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/c1'))
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 3 }); await page.mouse.up(); await dragged
  assert.equal(patches.length, 5, 'dragging the selected frame body saves one change')
  assert.deepEqual(patches[4].patch.regions[0], material)
  assert.ok(patches[4].patch.regions[1].rect.x > expected.x && patches[4].patch.regions[1].rect.y > expected.y)

 } finally { await browser.close() }
})

test('adding a sorted-first region selects the new candidate and leaves four originals intact', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const originals = [1, 2, 3, 4].map(n => ({ id: `c${n}`, revision: 1, status: 'located', selected: true, wrongQuestionId: null, card: null, regions: [{ pageId: 'p1', rect: { x: 40, y: n * 200, width: 500, height: 100 } }] }))
 const batch = { id: 'add-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', pages: [{ id: 'p1', order: 0, width: 1000, height: 1200 }], candidates: structuredClone(originals) }
 const targets = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (request.method() === 'POST' && path.endsWith('/candidates')) { batch.candidates.unshift({ ...structuredClone(originals[0]), id: 'new-candidate', regions: JSON.parse(request.postData()).regions }); batch.revision++; return reply(batch) }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const id = path.split('/').at(-1); targets.push(id); const item = batch.candidates.find(item => item.id === id); item.regions = JSON.parse(request.postData()).patch.regions; item.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/add-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=add-batch`); await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle'); await page.waitForSelector('.region-tools button')
  await page.$$eval('.region-tools button', buttons => buttons.find(button => button.textContent === '添加题目区域').click())
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 5 && !document.querySelector('.region-fields input')?.disabled)
  assert.equal(await page.$eval('.candidate-card:first-child .candidate-title', node => node.getAttribute('aria-pressed')), 'true', 'the new sorted-first candidate must be selected without a manual reselection')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await page.$eval('.region-fields input', input => { input.value = '80'; input.dispatchEvent(new Event('change', { bubbles: true })) }); await saved
  assert.deepEqual(targets, ['new-candidate']); assert.equal(batch.candidates[0].regions[0].rect.x, 80)
  assert.deepEqual(batch.candidates.slice(1), originals, 'all original regions must remain intact')
 } finally { await browser.close() }
})
