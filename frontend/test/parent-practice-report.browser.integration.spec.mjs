import { test } from 'node:test'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'
import { mkdir } from 'node:fs/promises'

const base = process.env.PARENT_REPORT_ACCEPTANCE_BASE
const chrome = process.env.CHROME_EXECUTABLE_PATH
const skip = !base || !chrome ? 'Requires isolated local frontend and Chrome' : false
const report = { period: { from: '2026-09-06T16:00:00Z', until: '2026-09-13T01:00:00Z' }, generatedAt: '2026-09-13T01:00:00Z', coverage: 'complete', summary: { practiced: 3, corrected: 1, needsPractice: 1, variantOnly: 1 }, items: [
  { subject: '数学', knowledgePoint: '一元一次方程', correction: 'correct', variant: { answered: 2, correct: 2 }, lastPracticedAt: '2026-09-13T00:00:00Z' },
  { subject: '数学', knowledgePoint: '勾股定理', correction: 'incorrect', variant: { answered: 0, correct: 0 }, lastPracticedAt: '2026-09-12T01:00:00Z' },
  { subject: '数学', knowledgePoint: null, correction: 'unrecorded', variant: { answered: 3, correct: 2 }, lastPracticedAt: '2026-09-11T01:00:00Z' },
] }

test('shared-phone report: automatic learner, mobile/desktop, refresh failure clears facts, AI fallback and old report route', { skip }, async () => {
  assert.equal(new URL(base).hostname, '127.0.0.1')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
  try {
    const page = await browser.newPage()
    const errors = []; page.on('pageerror', error => errors.push(error.message))
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'local-report-fixture'))
    await page.setRequestInterception(true)
    let fail = false, empty = false
    page.on('request', async request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return request.continue()
      let data = {}
      if (path === '/api/auth/me') data = { activeRole: 'parent', availableRoles: ['student', 'parent'] }
      else if (path.endsWith('/task-summary-children')) data = [{ id: 8, name: '验收学习者', accessMode: 'shared_self' }]
      else if (path.endsWith('/practice-report')) {
        assert.match(path, /\/children\/8\//)
        if (fail) return request.respond({ status: 503, contentType: 'application/json', body: '{}' })
        data = empty ? { ...report, coverage: 'partial', summary: { practiced: 0, corrected: 0, needsPractice: 0, variantOnly: 0 }, items: [] } : report
      } else if (path.endsWith('/practice-report-guidance')) data = { status: 'unavailable' }
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) })
    })
    await mkdir('../artifacts/parent-report-602', { recursive: true })
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 1000 })
      await page.goto(`${base}/parent/dashboard`, { waitUntil: 'networkidle0' })
      await page.waitForSelector('.record')
      assert.equal(await page.$('.picker'), null)
      assert.equal(await page.$$eval('.record', items => items.length), 3)
      assert.match(await page.$eval('.guidance', el => el.textContent), /通用陪伴提示/)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.screenshot({ path: `../artifacts/parent-report-602/report-${width}.png`, fullPage: true })
    }
    fail = true
    await page.click('.refresh')
    await page.waitForSelector('[role="alert"]')
    assert.equal(await page.$('.numbers'), null)
    fail = false; empty = true
    await page.click('.refresh')
    await page.waitForSelector('.coverage')
    assert.equal(await page.$$eval('.record', items => items.length), 0)
    assert.match(await page.$eval('.records', el => el.textContent), /没有读取到/)
    empty = false
    await page.goto(`${base}/parent/report`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.record')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})
