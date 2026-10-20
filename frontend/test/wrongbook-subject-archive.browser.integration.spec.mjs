import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1sAAAAASUVORK5CYII='

async function archiveOptionsSettled(page) {
  await page.waitForSelector('.archive-actions [role=option]', { visible: true })
  await page.waitForFunction(() => {
    const popper = document.querySelector('.archive-actions .el-select__popper')
    return popper && getComputedStyle(popper).transform === 'none' && ![...popper.classList].some(name => /(?:enter|leave)-(?:active|from|to)$/.test(name)) && popper.getAnimations().every(animation => animation.playState !== 'running')
  })
}

test('先无目标本收录，再选已有或新建本归档，失败保留题目并可重试', { skip: !base || !chrome, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const books = [{ id: 7, name: '第一次月考', count: 0 }]
  const candidate = { id: 'candidate-a', revision: 1, selected: true, status: 'ready', regions: [{ pageId: 'page-a', rect: { x: 0, y: 0, width: 1, height: 1 } }], card: { title: '计算 1+1', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' }, wrongQuestionId: null, error: null }
  const batch = { id: 'archive-batch', revision: 1, contractVersion: 2, mode: 'collect', collectionStyle: 'batch', status: 'draft', acquisitionStatus: 'ended', targetNotebookId: null, pages: [{ id: 'page-a', width: 1, height: 1, order: 0 }], candidates: [candidate] }
  const writes = [], question = { id: 42, notebookId: null, originalImage: 'page-a', originalAnswer: '3', sessionId: 'retained-session', progress: 'map' }
  let collectCount = 0, archiveFails = true, releaseArchiveFailure, classificationFails = true, savedSubject = '数学'
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(6000)
    await page.setViewport({ width: 390, height: 844 })
    await page.evaluateOnNewDocument(() => { localStorage.setItem('xy-token', 'archive-fixture'); localStorage.setItem('xy-role', 'student') })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
      if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
      if (path === '/api/student/wrong-questions') {
        if (classificationFails) { classificationFails = false; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '分类暂不可用' }) }) }
        return void reply([{ id: 42, subject: savedSubject }])
      }
      if (path === '/api/student/wrong-question-notebooks') {
        if (request.method() === 'POST') { const book = { id: 8, name: JSON.parse(request.postData()).name, count: 0 }; books.push(book); return void reply(book) }
        return void reply(books)
      }
      if (/wrong-question-notebooks\/\d+\/questions$/.test(path)) {
        writes.push({ path, body: JSON.parse(request.postData()) })
        if (archiveFails) { archiveFails = false; releaseArchiveFailure = () => request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '网络暂时不可用' }) }); return }
        question.notebookId = Number(path.split('/').at(-2)); return void reply({ success: true })
      }
      if (path.endsWith('/presentation')) { batch.revision++; return void reply(batch) }
      if (path.endsWith('/verify')) { candidate.verification = JSON.parse(request.postData()).verification; candidate.revision++; batch.revision++; return void reply(batch) }
      if (path.endsWith('/collect')) {
        const body = JSON.parse(request.postData()); assert.equal(body.targetNotebookId, null)
        collectCount++; candidate.status = 'collected'; candidate.wrongQuestionId = 42; candidate.revision++; batch.revision++; batch.status = 'completed'
        return void reply([{ candidateId: candidate.id, wrongQuestionId: 42, error: null }])
      }
      if (path.endsWith('/archive-batch')) return void reply(batch)
      if (path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(png, 'base64') })
      return void reply([])
    })
    await page.goto(`${base}/student/photo-study?mode=collect&batch=archive-batch`)
    await page.waitForSelector('.collection-primary:not(:disabled)')
    assert.equal(await page.$('.target-row'), null, '选本不再占用拍题核对步骤')
    assert.match(await page.$eval('.candidate-subject', e => e.textContent), /数学/)
    await page.click('.collection-primary')
    await page.waitForSelector('[aria-label="归档已收录错题"]')
    await page.waitForSelector('[aria-label="已收录题目的学科分类"] button')
    assert.match(await page.$eval('.subject-summary', e => e.textContent), /学科分类暂未读取/)
    await page.click('.subject-summary button')
    await page.waitForFunction(() => document.querySelector('.subject-summary')?.textContent.includes('数学 · 1 题'))
    assert.match(await page.$eval('.archive-actions label', e => e.textContent), /个人错题本（可选整理）/)
    assert.match(await page.$eval('.collection-archive', e => e.textContent), /无需再选择学科/)
    assert.equal(question.notebookId, null, '尚未归档也已收录')
    assert.equal(collectCount, 1)
    assert.ok(await page.$('.archive-actions .el-select'), '归档选择器使用正式 Element Plus 控件')
    assert.equal(await page.$$eval('.archive-actions > .el-button', buttons => buttons.length), 2, '归档操作使用正式 Element Plus 按钮')
    for (const theme of ['garden', 'smart-blue']) for (const width of [320, 390, 430, 1024, 1440]) {
      await page.setViewport({ width, height: 900 })
      await page.$eval('[data-student-garden]', (root, theme) => { root.dataset.studentStyle = theme }, theme)
      await page.$eval('.collection-archive', element => element.scrollIntoView({ block: 'center' }))
      const controls = await page.$$eval('.archive-actions .el-select__wrapper, .archive-actions > .el-button', elements => elements.map(element => {
        const rect = element.getBoundingClientRect(), hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return { width: rect.width, height: rect.height, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, visible: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight, hit: !!hit && (hit === element || element.contains(hit)), hitElement: hit?.className }
      }))
      assert.ok(controls.every(control => control.width >= 44 && control.height >= 44 && control.visible && control.hit), `${theme}/${width}: controls keep a visible, unobscured 44px hit target ${JSON.stringify({theme,width,controls})}`)
      assert.equal(await page.$eval('.archive-actions > button:first-of-type', element => element.disabled), true, '未选本时确认按钮仍禁用')
      await page.focus('[aria-label="收录后选择错题本"]')
      await page.keyboard.press('ArrowDown')
      await archiveOptionsSettled(page)
      const popper = await page.$eval('.archive-actions .el-select__popper', element => ({ theme: element.closest('[data-student-garden]')?.getAttribute('data-student-style'), primary: getComputedStyle(element).getPropertyValue('--el-color-primary').trim(), options: [...element.querySelectorAll('[role=option]')].map(option => { const rect = option.getBoundingClientRect(); return { width: rect.width, height: rect.height, left: rect.left, right: rect.right } }) }))
      assert.equal(popper.theme, theme, '下拉留在当前学生主题作用域，不依赖body继承')
      assert.ok(popper.options.every(option => option.height >= 44 && option.width >= 44 && option.left >= 0 && option.right <= width), `下拉选项在双端可点且不溢出 ${JSON.stringify({theme,width,popper})}`)
      await page.keyboard.press('End'); await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('.archive-actions .el-select__placeholder')?.textContent.includes('第一次月考'))
      await page.keyboard.press('Tab')
      assert.equal(await page.$eval('.archive-actions > button:first-of-type', element => element === document.activeElement), true, '键盘选择后Tab进入确认按钮')
      const focus = await page.$eval('.archive-actions > button:first-of-type', element => { const style = getComputedStyle(element); return { visible: element.matches(':focus-visible'), width: parseFloat(style.outlineWidth), color: style.outlineColor, expected: style.getPropertyValue('--color-focus-ring').trim() } })
      assert.ok(focus.visible && focus.width >= 2, '键盘主操作有可见焦点')
      await page.click('.archive-actions .el-select__wrapper')
      await archiveOptionsSettled(page)
      await page.waitForSelector('.archive-actions [role=option].is-selected', { visible: true })
      const selected = await page.$eval('.archive-actions [role=option].is-selected', element => { const probe = document.createElement('i'); probe.style.color = 'var(--el-color-primary)'; element.append(probe); const value = { actual: getComputedStyle(element).color, expected: getComputedStyle(probe).color }; probe.remove(); return value })
      assert.equal(selected.actual, selected.expected, '选中项跟随当前Element Plus主题强调色')
      await page.keyboard.press('Home'); await page.keyboard.press('Enter')
      await page.waitForSelector('.archive-actions .el-select__popper', { hidden: true })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${theme}/${width}: 页面无横向溢出`)
    }
    assert.equal(writes.length, 0, '选择/键盘/主题验证不提前归档')
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.archive-actions .el-select__wrapper')
    await archiveOptionsSettled(page)
    await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('.archive-actions .el-select__placeholder')?.textContent.includes('第一次月考') && document.querySelector('.archive-actions > button:first-of-type')?.disabled === false)
    await page.waitForSelector('.archive-actions .el-select__popper', { hidden: true })
    await page.click('.archive-actions button:first-of-type')
    try {
      await page.waitForFunction(() => document.querySelector('.archive-actions input[role=combobox]')?.disabled && document.querySelector('.archive-actions .el-select__wrapper')?.classList.contains('is-disabled') && [...document.querySelectorAll('.archive-actions > button')].every(button => button.disabled))
    } catch (error) {
      const controls = await page.$eval('.archive-actions', element => ({ inputDisabled: element.querySelector('input[role=combobox]')?.disabled, wrapperClass: element.querySelector('.el-select__wrapper')?.className, buttons: [...element.querySelectorAll(':scope > button')].map(button => ({text:button.textContent,disabled:button.disabled})) }))
      error.message += ` saving controls ${JSON.stringify({...controls,writes,releaseGateReady:typeof releaseArchiveFailure==='function'})}`
      throw error
    }
    await page.keyboard.press('Enter')
    assert.equal(writes.length, 1, '保存中键盘不可重入归档')
    await releaseArchiveFailure()
    await page.waitForSelector('.collection-archive [role=alert]')
    assert.match(await page.$eval('.collection-archive [role=alert]', e => e.textContent), /题目已保留在总错题本/)
    assert.match(await page.$eval('.archive-actions .el-select__placeholder', e => e.textContent), /第一次月考/)
    await page.click('.archive-actions button:first-of-type')
    await page.waitForFunction(() => document.querySelector('.collection-archive [role=status]')?.textContent.includes('已归入'))
    assert.equal(question.notebookId, 7)
    await page.click('.archive-actions button:last-of-type')
    await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
    await page.type('[aria-label="错题本名称"]', '第二次月考')
    await page.click('[data-testid=create-notebook-submit]')
    await page.waitForFunction(() => document.querySelector('.collection-archive [role=status]')?.textContent.includes('已归入') && document.querySelector('.archive-actions .el-select__placeholder')?.textContent.includes('第二次月考'))
    assert.equal(question.notebookId, 8)
    assert.deepEqual(writes.map(write => write.body), Array.from({ length: 3 }, () => ({ wrongQuestionIds: [42] })), '归档只传归属与既有错题ID')
    assert.deepEqual(question, { id: 42, notebookId: 8, originalImage: 'page-a', originalAnswer: '3', sessionId: 'retained-session', progress: 'map' })
    assert.equal(collectCount, 1, '归档重试不重新收录')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    savedSubject = null
    await page.reload(); await page.waitForSelector('[aria-label="归档已收录错题"]')
    await page.waitForFunction(() => document.querySelector('.subject-summary')?.textContent.includes('未分类错题 · 1 题'))
    assert.doesNotMatch(await page.$eval('.subject-summary', e => e.textContent), /数学/)
    assert.match(await page.$eval('.collection-result h2', e => e.textContent), /已加入1题/)
    assert.equal(collectCount, 1)
  } finally { await browser.close() }
})

test('同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属', { skip: !base || !chrome, timeout: 45000 }, async () => {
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
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all&subject=数学`)
      await page.waitForSelector('.question-row')
      assert.equal(await page.$$eval('.question-row', es => es.length), 1)
      assert.match(await page.$eval('.question-row', e => e.textContent), /数学原题/)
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
    await page.click('[data-testid=move-question-menu]')
    const createArchive = '#notebook-detail-more button:last-of-type'
    await page.waitForSelector(createArchive, { visible: true })
    assert.equal(await page.$eval(createArchive, element => element.textContent.trim()), '新建错题本并归档')
    assert.equal(await page.$eval(createArchive, element => element.classList.contains('el-button')), true, '新增归档动作沿用 Element Plus 按钮')
    assert.equal(await page.$eval(createArchive, element => {
      const rect = element.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight && !!hit && (hit === element || element.contains(hit))
    }), true, '手机归档菜单必须实际可见且可由鼠标命中，不能被抽屉标题栏裁切')
    for (const theme of ['garden', 'smart-blue']) for (const width of [320, 390, 430, 1024, 1440]) {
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
    await page.setViewport({ width: 390, height: 900 })
    await page.waitForSelector('#notebook-detail-more')
    if (await page.$eval('[data-testid=move-question-menu]', element => element.getAttribute('aria-expanded') !== 'true')) await page.click('[data-testid=move-question-menu]')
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
