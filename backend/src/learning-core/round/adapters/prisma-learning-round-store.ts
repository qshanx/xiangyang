import type { PrismaClient } from '@prisma/client'
import { LearningCoreError, type LearningRoundResult } from '../../public/v1'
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
        if (row.learnerId !== learnerId || row.idempotencyKey !== request.idempotencyKey
          || !Number.isSafeInteger(row.roundId) || row.roundId < 1 || !this.isResult(row.resultSnapshot)
          || row.resultSnapshot.roundRef !== `learning-round:${row.roundId}`) {
          throw new LearningCoreError('dependency_unavailable', '学习轮次收据无效')
        }
        return {
          learnerRef: `student:${row.learnerId}`,
          idempotencyKey: row.idempotencyKey,
          fingerprint: row.commandFingerprint,
          roundRef: `learning-round:${row.roundId}`,
          binding: {
            lessonRef: row.resultSnapshot.target.lessonRef,
            courseRef: row.resultSnapshot.target.courseRef,
            knowledgePointRef: row.resultSnapshot.target.knowledgePointRef,
            goalVersion: row.resultSnapshot.goalVersion,
          },
          result: row.resultSnapshot,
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
            resultSnapshot: receipt.result as object,
          },
          select: { learnerId: true },
        })
      },
    }
  }

  private toRound(row: RoundRow): StoredLearningRound {
    if (row.source !== 'self_lesson'
      || !['active', 'paused', 'completed'].includes(row.state)
      || row.phase !== 'explanation'
      || !Number.isInteger(row.roundVersion) || row.roundVersion < 1) {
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
      phase: 'explanation',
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
    const expectedAction = state === 'active' ? 'pause_learning' : 'resume_learning'
    return isCanonicalNumericLearningRef(result.roundRef, 'learning-round')
      && typeof result.goalVersion === 'string' && /^[a-f0-9]{64}$/.test(result.goalVersion)
      && Number.isSafeInteger(result.roundVersion) && (result.roundVersion as number) > 0
      && (state === 'active' || state === 'paused' || state === 'completed')
      && result.phase === 'explanation'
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
      && primaryAction?.code === expectedAction
      && recoveryAction?.code === 'return_to_lesson'
      && recoveryAction.lessonRef === target.lessonRef
  }

  private record(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  }
}
