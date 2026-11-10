import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='
for (const restored of [false, true]) test(`desktop legacy solve preserves direct answer ${restored ? 'restored v1 batch' : 'new old-link upload'}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const calls = []
 const candidate = { id: 'c1', revision: 1, selected: true, status: 'ready', regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: '计算 1+1', type: 'short_answer', options: [], userAnswer: '' }, wrongQuestionId: null }
 const batch = { id: 'old-batch', revision: 1, contractVersion: restored ? 1 : 2, mode: 'solve', status: 'draft', collectionStyle: 'batch', acquisitionStatus: restored ? 'ended' : 'collecting', pages: restored ? [{ id: 'p1', order: 0, width: 1, height: 1 }] : [], candidates: restored ? [candidate] : [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (request.method() === 'POST') calls.push(path)
   if (path.endsWith('/batches') && request.method() === 'POST') { assert.equal(JSON.parse(request.postData()).mode, 'solve'); return reply(batch) }
   if (path.endsWith('/pages') && request.method() === 'POST') { batch.pages = [{ id: 'p1', order: 0, width: 1, height: 1 }]; batch.revision++; return reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = 'ended'; batch.revision++; return reply(batch) }
   if (path.endsWith('/locate')) { batch.candidates = [{ ...candidate, status: 'located', card: null }]; batch.revision++; return reply(batch) }
   if (path.endsWith('/recognize')) { batch.candidates = [candidate]; batch.revision++; return reply(candidate) }
   if (path.endsWith('/presentation')) { batch.revision++; return reply(batch) }
   if (path.endsWith('/solve')) return reply({ candidateId: 'c1', revision: 1, answer: '2', explanation: '1 加 1 等于 2' })
   if (path.endsWith('/old-batch')) return reply(batch)
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=solve${restored ? '&batch=old-batch' : ''}`)
  await page.waitForFunction(() => document.querySelector('.photo-header h1')?.textContent === (document.querySelector('.desktop-upload') ? '拍题' : '直接解答'))
  if (!restored) {
   await page.evaluate(png => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'q.png', { type: 'image/png' })); const input = document.querySelector('input[aria-label="选择题图"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true })) }, png)
   await page.waitForSelector('.capture-next button:not(:disabled)'); await page.click('.capture-next button:not(:disabled)')
  }
  await page.waitForSelector('.verification')
  await page.$$eval('.verification button', buttons => buttons.find(button => button.textContent === '查看完整答案和过程').click())
  await page.waitForSelector('[aria-label="直接解答结果"]'); assert.match(await page.$eval('[aria-label="直接解答结果"]', node => node.textContent), /1 加 1 等于 2/)
  assert.match(await page.$eval('.verification button.primary', node => node.textContent), /转同题四步学习/)
  assert.equal(new URL(page.url()).pathname, '/student/photo-study'); assert.equal(batch.candidates[0].wrongQuestionId, null)
  assert.equal(calls.some(path => /teacher|collect|wrong-question-uploads|conversation/.test(path)), false)
 } finally { await browser.close() }
})

for (const mode of ['solve', 'teacher']) test(`batch restore transient failure retries original ${mode}`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 let reads = 0, creates = 0
 const batch = { id: 'recover-batch', revision: 1, contractVersion: 2, mode, status: 'draft', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1, height: 1 }], candidates: [{ id: 'c1', revision: 1, selected: false, status: 'ready', regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: '保留原题', type: 'short_answer', options: [], userAnswer: '' }, wrongQuestionId: null }] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000)
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/recover-batch')) { if (++reads === 1) return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '暂时读取失败' }) }); return reply(batch) }
   if (path.endsWith('/batches') && request.method() === 'POST') { creates++; return reply(batch) }
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   return reply([])
  })
  await page.goto(`${base}/student/photo-study?mode=${mode}&batch=recover-batch`)
  await page.waitForSelector('[aria-label="批次读取失败"]'); assert.equal(await page.$('.desktop-upload'), null)
  assert.equal(new URL(page.url()).searchParams.get('batch'), 'recover-batch')
  await page.click('[aria-label="批次读取失败"] button:first-of-type')
  await page.waitForSelector('.candidate-detail'); if (mode === 'teacher') { await page.click('.correction-toggle') }; await page.waitForSelector('.candidate-detail textarea'); await page.waitForSelector('.original-panel img')
  assert.equal(await page.$eval('.candidate-detail textarea', node => node.value), '保留原题')
  assert.equal(await page.$eval('.photo-header h1', node => node.textContent), mode === 'solve' ? '直接解答' : '拍题')
  assert.equal(new URL(page.url()).searchParams.get('batch'), 'recover-batch'); assert.equal(reads, 2); assert.equal(creates, 0)
 } finally { await browser.close() }
})

test('desktop incremental entry selects teaching or recognition before upload', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => { const path = new URL(request.url()).pathname; if (!path.startsWith('/api/')) return request.continue(); const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : []; return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) }) })
  await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental`)
  await page.waitForSelector('[aria-label="拍题用途"]')
  const buttons = await page.$$('[aria-label="拍题用途"] button'); assert.equal(buttons.length, 2)
  assert.equal(await buttons[1].evaluate(node => node.getAttribute('aria-pressed')), 'true')
  await buttons[0].click(); await page.waitForFunction(() => new URL(location.href).searchParams.get('mode') === 'teacher')
  assert.equal(await buttons[0].evaluate(node => node.getAttribute('aria-pressed')), 'true')
  await buttons[1].click(); await page.waitForFunction(() => new URL(location.href).searchParams.get('mode') === 'collect')
  assert.equal(await buttons[1].evaluate(node => node.getAttribute('aria-pressed')), 'true')
  assert.ok(await page.$('.desktop-upload button'))
 } finally { await browser.close() }
})

test('desktop recognition shows one compact status beside results', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const batch = { id: 'status-batch', revision: 1, contractVersion: 3, mode: 'collect', status: 'draft', collectionStyle: 'batch', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1, height: 1, agent: { status: 'running', requestId: 'run-1', deadlineAt: new Date(Date.now() + 60000).toISOString(), message: null, visibleCandidateIds: [] } }], candidates: [] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.includes('status-batch') ? batch : []
   return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&batch=status-batch`)
  await page.waitForSelector('.desktop-record [aria-label="整页识别进度"]')
  assert.equal(await page.$('[aria-label="拍题用途"]'), null, 'the result page does not repeat the upload intent selector')
  assert.equal(await page.$$eval('[aria-label="整页识别进度"]', nodes => nodes.length), 1)
  assert.match(await page.$eval('[aria-label="整页识别进度"]', node => node.textContent), /正在识别.*停止整页识别/)
  assert.equal(await page.$('.photo-transcription-preview'), null)
  assert.ok(await page.$('.desktop-record [aria-label="整页识别进度"] button:not(:disabled)'))
 } finally { await browser.close() }
})

test('desktop missing diagram and continuation note remain visible without blocking record', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const evidence = { complete: false, missing: ['需要关联下一页配图'], answerStatus: 'partial', source: 'image' }
 const card = { title: '如下一页图所示，求长方形面积。', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }
 const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
 const batch = { id: 'boundary-batch', revision: 1, contractVersion: 3, mode: 'collect', status: 'draft', collectionStyle: 'batch', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1, height: 1, agent: { status: 'ready', requestId: 'run-1', deadlineAt: new Date(Date.now()+60000).toISOString(), message: null, visibleCandidateIds: ['c1'] } }], candidates: [{ id: 'c1', revision: 1, selected: false, status: 'needs_review', regions: [], source: { kind: 'whole_page', pageId: 'p1', questionKey: 'q1', questionNo: '1' }, card, rawCard: { ...card, userAnswer: '第3题两小问的作答见下一页。' }, recognitionEvidence: evidence, review: { model: assessment, current: assessment, decision: 'pending' }, wrongQuestionId: null, savedQuestionId: null }] }
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.includes('boundary-batch') ? batch : []
   return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&batch=boundary-batch`)
  await page.waitForSelector('.desktop-record .card')
  const text = await page.$eval('.desktop-record .card', node => node.textContent)
  assert.match(text, /需要关联下一页配图/)
  assert.match(text, /原图提示：第3题两小问的作答见下一页/)
  assert.match(text, /原作答\s*未识别/)
  assert.ok(await page.$('.desktop-record .record:not(:disabled)'))
 } finally { await browser.close() }
})

test('desktop question switch shows the matching original-image region and falls back to the page', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
 const makeCandidate = (id, questionNo) => ({ id, revision: 1, selected: false, status: 'needs_review', regions: [], source: { kind: 'whole_page', pageId: 'p1', questionKey: `q${questionNo}`, questionNo }, card: { title: `看图回答第 ${questionNo} 题`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, review: { model: assessment, current: assessment, decision: 'pending' }, wrongQuestionId: null, savedQuestionId: null })
 const batch = { id: 'image-batch', revision: 1, contractVersion: 3, mode: 'collect', status: 'draft', collectionStyle: 'batch', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1055, height: 1491, agent: { status: 'ready', requestId: 'run-1', deadlineAt: new Date(Date.now()+60000).toISOString(), message: null, visibleCandidateIds: ['c1', 'c2', 'c3'], questionFrames: [{ candidateId: 'c1', regions: [{ pageId: 'p1', rect: { x: 80, y: 490, width: 850, height: 360 } }] }, { candidateId: 'c2', regions: [{ pageId: 'p1', rect: { x: 70, y: 1210, width: 930, height: 250 } }] }] } }], candidates: [makeCandidate('c1', '2'), makeCandidate('c2', '4'), makeCandidate('c3', '1')] }
 batch.candidates[0].savedQuestionId = 'c1'
 batch.candidates[0].displayRegions = [{ pageId: 'p1', rect: { x: 80, y: 490, width: 850, height: 360 } }]
 batch.pages[0].agent.questionFrames[0].regions[0].rect.y = 100 // A later recognition must not change the saved frame.
 batch.candidates[2].savedQuestionId = 'c3' // A save without a reliable frame continues to show the full source.
 batch.pages[0].agent.questionFrames.push({ candidateId: 'c3', regions: [{ pageId: 'p1', rect: { x: 100, y: 100, width: 200, height: 100 } }] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: readFileSync(new URL('../../docs/acceptance/photo-two-entry/images/diagram-desktop.png', import.meta.url)) })
   const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.includes('image-batch') ? batch : []
   return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&batch=image-batch`)
  await page.waitForSelector('.desktop-record [aria-label="原题截图"]')
  assert.equal(await page.$eval('.desktop-record svg', node => node.getAttribute('viewBox')), '68 478 874 384')
  await page.click('.desktop-record nav [aria-label="第 2 题"]')
  await page.waitForFunction(() => document.querySelector('.desktop-record svg')?.getAttribute('viewBox') === '58 1198 954 274')
  await page.click('.desktop-record nav [aria-label="第 3 题"]')
  await page.waitForFunction(() => document.querySelector('.desktop-record svg')?.getAttribute('viewBox') === '0 0 1055 1491')
  assert.match(await page.$eval('.desktop-record figure', node => node.textContent), /原题图片/)
 } finally { await browser.close() }
})
