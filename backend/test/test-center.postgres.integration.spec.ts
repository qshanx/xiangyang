import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PDFDocument } from 'pdf-lib'
import { BadRequestException } from '@nestjs/common'
import { createPrismaWrongQuestionLifecycleStore, PrismaWrongQuestionLifecycleProcessor } from '../src/learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { PrismaClient } from '@prisma/client'
import { TestCenterService } from '../src/test-center/test-center.service'
import { TestQuestion } from '../src/test-center/test-center.domain'
import { createStudentWrongQuestionLegacyBook } from '../src/student/student-wrong-question-legacy-book'
const url = process.env.TEST_CENTER_DATABASE_URL

test('test center: private authoring, immutable dispatch, online answers, review and existing wrong book', { skip: !url }, async () => {
  const target = new URL(url!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID().slice(0, 8)
  const ai = {
    json: async (_instruction: string, input: any) => input.source
      ? { questions: [{ number: 1, type: 'single', material: null, stem: '1+1=?', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], answer: 'A', analysis: '加法', rubric: '', maxCenti: 500, source: { assetId: input.source[0].assetId, page: 1, region: null }, warnings: [] }] }
      : { earnedCenti: 250, comment: '过程有部分正确，待老师复核' },
    image: async () => '学生手写过程',
  }
  const analyticsBlocks: Array<{ studentId: number; attemptId: string; action: string }> = []
  const service = new TestCenterService(db, ai as any, { recordTestCenterBlocked: async (studentId: number, attemptId: string, action: string) => { analyticsBlocks.push({ studentId, attemptId, action }) } } as any)
  try {
    const teacher = await db.user.create({ data: { username: `tc-t-${suffix}`, password: 'test-only', name: '测试老师' } })
    const student = await db.user.create({ data: { username: `tc-s-${suffix}`, password: 'test-only', name: '测试学生' } })
    const excluded = await db.user.create({ data: { username: `tc-e-${suffix}`, password: 'test-only', name: '不派发学生' } })
    const grade = await db.grade.create({ data: { name: `tc-${suffix}`, code: `tc-${suffix}` } })
    const cls = await db.class.create({ data: { name: '测试班', gradeId: grade.id, teachers: { create: { teacherId: teacher.id } }, students: { create: [{ studentId: student.id }, { studentId: excluded.id }] } } })
    const original = await service.createPaper(teacher.id, { title: '数学测试', subject: '数学' })
    await assert.rejects(service.readPaper(excluded.id, original.id))
    const pdf = await PDFDocument.create(); pdf.addPage([200, 200]); pdf.addPage([200, 200])
    assert.equal((await service.pages(Buffer.from(await pdf.save()), 'application/pdf')).length, 2)
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
    const [source] = await service.upload(teacher.id, 'teacher', original.id, 'questions', [{ buffer: image, size: image.length, originalname: 'sample.png' } as any])
    assert.equal((await service.asset(teacher.id, 'teacher', source.id)).mime, 'image/png')
    await assert.rejects(service.asset(student.id, 'student', source.id))
    const figure = await service.crop(teacher.id, original.id, { assetId: source.id, page: 1, left: 0, top: 0, width: 1, height: 1 })
    await assert.rejects(service.asset(student.id, 'student', figure.id))
    const recognized = await service.recognize(teacher.id, original.id, { revision: original.revision, assetIds: [source.id], mode: 'continuous' })
    const recognizedQuestion = (recognized.draft as any).questions[0]
    assert.equal(recognizedQuestion.number, '1')
    assert.equal(recognizedQuestion.material, '')
    assert.equal(recognizedQuestion.source.region, '')
    assert.equal(recognizedQuestion.answer, '')
    assert.equal(recognizedQuestion.answerSource, undefined)
    assert.ok(recognizedQuestion.warnings.includes('未找到对应答案材料，请补充标准答案'))
    const q: TestQuestion = { id: randomUUID(), number: '1', type: 'single', stem: '1+1=?', material: '', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], answer: 'A', analysis: '加法', rubric: '', maxCenti: 500, imageIds: [figure.id], warnings: [] }
    const written: TestQuestion = { ...q, id: randomUUID(), number: '2', type: 'written', stem: '说明加法过程', options: [], answer: '将两个1合起来', maxCenti: 500 }
    const p = await service.savePaper(teacher.id, original.id, { revision: recognized.revision, title: original.title, draft: { questions: [q, written] } })
    await assert.rejects(service.savePaper(teacher.id, p.id, { revision: original.revision, title: p.title, draft: { questions: [q] } }), /已更新/)
    const version = await service.confirm(teacher.id, p.id, { revision: p.revision })
    const snapshot = version.snapshot as any
    assert.equal(await db.questionKnowledgePoint.count({ where: { questionId: snapshot.questions[0].questionId } }), 0)
    const dispatch = { revision: p.revision, classId: cls.id, studentIds: [student.id], deadline: null, requestKey: randomUUID() }
    const task = await service.dispatch(teacher.id, p.id, dispatch)
    assert.equal((await service.dispatch(teacher.id, p.id, dispatch)).id, task.id)
    assert.deepEqual(await service.tasks(excluded.id, 'student'), [])
    const [listed] = await service.tasks(student.id, 'student') as any[]
    const id = listed.id
    await assert.rejects(service.readAttempt(excluded.id, 'student', id))
    const initial = await service.readAttempt(student.id, 'student', id)
    assert.equal(initial.snapshot.questions[0].answer, undefined)
    assert.equal(initial.snapshot.questions[0].analysis, undefined)
    assert.equal((await service.asset(student.id, 'student', figure.id)).kind, 'figure')
    await assert.rejects(service.asset(excluded.id, 'student', figure.id))
    await assert.rejects(service.dispatch(teacher.id, p.id, { ...dispatch, studentIds: [excluded.id] }), /请求的内容/)
    const reissued = await service.dispatch(teacher.id, p.id, { ...dispatch, requestKey: randomUUID() })
    const retake = await db.testCenterAttempt.findUniqueOrThrow({
      where: { taskId_studentId: { taskId: reissued.id, studentId: student.id } },
    })
    assert.equal(reissued.versionId, task.versionId)
    const revised = await service.savePaper(teacher.id, p.id, { revision: p.revision, title: '新版本', draft: { questions: [{ ...q, answer: 'B' }, written] } })
    const revisedVersion = await service.confirm(teacher.id, p.id, { revision: revised.revision })
    const revisedQuestions = (revisedVersion.snapshot as any).questions
    assert.notEqual(revisedQuestions[0].questionId, snapshot.questions[0].questionId)
    assert.equal((await service.readAttempt(student.id, 'student', id)).snapshot.title, '数学测试')
    const answers = [{ questionId: q.id, text: 'B', imageIds: [] }, { questionId: written.id, text: '1+1是2', imageIds: [] }]
    const saved = await service.saveAnswers(student.id, id, { revision: initial.revision, answers })
    assert.equal(((await service.readAttempt(student.id, 'student', id)).answers as any)[0].text, 'B')
    await assert.rejects(service.taskAction(teacher.id, task.id, { action: 'withdraw' }), /已.*开始/)
    await db.testCenterTask.update({ where: { id: task.id }, data: { deadline: new Date(0) } })
    await assert.rejects(service.saveAnswers(student.id, id, { revision: saved.revision, answers }), /已截止/)
    await service.taskAction(teacher.id, task.id, { action: 'extend', deadline: new Date(Date.now() + 60000).toISOString() })
    await assert.rejects(service.saveAnswers(student.id, id, { revision: initial.revision, answers }), /另一页面更新/)
    assert.deepEqual(analyticsBlocks, [
      { studentId: student.id, attemptId: id, action: 'deadline_blocked' },
      { studentId: student.id, attemptId: id, action: 'save_conflict' },
    ])
    const submitted = await service.saveAnswers(student.id, id, { revision: saved.revision, answers }, true)
    await assert.rejects(service.saveAnswers(student.id, id, { revision: submitted.revision, answers }), /已交卷/)
    assert.equal((await service.readAttempt(student.id, 'student', id)).totalCenti, undefined)
    await service.grade(teacher.id, id)
    const review = await service.readAttempt(teacher.id, 'teacher', id)
    const grades = [{ questionId: q.id, earnedCenti: 0, comment: '选错' }, { questionId: written.id, earnedCenti: 250, comment: '部分正确', recognizedText: '' }]
    const factSource = { learnerId: student.id, sourceType: 'test_center', sourceRef: `test_center:${id}` }
    assert.equal(await db.learnerQuestionAttempt.count({ where: factSource }), 0)
    assert.equal(await db.wrongQuestion.count({ where: { userId: student.id } }), 0)
    const final = await service.publish(teacher.id, id, { revision: review.revision, grades })
    assert.equal(final.totalCenti, 250)
    await service.publish(teacher.id, id, { revision: review.revision, grades })
    const result = await service.readAttempt(student.id, 'student', id)
    assert.equal(result.snapshot.questions[0].answer, 'A'); assert.equal(result.totalCenti, 250)
    const facts = await db.learnerQuestionAttempt.findMany({ where: factSource, orderBy: { questionId: 'asc' }, include: { knowledgePoints: true } })
    assert.deepEqual(facts.map(fact => [
      fact.questionId, fact.outcome, Number(fact.earnedScore), Number(fact.maxScore),
      fact.durationSeconds, fact.knowledgePointCount, fact.knowledgePoints.length, fact.submittedAnswer,
    ]), [
      [snapshot.questions[0].questionId, 'incorrect', 0, 5, null, 0, 0, { text: 'B', imageIds: [] }],
      [snapshot.questions[1].questionId, 'partial', 2.5, 5, null, 0, 0, { text: '1+1是2', imageIds: [] }],
    ])
    const recorded = await db.testCenterAttempt.findUniqueOrThrow({ where: { id } })
    assert.ok(facts.every(fact => +fact.gradedAt === +recorded.reviewedAt! && +fact.submittedAt === +recorded.submittedAt!))
    for (const fact of facts) {
      const authored = await db.question.findUniqueOrThrow({ where: { id: fact.questionId } })
      assert.equal(fact.questionContentVersion, authored.contentVersion)
      assert.equal(fact.questionContentHash, authored.contentHash)
    }
    await assert.rejects(
      db.learnerQuestionAttempt.update({ where: { id: facts[0].id }, data: { earnedScore: 5 } }),
      /learner question attempts are immutable/,
    )
    const wrong = await createStudentWrongQuestionLegacyBook(db).listLegacy(`student:${student.id}`)
    assert.equal(wrong.items.length, 2); assert.ok(wrong.items.every(w => w.wrongCount === 1))
    const persistedWrong = await db.wrongQuestion.findMany({ where: { userId: student.id, sourceContextRef: `test-attempt:${id}` } })
    assert.equal(persistedWrong.length, 2)
    assert.deepEqual(wrong.items[0].knowledgePoints, [])
    const lifecycle = new PrismaWrongQuestionLifecycleProcessor(createPrismaWrongQuestionLifecycleStore(db))
    const wrongState = await lifecycle.read({ actorRef: `student:${student.id}`, wrongQuestionRef: wrong.items[0].wrongQuestionRef })
    assert.equal(wrongState.status, 'pending')
    assert.deepEqual(wrongState.knowledgePointRefs, [])

    const retakeAnswers = [{ questionId: q.id, text: 'A', imageIds: [] }, answers[1]]
    const retakeSubmitted = await service.saveAnswers(student.id, retake.id, { revision: retake.revision, answers: retakeAnswers }, true)
    const retakeGrades = [{ questionId: q.id, earnedCenti: 500, comment: '正确' }, grades[1]]
    const retakeBody = { revision: retakeSubmitted.revision, grades: retakeGrades }
    const retakeSource = { ...factSource, sourceRef: `test_center:${retake.id}` }
    const retakeWrongSource = `test-attempt:${retake.id}`
    await assert.rejects(service.publish(excluded.id, retake.id, retakeBody), /无权访问/)
    assert.equal(await db.learnerQuestionAttempt.count({ where: retakeSource }), 0)

    // Abort after the facts, grades and wrong-book writes reached the same transaction.
    const rejectAudit = `"tc_reject_publish_${suffix}"`
    await db.$executeRawUnsafe(`CREATE FUNCTION ${rejectAudit}() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN IF NEW."entity_id" = '${retake.id}' AND NEW."action" = 'publish' THEN
        RAISE EXCEPTION 'synthetic publish audit failure';
      END IF; RETURN NEW; END; $$`)
    try {
      await db.$executeRawUnsafe(`CREATE TRIGGER ${rejectAudit} BEFORE INSERT ON "test_center_audits" FOR EACH ROW EXECUTE FUNCTION ${rejectAudit}()`)
      const beforeRevision = await db.wrongQuestionBookRevision.findUnique({ where: { userId: student.id } })
      await assert.rejects(service.publish(teacher.id, retake.id, retakeBody), /synthetic publish audit failure/)
      assert.equal((await service.readAttempt(student.id, 'student', retake.id)).state, 'submitted')
      assert.equal(await db.learnerQuestionAttempt.count({ where: retakeSource }), 0)
      assert.equal(await db.wrongQuestion.count({ where: { userId: student.id, sourceContextRef: retakeWrongSource } }), 0)
      assert.deepEqual(await db.wrongQuestionBookRevision.findUnique({ where: { userId: student.id } }), beforeRevision)
    } finally {
      await db.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${rejectAudit} ON "test_center_audits"`)
      await db.$executeRawUnsafe(`DROP FUNCTION ${rejectAudit}()`)
    }
    assert.equal((await service.publish(teacher.id, retake.id, retakeBody)).totalCenti, 750)
    assert.equal((await service.publish(teacher.id, retake.id, retakeBody)).totalCenti, 750)
    const retakeFacts = await db.learnerQuestionAttempt.findMany({ where: retakeSource, orderBy: { questionId: 'asc' } })
    assert.deepEqual(retakeFacts.map(fact => [fact.questionId, fact.outcome]), [
      [snapshot.questions[0].questionId, 'correct'],
      [snapshot.questions[1].questionId, 'partial'],
    ])
    assert.equal(await db.learnerQuestionAttempt.count({ where: factSource }), 2)
    assert.equal(await db.wrongQuestion.count({ where: { userId: student.id, sourceContextRef: retakeWrongSource } }), 1)

    // A frozen snapshot with a drifted bank digest still gets its normal
    // reviewed result. The writer only records the provable questions.
    const nextTask = await service.dispatch(teacher.id, p.id, { ...dispatch, revision: revised.revision, requestKey: randomUUID() })
    const next = await db.testCenterAttempt.findUniqueOrThrow({
      where: { taskId_studentId: { taskId: nextTask.id, studentId: student.id } },
    })
    await db.question.update({ where: { id: revisedQuestions[0].questionId }, data: { contentHash: '0'.repeat(64) } })
    const nextSubmitted = await service.saveAnswers(student.id, next.id, { revision: next.revision, answers }, true)
    const nextBody = { revision: nextSubmitted.revision, grades: retakeGrades.map(grade => ({ ...grade, earnedCenti: 500 })) }
    assert.equal((await service.publish(teacher.id, next.id, nextBody)).totalCenti, 1000)
    const nextSource = { ...factSource, sourceRef: `test_center:${next.id}` }
    const surviving = await db.learnerQuestionAttempt.findMany({ where: nextSource })
    assert.deepEqual(surviving.map(fact => fact.questionId), [revisedQuestions[1].questionId])
    const audit = await db.testCenterAudit.findFirstOrThrow({ where: { entityId: next.id, action: 'publish' } })
    assert.deepEqual((audit.detail as any).questionAttemptFacts, { recorded: 1, unverified: 1 })
    assert.equal(await db.wrongQuestion.count({ where: { userId: student.id, sourceContextRef: `test-attempt:${next.id}` } }), 0)
    // Deadline and extension operate independently of class membership changes.
    await db.testCenterTask.update({ where: { id: task.id }, data: { deadline: new Date(0) } })
    await service.taskAction(teacher.id, task.id, { action: 'extend', deadline: new Date(Date.now() + 60000).toISOString() })
    await assert.rejects(service.saveAnswers(student.id, id, { revision: result.revision, answers }), /已交卷/)
  } finally { await db.$disconnect() }
})

test('test center: malformed recognition output is rejected without an internal server error', { skip: !url }, async () => {
  const target = new URL(url!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/test_center_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const suffix = randomUUID().slice(0, 8)
  let recognition: unknown = { questions: { invalid: true } }
  const ai = {
    image: async () => '1. 1 + 1 = ( )',
    json: async () => recognition,
  }
  const service = new TestCenterService(db, ai as any)
  try {
    const teacher = await db.user.create({ data: { username: `tc-malformed-${suffix}`, password: 'test-only', name: '测试老师' } })
    const paper = await service.createPaper(teacher.id, { title: '异常识别结果', subject: '数学' })
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
    const [source] = await service.upload(teacher.id, 'teacher', paper.id, 'questions', [{ buffer: image, size: image.length, originalname: 'sample.png' } as any])
    await assert.rejects(
      service.recognize(teacher.id, paper.id, { revision: paper.revision, assetIds: [source.id], mode: 'continuous' }),
      (error: unknown) => {
        assert.ok(error instanceof BadRequestException)
        assert.match((error as Error).message, /题目列表格式异常/)
        return true
      },
    )
    recognition = { questions: [] }
    await assert.rejects(
      service.recognize(teacher.id, paper.id, { revision: paper.revision, assetIds: [source.id], mode: 'continuous' }),
      (error: unknown) => {
        assert.ok(error instanceof BadRequestException)
        assert.match(error.message, /未识别到题目/)
        return true
      },
    )
    const retained = await service.readPaper(teacher.id, paper.id)
    assert.equal(retained.revision, paper.revision, 'failed recognition must not save a new revision')
    assert.deepEqual(retained.draft, paper.draft)
    assert.equal(retained.assets[0].id, source.id)
  } finally { await db.$disconnect() }
})
