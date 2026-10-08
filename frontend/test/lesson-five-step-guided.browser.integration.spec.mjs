import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

const longText = '这是用于验证长对话可滚动浏览的内容。'.repeat(48)
const points = [
  { knowledgePointId: 1, name: '相似三角形', teaching: `讲解标记一：${longText}`, example: `例子一：${longText}`, questions: ['请说明两个三角形相似的判定条件。', '请说明对应边成比例的理由。'] },
  { knowledgePointId: 2, name: '勾股定理', teaching: `讲解标记二：${longText}`, example: `例子二：${longText}`, questions: ['请说明直角三角形三边关系。', '请说明如何验证这个关系。'] },
]

function progress({ currentStep = 2, revision = 1 } = {}) {
  return {
    lessonRef: 'lesson:1', lessonTitle: '三角形专题', attempt: 1, state: 'active', currentStep, revision, completedAt: null,
    steps: [
      { step: 1, title: '课前小测', status: 'completed' },
      { step: 2, title: '引导学习', status: currentStep === 2 ? 'in_progress' : 'completed' },
      { step: 3, title: '题型归纳', status: currentStep === 3 ? 'in_progress' : 'pending' },
      { step: 4, title: '课后小测', status: 'pending' },
      { step: 5, title: '反思复盘', status: 'pending' },
    ],
    preClassKnowledgePointRef: null, preClassConversationRef: null, preClassReason: 'first_learning', latestCompletedRoundRef: null,
  }
}

function response(request, status, data) {
  return request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, message: status === 200 ? '操作成功' : '模拟失败', data }) })
}

async function withFiveStepPage(options, verify) {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const state = { relationsCalls: 0, turns: [], currentProgress: options.progress ?? progress(), failRelations: options.failRelations ?? false, failNextTurn: options.failNextTurn ?? false }
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'five-step-browser-fixture'))
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    const path = url.pathname
    if (options.intercept?.(request, { url, path, state, response })) return
    if (!path.startsWith('/api/')) return void request.continue()
    if (path === '/api/auth/me') return void response(request, 200, { activeRole: 'student', availableRoles: ['student'] })
    if (path.endsWith('/five-step') && request.method() === 'GET') return void response(request, 200, state.currentProgress)
    if (path.endsWith('/five-step/guided/relations')) {
      state.relationsCalls++
      if (options.holdRelations && state.relationsCalls === 1) return
      if (state.failRelations) return void response(request, 503, {})
      return void response(request, 200, options.relations ?? { knowledgePoints: points, revision: state.currentProgress.revision, progress: options.guidedProgress ?? [{ knowledgePointId: 1, name: '相似三角形', passed: false, nextRelationIndex: 0 }, { knowledgePointId: 2, name: '勾股定理', passed: false, nextRelationIndex: 0 }], history: options.history ?? [] })
    }
    if (path.endsWith('/five-step/guided/turn')) {
      const body = JSON.parse(request.postData() || '{}')
      if (state.failNextTurn) { state.failNextTurn = false; return void response(request, 503, {}) }
      state.turns.push(body)
      state.currentProgress = progress({ revision: state.currentProgress.revision + 1 })
      const isHelp = body.message === '我还不懂，请给我一点提示。'
      const answerCount = state.turns.filter(turn => turn.message !== '我还不懂，请给我一点提示。').length
      const correct = !isHelp && answerCount > 0
      const guidedProgress = answerCount >= 2
        ? [{ knowledgePointId: 1, name: '相似三角形', passed: true, nextRelationIndex: 0 }, { knowledgePointId: 2, name: '勾股定理', passed: false, nextRelationIndex: 0 }]
        : [{ knowledgePointId: 1, name: '相似三角形', passed: false, nextRelationIndex: correct ? 1 : 0 }, { knowledgePointId: 2, name: '勾股定理', passed: false, nextRelationIndex: 0 }]
      return void response(request, 200, {
        correct,
        feedback: `${isHelp ? '提示反馈标记' : '回答反馈标记'}：${body.message}`,
        nextPrompt: correct ? '' : '请再说明一次对应关系。',
        revision: state.currentProgress.revision,
        progress: guidedProgress,
      })
    }
    if (path.endsWith('/five-step/steps/2/complete')) {
      state.currentProgress = progress({ currentStep: 3, revision: state.currentProgress.revision + 1 })
      return void response(request, 200, state.currentProgress)
    }
    if (path.endsWith('/five-step/question-type-summary')) return void response(request, 200, { types: [{ type: 'single_choice', count: 2, exampleStem: '题型例题', exampleAnalysis: '题型解析' }] })
    return void response(request, 200, {})
  })
  try {
    await page.goto(`${baseUrl}/student/learning-lessons/lesson:1/five-step`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await verify({ page, state })
  } finally {
    await browser.close()
  }
}

async function assertInViewport(page, selector) {
  await page.$eval(selector, element => element.scrollIntoView({ block: 'center' }))
  const visible = await page.$eval(selector, element => {
    const box = element.getBoundingClientRect()
    const center = document.elementFromPoint(box.left + Math.min(box.width / 2, 12), box.top + Math.min(box.height / 2, 12))
    return box.top >= 0 && box.bottom <= innerHeight && Boolean(center?.closest('.fs-coach-compose'))
  })
  assert.equal(visible, true, `${selector} should remain visible and operable after scrolling`)
}

test('引导学习在桌面和手机上保留长对话、讲解顺序与输入草稿', { skip, timeout: 45_000 }, async () => {
  await withFiveStepPage({ history: Array.from({ length: 5 }, (_, index) => ({ knowledgePointId: 1, relationIndex: 0, message: `历史回答 ${index} ${longText}`, feedback: `历史反馈 ${index} ${longText}`, nextPrompt: '', correct: false })) }, async ({ page, state }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewport(viewport)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.fs-coach-compose')
      assert.equal(await page.$eval('.fs-coach-thread', element => element.scrollHeight === element.clientHeight), true, '对话容器不应裁切自然高度内容')
      await assertInViewport(page, '.fs-coach-compose textarea')
      assert.match(await page.$eval('.fs-conversation', element => element.innerText), /历史回答 0/, '旧消息保留在可滚动的页面流中')
    }

    await page.locator('.fs-guided-prompt .fs-text-button').click()
    await page.waitForFunction(() => document.body.innerText.includes('讲解标记一'))
    assert.equal(await page.$$eval('.fs-guided-explanation', items => items.length), 1, '重复操作不得插入重复讲解')
    await page.$eval('#guided-answer', (element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })) }, '暂存草稿标记')
    await page.locator('.fs-quick-actions .fs-text-button').click()
    await page.waitForFunction(() => document.body.innerText.includes('提示反馈标记'))
    assert.equal(await page.$eval('#guided-answer', element => element.value), '暂存草稿标记', '提示不能吃掉草稿')
    await page.locator('.fs-input-row .fs-primary').click()
    await page.waitForFunction(() => document.body.innerText.includes('回答反馈标记'))
    assert.equal(await page.$eval('#guided-answer', element => element.value), '', '成功作答清空草稿')
    const transcript = await page.$eval('.fs-conversation', element => element.innerText)
    assert.equal((transcript.match(/讲解标记一/g) || []).length, 1)
    assert.ok(transcript.indexOf('讲解标记一') < transcript.indexOf('暂存草稿标记'), '讲解应留在后续回答之前')
    await page.$eval('#guided-answer', (element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })) }, '第二关系回答标记')
    await page.locator('.fs-input-row .fs-primary').click()
    await page.waitForFunction(() => document.querySelector('.fs-guided-head')?.textContent.includes('勾股定理'))
    const nextPointConversation = await page.$eval('.fs-conversation', element => element.innerText)
    assert.match(nextPointConversation, /请说明直角三角形三边关系/)
    assert.doesNotMatch(nextPointConversation, /讲解标记二/, '切换知识点不能错配为未查看的讲解')
    assert.equal(state.turns.length, 3)
  })
})

test('引导学习请求失败时保留输入草稿', { skip, timeout: 20_000 }, async () => {
  await withFiveStepPage({ failNextTurn: true }, async ({ page }) => {
    await page.waitForSelector('.fs-coach-compose')
    await page.$eval('#guided-answer', (element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })) }, '失败后保留的草稿')
    await page.click('.fs-input-row .fs-primary')
    await page.waitForFunction(() => document.body.innerText.includes('模拟失败'))
    assert.equal(await page.$eval('#guided-answer', element => element.value), '失败后保留的草稿')
  })
})

test('引导学习首题、讲解和提示都作为连续对话消息出现', { skip, timeout: 20_000 }, async () => {
  await withFiveStepPage({}, async ({ page }) => {
    await page.waitForSelector('.fs-coach-compose')
    assert.equal(await page.$$eval('.fs-current-task', items => items.length), 0, '首题不能再渲染成独立的任务卡')
    assert.match(await page.$eval('.fs-conversation', element => element.innerText), /请说明两个三角形相似的判定条件/)

    await page.click('.fs-conversation .fs-text-button')
    await page.waitForFunction(() => document.body.innerText.includes('讲解标记一'))
    assert.equal(await page.$$eval('.fs-current-task', items => items.length), 0, '查看讲解后也不能回退为任务卡')

    await page.click('.fs-quick-actions .fs-text-button')
    await page.waitForFunction(() => document.body.innerText.includes('提示反馈标记'))
    const messages = await page.$$eval('.fs-conversation .fs-message', items => items.map(item => item.innerText))
    assert.ok(messages.some(message => message.includes('我还不懂，请给我一点提示。')), '提示请求应作为学生消息保留在对话中')
    assert.ok(messages.some(message => message.includes('提示反馈标记')), '提示应作为 AI 后续消息保留在对话中')
  })
})

test('引导学习在加载、空结果、失败重试和全部完成时始终保留课程返回入口', { skip, timeout: 45_000 }, async () => {
  await withFiveStepPage({ holdRelations: true }, async ({ page }) => {
    await page.waitForSelector('.fs-guided-head .fs-thread-back')
    assert.match(await page.$eval('.fs-guided-head', element => element.innerText), /返回课程\s+三角形专题/)
  })

  await withFiveStepPage({ failRelations: true }, async ({ page, state }) => {
    await page.waitForSelector('.fs-retry')
    assert.match(await page.$eval('.five-step-page', element => element.innerText), /模拟失败/)
    state.failRelations = false
    await page.click('.fs-retry')
    await page.waitForSelector('.fs-coach-compose')
  })

  await withFiveStepPage({ guidedProgress: [{ knowledgePointId: 1, name: '相似三角形', passed: true, nextRelationIndex: 0 }, { knowledgePointId: 2, name: '勾股定理', passed: true, nextRelationIndex: 0 }] }, async ({ page }) => {
    await page.waitForSelector('.fs-history')
    await page.click('.fs-primary')
    await page.waitForFunction(() => document.body.innerText.includes('题型例题'))
  })
})

for (const switchDraft of [false, true]) test(switchDraft ? '课文读取期间改选新草稿，旧课时不得创建、发送或覆盖草稿' : '没有结构化知识点的课时自动进入带课文上下文的 AI 教练', { skip, timeout: 25_000 }, async () => {
  let releaseLesson
  const prompts = []
  const instructions = []
  await withFiveStepPage({
    relations: { knowledgePoints: [], revision: 1, progress: [], history: [] },
    intercept(request, { path, response, state }) {
      if (path === '/api/student/account') {
        response(request, 200, { enrollment: { gradeName: '初二' } })
        return true
      }
      if (path === '/api/student/available-ai-models') { response(request, 200, []); return true }
      if (path === '/api/student/learning-projects') { response(request, 200, []); return true }
      if (path === '/api/student/learning-materials') { response(request, 200, []); return true }
      if (path === '/api/student/chat-sessions' && request.method() === 'GET') {
        response(request, 200, state.chatSession ? [state.chatSession] : [])
        return true
      }
      if (path === '/api/student/learning-lessons/lesson%3A1') {
        releaseLesson = () => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', timestamp: '2026-09-20T00:00:00.000Z', data: {
          schemaVersion: 1, lesson: {
            lessonRef: 'lesson:1', courseRef: 'course:1', title: '自然特征与农业', content: '本课讨论自然条件怎样影响农业。',
            durationMinutes: 40, lessonSourceVersion: 'a'.repeat(64), progressVersion: 'b'.repeat(64), courseName: '地理', chapterTitle: '农业',
            completed: false, progress: { totalLessons: 1, completedLessons: 0, percent: 0 },
          },
        } }) })
        if (!switchDraft) void releaseLesson()
        return true
      }
      if (path === '/api/student/chat-sessions' && request.method() === 'POST') {
        instructions.push(JSON.parse(request.postData() || '{}').learningRequirements)
        state.chatSession = { id: 41, title: '学习：自然特征与农业', subject: '地理', grade: '初二', selectedModelId: null, selectedKbIds: '[]', totalMessages: 0, status: 1, updatedAt: '2026-09-20T00:00:00.000Z', selectedModel: null }
        response(request, 200, state.chatSession)
        return true
      }
      if (path === '/api/student/chat-sessions/41/messages') { response(request, 200, []); return true }
      if (path === '/api/student/chat-sessions/41/messages/stream') {
        prompts.push(JSON.parse(request.postData() || '{}').content)
        request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"我们先从自然条件怎样影响农业开始。"}\n\nevent: done\ndata: {}\n\n' })
        return true
      }
      return false
    },
  }, async ({ page }) => {
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher')
    if (switchDraft) {
      await page.waitForSelector('.ordinary-scope-button')
      await page.waitForNetworkIdle({ idleTime: 100, concurrency: 1 })
      assert.equal(typeof releaseLesson, 'function', 'fixture must hold the actual lesson read')
      await page.click('.ordinary-scope-button')
      await page.waitForFunction(() => !new URL(location.href).searchParams.has('lessonCoach'))
      await page.type('.chat-input', '新的 B 草稿')
      await releaseLesson()
      await page.waitForNetworkIdle({ idleTime: 200 })
      assert.equal(instructions.length, 0, 'late lesson must not create a conversation')
      assert.equal(prompts.length, 0, 'late lesson must not send its opening')
      assert.equal(await page.$eval('.chat-input', el => el.value), '新的 B 草稿')
      assert.equal(new URL(page.url()).searchParams.has('session'), false)
      assert.doesNotMatch(await page.$eval('.messages-area', el => el.innerText), /自然特征与农业/)
      return
    }
    await page.waitForFunction(() => document.body.innerText.includes('我们先从自然条件怎样影响农业开始。'))
    await page.waitForFunction(() => !new URL(location.href).searchParams.has('lessonCoach'))
    assert.equal(new URL(page.url()).searchParams.has('lessonCoach'), false, '完成五步学习入口识别后不保留内部跳转标记')
    for (const viewport of [{ width: 375, height: 812 }, { width: 812, height: 375 }]) {
      await page.setViewport(viewport)
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
      assert.equal(pageWidth <= viewport.width, true, `AI 教练在手机竖屏和横屏都不能出现页面横向溢出：${JSON.stringify({ viewport, pageWidth })}`)
      if (viewport.width > viewport.height) {
        assert.equal(await page.$eval('.mobile-history-toggle', element => getComputedStyle(element).display !== 'none'), true, '窄横屏必须保留可打开的会话历史入口')
      }
    }
    assert.equal(prompts.length, 1, '进入课时后应自动发起首轮对话')
    assert.match(prompts[0], /自然特征与农业/)
    assert.doesNotMatch(prompts[0], /本课讨论自然条件怎样影响农业/, '课文上下文不能伪装成学生发言')
    assert.equal(instructions.length, 1)
    assert.match(instructions[0], /本课讨论自然条件怎样影响农业/)
    assert.doesNotMatch(await page.$eval('.messages-area', element => element.innerText), /本课讨论自然条件怎样影响农业/, '课文上下文不能直接铺在对话界面')
  })
})
