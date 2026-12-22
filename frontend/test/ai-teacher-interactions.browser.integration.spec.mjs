import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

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
    page.setDefaultTimeout(9000)
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'ai-teacher-interaction-test'))
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests))

    await openCoach(page)

    const readableDialogue = await page.$eval('.message-row.assistant', row => {
      const text = row.querySelector('.msg-text')
      const textStyle = getComputedStyle(text)
      return {
        fontSize: Number.parseFloat(textStyle.fontSize),
        lineHeight: Number.parseFloat(textStyle.lineHeight),
        textFits: text.getBoundingClientRect().left >= row.getBoundingClientRect().left - 1
          && text.getBoundingClientRect().right <= row.getBoundingClientRect().right + 1,
        headingFontSize: Number.parseFloat(getComputedStyle(text.querySelector('h2')).fontSize),
        emphasisWeight: Number.parseFloat(getComputedStyle(text.querySelector('strong')).fontWeight),
        paragraphSpacing: Number.parseFloat(getComputedStyle(text.querySelector('p')).marginBottom),
      }
    })
    assert.ok(readableDialogue.fontSize >= 17, `assistant text is ${readableDialogue.fontSize}px`)
    assert.ok(readableDialogue.lineHeight / readableDialogue.fontSize >= 1.7, `assistant leading is ${readableDialogue.lineHeight}px`)
    assert.ok(readableDialogue.textFits, 'assistant prose stays inside its row')
    assert.ok(readableDialogue.headingFontSize >= 20, `assistant heading is ${readableDialogue.headingFontSize}px`)
    assert.ok(readableDialogue.emphasisWeight >= 700, `assistant emphasis uses weight ${readableDialogue.emphasisWeight}`)
    assert.ok(readableDialogue.paragraphSpacing >= 14, `assistant paragraph gap is ${readableDialogue.paragraphSpacing}px`)

    const desktopComposer = await page.$eval('.composer-shell', shell => {
      const toolbar = shell.querySelector('.composer-toolbar')
      const rect = shell.getBoundingClientRect()
      const style = getComputedStyle(shell)
      return {
        hasKnowledgeControl: Boolean(toolbar?.querySelector('button.material-tool')),
        hasModelControl: Boolean(toolbar?.querySelector('.model-selector-row')),
        hasInput: Boolean(shell.querySelector('textarea.chat-input')),
        borderRadius: Number.parseFloat(style.borderRadius),
        width: rect.width,
      }
    })
    assert.deepEqual(desktopComposer.hasKnowledgeControl, true)
    assert.deepEqual(desktopComposer.hasModelControl, true)
    assert.deepEqual(desktopComposer.hasInput, true)
    assert.equal(desktopComposer.borderRadius >= 14, true)
    assert.equal(desktopComposer.width <= 960, true)
    const composerGuidance = await page.$eval('.composer-shell', shell => {
      const upload = shell.querySelector('.add-materials')
      const send = shell.querySelector('.send-btn')
      const input = shell.querySelector('textarea.chat-input')
      return {
        photoLabel: shell.querySelector('.upload-photo')?.getAttribute('aria-label'),
        uploadCopy: upload?.textContent?.trim(),
        uploadLabel: upload?.getAttribute('aria-label'),
        uploadWidth: upload?.getBoundingClientRect().width,
        shortcut: input.title,
        sendDisabled: send?.hasAttribute('disabled'),
        sendOpacity: getComputedStyle(send).opacity,
      }
    })
    assert.equal(composerGuidance.photoLabel, '上传图片')
    assert.equal(composerGuidance.uploadCopy, '添加资料')
    assert.equal(composerGuidance.uploadLabel, '添加资料')
    assert.ok(composerGuidance.uploadWidth >= 90)
    assert.equal(composerGuidance.shortcut, '回车发送 · Shift+回车换行')
    assert.equal(composerGuidance.sendDisabled, true)
    assert.equal(composerGuidance.sendOpacity, '1')
    const sidebarEmptyState = await page.$eval('.conversation-sidebar', sidebar => {
      const list = sidebar.querySelector('.conversation-list')
      const newChat = sidebar.querySelector('.sidebar-header .new-chat-btn')
      const sidebarRect = sidebar.getBoundingClientRect()
      const listRect = list.getBoundingClientRect()
      const newChatRect = newChat.getBoundingClientRect()
      return {
        listIsEmpty: list.classList.contains('is-empty'),
        newChatText: newChat.textContent.trim(),
        newChatAboveList: newChatRect.bottom <= listRect.top,
        newChatWithinSidebar: newChatRect.left >= sidebarRect.left && newChatRect.right <= sidebarRect.right,
      }
    })
    assert.equal(sidebarEmptyState.listIsEmpty, false)
    assert.equal(sidebarEmptyState.newChatText, '新建对话')
    assert.equal(sidebarEmptyState.newChatAboveList, true)
    assert.equal(sidebarEmptyState.newChatWithinSidebar, true)
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/ai-coach-composer-desktop.png` })

    await page.click('.sidebar-new-chat')
    await page.waitForSelector('.welcome-message', { visible: true })
    assert.equal(await page.$('.message-row.assistant'), null)
    assert.equal(new URL(page.url()).searchParams.has('session'), false)
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions'), 0, 'starting a draft does not create a server session')

    const draftTextarea = await page.waitForSelector('textarea.chat-input')
    await draftTextarea.type('首次提问')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('模拟回答'))
    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions'), 1, 'rapid submit creates exactly one server session')

    assert.equal(countRequests(requests, 'POST', '/api/student/chat-sessions/32/messages/stream'), 1)
    requests.length = 0
    await openCoach(page)
    await page.click('.add-materials')
    await page.click('button.material-tool')
    await page.waitForSelector('button.kb-remove', { visible: true })
    await page.click('button.kb-remove')
    await page.waitForSelector('.kb-selector-dropdown')
    assert.equal(countSessionMutations(requests), 0, 'removing a knowledge base only stages the change')
    assert.equal(await page.$eval('.kb-save-btn', el => el.textContent.trim()), '确认选择（0）')
    await page.click('.kb-save-btn')
    await page.waitForFunction(() => document.body.innerText.includes('切换后将创建新对话'))
    await page.locator('.el-message-box ::-p-aria(取消[role="button"])').click()
    await page.waitForSelector('.el-message-box', { hidden: true })
    assert.equal(await page.$eval('button.material-tool', el => el.title), knowledgeBase.name)
    assert.equal(countSessionMutations(requests), 0, 'cancelling the warning keeps the current conversation unchanged')

    const textarea = await page.waitForSelector('textarea.chat-input')
    await textarea.type('这是一道数学题')
    assert.equal(await page.$('.subject-select'), null, 'chat header does not duplicate subject switching')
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
    await page.waitForSelector('#teacher-model-list', { visible: true })
    await page.waitForFunction(() => document.activeElement?.classList.contains('model-item'))
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="listbox"]', { hidden: true })
    await page.waitForFunction(() => document.activeElement?.classList.contains('model-selector'))

    await modelButton.click()
    const alternativeModel = await page.waitForSelector('button.model-item:nth-child(2)')
    await alternativeModel.click()
    await page.waitForFunction(() => {
      const selector = document.querySelector('button.model-selector')
      return selector?.hasAttribute('disabled') && selector.textContent?.includes('切换中')
    })
    await page.waitForFunction(() => document.body.innerText.includes('已切换为通义千问'))
    assert.equal(countRequests(requests, 'PUT', '/api/student/chat-sessions/31/model'), 1, 'model switch sends one guarded request')

  } finally {
    if (browser.connected) await browser.close()
  }
})

async function openCoach(page) {
  await page.goto(`${baseUrl}/student/ai-teacher`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
  await page.waitForSelector('.input-area', { timeout: 15_000 })
  await page.waitForSelector('.welcome-message', { visible: true })
  await page.waitForSelector('.conv-select', { visible: true })
  assert.equal(await page.$('.message-row.assistant'), null)
  await page.click('.conv-select')
  await page.waitForSelector('.message-row.assistant .msg-text h2', { visible: true })
  assert.equal(new URL(page.url()).searchParams.get('session'), '31')
}

function countRequests(requests, method, path) {
  return requests.filter(request => request.method === method && request.path === path).length
}

function countSessionMutations(requests) {
  return requests.filter(request => request.path.startsWith('/api/student/chat-sessions') && !request.path.endsWith('/latency') && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)).length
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
  else if (path === '/api/student/learning-materials') data = {
    materials: [{ contentRef: 'knowledge-base:11', title: knowledgeBase.name, subject: knowledgeBase.subjectName, grade: knowledgeBase.gradeName, textbook: knowledgeBase.textbookName, studentUsable: true }],
  }
  else if (path === '/api/student/chat-sessions') {
    const created = { ...session, id: 32, title: '首次提问', totalMessages: 0 }
    if (method === 'POST') data = created
    else data = countRequests(requests, 'POST', path) ? [created, session] : [session]
  }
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

test('coach history collapses and reopens without changing readable text or the site theme', { skip: skipReason, timeout: 40_000 }, async () => {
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
      hasGlobalNav: Boolean(document.querySelector('.app-main-layout > .sidebar')),
      hasTopbar: Boolean(document.querySelector('.app-main-layout > .topbar')),
      workspace: document.querySelector('.main-area').getBoundingClientRect().width,
      history: document.querySelector('.conversation-sidebar').getBoundingClientRect().width,
      text: getComputedStyle(document.querySelector('.msg-text')).fontSize,
      accent: getComputedStyle(document.querySelector('.ai-teacher-page')).getPropertyValue('--coach-accent').trim(),
      globalPrimary: getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
    }))
    assert.equal(style.hasGlobalNav, false)
    assert.equal(style.hasTopbar, false)
    assert.equal(style.workspace, 1440)
    assert.equal(style.history, 248)
    assert.equal(style.text, '17px')
    assert.equal(style.accent, '#1565c0', 'a desktop without a saved preference uses smart blue')
    assert.equal(style.globalPrimary.toLowerCase(), '#ff9500', 'the rest of the site keeps its orange brand')
    await page.click('.history-collapse')
    assert.equal(await page.$eval('.conversation-sidebar', e => getComputedStyle(e).display), 'none')
    await page.click('.history-expand')
    assert.notEqual(await page.$eval('.conversation-sidebar', e => getComputedStyle(e).display), 'none')
    if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/coach-history-desktop.png` })
    for (const width of [1024]) {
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
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
})


test('coach citation previews its same-version page in place, restores after refresh and never fetches the whole PDF', { skip: skipReason, timeout: 35_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const hash = 'a'.repeat(64)
  const evidence = fileURLToPath(new URL('../../.runtime/coach-source-ui-evidence/', import.meta.url))
  const results = []
  await mkdir(evidence, { recursive: true })
  try {
    for (const width of [1024, 1440]) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: 844 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-coach-source-test'))
      const requests = [], errors = []
      page.on('pageerror', error => errors.push(error.message))
      const pageRequests = []
      const popups = []
      page.on('popup', popup => popups.push(popup))
      await page.setRequestInterception(true)
      page.on('request', request => {
        const url = new URL(request.url())
        if (url.pathname === '/api/student/chat-sessions/31/messages') {
          return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: [{ id: 81, role: 'assistant', content: '三角形有三条边。', sources: [{ citationLabel: 'S1', documentId: 46, chunkId: 8, documentVersionId: 19, documentVersionRef: 'document-version:46:2', fileHash: hash, documentName: '合成数学教材.pdf', fileType: 'pdf', pageStart: 7, pageEnd: 7, snippet: '合成来源' }] }] }) })
        }
        if (url.pathname === '/api/student/sources/46/pages/7') {
          pageRequests.push({ method: request.method(), query: Object.fromEntries(url.searchParams) })
          const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4n0AAAAASUVORK5CYII=', 'base64')
          return void request.respond({ status: 200, contentType: 'image/png', body: image })
        }
        return void mockApi(request, requests)
      })
      await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      const showEvidence = async () => {
        await page.waitForSelector('.source-card')
        const summary = await page.$('.answer-evidence:not([open]) summary')
        if (summary) await summary.click()
        await page.waitForSelector('.source-card', { visible: true })
      }
      await showEvidence()
      await page.screenshot({ path: join(evidence, `coach-source-before-${width}.png`) })
      for (const reload of [false, true]) {
        if (reload) await page.reload({ waitUntil: 'domcontentloaded' })
        await showEvidence()
        await page.click('.source-card')
        await page.waitForFunction(() => document.querySelector('.coach-source-page-image')?.naturalWidth > 0, { timeout: 5000 })
        if (!reload) await page.screenshot({ path: join(evidence, `coach-source-open-${width}.png`) })
        await page.locator('aria/关闭原页预览').click()
        await page.waitForSelector('.coach-source-page-image', { hidden: true })
        assert.equal(new URL(page.url()).searchParams.get('session'), '31')
        assert.equal(await page.$eval('.chat-input', input => input.value), '')
        assert.match(await page.$eval('.source-card', card => card.textContent), /合成数学教材\.pdf/)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        assert.equal(pageRequests.length, reload ? 2 : 1)
      }
      for (const item of pageRequests) assert.deepEqual(item, { method: 'GET', query: { fileHash: hash, documentVersionId: '19' } })
      assert.deepEqual(requests.filter(({ path }) => path.includes('/source-files/') || path.endsWith('/access-url') || path.endsWith('/learning-sources/file')), [])
      assert.equal(popups.length, 0)
      assert.deepEqual(errors, [])
      await page.screenshot({ path: join(evidence, `coach-source-return-${width}.png`) })
      results.push({ width, page: 7, requests: pageRequests.length, reload: true, errors })
      await page.close()
    }
    await writeFile(join(evidence, 'results.json'), JSON.stringify({ synthetic: true, proves: 'in-page image preview with a synthetic page and version; no production authorization', results }, null, 2))
  } finally { await browser.close() }
})

test('普通教练带登录预览新图，刷新同一会话后重取图片', { skip: skipReason, timeout: 30_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'fixture-coach-image-session'))
    await page.setRequestInterception(true)
    const image = '/student/chat-images/1790000000000-123.png'
    const imageRequests = []
    const placeholder = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=', 'base64')
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path === '/api' + image) {
        imageRequests.push(request.headers().authorization)
        return void request.respond({ status: 200, contentType: 'image/png', headers: { 'Cache-Control': 'private, no-store' }, body: placeholder })
      }
      if (path === '/api/student/chat-sessions/31/messages') {
        const messages = [{ id: 82, role: 'user', content: '测试图片', attachments: [{ url: image, type: 'image', fileName: 'test.png', mimeType: 'image/png' }] }]
        return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: messages }) })
      }
      return void mockApi(request, [])
    })
    await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
    const loaded = selector => page.waitForFunction(sel => !!document.querySelector(sel)?.naturalWidth, { timeout: 8000 }, selector)
    await loaded('.msg-att-img')
    await page.click('.msg-att-img')
    await loaded('.lightbox-img')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await loaded('.msg-att-img')
    assert.equal(new URL(page.url()).searchParams.get('session'), '31')
    assert.ok(imageRequests.length >= 3, 'conversation thumbnail, enlarged preview and reload each load the image')
    assert.ok(imageRequests.every(value => value === 'Bearer fixture-coach-image-session'))
  } finally {
    await browser.close()
  }
})
