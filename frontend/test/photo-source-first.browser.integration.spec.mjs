import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const image = readFileSync(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
const sessionId = '11111111-1111-4111-8111-111111111111'
const options = { skip: !base || !chrome, timeout: 30_000 }

function sourceBatch(id = 'source-a', mode = 'teacher') {
  return { id, revision: 3, contractVersion: 2, acquisitionStatus: 'ended', mode, collectionStyle: 'batch', targetNotebookId: 7, status: 'draft', modelBudget: { busy: true, paused: false }, pages: [{ id: `${id}-page`, order: 0, width: 1024, height: 1536 }], candidates: [{ id: `${id}-candidate`, revision: 2, status: 'source_ready', referenceStatus: 'pending', selected: true, error: null, wrongQuestionId: null, regions: [{ pageId: `${id}-page`, role: 'stem', rect: { x: 100, y: 200, width: 800, height: 420 } }], card: { title: `题目 ${id}：解方程 $x+3=8$`, type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'blank', source: 'image' } }] }
}
async function withSourcePage(mode, run) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
  const batch = sourceBatch('source-a', mode), other = sourceBatch('source-b', mode)
  other.candidates[0].referenceStatus = 'ready'; other.candidates[0].referenceAnswer = { value: '5', source: 'model_reference' }
  const state = { batch, other, calls: [], errors: [], reads: 0, heldReads: [], holdReads: false, teacher: null }
  const candidate = batch.candidates[0]
  state.ready = () => { candidate.referenceStatus = 'ready'; candidate.referenceAnswer = { value: '5', source: 'model_reference' }; batch.modelBudget.busy = false }
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'source-first-fixture'); localStorage.setItem('xy-role', 'student') })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      try {
        if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
        if (path.endsWith('/wrong-question-notebooks')) return void reply([{ id: 7, name: '数学', count: 0 }])
        if (request.method() === 'GET' && path === '/api/student/photo-study/draft') return void reply(null)
        if (path.endsWith('/image') || path.endsWith('/source-image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
        if (request.method() === 'GET' && path.endsWith(`/batches/${batch.id}`)) {
          state.reads++
          if (state.holdReads) { const snapshot = structuredClone(batch); state.heldReads.push(() => reply(snapshot)); return }
          return void reply(batch)
        }
        if (request.method() === 'GET' && path.endsWith(`/batches/${other.id}`)) return void reply(other)
        if (path.endsWith('/presentation')) { const body = JSON.parse(request.postData()); batch.viewState = body.viewState; batch.revision++; return void reply(batch) }
        if (path.endsWith('/verify')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
          assert.equal(body.verification.complete, true); assert.equal(body.verification.structureConfirmed, true)
          state.calls.push('verify'); candidate.verification = body.verification; candidate.revision++; batch.revision++
          return void reply(batch)
        }
        if (path.endsWith('/teacher')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.expectedRevision, candidate.revision); assert.equal(body.expectedBatchRevision, batch.revision)
          assert.ok(candidate.verification?.complete); state.calls.push('teacher')
          state.teacher = () => { state.ready(); candidate.sessionId = sessionId; return reply({ sessionId, wrongQuestionId: null }) }
          return
        }
        if (request.method() === 'PATCH' && path.includes('/candidates/')) {
          const body = JSON.parse(request.postData()), before = candidate.card, next = body.patch.card
          assert.equal(body.expectedRevision, candidate.revision); state.calls.push('patch')
          Object.assign(candidate, body.patch); candidate.verification = null; candidate.revision++; batch.revision++
          if (next && JSON.stringify([next.title, next.type, next.options]) !== JSON.stringify([before.title, before.type, before.options])) { candidate.status = 'located'; candidate.referenceStatus = undefined; candidate.referenceAnswer = null; candidate.recognitionEvidence = null }
          return void reply(batch)
        }
        if (path.endsWith('/recognize')) {
          assert.equal(JSON.parse(request.postData()).expectedRevision, candidate.revision)
          state.calls.push('recognize'); Object.assign(candidate, { status: 'source_ready', referenceStatus: 'pending', recognitionEvidence: { complete: true, missing: [], answerStatus: candidate.card.userAnswer ? 'readable' : 'blank', source: 'user' } }); candidate.revision++; batch.revision++
          return void reply(candidate)
        }
        if (path.endsWith('/collect')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.expectedBatchRevision, batch.revision); assert.deepEqual(body.candidates, [{ id: candidate.id, expectedRevision: candidate.revision }]); assert.ok(candidate.verification?.complete)
          state.calls.push('collect'); state.referenceAtCollect = candidate.referenceStatus
          state.collection = (succeeded = true) => {
            if (!succeeded) { candidate.referenceStatus = 'failed'; candidate.error = '参考解答失败，请重试识别。'; batch.modelBudget.busy = false; return reply([{ candidateId: candidate.id, wrongQuestionId: null, error: candidate.error }]) }
            state.ready(); candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.revision++; batch.status = 'completed'
            return reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }])
          }
          if (!state.holdCollection) return void state.collection()
          return
        }
        if (path.endsWith('/coaching')) return void reply({ sessionId, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: true }, learningMap: { content: '两边同时减去 3，得到 x=5。' }, messages: [] })
        if (path.endsWith('/voice-input/availability')) return void reply({ enabled: false })
        if (path === '/api/student/photo-study/saved-questions' && request.method() === 'GET') return reply([])
        if (path.startsWith('/api/student/photo-study/')) assert.fail(`unexpected photo request ${request.method()} ${path}`)
        return void reply([])
      } catch (error) { state.errors.push(error.message); return void request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: error.message }) }) }
    })
    await page.goto(`${base}/student/photo-study?mode=${mode}&batch=${batch.id}&candidate=${candidate.id}`)
    await page.waitForSelector('.batch-review .candidate-detail')
    await run(page, state)
    assert.deepEqual(state.errors, [])
  } finally { await browser.close() }
}
async function waitUntil(predicate, message) {
  const until = Date.now() + 8000
  while (!predicate() && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20))
  assert.ok(predicate(), message)
}
async function input(page, selector, value) {
  await page.$eval(selector, (element, text) => { element.value = text; element.dispatchEvent(new Event('input', { bubbles: true })) }, value)
}

test('pending source can be checked immediately and keeps original loading while teacher waits', options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    await page.waitForSelector('.verification button.primary:not(:disabled)')
    assert.match(await page.$eval('.manual-question', el => el.textContent), /解方程/)
    await page.click('.verification button.primary')
    await waitUntil(() => state.teacher, 'teacher request must start while the reference is pending')
    assert.deepEqual(state.calls, ['verify', 'teacher'])
    assert.equal(state.batch.candidates[0].referenceStatus, 'pending')
    assert.equal(await page.$eval('.verification button.primary', el => el.disabled), true)
    assert.ok(await page.$('.capture-wait[role=status]'))
    assert.equal(new URL(page.url()).pathname, '/student/photo-study')
    const reads = state.reads
    await new Promise(resolve => setTimeout(resolve, 1200))
    assert.equal(state.reads, reads, 'background polling pauses throughout the explicit action')
    await state.teacher()
    await page.waitForSelector('.photo-session-coach .learning-map')
    assert.equal(new URL(page.url()).pathname, `/student/photo-study/sessions/${sessionId}`)
  })
})

test('same revision reference refresh preserves checks and dirty text, a user save still clears checks', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const checkboxes = await page.$$('.verification input[type=checkbox]')
    for (const checkbox of checkboxes) await checkbox.click()
    await input(page, '.card-fields > label > input', '尚未保存的学生作答')
    const revision = state.batch.candidates[0].revision
    state.ready()
    await page.waitForFunction(() => document.querySelector('.candidate-detail')?.textContent.includes('参考答案'))
    assert.deepEqual(await page.$$eval('.verification input[type=checkbox]', els => els.map(el => el.checked)), [true, true])
    assert.equal(await page.$eval('.card-fields > label > input', el => el.value), '尚未保存的学生作答')
    assert.match(await page.$eval('.review-heading', el => el.textContent), /修改未保存/)
    assert.equal(state.batch.candidates[0].revision, revision)
    await page.$eval('.card-fields > label > input', el => el.dispatchEvent(new Event('change', { bubbles: true })))
    await page.waitForFunction(() => !document.querySelector('.review-heading')?.textContent.includes('修改未保存'))
    assert.deepEqual(await page.$$eval('.verification input[type=checkbox]', els => els.map(el => el.checked)), [false, false])
    assert.deepEqual(state.calls, ['patch'], 'an answer-only save retains the existing reference task')
  })
})

test('a same revision complete reference can be collected without a source edit', options, async () => {
  await withSourcePage('collect', async (page, state) => {
    await page.waitForSelector('.collection-primary')
    const revision = state.batch.candidates[0].revision
    const refresh = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    state.ready()
    await refresh
    await page.waitForSelector('.collection-primary:not(:disabled)')
    assert.equal(state.batch.candidates[0].revision, revision)
    assert.deepEqual(state.calls, [])
    await page.click('.collection-primary')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.deepEqual(state.calls, ['verify', 'collect'])
    assert.equal(state.batch.candidates[0].wrongQuestionId, 42)
  })
})

for (const field of ['title', 'userAnswer']) test(`final learning after ${field} edit accepts source-ready recheck and reuses answer-only work`, options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    await page.click('.correction-toggle')
    await input(page, field === 'title' ? '.card-fields textarea' : '.card-fields > label > input', field === 'title' ? '修正题目：解方程 x+3=8' : '5')
    await page.click('.verification button.primary')
    await waitUntil(() => state.teacher, 'final learning must continue through a source-ready result')
    assert.deepEqual(state.calls, field === 'title' ? ['patch', 'recognize', 'verify', 'teacher'] : ['patch', 'verify', 'teacher'])
    assert.equal(state.batch.candidates[0].referenceStatus, 'pending')
    assert.equal(await page.$('.notice.error[role=alert]'), null)
    await state.teacher()
    await page.waitForSelector('.photo-session-coach .learning-map')
  })
})

test('a delayed old batch poll is single-flight and cannot replace the newly selected batch', options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    state.holdReads = true
    await waitUntil(() => state.heldReads.length === 1, 'the current source must be polled')
    await new Promise(resolve => setTimeout(resolve, 1200))
    assert.equal(state.heldReads.length, 1, 'only one background GET may be in flight')
    await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/student/photo-study?batch=source-b&candidate=source-b-candidate'))
    await page.waitForFunction(() => document.querySelector('.manual-question')?.textContent.includes('source-b'))
    const oldResponse = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    await state.heldReads[0](); await oldResponse
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.match(await page.$eval('.manual-question', el => el.textContent), /source-b/)
    assert.equal(new URL(page.url()).searchParams.get('batch'), 'source-b')
    assert.deepEqual(state.calls, [])
  })
})


test('a final collection edit rechecks the complete source and lets the same collect action wait for its reference', options, async () => {
  await withSourcePage('collect', async (page, state) => {
    state.ready()
    await page.waitForSelector('.collection-primary:not(:disabled)')
    await page.click('.correction-toggle')
    await input(page, '.card-fields textarea', '修正题目：解方程 x+3=8')
    await page.click('.collection-primary')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.deepEqual(state.calls, ['patch', 'recognize', 'verify', 'collect'])
    assert.equal(state.referenceAtCollect, 'pending', 'the explicit action reuses the newly created reference task')
    assert.equal(state.batch.candidates[0].wrongQuestionId, 42)
  })
})

test('a cancelled navigation resumes current reference polling', options, async () => {
  await withSourcePage('collect', async (page, state) => {
    await page.evaluate(async () => {
      const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
      const remove = router.beforeEach(to => to.path === '/student/wrong-book' ? false : undefined)
      await router.push('/student/wrong-book')
      remove()
    })
    const refresh = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    state.ready()
    await refresh
    await page.waitForSelector('.collection-primary:not(:disabled)')
    assert.equal(new URL(page.url()).pathname, '/student/photo-study')
    assert.deepEqual(state.calls, [])
  })
})

test('phone camera stays open when a pending reference poll returns and later completes', options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    await page.setViewport({ width: 390, height: 844 })
    state.holdReads = true
    await waitUntil(() => state.heldReads.length === 1, 'the pending reference read must be in flight')
    await page.click('.inline-workspace > .capture-toolbar > button')
    await page.waitForSelector('.photo-camera[aria-label="拍题相机"]', { visible: true })
    await page.waitForSelector('.photo-camera .shutter:not(:disabled)')
    const pendingResponse = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    await state.heldReads[0](); await pendingResponse
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.ok(await page.$('.photo-camera'), 'a background pending snapshot must not close the camera')
    state.holdReads = false
    const readyResponse = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    state.ready(); await readyResponse
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.ok(await page.$('.photo-camera .shutter:not(:disabled)'), 'reference completion must preserve the active camera')
    assert.deepEqual(state.calls, [])
  })
})

test('failed reference keeps unedited collection disabled but a source edit can use the original final action', options, async () => {
  await withSourcePage('collect', async (page, state) => {
    Object.assign(state.batch.candidates[0], { referenceStatus: 'failed', error: '参考解答失败，请重试识别。' })
    await page.waitForFunction(() => document.querySelector('.item-error')?.textContent.includes('参考解答失败'))
    assert.equal(await page.$eval('.collection-primary', el => el.disabled), true)
    assert.deepEqual(state.calls, [], 'a failed reference cannot trigger unedited collection')
    await page.click('.correction-toggle')
    await input(page, '.card-fields > label > input', '5')
    assert.equal(await page.$eval('.collection-primary', el => el.disabled), true, 'an answer-only edit cannot replace the failed source reference')
    await input(page, '.card-fields textarea', '修正题目：解方程 x+3=8')
    await page.waitForSelector('.collection-primary:not(:disabled)')
    await page.click('.collection-primary')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.deepEqual(state.calls, ['patch', 'recognize', 'verify', 'collect'])
    assert.equal(state.batch.candidates[0].card.title, '修正题目：解方程 x+3=8')
    assert.equal(state.batch.candidates[0].card.userAnswer, '5')
    assert.equal(state.referenceAtCollect, 'pending', 'the same final action waits for the new source reference')
    assert.equal(state.batch.candidates[0].wrongQuestionId, 42)
  })
})

for (const status of ['pending', 'running']) test(`${status} reference starts collection immediately and keeps original loading until it completes`, options, async () => {
  await withSourcePage('collect', async (page, state) => {
    await page.setViewport({ width: 390, height: 844 })
    const refresh = page.waitForResponse(response => response.url().endsWith('/batches/source-a'))
    state.batch.candidates[0].referenceStatus = status
    state.holdCollection = true
    await refresh
    await page.waitForSelector('.collection-primary:not(:disabled)')
    await page.click('.collection-primary')
    await waitUntil(() => state.collection, 'the original collect action must start before the reference is ready')
    assert.deepEqual(state.calls, ['verify', 'collect'])
    assert.equal(state.referenceAtCollect, status)
    assert.equal(state.batch.candidates[0].wrongQuestionId, null)
    assert.equal(await page.$eval('.collection-primary', el => el.disabled), true)
    assert.ok(await page.$('.photo-study > p.notice[role=status]'))
    assert.match(await page.$eval('.photo-study > p.notice[role=status]', el => el.textContent), /正在逐题收录/)
    assert.equal(await page.$('.collection-result'), null)
    const reads = state.reads
    await new Promise(resolve => setTimeout(resolve, 1200))
    assert.equal(state.reads, reads, 'reference polling stays paused during the explicit collection request')
    await state.collection()
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
    assert.equal(await page.$('.collection-result'), null, '收录确认成功后返回列表，不经过归档页')
    assert.equal(state.batch.candidates[0].wrongQuestionId, 42)
    assert.deepEqual(state.calls, ['verify', 'collect'], 'the same request finishes without another recognition or collection')
  })
})

test('pending collection reference failure reports zero saved and keeps the original question available', options, async () => {
  await withSourcePage('collect', async (page, state) => {
    state.holdCollection = true
    await page.waitForSelector('.collection-primary:not(:disabled)')
    await page.click('.collection-primary')
    await waitUntil(() => state.collection, 'pending collection must reach the server before its reference resolves')
    await state.collection(false)
    await page.waitForSelector('.collection-result')
    assert.match(await page.$eval('.collection-result h2', el => el.textContent), /已加入0题/)
    assert.match(await page.$eval('.collection-result p[role=alert]', el => el.textContent), /1题未加入.*参考解答失败/)
    assert.equal(state.batch.candidates[0].wrongQuestionId, null)
    assert.equal(state.batch.status, 'draft')
    await page.click('.collection-continue')
    await page.waitForSelector('.collection-primary')
    assert.equal(await page.$eval('.collection-primary', el => el.disabled), true)
    assert.match(await page.$eval('.manual-question', el => el.textContent), /解方程/)
    assert.deepEqual(state.calls, ['verify', 'collect'])
  })
})

test('cancelled, unsolvable and missing reference tasks keep unedited collection disabled', options, async () => {
  for (const status of ['cancelled', 'unsolvable', undefined]) await withSourcePage('collect', async (page, state) => {
    Object.assign(state.batch.candidates[0], { referenceStatus: status, error: `reference-${status || 'missing'}` })
    await page.waitForFunction(text => document.querySelector('.item-error')?.textContent.includes(text), {}, `reference-${status || 'missing'}`)
    assert.equal(await page.$eval('.collection-primary', el => el.disabled), true)
    assert.equal(state.batch.candidates[0].wrongQuestionId, null)
    assert.deepEqual(state.calls, [])
  })
})
