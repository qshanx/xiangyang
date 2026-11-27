import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { PhotoOfficialChatCompletionPort, photoOfficialRoute } from '../src/ai-models/adapters/photo-official-chat-completion.adapter'
import { probeCoachAgentCapability } from '../src/ai-models/coach-agent-capability-probe'
import { modelAgentFingerprint, readVerifiedPhotoAgentCapability, readVerifiedCoachAgentCapability } from '../src/learning-core/coach-agent/coach-agent-capability'
import { CoachAgentRunner } from '../src/learning-core/coach-agent/coach-agent-runner'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { AiModelsController } from '../src/ai-models/ai-models.controller'
import { ACTIVE_ROLE_KEY } from '../src/auth/decorators/active-role.decorator'
import { photoSse, syntheticPhotoModel, syntheticPhotoProbeFetcher } from './fixtures/photo-agent-official'

const adapters = new AdapterRegistry()
const request = (model = syntheticPhotoModel()) => ({ modelAlias: photoOfficialRoute(model).modelAlias, expectedRouteRevision: photoOfficialRoute(model).routeRevision,
  messages: [{ role: 'user' as const, content: '合成测试' }], temperature: 0, maxTokens: 512 })

test('photo SSE accepts a short tool payload in per-token envelopes and rejects streams over the wire budget', async () => {
  const model = syntheticPhotoModel()
  const args = JSON.stringify({ expression: '1+'.repeat(3300) + '1' })
  const frames: unknown[] = Array.from(args, (character, index) => ({
    id: 'synthetic-request', object: 'chat.completion.chunk', created: 1700000000, system_fingerprint: 'synthetic-version', model: 'model-v1',
    choices: [{ index: 0, delta: { tool_calls: [{ index: 0, ...(index === 0 ? { id: 'call-one', type: 'function' } : {}),
      function: { ...(index === 0 ? { name: 'propose_page_questions' } : {}), arguments: character } }] }, finish_reason: null }],
  }))
  frames.push({ model: 'model-v1', choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] })
  const wire = frames.map(frame => `data: ${JSON.stringify(frame)}\n\n`).join('') + 'data: [DONE]\n\n'
  assert.ok(Buffer.byteLength(wire) > 1_000_000)
  const port = new PhotoOfficialChatCompletionPort(model, adapters, async () => new Response(wire))
  const result = await port.complete({ ...request(model), maxTokens: 8000 })
  assert.equal(result.toolCalls?.[0].function.arguments, args)
  assert.equal(result.finishReason, 'tool_calls')

  const padding = (': ' + ' '.repeat(1024) + '\n').repeat(4096)
  const oversized = new PhotoOfficialChatCompletionPort(model, adapters, async () => new Response(padding + wire))
  await assert.rejects(oversized.complete(request(model)), (error: any) => error.code === 'invalid_gateway_response')
})

async function proof(model = syntheticPhotoModel()) {
  const fake = syntheticPhotoProbeFetcher(), port = new PhotoOfficialChatCompletionPort(model, adapters, fake.fetcher)
  const capability = await probeCoachAgentCapability(port, port.route.modelAlias, modelAgentFingerprint(model), true,
    { configuredModel: model.modelCode, environment: 'configured-photo-official' })
  return { model: { ...model, photoAgentCapability: capability }, capability, ...fake }
}

test('official photo probe uses real image/tool SSE roundtrip on the same checked destination and policy', async () => {
  const value = await proof()
  assert.equal(value.requests.length, 2)
  for (const sent of value.requests) {
    assert.equal(sent.url, 'https://api.deepseek.com/v1/chat/completions')
    assert.equal(sent.options.redirect, 'error'); assert.equal(sent.options.bypassProxy, true)
    assert.equal(sent.body.model, 'deepseek-flash'); assert.equal(sent.body.parallel_tool_calls, false)
    assert.deepEqual(sent.body.thinking, { type: 'disabled' })
    assert.equal(sent.options.timeout, 45000)
  }
  assert.ok(value.requests[0].body.messages[0].content.some((part: any) => part.type === 'image_url' && part.image_url.url.startsWith('data:image/png;base64,')))
  assert.equal(value.requests[1].body.messages.at(-1).role, 'tool')
  assert.equal(value.capability.evidence.environment, 'configured-photo-official')
  assert.equal(value.capability.evidence.modelVersion.value, 'deepseek-flash-reported')
  const route = photoOfficialRoute(value.model)
  assert.ok(readVerifiedPhotoAgentCapability(value.model, route.modelAlias, route.routeRevision))
  assert.equal(readVerifiedCoachAgentCapability({ ...value.model, agentCapability: value.capability }, route.modelAlias, true), null)
})

test('photo admission refuses chat proof, text-only proof, stale configuration, changed route and transcription', async () => {
  const { model, capability } = await proof(), route = photoOfficialRoute(model)
  for (const changed of [
    { ...model, photoAgentCapability: { ...capability, evidence: { ...capability.evidence, environment: 'configured-gateway' } } },
    { ...model, photoAgentCapability: { ...capability, vision: false } },
    { ...model, temperature: 0.8 }, { ...model, isActive: 0 }, { ...model, capability: 'transcription' },
  ]) assert.equal(readVerifiedPhotoAgentCapability(changed, route.modelAlias, route.routeRevision), null)
  assert.equal(readVerifiedPhotoAgentCapability(model, route.modelAlias, 'a'.repeat(64)), null)
  assert.throws(() => photoOfficialRoute({ ...model, apiEndpoint: 'https://unapproved.invalid/v1/chat/completions' }))
  assert.throws(() => photoOfficialRoute({ ...model, capability: 'transcription' }))
})

test('official photo port rejects wrong alias/revision before sending and never switches providers', async () => {
  const model = syntheticPhotoModel(); let calls = 0
  const port = new PhotoOfficialChatCompletionPort(model, adapters, async () => { calls++; return new Response('', { status: 503 }) })
  await assert.rejects(port.complete({ ...request(model), modelAlias: 'coach-deepseek' }))
  await assert.rejects(port.complete({ ...request(model), expectedRouteRevision: '0'.repeat(64) }))
  assert.equal(calls, 0)
  await assert.rejects(port.complete(request(model)), /拍题模型暂时无法处理/)
  assert.equal(calls, 1)
})

test('photo stream retains split Unicode and tools, but rejects truncation and changed response.model', async () => {
  const model = syntheticPhotoModel()
  const frames = [{ model: 'model-v1', choices: [{ delta: { content: '核对负号与分数。' }, finish_reason: 'stop' }] }]
  const good = new PhotoOfficialChatCompletionPort(model, adapters, async () => photoSse(frames))
  assert.equal((await good.complete(request(model))).content, '核对负号与分数。')
  const truncated = new PhotoOfficialChatCompletionPort(model, adapters, async () => photoSse(frames, false))
  await assert.rejects(truncated.complete(request(model)), /工具协议不完整/)
  const changed = new PhotoOfficialChatCompletionPort(model, adapters, async () => photoSse([
    { model: 'model-v1', choices: [{ delta: { content: '开始' } }] }, { model: 'model-v2', choices: [{ delta: {}, finish_reason: 'stop' }] },
  ]))
  await assert.rejects(changed.complete(request(model)), /工具协议不完整/)
})

test('photo Runner rejects actual-model mismatch before any business tool executes', async () => {
  const model = syntheticPhotoModel(), port = new PhotoOfficialChatCompletionPort(model, adapters, async () => photoSse([
    { model: 'unexpected-model', choices: [{ delta: { tool_calls: [{ index: 0, id: 'call-1', type: 'function', function: { name: 'save', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] },
  ]))
  let writes = 0
  await assert.rejects(async () => {
    for await (const _event of new CoachAgentRunner(port).run({ ...request(model), routeRevision: port.route.routeRevision, actualModel: 'verified-model', runId: 'run-1', tools: [{ name: 'save', description: '', parameters: {}, decode: value => value }], execute: async () => { writes++; return { output: {} } } })) { /* consume */ }
  })
  assert.equal(writes, 0)
})

test('photo stream cancellation closes a pending reader and does not return success', async () => {
  const model = syntheticPhotoModel(), controller = new AbortController(); let cancelled = false
  const port = new PhotoOfficialChatCompletionPort(model, adapters, async () => new Response(new ReadableStream({ start(sink) {
    sink.enqueue(new TextEncoder().encode('data: {"model":"model-v1","choices":[{"delta":{}}]}\n\n'))
  }, cancel() { cancelled = true } })))
  const iterator = port.stream({ ...request(model), signal: controller.signal })[Symbol.asyncIterator]()
  await iterator.next()
  const pending = iterator.next(); controller.abort(new Error('synthetic cancel'))
  await assert.rejects(pending, /synthetic cancel/)
  assert.equal(cancelled, true)
})

test('photo preparation uses selected official model and revocation/reverification invalidates captured binding', async () => {
  const value = await proof(); let current: any = value.model
  const db = { aiModel: { findMany: async () => [current], findUnique: async () => current } }
  const gateway: any = { complete: async () => { throw new Error('must not use gateway') }, stream: async function* () { throw new Error('must not use gateway') } }
  const service = new StudentWrongQuestionAiAnalysisService(db as any, adapters, gateway, ChatGatewayRouting.disabled(), value.fetcher)
  const active = new AbortController().signal
  const prepared = await service.preparePhotoPageAgent(active)
  await prepared.assertActive(active)
  assert.equal(prepared.modelAlias, `photo-official:${current.id}`)
  assert.equal(JSON.stringify(prepared.binding).includes(current.encryptedApiKey), false)
  current = { ...current, photoAgentCapability: null }
  await assert.rejects(prepared.assertActive(active), /配置或能力已改变/)
  await assert.rejects(service.preparePhotoPageAgent(active), /尚未验证/)
  current = { ...value.model, photoAgentCapability: { ...value.capability, evidence: { ...value.capability.evidence, id: '11111111-1111-4111-8111-111111111111' } } }
  await assert.rejects(prepared.assertActive(active), /配置或能力已改变/)
  current = { ...value.model, temperature: 0.7 }
  await assert.rejects(prepared.assertActive(active), /配置或能力已改变/)
})

test('photo admin scope is explicit, vision-required and still super-admin-only', () => {
  const calls: any[] = [], service = { testAgentCapability: (...args: any[]) => calls.push(args), revokeAgentCapability: (...args: any[]) => calls.push(args) }
  const controller = new AiModelsController(service as any, {} as any), req = { user: { id: 7 }, ip: '127.0.0.1' }
  controller.testAgentCapability(17, { scope: 'photo' }, req)
  assert.deepEqual(calls.pop(), [17, true, 7, '127.0.0.1', 'photo'])
  controller.revokeAgentCapability(17, req, 'photo')
  assert.equal(calls.pop().at(-1), 'photo')
  assert.throws(() => controller.testAgentCapability(17, { scope: 'photo', vision: false }, req))
  assert.throws(() => controller.testAgentCapability(17, { scope: 'unknown' } as any, req))
  assert.throws(() => controller.revokeAgentCapability(17, req, 'unknown' as any))
  assert.equal(Reflect.getMetadata(ACTIVE_ROLE_KEY, controller.testAgentCapability), 'admin_super')
  assert.equal(Reflect.getMetadata(ACTIVE_ROLE_KEY, controller.revokeAgentCapability), 'admin_super')
})

test('whole-page model metrics distinguish tool-only success, rejection, stop and budget expiry', async () => {
  const verified = await proof()
  const records: unknown[][] = []
  const db = {
    aiModel: { findMany: async () => [verified.model], findUnique: async () => verified.model },
    $executeRaw: async (_statement: TemplateStringsArray, ...values: unknown[]) => { records.push(values) },
  }
  const frames = [
    { model: 'model-v1', choices: [{ delta: { tool_calls: [{ index: 0, id: 'tool-1', type: 'function', function: {
      name: 'propose_page_questions', arguments: '{}',
    } }] }, finish_reason: null }] },
    { model: 'model-v1', choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
  ]
  let controller = new AbortController()
  let scenario: 'tool' | 'rejected' | 'abort' = 'tool'
  const gateway: any = { complete: async () => { throw new Error('must not use gateway') } }
  const service = new StudentWrongQuestionAiAnalysisService(db as any, adapters, gateway, ChatGatewayRouting.disabled(), async () => {
    if (scenario === 'tool') return photoSse(frames)
    if (scenario === 'rejected') return new Response(null, { status: 504 })
    controller.abort()
    throw new Error('abort transport')
  })
  const requestId = '11111111-1111-4111-8111-111111111111'
  const read = async (deadlineAt?: number) => {
    controller = new AbortController()
    const { port } = await service.preparePhotoPageAgent(controller.signal, deadlineAt === undefined ? undefined : { deadlineAt, requestId })
    let finishReason: string | undefined
    for await (const event of port.stream({ ...request(verified.model), signal: controller.signal })) {
      if (event.finishReason) finishReason = event.finishReason
    }
    return finishReason
  }

  await read()
  assert.equal(records.length, 0, 'non-page callers still have their own metrics')
  assert.equal(await read(Date.now() + 45_000), 'tool_calls')
  scenario = 'rejected'
  await assert.rejects(read(Date.now() + 45_000))
  scenario = 'abort'
  await assert.rejects(read(Date.now() + 45_000))
  await assert.rejects(read(Date.now() - 1))
  assert.deepEqual(records.map(row => [row[0], row[4], row[5], row[7]]), [
    ['photo_page_agent', true, 'success', null],
    ['photo_page_agent', true, 'failed', null],
    ['photo_page_agent', true, 'cancelled', null],
    ['photo_page_agent', true, 'failed', null],
  ])
  assert.ok(records.every(row => row[9] === JSON.stringify({ traceId: requestId })))
})

test('official transport reports timing boundaries and ignores observer failures', async () => {
  const model = syntheticPhotoModel(), phases: string[] = []
  const frames = [{ model: 'model-v1', choices: [{ delta: { content: '有效题面' }, finish_reason: 'stop' }] }]
  for (const throws of [false, true]) {
    const port = new PhotoOfficialChatCompletionPort(model, adapters, async () => photoSse(frames), phase => {
      phases.push(phase)
      if (throws) throw new Error('diagnostics unavailable')
    })
    assert.equal((await port.complete(request(model))).content, '有效题面')
  }
  assert.deepEqual(phases, Array(2).fill(['model_request_at', 'model_headers_at', 'model_first_chunk_at', 'model_stream_end_at']).flat())
})
