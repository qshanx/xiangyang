import assert from 'node:assert/strict'
import { createServer } from 'node:http'

// A real HTTP receiver: do not replace MediaRecorder, FormData or Axios with mocks.
// Only ASR itself is a fixed response; this verifies transport and draft ownership.
export async function withVoiceReceiver(verify) {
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
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"text":"音频已接收"}')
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
  await page.waitForFunction(selector => document.querySelector(selector)?.placeholder.includes('说'), {}, selector)
  await page.focus(selector)
  await page.keyboard.down('Space')
  await page.waitForFunction(selector => document.querySelector(selector)?.placeholder.includes('松开空格'), {}, selector)
  await page.keyboard.down('Space') // OS repeat must not create a second recorder.
  await page.keyboard.up('Space')
  await page.waitForFunction(selector => document.querySelector(selector)?.value === '音频已接收', {}, selector)
  assert.equal(received.length, 1)
  assert.deepEqual({ ...received[0], size: undefined }, { surface, contextId, size: undefined })
  await page.keyboard.press('Space')
  assert.equal(await page.$eval(selector, el => el.value), '音频已接收 ')
  assert.equal(received.length, 1)
  await page.$eval(selector, el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.keyboard.down('Space')
  await page.waitForFunction(selector => document.querySelector(selector)?.placeholder.includes('松开空格'), {}, selector)
  await page.$eval(selector, el => el.blur())
  await page.keyboard.up('Space')
  assert.equal(await page.$eval(selector, el => el.readOnly), false)
  assert.equal(received.length, 1, 'focus loss cancels without uploading')
}
