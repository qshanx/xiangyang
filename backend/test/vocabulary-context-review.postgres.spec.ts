import { test, after } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'
import { scheduleRecall } from '../src/vocabulary/vocabulary-review'
const url = process.env.VOCABULARY_ADAPTATION_DATABASE_URL
if (url && (new URL(url).hostname !== '127.0.0.1' || !new URL(url).pathname.startsWith('/vocabulary_'))) throw new Error('Dedicated local vocabulary test database only')
const db = url ? new PrismaClient({ datasources: { db: { url } } }) : null
after(async () => db?.$disconnect())
const question = { id: 'one', sense: '接受', sentence: 'Will you accept the invitation?', question: '对方问你是否愿意做什么？', options: ['接受邀请', '发出邀请'], correctIndex: 0, explanation: 'accept the invitation 表示接受邀请。', source: '本地验收，非生产词库', hint: '注意 invitation。', diagnostic: { question: 'accept 在此表示什么？', options: ['接受', '拒绝'], correctIndex: 0 } }
async function fixture(direction: string, contexts = true, withStudyContent = false) {
  const id = randomUUID(), scope = { grade: '验收年级', edition: id, volume: '上册', unitCode: 'U1' }
  const user = await db!.user.create({ data: { username: id, password: 'test-only', name: '验收同学' } })
  const word = await db!.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`word:${id}`).digest('hex'), ...scope, word: 'accept' } })
  const entry = await db!.vocabularyEntry.create({ data: { ...scope, wordId: word.id, isCurrent: true, unitTitle: '第一课时', sortOrder: 1, word: 'accept', partOfSpeech: 'verb', meaning: '接受', phonetic: '/əkˈsept/', example: 'Will you accept it?', contextHintZh: '你愿意接受吗？', sourceNote: 'fixture only', status: 'published', wordAudioRef: '/fixture.wav', contentHash: createHash('sha256').update(id).digest('hex'), contexts: contexts ? [question] : [], ...(withStudyContent ? { studyContent: { schemaVersion: 1, mnemonic: 'accept 与接受对应', example: 'Will you accept it?', translation: '接受', options: ['拒绝', '接受', '放弃', '寻找'], correctIndex: 1, source: '本地验收' } } : {}) } })
  const yesterday = new Date(Date.now() - 2 * 86400000), later = new Date(Date.now() + 7 * 86400000)
  await db!.vocabularyLearningState.create({ data: { learnerId: user.id, entryId: entry.id, firstDirectionDone: true, reverseDirectionDone: true, createdAt: yesterday, lastAnsweredAt: yesterday } })
  for (const d of ['english_to_chinese', 'chinese_to_english', ...(contexts ? ['context'] : [])]) await db!.vocabularyDirectionState.create({ data: { learnerId: user.id, entryId: entry.id, direction: d, state: 'learning', correctStreak: 1, intervalDays: 3, dueAt: d === direction ? yesterday : later } })
  const service = new VocabularyLearningService(db, { complete: async () => { throw new Error('No external model in tests') } } as any)
  return { user, entry, scope, service, yesterday, later }
}
test('调度：错误次日、独立正确 3/7/14，待确认保留已有证据', () => {
  const now = new Date(), wrong = scheduleRecall(null, 'explained', now)
  assert.equal(wrong.dueAt.getTime() - now.getTime(), 86400000)
  const first = scheduleRecall(wrong as any, 'independent', wrong.dueAt)
  const second = scheduleRecall(first as any, 'independent', first.dueAt)
  const third = scheduleRecall(second as any, 'independent', second.dueAt)
  assert.deepEqual([first.intervalDays, second.intervalDays, third.intervalDays], [3, 7, 14])
  assert.equal(scheduleRecall(third as any, 'uncertain', third.dueAt).correctStreak, 3)
})
test('主线真实库：英译中后隔日中译英，再隔日出现语境辨义', { skip: !url }, async () => {
  const f = await fixture('none', true, true)
  await db!.vocabularyLearningState.updateMany({ where: { learnerId: f.user.id }, data: { firstDirectionDone: false, reverseDirectionDone: false, lastAnsweredAt: null } })
  await db!.vocabularyDirectionState.deleteMany({ where: { learnerId: f.user.id } })
  const first: any = await f.service.startRound(f.user.id, f.scope)
  assert.equal(first.direction, 'english_to_chinese')
  assert.equal(first.options.length, 4)
  const answerIndex = first.options.indexOf('接受')
  assert.equal((await f.service.answer(f.user.id, first.taskId, first.direction, String(answerIndex))).verdict, 'correct')
  await f.service.advanceRoundTask(f.user.id, first.taskId)
  await db!.vocabularyLearningState.updateMany({ where: { learnerId: f.user.id }, data: { lastAnsweredAt: f.yesterday } })
  const reverse: any = await f.service.startRound(f.user.id, f.scope)
  assert.equal(reverse.direction, 'chinese_to_english')
  assert.equal(reverse.options, undefined)
  assert.equal((await f.service.answer(f.user.id, reverse.taskId, reverse.direction, 'accept')).verdict, 'correct')
  await f.service.advanceRoundTask(f.user.id, reverse.taskId)
  await db!.vocabularyLearningState.updateMany({ where: { learnerId: f.user.id }, data: { lastAnsweredAt: f.yesterday } })
  const context: any = await f.service.startRound(f.user.id, f.scope)
  assert.equal(context.direction, 'context')
  assert.match(context.sentence, /accept/)
  assert.equal(context.options[0], '接受邀请')
})
test('主线真实库：全部课时已首学仍能复习；拼写错及订正不影响其他方向', { skip: !url }, async () => {
  const f = await fixture('chinese_to_english'), before = await db!.vocabularyDirectionState.findMany({ where: { learnerId: f.user.id, direction: { not: 'chinese_to_english' } } })
  const [a, b]: any[] = await Promise.all([f.service.startRound(f.user.id, f.scope), f.service.startRound(f.user.id, f.scope)])
  assert.equal(a.roundId, b.roundId); assert.equal(a.direction, 'chinese_to_english'); assert.equal(a.word, undefined); assert.equal(a.audioRef, undefined); assert.equal(a.ipa, undefined)
  await f.service.saveTaskInput(f.user.id, a.taskId, { draft: 'acept' })
  assert.equal((await f.service.nextForLearner(f.user.id, f.scope) as any).draft, 'acept')
  const request = randomUUID()
  const [r1, r2]: any[] = await Promise.all([f.service.answer(f.user.id, a.taskId, a.direction, 'acept', false, request), f.service.answer(f.user.id, a.taskId, a.direction, 'acept', false, request)])
  assert.equal(r1.verdict, 'incorrect'); assert.deepEqual(r1, r2)
  const retry: any = await f.service.answer(f.user.id, a.taskId, a.direction, 'accept', true, randomUUID())
  assert.equal(retry.verdict, 'incorrect'); assert.equal(retry.retry.verdict, 'correct'); assert.equal(retry.nextDueAt, r1.nextDueAt)
  assert.equal((await f.service.nextForLearner(f.user.id, f.scope) as any).result.verdict, 'incorrect')
  assert.deepEqual(await db!.vocabularyDirectionState.findMany({ where: { learnerId: f.user.id, direction: { not: 'chinese_to_english' } } }), before)
  assert.equal(await db!.vocabularyAttempt.count({ where: { learnerId: f.user.id, isRetry: false } }), 1)
  await assert.rejects(() => f.service.answer(f.user.id, a.taskId, a.direction, 'different', false, request))
  await assert.rejects(() => f.service.saveTaskInput(f.user.id + 999999, a.taskId, { draft: 'x' }))
  const done: any = await f.service.advanceRoundTask(f.user.id, a.taskId); assert.equal(done.status, 'round_complete'); assert.equal(done.reviewPlan[0].nextDueAt, r1.nextDueAt)
  await db!.vocabularyLearningState.updateMany({ where: { learnerId: f.user.id }, data: { lastAnsweredAt: f.yesterday } })
  await db!.vocabularyDirectionState.updateMany({ where: { learnerId: f.user.id, direction: 'chinese_to_english' }, data: { dueAt: f.yesterday } })
  const next: any = await f.service.startRound(f.user.id, f.scope); assert.equal(next.progress.totalTaskCount, 1)
  await assert.rejects(() => f.service.answer(f.user.id, next.taskId, next.direction, 'acept', false, request))
  const independent: any = await f.service.answer(f.user.id, next.taskId, next.direction, 'accept', false, randomUUID())
  // Prior answer is still today in this fixture, so does not falsely count as independent recall.
  assert.equal(independent.outcome, 'assisted')
  await f.service.advanceRoundTask(f.user.id, next.taskId)
  for (const days of [3, 7, 14]) {
    await db!.vocabularyAttempt.updateMany({ where: { learnerId: f.user.id }, data: { createdAt: f.yesterday } })
    await db!.vocabularyLearningState.updateMany({ where: { learnerId: f.user.id }, data: { lastAnsweredAt: f.yesterday } })
    await db!.vocabularyDirectionState.updateMany({ where: { learnerId: f.user.id, direction: 'chinese_to_english' }, data: { dueAt: f.yesterday } })
    const delayed: any = await f.service.startRound(f.user.id, f.scope)
    const result: any = await f.service.answer(f.user.id, delayed.taskId, delayed.direction, 'accept', false, randomUUID())
    assert.equal(result.outcome, 'independent')
    assert.equal((await db!.vocabularyDirectionState.findFirstOrThrow({ where: { learnerId: f.user.id, direction: delayed.direction } })).intervalDays, days)
    await f.service.advanceRoundTask(f.user.id, delayed.taskId)
  }
})
test('主线真实库：语境错误一次辨义，首次结果保护和提示刷新持久化', { skip: !url }, async () => {
  const f = await fixture('context'), card: any = await f.service.startRound(f.user.id, f.scope)
  assert.equal(card.direction, 'context'); assert.equal(card.correctIndex, undefined)
  const wrong: any = await f.service.answer(f.user.id, card.taskId, 'context', '1', false, randomUUID())
  assert.ok(wrong.diagnostic); assert.equal(wrong.correctAnswer, undefined)
  await assert.rejects(() => f.service.advanceRoundTask(f.user.id, card.taskId))
  const diagnosis: any = await f.service.saveTaskInput(f.user.id, card.taskId, { diagnostic: '0' })
  assert.match(diagnosis.result.diagnosis, /不能归因/)
  await assert.rejects(() => f.service.saveTaskInput(f.user.id, card.taskId, { diagnostic: '0' }))
  assert.equal((await f.service.advanceRoundTask(f.user.id, card.taskId) as any).status, 'round_complete')
  const hinted = await fixture('context'), h: any = await hinted.service.startRound(hinted.user.id, hinted.scope)
  await hinted.service.saveTaskInput(hinted.user.id, h.taskId, { hint: true })
  assert.equal((await hinted.service.nextForLearner(hinted.user.id, hinted.scope) as any).hintUsed, true)
  const correct: any = await hinted.service.answer(hinted.user.id, h.taskId, 'context', '0', false, randomUUID(), false)
  assert.equal(correct.outcome, 'assisted')
})
test('主线真实库：没有语境题不伪造题目，未到期方向不提前排队', { skip: !url }, async () => {
  const f = await fixture('none', false), plan: any = await f.service.planForLearner(f.user.id, f.scope)
  assert.equal(plan.status, 'complete')
})
