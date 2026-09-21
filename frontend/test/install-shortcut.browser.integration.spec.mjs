import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

const browserEnvironments = {
  chromium: {
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36',
    platform: 'Linux x86_64',
    maxTouchPoints: 0,
  },
  iphone: {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    suppressNativeInstallPrompt: true,
  },
  macSafari: {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 0,
    suppressNativeInstallPrompt: true,
  },
}

test('安装启动入口恢复学生会话；无 token 或失效 token 进入带回跳的登录页', { skip, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const valid = await createStudentPage(context, { environment: browserEnvironments.chromium, token: 'valid-session' })
    await valid.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await valid.waitForFunction(() => location.pathname === '/student/dashboard')
    assert.equal(new URL(valid.url()).pathname, '/student/dashboard')

    const missing = await createStudentPage(context, { environment: browserEnvironments.chromium })
    await missing.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await missing.waitForFunction(() => location.pathname === '/login')
    assert.equal(new URL(missing.url()).searchParams.get('redirect'), '/student/dashboard')

    const expired = await createStudentPage(context, { environment: browserEnvironments.chromium, token: 'expired-session', expired: true })
    await expired.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await expired.waitForFunction(() => location.pathname === '/login')
    assert.equal(new URL(expired.url()).searchParams.get('redirect'), '/student/dashboard')
  } finally {
    await browser.close()
  }
})

test('Chromium 点击个人中心按钮后直接调起原生安装确认', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const chromium = await createStudentPage(context, { environment: browserEnvironments.chromium, token: 'native-session' })
    await chromium.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded' })
    await chromium.waitForSelector('.logout-btn')
    await chromium.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true })
      Object.assign(event, {
        prompt: async () => { window.__installPrompted = (window.__installPrompted || 0) + 1 },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      })
      window.dispatchEvent(event)
    })
    await chromium.waitForSelector('.install-entry-action')
    await clickButton(chromium, '添加向阳到桌面')
    assert.equal(await chromium.evaluate(() => window.__installPrompted), 1)
    await chromium.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
    assert.equal(new URL(chromium.url()).pathname, '/student/profile')
    assert.equal(await chromium.evaluate(() => localStorage.getItem('xy-token')), 'native-session')
  } finally {
    await browser.close()
  }
})

test('iPhone 的个人中心入口展示系统操作步骤，不影响当前会话', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const iphone = await createStudentPage(context, { environment: browserEnvironments.iphone, token: 'iphone-session' })
    await iphone.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded' })
    await iphone.waitForSelector('.install-entry-action')
    await clickButton(iphone, '查看添加步骤')
    await iphone.waitForSelector('.install-shortcut-prompt')
    assert.match(await iphone.$eval('.install-shortcut-prompt', element => element.textContent), /添加到主屏幕/)
    assert.equal(new URL(iphone.url()).pathname, '/student/profile')
    assert.equal(await iphone.evaluate(() => localStorage.getItem('xy-token')), 'iphone-session')
    await clickButton(iphone, '知道了')
    assert.equal(new URL(iphone.url()).pathname, '/student/profile')
  } finally {
    await browser.close()
  }
})

test('第一次主动退出时提示一次，暂不后正常退出且后续不再提醒', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const first = await createStudentPage(context, { environment: browserEnvironments.iphone, token: 'reminder-session' })
    await first.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await first.waitForSelector('.logout-btn')
    assert.equal(await first.$('.install-shortcut-prompt'), null)
    await clickButton(first, '退出')
    await first.waitForSelector('.install-shortcut-prompt')
    const reminderText = await first.$eval('.install-shortcut-prompt', element => element.textContent)
    assert.match(reminderText, /下次可以从桌面直接打开向阳/)
    assert.doesNotMatch(reminderText, /分享|添加到主屏幕/)
    assert.equal(new URL(first.url()).pathname, '/student/dashboard')
    await clickButton(first, '暂不')
    await first.waitForFunction(() => location.pathname === '/login')
    await first.close()

    const later = await createStudentPage(context, { environment: browserEnvironments.iphone, token: 'reminder-session', resetStorage: false })
    await later.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded' })
    await later.waitForSelector('.profile-card')
    assert.equal(await later.$('.install-shortcut-prompt'), null)
    await clickButton(later, '退出')
    await later.waitForFunction(() => location.pathname === '/login')
  } finally {
    await browser.close()
  }
})

test('退出期间浏览器确认安装会完成退出，旧安装回调不会清除新会话', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const page = await createStudentPage(context, { environment: browserEnvironments.chromium, token: 'pending-install-session' })
    await page.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.logout-btn')
    await page.evaluate(() => {
      let resolveChoice
      const event = new Event('beforeinstallprompt', { cancelable: true })
      Object.assign(event, {
        prompt: async () => { window.__installPrompted = true },
        userChoice: new Promise(resolve => { resolveChoice = resolve }),
      })
      window.__resolveInstallChoice = resolveChoice
      window.dispatchEvent(event)
    })

    await clickButton(page, '退出')
    await page.waitForSelector('.install-shortcut-prompt')
    await clickButton(page, '添加到桌面')
    await page.waitForFunction(() => window.__installPrompted === true)
    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
    await page.waitForFunction(() => location.pathname === '/login')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)

    // Keep the same document and pending browser Promise while logging in through
    // the public UI; this also works against the production build served by preview.
    await page.waitForSelector('#login-account')
    await page.type('#login-account', 'student2')
    await page.type('#login-password', 'secret')
    await page.click('.login-form button[type="submit"]')
    await page.waitForSelector('.logout-btn')
    await page.waitForFunction(() => location.pathname === '/student/dashboard')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), 'replacement-session')
    await page.evaluate(async () => {
      window.__resolveInstallChoice({ outcome: 'accepted' })
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), 'replacement-session')
    assert.equal(new URL(page.url()).pathname, '/student/dashboard')
  } finally {
    await browser.close()
  }
})

test('原生安装接受、取消或异常后都完成本次退出', { skip, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    for (const outcome of ['accepted', 'dismissed', 'throws']) {
      const page = await createStudentPage(context, { environment: browserEnvironments.chromium, token: `native-${outcome}` })
      await page.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.logout-btn')
      await page.evaluate((nextOutcome) => {
        const event = new Event('beforeinstallprompt', { cancelable: true })
        Object.assign(event, {
          prompt: nextOutcome === 'throws' ? async () => { throw new Error('prompt failed') } : async () => {},
          userChoice: Promise.resolve({ outcome: nextOutcome }),
        })
        window.dispatchEvent(event)
      }, outcome)
      await clickButton(page, '退出')
      await page.waitForSelector('.install-shortcut-prompt')
      await clickButton(page, '添加到桌面')
      await page.waitForFunction(() => location.pathname === '/login')
      assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('Safari 退出指引确认后清除会话并进入登录页', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const page = await createStudentPage(context, { environment: browserEnvironments.macSafari, token: 'safari-exit-session' })
    await page.goto(`${baseUrl}/student/dashboard`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.logout-btn')
    await clickButton(page, '退出')
    await clickButton(page, '添加到桌面')
    await page.waitForFunction(() => document.querySelector('.install-shortcut-prompt')?.textContent?.includes('添加到程序坞'))
    await clickButton(page, '知道了')
    await page.waitForFunction(() => location.pathname === '/login')
    assert.equal(await page.evaluate(() => localStorage.getItem('xy-token')), null)
  } finally {
    await browser.close()
  }
})

test('macOS Safari 在我的页提供添加到程序坞指引', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const macSafari = await createStudentPage(context, { environment: browserEnvironments.macSafari, token: 'mac-safari-session' })
    const pageErrors = []
    macSafari.on('pageerror', error => pageErrors.push(error.message))
    await macSafari.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded', timeout: 5_000 })
    await macSafari.waitForSelector('.profile-card', { timeout: 5_000 })
    await macSafari.waitForSelector('.install-entry-action', { timeout: 5_000 })
    await clickButton(macSafari, '查看添加步骤')
    await macSafari.waitForSelector('.install-shortcut-prompt')
    assert.match(await macSafari.$eval('.install-shortcut-prompt', element => element.textContent), /添加到程序坞/)
    assert.equal(new URL(macSafari.url()).pathname, '/student/profile')
    assert.deepEqual(pageErrors, [])
  } finally {
    await browser.close()
  }
})

test('不支持浏览器和 standalone 环境都不显示无效安装入口', { skip, timeout: 20_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.createBrowserContext()
    const unsupported = await createStudentPage(context, { environment: browserEnvironments.chromium, token: 'unsupported-session' })
    await unsupported.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded' })
    await unsupported.waitForSelector('.profile-card')
    assert.equal(await unsupported.$('.install-entry-action'), null)
    await clickButton(unsupported, '退出')
    await unsupported.waitForFunction(() => location.pathname === '/login')
    assert.equal(await unsupported.evaluate(() => localStorage.getItem('xy-token')), null)

    for (const environment of Object.values(browserEnvironments)) {
      const standalone = await createStudentPage(context, { environment: { ...environment, standalone: true }, token: `standalone-${environment.platform}` })
      await standalone.goto(`${baseUrl}/student/profile`, { waitUntil: 'domcontentloaded' })
      await standalone.waitForSelector('.profile-card')
      assert.equal(await standalone.$('.install-entry-action'), null)
      await clickButton(standalone, '退出')
      await standalone.waitForFunction(() => location.pathname === '/login')
      assert.equal(await standalone.evaluate(() => localStorage.getItem('xy-token')), null)
    }
  } finally {
    await browser.close()
  }
})

async function createStudentPage(context, { environment, token, expired = false, resetStorage = true }) {
  const page = await context.newPage()
  await page.evaluateOnNewDocument(({ environment, token, resetStorage }) => {
    for (const [key, value] of Object.entries({
      userAgent: environment.userAgent,
      platform: environment.platform,
      maxTouchPoints: environment.maxTouchPoints,
    })) {
      Object.defineProperty(navigator, key, { configurable: true, get: () => value })
    }
    const matchMedia = window.matchMedia.bind(window)
    window.matchMedia = (query) => query === '(display-mode: standalone)'
      ? { matches: environment.standalone === true }
      : matchMedia(query)
    if (environment.suppressNativeInstallPrompt) {
      window.addEventListener('beforeinstallprompt', event => event.stopImmediatePropagation(), true)
    }
    if (resetStorage) localStorage.clear()
    if (token) localStorage.setItem('xy-token', token)
  }, { environment, token, resetStorage })
  await page.setRequestInterception(true)
  page.on('request', request => void mockApi(request, expired))
  return page
}

async function mockApi(request, expired) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  if (url.pathname === '/api/auth/me' && expired) {
    return request.respond({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 401, message: '登录已失效' }) })
  }
  const data = url.pathname === '/api/auth/me'
    ? { activeRole: 'student', availableRoles: ['student'] }
    : url.pathname === '/api/auth/login'
      ? { accessToken: 'replacement-session', activeRole: 'student', availableRoles: ['student'] }
    : url.pathname === '/api/student/account'
      ? {
          username: 'student1', name: '小满', maskedPhone: '138****8000', createdAt: '2026-08-01T00:00:00.000Z',
          accountStateVersion: 'A'.repeat(43), avatarPreset: 'sun',
          capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
          enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
        }
      : {}
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
}

async function clickButton(page, label) {
  for (const button of await page.$$('button')) {
    const matches = await button.evaluate((element, expected) => element.textContent?.trim() === expected && element.getClientRects().length > 0, label)
    if (matches) return button.click()
  }
  throw new Error(`button not found: ${label}`)
}
