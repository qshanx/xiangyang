import type { PrismaClient } from '@prisma/client'
import { LearningCoreError, type LearningRoundResult, type MicroAssessmentOutcome, type TeachbackOutcome } from '../../public/v1'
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
  lessonId: number
  courseId: number
  knowledgePointId: number
  goalVersion: string
  state: string
  phase: string
  microAssessmentSelectionRef: string | null
  microAssessmentSnapshot: unknown
  pendingMicroAssessment: unknown
  pendingTeachback: unknown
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
  id: true, learnerId: true, source: true, lessonId: true, courseId: true,
  knowledgePointId: true, goalVersion: true, state: true, phase: true,
  microAssessmentSelectionRef: true, microAssessmentSnapshot: true, pendingMicroAssessment: true, pendingTeachback: true,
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
            lessonId: requireCanonicalNumericLearningRef(request.lessonRef, 'lesson'),
            knowledgePointId: requireCanonicalNumericLearningRef(request.knowledgePointRef, 'knowledge-point'),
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
          binding: {
            lessonRef: snapshot.result.target.lessonRef,
            courseRef: snapshot.result.target.courseRef,
            knowledgePointRef: snapshot.result.target.knowledgePointRef,
            goalVersion: snapshot.result.goalVersion,
          },
          result: snapshot.result,
          ...(snapshot.microOutcome ? { microOutcome: snapshot.microOutcome } : {}),
          ...(snapshot.teachbackOutcome ? { teachbackOutcome: snapshot.teachbackOutcome } : {}),
        }
      },
      createRound: async round => {
        const row = await transaction.learningRound.create({
          data: {
            learnerId,
            source: round.source,
            lessonId: requireCanonicalNumericLearningRef(round.lessonRef, 'lesson'),
            courseId: requireCanonicalNumericLearningRef(round.courseRef, 'course'),
            knowledgePointId: requireCanonicalNumericLearningRef(round.knowledgePointRef, 'knowledge-point'),
            goalVersion: round.goalVersion,
            state: round.state,
            phase: round.phase,
            microAssessmentSelectionRef: round.microAssessment?.selectionRef ?? null,
            microAssessmentSnapshot: round.microAssessment ?? null,
            pendingMicroAssessment: round.pendingMicroAssessment ?? null,
            pendingTeachback: round.pendingTeachback ?? null,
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
            state: round.state,
            phase: round.phase,
            microAssessmentSelectionRef: round.microAssessment?.selectionRef ?? null,
            microAssessmentSnapshot: round.microAssessment ?? null,
            pendingMicroAssessment: round.pendingMicroAssessment ?? null,
            pendingTeachback: round.pendingTeachback ?? null,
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
            resultSnapshot: receipt.microOutcome || receipt.teachbackOutcome
              ? { result: receipt.result, ...(receipt.microOutcome ? { microOutcome: receipt.microOutcome } : {}), ...(receipt.teachbackOutcome ? { teachbackOutcome: receipt.teachbackOutcome } : {}) }
              : receipt.result as object,
          },
          select: { learnerId: true },
        })
      },
    }
  }

  private toRound(row: RoundRow): StoredLearningRound {
    if (row.source !== 'self_lesson'
      || !['active', 'paused', 'completed'].includes(row.state)
      || !['explanation', 'micro_assessment', 'teachback', 'completed'].includes(row.phase)
      || !Number.isInteger(row.roundVersion) || row.roundVersion < 1) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次记录无效')
    }
    const microAssessment = row.microAssessmentSelectionRef === null && row.microAssessmentSnapshot === null
      ? undefined
      : this.readMicroAssessment(row.microAssessmentSelectionRef, row.microAssessmentSnapshot)
    const pendingMicroAssessment = row.pendingMicroAssessment === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingMicroAssessment)
    const pendingTeachback = row.pendingTeachback === null
      ? undefined
      : this.readPendingMicroAssessment(row.pendingTeachback)
    if ((row.phase === 'micro_assessment') !== Boolean(pendingMicroAssessment)
      || (row.phase === 'micro_assessment' && !microAssessment)
      || (row.phase === 'teachback' && !microAssessment)
      || (row.phase !== 'teachback' && pendingTeachback)
      || (pendingMicroAssessment && pendingTeachback)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次记录无效')
    }
    return {
      roundRef: `learning-round:${row.id}`,
      learnerRef: `student:${row.learnerId}`,
      source: 'self_lesson',
      lessonRef: `lesson:${row.lessonId}`,
      courseRef: `course:${row.courseId}`,
      knowledgePointRef: `knowledge-point:${row.knowledgePointId}`,
      goalVersion: row.goalVersion,
      state: row.state as StoredLearningRound['state'],
      phase: row.phase as StoredLearningRound['phase'],
      ...(microAssessment ? { microAssessment } : {}),
      ...(pendingMicroAssessment ? { pendingMicroAssessment } : {}),
      ...(pendingTeachback ? { pendingTeachback } : {}),
      roundVersion: row.roundVersion,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private isResult(value: unknown): value is LearningRoundResult {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const result = value as Record<string, unknown>
    const target = this.record(result.target)
    const primaryAction = this.record(result.primaryAction)
    const recoveryAction = this.record(result.recoveryAction)
    const contentRefs = target?.contentRefs
    const completionPath = target?.completionPath
    const state = result.state
    const phase = result.phase
    const expectedAction = state === 'paused' ? 'resume_learning'
      : state === 'completed' || phase === 'completed' ? 'view_spaced_retest'
        : phase === 'teachback' ? 'explain_reasoning'
          : phase === 'micro_assessment' ? 'submit_micro_assessment'
            : 'continue_explanation'
    return isCanonicalNumericLearningRef(result.roundRef, 'learning-round')
      && typeof result.goalVersion === 'string' && /^[a-f0-9]{64}$/.test(result.goalVersion)
      && Number.isSafeInteger(result.roundVersion) && (result.roundVersion as number) > 0
      && (state === 'active' || state === 'paused' || state === 'completed')
      && ['explanation', 'micro_assessment', 'teachback', 'completed'].includes(String(phase))
      && typeof result.correlationId === 'string' && result.correlationId.length > 0
      && target?.contract === 'goal-contract.v1'
      && target.source === 'self_lesson'
      && isCanonicalNumericLearningRef(target.lessonRef, 'lesson')
      && isCanonicalNumericLearningRef(target.courseRef, 'course')
      && typeof target.lessonTitle === 'string' && target.lessonTitle.length > 0
      && isCanonicalNumericLearningRef(target.knowledgePointRef, 'knowledge-point')
      && typeof target.knowledgePointTitle === 'string' && target.knowledgePointTitle.length > 0
      && Array.isArray(contentRefs) && contentRefs.length > 0
      && contentRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      && new Set(contentRefs).size === contentRefs.length
      && Array.isArray(completionPath)
      && JSON.stringify(completionPath) === JSON.stringify(['explanation', 'micro_assessment', 'teachback', 'spaced_retest'])
      && (primaryAction?.code === expectedAction
        || (state === 'active' && phase === 'explanation' && primaryAction?.code === 'pause_learning')
        || (state === 'completed' && phase === 'explanation' && primaryAction?.code === 'resume_learning'))
      && recoveryAction?.code === 'return_to_lesson'
      && recoveryAction.lessonRef === target.lessonRef
  }

  private readReceiptSnapshot(value: unknown): { result: LearningRoundResult; microOutcome?: MicroAssessmentOutcome; teachbackOutcome?: TeachbackOutcome } | null {
    if (this.isResult(value)) return { result: value }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const snapshot = value as Record<string, unknown>
    if (!this.isResult(snapshot.result)
      || (snapshot.microOutcome !== undefined && !this.isMicroOutcome(snapshot.microOutcome))
      || (snapshot.teachbackOutcome !== undefined && !this.isTeachbackOutcome(snapshot.teachbackOutcome))
      || (snapshot.microOutcome !== undefined && snapshot.teachbackOutcome !== undefined)) return null
    return {
      result: snapshot.result,
      ...(snapshot.microOutcome ? { microOutcome: snapshot.microOutcome } : {}),
      ...(snapshot.teachbackOutcome ? { teachbackOutcome: snapshot.teachbackOutcome } : {}),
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

  private readMicroAssessment(selectionRef: string | null, value: unknown): NonNullable<StoredLearningRound['microAssessment']> {
    if (typeof selectionRef !== 'string' || !/^learning-round-selection:[a-f0-9]{40}$/.test(selectionRef)
      || !value || typeof value !== 'object' || Array.isArray(value)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
    }
    const snapshot = value as Record<string, unknown>
    if (snapshot.selectionRef !== selectionRef || !Array.isArray(snapshot.contentRefs) || !Array.isArray(snapshot.items) || !Array.isArray(snapshot.grades)
      || snapshot.contentRefs.length === 0 || snapshot.items.length !== 3 || snapshot.grades.length !== 3) {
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
    if (new Set(contentRefs).size !== contentRefs.length || new Set(items.map(item => item.questionRef)).size !== 3
      || new Set(grades.map(item => item.questionRef)).size !== 3 || items.some((item, index) => item.questionRef !== grades[index].questionRef)) {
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
    return { idempotencyKey: pending.idempotencyKey, fingerprint: pending.fingerprint }
  }

  private record(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  }
}
