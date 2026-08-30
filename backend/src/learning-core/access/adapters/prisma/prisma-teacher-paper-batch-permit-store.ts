import { LearningCoreError } from '../../../public/v1'
import { matchesTeacherPaperBatchCredentialHash, teacherPaperBatchCredentialHash } from '../../implementation/teacher-paper-batch-permit-credential'
import type { TeacherPaperBatchPermitStore } from '../../implementation/teacher-paper-batch-permit-store'
import {
  claimTeacherPaperBatchPermit,
  consumeTeacherPaperBatchPermit,
  createTeacherPaperBatchPermit,
  decodeTeacherPaperBatchPermit,
  expireTeacherPaperBatchPermit,
  recoveryTeacherPaperBatchPermit,
  revokeTeacherPaperBatchPermit,
  sameTeacherPaperBatchPermitIssue,
  type TeacherPaperBatchPermitState,
} from '../../implementation/teacher-paper-batch-permit-state'

type PermitRow = any
type LearnerRow = any
type Transaction = {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  teacherPaperBatchPermit: { findUnique(args: any): Promise<PermitRow | null>, create(args: any): Promise<PermitRow>, updateMany(args: any): Promise<{ count: number }> }
  teacherPaperBatchPermitLearner: { findMany(args: any): Promise<LearnerRow[]> }
}
type PrismaStore = Transaction & { $transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> }

/** Prisma persistence for the LearningAccess-private #93 batch permit only. */
export class PrismaTeacherPaperBatchPermitStore implements TeacherPaperBatchPermitStore {
  constructor(private readonly prisma: PrismaStore) {}

  async issue(input: Parameters<TeacherPaperBatchPermitStore['issue']>[0]) {
    const created = createTeacherPaperBatchPermit(input)
    try {
      return await this.prisma.$transaction(async transaction => {
        await this.lock(transaction, `business-key:${created.businessKey}`)
        const existing = await transaction.teacherPaperBatchPermit.findUnique({ where: { businessKey: created.businessKey } })
        if (existing) {
          const permit = await this.read(transaction, existing)
          if (!sameTeacherPaperBatchPermitIssue(permit, created)) throw new LearningCoreError('idempotency_conflict', '批次授权恢复键已用于不同请求')
          return { permit, replayed: true }
        }
        await this.lock(transaction, created.permitRef)
        const sameRef = await transaction.teacherPaperBatchPermit.findUnique({ where: { permitRef: created.permitRef } })
        if (sameRef) throw new LearningCoreError('idempotency_conflict', '批次授权引用已被使用')
        const row = await transaction.teacherPaperBatchPermit.create({ data: {
          permitRef: created.permitRef, actorRef: created.actorRef, activeRole: created.activeRole,
          classRef: created.classRef, assessmentKind: created.assessmentKind, unitRef: created.unitRef,
          bindingRef: created.bindingRef, courseRef: created.courseRef, teachingScopeRef: created.teachingScopeRef,
          learnerCount: created.learnerRefs.length,
          requestFingerprint: created.requestFingerprint, businessKey: created.businessKey,
          credentialHash: created.credentialHash, status: created.status, stateVersion: created.stateVersion,
          expiresAt: created.expiresAt,
          learners: { create: created.learnerRefs.map((learnerRef, index) => ({ learnerRef, ordinal: index + 1 })) },
        } })
        return { permit: await this.read(transaction, row), replayed: false }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '批次授权暂时无法签发')
    }
  }

  async find(permitRef: string) {
    try {
      return await this.prisma.$transaction(async transaction => {
        const row = await transaction.teacherPaperBatchPermit.findUnique({ where: { permitRef } })
        return row ? this.read(transaction, row) : undefined
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '批次授权暂时无法读取')
    }
  }

  async claim(input: Parameters<TeacherPaperBatchPermitStore['claim']>[0]) {
    return this.withPermit(input.permitRef, async (transaction, row, current) => {
      if (!matchesTeacherPaperBatchCredentialHash(current.credentialHash, input.credential)) {
        throw new LearningCoreError('idempotency_conflict', '批次授权凭证或请求不匹配')
      }
      let result: { permit: TeacherPaperBatchPermitState, replayed: boolean }
      try {
        result = claimTeacherPaperBatchPermit(current, { ...input, credentialHash: teacherPaperBatchCredentialHash(input.credential) })
      } catch (error) {
        if (error instanceof Error && error.message === 'teacher_paper_batch_permit_claim_conflict') {
          throw new LearningCoreError('idempotency_conflict', '批次授权凭证或请求不匹配')
        }
        throw this.invalidState(error, '批次授权领取冲突')
      }
      if (result.replayed) return result
      const updated = await transaction.teacherPaperBatchPermit.updateMany({
        where: { id: row.id, status: 'issued', stateVersion: input.expectedVersion },
        data: { status: result.permit.status, stateVersion: result.permit.stateVersion, claimedAt: result.permit.claimedAt },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '批次授权已更新，请重新读取')
      return result
    }, '批次授权暂时无法领取')
  }

  async consume(input: Parameters<TeacherPaperBatchPermitStore['consume']>[0]) {
    return this.withPermit(input.permitRef, async (transaction, row, current) => {
      let result: { permit: TeacherPaperBatchPermitState, replayed: boolean }
      try { result = consumeTeacherPaperBatchPermit(current, input) } catch (error) { throw this.invalidState(error, '批次授权收口冲突') }
      if (result.replayed) return result
      const updated = await transaction.teacherPaperBatchPermit.updateMany({
        where: { id: row.id, status: 'claimed', stateVersion: input.expectedVersion },
        data: { status: result.permit.status, stateVersion: result.permit.stateVersion, consumedAt: result.permit.consumedAt, consumedBatchRef: result.permit.consumedBatchRef },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '批次授权已更新，请重新读取')
      return result
    }, '批次授权暂时无法收口')
  }

  async recovery(permitRef: string) {
    return this.withPermit(permitRef, async (_transaction, _row, current) => {
      try { return recoveryTeacherPaperBatchPermit(current) } catch (error) { throw this.invalidState(error, '批次授权不可恢复') }
    }, '批次授权暂时无法恢复')
  }

  async expire(input: Parameters<TeacherPaperBatchPermitStore['expire']>[0]) {
    const result = await this.withPermit(input.permitRef, async (transaction, row, current) => {
      let permit: TeacherPaperBatchPermitState
      try { permit = expireTeacherPaperBatchPermit(current, input) } catch (error) { throw this.invalidState(error, '批次授权过期状态冲突') }
      const updated = await transaction.teacherPaperBatchPermit.updateMany({
        where: { id: row.id, status: { in: ['issued', 'claimed'] }, stateVersion: input.expectedVersion },
        data: { status: permit.status, stateVersion: permit.stateVersion },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '批次授权已更新，请重新读取')
      return { permit, replayed: false }
    }, '批次授权暂时无法过期收口')
    return result.permit
  }

  async revoke(input: Parameters<TeacherPaperBatchPermitStore['revoke']>[0]) {
    const result = await this.withPermit(input.permitRef, async (transaction, row, current) => {
      let permit: TeacherPaperBatchPermitState
      try { permit = revokeTeacherPaperBatchPermit(current, input.expectedVersion) } catch (error) { throw this.invalidState(error, '批次授权撤销状态冲突') }
      const updated = await transaction.teacherPaperBatchPermit.updateMany({
        where: { id: row.id, status: { in: ['issued', 'claimed'] }, stateVersion: input.expectedVersion },
        data: { status: permit.status, stateVersion: permit.stateVersion },
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '批次授权已更新，请重新读取')
      return { permit, replayed: false }
    }, '批次授权暂时无法撤销')
    return result.permit
  }

  private async withPermit<T>(permitRef: string, work: (transaction: Transaction, row: PermitRow, permit: TeacherPaperBatchPermitState) => Promise<T>, message: string): Promise<T> {
    try {
      return await this.prisma.$transaction(async transaction => {
        await this.lock(transaction, permitRef)
        const row = await transaction.teacherPaperBatchPermit.findUnique({ where: { permitRef } })
        if (!row) throw new LearningCoreError('not_found', '批次授权不存在')
        return work(transaction, row, await this.read(transaction, row))
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, message)
    }
  }

  private async read(transaction: Pick<Transaction, 'teacherPaperBatchPermitLearner'>, row: PermitRow): Promise<TeacherPaperBatchPermitState> {
    try {
      const learners = await transaction.teacherPaperBatchPermitLearner.findMany({ where: { permitId: row.id }, orderBy: [{ ordinal: 'asc' }, { id: 'asc' }] })
      const permit = decodeTeacherPaperBatchPermit({
        permitRef: row.permitRef, actorRef: row.actorRef, activeRole: row.activeRole, classRef: row.classRef,
        assessmentKind: row.assessmentKind, unitRef: row.unitRef ?? undefined,
        bindingRef: row.bindingRef ?? undefined, courseRef: row.courseRef ?? undefined,
        teachingScopeRef: row.teachingScopeRef, learnerRefs: learners.map(learner => learner.learnerRef),
        requestFingerprint: row.requestFingerprint, businessKey: row.businessKey, credentialHash: row.credentialHash,
        status: row.status, stateVersion: row.stateVersion, expiresAt: row.expiresAt,
        ...(row.claimedAt ? { claimedAt: row.claimedAt } : {}),
        ...(row.consumedAt ? { consumedAt: row.consumedAt } : {}),
        ...(row.consumedBatchRef ? { consumedBatchRef: row.consumedBatchRef } : {}),
      })
      if (row.learnerCount !== permit.learnerRefs.length) throw new Error('teacher_paper_batch_permit_state_invalid')
      return permit
    } catch (error) {
      throw this.unavailable(error, '批次授权记录损坏')
    }
  }

  private async lock(transaction: Transaction, key: string) {
    await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `teacher-paper-batch-permit:${key}`)
  }

  private invalidState(_cause: unknown, message: string) { return new LearningCoreError('invalid_state', message) }
  private unavailable(cause: unknown, message: string) {
    const error = new LearningCoreError('dependency_unavailable', message) as LearningCoreError & { cause?: unknown }
    error.cause = cause
    return error
  }
}
