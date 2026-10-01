import assert from 'node:assert/strict'
import { test } from 'node:test'

const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1' && !!process.env.PHOTO_STUDY_BROWSER_BASE

test('live camera touch crop lets the student correct the recognized question before opening the original photo four-step learning session', { skip: !enabled, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  let batch, expected, recognitionCount = 0, conversationCount = 0, teacherCount = 0, mapCount = 0, uploadCount = 0, cardPatchCount = 0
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
  const sessionId = '11111111-1111-4111-8111-111111111111'
  let sessionSnapshot = { sessionId, wrongQuestionId: 42, version: 1, phase: 'guide', viewPhase: 'guide', question: { title: '12 + 8 = ?', hasSourceImage: true }, messages: [] }
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, data }) })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void reply(request, { accessToken: 'camera-fixture', activeRole: 'student', availableRoles: ['student'], permissions: [] })
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 0 }])
    if (path === '/api/student/wrong-questions/42/coaching') return void reply(request, { wrongQuestionId: 42, sessionId })
    if (path === `/api/student/photo-study/sessions/${sessionId}/coaching`) return void reply(request, sessionSnapshot)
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
      const candidate = { ...batch.candidates[0], revision: 2, status: 'ready', card: { title: '12 + 8 = ?', type: 'short_answer', subject: '数学', options: [], userAnswer: '' } }
      batch = { ...batch, revision: 4, candidates: [candidate] }
      return void reply(request, candidate)
    }
    if (endpoint === '/batches/camera-batch/candidates/camera-question' && request.method() === 'PATCH') {
      cardPatchCount++
      const body = JSON.parse(request.postData())
      assert.equal(body.patch.card.title, '12 + 8 = 20', 'the corrected question is saved before learning starts')
      batch = { ...batch, revision: 5, candidates: [{ ...batch.candidates[0], revision: 3, card: body.patch.card }] }
      return void reply(request, batch)
    }
    if (endpoint === '/candidates/camera-question/conversation') {
      conversationCount++
      return void reply(request, { wrongQuestionId: 42 })
    }
    if (endpoint === '/candidates/camera-question/teacher') { teacherCount++; return void reply(request, { sessionId }) }
    if (endpoint === `/sessions/${sessionId}/coaching/map/stream`) {
      mapCount++
      sessionSnapshot = { ...sessionSnapshot, version: 2, learningMap: { content: '原题解析地图：12 + 8 = 20' } }
      return void request.respond({ status: 200, contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify(sessionSnapshot)}\n\n` })
    }
    return void request.respond({ status: 404, body: '{}' })
  })
  try {
    await page.goto(`${process.env.PHOTO_STUDY_BROWSER_BASE}/student/photo-study?mode=collect`, { waitUntil: 'networkidle0' })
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
    await page.click('.manual-title-preview')
    await page.$eval('.manual-title-editor', element => { element.value = '12 + 8 = 20'; element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); element.dispatchEvent(new FocusEvent('blur', { bubbles: true })) })
    await page.waitForFunction(() => document.querySelector('.batch-review')?.textContent.includes('开始学习') && !document.querySelector('.batch-review [disabled].primary'))
    await page.click('.batch-review .primary')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/42' && document.querySelector('.photo-session-coach .learning-map')?.textContent.includes('原题解析地图') && document.querySelector('[aria-label="四步学习目录"]')?.textContent.includes('反思回顾'))
    assert.equal(cardPatchCount, 1, 'the student correction is saved once')
    assert.equal(conversationCount, 1)
    assert.equal(teacherCount, 1, 'the saved question creates its original photo learning session')
    assert.equal(mapCount, 1, 'the first learning map starts automatically')
    assert.equal(await page.evaluate(() => window.__cameraTracks.every(track => track.readyState === 'ended')), true)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  } catch (error) { console.error(page.url(), await page.$eval('body', e => e.innerText)); throw error } finally { await browser.close() }
})
