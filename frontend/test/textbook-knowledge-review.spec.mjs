import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../src/', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')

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
  const book = (courseId, name, points) => ({ courseId, courseName: name, gradeId: 7, gradeName: '七年级', subjectId: 1, subjectName: '数学', textbookId: courseId, textbookName: name, counts, chapters: [chapter(points)] })
  const posts = []
  let delayFirstDetail = false
  let sourceVersion = 'v1'
  try {
    const page = await browser.newPage()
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
      } else if (url.pathname.endsWith('/source-file')) return request.respond({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
      else if (request.method() === 'POST' && url.pathname.endsWith('/review')) {
        posts.push(JSON.parse(request.postData()))
        body = { status: posts.at(-1).decision, revision: 5 }
      } else return request.respond({ status: 404, body: 'missing mock' })
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    })
    await page.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await page.waitForFunction(() => document.querySelector('.rich-body')?.textContent.includes('最后一段必须完整显示。'))
    assert.equal(await page.$eval('#review-book', el => el.options.length), 2)
    assert.equal(await page.$eval('.primary', el => el.disabled), true)
    await page.click('.head-actions button:last-child')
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
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('空正文')).click())
    await page.waitForFunction(() => document.querySelector('.reading')?.textContent.includes('正文缺失'))
    assert.equal(await page.$eval('.primary', el => el.disabled), true)
    await page.evaluate(() => [...document.querySelectorAll('.actions button')].find(el => el.textContent.includes('标记有问题')).click())
    assert.equal(posts.length, 1)
    assert.match(await page.$eval('.feedback.error', el => el.textContent), /请写明/)
    await page.setViewport({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    delayFirstDetail = true
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('因式分解')).click())
    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('空正文')).click())
    await new Promise(resolve => setTimeout(resolve, 350))
    assert.match(await page.$eval('.reading', el => el.textContent), /正文缺失/)
    assert.equal(await page.$eval('.primary', el => el.disabled), true)

    const regularPage = await browser.newPage()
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
  } finally {
    await browser.close()
    await server.close()
  }
})
