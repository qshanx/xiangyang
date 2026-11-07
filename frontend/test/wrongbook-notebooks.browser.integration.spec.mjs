import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.TEST_BASE_URL
test('旧整页错题可用原图进入逐题核对，保留原记录并复用整理批次', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 120000 }, async t => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64')
    for (const { width, theme } of [...[320, 390, 430, 1024, 1440].map(width => ({ width, theme: 'garden' })), ...[390, 1440].map(width => ({ width, theme: 'smart-blue' }))]) {
      const page = await browser.newPage(), writes = [], errors = []
      let failRepairImage = false, pauseRepairImage = false, pausedImageRequest
      const batch = { id: 'repair-batch', revision: 1, contractVersion: 2, acquisitionStatus: 'collecting', decisionRevision: 1, mode: 'collect', collectionStyle: 'batch', targetNotebookId: 1, status: 'draft', pages: [], candidates: [] }
      await page.setViewport({ width, height: 900 }); await page.evaluateOnNewDocument(theme => { localStorage.setItem('xy-token', 'split-fixture'); localStorage.setItem('xy-student-style-theme', theme) }, theme)
      await page.setRequestInterception(true); page.on('pageerror', error => errors.push(error.message))
      page.on('request', request => {
        const path = new URL(request.url()).pathname
        if (!path.startsWith('/api/')) return void request.continue()
        if (path.endsWith('/source-image') && pauseRepairImage) { pausedImageRequest = request; return }
        if (path.endsWith('/source-image') && failRepairImage) return void request.respond({ status: 503, contentType: 'application/json', body: '{}' })
        if (path.endsWith('/source-image') || path.endsWith('/thumbnail') || path.endsWith('/image')) return void request.respond({ status: 200, contentType: 'image/png', body: image })
        const reply = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
        if (request.method() !== 'GET') writes.push({ path, method: request.method(), body: request.headers()['content-type']?.includes('application/json') ? JSON.parse(request.postData()) : null })
        if (path === '/api/auth/me') return void reply({ activeRole: 'student', availableRoles: ['student'] })
        if (path === '/api/student/wrong-question-notebooks') return void reply([{ id: 1, name: '数学', count: 1 }])
        if (path === '/api/student/wrong-questions') return void reply([{ id: 1, questionId: 1, notebookId: 1, hasSourceImage: true, title: '计算（每小题10分）\n(1) 1+1\n(2) 2+2', knowledgePoints: [], wrongCount: 1, resolved: false }])
        if (path.endsWith('/batches') && request.method() === 'POST') return void reply(batch)
        if (path.endsWith('/repair-batch/pages') && request.method() === 'POST') { batch.pages = [{ id: 'page-1', order: 0, width: 1, height: 1 }]; batch.revision++; return void reply({ ...batch, uploadedPageId: batch.pages.at(-1).id }) }
        if (path.endsWith('/repair-batch')) return void reply(batch)
        if (path.endsWith('/draft')) return void reply(null)
        if (path.endsWith('/drafts')) return void reply({ items: [], nextOffset: null })
        return void reply([])
      })
      await page.goto(base + '/student/wrong-book?book=list&status=pending')
      await page.waitForSelector('.question-row', { visible: true }); await page.click('.question-row')
      await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
      await page.waitForFunction(() => { const drawer = document.querySelector('[aria-label="查看错题"]'); const box = drawer?.getBoundingClientRect(); return box && box.left >= -1 && box.right <= innerWidth + 1 })
      const split = await page.$('[aria-label="查看错题"] button:not([disabled])::-p-text(按小题重新整理)')
      assert.ok(split)
      if (process.env.CORE_CI_ARTIFACTS) { await mkdir(process.env.CORE_CI_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.CORE_CI_ARTIFACTS, `wrongbook-split-${theme}-${width}.png`) }) }
      if (width === 1024) {
        failRepairImage = true; await split.click()
        await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="查看错题"] [role=alert]')].some(node => node.textContent.includes('原记录和学习历史未改变')))
        assert.equal(writes.filter(write => write.path.endsWith('/batches')).length, 0, '原图读取失败时不创建整理批次')
        failRepairImage = false
      }
      await split.click()
      try { await page.waitForFunction(() => location.pathname === '/student/photo-study' && location.search.includes('repair-batch'), { timeout: 10000 }) }
      catch (error) { throw new Error(`width=${width} url=${page.url()} writes=${JSON.stringify(writes)} alert=${await page.$$eval('[role=alert]', nodes => nodes.map(node => node.textContent))}: ${error}`) }
      assert.equal(writes.filter(write => write.path.endsWith('/batches')).length, 1)
      assert.equal(writes.find(write => write.path.endsWith('/batches')).body.requestId, 'split-old-1-1')
      assert.equal(writes.filter(write => write.path.endsWith('/pages')).length, 1)
      assert.equal(writes.some(write => /wrong-questions.*(DELETE|PATCH)/.test(`${write.path} ${write.method}`)), false)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
      if (width === 1440) {
        page.on('dialog', dialog => void dialog.accept())
        await page.goto(base + '/student/wrong-book?book=list&status=pending')
        await page.waitForSelector('.question-row', { visible: true }); await page.click('.question-row')
        await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
        await page.click('[aria-label="查看错题"] button:not([disabled])::-p-text(按小题重新整理)')
        await page.waitForFunction(() => location.pathname === '/student/photo-study' && location.search.includes('repair-batch'))
        assert.equal(writes.filter(write => write.path.endsWith('/batches')).length, 2)
        assert.equal(writes.filter(write => write.path.endsWith('/pages')).length, 1, '重新进入复用已保存的原图')
      }
      if (width === 430) {
        page.on('dialog', dialog => void dialog.accept())
        await page.goto(base + '/student/wrong-book?book=list&status=pending')
        await page.waitForSelector('.question-row', { visible: true }); await page.click('.question-row')
        await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
        const before = writes.length
        pauseRepairImage = true
        await page.click('[aria-label="查看错题"] button:not([disabled])::-p-text(按小题重新整理)')
        while (!pausedImageRequest) await new Promise(resolve => setTimeout(resolve, 20))
        await page.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('auth').logout())
        const returned = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/source-image'))
        await pausedImageRequest.respond({ status: 200, contentType: 'image/png', body: image })
        await returned
        await page.waitForFunction(() => !document.querySelector('[aria-label="查看错题"] button[disabled]'))
        assert.equal(writes.length, before, '原图响应迟到时身份已退出，不能创建批次或上传图片')
        t.diagnostic('身份退出后释放原图响应：无新增批次或上传')
      }
      assert.deepEqual(errors, []); await page.close()
    }
  } finally { await browser.close() }
})
test('题卡两端显示真实知识点，手机两列桌面自适应，点题仍看原详情', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'mobile-tags-fixture'))
    const source = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64')
    let tags = { labels: ['三角形全等的判定', '垂线'], status: 'matched', revision: 1 }, recognitionFailed = false
    const imageRequests = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) return void request.continue()
      if (path.endsWith('/source-image') || path.endsWith('/thumbnail')) { imageRequests.push(path); return void request.respond({ status: 200, contentType: 'image/png', body: source }) }
      if (path.includes('/knowledge-tags')) {
        if (path.endsWith('/recognize')) {
          if (!recognitionFailed) { recognitionFailed = true; return void request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '知识点识别暂未完成，原标签已保留' }) }) }
          tags = { labels: ['因式分解'], status: 'matched', revision: tags.revision + 1 }
        } else if (request.method() === 'PATCH') tags = { labels: JSON.parse(request.postData()).labels, status: 'pending', revision: tags.revision + 1 }
        return void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data: tags }) })
      }
      const data = path === '/api/auth/me' ? { activeRole: 'student', availableRoles: ['student'] }
        : path === '/api/student/wrong-question-notebooks' ? [{ id: 1, name: '数学', count: 3 }]
        : path === '/api/student/wrong-questions' ? [
          { id: 1, questionId: 1, notebookId: 1, hasSourceImage: true, title: '上传的原题（请查看图片）', knowledgePoints: ['三角形全等的判定', '垂线'], knowledgePointStatus: 'matched', wrongCount: 1 },
          { id: 2, questionId: 2, notebookId: 1, hasSourceImage: false, title: '分解因式：x²-6x+9', options: [{ label: 'A', content: '(x-3)²' }], knowledgePoints: ['完全平方公式'], knowledgePointStatus: 'pending', wrongCount: 1 },
          { id: 3, questionId: 3, notebookId: 1, hasSourceImage: false, title: '计算 2+3', knowledgePoints: [], wrongCount: 1 },
        ].map(question => ({ ...question, resolved: false })) : []
      void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    for (const width of [320, 390, 430, 1024, 1440, 1920]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(base + '/student/wrong-book?book=list&status=pending')
      await page.waitForSelector('.question-row', { visible: true })
      await page.waitForSelector('.question-thumbnail img', { visible: true })
      const rects = await page.$$eval('.question-row', rows => rows.slice(0, 2).map(row => { const r = row.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right } }))
      assert.equal(rects[0].top, rects[1].top, '两张卡片并排')
      assert.ok(rects[0].right <= rects[1].left, '卡片不重叠')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      assert.doesNotMatch(await page.$eval('.question-row', el => el.innerText), /上传的原题/)
      assert.match(await page.$eval('.question-row', el => el.innerText), /三角形全等的判定/)
      assert.match(await page.$eval('.question-row:nth-child(2)', el => el.innerText), /待确认/)
      assert.match(await page.$eval('.question-row:nth-child(2) .card-preview', el => el.innerText), /\(x-3\)²/)
      assert.equal(await page.$eval('.question-row:nth-child(3) .card-knowledge-tags', el => el.textContent.trim()), '', '无标签不伪造知识点')
      const cardLayout = await page.$eval('.question-row', el => {
        const preview = el.querySelector('.card-preview').getBoundingClientRect(), tags = el.querySelector('.card-knowledge-tags').getBoundingClientRect()
        return { tagsTop: tags.top, previewBottom: preview.bottom, height: el.getBoundingClientRect().height, columns: getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length }
      })
      assert.ok(cardLayout.tagsTop >= cardLayout.previewBottom, '标签位于内容底部，不覆盖题目')
      assert.ok(cardLayout.height < 460, '图片不撑大题卡')
      assert.equal(cardLayout.columns, width >= 1440 ? 3 : 2)
      if (width === 1920) {
        const layout = await page.$eval('.wrongbook-page', element => {
          const page = element.getBoundingClientRect(), body = element.parentElement.getBoundingClientRect()
          return { width: page.width, left: page.left - body.left, right: body.right - page.right }
        })
        assert.equal(layout.width, 1140, '电脑宽屏列表沿用服务器原有宽度和留白')
        assert.equal(layout.left, layout.right, '保留居中布局和两侧安全留白')
      }
      if (process.env.CORE_CI_ARTIFACTS) {
        await mkdir(process.env.CORE_CI_ARTIFACTS, { recursive: true })
        await page.screenshot({ path: join(process.env.CORE_CI_ARTIFACTS, `wrongbook-cards-${width}.png`), fullPage: true })
      }
    }
    assert.ok(imageRequests.some(path => path.endsWith('/thumbnail')), '列表必须请求小尺寸预览')
    assert.equal(imageRequests.filter(path => path.endsWith('/source-image')).length, 0, '浏览列表不能下载详情原图')
    await page.setViewport({ width: 390, height: 844 })
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', { visible: true })
    await page.waitForFunction(() => document.querySelector('[aria-label="查看错题"] img'))
    assert.ok(imageRequests.some(path => path.endsWith('/source-image')), '打开详情仍能查看清晰原图')
    assert.ok(await page.$('[data-testid=learn-question]'), '详情仍保留原来的学习入口')
    assert.equal(await page.$('.notebook-analysis'), null, '无答案与解析的题不渲染解析折叠行')
    await page.click('.knowledge-fold > summary')
    await page.waitForSelector('.knowledge-fold[open]', { visible: true })
    await page.waitForSelector('[data-testid=edit-knowledge-tags]', { visible: true })
    await page.waitForFunction(() => document.querySelector('[data-testid=edit-knowledge-tags]')?.disabled === false)
    await page.click('[data-testid=edit-knowledge-tags]')
    await page.waitForSelector('[aria-label="编辑知识点标签"]', { visible: true })
    await page.$eval('[aria-label="编辑知识点标签"]', element => { element.value = ''; element.dispatchEvent(new Event('input', { bubbles: true })) })
    await page.type('[aria-label="编辑知识点标签"]', '完全平方公式')
    await page.click('[data-testid=save-knowledge-tags]')
    await page.waitForFunction(() => document.querySelector('.knowledge-tag-editor')?.innerText.includes('待确认'))
    assert.deepEqual(tags.labels, ['完全平方公式'])
    await page.click('[data-testid=recognize-knowledge-tags]')
    await page.waitForSelector('.knowledge-tag-editor [role=alert]')
    assert.deepEqual(tags.labels, ['完全平方公式'], '失败没有清空原标签')
    await page.click('[data-testid=recognize-knowledge-tags]')
    await page.waitForFunction(() => document.querySelector('.knowledge-tag-editor')?.innerText.includes('因式分解'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  } finally { await browser.close() }
})

test('一个下拉框选择与搜索错题本，搜索不改变题目范围，底部新建，两端无溢出', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'picker-fixture'))
    const books = [{ id: 1, name: '数学', count: 1 }, { id: 2, name: '英语', count: 1 }]
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      if (path === '/api/student/wrong-question-notebooks') {
        if (r.method() === 'POST') { data = { id: 3, name: JSON.parse(r.postData()).name, count: 0 }; books.push(data) }
        else data = books
      }
      if (path === '/api/student/wrong-questions') data = [1, 2].map(id => ({ id, questionId: id, notebookId: id, subject: id === 1 ? '数学' : '英语', title: id === 1 ? '计算加法' : '填写单词', resolved: false, wrongCount: 1, knowledgePoints: [] }))
      void r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    const picker = '.notebook-picker input[role=combobox]'
    for (const width of [1440, 390, 320]) {
      await page.setViewport({ width, height: 900 })
      await page.goto(`${base}/student/wrong-book?book=list&status=all`)
      await page.waitForSelector(picker, { visible: true })
      await page.waitForFunction(() => document.querySelectorAll('.question-row').length === 2)
      assert.doesNotMatch(await page.$eval('.question-list', e => e.textContent), /\d+ 道错题|最近收录在前/, '列表不重复显示数量与不可操作的排序提示')
      assert.deepEqual(await page.$$eval('.statuses button', es => es.map(e => e.textContent.trim())), ['待订正 2', '已订正 0', '收藏题 0', '全部 2'], '保留错题状态数量并区分收藏题')
      assert.equal(await page.$eval('.question-list', e => e.firstElementChild.classList.contains('question-row')), true, '卡片前没有标题占位')
      assert.equal(await page.$('.advanced-filters'), null)
      assert.equal(await page.$('.mobile-search-row'), null)
      await page.click(picker)
      await page.type(picker, '英语')
      await page.waitForFunction(() => [...document.querySelectorAll('.wrongbook-picker-menu [role=option]')].filter(e => e.getBoundingClientRect().height).length === 2)
      assert.deepEqual(await page.$$eval('.wrongbook-picker-menu [role=option]', es => es.filter(e => e.getBoundingClientRect().height).map(e => e.textContent.trim())), ['英语（学科）', '英语（个人本）'], '先显示自动学科聚合，个人本在独立分组且明确标记')
      assert.equal(await page.$$eval('.question-row', es => es.length), 2, '只搜索选项，不筛题')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => new URL(location.href).searchParams.get('notebook') === '2')
      await page.waitForFunction(() => document.querySelectorAll('.question-row').length === 1)
      assert.match(await page.$eval('.question-row', e => e.textContent), /填写单词/)
      await page.click(picker)
      await page.type(picker, '没有这个本')
      await page.waitForSelector('.wrongbook-picker-menu .el-select-dropdown__empty', { visible: true })
      await page.keyboard.press('Escape')
      assert.equal(new URL(page.url()).searchParams.get('notebook'), '2')
      await page.click(picker)
      await page.waitForSelector('.wrongbook-picker-menu [data-testid=create-notebook-option]', { visible: true })
      await page.waitForFunction(() => !document.querySelector('.wrongbook-picker-menu[class*="enter-active"]'))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      const bounds = await page.$eval('.wrongbook-picker-menu', e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right } })
      assert.ok(bounds.left >= 0 && bounds.right <= width, '弹层不超出屏幕')
      if (process.env.PICKER_ARTIFACTS) { await mkdir(process.env.PICKER_ARTIFACTS, { recursive: true }); await page.screenshot({ path: join(process.env.PICKER_ARTIFACTS, `picker-${width}.png`) }) }
      await page.click('[data-testid=create-notebook-option]')
      await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
      await page.click('.el-dialog .actions button:first-child')
      await page.waitForSelector('.el-dialog', { hidden: true })
      assert.equal(new URL(page.url()).searchParams.get('notebook'), '2')
    }
    await page.click(picker)
    await page.waitForSelector('[data-testid=create-notebook-option]', { visible: true })
    await page.waitForFunction(() => {
      const option = document.querySelector('[data-testid=create-notebook-option]')
      const menu = option?.closest('.wrongbook-picker-menu')
      if (!option || !menu || menu.getAnimations().some(animation => animation.playState === 'running')) return false
      const rect = option.getBoundingClientRect()
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return target === option || option.contains(target)
    })
    await page.click('[data-testid=create-notebook-option]')
    await page.waitForSelector('[aria-label="错题本名称"]', { visible: true })
    await page.type('[aria-label="错题本名称"]', '期末复习')
    await page.click('[data-testid=create-notebook-submit]')
    await page.waitForFunction(() => new URL(location.href).searchParams.get('notebook') === '3')
    assert.match(await page.$eval('.notebook-picker', e => e.textContent), /期末复习/)
  } finally { await browser.close() }
})
test('手机新建本保留失败输入，刷新后按本查看，点题先详情再学习', { skip: !base || !process.env.CHROME_EXECUTABLE_PATH, timeout: 45000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({width:390,height:844})
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'notebook-test'))
    const books = [{id:1,name:'数学',count:1}]
    let questionBookId = 1
    let fail = true
    await page.setRequestInterception(true)
    page.on('request', r => {
      const path = new URL(r.url()).pathname
      if (!path.startsWith('/api/')) return void r.continue()
      let data = []
      if (path === '/api/auth/me') data = {activeRole:'student',availableRoles:['student']}
      if (path === '/api/student/wrong-question-notebooks') {
        if (r.method() === 'POST') {
          if (fail) { fail = false; return void r.respond({status:503,contentType:'application/json',body:JSON.stringify({message:'暂时无法创建，请重试'})}) }
          data = {id:2,name:JSON.parse(r.postData()).name,count:0}; books.push(data)
        } else data = books
      }
      if (path === '/api/student/wrong-question-notebooks/2/questions') {
        assert.deepEqual(JSON.parse(r.postData()).wrongQuestionIds, [12])
        questionBookId = 2; books[0].count = 0; books[1].count = 1; data = books[1]
      }
      if (path === '/api/student/wrong-questions') data = [{id:12,questionId:12,notebookId:questionBookId,subject:'数学',title:'计算 2 + 3',correctAnswer:'5',analysis:'先算加法：2 + 3 = 5。',resolved:false,wrongCount:1}]
      void r.respond({status:200,contentType:'application/json',body:JSON.stringify({code:200,data})})
    })
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('[aria-label="新建错题本"]', {visible:true})
    await page.click('[aria-label="新建错题本"]')
    await page.type('[aria-label="错题本名称"]', '分数专项')
    await page.click('[data-testid="create-notebook-submit"]')
    await page.waitForSelector('[data-testid="notebook-error"]')
    assert.equal(await page.$eval('[aria-label="错题本名称"]', e => e.value), '分数专项')
    await page.click('[data-testid="create-notebook-submit"]')
    await page.waitForFunction(() => location.search.includes('notebook=2'))
    await page.waitForSelector('.list-empty', {visible:true})
    await page.reload()
    await page.waitForSelector('.list-empty', {visible:true})
    assert.match(await page.$eval('.mobile-list-heading', e => e.textContent), /分数专项/)
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('[data-notebook-id="1"]', {visible:true})
    await page.click('[data-notebook-id="1"]')
    await page.waitForSelector('.question-row', {visible:true})
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    assert.equal(new URL(page.url()).pathname, '/student/wrong-book')
    await page.click('[data-testid="move-question-menu"]')
    await page.focus('[aria-label="移入错题本"]')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '更多' && document.activeElement?.getAttribute('aria-expanded') === 'false')
    await page.keyboard.press('Escape')
    await page.waitForSelector('[aria-label="查看错题"]', {hidden:true})
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.click('.question-row')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    await page.click('[data-testid="move-question-menu"]')
    await page.select('[aria-label="移入错题本"]', '2')
    await page.click('[data-testid="move-question-submit"]')
    await page.waitForFunction(() => document.querySelector('[data-testid="question-notebook"]')?.textContent.includes('分数专项'))
    await page.click('[aria-label="关闭错题详情"]')
    await page.waitForSelector('[aria-label="查看错题"]', {hidden:true})
    await page.waitForFunction(() => !Array.from(document.querySelectorAll('.el-overlay')).some(e => getComputedStyle(e).display !== 'none'))
    await page.waitForSelector('.list-empty', {visible:true})
    await page.click('.mobile-list-heading button')
    await page.waitForSelector('[data-notebook-id="2"]', {visible:true})
    await page.click('[data-notebook-id="2"]')
    await page.waitForSelector('.question-row', {visible:true})
    await page.click('.question-row')
    await page.waitForSelector('[data-testid="learn-question"]', {visible:true})
    for (const width of [320,390,430,768,1024,1440]) {
      await page.setViewport({width,height:844})
      await page.waitForFunction(() => !!document.querySelector('[data-testid="learn-question"]')?.closest('.el-drawer__footer') === (innerWidth <= 768))
      await page.waitForFunction(() => {const r = document.querySelector('.notebook-detail-drawer').getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && (innerWidth > 768 || r.left <= 1)})
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px 无横向溢出`)
      assert.equal(await page.$eval('[data-testid="learn-question"]', e => e.getBoundingClientRect().height >= 44), true)
      assert.equal(await page.$eval('[data-testid="learn-question"]', e => !!e.closest('.el-drawer__footer')), width <= 768)
      assert.equal(await page.$eval('.notebook-analysis', e => e.open), false, '答案解析默认收起')
    }
    await page.setViewport({width:390,height:844})
    await page.waitForFunction(() => {const r = document.querySelector('.notebook-detail-drawer').getBoundingClientRect(); return r.left >= -1 && r.left <= 1 && r.right <= innerWidth + 1})
    if (process.env.MOBILE_RELEASE_ARTIFACTS) {
      await mkdir(process.env.MOBILE_RELEASE_ARTIFACTS, {recursive:true})
      await page.screenshot({path:join(process.env.MOBILE_RELEASE_ARTIFACTS, 'notebook-question-detail.png')})
    }
    await page.click('[data-testid="learn-question"]')
    await page.waitForFunction(() => location.pathname === '/student/ai-teacher/wrong-question/12')
    await page.waitForSelector('.page-status[role=alert]')
    await page.click('.coach-header button')
    await page.waitForSelector('[aria-label="查看错题"]', {visible:true})
    assert.match(page.url(), /notebook=2/)
  } finally { await browser.close() }
})
