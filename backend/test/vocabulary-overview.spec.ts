import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

test('首页词汇按教材汇总本人进度，双向到期按词去重并保留暂停事实', async () => {
  const scope = { grade: '七年级', edition: '人教版', volume: '上册' }
  const queries: any[] = []
  const service = new VocabularyLearningService({
    vocabularyEntry: { findMany: async (query: any) => { queries.push(query); return ['a','b','c'].map(id => ({ id, wordId: `word:${id}`, ...scope, ...(id === 'c' ? { volume: '下册' } : {}) })) } },
    vocabularyLearningState: { findMany: async (query: any) => { queries.push(query); return [
      { entryId: 'a', entry: { wordId: 'word:a' }, firstDirectionDone: true, reverseDirectionDone: true },
      { entryId: 'b', entry: { wordId: 'word:b' }, firstDirectionDone: true, reverseDirectionDone: false },
    ] } },
    vocabularyDirectionState: { findMany: async (query: any) => { queries.push(query); return [
      { entryId: 'a', entry: { wordId: 'word:a' }, dueAt: new Date(0), pausedAt: new Date() },
      { entryId: 'a', entry: { wordId: 'word:a' }, dueAt: new Date(0), pausedAt: null },
      { entryId: 'b', entry: { wordId: 'word:b' }, dueAt: new Date('2099-01-01'), pausedAt: null },
    ] } },
  }, {} as any)
  assert.deepEqual((await service.overviewForLearner(42)).scopes, [
    { ...scope, dueCount: 1, unfinishedCount: 1, pausedCount: 1 },
    { ...scope, volume: '下册', dueCount: 0, unfinishedCount: 1, pausedCount: 0 },
  ])
  assert.equal(queries[0].where.status, 'published')
  assert.deepEqual(queries[0].where.wordAudioRef, { not: null })
  assert.ok(queries[0].where.NOT, '保留正式词库排除本机示例规则')
  for (const query of queries.slice(1)) assert.deepEqual(query.where, { learnerId: 42, entry: { wordId: { in: ['word:a', 'word:b', 'word:c'] } } })
})

test('无可学习词库不创建轮次或领取词条', async () => {
  const empty = { findMany: async () => [] }
  const service = new VocabularyLearningService({ vocabularyEntry: empty, vocabularyLearningState: empty, vocabularyDirectionState: empty }, {} as any)
  assert.deepEqual(await service.overviewForLearner(42), { scopes: [] })
})
