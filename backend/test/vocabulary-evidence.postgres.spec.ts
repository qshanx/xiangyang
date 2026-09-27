import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'
import { VocabularyProgressService } from '../src/vocabulary/vocabulary-progress.service'
const url = process.env.VOCABULARY_LEARNING_TEST_DATABASE_URL || process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL || process.env.ISSUE107_DATABASE_URL
;(url ? test : test.skip)('真实数据库：admin 演示 owner 隔离，真实统计与演示统计完全分开', async () => {
 const db = new PrismaClient({ datasources: { db: { url } } })
 const suffix = randomUUID(), scope = { grade: '七年级', edition: suffix, volume: '上册' }
 try {
  const owner = await db.user.create({ data: { username: suffix, password: 'test', name: 'owner' } })
  const other = await db.user.create({ data: { username: suffix + 'x', password: 'test', name: 'other' } })
  const identity = await db.vocabularyWord.create({ data: { ...scope, word: 'apple', unitCode: '1', identityKey: suffix } })
  const entry = await db.vocabularyEntry.create({ data: { ...scope, wordId: identity.id, word: 'apple', meaning: '苹果', partOfSpeech: 'n.', example: 'An apple.', sourceNote: 'test', unitCode: '1', unitTitle: '第一单元', sortOrder: 1, status: 'published', isCurrent: true, contentHash: suffix } })
  const dataset = await db.vocabularyDemoDataset.create({ data: { ...scope, ownerUserId: owner.id, batchKey: 'test', seed: '1', contentHash: suffix, attempts: { create: { entryId: entry.id, sequence: 1, direction: 'chinese_to_english', answer: 'aple', verdict: 'incorrect', evidence: { schemaVersion: 1, hintLevel: 0, answerExposed: false, correctAnswer: 'apple', submittedAnswer: 'aple' }, createdAt: new Date() } } } })
  const service = new VocabularyProgressService(db)
  assert.equal((await service.book(owner.id, scope)).units[0].score, null)
  assert.equal((await service.book(owner.id, scope, dataset.id)).units[0].score, 0)
  await assert.rejects(service.book(other.id, scope, dataset.id), /演示/)
  const detail = await service.history(owner.id, identity.id, 0, dataset.id)
  assert.equal(detail.items[0].answer, 'aple')
  assert.equal(await db.vocabularyAttempt.count({ where: { learnerId: owner.id } }), 0)
  await db.vocabularyDemoDataset.update({ where: { id: dataset.id }, data: { status: 'disabled' } })
  await assert.rejects(service.book(owner.id, scope, dataset.id), /演示/)
 } finally { await db.$disconnect() }
})

;(url ? test : test.skip)('正式作答：四选一提示从零逐层显示，证据与首次错误不可被订正覆盖', async () => {
 const db = new PrismaClient({ datasources: { db: { url } } })
 const suffix = randomUUID(), scope = { grade: '七年级', edition: suffix, volume: '上册', unitCode: '1' }
 try {
  const owner = await db.user.create({ data: { username: suffix, password: 'test', name: 'student' } })
  const identity = await db.vocabularyWord.create({ data: { ...scope, word: 'apple', identityKey: suffix } })
  const entry = await db.vocabularyEntry.create({ data: { ...scope, wordId: identity.id, word: 'apple', meaning: '苹果', partOfSpeech: 'n.', example: 'I eat an apple.', sourceNote: 'test', unitTitle: '第一单元', sortOrder: 1, status: 'published', isCurrent: true, contentHash: suffix, phonetic: '/æpl/', wordAudioRef: '/test.mp3', studyContent: { schemaVersion: 1, mnemonic: '注意两个 p。', example: 'I eat an apple.', translation: '苹果', options: ['苹果', '书', '猫', '狗'], correctIndex: 0, source: '审核测试' } } })
  const learning = new VocabularyLearningService(db, { complete: async () => { throw Error('Choice must not use AI') } } as any)
  const card: any = await learning.startRound(owner.id, scope)
  assert.deepEqual([...card.options].sort(), ['苹果', '书', '猫', '狗'].sort())
  assert.deepEqual(card.hints, [])
  const hint1: any = await learning.saveTaskInput(owner.id, card.taskId, { hint: true })
  assert.deepEqual(hint1.hints, ['注意两个 p。'])
  const hint2: any = await learning.saveTaskInput(owner.id, card.taskId, { hint: true })
  assert.deepEqual(hint2.hints, ['注意两个 p。', 'I eat an apple.'])
  const hint3: any = await learning.saveTaskInput(owner.id, card.taskId, { hint: true })
  assert.deepEqual(hint3.hints, ['注意两个 p。', 'I eat an apple.', '苹果'])
  await learning.answer(owner.id, card.taskId, card.direction, String(card.options.indexOf('书')), false, suffix)
  await learning.answer(owner.id, card.taskId, card.direction, String(card.options.indexOf('苹果')), true, suffix + 'retry')
  const progress = new VocabularyProgressService(db)
  assert.equal((await progress.book(owner.id, scope)).units[0].score, 0)
  const history = await progress.history(owner.id, identity.id)
  assert.equal(history.items.length, 2)
  assert.equal(history.items[1].evidence.hintLevel, 3)
  assert.equal(history.items[1].evidence.submittedAnswer, '书')
  assert.equal(history.items[1].evidence.correctAnswer, '苹果')
  assert.equal(history.items[0].evidence.retryOf, history.items[1].id)
 } finally { await db.$disconnect() }
})
