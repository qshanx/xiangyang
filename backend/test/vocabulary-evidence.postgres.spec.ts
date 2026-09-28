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
  await db.vocabularyContentInvalidation.create({ data: { entryId: entry.id, direction: 'english_to_chinese', reason: '验收失效排除', actorId: owner.id, idempotencyKey: suffix } })
  assert.equal((await progress.book(owner.id, scope)).units[0].score, null)
  assert.equal((await progress.history(owner.id, identity.id)).items[0].excluded, true)
 } finally { await db.$disconnect() }
})

;(url ? test : test.skip)('斩词仅跳过当前题，不生成作答或掌握证据，下轮仍可学习', async () => {
 const db = new PrismaClient({ datasources: { db: { url } } })
 const suffix = randomUUID(), scope = { grade: '七年级', edition: suffix, volume: '上册', unitCode: '1' }
 try {
  const owner = await db.user.create({ data: { username: suffix, password: 'test', name: 'student' } })
  const identity = await db.vocabularyWord.create({ data: { ...scope, word: 'apple', identityKey: suffix } })
  await db.vocabularyEntry.create({ data: { ...scope, wordId: identity.id, word: 'apple', meaning: '苹果', partOfSpeech: 'n.', example: 'An apple.', sourceNote: 'test', unitTitle: '第一单元', sortOrder: 1, status: 'published', isCurrent: true, contentHash: suffix, phonetic: '/æpl/', wordAudioRef: '/test.mp3', studyContent: { schemaVersion: 1, mnemonic: '注意两个 p。', example: 'An apple.', translation: '苹果', options: ['苹果', '书', '猫', '狗'], correctIndex: 0, source: '审核测试' } } })
  const secondIdentity = await db.vocabularyWord.create({ data: { ...scope, word: 'book', identityKey: `${suffix}-book` } })
  await db.vocabularyEntry.create({ data: { ...scope, wordId: secondIdentity.id, word: 'book', meaning: '书', partOfSpeech: 'n.', example: 'A book.', sourceNote: 'test', unitTitle: '第一单元', sortOrder: 2, status: 'published', isCurrent: true, contentHash: `${suffix}-book`, phonetic: '/bʊk/', wordAudioRef: '/book.mp3', studyContent: { schemaVersion: 1, mnemonic: '注意 oo。', example: 'A book.', translation: '书', options: ['书', '苹果', '猫', '狗'], correctIndex: 0, source: '审核测试' } } })
  const learning = new VocabularyLearningService(db, { complete: async () => { throw Error('No AI') } } as any)
  const first: any = await learning.startRound(owner.id, scope, undefined, true)
  const second: any = await learning.skipRoundTask(owner.id, first.taskId)
  assert.equal(second.status, 'ready')
  assert.notEqual(second.entryId, first.entryId)
  assert.equal(second.progress.newWordCompletedCount, 0)
  const repeated: any = await learning.skipRoundTask(owner.id, first.taskId)
  assert.equal(repeated.taskId, second.taskId)
  const end: any = await learning.skipRoundTask(owner.id, second.taskId)
  assert.equal(end.status, 'round_complete')
  const skipped = await db.vocabularyLearningRoundTask.findUniqueOrThrow({ where: { id: first.taskId } })
  assert.equal(skipped.status, 'skipped')
  assert.equal(skipped.verdict, null)
  assert.equal(await db.vocabularyAttempt.count({ where: { learnerId: owner.id } }), 0)
  assert.equal(await db.vocabularyDirectionState.count({ where: { learnerId: owner.id } }), 0)
  const again: any = await learning.startRound(owner.id, scope, undefined, true)
  assert.equal(again.status, 'ready')
  assert.equal(again.entryId, first.entryId)
 } finally { await db.$disconnect() }
})

;(url ? test : test.skip)('拼写证据指出漏字位置；针对性轮次只选择本人已有薄弱方向', async () => {
 const db = new PrismaClient({ datasources: { db: { url } } })
 const suffix = randomUUID(), scope = { grade: '七年级', edition: suffix, volume: '上册', unitCode: '1' }
 try {
  const owner = await db.user.create({ data: { username: suffix, password: 'test', name: 'student' } })
  const identity = await db.vocabularyWord.create({ data: { ...scope, word: 'apple', identityKey: suffix } })
  const entry = await db.vocabularyEntry.create({ data: { ...scope, wordId: identity.id, word: 'apple', meaning: '苹果', partOfSpeech: 'n.', example: 'I eat an apple.', sourceNote: 'test', unitTitle: '第一单元', sortOrder: 1, status: 'published', isCurrent: true, contentHash: suffix, phonetic: '/æpl/', wordAudioRef: '/test.mp3' } })
  const past = new Date(Date.now() - 5 * 86400000)
  await db.vocabularyLearningState.create({ data: { learnerId: owner.id, entryId: entry.id, firstDirectionDone: true, createdAt: past, lastAnsweredAt: past } })
  await db.vocabularyDirectionState.create({ data: { learnerId: owner.id, entryId: entry.id, direction: 'chinese_to_english', dueAt: past } })
  const learning = new VocabularyLearningService(db, { complete: async () => { throw Error('No AI') } } as any)
  const card: any = await learning.startRound(owner.id, scope)
  assert.equal(card.direction, 'chinese_to_english')
  await learning.answer(owner.id, card.taskId, card.direction, 'aple', false, suffix)
  const progress = new VocabularyProgressService(db)
  const history = await progress.history(owner.id, identity.id)
  assert.deepEqual(history.items[0].evidence.spellingDifference, { ruleVersion: 'spelling-span-v1', position: 3, expected: 'p', actual: '' })
  assert.equal((await progress.book(owner.id, scope)).units[0].directions[2].available, 0)
  await learning.advanceRoundTask(owner.id, card.taskId)
  const targeted: any = await learning.startTargetedRound(owner.id, scope, '1', 'chinese_to_english')
  assert.equal(targeted.direction, 'chinese_to_english')
  assert.equal(targeted.entryId, entry.id)
  await assert.rejects(progress.history(owner.id, identity.id), /作答后/)
 } finally { await db.$disconnect() }
})
