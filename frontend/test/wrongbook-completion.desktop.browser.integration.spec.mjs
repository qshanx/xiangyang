import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH
const feedback = '.coaching-completion-feedback'

for (const [status, width, theme] of [['pending', 1366, 'garden'], ['saved', 1024, 'smart-blue']]) {
  test(`电脑版从 ${status} 详情完成辅导，提示在抽屉上方可阅读和关闭，刷新不重播`, { skip: !base || !chrome, timeout: 25000 }, async () => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    try {
      const page = await browser.newPage()
      page.setDefaultTimeout(5500)
      await page.setViewport({ width, height: 768 })
      await page.evaluateOnNewDocument(theme => {
        localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic')
        localStorage.setItem('xy-student-style-theme', theme)
      }, theme)
      const fromSaved = status === 'saved'
      const question = { title: '长 8 米，宽 5 米，求长方形的周长。', type: 'fill_blank', subject: '数学', userAnswer: '13', options: [] }
      const sessionId = '15431543-1543-4543-8543-154315431543'
      const saved = { id: '00000000-0000-4000-8000-000000000001', notebookId: 1, createdAt: '2026-12-18T00:00:00Z',
        batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId,
        card: question, assessment: { verdict: 'wrong', correctAnswer: '', analysis: '' } }
      const progress = { canComplete: true, messages: [] }
      const state = fromSaved
        ? { ...progress, sessionId, wrongQuestionId: null, version: 3, phase: 'guide', viewPhase: 'practice', question }
        : { wrongQuestionId: 1, question, messages: [], conversation: { ...progress, sessionId: 'coaching', revision: 3, stage: 'practice', drafts: {}, collection: { status: 'idle', through: 0 } } }
      const commands = []
      await page.setRequestInterception(true)
      page.on('request', async request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return request.continue()
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path === '/api/student/wrong-question-notebooks') data = [{ id: 1, name: '数学练习', count: 1 }]
        if (path === '/api/student/wrong-questions') data = [{ ...question, id: 1, questionId: 1, notebookId: 1, wrongCount: 1, resolved: false }]
        if (path === '/api/student/photo-study/saved-questions') data = [saved]
        if (path.endsWith('/coaching')) data = state
        if (path.endsWith('/coaching/action')) {
          commands.push(JSON.parse(request.postData()).action)
          const record = fromSaved ? state : state.conversation
          record.completion = { completedAt: '2026-12-18T01:00:00Z' }
          if (fromSaved) state.version++
          else state.conversation.revision++
          data = state
        }
        await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${base}/student/wrong-book?book=list&status=${status}&notebook=1`)
      await page.waitForSelector('.question-list .question-row', { visible: true })
      await page.click('.question-list .question-row')
      const drawer = '.notebook-detail-drawer.open'
      await page.waitForSelector(drawer, { visible: true })
      const original = page.url()
      await page.locator('[data-testid=learn-question]').click()
      const complete = fromSaved ? '.learning-controls .stage-next:enabled' : '.stage-continue button:enabled'
      await page.waitForSelector(complete, { visible: true })
      await page.click(complete)
      await page.waitForSelector(feedback, { visible: true })
      await page.waitForFunction(selector => {
        const el = document.querySelector(selector)
        return el && Math.abs(el.getBoundingClientRect().right - innerWidth) < 1 && el.getAnimations().length === 0
      }, {}, drawer)
      assert.equal(page.url(), original)
      assert.deepEqual(commands, [fromSaved ? 'complete' : 'conversation_complete'])
      assert.match(await page.$eval(feedback, el => el.textContent), /做得好.*下次/)
      const hit = await page.$eval(feedback, el => {
        const rect = el.getBoundingClientRect()
        return [rect.left + 4, rect.left + rect.width / 2, rect.right - 4].every(x =>
          el.contains(document.elementFromPoint(x, rect.top + rect.height / 2)))
      })
      assert.ok(hit, '不能只检查 DOM，详情遮罩和标题不得挡住完成提示')
      for (const control of ['.desktop-drawer-header strong', '[aria-label="关闭错题详情"]']) {
        assert.ok(await page.$eval(control, element => {
          const { x, y, width, height } = element.getBoundingClientRect()
          return element.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        }), '完成提示不能覆盖详情标题和关闭按钮')
      }
      await page.click(feedback + ' .el-message__closeBtn')
      await page.waitForSelector(feedback, { hidden: true })
      assert.equal(await page.$eval(drawer + ' [data-testid=learn-question]', el => el.innerText), '跟着学习')
      await page.reload()
      await page.waitForSelector(drawer, { visible: true })
      assert.equal(await page.$(feedback), null)
      assert.equal(await page.$('.coaching-completion-fireworks'), null)
      assert.equal(commands.length, 1)
    } finally { await browser.close() }
  })
}
