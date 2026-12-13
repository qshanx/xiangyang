import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'

const root = fileURLToPath(new URL('..', import.meta.url))

test('本地排版预览可对照七种回答，不请求学习数据', { timeout: 90_000 }, async t => {
  const cacheDir = await mkdtemp(resolve(root, 'node_modules/.vite-answer-preview-'))
  const server = await createServer({
    root, cacheDir, mode: 'ui-preview', configFile: resolve(root, 'vite.ui-preview.mjs'),
    server: { host: '127.0.0.1', port: 0, strictPort: false, open: false },
  })
  t.after(async () => {
    await server.close()
    await rm(cacheDir, { recursive: true, force: true })
  })
  await server.listen()
  const executablePath = process.env.CHROME_EXECUTABLE_PATH
  const browser = await puppeteer.launch(executablePath ? { executablePath } : { channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = [], requests = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/')) requests.push(path)
  })
  const click = label => page.locator('::-p-text(' + label + ')').click()
  const answer = 'section[aria-label="向阳优化稿"]'
  const table = answer + ' table'
  await page.setViewport({ width: 1024, height: 900 })
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/prototype/coach-answers')
  await page.waitForSelector(table)
  await page.evaluate(() => document.fonts.ready)
  const rows = () => page.$eval(table, el => [...el.rows].map(row => [...row.cells].map(c => c.innerText)))
  const expected = [
    ['组别', '第一次', '第二次', '第三次', '最小值', '最大值', '平均值'],
    ['甲组', '12.30', '12.45', '12.60', '12.30', '12.60', '12.45'],
    ['乙组', '10.20', '10.50', '10.80', '10.20', '10.80', '10.50'],
  ]
  assert.deepEqual(await rows(), expected)
  const visible = () => page.$eval(table, el => {
    const box = el.parentElement.getBoundingClientRect()
    const row = el.rows[1]
    return row.cells[0].getBoundingClientRect().left >= box.left - 1
      && row.cells[6].getBoundingClientRect().right <= box.right + 1
  })
  assert.equal(await visible(), true, '1024 像素并排时首末列均应完整可读')
  await page.evaluate(() => {
    navigator.clipboard.writeText = async text => { window.copiedTable = text }
  })
  await click('复制表格')
  assert.equal(await page.evaluate(() => window.copiedTable), expected.map(row => row.join('\t')).join('\n'))
  await click('查看计算过程')
  await click('GPT 风格参考')
  await page.waitForSelector('section[aria-label="GPT 风格参考"] table')
  assert.match(await page.$eval(answer + ' details[open]', el => el.innerText), /12\.45 − 10\.50 = 1\.95/)
  await click('只换排版')
  assert.doesNotMatch(await page.$eval(answer, el => el.innerText), /1\.95/)
  assert.deepEqual(await rows(), expected)
  await click('只换排版')
  await click('03C 原图')
  await click('窄栏')
  await page.waitForSelector(answer + ' .scroll-controls')
  assert.equal(await visible(), false)
  const waitForEdge = async atEnd => page.waitForFunction((selector, atEnd) => {
    const box = document.querySelector(selector + ' table').parentElement
    const button = document.querySelector(selector + ' .scroll-controls button')
    const target = atEnd ? box.scrollWidth - box.clientWidth : 0
    return Math.abs(box.scrollLeft - target) < 1 && button?.textContent.includes(atEnd ? '回到开头' : '查看平均值')
  }, {}, answer, atEnd)
  await click('查看平均值')
  await waitForEdge(true)
  assert.equal(await visible(), true, '查看平均值时仍可读到组别')
  await click('回到开头')
  await waitForEdge(false)

  await click('概念对比')
  assert.deepEqual(await page.$$eval(answer + ' .pair svg', nodes => nodes.map(node => node.ariaLabel)),
    ['阴影覆盖长方形的整个面', '线条沿长方形的四边绕一圈'])
  await click('换成具体数字看看')
  const example = await page.$eval(answer + ' details[open]', el => el.innerText)
  assert.match(example, /12 平方米/)
  assert.match(example, /14 米/)
  await click('分步提示')
  assert.doesNotMatch(await page.$eval(answer, el => el.innerText), /比较数值大小/)
  await click('再看一步提示')
  assert.match(await page.$eval(answer, el => el.innerText), /比较数值大小/)
  await click('数学公式')
  const sum = await page.$$eval(answer + ' .sum annotation', items => items.map(i => i.textContent).join(' '))
  assert.equal(sum, 'S = a_1 b_1 + a_2 b_2 + a_3 b_3 + a_4 b_4 + a_5 b_5 + a_6 b_6')
  assert.equal(await page.$eval(answer + ' .sum', el => el.scrollWidth <= el.clientWidth), true)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException('denied', 'NotAllowedError') }
  })
  await click('复制表格')
  await page.waitForSelector(answer + ' textarea')
  assert.equal(await page.$eval(answer + ' textarea', el => el.value), '图形\t面积\t单位\n正方形\ta²\t平方米\n长方形\tab\t平方米')

  await page.setViewport({ width: 1440, height: 1000 })
  await click('电脑')
  await click('英语词汇')
  assert.deepEqual(await rows(), [
    ['单词', '词性', '含义'], ['measure', 'v.', '测量'], ['unit', 'n.', '单位'], ['width', 'n.', '宽度'],
    ['average', 'n.', '平均值'], ['length', 'n.', '长度'], ['square', 'n.', '正方形'],
  ])
  await click('学习进度')
  assert.deepEqual(await page.$$eval(answer + ' meter', nodes => nodes.map(node => [node.value, node.max])), [[8, 10], [2, 4]])
  const reading = await page.$eval(answer + ' .reading', el => el.innerText)
  assert.match(reading, /20 分钟/)
  assert.doesNotMatch(reading, /%/)
  await click('阅读趋势')
  assert.equal(await page.$$eval(answer + ' figure circle', nodes => nodes.length), 4)
  assert.equal(await page.$$eval(answer + ' figure line', nodes => nodes.length), 2)
  assert.match(await page.$eval(answer + ' figure', el => el.textContent), /3 月.*未记录|未记录.*3 月/)
  await click('回到首例')
  assert.deepEqual(await rows(), expected)
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
})
