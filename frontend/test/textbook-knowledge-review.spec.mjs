import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'

const root = new URL('../src/', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
// Valid one-page PDF fixture, so focus can include Chrome's native PDF controls.
const sourcePdf = Buffer.from('JVBERi0xLjcKJYGBgYEKCjYgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAxMTUKPj4Kc3RyZWFtCnicHYpBCgJBDATv/YqcBTGTnSQzIB4WXDx4EfIBkVUUPSji+41SUNBFPzEGmH68Lljt5vtnfl9Px6Vzb7Wxt05FKM6QSrFH+V8LCZMoUzyw1mrqzauJTcko7JLFrKc912CTa7bBdENxQyywDRzwBd+PGyMKZW5kc3RyZWFtCmVuZG9iagoKNyAwIG9iago8PAovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvT2JqU3RtCi9OIDUKL0ZpcnN0IDI2Ci9MZW5ndGggMzU4Cj4+CnN0cmVhbQp4nNVS30vDMBB+z19xj/ogSdOuP2QMtrVVkKFsgqL4kLVhVEYibSrzv/cu7Rx7EJ+lfCR3913ypfcFIEBCFEEISQoRTEIJE0iCAKZTxh+/PjTwB7XTHeN3Td3BK3IErOGN8aXtjYOAzWbsxF0qp/Z2x4YmCIh8ZDy0tu4r3cK0LMpSiEQIEUeIWAiZ47pEZAiJMdZkintEEo3AXBIKEc6xVg6Ik6GH6p47GfsLXJEbEycfuFE6xD/30l3FcIb8S082Y3xl61w5DRf5tRQyDkgmCRIvl/g7Wq2c/b+P8/oba3594dmcabw05FaTB/yU+Vp3tm8rHDvxSosV2tzq/ad2TaWuEpGlqDNJM/TYaAz+fL9915WnUlgc3M3GkYYhQbmVrhu1sAd0n8AP9XigB+fGWEeu9H40DtVQFI8ePZNMghjf9FvnQ0oGjC9Up73Uk04UYSpbN2YH/Kkxc9M1xwSd+A3ossW5CmVuZHN0cmVhbQplbmRvYmoKCjggMCBvYmoKPDwKL1NpemUgOQovUm9vdCAyIDAgUgovSW5mbyAzIDAgUgovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvWFJlZgovTGVuZ3RoIDQwCi9XIFsgMSAyIDIgXQovSW5kZXggWyAwIDkgXQo+PgpzdHJlYW0KeJwVxLERACAMA7G3wx0t4zMUOyVYhYBusyEpOVVa4oB4P18YYcoDrwplbmRzdHJlYW0KZW5kb2JqCgpzdGFydHhyZWYKNjY0CiUlRU9G', 'base64')
const pointCropImage = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIxMiI+PHJlY3Qgd2lkdGg9IjI0IiBoZWlnaHQ9IjEyIiBmaWxsPSIjMGM2YjVjIi8+PC9zdmc+'
const sourcePageImage = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIxMiI+PHJlY3Qgd2lkdGg9IjI0IiBoZWlnaHQ9IjEyIiBmaWxsPSIjMzQ2N2E5Ii8+PC9zdmc+'

test('textbook review route and menu admit read-authorized teachers but exclude regular administrators', () => {
  const routes = read('router/index.ts')
  const menu = read('layout/TeacherLayout.vue')
  const guard = read('router/guard.ts')
  const reviewRoute = routes.match(/\{ path: 'textbook-knowledge-review'[^\n]+/)
  assert.ok(reviewRoute)
  assert.match(reviewRoute[0], /roles: \['teacher', 'admin_super', 'admin_authorized'\]/)
  assert.doesNotMatch(reviewRoute[0], /workspace/)
  assert.match(menu, /v-if="canReviewTextbookKnowledge"[^>]*href="router\.resolve\('\/teacher\/textbook-knowledge-review'\)/)
  assert.match(menu, /\['teacher', 'admin_authorized'\]\.includes\(authStore\.activeRole\)/)
  assert.match(menu, /authStore\.permissions\.includes\('course:view'\)/)
  assert.match(menu, /authStore\.permissions\.includes\('knowledge_base:view'\)/)
  assert.match(guard, /to\.matched\.every\(/)
})

test('teachers can read the review page without legacy approval controls', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /v-if="!selectedOfflineCode && canEditLegacyKnowledgeReview" class="review"/)
  assert.match(page, /class="notice review-read-only"/)
  assert.match(page, /当前教师身份仅可查看教材候选与原书/)
  assert.match(page, /const canEditLegacyKnowledgeReview = computed\(\(\) => authStore\.activeRole === 'admin_super'/)
  assert.match(page, /if \(!canEditLegacyKnowledgeReview\.value \|\| !detail\.value \|\| saving\.value\) return/)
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

test('structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /teachingThemes\?: TeachingTheme\[\]/)
  assert.match(page, /教学主题/)
  assert.match(page, /先选择教学主题，再核对其知识点、原书正文、教材图和题目。全部仍待人工复核。/)
  assert.match(page, /@click="selectTeachingTheme\(theme\)"/)
  assert.match(page, /function selectTeachingTheme/)
  assert.match(page, /function teachingThemeSourcePages/)
  assert.match(page, /function sourcePageSpan/)
  assert.match(page, /selectedTeachingThemeKey/)
  assert.match(page, /firstTheme \? teachingThemePoints\(firstTheme\)\[0\]\?\.key/)
  assert.match(page, /本节知识点/)
  assert.match(page, /点击一个知识点，只查看它关联的原书内容、插图和题目。/)
  assert.match(page, /@click="selectStructurePoint\(point\)"/)
  assert.match(page, /function selectStructurePoint/)
  assert.match(page, /function selectInitialStructurePoint/)
  assert.match(page, /structure\?\.knowledgePoints\[0\]\?\.key/)
  assert.match(page, /function pointFigures/)
  assert.match(page, /point\.figureKeys/)
  assert.match(page, /没有独立裁图；原书第 \{\{ pointSourcePages\(point\)\.join\('、'\) \|\| '对应' \}\} 页已在“PDF 原书页对照”中显示/)
  assert.doesNotMatch(page, /function pointPagePreviews/)
  assert.doesNotMatch(page, /page-preview-fallback/)
  assert.match(page, /class="point-figures"/)
  assert.match(page, /打开原书第 \{\{ figure\.pageNumber \}\} 页/)
  assert.match(page, /本节尚未形成可复核的知识点关系/)
  assert.match(page, /selectedStructureFigureKeys/)
})

test('structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /sourceText\?: string/)
  assert.match(page, /sourceEditorialIssues\?: string\[\]/)
  assert.match(page, /stem\?: string/)
  assert.match(page, /候选状态：<\/strong>待人工复核 · 未入库 · 不可评分/)
  assert.match(page, /isGrade9ReviewableTextbook/)
  assert.match(page, /候选状态：<\/strong>待人工复核 · 教材可调用 · 不自动评分/)
  assert.match(page, /规范整理正文 · 待人工确认/)
  assert.match(page, /OCR 原文/)
  assert.match(page, /function blockHasSourceDifference/)
  assert.match(page, /v-if="blockHasEditorialIssues\(block\)"/)
  assert.match(page, /OCR 原文与规范整理差异 · 待人工复核/)
  assert.match(page, /question\.stem && !questionStemMatchesBlock\(question, block\)/)
  assert.match(page, /复用既有知识点，逐题关联待核/)
  assert.match(page, /v-else-if="!detail\.structure\.reviewReferences\?\.length"/)
  assert.match(page, /class="structure-source-panel"/)
  assert.match(page, /PDF 原书页对照/)
  assert.match(page, /selectedStructurePage/)
  assert.match(page, /打开清晰 PDF 原书/)
  assert.doesNotMatch(page, /class="block-source-preview"/)
})

test('narrow structure review keeps the source preview beside the active OCR review and opens its current page', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  const candidateStyle = page.split('<style scoped>').at(-1)
  assert.match(page, /@click="openCurrentSource"/)
  assert.match(page, /function openCurrentSource\(\)/)
  assert.match(page, /currentStructurePage\.value/)
  assert.match(candidateStyle, /@media\(max-width:850px\)[\s\S]*?\.structure-source-panel\s*\{\s*position:sticky/)
  assert.doesNotMatch(candidateStyle, /@media\(max-width:850px\)[\s\S]*?\.structure-source-panel\s*\{\s*position:static/)
})

test('intermediate review width follows the actual content area before narrowing OCR and source panels', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  const candidateStyle = page.split('<style scoped>').at(-1)
  assert.match(candidateStyle, /@container \(max-width:1040px\)[\s\S]*?\.workspace\s*\{\s*grid-template-columns:minmax\(0,1fr\)/)
  assert.match(candidateStyle, /@container \(max-width:1040px\)[\s\S]*?\.structured-layout\s*\{\s*grid-template-columns:minmax\(0,1fr\) minmax\(200px,30%\)/)
  assert.match(candidateStyle, /@container \(max-width:740px\)[\s\S]*?\.structured-layout\s*\{\s*grid-template-columns:minmax\(0,1fr\);\s*grid-template-areas:"source" "body"/)
  assert.match(candidateStyle, /@container \(max-width:740px\)[\s\S]*?\.structure-source-panel\s*\{\s*position:sticky/)
})

test('paper clips rounded content without becoming the source sidebar scroll container', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /\.main\{min-width:0\}\.paper\{overflow:clip\}/)
  assert.doesNotMatch(page, /\.main\{min-width:0\}\.paper\{overflow:hidden\}/)
})

test('structure candidate panels inherit the teacher and administrator semantic color tokens', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  const candidateStyle = page.split('<style scoped>').at(-1)
  assert.match(candidateStyle, /var\(--color-bg-card\)/)
  assert.match(candidateStyle, /var\(--color-bg-secondary\)/)
  assert.match(candidateStyle, /var\(--color-border-light\)/)
  assert.match(candidateStyle, /var\(--color-text-secondary\)/)
  assert.match(candidateStyle, /var\(--color-primary\)/)
  assert.match(candidateStyle, /var\(--color-primary-bg\)/)
  assert.match(candidateStyle, /var\(--color-warning\)/)
  assert.doesNotMatch(candidateStyle, /#[0-9a-fA-F]{3,8}\b/)
})

test('review selection is canonicalized in the route and source actions use formal controls', () => {
  const page = read('views/admin/TextbookKnowledgeReview.vue')
  assert.match(page, /import \{ useRoute, useRouter \} from 'vue-router'/)
  assert.match(page, /const reviewQueryKeys = \['reviewGrade', 'reviewSubject', 'reviewCourse', 'reviewPoint', 'reviewOffline'\]/)
  assert.match(page, /function restoreReviewSelection\(\)/)
  assert.match(page, /function retainReviewSelection\(\)/)
  assert.match(page, /if \(!routeSelectionRestored\)/)
  assert.match(page, /function syncReviewSelection\(\)/)
  assert.match(page, /<el-button v-if="selectedStructurePoint \|\| selectedTeachingThemeKey" type="primary" link @click="showWholeStructure"/)
  assert.match(page, /<el-button type="primary" plain :disabled="currentStructurePage === null" @click="openCurrentSource"/)
  assert.match(page, /<el-button v-for="page in visiblePagePreviews"/)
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
  const cacheDir = process.env.VITE_CACHE_DIR || await mkdtemp(join(tmpdir(), 'xiangyang-textbook-knowledge-review-vite-'))
  const ownsCacheDir = !process.env.VITE_CACHE_DIR
  let server
  let browser
  const point = (id, name, bodyState = 'present') => ({ id, parentId: 1, name, sortOrder: id, status: 'pending', bodyState })
  const chapter = points => ({ id: 1, parentId: null, title: '第一章', type: 'chapter', sortOrder: 1, knowledgePoints: [], children: [{ id: 2, parentId: 1, title: '第一节', type: 'section', sortOrder: 1, knowledgePoints: points, children: [] }] })
  const counts = { total: 3, pass: 0, problem: 0, pending: 3, needsReReview: 0, missingBody: 1 }
  const recapCandidates = [{ sectionCode: '1-6', pageNumber: 46 }, { sectionCode: '2-5', pageNumber: 75 }, { sectionCode: '3-4', pageNumber: 97 }, { sectionCode: '5-4', pageNumber: 158 }]
  const book = (courseId, name, points) => ({ courseId, courseName: name, gradeId: courseId === 1 ? 7 : 8, gradeName: courseId === 1 ? '七年级' : '八年级', subjectId: courseId === 1 ? 1 : 2, subjectName: courseId === 1 ? '数学' : '英语', textbookId: courseId, textbookName: name, counts, chapters: [chapter(points)], offlineSections: courseId === 1 ? recapCandidates.map(({ sectionCode }) => ({ sectionCode, title: '回顾与思考' })) : [] })
  const posts = []
  let delayFirstDetail = false
  let sourceVersion = 'v1'
  let sourceQuery = ''
  let delayNextPost = false
  let releaseDelayedPost
  let signalPostStarted
  const postStarted = new Promise(resolve => { signalPostStarted = resolve })
  try {
    server = await createServer({ cacheDir, server: { host: '127.0.0.1', port: 0, open: false } })
    await server.listen()
    browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox'] })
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
        body = { page: first ? 1 : 2, pageSize: 20, total: 2, hasMore: first, items: [first ? book(1, '数学上册', [point(101, '因式分解'), point(102, '空正文', 'missing'), point(103, '结构化样例')]) : book(2, '英语上册', [])] }
      } else if (url.pathname === '/api/courses-admin/textbook-reviews/points/101') {
        if (delayFirstDetail) await new Promise(resolve => setTimeout(resolve, 250))
        body = { id: 101, name: '因式分解', courseId: 1, chapterId: 2, path: [{ id: 1, title: '第一章', type: 'chapter' }, { id: 2, title: '第一节', type: 'section' }], description: '# 概念\n\n前文。\n\n最后一段必须完整显示。', bodyState: 'present', sourcePrecision: 'lesson_candidate', sourceReason: null, source: { bindingId: sourceVersion === 'v1' ? 33 : 44, documentId: 8, documentVersionId: 9, documentVersionRef: sourceVersion, sectionVersionRef: 's1', pageNumber: null }, canPass: true, review: { status: 'pending', revision: sourceVersion === 'v1' ? 4 : 5, reviewedAt: null } }
      } else if (url.pathname === '/api/courses-admin/textbook-reviews/points/102') {
        body = { id: 102, name: '空正文', courseId: 1, chapterId: 2, path: [], description: null, bodyState: 'missing', sourcePrecision: 'missing', sourceReason: 'source_file_missing', source: null, canPass: false, review: { status: 'pending', revision: 0, reviewedAt: null } }
      } else if (url.pathname === '/api/courses-admin/textbook-reviews/points/103') {
        body = {
          id: 103, name: '结构化样例', courseId: 1, chapterId: 2, path: [{ id: 1, title: '第一章', type: 'chapter' }, { id: 2, title: '第一节', type: 'section' }], description: null, bodyState: 'present', sourcePrecision: 'lesson_candidate', sourceReason: null, source: { bindingId: 45, documentId: 8, documentVersionId: 9, documentVersionRef: 'v1', sectionVersionRef: 's1', pageNumber: 9 }, canPass: false, review: { status: 'pending', revision: 0, reviewedAt: null },
          structure: {
            source: { bindingDocumentVersionRef: 'v1', bindingScope: 'lesson_binding', contentDocumentVersionRef: 'ocr-v1', manifestHash: 'manifest', pdfHash: 'pdf' }, batchId: 'structured-103', issues: ['OCR 与图片关联待人工确认'],
            knowledgePoints: [
              { key: 'triangle-definition', name: '三角形的定义', blockKeys: ['definition-block'], figureKeys: ['triangle-figure'], definition: '由三条线段首尾顺次相接组成的图形叫三角形。', sourceReview: 'ocr_pending', aiExplanation: { label: 'AI整理', goal: '识别三角形的组成', text: '三角形有三条边、三个顶点和三个内角。' } },
              { key: 'triangle-angle-sum', name: '三角形内角和', blockKeys: ['angle-sum-block'], figureKeys: [], definition: '三角形三个内角的和为 180°。', sourceReview: 'ocr_pending' },
            ],
            teachingThemes: [
              { key: 'triangle-basics', order: 1, name: '三角形的基本概念', knowledgePointKeys: ['triangle-definition'], state: 'pending_human_review' },
              { key: 'triangle-angles', order: 2, name: '三角形的角', knowledgePointKeys: ['triangle-angle-sum'], state: 'pending_human_review' },
            ],
            blocks: [
              { key: 'definition-block', pageNumber: 9, role: 'explanation', column: '教材正文', text: '由不在同一直线上的三条线段首尾顺次相接所组成的图形叫作三角形。', sourceText: '由不在同一直线上的三条线段首尾顺次相接所组威的图形叫作三角形。', sourceEditorialIssues: ['OCR 识别“组威”已按原书更正为“组成”，待人工复核。'], figureKeys: ['triangle-figure'], state: 'candidate', sourcePages: [9] },
              { key: 'angle-sum-block', pageNumber: 10, role: 'explanation', column: '教材正文', text: '三角形三个内角的和为 180°。', figureKeys: [], state: 'candidate', sourcePages: [10] },
            ],
            figures: [{ key: 'triangle-figure', caption: '图 1-1 三角形', pageNumber: 9, labels: ['A', 'B', 'C'], imageData: pointCropImage }],
            questions: [], pagePreviews: [{ pageNumber: 9, imageData: sourcePageImage }, { pageNumber: 10, imageData: sourcePageImage }],
          },
        }
      } else if (recapCandidates.some(candidate => url.pathname === `/api/courses-admin/textbook-reviews/courses/1/offline-sections/${candidate.sectionCode}`)) {
        const recap = recapCandidates.find(candidate => url.pathname.endsWith(`/offline-sections/${candidate.sectionCode}`))
        body = {
          courseId: 1,
          title: '回顾与思考',
          structure: {
            source: { bindingDocumentVersionRef: 'v1', bindingScope: 'course_source_anchor', contentDocumentVersionRef: 'ocr-v1', manifestHash: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f', pdfHash: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea' },
            batchId: `math-structure:${recap.sectionCode}`,
            knowledgePoints: [],
            blocks: [{ key: `${recap.sectionCode}:p${recap.pageNumber}:b1`, pageNumber: recap.pageNumber, role: 'review', column: '回顾与思考', text: `第 ${recap.pageNumber} 页回顾题。`, sourceText: `第 ${recap.pageNumber} 页回顾题。`, figureKeys: [], state: 'needs_review', sourcePages: [recap.pageNumber] }],
            figures: [],
            questions: [{ key: `${recap.sectionCode}:q1`, originalNumber: '1', column: '回顾与思考', blockKeys: [`${recap.sectionCode}:p${recap.pageNumber}:b1`], knowledgePointKeys: [], relationState: 'needs_review', answerState: 'missing', scoreable: false }],
            issues: ['自动候选：回顾与思考正文、题目边界与复习关联需要对照原书，未人工通过。'],
            reviewReferences: [{ sectionCode: '1-1', knowledgePointKey: '1-1:kp:triangle-definition-elements', name: '三角形的定义与组成', state: 'needs_review' }],
            pagePreviews: [{ pageNumber: recap.pageNumber, imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' }],
          },
        }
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
    await page.waitForFunction(() => document.activeElement?.classList.contains('source-trigger'), { timeout: 5000 })
    await page.click('.source-trigger')
    await page.waitForSelector('.source-frame')
    await page.click('.drawer-head button')
    await page.waitForFunction(() => !document.querySelector('.source-confirm input')?.disabled)
    await page.click('.source-confirm input')
    assert.equal(await page.$eval('.primary', el => el.disabled), false)
    const reviewRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/review'), { timeout: 5000 })
    await page.click('.primary')
    await reviewRequest
    await page.waitForFunction(() => document.querySelector('.feedback')?.textContent.includes('已保存'), { timeout: 5000 })
    assert.deepEqual(posts[0], { decision: 'pass', note: '', expectedRevision: 4, confirmedBindingId: 33 })
    sourceVersion = 'v2'
    await page.click('.head-actions button:first-child')
    await page.waitForFunction(() => document.querySelector('.source-status')?.textContent.includes('v2'))
    assert.equal(await page.$eval('.source-confirm input', el => el.checked || !el.disabled), false, '刷新到新来源后旧确认不能复用')
    assert.equal(await page.$eval('.primary', el => el.disabled), true)

    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('结构化样例')).click())
    await page.waitForFunction(() => document.querySelector('.teaching-theme-item.active')?.textContent.includes('三角形的基本概念'))
    await page.waitForFunction(() => document.querySelector('.knowledge-outline-item.active')?.textContent.includes('三角形的定义'))
    assert.match(await page.$eval('.candidate-state', el => el.textContent), /待人工复核\s*·\s*未入库\s*·\s*不可评分/)
    assert.match(await page.$eval('.ocr-source', el => el.textContent), /OCR 原文[\s\S]*所组威/)
    assert.match(await page.$eval('.source-editorial-issues', el => el.textContent), /OCR 识别“组威”已按原书更正为“组成”/)
    assert.equal(await page.$eval('.structure-source-panel img', el => el.getAttribute('src')), sourcePageImage, '桌面端应以单一 PDF 原书页预览与 OCR/正文同屏对照')
    assert.equal((await page.$$('.structure-source-panel')).length, 1, '结构内容只能有一个 PDF 原书页对照侧栏')

    async function assertSourceSticksDuringExpandedOcr(width, label) {
      await page.setViewport({ width, height: 844 })
      await page.evaluate(async () => {
        const ocr = document.querySelector('.ocr-source')
        if (ocr instanceof HTMLDetailsElement) ocr.open = true
        ;(document.querySelector('.source-editorial-issues') || ocr)?.scrollIntoView({ block: 'start' })
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        if (innerWidth <= 850) {
          const source = document.querySelector('.structure-source-panel')
          const normalized = document.querySelector('.normalized-body')
          const scrollRoot = document.querySelector('.content-body')
          const gap = (normalized?.getBoundingClientRect().top || 0) - (source?.getBoundingClientRect().bottom || 0)
          if (gap < 12) (scrollRoot || window).scrollBy(0, gap - 12)
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        }
      })
      const layout = await page.evaluate(() => {
        const bounds = selector => {
          const element = document.querySelector(selector)
          if (!element) return null
          const { top, bottom } = element.getBoundingClientRect()
          return { top, bottom }
        }
        return {
          viewportHeight: innerHeight,
          paperOverflow: getComputedStyle(document.querySelector('.paper')).overflow,
          sourcePosition: getComputedStyle(document.querySelector('.structure-source-panel')).position,
          source: bounds('.structure-source-panel'),
          normalized: bounds('.normalized-body'),
          ocr: bounds('.ocr-source'),
          editorial: bounds('.source-editorial-issues'),
        }
      })
      assert.equal(layout.paperOverflow, 'clip', `${label} 不能让纸面容器截断 sticky 原书对照：${JSON.stringify(layout)}`)
      assert.equal(layout.sourcePosition, 'sticky', `${label} 原书对照应继续跟随展开的 OCR 复核：${JSON.stringify(layout)}`)
      assert.ok(layout.source.top >= -1 && layout.source.bottom <= layout.viewportHeight + 1, `${label} OCR 展开滚动后原书对照必须仍在视口：${JSON.stringify(layout)}`)
      assert.ok(layout.ocr.bottom > 0 && layout.ocr.top < layout.viewportHeight, `${label} OCR 入口必须仍在当前视口：${JSON.stringify(layout)}`)
      assert.ok(layout.editorial.bottom > 0 && layout.editorial.top < layout.viewportHeight, `${label} OCR 修订说明必须仍可与原书对照：${JSON.stringify(layout)}`)
      if (width <= 850) {
        assert.ok(layout.normalized.top >= layout.source.bottom - 1 && layout.normalized.top < layout.viewportHeight, `${label} 规范正文必须与单页原书对照同屏：${JSON.stringify(layout)}`)
        assert.ok(layout.ocr.top >= layout.normalized.bottom - 1 && layout.ocr.top < layout.viewportHeight, `${label} OCR 入口必须紧跟规范正文并留在同屏：${JSON.stringify(layout)}`)
      }
    }
    await assertSourceSticksDuringExpandedOcr(1024, '1024px 桌面')
    await assertSourceSticksDuringExpandedOcr(1440, '1440px 桌面')
    await assertSourceSticksDuringExpandedOcr(390, '390px 手机')
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluate(() => {
      const scrollRoot = document.querySelector('.content-body')
      if (scrollRoot) scrollRoot.scrollTop = 0
      else window.scrollTo(0, 0)
    })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))

    assert.match(await page.$eval('.teaching-theme-selector', el => el.textContent), /教学主题\s*\(2\)/)
    assert.match(await page.$eval('.teaching-theme-selector', el => el.textContent), /原书第 9 页/)
    assert.match(await page.$eval('.teaching-theme-selector', el => el.textContent), /待人工复核/)
    assert.match(await page.$eval('.knowledge-outline', el => el.textContent), /本节知识点\s*\(1\)/)
    assert.equal((await page.$$('.knowledge-outline-item')).length, 1, '选中教学主题后只展示其知识点')
    assert.equal(await page.$eval('.point-figures img', el => el.getAttribute('src')), pointCropImage, '知识点栏只显示关联的独立裁图')
    assert.equal((await page.$$('.point-figures .page-preview-fallback')).length, 0, '知识点栏不能重复渲染公共原书整页')
    await page.evaluate(() => [...document.querySelectorAll('.teaching-theme-item')].find(el => el.textContent.includes('三角形的角')).click())
    await page.waitForFunction(() => document.querySelector('.teaching-theme-item.active')?.textContent.includes('三角形的角'))
    await page.waitForFunction(() => document.querySelector('.knowledge-outline-item.active')?.textContent.includes('三角形内角和'))
    assert.match(await page.$eval('.knowledge-outline', el => el.textContent), /当前主题：三角形的角 · 原书第 10 页/)
    assert.match(await page.$eval('.point-figures', el => el.textContent), /没有独立裁图；原书第 10 页已在“PDF 原书页对照”中显示，请据此核对图文关系。/, '缺裁图时应明确复用公共原书页对照')
    assert.equal((await page.$$('.point-figures img')).length, 0, '缺裁图时知识点栏不能再渲染整页')
    assert.equal(await page.$eval('.structure-source-panel img', el => el.getAttribute('src')), sourcePageImage, '缺裁图时公共原书对照保留唯一整页')
    assert.equal((await page.$$('.page-preview-fallback')).length, 0, '页面不能保留知识点整页 fallback')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, '桌面知识点目录和原图栏不能产生横向滚动')
    await page.evaluate(() => [...document.querySelectorAll('.teaching-theme-item')].find(el => el.textContent.includes('三角形的基本概念')).click())
    await page.waitForFunction(() => document.querySelector('.teaching-theme-item.active')?.textContent.includes('三角形的基本概念'))
    for (const { width, label } of [{ width: 320, label: '320px 手机' }, { width: 430, label: '430px 手机' }, { width: 1024, label: '1024px 平板' }]) {
      await page.setViewport({ width, height: 844 })
      await page.waitForFunction(() => document.querySelector('.structure-source-panel')?.getBoundingClientRect().width > 0)
      if (width <= 850) {
        await page.evaluate(async () => {
          const source = document.querySelector('.structure-source-panel')
          const currentBody = document.querySelector('.normalized-body')
          document.querySelector('.structure-block')?.scrollIntoView({ block: 'start' })
          await new Promise(resolve => requestAnimationFrame(resolve))
          const gap = (currentBody?.getBoundingClientRect().top || 0) - (source?.getBoundingClientRect().bottom || 0)
          if (gap < 12) (document.querySelector('.content-body') || window).scrollBy(0, gap - 12)
        })
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      } else {
        await page.evaluate(async () => {
          const ocr = document.querySelector('.ocr-source')
          if (ocr instanceof HTMLDetailsElement) ocr.open = true
          ocr?.scrollIntoView({ block: 'start' })
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        })
      }
      const candidateLayout = await page.evaluate(() => {
        const bounds = selector => {
          const element = document.querySelector(selector)
          if (!element) return null
          const { left, right, top, bottom, width, height } = element.getBoundingClientRect()
          return { left, right, top, bottom, width, height }
        }
        return {
          viewportWidth: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          body: bounds('.structured-body'),
          source: bounds('.structure-source-panel'),
          themes: bounds('.teaching-theme-selector'),
          outline: bounds('.knowledge-outline'),
          normalizedBody: bounds('.normalized-body'),
          ocr: bounds('.ocr-source'),
          sourcePosition: getComputedStyle(document.querySelector('.structure-source-panel')).position,
          sourcePreviewCount: document.querySelectorAll('.structure-source-panel > figure').length,
          sourceBeforeBody: Boolean(document.querySelector('.structure-source-panel')?.compareDocumentPosition(document.querySelector('.structured-body')) & Node.DOCUMENT_POSITION_FOLLOWING),
          candidateFontSize: Number.parseFloat(getComputedStyle(document.querySelector('.candidate-state')).fontSize),
        }
      })
      assert.equal(candidateLayout.scrollWidth > candidateLayout.viewportWidth + 1, false, `${label} 不能横向滚动：${JSON.stringify(candidateLayout)}`)
      assert.ok(candidateLayout.candidateFontSize >= 12, `${label} 候选状态文字必须可读：${JSON.stringify(candidateLayout)}`)
      for (const [name, bounds] of Object.entries({ body: candidateLayout.body, source: candidateLayout.source, themes: candidateLayout.themes, outline: candidateLayout.outline })) {
        assert.ok(bounds.left >= -1 && bounds.right <= candidateLayout.viewportWidth + 1, `${label} ${name} 不能溢出视口：${JSON.stringify(candidateLayout)}`)
      }
      if (width <= 850) {
        assert.ok(Math.abs(candidateLayout.source.left - candidateLayout.body.left) <= 1, `${label} 原书对照应落在正文同一列：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourcePosition, 'sticky', `${label} 原书页预览必须随当前正文保持可见：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourceBeforeBody, true, `${label} 原书页预览不能放在全文之后：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourcePreviewCount, 1, `${label} 当前复核只能显示一张原书页预览：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.source.top >= -1 && candidateLayout.source.bottom <= 845, `${label} 原书页预览必须留在当前视口：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.normalizedBody.top >= candidateLayout.source.bottom - 1 && candidateLayout.normalizedBody.top < 844, `${label} 当前正文必须和原书页预览同屏：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.ocr.top >= candidateLayout.normalizedBody.bottom - 1 && candidateLayout.ocr.top < 844, `${label} OCR 入口必须和当前正文、原书页预览同屏：${JSON.stringify(candidateLayout)}`)
      } else if (Math.abs(candidateLayout.source.left - candidateLayout.body.left) <= 1) {
        assert.ok(Math.abs(candidateLayout.source.width - candidateLayout.body.width) <= 1, `${label} 纵向布局的原书对照与正文应使用同一阅读列：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourcePosition, 'sticky', `${label} OCR 复核时原书页预览必须保持可用：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourceBeforeBody, true, `${label} 原书对照必须在正文之前：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.body.width >= 460, `${label} 原书纵向排列时正文阅读列必须可读：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.ocr.width >= 460, `${label} 原书纵向排列时 OCR 原文不能压缩成窄列：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.source.top >= -1 && candidateLayout.source.bottom <= 845, `${label} OCR 展开后原书对照必须仍在视口：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.ocr.top >= -1 && candidateLayout.ocr.bottom <= 845, `${label} OCR 原文必须与原书对照同屏：${JSON.stringify(candidateLayout)}`)
      } else {
        assert.ok(candidateLayout.source.left >= candidateLayout.body.right + 10, `${label} 原书对照应保持右侧并列：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.body.width >= 385, `${label} 保留原书右栏时正文阅读列必须可读：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.ocr.width >= 385, `${label} 保留原书右栏时 OCR 原文不能压缩成窄列：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.source.width >= 200, `${label} 原书对照必须保留可用预览宽度：${JSON.stringify(candidateLayout)}`)
        assert.equal(candidateLayout.sourcePosition, 'sticky', `${label} OCR 复核时原书页预览必须保持可用：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.source.top >= -1 && candidateLayout.source.bottom <= 845, `${label} OCR 展开后原书对照必须仍在视口：${JSON.stringify(candidateLayout)}`)
        assert.ok(candidateLayout.ocr.top >= -1 && candidateLayout.ocr.bottom <= 845, `${label} OCR 原文必须与原书对照同屏：${JSON.stringify(candidateLayout)}`)
      }
    }
    await page.setViewport({ width: 1440, height: 900 })

    await page.evaluate(() => [...document.querySelectorAll('.point-button')].find(el => el.textContent.includes('1-6 回顾与思考')).click())
    await page.waitForFunction(() => document.querySelector('.paper-head h2')?.textContent.includes('1-6 回顾与思考'))
    assert.match(new URL(page.url()).search, /reviewCourse=1/)
    assert.match(new URL(page.url()).search, /reviewOffline=1-6/)
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.paper-head h2')?.textContent.includes('1-6 回顾与思考'))
    assert.equal(new URL(page.url()).searchParams.get('reviewOffline'), '1-6', '刷新后应保留当前回顾候选')
    assert.match(await page.$eval('.candidate-state', el => el.textContent), /待人工复核\s*·\s*未入库\s*·\s*不可评分/, '原书独立回顾内容必须保持候选状态')
    assert.match(await page.$eval('.review-reference-point', el => el.textContent), /复用已学知识点\s*·\s*关联待核[\s\S]*1-1\s*·\s*三角形的定义与组成\s*·\s*待人工复核/, '回顾内容只复用已学知识点，关联仍待核')
    assert.match(await page.$eval('.question-relation', el => el.textContent), /复用既有知识点，逐题关联待核[\s\S]*不可评分/, '每道回顾题都必须保留逐题关联待核且不可评分')
    assert.equal(await page.$('.structure-warning'), null, '已有复用知识点时不得误报为未结构化')
    assert.equal(await page.$('.review'), null, '原书独立内容不得出现旧知识点审核面板')

    async function assertRecapSourcePage(candidate) {
      assert.match(await page.$eval('.structure-source-panel', el => el.textContent), new RegExp(`PDF 原书页对照[\\s\\S]*原书第 ${candidate.pageNumber} 页`), `${candidate.sectionCode} 顶部原书对照必须保持候选物理页`)
      const sourceRequest = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/source-file'), { timeout: 5000 })
      await page.click('.source-trigger')
      await sourceRequest
      await page.waitForSelector('.source-frame')
      assert.match(await page.$eval('.source-frame', frame => frame.getAttribute('src') || ''), new RegExp(`#page=${candidate.pageNumber}$`), `${candidate.sectionCode} 顶部“对照教材原书”不能回退到第 1 页`)
      await page.click('.drawer-head button')
      await page.waitForFunction(() => !document.querySelector('.source-mask'))
    }

    for (const candidate of recapCandidates) {
      if (candidate.sectionCode !== '1-6') {
        const selected = await page.evaluate(sectionCode => {
          const button = [...document.querySelectorAll('.point-button')].find(element => element.textContent.includes(`${sectionCode} 回顾与思考`))
          button?.click()
          return Boolean(button)
        }, candidate.sectionCode)
        assert.equal(selected, true, `${candidate.sectionCode} 回顾候选必须能从目录打开`)
        await page.waitForFunction(sectionCode => document.querySelector('.paper-head h2')?.textContent.includes(sectionCode), {}, candidate.sectionCode)
      }
      await assertRecapSourcePage(candidate)
    }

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
      if (pathname === '/api/auth/me') return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ activeRole: 'teacher', availableRoles: ['teacher'], permissions: [] }) })
      if (pathname === '/api/courses-admin/textbook-reviews') return request.respond({ status: 403, contentType: 'application/json', body: '{}' })
      return request.continue()
    })
    await deniedPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await deniedPage.waitForSelector('.notice.error')
    assert.match(await deniedPage.$eval('.notice.error', el => el.textContent), /缺少课程、知识库或教材范围读取授权（HTTP 403）/)
    assert.equal(await deniedPage.$('.workspace'), null, '列表失败时不应展示空白的章节与正文面板')
    assert.equal(await deniedPage.$('a[href="/teacher/textbook-knowledge-review"]'), null, '缺少读取权限的教师不应在菜单看到入口')

    const teacherContext = await browser.createBrowserContext()
    const teacherPage = await teacherContext.newPage()
    let teacherSourceReads = 0
    let teacherReviewPosts = 0
    const teacherResponse = (data) => JSON.stringify({ code: 200, message: '操作成功', data, timestamp: '2026-09-29T00:00:00.000Z' })
    await teacherPage.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'test-token'))
    await teacherPage.setRequestInterception(true)
    teacherPage.on('request', request => {
      const pathname = new URL(request.url()).pathname
      if (pathname === '/api/auth/me') return request.respond({ status: 200, contentType: 'application/json', body: teacherResponse({ activeRole: 'teacher', availableRoles: ['teacher'], permissions: ['course:view', 'knowledge_base:view'] }) })
      if (pathname === '/api/courses-admin/textbook-reviews') return request.respond({ status: 200, contentType: 'application/json', body: teacherResponse({ page: 1, pageSize: 20, total: 1, hasMore: false, items: [book(1, '数学上册', [point(101, '因式分解')])] }) })
      if (pathname === '/api/courses-admin/textbook-reviews/points/101') return request.respond({ status: 200, contentType: 'application/json', body: teacherResponse({ id: 101, name: '因式分解', courseId: 1, chapterId: 2, path: [{ id: 1, title: '第一章', type: 'chapter' }, { id: 2, title: '第一节', type: 'section' }], description: '教师只读的教材正文。', bodyState: 'present', sourcePrecision: 'lesson_candidate', sourceReason: null, source: { bindingId: 33, documentId: 8, documentVersionId: 9, documentVersionRef: 'v1', sectionVersionRef: 's1', pageNumber: 9 }, canPass: true, review: { status: 'pending', revision: 4, reviewedAt: null } }) })
      if (pathname.endsWith('/source-file')) { teacherSourceReads++; return request.respond({ status: 200, contentType: 'application/pdf', body: sourcePdf }) }
      if (pathname.endsWith('/review')) { teacherReviewPosts++; return request.respond({ status: 403, contentType: 'application/json', body: '{}' }) }
      return request.continue()
    })
    await teacherPage.goto(`${server.resolvedUrls.local[0]}teacher/textbook-knowledge-review`)
    await teacherPage.waitForFunction(() => Boolean(document.querySelector('.review-read-only, .notice.error')), { timeout: 5000 })
    assert.equal(await teacherPage.$('.review-read-only') !== null, true, `教师只读页面未加载：${await teacherPage.$eval('.textbook-review', el => el.textContent)}`)
    assert.equal(await teacherPage.$('a[href="/teacher/textbook-knowledge-review"]') !== null, true, '具备读取权限的教师应看到教材复核入口')
    assert.equal(await teacherPage.$('#review-note'), null, '教师只读页不得显示旧知识点审批备注')
    assert.equal(await teacherPage.$('.actions'), null, '教师只读页不得显示通过、有问题或重置按钮')
    await teacherPage.click('.source-trigger')
    await teacherPage.waitForSelector('.source-frame')
    assert.equal(teacherSourceReads, 1, '教师可读取当前教材原书')
    assert.equal(teacherReviewPosts, 0, '教师只读路径不得触发旧知识点审批写入')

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
    try {
      await browser?.close()
    } finally {
      try {
        await server?.close()
      } finally {
        if (ownsCacheDir) await rm(cacheDir, { recursive: true, force: true })
      }
    }
  }
})
