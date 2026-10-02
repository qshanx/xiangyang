import assert from 'node:assert/strict'
import test from 'node:test'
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
