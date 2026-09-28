// Only a dedicated loopback database; real auth, controllers, services and Vue.
import 'reflect-metadata'
import { Global, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import * as bcrypt from 'bcryptjs'
import { AuthModule } from '../../src/auth/auth.module'
import { StudentVocabularyController, VocabularyAdminController } from '../../src/vocabulary/vocabulary-learning.controller'
import { StudentVocabularyProgressController, AdminVocabularyDemoController } from '../../src/vocabulary/vocabulary-progress.controller'
import { VocabularyLearningService } from '../../src/vocabulary/vocabulary-learning.service'
import { VocabularyProgressService } from '../../src/vocabulary/vocabulary-progress.service'
import { ADMIN_DEMO_SCOPE, seedAdminVocabularyDemo } from '../../src/vocabulary/vocabulary-demo-seed'
const url = process.env.VOCABULARY_LEARNING_TEST_DATABASE_URL
if (!url || new URL(url).hostname !== '127.0.0.1' || new URL(url).pathname !== '/vocabulary_evidence') throw new Error('Dedicated local vocabulary_evidence database only')
const prisma = new PrismaClient({ datasources: { db: { url } } })
@Global()
@Module({ providers: [{ provide: 'PRISMA', useValue: prisma }], exports: ['PRISMA'] })
class TestDatabase {}
const learning = new VocabularyLearningService(prisma, { complete: async () => { throw new Error('No external AI in local acceptance') } } as any)
@Module({ imports: [TestDatabase, AuthModule], controllers: [StudentVocabularyController, VocabularyAdminController, StudentVocabularyProgressController, AdminVocabularyDemoController], providers: [{ provide: VocabularyLearningService, useValue: learning }, { provide: VocabularyProgressService, useValue: new VocabularyProgressService(prisma) }] })
class TestApplication {}
async function main() {
  for (const name of ['admin_super','student']) await prisma.role.upsert({ where: { name }, update: {}, create: { name, displayName: name } })
  for (const [username, roleName] of [['admin','admin_super'], ['vocab-student','student'], ['other-admin','admin_super']]) {
    const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } })
    const user = await prisma.user.upsert({ where: { username }, update: {}, create: { username, password: bcrypt.hashSync('VocabDemo123!', 10), name: username, roles: { create: { roleId: role.id } } } })
    if (roleName === 'student') await prisma.studentProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } })
  }
  const catalog = JSON.parse(readFileSync(resolve(__dirname, '../../prisma/seed-data/vocabulary-catalog-v1.json'), 'utf8')).entries.filter((entry:any) => entry.grade === ADMIN_DEMO_SCOPE.grade && entry.edition === ADMIN_DEMO_SCOPE.edition && entry.volume === ADMIN_DEMO_SCOPE.volume)
  for (const entry of catalog) {
    const identityKey = createHash('sha256').update(JSON.stringify([entry.grade,entry.edition,entry.volume,entry.unitCode,entry.word])).digest('hex')
    const identity = await prisma.vocabularyWord.upsert({ where: { identityKey }, update: {}, create: { ...ADMIN_DEMO_SCOPE, unitCode: entry.unitCode, word: entry.word, identityKey } })
    if (await prisma.vocabularyEntry.findFirst({ where: { wordId: identity.id } })) continue
    const options = [...new Set([entry.meaning, ...catalog.filter((other:any) => other.word !== entry.word).map((other:any) => other.meaning)])].slice(0,4)
    const saved = await prisma.vocabularyEntry.create({ data: { ...ADMIN_DEMO_SCOPE, wordId: identity.id, unitCode: entry.unitCode, unitTitle: entry.unitTitle, sortOrder: entry.sortOrder, word: entry.word, meaning: entry.meaning, partOfSpeech: entry.partOfSpeech, example: entry.example, exampleTranslation: entry.exampleTranslation, phonetic: entry.phonetic, wordAudioRef: `/uploads/vocabulary/catalog-v1/${entry.audioFile}`, acceptedChinese: entry.acceptedChinese, status: 'published', isCurrent: true, sourceNote: '本地验收专用；不能发布到生产', contentHash: identityKey, studyContent: { schemaVersion: 1, mnemonic: `拼写观察：${entry.word.split('').join(' · ')}`, example: entry.example, translation: entry.meaning, options, correctIndex: 0, source: '仅用于本地交互验收的合成提示' } } })
    await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: saved.id } })
  }
  const before = await prisma.vocabularyAttempt.count()
  const dry = await seedAdminVocabularyDemo(prisma)
  if (dry.applied) throw Error('dry-run wrote records')
  const applied = await seedAdminVocabularyDemo(prisma, true), repeated = await seedAdminVocabularyDemo(prisma, true)
  if (applied.datasetId !== repeated.datasetId || await prisma.vocabularyAttempt.count() !== before) throw Error('Seed isolation/idempotency failed')
  const app = await NestFactory.create(TestApplication, { logger: ['error'] }); app.setGlobalPrefix('api')
  await app.listen(56388, '127.0.0.1')
  console.log(JSON.stringify({ ready: true, fixture: 'real-auth-local-db', dryRun: dry, idempotent: true, originalAttemptsUnchanged: before }))
  for (const signal of ['SIGTERM','SIGINT'] as const) process.on(signal, async () => { await app.close(); await prisma.$disconnect(); process.exit(0) })
}
void main()
