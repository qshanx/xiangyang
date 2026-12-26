import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createRequire } from 'node:module'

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
  await t.test('#1203 撤权后续问不再使用旧教材，原会话刷新可读', async () => {
    const page = await browser.newPage()
    const original = '这是之前已保存的合成教材讲解。'
    const reply = '收到你的回答，我们继续检查条件与结论的关系。'
    const evidence = process.env.CAPTURE_SCREENSHOTS
    try {
      await page.setViewport({ width: 1440, height: 1000 })
      await page.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
      await page.goto(base + `/student/ai-teacher?session=${fixture.revokeSessionId}`)
      await page.waitForFunction(text => document.querySelector('.messages-area')?.textContent.includes(text), {}, original)
      const before = await state()
      const changed = await fetch(base + '/api/acceptance/revoke-textbook', { method: 'POST', headers: { Authorization: `Bearer ${fixture.token}` } })
      assert.equal(changed.status, 200)
      await page.type('.chat-input', '然后呢？继续说说后面的内容。')
      await page.click('.send-btn')
      await page.waitForFunction(text => [...document.querySelectorAll('.message-row.assistant')].some(row =>
        row.textContent.includes(text) && !!row.querySelector('.answer-actions')), {}, reply)
      const after = await state()
      assert.equal(after.revokedMessages.length, 4)
      assert.equal(after.revokedMessages[1].id, before.revokedMessages[1].id)
      assert.equal(after.revokedMessages[3].content, reply)
      assert.deepEqual(after.revokedMessages[3].sources ?? [], [])
      const requests = after.modelRequests.slice(before.modelRequests.length).filter(request =>
        request.messages.some(message => message.content === '然后呢？继续说说后面的内容。'))
      assert.equal(requests.length, 1)
      const transcript = JSON.stringify(requests[0].messages)
      assert.ok(transcript.includes('请用中文和我练习英语。'))
      assert.ok(!transcript.includes(original) && !transcript.includes('SYNTHETIC_1203_OLD_TOOL'))
      assert.ok(!requests[0].tools?.some(tool => tool.function?.name === 'search_learning_material'))
      const savedIds = after.revokedMessages.map(row => row.id)
      await page.reload()
      await page.waitForFunction((old, current) => {
        const text = document.querySelector('.messages-area')?.textContent || ''
        return text.includes(old) && text.includes(current)
      }, {}, original, reply)
      assert.deepEqual((await state()).revokedMessages.map(row => row.id), savedIds)
      if (evidence) {
        await page.screenshot({ path: join(evidence, '1203-revocation-reloaded.png') })
        await writeFile(join(evidence, '1203-revocation.json'), JSON.stringify({ savedIds, newSourceCount: 0,
          oldMaterialSent: false, oldSearchResultSent: false, originalAndNewReplyVisibleAfterReload: true }, null, 2))
      }
    } finally { await page.close() }
  })
  await t.test('#996 exact triangle cards retain their source through grading and reload', async () => {
    const trianglePage = await browser.newPage()
    try {
      await trianglePage.setViewport({ width: 1440, height: 1000 })
      await trianglePage.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
      const path = `/student/ai-teacher?session=${fixture.gradingSessionId}`
      await trianglePage.goto(base + path)
      await trianglePage.waitForFunction(() => document.querySelectorAll('.ai-coach-question-card').length === 2)
      const verifyFeedback = (expected, scroll = false) => trianglePage.waitForFunction((text, center) => {
        const row = [...document.querySelectorAll('.message-row.assistant')].find(item => item.querySelector('.msg-text')?.textContent.includes(text))
        const citations = [...(row?.querySelectorAll('.source-location') || [])]
        if (citations.length !== 1 || !citations[0].textContent.includes('认识三角形 (1-1)')) return false
        if (center) row.scrollIntoView({ block: 'center', behavior: 'instant' })
        return true
      }, {}, expected, scroll)
      const checks = [
        [0, 0, '重做提示：先找顶点 B，再排除两条经过 B 的边。'],
        [1, 1, '这次选择正确'],
      ]
      for (const [ordinal, selected, expected] of checks) {
        const card = (await trianglePage.$$('.ai-coach-question-card'))[ordinal]
        const radios = await card.$$('input[type="radio"]')
        await radios[selected].click()
        await (await card.$('.ai-coach-submit')).click()
        await verifyFeedback(expected, true)
        const rows = (await state()).gradingMessages
        assert.match(rows.at(-1).content, new RegExp(expected))
        assert.deepEqual(rows.at(-1).sources.map(ref => ref.sectionCode), ['1-1'])
        if (process.env.CAPTURE_SCREENSHOTS) await trianglePage.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, `triangles-${ordinal === 0 ? 'wrong' : 'correct'}.png`) })
      }
      await trianglePage.reload()
      await trianglePage.waitForFunction(() => [...document.querySelectorAll('.ai-coach-question-card')].length === 2
        && document.body.textContent.includes('先找顶点 B') && document.body.textContent.includes('这次选择正确'))
      for (const [, , expected] of checks) await verifyFeedback(expected)
      assert.deepEqual(await trianglePage.$$eval('.ai-coach-question-card', cards => cards.map(card => [...card.querySelectorAll('input[type=radio]')].findIndex(radio => radio.checked))), [0, 1])
      await trianglePage.type('.chat-input', '接着学三角形')
      await trianglePage.keyboard.press('Enter')
      await verifyFeedback('接着看一个例子：三个点不共线', true)
      const saved = (await state()).gradingMessages
      assert.equal(saved.filter(row => row.role === 'user' && row.content.includes('[AI_COACH_ANSWER]')).length, 2)
      assert.deepEqual(saved.at(-1).sources.map(ref => ref.sectionCode), ['1-1'])
      if (process.env.CAPTURE_SCREENSHOTS) await trianglePage.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, 'triangles-reloaded.png') })
    } finally { await trianglePage.close() }
  })
  for (const surface of ['ordinary', 'wrong']) {
    t.diagnostic(`Agent real owner browser: ${surface}`)
    const page = await browser.newPage(), errors = [], failedRequests = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }))
    try {
    await page.setViewport({ width: 1440, height: 1000 })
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
    const block = '[data-block-id="toString"]', card = '.agent-presentation:has([data-block-id="toString"])'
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
    await page.type('[data-block-id="next-step"] input', '把结论代回已知条件')
    assert.equal(await page.$$eval(`${card} .agent-submit`, nodes => nodes.length), 1)
    assert.equal((await state()).apiRequests.filter(request => request.method === 'POST').length, initial.apiRequests.filter(request => request.method === 'POST').length, 'editing a card has no command side effect')
    if (surface !== 'ordinary') await page.reload()
    await page.waitForSelector(`${block} input[type="radio"]:checked`)
    assert.equal(await page.$eval(`${block} textarea`, element => element.value), '我想先解释自己的理解')
    assert.equal((await fetch(`${base}/api/acceptance/fail-continuation`, { method: 'POST', headers: { Authorization: `Bearer ${fixture.token}` } })).ok, true)
    const submittedStream = awaitStream()
    await page.click(`${card} .agent-submit`)
    await page.waitForSelector(`${card} .agent-saved`)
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
    await page.waitForSelector(`${card} .agent-saved`)
    await checkHealth(restoredHealth)
    assert.equal(await page.$eval(`${block} fieldset`, element => element.disabled), true)
    assert.equal(await page.$eval(`${block} textarea`, element => element.value), '我想先解释自己的理解')
    assert.equal(await page.$eval('[data-block-id="next-step"] input', element => element.value), '把结论代回已知条件')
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
    assert.equal(presentation.version, 2)
    assert.deepEqual(presentation.submissions[0].answers, [{ blockId: 'toString', optionId: 'option-4', notes: '我想先解释自己的理解' }, { blockId: 'next-step', values: { plan: '把结论代回已知条件' } }])
    assert.equal(messages.filter(message => message.role === 'user').length, 2)
    assert.match(messages.filter(message => message.role === 'user')[1].content, /其他/)
    assert.ok(saved.modelRequests.some(request => request.tools?.some(tool => tool.function.name === 'present_learning_ui')))
    assert.ok(saved.modelRequests.some(request => request.messages.some(message => message.role === 'tool')))
    assert.equal(saved.wrongConversation.practiceSubmissions, undefined)
    assert.equal(saved.wrongConversation.completion, undefined)
    assert.equal(saved.isMastered, 0)
    const submits = saved.apiRequests.filter(request => request.path === streamPath.slice(4) && request.body?.agentSubmission)
    assert.ok(submits.every(request => request.body.agentUiVersion === 2 && request.body.agentSubmission.version === 2 && !('label' in request.body.agentSubmission)))
    assert.equal(submits.length, surface === 'ordinary' ? 3 : 2); for (const request of submits) assert.deepEqual(request.body.agentSubmission, submits[0].body.agentSubmission)
    assert.deepEqual(errors, [])
    assert.equal(await page.$('.connection-error-banner'), null, `${surface} must not show a connection failure`)
    assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /网络连接暂不可用|页面数据尚未恢复/)
    if (surface === 'ordinary') {
      assert.equal(await page.$$eval('.process-status', elements => elements.length), 1, 'only the original failed UI publication remains incomplete')
      assert.equal(await page.$$eval('.answer-feedback button', elements => elements.length), 2)
    }
    await page.$eval(`${card} .agent-saved`, element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.waitForFunction(selector => {
      const element = document.querySelector(selector), rect = element?.getBoundingClientRect()
      return rect && rect.top >= 0 && rect.bottom <= window.innerHeight
    }, {}, `${card} .agent-saved`)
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
    await page.type(composer, '画箱线图，比较甲乙两班')
    const plotStream = awaitStream(); await page.keyboard.press('Enter'); await checkStreamDone(plotStream)
    const plot = '[data-block-id="box-plot"]'
    await page.waitForSelector(`${plot} svg[role="img"]`)
    const geometry = await page.$eval(`${plot} svg`, svg => ({
      boxes: [...svg.querySelectorAll('rect')].map(rect => [Number(rect.getAttribute('x')), Number(rect.getAttribute('width'))]),
      medians: [...svg.querySelectorAll('.box-median')].map(line => Number(line.getAttribute('x1'))),
      whiskers: [...svg.querySelectorAll('.box-whisker')].map(line => [Number(line.getAttribute('x1')), Number(line.getAttribute('x2'))]),
      ticks: [...svg.querySelectorAll('text')].slice(-5).map(text => text.textContent),
    }))
    assert.deepEqual(geometry.boxes, [[223, 164], [264, 164]])
    assert.deepEqual(geometry.medians, [305, 346])
    assert.deepEqual(geometry.whiskers, [[100, 510], [141, 510]])
    assert.deepEqual(geometry.ticks, ['50', '62.5', '75', '87.5', '100'])
    assert.match(await page.$eval(plot, element => element.innerText), /甲班[\s\S]*50[\s\S]*65[\s\S]*75[\s\S]*85[\s\S]*100/)
    assert.match(await page.$eval(plot, element => element.innerText), /乙班[\s\S]*55[\s\S]*70[\s\S]*80[\s\S]*90/)
    await page.reload(); await page.waitForSelector(`${plot} svg[role="img"]`)
    assert.match(await page.$eval(plot, element => element.innerText), /甲班[\s\S]*75/)
    if (surface === 'wrong') {
      const reachable = await page.$eval(`${plot} .agent-math`, element => {
        element.scrollLeft = element.scrollWidth
        const cell = element.querySelector('thead th:last-child')?.getBoundingClientRect(), bounds = element.getBoundingClientRect()
        return !!cell && cell.right <= bounds.right + 1
      })
      assert.equal(reachable, true, 'narrow-screen table scroll exposes the maximum column')
    }
    await page.$eval(plot, element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, `agent-box-plot-${surface}.png`), fullPage: true })
    if (surface === 'ordinary') {
      await page.type(composer, '画箱线图，只画单组甲班')
      const singleStream = awaitStream(); await page.keyboard.press('Enter'); await checkStreamDone(singleStream)
      const single = await page.$$(`${plot} svg[role="img"]`)
      assert.equal(single.length, 2)
      assert.equal(await single[1].$$eval('rect', elements => elements.length), 1)
      assert.deepEqual(await single[1].$$eval('text', elements => elements.slice(-5).map(element => element.textContent)), ['50', '62.5', '75', '87.5', '100'])
      const colors = []
      for (const theme of ['garden', 'smart-blue']) {
        await page.evaluate(theme => localStorage.setItem('xy-student-style-theme', theme), theme)
        await page.reload(); await page.waitForSelector(`${plot} .box-median`)
        colors.push(await page.$eval(`${plot} .box-median`, line => {
          const probe = document.createElement('span')
          probe.style.color = 'var(--color-primary-dark)'; line.parentElement.append(probe)
          const expected = getComputedStyle(probe).color, actual = getComputedStyle(line).stroke
          probe.remove(); return { expected, actual }
        }))
      }
      assert.ok(colors.every(({ expected, actual }) => expected === actual), 'plot consumes the active theme')
      assert.notEqual(colors[0].actual, colors[1].actual, 'theme switch changes plot colors')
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

  // A real guide map must retain both the Agent card and the composer's reading entry.
  const { PrismaClient } = createRequire(new URL('../../backend/package.json', import.meta.url))('@prisma/client')
  const mapDb = new PrismaClient({ datasources: { db: { url: process.env.COACH_AGENT_BROWSER_DATABASE_URL } } })
  t.after(() => mapDb.$disconnect())
  const original = await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: fixture.wrongQuestionId }, include: { question: true } })
  // AC-04: independently create real v1 multi-block cards and save only one answer
  // before the current v2 page loads; old partial receipts must stay per-block.
  const compatibilityHeaders = { Authorization: `Bearer ${fixture.token}`, 'Content-Type': 'application/json' }
  const compatibilityPost = async (path, body) => {
    const response = await fetch(base + path, { method: 'POST', headers: compatibilityHeaders, body: JSON.stringify(body) })
    assert.equal(response.ok, true, `${path}: ${response.status}`)
    return response.text()
  }
  const seedSession = await mapDb.chatSession.findUniqueOrThrow({ where: { id: fixture.sessionId } })
  for (const surface of ['ordinary', 'wrong']) {
    const compatibilityQuestion = surface === 'wrong' ? await mapDb.question.create({ data: { questionBankId: original.question.questionBankId, type: 'proof',
      title: 'v1 部分回答独立兼容题', content: {}, correctAnswer: original.correctAnswer, createdById: original.userId } }) : null
    const created = surface === 'ordinary'
      ? await mapDb.chatSession.create({ data: { userId: original.userId, selectedKbIds: '[]', selectedModelId: seedSession.selectedModelId, title: 'v1 部分回答兼容验收', subject: '数学' } })
      : await mapDb.wrongQuestion.create({ data: { userId: original.userId, questionId: compatibilityQuestion.id, sourceType: 'manual', userAnswer: '待核对', correctAnswer: original.correctAnswer } })
    const historyPath = surface === 'ordinary' ? `/api/student/chat-sessions/${created.id}/messages` : `/api/student/wrong-questions/${created.id}/coaching`
    const streamPath = historyPath + (surface === 'ordinary' ? '/stream' : '/action/stream')
    const route = surface === 'ordinary' ? `/student/ai-teacher?session=${created.id}` : `/student/ai-teacher/wrong-question/${created.id}`
    const read = async () => surface === 'ordinary'
      ? mapDb.chatMessage.findMany({ where: { sessionId: created.id }, orderBy: { sequence: 'asc' } })
      : (await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: created.id } })).coachingState.conversation.messages
    if (surface === 'wrong') await compatibilityPost(historyPath + '/action', { action: 'conversation_stage', requestId: `legacy-stage-${created.id}`, stage: 'guide', targetStage: 'explain', message: '' })
    await compatibilityPost('/api/acceptance/next-legacy-multi', {})
    const generate = surface === 'ordinary' ? { content: '生成互动卡，分别回答旧问题', agentUiVersion: 1 }
      : { action: 'conversation_send', stage: 'explain', message: '生成互动卡，分别回答旧问题', requestId: `legacy-multi-${created.id}`, agentUiVersion: 1 }
    const generated = await compatibilityPost(streamPath, generate)
    assert.match(generated, /event: done/); assert.doesNotMatch(generated, /event: error/)
    const source = (await read()).find(message => message.agentState?.ui?.presentations?.length)
    const presentation = source.agentState.ui.presentations[0]
    assert.equal(presentation.version, 1); assert.equal(presentation.submissions.length, 0)
    assert.equal(presentation.blocks.filter(block => ['choice', 'fill_blank'].includes(block.type)).length, 2)
    const first = { presentationId: presentation.id, version: 1, requestId: `legacy-first-${surface}-${created.id}`, blockId: 'toString', optionId: 'option-0', notes: '旧客户端已保存的原始补充' }
    const submit = surface === 'ordinary' ? { content: '', agentUiVersion: 1, agentSubmission: first }
      : { action: 'conversation_send', stage: 'explain', message: '', requestId: first.requestId, agentUiVersion: 1, agentSubmission: first }
    const partial = await compatibilityPost(streamPath, submit)
    assert.match(partial, /event: done/); assert.doesNotMatch(partial, /event: error/)
    const firstReceipt = (await read()).find(message => message.id === source.id).agentState.ui.presentations[0].submissions[0]
    assert.deepEqual(firstReceipt, { ...first, savedAt: firstReceipt.savedAt })
    const page = await browser.newPage(), errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
      await page.setViewport({ width: 1440, height: 1000 })
      const card = `[data-presentation-id="${presentation.id}"]`, choice = `${card} [data-block-id="toString"]`, fill = `${card} [data-block-id="next-step"]`
      const awaitHistory = () => page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname === historyPath)
      const initialHistory = awaitHistory()
      await page.goto(base + route)
      const initialResponse = await initialHistory
      assert.equal(new URL(initialResponse.url()).searchParams.get('agentUiVersion'), '2')
      assert.equal(initialResponse.ok(), true)
      await page.waitForSelector(`${choice} .agent-saved`)
      assert.equal(await page.$eval(`${choice} fieldset`, node => node.disabled), true)
      assert.equal(await page.$eval(`${choice} input[type="radio"]:checked`, node => node.value), 'A')
      assert.equal(await page.$eval(`${choice} textarea`, node => node.value), first.notes)
      assert.equal(await page.$eval(`${fill} input`, node => node.disabled), false)
      assert.equal(await page.$$eval(`${card} .agent-group-actions`, nodes => nodes.length), 0, 'v1 partial card does not gain group confirmation')
      // Reload while still partially answered; only the unsaved block stays editable.
      const partialHistory = awaitHistory()
      await page.reload(); await partialHistory
      await page.waitForSelector(`${choice} .agent-saved`)
      assert.equal(await page.$eval(`${fill} input`, node => node.disabled), false)
      const getPartial = (await read()).find(message => message.id === source.id).agentState.ui.presentations[0]
      assert.equal(getPartial.version, 1); assert.deepEqual(getPartial.submissions, [firstReceipt])
      await page.type(`${fill} input`, '新页面补答剩余旧问题')
      await page.type(`${fill} textarea`, '第二块原始补充')
      const response = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === streamPath)
      await page.click(`${fill} .agent-submit`)
      const submitted = await response
      assert.equal(submitted.ok(), true)
      const payload = JSON.parse(submitted.request().postData())
      assert.equal(payload.agentUiVersion, 2); assert.equal(payload.agentSubmission.version, 1)
      assert.equal(payload.agentSubmission.presentationId, presentation.id); assert.equal(payload.agentSubmission.blockId, 'next-step')
      assert.deepEqual(payload.agentSubmission.values, { plan: '新页面补答剩余旧问题' }); assert.equal(payload.agentSubmission.notes, '第二块原始补充')
      assert.equal('answers' in payload.agentSubmission, false)
      await page.waitForSelector(`${fill} .agent-saved`)
      await page.waitForFunction(() => !document.querySelector('.stop-btn') && !document.querySelector('.thinking-indicator') && !document.querySelector('.streaming-cursor'))
      let terminal
      const deadline = Date.now() + 30000
      while (!terminal && Date.now() < deadline) {
        terminal = (await state()).apiResponses.filter(item => item.method === 'POST' && item.path === streamPath.slice(4))[2]
        if (!terminal?.body.includes('event: done')) { terminal = undefined; await new Promise(resolve => setTimeout(resolve, 25)) }
      }
      assert.ok(terminal); assert.doesNotMatch(terminal.body, /event: error/)
      const finalHistory = awaitHistory()
      await page.reload(); const refreshed = await finalHistory
      assert.equal(refreshed.ok(), true)
      const publicValue = (await refreshed.json()).data
      const publicMessages = surface === 'ordinary' ? Array.isArray(publicValue) ? publicValue : publicValue.items : publicValue.conversation.messages
      const publicSource = publicMessages.find(message => message.id === source.id)
      const publicCard = publicSource.agentUi.presentations.find(item => item.id === presentation.id)
      assert.equal(publicCard.version, 1); assert.equal(publicCard.submissions.length, 2)
      assert.deepEqual(publicCard.submissions[0], firstReceipt)
      assert.deepEqual(publicCard.submissions[1], { ...payload.agentSubmission, savedAt: publicCard.submissions[1].savedAt })
      await page.waitForSelector(`${fill} .agent-saved`)
      assert.equal(await page.$$eval(`${card} .agent-saved`, nodes => nodes.length), 2)
      assert.equal(await page.$eval(`${fill} input`, node => node.value), '新页面补答剩余旧问题')
      assert.equal(await page.$eval(`${fill} input`, node => node.disabled), true)
      assert.equal(await page.$eval(`${choice} textarea`, node => node.value), first.notes)
      const messages = await read(), persisted = messages.find(message => message.id === source.id).agentState.ui.presentations[0]
      assert.equal(messages.length, 6); assert.equal(persisted.version, 1); assert.deepEqual(persisted.submissions, publicCard.submissions)
      assert.deepEqual(errors, [])
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, `agent-real-owner-partial-v1-${surface}.png`), fullPage: true })
      t.diagnostic(`verified: ${surface} real owner v1 partial receipt reloads on v2 page, remaining block submits version1, and both original per-block receipts survive another reload`)
    } finally { await page.close() }
  }
  const mapQuestion = await mapDb.question.create({ data: { questionBankId: original.question.questionBankId, type: 'proof',
    title: '合成地图独立题：证明两个三角形全等', content: {}, correctAnswer: original.correctAnswer, createdById: original.userId } })
  const mapWrong = await mapDb.wrongQuestion.create({ data: { userId: original.userId, questionId: mapQuestion.id,
    sourceType: 'manual', userAnswer: '合成地图作答', correctAnswer: original.correctAnswer } })
  const mapPath = `/api/student/wrong-questions/${mapWrong.id}/coaching`
  const headers = { Authorization: `Bearer ${fixture.token}`, 'Content-Type': 'application/json' }
  const generated = await fetch(base + mapPath + '/action/stream', { method: 'POST', headers, body: JSON.stringify({
    action: 'conversation_send', stage: 'guide', requestId: `learning-map-${mapWrong.id}`, message: '生成互动卡，作为当前学习地图', agentUiVersion: 1,
  }) })
  assert.equal(generated.ok, true)
  const generatedBody = await generated.text()
  assert.match(generatedBody, /event: done/); assert.doesNotMatch(generatedBody, /event: error/)
  const mapSaved = await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: mapWrong.id } })
  const mapState = mapSaved.coachingState, mapSource = mapState.conversation.messages.find(message => message.role === 'assistant')
  assert.equal(mapState.conversation.stage, 'guide'); assert.ok(mapSource.agentState.ui.presentations.length)
  // Saved synthetic reading steps are fixture data; card creation/submission use the actual owner.
  await mapDb.wrongQuestion.update({ where: { id: mapWrong.id }, data: { coachingState: { ...mapState,
    learningMap: { content: mapSource.content, recordedAt: new Date().toISOString(), steps: [
      { title: '地图第一步', content: '先读取原题所有条件。' }, { title: '地图第二步', content: '再核对对应关系。' },
    ] },
  } } })
  const beforeReading = (await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: mapWrong.id } })).coachingState
  const beforeRequests = await state(), mapPage = await browser.newPage(), mapErrors = []
  mapPage.on('pageerror', error => mapErrors.push(error.message))
  try {
    await mapPage.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
    await mapPage.setViewport({ width: 1440, height: 900 })
    await mapPage.goto(`${base}/student/ai-teacher/wrong-question/${mapWrong.id}`)
    const mapBlock = '.learning-map [data-block-id="toString"]', composer = '[aria-label="给教练的消息"]'
    await mapPage.waitForSelector(`${mapBlock} input[type="radio"]`)
    await mapPage.click(`${mapBlock} .coach-options label:nth-of-type(1)`)
    await mapPage.type(`${mapBlock} textarea`, '地图卡片原始补充')
    await mapPage.type(composer, '保留输入草稿')
    for (const width of [1440]) {
      await mapPage.setViewport({ width, height: 1000 })
      await mapPage.waitForSelector('.map-composer-actions .step-entry')
      assert.equal(await mapPage.$$eval('.step-entry', nodes => nodes.length), 1)
      const geometry = await mapPage.evaluate(() => {
        const entry = document.querySelector('.map-composer-actions .step-entry').getBoundingClientRect()
        const input = document.querySelector('[aria-label="给教练的消息"]').getBoundingClientRect()
        return { top: entry.top, bottom: entry.bottom, height: entry.height, inputTop: input.top, viewport: innerHeight }
      })
      assert.ok(geometry.top >= 0 && geometry.bottom <= geometry.viewport && geometry.height >= 44)
      assert.ok(geometry.bottom <= geometry.inputTop + 1, 'map reading entry stays above the composer')
      await mapPage.click('.map-composer-actions .step-entry')
      await mapPage.waitForFunction(() => document.querySelector('.learning-map .step-position')?.textContent.includes('1 / 2')
        && document.activeElement?.matches('.learning-map .map-reading'))
      assert.match(await mapPage.$eval('.learning-map .map-reading', node => node.innerText), /地图第一步/)
      await mapPage.click('.learning-map .step-actions button:nth-of-type(2)')
      await mapPage.waitForFunction(() => document.querySelector('.learning-map .step-position')?.textContent.includes('2 / 2'))
      await mapPage.click('.learning-map .step-actions button:nth-of-type(1)')
      await mapPage.waitForFunction(() => document.querySelector('.learning-map .step-position')?.textContent.includes('1 / 2'))
      await mapPage.click('.learning-map .step-actions button:nth-of-type(3)')
      await mapPage.waitForSelector(`${mapBlock} input[type="radio"]:checked`)
      assert.equal(await mapPage.$eval(`${mapBlock} textarea`, node => node.value), '地图卡片原始补充')
      assert.equal(await mapPage.$eval(composer, node => node.value), '保留输入草稿')
      if (process.env.CAPTURE_SCREENSHOTS) await mapPage.screenshot({ path: join(process.env.CAPTURE_SCREENSHOTS, `agent-real-owner-map-${width}.png`) })
    }
    const afterReading = await state()
    assert.equal(afterReading.modelRequests.length, beforeRequests.modelRequests.length)
    assert.equal(afterReading.apiRequests.filter(item => item.method === 'POST').length, beforeRequests.apiRequests.filter(item => item.method === 'POST').length)
    assert.deepEqual((await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: mapWrong.id } })).coachingState, beforeReading)
    await mapPage.reload(); await mapPage.waitForSelector(`${mapBlock} input[type="radio"]:checked`)
    assert.equal(await mapPage.$eval(`${mapBlock} textarea`, node => node.value), '地图卡片原始补充')
    assert.equal(await mapPage.$eval(composer, node => node.value), '保留输入草稿')
    const submitted = mapPage.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === mapPath + '/action/stream')
    await mapPage.click(`${mapBlock} .agent-submit`)
    assert.equal((await submitted).ok(), true)
    await mapPage.waitForSelector(`${mapBlock} .agent-saved`)
    await mapPage.waitForFunction(() => document.body.innerText.includes('收到你的回答，我们继续检查条件与结论的关系。'))
    let terminal
    const saveDeadline = Date.now() + 30000
    while (!terminal && Date.now() < saveDeadline) {
      terminal = (await state()).apiResponses.filter(item => item.method === 'POST' && item.path === mapPath.slice(4) + '/action/stream')[1]
      if (!terminal) await new Promise(resolve => setTimeout(resolve, 25))
    }
    assert.ok(terminal); assert.match(terminal.body, /event: done/); assert.doesNotMatch(terminal.body, /event: error/)
    const finalMap = await mapDb.wrongQuestion.findUniqueOrThrow({ where: { id: mapWrong.id } })
    const conversation = finalMap.coachingState.conversation
    const presentation = conversation.messages.find(message => message.id === mapSource.id).agentState.ui.presentations[0]
    assert.equal(presentation.submissions.length, 1)
    assert.equal(presentation.submissions[0].optionId, 'option-0')
    assert.equal(presentation.submissions[0].notes, '地图卡片原始补充')
    assert.equal(conversation.messages.at(-1).status, 'complete'); assert.equal(conversation.stage, 'guide'); assert.equal(conversation.practiceSubmissions, undefined); assert.equal(finalMap.isMastered, 0)
    const submits = (await state()).apiRequests.filter(item => item.path === mapPath.slice(4) + '/action/stream' && item.body.agentSubmission)
    assert.equal(submits.length, 1); assert.equal(submits[0].body.agentSubmission.presentationId, presentation.id)
    assert.deepEqual(mapErrors, [])
    t.diagnostic('verified: real PG guide Agent map keeps one composer step entry at 1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt')
  } finally { await mapPage.close() }
  await t.test('#1500 普通入口按本人协商，地图首发与 V1 均到达模型，撤回不改历史', async () => {
    const measurements = '甲组为12.30、12.45、12.60厘米，乙组为10.20、10.50、10.80厘米，请用标题“比较两组长度”，按斑马纹表格比较并求平均值。'
    const session = await mapDb.chatSession.create({ data: { userId: original.userId, selectedModelId: seedSession.selectedModelId,
      selectedKbIds: '[]', title: '两组测量记录', subject: '数学' } })
    const question = await mapDb.question.create({ data: { questionBankId: original.question.questionBankId, type: 'proof',
      title: measurements, content: {}, correctAnswer: '甲组都更大。', createdById: original.userId } })
    const wrong = await mapDb.wrongQuestion.create({ data: { userId: original.userId, questionId: question.id, sourceType: 'manual',
      userAnswer: '不确定如何对齐两行数据。', correctAnswer: '甲组都更大。' } })
    for (const learning of [true, false]) {
      const path = learning ? '/student/ai-teacher?session=' + session.id : '/student/ai-teacher/wrong-question/' + wrong.id
      const read = async () => learning
        ? mapDb.chatMessage.findMany({where:{sessionId:session.id}, orderBy:{sequence:'asc'},select:{id:true,content:true}})
        : (await mapDb.wrongQuestion.findUniqueOrThrow({ where: {id:wrong.id} })).coachingState.conversation.messages.map(({id,content}) => ({id,content}))
      const page = await browser.newPage()
      try {
        await compatibilityPost('/api/acceptance/components', { active: true })
        const before = (await state()).modelRequests.length
        await page.setViewport({width:1440,height:900})
        await page.evaluateOnNewDocument(token => localStorage.setItem('xy-token', token), fixture.token)
        const outgoing = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/stream'))
        await page.goto(base + path)
        if (learning) {
          await page.waitForSelector('.chat-input')
          await page.type('.chat-input', measurements)
          await page.click('.send-btn')
        }
        assert.equal((await outgoing).headers()['x-coach-components'], '03c-components-v1')
        await page.waitForSelector('.assistant .xy-striped')
        const calls = (await state()).modelRequests.slice(before)
        assert.equal(calls.length, 1)
        assert.equal(calls[0].tool_choice, learning ? 'required' : 'auto')
        assert.equal(calls[0].tools.some(tool => tool.function.name === 'reply_in_text'), learning)
        assert.equal(calls[0].messages[0].content.split('03c-components-v1').length - 1, 1)
        assert.equal(calls[0].expectedRouteRevision, 'b'.repeat(64))
        const saved = await read()
        assert.equal(saved.length, 2)
        assert.ok(calls[0].tools.some(tool => tool.function.name === 'calculate'))
        assert.match(saved[1].content, /\[xy1-size-end\]/)
        assert.match(saved[1].content, /2\.10、1\.95、1\.80/)
        assert.match(saved[1].content, /平均值\*\*相差 1\.95/)
        assert.match(saved[1].content, /^## 比较两组长度/)
        assert.doesNotMatch(saved[1].content, /reply_in_text|"arguments"|"text":/)
        await page.reload()
        await page.waitForSelector('.assistant .xy-striped')
        await compatibilityPost('/api/acceptance/components', { active: false })
        await page.waitForFunction(() => !document.querySelector('.xy-striped') && document.querySelector('.assistant table')?.textContent.includes('12.45'), {timeout:10000})
        await page.reload()
        await page.waitForSelector('.assistant table')
        assert.equal(await page.$('.xy-striped'), null)
        assert.deepEqual(await read(), saved)
        assert.equal((await state()).modelRequests.length, before + 1)
      } finally { await page.close() }
    }
  })
})
