import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const widths = [320, 390, 430, 1024, 1440]
const root = fileURLToPath(new URL('..', import.meta.url))
const evidence = fileURLToPath(new URL('../../.runtime/v18-ui-evidence', import.meta.url))
const image = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="160" height="90"%3E%3Cpath d="M10 80L80 10L150 80Z" fill="%23dbeafe" stroke="%232563eb" stroke-width="3"/%3E%3C/svg%3E'
function fixture() {
  const point = { knowledgePointRef: 'k1', lessonRef: 'l1', name: '合成知识点', textbookDefinition: '合成教材定义标记，填写（    ）。', definitionSourceSpans: [{ physicalPageNumber: 1 }], figureRefs: ['f1'], aiExplanation: { learningGoal: '合成学习目标', article: 'AI讲解标记。\n\n' + Array.from({ length: 22 }, (_, i) => `合成阅读段落${i + 1}：用于验证长文章滚动与入口可见，不属于教材原文。`).join('\n\n'), sections: [{ title: '应用边界', body: '非重复补充标记' }] } }
  const common = { lessonRef: 'l1', sourceSpans: [{ physicalPageNumber: 1 }], parts: [], options: [], figureRefs: [], knowledgePointRefs: ['k1'], answerKey: null, scoring: { mode: 'unscored', answerKey: null }, reviewState: 'pending_human_review', contextQuestionRefs: [], displayMode: 'structured' }
  const base = { ...common, questionRef: 'base-context', sourceColumn: '前置活动', stem: '递归前置条件标记', sourceSolution: { text: '最深材料答案不可提前显示' } }
  const context = { ...common, questionRef: 'context', contextQuestionRefs: ['base-context'], sourceColumn: '原书材料', stem: '前置条件标记', sourceSolution: { text: '禁止提前展示的材料答案', figureRefs: ['f2'] } }
  const activity = { ...common, questionRef: 'q1', role: 'activity', sourceColumn: '思考与交流', stem: '', parts: [{ partRef: 'p1', text: '独立分问标记，填写（    ）。', subparts: [{ partRef: 'p2', text: '二级分问标记', subparts: [{ partRef: 'p3', text: '三级分问标记' }] }] }], figureRefs: ['f1'], contextQuestionRefs: ['context'], sourceSolution: { text: '活动教材原解标记，填写（    ）。', figureRefs: [] } }
  const example = { ...common, questionRef: 'e1', role: 'example', sourceColumn: '例题', stem: '例题题干标记', figureRefs: ['f1'], sourceSolution: { text: '例题原解标记', figureRefs: ['f2'] } }
  const practice = { ...common, questionRef: 'p1', role: 'exercise', sourceColumn: '思考与练习', stem: '填写（）并说明。', parts: [{ partRef: 'p1-1', text: '第一问正文。' }], originalText: '遗漏前导标记。\n填写（    ）并说明。\n（1）第一问正文。', displayMode: 'original_text' }
  const navigation = { ...common, lessonRef: 'l2', questionRef: 'navigation', role: 'review', sourceColumn: '复习', stem: '导航返回标记' }
  const textbook = { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [{ chapterRef: 'c1', title: '第一章 合成章节', lessons: [{ lessonRef: 'l1', sectionCode: '1-1', title: '合成课节' }, { lessonRef: 'l2', sectionCode: '1-2', title: '合成复习' }] }], figures: [{ figureRef: 'f1', caption: '合成配图（非教材原件）', imageDataUrl: image }, { figureRef: 'f2', caption: '合成原解图', imageDataUrl: image }] }
  const cards = [base, context, activity, example, practice, navigation]
  const contents = [{ contentType: 'PAGE', pageNumber: 1, content: '合成原页第一段\n', metadata: { sourceOnly: true } }, { contentType: 'PAGE', pageNumber: 1, content: '合成原页第二段', metadata: { sourceOnly: true } }, { contentType: 'TEXTBOOK_KNOWLEDGE_POINT', metadata: { structuredKind: 'knowledge_point', knowledgePoint: point } }, ...cards.map(questionCard => ({ contentType: 'TEXTBOOK_QUESTION_CARD', metadata: { structuredKind: 'question_card', questionCard } }))]
  for (const lessonRef of ['l1', 'l2']) for (const role of ['knowledge', 'thinking_exchange', 'worked_example', 'practice']) {
    const refs = lessonRef === 'l2' ? role === 'practice' ? ['navigation'] : [] : ({ knowledge: ['k1'], thinking_exchange: ['q1'], worked_example: ['e1'], practice: ['p1'] })[role]
    contents.push({ contentType: 'TEXTBOOK_LESSON_MODULE', metadata: { lessonRef, lessonModule: { role, nodes: refs.map(entityRef => ({ entityRef })) } } })
  }
  return { textbook, contents }
}
async function noOverflow(page, label) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, label)
}
async function capture(page, name, width) {
  await mkdir(evidence, { recursive: true }); await page.screenshot({ path: join(evidence, `${name}-${width}.png`) })
}
async function tab(page, number) { await page.locator(`nav[aria-label="本节栏目"] button:nth-child(${number})`).click() }
async function literalSpaces(page, selector) {
  return page.$eval(selector, root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode())) {
      const start = node.textContent.indexOf('（    ）')
      if (start < 0) continue
      return [1, 2, 3, 4].every(offset => { const range = document.createRange(); range.setStart(node, start + offset); range.setEnd(node, start + offset + 1); return range.getBoundingClientRect().width > 1 })
    }
    return false
  })
}
function syntheticPdf() {
  const stream = 'BT /F1 18 Tf 20 80 Td (Synthetic textbook page 1) Tj ET'
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`]
  let text = '%PDF-1.4\n'; const offsets = [0]
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(text)); text += `${i + 1} 0 obj\n${body}\nendobj\n` })
  const xref = Buffer.byteLength(text)
  text += `xref\n0 ${offsets.length}\n0000000000 65535 f \n` + offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(text)
}

test('V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 120000 }, async () => {
  const { createServer } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const cacheDir = await mkdtemp(join(tmpdir(), 'textbook-v3-vite-')), data = fixture(), results = []
  const source = `import{createApp,h}from'vue';import ElementPlus from'element-plus';import Reader from'/src/components/textbook/StructuredTextbookReader.vue';import'element-plus/dist/index.css';const makeUrl=URL.createObjectURL;URL.createObjectURL=blob=>{window.__downloadPromise=blob.text();return makeUrl(blob)};HTMLAnchorElement.prototype.click=function(){window.__downloadName=this.download};createApp({render:()=>h(Reader,{...${JSON.stringify(data)},onSourcePage:page=>{window.__openedPage=page}})}).use(ElementPlus).mount('#app')`
  const server = await createServer({ root, cacheDir, configFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), { name: 'native-textbook-fixture', configureServer(s) { s.middlewares.use((req,res,next) => { if (req.url !== '/__textbook') return next(); res.setHeader('Content-Type','text/html');res.end('<div id="app"></div><script type="module" src="/@id/virtual:textbook"></script>') }) }, resolveId(id) { if (id === 'virtual:textbook') return '\0virtual:textbook' }, load(id) { if (id === '\0virtual:textbook') return source } }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message))
    for (const width of widths) {
      await page.setViewport({ width, height: 900 }); await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__textbook`); await page.waitForSelector('.knowledge')
      await noOverflow(page, `knowledge ${width}`); assert.match(await page.$eval('main', el => el.innerText), /AI讲解标记/); assert.match(await page.$eval('main', el => el.innerText), /非重复补充标记/)
      await capture(page, 'component-knowledge', width)
      await page.locator('.knowledge > details > summary').click(); assert.equal(await literalSpaces(page, '.knowledge .original-copy'), true); assert.equal((await page.$$('.knowledge > details > details')).length, 1)
      await page.locator('.knowledge > details > details > summary').click(); assert.match(await page.$eval('.knowledge pre', el => el.innerText), /合成原页第一段\n合成原页第二段/)
      await page.locator('.knowledge > details > details button').click(); assert.equal(await page.evaluate(() => window.__openedPage), 1)
      await tab(page, 2)
      const body = await page.$eval('main', el => el.innerText); assert.match(body, /二级分问标记/); assert.match(body, /三级分问标记/); assert.doesNotMatch(body, /AI讲解标记|活动教材原解标记|前置条件标记/)
      const activitySpaces = await literalSpaces(page, '.textbook-parts')
      await page.locator('.context > summary').click(); await page.locator('.context .context > summary').click()
      assert.match(await page.$eval('main', el => el.innerText), /递归前置条件标记/); assert.doesNotMatch(await page.$eval('main', el => el.innerText), /禁止提前展示的材料答案|最深材料答案不可提前显示/)
      await page.locator('.textbook-question > button.export').click(); const exported = await page.evaluate(async () => JSON.parse(await window.__downloadPromise))
      assert.deepEqual(exported.contextCards.map(card => card.questionRef), ['context', 'base-context']); assert.ok(exported.contextCards.every(card => !('sourceSolution' in card))); assert.equal(await page.evaluate(() => window.__downloadName), 'q1.json'); assert.deepEqual(exported.figures.map(figure => figure.figureRef), ['f1'])
      await page.$$eval('.textbook-question > details > summary', rows => rows.find(row => row.textContent === '查看教材原解').click()); assert.match(await page.$eval('main', el => el.innerText), /活动教材原解标记/); assert.equal(await literalSpaces(page, 'main > section > .textbook-question > details:last-of-type > .copy'), true)
      await page.waitForFunction(() => [...document.querySelectorAll('main .el-image img')].every(img => img.complete && img.naturalWidth > 0)); await noOverflow(page, `activity ${width}`); await capture(page, 'component-activity', width)
      await page.locator('.textbook-question > figure .el-image img').click(); await page.waitForSelector('.el-image-viewer__img', { visible: true })
      await page.waitForFunction(() => document.querySelector('.el-image-viewer__img')?.naturalWidth > 0)
      await page.locator('.el-image-viewer__actions__inner .el-icon:nth-child(2)').click()
      await page.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.el-image-viewer__img')).transform).a > 1)
      await capture(page, 'component-image-zoom', width)
      await page.locator('.el-image-viewer__close').click(); await page.waitForSelector('.el-image-viewer__wrapper', { hidden: true })
      assert.match(await page.$eval('main', el => el.innerText), /独立分问标记/)

      await tab(page, 3); assert.match(await page.$eval('main', el => el.innerText), /例题题干标记/); assert.doesNotMatch(await page.$eval('main', el => el.innerText), /例题原解标记|合成原解图/)
      await page.$$eval('.textbook-question > details > summary', rows => rows.find(row => row.textContent === '查看教材原解').click()); assert.match(await page.$eval('main', el => el.innerText), /例题原解标记/); assert.match(await page.$eval('main', el => el.innerText), /合成原解图/); await page.waitForFunction(() => { const images = [...document.querySelectorAll('main .el-image img')]; return images.length === 2 && images.every(img => img.complete && img.naturalWidth > 0) }); await noOverflow(page, `example ${width}`); await capture(page, 'component-example', width)
      await tab(page, 4)
      const original = await page.$eval('main', el => el.innerText), originalSpaces = await literalSpaces(page, '.textbook-question')
      assert.deepEqual({ activitySpaces, originalSpaces, prefix: original.includes('遗漏前导标记。'), onePart: (original.match(/第一问正文。/g) || []).length }, { activitySpaces: true, originalSpaces: true, prefix: true, onePart: 1 })
      await noOverflow(page, `practice ${width}`); await capture(page, 'component-practice', width)
      await page.locator('aside button:nth-of-type(2)').click(); assert.equal(await page.$eval('main h1', el => el.textContent), '合成复习'); assert.match(await page.$eval('main', el => el.innerText), /导航返回标记/)
      await page.locator('aside button:nth-of-type(1)').click(); assert.match(await page.$eval('main', el => el.innerText), /AI讲解标记/); await noOverflow(page, `navigation ${width}`)
      results.push({ width, modules: 4, nestedContext: true, originalComplete: true, spacesPreserved: true, imageZoomedAndReturned: true, definitionAndSolutionSpacesPreserved: true, navigationReturned: true, overflow: false })
    }
    assert.deepEqual(errors, []); await writeFile(join(evidence, 'component-matrix.json'), JSON.stringify(results, null, 2))
  } finally { await browser?.close(); await server.close(); await rm(cacheDir, { recursive: true, force: true }) }
})

test('knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 120000 }, async () => {
  const { createServer } = await import('vite'), { default: puppeteer } = await import('puppeteer-core')
  const cacheDir = await mkdtemp(join(tmpdir(), 'textbook-v3-page-')), data = fixture(), results = []
  const document = { id: 7001, fileName: '合成七上教材.pdf', fileType: 'pdf', chunkStatus: 2, totalChunks: 1, currentReadyVersionId: 1, structuredTextbookAvailable: true, outlines: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '合成章节', pageStart: 1, sections: [{ sectionNo: '1-1', sectionTitle: '合成课节', pageNumber: 1 }] }] }
  const kb = { id: 63, name: '合成教材库', isActive: 1, subject: { name: '数学' }, grade: { name: '七年级' }, textbook: { name: '合成版本' }, documents: [document], _count: { documents: 1 } }
  const content = { source: 'version_blocks', plainText: '合成来源文本。'.repeat(30), previewText: '合成预览', fileInfo: { ...document, versionRef: 'v18-fixture' }, totalChunks: 1, structuredTextbook: data.textbook, contents: data.contents }
  let browser, server, fileRequests = 0
  try {
    server = await createServer({ root, cacheDir, plugins: [{ name: 'native-textbook-api-fixture', configureServer(s) { s.middlewares.use((req,res,next) => {
      const path = req.url.split('?')[0]; if (!path.startsWith('/api/')) return next()
      if (path === '/api/knowledge-admin/documents/7001/file') { fileRequests++; res.setHeader('Content-Type', 'application/pdf'); res.end(syntheticPdf()); return }
      let response = []
      if (path === '/api/auth/me') response = { activeRole: 'admin_authorized', availableRoles: ['admin_authorized'], permissions: ['knowledge_base:view'] }
      else if (path === '/api/knowledge-admin') response = { list: [kb], total: 1 }
      else if (path === '/api/knowledge-admin/63') response = kb
      else if (path === '/api/knowledge-admin/documents/7001/content') response = content
      else if (path.endsWith('/processing')) response = null
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ code: 200, data: response }))
    }) } }], server: { host: '127.0.0.1', port: 0 } }); await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] }); const page = await browser.newPage(), errors = []
    page.on('pageerror', error => errors.push(error.message)); await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-v18-fixture'))
    for (const width of widths) {
      await page.setViewport({ width, height: 900 }); await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/teacher/knowledge-base`); await page.waitForSelector('.el-table__row')
      const closeNav = await page.$('[aria-label="关闭导航"]'); if (closeNav && await closeNav.isVisible()) await closeNav.click()
      await page.$$eval('.el-table__row button', rows => rows.find(row => row.textContent.trim() === '管理').click()); await page.waitForSelector('#tab-docs'); await page.locator('#tab-outline').click()
      assert.match(await page.$eval('.outline-stats', node => node.innerText), /1.*个目录项/s)
      await noOverflow(page, `textbook browse ${width}`)
      await page.locator('.structured-reading-button').click(); await page.waitForSelector('.structured-reader .knowledge')
      await page.waitForFunction(() => { const node = document.querySelector('.pv-dialog-custom'); if (!node) return false; const style = getComputedStyle(node); return style.opacity === '1' && style.transform === 'none' })
      // Element Plus animates the overlay as well as the dialog. Wait until
      // its real close control wins hit testing before measuring or clicking.
      await page.waitForFunction(() => { const button = document.querySelector('.pv-dialog-custom .el-dialog__headerbtn'); if (!button || button.closest('.el-overlay').getAnimations({ subtree: true }).some(animation => animation.playState === 'running')) return false; const r = button.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })
      await noOverflow(page, `preview ${width}`)
      const scroll = await page.$eval('.pv-body-wrap', node => { node.scrollTop = 0; const before = node.scrollTop; node.scrollTop = 180; return { before, after: node.scrollTop, client: node.clientHeight, full: node.scrollHeight } })
      assert.ok(scroll.full > scroll.client && scroll.after > scroll.before, `actual preview scroll ${width}`)
      const closeState = await page.$eval('.pv-dialog-custom .el-dialog__headerbtn', button => { const r = button.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { accessible: r.top >= 0 && r.bottom <= innerHeight && button.contains(top), rect: r.toJSON(), top: top?.className?.toString() || top?.tagName } })
      if (!closeState.accessible) await capture(page, 'close-failure', width)
      assert.equal(closeState.accessible, true, `uncovered close action ${width}: ${JSON.stringify(closeState)}`)
      await page.$eval('.pv-body-wrap', node => { node.scrollTop = 0 }); await capture(page, 'knowledge-base', width)
      await page.evaluate(() => { const create = URL.createObjectURL; URL.createObjectURL = blob => { if (blob.type === 'application/json') window.__downloadPromise = blob.text(); return create(blob) }; HTMLAnchorElement.prototype.click = function () { window.__downloadName = this.download } })
      await tab(page, 2)
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /三级分问标记/)
      await page.locator('.context > summary').click(); await page.locator('.context .context > summary').click()
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /递归前置条件标记/)
      assert.doesNotMatch(await page.$eval('.structured-reader main', node => node.innerText), /禁止提前展示的材料答案|最深材料答案不可提前显示/)
      await page.locator('.textbook-question > button.export').click()
      const exported = await page.evaluate(async () => JSON.parse(await window.__downloadPromise))
      assert.deepEqual(exported.contextCards.map(card => card.questionRef), ['context', 'base-context'])
      assert.ok(exported.contextCards.every(card => !('sourceSolution' in card)))
      assert.equal(await page.evaluate(() => window.__downloadName), 'q1.json')
      await page.$$eval('.textbook-question > details > summary', rows => rows.find(row => row.textContent === '查看教材原解').click())
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /活动教材原解标记/)
      await noOverflow(page, `page activity ${width}`); await capture(page, 'knowledge-base-activity', width)
      await page.locator('.textbook-question .el-image').click(); await page.waitForSelector('.el-image-viewer__wrapper', { visible: true })
      await page.locator('.el-image-viewer__actions__inner .el-icon:nth-child(2)').click()
      await page.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.el-image-viewer__img')).transform).a > 1)
      await capture(page, 'knowledge-base-image-zoom', width)
      await page.locator('.el-image-viewer__close').click(); await page.waitForSelector('.el-image-viewer__wrapper', { hidden: true })
      await tab(page, 3)
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /例题题干标记/)
      assert.doesNotMatch(await page.$eval('.structured-reader main', node => node.innerText), /例题原解标记/)
      await page.$$eval('.textbook-question > details > summary', rows => rows.find(row => row.textContent === '查看教材原解').click())
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /例题原解标记/)
      await noOverflow(page, `page example ${width}`); await capture(page, 'knowledge-base-example', width)
      await tab(page, 4)
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /遗漏前导标记/)
      assert.equal(await literalSpaces(page, '.textbook-question'), true)
      await noOverflow(page, `page practice ${width}`); await capture(page, 'knowledge-base-practice', width)
      await page.locator('.structured-reader aside button:nth-of-type(2)').click()
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /导航返回标记/)
      await page.locator('.structured-reader aside button:nth-of-type(1)').click()
      assert.match(await page.$eval('.structured-reader main', node => node.innerText), /AI讲解标记/)
      assert.equal(fileRequests, results.length, 'four modules must not preload the original PDF')
      await page.locator('.structured-reader .knowledge > details > summary').click(); await page.locator('.structured-reader .knowledge > details > details > summary').click()
      const originalResponse = page.waitForResponse(response => response.url().endsWith('/knowledge-admin/documents/7001/file'))
      await page.locator('.structured-reader .knowledge > details > details button').click(); assert.equal((await originalResponse).status(), 200)
      await page.waitForSelector('iframe[title="原书 PDF 第 1 页"]', { visible: true }); assert.match(await page.$eval('iframe[title="原书 PDF 第 1 页"]', node => node.src), /^blob:.*#page=1&view=FitH$/)
      await page.waitForFunction(() => { const frame = document.querySelector('iframe[title="原书 PDF 第 1 页"]'), overlay = frame?.closest('.el-overlay'), button = frame?.closest('.el-dialog')?.querySelector('.el-dialog__headerbtn'); if (!overlay || !button || overlay.getAnimations({ subtree: true }).some(animation => animation.playState === 'running')) return false; const r = button.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })
      await noOverflow(page, `source ${width}`); await capture(page, 'knowledge-base-source', width)
      await page.locator('.el-dialog:has(iframe) .el-dialog__headerbtn').click(); await page.waitForSelector('iframe[title="原书 PDF 第 1 页"]', { hidden: true }); assert.match(await page.$eval('.structured-reader', node => node.innerText), /合成知识点/)
      await page.locator('.pv-dialog-custom .el-dialog__headerbtn').click(); await page.waitForSelector('.pv-dialog-custom', { hidden: true }); await page.locator('.back-btn').click(); await page.waitForSelector('.el-table__row'); assert.match(await page.$eval('.el-table__row', node => node.innerText), /合成教材库/)
      results.push({ width, modules: 4, exportedContextClosure: true, imageZoomedAndReturned: true, lessonNavigationReturned: true, scrolled: true, closeUncovered: true, pdfPage: 1, returnedToList: true, overflow: false })
    }
    assert.equal(fileRequests, widths.length); assert.deepEqual(errors, []); await writeFile(join(evidence, 'knowledge-base-matrix.json'), JSON.stringify(results, null, 2))
  } finally { await browser?.close(); await server?.close(); await rm(cacheDir, { recursive: true, force: true }) }
})
