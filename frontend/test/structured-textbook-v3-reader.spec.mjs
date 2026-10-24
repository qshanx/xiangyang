import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

test('V3 reader keeps knowledge, activities, nested parts, context and source solutions separate on desktop/mobile', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { createServer } = await import('vite'), { default: vue } = await import('@vitejs/plugin-vue'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/textbook-v3-vite-')
  const point = { knowledgePointRef: 'k1', name: '三角形定义', textbookDefinition: '教材定义标记', definitionSourceSpans: [{ physicalPageNumber: 1 }], figureRefs: [], aiExplanation: { learningGoal: '理解三角形', article: 'AI讲解标记', sections: [{ title: '应用边界', body: '非重复补充标记' }] } }
  const baseContext = { questionRef: 'base-context', sourceColumn: '前置活动', stem: '递归前置条件标记', sourceSpans: [{ physicalPageNumber: 1 }], figureRefs: [], sourceSolution: { text: '最深材料答案不可提前显示' } }
  const context = { questionRef: 'context', contextQuestionRefs: ['base-context'], sourceColumn: '原书材料', stem: '前置条件标记', sourceSpans: [{ physicalPageNumber: 1 }], figureRefs: [], sourceSolution: { text: '禁止提前展示的材料答案' } }
  const card = { questionRef: 'q1', sourceColumn: '思考与交流', stem: '', sourceSpans: [{ physicalPageNumber: 1 }], parts: [{ partRef: 'p1', text: '独立分问标记', subparts: [{ partRef: 'p2', text: '二级分问标记', subparts: [{ partRef: 'p3', text: '三级分问标记' }] }] }], figureRefs: ['f1'], knowledgePointRefs: ['k1'], contextQuestionRefs: ['context'], sourceSolution: { text: '教材原解标记', figureRefs: [] } }
  const textbook = { chapters: [{ chapterRef: 'c1', title: '第一章 三角形', lessons: [{ lessonRef: 'l1', sectionCode: '1-1', title: '认识三角形' }] }], figures: [{ figureRef: 'f1', caption: '原书图形标记', imageDataUrl: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Cpath d="M0 40L20 0L40 40Z"/%3E%3C/svg%3E' }] }
  const contents = [{ contentType: 'PAGE', pageNumber: 1, content: '完整', metadata: { sourceOnly: true } }, { contentType: 'PAGE', pageNumber: 1, content: '原页标记', metadata: { sourceOnly: true } }, { metadata: { structuredKind: 'knowledge_point', knowledgePoint: point } }, ...[baseContext, context, card].map(questionCard => ({ metadata: { structuredKind: 'question_card', questionCard } })), ...['knowledge','thinking_exchange','worked_example','practice'].map(role => ({ metadata: { lessonRef: 'l1', lessonModule: { role, nodes: role === 'knowledge' ? [{ entityRef: 'k1' }] : role === 'thinking_exchange' ? [{ entityRef: 'q1' }] : [] } } }))]
  // Capture the generated file without leaving an OS download alive when
  // this short-lived headless browser closes. The real export handler runs.
  const source = `import {createApp,h} from 'vue';import ElementPlus from 'element-plus';import Reader from '/src/components/textbook/StructuredTextbookReader.vue';import 'element-plus/dist/index.css';const makeUrl=URL.createObjectURL;URL.createObjectURL=blob=>{window.__downloadPromise=blob.text();return makeUrl(blob)};HTMLAnchorElement.prototype.click=function(){window.__downloadName=this.download};createApp({render:()=>h(Reader,{...${JSON.stringify({ textbook, contents })},onSourcePage:page=>{window.__openedPage=page}})}).use(ElementPlus).mount('#app')`
  const server = await createServer({ root, cacheDir, configFile: false, resolve: { alias: { '@': root + '/src' } }, plugins: [vue(), { name: 'native-textbook-fixture', configureServer(s) { s.middlewares.use((req,res,next) => { if (req.url !== '/__textbook') return next(); res.setHeader('Content-Type','text/html');res.end('<div id="app"></div><script type="module" src="/@id/virtual:textbook"></script>') }) }, resolveId(id) { if (id === 'virtual:textbook') return '\0virtual:textbook' }, load(id) { if (id === '\0virtual:textbook') return source } }], server: { host: '127.0.0.1', port: 0 } })
  let browser
  try {
    await server.listen(); browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(), errors = [];page.on('pageerror', e => errors.push(e.message)); await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/__textbook`);await page.waitForSelector('.knowledge')
    for (const width of [1440,390,320]) {
      await page.setViewport({width,height:900}); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true)
    }
    assert.match(await page.$eval('main', el => el.textContent), /AI讲解标记/);assert.match(await page.$eval('main', el => el.textContent), /非重复补充标记/)
    await page.click('.knowledge > details > summary');assert.equal(await page.$$('.knowledge > details > details').then(rows=>rows.length),1)
    await page.click('.knowledge > details > details > summary');assert.match(await page.$eval('.knowledge pre',el=>el.innerText),/完整原页标记/)
    await page.click('.knowledge > details > details button');assert.equal(await page.evaluate(()=>window.__openedPage),1)
    await page.click('nav button:nth-child(2)');await page.waitForSelector('.textbook-question')
    const copy = await page.$eval('main', el => el.innerText);assert.match(copy,/二级分问标记/);assert.match(copy,/三级分问标记/);assert.doesNotMatch(copy,/AI讲解标记|教材原解标记|前置条件标记/)
    await page.click('.context > summary');assert.match(await page.$eval('main',el=>el.innerText),/前置条件标记/);assert.doesNotMatch(await page.$eval('main',el=>el.innerText),/禁止提前展示的材料答案/)
    await page.click('.context .context > summary');assert.match(await page.$eval('main',el=>el.innerText),/递归前置条件标记/);assert.doesNotMatch(await page.$eval('main',el=>el.innerText),/最深材料答案不可提前显示/)
    await page.click('.textbook-question > button.export');const exported=await page.evaluate(async()=>JSON.parse(await window.__downloadPromise));assert.deepEqual(exported.contextCards.map(card=>card.questionRef),['context','base-context']);assert.ok(exported.contextCards.every(card=>!('sourceSolution' in card)));assert.equal(await page.evaluate(()=>window.__downloadName),'q1.json')
    await page.$$eval('.textbook-question > details > summary', els => els.find(el=>el.textContent==='查看教材原解').click());assert.match(await page.$eval('main',el=>el.innerText),/教材原解标记/)
    await page.waitForFunction(()=>[...document.querySelectorAll('.textbook-question .el-image img')].every(img=>img.complete && img.naturalWidth > 0))
    assert.equal(await page.$eval('.textbook-question .el-image img',el=>el.complete && el.naturalWidth > 0),true);assert.deepEqual(errors,[])
  } finally { await browser?.close();await server.close();await rm(cacheDir,{recursive:true,force:true}) }
})

test('knowledge-base V18 preview opens the authorized original PDF in a visible dialog', { skip: !process.env.CHROME_EXECUTABLE_PATH, timeout: 60000 }, async () => {
  const { createServer } = await import('vite'), { default: puppeteer } = await import('puppeteer-core')
  const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = await mkdtemp(tmpdir() + '/textbook-v3-page-')
  const document = { id: 7001, fileName: '合成七上教材.pdf', fileType: 'pdf', chunkStatus: 2, totalChunks: 1, currentReadyVersionId: 1 }
  const kb = { id: 63, name: '合成教材库', isActive: 1, subject: { name: '数学' }, grade: { name: '七年级' }, textbook: { name: '合成版本' }, documents: [document], _count: { documents: 1 } }
  const content = { source: 'version_blocks', plainText: '合成原页', previewText: '合成预览', fileInfo: { ...document, versionRef: 'v18-fixture' }, totalChunks: 1,
    structuredTextbook: { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters: [{ chapterRef: 'c1', title: '第一章', lessons: [{ lessonRef: 'l1', sectionCode: '1-1', title: '定义' }] }], figures: [] },
    contents: [{ contentType: 'PAGE', pageNumber: 1, content: '合成原页', metadata: { sourceOnly: true } }, { metadata: { structuredKind: 'knowledge_point', knowledgePoint: { knowledgePointRef: 'k1', name: '合成知识点', textbookDefinition: '合成定义', definitionSourceSpans: [{ physicalPageNumber: 1 }], figureRefs: [], aiExplanation: { learningGoal: '合成目标', article: '合成讲解' } } } }, { metadata: { lessonRef: 'l1', lessonModule: { role: 'knowledge', nodes: [{ entityRef: 'k1' }] } } }] }
  let browser, server, fileRequests = 0
  try {
    server = await createServer({ root, cacheDir, plugins: [{ name: 'native-textbook-api-fixture', configureServer(s) { s.middlewares.use((req, res, next) => {
      const path = req.url.split('?')[0]
      if (!path.startsWith('/api/')) return next()
      if (path === '/api/knowledge-admin/documents/7001/file') { fileRequests++; res.setHeader('Content-Type', 'application/pdf'); res.end('%PDF-1.4\n%%EOF'); return }
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'admin_authorized', availableRoles: ['admin_authorized'], permissions: ['knowledge_base:view'] }
      else if (path === '/api/knowledge-admin') data = { list: [kb], total: 1 }
      else if (path === '/api/knowledge-admin/63') data = kb
      else if (path === '/api/knowledge-admin/documents/7001/content') data = content
      else if (path === '/api/knowledge-admin/documents/7001/processing') data = null
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ code: 200, data }))
    }) } }], server: { host: '127.0.0.1', port: 0 } }); await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-v18-fixture'))
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/teacher/knowledge-base`)
    await page.waitForSelector('.el-table__row')
    await page.$$eval('.el-table__row button', buttons => buttons.find(button => button.textContent.trim() === '管理').click())
    await page.waitForSelector('#tab-docs'); await page.click('#tab-docs')
    await page.$$eval('.el-table__row button', buttons => buttons.find(button => button.textContent.trim() === '预览').click())
    await page.waitForSelector('.structured-reader .knowledge > details > summary')
    await page.waitForFunction(() => { const dialog = document.querySelector('.pv-dialog-custom'); if (!dialog) return false; const style = getComputedStyle(dialog); return style.opacity === '1' && style.transform === 'none' })
    await page.locator('.structured-reader .knowledge > details > summary').click()
    await page.locator('.structured-reader .knowledge > details > details > summary').click()
    const originalResponse = page.waitForResponse(response => response.url().endsWith('/knowledge-admin/documents/7001/file'))
    await page.locator('.structured-reader .knowledge > details > details button').click()
    assert.equal((await originalResponse).status(), 200)
    await page.waitForSelector('iframe[title="原书 PDF 第 1 页"]', { visible: true })
    assert.equal(fileRequests, 1)
    assert.match(await page.$eval('iframe[title="原书 PDF 第 1 页"]', frame => frame.src), /^blob:.*#page=1&view=FitH$/)
    assert.equal(await page.$eval('iframe[title="原书 PDF 第 1 页"]', frame => frame.closest('[role="dialog"]').getBoundingClientRect().height > 100), true)
    assert.match(await page.$eval('.structured-reader', node => node.innerText), /合成知识点/)
  } finally { await browser?.close(); await server?.close(); await rm(cacheDir, { recursive: true, force: true }) }
})
