// A0 audit only: real Adapter + Gateway, synthetic local upstreams; no business owner.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { spawn } = require('node:child_process')
const path = require('node:path')
const root = path.resolve(__dirname, '../../..')
require(path.join(root, 'backend/node_modules/ts-node')).register({
  project: path.join(root, 'backend/tsconfig.json'), transpileOnly: true,
})
const { HttpChatCompletionAdapter } = require(path.join(root, 'backend/src/learning-core/adapters/ai-gateway/http-chat-completion.adapter.ts'))
const { probeCoachAgentCapability } = require(path.join(root, 'backend/src/ai-models/coach-agent-capability-probe.ts'))
const { modelAgentFingerprint, readVerifiedCoachAgentCapability } = require(path.join(root, 'backend/src/learning-core/coach-agent/coach-agent-capability.ts'))
const { syntheticAgentEvidence } = require(path.join(root, 'backend/test/fixtures/coach-agent-evidence.ts'))
const { CoachToolCallCollector } = require(path.join(root, 'backend/src/learning-core/coach-agent/coach-agent-runner.ts'))

async function listen(server) {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  return server.address().port
}
async function stop(server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
async function gateway(t, routes, env) {
  const reservation = createServer(), port = await listen(reservation); await stop(reservation)
  const child = spawn(process.execPath, [path.join(root, 'prototypes/ai-gateway-prototype/server.mjs')], {
    env: { HOST: '127.0.0.1', PORT: String(port), GATEWAY_SECRET: 'a0-synthetic-only',
      AI_GATEWAY_MODEL_ROUTES: JSON.stringify(routes), ...env }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  t.after(async () => { if (child.exitCode === null) { const ended = new Promise(resolve => child.once('exit', resolve)); child.kill(); await ended } })
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('local gateway startup timeout')), 5000)
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`local gateway exit ${code}`)) })
    child.stdout.on('data', data => { if (String(data).includes('"event":"ready"')) { clearTimeout(timer); resolve() } })
  })
  return new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${port}`, accessSecret: 'a0-synthetic-only', timeoutMs: 2000 })
}
async function fixture(t) {
  const requests = [], state = { mode: 'probe', actualModel: null }
  const upstream = createServer(async (req, res) => {
    let raw = ''; for await (const chunk of req) raw += chunk
    const body = JSON.parse(raw); requests.push(body)
    if (state.mode === 'rejected') { res.writeHead(503); res.end('synthetic unavailable'); return }
    const model = state.mode === 'model-drift' && body.tool_choice === 'none' ? 'synthetic-changed-v9' : (state.actualModel || body.model)
    const call = { id: 'call-a0', type: 'function', function: { name: 'agent_probe_echo', arguments: '{"value":"合成"}' } }
    if (!body.stream) {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ model, choices: [{ message: { content: null, tool_calls: [call] }, finish_reason: 'tool_calls' }] })); return
    }
    res.setHeader('Content-Type', 'text/event-stream')
    const frame = (delta, reason = null) => `data: ${JSON.stringify({ model, choices: [{ index: 0, delta, finish_reason: reason }] })}\r\n\r\n`
    if (state.mode === 'hang') { res.write(frame({})); return }
    if (body.tool_choice === 'none') {
      assert.equal(body.messages.at(-1).role, 'tool')
      assert.equal(body.messages.at(-1).tool_call_id, body.messages.at(-2).tool_calls[0].id)
      const proof = JSON.parse(body.messages.at(-1).content).proof
      res.end(frame({ content: proof.slice(0, 7) }) + frame({ content: proof.slice(7) }, 'stop') + 'data: [DONE]\n\n'); return
    }
    const vision = Array.isArray(body.messages[0]?.content)
    const nonce = body.tools[0].function.parameters.properties?.value?.enum?.[0] || '合成'
    const args = JSON.stringify({ value: nonce, ...(vision ? { color: 'RED' } : {}) })
    const calls = state.mode === 'multiple' ? [0, 1] : [0]
    let output = frame(state.mode === 'multiple' ? { content: '合成说明' } : {})
    for (const index of calls) output += frame({ tool_calls: [{ index, id: `call-a0-${index}`, type: 'function', function: { name: 'agent_probe_echo', arguments: args.slice(0, 8) } }] })
    for (const index of [...calls].reverse()) output += frame({ tool_calls: [{ index, function: { arguments: args.slice(8) } }] })
    output += frame({}, state.mode === 'truncated' ? 'length' : 'tool_calls')
    if (state.mode !== 'eof') output += 'data: [DONE]\n\n'
    // Split inside the multibyte Chinese text as well as across SSE lines.
    const bytes = Buffer.from(output), cut = Math.max(1, bytes.indexOf(Buffer.from('合成')) + 1)
    res.write(bytes.subarray(0, cut)); setImmediate(() => res.end(bytes.subarray(cut)))
  })
  const port = await listen(upstream); t.after(() => stop(upstream))
  const routes = {
    'coach-primary': { model: 'synthetic-primary-v1', endpointEnv: 'A0_URL', apiKeyEnv: 'A0_KEY', fallbackAlias: 'coach-backup', disableThinking: true },
    'coach-backup': { model: 'synthetic-backup-v2', endpointEnv: 'A0_URL', apiKeyEnv: 'A0_KEY', disableThinking: false },
  }
  const env = { A0_URL: `http://127.0.0.1:${port}`, A0_KEY: 'a0-synthetic-provider' }
  return { adapter: await gateway(t, routes, env), requests, state, routes, env }
}
const tools = [{ type: 'function', function: { name: 'agent_probe_echo', description: 'Synthetic A0 audit', parameters: { type: 'object' } } }]
const request = { modelAlias: 'coach-primary', messages: [{ role: 'user', content: '合成输入' }], tools, toolChoice: 'required', maxTokens: 321, temperature: 0.25, topP: 0.75 }
async function events(adapter, input = request) { const result = []; for await (const event of adapter.stream(input)) result.push(event); return result }

test('A0 real HTTP: primary and backup independently round-trip tools, results and optional images', async t => {
  const f = await fixture(t), evidence = []
  for (const alias of ['coach-primary', 'coach-backup']) for (const vision of [false, true]) {
    const model = { provider: 'synthetic-http', modelCode: alias === 'coach-primary' ? 'synthetic-primary-v1' : 'synthetic-backup-v2', fallbackModelId: alias === 'coach-primary' ? 2 : null }
    const proof = await probeCoachAgentCapability(f.adapter, alias, modelAgentFingerprint(model), vision, { configuredModel: model.modelCode, environment: 'local-synthetic-http-only' })
    assert.equal(proof.alias, alias); assert.equal(proof.vision, vision)
    assert.equal(proof.actualModel, alias === 'coach-primary' ? 'synthetic-primary-v1' : 'synthetic-backup-v2')
    assert.match(proof.routeRevision, /^[a-f0-9]{64}$/); evidence.push(proof)
    t.diagnostic(JSON.stringify({ environment: 'local-synthetic-http-only', capability: proof }))
  }
  assert.equal(f.requests.length, 8)
  assert.notEqual(evidence[0].routeRevision, evidence[2].routeRevision)
  for (let index = 0; index < f.requests.length; index += 2) {
    assert.equal(f.requests[index].tool_choice, 'required'); assert.equal(f.requests[index + 1].tool_choice, 'none')
    assert.equal(f.requests[index].parallel_tool_calls, false)
    assert.deepEqual(f.requests[index].tools, f.requests[index + 1].tools)
    for (const body of f.requests.slice(index, index + 2)) {
      assert.deepEqual(body.thinking, body.model === 'synthetic-primary-v1' ? { type: 'disabled' } : undefined)
    }
  }
})

test('A0 real HTTP: interleaved calls, UTF-8/SSE fragments, finish reason and sampling parameters survive', async t => {
  const f = await fixture(t); f.state.mode = 'multiple'
  const result = await events(f.adapter), collector = new CoachToolCallCollector()
  for (const event of result) if (event.toolCallDeltas) collector.add(event.toolCallDeltas)
  const calls = collector.finish(result.at(-1).finishReason)
  assert.equal(result.map(event => event.content).join(''), '合成说明')
  assert.deepEqual(calls.map(call => call.id), ['call-a0-0', 'call-a0-1'])
  for (const call of calls) assert.deepEqual(JSON.parse(call.function.arguments), { value: '合成' })
  assert.deepEqual(f.requests[0].tools, tools)
  assert.equal(f.requests[0].max_tokens, 321); assert.equal(f.requests[0].temperature, 0.25); assert.equal(f.requests[0].top_p, 0.75)
  assert.equal(f.requests[0].stream, true); assert.equal(f.requests[0].parallel_tool_calls, false)
})

test('A0 real HTTP: pure nonstream tool reply is valid only for Agent requests', async t => {
  const f = await fixture(t), result = await f.adapter.complete(request)
  assert.equal(result.content, ''); assert.equal(result.toolCalls[0].id, 'call-a0'); assert.equal(result.finishReason, 'tool_calls')
  await assert.rejects(f.adapter.complete({ ...request, tools: undefined, toolChoice: undefined }), error => error.code === 'invalid_gateway_response')
})

test('A0 real HTTP: stale route and gateway restart invalidate proof before upstream; Agent never silently falls back', async t => {
  const f = await fixture(t), proof = await probeCoachAgentCapability(f.adapter, request.modelAlias, 'a'.repeat(64), false, { configuredModel: 'synthetic-primary-v1', environment: 'local-synthetic-http-only' })
  const before = f.requests.length
  await assert.rejects(events(f.adapter, { ...request, expectedRouteRevision: 'f'.repeat(64) }), error => error.code === 'route_revision_mismatch')
  assert.equal(f.requests.length, before)
  const restarted = await gateway(t, f.routes, f.env)
  await assert.rejects(events(restarted, { ...request, expectedRouteRevision: proof.routeRevision }), error => error.code === 'route_revision_mismatch')
  assert.equal(f.requests.length, before)
  f.state.mode = 'rejected'
  await assert.rejects(events(f.adapter, { ...request, expectedRouteRevision: proof.routeRevision }), error => error.code === 'upstream_unavailable')
  assert.equal(f.requests.length, before + 1)
  assert.equal(f.requests.at(-1).model, 'synthetic-primary-v1')
})

test('A0 real HTTP: truncation, missing DONE, cancellation and no-progress timeout are rejected', async t => {
  const f = await fixture(t); f.state.mode = 'truncated'
  const result = await events(f.adapter), collector = new CoachToolCallCollector()
  for (const event of result) if (event.toolCallDeltas) collector.add(event.toolCallDeltas)
  assert.throws(() => collector.finish(result.at(-1).finishReason))
  f.state.mode = 'eof'
  await assert.rejects(events(f.adapter), error => error.code === 'upstream_stream_failed')
  f.state.mode = 'hang'
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 50)
  try { await assert.rejects(events(f.adapter, { ...request, signal: controller.signal })) } finally { clearTimeout(timer) }
  await assert.rejects(events(f.adapter), error => error.code === 'upstream_timeout')
})

test('A0 evidence: each model configuration and alias/protocol/vision mismatch fails closed', () => {
  const model = { provider: 'synthetic', modelCode: 'v1', apiEndpoint: 'https://synthetic.invalid', encryptedApiKey: 'synthetic-cipher', fallbackModelId: 2,
    maxTokensLimit: 512, temperature: 0.3, topP: 0.8, timeoutMs: 2000 }
  const capability = { protocolVersion: 1, alias: 'coach-primary', configFingerprint: modelAgentFingerprint(model), routeRevision: 'b'.repeat(64),
    verifiedAt: '2026-10-23T00:00:00Z', tools: true, streaming: true, vision: false, actualModel: 'synthetic-primary-v1', evidence: syntheticAgentEvidence(model.modelCode, 'synthetic-primary-v1') }
  assert.ok(readVerifiedCoachAgentCapability({ ...model, agentCapability: capability }, 'coach-primary'))
  for (const key of Object.keys(model)) assert.equal(readVerifiedCoachAgentCapability({ ...model, [key]: 'changed', agentCapability: capability }, 'coach-primary'), null, key)
  for (const patch of [{ protocolVersion: 2 }, { tools: false }, { streaming: false }, { routeRevision: '' }, { verifiedAt: 'invalid' }, { actualModel: '' }])
    assert.equal(readVerifiedCoachAgentCapability({ ...model, agentCapability: { ...capability, ...patch } }, 'coach-primary'), null)
  assert.equal(readVerifiedCoachAgentCapability({ ...model, agentCapability: capability }, 'coach-backup'), null)
  assert.equal(readVerifiedCoachAgentCapability({ ...model, agentCapability: capability }, 'coach-primary', true), null)
})

test('A0 real HTTP: changed actual model during result roundtrip cannot issue a capability proof', async t => {
  const f = await fixture(t); f.state.mode = 'model-drift'
  await assert.rejects(probeCoachAgentCapability(f.adapter, request.modelAlias, 'a'.repeat(64), false, { configuredModel: 'synthetic-primary-v1', environment: 'local-synthetic-http-only' }), /model_changed/)
  assert.equal(f.requests.length, 2)
})

test('A0 evidence limitation: primary proof does not attest backup configuration', () => {
  const primary = { provider: 'synthetic', modelCode: 'primary', fallbackModelId: 2 }
  const backup = { provider: 'synthetic', modelCode: 'backup-v1' }, changedBackup = { ...backup, modelCode: 'backup-v2' }
  assert.notEqual(modelAgentFingerprint(backup), modelAgentFingerprint(changedBackup))
  // Only the primary model is accepted by this API; it has no backup snapshot/version input.
  assert.equal(modelAgentFingerprint(primary), modelAgentFingerprint({ ...primary, fallbackModel: changedBackup }))
})
