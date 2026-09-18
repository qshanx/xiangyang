import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'

const base = process.env.CORE_CI_INTEGRATION_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH

test('real HTTP + PostgreSQL: image intake, streamed guide, retry, practice and reload', { timeout: 60_000 }, async () => {
  assert.ok(base && chrome, 'CORE_CI_INTEGRATION_URL and CHROME_EXECUTABLE_PATH are required (never skip)')
  assert.equal(new URL(base).hostname, '127.0.0.1', 'synthetic local server only')
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  const directory = mkdtempSync(join(tmpdir(), 'core-learning-image-'))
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
    const image = join(directory, 'synthetic.png')
    writeFileSync(image, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS1cAAAAASUVORK5CYII=', 'base64'))
    await page.goto(`${base}/student/wrong-book`)
    await page.waitForSelector('button.upload')
    await page.click('button.upload')
    await (await page.$('input[aria-label="选择错题图片"]')).uploadFile(image)
    await button('[role="dialog"] button', '保存并开始辅导')
    await page.waitForFunction(() => /wrong-question\/\d+/.test(location.pathname))
    const id = Number(new URL(page.url()).pathname.split('/').at(-1))
    await page.waitForFunction(() => document.querySelector('.learning-map')?.textContent.includes('展开核对'), { timeout: 15_000 })
    await page.waitForSelector('.input-row button[type="submit"]')
    const source = await fetch(`${base}/api/student/wrong-questions/${id}/source-image`)
    assert.equal(source.status, 200)
    assert.equal(source.headers.get('content-type'), 'image/png')
    const send = async text => {
      await page.type('textarea[aria-label="给教练的消息"]', text)
      await button('.input-row button', '发送')
    }
    await send('断流测试，请保留我的问题')
    await page.waitForSelector('.incomplete')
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
    rmSync(directory, { recursive: true, force: true })
  }
})
