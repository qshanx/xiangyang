import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import type { CoachAgentEvent } from '../src/learning-core/coach-agent/coach-agent-runner'
import { sceneAnswer } from '../src/learning-core/coach-agent/diagram/coachScene'
import { COACH_LINKED_SCENE_TOOL, COACH_SCENE_TOOL } from '../src/learning-core/coach-agent/coach-agent-tools'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { COACH_COMPONENT_VERSION as version, COACH_COMPONENTS_WITH_FIGURES as figuresVersion, coachComponentLifetime } from '../src/learning-core/public/v1/coach-agent-ui'
import { componentRules, offersSceneTool } from '../src/rag/coach-component.prompt'
import { LlmService } from '../src/rag/llm.service'
import { presentationPlan } from '../src/rag/teaching-presentation.prompt'
import { StudentController } from '../src/student/student.controller'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentReportTool } from '../src/student/student-report-tool'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'

const revision = 'c'.repeat(64)
const agentRoute = 'agent:coach:fixture:' + revision

test('03C funded text uses a dedicated pinned HTTP route and never retries through ordinary chat', async () => {
  const calls: Array<{ url: string; headers: any; body: any }> = []
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'http://127.0.0.1:3107', accessSecret: 'synthetic' },
    async (url, options) => {
      calls.push({ url, headers: options!.headers, body: JSON.parse(String(options!.body)) })
      return new Response('{"error":{"code":"upstream_unavailable"}}', { status: 503 })
    })
  const until = Date.now() + 60000
  const request = { modelAlias: 'coach-deepseek', messages: [{ role: 'user' as const, content: 'synthetic' }],
    temperature: 0.3, maxTokens: 800, expectedRouteRevision: revision, coachCheckUntil: until }
  await assert.rejects(consume(adapter.stream(request)))
  assert.deepEqual(calls.map(call => call.url), ['http://127.0.0.1:3107/v1/coach-presentation/chat/completions'])
  assert.equal(calls[0].headers['X-Coach-Check-Until'], String(until))
  assert.equal(calls[0].headers['X-AI-Expected-Route-Revision'], revision)
  assert.equal(calls[0].body.tools, undefined)
  assert.equal(calls[0].body.coachCheckUntil, undefined)
})

test('03C funded text rejects routing changes, missing model, truncation, tools and unexpected results', async () => {
  const until = Date.now() + 60000
  const request = { modelAlias: 'coach-deepseek', messages: [{ role: 'user' as const, content: 'synthetic' }],
    temperature: 0.3, maxTokens: 800, expectedRouteRevision: revision, coachCheckUntil: until }
  for (const change of ['route', 'fallback', 'truncated', 'no-model', 'other-model', 'tools']) {
    const adapter = new HttpChatCompletionAdapter({ baseUrl: 'http://127.0.0.1:3107', accessSecret: 'synthetic' }, async () => {
      const event = { model: change === 'no-model' ? undefined : change === 'other-model' ? 'unapproved' : 'deepseek-flash',
        choices: [{ finish_reason: change === 'truncated' ? 'length' : 'stop',
          delta: { content: 'synthetic', tool_calls: change === 'tools' ? [{ index: 0 }] : undefined } }] }
      return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n', { headers: {
        'x-ai-route-result': change === 'fallback' ? 'fallback' : 'primary',
        'x-ai-route-revision': change === 'route' ? 'a'.repeat(64) : revision,
      } })
    })
    await assert.rejects(consume(adapter.stream(request)), change)
  }
})

async function usingFlags(learning: boolean, wrong: boolean, check: () => Promise<void>) {
  const env = {
    STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true',
    WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
    STUDENT_COACH_COMPONENTS_V1_ENABLED: String(learning),
    WRONG_COACH_COMPONENTS_V1_ENABLED: String(wrong),
    COACH_COMPONENTS_V1_PILOT_USER_ID: '1',
    COACH_COMPONENTS_V1_PILOT_UNTIL: String(Math.floor(Date.now() / 1000) + 600),
    COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'gateway:coach,' + agentRoute,
  }
  const previous = Object.keys(env).map(key => [key, process.env[key]] as const)
  previous.push(['COACH_COMPONENTS_V1_AUDIENCE', process.env.COACH_COMPONENTS_V1_AUDIENCE])
  try {
    delete process.env.COACH_COMPONENTS_V1_AUDIENCE
    Object.assign(process.env, env)
    await check()
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

async function consume(stream: AsyncIterable<unknown>) {
  for await (const _ of stream) { /* assert the serialized request after the last chunk */ }
}

function verify(messages: { role: string; content: unknown }[], enabled: boolean, numeric = enabled) {
  assert.equal(messages[0].role, 'system')
  assert.equal(JSON.stringify(messages).split(version).length - 1, Number(enabled))
  const system = String(messages[0].content)
  assert.equal(system.includes('table.style'), enabled)
  assert.equal(system.includes('metrics 至多'), numeric)
  assert.match(system, /OUT-01/)
}

function wrongService(content = '先看两条边。') {
  const model: any = { id: 5, isActive: 1, provider: 'openai', modelCode: 'fixture' }
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: model.modelCode,
    evidence: syntheticAgentEvidence(model.modelCode) }
  const port = new InMemoryChatCompletionAdapter({ coach: { content, model: 'fixture', routeRevision: revision, finishReason: 'stop' } })
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any, {} as any,
    port, new ChatGatewayRouting(true, { 'openai:fixture': 'coach' }))
  return { service, port }
}

test('03C 由两个教练在同一轮按内容选择组件，不要求用户指定版式', () => usingFlags(true, true, async () => {
  const port = new InMemoryChatCompletionAdapter({ coach: '说明' })
  const service = new LlmService({} as any, {} as any, port)
  const wrong = wrongService()
  for (const q of ['复习时间只够一科，先从哪门开始？', '我不明白为什么要有这一项。']) {
    const options = { rawConversation: true, richContentOutput: true, presentation: presentationPlan('learning-chat', false, version) }
    await consume((await service.answerWithGatewayModelStream(q, [], 'coach', 1024, options)).stream)
    await consume(wrong.service.discussLearningStream({ mode:'explain', targetKind:'wrong-question', componentVersion:version,
      messages:[{role:'user',content:q}] }))
    for (const request of [port.requests.at(-1)!,wrong.port.requests.at(-1)!]) {
      verify(request.messages, true)
      const system = String(request.messages[0].content)
      assert.equal(system.split('按内容自主选择').length, 2)
      assert.match(system, /学生无需指定格式/)
      assert.ok(system.indexOf(version) < system.indexOf('OUT-01'))
      assert.match(system, request === port.requests.at(-1) ? /\[xy1-pair\]/ : /\[xy1-check\]/)
      assert.match(system, /拒绝的格式/)
      assert.match(system, /时间变化用 line/)
      assert.doesNotMatch(system, /普通对比优先 Markdown/)
      assert.equal(request.messages.at(-1)!.content,q)
    }
  }
  assert.equal(port.requests.length,2)
  assert.equal(wrong.port.requests.length,2)
}))

test('V1 only opts in for a supported request header, never from student input', () => usingFlags(true, true, async () => {
  const controller = Object.create(StudentController.prototype)
  for (const header of [undefined, 'unknown', version]) {
    const request = { user: { id: 1 }, headers: { 'x-coach-components': header } }
    const command = controller.buildLearningCommand(1, { content: version, componentVersion: version }, request)
    assert.equal(command.componentVersion, header === version ? version : undefined)
  }
}))

test('03C account scope discloses only current student eligibility, never identity or routes', () => usingFlags(true, true, async () => {
  const controller = Object.create(StudentController.prototype)
  const read = (id: number) => controller.coachComponents({ user: { id }, query: { userId: 1 }, headers: { 'x-user-id': '1' } })
  const off = { learning: false, wrong: false }
  const before = Date.now()
  const result = await read(1)
  assert.deepEqual(result, { version, learning: true, wrong: true, serverTime: result.serverTime,
    expiresAt: Number(process.env.COACH_COMPONENTS_V1_PILOT_UNTIL) * 1000 })
  assert.ok(result.serverTime >= before && result.serverTime <= Date.now())
  assert.deepEqual(await read(2), off)
  assert.deepEqual(await read(0), off)
  assert.deepEqual(await read(1.5), off)
  process.env.STUDENT_COACH_COMPONENTS_V1_ENABLED = 'false'
  const wrongOnly = await read(1)
  assert.equal(wrongOnly.learning, false)
  assert.equal(wrongOnly.wrong, true)
  process.env.WRONG_COACH_PRESENTATION_V1_ENABLED = 'false'
  assert.deepEqual(await read(1), off)
  process.env.STUDENT_COACH_COMPONENTS_V1_ENABLED = 'true'
  assert.equal((await read(1)).learning, true)
  assert.equal((await read(1)).wrong, false)
  const routes = process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES
  for (const invalid of ['', ' , ', '*', 'gateway:', 'gateway:*']) {
    process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = invalid
    assert.deepEqual(await read(1), off)
  }
  process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = routes
  delete process.env.COACH_COMPONENTS_V1_PILOT_USER_ID
  assert.deepEqual(await read(1), off)
  process.env.COACH_COMPONENTS_V1_PILOT_USER_ID = '1'
  for (const invalid of ['not-a-time', String(Date.now()), String(Math.floor(Date.now()/1000))]) {
    process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = invalid
    assert.deepEqual(await read(1), off)
  }
}))

test('03C all students: short renewable access keeps per-coach, identity and route checks, with a fail-closed rollback', () => usingFlags(true, true, async () => {
  const controller = Object.create(StudentController.prototype)
  const read = (id: number) => controller.coachComponents({ user: { id }, query: { audience: 'all', userId: 1 } })
  const off = { learning: false, wrong: false }
  assert.deepEqual(read(2), off)
  process.env.COACH_COMPONENTS_V1_AUDIENCE = 'all'
  for (const id of [1, 2]) {
    const grant = read(id)
    assert.deepEqual(grant, { version, learning: true, wrong: true, serverTime: grant.serverTime,
      expiresAt: grant.serverTime + 120_000, refreshAfterMs: 60_000 })
    assert.equal(coachComponentLifetime(grant, 'learning'), 120_000)
    assert.equal(coachComponentLifetime(grant, 'wrong'), 120_000)
    for (const invalid of [1, 0, '60000', 120_000]) {
      assert.equal(coachComponentLifetime({ ...grant, refreshAfterMs: invalid }, 'wrong'), 0)
    }
    assert.equal(coachComponentLifetime({ ...grant, expiresAt: grant.expiresAt + 1 }, 'learning'), 0)
    assert.equal(coachComponentLifetime({ ...grant, userId: id }, 'learning'), 0)
  }
  for (const id of [0, -1, NaN, 1.2, Number.MAX_SAFE_INTEGER + 1]) assert.deepEqual(read(id), off)
  process.env.STUDENT_COACH_COMPONENTS_V1_ENABLED = 'false'
  assert.equal(read(2).learning, false)
  assert.equal(read(2).wrong, true)
  process.env.WRONG_COACH_PRESENTATION_V1_ENABLED = 'false'
  assert.deepEqual(read(2), off)
  process.env.STUDENT_COACH_COMPONENTS_V1_ENABLED = 'true'
  assert.equal(read(2).learning, true)
  assert.equal(read(2).wrong, false)
  process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED = 'false'
  assert.deepEqual(read(2), off)
  process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED = 'true'
  for (const audience of ['off', 'ALL', 'all ', '*', '']) {
    process.env.COACH_COMPONENTS_V1_AUDIENCE = audience
    assert.deepEqual(read(1), off)
    assert.deepEqual(read(2), off)
  }
  process.env.COACH_COMPONENTS_V1_AUDIENCE = 'pilot'
  assert.equal(read(1).learning, true)
  assert.deepEqual(read(2), off)
  process.env.COACH_COMPONENTS_V1_AUDIENCE = 'all'
  process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = '*,gateway:*'
  assert.deepEqual(read(2), off)
}))

test('03C pilot, all students and rollback are enforced at the final V1, map and wrong-question requests', () => usingFlags(true, true, async () => {
  const learning = Object.create(StudentController.prototype)
  const port = new InMemoryChatCompletionAdapter({ coach: '说明' })
  const service = new LlmService({} as any, {} as any, port)
  const wrong = wrongService()
  const map = wrongService('先看图形的边长和单位，再比较周长与面积的计算方法。')
  const received: unknown[] = []
  const controller = new StudentUploadedWrongQuestionController({
    async *prepareLearningMapStream(_user: number, _id: number, signal: AbortSignal, declared?: string) {
      received.push(declared)
      await consume(map.service.learningMapStream({ title: '面积和周长' }, false, signal, undefined, undefined, 'wrong-question', declared))
      yield { type: 'done', result: {} }
    },
    async learningAction(_user: number, _id: number, _body: unknown, options: { componentVersion?: string }) {
      received.push(options.componentVersion)
      await consume(wrong.service.discussLearningStream({ mode: 'explain', targetKind: 'wrong-question',
        componentVersion: options.componentVersion, messages: [{ role: 'user', content: '对比两种方法。' }] }))
    },
    recordConversationLatency() {},
  } as any)
  const response: any = { on() {}, off() {}, status() {}, setHeader() {}, write(event: string) { assert.doesNotMatch(event, /^event: error/) }, end() {} }
  const check = async (userId: number, expected: boolean, header: unknown = version, negotiated = expected) => {
    const request = { user: { id: userId }, headers: { 'x-coach-components': header, 'x-user-id': '1' } }
    const command = learning.buildLearningCommand(1, { content: version, userId: 1, componentVersion: version }, request)
    const presentation = presentationPlan('learning-chat', false, command.componentVersion)
    await service.answerWithGatewayModel('对比两种方法。', [], 'coach', 1024, { rawConversation: true, richContentOutput: true, presentation })
    const count = wrong.port.requests.length
    await controller.mapStream(1, request, response)
    await controller.actionStream(1, request, { action: 'conversation_send', stage: 'explain', userId: 1, componentVersion: version }, response)
    assert.equal(port.requests.length, count + 1)
    assert.equal(map.port.requests.length, count + 1)
    assert.equal(wrong.port.requests.length, count + 1)
    assert.deepEqual([command.componentVersion, ...received.splice(0)], Array(3).fill(negotiated ? version : undefined))
    verify(port.requests.at(-1)!.messages, expected)
    verify(map.port.requests.at(-1)!.messages, expected, false)
    verify(wrong.port.requests.at(-1)!.messages, expected)
  }
  await check(1, true)
  await check(2, false)
  await check(1, false, [version, version])
  process.env.COACH_COMPONENTS_V1_PILOT_USER_ID = '1,2'
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_PILOT_USER_ID = '1'
  const activeUntil = process.env.COACH_COMPONENTS_V1_PILOT_UNTIL!
  delete process.env.COACH_COMPONENTS_V1_PILOT_UNTIL
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = String(Date.now() + 600_000)
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = 'invalid'
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = String(Math.floor(Date.now() / 1000) - 1)
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = activeUntil
  await check(1, true)
  delete process.env.COACH_COMPONENTS_V1_PILOT_USER_ID
  await check(1, false)
  delete process.env.COACH_COMPONENTS_V1_PILOT_UNTIL
  await check(1, false)
  process.env.COACH_COMPONENTS_V1_AUDIENCE = 'all'
  await check(1, true)
  await check(2, true)
  await check(0, false)
  await check(2, false, 'unknown')
  await check(2, false, [version, version])
  // The client may still advertise support after an operator withdraws this route.
  const routes = process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES!
  process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = 'gateway:other'
  await check(2, false, version, true)
  process.env.COACH_COMPONENTS_V1_VERIFIED_ROUTES = routes
  process.env.COACH_COMPONENTS_V1_AUDIENCE = 'off'
  await check(2, false)
  process.env.COACH_COMPONENTS_V1_PILOT_USER_ID = '1'
  process.env.COACH_COMPONENTS_V1_PILOT_UNTIL = activeUntil
  await check(1, false)
  delete process.env.COACH_COMPONENTS_V1_AUDIENCE
  await check(1, true)
  await check(2, false)
}))

for (const learning of [false, true]) for (const wrong of [false, true]) {
  test('V1 and single-question final requests retain independent capabilities ' + [learning, wrong], () => usingFlags(learning, wrong, async () => {
    const port = new InMemoryChatCompletionAdapter({ coach: '说明', backup: '后备' })
    const service = new LlmService({} as any, {} as any, port)
    const presentation = presentationPlan('learning-chat', false, version)!
    const original = presentation.rules
    const options = { rawConversation: true, richContentOutput: true, presentation }
    await service.answerWithGatewayModel('比较面积和周长', [], 'coach', 1024, options)
    await consume((await service.answerWithGatewayModelStream('比较面积和周长', [], 'coach', 1024, options)).stream)
    await consume((await service.answerWithGatewayModelStream('比较面积和周长', [], 'backup', 1024, options)).stream)
    await service.answerWithGatewayModel('比较面积和周长', [], 'coach', 1024, { ...options, presentation: presentationPlan('learning-chat') })
    assert.equal(presentation.rules, original)
    assert.equal(port.requests.length, 4)
    port.requests.forEach((call, i) => {
      const enabled = learning && i < 2
      verify(call.messages, enabled)
      const system = String(call.messages[0].content)
      assert.equal(system.includes('[xy1-pair]: #xy'), enabled)
      assert.equal(system.includes('[xy1-pair-end]: #xy'), enabled)
      assert.equal(system.includes('普通对比优先 Markdown'), false)
    })
    const coach = wrongService()
    for (const mode of ['guide', 'explain', 'practice', 'review']) {
      await consume(coach.service.discussLearningStream({ mode, targetKind: 'wrong-question', componentVersion: version,
        messages: [{ role: 'user', content: mode === 'practice' ? '只给提示' : '请帮我比较面积和周长。' }] }))
      const enabled = wrong && mode !== 'practice'
      const messages = coach.port.requests.at(-1)!.messages
      verify(messages, enabled, enabled && mode !== 'guide')
      assert.equal(String(messages[0].content).includes('[xy1-pair]'), false)
    }
    assert.equal(coach.port.requests.length, 4)
    const hint = String(coach.port.requests[2].messages[0].content)
    assert.match(hint, /不公布选项字母、最终表达式/)
    assert.match(hint, /不调用工具或绘图/)
  }))
}

for (const mode of ['guide', 'explain']) test(mode + ' 明确只要提示时，普通和 Agent 最终请求均隔离组件，否定提示和一般困难仍走讲解', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  for (const [content, hint] of [['给点提示但不要告诉我答案。', true], ['只提示当前一步。', true],
    ['不要提示，请详细讲这道题。', false], ['我不会。', false]] as const) {
    const input = { mode, componentVersion: version, messages: [{ role: 'user' as const, content }] }
    await consume(service.discussLearningStream({ ...input, targetKind: 'wrong-question' }))
    const agent = await service.prepareConversationAgent(input)
    assert.ok(agent)
    await consume(service.runConversationAgent(agent, { runId: 'synthetic', signal: new AbortController().signal,
      assertActive: async () => {}, execute: async () => assert.fail('unexpected tool execution') }))
    const [stream, tool] = port.requests.slice(-2)
    for (const call of [stream, tool]) {
      verify(call.messages, !hint, !hint && mode === 'explain')
      assert.equal(String(call.messages[0].content).includes('本轮是只给提示的请求'), hint)
      assert.equal(String(call.messages[0].content).includes('每次只引导当前一步'), !hint)
    }
    assert.equal(!!tool.tools?.length, !hint)
  }
}))

test('错题聊天中的变式批改要指明下一步，不能冒充题卡提交，提示和独立拍题不继承', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  for (const mode of ['guide', 'explain', 'practice']) {
    const input = { mode, messages: [
      { role: 'assistant' as const, content: '每天 x 件，原计划 y 天，提前 3 天完成。总量和现在每天的件数各是多少？' },
      { role: 'user' as const, content: '（1）xy （2）xy/(y-3)' },
    ] }
    await consume(service.discussLearningStream({ ...input, targetKind: 'wrong-question' }))
    const agent = await service.prepareConversationAgent(input)
    assert.ok(agent)
    await consume(service.runConversationAgent(agent, { runId: 'synthetic', signal: new AbortController().signal,
      assertActive: async () => {}, execute: async () => assert.fail('unexpected tool execution') }))
    for (const call of port.requests.slice(-2)) {
      const system = String(call.messages[0].content)
      assert.ok(system.includes('聊天变式') && system.includes('下一步') && system.includes('正式提交'))
      assert.ok(!system.includes('建议点击反思回顾'))
      assert.equal(system.includes('每次只引导当前一步'), mode !== 'practice')
      assert.ok(!system.includes('{"reply":'))
      assert.equal(system.includes('[AI_COACH_QUESTION]'), mode === 'practice')
      if (call.tools?.length) assert.ok(system.includes('purpose=diagnostic'))
      assert.equal(call.messages.at(-1)?.content, input.messages[1].content)
    }
    await consume(service.discussLearningStream(input))
    assert.ok(!String(port.requests.at(-1)!.messages[0].content).includes('聊天变式'))
  }
}))

test('Agent preserves the tool contract, hint-only isolation and verified fallback intersection', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  for (const mode of ['guide', 'explain', 'practice']) {
    const prepared = await service.prepareConversationAgent({ mode, componentVersion: version,
      messages: [{role: 'user', content: mode === 'practice' ? '提示一下' : '帮我比较两个图形。'}] })
    assert.ok(prepared)
    await consume(service.runConversationAgent(prepared, { runId: 'synthetic', signal: new AbortController().signal,
      assertActive: async () => {}, execute: async () => assert.fail('unexpected tool execution') }))
    const call = port.requests.at(-1)!
    verify(call.messages, mode !== 'practice', mode === 'explain')
    assert.equal(!!call.tools?.length, mode !== 'practice')
    assert.equal(call.expectedRouteRevision, revision)
  }
  const review = await service.prepareConversationAgent({ mode: 'review', messages: [{role: 'user', content: '说说我哪里错了。'}] })
  assert.ok(review)
  await consume(service.runConversationAgent(review, { runId: 'synthetic', signal: new AbortController().signal,
    assertActive: async () => {}, execute: async () => assert.fail('unexpected tool execution') }))
  const system = String(port.requests.at(-1)!.messages[0].content)
  assert.ok(system.includes('不出新练习') && system.includes('present_learning_ui'))
  assert.ok(!system.includes('{"reply":') && !system.includes('【聊天图示】') && !system.includes('每次只引导当前一步'))
  const plan = presentationPlan('learning-agent', false, version)
  assert.ok(plan?.rules.includes('<br>') && plan.rules.includes("isn't"))
  assert.ok(componentRules(plan, [agentRoute]))
  assert.equal(componentRules(plan, [agentRoute, 'agent:other:unverified:' + revision]), '')
  assert.equal(componentRules(plan, [agentRoute.replace(revision, 'd'.repeat(64))]), '')
  assert.equal(componentRules(plan, []), '')
  process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED = 'false'
  assert.equal(presentationPlan('learning-agent', false, version), undefined)
}))


test('#1500: a self-contained measurement table stays in chat even if the report model proposes generation', async () => {
  const instruction = '用二级标题“测量记录”开头。请用七列表格列出两组长度（厘米），表头为组别、第一次、第二次、第三次、最小值、最大值、平均值。甲组 12.30、12.45、12.60，乙组 10.20、10.50、10.80。保留两位小数。再用编号列两条发现，加粗关键词，最后用公式说明平均值。'
  const prisma: any = {
    chatSession: { findFirst: async () => ({ id: 10, userId: 7, selectedModelId: 42 }) },
    chatMessage: { findFirst: async () => ({ id: 5, sequence: 1, content: instruction, createdAt: new Date() }), findMany: async () => [] },
    aiModel: { findFirst: async () => ({ id: 42 }) },
    learningReport: { findMany: async () => [] },
  }
  let calls = 0
  for (const action of ['chat', 'generate']) {
    const tool = new StudentReportTool(prisma, { request: async () => assert.fail('must not write a report') } as any, {
      completeWithModelMessages: async (id: number, messages: any[]) => {
        calls++
        assert.equal(id, 42)
        assert.match(messages[0].content, /严格 JSON/)
        assert.doesNotMatch(messages[0].content, /03c-components-v1|OUT-\d\d/)
        assert.ok(messages[1].content.includes(instruction))
        return JSON.stringify(action === 'chat' ? { action } : { action, instruction, subjects: [] })
      },
    } as any)
    assert.deepEqual(await tool.route(10, 7, 5), null)
  }
  assert.equal(calls, 2)
})

test('桌面通用画布只对声明能力且通过路由核验的两种教练开放，不根据学生措辞加图', () => usingFlags(true, true, async () => {
  const learning = Object.create(StudentController.prototype)
  const port = new InMemoryChatCompletionAdapter({ coach: '解释' })
  const service = new LlmService({} as any, {} as any, port)
  const wrong = wrongService()
  const request = (id = 1, figures: unknown = 'scene-v1') => ({
    user: { id }, headers: { 'x-coach-components': version, 'x-coach-figures': figures },
  })
  const question = '为什么同一个高度会遇到两次？'
  const controller = new StudentUploadedWrongQuestionController({
    async learningAction(_user: number, _id: number, _body: unknown, options: { componentVersion?: string }) {
      await consume(wrong.service.discussLearningStream({ mode: 'explain', targetKind: 'wrong-question',
        componentVersion: options.componentVersion, messages: [{ role: 'user', content: question }] }))
    },
    recordConversationLatency() {},
  } as any)
  const response: any = { on() {}, off() {}, status() {}, setHeader() {}, write(chunk: string) { assert.doesNotMatch(chunk, /^event: error/) }, end() {} }
  for (const [req, permitted] of [[request(), true], [request(1, 'unknown'), false], [request(1, 'function-v1'), false],
    [request(1, ['scene-v1']), false], [request(2), false]] as const) {
    const dto = learning.buildLearningCommand(1, { content: question }, req)
    const presentation = presentationPlan('learning-chat', false, dto.componentVersion)
    await consume((await service.answerWithGatewayModelStream(question, [], 'coach', 1024,
      { rawConversation: true, richContentOutput: true, presentation })).stream)
    const previous = wrong.port.requests.length
    await controller.actionStream(1, req as any, { action: 'conversation_send', stage: 'explain' } as any, response)
    assert.equal(wrong.port.requests.length, previous + 1)
    for (const call of [port.requests.at(-1)!, wrong.port.requests.at(-1)!]) {
      const system = String(call.messages[0].content)
      assert.equal(system.split('[xy1-scene-inline]: #xy').length - 1, permitted ? 1 : 0)
      assert.equal(system.includes('"type":"scene"'), permitted)
      assert.doesNotMatch(system, /"kind":"(?:wheel|linear)"|xy1-fn-inline|同一座舱匀速|t 和 T−t/)
      if (permitted) assert.ok(system.lastIndexOf('"type":"scene"') > system.lastIndexOf('math-diagram'))
      assert.equal(call.messages.at(-1)!.content, question)
    }
    const agent = presentationPlan('learning-agent', false, dto.componentVersion)
    assert.equal(offersSceneTool(agent, componentRules(agent, [agentRoute])), permitted)
    assert.equal(componentRules(agent, [agentRoute, 'gateway:other']), '')
    for (const purpose of ['wrong-map', 'wrong-guide', 'wrong-practice', 'wrong-hint'] as const) {
      assert.doesNotMatch(componentRules(presentationPlan(purpose, false, dto.componentVersion), 'gateway:coach'), /"type":"scene"/)
    }
    assert.doesNotMatch(componentRules(presentationPlan('wrong-agent', false, dto.componentVersion), [agentRoute], true), /"type":"scene"/)
    assert.equal(componentRules(presentationPlan('wrong-explain', true, dto.componentVersion), 'gateway:coach'), '')
  }
  const versionWithFigures = learning.buildLearningCommand(1, { content: question }, request()).componentVersion
  const agent = await wrong.service.prepareConversationAgent({ mode:'explain', componentVersion:versionWithFigures,
    messages: [{ role:'user', content:question }] })
  assert.ok(agent)
  // A verified desktop agent can choose text even when a canvas is available.
  let requests = 0
  wrong.port.stream = async function* (request) {
    assert.equal(++requests, 1)
    assert.equal(request.toolChoice, 'required')
    assert.equal(request.messages.at(-1)!.content, question)
    assert.match(String(request.messages[0].content), /draw_interactive_scene/)
    yield { model: 'fixture', content: '', finishReason: 'tool_calls', toolCallDeltas: [{ index: 0, id: 'text',
      function: { name: 'reply_in_text', arguments: '{"text":"先看条件。"}' } }] }
  }
  const events: CoachAgentEvent[] = []
  for await (const event of wrong.service.runConversationAgent(agent, { runId: 'figures', signal: new AbortController().signal,
    assertActive: async () => {}, execute: async () => assert.fail() })) events.push(event)
  assert.equal(requests, 1)
  assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
  assert.deepEqual(events[0], { type: 'text_delta', text: '先看条件。' })
}))

// The agent may send a complete illustrated explanation in one tool call.
// No second inference, pending UI receipt or fabricated answer is needed.
test('双教练画布是可选的最终答复，新旧客户端和只提示互相隔离', () => usingFlags(true, true, async () => {
  const question = '这两个量是怎么一起变化的？'
  const prompt = { role: 'user' as const, content: question }
  const { service, port } = wrongService()
  for (const [mode, hintOnly, componentVersion, enabled] of [
    ['explain', false, figuresVersion, true], ['guide', false, figuresVersion, false],
    ['practice', false, figuresVersion, false], ['explain', true, figuresVersion, false],
    ['explain', false, version, false], ['explain', false, undefined, false],
  ] as const) {
    const agent = await service.prepareConversationAgent({ mode, componentVersion, hintOnly, messages: [prompt] })
    assert.ok(agent)
    const result = consume(service.runConversationAgent(agent, { runId: 'desktop', execute: async () => assert.fail() }))
    // The fixture always returns bare content. Only an active choice requires one named function.
    if (enabled) await assert.rejects(result, /不完整/)
    else await result
    const request = port.requests.at(-1)!
    assert.equal(request.messages.at(-1)!.content, question)
    assert.equal(request.tools?.filter(t => t.function.name === 'draw_interactive_scene').length ?? 0, Number(enabled))
    assert.equal(request.tools?.filter(t => t.function.name === 'reply_in_text').length ?? 0, Number(enabled))
    assert.equal(request.toolChoice, enabled ? 'required' : hintOnly ? undefined : 'auto')
    assert.equal(String(request.messages[0].content).includes('draw_interactive_scene'), enabled)
    assert.doesNotMatch(String(request.messages[0].content), /xy1-scene-inline/)
    const system = String(request.messages[0].content)
    if (enabled) {
      assert.match(system, /reply_in_text/)
      assert.ok(!system.includes('自主决定直接回复或调用 present_learning_ui'))
      assert.match(system, /静态数学图形使用 math 块/)
      const decision = system.indexOf('draw_interactive_scene')
      assert.ok(decision > system.indexOf('静态数学图形使用 math 块'))
      assert.ok(system.includes('[xy1-check]') && decision > system.indexOf('[xy1-check]'))
      assert.ok(system.includes('先选讲解方式') && system.includes('直接回答'))
      const draw = request.tools?.find(t => t.function.name === 'draw_interactive_scene')
      assert.match(JSON.stringify(draw?.function.parameters), /vertical_circle/)
      assert.doesNotMatch(JSON.stringify(draw), /摩天轮|座舱/)
      // The short construction contract describes the available operations.
      // Keep the legacy free-form example working through both entry points.
      assert.deepEqual(draw?.function.parameters, COACH_LINKED_SCENE_TOOL.parameters)
      assert.equal(draw?.function.description, COACH_LINKED_SCENE_TOOL.description)
      assert.match(draw!.function.description!, /construction.*inspect.*motion/)
      const sample = COACH_SCENE_TOOL.description.split('参数示例：')[1]
      assert.ok(sample && sceneAnswer(sample, '')?.includes('[xy1-scene-inline]'))
      assert.equal(COACH_LINKED_SCENE_TOOL.render(sample, ''), sceneAnswer(sample, ''))
      const compared = { ...JSON.parse(sample), inspect: { at: [2, 4], relation: 'higher' } }
      assert.match(COACH_LINKED_SCENE_TOOL.render(JSON.stringify(compared), '')!, /输出为 4.*输出为 16.*xy1-scene-inline/s)
      compared.inspect.relation = 'lower'
      assert.doesNotMatch(COACH_LINKED_SCENE_TOOL.render(JSON.stringify(compared), '')!, /xy1-scene-inline/)
      assert.equal(system.split('draw_interactive_scene').length, 2)
      assert.ok(!system.includes('摩天轮'))
    } else if (!hintOnly) {
      assert.match(system, /自主决定直接回复或调用 present_learning_ui/)
    }
    if (hintOnly) assert.equal(request.tools, undefined)
  }
}))

test('错题讲解选择文字时保留原文分片，不写工具回执或再次调用', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  const agent = await service.prepareConversationAgent({ mode: 'explain', componentVersion: figuresVersion,
    messages: [{ role: 'user', content: '为什么这一步不成立？' }] })
  assert.ok(agent)
  let requests = 0
  port.stream = async function* (request) {
    assert.equal(++requests, 1)
    assert.equal(request.toolChoice, 'required')
    yield { model: 'fixture', content: '', toolCallDeltas: [{ index: 0, id: 't', function: { name: 'reply_in_text', arguments: '{"text":"先看条件。' } }] }
    yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: '\\n再看 $a^2$。"}' } }], finishReason: 'tool_calls' }
  }
  const events: CoachAgentEvent[] = []
  for await (const event of service.runConversationAgent(agent, { runId: 'desktop', execute: async () => assert.fail() })) events.push(event)
  const content = '先看条件。\n再看 $a^2$。'
  assert.deepEqual(events, [{ type: 'text_delta', text: '先看条件。' }, { type: 'text_delta', text: '\n再看 $a^2$。' },
    { type: 'completed', content, waiting: false, messages: [{ role: 'assistant', content }] }])
  assert.equal(requests, 1)
}))

test('错题文字终答不能以损坏题卡触发补写，原有合规题卡仍然有效', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  const agent = await service.prepareConversationAgent({ mode: 'explain', componentVersion: figuresVersion,
    messages: [{ role: 'user', content: '我能自己试一道吗？' }] })
  assert.ok(agent)
  for (const complete of [false, true]) {
    let requests = 0
    const text = '试一下。\n[AI_COACH_QUESTION]' + (complete ? '{"id":"t1","type":"open","stem":"谈谈你的理由。"}[/AI_COACH_QUESTION]' : '{')
    port.stream = async function* () {
      assert.equal(++requests, 1)
      const raw = JSON.stringify({ text })
      for (const [i, part] of [raw.slice(0, 20), raw.slice(20)].entries()) {
        yield { model: 'fixture', content: '', toolCallDeltas: [{ index: 0, id: 't', function: {
          name: i ? '' : 'reply_in_text', arguments: part } }] }
      }
      yield { content: '', finishReason: 'tool_calls' }
    }
    const stream = service.runConversationAgent(agent, { runId: 'desktop', execute: async () => assert.fail() })
    const deltas: string[] = []
    const drain = async () => { for await (const event of stream) if (event.type === 'text_delta') deltas.push(event.text) }
    if (complete) await drain()
    else await assert.rejects(drain(), /不完整/)
    assert.equal(deltas.join(''), complete ? text : '试一下。\n')
    assert.ok(!deltas[0].includes('[AI_'))
    assert.equal(requests, 1)
  }
}))

test('绘图工具增量收齐后一次返回模型原文与可重建画布；坏参数只保留独立讲解', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  const base = { explanation: '先观察两个量的对应关系。', observation: '试着改变起点。',
    title: '两种变化', param: ['t', 0, 3, 1, '时间'], let: { s: 't*t' },
    views: [{ marks: [['point', 's', 0]] }, { axes: ['时间', '位置'], marks: [['plot', 's']] }] }
  const run = async (changes: object, finishReason = 'tool_calls', mixed = false, prefix = '') => {
    let requests = 0
    port.stream = async function* (request) {
      assert.equal(++requests, 1)
      assert.equal(request.toolChoice, 'required')
      assert.ok(request.tools?.some(tool => tool.function.name === 'draw_interactive_scene'))
      const args = JSON.stringify({ ...base, ...changes })
      yield { model: 'fixture', content: prefix, toolCallDeltas: [{ index: 0, id: 'demo', function: { name: 'draw_interactive_', arguments: args.slice(0, 7) } }] }
      yield { content: '', toolCallDeltas: [{ index: 0, function: { name: 'scene', arguments: args.slice(7) } }] }
      if (mixed) yield { content: '', toolCallDeltas: [{ index: 1, id: 'other', function: { name: 'present_learning_ui', arguments: '{}' } }] }
      yield { content: '', finishReason }
    }
    const agent = await service.prepareConversationAgent({ mode: 'explain', componentVersion: figuresVersion,
      messages: [{ role: 'user', content: '这两个量是怎么一起变化的？' }] })
    assert.ok(agent)
    const events: CoachAgentEvent[] = []
    for await (const event of service.runConversationAgent(agent, { runId: 'desktop', execute: async () => assert.fail('不得写作答回执') })) events.push(event)
    assert.equal(requests, 1)
    assert.deepEqual(events.map(event => event.type), ['text_delta', 'completed'])
    const last = events.at(-1)!
    assert.ok(last.type === 'completed' && !last.waiting)
    assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
    assert.deepEqual(events[0], { type: 'text_delta', text: last.content })
    return last.content
  }
  const full = await run({})
  assert.ok(full.startsWith(base.explanation + '\n\n[xy1-scene-inline]: #xy '))
  assert.ok(full.endsWith('\n\n' + base.observation))
  assert.equal(full.match(/xy1-scene-inline/g)?.length, 1)
  for (const invalid of [{ let: { s: 'fetch(t)' } }, { let: { s: '1/(t-0.01)' } }, { title: '<script>' }, { views: [] },
    { unsafe: true }, { title: undefined }, { observation: undefined }, { param: ['t', 0, 3, 1] }]) {
    assert.equal(await run(invalid), base.explanation)
  }
  await assert.rejects(run({}, 'length'), /不完整/)
  await assert.rejects(run({}, 'tool_calls', true), /不完整/)
  await assert.rejects(run({ explanation: '[AI_COACH_QUESTION]{}' }), /不完整/)
  await assert.rejects(run({ observation: '[AI_COACH_ANSWER]{}' }), /不完整/)
  await assert.rejects(run({}, 'tool_calls', false, '[AI_COACH_QUESTION]'), /不完整/)
}))

test('拒图、提示或已输出正文后续写，出站工具与说明同时撤下，越权调用不执行也不续调', () => usingFlags(true, true, async () => {
  const { service, port } = wrongService()
  for (const [content, initialContent] of [
    ['只要一个提示', ''], ['这题我只要一个小提示。', ''], ['只要一个简短的提示', ''],
    ['请不要画图', ''], ['我不想看图，解释一下原因。', ''], ['不画图，讲讲这个过程。', ''],
    ['只给我文字', ''], ['这两个量有什么关系？', '已有内容'],
  ]) {
    let requests = 0
    port.stream = async function* (request) {
      assert.equal(++requests, 1)
      assert.ok(!request.tools?.some(t => t.function.name === 'draw_interactive_scene'))
      assert.ok(!request.tools?.some(t => t.function.name === 'reply_in_text'))
      assert.notEqual(request.toolChoice, 'required')
      assert.doesNotMatch(String(request.messages[0].content), /draw_interactive_scene/)
      yield { model: 'fixture', content: '', toolCallDeltas: [{ index: 0, id: 'unexpected', function: { name: 'draw_interactive_scene', arguments: '{}' } }] }
      yield { content: '', finishReason: 'tool_calls' }
    }
    const agent = await service.prepareConversationAgent({ mode: 'explain', componentVersion: figuresVersion, messages: [{ role: 'user', content }] })
    assert.ok(agent)
    assert.equal(agent.hintOnly, content.includes('提示'))
    await assert.rejects(consume(service.runConversationAgent(agent, { runId: 'desktop', initialContent, execute: async () => assert.fail() })), /不完整/)
    assert.equal(requests, 1)
  }
}))
