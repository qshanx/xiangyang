import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { dialogueProgress, validateDialogueTurn } from '../src/student/wrong-question-dialogue-practice'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
const ask = { hintProvided:false, target:'核对中间项', reply:'检验刚才的符号问题。', decision:'ask', reason:'辨别反例', assessment:null, question:{responseMode:'open',prompt:'$x^2-8x+9$ 是否等于 $(x-3)^2$？说明理由。',answer:'不等于',rubric:'展开后中间项为 -6x，与 -8x 不同'} }
test('错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步', async () => {
 let request:any
 const message='x=63。两边除以3得x-2=61，再两边减去-2。'
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]}} as any,
  {} as any,{complete:async(r:any)=>{request=r;return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict:'incorrect',quote:'x-2=61',feedback:'18÷3应为6；减去-2等价于加2，这一步合法。'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.dialoguePracticeTurn({intent:'submit_answer',message,practice:{status:'active',target:'等式变形',rounds:[{id:'equation',closed:false,hinted:false,responses:[],question:{responseMode:'open',prompt:'解方程3(x-2)=18。',answer:'x=8',rubric:'代回成立'}}]}})
 assert.match(request.messages[0].content,/先依据完整题干独立求解/)
 assert.match(request.messages[0].content,/最终答案与每个中间步骤分别核验/)
 assert.match(request.messages[0].content,/减去负数等价于加上它的相反数/)
 assert.equal(JSON.parse(request.messages.at(-1).content).studentAnswer,message)
 assert.doesNotMatch(JSON.stringify(request.messages),/"answer":"x=8"/)
})
test('提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题',async()=>{
 let request:any
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{request=r;return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'中间项不同',feedback:'判断正确。'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.dialoguePracticeTurn({intent:'submit_answer',message:'中间项不同',messages:[{role:'user',content:'上一题的答案'}],practice:{status:'active',target:'核对中间项',rounds:[{id:'current-2',closed:false,hinted:false,responses:[],question:ask.question as any}]}})
 const turn=JSON.parse(request.messages.at(-1).content)
 assert.equal(turn.currentQuestion.id,'current-2');assert.equal(turn.currentQuestion.prompt,ask.question.prompt)
 assert.equal(turn.studentAnswer,'中间项不同');assert.equal(turn.intent,'submit_answer')
 assert.equal(turn.currentQuestion.answer,undefined)
 assert.match(request.messages[0].content,/currentQuestion/)
})
test('生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题',async()=>{
 let calls=0
 const payload={...ask,decision:'explain',assessment:{verdict:'correct',quote:'不相等',feedback:'中间项不同。'},question:{...ask.question,options:[]}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify(payload)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'submit_answer',message:'不相等',practice:{status:'active',target:'核对中间项',rounds:[{id:'one',closed:false,hinted:false,responses:[],question:ask.question as any}]}})
 assert.equal(result.assessment?.verdict,'correct');assert.equal(result.question,null);assert.equal(calls,1)
})
test('开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据',async()=>{
 let request:any
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{request=r;return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'对边不相等',feedback:'因此不是矩形。'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.dialoguePracticeTurn({intent:'submit_answer',message:'对边不相等',practice:{status:'active',target:'矩形判定',rounds:[{id:'one',closed:false,hinted:false,responses:[],question:{...ask.question,responseMode:'open',answer:'错误参考：矩形对边不需要相等',rubric:'错误判分依据'}}]}})
 assert.doesNotMatch(JSON.stringify(request.messages),/错误参考|错误判分依据/)
 assert.match(request.messages[0].content,/独立解答/)
})
for (const fenced of [false, true]) test(`生产首题含 options 数组时保留完整协议对象（fenced=${fenced}）`, async () => {
 let calls=0
 const payload={...ask,question:{...ask.question,options:[]}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;const content=JSON.stringify(payload);return {content:fenced?'```json\n'+content+'\n```':content}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}})
 assert.equal(result.decision,'ask');assert.equal(result.question?.prompt,payload.question.prompt)
 assert.equal(calls,1,'完整 JSON 不应进入修复重试')
})
test('几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段',async()=>{
 const requests:any[]=[]
 const invalid={...ask,question:{...ask.question,options:[],prompt:'如图，判断两条边是否相等。',requiresDiagram:true,diagram:{type:'geometry',points:[{id:'A',label:'A',x:20,y:20},{id:'B',label:'B',x:80,y:20},{id:'F',label:'F',x:110,y:20}],segments:[{from:'A',to:'B'},{from:'B',to:'F'}]}}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);return {content:JSON.stringify(requests.length===1?invalid:ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}})
 assert.match(requests[1].messages.at(-1).content,/练习图形无效/)
 assert.match(requests[1].messages.at(-1).content,/不依赖示意图/)
})
test('开始动作收到合法 JSON 但只有解释时必须修复出题', async () => {
 let calls=0
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>({content:JSON.stringify(++calls===1?{...ask,decision:'explain',question:null}:ask)})} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}})
 assert.equal(calls,2)
 assert.equal(result.question?.prompt,ask.question.prompt)
})
test('换题重复历史题干时给模型明确反馈并修复成新题，保留历史', async () => {
 const requests:any[]=[]
 const practice:any={status:'active',target:'核对中间项',rounds:[{id:'old',closed:true,hinted:false,responses:[],question:ask.question}]}
 const before=structuredClone(practice)
 const fresh={...ask,question:{...ask.question,prompt:'$x^2+6x+9$ 是否等于 $(x-3)^2$？说明理由。'}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);return {content:JSON.stringify(requests.length===1?{...ask,question:{...ask.question,prompt:' '+ask.question.prompt.replace(/x/g,'X')+' '}}:fresh)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'replace_without_assessment',message:'换一道',practice})
 assert.equal(requests.length,2,'重复题应进入一次有界修复，而非直接交给保存层报错')
 assert.equal(result.question?.prompt,fresh.question.prompt)
 assert.match(requests[1].messages.at(-1).content,/重复.*历史|历史.*重复/)
 assert.deepEqual(practice,before)
})
test('已有一次独立正确时换题返回选择题必须修复为开放题', async () => {
 const requests:any[]=[]
 const choice={...ask,question:{...ask.question,responseMode:'choice',prompt:'$x^2+6x+9$ 的分解结果是什么？',answer:'A',options:[{label:'A',content:'$(x+3)^2$'},{label:'B',content:'$(x-3)^2$'}]}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);return {content:JSON.stringify(requests.length===1?choice:ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'replace_without_assessment',message:'换一道',progress:{correctStreak:1},practice:{status:'active',target:'核对中间项',rounds:[]}})
 assert.equal(requests.length,2)
 assert.equal(result.question?.responseMode,'open')
 assert.match(requests[1].messages.at(-1).content,/开放作答/)
})
test('换题连续重复时有界失败，不返回重复题或改变历史', async () => {
 let calls=0
 const practice:any={status:'active',target:'核对中间项',rounds:[{id:'old',closed:true,hinted:false,responses:[],question:ask.question}]}
 const before=structuredClone(practice)
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify(ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await assert.rejects(()=>service.dialoguePracticeTurn({intent:'replace_without_assessment',message:'换一道',practice}))
 assert.equal(calls,2)
 assert.deepEqual(practice,before)
})
test('对话变式保存有效几何图，拒绝缺图和引用不存在的点',async()=>{
 const ai:any=Object.create(StudentWrongQuestionAiAnalysisService.prototype)
 const diagram={type:'geometry',points:[{id:'A',label:'A',x:20,y:20},{id:'B',label:'B',x:20,y:80},{id:'C',label:'C',x:80,y:80}],segments:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'A'}]}
 let value:any={...ask,question:{...ask.question,prompt:'如图，写出三角形的三条边。',requiresDiagram:true,diagram}}
 ai.learningJsonMessages=async(_name:any,_prompt:any,_messages:any,validate:any)=>validate(value)
 const context={message:'开始练习',practice:{status:'active',target:'',rounds:[]}}
 const result=await ai.dialoguePracticeTurn(context);assert.equal(result.question.diagram.points.length,3)
 value={...value,question:{...value.question,diagram:null}};await assert.rejects(()=>ai.dialoguePracticeTurn(context))
 value={...value,question:{...value.question,diagram:{...diagram,segments:[{from:'A',to:'Z'}]}}};await assert.rejects(()=>ai.dialoguePracticeTurn(context))
})
test('进入变式时合法 JSON 漏题目会按当前练习协议修复一次', async () => {
 const calls: any[] = []
 const service = new StudentWrongQuestionAiAnalysisService(
  { aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'deepseek-flash' }] }, $executeRaw: async () => undefined } as any,
  {} as any,
  { complete: async (request: any) => {
   calls.push(request)
   return { content: JSON.stringify(calls.length === 1 ? { ...ask, question: null } : ask) }
  } } as any,
  { resolve: () => 'coach-deepseek' } as any,
 )
 const result = await service.dialoguePracticeTurn({ message: '开始练习', practice: { status: 'active', target: '', rounds: [] } })
 assert.equal(calls.length, 2)
 assert.equal(result.question?.prompt, ask.question.prompt)
 assert.match(calls[1].messages.at(-1).content, /当前错题练习动作的必要字段/)
})
test('练习协议连续两次不完整时只修复一次且不写入题目', async () => {
 let calls = 0
 const service = new StudentWrongQuestionAiAnalysisService(
  { aiModel: { findMany: async () => [{ id: 1, provider: 'deepseek', modelCode: 'deepseek-flash' }] }, $executeRaw: async () => undefined } as any,
  {} as any,
  { complete: async () => ({ content: JSON.stringify({ ...ask, question: null, reply: `第 ${++calls} 次` }) }) } as any,
  { resolve: () => 'coach-deepseek' } as any,
 )
 await assert.rejects(
  () => service.dialoguePracticeTurn({ message: '开始练习', practice: { status: 'active', target: '', rounds: [] } }),
  (error: any) => error.getResponse().errors.failure === 'dialogue_invalid_payload',
 )
 assert.equal(calls, 2)
})
function fixture() {
 const row:any = {id:7,userId:8,coachingState:{version:0,phase:'guide',messages:[{role:'user',content:'我以为只看首尾平方就行'}]},userAnswer:'B',correctAnswer:'A',question:{title:'分解因式',type:'single_choice',options:[],knowledgePoints:[],subject:{name:'数学'}}}
 let failure=false, response:any=ask;const calls:any[]=[]
 const prisma:any = {wrongQuestion:{findFirst:async({where}:any)=>where.id===7&&where.userId===8?structuredClone(row):null,updateMany:async({where,data}:any)=>{if(JSON.stringify(row.coachingState)!==JSON.stringify(where.coachingState.equals))return {count:0};Object.assign(row,structuredClone(data));return {count:1}}},studentWrongQuestionSourceImage:{findFirst:async()=>null},studentUploadedWrongQuestionTrainingSet:{findFirst:async()=>null}}
 const images:any[]=[]
 prisma.wrongQuestionCoachingImage={create:async({data}:any)=>{const image={id:images.length+1,...data};images.push(image);return image},findFirst:async({where}:any)=>images.find(image=>image.id===where.id&&image.wrongQuestionId===where.wrongQuestionId)}
 prisma.$transaction=async(run:any)=>run(prisma)
 const ai:any={readCoachingImage:async()=>({transcription:'学生手写步骤',reply:'请确认识别内容。'}),dialoguePracticeTurn:async(context:any)=>{calls.push(context);assert.ok(row.coachingState.dialoguePending);if(failure)throw new Error('model failed');return validateDialogueTurn(response,context.message,context.practice.rounds.at(-1))}}
 ai.discussLearning=async(context:any)=>{calls.push(context);if(failure)throw new Error('model failed');return {reply:'请结合刚才的解题，说说下次怎样检查。'}}
 const service=new StudentUploadedWrongQuestionService(prisma,ai)
 const command=(action:string,message='',version=row.coachingState.version,requestId=`request-${calls.length}-${version}`)=>service.learningAction(8,7,{action,message,version,requestId})
 return {row,service,calls,command,setResponse(value:any){response=value},fail(value:boolean){failure=value}}
}
test('暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估',async()=>{
 const f=fixture();await f.command('dialogue_start')
 const text='AB=DF，我准备证明两个三角形全等。'
 const paused=await f.command('dialogue_pause',text)
 assert.equal(paused.dialoguePractice?.draftAnswer,text)
 const resumed=await f.command('dialogue_resume')
 assert.equal(resumed.dialoguePractice?.draftAnswer,text)
 assert.equal(f.calls.length,1)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,0)
})
test('用此前原话出题，答案私有，刷新暂停继续不改变变式',async()=>{
 const f=fixture();const first=await f.command('dialogue_start')
 assert.match(JSON.stringify(f.calls[0].messages),/只看首尾平方/)
 assert.equal(first.dialoguePractice?.rounds.length,1);assert.doesNotMatch(JSON.stringify(first),/rubric|展开后中间项/)
 assert.equal(first.phase,'guide');assert.equal(f.row.isMastered,undefined)
 assert.deepEqual((await f.service.coaching(8,7)).dialoguePractice,first.dialoguePractice)
 await f.command('dialogue_pause');assert.equal(f.calls.length,1)
 assert.equal((await f.command('dialogue_resume')).dialoguePractice?.status,'active');assert.equal(f.calls.length,1)
 await assert.rejects(()=>f.service.coaching(9,7))
})
test('失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝',async()=>{
 const f=fixture();await f.command('dialogue_start');f.fail(true)
 await assert.rejects(()=>f.command('chat','不相等',1,'answer-0001'))
 assert.equal((await f.service.coaching(8,7)).dialoguePending?.message,'不相等')
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,0)
 await assert.rejects(()=>f.command('chat','换答案',1,'answer-0001'));await assert.rejects(()=>f.command('chat','不相等',0,'answer-0002'))
 f.fail(false);f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'unclear',quote:'不相等',feedback:'请检查中间项。'}})
 const result=await f.command('chat','不相等',1,'answer-0001');assert.equal(result.dialoguePending,undefined)
 const count=f.calls.length;await f.command('chat','不相等',1,'answer-0001');assert.equal(f.calls.length,count)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,1)
})
test('一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题',async()=>{
 const f=fixture();await f.command('dialogue_start')
 f.setResponse({...ask,question:{...ask.question,prompt:'请解释加号公式的中间项。'},assessment:{verdict:'correct',quote:'中间项不同',feedback:'正确。'}})
 let result=await f.command('chat','中间项不同');assert.equal(result.dialoguePractice?.status,'active');assert.equal(result.dialoguePractice?.progress.correctStreak,1)
 f.setResponse({...ask,assessment:{verdict:'correct',quote:'两数乘积的两倍',feedback:'正确。'}})
 result=await f.command('chat','两数乘积的两倍');assert.equal(result.dialoguePractice?.status,'complete');assert.equal(result.dialoguePractice?.endReason,'passed');assert.equal(result.dialoguePractice?.rounds.length,2)
 assert.equal(result.phase,'guide');assert.equal(f.row.correctionStatus,undefined)
})
test('错误引用及无当前题评估拒绝',()=>{
 const value={...ask,decision:'finish',question:null,assessment:{verdict:'correct',quote:'中间项不同',feedback:'正确'}}
 assert.throws(()=>validateDialogueTurn(value,'不知道',{closed:false,hinted:false} as any))
 assert.throws(()=>validateDialogueTurn(value,'中间项不同'))
})
test('取消不提交题目，保留可恢复请求',async()=>{
 const f=fixture();const cancel=new AbortController();cancel.abort()
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_start',message:'练一下',requestId:'cancel-0001',version:0},{signal:cancel.signal,onDelta:()=>{}}))
 assert.equal(f.calls.length,0);assert.ok(f.row.coachingState.dialoguePending);assert.equal(f.row.coachingState.dialoguePractice,undefined)
})

test('评估失败后可暂停，保留未评估回答，恢复后能重新提交',async()=>{
 const f=fixture();await f.command('dialogue_start');f.fail(true)
 await assert.rejects(()=>f.command('chat','尚未评估的回答',1,'failed-0001'))
 const paused=await f.command('dialogue_pause','',1,'pause-0001')
 assert.equal(paused.dialoguePending,undefined);assert.equal(paused.dialoguePractice?.status,'paused')
 assert.equal(paused.dialoguePractice?.draftAnswer,'尚未评估的回答')
 assert.equal(paused.dialoguePractice?.rounds[0].responses.length,0)
 f.fail(false);const resumed=await f.command('dialogue_resume');assert.equal(resumed.dialoguePractice?.draftAnswer,'尚未评估的回答')
})


test('停止规则按不同题计数：三错、五题上限、提示/追问及重试',()=>{
 const state:any={status:'active',target:'公式',rounds:[]}
 const add=(verdict:string,independent=true)=>state.rounds.push({responses:[{verdict,independent}],hinted:false})
 add('incorrect');add('incorrect');add('incorrect');assert.equal(dialogueProgress(state).stop,'needs_review')
 state.rounds=[];for(const v of ['correct','incorrect','correct','incorrect','correct'])add(v)
 assert.deepEqual(dialogueProgress(state),{correctStreak:1,incorrectStreak:0,assessed:5,stop:'needs_review'})
 state.rounds=[];add('correct');state.rounds.push({responses:[],hinted:false});assert.equal(dialogueProgress(state).correctStreak,1)
 state.rounds[1].hinted=true;assert.equal(dialogueProgress(state).correctStreak,0)
 state.rounds[1].responses.push({verdict:'correct',independent:false});assert.equal(dialogueProgress(state).correctStreak,0)
 state.rounds[1].responses.push({verdict:'correct',independent:true});assert.equal(dialogueProgress(state).assessed,2);assert.equal(dialogueProgress(state).correctStreak,0)
 state.sessionStart=2;add('correct');assert.equal(dialogueProgress(state).correctStreak,1);assert.equal(dialogueProgress(state).assessed,1)
})

test('第五题满足两连对优先记通过',()=>{
 const state:any={rounds:['incorrect','correct','incorrect','correct','correct'].map(verdict=>({responses:[{verdict,independent:true}]}))}
 assert.equal(dialogueProgress(state).stop,'passed')
})

test('模型提前建议结束不能代替后端标准，暂停恢复保留一次正确',async()=>{
 const f=fixture();await f.command('dialogue_start')
 f.setResponse({...ask,decision:'finish',question:null,assessment:{verdict:'correct',quote:'中间项不同',feedback:'判断正确。'}})
 let result=await f.command('chat','中间项不同');assert.equal(result.dialoguePractice?.status,'active');assert.equal(result.dialoguePractice?.canContinue,true)
 await f.command('dialogue_pause');result=await f.command('dialogue_resume');assert.equal(result.dialoguePractice?.progress.correctStreak,1)
})

test('三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史',async()=>{
 for (const verdicts of [['incorrect','incorrect','incorrect'],['correct','incorrect','correct','incorrect','correct']]) {
  const f=fixture();await f.command('dialogue_start')
  for (const [i,verdict] of verdicts.entries()) {
   f.setResponse({...ask,question:{...ask.question,prompt:`新角度 ${i}`},assessment:{verdict,quote:'我的回答',feedback:'本题反馈。'}})
   await f.command('chat','我的回答')
  }
  let result=await f.service.coaching(8,7);assert.equal(result.dialoguePractice?.endReason,'needs_review')
  assert.equal(result.dialoguePractice?.rounds.length,verdicts.length)
  f.setResponse({...ask,question:{...ask.question,prompt:'重新开始的检验'}})
  result=await f.command('dialogue_start');assert.equal(result.dialoguePractice?.progress.assessed,0)
  assert.equal(result.dialoguePractice?.rounds.length,verdicts.length+1)
 }
})

test('正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项',async()=>{
 const f=fixture();await f.command('dialogue_start')
 f.setResponse({...ask,hintProvided:true,question:{...ask.question,prompt:'请选择',responseMode:'choice'},assessment:{verdict:'correct',quote:'中间项不同',feedback:'正确，展开可核验。'}})
 await assert.rejects(()=>f.command('chat','中间项不同',1,'open-only-0001'))
 f.setResponse({...ask,hintProvided:false,question:{...ask.question,prompt:'请写出理由'},assessment:{verdict:'correct',quote:'中间项不同',feedback:'正确，展开可核验。'}})
 const result=await f.command('chat','中间项不同',1,'open-only-0001');assert.equal(result.dialoguePractice?.progress.correctStreak,1)
})

test('同次关键提示后给出的新题答对不算独立正确',async()=>{
 const f=fixture();f.setResponse({...ask,hintProvided:true})
 let result=await f.command('dialogue_start')
 assert.equal(result.dialoguePractice?.rounds[0].hinted,true)
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'不相等',feedback:'答对了。'}})
 result=await f.command('chat','不相等')
 assert.equal(result.dialoguePractice?.progress.correctStreak,0)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses[0].independent,false)
})

test('模型漏报首题方法提示时服务端仍不把答对算独立正确',async()=>{
 const f=fixture();f.setResponse({...ask,hintProvided:false,reply:'思路提示：先看常数项，再检查一次项系数。'})
 let result=await f.command('dialogue_start')
 assert.equal(result.dialoguePractice?.rounds[0].hinted,true)
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'不相等',feedback:'答对了。'}})
 result=await f.command('chat','不相等')
 assert.equal(result.dialoguePractice?.progress.correctStreak,0)
})

test('进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问', async () => {
 const f=fixture()
 const result=await f.service.learningAction(8,7,{action:'navigate',viewPhase:'review',message:'',version:0,requestId:'navigate-0001'})
 assert.equal(result.viewPhase,'review');assert.equal(result.phase,'guide');assert.equal(f.calls.length,1)
 assert.equal(f.calls[0].mode,'review');assert.match(result.messages.at(-1)!.content,/怎样检查/)
 await f.service.learningAction(8,7,{action:'navigate',viewPhase:'review',message:'',version:0,requestId:'navigate-0001'})
 assert.equal(f.calls.length,1)
 assert.equal((await f.service.coaching(8,7)).viewPhase,'review');assert.equal(f.row.isMastered,undefined)
})
test('进入变式自动出题，离开暂停，返回恢复同题',async()=>{
 const f=fixture()
 const navigate=(viewPhase:string)=>f.service.learningAction(8,7,{action:'navigate',viewPhase,message:'',version:f.row.coachingState.version,requestId:`stage-request-${f.row.coachingState.version}`})
 const first=await navigate('practice');assert.equal(first.viewPhase,'practice');assert.equal(first.dialoguePractice?.rounds.length,1)
 assert.equal(f.calls[0].intent,'start_practice')
 await navigate('guide');assert.equal(f.row.coachingState.dialoguePractice.status,'paused')
 const resumed=await navigate('practice');assert.equal(resumed.dialoguePractice?.status,'active');assert.equal(resumed.dialoguePractice?.rounds.length,1)
 assert.equal(f.calls.length,1)
})
test('费曼切入变式生成失败后可留在当前阶段，不创建空练习', async () => {
 const f=fixture()
 f.row.coachingState.viewPhase='explain'
 const enter={action:'navigate',viewPhase:'practice',message:'',version:0,requestId:'enter-practice-0001'}
 f.fail(true)
 await assert.rejects(()=>f.service.learningAction(8,7,enter))
 let pending=await f.service.coaching(8,7)
 assert.equal(pending.viewPhase,'explain')
 assert.equal(pending.dialoguePending?.action,'navigate')
 assert.equal(pending.dialoguePractice,undefined)
 const cancelled=await f.service.learningAction(8,7,{action:'dialogue_cancel',message:'',version:pending.version,requestId:'stay-explain-0001'})
 assert.equal(cancelled.viewPhase,'explain')
 assert.equal(cancelled.dialoguePending,undefined)
 assert.equal(cancelled.dialoguePractice,undefined)
 f.fail(false)
 const entered=await f.service.learningAction(8,7,{...enter,version:cancelled.version,requestId:'enter-practice-0002'})
 assert.equal(entered.viewPhase,'practice')
 assert.equal(entered.dialoguePractice?.rounds.length,1)
})
test('调题保留旧题但不评估，失败重试保留原题',async()=>{
 const f=fixture();await f.command('dialogue_start');f.fail(true)
 await assert.rejects(()=>f.command('dialogue_adjust','简单一点',1,'adjust-0001'))
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].closed,false)
 f.fail(false);f.setResponse({...ask,question:{...ask.question,prompt:'新的基础题'}})
 const result=await f.command('dialogue_adjust','简单一点',1,'adjust-0001')
 assert.equal(result.dialoguePractice?.rounds[0].closed,true)
 assert.equal(result.dialoguePractice?.progress.assessed,0)
 assert.equal(result.dialoguePractice?.rounds.length,2)
})
test('选择题提供结构化选项，答案不泄露，拒绝过期题目提交',async()=>{
 const f=fixture();f.setResponse({...ask,question:{...ask.question,responseMode:'choice',prompt:'选择正确式子',answer:'A',options:[{label:'A',content:'减号'},{label:'B',content:'加号'}]}})
 const first=await f.command('dialogue_start')
 assert.equal(first.dialoguePractice?.rounds[0].options.length,2)
 assert.doesNotMatch(JSON.stringify(first.dialoguePractice),/rubric|"answer":"A"/)
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'stale',message:'A',requestId:'answer-stale',version:1}))
 assert.equal(f.calls.length,1)
})
test('新选择题不能缺选项或重复编号，多选可超过四项',()=>{
 const q={...ask.question,responseMode:'choice',answer:'A'}
 assert.throws(()=>validateDialogueTurn({...ask,question:q},''))
 assert.throws(()=>validateDialogueTurn({...ask,question:{...q,options:[{label:'A',content:'a'},{label:'A',content:'b'}]}},''))
 const options=['A','B','C','D','E'].map(label=>({label,content:label}))
 const result=validateDialogueTurn({...ask,question:{...q,multiple:true,options}},'')
 assert.equal(result.question?.options?.length,5);assert.equal(result.question?.multiple,true)
})

test('客观题按已保存答案核验，重复提交不重复计数',async()=>{
 const f=fixture();f.setResponse({...ask,question:{...ask.question,responseMode:'choice',prompt:'选择',answer:'A',options:[{label:'A',content:'减号'},{label:'B',content:'加号'}]}})
 const first=await f.command('dialogue_start');const questionId=first.dialoguePractice!.rounds[0].id
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'incorrect',quote:'A',feedback:'模型误判'}})
 const body={action:'dialogue_answer',questionId,message:'A',version:1,requestId:'objective-answer'}
 const result=await f.service.learningAction(8,7,body)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].verdict,'correct')
 await f.service.learningAction(8,7,body)
 assert.equal((await f.service.coaching(8,7)).dialoguePractice?.progress.assessed,1)
})

test('解题图片保存后能恢复且不作为独立作答，重复请求幂等',async()=>{
 const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
 const { tmpdir } = await import('node:os')
 const { join } = await import('node:path')
 const dir=await mkdtemp(join(tmpdir(),'coach-image-test-'))
 try {
  const path=join(dir,'test.png');await writeFile(path,Buffer.from([137,80,78,71,13,10,26,10]))
  const f=fixture();await f.command('dialogue_start')
  const file={path,filename:'test.png',originalname:'test.png',mimetype:'image/png',size:8}
  const body={version:'1',requestId:'image-request-1'}
  const result=await f.service.coachingImage(8,7,file,body)
  assert.equal(result.dialoguePractice?.progress.assessed,0)
  assert.equal(result.dialoguePractice?.rounds[0].hinted,true)
  const imageId=result.messages.find(message=>message.imageId)?.imageId!
  assert.ok(imageId);assert.doesNotMatch(JSON.stringify(result),/base64/)
  assert.equal((await f.service.coachingMessageImage(8,7,imageId)).mimeType,'image/png')
  await assert.rejects(()=>f.service.coachingMessageImage(9,7,imageId))
  await f.service.coachingImage(8,7,file,body)
  assert.equal((await f.service.coaching(8,7)).messages.length,result.messages.length)
  await assert.rejects(()=>f.service.coachingImage(9,7,file,body))
 } finally {await rm(dir,{recursive:true,force:true})}
})

test('新版普通对话不作为提交，即使模型给评估也不累计作答',async()=>{
 const f=fixture();await f.command('dialogue_start')
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'incorrect',quote:'我没懂',feedback:'错误'}})
 const result=await f.command('dialogue_chat','我没懂')
 assert.equal(result.dialoguePractice?.progress.assessed,0)
 assert.equal(result.dialoguePractice?.rounds[0].closed,false)
})
