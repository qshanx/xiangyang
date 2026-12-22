import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH
const inviteCode = 'ABCDEF0123456789ABCD'
const membership = { id: 71, name: '几何研习班', gradeName: '八年级', teacherName: '陈老师' }
const account = {
  username: 'class-demo', name: '体验同学', maskedPhone: null, createdAt: '2026-09-01T00:00:00.000Z',
  accountStateVersion: 'A'.repeat(43), avatarPreset: 'sun',
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:7', gradeName: '七年级', schoolName: '示范学校', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}

test('电脑端从头像菜单直达教学班和个人中心，退出后保留教师任务及接续入口', {
  skip: !baseUrl || !executablePath, timeout: 60_000,
}, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.setViewport({ width: 1366, height: 768 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let joined = false
  let tasks = []
  let failTasks = false
  let failClasses = false
  const firstTasks = Promise.withResolvers()
  const writes = []
  const session = { activeRole: 'student', availableRoles: ['student', 'parent'] }
  await page.setRequestInterception(true)
  page.on('request', req => {
    const path = decodeURIComponent(new URL(req.url()).pathname)
    if (!path.startsWith('/api/')) return void req.continue()
    const respond = (data, status = 200) => req.respond({
      status, contentType: 'application/json', body: JSON.stringify({ code: status, data }),
    })
    if (path === '/api/auth/login') return void respond({ ...session, accessToken: 'synthetic-class-login' })
    if (path === '/api/auth/me') return void respond(session)
    if (path === '/api/auth/active-role') {
      session.activeRole = JSON.parse(req.postData()).role
      return void respond(session)
    }
    if (path === '/api/student/dashboard') return void respond({
      profile: { name: account.name, gradeName: '七年级', greeting: '你好', learningGoal: '巩固几何知识' },
      summary: { totalPracticeQuestions: 0, weekStudyMinutes: 0, streakDays: 0 },
      quickEntries: { courses: { count: 0 }, practice: {}, teacherChat: {}, wrongBook: { count: 0 }, profile: {} },
      recentCourses: [],
    })
    if (path === '/api/student/today-learning') return void respond({
      planRef: 'learning-plan:1', localDate: '2026-09-25', timezone: 'Asia/Shanghai', version: 1,
      changeReason: 'initial', mainItem: null, optionalItems: [], coachAction: null,
    })
    if (path === '/api/student/account') return void respond(account)
    if (path === '/api/student/wrong-questions/summary') return void respond({
      pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false,
    })
    if (path === '/api/student/vocabulary/overview') return void respond({ scopes: [] })
    if (path === '/api/student/teaching-classes') {
      return void (failClasses ? respond(null, 503) : respond(joined ? [membership] : []))
    }
    if (path === '/api/student/teaching-class-tasks') {
      return void firstTasks.promise.then(() => failTasks ? respond(null, 503) : respond({ tasks, nextBeforeId: null }))
    }
    if (path.startsWith('/api/student/teaching-classes/') && req.method() === 'POST') {
      writes.push([path, JSON.parse(req.postData() || '{}')])
      if (path.endsWith('/leave')) {
        joined = false
        return void respond({ left: true })
      }
      if (path.endsWith('/join')) joined = true
      const { id, ...details } = membership
      return void respond({ ...details, classId: id, joined })
    }
    if (path === '/api/student/learning-tasks/daily-task:45/learning-round') {
      return void respond({ view: 'learning_round', round: null })
    }
    if (path === '/api/student/learning-tasks/daily-task:45/learning-round-preview') {
      const target = {
        contract: 'goal-contract.v1', kind: 'knowledge_point', source: 'teacher_task', lessonRef: 'lesson:21',
        courseRef: 'course:3', lessonTitle: '几何练习', knowledgePointRef: 'knowledge-point:8', knowledgePointTitle: tasks[0].title,
        contentRefs: ['knowledge-base:4'], completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
      }
      return void respond({
        view: 'learning_round_preview', target, goalVersion: 'a'.repeat(64), entryAssessment: { kind: 'first_learning' },
        knowledgePointCandidates: [{ knowledgePointRef: target.knowledgePointRef, title: target.knowledgePointTitle }],
        recommendedKnowledgePointRef: target.knowledgePointRef, primaryAction: { code: 'start_learning' },
        recoveryAction: { code: 'return_to_lesson', lessonRef: target.lessonRef },
      })
    }
    if (path === '/api/student/learning-materials') return void respond({ materials: [] })
    void respond([])
  })
  const click = selector => page.locator(selector).click()
  const visible = selector => page.waitForSelector(selector, { visible: true })
  const profile = '.learning-entry a[href="/student/my-classes"]'
  const rows = '[data-testid="student-class-task"]'

  await page.goto(baseUrl + '/student/join-class#invite=' + inviteCode)
  await visible('#login-account')
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/student/join-class')
  assert.ok(!page.url().includes(inviteCode))
  await page.type('#login-account', 'class-demo')
  await page.type('#login-password', 'synthetic')
  await click('.btn-login')
  await visible('#teaching-class-invite-code')
  assert.equal(await page.$eval('#teaching-class-invite-code', el => el.value), inviteCode)
  assert.deepEqual(writes, [])

  await click('.nav-item[href="/student/dashboard"]')
  await visible('.student-dashboard')
  await visible('.course-actions .button-primary')
  assert.ok(await page.$eval('.course-actions .button-primary', el => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  }), '首页操作出现时应能立即点击')
  const links = () => page.$$eval('.sidebar .nav-item', items => items.map(item => item.getAttribute('aria-label')))
  const menu = await links()
  const coachEntries = menu.includes('AI对话新版') ? ['学习教练', 'AI对话新版'] : ['学习教练']
  assert.deepEqual(menu, ['今日学习', '我的课程', ...coachEntries, '错题本', '测试中心', '成长档案', '个人中心'])
  t.diagnostic('邀请登录回跳保留邀请码，未自动加入。今日学习侧栏顺序通过')
  const shortcut = '.topbar .student-account-trigger'
  const entries = '.student-account-menu [role="menuitem"]'
  const checkMenu = async () => {
    await visible(entries)
    assert.deepEqual(await page.$$eval(entries, items => items.map(item => item.textContent.trim())), ['加入教学班', '我的教学班', '个人中心'])
  }
  assert.equal(await page.$('.topbar a[href="/student/join-class"]'), null)
  assert.ok(!await page.$eval('.topbar', el => el.innerText.includes('加入教学班')))
  for (const [width, height] of [[1366, 768], [1280, 720]]) {
    await page.setViewport({ width, height })
    await visible(shortcut)
    assert.equal(await page.$eval(shortcut, el => {
      const r = el.getBoundingClientRect()
      return r.left > innerWidth / 2 && r.right <= innerWidth && r.top >= 0 && r.bottom < 100 &&
        el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
    }), true)
  }
  await page.focus(shortcut)
  await page.keyboard.press('Enter')
  await checkMenu()
  await page.waitForFunction(() => document.activeElement?.matches('.account-join'))
  await page.keyboard.press('Escape')
  await page.waitForSelector(entries, { hidden: true })
  assert.ok(await page.$eval(shortcut, el => el === document.activeElement))
  await click('.topbar .user-avatar')
  await checkMenu()
  await click('.account-join')
  await visible('#teaching-class-invite-code')
  assert.equal(await page.$eval('#teaching-class-invite-code', el => el.value), '')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'teaching-class-invite-code')
  assert.deepEqual(writes, [])
  await click('.topbar .user-avatar')
  await click('.account-profile')
  await visible(profile)
  assert.ok(await page.$eval(profile, el => el.getBoundingClientRect().bottom < innerHeight))
  await click(profile)
  await visible('[aria-labelledby="active-classes-title"] .empty')
  await visible('[aria-labelledby="class-task-title"] .el-skeleton')
  assert.equal(await page.$('.class-empty'), null)
  firstTasks.resolve()
  await visible('.class-empty')
  assert.deepEqual(await links(), menu)
  assert.equal(await page.$('#class-task-title'), null)
  assert.equal(await page.$eval('.sidebar [aria-current="page"]', link => link.getAttribute('href')), '/student/profile')
  assert.equal(await page.$$eval('.student-page a[href="/student/join-class"]', items => items.length), 1)
  await click('.student-page a[href="/student/join-class"]')
  await visible('#teaching-class-invite-code')
  assert.equal(await page.$eval('#teaching-class-invite-code', el => el.value), '')
  await page.type('#teaching-class-invite-code', inviteCode.toLowerCase())
  await click('.join-card button')
  await visible('[data-testid="join-class-confirm"]')
  assert.equal(await page.$eval('#join-class-name', el => el.textContent), membership.name)
  assert.deepEqual(writes, [['/api/student/teaching-classes/invitation/preview', { code: inviteCode }]])
  await click('[data-testid="join-class-confirm"]')
  await visible('[data-testid="join-class-success"]')
  assert.deepEqual(writes[1], ['/api/student/teaching-classes/invitation/join', { code: inviteCode, classId: 71 }])
  assert.ok(await page.$('.student-page a[href="/student/my-classes"]'))
  await click('.topbar .user-name')
  await click('.account-classes')
  await visible('[data-testid="student-teaching-class"]')
  await page.reload()
  await visible('[data-testid="student-teaching-class"]')
  assert.equal(await page.$eval('[data-testid="student-teaching-class"] strong', el => el.textContent), membership.name)
  assert.ok(await page.$('.student-page a[href="/student/join-class"]'))
  assert.equal(await page.$('.class-empty'), null)

  t.diagnostic('桌面头像、个人中心、两项读取后合并空提示、手输预览、确认加入、刷新通过')
  tasks = ['pending', 'completed', 'closed'].map((status, i) => ({
    taskId: 45 + i, title: ['平行线的判定', '三角形的内角和', '角的度量'][i],
    status, scheduledFor: '2026-09-25T00:00:00.000Z', canContinue: status === 'pending',
  }))
  await click('[aria-labelledby="class-task-title"] button')
  await visible(rows)
  await click('[data-testid="student-teaching-class"] button')
  await click('.el-message-box .el-button--primary')
  await page.waitForFunction(() => document.body.innerText.includes('已退出') && !document.querySelector('[data-testid="student-teaching-class"]'))
  assert.equal(writes[2][0], '/api/student/teaching-classes/71/leave')
  failTasks = true
  await page.reload()
  await visible('[role="alert"] button')
  assert.equal(await page.$('.class-empty'), null)
  failTasks = false
  await click('[role="alert"] button')
  await visible(rows)
  const states = await page.$$eval(rows, items => items.map(item => item.querySelector('p').textContent))
  assert.deepEqual(states.map(state => state.split(' · ').at(-1)), ['待完成', '已完成', '已由教师关闭'])
  assert.equal(await page.$$eval(rows + ' button', buttons => buttons.length), 1)
  assert.equal(await page.$('.class-empty'), null)
  assert.equal(await page.$eval(rows + ' button', button => button.closest('li').querySelector('strong').textContent), tasks[0].title)
  await click(rows + ' button')
  await visible('[aria-label="教学班任务接续"] a')
  assert.equal(new URL(page.url()).searchParams.get('taskRef'), 'daily-task:45')
  await page.waitForFunction(title => {
    const panel = document.querySelector('.learning-round-panel')
    return panel?.textContent.includes(title) && panel.textContent.includes('开始本节学习')
  }, {}, tasks[0].title)
  await click('.chat-header .coach-account-link')
  await checkMenu()
  await page.keyboard.press('Escape')
  await page.waitForSelector(entries, { hidden: true })
  await click('[aria-label="教学班任务接续"] a')
  await visible(rows)
  t.diagnostic('退出后任务接口失败、重试及三档状态通过，只有未完成任务可继续，教练预览核对同一任务知识点后返回')
  await click('.topbar .user-name')
  await click('.account-profile')
  await visible(profile)
  failClasses = true
  await click(profile)
  await visible(rows)
  await visible('[aria-labelledby="active-classes-title"] [role="alert"] button')
  failClasses = false
  await click('[aria-labelledby="active-classes-title"] [role="alert"] button')
  await visible('[aria-labelledby="active-classes-title"] .empty')
  await visible(rows)
  await click('a[href="/student/profile"].class-back')
  await visible(profile)
  assert.equal(writes.length, 3)
  await page.select('.role-switcher select', 'parent')
  await visible('.parent-layout')
  assert.equal(await page.$('.topbar a[href="/student/profile"], .student-account-trigger'), null)
  await click('.topbar .logout-btn')
  await visible('#login-account')
  assert.deepEqual(errors, [])
  t.diagnostic('头像与姓名展开菜单、班级单独重试、返回个人中心、切换家长和退出通过')
})
