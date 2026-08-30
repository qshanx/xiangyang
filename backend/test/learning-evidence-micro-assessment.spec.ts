import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { PrismaMicroAssessmentRecorder } from '../src/learning-core/adapters/prisma/prisma-micro-assessment-recorder'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import {
  LearningCoreError,
  type SubmitMicroAssessmentCommand,
} from '../src/learning-core/public/v1'

test('LearningUnit atomically records a micro-assessment, wrong question and evidence', async () => {
  let insideTransaction = false
  const studyRecords: any[] = []
  const wrongQuestions: any[] = []
  const lifecycleReceipts: any[] = []
  const bookRevisions: any[] = []
  const evidenceRows: any[] = []
  const outboxRows: any[] = []
  const prisma: any = {
    $transaction: async (work: any) => {
      const studyRecordSnapshot = structuredClone(studyRecords)
      const wrongQuestionSnapshot = structuredClone(wrongQuestions)
      const lifecycleReceiptSnapshot = structuredClone(lifecycleReceipts)
      const bookRevisionSnapshot = structuredClone(bookRevisions)
      const evidenceSnapshot = structuredClone(evidenceRows)
      const outboxSnapshot = structuredClone(outboxRows)
      insideTransaction = true
      try {
        return await work(prisma)
      } catch (error) {
        studyRecords.splice(0, studyRecords.length, ...studyRecordSnapshot)
        wrongQuestions.splice(0, wrongQuestions.length, ...wrongQuestionSnapshot)
        lifecycleReceipts.splice(0, lifecycleReceipts.length, ...lifecycleReceiptSnapshot)
        bookRevisions.splice(0, bookRevisions.length, ...bookRevisionSnapshot)
        evidenceRows.splice(0, evidenceRows.length, ...evidenceSnapshot)
        outboxRows.splice(0, outboxRows.length, ...outboxSnapshot)
        throw error
      } finally {
        insideTransaction = false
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
      update: async ({ where, data }: any) => {
        assert.equal(insideTransaction, true)
        const row = wrongQuestions.find(item => item.id === where.id)
        row.wrongCount += data.wrongCount.increment
        Object.assign(row, data, { wrongCount: row.wrongCount })
        return row
      },
      updateMany: async ({ where, data }: any) => {
        assert.equal(insideTransaction, true)
        const row = wrongQuestions.find(item => (
          item.id === where.id && item.userId === where.userId && item.stateVersion === where.stateVersion
        ))
        if (!row) return { count: 0 }
        row.wrongCount += data.wrongCount.increment
        Object.assign(row, data, { wrongCount: row.wrongCount })
        return { count: 1 }
      },
    },
    wrongQuestionLifecycleReceipt: {
      findUnique: async ({ where }: any) => lifecycleReceipts.find(receipt => (
        receipt.wrongQuestionId === where.wrongQuestionId_idempotencyKey.wrongQuestionId
        && receipt.idempotencyKey === where.wrongQuestionId_idempotencyKey.idempotencyKey
      )) || null,
      create: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        lifecycleReceipts.push({ id: lifecycleReceipts.length + 1, ...data })
        return lifecycleReceipts[lifecycleReceipts.length - 1]
      },
    },
    wrongQuestionBookRevision: {
      upsert: async ({ where, create, update }: any) => {
        assert.equal(insideTransaction, true)
        const existing = bookRevisions.find(revision => revision.userId === where.userId)
        if (existing) {
          existing.revision += update.revision.increment
          return existing
        }
        bookRevisions.push({ ...create })
        return bookRevisions[bookRevisions.length - 1]
      },
    },
    learningEvidenceRecord: {
      findUnique: async ({ where }: any) => evidenceRows.find(row => (
        row.idempotencyKey === where.idempotencyKey
      )) || null,
      createMany: async ({ data }: any) => {
        assert.equal(insideTransaction, true)
        if (data[0].idempotencyKey === 'micro-evidence-failure') {
          throw new Error('evidence store unavailable')
        }
        if (evidenceRows.some(row => row.idempotencyKey === data[0].idempotencyKey)) {
          return { count: 0 }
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
  const recorder = new PrismaMicroAssessmentRecorder(
    prisma,
    transaction => evidence.inTransaction(transaction),
  )
  const learningUnit = new InMemoryLearningUnit(
    { content: '未使用' },
    {
      evidence,
      microAssessmentGrader: {
        grade: async () => ({
          items: [
            { questionRef: 'question:1', correct: true },
            { questionRef: 'question:2', correct: false },
            { questionRef: 'question:3', correct: true },
          ],
          knowledgePointRefs: ['knowledge-point:12'],
        }),
      },
      microAssessmentRecorder: recorder,
    },
  )
  const command: SubmitMicroAssessmentCommand = {
    type: 'submit_micro_assessment',
    actor: { actorId: 'student:8', role: 'student' },
    context: {
      requestId: 'request-micro-1',
      idempotencyKey: 'micro-1',
      correlationId: 'cycle-1',
      occurredAt: '2026-08-24T08:00:00.000Z',
    },
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    contentRefs: ['lesson:41'],
    knowledgePointRefs: ['knowledge-point:12'],
    responses: [
      { questionRef: 'question:1', answer: 'A' },
      { questionRef: 'question:2', answer: 'D' },
      { questionRef: 'question:3', answer: 'C' },
    ],
  }

  const outcome = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      responses: [
        command.responses[0],
        { questionRef: 'question:2', answer: 'E' },
        command.responses[2],
      ],
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  await assert.rejects(
    () => learningUnit.execute({
      ...command,
      context: {
        ...command.context,
        requestId: 'request-micro-evidence-failure',
        idempotencyKey: 'micro-evidence-failure',
      },
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
  )

  assert.deepEqual(replay, outcome)
  assert.deepEqual(outcome.wrongQuestionRefs, ['wrong-question:9'])
  assert.deepEqual(outcome.evidenceRefs, ['learning-evidence:1'])
  assert.equal(studyRecords.length, 1)
  assert.equal(wrongQuestions.length, 1)
  assert.equal(wrongQuestions[0].wrongCount, 1)
  assert.deepEqual(
    {
      correctionStatus: wrongQuestions[0].correctionStatus,
      stateVersion: wrongQuestions[0].stateVersion,
      errorOccurrenceCount: wrongQuestions[0].errorOccurrenceCount,
      sourceContextRef: wrongQuestions[0].sourceContextRef,
      sourceVersionLength: wrongQuestions[0].sourceVersion.length,
      sourceContentVersionLength: wrongQuestions[0].sourceContentVersion.length,
    },
    {
      correctionStatus: 'pending',
      stateVersion: 1,
      errorOccurrenceCount: 1,
      sourceContextRef: 'lesson:41',
      sourceVersionLength: 64,
      sourceContentVersionLength: 64,
    },
  )
  assert.equal(lifecycleReceipts.length, 1)
  assert.deepEqual(bookRevisions, [{ userId: 8, revision: 1 }])
  assert.equal(evidenceRows.length, 1)
  assert.equal(outboxRows.length, 1)
  assert.deepEqual(evidenceRows[0].evidence.refs, [
    'question:1',
    'question:2',
    'question:3',
    'wrong-question:9',
  ])

  Object.assign(wrongQuestions[0], {
    correctionStatus: 'resolved',
    stateVersion: 2,
    errorOccurrenceCount: 1,
  })
  await learningUnit.execute({
    ...command,
    context: {
      ...command.context,
      requestId: 'request-micro-reopen-1',
      idempotencyKey: 'micro-reopen-1',
      occurredAt: '2026-08-24T08:10:00.000Z',
    },
  })
  assert.deepEqual(
    {
      correctionStatus: wrongQuestions[0].correctionStatus,
      stateVersion: wrongQuestions[0].stateVersion,
      errorOccurrenceCount: wrongQuestions[0].errorOccurrenceCount,
      wrongCount: wrongQuestions[0].wrongCount,
    },
    { correctionStatus: 'pending', stateVersion: 3, errorOccurrenceCount: 2, wrongCount: 2 },
  )
  assert.equal(lifecycleReceipts.length, 2)
  assert.deepEqual(bookRevisions, [{ userId: 8, revision: 2 }])
})

test('fixed paper grading snapshots write wrong answers without consulting questions retired after selection', async () => {
  const wrongQuestions: any[] = []
  let liveQuestionReads = 0
  const store: any = {
    $transaction: async (work: any) => work(store),
    question: { findMany: async () => { liveQuestionReads += 1; throw new Error('retired questions must not be read') } },
    studyRecord: { create: async () => ({ id: 1 }) },
    wrongQuestion: {
      findFirst: async () => null,
      create: async ({ data }: any) => { const row = { id: wrongQuestions.length + 1, ...data }; wrongQuestions.push(row); return row },
      update: async () => { throw new Error('not reached') },
      updateMany: async () => ({ count: 0 }),
    },
    wrongQuestionLifecycleReceipt: {
      findUnique: async () => null,
      create: async () => ({}),
    },
    wrongQuestionBookRevision: {
      upsert: async () => ({}),
    },
  }
  const recorder = new PrismaMicroAssessmentRecorder(store, () => ({
    record: async () => ({ results: [{ status: 'created', evidenceRef: 'learning-evidence:1' }] }),
  } as any))

  const result = await recorder.record({
    learnerRef: 'student:8',
    context: { requestId: 'paper-snapshot', idempotencyKey: 'paper-snapshot', correlationId: 'paper-cycle', occurredAt: '2026-08-29T08:00:00.000Z' },
    unitRef: 'lesson:41', assessmentRef: 'paper-assessment:1', contentRefs: ['lesson:41'], knowledgePointRefs: ['knowledge-point:3'],
    responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'D' }, { questionRef: 'question:3', answer: 'C' }],
    grade: { items: [{ questionRef: 'question:1', correct: true }, { questionRef: 'question:2', correct: false }, { questionRef: 'question:3', correct: true }] },
    score: 67, allCorrect: false, summary: '固定三题', inputHash: 'snapshot-hash',
    trustedGradingSnapshot: [{ questionRef: 'question:1', correctAnswer: 'A' }, { questionRef: 'question:2', correctAnswer: 'B' }, { questionRef: 'question:3', correctAnswer: 'C' }],
  })

  assert.equal(liveQuestionReads, 0)
  assert.equal(wrongQuestions[0].correctAnswer, 'B')
  assert.deepEqual(result, { wrongQuestionRefs: ['wrong-question:1'], evidenceRefs: ['learning-evidence:1'] })
})
