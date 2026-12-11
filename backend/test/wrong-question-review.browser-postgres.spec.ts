import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'

const databaseUrl = process.env.REVIEW_TEST_DATABASE_URL, baseUrl = process.env.TEST_BASE_URL, chrome = process.env.CHROME_EXECUTABLE_PATH
// This test uses the real save/coaching service and PostgreSQL, with deterministic AI and API transport adapters.
test('核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL', { skip: !databaseUrl || !baseUrl || !chrome, timeout: 90000 }, async () => {
  assert.match(databaseUrl!, /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/review563$/)
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl! } } })
  const puppeteer = require('../../frontend/node_modules/puppeteer-core')
  const directory = await mkdtemp(join(tmpdir(), 'review563-browser-'))
  const imagePath = join(directory, 'question.png')
  await writeFile(imagePath, process.env.REVIEW_SOURCE_IMAGE ? await readFile(process.env.REVIEW_SOURCE_IMAGE) : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=', 'base64'))
  const user = await prisma.user.create({ data: { username: `review563-${Date.now()}`, password: 'test-only-no-login', name: '交互测试' } })
  let failRecognition = false, failReview = false, failCoaching = false, confirms = 0, multiple = false
  const recognition = () => ({ title: '分解因式：$x^2-6x+9=（ ）$', type: multiple ? 'multiple_choice' : 'single_choice', difficulty: 1, subject: null, knowledgePoints: [], userAnswer: 'B', correctAnswer: 'A', analysis: '', errorReason: '待确认', remediation: '', stepHints: [], pitfalls: [], variants: [], options: multiple ? [] : [{ label: 'A', content: '$(x+3)^2$' }, { label: 'B', content: '$(x+3)^2$' }] })
  const service = new StudentUploadedWrongQuestionService(prisma, {
    recognizeUploadedQuestionImage: async () => { if (failRecognition) throw new Error('识别暂时失败'); return recognition() },
    reviewUploadedQuestion: async () => { if (failReview) throw new Error('核验暂时失败'); return { correctAnswer: multiple ? 'A,B' : 'A', analysis: '校正后解析' } },
  } as any)
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true })
  const page = await browser.newPage()
  page.setDefaultTimeout(9000)
  const errors: string[] = []
  page.on('pageerror', (error: Error) => errors.push(error.message))
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'isolated-review563'))
  await page.setRequestInterception(true)
  page.on('request', (request: any) => { void (async () => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api/')) return request.continue()
    const reply = (data: unknown, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { code: 200, data } : { message: String(data) }) })
    try {
      if (path === '/api/auth/me') return reply({ activeRole: 'student', availableRoles: ['student'] })
      const image = path.match(/\/wrong-questions\/(\d+)\/source-image$/)
      if (image) {
        const source = await service.sourceImage(user.id, Number(image[1]))
        return request.respond({ status: 200, contentType: source.mimeType, body: source.data })
      }
      if (path.endsWith('/wrong-question-uploads/confirm')) { confirms++; return reply('已保存的错题不应再次确认', 409) }
      const match = path.match(/\/wrong-questions\/(\d+)\/coaching$/)
      if (match) { if (failCoaching) return reply('辅导暂时无法加载', 503); return reply(await service.coaching(user.id, Number(match[1]))) }
      if (path.endsWith('/map/stream')) return reply('本测试不生成讲解', 503)
      return reply([])
    } catch (error: any) { return reply(error.message, error.getStatus?.() || 503) }
  })().catch((error: Error) => errors.push(error.message)) })
  // The legacy draft editor has no student route now. Exercise its durable
  // confirmation contract directly, then open the real single-question coach.
  const recognize = () => service.recognize(user.id, { path: imagePath, mimetype: 'image/png', filename: 'question.png', originalname: 'question.png', size: 68 })
  const count = () => prisma.wrongQuestion.count({ where: { userId: user.id } })
  const coachUrl = (id: number) => `${baseUrl}/student/ai-teacher/wrong-question/${id}`
  try {
    await page.setViewport({ width: 1440, height: 1000 })
    await page.goto(`${baseUrl}/student/wrong-book`)
    await page.waitForSelector('.capture-action.upload:not(:disabled)')
    await page.click('.capture-action.upload')
    await page.waitForFunction(() => location.pathname === '/student/photo-study')
    assert.equal(new URL(page.url()).searchParams.get('flow'), 'incremental')
    await page.waitForSelector('input[aria-label="选择题图"]')
    const first = await recognize()
    failRecognition = true
    await assert.rejects(recognize(), /识别暂时失败/)
    const options = [{ label: 'A', content: '$(x-3)^2$' }, { label: 'B', content: '$(x+3)^2$' }, { label: 'D', content: '$1$' }]
    const saved = await service.confirm(user.id, { draftId: first.draftId, options, userAnswer: '未填写' })
    const row = await prisma.wrongQuestion.findFirstOrThrow({ where: { userId: user.id }, include: { question: { include: { options: { orderBy: { sortOrder: 'asc' } } } } } })
    assert.equal(row.userAnswer, '未填写'); assert.equal(row.question.options[0].content, '$(x-3)^2$')
    assert.deepEqual((row.uploadCoachCard as any).options, row.question.options.map(o => ({ label: o.label, content: o.content })))
    assert.deepEqual((row.uploadCoachCard as any).options, options)
    await page.goto(coachUrl(saved.wrongQuestionId))
    await page.waitForSelector('.source-options .katex')
    assert.equal(await page.$$eval('.source-options .katex', (els: Element[]) => els.length), 3)
    assert.deepEqual(await page.$$eval('.source-options strong', (els: Element[]) => els.map(e => e.textContent)), ['A', 'B', 'D'])
    const preview = '.source-panel [aria-label="放大查看原图"]'
    await page.waitForSelector(preview, { visible: true })
    await page.click(preview); await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[open]', { hidden: true })
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), '放大查看原图')
    await page.setViewport({ width: 390, height: 844 })
    await page.waitForSelector('.mobile-source-button', { visible: true })
    await page.click('.mobile-source-button'); await page.click(preview)
    await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[open]', { hidden: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

    failRecognition = false; multiple = true
    const second = await recognize()
    const complete = { draftId: second.draftId, options: [{ label: 'A', content: '第一项' }, { label: 'B', content: '补回第二项' }], userAnswer: 'A,B' }
    await assert.rejects(service.confirm(user.id, { ...complete, options: complete.options.slice(0, 1) }), /至少两个选项/)
    failReview = true
    await assert.rejects(service.confirm(user.id, complete), /修改已保留/)
    assert.equal(await count(), 1)
    failReview = false
    const retried = await service.confirm(user.id, complete)
    await assert.rejects(service.confirm(user.id, complete), /已失效/)
    failCoaching = true
    await page.goto(coachUrl(retried.wrongQuestionId))
    await page.waitForSelector('.page-status[role="alert"] button')
    failCoaching = false
    await page.click('.page-status[role="alert"] button')
    await page.waitForSelector('.source-options strong')
    await page.reload(); await page.waitForSelector('.source-options strong')
    assert.equal(confirms, 0)
    assert.equal(await count(), 2)
    const multi = await prisma.wrongQuestion.findFirstOrThrow({ where: { userId: user.id }, orderBy: { id: 'desc' }, include: { question: { include: { options: true } } } })
    assert.equal(multi.userAnswer, 'A,B'); assert.equal(multi.correctAnswer, 'A,B'); assert.ok(multi.question.options.every(o => o.isCorrect === 1))
    assert.deepEqual(errors, [])
  } catch (error) { await page.screenshot({ path: '/private/tmp/review563-failure.png' }); throw error } finally {
    await browser.close(); await prisma.$disconnect(); await rm(directory, { recursive: true, force: true })
  }
})
