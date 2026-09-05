import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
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

async function clickButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value && getComputedStyle(button).display !== 'none'), {}, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value && getComputedStyle(item).display !== 'none')
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.click()
  }, label)
}

async function mockApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  const method = request.method()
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
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}
