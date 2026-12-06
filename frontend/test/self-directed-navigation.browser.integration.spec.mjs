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
    await page.setViewport({ width: 1440, height: 900 })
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

    for (const viewport of [{ width: 1440, height: 900 }]) {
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

for (const width of [1440, 390]) {
  test(`从第 2 页的课程目录返回原书架（${width}px）`, { skip, timeout: 30_000 }, async () => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    page.setDefaultTimeout(5_000)
    const evidence = process.env.COURSE_SHELF_EVIDENCE
    let recording
    const shelf = '/student/learn'
    const list = '/student/learning-courses'
    const courses = Array.from({ length: 15 }, (_, index) => ({
      ...course(index + 1), gradeRef: index < 14 ? 'grade:7' : 'grade:8', safeGradeName: index < 14 ? '七年级' : '八年级',
    }))
    const selectedPage = 'button[aria-label="第 2 页"][aria-current="page"]'
    const backButton = 'button[aria-label="返回课程"]'
    const scrollPosition = () => page.$eval('.self-directed-page', root => {
      for (let host = root.parentElement; host && host !== document.body; host = host.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(host).overflowY) && host.scrollHeight > host.clientHeight) return host.scrollTop
      }
      return window.scrollY
    })
    try {
      await page.setViewport({ width, height: width === 390 ? 700 : 520 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'local-course-browser-fixture'))
      await page.setRequestInterception(true)
      page.on('request', request => {
        const url = new URL(request.url())
        if (!url.pathname.startsWith('/api/')) return void request.continue()
        let data = []
        if (url.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (url.pathname === '/api/student/account') data = {
          username: 'synthetic-shelf', name: '合成学生', maskedPhone: '138****8000', createdAt: '2026-09-19T00:00:00.000Z',
          accountStateVersion: 'A'.repeat(43), capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
          enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '八年级', schoolName: '合成学校', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
        }
        if (url.pathname === '/api/student/learning-entry') data = {
          schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: {
            courseRef: 'course:8', lessonRef: 'lesson:21', progress: { totalLessons: 12, completedLessons: 3, percent: 25 },
            lessonSourceVersion: 'a'.repeat(64), continuationVersion: 'b'.repeat(64),
          },
        }
        if (url.pathname === '/api' + list) data = {
          schemaVersion: 1, asOf: '2026-09-19T00:00:00.000Z', browseVersion: 'c'.repeat(64), items: courses, nextCursor: null,
        }
        if (url.pathname.startsWith('/api' + list + '/')) {
          const item = courses.find(candidate => candidate.courseRef === decodeURIComponent(url.pathname.split('/').at(-1)))
          if (item) data = { schemaVersion: 1, course: {
            courseRef: item.courseRef, name: item.safeTitle, subject: item.safeSubjectName, grade: item.safeGradeName,
            totalLessons: item.totalLessons, completedLessons: item.completedLessons, progress: item.progressPercent, units: [],
          } }
        }
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data, timestamp: '2026-09-19T00:00:00.000Z' }) })
      })
      await page.goto(baseUrl + shelf, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.course-card')
      if (evidence) recording = await page.screencast({ path: `${evidence}/shelf-return-${width}.webm`, ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg' })
      await page.select('.grade-select select', 'grade:七年级')
      await page.select('.status-select select', 'in_progress')
      await page.type('.course-search input', '课程')
      await page.keyboard.press('Enter')
      await page.click('button[aria-label="下一页"]')
      await page.waitForSelector(selectedPage)
      const firstTitle = await page.$eval('.course-card h3', heading => heading.textContent)
      const openButton = `.course-link[aria-label="查看章节：${firstTitle}"]`
      await page.$eval(openButton, button => button.scrollIntoView({ block: 'center' }))
      const before = await scrollPosition()
      assert.ok(before > 0, 'starts from a nonzero shelf scroll position')
      await page.click(openButton)
      await page.waitForSelector('.garden-course-hero')
      assert.equal(await page.$eval('.garden-course-hero h1', heading => heading.textContent), firstTitle)
      if (width === 390) {
        assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key =>
          key.startsWith('xy-course-shelf:v1:') && JSON.parse(localStorage.getItem(key)).view.page === 2)), true)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await page.waitForSelector('.garden-course-hero')
      }
      if (evidence) await new Promise(resolve => setTimeout(resolve, 700))
      await page.click(backButton)
      await page.waitForFunction(() => !document.querySelector('.garden-course-detail'))
      assert.equal(new URL(page.url()).pathname, shelf, 'directory returns to the shelf it was opened from')
      await page.waitForSelector(selectedPage)
      await page.waitForFunction(() => {
        const root = document.querySelector('.self-directed-page')
        for (let host = root?.parentElement; host && host !== document.body; host = host.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(host).overflowY) && host.scrollHeight > host.clientHeight) return host.scrollTop > 0
        }
        return window.scrollY > 0
      })
      assert.ok(Math.abs(await scrollPosition() - before) <= 2, 'restores the actual scroll position')
      assert.equal(await page.$eval('.grade-select select', input => input.value), 'grade:七年级')
      assert.equal(await page.$eval('.status-select select', input => input.value), 'in_progress')
      assert.equal(await page.$eval('.course-search input', input => input.value), '课程')
      assert.equal(await page.$eval('.course-card h3', heading => heading.textContent), firstTitle)
      if (evidence) {
        await page.screenshot({ path: `${evidence}/shelf-return-${width}.png` })
        await new Promise(resolve => setTimeout(resolve, 900))
        await recording.stop()
        recording = undefined
      }
      const details = baseUrl + list + '/course:8'
      await page.goto(details, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.garden-course-hero')
      await page.click(backButton)
      await page.waitForSelector('.garden-course-list .card button')
      await page.click('.garden-course-list .card button')
      await page.waitForSelector('.garden-course-hero')
      await page.click(backButton)
      await page.waitForSelector('.garden-course-list')
      assert.equal(new URL(page.url()).pathname, list)
      await page.goto(baseUrl + shelf, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.continue-card button')
      await page.click('.continue-card button')
      await page.waitForFunction(() => decodeURIComponent(location.pathname).endsWith('/lesson:21/five-step'))
    } catch (error) {
      const state = await page.evaluate(() => ({ path: location.pathname, summary: document.body.innerText.slice(0, 350) }))
      console.error(`书架 ${width}px: ${JSON.stringify(state)}`)
      if (evidence) await page.screenshot({ path: `${evidence}/shelf-return-${width}-failure.png` })
      throw error
    } finally {
      await recording?.stop()
      await browser.close()
    }
  })
}
