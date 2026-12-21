import 'reflect-metadata'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { uploadPlatformPdf, verifyCoachPdf } from './fixtures/coach-pdf-browser'
import { startTextbookBrowserFixture } from './fixtures/coach-textbook-flow-server'

const database = process.env.TEXTBOOK_PDF_FLOW_TEST_URL
const questions = [
  '只按我选的八上英语教材，第一单元的英文标题是什么？请举出本单元教材里的一种休闲活动。',
  '刚才的单元标题和“练书法”这个例子，分别在这本教材的哪一页？请给我能点开核对的同版 PDF 原页。',
  '教材有没有给出火星第一个游乐场的开园日期？',
  '只按这本英语教材 PDF 物理第 6 页回答，这页课文讲的是哪一种活动？',
  '只按这本英语教材 PDF 物理第 7 页回答，本页讲了什么？',
]
const title = 'Ready? UNIT A Fresh Start 1 A Fresh Start 1'
const activity = 'The class practises calligraphy after school.'
// Put the two problems used by the controlled reading test on their actual pages.
const eight = ['Title page of this synthetic school book.', title, activity,
  'Example 6. Two sticks are 5 cm and 8 cm long.\nCan you make a triangle with a third stick of 2 cm? How about 13 cm?',
  'UNIT 2 School Days. Section A.\nExample 9. Can three strings of lengths 7 cm, 11 cm and 15 cm form a triangle?',
  'A lesson on collecting shells on the shore.']
const seven = ['Title page of the separate synthetic school book.', 'UNIT 1 A Different World. Section A.',
  'They enjoy rowing a boat in the lake.', 'A lesson on tracing stars in the sky.',
  'UNIT 2 Winter Rain. Section A.', 'A lesson on making a lantern for a festival.']
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

async function pdf(pages: string[], large = false) {
  const book = await PDFDocument.create()
  book.setCreationDate(new Date('2026-01-01'))
  book.setModificationDate(new Date('2026-01-01'))
  for (const text of pages) book.addPage([600, 700]).drawText(text, { x: 24, y: 600, size: 12 })
  const bytes = Buffer.from(await book.save())
  if (!large) return bytes
  // Cross the desktop digest threshold without changing pages or xref offsets.
  const marker = bytes.lastIndexOf('startxref')
  assert.ok(marker > 0)
  return Buffer.concat([bytes.subarray(0, marker), Buffer.from(('%' + ' '.repeat(126) + '\n').repeat(8192)), bytes.subarray(marker)])
}

function vector(input: string) {
  const corpus = [...eight, ...seven]
  const index = corpus.findIndex(content => input.toLowerCase().includes(content.toLowerCase()))
  if (index >= 0) return Array.from({ length: 16 }, (_, i) => Number(i === index))
  const related = /单元|英语|Unit 1/i.test(input) && !input.includes('火星')
  return Array.from({ length: 16 }, (_, i) => related ? Number([1, 2, 7, 8].includes(i)) : Number(i === 15))
}

test('student automatically uses the uploaded edition, opens and reopens grounded pages, and gets no unrelated sources', {
  skip: !database, timeout: 180_000,
}, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.equal(new URL(database!).pathname, '/textbook_pdf_flow')
  const db = new PrismaClient({ datasources: { db: { url: database } } })
  const root = await mkdtemp(join(tmpdir(), 'textbook-student-flow-'))
  const output = process.env.TEXTBOOK_PDF_FLOW_EVIDENCE || root
  await mkdir(output, { recursive: true })
  let closeServer: undefined | (() => Promise<void>), closeBrowser: undefined | (() => Promise<void>)
  t.after(async () => {
    try { await closeBrowser?.() }
    finally {
      try { await closeServer?.() }
      finally { await db.$disconnect(); await rm(root, { recursive: true, force: true }) }
    }
  })
  for (const key of ['DOCUMENT_VERSION_RETRIEVAL_READ', 'DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS', 'TEXTBOOK_COACH_PILOT_TARGETS']) delete process.env[key]
  async function actor(username: string, roleName: string) {
    const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, displayName: roleName }, update: {} })
    return db.user.create({ data: { username, name: username, password: 'synthetic-only', roles: { create: { roleId: role.id } } } })
  }
  const admin = await actor('synthetic-pdf-admin', 'admin_super')
  const student = await actor('synthetic-pdf-learner', 'student')
  const g7 = await db.grade.create({ data: { code: 'flow-7', name: '七年级' } })
  const g8 = await db.grade.create({ data: { code: 'flow-8', name: '八年级' } })
  const english = await db.subject.create({ data: { code: 'flow-en', name: '英语' } })
  const math = await db.subject.create({ data: { code: 'flow-ma', name: '数学' } })
  await db.studentProfile.create({ data: { userId: student.id, gradeId: g8.id } })
  async function textbook(name: string, gradeId: number, subjectId: number) {
    const book = await db.knowledgeBase.create({ data: { name: '【教材】' + name, gradeId, subjectId, status: 1, createdById: admin.id } })
    await db.knowledgeBasePermission.create({ data: { knowledgeBaseId: book.id, grantType: 'user', grantId: student.id, permissionLevel: 'view', createdById: admin.id } })
    return book
  }
  const distractor = await textbook('七年级上册英语（合成）', g7.id, english.id)
  const expected = await textbook('八年级上册英语（合成）', g8.id, english.id)
  const preparing = await textbook('八年级上册数学（合成）', g8.id, math.id)
  await db.aiModel.create({ data: { name: 'synthetic', displayName: '合成模型', provider: 'ollama',
    modelCode: 'synthetic', maxTokensLimit: 1024, encryptedApiKey: 'unused-test-value', isDefault: 1, allowStudentSelect: 1, connectionStatus: 1 } })
  const modelInputs: Array<{ kbIds: number[]; versionIds: number[]; suppliedPages: number[]; titleFound: boolean; activityFound: boolean }> = []
  const model = { async answerWithModelStream(question: string, chunks: Array<{ content: string; documentVersionId: number; knowledgeBaseId: number; pageStart?: number; citationUnavailable?: true }>) {
    const titleLabel = chunks.findIndex(chunk => chunk.content.includes(title)) + 1
    const exampleLabel = chunks.findIndex(chunk => chunk.content.includes(activity)) + 1
    modelInputs.push({ kbIds: [...new Set(chunks.map(chunk => chunk.knowledgeBaseId))],
      versionIds: [...new Set(chunks.map(chunk => chunk.documentVersionId))], suppliedPages: chunks.flatMap(chunk => chunk.pageStart ? [chunk.pageStart] : []), titleFound: !!titleLabel, activityFound: !!exampleLabel })
    const stream = async function* () {
      const pageRequest = /物理第\s*(\d+)\s*页/.exec(question)
      if (pageRequest) {
        const match = chunks.findIndex(chunk => chunk.pageStart === Number(pageRequest[1]) && /collecting (\w+) on the shore/i.test(chunk.content))
        if (match < 0) yield '没有找到指定原页里的活动依据。'
        else yield '这一页写了在海边收集 ' + /collecting (\w+) on the shore/i.exec(chunks[match].content)![1] + '。[S' + (match + 1) + ']'
      } else if (question.includes('火星') || !titleLabel || !exampleLabel) yield '本册教材没有给出这个问题的依据。'
      else {
        const opening = chunks[titleLabel - 1]
        assert.equal(Boolean(opening.citationUnavailable), !opening.pageStart)
        yield '第一单元的英文标题是 A Fresh Start。' + (opening.citationUnavailable ? '' : '[S' + titleLabel + ']')
        yield '一种休闲活动是练书法（practice calligraphy）。[S' + exampleLabel + ']'
      }
    }
    return { stream: stream(), sources: [] }
  } }
  let conflictingOpeningVersion: number | undefined
  // Corrupt only the page metadata received by the citation reader.
  // The uploaded PDF and its ready artifacts stay immutable throughout.
  const citationReader = db.$extends({ query: { documentVersionBlock: {
    async findMany({ args, query }) {
      const blocks = await query(args)
      if (!conflictingOpeningVersion || args.where?.documentVersionId !== conflictingOpeningVersion) return blocks
      return blocks.map(block => block.content?.includes(title)
        ? { ...block, source: { pageNumber: 1, pageStart: 1, pageEnd: 1, sourcePages: [1] } }
        : block)
    },
  } } }) as unknown as PrismaClient
  const { app, token, wireFailures } = await startTextbookBrowserFixture(db, root, model, vector, citationReader)
  closeServer = () => app.close()
  const base = await app.getUrl()
  const headers = { authorization: 'Bearer ' + token(admin, 'admin_super') }
  const puppeteer = require('../../frontend/node_modules/puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true, args: ['--no-sandbox', '--disable-background-networking'] })
  closeBrowser = () => browser.close()
  async function upload(id: number, pages: string[], thirdHeading?: string) {
    const start = performance.now()
    const bytes = await pdf(pages, id === expected.id), form = new FormData()
    form.append('source', new Blob([bytes], { type: 'application/pdf' }), 'synthetic-' + id + '.pdf')
    const toc = [{ title: pages[1] === title ? 'UNIT 1 A Fresh Start' : pages[1].replace('. Section A.', ''), page: 2 }, { title: pages[4].split('\n')[0].replace('. Section A.', ''), page: 5 }]
    if (thirdHeading) toc.push({ title: thirdHeading, page: 6 })
    form.append('toc', JSON.stringify(toc))
    const response = id === expected.id && !thirdHeading
      ? await uploadPlatformPdf({ browser, base, access: token(admin, 'admin_super'), root, output, bytes, id, toc })
      : await fetch(base + '/api/knowledge-admin/' + id + '/documents/textbook-pdf', { method: 'POST', headers, body: form })
    const accepted = await response.json()
    assert.equal(response.status, 202, JSON.stringify(accepted))
    const job = accepted.data ?? accepted
    for (let i = 0; i < 200; i++) {
      const r = await fetch(base + '/api/knowledge-admin/documents/' + job.documentId + '/processing?jobRef=' + encodeURIComponent(job.jobRef), { headers })
      const envelope = await r.json(), result = envelope.data ?? envelope
      if (result.status === 'failed') assert.fail('import failed ' + JSON.stringify(result))
      if (result.stage !== 'published') { await sleep(100); continue }
      assert.equal(result.result.sourceHash, hash(bytes))
      assert.equal(result.result.totalEmbeddings, pages.length)
      const v = await db.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: result.result.versionRef } })
      return { id: job.documentId, versionId: v.id, sha256: hash(bytes), processedMs: Math.round(performance.now() - start) }
    }
    throw new Error('import did not publish')
  }
  const wrong = await upload(distractor.id, seven)
  const edition = await upload(expected.id, eight)
  await t.test('physical page reads preserve student role, active material, exact version and stored bytes', async () => {
    const pageUrl = new URL(`/api/student/sources/${edition.id}/pages/2`, base)
    pageUrl.searchParams.set('fileHash', edition.sha256)
    pageUrl.searchParams.set('documentVersionId', String(edition.versionId))
    const learnerHeaders = { authorization: 'Bearer ' + token(student, 'student') }
    assert.equal((await fetch(pageUrl)).status, 401)
    assert.equal((await fetch(pageUrl, { headers })).status, 403)
    const noVersion = new URL(pageUrl)
    noVersion.searchParams.delete('documentVersionId')
    assert.equal((await fetch(noVersion, { headers: learnerHeaders })).status, 400)
    const wrongVersion = new URL(pageUrl)
    wrongVersion.searchParams.set('documentVersionId', String(wrong.versionId))
    assert.equal((await fetch(wrongVersion, { headers: learnerHeaders })).status, 404)
    const wrongHash = new URL(pageUrl)
    wrongHash.searchParams.set('fileHash', '0'.repeat(64))
    assert.equal((await fetch(wrongHash, { headers: learnerHeaders })).status, 404)
    await db.knowledgeBase.update({ where: { id: expected.id }, data: { isActive: 0 } })
    try {
      assert.equal((await fetch(pageUrl, { headers: learnerHeaders })).status, 404)
    } finally {
      await db.knowledgeBase.update({ where: { id: expected.id }, data: { isActive: 1 } })
    }
    const version = await db.knowledgeDocumentVersion.findUniqueOrThrow({ where: { id: edition.versionId }, include: { source: true } })
    assert.ok(version.source)
    const file = join(root, 'sources', version.source.storageObjectRef)
    const original = await readFile(file)
    const corrupted = Buffer.from(original)
    corrupted[corrupted.length - 3] ^= 1
    await writeFile(file, corrupted)
    try {
      assert.equal((await fetch(pageUrl, { headers: learnerHeaders })).status, 404)
    } finally {
      await writeFile(file, original)
    }
  })
  async function openStudentPage(context: any) {
    const page = await context.newPage()
    page.setDefaultTimeout(12_000)
    await page.setViewport({ width: 1280, height: 850 })
    await page.evaluateOnNewDocument((origin: string, access: string) => {
      if (location.origin === origin) { localStorage.setItem('xy-token', access); localStorage.setItem('xy-role', 'student') }
    }, base, token(student, 'student'))
    return page
  }
  await t.test('an unavailable book is explained on direct request, excluded from usable results, and leaves the question unsent', async () => {
    const isolated = await browser.createBrowserContext()
    try {
      const preparingPage = await openStudentPage(isolated)
      await preparingPage.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
      await preparingPage.waitForSelector('.chat-input', { visible: true })
      await preparingPage.type('.chat-input', '只按八上数学教材说明三角形有几条边？')
      const rejected = preparingPage.waitForResponse((r: any) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/student/chat-sessions')
      await preparingPage.click('.send-btn:not(:disabled)')
      const response = await rejected, body = await response.json()
      assert.equal(response.status(), 409)
      assert.equal(body.errorCode, 'textbook_selection_required')
      assert.match(body.message, /准备中/)
      await preparingPage.waitForSelector('#coach-material-picker', { visible: true })
      await preparingPage.waitForFunction(() => Array.from(document.querySelectorAll('.el-message')).some(el => el.textContent?.includes('准备中')))
      await preparingPage.type('.coach-material-search', '数学')
      await preparingPage.waitForFunction(() => document.querySelector('.kb-list-scroll[aria-busy="false"] .kb-empty')?.textContent?.includes('没有找到匹配教材'))
      assert.equal(await preparingPage.$('#coach-material-picker .kb-option'), null)
      assert.match(await preparingPage.$eval('.kb-header-title', (el: HTMLElement) => el.innerText), /0 本/)
      assert.equal(await preparingPage.$eval('.chat-input', (el: HTMLTextAreaElement) => el.value), '只按八上数学教材说明三角形有几条边？')
      assert.equal(await db.chatSession.count({ where: { userId: student.id } }), 0)
      await preparingPage.screenshot({ path: join(output, 'preparing-book.png') })
    } finally { await isolated.close() }
  })
  const page = await openStudentPage(browser)
  const createBodies: any[] = [], opened: Array<{ physicalPage: number; sha256: string; visibleMs: number; pageBytes: number }> = [], usefulMs: number[] = []
  const requestedSources: URL[] = [], faults: string[] = [], streamEvents: string[] = []
  page.on('request', (req: any) => {
    const url = new URL(req.url())
    if (req.method() === 'POST' && url.pathname === '/api/student/chat-sessions') createBodies.push(JSON.parse(req.postData()))
    if (url.pathname.endsWith('/messages/stream')) streamEvents.push(req.method() + ' ' + url.pathname + ' ' + req.postData())
    if (url.pathname.endsWith('/access-url')) requestedSources.push(url)
  })
  page.on('requestfailed', (req: any) => { if (req.url().includes('/messages/stream')) streamEvents.push(req.failure()?.errorText || 'failed') })
  page.on('console', (record: any) => { if (record.type() === 'error') faults.push(record.text()) })
  page.on('requestfinished', async (req: any) => {
    if (!req.url().endsWith('/messages/stream')) return
    const stream = await req.response()?.text().catch(() => '')
    streamEvents.push('HTTP ' + req.response()?.status() + ' ' + (stream || '').slice(-1100))
  })
  page.on('pageerror', (error: Error) => faults.push(error.message))
  page.on('response', (reply: any) => { const path = new URL(reply.url()).pathname; if (reply.status() >= 400 && path.startsWith('/api/')) faults.push(reply.status() + ' ' + path) })
  async function turn(index: number, marker: string) {
    await page.waitForSelector('.chat-input:not(:disabled)', { visible: true })
    await page.type('.chat-input', questions[index])
    await page.waitForSelector('.send-btn:not(:disabled)', { visible: true })
    const start = performance.now()
    await page.click('.send-btn')
    await page.waitForFunction((idx: number, text: string) => document.querySelectorAll('.message-row.assistant .msg-text')[idx]?.textContent?.includes(text), { polling: 'raf' }, index, marker)
    usefulMs.push(Math.round(performance.now() - start))
    await page.waitForFunction(() => !document.querySelector('.stop-btn'))
    assert.ok(usefulMs[index] <= 5000, 'useful response took ' + usefulMs[index] + 'ms')
  }
  const recordRun = process.env.TEXTBOOK_PDF_FLOW_RECORD === '1'
  async function openTurnPages(index: number, physicalPages = [2, 3], activePage = page, accessRequests = requestedSources) {
    const answers = await activePage.$$('.message-row.assistant')
    const details = await answers[index].$('details.answer-evidence:not([open]) > summary')
    if (details) await details.click()
    const cards = await answers[index].$$('.source-card')
    assert.equal(cards.length, physicalPages.length)
    for (const [offset, p] of physicalPages.entries()) {
      const originalRequests = accessRequests.length
      const pageResponse = activePage.waitForResponse((response: any) => new URL(response.url()).pathname === `/api/student/sources/${edition.id}/pages/${p}`)
      const clickedAt = performance.now()
      await cards[offset].click()
      const preview = await pageResponse
      assert.equal(preview.status(), 200)
      assert.equal(preview.headers()['content-type'], 'image/png')
      assert.equal(preview.headers()['cache-control'], 'private, no-store')
      assert.equal(new URL(preview.url()).searchParams.get('documentVersionId'), String(edition.versionId))
      assert.equal(new URL(preview.url()).searchParams.get('fileHash'), edition.sha256)
      await activePage.waitForFunction((physical: number) => {
        const image = document.querySelector<HTMLImageElement>('.coach-source-page-image')
        return image && image.naturalWidth > 0 && image.alt.includes(String(physical)) && image.getBoundingClientRect().width > 0
      }, {}, p)
      const visibleMs = Math.round(performance.now() - clickedAt)
      if (recordRun) await activePage.screenshot({ path: join(output, `physical-${p}-${opened.length}.png`) })
      assert.equal(accessRequests.length, originalRequests, 'single-page reading does not request a whole-file ticket')
      const pending = browser.waitForTarget((target: any) => target.url().startsWith(base + '/api/student/source-files/') && target.url().endsWith('#page=' + p), { timeout: 10_000 })
      await activePage.locator('aria/打开完整 PDF').click()
      const target = await pending
      if (recordRun) await sleep(450)
      const url = new URL(target.url())
      assert.equal(url.pathname, '/api/student/source-files/' + edition.id)
      const signedFor = accessRequests.at(-1)!
      assert.equal(signedFor.searchParams.get('documentVersionId'), String(edition.versionId))
      assert.equal(signedFor.searchParams.get('fileHash'), edition.sha256)
      const download = await fetch(url)
      assert.equal(download.headers.get('content-type'), 'application/pdf')
      const received = Buffer.from(await download.arrayBuffer())
      assert.equal(hash(received), edition.sha256)
      // Avoid leaving Poppler waiting for EOF on a synchronous stdin pipe.
      // Use the exact bytes just downloaded, never the fixture's source PDF.
      const downloaded = join(root, 'received-' + opened.length + '.pdf')
      await writeFile(downloaded, received, { flag: 'wx', mode: 0o600 })
      const rendered = execFileSync('pdftoppm', ['-f', String(p), '-l', String(p), '-scale-to', '1800', '-singlefile', '-png', downloaded], { timeout: 10_000 })
      const previewBytes = Buffer.from(await preview.buffer())
      assert.deepEqual(previewBytes, rendered, 'the visible page comes from the exact original PDF physical page')
      const physicalText = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), downloaded, '-'], { timeout: 10_000, encoding: 'utf8' }).trim()
      assert.equal(physicalText, eight[p - 1])
      opened.push({ physicalPage: p, sha256: hash(received), visibleMs, pageBytes: previewBytes.length })
      await (await target.page())?.close()
      await activePage.bringToFront()
    }
  }
  const recording = recordRun ? await page.screencast({ path: join(output, 'student-flow.webm'), fps: 12 }) : undefined
  try {
    await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
    if (recording) {
      await page.waitForSelector('.chat-input', { visible: true })
      await page.screenshot({ path: join(output, 'before-question.png') })
      await sleep(900)
    }
    await turn(0, 'A Fresh Start')
    assert.equal(createBodies.length, 1)
    assert.equal(createBodies[0].initialTextbookQuestion, questions[0])
    assert.equal(createBodies[0].kbIds, undefined)
    const session = await db.chatSession.findFirstOrThrow({ where: { userId: student.id } })
    assert.deepEqual(JSON.parse(session.selectedKbIds!), [expected.id])
    assert.match(await page.$eval('.current-textbook', (el: HTMLElement) => el.innerText), /八年级上册英语/)
    const rows = () => db.chatMessage.findMany({ where: { sessionId: session.id, role: 'assistant' }, orderBy: { id: 'asc' }, select: { content: true, sources: true, textbookRetrievalTrace: true } })
    for (const i of [0, 1]) {
      if (i) await turn(i, '可点击下方的同版教材原页')
      await page.waitForFunction((n: number) => document.querySelectorAll('.source-card').length === n, {}, 2 * (i + 1))
      const before = await rows()
      assert.equal(before.length, i + 1)
      const row = before[i], sources = row.sources as any[]
      const trace = row.textbookRetrievalTrace as any
      assert.equal(trace.mode, 'versioned')
      assert.ok(trace.candidateCount > 0)
      assert.equal(trace.sourceCount, 2)
      assert.equal(trace.reason, null)
      assert.deepEqual(sources.map(src => [src.documentId, src.documentVersionId, src.pageStart]), [[edition.id, edition.versionId, 2], [edition.id, edition.versionId, 3]])
      assert.deepEqual((row.textbookRetrievalTrace as any).kbIds, [expected.id])
      if (!i) { assert.match(row.content, /A Fresh Start/); assert.match(row.content, /练书法/); assert.doesNotMatch(row.content, /Different World|rowing/i) }
      await openTurnPages(i)
      await page.screenshot({ path: join(output, 'turn-' + (i + 1) + '-before-refresh.png') })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction((n: number) => document.querySelectorAll('.source-card').length === n, {}, 2 * (i + 1))
      assert.deepEqual(await rows(), before)
      const displayed = await page.$$eval('.message-row.assistant .msg-text', (elements: Element[]) => elements.map(el => el.textContent || ''))
      assert.match(displayed[0], /A Fresh Start/)
      assert.match(displayed[0], /练书法/)
      if (i) assert.match(displayed[1], /同版教材原页/)
      await openTurnPages(i)
      await page.screenshot({ path: join(output, 'turn-' + (i + 1) + '-after-refresh.png') })
      if (recording) await sleep(1600)
    }
    const modelCallsBeforeUnmatchedQuestion = modelInputs.length
    await turn(2, '没有找到支持这道题的正文')
    const third = (await rows())[2]
    assert.equal(Array.isArray(third.sources) ? third.sources.length : 0, 0)
    assert.match(third.content, /没有|未能|未找到/)
    assert.equal((third.textbookRetrievalTrace as any).sourceCount, 0)
    assert.equal((third.textbookRetrievalTrace as any).candidateCount, 0)
    assert.equal((third.textbookRetrievalTrace as any).reason, 'no_relevant_content')
    assert.equal(modelInputs.length, modelCallsBeforeUnmatchedQuestion, 'zero-scoring book pages must not reach the answer model')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelectorAll('.message-row.assistant').length === 3)
    assert.equal((await (await page.$$('.message-row.assistant'))[2].$$('.source-card')).length, 0)
    assert.deepEqual(modelInputs[0], { kbIds: [expected.id], versionIds: [edition.versionId], suppliedPages: [2, 3], titleFound: true, activityFound: true })
    await page.screenshot({ path: join(output, 'without-evidence-after-refresh.png') })
    await turn(3, '在海边收集 shells')
    const fourth = (await rows())[3]
    const pageTrace = fourth.textbookRetrievalTrace as any
    assert.equal(pageTrace.verifiedPageCount, 1)
    assert.equal(pageTrace.topScore, null)
    assert.match(fourth.content, /收集 shells/)
    assert.deepEqual((fourth.sources as any[]).map(src => [src.documentVersionId, src.pageStart, src.pageEnd]), [[edition.versionId, 6, 6]])
    await openTurnPages(3, [6])
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelectorAll('.source-card').length === 5)
    assert.deepEqual((await rows())[3], fourth)
    await openTurnPages(3, [6])
    assert.deepEqual(modelInputs.at(-1)?.suppliedPages, [6])
    const modelCalls = modelInputs.length
    await turn(4, '没有找到可核对的同版 PDF 指定原页')
    assert.equal(modelInputs.length, modelCalls, 'a missing physical page must not be sent as evidence')
    const last = (await rows())[4]
    assert.equal((last.textbookRetrievalTrace as any).sourceCount, 0)
    assert.equal(Array.isArray(last.sources) ? last.sources.length : 0, 0)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.message-row.assistant .msg-text')).at(-1)?.textContent?.includes('没有找到可核对的同版 PDF 指定原页'))
    assert.equal((await (await page.$$('.message-row.assistant'))[4].$$('.source-card')).length, 0)
    assert.deepEqual((await rows())[4], last)
    await t.test('ordinary English answer survives an opening-page conflict and the original follow-up can reopen the verified PDF', async () => {
      const isolated = await browser.createBrowserContext()
      try {
        conflictingOpeningVersion = edition.versionId
        const studentPage = await openStudentPage(isolated)
        await studentPage.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
        const accessUrls: URL[] = []
        studentPage.on('request', (request: any) => {
          const url = new URL(request.url())
          if (url.pathname.endsWith('/access-url')) accessUrls.push(url)
        })
        const timings: number[] = []
        const ask = async (question: string, position: number) => {
          await studentPage.waitForSelector('.chat-input:not(:disabled)', { visible: true })
          await studentPage.type('.chat-input', question)
          const start = performance.now()
          await studentPage.click('.send-btn:not(:disabled)')
          await studentPage.waitForFunction((index: number) => {
            const reply = document.querySelectorAll('.message-row.assistant .msg-text')[index]?.textContent
            return Boolean(reply?.trim()) && !document.querySelector('.stop-btn')
          }, {}, position)
          timings.push(Math.round(performance.now() - start))
          return await studentPage.$$eval('.message-row.assistant .msg-text', (elements: Element[], i: number) => elements[i].textContent || '', position)
        }
        const first = await ask(questions[0], 0)
        assert.match(first, /A Fresh Start.*练书法/s)
        assert.doesNotMatch(first, /\[S2\]|物理第\s*[12]\s*页/)
        const firstRow = (await studentPage.$$('.message-row.assistant'))[0]
        assert.equal((await firstRow.$$('.source-card')).length, 1)
        assert.deepEqual(modelInputs.at(-1), { kbIds: [expected.id], versionIds: [edition.versionId],
          suppliedPages: [3], titleFound: true, activityFound: true })

        conflictingOpeningVersion = undefined
        const follow = await ask(questions[1], 1)
        assert.match(follow, /物理第 2 页.*物理第 3 页/s)
        const visible = async () => studentPage.$$eval('.message-row.assistant .msg-text', (elements: Element[]) => elements.map(el => el.textContent))
        const before = await visible()
        for (const refreshed of [false, true]) {
          if (refreshed) {
            await studentPage.reload({ waitUntil: 'domcontentloaded' })
            await studentPage.waitForFunction(() => document.querySelectorAll('.source-card').length === 3)
            assert.deepEqual(await visible(), before)
          }
          const responses = await studentPage.$$('.message-row.assistant')
          assert.equal((await responses[0].$$('.source-card')).length, 1)
          await openTurnPages(1, [2, 3], studentPage, accessUrls)
        }
        assert.ok(timings.every(value => value <= 5000), JSON.stringify(timings))
        t.diagnostic('original prompts: visible and settled in ' + timings.join('ms / ') + 'ms; PDF 2/3 reopened after refresh')
      } finally {
        conflictingOpeningVersion = undefined
        await isolated.close()
      }
    })
    const savedBeforePublication = await rows()
    const successor = await upload(expected.id, eight, 'Activity appendix')
    assert.equal(successor.id, edition.id)
    assert.equal(successor.sha256, edition.sha256)
    assert.notEqual(successor.versionId, edition.versionId)
    const published = await db.knowledgeDocument.findUniqueOrThrow({ where: { id: edition.id } })
    assert.equal(published.currentReadyVersionId, successor.versionId)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelectorAll('.source-card').length === 5)
    assert.deepEqual(await rows(), savedBeforePublication)
    await openTurnPages(0)
    await openTurnPages(1)
    await page.screenshot({ path: join(output, 'old-citations-after-successor.png') })
    if (recording) await sleep(1800)
    assert.deepEqual(faults, [])
    assert.deepEqual(wireFailures, [])
    const report = { sourceBaseline: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      browser: await browser.version(), studentBundle: await page.evaluate(() => performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname).find(path => /\/AiTeacher-[^/]+\.js$/.test(path))),
      environment: 'isolated Chrome / Nest / PostgreSQL, deterministic answer, quality model, and embedding',
      edition, successor, wrong, preparingKbId: preparing.id, usefulMs, opened, modelInputs,
      turns: (await rows()).map(row => ({ content: row.content, trace: row.textbookRetrievalTrace, pages: (row.sources as any[] || []).map(s => s.pageStart) })), faults }
    await writeFile(join(output, 'result.json'), JSON.stringify(report, null, 2))
    t.diagnostic(JSON.stringify(report))
    await t.test('PDF questions keep the original coach, split view, native grading, access control and history', async () => {
      const other = await actor('synthetic-pdf-other', 'student')
      await verifyCoachPdf({ db, root, output, browser, student, other, kbId: expected.id, vector, book: await pdf(eight, true) })
    })
  } catch (error) {
    const saved = await db.chatMessage.findMany({ where: { session: { userId: student.id }, role: 'assistant' }, select: { content: true, sources: true, textbookRetrievalTrace: true } })
    const editionOutlines = await db.documentOutlineVersion.findMany({ where: { documentVersionId: edition.versionId },
      select: { chapterLabel: true, chapterTitle: true, pageStart: true, pageEnd: true }, orderBy: { sortOrder: 'asc' } })
    const relevantChunks = (await db.documentVersionChunk.findMany({ where: { documentVersionId: edition.versionId }, orderBy: { chunkIndex: 'asc' } }))
      .filter(row => [2, 3].includes((row.metadata as any).pageStart)).map(row => ({ content: row.content, page: (row.metadata as any).pageStart,
        chapter: (row.metadata as any).chapterPath, blocks: row.blockIdRange }))
    t.diagnostic(JSON.stringify({ faults, wireFailures, streamEvents, createBodies, modelInputs, saved, usefulMs, editionOutlines, relevantChunks, observed: (await page.evaluate(() => document.body.innerText)).slice(-2100) }))
    await page.screenshot({ path: join(output, 'failure.png') })
    throw error
  } finally {
    await recording?.stop()
  }
})
