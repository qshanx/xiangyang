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
      if (path.endsWith('/wrong-question-uploads/stream')) {
        const result = await service.recognize(user.id, { path: imagePath, mimetype: 'image/png', filename: 'question.png', originalname: 'question.png', size: 68 })
        return request.respond({ status: 200, contentType: 'text/event-stream', body: `event: done\ndata: ${JSON.stringify(result)}\n\n` })
      }
      if (path.endsWith('/wrong-question-uploads/confirm')) { confirms++; return reply(await service.confirm(user.id, JSON.parse(request.postData()))) }
      if (path === '/api/student/wrong-questions') {
        const rows = await prisma.wrongQuestion.findMany({ where: { userId: user.id }, include: { question: { include: { options: true } } } })
        return reply(rows.map(row => ({ ...row, resolved: false, title: row.question.title, questionType: row.question.type, options: row.question.options, knowledgePoints: [], subject: '数学' })))
      }
      const match = path.match(/\/wrong-questions\/(\d+)\/coaching$/)
      if (match) { if (failCoaching) return reply('辅导暂时无法加载', 503); return reply(await service.coaching(user.id, Number(match[1]))) }
      if (path.endsWith('/map/stream')) return reply('本测试不生成讲解', 503)
      return reply([])
    } catch (error: any) { return reply(error.message, error.getStatus?.() || 503) }
  })().catch((error: Error) => errors.push(error.message)) })
  async function click(text: string) {
    await page.waitForFunction((text: string) => [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === text && !b.disabled && b.getClientRects().length), {}, text)
    const buttons = await page.$$('button')
    for (const button of buttons) if (await button.evaluate((b: HTMLButtonElement, label: string) => b.textContent?.trim() === label && !b.disabled && !!b.getClientRects().length, text)) { await button.click(); return }
  }
  async function fill(selector: string, value: string) { await page.waitForSelector(selector, { timeout: 3000 }); await page.$eval(selector, (el: HTMLTextAreaElement, value: string) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })) }, value) }
  async function upload() {
    await click('＋ 上传错题'); await (await page.$('input[aria-label="选择错题图片"]')).uploadFile(imagePath); await click('开始识别'); await page.waitForSelector('.recognition-card')
  }
  try {
    await page.setViewport({ width: 1440, height: 1000 })
    await page.goto(`${baseUrl}/student/wrong-book`)
    await upload()
    await page.click('[aria-label="修改选项 A"]'); await fill('.recognized-option textarea', '$(x-3)^2$'); await page.click('[aria-label="修改选项 A"]')
    await click('添加选项'); await fill('.recognized-option textarea', '$0$'); await page.click('[aria-label="修改选项 C"]')
    await click('添加选项'); await fill('.recognized-option textarea', '$1$'); await page.click('[aria-label="修改选项 D"]')
    await page.click('[aria-label="删除选项 C"]')
    assert.deepEqual(await page.$$eval('.option-heading > strong', (els: Element[]) => els.map(e => e.textContent)), ['A.', 'B.', 'D.'])
    failRecognition = true; await click('重新识别'); await page.waitForFunction(() => document.body.innerText.includes('识别暂时失败'))
    assert.equal(await page.$$eval('.recognized-option', (els: Element[]) => els.length), 3)
    await page.click('[aria-label="放大查看原图"]'); await page.waitForSelector('dialog[open]'); await page.keyboard.press('Escape')
    assert.equal(await page.$$eval('dialog[open]', (els: Element[]) => els.length), 0)
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), '放大查看原图')
    assert.equal(await page.$$eval('.recognized-option .katex', (els: Element[]) => els.length), 3)
    if (process.env.REVIEW_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.REVIEW_SCREENSHOT_DIR, 'review563-desktop.png') })
    await page.setViewport({ width: 390, height: 844 }); await click('查看原图'); await page.waitForSelector('dialog[open]'); await click('关闭原图')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (process.env.REVIEW_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.REVIEW_SCREENSHOT_DIR, 'review563-mobile.png') })
    await click('当时没作答'); await click('先保存，稍后学'); await page.waitForSelector('.saved-notice')
    const row = await prisma.wrongQuestion.findFirstOrThrow({ where: { userId: user.id }, include: { question: { include: { options: { orderBy: { sortOrder: 'asc' } } } } } })
    assert.equal(row.userAnswer, '未填写'); assert.equal(row.question.options[0].content, '$(x-3)^2$')
    assert.deepEqual((row.uploadCoachCard as any).options, row.question.options.map(o => ({ label: o.label, content: o.content })))
    assert.equal(JSON.parse((row.coachingState as any).modelMessages[0].content).options[0].content, '$(x-3)^2$')
    // A second incomplete multiple-choice card, failed save, then saved-but-coach-unavailable recovery.
    failRecognition = false; multiple = true; await page.reload(); await upload()
    assert.equal(await page.$eval('.save-later', (el: HTMLButtonElement) => el.disabled), true)
    for (const [label, value] of [['A', '第一项'], ['B', '第二项']]) { await click('添加选项'); await fill('.recognized-option textarea', value); await page.click(`[aria-label="修改选项 ${label}"]`) }
    await page.click('.original-answer-buttons button:first-child')
    assert.equal(await page.$$eval('.original-answer-buttons [aria-pressed=true]', (els: Element[]) => els.length), 2)
    await page.click('[aria-label="删除选项 B"]')
    assert.equal(await page.$eval('.save-later', (el: HTMLButtonElement) => el.disabled), true)
    await click('添加选项'); await fill('.recognized-option textarea', '补回第二项'); await page.click('[aria-label="修改选项 B"]')
    await page.click('.original-answer-buttons button:first-child'); await page.click('.original-answer-buttons button:last-child')
    failReview = true; await click('确认并开始辅导'); await page.waitForFunction(() => document.body.innerText.includes('修改已保留'))
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 1)
    failReview = false; failCoaching = true
    await page.evaluate(() => { const app = (document.querySelector('#app') as any).__vue_app__; (window as any).releaseReviewGuard = app.config.globalProperties.$router.beforeEach(() => false) })
    await click('确认并开始辅导'); await page.waitForFunction(() => document.body.innerText.includes('重试进入辅导'))
    const savedConfirms = confirms
    await page.evaluate(() => (window as any).releaseReviewGuard())
    await click('重试进入辅导'); await page.waitForFunction(() => location.pathname.includes('/ai-teacher/wrong-question/'))
    assert.equal(confirms, savedConfirms)
    await page.waitForFunction(() => document.body.innerText.includes('无需重新上传'))
    const beforeRetry = confirms; failCoaching = false; await click('重新加载'); await page.waitForSelector('.source-panel')
    assert.equal(confirms, beforeRetry); assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 2)
    const multi = await prisma.wrongQuestion.findFirstOrThrow({ where: { userId: user.id }, orderBy: { id: 'desc' }, include: { question: { include: { options: true } } } })
    assert.equal(multi.userAnswer, 'A,B'); assert.equal(multi.correctAnswer, 'A,B'); assert.ok(multi.question.options.every(o => o.isCorrect === 1))
    assert.deepEqual(errors, [])
  } catch (error) { await page.screenshot({ path: '/private/tmp/review563-failure.png' }); throw error } finally {
    await browser.close(); await prisma.$disconnect(); await rm(directory, { recursive: true, force: true })
  }
})
