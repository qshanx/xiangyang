import { desktopWidth } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withVoiceReceiver, voiceBrowserArgs } from './helpers/voice-input-browser.mjs'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
test('independent photo session route loads math styles and hides accessible MathML visually', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111'
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '长方形的周长问题', hasSourceImage: false }, messages: [], learningMap: { content: '化简得到 $4x+6=26$，然后求解。' } })
   return reply(null)
  })
  await page.goto(`${base}/student/photo-study/sessions/${sid}`)
  await page.waitForSelector('.learning-map .katex')
  const formulas = await page.$$eval('.learning-map .katex', nodes => nodes.map(node => {
   const mathml = node.querySelector('.katex-mathml'), html = node.querySelector('.katex-html')
   const style = getComputedStyle(mathml), visible = html.getBoundingClientRect()
   return { mathmlPosition: style.position, mathmlClip: style.clipPath, mathmlHeight: style.height, mathmlWidth: style.width, htmlHidden: getComputedStyle(html).display === 'none', htmlWidth: visible.width, htmlHeight: visible.height, htmlCount: node.querySelectorAll('.katex-html').length }
  }))
  assert.equal(formulas.length, 1)
  assert.equal(formulas[0].mathmlPosition, 'absolute'); assert.equal(formulas[0].mathmlClip, 'inset(50%)')
  assert.equal(formulas[0].mathmlWidth, '1px'); assert.equal(formulas[0].mathmlHeight, '1px')
  assert.equal(formulas[0].htmlHidden, false); assert.ok(formulas[0].htmlWidth > 0 && formulas[0].htmlHeight > 0); assert.equal(formulas[0].htmlCount, 1)
 } finally { await browser.close() }
})

test('拍题会话两端专注学习，返回错题本后恢复主导航', { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '22222222-2222-4222-8222-222222222222'
 const sourceImage = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
 try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
   const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport(viewport)
   await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
   await page.setRequestInterception(true)
   page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith(`/sessions/${sid}/source-image`)) return request.respond({ status: 200, contentType: 'image/png', body: sourceImage })
    if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: 27, version: 1, phase: 'guide', question: { title: '分解因式：$x^2-6x+9$', hasSourceImage: true }, messages: [], learningMap: { content: '识别完全平方公式，再检查符号。' } })
    return reply([])
   })
   await page.goto(`${base}/student/photo-study/sessions/${sid}`)
   await page.waitForSelector('.learning-map')
   if (viewport.width >= 900) {
    const placement = await page.evaluate(() => { const learning = document.querySelector('.workspace > .learning-panel').getBoundingClientRect(), source = document.querySelector('.workspace > aside').getBoundingClientRect(), back = document.querySelector('.coach-back').getBoundingClientRect(), steps = document.querySelector('.phase-steps').getBoundingClientRect(); return { learningLeft: learning.left, learningRight: learning.right, learningTop: learning.top, learningWidth: learning.width, sourceLeft: source.left, sourceRight: source.right, sourceWidth: source.width, backLeft: back.left, backRight: back.right, stepsLeft: steps.left, stepsTop: steps.top } })
    assert.ok(placement.learningLeft >= placement.sourceRight - 1, `${viewport.width}: 原模板左原题、右学习`)
    assert.ok(placement.learningWidth > placement.sourceWidth && placement.sourceWidth > 0, `${viewport.width}: 学习区保留主要宽度`)
    assert.ok(placement.learningRight <= viewport.width + 1, `${viewport.width}: 右侧学习区位于视窗内`)
    assert.ok(placement.backLeft <= placement.sourceLeft + 1 && placement.stepsLeft >= placement.backRight - 1, `${viewport.width}: 原返回入口位于左上，四步目录位于旁边`)
    assert.ok(placement.stepsTop < placement.learningTop, `${viewport.width}: 原四步目录位于学习区上方`)
   }
   assert.equal(await page.$('.sidebar'), null, `${viewport.width}: 学习时不保留主侧栏`)
   assert.equal(await page.$('.topbar'), null, `${viewport.width}: 学习时不保留搜索顶栏`)
   assert.equal(await page.$('[aria-label="手机主导航"]'), null, `${viewport.width}: 学习时不保留底部主导航`)
   assert.equal(await page.$eval('.learning-map .coach-avatar', node => node.textContent), 'AI', '保留原模板 AI 标识')
   assert.equal(await page.$eval('.learning-map .speaker', node => node.textContent), 'AI 学习教练', '保留原模板学习教练名称')
   assert.equal(await page.$('.draft-note'), null, '输入区不增加键盘脚注')
   const steps = await page.$$eval('.phase-steps > button', nodes => nodes.map(node => ({ height: node.getBoundingClientRect().height, font: Number.parseFloat(getComputedStyle(node).fontSize) })))
   assert.equal(steps.length, 3); assert.ok(steps.every(step => step.height >= 44 && step.font >= 15), `${viewport.width}: 三步正常字号、可点击`)
   assert.deepEqual(await page.$$eval('.phase-steps > button', nodes => nodes.map(node => node.textContent.replace(/\s/g, ''))), ['1学习地图', '2费曼（可选）', '3变式练习'])
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${viewport.width}: 无横向溢出`)
   const composer = await page.$eval('[aria-label="给教练的消息"]', element => { const r = element.getBoundingClientRect(); return { width: r.width, bottom: r.bottom, height: r.height } })
   assert.ok(composer.width > 0 && composer.height > 0 && composer.bottom <= viewport.height + 1, `${viewport.width}: 输入区在可见视窗内`)
   if (viewport.width < 900) { assert.equal(await page.$eval('.workspace aside details', node => node.open), false, '手机原题默认折叠'); await page.click('.workspace aside summary') }
   assert.match(await page.$eval('.workspace aside', element => element.innerText), /分解因式/)
   await page.waitForSelector('.workspace aside .preview img')
   assert.equal(await page.$eval('.workspace aside .heading span', node => node.textContent), '仅自己可见', '保留原模板的原图隐私提示')
   assert.equal(await page.$eval('.workspace aside .preview span', node => node.textContent), '点击放大查看', '保留原模板原图放大入口说明')
   assert.ok(await page.$eval('.workspace aside .preview', node => { const rect = node.getBoundingClientRect(); return rect.width >= 44 && rect.height >= 44 && getComputedStyle(node).display !== 'none' }), '原图放大入口可见且有完整点击区域')
   assert.ok(await page.$eval('[aria-label="给教练的消息"]', node => node.getBoundingClientRect().bottom <= innerHeight + 1), '展开原题不挤掉输入区')
   if (process.env.PHOTO_LAYOUT_SCREENSHOTS) {
    await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `session-${viewport.width}.png`) })
   }
   if (viewport.width === 1440) {
    for (const resized of [viewport]) {
     await page.setViewport(resized)
     await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
     assert.equal(await page.$eval('.workspace aside details', node => node.open), true, '连续缩放保留展开的原题')
     const layout = await page.evaluate(() => {
      const input = document.querySelector('[aria-label="给教练的消息"]').getBoundingClientRect()
      return { inputBottom: input.bottom, conversationHeight: document.querySelector('.conversation').getBoundingClientRect().height, overflow: document.documentElement.scrollWidth > innerWidth,
       controls: [...document.querySelectorAll('.input-row > button')].map(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })) }
     })
     assert.ok(layout.inputBottom <= resized.height + 1, `${resized.width}×${resized.height} 连续缩放、原题展开时输入区可见，实际bottom=${layout.inputBottom}`)
     assert.equal(layout.overflow, false); assert.ok(layout.conversationHeight >= 60, '保留可滚动阅读的对话空间')
     assert.ok(layout.controls.every(control => control.width >= 44 && control.height >= 44), '输入操作至少44×44px')
     if (process.env.PHOTO_LAYOUT_SCREENSHOTS) await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `session-resize-${resized.width}x${resized.height}.png`) })
    }
   }
   await page.type('[aria-label="给教练的消息"]', '我先检查完全平方公式')
   await page.click('[aria-label="返回错题本"]')
   await page.waitForFunction(() => location.pathname === '/student/wrong-book' && !document.querySelector('.photo-session-coach'))
   if (viewport.width > 768) {
    assert.ok(await page.$('.sidebar'), '回到错题本恢复桌面主侧栏')
    assert.ok(await page.$('.topbar'), '回到错题本恢复搜索顶栏')
   } else {
    await page.waitForSelector('[aria-label="手机主导航"]', { visible: true })
   }
   await page.close()
  }
 } finally { await browser.close() }
})

// Only the stream is served over a real, controllable SSE connection; no model or business API is called.
async function openMapFixture(browser, changes = {}, options = {}) {
 const sid = randomUUID(), streams = [], requests = [], readAloudRefs = [], actionRequests = []
 let loadFailures = options.loadFailures || 0, answerFailures = options.answerFailures || 0
 let snapshot = { sessionId: sid, wrongQuestionId: 27, version: 1, phase: 'guide', question: { title: '求解 $2(x+3)=14$。', hasSourceImage: false }, messages: [], ...changes }
 const server = createServer((request, response) => {
  response.setHeader('Access-Control-Allow-Origin', new URL(base).origin)
  response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return }
  response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }); response.flushHeaders()
  const send = (event, value) => { if (!response.destroyed) response.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`) }
  streams.push({ send, done(value, save = true) { if (save) snapshot = value; send('done', value); response.end() }, response })
 })
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
 const port = server.address().port, page = await browser.newPage()
 page.setDefaultTimeout(8000); await page.setViewport(options.viewport || { width: 1440, height: 900 })
 await options.setupVoice?.(page)
 await page.evaluateOnNewDocument(({ sid, pending, theme, actorId }) => {
  if (location.pathname !== '/login') { localStorage.setItem('xy-token', actorId ? 'header.' + btoa(JSON.stringify({ sub: actorId, activeRole: 'student' })) + '.synthetic-signature' : 'photo-test'); localStorage.setItem('xy-role', 'student') }
  if (theme) localStorage.setItem('xy-student-style-theme', theme)
  if (pending) sessionStorage.setItem(`photo-coach-draft:${sid}:pending`, JSON.stringify({ path: '/action', stream: false, body: { action: 'chat', message: '未确认的想法', version: 1, requestId: 'unconfirmed' } }))
 }, { sid, pending: options.pending, theme: options.theme, actorId: options.actorId })
 await options.setupPage?.(page, sid)
 await page.setRequestInterception(true)
 page.on('request', request => {
  const url = new URL(request.url()), path = url.pathname
  if (!path.startsWith('/api/')) return request.continue()
  const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
  if (path === '/api/student/voice-input/availability') return reply({ enabled: !!options.setupVoice })
  if (path === '/api/product-analytics/events' && options.practiceMetrics) {
   const event = JSON.parse(request.postData())
   if (event.details?.entry === 'photo_coach') options.practiceMetrics.push(event)
   return reply({ accepted: true })
  }
  if (path.endsWith('/map/stream')) { requests.push(request.method()); return request.continue({ url: `http://127.0.0.1:${port}/map` }) }
  if (path.endsWith('/action/stream')) { actionRequests.push({ path, body: JSON.parse(request.postData()) }); return request.continue({ url: `http://127.0.0.1:${port}/action` }) }
  if (path.endsWith(`/sessions/${sid}/coaching`)) {
   if (loadFailures-- > 0) return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '读取暂不可用' }) })
   return reply(snapshot)
  }
  if (request.method() === 'POST' && (path.endsWith('/reflection') || path.endsWith('/image'))) {
   const body = path.endsWith('/reflection') ? JSON.parse(request.postData()) : null
   actionRequests.push({ path, body, contentType: request.headers()['content-type'] })
   snapshot = { ...snapshot, version: snapshot.version + 1, ...(body ? { reflection: body.reflection } : {}) }
   return reply(snapshot)
  }
  if (request.method() === 'POST' && path.endsWith('/action')) {
   const body = JSON.parse(request.postData())
   actionRequests.push({ path, body, contentType: request.headers()['content-type'] })
   assert.equal(body.version, snapshot.version)
   if (body.action === 'dialogue_answer') {
    const round = snapshot.dialoguePractice.rounds.at(-1)
    assert.equal(body.questionId, round.id); assert.equal(body.message, options.expectedAnswer || '(x-3)^2')
    if (answerFailures-- > 0) return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成作答请求尚未确认' }) })
    const feedback = options.answerFeedback || '变式作答正确。'
    round.responses.push({ answer: body.message, requestId: body.requestId, verdict: 'correct', quote: body.message, feedback }); round.closed = true
    snapshot = { ...snapshot, canComplete: true, messages: [...snapshot.messages, { role: 'user', content: body.message, requestId: body.requestId, ...(options.bindAnswerRound ? { roundId: round.id } : {}) }, { role: 'assistant', content: options.answerReply || feedback }] }
   } else if (body.action === 'navigate' && body.viewPhase === 'practice' && options.generatedRound) {
    snapshot = { ...snapshot, viewPhase: 'practice', dialoguePractice: { status: 'active', rounds: [{ ...options.generatedRound, id: body.requestId }] } }
   } else if (body.action === 'navigate' && body.viewPhase === 'explain') {
    snapshot = { ...snapshot, viewPhase: 'explain' }
   } else if (body.action === 'complete') {
    assert.equal(snapshot.canComplete, true, 'completion consumes the server-confirmed correct submission')
    snapshot = { ...snapshot, ...(body.viewPhase === 'guide' ? { viewPhase: 'guide' } : {}), completion: { completedAt: '2026-10-13T02:00:00.000Z' } }
   } else {
    assert.equal(body.action, 'dialogue_chat')
    snapshot = { ...snapshot, messages: [...snapshot.messages, { role: 'user', content: body.message, requestId: body.requestId }] }
   }
   snapshot = { ...snapshot, version: snapshot.version + 1 }
   if (body.action === 'complete' && options.completionResponseLost) return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '合成完成响应丢失' }) })
   return reply(snapshot)
  }
  if (path.endsWith('/read-aloud-blocks')) { readAloudRefs.push(url.searchParams.get('sourceRef')); return reply({ blocks: [], contentVersion: 'fixture' }) }
  if (path.endsWith(`/sessions/${sid}/source-image`)) return request.respond(options.sourceImage ? { status: 200, contentType: 'image/png', body: options.sourceImage } : { status: options.sourceImageStatus || 404, contentType: 'application/json', body: '{}' })
  return reply([])
 })
 const route = new URL(`/student/photo-study/sessions/${sid}`, base)
 if (options.returnTo) route.searchParams.set('returnTo', options.returnTo)
 await page.goto(route.href)
 await page.waitForSelector(options.loadFailures ? '.photo-session-coach > [role="status"]' : '.workspace')
 const settled = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
 async function stream(index = 0) {
  const deadline = Date.now() + 8000
  while (!streams[index] && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10))
  assert.ok(streams[index], `SSE request ${index + 1} must reach the fixture`); return streams[index]
 }
 return { page, sid, requests, readAloudRefs, actionRequests, settled, stream, snapshot: () => snapshot, async close() { await page.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) } }
}

async function mapBrowser(run, args = []) {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', ...args] })
 try { await run(browser) } finally { await browser.close() }
}

test('拍题学习地图的短分式完整可见，宽公式只在公式框内横向滚动', { skip: !base || !chrome, timeout: 30000 }, context => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, {
  question: { title: '电视机题：实际比原计划少生产几天？', hasSourceImage: false },
  learningMap: { content: '先比较原计划的天数和实际生产天数。' },
 }, { returnTo: '/student/photo-study?mode=teacher&batch=synthetic-batch&candidate=synthetic-question' })
 try {
  const { page } = fixture
  const answer = '少 2 天'
  const fraction = String.raw`\text{实际每天生产量}=\frac{\text{总量}}{\text{实际天数}}`
  const wide = String.raw`\text{左端}=` + Array.from({ length: 64 }, (_, index) => `a_{${index + 1}}`).join('+') + String.raw`+\text{右端}`
  const content = `接下来比较每天的产量。\n\n$$${fraction}$$\n\n$$${wide}$$`
  await page.type('[aria-label="给教练的消息"]', answer)
  await page.click('.composer button[type="submit"]')
  const stream = await fixture.stream()
  assert.equal(fixture.actionRequests[0].body.message, answer)
  stream.done({ ...fixture.snapshot(), version: 2, messages: [{ role: 'user', content: answer }, { role: 'assistant', content }] })
  const selector = '.conversation > .message.assistant:not(.learning-map) .katex-display'
  await page.waitForSelector(selector)
  const observations = []
  for (const width of [1440, 430].filter(desktopWidth)) {
   await page.setViewport({ width, height: 900 })
   await page.evaluate(async selector => {
    document.querySelector(selector).closest('.rich-copy').style.fontSize = '18px'
    await document.fonts.ready
   }, selector)
   await fixture.settled()
   const metrics = await page.$$eval(selector, ([short, wide]) => {
    const bounds = element => {
     const range = document.createRange()
     range.selectNodeContents(element)
     const rect = range.getBoundingClientRect()
     return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
    }
    const clips = element => {
     const rect = element.getBoundingClientRect()
     return { top: rect.top, bottom: rect.top + element.clientHeight, left: rect.left, right: rect.left + element.clientWidth }
    }
    const rect = clips(short)
    const text = [...short.querySelectorAll('.katex-html .mfrac .mord')].filter(node => !node.children.length && node.textContent.trim())
    const parts = ['总量', '实际天数'].map(label => {
     const part = text.find(node => node.textContent === label)
     return { label, visible: !!part && bounds(part).top >= rect.top - 1 && bounds(part).bottom <= rect.bottom + 1 }
    })
    const ends = [...wide.querySelectorAll('.katex-html .mord')].filter(node => !node.children.length)
    wide.scrollLeft = 0
    const left = ends.find(node => node.textContent === '左端')
    const right = ends.find(node => node.textContent === '右端')
    const firstFits = !!left && bounds(left).left >= clips(wide).left - 1
    wide.scrollLeft = wide.scrollWidth
    const lastFits = !!right && bounds(right).right <= clips(wide).right + 1
    return { shortHeight: short.clientHeight, shortContentHeight: short.scrollHeight, shortOverflowX: short.scrollWidth - short.clientWidth,
     parts, wideScroll: wide.scrollLeft, firstFits, lastFits, pageFits: document.documentElement.scrollWidth <= innerWidth }
   })
   context.diagnostic(JSON.stringify({ width, ...metrics }))
   if (process.env.PHOTO_FORMULA_EVIDENCE) {
    await mkdir(process.env.PHOTO_FORMULA_EVIDENCE, { recursive: true })
    await (await page.$(selector)).screenshot({ path: join(process.env.PHOTO_FORMULA_EVIDENCE, `short-fraction-${width}.png`) })
   }
   observations.push({ width, ...metrics })
  }
  for (const { width, ...metrics } of observations) {
   assert.ok(metrics.shortContentHeight <= metrics.shortHeight + 1, `${width}: 短分式不产生内部竖向滚动`)
   assert.equal(metrics.shortOverflowX, 0, `${width}: 短分式无需横向滚动`)
   assert.ok(metrics.parts.every(part => part.visible), `${width}: 分子和分母都在公式可见范围以内`)
   assert.ok(metrics.wideScroll > 0 && metrics.firstFits && metrics.lastFits, `${width}: 超宽公式可读到两端`)
   assert.ok(metrics.pageFits, `${width}: 整页不横向溢出`)
  }
 } finally { await fixture.close() }
}))

test('拍题从新题可用到同次判分分别上报耗时，重进不补报', { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 const metrics = []
 const generatedRound = { prompt: '请作答合成变式题', options: [], multiple: false, closed: false, responses: [], responseMode: 'open' }
 const fixture = await openMapFixture(browser, { learningMap: { content: '已有讲解' } }, { generatedRound, practiceMetrics: metrics })
 try {
  const { page } = fixture
  const observe = metric => page.waitForResponse(response => {
   const request = response.request()
   return request.url().endsWith('/api/product-analytics/events') && request.postData()?.includes(metric)
  })
  const generation = observe('practice_question_ready')
  await page.click('.phase-steps > button:nth-child(3)')
  await page.waitForSelector('.question-card')
  await generation
  const grading = observe('practice_feedback_ready')
  await page.type('.question-card [aria-label="题卡答案"]', '(x-3)^2')
  await page.click('.question-card > button.primary')
  await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('回答正确'))
  await grading
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector('.question-card')
  assert.deepEqual(metrics.map(event => [event.module, event.action, event.details.metric]), [
   ['wrong_book', 'render_timing', 'practice_question_ready'],
   ['wrong_book', 'render_timing', 'practice_feedback_ready'],
  ])
  assert.ok(metrics.every(event => Object.keys(event.details).sort().join(',') === 'elapsedMs,entry,metric' && event.details.elapsedMs > 0))
 } finally { await fixture.close() }
}))

test('拍题复合作答和判分反馈留在原题卡，提交刷新不改原编码收据', { skip: !base || !chrome, timeout: 45000 }, () => mapBrowser(async browser => {
 const pastAnswer = '{"answers":[{"id":"second","value":"is"},{"id":"first","value":"are"}],"reason":"Parents is plural."}'
 const judgmentAnswer = '{"answers":[{"id":"answer","value":"错误"}],"reason":"I takes am."}'
 const submitted = '{"answers":[{"id":"new-first","value":"7"},{"id":"new-second","value":"8"}],"reason":"25 < 30 < 36"}'
 const past = { id: 'past-blanks', prompt: '旧题两空', responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'first', label: '第一句' }, { id: 'second', label: '第二句' }], requireReason: true, options: [], closed: true, responses: [{ answer: pastAnswer, requestId: 'past-submission', verdict: 'correct', feedback: '旧两空反馈。' }] }
 const judgment = { id: 'past-judgment', prompt: '旧判断题', responseMode: 'judgment', questionType: 'true_false', requireReason: true, options: [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }], closed: true, responses: [{ answer: judgmentAnswer, requestId: 'judgment-submission', verdict: 'incorrect', feedback: '旧判断题反馈。' }] }
 const current = { id: 'current-blanks', prompt: '估计 √30 + 2 所在的范围。', responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'new-first', label: '下界' }, { id: 'new-second', label: '上界' }], requireReason: true, options: [], closed: false, responses: [] }
 const messages = [
  { role: 'user', content: pastAnswer, requestId: 'ordinary-json-chat' },
  { role: 'assistant', content: '这是独立追问的回复。' },
  { role: 'user', content: pastAnswer, requestId: 'past-submission', roundId: past.id },
  { role: 'assistant', content: '旧两空反馈。' },
  { role: 'user', content: judgmentAnswer, requestId: 'judgment-submission', roundId: judgment.id },
  { role: 'assistant', content: '旧判断题反馈。' },
 ]
 const finalFeedback = String.raw`25 < 30 < 36，所以 7 < $\sqrt{30}$ + 2 < 8。`
 const finalReply = finalFeedback + '\n\n' + '也可以回顾同类题。'
 const fixture = await openMapFixture(browser, { phase: 'practice', messages, dialoguePractice: { status: 'active', rounds: [past, judgment, current] } }, { actorId: 41, expectedAnswer: submitted, bindAnswerRound: true, answerFeedback: finalFeedback, answerReply: finalReply })
 async function visibleAnswers(page, submitted) {
  const cards = await page.$$eval('.question-card', nodes => nodes.map(card => {
   const feedback = card.querySelector('.practice-feedback')
   const visibleFeedback = feedback?.cloneNode(true)
   visibleFeedback?.querySelectorAll('.katex-mathml').forEach(mathml => mathml.remove())
   const formulaBounds = feedback?.querySelector('.katex-html')?.getBoundingClientRect()
   return {
    values: [...card.querySelectorAll('input[aria-label^="题卡第"]')].map(input => input.value),
    reason: card.querySelector('textarea[aria-label="题卡理由"]')?.value,
    feedback: visibleFeedback?.textContent,
    feedbackAfterControls: !!(card.querySelector('.coach-card-answer')?.compareDocumentPosition(feedback || card) & Node.DOCUMENT_POSITION_FOLLOWING),
    readableSquareRoot: feedback?.querySelector('.katex msqrt')?.textContent === '30' && formulaBounds?.width > 0 && formulaBounds?.height > 0,
   }
  }))
  assert.deepEqual(cards[0].values, ['are', 'is'])
  assert.equal(cards[0].reason, 'Parents is plural.')
  assert.match(cards[0].feedback || '', /回答正确.*旧两空反馈。/s)
  assert.equal(cards[0].feedbackAfterControls, true)
  assert.equal(cards[1].reason, 'I takes am.')
  assert.match(cards[1].feedback || '', /回答有误.*旧判断题反馈。/s)
  if (submitted) {
   assert.deepEqual(cards[2].values, ['7', '8'])
   assert.equal(cards[2].reason, '25 < 30 < 36')
   assert.match(cards[2].feedback || '', /回答正确.*7 < .* \+ 2 < 8。.*也可以回顾同类题。/s)
   assert.doesNotMatch(cards[2].feedback, /\\sqrt/)
   assert.equal(cards[2].readableSquareRoot, true)
   assert.equal(cards[2].feedbackAfterControls, true)
  } else assert.equal(cards[2].feedback, undefined)
  assert.deepEqual(await page.$$eval('.message.user > .rich-copy', nodes => nodes.map(node => node.innerText.trim())), [pastAnswer], '未绑收据的独立对话仍能查阅')
  assert.deepEqual(await page.$$eval('.message.assistant > .rich-copy', nodes => nodes.map(node => node.innerText.trim())), ['这是独立追问的回复。'], '题卡反馈不会在普通消息中重复')
  assert.equal(await page.$('.message.user .inline-read-aloud'), null, '用户消息保持既有无英文朗读按钮行为')
 }
 try {
  await visibleAnswers(fixture.page, false)
  const active = '.question-card:last-of-type'
  await fixture.page.type(`${active} input[aria-label="题卡第1空"]`, '7'); await fixture.page.type(`${active} input[aria-label="题卡第2空"]`, '8'); await fixture.page.type(`${active} textarea[aria-label="题卡理由"]`, '25 < 30 < 36')
  const chatDraft = '题卡提交后仍待发送的追问'
  await fixture.page.type('[aria-label="给教练的消息"]', chatDraft)
  const chooser = fixture.page.waitForFileChooser()
  await fixture.page.click('[aria-label="上传解题图片"]')
  await (await chooser).accept([fileURLToPath(new URL('../../docs/acceptance/photo-two-entry/images/B-02.png', import.meta.url))])
  await fixture.page.waitForSelector('.coaching-image-draft img')
  await fixture.page.click(`${active} > button.primary`); await fixture.page.waitForSelector('.stage-next:not(:disabled)')
  assert.equal(fixture.actionRequests.length, 1); assert.equal(fixture.actionRequests[0].body.action, 'dialogue_answer'); assert.equal(fixture.actionRequests[0].body.questionId, current.id); assert.equal(fixture.actionRequests[0].body.message, submitted)
  assert.equal(await fixture.page.$eval('[aria-label="给教练的消息"]', node => node.value), chatDraft, '题卡提交不清空未发送的聊天草稿')
  assert.ok(await fixture.page.$('.coaching-image-draft img'), '题卡提交不清空未发送的解题图片')
  const saved = structuredClone(fixture.snapshot())
  assert.equal(saved.messages.at(-2).content, submitted); assert.equal(saved.dialoguePractice.rounds.at(-1).responses[0].answer, submitted)
  await visibleAnswers(fixture.page, true)
  await fixture.page.reload({ waitUntil: 'domcontentloaded' }); await fixture.page.waitForSelector('.workspace')
  await visibleAnswers(fixture.page, true)
  assert.deepEqual(fixture.snapshot(), saved); assert.equal(fixture.actionRequests.length, 1)
  const { sessionId, ...history } = saved
  const historical = await openMapFixture(browser, { ...history, historicalVersion: true }, { actorId: 41 })
  try { await visibleAnswers(historical.page, true); assert.equal(await historical.page.$eval('.stage-next', button => button.disabled), true); assert.equal(historical.actionRequests.length, 0) }
  finally { await historical.close() }
 } finally { await fixture.close() }
}))

test('#1471 拍题待判作答在重试、完成和重进后仍可读，普通 JSON 原样保留', { skip: !base || !chrome, timeout: 45000 }, () => mapBrowser(async browser => {
 const answer = '{"answers":[{"id":"answer","value":"100m+10n+p"}]}'
 const round = {
  id: 'place-value', prompt: '用百位 m、十位 n、个位 p 表示三位数。',
  responseMode: 'open', questionType: 'fill_blank', blanks: [{ id: 'answer' }], options: [], closed: false, responses: [],
 }
 const feedback = '这次暂时无法可靠判定，已保留你的作答。'
 const history = [
  { role: 'user', content: answer, requestId: 'ordinary-json-chat' },
  { role: 'assistant', content: '这是普通对话的回复。' },
  { role: 'user', content: answer, requestId: 'first-answer', roundId: round.id },
  { role: 'assistant', content: feedback },
 ]
 const fixture = await openMapFixture(browser, {
  phase: 'practice', desktopPhotoSolve: true, canComplete: false, messages: history,
  dialoguePractice: { status: 'active', rounds: [round], draftAnswer: answer },
 }, { actorId: 41, expectedAnswer: answer, bindAnswerRound: true })
 const { page } = fixture
 async function assertAnswerHistory() {
  assert.deepEqual(await page.$$eval('.message.user > .rich-copy', nodes => nodes.map(node => node.innerText.trim())),
   [answer, '第1空：100m+10n+p'])
  assert.match(await page.$eval('.conversation', node => node.innerText), /这次暂时无法可靠判定，已保留你的作答/)
 }
 try {
  assert.equal(await page.$eval('.stage-next', button => button.disabled), true)
  await assertAnswerHistory()
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('.question-card')
  await assertAnswerHistory()
  assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', input => input.value), '100m+10n+p')
  await page.click('.question-card > button.primary'); await page.waitForSelector('.stage-next:not(:disabled)')
  assert.match(await page.$eval('.practice-feedback', node => node.innerText), /回答正确/)
  await assertAnswerHistory()
  const savedRoute = page.url()
  await page.click('.stage-next')
  await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  const expectedHistory = structuredClone(fixture.snapshot())
  assert.ok(expectedHistory.completion?.completedAt)
  await page.goto(savedRoute); await page.waitForSelector('.coaching-completed')
  await assertAnswerHistory()
  assert.match(await page.$eval('.practice-feedback', node => node.innerText), /回答正确/)
  assert.deepEqual(fixture.snapshot(), expectedHistory)
  assert.deepEqual(fixture.actionRequests.map(({ body }) => body.action), ['dialogue_answer', 'complete'])
  assert.equal(fixture.actionRequests[0].body.message, answer)
  assert.notEqual(fixture.actionRequests[0].body.requestId, 'first-answer')
  assert.equal(expectedHistory.messages[2].content, answer)
  assert.equal(expectedHistory.dialoguePractice.rounds[0].responses.length, 1)
 } finally { await fixture.close() }
}))

test('桌面拍题完成响应丢失时先留页，重读回执后恢复本次解题并可返回原批次', { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 const returnTo = '/student/photo-study?batch=synthetic-batch&candidate=synthetic-question'
 const fixture = await openMapFixture(browser, { phase: 'practice', canComplete: true }, { actorId: 41, returnTo, completionResponseLost: true })
 const { page } = fixture
 try {
  await page.click('.stage-next:not(:disabled)')
  await page.waitForFunction(() => document.querySelector('.learning-panel > .error')?.textContent.includes('合成完成响应丢失'))
  assert.equal(new URL(page.url()).pathname, '/student/photo-study/sessions/' + fixture.sid)
  assert.equal(await page.$('.coaching-completed'), null)
  assert.ok(fixture.snapshot().completion?.completedAt)
  await page.reload()
  await page.waitForSelector('.coaching-completed', { visible: true })
  assert.equal(await page.$eval('.coaching-completed', node => node.textContent.trim()), '本题已完成')
  assert.equal(await page.$eval('.original-review-title', node => node.textContent.trim()), '本次解题')
  assert.equal(fixture.actionRequests[0].body.viewPhase, 'guide')
  const back = await page.waitForSelector('.stage-next:not(:disabled)')
  assert.equal(await back.evaluate(button => button.textContent.trim()), '返回本次上传')
  await back.click()
  await page.waitForFunction(target => location.pathname + location.search === target, {}, returnTo)
  assert.deepEqual(fixture.actionRequests.map(({ body }) => body.action), ['complete'])
  assert.deepEqual(fixture.requests, [], '完成回读即使没有学习地图，也无需等待模型重新生成')
 } finally { await fixture.close() }
}))

for (const [width, theme] of [[1440, 'garden'], [1440, 'smart-blue']]) for (const control of ['discard', 'complete', 'optimize']) test(`拍题新增控件使用正式按钮且不隐式提交 ${control} ${width} ${theme}`, { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 const options = { viewport: { width, height: 900 }, theme, actorId: 41 }
 if (control === 'discard') options.setupPage = async (page, sid) => page.evaluateOnNewDocument(sid => {
  const scope = 'missing-image-button-scope'
  sessionStorage.setItem('question-learning-intent-owner', JSON.stringify({ scope, actor: '41:student' }))
  sessionStorage.setItem(`photo-coach-draft:${sid}:pending`, JSON.stringify({ path: '/image', stream: false, multipart: true, owner: scope, imageKey: scope + ':missing-file', body: { requestId: 'missing-file-request', version: '1', message: '保留文字', file: { name: 'prepared.png', type: 'image/png', size: 6, lastModified: 1 } } }))
 }, sid)
 const fixture = await openMapFixture(browser, { phase: 'practice', canComplete: false }, options)
 const { page } = fixture
 async function assertButton(selector, targetPage = page) {
  const button = await targetPage.waitForSelector(selector)
  await button.evaluate(node => node.scrollIntoView({ block: 'center' }))
  await targetPage.keyboard.press('Tab'); await button.focus()
  const state = await button.evaluate(node => {
   const bounds = node.getBoundingClientRect(), style = getComputedStyle(node)
   const colorProbe = document.createElement('i'); colorProbe.style.color = 'var(--color-focus-ring)'; node.parentElement.append(colorProbe)
   const focusColor = getComputedStyle(colorProbe).color; colorProbe.remove()
   return { component: node.classList.contains('el-button'), type: node.type, width: bounds.width, height: bounds.height, focus: style.outlineStyle, focusWidth: parseFloat(style.outlineWidth), focusColor: style.outlineColor, expectedFocus: focusColor, theme: node.closest('[data-student-style]')?.getAttribute('data-student-style'), overflow: document.documentElement.scrollWidth > innerWidth }
  })
  assert.equal(state.component, true, '新增控件消费真实 Element Plus 按钮')
  assert.equal(state.type, 'button'); assert.ok(state.width >= 44 && state.height >= 44, JSON.stringify(state))
  assert.notEqual(state.focus, 'none'); assert.ok(state.focusWidth >= 2); assert.equal(state.focusColor, state.expectedFocus)
  assert.equal(state.theme, theme); assert.equal(state.overflow, false)
 }
 try {
  if (control === 'discard') {
   const selector = '[data-testid="discard-unrestorable-image"]'
   await page.waitForSelector(selector); await assertButton(selector)
   fixture.snapshot().historicalVersion = true
   await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector(selector + ':disabled')
   assert.equal(fixture.actionRequests.length, 0)
   fixture.snapshot().historicalVersion = false
   await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector(selector + ':not(:disabled)')
   await page.type('[aria-label="给教练的消息"]', '请不要隐式发送')
   await page.click(selector); await page.waitForFunction(() => !document.querySelector('[data-testid="discard-unrestorable-image"]'))
   assert.equal(await page.$eval('[aria-label="给教练的消息"]', node => node.value), '请不要隐式发送')
   assert.equal(fixture.actionRequests.length, 0)
  } else if (control === 'complete') {
   assert.equal(await page.$eval('.stage-next', node => node.disabled), true)
   fixture.snapshot().canComplete = true
   await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('.stage-next:not(:disabled)')
   await assertButton('.stage-next')
   await page.type('[aria-label="给教练的消息"]', '请不要隐式发送')
   await page.evaluate(() => { window.fixtureFormSubmits = 0; document.querySelector('.composer').addEventListener('submit', () => window.fixtureFormSubmits++) })
   await page.click('.stage-next'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
   assert.equal(await page.evaluate(() => window.fixtureFormSubmits), 0)
   assert.deepEqual(fixture.actionRequests.map(request => request.body.action), ['complete'])
   const returned = await openMapFixture(browser, { phase: 'practice', canComplete: true, completion: { completedAt: '2026-10-14T00:00:00.000Z' } }, options)
   try { assert.equal(await returned.page.$eval('.stage-next', node => node.textContent.trim()), '返回错题本'); await assertButton('.stage-next', returned.page); await returned.page.click('.stage-next'); await returned.page.waitForFunction(() => location.pathname === '/student/wrong-book'); assert.equal(returned.actionRequests.length, 0) }
   finally { await returned.close() }
  } else {
   await page.type('[aria-label="给教练的消息"]', '请不要隐式发送')
   await page.evaluate(() => { const input = document.querySelector('input[type=file]'), files = new DataTransfer(); files.items.add(new File(['invalid-image'], 'invalid.png', { type: 'image/png' })); input.files = files.files; input.dispatchEvent(new Event('change', { bubbles: true })) })
   const selector = '.coaching-image-draft p > button:last-of-type'
   await page.waitForFunction(selector => document.querySelector(selector)?.textContent.trim() === '重试优化', {}, selector)
   await assertButton(selector)
   await page.evaluate(() => { window.fixtureFormSubmits = 0; document.querySelector('.composer').addEventListener('submit', () => window.fixtureFormSubmits++) })
   await page.click(selector); await fixture.settled()
   assert.equal(await page.evaluate(() => window.fixtureFormSubmits), 0)
   assert.equal(await page.$eval('[aria-label="给教练的消息"]', node => node.value), '请不要隐式发送')
   assert.equal(fixture.actionRequests.length, 0)
  }
 } finally { await fixture.close() }
}))

test('核对后的 guide 自动生成一次学习地图，delta 在地图内展示，恢复缓存不再请求', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser)
 try {
  const { page } = fixture, stream = await fixture.stream()
  assert.deepEqual(fixture.requests, ['POST'])
  assert.match(await page.$eval('.learning-map', node => node.innerText), /正在生成学习地图/)
  stream.send('delta', { content: '先去括号外的系数，' })
  await page.waitForFunction(() => document.querySelector('.learning-map .map-stream')?.textContent.includes('先去括号'))
  assert.equal(await page.$$eval('.conversation > article:not(.learning-map)', nodes => nodes.length), 0, '地图流不产生第二条重复消息')
  stream.done({ ...fixture.snapshot(), version: 2, learningMap: { content: '先除以 2，得到 $x+3=7$，再减 3，得到 $x=4$。' } })
  await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('再减 3') && !document.querySelector('.map-stream'))
  assert.deepEqual(fixture.requests, ['POST']); assert.equal(await page.$('.learning-map > button'), null, 'completed map has no generation retry button')
  assert.equal(await page.$eval('.composer .step-entry', node => node.textContent.trim()), '一步一步解题', 'saved map keeps the on-demand step reading entrance')
  assert.equal(await page.$('.learning-map .step-entry'), null, '地图正文不保留重复入口')
  for (const width of [1024, 1440]) {
    await page.setViewport({ width, height: 900 })
    assert.equal(await page.evaluate(() => {
      const button = document.querySelector('.composer .step-entry').getBoundingClientRect()
      const input = document.querySelector('.composer textarea').getBoundingClientRect()
      return button.bottom <= input.top && button.top >= 0 && input.bottom <= innerHeight
        && document.documentElement.scrollWidth <= innerWidth
    }), true, '拍题会话的分步入口在输入框上方，双端不遮挡或溢出')
  }
  await page.reload(); await page.waitForSelector('.learning-map .katex'); await fixture.settled()
  assert.deepEqual(fixture.requests, ['POST'], '缓存恢复不 POST')
 } finally { await fixture.close() }
}))


const originalRotationDiagram = [
 'A=point(2,1)', 'B=point(4,1)', 'C=point(2,3)', 'O=point(0,0)',
 'AB=line(A,B)', 'BC=line(B,C)', 'CA=line(C,A)',
]
const rotationDiagram = [
 ...originalRotationDiagram,
 'D=point(-1,2,label="A′")', 'E=point(-1,4,label="B′")', 'F=point(-3,2,label="C′")',
 'DE=line(D,E)', 'EF=line(E,F)', 'FD=line(F,D)',
]
const geometryBlock = lines => ['```geometry', ...lines, '```'].join('\n')

const foldedCases = [
 {
  name: '英语十空', question: 'Last week I … (have) a holiday. We had fun … (play). Then it … (be) sunny. We … (visit) a park, … (buy) food, and … (eat) out. We went … (shop). We … (be) tired, but … (feel) happy. I … (enjoy) the trip.',
  steps: [
   { title: 'Last week 提示叙述动作发生在过去', content: '回顾上周时，谓语通常使用一般过去时。' },
   ...[
    ['have 的过去式是不规则变化', 'had'],
    ['have fun 后接动词的 -ing 形式', 'playing'],
    ['主语 it 用单数的 be 动词过去式', 'was'],
    ['visit 的过去式加 -ed', 'visited'],
    ['buy 的不规则过去式', 'bought'],
    ['eat 与 buy 并列，也用过去式', 'ate'],
    ['went 已表过去，购物用 go shopping 搭配', 'shopping'],
    ['主语 we 用复数的 be 动词过去式', 'were'],
    ['feel 表示过去的状态', 'felt'],
    ['enjoy 是规则动词，过去式加 -ed', 'enjoyed'],
   ].map(([reason, answer], index) => ({ title: '第 ' + (index + 1) + ' 空：' + reason, content: '这一空填写 **' + answer + '**。' })),
  ],
  title: '第 2 空：have fun 后接动词的 -ing 形式', detail: 'playing',
 },
 {
  name: '根式单选', question: '估算 $\\sqrt{12}-1$ 在哪两个相邻整数之间？',
  options: ['1 到 2', '2 到 3', '3 到 4', '4 到 5'],
  steps: [
   { title: '第 1 步', content: '用 3² 和 4² 夹住 12。于是 $3<\\sqrt{12}<4$。' },
   { title: '将 $\\sqrt{12}$ 的上下界同时减 1', content: '得到 $2<\\sqrt{12}-1<3$。选 B。' },
  ],
  title: '用 3² 和 4² 夹住 12', detail: '于是', formula: true,
 },
 {
  name: '因数多选', question: '哪些数是 18 的因数？',
  options: ['2', '4', '6', '12'],
  steps: [
   { title: '用 18 除以每个选项，余数为 0 才是因数', content: '逐一检查除法的余数。' },
   { title: '直接检验 2、4、6、12 是否整除 18', content: '18 ÷ 2 = 9，18 ÷ 6 = 3；除以 4 和 12 都有余数。选 A、C。' },
  ],
  title: '直接检验 2、4、6、12 是否整除 18', detail: '选 A、C',
 },
 {
  name: '简单方程', question: '解方程 $x+3=8$，并写出过程。',
  steps: [
   { title: '等式两边同时减 3，消去左边的 +3', content: '$x+3-3=8-3$。' },
   { title: '把右边的减法算完，求出 x', content: '计算右边得到 $x=5$。' },
   { title: '把 x 的值代回原式，检查等式成立', content: '代回得到 $5+3=8$。' },
  ],
  title: '把右边的减法算完，求出 x', detail: '计算右边', formula: true,
 },
 {
  name: '两问应用', question: '长方形长比宽多 3 厘米，周长 26 厘米。（1）求长和宽。（2）求面积。',
  steps: [
   { title: '第（1）问：周长除以 2，得到长与宽的和', content: '$26\\div 2=13$ 厘米。' },
   { title: '第（1）问：用长和宽相差 3，列式求边长', content: '长 8 厘米，宽 5 厘米。' },
   { title: '第（2）问：用第一问得到的长与宽相乘', content: '面积是 40 平方厘米。' },
  ],
  title: '第（2）问：用第一问得到的长与宽相乘', detail: '40 平方厘米',
 },
 {
  name: '带图旋转', question: '如图，△ABC 绕原点 O 逆时针旋转 90°。求旋转后的顶点坐标。\n\n' + geometryBlock(originalRotationDiagram),
  steps: [
   { title: '以 O 为中心，逆时针 90° 让向右转成向上', content: '先用一个顶点检验旋转方向。' },
   { title: '横纵坐标交换，原纵坐标变为相反数', content: '变换规则是 $(x,y)\\to(-y,x)$。' },
   { title: '三个顶点各自代入规则，再连接对应点', content: 'B 的对应点是 B′(−1, 4)。\n\n' + geometryBlock(rotationDiagram) },
  ],
  title: '三个顶点各自代入规则，再连接对应点', detail: 'B′(−1, 4)', diagram: true,
 },
]

test('桌面拍题按关键思路折叠，六类题型都沿原阶段继续', { skip: !base || !chrome, timeout: 100000 }, context => mapBrowser(async browser => {
 const headers = '.map-reading .step-toggle'
 const openPanel = '.map-reading .step-panel:not([style*="display: none"])'
 for (const sample of foldedCases) await context.test(sample.name, async () => {
  const steps = sample.steps
  const content = '完整讲解\n\n' + steps.map(step => step.content).join('\n\n')
  const fixture = await openMapFixture(browser, {
   question: { title: sample.question, hasSourceImage: false, options: sample.options?.map((content, index) => ({ label: String.fromCharCode(65 + index), content })) },
   learningMap: { content, steps },
  }, { returnTo: '/student/photo-study?batch=synthetic-batch&candidate=synthetic-question', actorId: 41,
   generatedRound: { prompt: '请作答合成变式题', options: [], multiple: false, closed: false, responses: [], responseMode: 'open' },
  })
  const { page } = fixture
  const expansion = () => page.$$eval(headers, buttons => buttons.map(button => button.getAttribute('aria-expanded') === 'true'))
  const allClosed = steps.map(() => false)
  const assertOpened = async index => assert.deepEqual(await expansion(), steps.map((_, i) => i === index))
  try {
   await page.click('.composer .step-entry')
   await page.waitForSelector(headers, { visible: true })
   assert.deepEqual(await expansion(), allClosed, '先显示全部标题供学生扫读')
   assert.equal(await page.$('.map-reading [aria-label="解题步骤"]'), null, '折叠内容区没有单独的步骤栏')
   assert.equal(await page.$('.map-reading .step-number'), null)
   assert.equal(await page.$(openPanel), null, '正文在展开前不可见')
   const labels = await page.$$eval(headers, buttons => buttons.map(button => button.querySelector('.step-title').textContent.trim()))
   const target = labels.indexOf(sample.title)
   assert.ok(target >= 0, '收起时就能找到本题的关键思路')
   assert.ok((await page.$$eval(headers, buttons => buttons.map(button => button.getBoundingClientRect().height))).every(height => height >= 44))
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
   await (await page.$$(headers))[target].click()
   await assertOpened(target)
   assert.ok((await page.$eval(openPanel, panel => panel.innerText)).includes(sample.detail))
   if (sample.formula) assert.ok(await page.$(openPanel + ' .katex'))
   if (sample.diagram) {
    for (const selector of ['.workspace aside .geometry-diagram img', openPanel + ' .geometry-diagram img']) {
     await page.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0, {}, selector)
    }
   }
   await page.reload({ waitUntil: 'domcontentloaded' })
   await page.waitForSelector(headers)
   await assertOpened(target)
   const nextIndex = target === steps.length - 1 ? 0 : steps.length - 1
   await (await page.$$(headers))[nextIndex].click()
   await assertOpened(nextIndex)
   await page.keyboard.press('Enter')
   assert.deepEqual(await expansion(), allClosed, '复点同一行可收起')
   await page.reload({ waitUntil: 'domcontentloaded' })
   await page.waitForSelector(headers)
   assert.deepEqual(await expansion(), allClosed, '刷新保持收起且可回看')
   await page.click('.map-reading .step-return')
   assert.match(await page.$eval('.map-reading', panel => panel.innerText), /完整讲解/)
   assert.deepEqual(fixture.actionRequests, [], '讲解阅读不会发送阶段推进命令')
   assert.deepEqual(fixture.requests, [], '已保存的步骤可直接复用')
   const next = await page.waitForSelector('.stage-next:not(:disabled)')
   assert.match(await next.evaluate(button => button.innerText), /继续下一步/)
   await next.click()
   await page.waitForFunction(() => document.querySelector('.phase-steps button[aria-current="step"]')?.textContent.includes('费曼'))
   await page.click('.stage-next:not(:disabled)')
   await page.waitForFunction(() => document.querySelector('.phase-steps button[aria-current="step"]')?.textContent.includes('变式练习'))
   assert.deepEqual(fixture.actionRequests.map(({ body }) => [body.action, body.viewPhase]), [['navigate', 'explain'], ['navigate', 'practice']])
  } finally { await fixture.close() }
 })
}))

const savedPhotoDiagram = {
 type:'geometry',
 points:[{id:'A',label:'A',x:20,y:20,labelPosition:'nw'},{id:'B',label:'B',x:80,y:20,labelPosition:'ne'},{id:'C',label:'C',x:80,y:70,labelPosition:'se'},{id:'D',label:'D',x:20,y:70,labelPosition:'sw'},{id:'M',label:'M',x:50,y:20,labelPosition:'n'}],
 segments:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'D'},{from:'D',to:'A'},{from:'M',to:'C',style:'dashed'}],
 parallelGroups:[[{from:'A',to:'B'},{from:'C',to:'D'}]],equalGroups:[[{from:'A',to:'M'},{from:'M',to:'B'}]],midpoints:[{point:'M',on:{from:'A',to:'B'}}],
}
async function assertSavedPhotoDiagram(page, questionTitle) {
 await page.waitForSelector('.learning-map .geometry-diagram svg')
 await page.waitForFunction(()=>{const image=document.querySelector('.workspace > aside .preview img');return image?.complete&&image.naturalWidth===1600&&image.naturalHeight===2200})
 const rendered=await page.$eval('.learning-map .geometry-diagram',figure=>({labels:[...figure.querySelectorAll('svg text')].map(node=>node.textContent),points:[...figure.querySelectorAll('svg circle')].map(node=>[node.getAttribute('cx'),node.getAttribute('cy')]),segments:[...figure.querySelectorAll('svg line')].map(node=>({from:[node.getAttribute('x1'),node.getAttribute('y1')],to:[node.getAttribute('x2'),node.getAttribute('y2')],dashed:node.classList.contains('dashed')})),relations:[...figure.querySelectorAll('li')].map(node=>node.textContent),width:figure.getBoundingClientRect().width,svgWidth:figure.querySelector('svg').getBoundingClientRect().width,overflow:document.documentElement.scrollWidth>innerWidth+1}))
 assert.deepEqual(rendered.labels,['A','B','C','D','M']); assert.deepEqual(rendered.points,[['20','20'],['80','20'],['80','70'],['20','70'],['50','20']])
 assert.deepEqual(rendered.segments,[{from:['20','20'],to:['80','20'],dashed:false},{from:['80','20'],to:['80','70'],dashed:false},{from:['80','70'],to:['20','70'],dashed:false},{from:['20','70'],to:['20','20'],dashed:false},{from:['50','20'],to:['80','70'],dashed:true}])
 assert.deepEqual(rendered.relations,['AB ∥ CD','AM = MB','M 是 AB 的中点']); assert.ok(rendered.svgWidth>0&&rendered.svgWidth<=rendered.width); assert.equal(rendered.overflow,false)
 assert.deepEqual(await page.$$eval('[aria-label="错题学习目录"] > button',buttons=>buttons.map(button=>button.textContent.replace(/\s/g,''))),['1学习地图','2费曼（可选）','3变式练习'])
 if(!await page.$eval('.workspace > aside details',details=>details.open))await page.click('.workspace > aside summary')
 await page.waitForSelector('.workspace > aside .rich-copy',{visible:true})
 assert.equal(await page.$eval('.workspace > aside .rich-copy',node=>node.innerText.trim()),questionTitle,'restored and completed SSE maps preserve the rendered original question')
 await page.waitForSelector('.learning-panel textarea[aria-label="给教练的消息"]',{visible:true})
 await page.$eval('.learning-panel textarea[aria-label="给教练的消息"]',button=>button.scrollIntoView({block:'center',inline:'nearest'}))
 await page.waitForFunction(()=>{const button=document.querySelector('.learning-panel textarea[aria-label="给教练的消息"]'),rect=button?.getBoundingClientRect();return rect&&rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth&&button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))})
 const voice=await page.$eval('.learning-panel textarea[aria-label="给教练的消息"]',button=>{const rect=button.getBoundingClientRect(),style=getComputedStyle(button);return{width:rect.width,height:rect.height,visible:button.getClientRects().length>0&&style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0}})
 assert.ok(voice.visible&&voice.width>=44&&voice.height>=44,'the original voice entrance remains visible within the viewport and unobscured beside the saved diagram')
}
for (const [saved,width] of [[true,1440],[false,1440]]) test(`拍题独立学习保存的几何图关系完整，${saved?'直接恢复':'SSE完成后重载'} ${width}`,{skip:!base||!chrome,timeout:25000},()=>mapBrowser(async browser=>{
 const content='长方形长 $6$ 厘米、宽 $4$ 厘米，周长 $20$ 厘米。M 是 AB 的中点，连接辅助线 MC。'
 const questionTitle='如图，长方形 ABCD 中，M 是 AB 的中点。'
 const sourceImage=await readFile(new URL('../../docs/acceptance/photo-two-entry/images/B-02.png',import.meta.url))
 const fixture=await openMapFixture(browser,{question:{title:questionTitle,hasSourceImage:true},...(saved?{learningMap:{content,diagram:savedPhotoDiagram}}:{})},{viewport:{width,height:width===390?844:900},sourceImage})
 try{
  const {page}=fixture
  if(!saved){
   const stream=await fixture.stream(); assert.deepEqual(fixture.requests,['POST'])
   stream.send('delta',{content:'先根据长方形的已知边长分析，'})
   await page.waitForFunction(()=>document.querySelector('.map-stream')?.textContent.includes('已知边长'))
   assert.equal(await page.$('.learning-map .geometry-diagram'),null,'unfinished text does not invent a completed geometry diagram')
   stream.done({...fixture.snapshot(),version:2,learningMap:{content,diagram:savedPhotoDiagram}})
   await page.waitForSelector('.map-stream',{hidden:true})
  }
  await assertSavedPhotoDiagram(page,questionTitle); assert.ok(await page.$('.learning-map .katex'))
  assert.equal(await page.$$eval('.conversation > article:not(.learning-map)',nodes=>nodes.length),0,'diagram stays in the learning map without a second duplicate reply')
  assert.deepEqual(fixture.requests,saved?[]:['POST'])
  await page.reload(); await assertSavedPhotoDiagram(page,questionTitle); await fixture.settled()
  assert.deepEqual(fixture.requests,saved?[]:['POST'],'restoring a saved diagram does not ask for another map')
  assert.match(await page.$eval('.learning-map .rich-copy',node=>node.textContent),/M 是 AB 的中点/)
  if(process.env.PHOTO_LAYOUT_SCREENSHOTS){await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS,{recursive:true});await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS,`session-geometry-${width}.png`)})}
 }finally{await fixture.close()}
}))

test('已保存地图、本地未确认请求、待处理练习、历史和非 guide 不自动生成', { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 for (const [changes, options] of [
  [{ learningMap: { content: '已有讲解' } }, {}], [{}, { pending: true }],
  [{ dialoguePending: { action: 'dialogue_answer', message: '6', requestId: 'pending-practice' } }, {}],
  [{ historicalVersion: true }, {}], [{ phase: 'explain' }, {}], [{ phase: 'practice' }, {}], [{ phase: 'review' }, {}], [{ viewPhase: 'practice' }, {}],
 ]) {
  const fixture = await openMapFixture(browser, changes, options)
  try { await fixture.settled(); assert.deepEqual(fixture.requests, [], JSON.stringify({ changes, options })); assert.equal(await fixture.page.$('.map-stream'), null) }
  finally { await fixture.close() }
 }
}))

test('读取失败不发地图请求，首次成功重试读取后才自动生成', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, {}, { loadFailures: 1 })
 try {
  await fixture.page.waitForFunction(() => document.querySelector('.photo-session-coach > [role="status"]')?.textContent.includes('读取暂不可用'))
  assert.deepEqual(fixture.requests, [])
  await fixture.page.click('.photo-session-coach > [role="status"] button')
  const stream = await fixture.stream(); assert.deepEqual(fixture.requests, ['POST'])
  stream.done({ ...fixture.snapshot(), version: 2, learningMap: { content: '读取恢复后的讲解' } })
  await fixture.page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('读取恢复后的讲解'))
 } finally { await fixture.close() }
}))

test('地图失败后保留显式重试，同步进度不循环自动发起', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser)
 try {
  const { page } = fixture, stream = await fixture.stream()
  stream.send('delta', { content: '失败的旧片段' }); stream.send('error', { message: '模型暂不可用' }); stream.response.end()
  await page.waitForFunction(() => document.querySelector('.learning-panel > .error[role="alert"]')?.textContent.includes('模型暂不可用'))
  await page.click('.learning-panel > .error[role="alert"] button'); await fixture.settled()
  assert.deepEqual(fixture.requests, ['POST'], '同步后不自动重试模型')
  assert.match(await page.$eval('.learning-map button', node => node.innerText), /重试讲解/)
  await page.click('.learning-map button')
  const retry = await fixture.stream(1)
  assert.equal(await page.$('.learning-panel > .error[role="alert"]'), null, '重试清除旧错误')
  assert.doesNotMatch(await page.$eval('.learning-map', node => node.innerText), /失败的旧片段/)
  retry.send('delta', { content: '重试后的新讲解' }); await page.waitForSelector('.map-stream')
  retry.done({ ...fixture.snapshot(), version: 2, learningMap: { content: '重试后的新讲解' } })
  await page.waitForFunction(() => !document.querySelector('.map-stream') && document.querySelector('.learning-map')?.textContent.includes('重试后的新讲解'))
  assert.deepEqual(fixture.requests, ['POST', 'POST'])
 } finally { await fixture.close() }
}))

test('主动停止地图、重试和离开页面均不会接受旧流的迟到结果', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser)
 try {
  const { page } = fixture, old = await fixture.stream()
  old.send('delta', { content: '将被停止的片段' }); await page.waitForSelector('.map-stream')
  await page.click('.input-row button:last-child'); await fixture.settled()
  assert.match(await page.$eval('.learning-panel > .error[role="alert"]', node => node.innerText), /讲解已停止/)
  assert.equal(await page.$('.map-stream'), null); assert.deepEqual(fixture.requests, ['POST'])
  await page.click('.learning-map button'); const retry = await fixture.stream(1)
  old.done({ ...fixture.snapshot(), version: 99, learningMap: { content: '迟到的旧地图' } }, false)
  retry.send('delta', { content: '当前讲解的第一步' }); await page.waitForFunction(() => document.querySelector('.map-stream')?.textContent.includes('当前讲解'))
  assert.doesNotMatch(await page.$eval('.conversation', node => node.innerText), /迟到的旧地图|将被停止的片段/)
  await page.click('[aria-label="返回错题本"]'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  retry.done({ ...fixture.snapshot(), version: 3, learningMap: { content: '离开后迟到的地图' } }, false); await fixture.settled()
  assert.equal(await page.$('.photo-session-coach'), null); assert.doesNotMatch(await page.$eval('body', node => node.innerText), /离开后迟到的地图/)
 } finally { await fixture.close() }
}))

test('只隐藏首条准确默认介绍，真实历史与朗读原消息编号保留', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const intro = '这道题的讲解与对话会保存在这里。哪里不懂可以随时问，也可以直接进入变式练习。'
 const fixture = await openMapFixture(browser, { learningMap: { content: '已保存地图' }, messages: [{ role: 'assistant', content: intro }, { role: 'user', content: '为什么要先除以二？' }, { role: 'assistant', content: 'Divide both sides by two.' }, { role: 'assistant', content: intro, requestId: 'real-history' }] })
 try {
  await fixture.page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('Divide both sides'))
  assert.equal(await fixture.page.$$eval('.conversation > .message:not(.learning-map)', nodes => nodes.length), 3)
  assert.equal(await fixture.page.$$eval('.conversation > .message:not(.learning-map)', (nodes, intro) => nodes.filter(node => node.querySelector('.rich-copy')?.textContent.trim() === intro).length, intro), 1, '后续相同文字历史仍显示')
  await fixture.settled(); assert.ok(fixture.readAloudRefs.includes(`photo:${fixture.sid}:message:2`), '朗读保留原 index 2，不能重编号为 1')
 } finally { await fixture.close() }
 for (const marker of [{ requestId: 'original' }, { imageId: 8 }, { roundId: 'original-round' }]) {
  const preserved = await openMapFixture(browser, { learningMap: { content: '已保存地图' }, messages: [{ role: 'assistant', content: intro, ...marker }] })
  try { await preserved.settled(); assert.match(await preserved.page.$eval('.conversation', node => node.innerText), /这道题的讲解与对话会保存在这里/) }
  finally { await preserved.close() }
 }
}))

test('拍题普通聊天只读展示题卡正文，隐藏完整损坏半截协议且保留原朗读编号', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const block = question => '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]'
 const messages = [
  { role: 'assistant', content: '**教学说明保留**\n\nCheck your answer.\n\n' + block({ id: 'chat-single', type: 'single_choice', stem: '选择 $2+2$ 的结果。', options: [{ label: 'A', text: '$4$' }, { label: 'B', text: '$5$' }], answer: 'private-reference', rubric: 'private-rubric' }) },
  { role: 'assistant', content: block({ id: 'chat-multiple', type: 'multiple_choice', stem: '选出偶数（多选）。', options: [{ label: 'A', text: '六' }, { label: 'B', text: '八' }] }) },
  { role: 'assistant', content: block({ id: 'chat-judgment', type: 'true_false', stem: '判断这个说法是否正确。' }) },
  { role: 'assistant', content: block({ id: 'chat-fill', type: 'fill_blank', stem: '填入计算结果。' }) },
  { role: 'assistant', content: block({ id: 'chat-open', type: 'irregular', stem: '将同结果的表达式连线。', answer: 'private-reference', rubric: 'private-rubric' }) },
  { role: 'assistant', content: '损坏题卡前的解释保留。\n[AI_COACH_QUESTION]{not-json}[/AI_COACH_QUESTION]' },
  { role: 'assistant', content: '半截题卡前的解释保留。\n\nRead the question again.\n[AI_COACH_QUESTION]{"id":"unfinished"' },
 ]
 const fixture = await openMapFixture(browser, { phase: 'explain', messages })
 try {
  const { page } = fixture
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('教学说明保留'))
  const text = await page.$eval('.conversation', node => node.innerText)
  assert.doesNotMatch(text, /AI_COACH_QUESTION|private-reference|private-rubric|not-json|unfinished|"options"/)
  for (const visible of ['Check your answer.', 'Read the question again.', '选择', '选出偶数', '六', '八', '判断这个说法', '填入计算结果', '将同结果的表达式连线', '损坏题卡前的解释保留', '半截题卡前的解释保留']) assert.ok(text.includes(visible), visible)
  assert.equal(await page.$eval('.conversation strong', node => node.textContent), '教学说明保留')
  assert.ok(await page.$('.conversation .katex'), '题干与选项仍使用安全数学渲染')
  assert.equal(await page.$('.conversation input, .conversation textarea, .conversation button, .question-card'), null, '聊天题卡仅供阅读，不新增提交目标')
  await fixture.settled()
  assert.ok(fixture.readAloudRefs.includes(`photo:${fixture.sid}:message:0`))
  assert.ok(fixture.readAloudRefs.includes(`photo:${fixture.sid}:message:6`))
  assert.equal(fixture.readAloudRefs.length, 2, '仅查询题卡前含英文正文的两条消息，纯中文和题卡协议不触发朗读')
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('.workspace')
  assert.doesNotMatch(await page.$eval('.conversation', node => node.innerText), /AI_COACH_QUESTION|private-reference|private-rubric|not-json|unfinished/)
  assert.deepEqual(fixture.snapshot().messages, messages, '展示层不重写保存消息')
  assert.equal(fixture.actionRequests.length, 0)
 } finally { await fixture.close() }
}))

test('拍题普通聊天流式题卡隐藏协议前缀，收齐后只读显示题干选项', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, { phase: 'explain' })
 try {
  const { page } = fixture
  await page.type('[aria-label="给教练的消息"]', '请举个例子')
  await page.click('.composer button[type="submit"]')
  const stream = await fixture.stream()
  stream.send('delta', { content: '先检查加法。\n[AI_COACH_QUE' })
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('先检查加法'))
  assert.doesNotMatch(await page.$eval('.conversation', node => node.innerText), /AI_COACH_QUE/)
  const content = '先检查加法。\n[AI_COACH_QUESTION]' + JSON.stringify({ id: 'stream-chat', type: 'single_choice', stem: '选择 $1+1$ 的结果。', options: [{ label: 'A', text: '二' }, { label: 'B', text: '三' }], answer: 'private-reference' }) + '[/AI_COACH_QUESTION]'
  stream.send('delta', { content: content.slice('先检查加法。\n[AI_COACH_QUE'.length) })
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('选择'))
  assert.doesNotMatch(await page.$eval('.conversation', node => node.innerText), /AI_COACH_QUESTION|private-reference|"options"/)
  assert.match(await page.$eval('.conversation', node => node.innerText), /二/)
  assert.equal(await page.$('.question-card'), null)
  stream.done({ ...fixture.snapshot(), version: 2, messages: [{ role: 'assistant', content }] })
  await page.waitForSelector('.composer button[type="submit"]')
  assert.equal(fixture.snapshot().messages[0].content, content)
  assert.doesNotMatch(await page.$eval('.conversation', node => node.innerText), /AI_COACH_QUESTION|private-reference/)
  assert.equal(fixture.actionRequests.length, 1)
  assert.equal(fixture.actionRequests[0].body.action, 'chat')
 } finally { await fixture.close() }
}))

test('登录失效清除持久化会话并取消地图，不接受旧账号流结果', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const options = {}, fixture = await openMapFixture(browser, {}, options)
 try {
  const stream = await fixture.stream()
  stream.send('delta', { content: '旧账号的临时讲解' }); await fixture.page.waitForSelector('.map-stream')
  if (!await fixture.page.$eval('.workspace aside details', node => node.open)) await fixture.page.click('.workspace aside summary')
  await fixture.page.waitForSelector('.workspace aside .original-image > button')
  options.sourceImageStatus = 401
  const rejected = fixture.page.waitForResponse(response => response.url().endsWith(`/sessions/${fixture.sid}/source-image`) && response.status() === 401)
  await fixture.page.click('.workspace aside .original-image > button'); await rejected
  await fixture.page.waitForFunction(() => location.pathname === '/login' && !document.querySelector('.workspace'))
  assert.deepEqual(await fixture.page.evaluate(() => ['xy-token', 'token', 'xy-refresh-token', 'xy-role'].map(key => localStorage.getItem(key))), [null, null, null, null], '401清除持久化登录')
  assert.equal(await fixture.page.evaluate(() => new URLSearchParams(location.search).get('redirect')), `/student/photo-study/sessions/${fixture.sid}`, '恢复登录仍返回原学习路径')
  stream.done({ ...fixture.snapshot(), version: 99, learningMap: { content: '旧账号的已保存讲解' } }, false); await fixture.settled()
  assert.equal(await fixture.page.$('.workspace'), null); assert.doesNotMatch(await fixture.page.$eval('body', node => node.innerText), /旧账号/)
  assert.deepEqual(fixture.requests, ['POST'])
 } finally { await fixture.close() }
}))


for (const scenario of [
 { name: '开放证明题', prompt: '说明为什么两个底角相等。', answer: '作顶角平分线，由边角边得到两个三角形全等，所以两个底角相等。' },
 { name: '三上不规则题对话回退', prompt: '根据原图中的连线关系，说明哪些数量相等。', answer: '我按原图的连线逐项比较，第一组和第三组数量相等。' },
]) test(`拍题${scenario.name}显式提交当前题，聊天不计答题且刷新可安全重试`, { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, { phase: 'practice', canComplete: false, dialoguePractice: { status: 'active', rounds: [{ id: 'open-round', responseMode: 'open', prompt: scenario.prompt, options: [], multiple: false, closed: false, responses: [] }] } }, { expectedAnswer: scenario.answer, answerFailures: 1, actorId: 41 })
 const { page } = fixture
 try {
  await page.waitForSelector('.question-card > button.primary')
  assert.equal(await page.$('.question-card input'), null, '开放题保留自由过程输入，不伪造结构化填空协议')
  assert.equal(await page.$eval('.question-card > button.primary', button => button.disabled), true)
  await page.type('[aria-label="给教练的消息"]', '这一步可以再解释一下吗？'); await page.click('.input-row button[type=submit]')
  await page.waitForFunction(() => document.querySelector('[aria-label="给教练的消息"]')?.value === '')
  assert.equal(fixture.actionRequests[0].body.action, 'dialogue_chat')
  assert.equal(fixture.snapshot().dialoguePractice.rounds[0].responses.length, 0)
  assert.equal(await page.$eval('.stage-next', button => button.disabled), true)
  await page.$eval('.question-card [aria-label="题卡答案"]', input => { input.value = '字'.repeat(4001); input.dispatchEvent(new Event('input', { bubbles: true })) })
  assert.equal(await page.$eval('.question-card > button.primary', button => button.disabled), true, '超长开放作答保留输入但不可提交')
  await page.$eval('.question-card [aria-label="题卡答案"]', (input, answer) => { input.value = answer; input.dispatchEvent(new Event('input', { bubbles: true })) }, scenario.answer)
  await page.reload(); await page.waitForSelector('.question-card > button.primary:not(:disabled)')
  assert.equal(await page.$eval('.question-card [aria-label="题卡答案"]', input => input.value), scenario.answer)
  await page.click('.question-card > button.primary')
  await page.waitForFunction(() => document.querySelector('.learning-panel > .error')?.textContent.includes('合成作答请求尚未确认'))
  assert.equal(await page.$eval('.question-card [aria-label="题卡答案"]', input => input.value), scenario.answer)
  assert.equal(await page.$eval('.stage-next', button => button.disabled), true)
  await page.reload(); await page.waitForSelector('.learning-panel > .error')
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('question-learning-intent-owner')).actor), '41:student', '刷新重试仍是同一合成学生')
  await page.$$eval('.learning-panel > .error button', buttons => buttons.find(button => button.textContent === '重试原请求').click())
  await page.waitForSelector('.stage-next:not(:disabled)')
  const answers = fixture.actionRequests.filter(request => request.body?.action === 'dialogue_answer').map(request => request.body)
  assert.equal(answers.length, 2); assert.equal(answers[0].questionId, 'open-round'); assert.equal(answers[0].message, scenario.answer)
  assert.equal(answers[0].requestId, answers[1].requestId); assert.equal(answers[0].version, answers[1].version)
  assert.equal(fixture.snapshot().dialoguePractice.rounds[0].responses.length, 1)
  await page.reload(); await page.waitForSelector('.stage-next:not(:disabled)')
  assert.match(await page.$eval('.question-card', card => card.textContent), /已作答/)
  assert.match(await page.$eval('.conversation', content => content.textContent), /变式作答正确/)
  await page.click('.stage-next'); await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  assert.ok(fixture.snapshot().completion.completedAt)
 } finally { await fixture.close() }
}))

test('拍题开放题历史版本只读，不允许显式提交或完成', { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, { historicalVersion: true, phase: 'practice', canComplete: true, dialoguePractice: { status: 'active', rounds: [{ id: 'old-open', prompt: '历史开放题', options: [], multiple: false, closed: false, responses: [] }] } })
 try {
  await fixture.page.waitForSelector('.question-card > button.primary')
  assert.equal(await fixture.page.$eval('[aria-label="给教练的消息"]', input => input.readOnly), true)
  assert.equal(await fixture.page.$eval('.question-card [aria-label="题卡答案"]', input => input.disabled), true)
  assert.equal(await fixture.page.$eval('.question-card > button.primary', button => button.disabled), true)
  assert.equal(await fixture.page.$eval('.stage-next', button => button.disabled), true)
  assert.equal(fixture.actionRequests.length, 0)
 } finally { await fixture.close() }
}))

test('拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格', { skip: !base || !chrome, timeout: 30000 }, () => withVoiceReceiver(({ setupVoice, received }) => mapBrowser(async browser => {
 const fixture = await openMapFixture(browser, { phase: 'practice', canComplete: false, dialoguePractice: { status: 'active', rounds: [{ id: 'spoken-open', prompt: '用自己的话说明理由。', options: [], multiple: false, closed: false, responses: [] }] } }, { setupVoice, expectedAnswer: '音频已接收' })
 try {
  const { page } = fixture
  await page.waitForSelector('textarea[aria-label="给教练的消息"]:not([readonly])')
  const button = await page.$eval('textarea[aria-label="给教练的消息"]', element => { const bounds = element.getBoundingClientRect(); return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } })
  await page.mouse.move(button.x, button.y); await page.mouse.down(); await page.waitForSelector('.voice-recording-feedback')
  assert.equal(await page.$eval('.question-card > button.primary', button => button.disabled), true)
  await page.mouse.up(); await page.waitForFunction(() => document.querySelector('[aria-label="给教练的消息"]')?.value === '音频已接收')
  assert.equal(received.length, 1); assert.equal(fixture.actionRequests.length, 0)
  assert.equal(await page.$eval('.question-card > button.primary', button => button.disabled), true, '语音讨论草稿不会自动成为批改答案')
  await page.type('.question-card [aria-label="题卡答案"]', '音频已接收')
  await page.click('.question-card > button.primary'); await page.waitForSelector('.stage-next:not(:disabled)')
  assert.equal(fixture.actionRequests[0].body.action, 'dialogue_answer'); assert.equal(fixture.actionRequests[0].body.questionId, 'spoken-open')
 } finally { await fixture.close() }
}, voiceBrowserArgs)))

for (const theme of ['garden', 'smart-blue']) for (const width of [1440, 1024]) {
 test(`拍题操作区位置统一 ${width} ${theme}`, { skip: !base || !chrome, timeout: 25000 }, () => mapBrowser(async browser => {
  const fixture = await openMapFixture(browser, { phase: 'review', canComplete: false, question: { title: '分解因式：$x^2-6x+9$。', hasSourceImage: true }, messages: [{ role: 'assistant', content: '请完成一道变式，再结束本次辅导。' }], dialoguePractice: { status: 'active', rounds: [{ id: 'variant-1', prompt: '分解因式 $x^2-6x+9$。', questionType: 'fill_blank', options: [], multiple: false, closed: false, responses: [] }] } }, { viewport: { width, height: width < 900 ? 844 : 900 }, theme, sourceImage: await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)) })
  const { page } = fixture, errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
   await page.waitForSelector('.learning-controls > .stage-next')
   assert.equal(await page.$('.reflection-save'), null, '历史 review 恢复到变式，不再强制保存反思')
   assert.equal(await page.$eval('.phase-steps [aria-current="step"]', el => el.textContent.replace(/\s/g, '')), '3变式练习')
   await fixture.settled()
   const placement = await page.evaluate(() => {
    const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } }
    const hit = selector => { const el = document.querySelector(selector), r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }
    return { input: rect('.input-row'), text: rect('textarea'), upload: rect('.desktop-upload'), save: rect('.learning-controls > .stage-next'), send: rect('.input-row button[type=submit]'), uploadHit: hit('.desktop-upload'), saveHit: hit('.learning-controls > .stage-next'), overflow: document.documentElement.scrollWidth > innerWidth }
   })
   assert.ok(placement.save.bottom <= placement.input.top - 4, '完成本题位于输入框上方的阶段操作区')
   assert.ok(Math.abs(placement.save.right - placement.input.right) <= 2, '完成本题与输入框右边缘对齐')
   assert.ok(placement.upload.right <= placement.text.left && placement.text.right <= placement.send.left, '上传、唯一文字/语音输入和发送横排')
   assert.ok(placement.input.height <= 70, '空草稿输入卡保持紧凑高度')
   assert.ok(placement.text.width >= (width < 900 ? 100 : 300), '输入框保留可用的文字空间')
   assert.equal(await page.$('button[aria-label="按住说话"]'), null, '不得重新引入独立语音按钮')
   assert.equal(placement.overflow, false)
   for (const control of [placement.upload, placement.save, placement.text, placement.send]) {
    assert.ok(control.width >= 44 && control.height >= 44, '控件保留完整点击区域')
    assert.ok(control.left >= 0 && control.right <= width + 1 && control.top >= 0 && control.bottom <= (width < 900 ? 844 : 900), '操作位于可见视窗内')
   }
   assert.ok(placement.uploadHit && placement.saveHit, '上传和完成动作未被遮挡')
   assert.equal(await page.$eval('.learning-controls > .stage-next', el => el.disabled), true, '没有正确提交收据时禁止完成')
   const chooser = page.waitForFileChooser()
   await page.click('.desktop-upload')
   await (await chooser).accept([fileURLToPath(new URL('../../docs/acceptance/photo-two-entry/images/B-02.png', import.meta.url))])
   await page.waitForFunction(() => document.querySelector('.composer')?.textContent.includes('已选解题图片'))
   await page.waitForSelector('.input-row button[type=submit]:not(:disabled)')
   await page.click('.input-row button[type=submit]')
   await page.waitForFunction(() => !document.querySelector('.composer')?.textContent.includes('已选解题图片'))
   assert.equal(fixture.actionRequests.length, 1)
   assert.ok(fixture.actionRequests[0].path.endsWith('/image'))
   assert.match(fixture.actionRequests[0].contentType, /multipart\/form-data/)
   const explanation = '我会先核对中间项的符号，再展开验证。'
   await page.type('textarea', explanation)
   await page.click('.input-row button[type=submit]')
   await page.waitForFunction(text => document.querySelector('.conversation')?.textContent.includes(text) && !document.querySelector('textarea')?.value, {}, explanation)
   assert.equal(fixture.actionRequests[1].body.action, 'dialogue_chat')
   assert.equal(await page.$eval('.learning-controls > .stage-next', el => el.disabled), true, '普通讨论不产答对收据')
   await page.reload()
   await page.waitForFunction(text => document.querySelector('.conversation')?.textContent.includes(text), {}, explanation)
   await page.type('[aria-label="题卡答案"]', '(x-3)^2')
   await page.click('.question-card > button.primary')
   await page.waitForSelector('.learning-controls > .stage-next:not(:disabled)')
   assert.equal(fixture.actionRequests[2].body.action, 'dialogue_answer')
   assert.equal(fixture.actionRequests[2].body.questionId, 'variant-1')
   if (process.env.PHOTO_LAYOUT_SCREENSHOTS) {
    await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `photo-actions-${width}-${theme}.png`) })
   }
   await page.click('.learning-controls > .stage-next')
   await page.waitForFunction(() => location.pathname === '/student/wrong-book' && !document.querySelector('.photo-session-coach'))
   assert.equal(fixture.actionRequests.length, 4)
   assert.equal(fixture.actionRequests[3].body.action, 'complete')
   assert.ok(fixture.snapshot().completion.completedAt)
   assert.equal(fixture.snapshot().reflection, undefined)
   await page.goto(`${base}/student/photo-study/sessions/${fixture.sid}`)
   await page.waitForSelector('.coaching-completed')
   assert.match(await page.$eval('.conversation', node => node.textContent), /变式作答正确/)
   assert.equal(await page.$eval('.learning-controls > .stage-next', node => node.textContent.trim()), '返回错题本')
   assert.deepEqual(errors, [])
  } finally { await fixture.close() }
 }))
}
test('拍题单空不再从讨论草稿回退，卡内Enter与提交按钮使用同一门禁', { skip: !base || !chrome, timeout: 30000 }, () => mapBrowser(async browser => {
 const round = { id: 'public-image-blank', prompt: '填写分解结果。', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
 const fixture = await openMapFixture(browser, { phase: 'practice', dialoguePractice: { status: 'active', rounds: [round] } }, { actorId: 41 })
 const { page } = fixture
 try {
  await page.type('[aria-label="给教练的消息"]', '(x-3)^2')
  const chooser = page.waitForFileChooser()
  await page.click('[aria-label="上传解题图片"]')
  await (await chooser).accept([fileURLToPath(new URL('../../docs/acceptance/photo-two-entry/images/B-02.png', import.meta.url))])
  await page.waitForSelector('.coaching-image-draft img')
  await page.waitForSelector('.input-row button[type=submit]:not(:disabled)')
  assert.equal(await page.$eval('.question-card > button.primary', el => el.disabled), true)
  await page.focus('[aria-label="题卡答案"]'); await page.keyboard.press('Enter'); await fixture.settled()
  assert.deepEqual(fixture.actionRequests, [], 'Enter不得将独立图片说明当作无图作答发送')
  assert.ok(await page.$('.coaching-image-draft img'))
  await page.click('.coaching-image-draft button')
  assert.equal(await page.$eval('.question-card > button.primary', el => el.disabled), true, '移除图片也不能把讨论草稿变成作答')
  await page.type('[aria-label="题卡答案"]', '(x-3)^2')
  await page.waitForSelector('.question-card > button.primary:not(:disabled)')
  await page.focus('[aria-label="题卡答案"]'); await page.keyboard.press('Enter')
  await page.waitForSelector('.stage-next:not(:disabled)')
  assert.equal(fixture.actionRequests.length, 1)
  assert.equal(fixture.actionRequests[0].body.action, 'dialogue_answer')
  assert.equal(fixture.actionRequests[0].body.message, '(x-3)^2')
  assert.equal(await page.$eval('[aria-label="给教练的消息"]', el => el.value), '(x-3)^2', '相同文字的讨论草稿仍独立保留')
 } finally { await fixture.close() }
}))
