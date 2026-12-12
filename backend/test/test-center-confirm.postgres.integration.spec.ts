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

test('wrong book replays only the current student’s published test errors by original question without changing stored totals', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/test_center_test')
  const { StudentWrongQuestionBookController } = await import('../src/student/student-wrong-question-book.controller')
  const { createStudentWrongQuestionLegacyBook, STUDENT_WRONG_QUESTION_LEGACY_BOOK } = await import('../src/student/student-wrong-question-legacy-book')
  const { createPrismaLegacyMasteryStore, PrismaStudentWrongQuestionLegacyMastery, STUDENT_WRONG_QUESTION_LEGACY_MASTERY } = await import('../src/student/student-wrong-question-legacy-mastery')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const service = new TestCenterService(db, {} as any)
  @Module({
    controllers: [TeacherTestCenterController, StudentTestCenterController, StudentWrongQuestionBookController],
    providers: [
      { provide: TestCenterService, useValue: service },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_BOOK, useValue: createStudentWrongQuestionLegacyBook(db) },
      { provide: STUDENT_WRONG_QUESTION_LEGACY_MASTERY, useValue: new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore(db)) },
    ],
  })
  class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false })
  try {
    const suffix = randomUUID().slice(0, 8)
    const [teacher, alice, bob] = await Promise.all(['teacher', 'alice', 'bob'].map(name =>
      db.user.create({ data: { username: `frequency-${name}-${suffix}`, name, password: 'fixture' } })))
    const studentIds = [alice.id, bob.id]
    const grade = await db.grade.create({ data: { name: suffix, code: suffix } })
    const group = await db.class.create({ data: {
      name: '错题频率回归', gradeId: grade.id, teachers: { create: { teacherId: teacher.id } },
      students: { create: studentIds.map(studentId => ({ studentId })) },
    } })
    app.setGlobalPrefix('api')
    app.use((req: any, _res: any, next: () => void) => {
      const id = Number(req.headers['x-fixture-user'])
      req.user = { id, roles: [id === teacher.id ? 'teacher' : 'student'] }
      next()
    })
    app.useGlobalFilters(new AllExceptionsFilter())
    await app.listen(0, '127.0.0.1')
    const base = `${await app.getUrl()}/api`
    async function request(id: number, path: string, body?: object, expected = body ? 201 : 200) {
      const response = await fetch(base + path, {
        method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-fixture-user': String(id) },
        body: JSON.stringify(body),
      })
      const result = await response.json() as any
      assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`)
      return result
    }
    const paper = await service.createPaper(teacher.id, { title: '同卷再答', subject: '数学' })
    const questions = [1, 2].map(n => ({
      id: randomUUID(), number: String(n), type: 'blank', stem: `${n} + ${n} = ?`, options: [], answer: String(n * 2), maxCenti: 200,
    }))
    const { revision } = await service.savePaper(teacher.id, paper.id, { revision: paper.revision, title: paper.title, draft: { questions } })
    const path = `/teacher/test-center/papers/${paper.id}`
    const version = await request(teacher.id, `${path}/confirm`, { revision })
    const [first, second] = version.snapshot.questions.map((q: { questionId: number }) => q.questionId)
    // A legacy projection can already own this learner/question pair. Publishing does not change its source.
    await db.wrongQuestion.create({ data: {
      userId: bob.id, questionId: second, sourceType: 'learning_assessment', userAnswer: '6', correctAnswer: '4', errorOccurrenceCount: 1,
    } })
    async function book(id: number) {
      const items = await request(id, '/student/wrong-questions')
      return Object.fromEntries(items.map(item => [item.questionId, [item.errorOccurrenceCount, item.wrongCount, item.userAnswer]]))
    }
    await request(teacher.id, '/student/wrong-questions', undefined, 403)
    for (const round of [1, 2]) {
      const task = await request(teacher.id, `${path}/dispatch`, { revision, classId: group.id, studentIds, deadline: null, requestKey: randomUUID() })
      assert.equal(task.versionId, version.id)
      const entry = (await request(teacher.id, '/teacher/test-center/tasks')).find(row => row.id === task.id)
      for (const { id, studentId } of entry.attempts) {
        const own = studentId === alice.id
        const texts = own ? (round === 1 ? ['0', '2 + 2'] : ['1 + 1', '4']) : [round === 1 ? '2' : '7', '5']
        const scores = own ? (round === 1 ? [0, 100] : [100, 200]) : [round === 1 ? 200 : 0, 0]
        const studentPath = `/student/test-center/attempts/${id}`
        const draft = await request(studentId, studentPath)
        const answers = questions.map((q, i) => ({ questionId: q.id, text: texts[i], imageIds: [] }))
        const body = { revision: draft.revision, answers }
        if (own) await request(bob.id, `${studentPath}/submit`, body, 404)
        const submitted = await request(studentId, `${studentPath}/submit`, body)
        if (own && round === 1) assert.deepEqual(await book(alice.id), {})
        const grades = questions.map((q, i) => ({ questionId: q.id, earnedCenti: scores[i], comment: '教师复核' }))
        const publish = () => request(teacher.id, `/teacher/test-center/attempts/${id}/publish`, { revision: submitted.revision, grades })
        const result = await publish()
        assert.deepEqual(await publish(), result)
        const facts = await db.learnerQuestionAttempt.findMany({
          where: { learnerId: studentId, sourceType: 'test_center', sourceRef: `test_center:${id}` }, orderBy: { questionId: 'asc' },
        })
        assert.deepEqual(facts.map(f => [f.questionId, f.outcome, f.knowledgePointCount]),
          [first, second].map((qid, i) => [qid, scores[i] === 200 ? 'correct' : scores[i] === 0 ? 'incorrect' : 'partial', 0]))
      }
      if (round === 1) assert.deepEqual(await book(alice.id), { [first]: [1, 1, '0'], [second]: [1, 1, '2 + 2'] })
    }
    const expected = { [first]: [2, 2, '1 + 1'], [second]: [1, 1, '2 + 2'] }
    assert.deepEqual(await book(alice.id), expected)
    // Only perturb synthetic read projections after both publications. The original facts and pending counts stay intact.
    const key = (userId: number, questionId: number) => ({ userId_questionId: { userId, questionId } })
    const where = key(alice.id, first)
    await db.wrongQuestion.update({ where, data: { errorOccurrenceCount: 1 } })
    await db.wrongQuestion.update({ where: key(bob.id, second), data: { errorOccurrenceCount: 1 } })
    assert.deepEqual(await book(alice.id), expected)
    assert.deepEqual(await book(alice.id), expected)
    assert.equal((await db.wrongQuestion.findUniqueOrThrow({ where })).errorOccurrenceCount, 1)
    assert.deepEqual(await book(bob.id), { [first]: [1, 1, '7'], [second]: [1, 3, '5'] })
    await db.wrongQuestion.update({ where, data: { errorOccurrenceCount: 5 } })
    assert.deepEqual(await book(alice.id), { ...expected, [first]: [5, 2, '1 + 1'] })
    // An unknown historical total stays unknown. Pending corrections are independent of the lifetime count.
    await db.wrongQuestion.update({ where, data: { errorOccurrenceCount: null } })
    assert.deepEqual(await book(alice.id), { ...expected, [first]: [null, 2, '1 + 1'] })
    await db.wrongQuestion.update({ where, data: { errorOccurrenceCount: 1, wrongCount: 0, correctionStatus: 'resolved', resolvedAt: new Date() } })
    assert.deepEqual(await book(alice.id), { ...expected, [first]: [2, 0, '1 + 1'] })
    const other = await db.wrongQuestion.findUniqueOrThrow({ where: key(bob.id, first) })
    assert.ok(other.sourceContextRef)
    await db.wrongQuestion.update({ where, data: { sourceContextRef: other.sourceContextRef } })
    assert.deepEqual(await book(alice.id), { ...expected, [first]: [1, 0, '1 + 1'] })
  } finally {
    await app.close()
    await db.$disconnect()
  }
})
