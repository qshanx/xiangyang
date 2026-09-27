import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('手机我的普通信息一屏显示，学籍和设置按需打开', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 700 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'compact-profile-test'))
    let passwordWrites = 0
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path === '/api/student/account/password') {
        passwordWrites++
        return void r.respond({ status: passwordWrites === 1 ? 503 : 200, contentType: 'application/json', body: JSON.stringify(passwordWrites === 1 ? { message: '暂时无法修改' } : { code: 200, data: {} }) })
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student', 'parent'] }
        : path === '/api/student/account' ? {
          username: 'student1', name: '小满', maskedPhone: '138****0000', createdAt: '2026-08-01T00:00:00.000Z', accountStateVersion: 'A'.repeat(43), avatarPreset: 'sun',
          capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
          enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级', schoolName: 'Beijing实验', enrollmentDate: '2026-09-01T00:00:00.000Z', viewVersion: 'B'.repeat(43) },
        } : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/profile`)
    await page.waitForSelector('.account-heading h2')
    assert.equal(await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('[aria-label="学习入口"] a')).map(e => e.getBoundingClientRect())
      const logout = Array.from(document.querySelectorAll('button')).find(e => e.textContent.trim().startsWith('退出登录')).getBoundingClientRect()
      return links.every(r => Math.abs(r.top - links[0].top) < 2) && logout.bottom < document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top
    }), true, '学习入口横排且退出首屏可见')
    await page.click('[aria-label="查看学籍信息"]')
    await page.waitForSelector('.el-drawer .enrollment-grid', { visible: true })
    assert.match(await page.$eval('.el-drawer', e => e.textContent), /Beijing实验/)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '查看学籍信息')
    await page.waitForSelector('.el-overlay', { hidden: true })
    await page.click('[aria-label="选择界面风格"]')
    await page.waitForSelector('.el-drawer [data-theme-option="smart-blue"]', { visible: true })
    await page.click('.el-drawer [data-theme-option="smart-blue"]')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '选择界面风格')
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    assert.match(await page.$eval('[aria-label="选择界面风格"]', e => e.textContent), /智能少年蓝/)
    await page.click('[aria-label="选择界面风格"]')
    await page.waitForSelector('.el-drawer [data-theme-option="garden"]', { visible: true })
    await page.click('.el-drawer [data-theme-option="garden"]')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.click('.mobile-account-settings h1')
    for (const width of [320, 390]) {
      await page.setViewport({ width, height: 700 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    if (process.env.MOBILE_RELEASE_ARTIFACTS) {
      await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, { recursive: true })
      await page.screenshot({ path: join(process.env.MOBILE_RELEASE_ARTIFACTS, 'profile-compact.png') })
    }
    await page.click('.edit-profile-button')
    await page.waitForSelector('.student-garden-drawer .info-grid', { visible: true })
    assert.match(await page.$eval('.student-garden-drawer', e => e.textContent), /用户名student1/)
    assert.match(await page.$eval('.student-garden-drawer', e => e.textContent), /注册日期/)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.click('button[aria-label="修改密码"]')
    await page.waitForSelector('#old-password', { visible: true })
    await page.type('#old-password', 'old-password1')
    await page.type('#new-password', 'new-password2')
    await page.type('#confirm-password', 'new-password2')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.el-message-box', { visible: true })
    await page.click('.el-message-box__btns button:first-child')
    await page.waitForSelector('.el-message-box', { hidden: true })
    assert.equal(await page.$eval('#new-password', e => e.value), 'new-password2')
    await page.click('.password-form button')
    await page.waitForSelector('.password-form .form-error', { visible: true })
    assert.equal(await page.$eval('#new-password', e => e.value), 'new-password2', '失败保留输入')
    await page.click('.password-form button')
    await page.waitForFunction(() => location.pathname === '/login')
    assert.equal(passwordWrites, 2)
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)
  } finally { await browser.close() }
})

test('相邻课时保留返回目录但不继承上一课时的计划任务', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 20000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'lesson-context-test'))
    const completedTasks = [], records = []
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (path.endsWith('/complete')) completedTasks.push(path)
      if (path === '/api/student/study-records') records.push(JSON.parse(r.postData()))
      const id = Number(path.match(/^\/api\/student\/lessons\/(\d+)$/)?.[1])
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : id ? { id, lessonRef: `lesson:${id}`, courseId: 1, title: `课时${id}`, content: '课文内容', completed: false, nextLesson: id === 1 ? { id: 2, title: '课时2', index: 2 } : null }
        : {}
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${base}/student/lesson/1?view=content&from=today&planTaskRef=daily-task:123&taskRef=old-task&returnTo=%2Fstudent%2Flearning-courses%2Fcourse%3A1`)
    await page.waitForSelector('.lesson-nav .next-btn')
    await page.click('.lesson-nav .next-btn')
    await page.waitForFunction(() => document.querySelector('.lesson-header h2')?.textContent === '课时2')
    await page.click('.lesson-actions > .action-btn.primary')
    await page.waitForSelector('.lesson-actions .result-bar')
    assert.deepEqual(records.map(record => record.lessonId), [2])
    assert.deepEqual(completedTasks, [], '完成B不能完成A的今日任务')
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { returnTo: '/student/learning-courses/course:1', view: 'content' })
    await page.goto(`${base}/student/lesson/1?view=content&planTaskRef=daily-task:123`)
    await page.waitForFunction(() => document.querySelector('.lesson-header h2')?.textContent === '课时1')
    await page.click('.lesson-actions > .action-btn.primary')
    await page.waitForSelector('.lesson-actions .result-bar')
    assert.deepEqual(completedTasks, ['/api/student/daily-tasks/123/complete'], '原课时仍可完成自己的今日任务')
  } finally { await browser.close() }
})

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
    await page.waitForSelector('.mobile-profile-logout', { visible: true })
    await page.click('.mobile-profile-logout')
    await page.waitForSelector('.el-message-box', { visible: true })
    await page.click('.el-message-box__btns button:first-child')
    await page.waitForSelector('.el-message-box', { hidden: true })
    assert.equal(new URL(page.url()).pathname, '/student/profile')
    assert.notEqual(await page.evaluate(() => localStorage.getItem('xy-token')), null)
    await page.click('.mobile-profile-logout')
    await page.waitForSelector('.el-message-box', { visible: true })
    await page.click('.el-message-box__btns button:last-child')
    await page.waitForFunction(() => location.pathname === '/login' || document.querySelector('.install-shortcut-dismiss'))
    if (await page.$('.install-shortcut-dismiss')) await page.click('.install-shortcut-dismiss')
    await page.waitForFunction(() => location.pathname === '/login')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)
  } finally { await browser.close() }
})
