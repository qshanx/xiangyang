import { Prisma, type PrismaClient } from '@prisma/client'
import { LearningCoreError, type LearningRoundResult, type MicroAssessmentOutcome, type TeachbackOutcome, type CorrectionOutcome, type VariantPracticeOutcome, type SpacedRetestOutcome } from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type {
  LearningRoundStore,
  LearningRoundTransaction,
  StoredLearningRound,
} from '../implementation/learning-round-handler'

type RoundRow = {
  id: number
  learnerId: number
  source: string
  taskRef: string | null
  wrongQuestionRef: string | null
  sourceRevision: string | null
  cycleRef: string | null
  taskEffectReceipt: unknown
  lessonId: number | null
  courseId: number | null
  knowledgePointId: number | null
  goalVersion: string
  state: string
  phase: string
  microAssessmentSelectionRef: string | null
  microAssessmentSnapshot: unknown
  pendingMicroAssessment: unknown
  pendingCorrection: unknown
  pendingVariantPractice: unknown
  pendingTeachback: unknown
  lowScoreRecovery: unknown
  roundVersion: number
  createdAt: Date
  updatedAt: Date
}
type ReceiptRow = {
  learnerId: number
  idempotencyKey: string
  commandFingerprint: string
  roundId: number
  resultSnapshot: unknown
}
type RoundPrisma = {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  learningRound: {
    findFirst(args: unknown): Promise<RoundRow | null>
    create(args: unknown): Promise<RoundRow>
    update(args: unknown): Promise<RoundRow>
  }
  learningRoundCommandReceipt: {
    findFirst(args: unknown): Promise<ReceiptRow | null>
    create(args: unknown): Promise<unknown>
  }
}
type RoundStorePrisma = RoundPrisma & {
  $transaction<T>(work: (transaction: RoundPrisma) => Promise<T>): Promise<T>
}

const ROUND_SELECT = {
  id: true, learnerId: true, source: true, taskRef: true, wrongQuestionRef: true, sourceRevision: true, cycleRef: true, taskEffectReceipt: true, lessonId: true, courseId: true,
  knowledgePointId: true, goalVersion: true, state: true, phase: true,
  microAssessmentSelectionRef: true, microAssessmentSnapshot: true, pendingMicroAssessment: true, pendingCorrection: true, pendingVariantPractice: true, pendingTeachback: true, lowScoreRecovery: true,
  roundVersion: true, createdAt: true, updatedAt: true,
} as const

/** Prisma-only state adapter. The partial active unique index lives in the additive migration. */
export class PrismaLearningRoundStore implements LearningRoundStore {
  constructor(private readonly prisma: RoundStorePrisma) {}

  async transaction<T>(learnerRef: string, work: (transaction: LearningRoundTransaction) => Promise<T>) {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    try {
      return await this.prisma.$transaction(async transaction => {
        // Prisma binds JS numbers as bigint; PostgreSQL only has the two-int advisory-lock overload.
        await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1::integer, $2::integer)', 20260828, learnerId)
        return work(this.bind(transaction, learnerId))
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      const unavailable = new LearningCoreError('dependency_unavailable', '学习轮次暂时无法保存') as LearningCoreError & { cause?: unknown }
      unavailable.cause = error
      throw unavailable
    }
  }

  async readRound(learnerRef: string, roundRef: string) {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    const id = requireCanonicalNumericLearningRef(roundRef, 'learning-round')
    try {
      const row = await this.prisma.learningRound.findFirst({
        where: { id, learnerId }, select: ROUND_SELECT,
      })
      return row ? this.toRound(row) : null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习轮次暂时无法读取')
    }
  }

  async readActive(learnerRef: string) {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    try {
      const row = await this.prisma.learningRound.findFirst({
        where: { learnerId, state: 'active' }, select: ROUND_SELECT,
      })
      return row ? this.toRound(row) : null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习轮次暂时无法读取')
    }
  }

  async readCompletedTeacherKnowledgeTask(learnerRef: string, taskRef: string) {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    requireCanonicalNumericLearningRef(taskRef, 'daily-task')
    try {
      const row = await this.prisma.learningRound.findFirst({
        where: {
          learnerId, taskRef, source: 'teacher_task', state: 'completed',
          lessonId: { not: null }, knowledgePointId: { not: null },
        },
        select: ROUND_SELECT,
      })
      return row ? this.toRound(row) : null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习轮次暂时无法读取')
    }
  }

  async readLatestCompletedLesson(learnerRef: string) {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    try {
      const row = await this.prisma.learningRound.findFirst({
        where: { learnerId, state: 'completed', lessonId: { not: null } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        select: ROUND_SELECT,
      })
      const round = row ? this.toRound(row) : null
      return round?.lessonRef && round.knowledgePointRef
        ? { lessonRef: round.lessonRef, knowledgePointRef: round.knowledgePointRef, updatedAt: round.updatedAt }
        : null
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习轮次暂时无法读取')
    }
  }

  private bind(transaction: RoundPrisma, learnerId: number): LearningRoundTransaction {
    const readRound = async (roundRef: string) => {
      const row = await transaction.learningRound.findFirst({
        where: { id: requireCanonicalNumericLearningRef(roundRef, 'learning-round'), learnerId },
        select: ROUND_SELECT,
      })
      return row ? this.toRound(row) : null
    }
    return {
      readRound,
      readActive: async () => {
        const row = await transaction.learningRound.findFirst({ where: { learnerId, state: 'active' }, select: ROUND_SELECT })
        return row ? this.toRound(row) : null
      },
      readByTarget: async request => {
        const row = await transaction.learningRound.findFirst({
          where: {
            learnerId,
            source: request.source,
            ...(request.taskRef === undefined ? { taskRef: null } : { taskRef: request.taskRef }),
            ...(request.wrongQuestionRef === undefined ? { wrongQuestionRef: null } : { wrongQuestionRef: request.wrongQuestionRef }),
            ...(request.lessonRef === undefined ? { lessonId: null } : { lessonId: requireCanonicalNumericLearningRef(request.lessonRef, 'lesson') }),
            ...(request.knowledgePointRef === undefined ? { knowledgePointId: null } : { knowledgePointId: requireCanonicalNumericLearningRef(request.knowledgePointRef, 'knowledge-point') }),
          },
          select: ROUND_SELECT,
        })
        return row ? this.toRound(row) : null
      },
      readReceipt: async request => {
        const row = await transaction.learningRoundCommandReceipt.findFirst({
          where: { learnerId, idempotencyKey: request.idempotencyKey },
          select: { learnerId: true, idempotencyKey: true, commandFingerprint: true, roundId: true, resultSnapshot: true },
        })
        if (!row) return null
        const snapshot = this.readReceiptSnapshot(row.resultSnapshot)
        if (row.learnerId !== learnerId || row.idempotencyKey !== request.idempotencyKey
          || !Number.isSafeInteger(row.roundId) || row.roundId < 1 || !snapshot
          || snapshot.result.roundRef !== `learning-round:${row.roundId}`) {
          throw new LearningCoreError('dependency_unavailable', '学习轮次收据无效')
        }
        return {
          learnerRef: `student:${row.learnerId}`,
          idempotencyKey: row.idempotencyKey,
          fingerprint: row.commandFingerprint,
          roundRef: `learning-round:${row.roundId}`,
          binding: snapshot.result.target.kind === 'knowledge_point'
            ? {
                kind: 'knowledge_point' as const,
                lessonRef: snapshot.result.target.lessonRef,
                courseRef: snapshot.result.target.courseRef,
                knowledgePointRef: snapshot.result.target.knowledgePointRef,
                goalVersion: snapshot.result.goalVersion,
              }
            : snapshot.result.target.kind === 'wrong_question_correction'
              ? {
                  kind: 'wrong_question_correction' as const,
                  wrongQuestionRef: snapshot.result.target.wrongQuestionRef,
                  goalVersion: snapshot.result.goalVersion,
                }
              : {
                kind: 'teacher_task' as const,
                taskRef: snapshot.result.target.taskRef,
                targetRef: snapshot.result.target.targetRef,
                publicationRef: snapshot.result.target.publicationRef,
                goalVersion: snapshot.result.goalVersion,
              },
          result: snapshot.result,
          ...(snapshot.microOutcome ? { microOutcome: snapshot.microOutcome } : {}),
          ...(snapshot.correctionOutcome ? { correctionOutcome: snapshot.correctionOutcome } : {}),
          ...(snapshot.variantPracticeOutcome ? { variantPracticeOutcome: snapshot.variantPracticeOutcome } : {}),
          ...(snapshot.teachbackOutcome ? { teachbackOutcome: snapshot.teachbackOutcome } : {}),
          ...(snapshot.spacedRetestOutcome ? { spacedRetestOutcome: snapshot.spacedRetestOutcome } : {}),
        }
      },
      createRound: async round => {
        const row = await transaction.learningRound.create({
          data: {
            learnerId,
            source: round.source,
            taskRef: round.taskRef ?? null,
            wrongQuestionRef: round.wrongQuestionRef ?? null,
            sourceRevision: round.sourceRevision ?? null,
            cycleRef: round.cycleRef ?? null,
            taskEffectReceipt: round.taskEffectReceipt === undefined ? Prisma.DbNull : round.taskEffectReceipt,
            lessonId: round.lessonRef === undefined ? null : requireCanonicalNumericLearningRef(round.lessonRef, 'lesson'),
            courseId: round.courseRef === undefined ? null : requireCanonicalNumericLearningRef(round.courseRef, 'course'),
            knowledgePointId: round.knowledgePointRef === undefined ? null : requireCanonicalNumericLearningRef(round.knowledgePointRef, 'knowledge-point'),
            goalVersion: round.goalVersion,
            state: round.state,
            phase: round.phase,
            microAssessmentSelectionRef: round.microAssessment?.selectionRef ?? null,
            microAssessmentSnapshot: round.microAssessment ?? null,
            pendingMicroAssessment: round.pendingMicroAssessment ?? null,
            pendingCorrection: round.pendingCorrection ?? null,
            pendingVariantPractice: round.pendingVariantPractice ?? null,
            pendingTeachback: round.pendingTeachback ?? null,
            lowScoreRecovery: round.lowScoreRecovery ?? null,
            roundVersion: round.roundVersion,
            createdAt: new Date(round.createdAt),
            updatedAt: new Date(round.updatedAt),
          },
          select: ROUND_SELECT,
        })
        return this.toRound(row)
      },
      updateRound: async round => {
        const roundId = requireCanonicalNumericLearningRef(round.roundRef, 'learning-round')
        const owned = await transaction.learningRound.findFirst({
          where: { id: roundId, learnerId }, select: ROUND_SELECT,
        })
        if (!owned) throw new LearningCoreError('not_found', '学习轮次不存在')
        const row = await transaction.learningRound.update({
          where: { id: roundId },
          data: {
            goalVersion: round.goalVersion,
            taskRef: round.taskRef ?? null,
            wrongQuestionRef: round.wrongQuestionRef ?? null,
            sourceRevision: round.sourceRevision ?? null,
            cycleRef: round.cycleRef ?? null,
            taskEffectReceipt: round.taskEffectReceipt === undefined ? Prisma.DbNull : round.taskEffectReceipt,
            state: round.state,
            phase: round.phase,
            microAssessmentSelectionRef: round.microAssessment?.selectionRef ?? null,
            microAssessmentSnapshot: round.microAssessment ?? null,
            pendingMicroAssessment: round.pendingMicroAssessment ?? null,
            pendingCorrection: round.pendingCorrection ?? null,
            pendingVariantPractice: round.pendingVariantPractice ?? null,
            pendingTeachback: round.pendingTeachback ?? null,
            lowScoreRecovery: round.lowScoreRecovery ?? null,
            roundVersion: round.roundVersion,
            updatedAt: new Date(round.updatedAt),
          },
          select: ROUND_SELECT,
        })
        if (row.learnerId !== learnerId) throw new LearningCoreError('dependency_unavailable', '学习轮次记录归属异常')
        return this.toRound(row)
      },
      writeReceipt: async receipt => {
        await transaction.learningRoundCommandReceipt.create({
          data: {
            learnerId,
            idempotencyKey: receipt.idempotencyKey,
            commandFingerprint: receipt.fingerprint,
            roundId: requireCanonicalNumericLearningRef(receipt.roundRef, 'learning-round'),
            resultSnapshot: receipt.microOutcome || receipt.correctionOutcome || receipt.variantPracticeOutcome || receipt.teachbackOutcome || receipt.spacedRetestOutcome
              ? { roundRef: receipt.result.roundRef, result: receipt.result, ...(receipt.microOutcome ? { microOutcome: receipt.microOutcome } : {}), ...(receipt.correctionOutcome ? { correctionOutcome: receipt.correctionOutcome } : {}), ...(receipt.variantPracticeOutcome ? { variantPracticeOutcome: receipt.variantPracticeOutcome } : {}), ...(receipt.teachbackOutcome ? { teachbackOutcome: receipt.teachbackOutcome } : {}), ...(receipt.spacedRetestOutcome ? { spacedRetestOutcome: receipt.spacedRetestOutcome } : {}) }
              : receipt.result as object,
          },
          select: { learnerId: true },
        })
      },
    }
  }

  private toRound(row: RoundRow): StoredLearningRound {
    if (!['self_lesson', 'teacher_task', 'spaced_retest_task', 'wrong_question'].includes(row.source)
      || !['active', 'paused', 'completed'].includes(row.state)
      || !['explanation', 'micro_assessment', 'correction', 'variant_practice', 'teachback', 'spaced_retest_reteach', 'completed'].includes(row.phase)
      || !Number.isInteger(row.roundVersion) || row.roundVersion < 1) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次记录无效')
    }
    const microAssessment = row.microAssessmentSelectionRef === null && row.microAssessmentSnapshot === null
      ? undefined
      : this.readMicroAssessment(row.microAssessmentSelectionRef, row.microAssessmentSnapshot)
    const pendingMicroAssessment = row.pendingMicroAssessment === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingMicroAssessment)
    const pendingCorrection = row.pendingCorrection === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingCorrection)
    const pendingVariantPractice = row.pendingVariantPractice === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingVariantPractice)
    const pendingTeachback = row.pendingTeachback === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingTeachback)
    const lowScoreRecovery = row.lowScoreRecovery === null
      ? undefined
      : this.readLowScoreRecovery(row.lowScoreRecovery)
    const taskEffectReceipt = row.taskEffectReceipt == null ? undefined : this.readTaskEffectReceipt(row.taskEffectReceipt)
    const hasKnowledgeTarget = row.lessonId !== null || row.courseId !== null || row.knowledgePointId !== null
    const isWrongQuestionSource = row.source === 'wrong_question'
    if ((hasKnowledgeTarget && (row.lessonId === null || row.courseId === null || row.knowledgePointId === null))
      || (!hasKnowledgeTarget && row.source !== 'teacher_task' && !(isWrongQuestionSource && ['correction', 'completed'].includes(row.phase)))
      || (isWrongQuestionSource && (!isCanonicalNumericLearningRef(row.wrongQuestionRef, 'wrong-question') || !/^[a-f0-9]{64}$/.test(row.sourceRevision || '') || row.taskRef || row.cycleRef || taskEffectReceipt))
      || (!isWrongQuestionSource && row.wrongQuestionRef !== null)
      || (!hasKnowledgeTarget && row.source === 'teacher_task' && (!row.taskRef || !row.sourceRevision || row.cycleRef || microAssessment || lowScoreRecovery
        || pendingMicroAssessment || pendingCorrection || pendingVariantPractice || pendingTeachback
        || (taskEffectReceipt && (!taskEffectReceipt.targetRef || !taskEffectReceipt.publicationRef || row.state !== 'completed' || row.phase !== 'completed'))
        || (!taskEffectReceipt && row.state === 'completed')))
      || (row.source !== 'spaced_retest_task' && row.source !== 'teacher_task' && taskEffectReceipt)
      || (pendingMicroAssessment && row.phase !== 'micro_assessment')
      || (row.phase === 'micro_assessment' && !microAssessment)
      || (row.phase === 'correction' && !lowScoreRecovery)
      || (row.phase === 'variant_practice' && (!lowScoreRecovery || !lowScoreRecovery.variantPractice))
      || (row.phase === 'teachback' && !microAssessment)
      || (row.phase !== 'teachback' && pendingTeachback)
      || (row.phase !== 'correction' && pendingCorrection)
      || (row.phase !== 'variant_practice' && pendingVariantPractice)
      || ([pendingMicroAssessment, pendingCorrection, pendingVariantPractice, pendingTeachback].filter(Boolean).length > 1)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次记录无效')
    }
    return {
      roundRef: `learning-round:${row.id}`,
      learnerRef: `student:${row.learnerId}`,
      source: row.source as StoredLearningRound['source'],
      ...(typeof row.taskRef === 'string' ? { taskRef: row.taskRef } : {}),
      ...(typeof row.wrongQuestionRef === 'string' ? { wrongQuestionRef: row.wrongQuestionRef } : {}),
      ...(typeof row.sourceRevision === 'string' ? { sourceRevision: row.sourceRevision } : {}),
      ...(typeof row.cycleRef === 'string' ? { cycleRef: row.cycleRef } : {}),
      ...(taskEffectReceipt ? { taskEffectReceipt } : {}),
      ...(hasKnowledgeTarget ? {
        lessonRef: `lesson:${row.lessonId!}`,
        courseRef: `course:${row.courseId!}`,
        knowledgePointRef: `knowledge-point:${row.knowledgePointId!}`,
      } : {}),
      goalVersion: row.goalVersion,
      state: row.state as StoredLearningRound['state'],
      phase: row.phase as StoredLearningRound['phase'],
      ...(microAssessment ? { microAssessment } : {}),
      ...(pendingMicroAssessment ? { pendingMicroAssessment } : {}),
      ...(pendingCorrection ? { pendingCorrection } : {}),
      ...(pendingVariantPractice ? { pendingVariantPractice } : {}),
      ...(pendingTeachback ? { pendingTeachback } : {}),
      ...(lowScoreRecovery ? { lowScoreRecovery } : {}),
      roundVersion: row.roundVersion,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private readTaskEffectReceipt(value: unknown): NonNullable<StoredLearningRound['taskEffectReceipt']> {
    const record = this.record(value)
    if (!record || !isCanonicalNumericLearningRef(record.effectRef, 'learning-evidence')
      || typeof record.correlationId !== 'string' || record.correlationId.length === 0
      || typeof record.sourceRevision !== 'string' || !/^[a-f0-9]{64}$/.test(record.sourceRevision)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次任务完成回执无效')
    }
    if ((record.targetRef === undefined) !== (record.publicationRef === undefined)
      || (record.targetRef !== undefined && (!isCanonicalNumericLearningRef(record.targetRef, 'teacher-task-target')
        || !isCanonicalNumericLearningRef(record.publicationRef, 'teacher-task-publication')))) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次任务完成回执无效')
    }
    return {
      effectRef: record.effectRef as string, correlationId: record.correlationId as string, sourceRevision: record.sourceRevision as string,
      ...(record.targetRef === undefined ? {} : { targetRef: record.targetRef as string, publicationRef: record.publicationRef as string }),
    }
  }

  private readLowScoreRecovery(value: unknown): NonNullable<StoredLearningRound['lowScoreRecovery']> {
    const record = this.record(value)
    const corrections = record?.corrections
    const correctionIndex = record?.correctionIndex
    const variant = record?.variantPractice === undefined ? undefined : this.record(record.variantPractice)
    if (!record || !Array.isArray(corrections) || corrections.length === 0
      || !Number.isSafeInteger(correctionIndex) || (correctionIndex as number) < 0 || (correctionIndex as number) >= corrections.length
      || corrections.some(item => {
        const correction = this.record(item)
        return !correction || !isCanonicalNumericLearningRef(correction.wrongQuestionRef, 'wrong-question')
          || !isCanonicalNumericLearningRef(correction.questionRef, 'question')
      })
      || (variant && (!isCanonicalNumericLearningRef(variant.questionRef, 'question')
        || typeof variant.type !== 'string' || typeof variant.title !== 'string'
        || !Number.isSafeInteger(variant.difficulty) || !Array.isArray(variant.options)))) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次低分恢复快照无效')
    }
    return {
      corrections: corrections.map(item => {
        const correction = this.record(item)!
        return { wrongQuestionRef: correction.wrongQuestionRef as string, questionRef: correction.questionRef as string }
      }),
      correctionIndex: correctionIndex as number,
      ...(variant ? { variantPractice: {
        questionRef: variant.questionRef as string,
        type: variant.type as string,
        title: variant.title as string,
        difficulty: variant.difficulty as number,
        options: variant.options as Array<{ label: string; content: string }>,
      } } : {}),
    }
  }

  private isResult(value: unknown): value is LearningRoundResult {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const result = value as Record<string, unknown>
    const target = this.record(result.target)
    const primaryAction = this.record(result.primaryAction)
    const recoveryAction = this.record(result.recoveryAction)
    const correction = this.record(result.correction)
    const correctionOrdinal = correction?.ordinal
    const contentRefs = target?.contentRefs
    const completionPath = target?.completionPath
    const state = result.state
    const phase = result.phase
    const expectedAction = state === 'paused' ? 'resume_learning'
      : state === 'completed' || phase === 'completed' ? 'view_spaced_retest'
        : phase === 'teachback' ? 'explain_reasoning'
          : phase === 'variant_practice' ? 'submit_variant_practice'
            : phase === 'correction' ? 'submit_correction'
          : phase === 'micro_assessment' ? 'submit_micro_assessment'
            : 'continue_explanation'
    const common = isCanonicalNumericLearningRef(result.roundRef, 'learning-round')
      && typeof result.goalVersion === 'string' && /^[a-f0-9]{64}$/.test(result.goalVersion)
      && Number.isSafeInteger(result.roundVersion) && (result.roundVersion as number) > 0
      && (state === 'active' || state === 'paused' || state === 'completed')
      && ['explanation', 'micro_assessment', 'correction', 'variant_practice', 'teachback', 'spaced_retest_reteach', 'completed'].includes(String(phase))
      && typeof result.correlationId === 'string' && result.correlationId.length > 0
    if (target?.kind === 'teacher_task') {
      return common && target.contract === 'goal-contract.v1' && target.source === 'teacher_task'
        && isCanonicalNumericLearningRef(target.taskRef, 'daily-task')
        && isCanonicalNumericLearningRef(target.targetRef, 'teacher-task-target')
        && isCanonicalNumericLearningRef(target.publicationRef, 'teacher-task-publication')
        && target.completionPolicy === 'student_confirmation'
        && JSON.stringify(target.completionPath) === JSON.stringify(['explanation', 'student_confirmation'])
        && !['lessonRef', 'courseRef', 'lessonTitle', 'knowledgePointRef', 'knowledgePointTitle', 'contentRefs'].some(key => key in target)
        && recoveryAction?.code === 'return_to_tasks'
        && (primaryAction?.code === (state === 'completed' || phase === 'completed' ? 'view_completed_task' : expectedAction)
          || (state === 'active' && phase === 'explanation' && primaryAction?.code === 'complete_teacher_task'))
    }
    if (target?.kind === 'wrong_question_correction') {
      return common && target.contract === 'goal-contract.v1' && target.source === 'wrong_question'
        && isCanonicalNumericLearningRef(target.wrongQuestionRef, 'wrong-question')
        && typeof target.title === 'string' && target.title.length > 0
        && JSON.stringify(target.completionPath) === JSON.stringify(['correction'])
        && !['lessonRef', 'courseRef', 'lessonTitle', 'knowledgePointRef', 'knowledgePointTitle', 'contentRefs', 'taskRef', 'publicationRef', 'targetRef', 'completionPolicy'].some(key => key in target)
        && recoveryAction?.code === 'return_to_wrong_book'
        && primaryAction?.code === expectedAction
    }
    return isCanonicalNumericLearningRef(result.roundRef, 'learning-round')
      && typeof result.goalVersion === 'string' && /^[a-f0-9]{64}$/.test(result.goalVersion)
      && Number.isSafeInteger(result.roundVersion) && (result.roundVersion as number) > 0
      && (state === 'active' || state === 'paused' || state === 'completed')
      && ['explanation', 'micro_assessment', 'correction', 'variant_practice', 'teachback', 'spaced_retest_reteach', 'completed'].includes(String(phase))
      && typeof result.correlationId === 'string' && result.correlationId.length > 0
      && target?.contract === 'goal-contract.v1'
      && target?.kind === 'knowledge_point'
      && ['self_lesson', 'teacher_task', 'spaced_retest_task', 'wrong_question'].includes(String(target.source))
      && isCanonicalNumericLearningRef(target.lessonRef, 'lesson')
      && isCanonicalNumericLearningRef(target.courseRef, 'course')
      && typeof target.lessonTitle === 'string' && target.lessonTitle.length > 0
      && isCanonicalNumericLearningRef(target.knowledgePointRef, 'knowledge-point')
      && typeof target.knowledgePointTitle === 'string' && target.knowledgePointTitle.length > 0
      && Array.isArray(contentRefs) && contentRefs.length > 0
      && contentRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      && new Set(contentRefs).size === contentRefs.length
      && Array.isArray(completionPath)
      && (JSON.stringify(completionPath) === JSON.stringify(['explanation', 'micro_assessment', 'teachback', 'spaced_retest'])
        || (target.source === 'wrong_question' && JSON.stringify(completionPath) === JSON.stringify(['correction', 'variant_practice', 'micro_assessment', 'teachback', 'spaced_retest']))
        || (target.source === 'wrong_question' && JSON.stringify(completionPath) === JSON.stringify(['micro_assessment', 'teachback', 'spaced_retest'])))
      && !['taskRef', 'publicationRef', 'targetRef', 'completionPolicy'].some(key => key in target)
      && (primaryAction?.code === expectedAction
        || (state === 'active' && phase === 'explanation' && primaryAction?.code === 'pause_learning')
        || (state === 'completed' && phase === 'explanation' && primaryAction?.code === 'resume_learning'))
      && ((target.source === 'wrong_question' && recoveryAction?.code === 'return_to_wrong_book')
        || (recoveryAction?.code === 'return_to_lesson' && recoveryAction.lessonRef === target.lessonRef))
      && (phase !== 'correction' || (Boolean(correction)
        && typeof correctionOrdinal === 'number' && Number.isSafeInteger(correctionOrdinal) && correctionOrdinal > 0
        && typeof correction?.type === 'string' && typeof correction?.stem === 'string'
        && Array.isArray(correction?.options)
        && correction!.options.every(option => {
          const safe = this.record(option)
          return Boolean(safe) && typeof safe!.label === 'string' && typeof safe!.content === 'string'
        })))
  }

  private readReceiptSnapshot(value: unknown): { result: LearningRoundResult; microOutcome?: MicroAssessmentOutcome; correctionOutcome?: CorrectionOutcome; variantPracticeOutcome?: VariantPracticeOutcome; teachbackOutcome?: TeachbackOutcome; spacedRetestOutcome?: SpacedRetestOutcome } | null {
    if (this.isResult(value)) return { result: value }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const snapshot = value as Record<string, unknown>
    if (typeof snapshot.roundRef !== 'string' || !this.isResult(snapshot.result)
      || snapshot.roundRef !== snapshot.result.roundRef
      || (snapshot.microOutcome !== undefined && !this.isMicroOutcome(snapshot.microOutcome))
      || (snapshot.correctionOutcome !== undefined && !this.isCorrectionOutcome(snapshot.correctionOutcome))
      || (snapshot.variantPracticeOutcome !== undefined && !this.isVariantPracticeOutcome(snapshot.variantPracticeOutcome))
      || (snapshot.teachbackOutcome !== undefined && !this.isTeachbackOutcome(snapshot.teachbackOutcome))
      || (snapshot.spacedRetestOutcome !== undefined && !this.isSpacedRetestOutcome(snapshot.spacedRetestOutcome))
      || ([snapshot.microOutcome, snapshot.correctionOutcome, snapshot.variantPracticeOutcome, snapshot.teachbackOutcome, snapshot.spacedRetestOutcome].filter(value => value !== undefined).length > 1)) return null
    return {
      result: snapshot.result,
      ...(snapshot.microOutcome ? { microOutcome: snapshot.microOutcome } : {}),
      ...(snapshot.correctionOutcome ? { correctionOutcome: snapshot.correctionOutcome } : {}),
      ...(snapshot.variantPracticeOutcome ? { variantPracticeOutcome: snapshot.variantPracticeOutcome } : {}),
      ...(snapshot.teachbackOutcome ? { teachbackOutcome: snapshot.teachbackOutcome } : {}),
      ...(snapshot.spacedRetestOutcome ? { spacedRetestOutcome: snapshot.spacedRetestOutcome } : {}),
    }
  }

  private isMicroOutcome(value: unknown): value is MicroAssessmentOutcome {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const outcome = value as Record<string, unknown>
    const assessment = this.record(outcome.assessment)
    return isCanonicalNumericLearningRef(outcome.unitId, 'lesson')
      && typeof outcome.correlationId === 'string' && Number.isSafeInteger(outcome.stateVersion)
      && ['learning', 'checking', 'correcting'].includes(String(outcome.state))
      && Boolean(assessment) && typeof assessment?.assessmentRef === 'string'
      && Number.isSafeInteger(assessment?.total) && assessment?.total === 3
      && Number.isSafeInteger(assessment?.correct) && typeof assessment?.score === 'number'
      && Array.isArray(assessment?.items)
      && ['not_mastered', 'reinforcing', 'awaiting_teachback'].includes(String(outcome.mastery))
      && Array.isArray(outcome.wrongQuestionRefs) && Array.isArray(outcome.evidenceRefs)
      && ['reteach', 'correction', 'explain_reasoning'].includes(String(outcome.nextAction))
  }

  private isCorrectionOutcome(value: unknown): value is CorrectionOutcome {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const outcome = value as Record<string, unknown>
    const correction = this.record(outcome.correction)
    return isCanonicalNumericLearningRef(outcome.unitId, 'wrong-question')
      && typeof outcome.correlationId === 'string' && Number.isSafeInteger(outcome.stateVersion)
      && isCanonicalNumericLearningRef(outcome.effectRef, 'learning-evidence')
      && Boolean(correction) && isCanonicalNumericLearningRef(correction?.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(correction?.questionRef, 'question')
      && typeof correction?.correct === 'boolean' && typeof correction?.resolved === 'boolean'
      && typeof correction?.correctAnswer === 'string' && Array.isArray(outcome.evidenceRefs)
      && ['variant_practice', 'repeat_micro_assessment', 'retry_correction'].includes(String(outcome.nextAction))
  }

  private isVariantPracticeOutcome(value: unknown): value is VariantPracticeOutcome {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const outcome = value as Record<string, unknown>
    const variant = this.record(outcome.variantPractice)
    return isCanonicalNumericLearningRef(outcome.unitId, 'lesson')
      && typeof outcome.correlationId === 'string' && Number.isSafeInteger(outcome.stateVersion)
      && Boolean(variant) && isCanonicalNumericLearningRef(variant?.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(variant?.questionRef, 'question')
      && typeof variant?.correct === 'boolean' && typeof variant?.correctAnswer === 'string'
      && Array.isArray(outcome.evidenceRefs)
      && ['repeat_micro_assessment', 'retry_variant_practice'].includes(String(outcome.nextAction))
  }

  private isTeachbackOutcome(value: unknown): value is TeachbackOutcome {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const outcome = value as Record<string, unknown>
    const teachback = this.record(outcome.teachback)
    return isCanonicalNumericLearningRef(outcome.unitId, 'lesson')
      && typeof outcome.correlationId === 'string' && Number.isSafeInteger(outcome.stateVersion)
      && ['checking', 'completed'].includes(String(outcome.state))
      && Boolean(teachback) && typeof teachback?.passed === 'boolean' && typeof teachback?.score === 'number'
      && ['awaiting_teachback', 'initial_mastery'].includes(String(outcome.mastery))
      && Array.isArray(outcome.evidenceRefs)
      && ['explain_reasoning', 'spaced_retest'].includes(String(outcome.nextAction))
  }

  private isSpacedRetestOutcome(value: unknown): value is SpacedRetestOutcome {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const outcome = value as Record<string, unknown>
    const retest = this.record(outcome.retest)
    return isCanonicalNumericLearningRef(outcome.unitId, 'lesson')
      && typeof outcome.correlationId === 'string' && Number.isSafeInteger(outcome.stateVersion)
      && ['completed', 'correcting', 'learning'].includes(String(outcome.state))
      && Boolean(retest) && isCanonicalNumericLearningRef(retest?.taskRef, 'daily-task')
      && retest?.total === 3 && Number.isSafeInteger(retest?.correct) && typeof retest?.score === 'number'
      && Array.isArray(retest?.items) && retest!.items.length === 3
      && ['stable_mastery', 'needs_reinforcement'].includes(String(outcome.mastery))
      && Array.isArray(outcome.wrongQuestionRefs) && Array.isArray(outcome.evidenceRefs)
      && ['continue', 'correction', 'reteach'].includes(String(outcome.nextAction))
  }

  private readMicroAssessment(selectionRef: string | null, value: unknown): NonNullable<StoredLearningRound['microAssessment']> {
    const teacherTaskSelection = typeof selectionRef === 'string' && /^question-selection:[a-f0-9]{40}$/.test(selectionRef)
    const standardSelection = typeof selectionRef === 'string' && (/^learning-round-selection:[a-f0-9]{40}$/.test(selectionRef)
      || /^spaced-retest:daily-task:[1-9]\d*:[a-f0-9]{64}$/.test(selectionRef))
    if ((!teacherTaskSelection && !standardSelection)
      || !value || typeof value !== 'object' || Array.isArray(value)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
    }
    const snapshot = value as Record<string, unknown>
    if (snapshot.selectionRef !== selectionRef || !Array.isArray(snapshot.contentRefs) || !Array.isArray(snapshot.items) || !Array.isArray(snapshot.grades)
      || snapshot.contentRefs.length === 0 || (teacherTaskSelection ? snapshot.items.length !== 5 : ![1, 3].includes(snapshot.items.length))
      || snapshot.grades.length !== snapshot.items.length) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
    }
    const contentRefs = snapshot.contentRefs.map(ref => {
      if (!isCanonicalNumericLearningRef(ref, 'knowledge-base')) throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
      return ref
    })
    const items = snapshot.items.map(item => {
      const record = this.record(item)
      if (!record || !isCanonicalNumericLearningRef(record.questionRef, 'question') || typeof record.type !== 'string' || typeof record.stem !== 'string' || !Array.isArray(record.options)) throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
      const options = record.options.map(option => {
        const value = this.record(option)
        if (!value || typeof value.label !== 'string' || typeof value.content !== 'string') throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
        return { label: value.label, content: value.content }
      })
      return { questionRef: record.questionRef, type: record.type, stem: record.stem, options }
    })
    const grades = snapshot.grades.map(grade => {
      const record = this.record(grade)
      if (!record || !isCanonicalNumericLearningRef(record.questionRef, 'question') || typeof record.correctAnswer !== 'string' || record.correctAnswer.trim().length === 0) throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
      return { questionRef: record.questionRef, correctAnswer: record.correctAnswer }
    })
    if (new Set(contentRefs).size !== contentRefs.length || new Set(items.map(item => item.questionRef)).size !== items.length
      || new Set(grades.map(item => item.questionRef)).size !== grades.length || items.some((item, index) => item.questionRef !== grades[index].questionRef)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
    }
    return { selectionRef, contentRefs, items, grades }
  }

  private readPendingMicroAssessment(value: unknown): NonNullable<StoredLearningRound['pendingMicroAssessment']> {
    const pending = this.record(value)
    if (!pending || typeof pending.idempotencyKey !== 'string' || typeof pending.fingerprint !== 'string'
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(pending.idempotencyKey)
      || !/^[a-f0-9]{64}$/.test(pending.fingerprint)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测收据无效')
    }
    if (pending.occurredAt !== undefined
      && (typeof pending.occurredAt !== 'string' || !Number.isFinite(Date.parse(pending.occurredAt)))) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测收据无效')
    }
    return {
      idempotencyKey: pending.idempotencyKey,
      fingerprint: pending.fingerprint,
      ...(typeof pending.occurredAt === 'string' ? { occurredAt: pending.occurredAt } : {}),
    }
  }

  private record(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  }
}
