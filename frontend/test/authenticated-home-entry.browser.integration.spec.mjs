import { test } from 'node:test'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const base = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH

test('访客看体验页，已登录和注册成功进入正式页面', { skip: !base || !executablePath }, async () => {
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      for (const role of [null, 'student', 'parent', 'teacher', 'expired']) {
        const page = await browser.newPage()
        await page.setViewport({ width, height: 900 })
        await page.evaluateOnNewDocument(value => {
          localStorage.clear()
          sessionStorage.clear()
          if (value) localStorage.setItem('xy-token', 'synthetic-session')
        }, role)
        await page.setRequestInterception(true)
        page.on('request', request => {
          const path = new URL(request.url()).pathname
          if (!path.startsWith('/api/')) return void request.continue()
          if (path === '/api/auth/me' && role === 'expired') return void request.respond({ status: 401, contentType: 'application/json', body: '{}' })
          const data = path === '/api/auth/me'
            ? { activeRole: role, availableRoles: [role] }
            : path.startsWith('/api/home-coach/') ? { messages: [], remaining: 3 } : {}
          void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
        })
        await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' })
        if (role) {
          const expected = role === 'expired' ? '/login' : role === 'student' && width === 390 ? '/student/ai-teacher' : `/${role}/dashboard`
          await page.waitForFunction(path => location.pathname === path, { timeout: 5000 }, expected)
          assert.equal(new URL(page.url()).pathname, expected)
        } else {
          await page.waitForSelector('.home-entry .chat-header', { timeout: 5000 })
          assert.equal(new URL(page.url()).pathname, '/')
        }
        await page.close()
      }
      const page = await browser.newPage()
      await page.setViewport({ width, height: 900 })
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        const data = path === '/api/auth/register'
          ? { accessToken: 'new-student', activeRole: 'student', availableRoles: ['student', 'parent'] }
          : path === '/api/student/dashboard' ? { profile: { name: '新同学' }, summary: {}, quickEntries: {}, recentCourses: [] }
          : {}
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${base}/register?homeCoach=continue`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('input[placeholder="手机号"]', { timeout: 5000 })
      await page.type('input[placeholder="手机号"]', '13900000000')
      await page.type('input[placeholder="至少 8 位，包含字母和数字"]', 'Example123')
      await page.type('input[placeholder="再次输入密码"]', 'Example123')
      await page.type('input[placeholder^="请输入真实姓名"]', '新同学')
      await page.click('.grade-option')
      await page.click('.agreement input')
      await page.click('.btn-register')
      await page.waitForFunction(path => location.pathname === path, {}, width === 390 ? '/student/ai-teacher' : '/student/dashboard')
      await page.close()
    }
  } finally { await browser.close() }
})
