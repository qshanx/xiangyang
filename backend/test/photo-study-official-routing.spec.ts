import { test } from 'node:test'
import { photoOfficialRoute } from '../src/ai-models/adapters/photo-official-chat-completion.adapter'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import sharp = require('sharp')
import * as assert from 'node:assert/strict'
import { encrypt } from '../src/common/crypto.util'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'

process.env.ENCRYPTION_KEY ||= 'photo-routing-synthetic-test-encryption-key'
const endpoint = 'https://api.deepseek.com/v1/chat/completions'
const card = { title: '解方程：2x+3=11', type: 'short_answer', subject: '数学', knowledgePoints: [], difficulty: 1,
  userAnswer: 'x=7', correctAnswer: 'x=4', analysis: '两边减3，再除以2。', errorReason: '合成测试', remediation: '合成测试',
  stepHints: [], pitfalls: [], options: [], variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
function fixture(apiEndpoint = endpoint, provider = 'deepseek') {
  let gatewayCalls = 0, directCalls = 0, failDirect = false
  const destinations: string[] = []
  const model = { id: 17, provider, modelCode: 'deepseek-flash', apiEndpoint, encryptedApiKey: encrypt('synthetic-photo-credential'), isActive: 1, allowStudentSelect: 1, connectionStatus: 1 }
  const adapter = {
    supportsStreaming: () => true,
    buildChatRequest: (_key: string, body: any) => ({ url: endpoint, method: 'POST', headers: {}, body }),
    buildStreamRequest: (_key: string, body: any) => ({ url: endpoint, method: 'POST', headers: {}, body: { ...body, stream: true } }),
    parseChatResponse: (value: any) => value.content,
    parseStreamLine: (line: string) => line === 'done' ? { done: true } : line ? { content: line } : null,
  }
  const routing = new ChatGatewayRouting(true, { [`${provider}:deepseek-flash`]: 'coach', 'openai:chat-only': 'coach' })
  const routedOnly = { ...model, id: 99, provider: 'openai', modelCode: 'chat-only', apiEndpoint: 'https://unapproved.invalid/chat/completions' }
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async ({ where }: any) => {
    if (where.provider === 'zhipu') assert.equal(where.connectionStatus, 1, 'official photo selection cannot borrow a coach gateway connection status')
    return [routedOnly, model].filter(item => (!where.provider || item.provider === where.provider) && (!where.modelCode || item.modelCode === where.modelCode))
  } } } as any,
    { get: () => adapter } as any,
    { complete: async () => { gatewayCalls++; return { content: JSON.stringify({ reply: '普通教练仍通过网关', nextStep: 'guide' }) } },
      stream: async function* () { gatewayCalls++; yield { content: '普通流式教练仍通过网关' } } } as any,
    routing, async (url, options) => {
      directCalls++; destinations.push(url)
      if (failDirect) return new Response('', { status: 503 })
      const body = JSON.parse(String(options?.body || '{}'))
      if (body.stream) return new Response('合成官方流式回复\ndone\n')
      const content = body.messages.some((m: any) => Array.isArray(m.content))
        ? card : { solvable: true, correctAnswer: 'x=4', analysis: '等式两边减3，再除以2。' }
      return new Response(JSON.stringify({ content: JSON.stringify(content) }))
    })
  return { service, stats: () => ({ gatewayCalls, directCalls, destinations }), fail: () => { failDirect = true }, model }
}

test('photo source recognition keeps the official transport while the coach gateway is enabled', async () => {
  const f = fixture()
  const source = await f.service.recognizePhotoStudyQuestionSource({ mimeType: 'image/png', data: Buffer.from('synthetic-image') })
  assert.equal(source.displayCard.title, card.title)
  assert.equal(source.requiresReference, true)
  assert.deepEqual(f.stats(), { gatewayCalls: 0, directCalls: 1, destinations: [endpoint] })
  const reply = await f.service.discussLearning({ mode: 'guide', messages: [{ role: 'user', content: 'synthetic' }] })
  assert.equal(reply.reply, '普通教练仍通过网关')
  assert.equal(f.stats().gatewayCalls, 1)
  assert.equal(f.stats().directCalls, 1)
})

test('photo reference and photo-only streaming keep the checked official model snapshot', async () => {
  const f = fixture()
  const reviewed = await f.service.reviewUploadedQuestion(card as any, true)
  assert.equal(reviewed.correctAnswer, 'x=4')
  const edited = await f.service.reviewPhotoStudyQuestion(card as any)
  assert.equal(edited.correctAnswer, 'x=4', 'manual source edits also select the official model, not the first coach gateway candidate')
  const chunks: string[] = []
  for await (const part of f.service.discussLearningStream({ mode: 'guide', messages: [{ role: 'user', content: 'synthetic' }] }, undefined, true)) chunks.push(part)
  assert.equal(chunks.join(''), '合成官方流式回复')
  assert.equal(f.stats().gatewayCalls, 0)
  assert.ok(f.stats().destinations.every(url => url === endpoint))
  assert.equal(await f.service.prepareConversationAgent({ messages: [] }, true), null, 'photo-specific stages retain their existing transport and workflow')
})

for (const [destination, provider] of [['https://unapproved.invalid/chat/completions', 'deepseek'], [endpoint, 'openai']]) {
  test(`photo routing rejects an unapproved model before any dispatch: ${provider}`, async () => {
    const f = fixture(destination, provider)
    await assert.rejects(f.service.recognizePhotoStudyQuestionSource({ mimeType: 'image/png', data: Buffer.from('synthetic-image') }), /官方接口|未配置可用的拍题 DeepSeek/)
    assert.equal(f.stats().gatewayCalls, 0)
    assert.equal(f.stats().directCalls, 0)
  })
}

test('an official photo failure does not fall back to the coach gateway', async () => {
  const f = fixture(); f.fail()
  await assert.rejects(f.service.recognizePhotoStudyQuestionSource({ mimeType: 'image/png', data: Buffer.from('synthetic-image') }))
  assert.equal(f.stats().directCalls, 1)
  assert.equal(f.stats().gatewayCalls, 0)
})


function verifyPhotoModel(model: any) {
  const route = photoOfficialRoute(model)
  model.photoAgentCapability = { protocolVersion: 1, ...{ alias: route.modelAlias, routeRevision: route.routeRevision }, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: true, actualModel: model.modelCode,
    evidence: { ...syntheticAgentEvidence(model.modelCode), environment: 'configured-photo-official' } }
  return route
}

test('verified single-question intake uses the existing official Agent without a legacy JSON dispatch or premature answer', async () => {
  const f = fixture(), route = verifyPhotoModel(f.model)
  let agentCalls = 0, checks = 0
  f.service.preparePhotoPageAgent = async () => ({ ...route, actualModel: 'deepseek-flash', binding: { modelId: f.model.id },
    assertActive: async (signal: AbortSignal) => { signal.throwIfAborted(); checks++ },
    port: { stream: async function* (input: any) {
      agentCalls++
      assert.equal(input.modelAlias, route.modelAlias); assert.equal(input.expectedRouteRevision, route.routeRevision)
      assert.equal(input.toolChoice, 'auto')
      assert.ok(input.tools.some((tool: any) => tool.function.name === 'propose_question_source'))
      yield { model: 'deepseek-flash', content: '', finishReason: 'tool_calls', toolCallDeltas: [{ index: 0, id: 'source-repair', type: 'function', function: {
        name: 'propose_question_source', arguments: JSON.stringify({ card: { title: card.title, type: card.type, subject: card.subject, options: card.options, userAnswer: card.userAnswer }, complete: true, missing: [], answerStatus: 'readable' }),
      } }] }
    } } } as any)
  const data = await sharp({ create: { width: 600, height: 100, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const source = await f.service.recognizePhotoStudyQuestionSource({ mimeType: 'image/png', data }, new AbortController().signal)
  assert.equal(source.displayCard.title, card.title); assert.equal(source.rawCard.userAnswer, card.userAnswer)
  assert.equal(source.rawCard.correctAnswer, ''); assert.equal(source.rawCard.analysis, ''); assert.equal(source.requiresReference, true)
  assert.equal(source.rawCard.recognitionEvidence?.complete, true)
  assert.equal(f.stats().directCalls, 0); assert.equal(f.stats().gatewayCalls, 0); assert.equal(agentCalls, 1)
  assert.ok(checks > 0, 'the selected model binding is checked before returning a result')
})

test('a verified Agent transport failure never falls back to legacy JSON or another model', async () => {
  const f = fixture(), route = verifyPhotoModel(f.model)
  let calls = 0
  f.service.preparePhotoPageAgent = async () => ({ ...route, actualModel: 'deepseek-flash', binding: { modelId: f.model.id }, assertActive: async () => {},
    port: { stream: async function* () { calls++; throw new Error('synthetic upstream rejected'); } } } as any)
  const data = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#ffffff' } }).png().toBuffer()
  await assert.rejects(f.service.recognizePhotoStudyQuestionSource({ mimeType: 'image/png', data }), /synthetic upstream rejected/)
  assert.equal(calls, 1); assert.equal(f.stats().directCalls, 0); assert.equal(f.stats().gatewayCalls, 0)
})
