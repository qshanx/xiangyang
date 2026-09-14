import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('词汇学习解包成功响应后展示首张背词卡片', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-card-fixture'))
  await page.setRequestInterception(true)
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const data = path === '/api/student/vocabulary/scopes'
      ? [{ grade: '七年级', edition: '人教版', volume: '上册' }]
      : path === '/api/student/vocabulary/next'
        ? {
            status: 'ready', mode: 'new', entryId: 'word:apple',
            lesson: { code: 'Unit 1', title: '第一课时', order: 1 },
            prompt: 'apple', direction: 'english_to_chinese', reveal: true,
            word: 'apple', meaning: '苹果', ipa: '/ˈæpəl/',
            audioRef: '/uploads/vocabulary/catalog-v1/apple.mp3', state: 'new',
          }
        : path === '/api/student/vocabulary/answers'
          ? { verdict: 'correct', correctAnswer: '苹果', ipa: '/ˈæpəl/', audioRef: '/uploads/vocabulary/catalog-v1/apple.mp3' }
        : path === '/api/auth/me'
          ? { activeRole: 'student', availableRoles: ['student'] }
          : {}
    void request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 200, message: '操作成功', data }),
    })
  })

  try {
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.word-area strong', { timeout: 5_000 })
    assert.equal(await page.$eval('.word-area strong', element => element.textContent), 'apple')
    assert.match(await page.$eval('.vocabulary-card', element => element.textContent), /我记住了，开始作答/)
    assert.match(await page.$eval('.vocabulary-card', element => element.textContent), /听英音/)
    assert.doesNotMatch(await page.$eval('.vocabulary-card', element => element.textContent), /^\s*操作成功\s*$/)
    await page.click('.start-answer')
    await page.type('.answer-form input', '苹果')
    await page.click('.answer-form button')
    await page.waitForSelector('.result.correct')
    assert.match(await page.$eval('.result', element => element.textContent), /答对了/)
    assert.match(await page.$eval('.result', element => element.textContent), /正确答案：苹果/)
  } finally {
    await browser.close()
  }
})
