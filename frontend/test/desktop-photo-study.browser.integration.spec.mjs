import { includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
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
  await page.waitForSelector('.candidate-detail')
  if (mode === 'teacher') {
   await page.waitForSelector('.original-panel img')
   assert.equal(await page.$eval('.manual-title-preview', node => node.textContent), '保留原题')
   assert.equal(await page.$('.correction-toggle,.verification'), null)
  } else assert.equal(await page.$eval('.candidate-detail textarea', node => node.value), '保留原题')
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

test('desktop question switch only shows verified crops for questions with visual material', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
 const makeCandidate = (id, questionNo, hasVisualMaterial = true) => ({ id, recognitionEvidence: { hasVisualMaterial }, revision: 1, selected: false, status: 'needs_review', regions: [], source: { kind: 'whole_page', pageId: 'p1', questionKey: `q${questionNo}`, questionNo }, card: { title: `看图回答第 ${questionNo} 题`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, review: { model: assessment, current: assessment, decision: 'pending' }, wrongQuestionId: null, savedQuestionId: null })
 const batch = { id: 'image-batch', revision: 1, contractVersion: 3, mode: 'collect', status: 'draft', collectionStyle: 'batch', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1055, height: 1491, agent: { status: 'ready', requestId: 'run-1', deadlineAt: new Date(Date.now()+60000).toISOString(), message: null, visibleCandidateIds: ['c1', 'c2', 'c3', 'c4'], questionFrames: [{ candidateId: 'c1', regions: [{ pageId: 'p1', rect: { x: 80, y: 490, width: 850, height: 360 } }] }, { candidateId: 'c2', regions: [{ pageId: 'p1', rect: { x: 70, y: 1210, width: 930, height: 250 } }] }] } }], candidates: [makeCandidate('c1', '2'), makeCandidate('c2', '4'), makeCandidate('c3', '1', false), makeCandidate('c4', '5')] }
 batch.candidates[0].savedQuestionId = 'c1'
 batch.candidates[0].displayRegions = [{ pageId: 'p1', rect: { x: 80, y: 490, width: 850, height: 360 } }]
 batch.pages[0].agent.questionFrames[0].regions[0].rect.y = 100 // A later recognition must not change the saved frame.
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
  await page.waitForFunction(() => document.querySelector('.desktop-record nav [aria-label="第 3 题"]')?.getAttribute('aria-pressed') === 'true')
  assert.equal(await page.$('.desktop-record figure'), null, 'a text-only question hides even an available crop')
  await page.click('.desktop-record nav [aria-label="第 4 题"]')
  await page.waitForFunction(() => document.querySelector('.desktop-record nav [aria-label="第 4 题"]')?.getAttribute('aria-pressed') === 'true')
  assert.equal(await page.$('.desktop-record figure'), null, 'a visual question without a frame does not show the entire page')
 } finally { await browser.close() }
})

for (const mode of ['teacher', 'collect']) test(`desktop ${mode} shows the same full-page grading and keeps its own next action`, { skip: !base || !chrome, timeout: 45000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 let photo, originalPhoto, phase = 'guide', version = 1, sourceStatus = 200
 const pageId = '11111111-1111-4111-8111-111111111111'
 const sessionId = '22222222-2222-4222-8222-222222222222'
 const calls = [], unexpected = []
 const title = '第 10 题：计算 10 + 1。题目原文足够长，图片加载失败时仍可阅读。'
 const practice = {
  status: 'active',
  rounds: [{ id: 'exercise-10', prompt: '变式：计算 11 + 1。', options: [{ label: 'A', content: '11' }, { label: 'B', content: '12' }], multiple: false, closed: false, responses: [] }],
 }
 const session = () => ({
  sessionId, wrongQuestionId: null, version, phase,
  question: { title, hasSourceImage: sourceStatus !== 404 },
  messages: [], learningMap: { content: '只讲本题。' },
  ...(phase === 'practice' ? { dialoguePractice: practice } : {}),
 })
 const batch = { id: 'shared-page', mode, contractVersion: 3, acquisitionStatus: 'collecting', status: 'draft', collectionStyle: 'batch', targetNotebookId: null, revision: 1, pages: [], candidates: [] }
 const result = Array.from({ length: 10 }, (_, index) => ({
  id: `shared-q${index+1}`, revision: 1, regions: [], status: 'needs_review', selected: false, verification: null,
  source: { kind: 'whole_page', pageId, questionKey: `q${index+1}`, questionNo: String(index+1) },
  card: { title: `第 ${index+1} 题：计算 ${index+1} + 1。`, type: 'single_choice', subject: '数学', options: ['A','B','C','D'].map(label => ({ label, content: `选项 ${label}` })), userAnswer: index === 0 ? 'B' : index === 2 ? 'A' : '' },
  recognitionEvidence: { complete: index !== 1, missing: index === 1 ? ['缺少必要图形'] : [], answerStatus: index === 0 || index === 2 ? 'readable' : 'blank', source: 'image' },
  review: { current: { verdict: index === 0 ? 'wrong' : index === 2 ? 'correct' : 'pending', correctAnswer: index === 0 ? 'D' : index === 2 ? 'A' : '', analysis: '' }, decision: 'pending' },
 }))
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  const pngBase64 = await page.evaluate(items => {
   const sheet = document.createElement('canvas'); sheet.width = 1600; sheet.height = 2200
   const ctx = sheet.getContext('2d'); ctx.fillStyle = '#fcfaf4'; ctx.fillRect(0,0,1600,2200)
   ctx.fillStyle = '#26352d'; ctx.font = '52px sans-serif'; ctx.fillText('数学 · 整页拍题测试', 100, 115)
   ctx.font = '42px sans-serif'
   for (const [index, item] of items.entries()) {
    const y = 255 + index * 195
    ctx.fillText(item.card.title, 100, y)
    if (item.card.userAnswer) ctx.fillText(`作答：${item.card.userAnswer}`, 1030, y)
    for (const [i, option] of item.card.options.entries()) ctx.fillText(`${option.label}. ${option.content}`, i % 2 ? 930 : 125, y + 56 + 55*Math.floor(i/2))
   }
   return sheet.toDataURL('image/png').split(',')[1]
  }, result)
  photo = Buffer.from(pngBase64, 'base64')
  if (mode === 'teacher') {
   const originalBase64 = await page.evaluate(card => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 2200
    const context = canvas.getContext('2d')
    context.fillStyle = '#fcfaf4'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#26352d'
    context.font = '72px sans-serif'
    context.fillText(card.title, 100, 200)
    for (const [index, option] of card.options.entries()) {
     context.fillText(option.label + '. ' + option.content, 100, 420 + 180 * index)
    }
    context.strokeRect(100, 1250, 1400, 800)
    context.fillText('在这里写出你的计算过程。', 150, 1380)
    return canvas.toDataURL('image/png').split(',')[1]
   }, result[9].card)
   originalPhoto = Buffer.from(originalBase64, 'base64')
  }
  await page.setRequestInterception(true)
  page.on('request', req => {
   const path = new URL(req.url()).pathname
   if (!path.startsWith('/api/')) return void req.continue()
   const reply = data => req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path === '/api/student/wrong-question-notebooks') return void reply([{ id: 7, name: '期中复习', count: 0 }])
   if (path.endsWith('/batches') && req.method() === 'POST') {
    const body = JSON.parse(req.postData()); calls.push(['create', body.mode, body.incremental]); return void reply(batch)
   }
   if (path.endsWith('/pages') && req.method() === 'POST') {
    batch.pages = [{ id: pageId, order: 0, width: 1600, height: 2200 }]; batch.revision++; return void reply({ ...batch, uploadedPageId: pageId })
   }
   if (path.endsWith('/source-image')) {
    assert.equal(path, '/api/student/photo-study/sessions/' + sessionId + '/source-image')
    if (sourceStatus !== 200) return void req.respond({ status: sourceStatus })
    return void req.respond({ status: 200, contentType: 'image/png', body: originalPhoto })
   }
   if (path.endsWith('/image')) return void req.respond({ status: 200, contentType: 'image/png', body: photo })
   if (path.endsWith('/acquisition')) { batch.acquisitionStatus = 'ended'; batch.revision++; return void reply(batch) }
   if (path.endsWith('/incremental-stream')) {
    const body = JSON.parse(req.postData()); calls.push(['whole-page', body.region])
    batch.revision++; batch.candidates = result
    batch.pages[0].agent = { status: 'ready', requestId: body.requestId, deadlineAt: new Date(Date.now()+60000).toISOString(), message: null, visibleCandidateIds: result.map(item=>item.id), questionFrames: [{ candidateId: result[0].id, regions: [{ pageId, rect: { x: 85, y: 272, width: 400, height: 300 } }] }] }
    return void req.respond({ status: 200, contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify({ ...batch, transcribeOutcome: 'ready' })}\n\n` })
   }
   if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(req.postData()).viewState; batch.revision++; return void reply(batch) }
   if (mode === 'collect' && path.endsWith('/shared-page') && req.method() === 'PATCH') {
    const body = JSON.parse(req.postData())
    if (body.expectedRevision !== batch.revision) return void req.respond({ status: 409 })
    calls.push(['target', body.targetNotebookId])
    batch.targetNotebookId = body.targetNotebookId
    batch.revision++
    return void reply(batch)
   }
   if (path.endsWith('/shared-page')) return void reply(batch)
   if (mode === 'collect' && path.endsWith('/record')) {
    const id = path.split('/').at(-2), item = result.find(candidate => candidate.id === id)
    const body = JSON.parse(req.postData())
    if (!item || body.expectedRevision !== item.revision || body.expectedBatchRevision !== batch.revision) return void req.respond({ status: 409 })
    calls.push(['record', id, batch.targetNotebookId])
    item.savedQuestionId = id
    item.status = 'collected'
    item.revision++
    batch.revision++
    return void reply({ candidateId: id, savedQuestionId: id })
   }
   if (path.endsWith('/teacher')) {
    const id = path.split('/').at(-2), item = result.find(candidate => candidate.id === id)
    calls.push(['teacher', id, JSON.parse(req.postData()).useRecognizedSource]); item.sessionId = sessionId
    return void reply({ sessionId, wrongQuestionId: null })
   }
   if (path.endsWith('/coaching')) return void reply(session())
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(req.postData())
    assert.equal(body.viewPhase, 'practice')
    phase = body.viewPhase
    version++
    return void reply(session())
   }
   if (/\/(locate|recognize|record|verify)$/.test(path)) unexpected.push(path)
   return void reply([])
  })
  async function shot(name) {
   if (process.env.PHOTO_REVIEW_SCREENSHOTS) {
    mkdirSync(process.env.PHOTO_REVIEW_SCREENSHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.PHOTO_REVIEW_SCREENSHOTS, `${mode}-${name}.png`) })
   }
  }
  await page.goto(`${base}/student/wrong-book`)
  await page.waitForSelector('.header-actions .capture-action.upload', { visible: true })
  await page.click('.header-actions .capture-action.upload')
  await page.waitForFunction(() => location.pathname === '/student/photo-study')
  await page.waitForSelector('.capture-intent button:first-child[aria-pressed="true"]')
  assert.equal(new URL(page.url()).searchParams.get('mode'), 'teacher')
  if (mode === 'teacher') {
   await page.waitForSelector('.desktop-upload button:not(:disabled)', { visible: true })
   await shot('default')
  }
  if (mode === 'collect') {
   const collectButton = '.capture-intent button:nth-child(2)'
   await page.waitForSelector(collectButton)
   assert.equal(await page.$eval(collectButton, button => button.textContent), '识别题目')
   await page.click(collectButton)
   await page.waitForFunction(() => {
    const query = new URLSearchParams(location.search)
    return query.get('mode') === 'collect' && query.get('flow') === 'incremental'
   })
  }
  await page.waitForSelector('input[aria-label="选择题图"]')
  await page.evaluate(png => {
   const input = document.querySelector('input[aria-label="选择题图"]'), transfer = new DataTransfer()
   transfer.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'whole-page.png', { type: 'image/png' }))
   input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
  }, pngBase64)
  await page.waitForFunction(() => document.querySelectorAll('.desktop-record nav button').length === 10)
  assert.deepEqual(calls, [['create', mode, true], ['whole-page', undefined]])
  assert.deepEqual(await page.$$eval('.desktop-record .option b', nodes => nodes.map(node=>node.textContent)), ['A.','B.','C.','D.'])
  assert.equal(await page.$('.photo-session-coach'), null)
  await page.waitForFunction(() => document.querySelector('.original-panel img')?.naturalWidth > 0)
  assert.deepEqual(await page.$$eval('[aria-label="批改概况"] span', nodes => nodes.map(node => node.textContent)), ['正确 1', '错误 1', '未判断 8'])
  assert.equal(await page.$('[aria-label="识别达到批次上限"]'), null)
  assert.deepEqual(await page.$$eval('.desktop-record nav button', nodes => nodes.slice(0, 3).map(node => node.title)), ['回答错误', '未识别到作答', '回答正确'])
  assert.match(await page.$eval('.desktop-record .answer', node => node.textContent), /原作答 B\s*参考答案 D\s*回答错误/)
  await shot('full-page')
  const circles = () => page.$$eval('.desktop-record nav button', buttons => buttons.slice(0, 3).map(button => {
   const { backgroundColor, color, borderWidth, borderColor, fontWeight } = getComputedStyle(button)
   return { backgroundColor, color, borderWidth, borderColor, fontWeight }
  }))
  const initialCircles = await circles()
  assert.deepEqual(initialCircles.map(circle => circle.backgroundColor), ['rgb(168, 50, 50)', 'rgb(255, 255, 255)', 'rgb(50, 108, 56)'])
  assert.deepEqual(initialCircles.map(circle => circle.borderWidth), ['3px', '1px', '1px'])
  assert.equal(initialCircles[0].color, 'rgb(255, 255, 255)')
  assert.notEqual(initialCircles[1].color, 'rgb(255, 255, 255)')
  assert.equal(initialCircles[2].color, 'rgb(255, 255, 255)')
  assert.equal(await page.$('.desktop-record .question-status'), null)
  await page.click('.desktop-record nav button:nth-child(3)')
  assert.match(await page.$eval('.desktop-record .answer', node => node.textContent), /原作答 A\s*参考答案 A\s*回答正确/)
  assert.deepEqual(await circles(), initialCircles.map((circle, index) => ({ ...circle, borderWidth: index === 2 ? '3px' : '1px' })))
  await shot('correct-answer')
  await page.click('.desktop-record nav button:nth-child(2)')
  assert.deepEqual(await circles(), initialCircles.map((circle, index) => ({ ...circle, borderWidth: index === 1 ? '3px' : '1px' })))
  await shot('pending-selected')
  if (mode === 'teacher') {
   assert.equal(await page.$('.desktop-record .record,.desktop-record .edit'), null)
   assert.equal(await page.$('.start-learning'), null)
   assert.equal(await page.$$eval('.desktop-record [role=alert]', nodes=>nodes.filter(node=>node.textContent.includes('缺少必要图形')).length), 1)
   await page.click('.desktop-record nav button:nth-child(10)')
   assert.match(await page.$eval('.desktop-record .answer', node => node.textContent), /未识别到作答/)
   await page.locator('.start-learning:not(:disabled)').click()
   await page.waitForSelector('.photo-session-coach .learning-map')
   assert.equal(new URL(page.url()).searchParams.get('candidate'), 'shared-q10')
   assert.match(await page.$eval('.workspace aside .rich-copy', node=>node.textContent), /第 10 题/)
   await page.waitForFunction(() => document.querySelector('.workspace aside .preview img')?.naturalWidth > 0)
   await shot('question-10-coach')
   assert.deepEqual(calls.slice(-1), [['teacher','shared-q10',true]])
   const preview = '.workspace aside [aria-label="放大查看原图"]'
   const viewer = 'dialog[aria-label="查看错题原图"][open]'
   const viewport = viewer + ' [aria-label="原图浏览区域"]'
   const photoStage = '.phase-steps [aria-current="step"]'
   const textarea = 'textarea[aria-label="给教练的消息"]'
   const currentUrl = page.url()
   const evidenceDir = process.env.PHOTO_PRACTICE_SOURCE_EVIDENCE
   let recording
   if (evidenceDir) {
    mkdirSync(evidenceDir, { recursive: true })
    if (process.env.PHOTO_PRACTICE_SOURCE_RECORD === '1') {
     recording = await page.screencast({ path: join(evidenceDir, 'photo-practice-source.webm'), ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' })
    }
   }
   const evidence = async name => {
    if (evidenceDir) await page.screenshot({ path: join(evidenceDir, name + '.png') })
    if (recording) await new Promise(resolve => setTimeout(resolve, 750))
   }
   try {
    await page.click('.phase-steps button:nth-child(3)')
    await page.waitForSelector('.question-card .coach-options input[value="B"]', { visible: true })
    await page.click('.question-card .coach-options input[value="B"]')
    const draft = '我准备比较加数变化。'
    await page.type(textarea, draft)
    await page.waitForFunction(selector => document.querySelector(selector + ' img')?.naturalWidth > 0, {}, preview)
    await evidence('01-practice-before-opening')
    assert.equal(await page.$('.workspace aside .photo-question-stem'), null, 'available source image replaces the long OCR text during practice')
    await page.click(preview)
    const box = () => page.$eval(viewport, el => {
     const image = el.querySelector('img')
     const rect = image.getBoundingClientRect()
     return { width: rect.width, height: rect.height, availableWidth: el.clientWidth, availableHeight: el.clientHeight, originalWidth: image.naturalWidth, originalHeight: image.naturalHeight }
    })
    await page.waitForFunction(selector => {
     const img = document.querySelector(selector + ' img')
     return img?.naturalWidth > 0 && img.getBoundingClientRect().width < img.naturalWidth
    }, {}, viewport)
    const fit = await box()
    assert.equal(fit.originalWidth, 1600)
    assert.equal(fit.originalHeight, 2200)
    assert.ok(fit.width <= fit.availableWidth + 1 && fit.height <= fit.availableHeight + 1)
    await evidence('02-fit-window')
    await page.click(viewer + ' [aria-label="放大一级"]')
    await page.waitForFunction((selector, width) => document.querySelector(selector + ' img')?.getBoundingClientRect().width > width, {}, viewport, fit.width)
    await evidence('03-zoom')
    await page.click(viewer + ' button::-p-text(顺时针旋转 90°)')
    await page.waitForFunction(selector => {
     const image = document.querySelector(selector + ' img')
     const rect = image?.getBoundingClientRect()
     return rect && rect.width > rect.height && new DOMMatrixReadOnly(getComputedStyle(image).transform).b > 0
    }, {}, viewport)
    await evidence('04-rotate')
    await page.click(viewer + ' button::-p-text(适应窗口)')
    const rotated = await box()
    assert.ok(rotated.width > rotated.height && rotated.width <= rotated.availableWidth + 1 && rotated.height <= rotated.availableHeight + 1)
    await evidence('05-rotated-fit-window')
    await page.click(viewer + ' button::-p-text(关闭原图)')
    assert.equal(await page.$(viewer), null)
    assert.equal(page.url(), currentUrl)
    assert.match(await page.$eval(photoStage, el => el.textContent), /变式练习/)
    assert.match(await page.$eval('.question-card', el => el.textContent), /计算 11 \+ 1/)
    assert.equal(await page.$eval('.question-card input[value="B"]', el => el.checked), true)
    assert.equal(await page.$eval(textarea, el => el.value), draft)
    await evidence('06-returned-to-same-draft')
    const original = await page.$eval(preview + ' img', image => image.currentSrc)
    await page.click(preview)
    await page.waitForFunction((selector, selectedSource) => {
     const area = document.querySelector(selector)
     const image = area?.querySelector('img')
     if (!image?.naturalWidth || image.currentSrc !== selectedSource) return false
     const rect = image.getBoundingClientRect()
     return rect.width > 0 && rect.height > rect.width && rect.width <= area.clientWidth + 1 && rect.height <= area.clientHeight + 1
    }, {}, viewport, original)
    assert.equal(await page.$eval(viewer + ' button::-p-text(适应窗口)', button => button.getAttribute('aria-pressed')), 'true')
    await evidence('06-reopened-same-original')
    await page.click(viewer + ' button::-p-text(关闭原图)')
    assert.equal(await page.$(viewer), null)
    for (sourceStatus of [404, 503]) {
     await page.reload()
     await page.waitForSelector('.workspace aside .photo-question-stem', { visible: true })
     assert.equal(await page.$eval('.workspace aside .photo-question-stem', el => el.textContent.trim()), title)
     assert.equal(await page.$(preview), null)
     await evidence('07-text-fallback-' + sourceStatus)
    }
   } finally {
    await recording?.stop()
   }
   await page.click('.coach-back')
   await page.waitForFunction(() => document.querySelector('.start-learning')?.textContent === '继续学习')
   assert.equal(await page.$eval('.desktop-record nav button:nth-child(10)', button=>button.getAttribute('aria-pressed')), 'true')
  } else {
   await page.click('.desktop-record nav button:nth-child(3)')
   assert.equal(await page.$eval('.desktop-record .record', button=>button.textContent), '加入错题本')
   await page.locator('[aria-label="选择录入的错题本"]').click()
   await page.locator('.el-select-dropdown__item::-p-text(期中复习)').click()
   await page.waitForFunction(() => document.querySelector('.desktop-record .record-target')?.textContent === '错题本：期中复习'
     && !document.querySelector('.desktop-record .record')?.disabled)
   await page.click('.desktop-record .record')
   await page.waitForSelector('.desktop-record .record-subject')
   assert.equal(await page.$eval('.desktop-record .record-subject', node => node.textContent), '学科：数学')
   assert.deepEqual(calls.slice(-2), [['target', 7], ['record', 'shared-q3', 7]])
   assert.equal(result[2].review.current.verdict, 'correct')
   const savedUrl = page.url()
   assert.equal(new URL(savedUrl).searchParams.get('notebook'), '7')
   await page.locator('.photo-header button::-p-text(← 返回)').click()
   await page.waitForFunction(() => location.pathname === '/student/wrong-book')
   await page.goto(savedUrl, { waitUntil: 'domcontentloaded' })
   await page.waitForSelector('.desktop-record nav button:nth-child(3)[aria-pressed="true"]')
   assert.equal(await page.$eval('.desktop-record .record-subject', node => node.textContent), '学科：数学')
   assert.equal(await page.$eval('.desktop-record .record', button => button.disabled), true)
   assert.deepEqual(calls.filter(([action]) => action === 'record'), [['record', 'shared-q3', 7]])
   assert.equal(await page.$('.start-learning'), null)
  }
  assert.deepEqual(unexpected, [])
 } finally { await browser.close() }
})

for (const mode of ['teacher', 'collect']) test(`desktop ${mode} warns at the batch limit and can scan the remaining area`, { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const image = readFileSync(new URL('../../docs/acceptance/photo-two-entry/images/diagram-desktop.png', import.meta.url))
 const candidate = n => ({ id: `capacity-${n}`, revision: 1, regions: [], status: 'needs_review', selected: false,
  source: { kind: 'whole_page', pageId: 'p1', questionKey: `q${n}`, questionNo: String(n) },
  card: { title: `合成第 ${n} 空`, type: 'fill_blank', options: [], userAnswer: '' },
  recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' } })
 const first = Array.from({ length: 20 }, (_, index) => candidate(index + 1))
 const rest = Array.from({ length: 10 }, (_, index) => candidate(index + 21))
 const retained = [{ ...first[0], ...(mode === 'teacher' ? { sessionId: 'existing-session' } : { status: 'collected', savedQuestionId: 'existing-record' }) }]
 if (mode === 'collect') retained.push({ ...first[1], card: { ...first[1].card, userAnswer: '保留我的修改' }, recognitionEvidence: { ...first[1].recognitionEvidence, source: 'user' } })
 const sourcePage = { id: 'p1', order: 0, width: 1055, height: 1491 }
 const ready = (items, region) => ({ status: 'ready', requestId: 'run-1', deadlineAt: new Date(Date.now() + 60000).toISOString(), message: null, visibleCandidateIds: items.map(item => item.id), ...(region ? { region } : {}) })
 const fullPage = { ...sourcePage, agent: ready(first) }
 const batch = { id: 'capacity-batch', mode, contractVersion: 3, status: 'draft', collectionStyle: 'batch', acquisitionStatus: 'ended', revision: 1,
  pages: [fullPage], candidates: [...retained, ...first.slice(retained.length)] }
 const actions = []
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return void request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
   if (path.endsWith('/reselect')) {
    actions.push('reselect'); batch.pages = [sourcePage]; batch.candidates = retained; batch.revision++
    return void reply(batch)
   }
   if (path.endsWith('/incremental-stream')) {
    const { region } = JSON.parse(request.postData())
    actions.push(region); batch.pages = [{ ...sourcePage, agent: ready(rest, region) }]; batch.candidates = [...retained, ...rest]; batch.revision++
    return void request.respond({ status: 200, contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify({ ...batch, transcribeOutcome: 'ready' })}\n\n` })
   }
   if (path.endsWith('/presentation')) { batch.revision++; return void reply(batch) }
   return void reply(path.endsWith('/capacity-batch') ? batch : [])
  })
  const notice = '[aria-label="识别达到批次上限"]'
  await page.goto(`${base}/student/photo-study?mode=${mode}&flow=incremental&batch=capacity-batch`)
  await page.waitForFunction(() => document.querySelectorAll('.desktop-record nav button').length === 20)
  assert.match(await page.$eval(notice, node => node.textContent), /可能还有未识别的题.*拖动左侧选框.*新开一批/)
  assert.ok(await page.$(mode === 'teacher' ? '.start-learning:not(:disabled)' : '.desktop-record .record:disabled'))
  await page.reload()
  await page.waitForSelector(notice, { visible: true })
  assert.deepEqual(actions, [])
  batch.pages = [{ ...sourcePage, agent: { ...fullPage.agent, status: 'uncertain', message: '无法完整识别本页' } }]
  await page.reload()
  await page.waitForSelector('[aria-label="整页识别未完成"]', { visible: true })
  assert.equal(await page.$(notice), null)
  batch.pages = [fullPage]
  await page.reload()
  await page.waitForSelector(notice, { visible: true })
  await page.waitForFunction(() => document.querySelector('.scope-picker img')?.naturalWidth > 0)
  const box = await page.$eval('.scope-picker .image-box', node => node.getBoundingClientRect().toJSON())
  await page.mouse.move(box.left + 2, box.top + 2); await page.mouse.down()
  await page.mouse.move(box.left + box.width / 2, box.top + box.height / 2, { steps: 8 }); await page.mouse.up()
  await page.waitForFunction(() => document.querySelectorAll('.desktop-record nav button').length === 10)
  assert.equal(actions[0], 'reselect')
  assert.ok(actions[1].x > 0 && actions[1].y > 0)
  assert.equal(await page.$(notice), null)
  await page.click('.desktop-record nav button:first-child')
  await page.waitForFunction(() => document.querySelector('.desktop-record .title')?.textContent.includes('合成第 21 空'))
  await page.click('[aria-label="此前编辑的题"] > button')
  await page.waitForSelector('[aria-label="此前编辑的题"] > button:nth-of-type(2)', { visible: true })
  await page.click('[aria-label="此前编辑的题"] > button:nth-of-type(2)')
  if (mode === 'teacher') assert.match(await page.$eval('.start-learning', node => node.textContent), /继续学习/)
  else assert.match(await page.$eval('.desktop-record .answer', node => node.textContent), /保留我的修改/)
 } finally { await browser.close() }
})

test('shared mileage table stays readable in the desktop review', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const title = [
  '23. 连续七天记录车辆里程偏差。',
  '',
  '| | 第一天 | 第二天 | 第三天 | 第四天 | 第五天 | 第六天 | 第七天 |',
  '|---|---|---|---|---|---|---|---|',
  '| 路程(km) | -8 | -12 | -16 | 0 | +22 | +31 | +33 |',
  '',
  '（1）求最大差值。',
  '（2）求总里程。',
  '（3）求行驶费用。',
 ].join('\n')
 const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
 const card = { title, type: 'short_answer', subject: '数学', options: [], userAnswer: '122 km' }
 const batch = {
  id: 'table-batch', revision: 1, contractVersion: 3, mode: 'teacher', status: 'draft', acquisitionStatus: 'ended', collectionStyle: 'batch',
  pages: [{ id: 'p1', order: 0, width: 1280, height: 2774, agent: {
   status: 'ready', requestId: 'run-1', deadlineAt: null, message: null, visibleCandidateIds: ['c1'],
  } }],
  candidates: [{ id: 'c1', revision: 1, status: 'needs_review', selected: true, regions: [], card,
   source: { kind: 'whole_page', pageId: 'p1', questionKey: 'q23', questionNo: '23' },
   review: { model: assessment, current: assessment, decision: 'pending' } }],
 }
 const sessionId = '00000000-0000-4000-8000-000000000023'
 const session = { sessionId, wrongQuestionId: null, version: 1, phase: 'guide', question: card, messages: [], learningMap: { content: '用同一张表依次核对三问。' } }
 const expected = ['路程(km)', '-8', '-12', '-16', '0', '+22', '+31', '+33']
 const expectedHeader = ['', '第一天', '第二天', '第三天', '第四天', '第五天', '第六天', '第七天']
 const stemOrder = /连续七天记录车辆里程偏差。[\s\S]*第一天[\s\S]*\+33[\s\S]*（1）求最大差值。[\s\S]*（2）求总里程。[\s\S]*（3）求行驶费用。/
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.endsWith('/table-batch') ? batch : path.endsWith('/coaching') ? session : []
   return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  await page.goto(base + '/student/photo-study?mode=teacher&flow=incremental&batch=table-batch')
  await page.waitForSelector('.desktop-record .card .title')
  assert.deepEqual(await page.$$eval('.desktop-record .title table tbody td', cells => cells.map(cell => cell.textContent.trim())), expected)
  assert.deepEqual(await page.$$eval('.desktop-record .title table thead th', cells => cells.map(cell => cell.textContent.trim())), expectedHeader)
  assert.match(await page.$eval('.desktop-record .title', node => node.textContent), stemOrder)
  if (!includeMobile) return
  await page.setViewport({ width: 390, height: 850 })
  const returnTo = encodeURIComponent('/student/photo-study?batch=table-batch&candidate=c1')
  await page.goto(base + '/student/photo-study/sessions/' + sessionId + '?returnTo=' + returnTo)
  await page.waitForSelector('aside details summary')
  const summary = await page.$('aside details:not([open]) summary')
  if (summary) await summary.click()
  const scroll = await page.$eval('aside [aria-label="题目表格"]', node => {
   const cell = node.querySelector('tbody td:last-child')
   const bounds = node.getBoundingClientRect()
   const clippedBeforeScroll = cell.getBoundingClientRect().right > bounds.right
   node.scrollLeft = node.scrollWidth
   const cellRight = cell.getBoundingClientRect().right
   return {
    overflow: node.scrollWidth > node.clientWidth,
    clippedBeforeScroll,
    scrolled: node.scrollLeft > 0,
    fitsViewport: bounds.left >= 0 && bounds.right <= window.innerWidth,
    reached: cellRight <= bounds.right + 1 && cellRight <= window.innerWidth,
    noWrap: getComputedStyle(cell).whiteSpace === 'nowrap',
    last: cell.textContent.trim(),
   }
  })
  assert.deepEqual(scroll, {
   overflow: true, clippedBeforeScroll: true, scrolled: true, fitsViewport: true, reached: true, noWrap: true, last: '+33',
  })
  assert.deepEqual(await page.$$eval('aside table tbody td', cells => cells.map(cell => cell.textContent.trim())), expected)
  assert.deepEqual(await page.$$eval('aside table thead th', cells => cells.map(cell => cell.textContent.trim())), expectedHeader)
  assert.match(await page.$eval('aside .photo-question-stem', node => node.textContent), stemOrder)
 } finally { await browser.close() }
})

test('#938 desktop pending review restores all five plain-text references after refresh', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const values = ['y+12', '18/y（y≠0）', '5y-8', 'y/3+7', '8y/5']
 const numbered = (value, index) => `（${index + 1}）${value}`
 const review = { verdict: 'pending', correctAnswer: values.map(numbered).join('；'), analysis: '' }
 const batch = {
  id: 'plain-reference-batch', revision: 1, contractVersion: 3, mode: 'teacher', status: 'draft',
  acquisitionStatus: 'ended', collectionStyle: 'batch',
  pages: [{ id: 'p1', order: 0, width: 1, height: 1, agent: { status: 'ready', visibleCandidateIds: ['c1'] } }],
  candidates: [{
   id: 'c1', revision: 1, status: 'needs_review', selected: false, regions: [],
   source: { kind: 'whole_page', pageId: 'p1', questionKey: 'q7', questionNo: '7' },
   card: {
    title: ['共同条件', ...values.map((_, index) => numbered(`计算第 ${index + 1} 式`, index))].join('\n'),
    type: 'short_answer', subject: '数学', options: [], userAnswer: values.map(numbered).join('\n'),
   },
   review: { model: review, current: review, decision: 'pending' },
   recognitionEvidence: { complete: true, missing: [], answerStatus: 'partial', source: 'image' },
  }],
 }
 try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  let batchReads = 0
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   if (path.endsWith('/image')) return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
   let data = []
   if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
   if (path.endsWith('/plain-reference-batch')) { batchReads++; data = batch }
   return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  })
  const parts = '[aria-label="原作答分问核对"] li'
  const verifyReview = async () => {
   await page.waitForSelector(parts)
   assert.deepEqual(await page.$$eval(parts, nodes => nodes.map(node => node.textContent)), values.map((_, index) => `第 ${index + 1} 小问：请对照原图核对原作答`))
   assert.match(await page.$eval('.desktop-record .answer', node => node.textContent), /18\/y（y≠0）/)
   assert.match(await page.$eval('.desktop-record .verdict', node => node.textContent), /原作答未识别完整/)
  }
  await page.goto(base + '/student/photo-study?mode=teacher&flow=incremental&batch=plain-reference-batch')
  await verifyReview()
  await page.reload()
  await verifyReview()
  assert.ok(batchReads >= 2)
 } finally { await browser.close() }
})
