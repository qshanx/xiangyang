import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

// Explicit opt-in only: point BASE at an isolated frontend preview and TOKEN at a disposable student.
// All photo-study writes are intercepted; no recognition model or persistent batch is called.
const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1'
  && !!process.env.PHOTO_STUDY_BROWSER_BASE
  && !!process.env.PHOTO_STUDY_BROWSER_TOKEN
  && !!process.env.PHOTO_STUDY_BROWSER_IMAGE

test('camera permission race, decoded region drag, failed-save leave guard, and retained draft', { skip: !enabled, timeout: 90_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(process.env.PHOTO_STUDY_BROWSER_IMAGE)
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const origin = process.env.PHOTO_STUDY_BROWSER_BASE.replace(/\/$/, '')
  const token = process.env.PHOTO_STUDY_BROWSER_TOKEN
  const card = title => ({ title, type: 'short_answer', subject: '数学', options: [], userAnswer: '' })
  const candidate = { id: 'candidate-fixture', revision: 1, regions: [{ pageId: 'page-fixture', rect: { x: 10, y: 10, width: 30, height: 30 } }, { pageId: 'page-fixture', rect: { x: 45, y: 10, width: 30, height: 30 } }], selected: true, status: 'ready', card: card('合成题一'), wrongQuestionId: null, error: null }
  const secondCandidate = { id: 'candidate-fixture-2', revision: 1, regions: [{ pageId: 'page-fixture', rect: { x: 10, y: 55, width: 30, height: 30 } }], selected: true, status: 'ready', card: card('合成题二'), wrongQuestionId: null, error: null }
  const candidates = [candidate, secondCandidate]
  let batch = null
  let failNextPatch = false
  const wrap = data => JSON.stringify({ code: 200, message: '操作成功', data })
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: wrap(data) })
  await page.evaluateOnNewDocument(accessToken => {
    localStorage.setItem('xy-token', accessToken)
    localStorage.setItem('xy-role', 'student')
    window.__cameraStopped = 0
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: () => new Promise(resolve => { window.__resolveCamera = () => resolve({ getTracks: () => [{ stop: () => { window.__cameraStopped++ } }], getVideoTracks: () => [] }) }),
    } })
  }, token)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.pathname === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 0 }])
    if (!url.pathname.startsWith('/api/student/photo-study/')) return void request.continue()
    const path = url.pathname.replace('/api/student/photo-study', '')
    if (path === '/drafts') return void reply(request, { items: batch ? [batch] : [], nextOffset: null })
    if (path === '/draft') return void reply(request, batch)
    if (path === '/batches' && request.method() === 'POST') { batch = { id: 'batch-fixture', revision: 1, mode: 'collect', targetNotebookId: null, status: 'draft', pages: [], candidates: [] }; return void reply(request, batch, 201) }
    if (path === '/batches/batch-fixture/pages' && request.method() === 'POST') { batch = { ...batch, revision: batch.revision + 1, pages: [{ id: 'page-fixture', order: 1, width: 100, height: 100 }] }; return void reply(request, { ...batch, uploadedPageId: batch.pages.at(-1).id }, 201) }
    if (path === '/pages/page-fixture/image') return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path === '/pages/page-fixture/locate') { batch = { ...batch, revision: batch.revision + 1, candidates: candidates.map(item => ({ ...item })) }; return void reply(request, batch) }
    if (path.startsWith('/candidates/') && path.endsWith('/recognize')) return void request.respond({ status: 500, body: 'browser fixture must not call recognition' })
    if (path === '/batches/batch-fixture') return void reply(request, batch)
    const patchId = path.match(/^\/batches\/batch-fixture\/candidates\/([^/]+)$/)?.[1]
    if (patchId && request.method() === 'PATCH') {
      if (failNextPatch) { failNextPatch = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'fixture save failed' }) }) }
      const patch = JSON.parse(request.postData()).patch
      const target = candidates.find(item => item.id === patchId)
      if (!target) return void request.respond({ status: 404, body: '{}' })
      Object.assign(target, patch, { revision: target.revision + 1 })
      batch = { ...batch, revision: batch.revision + 1, candidates: candidates.map(item => ({ ...item })) }
      return void reply(request, batch)
    }
    return void request.respond({ status: 404, body: '{}' })
  })
  try {
    await page.setViewport({ width: 390, height: 844 })
    await page.goto(`${origin}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.photo-camera .camera-message')
    await page.click('button[aria-label="关闭拍题"]')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await page.evaluate(() => window.__resolveCamera())
    await page.waitForFunction(() => window.__cameraStopped === 1)

    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${origin}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.desktop-modes button')
    const switchMode = async (label, expected) => { await page.evaluate(text => [...document.querySelectorAll('.desktop-modes button')].find(button => button.textContent.trim() === text).click(), label); await page.waitForFunction(mode => new URL(location.href).searchParams.get('mode') === mode, {}, expected); assert.equal(await page.$eval('.desktop-modes button[aria-pressed=true]', button => button.textContent.trim()), label) }
    await switchMode('解题', 'solve')
    await switchMode('AI 教练', 'teacher')
    await switchMode('录错题', 'collect')
    await page.waitForSelector('.desktop-upload .upload-target button:not(:disabled)')
    const chooserPromise = page.waitForFileChooser()
    await page.click('.desktop-upload .upload-target button')
    await (await chooserPromise).accept([process.env.PHOTO_STUDY_BROWSER_IMAGE])
    await page.waitForSelector('.region-stage img')
    await page.waitForSelector('.region-box')
    assert.equal((await page.$$('.region-box')).length, 3, 'both candidates and the extra material region are visible')
    await page.evaluate(() => [...document.querySelectorAll('.region-buttons button')].find(button => button.textContent.trim() === '区域 2').click())
    assert.equal(await page.$eval('.region-buttons button[aria-pressed=true]', button => button.textContent.trim()), '区域 2')
    await page.click('.candidate-card:nth-child(2) .candidate-title')
    assert.equal(await page.$eval('.candidate-card:nth-child(2) .candidate-title', button => button.getAttribute('aria-pressed')), 'true')
    await page.click('.candidate-card:nth-child(1) .candidate-title')
    const handle = await page.$('.gesture-handle.move')
    const bounds = await handle.boundingBox()
    assert.ok(bounds, 'decoded image exposes draggable region handle')
    const draggedPatch = page.waitForResponse(response => response.url().includes('/candidates/candidate-fixture') && response.request().method() === 'PATCH' && response.status() === 200)
    await page.mouse.move(bounds.x + 20, bounds.y + 20)
    await page.mouse.down()
    await page.mouse.move(1380, 850, { steps: 5 })
    await page.mouse.up()
    await draggedPatch
    const moved = candidate.regions[0].rect
    assert.ok(moved.x > 10, 'drag persisted a changed natural-pixel region')
    assert.ok(moved.x >= 0 && moved.y >= 0 && moved.width >= 1 && moved.height >= 1 && moved.x + moved.width <= 100 && moved.y + moved.height <= 100, 'drag stays inside natural-image bounds')

    failNextPatch = true
    await page.click('.candidate-top input[type=checkbox]')
    await page.waitForSelector('.notice.error')
    await page.click('.photo-header button')
    await page.waitForSelector('.leave-choice')
    await page.evaluate(() => [...document.querySelectorAll('.leave-choice button')].find(button => button.textContent.includes('继续编辑')).click())
    assert.equal(new URL(page.url()).pathname, '/student/photo-study')
    await page.evaluate(() => [...document.querySelectorAll('.notice.error button')].find(button => button.textContent.includes('重试保存')).click())
    await page.waitForFunction(() => !document.querySelector('.notice.error'))
    await page.click('.photo-header button')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    await page.goto(`${origin}/student/photo-study?mode=collect`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.draft-choice')
    await page.click('.draft-choice button')
    await page.waitForSelector('.region-box')
    assert.equal((await page.$$('.region-box')).length, 3)
    assert.equal(new URL(page.url()).searchParams.get('batch'), 'batch-fixture')
  } finally { await browser.close() }
})
