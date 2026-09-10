import * as assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'

const card = {
  title: '分解因式：x²-6x+9 =（ ）', type: 'single_choice', subject: '数学', knowledgePoints: ['因式分解', '完全平方公式'], difficulty: 2,
  userAnswer: 'B', correctAnswer: 'A', errorReason: '公式符号看错', remediation: '先识别完全平方结构。', stepHints: ['观察二次项'], analysis: 'x²-6x+9=(x-3)²', pitfalls: ['中间项符号'],
  options: [{ label: 'A', content: '(x-3)²' }, { label: 'B', content: '(x+3)²' }],
  variants: Array.from({ length: 5 }, (_, index) => ({ title: `变式题 ${index + 1}`, type: 'single_choice', difficulty: 2, level: index < 2 ? 'basic' : index < 4 ? 'intermediate' : 'advanced', correctAnswer: 'A', analysis: '解析', options: [{ label: 'A', content: '正确' }, { label: 'B', content: '错误' }] })),
}

function draftStore(create: (input: any) => Promise<any>) {
  const prisma: any = { studentUploadedWrongQuestionDraft: { create, deleteMany: async () => ({ count: 0 }) }, studentWrongQuestionSourceImage: { create: async () => ({}) } }
  prisma.$transaction = async (work: any) => work(prisma)
  return prisma
}
const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9J6f4AAAAASUVORK5CYII=', 'base64')

test('upload recognition reads the original picture into the GPT/Kimi coach without calling OCR', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wrong-question-upload-'))
  const imagePath = join(directory, 'question.png')
  const imageBytes = pngBytes
  await writeFile(imagePath, imageBytes)
  let receivedImage: any = null
  const service = new StudentUploadedWrongQuestionService(
    draftStore(async () => ({ id: 101 })),
    { recognizeUploadedQuestionImage: async (image: any) => { receivedImage = image; return card } } as any,
  )

  try {
    const result = await service.recognize(8, { path: imagePath, filename: 'question.png', originalname: 'question.png', mimetype: 'image/png', size: imageBytes.length })
    assert.equal(result.draftId, 101)
    assert.deepEqual(result.warnings, [])
    assert.deepEqual(receivedImage, { mimeType: 'image/png', data: imageBytes })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('streamed upload persists a private draft only after the recognized card is complete', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wrong-question-upload-stream-'))
  const imagePath = join(directory, 'question.png')
  const imageBytes = pngBytes
  await writeFile(imagePath, imageBytes)
  const created: any[] = []
  const service = new StudentUploadedWrongQuestionService(
    draftStore(async ({ data }: any) => { created.push(data); return { id: 102 } }),
    { recognizeUploadedQuestionImageStream: async function* () { yield { type: 'first_content' }; yield { type: 'preview', preview: { title: '分解' } }; yield { type: 'completed', recognized: card } } } as any,
  )

  try {
    const events: any[] = []
    for await (const event of service.recognizeStream(8, { path: imagePath, filename: 'question.png', originalname: 'question.png', mimetype: 'image/png', size: imageBytes.length })) {
      if (event.type !== 'completed') assert.equal(created.length, 0)
      events.push(event)
    }
    assert.deepEqual(events.map(event => event.type), ['first_content', 'preview', 'completed'])
    assert.equal(created.length, 1)
    assert.equal(created[0].userId, 8)
    assert.deepEqual(events[2].result, { draftId: 102, recognized: card, warnings: [] })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('stream endpoint forwards display previews before the final card without raw model deltas', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wrong-question-controller-stream-'))
  const imagePath = join(directory, 'question.png')
  await writeFile(imagePath, 'fixture')
  const writes: string[] = []; const headers = new Map<string, string>()
  const response: any = {
    on: () => response,
    off: () => response,
    status: () => response,
    setHeader: (key: string, value: string) => headers.set(key, value),
    flushHeaders: () => {},
    write: (value: string) => writes.push(value),
    end: () => {},
  }
  const controller = new StudentUploadedWrongQuestionController({
    recognizeStream: async function* () { yield { type: 'first_content' }; yield { type: 'preview', preview: { title: '分解' } }; yield { type: 'completed', result: { draftId: 103, recognized: card, warnings: [] } } },
  } as any)

  try {
    await controller.recognizeStream({ path: imagePath, mimetype: 'image/png' } as any, { user: { id: 8, roles: ['student'] } }, response)
    const wire = writes.join('')
    assert.equal(headers.get('Content-Type'), 'text/event-stream')
    assert.match(wire, /event: start/)
    assert.match(wire, /event: first_content/)
    assert.match(wire, /event: done/)
    assert.ok(wire.indexOf('event: first_content') < wire.indexOf('event: preview'))
    assert.ok(wire.indexOf('event: preview') < wire.indexOf('event: done'))
    assert.ok(wire.indexOf('event: first_content') < wire.indexOf(card.title))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('an interrupted preview never creates a draft or source image', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'wrong-question-preview-failure-'))
  const imagePath = join(directory, 'question.png')
  await writeFile(imagePath, pngBytes)
  let writes = 0
  const service = new StudentUploadedWrongQuestionService(
    draftStore(async () => { writes++; return { id: 104 } }),
    { recognizeUploadedQuestionImageStream: async function* () { yield { type: 'preview', preview: { title: '未完成' } }; throw new Error('disconnected') } } as any,
  )
  try {
    const iterator = service.recognizeStream(8, { path: imagePath, filename: 'question.png', originalname: 'question.png', mimetype: 'image/png', size: pngBytes.length })[Symbol.asyncIterator]()
    assert.equal((await iterator.next()).value?.type, 'preview')
    assert.equal(writes, 0)
    await assert.rejects(iterator.next(), /disconnected/)
    assert.equal(writes, 0)
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('学习地图流在展示片段后才发送已保存的最终快照', async () => {
  const writes: string[] = []; const headers = new Map<string, string>()
  const response: any = { status: () => response, setHeader: (key: string, value: string) => headers.set(key, value), flushHeaders: () => {}, write: (value: string) => writes.push(value), end: () => {} }
  const completed = { wrongQuestionId: 7, learningMap: { content: '## 关键知识', recordedAt: '2026-09-08T00:00:00.000Z' }, messages: [], phase: 'guide', version: 1, question: {} }
  const controller = new StudentUploadedWrongQuestionController({
    prepareLearningMapStream: async function* () { yield { type: 'answer_preview', content: 'A' }; yield { type: 'first_content' }; yield { type: 'delta', content: '## 关键知识' }; yield { type: 'completed', result: completed } },
  } as any)
  await controller.mapStream(7, { user: { id: 8 } }, response)
  const wire = writes.join('')
  assert.equal(headers.get('Content-Type'), 'text/event-stream')
  assert.ok(wire.indexOf('event: answer_preview') < wire.indexOf('event: first_content'))
  assert.match(wire, /\"content\":\"A\"/)
  assert.ok(wire.indexOf('event: first_content') < wire.indexOf('event: delta'))
  assert.ok(wire.indexOf('event: delta') < wire.indexOf('event: done'))
  assert.match(wire, /"wrongQuestionId":7/)
})

test('精简识别卡必须由教练生成完整讲解，不能把短提示当解析', async () => {
  let aiCalls = 0
  const row: any = {
    id: 7, userId: 8, correctAnswer: card.correctAnswer, userAnswer: card.userAnswer, errorReason: card.errorReason, difficulty: 2, uploadCoachCard: { ...card, analysis: '' },
    coachingState: { version: 0, phase: 'guide', modelMessages: [{ role: 'user', content: JSON.stringify({ title: card.title }) }], messages: [] },
    user: { studentProfile: { grade: { name: '七年级' } } },
    question: { title: card.title, type: card.type, analysis: null, options: card.options, subject: { name: '数学' }, knowledgePoints: [] },
  }
  const prisma: any = {
    wrongQuestion: {
      findFirst: async () => row,
      updateMany: async ({ data }: any) => { row.coachingState = data.coachingState; return { count: 1 } },
    },
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
  }
  const service = new StudentUploadedWrongQuestionService(prisma, { learningMapStream: async function* () { aiCalls += 1; yield { type: 'first_content' }; yield { type: 'delta', content: '## 关键知识\n\n完整公式与定义' }; yield { type: 'completed', content: '## 关键知识\n\n完整公式与定义\n\n### 解题思路\n\n代入并验证中间项' } } } as any)
  const events: any[] = []
  for await (const event of service.prepareLearningMapStream(8, 7)) events.push(event)
  assert.equal(aiCalls, 1)
  assert.deepEqual(events.map(event => event.type), ['answer_preview', 'first_content', 'delta', 'completed'])
  assert.match(row.coachingState.learningMap.content, /代入并验证中间项/)
  assert.doesNotMatch(row.coachingState.learningMap.content, /观察二次项/)
  for await (const _event of service.prepareLearningMapStream(8, 7)) {}
  assert.equal(aiCalls, 1, '完整讲解保存后应复用，不重复生成')
  assert.equal(row.coachingState.modelMessages.at(-1).role, 'assistant')
})

for (const variantCount of [0, 5]) test(`confirmation accepts ${variantCount} prepared variants without creating an empty training set`, async () => {
  const created: any[] = []; const trainingSets: any[] = []; const pointQueries: any[] = []; let bankTotalIncrement = 0
  const tx: any = {
    studentWrongQuestionSourceImage: { updateMany: async () => ({ count: 0 }) },
    studentUploadedWrongQuestionDraft: { findFirst: async () => ({ id: 101, recognized: { ...card, variants: card.variants.slice(0, variantCount) } }), updateMany: async () => ({ count: 1 }), update: async () => ({}) },
    subject: { findFirst: async () => ({ id: 3 }) }, knowledgePoint: { findMany: async (query: any) => { pointQueries.push(query); return [{ id: 7, name: '因式分解', chapterId: 10 }, { id: 8, name: '因式分解', chapterId: 11 }, { id: 9, name: '完全平方公式', chapterId: 12 }] } },
    questionBank: { findFirst: async () => null, create: async () => ({ id: 4 }), update: async ({ data }: any) => { bankTotalIncrement += data.totalQuestions.increment } },
    question: { create: async ({ data }: any) => { created.push(data); return { id: 100 + created.length } }, update: async () => ({}) },
    wrongQuestion: { create: async () => ({ id: 77 }) }, studentUploadedWrongQuestionTrainingSet: { create: async ({ data }: any) => trainingSets.push(data) },
  }
  const prisma: any = { $transaction: async (work: any) => work(tx) }
  const service = new StudentUploadedWrongQuestionService(prisma, {} as any)
  const result = await service.confirm(8, { draftId: 101, title: card.title, userAnswer: 'B' })
  assert.deepEqual(result, { wrongQuestionId: 77, trainingAttempt: variantCount ? 1 : null })
  assert.equal(created.length, variantCount + 1)
  assert.equal(created[0].sourceLabel, '学生上传')
  assert.equal(created[0].createdById, 8)
  assert.equal(created[0].content.publicAttribution, '学生上传')
  assert.deepEqual(created[0].content.knowledgePoints, ['因式分解', '完全平方公式'])
  assert.equal(created[0].knowledgePointId, 9)
  assert.deepEqual(pointQueries[0].where.name.in, ['因式分解', '完全平方公式'])
  assert.equal('uploadCoachCard' in created[0].content, false)
  assert.equal(trainingSets.length, variantCount ? 1 : 0)
  if (variantCount) assert.equal(trainingSets[0].questionIds.length, 5)
  assert.equal(bankTotalIncrement, variantCount + 1)
})

test('only a complete five-question submission can mark the uploaded wrong question mastered', async () => {
  const updates: any[] = []
  const tx: any = {
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => ({ id: 11, questionIds: [1, 2, 3, 4, 5], attempt: 1 }), updateMany: async () => ({ count: 1 }), update: async ({ data }: any) => updates.push(data) },
    question: { findMany: async () => [1, 2, 3, 4, 5].map(id => ({ id, correctAnswer: 'A', analysis: '解析' })) },
    wrongQuestion: { findFirst: async () => ({ coachingState: null }), update: async ({ data }: any) => updates.push(data) },
  }
  const prisma: any = { $transaction: async (work: any) => work(tx) }
  const service = new StudentUploadedWrongQuestionService(prisma, {} as any)
  const result = await service.submitTraining(8, 77, { answers: [1, 2, 3, 4, 5].map(questionId => ({ questionId, answer: 'A' })) })
  assert.equal(result.mastered, true)
  assert.equal(result.retryRequired, false)
  assert.equal(updates[0].status, 'mastered')
  assert.equal(updates[1].isMastered, 1)
})

test('a partial five-question submission is rejected before changing training state', async () => {
  const prisma: any = { $transaction: async (work: any) => work({ wrongQuestion: { findFirst: async () => ({ coachingState: null }) }, studentUploadedWrongQuestionTrainingSet: { findFirst: async () => ({ id: 11, questionIds: [1, 2, 3, 4, 5], attempt: 1 }) } }) }
  const service = new StudentUploadedWrongQuestionService(prisma, {} as any)
  await assert.rejects(() => service.submitTraining(8, 77, { answers: [{ questionId: 1, answer: 'A' }] }), /全部五道训练题/)
})

test('closing the upload stream aborts its recognition request and removes staging image', async () => {
 const {EventEmitter}=await import('node:events')
 const directory=await mkdtemp(join(tmpdir(),'upload-cancel-')),imagePath=join(directory,'question.png')
 await writeFile(imagePath,'fixture');const writes:string[]=[]
 const response:any=Object.assign(new EventEmitter(),{status:()=>response,setHeader:()=>{},flushHeaders:()=>{},write:(text:string)=>writes.push(text),end:()=>{}})
 let cancelled=false
 const controller=new StudentUploadedWrongQuestionController({recognizeStream:async function* (_user:any,_image:any,signal:AbortSignal){
  setTimeout(()=>response.emit('close'),5)
  await new Promise<void>(resolve=>signal.addEventListener('abort',()=>{cancelled=true;resolve()},{once:true}))
 }} as any)
 try {await controller.recognizeStream({path:imagePath,mimetype:'image/png'} as any,{user:{id:8,roles:['student']}},response);assert.equal(cancelled,true);assert.doesNotMatch(writes.join(''),/event: (done|error)/)}
 finally{await rm(directory,{recursive:true,force:true})}
})

function reviewFixture(overrides: any = {}, review = async (_card: any) => ({ correctAnswer: 'B', analysis: '校正后的解析' })) {
  const writes: any = { questions: [], wrong: null, claims: 0, reviews: 0 }
  const draft = { id: 101, recognized: { ...structuredClone(card), variants: [], ...overrides } }
  const tx: any = {
    studentUploadedWrongQuestionDraft: { findFirst: async () => draft, updateMany: async () => { writes.claims++; return { count: 1 } }, update: async () => ({}) },
    subject: { findFirst: async () => null }, knowledgePoint: { findMany: async () => [] },
    questionBank: { findFirst: async () => ({ id: 4 }), update: async () => ({}) },
    question: { create: async ({ data }: any) => { writes.questions.push(data); return { id: 10 } }, update: async () => ({}) },
    wrongQuestion: { create: async ({ data }: any) => { writes.wrong = data; return { id: 77 } } },
    studentWrongQuestionSourceImage: { updateMany: async () => ({ count: 0 }) },
  }
  let inTransaction = false
  const service = new StudentUploadedWrongQuestionService({ $transaction: async (work: any) => { inTransaction = true; try { return await work(tx) } finally { inTransaction = false } } } as any,
    { reviewUploadedQuestion: async (value: any) => { assert.equal(inTransaction, false); writes.reviews++; return review(value) } } as any)
  return { service, writes, draft }
}

test('校正的选项、标准答案和原作答一致写入题库及辅导上下文', async () => {
  const options = [{ label: 'A', content: '(x+3)²' }, { label: 'B', content: '(x-3)²' }, { label: 'D', content: '0' }]
  const { service, writes } = reviewFixture()
  await service.confirm(8, { draftId: 101, options, userAnswer: '未填写' })
  assert.deepEqual(writes.questions[0].options.create.map(({ label, content, isCorrect }: any) => ({ label, content, isCorrect })), options.map(option => ({ ...option, isCorrect: option.label === 'B' ? 1 : 0 })))
  assert.deepEqual(writes.wrong.uploadCoachCard.options, options)
  assert.equal(writes.wrong.correctAnswer, 'B'); assert.equal(writes.wrong.userAnswer, '未填写')
  const context = JSON.parse(writes.wrong.coachingState.modelMessages[0].content)
  assert.deepEqual(context.options, options); assert.equal(context.correctAnswer, 'B'); assert.equal(context.originalAnswer, '未填写')
  assert.equal(writes.reviews, 1)
})

test('缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型', async () => {
  const fixture = reviewFixture({ options: [] })
  await assert.rejects(fixture.service.confirm(8, { draftId: 101 }), /至少两个选项/)
  assert.equal(fixture.writes.claims, 0)
  await fixture.service.confirm(8, { draftId: 101, options: card.options })
  assert.equal(fixture.writes.reviews, 1)
  const unchanged = reviewFixture()
  await unchanged.service.confirm(8, { draftId: 101, options: card.options })
  assert.equal(unchanged.writes.reviews, 0)
})

for (const input of [
  { options: [{ label: 'A', content: '' }, { label: 'B', content: 'b' }] },
  { options: [{ label: 'A', content: 'a' }, { label: 'A', content: 'b' }] },
  { options: [{ label: 'A', content: 'a' }] },
  { userAnswer: 'C' }, { userAnswer: 'A,B' }, { title: '' },
]) test(`无效核对输入不写库：${JSON.stringify(input)}`, async () => {
  const { service, writes } = reviewFixture()
  await assert.rejects(service.confirm(8, { draftId: 101, ...input }))
  assert.equal(writes.claims, 0); assert.equal(writes.questions.length, 0)
})

test('核验失败保留草稿，未抢占或创建题目', async () => {
  const { service, writes } = reviewFixture({}, async () => { throw new Error('offline') })
  await assert.rejects(service.confirm(8, { draftId: 101, title: '校正的题干' }), /修改已保留/)
  assert.equal(writes.claims, 0); assert.equal(writes.questions.length, 0)
})

test('多选原作答和正确选项标记不会按单选处理', async () => {
  const { service, writes } = reviewFixture({ type: 'multiple_choice', correctAnswer: 'A,B', userAnswer: 'A,B' })
  await service.confirm(8, { draftId: 101, userAnswer: 'A,B' })
  assert.deepEqual(writes.questions[0].options.create.map((o: any) => o.isCorrect), [1, 1])
  assert.equal(writes.wrong.userAnswer, 'A,B')
})

for (const streamed of [false, true]) test(`旧短提示地图重新生成且保留对话与阶段（stream=${streamed}）`, async () => {
  const oldMap = ['## 最终答案', 'A', '## 关键知识', '因式分解、完全平方公式', '## 完整解题', '### 解题思路', '1. 观察二次项', '## 易错点', '- 中间项符号', '## 怎样检查', '- 观察二次项'].join('\n\n')
  const messages = [{ role: 'user', content: '常数项是什么意思？' }]
  const row: any = {
    id: 7, userId: 8, correctAnswer: 'A', userAnswer: 'B', uploadCoachCard: { ...card, analysis: '' },
    coachingState: { version: 4, phase: 'practice', messages, learningMap: { content: oldMap, recordedAt: '2026-09-08' } },
    question: { title: card.title, type: card.type, analysis: null, options: card.options, subject: { name: '数学' }, knowledgePoints: [] },
  }
  const prisma: any = {
    wrongQuestion: { findFirst: async () => row, updateMany: async ({ data }: any) => { row.coachingState = data.coachingState; return { count: 1 } } },
    studentWrongQuestionSourceImage: { findFirst: async () => null },
    studentUploadedWrongQuestionTrainingSet: { findFirst: async () => null },
  }
  const fullMap = '## 关键知识\n\n常数项是不含字母的项。\n\n## 完整解题\n\n代入并核对公式。'
  let calls = 0
  const service = new StudentUploadedWrongQuestionService(prisma, {
    learningMap: async () => { calls++; return fullMap },
    learningMapStream: async function* () { calls++; yield { type: 'completed', content: fullMap } },
  } as any)
  assert.equal((await service.coaching(8, 7)).learningMap, undefined)
  assert.equal(row.coachingState.learningMap.content, oldMap, '读取不能改写持久化记录')
  if (streamed) { for await (const _event of service.prepareLearningMapStream(8, 7)) {} }
  else await service.prepareLearningMap(8, 7)
  assert.equal(calls, 1)
  assert.equal(row.coachingState.learningMap.content, fullMap)
  assert.equal(row.coachingState.phase, 'practice')
  assert.deepEqual(row.coachingState.messages, messages)
  assert.equal(row.coachingState.version, 5)
})

for (const failure of [false, true]) test(`追问流先展示后保存，断流不改变对话（failure=${failure}）`, async () => {
  const initial = { version: 2, phase: 'guide', messages: [], learningMap: { content: '完整讲解', recordedAt: '2026-09-09' } }
  const row:any = { id: 7, userId: 8, userAnswer: 'B', correctAnswer: 'A', coachingState: structuredClone(initial), question: { title: card.title, options: card.options, knowledgePoints: [] } }
  let calls = 0, writes = 0
  const service = new StudentUploadedWrongQuestionService({
    wrongQuestion: { findFirst: async () => row, updateMany: async ({data}:any) => { writes++; row.coachingState=data.coachingState;return {count:1} } },
    studentWrongQuestionSourceImage: { findFirst: async () => null },
  } as any, { async *discussLearningStream() { calls++; yield '常数项是'; if (failure) throw new Error('断流'); yield '不含字母的项。' } } as any)
  const chunks:string[]=[]
  const body={action:'chat',message:'常数项是什么？',version:2,requestId:'stream-test-001'}
  const work=service.learningAction(8,7,body,{signal:new AbortController().signal,onDelta:chunk=>{assert.equal(writes,0);chunks.push(chunk)}})
  if(failure){ await assert.rejects(work,/断流/);assert.deepEqual(row.coachingState,initial) }
  else { await work;assert.equal(writes,1);assert.equal(row.coachingState.messages.at(-1).content,chunks.join(''));await service.learningAction(8,7,body);assert.equal(calls,1) }
})
