import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../src/', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
// Valid one-page PDF fixture, so focus can include Chrome's native PDF controls.
const sourcePdf = Buffer.from('JVBERi0xLjcKJYGBgYEKCjYgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAxMTUKPj4Kc3RyZWFtCnicHYpBCgJBDATv/YqcBTGTnSQzIB4WXDx4EfIBkVUUPSji+41SUNBFPzEGmH68Lljt5vtnfl9Px6Vzb7Wxt05FKM6QSrFH+V8LCZMoUzyw1mrqzauJTcko7JLFrKc912CTa7bBdENxQyywDRzwBd+PGyMKZW5kc3RyZWFtCmVuZG9iagoKNyAwIG9iago8PAovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvT2JqU3RtCi9OIDUKL0ZpcnN0IDI2Ci9MZW5ndGggMzU4Cj4+CnN0cmVhbQp4nNVS30vDMBB+z19xj/ogSdOuP2QMtrVVkKFsgqL4kLVhVEYibSrzv/cu7Rx7EJ+lfCR3913ypfcFIEBCFEEISQoRTEIJE0iCAKZTxh+/PjTwB7XTHeN3Td3BK3IErOGN8aXtjYOAzWbsxF0qp/Z2x4YmCIh8ZDy0tu4r3cK0LMpSiEQIEUeIWAiZ47pEZAiJMdZkintEEo3AXBIKEc6xVg6Ik6GH6p47GfsLXJEbEycfuFE6xD/30l3FcIb8S082Y3xl61w5DRf5tRQyDkgmCRIvl/g7Wq2c/b+P8/oba3594dmcabw05FaTB/yU+Vp3tm8rHDvxSosV2tzq/ad2TaWuEpGlqDNJM/TYaAz+fL9915WnUlgc3M3GkYYhQbmVrhu1sAd0n8AP9XigB+fGWEeu9H40DtVQFI8ePZNMghjf9FvnQ0oGjC9Up73Uk04UYSpbN2YH/Kkxc9M1xwSd+A3ossW5CmVuZHN0cmVhbQplbmRvYmoKCjggMCBvYmoKPDwKL1NpemUgOQovUm9vdCAyIDAgUgovSW5mbyAzIDAgUgovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvWFJlZgovTGVuZ3RoIDQwCi9XIFsgMSAyIDIgXQovSW5kZXggWyAwIDkgXQo+PgpzdHJlYW0KeJwVxLERACAMA7G3wx0t4zMUOyVYhYBusyEpOVVa4oB4P18YYcoDrwplbmRzdHJlYW0KZW5kb2JqCgpzdGFydHhyZWYKNjY0CiUlRU9G', 'base64')

test('management route and menu are restricted to authorized administrators', () => {
  const routes = read('router/index.ts')
  const menu = read('layout/TeacherLayout.vue')
  const guard = read('router/guard.ts')
  assert.match(routes, /path: 'textbook-knowledge-review'[\s\S]*?roles: \['admin_super', 'admin_authorized'\]/)
  assert.match(menu, /v-if="canReviewTextbookKnowledge"[^>]*href="router\.resolve\('\/teacher\/textbook-knowledge-review'\)/)
  assert.match(guard, /to\.matched\.every\(/)
})

test('page renders the exact description safely and explains missing content and source', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /renderRichMarkdown\(detail\.value\.description/)
  assert.match(page, /v-html="renderedDescription"/)
  assert.match(page, /正文缺失/)
  assert.match(page, /sourceReason/)
  assert.match(page, /source_file_missing/)
  assert.match(page, /overflow-x:\s*auto/)
  assert.doesNotMatch(page, /\.slice\([^\n]*description|description\.slice\(/)
})

test('all textbook pages and recursive chapter points are available', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /while \(hasMore\)/)
  assert.match(page, /chapter\.children/)
  assert.match(page, /chapter\.knowledgePoints/)
  assert.match(page, /id="review-grade"/)
  assert.match(page, /id="review-subject"/)
  assert.match(page, /gradeOptions/)
  assert.match(page, /subjectOptions/)
})

test('source confirmation, review revision, and stale request guards are explicit', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /responseType: 'blob'/)
  assert.match(page, /source-file/)
  assert.match(page, /URL\.revokeObjectURL/)
  assert.match(page, /confirmedBindingId/)
  assert.match(page, /expectedRevision:\s*detail\.value\.review\.revision/)
  assert.match(page, /note\.value\.trim\(\)/)
  assert.match(page, /detailRequestId/)
  assert.match(page, /sourceRequestId/)
  assert.match(page, /expectedVersionRef/)
  assert.match(page, /selectionEpoch/)
  assert.match(page, /trapSourceFocus/)
})

test('browser reads every book page and full body, then confirms the current source before saving', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { createServer } = await import('vite')
  const { default: puppeteer } = await import('puppeteer-core')
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, open: false } })
  await server.listen()
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
  const point = (id, name, bodyState = 'present') => ({ id, parentId: 1, name, sortOrder: id, status: 'pending', bodyState })
  const chapter = points => ({ id: 1, parentId: null, title: '第一章', type: 'chapter', sortOrder: 1, knowledgePoints: [], children: [{ id: 2, parentId: 1, title: '第一节', type: 'section', sortOrder: 1, knowledgePoints: points, children: [] }] })
  const counts = { total: 2, pass: 0, problem: 0, pending: 2, needsReReview: 0, missingBody: 1 }
  const book = (courseId, name, points) => ({ courseId, courseName: name, gradeId: courseId === 1 ? 7 : 8, gradeName: courseId === 1 ? '七年级' : '八年级', subjectId: courseId === 1 ? 1 : 2, subjectName: courseId === 1 ? '数学' : '英语', textbookId: courseId, textbookName: name, counts, chapters: [chapter(points)] })
  const posts = []
  let delayFirstDetail = false
  let sourceVersion = 'v1'
  let sourceQuery = ''
  let delayNextPost = false
  let releaseDelayedPost
  let signalPostStarted
  const postStarted = new Promise(resolve => { signalPostStarted = resolve })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'test-token'))
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let body
      if (url.pathname === '/api/auth/me') body = { activeRole: 'admin_authorized', availableRoles: ['admin_authorized'], permissions: ['course:view', 'course:edit', 'knowledge_base:view'] }
      else if (url.pathname === '/api/courses-admin/textbook-reviews') {
        const first = url.searchParams.get('page') === '1'
        body = { page: first ? 1 : 2, pageSize: 20, total: 2, hasMore: first, items: [first ? book(1, '数学上册', [point(101, '因式分解'), point(102, '空正文', 'missing')]) : book(2, '英语上册', [])] }
      } else if (url.pathname === '/api/courses-admin/textbook-reviews/points/101') {
        if (delayFirstDetail) await new Promise(resolve => setTimeout(resolve, 250))
        body = { id: 101, name: '因式分解', courseId: 1, chapterId: 2, path: [{ id: 1, title: '第一章', type: 'chapter' }, { id: 2, title: '第一节', type: 'section' }], description: '# 概念\n\n前文。\n\n最后一段必须完整显示。', bodyState: 'present', sourcePrecision: 'lesson_candidate', sourceReason: null, source: { bindingId: sourceVersion === 'v1' ? 33 : 44, documentId: 8, documentVersionId: 9, documentVersionRef: sourceVersion, sectionVersionRef: 's1', pageNumber: null }, canPass: true, review: { status: 'pending', revision: sourceVersion === 'v1' ? 4 : 5, reviewedAt: null } }
      } else if (url.pathname === '/api/courses-admin/textbook-reviews/points/102') {
        body = { id: 102, name: '空正文', courseId: 1, chapterId: 2, path: [], description: null, bodyState: 'missing', sourcePrecision: 'missing', sourceReason: 'source_file_missing', source: null, canPass: false, review: { status: 'pending', revision: 0, reviewedAt: null } }
      } else if (url.pathname.endsWith('/source-file')) {
        sourceQuery = url.searchParams.get('expectedVersionRef')
        return request.respond({ status: 200, contentType: 'application/pdf', body: sourcePdf })
      }
      else if (request.method() === 'POST' && url.pathname.endsWith('/review')) {
        posts.push(JSON.parse(request.postData()))
        if (delayNextPost) {
          signalPostStarted()
          await new Promise(resolve => { releaseDelayedPost = resolve })
          delayNextPost = false
        }
        body = { status: posts.at(-1).decision, revision: 5 }
      } else return request.respond({ status: 404, body: 'missing mock' })
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, message: '操作成功', data: body, timestamp: '2026-09-29T00:00:00.000Z' }) })
    })
    await page.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await page.waitForFunction(() => document.querySelector('.rich-body')?.textContent.includes('最后一段必须完整显示。'))
    const layout = await page.evaluate(() => {
      const topbar = document.querySelector('.page-topbar').getBoundingClientRect()
      const workspace = document.querySelector('.workspace').getBoundingClientRect()
      return { topbarHeight: topbar.height, gap: workspace.top - topbar.bottom }
    })
    assert.ok(layout.topbarHeight <= 44, `桌面标题和筛选应在紧凑的一行：${JSON.stringify(layout)}`)
    assert.ok(layout.gap <= 12, `工作区应紧接筛选栏：${JSON.stringify(layout)}`)
    assert.equal(await page.$eval('#review-grade', el => el.options.length), 3)
    assert.equal(await page.$eval('#review-subject', el => el.options.length), 3)
    assert.equal(await page.$eval('#review-book', el => el.options.length), 2)
    await page.select('#review-grade', '8')
    assert.equal(await page.$eval('#review-book', el => el.options.length), 1)
    await page.select('#review-grade', '7')
    await page.select('#review-subject', '1')
    assert.equal(await page.$eval('#review-book', el => el.options.length), 1)
    await page.waitForFunction(() => document.querySelector('.rich-body')?.textContent.includes('最后一段必须完整显示。'))
    assert.equal(await page.$eval('.primary', el => el.disabled), true)
    await page.click('.head-actions button:last-child')
    await page.waitForSelector('.source-frame')
    assert.equal(sourceQuery, 'v1')
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-close')), true)
    await page.waitForFunction(() => !document.querySelector('.source-confirm input')?.disabled)
    await page.keyboard.press('Tab')
    assert.equal(await page.$eval('.source-frame', el => el.tabIndex), 0, 'PDF 阅读区应进入键盘顺序')
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-frame')), true, 'Tab 应从关闭按钮进入 PDF 阅读区')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Tab')
    await page.keyboard.up('Shift')
    // A loaded native PDF may have its own toolbar tab stops inside the iframe.
    // Every reverse step must remain in the modal and eventually reach Close.
    for (let step = 0; step < 24 && !await page.evaluate(() => document.activeElement?.classList.contains('source-close')); step++) {
      assert.equal(await page.evaluate(() => document.querySelector('.source-mask')?.contains(document.activeElement)), true, 'PDF 内部导航不能把焦点带出弹窗')
      await page.keyboard.down('Shift')
      await page.keyboard.press('Tab')
      await page.keyboard.up('Shift')
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
    }
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-close')), true, '有限次反向 Tab 必须从 PDF 返回关闭按钮')
    await page.evaluate(() => document.querySelector('.focus-return').focus())
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-close')), true, '阅读区后的焦点哨兵应回到弹窗开头')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Tab')
    await page.keyboard.up('Shift')
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-frame')), true, '反向 Tab 应在弹窗内回到 PDF')
    await page.evaluate(() => document.querySelector('.source-close').focus())
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('.source-mask'))
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('source-trigger')), true)
    await page.click('.source-trigger')
    await page.waitForSelector('.source-frame')
    await page.click('.drawer-head button')
    await page.waitForFunction(() => !document.querySelector('.source-confirm input')?.disabled)
    await page.click('.source-confirm input')
    assert.equal(await page.$eval('.primary', el => el.disabled), false)
    await page.click('.primary')
    await page.waitForFunction(() => document.querySelector('.feedback')?.textContent.includes('已保存'))
    assert.deepEqual(posts[0], { decision: 'pass', note: '', expectedRevision: 4, confirmedBindingId: 33 })
    sourceVersion = 'v2'
    await page.click('.head-actions button:first-child')
    await page.waitForFunction(() => document.querySelector('.source-status')?.textContent.includes('v2'))
    assert.equal(await page.$eval('.source-confirm input', el => el.checked || !el.disabled), false, '刷新到新来源后旧确认不能复用')
    assert.equal(await page.$eval('.primary', el => el.disabled), true)

    delayFirstDetail = false
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('因式分解')).click())
    await page.waitForFunction(() => document.querySelector('.rich-body')?.textContent.includes('最后一段必须完整显示。'))
    await page.type('#review-note', '旧请求的备注')
    delayNextPost = true
    await page.evaluate(() => [...document.querySelectorAll('.actions button')].find(el => el.textContent.includes('标记有问题')).click())
    await postStarted
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('空正文')).click())
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('因式分解')).click())
    await page.waitForFunction(() => document.querySelector('.rich-body')?.textContent.includes('最后一段必须完整显示。'))
    await page.type('#review-note', '新选择的备注')
    releaseDelayedPost()
    await new Promise(resolve => setTimeout(resolve, 250))
    assert.equal(await page.$eval('#review-note', el => el.value), '新选择的备注')
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('空正文')).click())
    await page.waitForFunction(() => document.querySelector('.reading')?.textContent.includes('正文缺失'))
    assert.equal(await page.$eval('.primary', el => el.disabled), true)
    await page.evaluate(() => [...document.querySelectorAll('.actions button')].find(el => el.textContent.includes('标记有问题')).click())
    assert.equal(posts.length, 2)
    assert.match(await page.$eval('.feedback.error', el => el.textContent), /请写明/)
    await page.setViewport({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    delayFirstDetail = true
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('因式分解')).click())
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('空正文')).click())
    await new Promise(resolve => setTimeout(resolve, 350))
    assert.match(await page.$eval('.reading', el => el.textContent), /正文缺失/)
    assert.equal(await page.$eval('.primary', el => el.disabled), true)

    const deniedContext = await browser.createBrowserContext()
    const deniedPage = await deniedContext.newPage()
    await deniedPage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'test-token'))
    await deniedPage.setRequestInterception(true)
    deniedPage.on('request', request => {
      const pathname = new URL(request.url()).pathname
      if (pathname === '/api/auth/me') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ activeRole: 'admin_authorized', availableRoles: ['admin_authorized'] }) })
      if (pathname === '/api/courses-admin/textbook-reviews') return request.respond({ status: 403, contentType: 'application/json', body: '{}' })
      return request.continue()
    })
    await deniedPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await deniedPage.waitForSelector('.notice.error')
    assert.match(await deniedPage.$eval('.notice.error', el => el.textContent), /缺少教材读取权限（HTTP 403）/)
    assert.equal(await deniedPage.$('.workspace'), null, '列表失败时不应展示空白的章节与正文面板')

    const regularContext = await browser.createBrowserContext()
    const regularPage = await regularContext.newPage()
    await regularPage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'test-token'))
    await regularPage.setRequestInterception(true)
    regularPage.on('request', request => {
      if (new URL(request.url()).pathname === '/api/auth/me') {
        return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ activeRole: 'admin_regular', availableRoles: ['admin_regular'] }) })
      }
      if (new URL(request.url()).pathname.startsWith('/api/')) return request.respond({ status: 200, contentType: 'application/json', body: '{}' })
      return request.continue()
    })
    await regularPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await regularPage.waitForFunction(() => ['/teacher/dashboard', '/teacher/management'].includes(location.pathname))
    assert.equal(await regularPage.$('a[href="/teacher/textbook-knowledge-review"]'), null)

    async function visitAs(role, path, expectedPath) {
      const roleContext = await browser.createBrowserContext()
      const rolePage = await roleContext.newPage()
      await rolePage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'test-token'))
      await rolePage.setRequestInterception(true)
      rolePage.on('request', request => {
        const pathname = new URL(request.url()).pathname
        if (pathname === '/api/auth/me') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ activeRole: role, availableRoles: [role] }) })
        if (pathname.startsWith('/api/')) return request.respond({ status: 200, contentType: 'application/json', body: '{}' })
        return request.continue()
      })
      await rolePage.goto(`${server.resolvedUrls.local[0]}${path.slice(1)}`)
      await rolePage.waitForFunction(expected => location.pathname === expected, {}, expectedPath)
      await new Promise(resolve => setTimeout(resolve, 150))
      assert.equal(new URL(rolePage.url()).pathname, expectedPath)
      await roleContext.close()
    }
    await visitAs('admin_regular', '/teacher/dashboard', '/teacher/dashboard') // 仅父路由限制：合法
    await visitAs('student', '/teacher/dashboard', '/student/dashboard') // 仅父路由限制：拒绝
    await visitAs('admin_regular', '/vocabulary-preview', '/vocabulary-preview') // 仅子路由限制：合法
    await visitAs('student', '/vocabulary-preview', '/student/dashboard') // 仅子路由限制：拒绝
  } finally {
    await browser.close()
    await server.close()
  }
})
