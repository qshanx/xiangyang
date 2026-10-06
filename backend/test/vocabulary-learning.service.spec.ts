import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'
import { StudentVocabularyController, VocabularyAdminController } from '../src/vocabulary/vocabulary-learning.controller'
import { grade7UpperOrderedVocabulary } from '../src/vocabulary/source-data/grade7-upper.ordered'
import { grade8UpperOrderedVocabulary } from '../src/vocabulary/source-data/grade8-upper.ordered'
import { createHash } from 'node:crypto'
import { canonicalOrderedVocabulary, orderedVocabularySourceHash } from '../src/vocabulary/ordered-vocabulary-source'

const scope = { grade: '七年级', edition: '人教版', volume: '上册', unitCode: 'UNIT-1' }
const word = (id: string, text: string, sortOrder: number) => ({ id, wordId: `stable:${id}`, ...scope, unitTitle: 'Unit 1', sortOrder, word: text, meaning: text === 'right now' ? '现在；立刻' : '书法', phonetic: '/test/', wordAudioRef: `/uploads/${id}.mp3`, acceptedEnglish: [], acceptedChinese: [], state: 'new' })
const directionStateFields = new Set(['learnerId', 'entryId', 'direction', 'state', 'correctStreak', 'intervalDays', 'dueAt', 'pausedAt', 'lastAnsweredAt', 'createdAt', 'updatedAt', 'id', 'lastOutcome', 'lastContextId'])

test('教师精确查找旧词条仍按教材身份隔离并保留有界最近列表', async () => {
  const calls: any[] = []
  const prisma: any = { vocabularyEntry: { findMany: async (query: any) => { calls.push(query); return [] } } }
  const service = new VocabularyLearningService(prisma, {} as any)
  const controller = new VocabularyAdminController(service)
  await controller.entries({ grade: ' 七年级 ', edition: '鲁教版（五四学制）', volume: '上册', unitCode: 'UNIT-1', word: 'right now', status: 'published' })
  assert.deepEqual(calls[0], { where: { status: 'published', grade: '七年级', edition: '鲁教版（五四学制）', volume: '上册', unitCode: 'UNIT-1', word: 'right now' }, orderBy: [{ createdAt: 'desc' }], take: 200 })
  await controller.entries({})
  assert.deepEqual(calls[1], { where: undefined, orderBy: [{ createdAt: 'desc' }], take: 200 })
  await assert.rejects(() => controller.entries({ word: ['hold', 'ride'] as any }), /查找条件无效/)
  await assert.rejects(() => controller.entries({ word: 'x'.repeat(101) }), /查找条件无效/)
  assert.equal(calls.length, 2, 'Malformed filters must not query or widen the list')
})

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
    vocabularyWord: { findMany: async ({ where }: any) => [...new Set(entries.filter(entry => Object.entries(where).every(([key, value]) => (entry as any)[key] === value)).map(entry => entry.wordId))].map(id => ({ id })) },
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
      findMany: async ({ where }: any) => { const active = activeRound(); return active && active.learnerId === where.learnerId && active.learningMode === where.learningMode && active.status === where.status ? [{ contents: (active.contents || []).map((content: any) => ({ wordId: content.wordId })) }] : [] },
      findFirst: async ({ where }: any) => { const active = activeRound(); return active && (!where.id || where.id === active.id) ? active : null },
      create: async ({ data }: any) => {
        Object.assign(round, { id: created ? 'round:two' : 'round:one', status: 'active' })
        created = true
        Object.assign(round, { grade: data.grade, edition: data.edition, volume: data.volume, unitCode: data.unitCode, dailyNewWordQuota: data.dailyNewWordQuota, learningMode: data.learningMode || 'mixed', sourceHash: data.sourceHash })
        round.contents = data.contents.create.map((content: any) => ({ ...content, entry: entries.find(entry => entry.id === content.entryId) }))
        round.tasks = data.tasks.create.map((task: any, index: number) => ({ id: `task:${index + 1}`, roundId: round.id, ...task, status: 'pending', entry: entries.find(entry => entry.id === task.entryId) }))
        return round
      },
      update: async ({ data }: any) => { Object.assign(round, data); return round },
    },
    vocabularyStudySession: {
      findFirst: async ({ where }: any) => sessions.find(session => session.learnerId === where.learnerId && session.roundId === where.roundId && session.status === where.status) || null,
      findMany: async () => sessions,
      create: async ({ data }: any) => { const session = { id: `session:${sessions.length + 1}`, ...data, startedAt: new Date(), lastActivityAt: new Date() }; sessions.push(session); return session },
      updateMany: async ({ where, data }: any) => { const targets = sessions.filter(session => (!where.learnerId || session.learnerId === where.learnerId) && (!where.roundId || (typeof where.roundId === 'string' ? session.roundId === where.roundId : session.roundId !== where.roundId.not)) && (!where.status || (typeof where.status === 'string' ? session.status === where.status : where.status.in.includes(session.status))) && (!where.lastActivityAt?.lte || session.lastActivityAt <= where.lastActivityAt.lte)); for (const session of targets) Object.assign(session, data); return { count: targets.length } },
    },
    vocabularyLearningRoundTask: {
      findFirst: async ({ where }: any) => { const task = taskById(where.id); return task && task.status !== 'advanced' ? { ...task, round } : null },
      findMany: async ({ where }: any = {}) => where?.round?.learningMode === 'ordered' ? (round.learningMode === 'ordered' ? round.tasks.filter((task: any) => task.kind === 'new').map((task: any) => ({ ...task, round: { status: round.status } })) : []) : round.tasks.filter((task: any) => task.status === 'advanced'),
      update: async ({ where, data }: any) => { const task = taskById(where.id); Object.assign(task, data); if (data.entryId) task.entry = entries.find(entry => entry.id === data.entryId); return task },
      deleteMany: async ({ where }: any) => { const ids = new Set(where.id.in); const before = round.tasks.length; round.tasks = round.tasks.filter((task: any) => !ids.has(task.id)); return { count: before - round.tasks.length } },
      createMany: async ({ data }: any) => { for (const task of data) round.tasks.push({ id: `task:${round.tasks.length + 1}`, ...task, status: 'pending', entry: entries.find(entry => entry.id === task.entryId) }); return { count: data.length } },
    },
    vocabularyLearningRoundContent: { updateMany: async ({ where, data }: any) => { for (const content of round.contents || []) if (content.wordId === where.wordId && content.entryId === where.entryId) Object.assign(content, data, { entry: entries.find(entry => entry.id === data.entryId) }); return { count: 1 } } },
    $transaction: async (run: any) => run(prisma),
    $queryRawUnsafe: async () => [],
  }
  prisma.__round = round
  return prisma
}

test('原序 canonical 两册真实来源摘要可重算并兼容既有轮次版本值', () => {
  for (const [book, expectedDigest, expectedBytes] of [
    [grade7UpperOrderedVocabulary, 'fcf2a2145b0434a0403f7573c6a626aa76b170b4d97ad0676590d60a4642d3b3', 51641],
    [grade8UpperOrderedVocabulary, 'c2930aef35878fe12c81a00fd5bbe8e98b78390601b76b6176cc5161a8ed0efd', 60561],
  ] as const) {
    const canonical = canonicalOrderedVocabulary(book)
    assert.equal(Buffer.byteLength(canonical), expectedBytes)
    assert.equal(createHash('sha256').update(canonical, 'utf8').digest('hex'), expectedDigest)
    assert.notEqual(expectedDigest, book.sourceHash)
    assert.equal(orderedVocabularySourceHash(book), book.sourceHash)
    const service: any = new VocabularyLearningService({} as any, {} as any)
    assert.equal(service.orderedBook(book.scope).sourceHash, book.sourceHash)
  }
})

test('原序 canonical 词头、出现顺序、位置和来源键变化使用新摘要而不回落旧字面值', () => {
  const changes = [
    (book: any) => { book.units[0].entries[0].word += ' changed' },
    (book: any) => { [book.units[0].entries[0], book.units[0].entries[1]] = [book.units[0].entries[1], book.units[0].entries[0]] },
    (book: any) => { book.units[0].entries[0].position += 1 },
    (book: any) => { book.units[0].entries[0].sourceEntryKey += ':changed' },
    (book: any) => { book.units[0].entries[0].bookOrder += 1 },
    (book: any) => { book.units[0].entries[0].physicalPage += 1 },
    (book: any) => { book.units[0].entries[0].printedPage += 1 },
    (book: any) => { book.units[0].unitCode = 'UNIT-CHANGED' },
    (book: any) => { book.units[0].unitTitle += ' changed' },
    (book: any) => { book.scope.grade += ' changed' },
    (book: any) => { book.scope.edition += ' changed' },
    (book: any) => { book.scope.volume += ' changed' },
  ]
  for (const change of changes) {
    const book = JSON.parse(JSON.stringify(grade7UpperOrderedVocabulary))
    change(book)
    const digest = createHash('sha256').update(canonicalOrderedVocabulary(book), 'utf8').digest('hex')
    assert.notEqual(digest, 'fcf2a2145b0434a0403f7573c6a626aa76b170b4d97ad0676590d60a4642d3b3')
    assert.equal(orderedVocabularySourceHash(book), digest)
    assert.notEqual(orderedVocabularySourceHash(book), grade7UpperOrderedVocabulary.sourceHash)
  }
})

test('原序 canonical 保留跨单元同词的两个独立出现关系', () => {
  const book = JSON.parse(JSON.stringify(grade7UpperOrderedVocabulary))
  book.units = [book.units[0], book.units[1]]
  book.units[0].entries = [book.units[0].entries[0]]
  book.units[1].entries = [{ ...book.units[0].entries[0], sourceEntryKey: 'grade7-english-upper-main:u2:e001', bookOrder: 2 }]
  const payload = JSON.parse(canonicalOrderedVocabulary(book))
  assert.equal(payload.units[0].entries[0].word, payload.units[1].entries[0].word)
  assert.notEqual(payload.units[0].entries[0].sourceEntryKey, payload.units[1].entries[0].sourceEntryKey)
  assert.equal(payload.units.flatMap((unit: any) => unit.entries).length, 2)
  assert.equal(orderedVocabularySourceHash(book), createHash('sha256').update(canonicalOrderedVocabulary(book), 'utf8').digest('hex'))
})

test('原序 canonical 原对象属性排列和单独产物元数据变化不改变序列版本', () => {
  const reverseProperties = (value: any): any => Array.isArray(value) ? value.map(reverseProperties) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseProperties(item)])) : value
  const book = reverseProperties(grade8UpperOrderedVocabulary)
  book.sourceArtifactSha256 = '0'.repeat(64)
  book.sourcePdfSha256 = '0'.repeat(64)
  book.units[0].entries[0].id = 'unrelated-database-id'
  book.units[0].entries[0].sortOrder = -1
  assert.equal(canonicalOrderedVocabulary(book), canonicalOrderedVocabulary(grade8UpperOrderedVocabulary))
  assert.equal(orderedVocabularySourceHash(book), grade8UpperOrderedVocabulary.sourceHash)
})

test('原序 canonical 旧字面值不可覆盖当前兼容映射或真实来源变更', () => {
  const book = JSON.parse(JSON.stringify(grade8UpperOrderedVocabulary))
  book.sourceHash = 'f'.repeat(64)
  assert.equal(orderedVocabularySourceHash(book), grade8UpperOrderedVocabulary.sourceHash)
  book.units[0].entries[0].word += ' changed'
  assert.equal(orderedVocabularySourceHash(book), createHash('sha256').update(canonicalOrderedVocabulary(book), 'utf8').digest('hex'))
})

test('原序计划锁后出现未锁定的新稳定身份时拒绝创建，不补锁或写入新轮', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const introduced = entries.splice(30, 1)[0]
  const prisma: any = roundPrisma(entries)
  const findWords = prisma.vocabularyWord.findMany
  prisma.vocabularyWord.findMany = async (query: any) => {
    const capturedIds = await findWords(query)
    entries.push(introduced)
    return capturedIds
  }
  const service = new VocabularyLearningService(prisma, {} as any)
  const preservedRound = structuredClone(prisma.__round)
  await assert.rejects(() => service.startRound(7, orderedScope), /教材内容身份已改变/)
  assert.deepEqual(prisma.__round, preservedRound)
  assert.equal(prisma.__round.tasks.length, 0)
  assert.equal(prisma.__round.contents, undefined)
  assert.equal(prisma.__states.length, 0)
  assert.equal(prisma.__sessions.length, 0)
  assert.equal(prisma.__attempts.length, 0)
})

test('原序 canonical 实际服务续读旧版本不换冻结内容或已有作答', async () => {
  for (const book of [grade7UpperOrderedVocabulary, grade8UpperOrderedVocabulary]) {
    const orderedScope = { ...book.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
    const entries = book.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
    const prisma: any = roundPrisma(entries)
    const service = new VocabularyLearningService(prisma, {} as any)
    const first: any = await service.startRound(7, orderedScope)
    await service.answer(7, first.taskId, first.direction, '0')
    const preserved = structuredClone({ contents: prisma.__round.contents, attempts: prisma.__attempts })
    const continued: any = await service.next(7, orderedScope, first.roundId)
    assert.equal(continued.roundId, first.roundId)
    assert.notEqual(continued.reason, 'source_changed')
    assert.equal(continued.sourceOrder.sourceHash, book.sourceHash)
    assert.equal(prisma.__round.sourceHash, book.sourceHash)
    assert.equal(prisma.__attempts.length, 1)
    assert.deepEqual({ contents: prisma.__round.contents, attempts: prisma.__attempts }, preserved)
  }
})

test('原序 canonical 实际服务检测新来源摘要并保留旧冻结轮次及作答', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service: any = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  await service.answer(7, first.taskId, first.direction, '0')
  const preserved = structuredClone({ round: prisma.__round, attempts: prisma.__attempts })
  const changed = JSON.parse(JSON.stringify(grade7UpperOrderedVocabulary))
  changed.units[0].entries[0].word += ' changed'
  service.orderedBook = () => ({ ...changed, sourceHash: orderedVocabularySourceHash(changed) })
  // Exercise the same service projection used inside next's transaction with a new catalog.
  const blocked: any = await service.nextForLearner(7, orderedScope, first.roundId)
  assert.equal(blocked.status, 'content_pending')
  assert.equal(blocked.reason, 'source_changed')
  assert.equal(blocked.recoverRoundId, first.roundId)
  assert.deepEqual({ round: prisma.__round, attempts: prisma.__attempts }, preserved)
})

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

test('冻结关系以乱序返回时，第五词后仍继续字面词序第六词', async () => {
  const entries = ['apple', 'book', 'cat', 'dog', 'egg', 'fish', 'goat'].map((text, index) => word(`word:${text}`, text, index + 1))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope, 5)
  prisma.__round.contents = [prisma.__round.contents[6], prisma.__round.contents[5], ...prisma.__round.contents.slice(0, 5).reverse()]
  for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })
  const continued: any = await service.next(7, scope, 'round:one')
  assert.equal(continued.prompt, 'fish')
  await service.pause(7, scope)
  await service.resume(7, scope)
  const resumed: any = await service.next(7, scope, 'round:one')
  assert.equal(resumed.prompt, 'fish')
})

test('复习模式只领取已学词，不混入或自动追加新词', async () => {
  const prisma: any = roundPrisma()
  prisma.__states.push({ id: 'state:now', entryId: 'word:now', firstDirectionDone: true, reverseDirectionDone: true, lastAnsweredAt: new Date(0), createdAt: new Date(0) })
  prisma.vocabularyDirectionState.findMany = async () => [{ learnerId: 7, entryId: 'word:now', direction: 'english_to_chinese', entry: prisma.__entries[0], dueAt: new Date(0) }]
  const service = new VocabularyLearningService(prisma, {} as any)
  const reviewScope = { ...scope, learningMode: 'review' as const }
  const plan: any = await service.planForLearner(7, reviewScope)
  assert.equal(plan.newWordCount, 0)
  const first: any = await service.startRound(7, reviewScope)
  assert.equal(first.learningMode, 'review')
  await service.revealRoundTask(7, first.taskId)
  const complete: any = await service.advanceRoundTask(7, first.taskId)
  assert.equal(complete.status, 'round_complete')
})

test('明确选择复习单元时不领取其他单元的到期词', async () => {
  const prisma: any = roundPrisma()
  const other = { ...word('word:other', 'other unit', 1), unitCode: 'UNIT-2', unitTitle: 'Unit 2' }
  prisma.__entries.push(other)
  prisma.__states.push({ id: 'state:now', entryId: 'word:now', firstDirectionDone: true, reverseDirectionDone: true, lastAnsweredAt: new Date(0), createdAt: new Date(0) }, { id: 'state:other', entryId: other.id, firstDirectionDone: true, reverseDirectionDone: true, lastAnsweredAt: new Date(0), createdAt: new Date(0) })
  prisma.vocabularyDirectionState.findMany = async () => [{ learnerId: 7, entryId: other.id, direction: 'english_to_chinese', entry: other, dueAt: new Date(0) }, { learnerId: 7, entryId: 'word:now', direction: 'english_to_chinese', entry: prisma.__entries[0], dueAt: new Date(0) }]
  const service = new VocabularyLearningService(prisma, {} as any)
  const plan: any = await service.planForLearner(7, { ...scope, learningMode: 'review' })
  assert.equal(plan.dueReviewCount, 1)
  const first: any = await service.startRound(7, { ...scope, learningMode: 'review' })
  assert.equal(first.prompt, 'right now')
})

test('整册复习能领取其他已学单元的待完成反向任务', async () => {
  const prisma: any = roundPrisma()
  const other = { ...word('word:review-unit2', 'other unit', 3), unitCode: 'UNIT-2', unitTitle: 'Unit 2' }
  prisma.__entries.push(other)
  prisma.__states.push({ id: 'state:other', entryId: other.id, firstDirectionDone: true, reverseDirectionDone: false, lastAnsweredAt: new Date(Date.now() - 48 * 3600_000), createdAt: new Date(Date.now() - 48 * 3600_000) })
  const service = new VocabularyLearningService(prisma, {} as any)
  const bookScope = { grade: scope.grade, edition: scope.edition, volume: scope.volume, learningMode: 'review' as const }
  const plan: any = await service.planForLearner(7, bookScope)
  assert.equal(plan.status, 'ready')
  assert.equal(plan.dueReviewCount, 1)
  const first: any = await service.startRound(7, bookScope)
  assert.equal(first.entryId, 'word:review-unit2')
  assert.equal(first.direction, 'chinese_to_english')
  assert.equal(first.lesson.code, 'UNIT-2')
  assert.equal(first.roundUnitCode, 'UNIT-1')
})

test('独立复习轮次冻结旧版本，不自动升级后发布的选择题版本', async () => {
  const old: any = { ...word('old:now', 'right now', 1), ...grade7UpperOrderedVocabulary.scope, version: 1, example: 'Use right now.' }
  const prisma: any = roundPrisma([old])
  prisma.__states.push({ id: 'past:now', entryId: old.id, firstDirectionDone: true, reverseDirectionDone: true, lastAnsweredAt: new Date(0), createdAt: new Date(0) })
  prisma.vocabularyDirectionState.findMany = async () => [{ learnerId: 7, entryId: old.id, direction: 'english_to_chinese', entry: old, dueAt: new Date(0) }]
  prisma.vocabularyEntry.findMany = async ({ where }: any) => where.wordId?.in ? prisma.__entries : [old]
  const service = new VocabularyLearningService(prisma, {} as any)
  const reviewScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'review' as const }
  const first: any = await service.startRound(7, reviewScope)
  prisma.__entries.push({ ...old, id: 'revision:now', version: 2, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: 'Use right now.', translation: old.meaning, options: [old.meaning, '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '审核', generationBatch: 'grade7-lujiao-top-v1' } })
  const refreshed: any = await service.next(7, reviewScope, first.roundId)
  assert.equal(refreshed.entryId, 'old:now')
  assert.equal(refreshed.options, undefined)
})

test('已有历史混合轮次时切复习只提示继续原轮次，不静默接续', async () => {
  const prisma: any = roundPrisma()
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, scope)
  const conflictingScope = { ...scope, learningMode: 'review' as const }
  const plan: any = await service.planForLearner(7, conflictingScope)
  assert.equal(plan.status, 'existing_round')
  assert.equal(plan.activeRound.learningMode, 'mixed')
  const start: any = await service.startRound(7, conflictingScope, 10)
  assert.equal(start.status, 'existing_round')
  const next: any = await service.next(7, conflictingScope, 'round:one')
  assert.equal(next.status, 'existing_round')
  const unchanged: any = await service.next(7, scope, 'round:one')
  assert.equal(unchanged.prompt, 'right now')
})

test('原书单元有缺词或只有草稿时，整单元待处理并保留全书单元数', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true }))
  entries[10].status = 'draft'
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const plan: any = await service.planForLearner(7, orderedScope)
  assert.equal(plan.status, 'content_pending')
  assert.equal(plan.lesson.expectedWordCount, 58)
  assert.equal(plan.lesson.publishedWordCount, 57)
  const scopes: any[] = await service.listPublishedScopes(7)
  const book = scopes.find(item => item.edition === orderedScope.edition && item.grade === '七年级')
  assert.equal(book.lessons.length, 7)
  assert.equal(book.lessons[0].completed, false)
  assert.equal(book.lessons[1].locked, true)
})

test('原书首次引导复用已学事实，按源序继续并拒绝跳词', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true }))
  for (const entry of entries) Object.assign(entry, { studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${entry.word}.`, translation: entry.meaning, options: [entry.meaning, '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } })
  const prisma: any = roundPrisma(entries)
  prisma.__states.push({ id: 'past:first', entryId: entries[0].id, firstDirectionDone: true, reverseDirectionDone: false, createdAt: new Date(0) })
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  assert.equal(first.prompt, 'ride')
  assert.equal(first.sourcePosition, 2)
  await assert.rejects(() => service.skipRoundTask(7, first.taskId), /原书顺序/)
  for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })
  prisma.__round.contents.reverse()
  const continued: any = await service.next(7, orderedScope, 'round:one')
  assert.equal(continued.prompt, 'hold on')
  assert.equal(continued.sourcePosition, 7)
  await service.pause(7, orderedScope)
  const paused: any = await service.next(7, orderedScope, 'round:one')
  assert.equal(paused.paused, true)
  await service.resume(7, orderedScope)
  const resumed: any = await service.next(7, orderedScope, 'round:one')
  assert.equal(resumed.prompt, 'hold on')
  assert.equal(resumed.progress.orderedCompletedWordCount, 6)
  assert.equal(resumed.progress.orderedTotalWordCount, 58)
})

test('原书单元虽已发布音频，逐词讲解尚未复核时也不能开始裸问答', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true }))
  const service = new VocabularyLearningService(roundPrisma(entries), {} as any)
  const plan: any = await service.planForLearner(7, orderedScope)
  assert.equal(plan.status, 'content_pending')
  assert.equal(plan.lesson.publishedWordCount, 58)
  assert.equal(plan.lesson.pendingTeachingWordCount, 58)
  assert.match(plan.message, /讲解/)
})

test('原书单元首次方向内容已失效时待复核，单独反向失效不阻断首次引导', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' }, contentInvalidations: [] as any[] }))
  entries[10].contentInvalidations.push({ direction: 'english_to_chinese' })
  const service = new VocabularyLearningService(roundPrisma(entries), {} as any)
  const invalid: any = await service.planForLearner(7, orderedScope)
  assert.equal(invalid.status, 'content_pending')
  entries[10].contentInvalidations[0].direction = 'chinese_to_english'
  const valid: any = await service.planForLearner(7, orderedScope)
  assert.equal(valid.status, 'ready')
})

test('原序进行中冻结单元的后续词失效，整轮暂停待复核而不越词继续', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  await service.revealRoundTask(7, first.taskId)
  const invalidation = { id: 'invalid:later', entryId: entries[30].id, direction: 'english_to_chinese', reason: '词义错误', createdAt: new Date() }
  prisma.vocabularyContentInvalidation.findFirst = async ({ where }: any) => where.entryId?.in?.includes(invalidation.entryId) || where.entryId === invalidation.entryId ? invalidation : null
  const blocked: any = await service.next(7, orderedScope, first.roundId)
  assert.equal(blocked.status, 'content_pending')
  assert.equal(blocked.reason, 'content_invalidated')
  assert.equal(blocked.activeRound.id, first.roundId)
  const staleAdvance: any = await service.advanceRoundTask(7, first.taskId)
  assert.equal(staleAdvance.status, 'content_pending')
  assert.equal(staleAdvance.unitPosition, 1)
  assert.equal(staleAdvance.sourceEntryKey, 'grade7-english-upper-main:u1:e001')
  assert.equal(staleAdvance.unitTotal, 58)
  assert.equal(staleAdvance.sourceOrder.sourceHash, first.sourceOrder.sourceHash)
  const plan: any = await service.planForLearner(7, orderedScope)
  assert.equal(plan.status, 'content_pending')
  const restarted: any = await service.startRound(7, orderedScope)
  assert.equal(restarted.status, 'content_pending')
})

test('原序旧题写入在后续冻结词失效或来源变化后拒绝，全部事实及会话保持原值', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  for (const reason of ['first_direction', 'all_directions', 'source_changed'] as const) {
    for (const action of ['draft', 'hint', 'diagnostic', 'answer', 'retry', 'reveal', 'expired_session'] as const) {
      const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`write-guard:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
      const prisma: any = roundPrisma(entries)
      const service = new VocabularyLearningService(prisma, {} as any)
      const first: any = await service.startRound(7, orderedScope)
      const correct = String(first.options.indexOf('现在；立刻'))
      if (action === 'retry' || action === 'diagnostic') {
        await service.answer(7, first.taskId, first.direction, String((Number(correct) + 1) % 4), false, 'first-before-block')
        if (action === 'diagnostic') {
          // Persisted diagnostic metadata is a synthetic prerequisite for this write branch.
          const task = prisma.__round.tasks.find((item: any) => item.id === first.taskId)
          task.reviewData.context = { diagnostic: { question: '选择目标词义', options: ['现在；立刻', '昨天'], correctIndex: 0 } }
          task.reviewData.diagnosticPending = true
        }
      } else await service.saveTaskInput(7, first.taskId, { draft: correct })
      const invalidation = { id: 'invalid:future', entryId: entries[30].id, direction: reason === 'all_directions' ? null : 'english_to_chinese', reason: '后续冻结词待复核', createdAt: new Date() }
      prisma.vocabularyContentInvalidation.findFirst = async ({ where }: any) => reason !== 'source_changed' && (where.entryId?.in?.includes(invalidation.entryId) || where.entryId === invalidation.entryId) && where.OR.some((item: any) => item.direction === invalidation.direction) ? invalidation : null
      if (reason === 'source_changed') prisma.__round.sourceHash = '0'.repeat(64)
      if (action === 'expired_session') prisma.__sessions[0].lastActivityAt = new Date(0)
      const facts = () => structuredClone({ round: prisma.__round, attempts: prisma.__attempts, states: prisma.__states, directions: prisma.__directionStates, sessions: prisma.__sessions, entries: prisma.__entries })
      const before = facts()
      const write = action === 'draft' || action === 'expired_session' ? () => service.saveTaskInput(7, first.taskId, { draft: 'changed-after-block' })
        : action === 'hint' ? () => service.saveTaskInput(7, first.taskId, { hint: true })
        : action === 'diagnostic' ? () => service.saveTaskInput(7, first.taskId, { diagnostic: '0' })
        : action === 'reveal' ? () => service.revealRoundTask(7, first.taskId)
        : () => service.answer(7, first.taskId, first.direction, correct, action === 'retry', 'after-block')
      await assert.rejects(write, /内容有误|词序.*变更/, `${reason}/${action} must reject the stale card`)
      assert.deepEqual(facts(), before, `${reason}/${action} must not save input, attempts, scheduling or even expire a session`)
    }
  }
})

test('原序写入不把反向失效当首学失效，也不阻断 mixed 或 review 的其他词', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  for (const learningMode of ['ordered', 'mixed', 'review'] as const) {
    const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`write-compatible:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
    const prisma: any = roundPrisma(entries)
    const service = new VocabularyLearningService(prisma, {} as any)
    const first: any = await service.startRound(7, orderedScope)
    // Only the persistence fixture changes mode; production guards and judgement stay real.
    prisma.__round.learningMode = learningMode
    const invalidation = { id: 'invalid:compatible', entryId: entries[30].id, direction: learningMode === 'ordered' ? 'chinese_to_english' : null, reason: '其他方向或其他词', createdAt: new Date() }
    prisma.vocabularyContentInvalidation.findFirst = async ({ where }: any) => (where.entryId?.in?.includes(invalidation.entryId) || where.entryId === invalidation.entryId) && where.OR.some((item: any) => item.direction === invalidation.direction) ? invalidation : null
    await service.saveTaskInput(7, first.taskId, { draft: String(first.options.indexOf('现在；立刻')) })
    await service.saveTaskInput(7, first.taskId, { hint: true })
    const result: any = await service.answer(7, first.taskId, first.direction, String(first.options.indexOf('现在；立刻')))
    assert.equal(result.verdict, 'correct')
    assert.equal(prisma.__attempts.length, 1)
    assert.equal(prisma.__round.learningMode, learningMode)
    assert.equal(prisma.__round.contents.length, 58)
  }
})

test('修订发布后显式恢复不再被失效 active 原序轮次阻挡', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  const oldEntry = entries[0]
  const invalidation = { id: 'invalid:current', entryId: oldEntry.id, direction: 'english_to_chinese', reason: '词义错误', createdAt: new Date() }
  prisma.vocabularyContentInvalidation.findFirst = async ({ where }: any) => where.entryId?.in?.includes(invalidation.entryId) || where.entryId === invalidation.entryId ? invalidation : null
  oldEntry.isCurrent = false
  entries.push({ ...oldEntry, id: 'revision:first', isCurrent: true })
  const restored: any = await (service.startRound as any)(7, orderedScope, 5, true, first.roundId)
  assert.equal(restored.status, 'ready')
  assert.equal(restored.entryId, 'revision:first')
  assert.equal(restored.unitPosition, 1)
})

test('失效历史中的已答未推进词不能仅凭学习状态被新原序轮次跳过', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  const answer: any = await service.answer(7, first.taskId, first.direction, String(first.options.indexOf('现在；立刻')), false, 'answered-before-recovery')
  assert.equal(answer.verdict, 'correct')
  assert.equal(prisma.__states[0].firstDirectionDone, true)
  prisma.__round.status = 'invalidated'
  const restarted: any = await service.startRound(7, orderedScope)
  assert.equal(restarted.entryId, first.entryId)
  assert.equal(restarted.unitPosition, 1)
})

test('原序哈希变更先阻断，明确恢复才创建当前原序轮次', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  prisma.__round.sourceHash = '0'.repeat(64)
  const blocked: any = await service.next(7, orderedScope, first.roundId)
  assert.equal(blocked.reason, 'source_changed')
  const restored: any = await service.startRound(7, orderedScope, 5, true, first.roundId)
  assert.equal(restored.status, 'ready')
  assert.equal(restored.sourceOrder.sourceHash, grade7UpperOrderedVocabulary.sourceHash)
  assert.equal(prisma.__attempts.length, 0)
})

test('原序恢复请求重试保留后继暂停状态且不重启学习会话', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startRound(7, orderedScope)
  prisma.__round.sourceHash = '0'.repeat(64)
  const recovered: any = await service.startRound(7, orderedScope, 5, true, first.roundId)
  assert.notEqual(recovered.roundId, first.roundId)
  assert.equal(recovered.paused, false)
  await service.pause(7, orderedScope, recovered.roundId)
  assert.equal((await service.next(7, orderedScope, recovered.roundId) as any).paused, true)
  const pausedSessions = structuredClone(prisma.__sessions)

  const repeated: any = await service.startRound(7, orderedScope, 5, true, first.roundId)

  assert.equal(repeated.roundId, recovered.roundId)
  assert.equal(repeated.paused, true)
  assert.deepEqual(prisma.__sessions, pausedSessions)
  assert.equal(prisma.__sessions.filter((session: any) => session.status === 'active').length, 0)
  assert.equal(prisma.__attempts.length, 0)
})

test('恢复请求必须提供合法轮次 ID，并沿用服务端学生身份', () => {
  const calls: any[][] = []
  const controller = new StudentVocabularyController({ startRound: (...args: any[]) => { calls.push(args); return {} } } as any)
  for (const recoverRoundId of ['', 'not-a-round', 123]) assert.throws(() => controller.start({ ...scope, recoverRoundId } as any, { user: { id: 7 } }), /恢复轮次标识无效/)
  const recoverRoundId = '00000000-0000-0000-0000-000000000001'
  controller.start({ ...scope, recoverRoundId }, { user: { id: 7 } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 7)
  assert.equal(calls[0][4], recoverRoundId)
})

test('暂停原书首次学习只暂停会话，保留独立复习的到期安排', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const due = { entry: entries[0], pausedAt: null, dueAt: new Date(0) }
  prisma.vocabularyDirectionState.findMany = async () => [due]
  prisma.vocabularyDirectionState.updateMany = async ({ data }: any) => { Object.assign(due, data); return { count: 1 } }
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, orderedScope)
  await service.pause(7, orderedScope)
  const overview: any = await service.overviewForLearner(7)
  assert.equal(overview.scopes[0].pausedCount, 0)
  assert.equal(overview.scopes[0].dueCount, 1)
})

test('原序轮次推进十词后刷新开始继续第十一词，发布修订不换冻结队列', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, 100 - index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, orderedScope)
  for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })
  await service.next(7, orderedScope, 'round:one')
  for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })
  prisma.vocabularyEntry.findMany = async () => entries.map(entry => ({ ...entry, id: `revision:${entry.id}`, sortOrder: 1 }))
  const resumed: any = await service.startRound(7, orderedScope)
  assert.equal(resumed.prompt, 'somebody')
  assert.equal(resumed.entryId, 'source:10')
  assert.equal(resumed.sourcePosition, 11)
  assert.equal(resumed.sourceOrder.sourceHash, '19af6fe9189e859eca13be1c57ffa427f1dbc5ac51995e366a492524c45c6513')
})

test('原序轮次进行中，薄弱词入口提示继续原轮次而不另建针对性轮次', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const service = new VocabularyLearningService(roundPrisma(entries), {} as any)
  await service.startRound(7, orderedScope)
  const targeted: any = await service.startTargetedRound(7, grade7UpperOrderedVocabulary.scope, 'UNIT-1')
  assert.equal(targeted.status, 'existing_round')
  assert.equal(targeted.activeRound.learningMode, 'ordered')
  const unchanged: any = await service.next(7, orderedScope)
  assert.equal(unchanged.prompt, 'right now')
})

test('原书整单元仍有缺口时，薄弱词入口可独立复习已发布已练词', async () => {
  const entries = ['right now', 'ride'].map((text, index) => ({ ...word(`word:${index}`, text, index), ...grade7UpperOrderedVocabulary.scope, status: 'published', isCurrent: true }))
  const prisma: any = roundPrisma(entries)
  prisma.$queryRaw = async () => [{ id: 1, wordId: entries[0].wordId, direction: 'english_to_chinese', verdict: 'incorrect', isRetry: false, createdAt: new Date(0) }]
  const service = new VocabularyLearningService(prisma, {} as any)
  const first: any = await service.startTargetedRound(7, grade7UpperOrderedVocabulary.scope, 'UNIT-1', 'english_to_chinese')
  assert.equal(first.learningMode, 'review')
  assert.equal(first.prompt, 'right now')
  await service.revealRoundTask(7, first.taskId)
  const complete: any = await service.advanceRoundTask(7, first.taskId)
  assert.equal(complete.status, 'round_complete')
})

test('旧页面提交错误轮次标识不能暂停或恢复当前新轮次', async () => {
  const service = new VocabularyLearningService(roundPrisma(), {} as any)
  const first: any = await service.startRound(7, scope)
  await assert.rejects(() => service.pause(7, scope, 'old:round'), /轮次/)
  const unchanged: any = await service.next(7, scope, first.roundId)
  assert.equal(unchanged.paused, false)
  await service.pause(7, scope)
  await assert.rejects(() => service.resume(7, scope, 'old:round'), /轮次/)
  const paused: any = await service.next(7, scope, first.roundId)
  assert.equal(paused.paused, true)
})

test('原序单元实际推进全部词后返回下一单元及待复核状态', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  const service = new VocabularyLearningService(prisma, {} as any)
  await service.startRound(7, orderedScope)
  let result: any
  do {
    for (const task of prisma.__round.tasks) Object.assign(task, { status: 'advanced', completedAt: new Date() })
    result = await service.next(7, orderedScope, 'round:one')
  } while (result.status === 'ready')
  assert.equal(result.status, 'round_complete')
  assert.equal(result.firstStudyComplete, true)
  assert.equal(result.nextUnitCode, 'UNIT-2')
  assert.equal(result.nextUnitStatus, 'content_pending')
})

test('原序最后词答对尚未明确推进时不标完成或解锁，旧合法首方向历史继续复用', async () => {
  const orderedScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const entries = grade7UpperOrderedVocabulary.units[0].entries.map((source, index) => ({ ...word(`source:${index}`, source.word, index), ...orderedScope, status: 'published', isCurrent: true, studyContent: { schemaVersion: 1, mnemonic: '观察拼写', example: `We use ${source.word}.`, translation: source.word === 'right now' ? '现在；立刻' : '书法', options: [source.word === 'right now' ? '现在；立刻' : '书法', '其他释义一', '其他释义二', '其他释义三'], correctIndex: 0, source: '教师审核' } }))
  const prisma: any = roundPrisma(entries)
  for (const entry of entries.slice(0, 57)) prisma.__states.push({ id: `past:${entry.id}`, entryId: entry.id, firstDirectionDone: true, reverseDirectionDone: false, createdAt: new Date(0) })
  const service = new VocabularyLearningService(prisma, {} as any)
  const last: any = await service.startRound(7, orderedScope)
  assert.equal(last.prompt, 'Central Park')
  assert.equal(last.progress.orderedCompletedWordCount, 57)
  const answer: any = await service.answer(7, last.taskId, last.direction, String(last.options.indexOf('书法')))
  assert.equal(answer.verdict, 'correct')
  const before: any[] = await service.listPublishedScopes(7)
  const beforeBook = before.find(item => item.grade === '七年级' && item.edition === orderedScope.edition)
  assert.equal(beforeBook.lessons[0].completed, false)
  assert.equal(beforeBook.lessons[1].locked, true)
  const plan: any = await service.planForLearner(7, orderedScope)
  assert.notEqual(plan.firstStudyComplete, true)
  const refreshed: any = await service.next(7, orderedScope, last.roundId)
  assert.equal(refreshed.progress.orderedCompletedWordCount, 57)
  const complete: any = await service.advanceRoundTask(7, last.taskId)
  assert.equal(complete.firstStudyComplete, true)
  const after: any[] = await service.listPublishedScopes(7)
  const afterBook = after.find(item => item.grade === '七年级' && item.edition === orderedScope.edition)
  assert.equal(afterBook.lessons[0].completed, true)
  assert.equal(afterBook.lessons[1].locked, false)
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
  const scopes: any[] = await service.listPublishedScopes()
  assert.equal(scopes.some(item => item.edition === '人教版（本机样例）'), false)
  assert.ok(scopes.every(item => item.lessons.every((lesson: any) => lesson.contentPending && lesson.publishedWordCount === 0)))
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
