import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('recognized crop handoff saves the wrong question then starts its original four-step learning session', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const uploads = new StudentUploadedWrongQuestionService(prisma, {} as any)
  uploads.collectKnowledgeTags = async () => {}
  const photos = new PhotoStudyService(prisma, new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma)), createPrismaPhotoCollectionOwner(prisma), uploads)
  try {
    const user = await prisma.user.create({ data: { username: `map-${Date.now()}`, name: 'map fixture', password: 'test-only' } })
    const other = await prisma.user.create({ data: { username: `map-other-${Date.now()}`, name: 'foreign fixture', password: 'test-only' } })
    const image = await sharp({ create: { width: 120, height: 160, channels: 3, background: '#fff' } }).png().toBuffer()
    const batch = await photos.createBatch(user.id, 'collect', 'map-batch', null, 'manual_single')
    const page = await photos.savePage(user.id, batch.id, { buffer: image, mimetype: 'image/png', size: image.length } as any, 'map-page')
    const candidateBatch = await photos.createCandidate(user.id, batch.id, [{ pageId: page.pages[0].id, rect: { x: 10, y: 20, width: 60, height: 70 } }], page.revision, 'map-crop')
    await prisma.photoStudyCandidate.update({ where: { id: candidateBatch.candidates[0].id }, data: { status: 'ready', card: { title: '12 + 8 = ?', type: 'short_answer', subject: '数学', options: [], userAnswer: '', correctAnswer: '20', analysis: '12 加 8 等于 20' } } })
    const candidate = (await photos.readBatch(user.id, batch.id)).candidates[0]
    await assert.rejects(photos.startConversation(other.id, candidate.id, candidate.revision), /题目不存在/)
    await assert.rejects(photos.startConversation(user.id, candidate.id, candidate.revision + 1), /更新/)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 0)
    const results = await Promise.all([photos.startConversation(user.id, candidate.id, candidate.revision), photos.startConversation(user.id, candidate.id, candidate.revision)])
    assert.equal(results[0].wrongQuestionId, results[1].wrongQuestionId)
    assert.equal(await prisma.wrongQuestion.count({ where: { userId: user.id } }), 1)
    const saved = await prisma.wrongQuestion.findUniqueOrThrow({ where: { id: results[0].wrongQuestionId }, include: { sourceImage: true } })
    assert.equal(saved.notebookId, null, 'no notebook selection is required')
    const metadata = await sharp(saved.sourceImage!.data).metadata()
    assert.equal(metadata.width, 60); assert.equal(metadata.height, 70)
    const complete = await photos.readBatch(user.id, batch.id)
    assert.equal(complete.status, 'completed')
    assert.equal(complete.candidates[0].wrongQuestionId, saved.id)
    assert.equal(complete.candidates[0].status, 'collected')
    const teaching = await photos.startTeaching(user.id, candidate.id, 'map-teacher')
    assert.ok(teaching.sessionId)
    assert.equal((await photos.startTeaching(user.id, candidate.id, 'map-teacher-retry')).sessionId, teaching.sessionId)
    assert.equal(await prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1, 'opens the original four-step learning session')
    assert.equal((await photos.startConversation(user.id, candidate.id, complete.candidates[0].revision)).wrongQuestionId, saved.id)
    assert.equal((await photos.listDrafts(user.id, 0)).items.length, 0)
  } finally { uploads.onModuleDestroy(); await prisma.$disconnect() }
})
