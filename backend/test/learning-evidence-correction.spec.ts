process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { PrismaCorrectionAttemptProcessor } from '../src/learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCoreError } from '../src/learning-core/public/v1'
import type { WrongQuestionLifecycleWriter } from '../src/learning-core/correction/implementation/wrong-question-lifecycle-writer'

test('LearningUnit atomically updates a correction, review and evidence, then replays it', async () => {
  let insideTransaction = false
  let wrongQuestion = {
    id: 9,
    userId: 8,
    questionId: 2,
    sourceType: 'practice',
    sourceId: 41,
    wrongCount: 1,
    isMastered: 0,
    masteredAt: null as Date | null,
    lastWrongAt: new Date('2026-08-23T10:00:00.000Z'),
    question: {
      id: 2,
      chapterId: 41,
      correctAnswer: 'B',
      analysis: '先移项，再合并同类项。',
      knowledgePointId: 12,
      knowledgePoints: [{ knowledgePointId: 13 }],
    },
  }
  const reviews: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => {
      const wrongQuestionSnapshot = { ...wrongQuestion }
      const reviewCount = reviews.length
      const evidenceCount = evidenceRows.length
      const outboxCount = outboxRows.length
      insideTransaction = true
      try {
        return await work(prisma)
      } catch (error) {
        wrongQuestion = { ...wrongQuestion, ...wrongQuestionSnapshot }
        reviews.splice(reviewCount)
        evidenceRows.splice(evidenceCount)
        outboxRows.splice(outboxCount)
        throw error
      } finally {
        insideTransaction = false
      }
    },
    wrongQuestion: {
      findFirst: async ({ where }: any) => (
        wrongQuestion.id === where.id && wrongQuestion.userId === where.userId
          ? wrongQuestion
          : null
      ),
      update: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        wrongQuestion = { ...wrongQuestion, ...data }
        return wrongQuestion
      },
    },
    wrongQuestionReview: {
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = { id: reviews.length + 1, ...data }
        reviews.push(row)
        return row
      },
    },
    question: {
      findFirst: async ({ where }: any) => {
        assert.deepEqual(where, {
          id: { not: 2 },
          chapterId: 41,
          status: 1,
          OR: [
            { knowledgePointId: { in: [12, 13] } },
            { knowledgePoints: { some: { knowledgePointId: { in: [12, 13] } } } },
          ],
        })
        return {
          id: 7,
          type: 'choice',
          title: '下列哪一步移项正确？',
          difficulty: 2,
          options: [
            { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
            { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
          ],
        }
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'correction-evidence-failure') {
          throw new Error('evidence store unavailable')
        }
        evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where }: any) => evidenceRows.filter(row => (
        row.learnerId === where.learnerId
        && (!where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
      )),
    },
    learningEventOutbox: {
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        outboxRows.push({ id: outboxRows.length + 1, ...data[0] })
        return { count: 1 }
      },
    },
  }
  const evidence = new PrismaLearningEvidenceAdapter(prisma)
  const lifecycleCalls: Array<{ input: any; options?: { replayReceipt: true } }> = []
  const lifecycle: WrongQuestionLifecycleWriter = {
    read: async () => ({ wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['lesson:41', 'question:2'], knowledgePointRefs: ['knowledge-point:12'], status: 'pending', stateVersion: 1, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 1, lastOccurredAt: '2026-08-23T10:00:00.000Z', title: '私有', question: { type: 'single_choice', stem: '私有', options: [] }, action: 'submit_correction' }),
    recordOccurrence: async () => assert.fail('correction must not record a second occurrence'),
    recordCorrection: async (input, options) => {
      assert.equal(insideTransaction, false)
      lifecycleCalls.push({ input, options })
      return { ...(await lifecycle.read({ actorRef: input.learnerRef, wrongQuestionRef: input.wrongQuestionRef })), stateVersion: input.expectedStateVersion + 1, status: input.correct ? 'resolved' : 'pending' }
    },
  }
  const processor = new PrismaCorrectionAttemptProcessor(
    prisma,
    evidence,
    transaction => evidence.inTransaction(transaction),
    lifecycle,
  )
  const learningUnit = new InMemoryLearningUnit(
    { content: '未使用' },
    { correctionAttemptProcessor: processor },
  )
  const command = {
    type: 'submit_correction',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-correction-1',
      idempotencyKey: 'correction-1',
      correlationId: 'cycle-1',
      occurredAt: '2026-08-24T10:00:00.000Z',
    },
    wrongQuestionRef: 'wrong-question:9',
    answer: ' b ',
    durationSeconds: 35,
  } as const

  const outcome = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)
  await assert.rejects(
    () => learningUnit.execute({ ...command, answer: 'A' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-correction-evidence-failure',
        idempotencyKey: 'correction-evidence-failure',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.deepEqual(replay, outcome)
  assert.equal(outcome.correction.resolved, true)
  assert.deepEqual(outcome.variantPractice, {
    questionRef: 'question:7',
    type: 'choice',
    title: '下列哪一步移项正确？',
    difficulty: 2,
    options: [
      { label: 'A', content: 'x + 2 = 5 变为 x = 5 + 2' },
      { label: 'B', content: 'x + 2 = 5 变为 x = 5 - 2' },
    ],
  })
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.equal(wrongQuestion.wrongCount, 0)
  assert.equal(wrongQuestion.isMastered, 1)
  assert.equal(wrongQuestion.lastWrongAt.toISOString(), '2026-08-23T10:00:00.000Z')
  assert.equal(reviews.length, 1)
  assert.equal(lifecycleCalls.length, 2)
  assert.equal(lifecycleCalls[0].input.correct, true)
  assert.equal(lifecycleCalls[0].input.expectedStateVersion, 1)
  assert.equal(lifecycleCalls[0].input.idempotencyKey, lifecycleCalls[1].input.idempotencyKey)
  assert.equal(lifecycleCalls[1].options?.replayReceipt, true)
  assert.deepEqual(reviews[0], {
    id: 1,
    wrongQuestionId: 9,
    userId: 8,
    reviewResult: 1,
    durationSeconds: 35,
    createdAt: new Date('2026-08-24T10:00:00.000Z'),
  })
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)
  assert.equal(evidenceRows[0].behaviorType, 'correction_completed')
  assert.deepEqual(evidenceRows[0].contentRefs, ['lesson:41', 'question:2'])
  assert.deepEqual(evidenceRows[0].knowledgePointRefs, ['knowledge-point:12'])
  assert.deepEqual(evidenceRows[0].evidence.refs, [
    'question:2',
    'wrong-question-review:1',
  ])

  const uninitializedLifecycle: WrongQuestionLifecycleWriter = {
    read: async () => { throw new LearningCoreError('dependency_unavailable', '错题生命周期尚未初始化', { reason: 'lifecycle_uninitialized' }) },
    recordOccurrence: async () => assert.fail('legacy compatibility correction must skip lifecycle'),
    recordCorrection: async () => assert.fail('legacy compatibility correction must skip lifecycle'),
  }
  const legacyProcessor = new PrismaCorrectionAttemptProcessor(
    prisma,
    evidence,
    transaction => evidence.inTransaction(transaction),
    uninitializedLifecycle,
  )
  const legacyOutcome = await legacyProcessor.submit({
    learnerRef: 'student:8',
    context: { ...command.context, requestId: 'request-legacy-stage-a', idempotencyKey: 'legacy-stage-a' },
    wrongQuestionRef: 'wrong-question:9', answer: 'B',
  })
  assert.equal(legacyOutcome.correct, true)

  const newWrongCommand = {
    ...command,
    context: {
      ...command.context,
      requestId: 'request-correction-2',
      idempotencyKey: 'correction-2',
      occurredAt: '2026-08-31T10:00:00.000Z',
    },
    answer: 'A',
  } as const
  const newWrongOutcome = await learningUnit.execute(newWrongCommand)
  const newWrongReplay = await learningUnit.execute(newWrongCommand)
  assert.equal(newWrongOutcome.correction.correct, false)
  assert.deepEqual(newWrongReplay, newWrongOutcome)
  assert.equal(wrongQuestion.lastWrongAt.toISOString(), newWrongCommand.context.occurredAt)
  assert.equal(wrongQuestion.wrongCount, 1)
  assert.equal(reviews.filter(review => review.reviewResult === 0).length, 1)
})

test('a changed lifecycle question source blocks the correction before Review or Evidence is written', async () => {
  const target: any = {
    id: 9, userId: 8, questionId: 3, sourceType: 'practice', sourceId: 41, wrongCount: 1,
    question: { id: 3, chapterId: 41, correctAnswer: 'B', analysis: null, knowledgePointId: 12, knowledgePoints: [] },
  }
  let updates = 0
  let reviews = 0
  let evidenceWrites = 0
  const store: any = {
    $transaction: async (work: any) => work(store),
    wrongQuestion: {
      findFirst: async () => target,
      update: async () => { updates += 1 },
    },
    wrongQuestionReview: { create: async () => { reviews += 1; return { id: 1 } } },
    question: { findFirst: async () => null },
  }
  const lifecycle: WrongQuestionLifecycleWriter = {
    read: async () => ({
      wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['lesson:41', 'question:2'], knowledgePointRefs: ['knowledge-point:12'], status: 'pending', stateVersion: 1,
      sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 1,
      lastOccurredAt: '2026-08-30T00:00:00.000Z', title: '私有', question: { type: 'single_choice', stem: '私有', options: [] }, action: 'submit_correction',
    }),
    recordOccurrence: async () => assert.fail('not reached'),
    recordCorrection: async () => assert.fail('not reached'),
  }
  const evidence: any = {
    query: async () => ({ records: [] }),
    inTransaction: () => ({ record: async () => { evidenceWrites += 1; return { results: [{ status: 'created', evidenceRef: 'learning-evidence:1' }] } } }),
  }
  const processor = new PrismaCorrectionAttemptProcessor(store, evidence, transaction => evidence.inTransaction(transaction), lifecycle)

  await assert.rejects(
    () => processor.submit({ learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', answer: 'B', context: { requestId: 'request:fence', correlationId: 'correlation:fence', idempotencyKey: 'fence', occurredAt: '2026-08-30T00:01:00.000Z' } }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  assert.equal(updates, 0)
  assert.equal(reviews, 0)
  assert.equal(evidenceWrites, 0)
})

test('a correction receipt replay revalidates its lifecycle source before reading the legacy answer', async () => {
  let targetReads = 0
  const lifecycle: WrongQuestionLifecycleWriter = {
    read: async () => { throw new LearningCoreError('not_found', '错题不存在或无权访问') },
    recordOccurrence: async () => assert.fail('not reached'),
    recordCorrection: async () => assert.fail('not reached'),
  }
  const processor = new PrismaCorrectionAttemptProcessor(
    {
      wrongQuestion: { findFirst: async () => { targetReads += 1; return null } },
    } as any,
    { query: async () => ({ records: [{ behaviorType: 'correction_completed' }] }) } as any,
    () => assert.fail('replay must not open a write transaction before source revalidation'),
    lifecycle,
  )

  await assert.rejects(
    () => processor.submit({ learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', answer: 'B', context: { requestId: 'request:replay-fence', correlationId: 'correlation:replay-fence', idempotencyKey: 'replay-fence', occurredAt: '2026-08-30T00:01:00.000Z' } }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  assert.equal(targetReads, 0)
})

test('a private coach-card correction uses the same transaction and replays without touching a newer error', async () => {
  const target = {
    id: 9, userId: 8, questionId: 2, sourceType: 'private_coach_card', sourceId: 41, wrongCount: 2,
    question: { id: 2, chapterId: null, correctAnswer: 'B', analysis: '先移项', knowledgePointId: null, knowledgePoints: [] },
  }
  const transaction = {
    wrongQuestion: { findFirst: async () => target, update: async ({ data }: any) => { target.wrongCount = data.wrongCount } },
    wrongQuestionReview: { create: async () => ({ id: 1 }) },
  }
  const store = { ...transaction, $transaction: async (work: any) => work(transaction) }
  let saved: any
  let commits = 0
  const evidence: any = {
    query: async () => ({ records: saved ? [saved] : [] }),
    record: async ([row]: any[]) => {
      saved = { ...row, evidenceRef: 'learning-evidence:1' }
      return { results: [{ status: 'recorded', evidenceRef: saved.evidenceRef }] }
    },
  }
  const lifecycle: WrongQuestionLifecycleWriter = {
    read: async () => ({ wrongQuestionRef: 'wrong-question:9', questionRef: 'question:2', contentRefs: ['question:2'], knowledgePointRefs: [], status: 'pending', stateVersion: 1, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 2, lastOccurredAt: '2026-08-23T10:00:00.000Z', title: '私有题', question: { type: 'single_choice', stem: '私有题', options: [] }, action: 'submit_correction' }),
    recordOccurrence: async () => assert.fail('the intake owns new wrong answers'),
    recordCorrection: async () => assert.fail('must not start a separate transaction or reapply the old correction'),
    recordCorrectionInTransaction: async (input, tx) => {
      assert.equal(tx, transaction)
      assert.equal(input.correct, true)
      assert.equal(saved.result.resolved, true)
      assert.equal(target.wrongCount, 0)
      commits += 1
      return { ...(await lifecycle.read({ actorRef: input.learnerRef, wrongQuestionRef: input.wrongQuestionRef })), status: 'resolved', stateVersion: 2 }
    },
  }
  const processor = new PrismaCorrectionAttemptProcessor(store as any, evidence, () => evidence, lifecycle)
  const request = { learnerRef: 'student:8', wrongQuestionRef: 'wrong-question:9', answer: 'B', context: { requestId: 'native-1', idempotencyKey: 'native-1', correlationId: 'native-1', occurredAt: '2026-08-24T10:00:00.000Z' } }
  const correction = await processor.submit(request)
  assert.equal(correction.resolved, true)
  assert.equal(correction.mastered, false)
  target.wrongCount = 1
  const replay = await processor.submit(request)
  assert.equal(replay.effectRef, correction.effectRef)
  assert.equal(target.wrongCount, 1)
  assert.equal(commits, 1)
})
