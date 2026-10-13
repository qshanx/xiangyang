import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { PrismaWrongQuestionBookReader, createPrismaWrongQuestionBookStore } from '../src/learning-core/correction/adapters/prisma-wrong-question-book-reader'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('subject classification, total wrongbook enrollment and later notebook assignment persist without duplicates', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1'); assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    const user = await prisma.user.create({ data: { username: `subject-${randomUUID()}`, password: 'synthetic', name: 'subject-test' } })
    const other = await prisma.user.create({ data: { username: `s-foreign-${randomUUID()}`, password: 'synthetic', name: 'other' } })
    const math = await prisma.subject.upsert({ where: { code: 'math' }, update: {}, create: { code: 'math', name: '数学' } })
    await prisma.subject.upsert({ where: { code: 'synthetic-exam-label' }, update: {}, create: { code: 'synthetic-exam-label', name: '第一次月考' } })
    const book = await prisma.studentWrongQuestionNotebook.create({ data: { userId: user.id, name: '第一次月考' } })
    const foreignBook = await prisma.studentWrongQuestionNotebook.create({ data: { userId: other.id, name: '外国本' } })
    const owner = createPrismaPhotoCollectionOwner(prisma)
    const photos = new PhotoStudyService(prisma, new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma)), owner)
    let review: () => Promise<any> = async () => ({ correctAnswer: '5', analysis: '参考计算' })
    const collection = new PhotoCollectionService(prisma, { reviewUploadedQuestion: async () => review(), reviewPhotoStudyQuestion: async () => review() } as any, owner)
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toBuffer()
    const fixture = async (subject: string | null, target: number | null = null) => {
      const key = randomUUID()
      const batch = await photos.createBatch(user.id, 'collect', key, target)
      const withPage = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, `${key}-page`)
      await prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { acquisitionStatus: 'ended' } })
      const card = { title: '2 + 3 = ?', type: 'short_answer', subject, options: [], userAnswer: '4', correctAnswer: '5', analysis: '参考计算', knowledgePoints: [], difficulty: 1, variants: [] }
      const candidate = await prisma.photoStudyCandidate.create({ data: { batchId: batch.id, status: 'ready', card, verification: { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' }, regions: [{ pageId: withPage.pages[0].id, rect: { x: 0, y: 0, width: 8, height: 8 } }] } })
      const current = await photos.readBatch(user.id, batch.id)
      return { batch, candidate, command: { expectedBatchRevision: current.revision, targetNotebookId: target, candidates: [{ id: candidate.id, expectedRevision: candidate.revision }] } }
    }
    for (const [subject, expected] of [['数学', math.id], [null, null], ['可能是数学', null], ['第一次月考', null], ['通用技术', null]] as const) {
      const f = await fixture(subject)
      const requestId = randomUUID()
      const result = await collection.collect(user.id, f.batch.id, f.command, requestId)
      assert.ok(result[0].wrongQuestionId, JSON.stringify(result))
      assert.deepEqual(await collection.collect(user.id, f.batch.id, f.command, requestId), result)
      const stored = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: result[0].wrongQuestionId! }, include: { question: true } })
      assert.equal(stored.notebookId, null)
      assert.equal(stored.question.subjectId, expected)
      assert.equal(stored.userAnswer, '4')
      assert.equal(await prisma.wrongQuestion.count({ where: { questionId: stored.questionId } }), 1)
      const before = { questionId: stored.questionId, userAnswer: stored.userAnswer, coachingState: stored.coachingState, sourceVersion: stored.sourceVersion }
      await createPrismaWrongQuestionNotebookOwner(prisma).assign(user.id, [stored.id], book.id)
      const after = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: stored.id } })
      assert.equal(after.notebookId, book.id)
      assert.deepEqual({ questionId: after.questionId, userAnswer: after.userAnswer, coachingState: after.coachingState, sourceVersion: after.sourceVersion }, before)
      const listed = await new PrismaWrongQuestionBookReader(createPrismaWrongQuestionBookStore(prisma)).list(`student:${user.id}`)
      const listedItem = listed.find(item => item.wrongQuestionRef === `wrong-question:${stored.id}`)
      assert.equal(listedItem?.notebookId, book.id)
      assert.equal(listedItem?.subject, expected === null ? undefined : '数学')
    }
    await assert.rejects(photos.createBatch(user.id, 'collect', 'foreign-notebook', foreignBook.id), /错题本不存在/)
    const raced = await fixture('数学')
    await prisma.photoStudyCandidate.update({ where: { id: raced.candidate.id }, data: { card: { ...(raced.candidate.card as any), analysis: '' } } })
    review = async () => {
      await photos.updateTarget(user.id, raced.batch.id, book.id, raced.command.expectedBatchRevision, 'target-race')
      return { correctAnswer: '5', analysis: '参考计算' }
    }
    const result = await collection.collect(user.id, raced.batch.id, raced.command, 'null-target-race')
    assert.equal(result[0].wrongQuestionId, null)
    assert.match(result[0].error!, /重新加载.*核对/)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 5)
  } finally { await prisma.$disconnect() }
})
