import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
for (const mode of ['1', 'combined']) for (const width of [320, 390, 430, 1024, 1440]) for (const outcome of ['done', 'disconnect', 'identity']) test(`photo stream previews remain provisional and owned: ${mode} ${width}px ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), errors = [], writes = []
  page.setDefaultTimeout(8000); await page.setViewport({ width, height: 900, hasTouch: width < 769 })
  const batch = { id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'collecting', status: 'draft', pages: [{ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a114', order: 0, width: 1024, height: 1536 }], candidates: [] }
  page.on('pageerror', error => errors.push(error.message))
  await page.evaluateOnNewDocument(mode => {
    localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`)
    localStorage.setItem('xy-role', 'student'); sessionStorage.setItem('xy-photo-stream-preview', mode)
    const native = window.fetch
    window.fetch = (input, init) => {
      if (!String(input).endsWith('/transcribe/stream')) return native(input, init)
      window.__photoStreamRuns = (window.__photoStreamRuns || 0) + 1
      window.__photoStreamCommand = JSON.parse(init.body)
      const body = new ReadableStream({ start(controller) {
        window.__emitPhotoStream = (event, value) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`))
        window.__endPhotoStream = () => controller.close()
      } })
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }))
    }
  }, mode)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (request.method() === 'POST') writes.push(path)
    if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path.endsWith('/acquisition')) { batch.acquisitionStatus = 'ended'; batch.revision++; return void reply(batch) }
    if (path.endsWith('/presentation') || path.endsWith(batch.id)) return void reply(batch)
    return void reply([])
  })
  try {
    await page.goto(`${base}/student/photo-study?mode=collect&batch=${batch.id}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.click('.capture-recognize')
    await page.waitForFunction(() => typeof window.__emitPhotoStream === 'function')
    const command = await page.evaluate(() => window.__photoStreamCommand)
    assert.equal(command.endAcquisition, mode === 'combined'); assert.equal(writes.some(path => path.endsWith('/acquisition')), mode !== 'combined');
    assert.equal(command.stage, 'photo_transcribe'); assert.ok(command.requestId && command.traceId); assert.notEqual(command.traceId, command.requestId, 'diagnostic attempt identity is independent of the idempotency key')
    await page.evaluate(() => window.__emitPhotoStream('delta', { content: '第 1 题\n求 $2x+3=11$ 中的 x。' }))
    await page.waitForSelector('.photo-transcription-preview')
    assert.match(await page.$eval('.photo-transcription-preview', node => node.textContent), /完成后可逐题核对/)
    assert.equal(await page.$('.whole-page-review'), null)
    assert.equal(await page.$('.collection-primary:not(:disabled)'), null, 'preview cannot enable collection')
    assert.equal(await page.$eval('.photo-transcription-preview > div', node => {
      const rect = node.getBoundingClientRect(), hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return rect.top >= 0 && rect.bottom <= innerHeight && !!hit && node.contains(hit)
    }), true, 'first useful content must be visible and unobscured without manual scrolling')
    if (mode === 'combined' && outcome === 'done') {
      const directory = resolve(process.cwd(), '../.runtime/photo-latency-benchmark/preview-evidence')
      await mkdir(directory, { recursive: true })
      await page.screenshot({ path: resolve(directory, `preview-${width}.png`) })
    }
    assert.equal(batch.candidates.length, 0, 'stream preview does not persist a candidate')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    batch.pages[0].agent = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
    const result = structuredClone(batch)
    result.acquisitionStatus = 'ended'; result.pages[0].agent.status = 'ready'; result.revision++
    result.candidates = [{ id: 'candidate-one', revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId: batch.pages[0].id, questionKey: 'q1', questionNo: '1' }, card: { title: '已保存的最终题面 2x+3=11', type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, decision: 'pending' } }]
    if (outcome === 'disconnect') {
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForFunction(() => !document.querySelector('.photo-transcription-preview'))
      assert.equal(await page.$('.whole-page-review'), null)
      Object.assign(batch, result)
      await page.waitForSelector('.whole-page-review')
      assert.match(await page.$eval('.whole-page-review', node => node.textContent), /已保存的最终题面/, 'the page recovers the authoritative saved snapshot')
      assert.equal(await page.evaluate(() => window.__photoStreamRuns), 1, 'recovery must not trigger another model request')
    } else {
      if (outcome === 'identity') await page.evaluate(() => localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 202, activeRole: 'student' }))}.signature`))
      Object.assign(batch, result)
      await page.evaluate(result => window.__emitPhotoStream('done', result), result)
      await page.waitForFunction(() => !document.querySelector('.photo-transcription-preview'))
      if (outcome === 'done') { await page.waitForSelector('.whole-page-review'); assert.match(await page.$eval('.whole-page-review', node => node.textContent), /已保存的最终题面/) }
      else assert.equal(await page.$('.whole-page-review'), null, 'late saved snapshot cannot cross an account change')
    }
    assert.ok(!writes.some(path => /\/(collect|save)$/.test(path)))
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})
