import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
function fixture() {
 const row:any={id:7,userId:8,coachingState:{version:0,phase:'guide',messages:[]},uploadCoachCard:{},userAnswer:'B',correctAnswer:'A',question:{title:'分解因式',type:'single_choice',options:[],knowledgePoints:[]}}
 const references:any[]=[], reads:any[]=[], sets:any[]=[], questions:any[]=[]
 const prisma:any={wrongQuestion:{findFirst:async(query:any)=>{reads.push(query);return query.where.userId===8?structuredClone(row):null},updateMany:async({where,data}:any)=>{if(JSON.stringify(where.coachingState.equals)!==JSON.stringify(row.coachingState))return{count:0};Object.assign(row,structuredClone(data));return{count:1}}},studentWrongQuestionSourceImage:{findFirst:async()=>null},studentUploadedWrongQuestionTrainingSet:{findFirst:async({where}:any)=>structuredClone(sets.filter(s=>(!where.status||s.status===where.status)&&(!where.attempt||s.attempt===where.attempt)).at(-1)||null),findMany:async()=>structuredClone(sets),create:async({data}:any)=>{const s={...data,id:sets.length+1};sets.push(s);return s},updateMany:async({where,data}:any)=>{const s=sets.find(s=>s.id===where.id&&(!where.status||s.status===where.status));if(!s)return{count:0};Object.assign(s,data);return{count:1}}},questionBank:{findFirst:async()=>({id:1}),update:async()=>({})},question:{create:async({data}:any)=>{const q={...data,id:questions.length+1,options:data.options.create};questions.push(q);return q},findMany:async({where}:any)=>questions.filter(q=>where.id.in.includes(q.id)),findFirst:async({where}:any)=>questions.find(q=>q.id===where.id)}}
 prisma.$transaction=async(fn:any)=>fn(prisma)
 let correct=true,calls=0
 const ai:any={learningMap:async(reference:any)=>{references.push(reference);calls++;return '完整解题、关键知识、易错点、自检'},async *learningMapStream(reference:any){references.push(reference);yield{type:'first_content'};yield{type:'delta',content:'## 最终答案'};yield{type:'completed',content:'## 最终答案\n\n答案\n\n## 关键知识\n\n知识\n\n## 完整解题\n\n### 解题思路\n\n过程\n\n## 易错点\n\n易错\n\n## 怎样检查\n\n检查'}},generateSingleVariant:async()=>({title:`变式${questions.length}`,type:'fill_blank',difficulty:1,correctAnswer:'(x-4)^2',analysis:'中间项为-8x',options:[]}),assessVariant:async()=>({correct,feedback:correct?'正确':'注意中间项符号'}),discussLearning:async(input:any)=>{references.push(input);return({reply:'关键理由正确，可以直接练习。'})}}
 return{service:new StudentUploadedWrongQuestionService(prisma,ai) as any,ai,row,sets,questions,references,reads,setCorrect:(v:boolean)=>{correct=v},calls:()=>calls}
}
test('地图保存后重读不重复调用，历史读取不触发AI，越权拒绝',async()=>{const f=fixture();const a=await f.service.prepareLearningMap(8,7);assert.match(a.learningMap.content,/完整解题/);await f.service.prepareLearningMap(8,7);assert.equal(f.calls(),1);assert.equal((await f.service.learningHistory(8,7)).learningMap.content,a.learningMap.content);await assert.rejects(()=>f.service.prepareLearningMap(9,7),/错题不存在/)})
test('流式地图只在完整内容到达后保存',async()=>{const f=fixture(),events:any[]=[];for await(const event of f.service.prepareLearningMapStream(8,7))events.push(event);assert.deepEqual(events.map(event=>event.type),['answer_preview','first_content','delta','completed']);assert.match(f.row.coachingState.learningMap.content,/## 最终答案/);assert.equal(f.row.coachingState.version,1)})
test('学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图', async () => {
 const f=fixture(), diagram={type:'geometry',points:[{id:'A',label:'A',x:50,y:10},{id:'B',label:'B',x:10,y:85},{id:'C',label:'C',x:90,y:85}],segments:[{from:'A',to:'B'},{from:'B',to:'C'},{from:'C',to:'A'}]}
 let diagramCalls=0
 f.ai.learningMapDiagram=async()=>{diagramCalls++;return diagram}
 const first=await f.service.prepareLearningMap(8,7)
 assert.equal(first.learningMap.diagram,undefined)
 assert.equal(diagramCalls,0)
 assert.equal(f.row.coachingState.version,1)
 f.row.coachingState.learningMap={content:'已有完整讲解',recordedAt:'2026-09-12'}
 const completed=await f.service.prepareLearningMapDiagram(8,7)
 assert.equal(completed.learningMap.content,'已有完整讲解')
 assert.deepEqual(completed.learningMap.diagram,diagram)
 assert.equal(diagramCalls,1)
 assert.equal(f.row.coachingState.version,2)
})
test('一道正确结束本轮，重放不重复提交，不写长期掌握',async()=>{const f=fixture();await f.service.prepareLearningMap(8,7);await f.service.learningAction(8,7,{version:1,requestId:'enter-001',action:'practice',message:''});const v=await f.service.prepareSinglePractice(8,7);assert.equal(v.training.questions.length,1);const b={version:v.version,requestId:'answer-001',attempt:1,questionId:1,answer:'(x-4)^2'};assert.equal((await f.service.answerSinglePractice(8,7,b)).phase,'review');assert.equal(f.sets[0].submittedAnswers.length,1);assert.notEqual(f.row.isMastered,1);assert.equal(f.row.wrongCount,0);assert.equal((await f.service.answerSinglePractice(8,7,b)).phase,'review');await assert.rejects(()=>f.service.answerSinglePractice(8,7,{...b,answer:'changed'}),/变化|冲突/)})
test('答错保留反馈，再生成新题，错误历史不覆盖',async()=>{const f=fixture();f.row.coachingState.phase='practice';f.setCorrect(false);const v=await f.service.prepareSinglePractice(8,7);const n=await f.service.answerSinglePractice(8,7,{version:v.version,requestId:'answer-002',attempt:1,questionId:1,answer:'wrong'});assert.equal(n.phase,'practice');assert.equal(n.results[0].correct,false);const r=await f.service.prepareSinglePractice(8,7);assert.equal(r.training.attempt,2);assert.notEqual(r.training.questions[0].id,1);assert.equal(f.sets[0].submittedAnswers[0].answer,'wrong')})
test('过期版本和非当前题拒绝提交',async()=>{const f=fixture();f.row.coachingState.phase='practice';await f.service.prepareSinglePractice(8,7);await assert.rejects(()=>f.service.answerSinglePractice(8,7,{version:0,requestId:'answer-003',attempt:1,questionId:1,answer:'x'}),/进度已更新/);await assert.rejects(()=>f.service.answerSinglePractice(8,7,{version:1,requestId:'answer-004',attempt:1,questionId:999,answer:'x'}),/当前/)})

test('地图和追问读取本人档案年级，只投影年级名称且不泄漏档案',async()=>{
 const f=fixture();f.row.user={studentProfile:{grade:{name:'八年级'}}}
 const state=await f.service.prepareLearningMap(8,7)
 await f.service.learningAction(8,7,{version:state.version,requestId:'grade-chat-001',action:'chat',message:'我已经完成分组，下一步怎么做？'})
 assert.equal(f.references.length,2)
 assert.equal(f.references[0].grade,'八年级');assert.equal(JSON.parse(f.references[1].messages[0].content).learnerGrade,'八年级');assert.equal(f.references[1].messages.some((message:any)=>message.content.includes('studentProfile')),false)
 assert.deepEqual(f.reads[0].include.user,{select:{studentProfile:{select:{grade:{select:{name:true}}}}}})
 assert.equal('user' in state,false)
 const missing=fixture();await missing.service.prepareLearningMap(8,7);assert.equal(missing.references[0].grade,null)
})
