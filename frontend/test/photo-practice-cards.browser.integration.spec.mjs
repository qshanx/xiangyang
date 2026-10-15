import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
test('拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留', { skip: !base || !chrome, timeout: 60000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '10551055-1055-4055-8055-105510551055'
 try {
  for (const width of [320, 390, 430, 1024, 1440]) for (const theme of ['garden', 'smart-blue']) {
   const page = await browser.newPage(); page.setDefaultTimeout(5000); await page.setViewport({ width, height: 900 })
   await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'synthetic'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
   const round = { id: 'fill-1', prompt: '分解因式：$x^2+10x+25=$（　）', options: [], multiple: false, closed: false, responses: [] }
   const snapshot = { sessionId: sid, wrongQuestionId: 1055, version: 1, phase: 'guide', viewPhase: 'practice', question: { title: '完全平方公式', hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', canContinue: false, rounds: [round] } }
   const submissions = []
   await page.setRequestInterception(true)
   page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return request.continue()
    const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
    if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/coaching/action')) {
     const body = JSON.parse(request.postData()); submissions.push(body)
     assert.equal(body.action, 'dialogue_answer'); assert.equal(body.questionId, snapshot.dialoguePractice.rounds.at(-1).id)
     const current = snapshot.dialoguePractice.rounds.at(-1)
     current.responses.push({ answer: body.message }); current.closed = body.message !== '我先看符号'; snapshot.version++
     snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
     return reply(snapshot)
    }
    if (path.endsWith('/coaching')) return reply(snapshot)
    return reply(null)
   })
   await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
   await page.waitForSelector('.question-card textarea[aria-label="本题答案"]')
   await page.type('.question-card textarea', '我先看符号')
   await page.type('textarea[aria-label="给教练的消息"]', '(x+5)^2')
   await page.reload(); await page.waitForSelector('.question-card textarea')
   assert.equal(await page.$eval('.question-card textarea', el => el.value), '我先看符号')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), '(x+5)^2')
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}/${theme}: no overflow`)
   await page.click('.question-card button.primary')
   await page.waitForFunction(() => !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly && document.querySelector('.question-card textarea')?.value === '')
   await page.reload(); await page.waitForSelector('.question-card textarea:not(:disabled)')
   assert.equal(await page.$eval('.question-card textarea', el => el.value), '', '补答不重新塞入已提交的旧答案')
   await page.type('.question-card textarea', '(x+5)^2')
   await page.click('.question-card button.primary')
   await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
   assert.equal(submissions[0].message, '我先看符号'); assert.equal(submissions[1].message, '(x+5)^2')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), '(x+5)^2', '相同文字也必须按输入来源保留独立聊天草稿')
   await page.reload(); await page.waitForSelector('.question-card textarea:disabled')
   assert.equal(await page.$eval('.question-card textarea', el => el.value), '(x+5)^2')
   snapshot.dialoguePractice.rounds.push({ id: 'choice-2', prompt: '选择完全平方公式的展开结果。', options: [{ label: 'A', content: '$a^2+2ab+b^2$' }, { label: 'B', content: '$a^2+b^2$' }], multiple: false, closed: false, responses: [] }); snapshot.version++
   await page.reload(); await page.waitForSelector('.question-card:last-of-type input[type="radio"]')
   await page.click('.question-card:last-of-type input[type="radio"]')
   await page.reload(); await page.waitForSelector('.question-card:last-of-type input:checked')
   await page.$eval('.question-card:last-of-type button.primary', el => el.scrollIntoView({block:'center'}))
   await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
   await page.click('.question-card:last-of-type button.primary')
   await page.waitForFunction(() => [...document.querySelectorAll('.question-card')].at(-1)?.textContent.includes('已作答'))
   assert.equal(submissions[2].message, 'A')
   await page.reload(); await page.waitForSelector('.question-card:last-of-type input:checked')
   if (process.env.PHOTO_LAYOUT_SCREENSHOTS) { await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS, { recursive: true }); await page.screenshot({ path: join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `cards-${width}-${theme}.png`) }) }
   await page.close()
  }
 } finally { await browser.close() }
})

for (const closed of [true, false]) for (const fromCard of [true, false]) test(`review #1057: ${closed ? 'closed' : 'unclear'} conflict synchronization ${fromCard ? 'preserves independent composer' : 'clears submitted composer'}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(5000); await page.setViewport({ width: 390, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'synthetic'); localStorage.setItem('xy-role', 'student') })
  const round = { id: 'fill-review', prompt: '填写答案', options: [], multiple: false, closed: false, responses: [] }
  const snapshot = { sessionId: '10551055-1055-4055-8055-105510551055', wrongQuestionId: 1055, version: 1, phase: 'guide', viewPhase: 'practice', question: { title: '合成复现', hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', canContinue: false, rounds: [round] } }
  const submissions = []
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = (data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(request.postData()); submissions.push(body)
    if (submissions.length === 1) return request.abort('failed')
    if (submissions.length === 2) {
     // The original request completes while its retry is still in flight; the retry loses CAS.
     round.responses.push({ answer: submissions[0].message }); round.closed = closed; snapshot.version++
     snapshot.messages.push({ role: 'user', content: submissions[0].message, requestId: submissions[0].requestId })
     return reply({ message: '状态已更新，请同步进度', statusCode: 409 }, 409)
    }
    round.responses.push({ answer: body.message }); round.closed = true; snapshot.version++
    snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
    return reply(snapshot)
   }
   if (path.endsWith('/coaching')) return reply(snapshot)
   return reply(null)
  })
  const clickText = text => page.evaluate(text => { const button = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text); if (!button) throw Error('Missing button: ' + text); button.click() }, text)
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector('.question-card textarea')
  if (fromCard) await page.type('.question-card textarea', '8')
  await page.type('textarea[aria-label="给教练的消息"]', fromCard ? '我还想问中间项的符号' : '8')
  await page.$eval('.question-card button.primary', button => button.click())
  await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('重试原请求')) && ![...document.querySelectorAll('button')].find(button => button.textContent.trim() === '重试原请求')?.disabled)
  await clickText('重试原请求')
  await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('状态已更新')))
  assert.equal(submissions.length, 2); assert.equal(submissions[0].requestId, submissions[1].requestId)
  await clickText('同步进度')
  await page.waitForFunction(closed => !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly && (closed ? document.querySelector('.question-card')?.textContent.includes('已作答') : !document.querySelector('.question-card textarea')?.disabled), {}, closed)
  const expected = fromCard ? '我还想问中间项的符号' : ''
  const actual = await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value)
  console.log('CONFLICT_SYNC_REVIEW', JSON.stringify({ fromCard, expected, actual, sameRequestId: true }))
  assert.equal(actual, expected, '同步已保存的题卡请求必须按来源保留独立聊天草稿')
  if (!closed) assert.equal(await page.$eval('.question-card textarea', el => el.value), '', '同步待补答题卡必须清除已提交的旧草稿')
  await page.reload(); await page.waitForSelector(closed ? '.question-card textarea:disabled' : '.question-card textarea:not(:disabled)')
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), expected)
  if (!closed) {
   assert.equal(await page.$eval('.question-card textarea', el => el.value), '', '刷新不能恢复已提交的待补答旧值')
   await page.$eval('textarea[aria-label="给教练的消息"]', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
   await page.type('textarea[aria-label="给教练的消息"]', '9')
   await page.$eval('.question-card button.primary', button => button.click())
   await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
   assert.equal(submissions.length, 3)
   assert.equal(submissions[2].message, '9', '公共输入框的新补答不能被卡内旧答案覆盖')
   assert.notEqual(submissions[2].requestId, submissions[0].requestId)
  }
 } finally { await browser.close() }
})
