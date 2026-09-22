import { test } from 'node:test'
import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'

const base = process.env.TEST_BASE_URL
const executablePath = process.env.CHROME_EXECUTABLE_PATH

test('登录页和首页弹窗按所选家长身份登录，学生仍可接续对话', { skip: !base || !executablePath }, async () => {
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      for (const entry of ['/login?role=parent', '/login?role=parent&homeCoach=continue', '/login', '/']) {
        for (const role of entry === '/' ? ['parent', 'student'] : [entry.includes('parent') ? 'parent' : 'student']) {
          const page = await browser.newPage()
          await page.setViewport({ width, height: 900 })
          await page.evaluateOnNewDocument(() => { localStorage.clear(); sessionStorage.clear() })
          const logins = [], continuations = []
          await page.setRequestInterception(true)
          page.on('request', async req => {
            const path = new URL(req.url()).pathname
            if (!path.startsWith('/api/')) return void req.continue()
            let data = {}
            if (path === '/api/auth/login') {
              logins.push(JSON.parse(req.postData()))
              await new Promise(resolve => setTimeout(resolve, 100))
              data = { accessToken: 'synthetic-login', activeRole: role, availableRoles: ['student', 'parent'] }
            }
            if (path === '/api/home-coach/continue') continuations.push(path)
            if (path.startsWith('/api/home-coach/')) data = { messages: [], remaining: 3 }
            if (path === '/api/student/dashboard') data = { profile: { name: '测试学生' }, summary: {}, quickEntries: { courses: {}, practice: {}, teacherChat: {}, wrongBook: {}, profile: {} }, recentCourses: [] }
            await req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
          })
          await page.goto(`${base}${entry}`)
          if (entry === '/') {
            await page.waitForSelector('.account-button')
            await page.waitForFunction(() => !document.querySelector('.chat-input')?.disabled)
            await page.click('.account-button')
            await page.waitForSelector('.el-dialog .role-card')
            await page.$$eval('.role-card', (buttons, label) => buttons.find(button => button.textContent.includes(label)).click(), role === 'parent' ? '我是家长' : '我是学生')
            if (role === 'parent') assert.match(await page.$eval('.parent-hint', el => el.textContent), /学生账号/)
          }
          assert.match(await page.$eval('.role-active', el => el.textContent), role === 'parent' ? /我是家长/ : /我是学生/)
          await page.type('#login-account', 'synthetic-user')
          await page.type('#login-password', 'synthetic-password')
          await page.click('.btn-login')
          if (entry === '/' && role === 'student') {
            await page.waitForSelector('.el-dialog', { hidden: true })
            await page.waitForFunction(() => !document.querySelector('.chat-input')?.disabled)
            assert.equal(new URL(page.url()).pathname, '/')
            assert.equal(continuations.length, 1)
          } else {
            await page.waitForFunction(expected => location.pathname === expected, {}, `/${role}/dashboard`)
            if (role === 'parent') assert.equal(continuations.length, 0)
          }
          assert.equal(logins.length, 1)
          assert.equal(logins[0].role, role)
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px fits`)
          await page.close()
        }
      }
    }
  } finally { await browser.close() }
})
