import assert from 'node:assert/strict'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chromeExecutablePath = process.env.CHROME_EXECUTABLE_PATH
const skipReason = !baseUrl || !chromeExecutablePath ? 'requires TEST_BASE_URL and CHROME_EXECUTABLE_PATH' : false

test('AI coach keeps one stable English read-aloud control across async responses and DOM updates', { skip: skipReason, timeout: 25_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const requests = []
  const browser = await puppeteer.launch({ executablePath: chromeExecutablePath, headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1440, height: 1000 })
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return this.__readAloudPaused ?? true } })
      HTMLMediaElement.prototype.play = function () {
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
    page.on('request', request => void mockApi(request, requests))
    await page.goto(`${baseUrl}/student/ai-teacher?session=31`, { waitUntil: 'domcontentloaded' })
    try {
      await page.waitForSelector('.inline-read-aloud', { timeout: 5_000 })
    } catch {
      throw new Error(`read-aloud controls did not render: ${JSON.stringify({ requests, text: await page.$eval('body', body => body.innerText.slice(0, 600)) })}`)
    }
    assert.equal(await page.$$eval('.inline-read-aloud', buttons => buttons.length), 2)
    const desktop = await page.$eval('.inline-read-aloud', button => ({
      width: getComputedStyle(button).width,
      height: getComputedStyle(button).height,
      svgWidth: getComputedStyle(button.querySelector('svg')).width,
    }))
    assert.deepEqual(desktop, { width: '40px', height: '40px', svgWidth: '18px' })

    await clickReadAloud(page, 0)
    await page.waitForFunction(() => document.querySelector('.inline-read-aloud')?.classList.contains('is-loading'))
    await clickReadAloud(page, 0)
    assert.equal(countAudioRequests(requests), 1, 'a loading button does not start a second synthesis')

    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.classList.contains('is-playing'))
    assert.equal(await page.$eval('.inline-read-aloud:first-of-type', button => button.classList.contains('is-playing')), false)
    const beforePause = countAudioRequests(requests)
    await clickReadAloud(page, 1)
    await page.waitForFunction(() => document.querySelectorAll('.inline-read-aloud')[1]?.getAttribute('aria-label') === '继续朗读这一句')
    assert.equal(countAudioRequests(requests), beforePause, 'the recreated button pauses instead of re-synthesizing')

    await page.setViewport({ width: 390, height: 844 })
    const mobileSize = await page.waitForFunction(() => {
      const button = document.querySelector('.inline-read-aloud')
      if (!window.matchMedia('(max-width: 768px)').matches || !button) return false
      const style = getComputedStyle(button)
      if (style.width !== '44px' || style.height !== '44px') return false
      return { width: style.width, height: style.height }
    })
    assert.deepEqual(await mobileSize.jsonValue(), { width: '44px', height: '44px' })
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

async function mockApi(request, requests) {
  const url = new URL(request.url())
  if (!url.pathname.startsWith('/api/')) return request.continue()
  const path = url.pathname
  const method = request.method()
  requests.push({ path, method })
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
    content: 'She goes to school every day.\n\nHe stays at home.',
  }])
  if (path === '/api/student/chat-sessions/31/read-aloud-blocks/81') return json({
    contentVersion: '2026-09-19T08:00:00.000Z',
    blocks: [
      { id: 'english-block:0', displayText: 'She goes to school every day.', text: 'She goes to school every day.' },
      { id: 'english-block:1', displayText: 'He stays at home.', text: 'He stays at home.' },
    ],
  })
  if (path === '/api/student/chat-sessions/31/read-aloud' && method === 'POST') {
    const body = JSON.parse(request.postData() || '{}')
    if (body.readableBlockRef === 'english-block:0') {
      await new Promise(resolve => setTimeout(resolve, 120))
    }
    return request.respond({ status: 200, contentType: 'audio/mpeg', body: Buffer.from([1, 2, 3]) })
  }
  if (path === '/api/health') return json({})
  return json([])
}
