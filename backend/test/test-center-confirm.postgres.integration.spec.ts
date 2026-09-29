import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { TestCenterService } from '../src/test-center/test-center.service'
import { TeacherTestCenterController } from '../src/test-center/test-center.controller'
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
