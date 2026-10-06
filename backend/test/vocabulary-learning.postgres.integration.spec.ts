import * as assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { VocabularyLearningService } from '../src/vocabulary/vocabulary-learning.service'
import { grade7UpperOrderedVocabulary } from '../src/vocabulary/source-data/grade7-upper.ordered'
import { orderedVocabularySourceHash } from '../src/vocabulary/ordered-vocabulary-source'

const databaseUrl = process.env.VOCABULARY_LEARNING_TEST_DATABASE_URL || process.env.WRONG_QUESTION_ACCEPTANCE_DATABASE_URL
const databaseTest = databaseUrl ? test : test.skip
const scope = { grade: '七年级', edition: '词汇真实库验收', volume: '上册', unitCode: 'UNIT-1' }

const boundaryEvidence: any[] = []

const invalidationRaceEvidence: any[] = []
function recordInvalidationRaceEvidence(record: any) {
  if (!invalidationRaceEvidence.includes(record)) invalidationRaceEvidence.push(record)
  const path = process.env.VOCABULARY_INVALIDATION_RACE_TEST_EVIDENCE_PATH
  if (!path) return
  for (const item of invalidationRaceEvidence) assert.deepEqual(boundarySourceFiles(), item.executionInputs.candidateSourceFiles, 'Public race execution inputs must remain unchanged across supplemental cases')
  writeFileSync(path, JSON.stringify({ schemaVersion: 1, layer: 'production-service-real-postgresql-synthetic-active-ordered-invalidation-race', snapshotContract: 'Each before/after contains ten fact collections from one read-only RepeatableRead transaction with actual settings readback; no user or credential collection is exported.', records: invalidationRaceEvidence, acceptanceVerdict: null }, null, 2) + '\n')
}
function boundarySourceFiles() {
  return ['src/vocabulary/vocabulary-learning.service.ts', 'test/vocabulary-learning.service.spec.ts', 'test/vocabulary-learning.postgres.integration.spec.ts', 'src/vocabulary/source-data/grade7-upper.ordered.ts'].map(path => {
    const bytes = readFileSync(resolve(__dirname, '..', path))
    return { path: `backend/${path}`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
  })
}
const boundaryExecutionIdentity = process.env.VOCABULARY_LEARNING_TEST_EVIDENCE_PATH ? (() => {
  const head = process.env.VOCABULARY_LEARNING_TEST_GIT_HEAD, tree = process.env.VOCABULARY_LEARNING_TEST_GIT_TREE, dirty = process.env.VOCABULARY_LEARNING_TEST_GIT_DIRTY
  if (!/^[a-f0-9]{40}$/.test(head || '') || !/^[a-f0-9]{40}$/.test(tree || '') || !['true', 'false'].includes(dirty || '')) throw new Error('Boundary evidence requires root-supplied public Git head, tree and dirty identity')
  return { capturedBeforeCasesAt: new Date().toISOString(), git: { head, tree, dirty: dirty === 'true', suppliedBy: 'root-runner', independentlyVerifiedByTest: false }, sourceFiles: boundarySourceFiles() }
})() : null
function recordBoundaryEvidence(record: any) {
  if (!process.env.VOCABULARY_LEARNING_TEST_EVIDENCE_PATH) return
  assert.deepEqual(boundarySourceFiles(), boundaryExecutionIdentity!.sourceFiles, 'Public execution inputs must not change while boundary cases run')
  boundaryEvidence.push(record)
  writeFileSync(process.env.VOCABULARY_LEARNING_TEST_EVIDENCE_PATH, `${JSON.stringify({ schemaVersion: 2, layer: 'production-service-real-postgresql-synthetic-prerequisites', executionIdentity: boundaryExecutionIdentity, snapshotContract: 'Ten fact collections are read in one read-only RepeatableRead transaction after related test writes have stopped or completed; snapshotReadback is queried from that same transaction.', source: grade7UpperOrderedVocabulary, records: boundaryEvidence }, null, 2)}\n`)
}

async function orderedBoundaryFixture(prisma: PrismaClient, label: string) {
  const suffix = randomUUID(), testScope = { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', learningMode: 'ordered' as const }
  const learner = await prisma.user.create({ data: { username: `${label.slice(0, 10)}-${suffix}`, password: 'test-only', name: '原序边界隔离验收' } })
  const wordIds: string[] = [], entries: any[] = []
  for (const source of grade7UpperOrderedVocabulary.units[0].entries) {
    const identity = await prisma.vocabularyWord.create({ data: { identityKey: createHash('sha256').update(`${suffix}:${source.sourceEntryKey}`).digest('hex'), ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', word: source.word } })
    wordIds.push(identity.id)
    const entry = await prisma.vocabularyEntry.create({ data: { ...grade7UpperOrderedVocabulary.scope, unitCode: 'UNIT-1', unitTitle: 'Unit 1 Here and Now', wordId: identity.id, word: source.word, partOfSpeech: 'test', meaning: '测试释义', phonetic: '/test/', wordAudioRef: '/uploads/test/boundary.mp3', example: `We use ${source.word}.`, sortOrder: source.position, status: 'published', isCurrent: true, publishedAt: new Date(), sourceNote: 'isolated boundary fixture', contentHash: createHash('sha256').update(`${suffix}:${source.word}`).digest('hex'), studyContent: { schemaVersion: 1, mnemonic: '测试拼写提示', example: `We use ${source.word}.`, translation: '测试释义', options: ['测试释义', '别的释义一', '别的释义二', '别的释义三'], correctIndex: 0, source: 'isolated reviewed fixture' } } })
    await prisma.vocabularyWord.update({ where: { id: identity.id }, data: { currentEntryId: entry.id } })
    entries.push(entry)
  }
  const service = new VocabularyLearningService(prisma as any, {} as any)
  const facts = async () => prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')
    const [snapshotReadback]: any[] = await tx.$queryRawUnsafe("SELECT current_setting('transaction_isolation') AS isolation, current_setting('transaction_read_only') AS \"readOnly\"")
    assert.deepEqual(snapshotReadback, { isolation: 'repeatable read', readOnly: 'on' })
    return {
      snapshotReadback,
      rounds: await tx.vocabularyLearningRound.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
      contents: await tx.vocabularyLearningRoundContent.findMany({ where: { round: { learnerId: learner.id } }, orderBy: { id: 'asc' } }),
      tasks: await tx.vocabularyLearningRoundTask.findMany({ where: { round: { learnerId: learner.id } }, orderBy: { id: 'asc' } }),
      sessions: await tx.vocabularyStudySession.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
      attempts: await tx.vocabularyAttempt.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
      states: await tx.vocabularyLearningState.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
      directions: await tx.vocabularyDirectionState.findMany({ where: { learnerId: learner.id }, orderBy: { id: 'asc' } }),
      words: await tx.vocabularyWord.findMany({ where: { id: { in: wordIds } }, orderBy: { id: 'asc' } }),
      entries: await tx.vocabularyEntry.findMany({ where: { wordId: { in: wordIds } }, orderBy: { id: 'asc' } }),
      invalidations: await tx.vocabularyContentInvalidation.findMany({ where: { entry: { wordId: { in: wordIds } } }, orderBy: { id: 'asc' } }),
    }
  }, { isolationLevel: 'RepeatableRead' })
  const cleanup = async () => {
    await prisma.vocabularyContentInvalidation.deleteMany({ where: { entry: { wordId: { in: wordIds } } } })
    await prisma.user.delete({ where: { id: learner.id } })
    await prisma.vocabularyWord.updateMany({ where: { id: { in: wordIds } }, data: { currentEntryId: null } })
    await prisma.vocabularyEntry.deleteMany({ where: { wordId: { in: wordIds } } })
    await prisma.vocabularyWord.deleteMany({ where: { id: { in: wordIds } } })
  }
  return { learner, entries, service, testScope, facts, cleanup }
}

function boundarySignal<T = void>() {
  let resolveSignal!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>(resolve => { resolveSignal = resolve })
  return { promise, resolve: resolveSignal }
}

// These observers delegate every query and transaction to real Prisma/PostgreSQL.
// They pause only after a real read, or announce a real advisory-lock request.
function observeBoundaryPrisma(prisma: any, hooks: { roundRead?: (round: any) => Promise<void>; lockRequested?: (pid: number) => void }): any {
  return new Proxy(prisma, { get(target, key) {
    if (key === '$transaction') return (work: any, options: any) => target.$transaction((tx: any) => work(observeBoundaryPrisma(tx, hooks)), options)
    if (key === '$queryRawUnsafe') return async (query: string, ...parameters: any[]) => {
      if (hooks.lockRequested && query.includes('pg_advisory_xact_lock(650,')) {
        const [{ pid }] = await target.$queryRawUnsafe('SELECT pg_backend_pid() AS pid')
        hooks.lockRequested(pid)
      }
      return target.$queryRawUnsafe(query, ...parameters)
    }
    if (key === 'vocabularyLearningRound' && hooks.roundRead) return new Proxy(target[key], { get(delegate, method) {
      if (method === 'findFirst') return async (input: any) => { const round = await delegate.findFirst(input); await hooks.roundRead!(round); return round }
      const value = delegate[method]
      return typeof value === 'function' ? value.bind(delegate) : value
    } })
    const value = target[key]
    return typeof value === 'function' ? value.bind(target) : value
  } })
}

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

databaseTest('真实 PostgreSQL：旧题在整轮失效后拒绝输入作答订正和答案，完整事实不变', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const fixture = await orderedBoundaryFixture(prisma, 'blocked-writes')
  try {
    const { learner, service, testScope, entries, facts } = fixture
    const first: any = await service.startRound(learner.id, testScope)
    const correct = String(first.options.indexOf('测试释义'))
    await service.saveTaskInput(learner.id, first.taskId, { draft: correct })
    await service.saveTaskInput(learner.id, first.taskId, { hint: true })
    const invalidation = await service.invalidateContent(learner.id, { entryId: entries[30].id, direction: 'english_to_chinese', reason: '后续冻结词待复核', idempotencyKey: `write-block:${learner.id}` })
    const before = await facts()
    const rejected: any[] = []
    for (const [name, write] of [
      ['draft', () => service.saveTaskInput(learner.id, first.taskId, { draft: 'late input' })],
      ['hint', () => service.saveTaskInput(learner.id, first.taskId, { hint: true })],
      ['diagnostic', () => service.saveTaskInput(learner.id, first.taskId, { diagnostic: '0' })],
      ['answer', () => service.answer(learner.id, first.taskId, first.direction, correct, false, 'blocked-first')],
      ['retry', () => service.answer(learner.id, first.taskId, first.direction, correct, true, 'blocked-retry')],
      ['reveal', () => service.revealRoundTask(learner.id, first.taskId)],
    ] as const) {
      let response: any
      try { response = { returned: await write() } } catch (cause: any) { response = { rejected: cause.message, status: cause.getStatus?.() } }
      const after = await facts()
      rejected.push({ name, response, after })
      recordBoundaryEvidence({ case: `whole-round-write/${name}`, learnerId: learner.id, scope: testScope, card: first, invalidation, before, response, after })
      assert.equal(response.status, 400, `${name} must reject the blocked card`)
      assert.match(response.rejected, /内容有误|词序.*变更/)
      assert.deepEqual(after, before, `${name} must preserve all facts and session timestamps`)
    }
    assert.equal(rejected.length, 6)
  } finally { await fixture.cleanup(); await prisma.$disconnect() }
})

databaseTest('真实 PostgreSQL：resume 与失效恢复交错不能中断后继或复活旧轮会话', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const fixture = await orderedBoundaryFixture(prisma, 'resume-recover')
  const readOld = boundarySignal(), releaseOld = boundarySignal(), recoveryLock = boundarySignal<number>()
  let heldRead = false, recoveryDone = false, lockWaitObserved = false
  let recoveryResult: any, recoveryError: any, resumeResult: any, resumeError: any
  let oldReadCapturedAt: string | undefined, releaseOldCalledAt: string | undefined, resumeSettledAt: string | undefined, recoverySettledAt: string | undefined
  const lockObservations: { queryStartedAt: string; queryCompletedAt: string; blockers: number[]; recoveryDoneBeforeQuery: boolean; recoveryDoneAfterQuery: boolean }[] = []
  let recoveryPromise: Promise<any> | undefined, resumePromise: Promise<any> | undefined
  try {
    const { learner, service, testScope, entries, facts } = fixture
    const first: any = await service.startRound(learner.id, testScope)
    await service.saveTaskInput(learner.id, first.taskId, { draft: String(first.options.indexOf('测试释义')) })
    await service.pause(learner.id, testScope, first.roundId)
    const invalidation = await service.invalidateContent(learner.id, { entryId: entries[30].id, direction: 'english_to_chinese', reason: '并发边界后续词修订', idempotencyKey: `resume-recovery:${learner.id}` })
    const revision: any = await service.createRevision(learner.id, entries[30].id)
    await service.publish(learner.id, revision.id, '隔离并发边界复核')
    const before = await facts()
    const observedResume = new VocabularyLearningService(observeBoundaryPrisma(prisma, { roundRead: async round => {
      if (!heldRead && round?.id === first.roundId) { heldRead = true; oldReadCapturedAt = new Date().toISOString(); readOld.resolve(); await releaseOld.promise }
    } }), {} as any)
    const observedRecovery = new VocabularyLearningService(observeBoundaryPrisma(prisma, { lockRequested: pid => recoveryLock.resolve(pid) }), {} as any)
    resumePromise = observedResume.resume(learner.id, testScope, first.roundId).then(result => { resumeResult = result; resumeSettledAt = new Date().toISOString() }, cause => { resumeError = cause; resumeSettledAt = new Date().toISOString() })
    await readOld.promise
    recoveryPromise = observedRecovery.startRound(learner.id, testScope, 5, true, first.roundId).then(result => { recoveryResult = result; recoveryDone = true; recoverySettledAt = new Date().toISOString() }, cause => { recoveryError = cause; recoveryDone = true; recoverySettledAt = new Date().toISOString() })
    const recoveryPid = await recoveryLock.promise
    // Release on a database-observed lock wait or real recovery completion, never a guessed sleep.
    const deadline = Date.now() + 10000
    while (!recoveryDone && !lockWaitObserved) {
      const queryStartedAt = new Date().toISOString(), recoveryDoneBeforeQuery = recoveryDone
      const [{ blockers }]: any[] = await prisma.$queryRawUnsafe('SELECT pg_blocking_pids($1::int) AS blockers', recoveryPid)
      lockObservations.push({ queryStartedAt, queryCompletedAt: new Date().toISOString(), blockers: [...blockers], recoveryDoneBeforeQuery, recoveryDoneAfterQuery: recoveryDone })
      lockWaitObserved = blockers.length > 0
      if (!recoveryDone && !lockWaitObserved && Date.now() > deadline) throw new Error('Neither a learner-lock wait nor recovery completion was observed')
    }
    const protectedAfterRecovery = recoveryDone && !recoveryError ? await facts() : null
    releaseOldCalledAt = new Date().toISOString()
    releaseOld.resolve()
    await Promise.all([resumePromise, recoveryPromise])
    assert.equal(recoveryError, undefined)
    const after = await facts()
    recordBoundaryEvidence({ case: 'resume-recover-barrier', learnerId: learner.id, scope: testScope, first, invalidation, revisionId: revision.id, before, lockWaitObserved, recoveryPid, barrierTiming: { oldReadCapturedAt, lockObservations, releaseOldCalledAt, resumeSettledAt, recoverySettledAt, releaseDescription: 'First release of the held old-round read; finally repeats resolve only for cleanup.' }, recoveryResult, resumeResult, resumeError: resumeError ? { message: resumeError.message, status: resumeError.getStatus?.() } : null, protectedAfterRecovery, after })
    assert.equal(recoveryResult.status, 'ready')
    assert.notEqual(recoveryResult.roundId, first.roundId)
    assert.equal(after.rounds.find(round => round.id === first.roundId)?.status, 'invalidated')
    assert.equal(after.rounds.find(round => round.id === first.roundId)?.completedAt, null)
    assert.equal(after.sessions.filter(session => session.roundId === first.roundId && session.status === 'active').length, 0, 'Old resume must not resurrect O')
    assert.equal(after.sessions.filter(session => session.roundId === recoveryResult.roundId && session.status === 'active').length, 1, 'Old resume must not interrupt N')
    assert.deepEqual(after.attempts, before.attempts)
    assert.deepEqual(after.contents.filter(content => content.roundId === first.roundId), before.contents)
    if (protectedAfterRecovery) assert.deepEqual(after, protectedAfterRecovery, 'A resume released after recovery must change no fact')
    assert.equal(lockWaitObserved, true, 'Recovery must share the learner lock with resume')
    assert.equal(resumeError?.getStatus(), 400, 'An invalidated current unit cannot be resumed')
    await service.pause(learner.id, testScope, recoveryResult.roundId)
    const pausedBeforeLate = await facts()
    let lateResponse: any
    try { lateResponse = { returned: await service.resume(learner.id, testScope, first.roundId) } } catch (cause: any) { lateResponse = { rejected: cause.message, status: cause.getStatus?.() } }
    const pausedAfterLate = await facts()
    recordBoundaryEvidence({ case: 'late-old-resume-paused-successor', learnerId: learner.id, scope: testScope, oldRoundId: first.roundId, newRoundId: recoveryResult.roundId, before: pausedBeforeLate, response: lateResponse, after: pausedAfterLate })
    assert.equal(lateResponse.status, 400)
    assert.deepEqual(pausedAfterLate, pausedBeforeLate)
  } finally {
    releaseOld.resolve()
    await Promise.allSettled([resumePromise, recoveryPromise].filter(Boolean))
    await fixture.cleanup()
    await prisma.$disconnect()
  }
})

databaseTest('真实 PostgreSQL：恢复全部有效推进的活动旧轮返回完成及下一单元，不建空后继', async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const fixture = await orderedBoundaryFixture(prisma, 'completed-recovery')
  try {
    const { learner, service, testScope, facts } = fixture
    let card: any = await service.startRound(learner.id, testScope)
    const oldRoundId = card.roundId, submitted: any[] = []
    while (card.status === 'ready') {
      const answer = String(card.options.indexOf('测试释义'))
      const feedback: any = await service.answer(learner.id, card.taskId, card.direction, answer, false, `completed:${learner.id}:${card.unitPosition}`)
      assert.equal(feedback.verdict, 'correct')
      submitted.push({ taskId: card.taskId, entryId: card.entryId, unitPosition: card.unitPosition, answer, feedback })
      card = await service.advanceRoundTask(learner.id, card.taskId)
    }
    assert.equal(submitted.length, 58)
    assert.equal(card.status, 'round_complete')
    // Explicit synthetic interrupted-finalization prerequisite: all 58 real effective
    // advances exist, but O is still active with an obsolete source identity.
    // The boundary being accepted below is production recover, not this setup write.
    const staleSourceHash = '0'.repeat(64)
    await prisma.vocabularyLearningRound.update({ where: { id: oldRoundId }, data: { status: 'active', completedAt: null, sourceHash: staleSourceHash } })
    const before = await facts()
    const blocked: any = await service.planForLearner(learner.id, testScope)
    assert.equal(blocked.reason, 'source_changed')
    assert.deepEqual(await facts(), before)
    const recovered: any = await service.startRound(learner.id, testScope, 5, true, oldRoundId)
    const after = await facts()
    recordBoundaryEvidence({ case: 'fully-completed-current-unit-recovery', learnerId: learner.id, scope: testScope, syntheticPrerequisite: { kind: 'interrupted-finalization-and-obsolete-source', oldRoundId, status: 'active', completedAt: null, sourceHash: staleSourceHash }, submitted, before, blocked, response: recovered, after })
    assert.equal(recovered.status, 'complete')
    assert.equal(recovered.learningMode, 'ordered')
    assert.equal(recovered.firstStudyComplete, true)
    assert.equal(recovered.nextUnitCode, 'UNIT-2')
    assert.equal(recovered.nextUnitStatus, 'content_pending')
    assert.equal(recovered.sourceOrder.sourceHash, grade7UpperOrderedVocabulary.sourceHash)
    assert.equal(after.rounds.length, 1, 'No successor, including an empty successor, may be created')
    assert.equal(after.rounds[0].id, oldRoundId)
    assert.equal(after.rounds[0].status, 'invalidated')
    assert.equal(after.rounds[0].completedAt, null)
    for (const key of ['contents', 'tasks', 'sessions', 'attempts', 'states', 'directions', 'words', 'entries', 'invalidations'] as const) assert.deepEqual(after[key], before[key], `Recovery must preserve complete ${key}`)
    assert.equal(after.attempts.length, 58)
    assert.equal(after.tasks.filter(task => task.status === 'advanced').length, 58)
    assert.equal(after.states.every(state => state.firstDirectionDone && !state.reverseDirectionDone), true)
  } finally { await fixture.cleanup(); await prisma.$disconnect() }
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


for (const raceCase of [
  { invalidatedWordIndex: 0, name: '真实 PostgreSQL：活动原序作答与管理员同当前词失效共享真实词锁' },
  { invalidatedWordIndex: 30, name: '真实 PostgreSQL：活动原序作答与管理员后续冻结词失效共享真实词锁' },
]) {
  // Both scope variants delegate every read/write to the real service and PostgreSQL.
  // The only execution barrier is immediately before the first real vocabularyAttempt.create.
  databaseTest(raceCase.name, { timeout: 60000 }, async () => {
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    const attemptReached = boundarySignal(), releaseAttempt = boundarySignal(), adminWordLockRequested = boundarySignal<number>()
    let fixture: Awaited<ReturnType<typeof orderedBoundaryFixture>> | undefined
    let answerPromise: Promise<void> | undefined, invalidationPromise: Promise<void> | undefined
    let answerDone = false, invalidationDone = false, heldAttempt = false, released = false
    let answerPid: number | undefined, invalidationPid: number | undefined
    let answerResponse: any, invalidationResponse: any, answerError: any, invalidationError: any
    const sourceFilesBefore = boundarySourceFiles()
    const diagnosticBytes = readFileSync(__filename)
    const evidence: any = {
      schemaVersion: 1,
      layer: 'production-service-real-postgresql-synthetic-active-ordered-invalidation-race',
      case: raceCase.name,
      invalidatedWordIndex: raceCase.invalidatedWordIndex,
      result: { status: 'running' },
      startedAt: new Date().toISOString(),
      executionInputs: {
        candidateSourceFiles: sourceFilesBefore,
        diagnostic: { path: __filename, bytes: diagnosticBytes.length, sha256: createHash('sha256').update(diagnosticBytes).digest('hex') },
        suppliedGitIdentity: null,
        independentlyVerifiedGitIdentity: false,
      },
      snapshotContract: 'Each fact snapshot contains ten collections read in one read-only RepeatableRead transaction, with isolation/read-only settings read back from that transaction. No user or credential collection is exported.',
      barrierContract: 'Hold the first real attempt create before delegation; release only after real invalidation completion or a database-observed ungranted same-word advisory lock blocked by the held answer transaction. No sleep or mocked query result determines release.',
      observations: [],
      acceptanceVerdict: null,
    }
    const writeEvidence = () => {
      assert.deepEqual(boundarySourceFiles(), sourceFilesBefore, 'Candidate public execution inputs must remain unchanged during this diagnostic')
      recordInvalidationRaceEvidence(evidence)
    }
    const errorResponse = (cause: any) => ({ name: cause?.name, message: cause?.message, status: cause?.getStatus?.(), response: cause?.getResponse?.() })
    const release = (description: string) => {
      if (!released) {
        evidence.releaseAttemptCalledAt = new Date().toISOString()
        evidence.releaseDescription = description
        evidence.invalidationDoneBeforeRelease = invalidationDone
        evidence.answerDoneBeforeRelease = answerDone
        released = true
      }
      releaseAttempt.resolve()
    }
    try {
      fixture = await orderedBoundaryFixture(prisma, 'invalidate-race')
      const { learner, service, testScope, entries, facts } = fixture
      const first: any = await service.startRound(learner.id, testScope)
      assert.equal(first.status, 'ready')
      assert.equal(first.direction, 'english_to_chinese')
      assert.equal(first.entryId, entries[0].id)
      const firstEntry = entries.find(entry => entry.id === first.entryId)!
      const invalidatedEntry = entries[raceCase.invalidatedWordIndex]
      assert.ok(invalidatedEntry, 'The requested invalidation target must exist in the real ordered fixture')
      const submittedAnswer = String(first.options.indexOf('测试释义'))
      assert.notEqual(submittedAnswer, '-1', 'Use the actual current card correct option')
      evidence.learnerId = learner.id
      evidence.scope = testScope
      evidence.first = first
      evidence.answerWordId = firstEntry.wordId
      evidence.invalidatedWordId = invalidatedEntry.wordId
      evidence.invalidatedEntryId = invalidatedEntry.id
      evidence.before = await facts()

      const observePrisma = (target: any, role: 'answer' | 'admin'): any => new Proxy(target, { get(currentTarget, key) {
        if (key === '$transaction') return (work: any, options: any) => typeof work === 'function'
          ? currentTarget.$transaction((tx: any) => work(observePrisma(tx, role)), options)
          : currentTarget.$transaction(work, options)
        if (key === '$queryRawUnsafe' && role === 'admin') return async (query: string, ...parameters: any[]) => {
          if (query.includes('pg_advisory_xact_lock(hashtext($1))') && parameters[0] === invalidatedEntry.wordId && invalidationPid === undefined) {
            evidence.adminPidQueryStartedAt = new Date().toISOString()
            const pidRows = await currentTarget.$queryRawUnsafe('SELECT pg_backend_pid() AS pid')
            evidence.adminPidQueryCompletedAt = new Date().toISOString()
            evidence.adminPidReadback = pidRows
            invalidationPid = pidRows[0].pid
            evidence.adminWordLockQueryRequestedAt = new Date().toISOString()
            evidence.adminWordLockRequest = { query, wordId: parameters[0] }
            adminWordLockRequested.resolve(invalidationPid!)
          }
          return currentTarget.$queryRawUnsafe(query, ...parameters)
        }
        if (key === 'vocabularyAttempt' && role === 'answer') return new Proxy(currentTarget[key], { get(delegate, method) {
          if (method === 'create') return async (input: any) => {
            if (!heldAttempt && input.data.learnerId === learner.id && input.data.entryId === first.entryId) {
              heldAttempt = true
              evidence.answerPidQueryStartedAt = new Date().toISOString()
              const pidRows = await currentTarget.$queryRawUnsafe('SELECT pg_backend_pid() AS pid')
              evidence.answerPidQueryCompletedAt = new Date().toISOString()
              evidence.answerPidReadback = pidRows
              answerPid = pidRows[0].pid
              evidence.attemptCreateReachedAt = new Date().toISOString()
              evidence.attemptCreateInput = input
              attemptReached.resolve()
              await releaseAttempt.promise
              evidence.attemptCreateReleasedAt = new Date().toISOString()
            }
            return delegate.create(input)
          }
          const value = delegate[method]
          return typeof value === 'function' ? value.bind(delegate) : value
        } })
        const value = currentTarget[key]
        return typeof value === 'function' ? value.bind(currentTarget) : value
      } })
      const answerService = new VocabularyLearningService(observePrisma(prisma, 'answer'), {} as any)
      const invalidationService = new VocabularyLearningService(observePrisma(prisma, 'admin'), {} as any)
      evidence.answerStartedAt = new Date().toISOString()
      answerPromise = answerService.answer(learner.id, first.taskId, first.direction, submittedAnswer, false, 'invalidation-race-answer:' + randomUUID()).then(
        response => { answerResponse = response; answerDone = true; evidence.answerSettledAt = new Date().toISOString() },
        cause => { answerError = cause; answerDone = true; evidence.answerSettledAt = new Date().toISOString() },
      )
      await Promise.race([attemptReached.promise, answerPromise.then(() => { if (!heldAttempt) throw new Error('Answer settled before the real first attempt-create barrier') })])
      assert.ok(Number.isInteger(answerPid), 'The held answer must expose its real PostgreSQL backend PID')
      evidence.invalidationStartedAt = new Date().toISOString()
      evidence.invalidationInput = { entryId: invalidatedEntry.id, direction: first.direction, reason: '隔离活动轮同词失效并发边界', idempotencyKey: 'invalidation-race-admin:' + randomUUID() }
      invalidationPromise = invalidationService.invalidateContent(learner.id, evidence.invalidationInput).then(
        response => { invalidationResponse = response; invalidationDone = true; evidence.invalidationSettledAt = new Date().toISOString() },
        cause => { invalidationError = cause; invalidationDone = true; evidence.invalidationSettledAt = new Date().toISOString() },
      )
      await Promise.race([adminWordLockRequested.promise, invalidationPromise.then(() => { if (invalidationPid === undefined) throw new Error('Invalidation settled without requesting the actual same-word advisory lock') })])
      assert.ok(Number.isInteger(invalidationPid), 'Invalidation must expose its real PostgreSQL backend PID')

      let wordLockWaitObserved = false
      const observationDeadline = Date.now() + 10000
      const lockObservationSql = String.raw`
        SELECT clock_timestamp() AS "observedAt", a.pid, a.state,
               a.xact_start AS "transactionStartedAt", a.query_start AS "queryStartedAt",
               a.wait_event_type AS "waitEventType", a.wait_event AS "waitEvent",
               pg_blocking_pids(a.pid) AS "blockingPids",
               l.locktype, l.mode, l.granted,
               l.classid::text AS "classId", l.objid::text AS "objectId", l.objsubid AS "objectSubId",
               CASE WHEN hashtext($3)::bigint < 0 THEN '4294967295' ELSE '0' END AS "expectedWordClassId",
               (hashtext($3)::bigint & 4294967295::bigint)::text AS "expectedWordObjectId"
        FROM pg_stat_activity a
        LEFT JOIN pg_locks l ON l.pid = a.pid AND l.locktype = 'advisory'
        WHERE a.pid IN ($1::int, $2::int)
        ORDER BY a.pid, l.granted, l.classid, l.objid, l.objsubid
      `
      // Query the live lock catalog until completion or a precisely matched word wait is observed.
      // At least one observation is retained even when the unsafe baseline invalidation finishes first.
      do {
        const queryStartedAt = new Date().toISOString(), invalidationDoneBeforeQuery = invalidationDone
        const rows: any[] = await prisma.$queryRawUnsafe(lockObservationSql, invalidationPid, answerPid, invalidatedEntry.wordId)
        const observation = { queryStartedAt, queryCompletedAt: new Date().toISOString(), invalidationDoneBeforeQuery, invalidationDoneAfterQuery: invalidationDone, rows }
        evidence.observations.push(observation)
        wordLockWaitObserved = rows.some(row => row.pid === invalidationPid && row.locktype === 'advisory' && row.mode === 'ExclusiveLock' && row.granted === false && row.objectSubId === 1 && row.classId === row.expectedWordClassId && row.objectId === row.expectedWordObjectId && row.waitEventType === 'Lock' && row.waitEvent === 'advisory' && row.blockingPids.includes(answerPid))
        if (!invalidationDone && !wordLockWaitObserved && Date.now() > observationDeadline) throw new Error('Neither real invalidation completion nor a same-word advisory-lock wait was observed before the deadline')
      } while (!invalidationDone && !wordLockWaitObserved)
      evidence.wordLockWaitObserved = wordLockWaitObserved
      evidence.releaseCondition = wordLockWaitObserved ? 'database-observed-same-word-advisory-wait' : 'actual-invalidation-completion'
      release('First release after the real lock-catalog wait or invalidation completion; finally may repeat resolve only for cleanup.')
      await Promise.all([answerPromise, invalidationPromise])
      evidence.answerResponse = answerError ? { rejected: errorResponse(answerError) } : { returned: answerResponse }
      evidence.invalidationResponse = invalidationError ? { rejected: errorResponse(invalidationError) } : { returned: invalidationResponse }
      evidence.after = await facts()
      evidence.lateOldAnswerBefore = await facts()
      evidence.lateOldAnswerStartedAt = new Date().toISOString()
      let lateOldAnswer: any
      try { lateOldAnswer = { returned: await service.answer(learner.id, first.taskId, first.direction, submittedAnswer, false, 'invalidation-race-late:' + randomUUID()) } }
      catch (cause: any) { lateOldAnswer = { rejected: errorResponse(cause) } }
      evidence.lateOldAnswerSettledAt = new Date().toISOString()
      evidence.lateOldAnswerResponse = lateOldAnswer
      evidence.lateOldAnswerAfter = await facts()
      evidence.completedObservationsAt = new Date().toISOString()
      writeEvidence()

      assert.equal(answerError, undefined, 'The paused valid answer should complete before invalidation takes effect')
      assert.equal(invalidationError, undefined, 'The real administrator invalidation should complete after release')
      assert.equal(answerResponse.verdict, 'correct')
      assert.equal(evidence.invalidationDoneBeforeRelease, false, 'Invalidation must not complete while the active answer is paused before its first attempt create')
      assert.equal(wordLockWaitObserved, true, 'The actual invalidation word advisory lock must wait for the actual answer transaction')
      const task = evidence.after.tasks.find((row: any) => row.id === first.taskId)
      const invalidation = evidence.after.invalidations.find((row: any) => row.id === invalidationResponse.invalidationId)
      assert.equal(invalidation?.entryId, invalidatedEntry.id, 'The actual administrator invalidation must target the requested frozen entry')
      assert.equal(invalidation?.direction, first.direction)
      assert.ok(evidence.after.contents.some((row: any) => row.roundId === first.roundId && row.entryId === invalidatedEntry.id), 'The invalidated target must belong to this actual frozen ordered round')
      assert.deepEqual(evidence.after.contents, evidence.before.contents, 'Both commands must preserve the complete frozen word/version sequence')
      const state = evidence.after.states.find((row: any) => row.entryId === first.entryId)
      assert.ok(state, 'The original first-word learning state must exist')
      if (raceCase.invalidatedWordIndex === 0) {
        assert.equal(task?.status, 'stopped', 'Same-word invalidation must leave the original active task stopped')
        assert.equal(task?.reviewData?.contentInvalidation?.id, invalidationResponse.invalidationId)
        assert.equal(state.firstDirectionDone, false, 'Invalidated evidence must not leave the effective first direction complete')
        const direction = evidence.after.directions.find((row: any) => row.entryId === state.entryId && row.direction === first.direction)
        assert.ok(direction, 'The effective first direction must be rebuilt')
        assert.deepEqual({ state: direction.state, correctStreak: direction.correctStreak, intervalDays: direction.intervalDays, lastAnsweredAt: direction.lastAnsweredAt }, { state: 'new', correctStreak: 0, intervalDays: 0, lastAnsweredAt: null })
      } else {
        assert.equal(task?.status, 'answered', 'The valid earlier current-word answer may remain after a later frozen word is invalidated')
        assert.equal(task?.verdict, 'correct')
        assert.equal(task?.reviewData?.contentInvalidation, undefined, 'A later-word invalidation must not mark this earlier valid task as invalidated')
        assert.equal(state.firstDirectionDone, true, 'The earlier valid answer remains effective for its own word')
        assert.match(lateOldAnswer.rejected?.message || '', /本单元内容有误或原书词序已变更/, 'The later frozen invalidation must trigger whole-round protection, not merely duplicate-answer rejection')
      }
      assert.equal(lateOldAnswer.rejected?.status, 400, 'A subsequent answer against the old invalidated task must be rejected')
      assert.deepEqual(evidence.lateOldAnswerAfter, evidence.lateOldAnswerBefore, 'A rejected late old answer must change none of the ten fact collections')
      evidence.assertionsCompletedAt = new Date().toISOString()
      evidence.result = { status: 'passed', completedAt: evidence.assertionsCompletedAt }
      writeEvidence()
    } catch (cause: any) {
      evidence.failure = errorResponse(cause)
      evidence.result = { status: 'failed', completedAt: new Date().toISOString(), failure: evidence.failure }
      writeEvidence()
      throw cause
    } finally {
      release('Finally release for cleanup after an earlier execution error.')
      const settled = await Promise.allSettled([answerPromise, invalidationPromise].filter((promise): promise is Promise<void> => Boolean(promise)))
      evidence.pendingCommandsSettledAt = new Date().toISOString()
      evidence.commandSettlement = settled.map(result => result.status === 'fulfilled' ? { status: result.status } : { status: result.status, reason: errorResponse(result.reason) })
      evidence.answerResponse ||= answerError ? { rejected: errorResponse(answerError) } : answerDone ? { returned: answerResponse } : null
      evidence.invalidationResponse ||= invalidationError ? { rejected: errorResponse(invalidationError) } : invalidationDone ? { returned: invalidationResponse } : null
      if (fixture && !evidence.after) {
        try { evidence.after = await fixture.facts() }
        catch (cause: any) { evidence.finalSnapshotFailure = errorResponse(cause) }
      }
      try {
        if (fixture) { await fixture.cleanup(); evidence.fixtureCleanupCompletedAt = new Date().toISOString() }
      } catch (cause: any) {
        evidence.fixtureCleanupFailure = errorResponse(cause)
        evidence.result = { status: 'failed', completedAt: new Date().toISOString(), failure: evidence.fixtureCleanupFailure }
        throw cause
      } finally {
        await prisma.$disconnect()
        evidence.disconnectedAt = new Date().toISOString()
        writeEvidence()
      }
    }
  })
}
