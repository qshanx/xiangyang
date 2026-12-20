import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { Reflector } from '@nestjs/core'
import { AiModelsController } from '../src/ai-models/ai-models.controller'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { ACTIVE_ROLE_KEY } from '../src/auth/decorators/active-role.decorator'
import { PERMISSION_KEY } from '../src/auth/decorators/permission.decorator'
import { CoachAgentRunner, CoachToolCallCollector, COACH_AGENT_LIMITS, coachToolFingerprint, type CoachAgentRun, type CoachAgentEvent } from '../src/learning-core/coach-agent/coach-agent-runner'
import { triangleRanges } from '../src/rag/triangle-side-relation'
import { COACH_READING_TOOL, COACH_SEARCH_TOOL, COACH_UI_TOOL } from '../src/learning-core/coach-agent/coach-agent-tools'
import { PHOTO_PAGE_AGENT_TOOLS } from '../src/student/photo-study/photo-agent-tools'
import { AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, AI_COACH_INTERACTIVE_QUESTION_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { modelAgentFingerprint, readVerifiedCoachAgentCapability, readVerifiedCoachAgentBinding, sameCoachAgentBinding } from '../src/learning-core/coach-agent/coach-agent-capability'
import type { ChatCompletionPort, ChatCompletionRequest, ChatCompletionStreamEvent } from '../src/learning-core/ports/chat-completion.port'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { probeCoachAgentCapability } from '../src/ai-models/coach-agent-capability-probe'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

const revision = 'a'.repeat(64)
test('Agent practice instructions route diagrams through the tool while legacy prompts keep fenced diagrams', () => {
  assert.match(AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, /先通过 present_learning_ui 工具绘制图形/)
  assert.doesNotMatch(AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, /输出一张完整的 `geometry`/)
  assert.match(AI_COACH_INTERACTIVE_QUESTION_PROMPT, /输出一张完整的 `geometry`/)
})
const card = { layout: 'stack' as const, blocks: [{ id: 'choice', type: 'choice' as const, purpose: 'diagnostic' as const, prompt: '哪里卡住了？', options: [{ id: 'one', label: '题意' }, { id: 'two', label: '步骤' }] }] }
const presentation = { ...card, id: 'present-1', version: 1 as const, afterTextOffset: 0, status: 'active' as const, submissions: [] }
const callEvents = (name: string, input: unknown, id = 'call-1'): ChatCompletionStreamEvent[] => [
  { content: '', toolCallDeltas: [{ index: 0, id, function: { name, arguments: JSON.stringify(input).slice(0, 8) } }] },
  { content: '', toolCallDeltas: [{ index: 0, function: { arguments: JSON.stringify(input).slice(8) } }] },
  { content: '', finishReason: 'tool_calls' },
]
function scripted(rounds: ChatCompletionStreamEvent[][]) {
  const requests: ChatCompletionRequest[] = []
  const port: ChatCompletionPort = { complete: async () => { throw new Error('unexpected completion') }, async *stream(request) {
    requests.push(structuredClone({ ...request, signal: undefined })); const events = rounds.shift(); assert.ok(events)
    for (const event of events) yield { model: 'synthetic-v1', ...event }
  } }
  return { port, requests }
}
function input(execute: CoachAgentRun['execute']): CoachAgentRun {
  return { runId: 'run-1', modelAlias: 'coach', routeRevision: revision, actualModel: 'synthetic-v1', messages: [{ role: 'user', content: '解释一下。' }], tools: [COACH_UI_TOOL, COACH_SEARCH_TOOL], maxTokens: 1000, execute }
}
async function collect(events: AsyncIterable<CoachAgentEvent>) { const result: CoachAgentEvent[] = []; for await (const event of events) result.push(event); return result }

test('verified conclusion uses the current calculation, cannot mix an unchecked inequality, and needs no new inference', async () => {
  const name = 'present_verified_result'
  const facts = [{ label: '固定两边 3 cm 和 7 cm', explanation: '第三边必须满足 $4 < x < 10$。' }]
  const run = (round: ChatCompletionStreamEvent[], results = facts) => {
    const fake = scripted([round])
    const result = collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('a calculation output is not a second tool turn')),
      verifiedResults: () => results,
    }))
    return { requests: fake.requests, result }
  }
  const call = callEvents(name, { condition: facts[0].label, conclusion: '只要小于 10' })
  const attempt = run([...call.slice(0, -1), { content: '只要小于 10', finishReason: 'tool_calls' }])
  const events = await attempt.result
  assert.deepEqual(events.filter(item => item.type === 'text_delta'), [{ type: 'text_delta', text: facts[0].explanation }])
  assert.equal(attempt.requests.length, 1)
  assert.ok(attempt.requests[0].tools?.some(tool => tool.function.name === 'present_learning_ui'))
  assert.doesNotMatch(JSON.stringify(events), /只要小于/)
  await assert.rejects(run(call, []).result, /不完整/)
  await assert.rejects(run(callEvents(name, { condition: '上道题的条件' })).result, /不完整/)
  await assert.rejects(run([{ content: '另一个结论' }, ...call]).result, /不完整/)
})

test('an authorized page read supplies this turn’s bounds and the final integer check needs no extra inference', async () => {
  const page = '例 6 两根木棒长 9 cm 和 4 cm，第三根选 3 cm 或 12 cm，能围成三角形吗？'
  const fake = scripted([
    callEvents('read_attached_pdf', { query: '题面中的两根木棒' }),
    callEvents('present_verified_result', { condition: '固定两边 4 cm 和 9 cm', studentIntegers: [6, 7, 8, 9, 10, 11, 12] }, 'call-2'),
  ])
  let facts: ReturnType<typeof triangleRanges> = []
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => {
      facts = triangleRanges([page], [])
      return { output: { pdfExcerpt: page } }
    }),
    tools: [COACH_READING_TOOL, COACH_UI_TOOL], verifiedResults: () => facts,
  }))
  assert.equal(fake.requests.length, 2)
  assert.deepEqual(fake.requests.map(req => req.tools?.some(tool => tool.function.name === 'present_verified_result')), [false, true])
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: facts[0].checkIntegers([6, 7, 8, 9, 10, 11, 12]) }])
  assert.ok(events.some(event => event.type === 'completed' && /答案正确.*5 < x < 13.*4 \+ 5 = 9.*4 \+ 9 = 13/.test(event.content)))
})

test('a split present_ tool name preserves ordinary UI prose and withholds unchecked calculations', async () => {
  const facts = [{ label: '待核条件', explanation: '已核对结论' }]
  for (const ui of [true, false]) {
    const fake = scripted([[
      { content: '同帧正文', toolCallDeltas: [{ index: 0, id: 'split', function: { name: 'present_' } }] },
      { content: '继续', toolCallDeltas: [{ index: 0, function: {
        name: ui ? 'learning_ui' : 'verified_result', arguments: JSON.stringify(ui ? card : { condition: facts[0].label }),
      } }], finishReason: 'tool_calls' },
    ]])
    const result = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async call => {
        assert.equal(call.assistantMessage.content, '同帧正文继续')
        assert.equal(call.afterTextOffset, '同帧正文继续'.length)
        return { output: {}, presentation, waiting: true }
      }),
      verifiedResults: () => facts,
    }))
    const expected = ui ? '同帧正文继续' : facts[0].explanation
    assert.deepEqual(result.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: expected }])
    assert.ok(result.some(event => event.type === 'completed' && event.content === expected))
    assert.equal(result.some(event => event.type === 'ui'), ui)
  }
})

test('independent exercise is one clean turn, never mixed with existing content or advice', async () => {
  const exercise = 'assign_independent_question'
  const stem = '有 24 本书，平均放到 4 个格子中，每格放几本？'
  const run = (rounds: ChatCompletionStreamEvent[][], initialContent = '') => {
    const fake = scripted(rounds)
    return collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => ({ output: {}, presentation })), independentQuestion: true, initialContent,
    }))
  }
  const call = callEvents(exercise, { stem })
  await assert.rejects(run([[{ content: '可以先想除法。' }, ...call]]), /不完整/)
  await assert.rejects(run([call], '刚才的提示'), /不完整/)
  await assert.rejects(run([callEvents('present_learning_ui', card), call]), /不完整/)
  for (const invalid of [stem + '\n先想除法。', '有 24 本书。\n\n每格放几本？']) {
    await assert.rejects(run([callEvents(exercise, { stem: invalid })]), /不完整/)
  }
  const events = await run([callEvents(exercise, { stem, solution: '6' })])
  assert.deepEqual(events, [
    { type: 'text_delta', text: stem },
    { type: 'completed', content: stem, waiting: false, messages: [{ role: 'assistant', content: stem }] },
  ])
})

test('ordinary Agent drains an active real Gateway response beyond the response-header deadline', async () => {
  const parts = Array.from({ length: 10 }, (_, index) => `第${index + 1}步。`)
  const upstream = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-AI-Route-Revision': revision })
    const write = (delta: object, finishReason: string | null = null) => {
      response.write(`data: ${JSON.stringify({ model: 'synthetic-v1', choices: [{ delta, finish_reason: finishReason }] })}\n\n`)
    }
    write({ content: parts[0] })
    let next = 1
    const timer = setInterval(() => {
      if (next < parts.length) { write({ content: parts[next++] }); return }
      clearInterval(timer)
      write({}, 'stop')
      response.end('data: [DONE]\n\n')
    }, 120)
    response.on('close', () => clearInterval(timer))
  })
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve))
  try {
    const address = upstream.address()
    assert.ok(address && typeof address !== 'string')
    const port = new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${address.port}`, accessSecret: 'synthetic', timeoutMs: 750 })
    const events = await collect(new CoachAgentRunner(port).run({ ...input(async () => { assert.fail('plain teaching text does not need a tool') }), allowLongStreaming: true }))
    const deltas = events.flatMap(event => event.type === 'text_delta' ? [event.text] : [])
    assert.deepEqual(deltas, parts)
    assert.deepEqual(events.at(-1), { type: 'completed', messages: [{ role: 'assistant', content: parts.join('') }], waiting: false, content: parts.join('') })
  } finally {
    upstream.closeAllConnections()
    await new Promise<void>(resolve => upstream.close(() => resolve()))
  }
})

test('a stalled non-success Gateway body still has an HTTP deadline', { timeout: 5000 }, async () => {
  const upstream = createServer((_request, response) => {
    response.writeHead(503, { 'Content-Type': 'application/json' })
    response.write('{')
  })
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve))
  try {
    const address = upstream.address()
    assert.ok(address && typeof address !== 'string')
    const port = new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${address.port}`, accessSecret: 'synthetic', timeoutMs: 750 })
    const result = new CoachAgentRunner(port).run(input(async () => { assert.fail('Gateway error cannot execute a tool') }))
    const deadline = AbortSignal.timeout(2000)
    const stillPending = new Promise((_, reject) => deadline.addEventListener('abort', () => reject(new Error('error response lost its HTTP deadline')), { once: true }))
    await assert.rejects(Promise.race([collect(result), stillPending]), { name: 'AbortError' })
  } finally {
    upstream.closeAllConnections()
    await new Promise<void>(resolve => upstream.close(() => resolve()))
  }
})

test('Agent allows zero tools and returns only this turn transcript', async () => {
  const fake = scripted([[{ content: '你好。' }, { content: '', finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') })))
  assert.deepEqual(events.at(-1), { type: 'completed', messages: [{ role: 'assistant', content: '你好。' }], waiting: false, content: '你好。' })
  assert.equal(fake.requests[0].expectedRouteRevision, revision)
})

test('ordinary Agent continues once after a provider length finish and completes the same answer', async () => {
  const fake = scripted([
    [{ content: '先把两边同时加', finishReason: 'length' }],
    [{ content: '上 2。' }, { content: '', finishReason: 'stop' }],
  ])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('plain answer cannot execute a tool') }), allowLongStreaming: true }))
  assert.equal(fake.requests.length, 2)
  assert.equal(fake.requests[1].maxTokens, fake.requests[0].maxTokens)
  assert.equal(fake.requests[1].toolChoice, 'none')
  assert.deepEqual(fake.requests[1].messages.at(-2), { role: 'assistant', content: '先把两边同时加' })
  assert.equal(fake.requests[1].messages.at(-1)?.role, 'user')
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [
    { type: 'text_delta', text: '先把两边同时加' }, { type: 'text_delta', text: '上 2。' },
  ])
  const completed = events.filter(event => event.type === 'completed')
  assert.equal(completed.length, 1)
  assert.equal(completed[0].content, '先把两边同时加上 2。')
})

test('ordinary Agent keeps partial text and does not open a third generation after another length finish', async () => {
  const fake = scripted([
    [{ content: '前段' }, { content: '', finishReason: 'length' }],
    [{ content: '后段' }, { content: '', finishReason: 'length' }],
  ])
  const seen: CoachAgentEvent[] = []
  const collectFailed = async () => {
    for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('unexpected tool') }), allowLongStreaming: true })) seen.push(event)
  }
  await assert.rejects(collectFailed, /输出上限/)
  assert.equal(fake.requests.length, 2)
  assert.deepEqual(seen, [{ type: 'text_delta', text: '前段' }, { type: 'text_delta', text: '后段' }])
})

test('a model cannot execute a tool instead of finishing the plain-text continuation', async () => {
  const fake = scripted([
    [{ content: '这是前段。' }, { content: '', finishReason: 'length' }],
    callEvents(COACH_UI_TOOL.name, card),
  ])
  let executed = 0
  const run = new CoachAgentRunner(fake.port).run({ ...input(async () => { executed++; return { output: {} } }), allowLongStreaming: true })
  await assert.rejects(() => collect(run), /不完整/)
  assert.equal(executed, 0)
})

test('an empty continuation does not mark the known partial answer as complete', async () => {
  const fake = scripted([
    [{ content: '这只是前段。' }, { content: '', finishReason: 'length' }],
    [{ content: '  ' }, { content: '', finishReason: 'stop' }],
  ])
  const events: CoachAgentEvent[] = []
  const run = new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('unexpected tool') }), allowLongStreaming: true })
  await assert.rejects(async () => { for await (const event of run) events.push(event) }, /续写未返回内容/)
  assert.equal(events.some(event => event.type === 'completed'), false)
})

test('Agent recovery retains saved text in completion and subsequent UI offsets without emitting it twice', async () => {
  const fake = scripted([[{ content: '继续。' }, ...callEvents(COACH_UI_TOOL.name, card)]])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...input(async request => {
    assert.equal(request.afterTextOffset, '已保存。继续。'.length)
    return { output: {}, presentation: { ...presentation, afterTextOffset: request.afterTextOffset }, waiting: true }
  }), initialContent: '已保存。' }))
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: '继续。' }])
  assert.equal((events.at(-1) as any).content, '已保存。继续。')
})

test('Agent persists before publishing pure UI and ends waiting without invented text', async () => {
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)])
  let committed = false
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    assert.equal(request.callId, 'call-1'); assert.equal(request.call.function.arguments, JSON.stringify(card))
    assert.deepEqual(request.assistantMessage.tool_calls, [request.call]); assert.equal(request.transcript.length, 1)
    committed = true; return { output: { status: 'persisted', presentationId: presentation.id }, presentation, waiting: true }
  })))
  assert.equal(committed, true)
  assert.equal(events.filter(event => event.type === 'ui').length, 1)
  const done = events.at(-1)
  assert.equal(done?.type, 'completed')
  if (done?.type === 'completed') { assert.equal(done.content, ''); assert.equal(done.waiting, true); assert.equal(done.messages[1].tool_call_id, 'call-1') }
})

test('Agent returns search result to model and continues mixed text without early completion', async () => {
  const fake = scripted([[{ content: '我来查一下。' }, ...callEvents(COACH_SEARCH_TOOL.name, { query: '方程' })], [{ content: '资料说先移项。' }, { content: '', finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    assert.equal(request.afterTextOffset, '我来查一下。'.length)
    return { output: { excerpts: ['先移项。'] } }
  })))
  assert.equal(fake.requests.length, 2)
  assert.equal(fake.requests[1].messages.at(-1)?.role, 'tool')
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /先移项/)
  assert.equal(events.filter(event => event.type === 'completed').length, 1)
})

test('Agent rejects truncated calls before any execution', async () => {
  const fake = scripted([[{ content: '先看题。' }, ...callEvents(COACH_UI_TOOL.name, card).slice(0, -1), { content: '', finishReason: 'length' }]])
  let calls = 0
  await assert.rejects(() => collect(new CoachAgentRunner(fake.port).run({ ...input(async () => { calls++; return { output: {} } }), allowLongStreaming: true })), /不完整/)
  assert.equal(calls, 0)
  assert.equal(fake.requests.length, 1)
})

test('Agent invalid/unknown tools return correction data without executing', async () => {
  for (const [name, value] of [['missing', {}], [COACH_UI_TOOL.name, { ...card, arbitraryHtml: '<script>' }]] as const) {
    const fake = scripted([callEvents(name, value), [{ content: '请补充问题。' }, { content: '', finishReason: 'stop' }]])
    await collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') })))
    assert.match(String(fake.requests[1].messages.at(-1)?.content), /unknown_tool|invalid_arguments/)
  }
})

test('invalid geometry returns feedback without saving, then accepts a corrected diagram', async () => {
  const diagram = (source: string) => ({ layout: 'stack', blocks: [{ id: 'triangle', type: 'math', title: '直角三角形', format: 'geometry', source }] })
  const points = 'A=point(0,4)\nB=point(6,0)\nC=point(0,0)\nAC=line(A,C)\nBC=line(B,C)\nAB=line(A,B)'
  const invalid = diagram(`${points}\nmark(right,C,A,B)`)
  const corrected = diagram(`${points}\nmark(right,A,C,B)`)
  const fake = scripted([callEvents(COACH_UI_TOOL.name, invalid, 'bad'), callEvents(COACH_UI_TOOL.name, corrected, 'good'), [{ content: '这是直角三角形。', finishReason: 'stop' }]])
  const executed: string[] = []
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    executed.push(request.callId)
    return { output: { saved: true }, presentation: { ...corrected, id: 'p', version: 2, afterTextOffset: 0, status: 'active', submissions: [] } as any }
  })))
  assert.deepEqual(executed, ['good'])
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /invalid_diagram/)
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /中间点 A 为角的顶点/)
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /mark\(right,A,C,B\)/)
  assert.equal(events.filter(event => event.type === 'ui').length, 1)
  assert.equal((events.at(-1) as any).type, 'completed')
})

test('Agent rejects chart payloads which would silently omit invalid shapes', () => {
  const chart = (source: unknown) => ({ layout: 'stack', blocks: [{ id: 'chart', type: 'math', title: '坐标图', format: 'math-diagram', source: JSON.stringify(source) }] })
  assert.equal(COACH_UI_TOOL.validate!(chart({ xRange: [0, 5], yRange: [0, 5], lines: [{ from: [0, 0], to: [2, 2] }] })), null)
  assert.equal((COACH_UI_TOOL.validate!(chart({ xRange: [0, 5], yRange: [0, 5], lines: [{ from: [0, 0], to: [2, 2] }, { from: [0, 0], to: [9, 9] }] })) as any).error, 'invalid_diagram')
  assert.equal((COACH_UI_TOOL.validate!(chart({ points: [{ x: 1, y: 2 }], unexpected: true })) as any).error, 'invalid_diagram')
})

test('Agent tells the model that geometry source is a DSL rather than JSON', () => {
  const value = { layout: 'stack', blocks: [{ id: 'g', type: 'math', title: '三角形', format: 'geometry', source: '{"points":{"A":[0,0]}}' }] }
  assert.match(String((COACH_UI_TOOL.validate!(value) as any).message), /逐行几何语句，不能是 JSON/)
  assert.match(COACH_UI_TOOL.description, /A=point\(0,3\)/)
})

test('Agent points out repeated geometry variable names', () => {
  const source = 'A=point(0,0)\nT=text(0,1,"4")\nT=text(1,0,"6")'
  const value = { layout: 'stack', blocks: [{ id: 'g', type: 'math', title: '图', format: 'geometry', source }] }
  assert.match(String((COACH_UI_TOOL.validate!(value) as any).message), /名称 T 已定义/)
})

test('whole-page grouped calculations are not committed and the model can resubmit separate candidates', async () => {
  const tool = PHOTO_PAGE_AGENT_TOOLS[0]
  const candidate = { questionKey: 'q1', questionNo: '1', card: { title: '计算（每小题10分）\n(1) 1+2\n(2) 3-4', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, assessment: { verdict: 'pending', correctAnswer: '', analysis: '' }, answerStatus: 'blank', complete: true, missing: [] }
  const grouped = { questions: [candidate] }
  const separate = { questions: [1, 2].map(n => ({ ...candidate, questionKey: `q${n}`, questionNo: `${n}`, card: { ...candidate.card, title: `(${n}) ${n}+1` } })) }
  const fake = scripted([callEvents(tool.name, grouped, 'grouped'), callEvents(tool.name, separate, 'separate'), [{ content: '请核对。', finishReason: 'stop' }]])
  const executed: string[] = []
  await collect(new CoachAgentRunner(fake.port).run({ ...input(async request => { executed.push(request.callId); return { output: { saved: true } } }), tools: PHOTO_PAGE_AGENT_TOOLS }))
  assert.deepEqual(executed, ['separate'])
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /combined_questions/)
})

test('Agent cancellation after asynchronous tool cannot publish late UI', async () => {
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)]), controller = new AbortController(), events: CoachAgentEvent[] = []
  await assert.rejects(async () => {
    for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { controller.abort(); return { output: {}, presentation, waiting: true } }), signal: controller.signal })) events.push(event)
  })
  assert.equal(events.some(event => event.type === 'ui' || event.type === 'completed'), false)
})

test('Agent 持续输出超过执行预算时仍能完成', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const releases: Array<() => void> = [], notices: Array<() => void> = []
  const gates = Array.from({ length: 3 }, () => new Promise<void>(resolve => { releases.push(resolve) }))
  const entered = Array.from({ length: 3 }, () => new Promise<void>(resolve => { notices.push(resolve) }))
  const port: any = { stream: async function* () {
    yield { content: '先解释。', model: 'synthetic-v1' }
    for (let i = 0; i < gates.length; i++) {
      notices[i](); await gates[i]
      yield { content: `继续${i}。` }
    }
    yield { content: '', finishReason: 'stop' }
  } }
  const running = collect(new CoachAgentRunner(port).run({ ...input(async () => { throw new Error('unexpected tool') }), allowLongStreaming: true }))
  const observed = running.then(value => ({ value }), error => ({ error }))
  for (let i = 0; i < gates.length; i++) {
    await entered[i]
    t.mock.timers.tick(31_000)
    releases[i]()
  }
  const result = await observed
  assert.equal('error' in result, false, '多次有效输出时不能被总时长截断')
  assert.equal((result as any).value.at(-1).content, '先解释。继续0。继续1。继续2。')
})

test('Agent total deadline rejects a blocked tool and never publishes its late UI', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)])
  let ready!: () => void, release!: () => void
  const entered = new Promise<void>(r => { ready = r }), gate = new Promise<void>(r => { release = r })
  const seen: CoachAgentEvent[] = []
  const running = (async () => { for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { ready(); await gate; return { output: {}, presentation, waiting: true } }), allowLongStreaming: true })) seen.push(event) })()
  const rejected = assert.rejects(running, (error: any) => error.code === 'budget_exceeded')
  await entered
  t.mock.timers.tick(COACH_AGENT_LIMITS.milliseconds)
  await rejected
  release(); await Promise.resolve()
  assert.equal(seen.some(event => event.type === 'ui' || event.type === 'completed'), false)
})

test('Agent executes multiple calls sequentially and preserves their result identities', async () => {
  const fake = scripted([[{ content: '', toolCallDeltas: [0, 1].map(index => ({ index, id: `call-${index}`, function: { name: COACH_SEARCH_TOOL.name, arguments: JSON.stringify({ query: `查询${index}` }) } })) }, { content: '', finishReason: 'tool_calls' }], [{ content: '找到资料。', finishReason: 'stop' }]])
  const order: string[] = []; let active = false
  await collect(new CoachAgentRunner(fake.port).run(input(async request => { assert.equal(active, false); active = true; await Promise.resolve(); order.push(request.callId); active = false; return { output: {} } })))
  assert.deepEqual(order, ['call-0', 'call-1'])
  assert.deepEqual(fake.requests[1].messages.filter(message => message.role === 'tool').map(message => message.tool_call_id), order)
})

test('Agent collector rejects duplicate IDs and oversized fragmented parameters', () => {
  const duplicate = new CoachToolCallCollector()
  duplicate.add([0, 1].map(index => ({ index, id: 'same', function: { name: 'search', arguments: '{}' } })))
  assert.throws(() => duplicate.finish('tool_calls'))
  assert.throws(() => new CoachToolCallCollector().add([{ index: 0, function: { arguments: 'x'.repeat(32_001) } }]))
  assert.equal(coachToolFingerprint('tool', { a: 1, b: 2 }), coachToolFingerprint('tool', { b: 2, a: 1 }))
})

test('Agent refuses a changed actual model before calling tools or emitting text', async () => {
  const fake = scripted([[{ content: 'unexpected', model: 'changed-model', finishReason: 'stop' }]])
  const seen: CoachAgentEvent[] = []
  await assert.rejects(async () => { for await (const event of new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') }))) seen.push(event) })
  assert.deepEqual(seen, [])
})

test('Agent ends a repeated correction loop within the round budget', async () => {
  const fake = scripted(Array.from({ length: 4 }, (_, index) => callEvents('unknown_tool', {}, `unknown-${index}`)))
  await assert.rejects(() => collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') }))), (error: any) => error.code === 'budget_exceeded')
  assert.equal(fake.requests.length, 4)
})

test('Agent capabilities fail closed on protocol, model configuration, alias or vision mismatch', () => {
  const model: any = { provider: 'openai', modelCode: 'synthetic', encryptedApiKey: 'synthetic-encrypted' }
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic-v1', evidence: syntheticAgentEvidence('synthetic', 'synthetic-v1') }
  assert.ok(readVerifiedCoachAgentCapability(model, 'coach'))
  assert.equal(readVerifiedCoachAgentCapability(model, 'coach', true), null)
  assert.equal(readVerifiedCoachAgentCapability(model, 'other'), null)
  assert.equal(readVerifiedCoachAgentCapability({ ...model, modelCode: 'changed' }, 'coach'), null)
})

test('同一错题已绑定 Agent 仅在引导和讲解使用较长等待策略', async () => {
  const modes = ['guide', 'explain', 'practice', 'review']
  const fake = scripted(modes.map(() => [{ content: '合成讲解', finishReason: 'stop' }]))
  const model: any = { id: 7, isActive: 1, provider: 'openai', modelCode: 'synthetic', capability: 'chat' }
  model.agentCapability = {
    protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic-v1',
    evidence: syntheticAgentEvidence('synthetic', 'synthetic-v1'),
  }
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [model] } } as any,
    {} as any, fake.port, new ChatGatewayRouting(true, { 'openai:synthetic': 'coach' }),
  )
  for (const mode of modes) {
    const prepared = await service.prepareConversationAgent({ mode, messages: [{ role: 'user', content: '解释这道合成题。' }] })
    assert.ok(prepared, '必须命中已验证绑定')
    const events = await collect(service.runConversationAgent(prepared, {
      runId: `run-${mode}`, execute: async () => { throw new Error('unexpected tool') },
    }))
    assert.equal(events.at(-1)?.type, 'completed')
  }
  assert.deepEqual(fake.requests.map(request => request.streamTiming), ['wrong-question-guidance', 'wrong-question-guidance', undefined, undefined])
  assert.ok(fake.requests.every(request => request.expectedRouteRevision === revision))
})

test('HTTP Agent transport preserves fragments, terminal reason and route lock', async () => {
  const request: ChatCompletionRequest = { modelAlias: 'coach', expectedRouteRevision: revision, messages: [{ role: 'user', content: 'synthetic' }], maxTokens: 100, temperature: 0, tools: [{ type: 'function', function: { name: 'echo', description: 'echo', parameters: {} } }] }
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'synthetic' }, async (_url, options) => {
    assert.equal((options?.headers as Record<string, string>)['X-AI-Expected-Route-Revision'], revision)
    assert.equal(JSON.parse(String(options?.body)).tools[0].function.name, 'echo')
    const lines = [{ model: 'test-v1', choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'echo', arguments: '{' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '}' } }] }, finish_reason: 'tool_calls' }] }]
    return new Response(lines.map(line => `data: ${JSON.stringify(line)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'x-ai-route-revision': revision } })
  })
  const events: ChatCompletionStreamEvent[] = []; for await (const event of adapter.stream(request)) events.push(event)
  assert.equal(events[0].routeRevision, revision)
  assert.equal(events.at(-1)?.finishReason, 'tool_calls')
  assert.equal(events[1].toolCallDeltas?.[0].function?.arguments, '{')
})

test('HTTP transport accepts pure tool completion and rejects stale gateway route', async () => {
  const request: ChatCompletionRequest = { modelAlias: 'coach', expectedRouteRevision: revision, messages: [], maxTokens: 100, temperature: 0 }
  const response = () => new Response(JSON.stringify({ model: 'test', choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'echo', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }), { headers: { 'x-ai-route-revision': revision } })
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'synthetic' }, async () => response())
  const result = await adapter.complete(request); assert.equal(result.content, ''); assert.equal(result.toolCalls?.[0].id, 'c1')
  await assert.rejects(() => adapter.complete({ ...request, expectedRouteRevision: 'b'.repeat(64) }), (error: any) => error.code === 'route_revision_mismatch')
})

test('Capability probe verifies text or image together with streaming tool roundtrip', async () => {
  for (const vision of [false, true]) {
    let round = 0
    const port: ChatCompletionPort = {
      async *stream(request) {
        assert.equal(Array.isArray(request.messages[0].content), vision)
        if (vision) {
          const parts = request.messages[0].content as any[]
          assert.match(parts[1].image_url.url, /^data:image\/png;base64,/)
          assert.ok(request.tools?.length)
        }
        yield { content: '', routeRevision: revision, model: 'synthetic-v1' }
        if (round++ === 0) {
          const nonce = ((request.tools![0].function.parameters as any).properties.value.enum)[0]
          for (const event of callEvents('agent_probe_echo', { value: nonce, ...(vision ? { color: 'RED' } : {}) })) yield event
        } else {
          assert.equal(request.expectedRouteRevision, revision)
          const proof = JSON.parse(String(request.messages.at(-1)?.content)).proof
          yield { content: proof, finishReason: 'stop', model: 'synthetic-v1' }
        }
      },
      async complete() { throw new Error('probe must verify the combined streaming protocol') },
    }
    const result = await probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), vision, { configuredModel: 'synthetic', environment: 'configured-gateway' })
    assert.equal(result.tools, true); assert.equal(result.vision, vision); assert.equal(round, 2)
  }
})

test('Capability probe rejects a provider supporting vision and tools only separately', async () => {
  const port: ChatCompletionPort = {
    async *stream(request) {
      if (request.tools?.length && request.messages.some(message => Array.isArray(message.content))) throw new Error('combined_image_tools_unsupported')
      yield { content: '', routeRevision: revision, model: 'synthetic-v1' }
      if (request.toolChoice === 'required') {
        const nonce = ((request.tools![0].function.parameters as any).properties.value.enum)[0]
        for (const event of callEvents('agent_probe_echo', { value: nonce })) yield event
      } else yield { content: JSON.parse(String(request.messages.at(-1)?.content)).proof, finishReason: 'stop' }
    },
    async complete() { return { content: 'RED', model: 'synthetic-v1', finishReason: 'stop' } },
  }
  const standaloneImage = await port.complete({ modelAlias: 'coach', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,synthetic' } }] }], maxTokens: 64, temperature: 0 })
  assert.equal(standaloneImage.content, 'RED')
  assert.equal((await probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), false, { configuredModel: 'synthetic', environment: 'configured-gateway' })).tools, true)
  await assert.rejects(() => probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), true, { configuredModel: 'synthetic', environment: 'configured-gateway' }), /combined_image_tools_unsupported/)
})

test('Agent capability revocation is restricted to the active super administrator', () => {
  const handler = AiModelsController.prototype.revokeAgentCapability
  assert.equal(Reflect.getMetadata(ACTIVE_ROLE_KEY, handler), 'admin_super')
  assert.deepEqual(Reflect.getMetadata(PERMISSION_KEY, handler), ['ai_model:edit'])
  const guard = new ActiveRoleGuard(new Reflector())
  const context = (activeRole?: string) => ({ getHandler: () => handler, getClass: () => AiModelsController,
    switchToHttp: () => ({ getRequest: () => ({ user: { activeRole, roles: ['admin_super'] } }) }) }) as any
  assert.equal(guard.canActivate(context('admin_super')), true)
  for (const role of ['student', 'teacher', 'admin', undefined]) assert.throws(() => guard.canActivate(context(role)))
})

test('Agent capability revocation clears only model evidence and audits in the same transaction', async () => {
  const writes: any[] = [], audits: any[] = []
  const tx: any = {
    aiModel: { updateMany: async (input: any) => { writes.push(input); return { count: 1 } } },
    auditLog: { create: async (input: any) => { audits.push(input); return input } },
  }
  const prisma: any = { $transaction: async (work: (store: any) => Promise<unknown>) => work(tx) }
  const result = await new AiModelsService(prisma, {} as any).revokeAgentCapability(7, 9, '127.0.0.1')
  assert.equal(result.success, true); assert.equal(result.capability, null)
  assert.deepEqual(writes, [{ where: { id: 7 }, data: { agentCapability: Prisma.JsonNull } }])
  assert.equal(audits.length, 1); assert.equal(audits[0].data.action, 'revoke_agent')
  assert.equal(audits[0].data.userId, 9); assert.equal(audits[0].data.targetId, 7)
  tx.aiModel.updateMany = async () => ({ count: 0 })
  await assert.rejects(() => new AiModelsService(prisma, {} as any).revokeAgentCapability(8, 9, '127.0.0.1'), /AI模型不存在/)
  assert.equal(audits.length, 1)
})


test('A0 actual Adapter/Gateway HTTP contracts with independent synthetic primary and backup', { timeout: 60_000 }, async t => {
  // Node suppresses a nested --test run when it inherits its parent's test context.
  const { NODE_TEST_CONTEXT: _parentTestContext, ...env } = process.env
  const result = await promisify(execFile)(process.execPath, ['--test', '--test-reporter=tap', resolve(__dirname, 'fixtures/coach-agent-roundtrip.cjs')], { timeout: 55_000, env })
  assert.match(result.stdout, /^# tests 8$/m)
  assert.match(result.stdout, /^# pass 8$/m)
  assert.match(result.stdout, /^# fail 0$/m)
  assert.match(result.stdout, /^# skipped 0$/m)
  t.diagnostic(result.stdout)
})


test('A0 provenance and independent backup proof gate admission and recovery snapshots', () => {
  const primary: any = { id: 1, provider: 'synthetic', modelCode: 'primary', fallbackModelId: 2 }
  const backup: any = { id: 2, provider: 'synthetic', modelCode: 'backup' }
  const prove = (model: any) => ({ protocolVersion: 1, alias: model.modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: true, actualModel: model.modelCode, evidence: syntheticAgentEvidence(model.modelCode) })
  primary.agentCapability = prove(primary); backup.agentCapability = prove(backup)
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup'), null)
  primary.agentCapability.backup = { modelId: 2, alias: 'backup', configFingerprint: backup.agentCapability.configFingerprint, evidenceId: backup.agentCapability.evidence.id }
  const binding = readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup')!
  assert.ok(binding); assert.ok(sameCoachAgentBinding(JSON.parse(JSON.stringify(binding)), binding))
  assert.equal(sameCoachAgentBinding(undefined, binding), false)
  for (const patch of [{ evidence: undefined }, { evidence: { ...primary.agentCapability.evidence, version: 1 } },
    { evidence: { ...primary.agentCapability.evidence, probeVersion: 'old' } }, { evidence: { ...primary.agentCapability.evidence, sampleVersion: 'old' } },
    { evidence: { ...primary.agentCapability.evidence, configuredModel: 'different' } }, { evidence: { ...primary.agentCapability.evidence, environment: 'local-synthetic-http-only' } },
    { evidence: { ...primary.agentCapability.evidence, modelVersion: { source: 'configuration', assurance: 'immutable', value: 'primary' } } }]) {
    assert.equal(readVerifiedCoachAgentBinding({ ...primary, agentCapability: { ...primary.agentCapability, ...patch } }, 'primary', backup, 'backup'), null)
  }
  for (const changed of [{ ...backup, modelCode: 'new' }, { ...backup, isActive: 0 }, { ...backup, agentCapability: null }, { ...backup, agentCapability: prove(backup) }]) {
    assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', changed, 'backup'), null)
  }
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'primary'), null)
  assert.equal(readVerifiedCoachAgentBinding({ ...primary, fallbackModelId: 3 }, 'primary', backup, 'backup'), null)
  primary.agentCapability = { ...primary.agentCapability, evidence: syntheticAgentEvidence('primary') }
  assert.equal(sameCoachAgentBinding(binding, readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup')!), false)
})


test('A0 pair shares one probe deadline and does not start another upstream after budget expiry', async () => {
  const port: ChatCompletionPort = { complete: async () => { throw new Error('unexpected upstream') }, async *stream() { throw new Error('unexpected upstream') } }
  await assert.rejects(probeCoachAgentCapability(port, 'backup', 'c'.repeat(64), false,
    { configuredModel: 'synthetic', environment: 'configured-gateway' }, Date.now() - 1), /probe_deadline_exceeded/)
})


test('Agent admission rejects a non-chat primary or backup even with a fresh matching proof', () => {
  const primary: any = { id: 1, capability: 'chat', provider: 'synthetic', modelCode: 'primary', fallbackModelId: 2 }
  const backup: any = { id: 2, capability: 'chat', provider: 'synthetic', modelCode: 'backup' }
  const proof = (model: any) => ({ protocolVersion: 1, alias: model.modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: model.modelCode, evidence: syntheticAgentEvidence(model.modelCode) })
  primary.agentCapability = proof(primary); backup.agentCapability = proof(backup)
  primary.agentCapability.backup = { modelId: 2, alias: 'backup', configFingerprint: backup.agentCapability.configFingerprint, evidenceId: backup.agentCapability.evidence.id }
  assert.ok(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup'))
  for (const model of [primary, backup]) {
    const changed = { ...model, capability: 'transcription' }
    assert.notEqual(modelAgentFingerprint(model), modelAgentFingerprint(changed))
    changed.agentCapability = proof(changed)
    assert.equal(readVerifiedCoachAgentCapability(changed, changed.modelCode), null)
  }
  assert.equal(readVerifiedCoachAgentBinding({ ...primary, capability: 'transcription' }, 'primary', backup, 'backup'), null)
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', { ...backup, capability: 'transcription' }, 'backup'), null)
})
