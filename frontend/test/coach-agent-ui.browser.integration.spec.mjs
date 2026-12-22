import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Production routes and Vue components, with all API traffic intercepted.
// This verifies presentation and submission, not a real model or backend.
const enabled = !!process.env.TEST_BASE_URL && !!process.env.CHROME_EXECUTABLE_PATH
const stamp = '2026-10-23T00:00:00Z'
const token = `test.${Buffer.from(JSON.stringify({ sub: 1082, activeRole: 'student' })).toString('base64url')}.test`
const clone = value => structuredClone(value)
const initialTextParts = ['先看这个过程。\n', '再一起想一想。\n', '也可以直接在聊天框里提问。']
const beforeOffset = initialTextParts[0].length, middleOffset = beforeOffset + initialTextParts[1].length
const geometry = 'A=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\nmark(right,A,B,C)'
const mathDiagram = JSON.stringify({ title: '等腰三角形 ABC', xRange: [-1, 6], yRange: [-1, 5], axes: false, points: [{ x: 2.5, y: 4, label: 'A' }, { x: 0, y: 0, label: 'B' }, { x: 5, y: 0, label: 'C' }], paths: [{ points: [[2.5, 4], [0, 0], [5, 0]], closed: true }] })
const makeUi = () => ({ version: 1, presentations: [
  { id: 'diagram', version: 1, status: 'active', afterTextOffset: beforeOffset, layout: 'stack', submissions: [], blocks: [{ id: 'flow', type: 'flow', title: '先理解，再验证', nodes: [{ id: 'a', label: '观察题目中的条件' }, { id: 'b', label: '找出条件与目标的关系' }, { id: 'c', label: '尝试计算并检查答案' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }] }] },
  { id: 'steps', version: 1, status: 'active', afterTextOffset: beforeOffset, layout: 'stack', submissions: [], blocks: [{ id: 'steps-block', type: 'steps', title: '学习中的四个动作', items: [{ title: '观察', description: '先看已知条件。' }, { title: '分析', description: '尝试解释条件之间的关系。' }, { title: '计算', description: '写出每一步推导。' }, { title: '验证', description: '把答案带回题目检查。' }] }] },
  { id: 'math', version: 1, status: 'active', afterTextOffset: middleOffset, layout: 'stack', submissions: [], blocks: [{ id: 'geometry', type: 'math', title: '直角三角形的关系', format: 'geometry', source: geometry }, { id: 'coordinates', type: 'math', title: '从坐标观察图形', format: 'math-diagram', source: mathDiagram }] },
  { id: 'question', version: 1, status: 'active', afterTextOffset: middleOffset, layout: 'stack', submissions: [], blocks: [{ id: 'toString', type: 'choice', purpose: 'diagnostic', prompt: '现在最想先弄明白哪一处？', options: ['A 读懂条件', 'B. 选择公式', '**C** 计算过程', 'D + 1 = 2', '其他情况'].map((label, i) => ({ id: `stable-${i}`, label })), allowNotes: true }] },
  { id: 'fill', version: 1, status: 'active', afterTextOffset: middleOffset, layout: 'stack', submissions: [], blocks: [{ id: 'fill-block', type: 'fill_blank', purpose: 'practice', prompt: '写下这一步得到的两个数', fields: [{ id: 'left', label: '第一个数' }, { id: 'right', label: '第二个数' }] }] },
] })
const makeGroupedUi = () => {
  const ui = makeUi(); ui.version = 2
  for (const card of ui.presentations) if (card.id !== 'fill') card.version = 2
  ui.presentations.find(card => card.id === 'question').blocks.push({ id: 'pace', type: 'choice', purpose: 'diagnostic', prompt: '想用什么方式继续？', options: [{ id: 'example', label: '看一个例子' }, { id: 'try', label: '我先试一试' }], allowNotes: true })
  return ui
}
const initialText = initialTextParts.join('')
const frame = (name, value) => `event: ${name}\ndata: ${JSON.stringify(value)}\n\n`

async function openFixture(browser, surface, width, theme = 'garden', grouped = false, instruction) {
  if (process.env.CAPTURE_SCREENSHOTS) await mkdir(process.env.CAPTURE_SCREENSHOTS, { recursive: true })
  const page = await browser.newPage(), errors = [], requests = []
  await page.setViewport({ width, height: 1000 })
  page.on('pageerror', error => errors.push(error.message))
  await page.evaluateOnNewDocument((token, theme) => { localStorage.setItem('xy-token', token); localStorage.setItem('xy-student-style-theme', theme) }, token, theme)
  let messages = [{ id: 1, role: 'user', content: '这道证明题我不明白', stage: 'explain', status: 'complete' }, { id: 2, role: 'assistant', content: initialText, stage: 'explain', status: 'complete', createdAt: stamp, agentUi: grouped ? makeGroupedUi() : makeUi() }]
  let revision = 1, nextId = 10, failNext = false, replaceNext = false, failContinuationNext = false, unknownNext = false
  let nextHistoryHold = null
  const snapshot = () => ({ wrongQuestionId: 7, conversation: { sessionId: 'synthetic-session-1082', revision, stage: 'explain', messages: clone(messages), drafts: {}, collection: { status: 'idle', through: 0 } }, messages: [], question: { title: '证明两个三角形全等', type: 'proof', subject: '数学', userAnswer: '不知道', options: [], hasSourceImage: false }, learningMap: { content: '先观察原题条件。' } })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url()), path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const send = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if ((path.endsWith('/messages/stream') || path.endsWith('/action/stream')) && request.method() === 'POST') {
      const body = JSON.parse(request.postData() || '{}'); requests.push(body)
      if (failNext) { failNext = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '暂时未保存，请重试' }) }) }
      const submission = body.agentSubmission, replacing = replaceNext && !submission, previousUi = clone(messages[1].agentUi), uiUpdates = []
      if (submission) {
        const source = messages.find(message => message.agentUi?.presentations.some(card => card.id === submission.presentationId))
        const card = source?.agentUi.presentations.find(card => card.id === submission.presentationId)
        if (!card || card.status !== 'active') return void request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '卡片已更新' }) })
        if (!card.submissions.some(receipt => receipt.requestId === submission.requestId)) card.submissions.push({ ...submission, savedAt: stamp })
        uiUpdates.push({ messageId: source.id, agentUi: clone(source.agentUi) })
      }
      const failContinuation = failContinuationNext || unknownNext; failContinuationNext = false
      const existingUser = submission && messages.find(message => message.role === 'user' && message.requestId === submission.requestId)
      const existingReply = existingUser && messages.find(message => message.replyTo === existingUser.id)
      const reply = { ...(existingReply || { id: nextId++ }), role: 'assistant', content: submission ? '收到你的回答，我们继续讨论。' : '可以直接追问。\n这里是一个小结。', stage: 'explain', status: 'complete', createdAt: stamp }
      if (replacing) {
        replaceNext = false
        messages[1].agentUi.presentations.find(card => card.id === 'question').status = 'superseded'
        uiUpdates.push({ messageId: 2, agentUi: clone(messages[1].agentUi) })
        reply.agentUi = { version: grouped ? 2 : 1, presentations: [{ ...(grouped ? makeGroupedUi() : makeUi()).presentations.find(card => card.id === 'question'), id: 'replacement-question', replaces: 'question', afterTextOffset: 8 }] }
      } else if (!submission) reply.agentUi = { version: 1, presentations: [{ ...makeUi().presentations[1], id: `live-${reply.id}`, afterTextOffset: 8 }] }
      const user = existingUser || { id: nextId++, role: 'user', content: submission ? '我的选择：其他情况，补充：我想先解释我的理解' : body.content || body.message, stage: 'explain', status: 'complete', requestId: submission?.requestId || body.requestId, ...(submission ? { agentSubmission: submission } : {}) }
      reply.replyTo = user.id
      if (failContinuation) { reply.status = 'failed'; reply.contentType = 'process_failed'; reply.agentRetry = submission }
      else { delete reply.contentType; delete reply.agentRetry }
      if (existingReply) messages[messages.indexOf(existingReply)] = reply
      else messages.push(...(existingUser ? [] : [user]), reply)
      revision++
      const uiEvent = reply.agentUi || uiUpdates.length ? frame('agent_ui', { agentUi: reply.agentUi || { version: 1, presentations: [] }, ...(uiUpdates.length ? { agentUiUpdates: uiUpdates } : {}) }) : ''
      if (unknownNext) { unknownNext = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '连接中断，保存结果待同步' }) }) }
      const terminal = failContinuation ? frame('error', { message: '回答已保存，回复连接中断' }) : frame('done', surface === 'ordinary' ? { id: reply.id, createdAt: stamp, ...(reply.agentUi ? { agentUi: reply.agentUi } : {}), ...(!replacing && uiUpdates.length ? { agentUiUpdates: uiUpdates } : {}) } : snapshot())
      const wire = surface === 'ordinary'
        // Replacement state only reaches the ordinary page in agent_ui, not done or a history reload.
        ? frame('message', { t: reply.content.slice(0, 8) }) + uiEvent + frame('message', { t: reply.content.slice(8) }) + terminal
        : frame('accepted', { conversation: { ...snapshot().conversation, messages: messages.map(message => message.id === reply.id ? { ...message, content: '', status: 'streaming', agentUi: undefined } : replacing && message.id === 2 ? { ...message, agentUi: previousUi } : message) } }) + frame('delta', { content: reply.content.slice(0, 8) }) + uiEvent + frame('delta', { content: reply.content.slice(8) }) + terminal
      return void request.respond({ status: 200, contentType: 'text/event-stream', body: wire })
    }
    if (path === '/api/auth/me') return void send({ activeRole: 'student', availableRoles: ['student'], user: { id: 1082 } })
    if (path === '/api/student/account') return void send({ name: '合成学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级' } })
    if (path.endsWith('/available-ai-models')) return void send([{ id: 1, label: '合成教练模型' }])
    if (instruction && path.endsWith('/chat-sessions/7') && request.method() === 'PATCH') {
      const update = JSON.parse(request.postData())
      instruction.writes.push(update)
      void instruction.release.then(() => {
        instruction.saved = update.learningRequirements
        return send({ id: 7, learningRequirements: instruction.saved })
      })
      return
    }
    if (path.endsWith('/chat-sessions')) return void send([{ id: 7, title: '合成对话', selectedKbIds: '[]', updatedAt: stamp, learningRequirements: instruction?.saved }])
    if (path.endsWith('/chat-sessions/7/messages')) {
      // Capture before waiting so this response stays stale even if a later send completes.
      const captured = clone(messages), hold = nextHistoryHold
      if (hold) {
        nextHistoryHold = null
        hold.capture()
        void hold.released.then(() => send(captured)).catch(() => undefined)
        return
      }
      return void send(captured)
    }
    if (path.endsWith('/wrong-questions/7/coaching')) { assert.equal(url.searchParams.get('agentUiVersion'), '2'); return void send(snapshot()) }
    if (path.endsWith('/learning-projects')) return void send([])
    if (path.endsWith('/voice-input/availability')) return void send({ available: true })
    return void send([])
  })
  const route = surface === 'ordinary' ? '/student/ai-teacher?session=7' : '/student/ai-teacher/wrong-question/7'
  await page.goto(`${process.env.TEST_BASE_URL}${route}`)
  await page.waitForSelector('[data-presentation-id="question"] input[type="radio"]')
  await page.waitForFunction(() => !document.querySelector('[data-presentation-id="question"] fieldset').disabled)
  return { page, requests, errors, failOnce() { failNext = true }, supersede() { replaceNext = true }, failContinuation() { failContinuationNext = true }, unknownOutcome() { unknownNext = true }, messages() { return clone(messages) }, holdNextHistory() {
    assert.equal(nextHistoryHold, null, 'the prior history request must be captured before holding another')
    let capture, release
    const captured = new Promise(resolve => { capture = resolve }), released = new Promise(resolve => { release = resolve })
    nextHistoryHold = { capture, released }
    return { captured, release }
  } }
}

async function assertMixedRendering(page) {
  const order = await page.$eval('[data-presentation-id="diagram"]', diagram => Array.from(diagram.closest('.coach-agent-content').children).map(child => child.dataset.presentationId ? { ui: child.dataset.presentationId } : { text: child.textContent.trim() }))
  assert.deepEqual(order, [{ text: initialTextParts[0].trim() }, { ui: 'diagram' }, { ui: 'steps' }, { text: initialTextParts[1].trim() }, { ui: 'math' }, { ui: 'question' }, { ui: 'fill' }, { text: initialTextParts[2] }])
  for (const id of ['diagram', 'steps', 'math', 'question', 'fill']) assert.equal(await page.$$eval(`[data-presentation-id="${id}"]`, elements => elements.length), 1, `one saved ${id} presentation`)
  await page.waitForFunction(() => { const image = document.querySelector('[data-block-id="geometry"] .geometry-diagram img'); return image?.complete && image.naturalWidth > 0 })
  assert.equal(await page.$eval('[data-block-id="geometry"] .geometry-diagram img', image => image.src.startsWith('data:image/svg+xml,')), true)
  const diagram = '[data-block-id="coordinates"] svg[role="img"][aria-label="等腰三角形 ABC"]'
  assert.equal(await page.$$eval(`${diagram} polygon.math-shape`, elements => elements.length), 1)
  assert.equal(await page.$$eval(`${diagram} circle.math-point`, elements => elements.length), 3)
}

async function submitWithKeyboard(page, choice, requests) {
  const button = `${choice} .agent-submit`
  await page.focus(button)
  await page.$eval(button, element => element.scrollIntoView({ block: 'center' }))
  assert.equal(await page.$eval(button, element => {
    const rect = element.getBoundingClientRect()
    return element === document.activeElement && !element.disabled && rect.width > 0 && rect.height > 0
      && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight
      && element.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
  }), true, 'focused submit is visible, enabled and not covered')
  await page.keyboard.press('Enter')
  await page.waitForSelector(`${choice} .agent-saved`)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].agentSubmission.presentationId, 'question')
}

test('Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat', { skip: !enabled, timeout: 180000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) for (const width of [1024, 1440]) {
      const { page, requests, errors } = await openFixture(browser, surface, width)
      const choice = '[data-presentation-id="question"]'
      assert.equal(await page.$$eval(`${choice} input[type="radio"]`, elements => elements.length), 5)
      assert.equal(await page.$$eval('[data-presentation-id="steps"] .agent-steps li', elements => elements.length), 4)
      await assertMixedRendering(page)
      const labels = await page.$$eval(`${choice} .coach-options label`, elements => elements.map(element => element.innerText.replace(/\s+/g, ' ').trim()))
      assert.deepEqual(labels, ['A 读懂条件', 'B. 选择公式', 'C 计算过程', 'D + 1 = 2', 'E 其他情况'], 'model numbering appears once and formula text is unchanged')
      assert.equal(await page.$$eval(`${choice} .coach-options label > strong`, elements => elements.length), 1, 'only the unprefixed option needs an automatic label')
      await page.waitForFunction(() => document.querySelectorAll('.flow-connectors > path').length === 2)
      assert.ok(await page.$eval('[data-presentation-id="diagram"]', element => element.scrollWidth <= element.clientWidth + 1))
      for (const selector of ['.agent-presentation', '.agent-block', '.coach-agent-content']) assert.ok(await page.$$eval(selector, elements => elements.every(element => element.scrollWidth <= element.clientWidth + 1)), `${surface} ${width} ${selector} does not overflow`)
      await page.locator(`${choice} .coach-options label:nth-of-type(5)`).click()
      assert.equal(await page.$eval(`${choice} input:checked`, element => element.value), 'E')
      await page.type(`${choice} textarea`, '我想先解释我的理解')
      assert.equal(requests.length, 0, 'selection alone is not submission')
      await page.reload()
      await page.waitForSelector(`${choice} input[type="radio"]:checked`)
      await assertMixedRendering(page)
      assert.equal(await page.$eval(`${choice} textarea`, element => element.value), '我想先解释我的理解')
      assert.ok(await page.$('[aria-label="给教练的消息"], .chat-input'), 'free text remains present while a card waits')
      assert.ok(await page.$('.coach-back, .mobile-history-toggle, .conversation-sidebar'), 'existing navigation stays available')
      const root = surface === 'ordinary' ? '.ai-teacher-page' : '.coach-page'
      assert.ok(await page.$eval(root, element => element.scrollWidth <= element.clientWidth + 1), `${surface} ${width} page has no horizontal overflow`)
      if (process.env.CAPTURE_SCREENSHOTS) await (await page.$('[data-presentation-id="question"]')).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/agent-${surface}-${width}.png` })
      if (process.env.CAPTURE_SCREENSHOTS && width === 390) { await page.$eval(surface === 'ordinary' ? '.messages-area' : '.conversation', element => { element.scrollTop = 0 }); await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/agent-mixed-page-${surface}.png`, fullPage: true }) }
      await submitWithKeyboard(page, choice, requests)
      assert.equal(requests[0].agentSubmission.optionId, 'stable-4')
      assert.equal(requests[0].agentSubmission.notes, '我想先解释我的理解')
      assert.deepEqual(errors, [])
      await page.close()
    }
    for (const surface of ['ordinary', 'wrong']) for (const width of [1024, 1440]) {
      const { page, requests, errors } = await openFixture(browser, surface, width, 'smart-blue')
      const choice = '[data-presentation-id="question"]'
      await assertMixedRendering(page)
      for (const selector of ['.agent-presentation', '.agent-block', '.coach-agent-content']) assert.ok(await page.$$eval(selector, elements => elements.every(element => element.scrollWidth <= element.clientWidth + 1)), `${surface} ${width} smart-blue ${selector} does not overflow`)
      await page.locator(`${choice} .coach-options label:nth-of-type(2)`).click()
      assert.equal(await page.$eval(`${choice} input:checked`, element => element.value), 'B')
      assert.equal(await page.$eval('[data-student-style]', element => element.dataset.studentStyle), 'smart-blue')
      assert.ok(await page.$eval(`${choice} .coach-options label.selected`, element => {
        const style = getComputedStyle(element)
        return style.borderColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'rgba(0, 0, 0, 0)'
      }))
      await page.focus(`${choice} input[type="radio"]`)
      assert.equal(await page.$eval(`${choice} input[type="radio"]`, element => element === document.activeElement), true)
      if (process.env.CAPTURE_SCREENSHOTS && width === 390) await (await page.$(choice)).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/agent-${surface}-smart-blue.png` })
      await submitWithKeyboard(page, choice, requests)
      assert.equal(requests[0].agentSubmission.optionId, 'stable-1')
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally { await browser.close() }
})

test('Cross-message replacement disables the old draft and keeps the new card submission independent', { skip: !enabled, timeout: 90000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) {
      const fixture = await openFixture(browser, surface, 1440), { page, requests, errors } = fixture
      const oldCard = '[data-presentation-id="question"]', newCard = '[data-presentation-id="replacement-question"]'
      await page.locator(`${oldCard} .coach-options label:nth-of-type(5)`).click()
      await page.type(`${oldCard} textarea`, '旧卡里还没提交的想法')
      fixture.supersede()
      await page.type(surface === 'ordinary' ? '.chat-input' : '[aria-label="给教练的消息"]', '换一个角度问我')
      await page.keyboard.press('Enter')
      await page.waitForSelector(`${newCard} input[type="radio"]`)
      await page.waitForFunction(selector => !document.querySelector(selector).disabled, {}, `${newCard} fieldset`)
      assert.equal(requests.length, 1)
      assert.equal(requests[0].agentSubmission, undefined)
      assert.ok(await page.$(`${oldCard}.superseded .agent-status`))
      assert.equal(await page.$eval(`${oldCard} fieldset`, element => element.disabled), true)
      assert.equal(await page.$eval(`${oldCard} .agent-submit`, element => element.disabled), true)
      await page.click(`${oldCard} .agent-submit`)
      assert.equal(requests.length, 1, 'superseded draft cannot issue a submission')
      assert.equal(await page.$(`${newCard} input:checked`), null)
      assert.equal(await page.$eval(`${newCard} textarea`, element => element.value), '')
      await page.locator(`${newCard} .coach-options label:nth-of-type(2)`).click()
      await page.type(`${newCard} textarea`, '新卡里的补充')
      await page.reload()
      await page.waitForSelector(`${newCard} input:checked`)
      assert.equal(await page.$eval(`${newCard} input:checked`, element => element.value), 'B')
      assert.equal(await page.$eval(`${newCard} textarea`, element => element.value), '新卡里的补充')
      assert.equal(await page.$eval(`${oldCard} input:checked`, element => element.value), 'E')
      assert.equal(await page.$eval(`${oldCard} textarea`, element => element.value), '旧卡里还没提交的想法')
      assert.equal(await page.$eval(`${oldCard} fieldset`, element => element.disabled), true)
      await page.locator(`${newCard} .agent-submit`).click()
      await page.waitForSelector(`${newCard} .agent-saved`)
      assert.equal(requests.length, 2)
      assert.equal(requests[1].agentSubmission.presentationId, 'replacement-question')
      assert.equal(requests[1].agentSubmission.optionId, 'stable-1')
      assert.equal(requests[1].agentSubmission.notes, '新卡里的补充')
      assert.equal(await page.$(`${oldCard} .agent-saved`), null)
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally { await browser.close() }
})

test('Agent choice retries reuse identity, saved receipt wins, and free text never submits a card', { skip: !enabled, timeout: 120000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) {
      const fixture = await openFixture(browser, surface, 1440), { page, requests, errors } = fixture
      const choice = '[data-presentation-id="question"]'
      await page.locator(`${choice} .coach-options label:nth-of-type(5)`).click()
      assert.equal(await page.$eval(`${choice} input:checked`, element => element.value), 'E')
      await page.type(`${choice} textarea`, '我想先解释我的理解')
      const composer = surface === 'ordinary' ? '.chat-input' : '[aria-label="给教练的消息"]'
      await page.type(composer, '我先用自己的话解释')
      await page.keyboard.press('Enter')
      await page.waitForSelector('[data-presentation-id^="live-"]')
      assert.equal(requests[0].agentUiVersion, 2)
      assert.equal(requests[0].agentSubmission, undefined)
      await page.waitForFunction(selector => !document.querySelector(selector).disabled, {}, `${choice} .agent-submit`)
      fixture.failOnce()
      await page.locator(`${choice} .agent-submit`).click()
      await page.waitForSelector(`${choice} .agent-error`)
      assert.equal(await page.$eval(`${choice} textarea`, element => element.value), '我想先解释我的理解')
      assert.equal(await page.$eval(composer, element => element.value), '', 'failed card submissions do not become free-text drafts')
      await page.locator(`${choice} .agent-submit`).click()
      await page.waitForSelector(`${choice} .agent-saved`)
      assert.equal(requests.length, 3)
      assert.deepEqual(requests[1].agentSubmission, requests[2].agentSubmission)
      assert.equal(requests[2].agentSubmission.optionId, 'stable-4')
      assert.equal(requests[2].agentSubmission.notes, '我想先解释我的理解')
      assert.equal('label' in requests[2].agentSubmission, false)
      await page.reload()
      await page.waitForSelector(`${choice} .agent-saved`)
      assert.ok(await page.$eval(`${choice} fieldset`, element => element.disabled))
      assert.equal(await page.$eval(`${choice} textarea`, element => element.value), '我想先解释我的理解')
      const fill = '[data-presentation-id="fill"]'
      await page.type(`${fill} [aria-label="第一个数"]`, '12')
      await page.type(`${fill} [aria-label="第二个数"]`, '24')
      await page.reload()
      await page.waitForSelector(`${fill} [aria-label="第一个数"]`)
      assert.equal(await page.$eval(`${fill} [aria-label="第一个数"]`, element => element.value), '12')
      assert.equal(await page.$eval(`${fill} [aria-label="第二个数"]`, element => element.value), '24')
      await page.locator(`${fill} .agent-submit`).click()
      await page.waitForSelector(`${fill} .agent-saved`)
      assert.deepEqual(requests[3].agentSubmission.values, { left: '12', right: '24' })
      assert.equal(requests[3].agentSubmission.blockId, 'fill-block')
      assert.equal('optionId' in requests[3].agentSubmission, false)
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally { await browser.close() }
})

test('v2 two independent questions use one form and request across five widths and both themes', { skip: !enabled, timeout: 180000 }, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) for (const theme of ['garden', 'smart-blue']) for (const width of [1024, 1440]) {
      t.diagnostic(`group matrix ${surface}/${theme}/${width}`)
      const { page, requests, errors } = await openFixture(browser, surface, width, theme, true)
      const card = '[data-presentation-id="question"]', first = `${card} [data-block-id="toString"]`, second = `${card} [data-block-id="pace"]`
      await assertMixedRendering(page)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      assert.equal(await page.$$eval(`${card} input[type=radio]`, nodes => new Set(nodes.map(node => node.name)).size), 2, 'each question keeps a distinct native radio group')
      assert.equal(await page.$$eval(`${card} .agent-submit`, nodes => nodes.length), 1)
      assert.equal(await page.$eval(card, node => node.tagName), 'FORM')
      for (const id of ['diagram', 'steps', 'math']) assert.equal(await page.$(`[data-presentation-id="${id}"] .agent-submit`), null, 'read-only v2 presentation has no empty submit')
      await page.locator(`${first} .coach-options label:nth-of-type(5)`).click()
      await page.waitForFunction(selector => document.querySelector(selector)?.checked, {}, `${first} input[value=E]`)
      assert.equal(await page.$eval(`${card} .agent-submit`, node => node.disabled), true)
      await page.locator(`${second} .coach-options label:nth-of-type(2)`).click()
      await page.waitForFunction(selector => document.querySelector(selector)?.checked, {}, `${second} input[value=B]`)
      assert.equal(await page.$$eval(`${card} input:checked`, nodes => nodes.length), 2, `${surface}/${theme}/${width}: radio groups select independently`)
      await page.type(`${first} textarea`, '先讲清我的疑问')
      await page.type(`${second} textarea`, '然后自己验证')
      assert.equal(requests.length, 0)
      await page.reload(); await page.waitForSelector(`${second} input:checked`)
      assert.equal(await page.$eval(`${first} textarea`, node => node.value), '先讲清我的疑问')
      assert.equal(await page.$eval(`${second} textarea`, node => node.value), '然后自己验证')
      for (const selector of ['.agent-presentation', '.agent-block', '.coach-agent-content']) assert.ok(await page.$$eval(selector, nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)), `${surface} ${width} ${theme} ${selector}`)
      assert.ok(await page.$('.coach-back, .mobile-history-toggle, .conversation-sidebar'))
      await page.focus(`${card} .agent-submit`)
      await page.$eval(`${card} .agent-submit`, node => node.scrollIntoView({ block: 'center' }))
      if (process.env.CAPTURE_SCREENSHOTS) await (await page.$(card)).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/agent-group-${surface}-${theme}-${width}.png` })
      await page.keyboard.press('Enter'); await page.waitForSelector(`${card} .agent-saved`)
      assert.equal(requests.length, 1)
      assert.equal(requests[0].agentUiVersion, 2)
      assert.equal(requests[0].agentSubmission.version, 2)
      assert.deepEqual(requests[0].agentSubmission.answers, [{ blockId: 'toString', optionId: 'stable-4', notes: '先讲清我的疑问' }, { blockId: 'pace', optionId: 'try', notes: '然后自己验证' }])
      await page.reload(); await page.waitForSelector(`${card} .agent-saved`)
      assert.equal(await page.$$eval(`${card} fieldset`, nodes => nodes.every(node => node.disabled)), true)
      assert.equal(await page.$$eval(`${card} input:checked`, nodes => nodes.length), 2)
      assert.equal(await page.$eval(`${second} textarea`, node => node.value), '然后自己验证')
      assert.deepEqual(errors, []); await page.close()
    }
  } finally { await browser.close() }
})

test('group reply failure and unknown save result recover the same logical messages and request', { skip: !enabled, timeout: 120000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) for (const unknown of [false, true]) {
      const fixture = await openFixture(browser, surface, 1440, 'garden', true), { page, requests, errors } = fixture
      const card = '[data-presentation-id="question"]'
      await page.click(`${card} [data-block-id="toString"] .coach-options label:nth-of-type(1)`)
      await page.click(`${card} [data-block-id="pace"] .coach-options label:nth-of-type(2)`)
      if (unknown) fixture.unknownOutcome(); else fixture.failContinuation()
      await page.click(`${card} .agent-submit`)
      await page.waitForSelector(`${card} .agent-saved`)
      const retry = surface === 'ordinary' ? '.agent-resume' : '.incomplete button'
      await page.waitForSelector(retry)
      const ids = fixture.messages().map(message => message.id)
      assert.equal(ids.length, 4)
      await page.reload(); await page.waitForSelector(retry)
      await page.waitForFunction(selector => !document.querySelector(selector).disabled, {}, retry)
      // The saved failed message already contains the same text as success.
      // A hidden retry button alone is also true while the request is starting.
      const retried = page.waitForResponse(response => response.request().method() === 'POST'
        && /\/(?:messages|action)\/stream$/.test(new URL(response.url()).pathname))
      await page.click(retry)
      assert.equal((await retried).status(), 200)
      await page.waitForFunction(() => document.body.innerText.includes('收到你的回答，我们继续讨论。') && !document.querySelector('.agent-resume, .incomplete button, .message-row[data-status="streaming"]'))
      assert.equal(requests.length, 2)
      assert.deepEqual(requests[0].agentSubmission, requests[1].agentSubmission)
      assert.deepEqual(fixture.messages().map(message => message.id), ids)
      assert.equal(fixture.messages().filter(message => message.role === 'user').length, 2)
      assert.equal(await page.$eval(surface === 'ordinary' ? '.chat-input' : '[aria-label="给教练的消息"]', node => node.value), '')
      assert.deepEqual(errors, []); await page.close()
    }
  } finally { await browser.close() }
})

test('unsaved group retry keeps its identity across refresh and replacement leaves groups isolated', { skip: !enabled, timeout: 120000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const surface of ['ordinary', 'wrong']) {
      const fixture = await openFixture(browser, surface, 1440, 'garden', true), { page, requests, errors } = fixture
      const oldCard = '[data-presentation-id="question"]', newCard = '[data-presentation-id="replacement-question"]'
      await page.click(`${oldCard} [data-block-id="toString"] .coach-options label:nth-of-type(5)`)
      await page.click(`${oldCard} [data-block-id="pace"] .coach-options label:nth-of-type(1)`)
      await page.type(`${oldCard} [data-block-id="pace"] textarea`, '旧组草稿')
      fixture.supersede()
      await page.type(surface === 'ordinary' ? '.chat-input' : '[aria-label="给教练的消息"]', '换一组问题')
      await page.keyboard.press('Enter'); await page.waitForSelector(`${newCard} fieldset`)
      await page.waitForFunction(selector => !document.querySelector(selector).disabled, {}, `${newCard} fieldset`)
      assert.equal(await page.$(`${newCard} input:checked`), null)
      assert.equal(await page.$eval(`${oldCard} fieldset`, node => node.disabled), true)
      await page.click(`${newCard} [data-block-id="toString"] .coach-options label:nth-of-type(1)`)
      await page.click(`${newCard} [data-block-id="pace"] .coach-options label:nth-of-type(2)`)
      await page.type(`${newCard} [data-block-id="pace"] textarea`, '新组草稿')
      fixture.failOnce(); await page.click(`${newCard} .agent-submit`)
      await page.waitForSelector(`${newCard} .agent-error`)
      assert.equal(await page.$eval(`${newCard} [data-block-id="pace"] textarea`, node => node.value), '新组草稿')
      assert.equal(await page.$eval(`${newCard} fieldset`, node => node.disabled), true, 'pending identity freezes the submitted payload')
      await page.reload(); await page.waitForSelector(`${newCard} input:checked`)
      await page.waitForFunction(selector => !document.querySelector(selector).disabled, {}, `${newCard} .agent-submit`)
      await page.click(`${newCard} .agent-submit`); await page.waitForSelector(`${newCard} .agent-saved`)
      assert.equal(requests.length, 3)
      assert.deepEqual(requests[1].agentSubmission, requests[2].agentSubmission)
      assert.equal(requests[2].agentSubmission.presentationId, 'replacement-question')
      assert.equal(requests[2].agentSubmission.answers[1].notes, '新组草稿')
      assert.equal(await page.$(`${oldCard} .agent-saved`), null)
      assert.equal(await page.$eval(`${oldCard} [data-block-id="pace"] textarea`, node => node.value), '旧组草稿')
      assert.deepEqual(errors, []); await page.close()
    }
  } finally { await browser.close() }
})

async function groupedDraft(page) {
  return page.evaluate(() => {
    const prefix = 'coach-agent-draft:'
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue
      const scope = JSON.parse(key.slice(prefix.length))
      if (scope[2] === 'question' && scope[3] === '$group' && scope[4] === 2) return JSON.parse(sessionStorage.getItem(key))
    }
    return null
  })
}
async function fillWaitingGroup(page) {
  const card = '[data-presentation-id="question"]'
  await page.locator(`${card} [data-block-id="toString"] .coach-options label:nth-of-type(1)`).click()
  await page.waitForFunction(selector => document.querySelector(selector)?.checked, {}, `${card} [data-block-id="toString"] input[type="radio"]:nth-of-type(1)`)
  await page.locator(`${card} [data-block-id="pace"] .coach-options label:nth-of-type(2)`).click()
  await page.waitForFunction(selector => document.querySelector(selector)?.checked, {}, `${card} [data-block-id="pace"] label:nth-of-type(2) input[type="radio"]`)
  await page.type(`${card} [data-block-id="pace"] textarea`, '保留这组原始补充')
  await page.waitForFunction(selector => { const button = document.querySelector(selector); return button && !button.disabled }, {}, `${card} .agent-submit`)
}
const historyResponse = page => page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/student/chat-sessions/7/messages')
async function waitForHistoryCapture(captured, timeoutMs = 30000) {
  let timer
  try {
    return await Promise.race([captured, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('history request was not captured')), timeoutMs) })])
  } finally { clearTimeout(timer) }
}

test('stale group history cannot erase a newer completed free chat or its pending group identity', { skip: !enabled, timeout: 90000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const { page, requests, errors, holdNextHistory } = await openFixture(browser, 'ordinary', 1440, 'garden', true)
    const card = '[data-presentation-id="question"]', hold = holdNextHistory()
    try {
      await fillWaitingGroup(page)
      await page.locator(`${card} .agent-submit`).click()
      await waitForHistoryCapture(hold.captured)
      const original = await groupedDraft(page)
      assert.ok(original.requestId, 'the submitted group identity exists before the delayed pre-read')
      await page.type('.chat-input', '这条新消息必须保留')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.body.innerText.includes('这里是一个小结。') && !document.querySelector('.stop-btn'))
      assert.equal(requests.length, 1)
      assert.equal(requests[0].agentSubmission, undefined)
      const response = historyResponse(page)
      hold.release()
      await (await response).text()
      await page.waitForSelector(`${card} .agent-error, ${card} .agent-saved`)
      const visible = await page.$$eval('.message-row', nodes => nodes.map(node => node.innerText))
      assert.ok(visible.some(text => text.includes('这条新消息必须保留')), 'a delayed card history response cannot erase the newer user message')
      assert.ok(visible.some(text => text.includes('这里是一个小结。')), 'the newer completed assistant reply stays visible')
      assert.equal(requests.length, 1, 'the invalidated pre-read cannot silently submit the waiting group')
      assert.deepEqual(await groupedDraft(page), original, 'the unsubmitted group and original request remain intact')
      assert.equal(await page.$eval(`${card} [data-block-id="pace"] textarea`, node => node.value), '保留这组原始补充')
      await page.locator(`${card} .agent-submit`).click()
      await page.waitForSelector(`${card} .agent-saved`)
      assert.equal(requests.length, 2)
      assert.equal(requests[1].agentSubmission.requestId, original.requestId)
      await page.reload(); await page.waitForSelector(`${card} .agent-saved`)
      const restored = await page.$$eval('.message-row', nodes => nodes.map(node => node.innerText))
      assert.ok(restored.some(text => text.includes('这条新消息必须保留')))
      assert.ok(restored.some(text => text.includes('这里是一个小结。')))
      assert.equal(await page.$eval(`${card} [data-block-id="pace"] textarea`, node => node.value), '保留这组原始补充')
      assert.deepEqual(errors, [])
    } finally { hold.release(); await page.close() }
  } finally { await browser.close() }
})

test('parallel card pre-reads returning in reverse order cannot erase the newer saved card', { skip: !enabled, timeout: 90000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const { page, requests, errors, holdNextHistory } = await openFixture(browser, 'ordinary', 1440, 'garden', true)
    const card = '[data-presentation-id="question"]', fill = '[data-presentation-id="fill"]', first = holdNextHistory()
    let second
    try {
      await fillWaitingGroup(page)
      await page.type(`${fill} [aria-label="第一个数"]`, '12')
      await page.type(`${fill} [aria-label="第二个数"]`, '24')
      await page.click(`${card} .agent-submit`); await waitForHistoryCapture(first.captured)
      const original = await groupedDraft(page)
      second = holdNextHistory()
      await page.click(`${fill} .agent-submit`); await waitForHistoryCapture(second.captured)
      const newerResponse = historyResponse(page)
      second.release(); await (await newerResponse).text()
      await page.waitForSelector(`${fill} .agent-saved`)
      await page.waitForFunction(() => !document.querySelector('.stop-btn'))
      assert.equal(requests.length, 1)
      assert.equal(requests[0].agentSubmission.presentationId, 'fill')
      const staleResponse = historyResponse(page)
      first.release(); await (await staleResponse).text()
      await page.waitForSelector(`${card} .agent-error, ${card} .agent-saved`)
      assert.ok(await page.$(`${fill} .agent-saved`), 'the older pre-read cannot erase the newer authoritative receipt')
      assert.equal(await page.$eval(`${fill} [aria-label="第一个数"]`, node => node.disabled), true)
      assert.equal(requests.length, 1, 'only the later card has submitted so far')
      assert.deepEqual(await groupedDraft(page), original)
      await page.click(`${card} .agent-submit`); await page.waitForSelector(`${card} .agent-saved`)
      assert.equal(requests.length, 2)
      assert.equal(requests[1].agentSubmission.requestId, original.requestId)
      await page.reload(); await page.waitForSelector(`${card} .agent-saved`)
      assert.ok(await page.$(`${fill} .agent-saved`))
      assert.deepEqual(errors, [])
    } finally { first.release(); second?.release(); await page.close() }
  } finally { await browser.close() }
})

test('Model management verifies tool streaming and optional synthetic vision separately', { skip: !enabled, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(), bodies = [], errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewport({ width: 1024, height: 900 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'synthetic-admin-session') })
    let capability = null, disabledCalls = 0
    const model = () => ({ id: 1082, displayLabel: '合成工具模型', name: 'synthetic-agent', provider: 'openai', modelCode: 'synthetic-model', capability: 'chat', isActive: 1, hasKey: false, canTest: true, connectionStatus: 1, allowStudentSelect: 1, agentCapability: capability })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'admin_super', availableRoles: ['admin_super'], user: { id: 1082 } }
      if (path === '/api/ai-models') data = { list: [model()], total: 1 }
      if (path === '/api/ai-models/provider-endpoints') data = {}
      if (path === '/api/ai-models/1082/test-agent') {
        const body = JSON.parse(request.postData() || '{}'); bodies.push(body)
        capability = { protocolVersion: 1, alias: 'synthetic-model', routeRevision: 'test', configFingerprint: 'synthetic', verifiedAt: stamp, tools: true, streaming: true, vision: body.vision === true }
        data = { success: true, message: '合成工具协议检查通过', capability }
      }
      if (path === '/api/ai-models/1082/agent-capability' && request.method() === 'DELETE') {
        disabledCalls++; capability = null; data = { success: true, message: '已关闭', capability: null }
      }
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${process.env.TEST_BASE_URL}/teacher/models`)
    const clickText = async text => { await page.waitForFunction(text => Array.from(document.querySelectorAll('button')).some(button => button.textContent.trim() === text), {}, text); await page.evaluate(text => Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim() === text).click(), text) }
    await clickText('Agent 测试')
    assert.equal(bodies.length, 0, 'opening the test dialog does not call the model')
    await clickText('开始验证')
    await page.waitForSelector('.agent-capability-details')
    assert.deepEqual(bodies[0], { vision: false })
    assert.ok(await page.$eval('.agent-capability-details', element => element.textContent.includes('未验证')))
    await page.click('.el-dialog .el-checkbox')
    await clickText('重新验证')
    await page.waitForFunction(() => { const details = document.querySelector('.agent-capability-details'); return details && !details.textContent.includes('未验证') })
    assert.deepEqual(bodies[1], { vision: true })
    await page.click('.el-dialog__headerbtn')
    await clickText('关闭 Agent')
    await page.waitForFunction(() => document.querySelector('.model-table-card')?.textContent.includes('尚未验证工具能力'))
    assert.equal(disabledCalls, 1)
    assert.ok(await page.$eval('.model-table-card', element => element.textContent.includes('尚未验证工具能力')))
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})

test('Model management keeps official photo proof separate and requires vision', { skip: !enabled, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(), bodies = [], revocations = [], errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewport({ width: 1024, height: 900 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'synthetic-admin-session') })
    const coachCapability = { protocolVersion: 1, alias: 'coach-model', verifiedAt: stamp, tools: true, streaming: true, vision: false }
    let photoCapability = null
    const model = () => ({ id: 1109, displayLabel: '合成拍题模型', name: 'synthetic-photo', provider: 'deepseek', modelCode: 'deepseek-flash', capability: 'chat', isActive: 1, hasKey: false, canTest: true, connectionStatus: 1, allowStudentSelect: 1, agentCapability: coachCapability, photoAgentCapability: photoCapability })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url()), path = url.pathname
      if (!path.startsWith('/api/')) return void request.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'admin_super', availableRoles: ['admin_super'], user: { id: 1109 } }
      if (path === '/api/ai-models') data = { list: [model()], total: 1 }
      if (path === '/api/ai-models/provider-endpoints') data = {}
      if (path === '/api/ai-models/1109/test-agent') {
        const body = JSON.parse(request.postData() || '{}'); bodies.push(body)
        photoCapability = { protocolVersion: 1, alias: 'photo-official:1109', routeRevision: 'synthetic-route', verifiedAt: stamp, tools: true, streaming: true, vision: true }
        data = { success: true, message: '拍题合成读图与工具协议检查通过', capability: photoCapability }
      }
      if (path === '/api/ai-models/1109/agent-capability' && request.method() === 'DELETE') {
        revocations.push(url.searchParams.get('scope')); photoCapability = null
        data = { success: true, message: '已关闭整页拍题', capability: null }
      }
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const clickText = async text => { await page.waitForFunction(text => Array.from(document.querySelectorAll('button')).some(button => button.textContent.trim() === text), {}, text); await page.evaluate(text => Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim() === text).click(), text) }
    await page.goto(`${process.env.TEST_BASE_URL}/teacher/models`)
    await clickText('Agent 测试')
    await page.evaluate(() => Array.from(document.querySelectorAll('.el-radio-button')).find(element => element.textContent.includes('拍题官方通道')).click())
    await page.waitForFunction(() => document.querySelector('.el-dialog')?.textContent.includes('必须同时通过合成图片识别'))
    assert.equal(await page.$('.el-dialog .el-checkbox'), null, 'photo vision cannot be unchecked')
    assert.equal(bodies.length, 0, 'selecting photo scope does not enable or probe it')
    await clickText('开始验证')
    await page.waitForSelector('.agent-capability-details')
    assert.deepEqual(bodies, [{ vision: true, scope: 'photo' }])
    await page.click('.el-dialog__headerbtn')
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.model-table-card')?.textContent.includes('整页拍题：读图与工具已验证'))
    await clickText('关闭整页拍题')
    await page.waitForFunction(() => document.querySelector('.model-table-card')?.textContent.includes('整页拍题尚未验证'))
    assert.deepEqual(revocations, ['photo'])
    assert.ok(await page.$eval('.model-table-card', element => element.textContent.includes('教练工具与流式已验证')), 'photo revoke preserves coach proof')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})

test('missing held history capture fails promptly instead of leaving the browser process hanging', async () => {
  assert.equal(await waitForHistoryCapture(Promise.resolve('captured'), 20), 'captured')
  await assert.rejects(waitForHistoryCapture(new Promise(() => {}), 20), /history request was not captured/)
})


test('ordinary coach instruction save keeps its workspace color in both themes', { skip: !enabled, timeout: 35_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  const opener = '.instruction-settings-button'
  const dialog = '.coach-instruction-dialog'
  const save = `${dialog} .instruction-save`
  const editor = `${dialog} .instruction-editor`
  const results = []
  try {
    for (const theme of ['garden', 'smart-blue']) {
      const original = '逐步解释'
      const updated = '逐步解释，先给提示'
      let release
      const instruction = { saved: original, writes: [], release: new Promise(resolve => { release = resolve }) }
      const { page, errors } = await openFixture(browser, 'ordinary', 1440, theme, false, instruction)
      const openByKeyboard = async () => {
        await page.focus(opener)
        await page.keyboard.press('Enter')
        await page.waitForSelector(save, { visible: true })
        await page.waitForFunction(selector => document.querySelector(selector)?.closest('[role="dialog"]')?.contains(document.activeElement), {}, save)
      }
      try {
        await openByKeyboard()
        const colors = await page.$eval(save, button => {
          const style = getComputedStyle(button)
          const workspace = getComputedStyle(document.querySelector('.ai-teacher-page'))
          return { background: style.backgroundColor, border: style.borderTopColor, text: style.color, accent: workspace.getPropertyValue('--workspace-green').trim(), teleported: !button.closest('.ai-teacher-page') }
        })
        results.push(colors)
        if (process.env.CAPTURE_SCREENSHOTS) {
          await page.waitForFunction(selector => {
            const node = document.querySelector(selector)
            const animation = node?.closest('.el-overlay')
            return node && animation && getComputedStyle(animation).opacity === '1'
              && !animation.getAnimations({ subtree: true }).some(effect => effect.playState === 'running')
          }, {}, dialog)
          await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/instruction-save-${theme}.png` })
        }
        await page.focus(editor)
        await page.keyboard.press('End')
        await page.keyboard.type('，临时草稿')
        await page.keyboard.press('Escape')
        await page.waitForSelector(dialog, { hidden: true })
        await page.waitForFunction(selector => document.activeElement?.matches(selector), {}, opener)
        assert.equal(instruction.writes.length, 0)
        await openByKeyboard()
        assert.equal(await page.$eval(editor, element => element.value), original)
        await page.focus(editor)
        await page.keyboard.press('End')
        await page.keyboard.type('，先给提示')
        await page.focus(save)
        await page.keyboard.press('Enter')
        await page.waitForFunction(selector => document.querySelector(selector)?.disabled && document.querySelector(selector)?.textContent.includes('保存中'), {}, save)
        await page.keyboard.press('Escape')
        assert.equal(await page.$eval(save, element => element.disabled), true)
        assert.equal(await page.$eval(editor, element => element.disabled), true)
        assert.deepEqual(instruction.writes, [{ learningRequirements: updated }])
        release()
        await page.waitForSelector(dialog, { hidden: true })
        await page.reload()
        await page.waitForSelector(`${opener}.active`)
        await openByKeyboard()
        assert.equal(await page.$eval(editor, element => element.value), updated)
        assert.deepEqual(errors, [])
      } finally {
        release()
        await page.close()
      }
    }
    console.log('instruction save computed styles:', JSON.stringify(results))
    assert.deepEqual(results, [
      { background: 'rgb(63, 122, 69)', border: 'rgb(63, 122, 69)', text: 'rgb(255, 255, 255)', accent: '#3f7a45', teleported: true },
      { background: 'rgb(21, 101, 192)', border: 'rgb(21, 101, 192)', text: 'rgb(255, 255, 255)', accent: '#1565c0', teleported: true },
    ])
  } finally {
    await browser.close()
  }
})
