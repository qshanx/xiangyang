import assert from 'node:assert/strict'
import { test } from 'node:test'

const baseUrl = process.env.PHOTO_STUDY_BROWSER_BASE || process.env.TEST_BASE_URL
const enabled = !!baseUrl && !!process.env.CHROME_EXECUTABLE_PATH
const recognizedTitle = String.raw`分解因式：$x^2-6x+9=(\quad)$`
const correctedTitle = String.raw`分解因式：$x^2-6x+9=(\quad)$，请说明理由。`

test('live camera touch crop lets the student correct the recognized question before opening the existing four-step learning screen', { skip: !enabled, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  let batch, expected, recognitionCount = 0, conversationCount = 0, mapCount = 0, uploadCount = 0, cardPatchCount = 0
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', 'camera-fixture'); localStorage.setItem('xy-role', 'student')
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480)
      ctx.fillStyle = '#111'; ctx.font = '30px sans-serif'; ctx.fillText('12 + 8 = ?', 240, 230)
      const stream = canvas.captureStream(10)
      window.__cameraTracks = stream.getTracks()
      return stream
    } } })
  })
  let coachingSnapshot = { wrongQuestionId: 42, question: { subject: '数学', title: correctedTitle, userAnswer: '', hasSourceImage: true, options: [] }, learningMap: null, messages: [], conversation: { sessionId: 'camera-normal', revision: 1, stage: 'guide', messages: [], drafts: {}, collection: { status: 'idle', through: 0 } } }
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, data }) })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void reply(request, { accessToken: 'camera-fixture', activeRole: 'student', availableRoles: ['student'], permissions: [] })
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 0 }])
    if (path === '/api/student/wrong-questions/42/coaching' && request.method() === 'GET') return void reply(request, coachingSnapshot)
    if (path === '/api/student/wrong-questions/42/coaching/action/stream') {
      mapCount++
      coachingSnapshot = { ...coachingSnapshot, learningMap: { content: '原题解析地图：12 + 8 = 20' }, conversation: { ...coachingSnapshot.conversation, revision: 2, messages: [{ id: 'map-user', role: 'user', stage: 'guide', status: 'complete', content: '学习地图', requestId: 'learning-map-42' }, { id: 'map-answer', role: 'assistant', stage: 'guide', status: 'complete', content: '原题解析地图：12 + 8 = 20', replyTo: 'map-user' }] } }
      return void request.respond({ status: 200, contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify(coachingSnapshot)}\n\n` })
    }
    if (!path.startsWith('/api/student/photo-study/')) return void (path.startsWith('/api/') ? reply(request, []) : request.continue())
    const endpoint = path.replace('/api/student/photo-study', '')
    if (endpoint === '/drafts') return void reply(request, { items: [], nextOffset: null })
    if (endpoint === '/batches' && request.method() === 'POST') {
      batch = { id: 'camera-batch', revision: 1, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }
      return void reply(request, batch)
    }
    if (endpoint === '/batches/camera-batch/pages') {
      uploadCount++
      batch = { ...batch, revision: 2, pages: [{ id: 'camera-page', width: 640, height: 480, order: 1 }] }
      return void reply(request, batch)
    }
    if (endpoint === '/batches/camera-batch' && request.method() === 'GET') return void reply(request, batch)
    if (endpoint === '/batches/camera-batch/candidates') {
      const body = JSON.parse(request.postData())
      // Compare against the actual visible frame, independently of the production helper.
      for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(body.regions[0].rect[key] - expected[key]) <= 2, `${key} matches the live viewfinder`)
      batch = { ...batch, revision: 3, candidates: [{ id: 'camera-question', revision: 1, selected: true, status: 'located', regions: body.regions, card: null, wrongQuestionId: null, error: null }] }
      return void reply(request, batch)
    }
    if (endpoint === '/pages/camera-page/image') return void request.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="white"/></svg>' })
    if (endpoint === '/candidates/camera-question/recognize') {
      recognitionCount++
      const candidate = { ...batch.candidates[0], revision: 2, status: 'ready', card: { title: recognizedTitle, type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }], userAnswer: '' } }
      batch = { ...batch, revision: 4, candidates: [candidate] }
      return void reply(request, candidate)
    }
    if (endpoint === '/batches/camera-batch/candidates/camera-question' && request.method() === 'PATCH') {
      cardPatchCount++
      const body = JSON.parse(request.postData())
      assert.equal(body.patch.card.title, correctedTitle, 'the corrected formula source is saved before learning starts')
      if (cardPatchCount === 2) assert.equal(body.patch.card.options[0].content, String.raw`$\frac{(x-3)^2}{1}$`, 'the corrected option formula is saved without rewriting its source')
      batch = { ...batch, revision: 5, candidates: [{ ...batch.candidates[0], revision: 3, card: body.patch.card }] }
      return void reply(request, batch)
    }
    if (endpoint === '/candidates/camera-question/conversation') {
      conversationCount++
      return void reply(request, { wrongQuestionId: 42 })
    }
    return void request.respond({ status: 404, body: '{}' })
  })
  try {
    await page.goto(`${baseUrl}/student/photo-study?mode=collect`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.camera-crop-frame')
    const client = await page.createCDPSession()
    const drag = async (selector, dx, dy, cancel = false) => {
      const b = await (await page.$(selector)).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] })
      await client.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] })
    }
    const initial = await page.$eval('.camera-crop-frame', e => e.getAttribute('style'))
    await drag('.camera-crop-move', 10, 20, true)
    assert.equal(await page.$eval('.camera-crop-frame', e => e.getAttribute('style')), initial, 'cancel restores the selected frame')
    await drag('.camera-crop-corner.br', -40, -60)
    await drag('.camera-crop-move', 20, 10)
    assert.notEqual(await page.$eval('.camera-crop-frame', e => e.getAttribute('style')), initial)
    assert.equal(uploadCount, 0, 'touch adjustments stay local until shutter')
    expected = await page.evaluate(() => {
      const video = document.querySelector('video').getBoundingClientRect(), frame = document.querySelector('.camera-crop-frame').getBoundingClientRect()
      const scale = Math.max(video.width / 640, video.height / 480)
      return { x: Math.round((frame.left - video.left + (640 * scale - video.width) / 2) / scale), y: Math.round((frame.top - video.top + (480 * scale - video.height) / 2) / scale), width: Math.round(frame.width / scale), height: Math.round(frame.height / scale) }
    })
    await page.evaluate(() => {
      const button = document.querySelector('.shutter'); button.click(); button.click()
    })
    await page.waitForFunction(() => document.querySelector('.batch-review')?.textContent.includes('直接点文字修改') && document.querySelector('.manual-title-preview'))
    assert.equal(uploadCount, 1, 'double shutter uploads only once')
    assert.equal(recognitionCount, 1, 'the cropped question is recognized before it is saved')
    assert.equal(await page.$eval('.batch-review', element => element.textContent.includes('错题本') || element.textContent.includes('学科')), false, 'the confirmation page has no classification controls')
    assert.equal((await page.$$('.manual-title-preview .katex')).length, 1, 'question preview renders its formula')
    assert.equal((await page.$$('.manual-option-preview .katex')).length, 2, 'both option previews render their formulas')
    const title = await page.$eval('.manual-title-preview .katex-html', element => element.textContent)
    assert.doesNotMatch(title, /\$|\^|\\quad/, 'visible formula does not expose LaTeX source')
    assert.ok(await page.$('.manual-title-preview .katex .msupsub'), 'the exponent is typeset')
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 844, isMobile: true, hasTouch: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'formula confirmation fits desktop and mobile')
    }
    await page.click('.manual-title-preview')
    assert.equal(await page.$eval('.manual-title-editor', element => element.value), recognizedTitle, 'clicking the formula edits its original source')
    await page.$eval('.manual-title-editor', (element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); element.dispatchEvent(new FocusEvent('blur', { bubbles: true })) }, correctedTitle)
    await page.waitForSelector('.manual-title-preview .katex')
    await page.waitForFunction(() => !document.querySelector('.batch-review [disabled].primary'))
    await page.click('.manual-option-preview')
    assert.equal(await page.$eval('[aria-label="选项内容"]', element => element.value), '$(x-3)^2$')
    await page.$eval('[aria-label="选项内容"]', (element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); element.dispatchEvent(new FocusEvent('blur', { bubbles: true })) }, String.raw`$\frac{(x-3)^2}{1}$`)
    await page.waitForSelector('.manual-option-preview .katex .mfrac')
    await page.waitForFunction(() => !document.querySelector('.batch-review [disabled].primary'))
    await page.click('.batch-review .primary')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/42' && document.querySelector('.wrong-coach .learning-map')?.textContent.includes('原题解析地图') && document.querySelector('.stage-continue button')?.textContent.includes('继续下一步'))
    assert.equal(cardPatchCount, 2, 'each student correction is saved once')
    assert.equal(conversationCount, 1)
    assert.equal(mapCount, 1, 'the original learning map starts automatically')
    assert.equal(await page.evaluate(() => window.__cameraTracks.every(track => track.readyState === 'ended')), true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  } catch (error) { console.error(page.url(), await page.$eval('body', e => e.innerText)); throw error } finally { await browser.close() }
})
