import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'picker-fixture'))
    const books = [{ id: 1, name: '数学', count: 1 }, { id: 2, name: '英语', count: 1 }]
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (path === '/api/student/wrong-question-notebooks') {
        if (r.method() === 'POST') { data = { id: 3, name: JSON.parse(r.postData()).name, count: 0 }; books.push(data) }
        else data = books
      }
      if (path === '/api/student/wrong-questions') data = [1, 2].map(id => ({ id, questionId: id, notebookId: id, subject: id === 1 ? '数学' : '英语', title: id === 1 ? '计算加法' : '填写单词', resolved: false, wrongCount: 1, knowledgePoints: [] }))
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const picker = '.notebook-picker input[role=combobox]'
    for (const width of [1440, 390, 320]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all`)
      await page.waitForSelector(picker, { visible: true })
      await page.waitForFunction(() => document.querySelectorAll('.question-row').length === 2)
      assert.doesNotMatch(await page.$eval('.question-list', e => e.textContent), /\d+ 道错题|最近收录在前/, '列表不重复显示数量与不可操作的排序提示')
      assert.deepEqual(await page.$$eval('.statuses button', es => es.map(e => e.textContent.trim())), ['待订正 2', '已订正 0', '全部 2'], '保留顶部状态数量')
      assert.equal(await page.$eval('.question-list', e => e.firstElementChild.classList.contains('question-row')), true, '卡片前没有标题占位')
      assert.equal(await page.$('.advanced-filters'), null)
      assert.equal(await page.$('.mobile-search-row'), null)
      await page.click(picker)
      await page.type(picker, '英语')
      await page.waitForFunction(() => [...document.querySelectorAll('.wrongbook-picker-menu [role=option]')].filter(e => e.getBoundingClientRect().height).length === 1)
      assert.equal(await page.$$eval('.question-row', es => es.length), 2, '只搜索选项，不筛题')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => new URL(location.href).searchParams.get('notebook') === '2')
      await page.waitForFunction(() => document.querySelectorAll('.question-row').length === 1)
      assert.match(await page.$eval('.question-row', e => e.textContent), /填写单词/)
      await page.click(picker)
      await page.type(picker, '没有这个本')
      await page.waitForSelector('.wrongbook-picker-menu .el-select-dropdown__empty', { visible: true })
      await page.keyboard.press('Escape')
      assert.equal(new URL(page.url()).searchParams.get('notebook'), '2')
      await page.click(picker)
      await page.waitForSelector('.wrongbook-picker-menu [data-testid=create-notebook-option]', { visible: true })
      await page.waitForFunction(() => !document.querySelector('.wrongbook-picker-menu[class*="enter-active"]'))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      const bounds = await page.$eval('.wrongbook-picker-menu', e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right } })
      assert.ok(bounds.left >= 0 && bounds.right <= width, '弹层不超出屏幕')
      if (process.env.PICKER_ARTIFACTS) { await mkdir(process.env.PICKER_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.PICKER_ARTIFACTS, `picker-${width}.png`) }) }
      await page.click('[data-testid=create-notebook-option]')
      await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
      await page.click('.el-dialog .actions button:first-child')
      await page.waitForSelector('.el-dialog', { hidden: true })
      assert.equal(new URL(page.url()).searchParams.get('notebook'), '2')
    }
    await page.click(picker)
    await page.waitForSelector('[data-testid=create-notebook-option]', { visible: true })
    await page.click('[data-testid=create-notebook-option]')
    await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
    await page.type('[aria-label="错题本名称"]', '期末复习')
    await page.click('[data-testid=create-notebook-submit]')
    await page.waitForFunction(() => new URL(location.href).searchParams.get('notebook') === '3')
    assert.match(await page.$eval('.notebook-picker', e => e.textContent), /期末复习/)
  } finally { await browser.close() }
})
