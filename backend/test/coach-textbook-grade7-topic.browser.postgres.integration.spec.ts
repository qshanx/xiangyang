import 'reflect-metadata'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { PrismaClient } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { LlmService } from '../src/rag/llm.service'
import { startTextbookBrowserFixture } from './fixtures/coach-textbook-flow-server'

const database = process.env.TEXTBOOK_MATH_FLOW_TEST_URL
const questions = ['我想学三角形的三边关系', '如果两边分别是 3 和 4，第三边可以等于 7 吗？为什么？']
const rule = 'a + b > c, a + c > b, and b + c > a'
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

async function makeBook(grade: 'seven' | 'eight') {
  const pdf = await PDFDocument.create()
  for (let page = 1; page <= 15; page++) {
    const header = 'Synthetic ' + grade + ' mathematics leaf ' + page + '.'
    const body = page === 14 ? 'Congruent triangles have equal corresponding angles.'
      : page !== 15 ? 'Number pattern ' + page + '.' : grade === 'seven'
      ? 'Triangle inequalities: ' + rule + '. Example: 3 + 4 = 7 gives a line, not a triangle.'
      : 'Triangle area equals one half of the base times the height.'
    pdf.addPage([600, 700]).drawText(header + '\n' + body, { x: 24, y: 610, size: 11, maxWidth: 550, lineHeight: 16 })
  }
  return Buffer.from(await pdf.save())
}

test('the grade 7 student asks only for the side relationship, follows up, and reopens the cited physical page', {
  skip: !database, timeout: 90_000,
}, async t => {
  assert.equal(new URL(database!).hostname, '127.0.0.1')
  assert.equal(new URL(database!).pathname, '/textbook_math_flow')
  const db = new PrismaClient({ datasources: { db: { url: database } } })
  const root = await mkdtemp(join(tmpdir(), 'grade7-topic-'))
  const evidence = process.env.TEXTBOOK_MATH_FLOW_EVIDENCE || root
  await mkdir(evidence, { recursive: true })
  t.after(async () => { await db.$disconnect(); await rm(root, { recursive: true, force: true }) })
  const actor = async (name: string, roleName: string) => {
    const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, displayName: roleName }, update: {} })
    return db.user.create({ data: { username: name, name, password: 'synthetic-unused', roles: { create: { roleId: role.id } } } })
  }
  const admin = await actor('synthetic-topic-admin', 'admin_super')
  const student = await actor('synthetic-topic-learner', 'student')
  const seven = await db.grade.create({ data: { code: 'topic-7', name: '七年级' } })
  const eight = await db.grade.create({ data: { code: 'topic-8', name: '八年级' } })
  const math = await db.subject.create({ data: { code: 'topic-math', name: '数学' } })
  await db.studentProfile.create({ data: { userId: student.id, gradeId: seven.id } })
  await db.aiModel.create({ data: { name: 'synthetic-topic-model', displayName: '合成数学', provider: 'ollama', modelCode: 'synthetic-topic',
    maxTokensLimit: 1024, encryptedApiKey: 'unused-test-value', isDefault: 1, allowStudentSelect: 1, connectionStatus: 1 } })
  const inputs: { kbId: number; versionId: number; page: number }[][] = []
  const modelContexts: string[] = []
  const llm = new LlmService(db, {} as any, {
    async complete() { return assert.fail('expected streaming textbook answer') },
    async *stream({ messages }) {
      const context = String(messages[0].content)
      assert.match(context, /Synthetic seven mathematics leaf 15/i)
      assert.ok(context.includes(rule) && context.includes('3 + 4 = 7 gives a line'))
      assert.doesNotMatch(context, /Synthetic eight|Triangle area/i)
      const followUp = String(messages.at(-1)?.content).includes('等于 7')
      modelContexts.push(context)
      if (!followUp) await sleep(5200)
      yield { content: followUp ? '不能等于 7。两边长度之和 3 + 4 = 7，等于第三边时只能排成直线[S2]。'
        : '三角形任意两边的长度之和必须大于第三边，三组不等式都要成立。' }
    },
  })
  const model = { async answerWithModelStream(question: string, chunks: any[], _id: number, options: any) {
    inputs.push(chunks.map(c => ({ kbId: c.knowledgeBaseId, versionId: c.documentVersionId, page: c.pageStart })))
    return llm.answerWithGatewayModelStream(question, chunks, 'synthetic', 1024, options)
  } }
  const vector = (text: string) => {
    const page = /mathematics leaf (\d+)/i.exec(text)
    const index = page ? Number(page[1]) - 1 : /三角形|第三边|两边/.test(text) ? 14 : 15
    // Make the same-book distractor a real second retrieval hit on the follow-up.
    if (!page && text.includes('第三边')) return Array.from({ length: 16 }, (_, n) => n === 13 ? 0.8 : Number(n === index))
    return Array.from({ length: 16 }, (_, n) => Number(n === index))
  }
  const { app, token } = await startTextbookBrowserFixture(db, root, model, vector)
  t.after(() => app.close())
  const base = await app.getUrl(), headers = { Authorization: 'Bearer ' + token(admin, 'admin_super') }
  async function upload(grade: typeof seven, tag: 'seven' | 'eight') {
    const book = await db.knowledgeBase.create({ data: { name: '【教材】' + grade.name + '上册数学（合成）', gradeId: grade.id, subjectId: math.id, status: 1, createdById: admin.id } })
    await db.knowledgeBasePermission.create({ data: { knowledgeBaseId: book.id, grantType: 'user', grantId: student.id, permissionLevel: 'view', createdById: admin.id } })
    const form = new FormData(), bytes = await makeBook(tag)
    form.append('source', new Blob([bytes], { type: 'application/pdf' }), tag + '-mathematics.pdf')
    const response = await fetch(base + '/api/knowledge-admin/' + book.id + '/documents/textbook-pdf', { method: 'POST', headers, body: form })
    assert.equal(response.status, 202)
    const receipt = await response.json(), job = receipt.data ?? receipt
    for (let i = 0; i < 150; i++) {
      const res = await fetch(base + '/api/knowledge-admin/documents/' + job.documentId + '/processing?jobRef=' + encodeURIComponent(job.jobRef), { headers })
      const envelope = await res.json(), status = envelope.data ?? envelope
      assert.notEqual(status.status, 'failed', status.failureCode)
      if (status.stage === 'published' && status.result) {
        assert.equal(status.result.totalEmbeddings, 15)
        const version = await db.knowledgeDocumentVersion.findUniqueOrThrow({ where: { versionRef: status.result.versionRef } })
        return { kbId: book.id, documentId: job.documentId, versionId: version.id, hash: digest(bytes) }
      }
      await sleep(100)
    }
    throw new Error('教材在隔离环境未进入 published')
  }
  const other = await upload(eight, 'eight'), edition = await upload(seven, 'seven')
  const chrome = require('../../frontend/node_modules/puppeteer-core')
  const browser = await chrome.launch({ executablePath: process.env.CHROME_EXECUTABLE_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true, args: ['--no-sandbox', '--disable-background-networking'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(12_000)
  await page.setViewport({ width: 1280, height: 850 })
  await page.evaluateOnNewDocument((origin: string, access: string) => {
    if (location.origin === origin) { localStorage.setItem('xy-token', access); localStorage.setItem('xy-role', 'student') }
  }, base, token(student, 'student'))
  const creates: any[] = [], sourceRequests: URL[] = [], usefulMs: number[] = [], opened: number[] = [], previewMs: number[] = []
  page.on('request', (req: any) => {
    const url = new URL(req.url())
    if (req.method() === 'POST' && url.pathname === '/api/student/chat-sessions') creates.push(JSON.parse(req.postData()))
    if (url.pathname.endsWith('/access-url')) sourceRequests.push(url)
  })
  await page.goto(base + '/student/ai-teacher', { waitUntil: 'domcontentloaded' })
  for (const [i, question] of questions.entries()) {
    await page.waitForSelector('.chat-input:not(:disabled)', { visible: true })
    await page.type('.chat-input', question)
    const started = performance.now()
    await page.click('.send-btn:not(:disabled)')
    const marker = i ? '等于第三边时只能排成直线' : rule
    await page.waitForFunction((idx: number, text: string) => document.querySelectorAll('.message-row.assistant .msg-text')[idx]?.textContent?.includes(text),
      { polling: 'raf' }, i, marker)
    usefulMs.push(Math.round(performance.now() - started))
    assert.ok(usefulMs[i] <= 5000, '有用正文达到 ' + usefulMs[i] + 'ms')
    await page.waitForFunction(() => !document.querySelector('.stop-btn'))
    const session = await db.chatSession.findFirstOrThrow({ where: { userId: student.id } })
    assert.equal(session.selectedKbIds, JSON.stringify([edition.kbId]))
    assert.equal(creates.length, 1)
    assert.equal(creates[0].initialTextbookQuestion, questions[0])
    assert.equal(creates[0].kbIds, undefined)
    const read = () => db.chatMessage.findMany({ where: { sessionId: session.id, role: 'assistant' }, orderBy: { id: 'asc' },
      select: { content: true, sources: true, textbookRetrievalTrace: true } })
    const before = await read()
    assert.equal(before.length, i + 1)
    assert.ok(before[i].content.includes(i ? '不能等于 7' : '三组不等式都要成立'))
    assert.equal(before[i].content.split(rule).length, 2)
    const sources = before[i].sources as any[]
    const trace = before[i].textbookRetrievalTrace as any
    t.diagnostic(JSON.stringify({ turn: i + 1, usefulMs: usefulMs[i], trace, pages: sources.map(s => s.pageStart),
      sentDistractor: /Congruent triangles/i.test(modelContexts[i]) }))
    if (i) {
      assert.ok(trace.lastCandidates.some((c: any) => c.pageStart === 14 && c.versionId === edition.versionId))
      assert.doesNotMatch(before[i].content, /\[S2\]/)
      assert.doesNotMatch(modelContexts[i], /Congruent triangles/i)
    }
    assert.deepEqual(sources.map(s => [s.documentId, s.documentVersionId, s.pageStart, s.pageEnd]), [[edition.documentId, edition.versionId, 15, 15]])
    for (let readback = 0; readback < 2; readback++) {
      if (readback) await page.reload({ waitUntil: 'domcontentloaded' })
      await page.waitForFunction((idx: number, text: string) => document.querySelectorAll('.message-row.assistant .msg-text')[idx]?.textContent?.includes(text), {}, i, marker)
      const row = (await page.$$('.message-row.assistant'))[i]
      const details = await row.$('details.answer-evidence:not([open]) > summary')
      if (details) await details.click()
      const links = await row.$$('.source-card')
      assert.equal(links.length, 1)
      const ready = page.waitForResponse((response: any) => new URL(response.url()).pathname === `/api/student/sources/${edition.documentId}/pages/15`)
      const clicked = performance.now()
      await links[0].click()
      const preview = await ready
      assert.equal(preview.status(), 200)
      await page.waitForFunction(() => {
        const image = document.querySelector<HTMLImageElement>('.coach-source-page-image')
        return image && image.naturalWidth > 0 && image.alt.includes('15') && image.getBoundingClientRect().width > 0
      })
      previewMs.push(Math.round(performance.now() - clicked))
      const navigation = browser.waitForTarget((target: any) => target.url().startsWith(base + '/api/student/source-files/') && target.url().endsWith('#page=15'))
      await page.locator('aria/打开完整 PDF').click()
      const tab = await navigation, url = new URL(tab.url())
      assert.equal(url.pathname, '/api/student/source-files/' + edition.documentId)
      assert.equal(sourceRequests.at(-1)?.searchParams.get('documentVersionId'), String(edition.versionId))
      const response = await fetch(url)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'application/pdf')
      const received = Buffer.from(await response.arrayBuffer())
      assert.equal(digest(received), edition.hash)
      const physical = execFileSync('pdftotext', ['-f','15','-l','15','-','-'], { input: received, encoding: 'utf8' }).replace(/\s+/g, ' ')
      assert.ok(physical.includes(rule) && physical.includes('3 + 4 = 7'), physical)
      opened.push(15)
      await (await tab.page())?.close()
      await page.bringToFront()
    }
    assert.deepEqual(await read(), before)
    await page.screenshot({ path: join(evidence, 'math-turn-' + (i + 1) + '-refreshed.png') })
  }
  assert.deepEqual(inputs, questions.map(() => [{ kbId: edition.kbId, versionId: edition.versionId, page: 15 }]))
  await writeFile(join(evidence, 'math-result.json'), JSON.stringify({ questions, usefulMs, edition, other, inputs, opened, previewMs }, null, 2))
})
