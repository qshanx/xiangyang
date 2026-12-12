import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Module } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import sharp = require('sharp')
import { AiRouterService } from '../src/ai/ai-router.service'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard'
import { IDENTITY_SELF_ACCOUNT } from '../src/identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from '../src/identity-self-account/legacy-student-profile-compatibility'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_PROJECTION, LEARNING_UNIT, TUTOR_QUALITY_FEEDBACK } from '../src/learning-core/public/v1'
import { SourceFileTicketService } from '../src/student/source-file-ticket.service'
import { StudentChatSessionService } from '../src/student/student-chat-session.service'
import { StudentReadAloudService } from '../src/student/student-read-aloud.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { StudentController } from '../src/student/student.controller'
import { StudentService } from '../src/student/student.service'

test('已登录学生可以通过实际上传及图片读取接口取回同一份私有图片', async t => {
  const root = await mkdtemp(join(tmpdir(), 'coach-private-image-http-'))
  const previous = { JWT_SECRET: process.env.JWT_SECRET, LEARNING_ASSET_STORAGE_ROOT: process.env.LEARNING_ASSET_STORAGE_ROOT }
  process.env.JWT_SECRET = 'fixture-only-coach-image-secret'
  process.env.LEARNING_ASSET_STORAGE_ROOT = root
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(root, { recursive: true, force: true })
  })
  const { JwtStrategy } = await import('../src/auth/strategies/jwt.strategy')
  const owner = 123
  @Module({
    imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
    controllers: [StudentController],
    providers: [
      JwtStrategy,
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: ActiveRoleGuard },
      { provide: 'PRISMA', useValue: { user: { findUnique: async ({ where }: { where: { id: number } }) => (
        where.id === owner ? { id: owner, username: 'fixture', name: 'fixture', status: 1, tokenVersion: 1,
          roles: [{ role: { name: 'student', permissions: [] } }] } : null
      ) } } },
      ...[AiRouterService, CONTENT_CATALOG, IDENTITY_SELF_ACCOUNT, INTERVENTION, LEARNING_PROJECTION,
        LEARNING_UNIT, LEGACY_STUDENT_PROFILE_COMPATIBILITY, TUTOR_QUALITY_FEEDBACK,
        SourceFileTicketService, StudentChatSessionService, StudentReadAloudService,
        StudentWrongQuestionAiAnalysisService, StudentService].map(provide => ({ provide, useValue: {} })),
    ],
  })
  class FixtureModule {}
  const app = await NestFactory.create(FixtureModule, { logger: false, abortOnError: false })
  t.after(() => app.close())
  app.setGlobalPrefix('api')
  await app.listen(0, '127.0.0.1')
  const base = (await app.getUrl()) + '/api'
  const jwt = new JwtService({ secret: process.env.JWT_SECRET })
  const token = jwt.sign({ sub: owner, username: 'fixture', type: 'access', activeRole: 'student', tver: 1 }, { expiresIn: 60 })
  const headers = { Authorization: `Bearer ${token}` }
  const bytes = await sharp({ create: { width: 32, height: 16, channels: 3, background: '#134725' } }).png().toBuffer()
  const uploadPng = (image: Buffer) => {
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(image)], { type: 'image/png' }), 'fixture.png')
    return fetch(base + '/student/upload', { method: 'POST', headers, body: form })
  }
  const upload = await uploadPng(bytes)
  assert.equal(upload.status, 201)
  const attachment = await upload.json()
  assert.match(attachment.url, /^\/student\/chat-images\//)
  const directory = join(root, 'coach-images', String(owner))
  const before = await readdir(directory)
  const incomplete = await uploadPng(bytes.subarray(0, -12)) // 完整像素，缺少 IEND
  assert.equal(incomplete.status, 400)
  const error = await incomplete.json()
  assert.match(error.message, /图片无法完整读取/)
  assert.equal(error.url, undefined)
  assert.deepEqual(await readdir(directory), before)
  const result = await fetch(base + attachment.url, { headers })
  assert.equal(result.status, 200)
  assert.match(result.headers.get('content-type') || '', /^image\/png/)
  assert.equal(result.headers.get('cache-control'), 'private, no-store')
  const data = Buffer.from(await result.arrayBuffer())
  assert.equal(data.length, attachment.size)
  const metadata = await sharp(data).metadata()
  assert.deepEqual([metadata.format, metadata.width, metadata.height], ['png', 32, 16])
  assert.equal((await uploadPng(bytes)).status, 201)
})
