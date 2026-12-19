import { desktopRows, includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
// New submissions always use card fields. Preserve upgrade coverage by restoring
// a real legacy pending envelope, rather than re-enabling composer-as-answer UI.
async function restoreLegacyComposerIntent(page) {
 await page.evaluate(() => {
  const key=Object.keys(sessionStorage).find(key=>key.endsWith(':pending')&&key.startsWith('photo-coach-draft:'))
  // This fixture represents the old client, which did not publish cross-tab edits.
  for (const field of Object.keys(localStorage)) if (field.startsWith('photo-coach-text:')) localStorage.removeItem(field)
  const pending=JSON.parse(sessionStorage.getItem(key));pending.preserveComposer=false
  sessionStorage.setItem(key,JSON.stringify(pending));sessionStorage.setItem(key.replace(/:pending$/,':cards'),'{}')
 })
 await page.reload();await page.waitForFunction(()=>document.querySelector('.learning-panel > .error')?.textContent.includes('上次请求尚未确认'))
}
test('拍题来源错题：选择和填写题卡按题保存、提交、重载，聊天草稿独立保留', { skip: !base || !chrome, timeout: 60000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '10551055-1055-4055-8055-105510551055'
 try {
  for (const width of [1024, 1440]) for (const theme of ['garden', 'smart-blue']) {
   // Each layout starts a separate student journey with the same synthetic ID.
   const context = await browser.createBrowserContext()
   const page = await context.newPage(); page.setDefaultTimeout(5000); await page.setViewport({ width, height: 900 })
   await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1055, activeRole: 'student' })) + '.synthetic'); localStorage.setItem('xy-role', 'student'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
   const round = { id: 'fill-1', prompt: '分解因式：$x^2+10x+25=$（　）', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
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
     current.responses.push({ answer: body.message, requestId: body.requestId }); current.closed = body.message !== '我先看符号'; snapshot.version++
     snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
     return reply(snapshot)
    }
    if (path.endsWith('/coaching')) return reply(snapshot)
    return reply(null)
   })
   await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
   await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
   const boundary = await page.$eval('.question-card input[aria-label="题卡答案"]', el => {
    const style = getComputedStyle(el), canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')
    const luminance = color => { context.fillStyle = color; context.fillRect(0, 0, 1, 1); const rgb = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => { const n = value / 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4 }); return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 }
    const border = luminance(style.borderTopColor), background = luminance(style.backgroundColor)
    return { border: style.borderTopColor, background: style.backgroundColor, ratio: (Math.max(border, background) + 0.05) / (Math.min(border, background) + 0.05) }
   })
   console.log('PHOTO_CARD_CONTRAST', JSON.stringify({ width, theme, ...boundary }))
   assert.ok(boundary.ratio >= 3, `${width}/${theme}: input boundary contrast ${boundary.ratio} must reach 3:1`)
   await page.type('.question-card input[aria-label="题卡答案"]', '我先看符号')
   await page.type('textarea[aria-label="给教练的消息"]', '(x+5)^2')
   await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '我先看符号')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), '(x+5)^2')
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}/${theme}: no overflow`)
   await page.click('.question-card button.primary')
   await page.waitForFunction(() => !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly && document.querySelector('.question-card input[aria-label="题卡答案"]')?.value === '')
   await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '', '补答不重新塞入已提交的旧答案')
   await page.type('.question-card input[aria-label="题卡答案"]', '(x+5)^2')
   await page.click('.question-card button.primary')
   await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
   assert.equal(submissions[0].message, '我先看符号'); assert.equal(submissions[1].message, '(x+5)^2')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), '(x+5)^2', '相同文字也必须按输入来源保留独立聊天草稿')
   await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]:disabled')
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '(x+5)^2')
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
   await context.close()
  }
 } finally { await browser.close() }
})

for (const closed of [true, false]) for (const fromCard of [true, false]) test(`review #1057: ${closed ? 'closed' : 'unclear'} conflict synchronization ${fromCard ? 'preserves independent composer' : 'clears submitted composer'}`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(5000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1055, activeRole: 'student' })) + '.synthetic'); localStorage.setItem('xy-role', 'student') })
  const round = { id: 'fill-review', prompt: '填写答案', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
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
     round.responses.push({ answer: submissions[0].message, requestId: submissions[0].requestId }); round.closed = closed; snapshot.version++
     snapshot.messages.push({ role: 'user', content: submissions[0].message, requestId: submissions[0].requestId })
     return reply({ message: '状态已更新，请同步进度', statusCode: 409 }, 409)
    }
    round.responses.push({ answer: body.message, requestId: body.requestId }); round.closed = true; snapshot.version++
    snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
    return reply(snapshot)
   }
   if (path.endsWith('/coaching')) return reply(snapshot)
   return reply(null)
  })
  const clickText = text => page.evaluate(text => { const button = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text); if (!button) throw Error('Missing button: ' + text); button.click() }, text)
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
  await page.type('.question-card input[aria-label="题卡答案"]', '8')
  await page.type('textarea[aria-label="给教练的消息"]', fromCard ? '我还想问中间项的符号' : '8')
  await page.$eval('.question-card button.primary', button => button.click())
  await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('重试原请求')) && ![...document.querySelectorAll('button')].find(button => button.textContent.trim() === '重试原请求')?.disabled)
  if (!fromCard) await restoreLegacyComposerIntent(page)
  await clickText('重试原请求')
  await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('状态已更新')))
  assert.equal(submissions.length, 2); assert.equal(submissions[0].requestId, submissions[1].requestId)
  await clickText('同步进度')
  await page.waitForFunction(closed => !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly && (closed ? document.querySelector('.question-card')?.textContent.includes('已作答') : !document.querySelector('.question-card input[aria-label="题卡答案"]')?.disabled), {}, closed)
  const expected = fromCard ? '我还想问中间项的符号' : ''
  const actual = await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value)
  console.log('CONFLICT_SYNC_REVIEW', JSON.stringify({ fromCard, expected, actual, sameRequestId: true }))
  assert.equal(actual, expected, '同步已保存的题卡请求必须按来源保留独立聊天草稿')
  if (!closed) assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '', '同步待补答题卡必须清除已提交的旧草稿')
  await page.reload(); await page.waitForSelector(closed ? '.question-card input[aria-label="题卡答案"]:disabled' : '.question-card input[aria-label="题卡答案"]:not(:disabled)')
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), expected)
  if (!closed) {
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '', '刷新不能恢复已提交的待补答旧值')
   await page.$eval('textarea[aria-label="给教练的消息"]', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
   await page.type('.question-card input[aria-label="题卡答案"]', '9')
   await page.$eval('.question-card button.primary', button => button.click())
   await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
   assert.equal(submissions.length, 3)
   assert.equal(submissions[2].message, '9', '新补答只从题卡读取，不回退到讨论框')
   assert.notEqual(submissions[2].requestId, submissions[0].requestId)
  }
 } finally { await browser.close() }
})

for (const outcome of ['assessed', 'unassessed', 'legacy', 'race', 'replaced']) for (const fromCard of [true, false]) test(`review #1057: pause recovery ${outcome} ${fromCard ? 'card' : 'composer'} reconciles the exact assessed request`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(5000); await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1055, activeRole: 'student' })) + '.synthetic'); localStorage.setItem('xy-role', 'student') })
  // A previous unclear answer has the same text; identity must distinguish the new unassessed attempt.
  const round = { id: 'pause-fill', prompt: '填写答案', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [{ answer: '8', verdict: 'unclear', requestId: 'previous-answer' }] }
  const snapshot = { sessionId: '10551055-1055-4055-8055-105510551055', wrongQuestionId: 1055, version: 2, phase: 'guide', viewPhase: 'practice', question: { title: '合成暂停恢复', hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', canContinue: false, rounds: [round] } }
  const submissions = []
  // A network failure now triggers a read. Keep this test about assessment
  // arriving between that read (including legacy reload) and the user's pause.
  const beforeAssessment = structuredClone(snapshot)
  let pausing = false
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(request.postData()); submissions.push(body)
    if (submissions.length === 1) {
     assert.equal(body.action, 'dialogue_answer')
     if (outcome === 'replaced') return request.abort('failed')
     if (['unassessed', 'race'].includes(outcome)) snapshot.dialoguePending = body
     else {
      round.responses.push({ answer: body.message, verdict: 'unclear', ...(['assessed', 'race'].includes(outcome) ? { requestId: body.requestId } : {}) })
      snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId }); snapshot.version++
     }
     return request.abort('failed')
    }
    if (body.action === 'dialogue_pause' && outcome === 'race' && snapshot.dialoguePending) {
     // Original assessment commits after pause's GET, before its POST reaches CAS.
     round.responses.push({ answer: snapshot.dialoguePending.message, verdict: 'unclear', requestId: snapshot.dialoguePending.requestId })
     snapshot.messages.push({ role: 'user', content: snapshot.dialoguePending.message, requestId: snapshot.dialoguePending.requestId })
     delete snapshot.dialoguePending; snapshot.version++
    }
    if (body.version !== snapshot.version) return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ message: '状态已更新，请同步进度', statusCode: 409 }) })
    if (body.action === 'dialogue_pause') {
     snapshot.dialoguePractice.status = 'paused'
     if (snapshot.dialoguePending) {
      snapshot.dialoguePractice.draftAnswer = snapshot.dialoguePending.message
      snapshot.messages.push({ role: 'user', content: snapshot.dialoguePending.message, requestId: snapshot.dialoguePending.requestId })
      delete snapshot.dialoguePending
     } else snapshot.dialoguePractice.draftAnswer = body.message
    } else if (body.action === 'dialogue_resume') snapshot.dialoguePractice.status = 'active'
    else {
     assert.equal(body.action, 'dialogue_answer')
     round.responses.push({ answer: body.message, verdict: 'correct', requestId: body.requestId }); round.closed = true
     snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
    }
    snapshot.version++; return reply(snapshot)
   }
   if (path.endsWith('/coaching')) return reply(outcome === 'assessed' && !pausing ? beforeAssessment : snapshot)
   return reply(null)
  })
  const clickText = text => page.evaluate(text => { const button = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text); if (!button) throw Error('Missing button: ' + text); button.click() }, text)
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
  await page.type('.question-card input[aria-label="题卡答案"]', '8')
  const composerDraft = fromCard ? '我还想问中间项的符号' : '8'
  await page.type('textarea[aria-label="给教练的消息"]', composerDraft)
  await page.$eval('.question-card button.primary', button => button.click())
  await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('重试原请求')) && ![...document.querySelectorAll('button')].find(button => button.textContent.trim() === '重试原请求')?.disabled)
  if (!fromCard) await restoreLegacyComposerIntent(page)
  assert.equal(submissions.length, 1, 'an older receipt with the same answer must not be replayed')
  pausing = true
  if (outcome === 'replaced') {
   // The local answer never arrived. Another tab has already finished generating a new card.
   round.closed = true
   snapshot.dialoguePractice.rounds.push({ ...round, id: 'new-card', prompt: '另一页的新题', responses: [], closed: false })
   snapshot.version++
   await clickText('暂停')
   await page.waitForSelector('[data-practice-round="new-card"]')
   await page.waitForFunction(() => ![...document.querySelectorAll('button')].some(button => button.textContent.trim() === '停止'))
   assert.deepEqual(submissions.map(body => body.action), ['dialogue_answer'], '旧页只同步，不得暂停另一页已换好的题')
   assert.equal(snapshot.dialoguePractice.status, 'active')
   const newAnswer = '[data-practice-round="new-card"] input[aria-label="题卡答案"]'
   assert.equal(await page.$eval(newAnswer, el => el.value), '')
   assert.equal(await page.$eval(newAnswer, el => el.disabled), false, '同步后可以直接答新题，不需要重试旧作答')
   await page.type(newAnswer, '9')
   assert.equal(await page.$eval(newAnswer, el => el.value), '9')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), composerDraft)
   return
  }
  await clickText('暂停')
  if (outcome === 'race') {
   await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('状态已更新')))
   await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
   await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('上次请求尚未确认')))
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '', '刷新后的暂停重试仍保留被替换作答身份以核对评估')
   await clickText('重试原请求')
   await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes('状态已更新')))
   await clickText('同步进度')
   await page.waitForFunction(() => !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
   await clickText('暂停')
  }
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === '继续练习' && !button.disabled) && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  assert.equal(submissions[1].action, 'dialogue_pause')
  const expected = fromCard && !['assessed', 'race'].includes(outcome) ? '8' : ''
  const expectedComposer = fromCard ? composerDraft : ['assessed', 'race'].includes(outcome) ? '' : '8'
  assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), expected, '只有本次请求确实评估过才清理草稿')
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), expectedComposer)
  await clickText('继续练习')
  await page.waitForFunction(() => !document.querySelector('.question-card input[aria-label="题卡答案"]')?.disabled && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), expectedComposer, '恢复控制命令保留独立聊天草稿')
  await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')
  assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), expected, '重载保持已评估/未评估的区别')
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), expectedComposer, '恢复后刷新仍保留独立聊天草稿')
  if (['assessed', 'race'].includes(outcome)) {
   await page.$eval('textarea[aria-label="给教练的消息"]', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
   await page.type('.question-card input[aria-label="题卡答案"]', '9')
  }
  else if (!fromCard) await page.type('.question-card input[aria-label="题卡答案"]', '8')
  await page.$eval('.question-card button.primary', button => button.click())
  await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  assert.equal(submissions.length, outcome === 'race' ? 6 : 4); assert.equal(submissions.at(-2).action, 'dialogue_resume')
  assert.equal(submissions.at(-1).message, ['assessed', 'race'].includes(outcome) ? '9' : '8')
  assert.notEqual(submissions.at(-1).requestId, submissions[0].requestId)
  console.log('PAUSE_RECOVERY_REVIEW', JSON.stringify({ outcome, fromCard, expected, expectedComposer, submitted: submissions.at(-1).message }))
 } finally { await browser.close() }
})

for (const fromCard of [true, false]) test(`main integration: unassessed card preserves ${fromCard ? 'nonempty' : 'empty'} discussion draft through refresh`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 try {
  const page = await browser.newPage(); page.setDefaultTimeout(5000)
  await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1055, activeRole: 'student' })) + '.synthetic'); localStorage.setItem('xy-role', 'student') })
  const round = { id: 'safe-fill', prompt: '填写答案', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
  const snapshot = { sessionId: '10551055-1055-4055-8055-105510551055', wrongQuestionId: 1055, version: 1, phase: 'guide', viewPhase: 'practice', question: { title: '合成安全讨论回退', hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', rounds: [round] } }
  const submissions = []
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(request.postData()); submissions.push(body)
    assert.equal(body.action, 'dialogue_answer')
    snapshot.version++; snapshot.messages.push({ role: 'user', content: body.message, requestId: body.requestId })
    if (submissions.length === 1) {
     snapshot.dialoguePractice.draftAnswer = body.message
     snapshot.messages.push({ role: 'assistant', content: '这次作答暂时无法可靠核对，你的回答已保留。可以继续和教练讨论，或换一道练习。' })
    } else {
     delete snapshot.dialoguePractice.draftAnswer
     round.responses.push({ answer: body.message, verdict: 'correct', requestId: body.requestId }); round.closed = true
    }
    return reply(snapshot)
   }
   if (path.endsWith('/coaching')) return reply(snapshot)
   return reply(null)
  })
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
  await page.type('.question-card input[aria-label="题卡答案"]', '8')
  if (fromCard) await page.type('textarea[aria-label="给教练的消息"]', '独立聊天草稿')
  await page.click('.question-card button.primary')
  await page.waitForFunction(() => document.querySelector('[role="log"]')?.textContent.includes('暂时无法可靠核对') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  assert.equal(round.responses.length, 0, '安全讨论成功响应不代表已评估')
  await page.reload(); await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), fromCard ? '独立聊天草稿' : '')
  assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]', el => el.value), '8')
  await page.click('.question-card button.primary')
  await page.waitForFunction(() => document.querySelector('.question-card')?.textContent.includes('已作答') && !document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  assert.equal(submissions.length, 2); assert.equal(submissions[1].message, '8'); assert.notEqual(submissions[0].requestId, submissions[1].requestId)
  assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', el => el.value), fromCard ? '独立聊天草稿' : '')
 } finally { await browser.close() }
})

for (const closed of [false, true]) test(`upgrade recovery: legacy answer source remains unknown (${closed ? 'closed' : 'unclear'}) and preserves independent composer`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid='10551055-1055-4055-8055-105510551055', draft='跨版本独立聊天草稿'
 try {
  const page=await browser.newPage();page.setDefaultTimeout(5000)
  await page.evaluateOnNewDocument(({sid,draft})=>{
   localStorage.setItem('xy-token','e30.'+btoa(JSON.stringify({sub:1055,activeRole:'student'}))+'.synthetic');localStorage.setItem('xy-role','student')
   const key='photo-coach-draft:'+sid
   if(!sessionStorage.getItem('legacy-upgrade-seeded')){
    sessionStorage.setItem(key,JSON.stringify({practice:draft}));sessionStorage.setItem(key+':cards',JSON.stringify({'legacy-fill':'8'}))
    sessionStorage.setItem(key+':pending',JSON.stringify({path:'/action',stream:false,body:{action:'dialogue_answer',questionId:'legacy-fill',requestId:'legacy-answer',message:'8',version:1}}))
    sessionStorage.setItem('legacy-upgrade-seeded','yes')
   }
  },{sid,draft})
  const round={id:'legacy-fill',prompt:'填写答案',questionType:'fill_blank',responseMode:'open',options:[],multiple:false,closed,responses:[{answer:'8',verdict:closed?'correct':'unclear',requestId:'legacy-answer'}]}
  const snapshot={sessionId:sid,wrongQuestionId:1055,version:2,phase:'guide',viewPhase:'practice',question:{title:'旧客户端升级恢复',hasSourceImage:false},messages:[{role:'user',content:'8',requestId:'legacy-answer'}],dialoguePractice:{status:'active',rounds:[round]}}
  const actions=[]
  await page.setRequestInterception(true)
  page.on('request',request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify(data)})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path.endsWith('/coaching/action')){
    const body=JSON.parse(request.postData());actions.push(body);assert.equal(body.action,'dialogue_pause')
    snapshot.dialoguePractice.status='paused';snapshot.dialoguePractice.draftAnswer=body.message;snapshot.version++
    return reply(snapshot)
   }
   if(path.endsWith('/coaching'))return reply(snapshot)
   return reply(null)
  })
  const check=async()=>{
   await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',el=>el.value),draft,'未知旧来源不能在load恢复前清空独立草稿')
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]',el=>el.value),closed?'8':'')
  }
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`);await check()
  await page.reload();await check()
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='暂停').click())
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='继续练习'&&!button.disabled))
  await check();await page.reload();await check()
  assert.equal(actions.length, 1)
  assert.equal(actions[0].message, '', '暂停不得上传独立聊天草稿')
  assert.equal(actions[0].expectedPendingRequestId, null)
  assert.equal('preserveComposer' in actions[0],false);assert.equal('submittedAnswer' in actions[0],false)
 }finally{await browser.close()}
})

for (const { legacyLocal, recoveryButton, mobile } of [
 { legacyLocal: true, recoveryButton: '重试原请求', mobile: false },
 { legacyLocal: false, recoveryButton: '继续处理', mobile: false },
 { legacyLocal: true, recoveryButton: '继续处理', mobile: true },
].filter(({ mobile }) => includeMobile || !mobile)) test(`upgrade recovery: ${mobile ? 'mobile with both pending notices' : legacyLocal ? 'legacy local retry' : 'server pending retry'} keeps safe discussion in the card`, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser=await puppeteer.launch({executablePath:chrome,headless:true,args:['--no-sandbox']})
 const sid='10551055-1055-4055-8055-105510551055',draft=legacyLocal?'独立重试草稿':''
 const command={action:'dialogue_answer',questionId:'legacy-safe',requestId:'legacy-retry',message:'8',version:1}
 try {
  const page=await browser.newPage();page.setDefaultTimeout(5000)
  if (mobile) await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true})
  await page.evaluateOnNewDocument(({sid,draft,command,legacyLocal})=>{
   localStorage.setItem('xy-token','e30.'+btoa(JSON.stringify({sub:1055,activeRole:'student'}))+'.synthetic');localStorage.setItem('xy-role','student')
   if(!sessionStorage.getItem('legacy-safe-seeded')){
    const key='photo-coach-draft:'+sid;sessionStorage.setItem(key,JSON.stringify({practice:draft}))
    if(legacyLocal)sessionStorage.setItem(key+':pending',JSON.stringify({path:'/action',stream:false,body:command}))
    sessionStorage.setItem('legacy-safe-seeded','yes')
   }
  },{sid,draft,command,legacyLocal})
  const round={id:'legacy-safe',prompt:'填写答案',questionType:'fill_blank',responseMode:'open',options:[],multiple:false,closed:false,responses:[]}
  const snapshot={sessionId:sid,wrongQuestionId:1055,version:1,phase:'guide',viewPhase:'practice',question:{title:'旧来源安全重试',hasSourceImage:false},messages:[],dialoguePending:command,dialoguePractice:{status:'active',rounds:[round]}}
  const actions=[]
  await page.setRequestInterception(true)
  page.on('request',request=>{
   const path=new URL(request.url()).pathname
   if(!path.startsWith('/api/'))return request.continue()
   const reply=data=>request.respond({status:200,contentType:'application/json',body:JSON.stringify(data)})
   if(path==='/api/auth/me')return reply({activeRole:'student',availableRoles:['student']})
   if(path.endsWith('/coaching/action')){
    const body=JSON.parse(request.postData());actions.push(body);assert.equal(body.requestId,command.requestId)
    snapshot.version++;delete snapshot.dialoguePending;snapshot.dialoguePractice.draftAnswer='8'
    snapshot.messages.push({role:'assistant',content:'这次作答暂时无法可靠核对，你的回答已保留。'})
    return reply(snapshot)
   }
   if(path.endsWith('/coaching'))return reply(snapshot)
   return reply(null)
  })
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector('.question-card input[aria-label="题卡答案"]')
  if (mobile) {
   await page.waitForFunction(() => document.querySelector('.learning-panel > .error')?.textContent.includes('上次请求尚未确认')
    && document.querySelector('.learning-panel')?.textContent.includes('作答已保存，判定尚未完成'))
   assert.equal(await page.$eval('.photo-session-coach button[type="submit"]', button => button.disabled), true)
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]', input => input.value), draft)
  }
  const capture = async phase => {
   if (!mobile || !process.env.PHOTO_LAYOUT_SCREENSHOTS) return
   await mkdir(process.env.PHOTO_LAYOUT_SCREENSHOTS, {recursive:true})
   await page.screenshot({path:join(process.env.PHOTO_LAYOUT_SCREENSHOTS, `issue-1005-${phase}.png`)})
  }
  await capture('both-pending')
  const recovery = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/coaching/action'))
   .catch(() => null)
  await page.evaluate(label=>{
   const button=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===label)
   if (!button || button.disabled) throw Error('恢复按钮未启用')
   button.click()
  },recoveryButton)
  assert.ok(await recovery, '恢复按钮必须发送原练习请求')
  await page.waitForFunction(()=>document.querySelector('[role="log"]')?.textContent.includes('暂时无法可靠核对')&&!document.querySelector('textarea[aria-label="给教练的消息"]')?.readOnly)
  if (mobile) assert.equal(await page.$eval('.photo-session-coach button[type="submit"]', button => button.disabled), false)
  await capture('recovered')
  for(const reload of [false,true]){
   if(reload){await page.reload();await page.waitForSelector('.question-card input[aria-label="题卡答案"]:not(:disabled)')}
   assert.equal(await page.$eval('textarea[aria-label="给教练的消息"]',el=>el.value),draft)
   assert.equal(await page.$eval('.question-card input[aria-label="题卡答案"]',el=>el.value),'8')
  }
  assert.deepEqual(actions,[command]);assert.equal(round.responses.length,0)
 }finally{await browser.close()}
})

// Check before click/type, which would silently scroll the element into view.
const visible = (page, selector) => page.$eval(selector, node => {
 const rect = node.getBoundingClientRect()
 const clip = node.closest('.conversation').getBoundingClientRect()
 return rect.top >= clip.top && rect.bottom <= clip.bottom && node.contains(document.elementFromPoint(rect.left + 8, rect.top + 12))
})

for (const scenario of ['刷新定位', '关页重进', '完成回看', '共享存储写满', '迟到判分', '继续另一页的提示', '重试另一页的同文作答', '远端重试中刷新', '重试已送出的原稿']) test('电脑端拍题恢复 · ' + scenario, { skip: !base || !chrome, timeout: 40000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '15431543-1543-4543-8543-154315431543'
 const round = { id: 'current', prompt: '长 12 厘米，宽 7 厘米，长方形的周长是多少厘米？', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
 const previous = { ...round, id: 'previous', prompt: '长 9 厘米，宽 4 厘米，求周长。', closed: true }
 const snapshot = { sessionId: sid, wrongQuestionId: 1055, version: 5, phase: 'guide', viewPhase: 'practice',
  question: { title: '长 8 厘米，宽 5 厘米，求长方形周长。', hasSourceImage: false },
  messages: Array.from({ length: 7 }, (_, index) => ({ role: 'assistant', content: '步骤 ' + (index + 1) + '，先看清长和宽。' })),
  dialoguePractice: { status: 'active', canContinue: false, rounds: [previous, round] } }
 const field = '[data-practice-round="current"] input[aria-label="题卡答案"]'
 const composer = 'textarea[aria-label="给教练的消息"]'
 const draft = '我还想问为什么要先加再乘，先留在这里。'
 const writes = []
 let finishAnswer
 async function openPage(student = 1543) {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.setViewport({ width: 1820, height: 896 })
  await page.evaluateOnNewDocument(sub => {
   localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub, activeRole: 'student' })) + '.synthetic')
   localStorage.setItem('xy-role', 'student')
  }, student)
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching') && request.method() === 'GET') return reply(snapshot)
   if (path.endsWith('/coaching/action') && request.method() === 'POST') {
    const action = JSON.parse(request.postData())
    writes.push(action)
    if (scenario === '迟到判分') {
     finishAnswer = () => {
      round.responses.push({ requestId: action.requestId, answer: action.message, verdict: 'incorrect', feedback: '请核对计算' })
      snapshot.version++
      return reply(snapshot)
     }
     return
    }
    if (scenario === '重试已送出的原稿' && !snapshot.dialoguePending) {
     snapshot.dialoguePending = action
     return request.abort('failed')
    }
    if (['重试另一页的同文作答', '远端重试中刷新', '重试已送出的原稿', '共享存储写满'].includes(scenario)) {
     if (scenario === '远端重试中刷新' && writes.length === 1) return request.abort('failed')
     delete snapshot.dialoguePending
     round.responses.push({ requestId: action.requestId, answer: action.message, verdict: 'incorrect', feedback: '请核对计算' })
     snapshot.version++
     return reply(snapshot)
    }
    if (scenario === '继续另一页的提示') {
     delete snapshot.dialoguePending
     snapshot.version++
     snapshot.messages.push({ role: 'user', requestId: action.requestId, content: action.message })
     return reply(snapshot)
    }
   }
   return reply(null)
  })
  await page.goto(`${base}/student/ai-teacher/wrong-question/1055`)
  await page.waitForSelector(field)
  return page
 }
 const values = page => page.evaluate((field, composer) => [document.querySelector(field).value, document.querySelector(composer).value], field, composer)
 try {
  if (scenario === '完成回看') {
   round.closed = true
   round.responses.push({ requestId: 'answer-38', answer: '38', verdict: 'correct', feedback: '长与宽的和乘 2。' })
   snapshot.dialoguePractice.canContinue = true
   snapshot.canComplete = true
   const page = await openPage()
   assert.ok(await page.$('.learning-controls .practice-actions button'), '答对但未主动完成时仍能练习')
   snapshot.completion = { completedAt: '2026-12-18T07:00:00Z' }
   snapshot.version++
   await page.reload()
   await page.waitForSelector('.coaching-completed')
   assert.deepEqual(await page.$$eval('.learning-controls .practice-actions button', nodes => nodes.map(node => node.textContent.trim())), [])
   assert.equal(await page.$eval(field, node => node.disabled && node.value), '38')
   assert.ok(await visible(page, '[data-practice-round="current"] .practice-feedback'))
   assert.match(await page.$eval('.learning-controls', node => node.innerText), /返回错题本/)
   await page.type(composer, draft)
   assert.deepEqual(await values(page), ['38', draft])
  } else {
   const page = await openPage()
   await page.type(field, '38')
   await page.type(composer, draft)
   if (scenario === '共享存储写满') {
    await page.evaluate(() => {
     const set = Storage.prototype.setItem
     Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith('photo-coach-text:')) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, key, value)
     }
    })
    await page.type(field, '0')
    await page.type(composer, '补充')
    await page.reload()
    await page.waitForSelector(field)
    assert.deepEqual(await values(page), ['380', draft + '补充'], '本页最新输入优先于写满前的旧副本')
    snapshot.dialoguePending = { action: 'dialogue_answer', requestId: 'other-attempt', questionId: round.id, message: '38' }
    await page.reload()
    await page.waitForSelector('.learning-panel > [role=status] button')
    await page.click('.learning-panel > [role=status] button')
    await page.waitForSelector('.practice-feedback')
    assert.deepEqual(writes.map(action => action.message), ['38'])
    assert.deepEqual(await values(page), ['380', draft + '补充'], '远端回执也不能清理仅在本页暂存的新稿')
    return
   } else if (scenario === '迟到判分') {
    const editor = await openPage()
    await page.bringToFront()
    const sent = page.waitForRequest(request => request.url().endsWith('/coaching/action'))
    await page.click('[data-practice-round="current"] button.primary')
    await sent
    await editor.bringToFront()
    await editor.locator(field).fill('39')
    await editor.locator(field).fill('38')
    await finishAnswer()
    await page.waitForSelector('.practice-feedback')
    assert.equal(writes.length, 1)
    assert.equal(writes[0].message, '38')
    assert.equal(await page.$eval(field, node => node.value), '')
    assert.deepEqual(await values(await openPage()), ['38', draft], '已判请求不能清掉别页重新输入的同文草稿')
    return
   } else if (['重试另一页的同文作答', '远端重试中刷新', '重试已送出的原稿'].includes(scenario)) {
    const original = scenario === '重试已送出的原稿'
    const reload = scenario === '远端重试中刷新'
    if (original) {
     await page.click('[data-practice-round="current"] button.primary')
     await page.waitForSelector('.learning-panel > .error')
     await page.close()
    } else snapshot.dialoguePending = { action: 'dialogue_answer', requestId: 'other-attempt', questionId: round.id, message: '38' }
    const retry = await openPage()
    await retry.click('.learning-panel > [role=status] button')
    if (reload) {
     await retry.waitForSelector('.learning-panel > .error')
     await retry.reload()
     await retry.waitForSelector('.learning-panel > .error button:not(:disabled)')
     await retry.click('.learning-panel > .error button:not(:disabled)')
    }
    await retry.waitForSelector('.practice-feedback')
    assert.equal(writes.length, original || reload ? 2 : 1)
    assert.equal(writes.at(-1).requestId, original ? writes[0].requestId : 'other-attempt')
    assert.equal('preserveAnswer' in writes.at(-1), false)
    const expected = [original ? '' : '38', draft]
    assert.deepEqual(await values(retry), expected, '当前页只能清除原请求实际发送的草稿')
    assert.deepEqual(await values(await openPage()), expected, '新页也只能清除原请求实际发送的草稿')
    return
   } else if (scenario === '继续另一页的提示') {
    snapshot.dialoguePending = { action: 'dialogue_chat', requestId: 'other-hint', message: '给我一点提示' }
    await page.reload()
    await page.waitForSelector('.learning-panel > [role=status] button')
    await page.click('.learning-panel > [role=status] button')
    await page.waitForFunction(() => !document.querySelector('.learning-panel > [role=status] button') && !document.querySelector('textarea[aria-label="给教练的消息"]').readOnly)
    assert.equal(writes.length, 1)
    assert.equal(writes[0].message, '给我一点提示')
    assert.deepEqual(await values(page), ['38', draft])
    assert.deepEqual(await values(await openPage()), ['38', draft])
    return
   } else if (scenario === '刷新定位') {
    for (const status of ['active', 'paused']) {
     snapshot.dialoguePractice.status = status
     snapshot.version++
     await page.reload()
     await page.waitForSelector(field)
     assert.deepEqual(await values(page), ['38', draft])
     assert.equal(await page.$eval(field, node => node.disabled), status === 'paused')
     assert.ok(await visible(page, field), status + ' 恢复后输入框应落在对话可视区内')
     assert.match(await page.$eval('[data-practice-round="previous"]', node => node.innerText), /已换题/)
    }
   } else {
    await page.close()
    const reopened = await openPage()
    assert.deepEqual(await values(reopened), ['38', draft], '新标签页恢复两个独立草稿')
    const editor = await openPage()
    await editor.type(field, '0')
    await editor.type(composer, '新追问')
    await reopened.goto('about:blank')
    await editor.close()
    const latest = await openPage()
    assert.deepEqual(await values(latest), ['380', draft + '新追问'], '旧页退出不覆盖新页输入')
    const clear = await openPage()
    for (const selector of [composer, field]) {
     await clear.$eval(selector, node => { node.focus(); node.select() })
     await clear.keyboard.press('Backspace')
    }
    assert.deepEqual(await values(clear), ['', ''], '先核对编辑页已清空')
    await latest.reload()
    await latest.waitForSelector(field)
    assert.deepEqual(await values(latest), ['', ''], '另一页清空后旧标签页刷新不能复活内容')
    await clear.close()
    await latest.type(composer, draft)
    await latest.close()
    const other = await openPage(1544)
    assert.deepEqual(await values(other), ['', ''], '同一浏览器切换学生后不回填')
    await other.type(field, '7')
    // Leave the coach before signing out to exercise cleanup without its component.
    await other.goto(`${base}/student/wrong-book`)
    await other.waitForSelector('.logout-btn')
    await other.click('.logout-btn')
    await other.waitForFunction(() => location.pathname === '/login' || document.querySelector('.install-shortcut-dismiss'))
    if (await other.$('.install-shortcut-dismiss')) await other.click('.install-shortcut-dismiss')
    await other.waitForFunction(() => !localStorage.getItem('xy-token'))
    await other.close()
    assert.deepEqual(await values(await openPage(1544)), ['', ''], '退出后同一学生重新登录不继承上次草稿')
   }
  }
  assert.deepEqual(writes, [], '恢复不能自动提交或生成')
 } finally { await browser.close() }
})

for (const scenario of ['generate', 'rapid', 'resume', 'recover', 'history', 'map', 'return', 'pauseHistory']) test('电脑端长题卡定位 · ' + scenario, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '15431543-1543-4543-8543-154315431548'
 const evidence = process.env.PHOTO_CARD_EVIDENCE_DIR
 const generate = scenario === 'generate' || scenario === 'map', resume = scenario === 'resume'
 const returning = scenario === 'return', pauseHistory = scenario === 'pauseHistory'
 const history = scenario === 'history' || pauseHistory
 const weak = scenario === 'recover' || scenario === 'history' || returning
 const existing = resume || returning || pauseHistory
 const blanks = Array.from({ length: 16 }, (_, i) => ({ id: 'blank-' + (i + 1) }))
 const short = { questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, responses: [] }
 const longRound = id => ({ ...short, id, closed: false, blanks,
  prompt: blanks.map((_, i) => `第${i + 1}空：求 x + ${i + 2} = 20 的解。`).join('\n\n') })
 const rounds = generate ? [] : Array.from({ length: 4 }, (_, i) => ({
  ...short, id: 'earlier-' + i, prompt: `求 x + ${i + 1} = 10 的解。`, closed: existing || i < 3 }))
 if (existing) rounds.push(longRound('current'))
 const snapshot = { sessionId: sid, desktopPhotoSolve: true, wrongQuestionId: null, version: 5,
  phase: 'guide', viewPhase: generate || returning ? 'guide' : 'practice', question: { title: '一元一次方程', hasSourceImage: false },
  learningMap: { content: '先观察等式两边。\n\n'.repeat(scenario === 'map' ? 110 : 1) },
  messages: [{ role: 'assistant', content: '等式两边同时减去相同的数。' }],
  ...(!generate ? { dialoguePractice: { status: 'active', rounds } } : {}) }
 const posts = []
 let reads = 0, release, reading, recording, pausing = false
 const readback = new Promise(resolve => { reading = resolve })
 const waiting = new Promise(resolve => { release = resolve })
 async function openPage() {
  const page = await browser.newPage()
  page.setDefaultTimeout(6000)
  await page.setViewport({ width: 1366, height: 768 })
  await page.evaluateOnNewDocument(() => {
   localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic')
   localStorage.setItem('xy-role', 'student')
  })
  await page.setRequestInterception(true)
  page.on('request', async request => {
   const path = new URL(request.url()).pathname
   if (!path.startsWith('/api/')) return request.continue()
   const reply = (data, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching') && request.method() === 'GET') {
    if (pausing || (weak && posts.length)) {
     reads++
     if (history) { reading(); await waiting }
    }
    return reply(snapshot)
   }
   if (!path.endsWith('/coaching/action')) return reply(null)
   const body = JSON.parse(request.postData())
   posts.push(body)
   if (body.action === 'dialogue_pause') snapshot.dialoguePractice.status = 'paused'
   else if (body.action === 'dialogue_resume') snapshot.dialoguePractice.status = 'active'
   else if (returning) snapshot.viewPhase = 'practice'
   else {
    if (rounds.length) rounds.at(-1).closed = true
    rounds.push(longRound(body.requestId))
    snapshot.viewPhase = 'practice'
    snapshot.dialoguePractice = { status: 'active', rounds }
    snapshot.messages.push({ role: 'user', requestId: body.requestId, content: body.message || '针对这里练一下' },
     { role: 'assistant', roundId: body.requestId, content: '按顺序填写各空。' })
   }
   snapshot.version++
   return weak ? reply({ message: '网关超时' }, 504) : reply(snapshot)
  })
  await page.goto(`${base}/student/photo-study/sessions/${sid}`)
  await page.waitForSelector('.phase-steps button:nth-child(3):not(:disabled)')
  return page
 }
 try {
  let page = await openPage()
  if (scenario === 'map') {
   const start = await page.$eval('.conversation', log => {
    log.scrollTop = log.scrollHeight
    return log.scrollTop
   })
   assert.ok(start > 2500, '长讲解切到题卡时会缩短可滚动距离')
  }
  const click = label => page.evaluate(label => [...document.querySelectorAll('.practice-actions button')].find(b => b.textContent.trim() === label).click(), label)
  const shot = async name => {
   if (evidence) await page.screenshot({ path: join(evidence, `desktop-focus-${scenario}-${name}.png`) })
  }
  if (evidence) {
   await mkdir(evidence, { recursive: true })
   if (!resume) recording = await page.screencast({ path: join(evidence, `desktop-focus-${scenario}.webm`), fps: 12, overwrite: true })
   await shot('before')
  }
  const field = '[data-practice-round] input[aria-label="题卡第1空"]'
  if (resume) {
   const composer = 'textarea[aria-label="给教练的消息"]'
   const positions = {}
   const check = async (name, paused) => {
    await page.waitForSelector(field + (paused ? ':disabled' : ':not(:disabled)'))
    assert.deepEqual(await page.$$eval('[data-practice-round]', cards => cards.map(c => c.dataset.practiceRound)), rounds.map(r => r.id))
    assert.equal(await page.$eval(field, node => node.value), '18')
    assert.equal(await page.$eval(composer, node => node.value), '为什么两边都要减')
    await shot(name)
    positions[name] = await visible(page, field)
   }
   await page.waitForSelector(field + ':not(:disabled)')
   assert.ok(await visible(page, field), '首次进入已有五题的会话应能直接填写第五题')
   await page.type(field, '18')
   await page.type(composer, '为什么两边都要减')
   await page.reload()
   await check('reload', false)
   await click('暂停')
   await page.waitForFunction(() => [...document.querySelectorAll('.practice-actions button')].some(b => b.textContent.trim() === '继续练习' && !b.disabled))
   await check('paused', true)
   await page.close()
   page = await openPage()
   await check('reopened', true)
   await click('继续练习')
   await check('resumed', false)
   assert.deepEqual(posts.map(p => p.action), ['dialogue_pause', 'dialogue_resume'])
   assert.deepEqual(positions, { reload: true, paused: true, reopened: true, resumed: true }, '刷新、暂停、重进和继续后首空均在可视区')
   return
  }
  if (generate || returning) await page.click('.phase-steps button:nth-child(3)')
  else if (pauseHistory) { pausing = true; await click('暂停') }
  else await click('再练一道')
  if (history) {
   await readback
   const rect = await page.$eval('.conversation', log => ({ x: log.getBoundingClientRect().left + 30, y: log.getBoundingClientRect().top + 40, top: log.scrollTop }))
   assert.ok(rect.top > 0)
   await page.mouse.move(rect.x, rect.y)
   await page.mouse.wheel({ deltaY: -3000 })
   await page.waitForFunction(() => document.querySelector('.conversation').scrollTop === 0)
   await shot('reading')
   release()
  }
  if (pauseHistory) {
   await page.waitForFunction(() => [...document.querySelectorAll('.practice-actions button')].some(b => b.textContent.trim() === '继续练习' && !b.disabled))
  } else await page.waitForSelector(field + ':not(:disabled)')
  if (scenario === 'rapid') for (let i = 0; i < 6; i++) await click('再练一道')
  if (evidence) await new Promise(resolve => setTimeout(resolve, 700))
  await shot('result')
  assert.deepEqual(posts.map(p => p.action), [generate || returning ? 'navigate' : pauseHistory ? 'dialogue_pause' : 'dialogue_adjust'])
  if (generate || returning) assert.equal(posts[0].viewPhase, 'practice')
  if (weak || pauseHistory) assert.equal(reads, 1, '只查询一次会话')
  assert.equal(await page.$eval(field, node => node.closest('[data-practice-round]').dataset.practiceRound), existing ? 'current' : posts[0].requestId)
  if (history) assert.equal(await page.$eval('.conversation', log => log.scrollTop), 0, '等待时上翻后，新题到达不能强拉离开历史')
  else assert.ok(await visible(page, field), '新题首空在点击前必须可见且命中')
 } finally { try { await recording?.stop() } finally { await browser.close() } }
})

for (const serverOnly of [false, true]) test('变式出题有进度，刷新后只读恢复同一题，再练一道保留独立图文草稿 · ' + (serverOnly ? '仅服务端记录' : '本地和服务端记录'), { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '15431543-1543-4543-8543-154315431543'
 try {
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  await page.setViewport({ width: 1440, height: 900 })
  await page.evaluateOnNewDocument(() => {
   localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic')
   localStorage.setItem('xy-role', 'student')
  })
  const snapshot = { sessionId: sid, desktopPhotoSolve: true, wrongQuestionId: null, version: 1, phase: 'guide', viewPhase: 'guide',
   question: { title: '合成变式练习', hasSourceImage: false }, learningMap: { content: '先观察等式两边。' }, messages: [] }
  const actions = []
  let reloaded = false, recoveryReads = 0
  function finishRound({ requestId, message }) {
   const rounds = snapshot.dialoguePractice?.rounds || []
   if (rounds.length) rounds.at(-1).closed = true
   rounds.push({ id: requestId, prompt: rounds.length ? '解方程 x − 2 = 5。' : '解方程 x + 1 = 3。', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] })
   snapshot.dialoguePractice = { status: 'active', rounds }
   snapshot.messages.push({ role: 'user', requestId, content: message || '针对这里练一下' }, { role: 'assistant', roundId: requestId, content: '试试这道题。' })
   snapshot.viewPhase = 'practice'
   snapshot.version++
   delete snapshot.dialoguePending
  }
  await page.setRequestInterception(true)
  page.on('request', request => {
   const path = new URL(request.url()).pathname
   if (request.isNavigationRequest() && request.frame() === page.mainFrame() && actions.length) reloaded = true
   if (!path.startsWith('/api/')) return request.continue()
   const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
   if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(request.postData())
    actions.push(body)
    if (actions.length === 1) {
     snapshot.dialoguePending = { action: body.action, requestId: body.requestId, message: body.message }
     return // The page reload interrupts the original POST while the server is still working.
    }
    if (body.action === 'dialogue_adjust') finishRound(body)
    if (body.action === 'dialogue_chat') {
     // The model ended with a safe discussion reply, but no replacement card.
     snapshot.version++
     snapshot.messages.push({ role: 'user', requestId: body.requestId, content: body.message }, { role: 'assistant', content: '这道练习暂时没准备好。' })
     return request.abort('failed')
    }
    return reply(snapshot)
   }
   if (path.endsWith('/coaching') && request.method() === 'GET') {
    if (reloaded && snapshot.dialoguePending && ++recoveryReads === 2) finishRound(actions[0])
    return reply(snapshot)
   }
   return reply(null)
  })
  await page.goto(`${base}/student/photo-study/sessions/${sid}`)
  const practice = '.phase-steps button:nth-child(3)'
  await page.waitForSelector(practice + ':not(:disabled)')
  const firstPost = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/coaching/action'))
  await page.click(practice)
  const first = JSON.parse((await firstPost).postData())
  assert.equal(first.action, 'navigate')
  assert.equal(first.viewPhase, 'practice')
  assert.ok(first.requestId)
  await page.waitForFunction(() => [...document.querySelectorAll('.learning-panel [role="status"]')].some(el => el.getClientRects().length && el.innerText.includes('出题')))
  assert.equal(await page.$eval(practice, button => button.disabled), true)
  if (serverOnly) await page.evaluate(() => sessionStorage.clear())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector(`[data-practice-round="${first.requestId}"] textarea[aria-label="题卡答案"]:not(:disabled)`, { visible: true })
  assert.equal(recoveryReads, 2, '刷新时仍在出题，自动补读才收到题卡')
  const composer = 'textarea[aria-label="给教练的消息"]'
  assert.deepEqual(actions, [first], '恢复只读取进度，不能重复出题')
  if (serverOnly) {
   // A different tab requested an easier exercise while this tab had its own draft.
   await page.type(composer, '先别忘了移项的问题')
   snapshot.dialoguePending = { action: 'dialogue_adjust', message: '简单一点', requestId: 'another-tab-adjust' }
   await page.reload({ waitUntil: 'domcontentloaded' })
   const resume = '.learning-panel > [role="status"] button:first-of-type:not(:disabled)'
   await page.waitForSelector(resume)
   assert.equal(await page.$eval(resume, button => button.textContent.trim()), '继续处理')
   assert.equal(await page.$eval(composer, field => field.value), '先别忘了移项的问题')
   await page.click(resume)
   await page.waitForSelector('[data-practice-round="another-tab-adjust"] textarea:not(:disabled)')
   assert.equal(actions.length, 2)
   assert.equal(actions[1].requestId, 'another-tab-adjust')
   assert.equal(await page.$eval(composer, field => field.value), '先别忘了移项的问题', '继续另一页的换题不能清除本页追问')
   return
  }
  await page.type(composer, '想问一下移项的原因')
  await page.$eval('.composer input[type="file"]', async field => {
   const blob = await new Promise(resolve => document.createElement('canvas').toBlob(resolve))
   const files = new DataTransfer()
   files.items.add(new File([blob], 'draft.png', { type: 'image/png' }))
   field.files = files.files
   field.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.waitForSelector('.coaching-image-draft img', { visible: true })
  await page.evaluate(() => [...document.querySelectorAll('.practice-actions button')].find(button => button.textContent.trim() === '再练一道').click())
  await page.waitForFunction(() => document.querySelectorAll('[data-practice-round]').length === 2 && document.querySelector('[data-practice-round]:last-of-type textarea[aria-label="题卡答案"]:not(:disabled)'))
  assert.equal(actions.length, 2)
  assert.equal(actions[1].action, 'dialogue_adjust')
  assert.equal(actions[1].message, '换一道')
  assert.notEqual(actions[1].requestId, first.requestId)
  assert.equal(await page.$eval(composer, field => field.value), '想问一下移项的原因')
  assert.match(await page.$eval('.coaching-image-draft', el => el.innerText), /draft\.png/)
  assert.ok(await page.$('.coaching-image-draft img'))
  await page.click('.coaching-image-draft button')
  await page.$eval(composer, field => { field.value = '换一道'; field.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.focus(composer)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('这道练习暂时没准备好。')
    && !document.querySelector('textarea[aria-label="给教练的消息"]').readOnly)
  assert.equal(actions.length, 3)
  assert.equal(actions[2].action, 'dialogue_chat')
  assert.equal(await page.$eval(composer, field => field.value), '', '只清掉已发出的换题文字')
  assert.equal((await page.$$('[data-practice-round]')).length, 2, '安全讨论不产生新题卡')
  assert.ok(await page.$('.practice-actions button:not(:disabled)'))
 } finally { await browser.close() }
})

const mobileScenarios = ['wake','hanging','stop']
for (const scenario of ['rapid', 'late', 'away', 'ungraded', 'other-round', ...(includeMobile ? mobileScenarios : [])]) test('变式换题与追问恢复 · ' + scenario, { skip: !base || !chrome, timeout: 30000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 let recording
 try {
  const page = await browser.newPage()
  const sid = '15431543-1543-4543-8543-154315431546'
  const otherId = '15431543-1543-4543-8543-154315431547'
  const mobile = mobileScenarios.includes(scenario)
  const evidence = process.env.PHOTO_CARD_EVIDENCE_DIR
  const shot = async name => {
   if (evidence) await page.screenshot({path:join(evidence,`practice-${scenario}-${name}.png`)})
  }
  if (evidence) await mkdir(evidence,{recursive:true})
  await page.setViewport(mobile ? {width:390,height:844,isMobile:true,hasTouch:true} : {width:1440,height:900})
  await page.evaluateOnNewDocument(() => {
   localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1543, activeRole: 'student' })) + '.synthetic')
   localStorage.setItem('xy-role', 'student')
  })
  const round = (id,n=0) => ({ id, prompt: `求 x + ${2+n} = 8 的解。`, responseMode: 'open', options: [], multiple: false, closed: false, responses: [] })
  const state = { sessionId:sid, wrongQuestionId:null, version:1, phase:'practice', viewPhase:'practice',
   question:{title:'一元一次方程',hasSourceImage:false}, messages:[{role:'assistant',roundId:'first',content:'试试看。'}],
   dialoguePractice:{status:'active',rounds:[round('first')]} }
  let checks = 0, ready = false
  const posts = []
  function finish(body) {
   if (body.action === 'dialogue_adjust') {
    state.dialoguePractice.rounds.at(-1).closed = true
    state.dialoguePractice.rounds.push(round(body.requestId,posts.length))
   }
   state.messages.push({role:'user',requestId:body.requestId,content:body.message},
    {role:'assistant',content:'先把等式两边都减去二。',...(!mobile ? {roundId:body.requestId} : {})})
   delete state.dialoguePending
   state.version++
  }
  await page.setRequestInterception(true)
  page.on('request', req => {
   const path = new URL(req.url()).pathname
   if (!path.startsWith('/api/')) return req.continue()
   const reply = (value,status=200) => req.respond({status,contentType:'application/json',body:JSON.stringify(value)})
   if (path === '/api/auth/me') return reply({activeRole:'student',availableRoles:['student']})
   if (path.endsWith('/'+otherId+'/coaching')) return reply({...state,sessionId:otherId,version:1,
    messages:[],dialoguePractice:{status:'active',rounds:[round('other',5)]}})
   if (path.endsWith('/coaching/action')) {
    const body = JSON.parse(req.postData())
    posts.push(body)
    if (scenario === 'rapid') { finish(body); return reply(state) }
    if (scenario === 'ungraded' || scenario === 'other-round') {
     state.version++
     state.dialoguePractice.draftAnswer = body.message
     // Open answers saved without a verdict have no roundId in the history projection.
     state.messages.push({role:'user',requestId:body.requestId,content:body.message,
       ...(scenario==='other-round'?{roundId:'different'}:{})},
      {role:'assistant',content:'暂时不能判定，已保留你的作答。'})
    }
    if (scenario === 'hanging' || scenario === 'stop') return
    return reply({message:'网关超时'},504)
   }
   if (path.endsWith('/coaching') && posts.length && state.version === 1) {
    checks++
    if (scenario === 'away') return reply(state)
    const {action,message,requestId} = posts[0]
    if (mobile) {
     if (ready) finish(posts[0])
     else state.dialoguePending = {action,message,requestId}
    } else if (checks === 1) return reply({},503)
    else if (checks === 3) state.dialoguePending = {action,message,requestId}
    else if (checks === 4) finish(posts[0])
   }
   return reply(path.endsWith('/coaching') ? state : null)
  })
  const composer = 'textarea[aria-label="给教练的消息"]'
  const active = '[data-practice-round] textarea[aria-label="题卡答案"]:not(:disabled)'
  const change = () => page.evaluate(() => [...document.querySelectorAll('.practice-actions button')].find(b => b.textContent.trim() === '再练一道').click())
  await page.goto(`${base}/student/photo-study/sessions/${sid}`)
  await page.waitForSelector(active)
  if (evidence && !mobile) recording = await page.screencast({path:join(evidence,`practice-${scenario}.webm`),fps:12,overwrite:true})
  await page.type(active,'6')
  await page.type(composer,'移项为什么要变号')
  await shot('before')
  if (scenario === 'ungraded' || scenario === 'other-round') {
   await page.click('[data-practice-round] button.primary')
   await page.waitForFunction(()=>document.querySelector('.conversation').textContent.includes('暂时不能判定'),{timeout:3000})
   if (scenario === 'other-round') {
    await page.reload()
    await page.waitForSelector('.learning-panel > .error')
    assert.equal(await page.$(active),null,'不同轮的消息不能解除这次未确认的提交')
    assert.deepEqual(posts.map(b=>b.action),['dialogue_answer'])
    return
   }
   await page.waitForSelector(active,{timeout:2000})
   await page.reload()
   await page.waitForSelector(active,{timeout:2000})
   assert.equal(await page.$eval(active,n=>n.value),'6')
   assert.equal(await page.$eval(composer,n=>n.value),'移项为什么要变号')
   assert.equal(await page.$('.practice-feedback'),null)
   assert.equal(await page.$eval('.learning-controls .stage-next',n=>n.disabled),true)
   assert.deepEqual(posts.map(b=>b.action),['dialogue_answer'])
   return
  }
  if (mobile) {
   const sent = page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/coaching/action'))
   await page.click('.composer button[type="submit"]')
   await sent
   if (scenario === 'wake') await page.waitForFunction(() => document.querySelector('.learning-panel > [role="status"]')?.innerText.includes('继续处理'),{timeout:3000})
   if (scenario === 'stop') await page.click('.input-row button:not([type="submit"]):last-child')
   assert.equal(posts[0].action,'dialogue_chat')
   const devtools = await page.createCDPSession()
   const other = await browser.newPage()
   await other.bringToFront()
   await page.waitForFunction(()=>document.hidden,{polling:50,timeout:2000})
   await devtools.send('Page.setWebLifecycleState',{state:'frozen'})
   ready = true
   await devtools.send('Page.setWebLifecycleState',{state:'active'})
   await page.bringToFront()
   await page.waitForFunction(()=>!document.hidden,{polling:50,timeout:2000})
   await other.close()
   await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
   if (scenario === 'stop') {
    await page.waitForFunction(()=>document.querySelector('.learning-panel .error')?.innerText.includes('已停止等待'),{timeout:1500})
    assert.equal(checks,0)
    assert.equal(posts.length,1)
    return
   }
   await page.waitForFunction(() => document.querySelector('.conversation').innerText.includes('先把等式两边都减去二。'),{timeout:4000})
   await page.waitForSelector(active)
   await shot('recovered')
   assert.equal(await page.$eval(active,n=>n.value),'6')
   assert.equal(await page.$eval(composer,n=>n.value),'')
   assert.equal(posts.length,1)
   await page.reload()
   await page.waitForSelector(active,{timeout:4000})
   assert.equal(await page.$eval(active,n=>n.value),'6')
   assert.equal(posts.length,1)
   return
  }
  await change()
  const currentCard = '[data-practice-round]:not([data-practice-round="first"]) textarea:not(:disabled)'
  if (scenario === 'away') {
   await page.waitForFunction(()=>document.querySelector('.learning-panel > .error')?.textContent.includes('暂时没有查到'))
   await page.goto(`${base}/student/photo-study/sessions/${otherId}`)
   await page.waitForSelector('[data-practice-round="other"] textarea:not(:disabled)')
   await page.type(active,'1')
   await page.type(composer,'另一题的追问')
   finish(posts[0])
   await page.reload()
   await page.waitForSelector(active)
   assert.deepEqual(await page.$$eval('[data-practice-round]',nodes=>nodes.map(n=>n.dataset.practiceRound)),['other'])
   assert.equal(await page.$eval(active,n=>n.value),'1')
   assert.equal(await page.$eval(composer,n=>n.value),'另一题的追问')
   await page.goBack()
   await page.waitForSelector(currentCard)
   assert.deepEqual(await page.$$eval('[data-practice-round]',nodes=>nodes.map(n=>n.dataset.practiceRound)),['first',posts[0].requestId])
   assert.equal(await page.$eval(composer,n=>n.value),'移项为什么要变号')
   assert.equal(posts.length,1)
   return
  }
  if (scenario==='late') await shot('checking')
  await page.waitForSelector(currentCard,{timeout:6000})
  if (scenario === 'rapid') {
   for (let i=0;i<16;i++) { await change(); await new Promise(resolve => setTimeout(resolve,45)) }
   assert.equal(posts.length,1,'快速回包后连续点击仍只应出一道题')
   await shot('burst')
   await new Promise(resolve => setTimeout(resolve,550))
   await change()
   await page.waitForFunction(() => document.querySelectorAll('[data-practice-round]').length===3)
   assert.equal(posts.length,2,'稍后有意换题可以继续')
   assert.notEqual(posts[1].requestId,posts[0].requestId)
  } else {
   assert.equal(checks,4,'首次查询失败、早于受理、处理中、出题完成')
   await change()
   await new Promise(resolve => setTimeout(resolve,120))
   assert.equal(posts.length,1,'只回读，不重复换题')
  }
  assert.equal(await page.$eval(composer,n=>n.value),'移项为什么要变号')
  assert.equal(await page.$eval(currentCard,n=>n.value),'')
  await shot('recovered')
  await page.reload()
  await page.waitForSelector(currentCard)
  assert.deepEqual(await page.$$eval('[data-practice-round]',nodes=>nodes.map(n=>n.dataset.practiceRound)),['first',...posts.map(p=>p.requestId)])
  assert.equal(await page.$eval(composer,n=>n.value),'移项为什么要变号')
 } finally { try { await recording?.stop() } finally { await browser.close() } }
})

test('电脑版解题等待判分时说明进度，收到结果后才解锁完成', { skip: !base || !chrome, timeout: 45000 }, async () => {
 const { default: puppeteer } = await import('puppeteer-core')
 const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
 const sid = '11721172-1172-4172-8172-117211721172'
 try {
  for (const [width, desktopPhotoSolve] of desktopRows([[1440, true], [390, true], [1440, false]])) {
   const page = await browser.newPage()
   await page.setViewport({ width, height: 900 })
   await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', 'e30.' + btoa(JSON.stringify({ sub: 1172, activeRole: 'student' })) + '.synthetic')
    localStorage.setItem('xy-role', 'student')
   })
   const round = { id: 'set-new', prompt: '求实数 a 的值。', questionType: 'fill_blank', responseMode: 'open', options: [], multiple: false, closed: false, responses: [] }
   const snapshot = { sessionId: sid, desktopPhotoSolve, wrongQuestionId: null, canComplete: false, version: 1, phase: 'guide', viewPhase: 'practice', question: { title: '集合相等', hasSourceImage: false }, messages: [], dialoguePractice: { status: 'active', canContinue: false, rounds: [round] } }
   let dispatched
   const sent = new Promise(resolve => { dispatched = resolve })
   await page.setRequestInterception(true)
   const reply = (request, data) => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(data) })
   page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return request.continue()
    if (path === '/api/auth/me') return reply(request, { activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/coaching/action')) { dispatched(request); return }
    return reply(request, path.endsWith('/coaching') ? snapshot : null)
   })
   await page.goto(`${base}/student/photo-study/sessions/${sid}`)
   await page.waitForSelector('[aria-label="题卡答案"]:not(:disabled)')
   await page.type('[aria-label="题卡答案"]', '0')
   await page.click('.question-card button.primary')
   const request = await sent
   const command = JSON.parse(request.postData())
   assert.equal(command.action, 'dialogue_answer')
   assert.equal(command.questionId, round.id)
   assert.equal(await page.$eval('.learning-controls .stage-next', button => button.disabled), true)
   const desktop = width === 1440 && desktopPhotoSolve
   assert.equal(await page.$eval('.question-card button.primary', button => button.textContent.trim()), desktop ? '正在判分…' : '正在提交…')
   assert.equal(await page.$('.question-card [role="status"]') !== null, desktop)
   if (desktop && process.env.PHOTO_CARD_EVIDENCE_DIR) {
    await mkdir(process.env.PHOTO_CARD_EVIDENCE_DIR, { recursive: true })
    await page.screenshot({ path: join(process.env.PHOTO_CARD_EVIDENCE_DIR, 'desktop-grading-pending.png') })
   }
   round.closed = true
   round.responses.push({ answer: command.message, requestId: command.requestId })
   snapshot.canComplete = true
   snapshot.version++
   snapshot.messages.push({ role: 'assistant', content: '答案正确。' })
   await reply(request, snapshot)
   await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('答案正确') &&
     !document.querySelector('.learning-controls .stage-next')?.disabled && !document.querySelector('.question-card [role="status"]'))
   await page.close()
  }
 } finally { await browser.close() }
})
