import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const scenarios = ['1', 'combined'].flatMap(mode => [1024, 1440].flatMap(width => ['done', 'disconnect', 'identity'].map(outcome => ({ mode, width, outcome }))))
scenarios.push({ mode: 'combined', width: 1440, outcome: 'wide_formula' }, { mode: 'combined', width: 1440, outcome: 'partial_overlay' }, { mode: 'combined', width: 1440, outcome: 'preclaim_disconnect_stop' }, { mode: 'combined', width: 1440, outcome: 'preclaim' }, { mode: 'combined', width: 1440, outcome: 'preclaim_ready_race' }, { mode: 'combined', width: 1440, outcome: 'preclaim_cancel' }, { mode: 'combined', width: 1440, outcome: 'preclaim_disconnect_stop' }, { mode: 'combined', width: 1440, outcome: 'conflict' }, { mode: 'combined', width: 1440, outcome: 'overlay' }, { mode: 'combined', width: 1440, outcome: 'sameframe' }, { mode: 'combined', width: 1440, outcome: 'multicard' }, { mode: 'combined', width: 1440, outcome: 'long' }, { mode: 'combined', width: 1440, outcome: 'running_replay' }, { mode: 'combined', width: 1440, outcome: 'running_replay_takeover' }, { mode: 'combined', width: 1440, outcome: 'running_replay_missing' }, { mode: 'combined', width: 1440, outcome: 'running_replay_removed' }, { mode: 'combined', width: 1440, outcome: 'stop_during_disconnect' }, { mode: 'off', width: 1440, outcome: 'legacy_resume' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy' }, { mode: 'combined', width: 1440, outcome: 'combined_resume' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_retry' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_drop' }, { mode: 'off', width: 1440, outcome: 'legacy_stop_hung' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy_stop' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy_stop_fail' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_lost_upload' }, { mode: 'combined', width: 1440, outcome: 'stop_ready_race' }, { mode: 'combined', width: 1440, outcome: 'running_replay_stop' })

scenarios.push({ mode: 'off', width: 1440, outcome: 'deadline_sse' }, { mode: 'off', width: 1440, outcome: 'deadline_json' })
const deadlineScale = 25
for (const { mode, width, outcome } of scenarios) test(`photo stream previews remain provisional and owned: ${mode} ${width}px ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), errors = [], writes = []
  const deadlineProbe = outcome.startsWith('deadline_'), deadlineSse = outcome === 'deadline_sse'
  const holdDeadlineRead = outcome === 'deadline_json'
  let heldDeadlineRead
  let receiptStatus = null, holdStopRead = false, heldStopRead, heldJson, heldAcquisition, lateResult, jsonCalls = 0, uploadCalls = 0, batchReads = 0
  const uploadRequestIds = []
  page.setDefaultTimeout(8000); await page.setViewport({ width, height: 900, hasTouch: width < 769 })
  const batch = { id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', revision: 1, contractVersion: deadlineSse ? 3 : 2, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'collecting', status: 'draft', pages: [{ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a114', order: 0, width: 1024, height: 1536 }], candidates: [] }
  if (outcome === 'stop_ready_race') batch.pages.push({ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', order: 1, width: 1024, height: 1536 })
  page.on('pageerror', error => errors.push(error.message))
  if (deadlineProbe) page.on('dialog', dialog => { void dialog.accept() })
  await page.evaluateOnNewDocument((mode, deadlineProbe, deadlineSse, deadlineScale) => {
    localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`)
    localStorage.setItem('xy-role', 'student'); sessionStorage.setItem('xy-photo-stream-preview', mode); sessionStorage.setItem('xy-photo-timing', '1')
    if (deadlineProbe) {
      const timer = window.setTimeout.bind(window)
      const deadline = window.__photoDeadline = { waits: [], started: null, ended: null, endKind: null }
      window.setTimeout = (callback, duration, ...args) => {
        if (duration >= 45_000 && duration <= 120_000) { deadline.waits.push(duration); duration /= deadlineScale }
        return timer(callback, duration, ...args)
      }
      const timeout = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'timeout')
      const open = XMLHttpRequest.prototype.open
      XMLHttpRequest.prototype.open = function (method, url, ...args) {
        this.__photoDeadlineRequest = String(url).endsWith('/transcribe')
        return open.call(this, method, url, ...args)
      }
      Object.defineProperty(XMLHttpRequest.prototype, 'timeout', { ...timeout, set(value) {
        if (this.__photoDeadlineRequest && value >= 45_000 && value <= 120_000) {
          deadline.waits.push(value); value /= deadlineScale; deadline.started = performance.now()
          for (const event of ['timeout', 'abort']) this.addEventListener(event, () => {
            deadline.ended = performance.now(); deadline.endKind = event
          }, { once: true })
        }
        timeout.set.call(this, value)
      } })
    }
    const native = window.fetch
    window.fetch = (input, init) => {
      if (!String(input).endsWith(deadlineSse ? '/transcribe/incremental-stream' : '/transcribe/stream')) return native(input, init)
      if (deadlineProbe) {
        window.__photoDeadline.started = performance.now()
        init.signal.addEventListener('abort', () => {
          window.__photoDeadline.ended = performance.now(); window.__photoDeadline.endKind = init.signal.reason?.kind || 'abort'
        }, { once: true })
      }
      window.__photoStreamRuns = (window.__photoStreamRuns || 0) + 1
      window.__photoStreamCommand = JSON.parse(init.body)
      const body = new ReadableStream({ start(controller) {
        window.__emitPhotoStream = (event, value) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`))
        window.__endPhotoStream = () => controller.close()
        window.__photoHeartbeat = () => controller.enqueue(new TextEncoder().encode(': heartbeat\n\n'))
        window.__emitPhotoPair = (first, final) => controller.enqueue(new TextEncoder().encode(`event: delta\ndata: ${JSON.stringify(first)}\n\nevent: done\ndata: ${JSON.stringify(final)}\n\n`))
      } })
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }))
    }
  }, mode, deadlineProbe, deadlineSse, deadlineScale)
  await page.setRequestInterception(true)
  page.on('request', async request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (request.method() === 'POST') writes.push(path)
    if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/pages') && request.method() === 'POST') {
      uploadCalls++
      if (outcome === 'combined_resume_lost_upload') {
        const raw = await request.fetchPostData() ?? request.postData(), boundary = request.headers()['content-type']?.match(/boundary=([^;]+)/)?.[1]?.replace(/^"|"$/g, '')
        assert.ok(raw && boundary)
        const body = raw.startsWith(`--${boundary}`) ? raw : Buffer.from(raw, 'base64').toString('utf8')
        const requestId = body.match(/name="requestId"\r?\n\r?\n([^\r\n]+)/)?.[1]
        assert.ok(requestId); uploadRequestIds.push(requestId)
      }
      if (batch.pages.length < 2) { batch.pages.push({ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', order: 1, width: 1024, height: 1536 }); batch.revision++ }
      if (outcome === 'combined_resume_lost_upload' && uploadCalls === 1) return void request.abort('failed')
      return void reply({ ...batch, uploadedPageId: batch.pages.at(-1).id })
    }
    if (path.endsWith('/transcribe') && request.method() === 'POST' && deadlineProbe) {
      jsonCalls++
      heldJson = { command: JSON.parse(request.postData()), reply }
      return
    }
    if (path.endsWith('/transcribe') && request.method() === 'POST' && (outcome.startsWith('legacy_resume') || outcome === 'legacy_stop_hung')) {
      jsonCalls++
      if (outcome === 'legacy_stop_hung' && jsonCalls === 1) { const command = JSON.parse(request.postData()); batch.pages[0].agent = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }; batch.revision++; heldJson = () => reply(batch); return }
      if (jsonCalls === 1) return void request.abort('failed')
      if (outcome.startsWith('legacy_resume_busy') && jsonCalls === 2) return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '本批次正在识别，请等待当前题目完成' }) })
      const command = JSON.parse(request.postData()), pageId = path.split('/').at(-2), index = batch.pages.findIndex(item => item.id === pageId)
      assert.equal(command.expectedBatchRevision, batch.revision)
      batch.pages[index].agent = { status: 'ready', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
      batch.candidates.push({ id: `candidate-${index}`, revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId, questionKey: `q${index}`, questionNo: String(index + 1) }, card: { title: `已保存的题目 ${index + 1}`, type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, decision: 'pending' } })
      batch.revision++; return void reply(batch)
    }
    if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path.endsWith('/outcome')) { if (outcome === 'preclaim_ready_race' && lateResult) { Object.assign(batch, lateResult); return void reply({ status: 'ready' }) }; return void reply({ status: receiptStatus }) }
    if (path.endsWith('/transcribe/cancel')) { if (!batch.pages[0].agent) return void reply({ ...batch, transcribeCancelled: true }); batch.pages[0].agent.status = 'cancelled'; batch.revision++; return void reply(batch) }
    if (path.endsWith('/acquisition')) { batch.acquisitionStatus = JSON.parse(request.postData()).action === 'resume' ? 'collecting' : 'ended'; batch.revision++; if (outcome === 'overlay') { heldAcquisition = () => reply(batch); return }; return void reply(batch) }
    if (request.method() === 'GET' && path.endsWith(batch.id)) {
      batchReads++
      if (holdDeadlineRead && jsonCalls === 1 && !heldDeadlineRead) { heldDeadlineRead = () => reply(batch); return }
    }
    if (holdStopRead && request.method() === 'GET' && path.endsWith(batch.id)) { holdStopRead = false; heldStopRead = () => outcome === 'legacy_resume_busy_stop_fail' ? request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '停止读取失败' }) }) : reply(batch); return }
    if (path.endsWith('/presentation') || path.endsWith(batch.id)) return void reply(batch)
    return void reply([])
  })
  try {
    await page.goto(`${base}/student/photo-study?mode=collect&batch=${batch.id}${deadlineSse ? '&flow=incremental' : ''}${deadlineProbe ? '&returnTo=/student/wrong-book' : ''}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.click('.capture-recognize')
    if (deadlineProbe) {
      await page.waitForFunction(() => window.__photoDeadline.started !== null)
      if (deadlineSse) await page.waitForFunction(() => !!window.__photoStreamCommand)
      else {
        const until = Date.now() + 3000
        while (!heldJson && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 10))
        assert.ok(heldJson, 'the page should send the JSON recognition command')
      }
      const command = deadlineSse ? await page.evaluate(() => window.__photoStreamCommand) : heldJson.command
      const pageId = batch.pages[0].id
      batch.pages[0].agent = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null, visibleCandidateIds: [] }
      batch.revision++
      const advance = ms => page.waitForFunction(wait => performance.now() - window.__photoDeadline.started >= wait, { timeout: ms / deadlineScale + 5000 }, ms / deadlineScale)
      if (deadlineSse) {
        await advance(22_500)
        await page.evaluate(() => window.__photoHeartbeat())
      }
      await advance(45_000)
      assert.equal(await page.evaluate(() => window.__photoDeadline.endKind), null, 'a result arriving within the service budget can still be read')
      await advance(52_500)
      const observed = await page.evaluate(() => ({ ...window.__photoDeadline, runs: window.__photoStreamRuns || 0 }))
      assert.deepEqual(observed.waits, [50_000])
      assert.equal(observed.endKind, 'timeout')
      assert.ok((observed.ended - observed.started) * deadlineScale <= 52_500)
      assert.equal(deadlineSse ? observed.runs : jsonCalls, 1)
      await page.waitForFunction(() => document.body.innerText.includes('整页识别等待超时，原图已保留。'))
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 0)
      const until = Date.now() + 2500
      while (batchReads < 2 && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 10))
      assert.ok(batchReads >= 2, 'the same batch is read after the browser wait expires')
      if (holdDeadlineRead) {
        assert.ok(heldDeadlineRead, 'the batch response is still held')
        const pending = await page.$eval('.photo-study', node => node.innerText)
        assert.match(pending, /正在核对本次识别结果/)
        assert.doesNotMatch(pending, /正在识别第 1 页全部题目|整页识别未完成|重试整页识别/)
        await page.waitForSelector('.photo-agent-action:not(:disabled)')
        const candidateId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a116'
        batch.pages[0].agent = { ...batch.pages[0].agent, status: 'ready', visibleCandidateIds: [candidateId] }
        batch.candidates = [{ id: candidateId, revision: 1, selected: true, status: 'ready', regions: [], wrongQuestionId: null, source: { kind: 'whole_page', pageId, questionKey: 'q1', questionNo: '1' }, card: { title: '分解因式：$x^2-6x+9=(\\phantom{x})$', type: 'single_choice', subject: '数学', userAnswer: 'B', options: [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }] }, review: { model: { verdict: 'wrong', correctAnswer: 'A', analysis: '$(x-3)^2=x^2-6x+9$。' }, current: { verdict: 'wrong', correctAnswer: 'A', analysis: '$(x-3)^2=x^2-6x+9$。' }, decision: 'pending' } }]
        batch.revision++
        await heldDeadlineRead()
        await page.waitForFunction(() => /原作答：\s*B/.test(document.body.innerText) && /参考答案：\s*A/.test(document.body.innerText) && !document.body.innerText.includes('整页识别等待超时'))
        assert.equal(jsonCalls, 1)
      } else {
        await page.waitForSelector('.photo-agent-action:not(:disabled)')
        await page.click('.photo-agent-action')
        await page.waitForFunction(() => document.body.innerText.includes('整页识别未完成'))
        assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
      }
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(() => [...document.images].some(image => image.complete && image.naturalWidth > 0 && image.src.startsWith('blob:')))
      assert.equal(new URL(page.url()).searchParams.get('batch'), batch.id)
      assert.equal(uploadCalls, 0)
      return
    }
    if (outcome === 'overlay') {
      // Open the image while acquisition is in flight. After its response the
      // page enters review, where this capture-only control is no longer mounted.
      await page.waitForFunction(() => [...document.querySelectorAll('.capture-next button')].some(node => node.textContent.trim() === '放大原图'))
      await page.evaluate(() => [...document.querySelectorAll('.capture-next button')].find(node => node.textContent.trim() === '放大原图').click())
      await page.waitForSelector('.image-preview')
      const deadline = Date.now() + 3000
      while (!heldAcquisition && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
      assert.ok(heldAcquisition)
      await heldAcquisition()
    }
    if (outcome === 'legacy_stop_hung') {
      await page.waitForSelector('.photo-agent-action:not(:disabled)')
      await page.click('.photo-agent-action')
      await page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]'))
      await page.waitForSelector('.collection-capture:not(:disabled)'); await page.click('.collection-capture')
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      assert.equal(batch.pages[0].agent.status, 'cancelled')
      assert.ok(heldJson, 'the original JSON response remains held during camera recovery')
      await heldJson()
      return
    }
    if (outcome.startsWith('legacy_resume')) {
      await page.waitForSelector('.collection-capture:not(:disabled)')
      await page.click('.collection-capture')
      await page.waitForSelector('.capture-recognize:not(:disabled)')
      await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
      await (await page.$('input[aria-label="选择题图"]')).uploadFile((await import('node:url')).fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)))
      try { await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2) } catch (error) { console.error('synthetic legacy upload diagnostic:', JSON.stringify({ writes, pages: batch.pages.length, body: (await page.evaluate(() => document.body.innerText)).slice(0, 700), errors })); throw error }
      await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.click('.capture-recognize')
      if (outcome.startsWith('legacy_resume_busy_stop')) {
        const deadline = Date.now() + 3000
        while (jsonCalls < 2 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
        assert.equal(jsonCalls, 2)
        holdStopRead = true
        await page.waitForSelector('.photo-agent-action:not(:disabled)'); await page.click('.photo-agent-action')
        while (!heldStopRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
        assert.ok(heldStopRead)
        await new Promise(resolve => setTimeout(resolve, 600))
        assert.equal(jsonCalls, 2, 'automatic retries pause while the stop read is pending')
        await heldStopRead()
        if (outcome === 'legacy_resume_busy_stop_fail') {
          await page.waitForFunction(() => document.body.textContent.includes('停止读取失败'))
          await page.waitForSelector('[aria-label="整页识别进度"] .photo-agent-action:not(:disabled)')
          await new Promise(resolve => setTimeout(resolve, 600))
          assert.equal(jsonCalls, 2, 'a failed stop must not resume automatic recognition')
          assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
        } else { await page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]')); assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 2) }
        return
      }
      await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 2)
      assert.equal(jsonCalls, outcome === 'legacy_resume_busy' ? 4 : 3, 'the first retry recognizes both pages after fencing the lost command and a temporary budget conflict')
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
      return
    }
    await page.waitForFunction(() => typeof window.__emitPhotoStream === 'function')
    const command = await page.evaluate(() => window.__photoStreamCommand)
    assert.equal(command.endAcquisition, false); assert.equal(writes.some(path => path.endsWith('/acquisition')), true);
    assert.equal(command.stage, 'photo_transcribe'); assert.ok(command.requestId && command.traceId); assert.notEqual(command.traceId, command.requestId, 'diagnostic attempt identity is independent of the idempotency key')
    if (outcome.startsWith('combined_resume')) {
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForSelector('.collection-capture:not(:disabled)')
      const readsBeforeUpload = batchReads
      if (outcome === 'combined_resume_drop' || outcome === 'combined_resume_lost_upload') {
        await page.evaluate(data => { const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], 'synthetic.png', { type: 'image/png' })); document.querySelector('.photo-study').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: transfer })) }, image.toString('base64'))
      } else {
        await page.click('.collection-capture')
        await page.waitForSelector('.capture-recognize:not(:disabled)')
        await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
        await (await page.$('input[aria-label="选择题图"]')).uploadFile((await import('node:url')).fileURLToPath(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url)))
      }
      if (outcome === 'combined_resume_lost_upload') {
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.includes('重试未完成图片') && !button.disabled))
        await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2)
        assert.ok(batchReads > readsBeforeUpload, 'the authoritative batch read is applied before upload retry')
        await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('重试未完成图片') && !button.disabled).click())
      }
      await page.waitForFunction(() => document.querySelectorAll('.capture-thumbnails button').length === 2)
      await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.click('.capture-recognize')
      await page.waitForFunction(() => window.__photoStreamRuns === 2)
      const retry = await page.evaluate(() => window.__photoStreamCommand)
      assert.notEqual(retry.requestId, command.requestId)
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
      if (outcome === 'combined_resume_lost_upload') { assert.equal(uploadRequestIds.length, 2); assert.equal(uploadRequestIds[0], uploadRequestIds[1], 'upload retry reuses the original receipt identity') }
      if (outcome === 'combined_resume_retry') {
        await page.evaluate(() => window.__endPhotoStream())
        await page.waitForSelector('.recognition-recovery button:not(:disabled)')
        await page.click('.recognition-recovery button')
        await page.waitForFunction(() => window.__photoStreamRuns === 3)
        const third = await page.evaluate(() => window.__photoStreamCommand)
        assert.equal(third.requestId, retry.requestId, 'a later disconnect replays the same command, not a new model request')
        assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
        return
      }
      for (let index = 0; index < 2; index++) {
        if (index) await page.waitForFunction(() => window.__photoStreamRuns === 3)
        const next = await page.evaluate(() => window.__photoStreamCommand), pageId = batch.pages[index].id
        batch.acquisitionStatus = 'ended'; batch.revision++
        batch.pages[index].agent = { status: 'ready', requestId: next.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
        batch.candidates.push({ id: `candidate-${index}`, revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId, questionKey: `q${index}`, questionNo: String(index + 1) }, card: { title: `已保存的题目 ${index + 1}`, type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, decision: 'pending' } })
        await page.evaluate(result => window.__emitPhotoStream('done', result), structuredClone(batch))
      }
      await page.waitForFunction(() => document.querySelectorAll('.candidate-card').length === 2)
      return
    }
    if (outcome === 'stop_ready_race') {
      holdStopRead = true
      await page.waitForSelector('.photo-agent-action:not(:disabled)'); await page.click('.photo-agent-action')
      const deadline = Date.now() + 3000
      while (!heldStopRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
      assert.ok(heldStopRead)
      batch.acquisitionStatus = 'ended'; batch.revision++
      batch.pages[0].agent = { status: 'ready', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
      batch.candidates = [{ id: 'candidate-one', revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId: batch.pages[0].id, questionKey: 'q1', questionNo: '1' }, card: { title: '已完成的题目', type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '说明。' }, decision: 'pending' } }, { id: 'manual-one', revision: 1, selected: true, status: 'located', regions: [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 100, height: 100 } }], wrongQuestionId: null, sessionId: null, source: null, card: null }]
      await page.evaluate(result => window.__emitPhotoStream('done', result), structuredClone(batch))
      await new Promise(resolve => setTimeout(resolve, 250))
      const runs = await page.evaluate(() => window.__photoStreamRuns)
      if (runs > 1) {
        batch.pages[1].agent = { status: 'ready', requestId: 'unexpected', deadlineAt: new Date().toISOString(), message: null }
        await page.evaluate(result => window.__emitPhotoStream('done', result), structuredClone(batch))
        await new Promise(resolve => setTimeout(resolve, 250))
      }
      assert.equal(writes.some(path => path.endsWith('/recognize')), false, 'stop must prevent starting manual candidate recognition even if a second page were to complete')
      assert.equal(runs, 1, 'stop must prevent starting the next page')
      const stopReadResponse = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(batch.id))
      await heldStopRead()
      await stopReadResponse
      await page.waitForFunction(() => !document.querySelector('[aria-label="整页识别进度"]') && document.body.textContent.includes('已完成的题目'))
      await page.waitForSelector('.collection-capture:not(:disabled)')
      assert.equal(writes.some(path => path.endsWith('/transcribe/cancel')), false, 'the obsolete stop cannot cancel the completed page')
      assert.equal(writes.some(path => path.endsWith('/recognize')), false)
      await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === '第 2 页').click())
      await page.waitForSelector('.recognition-recovery button:not(:disabled)')
      await page.click('.recognition-recovery button')
      await page.waitForFunction(() => window.__photoStreamRuns === 2)
      await page.waitForSelector('[aria-label="整页识别进度"] .photo-agent-action:not(:disabled)') // Only the first stop handler's finally can re-enable this control.
      assert.equal(writes.some(path => path.endsWith('/transcribe/cancel')), false)
      assert.match(await page.$eval('body', node => node.textContent), /已完成的题目/)
      return
    }
    if (outcome.startsWith('running_replay')) {
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForSelector('.recognition-recovery button:not(:disabled)')
      await page.click('.recognition-recovery button')
      await page.waitForFunction(() => window.__photoStreamRuns === 2)
      const retry = await page.evaluate(() => window.__photoStreamCommand)
      assert.equal(retry.requestId, command.requestId)
      assert.notEqual(retry.traceId, command.traceId)
      batch.pages[0].agent = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
      if (outcome === 'running_replay_stop') {
        holdStopRead = true
        await page.waitForSelector('.photo-agent-action:not(:disabled)'); await page.click('.photo-agent-action')
        const deadline = Date.now() + 3000
        while (!heldStopRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
        assert.ok(heldStopRead)
      }
      await page.evaluate(result => window.__emitPhotoStream('done', result), { ...structuredClone(batch), transcribeOutcome: 'running' })
      await page.waitForFunction(() => (window.__xiangyangPhotoTimings || []).some(item => item.operation === 'recognition_business_outcome' && item.outcome === 'running'))
      if (outcome === 'running_replay_stop') {
        await heldStopRead()
        await page.waitForFunction(([first, second]) => { const m = window.__xiangyangPhotoTimings || []; return [first, second].every(id => m.some(item => item.operation === 'recognition_business_outcome' && item.traceId === id && item.outcome === 'cancelled')) }, {}, [command.traceId, retry.traceId])
        return
      }
      if (outcome === 'running_replay_takeover' || outcome === 'running_replay_missing') { receiptStatus = outcome === 'running_replay_takeover' ? 'uncertain' : null; batch.pages[0].agent = { ...batch.pages[0].agent, requestId: 'other-run', status: 'ready' } }
      else batch.pages[0].agent.status = 'ready'
      batch.acquisitionStatus = 'ended'; batch.revision++
      batch.candidates = [{ id: 'candidate-one', revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId: batch.pages[0].id, questionKey: 'q1', questionNo: '1' }, card: { title: '已保存的最终题面 2x+3=11', type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, decision: 'pending' } }]
      if (outcome === 'running_replay_removed') { batch.pages = []; batch.candidates = [] }
      await page.waitForFunction(([first, second, finalStatus]) => { const m = window.__xiangyangPhotoTimings || []; return [first, second].every(id => m.some(item => item.operation === 'recognition_business_outcome' && item.traceId === id && item.outcome === finalStatus)) }, {}, [command.traceId, retry.traceId, outcome === 'running_replay_takeover' ? 'uncertain' : outcome === 'running_replay_missing' || outcome === 'running_replay_removed' ? 'unknown' : 'ready'])
      assert.equal(await page.evaluate(() => window.__photoStreamRuns), 2)
      return
    }
    if (outcome === 'conflict') {
      batch.revision++
      await page.evaluate(() => window.__emitPhotoStream('error', { status: 409, message: '内容已更新，请重新加载' }))
      await page.waitForSelector('.recognition-recovery button:not(:disabled)')
      await page.click('.recognition-recovery button')
      await page.waitForFunction(() => window.__photoStreamRuns === 2)
      const retry = await page.evaluate(() => window.__photoStreamCommand)
      assert.notEqual(retry.requestId, command.requestId)
      assert.equal(retry.expectedBatchRevision, batch.revision)
      return
    }
    if (outcome === 'sameframe') {
      const result = structuredClone(batch)
      result.acquisitionStatus = 'ended'; result.revision++
      result.pages[0].agent = { status: 'ready', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
      result.candidates = [{ id: 'candidate-one', revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId: result.pages[0].id, questionKey: 'q1', questionNo: '1' }, card: { title: '已保存的最终题面 2x+3=11', type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, decision: 'pending' } }]
      await page.evaluate(result => window.__emitPhotoPair({ content: '第 1 题\n求 $2x+3=11$ 中的 x。' }, result), result)
      await page.waitForFunction(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success'))
      await page.waitForSelector('.whole-page-review')
      return
    }
    if (outcome === 'overlay') {
      await page.waitForSelector('.image-preview')
    }
    if (outcome === 'partial_overlay') await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const first = document.querySelector('.photo-first-question')
        if (!first) return
        const parent = first.parentElement, overlay = document.createElement('div')
        parent.style.position = 'relative'; overlay.id = 'synthetic-partial-overlay'
        Object.assign(overlay.style, { position: 'absolute', left: `${first.offsetLeft}px`, top: `${first.offsetTop}px`, width: `${first.offsetWidth}px`, height: '20px', background: 'black', zIndex: '999999' })
        parent.appendChild(overlay); observer.disconnect()
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    await page.evaluate(outcome => {
      const first = outcome === 'wide_formula' ? '第 1 题\n计算 $\\text{' + 'W'.repeat(300) + '}$' : outcome === 'long' ? '第 1 题\n' + Array.from({ length: 40 }, (_, index) => `条件 ${index + 1}`).join('\n') : '第 1 题\n求 $2x+3=11$ 中的 x。'
      const rest = outcome === 'multicard' ? '\n\n' + Array.from({ length: 12 }, (_, index) => `第 ${index + 2} 题\n计算 ${index}+1。`).join('\n\n') : ''
      window.__emitPhotoStream('delta', { content: first + rest, first })
    }, outcome)
    await page.waitForSelector('.photo-transcription-preview')
    if (outcome === 'wide_formula') {
      await page.waitForSelector('.photo-first-question .katex')
      await new Promise(resolve => setTimeout(resolve, 300))
      const first = await page.$eval('.photo-first-question', node => ({ scrollWidth: node.scrollWidth, clientWidth: node.clientWidth }))
      assert.ok(first.scrollWidth > first.clientWidth, 'the synthetic formula extends beyond the question container')
      assert.equal(await page.evaluate(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success')), false, 'a clipped formula must not be recorded as fully visible')
      return
    }
    if (outcome === 'long') {
      await new Promise(resolve => setTimeout(resolve, 200))
      assert.equal(await page.evaluate(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success')), false, 'a clipped first question is not recorded as visible')
      return
    }
    if (outcome === 'partial_overlay') {
      await page.waitForSelector('#synthetic-partial-overlay')
      await new Promise(resolve => setTimeout(resolve, 350))
      assert.equal(await page.evaluate(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success')), false, 'partial occlusion must not be recorded as a fully visible question')
      await page.$eval('#synthetic-partial-overlay', node => node.remove())
      await page.waitForFunction(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success'))
    }
    if (outcome === 'multicard') await page.waitForFunction(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success'))
    if (outcome === 'overlay') {
      await new Promise(resolve => setTimeout(resolve, 100))
      assert.equal(await page.evaluate(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success')), false)
      await page.click('.image-preview button')
      await page.waitForFunction(() => (window.__xiangyangPhotoTimings || []).some(metric => metric.operation === 'recognition_first_content' && metric.outcome === 'success'))
    }
    assert.match(await page.$eval('.photo-transcription-preview', node => node.textContent), /完成后可逐题核对/)
    assert.equal(await page.$('.whole-page-review'), null)
    assert.equal(await page.$('.collection-primary:not(:disabled)'), null, 'preview cannot enable collection')
    await page.waitForFunction(() => {
      const node = document.querySelector('.photo-transcription-preview > div')
      if (!node) return false
      const rect = node.getBoundingClientRect(), hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return rect.top >= 0 && rect.bottom <= innerHeight && !!hit && node.contains(hit)
    })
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
    const running = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null }
    if (outcome === 'stop_during_disconnect') {
      holdStopRead = true
      await page.click('.photo-agent-action')
      const deadline = Date.now() + 3000
      while (!heldStopRead && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
      assert.ok(heldStopRead, 'the stop operation is waiting for the batch read')
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForFunction(() => !document.querySelector('.photo-transcription-preview'))
      await heldStopRead()
      await page.waitForFunction(() => document.body.textContent.includes('已停止识别'))
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
      assert.equal(batch.candidates.length, 0)
      return
    }
    if (outcome === 'preclaim_disconnect_stop') {
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForSelector('[aria-label="整页识别进度"] .photo-agent-action:not(:disabled)')
      if (width >= 1024) {
        await page.waitForFunction(() => !document.querySelector('.capture-progress'))
        const crop = await page.evaluate(() => { const button = [...document.querySelectorAll('button')].find(node => node.textContent.trim() === '框选单题'); return button ? { present: true, disabled: button.disabled } : { present: false } })
        assert.ok(!crop.present || crop.disabled, 'uncertain recognition never exposes an enabled crop entry')
        assert.equal(writes.some(path => path.endsWith('/recognize') || path.endsWith('/candidates')), false)
      }
      await new Promise(resolve => setTimeout(resolve, 1000))
      assert.equal(writes.filter(path => path.endsWith('/presentation')).length, 0, 'view position does not advance the batch while the request is uncertain')
      await page.click('[aria-label="整页识别进度"] .photo-agent-action')
      await page.waitForFunction(() => document.body.textContent.includes('已停止识别'))
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1)
      assert.equal(await page.evaluate(() => window.__photoStreamRuns), 1)
      return
    }
    if (outcome === 'preclaim_cancel') {
      await page.click('.photo-agent-action')
      await page.waitForFunction(() => document.body.textContent.includes('已停止识别'))
      assert.equal(writes.filter(path => path.endsWith('/transcribe/cancel')).length, 1, 'the server receives cancellation before the run registers')
      assert.equal(batch.pages[0].agent, undefined)
      assert.equal(batch.candidates.length, 0)
      return
    }
    if (!outcome.startsWith('preclaim')) batch.pages[0].agent = running
    const result = structuredClone(batch)
    result.pages[0].agent = { ...running }
    result.acquisitionStatus = 'ended'; result.pages[0].agent.status = 'ready'; result.revision++
    result.candidates = [{ id: 'candidate-one', revision: 1, selected: true, status: 'source_ready', regions: [], wrongQuestionId: null, sessionId: null, error: null, verification: null, source: { kind: 'whole_page', pageId: batch.pages[0].id, questionKey: 'q1', questionNo: '1' }, card: { title: '已保存的最终题面 2x+3=11', type: 'fill_blank', subject: '数学', userAnswer: '5', options: [] }, review: { model: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, current: { verdict: 'wrong', correctAnswer: '4', analysis: '移项后除以2。' }, decision: 'pending' } }]
    if (outcome === 'disconnect' || outcome === 'preclaim' || outcome === 'preclaim_ready_race') {
      if (outcome === 'preclaim_ready_race') lateResult = result
      await page.evaluate(() => window.__endPhotoStream())
      await page.waitForFunction(() => !document.querySelector('.photo-transcription-preview'))
      assert.equal(await page.$('.whole-page-review'), null)
      if (outcome === 'preclaim') { await new Promise(resolve => setTimeout(resolve, 1200)); batch.pages[0].agent = running; await new Promise(resolve => setTimeout(resolve, 1200)) }
      if (outcome !== 'preclaim_ready_race') Object.assign(batch, result)
      await page.waitForSelector('.whole-page-review')
      assert.match(await page.$eval('.whole-page-review', node => node.textContent), /已保存的最终题面/, 'the page recovers the authoritative saved snapshot')
      assert.equal(await page.evaluate(() => window.__photoStreamRuns), 1, 'recovery must not trigger another model request')
    } else {
      if (outcome === 'identity') await page.evaluate(() => localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 202, activeRole: 'student' }))}.signature`))
      Object.assign(batch, result)
      await page.evaluate(result => window.__emitPhotoStream('done', result), result)
      await page.waitForFunction(() => !document.querySelector('.photo-transcription-preview'))
      if (outcome !== 'identity') { await page.waitForSelector('.whole-page-review'); assert.match(await page.$eval('.whole-page-review', node => node.textContent), /已保存的最终题面/) }
      else assert.equal(await page.$('.whole-page-review'), null, 'late saved snapshot cannot cross an account change')
    }
    assert.ok(!writes.some(path => /\/(collect|save)$/.test(path)))
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})

async function installIncrementalStream(page) {
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`)
    localStorage.setItem('xy-role', 'student')
    const native = window.fetch
    window.fetch = (input, init) => {
      if (!String(input).endsWith('/transcribe/incremental-stream')) return native(input, init)
      window.__incrementalCommand = JSON.parse(init.body)
      window.__incrementalRuns = (window.__incrementalRuns || 0) + 1
      return Promise.resolve(new Response(new ReadableStream({ start(controller) { window.__incrementalEvent = (event, value) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)) } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } }))
    }
  })
}

test('desktop teaching coalesces candidate reads and renders done before a stale read returns', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), errors = [], reads = []
  const batchId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', pageId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a114'
  const firstId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', secondId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a116'
  const batch = { id: batchId, revision: 1, contractVersion: 3, mode: 'teacher', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', pages: [{ id: pageId, order: 0, width: 1024, height: 1536 }], candidates: [] }
  const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
  const candidate = (id, number) => ({
    id, revision: 1, status: 'needs_review', selected: false, wrongQuestionId: null, error: null, regions: [],
    source: { kind: 'whole_page', pageId, questionKey: `q${number}`, questionNo: String(number) },
    card: { title: `预览题面 ${number}`, type: 'fill_blank', subject: '数学', userAnswer: '', options: [] },
    recognitionEvidence: { complete: false, missing: [], answerStatus: 'blank', source: 'image' },
    review: { model: assessment, current: assessment, decision: 'pending' },
  })
  const notify = (...ids) => page.evaluate(ids => {
    for (const candidateId of ids) window.__incrementalEvent('delta', { content: '', candidateId })
  }, ids)
  const batchRead = request => request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/batches/' + batchId)
  try {
    await page.setViewport({ width: 1440, height: 900 })
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => errors.push(error.message))
    await installIncrementalStream(page)
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
      if (path.endsWith('/presentation')) { batch.viewState = JSON.parse(request.postData()).viewState; batch.revision++; return void reply(batch) }
      if (batchRead(request)) {
        if (!batch.pages[0].agent) return void reply(batch)
        const snapshot = structuredClone(batch)
        reads.push(() => reply(snapshot))
        if (reads.length === 1 || reads.length === 3) return
        return void reply(snapshot)
      }
      if (path.startsWith('/api/student/photo-study/') && request.method() !== 'GET') errors.push(`unexpected request: ${path}`)
      return void reply([])
    })
    await page.goto(`${base}/student/photo-study?mode=teacher&flow=incremental&batch=${batchId}`, { waitUntil: 'domcontentloaded' })
    await page.waitForNetworkIdle({ idleTime: 100 })
    const recognize = await page.waitForFunction(() => [...document.querySelectorAll('.original-panel button:not(:disabled)')].find(button => button.textContent.trim() === '识别题目'))
    await recognize.asElement().click()
    await page.waitForFunction(() => !!window.__incrementalCommand)
    const requestId = await page.evaluate(() => window.__incrementalCommand.requestId)
    const agent = batch.pages[0].agent = { status: 'running', requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null, visibleCandidateIds: [firstId] }
    batch.candidates.push(candidate(firstId, 1)); batch.revision++
    await Promise.all([page.waitForRequest(batchRead), notify(firstId)])
    batch.candidates.push(candidate(secondId, 2)); agent.visibleCandidateIds.push(secondId); batch.revision++
    await notify(secondId, firstId, secondId, secondId)
    await page.waitForNetworkIdle({ concurrency: 1, idleTime: 100 })
    assert.equal(reads.length, 1, 'the burst cannot start parallel batch reads')
    await reads[0]()
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.waitForNetworkIdle({ concurrency: 1, idleTime: 100 })
    assert.equal(reads.length, 2, 'one trailing read reveals the second candidate before done')
    assert.ok(await page.$('[aria-label="整页识别进度"]'))
    assert.equal(await page.$('.start-learning:not(:disabled)'), null, 'previews cannot start a session')

    await Promise.all([page.waitForRequest(batchRead), notify(firstId)])
    await notify(secondId, firstId)
    agent.status = 'ready'; batch.revision++
    for (const item of batch.candidates) { item.revision++; item.recognitionEvidence.complete = true; item.card.title = `最终题面 ${item.source.questionNo}` }
    await page.evaluate(value => window.__incrementalEvent('done', value), { ...batch, transcribeOutcome: 'ready' })
    await page.waitForSelector('.desktop-record .start-learning:not(:disabled)')
    assert.match(await page.$eval('.desktop-record .title', node => node.textContent), /最终题面\s*1/)
    const [late] = await Promise.all([page.waitForResponse(response => batchRead(response.request())), reads[2]()])
    assert.equal((await late.json()).data.pages[0].agent.status, 'running', 'the browser received the earlier, provisional snapshot')
    await page.waitForNetworkIdle({ idleTime: 100 })
    assert.equal(reads.length, 3, 'done discards the pending refresh')
    assert.equal(await page.$('[aria-label="整页识别进度"]'), null)
    assert.match(await page.$eval('.desktop-record .title', node => node.textContent), /最终题面\s*1/)
    assert.ok(await page.$('.desktop-record .start-learning:not(:disabled)'))
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})

test('desktop incremental candidate can be recorded while later questions are still streaming', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), errors = []
  const batchId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', pageId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a114', firstId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', secondId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a116'
  const batch = { id: batchId, revision: 1, contractVersion: 3, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'ended', status: 'draft', targetNotebookId: null, pages: [{ id: pageId, order: 0, width: 1024, height: 1536 }], candidates: [] }
  const card = { title: '第一道题', type: 'fill_blank', subject: '数学', userAnswer: '', options: [] }
  const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
  const correctedId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a118'
  const editRequests = [], recordRequests = []
  let failReselect = true, heldRecord, retiredOriginal
  await page.setViewport({ width: 1440, height: 900 }); page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message))
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? void dialog.accept() : void dialog.dismiss())
  await installIncrementalStream(page)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
    if (path.endsWith('/record')) { recordRequests.push(path.split('/').at(-2)); if (path.includes(secondId)) { heldRecord = request; return }; batch.candidates[0].savedQuestionId = firstId; batch.candidates[0].status = 'collected'; batch.candidates[0].revision++; batch.revision++; return void reply({ candidateId: firstId, savedQuestionId: firstId }) }
    if (path.endsWith('/edit-answer')) {
      const id = path.split('/').at(-2), command = JSON.parse(request.postData())
      const item = batch.candidates.find(candidate => candidate.id === id)
      const agent = batch.pages[0].agent
      editRequests.push({ id, answer: command.answer, confirmed: command.confirmProtectedRevision, status: agent.status })
      if (!item || (item.savedQuestionId ? command.confirmProtectedRevision !== true || agent.status === 'running' : command.confirmProtectedRevision !== undefined)) {
        return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '作答修改请求不符合候选当前状态' }) })
      }
      if (item.savedQuestionId) {
        retiredOriginal = { ...item, status: 'superseded', lineage: { successorIds: [correctedId] } }
        const successor = { ...item, id: correctedId, revision: 1, card: { ...item.card, userAnswer: command.answer },
          recognitionEvidence: { ...item.recognitionEvidence, source: 'user', answerStatus: 'readable' },
          savedQuestionId: null, status: 'needs_review', revisionNeedsReview: true, lineage: { predecessorIds: [id] } }
        batch.candidates = batch.candidates.map(candidate => candidate.id === id ? successor : candidate)
        agent.visibleCandidateIds = agent.visibleCandidateIds.map(candidateId => candidateId === id ? correctedId : candidateId)
      } else {
        item.card.userAnswer = command.answer
        item.recognitionEvidence = { ...item.recognitionEvidence, source: 'user', answerStatus: 'readable' }
        item.revision++
      }
      batch.revision++
      return void reply(batch)
    }
    if (path.endsWith('/transcribe/cancel')) { batch.pages[0].agent.status = 'cancelled'; batch.revision++; return void reply({ ...batch, transcribeCancelled: true, transcribeOutcome: 'cancelled' }) }
    if (path.endsWith('/reselect')) { if (failReselect) { failReselect = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '重选失败' }) }) }; batch.pages[0].agent = null; batch.candidates = batch.candidates.filter(item => item.savedQuestionId || item.recognitionEvidence?.source === 'user'); batch.revision++; return void reply(batch) }
    if (path.endsWith('/presentation')) { batch.revision++; return void reply(batch) }
    if (path.endsWith(batchId)) return void reply(batch)
    return void reply([])
  })
  try {
    await page.goto(`${base}/student/photo-study?mode=collect&flow=incremental&batch=${batchId}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[aria-label="整页识别失败"] button:not(:disabled)')
    await page.click('[aria-label="整页识别失败"] button')
    await page.waitForFunction(() => typeof window.__incrementalEvent === 'function')
    const command = await page.evaluate(() => window.__incrementalCommand)
    batch.pages[0].agent = { status: 'running', requestId: command.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null, visibleCandidateIds: [firstId] }
    batch.revision++
    batch.candidates.push({ id: firstId, revision: 1, selected: false, status: 'needs_review', regions: [{ pageId, rect: { x: 50, y: 100, width: 900, height: 120 } }], wrongQuestionId: null, savedQuestionId: null, sessionId: null, error: null, verification: null, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, source: { kind: 'whole_page', pageId, questionKey: 'q1', questionNo: '1' }, card: { ...card, userAnswer: '4' }, review: { model: assessment, current: assessment, decision: 'pending' } })
    batch.pages[0].agent.questionFrames = [{ candidateId: firstId, regions: structuredClone(batch.candidates[0].regions) }]
    batch.revision++
    await page.evaluate(id => window.__incrementalEvent('delta', { content: '', candidateId: id }), firstId)
    await page.waitForSelector('[aria-label="识别结果"] .record:not(:disabled)')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.textContent.trim()), '加入错题本')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record-target', node => node.textContent.trim()), '错题本：总错题本')
    await page.click('[aria-label="识别结果"] .record')
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果"] .record')?.textContent.trim() === '已录入').catch(async error => { throw new Error(`${error.message}; panel=${await page.$eval('[aria-label="识别结果"]', node => node.textContent)}; batch=${JSON.stringify(batch)}`) })
    assert.equal(await page.$eval('[aria-label="识别结果"] .record-subject', node => node.textContent.trim()), '学科：数学')
    assert.equal(batch.pages[0].agent.status, 'running', 'recording did not require the stream to finish')
    assert.equal(await page.$eval('[aria-label="识别结果"] .edit', button => button.disabled && button.textContent.trim() === '纠正原作答'), true)
    await page.click('[aria-label="识别结果"] .edit')
    assert.equal(await page.$('.edit-form'), null, 'a streamed recorded question cannot open the edit form')
    assert.deepEqual(editRequests, [])
    assert.equal(batch.candidates[0].card.userAnswer, '4')
    batch.candidates.push({ ...structuredClone(batch.candidates[0]), id: secondId, revision: 1, status: 'needs_review', savedQuestionId: null, possibleDuplicate: true, regions: [{ pageId, rect: { x: 50, y: 250, width: 900, height: 120 } }], source: { kind: 'whole_page', pageId, questionKey: 'q2', questionNo: '2' }, card: { ...card, type: 'single_choice', title: '第二道题\nA. {1/2}\nB. {0, 1/2}\nC. {0, 1/4}\nD. {1/4}', options: [{ label: 'A', content: '{1/2}' }, { label: 'B', content: '{0, 1/2}' }, { label: 'C', content: '{0, 1/4}' }, { label: 'D', content: '{1/4}' }] } })
    batch.pages[0].agent.questionFrames.push({ candidateId: secondId, regions: structuredClone(batch.candidates[1].regions) })
    batch.revision++
    batch.pages[0].agent.visibleCandidateIds.push(secondId)
    await page.evaluate(id => window.__incrementalEvent('delta', { content: '', candidateId: id }), secondId)
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    assert.match(await page.$eval('[aria-label="识别结果"] .title', node => node.textContent), /第二道题/)
    assert.doesNotMatch(await page.$eval('[aria-label="识别结果"] .title', node => node.textContent), /A\./, 'duplicated embedded options are not displayed twice')
    assert.equal(await page.$$eval('[aria-label="识别结果"] .option', nodes => nodes.length), 4)
    assert.match(batch.candidates[1].card.title, /A\./, 'display projection does not modify the saved model data')
    assert.match(await page.$eval('[aria-label="识别结果"] .duplicate-hint', node => node.textContent), /可能与已录入题重复/)
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.disabled), false, 'duplicate hint never prevents recording')
    assert.equal(await page.$eval('[aria-label="选择第 2 题"]', node => node.classList.contains('active')), true)
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', input => { input.value = '未保存的作答'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    assert.equal(await page.$eval('[aria-label="切换题目"] button[aria-label="第 1 题"]', button => button.disabled), true)
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.disabled), true)
    assert.equal(await page.$eval('.edit-form input', input => input.value), '未保存的作答')
    await page.click('.edit-form button[type=button]')
    const thirdId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a117'
    batch.candidates.push({ ...structuredClone(batch.candidates[1]), id: thirdId, source: { kind: 'whole_page', pageId, questionKey: 'q3', questionNo: '3' }, card: { ...card, title: '第三道题' } })
    batch.pages[0].agent.visibleCandidateIds.push(thirdId); batch.revision++
    await page.evaluate(id => window.__incrementalEvent('delta', { content: '', candidateId: id }), thirdId)
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 3 题"]')
    await page.click('[aria-label="识别结果"] .record')
    while (!heldRecord) await new Promise(resolve => setTimeout(resolve, 10))
    await page.click('[aria-label="切换题目"] button[aria-label="第 3 题"]')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.disabled && button.textContent.trim() === '请稍候'), true)
    await heldRecord.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: '录入失败，请重试' }) })
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.waitForSelector('[aria-label="识别结果"] [role="alert"]')
    assert.equal(await page.$('[aria-label="识别结果"] .record-subject'), null, 'failed recording has no saved subject receipt')
    await page.click('[aria-label="选择第 1 题"]')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', node => node.textContent.trim()), '已录入')
    assert.equal(await page.$('[aria-label="识别结果"] [role="alert"]'), null, 'another question does not inherit the failed record error')
    await page.click('[aria-label="切换题目"] button[aria-label="第 2 题"]')
    await page.waitForSelector('[aria-label="识别结果"] .edit:not(:disabled)')
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', input => { input.value = '7'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.edit-form button[type=submit]')
    await page.waitForFunction(() => !document.querySelector('.edit-form') && /原作答\s*7/.test(document.querySelector('[aria-label="识别结果"] .answer')?.textContent || ''))
    assert.deepEqual(editRequests, [{ id: secondId, answer: '7', confirmed: undefined, status: 'running' }])
    for (const viewport of [{ width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
      await page.setViewport(viewport)
      const layout = await page.evaluate(() => {
        const image = document.querySelector('[aria-label="识别范围"] img').getBoundingClientRect()
        const card = document.querySelector('[aria-label="识别结果"] .card').getBoundingClientRect()
        const nav = document.querySelector('[aria-label="切换题目"]').getBoundingClientRect()
        return { image: { left: image.left, right: image.right, bottom: image.bottom }, card: { left: card.left, right: card.right, bottom: card.bottom }, nav: { top: nav.top, bottom: nav.bottom }, width: document.documentElement.scrollWidth, viewport: innerWidth, height: innerHeight }
      })
      assert.ok(layout.image.right < layout.card.left, `image and card should be side by side: ${JSON.stringify(layout)}`)
      assert.ok(layout.card.bottom <= layout.height && layout.image.bottom <= layout.height && layout.nav.top >= 0, `main controls should fit on screen: ${JSON.stringify(layout)}`)
      assert.ok(layout.width <= layout.viewport, `no horizontal page overflow: ${JSON.stringify(layout)}`)
    }
    const frame = await page.$('[aria-label="识别范围"] .selection'), corner = await frame.$('.br')
    const box = await frame.boundingBox(), handle = await corner.boundingBox()
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
    await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.35, { steps: 8 }); await page.mouse.up()
    await page.waitForSelector('[aria-label="识别范围"] [role="alert"]')
    assert.equal(await page.$('[aria-label="整页识别未完成"]'), null, 'range failure is not duplicated as a cancelled recognition warning')
    assert.equal(await page.$('.notice.error[role="alert"]'), null, 'intentional cancellation is not displayed as a second error')
    assert.equal(await frame.evaluate(node => node.style.height), '100%', 'failed range change restores the authoritative selection')
    await corner.evaluate(node => node.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
    const restored = await frame.boundingBox(), restoredHandle = await corner.boundingBox()
    await page.mouse.move(restoredHandle.x + restoredHandle.width / 2, restoredHandle.y + restoredHandle.height / 2)
    await page.mouse.down(); await page.mouse.move(restored.x + restored.width * 0.9, restored.y + restored.height * 0.35, { steps: 8 }); await page.mouse.up()
    await page.waitForFunction(() => window.__incrementalRuns === 2).catch(async error => { throw new Error(`${error.message}; selection=${await frame.evaluate(node => node.getAttribute('style'))}; page=${(await page.$eval('main', node => node.innerText)).slice(0, 2000)}; batch=${JSON.stringify(batch)}`) })
    const narrowed = await page.evaluate(() => window.__incrementalCommand.region)
    assert.ok(narrowed && narrowed.height < 1536 && narrowed.width <= 1024, JSON.stringify(narrowed))
    assert.equal(batch.candidates.length, 2, 'changing scope retains the recorded question and user-edited draft')
    assert.equal(batch.candidates[0].savedQuestionId, firstId)
    await page.waitForSelector('[aria-label="此前编辑的题"] button')
    await page.click('[aria-label="此前编辑的题"] button')
    await page.click('[aria-label="此前编辑的题"] button[aria-pressed]')
    assert.match(await page.$eval('[aria-label="识别结果"] .card-head', node => node.textContent), /此前编辑/)
    assert.match(await page.$eval('[aria-label="识别结果"] .answer', node => node.textContent), /原作答\s*7/)
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.disabled), false, 'an earlier edited question remains recordable')
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', input => { input.value = '保留草稿'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    assert.equal(await page.$eval('[aria-label="此前编辑的题"] button', button => button.disabled), true, 'cannot collapse an unsaved edit')
    assert.equal(await page.$eval('.edit-form input', input => input.value), '保留草稿')
    await page.click('.edit-form button[type=button]')
    batch.pages[0].agent = { status: 'running', requestId: (await page.evaluate(() => window.__incrementalCommand)).requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null, visibleCandidateIds: [] }
    const secondFrame = await page.$('[aria-label="识别范围"] .selection'), secondCorner = await secondFrame.$('.br')
    const secondBox = await secondFrame.boundingBox(), secondHandle = await secondCorner.boundingBox()
    await page.mouse.move(secondHandle.x + secondHandle.width / 2, secondHandle.y + secondHandle.height / 2)
    await page.mouse.down(); await page.mouse.move(secondBox.x + secondBox.width * 0.8, secondBox.y + secondBox.height * 0.8, { steps: 8 }); await page.mouse.up()
    await page.waitForFunction(() => window.__incrementalRuns === 3)
    const narrower = await page.evaluate(() => window.__incrementalCommand.region)
    assert.ok(narrower.height < narrowed.height, 'selection remains adjustable while the replacement recognition is running')
    const original = structuredClone(batch.candidates.find(candidate => candidate.id === firstId))
    const finalRun = await page.evaluate(() => window.__incrementalCommand)
    batch.pages[0].agent = { status: 'ready', requestId: finalRun.requestId, deadlineAt: new Date(Date.now() + 45000).toISOString(), message: null, visibleCandidateIds: [firstId] }
    batch.revision++
    await page.evaluate(value => window.__incrementalEvent('done', value), batch)
    await page.waitForSelector('[aria-label="切换题目"] button[aria-label="第 1 题"]')
    await page.click('[aria-label="切换题目"] button[aria-label="第 1 题"]')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[aria-label="识别结果"] .record-subject')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record-subject', node => node.textContent.trim()), '学科：数学')
    assert.equal(await page.$eval('[aria-label="识别结果"] .record', button => button.disabled), true)
    assert.deepEqual(recordRequests, [firstId, secondId], 'reloading the saved question does not record it again')
    await page.waitForSelector('[aria-label="识别结果"] .edit:not(:disabled)')
    await page.waitForSelector('[aria-label="识别范围"] img')

    const readOriginalImage = () => page.$eval('[aria-label="识别范围"] img', async img => {
      const bytes = await (await fetch(img.src)).arrayBuffer()
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
    })
    const originalImage = await readOriginalImage()
    await page.click('[aria-label="识别结果"] .edit')
    await page.$eval('.edit-form input', input => { input.value = '9'; input.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.click('.edit-form button[type=submit]')
    await page.waitForSelector('.el-message-box', { visible: true })
    assert.match(await page.$eval('.el-message-box', node => node.textContent), /旧版作答与原图会保留/)
    assert.equal(editRequests.length, 1, 'request is withheld until the confirmation is accepted')
    const confirm = await page.waitForFunction(() => [...document.querySelectorAll('.el-message-box button')].find(button => button.textContent.trim() === '确认纠正，建立新版本'))
    await confirm.asElement().click()
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果"] .record')?.textContent.trim() === '核对并录入')
    assert.deepEqual(editRequests[1], { id: firstId, answer: '9', confirmed: true, status: 'ready' })
    assert.equal(editRequests.length, 2)
    assert.equal(retiredOriginal.card.userAnswer, '4')
    assert.deepEqual(retiredOriginal.source, original.source)
    assert.deepEqual(retiredOriginal.regions, original.regions)
    const successor = batch.candidates.find(candidate => candidate.id === correctedId)
    assert.deepEqual(successor.lineage.predecessorIds, [firstId])
    assert.equal(successor.savedQuestionId, null)
    assert.deepEqual(successor.source, original.source)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('[aria-label="识别结果"] .record')?.textContent.trim() === '核对并录入'
      && /原作答\s*9/.test(document.querySelector('[aria-label="识别结果"] .answer')?.textContent || ''))
    await page.waitForSelector('[aria-label="识别范围"] img')
    assert.deepEqual(await readOriginalImage(), originalImage)
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})
