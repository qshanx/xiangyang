import assert from 'node:assert/strict'
import { createServer } from 'node:http'

// A real HTTP receiver: do not replace MediaRecorder, FormData or Axios with mocks.
// Only ASR itself is a fixed response; this verifies transport and draft ownership.
export async function withVoiceReceiver(verify, { text = '音频已接收' } = {}) {
  const received = []
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const form = await new Request('http://localhost/voice', { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }).formData()
      const audio = form.get('audio')
      assert.ok(audio?.size > 0)
      assert.match(audio.type, /^audio\//)
      received.push({ surface: form.get('surface'), contextId: form.get('contextId'), size: audio.size })
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ text }))
    } catch (error) {
      received.push({ error: error.message })
      res.writeHead(400); res.end('invalid audio')
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const setupVoice = async page => {
    await page.evaluateOnNewDocument(url => {
      const open = XMLHttpRequest.prototype.open
      XMLHttpRequest.prototype.open = function(method, target, ...rest) {
        return open.call(this, method, String(target).endsWith('/student/voice-input/transcriptions') ? url : target, ...rest)
      }
    }, `http://127.0.0.1:${server.address().port}/voice`)
  }
  try { await verify({ setupVoice, received }) } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
}

export const voiceBrowserArgs = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']

export async function verifyHoldSpace(page, selector, received, surface, contextId) {
  const value = () => page.$eval(selector, el => el.value)
  const hold = async expected => {
    const before = received.length
    await page.keyboard.down('Space')
    await page.waitForFunction(selector => document.querySelector(selector)?.readOnly, {}, selector)
    await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent.includes('松开空格')))
    assert.equal(await page.$$eval('.voice-recording-feedback__dots i', dots => dots.length), 3)
    assert.equal(await page.$eval('.voice-recording-feedback', el => getComputedStyle(el).pointerEvents), 'none')
    assert.equal(await page.$eval(selector, el => getComputedStyle(el.closest('.input-area, .composer')).opacity), '0')
    await page.keyboard.down('Space')
    await page.keyboard.up('Space')
    await page.waitForFunction((selector, expected) => document.querySelector(selector)?.value === expected, {}, selector, expected)
    assert.equal(await page.$('.voice-recording-feedback'), null, 'recording glow must disappear after release')
    assert.equal(await page.$eval(selector, el => getComputedStyle(el.closest('.input-area, .composer')).opacity), '1')
    assert.equal(received.length, before + 1)
    assert.deepEqual({ ...received.at(-1), size: undefined }, { surface, contextId, size: undefined })
    assert.equal(await page.$eval(selector, el => el.readOnly), false)
  }
  await page.focus(selector)
  await hold('音频已接收')
  await page.keyboard.press('Space')
  await page.keyboard.type('补充说明')
  assert.equal(await value(), '音频已接收 补充说明')
  await page.$eval(selector, el => el.setSelectionRange(5, 5))
  await hold('音频已接收音频已接收 补充说明')
  assert.equal(await page.$eval(selector, el => el.selectionStart), 10)
  await hold('音频已接收音频已接收音频已接收 补充说明')
  // Selection is not silently replaced by dictation.
  await page.$eval(selector, el => el.setSelectionRange(0, 5))
  await hold('音频已接收音频已接收音频已接收音频已接收 补充说明')
  await page.$eval(selector, el => { el.value = '   '; el.dispatchEvent(new Event('input', { bubbles: true })); el.setSelectionRange(3, 3) })
  await hold('   音频已接收')
  const count = received.length
  await page.keyboard.down('Space')
  await page.waitForFunction(selector => document.querySelector(selector)?.readOnly, {}, selector)
  await page.$eval(selector, el => el.blur())
  await page.keyboard.up('Space')
  assert.equal(await value(), '   音频已接收')
  assert.equal(await page.$eval(selector, el => el.readOnly), false)
  assert.equal(received.length, count, 'focus loss cancels without uploading')
  assert.equal(await page.$('.voice-recording-feedback'), null, 'cancel removes recording glow')
  await page.focus(selector)
  await hold('   音频已接收音频已接收')
  return hold
}
