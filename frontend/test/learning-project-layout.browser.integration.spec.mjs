import { captureCoreFailure } from './helpers/core-learning-artifacts.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

test('desktop return remains visible with history collapsed and restores student navigation', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440]) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: 1000 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-return-test'))
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path === '/api/student/account') data = { name: '测试学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:6', gradeName: '六年级' } }
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher`)
      await page.waitForSelector('.coach-desktop-return', { visible: true })
      assert.equal(await page.$('[aria-label="学生导航"]'), null)
      assert.equal(await page.$eval('.coach-desktop-return', el => el.getAttribute('href')), '/student/dashboard')
      assert.equal(await page.$eval('.coach-desktop-return', el => el.textContent.trim()), '返回今日学习')
      const checkHeaderPlacement = async () => assert.ok(await page.$eval('.coach-desktop-return', el => {
        const box = el.getBoundingClientRect()
        const header = el.closest('.chat-header').getBoundingClientRect()
        return box.width > 0 && box.left >= header.left && box.right <= header.right && box.top >= header.top && box.bottom <= header.bottom
      }), 'return button stays within the compact header')
      await checkHeaderPlacement()
      if (width > 768) await page.click('.history-collapse')
      else {
        await page.click('.mobile-history-toggle')
        await page.click('.mobile-history-close')
      }
      assert.ok(await page.$eval('.coach-desktop-return', el => {
        const box = el.getBoundingClientRect()
        const header = el.closest('.chat-header')?.getBoundingClientRect()
        const workspace = document.querySelector('.ai-teacher-page').getBoundingClientRect()
        return header && box.width > 0 && box.top >= header.top && box.bottom <= header.bottom && Math.abs(header.top - document.querySelector('.chat-main').getBoundingClientRect().top) < 1 && Math.abs(document.querySelector('.ai-teacher-layout').getBoundingClientRect().top - workspace.top) < 1
      }))
      await checkHeaderPlacement()
      await page.click('.coach-desktop-return')
      await page.waitForFunction(width => location.pathname === (width > 768 ? '/student/dashboard' : '/student/mobile-tools'), {}, width)
      await page.waitForSelector('[aria-label="学生导航"]')
      await page.close()
    }
  } catch (error) { await captureCoreFailure(browser, 'learning-project-layout').catch(() => {}); throw error } finally { await browser.close() }
})

test('one new-chat action creates in the selected folder and folder links open the composer', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: 1000 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-project-scope-test'))
      const projects = [{ id: 2, name: '六年级', kbIds: [], requirements: '', version: 7 }, { id: 3, name: '七年级数学', kbIds: [], requirements: '', version: 4 }]
      const sessions = []
      const creations = []
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        if (path.endsWith('/messages/stream')) return void request.respond({ status: 200, contentType: 'text/event-stream', body: 'data: {"t":"已收到问题"}\n\nevent: done\ndata: {}\n\n' })
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path === '/api/student/account') data = { name: '测试学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:6', gradeName: '六年级' } }
        if (path.endsWith('/learning-projects')) data = projects
        if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: 'DeepSeek' }]
        if (path.endsWith('/chat-sessions')) {
          if (request.method() === 'POST') {
            const payload = JSON.parse(request.postData())
            creations.push(payload)
            data = { ...payload, id: 100 + creations.length, selectedKbIds: '[]', updatedAt: '2026-09-10T00:00:00Z' }
            sessions.unshift(data)
          } else data = sessions
        }
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher?project=2`)
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('六年级'))
      assert.equal(await page.$('.project-overview'), null)
      assert.equal(await page.$('.project-new-chat'), null)
      assert.equal(await page.$$eval('.new-chat-btn', es => es.length), 1)
      assert.ok(await page.$(width > 768 ? '.sidebar-header .new-chat-btn' : '.chat-header .new-chat-btn'))
      if (width < 769) assert.equal(await page.$eval('.chat-header .new-chat-btn', el => getComputedStyle(el).display), 'none')
      if (width > 768) {
        await page.click('.history-collapse')
        await page.waitForSelector('.chat-header .new-chat-btn')
        assert.equal(await page.$$eval('.new-chat-btn', es => es.length), 1)
        await page.click('.history-expand')
        await page.waitForSelector('.sidebar-header .new-chat-btn')
      }
      const startNewChat = async () => {
        if (width > 768) return page.click('.new-chat-btn')
        await page.click('.mobile-history-toggle')
        await page.waitForSelector('.sidebar-new-chat', { visible: true })
        await page.click('.sidebar-new-chat')
        await page.waitForSelector('.conversation-sidebar.mobile-open', { hidden: true })
      }
      await startNewChat()
      assert.equal(creations.length, 0, 'opening drafts must not create empty sessions')
      const send = async text => {
        await page.type('.chat-input', text)
        await page.click('.send-btn')
        await page.waitForFunction(() => document.querySelector('.message-row.assistant .msg-text')?.textContent.includes('已收到问题') && document.querySelector('.new-chat-btn')?.disabled === false && new URL(location.href).searchParams.has('session'))
      }
      assert.deepEqual(await page.$$eval('.welcome-actions strong', es => es.map(e => e.textContent)), ['讲懂一道题', '词汇学习', '修改作文', '练习英语'])
      assert.equal(await page.$eval('.welcome-action-link', el => el.getAttribute('href')), '/student/ai-teacher/vocabulary')
      for (const index of [0, 2, 3]) {
        await page.$eval('.chat-input', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })) })
        await page.click(`.welcome-actions button:nth-child(${index + 1})`)
        assert.ok(await page.$eval('.chat-input', e => e.value.length > 10))
        assert.equal(await page.$eval('.chat-input', e => document.activeElement === e), true)
        assert.equal(creations.length, 0, 'choosing a task does not send or create a conversation')
        assert.equal(await page.$$eval('.welcome-actions button:not(:disabled)', es => es.length), 0, 'existing drafts cannot be overwritten by another task')
      }
      await page.$eval('.chat-input', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })) })
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/welcome-${width}.png` })
      await send('六年级第一题')
      assert.equal(await page.$('.welcome-actions'), null, 'welcome tasks disappear after the first message')
      assert.equal(creations[0].learningProjectId, 2)
      assert.equal(creations[0].learningProjectVersion, 7)
      assert.equal(new URL(page.url()).searchParams.has('project'), false)
      await page.reload()
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('六年级'))
      await startNewChat()
      await send('六年级第二题')
      assert.equal(creations[1].learningProjectId, 2, 'new from a project conversation retains its folder')
      const openDirectory = async () => { if (width < 769) await page.click('.mobile-history-toggle') }
      await openDirectory()
      await page.click('.ordinary-scope-button')
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('普通对话'))
      await startNewChat()
      await send('普通提问')
      assert.equal(creations[2].learningProjectId, undefined)
      await openDirectory()
      await page.click('.learning-project-item:last-child .project-title')
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('七年级数学'))
      assert.equal(new URL(page.url()).searchParams.get('project'), '3')
      assert.equal(await page.$eval('.chat-input', el => el.value), '')
      await startNewChat()
      await send('七年级第一题')
      assert.equal(creations[3].learningProjectId, 3)
      assert.equal(creations[3].learningProjectVersion, 4)
      assert.ok(await page.$eval('.chat-header', el => el.scrollWidth <= el.clientWidth))
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/contextual-new-chat-${width}.png` })
      await page.close()
    }
  } catch (error) { await captureCoreFailure(browser, 'learning-project-layout').catch(() => {}); throw error } finally { await browser.close() }
})

test('projects remain visible above long history and composer stays compact', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-layout-test'))
    await page.setRequestInterception(true)
    const mutations = []
    let rejectModelSwitch = true
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (['DELETE', 'PATCH', 'PUT', 'POST'].includes(request.method()) && !path.startsWith('/api/product-analytics/')) mutations.push(path)
      if (path.endsWith('/model') && request.method() === 'PUT' && rejectModelSwitch) {
        rejectModelSwitch = false
        return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '切换模型失败，请重试' }) })
      }
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (path === '/api/student/account') data = { username: 'layout', name: '测试学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '八年级' } }
      if (path.endsWith('/learning-projects')) data = [1, 2].map(id => ({ id, name: `八年级复习项目${id}`, kbIds: [], requirements: '', version: 1 }))
      if (path.endsWith('/chat-sessions')) data = Array.from({ length: 101 }, (_, i) => ({ id: i + 1, title: i === 1 ? '八年级数学期末复习：三角形的全等判定与辅助线综合练习' : `历史对话${i + 1}`, learningProjectId: i === 100 ? 1 : null, selectedKbIds: '[]', updatedAt: '2026-09-10T00:00:00Z', totalMessages: 0 }))
      if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: 'DeepSeek 直连' }, { id: 2, label: 'GPT 5.6 (ERGO)' }, { id: 3, label: 'GLM 5.3（智谱）' }, { id: 4, label: 'Kimi', usageTag: '备用模型' }]
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher`)
    await page.waitForSelector('.learning-project-item')
    assert.equal(await page.$eval('.create-project-button', el => el.getAttribute('aria-label')), '创建学习项目')
    await page.click('.create-project-button')
    await page.waitForSelector('.el-dialog', { visible: true })
    assert.ok(await page.$eval('.el-dialog input', el => !el.value), 'new project editor opens with an empty name')
    await page.click('[aria-label="关闭创建项目"]')
    await page.waitForSelector('.el-dialog', { hidden: true })
    assert.ok(await page.$eval('.learning-project-item', el => el.getBoundingClientRect().top < 400), 'projects must not be buried below history')
    await page.click('.new-chat-btn')
    assert.equal(await page.$('.input-row .upload-btn'), null)
    assert.ok(await page.$('.composer-toolbar .upload-btn'))
    assert.equal(await page.$('.composer-shell .conversation-help'), null, 'quick prompts stay outside the input frame')
    assert.equal(await page.$eval('.chat-input-field', el => getComputedStyle(el).borderTopWidth), '0px')
    assert.ok(await page.$eval('.composer-shell', el => el.getBoundingClientRect().height < 120), 'empty desktop composer is a single compact frame')
    await page.click('.welcome-actions button')
    assert.ok(await page.$eval('.chat-input', el => el.value.length > 0))
    await page.$eval('.chat-input', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
    const [chooser] = await Promise.all([page.waitForFileChooser(), page.click('.upload-btn')])
    await chooser.cancel()
    await page.click('.material-tool')
    await page.waitForSelector('.kb-selector-dropdown')
    await page.click('.material-tool')
    await page.waitForSelector('.kb-selector-dropdown', { hidden: true })
    await page.click('.model-selector')
    await page.waitForSelector('[role="listbox"]')
    assert.equal(await page.$$eval('.model-item', es => es.length), 4)
    assert.deepEqual(await page.$$eval('.model-item-name', es => es.map(el => el.textContent)), ['DeepSeek', 'GPT-5.6', 'GLM-5.3', 'Kimi'])
    assert.equal(await page.$eval('.teacher-picker-heading h2', el => el.textContent), '切换模型')
    assert.deepEqual(await page.$$eval('.model-item-tag', es => es.map(el => el.textContent)), ['备用模型'])
    await page.click('.model-item:nth-child(2)')
    await page.waitForSelector('[role="listbox"]', { hidden: true })
    assert.ok(await page.$eval('.model-selector', el => el.textContent.includes('GPT-5.6') && !el.textContent.includes('ERGO')))
    await page.waitForFunction(() => document.body.innerText.includes('已切换为GPT-5.6'))
    await page.click('.model-selector')
    await page.waitForSelector('.model-item.active .model-selected-check')
    await page.waitForFunction(() => document.activeElement === document.querySelector('.model-item.active'))
    assert.ok(await page.$eval('.model-item.active', el => el.textContent.includes('GPT-5.6')))
    if (process.env.CAPTURE_SCREENSHOTS) await (await page.$('.teacher-picker')).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/teacher-picker-desktop.png` })
    await page.focus('.model-item')
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="listbox"]', { hidden: true })
    await page.type('.chat-input', '第一行')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Enter')
    await page.keyboard.up('Shift')
    assert.equal(await page.$eval('.chat-input', el => el.value), '第一行\n')
    await page.$eval('.chat-input', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
    assert.equal(await page.$('.project-expand'), null, 'projects are single-level entries')
    assert.equal(await page.$('.history-section-toggle'), null, 'section labels do not collapse')
    assert.equal(await page.$$eval('.ordinary-history .conversation-item', es => es.length), 5)
    await page.click('.history-more')
    assert.equal(await page.$$eval('.ordinary-history .conversation-item', es => es.length), 100)
    await page.click('.history-more')
    assert.equal(await page.$$eval('.ordinary-history .conversation-item', es => es.length), 5)
    await page.click('.project-title')
    await page.waitForSelector('.project-conversation-panel .project-conversation')
    assert.equal(await page.$('.conversation-sidebar .project-conversation'), null)
    assert.equal(await page.$eval('.conversation-sidebar', el => el.getBoundingClientRect().width), 248)
    await page.click('.project-conversation-panel .project-conversation')
    await page.waitForFunction(() => location.search.includes('session=101'))
    assert.equal(await page.$('.project-conversation-panel'), null)
    assert.equal(await page.$('.clear-all-btn'), null)
    assert.ok(await page.$eval('.ordinary-history .conversation-item', el => el.getBoundingClientRect().height <= 44))
    await page.mouse.move(800, 100)
    assert.ok(await page.$eval('.ordinary-history .conv-info', el => {
      const title = el.querySelector('.conv-title').getBoundingClientRect()
      const date = el.querySelector('.conv-time').getBoundingClientRect()
      return date.width > 0 && date.left >= title.right && Math.abs(date.top + date.height / 2 - title.top - title.height / 2) < 2
    }), 'conversation date stays visible to the right of its title on the same row')
    const chooseMenu = async label => {
      await page.waitForFunction(value => [...document.querySelectorAll('.el-dropdown-menu__item')].some(el => el.textContent.trim() === value && el.getBoundingClientRect().height > 0), {}, label)
      await page.evaluate(value => [...document.querySelectorAll('.el-dropdown-menu__item')].find(el => el.textContent.trim() === value && el.getBoundingClientRect().height > 0).click(), label)
    }
    await page.hover('.ordinary-history .conversation-item')
    await page.click('[aria-label="历史对话1的对话菜单"]')
    await page.mouse.move(800, 100)
    await page.waitForFunction(() => { const el = document.querySelector('.row-menu.menu-open'); return el && getComputedStyle(el).opacity === '1' })
    await chooseMenu('重命名')
    await page.waitForSelector('.rename-input')
    await page.waitForFunction(() => document.activeElement?.classList.contains('rename-input'))
    await page.keyboard.press('Escape')
    await page.click('[aria-label="对话管理"]')
    assert.equal(await page.evaluate(() => document.body.innerText.includes('对话名称不能为空')), false, 'cancelled rename must not submit on blur')
    const confirmation = new Promise(resolve => page.once('dialog', async dialog => { assert.match(dialog.message(), /不可恢复/); await dialog.dismiss(); resolve() }))
    await chooseMenu('清空所有对话')
    await confirmation
    assert.deepEqual(mutations, [], 'opening menus and cancelling must not mutate conversations')
    await page.hover('.project-row')
    await page.click('[aria-label="八年级复习项目1的项目菜单"]')
    await chooseMenu('项目设置')
    await page.waitForSelector('.el-dialog')
    assert.ok(await page.$eval('.el-dialog', el => el.textContent.includes('选择教材')))
    await page.click('[aria-label="关闭项目设置"]')
    await page.waitForSelector('.el-dialog', { hidden: true })
    // Model persistence checks below require an explicitly selected history session.
    await page.click('.conv-select[aria-label="历史对话1"]')
    await page.waitForFunction(() => new URL(location.href).searchParams.get('session') === '1')
    await page.mouse.move(800, 100)
    for (const width of [1440, 1024, 390, 320]) {
      await page.setViewport({ width, height: 1000 })
      if (width === 390) {
        await page.reload()
        await page.waitForSelector('.input-area')
        await page.click('.mobile-history-toggle')
        await page.waitForSelector('.conversation-sidebar.mobile-open')
        assert.ok(await page.$eval('.learning-project-item', el => el.getBoundingClientRect().top < 400))
        assert.ok(await page.$eval('.project-title', el => el.getBoundingClientRect().height >= 44))
        if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/learning-project-sidebar-mobile.png` })
        await page.click('.mobile-history-close')
      }
      if (width === 390) {
        await page.click('.model-selector')
        await page.waitForSelector('.teacher-picker', { visible: true })
        const dialog = await page.$eval('.teacher-picker', el => el.getBoundingClientRect().toJSON())
        assert.ok(dialog.left >= 0 && dialog.right <= width && dialog.top > 0 && dialog.bottom < 1000)
        await page.waitForFunction(() => document.activeElement?.classList.contains('model-item'))
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await page.waitForFunction(() => document.body.innerText.includes('切换模型失败，请重试'))
        assert.ok(await page.$eval('.model-item.active', el => el.textContent.includes('DeepSeek')))
        await page.click('.model-item:nth-child(2)')
        await page.waitForSelector('.teacher-picker', { hidden: true })
        assert.equal(mutations.filter(path => path.endsWith('/model')).length, 2)
        await page.click('.model-selector')
        await page.waitForSelector('.teacher-picker', { visible: true })
        await page.waitForFunction(() => document.activeElement === document.querySelector('.model-item.active'))
        if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/teacher-picker-mobile.png` })
        await page.click('[aria-label="关闭模型选择"]')
        await page.waitForSelector('.teacher-picker', { hidden: true })
      }
      const size = await page.$eval('.composer-shell', el => ({ height: el.getBoundingClientRect().height, right: el.getBoundingClientRect().right, body: document.body.scrollWidth }))
      assert.ok(size.height < 220, JSON.stringify(size))
      assert.ok(size.right <= width && size.body <= width, JSON.stringify(size))
      assert.ok(await page.$eval('.composer-toolbar', el => el.scrollWidth <= el.clientWidth), 'long teacher names must not overflow the toolbar')
      if (process.env.CAPTURE_SCREENSHOTS) await page.screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/learning-project-layout-${width}.png` })
      if (process.env.CAPTURE_SCREENSHOTS && width === 1440) await (await page.$('.input-area')).screenshot({ path: `${process.env.CAPTURE_SCREENSHOTS}/learning-composer-light.png` })
    }
    assert.deepEqual(pageErrors, [])
  } catch (error) { await captureCoreFailure(browser, 'learning-project-layout').catch(() => {}); throw error } finally { await browser.close() }
})

test('one composer instruction entry separates conversation preferences from project defaults', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage()
      page.setDefaultTimeout(8000)
      await page.setViewport({ width, height: 1000 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-instruction-entry'))
      let project = { id: 2, name: '六年级', kbIds: [], requirements: '先给提示', version: 7 }
      const updates = []
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        let data = []
        if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
        if (path.endsWith('/learning-projects')) data = [project]
        if (path.endsWith('/available-ai-models')) data = [{ id: 1, label: 'DeepSeek' }]
        if (path.endsWith('/learning-projects/2') && request.method() === 'PATCH') {
          updates.push(JSON.parse(request.postData()))
          project = { ...project, ...updates.at(-1), version: project.version + 1 }
          data = project
        }
        void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      })
      await page.goto(`${process.env.TEST_BASE_URL}/student/ai-teacher?project=2`)
      await page.waitForFunction(() => document.querySelector('.chat-header-title')?.textContent.includes('六年级'))
      assert.equal(await page.$('.project-prompt-shortcut'), null)
      assert.match(await page.$eval('.project-session-count', e => e.textContent), /0 个对话/)
      await page.click('.instruction-settings-button')
      await page.waitForSelector('#coach-conversation-instruction')
      assert.equal(await page.$eval('#coach-conversation-instruction', e => e.value), '先给提示')
      await page.$eval('#coach-conversation-instruction', e => { e.value = '本次简洁一些'; e.dispatchEvent(new Event('input', { bubbles: true })) })
      await page.click('.instruction-save')
      await page.waitForSelector('#coach-conversation-instruction', { hidden: true })
      assert.equal(updates.length, 0, 'conversation preferences do not modify project defaults')
      await page.click('.instruction-settings-button')
      assert.equal(await page.$eval('#coach-conversation-instruction', e => e.value), '本次简洁一些')
      await page.click('.instruction-project-note button')
      await page.waitForSelector('#project-instruction')
      assert.equal(await page.$eval('#project-instruction', e => e.value), '先给提示')
      assert.equal(await page.$('input[placeholder="例如：期末复习"]'), null, 'instruction mode does not duplicate project settings')
      await page.$eval('#project-instruction', e => { e.value = '每次先让我想一想'; e.dispatchEvent(new Event('input', { bubbles: true })) })
      await page.click('.el-dialog form button[type="submit"]')
      await page.waitForSelector('#project-instruction', { hidden: true })
      assert.deepEqual(updates, [{ name: '六年级', kbIds: [], requirements: '每次先让我想一想', version: 7 }])
      await page.click('.instruction-settings-button')
      assert.equal(await page.$eval('#coach-conversation-instruction', e => e.value), '本次简洁一些', 'project changes do not replace the current draft preference')
      await page.close()
    }
  } catch (error) { await captureCoreFailure(browser, 'learning-project-layout').catch(() => {}); throw error } finally { await browser.close() }
})

test('home reuses coach workspace with simple navigation, trial continuity and native student tools', { skip: !process.env.TEST_BASE_URL || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    for (const width of [1440, 390]) {
      const context = await browser.createBrowserContext()
      const page = await context.newPage()
      await page.setViewport({ width, height: 900 })
      const openHomeCoach = async () => {
        await page.goto(process.env.TEST_BASE_URL)
      }
      const wrongTab = width === 390 ? '.mobile-bottom-navigation button:nth-child(2)' : '.home-navigation > button:nth-of-type(2)'
      const chatTab = width === 390 ? '.mobile-bottom-navigation button:nth-child(1)' : '.home-navigation > button:nth-of-type(1)'
      const messages = []
      let loggedIn = false, resumeReadFailed = false, pendingReply
      await page.setRequestInterception(true)
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        const respond = (status, data) => request.respond({ status, contentType: 'application/json', body: JSON.stringify({ code: status, data }) })
        assert.ok(loggedIn || !path.startsWith('/api/student/'), `guest must not request private data: ${path}`)
        if (path === '/api/auth/login') {
          if (JSON.parse(request.postData()).password !== 'synthetic-correct') return void respond(401, null)
          loggedIn = true
          return void respond(200, { accessToken: 'synthetic-home-member', activeRole: 'student', availableRoles: ['student'] })
        }
        if (path === '/api/auth/me') return void respond(200, { activeRole: 'student', availableRoles: ['student'] })
        if (path === '/api/home-coach/continue') {
          assert.ok(loggedIn && request.headers().authorization === 'Bearer synthetic-home-member')
          if (!resumeReadFailed && request.method() === 'GET') { resumeReadFailed = true; return void respond(503, null) }
        }
        if ((path === '/api/home-coach/trial' || path === '/api/home-coach/continue') && request.method() === 'POST') {
          pendingReply = () => {
            messages.push({ role: 'user', content: JSON.parse(request.postData()).question }, { role: 'assistant', content: '**分数**表示整体的一部分。' })
            void respond(200, { messages, remaining: Math.max(0, 3 - messages.length / 2) })
          }
          return
        }
        const data = path.startsWith('/api/home-coach/') ? { messages, remaining: Math.max(0, 3 - messages.length / 2) } : []
        void respond(200, data)
      })
      await openHomeCoach()
      await page.waitForSelector('.chat-input:not([disabled])')
      assert.deepEqual(await page.$$eval('.welcome-actions strong', es => es.map(e => e.textContent)), ['讲懂一道题', '词汇学习', '修改作文', '练习英语'])
      assert.equal(await page.$('.conversation-sidebar'), null)
      assert.ok(await page.$eval('.composer-shell', el => { const r = el.getBoundingClientRect(); return r.bottom <= innerHeight - (innerWidth <= 768 ? 64 : 0) && r.left >= 0 && r.right <= innerWidth }))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.click(wrongTab)
      await page.waitForSelector('.home-wrongbook .question-row')
      assert.match(await page.$eval('.home-wrongbook', el => el.textContent), /示例体验/)
      assert.equal(await page.$$eval('.question-row', es => es.length), 2)
      assert.ok(await page.$('.home-wrongbook .book-toolbar'))
      if (width === 390) {
        await page.click('.mobile-book-statuses button')
        await page.waitForSelector('.mobile-list-heading', { visible: true })
        await page.click('[aria-label="搜索错题"]')
      }
      await page.select(width === 390 ? '.mobile-search-row select' : '.home-wrongbook .subject-filter select', '科学')
      assert.equal(await page.$$eval('.question-row', es => es.length), 1)
      if (width !== 390) {
        await page.click('.question-row')
        assert.match(await page.$eval('.question-detail', el => el.textContent), /立春/)
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (width === 390) {
        await page.click('.mobile-list-heading button')
        await page.waitForSelector('.mobile-capture-button', { visible: true })
      }
      await page.click(width === 390 ? '.mobile-capture-button' : '.home-wrongbook .upload')
      await page.waitForFunction(() => location.pathname === '/login')
      assert.equal(new URL(page.url()).searchParams.get('homeCoach'), 'wrong')
      await openHomeCoach()
      await page.waitForSelector('.chat-input:not([disabled])')
      await page.click(wrongTab)
      if (width === 390) {
        await page.click('.mobile-book-statuses button')
        await page.waitForSelector('.question-row', { visible: true })
        await page.click('.question-row')
      } else {
        await page.waitForSelector('.home-wrongbook .text-answer textarea')
        await page.type('.home-wrongbook .text-answer textarea', '3/4')
        await page.click('.home-wrongbook .practice-actions button[type="submit"]')
      }
      await page.waitForFunction(() => location.pathname === '/login')
      assert.equal(new URL(page.url()).searchParams.get('homeCoach'), 'wrong')
      await openHomeCoach()
      await page.waitForSelector('.chat-input:not([disabled])')
      await page.click(chatTab)
      for (let i = 0; i < 3; i++) {
        await page.type('.chat-input', `问题${i}`)
        await page.click('[aria-label="发送"]')
        await page.waitForFunction(n => document.querySelectorAll('.message-row.user').length === n, {}, i + 1)
        assert.equal(await page.$('.welcome-message'), null, 'question appears before model response')
        while (!pendingReply) await new Promise(resolve => setTimeout(resolve, 10))
        pendingReply(); pendingReply = undefined
        await page.waitForFunction(n => document.querySelectorAll('.message-row.assistant').length === n, {}, i + 1)
      }
      assert.equal(await page.$('.el-dialog'), null, 'third reply does not interrupt with login')
      await page.type('.chat-input', '待继续的问题')
      await page.click('[aria-label="发送"]')
      await page.waitForSelector('#login-account', { visible: true })
      assert.equal(new URL(page.url()).pathname, '/')
      await page.click('.el-dialog__headerbtn')
      await page.waitForSelector('#login-account', { hidden: true })
      assert.equal(await page.$eval('.chat-input', el => el.value), '待继续的问题')
      await page.click('[aria-label="发送"]')
      await page.waitForSelector('#login-account', { visible: true })
      await page.type('#login-account', 'synthetic-student')
      await page.type('#login-password', 'synthetic-wrong')
      await page.click('.btn-login')
      await page.waitForSelector('#login-error')
      assert.equal(new URL(page.url()).pathname, '/', 'invalid credentials stay in the dialog')
      await page.$eval('#login-password', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
      await page.type('#login-password', 'synthetic-correct')
      await page.click('.btn-login')
      await page.waitForSelector('.entry-error button')
      await page.waitForSelector('#login-account', { hidden: true })
      assert.equal(await page.$$eval('.message-row.assistant', es => es.length), 3)
      assert.equal(await page.$eval('.chat-input', el => el.value), '待继续的问题')
      assert.equal(await page.$eval('[aria-label="发送"]', el => el.disabled), true)
      await page.click('.entry-error button')
      await page.waitForFunction(() => !document.querySelector('[aria-label="发送"]').disabled)
      assert.equal(await page.$('.native-coach'), null, 'login preserves the same conversation surface')
      await page.click('[aria-label="发送"]')
      await page.waitForFunction(() => document.querySelectorAll('.message-row.user').length === 4)
      while (!pendingReply) await new Promise(resolve => setTimeout(resolve, 10))
      pendingReply(); pendingReply = undefined
      await page.waitForFunction(() => document.querySelectorAll('.message-row.assistant').length === 4)
      await page.reload()
      await page.waitForFunction(() => document.querySelectorAll('.message-row.assistant').length === 4)
      assert.equal(await page.$eval('.chat-input', el => el.value), '')
      await context.close()
    }
    const page = await browser.newPage()
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-home-native'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (path === '/api/student/account') data = { name: '测试学生', capabilities: {}, enrollment: { status: 'available', gradeRef: 'grade:6', gradeName: '六年级' } }
      if (path === '/api/home-coach/continue') data = { messages: [], remaining: 3 }
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(process.env.TEST_BASE_URL)
    await page.waitForSelector('.native-coach .composer-shell')
    assert.ok(await page.$('.native-coach .home-navigation'))
    assert.equal(await page.$('.native-coach .conversation-sidebar'), null)
    assert.ok(await page.$('.native-coach input[type="file"]'), 'native uploader remains available')
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForSelector('.mobile-bottom-navigation', { visible: true })
    assert.ok(await page.$eval('.native-coach .composer-shell', el => { const r = el.getBoundingClientRect(); return r.bottom <= innerHeight - 64 && r.left >= 0 && r.right <= innerWidth }))
    await page.click('.mobile-bottom-navigation button:nth-child(2)')
    await page.waitForFunction(() => location.pathname === '/student/wrong-book')
  } finally { await browser.close() }
})
