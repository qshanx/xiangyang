import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'
import { grade7UpperOrderedVocabulary } from '../src/vocabulary/source-data/grade7-upper.ordered'
import { orderedVocabularySourceHash } from '../src/vocabulary/ordered-vocabulary-source'

const databaseUrl = process.env.VOCABULARY_LEARNING_TEST_DATABASE_URL || process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
const databaseTest = databaseUrl ? test : test.skip
const scope = { grade: '七年级', edition: '词汇真实库验收', volume: '上册', unitCode: 'UNIT-1' }

databaseTest('真实 PostgreSQL：实际原序迁移保留历史版本，旧轮次默认 mixed 且词序留 NULL', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const namespace = `ordered_migration_${randomUUID().replace(/-/g, '')}`
  const migration = readFileSync(resolve('prisma/migrations/20261003010000_vocabulary_original_order/migration.sql'), 'utf8')
  try {
    await prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe(`CREATE SCHEMA "${namespace}"`)
      await tx.$executeRawUnsafe(`CREATE TABLE "${namespace}"."vocabulary_learning_rounds" (id text PRIMARY KEY, status text)`)
      await tx.$executeRawUnsafe(`CREATE TABLE "${namespace}"."vocabulary_learning_round_contents" (round_id text, word_id text, entry_id text)`)
      await tx.$executeRawUnsafe(`INSERT INTO "${namespace}"."vocabulary_learning_rounds" VALUES ('legacy-round', 'active')`)
      await tx.$executeRawUnsafe(`INSERT INTO "${namespace}"."vocabulary_learning_round_contents" VALUES ('legacy-round', 'stable-word', 'frozen-old-version')`)
      // Only relocate the migration's namespace; run the shipped ALTER statements unchanged.
      for (const statement of migration.replaceAll('"public".', `"${namespace}".`).split(';').filter(statement => /\bALTER TABLE\b/.test(statement))) await tx.$executeRawUnsafe(statement)
      const rows: any[] = await tx.$queryRawUnsafe(`SELECT r.learning_mode AS "learningMode", r.source_hash AS "sourceHash", c.entry_id AS "entryId", c.position, c.source_entry_key AS "sourceEntryKey" FROM "${namespace}"."vocabulary_learning_rounds" r JOIN "${namespace}"."vocabulary_learning_round_contents" c ON c.round_id=r.id`)
      assert.deepEqual(rows, [{ learningMode: 'mixed', sourceHash: null, entryId: 'frozen-old-version', position: null, sourceEntryKey: null }])
      await tx.$executeRawUnsafe(`DROP SCHEMA "${namespace}" CASCADE`)
    })
  } finally { await prisma.$disconnect() }
})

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

databaseTest('真实 PostgreSQL：原书顺序冻结版本，暂停重启后仍从第六词继续，首次完成与反向掌握分开', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), testScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  let learnerId: number | undefined
  const wordIds: string[] = []
  try {
    const learner = await prisma.user.create({ data: { username: `ordered-${suffix}`, password: 'test-only', name: '原序数据库验收' } })
    learnerId = learner.id
    const entries: any[] = []
    for (const source of grade7UpperOrderedVocabulary.units[0].entries) {
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`${suffix}:${source.sourceEntryKey}`).digest('hex'), ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', word: source.word } })
      wordIds.push(identity.id)
      const entry = await prisma.vocabularyEntry.create({ data: { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', unitTitle: 'Unit 1 Here and Now', wordId: identity.id, word: source.word, partOfSpeech: 'test', meaning: '测试释义', phonetic: '/test/', wordAudioRef: '/uploads/test/ordered.mp3', example: `We use ${source.word}.`, sortOrder: 100 - source.position, status: 'published', isCurrent: true, publishedAt: new Date(), sourceNote: 'isolated database test fixture', contentHash: createHash('sha256').update(`${suffix}:${source.word}`).digest('hex'), studyContent: { schemaVersion: 1, mnemonic: '测试拼写提示', example: `We use ${source.word}.`, translation: '测试释义', options: ['测试释义', '别的释义一', '别的释义二', '别的释义三'], correctIndex: 0, source: 'isolated fixture' } } })
      await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: entry.id } })
      entries.push(entry)
    }
    let service = new VocabularyLearningService(prisma as any, {} as any)
    let current: any = await service.startRound(learner.id, testScope)
    assert.equal(current.prompt, 'right now')
    assert.equal(current.unitTotal, 58)
    const firstFiveInputs: { taskId: string; entryId: string; answer: string; verdict: string }[] = []
    for (const expected of ['right now', 'ride', 'moment', 'at the moment', 'work on']) {
      assert.equal(current.prompt, expected)
      const answer = expected === 'right now' ? String(current.options.indexOf('测试释义')) : '[查看答案]'
      const verdict = expected === 'right now' ? 'correct' : 'revealed'
      firstFiveInputs.push({ taskId: current.taskId, entryId: current.entryId, answer, verdict })
      const result: any = expected === 'right now'
        ? await service.answer(learner.id, current.taskId, current.direction, answer)
        : await service.revealRoundTask(learner.id, current.taskId)
      assert.equal(result.verdict, verdict)
      current = await service.advanceRoundTask(learner.id, current.taskId)
    }
    assert.equal(current.prompt, 'hold')
    assert.equal(current.unitPosition, 6)
    await service.pause(learner.id, testScope)
    service = new VocabularyLearningService(prisma as any, {} as any)
    assert.equal((await service.next(learner.id, testScope, current.roundId) as any).paused, true)
    await service.resume(learner.id, testScope)
    const legacySnapshot = async () => ({
      round: await prisma.vocabularyLearningRound.findUnique({ where: { id: current.roundId } }),
      contents: await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: current.roundId }, orderBy: { id: 'asc' } }),
      attempts: await prisma.vocabularyAttempt.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
    })
    const preserved = await legacySnapshot()
    assert.equal(preserved.round?.sourceHash, grade7UpperOrderedVocabulary.sourceHash)
    // One submitted answer and four reveals are five immutable first-attempt records.
    assert.equal(preserved.attempts.length, 5)
    assert.equal(new Set(preserved.attempts.map(attempt => attempt.id)).size, 5)
    for (const input of firstFiveInputs) {
      const attempt = preserved.attempts.find(item => item.entryId === input.entryId)!
      assert.ok(attempt)
      const evidence = attempt.evidence as any
      assert.deepEqual({ entryId: attempt.entryId, answer: attempt.answer, verdict: attempt.verdict, direction: attempt.direction, isRetry: attempt.isRetry, taskId: evidence.taskId, contentVersion: evidence.contentVersion, answerExposed: evidence.answerExposed }, { ...input, direction: 'english_to_chinese', isRetry: false, contentVersion: input.entryId, answerExposed: input.verdict === 'revealed' })
      const state = await prisma.vocabularyLearningState.findUniqueOrThrow({ where: { learnerId_entryId: { learnerId: learner.id, entryId: input.entryId } } })
      assert.equal(state.firstDirectionDone, input.verdict === 'correct')
      assert.equal(state.reverseDirectionDone, false)
      const directionState = await prisma.vocabularyDirectionState.findUniqueOrThrow({ where: { learnerId_entryId_direction: { learnerId: learner.id, entryId: input.entryId, direction: 'english_to_chinese' } } })
      assert.equal(directionState.correctStreak, input.verdict === 'correct' ? 1 : 0)
      assert.equal(directionState.lastOutcome, input.verdict === 'correct' ? 'independent' : 'explained')
    }
    const compatible: any = await service.next(learner.id, testScope, current.roundId)
    assert.equal(compatible.entryId, entries[5].id)
    assert.equal(compatible.sourceOrder.sourceHash, grade7UpperOrderedVocabulary.sourceHash)
    assert.notEqual(compatible.reason, 'source_changed')
    assert.deepEqual(await legacySnapshot(), preserved)
    const changed = JSON.parse(JSON.stringify(grade7UpperOrderedVocabulary))
    changed.units[0].entries[0].word += ' changed'
    const changedHash = orderedVocabularySourceHash(changed)
    assert.notEqual(changedHash, grade7UpperOrderedVocabulary.sourceHash)
    // A changed loaded catalog, with the same real transaction lock as public next.
    const blocked: any = await prisma.$transaction(async tx => {
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(650, $1::int)::text', learner.id)
      const changedService: any = new VocabularyLearningService(tx as any, {} as any)
      changedService.orderedBook = () => ({ ...changed, sourceHash: changedHash })
      return changedService.nextForLearner(learner.id, testScope, current.roundId)
    })
    assert.equal(blocked.status, 'content_pending')
    assert.equal(blocked.reason, 'source_changed')
    assert.equal(blocked.recoverRoundId, current.roundId)
    assert.deepEqual(await legacySnapshot(), preserved)
    const draft: any = await service.createRevision(learner.id, entries[5].id)
    await service.publish(learner.id, draft.id, 'isolated fixture revision')
    current = await service.startRound(learner.id, testScope)
    assert.equal(current.prompt, 'hold')
    assert.equal(current.entryId, entries[5].id)
    assert.equal(current.sourceOrder.sourceHash, '19af6fe9189e859eca13be1c57ffa427f1dbc5ac51995e366a492524c45c6513')
    while (current.status === 'ready') {
      if (current.unitPosition === 58) {
        const result: any = await service.answer(learner.id, current.taskId, current.direction, String(current.options.indexOf('测试释义')))
        assert.equal(result.verdict, 'correct')
        const beforeAdvance: any[] = await service.listPublishedScopes(learner.id)
        const unfinished = beforeAdvance.find(item => item.grade === '七年级' && item.edition === testScope.edition)
        assert.equal(unfinished.lessons[0].completed, false)
        assert.equal(unfinished.lessons[1].locked, true)
        const beforePlan: any = await service.planForLearner(learner.id, testScope)
        assert.notEqual(beforePlan.firstStudyComplete, true)
        const pending: any = await service.next(learner.id, testScope, current.roundId)
        assert.equal(pending.taskId, current.taskId)
        assert.equal(pending.progress.orderedCompletedWordCount, 57)
        const lastTask = await prisma.vocabularyLearningRoundTask.findUniqueOrThrow({ where: { id: current.taskId } })
        const unfinishedRound = await prisma.vocabularyLearningRound.findUniqueOrThrow({ where: { id: current.roundId } })
        assert.equal(lastTask.status, 'answered')
        assert.equal(lastTask.completedAt, null)
        assert.equal(unfinishedRound.status, 'active')
        assert.equal(unfinishedRound.completedAt, null)
        assert.equal(await prisma.vocabularyLearningRoundTask.count({ where: { roundId: current.roundId, status: 'advanced' } }), 57)
        const lastState = await prisma.vocabularyLearningState.findUniqueOrThrow({ where: { learnerId_entryId: { learnerId: learner.id, entryId: current.entryId } } })
        assert.equal(lastState.firstDirectionDone, true)
        assert.equal(lastState.reverseDirectionDone, false)
      } else await service.revealRoundTask(learner.id, current.taskId)
      current = await service.advanceRoundTask(learner.id, current.taskId)
    }
    assert.equal(current.status, 'round_complete')
    assert.equal(current.lessonFirstStudyComplete, true)
    assert.equal(current.firstStudyComplete, true)
    assert.equal(current.nextUnitCode, 'UNIT-2')
    assert.equal(current.nextUnitStatus, 'content_pending')
    const firstStudyStates = await prisma.vocabularyLearningState.findMany({ where: { learnerId: learner.id } })
    assert.equal(firstStudyStates.length, 58)
    assert.equal(firstStudyStates.filter(state => state.firstDirectionDone).length, 2)
    assert.equal(firstStudyStates.every(state => !state.reverseDirectionDone), true)
    assert.equal(await prisma.vocabularyDirectionState.count({ where: { learnerId: learner.id, direction: 'chinese_to_english' } }), 0)
    const finalAttempts = await prisma.vocabularyAttempt.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } })
    assert.equal(finalAttempts.length, 58)
    assert.equal(finalAttempts.filter(attempt => attempt.verdict === 'correct').length, 2)
    assert.equal(finalAttempts.filter(attempt => attempt.verdict === 'revealed').length, 56)
    assert.equal(finalAttempts.every(attempt => attempt.direction === 'english_to_chinese' && !attempt.isRetry), true)
    assert.deepEqual(finalAttempts.filter(attempt => preserved.attempts.some(prior => prior.id === attempt.id)), preserved.attempts)
    const scopes: any[] = await service.listPublishedScopes(learner.id)
    const book = scopes.find(item => item.grade === '七年级' && item.edition === testScope.edition)
    assert.equal(book.lessons[0].completed, true)
    assert.equal(book.lessons[1].locked, false)
    assert.equal(book.lessons[1].contentPending, true)
    const nextUnit: any = await service.planForLearner(learner.id, { ...testScope, unitCode: 'UNIT-2' })
    assert.equal(nextUnit.status, 'content_pending')
  } finally {
    if (learnerId) await prisma.user.delete({ where: { id: learnerId } })
    if (wordIds.length) {
      await prisma.vocabularyWord.updateMany({ where: { id: { in: wordIds } }, data: { currentEntryId: null } })
      await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
      await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
    }
    await prisma.$disconnect()
  }
})

databaseTest('真实 PostgreSQL：历史 NULL 词序轮次保留 mixed 及冻结版本，乱序关系不改变第六词', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), testScope = { ...scope, edition: `历史原序验收-${suffix.slice(0, 12)}` }
  let learnerId: number | undefined
  const wordIds: string[] = []
  try {
    const learner = await prisma.user.create({ data: { username: `legacy-order-${suffix}`, password: 'test-only', name: '历史原序数据库验收' } })
    learnerId = learner.id
    const entries: any[] = []
    for (const [index, word] of ['apple', 'book', 'cat', 'dog', 'egg', 'fish', 'goat'].entries()) {
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`${suffix}:${word}`).digest('hex'), ...testScope, word } })
      wordIds.push(identity.id)
      entries.push(await prisma.vocabularyEntry.create({ data: { ...testScope, wordId: identity.id, word, partOfSpeech: 'test', unitTitle: '旧第一课时', sortOrder: index + 1, meaning: '测试释义', example: word, phonetic: '/test/', wordAudioRef: '/uploads/test/legacy.mp3', status: 'published', isCurrent: true, sourceNote: 'isolated legacy fixture', contentHash: createHash('sha256').update(`${suffix}:entry:${word}`).digest('hex') } }))
    }
    const round = await prisma.vocabularyLearningRound.create({ data: { learnerId: learner.id, ...testScope, contents: { create: [entries[6], entries[5], ...entries.slice(0, 5).reverse()].map(entry => ({ wordId: entry.wordId, entryId: entry.id })) }, tasks: { create: entries.slice(0, 5).map((entry, index) => ({ entryId: entry.id, direction: 'english_to_chinese', kind: 'new', position: index + 1, status: 'advanced', completedAt: new Date() })) } } })
    const service = new VocabularyLearningService(prisma as any, {} as any)
    const conflict: any = await service.planForLearner(learner.id, { ...testScope, learningMode: 'review' })
    assert.equal(conflict.status, 'existing_round')
    assert.equal(conflict.activeRound.learningMode, 'mixed')
    const continued: any = await service.startRound(learner.id, testScope)
    assert.equal(continued.prompt, 'fish')
    assert.equal(continued.learningMode, 'mixed')
    assert.equal(continued.roundId, round.id)
    await service.pause(learner.id, testScope)
    await service.resume(learner.id, testScope)
    const refreshed: any = await new VocabularyLearningService(prisma as any, {} as any).next(learner.id, testScope, round.id)
    assert.equal(refreshed.prompt, 'fish')
  } finally {
    if (learnerId) await prisma.user.delete({ where: { id: learnerId } })
    if (wordIds.length) {
      await prisma.vocabularyWord.updateMany({ where: { id: { in: wordIds } }, data: { currentEntryId: null } })
      await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
      await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
    }
    await prisma.$disconnect()
  }
})

databaseTest('真实 PostgreSQL：原序失效修订后显式恢复，保留历史且并发不重复建轮', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), testScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  let learnerId: number | undefined
  let invalidationId: string | undefined
  const wordIds: string[] = []
  try {
    const learner = await prisma.user.create({ data: { username: `recovery-${suffix}`, password: 'test-only', name: '原序恢复隔离验收' } })
    learnerId = learner.id
    const entries: any[] = []
    for (const source of grade7UpperOrderedVocabulary.units[0].entries) {
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`${suffix}:${source.sourceEntryKey}`).digest('hex'), ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', word: source.word } })
      wordIds.push(identity.id)
      const entry = await prisma.vocabularyEntry.create({ data: { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', unitTitle: 'Unit 1 Here and Now', wordId: identity.id, word: source.word, partOfSpeech: 'test', meaning: '测试释义', example: `We use ${source.word}.`, phonetic: '/test/', wordAudioRef: '/uploads/test/recovery.mp3', sortOrder: source.position, status: 'published', isCurrent: true, publishedAt: new Date(), sourceNote: 'isolated recovery fixture', contentHash: createHash('sha256').update(`${suffix}:${source.word}`).digest('hex'), studyContent: { schemaVersion: 1, mnemonic: '测试拼写提示', example: `We use ${source.word}.`, translation: '测试释义', options: ['测试释义', '别的释义一', '别的释义二', '别的释义三'], correctIndex: 0, source: 'isolated fixture' } } })
      await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: entry.id } })
      entries.push(entry)
    }
    let service = new VocabularyLearningService(prisma as any, {} as any)
    const first: any = await service.startRound(learner.id, testScope)
    await service.revealRoundTask(learner.id, first.taskId)
    const second: any = await service.advanceRoundTask(learner.id, first.taskId)
    const invalidation = await service.invalidateContent(learner.id, { entryId: second.entryId, direction: 'english_to_chinese', reason: '隔离夹具词义修订', idempotencyKey: `invalidate:${suffix}` })
    invalidationId = invalidation.invalidationId
    await service.pause(learner.id, testScope, first.roundId)
    const attemptCount = await prisma.vocabularyAttempt.count({ where: { learnerId: learner.id } })
    const frozen = await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: first.roundId }, orderBy: { position: 'asc' } })
    const blocked: any = await (service.startRound as any)(learner.id, testScope, 5, true, first.roundId)
    assert.equal(blocked.status, 'content_pending')
    assert.equal((await prisma.vocabularyLearningRound.findUniqueOrThrow({ where: { id: first.roundId } })).status, 'active')
    const draft: any = await service.createRevision(learner.id, second.entryId)
    await service.publish(learner.id, draft.id, '隔离夹具人工复核修订')
    service = new VocabularyLearningService(prisma as any, {} as any)
    const [recovered, duplicate]: any[] = await Promise.all([
      (service.startRound as any)(learner.id, testScope, 5, true, first.roundId),
      (service.startRound as any)(learner.id, testScope, 5, true, first.roundId),
    ])
    assert.equal(recovered.status, 'ready')
    assert.equal(recovered.entryId, draft.id)
    assert.equal(recovered.unitPosition, 2)
    assert.equal(recovered.progress.orderedCompletedWordCount, 1)
    assert.notEqual(recovered.roundId, first.roundId)
    assert.equal(duplicate.roundId, recovered.roundId)
    const old = await prisma.vocabularyLearningRound.findUniqueOrThrow({ where: { id: first.roundId } })
    assert.equal(old.status, 'invalidated')
    assert.equal(old.completedAt, null)
    assert.deepEqual(await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: first.roundId }, orderBy: { position: 'asc' } }), frozen)
    assert.equal(await prisma.vocabularyAttempt.count({ where: { learnerId: learner.id } }), attemptCount)
    assert.equal(await prisma.vocabularyLearningRound.count({ where: { learnerId: learner.id, status: 'active' } }), 1)
    const task = await prisma.vocabularyLearningRoundTask.findUniqueOrThrow({ where: { id: recovered.taskId } })
    assert.equal((task.reviewData as any).recoveredFromRoundId, first.roundId)
    assert.equal(await prisma.vocabularyLearningRoundTask.count({ where: { roundId: recovered.roundId, entryId: entries[0].id } }), 0)
    await service.pause(learner.id, testScope, recovered.roundId)
    assert.equal((await new VocabularyLearningService(prisma as any, {} as any).next(learner.id, testScope, recovered.roundId) as any).paused, true)
    const pausedSessions = await prisma.vocabularyStudySession.findMany({ where: { learnerId: learner.id, roundId: recovered.roundId }, orderBy: { id: 'asc' } })
    const lateRecovery: any = await service.startRound(learner.id, testScope, 5, true, first.roundId)
    assert.equal(lateRecovery.roundId, recovered.roundId)
    assert.equal(lateRecovery.paused, true)
    assert.deepEqual(await prisma.vocabularyStudySession.findMany({ where: { learnerId: learner.id, roundId: recovered.roundId }, orderBy: { id: 'asc' } }), pausedSessions)
    assert.equal(await prisma.vocabularyStudySession.count({ where: { learnerId: learner.id, roundId: recovered.roundId, status: 'active' } }), 0)
    await service.resume(learner.id, testScope, recovered.roundId)
    assert.equal((await service.next(learner.id, testScope, recovered.roundId) as any).entryId, draft.id)
    assert.equal(await prisma.vocabularyContentInvalidation.count({ where: { entryId: second.entryId } }), 1)
  } finally {
    if (invalidationId) await prisma.vocabularyContentInvalidation.deleteMany({ where: { id: invalidationId } })
    if (learnerId) await prisma.user.delete({ where: { id: learnerId } })
    if (wordIds.length) {
      await prisma.vocabularyWord.updateMany({ where: { id: { in: wordIds } }, data: { currentEntryId: null } })
      await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
      await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
    }
    await prisma.$disconnect()
  }
})

databaseTest('真实 PostgreSQL：显式复习冻结已学版本，到期及隔日反向队列不混入或追加新词', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), testScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'review' as const }
  let learnerId: number | undefined
  const wordIds: string[] = []
  // Synthetic scheduling prerequisites, not elapsed wall time or production history.
  const past = new Date(Date.now() - 2 * 86400_000), future = new Date(Date.now() + 7 * 86400_000)
  const fixture = [{ word: 'right now', meaning: '现在' }, { word: 'ride', meaning: '骑' }, { word: 'moment', meaning: '片刻' }]
  try {
    const learner = await prisma.user.create({ data: { username: `review-${suffix}`, password: 'test-only', name: '独立复习隔离验收' } })
    learnerId = learner.id
    const entries: any[] = []
    for (const [index, item] of fixture.entries()) {
      const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`${suffix}:${item.word}`).digest('hex'), ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', word: item.word } })
      wordIds.push(identity.id)
      const entry = await prisma.vocabularyEntry.create({ data: { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', unitTitle: 'Unit 1 Here and Now', wordId: identity.id, ...item, sortOrder: index + 1, partOfSpeech: 'test', example: `We use ${item.word}.`, phonetic: '/test/', wordAudioRef: '/uploads/test/review.mp3', status: 'published', isCurrent: true, publishedAt: new Date(), sourceNote: 'isolated review fixture', contentHash: createHash('sha256').update(`${suffix}:entry:${index}`).digest('hex') } })
      await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: entry.id } })
      entries.push(entry)
    }
    for (const [index, entry] of entries.slice(0, 2).entries()) {
      await prisma.vocabularyLearningState.create({ data: { learnerId: learner.id, entryId: entry.id, firstDirectionDone: true, reverseDirectionDone: index === 0, createdAt: past, lastAnsweredAt: past } })
      await prisma.vocabularyDirectionState.create({ data: { learnerId: learner.id, entryId: entry.id, direction: 'english_to_chinese', dueAt: index === 0 ? past : future, lastAnsweredAt: past } })
    }
    const firstFacts = () => prisma.vocabularyLearningState.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' }, select: { id: true, entryId: true, firstDirectionDone: true } })
    const beforeFacts = await firstFacts()
    const service = new VocabularyLearningService(prisma as any, { complete: async () => { throw new Error('No external model in review tests') } } as any)
    const plan: any = await service.planForLearner(learner.id, testScope)
    assert.equal(plan.learningMode, 'review')
    assert.equal(plan.newWordCount, 0)
    assert.equal(plan.dueReviewCount, 2)
    assert.equal(plan.totalTaskCount, 2)
    const first: any = await service.startRound(learner.id, testScope)
    assert.equal(first.learningMode, 'review')
    assert.equal(first.entryId, entries[0].id)
    assert.equal(first.direction, 'english_to_chinese')
    assert.equal(first.options, undefined)
    const queue = () => prisma.vocabularyLearningRoundTask.findMany({ where: { roundId: first.roundId }, orderBy: { position: 'asc' }, select: { id: true, entryId: true, direction: true, kind: true, position: true } })
    const frozenQueue = await queue()
    assert.deepEqual(frozenQueue.map(({ entryId, direction, kind }) => ({ entryId, direction, kind })), [{ entryId: entries[0].id, direction: 'english_to_chinese', kind: 'review' }, { entryId: entries[1].id, direction: 'chinese_to_english', kind: 'review' }])
    const frozenContents = await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: first.roundId }, orderBy: { id: 'asc' } })
    const revision: any = await service.createRevision(learner.id, entries[0].id)
    await service.saveStudyContent(learner.id, revision.id, { schemaVersion: 1, mnemonic: '观察短语 right now', example: entries[0].example, translation: fixture[0].meaning, options: [fixture[0].meaning, '昨天', '明天', '从前'], correctIndex: 0, source: 'isolated reviewed fixture', generationBatch: 'grade7-lujiao-top-v1' })
    await service.publish(learner.id, revision.id, '隔离复习版本冻结验收')
    assert.equal((await prisma.vocabularyWord.findUniqueOrThrow({ where: { id: entries[0].wordId } })).currentEntryId, revision.id)
    const refreshed: any = await new VocabularyLearningService(prisma as any, {} as any).next(learner.id, testScope, first.roundId)
    assert.equal(refreshed.taskId, first.taskId)
    assert.equal(refreshed.entryId, entries[0].id)
    assert.equal(refreshed.options, undefined)
    assert.deepEqual(await queue(), frozenQueue)
    assert.deepEqual(await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: first.roundId }, orderBy: { id: 'asc' } }), frozenContents)
    assert.equal((await service.answer(learner.id, first.taskId, first.direction, fixture[0].meaning, false, `review-due:${suffix}`)).verdict, 'correct')
    const reverse: any = await service.advanceRoundTask(learner.id, first.taskId)
    assert.equal(reverse.roundId, first.roundId)
    assert.equal(reverse.entryId, entries[1].id)
    assert.equal(reverse.direction, 'chinese_to_english')
    assert.equal((await service.answer(learner.id, reverse.taskId, reverse.direction, fixture[1].word, false, `review-reverse:${suffix}`)).verdict, 'correct')
    const complete: any = await service.advanceRoundTask(learner.id, reverse.taskId)
    assert.equal(complete.status, 'round_complete')
    assert.equal(complete.learningMode, 'review')
    assert.equal(complete.round.totalTaskCount, 2)
    assert.equal(complete.round.completedTaskCount, 2)
    assert.deepEqual(await queue(), frozenQueue)
    assert.deepEqual(await prisma.vocabularyLearningRoundContent.findMany({ where: { roundId: first.roundId }, orderBy: { id: 'asc' } }), frozenContents)
    assert.deepEqual(await firstFacts(), beforeFacts)
    assert.equal((await prisma.vocabularyLearningState.findUniqueOrThrow({ where: { learnerId_entryId: { learnerId: learner.id, entryId: entries[1].id } } })).reverseDirectionDone, true)
    assert.equal(await prisma.vocabularyLearningState.count({ where: { learnerId: learner.id, entryId: entries[2].id } }), 0)
    assert.equal(await prisma.vocabularyLearningRoundTask.count({ where: { round: { learnerId: learner.id }, kind: 'new' } }), 0)
    assert.equal(await prisma.vocabularyAttempt.count({ where: { learnerId: learner.id } }), 2)
    const attempts = await prisma.vocabularyAttempt.findMany({ where: { learnerId: learner.id } })
    assert.deepEqual(entries.slice(0, 2).map(entry => {
      const attempt = attempts.find(item => item.entryId === entry.id)!
      return { entryId: attempt.entryId, answer: attempt.answer }
    }), [{ entryId: entries[0].id, answer: fixture[0].meaning }, { entryId: entries[1].id, answer: fixture[1].word }])
    assert.equal((await service.next(learner.id, testScope, first.roundId) as any).status, 'not_started')
    assert.equal((await service.planForLearner(learner.id, testScope) as any).status, 'complete')
    assert.equal(await prisma.vocabularyLearningRound.count({ where: { learnerId: learner.id } }), 1)
  } finally {
    if (learnerId) await prisma.user.delete({ where: { id: learnerId } })
    if (wordIds.length) {
      await prisma.vocabularyWord.updateMany({ where: { id: { in: wordIds } }, data: { currentEntryId: null } })
      await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
      await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
    }
    await prisma.$disconnect()
  }
})

databaseTest('真实 PostgreSQL：管理员精确查找可读取最近两百条之外的旧词条，隔离范围并拒绝非法条件', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID(), targetScope = { grade: '查找验收年级', edition: suffix, volume: '上册', unitCode: 'UNIT-1' }
  const now = new Date()
  // This old timestamp only exercises list pagination in an isolated synthetic fixture.
  const fixture = [
    { ...targetScope, word: 'hold', createdAt: new Date(0) },
    { ...targetScope, grade: '另一验收年级', word: 'hold', createdAt: now },
    { ...targetScope, edition: `${suffix}-other`, word: 'hold', createdAt: now },
    { ...targetScope, volume: '下册', word: 'hold', createdAt: now },
    { ...targetScope, unitCode: 'UNIT-2', word: 'hold', createdAt: now },
    { ...targetScope, word: 'now', createdAt: now },
    { ...targetScope, word: 'right now', createdAt: now },
    ...Array.from({ length: 200 }, (_, index) => ({ ...targetScope, word: `query-fixture-${index}`, createdAt: now })),
  ].map(row => ({ ...row, id: randomUUID(), wordId: randomUUID() }))
  const wordIds = fixture.map(row => row.wordId)
  try {
    await prisma.vocabularyWord.createMany({ data: fixture.map(({ grade, edition, volume, unitCode, word, wordId }) => ({ id: wordId, grade, edition, volume, unitCode, word, identityKey: createHash('sha256').update(wordId).digest('hex') })) })
    await prisma.vocabularyEntry.createMany({ data: fixture.map(({ wordId, ...row }, index) => ({ ...row, wordId, unitTitle: '查找验收单元', sortOrder: index, partOfSpeech: 'test', meaning: '列表查找合成占位', example: 'Query fixture only.', sourceNote: 'isolated admin query fixture', status: index === 0 ? 'published' : 'draft', contentHash: createHash('sha256').update(`${suffix}:${index}`).digest('hex') })) })
    const service = new VocabularyLearningService(prisma as any, {} as any)
    const defaults: any[] = await service.listAdminEntries()
    assert.equal(defaults.length, 200)
    assert.equal(defaults.some(entry => entry.id === fixture[0].id), false)
    const exact: any[] = await service.listAdminEntries(undefined, { ...targetScope, word: 'hold' })
    assert.deepEqual(exact.map(entry => entry.id), [fixture[0].id])
    assert.deepEqual((await service.listAdminEntries('published', { ...targetScope, word: 'hold' })).map(entry => entry.id), [fixture[0].id])
    assert.deepEqual((await service.listAdminEntries('draft', { ...targetScope, word: 'hold' })).map(entry => entry.id), [])
    assert.deepEqual((await service.listAdminEntries(undefined, { ...targetScope, word: 'now' })).map(entry => entry.id), [fixture[5].id])
    assert.deepEqual((await service.listAdminEntries(undefined, { ...targetScope, word: 'right now' })).map(entry => entry.id), [fixture[6].id])
    for (const key of ['grade', 'edition', 'volume', 'unitCode', 'word']) {
      await assert.rejects(() => service.listAdminEntries(undefined, { ...targetScope, word: 'hold', [key]: ['hold'] } as any), /查找条件无效/)
      await assert.rejects(() => service.listAdminEntries(undefined, { ...targetScope, word: 'hold', [key]: 'x'.repeat(101) }), /查找条件无效/)
    }
  } finally {
    await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
    await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
    await prisma.$disconnect()
  }
})
