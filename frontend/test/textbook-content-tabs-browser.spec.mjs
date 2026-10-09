import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const block = (key, role, text, figureKeys = []) => ({ key, role, text, figureKeys, pageNumber: 10, column: '教材正文', state: 'source_checked' })
const fixture = {
  knowledgePoints: [
    { key: 'definition', name: '反比例函数的定义', blockKeys: ['definition', 'activity', 'exercise'], figureKeys: ['point-diagram'] },
    { key: 'domain', name: '自变量取值范围', blockKeys: ['domain'], figureKeys: [] },
    { key: 'expression', name: '确定反比例函数表达式', blockKeys: ['solution', 'expression-note'], figureKeys: [], aiExplanation: { label: 'AI整理', goal: '求函数表达式', text: '设式、代入、求系数。' } },
  ],
  blocks: [block('definition', 'explanation', '形如 $y=\\frac{k}{x}$（$k\\ne0$）的函数叫反比例函数。', ['whole-page']), block('activity', 'activity', '讨论自变量的范围。'), block('exercise', 'exercise', '判断函数是否为反比例函数。'), block('domain', 'explanation', '自变量不能为零。'), block('example-start', 'example', '题目条件（合成多段题干）：设 y 与 x 满足反比例关系。', ['shared-diagram']), block('example', 'example', '已知 x=-3 时 y=4，求函数表达式。', ['shared-diagram']), block('solution', 'solution', '解：k=-12，故 $y=\\frac{-12}{x}$。', ['shared-diagram', 'solution-diagram'])],
  questions: [{ key: 'q', kind: 'example', type: 'calculation', blockKeys: ['example-start', 'example'], parts: [{ key: 'q:1', label: '1', text: '写出函数表达式。' }, { key: 'q:2', label: '2', text: '求给定自变量时的函数值。' }], knowledgePointKeys: [], figureKeys: ['question-only', 'shared-diagram'], solutionBlockKeys: ['solution'], answerState: 'original_solution' }],
  figures: [
    { key: 'whole-page', kind: 'page_preview', caption: 'PDF第10页（整页对照，非精裁图）', pageNumber: 10, labels: [] },
    { key: 'question-only', kind: 'crop', caption: '题目专属配图', pageNumber: 10, labels: [] },
    { key: 'shared-diagram', kind: 'crop', caption: '共享配图', pageNumber: 10, labels: [] },
    { key: 'point-diagram', kind: 'crop', caption: '整页中裁出的定义配图', pageNumber: 10, labels: [] },
    { key: 'solution-diagram', caption: '解答配图', pageNumber: 10, labels: [] },
  ],
  teachingThemes: [{ key: 'theme', order: 1, name: '反比例函数', knowledgePointKeys: ['definition', 'domain', 'expression'] }],
  pagePreviews: [], issues: [],
}
fixture.blocks.find(block => block.key === 'example').pageNumber = 11
fixture.blocks.find(block => block.key === 'example').sourcePages = [11, 12]
fixture.blocks.find(block => block.key === 'solution').pageNumber = 12
fixture.blocks.find(block => block.key === 'solution').sourceText = 'Synthetic original solution OCR record.'
fixture.blocks.find(block => block.key === 'solution').sourceEditorialIssues = ['Synthetic editorial correction retained.']
fixture.blocks.push({ ...block('expression-note', 'explanation', 'Synthetic expression knowledge explanation.'), pageNumber: 13 })
fixture.pagePreviews = [10, 11, 12, 13].map(pageNumber => ({ pageNumber, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' }))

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
  async function assertThemeFocus(page, selector) {
    await page.keyboard.press('Tab')
    await page.focus(selector)
    assert.ok(await page.$eval(selector, el => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--color-focus-ring)'
      el.parentElement.append(probe)
      const style = getComputedStyle(el)
      const valid = el.matches(':focus-visible') && style.outlineStyle === 'solid'
        && parseFloat(style.outlineWidth) >= 2 && style.outlineColor === getComputedStyle(probe).color
      probe.remove()
      return valid
    }), 'keyboard reading actions use the current theme focus ring')
  }
  async function chooseMobilePoint(page, key) {
    const label = key ? structure.knowledgePoints.find(point => point.key === key).name : '本节全部知识点'
    await page.click('.mobile-point-select .el-select')
    await page.waitForFunction(label => [...document.querySelectorAll('.el-select-dropdown__item')].some(item => item.getBoundingClientRect().width && item.textContent.trim() === label), {}, label)
    await page.evaluate(label => [...document.querySelectorAll('.el-select-dropdown__item')].find(item => item.getBoundingClientRect().width && item.textContent.trim() === label).click(), label)
    await page.waitForFunction(label => document.querySelector('.structured-head h3')?.textContent.trim() === (label === '本节全部知识点' ? '教材内容结构' : label), {}, label)
    await page.waitForFunction(() => [...document.querySelectorAll('.el-select-dropdown')].every(dropdown => dropdown.getBoundingClientRect().width === 0))
  }
  try {
    server = await createServer({ cacheDir, server: { host: '127.0.0.1', port: 0, open: false, fs: { allow: [process.cwd(), await realpath(new URL('../node_modules', import.meta.url))] } } })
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
      else if (url.pathname.endsWith('/structured-source-file')) return request.respond({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF' })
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
    if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) {
      await assertThemeFocus(page, '.point-figure .el-button')
      await page.click('.point-figure button')
      await page.waitForSelector('.source-frame')
      await assertThemeFocus(page, '.source-close')
      await page.click('.source-close')
      await page.waitForFunction(() => document.activeElement?.classList.contains('source-trigger'))
      assert.equal((await page.$$('.structure-source-panel')).length, 0, 'missing-image PDF fallback restores focus even with the comparison panel unmounted')
    }
    if (process.env.TEXTBOOK_PREVIEW_SCREENSHOT) await page.screenshot({ path: `${process.env.TEXTBOOK_PREVIEW_SCREENSHOT}-definition.png`, fullPage: true })
    await page.focus('#content-tab-explanation')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => document.activeElement?.id === 'content-tab-activity')
    assert.equal(await page.$eval('#content-tab-activity', el => el.getAttribute('aria-selected')), 'true')
    assert.equal((await page.$$('.structure-block header')).length, process.env.TEXTBOOK_PREVIEW_MANIFEST ? 6 : 1, 'activities remain reachable through declared question relations with only two core point references')
    await page.evaluate(() => [...document.querySelectorAll('.knowledge-outline-item')].find(el => el.textContent.includes('确定反比例函数表达式')).click())
    await page.waitForFunction(() => document.querySelector('#content-tab-explanation')?.getAttribute('aria-selected') === 'true')
    assert.match(await page.$eval('[role="tabpanel"]', el => el.textContent), /AI整理/)
    await page.click('.source-trigger')
    await assertThemeFocus(page, '.source-trigger')
    await assertThemeFocus(page, '.source-pdf-trigger')
    await assertThemeFocus(page, '.source-page-list button')
    await assertThemeFocus(page, '.source-record > summary')
    await assertThemeFocus(page, '[role="tabpanel"]')
    await assertThemeFocus(page, '.source-block-select [role="combobox"]')
    await page.keyboard.press('Escape')
    if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) {
      assert.match(await page.$eval('.source-location', el => el.textContent), /原书物理页：13/, 'knowledge explanation must not default to the example answer on page 12')
      await page.click('.source-block-select .el-select')
      await page.waitForFunction(() => [...document.querySelectorAll('.el-select-dropdown__item')].some(item => item.getBoundingClientRect().width))
      const options = await page.$$eval('.el-select-dropdown__item', items => items.filter(item => item.getBoundingClientRect().width).map(item => item.textContent))
      assert.equal(options.length, 1)
      assert.ok(options.every(text => text.includes('知识讲解') && text.includes('13')), 'other module answers cannot leak into the source selector')
      await page.keyboard.press('Escape')
    } else {
      await page.click('.source-block-select .el-select')
      await page.waitForFunction(() => [...document.querySelectorAll('.el-select-dropdown__item')].some(item => item.getBoundingClientRect().width))
      const options = await page.$$eval('.el-select-dropdown__item', items => items.filter(item => item.getBoundingClientRect().width).map(item => item.textContent))
      assert.equal(options.length, 2, 'an AI-only explanation exposes its two declared original basis blocks')
      assert.ok(options.every(text => !text.includes('探究活动') && !text.includes('练习')))
      await page.keyboard.press('Escape')
    }
    await page.click('.source-trigger')
    await page.click('#content-tab-example')
    await page.waitForSelector('.original-solution')
    assert.equal((await page.$$('.structure-block')).length, process.env.TEXTBOOK_PREVIEW_MANIFEST ? 1 : 2, 'solution is paired after the whole question, not rendered as a standalone example')
    assert.equal((await page.$$('.original-solution')).length, 1, 'a multi-block question gets one answer')
    assert.match(await page.$eval('.original-solution', el => el.textContent), /[−-]12/)
    if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) {
      await assertThemeFocus(page, '.structure-block > figure .el-button')
      await assertThemeFocus(page, '.question-relation figure .el-button')
      await assertThemeFocus(page, '.original-solution figure .el-button')
      assert.ok(await page.$eval('.original-solution .katex-mathml', el => el.getBoundingClientRect().width <= 1), 'accessible MathML must not duplicate the visible formula')
      assert.ok(await page.$eval('.original-solution .katex-html', el => el.getBoundingClientRect().width > 1), 'the typeset original formula remains visible')
      assert.match(await page.$eval('.original-solution figure', el => el.textContent), /解答配图/)
      assert.equal(await page.$$eval('.structure-block figure', elements => elements.filter(el => el.textContent.includes('共享配图')).length), 1)
      assert.equal(await page.$$eval('.question-relation figure', elements => elements.filter(el => el.textContent.includes('题目专属配图')).length), 1)
      assert.equal(await page.$eval('.structure-block:last-child .original-solution', el => Boolean(el)), true)
    }
    const example = structure.questions.find(question => question.kind === 'example' && question.answerState === 'original_solution')
    assert.ok(example?.parts?.length, 'original example subquestions are declared')
    if (example?.parts?.length) {
      await page.click('.question-relation details > summary')
      for (const part of example.parts) assert.ok((await page.$eval('.question-relation', el => el.textContent)).replace(/\s/g, '').includes(part.text.replace(/\s/g, '')), 'every original subquestion remains readable')
    }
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
      if (process.env.TEXTBOOK_UI_VISUALS_DIR) {
        await page.evaluate(() => { const root = document.querySelector('.content-body'); if (root) root.scrollTop = 0; else window.scrollTo(0, 0) })
        const masked = Boolean(process.env.TEXTBOOK_PREVIEW_MANIFEST)
        const maskStyle = masked ? await page.addStyleTag({ content: '.rich-body, .question-relation, .structure-block img, .point-figure img, .original-solution img { position:relative !important; } .rich-body::after, .question-relation::after { content:"教材内容已遮蔽"; position:absolute; inset:0; background:#e5e7eb; color:#475569; font:12px sans-serif; padding:4px; z-index:5; } .structure-block img, .point-figure img, .original-solution img { visibility:hidden !important; }' }) : null
        await page.screenshot({ path: join(process.env.TEXTBOOK_UI_VISUALS_DIR, `${masked ? 'masked' : 'mock'}-tabs-${width}.png`), fullPage: true })
        await page.$eval('.original-solution', el => el.scrollIntoView({ block: 'center' }))
        const tabs = await page.$eval('[role="tablist"]', el => { const rect = el.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom } })
        assert.ok(tabs.top >= 0 && tabs.bottom <= 844, 'module tabs remain available while reading the original solution')
        await page.screenshot({ path: join(process.env.TEXTBOOK_UI_VISUALS_DIR, `${masked ? 'masked' : 'mock'}-tabs-${width}-scrolled.png`) })
        await page.evaluate(() => { const root = document.querySelector('.content-body'); if (root) root.scrollTop = 0; else window.scrollTo(0, 0) })
        if (maskStyle) await maskStyle.evaluate(style => style.remove())
      }
      if (width <= 430) {
        assert.equal(await page.$eval('.mobile-point-select', el => getComputedStyle(el).display), 'flex')
        await assertThemeFocus(page, '.mobile-tree-toggle')
        await chooseMobilePoint(page, structure.knowledgePoints[0].key)
        await page.waitForFunction(() => document.querySelector('#content-tab-explanation')?.getAttribute('aria-selected') === 'true')
        assert.equal((await page.$$('.original-solution')).length, 0, 'switching the point does not leak the old example')
        await chooseMobilePoint(page, structure.knowledgePoints.find(point => point.name === '确定反比例函数表达式').key)
        await page.click('#content-tab-example')
        await page.waitForSelector('.original-solution')
        await page.click('.mobile-tree-toggle')
        assert.equal(await page.$eval('.mobile-tree-toggle', el => el.getAttribute('aria-expanded')), 'true')
        await page.click('.tree .point-button')
        await page.waitForFunction(() => document.querySelector('.mobile-tree-toggle')?.getAttribute('aria-expanded') === 'false')
        await page.waitForSelector('[role="tabpanel"]')
        await chooseMobilePoint(page, structure.knowledgePoints.find(point => point.name === '确定反比例函数表达式').key)
        await page.click('#content-tab-example')
        await page.waitForSelector('.original-solution')
      }
    }
    if (process.env.TEXTBOOK_PREVIEW_MANIFEST) {
      assert.deepEqual(structure.pagePreviews.map(page => page.pageNumber), [9, 10, 11, 12])
      assert.ok(structure.pagePreviews.every(page => page.imageData?.startsWith('data:image/png;base64,')))
      await page.evaluate(() => [...document.querySelectorAll('.knowledge-outline-item')].find(el => el.textContent.includes('自变量取值范围')).click())
      await page.waitForFunction(() => document.querySelector('#content-tab-explanation')?.getAttribute('aria-selected') === 'true')
      assert.match(await page.$eval('[role="tabpanel"]', el => el.textContent), /不能为零/)
      assert.equal((await page.$$('.original-solution')).length, 0)
      await page.evaluate(() => [...document.querySelectorAll('.knowledge-outline-item')].find(el => el.textContent.includes('反比例函数的定义')).click())
      await page.click('#content-tab-exercise')
      await page.waitForSelector('.structure-block')
      const expectedKeys = new Set(structure.questions.filter(question => question.knowledgePointKeys.includes(structure.knowledgePoints[0].key)).flatMap(question => question.blockKeys))
      const expectedExercises = structure.blocks.filter(block => block.role === 'exercise' && expectedKeys.has(block.key))
      assert.equal(expectedExercises.length, 6, 'the fixed first-section manifest keeps all six definition exercises')
      assert.equal((await page.$$('.structure-block')).length, expectedExercises.length)
      const visibleText = await page.$eval('[role="tabpanel"]', el => el.textContent.replace(/\s/g, ''))
      for (const block of expectedExercises) {
        const firstLine = block.text.split('\n').find(line => line.trim() && !line.startsWith('|')).replace(/^(?:#+|\d+[.、])\s*/, '').replace(/\s/g, '')
        assert.ok(visibleText.includes(firstLine), 'exercise beginning remains readable without summarizing it away')
        const lastLine = block.text.split('\n').filter(line => line.trim() && !line.startsWith('|')).at(-1).replace(/^(?:#+|\d+[.、])\s*/, '').replace(/\s/g, '')
        assert.ok(visibleText.includes(lastLine), 'exercise ending is retained')
      }
    }
    await page.evaluate(() => [...document.querySelectorAll('.knowledge-outline-item')].find(el => el.textContent.includes('确定反比例函数表达式')).click())
    await page.click('#content-tab-example')
    for (const width of [320, 390, 430, 1024, 1440]) {
      await page.setViewport({ width, height: 844 })
      assert.equal((await page.$$('.block-provenance')).length, 0, 'each source/solution must not introduce its own provenance toggle')
      assert.equal((await page.$$('.candidate-state')).length, 1, 'candidate state is shown once')
      assert.equal((await page.$$('.source-trigger')).length, 1, 'one source-comparison entry serves the reader')
      assert.doesNotMatch(await page.$eval('[role="tabpanel"]', el => el.textContent), /AI答案未生成|关系待人工确认|规范清单/)
      await page.$eval('.original-solution', el => el.click())
      await page.click('.source-trigger')
      await page.waitForSelector('.source-record')
      const solution = structure.blocks.find(block => block.role === 'solution')
      assert.ok((await page.$eval('.source-location', el => el.textContent)).includes(String(solution.pageNumber)), 'source comparison follows the currently selected original solution')
      await page.$eval('.source-record', el => { el.open = true })
      if (!process.env.TEXTBOOK_PREVIEW_MANIFEST) {
        assert.match(await page.$eval('.ocr-source', el => el.textContent), /Synthetic original solution OCR/)
        assert.match(await page.$eval('.source-editorial-issues', el => el.textContent), /Synthetic editorial correction/)
      }
      await page.click('.source-block-select .el-select')
      await page.waitForFunction(() => [...document.querySelectorAll('.el-select-dropdown__item')].some(item => item.getBoundingClientRect().width && item.textContent.includes('· 例题 ·')))
      const exampleBlock = structure.blocks.filter(block => block.role === 'example').at(-1)
      const expectedPages = exampleBlock.sourcePages || [exampleBlock.pageNumber]
      await page.evaluate(pages => [...document.querySelectorAll('.el-select-dropdown__item')].find(item => item.getBoundingClientRect().width && item.textContent.includes('· 例题 ·') && item.textContent.replace(/\s/g, '').includes(`第${pages.join('、')}页`)).click(), expectedPages)
      await page.waitForFunction(() => [...document.querySelectorAll('.el-select-dropdown')].every(dropdown => dropdown.getBoundingClientRect().width === 0))
      const pageButtons = await page.$$eval('.source-page-list button', elements => elements.map(el => el.textContent.trim()))
      assert.deepEqual(pageButtons, expectedPages.map(pageNumber => `第 ${pageNumber} 页`), 'all cross-page source locations are preserved')
      const lastPage = expectedPages.at(-1)
      await page.evaluate(lastPage => [...document.querySelectorAll('.source-page-list button')].find(el => el.textContent.trim() === `第 ${lastPage} 页`).click(), lastPage)
      assert.match(await page.$eval('.structure-source-panel img', el => el.alt), new RegExp(`第 ${lastPage} 页`))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${width}px open comparison must not overflow`)
      assert.ok(await page.$eval('.normalized-body', el => el.getBoundingClientRect().width) > (width <= 430 ? width - 140 : 300), 'source comparison leaves a readable body')
      if (process.env.TEXTBOOK_UI_VISUALS_DIR) {
        const masked = Boolean(process.env.TEXTBOOK_PREVIEW_MANIFEST)
        const style = masked ? await page.addStyleTag({ content: '.rich-body, .question-relation { position:relative !important; } .rich-body::after, .question-relation::after { content:"教材内容已遮蔽"; position:absolute; inset:0; background:#e5e7eb; color:#475569; font:12px sans-serif; padding:4px; z-index:5; } .structured-content img { visibility:hidden !important; } .source-record { position:relative !important; } .source-record::after { content:"Source records masked"; position:absolute; inset:20px 0 0; background:#e5e7eb; color:#475569; font:12px sans-serif; z-index:6; }' }) : null
        await page.screenshot({ path: join(process.env.TEXTBOOK_UI_VISUALS_DIR, `${masked ? 'masked' : 'mock'}-tabs-${width}-source.png`), fullPage: true })
        if (style) await style.evaluate(el => el.remove())
      }
      if (process.env.TEXTBOOK_PREVIEW_SCREENSHOT && [390, 1440].includes(width)) await page.screenshot({ path: `${process.env.TEXTBOOK_PREVIEW_SCREENSHOT}-source-${width}.png`, fullPage: true })
      await page.click('.source-trigger')
      await page.waitForFunction(() => !document.querySelector('.structure-source-panel'))
      assert.equal(await page.$eval('#content-tab-example', el => el.getAttribute('aria-selected')), 'true', 'closing comparison keeps the current content tab')
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server?.close()
    await rm(cacheDir, { recursive: true, force: true })
  }
})
