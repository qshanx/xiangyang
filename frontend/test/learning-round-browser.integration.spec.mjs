import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const evidenceDir = process.env.TEST_BROWSER_EVIDENCE_DIR
const releaseSurfaceEnabled = process.env.VITE_AI_LEARNING_ROUND_SURFACE === 'true'
const skipReason = !baseUrl || !chromeExecutablePath || !releaseSurfaceEnabled
  ? 'requires VITE_AI_LEARNING_ROUND_SURFACE=true, TEST_BASE_URL, and CHROME_EXECUTABLE_PATH'
  : false

const target = {
  contract: 'goal-contract.v1', kind: 'knowledge_point', source: 'self_lesson', lessonRef: 'lesson:21', courseRef: 'course:3',
  lessonTitle: '分数的意义', knowledgePointRef: 'knowledge-point:8', knowledgePointTitle: '分子与分母',
  contentRefs: ['knowledge-base:4'], completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
}
const active = {
  roundRef: 'learning-round:6', target: { ...target, knowledgePointRef: 'knowledge-point:7', knowledgePointTitle: '分数表示的意义' },
  goalVersion: 'a'.repeat(64), roundVersion: 2, state: 'active', phase: 'explanation',
  primaryAction: { code: 'continue_explanation' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' }, correlationId: 'browser-integration',
}
const preview = {
  view: 'learning_round_preview', target, goalVersion: 'a'.repeat(64), recommendedKnowledgePointRef: 'knowledge-point:8',
  entryAssessment: { kind: 'previous_learning_review_available', previousLessonRef: 'lesson:20', previousKnowledgePointRef: 'knowledge-point:6', prompt: '是否要进行昨日内容小测？' },
  knowledgePointCandidates: [
    { knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母' },
  ],
  primaryAction: { code: 'start_learning' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' },
}

test('opt-in browser integration keeps the learning-scope selector and switch confirmation usable at 1440 and 390', { skip: skipReason }, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  if (evidenceDir) mkdirSync(evidenceDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: chromeExecutablePath,
    headless: true,
    args: ['--no-sandbox'],
  })
  try {
    for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      const previewRequests = []
      const apiRequests = []
      const unexpectedConsole = []
      const page = await browser.newPage()
      await page.setViewport({ width, height })
      page.on('console', message => {
        if (!['error', 'warning'].includes(message.type())) return
        const entry = `${message.type()}: ${message.text()}`
        unexpectedConsole.push(entry)
      })
      page.on('pageerror', error => unexpectedConsole.push(`pageerror: ${error.message}`))
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-browser-test'))
      await page.setRequestInterception(true)
      page.on('request', request => void mockApi(request, {
        recoveryMode: false,
        previewOnly: false,
        previewRequests,
        apiRequests,
      }))

      await page.goto(`${baseUrl}/student/ai-teacher?lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      try {
        await page.waitForSelector('.knowledge-point-cards .scope-card', { timeout: 15_000 })
      } catch (error) {
        t.diagnostic(`${name}: initial URL=${page.url()} requests=${apiRequests.join(',')} body=${(await page.evaluate(() => document.body.innerText)).slice(0, 1_000)}`)
        throw error
      }
      await page.evaluate(() => {
        const card = document.querySelectorAll('.knowledge-point-cards .scope-card')[0]
        if (card instanceof HTMLButtonElement) card.click()
      })
      await page.waitForFunction(() => document.querySelector('.knowledge-point-cards .scope-card.active')?.textContent?.includes('分数表示的意义'))
      await page.evaluate(() => {
        const card = document.querySelectorAll('.knowledge-point-cards .scope-card')[1]
        if (card instanceof HTMLButtonElement) card.click()
      })
      await page.waitForFunction(() => document.querySelector('.knowledge-point-cards .scope-card.active')?.textContent?.includes('分子与分母'))
      await focusAndClick(page, '跳过，开始本节学习')
      await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })
      assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '确认切换')
      await focusAndClick(page, '取消')
      await page.waitForSelector('[role="dialog"]', { hidden: true, timeout: 5_000 })
      assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '跳过，开始本节学习')
      assert.equal(previewRequests.includes('knowledge-point:7') && previewRequests.includes('knowledge-point:8'), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)
      await maybeScreenshot(page, `${name}-scope-selector.png`)
      assert.deepEqual(unexpectedConsole, [])
      t.diagnostic(`${name}: previewRequests=${previewRequests.join(',')}`)
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('AI 教练在未选课时先以课程、课时卡片收集学习范围', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const errors = []
    await page.setViewport({ width: 1440, height: 1000 })
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-scope-picker-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, {
      recoveryMode: false,
      previewOnly: true,
      previewRequests: [],
      apiRequests: [],
    }))

    await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.scope-picker .scope-card', { timeout: 10_000 })
    assert.equal(await page.evaluate(() => document.body.innerText.includes('1. 选择课程')), true)
    assert.equal(await page.evaluate(() => document.body.innerText.includes('八年级上册数学')), true)

    await page.evaluate(() => {
      const card = document.querySelector('.scope-picker .scope-card')
      if (card instanceof HTMLButtonElement) card.click()
    })
    await page.waitForSelector('.scope-picker .lesson-card', { timeout: 10_000 })
    assert.equal(await page.evaluate(() => document.body.innerText.includes('2. 选择课时')), true)
    assert.equal(await page.evaluate(() => document.body.innerText.includes('分数的意义')), true)

    await page.evaluate(() => {
      const card = document.querySelector('.scope-picker .lesson-card')
      if (card instanceof HTMLButtonElement) card.click()
    })
    await page.waitForSelector('.knowledge-point-cards .scope-card', { timeout: 10_000 })
    assert.equal(new URL(page.url()).searchParams.get('lessonRef'), 'lesson:21')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('AI 教练恢复旧轮次后仍允许学生重新选择课程和知识点', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const apiRequests = []
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-reselect-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, {
      recoveryMode: false,
      previewOnly: false,
      previewRequests: [],
      apiRequests,
    }))

    await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForFunction(() => document.body.innerText.includes('分数的意义 · 分数表示的意义'))
    await focusAndClick(page, '选择其他知识点')
    await page.waitForSelector('.scope-picker .scope-card', { timeout: 10_000 })

    assert.equal(await page.evaluate(() => document.body.innerText.includes('1. 选择课程')), true)
    assert.equal(await page.evaluate(() => document.body.innerText.includes('八年级上册数学')), true)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.learning-round-panel').length), 0)
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.messages-area')).display), 'none')
    assert.equal(apiRequests.some(entry => entry === 'GET /api/student/learning-courses'), true)

    await page.evaluate(() => {
      const card = document.querySelector('.scope-picker .scope-card')
      if (card instanceof HTMLButtonElement) card.click()
    })
    await page.waitForSelector('.scope-picker .lesson-card', { timeout: 10_000 })
    await page.evaluate(() => {
      const card = document.querySelector('.scope-picker .lesson-card')
      if (card instanceof HTMLButtonElement) card.click()
    })
    await page.waitForSelector('.knowledge-point-cards .scope-card', { timeout: 10_000 })
    assert.equal(await page.evaluate(() => document.body.innerText.includes('3. 选择知识点')), true)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.learning-round-panel').length), 0)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.coach-context-entry .knowledge-point-cards').length), 1)
    assert.equal(await page.evaluate(() => {
      const picker = document.querySelector('.coach-context-entry')?.getBoundingClientRect()
      const cards = document.querySelector('.coach-context-entry .knowledge-point-cards')?.getBoundingClientRect()
      return Boolean(picker && cards && cards.left >= picker.left && cards.right <= picker.right)
    }), true)
  } finally {
    await browser.close()
  }
})

test('学生确认知识点后自动绑定教材，并把知识点传入苏格拉底对话', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const calls = []
    const chatBodies = []
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-binding-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockKnowledgePointBindingApi(request, calls, chatBodies))

    await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.scope-picker .scope-card', { timeout: 10_000 })
    await page.waitForFunction(() => document.body.innerText.includes('旧会话中的教材习题原文'))
    await page.evaluate(() => (document.querySelector('.scope-picker .scope-card'))?.click())
    await page.waitForSelector('.scope-picker .lesson-card', { timeout: 10_000 })
    await page.evaluate(() => (document.querySelector('.scope-picker .lesson-card'))?.click())
    await page.waitForSelector('.coach-context-entry .knowledge-point-cards .scope-card', { timeout: 10_000 })
    await focusAndClick(page, '跳过，开始本节学习')

    await page.waitForFunction(() => document.querySelector('.kb-tag-name')?.textContent?.includes('八年级上册数学鲁教版'))
    await waitForCondition(() => calls.includes('POST /api/student/chat-sessions'))
    assert.equal(await page.evaluate(() => document.body.innerText.includes('未引用知识库')), false)
    assert.equal(await page.evaluate(() => document.body.innerText.includes('旧会话中的教材习题原文')), false)
    assert.equal(calls.includes('POST /api/student/chat-sessions'), true)

    await page.type('textarea[aria-label="输入问题"]', '我觉得因式分解是把多项式写成乘积。')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('先说说你准备先找哪一个公因式？'))

    assert.equal(chatBodies.length, 1)
    assert.deepEqual(chatBodies[0].kbIds, [4])
    assert.equal(chatBodies[0].learningMode, 'socratic_guidance')
    assert.equal(chatBodies[0].learningTarget, '分子与分母')
  } finally {
    await browser.close()
  }
})

test('entry assessment presents the server-issued previous-lesson choice at 1440 and 390', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      const page = await browser.newPage()
      const errors = []
      await page.setViewport({ width, height })
      page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-entry-assessment-test'))
      await page.setRequestInterception(true)
      page.on('request', request => void mockApi(request, {
        recoveryMode: false,
        previewOnly: false,
        previewRequests: [],
        apiRequests: [],
      }))

      await page.goto(`${baseUrl}/student/ai-teacher?lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      await page.waitForSelector('.round-entry-assessment', { timeout: 10_000 })
      assert.equal(await hasButton(page, '进行昨日内容小测'), true)
      assert.equal(await hasButton(page, '跳过，开始本节学习'), true)
      assert.equal(await page.evaluate(() => document.body.innerText.includes('是否要进行昨日内容小测？')), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)

      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('student-confirmed previous-lesson review opens the public saved answer card', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const calls = []
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-entry-review-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockEntryReviewApi(request, calls))

    await page.goto(`${baseUrl}/student/ai-teacher?lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.round-entry-assessment', { timeout: 10_000 })
    assert.equal(await page.evaluate(() => document.querySelectorAll('.learning-round-panel').length), 0)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.coach-context-entry .knowledge-point-cards').length), 1)
    await page.waitForFunction(() => document.body.innerText.includes('数学'))
    await focusAndClick(page, '进行昨日内容小测')
    try {
      await page.waitForSelector('.assessment-answer-card .question-card', { timeout: 7_000 })
    } catch (error) {
      throw new Error(`${error.message}; calls=${calls.join(',')}; body=${(await page.evaluate(() => document.body.innerText)).slice(0, 800)}`)
    }
    assert.equal(await page.evaluate(() => document.querySelectorAll('.message-row.assistant .assessment-answer-card').length), 1)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.coach-assessment-surface .assessment-answer-card').length), 0)
    assert.equal(await page.evaluate(() => document.querySelectorAll('.assessment-answer-card .question-card .option').length), 6)
    await page.evaluate(() => {
      const option = document.querySelector('.assessment-answer-card .question-card .option')
      if (option instanceof HTMLButtonElement) option.click()
    })
    await page.waitForSelector('.assessment-answer-card .question-card .option.selected')
  } finally {
    await browser.close()
  }
})

test('micro-assessment submission presents the server-issued score and remediation at 1440 and 390', { skip: skipReason }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      const page = await browser.newPage()
      const errors = []
      await page.setViewport({ width, height })
      page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-feedback-test'))
      await page.setRequestInterception(true)
      page.on('request', request => void mockAssessmentFeedbackApi(request))

      await page.goto(`${baseUrl}/student/answer-workspace/micro_assessment/${encodeURIComponent('learning-round:6')}?returnTo=ai-coach&lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      await page.waitForSelector('.question-list .q-option', { timeout: 10_000 })
      await page.evaluate(() => {
        const options = [...document.querySelectorAll('.question-list .q-option')]
        options.filter((_, index) => index % 2 === 0).forEach(option => (option instanceof HTMLElement ? option.click() : undefined))
      })
      await focusAndClick(page, '提交答案')
      await page.waitForFunction(() => document.body.innerText.includes('小测已批改'))
      assert.equal(await page.evaluate(() => document.body.innerText.includes('答对 1 / 3 题，得分 33 分。')), true)
      assert.equal(await page.evaluate(() => document.body.innerText.includes('下一步：先订正错题，再完成针对性变式练习。')), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

async function mockApi(request, state) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  state.apiRequests.push(`${request.method()} ${path}`)
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/learning-courses') {
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(learningCourseEnvelope({
        schemaVersion: 1,
        asOf: '2026-09-03T00:00:00.000Z',
        browseVersion: 'b'.repeat(64),
        items: [{
          courseRef: 'course:3', safeTitle: '八年级上册数学', subjectRef: 'subject:1', safeSubjectName: '数学',
          gradeRef: 'grade:8', safeGradeName: '八年级', completedLessons: 0, totalLessons: 1,
          progressPercent: 0, lastCompletedAt: null, nextLessonRef: 'lesson:21', nextLessonTitle: '分数的意义',
        }],
        nextCursor: null,
      })),
    })
  } else if (path === '/api/student/learning-courses/course%3A3') {
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(learningCourseEnvelope({
        schemaVersion: 1,
        course: {
          courseRef: 'course:3', name: '八年级上册数学', subject: '数学', grade: '八年级',
          totalLessons: 1, completedLessons: 0, progress: 0,
          units: [{
            unitRef: 'chapter:1', title: '第一章 分数', type: 'chapter', durationMinutes: 45, isFree: true,
            lessons: [{ lessonRef: 'lesson:21', title: '分数的意义', type: 'lesson', durationMinutes: 45, isFree: true, completed: false, hasContent: true }],
          }],
        },
      })),
    })
  }
  else if (path === '/api/student/learning-rounds/current') data = { view: 'learning_round', round: state.previewOnly ? null : active }
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round' && request.method() === 'POST') {
    const body = JSON.parse(request.postData() || '{}')
    data = body.confirmSwitch
      ? { ...active, target, roundVersion: 3, primaryAction: { code: 'pause_learning' }, correlationId: 'browser-switched' }
      : { view: 'learning_round_switch_confirmation', activeRound: active, action: { code: 'confirm_switch', activeRoundRef: 'learning-round:6', expectedRoundVersion: 2 } }
  } else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round') {
    if (state.recoveryMode) {
      return request.respond({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ code: 409, errorCode: 'invalid_state', data: null, details: { recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' } } }),
      })
    }
    data = { view: 'learning_round', round: state.previewOnly ? null : active }
  } else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round-preview') {
    const id = url.searchParams.get('knowledgePointRef')
    state.previewRequests.push(id || 'default')
    const selected = id === 'knowledge-point:7'
      ? { knowledgePointRef: 'knowledge-point:7', knowledgePointTitle: '分数表示的意义' }
      : { knowledgePointRef: 'knowledge-point:8', knowledgePointTitle: '分子与分母' }
    data = { ...preview, target: { ...target, ...selected }, recommendedKnowledgePointRef: selected.knowledgePointRef }
  } else if (path === '/api/student/learning-rounds/6/pause') {
    data = { ...active, state: 'paused', roundVersion: 4, primaryAction: { code: 'resume_learning' } }
  } else if (path === '/api/student/learning-rounds/6/resume') {
    data = { ...active, state: 'active', roundVersion: 5, primaryAction: { code: 'pause_learning' } }
  } else if (path === '/api/student/subjects') data = [{ isActive: true, name: '数学' }]
  else if (path === '/api/health') return request.respond({ status: 200, contentType: 'application/json', body: '{}' })
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

async function mockKnowledgePointBindingApi(request, calls, chatBodies) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  calls.push(`${request.method()} ${path}`)
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/subjects') data = [{ isActive: true, name: '数学' }]
  else if (path === '/api/student/learning-rounds/current') data = { view: 'learning_round', round: null }
  else if (path === '/api/student/learning-courses') {
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(learningCourseEnvelope({
        schemaVersion: 1, asOf: '2026-09-03T00:00:00.000Z', browseVersion: 'b'.repeat(64),
        items: [{
          courseRef: 'course:3', safeTitle: '八年级上册数学', subjectRef: 'subject:1', safeSubjectName: '数学',
          gradeRef: 'grade:8', safeGradeName: '八年级', completedLessons: 0, totalLessons: 1,
          progressPercent: 0, lastCompletedAt: null, nextLessonRef: 'lesson:21', nextLessonTitle: '分数的意义',
        }], nextCursor: null,
      })),
    })
  } else if (path === '/api/student/learning-courses/course%3A3') {
    return request.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(learningCourseEnvelope({
        schemaVersion: 1,
        course: {
          courseRef: 'course:3', name: '八年级上册数学', subject: '数学', grade: '八年级',
          totalLessons: 1, completedLessons: 0, progress: 0,
          units: [{
            unitRef: 'chapter:1', title: '第一章 分数', type: 'chapter', durationMinutes: 45, isFree: true,
            lessons: [{ lessonRef: 'lesson:21', title: '分数的意义', type: 'lesson', durationMinutes: 45, isFree: true, completed: false, hasContent: true }],
          }],
        },
      })),
    })
  } else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round' && request.method() === 'GET') data = { view: 'learning_round', round: null }
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round-preview') data = preview
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round' && request.method() === 'POST') data = { ...active, target }
  else if (path === '/api/student/knowledge-bases') {
    data = [{ id: 4, name: '【教材】八年级上册数学鲁教版（五·四学制）', subjectName: '数学', gradeName: '八年级', textbookName: '鲁教版', studentUsable: true }]
  } else if (path === '/api/student/chat-sessions' && request.method() === 'GET') {
    data = [{ id: 70, title: '旧对话', subject: '数学', grade: '八年级', selectedKbIds: '[4]', totalMessages: 2 }]
  } else if (path === '/api/student/chat-sessions/70/messages') {
    data = [
      { id: 1, role: 'user', content: '给我出题', createdAt: '2026-09-03T00:00:00.000Z' },
      { id: 2, role: 'assistant', content: '旧会话中的教材习题原文', createdAt: '2026-09-03T00:00:01.000Z' },
    ]
  } else if (path === '/api/student/chat-sessions' && request.method() === 'POST') {
    const body = JSON.parse(request.postData() || '{}')
    assert.deepEqual(body.kbIds, [4])
    data = { id: 71, title: '关于数学的对话', subject: '数学', grade: '八年级', selectedKbIds: '[4]', totalMessages: 0 }
  } else if (path === '/api/student/chat-sessions/71/messages/stream') {
    chatBodies.push(JSON.parse(request.postData() || '{}'))
    return request.respond({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"t":"先说说你准备先找哪一个公因式？"}\n\nevent: done\ndata: {"sources":[]}\n\n',
    })
  } else if (path === '/api/health') return request.respond({ status: 200, contentType: 'application/json', body: '{}' })
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

const previousLessonAssessment = {
  assessmentRef: 'learning-assessment:20', kind: 'pre_class', state: 'in_progress', lessonRef: 'lesson:20', knowledgePointRef: 'knowledge-point:6',
  questions: [1, 2, 3].map(ordinal => ({ questionRef: `question:${ordinal}`, type: 'single_choice', stem: `昨日小测题 ${ordinal}`, sourceLabel: '课程题库', options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] })),
  answers: [],
}

async function mockEntryReviewApi(request, calls) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  calls.push(`${request.method()} ${path}`)
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/subjects') data = [{ isActive: true, name: '数学' }]
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round') data = { view: 'learning_round', round: null }
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round-preview') data = preview
  else if (path === '/api/student/learning-assessments/pre-class' && request.method() === 'POST') data = previousLessonAssessment
  else if (path === '/api/student/learning-assessments/learning-assessment%3A20') data = previousLessonAssessment
  else if (path === '/api/student/learning-assessments/learning-assessment%3A20/answers') data = previousLessonAssessment
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

async function mockAssessmentFeedbackApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = decodeURIComponent(url.pathname)
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/learning-answer-workspaces/micro-assessment/learning-round:6' && request.method() === 'GET') {
    data = {
      schemaVersion: 1,
      locator: { workspaceKind: 'micro_assessment', ownerRef: 'learning-round:6' },
      workspaceKind: 'micro_assessment', workspaceState: 'answering',
      ownerVersion: { kind: 'learning_round', roundStateVersion: 2 }, title: '昨日内容小测', progress: { current: 1, total: 3 },
      questions: [1, 2, 3].map(ordinal => ({
        ordinal, inputKind: 'single_choice', prompt: `测试题 ${ordinal}`,
        options: [{ optionRef: `answer-option:${String.fromCharCode(96 + ordinal).repeat(40)}`, label: 'A', content: '选项 A' }, { optionRef: `answer-option:${String.fromCharCode(99 + ordinal).repeat(40)}`, label: 'B', content: '选项 B' }], required: true,
      })),
      primaryAction: { type: 'submit_micro_assessment' }, secondaryAction: { type: 'return_to_learn' },
    }
  } else if (path === '/api/student/learning-answer-workspaces/micro-assessment/learning-round:6' && request.method() === 'POST') {
    data = { accepted: true, assessmentFeedback: { total: 3, correct: 1, score: 33, nextAction: 'correction' } }
  } else if (path === '/api/student/subjects') data = []
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

async function waitForButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value), {}, label)
}

async function hasButton(page, label) {
  return page.evaluate(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value), label)
}

async function waitForCondition(check, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs
  while (!check()) {
    if (Date.now() >= deadline) throw new Error('timed out waiting for browser request')
    await new Promise(resolve => setTimeout(resolve, 20))
  }
}

async function focusAndClick(page, label) {
  await waitForButton(page, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value)
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.focus()
    button.click()
  }, label)
}

async function maybeScreenshot(page, name) {
  if (evidenceDir) await page.screenshot({ path: join(evidenceDir, name), fullPage: true })
}

function learningCourseEnvelope(data) {
  return { code: 200, message: 'ok', data, timestamp: '2026-09-03T00:00:00.000Z' }
}
