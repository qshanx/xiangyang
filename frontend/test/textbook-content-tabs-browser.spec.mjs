import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const block = (key, role, text, figureKeys = []) => ({ key, role, text, figureKeys, pageNumber: 10, column: '教材正文', state: 'source_checked' })
const fixture = {
  knowledgePoints: [
    { key: 'definition', name: '反比例函数的定义', blockKeys: ['definition', 'activity', 'exercise'], figureKeys: ['point-diagram'] },
    { key: 'expression', name: '确定反比例函数表达式', blockKeys: ['example'], figureKeys: [], aiExplanation: { label: 'AI整理', goal: '求函数表达式', text: '设式、代入、求系数。' } },
  ],
  blocks: [block('definition', 'explanation', '形如 $y=\\frac{k}{x}$（$k\\ne0$）的函数叫反比例函数。', ['whole-page']), block('activity', 'activity', '讨论自变量的范围。'), block('exercise', 'exercise', '判断函数是否为反比例函数。'), block('example', 'example', '已知 x=-3 时 y=4，求函数表达式。'), block('solution', 'solution', '解：k=-12，故 $y=\\frac{-12}{x}$。', ['solution-diagram'])],
  questions: [{ key: 'q', kind: 'example', type: 'calculation', blockKeys: ['example'], knowledgePointKeys: ['expression'], solutionBlockKeys: ['solution'], answerState: 'original_solution' }],
  figures: [
    { key: 'whole-page', caption: 'PDF第10页（整页对照，非精裁图）', pageNumber: 10, labels: [] },
    { key: 'point-diagram', caption: '定义配图', pageNumber: 10, labels: [] },
    { key: 'solution-diagram', caption: '解答配图', pageNumber: 10, labels: [] },
  ],
  teachingThemes: [{ key: 'theme', order: 1, name: '反比例函数', knowledgePointKeys: ['definition', 'expression'] }],
  pagePreviews: [], issues: [],
}

test('content tabs isolate each point, keep original solutions and figures, and support keyboard and mobile reading', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { createServer } = await import('vite')
  const { default: puppeteer } = await import('puppeteer-core')
  const structure = process.env.TEXTBOOK_PREVIEW_MANIFEST
    ? JSON.parse(await readFile(process.env.TEXTBOOK_PREVIEW_MANIFEST, 'utf8')).structureSections[0]
    : fixture
  const source = { bindingDocumentVersionRef: 'local-preview', contentDocumentVersionRef: 'local-preview', manifestHash: 'preview-only', pdfHash: 'preview-only' }
  const counts = { total: 1, pass: 0, problem: 0, pending: 1, needsReReview: 0, missingBody: 0 }
  const book = { courseId: 78, courseName: '九年级上册数学 · 本地内容预览', textbookId: 78, textbookName: '鲁教版五四制', gradeId: 9, gradeName: '九年级', subjectId: 1, subjectName: '数学', counts, chapters: [{ id: 1, title: '第一章 反比例函数', type: 'chapter', knowledgePoints: [], children: [{ id: 2, title: '1-1 反比例函数', type: 'section', knowledgePoints: [{ id: 1464, name: '反比例函数', status: 'pending', bodyState: 'present' }], children: [] }] }] }
  const cacheDir = await mkdtemp(join(tmpdir(), 'xiangyang-tabs-vite-'))
  let server, browser
  const errors = []
  try {
    server = await createServer({ cacheDir, server: { host: '127.0.0.1', port: 0, open: false } })
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'local-fixture-token'))
    await page.setRequestInterception(true)
    page.on('request', async request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let data
      if (url.pathname === '/api/auth/me') data = { activeRole: 'admin_authorized', availableRoles: ['admin_authorized'], permissions: ['course:view', 'course:edit', 'knowledge_base:view'] }
      else if (url.pathname === '/api/courses-admin/textbook-reviews') data = { items: [book], page: 1, total: 1, hasMore: false }
      else if (url.pathname.endsWith('/points/1464')) data = { id: 1464, name: '反比例函数', courseId: 78, chapterId: 2, bodyState: 'present', description: null, sourcePrecision: 'lesson_candidate', path: [], canPass: false, source: { documentVersionRef: 'local-preview', pageNumber: 9 }, review: { status: 'pending', revision: 0 }, structure: { ...structure, source } }
      else return request.respond({ status: 404, body: 'No fixture for this endpoint' })
      await request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/teacher/textbook-knowledge-review?reviewCourse=78&reviewPoint=1464`)
    await page.waitForSelector('[role="tablist"]')
    assert.equal((await page.$$('.structure-source-panel')).length, 0, 'source comparison starts closed')
    assert.equal((await page.$$('.teaching-theme-selector')).length, 0, 'a single theme needs no redundant selector')
    assert.match(await page.$eval('[role="tabpanel"]', el => el.textContent), /反比例函数/)
    assert.equal(await page.$eval('#content-tab-explanation', el => el.getAttribute('aria-selected')), 'true')
    assert.equal((await page.$$('.structure-block figure')).length, 0, 'a whole page is not a teaching diagram')
    if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) assert.match(await page.$eval('.point-figure', el => el.textContent), /定义配图/)
    if (process.env.TEXTBOOK_PREVIEW_SCREENSHOT) await page.screenshot({ path: `${process.env.TEXTBOOK_PREVIEW_SCREENSHOT}-definition.png`, fullPage: true })
    await page.focus('#content-tab-explanation')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => document.activeElement?.id === 'content-tab-activity')
    assert.equal(await page.$eval('#content-tab-activity', el => el.getAttribute('aria-selected')), 'true')
    assert.equal((await page.$$('.structure-block header')).length, structure.blocks.filter(b => b.role === 'activity' && structure.knowledgePoints[0].blockKeys.includes(b.key)).length)
    await page.evaluate(() => [...document.querySelectorAll('.knowledge-outline-item')].find(el => el.textContent.includes('确定反比例函数表达式')).click())
    await page.waitForFunction(() => document.querySelector('#content-tab-explanation')?.getAttribute('aria-selected') === 'true')
    assert.match(await page.$eval('[role="tabpanel"]', el => el.textContent), /AI整理/)
    await page.click('#content-tab-example')
    await page.waitForSelector('.original-solution')
    assert.equal((await page.$$('.structure-block')).length, 1, 'solution is paired, not a second standalone example')
    assert.match(await page.$eval('.original-solution', el => el.textContent), /[−-]12/)
    if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) assert.match(await page.$eval('.original-solution figure', el => el.textContent), /解答配图/)
    if (process.env.TEXTBOOK_PREVIEW_SCREENSHOT) await page.screenshot({ path: `${process.env.TEXTBOOK_PREVIEW_SCREENSHOT}-example.png`, fullPage: true })
    await page.click('#content-tab-original')
    assert.equal((await page.$$('.original-solution')).length, 0, 'original order does not duplicate paired solutions')
    assert.ok((await page.$$('.structure-block')).length >= 2, 'original solution remains readable in original order')
    await page.click('#content-tab-example')
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForFunction(() => document.querySelector('.sidebar')?.getAttribute('aria-hidden') !== null)
    const closeNavigation = await page.$('[aria-label="关闭导航"]')
    if (closeNavigation) await closeNavigation.click()
    await page.waitForFunction(() => document.querySelector('.sidebar')?.getAttribute('aria-hidden') === 'true')
    await page.waitForFunction(() => document.querySelector('.sidebar')?.getBoundingClientRect().right <= 1)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'mobile layout must not overflow')
    assert.ok(await page.$eval('.normalized-body', el => el.getBoundingClientRect().width) > 260, 'mobile text keeps a readable column')
    if (process.env.TEXTBOOK_PREVIEW_SCREENSHOT) await page.screenshot({ path: `${process.env.TEXTBOOK_PREVIEW_SCREENSHOT}-mobile.png`, fullPage: true })
    for (const width of [320, 390, 430, 1024, 1440]) {
      await page.setViewport({ width, height: 844 })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${width}px page must not overflow`)
      assert.ok(await page.$eval('.normalized-body', el => el.getBoundingClientRect().width) > (width <= 430 ? width - 140 : 300), `${width}px readable content column`)
      if (width <= 430) {
        assert.equal(await page.$eval('.mobile-point-select', el => getComputedStyle(el).display), 'flex')
        await page.select('#content-point', structure.knowledgePoints[0].key)
        await page.waitForFunction(() => document.querySelector('#content-tab-explanation')?.getAttribute('aria-selected') === 'true')
        assert.equal((await page.$$('.original-solution')).length, 0, 'switching the point does not leak the old example')
        await page.select('#content-point', structure.knowledgePoints.find(point => point.name === '确定反比例函数表达式').key)
        await page.click('#content-tab-example')
        await page.waitForSelector('.original-solution')
        await page.click('.mobile-tree-toggle')
        assert.equal(await page.$eval('.mobile-tree-toggle', el => el.getAttribute('aria-expanded')), 'true')
        await page.click('.tree .point-button')
        await page.waitForFunction(() => document.querySelector('.mobile-tree-toggle')?.getAttribute('aria-expanded') === 'false')
        await page.waitForSelector('[role="tabpanel"]')
        await page.select('#content-point', structure.knowledgePoints.find(point => point.name === '确定反比例函数表达式').key)
        await page.click('#content-tab-example')
        await page.waitForSelector('.original-solution')
      }
    }
    await page.evaluate(() => [...document.querySelectorAll('.content-actions button')].find(el => el.textContent.includes('原书对照')).click())
    await page.waitForSelector('.structure-source-panel')
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server?.close()
    await rm(cacheDir, { recursive: true, force: true })
  }
})
