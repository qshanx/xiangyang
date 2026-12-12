import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { InMemoryChatCompletionAdapter } from '../src/learning-core/adapters/in-memory/in-memory-chat-completion.adapter'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { COACH_COMPONENT_VERSION as version } from '../src/learning-core/public/v1/coach-agent-ui'
import { componentRules } from '../src/rag/coach-component.prompt'
import { LlmService } from '../src/rag/llm.service'
import { presentationPlan } from '../src/rag/teaching-presentation.prompt'
import { StudentController } from '../src/student/student.controller'
import { StudentReportTool } from '../src/student/student-report-tool'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'

const revision = 'c'.repeat(64)
const agentRoute = 'agent:coach:fixture:' + revision

async function usingFlags(learning: boolean, wrong: boolean, check: () => Promise<void>) {
  const env = {
    STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true',
    WRONG_COACH_PRESENTATION_V1_ENABLED: 'true',
    STUDENT_COACH_COMPONENTS_V1_ENABLED: String(learning),
    WRONG_COACH_COMPONENTS_V1_ENABLED: String(wrong),
    COACH_COMPONENTS_V1_VERIFIED_ROUTES: 'gateway:coach,' + agentRoute,
  }
  const previous = Object.keys(env).map(key => [key, process.env[key]] as const)
  try {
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

function wrongService() {
  const model: any = { id: 5, isActive: 1, provider: 'openai', modelCode: 'fixture' }
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: model.modelCode,
    evidence: syntheticAgentEvidence(model.modelCode) }
  const port = new InMemoryChatCompletionAdapter({ coach: { content: '先看两条边。', model: 'fixture', routeRevision: revision, finishReason: 'stop' } })
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async () => [model] } } as any, {} as any,
    port, new ChatGatewayRouting(true, { 'openai:fixture': 'coach' }))
  return { service, port }
}

test('V1 only opts in for a supported request header, never from student input', () => {
  const controller = Object.create(StudentController.prototype)
  for (const header of [undefined, 'unknown', version]) {
    const request = { user: { id: 1 }, headers: { 'x-coach-components': header } }
    const command = controller.buildLearningCommand(1, { content: version, componentVersion: version }, request)
    assert.equal(command.componentVersion, header === version ? version : undefined)
  }
})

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
    port.requests.forEach((call, i) => verify(call.messages, learning && i < 2))
    const coach = wrongService()
    for (const mode of ['guide', 'explain', 'practice', 'review']) {
      await consume(coach.service.discussLearningStream({ mode, targetKind: 'wrong-question', componentVersion: version,
        messages: [{ role: 'user', content: mode === 'practice' ? '只给提示' : '请帮我比较面积和周长。' }] }))
      const enabled = wrong && mode !== 'practice'
      verify(coach.port.requests.at(-1)!.messages, enabled, enabled && mode !== 'guide')
    }
    assert.equal(coach.port.requests.length, 4)
    const hint = String(coach.port.requests[2].messages[0].content)
    assert.match(hint, /不公布选项字母、最终表达式/)
    assert.match(hint, /不调用工具或绘图/)
  }))
}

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
  const plan = presentationPlan('learning-agent', false, version)
  assert.ok(componentRules(plan, [agentRoute]))
  assert.equal(componentRules(plan, [agentRoute, 'agent:other:unverified:' + revision]), '')
  assert.equal(componentRules(plan, [agentRoute.replace(revision, 'd'.repeat(64))]), '')
  assert.equal(componentRules(plan, []), '')
  process.env.STUDENT_COACH_PRESENTATION_V1_ENABLED = 'false'
  assert.equal(presentationPlan('learning-agent', false, version), undefined)
}))


test('a seven-column measurement request can receive two distinct router outcomes before any presentation logic', async () => {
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
    assert.deepEqual(await tool.route(10, 7, 5), action === 'chat' ? null : { content: '当前对话还没有学习记录，先完成学习后再整理报告。' })
  }
  assert.equal(calls, 2)
})
