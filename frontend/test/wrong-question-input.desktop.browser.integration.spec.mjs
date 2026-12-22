import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const sessionId = '15431543-1543-4543-8543-154315431543'
const reason = '根据晴天时看到的颜色。'
const routes = [
  ['错题辅导', '/student/ai-teacher/wrong-question/1'],
  ['拍题会话', '/student/photo-study/sessions/' + sessionId],
  ['普通教练', '/student/ai-teacher?session=31'],
]

for (const [entry, route] of routes) {
  test('电脑版' + entry + '填空选词回车不提交旧答案，确认后回车仅提交一次', { skip: !base || !chrome, timeout: 25_000 }, async () => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    try {
      const page = await browser.newPage()
      page.setDefaultTimeout(6000)
      const photo = entry === '拍题会话', ordinary = entry === '普通教练'
      const card = { id: 'colors', type: 'fill_blank', stem: '晴天时天空是什么颜色？' }
      if (photo) Object.assign(card, { stem: '青草和晴天的天空各是什么颜色？', blanks: [{ id: 'grass' }, { id: 'sky' }], requireReason: true })
      const messages = [{ id: '1', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]' }]
      const question = { title: '认识颜色', subject: '语文', options: [], userAnswer: '' }
      const round = { id: card.id, prompt: card.stem, questionType: card.type, blanks: card.blanks, requireReason: card.requireReason, responseMode: 'open', options: [], closed: false, responses: [] }
      const state = photo
        ? { sessionId, version: 1, phase: 'guide', viewPhase: 'practice', question, messages: [], dialoguePractice: { status: 'active', rounds: [round] } }
        : { wrongQuestionId: 1, question, messages: [], conversation: { sessionId: 'practice', revision: 1, stage: 'practice', drafts: {}, messages, collection: { status: 'idle', through: 0 } } }
      const submissions = []
      await page.setViewport({ width: photo ? 1024 : 1440, height: 900 })
      await page.evaluateOnNewDocument(blue => {
        localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic')
        localStorage.setItem('xy-student-style-theme', blue ? 'smart-blue' : 'garden')
      }, photo)
      await page.setRequestInterception(true)
      page.on('request', async request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return request.continue()
        const json = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
        const stream = body => request.respond({ status: 200, contentType: 'text/event-stream', body })
        if (path === '/api/auth/me') return json({ activeRole: 'student', availableRoles: ['student'] })
        if (path.endsWith('/coaching')) return json(state)
        if (path.endsWith('/available-ai-models')) return json([{ id: 1, label: '课堂练习', usageTag: '通用' }])
        if (path.endsWith('/chat-sessions')) return json([{ id: 31, title: '认识颜色', selectedKbIds: '[]', selectedModel: { id: 1 }, totalMessages: messages.length }])
        if (path.endsWith('/31/messages')) return json(messages)
        if (path.endsWith('/coaching/action')) {
          const body = JSON.parse(request.postData())
          submissions.push([body.action, body.questionId, body.message])
          round.responses.push({ requestId: body.requestId, answer: body.message, verdict: 'correct' })
          round.closed = true
          state.version++
          return json(state)
        }
        if (path.endsWith('/coaching/action/stream') || path.endsWith('/31/messages/stream')) {
          const body = JSON.parse(request.postData()), content = body.content || body.message
          const answer = JSON.parse(content.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)[1])
          submissions.push([answer.questionMessageId, answer.questionId, answer.answer])
          messages.push({ id: '2', role: 'user', stage: 'practice', status: 'complete', content, requestId: body.requestId })
          if (ordinary) {
            messages.push({ id: '3', role: 'assistant', content: '收到作答' })
            return stream('data: {"t":"收到作答"}\n\nevent: done\ndata: {"id":3,"sources":[]}\n\n')
          }
          state.conversation.practiceSubmissions = [{ ...answer, requestId: body.requestId, verdict: 'correct' }]
          state.conversation.revision++
          return stream('event: done\ndata: ' + JSON.stringify(state) + '\n\n')
        }
        return json([])
      })
      await page.goto(base + route)
      const field = photo ? 'input[aria-label="题卡第2空"]' : 'input[aria-label="题卡答案"]'
      await page.waitForSelector(field + ':enabled')
      if (photo) await page.type('input[aria-label="题卡第1空"]', '绿色')
      await page.type(field, '蓝')
      if (photo) {
        await page.keyboard.press('Enter')
        assert.equal(await page.$eval('.question-card > button.primary', el => el.disabled), true)
        await page.type('textarea[aria-label="题卡理由"]', reason)
        await page.focus(field)
      }
      await page.waitForSelector((ordinary ? '.ai-coach-submit' : '.question-card > button.primary') + ':enabled')
      await page.$eval(field, el => el.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', keyCode: 229, bubbles: true, cancelable: true,
      })))
      assert.deepEqual(submissions, [])
      const client = await page.createCDPSession()
      await client.send('Input.imeSetComposition', { text: 'se', selectionStart: 2, selectionEnd: 2 })
      assert.equal(await page.$eval(field, el => el.value), '蓝se')
      await page.$eval(field, el => el.addEventListener('keydown', e => { el.dataset.composing = String(e.isComposing) }, { once: true }))
      await page.keyboard.press('Enter')
      await page.waitForNetworkIdle({ idleTime: 100 })
      assert.equal(await page.$eval(field, el => el.dataset.composing), 'true')
      assert.deepEqual(submissions, [], '拼音选词不能提交组词前已填入的答案')
      await client.send('Input.insertText', { text: '色' })
      await page.waitForFunction(s => document.querySelector(s).value === '蓝色', {}, field)
      await page.keyboard.press('Enter')
      await page.waitForSelector(field + ':disabled')
      // A locked field alone can indicate an in-flight request, before the response is received.
      if (ordinary) await page.waitForFunction(() => document.querySelector('.messages-area')?.textContent.includes('收到作答'))
      else await page.waitForFunction(() => /本次作答已通过|回答正确/.test(document.querySelector('.question-card')?.innerText || ''))
      const answer = photo ? JSON.stringify({ answers: [{ id: 'grass', value: '绿色' }, { id: 'sky', value: '蓝色' }], reason }) : '蓝色'
      assert.deepEqual(submissions, [[photo ? 'dialogue_answer' : '1', card.id, answer]])
      await page.reload()
      await page.waitForSelector(field + ':disabled')
      assert.equal(await page.$eval(field, el => el.value), '蓝色')
      if (photo) assert.equal(await page.$eval('textarea[aria-label="题卡理由"]', el => el.value), reason)
      assert.equal(submissions.length, 1)
    } finally { await browser.close() }
  })
}

test('两种电脑端错题题卡仅在宽表或长公式内滚动，读完末项后仍可选择答案', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--no-sandbox'] })
  try {
    for (const [entry, route] of routes.slice(0, 2)) {
      const photo = entry === '拍题会话'
      const page = await browser.newPage()
      page.setDefaultTimeout(6000)
      await page.setViewport({ width: 1024, height: 900 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'long-formula-fixture'))
      const sum = Array(26).fill('x').join('+')
      const denominator = '2+\\dfrac{1}{3}'
      const stem = [
        '设 x 为表中各次记录之和，选择与下式等价的表达式。',
        '$\\dfrac{' + sum + '}{' + denominator + '}$',
        '',
        '| ' + Array.from({ length: 10 }, (_, i) => '第 ' + (i + 1) + ' 次记录').join(' | ') + ' |',
        '|' + ' --- |'.repeat(10),
        '|' + ' −12 千米 |'.repeat(10),
      ].join('\n')
      const options = ['A', 'B'].map((label, i) => ({ label, text: '$\\dfrac{' + sum + '+' + i + '}{' + denominator + '}$' }))
      const card = { id: 'wide', type: 'single_choice', stem, options }
      const message = { id: 'math', role: 'assistant', stage: 'practice', status: 'complete', content: '[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]' }
      const question = { id: 1, title: stem, userAnswer: '', subject: '数学', options: options.map(o => ({ label: o.label, content: o.text })) }
      const round = { id: card.id, prompt: stem, questionType: card.type, options: question.options, closed: false, responses: [] }
      const state = photo
        ? { sessionId, version: 1, phase: 'practice', question, messages: [], dialoguePractice: { status: 'active', rounds: [round] } }
        : { wrongQuestionId: 1, question, messages: [], conversation: { sessionId: 'wide', stage: 'practice', revision: 1, messages: [message], drafts: {}, collection: { status: 'idle', through: 0 } } }
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
          : path.endsWith('/wrong-questions') ? [{ ...question, questionId: 1, resolved: false, wrongCount: 1, createdAt: '2026-12-18T00:00:00Z' }]
          : path.endsWith('/coaching') ? state : []
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      if (photo) {
        await page.goto(base + route)
      } else {
        await page.goto(base + '/student/wrong-book?book=list&status=all')
        await page.locator('.question-list .question-row').click()
        await page.waitForSelector('.desktop-drawer-question .question-table-scroll', { visible: true })
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.$eval('.notebook-detail-drawer .el-drawer__body', el => el.scrollWidth - el.clientWidth), 0)
        await page.locator('[data-testid=learn-question]').click()
      }
      await page.waitForSelector('.question-card .coach-options input')
      await page.evaluate(() => document.fonts.ready)
      if (!photo) {
        assert.equal(await page.$eval('.source-panel', el => el.scrollWidth - el.clientWidth), 0)
        assert.equal(await page.$eval('.source-panel .question-table-scroll', el => el.scrollWidth > el.clientWidth), true)
      }
      const result = await page.$eval('.question-card', card => {
        const log = card.closest('.conversation')
        const controls = [card.querySelector('input'), card.querySelector('button.primary')]
        const positions = () => controls.map(el => Math.round(el.getBoundingClientRect().left))
        const before = positions()
        const scrollable = [...card.querySelectorAll('.question-table-scroll,.photo-question-stem .katex,.coach-options .katex')]
        for (const el of scrollable) el.scrollLeft = el.scrollWidth
        const last = card.querySelector('th:last-child')
        return {
          bounded: [card, log].every(el => el.scrollWidth <= el.clientWidth + 1 && !el.scrollLeft),
          fixed: positions().every((left, i) => left === before[i]),
          end: scrollable.filter(el => getComputedStyle(el).overflowX === 'auto' && el.scrollLeft > 0 &&
            el.scrollWidth - el.scrollLeft <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1).length,
          last: last.getBoundingClientRect().right <= last.closest('.question-table-scroll').getBoundingClientRect().right + 1 && last.innerText,
        }
      })
      assert.deepEqual(result, { bounded: true, fixed: true, end: 4, last: '第 10 次记录' })
      assert.equal(await page.$('.question-card input:checked'), null)
      await page.click('.question-card input[value=A]')
      await page.waitForSelector('.question-card > button.primary:enabled')
      assert.equal(await page.$eval('.question-card input:checked', el => el.value), 'A')
      await page.close()
    }
  } finally { await browser.close() }
})
