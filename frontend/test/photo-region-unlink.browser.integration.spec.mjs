import { desktopWidth } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for (const width of [760, 1440].filter(desktopWidth)) for (const protection of ['editable', 'learned', 'collected']) test(`${desktopWidth(width) ? 'desktop keeps both regions until correction' : 'exclude wrong cropped region'} ${protection}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111', raw = { title: '题目缺选项，请补原题', type: 'single_choice', subject: '数学', options: [], userAnswer: '' }, clear = { title: '下列数哪个是偶数？', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '1' }, { label: 'B', content: '2' }, { label: 'C', content: '3' }, { label: 'D', content: '5' }], userAnswer: '' }
 const candidate = { id: 'c1', revision: 1, status: protection === 'collected' ? 'collected' : 'needs_review', selected: false, wrongQuestionId: protection === 'collected' ? 42 : null, sessionId: protection === 'learned' ? sid : null, card: structuredClone(raw), rawCard: structuredClone(raw), verification: null, recognitionEvidence: { complete: false, missing: ['旧裁图缺必要选项'], answerStatus: 'not_provided', source: 'image' }, regions: [{ pageId: 'clear-page', role: 'stem', rect: { x: 0, y: 0, width: 100, height: 100 } }, { pageId: 'old-crop', role: 'material', rect: { x: 0, y: 0, width: 100, height: 100 } }] }
 const batch = { id: 'unlink-batch', revision: 1, contractVersion: 2, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'ended', status: protection === 'collected' ? 'completed' : 'draft', pages: [{ id: 'old-crop', order: 0, width: 100, height: 100 }, { id: 'clear-page', order: 1, width: 100, height: 100 }], candidates: [candidate] }
 const receipts = [], calls = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width, height: 1000 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (request.method() === 'PATCH' && path.endsWith('/candidates/c1')) { calls.push('patch'); candidate.regions = JSON.parse(request.postData()).patch.regions; candidate.status = 'located'; candidate.card = null; candidate.verification = null; candidate.revision++; batch.revision++; receipts.push(structuredClone(batch)); return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); candidate.card = structuredClone(clear); candidate.rawCard = structuredClone(clear); candidate.status = 'ready'; candidate.recognitionEvidence = { complete: true, missing: [], answerStatus: 'not_provided', source: 'image' }; candidate.revision++; batch.revision++; return reply(candidate) }
   if (path.endsWith('/verify')) { calls.push('verify'); candidate.verification = JSON.parse(request.postData()).verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { calls.push('teacher'); return reply({ sessionId: sid, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId: sid, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: clear.title, hasSourceImage: true }, messages: [], learningMap: { content: '2 是偶数。' } })
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/unlink-batch')) return reply(batch)
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply(null)
  })
  await page.goto(`${base}/student/photo-study?batch=unlink-batch`)
  // In single-column review the original image can move the controls below it.
  await page.waitForFunction(() => {
   const image = document.querySelector('.original-panel .region-stage img')
   return image?.complete && image.naturalWidth > 0
  })
  // The desktop teacher flow has no inline editor for removing a region.
  if (desktopWidth(width)) {
   await page.waitForSelector('.inline-study .question-actions-row')
   assert.equal(await page.$('.correction-toggle, [data-testid=exclude-photo-region]'), null)
   assert.equal(Boolean(await page.$('.correct-recognition')), protection !== 'editable')
   assert.deepEqual(candidate.regions.map(region => region.pageId), ['clear-page', 'old-crop'])
   assert.deepEqual(calls, [])
   return
  }
  await page.locator('.correction-toggle[aria-expanded="false"]').click()
  await page.waitForSelector('.correction-toggle[aria-expanded="true"]')
  await page.locator('.advanced-toggle[aria-expanded="false"]').click()
  await page.waitForSelector('.advanced-toggle[aria-expanded="true"]')
  await page.waitForSelector('[data-testid=exclude-photo-region]')
  const disabled = await page.$$eval('[data-testid=exclude-photo-region]', buttons => buttons.map(button => button.disabled))
  if (protection !== 'editable') { assert.deepEqual(disabled, [true, true]); assert.equal(calls.length, 0); return }
  assert.deepEqual(disabled, [true, false], 'the only stem cannot be excluded')
  await page.click('.region-relation:nth-of-type(2) [data-testid=exclude-photo-region]')
  await page.waitForFunction(() => document.querySelectorAll('.region-relation').length === 1 && !document.querySelector('.candidate-detail .card-actions button')?.disabled)
  assert.deepEqual(candidate.regions.map(region => [region.pageId, region.role]), [['clear-page', 'stem']]); assert.deepEqual(batch.pages.map(item => item.id), ['old-crop', 'clear-page']); assert.deepEqual(receipts[0].candidates[0].rawCard, raw); assert.equal(receipts[0].candidates[0].verification, null)
  assert.equal(await page.$eval('[data-testid=exclude-photo-region]', button => button.disabled), true)
  assert.equal(await page.$eval('.verification button.primary', button => button.disabled), true, 'removing a region cannot retain old readiness')
  await page.click('.candidate-detail .card-actions button'); await page.waitForFunction(() => document.querySelector('.candidate-detail textarea')?.value === '下列数哪个是偶数？')
  assert.deepEqual(calls, ['patch', 'recognize'], 'an explicit correction stays in manual verification until confirmed')
  await page.click('.verification input[type=checkbox]'); await page.click('.verification label:last-of-type input'); await page.click('.verification button.primary'); await page.waitForSelector('.photo-session-coach:not(.is-embedded) .learning-map'); await page.waitForSelector('.workspace aside .preview img')
  assert.equal(new URL(page.url()).pathname, `/student/photo-study/sessions/${sid}`, 'correcting and confirming enter the existing independent study route')
  assert.equal(await page.$('.capture-intent,.capture-toolbar,.inline-study'), null, 'capture controls remain in review rather than entering the study page')
  await page.waitForFunction(() => document.querySelector('.workspace aside details'))
  if (!await page.$('.workspace aside details[open]')) await page.click('.workspace aside details summary')
  assert.match(await page.$eval('.workspace aside', node => node.innerText), /下列数哪个是偶数/)
  assert.equal(await page.$eval('.coach-back', node => node.getAttribute('aria-label')), '返回本次上传'); assert.equal(await page.$eval('.coach-back', node => node.textContent.trim()), '← 本次上传', '确认后的学习页使用原本次上传入口')
  assert.deepEqual(calls, ['patch', 'recognize', 'verify', 'teacher']); assert.equal(candidate.wrongQuestionId, null); assert.deepEqual(batch.pages.map(item => item.id), ['old-crop', 'clear-page'])
 } finally { await browser.close() }
})
