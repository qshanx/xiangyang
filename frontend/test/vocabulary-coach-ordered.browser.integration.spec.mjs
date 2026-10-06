import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('指定教材和单元从原书顺序入口学习，复习独立且首次学习不能跳词', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'vocabulary-ordered-fixture'); localStorage.setItem('xy-student-style-theme', theme) }, process.env.VOCABULARY_ORDER_THEME || 'garden')
  await page.setRequestInterception(true)
  const plans = [], rounds = [], pauses = []
  const scope = { grade: '八年级', edition: '鲁教版（五四学制）', volume: '上册', sourceOrder: { sourceHash: 'source-eight', totalWordCount: 471 }, lessons: [{ code: 'Unit 1', title: '第一单元', order: 1, completed: true, locked: false }, { code: 'Unit 2', title: '第二单元', order: 2, completed: false, locked: false, expectedWordCount: 86, publishedWordCount: 86, contentPending: false }] }
  const card = { status: 'ready', roundId: 'round:ordered', taskId: 'task:ordered', learningMode: 'ordered', mode: 'new', entryId: 'word:ordered', sourceEntryKey: 'eight-unit-two-one', unitPosition: 1, unitTotal: 86, lesson: { code: 'Unit 2', title: '第二单元', order: 2 }, prompt: 'try', direction: 'english_to_chinese', options: ['尝试', '旅行', '尽管', '操场'], hints: [], hintLevel: 0, maxHintLevel: 3, progress: { currentTaskNumber: 1, completedTaskCount: 0, totalTaskCount: 5, orderedCompletedWordCount: 0, orderedTotalWordCount: 86 } }
  page.on('request', request => {
    const url = new URL(request.url()), path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const body = JSON.parse(request.postData() || '{}')
    const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
      : path === '/api/student/vocabulary/scopes' ? [{ grade: '七年级', edition: '另一版本', volume: '上册', recommended: true, lessons: [] }, scope]
      : path === '/api/student/vocabulary/plan' ? (plans.push(Object.fromEntries(url.searchParams)), { status: 'ready', lesson: { code: 'Unit 2', title: '第二单元' }, activeRound: null })
      : path === '/api/student/vocabulary/progress' ? { units: [{ unitCode: 'Unit 1', unitTitle: '第一单元', score: 50, practicedWords: 1, wordCount: 59 }, { unitCode: 'Unit 2', unitTitle: '第二单元', score: null, practicedWords: 0, wordCount: 86 }], practicedWords: 1, wordCount: 145 }
      : path.includes('/api/student/vocabulary/progress/units/') ? { unit: { unitCode: 'Unit 2', unitTitle: '第二单元', practicedWords: 0, wordCount: 86, directions: [] }, total: 86, items: [] }
      : path === '/api/student/vocabulary/rounds' ? (rounds.push(body), card)
      : path === '/api/student/vocabulary/pause' ? (pauses.push(body), { paused: true })
      : {}
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  })
  try {
    const query = new URLSearchParams({ from: 'coach', grade: scope.grade, edition: scope.edition, volume: scope.volume, unitCode: 'Unit 2' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.unit-action .practice')
    assert.equal(await page.$eval('.scope-label select', element => element.selectedOptions[0].textContent), '八年级 · 鲁教版（五四学制） · 上册')
    assert.equal(plans.at(-1).unitCode, 'Unit 2')
    assert.equal(plans.at(-1).learningMode, 'ordered')
    assert.match(await page.$eval('.learning-mode-entry', element => element.textContent), /按教材顺序学新词.*复习/s)
    assert.match(await page.$eval('.unit-action .practice', element => element.textContent), /按教材顺序/)
    for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1024, 768], [1440, 900]]) {
      await page.setViewport({ width, height })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 原序入口不横向溢出`)
      assert.ok(await page.$eval(width <= 1050 ? '.mobile-unit-action .practice' : '.unit-action .practice', element => { const rect = element.getBoundingClientRect(); return rect.height >= 44 && rect.top >= 0 && rect.bottom < innerHeight }), `${width}px 首屏学习主操作可见`)
      if (process.env.VOCABULARY_ORDER_SCREENSHOT_DIR) {
        await mkdir(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, { recursive: true })
        await page.screenshot({ path: path.join(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, `ordered-entry-${width}.png`), fullPage: true })
      }
    }
    await page.click('.unit-action .practice')
    await page.waitForSelector('.study-card')
    assert.equal(rounds[0].unitCode, 'Unit 2')
    assert.equal(rounds[0].learningMode, 'ordered')
    assert.equal(await page.$('.study-skip'), null)
    assert.ok(await page.$('.study-reveal'), '首次学习可看答案后继续，但没有跳词入口')
    for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1024, 768], [1440, 900]]) {
      await page.setViewport({ width, height })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 学习页不横向溢出`)
      assert.ok(await page.$eval('.study-reveal', element => element.getBoundingClientRect().bottom <= innerHeight), `${width}px 看答案操作可达`)
      if (process.env.VOCABULARY_ORDER_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, `ordered-study-${width}.png`), fullPage: true })
    }
    await page.click('.pause')
    await page.waitForSelector('.paused-state')
    assert.equal(pauses[0].learningMode, 'ordered')
    assert.equal(pauses[0].roundId, 'round:ordered')
  } finally { await browser.close() }
})

const orderedScope = { grade: '七年级', edition: '鲁教版', volume: '上册', sourceOrder: { sourceHash: 'source-seven', totalWordCount: 368 }, lessons: [{ code: 'Unit 1', title: '第一单元', order: 1, completed: false, locked: false, contentPending: true }, { code: 'Unit 2', title: '第二单元', order: 2, completed: false, locked: true, contentPending: true }] }

for (const theme of ['garden', 'smart-blue']) {
test(`失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围 · ${theme}`, { skip, timeout: 60_000 }, async () => {
  let repaired = false, started = false, paused = false
  const recoveries = [], nextReads = []
  const pending = { status: 'content_pending', learningMode: 'ordered', reason: 'content_invalidated', recoverRoundId: 'round:invalidated', activeRound: { id: 'round:invalidated', unitCode: 'Unit 1', learningMode: 'ordered' }, message: '旧词条已失效，内容复核完成后恢复。' }
  const card = { status: 'ready', roundId: 'round:successor', roundUnitCode: 'Unit 1', taskId: 'task:successor', learningMode: 'ordered', mode: 'new', entryId: 'entry:revision', unitPosition: 2, unitTotal: 58, lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'ride', direction: 'english_to_chinese', options: ['骑车', '旅行', '操场', '画画'], hints: [], hintLevel: 0, maxHintLevel: 3, progress: { currentTaskNumber: 1, completedTaskCount: 0, totalTaskCount: 5, orderedCompletedWordCount: 1, orderedTotalWordCount: 58 } }
  await withVocabularyPage((route, query, body) => {
    if (route === '/api/student/vocabulary/plan') return started ? { status: 'ready', activeRound: { id: card.roundId, unitCode: 'Unit 1', learningMode: 'ordered' } } : pending
    if (route === '/api/student/vocabulary/rounds') { recoveries.push(body); if (!repaired) return { ...pending, message: '修订尚未完成，旧进度已保留。' }; started = true; return { ...card, paused } }
    if (route === '/api/student/vocabulary/next') { nextReads.push(query); return started ? { ...card, paused } : pending }
    if (route === '/api/student/vocabulary/pause') { paused = true; return { pausedCount: 0 } }
    if (route === '/api/student/vocabulary/resume') { paused = false; return { resumedCount: 0 } }
    return {}
  }, async page => {
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'ordered', roundId: 'round:invalidated' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.recover-round')
    for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1024, 768], [1440, 900]]) {
      await page.setViewport({ width, height })
      await page.$eval('.recover-round', element => element.scrollIntoView({ block: 'center' }))
      const button = await page.$eval('.recover-round', element => {
        const rect = element.getBoundingClientRect()
        return { height: rect.height, width: rect.width, visible: rect.top >= 0 && rect.bottom <= innerHeight }
      })
      assert.ok(button.height >= 44 && button.width >= 44, `${theme} ${width}px 恢复主按钮点击区域至少 44×44px，实际 ${button.width}×${button.height}`)
      assert.ok(button.visible, `${theme} ${width}px 恢复主按钮可滚动到可见区域`)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${theme} ${width}px 恢复入口不横向溢出`)
    }
    await page.click('.recover-round')
    await page.waitForFunction(() => document.querySelector('.content-pending')?.textContent.includes('修订尚未完成'))
    assert.equal(await page.$('.study-card'), null)
    repaired = true
    await page.click('.recover-round')
    await page.waitForSelector('.study-card')
    assert.equal(recoveries.length, 2)
    assert.ok(recoveries.every(body => body.recoverRoundId === 'round:invalidated' && body.learningMode === 'ordered' && body.unitCode === 'Unit 1'))
    assert.match(await page.$eval('.mobile-study-progress', element => element.textContent), /第 2 词/)
    await page.click('.pause')
    await page.waitForSelector('.paused-state')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.paused-state')
    assert.equal(nextReads.at(-1).roundId, 'round:successor')
    await page.click('.paused-state button')
    await page.waitForSelector('.study-card .word-area')
    assert.match(await page.$eval('.word-area', element => element.textContent), /ride/)
  }, theme)
})
}
async function withVocabularyPage(resolve, run, theme = process.env.VOCABULARY_ORDER_THEME || 'garden') {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'vocabulary-recovery-fixture'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url()), route = url.pathname
    if (!route.startsWith('/api/')) return void request.continue()
    const data = route === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
      : route === '/api/student/vocabulary/scopes' ? [orderedScope]
      : route === '/api/student/vocabulary/progress' ? { units: [{ unitCode: 'Unit 1', unitTitle: '第一单元', score: null, practicedWords: 0, wordCount: 58 }], practicedWords: 0, wordCount: 58 }
      : route.includes('/api/student/vocabulary/progress/units/') ? { unit: { unitCode: 'Unit 1', unitTitle: '第一单元', practicedWords: 0, wordCount: 58, directions: [] }, items: [], total: 58 }
      : resolve(route, Object.fromEntries(url.searchParams), JSON.parse(request.postData() || '{}'), request.method())
    const respond = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
    if (data instanceof Promise) void data.then(respond)
    else void respond(data)
  })
  try { await run(page) } finally { await browser.close() }
}
async function saveStateScreenshots(page, state) {
  if (!process.env.VOCABULARY_ORDER_SCREENSHOT_DIR) return
  await mkdir(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, { recursive: true })
  for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1024, 768], [1440, 900]]) {
    await page.setViewport({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px ${state} 不横向溢出`)
    await page.screenshot({ path: path.join(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, `${state}-${width}.png`), fullPage: true })
  }
}

test('旧混合轮次只能明确继续原轮次，不能因切换到原序另开轮次', { skip, timeout: 60_000 }, async () => {
  const next = [], rounds = []
  await withVocabularyPage((route, query, body) => {
    if (route === '/api/student/vocabulary/plan') return { status: 'existing_round', requestedLearningMode: 'ordered', learningMode: 'mixed', activeRound: { id: 'round:legacy', unitCode: 'Unit 1', learningMode: 'mixed' }, message: '已有其他学习方式的未完成轮次，请继续原轮次。' }
    if (route === '/api/student/vocabulary/rounds') rounds.push(body)
    if (route === '/api/student/vocabulary/next') { next.push(query); return { status: 'ready', learningMode: 'mixed', roundId: 'round:legacy', taskId: 'task:legacy', mode: 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'word', direction: 'english_to_chinese', options: ['单词'], maxHintLevel: 3, hints: [], hintLevel: 0, progress: { currentTaskNumber: 3, completedTaskCount: 2 } } }
    return {}
  }, async page => {
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.existing-round button')
    assert.equal(await page.$eval('.learning-mode-entry button', element => element.getAttribute('aria-pressed')), 'true')
    await page.setViewport({ width: 320, height: 640 })
    assert.ok(await page.$eval('.existing-round button', element => { const rect = element.getBoundingClientRect(); return rect.top >= 0 && rect.bottom < document.querySelector('.mobile-bottom-navigation').getBoundingClientRect().top }), '手机首屏能继续已有轮次')
    await saveStateScreenshots(page, 'existing-round')
    await page.click('.existing-round button')
    await page.waitForSelector('.study-card')
    assert.equal(rounds.length, 0)
    assert.equal(next[0].roundId, 'round:legacy')
    assert.equal(next[0].unitCode, 'Unit 1')
    assert.equal(next[0].learningMode, undefined, '续旧mixed省略学习方式，不改成ordered')
  })
})

test('正式入口可查看同模式暂停原轮次，显式继续前不恢复或另开轮次', { skip, timeout: 60_000 }, async () => {
  const next = [], writes = []
  const card = { status: 'ready', paused: true, learningMode: 'ordered', roundId: 'round:paused', taskId: 'task:paused', entryId: 'entry:paused', sourceEntryKey: 'seven-unit-one-six', sourceHash: 'source-seven', contentVersion: 1, unitPosition: 6, unitTotal: 58, mode: 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'hold', direction: 'english_to_chinese', options: ['拿着；抓住', '题目'], maxHintLevel: 3, hints: ['想想手里的东西'], hintLevel: 1, draft: '1', progress: { currentTaskNumber: 6, completedTaskCount: 5, orderedCompletedWordCount: 5, orderedTotalWordCount: 58 } }
  await withVocabularyPage((route, query, body, method) => {
    if (route === '/api/student/vocabulary/plan') return { status: 'ready', learningMode: 'ordered', activeRound: { id: card.roundId, unitCode: 'Unit 1', learningMode: 'ordered', paused: true } }
    if (route === '/api/student/vocabulary/next') { next.push({ method, query }); return card }
    if (method === 'POST') writes.push({ route, body })
    if (route === '/api/student/vocabulary/resume') return { resumedCount: 1 }
    return {}
  }, async page => {
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'ordered', from: 'coach' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.existing-round button')
    assert.match(await page.$eval('.existing-round', element => element.textContent), /先查看当前进度.*继续学习/s)
    assert.equal(next.length, 0, '正式入口先展示原轮次入口，不自动恢复')
    assert.equal(writes.length, 0)
    await page.click('.existing-round button')
    await page.waitForSelector('.paused-state')
    assert.equal(next.length, 1)
    assert.equal(next[0].method, 'GET')
    assert.deepEqual(next[0].query, { grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'ordered', continuous: 'true', roundId: card.roundId })
    await page.waitForFunction(roundId => new URL(location.href).searchParams.get('roundId') === roundId, {}, card.roundId)
    assert.equal(new URL(page.url()).searchParams.get('roundId'), card.roundId)
    assert.match(await page.$eval('.mobile-study-progress', element => element.textContent), /第 6 词/)
    assert.equal(await page.$('.answer-form'), null, '暂停读取后仍不能作答')
    assert.equal(writes.length, 0, '读取原卡不调用 rounds、resume 或 answer')
    await page.click('.paused-state .primary')
    await page.waitForSelector('.context-options button[aria-pressed="true"]')
    assert.match(await page.$eval('.word-area', element => element.textContent), /hold/)
    assert.equal(await page.$eval('.context-options button[aria-pressed="true"]', element => element.textContent), '题目', '显式继续后保留原卡保存选择')
    assert.match(await page.$eval('.study-hints', element => element.textContent), /想想手里的东西/)
    assert.deepEqual(writes.map(item => item.route), ['/api/student/vocabulary/resume'])
    assert.equal(writes[0].body.roundId, card.roundId)
    assert.equal(writes[0].body.learningMode, 'ordered')
    assert.equal(next.length, 1, '显式继续沿用已读回卡片')
  })
})

test('刷新保留原序轮次、单元、暂停状态和已保存选择', { skip, timeout: 60_000 }, async () => {
  const next = [], resume = []
  await withVocabularyPage((route, query, body) => {
    if (route === '/api/student/vocabulary/plan') return { status: 'ready', learningMode: 'ordered', activeRound: { id: 'round:paused', unitCode: 'Unit 1', learningMode: 'ordered', paused: true } }
    if (route === '/api/student/vocabulary/next') { next.push(query); return { status: 'ready', paused: true, learningMode: 'ordered', roundId: 'round:paused', taskId: 'task:paused', mode: 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'word', direction: 'english_to_chinese', options: ['单词', '题目'], maxHintLevel: 3, hints: [], hintLevel: 0, draft: '1', unitPosition: 8, unitTotal: 58, progress: { currentTaskNumber: 8, completedTaskCount: 7, orderedCompletedWordCount: 7, orderedTotalWordCount: 58 } } }
    if (route === '/api/student/vocabulary/resume') resume.push(body)
    return {}
  }, async page => {
    const query = new URLSearchParams({ ...orderedScope, sourceOrder: '', lessons: '', from: 'coach', unitCode: 'Unit 1', learningMode: 'ordered', roundId: 'round:paused' })
    query.delete('sourceOrder'); query.delete('lessons')
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.paused-state')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.paused-state')
    assert.equal(next.length, 2)
    assert.equal(next[1].unitCode, 'Unit 1')
    assert.equal(next[1].learningMode, 'ordered')
    assert.equal(next[1].roundId, 'round:paused')
    await page.click('.paused-state .primary')
    await page.waitForSelector('.context-options button[aria-pressed="true"]')
    assert.equal(await page.$eval('.context-options button[aria-pressed="true"]', element => element.textContent), '题目')
    assert.equal(resume[0].roundId, 'round:paused')
    assert.equal(resume[0].learningMode, 'ordered')
  })
})

test('无效教材单元在重新加载后仍明确报错，不回退到推荐教材或首单元', { skip, timeout: 60_000 }, async () => {
  const calls = []
  await withVocabularyPage(route => { calls.push(route); return {} }, async page => {
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 99', from: 'coach' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.state button')
    assert.match(await page.$eval('.state', element => element.textContent), /指定单元当前不可学习/)
    await page.click('.state button')
    await page.waitForFunction(() => document.querySelector('.state')?.textContent.includes('指定单元当前不可学习'))
    assert.equal(calls.length, 0)
    assert.equal(await page.$('.word-map'), null)
  })
})

test('待发布教材仍可从独立复习入口学习当前已发布词，针对性请求保留指定单元', { skip, timeout: 60_000 }, async () => {
  const plans = [], targeted = []
  await withVocabularyPage((route, query, body) => {
    if (route === '/api/student/vocabulary/plan') { plans.push(query); return { status: 'ready', learningMode: 'review', activeRound: null } }
    if (route === '/api/student/vocabulary/targeted-rounds') { targeted.push(body); return { status: 'ready', learningMode: 'review', roundId: 'round:review', taskId: 'task:review', mode: 'review', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'word', direction: 'english_to_chinese', options: ['单词'], maxHintLevel: 3, hints: [], hintLevel: 0, progress: { currentTaskNumber: 1, completedTaskCount: 0 } } }
    return {}
  }, async page => {
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', from: 'today', targeted: '1' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.study-card')
    assert.equal(plans[0].learningMode, 'review')
    assert.equal(targeted[0].learningMode, 'review')
    assert.equal(targeted[0].unitCode, 'Unit 1')
    assert.match(await page.$eval('.card-meta', element => element.textContent), /复习/)
  })
})

test('跨单元复习题只改变题面单元，暂停和刷新仍保留轮次范围，恢复冲突不伪写继续', { skip, timeout: 60_000 }, async () => {
  const pauses = [], next = []
  const card = { status: 'ready', learningMode: 'review', roundId: 'round:whole-book', roundUnitCode: 'Unit 1', taskId: 'task:unit-two-review', mode: 'review', lesson: { code: 'Unit 2', title: '第二单元' }, prompt: 'word', direction: 'english_to_chinese', options: ['单词'], maxHintLevel: 3, hints: [], hintLevel: 0, progress: { currentTaskNumber: 6, completedTaskCount: 5 } }
  await withVocabularyPage((route, query, body) => {
    if (route === '/api/student/vocabulary/plan') return { status: 'ready', learningMode: 'review', activeRound: null }
    if (route === '/api/student/vocabulary/rounds') return card
    if (route === '/api/student/vocabulary/pause') { pauses.push(body); return { pausedCount: 1 } }
    if (route === '/api/student/vocabulary/next') { next.push(query); return { ...card, paused: true } }
    if (route === '/api/student/vocabulary/resume') return { status: 'existing_round', learningMode: 'mixed', requestedLearningMode: 'review', activeRound: { id: 'round:other', unitCode: 'Unit 1', learningMode: 'mixed' }, message: '轮次状态已变更，请继续已有轮次。' }
    return {}
  }, async page => {
    await page.setViewport({ width: 1440, height: 900 })
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'review', from: 'coach' })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.unit-action .practice')
    await page.click('.unit-action .practice')
    await page.waitForSelector('.study-card')
    assert.match(await page.$eval('.card-meta', element => element.textContent), /第二单元/)
    await page.click('.pause')
    await page.waitForSelector('.paused-state')
    assert.equal(pauses[0].unitCode, 'Unit 1')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.paused-state')
    assert.equal(next[0].unitCode, 'Unit 1')
    await page.click('.paused-state .primary')
    await page.waitForSelector('.existing-round')
    assert.match(await page.$eval('.existing-round', element => element.textContent), /轮次状态已变更/)
    assert.equal(await page.$('.study-card'), null)
  })
})

test('原序学习完成单元后进入下一待发布单元，不重新打开已完成单元', { skip, timeout: 60_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'vocabulary-ordered-complete-fixture'); localStorage.setItem('xy-student-style-theme', theme) }, process.env.VOCABULARY_ORDER_THEME || 'garden')
  await page.setRequestInterception(true)
  let finished = false
  const rounds = [], plans = []
  const card = { status: 'ready', learningMode: 'ordered', roundId: 'round:unit-one', taskId: 'task:unit-one', mode: 'new', entryId: 'word:one', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'word', direction: 'english_to_chinese', options: ['单词', '词义二'], maxHintLevel: 3, hints: [], hintLevel: 0, progress: { currentTaskNumber: 1, completedTaskCount: 0 }, result: { verdict: 'revealed', correctAnswer: '单词' } }
  page.on('request', request => {
    const url = new URL(request.url()), path = url.pathname
    if (!path.startsWith('/api/')) return void request.continue()
    const scope = { grade: '七年级', edition: '鲁教版', volume: '上册', sourceOrder: { sourceHash: 'source-seven', totalWordCount: 368 }, lessons: [{ code: 'Unit 1', title: '第一单元', order: 1, completed: finished, locked: false }, { code: 'Unit 2', title: '第二单元', order: 2, completed: false, locked: !finished, contentPending: true, expectedWordCount: 55, publishedWordCount: 53 }] }
    const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
      : path === '/api/student/vocabulary/scopes' ? [scope]
      : path === '/api/student/vocabulary/plan' ? (plans.push(Object.fromEntries(url.searchParams)), url.searchParams.get('unitCode') === 'Unit 2' ? finished ? { status: 'content_pending', learningMode: 'ordered', lesson: { code: 'Unit 2' }, message: '还有2条教材词条待发布，原书顺序会保留。' } : { status: 'locked', learningMode: 'ordered', message: '请先完成前面的单元。' } : { status: 'ready', activeRound: null })
      : path === '/api/student/vocabulary/progress' ? { units: [{ unitCode: 'Unit 1', unitTitle: '第一单元', score: null, practicedWords: finished ? 1 : 0, wordCount: 58 }, { unitCode: 'Unit 2', unitTitle: '第二单元', score: null, practicedWords: 0, wordCount: 55 }], practicedWords: finished ? 1 : 0, wordCount: 113 }
      : path.includes('/api/student/vocabulary/progress/units/') ? { unit: { unitCode: 'Unit 1', unitTitle: '第一单元', practicedWords: 0, wordCount: 58, directions: [] }, items: [], total: 58 }
      : path === '/api/student/vocabulary/rounds' ? (rounds.push(JSON.parse(request.postData() || '{}')), card)
      : path.endsWith('/advance') ? (finished = true, { status: 'round_complete', learningMode: 'ordered', firstStudyComplete: true, nextUnitCode: 'Unit 2', nextUnitStatus: 'content_pending', round: { completedWordCount: 58 } })
      : {}
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
  })
  try {
    await page.setViewport({ width: 1440, height: 900 })
    await page.goto(`${baseUrl}/student/ai-teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.unit-action .practice')
    await page.click('.unit-shortcuts button:nth-child(2)')
    await page.waitForSelector('.unit-action p')
    assert.match(await page.$eval('.unit-action p', element => element.textContent), /请先完成前面的单元/)
    await page.waitForFunction(() => document.querySelector('.map-entry > .inline-notice')?.textContent.includes('请先完成前面的单元'))
    await page.click('.unit-shortcuts button:nth-child(1)')
    await page.waitForFunction(() => document.querySelector('.unit-shortcuts button:first-child')?.getAttribute('aria-pressed') === 'true', { timeout: 5_000 })
    await page.waitForSelector('.unit-action .practice:not([disabled])', { timeout: 5_000 })
    await page.click('.unit-action .practice')
    await page.waitForSelector('.result .primary')
    await page.click('.result .primary')
    await page.waitForSelector('.completion')
    await page.click('.completion .primary')
    await page.waitForSelector('.content-pending')
    assert.match(await page.$eval('.content-pending', element => element.textContent), /2条教材词条待发布/)
    assert.equal(plans.at(-1).unitCode, 'Unit 2')
    assert.equal(rounds.length, 1, '待发布的下一单元没有创建学习轮次')
    assert.equal(await page.$('.study-card'), null)
    await saveStateScreenshots(page, 'content-pending')
  } finally { await browser.close() }
})


// Intercepted fixtures exercise production controls, not real authorization, HTTP or PostgreSQL.
// Both palettes use an allowed management fixture; the teacher palette is a controlled theme.
for (const theme of ['teacher', 'admin']) {
  test(`教材词条查找控件受控 fixture：${theme} 主题双端保留键盘、精确参数、清空和禁用`, { skip, timeout: 60_000 }, async () => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(), reads = [], writes = []
    let holdNextRead = false, heldRead = null
    const respond = request => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [] }) })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-search-controls-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return void request.continue()
      if (url.pathname === '/api/vocabulary-admin/entries' && request.method() === 'GET') {
        reads.push(Object.fromEntries(url.searchParams))
        if (holdNextRead) { holdNextRead = false; heldRead = request; return }
        return void respond(request)
      }
      if (url.pathname.startsWith('/api/vocabulary-admin/') && request.method() !== 'GET') writes.push({ method: request.method(), path: url.pathname })
      const data = url.pathname === '/api/auth/me' ? { activeRole: 'admin_regular', availableRoles: ['admin_regular'], permissions: ['course:edit'] } : {}
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const form = '.entry-search', submit = `${form} button[type="submit"]`, clear = `${form} button[type="button"]`
    const fields = [
      ['grade', '查找年级', '七年级'], ['edition', '查找教材版本', '鲁教版（五四学制）'],
      ['volume', '查找册别', '上册'], ['unitCode', '查找单元', 'UNIT 1'], ['word', '查找单词', 'hold'],
    ]
    const input = label => `${form} input[aria-label="${label}"]`
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const fill = async (selector, value) => { await page.$eval(selector, element => { element.focus(); element.select() }); await page.keyboard.press('Backspace'); await page.type(selector, value) }
    const nextRead = () => page.waitForRequest(request => new URL(request.url()).pathname === '/api/vocabulary-admin/entries' && request.method() === 'GET')
    try {
      await page.goto(`${baseUrl}/teacher/vocabulary`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector(`${submit}:not([disabled])`)
      assert.deepEqual(reads, [{}], '首次读取没有筛选参数；fixture 不验证服务端 recent200')
      await page.evaluate(value => { document.documentElement.dataset.workspaceTheme = value }, theme)
      for (const [width, height] of [[320, 640], [390, 844], [430, 932], [1024, 768], [1440, 900]]) {
        await page.setViewport({ width, height })
        await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
        await page.$eval(form, element => { element.scrollIntoView({ block: 'center', inline: 'nearest' }); element.closest('.vocabulary-manage').scrollLeft = 0 })
        await settle()
        const layout = await page.$eval(form, element => {
          const bounds = element.getBoundingClientRect(), controls = [...element.querySelectorAll('input, button')]
          const within = control => { const target = control instanceof HTMLInputElement ? control.closest('.el-input__wrapper') : control, rect = target.getBoundingClientRect(); return rect.width >= 44 && rect.height >= 44 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 }
          const labels = [...element.querySelectorAll('input')].every(control => control.id && [...element.querySelectorAll('label')].some(label => label.control === control))
          const rootStyle = getComputedStyle(document.documentElement), expected = document.createElement('span').style
          expected.backgroundImage = rootStyle.getPropertyValue('--gradient-sun'); expected.color = rootStyle.getPropertyValue('--color-text-on-bright')
          const actionStyle = getComputedStyle(element.querySelector('button[type="submit"]'))
          return { nativeForm: element instanceof HTMLFormElement && element.classList.contains('el-form'), nativeInputs: controls.filter(control => control instanceof HTMLInputElement).every(control => control.closest('.el-input__wrapper')), elementButtons: controls.filter(control => control instanceof HTMLButtonElement).every(control => control.classList.contains('el-button')), labels, within: controls.every(within), overflow: element.scrollWidth > element.clientWidth + 1, viewport: bounds.left >= -1 && bounds.right <= innerWidth + 1, palette: actionStyle.backgroundImage === expected.backgroundImage && actionStyle.color === expected.color }
        })
        assert.ok(layout.nativeForm && layout.nativeInputs && layout.elementButtons && layout.labels, `${theme} ${width}px 正式 Element Plus 与标签关系保持`)
        assert.ok(layout.within && layout.viewport && !layout.overflow, `${theme} ${width}px 查找控件可达且局部无横向溢出；不覆盖遗留 table/main`)
        assert.ok(layout.palette, `${theme} ${width}px 主操作跟随角色主题`)
        await page.focus(input(fields[0][1]))
        for (const selector of [...fields.map(([, label]) => input(label)), submit, clear]) {
          const focus = await page.$eval(selector, element => {
            const style = getComputedStyle(element.closest('.el-input__wrapper') || element)
            return { active: document.activeElement === element, visible: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 }
          })
          assert.ok(focus.active && focus.visible, `${theme} ${width}px Tab 顺序及焦点轮廓：${selector}`)
          await page.keyboard.press('Tab')
        }
        for (const [, label, value] of fields) await fill(input(label), ` ${value} `)
        const readCount = reads.length, search = nextRead()
        holdNextRead = true
        await page.focus(input(fields.at(-1)[1])); await page.keyboard.press('Enter'); await search
        await page.waitForSelector(`${submit}[disabled]`)
        assert.deepEqual(reads.at(-1), Object.fromEntries(fields.map(([key, , value]) => [key, value])), `${theme} ${width}px Enter 发送五项 trim 后精确参数`)
        assert.equal(await page.$eval(clear, element => element.disabled), true, '读取等待时清空也禁用')
        await page.keyboard.press('Enter'); await page.click(clear); await settle()
        assert.equal(reads.length, readCount + 1, '禁用期间 Enter/清空不发送重复读取')
        assert.ok(heldRead, '夹具保留实际发出的读取，未用延时模拟 loading')
        const pending = heldRead; heldRead = null; await respond(pending)
        await page.waitForSelector(`${submit}:not([disabled])`)
        assert.equal(await page.$eval(clear, element => element.disabled), false, '返回后恢复清空')
        await fill(input(fields.at(-1)[1]), '   ')
        const blankRead = nextRead(); await page.keyboard.press('Enter'); await blankRead
        await page.waitForSelector(`${submit}:not([disabled])`)
        assert.deepEqual(reads.at(-1), Object.fromEntries(fields.slice(0, -1).map(([key, , value]) => [key, value])), '空白字段不进入请求')
        const clearRead = nextRead(); await page.click(clear); await clearRead
        await page.waitForSelector(`${submit}:not([disabled])`)
        assert.deepEqual(reads.at(-1), {}, '清空移除全部五项查询参数')
        assert.ok(await page.$$eval(`${form} input`, controls => controls.every(control => control.value === '')), '清空输入可见值')
        assert.equal(new URL(page.url()).pathname, '/teacher/vocabulary', '原生表单提交保持页面')
        if (process.env.VOCABULARY_ORDER_SCREENSHOT_DIR) {
          await mkdir(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, { recursive: true })
          await page.$eval(form, element => element.scrollIntoView({ block: 'center', inline: 'nearest' }))
          await page.screenshot({ path: path.join(process.env.VOCABULARY_ORDER_SCREENSHOT_DIR, `teacher-search-${theme}-${width}.png`), fullPage: true })
        }
      }
      assert.deepEqual(writes, [], '查找/清空不触发词汇写接口')
    } finally {
      if (heldRead) await respond(heldRead).catch(() => {})
      await browser.close()
    }
  })
}


const rejectedRoundActions = [
  { name: '保存草稿', kind: 'draft', selector: '.context-options button:nth-child(2)' },
  { name: '新词提示', kind: 'studyHint', selector: '.study-hint-control' },
  { name: '语境提示', kind: 'contextHint', selector: '.context-hint' },
  { name: '辨义', kind: 'diagnose', selector: '.answer-form button:first-of-type' },
  { name: '暂停', kind: 'pause', selector: '.pause' },
  { name: '继续', kind: 'resume', selector: '.paused-state .primary' },
]
for (const failure of ['内容400', '网络异常']) for (const action of rejectedRoundActions) {
  test(`整轮内容拒绝衔接受控 fixture：${failure} · ${action.name}`, { skip, timeout: 30_000 }, async () => {
    const { default: puppeteer } = await import('puppeteer-core')
    const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(), nextReads = [], writes = []
    let rejected = false
    const card = { status: 'ready', learningMode: 'ordered', roundId: 'round:guard', roundUnitCode: 'Unit 1', taskId: 'task:guard', entryId: 'entry:guard', mode: 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'hold', direction: 'english_to_chinese', options: ['拿着', '抓住', '骑车', '旅行'], draft: '0', hints: ['原有助记'], hintLevel: 1, maxHintLevel: 3, unitPosition: 6, unitTotal: 58, progress: { currentTaskNumber: 6, completedTaskCount: 5, totalTaskCount: 10, orderedCompletedWordCount: 5, orderedTotalWordCount: 58 }, paused: action.kind === 'resume' }
    if (action.kind === 'contextHint') Object.assign(card, { direction: 'context', sentence: 'Hold the door.', prompt: '选择词义', hasContextHint: true, maxHintLevel: 0 })
    if (action.kind === 'diagnose') card.result = { verdict: 'incorrect', diagnostic: { question: '请选择原有义项', options: ['拿着物品', '举行活动'] } }
    const pending = { status: 'content_pending', learningMode: 'ordered', reason: 'content_invalidated', recoverRoundId: card.roundId, activeRound: { id: card.roundId, unitCode: 'Unit 1', learningMode: 'ordered' }, message: '本轮词条内容有误，请等待复核发布。' }
    const actionRoute = ['pause', 'resume'].includes(action.kind) ? `/api/student/vocabulary/${action.kind}` : `/api/student/vocabulary/round-tasks/${card.taskId}/input`
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'vocabulary-round-rejection-fixture'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url()), route = url.pathname
      if (!route.startsWith('/api/')) return void request.continue()
      if (route.startsWith('/api/student/vocabulary/') && request.method() === 'POST') {
        writes.push({ route, body: JSON.parse(request.postData() || '{}') })
        if (route === actionRoute) {
          rejected = true
          if (failure === '网络异常') return void request.abort('failed')
          return void request.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ statusCode: 400, message: pending.message }) })
        }
      }
      const data = route === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : route === '/api/student/vocabulary/scopes' ? [orderedScope]
        : route === '/api/student/vocabulary/plan' ? { status: 'ready', learningMode: 'ordered', activeRound: { id: card.roundId, unitCode: 'Unit 1', learningMode: 'ordered' } }
        : route === '/api/student/vocabulary/next' ? (nextReads.push(Object.fromEntries(url.searchParams)), rejected ? pending : card)
        : route === '/api/student/vocabulary/progress' ? { units: [], practicedWords: 5, wordCount: 113 }
        : {}
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    try {
      await page.setViewport({ width: 1024, height: 768 })
      const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'ordered', roundId: card.roundId, from: 'coach' })
      await page.goto(`${baseUrl}/student/ai-teacher/vocabulary?${query}`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector(action.selector)
      assert.equal(nextReads.length, 1)
      const mutation = page.waitForRequest(request => new URL(request.url()).pathname === actionRoute && request.method() === 'POST')
      await page.click(action.selector); await mutation
      if (failure === '内容400') {
        await page.waitForSelector('.content-pending .recover-round:not([disabled])', { timeout: 3_000 })
        assert.equal(nextReads.length, 2, '内容拒绝后重新读取权威状态')
        assert.equal(nextReads.at(-1).roundId, card.roundId, '重新读取绑定被拒绝的原轮次')
        assert.equal(nextReads.at(-1).learningMode, 'ordered')
        assert.equal(nextReads.at(-1).unitCode, 'Unit 1')
        assert.match(await page.$eval('.content-pending', element => element.textContent), /内容有误/)
        for (const selector of ['.study-card', '.result', '.context-options', '.context-hint-text', '.paused-state']) assert.equal(await page.$(selector), null, '待复核时旧卡、答案和输入操作隐藏')
      } else {
        await page.waitForFunction(() => document.querySelector('.study-card')?.textContent.includes('请重试'), { timeout: 3_000 })
        assert.equal(nextReads.length, 1, '网络故障保留当前卡，不伪读成内容失效')
        assert.equal(await page.$('.content-pending'), null)
        if (action.kind === 'draft') assert.equal(await page.$eval('.context-options button[aria-pressed="true"]', element => element.textContent), '抓住', '失败草稿仍可见以便重试')
        if (action.kind === 'studyHint') assert.match(await page.$eval('.study-hints', element => element.textContent), /原有助记/)
        if (action.kind === 'contextHint') { assert.ok(await page.$('.context-hint')); assert.equal(await page.$('.context-hint-text'), null, '失败不伪造新提示') }
        if (action.kind === 'diagnose') assert.match(await page.$eval('.answer-form', element => element.textContent), /请选择原有义项/)
        if (['pause', 'resume'].includes(action.kind)) assert.equal(Boolean(await page.$('.paused-state')), action.kind === 'resume', '网络失败不伪写暂停或恢复')
      }
      assert.equal(writes.length, 1, '读取 pending 不自动恢复、答题或新开轮次')
      assert.equal(writes[0].route, actionRoute)
      const body = writes[0].body
      if (action.kind === 'draft') assert.deepEqual(body, { draft: '1' })
      else if (['studyHint', 'contextHint'].includes(action.kind)) assert.deepEqual(body, { hint: true })
      else if (action.kind === 'diagnose') assert.deepEqual(body, { diagnostic: '0' })
      else assert.equal(body.roundId, card.roundId)
    } finally { await browser.close() }
  })
}
// Race fixtures use normal page actions with intercepted responses; they are not auth/HTTP/PG acceptance.
async function withRejectedRoundRace({ holdDraft = false, nextFailure = '', retryContent = false, reenterNewRound = false } = {}, run) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage(), writes = [], nextReads = [], pageErrors = []
  let invalidated = false, heldDraft = null, oldDraftCount = 0, scopeLoads = 0
  const oldCard = { status: 'ready', learningMode: 'ordered', roundId: 'round:race-old', roundUnitCode: 'Unit 1', taskId: 'task:race-old', entryId: 'entry:race-old', mode: 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'old-word', direction: 'english_to_chinese', options: ['旧选项一', '旧选项二', '旧选项三', '旧选项四'], draft: '0', hints: ['旧提示'], hintLevel: 1, maxHintLevel: 3, unitPosition: 6, unitTotal: 58, progress: { currentTaskNumber: 6, completedTaskCount: 5, totalTaskCount: 10, orderedCompletedWordCount: 5, orderedTotalWordCount: 58 } }
  const newCard = { ...oldCard, roundId: 'round:race-new', taskId: 'task:race-new', entryId: 'entry:race-new', prompt: 'new-word', options: ['新选项一', '新选项二', '新选项三', '新选项四'], draft: '0', choiceUpgradeNotice: '新轮次提示', hints: ['新提示'] }
  const pending = { status: 'content_pending', learningMode: 'ordered', reason: 'content_invalidated', recoverRoundId: oldCard.roundId, activeRound: { id: oldCard.roundId, unitCode: 'Unit 1', learningMode: 'ordered' }, message: '原轮次内容有误，等待复核后恢复。' }
  const respond = (request, data) => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  const rejectContent = request => { invalidated = true; return request.respond({ status: 400, contentType: 'application/json', body: JSON.stringify({ statusCode: 400, message: pending.message }) }) }
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('xy-token', 'vocabulary-round-race-fixture')
    window.__roundRaceUnhandled = []
    window.addEventListener('unhandledrejection', event => window.__roundRaceUnhandled.push(String(event.reason?.message || event.reason)))
  })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url()), route = url.pathname, body = JSON.parse(request.postData() || '{}')
    if (!route.startsWith('/api/')) return void request.continue()
    if (route.startsWith('/api/student/vocabulary/') && request.method() === 'POST') writes.push({ route, body })
    if (route === '/api/student/vocabulary/round-tasks/task:race-old/input') {
      if (Object.hasOwn(body, 'draft')) { oldDraftCount++; if (holdDraft && oldDraftCount === 1) { heldDraft = request; return }; return void (oldDraftCount === 1 ? rejectContent(request) : respond(request, { saved: true })) }
      return void rejectContent(request)
    }
    if (route === '/api/student/vocabulary/round-tasks/task:race-new/input') { newCard.draft = body.draft; return void respond(request, { saved: true }) }
    if (route === '/api/student/vocabulary/rounds') return void respond(request, newCard)
    if (route === '/api/student/vocabulary/answers') {
      if (retryContent && body.taskId === oldCard.taskId) {
        if (body.isRetry) return void rejectContent(request)
        oldCard.result = { verdict: 'incorrect', correctAnswer: '原轮答案', word: oldCard.prompt }
        return void respond(request, oldCard.result)
      }
      newCard.result = { verdict: 'correct', correctAnswer: '新轮答案', word: newCard.prompt }; return void respond(request, newCard.result)
    }
    if (route === '/api/student/vocabulary/next') {
      nextReads.push(Object.fromEntries(url.searchParams))
      if (nextReads.length > 1 && nextFailure) {
        const failure = nextFailure; nextFailure = ''
        return void (failure === 'abort' ? request.abort('failed') : request.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: '读取暂不可用' }) }))
      }
      return void respond(request, url.searchParams.get('roundId') === newCard.roundId ? newCard : invalidated ? pending : oldCard)
    }
    if (reenterNewRound && route === '/api/student/vocabulary/scopes') scopeLoads++
    const data = route === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
      : ['/api/student/available-ai-models', '/api/student/learning-projects', '/api/student/chat-sessions'].includes(route) ? []
      : route === '/api/student/vocabulary/scopes' ? [orderedScope]
      : route === '/api/student/vocabulary/plan' ? reenterNewRound && scopeLoads > 1 ? { status: 'existing_round', learningMode: 'ordered', activeRound: { id: newCard.roundId, unitCode: 'Unit 1', learningMode: 'ordered' } } : invalidated ? pending : { status: 'ready', learningMode: 'ordered', activeRound: { id: oldCard.roundId, unitCode: 'Unit 1', learningMode: 'ordered' } }
      : route === '/api/student/vocabulary/progress' ? { units: [], practicedWords: 5, wordCount: 113 } : {}
    void respond(request, data)
  })
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const releaseDraft = async failure => { assert.ok(heldDraft, '原轮 draft 必须已真实发出'); const request = heldDraft; heldDraft = null; await (failure === 'abort' ? request.abort('failed') : rejectContent(request)); await settle() }
  try {
    await page.setViewport({ width: 1024, height: 768 })
    const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'ordered', roundId: oldCard.roundId, from: 'coach' })
    await page.goto(baseUrl + '/student/ai-teacher/vocabulary?' + query, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.study-card .context-options')
    await run({ page, writes, nextReads, pageErrors, releaseDraft, settle, oldCard, newCard })
  } finally { if (heldDraft) await heldDraft.abort('failed').catch(() => {}); await browser.close() }
}

test('整轮拒绝并发保护 fixture：重读失败关闭旧卡并保留明确重试', { skip, timeout: 40_000 }, async () => {
  for (const nextFailure of ['abort', '500']) await withRejectedRoundRace({ nextFailure }, async ({ page, writes, nextReads, pageErrors, oldCard }) => {
    await page.click('.context-options button:nth-child(2)')
    await page.waitForSelector('.vocabulary-coach .state button', { timeout: 3_000 })
    for (const selector of ['.study-card', '.pause', '.context-options', '.reveal']) assert.equal(await page.$(selector), null, '已知失效旧卡不因重读失败继续可写')
    assert.match(await page.$eval('.state', element => element.textContent), /内容有误|重新/)
    assert.deepEqual(pageErrors, [], '重读失败不得产生 pageerror')
    assert.deepEqual(await page.evaluate(() => window.__roundRaceUnhandled), [], '重读失败不得产生 unhandledrejection')
    assert.ok(nextReads.length >= 2 && nextReads.every(query => query.roundId === oldCard.roundId), '失败读取仍绑定原轮次')
    await page.click('.state button')
    await page.waitForSelector('.content-pending .recover-round:not([disabled])', { timeout: 3_000 })
    assert.equal(writes.length, 1, '重读重试不制造写入或自动恢复')
    assert.deepEqual(pageErrors, [])
    assert.deepEqual(await page.evaluate(() => window.__roundRaceUnhandled), [])
  })
})

test('整轮拒绝并发保护 fixture：首个草稿失效后停止旧卡后续排队写入', { skip, timeout: 30_000 }, async () => {
  await withRejectedRoundRace({ holdDraft: true }, async ({ page, writes, nextReads, releaseDraft, settle, oldCard }) => {
    const sent = page.waitForRequest(request => request.url().endsWith('/round-tasks/task:race-old/input') && request.method() === 'POST')
    await page.click('.context-options button:nth-child(2)'); await sent
    await page.click('.context-options button:nth-child(3)')
    await releaseDraft('content')
    await page.waitForSelector('.content-pending .recover-round:not([disabled])', { timeout: 3_000 })
    await settle()
    assert.deepEqual(writes.filter(item => item.route.endsWith('/input')).map(item => item.body), [{ draft: '1' }], '第二个旧卡草稿在队列发送前必须被阻止')
    assert.ok(nextReads.every(query => query.roundId === oldCard.roundId))
    assert.equal(await page.$('.study-card'), null)
  })
})

test('整轮拒绝并发保护 fixture：旧草稿迟到不改显式恢复的新轮次', { skip, timeout: 40_000 }, async () => {
  for (const oldFailure of ['content', 'abort']) await withRejectedRoundRace({ holdDraft: true }, async ({ page, writes, nextReads, releaseDraft, settle, oldCard, newCard, pageErrors }) => {
    const dialogs = []
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss() })
    const sent = page.waitForRequest(request => request.url().endsWith('/round-tasks/task:race-old/input') && request.method() === 'POST')
    await page.click('.context-options button:nth-child(2)'); await sent
    await page.click('.study-hint-control')
    await page.waitForSelector('.content-pending .recover-round:not([disabled])', { timeout: 3_000 })
    await page.click('.recover-round')
    await page.waitForFunction(() => document.querySelector('.word-area')?.textContent.includes('new-word'))
    const newDraft = page.waitForRequest(request => request.url().endsWith('/round-tasks/task:race-new/input') && request.method() === 'POST')
    await page.click('.context-options button:nth-child(2)'); await newDraft
    await page.waitForFunction(() => document.querySelector('.answer-form small')?.textContent.includes('选择已保存'))
    await page.click('.answer-form .primary')
    await page.waitForFunction(() => document.querySelector('.result')?.textContent.includes('新轮答案'))
    const snapshot = () => page.evaluate(() => ({ round: new URL(location.href).searchParams.get('roundId'), card: document.querySelector('.study-card')?.textContent, result: document.querySelector('.result')?.textContent, notice: [...document.querySelectorAll('.inline-notice')].map(element => element.textContent) }))
    const before = await snapshot(), readCount = nextReads.length, writeCount = writes.length
    assert.equal(before.round, newCard.roundId)
    assert.equal(newCard.draft, '1', '新轮草稿由正常选择写入')
    assert.ok(writes.some(item => item.route.endsWith('/rounds') && item.body.recoverRoundId === oldCard.roundId), '新轮只由明确恢复创建')
    await releaseDraft(oldFailure); await settle()
    assert.deepEqual(await snapshot(), before, '迟到旧 response 不覆盖新轮卡、结果、notice 或 route')
    assert.equal(nextReads.length, readCount, '迟到旧错误不得借当前新轮身份重读')
    assert.equal(writes.length, writeCount)
    assert.deepEqual(pageErrors, [])
    assert.deepEqual(await page.evaluate(() => window.__roundRaceUnhandled), [])
    await Promise.all([
      page.waitForFunction(() => location.pathname === '/student/ai-teacher', { timeout: 3_000 }),
      page.click('.vocabulary-header .back'),
    ])
    assert.deepEqual(dialogs, [], '旧 draftFailed 不得使已保存新轮结果变成离开确认')
    assert.equal(new URL(page.url()).pathname, '/student/ai-teacher')
  })
})

test('整轮拒绝并发保护 fixture：订正卡失效后不保留旧输入离开确认', { skip, timeout: 30_000 }, async () => {
  await withRejectedRoundRace({ retryContent: true }, async ({ page, writes, nextReads, pageErrors, oldCard }) => {
    const dialogs = []
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss() })
    await page.click('.answer-form .primary')
    await page.waitForSelector('.result .retry-action', { timeout: 3_000 })
    await page.click('.retry-action')
    await page.click('.context-options button:nth-child(2)')
    assert.equal(await page.$eval('.context-options button:nth-child(2)', button => button.getAttribute('aria-pressed')), 'true', '订正答案通过正常选择产生')
    const rejected = page.waitForRequest(request => request.url().endsWith('/vocabulary/answers') && JSON.parse(request.postData() || '{}').isRetry === true, { timeout: 3_000 })
    await page.click('.answer-form .primary'); await rejected
    await page.waitForSelector('.content-pending .recover-round:not([disabled])', { timeout: 3_000 })
    assert.equal(await page.$('.study-card'), null)
    assert.equal(await page.$('.result'), null)
    const answers = writes.filter(item => item.route.endsWith('/answers')).map(item => ({ taskId: item.body.taskId, answer: item.body.answer, isRetry: item.body.isRetry }))
    assert.deepEqual(answers, [{ taskId: oldCard.taskId, answer: '0', isRetry: false }, { taskId: oldCard.taskId, answer: '1', isRetry: true }], '首次作答与订正均绑定原任务')
    assert.equal(writes.length, 2, '本地订正不制造草稿或自动恢复写入')
    assert.ok(nextReads.length === 2 && nextReads.every(query => query.roundId === oldCard.roundId), '内容失效重读绑定原轮次')
    const [left, clicked] = await Promise.allSettled([
      page.waitForFunction(() => location.pathname === '/student/ai-teacher', { timeout: 3_000 }),
      page.click('.vocabulary-header .back'),
    ])
    assert.equal(clicked.status, 'fulfilled', '返回由一次普通点击完成')
    assert.deepEqual(dialogs, [], '已知失效的订正输入不得继续触发离开确认')
    assert.equal(left.status, 'fulfilled', '正常返回必须在原三秒预算内完成路由')
    assert.equal(new URL(page.url()).pathname, '/student/ai-teacher')
    assert.deepEqual(pageErrors, [])
    assert.deepEqual(await page.evaluate(() => window.__roundRaceUnhandled), [])
  })
})

test('整轮拒绝并发保护 fixture：确认离开后的旧草稿不能影响重入新页面', { skip, timeout: 40_000 }, async () => {
  for (const oldFailure of ['content', 'abort']) await withRejectedRoundRace({ holdDraft: true, reenterNewRound: true }, async ({ page, writes, nextReads, pageErrors, releaseDraft, settle, oldCard, newCard }) => {
    const dialogs = []
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); if (dialogs.length === 1) await dialog.accept(); else await dialog.dismiss() })
    const sent = page.waitForRequest(request => request.url().endsWith('/round-tasks/task:race-old/input') && request.method() === 'POST', { timeout: 3_000 })
    await page.click('.context-options button:nth-child(2)'); await sent
    await Promise.all([
      page.waitForFunction(() => location.pathname === '/student/ai-teacher', { timeout: 3_000 }),
      page.click('.vocabulary-header .back'),
    ])
    assert.deepEqual(dialogs, ['输入尚未保存，确定放弃并离开？取消可继续编辑。'], '旧草稿保存中由正常确认明确离开')
    await Promise.all([
      page.waitForSelector('.existing-round button:not([disabled])', { timeout: 3_000 }),
      page.goBack({ waitUntil: 'domcontentloaded', timeout: 3_000 }),
    ])
    await page.click('.existing-round button')
    await page.waitForFunction(() => document.querySelector('.word-area')?.textContent.includes('new-word'), { timeout: 3_000 })
    const snapshot = () => page.evaluate(() => ({ url: location.href, card: document.querySelector('.study-card')?.textContent, result: document.querySelector('.result')?.textContent, notice: [...document.querySelectorAll('.inline-notice')].map(element => element.textContent) }))
    const before = await snapshot(), readCount = nextReads.length, writeCount = writes.length
    assert.equal(new URL(before.url).searchParams.get('roundId'), newCard.roundId)
    assert.deepEqual(nextReads.map(query => query.roundId), [oldCard.roundId, newCard.roundId], '重入由正式继续入口读取 fixture 提供的新轮次')
    const finished = new Promise(resolve => {
      const event = oldFailure === 'abort' ? 'requestfailed' : 'requestfinished'
      const listener = request => { if (request.url().endsWith('/round-tasks/task:race-old/input')) { page.off(event, listener); resolve() } }
      page.on(event, listener)
    })
    await releaseDraft(oldFailure); await finished; await settle()
    assert.equal(nextReads.length, readCount, '已卸载旧卡回调不得再发旧轮次 GET')
    assert.equal(writes.length, writeCount, '已卸载旧卡回调不得制造写入')
    assert.deepEqual(await snapshot(), before, '旧回调不得改写重入页面的全局路由或卡片')
    assert.deepEqual(dialogs, ['输入尚未保存，确定放弃并离开？取消可继续编辑。'])
    assert.deepEqual(pageErrors, [])
    assert.deepEqual(await page.evaluate(() => window.__roundRaceUnhandled), [])
  })
})

// Controlled component/browser fixtures reuse the existing auth setup; these are not staging HTTP or PostgreSQL evidence.
async function withPageReadBoundary(boundary, run) {
  const completion = boundary === 'completion', learningMode = completion ? 'review' : 'ordered'
  const newCard = { status: 'ready', learningMode, roundId: 'round:page-new', roundUnitCode: 'Unit 1', taskId: 'task:page-new', entryId: 'entry:page-new', mode: completion ? 'review' : 'new', lesson: { code: 'Unit 1', title: '第一单元' }, prompt: 'new-page-word', direction: 'english_to_chinese', options: ['新页答案', '其他释义'], maxHintLevel: 3, hintLevel: 0, hints: [], progress: { currentTaskNumber: 1, completedTaskCount: 0, totalTaskCount: 5 } }
  const oldCard = { ...newCard, roundId: 'round:page-old', taskId: 'task:page-old', entryId: 'entry:page-old', prompt: 'old-page-word', ...(completion ? { result: { verdict: 'correct', correctAnswer: '旧页答案' } } : {}) }
  const lateCard = { ...newCard, roundId: 'round:page-late', taskId: 'task:page-late', entryId: 'entry:page-late', prompt: 'late-old-page-word' }
  const requests = [], pageErrors = []
  let scopeLoads = 0, planReads = 0, heldRequest, releaseResponse, released = false
  const responseGate = new Promise(resolve => { releaseResponse = resolve })
  await withVocabularyPage(async (route, query) => {
    if (['/api/student/available-ai-models', '/api/student/learning-projects', '/api/student/chat-sessions'].includes(route)) return []
    if (route === '/api/student/vocabulary/plan') {
      planReads++
      if (scopeLoads >= (completion ? 3 : 2)) return { status: 'existing_round', learningMode, activeRound: { id: newCard.roundId, unitCode: 'Unit 1', learningMode } }
      if (!completion && planReads === 2) await responseGate
      return { status: 'ready', learningMode, activeRound: completion && planReads > 1 ? null : { id: oldCard.roundId, unitCode: 'Unit 1', learningMode } }
    }
    if (route === '/api/student/vocabulary/next') return query.roundId === newCard.roundId ? newCard : oldCard
    if (route.endsWith('/advance')) return { status: 'round_complete', learningMode, firstStudyComplete: false, round: { completedWordCount: 10, needsReviewWordCount: 0 } }
    if (route === '/api/student/vocabulary/rounds') { await responseGate; return lateCard }
    return {}
  }, async page => {
    page.on('pageerror', error => pageErrors.push(error.message))
    page.on('request', request => {
      const url = new URL(request.url()), route = url.pathname
      if (route === '/api/student/vocabulary/scopes') scopeLoads++
      if (!route.startsWith('/api/student/vocabulary/')) return
      requests.push({ route, method: request.method(), query: Object.fromEntries(url.searchParams), body: JSON.parse(request.postData() || '{}') })
      if ((!completion && route === '/api/student/vocabulary/plan' && planReads === 2) || (completion && route === '/api/student/vocabulary/rounds')) heldRequest = request
    })
    const step = async (stage, action) => {
      try { return await action() }
      catch (cause) {
        const state = { url: page.url(), scopeLoads, planReads, held: heldRequest?.url(), requests: requests.map(item => ({ route: item.route, method: item.method, query: item.query })), pageErrors }
        throw new Error(`${boundary} fixture [${stage}]: ${cause.message}; ${JSON.stringify(state)}`, { cause })
      }
    }
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const releaseHeld = async () => {
      assert.ok(heldRequest, '旧页面请求必须由正式控件真实发出')
      const response = page.waitForResponse(response => response.request() === heldRequest, { timeout: 3_000 })
      released = true; releaseResponse()
      await step('释放已发出旧请求并读取响应完成', async () => { await (await response).text(); await settle() })
    }
    const reenter = async () => {
      await step('一次普通返回完成离开路由', () => Promise.all([
        page.waitForFunction(() => location.pathname === '/student/ai-teacher', { timeout: 3_000 }),
        page.click('.vocabulary-header .back'),
      ]))
      await step('正常历史返回显示新页正式继续入口', () => Promise.all([
        page.waitForSelector('.existing-round button:not([disabled])', { timeout: 3_000 }),
        page.goBack({ waitUntil: 'domcontentloaded', timeout: 3_000 }),
      ]))
      await step('正式继续入口读取并显示 N 卡片', async () => {
        await page.click('.existing-round button')
        await page.waitForFunction(() => document.querySelector('.word-area')?.textContent.includes('new-page-word'), { timeout: 3_000 })
      })
    }
    const snapshot = () => page.evaluate(() => ({ url: location.href, card: document.querySelector('.study-card')?.textContent, result: document.querySelector('.result')?.textContent, notice: [...document.querySelectorAll('.inline-notice')].map(element => element.textContent) }))
    let primaryError
    try {
      await page.setViewport({ width: 1024, height: 768 })
      const query = new URLSearchParams({ grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode, from: 'coach', ...(completion ? { roundId: oldCard.roundId } : {}) })
      await step('初始正式学习页面导航', () => page.goto(baseUrl + '/student/ai-teacher/vocabulary?' + query, { waitUntil: 'domcontentloaded' }))
      await run({ page, requests, pageErrors, releaseHeld, reenter, snapshot, step, oldCard, newCard, lateCard })
    } catch (cause) { primaryError = cause; throw cause }
    finally {
      if (heldRequest && !released) {
        try { await releaseHeld() }
        catch (cause) { if (primaryError) primaryError.message += `; cleanup: ${cause.message}`; else throw cause }
      } else releaseResponse()
    }
  })
}

test('页面读取并发保护 fixture：旧单元选择响应不能改写重入新轮次的 URL', { skip, timeout: 40_000 }, async () => {
  await withPageReadBoundary('plan', async ({ page, requests, pageErrors, releaseHeld, reenter, snapshot, step, newCard }) => {
    const dialogs = []
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss() })
    await step('地图正式单元按钮就绪', () => page.waitForSelector('.unit-shortcuts button', { timeout: 3_000 }))
    await step('一次正常单元选择实际发出 held GET plan', () => Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === '/api/student/vocabulary/plan', { timeout: 3_000 }),
      page.click('.unit-shortcuts button'),
    ]))
    await reenter()
    const before = await snapshot(), requestCount = requests.length
    assert.equal(new URL(before.url).searchParams.get('roundId'), newCard.roundId)
    assert.deepEqual(requests.filter(item => item.route.endsWith('/next')).map(item => item.query.roundId), [newCard.roundId], '重入由正式继续入口绑定新轮次读取')
    assert.equal(requests.filter(item => item.method === 'POST').length, 0, '单元选择和正式继续不制造学习写入')
    await releaseHeld()
    assert.deepEqual(await snapshot(), before, '已卸载页面的单元响应不得删改新页面 URL 或卡片')
    assert.equal(requests.length, requestCount, '旧单元响应不得触发额外读取或写入')
    assert.deepEqual(dialogs, [])
    assert.deepEqual(pageErrors, [])
  })
})

test('页面读取并发保护 fixture：完成页的旧开轮响应不能覆盖重入的新页面', { skip, timeout: 40_000 }, async () => {
  await withPageReadBoundary('completion', async ({ page, requests, pageErrors, releaseHeld, reenter, snapshot, step, oldCard, newCard }) => {
    const dialogs = []
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss() })
    await step('已保存结果的正式下一词操作就绪', () => page.waitForSelector('.result .primary', { timeout: 3_000 }))
    await step('正常推进进入正式完成页', async () => {
      await page.click('.result .primary')
      await page.waitForSelector('.completion .primary', { timeout: 3_000 })
    })
    await step('一次正常完成按钮实际发出 held POST rounds', () => Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === '/api/student/vocabulary/rounds' && request.method() === 'POST', { timeout: 3_000 }),
      page.click('.completion .primary'),
    ]))
    const rounds = requests.filter(item => item.route.endsWith('/rounds'))
    assert.equal(rounds.length, 1, '开轮只由正常完成按钮发出一次')
    assert.deepEqual(rounds[0].body, { grade: orderedScope.grade, edition: orderedScope.edition, volume: orderedScope.volume, unitCode: 'Unit 1', learningMode: 'review', continuous: true }, '未完成的开轮绑定完成页原教材和学习方式')
    await reenter()
    const before = await snapshot(), requestCount = requests.length
    assert.equal(new URL(before.url).searchParams.get('roundId'), newCard.roundId)
    assert.deepEqual(requests.filter(item => item.route.endsWith('/next')).map(item => item.query.roundId), [oldCard.roundId, newCard.roundId])
    assert.equal(requests.filter(item => item.method === 'POST').length, 2, '仅正常完成推进与已发出的旧开轮，重入不另开轮')
    await releaseHeld()
    assert.deepEqual(await snapshot(), before, '已卸载完成页的开轮响应不得改写新页面 URL、卡片或 notice')
    assert.equal(requests.length, requestCount, '迟到开轮不得再发读取或学习写入')
    assert.deepEqual(dialogs, [])
    assert.deepEqual(pageErrors, [])
  })
})
