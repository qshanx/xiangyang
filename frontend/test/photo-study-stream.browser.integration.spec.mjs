import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const scenarios = ['1', 'combined'].flatMap(mode => [1024, 1440].flatMap(width => ['done', 'disconnect', 'identity'].map(outcome => ({ mode, width, outcome }))))
scenarios.push({ mode: 'combined', width: 1440, outcome: 'wide_formula' }, { mode: 'combined', width: 1440, outcome: 'partial_overlay' }, { mode: 'combined', width: 1440, outcome: 'preclaim_disconnect_stop' }, { mode: 'combined', width: 1440, outcome: 'preclaim' }, { mode: 'combined', width: 1440, outcome: 'preclaim_ready_race' }, { mode: 'combined', width: 1440, outcome: 'preclaim_cancel' }, { mode: 'combined', width: 1440, outcome: 'preclaim_disconnect_stop' }, { mode: 'combined', width: 1440, outcome: 'conflict' }, { mode: 'combined', width: 1440, outcome: 'overlay' }, { mode: 'combined', width: 1440, outcome: 'sameframe' }, { mode: 'combined', width: 1440, outcome: 'multicard' }, { mode: 'combined', width: 1440, outcome: 'long' }, { mode: 'combined', width: 1440, outcome: 'running_replay' }, { mode: 'combined', width: 1440, outcome: 'running_replay_takeover' }, { mode: 'combined', width: 1440, outcome: 'running_replay_missing' }, { mode: 'combined', width: 1440, outcome: 'running_replay_removed' }, { mode: 'combined', width: 1440, outcome: 'stop_during_disconnect' }, { mode: 'off', width: 1440, outcome: 'legacy_resume' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy' }, { mode: 'combined', width: 1440, outcome: 'combined_resume' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_retry' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_drop' }, { mode: 'off', width: 1440, outcome: 'legacy_stop_hung' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy_stop' }, { mode: 'off', width: 1440, outcome: 'legacy_resume_busy_stop_fail' }, { mode: 'combined', width: 1440, outcome: 'combined_resume_lost_upload' }, { mode: 'combined', width: 1440, outcome: 'stop_ready_race' }, { mode: 'combined', width: 1440, outcome: 'running_replay_stop' })
for (const { mode, width, outcome } of scenarios) test(`photo stream previews remain provisional and owned: ${mode} ${width}px ${outcome}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const image = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), errors = [], writes = []
  let receiptStatus = null, holdStopRead = false, heldStopRead, heldJson, heldAcquisition, lateResult, jsonCalls = 0, uploadCalls = 0, batchReads = 0
  const uploadRequestIds = []
  page.setDefaultTimeout(8000); await page.setViewport({ width, height: 900, hasTouch: width < 769 })
  const batch = { id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', acquisitionStatus: 'collecting', status: 'draft', pages: [{ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a114', order: 0, width: 1024, height: 1536 }], candidates: [] }
  if (outcome === 'stop_ready_race') batch.pages.push({ id: 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', order: 1, width: 1024, height: 1536 })
  page.on('pageerror', error => errors.push(error.message))
  await page.evaluateOnNewDocument(mode => {
    localStorage.setItem('xy-token', `test.${btoa(JSON.stringify({ sub: 101, activeRole: 'student' }))}.signature`)
    localStorage.setItem('xy-role', 'student'); sessionStorage.setItem('xy-photo-stream-preview', mode); sessionStorage.setItem('xy-photo-timing', '1')
    const native = window.fetch
    window.fetch = (input, init) => {
      if (!String(input).endsWith('/transcribe/stream')) return native(input, init)
      window.__photoStreamRuns = (window.__photoStreamRuns || 0) + 1
      window.__photoStreamCommand = JSON.parse(init.body)
      const body = new ReadableStream({ start(controller) {
        window.__emitPhotoStream = (event, value) => controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`))
        window.__endPhotoStream = () => controller.close()
        window.__emitPhotoPair = (first, final) => controller.enqueue(new TextEncoder().encode(`event: delta\ndata: ${JSON.stringify(first)}\n\nevent: done\ndata: ${JSON.stringify(final)}\n\n`))
      } })
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }))
    }
  }, mode)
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
    if (request.method() === 'GET' && path.endsWith(batch.id)) batchReads++
    if (holdStopRead && request.method() === 'GET' && path.endsWith(batch.id)) { holdStopRead = false; heldStopRead = () => outcome === 'legacy_resume_busy_stop_fail' ? request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '停止读取失败' }) }) : reply(batch); return }
    if (path.endsWith('/presentation') || path.endsWith(batch.id)) return void reply(batch)
    return void reply([])
  })
  try {
    await page.goto(`${base}/student/photo-study?mode=collect&batch=${batch.id}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.capture-recognize:not(:disabled)'); await page.click('.capture-recognize')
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
