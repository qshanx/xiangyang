import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath
  ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH'
  : false

const account = {
  username: 'student1', name: '小明', maskedPhone: '138****8000', createdAt: '2026-08-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43),
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}

const session = {
  id: 31,
  title: '关于数学的对话',
  updatedAt: '2026-09-02T10:00:00.000Z',
  selectedKbIds: '[11]',
  selectedModel: { id: 1 },
  totalMessages: 1,
}

const knowledgeBase = {
  id: 11,
  name: '【教材】八年级上册数学鲁教版（五四学制）',
  subjectName: '数学',
  gradeName: '八年级',
  textbookName: '鲁教版八年级上册',
  studentUsable: true,
  documentStats: { pass: 1, warn: 0, fail: 0 },
}

test('model selection survives a delayed pre-switch session refresh and reload', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  let pendingRefresh
  let holdRefresh = false
  let savedModelId = 1
  const otherSession = { ...session, id: 32, title: '另一段对话', selectedModel: { id: 1 } }
  const respond = (request, data) => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'model-race-test'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path === '/api/student/available-ai-models') return void respond(request, [{ id: 1, displayName: 'DeepSeek' }, { id: 2, displayName: 'GPT' }])
      if (path === '/api/student/chat-sessions' && request.method() === 'GET') {
        if (holdRefresh) { pendingRefresh = request; return }
        return void respond(request, [{ ...session, selectedModel: { id: savedModelId } }, otherSession])
      }
      if (path === '/api/student/chat-sessions/31/model') {
        savedModelId = JSON.parse(request.postData()).modelId
        return void respond(request, { id: 31, selectedModelId: savedModelId })
      }
      if (path === '/api/student/chat-sessions/31/messages/stream') {
        holdRefresh = true
        return void request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"模型切换回归回答"}\n\nevent: done\ndata: {}\n\n' })
      }
      void mockApi(request, [])
    })
    await openCoach(page)
    await page.type('.chat-input', '检查模型选择')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('模型切换回归回答'))
    // The refresh request was started by the completed reply, before model switching.
    for (let i = 0; !pendingRefresh && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 10))
    assert.ok(pendingRefresh, '回复结束后应刷新会话列表')
    await page.click('button.model-selector')
    await page.click('button.model-item:nth-child(2)')
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent === 'GPT')
    assert.equal(savedModelId, 2)
    holdRefresh = false
    const received = page.waitForResponse(response => response.url().includes('/api/student/chat-sessions') && response.request() === pendingRefresh)
    await respond(pendingRefresh, [{ ...session, selectedModel: { id: 1 } }])
    await received
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await page.$eval('.model-name', el => el.textContent), 'GPT', '旧会话响应不得把 GPT 覆盖回 DeepSeek')
    await page.waitForFunction(() => {
      const button = document.querySelector('button.conv-select[aria-label="另一段对话"]')
      const rect = button.getBoundingClientRect()
      return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    })
    await page.click('button.conv-select[aria-label="另一段对话"]')
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent === 'DeepSeek')
    await page.click('button.conv-select[aria-label="关于数学的对话"]')
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent === 'GPT')
    await page.reload({ waitUntil: 'networkidle2' })
    await page.waitForFunction(() => document.querySelector('.model-name')?.textContent === 'GPT')
  } finally { await browser.close() }
})

test('AI coach protects all five high-risk interaction paths', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  const browser = await puppeteer.launch({
    executablePath: chromeExecutablePath,
    headless: true,
    args: ['--no-sandbox'],
  })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'ai-teacher-interaction-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests))

    await openCoach(page)

    await page.waitForSelector('.conversation-help .prompts button')
    await page.click('.conversation-help .prompts button')
    assert.ok(await page.$eval('.chat-input', el => el.value.length > 0))
    assert.equal(await page.$$eval('.conversation-help .prompts button', buttons => buttons.every(button => button.disabled)), true)
    await page.$eval('.chat-input', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.waitForFunction(() => !document.querySelector('.conversation-help .prompts button')?.disabled)

    const readableDialogue = await page.$eval('.message-row.assistant', row => {
      const bubble = row.querySelector('.msg-bubble')
      const text = row.querySelector('.msg-text')
      const bubbleStyle = getComputedStyle(bubble)
      const textStyle = getComputedStyle(text)
      return {
        fontSize: Number.parseFloat(textStyle.fontSize),
        lineHeight: Number.parseFloat(textStyle.lineHeight),
        paddingTop: Number.parseFloat(bubbleStyle.paddingTop),
        headingFontSize: Number.parseFloat(getComputedStyle(text.querySelector('h2')).fontSize),
        emphasisWeight: Number.parseFloat(getComputedStyle(text.querySelector('strong')).fontWeight),
        paragraphSpacing: Number.parseFloat(getComputedStyle(text.querySelector('p')).marginBottom),
      }
    })
    assert.ok(readableDialogue.fontSize >= 17, `assistant text is ${readableDialogue.fontSize}px`)
    assert.ok(readableDialogue.lineHeight / readableDialogue.fontSize >= 1.7, `assistant leading is ${readableDialogue.lineHeight}px`)
    assert.ok(readableDialogue.paddingTop >= 18, `assistant bubble padding is ${readableDialogue.paddingTop}px`)
    assert.ok(readableDialogue.headingFontSize >= 20, `assistant heading is ${readableDialogue.headingFontSize}px`)
    assert.ok(readableDialogue.emphasisWeight >= 700, `assistant emphasis uses weight ${readableDialogue.emphasisWeight}`)
    assert.ok(readableDialogue.paragraphSpacing >= 14, `assistant paragraph gap is ${readableDialogue.paragraphSpacing}px`)

    const desktopComposer = await page.$eval('.composer-shell', shell => {
      const toolbar = shell.querySelector('.composer-toolbar')
      const rect = shell.getBoundingClientRect()
      const style = getComputedStyle(shell)
      return {
        hasKnowledgeControl: Boolean(toolbar?.querySelector('.selected-kb-bar')),
        hasModelControl: Boolean(toolbar?.querySelector('.model-selector-row')),
        hasInput: Boolean(shell.querySelector('.input-row')),
        borderRadius: Number.parseFloat(style.borderRadius),
        width: rect.width,
      }
    })
    assert.deepEqual(desktopComposer.hasKnowledgeControl, true)
    assert.deepEqual(desktopComposer.hasModelControl, true)
    assert.deepEqual(desktopComposer.hasInput, true)
    assert.equal(desktopComposer.borderRadius >= 14, true)
    assert.equal(desktopComposer.width <= 920, true)
    const composerGuidance = await page.$eval('.composer-shell', shell => {
      const upload = shell.querySelector('.upload-btn')
      const send = shell.querySelector('.send-btn')
      const hint = shell.querySelector('.chat-input-hint')
      return {
        uploadCopy: upload?.textContent?.trim(),
        uploadLabel: upload?.getAttribute('aria-label'),
        uploadWidth: upload?.getBoundingClientRect().width,
        shortcut: hint?.textContent?.trim(),
        sendDisabled: send?.hasAttribute('disabled'),
        sendOpacity: getComputedStyle(send).opacity,
      }
    })
    assert.equal(composerGuidance.uploadCopy, '上传题目')
    assert.equal(composerGuidance.uploadLabel, '上传题目或图片')
    assert.ok(composerGuidance.uploadWidth >= 90)
    assert.equal(composerGuidance.shortcut, '回车发送 · Shift+回车换行')
    assert.equal(composerGuidance.sendDisabled, true)
    assert.equal(composerGuidance.sendOpacity, '1')
    const sidebarEmptyState = await page.$eval('.conversation-sidebar', sidebar => {
      const list = sidebar.querySelector('.conversation-list')
      const newChat = sidebar.querySelector('.sidebar-footer-new-chat')
      const sidebarRect = sidebar.getBoundingClientRect()
      const listRect = list.getBoundingClientRect()
      const newChatRect = newChat.getBoundingClientRect()
      return {
        listIsEmpty: list.classList.contains('is-empty'),
        newChatText: newChat.textContent.trim(),
        newChatBelowList: newChatRect.top >= listRect.bottom,
        newChatWithinSidebar: newChatRect.left >= sidebarRect.left && newChatRect.right <= sidebarRect.right,
      }
    })
    assert.equal(sidebarEmptyState.listIsEmpty, false)
    assert.equal(sidebarEmptyState.newChatText, '+ 新建对话')
    assert.equal(sidebarEmptyState.newChatBelowList, true)
    assert.equal(sidebarEmptyState.newChatWithinSidebar, true)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/ai-coach-composer-desktop.png` })

    await clickButton(page, '+ 新建对话')
    await page.waitForFunction(() => document.body.innerText.includes('新对话草稿'))
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions'), 0, 'starting a draft does not create a server session')

    const draftTextarea = await page.waitForSelector('textarea.chat-input')
    await draftTextarea.type('首次提问')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('模拟回答'))
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions'), 1, 'rapid submit creates exactly one server session')

    requests.length = 0
    await openCoach(page)
    await page.waitForSelector('button.kb-remove')
    await page.click('button.kb-remove')
    await page.waitForSelector('.kb-selector-dropdown')
    assert.equal(countSessionMutations(requests), 0, 'removing a knowledge base only stages the change')
    await clickButton(page, '确认选择（0）')
    await page.waitForFunction(() => document.body.innerText.includes('切换后将创建新对话'))
    await clickButton(page, '取消')
    await page.waitForSelector('.el-message-box', { hidden: true })
    assert.equal(countSessionMutations(requests), 0, 'cancelling the warning keeps the current conversation unchanged')

    const textarea = await page.waitForSelector('textarea.chat-input')
    await textarea.type('这是一道数学题')
    await page.select('.subject-select', '英语')
    await page.waitForFunction(() => document.body.innerText.includes('切换学科会丢弃当前未发送的内容'))
    await clickButton(page, '取消')
    await page.waitForSelector('.el-message-box', { hidden: true })
    assert.equal(await page.$eval('.subject-select', element => element.value), '数学')
    assert.equal(await page.$eval('textarea.chat-input', element => element.value), '这是一道数学题')

    await page.$eval('textarea.chat-input', element => {
      element.value = ''
      element.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const messageRequestCountBefore = countMessageRequests(requests)
    await textarea.type('第一行')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Enter')
    await page.keyboard.up('Shift')
    await textarea.type('第二行')
    assert.equal(await page.$eval('textarea.chat-input', element => element.value), '第一行\n第二行')
    assert.equal(countMessageRequests(requests), messageRequestCountBefore, 'Shift+Enter never submits the draft')

    const modelButton = await page.waitForSelector('button.model-selector')
    await modelButton.focus()
    await page.keyboard.press('ArrowDown')
    await page.waitForSelector('[role="listbox"]')
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('model-item')), true)
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="listbox"]', { hidden: true })
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('model-selector')), true)

    await modelButton.click()
    const alternativeModel = await page.waitForSelector('button.model-item:nth-child(2)')
    await alternativeModel.click()
    await page.waitForFunction(() => {
      const selector = document.querySelector('button.model-selector')
      return selector?.hasAttribute('disabled') && selector.textContent?.includes('切换中')
    })
    await page.waitForFunction(() => document.body.innerText.includes('已切换为通义千问'))
    assert.equal(countRequests(requests, 'PUT', '/api/student/chat-sessions/31/model'), 1, 'model switch sends one guarded request')

    await page.setViewport({ width: 390, height: 844 })
    await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    await page.waitForSelector('.input-area', { timeout: 15_000 })
    const mobileComposer = await page.$eval('.composer-shell', shell => {
      const rect = shell.getBoundingClientRect()
      return { left: rect.left, right: rect.right, viewportWidth: window.innerWidth, bodyWidth: document.body.scrollWidth }
    })
    assert.equal(mobileComposer.left >= 0, true)
    assert.equal(mobileComposer.right <= mobileComposer.viewportWidth, true)
    assert.equal(mobileComposer.bodyWidth <= mobileComposer.viewportWidth, true)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/ai-coach-composer-mobile.png` })

    await page.click('.mobile-history-toggle')
    await page.waitForFunction(() => document.querySelector('.chat-main').inert)
    for (let index = 0; index < 12; index++) {
      await page.keyboard.press('Tab')
      assert.ok(await page.evaluate(() => !!document.activeElement.closest('.conversation-sidebar')))
    }
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('.chat-main').inert)
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('mobile-history-toggle')), true)
    assert.equal(await page.$eval('.coach-return', e => e.getAttribute('href')), '/student/learn')

    await page.click('.mobile-new-chat-btn')
    await page.waitForSelector('.coach-material-search')
    await page.type('.coach-material-search', '不存在的教材')
    await page.waitForFunction(() => document.body.innerText.includes('没有匹配教材'))
    assert.equal(await page.$$eval('.coach-scope-card', es => es.length), 0)
    await page.$eval('.coach-material-search', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.waitForSelector('.coach-scope-card')
    const inputRect = await page.$eval('.chat-input', e => e.getBoundingClientRect().toJSON())
    assert.ok(inputRect.bottom <= 844 && inputRect.top > 0)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/ai-coach-material-search-mobile.png` })
  } finally {
    if (browser.connected) await browser.close()
  }
})

async function openCoach(page) {
  await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
  await page.waitForSelector('.input-area', { timeout: 15_000 })
  await page.waitForFunction(() => document.body.innerText.includes('关于数学的对话'))
}

async function clickButton(page, label) {
  await page.waitForFunction(value => [...document.querySelectorAll('button')].some(button => button.textContent?.trim() === value && getComputedStyle(button).display !== 'none'), {}, label)
  await page.evaluate(value => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === value && getComputedStyle(item).display !== 'none')
    if (!(button instanceof HTMLButtonElement)) throw new Error(`button not found: ${value}`)
    button.click()
  }, label)
}

function countRequests(requests, method, path) {
  return requests.filter(request => request.method === method && request.path === path).length
}

function countSessionMutations(requests) {
  return requests.filter(request => request.path.startsWith('/api/student/chat-sessions') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)).length
}

function countMessageRequests(requests) {
  return requests.filter(request => request.path.includes('/messages')).length
}

async function mockApi(request, requests) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const method = request.method()
  const path = url.pathname
  requests.push({ method, path })

  let data = []
  if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
  else if (path === '/api/student/account') data = account
  else if (path === '/api/student/available-ai-models') data = [
    { id: 1, label: 'DeepSeek 直连', usageTag: '通用' },
    { id: 2, label: '通义千问', usageTag: '备用' },
  ]
  else if (path === '/api/student/subjects') data = [
    { name: '数学', isActive: true },
    { name: '英语', isActive: true },
  ]
  else if (path === '/api/student/knowledge-bases') data = [knowledgeBase]
  else if (path === '/api/student/chat-sessions' && method === 'GET') data = url.searchParams.get('subject') === '英语' ? [] : [session]
  else if (path === '/api/student/chat-sessions' && method === 'POST') data = { ...session, id: 32, title: '首次提问', totalMessages: 0 }
  else if (path === '/api/student/chat-sessions/31/messages') data = [{ id: 81, role: 'assistant', content: '## 先抓住今天的重点\n\n**因式分解**就是把一个多项式写成几个因式相乘的形式。\n\n- 先找每一项都有的部分\n- 再检查括号里的式子是否正确' }]
  else if (path === '/api/student/chat-sessions/32/messages/stream') {
    return request.respond({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"t":"模拟回答"}\n\nevent: done\ndata: {}\n\n',
    })
  }
  else if (path === '/api/student/chat-sessions/31/model' && method === 'PUT') {
    await new Promise(resolve => setTimeout(resolve, 150))
    data = {}
  }
  else if (path === '/api/health') data = {}

  return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
}

test('ordinary chat streams once, marks partial failures and stops cleanly', { skip: skipReason, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const requests = []
  let mode = 'success'
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-chat-test'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      if (new URL(request.url()).pathname.endsWith('/31/messages/stream')) {
        requests.push({ method: request.method(), path: new URL(request.url()).pathname })
        const tail = mode === 'success' ? 'event: done\ndata: {}\n\n'
          : mode === 'error' ? 'event: error\ndata: {"message":"upstream failed"}\n\n' : ''
        return void request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"先把两个分数通分。"}\n\n' + tail })
      }
      void mockApi(request, requests)
    })
    await openCoach(page)
    const send = async content => { await page.type('.chat-input', content); await page.click('.send-btn') }
    const lastAnswer = () => page.$$eval('.message-row.assistant .msg-text', rows => rows.at(-1)?.textContent || '')
    for (const next of ['success', 'error', 'eof']) {
      mode = next
      await send('为什么需要通分？')
      await page.waitForFunction(() => !document.querySelector('.stop-btn'))
      const answer = await lastAnswer()
      assert.match(answer, /先把两个分数通分/)
      if (next === 'success') assert.doesNotMatch(answer, /未完成/)
      else assert.match(answer, /回答未完成/)
    }
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions/31/messages/stream'), 3)
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions/31/messages'), 0, 'ordinary failures must not start a second completion')

    // Keep a browser response open to exercise the visible stop button and reader cancellation.
    await page.evaluate(() => {
      const original = window.fetch
      window.__testStreamCancelled = false
      window.fetch = async (url, options) => {
        if (!String(url).endsWith('/messages/stream')) return original(url, options)
        options.signal.addEventListener('abort', () => { window.__testSignalAborted = true }, { once: true })
        return new Response(new ReadableStream({
          start(controller) { controller.enqueue(new TextEncoder().encode('data: {"t":"这是一段还没说完的回答"}\n\n')) },
          cancel() { window.__testStreamCancelled = true },
        }), { headers: { 'Content-Type': 'text/event-stream' } })
      }
    })
    await send('继续讲解')
    await page.waitForFunction(() => document.body.innerText.includes('这是一段还没说完的回答'))
    await page.click('[aria-label="停止回复"]')
    await page.waitForFunction(() => window.__testSignalAborted && window.__testStreamCancelled)
    assert.match(await lastAnswer(), /已停止，回答未完成/)
    assert.equal(await page.$('.stop-btn'), null)
  } finally { if (browser.connected) await browser.close() }
})

test('book-blue coach preserves readable layouts, both drawers and the shared site theme', { skip: skipReason, timeout: 40_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'coach-book-blue-ui-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, []))
    await openCoach(page)
    const style = await page.evaluate(() => ({
      nav: document.querySelector('.app-main-layout > .sidebar').getBoundingClientRect().width,
      history: document.querySelector('.conversation-sidebar').getBoundingClientRect().width,
      text: getComputedStyle(document.querySelector('.msg-text')).fontSize,
      blue: getComputedStyle(document.querySelector('.ai-teacher-page')).getPropertyValue('--workspace-green').trim(),
      globalPrimary: getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
    }))
    assert.equal(style.nav, 76)
    assert.equal(style.history, 244)
    assert.equal(style.text, '17px')
    assert.equal(style.blue, '#195674')
    assert.equal(style.globalPrimary.toLowerCase(), '#ff9500', 'the rest of the site keeps its orange brand')
    await page.click('.focus-nav-toggle')
    await page.waitForFunction(() => document.querySelector('.app-main-layout > .sidebar').getBoundingClientRect().width === 208)
    assert.equal(await page.$eval('.focus-nav-toggle', e => e.getAttribute('aria-expanded')), 'true')
    await page.click('.focus-nav-toggle')
    await page.waitForFunction(() => document.querySelector('.app-main-layout > .sidebar').getBoundingClientRect().width === 76)
    await page.click('.history-collapse')
    assert.equal(await page.$eval('.conversation-sidebar', e => getComputedStyle(e).display), 'none')
    await page.click('.history-expand')
    assert.notEqual(await page.$eval('.conversation-sidebar', e => getComputedStyle(e).display), 'none')
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/book-blue-desktop.png` })
    for (const width of [1024, 768, 390, 320]) {
      await page.setViewport({ width, height: 844 })
      await page.waitForFunction(() => document.querySelector('.send-btn').getBoundingClientRect().bottom <= innerHeight)
      const dimensions = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        composerOverflow: document.querySelector('.composer-shell').scrollWidth > document.querySelector('.composer-shell').clientWidth + 1,
        send: document.querySelector('.send-btn').getBoundingClientRect().toJSON(),
        input: document.querySelector('.chat-input').getBoundingClientRect().toJSON(),
      }))
      assert.equal(dimensions.overflow, false, `page overflows at ${width}px`)
      assert.equal(dimensions.composerOverflow, false, `composer overflows at ${width}px`)
      assert.ok(dimensions.input.width > 140, `input too narrow at ${width}px`)
      assert.ok(dimensions.send.height >= 44)
    }
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.collapse-btn')
    await page.waitForFunction(() => document.querySelector('.app-main-layout > .sidebar').getAttribute('aria-modal') === 'true')
    assert.ok(await page.$eval('.app-main-layout > .sidebar', e => e.getBoundingClientRect().width > 200))
    assert.notEqual(await page.$eval('.nav-label', e => getComputedStyle(e).display), 'none')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('.app-main-layout > .sidebar').hasAttribute('inert'))
    await page.waitForFunction(() => document.querySelector('.app-main-layout > .sidebar').getBoundingClientRect().right <= 0)
    await page.click('.mobile-history-toggle')
    await page.waitForSelector('.conversation-sidebar.mobile-open')
    await page.keyboard.press('Escape')
    await page.waitForSelector('.conversation-sidebar.mobile-open', { hidden: true })
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/book-blue-mobile.png` })
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})
