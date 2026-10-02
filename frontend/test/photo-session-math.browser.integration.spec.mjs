import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
test('independent photo session route loads math styles and hides accessible MathML visually', { skip: !base || !chrome, timeout: 25000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11111111-1111-4111-8111-111111111111'
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: null, version: 1, phase: 'guide', question: { title: '长方形的周长问题', hasSourceImage: false }, messages: [], learningMap: { content: '化简得到 $4x+6=26$，然后求解。' } })
   return reply(null)
  })
  await page.goto(`${base}/student/photo-study/sessions/${sid}`)
  await page.waitForSelector('.learning-map .katex')
  const formulas = await page.$$eval('.learning-map .katex', nodes => nodes.map(node => {
   const mathml = node.querySelector('.katex-mathml'), html = node.querySelector('.katex-html')
   const style = getComputedStyle(mathml), visible = html.getBoundingClientRect()
   return { mathmlPosition: style.position, mathmlClip: style.clipPath, mathmlHeight: style.height, mathmlWidth: style.width, htmlHidden: getComputedStyle(html).display === 'none', htmlWidth: visible.width, htmlHeight: visible.height, htmlCount: node.querySelectorAll('.katex-html').length }
  }))
  assert.equal(formulas.length, 1)
  assert.equal(formulas[0].mathmlPosition, 'absolute'); assert.equal(formulas[0].mathmlClip, 'inset(50%)')
  assert.equal(formulas[0].mathmlWidth, '1px'); assert.equal(formulas[0].mathmlHeight, '1px')
  assert.equal(formulas[0].htmlHidden, false); assert.ok(formulas[0].htmlWidth > 0 && formulas[0].htmlHeight > 0); assert.equal(formulas[0].htmlCount, 1)
 } finally { await browser.close() }
})

test('拍题会话两端专注学习，返回错题本后恢复主导航', { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '22222222-2222-4222-8222-222222222222'
 const sourceImage = await readFile(new URL('../public/acceptance/wrong-question-upload-fixture.png', import.meta.url))
 try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 720 }]) {
   const page = await browser.newPage(); page.setDefaultTimeout(8000); await page.setViewport(viewport)
   await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'photo-test'); localStorage.setItem('xy-role', 'student') })
   await page.setRequestInterception(true)
   page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith(`/sessions/${sid}/source-image`)) return request.respond({ status: 200, contentType: 'image/png', body: sourceImage })
    if (path.endsWith(`/sessions/${sid}/coaching`)) return reply({ sessionId: sid, wrongQuestionId: 27, version: 1, phase: 'guide', question: { title: '分解因式：$x^2-6x+9$', hasSourceImage: true }, messages: [], learningMap: { content: '识别完全平方公式，再检查符号。' } })
    return reply([])
   })
   await page.goto(`${base}/student/photo-study/sessions/${sid}`)
   await page.waitForSelector('.learning-map')
   assert.equal(await page.$('.sidebar'), null, `${viewport.width}: 学习时不保留主侧栏`)
   assert.equal(await page.$('.topbar'), null, `${viewport.width}: 学习时不保留搜索顶栏`)
   assert.equal(await page.$('[aria-label="手机主导航"]'), null, `${viewport.width}: 学习时不保留底部主导航`)
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${viewport.width}: 无横向溢出`)
   const composer = await page.$eval('[aria-label="给教练的消息"]', element => { const r = element.getBoundingClientRect(); return { width: r.width, bottom: r.bottom, height: r.height } })
   assert.ok(composer.width > 0 && composer.height > 0 && composer.bottom <= viewport.height + 1, `${viewport.width}: 输入区在可见视窗内`)
   if (viewport.width < 900) await page.click('.workspace aside summary')
   assert.match(await page.$eval('.workspace aside', element => element.innerText), /分解因式/)
   await page.waitForSelector('.workspace aside .preview img')
   if (process.env.PHOTO_LAYOUT_SCREENSHOTS) {
    await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `session-${viewport.width}.png`) })
   }
   await page.type('[aria-label="给教练的消息"]', '我先检查完全平方公式')
   await page.click('[aria-label="返回错题本"]')
   await page.waitForFunction(() => location.pathname === '/student/wrong-book' && !document.querySelector('.photo-session-coach'))
   if (viewport.width > 768) {
    assert.ok(await page.$('.sidebar'), '回到错题本恢复桌面主侧栏')
    assert.ok(await page.$('.topbar'), '回到错题本恢复搜索顶栏')
   } else {
    await page.waitForSelector('[aria-label="手机主导航"]', { visible: true })
   }
   await page.close()
  }
 } finally { await browser.close() }
})
