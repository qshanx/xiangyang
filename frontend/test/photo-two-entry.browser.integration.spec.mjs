import assert from 'node:assert/strict'
import test from 'node:test'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for (const flow of ['desktop', 'mobile', 'teacher-desktop', 'teacher-mobile', 'manual-desktop', 'manual-mobile', 'single-desktop', 'single-mobile', 'incomplete-desktop', 'incomplete-mobile']) test(`two-entry acquisition and explicit verification ${flow}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const mobile = flow.endsWith('mobile'), manual = flow.startsWith('manual'), teacherIntent = flow.startsWith('teacher'), incomplete = flow.startsWith('incomplete'), single = incomplete || flow.startsWith('single')
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = []
 let batch = { id: 'new-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.setViewport({ width: mobile ? 390 : 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({ id: `p${batch.pages.length + 1}`, order: batch.pages.length, width: 1, height: 1 }); batch.revision++; return reply(batch) }
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(JSON.parse(request.postData()).mode, 'teacher'); return reply(batch) }
   if (path.endsWith('/intention')) { calls.push('intention'); batch.mode = JSON.parse(request.postData()).mode; batch.revision++; batch.decisionRevision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { calls.push('end'); batch.acquisitionStatus = 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/candidates') && request.method() === 'POST') { calls.push('manual-region'); batch.candidates = [{ id: 'manual', revision: 1, regions: JSON.parse(request.postData()).regions, selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) { calls.push('locate'); if (!batch.candidates.length) batch.candidates = (single ? [1] : [1, 2]).map(n => ({ id: `c${n}`, revision: 1, regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null })); batch.revision++; return reply(batch) }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, JSON.parse(request.postData()).patch); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, { revision: candidate.revision + 1, status: incomplete ? 'needs_review' : 'ready', recognitionEvidence: { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'not_provided', source: 'image' }, card: { title: `测试题 ${candidate.id}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }); batch.revision++; return reply(candidate) }
   if (path.endsWith('/structure')) { calls.push('structure'); const body = JSON.parse(request.postData()); assert.equal(body.groups.length, 1); assert.equal(body.candidates.length, 2); batch.candidates = [{ ...batch.candidates[0], id: 'merged', revision: 1, status: 'located', card: null, regions: body.groups[0].regions }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/verify')) { calls.push('verify'); const candidate = batch.candidates.find(item => path.includes(item.id)); candidate.verification = JSON.parse(request.postData()).verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { if (!teacherIntent) assert.equal(batch.candidates[0].selected, false); assert.equal(batch.candidates[0].wrongQuestionId, null); calls.push('teacher'); batch.candidates[0].sessionId = '11111111-1111-4111-8111-111111111111'; return reply({ sessionId: batch.candidates[0].sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId: '11111111-1111-4111-8111-111111111111', wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '测试题 merged', hasSourceImage: false }, messages: [], learningMap: { content: '未收录题学习地图' } })
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); if (body.viewState) batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/new-batch')) return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study`)
  await page.waitForSelector(mobile ? '.photo-camera' : '.desktop-upload')
  assert.equal(await page.$('.mode-switch, .desktop-modes, .source-name'), null, 'capture has no mode selector or naming form')
  async function upload(count) { await page.evaluate((png, count, mobile) => { const transfer = new DataTransfer(); for (let i = 0; i < count; i++) transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], `q${i}.png`, { type: 'image/png' })); const input = document.querySelector(mobile ? '.photo-camera input[type=file]' : '.desktop-upload input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png, count, mobile) }
  await upload(2); await page.waitForFunction(() => document.querySelector('.photo-header span')?.textContent === '2 页')
  assert.deepEqual(calls, ['upload', 'upload'], 'uploading all selected images cannot start identification or teaching')
  await upload(2); await page.waitForFunction(() => document.querySelector('[role=alert]')?.textContent.includes('最多 3 张'))
  assert.equal(batch.pages.length, 2)
  assert.deepEqual(await page.$$eval(mobile ? '.camera-next button' : '.capture-next button', nodes => nodes.map(node => node.textContent)), ['解题', '识别题目'])
  if (manual) {
   await page.click(mobile ? '.captured-pages button' : '.capture-thumbnails button'); await page.waitForSelector('[aria-label="图片预览"]')
   await page.$$eval('.image-preview button', nodes => nodes.find(node => node.textContent === '调整题目范围').click())
  } else {
   await page.$$eval(mobile ? '.camera-next button' : '.capture-next button', (nodes, teacherIntent) => { const button = nodes.find(node => node.textContent === (teacherIntent ? '解题' : '识别题目')); button.click(); button.click() }, teacherIntent)
  }
  if (manual) {
   await page.waitForSelector('.region-picker img'); assert.equal(calls.includes('locate'), false); assert.equal(calls.includes('recognize'), false); assert.equal(calls.includes('teacher'), false)
   await page.waitForSelector('.candidate-detail')
   await page.click('.candidate-detail .card-actions button'); await page.waitForSelector('[aria-label="核对题目完整性"]')
   assert.equal(calls.includes('manual-region'), true); assert.equal(calls.includes('teacher'), false); assert.equal(batch.candidates[0].wrongQuestionId, null); assert.equal(calls.includes('verify'), false); return
  }
  await page.waitForSelector('[aria-label="核对题目完整性"]')
  assert.equal(calls.filter(c => c === 'end').length, 1); assert.equal(calls.filter(c => c === 'recognize').length, single ? 1 : 2)
  assert.equal(calls.includes('teacher'), false)
  assert.equal(batch.mode, teacherIntent ? 'teacher' : 'collect')
  assert.equal(await page.$('.target-row, .source-filter, .region-tools'), null, 'ordinary review hides management tools')
  if (single) {
   assert.equal(batch.mode, 'collect', 'one recognized question cannot change the selected intent')
   assert.equal(batch.candidates.length, 1); assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
   assert.equal(await page.$eval('.verification button.primary', button => button.disabled), incomplete)
   if (incomplete) {
    await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click())
    await page.waitForSelector(mobile ? '.photo-camera' : '.desktop-upload'); await upload(1)
    await page.waitForFunction(() => document.querySelector('.photo-header span')?.textContent === '3 页')
    assert.equal(batch.candidates.length, 1); assert.equal(batch.id, 'new-batch'); assert.equal(calls.includes('teacher'), false)
   }
   return
  }
  if (teacherIntent) {
   assert.equal(await page.$('.candidate-top input'), null, 'learning does not require collection or notebook')
   await page.click('.verification button.primary'); await page.waitForSelector('.learning-map')
   assert.deepEqual(calls.slice(-2), ['verify', 'teacher']); assert.equal(batch.candidates.length, 2); assert.equal(batch.targetNotebookId, null); return
  }
  await page.click('.correction-toggle'); await page.waitForSelector('.structure-choices')
  await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input'); await page.click('[data-testid=merge-photo-questions]')
  await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 1)
  await page.click('.candidate-detail .card-actions button'); await page.waitForSelector('[aria-label="核对题目完整性"]')
  assert.equal(calls.includes('structure'), true)
  assert.equal(await page.$eval('.verification button.primary', node => node.disabled), true)
  await page.click('.candidate-top > label input'); await page.waitForFunction(() => !document.querySelector('.candidate-top > label input')?.checked && !document.querySelector('.verification input[type=checkbox]')?.disabled)
  await page.click('.verification input[type=checkbox]'); await page.click('.verification label:last-of-type input')
  assert.equal(await page.$eval('.verification button.primary', node => node.disabled), false)
  await page.click('.verification button.primary'); await page.waitForSelector('.learning-map'); assert.match(await page.$eval('.learning-map', node => node.textContent), /未收录题学习地图/)
  assert.equal(batch.candidates[0].wrongQuestionId, null); assert.equal(batch.candidates[0].selected, false); assert.match(new URL(page.url()).pathname, /photo-study\/sessions\//)
  assert.deepEqual(calls.slice(-2), ['verify', 'teacher'])
 } finally { await browser.close() }
})

for (const collected of [false, true]) test(`all upload sources restore the same learning session ${collected ? 'after collection' : 'before collection'}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111', presentations = [], teachers = []
 let delayPresentation = false
 const batch = { id: 'source-batch', name: '本次上传', revision: 4, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: collected ? 7 : null, status: collected ? 'completed' : 'draft', pages: [{ id: 'p1', order: 0, width: 1, height: 1 }], candidates: [1, 2].map(n => ({ id: `c${n}`, revision: 3, sessionId: n === 1 ? sid : null, regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], selected: false, status: collected ? 'collected' : 'ready', card: { title: `保留原题 ${n}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, wrongQuestionId: collected ? 40 + n : null, error: null, verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' } })) }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/photo-study/batches')) return reply({ items: [batch], nextOffset: null })
   if (path.endsWith('/source-batch')) return reply(batch)
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); presentations.push(body); if (body.viewState) batch.viewState = body.viewState; if (body.name) batch.name = body.name; if (body.candidateIds) batch.candidates = body.candidateIds.map(id => batch.candidates.find(item => item.id === id)); batch.revision++; if (delayPresentation && body.viewState) return setTimeout(() => reply(batch), 600); return reply(batch) }
   if (path.endsWith('/structure')) { const body = JSON.parse(request.postData()); assert.equal(body.allowProtectedRevision, true); assert.equal(body.candidates.length, collected ? 2 : 1); batch.status = 'draft'; batch.candidates = [{ ...batch.candidates.find(item => item.id === 'c1'), id: 'successor', revision: 1, status: 'located', card: null, sessionId: null, wrongQuestionId: null, verification: null, regions: body.groups[0].regions }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { teachers.push(JSON.parse(request.postData())); return reply({ sessionId: sid, wrongQuestionId: collected ? 41 : null }) }
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: collected ? 41 : null, version: 1, phase: 'guide', question: { title: '保留原题 1', hasSourceImage: false }, messages: [], learningMap: { content: '保留学习地图' } })
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/draft')) return reply(null)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/wrong-book`); await page.waitForSelector('.header-actions .source-history-toggle'); await page.click('.header-actions .source-history-toggle'); await page.waitForSelector('.source-group'); await page.click('.source-group')
  await page.waitForSelector('.candidate-detail'); assert.match(await page.$eval('.candidate-detail', node => node.textContent), /继续学习/)
  await page.evaluate(() => { document.querySelector('.photo-study').style.minHeight = '2500px'; const container = document.querySelector('.content-body'); container.scrollTop = 300; container.dispatchEvent(new Event('scroll')) })
  await page.waitForFunction(() => !document.querySelector('.notice[role=status]')?.textContent.includes('正在保存'))
  await new Promise(resolve => setTimeout(resolve, 1500))
  const stateWrites = presentations.filter(body => body.viewState).length
  await page.evaluate(() => { const container = document.querySelector('.content-body'); for (let i = 0; i < 8; i++) container.dispatchEvent(new Event('scroll')) })
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.equal(presentations.filter(body => body.viewState).length, stateWrites, 'unchanged scroll events must not write presentation again')
  delayPresentation = true
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 450 })
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => node.textContent.includes('正在保存本次上传')))
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 650 })
  await new Promise(resolve => setTimeout(resolve, 2200))
  assert.equal(batch.viewState.scrollTop, 650, 'scroll changed during a write must be saved after that response')
  assert.equal(presentations.filter(body => body.viewState).length - stateWrites, 2, 'each changed position writes once')
  delayPresentation = false


  assert.equal(await page.$('.source-name'), null); assert.equal(batch.name, '本次上传'); await page.click('.correction-toggle'); await page.waitForSelector('.source-filter')
  await page.click('.candidate-card:first-child > .card-actions button:last-child'); await page.waitForFunction(() => document.querySelector('.candidate-card:last-child textarea')?.value === '保留原题 1'); await page.click('.candidate-card:first-child .candidate-title'); await page.waitForFunction(() => document.querySelector('.candidate-card:first-child textarea')?.value === '保留原题 2')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid); assert.equal(presentations.filter(body => body.name || body.candidateIds).length, 1)
  await page.click('.candidate-card:last-child .candidate-title'); await page.select('.source-filter select', 'learned')
  await page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '继续学习').click())
  await page.waitForSelector('.learning-map'); await page.waitForSelector('.original-image .preview img'); assert.match(await page.$eval('.learning-map', node => node.textContent), /保留学习地图/)
  assert.equal(teachers.length, 1); assert.equal(teachers[0].expectedRevision, 3)
  await page.click('[aria-label="返回本次上传"]'); await page.waitForSelector('.candidate-detail'); await page.click('.correction-toggle'); await page.waitForSelector('.source-filter'); assert.match(await page.$eval('.candidate-detail textarea', node => node.value), /保留原题 1/); assert.equal(await page.$eval('.source-filter select', node => node.value), 'learned'); assert.equal(batch.viewState.filter, 'learned')
  assert.equal(await page.$eval('.candidate-detail textarea', node => node.readOnly), true)
  if (collected) { await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input') }
  const requestCorrection = () => collected ? page.click('[data-testid=merge-photo-questions]') : page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '纠正识别').click())
  await requestCorrection(); await page.waitForSelector('[aria-label="确认纠正识别"]'); await page.click('[aria-label="确认纠正识别"] button:first-of-type')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid)
  await requestCorrection(); await page.click('[aria-label="确认纠正识别"] button:last-of-type'); await page.waitForFunction(() => !document.querySelector('.candidate-detail textarea'))
  assert.equal(batch.candidates[0].sessionId, null); assert.equal(batch.candidates[0].verification, null); assert.equal(await page.$('.verification'), null)
 } finally { await browser.close() }
})
