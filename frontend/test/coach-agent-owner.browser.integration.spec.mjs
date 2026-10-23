import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const enabled = !!process.env.COACH_AGENT_BROWSER_DATABASE_URL && !!process.env.CHROME_EXECUTABLE_PATH && !!process.env.CORE_CI_FRONTEND_DIST
// No browser interception: production pages call actual controllers/owners/PG.
// Only the login identity and upstream model response are synthetic.
test('Agent actual pages persist choices through real controllers and PostgreSQL in both entries', { skip: !enabled, timeout: 120000 }, async t => {
  const backend = fileURLToPath(new URL('../../backend/', import.meta.url))
  const child = spawn(process.execPath, ['--require', 'ts-node/register', 'test/fixtures/coach-agent-ui-server.ts'], { cwd: backend, env: { ...process.env, COACH_AGENT_BROWSER_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  child.stderr.on('data', chunk => { log += chunk })
  t.after(async () => {
    if (child.exitCode !== null) return
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    const force = setTimeout(() => child.kill('SIGKILL'), 5000)
    await exited; clearTimeout(force)
  })
  const port = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Agent fixture readiness timed out\n' + log)), 45000)
    child.once('error', error => { clearTimeout(timeout); reject(error) })
    child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Agent fixture exited ${code}\n${log}`)) })
    child.stdout.on('data', chunk => { log += chunk; const match = log.match(/COACH_AGENT_BROWSER_READY (\d+)/); if (match) { clearTimeout(timeout); resolve(Number(match[1])) } })
  })
  const base = `http://127.0.0.1:${port}`
  const fixture = await (await fetch(`${base}/api/acceptance/fixture`)).json()
  const state = async () => (await (await fetch(`${base}/api/acceptance/state`, { headers: { Authorization: `Bearer ${fixture.token}` } })).json()).data
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  t.after(() => browser.close())
  if (process.env.CAPTURE_SCREENSHOTS) await mkdir(process.env.CAPTURE_SCREENSHOTS, { recursive: true })
  for (const surface of ['ordinary', 'wrong']) {
    t.diagnostic(`Agent real owner browser: ${surface}`)
    const page = await browser.newPage(), errors = [], failedRequests = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }))
    try {
    await page.setViewport({ width: surface === 'ordinary' ? 1440 : 390, height: 1000 })
    await page.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
    const path = surface === 'ordinary' ? `/student/ai-teacher?session=${fixture.sessionId}` : `/student/ai-teacher/wrong-question/${fixture.wrongQuestionId}`
    const composer = surface === 'ordinary' ? '.chat-input' : '[aria-label="给教练的消息"]'
    const historyPath = surface === 'ordinary' ? `/api/student/chat-sessions/${fixture.sessionId}/messages` : `/api/student/wrong-questions/${fixture.wrongQuestionId}/coaching`
    const streamPath = surface === 'ordinary' ? `${historyPath}/stream` : `${historyPath}/action/stream`
    const awaitStream = () => page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === streamPath)
    let completedStreams = 0
    const checkStreamDone = async (pending, expectFailure = false) => {
      const response = await pending
      assert.equal(response.ok(), true, `${surface} stream must succeed`)
      // The page cancels its reader after done; Chrome may discard the streamed
      // response body. Inspect the actual server's finished bytes and UI state.
      const ordinal = completedStreams++
      let finished
      const deadline = Date.now() + 30000
      while (!finished && Date.now() < deadline) {
        finished = (await state()).apiResponses.filter(item => item.method === 'POST' && item.path === streamPath.slice(4))[ordinal]
        if (!finished) await new Promise(resolve => setTimeout(resolve, 25))
      }
      assert.ok(finished, `${surface} stream must finish before reload`)
      assert.equal(finished.status, 200)
      const body = finished.body
      const frames = body.split(/\r?\n\r?\n/).map(frame => ({
        event: frame.split(/\r?\n/).find(line => line.startsWith('event:'))?.slice(6).trim(),
        data: frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n'),
      }))
      assert.equal(frames.some(frame => frame.event === 'error'), expectFailure, `${surface} stream error: ${body}`)
      const done = frames.filter(frame => frame.event === 'done')
      if (expectFailure) { assert.equal(done.length, 0); return }
      assert.equal(done.length, 1, `${surface} must receive exactly one saved terminal event: ${body}`)
      const result = JSON.parse(done[0].data)
      if (surface === 'ordinary') {
        assert.ok(Number.isSafeInteger(result.id) && result.id > 0)
        assert.match(result.answerRef, /^tutor-answer:/)
        await page.waitForFunction(() => !document.querySelector('.stop-btn'))
      } else assert.equal(result.conversation.messages.at(-1).status, 'complete')
    }
    const checkPersisted = (saved, count) => {
      const messages = surface === 'ordinary' ? saved.ordinaryMessages : saved.wrongConversation.messages
      const answers = messages.filter(message => message.role === 'assistant')
      assert.equal(answers.length, count)
      for (const [index, answer] of answers.entries()) {
        if (surface === 'ordinary' && index === 0) {
          assert.equal(answer.agentState?.status, 'failed'); assert.equal(answer.contentType, 'process_failed'); assert.equal(answer.tutorAnswerIdentity, null)
          continue
        }
        assert.equal(answer.agentState?.status, index === 0 ? 'waiting' : 'completed')
        if (surface === 'ordinary') {
          assert.equal(answer.contentType, null)
          assert.equal(answer.tutorAnswerIdentity?.availability, 'active')
          assert.equal(answer.tutorAnswerIdentity.deletedAt, null)
          assert.match(answer.tutorAnswerIdentity.publicId, /^[0-9a-f-]{36}$/)
        } else assert.equal(answer.status, 'complete')
      }
    }
    const history = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname === historyPath)
    const checkHealth = async response => {
      if (!response) return
      const health = await response
      assert.equal(health.ok(), true, `${surface} public health must succeed`)
      assert.equal((await health.json()).data.checks.database, 'connected')
    }
    const awaitHealth = () => surface === 'ordinary' ? page.waitForResponse(response => new URL(response.url()).pathname === '/api/health') : null
    const initialHealth = awaitHealth()
    await page.goto(base + path)
    const historyResponse = await history
    assert.equal(historyResponse.ok(), true, `${surface} initial history: ${await historyResponse.text()}`)
    await checkHealth(initialHealth)
    await page.waitForSelector(composer)
    await page.type(composer, '生成互动卡，帮助我梳理证明题')
    const sendButton = surface === 'ordinary' ? 'button.send-btn' : '.input-row button[type="submit"]'
    await page.waitForFunction(selector => {
      const button = document.querySelector(selector)
      return button && !button.disabled
    }, {}, sendButton)
    if (surface === 'ordinary') assert.equal((await fetch(`${base}/api/acceptance/fail-initial-final`, { method: 'POST', headers: { Authorization: `Bearer ${fixture.token}` } })).ok, true)
    const initialStream = awaitStream()
    await page.keyboard.press('Enter')
    const block = '[data-block-id="toString"]'
    await page.waitForSelector(`${block} input[type="radio"]`)
    await page.waitForFunction(selector => !document.querySelector(selector)?.disabled, {}, `${block} fieldset`)
    assert.equal(await page.$$eval(`${block} input[type="radio"]`, elements => elements.length), 5)
    assert.equal(await page.$$eval('[data-block-type="steps"] li', elements => elements.length), 2)
    assert.ok(await page.$('[data-block-type="flow"]'))
    await checkStreamDone(initialStream, surface === 'ordinary')
    const initial = await state()
    checkPersisted(initial, 1)
    await page.click(`${block} .coach-options label:nth-of-type(5)`)
    await page.type(`${block} textarea`, '我想先解释自己的理解')
    assert.equal((await state()).apiRequests.filter(request => request.method === 'POST').length, initial.apiRequests.filter(request => request.method === 'POST').length, 'editing a card has no command side effect')
    if (surface !== 'ordinary') await page.reload()
    await page.waitForSelector(`${block} input[type="radio"]:checked`)
    assert.equal(await page.$eval(`${block} textarea`, element => element.value), '我想先解释自己的理解')
    assert.equal((await fetch(`${base}/api/acceptance/fail-continuation`, { method: 'POST', headers: { Authorization: `Bearer ${fixture.token}` } })).ok, true)
    const submittedStream = awaitStream()
    await page.click(`${block} .agent-submit`)
    await page.waitForSelector(`${block} .agent-saved`)
    if (surface === 'ordinary') {
      await checkStreamDone(submittedStream, true)
      await page.waitForSelector('.agent-resume')
      const failed = await state()
      assert.equal(failed.ordinaryMessages.length, 4)
      assert.equal(failed.ordinaryMessages.at(-1).contentType, 'process_failed')
      assert.equal(failed.ordinaryMessages.at(-1).tutorAnswerIdentity, null)
      await page.reload()
      await page.waitForSelector('.agent-resume')
      assert.equal(await page.$eval(`${block} fieldset`, element => element.disabled), true)
      assert.equal((await fetch(`${base}/api/acceptance/fail-preparation`, { method: 'POST', headers: { Authorization: `Bearer ${fixture.token}` } })).ok, true)
      const retryFailure = awaitStream()
      await page.click('.agent-resume'); await checkStreamDone(retryFailure, true)
      await page.waitForFunction(() => !document.querySelector('.stop-btn'))
      assert.ok(await page.$('.agent-resume'))
      assert.ok((await page.evaluate(() => document.body.innerText)).includes(failed.ordinaryMessages.at(-1).content), 'preparation failure preserves displayed saved prefix')
      assert.equal((await state()).ordinaryMessages.at(-1).content, failed.ordinaryMessages.at(-1).content)
      const retryStream = awaitStream()
      await page.click('.agent-resume')
      await checkStreamDone(retryStream)
      assert.deepEqual((await state()).ordinaryMessages.map(message => [message.id, message.sequence]), failed.ordinaryMessages.map(message => [message.id, message.sequence]))
    } else {
      await checkStreamDone(submittedStream, true)
      const failed = await state(), ids = failed.wrongConversation.messages.map(message => message.id)
      assert.equal(failed.wrongConversation.messages.length, 4)
      assert.equal(failed.wrongConversation.messages.at(-1).status, 'failed')
      await page.reload(); await page.waitForSelector('.incomplete button')
      await page.waitForFunction(() => !document.querySelector('.incomplete button').disabled)
      const retryStream = awaitStream(); await page.click('.incomplete button'); await checkStreamDone(retryStream)
      assert.deepEqual((await state()).wrongConversation.messages.map(message => message.id), ids)
    }
    await page.waitForFunction(() => document.body.innerText.includes('收到你的回答，我们继续检查条件与结论的关系。'))
    checkPersisted(await state(), 2)
    const restoredHealth = awaitHealth()
    const restoredHistory = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname === historyPath)
    await page.reload()
    await page.waitForSelector(`${block} .agent-saved`)
    await checkHealth(restoredHealth)
    assert.equal(await page.$eval(`${block} fieldset`, element => element.disabled), true)
    assert.equal(await page.$eval(`${block} textarea`, element => element.value), '我想先解释自己的理解')
    const saved = await state(), messages = surface === 'ordinary' ? saved.ordinaryMessages : saved.wrongConversation.messages
    checkPersisted(saved, 2)
    const restoredResponse = await restoredHistory
    assert.equal(restoredResponse.ok(), true)
    const projection = (await restoredResponse.json()).data
    const publicMessages = surface === 'ordinary' ? Array.isArray(projection) ? projection : projection.items : projection.conversation.messages
    const publicAnswers = publicMessages.filter(message => message.role === 'assistant')
    assert.equal(publicAnswers.length, 2)
    for (const answer of publicAnswers) {
      assert.equal('agentState' in answer, false)
      if (surface === 'ordinary') {
        if (answer === publicAnswers[0]) { assert.equal(answer.contentType, 'process_failed'); assert.equal(answer.answerRef, undefined); continue }
        assert.equal(answer.contentType, null)
        assert.equal(answer.feedbackUnavailable, undefined)
        const persisted = messages.find(message => message.id === answer.id)
        assert.equal(answer.answerRef, `tutor-answer:${persisted.tutorAnswerIdentity.publicId}`)
      } else assert.equal(answer.status, 'complete')
    }
    const source = messages.find(message => message.agentState?.ui?.presentations?.some(presentation => presentation.blocks.some(item => item.id === 'toString')))
    const presentation = source.agentState.ui.presentations.find(presentation => presentation.blocks.some(item => item.id === 'toString'))
    assert.equal(presentation.submissions.length, 1)
    assert.equal(presentation.submissions[0].optionId, 'option-4')
    assert.equal(presentation.submissions[0].notes, '我想先解释自己的理解')
    assert.equal(messages.filter(message => message.role === 'user').length, 2)
    assert.match(messages.filter(message => message.role === 'user')[1].content, /其他/)
    assert.ok(saved.modelRequests.some(request => request.tools?.some(tool => tool.function.name === 'present_learning_ui')))
    assert.ok(saved.modelRequests.some(request => request.messages.some(message => message.role === 'tool')))
    assert.equal(saved.wrongConversation.practiceSubmissions, undefined)
    assert.equal(saved.wrongConversation.completion, undefined)
    assert.equal(saved.isMastered, 0)
    const submits = saved.apiRequests.filter(request => request.path === streamPath.slice(4) && request.body?.agentSubmission)
    assert.ok(submits.every(request => request.body.agentUiVersion === 1 && !('label' in request.body.agentSubmission)))
    assert.equal(submits.length, surface === 'ordinary' ? 3 : 2); for (const request of submits) assert.deepEqual(request.body.agentSubmission, submits[0].body.agentSubmission)
    assert.deepEqual(errors, [])
    assert.equal(await page.$('.connection-error-banner'), null, `${surface} must not show a connection failure`)
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /网络连接暂不可用|页面数据尚未恢复/)
    if (surface === 'ordinary') {
      assert.equal(await page.$$eval('.process-status', elements => elements.length), 1, 'only the original failed UI publication remains incomplete')
      assert.equal(await page.$$eval('.answer-feedback button', elements => elements.length), 2)
    }
    await page.$eval(`${block} .agent-saved`, element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.waitForFunction(selector => {
      const element = document.querySelector(selector), rect = element?.getBoundingClientRect()
      return rect && rect.top >= 0 && rect.bottom <= window.innerHeight
    }, {}, `${block} .agent-saved`)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, `agent-real-owner-${surface}.png`), fullPage: true })
    if (surface === 'ordinary') for (const kind of ['multiple_choice', 'true_false']) {
      await page.type(composer, kind === 'multiple_choice' ? '生成多选练习' : '生成判断练习')
      const generated = awaitStream(); await page.keyboard.press('Enter'); await checkStreamDone(generated)
      const cards = await page.$$('.ai-coach-question-card'), current = cards.at(-1)
      assert.ok(current)
      const controls = await current.$$(kind === 'multiple_choice' ? 'input[type="checkbox"]' : 'input[type="radio"]')
      assert.equal(controls.length, kind === 'multiple_choice' ? 3 : 2)
      await controls[0].click(); if (kind === 'multiple_choice') await controls[1].click()
      const submit = await current.$('.ai-coach-submit'), answered = awaitStream()
      await submit.click(); await checkStreamDone(answered)
      const legacySaved = await state()
      assert.match(legacySaved.ordinaryMessages.at(-2).content, /AI_COACH_ANSWER/)
      assert.ok(legacySaved.ordinaryMessages.at(-2).content.includes(kind))
      assert.equal(legacySaved.ordinaryMessages.at(-1).contentType, null)
      assert.ok(legacySaved.modelRequests.at(-1).messages[0].content.includes('multiple_choice'))
      assert.ok(legacySaved.modelRequests.at(-1).messages[0].content.includes('true_false'))
    }
    } catch (error) {
      const [pageText, saved] = await Promise.all([
        page.evaluate(() => document.body.innerText).catch(cause => `Page unavailable: ${cause.message}`),
        state().catch(cause => ({ stateError: cause.message })),
      ])
      t.diagnostic(JSON.stringify({ surface, url: page.url(), pageText, errors, failedRequests, saved, fixtureLog: log }, null, 2))
      throw new Error(`${surface}: ${error.message}`, { cause: error })
    } finally { await page.close() }
  }
})
