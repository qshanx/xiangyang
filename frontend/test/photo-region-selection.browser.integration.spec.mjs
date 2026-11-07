import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
async function waitForUpload(getUpload) {
 const deadline = Date.now() + 8000
 while (!getUpload() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
 assert.ok(getUpload(), 'upload request did not arrive')
}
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
  await page.goto(`${base}/student/photo-study?batch=add-batch`); await page.waitForSelector('[data-testid="photo-manual-add"]')
  await page.click('[data-testid="photo-manual-add"]')
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 5 && document.querySelector('.region-box.active'))
  assert.equal(await page.$eval('.candidate-card:first-child .candidate-title', node => node.getAttribute('aria-pressed')), 'true', 'the new sorted-first candidate must be selected without a manual reselection')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  const corner = await (await page.$('[aria-label="调整题框左上角"]')).boundingBox()
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2); await page.mouse.down()
  await page.mouse.move(corner.x + corner.width / 2 + 30, corner.y + corner.height / 2 + 20, { steps: 3 }); await page.mouse.up(); await saved
  assert.deepEqual(targets, ['new-candidate']); assert.ok(batch.candidates[0].regions[0].rect.x > 0 && batch.candidates[0].regions[0].rect.y > 0, 'the new frame must remain directly adjustable in the compact review')
  assert.deepEqual(batch.candidates.slice(1), originals, 'all original regions must remain intact')
 } finally { await browser.close() }
})

test('splitting a merged automatic frame replaces it with two editable successor frames', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const merged = { id: 'merged', revision: 1, status: 'located', selected: true, wrongQuestionId: null, card: { title: '两道待拆分题', type: 'short_answer', subject: '数学', userAnswer: '', options: [] }, regions: [{ pageId: 'p1', rect: { x: 100, y: 200, width: 300, height: 400 } }] }
 const batch = { id: 'split-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', pages: [{ id: 'p1', order: 0, width: 1000, height: 1200 }], candidates: [structuredClone(merged)] }
 const structures = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (request.method() === 'PATCH' && path.endsWith('/candidates/merged')) { batch.candidates[0].card = JSON.parse(request.postData()).patch.card; batch.candidates[0].revision++; batch.revision++; return reply(batch) }
   if (request.method() === 'POST' && path.endsWith('/structure')) {
    const body = JSON.parse(request.postData()); structures.push(body)
    batch.candidates = body.groups.map((group, index) => ({ ...structuredClone(merged), id: index ? 'lower-successor' : 'upper-successor', revision: 1, regions: group.regions }))
    batch.revision++; return reply(batch)
   }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/split-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=split-batch`); await page.waitForSelector('[data-testid="photo-split-candidate"]')
  assert.ok((await page.$$eval('.simple-actions button', buttons => buttons.map(button => button.getBoundingClientRect().height))).every(height => height >= 44), 'manual frame controls must retain 44px touch targets')
  await page.click('.correction-toggle'); await page.waitForSelector('.card-fields textarea')
  await page.type('.card-fields textarea', '（人工核对中）')
  await page.waitForFunction(() => document.querySelector('[data-testid="photo-split-candidate"]')?.disabled && document.querySelector('[data-testid="photo-manual-add"]')?.disabled)
  assert.equal(structures.length, 0, 'an unsaved question draft must block structure changes')
  assert.equal(await page.$eval('[aria-label="调整题框左上角"]', node => node.disabled), true, 'unsaved text also protects frame dragging')
  await page.click('.advanced-toggle')
  const cardSaved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/candidates/merged'))
  await page.$$eval('.card-fields button', buttons => buttons.find(button => button.textContent === '保存修改').click())
  await cardSaved; await page.waitForFunction(() => !document.querySelector('.advanced-toggle')?.disabled)
  await page.click('.advanced-toggle')
  await page.waitForSelector('[data-testid="photo-split-candidate"]:not(:disabled)')
  const saved = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/structure'))
  await page.click('[data-testid="photo-split-candidate"]'); await saved
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 2 && document.querySelector('.region-box.active'))
  assert.equal(structures.length, 1)
  assert.deepEqual(structures[0].candidates, [{ id: 'merged', expectedRevision: 2 }], 'only the saved source revision may be superseded')
  assert.deepEqual(structures[0].groups.map(group => group.regions[0].rect), [
   { x: 100, y: 200, width: 300, height: 200 },
   { x: 100, y: 400, width: 300, height: 200 },
  ])
  assert.equal(await page.$eval('.candidate-card:first-child .candidate-title', node => node.getAttribute('aria-pressed')), 'true', 'the first successor must be selected for immediate adjustment')
 } finally { await browser.close() }
})

for (const { width, kind } of [...[1024, 1440].map(width => ({ width, kind: 'normal' })), { width: 1440, kind: 'acquisition-loss' }, { width: 1440, kind: 'cancel' }, { width: 1440, kind: 'identity' }, { width: 1440, kind: 'conflict' }, { width: 1440, kind: 'view-loss' }, { width: 1440, kind: 'switch' }, { width: 1440, kind: 'switch-reject' }, { width: 1440, kind: 'multi' }]) test(`single crop after preview preserves V2 source-first ${width}px ${kind}`, { skip: !base || !chrome, timeout: 35000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const { readFileSync, mkdirSync, writeFileSync } = await import('node:fs')
 const { fileURLToPath } = await import('node:url')
 const { resolve } = await import('node:path')
 const fixture = fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)), image = readFileSync(fixture)
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'single-fast', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'collecting', status: 'draft', pages: [], candidates: [] }
 const calls = [], errors = [], uploads = [], creates = []
 let releaseConflict, conflictArrived, releaseLostCandidate, lostCandidateArrived
 const conflictRequest = new Promise(resolve => { conflictArrived = resolve })
 const lostCandidateRequest = new Promise(resolve => { lostCandidateArrived = resolve })
 let heldUpload, savedPresentation = false, unexpectedDialog = false, recognitionCalls = 0, failUpload = kind === 'normal' && width === 1024, loseCandidate = kind === 'normal' && width === 1440, loseAcquisition = kind === 'acquisition-loss', conflict = kind === 'conflict', losePosition = kind === 'view-loss'
 const directory = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-single-fast', `single-${width}-${kind}`)
 mkdirSync(directory, { recursive: true })
 const secondFixture = resolve(directory, 'second-page.png'), secondImage = Buffer.from(png, 'base64')
 if (kind === 'multi' || kind === 'view-loss') writeFileSync(secondFixture, secondImage)
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width, height: 768, hasTouch: width < 769 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`); localStorage.setItem('xy-role', 'student') })
  if (kind.startsWith('switch')) await page.evaluateOnNewDocument(rejectCrop => {
   const originalFetch = window.fetch
   window.fetch = (input, init) => String(input).startsWith('blob:') ? new Promise((resolve, reject) => { window.__releaseCropFetch = async () => { if (rejectCrop) { window.__cropFetchFinished = true; reject(new Error('stale crop failure')); return }; const response = await originalFetch(input, init); const blob = response.blob.bind(response); response.blob = async () => { const value = await blob(); window.__cropFetchFinished = true; return value }; resolve(response) } }) : originalFetch(input, init)
  }, kind === 'switch-reject')
  if (kind === 'camera') await page.evaluateOnNewDocument(() => {
   Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480); ctx.fillStyle = '#111'; ctx.font = '30px sans-serif'; ctx.fillText('12 + 8 = ?', 180, 220)
    return canvas.captureStream(10)
   } } })
  })
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', dialog => { unexpectedDialog = true; void dialog.dismiss() })
  page.on('response', async response => { if (response.url().endsWith('/presentation') && response.request().method() === 'POST' && response.ok()) { try { const result = await response.json(); savedPresentation = result.code === 200 && result.data?.viewState?.selectedCandidateId === 'single-candidate' } catch {} } })
  await page.setRequestInterception(true)
  page.on('request', async request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   const body = request.headers()['content-type']?.includes('application/json') && request.postData() ? JSON.parse(request.postData()) : {}
   calls.push({ path, method: request.method(), at: Date.now() })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: (kind === 'multi' || kind === 'view-loss') && path.includes('/single-page-2/') ? secondImage : image })
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/draft')) return reply(null)
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(body.collectionStyle, undefined); return reply(batch) }
   if (path.endsWith('/pages') && request.method() === 'POST') { uploads.push(request.postData()); heldUpload = () => { if (failUpload) { failUpload = false; return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控上传失败' }) }) }; const pageIndex = batch.pages.length; batch.pages.push({ id: pageIndex ? `single-page-${pageIndex + 1}` : 'single-page', order: pageIndex, width: kind === 'camera' ? 640 : 1024, height: kind === 'camera' ? 480 : 1536 }); batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }; return }
   if (path.endsWith('/candidates') && request.method() === 'POST') {
    creates.push(body)
    if (conflict) {
     conflict = false; batch.revision++
     releaseConflict = () => request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 409, message: '受控候选版本冲突' }) })
     conflictArrived()
     return
    }
    if (!batch.candidates.length && body.expectedRevision !== batch.revision) return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 409, message: '受控候选版本冲突' }) })
    if (!batch.candidates.length) { batch.candidates.push({ id: 'single-candidate', revision: 1, regions: body.regions, selected: true, status: 'located', card: null, wrongQuestionId: null, sessionId: null }); batch.revision++ }
    if (loseCandidate) { loseCandidate = false; releaseLostCandidate = () => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控题框回执丢失' }) }); lostCandidateArrived(); return }
    return reply(batch)
   }
   if (path.endsWith('/acquisition')) {
    if (body.expectedRevision !== batch.revision) return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 409, message: '内容已更新，请重新加载' }) })
    batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++
    if (loseAcquisition) { loseAcquisition = false; return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控结束采集回执丢失' }) }) }
    return reply(batch)
   }
   if (path.endsWith('/recognize')) {
    recognitionCalls++
    const c = batch.candidates[0]; c.status = 'source_ready'; c.revision++; c.referenceStatus = 'pending'; c.card = { title: '计算：$(-48)\\div 8-(-5)\\times(-6)$', subject: '数学', type: 'short_answer', options: [], userAnswer: '' }; c.recognitionEvidence = { complete: true, missing: [], answerStatus: 'unanswered', source: 'vision' }; batch.revision++
    return reply(c)
   }
   if (path.endsWith('/intention')) { batch.mode = body.mode; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = body.viewState; batch.revision++; if (losePosition) { losePosition = false; return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '位置已保存但回包丢失' }) }) }; return reply(batch) }
   if (path.endsWith('/single-fast')) return reply(batch)
   if (/\/(locate|transcribe|collect)$/.test(path)) { errors.push(`unexpected ${path}`); return reply([]) }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect`)
  const input = await page.waitForSelector(width < 769 ? 'input[aria-label="选择题目图片"]' : 'input[aria-label="选择题图"]', { visible: false })
  if (kind === 'camera') { await page.waitForSelector('.shutter:not(:disabled)'); await page.click('.shutter') } else await input.uploadFile(fixture)
  await waitForUpload(() => heldUpload)
  await heldUpload(); heldUpload = null
  if (width === 1024 && kind === 'normal') {
   await page.waitForFunction(() => document.body.textContent.includes('受控上传失败'))
   await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('重试未完成图片'))?.click())
   await waitForUpload(() => heldUpload)
   await heldUpload(); heldUpload = null
  }
  if (kind === 'multi' || kind === 'view-loss') {
   await page.waitForSelector('.capture-toolbar > button:not(:disabled)')
   const chooser = page.waitForFileChooser()
   await page.click('.capture-toolbar > button')
   await (await chooser).accept([secondFixture])
   await waitForUpload(() => heldUpload)
   await heldUpload(); heldUpload = null
   await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2)
   assert.equal(batch.pages.length, 2)
   await page.click('.capture-thumbnails button:first-child')
   await page.waitForFunction(() => document.querySelector('.capture-pages .region-stage img')?.naturalWidth > 1)
   assert.equal(await page.$eval('.capture-thumbnails button:first-child', node => node.getAttribute('aria-pressed')), 'true')
   await page.click('.capture-thumbnails button:last-child')
   await page.waitForFunction(() => document.querySelector('.capture-pages .region-stage img')?.naturalWidth === 1)
   assert.equal(await page.$eval('.capture-thumbnails button:last-child', node => node.getAttribute('aria-pressed')), 'true')
  }
  await page.waitForSelector('.capture-next button:first-child:not(:disabled)')
  if (kind === 'normal' || kind === 'multi') {
   const layout = await page.evaluate(() => {
    const selectors = ['.capture-pages .region-stage', '.capture-next button:first-child', '.capture-recognize']
    return selectors.map(selector => { const node = document.querySelector(selector), rect = node.getBoundingClientRect(); return { selector, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, viewport: innerHeight } })
   })
   assert.ok(layout.every(item => item.top >= 0 && item.bottom <= item.viewport && item.width > 0 && item.height > 0), `preview and actions fit the viewport: ${JSON.stringify(layout)}`)
   await page.screenshot({ path: resolve(directory, 'preview.png') })
   await page.evaluate(() => [...document.querySelectorAll('.capture-next button')].find(button => button.textContent.includes('放大原图')).click())
   await page.waitForSelector('.image-preview[role=dialog]', { visible: true })
   if (kind === 'multi') assert.equal(await page.$eval('.image-preview img', node => node.naturalWidth), 1)
   await page.click('.image-preview button:first-child')
   assert.equal(await page.$('.image-preview'), null, 'closing zoom returns to the saved preview')
  }
  if (kind === 'view-loss') await page.waitForFunction(() => document.body.textContent.includes('位置已保存但回包丢失'))
  await page.click('.capture-next button:first-child')
  if (kind.startsWith('switch')) {
   await page.waitForFunction(() => typeof window.__releaseCropFetch === 'function')
   const switched = page.waitForResponse(response => response.url().endsWith('/intention') && response.ok())
   await page.evaluate(() => [...document.querySelectorAll('[aria-label="拍题用途"] button')].find(button => button.textContent.includes('解题')).click())
   await switched
   await page.evaluate(() => { void window.__releaseCropFetch() })
   await page.waitForFunction(() => window.__cropFetchFinished === true)
   await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
   await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="拍题用途"] button')].some(button => button.textContent.includes('解题') && button.getAttribute('aria-pressed') === 'true'))
   assert.equal(await page.$('.single-crop'), null, 'late crop must not open after a mode change')
   assert.equal(await page.evaluate(() => document.body.textContent.includes('stale crop failure')), false, 'late failure must not leak into the new mode')
   assert.equal(creates.length, 0); assert.equal(recognitionCalls, 0); assert.deepEqual(errors, []); return
  }
  await page.waitForSelector('.single-crop .camera-crop-frame', { visible: true })
  await page.waitForFunction(() => document.querySelector('.single-crop-image')?.getBoundingClientRect().width > 100)
  assert.equal(batch.pages.length, (kind === 'multi' || kind === 'view-loss') ? 2 : 1, 'crop uses acknowledged preview images')
  const frame = await page.$eval('.camera-crop-frame', node => node.getAttribute('style'))
  await page.focus('.camera-crop-move'); await page.keyboard.press('ArrowRight')
  assert.notEqual(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), frame)
  if (kind === 'camera') { await page.click('.single-crop-actions button:first-child'); assert.equal(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), frame, 'reset restores the initial selection after a real shutter capture') }
  if (width === 1024) { await page.locator('.single-crop-actions button:last-child').click(); await page.focus('.camera-crop-move'); await page.keyboard.press('ArrowDown') }
  if (width === 320 && kind === 'normal') {
   const corner = await page.$('.single-crop .camera-crop-corner.br'), box = await corner.boundingBox()
   const beforeDrag = await page.$eval('.camera-crop-frame', node => node.getAttribute('style'))
   await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
   await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2 - 40, { steps: 4 }); await page.mouse.up()
   assert.notEqual(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), beforeDrag, 'drag resizes the static crop at the smallest mobile width')
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  await page.screenshot({ path: resolve(directory, 'crop.png') })
  if (kind === 'cancel') {
   await page.click('.single-crop header button')
   await page.waitForSelector('.capture-recognize:not(:disabled)')
   assert.equal(await page.$('.single-crop'), null); assert.equal(creates.length, 0); assert.equal(recognitionCalls, 0)
   assert.deepEqual(errors, []); return
  }
  if (kind === 'identity') await page.evaluate(() => localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 202, activeRole: 'student' }))}.signature`))
  await page.locator('.single-crop-confirm').click()
  if (kind !== 'identity') await page.$eval('.single-crop-confirm', node => node.click())
  if (kind === 'normal' && width === 1440) {
   // Keep the duplicate click in flight, rather than letting it retry a fast 503.
   await lostCandidateRequest
   assert.equal(creates.length, 1, 'an in-flight duplicate click does not retry the lost receipt')
   await releaseLostCandidate()
  }
  if (kind === 'conflict') {
   // Keep the first request in flight while testing the duplicate click.
   // Otherwise that click can become the explicit retry after a fast 409.
   await conflictRequest
   assert.equal(creates.length, 1, 'an in-flight duplicate click does not create another request')
   await releaseConflict()
  }
  if (heldUpload) { const release = heldUpload; heldUpload = null; await release() }
  if (kind === 'identity') {
   await page.waitForSelector('.single-crop-confirm:not(:disabled)')
   await page.click('.single-crop-confirm')
   assert.equal(creates.length, 0); assert.equal(recognitionCalls, 0); assert.deepEqual(errors, []); return
  }
  if (kind === 'normal' && width === 1440) { await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('受控题框回执丢失')); assert.equal(await page.$eval('.camera-crop-move', node => node.disabled), true); await page.locator('.single-crop-confirm').click() }
  if (kind === 'conflict') {
   await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('请再次确认') || document.querySelector('.single-crop footer p')?.textContent.includes('受控候选版本冲突'))
   assert.equal(await page.$eval('.single-crop footer p', node => node.textContent.includes('请再次确认')), true, 'a definite conflict reads the current batch and offers a fresh confirmation')
   assert.equal(await page.$eval('.camera-crop-move', node => node.disabled), false)
   await page.click('.single-crop-confirm')
  }
  if (kind === 'acquisition-loss') {
   await page.waitForFunction(() => !document.querySelector('.single-crop') || document.querySelector('.single-crop footer p')?.textContent.includes('受控结束采集回执丢失'))
   assert.equal(await page.$eval('body', node => node.textContent.includes('受控结束采集回执丢失')), false, 'acknowledged server state must recover the lost end-acquisition response instead of trapping the crop dialog')
  }
  await page.waitForFunction(() => !document.querySelector('.single-crop') && document.body.textContent.includes('(-48)'))
  assert.equal(recognitionCalls, 1); assert.equal(batch.candidates.length, 1)
  if (kind === 'multi') { assert.equal(batch.pages.length, 2); assert.equal(batch.candidates[0].regions[0].pageId, 'single-page-2') }
  assert.equal(batch.candidates[0].status, 'source_ready'); assert.equal(batch.candidates[0].referenceStatus, 'pending')
  assert.ok(calls.filter(item => item.path.endsWith('/image')).length <= batch.pages.length, 'reuse each saved preview until refresh')
  assert.ok(batch.candidates[0].regions[0].rect.width < 1024)
  if (kind === 'normal' && width === 1440) assert.deepEqual(creates[0], creates[1], 'unknown create replays the exact request')
  if (kind === 'conflict') {
   assert.equal(creates.length, 2); assert.notEqual(creates[0].requestId, creates[1].requestId)
   assert.equal(creates[1].expectedRevision, creates[0].expectedRevision + 1)
   const first = calls.findIndex(item => item.path.endsWith('/candidates')), second = calls.findIndex((item, index) => index > first && item.path.endsWith('/candidates'))
   assert.ok(calls.slice(first + 1, second).some(item => item.method === 'GET' && item.path.endsWith('/single-fast')), 'refresh authority between rejected and fresh commands')
  }
  assert.deepEqual(errors, [])
  await page.screenshot({ path: resolve(directory, 'review.png') })
  // The original view is saved asynchronously after scrolling; reload only after its receipt.
  await page.waitForFunction(() => document.querySelector('.candidate-card') && !document.querySelector('.single-crop'))
  await page.evaluate(() => (document.querySelector('.content-body') || window).dispatchEvent(new Event('scroll')))
  const viewSaved = Date.now() + 8000
  while (!savedPresentation && Date.now() < viewSaved) await new Promise(resolve => setTimeout(resolve, 20))
  assert.ok(savedPresentation, 'view state response is received before reload')
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.body.textContent.includes('(-48)'))
  assert.equal(unexpectedDialog, false, 'refresh does not encounter an unsaved-changes prompt')
  assert.equal(recognitionCalls, 1, 'refresh reads saved source without a second recognition')
  if (kind === 'multi') { await page.waitForFunction(() => document.querySelector('.region-stage img')?.naturalWidth === 1); assert.equal(batch.candidates[0].regions[0].pageId, 'single-page-2') }
  if (kind === 'view-loss') { const write = calls.findIndex(item => item.path.endsWith('/presentation')); const create = calls.findIndex(item => item.path.endsWith('/candidates')); assert.ok(calls.slice(write + 1, create).some(item => item.method === 'GET' && item.path.endsWith('/single-fast')), 'lost position acknowledgement is reconciled before creating a candidate'); assert.equal(creates.length, 1) }
  writeFileSync(resolve(directory, 'result.json'), JSON.stringify({ width, calls, creates, recognitionCalls, batch, errors }, null, 2))
 } finally { await browser.close() }
})

for (const { width, kind } of [{ width: 1440, kind: 'normal' }, { width: 1440, kind: 'cancel' }, { width: 1440, kind: 'identity' }]) test(`teacher single crop overlaps upload and preserves V2 source-first ${width}px ${kind}`, { skip: !base || !chrome, timeout: 35000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const { readFileSync, mkdirSync, writeFileSync } = await import('node:fs')
 const { fileURLToPath } = await import('node:url')
 const { resolve } = await import('node:path')
 const fixture = fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)), image = readFileSync(fixture)
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'single-fast', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'collecting', status: 'draft', pages: [], candidates: [] }
 const calls = [], errors = [], uploads = [], creates = []
 let releaseLostCandidate, lostCandidateArrived
 const lostCandidateRequest = new Promise(resolve => { lostCandidateArrived = resolve })
 let heldUpload, recognitionCalls = 0, failUpload = kind === 'normal' && width === 1024, loseCandidate = kind === 'normal' && width === 1440, loseAcquisition = kind === 'acquisition-loss', conflict = kind === 'conflict'
 const directory = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-single-fast', `teacher-single-${width}-${kind}`)
 mkdirSync(directory, { recursive: true })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width, height: 1000, hasTouch: width < 769 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`); localStorage.setItem('xy-role', 'student') })
  if (kind === 'camera') await page.evaluateOnNewDocument(() => {
   Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480); ctx.fillStyle = '#111'; ctx.font = '30px sans-serif'; ctx.fillText('12 + 8 = ?', 180, 220)
    return canvas.captureStream(10)
   } } })
  })
  page.on('pageerror', e => errors.push(e.message))
  await page.setRequestInterception(true)
  page.on('request', async request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   const body = request.headers()['content-type']?.includes('application/json') && request.postData() ? JSON.parse(request.postData()) : {}
   calls.push({ path, method: request.method(), at: Date.now() })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/draft')) return reply(null)
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(body.collectionStyle, undefined); return reply(batch) }
   if (path.endsWith('/pages') && request.method() === 'POST') { uploads.push(request.postData()); heldUpload = () => { if (failUpload) { failUpload = false; return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控上传失败' }) }) }; batch.pages = [{ id: 'single-page', order: 0, width: kind === 'camera' ? 640 : 1024, height: kind === 'camera' ? 480 : 1536 }]; batch.revision++; return reply({ ...batch, uploadedPageId: 'single-page' }) }; return }
   if (path.endsWith('/candidates') && request.method() === 'POST') {
    creates.push(body)
    if (conflict) { conflict = false; batch.revision++ }
    if (!batch.candidates.length && body.expectedRevision !== batch.revision) return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 409, message: '受控候选版本冲突' }) })
    if (!batch.candidates.length) { batch.candidates.push({ id: 'single-candidate', revision: 1, regions: body.regions, selected: true, status: 'located', card: null, wrongQuestionId: null, sessionId: null }); batch.revision++ }
    if (loseCandidate) { loseCandidate = false; releaseLostCandidate = () => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控题框回执丢失' }) }); lostCandidateArrived(); return }
    return reply(batch)
   }
   if (path.endsWith('/acquisition')) {
    if (body.expectedRevision !== batch.revision) return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ code: 409, message: '内容已更新，请重新加载' }) })
    batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++
    if (loseAcquisition) { loseAcquisition = false; return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message: '受控结束采集回执丢失' }) }) }
    return reply(batch)
   }
   if (path.endsWith('/recognize')) {
    recognitionCalls++
    const c = batch.candidates[0]; c.status = 'source_ready'; c.revision++; c.referenceStatus = 'pending'; c.card = { title: '计算：$(-48)\\div 8-(-5)\\times(-6)$', subject: '数学', type: 'short_answer', options: [], userAnswer: '' }; c.recognitionEvidence = { complete: true, missing: [], answerStatus: 'unanswered', source: 'vision' }; batch.revision++
    return reply(c)
   }
   if (path.endsWith('/presentation')) { batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/single-fast')) return reply(batch)
   if (/\/(locate|transcribe|collect)$/.test(path)) { errors.push(`unexpected ${path}`); return reply([]) }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=teacher`)
  const scope = width < 769 ? '.photo-camera [aria-label="识别范围"] button:first-child' : '.desktop-upload [aria-label="识别范围"] button:first-child'
  await page.waitForSelector(`${scope}:not(:disabled)`); await page.click(scope)
  const input = await page.$(width < 769 ? 'input[aria-label="选择题目图片"]' : 'input[aria-label="选择题图"]')
  if (kind === 'camera') { await page.waitForSelector('.shutter:not(:disabled)'); await page.click('.shutter') } else await input.uploadFile(fixture)
  await page.waitForSelector('.single-crop .camera-crop-frame', { visible: true })
  await page.waitForFunction(() => document.querySelector('.single-crop-image')?.getBoundingClientRect().width > 100)
  assert.equal(batch.pages.length, 0, 'crop is interactive before upload acknowledgment')
  const frame = await page.$eval('.camera-crop-frame', node => node.getAttribute('style'))
  await page.focus('.camera-crop-move'); await page.keyboard.press('ArrowRight')
  assert.notEqual(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), frame)
  if (kind === 'camera') { await page.click('.single-crop-actions button:first-child'); assert.equal(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), frame, 'reset restores the initial selection after a real shutter capture') }
  if (width === 1024) { await page.locator('.single-crop-actions button:last-child').click(); await page.focus('.camera-crop-move'); await page.keyboard.press('ArrowDown') }
  if (width === 320 && kind === 'normal') {
   const corner = await page.$('.single-crop .camera-crop-corner.br'), box = await corner.boundingBox()
   const beforeDrag = await page.$eval('.camera-crop-frame', node => node.getAttribute('style'))
   await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
   await page.mouse.move(box.x + box.width / 2 - 30, box.y + box.height / 2 - 40, { steps: 4 }); await page.mouse.up()
   assert.notEqual(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), beforeDrag, 'drag resizes the static crop at the smallest mobile width')
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  const chosenFrame = await page.$eval('.camera-crop-frame', node => node.getAttribute('style'))
  await page.screenshot({ path: resolve(directory, 'crop.png') })
  // Exercise both await orders without timing guesses.
  await waitForUpload(() => heldUpload)
  if (kind === 'cancel') {
   await page.click('.single-crop header button'); await heldUpload(); heldUpload = null
   await page.waitForSelector('.inline-workspace')
   assert.equal(await page.$('.single-crop'), null); assert.equal(creates.length, 0); assert.equal(recognitionCalls, 0)
   assert.deepEqual(errors, []); return
  }
  if (width === 1440 && kind !== 'identity') { await heldUpload(); heldUpload = null; await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('拖动四角')) }
  await page.locator('.single-crop-confirm').click()
  await page.$eval('.single-crop-confirm', node => node.click())
  if (kind === 'normal' && width === 1440) {
   await lostCandidateRequest
   assert.equal(creates.length, 1, 'an in-flight duplicate click does not retry the lost receipt')
   await releaseLostCandidate()
  }
  if (kind === 'identity') await page.evaluate(() => localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 202, activeRole: 'student' }))}.signature`))
  if (heldUpload) { const release = heldUpload; heldUpload = null; await release() }
  if (kind === 'identity') {
   await page.waitForSelector('.single-crop-confirm:not(:disabled)')
   await page.click('.single-crop-confirm')
   assert.equal(creates.length, 0); assert.equal(recognitionCalls, 0); assert.deepEqual(errors, []); return
  }
  if (kind === 'normal' && width === 1024) {
   await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('受控上传失败'))
   assert.equal(await page.$eval('.camera-crop-frame', node => node.getAttribute('style')), chosenFrame, 'upload failure preserves the edited selection')
   await page.locator('.single-crop-confirm').click()
   await waitForUpload(() => heldUpload)
   await heldUpload(); heldUpload = null
  }
  if (kind === 'normal' && width === 1440) { await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('受控题框回执丢失')); assert.equal(await page.$eval('.camera-crop-move', node => node.disabled), true); await page.locator('.single-crop-confirm').click() }
  if (kind === 'conflict') {
   await page.waitForFunction(() => document.querySelector('.single-crop footer p')?.textContent.includes('请再次确认') || document.querySelector('.single-crop footer p')?.textContent.includes('受控候选版本冲突'))
   assert.equal(await page.$eval('.single-crop footer p', node => node.textContent.includes('请再次确认')), true, 'a definite conflict reads the current batch and offers a fresh confirmation')
   assert.equal(await page.$eval('.camera-crop-move', node => node.disabled), false)
   await page.click('.single-crop-confirm')
  }
  if (kind === 'acquisition-loss') {
   await page.waitForFunction(() => !document.querySelector('.single-crop') || document.querySelector('.single-crop footer p')?.textContent.includes('受控结束采集回执丢失'))
   assert.equal(await page.$eval('body', node => node.textContent.includes('受控结束采集回执丢失')), false, 'acknowledged server state must recover the lost end-acquisition response instead of trapping the crop dialog')
  }
  await page.waitForFunction(() => !document.querySelector('.single-crop') && document.body.textContent.includes('(-48)'))
  assert.equal(recognitionCalls, 1); assert.equal(batch.candidates.length, 1)
  assert.equal(batch.candidates[0].status, 'source_ready'); assert.equal(batch.candidates[0].referenceStatus, 'pending')
  assert.equal(calls.filter(item => item.path.endsWith('/image')).length, 0, 'reuse the normalized upload until refresh')
  assert.ok(batch.candidates[0].regions[0].rect.width < 1024)
  if (kind === 'normal' && width === 1440) assert.deepEqual(creates[0], creates[1], 'unknown create replays the exact request')
  if (kind === 'conflict') {
   assert.equal(creates.length, 2); assert.notEqual(creates[0].requestId, creates[1].requestId)
   assert.equal(creates[1].expectedRevision, creates[0].expectedRevision + 1)
   const first = calls.findIndex(item => item.path.endsWith('/candidates')), second = calls.findIndex((item, index) => index > first && item.path.endsWith('/candidates'))
   assert.ok(calls.slice(first + 1, second).some(item => item.method === 'GET' && item.path.endsWith('/single-fast')), 'refresh authority between rejected and fresh commands')
  }
  assert.deepEqual(errors, [])
  await page.screenshot({ path: resolve(directory, 'review.png') })
  await page.reload(); await page.waitForFunction(() => document.body.textContent.includes('(-48)'))
  assert.equal(recognitionCalls, 1, 'refresh reads saved source without a second recognition')
  writeFileSync(resolve(directory, 'result.json'), JSON.stringify({ width, calls, creates, recognitionCalls, batch, errors }, null, 2))
 } finally { await browser.close() }
})
