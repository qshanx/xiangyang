import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { WrongQuestionLatency, clientLatency, messageKind } from '../src/student/wrong-question-latency'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
const traceId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113'
test('monotonic checkpoints retain first content and accumulate saves without message body', () => {
 let time=10;const metric=new WrongQuestionLatency(traceId,'guide',messageKind('明白了'),()=>time)
 time=60;metric.mark('acceptedMs');time=210;metric.mark('modelFirstContentMs');time=500;metric.mark('modelFirstContentMs');metric.add('streamSaveMs',20);metric.add('streamSaveMs',30)
 assert.deepEqual(metric.details(),{traceId,stage:'guide',messageKind:'acknowledgement',acceptedMs:50,modelFirstContentMs:200,streamSaveMs:50})
 assert.equal(metric.elapsed(),490);assert.equal(messageKind('我的选择：B'),'card_answer')
})
const report = {traceId,stage:'guide',messageKind:'acknowledgement',outcome:'success',elapsedMs:3000,firstContentMs:500,prepareMs:0,headersMs:20,acceptedMs:30}
test('client metric validates timing and drops arbitrary content',()=>{
 assert.deepEqual(clientLatency({...report,secret:'private conversation'}),{...report,streaming:true})
 assert.deepEqual(clientLatency({...report,streaming:false}),{...report,streaming:false})
 for(const bad of [{elapsedMs:NaN},{elapsedMs:600001},{firstContentMs:3001},{firstContentMs:-1},{stage:'secret'},{messageKind:'raw text'},{traceId:'bad'},{outcome:'other'},{streaming:'false'}]) assert.throws(()=>clientLatency({...report,...bad}))
 assert.equal(clientLatency({...report,firstContentMs:null,outcome:'timeout'}).firstContentMs,null)
})
test('owned question required; stalled metric insertion does not hold response',async()=>{
 let writes=0
 const prisma:any={wrongQuestion:{findFirst:async({where}:any)=>where.userId===8&&where.id===7?{id:7}:null},$executeRaw:()=>{writes++;return new Promise(()=>{})}}
 const service=new StudentUploadedWrongQuestionService(prisma,{} as any)
 await assert.rejects(()=>service.recordClientLatency(9,7,report));assert.equal(writes,0)
 assert.deepEqual(await service.recordClientLatency(8,7,report),{accepted:true});assert.equal(writes,1)
})
test('model stream completes even while metric insertion is stalled',async()=>{
 let writes=0;const model={modelCode:'test',provider:'test'}
 const service:any=Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 Object.assign(service,{prisma:{$executeRaw:()=>{writes++;return new Promise(()=>{})}},gatewayRouting:{resolve:()=>null},discussionContext:()=>({isGuide:true,instruction:'说明',messages:[{role:'user',content:'明白了'}]}),uploadedCoachModels:async()=>[model],streamLearningMapContent:async function*(){yield '好的'}})
 const iterator=service.discussLearningStream({mode:'guide',messages:[],observation:{traceId}})[Symbol.asyncIterator]()
 assert.deepEqual(await iterator.next(),{value:'好的',done:false})
 assert.deepEqual(await Promise.race([iterator.next(),new Promise(resolve=>setTimeout(()=>resolve('stalled'),200))]),{value:undefined,done:true});assert.equal(writes,1)
})

test('photo recognition returns its validated card without waiting for model metrics', async () => {
 let release!: () => void, writes = 0
 const model = { id: 1, modelCode: 'synthetic', provider: 'synthetic' }
 const card = { title: '求1+1', type: 'short_answer', subject: '数学', difficulty: 1, options: [], userAnswer: '', correctAnswer: '2', analysis: '', variants: [], recognitionEvidence: { complete: true, missing: [], answerStatus: 'not_provided', source: 'image' } }
 const service:any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 Object.assign(service, { logger: { log: () => {} }, prisma: { $executeRaw: () => { writes++; return new Promise<void>(resolve => { release = resolve }) } }, gatewayRouting: { resolve: () => null },
  uploadedCoachRecognitionModel: async () => model, assertPhotoStudyOfficialDestination: () => {}, photoRequests: { complete: async () => JSON.stringify(card) } })
 try {
  const result = await Promise.race([service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic') }), new Promise(resolve => setTimeout(() => resolve('stalled'), 200))])
  assert.notEqual(result, 'stalled')
  assert.equal(result.correctAnswer, '2')
  assert.equal(writes, 1)
 } finally { release?.() }
})

test('learning map iterator finishes without waiting for model metrics', async () => {
 let release!: () => void, writes = 0
 const service:any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 Object.assign(service, { logger: { log: () => {} }, prisma: { $executeRaw: () => { writes++; return new Promise<void>(resolve => { release = resolve }) } }, gatewayRouting: { resolve: () => null },
  uploadedCoachModels: async () => [{ modelCode: 'synthetic', provider: 'synthetic' }], streamLearningMapContent: async function* () { yield '## 完整解题\n1+1=2。\n\n## 易错点\n不能漏掉加数。' } })
 const drain = async () => { const events:any[] = []; for await (const event of service.learningMapStream({ difficulty: 1 })) events.push(event); return events }
 try {
  const result:any = await Promise.race([drain(), new Promise(resolve => setTimeout(() => resolve('stalled'), 200))])
  assert.notEqual(result, 'stalled')
  assert.equal(result.at(-1).type, 'completed')
  assert.equal(writes, 1)
 } finally { release?.() }
})

test('recognition stream finishes without waiting for model metrics', async () => {
 let release!: () => void, writes = 0
 const service:any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 const card = { title: '求1+1', type: 'short_answer', subject: '数学', difficulty: 1, options: [], userAnswer: '', correctAnswer: '2', analysis: '', variants: [] }
 Object.assign(service, { logger: { log: () => {} }, prisma: { $executeRaw: () => { writes++; return new Promise<void>(resolve => { release = resolve }) } }, gatewayRouting: { resolve: () => null },
  uploadedCoachRecognitionModel: async () => ({ modelCode: 'synthetic', provider: 'synthetic' }), streamRecognitionContent: async function* () { yield JSON.stringify(card) } })
 const drain = async () => { const events:any[] = []; for await (const event of service.recognizeUploadedQuestionImageStream({ mimeType: 'image/png', data: Buffer.from('synthetic') })) events.push(event); return events }
 try {
  const result:any = await Promise.race([drain(), new Promise(resolve => setTimeout(() => resolve('stalled'), 200))])
  assert.notEqual(result, 'stalled')
  assert.equal(result.at(-1).type, 'completed')
  assert.equal(writes, 1)
 } finally { release?.() }
})

test('failed photo recognition propagates the original model error despite stalled metrics', async () => {
 let release!: () => void, writes = 0
 const service:any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 const original = new Error('synthetic model failure')
 Object.assign(service, { logger: { log: () => {} }, prisma: { $executeRaw: () => { writes++; return new Promise<void>(resolve => { release = resolve }) } }, gatewayRouting: { resolve: () => null },
  uploadedCoachRecognitionModel: async () => ({ modelCode: 'synthetic', provider: 'synthetic' }), assertPhotoStudyOfficialDestination: () => {}, photoRequests: { complete: async () => { throw original } } })
 try {
  const result = await Promise.race([service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic') }).catch((error:unknown) => error), new Promise(resolve => setTimeout(() => resolve('stalled'), 200))])
  assert.equal(result, original)
  assert.equal(writes, 1)
 } finally { release?.() }
})

test('rejected model metric insertion cannot replace a validated photo card', async () => {
 const service:any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 const card = { title: '求1+1', type: 'short_answer', subject: '数学', difficulty: 1, options: [], userAnswer: '', correctAnswer: '2', analysis: '', variants: [] }
 Object.assign(service, { logger: { log: () => {} }, prisma: { $executeRaw: async () => { throw new Error('synthetic metric failure') } }, gatewayRouting: { resolve: () => null },
  uploadedCoachRecognitionModel: async () => ({ modelCode: 'synthetic', provider: 'synthetic' }), assertPhotoStudyOfficialDestination: () => {}, photoRequests: { complete: async () => JSON.stringify(card) } })
 assert.equal((await service.recognizePhotoStudyQuestionImage({ mimeType: 'image/png', data: Buffer.from('synthetic') })).correctAnswer, '2')
 // Let rejected INSERT cleanup settle; node:test also fails on unhandled rejections.
 await new Promise(resolve => setImmediate(resolve))
})
