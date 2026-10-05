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

test('失效轮次等待修订后从明确恢复按钮进入后继轮次，暂停刷新仍保留新轮范围', { skip, timeout: 60_000 }, async () => {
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
  })
})
async function withVocabularyPage(resolve, run) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'vocabulary-recovery-fixture'); localStorage.setItem('xy-student-style-theme', theme) }, process.env.VOCABULARY_ORDER_THEME || 'garden')
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url()), route = url.pathname
    if (!route.startsWith('/api/')) return void request.continue()
    const data = route === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
      : route === '/api/student/vocabulary/scopes' ? [orderedScope]
      : route === '/api/student/vocabulary/progress' ? { units: [{ unitCode: 'Unit 1', unitTitle: '第一单元', score: null, practicedWords: 0, wordCount: 58 }], practicedWords: 0, wordCount: 58 }
      : route.includes('/api/student/vocabulary/progress/units/') ? { unit: { unitCode: 'Unit 1', unitTitle: '第一单元', practicedWords: 0, wordCount: 58, directions: [] }, items: [], total: 58 }
      : resolve(route, Object.fromEntries(url.searchParams), JSON.parse(request.postData() || '{}'), request.method())
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data }) })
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
