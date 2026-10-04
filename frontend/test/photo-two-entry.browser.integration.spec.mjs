import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const fixture = new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)
const image = readFileSync(fixture), png = image.toString('base64')
for (const flow of ['desktop', 'mobile', 'teacher-desktop', 'teacher-mobile', 'manual-desktop', 'manual-mobile', 'single-desktop', 'single-mobile', 'incomplete-desktop', 'incomplete-mobile']) test(`two-entry acquisition and explicit verification ${flow}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const mobile = flow.endsWith('mobile'), manual = flow.startsWith('manual'), teacherIntent = flow.startsWith('teacher'), incomplete = flow.startsWith('incomplete'), single = incomplete || flow.startsWith('single')
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], initialMode = manual ? 'collect' : 'teacher'
 let batch = { id: 'new-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: initialMode, collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.setViewport({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({ id: `p${batch.pages.length + 1}`, order: batch.pages.length, width: 1024, height: 1536 }); batch.revision++; return reply(batch) }
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(JSON.parse(request.postData()).mode, initialMode); return reply(batch) }
   if (path.endsWith('/intention')) { calls.push('intention'); batch.mode = JSON.parse(request.postData()).mode; batch.revision++; batch.decisionRevision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { const action = JSON.parse(request.postData()).action; calls.push(action); batch.acquisitionStatus = action === 'end' ? 'ended' : 'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/candidates') && request.method() === 'POST') { calls.push('manual-region'); batch.candidates = [{ id: 'manual', revision: 1, regions: JSON.parse(request.postData()).regions, selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) { calls.push('locate'); if (!calls.includes('end')) assert.equal(batch.acquisitionStatus, 'collecting', 'upload locates while collection stays open'); if (manual) return request.respond({ status: 422, contentType: 'application/json', body: JSON.stringify({ code: 422, message: '未能自动框出题目' }) }); const pageId = path.split('/').at(-2); if (single && !batch.candidates.length) batch.candidates = [{ id: 'c1', revision: 1, regions: batch.pages.map(page => ({ pageId: page.id, rect: { x: 100, y: 240, width: 800, height: 800 } })), selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }]; else if (!single && !batch.candidates.some(candidate => candidate.regions.some(region => region.pageId === pageId))) batch.candidates.push({ id: `c${pageId.slice(1)}`, revision: 1, regions: [{ pageId, rect: { x: 100, y: 240, width: 800, height: 800 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }); batch.revision++; return reply(batch) }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, JSON.parse(request.postData()).patch); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); const candidate = batch.candidates.find(item => path.includes(item.id)); Object.assign(candidate, { revision: candidate.revision + 1, status: incomplete ? 'needs_review' : 'ready', recognitionEvidence: { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'not_provided', source: 'image' }, card: { title: `测试题 ${candidate.id}`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }); batch.revision++; return reply(candidate) }
   if (path.endsWith('/structure')) { calls.push('structure'); const body = JSON.parse(request.postData()); assert.equal(body.groups.length, 1); assert.equal(body.candidates.length, 2); batch.candidates = [{ ...batch.candidates[0], id: 'merged', revision: 1, status: 'located', card: null, regions: body.groups[0].regions }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/verify')) { const verification = JSON.parse(request.postData()).verification; if (teacherIntent || single) assert.deepEqual(verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'not_provided', source: 'image' }); calls.push('verify'); const candidate = batch.candidates.find(item => path.includes(item.id)); candidate.verification = verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { const candidate = batch.candidates.find(item => path.includes(item.id)); if (!teacherIntent && !single) assert.equal(candidate.selected, false); assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed); assert.equal(candidate.wrongQuestionId, null); calls.push('teacher'); candidate.sessionId = '11111111-1111-4111-8111-111111111111'; return reply({ sessionId: candidate.sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId: '11111111-1111-4111-8111-111111111111', wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '测试题 merged', hasSourceImage: false }, messages: [], learningMap: { content: '未收录题学习地图' } })
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); if (body.viewState) batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/new-batch')) return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=${initialMode}`)
  await page.waitForSelector(mobile ? '.photo-camera' : '.desktop-upload')
  assert.equal(await page.$('.mode-switch, .desktop-modes, .source-name'), null, 'capture has no mode selector or naming form')
  async function upload(count) {
   if (mobile && !await page.$('.photo-camera')) { await page.click('.capture-toolbar > button'); await page.waitForSelector('.photo-camera') }
   await page.evaluate((png, count, mobile) => { const transfer = new DataTransfer(); for (let i = 0; i < count; i++) transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], `q${i}.png`, { type: 'image/png' })); const input = document.querySelector(mobile ? '.photo-camera input[type=file]' : 'input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png, count, mobile)
  }
  await upload(2)
  await page.waitForFunction(() => document.querySelector('.region-picker img')?.complete && !document.querySelector('.region-box.active')?.disabled)
  if (!manual && !teacherIntent && !single) { assert.equal(calls.includes('recognize'),false,'default multi-question capture first shows every frame');assert.equal(calls.includes('verify'),false);await page.click('.capture-intent button:last-child') }
  if (!manual && !teacherIntent) await page.waitForFunction(count=>document.querySelectorAll('.manual-title-preview').length===count&&document.querySelector('.region-box.active')?.disabled===false,{},single?1:2)
  assert.equal(batch.pages.length, 2)
  assert.equal(calls.filter(call => call === 'upload').length, 2); assert.equal(calls.filter(call => call === 'locate').length, single ? 1 : 2)
  assert.equal(calls.some(call => ['teacher', 'verify'].includes(call)), false, 'upload never infers the human review or opens learning')
  assert.equal(batch.acquisitionStatus, manual || teacherIntent ? 'collecting' : 'ended')
  assert.equal(calls.filter(call => call === 'recognize').length, manual || teacherIntent ? 0 : single ? 1 : 2, 'single questions and collection recognize automatically')
  if (mobile) assert.equal(await page.$('.photo-camera'), null, 'successful upload closes camera and reveals the image directly')
  assert.deepEqual(await page.$$eval('.capture-intent button', nodes => nodes.map(node => node.textContent)), ['解题', '错题本'])
  assert.equal(await page.$('.learning-map'), null, 'review precedes learning')
  if (manual) {
   await page.click('.simple-empty button'); await page.waitForSelector('.capture-recognize:not(:disabled)')
   assert.equal(calls.includes('manual-region'), true); assert.equal(calls.includes('verify'), false)
   await page.click('.capture-recognize'); await page.waitForSelector('.manual-title-preview')
   assert.equal(calls.filter(call => call === 'end').length, 1); assert.equal(calls.filter(call => call === 'recognize').length, 1); assert.equal(calls.includes('teacher'), false); assert.equal(batch.candidates[0].wrongQuestionId, null); assert.equal(calls.includes('verify'), false)
   assert.equal(await page.$('.verification'), null, 'collection presents one final confirmation rather than a per-question confirmation stop'); return
  }
  if (teacherIntent) {
   await page.click('.region-box.active'); await page.waitForSelector('.verification button.primary:not(:disabled)')
   assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
   assert.equal(calls.filter(c => c === 'recognize').length, 1); assert.equal(batch.candidates.find(item => item.id === 'c1').card, null, 'learning recognizes only the selected second-page candidate')
   assert.equal(await page.$eval('.verification button.primary', button => button.textContent), '核对无误，进入学习')
   await page.click('.verification button.primary'); await page.waitForSelector('.learning-map')
   assert.equal(await page.$('.candidate-top input'), null, 'learning does not require collection or notebook')
   assert.deepEqual(calls.slice(-2), ['verify', 'teacher']); assert.equal(batch.candidates.length, 2); assert.equal(batch.candidates.find(item => item.id === 'c2').sessionId, '11111111-1111-4111-8111-111111111111'); assert.equal(batch.targetNotebookId, null); return
  }
  if (single) {
   assert.equal(batch.mode, 'teacher'); assert.equal(batch.candidates.length, 1); assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
   assert.equal(await page.$eval('.verification button.primary', button => button.disabled), incomplete)
   if (incomplete) {
    await page.click('.verification button.primary'); assert.equal(calls.includes('verify'), false)
    assert.match(await page.$eval('.verification [role=alert]', node => node.textContent), /必要图表/)
    await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click())
    await page.waitForSelector(mobile ? '.photo-camera' : '.capture-pages'); await upload(1)
    await page.waitForFunction(()=>document.querySelectorAll('.capture-thumbnails button').length===3&&document.querySelector('.capture-thumbnails button:last-child')?.getAttribute('aria-pressed')==='true'&&document.querySelector('.capture-toolbar > button:last-child')?.disabled===false&&document.querySelector('.region-stage img')?.complete)
    assert.equal(await page.$('.inline-study,.learning-map'),null,'an empty supplemental page cannot automatically reopen the old incomplete question');assert.equal(batch.candidates[0].status,'needs_review');assert.equal(batch.candidates[0].verification,undefined)
    assert.equal(batch.pages.length, 3); assert.equal(batch.candidates.length, 1); assert.equal(batch.id, 'new-batch'); assert.equal(calls.includes('teacher'), false)
   } else { await page.click('.verification button.primary'); await page.waitForSelector('.learning-map'); assert.deepEqual(calls.slice(-2), ['verify', 'teacher']) }
   return
  }
  assert.equal(batch.mode, 'collect'); assert.equal(await page.$('.target-row, .source-filter, .region-tools, .verification'), null, 'ordinary collection keeps all results and one final confirmation')
  assert.equal(await page.$$eval('.manual-title-preview', nodes => nodes.length), 2, 'both recognition results are visible without a selection detour')
  assert.equal(calls.includes('verify'), false); assert.equal(calls.includes('teacher'), false)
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

test('single uploaded question recognizes automatically and enters inline learning only after review', { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111', calls = []
 const candidate = { id: 'direct-c1', revision: 1, regions: [{ pageId: 'direct-p1', rect: { x: 100, y: 240, width: 800, height: 800 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }
 const batch = { id: 'direct-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'teacher', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && request.method() === 'POST') return reply(batch)
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({id:`direct-p${batch.pages.length+1}`,order:batch.pages.length,width:1024,height:1536}); batch.revision++; return reply(batch) }
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   if (path.endsWith('/locate')) { calls.push('locate'); if(batch.pages.length===1)batch.candidates=[candidate]; batch.revision++; return reply(batch) }
   if(path.endsWith('/acquisition')){const action=JSON.parse(request.postData()).action;assert.ok(['end','resume'].includes(action));if(action==='resume')assert.equal(candidate.sessionId,sid,'supplemental capture resumes the acquisition after a learned question');else assert.equal(candidate.sessionId,undefined,'only the initial unlearned question ends acquisition automatically');calls.push(action);batch.acquisitionStatus=action==='end'?'ended':'collecting';batch.revision++;return reply(batch)}
   if (path.endsWith('/recognize')) { calls.push('recognize'); Object.assign(candidate, { revision: candidate.revision + 1, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' }, referenceAnswer:{value:'尚未核对的参考答案',source:'model_reference'},card: { title: '解方程：$2(x+3)=14$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }); batch.revision++; return reply(candidate) }
   if (path.endsWith('/verify')) { const body = JSON.parse(request.postData()); assert.deepEqual(body.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' }); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(candidate.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'image' }); calls.push('teacher'); candidate.sessionId = sid; return reply({ sessionId: sid, wrongQuestionId: null }) }
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '解方程：$2(x+3)=14$', hasSourceImage: false }, messages: [], learningMap: { content: '先两边同除以 2，再减去 3。' } })
   if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); if (body.viewState) batch.viewState = body.viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/direct-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study`)
  await page.waitForSelector('.desktop-upload')
  await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'one-question.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  await page.waitForSelector('.inline-study .verification button.primary:not(:disabled)')
  assert.deepEqual(calls, ['upload', 'locate', 'end', 'recognize'], 'one question is recognized without a box click or implicit review')
  assert.equal(await page.$('.learning-map,.photo-session-coach'),null);assert.doesNotMatch(await page.$eval('.inline-study',node=>node.textContent),/尚未核对的参考答案/,'the review does not expose an answer before confirmation')
  await page.click('.verification button.primary')
  await page.waitForSelector('.inline-study .learning-map');assert.equal(new URL(page.url()).pathname,'/student/photo-study')
  await page.waitForSelector('.learning-map')
  assert.match(await page.$eval('.learning-map', node => node.textContent), /先两边同除以 2/)
  assert.equal(await page.$('.verification'), null, 'completed review gives way to the four-step learning workspace')
  assert.deepEqual(calls,['upload','locate','end','recognize','verify','teacher'])
  const uploads=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith('/pages'))
  const chooser=page.waitForFileChooser();await page.click('.capture-toolbar > button:last-child');await (await chooser).accept([fixture.pathname]);await uploads
  await page.waitForFunction(()=>document.querySelectorAll('.capture-thumbnails button').length===2&&!document.querySelector('.capture-toolbar > button:last-child')?.disabled)
  assert.equal(batch.pages.length,2);assert.deepEqual(calls,['upload','locate','end','recognize','verify','teacher','resume','upload','locate'],'adding an empty page cannot resume or reconfirm the previous learned question')
  assert.equal(await page.$('.learning-map'),null,'an empty newly uploaded page does not show the old session')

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
  const positionRequest = position => request => request.url().endsWith('/presentation') && JSON.parse(request.postData()).viewState?.scrollTop === position
  const firstPositionWrite = page.waitForRequest(positionRequest(450))
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 450 })
  await firstPositionWrite
  const finalPositionWrite = page.waitForResponse(response => positionRequest(650)(response.request()))
  await page.evaluate(() => { document.querySelector('.content-body').scrollTop = 650 })
  assert.equal((await finalPositionWrite).status(), 200)
  await page.waitForFunction(() => { const edit = document.querySelector('.correction-toggle'); return edit && !edit.disabled })
  assert.equal(batch.viewState.scrollTop, 650, 'scroll changed during a write must be saved after that response')
  assert.equal(presentations.filter(body => body.viewState).length - stateWrites, 2, 'each changed position writes once')
  delayPresentation = false


  assert.equal(await page.$('.source-name'), null); assert.equal(batch.name, '本次上传'); await page.click('.correction-toggle'); await page.waitForSelector('.source-filter')
  await page.click('.candidate-card:first-child > .card-actions button:last-child'); await page.waitForFunction(() => document.querySelector('.candidate-card:last-child textarea')?.value === '保留原题 1'); await page.click('.candidate-card:first-child .candidate-title'); await page.waitForFunction(() => document.querySelector('.candidate-card:first-child textarea')?.value === '保留原题 2')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid); assert.equal(presentations.filter(body => body.name || body.candidateIds).length, 1)
  await page.click('.candidate-card:last-child .candidate-title'); await page.select('.source-filter select', 'learned')
  await page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '继续学习').click())
  await page.waitForSelector('.learning-map'); await page.waitForSelector('.capture-pages .region-stage img'); assert.match(await page.$eval('.learning-map', node => node.textContent), /保留学习地图/)
  assert.equal(teachers.length, 1); assert.equal(teachers[0].expectedRevision, 3)
  await page.click('.inline-correction'); await page.waitForSelector('.candidate-detail'); if(!await page.$('.source-filter'))await page.click('.correction-toggle'); await page.waitForSelector('.source-filter'); assert.match(await page.$eval('.candidate-detail textarea', node => node.value), /保留原题 1/); assert.equal(await page.$eval('.source-filter select', node => node.value), 'learned'); assert.equal(batch.viewState.filter, 'learned')
  assert.equal(await page.$eval('.candidate-detail textarea', node => node.readOnly), true)
  if (collected) { await page.click('.structure-choices label:first-child input'); await page.click('.structure-choices label:last-child input') }
  const requestCorrection = () => collected ? page.click('[data-testid=merge-photo-questions]') : page.$$eval('.candidate-detail button', buttons => buttons.find(button => button.textContent.trim() === '纠正识别').click())
  await requestCorrection(); await page.waitForSelector('[aria-label="确认纠正识别"]'); await page.click('[aria-label="确认纠正识别"] button:first-of-type')
  assert.equal(batch.candidates.find(item => item.id === 'c1').sessionId, sid)
  await requestCorrection(); await page.click('[aria-label="确认纠正识别"] button:last-of-type'); await page.waitForFunction(() => !document.querySelector('.candidate-detail textarea'))
  assert.equal(batch.candidates[0].sessionId, null); assert.equal(batch.candidates[0].verification, null); assert.equal(await page.$('.verification'), null)
 } finally { await browser.close() }
})

for (const mobile of [false, true]) for (const initialCount of [1, 3]) test(`automatic crop layout ${mobile ? 'mobile' : 'desktop'} ${initialCount} images`, { skip: !base || !chrome, timeout: 40000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = [], savedRegions = []
 const batch = { id: 'layout-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.setViewport({ width: mobile ? 390 : 1440, height: mobile ? 844 : 900, hasTouch: mobile })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && request.method() === 'POST') return reply(batch)
   if (path.endsWith('/pages') && request.method() === 'POST') { calls.push('upload'); batch.pages.push({ id: `p${batch.pages.length + 1}`, order: batch.pages.length, width: 1024, height: 1536 }); batch.revision++; return reply(batch) }
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/locate')) {
    assert.equal(batch.acquisitionStatus, 'collecting'); calls.push('locate')
    const pageId = path.split('/').at(-2)
    for (const [index, rect] of [{ x: 60, y: 140, width: 720, height: 420 }, { x: 60, y: 650, width: 720, height: 400 }].entries()) batch.candidates.push({ id: `${pageId}-q${index + 1}`, revision: 1, regions: [{ pageId, rect }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null })
    batch.revision++; return reply(batch)
   }
   if (request.method() === 'PATCH' && path.includes('/candidates/')) { const candidate = batch.candidates.find(item => path.includes(item.id)), patch = JSON.parse(request.postData()).patch; savedRegions.push({ id: candidate.id, regions: patch.regions }); Object.assign(candidate, patch); Object.assign(candidate, { status: 'located', recognitionEvidence: null, verification: null }); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/layout-batch')) return reply(batch)
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/acquisition')) { const action=JSON.parse(request.postData()).action; calls.push(action); batch.acquisitionStatus=action==='end'?'ended':'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { const candidate=batch.candidates.find(item=>path.includes(item.id)); calls.push(`recognize:${candidate.id}`); Object.assign(candidate,{status:'ready',revision:candidate.revision+1,card:{title:`试卷题 ${candidate.id}`,type:'short_answer',subject:'数学',options:[],userAnswer:''},recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}}); batch.revision++; return reply(candidate) }
   if (path.endsWith('/teacher') || path.endsWith('/collect') || path.endsWith('/verify')) { calls.push('unexpected-next-step'); assert.fail('crop interactions cannot check, teach, or collect') }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect`)
  await page.waitForSelector(mobile ? '.photo-camera' : '.desktop-upload')
  await page.evaluate((png, count, mobile) => { const transfer = new DataTransfer(); for (let i = 0; i < count; i++) transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], `paper-${i + 1}.png`, { type: 'image/png' })); const input = document.querySelector(mobile ? '.photo-camera input[type=file]' : 'input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png, initialCount, mobile)
  await page.waitForFunction(() => document.querySelectorAll('.photo-workspace .region-box').length === 2 && document.querySelectorAll('.manual-title-preview').length > 0 && !document.querySelector('.region-box.active')?.disabled)
  assert.equal(batch.acquisitionStatus, 'ended'); assert.equal(calls.filter(call => call === 'locate').length, initialCount)
  assert.equal(await page.$('.desktop-upload, .image-preview, .region-tools, .photo-camera'), null, 'upload reveals the boxed original and all recognition results without a preview detour')
  assert.equal(await page.$$eval('.capture-intent button', buttons => buttons.map(button => button.textContent).join('|')), '解题|错题本');assert.equal(await page.$('.verification'),null,'batch collection has no per-question confirmation stop')
  assert.equal(await page.$$eval('.photo-workspace .gesture-handle', handles => handles.length), 4, 'selected box has four corner handles')
  assert.equal(await page.$$eval('.page-switch button', buttons => buttons.length), initialCount === 1 ? 0 : 3)
  const layout = await page.evaluate(() => {
   const stage = document.querySelector('.photo-workspace .region-stage').getBoundingClientRect(), next = document.querySelector('.review-footer').getBoundingClientRect(), root = document.querySelector('.content-body')
   return { width: innerWidth, stage: { width: stage.width, height: stage.height, top: stage.top }, next: { bottom: next.bottom, width: next.width }, overflow: document.documentElement.scrollWidth > innerWidth + 1 || !!root && root.scrollWidth > root.clientWidth + 1 }
  })
  assert.equal(layout.overflow, false, 'crop has no horizontal overflow'); assert.ok(layout.stage.width >= (mobile ? 300 : 600), 'image is the primary workspace'); assert.ok(layout.stage.height >= (mobile ? 180 : 300) && layout.stage.height <= (mobile ? 280 : 560))
  assert.equal(await page.$$eval('.manual-title-preview', nodes => nodes.length), initialCount * 2, 'every automatically boxed question exposes its recognition result')
  if (process.env.PHOTO_LAYOUT_SCREENSHOTS) { mkdirSync(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `photo-crop-${mobile ? 'mobile' : 'desktop'}-${initialCount}-images.png`), fullPage: true }) }

  const touch = mobile ? await page.createCDPSession() : null
  async function drag(from, to) {
   if (touch) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let step = 1; step <= 4; step++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * step / 4, y: from.y + (to.y - from.y) * step / 4 }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
   } else { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up() }
  }
  if (mobile) await page.evaluate(() => document.querySelector('.region-stage').addEventListener('pointerdown', event => { window.__cropPointerType = event.pointerType }, { once: true }))
  const callsBeforeCrop = [...calls]
  const candidate = batch.candidates.find(item => item.id === `p${initialCount}-q1`), beforeMove = { ...candidate.regions[0].rect }
  const box = await page.$('.photo-workspace .region-box.active'), bounds = await box.boundingBox(), saveMove = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await drag({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, { x: bounds.x + bounds.width / 2 + 16, y: bounds.y + bounds.height / 2 + 12 }); await saveMove
  if (mobile) assert.equal(await page.evaluate(() => window.__cropPointerType), 'touch', 'mobile drag follows a real touch pointer')
  await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.ok(candidate.regions[0].rect.x > beforeMove.x && candidate.regions[0].rect.y > beforeMove.y, 'drag saves the adjusted natural-image coordinates')
  const beforeResize = { ...candidate.regions[0].rect }, handle = await page.$('.photo-workspace .gesture-handle.resize'), corner = await handle.boundingBox(), saveResize = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await drag({ x: corner.x + corner.width / 2, y: corner.y + corner.height / 2 }, { x: corner.x + corner.width / 2 + 8, y: corner.y + corner.height / 2 + 10 }); await saveResize
  await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.ok(candidate.regions[0].rect.width > beforeResize.width && candidate.regions[0].rect.height > beforeResize.height, 'corner resize saves the new width and height')
  await page.focus('.photo-workspace .region-box.active')
  const beforeKey = candidate.regions[0].rect.x, saveKey = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/'))
  await page.keyboard.press('ArrowRight'); await saveKey; await page.waitForFunction(() => !document.querySelector('.region-box.active')?.disabled)
  assert.equal(candidate.regions[0].rect.x, beforeKey + 1, 'keyboard can adjust the selected box precisely'); assert.equal(savedRegions.length, 3)
  const savedRect = { ...candidate.regions[0].rect }
  assert.deepEqual(calls,callsBeforeCrop,'moving, resizing and keyboard adjustment cannot execute recognition or confirmation');assert.equal(candidate.status,'located');assert.equal(candidate.recognitionEvidence,null);assert.equal(candidate.verification,null)
  await page.click('.photo-workspace .region-box:not(.active)'); assert.equal(await page.$eval('.photo-workspace .region-index.active', node => node.textContent), String(initialCount * 2), 'tap selects another box without hiding the first box')

  if (initialCount === 3) { await page.click('.page-switch button:first-child'); await page.waitForFunction(() => document.querySelector('.photo-workspace .region-index.active')?.textContent === '1'); assert.equal(await page.$$eval('.photo-workspace .region-box', boxes => boxes.length), 2); assert.equal(await page.$eval('.page-switch button:first-child', button => button.getAttribute('aria-pressed')), 'true') }
  await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click())
  await page.waitForSelector(mobile ? '.photo-camera' : '.capture-toolbar > button:not(:disabled)')
  if (mobile) {
   assert.equal(await page.$('.camera-next'), null, 'camera only captures; business actions stay below the crop')
   const chooser = page.waitForFileChooser(); await page.click('.photo-camera [aria-label="从相册选图"]'); await (await chooser).accept([fixture.pathname])
  } else { const chooser = page.waitForFileChooser(); await page.click('.capture-toolbar > button'); await (await chooser).accept([fixture.pathname]) }
  if (initialCount === 1) {
   await page.waitForFunction(() => document.querySelectorAll('.page-switch button').length === 2 && !document.querySelector('.region-box.active')?.disabled)
   assert.equal(batch.pages.length, 2); assert.equal(await page.$('.photo-camera'), null); assert.equal(await page.$$eval('.page-switch button', buttons => buttons.length), 2)
   await page.click('.page-switch button:first-child'); await page.waitForFunction(() => document.querySelector('.photo-workspace .region-index.active')?.textContent === '1')
   assert.deepEqual(batch.candidates.find(item => item.id === candidate.id).regions[0].rect, savedRect, 'adjusted region survives adding an image and returning to its thumbnail')
  } else {
   await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => node.textContent.includes('最多 3 张'))); assert.equal(batch.pages.length, 3)
   if (mobile) { await page.click('.photo-camera [aria-label="关闭拍题"]'); await page.waitForSelector('.photo-camera', { hidden: true }) }
  }
  assert.equal(batch.acquisitionStatus, initialCount === 1 ? 'ended' : 'collecting'); assert.equal(calls.includes('unexpected-next-step'), false)
 } finally { await browser.close() }
})

const reviewSizes = [{ width: 320, height: 700 }, { width: 390, height: 844 }, { width: 667, height: 375 }, { width: 1440, height: 900 }]
const reviewCases = ['teacher', 'collect'].flatMap(mode => [...reviewSizes.map(size => ({ mode, size, incomplete: false })), { mode, size: reviewSizes[1], incomplete: true }, { mode, size: reviewSizes[1], incomplete: true, noEvidence: true }])
for (const { mode, size, incomplete, noEvidence } of reviewCases) test(`simple photo review ${mode} ${size.width}x${size.height}${incomplete ? noEvidence ? ' missing model evidence remains blocked' : ' missing material remains blocked' : ''}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sessionId = '11111111-1111-4111-8111-111111111111', calls = []
 const candidate = { id: 'review-c1', revision: 1, regions: [{ pageId: 'review-p1', rect: { x: 80, y: 300, width: 860, height: 650 } }], selected: true, status: incomplete ? 'needs_review' : 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null, referenceAnswer:{value:'不应提前显示的模型参考答案',source:'model_reference'}, recognitionEvidence: { complete: !incomplete, missing: incomplete ? ['必要图表'] : [], answerStatus: 'readable', source: 'image' }, card: { title: '分解因式：$x^2 - 6x + 9 = ( )$', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }], userAnswer: 'B' } }
 if (noEvidence) { candidate.status = 'ready'; candidate.recognitionEvidence = null }
 const batch = { id: 'review-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode, collectionStyle: 'batch', targetNotebookId: mode === 'collect' ? 7 : null, status: 'draft', pages: [{ id: 'review-p1', order: 0, width: 1024, height: 1536 }], candidates: [candidate] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport(size)
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-review-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image') || path.endsWith('/source-image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/review-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/candidates/review-c1') && request.method() === 'PATCH') { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); calls.push('patch'); Object.assign(candidate, body.patch); Object.assign(candidate, { status: 'located', recognitionEvidence: null, verification: null }); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); assert.equal(candidate.status,'located'); assert.equal(candidate.recognitionEvidence,null); assert.equal(candidate.verification,null); candidate.status='ready'; candidate.recognitionEvidence={complete:true,missing:[],answerStatus:'readable',source:'user'}; candidate.revision++; batch.revision++; return reply(candidate) }
   if (path.endsWith('/verify')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.verification.complete, true); assert.equal(body.verification.structureConfirmed, true); calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed, 'learning follows a real user confirmation'); calls.push('teacher'); candidate.sessionId = sessionId; return reply({ sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/collect')) { const body = JSON.parse(request.postData()); assert.equal(body.targetNotebookId, 7); assert.equal(body.candidates.length, 1); assert.ok(candidate.verification?.complete && candidate.verification.structureConfirmed, 'collection requires the saved human check'); calls.push('collect'); candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.status = 'completed'; batch.revision++; return reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }]) }
   if (path.endsWith('/coaching')) return reply({ sessionId, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: true }, messages: [], learningMap: { content: '完全平方公式' } })
   if (path.endsWith('/acquisition')) { const action=JSON.parse(request.postData()).action;calls.push(action);batch.acquisitionStatus=action==='end'?'ended':'collecting';batch.revision++;return reply(batch) }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?batch=review-batch&mode=${mode}`)
  await page.waitForSelector('.simple-review .manual-title-preview'); await page.waitForSelector('.original-panel .region-stage img')
  assert.deepEqual(calls, [], 'opening a recognized source cannot check, collect, or teach automatically')
  assert.equal(await page.$('.simple-review .review-heading, .manual-question-label, .manual-hint, .photo-header span, .page-switch'), null, 'single review has no repeated title, counter, status row, or helper label')
  assert.equal(await page.$eval('.correction-toggle', button => button.textContent), '修改题目')
  assert.equal(await page.$eval('.correction-toggle', button => Number.parseFloat(getComputedStyle(button).fontSize)), 16)
  assert.equal(await page.$eval('.manual-question', node => getComputedStyle(node).borderTopWidth), '0px', 'question content has no nested card')
  assert.equal(await page.$$eval('.manual-option-preview', buttons => buttons.length), 2)
  if(mode==='teacher') assert.equal(await page.$eval('.verification button.primary', button => button.textContent),'核对无误，进入学习')
  else assert.equal(await page.$('.verification'),null,'collection uses its final confirmation rather than a repeated per-question check')
  const layout = await page.evaluate(() => {
   const original = document.querySelector('.original-panel .region-stage').getBoundingClientRect(), review = document.querySelector('.batch-review').getBoundingClientRect(), body = document.querySelector('.content-body')
   return { height: original.height, sourceRight: original.right, reviewLeft: review.left, overflow: document.documentElement.scrollWidth > innerWidth + 1 || !!body && body.scrollWidth > body.clientWidth + 1, targets: [...document.querySelectorAll('.batch-review button')].map(button => button.getBoundingClientRect().height) }
  })
  assert.equal(layout.overflow, false, 'review does not overflow the page horizontally')
  assert.ok(layout.targets.every(height => height >= 44), 'every review action has a full touch target')
  if (size.width <= 768) assert.ok(layout.height <= (mode === 'teacher' ? 300 : size.height < size.width ? 220 : 280), 'mobile source leaves room for the question and actions')
  if (size.width === 1440 || size.width === 667 && mode === 'collect') assert.ok(layout.reviewLeft >= layout.sourceRight, 'landscape and desktop keep source and question side by side')
  const confirmSelector=mode==='teacher'?'.verification button.primary':'.review-footer button.primary'
  assert.equal(await page.$eval(confirmSelector, button => button.disabled), incomplete,'missing recognition evidence blocks the final review action')
  if(mode==='collect')assert.equal(await page.$eval(confirmSelector,button=>button.textContent),`确认加入错题本 ${incomplete?0:1} 道`)
  if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-review-${mode}-${size.width}${incomplete ? '-missing' : ''}.png`), fullPage: true }) }
  if (incomplete) {
   if (!noEvidence && mode==='teacher') { assert.match(await page.$eval('.verification [role=alert]', node => node.textContent), /必要图表/); assert.equal(await page.$eval('.verification [role=alert]', node => Number.parseFloat(getComputedStyle(node).fontSize)), 16) }
   await page.click(confirmSelector); assert.deepEqual(calls, [], 'missing evidence cannot be bypassed by clicking the disabled action')
   await page.$$eval('.review-footer button', buttons => buttons.find(button => button.textContent === '继续补拍').click()); await page.waitForSelector('.capture-pages')
   assert.deepEqual(calls, ['resume']); assert.equal(batch.id, 'review-batch'); return
  }
  await page.click('.correction-toggle'); await page.waitForSelector('.card-fields textarea')
  assert.doesNotMatch(await page.$eval('.batch-review',node=>node.textContent),/不应提前显示的模型参考答案/,'opening the correction editor cannot reveal answers before human confirmation')
  const saved = page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes('/candidates/review-c1')); saved.catch(() => {})
  await page.click('.card-fields textarea'); await page.keyboard.down('Meta'); await page.keyboard.press('A'); await page.keyboard.up('Meta'); await page.keyboard.type('分解因式：$x^2 - 6x + 9$ =（ ）'); await page.keyboard.press('Tab'); await saved
  await page.waitForFunction(() => document.querySelector('.card-fields textarea')?.readOnly === false)
  await page.click('.correction-toggle'); await page.waitForSelector('.manual-title-preview')
  assert.deepEqual(calls,['patch']);assert.equal(candidate.status,'located');assert.equal(candidate.recognitionEvidence,null);assert.equal(candidate.verification,null,'editing invalidates the model evidence and human check')
  assert.equal(await page.$eval(confirmSelector,button=>button.disabled),true,'edited content requires recognition before its confirmation can be used')
  await page.click(confirmSelector);assert.deepEqual(calls,['patch'],'disabled confirmation cannot bypass recognition')
  await page.click('.candidate-detail > .card-actions:last-child button');await page.waitForFunction(selector=>document.querySelector(selector)?.disabled===false,{},confirmSelector)
  const recognitionCalls=mode==='teacher'?['patch','end','recognize']:['patch','recognize']
  assert.deepEqual(calls,recognitionCalls);assert.equal(candidate.verification,null,'recognition alone remains unconfirmed')
  const collectedResponse=mode==='collect'?page.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith('/collect')):null
  await page.click(confirmSelector)
  if (mode === 'teacher') { await page.waitForSelector('.learning-map'); assert.deepEqual(calls,[...recognitionCalls,'verify','teacher']); assert.equal(candidate.wrongQuestionId, null); assert.equal(await page.$eval('.content-body', node => getComputedStyle(node).overflowY), 'auto', 'inline learning keeps the full page scrollable') }
  else { assert.equal((await collectedResponse).status(),200);await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(node=>node.textContent.includes('已收录 1 道'))); assert.deepEqual(calls,[...recognitionCalls,'verify','collect'],'the final human action verifies before it submits the selected collection');assert.equal(candidate.wrongQuestionId,42) }
 } finally { await browser.close() }
})

for (const size of [{ width: 1440, height: 600 }, { width: 1024, height: 768 }, { width: 320, height: 700 }, { width: 390, height: 844 }, { width: 430, height: 844 }, { width: 667, height: 375 }, { width: 390, height: 844, theme: 'smart-blue' }, { width: 1024, height: 768, theme: 'smart-blue' }]) test(`multi-question review scroll reaches editing and collection ${size.width}x${size.height}${size.theme ? ` ${size.theme}` : ''}`, { skip: !base || !chrome, timeout: 40000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls=[]
 const longTitle = '小明在数学实践活动中记录了相关数据，请根据已知条件说明理由并写出完整解题过程。'.repeat(12)
 const candidates = [1, 2, 3, 4].map(n => ({ id: `scroll-c${n}`, revision: 1, regions: [{ pageId: 'scroll-p1', rect: { x: 80, y: 100 + n * 250, width: 860, height: 200 } }], selected: true, status: 'ready', wrongQuestionId: null, sessionId: null, error: null, verification: null, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, card: { title: `第 ${n} 题：${n === 4 ? longTitle : '解方程：$x+3=8$。'}`, type: 'short_answer', subject: '数学', options: n === 4 ? ['A', 'B', 'C', 'D'].map(label => ({ label, content: '请对照材料中的数据说明这个选项是否成立。' })) : [], userAnswer: '4' } }))
 const batch = { id: 'scroll-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'ended', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [{ id: 'scroll-p1', order: 0, width: 1024, height: 1536 }], candidates }
 let releaseCollection
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: size.width, height: size.height, hasTouch: size.width < 769 })
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'photo-scroll-fixture'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', theme) }, size.theme || 'garden')
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/wrong-question-notebooks')) return reply([{ id: 7, name: '数学', count: 0 }])
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/scroll-batch') && request.method() === 'GET') return reply(batch)
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/verify')) { const candidate=candidates.find(item=>path.includes(item.id)),body=JSON.parse(request.postData());assert.equal(body.expectedRevision,candidate.revision);assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'readable',source:'image'});calls.push(`verify:${candidate.id}`);candidate.verification=body.verification;candidate.revision++;batch.revision++;return reply(batch) }
   if (path.endsWith('/collect')) {
    const body = JSON.parse(request.postData()); assert.equal(body.candidates.length, 4); assert.equal(body.targetNotebookId, 7);assert.ok(candidates.every(candidate=>candidate.verification?.complete&&candidate.verification.structureConfirmed));assert.deepEqual(body.candidates,candidates.map(candidate=>({id:candidate.id,expectedRevision:candidate.revision})));calls.push('collect')
    releaseCollection = () => { for (const [index, candidate] of candidates.entries()) { candidate.status = 'collected'; candidate.wrongQuestionId = 42 + index; candidate.revision++ }; batch.status = 'completed'; batch.revision++; return reply(candidates.map(candidate => ({ candidateId: candidate.id, wrongQuestionId: candidate.wrongQuestionId, error: null }))) }
    return
   }
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=collect&batch=scroll-batch&candidate=scroll-c4`)
  await page.waitForSelector('.candidate-card.active .manual-title-preview'); await page.waitForSelector('.region-stage img')
  assert.deepEqual(calls,[],'all recognition results remain unconfirmed until the final human action');assert.equal(await page.$$eval('.manual-title-preview',nodes=>nodes.length),4,'all four results can be reviewed together')
  assert.equal(await page.$eval('.app-main-layout', node => node.dataset.studentStyle), size.theme || 'garden', 'production page inherits the selected student theme')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
  async function screenshot(state) { if (process.env.PHOTO_REVIEW_SCREENSHOTS) { mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `photo-review-scroll-${size.width}${size.theme ? `-${size.theme}` : ''}${state ? `-${state}` : ''}.png`) }) } }
  await screenshot('first')
  assert.equal(await page.$eval('.review-footer', node => node.getBoundingClientRect().top > innerHeight), true, 'fixture places the final actions below the first viewport')
  const scrollTop = () => page.$eval('.content-body', node => node.scrollTop)
  const bounds = selector => page.$eval(selector, node => { const rect = node.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, visible: rect.top >= 0 && rect.bottom <= innerHeight } })
  async function wheelTo(selector) {
   for (let attempt = 0; attempt < 30; attempt++) {
    const rect = await bounds(selector)
    if (rect.visible) return rect
    const deltaY = rect.y < 0 ? Math.max(-400, rect.y - 20) : Math.min(400, rect.y + rect.height - size.height + 20)
    await page.mouse.move(size.width - 20, Math.min(size.height - 40, 300)); await page.mouse.wheel({ deltaY }); await new Promise(resolve => setTimeout(resolve, 60))
   }
   assert.fail(`ordinary wheel cannot reach ${selector}`)
  }
  const source = await page.$eval('.region-stage', node => { const rect = node.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + Math.min(50, rect.height / 2) } })
  await page.mouse.move(source.x, source.y); await page.mouse.wheel({ deltaY: 600 })
  await page.waitForFunction(() => document.querySelector('.content-body').scrollTop > 0, { timeout: 2000 })
  await wheelTo('.review-footer button.primary')
  const reachedFooter = await scrollTop(); assert.ok(reachedFooter > 0, 'wheel scrolls the saved workspace owner, not a scripted scrollIntoView')
  const editButton = await wheelTo('.candidate-card.active .correction-toggle'); await page.mouse.click(editButton.x + editButton.width / 2, editButton.y + editButton.height / 2)
  await page.waitForSelector('.card-fields textarea')
  const editor = await wheelTo('.card-fields textarea'); await page.mouse.click(editor.x + editor.width / 2, editor.y + editor.height / 2)
  assert.equal(await page.$eval('.card-fields textarea', node => node === document.activeElement), true, 'long-question editor is reachable and focusable')
  const checkedAction = await wheelTo('.verification button.primary'); assert.ok(checkedAction.visible, 'expanded editing leaves its last confirmation action reachable')
  const closeEdit = await wheelTo('.candidate-card.active .correction-toggle'); await page.mouse.click(closeEdit.x + closeEdit.width / 2, closeEdit.y + closeEdit.height / 2); await page.waitForSelector('.card-fields textarea', { hidden: true })
  if (size.width === 390) {
   const client = await page.createCDPSession(), beforeTouch = await scrollTop()
   await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: size.width - 30, y: 170 }] })
   for (const y of [250, 350, 450, 550]) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: size.width - 30, y }] }); await new Promise(resolve => setTimeout(resolve, 35)) }
   await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await new Promise(resolve => setTimeout(resolve, 200))
   assert.ok(await scrollTop() < beforeTouch, 'mobile touch swipe moves the same workspace naturally'); await client.detach()
  }
  const collectButton = await wheelTo('.review-footer button.primary')
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), false)
  await screenshot('actions')
  assert.deepEqual(calls,[],'scrolling and opening the editor do not check or collect any question')
  await page.mouse.click(collectButton.x + collectButton.width / 2, collectButton.y + collectButton.height / 2)
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => node.textContent.includes('正在逐题收录')))
  assert.equal(typeof releaseCollection,'function');assert.deepEqual(calls,['verify:scroll-c1','verify:scroll-c2','verify:scroll-c3','verify:scroll-c4','collect'],'one final action saves each selected human check before the collection manifest')
  const busyTop = await scrollTop(); await page.mouse.move(size.width - 20, Math.min(size.height - 40, 300)); await page.mouse.wheel({ deltaY: -400 }); await new Promise(resolve => setTimeout(resolve, 150))
  assert.ok(await scrollTop() < busyTop, 'collection disables commands while keeping page scrolling available')
  await wheelTo('.review-footer button.primary'); await releaseCollection()
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => node.textContent.includes('已收录 4 道')))
  const resultButton = await wheelTo('.photo-study > .notice[role=status] button')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.querySelector('.content-body').scrollWidth > document.querySelector('.content-body').clientWidth + 1), false)
  await screenshot('')
  await page.mouse.click(resultButton.x + resultButton.width / 2, resultButton.y + resultButton.height / 2); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
 } finally { await browser.close() }
})

function photoSlowGate() {
 let enter, release
 return { entered: new Promise(resolve => { enter = resolve }), released: new Promise(resolve => { release = resolve }), enter: () => enter(), release: () => release() }
}
async function withPhotoSlowFixture({ restored = false, delayUpload = false, delayLocate = false, delayRecognition = false, rejectFirstUpload = false, failReadAfterRecognition = false } = {}, run) {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const candidate = { id: 'slow-c1', revision: 1, regions: [{ pageId: 'slow-p1', rect: { x: 0, y: 0, width: 1024, height: 1536 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }
 const batch = { id: 'slow-batch', revision: restored ? 3 : 1, contractVersion: 2, acquisitionStatus: restored ? 'ended' : 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: restored ? [{ id: 'slow-p1', order: 0, width: 1024, height: 1536 }] : [], candidates: restored ? [candidate] : [] }
 const state = { batch, candidate, upload: photoSlowGate(), locate: photoSlowGate(), recognition: photoSlowGate(), calls: [], uploadRequestIds: [], verifyBodies: [], readFailed: photoSlowGate(), readUnavailable: false, handlerErrors: [], fixtureFailure: photoSlowGate() }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { void (async () => {
   const path = new URL(request.url()).pathname, method = request.method()
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   const unavailable = message => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 503, message }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/batches') && method === 'POST') return reply(batch)
   if (path.endsWith('/pages') && method === 'POST') {
    state.calls.push('upload'); state.upload.enter()
    const rawBody = await request.fetchPostData() ?? request.postData()
    const boundary = request.headers()['content-type']?.match(/boundary=([^;]+)/)?.[1]?.replace(/^"|"$/g, '')
    assert.ok(boundary && rawBody, 'the upload has a multipart boundary and body')
    // Chrome/CDP reports this intercepted binary multipart body as base64.
    // Accept either representation only when it matches the real HTTP boundary.
    const body = rawBody.startsWith(`--${boundary}`) ? rawBody : Buffer.from(rawBody, 'base64').toString('utf8')
    assert.ok(body.startsWith(`--${boundary}\r\n`), 'the decoded body matches the HTTP multipart boundary')
    const requestId = body.match(/name="requestId"\r?\n\r?\n([^\r\n]+)/)?.[1]
    assert.ok(requestId, 'the multipart upload includes a stable requestId')
    state.uploadRequestIds.push(requestId)
    if (delayUpload && state.uploadRequestIds.length === 1) { state.upload.enter(); await state.upload.released }
    if (rejectFirstUpload && state.uploadRequestIds.length === 1) return unavailable('测试：保存图片暂时失败')
    batch.pages = [{ id: 'slow-p1', order: 0, width: 1024, height: 1536 }]; batch.revision++
    return reply(batch)
   }
   if (path.endsWith('/image')) { state.calls.push('image'); return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') }) }
   if (path.endsWith('/locate')) {
    state.calls.push('locate'); assert.equal(JSON.parse(request.postData()).expectedBatchRevision, batch.revision)
    state.locate.enter(); if (delayLocate) await state.locate.released
    batch.candidates = [candidate]; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/intention')) { batch.mode = JSON.parse(request.postData()).mode; batch.revision++; batch.decisionRevision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { const body = JSON.parse(request.postData()); assert.equal(body.expectedRevision, batch.revision); batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) {
    state.calls.push('recognize'); assert.equal(JSON.parse(request.postData()).expectedRevision, candidate.revision)
    state.recognition.enter(); if (delayRecognition) await state.recognition.released
    Object.assign(candidate, { revision: candidate.revision + 1, status: 'ready', recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' }, card: { title: '解方程：$2(x+3)=14$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } })
    batch.revision++; state.readUnavailable = failReadAfterRecognition; return reply(candidate)
   }
   if (path.endsWith('/slow-batch') && method === 'GET') {
    state.calls.push('read-batch')
    if (state.readUnavailable) { state.readFailed.enter(); return unavailable('测试：识别已完成，批次暂时无法读取') }
    return reply(batch)
   }
   if (path.endsWith('/verify')) {
    const body = JSON.parse(request.postData()); state.verifyBodies.push(body)
    assert.equal(state.readUnavailable, false, 'cannot verify until the canonical batch has been reread')
    assert.equal(body.expectedBatchRevision, batch.revision, 'only the returned canonical revision can authorize a write')
    assert.equal(body.expectedRevision, candidate.revision)
    candidate.verification = body.verification; candidate.revision++; batch.revision++; return reply(batch)
   }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/drafts')) return reply({ items: [], nextOffset: null })
   if (path.endsWith('/draft')) return reply(null)
   if(path.endsWith('/collect')){state.calls.push('collect');assert.ok(candidate.verification?.complete&&candidate.verification.structureConfirmed);candidate.status='collected';candidate.wrongQuestionId=42;candidate.revision++;batch.revision++;batch.status='completed';return reply([{candidateId:candidate.id,wrongQuestionId:42,error:null}])}
   if(path.endsWith('/wrong-question-notebooks'))return reply([{id:7,name:'数学',count:0}])
   if (path.endsWith('/teacher')) assert.fail('these collection regression scenarios must not start learning')
   return reply([])
  })().catch(async cause => { state.handlerErrors.push(cause); state.fixtureFailure.enter(); if (!request.isInterceptResolutionHandled()) await request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 500, message: 'Test fixture assertion failed' }) }) }) })
  const upload = () => page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), char => char.charCodeAt(0))], 'slow-question.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
  const clickText = text => page.$$eval('button', (buttons, text) => { const button = buttons.find(item => item.textContent.trim() === text); if (!button) throw new Error(`Missing button: ${text}`); if (button.disabled) throw new Error(`Disabled button: ${text}`); button.click() }, text)
  await page.goto(`${base}/student/photo-study?mode=collect${restored ? '&batch=slow-batch' : ''}`)
  await page.waitForSelector(restored ? '.candidate-detail' : '.desktop-upload')
  await Promise.race([run({ page, state, upload, clickText }), state.fixtureFailure.entered.then(() => { throw state.handlerErrors[0] })])
  assert.deepEqual(state.handlerErrors, [], 'the API fixture accepted every outbound contract')
 } finally {
  state.upload.release(); state.locate.release(); state.recognition.release()
  await browser.close()
 }
}

test('photo wait state: an in-flight upload is not a failure; rejected upload retries the same receipt', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ delayUpload: true, rejectFirstUpload: true }, async ({ page, state, upload, clickText }) => {
  await upload(); await state.upload.entered
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => /正在保存图片/.test(node.textContent)))
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传|重试未完成图片|移除未完成图片/.test(node.textContent))), false, 'an unresolved POST /pages cannot render the red failedUploads alert')
  assert.equal(state.uploadRequestIds.length, 1)
  state.upload.release()
  await page.waitForFunction(() => [...document.querySelectorAll('[role=alert]')].some(node => /尚未确认上传/.test(node.textContent)))
  assert.deepEqual(await page.$$eval('[role=alert] button', nodes => nodes.filter(node => /重试未完成图片|移除未完成图片/.test(node.textContent)).map(node => ({ text: node.textContent.trim(), disabled: node.disabled }))), [{ text: '重试未完成图片', disabled: false }, { text: '移除未完成图片', disabled: false }])
  await clickText('重试未完成图片')
  await page.waitForFunction(() => document.querySelector('.photo-workspace .region-box.active') && document.querySelector('.manual-title-preview') && !document.querySelector('.region-box.active')?.disabled)
  assert.equal(state.uploadRequestIds.length, 2); assert.equal(state.uploadRequestIds[1], state.uploadRequestIds[0], 'retry keeps the first upload requestId')
  assert.equal(state.batch.pages.length, 1); assert.equal(state.calls.filter(call => call === 'locate').length, 1)
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传/.test(node.textContent))), false)
 })
})

test('photo wait state: delayed locating already shows the uploaded original, page count and its own progress', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ delayLocate: true }, async ({ page, state, upload }) => {
  await upload(); await state.locate.entered
  await page.waitForFunction(() => document.querySelector('.capture-pages .region-picker img')?.complete && document.querySelector('.capture-pages .region-picker img')?.naturalWidth > 0)
  assert.equal(await page.$eval('.photo-header span', node => node.textContent.trim()), '1 页')
  assert.match(await page.$eval('.capture-pages [role=status]', node => node.textContent), /正在自动框选第 1 页/)
  assert.equal(await page.$$eval('[role=alert]', nodes => nodes.some(node => /尚未确认上传/.test(node.textContent))), false)
  assert.equal(state.calls.includes('recognize'), false)
  state.locate.release()
  await page.waitForFunction(() => document.querySelector('.photo-workspace .region-box.active') && document.querySelector('.manual-title-preview') && !document.querySelector('.region-box.active')?.disabled)
  assert.equal(state.calls.filter(call => call === 'locate').length, 1)
 })
})

test('photo wait state: delayed recognition describes the active question as recognizing', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, delayRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.recognition.entered
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node => /正在识别/.test(node.textContent)))
  assert.match(await page.$eval('.candidate-detail', node => node.textContent), /识别中|正在识别/, 'the active card presents the pending operation instead of an idle prompt')
  assert.doesNotMatch(await page.$eval('.candidate-detail', node => node.textContent), /请先识别题目|尚未识别，请重试/)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
  state.recognition.release()
  await page.waitForSelector('.manual-question')
  assert.match(await page.$eval('.manual-question', node => node.textContent), /解方程/)
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), false)
 })
})

test('photo wait state: recognition success followed by batch-read failure retries only the canonical read', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, failReadAfterRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.readFailed.entered
  await page.waitForSelector('[role=alert][aria-label="识别结果同步失败"]')
  assert.match(await page.$eval('[aria-label="识别结果同步失败"]', node => node.textContent), /题目已识别.*暂未同步/)
  assert.equal(await page.$$eval('button', nodes => nodes.some(node => node.textContent.trim() === '重试读取识别结果' && !node.disabled)), true, 'successful recognition with a failed batch read exposes a read-only retry')
  await page.waitForSelector('.manual-question')
  assert.match(await page.$eval('.manual-question', node => node.textContent), /解方程/)
  assert.equal(await page.$eval('.review-footer button.primary', node => node.disabled), true, 'the returned card is a preview until the batch read supplies its revision')
  assert.equal(state.verifyBodies.length, 0); assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
  state.readUnavailable = false
  await clickText('重试读取识别结果')
  await page.waitForFunction(() => document.querySelector('.review-footer button.primary') && !document.querySelector('.review-footer button.primary').disabled)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1, 'retry cannot pay for or execute another recognition')
  const canonicalRevision = state.batch.revision
  await page.click('.review-footer button.primary')
  await page.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some(node=>node.textContent.includes('已收录 1 道')))
  assert.equal(state.calls.filter(call=>call==='collect').length,1,'after canonical read the final action verifies then collects')
  assert.equal(state.verifyBodies.length, 1)
  assert.equal(state.verifyBodies[0].expectedBatchRevision, canonicalRevision)
  assert.equal(state.verifyBodies[0].expectedRevision, 2)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1)
 })
})

test('photo wait state: an open leave dialog unlocks after recognition succeeds but batch synchronization fails', { skip: !base || !chrome, timeout: 30000 }, async () => {
 await withPhotoSlowFixture({ restored: true, delayRecognition: true, failReadAfterRecognition: true }, async ({ page, state, clickText }) => {
  await page.click('.candidate-detail > .card-actions:last-child button'); await state.recognition.entered
  await page.click('.photo-header > button')
  await page.waitForSelector('[role=alertdialog][aria-label="离开拍题"]')
  assert.equal(await page.$eval('[aria-label="离开拍题"] button:last-of-type', node => node.disabled), true, 'leaving waits for the active recognition request')
  assert.match(await page.$eval('[aria-label="离开拍题"] p', node => node.textContent), /正在保存/)
  state.recognition.release(); await state.readFailed.entered
  await page.waitForSelector('[role=alert][aria-label="识别结果同步失败"]')
  await page.waitForFunction(() => document.querySelector('[aria-label="离开拍题"] button:last-of-type')?.disabled === false)
  assert.doesNotMatch(await page.$eval('[aria-label="离开拍题"] p', node => node.textContent), /正在保存|等待完成/)
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1); assert.equal(state.verifyBodies.length, 0)
  await page.click('[aria-label="离开拍题"] button:last-of-type')
  await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  assert.equal(state.calls.filter(call => call === 'recognize').length, 1, 'leaving cannot repeat the completed model request')
 })
})


test('pointing at a user-edited question preserves recognition provenance', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sessionId = '11111111-1111-4111-8111-111111111111', calls = []
 const candidate = { id: 'user-c1', revision: 2, status: 'ready', selected: true, sessionId: null, wrongQuestionId: null, regions: [{ pageId: 'user-p1', role: 'stem', rect: { x: 80, y: 300, width: 860, height: 650 } }], card: { title: '人工修正：解方程 $x+3=8$', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'user' }, verification: null }
 const batch = { id: 'user-batch', revision: 3, contractVersion: 2, acquisitionStatus: 'ended', mode: 'teacher', collectionStyle: 'batch', status: 'draft', pages: [{ id: 'user-p1', order: 0, width: 1024, height: 1536 }], candidates: [candidate] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 390, height: 844 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'user-source-fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/user-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return reply(batch) }
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { calls.push('recognize'); return reply(candidate) }
   if (path.endsWith('/verify')) { candidate.verification = JSON.parse(request.postData()).verification; calls.push('verify'); candidate.revision++; batch.revision++; return reply(batch) }
   if (path.endsWith('/teacher')) { calls.push('teacher'); candidate.sessionId = sessionId; return reply({ sessionId, wrongQuestionId: null }) }
   if (path.endsWith('/coaching')) return reply({ sessionId, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: false }, messages: [], learningMap: { content: '两边减去 3，得到 $x=5$。' } })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=teacher&batch=user-batch`)
  await page.waitForSelector('.capture-pages .region-box:not(:disabled)'); assert.deepEqual(calls, [], 'opening edited history does not silently start learning')
  await page.click('.capture-pages .region-box');await page.waitForSelector('.inline-study .verification button.primary:not(:disabled)')
  assert.deepEqual(calls,[],'pointing at edited history does not infer a human review')
  await page.click('.verification button.primary');await page.waitForSelector('.inline-study .learning-map')
  assert.deepEqual(calls, ['verify', 'teacher'], 'a ready edited question is verified before teaching without repeated recognition')
  assert.deepEqual(candidate.verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'blank', source: 'user' })
  assert.equal(new URL(page.url()).pathname, '/student/photo-study')
 } finally { await browser.close() }
})

for(const outcome of ['unknown','conflict']) test(`final collection verification ${outcome==='unknown'?'retries the original unknown receipt':'reloads a changed version before creating a new receipt'}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const checks=[], collections=[], handlerErrors=[]
 const candidates=[1,2].map(n=>({id:`receipt-c${n}`,revision:1,status:'ready',selected:true,sessionId:null,wrongQuestionId:null,verification:null,error:null,regions:[{pageId:'receipt-p1',role:'stem',rect:{x:80,y:n*400,width:860,height:300}}],card:{title:`第 ${n} 题：解方程 $x+3=8$`,type:'short_answer',subject:'数学',options:[],userAnswer:''},recognitionEvidence:{complete:true,missing:[],answerStatus:'blank',source:'image'}}))
 const batch={id:'receipt-batch',revision:1,contractVersion:2,acquisitionStatus:'ended',decisionRevision:1,mode:'collect',collectionStyle:'batch',targetNotebookId:7,status:'draft',pages:[{id:'receipt-p1',order:0,width:1024,height:1536}],candidates}
 try {
  const page=await browser.newPage();page.setDefaultTimeout(8000);await page.setViewport({width:390,height:844})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('xy-token','verification-receipt-fixture');localStorage.setItem('xy-role','student')})
  await page.setRequestInterception(true)
  page.on('request',request=>{void(async()=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path.endsWith('/wrong-question-notebooks'))return reply([{id:7,name:'数学',count:0}])
   if(path.endsWith('/image'))return request.respond({status:200,contentType:'image/png',body:image})
   if(path.endsWith('/receipt-batch')&&request.method()==='GET')return reply(batch)
   if(path.endsWith('/presentation')){batch.viewState=JSON.parse(request.postData()).viewState;batch.revision++;return reply(batch)}
   if(path.endsWith('/verify')){
    const candidate=candidates.find(item=>path.includes(item.id)),body=JSON.parse(request.postData())
    assert.ok(body.requestId);assert.deepEqual(body.verification,{complete:true,structureConfirmed:true,missing:[],answerStatus:'blank',source:'image'})
    checks.push({id:candidate.id,body})
    if(outcome==='unknown'&&candidate.id==='receipt-c1'&&checks.length===2){assert.deepEqual(body,checks[0].body,'a lost response replays the original receipt rather than creating another human check');return reply(batch)}
    assert.equal(body.expectedRevision,candidate.revision);assert.equal(body.expectedBatchRevision,batch.revision)
    if(outcome==='conflict'&&checks.length===1){batch.revision++;return request.respond({status:409,contentType:'application/json',body:JSON.stringify({code:409,message:'批次已更新，请重新加载'})})}
    candidate.verification=body.verification;candidate.revision++;batch.revision++
    if(checks.length===1)return request.abort('failed')
    return reply(batch)
   }
   if(path.endsWith('/collect')){
    const body=JSON.parse(request.postData());collections.push(body)
    assert.equal(body.targetNotebookId,7);assert.equal(body.expectedBatchRevision,batch.revision);assert.deepEqual(body.candidates,candidates.map(candidate=>({id:candidate.id,expectedRevision:candidate.revision})))
    assert.ok(candidates.every(candidate=>candidate.verification?.complete&&candidate.verification.structureConfirmed),'the manifest follows every saved human check')
    candidates.forEach((candidate,index)=>{candidate.status='collected';candidate.wrongQuestionId=42+index;candidate.revision++});batch.status='completed';batch.revision++
    return reply(candidates.map(candidate=>({candidateId:candidate.id,wrongQuestionId:candidate.wrongQuestionId,error:null})))
   }
   if(path.endsWith('/teacher')||path.endsWith('/recognize')||path.endsWith('/map/stream'))assert.fail('reviewing recognized collection content cannot invoke teaching or another model request')
   return reply([])
  })().catch(async error=>{handlerErrors.push(error);if(!request.isInterceptResolutionHandled())await request.respond({status:500,contentType:'application/json',body:JSON.stringify({message:'Fixture contract failed'})})})})
  await page.goto(`${base}/student/photo-study?mode=collect&batch=receipt-batch`)
  await page.waitForFunction(()=>document.querySelectorAll('.manual-title-preview').length===2&&!document.querySelector('.review-footer button.primary')?.disabled)
  assert.deepEqual(checks,[]);assert.deepEqual(collections,[]);assert.equal(await page.$('.verification'),null,'the list uses a single final human confirmation')
  await page.$eval('.review-footer button.primary',button=>{button.click();button.click()})
  await page.waitForFunction(()=>document.querySelector('.review-footer button.primary')?.disabled===false&&[...document.querySelectorAll('[role=alert]')].some(node=>node.textContent.trim()))
  assert.equal(checks.length,1,'a duplicate click cannot overlap the unresolved verification');assert.equal(collections.length,0,'an unknown verification result cannot proceed to collection');assert.equal(candidates[1].verification,null,'remaining questions wait for the first receipt')
  if(outcome==='conflict'){
   await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(button=>button.textContent==='载入最新版本并重新核对'&&!button.disabled))
   await page.click('.review-footer button.primary');assert.equal(checks.length,1,'a known version conflict cannot silently reuse its stale receipt')
   await page.$$eval('button',buttons=>buttons.find(button=>button.textContent==='载入最新版本并重新核对').click())
   await page.waitForFunction(()=>![...document.querySelectorAll('button')].some(button=>button.textContent==='载入最新版本并重新核对')&&!document.querySelector('.review-footer button.primary')?.disabled)
  }
  await page.click('.review-footer button.primary')
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=status]')].some(node=>node.textContent.includes('已收录 2 道')))

  assert.deepEqual(handlerErrors,[]);assert.deepEqual(checks.map(check=>check.id),['receipt-c1','receipt-c1','receipt-c2']);assert.equal(collections.length,1)
  if(outcome==='unknown')assert.deepEqual(checks[1].body,checks[0].body)
  else{assert.notEqual(checks[1].body.requestId,checks[0].body.requestId);assert.ok(checks[1].body.expectedBatchRevision>checks[0].body.expectedBatchRevision,'explicit reload authorizes the newer revision');assert.equal(checks[1].body.expectedRevision,checks[0].body.expectedRevision)}
  assert.notEqual(checks[2].body.requestId,checks[0].body.requestId,'independent questions have independent verification receipts')
 } finally { await browser.close() }
})
