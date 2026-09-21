import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const chrome = process.env.CHROME_EXECUTABLE_PATH

test('用户管理分页实际切换查询页码和用户行，并可返回上一页', { skip: !chrome, timeout: 30000 }, async () => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } })
  await server.listen()
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1280, height: 840 })
    const queries = []
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let data = []
      if (url.pathname === '/api/users') {
        const current = Number(url.searchParams.get('page'))
        queries.push(current)
        data = { total: 21, list: Array.from({ length: 10 }, (_, index) => ({ id: (current - 1) * 10 + index + 1, username: `account-${current}-${index + 1}`, name: index ? `示例用户 ${index + 1}` : `第${current}页用户`, phone: '13800000000', createdAt: '2026-09-20T10:00:00Z', status: index === 3 ? 0 : 1, roles: [{ id: 1, roleId: 1, role: { name: 'student', displayName: '学生' } }, { id: 2, roleId: 2, role: { name: 'parent', displayName: '家长' } }] })) }
      }
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(server.resolvedUrls.local[0] + 'test/fixtures/users-pagination.html')
    await page.waitForFunction(() => document.querySelector('.el-table')?.textContent.includes('第1页用户'))
    const secondPageResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/users')
    await page.$eval('.el-pager li:nth-child(2)', element => element.click())
    await secondPageResponse
    assert.equal(queries.at(-1), 2, '点击第2页必须请求page=2')
    await page.waitForFunction(() => document.querySelector('.el-table')?.textContent.includes('第2页用户'))
    await page.click('.btn-prev')
    await page.waitForFunction(() => document.querySelector('.el-table')?.textContent.includes('第1页用户'))
    assert.equal(queries.at(-1), 1)
    await page.screenshot({ path: '/tmp/xiangyang-users-desktop.png', fullPage: true })
    await page.click('[aria-label="更多操作：第1页用户"]')
    await page.waitForSelector('.el-dropdown-menu')
    await page.evaluate(() => [...document.querySelectorAll('.el-dropdown-menu__item')].find(e => e.textContent.includes('分配角色')).click())
    await page.waitForFunction(() => document.querySelector('.el-dialog__title')?.textContent.includes('分配角色'))
    await page.click('.el-dialog__headerbtn')
    await page.waitForFunction(() => [...document.querySelectorAll('.el-overlay')].every(e => getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden'))
    await page.setViewport({ width: 390, height: 844 })
    await page.screenshot({ path: '/tmp/xiangyang-users-mobile.png', fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '手机页面无整体横向溢出')
  } finally { await browser.close(); await server.close() }
})
