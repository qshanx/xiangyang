import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

// Actual Vue/router/upload/actions, synthetic API storage.
// Stop at the first recognition request; no model answer is fabricated.
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const fixture = fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
const image = readFileSync(fixture)
const scenarios = [{ entry: 'direct-collect', width: 1440 }, { entry: 'legacy-manual', width: 1440 }, ...[1024, 1440].map(width => ({ entry: 'wrongbook-button', width }))]
for (const { entry, width } of scenarios) test(`photo entry preserves recognition routing: ${entry} ${width}px`, { skip: !base || !chrome, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const writes = [], errors = [], recognitions = []
  const batch = { id: 'harness-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', pages: [], candidates: [] }
  let page
  try {
    page = await browser.newPage(); page.setDefaultTimeout(8000)
    await page.setViewport({ width, height: 1000, hasTouch: width < 769 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'synthetic-harness-diagnosis'); localStorage.setItem('xy-role', 'student') })
    page.on('pageerror', error => errors.push(error.message))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      const body = request.headers()['content-type']?.includes('application/json') && request.postData() ? JSON.parse(request.postData()) : {}
      if (request.method() !== 'GET') writes.push({ path, body })
      if (/\/(recognize|transcribe|locate)$/.test(path)) {
        recognitions.push(path)
        return void request.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 400, message: 'Diagnostic stopped before any model call.' }) })
      }
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
      if (path === '/api/student/wrong-question-notebooks') return void reply([{ id: 7, name: '数学', count: 0 }])
      if (path.endsWith('/drafts')) return void reply({ items: [], nextOffset: null })
      if (path.endsWith('/draft')) return void reply(null)
      if (path.endsWith('/batches') && request.method() === 'POST') { batch.collectionStyle = body.collectionStyle || 'batch'; batch.targetNotebookId = body.targetNotebookId; return void reply(batch) }
      if (path.endsWith('/harness-batch/pages') && request.method() === 'POST') { batch.pages = [{ id: 'harness-page', order: 0, width: 1024, height: 1536 }]; batch.revision++; return void reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
      if (path.endsWith('/harness-batch/candidates') && request.method() === 'POST') { batch.candidates.push({ id: 'harness-candidate', revision: 1, regions: body.regions, selected: true, status: 'located', card: null, error: null, sessionId: null, wrongQuestionId: null }); batch.revision++; return void reply(batch) }
      if (path.endsWith('/acquisition')) { batch.acquisitionStatus = body.action === 'end' ? 'ended' : 'collecting'; batch.revision++; return void reply(batch) }
      if (path.endsWith('/presentation')) { if (body.viewState) batch.viewState = body.viewState; batch.revision++; return void reply(batch) }
      if (path.endsWith('/harness-batch')) return void reply(batch)
      return void reply([])
    })
    if (entry === 'wrongbook-button') {
      await page.goto(`${base}/student/wrong-book?notebook=7&status=pending`)
      const button = width < 769 ? '.mobile-capture-button' : '.header-actions .capture-action.upload'
      await page.waitForSelector(`${button}:not(:disabled)`, { visible: true })
      await page.click(button)
      await page.waitForFunction(() => location.pathname === '/student/photo-study')
      const target = new URL(page.url())
      assert.equal(target.searchParams.get('notebook'), '7')
      assert.equal(target.searchParams.get('returnTo'), '/student/wrong-book?notebook=7&status=pending')
      if (width >= 769) {
        await page.click('.capture-intent button:last-child')
        await page.waitForFunction(() => new URL(location.href).searchParams.get('mode') === 'collect')
      }
    } else await page.goto(`${base}/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book${entry === 'legacy-manual' ? '&collectionStyle=manual_single' : ''}`)
    await page.waitForSelector(width < 769 ? '.photo-camera button[aria-label="从相册选图"]:not(:disabled)' : '.desktop-upload button:not(:disabled)', { visible: true })
    const input = await page.$(width < 769 ? 'input[aria-label="选择题目图片"]' : 'input[aria-label="选择题图"]')
    await input.uploadFile(fixture)
    const action = '.manual-crop .manual-primary:not(:disabled), .capture-recognize:not(:disabled)'
    await page.waitForSelector(action, { visible: true })
    await page.$eval(action, node => node.scrollIntoView({ block: 'center' }))
    await Promise.all([
      page.waitForResponse(response => /\/(recognize|transcribe|locate)$/.test(new URL(response.url()).pathname)),
      page.locator(action).click(),
    ])
    const directory = resolve(process.env.CORE_CI_ARTIFACTS || '../.runtime/photo-harness-diagnosis', 'photo-harness-entry')
    mkdirSync(directory, { recursive: true })
    const evidence = { entry, width, url: page.url(), collectionStyle: batch.collectionStyle, recognitionRequests: recognitions, writes, errors, scope: 'Actual frontend request routing only; API storage is synthetic; no model called.' }
    writeFileSync(resolve(directory, `${entry}-${width}.json`), JSON.stringify(evidence, null, 2))
    await page.screenshot({ path: resolve(directory, `${entry}-${width}.png`) })
    assert.deepEqual(errors, [])
    assert.equal(batch.targetNotebookId, 7)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    assert.deepEqual(recognitions, [entry === 'legacy-manual' ? '/api/student/photo-study/candidates/harness-candidate/recognize' : '/api/student/photo-study/pages/harness-page/transcribe'], JSON.stringify(evidence))
    if (entry !== 'legacy-manual') assert.equal(batch.candidates.length, 0, 'the frontend must not pre-merge the page into a single candidate')
  } finally { await browser.close() }
})
