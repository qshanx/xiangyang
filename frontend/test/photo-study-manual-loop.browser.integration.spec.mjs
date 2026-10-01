import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1'
  && !!process.env.PHOTO_STUDY_BROWSER_BASE && !!process.env.PHOTO_STUDY_BROWSER_TOKEN && !!process.env.PHOTO_STUDY_BROWSER_IMAGE

for (const total of [1, 3]) test(`manual collection keeps one page for ${total} crop(s) and explicitly completes`, { skip: !enabled, timeout: 90_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(process.env.PHOTO_STUDY_BROWSER_IMAGE)
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const origin = process.env.PHOTO_STUDY_BROWSER_BASE.replace(/\/$/, '')
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  let batch = { id: 'loop-fixture', revision: 1, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: total === 1 ? null : 1, status: 'draft', pages: [], candidates: [] }
  let pageUploads = 0, completions = 0, forbidden = [], lostFirstCollect = true, secondRecognitionFailed = false, secondCollectFailed = false, secondSaveFailed = false
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  const respondRequest = request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void reply(request, { accessToken: 'fixture', activeRole: 'student', availableRoles: ['student'], permissions: [] })
    if (path === '/api/student/wrong-question-notebooks' && request.method() === 'POST') return void reply(request, { id: 1, name: '数学', count: 0 }, 201)
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, total === 1 ? [] : [{ id: 1, name: '数学', count: 0 }])
    if (!path.startsWith('/api/student/photo-study/')) return void request.continue()
    const endpoint = path.replace('/api/student/photo-study', '')
    if (/locate|solve|coach/.test(endpoint)) { forbidden.push(endpoint); return void request.respond({ status: 500, body: '{}' }) }
    if (endpoint === '/drafts') return void reply(request, { items: [], nextOffset: null })
    if (endpoint === '/batches' && request.method() === 'POST') return void reply(request, batch, 201)
    if (endpoint === '/batches/loop-fixture/pages') {
      pageUploads++
      batch = { ...batch, revision: batch.revision + 1, pages: [{ id: 'page-1', order: 1, width: 100, height: 100 }] }
      return void reply(request, batch, 201)
    }
    if (endpoint === '/pages/page-1/image') return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (endpoint === '/batches/loop-fixture' && request.method() === 'GET') return void reply(request, batch)
    if (endpoint === '/batches/loop-fixture' && request.method() === 'PATCH') { batch = { ...batch, revision: batch.revision + 1, targetNotebookId: JSON.parse(request.postData()).targetNotebookId }; return void reply(request, batch) }
    if (endpoint === '/batches/loop-fixture/candidates' && request.method() === 'POST') {
      const body = JSON.parse(request.postData())
      assert.equal(body.expectedRevision, batch.revision)
      const id = `crop-${batch.candidates.length + 1}`
      batch = { ...batch, revision: batch.revision + 1, candidates: [...batch.candidates, { id, revision: 1, regions: body.regions, selected: true, status: 'located', card: null, wrongQuestionId: null, error: null }] }
      return void reply(request, batch, 201)
    }
    const patch = endpoint.match(/^\/batches\/loop-fixture\/candidates\/(crop-\d+)$/)
    if (patch && request.method() === 'PATCH') {
      if (patch[1] === 'crop-2' && !secondSaveFailed) { secondSaveFailed = true; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'save failed' }) }) }
      const change = JSON.parse(request.postData()).patch
      batch = { ...batch, revision: batch.revision + 1, candidates: batch.candidates.map(item => item.id === patch[1] ? { ...item, ...change, revision: item.revision + 1, card: change.regions ? null : item.card } : item) }
      return void reply(request, batch)
    }
    const recognition = endpoint.match(/^\/candidates\/(crop-\d+)\/recognize$/)
    if (recognition) {
      const id = recognition[1], fail = id === 'crop-2' && !secondRecognitionFailed
      if (fail) secondRecognitionFailed = true
      const candidate = batch.candidates.find(item => item.id === id)
      const updated = { ...candidate, revision: candidate.revision + 1, status: fail ? 'failed' : 'ready', card: fail ? null : { title: id, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, error: fail ? '识别失败' : null }
      batch = { ...batch, revision: batch.revision + 1, candidates: batch.candidates.map(item => item.id === id ? updated : item) }
      return void reply(request, updated)
    }
    if (endpoint === '/batches/loop-fixture/collect') {
      const body = JSON.parse(request.postData())
      assert.equal(body.targetNotebookId, 1)
      assert.equal(body.candidates.length, 1)
      const id = body.candidates[0].id
      const number = Number(id.slice(5))
      if (number === 2 && !secondCollectFailed) { secondCollectFailed = true; return void reply(request, [{ candidateId: id, wrongQuestionId: null, error: '暂时收录失败' }]) }
      batch = { ...batch, revision: batch.revision + 1, candidates: batch.candidates.map(item => item.id === id ? { ...item, revision: item.revision + 1, status: 'collected', wrongQuestionId: 100 + number } : item) }
      if (lostFirstCollect) { lostFirstCollect = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'response lost' }) }) }
      return void reply(request, [{ candidateId: id, wrongQuestionId: 100 + number, error: null }])
    }
    if (endpoint === '/batches/loop-fixture/complete') {
      const body = JSON.parse(request.postData())
      assert.equal(body.expectedRevision, batch.revision)
      assert.equal(batch.candidates.filter(item => item.wrongQuestionId).length, total)
      completions++
      batch = { ...batch, revision: batch.revision + 1, status: 'completed' }
      if (total === 3) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'completion response lost' }) })
      return void reply(request, batch)
    }
    return void request.respond({ status: 404, body: '{}' })
  }
  page.on('request', respondRequest)
  try {
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${origin}/student/photo-study?mode=collect&collectionStyle=manual_single${total === 3 ? '&notebook=1' : ''}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.desktop-upload .upload-target button')
    const chooser = page.waitForFileChooser()
    await page.click('.desktop-upload .upload-target button')
    await (await chooser).accept([process.env.PHOTO_STUDY_BROWSER_IMAGE])
    for (let number = 1; number <= total; number++) {
      await page.waitForSelector('.manual-crop .manual-primary:not(:disabled)')
      if (number === 2) {
        await page.$eval('.gesture-handle.resize', element => element.scrollIntoView({ block: 'center' }))
        const handle = await (await page.$('.gesture-handle.resize')).boundingBox()
        await page.mouse.move(handle.x + 22, handle.y + 22); await page.mouse.down(); await page.mouse.move(handle.x - 40, handle.y - 40, { steps: 4 }); await page.mouse.up()
        await page.waitForSelector('.notice.error')
        await page.click('.photo-header button')
        await page.waitForSelector('.leave-choice')
        await page.click('.leave-choice button:first-of-type')
        assert.equal(new URL(page.url()).pathname, '/student/photo-study', 'cancel keeps the draft open')
        await page.evaluate(() => [...document.querySelectorAll('.notice.error button')].find(button => button.textContent.includes('重试保存')).click())
        await page.waitForSelector('.manual-crop .manual-primary:not(:disabled)')
      }
      await page.click('.manual-crop .manual-primary')
      if (number === 2) { await page.waitForSelector('.notice.error'); await page.click('.manual-crop .manual-primary') }
      await page.waitForSelector('.candidate-card textarea')
      assert.equal((await page.$$('.candidate-card')).length, 1)
      if (number === 1 && total === 1) {
        assert.equal(await page.$eval('.review-footer .primary', button => button.disabled), true)
        await page.click('.target-row button')
        await page.type('.create-row input', '数学')
        await page.click('.create-row button[type=submit]')
        await page.waitForFunction(() => document.querySelector('.review-footer .primary')?.disabled === false)
      }
      await page.click('.review-footer .primary')
      if (number === 2) { await page.waitForSelector('.notice.error'); await page.click('.review-footer .primary') }
      await page.waitForFunction(expected => document.querySelector('.manual-result [role=status]')?.textContent.includes(`已收录 ${expected} 道`), {}, number)
      assert.equal(batch.candidates.filter(item => item.wrongQuestionId).length, number)
      assert.equal(completions, 0)
      if (number === 1 && total === 3) {
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.manual-result')
        assert.match(await page.$eval('.manual-result [role=status]', element => element.textContent), /已收录 1 道/)
      }
      if (number < total) {
        await page.click('.manual-actions button:first-child')
        await page.waitForFunction(expected => document.querySelector('.manual-crop') && !document.querySelector('.manual-result') && document.querySelectorAll('.region-box').length === 1, {}, number + 1)
      }
    }
    assert.equal(pageUploads, 1)
    assert.deepEqual(forbidden, [])
    await page.setViewport({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.evaluate(() => document.querySelector('.manual-actions button:last-child').scrollIntoView())
    assert.equal(await page.$eval('.manual-actions button:last-child', button => { const rect = button.getBoundingClientRect(); return rect.top >= 0 && rect.bottom <= innerHeight }), true)
    await page.click('.manual-actions button:last-child')
    await page.waitForFunction(() => new URL(location.href).pathname === '/student/wrong-book')
    const url = new URL(page.url())
    assert.equal(url.searchParams.get('book'), 'list')
    assert.equal(url.searchParams.get('status'), 'pending')
    assert.equal(url.searchParams.get('notebook'), '1')
    assert.equal(completions, 1)
    const reopened = await browser.newPage()
    await reopened.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
    await reopened.setRequestInterception(true)
    reopened.on('request', respondRequest)
    await reopened.goto(`${origin}/student/photo-study?mode=collect&batch=loop-fixture`, { waitUntil: 'domcontentloaded' })
    await reopened.waitForSelector('section[aria-label="整理已完成"] button')
    assert.equal(await reopened.$eval('section[aria-label="整理已完成"] button', button => button.textContent), '返回待订正')
    assert.equal((await reopened.$$('.manual-actions button')).length, 0, 'completed batch cannot be edited or completed again')
  } finally { await browser.close() }
})
