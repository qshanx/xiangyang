import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import type { MicroAssessmentRecorder } from '../../implementation/ports'
import { LearningCoreError } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import {
  completeWrongQuestionLifecycleCoordination,
  factsCommittedWrongQuestionLifecycleCoordination,
  lifecycleCommittedWrongQuestionLifecycleCoordination,
  prepareWrongQuestionLifecycleCoordination,
} from '../../correction/implementation/wrong-question-lifecycle-coordination'

type WrongQuestionRow = {
  id: number
  correctionStatus: string | null
  stateVersion: number | null
  errorOccurrenceCount: number | null
}

type RecorderStore = {
  $transaction<T>(work: (transaction: RecorderStore) => Promise<T>): Promise<T>
  question: {
    findMany(args: unknown): Promise<Array<{ id: number; correctAnswer: string }>>
  }
  studyRecord: {
    create(args: unknown): Promise<{ id: number }>
  }
  wrongQuestion: {
    findFirst(args: unknown): Promise<WrongQuestionRow | null>
    create(args: unknown): Promise<{ id: number }>
    update(args: unknown): Promise<unknown>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  wrongQuestionLifecycleReceipt: {
    findUnique(args: unknown): Promise<{ inputHash: string } | null>
    create(args: unknown): Promise<unknown>
  }
  wrongQuestionBookRevision: {
    upsert(args: unknown): Promise<unknown>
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
      const coordination = prepareWrongQuestionLifecycleCoordination({
        kind: 'occurrence',
        learnerRef: request.learnerRef,
        questionRef: response.questionRef,
        source: { type: 'practice', ref: request.assessmentRef },
        idempotencyKey: request.context.idempotencyKey,
        occurredAt: request.context.occurredAt,
      })
      const existing = await store.wrongQuestion.findFirst({ where: { userId, questionId } })
      const sourceContextRef = request.unitRef
      const sourceContentVersion = this.hash({
        owner: 'micro-assessment.lifecycle.content.v1',
        assessmentRef: request.assessmentRef,
        questionRef: response.questionRef,
      })
      if (existing) {
        const receipt = await store.wrongQuestionLifecycleReceipt.findUnique({
          where: {
            wrongQuestionId_idempotencyKey: {
              wrongQuestionId: existing.id,
              idempotencyKey: this.lifecycleIdempotencyKey(request.context.idempotencyKey),
            },
          },
        })
        if (receipt) {
          if (receipt.inputHash !== coordination.businessFingerprint) {
            throw new LearningCoreError('idempotency_conflict', '微测错题生命周期幂等键冲突')
          }
          wrongQuestionRefs.push(`wrong-question:${existing.id}`)
          continue
        }
        if (!this.isInitializedLifecycle(existing)) {
          // Historical rows remain on their compatibility path until an explicit backfill;
          // this writer must not invent canonical lifecycle state from legacy counters.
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
          continue
        }
        const stateVersion = existing.stateVersion + 1
        const errorOccurrenceCount = existing.errorOccurrenceCount + 1
        const wrongQuestionRef = `wrong-question:${existing.id}`
        await store.wrongQuestionLifecycleReceipt.create({
          data: this.lifecycleReceipt({
            wrongQuestionId: existing.id,
            wrongQuestionRef,
            inputHash: coordination.businessFingerprint,
            idempotencyKey: request.context.idempotencyKey,
            stateVersion,
            errorOccurrenceCount,
            occurredAt,
          }),
        })
        const updated = await store.wrongQuestion.updateMany({
          where: { id: existing.id, userId, stateVersion: existing.stateVersion },
          data: {
            wrongCount: { increment: 1 },
            userAnswer: response.answer,
            correctAnswer,
            errorReason: '微测错误',
            isMastered: 0,
            lastWrongAt: occurredAt,
            correctionStatus: 'pending',
            stateVersion,
            errorOccurrenceCount,
            lastOccurredAt: occurredAt,
            resolvedAt: null,
            sourceVersion: this.lifecycleSourceVersion({
              sourceContextRef,
              sourceContentVersion,
              stateVersion,
              errorOccurrenceCount,
            }),
            sourceContextRef,
            sourceContentVersion,
          },
        })
        if (updated.count !== 1) {
          throw new LearningCoreError('invalid_state', '错题状态已更新，请刷新后重试')
        }
        await this.bumpBookRevision(store, userId)
        this.completeOccurrenceCoordination(coordination, wrongQuestionRef)
        wrongQuestionRefs.push(wrongQuestionRef)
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
            correctionStatus: 'pending',
            stateVersion: 1,
            errorOccurrenceCount: 1,
            lastOccurredAt: occurredAt,
            resolvedAt: null,
            sourceVersion: this.lifecycleSourceVersion({
              sourceContextRef,
              sourceContentVersion,
              stateVersion: 1,
              errorOccurrenceCount: 1,
            }),
            sourceContextRef,
            sourceContentVersion,
          },
        })
        const wrongQuestionRef = `wrong-question:${created.id}`
        await store.wrongQuestionLifecycleReceipt.create({
          data: this.lifecycleReceipt({
            wrongQuestionId: created.id,
            wrongQuestionRef,
            inputHash: coordination.businessFingerprint,
            idempotencyKey: request.context.idempotencyKey,
            stateVersion: 1,
            errorOccurrenceCount: 1,
            occurredAt,
          }),
        })
        await this.bumpBookRevision(store, userId)
        this.completeOccurrenceCoordination(coordination, wrongQuestionRef)
        wrongQuestionRefs.push(wrongQuestionRef)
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

  private completeOccurrenceCoordination(
    receipt: ReturnType<typeof prepareWrongQuestionLifecycleCoordination>,
    wrongQuestionRef: string,
  ): void {
    completeWrongQuestionLifecycleCoordination(
      lifecycleCommittedWrongQuestionLifecycleCoordination(
        factsCommittedWrongQuestionLifecycleCoordination(receipt, wrongQuestionRef),
      ),
    )
  }

  private async bumpBookRevision(store: RecorderStore, userId: number): Promise<void> {
    await store.wrongQuestionBookRevision.upsert({
      where: { userId },
      create: { userId, revision: 1 },
      update: { revision: { increment: 1 } },
    })
  }

  private lifecycleIdempotencyKey(idempotencyKey: string): string {
    return this.hash({ owner: 'micro-assessment.lifecycle.v1', idempotencyKey })
  }

  private lifecycleReceipt(input: {
    wrongQuestionId: number
    wrongQuestionRef: string
    inputHash: string
    idempotencyKey: string
    stateVersion: number
    errorOccurrenceCount: number
    occurredAt: Date
  }) {
    return {
      wrongQuestionId: input.wrongQuestionId,
      idempotencyKey: this.lifecycleIdempotencyKey(input.idempotencyKey),
      inputHash: input.inputHash,
      resultStatus: 'pending',
      resultStateVersion: input.stateVersion,
      resultErrorOccurrenceCount: input.errorOccurrenceCount,
      resultLastOccurredAt: input.occurredAt,
      reviewRef: this.hash({
        owner: 'micro-assessment.lifecycle.receipt.v1',
        wrongQuestionRef: input.wrongQuestionRef,
        idempotencyKey: input.idempotencyKey,
      }),
      createdAt: input.occurredAt,
    }
  }

  private lifecycleSourceVersion(input: {
    sourceContextRef: string
    sourceContentVersion: string
    stateVersion: number
    errorOccurrenceCount: number
  }): string {
    return this.hash({
      owner: 'micro-assessment.lifecycle.state.v1',
      sourceContextRef: input.sourceContextRef,
      sourceContentVersion: input.sourceContentVersion,
      stateVersion: input.stateVersion,
      status: 'pending',
      errorOccurrenceCount: input.errorOccurrenceCount,
    })
  }

  private isInitializedLifecycle(row: WrongQuestionRow): row is WrongQuestionRow & {
    correctionStatus: 'pending' | 'resolved'
    stateVersion: number
    errorOccurrenceCount: number
  } {
    return (row.correctionStatus === 'pending' || row.correctionStatus === 'resolved')
      && row.stateVersion !== null && Number.isSafeInteger(row.stateVersion) && row.stateVersion >= 1
      && row.errorOccurrenceCount !== null && Number.isSafeInteger(row.errorOccurrenceCount) && row.errorOccurrenceCount >= 1
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

}
