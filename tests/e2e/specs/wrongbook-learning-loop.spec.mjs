import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'

// Invoked by the project's photo-desktop-postgres suite, which owns Chrome,
// the Vue build, Nest, authentication and a disposable PostgreSQL database.
const exercises = [
  { prompt: '展板上拼了 3 排方砖，每排 7 块。共有多少块方砖？只填数值。', answer: '21', reason: '每排 7 块，共 3 排，3 × 7 = 21。' },
  { prompt: '把 32 张卡片平均装进 4 个信封，每个信封有几张？只填数值。', answer: '8', reason: '32 ÷ 4 = 8。' },
]
const baseTurn = { target: '数量关系', hintProvided: false, reply: '请独立作答。', reason: '核对数量关系。' }
const wire = content => Response.json({ choices: [{ message: { content }, finish_reason: 'stop' }] })
const turn = value => wire(JSON.stringify({ ...baseTurn, ...value }))
const card = '.question-card'
const input = '[aria-label="题卡答案"]'
const submit = 'button.primary:not(:disabled)'
const practice = '.phase-steps button:last-child:not(:disabled)'
const complete = '.learning-controls .stage-next:not(:disabled)'

function controlledModel(choices) {
  let fault, gate, verification, calls = 0, generated = 0
  const checks = []
  const reply = body => {
    if (body.stream || body.tools?.length) return
    const messages = body.messages.filter(message => typeof message.content === 'string')
    const commands = messages.flatMap(message => {
      try { return [JSON.parse(message.content)] } catch { return [] }
    })
    const check = commands.find(value => value?.prompt && Array.isArray(value.options))
    if (choices && check) {
      const exercise = choices.find(item => item.stem === check.prompt)
      assert.ok(exercise)
      assert.deepEqual(check.options.map(option => option.content), exercise.words)
      assert.equal(check.answer, undefined)
      assert.equal(check.studentAnswer, undefined)
      if (verification) checks.push(check.prompt)
      if (verification === 'timeout') return new Response('', { status: 504 })
      return wire(JSON.stringify({ optionChecks: check.options.map(({ label }) => ({
        label, correct: label === exercise.correct || (verification === 'ambiguous' && label === 'A'),
      })), ...(verification ? { explanation: exercise.explanation } : {}) }))
    }
    if (messages.at(-1)?.content === '给我一点提示') {
      const hint = () => turn({ decision: 'explain', assessment: null, question: null, hintProvided: true, reply: '先找每排的块数。' })
      if (!gate) return hint()
      gate.started.resolve()
      return gate.release.promise.then(hint)
    }
    const command = commands.findLast(value => value?.studentAnswer || value?.intent)
    if (!command) return
    if (['start_practice', 'replace_without_assessment'].includes(command.intent)) {
      generated++
      const index = command.previousQuestions?.length ? 1 : 0
      if (choices) {
        const exercise = choices[index]
        assert.equal(command.requiredQuestionFormat, 'single_choice')
        return turn({ decision: 'ask', assessment: null, question: { prompt: exercise.stem, answer: exercise.correct,
          rubric: exercise.explanation, requireReason: false, questionType: 'single_choice', responseMode: 'choice',
          options: exercise.words.map((content, i) => ({ label: 'ABCD'[i], content })) } })
      }
      const exercise = exercises[index]
      assert.equal(command.requiredQuestionFormat, 'fill_blank')
      return turn({ decision: 'ask', assessment: null, question: { prompt: exercise.prompt,
        answer: exercise.answer, rubric: exercise.reason, questionType: 'fill_blank',
        responseMode: 'open', requireReason: false, blanks: [{ id: 'answer' }] } })
    }
    if (choices && command.studentAnswer) {
      const exercise = choices.find(item => item.stem === command.currentQuestion?.stem)
      assert.ok(exercise)
      calls++
      const unclear = fault === 'unclear'
      const verdict = unclear ? 'unclear' : command.studentAnswer === exercise.correct ? 'correct' : 'incorrect'
      return turn({ decision: 'explain', question: null, verifiedAnswers: unclear ? null : [exercise.correct],
        optionChecks: exercise.words.map((_, i) => ({ label: 'ABCD'[i], correct: unclear ? null : 'ABCD'[i] === exercise.correct })),
        explanation: unclear ? '' : exercise.explanation, assessment: { verdict,
          quote: command.studentAnswer, feedback: unclear ? '本次没有可靠的选项核对。' : exercise.explanation } })
    }
    const exercise = exercises.find(item => item.prompt === command.currentQuestion?.stem)
    if (!exercise || !command.studentAnswer) return
    calls++
    const answer = JSON.parse(command.studentAnswer).answers[0].value
    const respond = () => {
      if (fault === 'malformed') return wire('{"assessment":')
      if (fault === 'timeout') return new Response('', { status: 504 })
      const verdict = fault === 'unclear' ? 'unclear' : answer === exercise.answer ? 'correct' : 'incorrect'
      const feedback = fault === 'unclear' ? '暂时无法核实。' : exercise.reason
      return turn({ decision: 'explain', question: null, verifiedAnswers: fault === 'unclear' ? null : [exercise.answer],
        explanation: feedback, assessment: { verdict, quote: answer, feedback } })
    }
    if (!gate) return respond()
    gate.started.resolve()
    return gate.release.promise.then(respond)
  }
  return {
    reply,
    get calls() { return calls },
    get generated() { return generated },
    fail(value) { fault = value },
    verify(value) { verification = value },
    checks,
    hold() {
      gate = { started: Promise.withResolvers(), release: Promise.withResolvers() }
      return gate.started.promise
    },
    release() {
      gate?.release.resolve()
      gate = undefined
    },
  }
}

async function until(check, description) {
  const limit = Date.now() + 10_000
  do {
    const value = await check()
    if (value) return value
    await delay(40)
  } while (Date.now() < limit)
  throw new Error(description)
}

async function fixedFormat(action, singleChoice = false) {
  const random = Math.random
  Math.random = () => singleChoice ? 0.1 : 0.9 // Use the existing fixture's deterministic format selection.
  try { return await action() } finally { Math.random = random }
}

const scenarios = ['hint-interrupt-pause', 'stale-pause-second-tab', 'collected-questions-lost-reply', 'collected-questions-not-sent', 'collected-lost-reply', 'collected-not-sent', 'collected-correct', 'collected-no-reference', 'collected-wrong-then-next', 'correct', 'wrong-then-next', 'disconnect', 'refresh', 'double-click',
  'malformed', 'timeout', 'unclear-continue', 'historical-unclear', 'pause-resume', 'paused-submit', 'hint-easier', 'harder', 'unclear-evidence-exit']

export async function runLearningLoop(t, { page, base, call, evidence, imageDir, englishPhotoChoices, englishImage, englishStem, prepare, useLegacyObjectiveRound }) {
  assert.equal(new URL(base).hostname, '127.0.0.1')
  await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false })
  const go = selector => page.waitForSelector(selector, { visible: true })
  const click = async selector => (await go(selector)).click()
  // In a settled study state at least one study/recovery command must be
  // usable. Header navigation and media controls cannot satisfy this check.
  const reachable = () => page.waitForFunction(() => {
    if (document.querySelector('.coaching-completed')) return true
    const actions = document.querySelectorAll('.learning-controls button, .question-card button, .learning-panel > .error button, .learning-panel > [role=status] button')
    return [...actions].some(button => !button.disabled && button.getClientRects().length)
  }, { timeout: 5000 })
  const clickText = async (scope, label) => {
    const handle = await page.waitForFunction((scope, label) => [...document.querySelectorAll(scope)]
      .find(button => button.getClientRects().length && !button.disabled && button.textContent.trim() === label), {}, scope, label)
    await handle.asElement().click()
  }
  for (const scenario of scenarios) await t.test(scenario, async test => {
    const historyCase = scenario === 'historical-unclear' || scenario === 'unclear-evidence-exit'
    const model = controlledModel(historyCase ? englishPhotoChoices : undefined)
    const statuses = [], submissions = [], rejudges = []
    let expectedPausedConflict
    const checkConflicts = () => assert.deepEqual(statuses.filter(response => response.status() === 409 && response !== expectedPausedConflict)
      .map(response => new URL(response.url()).pathname.split('/').at(-1)), [], 'an enabled student operation returned 409')
    const watch = response => {
      const url = new URL(response.url())
      if (url.origin === base && url.pathname.startsWith('/api/student/')) statuses.push(response)
    }
    const sent = request => {
      if (!request.url().endsWith('/coaching/action') || request.method() !== 'POST') return
      const command = JSON.parse(request.postData())
      if (command.action === 'dialogue_answer') submissions.push(command)
      if (command.action === 'dialogue_rejudge') rejudges.push(command)
    }
    page.on('response', watch)
    page.on('request', sent)
    test.after(async () => {
      model.release()
      await page.setOfflineMode(false)
      page.off('response', watch)
      page.off('request', sent)
      checkConflicts()
    })
    const collect = scenario.startsWith('collected-')
    const generation = scenario.startsWith('collected-questions-')
    const lost = scenario.endsWith('-lost-reply')
    const fault = lost || scenario.endsWith('-not-sent')
    const measured = fault || scenario === 'collected-no-reference'
    const commands = []
    const track = request => {
      if (request.method() === 'POST' && /\/(record|coaching\/action)$/.test(request.url())) commands.push(JSON.parse(request.postData()))
    }
    if (measured) page.on('request', track)
    test.after(() => page.off('request', track))
    const measure = async (step, endpoint, readPath, send, saved, ready, retry) => {
      const start = commands.length
      let since = performance.now(), clicks = 0, reads = 0
      const interrupt = generation ? step === 'first' || step === 'next' : fault
      if (interrupt) {
        const devtools = await page.createCDPSession()
        let held
        test.after(() => devtools.detach())
        devtools.on('Fetch.requestPaused', event => {
          if (event.request.method === 'POST') held = event
          else void devtools.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' })
        })
        try {
          await devtools.send('Fetch.enable', { patterns: [
            { urlPattern: '*' + endpoint, requestStage: lost ? 'Response' : 'Request' },
            { urlPattern: '*/' + readPath, requestStage: 'Request' },
          ] })
          await send()
          const event = await until(() => held, step + ' did not reach the selected interruption point')
          if (lost) assert.ok(event.responseStatusCode >= 200 && event.responseStatusCode < 300)
          await page.setOfflineMode(true)
          await devtools.send('Fetch.failRequest', { requestId: event.requestId, errorReason: 'InternetDisconnected' })
          await go(step === 'record' ? '.desktop-record p[role=alert]' : '.learning-panel > .error button:not(:disabled)')
          assert.equal(await saved(), lost, step + ' persisted before reconnect')
        } finally { await devtools.send('Fetch.disable') }
        await show()
        assert.equal(await page.evaluate(() => navigator.onLine), false, step + ' must be offline before reconnect')
        const observe = response => { if (response.url().endsWith('/' + readPath) && response.ok()) reads++ }
        page.on('response', observe)
        const read = page.waitForResponse(response => response.url().endsWith('/' + readPath) && response.ok(), { timeout: 5000 })
        since = performance.now()
        try {
          await page.setOfflineMode(false)
          await read
          if (!lost) {
            await page.waitForFunction(step => step === 'record'
              ? document.querySelector('.desktop-record .record:not(:disabled)')?.textContent.trim() === '重试录入'
              : !!document.querySelector('.learning-panel > .error button:not(:disabled)'), { timeout: 5000 }, step)
            assert.equal(commands.length, start + 1, 'reconnecting must not submit an unconfirmed command')
            assert.equal(await saved(), false)
            clicks++
          }
        } finally { page.off('response', observe) }
        if (clicks) await retry()
      } else await send()
      await page.waitForFunction(ready, { timeout: 5000 })
      const elapsedMs = Math.round(performance.now() - since)
      const writes = commands.slice(start)
      test.diagnostic('1543 ' + scenario + ' ' + JSON.stringify({ step, elapsedMs, reads, clicks, posts: writes.length, keys: new Set(writes.map(x => x.requestId)).size }))
      if (interrupt) assert.equal(reads, 1, 'a reconnect only needs one successful lookup for a settled result')
      assert.equal(await saved(), true)
      assert.ok(writes[0]?.requestId)
      assert.equal(writes.length, clicks + 1)
      if (clicks) assert.deepEqual(writes[1], writes[0], 'retry must preserve the original request and input')
    }
    const recover = scenario === 'collected-wrong-then-next'
    const notebookName = recover ? '恢复与回看' : generation ? (lost ? '出题丢回包' : '出题未送达') : fault ? (lost ? '丢回包' : '未送达') : scenario === 'collected-correct' ? '闭环完整题' : '闭环待核题'
    const notebookId = collect ? (await call('wrong-question-notebooks', 'POST', { name: notebookName })).id : null
    const withStudentWork = scenario === 'correct'
    prepare(model.reply, withStudentWork, scenario === 'collected-correct', historyCase)
    const checkDraft = recover || ['wrong-then-next', 'hint-easier', 'harder'].includes(scenario)
    const record = process.env.PHOTO_CROSS_PAGE_OUT && (fault || checkDraft || ['hint-interrupt-pause', 'stale-pause-second-tab', 'collected-correct', 'collected-no-reference', 'historical-unclear', 'unclear-evidence-exit'].includes(scenario))
    if (record) {
      await page.goto('about:blank')
      const recording = await page.screencast({ path: join(process.env.PHOTO_CROSS_PAGE_OUT, '1456-' + scenario + '.webm'), fps: 15, overwrite: true })
      test.after(() => recording.stop())
    }
    const show = () => record ? delay(650) : undefined
    const checkRecovery = async (tab, stage, answer, paused = false) => {
      await tab.waitForFunction((answer, paused) => {
        const field = document.querySelectorAll('.question-card')[1]?.querySelector('[aria-label="题卡答案"]')
        if (!field || field.value !== answer || field.disabled !== paused) return false
        const rect = field.getBoundingClientRect()
        return document.elementFromPoint(rect.x + 5, rect.y + rect.height / 2) === field
      }, { timeout: 5000 }, answer, paused)
      const id = await tab.$$eval(card, cards => cards[1].dataset.practiceRound)
      const state = await snapshot()
      assert.equal(id, state.dialoguePractice.rounds[1].id)
      assert.equal(state.dialoguePractice.rounds[1].responses.length, 0)
      assert.equal(state.dialoguePractice.status, paused ? 'paused' : 'active')
      assert.equal(await tab.$eval('textarea[aria-label="给教练的消息"]', node => node.value), '我还想问为什么要移项')
      test.diagnostic('1543 ' + stage + ' verified current card, draft, chat, status and zero new receipts')
      await tab.screenshot({ path: join(evidence, '1543-' + stage + '.png') })
      await show()
    }
    const entry = collect ? '/student/photo-study?mode=collect&flow=incremental&notebook=' + notebookId : '/student/photo-study?mode=teacher'
    if (measured) {
      await page.goto(base + '/student/wrong-book?book=list&status=all', { waitUntil: 'domcontentloaded' })
      await click('.filter-toggle')
      await click('.notebook-picker input[role=combobox]')
      await go('.wrongbook-picker-menu [role=option]')
      await page.waitForFunction(() => !document.querySelector('.wrongbook-picker-menu[class*="enter-active"]'))
      await clickText('.wrongbook-picker-menu .el-select-dropdown__item', notebookName + '（个人本）')
      await page.waitForFunction(id => new URL(location.href).searchParams.get('notebook') === String(id), {}, notebookId)
      await clickText('.capture-action', '拍题')
      await clickText('.capture-intent button', '识别题目')
      await go('.capture-intent button:nth-child(2)[aria-pressed=true]')
    } else await page.goto(base + entry, { waitUntil: 'domcontentloaded' })
    const upload = await page.waitForSelector('input[aria-label="选择题图"]:not(:disabled)')
    const pickBeforeDone = scenario === 'collected-correct'
    // Deliver the real server's last frame only after the student selects question 3.
    if (pickBeforeDone) await page.evaluate(() => {
      const nativeFetch = window.fetch
      window.fetch = async (...args) => {
        const response = await nativeFetch(...args)
        if (!String(args[0]).endsWith('/transcribe/incremental-stream')) return response
        window.fetch = nativeFetch
        const events = await response.text()
        const end = events.lastIndexOf('event: done\n')
        if (end < 0) throw new Error('missing final recognition frame')
        const encoder = new TextEncoder()
        return new Response(new ReadableStream({ start(controller) {
          controller.enqueue(encoder.encode(events.slice(0, end)))
          window.releaseRecognition = () => {
            controller.enqueue(encoder.encode(events.slice(end)))
            controller.close()
          }
        } }), { status: response.status, headers: response.headers })
      }
    })
    const pages = withStudentWork ? ['C-01.png', 'C-02.png'] : ['C-01.png']
    await upload.uploadFile(...(historyCase ? [englishImage] : pages.map(name => join(imageDir, name))))
    if (withStudentWork) {
      await go('.page-switch button:nth-child(2)')
      await until(async () => {
        const id = new URL(page.url()).searchParams.get('batch')
        if (!id) return false
        const stored = await call('photo-study/batches/' + id)
        return stored.pages.length === 2 && stored.pages.every(page => page.agent?.status === 'ready')
      }, 'both the original and its answer page must finish recognition')
      await click('.page-switch button:first-child')
    }
    const number = historyCase ? 1 : 3
    const anchor = historyCase ? englishStem : '长比宽多3'
    await click('.desktop-record nav button:nth-child(' + number + ')')
    await page.waitForFunction(text => document.querySelector('.desktop-record .title')?.textContent.includes(text), {}, anchor)
    const batchId = new URL(page.url()).searchParams.get('batch')
    const candidate = (await call('photo-study/batches/' + batchId)).candidates.find(item => item.source?.questionNo === String(number))
    assert.ok(candidate?.card.title.includes(anchor))
    if (pickBeforeDone) {
      assert.ok(await page.$('.desktop-recognition-progress'))
      await page.evaluate(() => window.releaseRecognition())
      await page.waitForSelector('.desktop-recognition-progress', { hidden: true })
      assert.equal(await page.$eval('.desktop-record nav [aria-pressed=true]', node => node.textContent.trim()), '3',
        'finishing the page must preserve the student’s selection')
    }
    let detailUrl
    if (collect) {
      const saveCard = () => click('.desktop-record .record:not(:disabled)')
      const recorded = () => document.querySelector('.desktop-record .record')?.textContent.trim() === '已录入'
      if (measured) await measure('record', '/candidates/' + candidate.id + '/record', 'photo-study/batches/' + batchId,
        saveCard, async () => (await call('photo-study/saved-questions')).some(item => item.id === candidate.id), recorded, saveCard)
      else {
        const [request] = await Promise.all([
          page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/record')),
          saveCard(),
        ])
        assert.ok(request.url().endsWith('/candidates/' + candidate.id + '/record'), 'record the selected question')
        await page.waitForFunction(recorded)
      }
      const matches = (await call('photo-study/saved-questions')).filter(item => item.id === candidate.id)
      assert.equal(matches.length, 1)
      const [saved] = matches
      assert.equal(saved.notebookId, notebookId)
      assert.equal(!!saved.assessment.correctAnswer, scenario === 'collected-correct')
      await show()
      await click('.photo-header button')
      await clickText('.saved-question-section .question-row .card-stem', candidate.card.title)
      await go('[data-testid="learn-question"]')
      detailUrl = page.url()
      assert.equal(new URL(detailUrl).searchParams.get('detail'), 'saved:' + candidate.id)
      await show()
      const opened = page.waitForResponse(response => response.url().endsWith('/candidates/' + candidate.id + '/teacher'))
      await click('[data-testid="learn-question"]')
      const result = await opened
      if (!result.ok()) {
        const error = await result.json()
        const batch = await call('photo-study/batches/' + batchId)
        test.diagnostic(JSON.stringify({ operation: '跟着学习', status: result.status(), message: error.message,
          acquisition: batch.acquisitionStatus, saved: !!saved, reference: !!saved.assessment.correctAnswer }))
        await page.screenshot({ path: join(evidence, '1456-collection-cannot-open.png') })
        assert.fail('saved question could not start coaching: ' + result.status() + ' ' + JSON.stringify(error.message))
      }
    } else await click('.start-learning:not(:disabled)')
    await go('.photo-session-coach .learning-map')
    const session = new URL(page.url())
    assert.equal(session.searchParams.get('candidate'), candidate.id)
    const roundFacts = (state) => state.dialoguePractice.rounds.map(({ allowedActions, rejudgeAttemptId, ...facts }) => facts)
    const sessionId = session.pathname.split('/').at(-1)
    const coachingPath = 'photo-study/sessions/' + sessionId + '/coaching'
    const snapshot = () => call(coachingPath)
    const retryCommand = () => clickText('.learning-panel > .error button', '重试原请求')
    const generate = async (index, send) => {
      const start = commands.length
      const saved = async () => {
        const rounds = (await snapshot()).dialoguePractice?.rounds || []
        return rounds.length === index + 1 && rounds[index].id === commands[start].requestId && !rounds[index].responses.length
      }
      const firstReady = () => !!document.querySelector('.question-card [aria-label="题卡答案"]:not(:disabled)')
      const nextReady = () => document.querySelectorAll('.question-card').length === 2
        && !!document.querySelectorAll('.question-card')[1].querySelector('[aria-label="题卡答案"]:not(:disabled)')
      await measure(index ? 'next' : 'first', '/coaching/action', coachingPath, send, saved, index ? nextReady : firstReady, retryCommand)
      assert.equal(model.generated, index + 1, 'only one model generation per exercise')
      assert.equal(await page.$('.learning-panel > .error'), null)
      assert.equal(await page.$$eval(card, nodes => nodes.at(-1).dataset.practiceRound), commands[start].requestId)
      const posted = commands.length
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction(index ? nextReady : firstReady)
      assert.equal(new URL(page.url()).pathname, session.pathname)
      assert.equal(await saved(), true)
      assert.equal(model.generated, index + 1)
      assert.equal(commands.length, posted, 'reopening must not send a new generation command')
    }
    await fixedFormat(async () => {
      if (generation) await generate(0, () => click(practice))
      else await click(practice)
      await go(card + ' ' + (historyCase ? 'input[type="radio"]' : input))
    }, historyCase)
    await reachable()
    const initial = await snapshot()
    assert.equal(initial.question.userAnswer, candidate.card.userAnswer)
    if (withStudentWork) assert.match(initial.question.userAnswer, /40平方厘米/)
    const first = initial.dialoguePractice.rounds[0]
    assert.equal(first.prompt, historyCase ? englishPhotoChoices[0].stem : exercises[0].prompt)
    if (historyCase) {
      assert.deepEqual(first.options.map(option => option.content), englishPhotoChoices[0].words)
      await useLegacyObjectiveRound(sessionId, first.id)
    }
    assert.deepEqual(first.responses, [])
    await show()
    const responseAt = (index, count) => until(async () => {
      const state = await snapshot()
      return state.dialoguePractice.rounds[index]?.responses.length === count && state
    }, 'missing authoritative answer receipt')
    const fill = async (index, answer) => {
      const handles = await page.$$(card)
      const field = await handles[index].$(input + ':not(:disabled)')
      assert.ok(field, 'the target question has an editable answer')
      await field.asLocator().fill(answer)
      assert.equal(await field.evaluate(node => node.value), answer)
    }
    const submitAt = async (index, count = 1) => {
      const handle = (await page.$$(card))[index]
      const button = await handle.waitForSelector(submit, { visible: true })
      await button.click({ count })
    }
    const next = (action = '再练一道') => fixedFormat(async () => {
      if (generation) await generate(1, () => clickText('.practice-actions button', action))
      else await clickText('.practice-actions button', action)
      await page.waitForFunction(() => document.querySelectorAll('.question-card').length === 2)
    }, historyCase)
    const pauseAndResume = async (scope, label) => {
      const posted = page.waitForRequest(req => req.url().endsWith('/coaching/action') && req.method() === 'POST' && JSON.parse(req.postData()).action === 'dialogue_pause')
      await clickText(scope, label)
      const payload = JSON.parse((await posted).postData())
      const paused = await until(async () => {
        const state = await snapshot()
        return state.dialoguePractice.status === 'paused' && state
      }, 'pause did not persist')
      model.release()
      if (recover) {
        await page.reload({ waitUntil: 'domcontentloaded' })
        await checkRecovery(page, 'paused', '', true)
      }
      await show()
      await clickText('.practice-actions button', '继续练习')
      await until(async () => (await snapshot()).dialoguePractice.status === 'active', 'resume did not persist')
      await page.reload({ waitUntil: 'domcontentloaded' })
      return { payload, paused }
    }
    if (scenario === 'hint-interrupt-pause') {
      const started = model.hold()
      await clickText('.practice-actions button', '给点提示')
      await started
      const waiting = (await snapshot()).dialoguePending
      assert.equal(waiting.action, 'dialogue_chat')
      await page.reload({ waitUntil: 'domcontentloaded' })
      const { payload, paused } = await pauseAndResume('.learning-panel > [role=status] button', '暂停练习')
      const shown = await (await go(card + ' ' + input + ':not(:disabled)')).evaluate(field => field.value)
      const result = { draft: paused.dialoguePractice.draftAnswer || '', shown, receipts: (await snapshot()).dialoguePractice.rounds[0].responses.length }
      await page.screenshot({ path: join(evidence, '1544-pending-hint.png') })
      await show()
      test.diagnostic('1544 pending hint ' + JSON.stringify(result))
      assert.deepEqual(result, { draft: '', shown: '', receipts: 0 })
      assert.equal(payload.expectedPendingRequestId, waiting.requestId)
      assert.ok(paused.messages.some(item => item.role === 'user' && item.requestId === waiting.requestId && item.content === '给我一点提示'))
      assert.doesNotMatch(paused.messages.at(-1).content, /尚未评估/)
      return
    }
    if (scenario === 'stale-pause-second-tab') {
      const other = await page.browser().newPage()
      const cdp = await page.createCDPSession()
      test.after(async () => { await cdp.detach(); await other.close(); await page.bringToFront() })
      await other.setViewport({ width: 1440, height: 900 })
      await other.goto(page.url(), { waitUntil: 'domcontentloaded' })
      await other.waitForSelector(card + ' ' + input + ':not(:disabled)')
      // Pause A between its preflight read and write. B then submits at the same public version.
      let queued
      cdp.on('Fetch.requestPaused', event => { queued = event })
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*/coaching/action', requestStage: 'Request' }] })
      const isAction = response => response.request().method() === 'POST' && response.url().endsWith('/coaching/action')
      await page.bringToFront()
      await clickText('.practice-actions button', '暂停')
      await until(() => queued, 'pause request was not captured')
      const pause = JSON.parse(queued.request.postData)
      assert.equal(pause.action, 'dialogue_pause')
      const started = model.hold()
      await other.bringToFront()
      await other.locator(card + ' ' + input).fill('21')
      await other.waitForSelector(card + ' ' + submit, { visible: true })
      await other.click(card + ' ' + submit)
      await started
      const before = await snapshot()
      assert.equal(before.dialoguePending.action, 'dialogue_answer')
      assert.equal(before.version, pause.version)
      const replyA = page.waitForResponse(isAction)
      await cdp.send('Fetch.continueRequest', { requestId: queued.requestId })
      const rejected = await replyA
      await cdp.send('Fetch.disable')
      const intentRetained = (await snapshot()).dialoguePending?.requestId === before.dialoguePending.requestId
      const replyB = other.waitForResponse(isAction)
      model.release()
      const accepted = await replyB
      const after = await snapshot()
      const receipts = after.dialoguePractice.rounds[0].responses
      test.diagnostic('1544 stale pause ' + JSON.stringify({ statusA: rejected.status(), statusB: accepted.status(), intentRetained, receipts: receipts.length, mode: after.dialoguePractice.status }))
      assert.equal(intentRetained, true, 'a pause cannot consume a submission it never saw')
      assert.equal(pause.expectedPendingRequestId, null)
      assert.equal(rejected.status(), 409)
      assert.match((await rejected.json()).message, /学习进度已更新/)
      expectedPausedConflict = rejected
      assert.ok(accepted.ok())
      assert.equal(after.dialoguePractice.status, 'active')
      assert.deepEqual(receipts.map(r => [r.requestId, r.verdict]), [[before.dialoguePending.requestId, 'correct']])
      await page.bringToFront()
      await go('.practice-feedback')
      assert.equal(await page.$('.learning-panel > .error button:first-child'), null)
      await show()
      await page.reload({ waitUntil: 'domcontentloaded' })
      await go('.practice-feedback')
      assert.deepEqual((await snapshot()).dialoguePractice.rounds[0].responses, receipts)
      return
    }
    if (scenario === 'pause-resume' || scenario === 'paused-submit') {
      await clickText('.practice-actions button', '暂停')
      await until(async () => (await snapshot()).dialoguePractice.status === 'paused', 'pause did not persist')
      await reachable()
      assert.deepEqual(roundFacts(await snapshot()), roundFacts(initial))
      if (scenario === 'paused-submit') {
        const field = await page.$(card + ' ' + input + ':not(:disabled)')
        if (field) await field.asLocator().fill('21')
        const enabled = await page.$(card + ' ' + submit)
        if (enabled) {
          const response = page.waitForResponse(response => response.url().endsWith('/coaching/action') &&
            response.request().method() === 'POST' && JSON.parse(response.request().postData()).action === 'dialogue_answer')
          await enabled.click()
          const received = await response
          if (received.status() === 409 && (await received.json()).message === '题目已变化，请同步后再提交') {
            const after = await snapshot()
            assert.equal(after.dialoguePractice.status, 'paused')
            assert.deepEqual(roundFacts(after), roundFacts(initial))
            expectedPausedConflict = received
            checkConflicts()
            await page.screenshot({ path: join(evidence, '1456-paused-submit.png') })
            assert.fail('enabled submit after pause returned 409')
          }
          assert.ok(received.ok(), 'enabled submit after pause must be accepted')
          const accepted = await responseAt(0, 1)
          assert.equal(accepted.dialoguePractice.rounds[0].responses[0].verdict, 'correct')
          return
        }
      }
      await clickText('.practice-actions button', '继续练习')
      await until(async () => (await snapshot()).dialoguePractice.status === 'active', 'resume did not persist')
      assert.deepEqual(roundFacts(await snapshot()), roundFacts(initial))
    }
    const adjust = scenario === 'hint-easier' || scenario === 'harder'
    if (scenario === 'hint-easier') {
      await clickText('.practice-actions button', '给点提示')
      await until(async () => (await snapshot()).dialoguePractice.rounds[0].hinted, 'hint was not recorded on this question')
    }
    const nextFromUnclear = () => fixedFormat(async () => {
      await clickText('.question-card button', '先做下一题')
      await page.waitForFunction(() => document.querySelectorAll('.question-card').length === 2)
    }, true)
    const wrong = generation || recover || scenario === 'wrong-then-next' || adjust
    if (['malformed', 'timeout'].includes(scenario)) model.fail(scenario)
    if (scenario.includes('unclear')) model.fail('unclear')
    const interrupted = ['refresh', 'disconnect', 'double-click'].includes(scenario)
    const started = interrupted ? model.hold() : null
    // Stop the *real* response before Chrome receives it. Loopback sockets
    // can otherwise deliver a receipt even after Chrome goes offline.
    let devtools, heldRequestId, lostReply = false
    if (scenario === 'disconnect') {
      devtools = await page.createCDPSession()
      devtools.on('Fetch.requestPaused', event => { heldRequestId = event.requestId })
      await devtools.send('Fetch.enable', { patterns: [{ urlPattern: '*/coaching/action', requestStage: 'Response' }] })
      const failed = request => {
        if (request.url().endsWith('/coaching/action') && request.failure()?.errorText.includes('INTERNET_DISCONNECTED')) lostReply = true
      }
      page.on('requestfailed', failed)
      test.after(async () => { page.off('requestfailed', failed); await devtools.detach() })
    }
    if (historyCase) await click(card + ' input[value="B"]')
    else await fill(0, wrong ? '20' : '21')
    if (measured) await measure('answer', '/coaching/action', coachingPath, () => submitAt(0),
      async () => (await snapshot()).dialoguePractice.rounds[0].responses.length === 1,
      generation ? () => !!document.querySelector('.practice-feedback') && !!document.querySelector('.practice-actions button:not(:disabled)')
        : () => !!document.querySelector('.practice-feedback') && document.querySelector('.learning-controls .stage-next:not(:disabled)')?.textContent.trim() === '完成本题', retryCommand)
    else await submitAt(0, scenario === 'double-click' ? 2 : 1)
    if (started) {
      await until(() => model.calls, 'answer never reached the actual grading service')
      await started
      const inFlight = await snapshot()
      assert.equal(inFlight.dialoguePending.requestId, submissions[0].requestId)
      assert.equal(inFlight.dialoguePending.questionId, first.id)
      assert.deepEqual(inFlight.dialoguePractice.rounds[0].responses, [])
      if (scenario === 'refresh') {
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForFunction(() => document.querySelector('.learning-panel')?.textContent.includes('作答已保存，判定尚未完成'))
      }
      model.release()
      await responseAt(0, 1)
      if (scenario === 'disconnect') {
        const requestId = await until(() => heldRequestId, 'Chrome did not receive the committed response')
        await page.setOfflineMode(true)
        assert.equal(await page.evaluate(() => navigator.onLine), false)
        await devtools.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' })
        await until(() => lostReply, 'Chrome must observe the lost answer response')
        await devtools.send('Fetch.disable')
        await page.setOfflineMode(false)
      }
      if (scenario !== 'double-click') {
        // Resume the acknowledged command using the app's saved intent.
        await go('.photo-session-coach')
        await until(async () => {
          const done = await page.$(complete)
          return done && (await done.evaluate(node => node.textContent.trim())) === '完成本题'
        }, 'the same committed answer cannot be resumed from the browser')
      }
    }
    if (['malformed', 'timeout'].includes(scenario)) {
      await until(() => model.calls, 'model fault was not injected')
      await page.waitForFunction(() => !!document.querySelector('.learning-panel > .error') ||
        document.querySelector('.conversation')?.textContent.includes('无法可靠判定'))
      await reachable()
      const failed = await snapshot()
      assert.equal(failed.canComplete, false)
      assert.deepEqual(failed.dialoguePractice.rounds[0].responses, [])
      assert.equal(failed.dialoguePending?.message ?? failed.dialoguePractice.draftAnswer, submissions[0].message)
      model.fail(undefined)
      const retry = await page.$('.learning-panel > .error button:not(:disabled)')
      if (retry) await retry.click()
      else {
        assert.equal(await page.$eval(card + ' ' + input, node => node.value), '21', 'the saved draft is available for retry')
        await submitAt(0)
      }
    }
    let state = await responseAt(0, 1)
    const receipt = state.dialoguePractice.rounds[0].responses[0]
    if (historyCase) assert.equal(receipt.answer, 'B')
    else assert.equal(JSON.parse(receipt.answer).answers[0].value, wrong ? '20' : '21')
    assert.equal(receipt.requestId, submissions.at(-1).requestId)
    assert.equal(receipt.verdict, wrong ? 'incorrect' : scenario.includes('unclear') ? 'unclear' : 'correct')
    assert.equal(state.dialoguePractice.rounds.length, 1)
    await go('.practice-feedback')
    await reachable()
    if (interrupted) assert.equal(new Set(submissions.map(item => item.requestId)).size, 1, 'same answer is applied only once')
    if (scenario === 'historical-unclear') {
      await next()
      const laterRound = (await snapshot()).dialoguePractice.rounds[1]
      assert.equal(laterRound.prompt, englishPhotoChoices[1].stem)
      await useLegacyObjectiveRound(sessionId, laterRound.id)
      const laterCard = (await page.$$(card))[1]
      await (await laterCard.waitForSelector('input[value="C"]')).click()
      await submitAt(1)
      const second = (await responseAt(1, 1)).dialoguePractice.rounds[1]
      assert.equal(second.responses[0].answer, 'C')
      assert.equal(second.responses[0].verdict, 'unclear')
      model.fail(undefined)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await go(card + ' .practice-feedback')
      await reachable()
      const history = await snapshot()
      assert.deepEqual(history.dialoguePractice.rounds[0].responses, [receipt])
      assert.deepEqual(history.dialoguePractice.rounds[1], second)
      assert.equal(history.dialoguePractice.rounds[1].prompt, englishPhotoChoices[1].stem)
      assert.deepEqual(history.dialoguePractice.rounds[1].options.map(option => option.content), englishPhotoChoices[1].words)
      await clickText('.question-card button', '先做下一题')
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-practice-round')), second.id)
      assert.deepEqual((await snapshot()).dialoguePractice.rounds, history.dialoguePractice.rounds)
      const clickRejudge = async (index, count = 1) => {
        const roundCard = (await page.$$(card))[index]
        const button = await roundCard.waitForSelector('button[data-testid="rejudge-photo-answer"]:not(:disabled)', { visible: true })
        await button.click({ count })
      }
      await page.$eval(card, node => node.querySelector('.practice-feedback').scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: join(evidence, '1456-before-rejudge.png') })
      await show()
      const composer = '.photo-session-coach textarea[aria-label="给教练的消息"]'
      const draft = '我还想问这个时间词。'
      await page.type(composer, draft)
      await (await page.$('.photo-session-coach .input-row input[type="file"]')).uploadFile(englishImage)
      const preview = '.coaching-image-draft img'
      await page.waitForFunction(selector => (document.querySelector(selector)?.naturalWidth || 0) > 0, {}, preview)
      const attachment = await page.$eval(preview, node => node.src)
      model.verify('valid')
      await clickRejudge(0, 2)
      state = await responseAt(0, 2)
      assert.deepEqual(state.dialoguePractice.rounds[0].responses[0], receipt)
      assert.equal(state.dialoguePractice.rounds[0].responses[1].rejudges, receipt.requestId)
      assert.equal(state.dialoguePractice.rounds[0].responses[1].verdict, 'correct')
      assert.deepEqual(state.dialoguePractice.rounds[1], history.dialoguePractice.rounds[1])
      assert.equal(rejudges.length, 1)
      assert.equal(rejudges[0].questionId, first.id)
      assert.equal(rejudges[0].message, receipt.requestId)
      const replay = await call(coachingPath + '/action', 'POST', rejudges[0])
      assert.deepEqual(replay.dialoguePractice.rounds, state.dialoguePractice.rounds)
      assert.deepEqual(model.checks, [englishPhotoChoices[0].stem])
      await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('回答正确'))
      assert.deepEqual(await page.evaluate(({ composer, preview }) => ({
        draft: document.querySelector(composer)?.value,
        attachment: document.querySelector(preview)?.src ?? null,
      }), { composer, preview }), { draft, attachment }, 'rejudging a saved answer preserves both unsent composer inputs')
      assert.ok(!state.messages.some(message => message.role === 'user' && message.content === draft))
      await page.screenshot({ path: join(evidence, '1456-rejudge-keeps-composer.png') })
      await page.$eval(card, node => node.querySelector('.practice-feedback').scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: join(evidence, '1456-after-rejudge-b.png') })
      await show()
      await page.reload({ waitUntil: 'domcontentloaded' })
      await go(card + ' .practice-feedback')
      assert.equal(await page.$eval(composer, node => node.value), draft, 'the discussion draft survives the existing per-stage refresh')
      assert.ok(!statuses.some(response => response.url().endsWith('/coaching/image') && response.request().method() === 'POST'),
        'rejudging and refreshing never send the selected image')
      assert.deepEqual((await snapshot()).dialoguePractice.rounds, state.dialoguePractice.rounds)
      await clickRejudge(1)
      state = await responseAt(1, 2)
      assert.deepEqual(state.dialoguePractice.rounds[1].responses[0], second.responses[0])
      assert.equal(state.dialoguePractice.rounds[1].responses[1].rejudges, second.responses[0].requestId)
      assert.equal(state.dialoguePractice.rounds[1].responses[1].verdict, 'correct')
      assert.deepEqual(model.checks, englishPhotoChoices.map(item => item.stem))
      await page.waitForFunction(() => [...document.querySelectorAll('.question-card')].every(card => card.textContent.includes('回答正确') && !card.textContent.includes('暂未判定')))
      assert.equal(await page.$eval(composer, node => node.value), draft, 'rejudging the current round also preserves the discussion draft')
      await page.screenshot({ path: join(evidence, '1456-after-rejudge.png') })
      await show()
    } else if (scenario === 'unclear-evidence-exit') {
      assert.equal(state.canComplete, false)
      model.verify('timeout')
      await click('[data-testid="rejudge-photo-answer"]:not(:disabled)')
      await page.waitForFunction(() => document.querySelector('.learning-panel > .error')?.textContent.includes('原作答已保留'))
      assert.deepEqual((await responseAt(0, 1)).dialoguePractice.rounds[0].responses, [receipt])
      model.verify('ambiguous')
      await click('[data-testid="rejudge-photo-answer"]:not(:disabled)')
      const inconclusive = await responseAt(0, 2)
      assert.deepEqual(inconclusive.dialoguePractice.rounds[0].responses.map(response => response.verdict), ['unclear', 'unclear'])
      assert.equal(inconclusive.canComplete, false)
      await clickText('.question-card button', '回去看讲解')
      await go('.learning-map')
      await click(practice)
      await go('.question-card .practice-feedback')
      model.verify(undefined)
      await nextFromUnclear()
      state = await snapshot()
      assert.deepEqual(state.dialoguePractice.progress, inconclusive.dialoguePractice.progress)
      assert.deepEqual(state.dialoguePractice.rounds[0].responses, inconclusive.dialoguePractice.rounds[0].responses)
      assert.deepEqual(state.dialoguePractice.rounds[1].responses, [])
      assert.equal(state.canComplete, false)
      await page.screenshot({ path: join(evidence, '1456-unclear-next.png') })
      await show()
      return
    } else if (wrong) {
      assert.equal(state.canComplete, false)
      const unsent = '我还想问为什么要移项'
      const composer = 'textarea[aria-label="给教练的消息"]'
      if (checkDraft) await (await go(composer)).asLocator().fill(unsent)
      await next(scenario === 'hint-easier' ? '简单一点' : scenario === 'harder' ? '难一点' : '再练一道')
      if (checkDraft) {
        const valueInCard = async () => (await page.$$(card))[1].$eval(input, field => field.value)
        assert.equal(await page.$eval(composer, field => field.value), unsent)
        assert.equal(await valueInCard(), '')
        await show()
        const { payload, paused } = await pauseAndResume('.practice-actions button', '暂停')
        await page.waitForFunction(() => document.querySelectorAll('.question-card')[1]?.querySelector('[aria-label="题卡答案"]:not(:disabled)'))
        const result = {
          pauseSentChat: payload.message === unsent, storedChatAsAnswer: paused.dialoguePractice.draftAnswer === unsent,
          afterRefresh: await valueInCard(), chat: await page.$eval(composer, field => field.value),
          receipts: (await snapshot()).dialoguePractice.rounds[1].responses.length,
        }
        if (!recover) await (await page.$$(card))[1].evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await page.waitForFunction(() => {
          const field = document.querySelectorAll('.question-card')[1].querySelector('[aria-label="题卡答案"]')
          const rect = field.getBoundingClientRect()
          return document.elementFromPoint(rect.x + 5, rect.y + rect.height / 2) === field
        }, { timeout: 3500 })
        await page.screenshot({ path: join(evidence, '1544-' + scenario + '-new-card.png') })
        await show()
        test.diagnostic('1544 draft separation ' + scenario + ' ' + JSON.stringify(result))
        assert.deepEqual(result, { pauseSentChat: false, storedChatAsAnswer: false, afterRefresh: '', chat: unsent, receipts: 0 })
        assert.equal(payload.expectedPendingRequestId, null)
      }
      await fill(1, '8')
      if (recover) {
        await page.reload({ waitUntil: 'domcontentloaded' })
        await checkRecovery(page, 'recovered-answer', '8')
        await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
        await click('[data-testid="learn-question"]')
        await checkRecovery(page, 'detail', '8')
        const other = await page.browser().newPage()
        try {
          await other.setViewport({ width: 1440, height: 900 })
          await other.goto(page.url(), { waitUntil: 'domcontentloaded' })
          await checkRecovery(other, 'reopened', '8')
        } finally { await other.close(); await page.bringToFront() }
      }
      await submitAt(1)
      state = await responseAt(1, 1)
      assert.deepEqual(state.dialoguePractice.rounds[0].responses, [receipt])
      assert.equal(state.dialoguePractice.rounds[1].responses[0].verdict, 'correct')
      if (recover) {
        assert.equal(submissions.length, 2)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await go('.question-card:last-of-type .practice-feedback')
        assert.equal(await page.$eval('.question-card:last-of-type .practice-feedback', node => {
          const rect = node.getBoundingClientRect()
          return node.contains(document.elementFromPoint(rect.left + 10, rect.top + 12))
        }), true)
        await show()
      }
    } else if (scenario === 'unclear-continue') {
      assert.equal(state.canComplete, false)
      model.fail(undefined)
      await fill(0, '21')
      await submitAt(0)
      state = await responseAt(0, 2)
      assert.deepEqual(state.dialoguePractice.rounds[0].responses.map(item => item.verdict), ['unclear', 'correct'])
      assert.deepEqual(state.dialoguePractice.rounds[0].responses[0], receipt)
    }
    assert.equal(state.canComplete, true)
    assert.equal(state.question.userAnswer, initial.question.userAnswer)
    await show()
    const finish = () => clickText('.learning-controls button', '完成本题')
    let completionAt
    if (measured) await measure('complete', '/coaching/action', coachingPath, finish, async () => {
      const time = (await snapshot()).completion?.completedAt
      if (completionAt) assert.equal(time, completionAt)
      completionAt = time
      return !!time
    },
      () => location.pathname === '/student/wrong-book' || !!document.querySelector('.coaching-completed'), retryCommand)
    else await finish()
    const finished = await until(async () => {
      const state = await snapshot()
      return state.completion?.completedAt && state
    }, 'completion timestamp was not persisted')
    assert.ok(Number.isFinite(Date.parse(finished.completion.completedAt)))
    if (collect) {
      if (measured) {
        await go('[data-testid="learn-question"]:not(:disabled)')
        assert.equal(page.url(), detailUrl)
        assert.equal(new URL(page.url()).searchParams.get('notebook'), String(notebookId))
        await page.reload({ waitUntil: 'domcontentloaded' })
      } else await page.goto(detailUrl, { waitUntil: 'domcontentloaded' })
      await click('[data-testid="learn-question"]')
    } else {
      await clickText('.learning-controls button', '返回本次上传')
      await clickText('.start-learning', '查看学习记录')
    }
    await go('.coaching-completed')
    assert.equal(new URL(page.url()).pathname, session.pathname)
    await click(practice)
    await go(card + ' .practice-feedback')
    assert.equal(await page.$('.learning-controls > .practice-actions button'), null)
    assert.equal(await page.$('.question-card [aria-label="题卡答案"]:not(:disabled)'), null)
    await go('.learning-controls .stage-next:not(:disabled)')
    if (recover) {
      assert.match(await page.$eval('.learning-controls', node => node.innerText), /返回错题本/)
      assert.equal(await page.$eval('.question-card:last-of-type ' + input, node => node.value), '8')
      await page.screenshot({ path: join(evidence, '1543-completed.png') })
      test.diagnostic('1543 completed with two answers, feedback and return action, no practice shortcuts')
    }
    const reopened = await snapshot()
    assert.deepEqual(reopened.completion, finished.completion)
    assert.deepEqual(reopened.dialoguePractice.rounds, state.dialoguePractice.rounds)
    assert.deepEqual(reopened.dialoguePractice.progress, state.dialoguePractice.progress)
    assert.equal(reopened.question.userAnswer, initial.question.userAnswer)
    if (scenario === 'collected-no-reference') {
      const saved = (await call('photo-study/saved-questions')).find(item => item.id === candidate.id)
      assert.equal(saved?.sessionId, sessionId)
      assert.deepEqual(saved.assessment, { verdict: 'pending', correctAnswer: '', analysis: '' })
      await page.screenshot({ path: join(evidence, '1456-collected-no-reference-reopened.png') })
    } else if (collect) await page.screenshot({ path: join(evidence, '1456-collected-completed-reopened.png') })
    await show()
    test.diagnostic('same session, original answer, rounds, receipts, progress and completion time survived re-entry')
  })
}
