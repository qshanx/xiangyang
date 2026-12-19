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
