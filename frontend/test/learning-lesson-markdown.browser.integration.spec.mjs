import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const account = {
  username: 'student1', name: '小明', maskedPhone: '138****8000', createdAt: '2026-08-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43),
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}

test('learning lesson displays Markdown structure without raw authoring markers', { skip: skipReason, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-lesson-markdown-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request))

    await page.goto(`${baseUrl}/student/learning-lessons/${encodeURIComponent('lesson:407')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('article.content h3', { timeout: 15_000 })

    assert.equal(await page.$eval('article.content h3', element => element.textContent), '学习目标')
    assert.equal(await page.$eval('article.content strong', element => element.textContent), '基因工程')
    assert.equal(await page.$eval('article.content hr', element => element.tagName), 'HR')
    assert.equal(await page.$eval('article.content', element => element.textContent.includes('###') || element.textContent.includes('**')), false)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/learning-lesson-markdown.png`, fullPage: true })
  } finally {
    if (browser.connected) await browser.close()
  }
})

async function mockApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()

  let data = []
  if (url.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (url.pathname === '/api/student/account') data = account
  else if (url.pathname === '/api/student/learning-lessons/lesson%3A407') {
    data = {
      schemaVersion: 1,
      lesson: {
        lessonRef: 'lesson:407', courseRef: 'course:8', title: '基因工程', courseName: '生物', chapterTitle: '第一章', durationMinutes: 15,
        content: '---\n\n### 学习目标\n\n**基因工程**需要三种核心工具。', completed: false,
        lessonSourceVersion: 'a'.repeat(64), progressVersion: 'b'.repeat(64), progress: { totalLessons: 2, completedLessons: 0, percent: 0 },
      },
    }
  }

  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data, timestamp: '2026-09-03T00:00:00.000Z' }) })
}
