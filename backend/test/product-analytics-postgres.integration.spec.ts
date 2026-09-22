import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { PrismaClient } from '@prisma/client'
import { ProductAnalyticsService } from '../src/product-analytics/product-analytics.service'
import { DAY, dayStart, localDay } from '../src/product-analytics/product-analytics.metrics'
const url = process.env.PRODUCT_ANALYTICS_TEST_DATABASE_URL
const enabled = !!url && new URL(url).hostname === '127.0.0.1' && new URL(url).pathname === '/usage_check'
test('isolated PostgreSQL: migration, idempotency, authoritative facts, cohort math and ownership', { skip: !enabled }, async () => {
 const db = new PrismaClient({ datasources: { db: { url } } })
 try {
  // This suite owns only these fixture accounts in the explicitly isolated database.
  const fixtures = await db.user.findMany({ where: { username: { startsWith: 'usage-' } }, select: { id: true } })
  const ids = fixtures.map(user => user.id)
  await db.chatSession.deleteMany({ where: { userId: { in: ids } } })
  await db.chatSessionV2.deleteMany({ where: { userId: { in: ids } } })
  await db.wrongQuestion.deleteMany({ where: { userId: { in: ids } } })
  await db.question.deleteMany({ where: { createdById: { in: ids } } })
  await db.questionBank.deleteMany({ where: { createdById: { in: ids } } })
  await db.productAnalyticsEvent.deleteMany({ where: { userId: { in: ids } } })
  await db.aiCallMetric.deleteMany({ where: { operation: { in: ['coach_chat', 'recognition'] } } })
  const now = new Date(), today = dayStart(localDay(now)), registered = new Date(today.getTime()-9*DAY+3600_000)
  await db.$executeRaw`INSERT INTO product_analytics_collection (id, started_at) VALUES (1, ${new Date(today.getTime()-40*DAY)})
    ON CONFLICT (id) DO UPDATE SET started_at=EXCLUDED.started_at`
  const password = await require('bcryptjs').hash('analytics-check-only',4), roles: Record<string,number> = {}
  for (const name of ['student','teacher','parent','admin_super','admin_regular']) {
   const role = await db.role.upsert({ where:{name},create:{name,displayName:name},update:{} }); roles[name]=role.id
  }
  const create = (name:string,role:string,createdAt=registered) => db.user.upsert({where:{username:name},update:{password,createdAt},create:{username:name,name,password,createdAt,roles:{create:{roleId:roles[role]}}}})
  const student=await create('usage-student','student'), old=await create('usage-old','student',new Date(today.getTime()-40*DAY)), pending=await create('usage-pending','student',new Date(now.getTime()-1000))
  for(const [name,role] of [['usage-admin','admin_super'],['usage-teacher','teacher'],['usage-parent','parent'],['usage-regular','admin_regular']]) await create(name,role)
  const bank=await db.questionBank.create({data:{name:'Usage acceptance',createdById:student.id}})
  const question=await db.question.create({data:{questionBankId:bank.id,type:'short_answer',title:'2 + 3 等于多少？',correctAnswer:'5',content:{},createdById:student.id}})
  const wrong=await db.wrongQuestion.create({data:{userId:student.id,questionId:question.id,sourceType:'student_upload',userAnswer:'4',correctAnswer:'5',createdAt:registered}})
  const session=await db.chatSession.create({data:{userId:student.id,title:'使用分析验收',subject:'数学',grade:'三年级'}})
  await db.chatMessage.createMany({data:[
   {sessionId:session.id,role:'user',content:'private text must not reach analytics',sequence:1,createdAt:new Date(registered.getTime()+1000)},
   {sessionId:session.id,role:'assistant',content:'not a question',sequence:2,createdAt:registered},
   {sessionId:session.id,role:'user',content:'D1',sequence:3,createdAt:new Date(registered.getTime()+DAY)},
   {sessionId:session.id,role:'user',content:'D7',sequence:4,createdAt:new Date(registered.getTime()+7*DAY)}]})
  const v2=await db.chatSessionV2.create({data:{userId:old.id,title:'V2',subject:'数学'}})
  await db.chatMessageV2.create({data:{sessionId:v2.id,role:'user',content:'old user',sequence:1,createdAt:new Date(now.getTime()-1000)}})
  await db.aiCallMetric.createMany({ data: [
   { operation: 'coach_chat', modelCode: 'analytics-fixture', provider: 'internal', route: 'provider_default', streaming: true, outcome: 'success', elapsedMs: 20, firstContentMs: 5, createdAt: registered },
   { operation: 'coach_chat', modelCode: 'analytics-fixture', provider: 'internal', route: 'provider_default', streaming: true, outcome: 'failed', elapsedMs: 20, firstContentMs: null, createdAt: registered },
   { operation: 'recognition', modelCode: 'analytics-fixture', provider: 'internal', route: 'provider_default', streaming: true, outcome: 'success', elapsedMs: 20, firstContentMs: 5, createdAt: registered },
  ] })
  const service=new ProductAnalyticsService(db), event={eventId:'postgres-idempotent-event-0001',module:'wrong_book',action:'question_viewed',questionId:wrong.id}
  await Promise.all(Array.from({length:5},()=>service.captureEvent({id:student.id,activeRole:'student'},event)))
  assert.equal(await db.productAnalyticsEvent.count({where:{userId:student.id,eventId:event.eventId}}),1)
  await assert.rejects(service.captureEvent({id:pending.id,activeRole:'student'},{...event,eventId:'other-user-owned-event-0001'}),/无权/)
  const stats=await service.readDashboard({activeRole:'admin_super'},{days:'30'})
  assert.equal(stats.newUsers,2)
  assert.deepEqual(stats.activation,{users:1,eligible:1,pending:1,uncovered:0,rate:1})
  assert.equal(stats.retention.day1.rate,1);assert.equal(stats.retention.day7.rate,1)
  assert.equal(stats.modules[0].users,2);assert.equal(stats.modules[0].actions,4)
  assert.equal(stats.modules[1].uploads,1);assert.equal(stats.modules[1].details,1)
  assert.deepEqual(stats.modules[0].reliability,{success:1,failed:1,cancelled:0})
  assert.deepEqual(stats.modules[1].reliability,{success:1,failed:0,cancelled:0})
  assert.ok(stats.comparison)
  assert.equal(JSON.stringify(stats).includes('private text'),false)
  assert.equal(stats.trend.at(-1)!.existingActive,1);assert.equal(stats.trend.at(-1)!.newActive,1)
  const seven=await service.readDashboard({activeRole:'admin_super'},{days:'7'});assert.equal(seven.newUsers,1);assert.equal(seven.activation.eligible,0)
  const firstDay=localDay(registered)
  const first=await service.readDashboard({activeRole:'admin_super'},{startDate:firstDay,endDate:firstDay})
  assert.equal(first.trend.length,1);assert.equal(first.startDate,firstDay);assert.equal(first.endDate,firstDay)
  assert.equal(first.modules[0].actions,1);assert.equal(first.modules[1].uploads,1);assert.equal(first.modules[1].details,0)
  assert.equal(first.activation.pending,1);assert.equal(first.retention.day1.rate,null)
  const untilD1=await service.readDashboard({activeRole:'admin_super'},{startDate:firstDay,endDate:localDay(new Date(registered.getTime()+DAY))})
  assert.equal(untilD1.days,2);assert.equal(untilD1.modules[0].actions,2);assert.equal(untilD1.retention.day1.rate,1)
  const beforeUsage=localDay(new Date(registered.getTime()-DAY))
  const empty=await service.readDashboard({activeRole:'admin_super'},{startDate:beforeUsage,endDate:beforeUsage})
  assert.equal(empty.newUsers,0);assert.equal(empty.modules[0].actions,0)
  const timed={eventId:'timing-dedup-event-0001',module:'ai_coach',action:'active_time',usageId:'usage-session-000001',activeSeconds:15}
  await service.captureEvent({id:student.id,activeRole:'student'},timed)
  await service.captureEvent({id:student.id,activeRole:'student'},timed)
  await service.captureEvent({id:student.id,activeRole:'student'},{...timed,eventId:'timing-next-event-00002',activeSeconds:5})
  await assert.rejects(service.captureEvent({id:student.id,activeRole:'student'},{...timed,activeSeconds:16}),/无效/)
  const list=await service.findLearners({activeRole:'admin_super'},{search:'usage-student'})
  assert.equal(list.items.length,1);assert.equal(list.items[0].id,student.id)
  await assert.rejects(service.findLearners({activeRole:'student'}),/无客户/)
  await assert.rejects(service.readLearner({activeRole:'teacher'},{learnerId:student.id}),/无客户/)
  const detail=await service.readLearner({activeRole:'admin_super'},{learnerId:student.id,startDate:firstDay,endDate:localDay(now)})
  assert.equal(detail.summary.modules[0].timing.seconds,20)
  assert.equal(detail.summary.modules[0].timing.visits,1)
  assert.equal(detail.summary.modules[0].timing.averageSeconds,20)
  assert.equal(detail.summary.modules[0].actions,3)
  assert.equal(detail.records.filter(r=>r.action==='active_time').length,1)
  assert.equal(detail.records.filter(r=>r.action==='question_sent').length,3)
  assert.equal(JSON.stringify(detail).includes('private text'),false)
  const historical=await service.readLearner({activeRole:'admin_super'},{learnerId:student.id,startDate:firstDay,endDate:firstDay})
  assert.equal(historical.summary.modules[0].timing.seconds,0)
  assert.equal(historical.records.length,2)
  assert.equal(historical.summary.trend[0].timingCovered,false)
  require('node:fs').writeFileSync('/private/tmp/xiangyang-product-analytics-check/fixtures.json',JSON.stringify({studentId:student.id,wrongQuestionId:wrong.id,sessionId:session.id}))
 } finally { await db.$disconnect() }
})
