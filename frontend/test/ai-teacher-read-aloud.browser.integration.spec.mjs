import { desktopWidth, includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('AI coach keeps one stable English read-aloud control across async responses and DOM updates', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  const browserConsole = []
  const controls = { audio: 'success', blocks: 'success' }
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.on('console', message => browserConsole.push(message.text()))
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => {
      const nativeSetTimeout = window.setTimeout.bind(window)
      window.setTimeout = (callback, delay, ...args) => nativeSetTimeout(callback, delay === 30_000 ? 2_000 : delay, ...args)
      Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return this.__readAloudPaused ?? true } })
      HTMLMediaElement.prototype.play = function () {
        if (window.__deferNextReadAloudPlay) {
          window.__deferNextReadAloudPlay = false
          return new Promise((resolve, reject) => {
            window.__resolveDeferredReadAloudPlay = () => {
              this.__readAloudPaused = false
              this.dispatchEvent(new Event('play'))
              resolve()
            }
            window.__rejectDeferredReadAloudPlay = () => reject(new DOMException('Delayed playback failed', 'NotAllowedError'))
          })
        }
        if (window.__failNextReadAloudPlay) {
          const errorName = window.__failNextReadAloudPlay
          window.__failNextReadAloudPlay = false
          window.__readAloudPlayFailures = (window.__readAloudPlayFailures || 0) + 1
          return Promise.reject(new DOMException('Playback failed', errorName))
        }
        this.__readAloudPaused = false
        this.dispatchEvent(new Event('play'))
        return Promise.resolve()
      }
      HTMLMediaElement.prototype.pause = function () {
        this.__readAloudPaused = true
        this.dispatchEvent(new Event('pause'))
      }
      localStorage.setItem('xy-token', 'read-aloud-browser-test')
    })
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests, controls))
    await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
    try {
      await page.waitForSelector('.inline-read-aloud', { timeout: 5_000 })
    } catch {
      throw new Error(`read-aloud controls did not render: ${JSON.stringify({ requests, text: await page.$eval('body', body => body.innerText.slice(0, 600)) })}`)
    }
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons.length), 2)
    assert.ok(await page.$('.conversation-help .prompts .read-aloud-toggle'), 'sentence-only replies expose 读一读 in the follow-up shortcuts')
    assert.equal(await page.$eval('.read-aloud-options', element => element.previousElementSibling?.textContent?.trim()), '换个例子')
    assert.ok(await page.$eval('.read-aloud-options', element => Math.abs(element.getBoundingClientRect().top - element.previousElementSibling.getBoundingClientRect().top) < 8), '读一读 sits on the same desktop row as 换个例子')
    const desktop = await page.$eval('.inline-read-aloud', button => ({
      width: getComputedStyle(button).width,
      height: getComputedStyle(button).height,
      svgWidth: getComputedStyle(button.querySelector('svg')).width,
    }))
    assert.deepEqual(desktop, { width: '40px', height: '40px', svgWidth: '18px' })
    await clickReadAloud(page, 0)
    try {
      await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-loading'), { timeout: 3_000 })
    } catch {
      throw new Error(`first read-aloud did not enter loading: ${JSON.stringify({ requests, buttons: await page.$$eval('.inline-read-aloud', buttons => buttons.map(button => ({ label: button.getAttribute('aria-label'), className: button.className }))) })}`)
    }
    assert.equal(await page.$eval('.inline-read-aloud', button => button.textContent?.trim()), '正在准备语音…')
    await clickReadAloud(page, 0)
    assert.equal(countAudioRequests(requests), 1, 'a loading button does not start a second synthesis')

    await clickReadAloud(page, 1)
    try {
      await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.classList.contains('is-playing'), { timeout: 3_000 })
    } catch {
      throw new Error(`second read-aloud did not play: ${JSON.stringify({ requests, browserConsole, buttons: await page.$$eval('.inline-read-aloud', buttons => buttons.map(button => ({ label: button.getAttribute('aria-label'), className: button.className, text: button.textContent }))) })}`)
    }
    assert.equal(await page.$eval('.inline-read-aloud:first-of-type', button => button.classList.contains('is-playing')), false)
    const beforePause = countAudioRequests(requests)
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.getAttribute('aria-label') === '继续朗读这一句')
    assert.equal(countAudioRequests(requests), beforePause, 'the recreated button pauses instead of re-synthesizing')

    controls.audio = 'success'
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-playing'))
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.getAttribute('aria-label') === '继续朗读这一句')
    await page.evaluate(() => { window.__deferNextReadAloudPlay = true })
    await clickReadAloud(page, 0)
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.classList.contains('is-playing'))
    const beforeStalePlaybackFailure = browserConsole.filter(message => message.includes('read_aloud_playback_failed')).length
    await page.evaluate(() => window.__rejectDeferredReadAloudPlay?.())
    await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 20)))
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons[1]?.classList.contains('is-playing')), true, 'a stale playback rejection must not stop the newer audio')
    assert.equal(browserConsole.filter(message => message.includes('read_aloud_playback_failed')).length, beforeStalePlaybackFailure, 'a stale playback rejection is not reported as the active playback failure')

    await clickReadAloud(page, 1)
    await page.evaluate(() => { window.__deferNextReadAloudPlay = true })
    await clickReadAloud(page, 1)
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-playing'))
    await page.evaluate(() => window.__resolveDeferredReadAloudPlay?.())
    await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 20)))
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons[0]?.classList.contains('is-playing')), true, 'a stale playback success must not replace the newer audio')

    controls.audio = 'timeout'
    const beforeTimeout = countAudioRequests(requests)
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.getAttribute('aria-label') === '重试朗读这一句')
    assert.equal(countAudioRequests(requests), beforeTimeout + 1)
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons[1]?.textContent?.trim()), '重试')

    controls.audio = 'rate-limit-once-a'
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => {
      const button = document.querySelector('.inline-read-aloud')
      return button?.textContent?.trim() === '稍后重试' && button.hasAttribute('disabled')
    })
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.classList.contains('is-playing'))
    const beforeCooldownBypass = countAudioRequests(requests)
    await clickReadAloud(page, 0)
    await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 200)))
    assert.equal(countAudioRequests(requests), beforeCooldownBypass, 'switching paragraphs does not bypass the first paragraph Retry-After')
    await page.waitForFunction(() => {
      const button = document.querySelector('.inline-read-aloud')
      return button?.getAttribute('aria-label') === '朗读这一句' && !button.hasAttribute('disabled')
    }, { timeout: 2_000 })
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-loading'))
    assert.equal(countAudioRequests(requests), beforeCooldownBypass + 1, 'the paragraph can synthesize again after its cooldown expires')

    controls.audio = 'success'
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-playing'))
    const beforePlaybackRetry = countAudioRequests(requests)
    await clickReadAloud(page, 0)
    await page.evaluate(() => { window.__failNextReadAloudPlay = 'NotAllowedError' })
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.getAttribute('aria-label') === '重试朗读这一句')
    assert.equal(countAudioRequests(requests), beforePlaybackRetry, 'a blocked playback retries the retained audio without synthesizing again')

    await page.evaluate(() => { window.__failNextReadAloudPlay = 'NotSupportedError' })
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => window.__readAloudPlayFailures === 2)
    const beforeCorruptRetry = countAudioRequests(requests)
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-playing'))
    assert.equal(countAudioRequests(requests), beforeCorruptRetry + 1, 'an unsupported media error discards audio and synthesizes again')

    controls.audio = 'unsupported-format'
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => {
      const button = document.querySelectorAll('.inline-read-aloud')[1]
      return button?.textContent?.trim() === '暂不可用' && button.hasAttribute('disabled')
    })
    const beforeUnsupportedRetry = countAudioRequests(requests)
    await clickReadAloud(page, 1)
    await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 20)))
    assert.equal(countAudioRequests(requests), beforeUnsupportedRetry, 'unsupported audio does not offer repeated synthesis retries')
    controls.audio = 'not-configured'
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => {
      const button = document.querySelector('.inline-read-aloud')
      return button?.textContent?.trim() === '暂不可用' && button.hasAttribute('disabled')
    })
    controls.audio = 'success'

    controls.blocks = 'failed'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.inline-read-aloud-retry')
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons.length), 0)
    assert.equal(await page.$$eval('.inline-read-aloud-retry', buttons => buttons.every(button =>
      button.textContent === '' && button.querySelector('svg') &&
      /^(P|LI)$/.test(button.parentElement.tagName) &&
      button.getAttribute('aria-label').includes('重试') &&
      button.getBoundingClientRect().height >= 44)), true, 'retry stays a sentence-side accessible speaker icon')
    controls.blocks = 'success'
    await page.click('.inline-read-aloud-retry')
    await page.waitForSelector('.inline-read-aloud')

    controls.blocks = 'stale-once'
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.inline-read-aloud')
    assert.equal(await page.$$eval('.inline-read-aloud-retry', buttons => buttons.length), 0, 'stale block discovery refreshes instead of entering a failed retry loop')

    controls.audio = 'success'
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-playing'))
    await clickReadAloud(page, 0)
    await page.evaluate(() => { window.__deferNextReadAloudPlay = true })
    await clickReadAloud(page, 0)
    const beforeUnmountFailure = browserConsole.filter(message => message.includes('read_aloud_playback_failed')).length
    await page.evaluate(() => document.querySelector('#app').__vue_app__.unmount())
    await page.evaluate(() => window.__rejectDeferredReadAloudPlay?.())
    await page.evaluate(() => new Promise(resolve => window.setTimeout(resolve, 20)))
    assert.equal(browserConsole.filter(message => message.includes('read_aloud_playback_failed')).length, beforeUnmountFailure, 'an unmounted player ignores a delayed playback rejection')
  } finally {
    await browser.close()
  }
})

function countAudioRequests(requests) {
  return requests.filter(request => request.method === 'POST' && request.path === '/api/student/chat-sessions/31/read-aloud').length
}

async function clickReadAloud(page, index) {
  await page.evaluate(position => {
    const button = document.querySelectorAll('.inline-read-aloud')[position]
    if (!(button instanceof HTMLButtonElement)) throw new Error(`read-aloud button ${position} is unavailable`)
    button.click()
  }, index)
}

async function mockApi(request, requests, controls) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  const method = request.method()
  const postData = request.postData()
  requests.push({ path, method, body: postData ? JSON.parse(postData) : undefined })
  const json = data => request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  if (path === '/api/auth/me') return json({ activeRole: 'student', availableRoles: ['student'] })
  if (path === '/api/student/account') return json({
    username: 'student1', name: '小明', accountStateVersion: 'A'.repeat(43),
    capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
    enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', viewVersion: 'B'.repeat(43) },
  })
  if (path === '/api/student/available-ai-models') return json([{ id: 1, label: '教师模型', usageTag: '通用' }])
  if (path === '/api/student/subjects') return json([{ name: '英语', isActive: true }])
  if (path === '/api/student/knowledge-bases') return json([])
  if (path === '/api/student/chat-sessions' && method === 'GET') return json([{ id: 31, title: '普通对话', subject: '', updatedAt: '2026-09-19T08:00:00.000Z', selectedKbIds: '[]', selectedModel: { id: 1 } }])
  if (path === '/api/student/chat-sessions/31/messages') return json([{
    id: 81, role: 'assistant', createdAt: '2026-09-19T08:00:00.000Z',
    content: controls.layoutReply ?? (controls.chineseOnly ? '这是中文解释，不需要朗读。' : controls.wordOnly ? 'apple' : 'She goes to school every day.\n\nHe stays at home.' + (controls.extras ? '\n\n短语：every day。\n\n主语：he / she / it。\n\napple' : '')),
  }])
  if (path === '/api/student/chat-sessions/31/read-aloud-blocks/81') {
    if (controls.blocks === 'failed') return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_unavailable' }) })
    if (controls.blocks === 'stale-once') {
      controls.blocks = 'success'
      return request.respond({ status: 409, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_content_stale' }) })
    }
    return json({
    prepareAudio: controls.prepare === true,
    contentVersion: '2026-09-19T08:00:00.000Z',
    blocks: controls.chineseOnly ? [] : controls.wordOnly ? [{ id: 'english-block:0', displayText: 'apple', text: 'apple' }] : [
      { id: 'english-block:0', displayText: 'She goes to school every day.', text: 'She goes to school every day.' },
      { id: 'english-block:1', displayText: 'He stays at home.', text: 'He stays at home.' },
      ...(controls.extras ? [
        { id: 'english-block:2', displayText: '短语：every day。', text: 'every day' },
        { id: 'english-block:3', displayText: '主语：he / she / it。', text: 'he she it' },
        { id: 'english-block:4', displayText: 'apple', text: 'apple' },
      ] : []),
    ],
    })
  }
  if (path === '/api/student/chat-sessions/31/read-aloud' && method === 'POST') {
    if (controls.audio === 'timeout') return new Promise(() => {})
    if (controls.audio === 'rate-limit') return request.respond({ status: 429, headers: { 'Retry-After': '1' }, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_rate_limited', retryable: true, retryAfterSeconds: 1 }) })
    if (controls.audio === 'not-configured') return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_not_configured', retryable: false }) })
    if (controls.audio === 'unsupported-format') return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_unsupported_format', retryable: false }) })
    const body = JSON.parse(request.postData() || '{}')
    if (body.readableBlockRef === 'english-block:2' && controls.phraseReady) await controls.phraseReady
    if (controls.audio === 'rate-limit-once-a' && body.readableBlockRef === 'english-block:0') {
      controls.audio = 'success'
      return request.respond({ status: 429, headers: { 'Retry-After': '1' }, contentType: 'application/json', body: JSON.stringify({ errorCode: 'read_aloud_rate_limited', retryable: true, retryAfterSeconds: 1 }) })
    }
    if (body.readableBlockRef === 'english-block:0') {
      if (controls.firstReady) await controls.firstReady
      await new Promise(resolve => setTimeout(resolve, 120))
    }
    return request.respond({ status: 200, contentType: 'audio/wav', body: silentWav() })
  }
  if (path === '/api/health') return json({})
  return json([])
}

function silentWav() {
  const output = Buffer.alloc(46)
  output.write('RIFF', 0)
  output.writeUInt32LE(38, 4)
  output.write('WAVEfmt ', 8)
  output.writeUInt32LE(16, 16)
  output.writeUInt16LE(1, 20)
  output.writeUInt16LE(1, 22)
  output.writeUInt32LE(8_000, 24)
  output.writeUInt32LE(16_000, 28)
  output.writeUInt16LE(2, 32)
  output.writeUInt16LE(16, 34)
  output.write('data', 36)
  output.writeUInt32LE(2, 40)
  output.writeInt16LE(0, 44)
  return output
}


test('latest reply prepares audio in order, joins an early click, and replays without another request', { skip: skipReason, timeout: 15_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  let releaseFirst
  const controls = { prepare: true, audio: 'success', blocks: 'success', firstReady: new Promise(resolve => { releaseFirst = resolve }) }
  const requests = []
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'read-aloud-browser-test')
      window.__players = []
      HTMLMediaElement.prototype.play = function () { window.__players.push(this); this.dispatchEvent(new Event('play')); return Promise.resolve() }
      HTMLMediaElement.prototype.pause = function () {}
    })
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests, controls))
    const isAudioRequest = request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/student/chat-sessions/31/read-aloud'
    const firstRequest = page.waitForRequest(isAudioRequest, { timeout: 4_000 })
    await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.textContent.includes('准备中'), { timeout: 4_000 })
    await firstRequest
    assert.equal(countAudioRequests(requests), 1, 'first paragraph starts without a click; later paragraphs wait')
    assert.equal(await page.evaluate(() => window.__players.length), 0, 'preparation must not autoplay')
    await clickReadAloud(page, 0)
    assert.equal(countAudioRequests(requests), 1, 'click joins preparation')
    releaseFirst()
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.textContent.includes('可播放'))
    assert.equal(countAudioRequests(requests), 2)
    assert.equal(await page.evaluate(() => window.__players.length), 1)
    assert.equal(await page.evaluate(() => window.__players[0].playbackRate), 1)
    assert.equal(await page.$('.read-aloud-rate'), null, 'speed controls stay in the expanded options')
    await page.click('.read-aloud-toggle')
    await page.click('.read-aloud-rate')
    assert.equal(await page.evaluate(() => window.__players[0].playbackRate), 0.8)
    assert.equal(await page.$eval('.read-aloud-rate', button => button.getAttribute('aria-pressed')), 'true')
    assert.equal(countAudioRequests(requests), 2, 'changing speed uses the current player without another request')
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => window.__players.length === 2)
    assert.equal(await page.evaluate(() => window.__players[1].playbackRate), 0.8)
    await clickReadAloud(page, 0)
    await page.waitForFunction(() => window.__players.length === 3)
    await page.click('.read-aloud-rate')
    assert.equal(await page.evaluate(() => window.__players[2].playbackRate), 1)
    assert.equal(countAudioRequests(requests), 2, 'replay reuses prepared audio')
    if (process.env.READ_ALOUD_SCREENSHOT) await page.screenshot({ path: process.env.READ_ALOUD_SCREENSHOT })
    controls.firstReady = new Promise(resolve => { releaseFirst = resolve })
    const reloadedRequest = page.waitForRequest(isAudioRequest, { timeout: 4_000 })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.textContent.includes('准备中'), { timeout: 4_000 })
    await reloadedRequest
    assert.equal(countAudioRequests(requests), 3)
    await page.evaluate(() => document.querySelector('#app').__vue_app__.unmount())
    releaseFirst()
    await new Promise(resolve => setTimeout(resolve, 250))
    assert.equal(countAudioRequests(requests), 3, 'leaving stops subsequent background paragraphs')
  } finally { releaseFirst(); await browser.close() }
})

test('AI coach defaults to sentences and lets students explicitly reveal short words without preparing them', { skip: skipReason, timeout: 20000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  let releasePhrase
  const controls = { extras: true, prepare: true, audio: 'success', blocks: 'success', phraseReady: new Promise(resolve => { releasePhrase = resolve }) }
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    await page.setViewport({ width: 1440, height: 900 })
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('xy-token', 'read-aloud-browser-test')
      window.__plays = 0
      HTMLMediaElement.prototype.play = function () { window.__plays++; this.dispatchEvent(new Event('play')); return Promise.resolve() }
      HTMLMediaElement.prototype.pause = function () { window.__pauses = (window.__pauses || 0) + 1 }
    })
    await page.setRequestInterception(true)
    page.on('request', request => void mockApi(request, requests, controls))
    await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 2 && [...document.querySelectorAll('.inline-read-aloud')].every(button => button.textContent.includes('可播放')))
    assert.equal(countAudioRequests(requests), 2, 'only default sentences are prepared, not hidden words')
    assert.equal(await page.evaluate(() => window.__plays), 0)
    await page.waitForSelector('.read-aloud-toggle')
    assert.equal(await page.$eval('.read-aloud-toggle', button => button.getBoundingClientRect().height), 36)
    assert.ok(await page.$eval('.read-aloud-toggle', button => { const rect = button.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight }), 'desktop shortcut remains visible above the composer')
    assert.ok(await page.$('.conversation-help .prompts .read-aloud-toggle'))
    if (process.env.READ_ALOUD_SIMPLE_SCREENSHOT) await page.screenshot({ path: process.env.READ_ALOUD_SIMPLE_SCREENSHOT })
    await page.focus('.read-aloud-toggle')
    await page.keyboard.press('Space')
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 5)
    assert.equal(countAudioRequests(requests), 2, 'revealing short phrases does not synthesize them')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await clickReadAloud(page, 2)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[2].textContent.includes('正在准备语音'))
    assert.equal(requests.filter(request => request.path.endsWith('/read-aloud')).at(-1).body.readableBlockRef, 'english-block:2')
    await page.click('.read-aloud-toggle')
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 2)
    releasePhrase()
    assert.equal(await page.evaluate(() => window.__plays), 0, 'collapsing pending manual playback must cancel it')
    await page.click('.read-aloud-toggle')
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud').length === 5)
    await clickReadAloud(page, 2)
    await page.waitForFunction(() => window.__plays === 1)
    await page.click('.read-aloud-toggle')
    assert.equal(await page.$('.inline-read-aloud.is-playing'), null)
    assert.ok(await page.evaluate(() => window.__pauses > 0))
    await page.click('.read-aloud-toggle')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.read-aloud-toggle[aria-expanded="false"]')
    assert.equal((await page.$$('.inline-read-aloud')).length, 2)
    controls.wordOnly = true
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.read-aloud-toggle')
    assert.equal((await page.$$('.inline-read-aloud')).length, 0, 'a single word is only offered on demand')
    const beforeWord = countAudioRequests(requests)
    await page.click('.read-aloud-toggle')
    await page.waitForSelector('.inline-read-aloud')
    assert.equal(countAudioRequests(requests), beforeWord)
    await clickReadAloud(page, 0)
    await page.waitForSelector('.inline-read-aloud.is-playing')
    assert.equal(countAudioRequests(requests), beforeWord + 1)
    controls.chineseOnly = true
    controls.blocks = 'failed'
    const failedDiscovery = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/read-aloud-blocks/81') && response.status() === 503)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await failedDiscovery
    await page.waitForFunction(() => document.body.textContent.includes('这是中文解释，不需要朗读。'))
    assert.equal(await page.$('.read-aloud-toggle'), null, 'Chinese-only replies do not add irrelevant controls')
    assert.equal(await page.$('.inline-read-aloud'), null)
    assert.equal(await page.$('.inline-read-aloud-retry'), null, 'failed discovery does not append a retry button to Chinese explanations')
  } finally { releasePhrase(); await browser.close() }
})


test('同一回答的加粗正确，按钮高度符合当前视口', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  const layoutReply = [
    '## 英语短语讲解',
    '',
    '先看句子，再找动词和副词。',
    '',
    '- 短语：** swam well**，表示「游得好」。',
    '- **正常加粗**也要保留。',
    '',
    'She goes to school every day.',
    '',
    '公式 $2 + 2 = 4$ 和代码 `** keep literal**` 保持原样。',
  ].join('\n')
  const results = []
  try {
    for (const width of [1440, 390].filter(desktopWidth)) {
      const page = await browser.newPage()
      await page.setViewport({ width, height: width < 769 ? 844 : 900, isMobile: width < 769, hasTouch: width < 769 })
      await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-layout-test'))
      await page.setRequestInterception(true)
      const requests = []
      page.on('request', request => void mockApi(request, requests, { audio: 'success', blocks: 'success', layoutReply }))
      await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('.conversation-help .read-aloud-toggle', { visible: true })
      if (process.env.COACH_LAYOUT_EVIDENCE) await page.screenshot({ path: `${process.env.COACH_LAYOUT_EVIDENCE}/coach-${width}.png` })
      results.push(await page.evaluate(() => {
        const message = document.querySelector('.message-row.assistant .msg-text')
        const height = selector => document.querySelector(selector).getBoundingClientRect().height
        return {
          bold: [...message.querySelectorAll('strong')].map(el => el.textContent),
          rawStars: message.textContent.includes('** swam well**'),
          headings: message.querySelectorAll('h2').length,
          listItems: message.querySelectorAll('li').length,
          code: message.querySelector('code')?.textContent,
          formula: Boolean(message.querySelector('.katex')),
          followup: height('.conversation-help .prompts button:not(.read-aloud-toggle)'),
          readAloud: height('.conversation-help .read-aloud-toggle'),
        }
      }))
      await page.close()
    }
  } finally { await browser.close() }
  const expected = { bold: ['swam well', '正常加粗'], rawStars: false, headings: 1, listItems: 2, code: '** keep literal**', formula: true }
  assert.deepEqual(results, [
    { ...expected, followup: 36, readAloud: 36 },
    ...(includeMobile ? [{ ...expected, followup: 44, readAloud: 44 }] : []),
  ])
})
