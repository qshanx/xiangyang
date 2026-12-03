import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'

const viewports = [1024, 1440]
const sourcePdf = Buffer.from('%PDF-1.7\n% Grade 9 review fixture\n')
const versionedDocument = {
  id: 7001,
  fileName: '九年级上册数学已发布教材.pdf',
  fileType: 'pdf',
  chunkStatus: 2,
  totalChunks: 138,
  createdAt: '2026-10-08T00:00:00.000Z',
}
const versionedPreviewText = Array.from({ length: 64 }, (_, index) => `第 ${index + 1} 段合成教材正文：已发布版本只能阅读，新的教材内容应通过审核导入生成下一版本。`).join('\n\n')

function response(data) {
  return JSON.stringify({ code: 200, message: '操作成功', data, timestamp: '2026-10-08T00:00:00.000Z' })
}

function noHorizontalOverflow(layout, label) {
  assert.ok(
    layout.scrollWidth <= layout.viewportWidth + 1,
    `${label} 横向溢出：scrollWidth=${layout.scrollWidth}, viewport=${layout.viewportWidth}`,
  )
}

async function assertViewportFits(page, label) {
  noHorizontalOverflow(await page.evaluate(() => ({
    scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    viewportWidth: window.innerWidth,
  })), label)
}

async function clickTextButton(page, container, text) {
  const handle = await page.evaluateHandle(({ containerSelector, label }) => {
    const container = document.querySelector(containerSelector)
    return [...(container?.querySelectorAll('button') || [])]
      .find(button => button.textContent?.trim() === label) || null
  }, { containerSelector: container, label: text })
  const button = handle.asElement()
  assert.ok(button, `missing button: ${text}`)
  await button.click()
}

test('Grade 9 reviewable textbook entry and ordinary body warning stay usable at release widths', {
  skip: !process.env.CHROME_EXECUTABLE_PATH,
  timeout: 60000,
}, async () => {
  const { createServer } = await import('vite')
  const { default: puppeteer } = await import('puppeteer-core')
  const cacheDir = process.env.VITE_CACHE_DIR || await mkdtemp(join(tmpdir(), 'xiangyang-grade9-review-vite-'))
  const ownsCacheDir = !process.env.VITE_CACHE_DIR
  const runDir = await mkdtemp(join(tmpdir(), 'xiangyang-grade9-review-files-'))
  const screenshotDir = process.env.GRADE9_TEXTBOOK_UI_SCREENSHOTS
  const evidencePath = process.env.GRADE9_TEXTBOOK_UI_EVIDENCE
  const screenshotEvidence = []
  const mobileNavigation = []
  const checks = []
  const pdfPath = join(runDir, 'grade9-review.pdf')
  const manifestPath = join(runDir, 'grade9-review-manifest.json')
  const tocPath = join(runDir, 'synthetic-toc.json')
  const pdfWorkflowRequests = []
  let server
  let browser
  let managementContext
  let reviewContext

  const knowledgeBase = (id, subject) => ({
    id,
    name: `九年级上册${subject}待复核教材`,
    subject: { id: subject === '数学' ? 1 : 2, name: subject },
    grade: { id: 9, name: '九年级' },
    textbook: { id: subject === '数学' ? 901 : 902, name: `鲁教版（五四学制）九年级上册${subject}` },
    isActive: 1,
    totalChunks: 0,
    documents: id === 70 ? [versionedDocument] : [],
    instructions: [],
    createdAt: '2026-10-08T00:00:00.000Z',
    updatedAt: '2026-10-08T00:00:00.000Z',
  })
  const point = (id, name) => ({ id, parentId: id - 1, name, sortOrder: 1, status: 'pending', bodyState: 'present' })
  const book = (courseId, subject, pointId) => ({
    courseId,
    courseName: `九年级上册${subject}课程`,
    gradeId: 9,
    gradeName: '九年级',
    subjectId: subject === '数学' ? 1 : 2,
    subjectName: subject,
    textbookId: subject === '数学' ? 901 : 902,
    textbookName: `鲁教版（五四学制）九年级上册${subject}`,
    counts: { total: 1, pass: 0, problem: 0, pending: 1, needsReReview: 0, missingBody: 0 },
    chapters: [{
      id: pointId - 2,
      parentId: null,
      title: '第一章',
      type: 'chapter',
      sortOrder: 1,
      knowledgePoints: [],
      children: [{ id: pointId - 1, parentId: pointId - 2, title: '第一节', type: 'section', sortOrder: 1, knowledgePoints: [point(pointId, `${subject}教材正文候选`)], children: [] }],
    }],
    offlineSections: [],
  })
  const mathBook = book(78, '数学', 7801)
  const englishBook = book(81, '英语', 8101)
  const reviewDetail = (courseId, subject, id) => ({
    id,
    name: `${subject}教材正文候选`,
    courseId,
    chapterId: id - 1,
    path: [{ id: id - 2, title: '第一章', type: 'chapter' }, { id: id - 1, title: '第一节', type: 'section' }],
    description: `这是九年级上册${subject}教材正文候选，供人工复核使用。`,
    bodyState: 'present',
    sourcePrecision: 'lesson_candidate',
    sourceReason: null,
    source: { bindingId: courseId, documentId: courseId, documentVersionId: courseId, documentVersionRef: `grade9-${courseId}`, sectionVersionRef: 'section-1', pageNumber: 4 },
    canPass: false,
    review: { status: 'pending', revision: 0, reviewedAt: null },
  })

  try {
    await writeFile(pdfPath, sourcePdf)
    await writeFile(manifestPath, JSON.stringify({ textbook: 'grade9', manualReview: true }))
    await writeFile(tocPath, JSON.stringify([{ page: 1, title: '合成目录' }]))
    if (screenshotDir) await mkdir(screenshotDir, { recursive: true })
    server = await createServer({ cacheDir, server: { host: '127.0.0.1', port: 0, open: false } })
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })

    managementContext = await browser.createBrowserContext()
    const managementPage = await managementContext.newPage()
    await managementPage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'grade9-review-test-token'))
    await managementPage.setRequestInterception(true)
    managementPage.on('request', request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let body = {}
      if (url.pathname === '/api/auth/me') body = { activeRole: 'admin_super', availableRoles: ['admin_super'], permissions: ['course:view', 'knowledge_base:view'] }
      else if (url.pathname === '/api/knowledge-admin') body = { list: [knowledgeBase(70, '数学'), knowledgeBase(73, '英语')], total: 2 }
      else if (url.pathname === '/api/knowledge-admin/70') body = knowledgeBase(70, '数学')
      else if (url.pathname === '/api/knowledge-admin/73') body = knowledgeBase(73, '英语')
      else if (url.pathname === '/api/knowledge-admin/coach-textbooks/usage') {
        body = { total: 1, items: [{ kbId: 70, name: '目录统计测试册', published: true, studentUsable: true, indexMode: 'versioned_vector', readyVersions: [{ documentId: 7001, generation: 4 }],
          chunks: 37, vectors: 37, legacyChunks: 0, lastJob: { stage: 'published', status: 'completed' }, retrievedRounds: null, citedRounds: 2 }] }
      } else if (url.pathname === '/api/knowledge-admin/70/documents/textbook-pdf' && request.method() === 'POST') {
        pdfWorkflowRequests.push({ action: 'upload', contentType: request.headers()['content-type'] })
        body = { documentId: 7051, jobRef: 'synthetic-job', stage: 'uploaded', status: 'pending' }
      } else if (url.pathname === '/api/knowledge-admin/documents/7051/processing') {
        pdfWorkflowRequests.push({ action: 'status', jobRef: url.searchParams.get('jobRef') })
        body = { documentId: 7051, jobRef: 'synthetic-job', stage: 'published', status: 'completed', result: { versionRef: 'synthetic-v4', knowledgeBasePublished: false } }
      } else if (url.pathname === '/api/knowledge-admin/documents/7051/pages/1') {
        pdfWorkflowRequests.push({ action: 'open', versionRef: url.searchParams.get('versionRef') })
        return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64') })
      }
      else if (url.pathname === '/api/knowledge-admin/documents/7001/content') body = {
        previewText: versionedPreviewText,
        plainText: versionedPreviewText,
        blocks: [],
        source: 'version_blocks',
        totalChunks: 138,
        fileInfo: { ...versionedDocument, versionRef: 'grade9-fixture-v2' },
      }
      else if (url.pathname === '/api/knowledge-admin/70/source-bundles' || url.pathname === '/api/knowledge-admin/73/source-bundles') body = []
      else if (url.pathname === '/api/subjects') body = { list: [{ id: 1, name: '数学', isActive: true }, { id: 2, name: '英语', isActive: true }] }
      else if (url.pathname === '/api/grades') body = { list: [{ id: 9, name: '九年级', isActive: true }] }
      else if (url.pathname === '/api/prompt-admin') body = { list: [] }
      else if (url.pathname === '/api/textbooks') body = { list: [] }
      return request.respond({ status: 200, contentType: 'application/json', body: response(body) })
    })

    async function capture(page, name) {
      if (!screenshotDir) return
      const path = join(screenshotDir, name)
      await page.screenshot({ path })
      screenshotEvidence.push({ path, sha256: createHash('sha256').update(await readFile(path)).digest('hex') })
    }

    async function closeMobileNavigation(page, width, surface) {
      if (width > 768) return
      const clickVisible = async selector => {
        await page.waitForFunction(target => {
          const element = document.querySelector(target)
          const box = element?.getBoundingClientRect()
          return Boolean(box && box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden')
        }, {}, selector)
        const box = await page.$eval(selector, element => {
          const rect = element.getBoundingClientRect()
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        })
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      }
      await page.waitForSelector('.collapse-btn')
      let action = 'closed with visible close button via Enter'
      if (await page.$eval('.collapse-btn', button => button.getAttribute('aria-expanded') === 'false')) {
        await clickVisible('.collapse-btn')
        await page.waitForFunction(() => {
          const button = document.querySelector('.sidebar-close')
          const box = button?.getBoundingClientRect()
          return Boolean(box && box.width > 0 && box.height > 0)
        })
        action = 'opened with menu button, then closed with visible close button via Enter'
      }
      await page.focus('.sidebar-close')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.querySelector('.collapse-btn')?.getAttribute('aria-expanded') === 'false' && !document.querySelector('.sidebar-close'), { timeout: 5000 }).catch(async () => {
        const state = await page.evaluate(() => {
          const close = document.querySelector('.sidebar-close')
          const box = close?.getBoundingClientRect()
          const hit = box ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) : null
          return { expanded: document.querySelector('.collapse-btn')?.getAttribute('aria-expanded'), close: Boolean(close), box, hit: hit?.className }
        })
        throw new Error(`${surface} @ ${width}px 菜单关闭未生效：${JSON.stringify(state)}`)
      })
      mobileNavigation.push({ surface, width, action })
    }

    async function openKnowledgeBase(id, width) {
      await managementPage.goto(`${server.resolvedUrls.local[0]}teacher/knowledge-base`)
      await managementPage.waitForSelector('.teacher-page', { timeout: 5000 }).catch(async () => {
        const pageState = await managementPage.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 1200) }))
        throw new Error(`KB${id} 页面未进入知识库：${JSON.stringify(pageState)}`)
      })
      await managementPage.waitForFunction(expected => [...document.querySelectorAll('tr')].some(row => row.textContent?.includes(`九年级上册${expected}待复核教材`)), { timeout: 5000 }, id === 70 ? '数学' : '英语').catch(async () => {
        const pageState = await managementPage.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 1200) }))
        throw new Error(`KB${id} 列表未加载：${JSON.stringify(pageState)}`)
      })
      await closeMobileNavigation(managementPage, width, `KB${id}`)
      const verifyPdfWorkflow = id === 70 && width === viewports[0]
      if (verifyPdfWorkflow) {
        await clickTextButton(managementPage, '.action-bar', '教材使用状态')
        await managementPage.waitForFunction(() => [...document.querySelectorAll('.el-dialog tr')].some(row =>
          row.textContent.includes('目录统计测试册') && row.textContent.includes('有权学生可选 · 版本向量')
          && row.textContent.includes('未记录 / 2') && row.textContent.includes('7001 · v4')))
        await managementPage.click('.coach-textbook-usage .el-dialog__headerbtn')
      }
      const clicked = await managementPage.evaluate(targetId => {
        const row = [...document.querySelectorAll('tr')].find(item => item.textContent?.includes(`九年级上册${targetId === 70 ? '数学' : '英语'}待复核教材`))
        const button = [...(row?.querySelectorAll('button') || [])].find(item => item.textContent?.trim() === '管理')
        button?.click()
        return Boolean(button)
      }, id)
      assert.equal(clicked, true, `KB${id} 管理入口应可打开`)
      await managementPage.waitForFunction(() => [...document.querySelectorAll('.el-alert__title')].some(node => node.textContent?.includes('导入待复核教材正文')))
      if (verifyPdfWorkflow) {
        const [pdf, toc] = await managementPage.$$('.textbook-pdf-upload input[type="file"]')
        await pdf.uploadFile(pdfPath)
        await toc.uploadFile(tocPath)
        await clickTextButton(managementPage, '.textbook-pdf-upload', '上传并建立索引')
        await managementPage.waitForFunction(() => document.querySelector('.textbook-pdf-upload')?.innerText.includes('查看 PDF 第 1 页'))
        assert.match(await managementPage.$eval('.textbook-pdf-upload', el => el.innerText), /版本已就绪，教材库尚未发布或启用/)
        await clickTextButton(managementPage, '.textbook-pdf-upload', '查看 PDF 第 1 页')
        await managementPage.waitForFunction(() => document.querySelector('.textbook-pdf-upload img')?.naturalWidth > 0)
        assert.match(pdfWorkflowRequests[0].contentType, /^multipart\/form-data; boundary=/)
        assert.deepEqual(pdfWorkflowRequests.slice(1), [
          { action: 'status', jobRef: 'synthetic-job' }, { action: 'open', versionRef: 'synthetic-v4' },
        ])
        checks.push('通用教材目录周统计、PDF 上传、按本次 jobRef 查询、按同版打开物理第 1 页')
      }
      const controls = await managementPage.evaluate(() => {
        const files = [...document.querySelectorAll('.source-bundle-row input[type="file"]')]
        const actions = [...document.querySelectorAll('.source-bundle-actions button')].map(button => ({ text: button.textContent?.trim(), disabled: button.disabled }))
        return { accepts: files.map(input => input.getAttribute('accept')), actions }
      })
      assert.deepEqual(controls.accepts, ['application/pdf,.pdf', 'application/json,.json'], `KB${id} 应提供 PDF 与识别清单输入`)
      assert.deepEqual(controls.actions, [
        { text: '选择 PDF', disabled: false },
        { text: '选择识别清单', disabled: false },
        { text: '导入待复核教材', disabled: true },
      ], `KB${id} 的待复核导入入口状态不正确`)

      const [pdfChooser] = await Promise.all([
        managementPage.waitForFileChooser({ timeout: 5000 }),
        clickTextButton(managementPage, '.source-bundle-actions', '选择 PDF'),
      ])
      await pdfChooser.accept([pdfPath])
      await managementPage.waitForFunction(() => [...document.querySelectorAll('.source-bundle-actions button')].some(button => button.textContent?.trim() === '已选 PDF'))
      const [manifestChooser] = await Promise.all([
        managementPage.waitForFileChooser({ timeout: 5000 }),
        clickTextButton(managementPage, '.source-bundle-actions', '选择识别清单'),
      ])
      await manifestChooser.accept([manifestPath])
      await managementPage.waitForFunction(() => [...document.querySelectorAll('.source-bundle-actions button')].some(button => button.textContent?.trim() === '已选识别清单'))
      const importEnabled = await managementPage.evaluate(() => [...document.querySelectorAll('.source-bundle-actions button')]
        .find(button => button.textContent?.trim() === '导入待复核教材')?.disabled === false)
      assert.equal(importEnabled, true, `KB${id} 选择两份来源文件后应允许导入待复核教材`)
      await assertViewportFits(managementPage, `KB${id} @ ${width}px`)
      checks.push({ surface: `KB${id}`, width, sourcePdfButton: true, manifestButton: true, importEnabledAfterSelectingBoth: true, noHorizontalOverflow: true })
      await managementPage.$eval('.source-bundle-row', node => node.scrollIntoView({ block: 'center' }))
      await capture(managementPage, `kb-${id}-${width}.png`)
    }

    async function assertVersionedPreview(width) {
      const selectedTab = await managementPage.evaluate(() => {
        const tab = [...document.querySelectorAll('.el-tabs__item')].find(node => node.textContent?.trim() === '文档管理')
        ;(tab instanceof HTMLElement ? tab : null)?.click()
        return Boolean(tab)
      })
      assert.equal(selectedTab, true, `320-1440px 均应可切换到文档管理`)
      await managementPage.waitForFunction(() => document.body.innerText.includes('九年级上册数学已发布教材.pdf'))
      const opened = await managementPage.evaluate(() => {
        const row = [...document.querySelectorAll('tr')].find(node => node.textContent?.includes('九年级上册数学已发布教材.pdf'))
        const button = [...(row?.querySelectorAll('button') || [])].find(node => node.textContent?.trim() === '预览')
        ;(button instanceof HTMLElement ? button : null)?.click()
        return Boolean(button)
      })
      assert.equal(opened, true, `已发布教材在 ${width}px 应可打开预览`)
      await managementPage.waitForFunction(() => document.querySelector('.pv-dialog-custom')?.textContent?.includes('已发布版本'))
      await managementPage.waitForFunction(() => {
        const dialog = document.querySelector('.pv-dialog-custom')
        const closeButton = dialog?.querySelector('.el-dialog__headerbtn')
        if (!(dialog instanceof HTMLElement) || !(closeButton instanceof HTMLElement)) return false
        const style = getComputedStyle(dialog)
        const closeStyle = getComputedStyle(closeButton)
        const rect = dialog.getBoundingClientRect()
        const closeRect = closeButton.getBoundingClientRect()
        return style.opacity === '1'
          && style.visibility !== 'hidden'
          && style.pointerEvents !== 'none'
          && rect.width > 0
          && rect.height > 0
          && closeStyle.visibility !== 'hidden'
          && closeStyle.pointerEvents !== 'none'
          && closeRect.width > 0
          && closeRect.height > 0
      })
      await new Promise(resolve => setTimeout(resolve, 350))
      const state = await managementPage.$eval('.pv-dialog-custom', dialog => {
        const closeButton = dialog.querySelector('.el-dialog__headerbtn')
        const style = getComputedStyle(dialog)
        const rect = dialog.getBoundingClientRect()
        const closeRect = closeButton?.getBoundingClientRect()
        return {
          text: dialog.textContent || '',
          scrollWidth: dialog.scrollWidth,
          clientWidth: dialog.clientWidth,
          visual: {
            opacity: style.opacity,
            visibility: style.visibility,
            pointerEvents: style.pointerEvents,
            bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            closeButton: closeRect ? { x: closeRect.x, y: closeRect.y, width: closeRect.width, height: closeRect.height } : null,
          },
        }
      })
      assert.doesNotMatch(state.text, /内容编辑/, `已发布版本在 ${width}px 不得显示内容编辑入口`)
      assert.match(state.text, /已发布版本；请通过新的审核导入生成下一版本/, `已发布版本在 ${width}px 应说明下一步`)
      assert.ok(state.scrollWidth <= state.clientWidth + 1, `预览弹窗在 ${width}px 横向溢出`)
      assert.equal(state.visual.opacity, '1', `预览弹窗在 ${width}px 截图前应完全可见`)
      assert.equal(state.visual.visibility, 'visible', `预览弹窗在 ${width}px 截图前应可见`)
      assert.ok(state.visual.closeButton?.width && state.visual.closeButton.height, `预览弹窗在 ${width}px 应有可点击关闭按钮`)
      const scroll = await managementPage.$eval('.pv-body-wrap', body => {
        const before = body.scrollTop
        body.scrollTop = body.scrollHeight
        return { before, after: body.scrollTop, scrollHeight: body.scrollHeight, clientHeight: body.clientHeight }
      })
      assert.ok(scroll.scrollHeight > scroll.clientHeight, `预览正文在 ${width}px 应可滚动`)
      assert.ok(scroll.after > scroll.before, `预览正文在 ${width}px 应实际滚动`)
      await assertViewportFits(managementPage, `已发布教材预览 @ ${width}px`)
      await capture(managementPage, `versioned-preview-${width}.png`)
      await managementPage.mouse.click(
        state.visual.closeButton.x + state.visual.closeButton.width / 2,
        state.visual.closeButton.y + state.visual.closeButton.height / 2,
      )
      await managementPage.waitForFunction(() => !document.querySelector('.pv-dialog-custom'))
      checks.push({
        surface: 'versioned-textbook-preview',
        width,
        contentEditHidden: true,
        readonlyNextVersionHint: true,
        previewScroll: scroll,
        dialogVisual: state.visual,
        closeAction: 'header-close-button-pointer',
        noHorizontalOverflow: true,
      })
    }

    for (const width of viewports) {
      await managementPage.setViewport({ width, height: width < 600 ? 844 : 900, isMobile: width < 769 })
      await openKnowledgeBase(70, width)
      await assertVersionedPreview(width)
      await openKnowledgeBase(73, width)
    }

    await managementContext.close()
    managementContext = null
    reviewContext = await browser.createBrowserContext()
    const reviewPage = await reviewContext.newPage()
    await reviewPage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'grade9-review-test-token'))
    await reviewPage.setRequestInterception(true)
    let structuredMath = false
    reviewPage.on('request', request => {
      const url = new URL(request.url())
      if (!url.pathname.startsWith('/api/')) return request.continue()
      let body = {}
      if (url.pathname === '/api/auth/me') body = { activeRole: 'teacher', availableRoles: ['teacher'], permissions: ['course:view', 'knowledge_base:view'] }
      else if (url.pathname === '/api/courses-admin/textbook-reviews') body = { page: 1, pageSize: 20, total: 2, hasMore: false, items: [mathBook, englishBook] }
      else if (url.pathname === '/api/courses-admin/textbook-reviews/points/7801') {
        body = reviewDetail(78, '数学', 7801)
        if (structuredMath) body.structure = {
          source: { bindingDocumentVersionRef: 'grade9-78', contentDocumentVersionRef: 'grade9-78', manifestHash: 'a'.repeat(64), pdfHash: 'b'.repeat(64) },
          batchId: 'synthetic-structured-grade9',
          knowledgePoints: [{ key: '1-1:kp:definition', name: '合成知识点', blockKeys: ['1-1:block:definition'] }],
          blocks: [{ key: '1-1:block:definition', pageNumber: 4, role: 'explanation', column: '定义', text: '合成教材结构正文，用于验证九上数学可调用提示。', sourceText: '合成教材结构正文，用于验证九上数学可调用提示。', figureKeys: [], state: 'needs_review' }],
          figures: [], questions: [], issues: [],
        }
      }
      else if (url.pathname === '/api/courses-admin/textbook-reviews/points/8101') body = reviewDetail(81, '英语', 8101)
      return request.respond({ status: 200, contentType: 'application/json', body: response(body) })
    })
    async function assertReviewCourse(courseId, subject, width) {
      await reviewPage.waitForSelector('#review-book', { timeout: 5000 }).catch(async () => {
        const pageState = await reviewPage.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 1200) }))
        throw new Error(`课程${courseId} 页面未保留教材选择：${JSON.stringify(pageState)}`)
      })
      if (await reviewPage.$eval('#review-book', element => element.value) !== `course:${courseId}`) {
        await reviewPage.select('#review-book', `course:${courseId}`)
      }
      await reviewPage.waitForFunction(({ id, expected }) => {
        const heading = document.querySelector('.paper-head h2')?.textContent || ''
        const candidate = document.querySelector('.candidate-state')?.textContent || ''
        return heading.includes(expected) && candidate.includes('待人工复核 · 教材可调用 · 不自动评分') && new URL(location.href).searchParams.get('reviewCourse') === String(id)
      }, {}, { id: courseId, expected: subject })
      assert.equal(await reviewPage.$('.structured-content'), null, `课程${courseId} 必须走普通正文分支`)
      assert.match(await reviewPage.$eval('.reading', element => element.textContent || ''), new RegExp(`九年级上册${subject}教材正文候选`))
      assert.match(await reviewPage.$eval('.candidate-state', element => element.textContent || ''), /待人工复核\s*·\s*教材可调用\s*·\s*不自动评分/)
      assert.equal(await reviewPage.$('.review'), null, `课程${courseId} 的教师只读页面不得出现旧审批操作`)
      await assertViewportFits(reviewPage, `课程${courseId} @ ${width}px`)
      checks.push({ surface: `course${courseId}`, width, ordinaryBody: true, candidateState: '待人工复核 · 教材可调用 · 不自动评分', noHorizontalOverflow: true })
      await reviewPage.$eval('.candidate-state', node => node.scrollIntoView({ block: 'center' }))
      await capture(reviewPage, `course-${courseId}-${width}.png`)
    }

    for (const width of viewports) {
      await reviewPage.setViewport({ width, height: width < 600 ? 844 : 900, isMobile: width < 769 })
      await reviewPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review?reviewCourse=78`)
      await reviewPage.waitForFunction(() => document.querySelector('.candidate-state')?.textContent?.includes('教材可调用'))
      await closeMobileNavigation(reviewPage, width, 'textbook-review')
      await assertReviewCourse(78, '数学', width)
      await assertReviewCourse(81, '英语', width)
    }

    structuredMath = true
    for (const width of viewports) {
      await reviewPage.setViewport({ width, height: width < 600 ? 844 : 900, isMobile: width < 769 })
      await reviewPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review?reviewCourse=78&reviewPoint=7801`)
      await reviewPage.waitForSelector('.structured-content')
      await closeMobileNavigation(reviewPage, width, 'structured-textbook-review')
      const state = await reviewPage.$eval('.candidate-state', node => node.textContent || '')
      assert.match(state, /待人工复核\s*·\s*教材可调用\s*·\s*不自动评分/)
      assert.doesNotMatch(state, /未入库/)
      assert.match(await reviewPage.$eval('.structure-block', node => node.textContent || ''), /合成教材结构正文/)
      await assertViewportFits(reviewPage, `结构课程78 @ ${width}px`)
      await reviewPage.$eval('.candidate-state', node => node.scrollIntoView({ block: 'center' }))
      checks.push({ surface: 'course78-structured', width, structuredBody: true, candidateState: state, noHorizontalOverflow: true })
      await capture(reviewPage, `course-78-structured-${width}.png`)
    }

    if (evidencePath) {
      await writeFile(evidencePath, JSON.stringify({
        generatedAt: new Date().toISOString(),
        command: process.env.GRADE9_TEXTBOOK_UI_COMMAND || 'node --test test/grade9-textbook-review.browser.integration.spec.mjs',
        runtime: 'current Vue page served by Vite with intercepted safe fixture APIs; no production writes',
        fixtures: { knowledgeBases: [70, 73], courses: [78, 81], grade: '九年级' },
        viewports,
        mobileNavigation,
        checks,
        screenshots: screenshotEvidence,
        rawLog: process.env.GRADE9_TEXTBOOK_UI_LOG || null,
      }, null, 2))
    }
  } finally {
    await managementContext?.close()
    await reviewContext?.close()
    await browser?.close()
    await server?.close()
    await rm(runDir, { recursive: true, force: true })
    if (ownsCacheDir) await rm(cacheDir, { recursive: true, force: true })
  }
})
