import { includeMobile } from './desktop-cases.mjs'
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
async function withSourcePage(mode, run, width = 1440, locationBudgetPaused, returnTo) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
  const batch = sourceBatch('source-a', mode), other = sourceBatch('source-b', mode)
  other.candidates[0].referenceStatus = 'ready'; other.candidates[0].referenceAnswer = { value: '5', source: 'model_reference' }
  const state = { batch, other, calls: [], errors: [], reads: 0, heldReads: [], holdReads: false, teacher: null }
  const candidate = batch.candidates[0]
  if (locationBudgetPaused !== undefined) {
    batch.candidates = []
    batch.modelBudget = { paused: locationBudgetPaused, busy: false, deadlineAt: new Date(Date.now() + (locationBudgetPaused ? -60_000 : 60_000)).toISOString() }
  }
  let coaching = { sessionId, version: 1, phase: 'guide', question: { title: candidate.card.title, hasSourceImage: true }, learningMap: { content: '两边同时减去 3，得到 x=5。', steps: [{ title: '移项', content: '在等式两边减去 3。' }, { title: '检验', content: '把 5 代回原式。' }] }, messages: [] }
  state.ready = () => { candidate.referenceStatus = 'ready'; candidate.referenceAnswer = { value: '5', source: 'model_reference' }; batch.modelBudget.busy = false }
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    await page.setViewport({ width, height: 900 })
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
        if (locationBudgetPaused !== undefined && path.endsWith('/acquisition')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.action, 'end')
          assert.equal(body.expectedRevision, batch.revision)
          state.calls.push('restart-budget')
          batch.modelBudget = { paused: false, busy: false, deadlineAt: new Date(Date.now() + 600_000).toISOString() }
          batch.revision++
          return void reply(batch)
        }
        if (locationBudgetPaused !== undefined && path.endsWith('/locate')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.expectedBatchRevision, batch.revision)
          assert.equal(body.mobileSolve, true)
          state.calls.push('locate')
          if (batch.modelBudget.paused) return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '整批识别已达到10分钟预算，已完成结果已保留；请重新开始识别以继续' }) })
          state.ready()
          batch.candidates = [candidate]
          batch.revision++
          return void reply(batch)
        }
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
          if (body.useRecognizedSource) assert.equal(candidate.verification == null,true); else assert.ok(candidate.verification?.complete); state.calls.push('teacher')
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
        if ((mode === 'solve' || returnTo) && path.endsWith('/solve')) return void reply({ answer: '5', explanation: '两边同时减去 3' })
        if (path.endsWith('/coaching')) return void reply(coaching)
        if (mode === 'solve' && request.method() === 'POST' && path.endsWith('/coaching/action/latency')) {
          const metric = JSON.parse(request.postData())
          assert.equal(metric.stage, 'practice')
          assert.equal(metric.outcome, 'success')
          return void reply(null)
        }
        if (mode === 'solve' && path.endsWith('/coaching/action')) {
          const body = JSON.parse(request.postData())
          assert.equal(body.version, coaching.version)
          if (body.action === 'complete') {
            assert.equal(coaching.viewPhase, 'review')
            state.calls.push('complete')
            coaching = { ...coaching, version: coaching.version + 1, completion: { completedAt: '2026-11-16T10:00:00Z' } }
            return void reply(coaching)
          }
          if (body.action === 'dialogue_chat') {
            assert.equal(coaching.viewPhase, 'practice')
            assert.equal(body.message, '这道练习怎么开始？')
            state.calls.push('practice-chat')
            coaching.messages.push({ role: 'user', content: body.message }, { role: 'assistant', content: '先把等式两边同时减去 4。' })
          } else if (body.action === 'dialogue_answer') {
            assert.equal(coaching.viewPhase, 'practice')
            assert.equal(body.questionId, 'same-session-practice')
            assert.equal(body.message, '8')
            state.calls.push('practice-answer')
            const round = coaching.dialoguePractice.rounds[0]
            round.responses.push({ requestId: body.requestId, answer: body.message, verdict: 'correct', feedback: '答案正确。' })
            round.closed = true
            coaching.canComplete = true
          } else {
            assert.equal(body.action, 'navigate')
            if (body.viewPhase === 'review') assert.equal(coaching.canComplete, true)
            state.calls.push(body.viewPhase)
            coaching.viewPhase = body.viewPhase
            if (body.viewPhase === 'practice' && !coaching.dialoguePractice) {
              coaching.dialoguePractice = {
                status: 'active',
                rounds: [{ id: 'same-session-practice', prompt: '求 x + 4 = 12 的解。', questionType: 'fill_blank', responseMode: 'open', options: [], responses: [], closed: false }],
              }
            }
          }
          coaching.version++
          return void reply(coaching)
        }
        if (path.endsWith('/voice-input/availability')) return void reply({ enabled: false })
        if (path === '/api/student/photo-study/saved-questions' && request.method() === 'GET') return reply([])
        if (path.startsWith('/api/student/photo-study/')) assert.fail(`unexpected photo request ${request.method()} ${path}`)
        return void reply([])
      } catch (error) { state.errors.push(error.message); return void request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: error.message }) }) }
    })
    const origin = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''
    await page.goto(`${base}/student/photo-study?mode=${mode}&batch=${batch.id}${locationBudgetPaused === undefined ? `&candidate=${candidate.id}` : ''}${origin}`)
    const mobileQuestionView = width <= 768 && (mode === 'solve' || mode === 'collect' && returnTo)
    await page.waitForSelector(mobileQuestionView ? '.mobile-solve' : '.batch-review .candidate-detail')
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
  await page.waitForSelector(selector, { visible: true })
  await page.$eval(selector, (element, text) => { element.value = text; element.dispatchEvent(new Event('input', { bubbles: true })) }, value)
}

test('pending reference allows starting from the recognized source and keeps original loading while teacher waits', options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    await page.waitForSelector('.start-recognized-learning:not(:disabled)')
    assert.match(await page.$eval('.manual-question', el => el.textContent), /解方程/)
    await page.click('.start-recognized-learning')
    await waitUntil(() => state.teacher, 'teacher request must start while the reference is pending')
    assert.deepEqual(state.calls, ['teacher'])
    assert.equal(state.batch.candidates[0].referenceStatus, 'pending')
    assert.equal(await page.$eval('.start-recognized-learning', el => el.disabled), true)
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

if (includeMobile) for (const field of ['title', 'userAnswer']) test(`final learning after ${field} edit accepts source-ready recheck and reuses answer-only work`, options, async () => {
  await withSourcePage('teacher', async (page, state) => {
    const correction = await page.waitForSelector('.correction-toggle:not(:disabled)', { visible: true })
    await correction.press('Enter')
    await page.waitForSelector('.correction-toggle[aria-expanded="true"]')
    await input(page, field === 'title' ? '.card-fields textarea' : '.card-fields > label > input', field === 'title' ? '修正题目：解方程 x+3=8' : '5')
    await page.click('.verification button.primary')
    await waitUntil(() => state.teacher, 'final learning must continue through a source-ready result')
    assert.deepEqual(state.calls, field === 'title' ? ['patch', 'recognize', 'verify', 'teacher'] : ['patch', 'verify', 'teacher'])
    assert.equal(state.batch.candidates[0].referenceStatus, 'pending')
    assert.equal(await page.$('.notice.error[role=alert]'), null)
    await state.teacher()
    await page.waitForSelector('.photo-session-coach .learning-map')
  }, 760)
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


if (includeMobile) test('mobile follow-up uses one stage row and keeps practice, chat and return on the same question', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const followup = await page.waitForSelector('.mobile-solve footer .primary:not(:disabled)')
    assert.equal(await followup.evaluate(button => button.textContent.trim()), '追问本题')
    await followup.click()
    await waitUntil(() => state.teacher, 'a single click verifies the source and starts the existing session')
    assert.deepEqual(state.calls, ['verify', 'teacher'])
    await state.teacher()
    await page.waitForSelector('.followup-topbar button[aria-label="返回本次上传"]')
    await page.waitForSelector('.followup-progress')
    const followupUrl = new URL(page.url())
    assert.equal(followupUrl.pathname, `/student/photo-study/sessions/${sessionId}`)
    assert.equal(followupUrl.searchParams.get('mobileFollowup'), '1')
    assert.equal(await page.$eval('.followup-topbar', el => el.children.length), 1)
    assert.equal(await page.$('.followup-topbar h1, .followup-topbar nav, .stage-next'), null)
    assert.equal(await page.$$eval('.followup-progress > button', buttons => buttons.length), 4)
    const step = phase => `.followup-progress button[data-phase="${phase}"]`
    const active = phase => `${step(phase)}[aria-current="step"]`
    await page.waitForSelector(active('guide'))
    assert.match(await page.$eval(step('explain'), el => el.textContent), /可选/)
    assert.equal(await page.$eval(step('review'), el => el.disabled), true)
    await page.click('.learning-map .step-entry')
    await page.waitForSelector('.learning-map .step-position')
    assert.ok(await page.$(active('guide')), 'reading steps must stay in the explanation phase')

    await page.click(`${step('practice')}[data-next="true"]:not(:disabled)`)
    const answer = '.question-card input[aria-label="题卡答案"]'
    await page.waitForSelector(answer)
    assert.ok(await page.$(active('practice')), 'one tap opens the first practice card')
    assert.deepEqual(state.calls, ['verify', 'teacher', 'practice'], 'no second start action or intermediate phase')
    assert.equal(await page.$eval(step('review'), el => el.disabled), true)

    await input(page, 'textarea[aria-label="给教练的消息"]', '这道练习怎么开始？')
    await page.click('.input-row button[type="submit"]:not(:disabled)')
    await page.waitForFunction(() => document.querySelector('.conversation')?.innerText.includes('先把等式两边同时减去 4。'))
    assert.ok(await page.$(active('practice')), 'asking the coach must keep the practice phase')
    assert.equal(new URL(page.url()).pathname, followupUrl.pathname)
    assert.equal(await page.$eval(step('review'), el => el.disabled), true)

    await input(page, answer, '8')
    await page.click('.question-card button.primary:not(:disabled)')
    const review = await page.waitForSelector(`${step('review')}[data-next="true"]:not(:disabled)`)
    await review.click()
    await page.waitForSelector(active('review'))
    assert.deepEqual(state.calls, ['verify', 'teacher', 'practice', 'practice-chat', 'practice-answer', 'review'])
    await page.reload()
    await page.waitForSelector(active('review'))
    const complete = await page.waitForSelector('.stage-next:not(:disabled)')
    assert.equal(await complete.evaluate(button => button.textContent.trim()), '完成本题')
    await complete.click()
    await page.waitForSelector('.is-mobile-solve')
    assert.equal(new URL(page.url()).searchParams.get('candidate'), state.batch.candidates[0].id)
    assert.equal(state.calls.at(-1), 'complete')
  }, 390)
})

if (includeMobile) test('mobile wrong-book follow-up returns to the same question and original notebook', options, async () => {
  const wrongBook = '/student/wrong-book?notebook=7'
  await withSourcePage('collect', async (page, state) => {
    const ask = await page.waitForSelector('.mobile-solve footer .primary:not(:disabled)')
    await ask.click()
    await waitUntil(() => state.teacher, 'follow-up starts a session from the selected candidate')
    await state.teacher()
    const back = await page.waitForSelector('.followup-topbar button[aria-label="返回本次上传"]', { visible: true })
    await back.click()
    await page.waitForSelector('.mobile-solve .numbers button[aria-pressed="true"]')
    const target = new URL(page.url())
    assert.equal(target.pathname, '/student/photo-study')
    assert.equal(target.searchParams.get('batch'), state.batch.id)
    assert.equal(target.searchParams.get('candidate'), state.batch.candidates[0].id)
    assert.equal(target.searchParams.get('returnTo'), wrongBook)
  }, 390, undefined, wrongBook)
})

if (includeMobile) test('mobile question crops keep their proportions and place the explanation below a compact preview', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const candidate = state.batch.candidates[0]
    const pageId = state.batch.pages[0].id
    candidate.regions = [
      { pageId, role: 'stem', rect: { x: 90, y: 205, width: 800, height: 80 } },
      { pageId, role: 'material', rect: { x: 100, y: 325, width: 410, height: 800 } },
    ]
    state.ready()
    await page.setViewport({ width: 390, height: 720, isMobile: true, hasTouch: true })
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    await page.waitForFunction(() => [...document.querySelectorAll('.source-crop img')].filter(img => img.complete && img.naturalWidth).length === 2)
    const display = await page.$eval('.mobile-solve', root => {
      const bounds = selector => root.querySelector(selector).getBoundingClientRect()
      const stem = bounds('.source-crop[data-role="stem"]')
      const material = bounds('.source-crop[data-role="material"]')
      const explanation = bounds('.copy h2')
      return { stemWidth: stem.width, stemHeight: stem.height, materialWidth: material.width, materialHeight: material.height,
        explanationTop: explanation.top, explanationBottom: explanation.bottom, copyBottom: bounds('.copy').bottom }
    })
    assert.ok(display.stemWidth > 340 && Math.abs(display.stemWidth / display.stemHeight - 10) < 0.02, 'wide question text should use the available width at its original ratio')
    assert.ok(display.materialHeight > 100 && display.materialHeight <= 121, `tall material should fit the mobile preview, got ${display.materialHeight}px`)
    assert.ok(Math.abs(display.materialWidth / display.materialHeight - 410 / 800) < 0.01, 'material should retain its original ratio')
    assert.ok(display.explanationTop > 0 && display.explanationBottom <= display.copyBottom, 'the explanation heading should be visible without scrolling')
  }, 390)
})

if (includeMobile) test('mobile results show a figure once when its entire crop is already inside the question crop', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const candidate = state.batch.candidates[0]
    const pageId = state.batch.pages[0].id
    candidate.regions = [
      { pageId, rect: { x: 180, y: 943, width: 487, height: 224 } },
      { pageId, rect: { x: 51, y: 876, width: 949, height: 300 } },
    ]
    state.ready()
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    await page.waitForSelector('.source-crop img')
    assert.equal(await page.$$('.mobile-solve .original .frame').then(frames => frames.length), 2, 'both source frames remain in the upper original')
    const crops = await page.$$eval('.source-crop img', images => images.map(img => parseFloat(img.style.width)))
    assert.equal(crops.length, 1, 'the lower preview should show the complete crop once')
    assert.ok(Math.abs(crops[0] - 1024 / 949 * 100) < 0.01, 'the complete crop preserves text and figure')
  }, 390)
})

if (includeMobile) test('mobile preview merges overlapping crops without losing the part beyond the question edge', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const candidate = state.batch.candidates[0]
    const pageId = state.batch.pages[0].id
    candidate.regions = [
      { pageId, rect: { x: 180, y: 943, width: 487, height: 234 } },
      { pageId, rect: { x: 51, y: 876, width: 949, height: 300 } },
    ]
    state.ready()
    const original = structuredClone(candidate.regions)
    state.batch.candidates.push({ ...structuredClone(candidate), id: 'second-candidate', regions: [{ pageId, rect: { x: 90, y: 200, width: 800, height: 80 } }] })
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    const checkPreview = async () => {
      await page.waitForSelector('.source-crop img')
      await page.waitForFunction(() => {
        const images = [...document.querySelectorAll('.source-crop img')]
        return images.length > 0 && images.every(img => img.complete && img.naturalWidth)
      })
      const crops = await page.$$eval('.source-crop img', images => images.map(img => ({
        width: parseFloat(img.style.width), height: parseFloat(img.style.height), left: parseFloat(img.style.left), top: parseFloat(img.style.top),
      })))
      assert.equal(crops.length, 1, 'overlapping question and figure should appear once in the lower preview')
      for (const [property, expected] of Object.entries({ width: 1024 / 949 * 100, height: 1536 / 301 * 100, left: -51 / 949 * 100, top: -876 / 301 * 100 })) {
        assert.ok(Math.abs(crops[0][property] - expected) < 0.01, `merged preview ${property} must preserve the full union, including the extra pixel`)
      }
      const frames = await page.$$eval('.original .frame[aria-pressed="true"]', elements => elements.map(el => ({ left: parseFloat(el.style.left), top: parseFloat(el.style.top), width: parseFloat(el.style.width), height: parseFloat(el.style.height) })))
      assert.equal(frames.length, original.length, 'upper original keeps both source frames')
      for (const [index, { rect }] of original.entries()) {
        for (const [property, expected] of Object.entries({ left: rect.x / 1024 * 100, top: rect.y / 1536 * 100, width: rect.width / 1024 * 100, height: rect.height / 1536 * 100 })) {
          assert.ok(Math.abs(frames[index][property] - expected) < 0.01, `upper frame ${index} ${property} must retain the source coordinates`)
        }
      }
    }
    await checkPreview()
    const secondSaved = page.waitForResponse(response => response.url().endsWith('/presentation') && JSON.parse(response.request().postData() || '{}').viewState?.selectedCandidateId === 'second-candidate')
    await page.click('.numbers button:nth-child(2):not(:disabled)')
    await page.waitForFunction(() => document.querySelector('.numbers button:nth-child(2)')?.getAttribute('aria-pressed') === 'true' && !!document.querySelector('.mobile-solve .answer-label'))
    assert.equal((await (await secondSaved).json()).data.viewState.selectedCandidateId, 'second-candidate')
    await page.waitForNetworkIdle({ idleTime: 100 })
    const firstSaved = page.waitForResponse(response => response.url().endsWith('/presentation') && JSON.parse(response.request().postData() || '{}').viewState?.selectedCandidateId === candidate.id)
    await page.click('.numbers button:first-child:not(:disabled)')
    await page.waitForFunction(() => document.querySelector('.numbers button:first-child')?.getAttribute('aria-pressed') === 'true' && !!document.querySelector('.mobile-solve .answer-label'))
    await checkPreview()
    assert.equal((await (await firstSaved).json()).data.viewState.selectedCandidateId, candidate.id)
    await page.waitForNetworkIdle({ idleTime: 100 })
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    await checkPreview()
    assert.deepEqual(candidate.regions, original, 'preview does not change the stored source regions')
    assert.deepEqual(state.calls, [], 'preview and switching do not recognize or collect another question')
  }, 390)
})

if (includeMobile) test('mobile preview keeps a source in the empty corner of an overlap group separate', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const candidate = state.batch.candidates[0]
    const pageId = state.batch.pages[0].id
    candidate.regions = [
      { pageId, role: 'stem', rect: { x: 100, y: 200, width: 200, height: 100 } },
      { pageId, role: 'material', rect: { x: 100, y: 250, width: 100, height: 150 } },
      { pageId, role: 'material', rect: { x: 250, y: 350, width: 40, height: 40 } },
    ]
    const original = structuredClone(candidate.regions)
    state.ready()
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    await page.waitForSelector('.source-crop img')
    const crops = await page.$$eval('.source-crop img', images => images.map(img => ({
      width: parseFloat(img.style.width), height: parseFloat(img.style.height), left: parseFloat(img.style.left), top: parseFloat(img.style.top), role: img.parentElement.dataset.role,
    })))
    assert.equal(crops.length, 2, 'an independent source inside the merged bounding box must remain separate')
    for (const [index, expected] of [
      { width: 1024 / 200 * 100, height: 1536 / 200 * 100, left: -100 / 200 * 100, top: -200 / 200 * 100 },
      { width: 1024 / 40 * 100, height: 1536 / 40 * 100, left: -250 / 40 * 100, top: -350 / 40 * 100 },
    ].entries()) {
      for (const [property, value] of Object.entries(expected)) assert.ok(Math.abs(crops[index][property] - value) < 0.01, `source ${index} ${property} keeps its complete bounds`)
    }
    assert.deepEqual(crops.map(crop => crop.role), ['stem', 'material'])
    assert.equal(await page.$$('.original .frame').then(frames => frames.length), 3, 'upper original keeps every source frame')
    assert.deepEqual(candidate.regions, original, 'display grouping leaves source regions unchanged')
    candidate.regions.push({ pageId, role: 'material', rect: { x: 300, y: 200, width: 40, height: 40 } })
    await page.reload()
    await page.waitForSelector('.source-crop img')
    assert.equal(await page.$$('.source-crop img').then(images => images.length), 3, 'a source that only touches the group edge stays separate')
    assert.equal(await page.$$('.original .frame').then(frames => frames.length), 4)
    assert.deepEqual(state.calls, [])
  }, 390)
})

if (includeMobile) test('mobile preview merges an overlap chain while keeping an independent figure separate', options, async () => {
  await withSourcePage('solve', async (page, state) => {
    const candidate = state.batch.candidates[0]
    const pageId = state.batch.pages[0].id
    candidate.regions = [
      { pageId, rect: { x: 100, y: 200, width: 200, height: 100 } },
      { pageId, rect: { x: 400, y: 200, width: 200, height: 100 } },
      { pageId, rect: { x: 700, y: 400, width: 100, height: 100 } },
      { pageId, rect: { x: 250, y: 200, width: 200, height: 100 } },
    ]
    state.ready()
    await page.reload()
    await page.waitForSelector('.mobile-solve .answer-label')
    await page.waitForSelector('.source-crop img')
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.source-crop img')]
      return images.length > 0 && images.every(img => img.complete && img.naturalWidth)
    })
    const crops = await page.$$eval('.source-crop img', images => images.map(img => ({ width: parseFloat(img.style.width), height: parseFloat(img.style.height), left: parseFloat(img.style.left), top: parseFloat(img.style.top) })))
    assert.equal(crops.length, 2, 'connected overlapping crops appear once and the independent figure remains')
    const merged = crops.find(crop => Math.abs(crop.width - 1024 / 500 * 100) < 0.01)
    assert.ok(merged, 'the connected crops retain their complete combined width')
    assert.ok(Math.abs(merged.height - 1536 / 100 * 100) < 0.01)
    assert.ok(Math.abs(merged.left - -100 / 500 * 100) < 0.01)
    assert.ok(Math.abs(merged.top - -200 / 100 * 100) < 0.01)
    const independent = crops.find(crop => Math.abs(crop.width - 1024 / 100 * 100) < 0.01)
    assert.ok(independent, 'the disjoint figure is still rendered at its own size')
    assert.ok(Math.abs(independent.left - -700 / 100 * 100) < 0.01)
    assert.ok(Math.abs(independent.top - -400 / 100 * 100) < 0.01)
    assert.equal(await page.$$('.mobile-solve .original .frame').then(frames => frames.length), 4, 'all upper source frames remain unchanged')
    assert.deepEqual(state.calls, [])
  }, 390)
})

if (includeMobile) for (const budget of ['expired', 'active', 'expired since opening']) {
  test(`mobile locate retries the same page when its budget is ${budget}`, options, async () => {
    await withSourcePage('solve', async (page, state) => {
      assert.equal(await page.$('.mobile-solve .numbers button'), null)
      const retry = async () => {
        const locate = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/locate'))
        await page.locator('.mobile-solve .copy button').filter(el => el.textContent.trim() === '重试定位').click()
        return (await locate).status()
      }
      if (budget === 'expired since opening') {
        state.batch.modelBudget.paused = true
        assert.equal(await retry(), 409)
        await page.waitForFunction(() => document.querySelector('.mobile-solve .copy')?.textContent.includes('10分钟预算'))
      }
      assert.equal(await retry(), 200, 'the same batch must be able to locate a question after retry')
      await page.waitForSelector('.mobile-solve .numbers button[aria-pressed="true"]')
      await page.waitForFunction(() => document.querySelector('.mobile-solve .answer-label')?.nextElementSibling?.textContent.trim() === '5')
      const expected = { expired: ['restart-budget', 'locate'], active: ['locate'], 'expired since opening': ['locate', 'restart-budget', 'locate'] }
      assert.deepEqual(state.calls, expected[budget])
      assert.equal(new URL(page.url()).searchParams.get('batch'), state.batch.id)
      assert.equal(state.batch.pages.length, 1)
    }, 390, budget === 'expired')
  })
}
