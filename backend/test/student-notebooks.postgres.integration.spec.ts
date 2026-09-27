import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { HttpException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const url = process.env.NOTEBOOK_TEST_DATABASE_URL
test('notebooks initialize once, count privately, and assign atomically only within one owner', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.ok(['localhost', '127.0.0.1'].includes(target.hostname) && ['/notebook_test', '/xiangyang_regression'].includes(target.pathname), 'dedicated local test database required')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const suffix = randomUUID().slice(0, 8)
  try {
    const owner = await prisma.user.create({ data: { username: `notebook-${suffix}`, password: 'test-only', name: '学生' } })
    const stranger = await prisma.user.create({ data: { username: `stranger-${suffix}`, password: 'test-only', name: '他人' } })
    const bank = await prisma.questionBank.create({ data: { name: `test-${suffix}`, createdById: owner.id } })
    const q1 = await prisma.question.create({ data: { questionBankId: bank.id, createdById: owner.id, type: 'single', title: '题一', content: {}, correctAnswer: 'A' } })
    const q2 = await prisma.question.create({ data: { questionBankId: bank.id, createdById: owner.id, type: 'single', title: '题二', content: {}, correctAnswer: 'B' } })
    const ownWrong = await prisma.wrongQuestion.create({ data: { userId: owner.id, questionId: q1.id, sourceType: 'test', userAnswer: 'B', correctAnswer: 'A' } })
    const foreignWrong = await prisma.wrongQuestion.create({ data: { userId: stranger.id, questionId: q2.id, sourceType: 'test', userAnswer: 'A', correctAnswer: 'B' } })
    assert.deepEqual((await notebooks.list(owner.id)).map(book => book.name), ['数学', '语文', '英语'])
    const custom = await notebooks.create(owner.id, { name: ' 数学专项 ' })
    assert.equal(custom.name, '数学专项')
    assert.deepEqual((await notebooks.list(stranger.id)).map(book => [book.name, book.count]), [['数学', 0], ['语文', 0], ['英语', 0]])
    await assert.rejects(() => notebooks.assign(stranger.id, [ownWrong.id], custom.id),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 404)
    await assert.rejects(() => notebooks.assign(owner.id, [ownWrong.id, foreignWrong.id], custom.id),
      (error: unknown) => error instanceof HttpException && error.getStatus() === 404)
    assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: ownWrong.id } })).notebookId, null)
    await notebooks.assign(owner.id, [ownWrong.id], custom.id)
    await notebooks.assign(owner.id, [ownWrong.id], custom.id)
    assert.equal((await prisma.wrongQuestion.count({ where: { userId: owner.id, notebookId: custom.id } })), 1)
    assert.equal((await notebooks.list(owner.id)).find(book => book.id === custom.id)?.count, 1)
    assert.equal((await notebooks.list(stranger.id)).reduce((sum, book) => sum + book.count, 0), 0)
    await assert.rejects(() => prisma.wrongQuestion.update({ where: { id: foreignWrong.id }, data: { notebookId: custom.id } }),
      (error: unknown) => (error as { code?: string }).code === 'P2003')
    assert.equal((await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: foreignWrong.id } })).notebookId, null)
    const defaultBook = (await notebooks.list(owner.id))[0]
    await prisma.studentWrongQuestionNotebook.delete({ where: { id: defaultBook.id } })
    assert.equal((await notebooks.list(owner.id)).some(book => book.id === defaultBook.id), false, 'initial defaults are not recreated after deletion')
  } finally { await prisma.$disconnect() }
})
