import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { encrypt } from '../src/common/crypto.util'

process.env.ENCRYPTION_KEY ||= 'wrong-question-test-encryption-key-32-characters'
const messages: any[] = [{ role: 'user', content: [{ type: 'text', text: '生成学习地图' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } }] }]
const frame = 'data: ' + JSON.stringify({ choices: [{ delta: { content: '先观察题目条件。' } }] }) + '\n\ndata: [DONE]\n\n'
function fixture(provider: string, modelCode: string, connectionStatus = 1, routing = ChatGatewayRouting.disabled()) {
  const model = { id: 1, provider, modelCode, isActive: 1, allowStudentSelect: 1, connectionStatus, encryptedApiKey: encrypt('private-valid-test-key') }
  const bodies: any[] = [], gatewayCalls: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService({ aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => (model as any)[key] === value) ? [model] : [] } } as any,
    { get: (name: string) => name === 'deepseek' ? new DeepSeekAdapter() : new GenericOpenAiCompatibleAdapter('zhipu', 'GLM', 'https://example.test') } as any,
    { stream: async function* (request: any) { gatewayCalls.push(request); yield { content: '先观察题目条件。' } } } as any, routing,
    async (_url, options) => { bodies.push(JSON.parse(options!.body as string)); return new Response(frame) })
  return { service, bodies, gatewayCalls }
}
async function discuss(service: StudentWrongQuestionAiAnalysisService, input = messages) {
  let content = ''
  for await (const chunk of service.discussLearningStream({ mode: 'guide', messages: input })) content += chunk
  return content
}
for (const [provider, modelCode, status] of [['deepseek', 'deepseek-flash', 0], ['zhipu', 'glm-5.3-flash', 1]] as const) {
  test(`${provider} alone supports image coaching and retains image payload`, async () => {
    const { service, bodies } = fixture(provider, modelCode, status)
    assert.equal(await discuss(service), '先观察题目条件。')
    assert.equal(bodies.length, 1)
    assert.equal(bodies[0].model, modelCode)
    assert.deepEqual(bodies[0].messages.at(-1), messages[0])
    assert.equal((await (service as any).uploadedCoachRecognitionModel()).modelCode, modelCode)
  })
  test(`${provider} image coaching uses its configured gateway alias only`, async () => {
    const { service, bodies, gatewayCalls } = fixture(provider, modelCode, status, new ChatGatewayRouting(true, { [`${provider}:${modelCode}`]: 'vision-coach' }))
    assert.equal(await discuss(service), '先观察题目条件。')
    assert.equal(bodies.length, 0)
    assert.equal(gatewayCalls[0].modelAlias, 'vision-coach')
    assert.deepEqual(gatewayCalls[0].messages.at(-1), messages[0])
  })
}
test('Zhipu alone supports subsequent text coaching', async () => {
  const { service, bodies } = fixture('zhipu', 'glm-5.3-flash')
  assert.equal(await discuss(service, [{ role: 'user', content: '解释一下' }]), '先观察题目条件。')
  assert.equal(bodies[0].model, 'glm-5.3-flash')
})
test('missing image model produces actionable configuration error', async () => {
  const { service, bodies } = fixture('other', 'text-only')
  await assert.rejects(discuss(service), /未配置可用的图片模型/)
  assert.equal(bodies.length, 0)
})
test('enabled gateway with no matching alias never falls back to direct provider', async () => {
  const { service, bodies } = fixture('deepseek', 'deepseek-flash', 1, new ChatGatewayRouting(true, { 'zhipu:glm-5.3-flash': 'vision-coach' }))
  await assert.rejects(discuss(service), /未配置可用的图片模型/)
  assert.equal(bodies.length, 0)
})
