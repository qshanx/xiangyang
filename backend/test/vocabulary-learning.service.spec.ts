import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

test('词汇学习按教材返回有序课时，并且只从所选课时取题', async () => {
  const entryQueries: any[] = []
  const entry = {
    id: 'word:unit-2', grade: '七年级', edition: '人教版', volume: '上册',
    unitCode: 'UNIT-2', unitTitle: 'Unit 2', sortOrder: 11,
    word: 'hello', meaning: '你好', phonetic: '/həˈləʊ/', wordAudioRef: '/uploads/hello.mp3', state: 'new',
  }
  const prisma = {
    vocabularyEntry: {
      findMany: async (query: any) => {
        entryQueries.push(query)
        if (query.select) return [
          { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2', unitTitle: 'Unit 2', sortOrder: 11 },
          { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-1', unitTitle: 'Unit 1', sortOrder: 1 },
          { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2', unitTitle: 'Unit 2', sortOrder: 12 },
        ]
        return [entry]
      },
    },
    vocabularyLearningState: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async () => ({ id: 'state:unit-2', firstDirectionDone: false, reverseDirectionDone: false, state: 'new' }),
    },
  }
  const service = new VocabularyLearningService(prisma, {} as any)

  assert.deepEqual(await service.listPublishedScopes(), [{
    grade: '七年级', edition: '人教版', volume: '上册',
    lessons: [{ code: 'UNIT-1', title: 'Unit 1', order: 1 }, { code: 'UNIT-2', title: 'Unit 2', order: 11 }],
  }])

  const card = await service.nextForLearner(7, { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-2' })
  assert.equal(card.status, 'ready')
  assert.equal(card.prompt, 'hello')
  assert.equal(card.direction, 'english_to_chinese')
  assert.equal('reveal' in card, false)
  assert.equal(entryQueries.at(-1).where.unitCode, 'UNIT-2')
})
