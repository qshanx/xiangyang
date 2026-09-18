import { test } from 'node:test'
import { WrongQuestionAiRequest } from '../src/student/wrong-question-ai-request'
import * as assert from 'node:assert/strict'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { GenericOpenAiCompatibleAdapter } from '../src/ai-models/adapters/providers/generic-openai-compatible.adapter'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { encrypt } from '../src/common/crypto.util'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { LlmService } from '../src/rag/llm.service'
process.env.ENCRYPTION_KEY ||= 'wrong-question-test-encryption-key-32-characters'

test('single-practice explicitly injects the standard student chat service', () => {
 const injections = Reflect.getMetadata('self:paramtypes', StudentWrongQuestionAiAnalysisService) || []
 assert.ok(injections.some((injection: { index: number; param: unknown }) => injection.index === 5 && injection.param === LlmService))
})

test('live DeepSeek Flash configuration reaches the real streamed explanation request', async () => {
 const model = { id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
 const prisma = { aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => (model as any)[key] === value) ? [model] : [] } }
 const content = '## 最终答案\n\n$x=4$。\n\n## 完整解题\n\n两边除以2，得$x+3=7$，再减3得$x=4$。\n\n## 易错点\n\n移项时注意符号。'
 const requests: any[] = []
 const service = new StudentWrongQuestionAiAnalysisService(prisma as any, { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, options) => {
  requests.push(JSON.parse(options!.body as string))
  return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
 })
 const events: any[] = []
 for await (const event of service.learningMapStream({ title: '解方程：2(x+3)=14', difficulty: 1 })) events.push(event)
 assert.equal(events.at(-1)?.type, 'completed', '查看讲解必须完成，而不是返回通用失败提示')
 assert.match(events.at(-1).content, /x=4/)
 assert.equal(requests.length, 1)
 assert.equal(requests[0].model, 'deepseek-flash')
 assert.equal(requests[0].thinking.type, 'disabled')
})
test('wrong-question coaching never falls through from a failed gateway alias to direct Flash', async () => {
 const model = { id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, connectionStatus: 1, encryptedApiKey: encrypt('private-valid-test-key') }
 const prisma = { aiModel: { findMany: async ({ where }: any) => Object.entries(where).every(([key, value]) => (model as any)[key] === value) ? [model] : [] } }
 const requests: any[] = []
 const service = new StudentWrongQuestionAiAnalysisService(
  prisma as any,
  { get: () => new DeepSeekAdapter() } as any,
  { complete: async () => { throw new Error('gateway unavailable') } } as any,
  { resolve: () => 'wrong-question-flash' } as any,
  async (_url, options) => {
   requests.push(JSON.parse(options!.body as string))
   return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ knowledge: '整式', solution: '合并同类项。', pitfalls: '不要漏项。', check: '逐项核对。' }) } }] }))
  },
 )
 await assert.rejects(service.learningMap({ title: '合并同类项', difficulty: 1 }), (error: any) => error.failure === 'request_failed')
 assert.equal(requests.length, 0)
})
test('single-practice reuses the standard student chat completion path', async () => {
 const model = { id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, connectionStatus: 1 }
 const calls: any[] = []
 const service: any = new (StudentWrongQuestionAiAnalysisService as any)(
  { aiModel: { findMany: async () => [model] } },
  {} as any,
  {} as any,
  ChatGatewayRouting.disabled(),
  async () => assert.fail('single-practice should not use the compatibility fetcher'),
  {
   completeWithModelMessages: async (modelId: number, messages: any[], maxTokens: number, temperature: number, modelCodeOverride: string) => {
    calls.push({ modelId, messages, maxTokens, temperature, modelCodeOverride })
    return JSON.stringify({ title: '变式题', type: 'fill_blank', difficulty: 1, correctAnswer: '2', analysis: '解析', options: [], requiresDiagram: false, diagram: null })
   },
  },
 )

 const variant = await service.generateSingleVariant({ question: { title: '1+1=（ ）' } })

 assert.equal(variant.correctAnswer, '2')
 assert.equal(calls.length, 1)
 assert.equal(calls[0].modelId, 17)
 assert.equal(calls[0].maxTokens, 6000)
 assert.equal(calls[0].temperature, 0.3)
 assert.equal(calls[0].modelCodeOverride, 'deepseek-flash')
 assert.match(calls[0].messages[0].content, /只输出合法 JSON/)
})
const rows = [
  { id: 6, provider: 'moonshot', modelCode: 'kimi-k3', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 16, provider: 'deepseek', modelCode: 'deepseek-v4-pro', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 17, provider: 'deepseek', modelCode: 'deepseek-flash', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 19, provider: 'zhipu', modelCode: 'glm-5.3-flash', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
  { id: 20, provider: 'zhipu', modelCode: 'glm-5.3', isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
]
test('wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM', async () => {
  const select = ({where}: any) => {
    if (where.provider === 'deepseek') assert.equal(where.modelCode, 'deepseek-flash')
    return rows.filter(row => Object.entries(where).every(([k,v]) => (row as any)[k] === v))
  }
  for (const row of rows) (row as any).encryptedApiKey = encrypt('private-valid-test-key')
  const prisma = { aiModel: { findMany: async (q: any) => select(q), findFirst: async(q:any) => select(q)[0] || null } }
  const wrong: any = new StudentWrongQuestionAiAnalysisService(prisma as any, {} as any, {} as any, ChatGatewayRouting.disabled())
  assert.deepEqual((await wrong.uploadedCoachModels()).map((m:any)=>m.id),[17])
  assert.equal((await wrong.uploadedCoachRecognitionModel()).id,19)
})

test('a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work', async () => {
  const queries: any[] = []
  const prisma = {
    aiModel: {
      findMany: async (query: any) => {
        queries.push(query)
        return query.where.modelCode === 'deepseek-v4-pro'
          ? [{ id: 16, provider: 'deepseek', modelCode: 'deepseek-v4-pro', isActive: 1, connectionStatus: 2, encryptedApiKey: encrypt('private-valid-test-key') }]
          : []
      },
    },
  }
  const service: any = new StudentWrongQuestionAiAnalysisService(prisma as any, {} as any, {} as any, ChatGatewayRouting.disabled())

  assert.deepEqual((await service.uploadedCoachModels()).map((model: any) => [model.id, model.modelCode]), [[16, 'deepseek-flash']])
  assert.deepEqual(queries.map(query => query.where.modelCode), ['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-pro'])
  assert.ok(queries.every(query => query.where.connectionStatus === undefined))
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
test('first-content deadline stops applying after first content and still rejects silent streams', async t => {
 t.mock.timers.enable({ apis: ['setTimeout'] })
 const adapter = new GenericOpenAiCompatibleAdapter('zhipu','GLM','https://example.test')
 const model={provider:'zhipu',modelCode:'glm-5.3-flash',encryptedApiKey:encrypt('private-test-key')}
 const frame=(text:string)=>new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\n')
 const request = {model,messages:[],maxTokens:1200,temperature:.3,purpose:'recognition' as const}
 const module = new WrongQuestionAiRequest({get:()=>adapter} as any,{} as any,ChatGatewayRouting.disabled(),async()=>new Response(new ReadableStream({start(c){c.enqueue(frame('first'));setTimeout(()=>{c.enqueue(frame('second'));c.close()},16000)}})))
 const iterator=module.stream(request)[Symbol.asyncIterator]()
 assert.equal((await iterator.next()).value,'first')
 const second=iterator.next(); t.mock.timers.tick(16000)
 assert.equal((await second).value,'second'); assert.equal((await iterator.next()).done,true)
 const silent = new WrongQuestionAiRequest({get:()=>adapter} as any,{} as any,ChatGatewayRouting.disabled(),async()=>new Response(new ReadableStream({})))
 const pending=silent.stream(request)[Symbol.asyncIterator]().next()
 const rejected=assert.rejects(pending,/首段答案响应超时/)
 await new Promise<void>(resolve=>setImmediate(resolve));t.mock.timers.tick(15000);await rejected
})

test('current map, discussion, variant and assessment paths each record one model attempt', async () => {
 const records: any[][]=[]
 const liveConnection = { ...rows[2], connectionStatus: 1 }
 const prisma: any={
  $executeRaw:async(_sql:any,...values:any[])=>records.push(values),
  aiModel:{findMany:async({where}: any)=>where.modelCode === liveConnection.modelCode ? [liveConnection] : []},
 }
 const service: any=new StudentWrongQuestionAiAnalysisService(prisma,{} as any,{} as any,ChatGatewayRouting.disabled())
 let answer: any; const modelCodes: string[] = []
 service.completeGuidance=async(model: any)=>{modelCodes.push(model.modelCode);return JSON.stringify(answer)}
 answer={knowledge:'通分',solution:'先通分再相加',pitfalls:'不能直接相加分母',check:'核对结果'}
 await service.learningMap({title:'private-question'})
 answer={reply:'先说说你的想法'};await service.discussLearning({mode:'guide',messages:[{role:'user',content:'private-question'}]})
 await service.discussLearning({mode:'explain',messages:[{role:'user',content:'private-question'}]})
 answer={title:'1+1',type:'fill_blank',difficulty:1,correctAnswer:'2',analysis:'相加',options:[],requiresDiagram:false,diagram:null}
 await service.generateSingleVariant({})
 answer={verdict:'correct',feedback:'表达等价'};await service.assessVariant({type:'fill_blank',correctAnswer:'1/2'},'0.5')
 assert.deepEqual(records.map(r=>r[0]),['learning_map','guidance','teachback','variants','assessment'])
 assert.ok(records.every(r=>r[5]==='success'))
 assert.deepEqual([...new Set(modelCodes)], ['deepseek-flash'])
 assert.doesNotMatch(JSON.stringify(records),/private-question|表达等价/)
 answer={};await assert.rejects(()=>service.learningMap({}))
 assert.equal(records.at(-1)![5],'failed')
})
