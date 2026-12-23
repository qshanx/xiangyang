import { includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='

test('电脑列表选题加入已有或新建本，失败保留选择且不改学科和原答', { skip: !base || !chrome, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'list-archive-fixture'); localStorage.setItem('xy-role', 'student') })
    const books = [{ id: 7, name: '第一次月考', count: 0 }]
    const questions = [41, 42].map(id => ({ id, questionId: id, notebookId: null, subject: id === 41 ? '数学' : null, title: `保留原题${id}`, userAnswer: '原作答', resolved: false, wrongCount: 1, knowledgePoints: [] }))
    const writes = []; let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const reply = data => r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path === '/api/student/wrong-questions') return void reply(questions)
      if (path === '/api/student/wrong-question-notebooks') {
        if (r.method() === 'POST') { const book = { id: books.length + 7, name: JSON.parse(r.postData()).name, count: 0 }; books.push(book); return void reply(book) }
        return void reply(books.map(book => ({ ...book, count: questions.filter(q => q.notebookId === book.id).length })))
      }
      if (/wrong-question-notebooks\/\d+\/questions$/.test(path)) {
        const body = JSON.parse(r.postData()); writes.push(body)
        if (fail) { fail = false; return void r.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '暂不可用' }) }) }
        questions.filter(q => body.wrongQuestionIds.includes(q.id)).forEach(q => { q.notebookId = Number(path.split('/').at(-2)) })
        return void reply({ success: true })
      }
      return void reply([])
    })
    let keyboardEntry = true
    const assertSinglePickerFocus = async (method) => {
      const rings = await page.$eval('.notebook-picker .el-select__wrapper', wrapper => {
        const style = getComputedStyle(wrapper)
        const inputStyle = getComputedStyle(wrapper.querySelector('input[role=combobox]'))
        return Number(parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== 'none')
          + Number(style.boxShadow !== 'none')
          + Number(parseFloat(inputStyle.outlineWidth) > 0 && inputStyle.outlineStyle !== 'none')
      })
      assert.equal(rings, 1, `${method}聚焦选本时只保留一层清晰高亮`)
    }
    const enterOrganizer = async (screenshotKey) => {
      assert.equal(await page.$('.header-actions > [data-testid=list-archive-start]'), null, '正常工具栏只保留选本下拉，不并列选题归本按钮')
      if (screenshotKey && process.env.CORE_CI_ARTIFACTS) await page.screenshot({ path: `${process.env.CORE_CI_ARTIFACTS}/notebook-toolbar-${screenshotKey}.png`, fullPage: true })
      if (await page.$('.filter-toggle[aria-expanded=false]')) await page.click('.filter-toggle')
      if (screenshotKey) {
        await page.focus('.notebook-picker input[role=combobox]')
        await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift')
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'combobox')
        await assertSinglePickerFocus('键盘')
      }
      if (await page.$('.filter-toggle[aria-expanded=false]')) await page.click('.filter-toggle')
      await page.click('.notebook-picker input[role=combobox]')
      await page.waitForSelector('.wrongbook-picker-menu [data-testid=list-archive-start]:not(:disabled)', { visible: true })
      await page.waitForFunction(() => !document.querySelector('.wrongbook-picker-menu[class*="enter-active"]'))
      await assertSinglePickerFocus('鼠标展开')
      assert.match(await page.$eval('[data-testid=list-archive-start]', e => e.textContent), /整理错题/)
      const bounds = await page.$eval('[data-testid=list-archive-start]', element => { const r = element.getBoundingClientRect(); return { width: r.width, height: r.height } })
      assert.ok(bounds.width >= 44 && bounds.height >= 44, '整理入口触摸尺寸至少44px')
      if (screenshotKey && process.env.CORE_CI_ARTIFACTS) await page.screenshot({ path: `${process.env.CORE_CI_ARTIFACTS}/notebook-menu-${screenshotKey}.png`, fullPage: true })
      if (keyboardEntry) {
        await page.keyboard.press('Tab'); await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement?.dataset.testid), 'create-notebook-option', '保留既有新建本键盘入口')
        await page.keyboard.press('Tab')
        assert.equal(await page.evaluate(() => document.activeElement?.dataset.testid), 'list-archive-start', `整理入口可通过Tab到达：${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 250))}`)
        await page.keyboard.press('Enter'); keyboardEntry = false
      } else await page.click('[data-testid=list-archive-start]')
      await page.waitForSelector('.book-toolbar .list-archive', { visible: true })
      assert.equal(await page.$('.book-toolbar .command-bar'), null, '整理状态替换原工具栏，不叠加两套操作')
    }
    for (const theme of ['garden', 'smart-blue']) for (const width of [1440, 1024]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all`)
      await page.waitForSelector('.question-row', { visible: true })
      await page.$eval('[data-student-garden]', (root, theme) => { root.dataset.studentStyle = theme }, theme)
      await enterOrganizer(`${theme}-${width}`)
      await page.click('.question-row:nth-child(1)'); await page.click('.question-row:nth-child(2)')
      assert.equal(new URL(page.url()).searchParams.has('detail'), false, '选题不打开详情或开始学习')
      assert.match(await page.$eval('.list-archive', e => e.textContent), /已选 2 题/)
      const controls = await page.$$eval('.list-archive .el-select__wrapper, .list-archive > .el-button', elements => elements.map(element => { const r = element.getBoundingClientRect(); return { width: r.width, height: r.height, left: r.left, right: r.right } }))
      assert.ok(controls.every(r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= width), `${theme}/${width}: 归本控件44px且不超出屏幕`)
      if (process.env.CORE_CI_ARTIFACTS) await page.screenshot({ path: `${process.env.CORE_CI_ARTIFACTS}/list-archive-${theme}-${width}.png`, fullPage: true })
      await page.waitForSelector('.list-archive input[role=combobox]:not(:disabled)', { visible: true })
      await page.click('.list-archive input[role=combobox]')
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('.list-archive .el-select__placeholder')?.textContent.includes('第一次月考'))
      const failedAttempt = fail
      await page.click('[data-testid=list-archive-submit]')
      if (failedAttempt) {
        await page.waitForSelector('.list-archive [role=alert]')
        assert.match(await page.$eval('.list-archive', e => e.textContent), /已选 2 题/)
        await page.click('[data-testid=list-archive-submit]')
      }
      await page.waitForSelector('.book-toolbar .command-bar', { visible: true })
      assert.ok(questions.every(q => q.notebookId === 7))
      await enterOrganizer(); await page.click('.question-row:nth-child(1)')
      await page.click('[data-testid=list-archive-create]')
      await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
      await page.type('[aria-label="错题本名称"]', `月考-${theme}-${width}`)
      await page.click('[data-testid=create-notebook-submit]')
      await page.waitForFunction(() => document.querySelector('.list-archive') === null && document.querySelector('.book-toolbar .command-bar') && !document.querySelector('.el-overlay-dialog')?.getBoundingClientRect().height)
      assert.equal(questions[0].notebookId, books.at(-1).id)
      assert.equal(questions[1].notebookId, 7)
      await page.reload(); await page.waitForSelector('.question-row', { visible: true })
      assert.ok(questions.every(q => q.userAnswer === '原作答'))
      assert.deepEqual(questions.map(q => q.subject), ['数学', null])
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await enterOrganizer(); await page.click('.question-row:nth-child(1)')
      const count = writes.length
      await page.click('[data-testid=list-archive-cancel]')
      await page.waitForSelector('.book-toolbar .command-bar', { visible: true })
      assert.equal(writes.length, count, '取消选题不写归属')
      await page.click('.question-row:nth-child(1)'); await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
      await page.goto(`${base}/student/wrong-book?book=list&status=all`)
    }
    assert.deepEqual(writes[0], { wrongQuestionIds: [41, 42] })
  } finally { await browser.close() }
})

test('单题录入确认加入后返回错题本，丢响应回读不重复收录或自动开始学习', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'manual-collect-fixture'); localStorage.setItem('xy-role', 'student') })
    const candidate = { id: 'manual-c1', revision: 1, selected: true, status: 'ready', wrongQuestionId: null, regions: [{ pageId: 'p1', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: '单题原文', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
    const batch = { id: 'manual-collect', revision: 1, contractVersion: 1, mode: 'collect', collectionStyle: 'manual_single', targetNotebookId: null, status: 'draft', acquisitionStatus: 'ended', pages: [{ id: 'p1', order: 0, width: 1, height: 1 }], candidates: [candidate] }
    let count = 0, loseResponse = false, studyWrites = 0, readBlocked = false, failRead = false
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const reply = data => r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path.endsWith('/image')) return void r.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
      if (path.endsWith('/presentation')) { batch.revision++; return void reply(batch) }
      if (path.endsWith('/recognize')) { candidate.status = 'ready'; candidate.revision++; batch.revision++; return void reply(candidate) }
      if (path.endsWith('/collect')) {
        const body = JSON.parse(r.postData())
        count++; assert.equal(body.targetNotebookId, null)
        assert.equal(body.expectedBatchRevision, batch.revision)
        assert.deepEqual(body.candidates, [{ id: candidate.id, expectedRevision: candidate.revision }])
        assert.ok(body.requestId)
        candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.revision++
        readBlocked = failRead
        if (loseResponse) return void r.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '结果未送达' }) })
        return void reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }])
      }
      if (/\/(conversation|teacher|map|action)$/.test(path)) studyWrites++
      if (path.endsWith('/photo-study/batches')) return void reply({ items: [batch], nextOffset: null })
      if (path.endsWith('/manual-collect')) return void (readBlocked ? r.respond({ status: 503, contentType: 'application/json', body: '{}' }) : reply(batch))
      return void reply([])
    })
    for (const [index, width] of [1440, 1440, 1440].entries()) {
      candidate.status = 'located'; candidate.wrongQuestionId = null; loseResponse = index === 1; failRead = index === 2; readBlocked = false
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/photo-study?mode=collect&collectionStyle=manual_single&batch=manual-collect`)
      await page.waitForSelector('.manual-crop .manual-primary:not(:disabled)'); await page.click('.manual-crop .manual-primary')
      await page.waitForSelector('.manual-review .review-footer button.primary:not(:disabled)')
      assert.match(await page.$eval('.manual-review .review-footer button.primary', e => e.textContent), /加入错题本/)
      await page.click('.manual-review .review-footer button.primary')
      if (failRead) {
        await page.waitForSelector('.collection-retry-read:not(:disabled)', { visible: true })
        assert.equal(await page.$('.manual-review .review-footer button.primary'), null, '已有成功回执时不能再次提交收录')
        assert.equal(count, index + 1)
        readBlocked = false
        await page.click('.collection-retry-read')
      }
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(count, index + 1); assert.equal(studyWrites, 0)
      await page.goto(`${base}/student/photo-study?mode=collect&collectionStyle=manual_single&batch=manual-collect`)
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      assert.equal(count, index + 1, '恢复已收录草稿只返回，不重收录')
      if (index === 0) {
        await page.waitForSelector('.book-toolbar .upload', { visible: true })
        await page.click('.book-toolbar .upload')
        await page.waitForSelector('.photo-header .source-history-toggle:not(:disabled)', { visible: true })
        await page.click('.source-history-toggle')
        await page.waitForSelector('.source-group', { visible: true })
        await page.click('.source-group')
        await page.waitForFunction(() => location.pathname === '/student/wrong-book')
        assert.equal(count, 1, '从上传记录恢复已收录单题不重复提交')
        assert.equal(studyWrites, 0)
      }
    }
  } finally { await browser.close() }
})

test('收录返回列表按成功ID核对缺行，重试只读，空学科仍未分类', { skip: !base || !chrome, timeout: 30000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'collected-missing-fixture'))
    let missing = true, writes = 0
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      if (r.method() !== 'GET' && (path.endsWith('/collect') || /wrong-question-notebooks\/\d+\/questions$/.test(path))) writes++
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-questions' && !missing ? [{ id: 42, questionId: 42, title: '已保存原题', notebookId: null, subject: null, resolved: false, wrongCount: 1, knowledgePoints: [] }] : []
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const width of [1440]) {
      missing = true
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all&collected=42`)
      await page.waitForSelector('[data-testid=collection-read-incomplete]', { visible: true })
      assert.equal(await page.$('.list-empty'), null, '成功ID缺失不能显示尚未收录的空状态')
      missing = false
      await page.click('[data-testid=collection-read-incomplete] button')
      await page.waitForSelector('.question-row', { visible: true })
      assert.equal(await page.$('[data-testid=collection-read-incomplete]'), null)
      assert.match(await page.$eval('.question-row', e => e.textContent), /未分类/)
      await page.reload(); await page.waitForSelector('.question-row', { visible: true })
      assert.equal(writes, 0, '核对缺行和刷新不重发收录或归本命令')
    }
  } finally { await browser.close() }
})

test('无目标本收录后直接返回错题本，刷新保留后端学科且不再展示归档页', { skip: !base || !chrome, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(6000)
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'archive-fixture'); localStorage.setItem('xy-role', 'student') })
    const candidate = { id: 'candidate-a', revision: 1, selected: true, status: 'ready', regions: [{ pageId: 'page-a', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: '计算 1+1', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, wrongQuestionId: null, error: null }
    const batch = { id: 'archive-batch', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', status: 'draft', acquisitionStatus: 'ended', targetNotebookId: null, pages: [{ id: 'page-a', width: 1, height: 1, order: 0 }], candidates: [candidate] }
    let collectCount = 0, savedSubject = '数学'
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      const reply = data => r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path === '/api/student/wrong-questions') return void reply([{ id: 42, questionId: 42, notebookId: null, subject: savedSubject, title: '计算 1+1', userAnswer: '3', resolved: false, wrongCount: 1, knowledgePoints: [] }])
      if (path === '/api/student/wrong-question-notebooks') return void reply([{ id: 7, name: '第一次月考', count: 0 }])
      if (path.endsWith('/presentation')) { batch.revision++; return void reply(batch) }
      if (path.endsWith('/verify')) { candidate.verification = JSON.parse(r.postData()).verification; candidate.revision++; batch.revision++; return void reply(batch) }
      if (path.endsWith('/collect')) {
        assert.equal(JSON.parse(r.postData()).targetNotebookId, null)
        collectCount++; candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.revision++; batch.status = 'completed'
        return void reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }])
      }
      if (path.endsWith('/archive-batch')) return void reply(batch)
      if (path.endsWith('/image')) return void r.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
      return void reply([])
    })
    for (const width of [1440]) {
      candidate.status = 'ready'; candidate.wrongQuestionId = null; batch.status = 'draft'
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/photo-study?mode=collect&batch=archive-batch`)
      await page.waitForSelector('.collection-primary:not(:disabled)')
      assert.equal(await page.$('.target-row'), null, '收录不要求预先选本')
      await page.click('.collection-primary')
      await page.waitForFunction(() => location.pathname === '/student/wrong-book')
      await page.waitForSelector('.question-row', { visible: true })
      assert.equal(await page.$('.collection-archive'), null, '不保留独立归档页面')
      assert.match(await page.$eval('.question-row', e => e.textContent), /数学/)
      const count = collectCount
      await page.reload(); await page.waitForSelector('.question-row', { visible: true })
      assert.equal(collectCount, count, '刷新不重复收录')
    }
    savedSubject = null
    await page.reload(); await page.waitForSelector('.question-row', { visible: true })
    assert.match(await page.$eval('.question-row', e => e.textContent), /未分类/)
  } finally { await browser.close() }
})

test('同一选择器可按固定学科和未分类查看，刷新保持归属', { skip: !base || !chrome, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const books = [{ id: 7, name: '第一次月考', count: 1 }]
  const questions = [
    { id: 41, questionId: 41, notebookId: 7, subject: '数学', title: '数学原题', resolved: false, wrongCount: 1, knowledgePoints: [] },
    { id: 42, questionId: 42, notebookId: null, subject: null, title: '学科待确认原题', userAnswer: '原作答', resolved: false, wrongCount: 1, knowledgePoints: [] },
  ]
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(6000)
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'archive-fixture'); localStorage.setItem('xy-role', 'student') })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path === '/api/student/wrong-questions') return void reply(questions)
      if (path === '/api/student/wrong-question-notebooks') {
        if (request.method() === 'POST') { const book = { id: 8, name: JSON.parse(request.postData()).name, count: 0 }; books.push(book); return void reply(book) }
        return void reply(books)
      }
      if (path.endsWith('/8/questions') && request.method() === 'PATCH') { assert.deepEqual(JSON.parse(request.postData()), { wrongQuestionIds: [42] }); questions[1].notebookId = 8; return void reply({ success: true }) }
      return void reply([])
    })
    for (const width of [1440]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all&subject=数学`)
      await page.waitForSelector('.question-row')
      assert.equal(await page.$$eval('.question-row', es => es.length), 1)
      assert.match(await page.$eval('.question-row', e => e.textContent), /数学原题/)
      if (await page.$('.filter-toggle[aria-expanded=false]')) await page.click('.filter-toggle')
      await page.click('.notebook-picker input[role=combobox]')
      await page.waitForSelector('.wrongbook-picker-menu [role=option]', { visible: true })
      await page.$$eval('.wrongbook-picker-menu [role=option]', es => es.find(e => e.textContent.includes('未分类错题（学科）')).click())
      await page.waitForFunction(() => new URL(location.href).searchParams.get('subject') === '未分类')
      await page.waitForFunction(() => document.querySelectorAll('.question-row').length === 1)
      assert.match(await page.$eval('.question-row', e => e.textContent), /学科待确认原题/)
      await page.reload(); await page.waitForSelector('.question-row')
      assert.equal(await page.$$eval('.question-row', es => es.length), 1)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    await page.click('.question-row'); await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    await page.waitForFunction(() => {
      const drawer = document.querySelector('.notebook-detail-drawer')
      return drawer && drawer.getBoundingClientRect().left >= -1 && drawer.getAnimations({ subtree: true }).every(animation => animation.playState !== 'running')
    })
    assert.equal(await page.$('[data-testid=move-question-menu]'), null, '桌面预览不再包含归档菜单')
    if (!includeMobile) return
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForSelector('[data-testid=move-question-menu]', { visible: true })
    await page.click('[data-testid=move-question-menu]')
    const createArchive = '.create-question-notebook'
    await page.waitForSelector(createArchive, { visible: true })
    assert.equal(await page.$eval(createArchive, element => element.textContent.trim()), '新建错题本并归档')
    assert.equal(await page.$eval(createArchive, element => element.classList.contains('el-button')), true, '新增归档动作沿用 Element Plus 按钮')
    assert.equal(await page.$eval(createArchive, element => {
      const rect = element.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight && !!hit && (hit === element || element.contains(hit))
    }), true, '手机归档菜单必须实际可见且可由鼠标命中，不能被抽屉标题栏裁切')
    for (const theme of ['garden', 'smart-blue']) for (const width of [390]) {
      await page.setViewport({ width, height: 900 })
      await page.$eval('[data-student-garden]', (root, theme) => { root.dataset.studentStyle = theme }, theme)
      await page.waitForFunction(() => document.querySelector('.notebook-detail-drawer')?.getAnimations({ subtree: true }).every(animation => animation.playState !== 'running'))
      const open = await page.$eval('[data-testid=move-question-menu]', element => element.tagName === 'SUMMARY' ? element.parentElement.open : element.getAttribute('aria-expanded') === 'true')
      if (!open) await page.click('[data-testid=move-question-menu]')
      const action = '.create-question-notebook'
      await page.waitForSelector(action, { visible: true })
      await page.$eval(action, element => element.scrollIntoView({ block: 'center' }))
      assert.equal(await page.$eval(action, element => element.classList.contains('el-button') && element.type === 'button'), true)
      const bounds = await page.$eval(action, element => {
        const rect = element.getBoundingClientRect(), hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return { width: rect.width, height: rect.height, visible: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, hit: !!hit && (hit === element || element.contains(hit)) }
      })
      assert.ok(bounds.width >= 44 && bounds.height >= 44 && bounds.visible && bounds.hit, `${theme}/${width}: 新建并归档保持可见44px命中范围 ${JSON.stringify(bounds)}`)
      await page.focus(action); await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); await page.keyboard.press('Tab')
      assert.equal(await page.$eval(action, element => element === document.activeElement && element.matches(':focus-visible') && parseFloat(getComputedStyle(element).outlineWidth) >= 2), true, '新建归档按钮键盘焦点可见')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    }
    const menuOpen = await page.$eval('[data-testid=move-question-menu]', element => element.tagName === 'SUMMARY' ? element.parentElement.open : element.getAttribute('aria-expanded') === 'true')
    if (!menuOpen) await page.click('[data-testid=move-question-menu]')
    await page.waitForSelector(createArchive, { visible: true })
    await page.click(createArchive)
    await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
    await page.type('[aria-label="错题本名称"]', '第二次月考')
    await page.click('[data-testid=create-notebook-submit]')
    await page.waitForFunction(() => document.querySelector('[data-testid=question-notebook]')?.textContent.includes('第二次月考'))
    await page.reload(); await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    assert.match(await page.$eval('[data-testid=question-notebook]', e => e.textContent), /第二次月考/)
    assert.equal(questions[1].subject, null, '归档不把本名称猜成学科')
    assert.equal(questions[1].userAnswer, '原作答')
    assert.equal(questions[0].notebookId, 7)
  } finally { await browser.close() }
})
