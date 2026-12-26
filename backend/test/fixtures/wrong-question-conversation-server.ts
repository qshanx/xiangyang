// Local-only acceptance server. Actual Nest controller, coach adapter, Prisma and PostgreSQL;
// only the upstream model and login identity are controlled synthetic fixtures.
import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { mkdtempSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StudentUploadedWrongQuestionController } from '../../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
const url=process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
if(!url||!/^postgresql:\/\/conversation_test@127\.0\.0\.1:\d+\/natural_conversation$/.test(url))throw new Error('Use the dedicated local synthetic database only')
const prisma=new PrismaClient({datasources:{db:{url}}})
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms))
let learnerId=0;const failedRequests=new Set<string>();const droppedRequests=new Set<string>();let failedReads=0;let pendingFailedRead=false
const model:any={
 async *stream(input:any){
  const last=input.messages.at(-1).content;const text=typeof last==='string'?last:JSON.stringify(last)
  if(input.messages.some((m:any)=>m.role==='user'&&JSON.stringify(m.content).includes('计算 1/2 + 3/4。'))){
   yield {content:'@calculate{"expressions":["1/2+3/4"],"original":true}'};return
  }
  if(text.includes('填空题卡测试')){yield {content:'填写题卡即可。\n[AI_COACH_QUESTION]'+JSON.stringify({id:'fill-card-1',type:'fill_blank',stem:'$6\\times7$ 等于多少？',placeholder:'填写数值'})+'[/AI_COACH_QUESTION]'};return}
  if(text.includes('损坏题卡测试')){yield {content:'我们可以继续讨论。\n[AI_COACH_QUESTION]{not-json}[/AI_COACH_QUESTION]'};return}
  if(text.includes('选择题卡测试')){yield {content:'请在题卡作答。\n'};await delay(600);yield {content:'[AI_COACH_QUESTION]'+JSON.stringify({id:'choice-card-1',type:'single_choice',stem:'$1+1$ 等于多少？',options:[{label:'A',text:'1'},{label:'B',text:'2'},{label:'C',text:'3'},{label:'D',text:'4'}]})+'[/AI_COACH_QUESTION]'};return}
  if(text.includes('[AI_COACH_ANSWER]')){yield {content:'已收到题卡答案 '+JSON.parse(text.match(/\[AI_COACH_ANSWER\]([\s\S]*?)\[\/AI_COACH_ANSWER\]/)![1]).answer};return}
  const stage=input.messages[0].content.includes('自然对话练习')?'practice':input.messages[0].content.includes('反思回顾')?'review':'guide'
  yield {content:stage==='practice'?'请先核对中间项。':'我们先看这道题。'}
  await delay(text.includes('慢速')?2500:600)
  const failureKey=JSON.stringify(input.messages[1])+text
  if(text.includes('断流')&&!failedRequests.has(failureKey)){failedRequests.add(failureKey);pendingFailedRead=text==='断流测试，请保留我的问题';throw new Error('synthetic interruption')}
  yield {content:stage==='practice'?'\n\n试一试：$x^2-4x+4$ 如何分解因式？请直接说出答案。':stage==='review'?'\n\n你已经注意到中间项。下次准备如何检查？':'\n\n$x^2-6x+9=(x-3)^2$，展开核对中间项 $-6x$。'}
 },
 async complete(input:any){
  const system=input.messages[0].content
  if(system.includes('optionChecks')) {
   const { prompt, options } = JSON.parse(input.messages.at(-1).content)
   if (prompt !== '$1+1$ 等于多少？') throw new Error('Unexpected objective card fixture')
   return { content: JSON.stringify({ optionChecks: options.map(({ label, content }: any) => ({ label, correct: content === '2' })) }) }
  }
  if(system.includes('后台整理')){
   const context=JSON.parse(input.messages[1].content)
   const original=context.messages.find((m:any)=>m.id.startsWith('source:'))
   const answer=context.messages.find((m:any)=>m.id.startsWith('source-answer:')&&context.coveredMessageIds.includes(m.id))
   const items=original&&answer?[{questionMessageId:original.id,answerMessageId:answer.id,questionQuote:original.content,answerQuote:answer.content,reason:'原始作答的中间项符号需要核对。'}]:[]
   return {content:JSON.stringify({coveredMessageIds:context.coveredMessageIds,summary:'本轮练习了完全平方公式；图片转录和错因仍需核对。',items})}
  }
  if(system.includes('transcription'))return {content:JSON.stringify({transcription:'x^2-6x+9，我写成了 (x+3)^2。',reply:'请核对识别内容。'})}
  throw new Error('Unexpected non-streaming foreground model call')
 }
}
const modelPrisma=new Proxy(prisma,{get(target,key){if(key==='aiModel')return {findMany:async()=>[{id:1,provider:'deepseek',modelCode:'deepseek-flash',connectionStatus:1}]};return Reflect.get(target,key)}})
const coach=new StudentWrongQuestionAiAnalysisService(modelPrisma,{} as any,model,{enabled:true,resolve:()=> 'synthetic-coach'} as any)
const service=new StudentUploadedWrongQuestionService(prisma,coach)
@Module({controllers:[StudentUploadedWrongQuestionController],providers:[{provide:StudentUploadedWrongQuestionService,useValue:service}]})
class AcceptanceModule{}
async function main(){
 const user=await prisma.user.findFirst({where:{username:{startsWith:'natural-test-'}},orderBy:{id:'desc'}})||await prisma.user.create({data:{username:'natural-test-'+Date.now(),password:'synthetic-only',name:'本地验收学生'}});learnerId=user.id
 const app=await NestFactory.create(AcceptanceModule,{logger:['error']});app.setGlobalPrefix('api')
 app.use((req:any,res:any,next:any)=>{
  req.user={id:learnerId,roles:['student']}
  // Keep the failed reply visible while its authoritative recovery read is pending.
  if(req.method==='GET'&&/\/coaching$/.test(req.path)&&pendingFailedRead){pendingFailedRead=false;setTimeout(next,500);return}
  if(req.method==='GET'&&/\/coaching$/.test(req.url)&&failedReads>0){failedReads--;res.status(503).json({message:'synthetic temporary read outage'});return}
  const write=res.write.bind(res)
  res.write=(chunk:any,...rest:any[])=>{if(!droppedRequests.has(req.url)&&String(chunk).startsWith('event: accepted')&&String(chunk).includes('丢失确认')){droppedRequests.add(req.url);failedReads=1;res.end();return false}return write(chunk,...rest)}
  next()
 })
 const http=app.getHttpAdapter().getInstance()
 // Disposable local login for manual Computer Use acceptance; no production identity.
 http.post('/api/auth/login',require('express').json(),(req:any,res:any)=>{
  if(req.body?.username!=='natural-local'||req.body?.password!=='synthetic-only')return res.status(401).json({message:'仅支持本地验收账号'})
  res.json({accessToken:'synthetic-acceptance',activeRole:'student',availableRoles:['student']})
 })
 http.get('/api/auth/me',(_:any,res:any)=>res.json({activeRole:'student',availableRoles:['student']}))
 http.post('/api/acceptance/legacy-question',async(_:any,res:any,next:any)=>{
  try{
   const recognized={title:'计算 1/2 + 3/4。',type:'short_answer',subject:null,knowledgePoints:[],difficulty:2,userAnswer:'1',correctAnswer:'5/4',errorReason:'待确认',remediation:'',stepHints:[],analysis:'',pitfalls:[],options:[],variants:[]}
   const draft=await prisma.studentUploadedWrongQuestionDraft.create({data:{userId:learnerId,recognized,expiresAt:new Date(Date.now()+60000)}})
   res.json(await service.confirm(learnerId,{draftId:draft.id}))
  }catch(error){next(error)}
 })
 http.post('/api/acceptance/image-conversations',require('express').json({limit:'1mb'}),async(req:any,res:any,next:any)=>{
  try{
   const data=Buffer.from(String(req.body?.data||''),'base64')
   if(!data.length||data.length>10*1024*1024)return res.status(400).json({message:'图片内容无效'})
   const directory=mkdtempSync(join(tmpdir(),'xiangyang-acceptance-image-')),path=join(directory,'source.png')
   writeFileSync(path,data)
   try{res.json(await service.startImageConversation(learnerId,{path,filename:'source.png',originalname:'source.png',mimetype:'image/png',size:data.length},{requestId:req.body?.requestId,userAnswer:req.body?.userAnswer||''}))}
   finally{try{unlinkSync(path)}catch{}}
  }catch(error){next(error)}
 })
 http.get('/api/student/wrong-questions',async(_:any,res:any)=>{const rows=await prisma.wrongQuestion.findMany({where:{userId:learnerId},orderBy:{createdAt:'desc'},include:{question:true}});res.json(rows.map(r=>({id:r.id,questionId:r.questionId,title:r.question.title,questionType:r.question.type,resolved:false,coachingStarted:true,sourceCourseName:'',sourceLessonTitle:'',knowledgePoints:[],options:[],userAnswer:r.userAnswer,correctAnswer:'',analysis:'',errorReason:'',createdAt:r.createdAt,wrongCount:1})))})
 http.post('/api/acceptance/collect',async(_:any,res:any)=>{await service.collectConversations();res.json({ok:true})})
 http.get('/api/acceptance/state',async(_:any,res:any)=>res.json(await prisma.wrongQuestion.findMany({where:{userId:learnerId},select:{id:true,coachingState:true}})))
 // CI serves the built Vue application on the same origin: browser requests reach
 // the actual controller/service/database, with no Puppeteer HTTP interception.
 if(process.env.CORE_CI_FRONTEND_DIST){
  const express=require('express'),path=require('node:path')
  const dist=path.resolve(process.env.CORE_CI_FRONTEND_DIST)
  http.use(express.static(dist))
  http.get(/^(?!\/api\/).*/,(_:any,res:any)=>res.sendFile(path.join(dist,'index.html')))
 }
 const port=Number(process.env.CORE_CI_PORT||55452)
 await app.listen(port,'127.0.0.1');console.log(`Synthetic automation only ready on ${port}`)
 process.on('SIGTERM',async()=>{await app.close();await prisma.$disconnect();process.exit(0)})
}
void main()
