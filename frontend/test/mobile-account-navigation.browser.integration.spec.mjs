import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('手机课程返回来源目录，测试读取失败可重试且不显示空列表', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-return-test'))
    let listReads = 0
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = decodeURIComponent(new URL(r.url()).pathname)
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/test-center/tasks') {
        listReads++
        return void r.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '测试暂时无法读取' }) })
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/learning-courses/course:1' ? { schemaVersion: 1, course: { courseRef: 'course:1', name: '数学', subject: '数学', grade: '七年级', totalLessons: 1, completedLessons: 0, progress: 0, units: [{ unitRef: 'chapter:1', title: '第一章', type: 'chapter', durationMinutes: 20, isFree: true, lessons: [{ lessonRef: 'lesson:1', title: '有理数', type: 'lesson', durationMinutes: 20, isFree: true, completed: false, hasContent: true }] }] } }
        : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: 'ok', data, timestamp: '2026-09-27T00:00:00.000Z' }) })
    })
    await page.goto(`${base}/student/learning-courses/course:1`)
    await page.waitForSelector('button.lesson')
    await page.click('button.lesson')
    await page.waitForSelector('.course-coach [aria-label="返回课程"]')
    await page.click('.course-coach [aria-label="返回课程"]')
    await page.waitForFunction(() => location.pathname === '/student/learning-courses/course:1')
    await page.goto(`${base}/student/test-center`)
    await page.waitForSelector('.student-tests [role="alert"]')
    assert.equal(await page.$('.student-tests .tabs'), null)
    assert.equal(await page.$('.student-tests .paper-library'), null)
    await page.click('.student-tests .empty-state button')
    await page.waitForFunction(() => document.querySelector('.student-tests [role="alert"]')?.textContent.includes('测试暂时无法读取'))
    assert.equal(listReads, 2)
  } finally { await browser.close() }
})

test('游客错题登录返回保留错题入口', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 20000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 390, height: 844 })
    await page.goto(`${base}/login?homeCoach=wrong&role=student`)
    await page.waitForSelector('.back-link')
    await page.click('.back-link')
    await page.waitForFunction(() => location.pathname === '/' && new URLSearchParams(location.search).get('tab') === 'wrong')
  } finally { await browser.close() }
})

test('手机账号入口集中到我的，资料失败不阻断退出，桌面保留顶栏', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-account-test'))
    let activeRole = 'student'
    const switchedRoles = []
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/account') return void r.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '资料暂时不可用' }) })
      if (path === '/api/auth/active-role') {
        activeRole = JSON.parse(r.postData()).role
        switchedRoles.push(activeRole)
      }
      const data = ['/api/auth/me', '/api/auth/active-role'].includes(path) ? { activeRole, availableRoles: ['student', 'parent'] } : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const path of ['/student/mobile-tools', '/student/wrong-book']) {
      await page.goto(`${base}${path}`)
      await page.waitForSelector('.mobile-bottom-navigation, .mobile-bottom-nav', { visible: true })
      assert.equal(await page.evaluate(() => Array.from(document.querySelectorAll('.topbar')).some(e => e.getBoundingClientRect().height > 0)), false, '手机不显示全局账号栏')
      if (process.env.MOBILE_RELEASE_ARTIFACTS) {
        await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, { recursive: true })
        await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, `${path.split('/').pop()}-no-header.png`) })
      }
    }
    await page.goto(`${base}/student/profile`)
    await page.waitForSelector('[aria-label="手机账号设置"]', { visible: true })
    await page.waitForSelector('.state-panel', { visible: true })
    assert.equal(await page.$eval('[aria-label="手机账号设置"] select', e => e.value), 'student')
    if (process.env.MOBILE_RELEASE_ARTIFACTS) await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, 'mobile-profile-account.png') })
    await page.click('[aria-label="手机账号设置"] a')
    await page.waitForFunction(() => location.pathname === '/student/attention-center')
    await page.goto(`${base}/student/profile`)
    for (const width of [320, 390, 768]) {
      await page.setViewport({ width, height: 844 })
      await page.waitForSelector('[aria-label="手机账号设置"]', { visible: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    await page.setViewport({ width: 1440, height: 900 })
    await page.waitForSelector('.topbar', { visible: true })
    await page.waitForSelector('[aria-label="手机账号设置"]', { hidden: true })
    await page.setViewport({ width: 390, height: 844 })
    await page.select('[aria-label="手机账号设置"] select', 'parent')
    await page.waitForFunction(() => location.pathname === '/parent/dashboard')
    assert.deepEqual(switchedRoles, ['parent'])
    await page.waitForSelector('[aria-label="切换当前身份"]', { visible: true })
    await page.select('[aria-label="切换当前身份"]', 'student')
    await page.waitForFunction(() => location.pathname === '/student/dashboard')
    assert.deepEqual(switchedRoles, ['parent', 'student'])
    await page.goto(`${base}/student/profile`)
    await page.waitForSelector('[aria-label="手机账号设置"] button', { visible: true })
    await page.click('[aria-label="手机账号设置"] button')
    await page.waitForFunction(() => location.pathname === '/login' || document.querySelector('.install-shortcut-dismiss'))
    if (await page.$('.install-shortcut-dismiss')) await page.click('.install-shortcut-dismiss')
    await page.waitForFunction(() => location.pathname === '/login')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)
  } finally { await browser.close() }
})
