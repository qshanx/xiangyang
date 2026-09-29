import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1'
  && !!process.env.PHOTO_STUDY_BROWSER_BASE && !!process.env.PHOTO_STUDY_BROWSER_TOKEN && !!process.env.PHOTO_STUDY_BROWSER_IMAGE

test('manual crop uploads one page, saves and retries one rectangle, then reviews only the current question', { skip: !enabled, timeout: 90_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(process.env.PHOTO_STUDY_BROWSER_IMAGE)
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const origin = process.env.PHOTO_STUDY_BROWSER_BASE.replace(/\/$/, '')
  const wrap = data => JSON.stringify({ code: 200, message: '操作成功', data })
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: wrap(data) })
  const card = { title: '合成题', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }
  let batch = null
  let forbiddenCalls = []
  let patchAttempts = 0
  let candidateCreateAttempts = 0
  let failNextCandidateCreate = true
  let failNextPatch = true
  let failNextRecognize = true
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void reply(request, { accessToken: 'fixture', activeRole: 'student', availableRoles: ['student'], permissions: [] })
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 0 }])
    if (!path.startsWith('/api/student/photo-study/')) return void request.continue()
    const endpoint = path.replace('/api/student/photo-study', '')
    if (/locate|solve|coach/.test(endpoint)) { forbiddenCalls.push(endpoint); return void request.respond({ status: 500, body: '{}' }) }
    if (endpoint === '/drafts') return void reply(request, { items: [], nextOffset: null })
    if (endpoint === '/batches' && request.method() === 'POST') {
      const body = JSON.parse(request.postData())
      assert.equal(body.collectionStyle, 'manual_single')
      batch = { id: 'manual-fixture', revision: 1, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: 1, status: 'draft', pages: [], candidates: [] }
      return void reply(request, batch, 201)
    }
    if (endpoint === '/batches/manual-fixture/pages' && request.method() === 'POST') { batch = { ...batch, revision: 2, pages: [{ id: 'page-manual', order: 1, width: 100, height: 100 }] }; return void reply(request, batch, 201) }
    if (endpoint === '/batches/manual-fixture/candidates' && request.method() === 'POST') {
      candidateCreateAttempts++
      assert.deepEqual(JSON.parse(request.postData()).regions[0].rect, { x: 0, y: 0, width: 100, height: 100 })
      if (failNextCandidateCreate) { failNextCandidateCreate = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'fixture create failed' }) }) }
      batch = { ...batch, revision: batch.revision + 1, candidates: [{ id: 'current', revision: 1, regions: [{ pageId: 'page-manual', rect: { x: 0, y: 0, width: 100, height: 100 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }] }
      return void reply(request, batch, 201)
    }
    if (endpoint === '/pages/page-manual/image') return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (endpoint === '/batches/manual-fixture/candidates/current' && request.method() === 'PATCH') {
      patchAttempts++
      if (failNextPatch) { failNextPatch = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'fixture save failed' }) }) }
      const patch = JSON.parse(request.postData()).patch
      const current = batch.candidates[0]
      batch = { ...batch, revision: batch.revision + 1, candidates: [{ ...current, ...patch, revision: current.revision + 1, card: patch.regions ? null : current.card, status: patch.regions ? 'located' : current.status }] }
      return void reply(request, batch)
    }
    if (endpoint === '/candidates/current/recognize') {
      const current = batch.candidates[0]
      batch = { ...batch, revision: batch.revision + 1, candidates: [{ ...current, revision: current.revision + 1, status: failNextRecognize ? 'failed' : 'ready', card: failNextRecognize ? null : card, error: failNextRecognize ? '识别失败' : null }] }
      failNextRecognize = false
      return void reply(request, batch.candidates[0])
    }
    if (endpoint === '/batches/manual-fixture' && request.method() === 'GET') return void reply(request, batch)
    if (endpoint === '/batches/manual-fixture/collect') { const current = batch.candidates[0]; batch = { ...batch, revision: batch.revision + 1, candidates: [{ ...current, status: 'collected', wrongQuestionId: 42 }] }; return void reply(request, [{ candidateId: 'current', wrongQuestionId: 42, error: null }]) }
    return void request.respond({ status: 404, body: '{}' })
  })
  try {
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${origin}/student/photo-study?mode=collect&collectionStyle=manual_single&notebook=1`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.desktop-upload .upload-target button', { timeout: 5000 }).catch(async cause => { throw new Error(`${cause.message}; URL=${page.url()}; body=${(await page.$eval('body', element => element.innerText)).slice(0, 500)}`) })
    assert.equal(await page.$eval('.sidebar', element => getComputedStyle(element).display !== 'none'), true, 'manual desktop retains student navigation')
    assert.ok(await page.$eval('.desktop-upload', element => { const r = element.getBoundingClientRect(); return r.width <= 760 && r.height >= 360 }), 'upload is a contained primary task area')
    const chooser = page.waitForFileChooser()
    await page.click('.desktop-upload .upload-target button')
    await (await chooser).accept([process.env.PHOTO_STUDY_BROWSER_IMAGE])
    await page.waitForSelector('.manual-crop .notice button')
    assert.equal(candidateCreateAttempts, 1)
    assert.equal(batch.pages.length, 1, 'uploaded page is retained after candidate create failure')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.manual-crop .notice button')
    await page.click('.manual-crop .notice button')
    await page.waitForSelector('.region-stage img')
    assert.ok(await page.evaluate(() => document.querySelector('.crop-actions-panel').getBoundingClientRect().left > document.querySelector('.region-picker').getBoundingClientRect().right), 'desktop crop has a right-side action panel')
    assert.equal(candidateCreateAttempts, 2)
    assert.equal(batch.candidates.length, 1)
    assert.deepEqual(forbiddenCalls, [])
    assert.equal((await page.$$('.desktop-modes button')).length, 0)
    const numeric = await page.$('.region-fields input')
    await numeric.click({ clickCount: 3 }); await numeric.type('20'); await numeric.press('Tab')
    await page.waitForSelector('.notice.error', { timeout: 5000 }).catch(async cause => { throw new Error(`${cause.message}; patches=${patchAttempts}; input=${await page.$eval('.region-fields input', element => element.value)}; body=${(await page.$eval('body', element => element.innerText)).slice(-600)}`) })
    assert.equal(await page.$eval('.manual-primary', button => button.disabled), true)
    await page.evaluate(() => [...document.querySelectorAll('.notice.error button')].find(button => button.textContent.includes('重试保存')).click())
    await page.waitForFunction(() => !document.querySelector('.notice.error'))
    assert.equal(patchAttempts, 2)
    assert.equal(batch.candidates[0].regions[0].rect.x, 20)
    await page.evaluate(() => { const input = document.querySelectorAll('.region-fields input')[2]; input.value = '40'; input.dispatchEvent(new Event('change', { bubbles: true })) })
    await page.waitForFunction(() => document.querySelectorAll('.region-fields input')[2]?.value === '40' && !document.querySelector('.manual-primary')?.disabled)
    const move = await page.$('.gesture-handle.move')
    const moveBox = await move.boundingBox()
    const movedResponse = page.waitForResponse(response => response.url().includes('/candidates/current') && response.request().method() === 'PATCH' && response.status() === 200)
    await page.mouse.move(moveBox.x + 20, moveBox.y + 20); await page.mouse.down(); await page.mouse.move(moveBox.x + 65, moveBox.y + 20, { steps: 4 }); await page.mouse.up()
    await movedResponse
    assert.ok(batch.candidates[0].regions[0].rect.x > 20, 'drag maps to natural pixels')
    const resize = await page.$('.gesture-handle.resize')
    const resizeBox = await resize.boundingBox()
    const resizedResponse = page.waitForResponse(response => response.url().includes('/candidates/current') && response.request().method() === 'PATCH' && response.status() === 200)
    await page.mouse.move(resizeBox.x + 20, resizeBox.y + 20); await page.mouse.down(); await page.mouse.move(resizeBox.x + 65, resizeBox.y + 20, { steps: 4 }); await page.mouse.up()
    await resizedResponse
    assert.ok(batch.candidates[0].regions[0].rect.width > 40, 'resize maps to natural pixels')
    await page.evaluate(() => [...document.querySelectorAll('.region-buttons button')].find(button => button.textContent.includes('使用整张图片')).click())
    await page.waitForFunction(() => document.querySelector('.region-fields input')?.value === '0')
    await page.waitForFunction(() => !document.querySelector('.manual-primary')?.disabled)
    await page.click('.manual-primary')
    await page.waitForSelector('.notice.error')
    assert.equal((await page.$$('.candidate-card')).length, 0, 'failed recognition retains crop stage')
    await page.click('.manual-primary')
    await page.waitForSelector('.candidate-card textarea')
    await page.$eval('.candidate-card textarea', element => { element.value = '尚未保存的核对'; element.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.sidebar a[href="/student/wrong-book"]')
    await page.waitForSelector('[role=alertdialog]')
    await page.click('[role=alertdialog] button:first-of-type')
    assert.equal(await page.$eval('.candidate-card textarea', element => element.value), '尚未保存的核对', 'sidebar cancel retains unsaved card without remount')
    await page.$eval('.candidate-card textarea', element => { element.value = '合成题'; element.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.evaluate(() => [...document.querySelectorAll('.card-fields button')].find(button => button.textContent.includes('保存修改')).click())
    await page.waitForFunction(() => !document.querySelector('.review-footer button:not(.primary)')?.disabled)
    await page.click('.review-footer button:not(.primary)')
    await page.waitForSelector('.region-stage')
    await page.click('.manual-primary')
    await page.waitForSelector('.candidate-card textarea')
    await page.screenshot({ path: '/private/tmp/issue-905-manual-review-desktop.png' })
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForFunction(() => !document.querySelector('.sidebar'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, '390px review has no horizontal overflow')
    await page.screenshot({ path: '/private/tmp/issue-905-manual-review-mobile.png' })
    await page.setViewport({ width: 1440, height: 900 })
    await page.waitForSelector('.sidebar')
    await page.click('.review-footer .primary')
    await page.waitForSelector('.manual-actions button')
    assert.equal(new URL(page.url()).pathname, '/student/photo-study')
    assert.deepEqual(forbiddenCalls, [])
    for (const width of [390, 1440]) { await page.setViewport({ width, height: 844 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px has no horizontal overflow`) }
  } finally { await browser.close() }
})

test('lost create response reconciles the committed candidate without a second create', { skip: !enabled, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(process.env.PHOTO_STUDY_BROWSER_IMAGE)
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const origin = process.env.PHOTO_STUDY_BROWSER_BASE.replace(/\/$/, '')
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  let creates = 0
  let batch = { id: 'lost-response', revision: 2, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: 1, status: 'draft', pages: [{ id: 'lost-page', order: 1, width: 100, height: 100 }], candidates: [] }
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void reply(request, { accessToken: 'fixture', activeRole: 'student', availableRoles: ['student'], permissions: [] })
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 0 }])
    if (path === '/api/student/photo-study/batches/lost-response') return void reply(request, batch)
    if (path === '/api/student/photo-study/pages/lost-page/image') return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path === '/api/student/photo-study/batches/lost-response/candidates') {
      creates++
      batch = { ...batch, revision: 3, candidates: [{ id: 'created-on-server', revision: 1, regions: [{ pageId: 'lost-page', rect: { x: 0, y: 0, width: 100, height: 100 } }], selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }] }
      return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'response lost' }) })
    }
    return void request.continue()
  })
  try {
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${origin}/student/photo-study?mode=collect&batch=lost-response`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.manual-crop .notice button')
    await page.click('.manual-crop .notice button')
    await page.waitForSelector('.notice.error')
    assert.equal(creates, 1)
    await page.click('.manual-crop .notice button')
    await page.waitForSelector('.region-stage img')
    assert.equal(creates, 1, 'retry reads the committed candidate instead of duplicating it')
    assert.equal((await page.$$('.region-box')).length, 1)
  } finally { await browser.close() }
})
