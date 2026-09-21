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
    const queries = []
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let data = []
      if (url.pathname === '/api/users') {
        const current = Number(url.searchParams.get('page'))
        queries.push(current)
        data = { total: 21, list: [{ id: current, username: `page-${current}`, name: `第${current}页用户`, status: 1, roles: [] }] }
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
  } finally { await browser.close(); await server.close() }
})
