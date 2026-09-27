import test from 'node:test'
import assert from 'node:assert/strict'

const base = process.env.TEST_BASE_URL
test('手机变式先看当前题，讲解按需展开，紧凑输入与原题入口保留', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  const snapshot = { wrongQuestionId: 12, question: { title: '原题：计算 2 + 3', userAnswer: '4', options: [] }, messages: [], conversation: {
    sessionId: 'practice-ui', revision: 1, stage: 'practice', drafts: {}, collection: { status: 'idle', through: 0 }, messages: [
      { id: 'old', role: 'assistant', stage: 'guide', status: 'complete', content: '之前的完整讲解。'.repeat(80) },
      { id: 'prompt', role: 'user', stage: 'practice', status: 'complete', content: '请生成一道变式题。' },
      { id: 'question', role: 'assistant', stage: 'practice', status: 'complete', content: '## 变式题\n\n计算 3 + 4，并说说你的思路。' },
    ],
  } }
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'practice-ui-test'))
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] } : path.endsWith('/coaching') ? snapshot : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/ai-teacher/wrong-question/12`)
    await page.waitForSelector('[data-message-id="question"]', { visible: true })
    assert.equal(await page.$('[data-message-id="old"]'), null, '历史讲解默认收起')
    await page.click('[aria-controls="practice-history"]')
    await page.waitForSelector('[data-message-id="old"]', { visible: true })
    await page.click('[aria-controls="practice-history"]')
    await page.type('[aria-label="给教练的消息"]', '我的答案是 7')
    for (const [width, height] of [[320, 640], [390, 844], [667, 375], [390, 450]]) {
      await page.setViewport({ width, height })
      await page.waitForFunction(() => document.querySelector('.coach-page').getBoundingClientRect().height <= innerHeight + 1)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.ok(await page.$eval('.composer', e => e.getBoundingClientRect().height < 100), '收起的输入区不占两行工具栏')
      assert.ok(await page.$eval('[data-message-id="question"]', e => e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().top < innerHeight / 2), '题目从首屏开始')
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.click('[aria-label="更多学习操作"]')
    await page.waitForSelector('.mobile-upload', { visible: true })
    const chooser = page.waitForFileChooser()
    await page.click('.mobile-upload')
    await (await chooser).cancel()
    await page.keyboard.press('Escape')
    if (process.env.PRACTICE_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.PRACTICE_MOBILE_SCREENSHOT })
    assert.equal(await page.$eval('[aria-label="给教练的消息"]', e => e.value), '我的答案是 7')
    await page.click('.mobile-source-button')
    await page.waitForSelector('.source-panel.mobile-open', { visible: true })
    await page.click('.mobile-source-close')
    await page.setViewport({ width: 1440, height: 900 })
    await page.waitForSelector('[data-message-id="old"]', { visible: true })
    assert.equal(await page.$eval('[aria-label="给教练的消息"]', e => e.value), '我的答案是 7')
  } finally { await browser.close() }
})
