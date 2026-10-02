import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'

const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1'
  && !!process.env.PHOTO_STUDY_BROWSER_BASE && !!process.env.PHOTO_STUDY_BROWSER_TOKEN && !!process.env.PHOTO_STUDY_BROWSER_IMAGE

test('batch-only manual deep link waits for authoritative style and offers retry on read failure', { skip: !enabled, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  let reads = 0, notebookReads = 0
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { activeRole: 'student', availableRoles: ['student'] } }) })
    if (path === '/api/student/photo-study/batches/manual-link') {
      reads++
      if (reads === 1) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'read failed' }) })
      const batch = { id: 'manual-link', revision: 2, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: 1, status: 'draft', pages: [], candidates: [] }
      return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: batch }) })
    }
    if (path === '/api/student/wrong-question-notebooks') { notebookReads++; return void request.respond({status:503,contentType:'application/json',body:'{}'}) }
    return void request.continue()
  })
  try {
    await page.goto(`${process.env.PHOTO_STUDY_BROWSER_BASE}/student/photo-study?mode=collect&batch=manual-link`)
    await page.waitForSelector('.photo-entry-state [role=alert]')
    assert.equal(await page.$('.desktop-photo-study'), null)
    await page.click('.photo-entry-state button:first-of-type')
    await page.waitForSelector('.desktop-upload')
    await page.waitForSelector('.sidebar')
    assert.equal(new URL(page.url()).searchParams.get('collectionStyle'), 'manual_single', 'restored manual batch uses the same desktop frame')
    assert.equal(await page.$('.desktop-photo-study'), null)
    assert.ok(reads >= 2)
    assert.equal(notebookReads, 0, 'manual recovery does not depend on notebook listing')
  } finally { await browser.close() }
})

test('resuming a batch draft clears a stale manual collection style from the URL', { skip: !enabled, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/auth/me') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { activeRole: 'student', availableRoles: ['student'] } }) })
    if (path === '/api/student/photo-study/batches/batch-draft') {
      const batch = { id: 'batch-draft', revision: 2, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 1, status: 'draft', pages: [], candidates: [] }
      return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: batch }) })
    }
    if (path === '/api/student/wrong-question-notebooks') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [{ id: 1, name: '数学', count: 0 }] }) })
    return void request.continue()
  })
  try {
    await page.goto(`${process.env.PHOTO_STUDY_BROWSER_BASE}/student/photo-study?mode=collect&collectionStyle=manual_single&batch=batch-draft`)
    await page.waitForFunction(() => !new URL(window.location.href).searchParams.has('collectionStyle'))
    assert.equal(new URL(page.url()).searchParams.get('collectionStyle'), null)
    assert.equal(await page.$('.sidebar'), null, 'batch draft restores the focused photo-study layout')
  } finally { await browser.close() }
})

test('crop discard shows collected actions only after its save succeeds', { skip: !enabled, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(process.env.PHOTO_STUDY_BROWSER_IMAGE)
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  const region = { pageId: 'page', rect: { x: 0, y: 0, width: 100, height: 100 } }
  const card = { title: '题目', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }
  let batch = { id: 'discard', revision: 4, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: 1, status: 'draft', pages: [{ id: 'page', order: 1, width: 100, height: 100 }], candidates: [
    { id: 'collected', revision: 2, regions: [region], selected: true, status: 'collected', card, wrongQuestionId: 41, error: null },
    { id: 'unfinished', revision: 2, regions: [region], selected: true, status: 'located', card, wrongQuestionId: null, error: null },
  ] }
  let patches = 0
  const reply = (request, data) => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(token => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-role', 'student') }, process.env.PHOTO_STUDY_BROWSER_TOKEN)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    if (path === '/api/auth/me') return void reply(request, { activeRole: 'student', availableRoles: ['student'] })
    if (path === '/api/student/wrong-question-notebooks') return void reply(request, [{ id: 1, name: '数学', count: 1 }])
    if (path === '/api/student/photo-study/batches/discard') return void reply(request, batch)
    if (path === '/api/student/photo-study/pages/page/image') return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path === '/api/student/photo-study/batches/discard/candidates/unfinished') {
      assert.equal(JSON.parse(request.postData()).patch.selected, false)
      patches++
      if (patches === 1) return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'save failed' }) })
      batch = { ...batch, revision: 5, candidates: [batch.candidates[0], { ...batch.candidates[1], revision: 3, selected: false }] }
      return void reply(request, batch)
    }
    return void request.respond({ status: 404, body: '{}' })
  })
  try {
    await page.goto(`${process.env.PHOTO_STUDY_BROWSER_BASE}/student/photo-study?mode=collect&batch=discard`)
    await page.waitForSelector('.manual-crop .region-box').catch(async cause => { throw new Error(`${cause.message}; url=${page.url()}; body=${(await page.$eval('body', element => element.innerText)).slice(0, 700)}`) })
    await page.evaluate(() => [...document.querySelectorAll('.manual-crop button')].find(button => button.textContent.includes('放弃当前')).click())
    await page.waitForSelector('.notice.error')
    assert.equal(await page.$('.manual-result'), null)
    await page.evaluate(() => [...document.querySelectorAll('.notice.error button')].find(button => button.textContent.includes('重试保存')).click())
    await page.waitForSelector('.manual-result .manual-actions')
    assert.equal(patches, 2)
    assert.equal(batch.candidates[0].wrongQuestionId, 41)
  } finally { await browser.close() }
})
