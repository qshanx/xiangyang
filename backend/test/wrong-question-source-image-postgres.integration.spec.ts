import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StudentUploadedWrongQuestionService } from '../src/student/student-uploaded-wrong-question.service'
import { StudentUploadedWrongQuestionController } from '../src/student/student-uploaded-wrong-question.controller'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'

@Module({})
class SourceImageHttpTestModule {}

const url = process.env.SOURCE_IMAGE_TEST_DATABASE_URL
if (url && (new URL(url).hostname !== '127.0.0.1' || new URL(url).pathname !== '/xiangyang_source_image_test')) throw new Error('Requires dedicated local xiangyang_source_image_test database')
const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4DwYMEAoAU7oL9ZisIGcAAAAASUVORK5CYII=', 'base64')
const card = { title: '如图，证明 BD=CD', type: 'short_answer', subject: null, knowledgePoints: [], difficulty: 2, userAnswer: '不会', correctAnswer: 'BD=CD', errorReason: '待确认', remediation: '', stepHints: [], analysis: '', pitfalls: [], options: [], variants: [] }

test('PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认', { skip: !url, timeout: 20000 }, async () => {
  const { PrismaClient } = require(process.env.SOURCE_IMAGE_TEST_CLIENT || '@prisma/client')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const fresh = new PrismaClient({ datasources: { db: { url } } })
  const dir = await mkdtemp(join(tmpdir(), 'wrong-image-postgres-'))
  const image: any = { path: join(dir, 'question.png'), mimetype: 'image/png', originalname: 'question.png', filename: 'question.png', size: bytes.length }
  const ai: any = { recognizeUploadedQuestionImage: async () => card }
  try {
    const user = await db.user.create({ data: { username: `source-image-${process.pid}-${Date.now()}`, password: 'test-only', name: '测试学生' } })
    const service = new StudentUploadedWrongQuestionService(db, ai)
    await writeFile(image.path, bytes)
    const draft = await new StudentUploadedWrongQuestionController(service).recognize(image, { user: { id: user.id, roles: ['student'] } })
    assert.ok('draftId' in draft, 'legacy recognition request returns a draft')
    await assert.rejects(access(image.path))
    const results = await Promise.allSettled([service.confirm(user.id, { draftId: draft.draftId }), service.confirm(user.id, { draftId: draft.draftId })])
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
    const result: any = results.find(r => r.status === 'fulfilled')
    const id = result.value.wrongQuestionId
    await db.$disconnect()
    const restored = new StudentUploadedWrongQuestionService(fresh, ai)
    assert.deepEqual((await restored.sourceImage(user.id, id)).data, bytes)
    await assert.rejects(restored.sourceImage(user.id + 100000, id), /错题不存在/)
    const headers: Record<string, any> = {}; let responseBytes: any
    await new StudentUploadedWrongQuestionController(restored).sourceImage(id, { user }, { setHeader: (key: string, value: any) => { headers[key] = value }, end: (data: any) => { responseBytes = data } } as any)
    assert.equal(headers['Cache-Control'], 'private, no-store')
    assert.equal(headers['X-Content-Type-Options'], 'nosniff')
    assert.deepEqual(responseBytes, bytes)
    // Historical cards have no image; attaching must not change the learning state.
    const oldDraft = await fresh.studentUploadedWrongQuestionDraft.create({ data: { userId: user.id, recognized: card, expiresAt: new Date(Date.now() + 60000) } })
    const old = await restored.confirm(user.id, { draftId: oldDraft.id })
    const before = await restored.coaching(user.id, old.wrongQuestionId)
    assert.equal(before.question.hasSourceImage, false)
    // Exercise actual multipart parsing, not a synthetic API accepting any POST.
    const app = await NestFactory.create({ module: SourceImageHttpTestModule, controllers: [StudentUploadedWrongQuestionController], providers: [{ provide: StudentUploadedWrongQuestionService, useValue: restored }] }, { logger: false })
    app.use((req: any, _res: any, next: any) => { req.user = user; next() })
    let after: any
    try {
      await app.listen(0, '127.0.0.1')
      const payload = new FormData(); payload.append('file', new Blob([bytes], { type: 'image/png' }), 'question.png')
      const endpoint = `${await app.getUrl()}/student/wrong-questions/${old.wrongQuestionId}/source-image`
      const uploaded = await fetch(endpoint, { method: 'POST', body: payload })
      assert.equal(uploaded.status, 201)
      after = await uploaded.json()
      const fetched = await fetch(endpoint)
      assert.equal(fetched.headers.get('cache-control'), 'private, no-store')
      assert.deepEqual(Buffer.from(await fetched.arrayBuffer()), bytes)
    } finally { await app.close() }
    assert.deepEqual(after.messages, before.messages)
    assert.equal(after.version, before.version)
    assert.equal(after.phase, before.phase)
    assert.equal(after.question.hasSourceImage, true)
    await writeFile(image.path, bytes)
    await assert.rejects(restored.supplementSourceImage(user.id, old.wrongQuestionId, image), /已有原图/)
    await assert.rejects(restored.supplementSourceImage(user.id + 100000, old.wrongQuestionId, image), /错题不存在/)
    await writeFile(image.path, '<svg onload="alert(1)"></svg>')
    await assert.rejects(restored.recognize(user.id, image), /真实 JPEG/)
    const expired = await fresh.studentUploadedWrongQuestionDraft.create({ data: { userId: user.id, recognized: card, expiresAt: new Date(Date.now() - 1) } })
    await assert.rejects(restored.confirm(user.id, { draftId: expired.id }), /已失效/)
    // DB invariants reject orphan/private-to-public attachment mistakes.
    await assert.rejects(fresh.studentWrongQuestionSourceImage.create({ data: { mimeType: 'image/png', sha256: 'a'.repeat(64), data: bytes } }))
    const publicQuestion = await fresh.question.findFirst({ where: { wrongQuestions: { some: { id } } } })
    assert.ok(!JSON.stringify(publicQuestion).includes(bytes.toString('base64')))
    await writeFile(image.path, bytes)
    const raceDraft = await restored.recognize(user.id, image)
    await fresh.$executeRawUnsafe('CREATE OR REPLACE FUNCTION source_image_test_delay() RETURNS trigger AS $$ BEGIN PERFORM pg_sleep(0.4); RETURN NEW; END; $$ LANGUAGE plpgsql')
    await fresh.$executeRawUnsafe('CREATE TRIGGER source_image_test_delay BEFORE INSERT ON wrong_questions FOR EACH ROW EXECUTE FUNCTION source_image_test_delay()')
    try {
      await fresh.studentUploadedWrongQuestionDraft.update({ where: { id: raceDraft.draftId }, data: { expiresAt: new Date(Date.now() + 180) } })
      await fresh.studentWrongQuestionSourceImage.updateMany({ where: { draftId: raceDraft.draftId }, data: { expiresAt: new Date(Date.now() + 180) } })
      const confirm = restored.confirm(user.id, { draftId: raceDraft.draftId })
      await new Promise(resolve => setTimeout(resolve, 250))
      const cleanup = restored.recognize(user.id, image)
      const [raceResult] = await Promise.all([confirm, cleanup])
      assert.deepEqual((await restored.sourceImage(user.id, raceResult.wrongQuestionId)).data, bytes, '确认已认领草稿时，过期清理不得删除原图')
    } finally { await fresh.$executeRawUnsafe('DROP TRIGGER source_image_test_delay ON wrong_questions'); await fresh.$executeRawUnsafe('DROP FUNCTION source_image_test_delay()') }
  } finally { await db.$disconnect(); await fresh.$disconnect(); await rm(dir, { recursive: true, force: true }) }
})
