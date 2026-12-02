import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { TestCenterService } from '../src/test-center/test-center.service'
import { StudentTestCenterController, TeacherTestCenterController } from '../src/test-center/test-center.controller'
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter'
import { decodeQuestionAuthoringRow } from '../src/learning-core/content/implementation/question-authoring-row'

const url = process.env.TEST_CENTER_DATABASE_URL

test('confirm HTTP persists an unbound reviewed question under the production CHECK constraint', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  // No AI call is needed to reproduce: a single corrected question is sufficient.
  const service = new TestCenterService(db, {} as any)
  @Module({ controllers: [TeacherTestCenterController], providers: [{ provide: TestCenterService, useValue: service }] })
  class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false })
  try {
    const constraints = await db.$queryRaw<Array<{ conname: string }>>`SELECT conname FROM pg_constraint WHERE conrelid = 'questions'::regclass AND conname = 'questions_authoring_state_check'`
    assert.equal(constraints.length, 1, 'must test the production SQL constraint, not only Prisma db push')
    const teacher = await db.user.create({ data: { username: `confirm-${randomUUID()}`, password: 'fixture', name: '验收老师' } })
    const paper = await service.createPaper(teacher.id, { title: '成卷回归', subject: '数学' })
    const saved = await service.savePaper(teacher.id, paper.id, { revision: paper.revision, title: paper.title, draft: { questions: [{ id: randomUUID(), number: '1', type: 'blank', stem: '36 × 25 =（ ）', options: [], answer: '900', maxCenti: 100, warnings: [] }] } })
    app.setGlobalPrefix('api')
    app.use((req: any, _res: any, next: () => void) => { req.user = { id: teacher.id }; next() })
    app.useGlobalFilters(new AllExceptionsFilter())
    await app.listen(0, '127.0.0.1')
    const endpoint = `${await app.getUrl()}/api/teacher/test-center/papers/${paper.id}/confirm`
    const confirm = () => fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision: saved.revision }) })
    const response = await confirm()
    const version = await response.json() as any
    assert.equal(response.status, 201, `确认成卷应成功，实际 HTTP ${response.status}: ${version.message}`)
    const question = await db.question.findUniqueOrThrow({ where: { id: version.snapshot.questions[0].questionId } })
    assert.deepEqual(decodeQuestionAuthoringRow(question), { kind: 'authoring', state: 'published_unbound', contentVersion: 1, placementVersion: 0 })
    assert.equal(question.reviewStatus, 'approved')
    assert.equal(question.correctAnswer, '900')
    assert.equal(await db.questionKnowledgePoint.count({ where: { questionId: question.id } }), 0)
    assert.equal((await service.readPaper(teacher.id, paper.id)).state, 'ready')
    const repeated = await confirm()
    assert.equal(repeated.status, 201)
    assert.equal((await repeated.json() as any).id, version.id)
    assert.equal(await db.question.count({ where: { questionBankId: question.questionBankId } }), 1)
  } finally {
    await app.close()
    await db.$disconnect()
  }
})

test('confirmed snapshots and dispatch bindings survive a new revision and historical result replay', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const service = new TestCenterService(db, {} as any)
  @Module({ controllers: [TeacherTestCenterController, StudentTestCenterController], providers: [{ provide: TestCenterService, useValue: service }] })
  class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false })
  try {
    const suffix = randomUUID().slice(0, 8)
    const teacher = await db.user.create({ data: { username: `freeze-teacher-${suffix}`, password: 'fixture', name: '测试老师' } })
    const student = await db.user.create({ data: { username: `freeze-student-${suffix}`, password: 'fixture', name: '测试学生' } })
    const grade = await db.grade.create({ data: { name: suffix, code: suffix } })
    const testClass = await db.class.create({ data: { name: '版本回放测试班', gradeId: grade.id, teachers: { create: { teacherId: teacher.id } }, students: { create: { studentId: student.id } } } })
    app.setGlobalPrefix('api')
    app.use((req: any, _res: any, next: () => void) => {
      req.user = { id: req.path.startsWith('/api/student/') ? student.id : teacher.id }
      next()
    })
    app.useGlobalFilters(new AllExceptionsFilter())
    await app.listen(0, '127.0.0.1')
    const base = `${await app.getUrl()}/api`
    async function request(method: string, path: string, status: number, body?: object) {
      const response = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json() as any
      assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(result)}`)
      return result
    }
    const papers = '/teacher/test-center/papers'
    const original = await request('POST', papers, 201, { title: '第一版', subject: '数学' })
    const paper = `${papers}/${original.id}`
    const question = {
      id: randomUUID(), number: '1', type: 'single', stem: '1 + 1 = ?',
      options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }],
      answer: 'A', analysis: '两个 1 合为 2', rubric: '答对得 2 分', maxCenti: 200, warnings: [],
    }
    const dispatch = { classId: testClass.id, studentIds: [student.id], deadline: null }
    const firstDraft = await request('PATCH', paper, 200, { revision: original.revision, title: original.title, draft: { questions: [question] } })
    const firstVersion = await request('POST', `${paper}/confirm`, 201, { revision: firstDraft.revision })
    const oldTask = await request('POST', `${paper}/dispatch`, 201, { ...dispatch, revision: firstDraft.revision, requestKey: randomUUID() })
    const studentCenter = '/student/test-center'
    const [oldEntry] = await request('GET', `${studentCenter}/tasks`, 200)
    const oldPath = `${studentCenter}/attempts/${oldEntry.id}`
    const before = await request('GET', oldPath, 200)
    assert.equal(before.snapshot.questions[0].answer, undefined)
    const submitted = await request('POST', `${oldPath}/submit`, 201, { revision: before.revision, answers: [{ questionId: question.id, text: 'A', imageIds: [] }] })
    const grades = [{ questionId: question.id, earnedCenti: 200, comment: '正确' }]
    await request('POST', `/teacher/test-center/attempts/${oldEntry.id}/publish`, 201, { revision: submitted.revision, grades })

    const newQuestion = { ...question, stem: '1 + 2 = ?', answer: 'B', analysis: '1 加 2 得 3', rubric: '答对得 3 分', maxCenti: 300 }
    const secondDraft = await request('PATCH', paper, 200, { revision: firstDraft.revision, title: '第二版', draft: { questions: [newQuestion] } })
    const secondVersion = await request('POST', `${paper}/confirm`, 201, { revision: secondDraft.revision })
    const newTask = await request('POST', `${paper}/dispatch`, 201, { ...dispatch, revision: secondDraft.revision, requestKey: randomUUID() })
    const newEntry = (await request('GET', `${studentCenter}/tasks`, 200)).find((entry: { title: string }) => entry.title === '第二版')
    assert.equal((await request('GET', `${studentCenter}/attempts/${newEntry.id}`, 200)).snapshot.questions[0].stem, newQuestion.stem)
    assert.equal(newTask.versionId, secondVersion.id)
    assert.equal(oldTask.versionId, firstVersion.id)

    await assert.rejects(db.$executeRaw`UPDATE test_center_versions SET snapshot = snapshot || '{"title":"changed"}'::jsonb WHERE id = ${firstVersion.id}::uuid`, /confirmed test center version is immutable/)
    await assert.rejects(db.$executeRaw`DELETE FROM test_center_versions WHERE id = ${firstVersion.id}::uuid`, /confirmed test center version is immutable/)
    await assert.rejects(db.$executeRaw`UPDATE test_center_tasks SET version_id = ${secondVersion.id}::uuid WHERE id = ${oldTask.id}::uuid`, /test center task version cannot change/)

    const replay = await request('GET', oldPath, 200)
    assert.deepEqual(replay.snapshot, firstVersion.snapshot)
    assert.deepEqual(replay.finalGrades, grades)
    assert.equal(replay.totalCenti, 200)
  } finally {
    await app.close()
    await db.$disconnect()
  }
})
