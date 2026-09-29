import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { StudentLessonFiveStepGuidedService } from '../src/student/student-lesson-five-step-guided.service'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'
import { LessonFiveStepProgressHandler } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'

const databaseUrl = process.env.ISSUE694_DATABASE_URL
if (databaseUrl) {
  const parsed = new URL(databaseUrl)
  if (parsed.protocol !== 'postgresql:' || parsed.hostname !== '127.0.0.1'
    || !['/issue694', '/xiangyang_regression'].includes(parsed.pathname)) {
    throw new Error('ISSUE694_DATABASE_URL must use an isolated local regression database')
  }
}

test('PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe', { skip: !databaseUrl, timeout: 30_000 }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = `${process.pid}-${Date.now()}`
  const shortSuffix = `${process.pid.toString(36)}${Date.now().toString(36).slice(-4)}`
  try {
    const user = await prisma.user.create({ data: { username: `issue694-${suffix}`, password: 'test-only', name: 'Issue 694' } })
    const grade = await prisma.grade.create({ data: { code: `i694g-${shortSuffix}`, name: 'Issue 694 Grade' } })
    const subject = await prisma.subject.create({ data: { code: `i694s-${shortSuffix}`, name: 'Issue 694 Subject' } })
    const course = await prisma.course.create({ data: { name: 'Issue 694 Course', gradeId: grade.id, subjectId: subject.id } })
    const lesson = await prisma.chapter.create({ data: { courseId: course.id, title: 'Issue 694 Lesson', type: 'lesson' } })
    const firstLearning = await prisma.lessonFiveStepLearning.create({ data: {
      learnerId: user.id, courseId: course.id, lessonId: lesson.id, attempt: 1,
      state: 'active', currentStep: 5, revision: 5,
    } })
    const service = new StudentLessonFiveStepGuidedService(prisma, {} as any, {} as any)
    const handler = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))

    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION issue694_reject_reflection_record() RETURNS trigger AS $$
      BEGIN
        IF NEW.answers->>'stuckPoints' = '__issue694_fail__' THEN
          RAISE EXCEPTION 'issue694 injected reflection record failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `)
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER issue694_reject_reflection_record
      BEFORE INSERT ON reflection_records
      FOR EACH ROW EXECUTE FUNCTION issue694_reject_reflection_record()
    `)

    await assert.rejects(() => service.saveReflection({
      learnerId: user.id, lessonId: lesson.id,
      stuckPoints: '__issue694_fail__', errorPatterns: '单位遗漏', nextAction: '先核对单位',
    }), /issue694 injected reflection record failure/)
    assert.equal(await prisma.reflectionCard.count({ where: { userId: user.id } }), 0)
    assert.equal(await prisma.reflectionRecord.count({ where: { reflectionCard: { userId: user.id } } }), 0)

    const legacyEmptyCard = await prisma.reflectionCard.create({ data: {
      userId: user.id,
      title: `课时五步反思·lesson:${lesson.id}:attempt:1`,
      questions: [],
      status: 1,
    } })
    const answers = { learnerId: user.id, lessonId: lesson.id, stuckPoints: '比例关系', errorPatterns: '单位遗漏', nextAction: '先核对单位' }
    const [first, replay] = await Promise.all([service.saveReflection(answers), service.saveReflection(answers)])
    assert.equal(first.reflectionRef, replay.reflectionRef)
    assert.equal(first.reflectionRef, `reflection-card:${legacyEmptyCard.id}`)
    assert.equal(await prisma.reflectionCard.count({ where: { userId: user.id } }), 1)
    assert.equal(await prisma.reflectionRecord.count({ where: { reflectionCard: { userId: user.id } } }), 1)
    const ownedCard = await (prisma.reflectionCard as any).findFirstOrThrow({
      where: { userId: user.id },
      select: { id: true, lessonFiveStepLearningId: true },
    })
    assert.equal(ownedCard.lessonFiveStepLearningId, firstLearning.id)
    await assert.rejects(
      () => (prisma.reflectionCard as any).create({ data: {
        userId: user.id,
        lessonFiveStepLearningId: firstLearning.id,
        title: 'duplicate attempt owner',
        questions: [],
        status: 1,
      } }),
      (error: any) => error.code === 'P2002',
    )

    const firstCompleted = await handler.completeStep({ learnerId: user.id, lessonId: lesson.id, step: 5, expectedRevision: 5 })
    assert.equal(firstCompleted.state, 'completed')
    const secondLearning = await prisma.lessonFiveStepLearning.create({ data: {
      learnerId: user.id, courseId: course.id, lessonId: lesson.id, attempt: 2,
      state: 'active', currentStep: 5, revision: 5,
    } })
    await assert.rejects(
      () => handler.completeStep({ learnerId: user.id, lessonId: lesson.id, step: 5, expectedRevision: 5 }),
      (error: any) => error.code === 'invalid_state',
    )

    const saveSecond = service.saveReflection({ ...answers, nextAction: '第二轮先核对单位' })
    const completeSecond = handler.completeStep({ learnerId: user.id, lessonId: lesson.id, step: 5, expectedRevision: 5 })
    const [saved, completed] = await Promise.allSettled([saveSecond, completeSecond])
    assert.equal(saved.status, 'fulfilled')
    if (completed.status === 'rejected') {
      assert.equal((completed.reason as any).code, 'invalid_state')
      const retried = await handler.completeStep({ learnerId: user.id, lessonId: lesson.id, step: 5, expectedRevision: 5 })
      assert.equal(retried.state, 'completed')
    }
    const secondCard = await (prisma.reflectionCard as any).findFirstOrThrow({
      where: { userId: user.id, lessonFiveStepLearningId: secondLearning.id },
      select: { id: true },
    })
    assert.equal(await prisma.reflectionRecord.count({ where: { reflectionCardId: secondCard.id } }), 1)
  } finally {
    await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS issue694_reject_reflection_record ON reflection_records').catch(() => undefined)
    await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS issue694_reject_reflection_record()').catch(() => undefined)
    await prisma.$disconnect()
  }
})
