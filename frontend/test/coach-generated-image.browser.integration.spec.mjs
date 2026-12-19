import { includeMobile } from './desktop-cases.mjs'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const baseUrl = process.env.TEST_BASE_URL
const chrome = process.env.CHROME_EXECUTABLE_PATH
const skip = !baseUrl || !chrome ? 'requires built coach SPA and Chrome' : false
const png = process.env.COACH_IMAGE_ACCEPTANCE_PNG
  ? await readFile(process.env.COACH_IMAGE_ACCEPTANCE_PNG)
  : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xl9sAAAAASUVORK5CYII=', 'base64')
const prompt = '生成一片绿色的叶子'
const textPrompt = '三角形有几条边？'
const textReply = '三角形有三条边。'
const session = { id: 31, title: '生图验收', updatedAt: '2026-12-08T01:00:00.000Z', selectedKbIds: '[]', selectedModel: { id: 1 }, totalMessages: 0 }
const imageId = '1796691600000-13044.png'
const account = {
  username: 'synthetic', name: '测试学生', maskedPhone: null, createdAt: '2026-12-08T01:00:00.000Z', accountStateVersion: 'A'.repeat(43),
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'unavailable' },
}

test('the student coach generates a PNG, downloads the same bytes, reloads it and still sends plain chat', { skip, timeout: 40_000 }, async () => {
  const { default: puppeteer } = await import('puppeteer-core')
  const dir = await mkdtemp(join(tmpdir(), 'coach-generated-image-'))
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
  let enabled = true
  let sessionCreated = false
  const generated = []
  const chats = []
  const reads = []
  const messages = []
  const errors = []
  const visited = []
  let step = "open"

  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(7000)
    await page.setViewport({ width: 1200, height: 880 })
    const cdp = await page.createCDPSession()
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir })
    await page.evaluateOnNewDocument(() => localStorage.setItem('xy-token', 'synthetic-coach-image'))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (!path.startsWith('/api/')) { void request.continue(); return }
      visited.push(request.method() + ' ' + path)
      const respond = options => void request.respond(options).catch(error => errors.push(error.message))
      const headers = request.headers()
      let data = []
      if (path === '/api/auth/me') data = { activeRole: 'student', availableRoles: ['student'] }
      else if (path === '/api/student/account') data = account
      else if (path === '/api/student/available-ai-models') data = [{ id: 1, label: 'DeepSeek', usageTag: '通用' }]
      else if (path === '/api/student/chat-sessions' && request.method() === 'POST') {
        sessionCreated = true
        data = session
      } else if (path === '/api/student/chat-sessions') data = sessionCreated ? [session] : []
      else if (path === '/api/student/chat-sessions/31/messages') data = messages
      else if (path === '/api/student/generated-images/availability') data = { enabled }
      else if (path === '/api/student/chat-sessions/31/generated-images' && request.method() === 'POST') {
        generated.push({ payload: JSON.parse(request.postData()), key: headers['idempotency-key'] })
        if (generated.length === 1) {
          respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: '生图服务暂时不可用，请稍后重试' }) })
          return
        }
        messages.push(
          { id: 101, role: 'user', content: prompt },
          { id: 102, role: 'assistant', content: '图片已生成', attachments: [{ type: 'generated_image', imageId, sessionId: 31, fileName: '向阳生成图片.png', mimeType: 'image/png', size: png.length }] },
        )
        data = { imageId }
      } else if (path === `/api/student/chat-sessions/31/generated-images/${imageId}`) {
        reads.push(headers.authorization)
        respond({ status: 200, contentType: 'image/png', body: png })
        return
      } else if (path === '/api/student/chat-sessions/31/messages/stream') {
        chats.push(JSON.parse(request.postData()))
        respond({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify({t: textReply})}\n\nevent: done\ndata: {}\n\n` })
        return
      }
      respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
    })

    await page.goto(`${baseUrl}/student/ai-teacher`)
    await page.waitForSelector('button[aria-label="生成图片"]', { visible: true })
    await page.locator('textarea[aria-label="输入问题"]').fill(prompt)
    step = "generate"
    await page.waitForSelector('button[aria-label="生成图片"]:enabled')
    await page.$eval('button[aria-label="生成图片"]:enabled', button => button.click())
    await page.waitForFunction(() => document.body.innerText.includes('生图服务暂时不可用，请稍后重试'))
    assert.equal(await page.$eval('textarea[aria-label="输入问题"]', input => input.value), prompt)
    await page.waitForSelector('button[aria-label="生成图片"]:enabled')
    await page.$eval('button[aria-label="生成图片"]:enabled', button => button.click())
    await page.waitForFunction(() => [...document.images].some(img => img.alt === 'AI 生成的图片' && img.complete && img.naturalWidth > 0))
    assert.equal(generated.length, 2)
    assert.deepEqual(generated[1], generated[0])
    assert.deepEqual(generated[0].payload, { prompt })
    assert.match(generated[0].key, /^[a-f\d-]{36}$/u)
    assert.equal(chats.length, 0)
    assert.ok(reads.length && reads.every(value => value === 'Bearer synthetic-coach-image'))
    step = 'download'
    await page.locator('.generated-coach-image button').click()
    let downloaded
    for (let attempt = 0; attempt < 35 && !downloaded; attempt++) {
      const name = (await readdir(dir)).find(file => file.endsWith('.png'))
      if (name) downloaded = await readFile(join(dir, name))
      else await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.deepEqual(downloaded, png)

    step = 'reload'
    await page.reload()
    await page.waitForFunction(() => [...document.images].some(img => img.alt === 'AI 生成的图片' && img.complete && img.naturalWidth > 0))
    step = 'normal chat'
    await page.locator('textarea[aria-label="输入问题"]').fill(textPrompt)
    await page.waitForSelector('button[aria-label="发送"]:enabled')
    await page.$eval('button[aria-label="发送"]:enabled', button => button.click())
    await page.waitForFunction(expected => [...document.querySelectorAll('.message-row.assistant')].some(row => row.innerText.includes(expected)), {}, textReply)
    assert.equal(chats.length, 1)
    assert.equal(chats[0].content, textPrompt)
    assert.equal(generated.length, 2)
    assert.deepEqual(errors, [])
    if (includeMobile) {
      await page.setViewport({ width: 390, height: 844, isMobile: true })
      await page.waitForFunction(() => ['生成图片', '发送'].every(label => {
        const control = document.querySelector(`button[aria-label="${label}"]`)
        const rect = control?.getBoundingClientRect()
        return rect && rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth
      }))
    }
    enabled = false
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/student/generated-images/availability'),
      page.reload(),
    ])
    await page.waitForSelector('textarea[aria-label="输入问题"]')
    assert.equal(await page.$('button[aria-label="生成图片"]'), null)
  } catch (error) {
    throw new Error(`Failure during ${step}: ${error.message}. API calls: ${visited.join(', ')}`, { cause: error })
  } finally {
    await browser.close()
    await rm(dir, { recursive: true, force: true })
  }
})
