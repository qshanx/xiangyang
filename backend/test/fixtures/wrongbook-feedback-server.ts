// Local acceptance fixture: real controller/service and streamed model adapter,
// synthetic learner/question and in-memory persistence. No production credentials.
import { createServer } from 'node:http'
import { StudentUploadedWrongQuestionController } from '../../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
const fullMap = '## 最终答案\n\nA，$(x-3)^2$。\n\n## 关键知识\n\n常数项是不含字母的项，本题是 9；一次项是 $-6x$。\n\n$$a^2-2ab+b^2=(a-b)^2$$\n\n## 完整解题\n\n### 解题思路\n\n对照首尾两项，取 $a=x$、$b=3$，因为 9=3^2。\n\n$$-2ab=-2\\times x\\times3=-6x$$\n\n三项符合公式，所以得到 $(x-3)^2$。\n\n## 易错点\n\n(x+3)^2 展开后的中间项是正的 $6x$。\n\n## 怎样检查\n\n展开结果，逐项核对与原式一致。'
const row:any={id:7,userId:8,userAnswer:'B',correctAnswer:'A',coachingState:{version:0,phase:'guide',messages:[]},uploadCoachCard:{stepHints:['用完全平方公式'],knowledgePoints:['完全平方公式']},user:{studentProfile:{grade:{name:'七年级'}}},question:{title:'分解因式：$x^2-6x+9$ =（ ）',type:'single_choice',options:[{label:'A',content:'(x-3)^2'},{label:'B',content:'(x+3)^2'}],subject:{name:'数学'},knowledgePoints:[]}}
const prisma:any={aiModel:{findMany:async()=>[{id:1,provider:'openai',modelCode:'fixture'}]},wrongQuestion:{findFirst:async({where}:any)=>where.userId===8&&where.id===7?structuredClone(row):null,updateMany:async({where,data}:any)=>{if(JSON.stringify(where.coachingState.equals)!==JSON.stringify(row.coachingState))return {count:0};Object.assign(row,data);return {count:1}}},studentWrongQuestionSourceImage:{findFirst:async()=>null},studentUploadedWrongQuestionTrainingSet:{findFirst:async()=>null,findMany:async()=>[]}}
let failOnce = true
const ai=new StudentWrongQuestionAiAnalysisService(prisma,{} as any,{async complete(input:any) {
 const reference=JSON.parse(input.messages[1].content), message=input.messages.at(-1).content
 if (!input.messages[0].content.includes('自适应练习')) return {content:JSON.stringify({reply:input.messages[0].content.includes('反思回顾')?'下次你会怎样检查中间项的符号？':'为什么中间项是负的？试着用自己的话解释。'})}
 if (message.includes('失败测试') && failOnce) { failOnce=false; throw new Error('fixture model failed') }
 const current=reference.practice.rounds.at(-1)
 const correct=message.includes('中间项不同')
 const question={responseMode:'open',prompt:`第 ${reference.practice.rounds.length+1} 道：$x^2-8x+9$ 能否写成 $(x-3)^2$？说明依据。`,answer:'不能',rubric:'核对中间项'}
 const finish=correct && reference.progress.correctStreak >= 1
 const turn={hintProvided:false,target:'核对完全平方公式的中间项',reply:correct?'你检查了中间项。':'结合刚才的讨论，检查中间项。',reason:correct?'能够独立识别不符合公式的反例':'继续核对符号与系数',decision:finish?'explain':'ask',question:finish?null:question,assessment:current&&!current.closed?{verdict:correct?'correct':'incorrect',quote:message,feedback:correct?'判断和依据正确。':'不能只看首尾项，还要核对中间项。'}:null}
 return {content:JSON.stringify(turn)}
 },async *stream(input:any){const isMap=input.messages[0].content.includes('按题目复杂度组织完整讲解');const fail=input.messages.at(-1).content.includes('断流测试');const parts=isMap?[fullMap.slice(0,50),fullMap.slice(50)]:['常数项是没有字母的项。本题满足 $9=3^','2$，因此常数项是 9。'];yield {content:parts[0]};await new Promise(resolve=>setTimeout(resolve,800));if(fail)throw new Error('fixture interruption');yield {content:parts[1]}}} as any,{resolve:()=> 'fixture'} as any)
const service=new StudentUploadedWrongQuestionService(prisma,ai)
const controller=new StudentUploadedWrongQuestionController(service)
createServer(async(req,res:any)=>{res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:5327');res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization');if(req.method==='OPTIONS'){res.end();return}res.status=(code:number)=>{res.statusCode=code;return res};const user={user:{id:8,roles:['student']}};try{let raw='';for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):{};const path=req.url||'';if(path.endsWith('/map/stream')){await controller.mapStream(7,user,res);return}if(path.endsWith('/action/stream')){await controller.actionStream(7,user,body,res);return}const result=path.endsWith('/action')?await controller.action(7,user,body):path.endsWith('/history')?await controller.history(7,user):await controller.coaching(7,user);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))}catch(error:any){res.statusCode=error.status||500;res.end(JSON.stringify({message:error.message}))}}).listen(5328,'127.0.0.1',()=>console.log('fixture ready 5328'))
