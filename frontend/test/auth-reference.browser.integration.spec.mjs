import { test } from 'node:test'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const base = process.env.AUTH_ACCEPTANCE_BASE
const executablePath = process.env.CHROME_EXECUTABLE_PATH
if (base) assert.equal(new URL(base).hostname, '127.0.0.1', 'Use only an isolated local fixture')
const skip = !base || !executablePath ? 'Requires isolated local auth acceptance frontend and Chrome' : false

test('reference login: validation, roles, password visibility, failure, pending lock, real session and redirect', { skip }, async () => {
  assert.equal(new URL(base).hostname, '127.0.0.1', 'Only the isolated local fixture is allowed')
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.goto(base, { waitUntil: 'networkidle0' })
    await page.click('.nav-btn-login')
    await page.waitForSelector('#login-account')
    assert.equal(new URL(page.url()).pathname, '/login')

    await page.click('.btn-login')
    assert.match(await page.$eval('#login-error', el => el.textContent), /请输入手机号/)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'login-account')
    await page.type('#login-account', 'project-demo')
    await page.click('.btn-login')
    assert.match(await page.$eval('#login-error', el => el.textContent), /请输入密码/)

    await page.click('.role-card:nth-child(2)')
    assert.equal(await page.$eval('.role-card:nth-child(2)', el => el.getAttribute('aria-pressed')), 'true')
    assert.match(await page.$eval('.role-hint', el => el.textContent), /家长/)
    assert.equal(await page.$('#login-error'), null)
    await page.click('.role-card:nth-child(3)')
    assert.equal(await page.$eval('.role-card:nth-child(3)', el => el.getAttribute('aria-pressed')), 'true')
    await page.click('.role-card:nth-child(1)')
    await page.type('#login-password', 'IncorrectLocalPassword!')
    await page.click('.password-toggle')
    assert.equal(await page.$eval('#login-password', el => el.type), 'text')
    await page.click('.password-toggle')
    assert.equal(await page.$eval('#login-password', el => el.type), 'password')
    await page.click('.password-help summary')
    assert.match(await page.$eval('.password-help[open]', el => el.textContent), /联系你的老师或系统管理员/)
    await page.click('.password-help summary')

    await page.click('.btn-login')
    await page.waitForSelector('#login-error')
    assert.match(await page.$eval('#login-error', el => el.textContent), /手机号、密码和登录身份/)
    assert.equal(await page.$eval('.btn-login', el => el.disabled), false)
    assert.equal(new URL(page.url()).pathname, '/login')

    await page.$eval('#login-password', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.type('#login-password', 'LocalDemo123!')
    await page.click('.remember-me input')
    let loginRequests = 0
    let submittedRole
    let submittedRemember
    await page.setRequestInterception(true)
    page.on('request', async request => {
      if (new URL(request.url()).pathname === '/api/auth/login') {
        loginRequests++
        const body = JSON.parse(request.postData())
        submittedRole = body.role
        submittedRemember = body.rememberMe
        await new Promise(resolve => setTimeout(resolve, 500))
      }
      await request.continue()
    })
    await page.click('.btn-login')
    assert.equal(await page.$eval('.btn-login', el => el.disabled), true)
    assert.equal(await page.$$eval('.role-card', els => els.every(el => el.disabled)), true)
    assert.match(await page.$eval('.btn-login', el => el.textContent), /正在登录/)
    await page.evaluate(() => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await page.waitForFunction(() => location.pathname === '/student/dashboard', { timeout: 20000 })
    assert.equal(loginRequests, 1)
    assert.equal(submittedRole, 'student')
    assert.equal(submittedRemember, true)
    assert.equal(await page.evaluate(() => !!localStorage.getItem('xy-token')), true)
    await page.reload({ waitUntil: 'networkidle0' })
    assert.equal(new URL(page.url()).pathname, '/student/dashboard', 'Real session restores on reload')
    assert.deepEqual(pageErrors, [])
  } finally { await browser.close() }
})

test('reference login: network failure unlocks form, mobile width, reduced motion and safe redirect', { skip }, async () => {
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 390, height: 844 })
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await page.goto(`${base}/login?redirect=${encodeURIComponent('//untrusted.example')}`, { waitUntil: 'networkidle0' })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal(await page.$eval('.auth-card', el => getComputedStyle(el).animationName), 'none')
    let failNetwork = true
    await page.setRequestInterception(true)
    page.on('request', request => {
      if (failNetwork && new URL(request.url()).pathname === '/api/auth/login') return request.abort('failed')
      return request.continue()
    })
    await page.type('#login-account', 'project-demo')
    await page.type('#login-password', 'LocalDemo123!')
    await page.click('.btn-login')
    await page.waitForSelector('#login-error')
    assert.match(await page.$eval('#login-error', el => el.textContent), /网络连接未完成/)
    assert.equal(await page.$eval('.btn-login', el => el.disabled), false)
    failNetwork = false
    await page.click('.btn-login')
    await page.waitForFunction(() => location.pathname === '/student/dashboard', { timeout: 20000 })
    assert.equal(new URL(page.url()).origin, new URL(base).origin)
  } finally { await browser.close() }
})

test('reference login preserves a protected return location', { skip }, async () => {
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.goto(`${base}/login?redirect=${encodeURIComponent('/student/dashboard?from=login-acceptance')}`, { waitUntil: 'networkidle0' })
    await page.type('#login-account', 'project-demo')
    await page.type('#login-password', 'LocalDemo123!')
    await page.focus('#login-password')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => location.pathname === '/student/dashboard', { timeout: 20000 })
    assert.equal(new URL(page.url()).search, '?from=login-acceptance')
  } finally { await browser.close() }
})
