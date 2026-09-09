import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !executablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('自主学习搜索与游标续页：更多、失败重试、空态及授权失效', { skip, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  let nextStatus = 200
  const requests = []
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'local-course-browser-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return void request.continue()
      requests.push({ path: url.pathname, query: url.search, method: request.method() })
      let status = 200
      let data = []
      if (url.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (url.pathname === '/api/student/learning-entry') data = { schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: null }
      if (url.pathname === '/api/student/learning-courses') {
        const cursor = url.searchParams.get('cursor')
        const keyword = url.searchParams.get('keyword')
        if (cursor) status = nextStatus
        const ids = keyword === '不存在' ? [] : keyword ? [4] : cursor ? [4] : [1, 2, 3]
        data = { schemaVersion: 1, asOf: '2026-09-04T00:00:00.000Z', browseVersion: 'c'.repeat(64), items: ids.map(course), nextCursor: !keyword && !cursor ? 'next-page' : null }
      }
      void request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, message: status === 200 ? '操作成功' : '暂时不可用', data, timestamp: '2026-09-04T00:00:00.000Z' }) })
    })
    await page.goto(`${baseUrl}/student/learn`, { waitUntil: 'networkidle0' })
    assert.equal(await page.$$eval('.course-card', es => es.length), 3)
    assert.equal(requests.some(r => r.path === '/api/student/learning-entry'), false)
    assert.match(await page.$eval('.course-count', e => e.textContent), /还有更多/)
    nextStatus = 503
    await page.click('.course-more button')
    await page.waitForFunction(() => document.querySelector('.course-more')?.textContent.includes('重试加载更多'))
    assert.equal(await page.$$eval('.course-card', es => es.length), 3)
    nextStatus = 200
    await page.click('.course-more button')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 4)
    assert.equal(await page.$('.course-more'), null)
    assert.ok(requests.some(r => r.query.includes('cursor=next-page')))
    await page.type('input[type="search"]', '数学')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 1)
    assert.ok(requests.some(r => r.query.includes('keyword=')))
    assert.match(await page.$eval('.course-card', e => e.textContent), /数学4/)
    const progress = await page.$eval('[role="progressbar"]', e => e.getAttribute('aria-valuenow'))
    assert.equal(progress, '25')
    await page.$eval('input[type="search"]', e => { e.value = '不存在'; e.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.focus('input[type="search"]')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('没有找到匹配课程'))
    await page.click('.course-search .text-button')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 3)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/self-learning-mobile-fixture.png` })
    nextStatus = 403
    await page.click('.course-more button')
    await page.waitForFunction(() => document.body.innerText.includes('课程暂时无法加载'))
    assert.equal(await page.$$eval('.course-card', es => es.length), 0)
    assert.ok(requests.every(r => r.method === 'GET'))
  } finally { await browser.close() }
})

function course(id) {
  return { courseRef: `course:${id}`, safeTitle: `数学${id}`, subjectRef: 'subject:2', safeSubjectName: '数学', gradeRef: 'grade:1', safeGradeName: '初一', totalLessons: 12, completedLessons: 3, progressPercent: 25, lastCompletedAt: '2026-09-03T00:00:00.000Z', nextLessonRef: 'lesson:21', nextLessonTitle: '有理数' }
}
