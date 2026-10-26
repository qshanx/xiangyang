import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
test('protected merge and explicit whole-page supplement retain successor review workspace', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'protected-batch', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', targetNotebookId: 7, pages: [{ id: 'p1', order: 0, width: 1, height: 1 }], candidates: [1, 2].map(n => ({ id: `c${n}`, revision: 1, status: 'ready', selected: true, wrongQuestionId: null, sessionId: null, error: null, regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: `原题 ${n}`, type: 'short_answer', subject: null, options: [], userAnswer: '' }, verification: null, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' } })) }
 let structures = 0, creates = 0, uploads = 0, verifications = 0
 const recognizedIds = [], transcribedPages = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (path.endsWith('/src/views/student/WrongBook.vue')) return setTimeout(() => request.continue(), 1800)
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/batches') && request.method() === 'POST') { creates++; return reply({ ...batch, id: 'unexpected-new-batch', status: 'draft', pages: [], candidates: [] }) }
   if (path.endsWith('/pages') && request.method() === 'POST') { uploads++; batch.pages.push({ id: 'p2', order: 1, width: 1, height: 1 }); batch.acquisitionStatus = 'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) assert.fail('collection supplements use the whole-page agent without an automatic locate fallback')
   if (path.endsWith('/transcribe')) {
    const body = JSON.parse(request.postData()), pageId = path.split('/').at(-2), assessment = { verdict: 'wrong', correctAnswer: '2', analysis: '补拍题的完整参考说明。' }
    assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(pageId, 'p2'); transcribedPages.push(pageId)
    batch.pages[1].agent = { status: 'ready', requestId: body.requestId, deadlineAt: new Date().toISOString(), message: null }
    batch.candidates.push({ id: 'new-page-candidate', revision: 1, status: 'source_ready', selected: true, wrongQuestionId: null, sessionId: null, regions: [], source: { kind: 'whole_page', pageId, questionKey: 'q1', questionNo: '1' }, review: { model: assessment, current: assessment, decision: 'pending' }, card: { title: '补拍题面', type: 'short_answer', subject: null, options: [], userAnswer: '3' }, verification: null })
    batch.revision++; return reply(batch)
   }
   if (path.endsWith('/review')) {
    const body = JSON.parse(request.postData()), item = batch.candidates.find(candidate => candidate.id === 'new-page-candidate')
    assert.equal(body.expectedRevision, item.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(body.decision, 'collect')
    item.card = body.card; item.review.current = body.assessment; item.review.decision = body.decision; item.status = 'ready'; item.verification = { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' }; item.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/acquisition')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, batch.revision); batch.acquisitionStatus = body.action === 'resume' ? 'collecting' : 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) {
    const id = path.split('/').at(-2), body = JSON.parse(request.postData()), item = batch.candidates.find(candidate => candidate.id === id)
    assert.ok(item); assert.equal(body.expectedRevision, item.revision); assert.equal(item.sessionId, null); assert.equal(item.wrongQuestionId, null)
    recognizedIds.push(id); item.status = 'ready'; item.revision += 2; item.error = null
    item.card = { title: id === 'successor' ? '合并后的完整题面' : '补拍题面', type: 'short_answer', subject: null, options: [], userAnswer: '' }
    item.rawCard = { ...item.card }; item.verification = null; item.recognitionEvidence = { complete: true, missing: [], answerStatus: 'blank', source: 'image' }
    batch.revision += 2; return reply(item)
   }
   if (path.endsWith('/verify')) {
    const id = path.split('/').at(-2), body = JSON.parse(request.postData()), item = batch.candidates.find(candidate => candidate.id === id)
    assert.ok(item); assert.equal(body.expectedRevision, item.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(batch.acquisitionStatus, 'ended')
    assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' }); assert.ok(body.requestId)
    verifications++; item.verification = body.verification; item.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/collect')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedBatchRevision, batch.revision); assert.equal(body.targetNotebookId, batch.targetNotebookId); assert.ok(body.requestId); assert.deepEqual(body.candidates, batch.candidates.filter(item => item.selected).map(item => ({ id: item.id, expectedRevision: item.revision }))); assert.ok(batch.candidates.every(item => item.verification?.complete && item.verification.structureConfirmed && !item.verification.missing.length)); batch.status = 'completed'; batch.revision++; batch.candidates.forEach((item, n) => { item.status = 'collected'; item.wrongQuestionId = 41 + n; item.revision++ }); return reply(batch.candidates.map(item => ({ candidateId: item.id, wrongQuestionId: item.wrongQuestionId, error: null }))) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/structure')) { const body = JSON.parse(request.postData()); assert.equal(body.allowProtectedRevision, true); assert.equal(body.candidates.length, 2); structures++; batch.status = 'draft'; batch.revision++; batch.candidates = [{ id: 'successor', revision: 1, status: 'located', selected: true, wrongQuestionId: null, sessionId: null, regions: body.groups[0].regions, card: null }]; return reply(batch) }
   if (path.endsWith('/protected-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  async function dispatchUpload(kind) { await page.evaluate((png, kind) => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'new.png', { type: 'image/png' })); const root = document.querySelector('.photo-study'); if (kind === 'input') { const input = root.querySelector('input[type=file]'); if (!input) return; input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) } else if (kind === 'drop') root.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true })); else root.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true })) }, png, kind) }
  await page.goto(`${base}/student/photo-study?batch=protected-batch`); await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle'); await page.waitForSelector('.structure-choices'); await page.waitForSelector('.review-footer button.primary')
  assert.equal(verifications, 0, 'restoring recognized results does not silently confirm them')
  await page.click('.review-footer button.primary'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  await page.goto(`${base}/student/photo-study?batch=protected-batch`)
  await page.waitForSelector('.collection-view:not(:disabled)'); await page.click('.collection-view')
  await page.waitForSelector('.correction-toggle'); await page.click('.correction-toggle'); await page.waitForSelector('.advanced-toggle'); await page.click('.advanced-toggle')
  await page.waitForFunction(() => document.querySelectorAll('.candidate-top > label input:disabled').length === 2 && !document.querySelector('.structure-choices input')?.disabled)
  assert.equal(verifications, 2, 'the explicit collection action confirms both current question revisions')
  assert.equal(await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').disabled), true, 'completed batches cannot resume collection')
  assert.equal(await page.$('.upload-target'), null, 'review does not duplicate the capture form')
  const completedRoute = page.url()
  for (const kind of ['input', 'drop', 'paste']) await dispatchUpload(kind)
  await new Promise(resolve => setTimeout(resolve, 250))
  assert.equal(creates, 0); assert.equal(uploads, 0); assert.equal(page.url(), completedRoute); assert.equal(batch.id, 'protected-batch'); assert.equal(batch.pages.length, 1)
  assert.equal(await page.$('[aria-label="离开拍题"]'), null, 'explicitly reopening the saved upload cannot initiate another automatic leave')
  await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input'); await page.click('[data-testid=merge-photo-questions]')
  await page.waitForSelector('[aria-label="确认纠正识别"]'); await page.click('[aria-label="确认纠正识别"] button:last-of-type')
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 1)
  await new Promise(resolve => setTimeout(resolve, 2200))
  assert.equal(structures, 1); assert.equal(new URL(page.url()).pathname, '/student/photo-study'); assert.equal(new URL(page.url()).searchParams.get('batch'), 'protected-batch')
  assert.equal(await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').disabled), false, 'protected revision restores draft collection controls')
  assert.match(await page.$eval('.candidate-detail', node => node.textContent), /识别题目/); assert.equal(batch.candidates[0].wrongQuestionId, null)
  await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click()); await page.waitForSelector('.capture-toolbar > button:not(:disabled)')
  await dispatchUpload('input'); await page.waitForSelector('.capture-recognize:not(:disabled)')
  assert.deepEqual(transcribedPages, [], 'saving the supplemental image cannot infer recognition or human review')
  await page.click('.capture-recognize')
  await page.waitForFunction(() => document.querySelectorAll('.photo-workspace .candidate-card').length === 2 && document.querySelector('.review-footer button.primary')?.textContent === '加入错题本（1道）' && !document.querySelector('.review-footer button.primary').disabled)
  assert.equal(await page.$('.capture-next'), null, 'explicit recognition returns to the result review')
  assert.equal(await page.$$eval('.page-switch button', buttons => buttons.length), 2, 'both original and supplementary pages remain available')
  assert.match(await page.$eval('.batch-review', node => node.textContent), /合并后的完整题面/); assert.match(await page.$eval('.batch-review', node => node.textContent), /补拍题面/)
  assert.deepEqual(recognizedIds, ['successor']); assert.deepEqual(transcribedPages, ['p2']); assert.equal(batch.acquisitionStatus, 'ended'); assert.equal(verifications, 2, 'recognition does not confirm or collect successor questions')
  assert.ok(batch.candidates.every(item => item.verification === null && item.wrongQuestionId === null)); assert.equal(batch.candidates[0].status, 'ready'); assert.equal(batch.candidates[1].review.decision, 'pending')
  await page.click('.candidate-card:last-child .candidate-summary'); await page.waitForSelector('.whole-page-review')
  assert.equal(await page.$('.original-panel .region-stage'), null, 'the supplemental whole-page source has no fabricated question rectangle')
  await page.$$eval('.review-actions button', buttons => buttons.find(button => button.textContent === '确认错题，准备收录').click())
  await page.waitForFunction(() => document.querySelector('.review-footer button.primary')?.textContent === '加入错题本（2道）')
  assert.equal(batch.candidates[0].verification, null, 'reviewing the new whole-page candidate cannot confirm the protected successor')
  assert.equal(creates, 0); assert.equal(uploads, 1); assert.equal(new URL(page.url()).searchParams.get('batch'), 'protected-batch')
 } finally { await browser.close() }
})
