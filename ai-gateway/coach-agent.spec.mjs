import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

async function listen(server) { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); return server.address().port }
async function stop(server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }

async function startGateway(t, environment, harness = '') {
  const reservation = createServer(); const port = await listen(reservation); await stop(reservation)
  const preload = harness ? ['--import', 'data:text/javascript,' + encodeURIComponent(harness)] : []
  const processHandle = spawn(process.execPath, [...preload, fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    // Never inherit real env files, credentials, proxies or student data.
    env: { HOST: '127.0.0.1', PORT: String(port), GATEWAY_SECRET: 'synthetic-gateway-secret', ...environment },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(() => { processHandle.kill('SIGTERM') })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('synthetic gateway startup timed out')), 5000)
    processHandle.once('exit', code => { clearTimeout(timeout); reject(new Error(`gateway exited ${code}`)) })
    processHandle.stdout.on('data', bytes => { if (String(bytes).includes('"event":"ready"')) { clearTimeout(timeout); resolve() } })
  })
  return (body, revision, headers = {}, path = 'chat/completions') => fetch(`http://127.0.0.1:${port}/v1/${path}`, { method: 'POST', headers: {
    Authorization: 'Bearer synthetic-gateway-secret', 'Content-Type': 'application/json', ...(revision ? { 'X-AI-Expected-Route-Revision': revision } : {}), ...headers,
  }, body: JSON.stringify({ model: 'coach', stream: true, ...body }) })
}

// This child never contacts a supplier. Its fetch implementation rejects every
// destination except the exact read-only checks and the single text request.
const pilotHarness = `
  let calls = 0
  globalThis.fetch = async (target, options) => {
    if (options.redirect !== 'error' || options.headers.Authorization !== 'Bearer synthetic-route') throw Error('transport')
    if (target === 'https://api.deepseek.com/user/balance' && !options.body) {
      return Response.json({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: process.env.TEST_BALANCE }] })
    }
    if (target === 'https://api.deepseek.com/models' && !options.body) {
      return Response.json({ data: [{ id: 'deepseek-flash', object: 'model', context_window: 1048576, input_modalities: ['text'], output_modalities: ['text'] }] })
    }
    if (target !== 'https://api.deepseek.com/v1/chat/completions' || options.method !== 'POST') throw Error('destination')
    const body = JSON.parse(options.body)
    if (++calls !== 1 || body.model !== 'deepseek-flash' || body.thinking?.type !== 'disabled' ||
        body.tools || body.max_tokens !== 2048 || body.messages.at(-1).content !== 'synthetic question') throw Error('wire')
    return new Response('data: {"model":"deepseek-flash","choices":[{"delta":{"content":"single reply"}}]}\\n\\ndata: [DONE]\\n\\n',
      {headers: {'Content-Type':'text/event-stream'}})
  }
`
const pilotEnv = {
  TEST_BALANCE: '4.24', PRIMARY_KEY: 'synthetic-route', PRIMARY_URL: 'https://api.deepseek.com/v1/chat/completions',
  AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ 'coach-deepseek': { model: 'deepseek-flash', endpointEnv: 'PRIMARY_URL', apiKeyEnv: 'PRIMARY_KEY', disableThinking: true } }),
}
const pilotCheck = { model: 'coach-deepseek', stream: false, remaining: 2 }
const pilotChat = { model: 'coach-deepseek', stream: true, max_tokens: 2048, temperature: 0.3, top_p: 1,
  messages: [{ role: 'system', content: 'synthetic rules' }, { role: 'user', content: 'synthetic question' }] }

test('03C gateway requires funded pinned text, fails closed without probing with paid questions', async t => {
  const send = await startGateway(t, pilotEnv, pilotHarness)
  const check = 'coach-presentation/preflight', chat = 'coach-presentation/chat/completions'
  assert.equal((await send(pilotCheck, null, { Authorization: 'Bearer invalid' }, check)).status, 401)
  const ready = await send(pilotCheck, null, {}, check)
  assert.equal(ready.status, 200)
  const proof = await ready.json()
  assert.match(proof.routeRevision, /^[a-f0-9]{64}$/)
  assert.deepEqual(proof, { routeRevision: proof.routeRevision, reserveFen: 212 })
  const headers = { 'X-Coach-Check-Until': String(Date.now() + 60000) }
  for (const overrides of [{ max_tokens: 2049 }, { tools: [] }, { n: 2 }, { stream: false }, { model: 'wrong' },
    { messages: [{ role: 'user', content: [{ type: 'image_url' }] }] }]) {
    assert.equal((await send({ ...pilotChat, ...overrides }, proof.routeRevision, headers, chat)).ok, false)
  }
  for (const rev of [undefined, '0'.repeat(64)]) assert.equal((await send(pilotChat, rev, headers, chat)).ok, false)
  assert.equal((await send(pilotChat, proof.routeRevision, { 'X-Coach-Check-Until': '1' }, chat)).ok, false)
  const live = await send({ ...pilotChat, messages: [pilotChat.messages[0], { role: 'system', content: 'question reminder' }, pilotChat.messages[1]] },
    proof.routeRevision, headers, chat)
  assert.equal(live.status, 200)
  assert.match(await live.text(), /single reply/)
})

test('03C gateway rejects underfunding, unknown balance and non-official endpoints without disclosing credit', async t => {
  for (const overrides of [{ TEST_BALANCE: '4.2399' }, { TEST_BALANCE: 'unknown' }, { PRIMARY_URL: 'https://example.invalid/v1/chat/completions' }]) {
    const send = await startGateway(t, { ...pilotEnv, ...overrides }, pilotHarness)
    const response = await send(pilotCheck, null, {}, 'coach-presentation/preflight')
    assert.equal(response.status, 503)
    assert.doesNotMatch(await response.text(), /4\.2399|synthetic-route|example\.invalid/)
  }
})

test('gateway pins Agent route, preserves tool SSE and prevents fallback after tools/history', async t => {
  let primaryStatus = 200, primaryCalls = 0, fallbackCalls = 0, captured
  const primary = createServer(async (request, response) => {
    primaryCalls++; let body = ''; for await (const chunk of request) body += chunk; captured = JSON.parse(body)
    response.writeHead(primaryStatus, { 'Content-Type': 'text/event-stream' })
    if (primaryStatus !== 200) return response.end('synthetic failure')
    response.end('data: {"model":"synthetic-v1","choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","type":"function","function":{"name":"echo","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n')
  })
  const fallback = createServer((_request, response) => { fallbackCalls++; response.end('{"choices":[{"message":{"content":"fallback"}}]}') })
  const primaryPort = await listen(primary), fallbackPort = await listen(fallback)
  t.after(async () => { await Promise.all([stop(primary), stop(fallback)]) })
  const send = await startGateway(t, { PRIMARY_KEY: 'synthetic-primary', FALLBACK_KEY: 'synthetic-fallback',
      PRIMARY_URL: `http://127.0.0.1:${primaryPort}`, FALLBACK_URL: `http://127.0.0.1:${fallbackPort}`,
      AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ coach: { model: 'synthetic-v1', endpointEnv: 'PRIMARY_URL', apiKeyEnv: 'PRIMARY_KEY', fallbackAlias: 'backup' }, backup: { model: 'synthetic-v2', endpointEnv: 'FALLBACK_URL', apiKeyEnv: 'FALLBACK_KEY' } }),
  })
  const tools = [{ type: 'function', function: { name: 'echo', description: 'synthetic', parameters: { type: 'object' } } }]
  const first = await send({ messages: [{ role: 'user', content: 'synthetic' }], tools })
  assert.equal(first.status, 200)
  const revision = first.headers.get('x-ai-route-revision'); assert.match(revision, /^[a-f0-9]{64}$/)
  assert.match(await first.text(), /tool_calls/); assert.deepEqual(captured.tools, tools)
  const before = primaryCalls
  const stale = await send({ tools, messages: [] }, 'f'.repeat(64)); assert.equal(stale.status, 409); assert.equal(primaryCalls, before)
  primaryStatus = 500
  for (const body of [{ tools, messages: [] }, { messages: [{ role: 'tool', tool_call_id: 'c1', content: '{}' }] }, { messages: [{ role: 'assistant', content: '', tool_calls: [{ id: 'c1' }] }] }]) {
    const response = await send(body); assert.equal(response.status, 502); await response.text()
  }
  const pinned = await send({ messages: [{ role: 'user', content: 'synthetic vision probe' }] }, revision)
  assert.equal(pinned.status, 502); await pinned.text(); assert.equal(fallbackCalls, 0)
  const legacy = await send({ messages: [{ role: 'user', content: 'legacy' }] }); assert.equal(legacy.status, 200); await legacy.text()
  assert.equal(fallbackCalls, 1)
})

test('direct route explicitly disables provider thinking while defaults preserve the request', async t => {
  let captured
  const upstream = createServer(async (request, response) => {
    let body = ''; for await (const chunk of request) body += chunk; captured = JSON.parse(body)
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.end('data: {"model":"synthetic-v1","choices":[{"delta":{"content":"OK"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
  })
  const port = await listen(upstream); t.after(() => stop(upstream))
  const env = disableThinking => ({ PROVIDER_KEY: 'synthetic-key', PROVIDER_URL: `http://127.0.0.1:${port}`,
    AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ coach: { model: 'synthetic-v1', endpointEnv: 'PROVIDER_URL', apiKeyEnv: 'PROVIDER_KEY', ...(disableThinking !== undefined ? { disableThinking } : {}) } }) })
  for (const value of [undefined, false, true]) {
    const send = await startGateway(t, env(value))
    const response = await send({ messages: [{ role: 'user', content: 'synthetic' }], thinking: { type: 'enabled' }, tool_choice: 'required', tools: [{ type: 'function', function: { name: 'echo', parameters: { type: 'object' } } }] })
    assert.equal(response.status, 200); await response.text()
    assert.deepEqual(captured.thinking, { type: value === true ? 'disabled' : 'enabled' })
    assert.equal(captured.tool_choice, 'required')
  }
  await assert.rejects(startGateway(t, env('true')), /gateway exited/)
})

test('unverified proxy routes reject Agent probes and histories before upstream, preserving ordinary chat', async t => {
  let upstreamCalls = 0
  const upstream = createServer((_request, response) => { upstreamCalls++; response.setHeader('Content-Type', 'application/json'); response.end('{"choices":[{"message":{"content":"ordinary chat"}}]}') })
  const upstreamPort = await listen(upstream); t.after(() => stop(upstream))
  const send = await startGateway(t, { AI_GATEWAY_CHAT_BACKEND: 'litellm', LITELLM_GATEWAY_URL: `http://127.0.0.1:${upstreamPort}`,
    LITELLM_SERVICE_KEY: 'synthetic-proxy-key', AI_GATEWAY_LITELLM_CHAT_ALIASES: '["coach"]' })
  const bodies = [
    { tools: [{ type: 'function', function: { name: 'agent_probe_echo', parameters: {} } }], messages: [{ role: 'user', content: 'synthetic probe' }] },
    { tools: [], messages: [] },
    { messages: [{ role: 'assistant', content: '', tool_calls: [{ id: 'c1' }] }] },
    { messages: [{ role: 'tool', tool_call_id: 'c1', content: '{}' }] },
  ]
  for (const body of bodies) {
    const response = await send(body)
    assert.equal(response.status, 503); assert.equal((await response.json()).error.code, 'agent_route_unavailable')
  }
  const pinned = await send({ messages: [{ role: 'user', content: 'synthetic pinned probe' }] }, 'a'.repeat(64))
  assert.equal(pinned.status, 503); assert.equal((await pinned.json()).error.code, 'agent_route_unavailable')
  assert.equal(upstreamCalls, 0)
  const ordinary = await send({ messages: [{ role: 'user', content: 'hello' }] })
  assert.equal(ordinary.status, 200); assert.match(await ordinary.text(), /ordinary chat/); assert.equal(upstreamCalls, 1)
})

test('健康的 Agent 流持续输出时不会被网关总时长中断', async t => {
  const upstream = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    let count = 0
    const timer = setInterval(() => {
      response.write(`data: ${JSON.stringify({ model: 'synthetic-v1', choices: [{ delta: { content: '片段' }, finish_reason: null }] })}\n\n`)
      if (++count === 8) { clearInterval(timer); response.end('data: [DONE]\n\n') }
    }, 40)
    response.on('close', () => clearInterval(timer))
  })
  const port = await listen(upstream); t.after(() => stop(upstream))
  const send = await startGateway(t, { AI_GATEWAY_TIMEOUT_MS: '150', PROVIDER_KEY: 'synthetic-key', PROVIDER_URL: `http://127.0.0.1:${port}`,
    AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ coach: { model: 'synthetic-v1', endpointEnv: 'PROVIDER_URL', apiKeyEnv: 'PROVIDER_KEY' } }) })
  const response = await send({ messages: [{ role: 'user', content: '长回答' }], tools: [{ type: 'function', function: { name: 'echo', parameters: { type: 'object' } } }] })
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.match(body, /\[DONE\]/, '持续流应完整结束，而不是在总时长到达时被网关截断')
})

test('网关心跳不能代替有效模型内容延长等待', async t => {
  const upstream = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    let count = 0
    const timer = setInterval(() => {
      response.write(': keepalive\n\n')
      if (++count === 10) { clearInterval(timer); response.end('data: [DONE]\n\n') }
    }, 40)
    response.on('close', () => clearInterval(timer))
  })
  const port = await listen(upstream); t.after(() => stop(upstream))
  const send = await startGateway(t, { AI_GATEWAY_TIMEOUT_MS: '150', PROVIDER_KEY: 'synthetic-key', PROVIDER_URL: `http://127.0.0.1:${port}`,
    AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ coach: { model: 'synthetic-v1', endpointEnv: 'PROVIDER_URL', apiKeyEnv: 'PROVIDER_KEY' } }) })
  const response = await send({ messages: [{ role: 'user', content: '等待回答' }] })
  assert.doesNotMatch(await response.text(), /\[DONE\]/, '只有心跳而无有效内容时仍须超时')
})

test('只有已鉴权的错题讲解流可跨过网关默认等待时间', async t => {
  const upstreamCalls = []
  const upstream = createServer(async (request, response) => {
    const parts = []
    for await (const part of request) parts.push(part)
    const body = JSON.parse(Buffer.concat(parts).toString('utf8'))
    upstreamCalls.push({ label: body.messages[0].content, timing: request.headers['x-ai-stream-timing'] })
    const timer = setTimeout(() => {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      response.end('data: {"choices":[{"delta":{"content":"错题讲解正文"}}]}\n\ndata: [DONE]\n\n')
    }, 450)
    response.once('close', () => clearTimeout(timer))
  })
  const port = await listen(upstream)
  t.after(() => stop(upstream))
  const send = await startGateway(t, {
    AI_GATEWAY_TIMEOUT_MS: '200',
    PROVIDER_KEY: 'synthetic-key',
    PROVIDER_URL: `http://127.0.0.1:${port}`,
    AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ coach: { model: 'synthetic', endpointEnv: 'PROVIDER_URL', apiKeyEnv: 'PROVIDER_KEY' } }),
  })
  const request = (label, stream = true) => ({ messages: [{ role: 'user', content: label }], stream })
  const timing = { 'X-AI-Stream-Timing': 'wrong-question-guidance' }
  const results = await Promise.all([
    send(request('guidance'), undefined, timing),
    send(request('ordinary')),
    send(request('unknown'), undefined, { 'X-AI-Stream-Timing': 'unknown' }),
    send(request('non-stream', false), undefined, timing),
    send(request('unauthorized'), undefined, { ...timing, Authorization: 'Bearer invalid' }),
  ])
  const [guidance, ordinary, unknown, nonStream, unauthorized] = results
  assert.equal(guidance.status, 200)
  assert.match(await guidance.text(), /错题讲解正文/)
  for (const response of [ordinary, unknown, nonStream]) {
    assert.equal(response.status, 504)
    assert.equal((await response.json()).error.code, 'upstream_timeout')
  }
  assert.equal(unauthorized.status, 401)
  await unauthorized.text()
  assert.deepEqual(upstreamCalls.map(entry => entry.label).sort(), ['guidance', 'non-stream', 'ordinary', 'unknown'])
  assert.ok(upstreamCalls.every(entry => entry.timing === undefined))
})
