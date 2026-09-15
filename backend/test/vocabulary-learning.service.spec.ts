import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

const scope = { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-1' }
const word = (id: string, text: string, sortOrder: number) => ({ id, ...scope, unitTitle: 'Unit 1', sortOrder, word: text, meaning: text === 'right now' ? '现在；立刻' : '书法', phonetic: '/test/', wordAudioRef: `/uploads/${id}.mp3`, acceptedEnglish: [], acceptedChinese: [], state: 'new' })
const directionStateFields = new Set(['learnerId', 'entryId', 'direction', 'state', 'correctStreak', 'intervalDays', 'dueAt', 'pausedAt', 'lastAnsweredAt', 'createdAt', 'updatedAt', 'id'])

function assertDirectionStateShape(data: Record<string, unknown>) {
  const invalid = Object.keys(data).find(key => !directionStateFields.has(key))
  if (invalid) throw new Error(`Unknown argument \`${invalid}\` for VocabularyDirectionState`)
}

function roundPrisma(initialEntries = [word('word:now', 'right now', 1), word('word:calligraphy', 'calligraphy', 2)]) {
  const entries = initialEntries
  const states: any[] = []
  const attempts: any[] = []
  const directionStates: any[] = []
  const round: any = { id: 'round:one', learnerId: 7, ...scope, status: 'active', createdAt: new Date(), tasks: [] }
  let created = false
  const activeRound = () => created && round.status === 'active' ? round : null
  const taskById = (id: string) => round.tasks.find((task: any) => task.id === id)
  const prisma: any = {
    __entries: entries,
    __states: states,
    __attempts: attempts,
    studentProfile: { findUnique: async () => ({ grade: { name: '七年级' } }) },
    vocabularyEntry: { findMany: async (query: any) => query.select ? entries.map(({ id, grade, edition, volume, unitCode, unitTitle, sortOrder }) => ({ id, grade, edition, volume, unitCode, unitTitle, sortOrder })) : entries },
    vocabularyLearningState: {
      findMany: async () => states,
      upsert: async ({ where, create }: any) => states.find(state => state.entryId === where.learnerId_entryId.entryId) || (() => { const state = { id: `state:${create.entryId}`, entryId: create.entryId, firstDirectionDone: false, reverseDirectionDone: false, state: 'new', correctStreak: 0, intervalDays: 0, dueAt: new Date(), createdAt: new Date() }; states.push(state); return state })(),
      update: async ({ where, data }: any) => { const state = states.find(item => item.id === where.id); Object.assign(state, data); return state },
    },
    vocabularyDirectionState: {
      findMany: async () => directionStates,
      findUnique: async ({ where }: any) => directionStates.find(item => item.entryId === where.learnerId_entryId_direction.entryId && item.direction === where.learnerId_entryId_direction.direction) || null,
      upsert: async ({ where, create, update }: any) => { assertDirectionStateShape(create); assertDirectionStateShape(update); const found = directionStates.find(item => item.entryId === where.learnerId_entryId_direction.entryId && item.direction === where.learnerId_entryId_direction.direction); if (found) { Object.assign(found, update); return found } const createdState = { id: directionStates.length + 1, ...create }; directionStates.push(createdState); return createdState },
    },
    vocabularyAttempt: {
      findUnique: async ({ where }: any) => { const found = attempts.find(item => item.requestId === where.learnerId_requestId.requestId); return found ? { ...found, entry: entries.find(entry => entry.id === found.entryId) } : null },
      create: async ({ data }: any) => { const createdAttempt = { id: attempts.length + 1, ...data }; attempts.push(createdAttempt); return createdAttempt },
    },
    vocabularyLearningRound: {
      findFirst: async () => activeRound(),
      create: async ({ data }: any) => { created = true; round.tasks = data.tasks.create.map((task: any, index: number) => ({ id: `task:${index + 1}`, ...task, status: 'pending', entry: entries.find(entry => entry.id === task.entryId) })); return round },
      update: async ({ data }: any) => { Object.assign(round, data); return round },
    },
    vocabularyLearningRoundTask: {
      findFirst: async ({ where }: any) => { const task = taskById(where.id); return task && task.status !== 'advanced' ? { ...task, round } : null },
      update: async ({ where, data }: any) => { const task = taskById(where.id); Object.assign(task, data); return task },
    },
    $transaction: async (run: any) => run(prisma),
  }
  prisma.__round = round
  return prisma
}

test('今天的新词按学生选择的额度领取，同一词不在当天立刻反向出题', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)

  const plan: any = await service.planForLearner(7, scope, 5)
  assert.equal(plan.status, 'ready')
  assert.equal(plan.newWordCount, 5)
  assert.equal(plan.totalTaskCount, 5)

  await service.startRound(7, scope, 5)
  assert.equal(prisma.__round.tasks.length, 5)
  assert.ok(prisma.__round.tasks.every((task: any) => task.direction === 'english_to_chinese'))

  prisma.__round.status = 'completed'
  const afterToday: any = await service.planForLearner(7, scope, 5)
  assert.equal(afterToday.status, 'daily_complete')
})

test('同一个词当天最多安排一个复习方向，复习后仍可领取新词', async () => {
  const prisma: any = roundPrisma()
  const oldState = { id: 'state:now', entryId: 'word:now', firstDirectionDone: true, reverseDirectionDone: false, lastAnsweredAt: new Date(Date.now() - 24 * 3600_000), createdAt: new Date(Date.now() - 24 * 3600_000) }
  prisma.__states.push(oldState)
  prisma.vocabularyDirectionState.findMany = async () => [{ entryId: 'word:now', direction: 'english_to_chinese', entry: prisma.__entries[0], dueAt: new Date(0) }]
  const service = new VocabularyLearningService(prisma, {} as any)

  const plan: any = await service.planForLearner(7, scope, 5)
  assert.equal(plan.dueReviewCount, 1)
  assert.equal(plan.newWordCount, 1)
  const first: any = await service.startRound(7, scope, 5)
  assert.equal(prisma.__round.tasks.filter((task: any) => task.entryId === 'word:now').length, 1)
  assert.equal(first.direction, 'english_to_chinese')
})

test('历史超长轮次沿用开始时选择的每日额度', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, 5)
  prisma.__round.tasks.push({ ...prisma.__round.tasks[0], id: 'legacy:duplicate' })
  await service.startRound(7, scope, 5)
  for (const task of prisma.__round.tasks.slice(0, 5)) Object.assign(task, { status: 'advanced', completedAt: new Date() })

  const next: any = await service.nextForLearner(7, scope, prisma.__round.id)
  assert.equal(next.status, 'daily_complete')
  assert.equal(next.round.totalTaskCount, 5)
})

test('词汇学习从第一课时顺序解锁，并只固定当天的新词任务', async () => {
  const prisma = roundPrisma(); const service = new VocabularyLearningService(prisma, {} as any)
  const plan: any = await service.planForLearner(7, scope)
  assert.equal(plan.status, 'ready')
  assert.equal(plan.newWordCount, 2)
  assert.equal(plan.totalTaskCount, 2)

  const first: any = await service.startRound(7, scope)
  assert.equal(first.status, 'ready')
  assert.equal(first.prompt, 'right now')
  assert.equal(first.direction, 'english_to_chinese')
  assert.equal(first.progress.totalTaskCount, 2)
})

test('查看答案或答错后推进固定队列，不会返回同一词卡住学生', async () => {
  const prisma = roundPrisma(); const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, scope)
  await prisma.vocabularyLearningRoundTask.update({ where: { id: first.taskId }, data: { status: 'answered', verdict: 'revealed' } })
  const second: any = await service.advanceRoundTask(7, first.taskId)
  assert.equal(second.status, 'ready')
  assert.equal(second.entryId, 'word:calligraphy')
  assert.equal(second.direction, 'english_to_chinese')
  assert.equal(second.progress.completedTaskCount, 1)
})

test('重复提交同一个请求只记录一次，且看答案后仍能结束当天任务', async () => {
  const prisma: any = roundPrisma(); const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, scope)
  const judged: any = await service.answer(7, first.taskId, first.direction, '现在', false, 'request:one')
  assert.equal(judged.verdict, 'correct')
  const replay: any = await service.answer(7, first.taskId, first.direction, '现在', false, 'request:one')
  assert.equal(replay.verdict, 'correct')
  assert.equal(prisma.__attempts.length, 1)

  const next: any = await service.advanceRoundTask(7, first.taskId)
  const revealed: any = await service.revealRoundTask(7, next.taskId)
  assert.equal(revealed.verdict, 'revealed')
  const afterReveal: any = await service.advanceRoundTask(7, next.taskId)
  assert.equal(afterReveal.status, 'round_complete')
})

test('AI 语义判别不可用时，首次中文作答返回暂时无法判定而不触发 500', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, scope)

  const result: any = await service.answer(7, first.taskId, first.direction, '此刻', false, 'request:unavailable')

  assert.equal(result.verdict, 'uncertain')
  assert.equal(prisma.__attempts.length, 1)
})

test('到期复习在当前课时新词前进入同一轮任务', async () => {
  const prisma: any = roundPrisma()
  const dueEntry = word('word:old', 'old', 0); dueEntry.unitCode = 'UNIT-0'; dueEntry.unitTitle = 'Unit 0'
  prisma.__entries.unshift(dueEntry)
  prisma.__states.push({ id: 'state:old', entryId: dueEntry.id, firstDirectionDone: true, reverseDirectionDone: true, state: 'learning', correctStreak: 1, intervalDays: 1, dueAt: new Date(0) })
  const originalEntries = await prisma.vocabularyEntry.findMany({})
  prisma.vocabularyEntry.findMany = async (query: any) => query.select ? originalEntries.map(({ id, grade, edition, volume, unitCode, unitTitle, sortOrder }: any) => ({ id, grade, edition, volume, unitCode, unitTitle, sortOrder })) : [dueEntry, ...originalEntries]
  prisma.vocabularyDirectionState.findMany = async () => [{ learnerId: 7, entryId: dueEntry.id, direction: 'chinese_to_english', entry: dueEntry, dueAt: new Date(0) }]
  const service = new VocabularyLearningService(prisma, {} as any)
  const plan: any = await service.planForLearner(7, scope)
  assert.equal(plan.status, 'ready')
  assert.equal(plan.dueReviewCount, 1)
  const first: any = await service.startRound(7, scope)
  assert.equal(first.entryId, dueEntry.id)
  assert.equal(first.direction, 'chinese_to_english')
})

test('学生可见范围不返回本机验收样例', async () => {
  let query: any
  const prisma: any = { vocabularyEntry: { findMany: async (input: any) => { query = input; return [] } } }
  const service = new VocabularyLearningService(prisma, {} as any)
  assert.deepEqual(await service.listPublishedScopes(), [])
  assert.deepEqual(query.where.NOT, { grade: '七年级', edition: '人教版（本机样例）', volume: '上册', unitCode: 'LOCAL-DEMO' })
})
