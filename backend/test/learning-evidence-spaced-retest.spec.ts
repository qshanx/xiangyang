process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaSpacedRetestRecorder } from '../src/learning-core/adapters/prisma/prisma-spaced-retest-recorder'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { LearningCoreError } from '../src/learning-core/public/v1'
import type { SpacedRetestRecordRequest } from '../src/learning-core/implementation/ports'

test('spaced retest atomically records assessment, wrong questions and evidence', async () => {
  const studyRecords: any[] = []
  const wrongQuestions: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  let insideTransaction = false
  let lockTail = Promise.resolve()
  let lockCalls = 0
  const prisma: any = {
    $executeRawUnsafe: async () => assert.fail('lock must use the transaction client'),
    $transaction: async (work: any) => {
      const previous = lockTail
      let releaseLock!: () => void
      lockTail = new Promise<void>(resolve => { releaseLock = resolve })
      let snapshots: any
      const transaction = {
        ...prisma,
        $executeRawUnsafe: async (query: string, namespace: number, taskId: number) => {
          assert.equal(query, 'SELECT pg_advisory_xact_lock($1, $2)')
          assert.equal(namespace, 20260825)
          assert.ok(taskId > 0)
          await previous
          lockCalls += 1
          snapshots = structuredClone({ studyRecords, wrongQuestions, evidenceRows, outboxRows })
          insideTransaction = true
        },
      }
      try {
        return await work(transaction)
      } catch (error) {
        if (snapshots) {
          studyRecords.splice(0, studyRecords.length, ...snapshots.studyRecords)
          wrongQuestions.splice(0, wrongQuestions.length, ...snapshots.wrongQuestions)
          evidenceRows.splice(0, evidenceRows.length, ...snapshots.evidenceRows)
          outboxRows.splice(0, outboxRows.length, ...snapshots.outboxRows)
        }
        throw error
      } finally {
        insideTransaction = false
        releaseLock()
      }
    },
    question: {
      findMany: async () => [
        { id: 1, correctAnswer: 'A' },
        { id: 2, correctAnswer: 'B' },
        { id: 3, correctAnswer: 'C' },
      ],
    },
    studyRecord: {
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = { id: studyRecords.length + 1, ...data }
        studyRecords.push(row)
        return row
      },
    },
    wrongQuestion: {
      findFirst: async ({ where }: any) => wrongQuestions.find(row => (
        row.userId === where.userId && row.questionId === where.questionId
      )) || null,
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        const row = { id: wrongQuestions.length + 9, ...data }
        wrongQuestions.push(row)
        return row
      },
      update: async () => assert.fail('no existing wrong question in this scenario'),
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        (where.id && row.id === where.id)
        || (where.idempotencyKey && row.idempotencyKey === where.idempotencyKey)
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'retest-persistence-failure') {
          throw new Error('evidence unavailable')
        }
        if (evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
        }
        evidenceRows.push({ id: evidenceRows.length + 1, ...data[0] })
        return { count: 1 }
      },
      findMany: async ({ where, take }: any) => evidenceRows
        .filter(row => row.learnerId === where.learnerId)
        .filter(row => !where.idempotencyKey || row.idempotencyKey === where.idempotencyKey)
        .filter(row => !where.sourceRef || row.sourceRef === where.sourceRef)
        .filter(row => !where.behaviorType || where.behaviorType.in.includes(row.behaviorType))
        .slice(0, take),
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
  const recorder = new PrismaSpacedRetestRecorder(
    prisma,
    evidence,
    transaction => evidence.inTransaction(transaction),
  )
  const request = retestRequest()

  const outcome = await recorder.record(request)
  const replay = await recorder.record(request)

  assert.deepEqual(replay, outcome)
  assert.deepEqual(outcome, {
    stateVersion: 3,
    correlationId: 'cycle-1',
    grade: request.grade,
    knowledgePointRefs: ['knowledge-point:12'],
    score: 67,
    allCorrect: false,
    wrongQuestionRefs: ['wrong-question:9'],
    evidenceRefs: ['learning-evidence:1'],
  })
  assert.equal(studyRecords.length, 1)
  assert.equal(studyRecords[0].activityType, 'spaced_retest')
  assert.equal(wrongQuestions.length, 1)
  assert.equal(evidenceRows[0].behaviorType, 'retest_submitted')
  assert.equal(outboxRows.length, 1)
  assert.equal(lockCalls, 1)
  assert.deepEqual(await recorder.findReplay({
    learnerRef: request.learnerRef,
    taskRef: request.taskRef,
    idempotencyKey: request.context.idempotencyKey,
    inputHash: request.inputHash,
  }), outcome)

  await assert.rejects(
    () => recorder.record({ ...request, inputHash: 'different-input-hash' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => recorder.record({
      ...request,
      context: {
        ...request.context,
        requestId: 'request-retest-persistence-failure',
        idempotencyKey: 'retest-persistence-failure',
      },
      taskRef: 'daily-task:78',
      responses: [
        request.responses[0],
        { questionRef: 'question:2', answer: 'B' },
        request.responses[2],
      ],
      grade: {
        ...request.grade,
        items: request.grade.items.map(item => ({ ...item, correct: true })),
      },
      score: 100,
      allCorrect: true,
      inputHash: 'persistence-failure-input',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )
  assert.equal(studyRecords.length, 1)
  assert.equal(wrongQuestions.length, 1)
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)

  const concurrentBase: SpacedRetestRecordRequest = {
    ...request,
    taskRef: 'daily-task:79',
    grade: {
      ...request.grade,
      items: request.grade.items.map(item => ({ ...item, correct: true })),
    },
    score: 100,
    allCorrect: true,
  }
  const concurrent = await Promise.allSettled([
    recorder.record({
      ...concurrentBase,
      context: {
        ...concurrentBase.context,
        requestId: 'request-concurrent-a',
        idempotencyKey: 'retest-concurrent-a',
      },
      inputHash: 'concurrent-input-a',
    }),
    recorder.record({
      ...concurrentBase,
      context: {
        ...concurrentBase.context,
        requestId: 'request-concurrent-b',
        idempotencyKey: 'retest-concurrent-b',
      },
      inputHash: 'concurrent-input-b',
    }),
  ])
  assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1)
  const rejected = concurrent.find(result => result.status === 'rejected')
  assert.ok(rejected?.status === 'rejected')
  assert.ok(rejected.reason instanceof LearningCoreError)
  assert.equal(rejected.reason.code, 'invalid_state')
  assert.equal(studyRecords.length, 2)
  assert.equal(evidenceRows.length, 2)
  assert.equal(outboxRows.length, 2)
  assert.equal(lockCalls, 4)
})

function retestRequest(): SpacedRetestRecordRequest {
  return {
    learnerRef: 'student:8',
    context: {
      requestId: 'request-retest',
      idempotencyKey: 'retest-1',
      correlationId: 'cycle-1',
      causationId: 'learning-evidence:3',
      occurredAt: '2026-08-27T09:00:00.000Z',
    },
    unitRef: 'lesson:41',
    taskRef: 'daily-task:77',
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'D' },
      { questionRef: 'question:3', answer: 'C' },
    ],
    grade: {
      items: [
        {
          questionRef: 'question:1',
          correct: true,
          title: '题目 1',
          type: 'single_choice',
          userAnswer: 'A',
          correctAnswer: 'A',
          analysis: '解析 1',
        },
        {
          questionRef: 'question:2',
          correct: false,
          title: '题目 2',
          type: 'single_choice',
          userAnswer: 'D',
          correctAnswer: 'B',
          analysis: '解析 2',
        },
        { questionRef: 'question:3', correct: true },
      ],
      knowledgePointRefs: ['knowledge-point:12'],
    },
    knowledgePointRefs: ['knowledge-point:12'],
    score: 67,
    allCorrect: false,
    summary: '间隔复测 2/3，返回知识点继续巩固',
    inputHash: 'input-hash',
  }
}
