// Loopback-only Eval environment: real controller/service/Prisma, dedicated test identity.
// Mode controlled validates the harness; mode real uses a read-only local model config.
import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'node:fs'
import { parse } from 'dotenv'
import { AdapterRegistry } from '../../src/ai-models/adapters/adapter-registry'
import { StudentUploadedWrongQuestionController } from '../../src/student/student-uploaded-wrong-question.controller'
import { StudentUploadedWrongQuestionService } from '../../src/student/student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
const url=process.env.WRONGBOOK_EVAL_DATABASE_URL
if(!url||!/^postgresql:\/\/conversation_test@127\.0\.0\.1:\d+\/wrongbook_eval$/.test(url)) throw new Error('Dedicated local wrongbook_eval database required')
const mode=process.env.WRONGBOOK_EVAL_MODEL_KIND||'controlled'
if(!['controlled','real'].includes(mode))throw new Error('Invalid model kind')
const prisma=new PrismaClient({datasources:{db:{url}}})
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
let configuredModel:any
const fakeModel={
 async *stream(input:any){
  await sleep(100)
  const last=String(input.messages.at(-1).content)
  const geometry=JSON.stringify(input.messages).includes('BD<CD')
  let content='这是受控模型，仅验证接口链路，不代表教学质量。'
  if(last.includes('题卡')&&!last.includes('[AI_COACH_ANSWER]')) {
    const fill=last.includes('填空')
    const choices=geometry?['矩形','梯形','一般平行四边形','无法确定']:['$(x+5)^2$','$(x-5)^2$','$x+10$','$x-10$']
    content+='\n[AI_COACH_QUESTION]'+JSON.stringify({id:'eval-card',type:fill?'fill_blank':'single_choice',stem:geometry?'沿用原题构造，增加AB=AC，AFBD是什么四边形？':'分解因式 $x^2+10x+25$',...(fill?{placeholder:'填写答案'}:{options:choices.map((text,i)=>({label:'ABCD'[i],text}))})})+'[/AI_COACH_QUESTION]'
  } else if(last.includes('[AI_COACH_ANSWER]'))content+='已收到题卡答案。'
  for(let i=0;i<content.length;i+=30){yield {content:content.slice(i,i+30)};await sleep(40)}
 },
 async complete(input:any){
  if(input.messages[0].content.includes('后台整理')){
    const context=JSON.parse(input.messages[1].content)
    const q=context.messages.find((m:any)=>m.id.startsWith('source:'))
    const a=context.messages.find((m:any)=>m.id.startsWith('source-answer:')&&context.coveredMessageIds.includes(m.id))
    return {content:JSON.stringify({coveredMessageIds:context.coveredMessageIds,summary:'受控模型整理；只验证记录关联。',items:q&&a?[{questionMessageId:q.id,answerMessageId:a.id,questionQuote:q.content,answerQuote:a.content,reason:'受控错因'}]:[]})}
  }
  return {content:JSON.stringify({transcription:'受控图像转录，不作教学评审。',reply:'请核对图片。'})}
 }
}
const realModel={
 async *stream(input:any){for await(const content of (coach as any).streamWithCompatibilityAdapter(configuredModel,input.messages,input.maxTokens||3000,0.3,20000,90000,input.signal,true))yield {content}},
 async complete(input:any){return {content:await (coach as any).completeWithCompatibilityAdapter(configuredModel,input.messages,input.maxTokens||6000,0.3,60000)}}
}
const proxy=new Proxy(prisma,{get(target,key){return key==='aiModel'?{findMany:async()=>[configuredModel||{id:1,provider:'deepseek',modelCode:'eval-controlled',connectionStatus:1}]}:Reflect.get(target,key)}})
const coach=new StudentWrongQuestionAiAnalysisService(proxy,new AdapterRegistry(),(mode==='real'?realModel:fakeModel) as any,{enabled:true,resolve:()=> 'eval-isolated'} as any)
const service=new StudentUploadedWrongQuestionService(prisma,coach)
@Module({controllers:[StudentUploadedWrongQuestionController],providers:[{provide:StudentUploadedWrongQuestionService,useValue:service}]})
class EvalModule{}
async function main(){
 if(mode==='real'){
  const envFile=process.env.WRONGBOOK_EVAL_CONFIG_ENV
  if(!envFile)throw new Error('Local model configuration env required')
  const env=parse(readFileSync(envFile))
  const configUrl=new URL(env.DATABASE_URL||'')
  if(!['localhost','127.0.0.1'].includes(configUrl.hostname))throw new Error('Only local model configuration can be read')
  process.env.ENCRYPTION_KEY=env.ENCRYPTION_KEY
  if(env.HTTPS_PROXY)process.env.HTTPS_PROXY=env.HTTPS_PROXY
  const modelId=Number(process.env.WRONGBOOK_EVAL_MODEL_ID)
  if(!Number.isSafeInteger(modelId)||modelId<=0)throw new Error('Explicit local model id required')
  const configDb=new PrismaClient({datasources:{db:{url:env.DATABASE_URL}}})
  try{configuredModel=await configDb.aiModel.findUnique({where:{id:modelId}})}finally{await configDb.$disconnect()}
  if(!configuredModel||configuredModel.connectionStatus!==1)throw new Error('Local model unavailable')
 }
 const user=await prisma.user.create({data:{username:`wrongbook-eval-${Date.now()}`,password:'synthetic-only',name:'错题本评测专用学生'}})
 const app=await NestFactory.create(EvalModule,{logger:['error']});app.setGlobalPrefix('api')
 app.use((req:any,res:any,next:any)=>{
  if(req.headers.authorization!=='Bearer wrongbook-eval-local')return res.status(401).json({message:'test token required'})
  req.user={id:user.id,roles:['student'],activeRole:'student'};next()
 })
 await app.listen(Number(process.env.WRONGBOOK_EVAL_PORT||55562),'127.0.0.1')
 console.log(`wrongbook-eval ready (${mode}); local identity, isolated database; model routing override`)
 process.on('SIGTERM',async()=>{await app.close();await prisma.$disconnect();process.exit(0)})
}
void main().catch(()=>{console.error('Eval server failed; credentials and response bodies omitted');process.exitCode=1})
