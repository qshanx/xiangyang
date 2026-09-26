import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

const databaseUrl = process.env.VOCABULARY_VERSION_PROTECTION_TEST_DATABASE_URL
const databaseTest = databaseUrl ? test : test.skip
const scope = { grade: '版本保护验收', edition: '本地隔离库', volume: '上册', unitCode: 'U1' }

function identityKey(value: string) { return createHash('sha256').update(value).digest('hex') }

databaseTest('真实 PostgreSQL：修订固定已开始轮次，失效保留原始作答且不计入摘要', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), short = suffix.slice(0, 12), testScope = { ...scope, edition: `本地隔离-${short}` }, actor = await prisma.user.create({ data: { username: `vocab-version-${short}`, password: 'test-only', name: '版本保护验收管理员' } })
  const learner = await prisma.user.create({ data: { username: `vocab-learner-${short}`, password: 'test-only', name: '版本保护验收学生' } })
  const service = new VocabularyLearningService(prisma as any, { complete: async () => { throw new Error('external judge unavailable') } } as any)
  const entries: any[] = []
  try {
    for (let index = 0; index < 10; index++) {
      const word = `versionword${index}`
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: identityKey(`${suffix}:${word}`), ...testScope, word } })
      entries.push(await prisma.vocabularyEntry.create({ data: { ...testScope, wordId: identity.id, isCurrent: true, unitTitle: '版本保护课时', sortOrder: index, version: 1, status: 'published', publishedAt: new Date(), word, partOfSpeech: 'fixture', meaning: `词义${index}`, phonetic: '/test/', example: `Example ${word}.`, sourceNote: 'version-protection fixture', wordAudioRef: `/fixture/${index}.wav`, contentHash: identityKey(`${suffix}:content:${index}`) } }))
      await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: entries.at(-1).id } })
    }
    const v1 = entries[0]
    const firstCard: any = await service.startRound(learner.id, testScope, 5)
    assert.equal(firstCard.entryId, v1.id)

    const v2: any = await service.createRevision(actor.id, v1.id)
    await service.publish(actor.id, v2.id, '修正释义示例')
    const current = await prisma.vocabularyEntry.findUniqueOrThrow({ where: { id: v2.id } })
    assert.equal(current.isCurrent, true)
    assert.equal((await prisma.vocabularyEntry.findUniqueOrThrow({ where: { id: v1.id } })).isCurrent, false)

    await service.startRound(learner.id, testScope, 8)
    const active = await prisma.vocabularyLearningRound.findFirstOrThrow({ where: { learnerId: learner.id, status: 'active' }, include: { tasks: true, contents: true } })
    assert.equal(active.contents.find(content => content.wordId === v1.wordId)?.entryId, v1.id)
    assert.equal(active.tasks.find(task => task.entryId === v2.id), undefined)

    await prisma.vocabularyLearningRoundTask.updateMany({ where: { roundId: active.id }, data: { status: 'advanced', completedAt: new Date() } })
    await service.nextForLearner(learner.id, testScope, active.id)
    await prisma.vocabularyDirectionState.create({ data: { learnerId: learner.id, entryId: v1.id, direction: 'english_to_chinese', dueAt: new Date(Date.now() - 60_000), lastAnsweredAt: new Date(Date.now() - 2 * 86400_000) } })
    await prisma.vocabularyDirectionState.updateMany({ where: { learnerId: learner.id }, data: { dueAt: new Date(Date.now() - 60_000), lastAnsweredAt: new Date(Date.now() - 2 * 86400_000) } })
    await prisma.vocabularyLearningState.updateMany({ where: { learnerId: learner.id }, data: { lastAnsweredAt: new Date(Date.now() - 2 * 86400_000) } })
    const nextRound: any = await service.startRound(learner.id, testScope, 5)
    assert.equal(nextRound.entryId, v2.id)

    const answer = await service.answer(learner.id, nextRound.taskId, nextRound.direction, '词义0', false, `version-answer:${suffix}`)
    assert.equal(answer.verdict, 'correct')
    const beforeInvalidation = await prisma.vocabularyAttempt.findFirstOrThrow({ where: { learnerId: learner.id, entryId: v2.id } })
    const stopped = await service.invalidateContent(actor.id, { entryId: v2.id, direction: nextRound.direction, reason: '题干释义错误', idempotencyKey: `invalidate:${suffix}` })
    assert.equal(stopped.repeated, false)
    assert.equal((await prisma.vocabularyAttempt.findUniqueOrThrow({ where: { id: beforeInvalidation.id } })).verdict, 'correct')
    const summary: any = await service.parentSummary(learner.id)
    assert.equal(summary.today.answerDistribution.correct, undefined)
    assert.equal(summary.today.effectiveAnswerCount, 0)
    const next = await service.nextForLearner(learner.id, testScope)
    assert.notEqual((next as any).taskId, nextRound.taskId)
  } finally {
    await prisma.$disconnect()
  }
})
