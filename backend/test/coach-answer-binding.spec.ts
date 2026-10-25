import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { ConversationContext } from '../src/rag/conversation-context'
import { resolveCoachAnswer } from '../src/rag/ai-coach-answer-context'

const original = {
  id: 42, sessionId: 7, role: 'assistant', sequence: 3, contentType: null,
  content: '独立完成这一题。\n[AI_COACH_QUESTION]'+JSON.stringify({id:'linear-1',type:'single_choice',stem:'解方程：3(x−2)=15，x是多少？',options:[{label:'A',text:'3'},{label:'B',text:'5'},{label:'C',text:'7'},{label:'D',text:'9'}]})+'[/AI_COACH_QUESTION]',
}
const submission = (changes: Record<string, unknown> = {}) => '我的选择：C\n[AI_COACH_ANSWER]'+JSON.stringify({questionId:'linear-1',questionType:'single_choice',answer:'C',questionMessageId:'42',...changes})+'[/AI_COACH_ANSWER]'
function fixture(source: any = original) {
  const queries: any[] = []
  const recent = Array.from({length:12},(_,i)=>({id:100+i,sessionId:7,role:i%2?'assistant':'user',sequence:100+i,content:'后续另一题的讨论。'.repeat(180),contentType:null}))
  const prisma:any = {chatMessage:{findMany:async()=>recent,findFirst:async(q:any)=>{queries.push(q);return source}}}
  const context = new ConversationContext(prisma,{} as any)
  const prepare = (question:string) => context.prepare({sessionId:7,knowledgeBaseIds:[],question,ordinary:false,beforeSequence:200})
  return {queries,prepare}
}
test('a native card answer pins its stored source and selected option beyond the ordinary history window',async()=>{
  const f=fixture(); const result=await f.prepare(submission())
  const content=(result.options.historyMessages||[]).map(m=>typeof m.content==='string'?m.content:'').join('\n')
  assert.ok(content.includes('3(x−2)=15'), 'bound source stem is missing'); assert.ok(content.includes('"selectedOption":"7"'), 'selected option content is missing')
  assert.equal(f.queries.length,1); assert.equal(f.queries[0].where.id,42)
  assert.equal(f.queries[0].where.sessionId,7); assert.equal(f.queries[0].where.role,'assistant')
  assert.deepEqual(f.queries[0].where.sequence,{lt:200})
})
test('a native answer cannot select a card from a different session or an unknown option',async()=>{
  const foreign=fixture(null); await assert.rejects(()=>foreign.prepare(submission()),/题目/)
  const invalid=fixture(); await assert.rejects(()=>invalid.prepare(submission({answer:'Z'})),/选项/)
})
test('a source card with reused ID but different type cannot be rebound to the submitted type',async()=>{
  const f=fixture({...original,content:'[AI_COACH_QUESTION]'+JSON.stringify({id:'linear-1',type:'fill_blank',stem:'另一题',placeholder:'输入答案'})+'[/AI_COACH_QUESTION]'})
  await assert.rejects(()=>f.prepare(submission()),/题目/)
})
test('ordinary conversation does not query a source card',async()=>{
  const f=fixture(); await f.prepare('我想问最初原题的解法。'); assert.equal(f.queries.length,0)
})

test('legacy native answers bind only an unambiguous saved card',async()=>{
  const prisma:any={chatMessage:{findMany:async()=>[original],findFirst:async()=>{throw new Error('not needed')}}}
  const result=await new ConversationContext(prisma,{} as any).prepare({sessionId:7,knowledgeBaseIds:[],question:submission({questionMessageId:undefined}),ordinary:false})
  assert.ok((result.options.historyMessages||[]).some(m=>m.content.includes('"selectedOption":"7"')))
  prisma.chatMessage.findMany=async()=>[original,{...original,id:43}]
  await assert.rejects(()=>new ConversationContext(prisma,{} as any).prepare({sessionId:7,knowledgeBaseIds:[],question:submission({questionMessageId:undefined}),ordinary:false}),/题目/)
})
test('fill blank answers preserve the exact saved stem and student expression',async()=>{
  const f=fixture({...original,content:'[AI_COACH_QUESTION]'+JSON.stringify({id:'linear-1',type:'fill_blank',stem:'解方程3(x−2)=15',placeholder:'输入x'})+'[/AI_COACH_QUESTION]'})
  const result=await f.prepare(submission({questionType:'fill_blank',answer:'x=7'}))
  const content=JSON.stringify(result.options.historyMessages)
  assert.ok(content.includes('解方程3(x−2)=15'))
  assert.ok(content.includes('x=7'))
})
test('a future or incomplete assistant message is not a usable source card',async()=>{
  for(const source of [{...original,sequence:201},{...original,contentType:'process_pending'}]){
    await assert.rejects(()=>fixture(source).prepare(submission()),/题目/)
  }
})

test('native multiple-choice, judgment and multi-blank answers retain the full saved card and answer',async()=>{
  const cases = [
    {type:'multiple_choice',options:[{label:'A',text:'2'},{label:'B',text:'4'},{label:'C',text:'3'}],answer:'A,B',invalid:'A,Z'},
    {type:'true_false',answer:'正确',invalid:'A'},
    {type:'fill_blank',blanks:[{id:'x'},{id:'y'}],requireReason:true,answer:JSON.stringify({answers:[{id:'x',value:'2'},{id:'y',value:'4'}],reason:'都是偶数'}),invalid:JSON.stringify({answers:[{id:'x',value:'2'}],reason:'遗漏一空'})},
  ]
  for(const {answer,invalid,...card} of cases){
    const question={id:'linear-1',stem:'完成题目',...card}
    const prisma:any={chatMessage:{findFirst:async()=>({...original,content:'[AI_COACH_QUESTION]'+JSON.stringify(question)+'[/AI_COACH_QUESTION]'})}}
    const result=await resolveCoachAnswer(prisma,{sessionId:7,question:submission({questionType:card.type,answer}),beforeSequence:4})
    assert.deepEqual(result?.question,question); assert.equal(result?.studentAnswer,answer)
    await assert.rejects(resolveCoachAnswer(prisma,{sessionId:7,question:submission({questionType:card.type,answer:invalid}),beforeSequence:4}))
  }
})

test('legacy duplicate question IDs outside recent history are never guessed',async()=>{
  let calls=0
  const prisma:any={chatMessage:{findMany:async()=>++calls===1?[original]:[original,{...original,id:41,sequence:1}],findFirst:async()=>null}}
  await assert.rejects(()=>new ConversationContext(prisma,{} as any).prepare({sessionId:7,knowledgeBaseIds:[],question:submission({questionMessageId:undefined}),ordinary:false,beforeSequence:200}),/题目/)
})

function boundedSources(count: number) {
  // All rows are eligible saved cards; the unique submitted card is last.
  const cards = Array.from({length:count-1},(_,i)=>({...original,id:43+i,sequence:10+i,content:original.content.replace('linear-1','other-'+i)}))
  cards.push(original)
  const queries: any[] = []
  const prisma:any = {chatMessage:{
    findMany:async(query:any)=>{queries.push({method:'findMany',query});return cards.slice(0,query.take)},
    findFirst:async(query:any)=>{queries.push({method:'findFirst',query});return cards.find(row=>row.id===query.where.id && row.sessionId===query.where.sessionId && row.role===query.where.role && row.sequence<query.where.sequence.lt) || null},
  }}
  return {cards,queries,prisma}
}
test('legacy binding rejects 201 queried cards even when only one matches the submitted ID',async()=>{
  const f=boundedSources(201)
  await assert.rejects(()=>resolveCoachAnswer(f.prisma,{sessionId:7,question:submission({questionMessageId:undefined}),beforeSequence:1000}),/无法确认题目来源/)
  assert.equal(f.queries.length,1); assert.equal(f.queries[0].method,'findMany')
  const query=f.queries[0].query
  assert.equal(query.take,201)
  assert.deepEqual(query.where,{sessionId:7,role:'assistant',content:{contains:'[AI_COACH_QUESTION]'},sequence:{lt:1000},OR:[{contentType:null},{NOT:{contentType:{startsWith:'process_'}}}]})
})
test('legacy binding accepts a unique legal card at the end of exactly 200 queried cards',async()=>{
  const f=boundedSources(200)
  const result=await resolveCoachAnswer(f.prisma,{sessionId:7,question:submission({questionMessageId:undefined}),beforeSequence:1000})
  assert.equal(f.cards[199].id,42)
  assert.equal(result?.sourceMessageId,42); assert.equal(result?.question.id,'linear-1')
  assert.equal(result?.studentAnswer,'C'); assert.equal(result?.selectedOption,'7')
  assert.equal(f.queries.length,1); assert.equal(f.queries[0].method,'findMany'); assert.equal(f.queries[0].query.take,201)
})
test('an explicit source message ID binds directly even when over 200 saved cards exist',async()=>{
  const f=boundedSources(250)
  f.prisma.chatMessage.findMany=async()=>{assert.fail('explicit source binding must not use the legacy bounded query')}
  const result=await resolveCoachAnswer(f.prisma,{sessionId:7,question:submission(),beforeSequence:1000})
  assert.equal(result?.sourceMessageId,42); assert.equal(result?.selectedOption,'7')
  assert.equal(f.queries.length,1); assert.equal(f.queries[0].method,'findFirst')
  assert.deepEqual(f.queries[0].query.where,{id:42,sessionId:7,role:'assistant',sequence:{lt:1000},OR:[{contentType:null},{NOT:{contentType:{startsWith:'process_'}}}]})
})
