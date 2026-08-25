import type { LearningEvidence, LearningEvidenceRecord } from '../../evidence/public/v1'
import type {
  SpacedRetestRecorder,
  SpacedRetestRecordRequest,
  SpacedRetestRecordResult,
} from '../../implementation/ports'
import { LearningCoreError } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type SpacedRetestStore = {
  $transaction<T>(work: (transaction: SpacedRetestStore) => Promise<T>): Promise<T>
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  question: {
    findMany(args: unknown): Promise<Array<{ id: number; correctAnswer: string }>>
  }
  studyRecord: {
    create(args: unknown): Promise<{ id: number }>
  }
  wrongQuestion: {
    findFirst(args: unknown): Promise<{ id: number } | null>
    create(args: unknown): Promise<{ id: number }>
    update(args: unknown): Promise<unknown>
  }
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

class ReplaySpacedRetest extends Error {
  constructor(readonly result: SpacedRetestRecordResult) {
    super('replay_spaced_retest')
  }
}

export class PrismaSpacedRetestRecorder implements SpacedRetestRecorder {
  constructor(
    private readonly store: SpacedRetestStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async findReplay(request: {
    learnerRef: string
    taskRef: string
    idempotencyKey: string
    inputHash: string
  }): Promise<SpacedRetestRecordResult | undefined> {
    const existing = await this.findByIdempotencyKey(
      this.evidence,
      request.learnerRef,
      request.idempotencyKey,
    )
    return existing ? this.replay(request, existing) : undefined
  }

  async record(request: SpacedRetestRecordRequest): Promise<SpacedRetestRecordResult> {
    const existing = await this.findByIdempotencyKey(
      this.evidence,
      request.learnerRef,
      request.context.idempotencyKey,
    )
    if (existing) return this.replay(request, existing)
    const submittedTask = await this.findByTaskRef(this.evidence, request)
    if (submittedTask) {
      throw new LearningCoreError('invalid_state', '当前间隔复测任务已经提交')
    }

    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const taskId = requireCanonicalNumericLearningRef(request.taskRef, 'daily-task')
    try {
      return await this.store.$transaction(async transaction => {
        await transaction.$executeRawUnsafe(
          'SELECT pg_advisory_xact_lock($1, $2)',
          20260825,
          taskId,
        )
        const transactionEvidence = this.bindEvidenceTransaction(transaction)
        const concurrent = await this.findByTaskRef(transactionEvidence, request)
        if (concurrent) {
          if (concurrent.idempotencyKey === request.context.idempotencyKey) {
            throw new ReplaySpacedRetest(this.replay(request, concurrent))
          }
          throw new LearningCoreError('invalid_state', '当前间隔复测任务已经提交')
        }

        const lessonId = requireCanonicalNumericLearningRef(request.unitRef, 'lesson')
        const questionIds = request.responses.map(response => (
          requireCanonicalNumericLearningRef(response.questionRef, 'question')
        ))
        const questions = await transaction.question.findMany({
          where: { id: { in: questionIds }, chapterId: lessonId, status: 1 },
          select: { id: true, correctAnswer: true },
        })
        if (questions.length !== questionIds.length) {
          throw new LearningCoreError('not_found', '复测题目不存在或不属于当前课时')
        }
        const questionById = new Map(questions.map(question => [question.id, question]))
        const gradeByRef = new Map(request.grade.items.map(item => [item.questionRef, item.correct]))
        const occurredAt = new Date(request.context.occurredAt)

        await transaction.studyRecord.create({
          data: {
            userId,
            activityType: 'spaced_retest',
            contentType: 'lesson',
            contentId: lessonId,
            durationMinutes: 0,
            recordDate: occurredAt,
            result: {
              total: request.grade.items.length,
              correct: request.grade.items.filter(item => item.correct).length,
              accuracy: request.score,
              taskRef: request.taskRef,
            },
          },
        })
        const wrongQuestionRefs = await this.recordWrongQuestions(
          transaction,
          request,
          questionById,
          gradeByRef,
          userId,
          lessonId,
          occurredAt,
        )
        const receipt = await transactionEvidence.record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'retest_submitted',
          source: { type: 'task', ref: request.taskRef },
          contentRefs: [request.unitRef],
          knowledgePointRefs: request.knowledgePointRefs,
          occurredAt: request.context.occurredAt,
          result: {
            status: 'completed',
            stateVersion: 3,
            score: request.score,
            correct: request.allCorrect,
          },
          evidence: {
            refs: [
              ...request.grade.items.map(item => item.questionRef),
              ...wrongQuestionRefs,
            ],
            summary: request.summary,
            inputHash: request.inputHash,
            assessment: {
              items: request.grade.items.map(item => ({ ...item })),
            },
          },
        }], {
          requestId: request.context.requestId,
          correlationId: request.context.correlationId,
          ...(request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '间隔复测幂等键与已有记录冲突')
        }
        const result = {
          stateVersion: 3,
          correlationId: request.context.correlationId,
          grade: request.grade,
          knowledgePointRefs: request.knowledgePointRefs,
          score: request.score,
          allCorrect: request.allCorrect,
          wrongQuestionRefs,
          evidenceRefs: [receipt.results[0].evidenceRef],
        }
        if (receipt.results[0].status === 'duplicate') {
          throw new ReplaySpacedRetest(result)
        }
        return result
      })
    } catch (error) {
      if (error instanceof ReplaySpacedRetest) return error.result
      if ((error as { code?: string }).code === 'P2002') {
        const replay = await this.findByIdempotencyKey(
          this.evidence,
          request.learnerRef,
          request.context.idempotencyKey,
        )
        if (replay) return this.replay(request, replay)
      }
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '间隔复测结果暂时无法保存')
    }
  }

  private async recordWrongQuestions(
    store: SpacedRetestStore,
    request: SpacedRetestRecordRequest,
    questionById: Map<number, { id: number; correctAnswer: string }>,
    gradeByRef: Map<string, boolean>,
    userId: number,
    lessonId: number,
    occurredAt: Date,
  ): Promise<string[]> {
    const wrongQuestionRefs: string[] = []
    for (const response of request.responses) {
      if (gradeByRef.get(response.questionRef) !== false) continue
      const questionId = requireCanonicalNumericLearningRef(response.questionRef, 'question')
      const question = questionById.get(questionId)!
      const existing = await store.wrongQuestion.findFirst({ where: { userId, questionId } })
      if (existing) {
        await store.wrongQuestion.update({
          where: { id: existing.id },
          data: {
            wrongCount: { increment: 1 },
            userAnswer: response.answer,
            correctAnswer: question.correctAnswer,
            errorReason: '间隔复测错误',
            isMastered: 0,
            lastWrongAt: occurredAt,
          },
        })
        wrongQuestionRefs.push(`wrong-question:${existing.id}`)
      } else {
        const created = await store.wrongQuestion.create({
          data: {
            userId,
            questionId,
            sourceType: 'practice',
            sourceId: lessonId,
            userAnswer: response.answer,
            correctAnswer: question.correctAnswer,
            errorReason: '间隔复测错误',
            wrongCount: 1,
            isMastered: 0,
            lastWrongAt: occurredAt,
          },
        })
        wrongQuestionRefs.push(`wrong-question:${created.id}`)
      }
    }
    return wrongQuestionRefs
  }

  private async findByIdempotencyKey(
    evidence: LearningEvidence,
    learnerRef: string,
    idempotencyKey: string,
  ) {
    const result = await evidence.query({
      learnerRef,
      idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private async findByTaskRef(
    evidence: LearningEvidence,
    request: SpacedRetestRecordRequest,
  ) {
    const result = await evidence.query({
      learnerRef: request.learnerRef,
      behaviorTypes: ['retest_submitted'],
      sourceRef: request.taskRef,
      limit: 1,
    })
    return result.records[0]
  }

  private replay(
    request: { taskRef: string; inputHash: string },
    existing: LearningEvidenceRecord,
  ): SpacedRetestRecordResult {
    const items = existing.evidence?.assessment?.items || []
    const correct = items.filter(item => item.correct).length
    const score = Math.round(correct / items.length * 100)
    if (existing.behaviorType !== 'retest_submitted'
      || existing.source.ref !== request.taskRef
      || existing.evidence?.inputHash !== request.inputHash
      || existing.result.status !== 'completed'
      || items.length !== 3
      || new Set(items.map(item => item.questionRef)).size !== 3
      || score !== existing.result.score
      || (correct === items.length) !== existing.result.correct) {
      throw new LearningCoreError('idempotency_conflict', '间隔复测幂等键与已有记录冲突')
    }
    return {
      stateVersion: existing.result.stateVersion || 3,
      correlationId: existing.correlationId,
      grade: {
        items,
        knowledgePointRefs: existing.knowledgePointRefs,
      },
      knowledgePointRefs: existing.knowledgePointRefs,
      score,
      allCorrect: correct === items.length,
      wrongQuestionRefs: (existing.evidence?.refs || []).filter(ref => (
        ref.startsWith('wrong-question:')
      )),
      evidenceRefs: [existing.evidenceRef],
    }
  }
}
