import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

test('学生侧栏选中项保持完整内缩，不使用贴边的单侧强调条', { skip: skipReason, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({
    executablePath: chromeExecutablePath,
    headless: true,
    args: ['--no-sandbox'],
  })

  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1074, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'student-sidebar-selection-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request))

    await page.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.nav-item.router-link-active', { timeout: 15_000 })

    const selection = await page.$eval('.nav-item.router-link-active', element => {
      const sidebar = element.closest('.sidebar')
      if (!sidebar) throw new Error('student sidebar not found')
      const itemRect = element.getBoundingClientRect()
      const sidebarRect = sidebar.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        leftInset: itemRect.left - sidebarRect.left,
        rightInset: sidebarRect.right - itemRect.right,
        boxShadow: style.boxShadow,
        borderWidths: [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth],
      }
    })

    assert.equal(selection.leftInset >= 12, true)
    assert.equal(selection.rightInset >= 12, true)
    assert.equal(selection.boxShadow, 'none')
    assert.deepEqual(selection.borderWidths, ['1px', '1px', '1px', '1px'])
  } finally {
    if (browser.connected) await browser.close()
  }
})

async function mockApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()

  let data = []
  if (url.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (url.pathname === '/api/student/account') {
    data = {
      username: 'student1',
      name: '小满',
      maskedPhone: '138****8000',
      createdAt: '2026-08-01T08:00:00.000Z',
      accountStateVersion: 'A'.repeat(43),
      capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
      enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
    }
  }

  return request.respond({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, message: '操作成功', data, timestamp: '2026-09-04T00:00:00.000Z' }),
  })
}
