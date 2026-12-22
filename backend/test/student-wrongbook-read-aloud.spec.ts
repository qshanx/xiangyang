import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'
import { HttpException } from '@nestjs/common'

function fixture() {
  const row = { coachingState: { learningMap: { content: '完整句子：She **goes** to school every day.\n\n这是中文解释。' }, conversation: { messages: [
    { id: 'reply-1', role: 'assistant', status: 'complete', content: 'He goes home.\n\n[AI_COACH_QUESTION]{"answer":"Hidden answer."}[/AI_COACH_QUESTION]' },
    { id: 'student-1', role: 'user', status: 'complete', content: 'Private user text.' },
    { id: 'stream-1', role: 'assistant', status: 'streaming', content: 'Not saved yet.' },
  ] } } }
  const calls: any[] = [], queries: any[] = []
  const service = new StudentReadAloudService({ wrongQuestion: { findFirst: async (query: any) => {
    queries.push(query)
    return query.where.userId === 7 && query.where.id === 12 ? row : null
  } } }, { synthesize: async request => { calls.push(request); return { audio: new Uint8Array([1, 2]), contentType: 'audio/mpeg' } } })
  return { service, row, calls, queries }
}
const status = (code: number) => (error: unknown) => error instanceof HttpException && error.getStatus() === code

test('错题讲解的绘图参数和英文图题不参与朗读，独立英文段落仍可读', async () => {
  const { service, row, calls } = fixture()
  const [reply] = row.coachingState.conversation.messages
  const scene = "[xy1-scene-inline]: #xy '" + JSON.stringify({ type: 'scene', title: 'Distance over time.', views: [{ marks: [['point', 1, 2]] }] }) + "'"
  const pretty = "[xy1-scene-inline]: #xy '" + JSON.stringify({ type: 'scene', param: ['t', 0, 1, 0.5],
    views: [{ marks: [['plot', 't*t']] }], title: 'Distance over time.' }, null, 2) + "'"
  for (const header of [scene, scene.replace(',"title"', ',\n"title"'), pretty]) {
    reply.content = '先看位置。\n\n' + header
    const silent = await service.wrongQuestionBlocks(7, 12, 'message:reply-1')
    assert.deepEqual(silent.blocks, [])
    reply.content += '\n\nWatch it move.'
    const result = await service.wrongQuestionBlocks(7, 12, 'message:reply-1')
    assert.deepEqual(result.blocks.map(b => b.text), ['Watch it move.'])
  }
  assert.equal(calls.length, 0)
})

test('wrongbook map and complete coach prose resolve saved English and share the synthesis cache', async () => {
  const { service, calls, queries } = fixture()
  const map = await service.wrongQuestionBlocks(7, 12, 'learning-map')
  assert.equal(map.blocks.length, 1)
  assert.equal(map.blocks[0].text, 'She goes to school every day.')
  const body = { sourceType: 'wrong_question', sourceRef: 'learning-map', contentVersion: map.contentVersion, readableBlockRef: map.blocks[0].id, text: 'Client text must never be read.' }
  await service.synthesizeWrongQuestion(7, 12, body)
  await service.synthesizeWrongQuestion(7, 12, body)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].text, 'She goes to school every day.')
  assert.deepEqual(queries[0].where, { id: 12, userId: 7 })
  const reply = await service.wrongQuestionBlocks(7, 12, 'message:reply-1')
  assert.deepEqual(reply.blocks.map(b => b.text), ['He goes home.'])
})

test('wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS', async () => {
  const { service, calls } = fixture()
  await assert.rejects(() => service.wrongQuestionBlocks(8, 12, 'learning-map'), status(404))
  for (const ref of ['message:student-1', 'message:stream-1', 'message:missing']) await assert.rejects(() => service.wrongQuestionBlocks(7, 12, ref), status(404))
  await assert.rejects(() => service.wrongQuestionBlocks(7, 12, 'arbitrary text'), status(400))
  assert.equal(calls.length, 0)
})

test('wrongbook rejects changed content and invalid block/source types before synthesis', async () => {
  const { service, row, calls } = fixture()
  const map = await service.wrongQuestionBlocks(7, 12, 'learning-map')
  const body = { sourceType: 'wrong_question', sourceRef: 'learning-map', contentVersion: map.contentVersion, readableBlockRef: 'english-block:0' }
  row.coachingState.learningMap.content = 'She walks to school.'
  await assert.rejects(() => service.synthesizeWrongQuestion(7, 12, body), status(409))
  const next = await service.wrongQuestionBlocks(7, 12, 'learning-map')
  await assert.rejects(() => service.synthesizeWrongQuestion(7, 12, { ...body, contentVersion: next.contentVersion, readableBlockRef: 'english-block:99' }), status(400))
  await assert.rejects(() => service.synthesizeWrongQuestion(7, 12, { ...body, sourceType: 'assistant_message' }), status(400))
  assert.equal(calls.length, 0)
})

test('photo learning reads only the linked owned saved assistant and validates changed content', async () => {
 const sessionId='11111111-1111-4111-8111-111111111111'
 const photo={coachingState:{learningMap:{content:'She goes home.'},messages:[{role:'assistant',content:'He goes to school.'},{role:'user',content:'My private recording.'}]}}
 const calls: any[]=[], queries: any[]=[]
 const service=new StudentReadAloudService({
  wrongQuestion:{findFirst:async({where}:any)=>where.id===12&&where.userId===7?{coachingState:{}}:null},
  photoStudySession:{findFirst:async(query:any)=>{queries.push(query);return query.where.id===sessionId&&query.where.userId===7&&query.where.candidate.wrongQuestionId===12?photo:null}},
 },{synthesize:async request=>{calls.push(request);return {audio:new Uint8Array([1]),contentType:'audio/mpeg'}}})
 await assert.rejects(()=>service.wrongQuestionBlocks(7,12,'photo:------------------------------------:learning-map'),status(400))
 const ref=`photo:${sessionId}:message:0`
 const blocks=await service.wrongQuestionBlocks(7,12,ref)
 assert.deepEqual(blocks.blocks.map(item=>item.text),['He goes to school.'])
 assert.deepEqual(queries[0].where,{id:sessionId,userId:7,candidate:{wrongQuestionId:12,batch:{userId:7}}})
 const body={sourceType:'wrong_question',sourceRef:ref,contentVersion:blocks.contentVersion,readableBlockRef:blocks.blocks[0].id}
 await service.synthesizeWrongQuestion(7,12,body);assert.equal(calls[0].text,'He goes to school.')
 photo.coachingState.messages[0].content='Updated saved sentence.'
 await assert.rejects(()=>service.synthesizeWrongQuestion(7,12,body),status(409))
 await assert.rejects(()=>service.wrongQuestionBlocks(8,12,ref),status(404))
 await assert.rejects(()=>service.wrongQuestionBlocks(7,12,`photo:${sessionId}:message:1`),status(404))
 await assert.rejects(()=>service.wrongQuestionBlocks(7,12,`photo:${sessionId}:message:999`),status(404))
 await assert.rejects(()=>service.wrongQuestionBlocks(7,12,'photo:22222222-2222-4222-8222-222222222222:learning-map'),status(404))
 assert.equal(calls.length,1)
})
