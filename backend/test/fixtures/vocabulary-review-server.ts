// Disposable loopback-only acceptance: actual controller/service/PostgreSQL,
// synthetic login and reviewed test content; no external model calls.
import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { createHash, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { StudentVocabularyController } from '../../src/vocabulary/vocabulary-learning.controller'
import { VocabularyLearningService } from '../../src/vocabulary/vocabulary-learning.service'
const url = process.env.VOCABULARY_ADAPTATION_DATABASE_URL
if (!url || new URL(url).hostname !== '127.0.0.1' || !new URL(url).pathname.startsWith('/vocabulary_')) throw new Error('Dedicated local vocabulary test database only')
const prisma = new PrismaClient({ datasources: { db: { url } } })
const service = new VocabularyLearningService(prisma, { complete: async () => { throw new Error('No external model in acceptance') } } as any)
@Module({ controllers: [StudentVocabularyController], providers: [{ provide: VocabularyLearningService, useValue: service }] })
class AcceptanceModule {}
async function main() {
  const id = randomUUID(), user = await prisma.user.create({ data: { username: id, name: '本地验收学生', password: 'synthetic-only' } })
  const scope = { grade: '验收', edition: id, volume: '上册', unitCode: 'U1' }
  const past = new Date(Date.now() - 2 * 86400000), future = new Date(Date.now() + 7 * 86400000)
  for (const [position, direction] of ['chinese_to_english', 'context'].entries()) {
    const text = position ? 'right now' : 'accept'
    const word = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`fixture-word:${id}:${position}`).digest('hex'), ...scope, word: text } })
    const entry = await prisma.vocabularyEntry.create({ data: { ...scope, wordId: word.id, isCurrent: true, sortOrder: position, unitTitle: '本地验收课时', word: text, meaning: position ? '现在' : '接受', phonetic: '/test/', partOfSpeech: 'fixture', sourceNote: '仅本地合成验收', contentHash: randomUUID(), status: 'published', wordAudioRef: '/fixture.wav', example: 'Will you accept it?', contextHintZh: '你愿意接受吗？', contexts: position ? [{ id: 'context-one', sense: '现在', sentence: 'Please come right now.', question: '对方希望你何时来？', options: ['现在', '明天'], correctIndex: 0, explanation: 'right now 在这里表示现在。', source: '仅本地合成验收', diagnostic: { question: 'right now 表示什么？', options: ['现在', '明天'], correctIndex: 0 } }] : [] } })
    await prisma.vocabularyLearningState.create({ data: { learnerId: user.id, entryId: entry.id, firstDirectionDone: true, reverseDirectionDone: true, lastAnsweredAt: past, createdAt: past } })
    for (const d of ['english_to_chinese', 'chinese_to_english', 'context']) await prisma.vocabularyDirectionState.create({ data: { learnerId: user.id, entryId: entry.id, direction: d, dueAt: d === direction ? new Date(past.getTime() + position * 1000) : future } })
  }
  const app = await NestFactory.create(AcceptanceModule, { logger: ['error'] }); app.setGlobalPrefix('api')
  app.use((req: any, _res: any, next: any) => { req.user = { id: user.id }; next() })
  const http = app.getHttpAdapter().getInstance(), express = require('express')
  http.get('/api/auth/me', (_req: any, res: any) => res.json({ activeRole: 'student', availableRoles: ['student'] }))
  http.get('/api/acceptance/state', async (_req: any, res: any) => res.json({ scope, attempts: await prisma.vocabularyAttempt.findMany({ where: { learnerId: user.id } }), directions: await prisma.vocabularyDirectionState.findMany({ where: { learnerId: user.id } }) }))
  http.get('/fixture.wav', (_req: any, res: any) => res.status(404).end())
  const dist = resolve(__dirname, '../../../frontend/dist')
  http.use(express.static(dist))
  http.get('/student/*', (_req: any, res: any) => res.sendFile(resolve(dist, 'index.html')))
  await app.listen(Number(process.env.VOCABULARY_ACCEPTANCE_PORT || 55461), '127.0.0.1')
  console.log('VOCABULARY_ACCEPTANCE_READY')
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, async () => { await app.close(); await prisma.$disconnect(); process.exit(0) })
}
void main()
