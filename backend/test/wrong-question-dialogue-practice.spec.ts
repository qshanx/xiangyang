import { test, beforeEach } from 'node:test'
import * as assert from 'node:assert/strict'
import { englishPhotoChoices } from './fixtures/photo-practice-first-answer'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { dialogueProgress, publicDialoguePractice, validateDialogueTurn } from '../src/student/wrong-question-dialogue-practice'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { AI_COACH_FEEDBACK_VERIFICATION_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { WrongQuestionDialogueValidationError, dialogueValidationReason } from '../src/student/wrong-question-ai-errors'
import { QuestionCoachingService, canCompleteCoaching, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import type { QuestionCoachingStore } from '../src/student/question-coaching/question-coaching.store'
import { DeepSeekAdapter } from '../src/ai-models/adapters/providers/deepseek.adapter'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { encrypt } from '../src/common/crypto.util'
import { readCoachCard } from '../src/student/wrong-question-card-protocol'
import { syntheticPhotoModel } from './fixtures/photo-agent-official'
const ask = { hintProvided:false, target:'核对中间项', reply:'检验刚才的符号问题。', decision:'ask', reason:'辨别反例', assessment:null, question:{responseMode:'open',prompt:'$x^2-8x+9$ 是否等于 $(x-3)^2$？说明理由。',answer:'不等于',rubric:'展开后中间项为 -6x，与 -8x 不同'} }
test('判断语义：生成的A对B错归一化为公开控件正确错误且不修改输入',()=>{
 const value={...ask,question:{...ask.question,responseMode:'judgment',options:[{label:'A',content:'对'},{label:'B',content:'错'}],answer:'A'}}
 const before=structuredClone(value)
 const result=validateDialogueTurn(value,'').question!
 assert.equal(result.answer,'正确')
 assert.deepEqual(result.options,[{label:'正确',content:'正确'},{label:'错误',content:'错误'}])
 assert.deepEqual(value,before)
})
test('新文本判断题按题面保留理由要求，即使生成元数据缺失或错误', () => {
 const question = { ...ask.question, responseMode: 'judgment', questionType: 'true_false',
  prompt: '判断：任意两个奇整数的和是偶数，并说明理由。', answer: '正确',
  options: [{ label: '正确', content: '正确' }, { label: '错误', content: '错误' }],
 }
 for (const requireReason of [undefined, false]) {
  const result = validateDialogueTurn({ ...ask, question: { ...question, requireReason } }, '').question
  assert.equal(result?.requireReason, true)
 }
 assert.equal(validateDialogueTurn({ ...ask, question: { ...question, prompt: '判断：任意两个奇整数的和是偶数。' } }, '')
  .question?.requireReason, undefined)
})
test('判断语义：颠倒选项顺序仍按明确正文归一化，未知答案不猜测',()=>{
 const question={...ask.question,responseMode:'judgment',options:[{label:'B',content:'错。'},{label:'A',content:'对。'}],answer:'B'}
 assert.equal(validateDialogueTurn({...ask,question},'').question?.answer,'错误')
 assert.throws(()=>validateDialogueTurn({...ask,question:{...question,answer:'C'}},''),WrongQuestionDialogueValidationError)
 assert.ok(readCoachCard({id:'judge',type:'true_false',stem:'判断题'}),'无选项的固定判断协议仍兼容')
})
for(const options of [
 [{label:'A',text:'甲'},{label:'B',text:'乙'}],
 [{label:'A',text:'对'},{label:'B',text:'正确'}],
 [{label:'正确',text:'错'},{label:'错误',text:'对'}],
 [{label:'A',text:'对'},{label:'A',text:'错'}],
])test(`判断语义：共享题卡拒绝未知重复或矛盾判断 ${JSON.stringify(options)}`,()=>{
 assert.equal(readCoachCard({id:'judgment',type:'true_false',stem:'判断句子是否正确。',options}),undefined)
 assert.throws(()=>validateDialogueTurn({...ask,question:{...ask.question,responseMode:'judgment',options:options.map(option=>({label:option.label,content:option.text})),answer:options[0].label}},''),WrongQuestionDialogueValidationError)
})
for(const explicitType of [false,true])for(const requireReason of [false,true])for(const selected of ['正确','A'])test(`判断语义：历史对错选项正常提交与理由唯一收据 (type=${explicitType},reason=${requireReason},answer=${selected})`,async()=>{
 const f=fixture()
 const prompt = '判断：两个奇整数的和是偶整数。'
 const question:any={...ask.question,prompt,responseMode:'judgment',options:[{label:'A',content:'对'},{label:'B',content:'错'}],answer:'A',requireReason,...(explicitType?{questionType:'true_false'}:{})}
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:'判断',rounds:[{id:'historical-judgment',question:structuredClone(question),closed:false,hinted:false,responses:[]}]}
 const message=requireReason?JSON.stringify({answers:[{id:'answer',value:selected}],reason:'因为题目条件满足，所以判断为正确。'}):selected
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:requireReason?'因为题目条件满足':selected,feedback:'判断与依据正确。'}})
 const body={action:'dialogue_answer',questionId:'historical-judgment',message,version:1,requestId:'historical-judgment-answer'}
 const result=await f.service.learningAction(8,7,body)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].verdict,'correct')
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].answer,message)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses[0].independent,true)
 assert.equal(canCompleteCoaching(f.row.coachingState),true)
 assert.deepEqual(f.row.coachingState.dialoguePractice.rounds[0].question,question,'历史题面不被归一化回写')
 assert.deepEqual(await f.service.learningAction(8,7,body),result)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,1)
 assert.equal(f.row.coachingState.learningRequests.filter((receipt:any)=>receipt.requestId===body.requestId).length,1)
 assert.equal(f.calls.length,1)
})
for(const outcome of ['incorrect','unclear','wrong_selection'])test(`判断语义：必需理由或错选 ${outcome} 不被提升为正确`,async()=>{
 const f=fixture(),selected=outcome==='wrong_selection'?'错误':'正确'
 const question:any={...ask.question,responseMode:'judgment',questionType:'true_false',options:[{label:'B',content:'错'},{label:'A',content:'对'}],answer:'A',requireReason:true}
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:'判断',rounds:[{id:'reason-judge',question,closed:false,hinted:false,responses:[]}]}
 const message=JSON.stringify({answers:[{id:'answer',value:selected}],reason:'我提供的判断理由需要核验。'})
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:outcome==='wrong_selection'?'correct':outcome,quote:'我提供的判断理由',feedback:'仍需检查理由。'}})
 const result=await f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'reason-judge',message,version:1,requestId:'reason-judge-answer'})
 assert.equal(result.dialoguePractice!.rounds[0].responses[0].verdict,outcome==='wrong_selection'?'incorrect':outcome)
 assert.equal(result.dialoguePractice!.rounds[0].closed,outcome!=='unclear')
 assert.equal(canCompleteCoaching(f.row.coachingState),false)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses[0].answer,message)
})
test('判断语义：未知历史判断不核对或制造收据，保留原题可换练习',async()=>{
 const f=fixture()
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:'判断',rounds:[{id:'bad-historical',question:{...ask.question,responseMode:'judgment',questionType:'true_false',options:[{label:'A',content:'甲'},{label:'B',content:'乙'}],answer:'A'},closed:false,hinted:false,responses:[]}]}
 const before=structuredClone(f.row.coachingState)
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'bad-historical',message:'正确',version:1,requestId:'bad-history-answer'}),/继续讨论或换一道练习/)
 assert.deepEqual(f.row.coachingState,before)
 assert.equal(f.calls.length,0)
})
for(const responseMode of ['open','choice','judgment'] as const)for(const questionType of ['single_choice','multiple_choice','true_false','fill_blank'] as const){
 const expectedMode=questionType==='fill_blank'?'open':questionType==='true_false'?'judgment':'choice'
 test(`题型一致性：${responseMode}/${questionType} ${responseMode===expectedMode?'保留可作答字段':'拒绝矛盾'}`,()=>{
  const question={...ask.question,responseMode,questionType,answer:questionType==='true_false'?'正确':'A',options:questionType==='true_false'?[{label:'正确',content:'正确'},{label:'错误',content:'错误'}]:[{label:'A',content:'甲'},{label:'B',content:'乙'}],...(questionType==='multiple_choice'?{multiple:true}:{}),...(questionType==='fill_blank'?{blanks:[{id:'blank-1'}]}:{})}
  if(responseMode!==expectedMode){
   assert.throws(()=>validateDialogueTurn({...ask,question},''),WrongQuestionDialogueValidationError)
   return
  }
  const result=validateDialogueTurn({...ask,question},'').question!
  assert.equal(result.responseMode,responseMode)
  assert.equal(result.questionType,questionType)
  if(responseMode!=='open')assert.deepEqual(result.options,question.options)
  else assert.deepEqual(result.blanks,question.blanks)
 })
}
for(const questionType of ['single_choice','multiple_choice'] as const)test(`题型一致性：${questionType} 拒绝显式矛盾multiple标记`,()=>{
 const question={...ask.question,responseMode:'choice',questionType,multiple:questionType==='single_choice',answer:'A',options:[{label:'A',content:'甲'},{label:'B',content:'乙'}]}
 assert.throws(()=>validateDialogueTurn({...ask,question},''),WrongQuestionDialogueValidationError)
})
test('题型一致性：显式多选未给旧multiple标记时派生一致可作答字段',()=>{
 const question={...ask.question,responseMode:'choice',questionType:'multiple_choice',answer:'A,B',options:[{label:'A',content:'甲'},{label:'B',content:'乙'}]}
 const result=validateDialogueTurn({...ask,question},'').question!
 assert.equal(result.multiple,true)
 assert.deepEqual(result.options,question.options)
 assert.equal(result.answer,'A,B')
})
test('题型一致性：旧无显式题型仍兼容，非ask忽略矛盾题目',()=>{
 for(const responseMode of ['open','choice','judgment'] as const){
  const question={...ask.question,responseMode,answer:'A',options:responseMode==='judgment'?[{label:'A',content:'对'},{label:'B',content:'错'}]:[{label:'A',content:'甲'},{label:'B',content:'乙'}]}
  const result=validateDialogueTurn({...ask,question},'').question!
  assert.equal(result.responseMode,responseMode)
  assert.equal(result.questionType,responseMode==='choice'?'single_choice':responseMode==='judgment'?'true_false':undefined)
 }
 const question={...ask.question,responseMode:'open',questionType:'single_choice',answer:'A',options:[{label:'A',content:'甲'},{label:'B',content:'乙'}]}
 const current:any={id:'current',closed:false,hinted:false,responses:[],question:ask.question}
 for(const decision of ['explain','finish'])assert.equal(validateDialogueTurn({...ask,decision,question,assessment:{verdict:'correct',quote:'不相等',feedback:'判断正确。'}},'不相等',current).question,null)
})
for(const defect of ['type','judgment'])for(const repairFails of [false,true])test(`${defect==='type'?'题型一致性':'判断语义'}：真实生成${repairFails?'连续矛盾有界安全回退':'一次修复并保存可作答题卡'}`,async()=>{
 process.env.ENCRYPTION_KEY ||= 'dialogue-type-test-key-32-characters'
 const requests:any[]=[]
 const target={kind:'photo-session' as const,id:'type-consistency'}
 const question={...ask.question,responseMode:defect==='type'?'choice':'judgment',questionType:defect==='type'?'single_choice':'true_false',prompt:defect==='type'?'选择 $1+1$ 的结果。':'判断 $1+1=2$ 是否正确，并说明理由。',answer:'A',options:defect==='type'?[{label:'A',content:'2'},{label:'B',content:'3'}]:[{label:'A',content:'对'},{label:'B',content:'错'}],multiple:false,requireReason:defect==='judgment'}
 const model={id:1,provider:'deepseek',modelCode:'deepseek-flash',apiEndpoint:'https://api.deepseek.com/v1/chat/completions',isActive:1,encryptedApiKey:encrypt('synthetic-type-protocol')}
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[model]},$executeRaw:async()=>undefined} as any,{get:()=>new DeepSeekAdapter()} as any,{} as any,ChatGatewayRouting.disabled(),async(_url,init)=>{
   requests.push(JSON.parse(init!.body as string))
   const invalid=requests.length===1||repairFails
   const generated=defect==='type'?{...question,responseMode:invalid?'open':'choice'}:{...question,options:invalid?[{label:'A',content:'甲'},{label:'B',content:'乙'}]:question.options}
   const independent=requests.at(-1).messages[0].content.includes('不使用出题者参考答案')
   const payload=independent
    ? {optionChecks:[{label:'A',correct:true},{label:'B',correct:false}],explanation:'1加1等于2。'}
    : requests.length>2?{...ask,decision:'explain',question:null,verifiedAnswers:['正确'],explanation:'1加1等于2。',assessment:{verdict:'correct',quote:'1加1等于2',feedback:'判断与理由正确。'}}:{...ask,question:generated}
   return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(payload)}}]}),{status:200})
  },
 )
 let state:any=newCoaching()
 const store:QuestionCoachingStore={
  async load(userId,requested){assert.equal(userId,8);assert.deepEqual(requested,target);return {id:target.id,userId,target,coachingState:structuredClone(state),question:{title:'计算 $1+1$',options:[],knowledgePoints:[]},userAnswer:'3',correctAnswer:'2',difficulty:null,hasSourceImage:false,readConversation:async()=>null,readTraining:async()=>null,readHistory:async()=>[]}},
  async compareAndSwap(userId,requested,expected,next){assert.equal(userId,8);assert.deepEqual(requested,target);assert.deepEqual(state,expected);state=JSON.parse(JSON.stringify(next));return structuredClone(state)},
  async saveImageAndState(){throw new Error('unused')},async readImage(){throw new Error('unused')},async readSourceImage(){throw new Error('unused')},
 }
 const service=new QuestionCoachingService(store,coach)
 const command={action:'navigate',viewPhase:'practice',message:defect==='type'?'请出单选题':'请出判断题',version:0,requestId:'type-start-0001'}
 const snapshot=await service.learningAction(8,target,command)
 const generationVerified=!repairFails&&defect==='type'
 assert.equal(requests.length,generationVerified?3:2)
 assert.equal(requests.filter(request=>!request.messages[0].content.includes('不使用出题者参考答案')).length,2,'初稿加一次内部修复，无第三次生成')
 if(generationVerified) assert.deepEqual(JSON.parse(requests[2].messages.at(-1).content),{prompt:question.prompt,options:question.options})
 assert.match(requests[1].messages.at(-1).content,defect==='type'?/本次校验原因码：question\.type_mode\.mismatch/:/本次校验原因码：payload\.invalid/)
 assert.equal(snapshot.dialoguePending,undefined)
 assert.equal(snapshot.canComplete,false)
 assert.deepEqual(await service.learningAction(8,target,command),snapshot)
 assert.equal(requests.length,generationVerified?3:2,'同request恢复不重复生成或核验')
 assert.deepEqual(await service.coaching(8,target),snapshot)
 if(repairFails){
  assert.equal(snapshot.dialoguePractice?.rounds.length,0)
  assert.match(snapshot.messages.at(-1)!.content,/继续和教练讨论.*换一道练习/)
  assert.doesNotMatch(JSON.stringify(snapshot),/type_mode|AI_COACH_QUESTION|重新生成题卡/)
  return
 }
 const round=snapshot.dialoguePractice!.rounds[0]
 assert.equal(round.responseMode,question.responseMode);assert.equal(round.questionType,question.questionType)
 assert.deepEqual(round.options,defect==='type'?question.options:[{label:'正确',content:'正确'},{label:'错误',content:'错误'}])
 const message=defect==='type'?'A':JSON.stringify({answers:[{id:'answer',value:'正确'}],reason:'1加1等于2，所以该判断正确。'})
 const answer={action:'dialogue_answer',questionId:round.id,message,version:snapshot.version,requestId:'type-answer-0001'}
 const submitted=await service.learningAction(8,target,answer)
 assert.equal(submitted.canComplete,true)
 assert.deepEqual(submitted.dialoguePractice!.rounds[0].responses,[{answer:message,verdict:'correct',feedback:defect==='type'?'选对了。1加1等于2。':'判断与理由正确。',requestId:answer.requestId}])
 assert.equal(state.dialoguePractice.rounds[0].responses[0].independent,true)
 assert.equal(state.learningRequests.filter((receipt:any)=>receipt.requestId===answer.requestId).length,1)
 assert.equal(requests.length,3,'题卡保存后合法选项可正常提交核对')
 assert.deepEqual(await service.learningAction(8,target,answer),submitted)
 assert.equal(requests.length,3)
})
test('photo card reason protocol gives every structured type an explicit flag and consistent judgment examples', async () => {
 let request:any
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{request=r;return {content:JSON.stringify(ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习，请出开放解释题',practice:{status:'active',target:'',rounds:[]}})
 const prompt=request.messages[0].content as string
 assert.match(prompt,/requireReason 是 single_choice、multiple_choice、true_false、fill_blank 四种结构化题卡的共同字段/)
 assert.match(prompt,/题干要求说明理由时设为 true，不需要理由时设为 false/)
 assert.match(prompt,/不把理由要求加到所有判断题/)
 for (const [label, requireReason] of [['需要理由',true],['不需要理由',false]] as const) {
  const line=prompt.split('\n').find(line=>line.startsWith(`判断题（${label}）question 示例：`))
  assert.ok(line,`missing ${label} example`)
  const question=JSON.parse(line.slice(line.indexOf('：')+1))
  assert.equal(question.questionType,'true_false')
  assert.equal(question.requireReason,requireReason)
  if(requireReason) assert.match(question.prompt,/说明理由/)
  else assert.doesNotMatch(question.prompt,/说明理由/)
  assert.equal(validateDialogueTurn({...ask,question},'').question?.requireReason,requireReason)
 }
 const schemaLine=prompt.split('\n').find(line=>line.startsWith('只返回 JSON：'))!
 const schema=JSON.parse(schemaLine.slice('只返回 JSON：'.length).replace(/。$/,''))
 assert.equal(schema.question.questionType,'fill_blank')
 assert.deepEqual(schema.question.blanks,[{id:'blank-1',label:'第1空',placeholder:'请输入答案'}])
 assert.equal(schema.question.requireReason,false)
 assert.equal(validateDialogueTurn({...schema,decision:'ask',assessment:null},'').question?.requireReason,false)
})
for (const requireReason of [true,false]) test(`photo card reason protocol preserves explicit judgment flag through parsing and snapshot (${requireReason})`, () => {
 const question={responseMode:'judgment',questionType:'true_false',prompt:requireReason?'判断 $1+1=2$ 是否正确，并说明理由。':'判断 $1+1=2$ 是否正确。',answer:'正确',rubric:'按加法计算',options:[{label:'正确',content:'正确'},{label:'错误',content:'错误'}],requireReason}
 const turn=validateDialogueTurn({...ask,question},'')
 assert.equal(turn.question?.requireReason,requireReason)
 const snapshot=publicDialoguePractice({status:'active',target:'判断',rounds:[{id:'judgment-1',question:turn.question!,hinted:false,closed:false,responses:[]}]})!
 assert.equal(snapshot.rounds[0].requireReason,requireReason)
 const legacyFlag=validateDialogueTurn({...ask,question:{...question,requireReason:undefined}},'').question?.requireReason
 assert.equal(legacyFlag,requireReason ? true : undefined,'the stem supplies a missing flag only for an explicit reason instruction')
})
// Keep unrelated protocol fixtures on their existing open-card path.
beforeEach(t => { if ('mock' in t) t.mock.method(Math,'random',()=>0.9) })
test('按需题卡随机建议单选或填空，不跟随原题类型；普通追问不出题', async t => {
 const requests:any[]=[]
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{
   requests.push(r)
   const reference=JSON.parse(r.messages.find((item:any)=>item.role==='user').content)
   const choice=reference.suggestedQuestionFormat==='single_choice'
   return {content:JSON.stringify({...ask,question:choice?{responseMode:'choice',prompt:'2+3=（ ）',answer:'A',rubric:'加法',multiple:false,options:[{label:'A',content:'5'},{label:'B',content:'6'}]}:{questionType:'fill_blank',responseMode:'open',prompt:'2+3=（ ）',answer:'5',rubric:'加法',options:[]}})}
  }} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const random=t.mock.method(Math,'random',()=>0.1)
 const context={intent:'start_practice',message:'开始练习',question:{type:'single_choice'},practice:{status:'active' as const,target:'',rounds:[]}}
 assert.equal((await service.dialoguePracticeTurn(context)).question?.responseMode,'choice')
 random.mock.mockImplementation(()=>0.9)
 assert.equal((await service.dialoguePracticeTurn(context)).question?.responseMode,'open')
 random.mock.mockImplementation(()=>0.1)
 assert.equal((await service.dialoguePracticeTurn({...context,progress:{correctStreak:1}})).question?.responseMode,'open')
 const followup=await service.dialoguePracticeTurn({...context,intent:'conversation',message:'为什么中间项是正号？'})
 assert.equal(followup.question,null);assert.equal(followup.assessment,null)
 assert.deepEqual(requests.map(request=>JSON.parse(request.messages.find((item:any)=>item.role==='user').content).suggestedQuestionFormat),['single_choice','fill_blank','fill_blank',undefined])
})
for(const selected of ['choice','open'] as const) test(`默认新题必须采用随机选定的${selected}题型，模型偏离时沿用一次修复`,async t=>{
 t.mock.method(Math,'random',()=>selected==='choice'?0.1:0.9)
 const requests:any[]=[]
 const choice={...ask,question:{responseMode:'choice',prompt:'2+3=（ ）',answer:'A',rubric:'加法',multiple:false,options:[{label:'A',content:'5'},{label:'B',content:'6'}]}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);const mode=requests.length===1?(selected==='choice'?'open':'choice'):selected;return {content:JSON.stringify(mode==='choice'?choice:{...ask,question:{...ask.question,questionType:'fill_blank'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}})
 assert.equal(result.question?.responseMode,selected)
 assert.equal(result.question?.questionType,selected==='choice'?'single_choice':'fill_blank')
 assert.equal(requests.length,2,'偏离题型不能静默接受；复用已有一次修复预算')
})
test('随机单选修复后仍给填空时拒绝，不改变题型或无限重试',async t=>{
 t.mock.method(Math,'random',()=>0.1)
 let calls=0
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify(ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await assert.rejects(()=>service.dialoguePracticeTurn({intent:'replace_without_assessment',message:'换一道',practice:{status:'active',target:'',rounds:[]}}),error=>{
  assert.deepEqual((error as any).getResponse().errors.validationDiagnostic,{initial:'question.responseMode.selected_required',repair:'question.responseMode.selected_required'});return true
 })
 assert.equal(calls,2)
})
for(const explicit of [{message:'请出单选题',random:0.9,mode:'choice'},{message:'请出一道证明题，解释理由',random:0.1,mode:'open'}]) test(`显式要求优先于默认随机：${explicit.message}`,async t=>{
 t.mock.method(Math,'random',()=>explicit.random)
 let calls=0
 const response=explicit.mode==='choice'?{...ask,question:{responseMode:'choice',prompt:'2+3=（ ）',answer:'A',rubric:'加法',multiple:false,options:[{label:'A',content:'5'},{label:'B',content:'6'}]}}:ask
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify(response)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:explicit.message,practice:{status:'active',target:'',rounds:[]}})
 assert.equal(result.question?.responseMode,explicit.mode);assert.equal(calls,1)
})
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
 assert.equal(request.messages[0].content.split(AI_COACH_FEEDBACK_VERIFICATION_PROMPT).length-1,1)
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
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习，请出开放解释题',practice:{status:'active',target:'',rounds:[]}})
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
 await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习，请出开放解释题',practice:{status:'active',target:'',rounds:[]}})
 assert.match(requests[1].messages.at(-1).content,/练习图形无效/)
 assert.match(requests[1].messages.at(-1).content,/不依赖示意图/)
})
test('几何变式的平行组任一位置为零长度时只交付合法修复稿', async () => {
 const left = { from: 'A', to: 'B' }
 const right = { from: 'C', to: 'D' }
 const points = [
  { id: 'A', label: 'A', x: 20, y: 20 }, { id: 'B', label: 'B', x: 80, y: 20 },
  { id: 'C', label: 'C', x: 20, y: 60 }, { id: 'D', label: 'D', x: 80, y: 60 },
 ]
 const diagram = { type: 'geometry', points, segments: [left, right], parallelGroups: [[left, right]] }
 const question = { ...ask.question, prompt: '如图，说明 AB 与 CD 平行时的同位角关系。', requiresDiagram: true, diagram }
 const legacy = { title: question.prompt, type: 'short_answer', difficulty: 1, correctAnswer: '同位角相等', analysis: '两直线平行，同位角相等。', options: [], requiresDiagram: true }
 const start = { intent: 'start_practice', message: '请出一道开放解释题', practice: { status: 'active' as const, target: '', rounds: [] } }
 const createCoach = (responses: unknown[]) => {
  const repairPrompts: string[] = []
  const model = syntheticPhotoModel()
  const coach = new StudentWrongQuestionAiAnalysisService(
   { aiModel: { findMany: async () => [model] }, $executeRaw: async () => undefined } as any,
   { get: () => new DeepSeekAdapter() } as any, {} as any, ChatGatewayRouting.disabled(), async (_url, init) => {
    const request = JSON.parse(String(init?.body))
    repairPrompts.push(request.messages.at(-1).content)
    return Response.json({ choices: [{ message: { content: JSON.stringify(responses.shift()) } }] })
   },
  )
  return { coach, repairPrompts }
 }
 const vertical = { ...points[3], x: points[2].x, y: 90 }
 for (const parallelGroup of [[left, right], [right, left]]) {
  const degenerate = { ...diagram, points: [points[0], { ...points[0], id: 'B', label: 'B' }, points[2], vertical], parallelGroups: [parallelGroup] }
  const { coach, repairPrompts } = createCoach([{ ...ask, question: { ...question, diagram: degenerate } }, { ...ask, question }])
  const result = await coach.dialoguePracticeTurn(start, true)
  assert.deepEqual(result.question?.diagram, diagram)
  assert.equal(repairPrompts.length, 2)
  assert.match(repairPrompts[1], /question\.diagram\.relations_invalid/)
  await assert.rejects(() => createCoach([{ ...legacy, diagram: degenerate }]).coach.generateSingleVariant({}), /变式图形与标注关系不一致/)
 }
 const nonparallel = { ...diagram, points: [...points.slice(0, 3), vertical] }
 await assert.rejects(() => createCoach([{ ...legacy, diagram: nonparallel }]).coach.generateSingleVariant({}), /变式图形与标注关系不一致/)
 const short = { ...diagram, points: [points[0], { ...points[1], x: 20 + 1e-10 }, ...points.slice(2), { ...points[0], id: 'E', label: 'E' }] }
 for (const valid of [diagram, short]) {
  const { coach, repairPrompts } = createCoach([{ ...ask, question: { ...question, diagram: valid } }])
  assert.deepEqual((await coach.dialoguePracticeTurn(start, true)).question?.diagram, valid)
  assert.equal(repairPrompts.length, 1)
  assert.deepEqual((await createCoach([{ ...legacy, diagram: valid }]).coach.generateSingleVariant({})).diagram, valid)
 }
})
test('开始动作收到合法 JSON 但只有解释时必须修复出题', async () => {
 let calls=0
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>({content:JSON.stringify(++calls===1?{...ask,decision:'explain',question:null}:ask)})} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习，请出开放解释题',practice:{status:'active',target:'',rounds:[]}})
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
 const result=await service.dialoguePracticeTurn({intent:'replace_without_assessment',message:'换一道开放解释题',practice})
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
for (const responseMode of ['choice','judgment'] as const) for (const repairFails of [false,true]) test(`提交后下一题：首次独立正确后 ${responseMode} ${repairFails?'连续无效最多修复一次':'修复为开放题'}`, async () => {
 const requests:any[]=[]
 const message=JSON.stringify({answers:[{id:'answer',value:'正确'}],reason:'1加1等于2。'})
 const practice:any={status:'active',target:'加法',rounds:[{id:'current',closed:false,hinted:false,responses:[],question:{responseMode:'judgment',questionType:'true_false',requireReason:true,prompt:'判断 $1+1=2$ 并说明理由。',answer:'正确',rubric:'判断及加法依据',options:[{label:'正确',content:'正确'},{label:'错误',content:'错误'}]}}]}
 const before=structuredClone(practice)
 const invalid={...ask,assessment:{verdict:'correct',quote:'1加1等于2。',feedback:'判断及理由正确。'},question:responseMode==='choice'
  ?{responseMode,prompt:'选择 $2+2$ 的结果。',answer:'A',rubric:'加法',options:[{label:'A',content:'4'},{label:'B',content:'5'}]}
  :{responseMode,prompt:'判断 $2+2=4$ 是否正确。',answer:'正确',rubric:'加法',options:[{label:'正确',content:'正确'},{label:'错误',content:'错误'}]}}
 const repaired={...invalid,question:{responseMode:'open',prompt:'请计算 $2+2$ 并解释计算过程。',answer:'4',rubric:'解释计算过程'}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);return {content:JSON.stringify(requests.length===1||repairFails?invalid:repaired)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const run=()=>service.dialoguePracticeTurn({intent:'submit_answer',message,progress:dialogueProgress(practice),practice})
 if(repairFails)await assert.rejects(run,(error:any)=>{
  assert.deepEqual(error.validationDiagnostic,{initial:'question.responseMode.open_required',repair:'question.responseMode.open_required'})
  return true
 })
 else {
  const result=await run()
  assert.equal(result.question?.responseMode,'open')
  assert.equal(result.assessment?.verdict,'correct')
 }
 assert.equal(requests.length,2,'同一提交仅初稿及一次内部修复')
 assert.match(requests[1].messages.at(-1).content,/question.responseMode.open_required/)
 assert.deepEqual(practice,before,'进度投影不修改待保存的真实作答')
})
for(const outcome of ['hinted','incorrect','second_correct'] as const)test(`提交后下一题：${outcome} 不误触发首次正确的开放题修复`,async()=>{
 let calls=0
 const practice:any={status:'active',target:'加法',rounds:[...(outcome==='second_correct'?[{id:'previous',closed:true,hinted:false,responses:[{verdict:'correct',quote:'2',feedback:'正确',independent:true,answer:'2',requestId:'previous-answer'}],question:{...ask.question,prompt:'计算 $1+1$。'}}]:[]),{id:'current',closed:false,hinted:outcome==='hinted',responses:[],question:{...ask.question,prompt:'计算 $2+2$。'}}]}
 const before=structuredClone(practice)
 const payload={...ask,assessment:{verdict:outcome==='incorrect'?'incorrect':'correct',quote:'4',feedback:'已核对。'},question:{responseMode:'choice',prompt:'选择 $3+3$ 的结果。',answer:'A',rubric:'加法',options:[{label:'A',content:'6'},{label:'B',content:'7'}]}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify(payload)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'submit_answer',message:'4',progress:dialogueProgress(practice),practice})
 assert.equal(result.question?.responseMode,'choice')
 assert.equal(calls,1)
 assert.deepEqual(practice,before)
})
test('提交后下一题：内部修复成功后保存完整判断理由收据，重放不再评估',async()=>{
 let calls=0
 const message=JSON.stringify({answers:[{id:'answer',value:'正确'}],reason:'1加1等于2。'})
 const question:any={responseMode:'judgment',questionType:'true_false',requireReason:true,prompt:'判断 $1+1=2$ 并说明理由。',answer:'正确',rubric:'判断及加法依据',options:[{label:'正确',content:'正确'},{label:'错误',content:'错误'}]}
 const invalid={...ask,assessment:{verdict:'correct',quote:'1加1等于2。',feedback:'判断及理由正确。'},question:{...question,prompt:'判断 $2+2=4$ 并说明理由。'}}
 const repaired={...invalid,question:{responseMode:'open',prompt:'请计算 $2+2$ 并解释计算过程。',answer:'4',rubric:'解释计算过程'}}
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>({content:JSON.stringify(++calls===1?invalid:repaired)})} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:'加法',rounds:[{id:'current',closed:false,hinted:false,responses:[],question}]}
 const body={action:'dialogue_answer',questionId:'current',message,version:1,requestId:'submit-open-repair-0001'}
 const result=await f.service.learningAction(8,7,body)
 assert.equal(calls,2)
 assert.equal(canCompleteCoaching(f.row.coachingState),true,'结构化练习收据满足拍题完成门槛；本夹具的legacy自然会话投影不属于拍题页面')
 assert.equal(result.dialoguePractice?.rounds[0].closed,true)
 assert.deepEqual(result.dialoguePractice?.rounds[0].responses,[{answer:message,verdict:'correct',feedback:'判断及理由正确。',requestId:body.requestId}])
 assert.equal(result.dialoguePractice?.rounds[1].responseMode,'open')
 assert.equal(f.row.coachingState.dialoguePending,undefined)
 assert.equal(f.row.coachingState.learningRequests.filter((receipt:any)=>receipt.requestId===body.requestId).length,1)
 assert.deepEqual(await f.service.learningAction(8,7,body),result)
 assert.equal(calls,2,'同request重放不重新调用模型或追加作答')
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,1)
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
test('字段校验原因进入一次有界修复，正确修复稿保持完整约束', async () => {
 const requests:any[]=[]
 const practice:any={status:'active',target:'',rounds:[]}
 const before=structuredClone(practice)
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify(requests.length===1?{...ask,question:{...ask.question,answer:null}}:ask)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习，请出开放解释题',practice})
 assert.equal(requests.length,2)
 assert.match(requests[1].messages.at(-1).content,/question\.answer\.invalid_text/)
 assert.deepEqual(result.question,ask.question)
 assert.deepEqual(practice,before)
})
test('两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型', async () => {
 const requests:any[]=[]
 const privateText='学生私人题面与模型原文，不得进入诊断'
 const invalidDrafts=[{...ask,reply:privateText,question:{...ask.question,answer:null}}, {...ask,reply:privateText,question:{...ask.question,rubric:null}}]
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'},{id:2,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify(invalidDrafts[requests.length-1])}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 await assert.rejects(()=>f.command('dialogue_start','开始练习',0,'invalid-fields-0001'),(error:any)=>{
  assert.equal(error.getStatus(),503)
  const response=error.getResponse()
  assert.equal(response.code,'wrong_question_ai_unavailable')
  assert.equal(response.message,'练习题或评估暂未生成完整，当前进度未改变，请重试。')
  assert.equal(response.errors.failure,'dialogue_invalid_payload')
  assert.deepEqual(response.errors.validationDiagnostic,{initial:'question.answer.invalid_text',repair:'question.rubric.invalid_text'})
  assert.doesNotMatch(JSON.stringify(response),new RegExp(privateText))
  return true
 })
 assert.equal(requests.length,2)
 assert.ok(f.row.coachingState.dialoguePending)
 assert.equal(f.row.coachingState.dialoguePending.requestId,'invalid-fields-0001')
 assert.equal(f.row.coachingState.dialoguePractice,undefined)
 assert.equal(f.row.coachingState.version,0)
 assert.equal(f.row.coachingState.messages.length,1)
})
test('两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估', async () => {
 let calls=0
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async()=>{calls++;return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'模型编造的学生原话',feedback:'模型私有草稿'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 const round={id:'current-1',question:ask.question,hinted:false,responses:[],closed:false}
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[structuredClone(round)]}
 const studentAnswer='中间项不同'
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'current-1',message:studentAnswer,version:1,requestId:'invalid-quote-0001'}),(error:any)=>{
  const response=error.getResponse()
  assert.deepEqual(response.errors.validationDiagnostic,{initial:'assessment.quote.not_student_answer',repair:'assessment.quote.not_student_answer'})
  assert.doesNotMatch(JSON.stringify(response),/中间项不同|模型编造|模型私有/)
  return true
 })
 assert.equal(calls,2)
 assert.equal(f.row.coachingState.dialoguePending.message,studentAnswer)
 assert.deepEqual(f.row.coachingState.dialoguePractice.rounds,[round])
 assert.equal(dialogueProgress(f.row.coachingState.dialoguePractice).assessed,0)
 assert.equal(f.row.coachingState.version,1)
})
test('选项答案与选项编号约束提供固定原因码且继续拒绝无效值',()=>{
 const choice={...ask,question:{...ask.question,responseMode:'choice',answer:'C',options:[{label:'A',content:'甲'},{label:'B',content:'乙'}]}}
 assert.throws(()=>validateDialogueTurn(choice,''),(error:any)=>error.validationReason==='question.answer.invalid_labels')
 assert.throws(()=>validateDialogueTurn({...choice,question:{...choice.question,answer:'A',options:[{label:'A',content:'甲'},{label:'A',content:'乙'}]}},''),(error:any)=>error.validationReason==='question.options.duplicate_label')
 assert.equal(dialogueValidationReason(new Error('学生原话、供应商私有响应'),true),'payload.invalid')
 assert.equal(dialogueValidationReason(new WrongQuestionDialogueValidationError('学生原话' as any),true),'payload.invalid')
 assert.equal(dialogueValidationReason(new Error('供应商语法原文'),false),'json.invalid')
})
test('截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验',async()=>{
 const requests:any[]=[]
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:requests.length===1?'{"decision":"ask"':JSON.stringify({...ask,question:null})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await assert.rejects(()=>service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}}),(error:any)=>{
  assert.deepEqual(error.getResponse().errors.validationDiagnostic,{initial:'json.invalid',repair:'question.missing'})
  return true
 })
 assert.equal(requests.length,2)
 assert.match(requests[1].messages.at(-1).content,/本次校验原因码：json\.invalid/)
})
const strictStudentAnswer='中间项不同，不能直接写成该完全平方。'
const strictAssessment={...ask,reply:'模型私有评估草稿',decision:'explain',question:null,assessment:{verdict:'correct',quote:'中间项不同',feedback:'判断正确。'}}
const strictAssessmentJson=JSON.stringify(strictAssessment)
const truncatedNestedAssessment='{"draft":'+strictAssessmentJson
const wrongAssessmentEnvelope=JSON.stringify({draft:strictAssessment,extra:'完整外层但不是练习协议'})
for(const invalid of [
 {name:'初稿嵌套截断且修复稿同坏',draft:truncatedNestedAssessment,repair:truncatedNestedAssessment,initialReason:'json.invalid',repairReason:'json.invalid'},
 {name:'修复稿嵌套截断不能抽取内部评估',draft:'{"decision":',repair:truncatedNestedAssessment,initialReason:'json.invalid',repairReason:'json.invalid'},
 {name:'完整外层包装不能替代练习整包协议',draft:wrongAssessmentEnvelope,repair:wrongAssessmentEnvelope,initialReason:'decision.invalid',repairReason:'decision.invalid'},
 {name:'JSON围栏内部嵌套截断',draft:'```json\n'+truncatedNestedAssessment+'\n```',repair:'```json\n'+truncatedNestedAssessment+'\n```',initialReason:'json.invalid',repairReason:'json.invalid'},
 {name:'完整JSON围栏外仍有额外解释',draft:'额外解释\n```json\n'+strictAssessmentJson+'\n```',repair:'额外解释\n```json\n'+strictAssessmentJson+'\n```',initialReason:'json.invalid',repairReason:'json.invalid'},
]) test(`严格练习整包：${invalid.name}保留待处理原答案和阶段进度`,async()=>{
 const requests:any[]=[]
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'},{id:2,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:requests.length===1?invalid.draft:invalid.repair}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[{id:'strict-current',question:ask.question,hinted:false,responses:[],closed:false}]}
 const before=structuredClone(f.row.coachingState)
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'strict-current',message:strictStudentAnswer,version:1,requestId:'strict-envelope-0001'}),(error:any)=>{
  assert.equal(error.getStatus(),503)
  const response=error.getResponse()
  assert.equal(response.errors.failure,'dialogue_invalid_payload')
  assert.deepEqual(response.errors.validationDiagnostic,{initial:invalid.initialReason,repair:invalid.repairReason})
  assert.doesNotMatch(JSON.stringify(response),/中间项不同|模型私有评估草稿|额外解释|完整外层/)
  return true
 })
 assert.equal(requests.length,2,'同一次请求最多修复一次，不换下一模型')
 assert.match(requests[1].messages.at(-1).content,new RegExp('本次校验原因码：'+invalid.initialReason.replaceAll('.','\\.')))
 assert.equal(f.row.coachingState.dialoguePending.message,strictStudentAnswer)
 assert.equal(f.row.coachingState.dialoguePending.requestId,'strict-envelope-0001')
 assert.deepEqual(f.row.coachingState.dialoguePractice,before.dialoguePractice)
 assert.deepEqual(f.row.coachingState.messages,before.messages)
 assert.equal(f.row.coachingState.phase,before.phase)
 assert.equal(f.row.coachingState.version,before.version)
 assert.equal(dialogueProgress(f.row.coachingState.dialoguePractice).assessed,0)
 assert.equal(f.row.isMastered,undefined)
})
test('严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估',async()=>{
 const requests:any[]=[]
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:requests.length===1?truncatedNestedAssessment:strictAssessmentJson}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[{id:'strict-current',question:ask.question,hinted:false,responses:[],closed:false}]}
 await f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'strict-current',message:strictStudentAnswer,version:1,requestId:'strict-repair-0001'})
 assert.equal(requests.length,2,'初稿不能抽出评估直接判分，必须先走一次完整格式修复')
 assert.match(requests[1].messages.at(-1).content,/本次校验原因码：json\.invalid/)
 assert.equal(f.row.coachingState.dialoguePending,undefined)
 assert.equal(f.row.coachingState.version,2)
 assert.equal(dialogueProgress(f.row.coachingState.dialoguePractice).assessed,1)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,1)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses[0].answer,strictStudentAnswer)
})
test('变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则',async()=>{
 const requests:any[]=[]
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash',modelTypes:['multimodal']}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify(requests.length===1?{verdict:'correct',feedback:'等价变换正确。'}:requests.length===2?{reply:'等价变换正确。'}:{transcription:'原题完整文字',reply:'原题转录待核对'})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 await service.assessVariant({type:'short_answer',title:'解方程',correctAnswer:'8'},'x=8，两边减去负2等价于加2')
 await service.discussLearning({mode:'explain',messages:[{role:'user',content:'两边减去负2等价于加2'}]})
 for(const request of requests) assert.equal(request.messages[0].content.split(AI_COACH_FEEDBACK_VERIFICATION_PROMPT).length-1,1)
 await service.readCoachingImage({mimeType:'image/png',data:Buffer.from('synthetic-image')},{kind:'source'})
 assert.ok(!requests[2].messages[0].content.includes(AI_COACH_FEEDBACK_VERIFICATION_PROMPT))
})
for(const mode of ['guide','explain']) test(`流式教学请求只附加一次反馈核验规则（mode=${mode}）`,async()=>{
 let request:any
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{stream:async function*(value:any){request=value;yield {content:'等价变换正确。',finishReason:'stop'}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const chunks:string[]=[]
 for await(const chunk of service.discussLearningStream({mode,messages:[{role:'user',content:'两边减去负2等价于加2'}]}))chunks.push(chunk)
 assert.equal(chunks.join(''),'等价变换正确。')
 assert.equal(request.messages[0].content.split(AI_COACH_FEEDBACK_VERIFICATION_PROMPT).length-1,1)
})
function fixture(coach?:StudentWrongQuestionAiAnalysisService) {
 const row:any = {id:7,userId:8,coachingState:{version:0,phase:'guide',messages:[{role:'user',content:'我以为只看首尾平方就行'}]},userAnswer:'B',correctAnswer:'A',question:{title:'分解因式',type:'single_choice',options:[],knowledgePoints:[],subject:{name:'数学'}}}
 let failure=false, response:any=ask;const calls:any[]=[]
 const prisma:any = {wrongQuestion:{findFirst:async({where}:any)=>where.id===7&&where.userId===8?structuredClone(row):null,updateMany:async({where,data}:any)=>{if(JSON.stringify(row.coachingState)!==JSON.stringify(where.coachingState.equals))return {count:0};Object.assign(row,structuredClone(data));return {count:1}}},studentWrongQuestionSourceImage:{findFirst:async()=>null},studentUploadedWrongQuestionTrainingSet:{findFirst:async()=>null}}
 const images:any[]=[]
 prisma.wrongQuestionCoachingImage={create:async({data}:any)=>{const image={id:images.length+1,...data};images.push(image);return image},findFirst:async({where}:any)=>images.find(image=>image.id===where.id&&image.wrongQuestionId===where.wrongQuestionId)}
 prisma.$transaction=async(run:any)=>run(prisma)
 const ai:any={readCoachingImage:async()=>({transcription:'学生手写步骤',reply:'请确认识别内容。'}),dialoguePracticeTurn:async(context:any)=>{calls.push(context);assert.ok(row.coachingState.dialoguePending);if(failure)throw new Error('model failed');return validateDialogueTurn(response,context.message,context.practice.rounds.at(-1))}}
 ai.discussLearning=async(context:any)=>{calls.push(context);if(failure)throw new Error('model failed');return {reply:'请结合刚才的解题，说说下次怎样检查。'}}
 const service=new StudentUploadedWrongQuestionService(prisma,coach || ai)
 const command=(action:string,message='',version=row.coachingState.version,requestId=`request-${calls.length}-${version}`)=>service.learningAction(8,7,{action,message,version,requestId})
 return {row,service,calls,command,setResponse(value:any){response=value},fail(value:boolean){failure=value}}
}
test('本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题',async()=>{
 const requests:any[]=[]
 const feedback='结果正确，但还缺本题要求的求解步骤和代回检验。请补充。'
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict:'unclear',quote:'7',feedback}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 const prompt='解方程 $3(x-2)=15$。请写出求解步骤，并把结果代回原方程检验。'
 f.row.coachingState.version=1
 f.row.coachingState.messages.push({role:'assistant',content:'此前老师演示：两边除以3，再加2，最后代回检验。'})
 f.row.coachingState.dialoguePractice={status:'active',target:'解方程并检验',rounds:[{id:'complete-current',question:{...ask.question,prompt,answer:'7'},hinted:false,responses:[],closed:false}]}
 const result=await f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'complete-current',message:'7',version:1,requestId:'complete-partial-0001'})
 const turn=JSON.parse(requests[0].messages.at(-1).content)
 assert.equal(turn.currentQuestion.prompt,prompt);assert.equal(turn.studentAnswer,'7')
 assert.match(requests[0].messages[0].content,/全部明确作答要求/)
 assert.match(requests[0].messages[0].content,/数值正确.*unclear/)
 assert.match(requests[0].messages[0].content,/只要求数值.*不.*步骤/)
 assert.match(requests[0].messages[0].content,/历史.*老师.*不能.*补/)
 assert.equal(requests.length,1)
 assert.equal(result.dialoguePractice?.rounds.length,1)
 assert.equal(result.dialoguePractice?.rounds[0].closed,false)
 assert.deepEqual(result.dialoguePractice?.rounds[0].responses,[{answer:'7',verdict:'unclear',feedback,requestId:'complete-partial-0001'}])
 assert.deepEqual(result.dialoguePractice?.progress,{correctStreak:0,incorrectStreak:0,assessed:1,stop:null})
 assert.equal(result.dialoguePractice?.canContinue,false)
 assert.deepEqual((await f.service.coaching(8,7)).dialoguePractice,result.dialoguePractice)
})
for(const decision of ['ask','finish']) test(`本题作答完整性：unclear ${decision} 必须有界修复为 explain，不能换题或结束`,async()=>{
 const requests:any[]=[]
 const partial={verdict:'unclear',quote:'7',feedback:'请补充原题要求的步骤和检验。'}
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify({...ask,decision:requests.length===1?decision:'explain',question:requests.length===1&&decision==='ask'?{...ask.question,prompt:'不能替换的下一题'}:null,assessment:partial})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[{id:'unclear-current',question:ask.question,hinted:false,responses:[],closed:false}]}
 const result=await f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'unclear-current',message:'7',version:1,requestId:`unclear-${decision}-0001`})
 assert.equal(requests.length,2,'仅沿用一次 JSON repair')
 assert.match(requests[1].messages.at(-1).content,/assessment\.unclear\.explain_required/)
 assert.match(requests[1].messages.at(-1).content,/保留当前题/)
 assert.equal(result.dialoguePractice?.rounds.length,1)
 assert.equal(result.dialoguePractice?.rounds[0].id,'unclear-current')
 assert.equal(result.dialoguePractice?.rounds[0].closed,false)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].verdict,'unclear')
 assert.equal(result.dialoguePractice?.progress.correctStreak,0)
})
test('本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题',async()=>{
 const requests:any[]=[]
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'},{id:2,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify({...ask,assessment:{verdict:'unclear',quote:'7',feedback:'缺少检验。'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[{id:'unclear-current',question:ask.question,hinted:false,responses:[],closed:false}]}
 const before=structuredClone(f.row.coachingState)
 await assert.rejects(()=>f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'unclear-current',message:'7',version:1,requestId:'unclear-invalid-0001'}),(error:any)=>{
  assert.deepEqual(error.getResponse().errors.validationDiagnostic,{initial:'assessment.unclear.explain_required',repair:'assessment.unclear.explain_required'})
  return true
 })
 assert.equal(requests.length,2,'不增加模型 fallback 或额外修复')
 assert.equal(f.row.coachingState.dialoguePending.message,'7')
 assert.deepEqual(f.row.coachingState.dialoguePractice,before.dialoguePractice)
 assert.deepEqual(f.row.coachingState.messages,before.messages)
 assert.equal(f.row.coachingState.version,1)
})
for(const guided of [false,true]) test(`本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=${guided}）`,async()=>{
 const f=fixture();await f.command('dialogue_start')
 const questionId=f.row.coachingState.dialoguePractice.rounds[0].id
 f.setResponse({...ask,hintProvided:guided,decision:'explain',question:null,assessment:{verdict:'unclear',quote:'7',feedback:guided?'请补充步骤；可以先将等式两边同除，再检验。':'还缺你自己的步骤，请补充。'}})
 const body={action:'dialogue_answer',questionId,message:'7',version:1,requestId:'unclear-idempotent-0001'}
 let result=await f.service.learningAction(8,7,body)
 const calls=f.calls.length
 await f.service.learningAction(8,7,body)
 assert.equal(f.calls.length,calls);assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,1)
 assert.equal(result.dialoguePractice?.rounds[0].closed,false)
 assert.equal(result.dialoguePractice?.rounds[0].hinted,guided)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].requestId,body.requestId)
 await f.command('dialogue_pause');result=await f.command('dialogue_resume')
 assert.equal(result.dialoguePractice?.rounds[0].id,questionId)
 assert.equal(result.dialoguePractice?.rounds[0].closed,false)
 f.setResponse({...ask,decision:'explain',question:null,assessment:null,reply:'请根据当前题补充你自己的步骤。'})
 result=await f.command('dialogue_chat','检验要写什么？')
 assert.equal(result.dialoguePractice?.progress.assessed,1);assert.equal(result.dialoguePractice?.rounds[0].closed,false)
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'correct',quote:'展开后中间项不同',feedback:'步骤完整，判断正确。'}})
 const complete={action:'dialogue_answer',questionId,message:'展开后中间项不同',version:f.row.coachingState.version,requestId:'unclear-complete-0001'}
 result=await f.service.learningAction(8,7,complete)
 assert.equal(result.dialoguePractice?.rounds[0].closed,true)
 assert.equal(result.dialoguePractice?.rounds[0].responses.length,2)
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses[1].independent,!guided)
 assert.deepEqual(result.dialoguePractice?.progress,{correctStreak:0,incorrectStreak:0,assessed:1,stop:null})
 assert.equal(result.dialoguePractice?.status,'active');assert.equal(result.dialoguePractice?.canContinue,true)
 const finalCalls=f.calls.length;await f.service.learningAction(8,7,complete)
 assert.equal(f.calls.length,finalCalls);assert.equal(f.row.coachingState.dialoguePractice.rounds[0].responses.length,2)
})
test('本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数',async()=>{
 const f=fixture();await f.command('dialogue_start')
 f.setResponse({...ask,decision:'explain',question:null,assessment:{verdict:'unclear',quote:'7',feedback:'请补充理由。'}})
 await f.command('chat','7')
 f.setResponse({...ask,question:{...ask.question,prompt:'新的完整任务，说明中间项。'}})
 const result=await f.command('dialogue_adjust','简单一点')
 assert.equal(result.dialoguePractice?.rounds.length,2)
 assert.equal(result.dialoguePractice?.rounds[0].closed,true)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].verdict,'unclear')
 assert.equal(result.dialoguePractice?.rounds[1].closed,false)
 assert.equal(result.dialoguePractice?.progress.assessed,1)
})
for(const verdict of ['correct','incorrect']) test(`本题作答完整性：只要求数值的 ${verdict} 仍关闭原题并保持既有计数`,async()=>{
 const requests:any[]=[]
 const coach=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(request:any)=>{requests.push(request);return {content:JSON.stringify({...ask,decision:'explain',question:null,assessment:{verdict,quote:verdict==='correct'?'7':'6',feedback:'本次数值核对。'}})}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const f=fixture(coach)
 f.row.coachingState.version=1
 f.row.coachingState.dialoguePractice={status:'active',target:ask.target,rounds:[{id:'value-only',question:{...ask.question,prompt:'解方程 $3(x-2)=15$，只填写 x 的值。'},hinted:false,responses:[],closed:false}]}
 const result=await f.service.learningAction(8,7,{action:'dialogue_answer',questionId:'value-only',message:verdict==='correct'?'7':'6',version:1,requestId:`value-${verdict}-0001`})
 assert.equal(requests.length,1);assert.equal(result.dialoguePractice?.rounds[0].closed,true)
 assert.deepEqual(result.dialoguePractice?.progress,{correctStreak:verdict==='correct'?1:0,incorrectStreak:verdict==='incorrect'?1:0,assessed:1,stop:null})
})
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

test('客观题按已保存的独立核验答案判分，重复提交不重复计数',async()=>{
 const question={...ask.question,responseMode:'choice',questionType:'single_choice',prompt:'选择减号对应的选项。',answer:'A',options:[{label:'A',content:'减号'},{label:'B',content:'加号'}]}
 const model=historyProvider([
  JSON.stringify({...ask,question}),
  JSON.stringify({optionChecks:[{label:'A',correct:true},{label:'B',correct:false}]}),
 ])
 const f=fixture(model.service)
 const first=await f.command('dialogue_start','请出单选题')
 const questionId=first.dialoguePractice!.rounds[0].id
 assert.equal(f.row.coachingState.dialoguePractice.rounds[0].question.verifiedObjectiveAnswer.answer,'A')
 const body={action:'dialogue_answer',questionId,message:'A',version:1,requestId:'objective-answer'}
 const result=await f.service.learningAction(8,7,body)
 assert.equal(result.dialoguePractice?.rounds[0].responses[0].verdict,'correct')
 assert.deepEqual(await f.service.learningAction(8,7,body),result)
 assert.equal((await f.service.coaching(8,7)).dialoguePractice?.progress.assessed,1)
 assert.equal(model.requests.length,2,'出题及独立核验之后，提交和重放均不调用模型')
})

test('解题图片保存后能恢复且不作为独立作答，重复请求幂等',async()=>{
 const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
 const { tmpdir } = await import('node:os')
 const { join } = await import('node:path')
 const dir=await mkdtemp(join(tmpdir(),'coach-image-test-'))
 try {
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=','base64')
  const path=join(dir,'test.png');await writeFile(path,bytes)
  const f=fixture();await f.command('dialogue_start')
  const file={path,filename:'test.png',originalname:'test.png',mimetype:'image/png',size:bytes.length}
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

test('公开练习投影以评估 requestId 区分同文作答，缺少旧字段不伪造评估身份且不暴露题解',()=>{
 const responses=[{answer:'8',verdict:'unclear',quote:'8',feedback:'请补充步骤',requestId:'assessed-0001'},{answer:'8',verdict:'unclear',quote:'8',feedback:'旧记录'}]
 const state:any={status:'active',target:'计算',rounds:[{id:'one',question:{...ask.question,answer:'私有参考答案',rubric:'私有判据'},hinted:false,closed:false,responses}]}
 const result=publicDialoguePractice(state)!
 assert.equal(result.rounds[0].responses[0].requestId,'assessed-0001')
 assert.equal(result.rounds[0].responses[1].requestId,undefined)
 assert.equal(result.rounds[0].closed,false)
 assert.doesNotMatch(JSON.stringify(result),/私有参考答案|私有判据|"quote"/)
 assert.equal(publicDialoguePractice(undefined),undefined)
})

test('默认填空不接受无questionType的旧open讨论，修复后才提供共享题卡',async t=>{
 t.mock.method(Math,'random',()=>0.9)
 const requests:any[]=[]
 const typed={...ask,question:{...ask.question,questionType:'fill_blank',blanks:[{id:'blank-1',label:'答案'}],requireReason:true}}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash'}]},$executeRaw:async()=>undefined} as any,
  {} as any,{complete:async(r:any)=>{requests.push(r);return {content:JSON.stringify(requests.length===1?ask:typed)}}} as any,{resolve:()=> 'coach-deepseek'} as any,
 )
 const result=await service.dialoguePracticeTurn({intent:'start_practice',message:'开始练习',practice:{status:'active',target:'',rounds:[]}})
 assert.equal(requests.length,2)
 assert.match(requests[1].messages.at(-1).content,/question.responseMode.selected_required/)
 assert.equal(result.question?.questionType,'fill_blank')
 assert.deepEqual(result.question?.blanks,typed.question.blanks)
 assert.equal(result.question?.requireReason,true)
})

// The real provider echoed these plain assistant replies during structured
// generation. History remains complete learning data, not JSON output examples.
const generationHistory = [
 {role:'user',content:'我会先核对中间项的正负号。'},
 {role:'assistant',content:'请作答。'},
 {role:'user',content:'换一道'},
 {role:'assistant',content:'这道练习暂时没准备好。可以继续和教练讨论，或换一道练习。'},
]
function historyProvider(drafts: string[] | ((request: { messages: Array<{ role: string; content: string }> }) => string)) {
 process.env.ENCRYPTION_KEY ||= 'dialogue-history-test-key-32-characters'
 const requests:any[]=[]
 const model={id:1,provider:'deepseek',modelCode:'deepseek-flash',apiEndpoint:'https://api.deepseek.com/v1/chat/completions',isActive:1,encryptedApiKey:encrypt('synthetic-history-protocol')}
 const service=new StudentWrongQuestionAiAnalysisService(
  {aiModel:{findMany:async()=>[model],findUnique:async()=>model},$executeRaw:async()=>undefined} as any,
  {get:()=>new DeepSeekAdapter()} as any,{} as any,ChatGatewayRouting.disabled(),async(_url,init)=>{
   const request = JSON.parse(init!.body as string)
   requests.push(request)
   if (Array.isArray(drafts)) assert.ok(requests.length<=drafts.length,'不得增加模型调用或隐蔽重试')
   const content = Array.isArray(drafts) ? drafts[requests.length-1] : drafts(request)
   return new Response(JSON.stringify({choices:[{message:{content}}]}),{status:200})
  },
 )
 return {service,requests}
}
for(const intent of ['start_practice','replace_without_assessment'])for(const questionType of ['fill_blank','single_choice'])test(`结构化出题历史数据：${intent}/${questionType} 及一次修复保留上下文但不示范纯文本回复`,async t=>{
 t.mock.method(Math,'random',()=>questionType==='fill_blank'?0.9:0.1)
 const question=questionType==='fill_blank'
  ?{...ask.question,prompt:'分解因式 $x^2+10x+25$。',questionType,responseMode:'open',multiple:false,options:[],answer:'(x+5)^2',blanks:[{id:'answer',label:'分解结果'}]}
  :{...ask.question,prompt:'选择 $x^2+10x+25$ 的分解结果。',questionType,responseMode:'choice',multiple:false,answer:'A',options:[{label:'A',content:'$(x+5)^2$'},{label:'B',content:'$(x-5)^2$'}]}
 const context:any={intent,message:intent==='start_practice'?'开始练习':'换一道',messages:structuredClone(generationHistory),question:{title:'分解因式'},progress:{correctStreak:0},practice:{status:'active',target:ask.target,rounds:[{id:'old',question:ask.question,closed:true,hinted:false,responses:[]}]}}
 const before=structuredClone(context)
 const f=historyProvider(['请作答。',JSON.stringify({...ask,question})])
 const result=await f.service.dialoguePracticeTurn(context,true)
 assert.equal(result.question?.questionType,questionType)
 assert.equal(f.requests.length,2)
 const initial=f.requests[0].messages,repair=f.requests[1].messages
 assert.deepEqual(initial.map((m:any)=>m.role),['system','user','user'])
 const reference=JSON.parse(initial[1].content)
 assert.deepEqual(reference.history,generationHistory)
 assert.deepEqual(reference.practice,context.practice,'全部历史题仍参与重复检查')
 assert.deepEqual(reference.progress,context.progress)
 assert.deepEqual(reference.question,context.question)
 assert.equal(reference.suggestedQuestionFormat,questionType)
 assert.deepEqual(JSON.parse(initial.at(-1).content),{intent,message:context.message,requiredQuestionFormat:questionType,previousQuestions:context.practice.rounds.map((round:any)=>({prompt:round.question.prompt,options:round.question.options||[]}))})
 assert.match(initial[0].content,new RegExp('本轮默认新题由服务端选定为 '+questionType))
 assert.deepEqual(repair.slice(0,-1),initial,'修复不重抽题型或丢失历史')
 assert.match(repair.at(-1).content,/本次校验原因码：json\.invalid/)
 assert.deepEqual(context,before,'请求封装不改写持久化输入')
})

const mileagePracticePrompt = '小明以每天骑行8千米为基准，连续5天的实际里程较基准的偏差依次为−2、+3、−1、0、+4千米。小明这5天一共骑行了多少千米？'
const runningPracticePrompt = '某同学连续5天记录每天跑步路程，以8 km为标准，多于8 km记为正，不足记为负，记录如下：$-2,+3,-1,0,+4$（单位：km）。这5天一共跑了多少千米？'
const perimeterPracticePrompt = '一个长方形的长是9厘米，宽是4厘米，它的周长是多少厘米？只填数值。'

function desktopPracticeFixture(id: string, coach: StudentWrongQuestionAiAnalysisService, subject?: string) {
 const target = {kind:'photo-session' as const,id}
 let state = newCoaching()
 const store:QuestionCoachingStore = {
  async load(userId,requested) {
   assert.equal(userId,8)
   assert.deepEqual(requested,target)
   return {id:target.id,userId,target,desktopPhotoSolve:true,coachingState:structuredClone(state),
    question:{title:'原卷练习题',options:[],knowledgePoints:[],...(subject ? {subject:{name:subject}} : {})},userAnswer:'',correctAnswer:'',difficulty:null,hasSourceImage:false,
    readConversation:async()=>null,readTraining:async()=>null,readHistory:async()=>[]}
  },
  async compareAndSwap(userId,requested,expected,next) {
   assert.equal(userId,8)
   assert.deepEqual(requested,target)
   assert.deepEqual(state,expected)
   state = JSON.parse(JSON.stringify(next))
   return structuredClone(state)
  },
  async saveImageAndState(){throw Error('unused')},
  async readImage(){throw Error('unused')},
  async readSourceImage(){throw Error('unused')},
 }
 return {target,store,service:new QuestionCoachingService(store,coach)}
}

for (const scenario of [
 {name:'#1332 B（44千米）',choice:true,solution:'B',selected:'B',correct:true},
 {name:'#1332 重排后 C（44千米）',choice:true,solution:'C',selected:'C',correct:true},
 {name:'#1332 错选 A',choice:true,solution:'B',selected:'A',correct:false},
 {name:'#1332 同为 44 的错误等式不可判对',choice:true,solution:'B',selected:'C',correct:false,
  prompt:runningPracticePrompt,choiceContents:['$8×5+(2+3+1+0+4)=50$ km','$8×5+(-2+3-1+0+4)=44$ km','$8×5+4+4=44$ km','$-2+3-1+0+4=4$ km']},
 {name:'#1332 44 千米与 44000 米同时出现时拒绝发题',choice:true,solution:'B',selected:'B',correct:false,rejectDraft:true,
  choiceContents:['40千米','44千米','44000米','50千米']},
 {name:'#1386 周长填 26',choice:false,solution:'26',selected:'26',correct:true},
 {name:'#1386 周长填 36（面积）',choice:false,solution:'26',selected:'36',correct:false},
]) test(`桌面拍题数值变式判分 ${scenario.name}`, async () => {
 const distances = scenario.solution === 'B' ? [40,44,46,50] : [40,46,44,50]
 const contents = scenario.choiceContents ?? distances.map(distance => `${distance}千米`)
 const options = scenario.choice ? contents.map((content,index) => ({label:String.fromCharCode(65+index),content})) : []
 const prompt = scenario.prompt ?? (scenario.choice ? mileagePracticePrompt : perimeterPracticePrompt)
 const draft = {
  ...ask,
  target:scenario.choice?'有理数的实际应用':'长方形的周长',
  reply:'请完成这道变式练习。',
  question:{
   responseMode:scenario.choice?'choice':'open',
   questionType:scenario.choice?'single_choice':'fill_blank',
   prompt,options,multiple:false,requireReason:false,requiresDiagram:false,
   ...(scenario.choice?{}:{blanks:[{id:'perimeter',label:'周长'}]}),
   answer:scenario.solution,rubric:'按题面完整条件计算。',
  },
 }
 const message = scenario.choice ? scenario.selected : JSON.stringify({answers:[{id:'perimeter',value:scenario.selected}]})
 const provider = historyProvider(request => {
  const lastMessage = request.messages.at(-1)!.content
  if (request.messages[0].content.includes('独立判分，只使用 currentQuestion')) {
   const {currentQuestion,studentAnswer} = JSON.parse(lastMessage)
   assert.equal(currentQuestion.stem,prompt)
   assert.equal(studentAnswer,message)
   // Fault injection reproduces the uncertain verifier result, not the unobserved
   // production provider payload of either incident.
   return JSON.stringify({...ask,decision:'explain',question:null,verifiedAnswers:null,
    assessment:{verdict:'unclear',quote:message,feedback:'暂时无法可靠核对。'}})
  }
  if (request.messages[0].content.includes('只返回 JSON 对象 {"optionChecks"')) {
   assert.ok(scenario.choice)
   assert.equal(JSON.parse(lastMessage).prompt,prompt)
   return JSON.stringify({optionChecks:options.map(({label})=>({label,correct:label===scenario.solution}))})
  }
  return JSON.stringify(draft)
 })
 const {target,store,service} = desktopPracticeFixture('numeric-practice',provider.service)
 const generated = await service.learningAction(8,target,{action:'navigate',viewPhase:'practice',
  message:scenario.choice?'请出一道单选题':'请出一道填空题',version:0,requestId:'numeric-start-0001'})
 if (scenario.rejectDraft) {
  assert.deepEqual(generated.dialoguePractice?.rounds,[])
  assert.equal(generated.canComplete,false)
  assert.match(generated.messages.at(-1)!.content,/暂时没准备好/)
  assert.equal(provider.requests.length,2,'坏题只重试一次，无需模型重新核对两个等价选项')
  assert.match(provider.requests[1].messages.at(-1).content,/question\.options\.correctness_not_unique/)
  return
 }
 const round = generated.dialoguePractice!.rounds[0]
 assert.equal(round.prompt,prompt)
 assert.equal(round.questionType,draft.question.questionType)
 assert.equal(generated.canComplete,false)

 const answer = {action:'dialogue_answer',questionId:round.id,message,version:generated.version,requestId:'numeric-answer-0001'}
 const submitted = await service.learningAction(8,target,answer)
 const response = submitted.dialoguePractice!.rounds[0].responses[0]
 assert.equal(response.verdict,scenario.correct?'correct':'incorrect')
 assert.equal(response.answer,message)
 assert.equal(response.requestId,answer.requestId)
 assert.equal(submitted.canComplete,scenario.correct)
 assert.equal(provider.requests.length,1,'出题后由本地规则验证条件并核对作答')
 assert.deepEqual(await service.learningAction(8,target,answer),submitted)

 const complete = {action:'complete',viewPhase:'guide',message:'',version:submitted.version,requestId:'numeric-complete-0001'}
 if (!scenario.correct) {
  await assert.rejects(()=>service.learningAction(8,target,complete),/先完成并答对一道变式题/)
  assert.equal((await service.coaching(8,target)).completion,undefined)
  return
 }
 const completed = await service.learningAction(8,target,complete)
 assert.ok(completed.completion?.completedAt)
 const reentered = await new QuestionCoachingService(store,provider.service).coaching(8,target)
 assert.deepEqual(reentered.completion,completed.completion)
 assert.equal(reentered.dialoguePractice!.rounds[0].id,round.id)
 assert.deepEqual(reentered.dialoguePractice!.rounds[0].responses,[response])
})

for (const correct of [true,false]) test(`桌面英语十空按空位核对并重进保留首答（${correct?'全对':'第4空错误'}）`, async () => {
 const prompt = 'Complete the diary with the past tense: Mia (1) ___ (wake) up and (2) ___ (eat) breakfast. She (3) ___ (go) to town and (4) ___ (visit) a museum. She (5) ___ (see) a painting, (6) ___ (take) a photo, and (7) ___ (buy) a postcard. She (8) ___ (write) to a friend, (9) ___ (leave) at noon, and (10) ___ (walk) home.'
 const solution = ['woke','ate','went','visited','saw','took','bought','wrote','left','walked']
 const blanks = solution.map((_,index)=>({id:`blank-${index+1}`,label:`第 ${index+1} 空`}))
 const answers = blanks.map(({id},index)=>({id,value:!correct&&index===3?'visit':solution[index]})).reverse()
 const message = JSON.stringify({answers})
 const verdict = correct?'correct':'incorrect'
 const feedback = correct?'十个空的过去式均正确。':'第 4 空缺少 visit 的过去式，其余九空正确。'
 const provider = historyProvider(request => {
  if (request.messages[0].content.includes('独立判分，只使用 currentQuestion')) {
   const {currentQuestion,studentAnswer} = JSON.parse(request.messages.at(-1)!.content)
   assert.deepEqual(currentQuestion.blanks,blanks)
   assert.equal(studentAnswer,message)
   return JSON.stringify({...ask,decision:'explain',question:null,verifiedAnswers:solution,explanation:'日记叙述过去发生的事。',
    assessment:{verdict,quote:JSON.stringify(correct?answers.at(-1):answers.find(answer=>answer.id==='blank-4')),feedback}})
  }
  return JSON.stringify({...ask,target:'一般过去时',reply:'请填写这段日记的十个空。',question:{
   responseMode:'open',questionType:'fill_blank',prompt,options:[],multiple:false,requireReason:false,blanks,
   answer:solution.join('、'),rubric:'按空位核对动词的过去式。',
  }})
 })
 const {target,store,service} = desktopPracticeFixture('english-ten-blanks',provider.service)
 const generated = await service.learningAction(8,target,{action:'navigate',viewPhase:'practice',message:'请出一道英语填空题',version:0,requestId:'english-ten-open-0001'})
 const round = generated.dialoguePractice!.rounds[0]
 assert.deepEqual(round.blanks,blanks)
 const answered = await service.learningAction(8,target,{action:'dialogue_answer',questionId:round.id,message,version:generated.version,requestId:'english-ten-answer-0001'})
 const receipt = answered.dialoguePractice!.rounds[0].responses[0]
 assert.equal(receipt.verdict,verdict)
 assert.equal(receipt.answer,message)
 if (!correct) assert.match(receipt.feedback,/第 4 空/)
 assert.equal(answered.canComplete,correct)
 const reopened = await new QuestionCoachingService(store,provider.service).coaching(8,target)
 assert.equal(reopened.dialoguePractice!.rounds[0].id,round.id)
 assert.deepEqual(reopened.dialoguePractice!.rounds[0].responses,[receipt])
 assert.equal(provider.requests.length,2)
})
for(const intent of ['conversation','submit_answer'])test(`结构化出题隔离边界：${intent} 保留原生历史与当前作答绑定`,async()=>{
 const message=intent==='conversation'?'为什么中间项不同？':'中间项不同'
 const context:any={intent,message,messages:structuredClone(generationHistory),practice:{status:'active',target:ask.target,rounds:[{id:'bound',question:ask.question,closed:false,hinted:false,responses:[]}]}}
 const before=structuredClone(context)
 const f=historyProvider([JSON.stringify({...ask,decision:'explain',question:null,assessment:intent==='submit_answer'?{verdict:'correct',quote:message,feedback:'理由正确。'}:null})])
 await f.service.dialoguePracticeTurn(context,true)
 assert.equal(f.requests.length,1)
 const messages=f.requests[0].messages,reference=JSON.parse(messages[1].content)
 assert.deepEqual(messages.slice(2,-1),generationHistory)
 assert.equal(reference.history,undefined)
 if(intent==='conversation')assert.equal(messages.at(-1).content,message)
 else {
  const bound=JSON.parse(messages.at(-1).content)
  assert.equal(bound.studentAnswer,message);assert.equal(bound.currentQuestion.id,'bound')
  assert.equal(bound.currentQuestion.prompt,ask.question.prompt)
  assert.equal(reference.practice.rounds[0].question.answer,undefined)
  assert.equal(reference.practice.rounds[0].question.rubric,undefined)
 }
 assert.deepEqual(context,before)
})


// Minimal public question data from the long-history real-model failure:
// the generic stem is identical, while the mathematical options are new.
const historicalChoiceQuestion = {responseMode:'choice',questionType:'single_choice',multiple:false,prompt:'下列因式分解中，正确的是（　）',answer:'C',rubric:'核对中间项',options:[
 {label:'A',content:'$x^2-10x+25=(x+5)^2$'}, {label:'B',content:'$x^2-4x+16=(x-2)^2$'},
 {label:'C',content:'$x^2-8x+16=(x-4)^2$'}, {label:'D',content:'$x^2-12x+36=(x+6)^2$'},
]}
const freshChoiceQuestion = {...historicalChoiceQuestion,options:[
 {label:'A',content:'$x^2-8x+16=(x+4)^2$'}, {label:'B',content:'$x^2-6x+3=(x-3)^2$'},
 {label:'C',content:'$x^2-6x+9=(x-3)^2$'}, {label:'D',content:'$x^2-10x+25=(x+5)^2$'},
]}
function choiceHistoryContext(question:any=historicalChoiceQuestion) {
 return {intent:'replace_without_assessment',message:'换一道',messages:structuredClone(generationHistory),progress:{correctStreak:0},practice:{status:'active' as const,target:ask.target,rounds:[{id:'previous-choice',question:structuredClone(question),closed:true,hinted:false,responses:[]}]}}
}
test('完整选择题去重：真实失败稿同通用题干但新数学选项直接生成，不消耗修复',async t=>{
 t.mock.method(Math,'random',()=>0.1)
 const f=historyProvider([JSON.stringify({...ask,question:freshChoiceQuestion}),JSON.stringify({...ask,question:freshChoiceQuestion})])
 const context=choiceHistoryContext(),before=structuredClone(context)
 const result=await f.service.dialoguePracticeTurn(context,true)
 assert.deepEqual(result.question?.options,freshChoiceQuestion.options)
 assert.equal(f.requests.length,1,'新完整题目不应因为通用引导句相同而修复/回退')
 assert.deepEqual(JSON.parse(f.requests[0].messages.at(-1).content).previousQuestions,[{prompt:historicalChoiceQuestion.prompt,options:historicalChoiceQuestion.options}])
 assert.deepEqual(context,before)
})
test('desktop rectangle word problem generates in one call with independently checked options', async () => {
 const question = {
  ...freshChoiceQuestion, prompt: '一个长方形花坛长 12 米、宽 7 米，求它的周长。', answer: 'B',
  options: ['19 米', '38 米', '31 米', '84 米'].map((content, index) => ({ label: 'ABCD'[index], content })),
 }
 const f = historyProvider([JSON.stringify({ ...ask, question })])
 const result = await f.service.dialoguePracticeTurn({ intent: 'start_practice', message: '请出一道单选题',
  desktopPhotoSolve: true, practice: { status: 'active', target: '长方形周长', rounds: [] } }, true)
 assert.deepEqual(result.question?.options, question.options)
 assert.equal(result.question?.answer, 'B')
 assert.equal(f.requests.length, 1)
})

test('desktop choice repairs an incomplete stem before requesting independent verification', async t => {
 t.mock.method(Math, 'random', () => 0.1)
 const stages: string[] = []
 const f = historyProvider(request => {
  if (request.messages[0].content.includes('"optionChecks"')) {
   stages.push('verify')
   return JSON.stringify({ optionChecks: freshChoiceQuestion.options.map(({ label }) => ({ label, correct: label === 'C' })) })
  }
  if (request.messages.at(-1)!.content.includes('本次校验原因码：')) {
   stages.push('repair')
   return JSON.stringify({ ...ask, question: freshChoiceQuestion })
  }
  stages.push('generate')
  return JSON.stringify({ ...ask, question: { ...freshChoiceQuestion, prompt: freshChoiceQuestion.prompt + ' $x' } })
 })
 const result = await f.service.dialoguePracticeTurn({ ...choiceHistoryContext(), desktopPhotoSolve: true }, true)
 assert.deepEqual(result.question?.options, freshChoiceQuestion.options)
 assert.deepEqual(stages, ['generate', 'repair', 'verify'])
 assert.match(f.requests[1].messages.at(-1).content, /math\.unclosed/)
})

test('desktop photo only sends unresolved, ambiguous or image-dependent questions for model verification', async () => {
 const options = ['19 米', '38 米', '31 米', '84 米'].map((content, index) => ({ label: 'ABCD'[index], content }))
 const card = { title: '一个长方形花坛长 12 米、宽 7 米，求它的周长。', type: 'single_choice', subject: '数学', options, userAnswer: 'A' }
 const f = historyProvider(request => {
  const { questions } = JSON.parse(request.messages.at(-1)!.content)
  assert.deepEqual(questions.map(({ questionKey }: { questionKey: string }) => questionKey), ['ambiguous', 'image'])
  assert.ok(questions.every((question: object) => !('userAnswer' in question)))
  return JSON.stringify({ results: [
   { questionKey: 'ambiguous', solvable: false },
   { questionKey: 'image', solvable: true, correctAnswer: 'B', analysis: '按图读取长宽以后求周长。' },
  ] })
 })
 const signal = new AbortController().signal
 const local = await f.service.verifyDesktopPhotoReferences([{ questionKey: 'local', card }], 1, signal)
 assert.equal(f.requests.length, 0)
 assert.deepEqual([...local.keys()], ['local'])
 const reference = local.get('local')
 assert.ok(reference && 'correctAnswer' in reference)
 assert.equal(reference.correctAnswer, 'B')
 assert.match(reference.analysis, /38/)
 const mixed = await f.service.verifyDesktopPhotoReferences([
  { questionKey: 'local', card },
  { questionKey: 'ambiguous', card: { ...card, options: options.map((option, index) => index === 0 ? { ...option, content: '38 米' } : option) } },
  { questionKey: 'image', card: { ...card, title: '如图，' + card.title } },
 ], 1, signal)
 assert.equal(f.requests.length, 1)
 assert.deepEqual([...mixed.keys()], ['local', 'image'])
 assert.deepEqual(mixed.get('local'), local.get('local'))
})

test('desktop objective grading uses the saved independent check only for its unchanged question', async () => {
 const optionChecks = freshChoiceQuestion.options.map(({ label }) => ({ label, correct: label === 'C' }))
 const explanation = '展开右侧得到中间项 −6x，常数项为 9。'
 for (const mode of ['correct', 'incorrect', 'changed', 'no-explanation', 'reason']) {
  const f = historyProvider(request => {
   const system = request.messages[0].content
   if (system.includes('独立判分，只使用 currentQuestion')) {
    const { studentAnswer } = JSON.parse(request.messages.at(-1)!.content)
    return JSON.stringify({ ...ask, decision: 'explain', question: null, optionChecks, verifiedAnswers: ['C'], explanation,
     assessment: { verdict: mode === 'reason' ? 'incorrect' : 'correct', quote: studentAnswer, feedback: '理由需说明展开式。' } })
   }
   if (system.includes('"optionChecks"')) return JSON.stringify({ optionChecks, ...(mode === 'no-explanation' ? {} : { explanation }) })
   return JSON.stringify({ ...ask, question: { ...freshChoiceQuestion, requireReason: mode === 'reason' } })
  })
  const { target, store, service } = desktopPracticeFixture('verified-choice-' + mode, f.service)
  const started = await service.learningAction(8, target, { action: 'navigate', viewPhase: 'practice', message: '请出一道单选题', version: 0, requestId: 'verified-choice-open' })
  const round = started.dialoguePractice!.rounds[0]
  assert.equal(f.requests.length, 2)
  assert.doesNotMatch(JSON.stringify(started.dialoguePractice), /verifiedObjectiveAnswer|independentChoiceCheck|fingerprint|展开右侧/)
  if (mode === 'changed') {
   const loaded = await store.load(8, target)
   const current = loaded!.coachingState as ReturnType<typeof newCoaching>
   const changed = structuredClone(current)
   changed.dialoguePractice!.rounds[0].question.options![0].content += '（题面修订）'
   await store.compareAndSwap(8, target, current, changed)
  }
  const message = mode === 'reason' ? JSON.stringify({ answers: [{ id: 'answer', value: 'C' }], reason: '因为看起来一样。' }) : mode === 'incorrect' ? 'A' : 'C'
  const command = { action: 'dialogue_answer', questionId: round.id, message, version: started.version, requestId: 'verified-choice-answer' }
  const answered = await new QuestionCoachingService(store, f.service).learningAction(8, target, command)
  const expected = mode === 'incorrect' || mode === 'reason' ? 'incorrect' : 'correct'
  const receipt = answered.dialoguePractice!.rounds[0].responses[0]
  assert.equal(receipt.verdict, expected, mode)
  assert.equal(receipt.answer, message)
  assert.equal(receipt.requestId, command.requestId)
  assert.equal(answered.canComplete, expected === 'correct')
  if (expected === 'correct') {
   const completed = await service.learningAction(8, target, { action: 'complete', viewPhase: 'guide', message: '', version: answered.version, requestId: 'verified-choice-complete' })
   assert.ok(completed.completion?.completedAt)
  }
  const reopened = await service.coaching(8, target)
  assert.deepEqual(reopened.dialoguePractice!.rounds[0].responses, [receipt])
  assert.equal(f.requests.length, ['correct', 'incorrect', 'no-explanation'].includes(mode) ? 2 : 3, mode)
  if (mode === 'correct') {
   const saved = (await store.load(8, target))!.coachingState as ReturnType<typeof newCoaching>
   await f.service.dialoguePracticeTurn({ intent: 'conversation', message: '为什么？', practice: saved.dialoguePractice!, desktopPhotoSolve: true }, true)
   assert.doesNotMatch(f.requests.at(-1)!.messages[1].content, /verifiedObjectiveAnswer|independentChoiceCheck|fingerprint/)
  }
 }
})

test('桌面英语单选旧题用同题独立复核恢复判分并保留不确定状态', async t => {
 const modes = ['consistent', 'missing', 'conflicting', 'wrong', 'ambiguous', 'insufficient', 'disagreement', 'reason', 'another-subject'] as const
 for (const item of englishPhotoChoices) for (const mode of modes) await t.test(item.correct + '/' + mode, async () => {
  const options = item.words.map((content, index) => ({label: 'ABCD'[index], content}))
  const check = (correct: string) => options.map(({label}) => ({label, correct: label === correct}))
  const verified = check(item.correct)
  const checkedFirst = ['consistent', 'conflicting', 'disagreement'].includes(mode) ? verified
   : mode === 'ambiguous' ? options.map(({label}) => ({label, correct: label === item.correct || label === 'A'})) : undefined
  const question = {...freshChoiceQuestion, prompt: item.stem, options, answer: item.correct,
   requireReason: mode === 'reason', rubric: '按句子的时态选择正确形式。'}
  let isolatedChecks = 0
  let combinedChecks = 0
  const f = historyProvider(request => {
   const system = request.messages[0].content
   const input = JSON.parse(request.messages.at(-1)!.content)
   if (system.includes('独立判分，只使用 currentQuestion')) {
    combinedChecks++
    return JSON.stringify({...ask, decision: 'explain', question: null, optionChecks: checkedFirst,
     verifiedAnswers: mode === 'ambiguous' ? null : mode === 'consistent' ? [item.correct] : ['A'], explanation: item.explanation,
     assessment: {verdict: 'unclear', quote: input.studentAnswer, feedback: '证据不足。'}})
   }
   if (system.includes('optionChecks')) {
    isolatedChecks++
    assert.deepEqual(input, {prompt: item.stem, options}, '独立核对只取当前题面与选项')
    return JSON.stringify({optionChecks: isolatedChecks === 1 ? verified
     : mode === 'disagreement' ? check('A')
      : mode === 'insufficient' ? options.map(({label}) => ({label, correct: null})) : verified,
     ...(isolatedChecks === 1 ? {} : {explanation: item.explanation})})
   }
   return JSON.stringify({...ask, question})
  })
  const {target, service, store} = desktopPracticeFixture('english-' + item.correct + '-' + mode, f.service, mode === 'another-subject' ? '数学' : '英语')
  const opened = await service.learningAction(8, target, {action: 'navigate', viewPhase: 'practice',
   message: '请出一道单选题', version: 0, requestId: 'english-open'})
  const current = (await store.load(8, target)).coachingState as ReturnType<typeof newCoaching>
  const historical = structuredClone(current)
  // The nominated legacy rules apply to questions saved before an independent proof was recorded.
  delete historical.dialoguePractice!.rounds[0].question.verifiedObjectiveAnswer
  await store.compareAndSwap(8, target, current, historical)
  const round = opened.dialoguePractice!.rounds[0]
  const message = mode === 'wrong' ? 'A' : mode === 'reason'
   ? JSON.stringify({answers: [{id: 'answer', value: item.correct}], reason: '因为这是现在式。'})
   : item.correct
  const command = {action: 'dialogue_answer', questionId: round.id, message, version: opened.version, requestId: 'english-answer'}
  const answered = await service.learningAction(8, target, command)
  const responses = answered.dialoguePractice!.rounds[0].responses
  assert.equal(responses.length, 1)
  const expected = ['consistent', 'missing', 'conflicting'].includes(mode) ? 'correct' : mode === 'wrong' ? 'incorrect' : 'unclear'
  assert.equal(responses[0].verdict, expected)
  assert.equal(responses[0].answer, message)
  assert.equal(answered.canComplete, expected === 'correct')
  assert.equal(combinedChecks, 1)
  assert.equal(isolatedChecks, ['missing', 'conflicting', 'wrong', 'insufficient', 'disagreement', 'another-subject'].includes(mode) ? 2 : 1)
  if (expected !== 'unclear') assert.ok(responses[0].feedback.includes(item.explanation))
  assert.deepEqual(await service.learningAction(8, target, command), answered)
  if (expected === 'correct') {
   const completed = await service.learningAction(8, target, {action: 'complete', viewPhase: 'guide',
    message: '', version: answered.version, requestId: 'english-complete'})
   const reopened = await service.coaching(8, target)
   assert.ok(completed.completion?.completedAt)
   assert.deepEqual(reopened.completion, completed.completion)
  }
  assert.deepEqual((await service.coaching(8, target)).dialoguePractice!.rounds[0].responses, responses)
 })
})

for(const defect of ['relabel','missing','empty','partial','invalid','non-choice'])test(`完整选择题去重：${defect} 仍拒绝相同历史题目且只修复一次`,async t=>{
 t.mock.method(Math,'random',()=>0.1)
 let previous:any=structuredClone(historicalChoiceQuestion),question:any=structuredClone(historicalChoiceQuestion)
 if(defect==='relabel')question={...question,prompt:' '+question.prompt+' ',answer:'B',rubric:'修改参考判据不能变成新题',options:[...question.options].reverse().map((option:any,index:number)=>({label:String.fromCharCode(65+index),content:' '+option.content.toUpperCase()+' '}))}
 if(defect==='missing')previous.options=undefined
 if(defect==='empty')previous.options=[]
 if(defect==='partial')previous.options=previous.options.slice(0,1)
 if(defect==='invalid')previous.options[0].content=7
 if(defect==='non-choice')previous={...previous,responseMode:'open',questionType:undefined,options:[]}
 const context=choiceHistoryContext(previous),before=structuredClone(context)
 const f=historyProvider([JSON.stringify({...ask,question}),JSON.stringify({...ask,question})])
 await assert.rejects(()=>f.service.dialoguePracticeTurn(context,true),(error:any)=>{
  assert.deepEqual(error.validationDiagnostic,{initial:'question.prompt.duplicate',repair:'question.prompt.duplicate'});return true
 })
 assert.equal(f.requests.length,2)
 assert.deepEqual(context,before)
})
for(const fresh of [false,true])test(`完整选择题去重：拍题owner ${fresh?'保存合法新选项':'真重复有界安全回退'}，无评估且重放不再调用模型`,async t=>{
 t.mock.method(Math,'random',()=>0.1)
 const target={kind:'photo-session' as const,id:'complete-question-duplicate'}
 let state:any={...newCoaching(),dialoguePractice:choiceHistoryContext().practice}
 state.dialoguePractice.rounds[0].closed=false
 const before=structuredClone(state.dialoguePractice)
 const draft=JSON.stringify({...ask,question:fresh?freshChoiceQuestion:historicalChoiceQuestion})
 const verified=JSON.stringify({optionChecks:freshChoiceQuestion.options.map(({label})=>({label,correct:label===freshChoiceQuestion.answer}))})
 const f=historyProvider([draft,fresh?verified:draft])
 const store:QuestionCoachingStore={
  async load(userId,requested){assert.equal(userId,8);assert.deepEqual(requested,target);return{id:target.id,userId,target,coachingState:structuredClone(state),question:{title:'分解因式',options:[],knowledgePoints:[]},userAnswer:'B',correctAnswer:'A',difficulty:null,hasSourceImage:false,readConversation:async()=>null,readTraining:async()=>null,readHistory:async()=>[]}},
  async compareAndSwap(userId,requested,expected,next){assert.equal(userId,8);assert.deepEqual(requested,target);assert.deepEqual(state,expected);state=JSON.parse(JSON.stringify(next));return structuredClone(state)},
  async saveImageAndState(){throw Error('unused')},async readImage(){throw Error('unused')},async readSourceImage(){throw Error('unused')},
 }
 const service=new QuestionCoachingService(store,f.service),command={action:'dialogue_adjust',message:'换一道',version:0,requestId:'full-duplicate-0001'}
 const result=await service.learningAction(8,target,command)
 assert.equal(f.requests.length,2)
 if(fresh) assert.match(f.requests[1].messages[0].content,/不使用出题者参考答案/)
 assert.equal(result.dialoguePending,undefined);assert.equal(result.canComplete,false)
 if(fresh){
  assert.equal(state.dialoguePractice.rounds.length,2)
  assert.deepEqual(state.dialoguePractice.rounds[0],{...before.rounds[0],closed:true})
  assert.deepEqual(state.dialoguePractice.rounds[1].question.options,freshChoiceQuestion.options)
  assert.equal(result.dialoguePractice!.rounds[1].id,command.requestId)
  assert.deepEqual(result.dialoguePractice!.rounds[1].responses,[])
 }else{
  assert.deepEqual(state.dialoguePractice.rounds,before.rounds)
  assert.match(result.messages.at(-1)!.content,/暂时没准备好/)
 }
 assert.equal(result.dialoguePractice!.progress.assessed,0)
 assert.deepEqual(await service.learningAction(8,target,command),result);assert.equal(f.requests.length,2)
})
