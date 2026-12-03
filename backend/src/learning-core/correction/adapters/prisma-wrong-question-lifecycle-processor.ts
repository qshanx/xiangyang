import { createHash } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import type { WrongQuestionLifecycleView } from '../public/v1'
import type { TrustedWrongQuestionLifecycleResult, WrongQuestionLifecycleWriter } from '../implementation/wrong-question-lifecycle-writer'
import { LearningCoreError } from '../../public/v1/errors'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import { PRIVATE_COACH_CARD_ORIGIN } from '../public/v1/coach-card-wrong-question-owner.interface'
import { isPrivateCoachCardSource } from './prisma/coach-card-wrong-questions'

const select = { id: true, userId: true, wrongCount: true, correctionStatus: true, stateVersion: true, errorOccurrenceCount: true, lastOccurredAt: true, resolvedAt: true, sourceVersion: true, sourceContextRef: true, sourceContentVersion: true, sourceType: true, createdAt: true, question: { select: { id: true, chapterId: true, reviewStatus: true, reviewVersion: true, authoringState: true, contentHash: true, knowledgePointId: true, knowledgePoints: { select: { knowledgePointId: true } }, title: true, type: true, correctAnswer: true, origin: true, sourceRef: true, status: true, createdById: true, options: { select: { label: true, content: true }, orderBy: { sortOrder: 'asc' as const } }, subject: { select: { name: true } } } } } satisfies Prisma.WrongQuestionSelect
type Row = Prisma.WrongQuestionGetPayload<{select: typeof select}>
type Tx = { wrongQuestion: { findFirst(args: { where: { id: number; userId: number }; select: typeof select }): Promise<Row | null>; updateMany(args: { where: { id: number; userId: number; stateVersion: number }; data: Record<string, unknown> }): Promise<{ count: number }> }; wrongQuestionLifecycleReceipt: { findUnique(args: { where: { wrongQuestionId_idempotencyKey: { wrongQuestionId: number; idempotencyKey: string } } }): Promise<{ inputHash: string; reviewRef: string } | null>; create(args: Prisma.WrongQuestionLifecycleReceiptCreateArgs): Promise<unknown> }; wrongQuestionBookRevision: { upsert(args: Prisma.WrongQuestionBookRevisionUpsertArgs): Promise<unknown> } }
type Store = Tx & { transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> }

function lifecycleTransaction(client: PrismaClient | Prisma.TransactionClient): Tx {
  return {
    wrongQuestion: { findFirst: args => client.wrongQuestion.findFirst(args), updateMany: args => client.wrongQuestion.updateMany(args) },
    wrongQuestionLifecycleReceipt: { findUnique: args => client.wrongQuestionLifecycleReceipt.findUnique(args), create: args => client.wrongQuestionLifecycleReceipt.create(args) },
    wrongQuestionBookRevision: { upsert: args => client.wrongQuestionBookRevision.upsert(args) },
  }
}
export function createPrismaWrongQuestionLifecycleStore(prisma: PrismaClient): Store {
  return { ...lifecycleTransaction(prisma), transaction: work => prisma.$transaction(tx => work(lifecycleTransaction(tx))) }
}

/** Private owner: trusted LearningUnit/graders pass an already-persisted result, never an answer. */
export class PrismaWrongQuestionLifecycleProcessor implements WrongQuestionLifecycleWriter {
  constructor(private readonly store: Store) {}
  async read(input: { actorRef: string; wrongQuestionRef: string }) {
    return this.readLifecycle(input, this.store)
  }

  async readInTransaction(input: { actorRef: string; wrongQuestionRef: string }, transaction: unknown) {
    return this.readLifecycle(input, lifecycleTransaction(transaction as Prisma.TransactionClient))
  }

  private async readLifecycle(input: { actorRef: string; wrongQuestionRef: string }, store: Tx) {
    const row = await this.find(input.actorRef, input.wrongQuestionRef, store)
    this.requireMigrated(row)
    return this.view(row, input.wrongQuestionRef)
  }
  async recordOccurrence(input: TrustedWrongQuestionLifecycleResult) { return this.record(input, 'pending', true) }
  async recordCorrection(input: TrustedWrongQuestionLifecycleResult, options?: { replayReceipt: true }) { return this.record(input, input.correct ? 'resolved' : 'pending', !input.correct, options?.replayReceipt === true) }

  recordCorrectionInTransaction(input: TrustedWrongQuestionLifecycleResult, transaction: unknown) {
    return this.record(input, input.correct ? 'resolved' : 'pending', !input.correct, false, lifecycleTransaction(transaction as Prisma.TransactionClient))
  }

  private async record(input: TrustedWrongQuestionLifecycleResult, status: 'pending' | 'resolved', increment: boolean, replayReceipt = false, transaction?: Tx) {
    this.validateTrusted(input)
    const write = async (tx: Tx) => {
      const row = await this.find(input.learnerRef, input.wrongQuestionRef, tx)
      this.requireMigrated(row)
      const inputHash = this.hash({ learnerRef: input.learnerRef, wrongQuestionRef: input.wrongQuestionRef, expectedSourceVersion: input.expectedSourceVersion, expectedStateVersion: input.expectedStateVersion, correct: input.correct, reviewRef: input.reviewRef, idempotencyKey: input.idempotencyKey, occurredAt: input.occurredAt })
      const existing = await tx.wrongQuestionLifecycleReceipt.findUnique({ where: { wrongQuestionId_idempotencyKey: { wrongQuestionId: row.id, idempotencyKey: input.idempotencyKey } } })
      if (existing) {
        if (existing.inputHash !== inputHash) {
          if (replayReceipt && existing.reviewRef === input.reviewRef) return this.view(row, input.wrongQuestionRef)
          throw new LearningCoreError('idempotency_conflict', '错题生命周期幂等键冲突')
        }
        return this.view(row, input.wrongQuestionRef)
      }
      if (this.isRetiredHistory(row)) throw new LearningCoreError('invalid_state', '题目已停用，历史错题仅可查看')
      if (this.sourceVersion(row) !== input.expectedSourceVersion) throw new LearningCoreError('invalid_state', '错题来源已更新，请刷新后重试')
      if (this.stateVersion(row) !== input.expectedStateVersion) throw new LearningCoreError('invalid_state', '错题状态已更新，请刷新后重试')
      const occurredAt = new Date(input.occurredAt); const count = this.errorCount(row) + (increment ? 1 : 0); const version = this.stateVersion(row) + 1
      const sourceVersion = this.lifecycleSourceVersion(row, version, status, count)
      const updated = await tx.wrongQuestion.updateMany({ where: { id: row.id, userId: row.userId, stateVersion: this.stateVersion(row) }, data: { correctionStatus: status, stateVersion: version, errorOccurrenceCount: count, lastOccurredAt: occurredAt, resolvedAt: status === 'resolved' ? occurredAt : null, sourceVersion } })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '错题状态已更新，请刷新后重试')
      await tx.wrongQuestionLifecycleReceipt.create({ data: { wrongQuestionId: row.id, idempotencyKey: input.idempotencyKey, inputHash, resultStatus: status, resultStateVersion: version, resultErrorOccurrenceCount: count, resultLastOccurredAt: occurredAt, reviewRef: input.reviewRef, createdAt: occurredAt } })
      await tx.wrongQuestionBookRevision.upsert({ where: { userId: row.userId }, create: { userId: row.userId, revision: 1 }, update: { revision: { increment: 1 } } })
      const committed = await this.find(input.learnerRef, input.wrongQuestionRef, tx)
      return this.view(committed, input.wrongQuestionRef)
    }
    return transaction ? write(transaction) : this.store.transaction(write)
  }

  private async find(actorRef: string, wrongQuestionRef: string, store: Pick<Tx, 'wrongQuestion'>): Promise<Row> {
    const userId = requireCanonicalNumericLearningRef(actorRef, 'student'); const id = requireCanonicalNumericLearningRef(wrongQuestionRef, 'wrong-question')
    const row = await store.wrongQuestion.findFirst({ where: { id, userId }, select }); if (!row) throw new LearningCoreError('not_found', '错题不存在或无权访问'); return row
  }
  private view(row: Row, ref: string): WrongQuestionLifecycleView { const status = row.correctionStatus === 'resolved' ? 'resolved' : 'pending'; return { wrongQuestionRef: ref, questionRef: this.questionRef(row), contentRefs: this.contentRefs(row), knowledgePointRefs: this.knowledgePointRefs(row), status, stateVersion: this.stateVersion(row), sourceVersion: this.sourceVersion(row), errorOccurrenceCount: this.errorCount(row), lastOccurredAt: (row.lastOccurredAt ?? row.createdAt).toISOString(), title: row.question.title, ...(row.question.subject?.name ? { subject: row.question.subject.name } : {}), question: { type: row.question.type, stem: row.question.title, options: row.question.options.map(option => ({ ...option })) }, action: status === 'pending' && !this.isRetiredHistory(row) ? 'submit_correction' : 'none' } }
  private stateVersion(row: Row): number { return this.requiredPositiveInteger(row.stateVersion) }
  private errorCount(row: Row): number { return this.requiredPositiveInteger(row.errorOccurrenceCount) }
  /** #78 A0: bind the lifecycle fence to the reviewed question owner's formal source. */
  private sourceVersion(row: Row) { if (!this.isHash(row.sourceVersion)) throw this.uninitialized(); return this.hash({ lifecycleSourceVersion: row.sourceVersion, questionRef: this.questionRef(row), contentRefs: this.contentRefs(row), knowledgePointRefs: this.knowledgePointRefs(row), questionReviewVersion: this.reviewVersion(row), questionContentHash: this.contentHash(row), sourceContextRef: row.sourceContextRef, sourceContentVersion: row.sourceContentVersion }) }
  private lifecycleSourceVersion(row: Row, version: number, status: 'pending' | 'resolved', count: number) { return this.hash({ id: row.id, version, status, count, sourceContextRef: row.sourceContextRef, sourceContentVersion: row.sourceContentVersion }) }
  private questionRef(row: Row) { if (!Number.isSafeInteger(row.question.id) || row.question.id < 1) throw this.uninitialized(); return `question:${row.question.id}` }
  private contentRefs(row: Row) { const chapterId = this.optionalPositiveInteger(row.question.chapterId); return [...(chapterId === null ? [] : [`lesson:${chapterId}`]), this.questionRef(row)] }
  private knowledgePointRefs(row: Row) { return [...new Set([row.question.knowledgePointId, ...row.question.knowledgePoints.map(link => link.knowledgePointId)].filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0))].sort((left, right) => left - right).map(id => `knowledge-point:${id}`) }
  /** Retire preserves immutable question content for historical wrong-question reads but closes new lifecycle writes. */
  private reviewVersion(row: Row) {
    if (row.sourceType === PRIVATE_COACH_CARD_ORIGIN) {
      if (!isPrivateCoachCardSource(row)) throw this.invalidPrivateSource()
      return 0
    }
    if (!['approved', 'retired'].includes(row.question.reviewStatus) || !Number.isSafeInteger(row.question.reviewVersion) || row.question.reviewVersion < 1) throw this.uninitialized()
    return row.question.reviewVersion
  }
  private isRetiredHistory(row: Row) { return row.question.reviewStatus === 'retired' }
  private contentHash(row: Row) { if (!this.isHash(row.question.contentHash)) throw this.uninitialized(); return row.question.contentHash }
  private requireMigrated(row: Row) {
    const stateVersion = row.stateVersion
    const errorOccurrenceCount = row.errorOccurrenceCount
    if ((row.correctionStatus !== 'pending' && row.correctionStatus !== 'resolved')
      || typeof stateVersion !== 'number'
      || !Number.isSafeInteger(stateVersion)
      || stateVersion < 1
      || typeof errorOccurrenceCount !== 'number'
      || !Number.isSafeInteger(errorOccurrenceCount)
      || errorOccurrenceCount < 1
      || !this.isHash(row.sourceVersion)) {
      if (row.sourceType === PRIVATE_COACH_CARD_ORIGIN) throw this.invalidPrivateSource()
      throw this.uninitialized()
    }
  }
  private requiredPositiveInteger(value: number | null): number { if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw this.uninitialized(); return value }
  private optionalPositiveInteger(value: number | null): number | null { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null }
  private uninitialized() { return new LearningCoreError('dependency_unavailable', '错题生命周期尚未初始化', { reason: 'lifecycle_uninitialized' }) }
  private invalidPrivateSource() { return new LearningCoreError('invalid_state', '私有错题的原题来源无法核实') }
  private validateTrusted(input: TrustedWrongQuestionLifecycleResult) { requireCanonicalNumericLearningRef(input.learnerRef, 'student'); requireCanonicalNumericLearningRef(input.wrongQuestionRef, 'wrong-question'); if (!this.isHash(input.expectedSourceVersion) || !Number.isSafeInteger(input.expectedStateVersion) || input.expectedStateVersion < 1 || !this.isHash(input.reviewRef) || typeof input.idempotencyKey !== 'string' || input.idempotencyKey.length < 1 || input.idempotencyKey.length > 100 || !this.isIso(input.occurredAt)) throw new LearningCoreError('invalid_command', '受信任错题生命周期结果无效') }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private isHash(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
  private isIso(value: unknown): value is string { return typeof value === 'string' && new Date(value).toISOString() === value }
}
