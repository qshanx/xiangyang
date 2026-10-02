import 'reflect-metadata'
import {test} from 'node:test'
import * as assert from 'node:assert/strict'
import {PrismaClient} from '@prisma/client'
import {StudentLessonAnimationService} from '../src/student/student-lesson-animation.service'
import {animationBinding} from './lesson-animation-fixture'
const url=process.env.NOTEBOOK_TEST_DATABASE_URL
if(url){const p=new URL(url);if(p.hostname!=='127.0.0.1'||p.pathname!=='/xiangyang_regression')throw Error('Only isolated regression PostgreSQL is allowed')}
test('PostgreSQL: actual media transactions isolate owners, serialize revisions and roll back receipt failures',{skip:!url,timeout:30000},async()=>{
 const db=new PrismaClient({datasources:{db:{url}}}),suffix=process.pid+'-'+Date.now(),short=process.pid.toString(36)+Date.now().toString(36).slice(-4)
 try{
  const user=await db.user.create({data:{username:'animation-'+suffix,password:'test-only',name:'Animation test'}})
  const other=await db.user.create({data:{username:'animation-other-'+suffix,password:'test-only',name:'Other test'}})
  const grade=await db.grade.create({data:{code:'ag'+short,name:'Animation grade'}})
  const subject=await db.subject.create({data:{code:'as'+short,name:'Animation subject'}})
  const course=await db.course.create({data:{name:'Animation course',gradeId:grade.id,subjectId:subject.id}})
  const chapter=await db.chapter.create({data:{courseId:course.id,title:'1-A Section A'}})
  const binding=animationBinding(chapter.id)
  // This test replaces only curriculum/access fixtures. Progress and receipts use actual PostgreSQL and production service transactions.
  const wrap=(tx:any)=>new Proxy(tx,{get(target,key){if(key==='courseContentScopeBinding')return {findMany:async()=>[binding]};return Reflect.get(target,key)}})
  const store=new Proxy(db,{get(target,key){if(key==='$transaction')return (fn:any)=>db.$transaction(tx=>fn(wrap(tx)));return Reflect.get(wrap(target),key)}})
  const service=new StudentLessonAnimationService(store as any,{read:async()=>({})} as any)
  const input={learnerId:user.id,lessonId:chapter.id},read=await service.read(input)
  const command:any={kind:'checkpoint',commandId:'same',catalogVersion:read!.catalogVersion,clipId:'u1-02',expectedRevision:0,optionId:'c'}
  const [a,b]=await Promise.all([service.write({...input,command}),service.write({...input,command})]);assert.deepEqual(a,b)
  const concurrent=await Promise.allSettled(['c','d'].map(commandId=>service.write({...input,command:{kind:'progress',commandId,catalogVersion:read!.catalogVersion,clipId:'u1-02',expectedRevision:1,positionMs:40}})))
  assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1)
  assert.equal((await service.read({...input,learnerId:other.id}))!.progress.revision,0)
  await db.$executeRawUnsafe(`CREATE FUNCTION animation_receipt_fail() RETURNS trigger AS $$ BEGIN IF NEW.command_id = 'rollback' THEN RAISE EXCEPTION 'animation receipt failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`)
  await db.$executeRawUnsafe('CREATE TRIGGER animation_receipt_fail BEFORE INSERT ON lesson_animation_command_receipts FOR EACH ROW EXECUTE FUNCTION animation_receipt_fail()')
  await assert.rejects(service.write({...input,command:{kind:'progress',commandId:'rollback',catalogVersion:read!.catalogVersion,clipId:'u1-02',expectedRevision:2,positionMs:100}}),/animation receipt failure/)
  assert.equal((await service.read(input))!.progress.revision,2)
  assert.equal(await db.lessonAnimationCommandReceipt.count({where:{progress:{learnerId:user.id}}}),2)
 }finally{
  await db.$executeRawUnsafe('DROP TRIGGER IF EXISTS animation_receipt_fail ON lesson_animation_command_receipts').catch(()=>{})
  await db.$executeRawUnsafe('DROP FUNCTION IF EXISTS animation_receipt_fail()').catch(()=>{})
  await db.$disconnect()
 }
})
