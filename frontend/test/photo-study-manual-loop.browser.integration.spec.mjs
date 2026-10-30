import assert from 'node:assert/strict'
import { test } from 'node:test'
const base = process.env.PHOTO_STUDY_BROWSER_BASE
const enabled = process.env.PHOTO_STUDY_BROWSER_ACCEPTANCE === '1' && !!base
for (const scenario of ['album', 'retry', 'ready-draft', 'completed-draft', 'navigation-retry', 'needs-review-draft']) test(`single crop directly opens map: ${scenario}`, { skip: !enabled, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  let handoffs = 0, uploads = 0
  const calls = []
  let batch = { id: 'saved', revision: 3, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: null, status: scenario === 'completed-draft' ? 'completed' : 'draft', pages: [{ id: 'page', order: 1, width: 100, height: 100 }], candidates: [{ id: 'crop', revision: 1, selected: true, regions: [{ pageId: 'page', rect: { x: 0, y: 0, width: 100, height: 100 } }], status: scenario === 'ready-draft' ? 'ready' : scenario === 'completed-draft' ? 'collected' : 'located', card: null, wrongQuestionId: scenario === 'completed-draft' ? 42 : null }] }
  const snapshot = { wrongQuestionId: 42, question: { title: '合成题', options: [], userAnswer: '' }, learningMap: { content: '原题解析地图' }, messages: [], conversation: { sessionId: 'test', stage: 'guide', revision: 1, messages: [], drafts: {}, collection: { status: 'idle', through: 0 } } }
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'fixture'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  const reply = (request, data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, data }) })
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    if (path === '/api/auth/me') return void reply(request, { activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/coaching')) return void reply(request, snapshot)
    if (path.endsWith('/drafts')) return void reply(request, { items: [], nextOffset: null })
    if (path.endsWith('/pages/page/image')) return void request.respond({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="white"/></svg>' })
    if (path.endsWith('/batches/saved') || path.endsWith('/batches')) return void reply(request, batch)
    if (path.endsWith('/batches/saved/pages')) { uploads++; return void reply(request, batch) }
    if (path.endsWith('/candidates/crop/recognize') && scenario === 'needs-review-draft') {
      const candidate = { ...batch.candidates[0], revision: 2, status: 'needs_review', error: '当前范围包含多道独立题，需要先拆题' }
      batch = { ...batch, revision: batch.revision + 1, candidates: [candidate] }
      return void reply(request, candidate)
    }
    if (path.endsWith('/candidates/crop/conversation')) {
      handoffs++; calls.push(JSON.parse(request.postData()))
      if (scenario === 'retry' && handoffs === 1) return void reply(request, null, 503)
      return void reply(request, { wrongQuestionId: 42 })
    }
    if (/recognize|collect|complete/.test(path)) throw new Error('Unexpected intermediate step: ' + path)
    return void reply(request, [])
  })
  try {
    const old = scenario.endsWith('-draft')
    await page.goto(`${base}/student/photo-study?mode=collect&collectionStyle=manual_single${old ? '&batch=saved' : ''}`)
    if (scenario === 'needs-review-draft') {
      for (const width of [320, 390, 430, 1024, 1440]) {
        batch = { ...batch, candidates: [{ ...batch.candidates[0], status: 'located', error: null }] }
        await page.setViewport({ width, height: 900, isMobile: width < 500, hasTouch: width < 500 })
        await page.reload()
        await page.waitForSelector('.manual-primary:not(:disabled)')
        await page.click('.manual-primary')
        await page.waitForFunction(() => document.querySelector('.notice.error')?.textContent.includes('当前范围包含多道独立题，需要先拆题'))
        assert.equal(handoffs, 0)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
        await page.screenshot({ path: `/private/tmp/photo-1139-needs-review-${width}.png` })
      }
      return
    }
    if (!old) {
      await page.waitForSelector('input[aria-label="选择题目图片"]')
      await page.evaluate(async () => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 100
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
        const transfer = new DataTransfer(); transfer.items.add(new File([blob], 'question.png', { type: 'image/png' }))
        const input = document.querySelector('input[aria-label="选择题目图片"]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }))
      })
      await page.waitForSelector('.manual-primary:not(:disabled)')
      assert.equal(await page.$('.region-tools, .crop-preview, .candidate-card'), null)
      if (scenario === 'album') {
        for (const width of [320, 390, 430, 1024, 1440]) {
          await page.setViewport({ width, height: 900, isMobile: true, hasTouch: true })
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px has no horizontal overflow`)
          assert.ok(await page.$eval('.manual-primary', e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }), `${width}px confirmation is visible`)
          await page.screenshot({ path: `/private/tmp/photo-direct-map-crop-${width}.png` })
        }
      }
      if (scenario === 'navigation-retry') await page.evaluate(() => { const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router; const remove = router.beforeEach(to => { if (to.name === 'StudentWrongQuestionCoach') { remove(); return false } }) })
      await page.click('.manual-primary')
      if (scenario === 'retry' || scenario === 'navigation-retry') { await page.waitForSelector('.notice.error'); await page.click('.manual-primary') }
    }
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/42' && document.querySelector('.learning-map')?.textContent.includes('原题解析地图'))
    assert.equal(handoffs, scenario === 'retry' || scenario === 'navigation-retry' ? 2 : 1)
    assert.equal(uploads, old ? 0 : 1)
    if (calls.length > 1) assert.deepEqual(calls[0], calls[1])
    assert.equal(await page.$('.candidate-card, .crop-preview'), null)
  } finally { await browser.close() }
})
