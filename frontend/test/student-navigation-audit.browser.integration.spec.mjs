import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !executablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false
const screenshots = process.env.UI_AUDIT_SCREENSHOT_DIR

test('学生首页交互审查回归（本地浏览器 + 确定性接口夹具）', { skip, timeout: 90_000 }, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  let practiceCount = 0
  let dashboardReads = 0
  let planFailed = false
  const writes = []
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'local-ui-audit-fixture'))
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    if (request.method() !== 'GET') writes.push(path)
    if (path === '/api/student/dashboard') dashboardReads++
    const failed = planFailed && path === '/api/student/today-learning'
    void request.respond({ status: failed ? 503 : 200, contentType: 'application/json', body: JSON.stringify({
      code: failed ? 503 : 200, message: failed ? '暂时不可用' : '操作成功', data: fixture(path, practiceCount),
    }) })
  })
  async function load(width = 1440) {
    await page.setViewport({ width, height: width < 769 ? 844 : 1000 })
    await page.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.student-dashboard .today-learning')
  }
  async function capture(name) {
    if (!screenshots) return
    await mkdir(screenshots, { recursive: true })
    await page.screenshot({ path: `${screenshots}/${name}.png` })
  }
  async function menuOpen() {
    await page.click('.collapse-btn')
    await page.waitForFunction(() => document.activeElement?.classList.contains('sidebar-close'))
    await page.waitForFunction(() => Math.abs(document.querySelector('.sidebar').getBoundingClientRect().left) < .1)
  }
  try {
    await t.test('当前页是链接，有唯一 aria-current，深色选中文字达到 4.5:1', async () => {
      await load()
      const current = await page.$eval('.nav-item[aria-current="page"]', e => ({ tag: e.tagName, href: e.getAttribute('href'), color: getComputedStyle(e).color, background: getComputedStyle(e).backgroundColor }))
      assert.equal(current.tag, 'A')
      assert.equal(current.href, '/student/dashboard')
      assert.equal(await page.$$eval('.nav-item[aria-current="page"]', es => es.length), 1)
      const foreground = current.color.match(/[\d.]+/g).map(Number)
      const [r, g, b, alpha = 1] = current.background.match(/[\d.]+/g).map(Number)
      const background = [r, g, b].map(n => n * alpha + 255 * (1 - alpha))
      const ratio = contrast(foreground, background)
      assert.ok(ratio >= 4.5, `actual contrast ${ratio}`)
      t.diagnostic(`选中菜单实测对比度 ${ratio.toFixed(2)}:1`)
      await capture('01-desktop-fixed')
    })

    await t.test('收起后不裁字，图标居中且仍有名称和焦点提示', async () => {
      await page.click('.collapse-btn')
      await page.waitForFunction(() => document.querySelector('.sidebar').getBoundingClientRect().width <= 64)
      const rail = await page.$eval('.sidebar', e => {
        const side = e.getBoundingClientRect()
        return [...e.querySelectorAll('.nav-item')].map(item => {
          const icon = item.querySelector('.nav-icon').getBoundingClientRect()
          const label = item.querySelector('.nav-label')
          return { name: item.getAttribute('aria-label'), width: label.getBoundingClientRect().width, left: icon.left >= side.left, right: icon.right <= side.right, centered: Math.abs((icon.left + icon.right) / 2 - (side.left + side.right) / 2) < 2 }
        })
      })
      assert.ok(rail.every(item => item.name && item.width <= 1 && item.left && item.right && item.centered))
      await page.focus('.nav-item[aria-label="我的课程"]')
      await page.waitForFunction(() => [...document.querySelectorAll('[role="tooltip"]')].some(e => e.textContent === '我的课程' && e.getBoundingClientRect().width > 0))
      await page.focus('.collapse-btn')
      await capture('02-collapsed-fixed')
    })

    await t.test('零练习不渲染默认分数或评价；手机任务先于统计且主动作在首屏', async () => {
      await load(390)
      assert.equal(await page.$('.score-ring'), null)
      assert.match(await page.$eval('.score-empty', e => e.textContent), /待生成/)
      assert.doesNotMatch(await page.$eval('.student-dashboard', e => e.textContent), /需要加强学习/)
      const layout = await page.evaluate(() => {
        const plan = document.querySelector('.current-item')
        const stats = document.querySelector('.stats-row')
        return { buttonBottom: plan.querySelector('button').getBoundingClientRect().bottom, beforeStats: !!(plan.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING), overflow: document.documentElement.scrollWidth > innerWidth }
      })
      assert.ok(layout.beforeStats)
      assert.ok(layout.buttonBottom <= 844, `primary action bottom ${layout.buttonBottom}`)
      assert.equal(layout.overflow, false)
      await capture('03-mobile-fixed')
    })

    await t.test('抽屉隔离背景，Tab/Shift+Tab 循环，Escape/关闭按钮/遮罩归还焦点', async () => {
      await menuOpen()
      assert.equal(await page.$eval('.main-area', e => e.inert), true)
      assert.equal(await page.$eval('.collapse-btn', e => e.getAttribute('aria-expanded')), 'true')
      await page.keyboard.down('Shift')
      await page.keyboard.press('Tab')
      await page.keyboard.up('Shift')
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains('student-account-link')), true)
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), '关闭导航')
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab')
        assert.ok(await page.evaluate(() => !!document.activeElement.closest('.sidebar')))
      }
      await capture('04-mobile-menu-fixed')
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => document.activeElement?.classList.contains('collapse-btn'))
      assert.equal(await page.$eval('.main-area', e => e.inert), false)
      assert.equal(await page.$eval('.sidebar', e => e.inert), true)
      await menuOpen()
      await page.click('.sidebar-close')
      await page.waitForFunction(() => document.activeElement?.classList.contains('collapse-btn'))
      await menuOpen()
      await page.mouse.click(380, 400)
      await page.waitForFunction(() => document.activeElement?.classList.contains('collapse-btn'))
    })

    await t.test('重复点击当前导航仍重置，关闭抽屉且地址不泄漏重置参数', async () => {
      await menuOpen()
      const before = dashboardReads
      await page.click('.nav-item[aria-current="page"]')
      await page.waitForFunction(() => document.querySelector('.sidebar').inert)
      await page.waitForNetworkIdle()
      assert.ok(dashboardReads > before)
      assert.equal(new URL(page.url()).search, '')
    })

    await t.test('有练习保留接口指数，320/768/1024 宽度无横向溢出', async () => {
      practiceCount = 3
      for (const width of [320, 768, 1024]) {
        await load(width)
        assert.equal(await page.$eval('.score-ring i', e => e.textContent), '72')
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      }
      await load(390)
      await capture('05-mobile-with-records')
    })

    await t.test('计划失败仍显示重试，重试恢复且不写学习事实', async () => {
      planFailed = true
      await load(390)
      assert.match(await page.$eval('.today-learning .state .quiet', e => e.textContent), /重试/)
      planFailed = false
      await page.click('.today-learning .state .quiet')
      await page.waitForSelector('.current-item')
      assert.deepEqual(writes, [])
      assert.deepEqual(pageErrors, [])
    })
  } finally {
    await browser.close()
  }
})

function contrast(a, b) {
  const luminance = rgb => rgb.map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4).reduce((s, n, i) => s + n * [.2126, .7152, .0722][i], 0)
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + .05) / (darker + .05)
}

function fixture(path, practiceCount) {
  if (path === '/api/auth/me') return { activeRole: 'student', availableRoles: ['student'] }
  if (path === '/api/student/dashboard') return {
    profile: { name: '小满', gradeName: '七年级', greeting: '早上好', learningGoal: '今天先完成一个学习闭环，把它变成你的新掌握点。' },
    summary: { learningIndex: practiceCount ? 72 : 50, learningIndexText: practiceCount ? '学习状态良好' : '需要加强学习', totalPracticeQuestions: practiceCount, accuracy: practiceCount ? 80 : 0, weekStudyMinutes: 0, streakDays: 0 },
    quickEntries: { courses: { count: 0, badge: '去选课' }, practice: { badge: '今日0题' }, teacherChat: { count: 0 }, wrongBook: { count: 0 }, profile: { completionRate: 50 } },
    recentCourses: [],
  }
  if (path === '/api/student/learning-insight') return { learnerRef: 'student:1', status: 'insufficient_data', freshness: 'current', knowledgePoints: [] }
  if (path === '/api/student/family-agreements') return { agreements: [] }
  if (path === '/api/student/today-learning') return {
    planRef: 'learning-plan:9', localDate: '2026-09-04', timezone: 'Asia/Shanghai', version: 1, changeReason: 'urgent_teacher_task', coachAction: null, optionalItems: [],
    mainItem: { itemRef: 'plan-item:41', candidateKey: 'course:12', sourceType: 'course_next_lesson', title: '继续学习：了解二十四节气', description: '当前课程的下一课', scheduledFor: null, priorityTier: 2, priorityReason: '系统按学习进度安排', role: 'main', action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:12' } } },
  }
  return []
}
