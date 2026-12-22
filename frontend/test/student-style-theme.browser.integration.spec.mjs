import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const account = {
  username: 'student1',
  name: '小满',
  maskedPhone: '138****8000',
  createdAt: '2026-08-01T00:00:00.000Z',
  accountStateVersion: 'A'.repeat(43),
  avatarPreset: 'sun',
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: {
    status: 'available',
    gradeRef: 'grade:8',
    gradeName: '初二',
    schoolName: '向阳中学',
    enrollmentDate: null,
    viewVersion: 'B'.repeat(43),
  },
}

test('电脑端未选择时默认蓝色，显式选择绿或蓝后跨页面和刷新保持', { skip, timeout: 45_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 1000 })
  await page.evaluateOnNewDocument(() => {
    if (location.pathname !== '/login') localStorage.setItem('xy-token', 'student-theme-test')
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return
      const root = document.querySelector('#app:empty')
      if (root) window.studentEntryBackground = getComputedStyle(root).backgroundColor
    })
  })
  await page.setRequestInterception(true)
  page.on('request', request => void mockApi(request))

  try {
    await page.goto(`${baseUrl}/student/profile`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.profile-page .style-theme-options')

    const accessibility = await page.accessibility.snapshot({ interestingOnly: false })
    const regionNames = []
    const collectRegions = node => {
      if (node.role === 'region') regionNames.push(node.name)
      for (const child of node.children || []) collectRegions(child)
    }
    collectRegions(accessibility)
    for (const name of ['学籍信息', '界面风格']) {
      assert.ok(regionNames.includes(name), `桌面读屏应能按名称找到${name}区域`)
    }

    assert.equal(await page.evaluate(() => window.studentEntryBackground), 'rgb(255, 255, 255)', '学生路由挂载前不闪过全局绿色底')
    const initial = await readThemeState(page)
    assert.equal(initial.theme, 'smart-blue')
    assert.equal(initial.selected, 'smart-blue')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-student-style-theme')), null)
    await page.click('[data-theme-option="garden"]')
    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForSelector('.profile-page .style-theme-options')
    const garden = await readThemeState(page)
    assert.equal(garden.theme, 'garden')
    assert.equal(garden.primary, '#f3b544')
    assert.equal(garden.secondary, '#3f7a45')
    assert.equal(garden.selected, 'garden')
    await checkAccountMenu(page, 'garden', ['rgb(57, 123, 62)', 'rgb(223, 230, 221)', 'rgb(233, 238, 231)'])

    await page.click('[data-theme-option="smart-blue"]')
    await page.waitForFunction(() => document.querySelector('.app-main-layout')?.getAttribute('data-student-style') === 'smart-blue')
    const blue = await readThemeState(page)
    assert.equal(blue.primary, '#1565c0')
    assert.equal(blue.selected, 'smart-blue')
    await checkAccountMenu(page, 'smart-blue', ['rgb(21, 101, 192)', 'rgb(215, 227, 240)', 'rgb(229, 237, 246)'])
    assert.deepEqual(blue.geometry, garden.geometry, 'theme selection must not change profile geometry')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-student-style-theme')), 'smart-blue')

    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForSelector('.profile-page .style-theme-options')
    assert.equal((await readThemeState(page)).theme, 'smart-blue')

    await page.click('.edit-profile-button')
    await page.waitForSelector('.student-garden-drawer.student-style-smart-blue .drawer-footer .primary')
    assert.equal(
      await page.$eval('.student-garden-drawer .drawer-footer .primary', element => getComputedStyle(element).backgroundColor),
      'rgb(21, 101, 192)',
    )

    await page.evaluate(() => localStorage.setItem('xy-student-style-theme', 'garden'))
    await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ai-teacher-page .send-btn')
    const gardenCoach = await readCoachState(page)
    assert.equal(gardenCoach.theme, 'garden')
    assert.equal(gardenCoach.workspaceGreen, '#3f7a45')
    assert.equal(gardenCoach.sendButton, 'rgb(233, 237, 227)')

    await page.evaluate(() => localStorage.setItem('xy-student-style-theme', 'smart-blue'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ai-teacher-page .send-btn')
    const blueCoach = await readCoachState(page)
    assert.equal(blueCoach.theme, 'smart-blue')
    assert.equal(blueCoach.workspaceGreen, '#1565c0')
    assert.equal(blueCoach.sendButton, 'rgb(226, 234, 242)')
    assert.deepEqual(blueCoach.geometry, gardenCoach.geometry, 'theme selection must not change AI workspace geometry')

    await page.goto(`${baseUrl}/student/profile`, { waitUntil: 'networkidle0' })
    await page.waitForSelector('.profile-page .style-theme-options', { visible: true })
    assert.equal((await readThemeState(page)).selected, 'smart-blue')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.equal((await readThemeState(page)).theme, 'smart-blue')

    await page.evaluate(() => localStorage.removeItem('xy-token'))
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' })
    assert.equal(await page.$('[data-student-garden], [data-student-entry]'), null, 'non-student pages must not receive student palette variables')
  } finally {
    await browser.close()
  }
})

async function checkAccountMenu(page, theme, expected) {
  await page.click('.student-account-trigger')
  const menu = await page.waitForSelector('.student-account-menu', { visible: true })
  const actual = await menu.evaluate(el => [
    getComputedStyle(el.querySelector('.el-icon')).color,
    getComputedStyle(el).borderTopColor,
    getComputedStyle(el.querySelector('[role="separator"]')).borderTopColor,
  ])
  assert.deepEqual(actual, expected, theme + ' 的头像菜单图标、边框与分隔线跟随当前风格')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.student-account-menu', { hidden: true })
}

async function readThemeState(page) {
  return page.$eval('.app-main-layout', root => {
    const style = getComputedStyle(root)
    const card = document.querySelector('.profile-card').getBoundingClientRect()
    return {
      theme: root.getAttribute('data-student-style'),
      primary: style.getPropertyValue('--color-primary').trim(),
      secondary: style.getPropertyValue('--color-secondary').trim(),
      selected: document.querySelector('.style-theme-option[aria-checked="true"]')?.getAttribute('data-theme-option'),
      geometry: { width: card.width, height: card.height },
    }
  })
}

async function readCoachState(page) {
  return page.$eval('.ai-teacher-page', workspace => {
    const root = document.querySelector('.app-main-layout')
    const style = getComputedStyle(workspace)
    const rect = workspace.getBoundingClientRect()
    return {
      theme: root?.getAttribute('data-student-style'),
      workspaceGreen: style.getPropertyValue('--workspace-green').trim(),
      sendButton: getComputedStyle(workspace.querySelector('.send-btn')).backgroundColor,
      geometry: { width: rect.width, height: rect.height },
    }
  })
}

function mockApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()

  let data = []
  if (url.pathname === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (url.pathname === '/api/student/account') data = account
  else if (url.pathname === '/api/student/available-ai-models') data = [{ id: 1, label: 'DeepSeek 直连', usageTag: '通用' }]
  else if (url.pathname === '/api/student/learning-materials') data = { materials: [] }

  return request.respond({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, message: '操作成功', data }),
  })
}
