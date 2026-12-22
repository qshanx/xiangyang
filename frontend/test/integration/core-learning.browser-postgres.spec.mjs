import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { chooseQuestionImage, readQuestionImage } from '../helpers/question-image.mjs'

const base = process.env.CORE_CI_INTEGRATION_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH

test('real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload', { timeout: 60_000 }, async () => {
  assert.ok(base && chrome, 'CORE_CI_INTEGRATION_URL and CHROME_EXECUTABLE_PATH are required (never skip)')
  assert.equal(new URL(base).hostname, '127.0.0.1', 'synthetic local server only')
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  const pageErrors = []
  const requests = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('request', request => {
    if (request.url().endsWith('/coaching/action/stream')) requests.push(JSON.parse(request.postData()))
  })
  const button = async (selector, text) => {
    const buttons = await page.$$(selector)
    for (const item of buttons) if ((await item.evaluate(el => el.textContent.trim())) === text) { await item.click(); return }
    assert.fail(`Missing button: ${text}`)
  }
  try {
    await page.setViewport({ width: 1280, height: 900 })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-acceptance'))
    // A generated one-pixel PNG is sufficient: the fake model never reads user images.
    const seeded = await (await fetch(`${base}/api/acceptance/image-conversations`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1cAAAAASUVORK5CYII=', 'base64').toString('base64'), requestId: 'core-image-conversation', userAnswer: '(x+3)^2' }),
    })).json()
    const id = seeded.wrongQuestionId
    assert.ok(Number.isSafeInteger(id), 'image conversation creates a wrong question')
    await page.goto(`${base}/student/ai-teacher/wrong-question/${id}`)
    await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('展开核对'), { timeout: 15_000 })
    await page.waitForSelector('.input-row button[type="submit"]')
    const source = await fetch(`${base}/api/student/wrong-questions/${id}/source-image`)
    assert.equal(source.status, 200)
    assert.equal(source.headers.get('content-type'), 'image/png')
    const send = async text => {
      await page.type('textarea[aria-label="给教练的消息"]', text)
      await page.click('.input-row button[type="submit"]')
    }
    await send('断流测试，请保留我的问题')
    await page.waitForSelector('.incomplete')
    await page.waitForSelector('.incomplete button:not(:disabled)')
    await button('.incomplete button', '重新回复')
    await page.waitForFunction(() => document.querySelector('.messages .message:last-child')?.getAttribute('data-status') === 'complete')
    await page.waitForSelector('.input-row button[type="submit"]')
    const retries = requests.filter(request => request.message === '断流测试，请保留我的问题')
    assert.equal(retries.length, 2)
    assert.equal(retries[0].requestId, retries[1].requestId, 'retry reuses the durable request key')
    await button('.phase-steps button', '3变式练习')
    await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('如何分解因式'))
    await page.waitForSelector('.input-row button[type="submit"]')
    await send('我的答案是 (x-2)^2')
    await page.waitForSelector('.input-row button[type="submit"]')
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.conversation')?.textContent.includes('我的答案是'))
    const state = await (await fetch(`${base}/api/acceptance/state`)).json()
    const saved = state.find(row => row.id === id).coachingState.conversation
    assert.equal(saved.stage, 'practice')
    assert.equal(saved.messages.filter(message => message.role === 'user' && message.content === '断流测试，请保留我的问题').length, 1, 'retry must not duplicate the durable learner message')
    assert.equal(saved.messages.filter(message => message.role === 'user' && message.content === '我的答案是 (x-2)^2').length, 1)
    assert.ok(saved.messages.some(message => message.role === 'assistant' && message.status === 'complete'))
    assert.deepEqual(pageErrors, [])
  } catch (error) {
    const output = resolve(process.env.CORE_CI_ARTIFACTS || '../artifacts/core-learning')
    mkdirSync(output, { recursive: true })
    await page.screenshot({ path: join(output, 'browser-postgres-failure.png'), fullPage: true }).catch(() => {})
    writeFileSync(join(output, 'browser-postgres-page.html'), await page.content().catch(() => 'page unavailable'))
    throw error
  } finally {
    await browser.close()
  }
})

test('desktop: optimize a large original and recover the same legacy question via Nest and PostgreSQL', { timeout: 45_000 }, async t => {
  assert.ok(base && chrome)
  assert.equal(new URL(base).hostname, '127.0.0.1')
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(10_000)
  await page.setViewport({ width: 1366, height: 768 })
  await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-acceptance'))
  const { wrongQuestionId: id } = await (await fetch(base + '/api/acceptance/legacy-question', { method: 'POST' })).json()
  assert.ok(Number.isSafeInteger(id))
  const resource = base + '/api/student/wrong-questions/' + id
  const readState = async () => (await (await fetch(base + '/api/acceptance/state')).json()).find(row => row.id === id)
  const writes = []
  page.on('request', req => {
    if (req.method() === 'POST' && req.url() === resource + '/source-image') writes.push(req.url())
  })
  await page.goto(base + '/student/ai-teacher/wrong-question/' + id)
  await page.waitForSelector('input[aria-label="补传错题原图"]')
  // Entering a legacy question starts a learning map. Compare the same settled conversation on both sides.
  await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('展开核对'))
  const before = await readState()
  assert.ok(before.coachingState.conversation.messages.some(m => m.role === 'assistant' && m.status === 'complete'))
  const original = await chooseQuestionImage(page, 'large')
  assert.ok(original > 10 * 1024 * 1024)
  const preview = await readQuestionImage(page, '.original-image .candidate img')
  assert.deepEqual([preview.type, preview.width, preview.height], ['image/jpeg', 2300, 1700])
  assert.ok(preview.size > 0 && preview.size <= 8 * 1024 * 1024)
  assert.equal(writes.length, 0)
  const saved = page.waitForResponse(r => r.url() === resource + '/source-image' && r.request().method() === 'POST')
  await page.click('.original-image .candidate .save-original')
  assert.ok((await saved).ok())
  const current = '.original-image .preview img'
  assert.deepEqual(await readQuestionImage(page, current), preview)
  await page.reload({ waitUntil: 'domcontentloaded' })
  assert.deepEqual(await readQuestionImage(page, current), preview)
  assert.equal(writes.length, 1)
  assert.deepEqual(await readState(), before, '补传不得修改旧题学习进度')
  t.diagnostic('桌面旧题原图 ' + original + ' → ' + preview.size + ' bytes，预览、真实上传和重读一致，学习状态不变')
})
