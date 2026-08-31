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
  entryAssessment: { kind: 'previous_learning_review_available', previousLessonRef: 'lesson:20', prompt: '是否要进行昨日内容小测？' },
  knowledgePointCandidates: [
    { knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母' },
  ],
  primaryAction: { code: 'start_learning' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:21' },
}

test('opt-in browser integration exercises learning-round switch, recovery, and preview-only route at 1440 and 390', { skip: skipReason }, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  if (evidenceDir) mkdirSync(evidenceDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: chromeExecutablePath,
    headless: true,
    args: ['--no-sandbox'],
  })
  try {
    for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      let recoveryMode = false
      let previewOnly = false
      const previewRequests = []
      const apiRequests = []
      const expectedConsole = []
      const unexpectedConsole = []
      const page = await browser.newPage()
      await page.setViewport({ width, height })
      page.on('console', message => {
        if (!['error', 'warning'].includes(message.type())) return
        const entry = `${message.type()}: ${message.text()}`
        if (recoveryMode && message.type() === 'error' && message.text().includes('status of 409')) expectedConsole.push(entry)
        else unexpectedConsole.push(entry)
      })
      page.on('pageerror', error => unexpectedConsole.push(`pageerror: ${error.message}`))
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'learning-round-browser-test'))
      await page.setRequestInterception(true)
      page.on('request', request => void mockApi(request, {
        get recoveryMode() { return recoveryMode },
        get previewOnly() { return previewOnly },
        previewRequests,
        apiRequests,
      }))

      await page.goto(`${baseUrl}/student/ai-teacher?lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      try {
        await page.waitForSelector('#round-knowledge-point', { timeout: 15_000 })
      } catch (error) {
        t.diagnostic(`${name}: initial URL=${page.url()} requests=${apiRequests.join(',')} body=${(await page.evaluate(() => document.body.innerText)).slice(0, 1_000)}`)
        throw error
      }
      await page.select('#round-knowledge-point', 'knowledge-point:7')
      await page.waitForSelector('#round-knowledge-point', { timeout: 5_000 })
      await page.select('#round-knowledge-point', 'knowledge-point:8')
      await focusAndClick(page, '直接开始本课')
      await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })
      assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '确认切换')
      await focusAndClick(page, '取消')
      await page.waitForSelector('[role="dialog"]', { hidden: true, timeout: 5_000 })
      assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '直接开始本课')

      await focusAndClick(page, '直接开始本课')
      await page.waitForSelector('[role="dialog"]', { timeout: 5_000 })
      await focusAndClick(page, '确认切换')
      await page.waitForSelector('[role="dialog"]', { hidden: true, timeout: 5_000 })
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'AI 教练学习轮次')
      await focusAndClick(page, '暂停本轮')
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === '继续本轮'))
      await focusAndClick(page, '继续本轮')
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === '暂停本轮'))
      assert.equal(previewRequests.includes('knowledge-point:7') && previewRequests.includes('knowledge-point:8'), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)

      recoveryMode = true
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 })
      await waitForButton(page, '返回课时')
      assert.equal(await hasButton(page, '重试'), false, 'recovery action replaces retry')
      await maybeScreenshot(page, `${name}-recovery.png`)
      await focusAndClick(page, '返回课时')
      await page.waitForFunction(() => decodeURIComponent(location.pathname) === '/student/learning-lessons/lesson:21')

      recoveryMode = false
      previewOnly = true
      await page.goto(`${baseUrl}/student/ai-teacher?lessonRef=${encodeURIComponent('lesson:21')}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      await page.waitForFunction(() => document.body.innerText.includes('学习路线：讲解 → 微测 → 费曼讲解 → 间隔复测'))
      await maybeScreenshot(page, `${name}-preview-only.png`)
      assert.deepEqual(unexpectedConsole, [])
      t.diagnostic(`${name}: expected console=${expectedConsole.length}, previewRequests=${previewRequests.join(',')}`)
      await page.close()
    }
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
      assert.equal(await hasButton(page, '先回顾上一课'), true)
      assert.equal(await hasButton(page, '直接开始本课'), true)
      assert.equal(await page.evaluate(() => document.body.innerText.includes('是否要进行昨日内容小测？')), true)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)

      await focusAndClick(page, '先回顾上一课')
      await page.waitForFunction(() => new URL(location.href).searchParams.get('lessonRef') === 'lesson:20')
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('student-confirmed previous-lesson review starts the existing three-question workspace', { skip: skipReason }, async () => {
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
    await page.waitForFunction(() => document.body.innerText.includes('数学'))
    await focusAndClick(page, '先回顾上一课')
    try {
      await page.waitForFunction(() => decodeURIComponent(location.pathname) === '/student/answer-workspace/micro_assessment/learning-round:20', { timeout: 7_000 })
    } catch (error) {
      throw new Error(`${error.message}; calls=${calls.join(',')}; body=${(await page.evaluate(() => document.body.innerText)).slice(0, 800)}`)
    }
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
  else if (path === '/api/student/learning-lessons/lesson%3A21/learning-round' && request.method() === 'POST') {
    const body = JSON.parse(request.postData() || '{}')
    data = body.confirmSwitch
      ? { ...active, target, roundVersion: 3, correlationId: 'browser-switched' }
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
    data = { ...active, state: 'active', roundVersion: 5, primaryAction: { code: 'continue_explanation' } }
  } else if (path === '/api/student/subjects') data = []
  else if (path === '/api/health') return request.respond({ status: 200, contentType: 'application/json', body: '{}' })
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

const previousLessonTarget = {
  ...target,
  lessonRef: 'lesson:20',
  lessonTitle: '上一课',
  knowledgePointRef: 'knowledge-point:6',
  knowledgePointTitle: '上一课知识点',
}
const previousLessonPreview = {
  ...preview,
  target: previousLessonTarget,
  recommendedKnowledgePointRef: 'knowledge-point:6',
  knowledgePointCandidates: [{ knowledgePointRef: 'knowledge-point:6', title: '上一课知识点' }],
  entryAssessment: { kind: 'first_learning' },
  recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:20' },
}
const previousLessonRound = {
  roundRef: 'learning-round:20', target: previousLessonTarget, goalVersion: 'b'.repeat(64), roundVersion: 1,
  state: 'active', phase: 'explanation',
  microAssessment: {
    selectionRef: `learning-round-selection:${'b'.repeat(40)}`,
    questions: [1, 2, 3].map(ordinal => ({ ordinal, type: 'single_choice', stem: `复习题 ${ordinal}`, options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] })),
  },
  primaryAction: { code: 'continue_explanation' }, recoveryAction: { code: 'return_to_lesson', lessonRef: 'lesson:20' }, correlationId: 'entry-review',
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
  else if (path === '/api/student/learning-lessons/lesson%3A20/learning-round' && request.method() === 'GET') data = { view: 'learning_round', round: null }
  else if (path === '/api/student/learning-lessons/lesson%3A20/learning-round-preview') data = previousLessonPreview
  else if (path === '/api/student/learning-lessons/lesson%3A20/learning-round' && request.method() === 'POST') data = previousLessonRound
  else if (path === '/api/student/chat-sessions' && request.method() === 'POST') data = { id: 9, title: '复习对话' }
  else if (path === '/api/student/chat-sessions/9/messages' && request.method() === 'POST') {
    data = { contract: 'coach-action.v1', code: 'start_micro_assessment', roundRef: 'learning-round:20', expectedRoundVersion: 1, phase: 'explanation' }
  }
  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

async function mockAssessmentFeedbackApi(request) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = decodeURIComponent(url.pathname)
  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/learning-answer-workspaces/micro_assessment/learning-round:6' && request.method() === 'GET') {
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
  } else if (path === '/api/student/learning-answer-workspaces/micro_assessment/learning-round:6' && request.method() === 'POST') {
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
