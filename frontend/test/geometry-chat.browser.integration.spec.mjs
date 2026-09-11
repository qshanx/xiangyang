import test from 'node:test'
import assert from 'node:assert/strict'

const reply = '## 先把已知条件画出来\n\n在直角三角形 ABC 中，∠B 是直角，M 是 BC 的中点。虚线 AM 是辅助线。\n\n```geometry\nA=point(0,3)\nB=point(0,0)\nC=point(4,0)\nAB=line(A,B)\nBC=line(B,C)\nCA=line(C,A)\nM=along(B,C,0.5)\nAM=line(A,M,dashed=true)\nBM=line(B,M)\nMC=line(M,C)\nmark(right,A,B,C)\nmark(equal,BM,MC)\n```\n\n### 再看图中的关系\n\n因为 M 是中点，所以 $BM=MC$。注意：图上看起来相等，不等于已经证明相等。'

test('chat streams a geometry image, replays history and fits phones', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: 1000 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-geometry-chat-test'))
      let saved = false
      const session = { id: 99, title: '直角三角形与中点', learningProjectId: 2, selectedKbIds: '[]', updatedAt: '2026-09-11T00:00:00Z' }
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        if (path.endsWith('/messages/stream')) {
          saved = true
          return void request.respond({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify({ t: reply })}\n\nevent: done\ndata: {}\n\n` })
        }
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path === '/api/student/account') data = { name: '测试学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级' } }
        if (path.endsWith('/learning-projects')) data = [{ id: 2, name: '七年级数学', kbIds: [], requirements: '', version: 1 }]
        if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: 'DeepSeek' }]
        if (path.endsWith('/chat-sessions')) data = request.method() === 'POST' ? session : saved ? [session] : []
        if (path.endsWith('/messages')) data = [{ role: 'user', content: '请画图讲解直角三角形的中点。' }, { role: 'assistant', content: reply }]
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher?project=2`)
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('七年级'))
      await page.type('.chat-input', '请画图讲解直角三角形的中点。')
      await page.click('.send-btn')
      await page.waitForFunction(() => document.querySelector('.geometry-diagram img')?.complete && document.querySelector('.geometry-diagram img')?.naturalWidth > 0 && !document.querySelector('.stop-btn'))
      const source = await page.$eval('.geometry-diagram img', image => image.src)
      assert.match(source, /^data:image\/svg\+xml,/)
      assert.ok(await page.$('.msg-text .katex'))
      assert.doesNotMatch(await page.$eval('.msg-text', el => el.textContent), /A=point/)
      await page.reload()
      await page.waitForSelector('.geometry-diagram img')
      assert.equal(await page.$eval('.geometry-diagram img', image => image.src), source)
      assert.ok(await page.$eval('.geometry-diagram', el => el.scrollWidth <= el.clientWidth))
      assert.ok(await page.$eval('.ai-teacher-page', el => el.scrollWidth <= el.clientWidth))
      await page.$eval('.messages-area', el => el.scrollTo({ top: 0, behavior: 'instant' }))
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-geometry-${width}.png` })
      await page.close()
    }
  } finally { await browser.close() }
})
