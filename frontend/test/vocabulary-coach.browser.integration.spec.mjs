import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('词汇学习先展示任务面板，再按固定队列完成双向答题', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-card-fixture'))
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const firstCard = {
      status: 'ready', roundId: 'round:one', taskId: 'task:one', mode: 'review', entryId: 'word:right-now',
      lesson: { code: 'Unit 1', title: '第一课时', order: 1 }, prompt: 'right now', direction: 'english_to_chinese',
      word: 'right now', meaning: '现在；立刻', ipa: '/raɪt naʊ/', audioRef: '/uploads/right-now.mp3',
      progress: { completedTaskCount: 0, currentTaskNumber: 1, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1 },
    }
    const secondCard = {
      status: 'ready', roundId: 'round:one', taskId: 'task:two', mode: 'new', entryId: 'word:calligraphy',
      lesson: { code: 'Unit 1', title: '第一课时', order: 1 }, prompt: '书法', direction: 'chinese_to_english',
      word: 'calligraphy', meaning: '书法', ipa: '/kəˈlɪɡrəfi/', audioRef: '/uploads/calligraphy.mp3',
      progress: { completedTaskCount: 1, currentTaskNumber: 2, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1 },
    }
    const data = path === '/api/student/vocabulary/scopes'
      ? [{ grade: '七年级', edition: '人教版', volume: '上册', recommended: true, lessons: [{ code: 'Unit 1', title: '第一课时', order: 1, completed: false, locked: false }, { code: 'Unit 2', title: '第二课时', order: 2, completed: false, locked: true }] }]
      : path === '/api/student/vocabulary/plan'
        ? { status: 'ready', lesson: { code: 'Unit 1', title: '第一课时' }, dueReviewCount: 1, newWordCount: 1, totalTaskCount: 2, activeRound: null }
        : path === '/api/student/vocabulary/rounds'
          ? firstCard
          : path === '/api/student/vocabulary/answers'
            ? { verdict: 'incorrect', correctAnswer: '现在；立刻', ipa: '/raɪt naʊ/', audioRef: '/uploads/right-now.mp3' }
            : path === '/api/student/vocabulary/round-tasks/task:one/advance'
              ? secondCard
              : path === '/api/auth/me'
                ? { activeRole: 'student', availableRoles: ['student'] }
                : {}
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  })

  try {
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.preparation', { timeout: 5_000 })
    assert.match(await page.$eval('.preparation', element => element.textContent), /待复习题/)
    assert.equal(await page.$('.word-area'), null)
    assert.equal(await page.$eval('.lesson-label option[value="Unit 2"]', option => option.disabled), true)
    await page.click('.preparation .primary')
    await page.waitForSelector('.word-area strong', { timeout: 5_000 })
    assert.match(await page.$eval('.word-area strong', element => element.textContent), /^right now/)
    assert.doesNotMatch(await page.$eval('.study-card', element => element.textContent), /现在；立刻/)
    assert.match(await page.$eval('.answer-form label', element => element.textContent), /写出中文释义/)
    assert.ok(await page.$('.speaker'))
    assert.equal(await page.$eval('.speaker', element => element.textContent), '🔊')
    await page.type('.answer-form input', '马上')
    await page.click('.answer-form .primary')
    await page.waitForSelector('.result.incorrect')
    await page.click('.result .primary')
    await page.waitForFunction(() => document.querySelector('.word-area strong')?.textContent === '书法')
    assert.match(await page.$eval('.answer-form label', element => element.textContent), /根据中文写出英文单词/)
  } finally {
    await browser.close()
  }
})
