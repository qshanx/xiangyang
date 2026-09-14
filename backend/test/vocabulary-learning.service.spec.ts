import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

test('词汇学习从第一课时顺序解锁，且到期复习跨课时优先', async () => {
  const entryQueries: any[] = []
  const unitOne = {
    id: 'word:unit-1', grade: '七年级', edition: '人教版', volume: '上册',
    unitCode: 'UNIT-1', unitTitle: 'Unit 1', sortOrder: 1,
    word: 'hello', meaning: '你好', phonetic: '/həˈləʊ/', wordAudioRef: '/uploads/hello.mp3', state: 'new',
  }
  const unitTwo = {
    id: 'word:unit-2', grade: '七年级', edition: '人教版', volume: '上册',
    unitCode: 'UNIT-2', unitTitle: 'Unit 2', sortOrder: 11,
    word: 'apple', meaning: '苹果', phonetic: '/ˈæpəl/', wordAudioRef: '/uploads/apple.mp3', state: 'new',
  }
  const unitTwoNext = {
    id: 'word:unit-2-next', grade: '七年级', edition: '人教版', volume: '上册',
    unitCode: 'UNIT-2', unitTitle: 'Unit 2', sortOrder: 12,
    word: 'bread', meaning: '面包', phonetic: '/bred/', wordAudioRef: '/uploads/bread.mp3', state: 'new',
  }
  const catalog = [unitOne, unitTwo, unitTwoNext]
  const completeUnitOne = { id: 'state:unit-1', entryId: 'word:unit-1', firstDirectionDone: true, reverseDirectionDone: true, state: 'review' }
  const prisma = {
    vocabularyEntry: {
      findMany: async (query: any) => {
        entryQueries.push(query)
        return query.select ? catalog.map(({ id, grade, edition, volume, unitCode, unitTitle, sortOrder }) => ({ id, grade, edition, volume, unitCode, unitTitle, sortOrder })) : catalog
      },
    },
    vocabularyLearningState: {
      findFirst: async (query: any) => query.where.learnerId === 9 ? { ...completeUnitOne, dueAt: new Date(0), entry: unitOne } : null,
      findMany: async (query: any) => query.where.learnerId === 7 ? [completeUnitOne] : [],
      create: async () => ({ id: 'state:unit-2', firstDirectionDone: false, reverseDirectionDone: false, state: 'new' }),
    },
  }
  const service = new VocabularyLearningService(prisma, {} as any)

  assert.deepEqual(await service.listPublishedScopes(8), [{
    grade: '七年级', edition: '人教版', volume: '上册',
    lessons: [
      { code: 'UNIT-1', title: 'Unit 1', order: 1, completed: false, locked: false },
      { code: 'UNIT-2', title: 'Unit 2', order: 11, completed: false, locked: true },
    ],
  }])

  const card = await service.nextForLearner(7, { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2' })
  assert.equal(card.status, 'ready')
  assert.equal(card.prompt, 'apple')
  assert.equal(card.direction, 'english_to_chinese')
  assert.equal('reveal' in card, false)
  assert.equal(entryQueries.at(-1).where.unitCode, undefined)

  const skipped = await service.nextForLearner(7, { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2' }, 'word:unit-2')
  assert.equal(skipped.status, 'ready')
  assert.equal(skipped.prompt, 'bread')

  const review = await service.nextForLearner(9, { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2' })
  assert.equal(review.status, 'ready')
  assert.equal(review.mode, 'review')
  assert.equal(review.lesson.code, 'UNIT-1')
})
