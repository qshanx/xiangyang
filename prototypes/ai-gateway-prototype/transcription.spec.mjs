import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

test('Volcengine transcription protocol, business failure and legacy compatibility', async t => {
  let mode = 'ok'
  let received
  let upstreamClosed = false
  const upstream = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    received = { headers: req.headers, raw: Buffer.concat(chunks).toString() }
    if (mode === 'slow') { res.on('close', () => { upstreamClosed = true }); return }
    if (req.url === '/legacy') { res.end(JSON.stringify({ text: '兼容结果' })); return }
    if (mode === 'unavailable') res.statusCode = 503
    res.setHeader('X-Api-Status-Code', mode === 'ok' ? '20000000' : mode === 'silence' || mode === 'unavailable' ? '20000003' : mode === 'empty' ? '45000002' : '45000030')
    res.end(JSON.stringify({ result: { text: '二分之一等于四分之二' } }))
  }).listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  t.after(() => { upstream.closeAllConnections(); upstream.close() })
  const portProbe = createServer().listen(0, '127.0.0.1')
  await once(portProbe, 'listening')
  const port = portProbe.address().port
  await new Promise(resolve => portProbe.close(resolve))
  const endpoint = `http://127.0.0.1:${upstream.address().port}`
  const child = spawn(process.execPath, ['server.mjs'], { cwd: new URL('.', import.meta.url), env: {
    ...process.env, PORT: String(port), GATEWAY_SECRET: 'test-gateway', AI_GATEWAY_TIMEOUT_MS: '250', DEEPSEEK_API_KEY: 'test-chat',
    TEST_ASR_KEY: 'test-provider', TEST_ASR_ENDPOINT: endpoint, TEST_LEGACY_ENDPOINT: `${endpoint}/legacy`,
    AI_GATEWAY_TRANSCRIPTION_ROUTES: JSON.stringify({
      'doubao-asr': { provider: 'volcengine-asr', model: 'bigmodel', endpointEnv: 'TEST_ASR_ENDPOINT', apiKeyEnv: 'TEST_ASR_KEY' },
      legacy: { model: 'whisper-1', endpointEnv: 'TEST_LEGACY_ENDPOINT', apiKeyEnv: 'TEST_ASR_KEY' },
    }),
  }, stdio: ['ignore', 'pipe', 'pipe'] })
  t.after(() => child.kill())
  let logs = ''
  child.stdout.on('data', d => { logs += d })
  child.stderr.on('data', d => { logs += d })
  const base = `http://127.0.0.1:${port}`
  let health
  for (let i = 0; i < 100; i++) {
    try { health = await (await fetch(base + '/health')).json(); break } catch { await new Promise(r => setTimeout(r, 20)) }
  }
  assert.ok(health, logs)
  assert.ok(health.transcriptionModels.includes('doubao-asr'))
  const call = (model, signal) => fetch(base + '/v1/audio/transcriptions', { signal, method: 'POST', headers: { Authorization: 'Bearer test-gateway', 'Content-Type': 'application/json' }, body: JSON.stringify({ model, audio_base64: Buffer.from('audio-fixture').toString('base64'), content_type: 'audio/webm' }) })
  let response = await call('doubao-asr')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { text: '二分之一等于四分之二' })
  assert.equal(received.headers['x-api-key'], 'test-provider')
  assert.equal(received.headers['x-api-resource-id'], 'volc.bigasr.auc_turbo')
  assert.equal(received.headers.authorization, undefined)
  assert.equal(JSON.parse(received.raw).request.model_name, 'bigmodel')
  assert.equal(Buffer.from(JSON.parse(received.raw).audio.data, 'base64').toString(), 'audio-fixture')
  mode = 'denied'
  response = await call('doubao-asr')
  assert.equal(response.status, 502, 'HTTP 200 with provider failure must not return text')
  for (const noSpeech of ['silence', 'empty']) {
    mode = noSpeech
    response = await call('doubao-asr')
    assert.equal(response.status, 422, 'silence and empty audio are input failures, not an unavailable service')
    assert.equal((await response.json()).error.code, 'no_speech')
  }
  mode = 'unavailable'
  response = await call('doubao-asr')
  assert.equal(response.status, 502, 'a provider HTTP failure must not be disguised as no speech')
  mode = 'ok'
  response = await call('legacy')
  assert.deepEqual(await response.json(), { text: '兼容结果' })
  assert.match(received.headers['content-type'], /multipart\/form-data/)
  assert.equal(received.headers.authorization, 'Bearer test-provider')
  mode = 'slow'
  response = await call('doubao-asr')
  assert.equal(response.status, 504)
  upstreamClosed = false
  const controller = new AbortController()
  const pending = call('doubao-asr', controller.signal)
  await new Promise(r => setTimeout(r, 30))
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  for (let i = 0; i < 20 && !upstreamClosed; i++) await new Promise(r => setTimeout(r, 10))
  assert.equal(upstreamClosed, true, 'client cancellation must stop the provider request')
  assert.equal(logs.includes('test-provider'), false)
  assert.match(logs, /"transcriptionBusinessCode":"20000003"/)
  assert.match(logs, /"transcriptionHttpStatus":200/)
  assert.equal(logs.includes('二分之一'), false, 'transcription text must not enter telemetry')
})
