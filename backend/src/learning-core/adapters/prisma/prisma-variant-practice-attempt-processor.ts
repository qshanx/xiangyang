import { createHash } from 'node:crypto'
import type { LearningEvidence } from '../../evidence/public/v1'
import { LearningCoreError } from '../../public/v1'
import type {
  VariantPracticeAttemptProcessor,
  VariantPracticeAttemptRequest,
  VariantPracticeAttemptResult,
} from '../../implementation/ports'

type OriginalWrongQuestion = {
  id: number
  userId: number
  questionId: number
  sourceId: number | null
  isMastered: number
  question: {
    id: number
    knowledgePointId: number | null
    knowledgePoints: Array<{ knowledgePointId: number }>
  }
}

type VariantQuestion = {
  id: number
  chapterId: number | null
  correctAnswer: string
  analysis: string | null
  knowledgePointId: number | null
  knowledgePoints: Array<{ knowledgePointId: number }>
}

type VariantPracticeStore = {
  $transaction<T>(work: (transaction: VariantPracticeStore) => Promise<T>): Promise<T>
  wrongQuestion: {
    findFirst(args: unknown): Promise<(OriginalWrongQuestion | { id: number }) | null>
    create(args: unknown): Promise<{ id: number }>
    update(args: unknown): Promise<{ id: number }>
  }
  question: {
    findFirst(args: unknown): Promise<VariantQuestion | null>
  }
  studyRecord: {
    create(args: unknown): Promise<{ id: number }>
  }
}

type BindEvidenceTransaction = (transaction: unknown) => LearningEvidence

class ReplayVariantPractice extends Error {}

export class PrismaVariantPracticeAttemptProcessor implements VariantPracticeAttemptProcessor {
  constructor(
    private readonly store: VariantPracticeStore,
    private readonly evidence: LearningEvidence,
    private readonly bindEvidenceTransaction: BindEvidenceTransaction,
  ) {}

  async submit(request: VariantPracticeAttemptRequest): Promise<VariantPracticeAttemptResult> {
    const inputHash = this.inputHash(request)
    const existing = await this.findExisting(request)
    if (existing) return this.replay(request, inputHash, existing)

    try {
      return await this.store.$transaction(async transaction => {
        const { userId, lessonId, questionId, original, variant } = await this.loadAttempt(
          transaction,
          request,
        )
        const correct = request.answer === variant.correctAnswer.trim().toUpperCase()
        const occurredAt = new Date(request.context.occurredAt)
        const studyRecord = await transaction.studyRecord.create({
          data: {
            userId,
            activityType: 'practice',
            contentType: 'lesson',
            contentId: lessonId,
            durationMinutes: 0,
            recordDate: occurredAt,
            result: {
              total: 1,
              correct: correct ? 1 : 0,
              accuracy: correct ? 100 : 0,
              practiceType: 'variant',
              wrongQuestionRef: request.wrongQuestionRef,
              questionRef: request.questionRef,
            },
          },
        })
        const newWrongQuestionRef = correct
          ? undefined
          : await this.recordWrongQuestion(
              transaction,
              userId,
              lessonId,
              questionId,
              request.answer,
              variant.correctAnswer,
              occurredAt,
            )
        const receipt = await this.bindEvidenceTransaction(transaction).record([{
          idempotencyKey: request.context.idempotencyKey,
          learnerRef: request.learnerRef,
          behaviorType: 'practice_submitted',
          source: {
            type: 'practice',
            ref: `variant-practice:${request.wrongQuestionRef}:${request.questionRef}`,
          },
          contentRefs: [request.unitRef, request.questionRef],
          knowledgePointRefs: this.knowledgePointRefs(variant),
          occurredAt: request.context.occurredAt,
          result: {
            status: 'completed',
            stateVersion: studyRecord.id,
            score: correct ? 100 : 0,
            correct,
          },
          evidence: {
            refs: [
              request.questionRef,
              `study-record:${studyRecord.id}`,
              ...(newWrongQuestionRef ? [newWrongQuestionRef] : []),
            ],
            inputHash,
          },
        }], {
          requestId: request.context.requestId,
          correlationId: request.context.correlationId,
          ...(request.context.causationId
            ? { causationId: request.context.causationId }
            : {}),
        })
        if (receipt.results[0].status === 'conflict') {
          throw new LearningCoreError('idempotency_conflict', '变式题幂等键与已有记录冲突')
        }
        if (receipt.results[0].status === 'duplicate') throw new ReplayVariantPractice()

        return {
          stateVersion: studyRecord.id,
          correct,
          correctAnswer: variant.correctAnswer,
          analysis: variant.analysis,
          evidenceRefs: [receipt.results[0].evidenceRef],
        }
      })
    } catch (error) {
      if (error instanceof ReplayVariantPractice || (error as { code?: string }).code === 'P2002') {
        const replay = await this.findExisting(request)
        if (replay) return this.replay(request, inputHash, replay)
      }
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '变式题结果暂时无法保存')
    }
  }

  private async recordWrongQuestion(
    store: VariantPracticeStore,
    userId: number,
    lessonId: number,
    questionId: number,
    userAnswer: string,
    correctAnswer: string,
    occurredAt: Date,
  ): Promise<string> {
    const existing = await store.wrongQuestion.findFirst({ where: { userId, questionId } })
    if (existing) {
      const updated = await store.wrongQuestion.update({
        where: { id: existing.id },
        data: {
          wrongCount: { increment: 1 },
          userAnswer,
          correctAnswer,
          errorReason: '变式题错误',
          isMastered: 0,
          masteredAt: null,
          lastWrongAt: occurredAt,
        },
      })
      return `wrong-question:${updated.id}`
    }
    const created = await store.wrongQuestion.create({
      data: {
        userId,
        questionId,
        sourceType: 'practice',
        sourceId: lessonId,
        userAnswer,
        correctAnswer,
        errorReason: '变式题错误',
        wrongCount: 1,
        isMastered: 0,
        lastWrongAt: occurredAt,
      },
    })
    return `wrong-question:${created.id}`
  }

  private async findExisting(request: VariantPracticeAttemptRequest) {
    const result = await this.evidence.query({
      learnerRef: request.learnerRef,
      idempotencyKey: request.context.idempotencyKey,
      limit: 1,
    })
    return result.records[0]
  }

  private async replay(
    request: VariantPracticeAttemptRequest,
    inputHash: string,
    existing: Awaited<ReturnType<PrismaVariantPracticeAttemptProcessor['findExisting']>>,
  ): Promise<VariantPracticeAttemptResult> {
    const expectedSource = `variant-practice:${request.wrongQuestionRef}:${request.questionRef}`
    if (!existing
      || existing.behaviorType !== 'practice_submitted'
      || existing.source.ref !== expectedSource
      || existing.evidence?.inputHash !== inputHash
      || existing.result.status === 'failed') {
      throw new LearningCoreError('idempotency_conflict', '变式题幂等键与已有记录冲突')
    }
    const { variant } = await this.loadAttempt(this.store, request)
    return {
      stateVersion: existing.result.stateVersion || 1,
      correct: existing.result.correct,
      correctAnswer: variant.correctAnswer,
      analysis: variant.analysis,
      evidenceRefs: [existing.evidenceRef],
    }
  }

  private async loadAttempt(
    store: VariantPracticeStore,
    request: VariantPracticeAttemptRequest,
  ) {
    const userId = this.readNumericRef(request.learnerRef, 'student')
    const lessonId = this.readNumericRef(request.unitRef, 'lesson')
    const wrongQuestionId = this.readNumericRef(request.wrongQuestionRef, 'wrong-question')
    const questionId = this.readNumericRef(request.questionRef, 'question')
    const original = await store.wrongQuestion.findFirst({
      where: { id: wrongQuestionId, userId, sourceId: lessonId, isMastered: 1 },
      include: {
        question: {
          select: {
            id: true,
            knowledgePointId: true,
            knowledgePoints: { select: { knowledgePointId: true } },
          },
        },
      },
    }) as OriginalWrongQuestion | null
    if (!original) throw new LearningCoreError('invalid_state', '完成原错题订正后才能提交变式题')
    if (original.questionId === questionId) {
      throw new LearningCoreError('invalid_command', '变式题不能与原错题相同')
    }
    const originalKnowledgePointIds = this.knowledgePointIds(original.question)
    if (originalKnowledgePointIds.length === 0) {
      throw new LearningCoreError('invalid_state', '原错题缺少可用的知识点')
    }
    const variant = await store.question.findFirst({
      where: {
        id: questionId,
        chapterId: lessonId,
        status: 1,
        OR: [
          { knowledgePointId: { in: originalKnowledgePointIds } },
          { knowledgePoints: { some: { knowledgePointId: { in: originalKnowledgePointIds } } } },
        ],
      },
      select: {
        id: true,
        chapterId: true,
        correctAnswer: true,
        analysis: true,
        knowledgePointId: true,
        knowledgePoints: { select: { knowledgePointId: true } },
      },
    })
    if (!variant) throw new LearningCoreError('not_found', '变式题不存在或与原错题无关')
    return { userId, lessonId, questionId, original, variant }
  }

  private knowledgePointIds(question: {
    knowledgePointId: number | null
    knowledgePoints: Array<{ knowledgePointId: number }>
  }): number[] {
    return [...new Set([
      question.knowledgePointId,
      ...question.knowledgePoints.map(item => item.knowledgePointId),
    ].filter((id): id is number => id !== null))]
  }

  private knowledgePointRefs(question: VariantQuestion): string[] {
    return this.knowledgePointIds(question).map(id => `knowledge-point:${id}`)
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
    }
    return value
  }

  private inputHash(request: VariantPracticeAttemptRequest): string {
    return createHash('sha256').update(JSON.stringify({
      unitRef: request.unitRef,
      wrongQuestionRef: request.wrongQuestionRef,
      questionRef: request.questionRef,
      answer: request.answer,
    })).digest('hex')
  }
}
