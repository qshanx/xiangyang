/** Local acceptance harness: real controllers and PostgreSQL; deterministic AI and fixture-only authentication. */
import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { readFileSync, writeFileSync } from 'node:fs'
import { config } from 'dotenv'
import { TestCenterService } from '../src/test-center/test-center.service'
import { TestCenterAi } from '../src/test-center/test-center.ai'
import { LlmService } from '../src/rag/llm.service'
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { encrypt } from '../src/common/crypto.util'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentTestCenterController, TeacherTestCenterController } from '../src/test-center/test-center.controller'
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
const url = process.env.TEST_CENTER_DATABASE_URL!
if (!url || new URL(url).hostname !== '127.0.0.1' || new URL(url).pathname !== '/test_center_test') throw new Error('dedicated local test database required')
const db = new PrismaClient({ datasources: { db: { url } } })
const fakeAi = { image: async () => '1. 1+1=? A.2 B.3 答案A\n2.说明加法过程', json: async (instruction: string, data: any) => instruction.includes('整理试卷') ? { questions: [{ number: '1', type: 'single', material: '', stem: '1+1=?', options: [{label:'A',content:'2'},{label:'B',content:'3'}], answer: 'A', analysis: '两个一相加得到二', rubric: '', maxCenti: 500, source: {assetId:data.source[0].assetId,page:1,region:'上半页'}, warnings: [] }, { number: '2', type: 'written', material: '', stem: '说明加法过程', options: [], answer: '把两个一合起来', analysis: '逐步数出总数', rubric: '过程完整', maxCenti: 500, source: {assetId:data.source[0].assetId,page:1,region:'下半页'}, warnings: [] }] } : {earnedCenti:250,comment:'过程部分正确'} }
function acceptanceAi() {
 if (process.env.TEST_CENTER_REAL_CC_SWITCH !== '1') return fakeAi
 config({ path: resolve(__dirname, '../.env'), quiet: true } as any)
 const env = JSON.parse(readFileSync(`${process.env.HOME}/.claude/settings.json`, 'utf8')).env || {}
 const modelKey = process.env.CC_SWITCH_MODEL_KEY || 'ANTHROPIC_DEFAULT_HAIKU_MODEL'
 const modelCode = env[modelKey]
 if (!env.ANTHROPIC_BASE_URL || !env.ANTHROPIC_AUTH_TOKEN || !modelCode) throw new Error('CC Switch Anthropic route is not configured')
 const model = { id: 999001, provider: 'anthropic', modelCode, apiEndpoint: new URL('/v1/messages', env.ANTHROPIC_BASE_URL).toString(), encryptedApiKey: encrypt(env.ANTHROPIC_AUTH_TOKEN), maxTokensLimit: 16000, timeoutMs: 60_000, isActive: 1, connectionStatus: 1 }
 const modelDb = { aiModel: { findFirst: async () => model, findUnique: async () => model } }
 return new TestCenterAi(modelDb as any, new LlmService(modelDb as any, new AdapterRegistry(), {} as any), {} as any, ChatGatewayRouting.disabled())
}
const fixtureAi = acceptanceAi()
@Module({controllers:[TeacherTestCenterController,StudentTestCenterController],providers:[TestCenterService,{provide:'PRISMA',useValue:db},{provide:TestCenterAi,useValue:fixtureAi}]}) class FixtureModule {}
async function main(){
 const suffix=randomUUID().slice(0,8)
 const teacher=await db.user.create({data:{username:`browser-teacher-${suffix}`,password:'fixture',name:'验收老师'}})
 const student=await db.user.create({data:{username:`browser-student-${suffix}`,password:'fixture',name:'验收学生'}})
 const excluded=await db.user.create({data:{username:`browser-excluded-${suffix}`,password:'fixture',name:'不派发学生'}})
 const grade=await db.grade.create({data:{code:`b-${suffix}`,name:'验收年级'}})
 await db.class.create({data:{name:'浏览器验收班',gradeId:grade.id,teachers:{create:{teacherId:teacher.id}},students:{create:[{studentId:student.id},{studentId:excluded.id}]}}})
 const app=await NestFactory.create(FixtureModule,{logger:['error']});app.setGlobalPrefix('api');app.useGlobalFilters(new AllExceptionsFilter())
 app.use((req:any,res:any,next:any)=>{const role=req.headers.authorization==='Bearer teacher-fixture'?'teacher':req.headers.authorization==='Bearer student-fixture'?'student':null;if(!role){res.status(401).json({message:'fixture identity required'});return}req.user={id:role==='teacher'?teacher.id:student.id,activeRole:role,roles:[role]};next()})
 app.useGlobalGuards(new ActiveRoleGuard(app.get(Reflector)));app.useGlobalInterceptors(new TransformInterceptor())
 await app.listen(55440,'127.0.0.1');writeFileSync('/tmp/xiangyang-test-center-browser-fixture.json',JSON.stringify({teacherId:teacher.id,studentId:student.id,excludedId:excluded.id}))
 console.log(`Test-center fixture ready at 127.0.0.1:55440; AI=${process.env.TEST_CENTER_REAL_CC_SWITCH === '1' ? 'CC Switch real-vision acceptance' : 'deterministic'}.`)
}
void main()
