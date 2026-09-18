// Local-only acceptance server. Actual Nest controller, coach adapter, Prisma and PostgreSQL;
// real configured model, synthetic login and isolated records. Local routing override does not test production model selection.
import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'node:fs'
import { parse } from 'dotenv'
import { WrongQuestionAiRequest } from '../../src/student/wrong-question-ai-request'
import { ChatGatewayRouting } from '../../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { proxyFetch } from '../../src/common/proxy-fetch'
import { AdapterRegistry } from '../../src/ai-models/adapters/adapter-registry'
import { StudentUploadedWrongQuestionController } from '../../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
const url=process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
if(!url||!/^postgresql:\/\/conversation_test@127\.0\.0\.1:55449\/natural_real_conversation$/.test(url))throw new Error('Use the dedicated local synthetic database only')
const prisma=new PrismaClient({datasources:{db:{url}}})
let learnerId=0
// Local real-model acceptance: credentials remain in memory and are never copied to the test DB.
const sourceEnv=parse(readFileSync('/Users/daoer/D 盘/PythonProject/电商/xiangyang/backend/.env'))
if(!/^postgres(?:ql)?:\/\/[^@]+@localhost:5432\//.test(sourceEnv.DATABASE_URL||''))throw new Error('Expected existing local model configuration')
process.env.ENCRYPTION_KEY=sourceEnv.ENCRYPTION_KEY
if(sourceEnv.HTTPS_PROXY)process.env.HTTPS_PROXY=sourceEnv.HTTPS_PROXY
let configuredModel:any
const directRequest=new WrongQuestionAiRequest(new AdapterRegistry(),{} as any,ChatGatewayRouting.disabled(),proxyFetch)
const model:any={
 async *stream(input:any){for await(const content of directRequest.stream({model:configuredModel,messages:input.messages,maxTokens:input.maxTokens||3000,temperature:0.3,purpose:'guidance',signal:input.signal}))yield {content}},
 async complete(input:any){const content=await directRequest.complete({model:configuredModel,messages:input.messages,maxTokens:input.maxTokens||6000,temperature:0.3,purpose:'generation',signal:input.signal});return {content}}
}
const modelPrisma=new Proxy(prisma,{get(target,key){if(key==='aiModel')return {findMany:async()=>[configuredModel]};return Reflect.get(target,key)}})
const coach=new StudentWrongQuestionAiAnalysisService(modelPrisma,new AdapterRegistry(),model,{enabled:true,resolve:()=> 'local-configured-model'} as any)
const service=new StudentUploadedWrongQuestionService(prisma,coach)
@Module({controllers:[StudentUploadedWrongQuestionController],providers:[{provide:StudentUploadedWrongQuestionService,useValue:service}]})
class AcceptanceModule{}
async function main(){
 const sourceDb=new PrismaClient({datasources:{db:{url:sourceEnv.DATABASE_URL}}});try{configuredModel=await sourceDb.aiModel.findUnique({where:{id:2}});if(!configuredModel||configuredModel.connectionStatus!==1)throw new Error('Configured model is unavailable')}finally{await sourceDb.$disconnect()}
 const user=await prisma.user.findFirst({where:{username:{startsWith:'natural-real-'}},orderBy:{id:'desc'}})||await prisma.user.create({data:{username:'natural-real-'+Date.now(),password:'synthetic-only',name:'本地验收学生'}});learnerId=user.id
 const app=await NestFactory.create(AcceptanceModule,{logger:['error']});app.setGlobalPrefix('api')
 app.use((req:any,res:any,next:any)=>{
  req.user={id:learnerId,roles:['student']}
  next()
 })
 const http=app.getHttpAdapter().getInstance()
 // Disposable local login for manual Computer Use acceptance; no production identity.
 http.post('/api/auth/login',require('express').json(),(req:any,res:any)=>{
  if(req.body?.username!=='natural-local'||req.body?.password!=='synthetic-only')return res.status(401).json({message:'仅支持本地验收账号'})
  res.json({accessToken:'synthetic-acceptance',activeRole:'student',availableRoles:['student']})
 })
 http.get('/api/auth/me',(_:any,res:any)=>res.json({activeRole:'student',availableRoles:['student']}))
 http.get('/api/student/wrong-questions',async(_:any,res:any)=>{const rows=await prisma.wrongQuestion.findMany({where:{userId:learnerId},orderBy:{createdAt:'desc'},include:{question:true}});res.json(rows.map(r=>({id:r.id,questionId:r.questionId,title:r.question.title,questionType:r.question.type,resolved:false,coachingStarted:true,sourceCourseName:'',sourceLessonTitle:'',knowledgePoints:[],options:[],userAnswer:r.userAnswer,correctAnswer:'',analysis:'',errorReason:'',createdAt:r.createdAt,wrongCount:1})))})
 http.post('/api/acceptance/collect',async(_:any,res:any)=>{await service.collectConversations();res.json({ok:true})})
 http.get('/api/acceptance/state',async(_:any,res:any)=>res.json(await prisma.wrongQuestion.findMany({where:{userId:learnerId},select:{id:true,coachingState:true}})))
 await app.listen(55450,'127.0.0.1');console.log('Real model acceptance ready on 55450')
 process.on('SIGTERM',async()=>{await app.close();await prisma.$disconnect();process.exit(0)})
}
void main().catch(()=>{console.error('Real model acceptance startup failed; no credentials logged');process.exitCode=1})
