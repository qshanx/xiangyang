import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH

test('电脑版错题重试成功后上翻及刷新只保留其他未恢复请求的重试入口', { skip: !base || !chrome, timeout: 20000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    await page.setViewport({ width: 1366, height: 768 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-retry-fixture'))
    const messages = [
      { id: 'hint', role: 'user', stage: 'practice', status: 'complete', content: '给点提示', requestId: 'older-hint' },
      { id: 'failed', role: 'assistant', stage: 'practice', status: 'failed', content: '先看对边。', replyTo: 'hint' },
      { id: 'ask', role: 'user', stage: 'practice', status: 'complete', content: '换一道', requestId: 'new-exercise' },
      { id: 'paused', role: 'assistant', stage: 'practice', status: 'stopped', content: '换个场景。', replyTo: 'ask' },
    ]
    const snapshot = {
      wrongQuestionId: 1, question: { title: '求长方形周长。', subject: '数学', userAnswer: '', options: [] }, messages: [],
      conversation: { sessionId: 'test', revision: 1, stage: 'practice', drafts: {}, collection: { status: 'idle', through: 0 }, messages },
    }
    const requests = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.endsWith('/coaching/action/stream')) {
        const { requestId, message } = JSON.parse(request.postData())
        requests.push([requestId, message])
        const replyTo = messages.find(m => m.requestId === requestId)?.id
        const content = replyTo === 'ask'
          ? '[AI_COACH_QUESTION]{"id":"perimeter","type":"fill_blank","stem":"长 12 米、宽 7 米，求长方形周长。"}[/AI_COACH_QUESTION]'
          : '长和宽各有两条。'
        messages.push({ id: 'reply-' + replyTo, role: 'assistant', stage: 'practice', status: 'complete', replyTo, content })
        snapshot.conversation.revision++
        return void request.respond({ status: 200, contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(snapshot) + '\n\n' })
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path.endsWith('/coaching') ? snapshot : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(base + '/student/ai-teacher/wrong-question/1')
    const paused = '[data-message-id="paused"]'
    const failed = '[data-message-id="failed"]'
    await page.waitForSelector(paused + ' .incomplete button:enabled')
    await page.click(paused + ' .incomplete button')
    const checkRecovered = async () => {
      await page.waitForSelector('[data-message-id="reply-ask"] .question-card')
      await page.$eval('.conversation', log => { log.scrollTop = 0 })
      assert.match(await page.$eval(paused, row => row.innerText), /换个场景。/)
      assert.equal(Boolean(await page.$(paused + ' .incomplete button')), false, '同一出题请求已有完整回复，历史暂停记录不应再提供重试')
      await page.waitForSelector(failed + ' .incomplete button:enabled')
    }
    await checkRecovered()
    await page.reload()
    await checkRecovered()
    await page.click(failed + ' .incomplete button')
    await page.waitForSelector('[data-message-id="reply-hint"][data-status="complete"]')
    assert.equal(Boolean(await page.$('.incomplete button')), false)
    assert.match(await page.$eval(failed, row => row.innerText), /先看对边。/)
    assert.deepEqual(requests, [['new-exercise', '换一道'], ['older-hint', '给点提示']])
  } finally { await browser.close() }
})

test('电脑端重复题号按原消息恢复，旧答、补答、服务回执和本地草稿各归原卡', { skip: !base || !chrome, timeout: 25000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    await page.setViewport({ width: 1366, height: 768 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'question-binding-fixture'))
    const question = { id: 'same', type: 'fill_blank', stem: '计算 $2+3$ 的值。' }
    const card = id => ({
      id, role: 'assistant', stage: 'practice', status: 'complete',
      content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]',
    })
    const answer = (id, value, questionMessageId) => ({
      id, role: 'user', stage: 'practice', status: 'complete',
      content: '[AI_COACH_ANSWER]' + JSON.stringify({ questionId: question.id, questionType: question.type, answer: value, questionMessageId }) + '[/AI_COACH_ANSWER]',
    })
    const receipt = (questionMessageId, value, verdict) => ({ questionMessageId, questionId: question.id, questionType: question.type, answer: value, verdict })
    const messages = [
      card('old'), answer('one', '1'), answer('two', '2'), card('skipped'), card('again'), answer('three', '3'),
      answer('four', '4', 'again'), card('saved'), answer('five', '5', 'again'), answer('six', '6', 'saved'),
      card('active'), answer('local-temp', '7', 'active'),
    ]
    const practiceSubmissions = [
      receipt('saved', '6', 'incorrect'), receipt('saved', '5', 'correct'),
      receipt('active', '3', 'incorrect'), receipt('active', '4', 'unclear'),
      { ...receipt('active', '正确', 'correct'), questionType: 'true_false' },
      { ...receipt('active', '0', 'correct'), questionId: 'other' },
    ]
    const snapshot = {
      wrongQuestionId: 1, question: { title: '整数加法', subject: '数学', userAnswer: '', options: [] }, messages: [],
      conversation: { sessionId: 'binding', revision: 1, stage: 'practice', drafts: {}, collection: { status: 'idle', through: 0 }, messages, practiceSubmissions },
    }
    await page.setRequestInterception(true)
    const writes = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.includes('/coaching/action')) writes.push(request.method())
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.endsWith('/coaching') ? snapshot : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const field = '.question-card input[aria-label="题卡答案"]'
    const values = () => page.$$eval(field, inputs => inputs.map(input => input.value))
    await page.goto(base + '/student/ai-teacher/wrong-question/1')
    await page.waitForSelector(field + ':enabled')
    assert.deepEqual(await values(), ['1', '', '5', '5', '4'])
    assert.deepEqual(await page.$$eval(field, inputs => inputs.map(input => input.disabled)), [true, true, true, true, false])
    assert.match(await page.$eval('[data-message-id=active]', row => row.innerText), /尚未确认通过/)
    const button = '[data-message-id=active] .question-card > button'
    assert.equal(await page.$eval(button, b => b.disabled), true)
    await page.type(field + ':enabled', '2')
    await page.waitForSelector(button + ':enabled')
    await page.reload()
    await page.waitForSelector(button + ':enabled')
    assert.deepEqual(await values(), ['1', '', '5', '5', '42'])
    practiceSubmissions.push(receipt('active', '5', 'correct'))
    snapshot.conversation.revision++
    await page.reload()
    await page.waitForSelector(button + ':disabled')
    assert.deepEqual(await values(), ['1', '', '5', '5', '5'])
    assert.equal(await page.$(field + ':enabled'), null)

    const open = { id: 'reason', type: 'open', stem: '请说明为什么等于 5。' }
    messages.push({ ...card('proof'), content: '[AI_COACH_QUESTION]' + JSON.stringify(open) + '[/AI_COACH_QUESTION]' })
    const proof = '[data-message-id=proof] textarea[aria-label="题卡答案"]'
    const discussion = 'textarea[aria-label="给教练的消息"]'
    const saved = { questionMessageId: 'proof', questionId: open.id, questionType: 'open', answer: '从 2 往后数三次得到 5。' }
    const readBack = async (disabled, expected) => {
      snapshot.conversation.revision++
      await page.reload()
      await page.waitForSelector(proof + (disabled ? ':disabled' : ':enabled'))
      assert.equal(await page.$eval(proof, el => el.value), expected)
      assert.equal(await page.$eval(discussion, el => el.value), '讨论草稿')
    }
    snapshot.conversation.revision++
    await page.reload()
    await page.waitForSelector(proof + ':enabled')
    await page.type(proof, '草稿')
    await page.type(discussion, '讨论草稿')
    practiceSubmissions.push({ ...saved, verdict: 'unclear' },
      { ...saved, questionId: 'other', verdict: 'correct' }, { ...saved, questionType: 'fill_blank', verdict: 'correct' })
    await readBack(false, '草稿')
    practiceSubmissions.push({ ...saved, verdict: 'correct' })
    await readBack(true, saved.answer)
    practiceSubmissions.push({ ...saved, answer: '我的作答见图片', verdict: 'correct' })
    await readBack(true, '')
    assert.deepEqual(writes, [])
  } finally { await browser.close() }
})

test('电脑端暂停和继续在回执前刷新，已保存的状态可操作，未送达沿用原请求', { skip: !base || !chrome, timeout: 25000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(6000)
    await page.setViewport({ width: 1366, height: 768 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic'))
    const sessionId = '15431543-1543-4543-8543-154315431543'
    const rounds = ['first', 'second'].map(id => ({
      id, prompt: id === 'first' ? '计算 3 + 4。' : '计算 3 + 5。', questionType: 'fill_blank', responseMode: 'open',
      options: [], closed: id === 'first', responses: [],
    }))
    const state = {
      sessionId, version: 5, phase: 'guide', viewPhase: 'practice', messages: [],
      question: { title: '加法练习', hasSourceImage: false }, dialoguePractice: { status: 'active', rounds },
    }
    const posts = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return request.continue()
      const json = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return json({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/coaching')) return json(state)
      if (!path.endsWith('/coaching/action')) return json([])
      const body = JSON.parse(request.postData())
      posts.push(body)
      // The first resume never reaches the service. Other writes commit before the browser receives a response.
      if (posts.length !== 2) {
        state.version++
        state.dialoguePractice.status = body.action === 'dialogue_pause' ? 'paused' : 'active'
      }
    })
    const answer = '[data-practice-round="second"] input[aria-label="题卡答案"]'
    const discussion = 'textarea[aria-label="给教练的消息"]'
    const interrupt = async label => {
      const sent = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/coaching/action'))
      await page.$$eval('button', (nodes, text) => nodes.find(b => !b.disabled && b.innerText.trim() === text).click(), label)
      await sent
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector(answer)
      assert.equal(await page.$eval(answer, e => e.value), '8')
      assert.equal(await page.$eval(discussion, e => e.value), '还可以怎样算？')
    }
    await page.goto(base + '/student/photo-study/sessions/' + sessionId)
    await page.waitForSelector(answer + ':enabled')
    await page.type(answer, '8')
    await page.type(discussion, '还可以怎样算？')
    await interrupt('暂停')
    const resumeEnabled = () => page.$$eval('.practice-actions button', nodes => nodes.some(b => b.innerText === '继续练习' && !b.disabled))
    assert.equal(await resumeEnabled(), true, '已暂停后应能继续练习')
    assert.ok(await page.$(answer + ':disabled'))
    await interrupt('继续练习')
    assert.equal(await resumeEnabled(), false)
    assert.ok(await page.$(answer + ':disabled'))
    await interrupt('重试原请求')
    assert.ok(await page.$(answer + ':enabled'), '已恢复后应能继续填写第二题')
    assert.equal(await page.$('.learning-panel > .error'), null)
    assert.deepEqual(posts.map(b => [b.action, b.version, b.message]), [['dialogue_pause', 5, ''], ['dialogue_resume', 6, ''], ['dialogue_resume', 6, '']])
    assert.equal(posts[0].expectedPendingRequestId, null)
    assert.ok(posts[1].requestId)
    assert.deepEqual(posts[2], posts[1])
  } finally { await browser.close() }
})

test('电脑拍题追问仅在明确未保存后解锁，刷新可续问和练习，未知结果按原号重试', { skip: !base || !chrome, timeout: 25000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 1366, height: 768 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1591, activeRole: 'student' })) + '.synthetic'))
    const sessionId = '15911591-1591-4591-8591-159115911591'
    const state = {
      sessionId, version: 5, phase: 'guide', desktopPhotoSolve: true, messages: [],
      question: { title: '把 18 颗糖平均分成 3 份，每份几颗？', hasSourceImage: false },
      learningMap: { content: '平均分时，每份一样多。' },
    }
    const reason = '这次计算未能核对，请换个问法。'
    const chats = [], actions = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return request.continue()
      const json = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return json({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/coaching')) return json(state)
      if (path.endsWith('/coaching/action/stream')) {
        const body = JSON.parse(request.postData())
        chats.push(body)
        const sse = (event, data) => request.respond({
          status: 200, contentType: 'text/event-stream', body: 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n',
        })
        // Same status and message. Only an explicit code confirms rejection before saving.
        if (chats.length === 1) return sse('error', { status: 503, message: reason })
        if (chats.length === 2 || chats.length === 4) return sse('error', { status: 503, code: 'photo_reply_rejected', message: reason })
        state.version++
        const content = chats.length === 3 ? '已知总数和份数，求每份的数量。' : '每份有 6 颗糖。'
        state.messages.push({ role: 'user', requestId: body.requestId, content: body.message }, { role: 'assistant', content })
        return sse('done', state)
      }
      if (path.endsWith('/coaching/action')) {
        const body = JSON.parse(request.postData())
        actions.push(body)
        state.version++
        state.viewPhase = body.viewPhase
        state.dialoguePractice = { status: 'active', rounds: [{
          id: body.requestId, prompt: '把 20 颗糖平均分成 4 份，每份几颗？', questionType: 'fill_blank', options: [], closed: false, responses: [],
        }] }
        return json(state)
      }
      return json([])
    })
    const field = 'textarea[aria-label="给教练的消息"]'
    const send = '.composer button[type="submit"]'
    const alert = '.learning-panel > .error'
    const practice = '.phase-steps button:last-child'
    const ask = '为什么要用除法？'
    const edit = '每一份有几颗糖？'
    await page.goto(base + '/student/photo-study/sessions/' + sessionId + '?returnTo=' + encodeURIComponent('/student/photo-study?batch=1591'))
    await page.waitForSelector(field + ':not([readonly])')
    await page.type(field, ask)
    await page.click(send)
    await page.waitForSelector(alert + ' button:enabled')
    await page.reload()
    await page.waitForSelector(alert + ' button:enabled')
    assert.match(await page.$eval(alert, el => el.innerText), /尚未确认.*重试原请求/s)
    assert.ok(await page.$(field + '[readonly]'))
    assert.ok(await page.$(practice + ':disabled'))
    assert.equal(chats.length, 1)
    const retried = page.waitForResponse(response => response.url().endsWith('/coaching/action/stream'))
    await page.click(alert + ' button:first-of-type')
    await retried
    await page.waitForSelector(alert + ' button:enabled')
    assert.ok(chats[0].requestId)
    assert.deepEqual(chats.map(({ action, requestId, message, version }) => [action, requestId, message, version]),
      Array(2).fill(['chat', chats[0].requestId, ask, 5]))
    assert.equal(await page.$eval(field, el => el.readOnly), false, '明确未保存的追问不应继续锁住输入框')
    assert.equal(await page.$eval(field, el => el.value), ask)
    assert.ok((await page.$eval(alert, el => el.innerText)).includes(reason))
    assert.doesNotMatch(await page.$eval(alert, el => el.innerText), /重试原请求|尚未确认/)
    assert.ok(await page.$(practice + ':enabled'))
    await page.click(send)
    await page.waitForSelector('.conversation > article.assistant:not(.learning-map)')
    assert.notEqual(chats[2].requestId, chats[0].requestId)
    assert.equal(chats[2].message, ask)
    await page.reload()
    await page.waitForSelector(field + ':not([readonly])')
    assert.equal(await page.$eval(field, el => el.value), '', '原文重新发送成功后，刷新不应复活旧草稿')
    assert.equal(await page.$(alert), null)
    await page.type(field, '再举个例子？')
    await page.click(send)
    await page.waitForSelector(alert + ' button:enabled')
    assert.equal(await page.$eval(field, el => el.readOnly), false)
    assert.equal(await page.$eval(field, el => el.value), '再举个例子？')
    await page.$eval(field, el => el.select())
    await page.type(field, edit)
    await page.reload()
    await page.waitForSelector(send + ':enabled')
    assert.equal(await page.$eval(field, el => el.value), edit)
    assert.equal(await page.$(alert), null)
    await page.click(send)
    await page.waitForFunction(() => document.querySelector('.conversation').innerText.includes('每份有 6 颗糖'))
    assert.equal(chats.length, 5)
    assert.notEqual(chats[4].requestId, chats[3].requestId)
    assert.equal(chats[4].message, edit)
    await page.click(practice)
    await page.waitForSelector('[data-practice-round] input[aria-label="题卡答案"]:enabled')
    assert.deepEqual(actions.map(body => [body.action, body.viewPhase, body.version]), [['navigate', 'practice', 7]])
  } finally { await browser.close() }
})
