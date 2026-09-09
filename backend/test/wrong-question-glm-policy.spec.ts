import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { encrypt } from '../src/common/crypto.util'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
process.env.ENCRYPTION_KEY ||= 'wrong-question-test-encryption-key-32-characters'
const rows = [
  { id: 6, provider: 'moonshot', modelCode: 'kimi-k3', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 19, provider: 'zhipu', modelCode: 'glm-5.3-flash', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 20, provider: 'zhipu', modelCode: 'glm-5.3', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
]
test('wrong-question selectors exclude Kimi and non-Flash GLM', async () => {
  const select = ({where}: any) => {
    assert.equal(where.provider, 'zhipu'); assert.equal(where.modelCode, 'glm-5.3-flash')
    return rows.filter(row => Object.entries(where).every(([k,v]) => (row as any)[k] === v))
  }
  for (const row of rows) (row as any).encryptedApiKey = encrypt('private-valid-test-key')
  const prisma = { aiModel: { findMany: async (q: any) => select(q), findFirst: async(q:any) => select(q)[0] || null } }
  const wrong: any = new StudentWrongQuestionAiAnalysisService(prisma as any, {} as any, {} as any, ChatGatewayRouting.disabled())
  assert.deepEqual((await wrong.uploadedCoachModels()).map((m:any)=>m.id),[19])
  assert.equal((await wrong.uploadedCoachRecognitionModel()).id,19)
})
test('Flash uses low reasoning for connection, chat and streaming while retaining image payload', () => {
 const adapter = new GenericOpenAiCompatibleAdapter('zhipu','GLM','https://example.test')
 const params: any = {model:'glm-5.3-flash',messages:[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}],maxTokens:1200}
 assert.equal((adapter.buildTestConnectionRequest('test','glm-5.3-flash').body as any).reasoning_effort,'low')
 for(const request of [adapter.buildChatRequest('test',params),adapter.buildStreamRequest('test',params)]) {
  assert.equal((request.body as any).reasoning_effort,'low')
  assert.deepEqual((request.body as any).messages,params.messages)
 }
})
test('first-content deadline stops applying after first content and still rejects silent streams', async () => {
 const adapter = new GenericOpenAiCompatibleAdapter('zhipu','GLM','https://example.test')
 const model={provider:'zhipu',modelCode:'glm-5.3-flash',encryptedApiKey:encrypt('private-test-key')}
 const frame=(text:string)=>new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\n')
 const service: any = new StudentWrongQuestionAiAnalysisService({} as any,{get:()=>adapter} as any,{} as any,ChatGatewayRouting.disabled(),async()=>new Response(new ReadableStream({start(c){c.enqueue(frame('first'));setTimeout(()=>{c.enqueue(frame('second'));c.close()},30)}})))
 const chunks: string[]=[]; for await(const chunk of service.streamWithCompatibilityAdapter(model,[],1200,.3,10)) chunks.push(chunk)
 assert.deepEqual(chunks,['first','second'])
 const silent: any = new StudentWrongQuestionAiAnalysisService({} as any,{get:()=>adapter} as any,{} as any,ChatGatewayRouting.disabled(),async()=>new Response(new ReadableStream({})))
 await assert.rejects(async()=>{for await(const chunk of silent.streamWithCompatibilityAdapter(model,[],1200,.3,10)){}},/首段答案响应超时/)
})
