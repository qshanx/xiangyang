import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('学生从单元地图进入学习，英译中四选一按点击逐层显示提示', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-card-fixture'))
  await page.setRequestInterception(true)
  const planRequests = []
  const roundBodies = []
  const answerBodies = []
  let hintCalls = 0
  page.on('request', request => {
    const url = new URL(request.url())
    const path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const firstCard = {
      status: 'ready', roundId: 'round:one', taskId: 'task:one', mode: 'review', entryId: 'word:right-now',
      lesson: { code: 'Unit 1', title: '第一课时', order: 1 }, prompt: 'right now', direction: 'english_to_chinese',
      word: 'right now', meaning: '现在；立刻', ipa: '/raɪt naʊ/', audioRef: '/uploads/right-now.mp3',
      options: ['旅程', '现在；立刻', '羽毛', '市场'], hints: [], hintLevel: 0, maxHintLevel: 3,
      draft: '', choiceUpgradeNotice: '题型已更新为四选一，原输入未提交，请重新选择。',
      progress: { completedTaskCount: 0, currentTaskNumber: 1, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1 },
    }
    const secondCard = {
      status: 'ready', roundId: 'round:one', taskId: 'task:two', mode: 'new', entryId: 'word:calligraphy',
      lesson: { code: 'Unit 1', title: '第一课时', order: 1 }, prompt: '书法', direction: 'chinese_to_english',
      word: 'calligraphy', meaning: '书法', ipa: '/kəˈlɪɡrəfi/', audioRef: '/uploads/calligraphy.mp3',
      contextPrompt: 'She practises ____ after school.', hasContextHint: true,
      progress: { completedTaskCount: 1, currentTaskNumber: 2, totalTaskCount: 2, dueReviewCount: 1, newWordCount: 1 },
    }
    const thirdCard = {
      status: 'ready', roundId: 'round:one', taskId: 'task:three', mode: 'review', entryId: 'word:calligraphy',
      lesson: { code: 'Unit 1', title: '第一课时', order: 1 }, prompt: '这句话中，“calligraphy”表达什么意思？',
      direction: 'context', sentence: 'She practises calligraphy after school.',
      options: ['书法', '音乐', '书店', '花园'], hasContextHint: true,
      progress: { completedTaskCount: 2, currentTaskNumber: 3, totalTaskCount: 3, dueReviewCount: 2, newWordCount: 1 },
    }
    const input = path.endsWith('/input') ? JSON.parse(request.postData() || '{}') : {}
    const data = path.endsWith('/input')
      ? input.hint && path.includes('task:one')
        ? { saved: true, hints: ['读音线索：/raɪt naʊ/', 'I need to leave right now.', '现在；立刻'].slice(0, ++hintCalls), hintLevel: hintCalls }
        : { saved: true, hint: '她放学后练习书法。' }
      : path === '/api/student/vocabulary/scopes'
      ? [{ grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册', recommended: true, lessons: [{ code: 'Unit 1', title: '第一课时', order: 1, completed: false, locked: false }, { code: 'Unit 2', title: '第二课时', order: 2, completed: false, locked: true }] }]
      : path === '/api/student/vocabulary/plan'
        ? (planRequests.push(Object.fromEntries(url.searchParams)), { status: 'ready', lesson: { code: 'Unit 1', title: '第一课时' }, dueReviewCount: 1, newWordCount: 1, totalTaskCount: 2, activeRound: null })
        : path === '/api/student/vocabulary/progress'
          ? { units: [{ unitCode: 'Unit 1', unitTitle: '第一课时', score: null, practicedWords: 0, wordCount: 1 }, { unitCode: 'Unit 2', unitTitle: '第二课时', score: null, practicedWords: 0, wordCount: 1 }], practicedWords: 0, wordCount: 2 }
          : path === '/api/student/vocabulary/progress/units/Unit%201' || path === '/api/student/vocabulary/progress/units/Unit 1'
            ? { unit: { unitCode: 'Unit 1', unitTitle: '第一课时', score: null, practicedWords: 0, wordCount: 1, directions: [] }, total: 1, items: [{ wordId: 'word:right-now', word: 'right now', score: null, errors: 0, directions: {} }] }
        : path === '/api/student/vocabulary/rounds'
          ? (roundBodies.push(JSON.parse(request.postData() || '{}')), firstCard)
          : path === '/api/student/vocabulary/answers'
            ? (answerBodies.push(JSON.parse(request.postData() || '{}')), { verdict: 'incorrect', correctAnswer: '现在；立刻', word: 'right now', meaning: '现在；立刻', nextDueAt: '2026-09-28T00:00:00Z', ipa: '/raɪt naʊ/', audioRef: '/uploads/right-now.mp3' })
            : path === '/api/student/vocabulary/round-tasks/task:one/advance'
              ? secondCard
              : path === '/api/student/vocabulary/round-tasks/task:two/advance'
                ? thirdCard
                : path === '/api/auth/me'
                  ? { activeRole: 'student', availableRoles: ['student'] }
                  : {}
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  })

  try {
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.unit-action .practice', { timeout: 5_000 })
    assert.match(await page.$eval('.word-map', element => element.textContent), /单元学习地图/)
    assert.equal(await page.$('.preparation'), null)
    assert.equal(await page.$('.word-area'), null)
    assert.equal(await page.$$eval('.mobile-unit-action .practice', buttons => buttons.length), 1)
    assert.deepEqual(planRequests.at(-1), { grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册', unitCode: 'Unit 1', continuous: 'true' })
    for (const [width, height] of [[320, 640], [390, 844], [667, 375]]) {
      await page.setViewport({ width, height })
      await page.$eval('.content-body', e => { e.scrollTop = e.scrollHeight })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForFunction(() => document.querySelector('.vocabulary-header .back')?.getAttribute('href') === '/student/mobile-tools')
    assert.equal(await page.$eval('.vocabulary-header .back', e => getComputedStyle(e).fontSize), '0px')
    assert.ok(await page.$eval('.vocabulary-header .back', e => e.getBoundingClientRect().height >= 44))
    await page.setViewport({ width: 1440, height: 900 })
    await page.waitForFunction(() => document.querySelector('.vocabulary-header .back')?.getAttribute('href') === '/student/ai-teacher')
    assert.notEqual(await page.$eval('.vocabulary-header .back', e => getComputedStyle(e).fontSize), '0px')
    if (process.env.VOCABULARY_DESKTOP_SCREENSHOT) await page.screenshot({ path: process.env.VOCABULARY_DESKTOP_SCREENSHOT })
    await page.setViewport({ width: 390, height: 844 })
    await page.$eval('.content-body', e => { e.scrollTop = 0 })
    assert.ok(await page.$eval('.mobile-unit-action .practice', e => e.getBoundingClientRect().bottom < document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top), '手机首屏可直接开始学习')
    if (process.env.VOCABULARY_MOBILE_SCREENSHOT) await page.screenshot({ path: process.env.VOCABULARY_MOBILE_SCREENSHOT })
    await page.click('.mobile-unit-action .practice')
    await page.waitForFunction(() => document.querySelector('.study-card'))
    assert.deepEqual(roundBodies, [{ grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册', unitCode: 'Unit 1', continuous: true }])
    await page.waitForSelector('.word-area strong', { timeout: 5_000 })
    assert.equal(await page.$('.study-settings'), null, '学习中不要求设置新词数量')
    assert.match(await page.$eval('.word-area strong', element => element.textContent), /^right now/)
    assert.equal(await page.$$eval('.context-options button', buttons => buttons.length), 4)
    assert.equal(await page.$('.answer-form input'), null)
    assert.match(await page.$eval('.answer-form .inline-notice', element => element.textContent), /原输入未提交，请重新选择/)
    assert.equal(await page.$eval('.study-hints', element => element.textContent.includes('现在；立刻')), false)
    assert.equal(await page.$('.word-area .speaker'), null, '四选一读音放在底部操作区')
    assert.ok(await page.$('.study-controls .study-audio-control'))
    assert.match(await page.$eval('.mobile-study-progress', element => element.textContent), /第一课时 · 第 1 词/)
    assert.match(await page.$eval('.card-meta', element => element.textContent), /第 1 层 · 英译中/)
    for (const [width, height] of [[390, 844], [320, 640], [1440, 900]]) {
      await page.setViewport({ width, height })
      const layout = await page.evaluate(() => {
        const bounds = element => { const { top, right, bottom, left } = element.getBoundingClientRect(); return { top, right, bottom, left } }
        const rect = selector => bounds(document.querySelector(selector))
        const options = [...document.querySelectorAll('.context-options button')].map(bounds)
        return { width:innerWidth, height:innerHeight, header:rect('.vocabulary-header'), word:rect('.word-area'), hint:rect('.study-hints'), controls:rect('.study-controls'), submit:rect('.choice-form .primary'), options, columns:getComputedStyle(document.querySelector('.context-options')).gridTemplateColumns.split(' ').length, overflow:document.documentElement.scrollWidth > innerWidth }
      })
      assert.equal(layout.overflow, false, `${width}px 不横向溢出`)
      assert.equal(layout.columns, 2, `${width}px 四个选项排成两列`)
      assert.ok(layout.options[0].right < layout.options[1].left && layout.options[2].top > layout.options[0].bottom, `${width}px 四选一为 2×2`)
      if (width <= 390) {
        assert.ok(layout.header.top >= 0 && layout.header.bottom < layout.word.top, '顶部进度与题面分开')
        assert.ok(layout.controls.bottom <= height && layout.controls.top > layout.options[0].top, '斩、提示、读音固定在手机底部')
        assert.ok(layout.submit.bottom <= layout.controls.top, `${width}px 提交按钮不被底部操作遮挡`)
      } else {
        assert.ok(layout.options[0].left > layout.word.right, '电脑题面与四选一分区并列')
      }
      if (width === 320 && process.env.VOCABULARY_STUDY_320_SCREENSHOT) await page.screenshot({ path:process.env.VOCABULARY_STUDY_320_SCREENSHOT })
      if (width === 1440 && process.env.VOCABULARY_STUDY_DESKTOP_SCREENSHOT) await page.screenshot({ path:process.env.VOCABULARY_STUDY_DESKTOP_SCREENSHOT })
    }
    await page.setViewport({ width:390, height:844 })
    await page.$eval('.content-body', element => { element.scrollTop = 100 })
    assert.ok(await page.$eval('.vocabulary-header', element => element.getBoundingClientRect().top >= 0), '滚动选项时顶部进度保持可见')
    await page.$eval('.content-body', element => { element.scrollTop = 0 })
    if (process.env.VOCABULARY_STUDY_SCREENSHOT) await page.screenshot({ path:process.env.VOCABULARY_STUDY_SCREENSHOT })
    await page.click('.pause')
    await page.waitForSelector('.paused-state')
    await page.click('.paused-state .primary')
    await page.waitForSelector('.answer-form')
    assert.ok(await page.$eval('.answer-form .primary', e => e.getBoundingClientRect().bottom <= innerHeight), '提交答案首屏可见')
    for (const level of [1, 2, 3]) {
      await page.click('.study-hint-control')
      await page.waitForFunction(expected => document.querySelectorAll('.study-hints p').length === expected, {}, level)
      assert.equal(await page.$eval('.study-hints', element => element.textContent.includes('现在；立刻')), level === 3)
      assert.match(await page.$eval('.study-hint-control', element => element.textContent), new RegExp(`${level}/3`))
    }
    assert.equal(await page.$eval('.study-hint-control', element => element.disabled), true, '第三次提示后停止继续请求')
    await page.setViewport({ width:320, height:640 })
    await page.$eval('.content-body', element => { element.scrollTop = element.scrollHeight })
    assert.ok(await page.evaluate(() => document.querySelector('.choice-form .primary').getBoundingClientRect().bottom <= document.querySelector('.study-controls').getBoundingClientRect().top), '第三层翻译展开后仍能滚动到提交按钮')
    await page.setViewport({ width:390, height:844 })
    await page.click('.context-options button:nth-child(1)')
    await page.click('.answer-form .primary')
    await page.waitForSelector('.result.incorrect')
    assert.equal(await page.$eval('.result-details', e => e.open), false, '答错后解释默认收起')
    assert.ok(await page.$('.result-actions .retry-action'), '答错后首屏保留直接订正')
    for (const [width, height] of [[390, 700], [320, 640]]) {
      await page.setViewport({ width, height })
      await page.$eval('.content-body', e => { e.scrollTop = 0 })
      assert.ok(await page.$eval('.result .primary', e => { const r=e.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight }), '下一词无需滚动即可操作')
      assert.ok(await page.$eval('.result .retry-action', e => { const r=e.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight }), '再试一次无需展开详情即可操作')
      assert.ok(await page.$eval('.word-area', e => e.getBoundingClientRect().top >= 0), '单词与反馈同屏')
      assert.equal(await page.$eval('.mobile-navigation-slot', e => getComputedStyle(e).display), 'none')
    }
    if (process.env.VOCABULARY_RESULT_SCREENSHOT) await page.screenshot({ path: process.env.VOCABULARY_RESULT_SCREENSHOT })
    if (process.env.VOCABULARY_RESULT_DESKTOP_SCREENSHOT) {
      await page.setViewport({ width:1440, height:900 })
      await page.screenshot({ path:process.env.VOCABULARY_RESULT_DESKTOP_SCREENSHOT })
      await page.setViewport({ width:390, height:844 })
    }
    assert.equal(await page.$eval('.result-details', e => e.open), false, '复习日期和解释默认收起')
    await page.click('.result-details summary')
    assert.match(await page.$eval('.result-details', e => e.textContent), /right now.*再练/s)
    await page.click('.result-details summary')
    await page.click('.result-actions .retry-action')
    await page.waitForSelector('.choice-form')
    await page.click('.context-options button:nth-child(2)')
    await page.click('.answer-form .primary')
    await page.waitForSelector('.result.incorrect')
    assert.equal(answerBodies.at(-1).isRetry, true, '主动订正走重试请求，不覆盖首次作答')
    await page.click('.result .primary')
    await page.waitForSelector('.context-prompt')
    assert.match(await page.$eval('.card-meta', element => element.textContent), /第 2 层 · 中译英/)
    assert.equal(await page.$('.study-controls'), null, '拼写题不出现英译中专用操作区')
    assert.ok(await page.$('.answer-form .reveal'))
    assert.match(await page.$eval('.context-prompt', element => element.textContent), /She practises ____ after school/)
    assert.equal(await page.$('.context-hint-text'), null)
    await page.click('.context-hint')
    await page.waitForSelector('.context-hint-text')
    assert.match(await page.$eval('.context-hint-text', element => element.textContent), /她放学后练习书法/)
    await page.type('.answer-form input', 'calligraphy')
    await page.click('.answer-form .primary')
    await page.waitForFunction(() => document.querySelectorAll('.result').length > 0)
    assert.equal(answerBodies.at(-1).hintUsed, true)
    await page.click('.result .primary')
    await page.waitForFunction(() => document.querySelector('.card-meta')?.textContent?.includes('第 3 层'))
    assert.match(await page.$eval('.card-meta', element => element.textContent), /第 3 层 · 语境辨义/)
    assert.match(await page.$eval('.context-prompt', element => element.textContent), /She practises calligraphy after school/)
    assert.equal(await page.$$eval('.context-options button', buttons => buttons.length), 4)
    assert.equal(await page.$('.answer-form input'), null)
    for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
      await page.setViewport({ width, height })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 语境题不横向溢出`)
      assert.ok(await page.$eval('.card-meta', element => element.getBoundingClientRect().width > 0), `${width}px 当前层可见`)
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.vocabulary-header .back')
    await page.waitForFunction(() => location.pathname === '/student/mobile-tools')
    assert.notEqual(await page.$eval('.mobile-navigation-slot', e => getComputedStyle(e).display), 'none', '离开学习后恢复导航')
  } finally {
    await browser.close()
  }
})

test('连续学习经过第五词直接进入第六词，学生可随时返回', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-continuous-fixture'))
  await page.setRequestInterception(true)
  const card = index => ({
    status: 'ready', roundId: 'round:continuous', taskId: `task:${index}`, mode: 'new',
    entryId: `word:${index}`, lesson: { code: 'Unit 1', title: 'Unit 1', order: index },
    prompt: `word-${index}`, direction: 'english_to_chinese', ipa: '/test/',
    audioRef: '/uploads/test.mp3', options: ['释义', '干扰一', '干扰二', '干扰三'],
    hints: [], hintLevel: 0, maxHintLevel: 3,
    progress: { completedTaskCount: index - 1, currentTaskNumber: index, totalTaskCount: index <= 5 ? 5 : 10 },
  })
  page.on('request', request => {
    const url = new URL(request.url())
    if (!url.pathname.startsWith('/api/')) return void request.continue()
    const path = url.pathname
    const skip = path.match(/\/round-tasks\/task:(\d+)\/skip$/)
    const data = path === '/api/auth/me'
      ? { activeRole: 'student', availableRoles: ['student'] }
      : path === '/api/student/vocabulary/scopes'
        ? [{ grade: '七年级', edition: '鲁教版', volume: '上册', recommended: true, lessons: [{ code: 'Unit 1', title: 'Unit 1', order: 1, completed: false, locked: false }] }]
        : path === '/api/student/vocabulary/plan'
          ? { status: 'ready', lesson: { code: 'Unit 1', title: 'Unit 1' }, activeRound: null }
          : path === '/api/student/vocabulary/progress'
            ? { units: [{ unitCode: 'Unit 1', unitTitle: 'Unit 1', score: null, practicedWords: 0, wordCount: 12 }], practicedWords: 0, wordCount: 12 }
            : path.includes('/api/student/vocabulary/progress/units/')
              ? { unit: { unitCode: 'Unit 1', unitTitle: 'Unit 1', score: null, practicedWords: 0, wordCount: 12, directions: [] }, total: 12, items: [] }
            : path === '/api/student/vocabulary/rounds'
              ? card(1)
              : skip
                  ? card(Number(skip[1]) + 1)
                  : {}
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  })
  try {
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.unit-action .practice', { timeout: 5_000 }).catch(async error => { throw new Error(`${error.message}: ${(await page.$eval('body', body => body.textContent)).slice(0, 600)}`) })
    await page.click('.unit-action .practice')
    for (let index = 1; index <= 5; index += 1) {
      await page.waitForFunction(expected => document.querySelector('.word-area strong')?.textContent?.includes(`word-${expected}`), {}, index)
      assert.match(await page.$eval('.study-skip', button => button.textContent), /斩.*跳过此词/)
      await page.click('.study-skip')
      await page.waitForFunction(expected => document.querySelector('.word-area strong')?.textContent?.includes(`word-${expected}`), {}, index + 1)
      assert.equal(await page.$('.result'), null, '斩后直接进入下一词，不伪造答题结果')
    }
    await page.waitForFunction(() => document.querySelector('.word-area strong')?.textContent?.includes('word-6'))
    assert.equal(await page.$('.completion'), null)
    assert.match(await page.$eval('.desktop-study-progress', element => element.textContent), /第 6 词/)
    await page.click('.vocabulary-header .back')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher')
  } finally {
    await browser.close()
  }
})
