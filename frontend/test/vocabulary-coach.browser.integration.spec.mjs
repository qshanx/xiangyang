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
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const data = path === '/api/student/vocabulary/scopes'
      ? [{
          grade: '七年级', edition: '人教版', volume: '上册',
          lessons: [
            { code: 'Unit 1', title: 'Unit 1', order: 1 },
            { code: 'Unit 2', title: 'Unit 2', order: 2 },
          ],
        }]
      : path === '/api/student/vocabulary/next'
        ? url.searchParams.get('unitCode') === 'Unit 2'
          ? {
              status: 'ready', mode: 'new', entryId: 'word:hello',
              lesson: { code: 'Unit 2', title: 'Unit 2', order: 2 },
              prompt: '你好', direction: 'chinese_to_english',
              word: 'hello', meaning: '你好', ipa: '/həˈləʊ/',
              audioRef: '/uploads/vocabulary/catalog-v1/hello.mp3', state: 'new',
            }
          : {
            status: 'ready', mode: 'new', entryId: 'word:apple',
            lesson: { code: 'Unit 1', title: '第一课时', order: 1 },
            prompt: 'right now', direction: 'english_to_chinese', reveal: true,
            word: 'right now', meaning: '现在；立刻', ipa: '/raɪt naʊ/',
            audioRef: '/uploads/vocabulary/catalog-v1/right-now.mp3', state: 'new',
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
    assert.equal(await page.$eval('.word-area strong', element => element.textContent), 'right now')
    assert.doesNotMatch(await page.$eval('.vocabulary-card', element => element.textContent), /现在；立刻/)
    assert.equal(await page.$('.start-answer'), null)
    assert.match(await page.$eval('.answer-form label', element => element.textContent), /写出中文释义/)
    assert.match(await page.$eval('.vocabulary-card', element => element.textContent), /听英音/)
    await page.type('.answer-form input', '苹果')
    await page.click('.answer-form button')
    await page.waitForSelector('.result.correct')
    assert.match(await page.$eval('.result', element => element.textContent), /答对了/)
    assert.match(await page.$eval('.result', element => element.textContent), /正确答案：苹果/)
    await page.select('.lesson-label select', 'Unit 2')
    await page.waitForFunction(() => document.querySelector('.word-area strong')?.textContent === '你好')
    assert.match(await page.$eval('.answer-form label', element => element.textContent), /根据中文写出英文单词/)
    assert.equal(await page.$('.word-area .ipa'), null)
    assert.equal(await page.$('.word-area .sound'), null)
    assert.doesNotMatch(await page.$eval('.vocabulary-card', element => element.textContent), /hello/)
  } finally {
    await browser.close()
  }
})
