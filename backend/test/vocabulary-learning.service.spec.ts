import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'

const scope = { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-1' }
const word = (id: string, text: string, sortOrder: number) => ({ id, wordId: `stable:${id}`, ...scope, unitTitle: 'Unit 1', sortOrder, word: text, meaning: text === 'right now' ? '现在；立刻' : '书法', phonetic: '/test/', wordAudioRef: `/uploads/${id}.mp3`, acceptedEnglish: [], acceptedChinese: [], state: 'new' })
const directionStateFields = new Set(['learnerId', 'entryId', 'direction', 'state', 'correctStreak', 'intervalDays', 'dueAt', 'pausedAt', 'lastAnsweredAt', 'createdAt', 'updatedAt', 'id', 'lastOutcome', 'lastContextId'])

function assertDirectionStateShape(data: Record<string, unknown>) {
  const invalid = Object.keys(data).find(key => !directionStateFields.has(key))
  if (invalid) throw new Error(`Unknown argument \`${invalid}\` for VocabularyDirectionState`)
}

function roundPrisma(initialEntries = [word('word:now', 'right now', 1), word('word:calligraphy', 'calligraphy', 2)]) {
  const entries = initialEntries
  const states: any[] = []
  const attempts: any[] = []
  const directionStates: any[] = []
  const sessions: any[] = []
  const round: any = { id: 'round:one', learnerId: 7, ...scope, status: 'active', createdAt: new Date(), tasks: [] }
  let created = false
  const activeRound = () => created && round.status === 'active' ? round : null
  const taskById = (id: string) => round.tasks.find((task: any) => task.id === id)
  const prisma: any = {
    __entries: entries,
    __states: states,
    __attempts: attempts,
    __directionStates: directionStates,
    __sessions: sessions,
    studentProfile: { findUnique: async () => ({ grade: { name: '七年级' } }) },
    vocabularyEntry: { findMany: async () => entries },
    vocabularyLearningState: {
      findMany: async () => states.map(state => ({ ...state, entry: entries.find(entry => entry.id === state.entryId) })),
      findFirst: async ({ where }: any) => {
        const state = states.find(item => item.entryId === entries.find(entry => entry.wordId === where.entry.wordId)?.id)
        return state ? { ...state, entry: entries.find(entry => entry.id === state.entryId) } : null
      },
      create: async ({ data }: any) => {
        const state = { id: `state:${data.entryId}`, ...data, firstDirectionDone: false, reverseDirectionDone: false, state: 'new', correctStreak: 0, intervalDays: 0, dueAt: new Date(), createdAt: new Date() }
        states.push(state)
        return { ...state, entry: entries.find(entry => entry.id === state.entryId) }
      },
      upsert: async ({ where, create }: any) => states.find(state => state.entryId === where.learnerId_entryId.entryId) || (() => { const state = { id: `state:${create.entryId}`, entryId: create.entryId, firstDirectionDone: false, reverseDirectionDone: false, state: 'new', correctStreak: 0, intervalDays: 0, dueAt: new Date(), createdAt: new Date() }; states.push(state); return state })(),
      update: async ({ where, data }: any) => { const state = states.find(item => item.id === where.id); Object.assign(state, data); return state },
    },
    vocabularyDirectionState: {
      findMany: async () => directionStates,
      count: async () => directionStates.length,
      findUnique: async ({ where }: any) => directionStates.find(item => item.entryId === where.learnerId_entryId_direction.entryId && item.direction === where.learnerId_entryId_direction.direction) || null,
      upsert: async ({ where, create, update }: any) => { assertDirectionStateShape(create); assertDirectionStateShape(update); const found = directionStates.find(item => item.entryId === where.learnerId_entryId_direction.entryId && item.direction === where.learnerId_entryId_direction.direction); if (found) { Object.assign(found, update); return found } const createdState = { id: directionStates.length + 1, ...create }; directionStates.push(createdState); return createdState },
      updateMany: async () => ({ count: 0 }),
    },
    vocabularyAttempt: {
      findFirst: async ({ where }: any) => attempts.find(item => item.learnerId === where.learnerId && item.entryId === where.entryId && !item.isRetry && item.createdAt >= where.createdAt.gte) || null,
      findUnique: async ({ where }: any) => { const found = attempts.find(item => item.requestId === where.learnerId_requestId.requestId); return found ? { ...found, entry: entries.find(entry => entry.id === found.entryId) } : null },
      create: async ({ data }: any) => { const createdAttempt = { id: attempts.length + 1, createdAt: new Date(), ...data }; attempts.push(createdAttempt); return createdAttempt },
      findMany: async () => attempts,
      groupBy: async () => [],
    },
    vocabularyContentInvalidation: { findFirst: async () => null, findMany: async () => [] },
    vocabularyLearningRound: {
      findFirst: async () => activeRound(),
      create: async ({ data }: any) => {
        created = true
        round.contents = data.contents.create.map((content: any) => ({ ...content, entry: entries.find(entry => entry.id === content.entryId) }))
        round.tasks = data.tasks.create.map((task: any, index: number) => ({ id: `task:${index + 1}`, ...task, status: 'pending', entry: entries.find(entry => entry.id === task.entryId) }))
        return round
      },
      update: async ({ data }: any) => { Object.assign(round, data); return round },
    },
    vocabularyStudySession: {
      findFirst: async () => sessions.find(session => session.status === 'active') || null,
      findMany: async () => sessions,
      create: async ({ data }: any) => { const session = { id: `session:${sessions.length + 1}`, ...data, startedAt: new Date(), lastActivityAt: new Date() }; sessions.push(session); return session },
      updateMany: async ({ where, data }: any) => { const targets = sessions.filter(session => (!where.learnerId || session.learnerId === where.learnerId) && (!where.roundId || session.roundId === where.roundId) && (!where.status || session.status === where.status) && (!where.lastActivityAt?.lte || session.lastActivityAt <= where.lastActivityAt.lte)); for (const session of targets) Object.assign(session, data); return { count: targets.length } },
    },
    vocabularyLearningRoundTask: {
      findFirst: async ({ where }: any) => { const task = taskById(where.id); return task && task.status !== 'advanced' ? { ...task, round } : null },
      findMany: async () => round.tasks.filter((task: any) => task.status === 'advanced'),
      update: async ({ where, data }: any) => { const task = taskById(where.id); Object.assign(task, data); return task },
      deleteMany: async ({ where }: any) => { const ids = new Set(where.id.in); const before = round.tasks.length; round.tasks = round.tasks.filter((task: any) => !ids.has(task.id)); return { count: before - round.tasks.length } },
      createMany: async ({ data }: any) => { for (const task of data) round.tasks.push({ id: `task:${round.tasks.length + 1}`, ...task, status: 'pending', entry: entries.find(entry => entry.id === task.entryId) }); return { count: data.length } },
    },
    $transaction: async (run: any) => run(prisma),
    $queryRawUnsafe: async () => [],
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

test('学生可在进行中的本轮任务中调整今日新词数量，未答词按课时顺序增减', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)

  await service.startRound(7, scope, 10)
  assert.equal(prisma.__round.tasks.length, 10)

  await service.startRound(7, scope, 5)
  assert.equal(prisma.__round.dailyNewWordQuota, 5)
  assert.deepEqual(prisma.__round.tasks.map((task: any) => task.entryId), entries.slice(0, 5).map(entry => entry.id))

  await service.startRound(7, scope, 8)
  assert.equal(prisma.__round.dailyNewWordQuota, 8)
  assert.deepEqual(prisma.__round.tasks.map((task: any) => task.entryId), entries.slice(0, 8).map(entry => entry.id))
})

test('下调今日额度会保留已经作答的新词，其余未答词按顺序留到之后', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, 10)
  prisma.__round.tasks[7].status = 'answered'

  await service.startRound(7, scope, 5)
  assert.deepEqual(prisma.__round.tasks.map((task: any) => task.entryId), [entries[0], entries[1], entries[2], entries[3], entries[7]].map(entry => entry.id))
})

test('点击开始今日任务才创建有效背词会话，并保存学生选择的新词数量', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)

  await service.startRound(7, scope, 5)

  assert.equal(prisma.__sessions.length, 1)
  assert.equal(prisma.__sessions[0].learnerId, 7)
  assert.equal(prisma.__sessions[0].roundId, 'round:one')
  assert.equal(prisma.__sessions[0].status, 'active')
  assert.equal(prisma.__sessions[0].newWordQuota, 5)
  assert.equal(prisma.__sessions[0].timeZone, 'Asia/Shanghai')
  assert.match(prisma.__sessions[0].localDate, /^\d{4}-\d{2}-\d{2}$/)
})

test('作答会更新会话活跃时间，暂停和完成会结束会话', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, scope, 5)
  const startedAt = prisma.__sessions[0].lastActivityAt

  await service.answer(7, first.taskId, first.direction, '现在', false, 'session:one')
  assert.ok(prisma.__sessions[0].lastActivityAt >= startedAt)
  await service.pause(7, scope)
  assert.equal(prisma.__sessions[0].status, 'paused')
  assert.equal(prisma.__sessions[0].endReason, 'paused')

  await service.resume(7, scope)
  assert.equal(prisma.__sessions.at(-1).status, 'active')
  const resumed: any = await service.startRound(7, scope, 5)
  await service.advanceRoundTask(7, resumed.taskId)
  const last = prisma.__round.tasks.find((task: any) => task.status !== 'advanced')
  await service.revealRoundTask(7, last.id)
  await service.advanceRoundTask(7, last.id)
  assert.equal(prisma.__sessions.at(-1).status, 'completed')
  assert.equal(prisma.__sessions.at(-1).endReason, 'completed')
})

test('超过十分钟未作答的会话会中断，学生需点击继续学习后再作答', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, scope, 5)
  prisma.__sessions[0].lastActivityAt = new Date(Date.now() - 11 * 60_000)

  await assert.rejects(() => service.answer(7, first.taskId, first.direction, '现在', false, 'session:expired'), /学习已中断/)
  assert.equal(prisma.__sessions[0].status, 'interrupted')
  await service.startRound(7, scope, 5)
  assert.equal(prisma.__sessions.at(-1).status, 'active')
})

test('家长端显示每日新学、复习和完成词数，并在证据足够时给出个人时段', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, 5)
  prisma.__round.tasks[0].status = 'advanced'
  prisma.__round.tasks[0].completedAt = new Date()
  prisma.__round.tasks[0].kind = 'new'
  prisma.__round.tasks[1].status = 'advanced'
  prisma.__round.tasks[1].completedAt = new Date()
  prisma.__round.tasks[1].kind = 'review'
  for (let index = 0; index < 14; index += 1) { const offset = index === 13 ? 27 : index * 2; prisma.__sessions.push({ learnerId: 7, localDate: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(Date.now() - offset * 24 * 3600_000)), status: 'completed', startedAt: new Date(Date.now() - offset * 24 * 3600_000) }) }

  const summary: any = await service.parentSummary(7)
  assert.equal(summary.today.newWordCount, 1)
  assert.equal(summary.today.reviewWordCount, 1)
  assert.equal(summary.today.completedWordCount, 2)
  assert.equal(summary.recentDays.length, 7)
  assert.equal(summary.timing.status, 'ready')
  assert.match(summary.timing.recommendedWindow, /^\d{2}:00–\d{2}:00$/)

  const todayTiming: any = await service.todayTiming(7)
  assert.equal(todayTiming.timing.status, 'ready')
  assert.equal(typeof todayTiming.isRecommendedNow, 'boolean')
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

test('历史长轮次学完第五词后仍可继续第六词', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, 5)
  prisma.__round.tasks.push({ ...prisma.__round.tasks[0], id: 'legacy:duplicate' })
  await service.startRound(7, scope, 5)
  for (const task of prisma.__round.tasks.slice(0, 5)) Object.assign(task, { status: 'advanced', completedAt: new Date() })

  const next: any = await service.nextForLearner(7, scope, prisma.__round.id)
  assert.equal(next.status, 'ready')
  assert.equal(next.progress.currentTaskNumber, 6)
})

test('连续学习学完第五词后同一轮次继续领取新词', async () => {
  const entries = Array.from({ length: 12 }, (_, index) => word(`word:${index}`, `word-${index}`, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, undefined, true)
  for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })

  const next: any = await service.nextForLearner(7, scope, prisma.__round.id)
  assert.equal(next.status, 'ready')
  assert.equal(next.roundId, prisma.__round.id)
  assert.equal(next.entryId, entries[5].id)
  assert.equal(next.progress.currentTaskNumber, 6)

  await service.pause(7, scope)
  await service.resume(7, scope)
  const resumed: any = await service.startRound(7, scope, undefined, true)
  assert.equal(resumed.entryId, entries[5].id)
  assert.equal(prisma.__round.tasks.length, 10)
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
  prisma.vocabularyEntry.findMany = async () => [dueEntry, ...originalEntries]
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

test('中译英复习卡提供可选中文语境提示，提示后答对按较弱掌握度复习', async () => {
  const prisma: any = roundPrisma()
  const entry = prisma.__entries[0]
  entry.word = 'ride'
  entry.meaning = '骑车'
  entry.example = 'I ride my bike to school.'
  entry.contextHintZh = '我每天骑自行车去上学。'
  prisma.__states.push({ id: 'state:now', entryId: entry.id, firstDirectionDone: true, reverseDirectionDone: false, state: 'learning', correctStreak: 2, intervalDays: 4, dueAt: new Date(0) })
  const priorDirection = { learnerId: 7, entryId: entry.id, direction: 'chinese_to_english', state: 'learning', correctStreak: 2, intervalDays: 4, dueAt: new Date(0) }
  prisma.vocabularyDirectionState.findMany = async () => [{ ...priorDirection, entry }]
  prisma.vocabularyDirectionState.findUnique = async () => priorDirection
  const service = new VocabularyLearningService(prisma, {} as any)

  const card: any = await service.startRound(7, scope, 5)
  assert.equal(card.direction, 'chinese_to_english')
  assert.equal(card.contextPrompt, 'I ____ my bike to school.')
  assert.equal(card.contextHintZh, undefined)
  assert.equal(card.word, undefined)
  assert.equal(card.audioRef, undefined)
  assert.equal(card.hasContextHint, true)
  const hint: any = await service.saveTaskInput(7, card.taskId, { hint: true })
  assert.equal(hint.hint, '我每天骑自行车去上学。')

  const result: any = await service.answer(7, card.taskId, card.direction, 'ride', false, 'request:context-hint', false)
  assert.equal(result.verdict, 'correct')
  assert.equal(prisma.__attempts[0].hintUsed, true)
  assert.equal(prisma.__directionStates[0].intervalDays, 1)
  assert.equal(prisma.__directionStates[0].correctStreak, 0)
})

test('管理员导入的中文语境提示可单独维护，缺省时沿用例句翻译', async () => {
  const created: any[] = []
  const prisma: any = {
    vocabularyWord: {
      findFirst: async () => null,
      create: async ({ data }: any) => ({ id: `word:${created.length + 1}`, ...data }),
    },
    vocabularyEntry: {
      create: async ({ data }: any) => { const entry = { id: `entry:${created.length + 1}`, ...data }; created.push(entry); return entry },
    },
  }
  const service = new VocabularyLearningService(prisma, {} as any)
  const base = { ...scope, unitTitle: 'Unit 1', sortOrder: 1, word: 'ride', meaning: '骑车', example: 'I ride my bike to school.', exampleTranslation: '我骑自行车去上学。' }

  await service.importDrafts(1, [base, { ...base, sortOrder: 2, word: 'calligraphy', meaning: '书法', contextHintZh: '她放学后练习书法。' }])

  assert.equal(created[0].contextHintZh, '我骑自行车去上学。')
  assert.equal(created[1].contextHintZh, '她放学后练习书法。')
})
