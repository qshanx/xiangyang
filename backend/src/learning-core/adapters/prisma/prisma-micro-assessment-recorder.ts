import type { LearningEvidence } from '../../evidence/public/v1'
import type { MicroAssessmentRecorder } from '../../implementation/ports'
import { LearningCoreError } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type RecorderStore = {
  $transaction<T>(work: (transaction: RecorderStore) => Promise<T>): Promise<T>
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

class ReplayMicroAssessment extends Error {
  constructor(readonly result: Awaited<ReturnType<MicroAssessmentRecorder['record']>>) {
    super('replay_micro_assessment')
  }
}

export class PrismaMicroAssessmentRecorder implements MicroAssessmentRecorder {
  constructor(
    private readonly store: RecorderStore,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async record(
    request: Parameters<MicroAssessmentRecorder['record']>[0],
  ): ReturnType<MicroAssessmentRecorder['record']> {
    try {
      return await this.store.$transaction(transaction => this.recordInTransaction(
        transaction,
        request,
      ))
    } catch (error) {
      if (error instanceof ReplayMicroAssessment) return error.result
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '微测结果暂时无法保存')
    }
  }

  private async recordInTransaction(
    store: RecorderStore,
    request: Parameters<MicroAssessmentRecorder['record']>[0],
  ): Promise<Awaited<ReturnType<MicroAssessmentRecorder['record']>>> {
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(request.unitRef, 'lesson')
    const questionIds = request.responses.map(response => (
      requireCanonicalNumericLearningRef(response.questionRef, 'question')
    ))
    const snapshotByRef = new Map((request.trustedGradingSnapshot || []).map(item => [item.questionRef, item]))
    if (request.trustedGradingSnapshot && (snapshotByRef.size !== request.responses.length
      || request.responses.some(response => !snapshotByRef.has(response.questionRef)))) {
      throw new LearningCoreError('invalid_state', '微测固定判分快照不匹配')
    }
    const questions = request.trustedGradingSnapshot ? [] : await store.question.findMany({
      where: { id: { in: questionIds }, chapterId: lessonId, status: 1 },
      select: { id: true, correctAnswer: true },
    })
    const questionById = new Map(questions.map(question => [question.id, question]))
    const gradeByRef = new Map(request.grade.items.map(item => [item.questionRef, item.correct]))
    const total = request.grade.items.length
    const correct = request.grade.items.filter(item => item.correct).length
    const occurredAt = new Date(request.context.occurredAt)

    await store.studyRecord.create({
      data: {
        userId,
        activityType: 'practice',
        contentType: 'lesson',
        contentId: lessonId,
        durationMinutes: 0,
        recordDate: occurredAt,
        result: { total, correct, accuracy: request.score, assessmentRef: request.assessmentRef },
      },
    })

    const wrongQuestionRefs: string[] = []
    for (const response of request.responses) {
      if (gradeByRef.get(response.questionRef) !== false) continue
      const questionId = requireCanonicalNumericLearningRef(response.questionRef, 'question')
      const correctAnswer = snapshotByRef.get(response.questionRef)?.correctAnswer || questionById.get(questionId)?.correctAnswer
      if (!correctAnswer) continue
      const existing = await store.wrongQuestion.findFirst({ where: { userId, questionId } })
      if (existing) {
        await store.wrongQuestion.update({
          where: { id: existing.id },
          data: {
            wrongCount: { increment: 1 },
            userAnswer: response.answer,
            correctAnswer,
            errorReason: '微测错误',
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
            correctAnswer,
            errorReason: '微测错误',
            wrongCount: 1,
            isMastered: 0,
            lastWrongAt: occurredAt,
          },
        })
        wrongQuestionRefs.push(`wrong-question:${created.id}`)
      }
    }

    const receipt = await this.bindEvidenceTransaction(store).record([{
      idempotencyKey: request.context.idempotencyKey,
      learnerRef: request.learnerRef,
      behaviorType: 'practice_submitted',
      source: { type: 'practice', ref: request.assessmentRef },
      contentRefs: request.contentRefs,
      knowledgePointRefs: request.knowledgePointRefs,
      occurredAt: request.context.occurredAt,
      result: {
        status: 'completed',
        stateVersion: 1,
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
        assessment: { items: request.grade.items.map(item => ({ ...item })) },
      },
    }], {
      requestId: request.context.requestId,
      correlationId: request.context.correlationId,
      ...(request.context.causationId ? { causationId: request.context.causationId } : {}),
    })
    const result = {
      wrongQuestionRefs,
      evidenceRefs: receipt.results.map(item => item.evidenceRef),
    }
    if (receipt.results.some(item => item.status === 'conflict')) {
      throw new LearningCoreError('idempotency_conflict', '微测提交幂等键与已有记录冲突')
    }
    if (receipt.results.some(item => item.status === 'duplicate')) {
      throw new ReplayMicroAssessment(result)
    }
    return result
  }

}
