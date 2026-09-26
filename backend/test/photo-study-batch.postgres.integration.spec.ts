import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { PrismaClient } from '@prisma/client'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import sharp = require('sharp')

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
test('private persisted photo batches, idempotency and revision', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const secret = 'photo-study-isolated-secret'
  const before = process.env.JWT_SECRET
  process.env.JWT_SECRET = secret
  @Module({ imports: [PassportModule.register({ defaultStrategy: 'jwt' })], controllers: [PhotoStudyController], providers: [
    JwtStrategy, PhotoStudyService,
    { provide: StudentNotebooksService, useValue: { requireOwned: async (userId: number, id: number) => {
      const found = await prisma.studentWrongQuestionNotebook.findFirst({ where: { id, userId } })
      if (!found) { const { NotFoundException } = await import('@nestjs/common'); throw new NotFoundException('错题本不存在') }
      return found
    } } },
    { provide: 'PRISMA', useValue: prisma },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: ActiveRoleGuard },
  ] }) class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: ['error'] })
  app.setGlobalPrefix('api')
  try {
    const student = await prisma.user.create({ data: { username: 'photo-owner', password: 'test-only', name: 'owner' } })
    const other = await prisma.user.create({ data: { username: 'photo-other', password: 'test-only', name: 'other' } })
    const role = await prisma.role.create({ data: { name: 'student', displayName: '学生', description: 'isolated test student' } })
    await prisma.userRole.createMany({ data: [student.id, other.id].map(userId => ({ userId, roleId: role.id })) })
    const notebook = await prisma.studentWrongQuestionNotebook.create({ data: { userId: student.id, name: '数学' } })
    const foreign = await prisma.studentWrongQuestionNotebook.create({ data: { userId: other.id, name: '数学' } })
    await app.listen(0, '127.0.0.1')
    const baseUrl = await app.getUrl()
    const token = (id: number) => new JwtService({ secret }).sign({ sub: id, username: `user${id}`, type: 'access', activeRole: 'student', tver: 1 })
    const studentToken = token(student.id), otherStudentToken = token(other.id)
    const send = (bearer: string, path: string, init: RequestInit = {}) => fetch(baseUrl + '/api/student/photo-study' + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` } })
    const json = (body: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const first = await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'batch-1' }))
    assert.equal(first.status, 201)
    const batch = await first.json() as any
    assert.equal((await send(otherStudentToken, `/batches/${batch.id}`)).status, 404)
    assert.equal((await (await send(studentToken, '/draft')).json() as any).id, batch.id)
    assert.equal((await (await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'batch-1' }))).json() as any).id, batch.id)
    assert.equal((await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'batch-1' }))).status, 409)
    assert.equal((await send(studentToken, '/batches', json({ mode: 'collect', requestId: 'foreign-target', targetNotebookId: foreign.id }))).status, 404)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: foreign.id, expectedRevision: batch.revision, requestId: 'foreign-patch' }) })).status, 404)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'solve', targetNotebookId: notebook.id, expectedRevision: batch.revision, requestId: 'mode-patch' }) })).status, 400)
    const updated = await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: notebook.id, expectedRevision: batch.revision, requestId: 'target-1' }) })
    assert.equal(updated.status, 200, await updated.clone().text())
    assert.equal((await updated.json() as any).targetNotebookId, notebook.id)
    assert.equal((await send(studentToken, `/batches/${batch.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetNotebookId: null, expectedRevision: batch.revision, requestId: 'target-2' }) })).status, 409)
    const fresh = new PhotoStudyService(prisma, app.get(StudentNotebooksService))
    assert.equal((await fresh.readBatch(student.id, batch.id)).targetNotebookId, notebook.id)
    const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer()
    const upload = (bytes: Buffer, requestId: string) => {
      const form = new FormData()
      form.append('file', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'question.png')
      form.append('requestId', requestId)
      return send(studentToken, `/batches/${batch.id}/pages`, { method: 'POST', body: form })
    }
    const savedPageResponse = await upload(png, 'upload-1')
    assert.equal(savedPageResponse.status, 201, await savedPageResponse.clone().text())
    const saved = await savedPageResponse.json() as any
    assert.equal(saved.pages.length, 1)
    assert.deepEqual([saved.pages[0].width, saved.pages[0].height], [3, 2])
    assert.equal((await (await upload(png, 'upload-1')).json() as any).pages.length, 1)
    assert.equal((await upload(await sharp(png).negate().toBuffer(), 'upload-1')).status, 409)
    const image = await send(studentToken, `/pages/${saved.pages[0].id}/image`)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('cache-control'), 'private, no-store')
    assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
    assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width, 3)
    assert.equal((await send(otherStudentToken, `/pages/${saved.pages[0].id}/image`)).status, 404)
    assert.equal((await upload(Buffer.from('<svg/>'), 'bad-upload')).status, 400)
    assert.equal((await fresh.readBatch(student.id, batch.id)).pages.length, 1)
    const candidate = await prisma.photoStudyCandidate.create({ data: {
      batchId: batch.id, regions: [{ pageId: saved.pages[0].id, rect: { x: 0, y: 0, width: 2, height: 2 } }],
      card: { title: '题一', type: 'single', subject: '数学', options: [], userAnswer: 'B', correctAnswer: 'A' },
      solution: { answer: 'A' }, status: 'ready',
    } })
    const edit = (revision: number, patch: unknown, requestId: string, bearer = studentToken) => send(bearer, `/batches/${batch.id}/candidates/${candidate.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedRevision: revision, patch, requestId }),
    })
    assert.equal((await edit(1, { selected: false }, 'edit-foreign', otherStudentToken)).status, 404)
    const edited = await edit(1, { card: { title: '题一改', type: 'single', subject: '数学', options: [], userAnswer: 'B' } }, 'edit-1')
    assert.equal(edited.status, 200, await edited.clone().text())
    const editedBody = await edited.json() as any
    assert.equal(editedBody.candidates[0].card.correctAnswer, undefined)
    assert.equal(editedBody.candidates[0].status, 'located')
    assert.equal((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).solution, null)
    assert.equal(((await prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).card as any).correctAnswer, undefined)
    assert.equal((await edit(1, { selected: false }, 'edit-stale')).status, 409)
    assert.equal((await edit(2, { regions: [{ pageId: saved.pages[0].id, rect: { x: 2, y: 0, width: 2, height: 2 } }] }, 'edit-outside')).status, 400)
    assert.equal((await edit(2, { card: { title: '坏选项', type: 'single', subject: null, options: [null], userAnswer: 'B' } }, 'edit-null-option')).status, 400)
    assert.equal((await edit(2, { selected: false }, 'edit-2')).status, 200)
    await prisma.photoStudySession.create({ data: { userId: student.id, candidateId: candidate.id, coachingState: {} } })
    assert.equal((await edit(3, { selected: true }, 'edit-used')).status, 409)
    const abandoned = await send(studentToken, `/batches/${batch.id}/abandon`, json({ expectedRevision: editedBody.revision + 1, requestId: 'abandon-1' }))
    assert.equal(abandoned.status, 200)
    assert.equal((await prisma.photoStudyPage.count({ where: { batchId: batch.id } })), 1)
    assert.equal((await prisma.photoStudySession.count({ where: { candidateId: candidate.id } })), 1)
    assert.equal(await fresh.latestDraft(student.id), null)
    const solve = await send(studentToken, '/batches', json({ mode: 'solve', requestId: 'solve-1', targetNotebookId: notebook.id }))
    assert.equal(solve.status, 201)
    const solveBatch = await solve.json() as any
    assert.equal(solveBatch.targetNotebookId, notebook.id)
    assert.equal(await fresh.latestDraft(student.id), null)
    await prisma.$executeRawUnsafe('CREATE FUNCTION photo_study_test_delay() RETURNS trigger AS $$ BEGIN PERFORM pg_sleep(0.5); RETURN NEW; END; $$ LANGUAGE plpgsql')
    await prisma.$executeRawUnsafe('CREATE TRIGGER photo_study_test_delay BEFORE UPDATE ON photo_study_batches FOR EACH ROW EXECUTE FUNCTION photo_study_test_delay()')
    try {
      const targetPatch = (targetNotebookId: number | null) => send(studentToken, `/batches/${solveBatch.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetNotebookId, expectedRevision: 1, requestId: 'concurrent-target' }),
      })
      const firstPatch = targetPatch(null)
      await new Promise(resolve => setTimeout(resolve, 100))
      const secondPatch = targetPatch(null)
      const [one, two] = await Promise.all([firstPatch, secondPatch])
      assert.deepEqual([one.status, two.status], [200, 200], `first=${await one.clone().text()} second=${await two.clone().text()}`)
      assert.deepEqual(await one.json(), await two.json())
      assert.equal((await fresh.readBatch(student.id, solveBatch.id)).revision, 2)
      assert.equal(await prisma.photoStudyReceipt.count({ where: { userId: student.id, operation: `batch:target:${solveBatch.id}`, requestId: 'concurrent-target' } }), 1)
      assert.equal((await targetPatch(notebook.id)).status, 409)
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER photo_study_test_delay ON photo_study_batches')
      await prisma.$executeRawUnsafe('DROP FUNCTION photo_study_test_delay()')
    }
  } finally { await app.close(); await prisma.$disconnect(); if (before === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = before }
})
