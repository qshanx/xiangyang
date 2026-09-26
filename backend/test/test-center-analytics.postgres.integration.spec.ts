import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { ProductAnalyticsService } from '../src/product-analytics/product-analytics.service'
import { DAY, dayStart, localDay } from '../src/product-analytics/product-analytics.metrics'
import { TestCenterService } from '../src/test-center/test-center.service'
import { TestCenterAi } from '../src/test-center/test-center.ai'

const url = process.env.TEST_CENTER_DATABASE_URL
test('test-center analytics: real migrations, Nest injection, start cohort and persisted blockers', { skip: !url }, async t => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const analytics = new ProductAnalyticsService(db)
  const app = await NestFactory.createApplicationContext({ module: class AnalyticsFixture {}, providers: [
    { provide: 'PRISMA', useValue: db }, { provide: TestCenterAi, useValue: {} },
    { provide: ProductAnalyticsService, useValue: analytics }, TestCenterService,
  ] }, { logger: false })
  try {
    const suffix = randomUUID().slice(0, 16)
    const role = await db.role.upsert({ where: { name: 'student' }, create: { name: 'student', displayName: '学生' }, update: {} })
    const student = await db.user.create({ data: { name: '测试学生', username: `funnel-${suffix}`, password: 'test', roles: { create: { roleId: role.id } } } })
    const teacher = await db.user.create({ data: { name: '测试教师', username: `funnel-teacher-${suffix}`, password: 'test' } })
    const grade = await db.grade.create({ data: { name: suffix, code: suffix } })
    const cls = await db.class.create({ data: { name: suffix, gradeId: grade.id } })
    const paper = await db.testCenterPaper.create({ data: { teacherId: teacher.id, title: 'fixture', subject: '数学', draft: {} } })
    const version = await db.testCenterVersion.create({ data: { paperId: paper.id, revision: 1, snapshot: { questions: [] } } })
    const today = dayStart(localDay(new Date()))
    const start = new Date(today.getTime() - 3 * DAY), afterWindow = new Date(start.getTime() + DAY + 3600_000)
    await db.productAnalyticsCollection.update({ where: { id: 1 }, data: { startedAt: new Date(start.getTime() - 10 * DAY) } })
    const attempt = async (startedAt: Date, submittedAt: Date | null, reviewedAt: Date | null = null) => {
      const task = await db.testCenterTask.create({ data: { teacherId: teacher.id, classId: cls.id, versionId: version.id, requestKey: randomUUID() } })
      return db.testCenterAttempt.create({ data: { taskId: task.id, studentId: student.id, answers: [], startedAt, submittedAt, reviewedAt,
        state: reviewedAt ? 'published' : submittedAt ? 'submitted' : 'answering' } })
    }
    const inside = await attempt(new Date(start.getTime() + 1000), afterWindow, afterWindow)
    const unfinished = await attempt(new Date(start.getTime() + 2000), null)
    await attempt(new Date(start.getTime() - 1000), new Date(start.getTime() + 5000))
    await attempt(new Date(start.getTime() + DAY), afterWindow)
    await t.test('historical window follows only starts in that window through the observation time', async () => {
      const result = await analytics.readDashboard({ activeRole: 'admin_super' }, { startDate: localDay(start), endDate: localDay(start) })
      assert.deepEqual(result.testCenter.sample, { attempts: 2, students: 1 })
      assert.deepEqual(result.testCenter.stages.map(s => [s.action, s.attempts, s.rate]), [['started', 2, 1], ['submitted', 1, .5], ['published', 1, .5]])
      assert.equal(result.testCenter.inProgress, 1)
    })
    await t.test('clients cannot occupy the server-only blocker idempotency namespace', async () => {
      await assert.rejects(analytics.captureEvent({ id: student.id, activeRole: 'student' }, {
        eventId: `test-center:${inside.id}:save_conflict`, module: 'wrong_book', action: 'module_viewed',
      }), /无效事件/)
    })
    await t.test('migrated CHECK constraints accept real test blockers once and still reject unknown modules', async () => {
      await analytics.recordTestCenterBlocked(student.id, inside.id, 'save_conflict')
      await analytics.recordTestCenterBlocked(student.id, inside.id, 'save_conflict')
      assert.equal(await db.productAnalyticsEvent.count({ where: { userId: student.id, eventId: `test-center:${inside.id}:save_conflict` } }), 1)
      const result = await analytics.readDashboard({ activeRole: 'admin_super' }, { startDate: localDay(start), endDate: localDay(start) })
      assert.equal(result.testCenter.blocked.find(b => b.action === 'save_conflict')!.attempts, 1)
      await assert.rejects(db.$executeRaw`INSERT INTO product_analytics_events (user_id,event_id,module,action) VALUES (${student.id}, 'invalid-module-fixture', 'unknown', 'module_viewed')`)
      await assert.rejects(db.$executeRaw`INSERT INTO product_analytics_events (user_id,event_id,module,action) VALUES (${student.id}, 'invalid-action-fixture', 'wrong_book', 'test_save_conflict')`)
    })
    await t.test('Nest injects the production analytics provider and rejected saves persist telemetry', async () => {
      const service = app.get(TestCenterService)
      assert.ok((service as any).analytics === analytics, 'Nest must inject the exported analytics provider')
      await db.testCenterTask.update({ where: { id: unfinished.taskId }, data: { deadline: new Date(0) } })
      await assert.rejects(service.saveAnswers(student.id, unfinished.id, { revision: 1, answers: [] }), /已截止/)
      let count = 0
      for (let i = 0; i < 30 && !count; i++) {
        count = await db.productAnalyticsEvent.count({ where: { userId: student.id, eventId: `test-center:${unfinished.id}:deadline_blocked` } })
        if (!count) await new Promise(resolve => setTimeout(resolve, 10))
      }
      assert.equal(count, 1)
      const result = await analytics.readDashboard({ activeRole: 'admin_super' }, { startDate: localDay(start), endDate: localDay(start) })
      assert.equal(result.testCenter.blocked.find(b => b.action === 'deadline_blocked')!.attempts, 1)
      assert.equal(result.modules[1].actions, 0, 'test blockers must not inflate wrong-book usage')
      const current = await analytics.readDashboard({ activeRole: 'admin_super' }, { startDate: localDay(today), endDate: localDay(today) })
      assert.equal(current.trend[0].wrongUsers, 0, 'today test blockers must not become wrong-book activity')
      assert.equal(current.trend[0].newActive, 0, 'test blockers must not activate legacy module users')
    })
  } finally { await app.close(); await db.$disconnect() }
})
