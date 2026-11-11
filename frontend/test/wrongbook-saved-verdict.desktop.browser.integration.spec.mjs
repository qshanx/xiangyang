import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL
test('电脑端收藏题显示真实的对错判断并保留错题本归属', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'saved-verdict-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const saved = ['correct', 'wrong', 'pending'].map((verdict, index) => ({
        id: `00000000-0000-4000-8000-00000000000${index + 1}`, notebookId: 1, createdAt: '2026-11-08T00:00:00.000Z',
        batchId: '00000000-0000-4000-8000-000000000010', batchRevision: 1, revision: 1, sessionId: '00000000-0000-4000-8000-000000000011',
        card: { title: `第 ${index + 1} 题`, type: 'fill_blank', subject: '数学', options: [], userAnswer: '' },
        assessment: { verdict, correctAnswer: '', analysis: '' },
      }))
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '数学本', count: 0 }]
        : path === '/api/student/photo-study/saved-questions' ? saved : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/wrong-book?book=list&status=saved&notebook=1`)
    await page.waitForSelector('[aria-label="收藏题"] .card-status', { visible: true })
    assert.deepEqual(await page.$$eval('[aria-label="收藏题"] .card-status', nodes => nodes.map(node => node.textContent.trim())), ['收藏题 · 答对', '收藏题 · 答错', '收藏题 · 待判断'])
    await page.click('[aria-label="收藏题"] .question-row')
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    assert.match(await page.$eval('[aria-label="查看错题"]', node => node.textContent), /第 1 题/)
    assert.equal(await page.$eval('[data-testid=learn-question]', node => node.textContent.trim()), '跟着学习')
    await page.click('[data-testid=learn-question]')
    await page.waitForFunction(() => location.pathname.endsWith('/photo-study/sessions/00000000-0000-4000-8000-000000000011'))
  } finally { await browser.close() }
})
