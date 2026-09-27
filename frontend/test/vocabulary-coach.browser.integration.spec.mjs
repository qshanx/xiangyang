import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('词汇学习先选择当天新词数量，再按复习优先的固定队列答题', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-card-fixture'))
  await page.setRequestInterception(true)
  let planQuota = ''
  const roundQuotas = []
  const answerBodies = []
  let failDraft = false
  page.on('request', request => {
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    if (failDraft && path.endsWith('/input')) return void request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: '测试草稿保存失败' }) })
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
      contextPrompt: 'She practises ____ after school.', hasContextHint: true,
      progress: { completedTaskCount: 1, currentTaskNumber: 2, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1 },
    }
    const data = path.endsWith('/input')
      ? { saved: true, hint: '她放学后练习书法。' }
      : path === '/api/student/vocabulary/scopes'
      ? [{ grade: '七年级', edition: '人教版', volume: '上册', recommended: true, lessons: [{ code: 'Unit 1', title: '第一课时', order: 1, completed: false, locked: false }, { code: 'Unit 2', title: '第二课时', order: 2, completed: false, locked: true }] }]
      : path === '/api/student/vocabulary/plan'
        ? (planQuota = url.searchParams.get('newWordQuota') || '', { status: 'ready', lesson: { code: 'Unit 1', title: '第一课时' }, dueReviewCount: 1, newWordCount: 1, totalTaskCount: 2, newWordQuota: 5, activeRound: null })
        : path === '/api/student/vocabulary/rounds'
          ? (roundQuotas.push(JSON.parse(request.postData() || '{}').newWordQuota?.toString() || ''), firstCard)
          : path === '/api/student/vocabulary/answers'
            ? (answerBodies.push(JSON.parse(request.postData() || '{}')), { verdict: 'incorrect', correctAnswer: '现在；立刻', word: 'right now', meaning: '现在；立刻', nextDueAt: '2026-09-28T00:00:00Z', ipa: '/raɪt naʊ/', audioRef: '/uploads/right-now.mp3' })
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
    assert.equal(await page.$$eval('.lesson-label select', selects => selects[1]?.value), '5')
    assert.equal(planQuota, '5')
    assert.deepEqual(await page.$$eval('.lesson-label select', selects => Array.from(selects[1].querySelectorAll('option')).map(option => option.textContent)), ['5 个', '8 个', '10 个'])
    const selects = await page.$$('.lesson-label select')
    await selects[1].select('8')
    await page.waitForFunction(() => document.querySelectorAll('.lesson-label select')[1]?.value === '8')
    assert.equal(planQuota, '8')
    for (const [width, height] of [[320, 640], [390, 844], [667, 375]]) {
      await page.setViewport({ width, height })
      await page.$eval('.content-body', e => { e.scrollTop = e.scrollHeight })
      assert.ok(await page.$eval('.preparation .primary', e => {
        const rect = e.getBoundingClientRect(), bottom = document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top
        return rect.top >= 0 && rect.bottom <= bottom + 1
      }), '滚动后开始学习不被底部导航遮挡')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForFunction(() => document.querySelector('.vocabulary-header .back')?.getAttribute('href') === '/student/mobile-tools')
    assert.equal(await page.$eval('.vocabulary-header .back', e => getComputedStyle(e).fontSize), '0px')
    assert.ok(await page.$eval('.vocabulary-header .back', e => e.getBoundingClientRect().height >= 44))
    assert.equal(await page.$eval('.preparation .plan-counts', e => getComputedStyle(e).display), 'none')
    await page.setViewport({ width: 1440, height: 900 })
    await page.waitForFunction(() => document.querySelector('.vocabulary-header .back')?.getAttribute('href') === '/student/ai-teacher')
    assert.notEqual(await page.$eval('.vocabulary-header .back', e => getComputedStyle(e).fontSize), '0px')
    await page.setViewport({ width: 390, height: 844 })
    await page.$eval('.content-body', e => { e.scrollTop = 0 })
    if (process.env.VOCABULARY_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.VOCABULARY_MOBILE_SCREENSHOT })
    await page.click('.preparation .primary')
    assert.deepEqual(roundQuotas, ['8'])
    await page.waitForSelector('.word-area strong', { timeout: 5_000 })
    await page.click('.study-settings summary')
    await page.select('.study-quota select', '10')
    await page.click('.study-settings summary')
    await page.waitForFunction(() => document.querySelector('.study-quota select')?.value === '10')
    assert.deepEqual(roundQuotas, ['8', '10'])
    assert.match(await page.$eval('.word-area strong', element => element.textContent), /^right now/)
    assert.doesNotMatch(await page.$eval('.study-card', element => element.textContent), /现在；立刻/)
    assert.match(await page.$eval('.answer-form label', element => element.textContent), /写出中文释义/)
    assert.ok(await page.$('.speaker'))
    assert.equal(await page.$eval('.speaker', element => element.textContent), '🔊')
    await page.click('.pause')
    await page.waitForSelector('.paused-state')
    await page.click('.paused-state .primary')
    await page.waitForSelector('.answer-form')
    assert.ok(await page.$eval('.answer-form .primary', e => e.getBoundingClientRect().bottom <= innerHeight), '提交答案首屏可见')
    failDraft = true
    const failedDraft = page.waitForResponse(r => r.url().endsWith('/input') && r.status() === 500)
    await page.type('.answer-form input', '马上')
    await failedDraft
    let leavePrompt = ''
    page.once('dialog', async dialog => { leavePrompt = dialog.message(); await dialog.dismiss() })
    await page.click('.vocabulary-header .back')
    await page.waitForFunction(() => document.querySelector('.answer-form input')?.value === '马上')
    assert.match(leavePrompt, /尚未保存/)
    assert.match(page.url(), /vocabulary/)
    failDraft = false
    await page.type('.answer-form input', ' ')
    await page.keyboard.press('Backspace')
    await page.click('.answer-form .primary')
    await page.waitForSelector('.result.incorrect')
    for (const [width, height] of [[390, 700], [320, 640]]) {
      await page.setViewport({ width, height })
      await page.$eval('.content-body', e => { e.scrollTop = 0 })
      assert.ok(await page.$eval('.result .primary', e => { const r=e.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight }), '下一词无需滚动即可操作')
      assert.ok(await page.$eval('.word-area', e => e.getBoundingClientRect().top >= 0), '单词与反馈同屏')
      assert.equal(await page.$eval('.mobile-navigation-slot', e => getComputedStyle(e).display), 'none')
    }
    if (process.env.VOCABULARY_RESULT_SCREENSHOT) await page.screenshot({ path: process.env.VOCABULARY_RESULT_SCREENSHOT })
    await page.click('.word-card summary')
    await page.$eval('.content-body', e => { e.scrollTop = e.scrollHeight })
    assert.ok(await page.$eval('.result .primary', e => e.getBoundingClientRect().bottom <= innerHeight), '展开词卡后仍能滚动到操作按钮')
    await page.click('.word-card summary')
    await page.click('.result .primary')
    await page.waitForSelector('.context-prompt')
    assert.match(await page.$eval('.context-prompt', element => element.textContent), /She practises ____ after school/)
    assert.equal(await page.$('.context-hint-text'), null)
    await page.click('.context-hint')
    await page.waitForSelector('.context-hint-text')
    assert.match(await page.$eval('.context-hint-text', element => element.textContent), /她放学后练习书法/)
    await page.type('.answer-form input', 'calligraphy')
    await page.click('.answer-form .primary')
    await page.waitForFunction(() => document.querySelectorAll('.result').length > 0)
    assert.equal(answerBodies.at(-1).hintUsed, true)
    await page.click('.vocabulary-header .back')
    await page.waitForFunction(() => location.pathname === '/student/mobile-tools')
    assert.notEqual(await page.$eval('.mobile-navigation-slot', e => getComputedStyle(e).display), 'none', '离开学习后恢复导航')
  } finally {
    await browser.close()
  }
})
