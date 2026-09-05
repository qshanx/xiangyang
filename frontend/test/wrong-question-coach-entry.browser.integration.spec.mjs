import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const question = {
  id: 7, questionId: 7, resolved: false, coachingStarted: false,
  title: '已收录的错题', questionType: 'short_answer', subject: '数学',
  sourceCourseName: '', sourceLessonTitle: '', knowledgePoints: ['全等三角形'], options: [],
  userAnswer: 'BD=CD', correctAnswer: '', analysis: '', errorReason: '',
  createdAt: '2026-09-05T00:00:00.000Z', wrongCount: 1,
}

const coachSnapshot = {
  wrongQuestionId: 12, version: 1, phase: 'guide',
  messages: [{ role: 'assistant', content: '先说说你卡在哪一步。' }],
  question: { title: '识别后的错题', type: 'short_answer', subject: '数学', options: [], knowledgePoints: ['全等三角形'], userAnswer: 'BD=CD' },
  training: null,
}

test('错题确认接口返回字符串编号时，Chrome 中仍直达 AI 教练', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const fixtureDir = await mkdtemp(join(tmpdir(), 'wrong-question-coach-entry-'))
  const fixturePath = join(fixtureDir, 'question.png')
  await writeFile(fixturePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64'))
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-question-coach-entry-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request))

    await page.goto(`${baseUrl}/student/wrong-book`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForFunction(() => document.body.innerText.includes('已收录的错题'))
    await clickButton(page, '＋ 上传错题')
    const input = await page.waitForSelector('input[aria-label="选择错题图片"]')
    await input.uploadFile(fixturePath)
    await clickButton(page, '开始识别')
    await page.waitForFunction(() => document.body.innerText.includes('核对题目'))
    await clickButton(page, '确认并开始辅导')

    await page.waitForFunction(() => window.location.pathname === '/student/ai-teacher/wrong-question/12')
    await page.waitForFunction(() => document.body.innerText.includes('错题辅导'))
    assert.equal(new URL(page.url()).pathname, '/student/ai-teacher/wrong-question/12')
  } finally {
    await browser.close()
    await rm(fixtureDir, { recursive: true, force: true })
  }
})

test('错题辅导输入框按 Enter 发送，Shift+Enter 只换行', { skip: skipReason, timeout: 10_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'wrong-question-coach-enter-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests))

    await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/12`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    const textarea = await page.waitForSelector('#coach-message')
    const submitRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/student/wrong-questions/12/coaching/messages', { timeout: 1_000 })
      .then(() => true, () => false)
    await textarea.type('2 AB')
    await page.keyboard.press('Enter')
    assert.equal(await submitRequest, true, 'Enter 应直接发送给教练')
    await page.waitForFunction(() => document.body.innerText.includes('已收到你的思路'))

    await textarea.type('第一行')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Enter')
    await page.keyboard.up('Shift')
    await textarea.type('第二行')
    assert.equal(await page.$eval('#coach-message', element => element.value), '第一行\n第二行')
    assert.equal(requests.filter(request => request.path.endsWith('/coaching/messages')).length, 1, 'Shift+Enter 不应额外发送')
  } finally {
    await browser.close()
  }
})

async function clickButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value && getComputedStyle(button).display !== 'none'), {}, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value && getComputedStyle(item).display !== 'none')
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.click()
  }, label)
}

for (const initiallyStored of [true, false]) test(`原图${initiallyStored ? '读取' : '旧题补传'}、放大及刷新恢复，不丢辅导输入`, { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const fixtureDir = await mkdtemp(join(tmpdir(), 'wrong-question-original-'))
  const suppliedPhoto = process.env.SOURCE_IMAGE_BROWSER_PHOTO
  const fixturePath = join(fixtureDir, suppliedPhoto ? 'question.jpg' : 'question.png')
  const mimeType = suppliedPhoto ? 'image/jpeg' : 'image/png'
  const bytes = suppliedPhoto ? await readFile(suppliedPhoto) : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64')
  await writeFile(fixturePath, bytes)
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  let stored = initiallyStored, reads = 0, writes = 0
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'private-original-test'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path === '/api/student/wrong-questions/12/coaching') return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: { ...coachSnapshot, question: { ...coachSnapshot.question, hasSourceImage: stored } } }) })
      if (path === '/api/student/wrong-questions/12/source-image') {
        assert.match(request.headers().authorization || '', /^Bearer /, '原图读取和补传必须携带身份')
        if (request.method() === 'POST') {
          writes++
          if (!(request.headers()['content-type'] || '').startsWith('multipart/form-data; boundary=')) return void request.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: '补图必须通过 multipart 文件上传' }) })
          stored = true; return void request.respond({ status: 201, contentType: 'application/json', body: '{}' })
        }
        reads++
        return void request.respond({ status: 200, contentType: mimeType, headers: { 'Cache-Control': 'private, no-store' }, body: bytes })
      }
      void mockApi(request)
    })
    await page.goto(`${baseUrl}/student/ai-teacher/wrong-question/12`, { waitUntil: 'domcontentloaded' })
    await (await page.waitForSelector('#coach-message')).type('这段思路还没有发送')
    if (!initiallyStored) {
      await (await page.waitForSelector('input[aria-label="补传错题原图"]')).uploadFile(fixturePath)
      assert.equal(writes, 0, '选图不会未经确认直接存储')
      await clickButton(page, '确认补传原图')
      await page.waitForFunction(() => !!document.querySelector('button[aria-label="放大查看原图"]'))
      assert.equal(writes, 1)
    }
    await page.waitForFunction(() => { const img = document.querySelector('img[alt="上传的错题原图，含题目图形"]'); return img?.complete && img.naturalWidth > 0 })
    await page.click('button[aria-label="放大查看原图"]')
    await page.waitForSelector('dialog[open]')
    await page.keyboard.press('Escape')
    assert.equal(await page.$eval('#coach-message', e => e.value), '这段思路还没有发送')
    assert.equal(await page.$$eval('dialog[open]', els => els.length), 0)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('button[aria-label="放大查看原图"]')
    assert.equal(reads, 2, '刷新重新鉴权读取原图')
    if (process.env.SOURCE_IMAGE_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.SOURCE_IMAGE_SCREENSHOT_DIR, `original-${initiallyStored ? 'stored' : 'supplemented'}-desktop.png`) })
    await page.setViewport({ width: 390, height: 844 })
    await page.click('aside summary')
    await page.click('button[aria-label="放大查看原图"]')
    await page.waitForSelector('dialog[open]')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, '手机不横向溢出')
    assert.equal(await page.$eval('dialog[open]', e => e.getBoundingClientRect().width <= window.innerWidth), true)
    if (process.env.SOURCE_IMAGE_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.SOURCE_IMAGE_SCREENSHOT_DIR, `original-${initiallyStored ? 'stored' : 'supplemented'}-mobile.png`) })
    assert.match(await page.$eval('.messages', e => e.textContent), /先说说你卡在哪一步/)
  } finally { await browser.close(); await rm(fixtureDir, { recursive: true, force: true }) }
})

async function mockApi(request, requests = []) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  const method = request.method()
  requests.push({ method, path })
  if (path === '/api/student/wrong-question-uploads/stream' && method === 'POST') {
    return request.respond({
      status: 200,
      contentType: 'text/event-stream',
      body: 'event: first_content\ndata: {}\n\nevent: done\ndata: {"draftId":"draft-12","recognized":{"title":"识别后的错题","userAnswer":"BD=CD","type":"short_answer","subject":"数学","knowledgePoints":["全等三角形"],"difficulty":2,"options":[]}}\n\n',
    })
  }
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/wrong-questions') data = [question]
  else if (path === '/api/student/wrong-question-uploads/confirm' && method === 'POST') data = { wrongQuestionId: '12' }
  else if (path === '/api/student/wrong-questions/12/coaching') data = coachSnapshot
  else if (path === '/api/student/wrong-questions/12/coaching/messages' && method === 'POST') data = {
    ...coachSnapshot,
    messages: [...coachSnapshot.messages, { role: 'user', content: '2 AB' }, { role: 'assistant', content: '已收到你的思路' }],
  }
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}
