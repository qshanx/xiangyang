import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

const databaseUrl = process.env.VOCABULARY_LEARNING_TEST_DATABASE_URL || process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
const databaseTest = databaseUrl ? test : test.skip
const scope = { grade: '七年级', edition: '词汇真实库验收', volume: '上册', unitCode: 'UNIT-1' }

databaseTest('真实 PostgreSQL：语义判别不可用时首次词汇作答仍持久化为待确认，不返回 500', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), testScope = { ...scope, edition: `词汇真实库验收-${suffix.slice(0, 12)}` }
  const unavailableChat = { complete: async () => { throw new Error('semantic judge unavailable') } }
  try {
    const learner = await prisma.user.create({ data: { username: `vocabulary-${suffix}`, password: 'test-only', name: '词汇验收学生' } })
    const entries = await Promise.all(Array.from({ length: 12 }, async (_, index) => {
      const word = index === 0 ? 'ride' : `word${index}`
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`vocabulary-word-${suffix}-${index}`).digest('hex'), ...testScope, word } })
      return prisma.vocabularyEntry.create({ data: {
        ...testScope,
        wordId: identity.id,
        isCurrent: true,
        unitTitle: '第一课时',
        sortOrder: index + 1,
        status: 'published',
        publishedAt: new Date(),
        word,
        partOfSpeech: 'verb',
        meaning: index === 0 ? '骑车' : `词义${index}`,
        phonetic: '/raɪd/',
        example: 'I ride my bike to school.',
        acceptedEnglish: [],
        acceptedChinese: [],
        wordAudioRef: `/uploads/test/${index}.mp3`,
        accent: 'en-GB',
        sourceNote: 'test-only',
        contentHash: createHash('sha256').update(`vocabulary-postgres-${suffix}-${index}`).digest('hex'),
      } })
    }))
    const entry = entries[0]
    const service = new VocabularyLearningService(prisma as any, unavailableChat as any)

    const overview = await service.overviewForLearner(learner.id)
    assert.deepEqual(overview.scopes.find(item => item.edition === testScope.edition), {
      grade: testScope.grade, edition: testScope.edition, volume: testScope.volume,
      dueCount: 0, unfinishedCount: 12, pausedCount: 0,
    })
    assert.equal(await prisma.vocabularyLearningState.count({ where: { learnerId: learner.id } }), 0)
    assert.equal(await prisma.vocabularyLearningRound.count({ where: { learnerId: learner.id } }), 0)

    const card: any = await service.startRound(learner.id, testScope, 5)
    const result: any = await service.answer(learner.id, card.taskId, card.direction, '骑行', false, `request:${suffix}`)

    assert.equal(card.direction, 'english_to_chinese')
    assert.equal(card.progress.totalTaskCount, 5)
    assert.equal(result.verdict, 'uncertain')
    assert.equal((await prisma.vocabularyAttempt.findMany({ where: { learnerId: learner.id, entryId: entry.id } })).length, 1)
    assert.equal((await prisma.vocabularyLearningState.count({ where: { learnerId: learner.id } })), 5)
    const directionState = await prisma.vocabularyDirectionState.findUniqueOrThrow({
      where: { learnerId_entryId_direction: { learnerId: learner.id, entryId: entry.id, direction: 'english_to_chinese' } },
    })
    assert.deepEqual(
      { state: directionState.state, correctStreak: directionState.correctStreak, intervalDays: directionState.intervalDays },
      { state: 'new', correctStreak: 0, intervalDays: 0 },
    )

    let current: any = card
    for (let index = 0; index < 5; index += 1) {
      if (index > 0) await service.revealRoundTask(learner.id, current.taskId)
      current = await service.advanceRoundTask(learner.id, current.taskId)
      assert.equal(current.status, 'ready', `第 ${index + 1} 词后应继续下一词`)
    }
    assert.equal(current.entryId, entries[5].id)
    assert.equal(current.progress.currentTaskNumber, 6)
    assert.equal(await prisma.vocabularyLearningRoundTask.count({ where: { roundId: card.roundId } }), 10)
  } finally {
    await prisma.$disconnect()
  }
})
