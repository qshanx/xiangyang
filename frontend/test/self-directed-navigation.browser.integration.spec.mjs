import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !executablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('自主学习课程书架：完整游标集合、组合筛选、分页、响应式及授权失效', { skip, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  let catalogueStatus = 200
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
      if (url.pathname === '/api/student/learning-entry') {
        data = { schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: null }
      }
      if (url.pathname === '/api/student/learning-courses') {
        status = catalogueStatus
        const cursor = url.searchParams.get('cursor')
        const ids = cursor ? [7, 8, 9] : [1, 2, 3, 4, 5, 6]
        data = {
          schemaVersion: 1,
          asOf: '2026-09-19T00:00:00.000Z',
          browseVersion: 'c'.repeat(64),
          items: ids.map(course),
          nextCursor: !cursor && status === 200 ? 'next-page' : null,
        }
      }
      void request.respond({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ code: status, message: status === 200 ? '操作成功' : '无权访问', data, timestamp: '2026-09-19T00:00:00.000Z' }),
      })
    })

    await page.goto(`${baseUrl}/student/learn`, { waitUntil: 'networkidle0' })
    assert.equal(await page.$$eval('.course-card', elements => elements.length), 6)
    assert.match(await page.$eval('.pagination', element => element.textContent), /显示 1–6 门，共 9 门/)
    assert.deepEqual(
      await page.$$eval('.grade-select option', options => options.map(option => option.textContent)),
      ['全部年级', '七年级', '八年级'],
    )
    assert.ok(requests.some(request => request.path === '/api/student/learning-entry'))
    const catalogueRequests = requests.filter(request => request.path === '/api/student/learning-courses')
    assert.equal(catalogueRequests.length, 2)
    assert.ok(catalogueRequests.every(request => request.query.includes('limit=50')))
    assert.ok(catalogueRequests.some(request => request.query.includes('cursor=next-page')))

    await page.select('.grade-select select', 'grade:八年级')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 2)
    assert.match(await page.$eval('.course-grid', element => element.textContent), /课程 8/)
    await page.click('.section-heading .text-button')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 6)

    await page.click('button[aria-label="下一页"]')
    await page.waitForFunction(() => document.querySelector('.pagination')?.textContent.includes('显示 7–9 门'))
    assert.equal(await page.$$eval('.course-card', elements => elements.length), 3)
    await new Promise(resolve => setTimeout(resolve, 100))

    const readsBeforeSearch = requests.filter(request => request.path === '/api/student/learning-courses').length
    await page.type('.course-search input[type="search"]', '8')
    assert.equal(await page.$eval('.course-search input[type="search"]', input => input.value), '8')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 1, { timeout: 3_000 })
    assert.match(await page.$eval('.course-card', element => element.textContent), /课程 8/)
    assert.equal(
      requests.filter(request => request.path === '/api/student/learning-courses').length,
      readsBeforeSearch,
      JSON.stringify(requests.filter(request => request.path === '/api/student/learning-courses')),
    )

    await page.click('.course-search .text-button')
    await page.select('.status-select select', 'completed')
    await page.waitForFunction(() => document.querySelectorAll('.course-card').length === 1)
    assert.match(await page.$eval('.course-card', element => element.textContent), /课程 2/)

    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
      await page.setViewport(viewport)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    assert.ok(requests.every(request => request.method === 'GET'))

    catalogueStatus = 403
    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForFunction(() => document.body.innerText.includes('课程暂时无法加载'))
    assert.equal(await page.$$eval('.course-card', elements => elements.length), 0)
  } finally {
    await browser.close()
  }
})

function course(id) {
  const totalLessons = 12
  const completedLessons = id === 1 ? 0 : id === 2 ? totalLessons : 3
  return {
    courseRef: `course:${id}`,
    safeTitle: `课程 ${id}`,
    subjectRef: id % 2 === 0 ? 'subject:2' : 'subject:1',
    safeSubjectName: id % 2 === 0 ? '英语' : '数学',
    gradeRef: id >= 8 ? 'grade:8' : 'grade:7',
    safeGradeName: id >= 8 ? '八年级' : '七年级',
    totalLessons,
    completedLessons,
    progressPercent: Math.round(completedLessons / totalLessons * 100),
    lastCompletedAt: completedLessons ? '2026-09-18T00:00:00.000Z' : null,
    nextLessonRef: completedLessons === totalLessons ? null : `lesson:${id}`,
    nextLessonTitle: completedLessons === totalLessons ? null : `第 ${id} 课`,
  }
}
