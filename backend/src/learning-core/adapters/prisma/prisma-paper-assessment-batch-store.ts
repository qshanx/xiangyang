import { LearningCoreError } from '../../public/v1'
import type { PaperAssessmentBatchScope, PaperAssessmentBatchStore, PaperAssessmentBatchCreateResult } from '../../implementation/paper-assessment-batch-store'
import {
  advancePaperAssessmentBatchItem,
  createPaperAssessmentBatch,
  decodePaperAssessmentBatch,
  decodePaperAssessmentBatchScope,
  samePaperAssessmentBatchCreation,
  type PaperAssessmentBatchState,
} from '../../implementation/paper-assessment-batch-state'

type BatchRow = any
type BatchItemRow = any

type Transaction = {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>
  paperAssessmentBatch: {
    findUnique(args: any): Promise<BatchRow | null>
    create(args: any): Promise<BatchRow>
    updateMany(args: any): Promise<{ count: number }>
  }
  paperAssessmentBatchItem: {
    findMany(args: any): Promise<BatchItemRow[]>
    updateMany(args: any): Promise<{ count: number }>
  }
}

type PrismaStore = Transaction & { $transaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> }

/** Private #93 store. CAS and terminal-state checks are repeated in the SQL predicates. */
export class PrismaPaperAssessmentBatchStore implements PaperAssessmentBatchStore {
  constructor(private readonly prisma: PrismaStore) {}

  async create(input: Parameters<PaperAssessmentBatchStore['create']>[0]): Promise<PaperAssessmentBatchCreateResult> {
    const created = createPaperAssessmentBatch(input)
    try {
      return await this.prisma.$transaction(async transaction => {
        await this.lock(transaction, created.batchRef)
        await this.lock(transaction, `business-key:${created.businessKey}`)
        const existing = await transaction.paperAssessmentBatch.findUnique({ where: { batchRef: created.batchRef } })
        if (existing) {
          const decoded = await this.read(transaction, existing)
          if (!samePaperAssessmentBatchCreation(decoded, created)) {
            throw new LearningCoreError('idempotency_conflict', '批次创建引用已被其他请求使用')
          }
          return { batch: decoded, replayed: true }
        }
        const existingBusinessKey = await transaction.paperAssessmentBatch.findUnique({ where: { businessKey: created.businessKey } })
        if (existingBusinessKey) throw new LearningCoreError('idempotency_conflict', '批次恢复键已被其他批次使用')
        const row = await transaction.paperAssessmentBatch.create({ data: {
          batchRef: created.batchRef,
          businessKey: created.businessKey,
          operatorRef: created.operatorRef,
          privacyOwnerRef: created.privacyOwnerRef,
          classRef: created.classRef,
          assessmentKind: created.assessmentKind,
          unitRef: created.assessmentKind === 'micro_3' ? created.unitRef : null,
          bindingRef: created.assessmentKind === 'reviewed_whole_paper' ? created.bindingRef : null,
          courseRef: created.assessmentKind === 'reviewed_whole_paper' ? created.courseRef : null,
          teachingScopeRef: created.teachingScopeRef,
          stateVersion: created.stateVersion,
          itemCount: created.items.length,
          expiresAt: created.expiresAt ?? null,
          items: { create: created.items.map(item => ({
            itemRef: item.itemRef,
            learnerRef: item.learnerRef,
            assessmentKind: item.assessmentKind,
            ordinal: item.ordinal,
            orchestrationPhase: item.phase,
            itemVersion: item.itemVersion,
          })) },
        } })
        return { batch: await this.read(transaction, row), replayed: false }
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '试卷批次暂时无法创建')
    }
  }

  async find({ batchRef, privacyOwnerRef }: Parameters<PaperAssessmentBatchStore['find']>[0]): Promise<PaperAssessmentBatchState | undefined> {
    try {
      return await this.prisma.$transaction(async transaction => {
        const row = await transaction.paperAssessmentBatch.findUnique({ where: { batchRef } })
        if (!row) return undefined
        const decoded = await this.read(transaction, row)
        return decoded.privacyOwnerRef === privacyOwnerRef ? decoded : undefined
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '试卷批次暂时无法读取')
    }
  }

  async findScope({ batchRef, privacyOwnerRef }: Parameters<PaperAssessmentBatchStore['findScope']>[0]): Promise<PaperAssessmentBatchScope | undefined> {
    try {
      return await this.prisma.$transaction(async transaction => {
        const row = await transaction.paperAssessmentBatch.findUnique({
          where: { batchRef },
          select: { batchRef: true, privacyOwnerRef: true, classRef: true, assessmentKind: true, unitRef: true, bindingRef: true, courseRef: true, teachingScopeRef: true, stateVersion: true },
        })
        if (!row || row.privacyOwnerRef !== privacyOwnerRef) return undefined
        return this.readScope(row)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '试卷批次授权范围暂时无法读取')
    }
  }

  async advanceItem(input: Parameters<PaperAssessmentBatchStore['advanceItem']>[0]): Promise<PaperAssessmentBatchState> {
    try {
      return await this.prisma.$transaction(async transaction => {
        await this.lock(transaction, input.batchRef)
        const row = await transaction.paperAssessmentBatch.findUnique({ where: { batchRef: input.batchRef } })
        if (!row) throw new LearningCoreError('not_found', '试卷批次不存在')
        const current = await this.read(transaction, row)
        if (current.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '试卷批次不存在')

        let next: PaperAssessmentBatchState
        try {
          next = advancePaperAssessmentBatchItem(current, input.itemRef, input.advance)
        } catch (error) {
          throw this.transitionError(error)
        }
        const nextItem = next.items.find(item => item.itemRef === input.itemRef)
        if (!nextItem) throw new LearningCoreError('dependency_unavailable', '试卷批次状态损坏')

        const itemUpdated = await transaction.paperAssessmentBatchItem.updateMany({
          where: {
            batchId: row.id,
            itemRef: input.itemRef,
            itemVersion: input.advance.expectedItemVersion,
            orchestrationPhase: { notIn: ['abandoned', 'expired'] },
          },
          data: {
            orchestrationPhase: nextItem.phase,
            itemVersion: nextItem.itemVersion,
            activeGrantRef: nextItem.activeGrantRef ?? null,
            grantLeaseExpiresAt: nextItem.grantLeaseExpiresAt ?? null,
            assetRef: nextItem.assetRef ?? null,
            attemptRef: nextItem.attemptRef ?? null,
            wholePaperChildRef: nextItem.wholePaperChildRef ?? null,
          },
        })
        if (itemUpdated.count !== 1) throw new LearningCoreError('invalid_state', '试卷批次成员已更新，请重新读取')
        const batchUpdated = await transaction.paperAssessmentBatch.updateMany({
          where: { id: row.id, privacyOwnerRef: input.privacyOwnerRef, stateVersion: input.advance.expectedBatchVersion },
          data: { stateVersion: next.stateVersion },
        })
        if (batchUpdated.count !== 1) throw new LearningCoreError('invalid_state', '试卷批次已更新，请重新读取')
        const saved = await transaction.paperAssessmentBatch.findUnique({ where: { id: row.id } })
        if (!saved) throw new LearningCoreError('not_found', '试卷批次不存在')
        return this.read(transaction, saved)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw this.unavailable(error, '试卷批次暂时无法保存')
    }
  }

  private async read(transaction: Pick<Transaction, 'paperAssessmentBatchItem'>, row: BatchRow): Promise<PaperAssessmentBatchState> {
    const items = await transaction.paperAssessmentBatchItem.findMany({
      where: { batchId: row.id },
      orderBy: [{ ordinal: 'asc' }, { id: 'asc' }],
    })
    try {
      const decoded = decodePaperAssessmentBatch({
        batchRef: row.batchRef,
        businessKey: row.businessKey,
        operatorRef: row.operatorRef,
        privacyOwnerRef: row.privacyOwnerRef,
        classRef: row.classRef,
        assessmentKind: row.assessmentKind,
        ...(row.unitRef ? { unitRef: row.unitRef } : {}),
        ...(row.bindingRef ? { bindingRef: row.bindingRef } : {}),
        ...(row.courseRef ? { courseRef: row.courseRef } : {}),
        teachingScopeRef: row.teachingScopeRef,
        stateVersion: row.stateVersion,
        ...(row.expiresAt ? { expiresAt: row.expiresAt } : {}),
        items: items.map(item => ({
          itemRef: item.itemRef,
          learnerRef: item.learnerRef,
          assessmentKind: item.assessmentKind,
          ordinal: item.ordinal,
          phase: item.orchestrationPhase,
          itemVersion: item.itemVersion,
          ...(item.activeGrantRef ? { activeGrantRef: item.activeGrantRef } : {}),
          ...(item.grantLeaseExpiresAt ? { grantLeaseExpiresAt: item.grantLeaseExpiresAt } : {}),
          ...(item.assetRef ? { assetRef: item.assetRef } : {}),
          ...(item.attemptRef ? { attemptRef: item.attemptRef } : {}),
          ...(item.wholePaperChildRef ? { wholePaperChildRef: item.wholePaperChildRef } : {}),
        })),
      })
      if (row.itemCount !== decoded.items.length) throw new Error('paper_assessment_batch_state_invalid')
      return decoded
    } catch (error) {
      throw this.unavailable(error, '试卷批次记录损坏')
    }
  }

  private readScope(row: BatchRow): PaperAssessmentBatchScope {
    try {
      return decodePaperAssessmentBatchScope({
        batchRef: row.batchRef,
        privacyOwnerRef: row.privacyOwnerRef,
        classRef: row.classRef,
        assessmentKind: row.assessmentKind,
        ...(row.unitRef ? { unitRef: row.unitRef } : {}),
        ...(row.bindingRef ? { bindingRef: row.bindingRef } : {}),
        ...(row.courseRef ? { courseRef: row.courseRef } : {}),
        teachingScopeRef: row.teachingScopeRef,
        stateVersion: row.stateVersion,
      })
    } catch (error) {
      throw this.unavailable(error, '试卷批次授权范围记录损坏')
    }
  }

  private async lock(transaction: Transaction, batchRef: string) {
    await transaction.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `paper-assessment-batch:${batchRef}`)
  }

  private transitionError(error: unknown): LearningCoreError {
    if (error instanceof Error && error.message === 'paper_assessment_batch_item_not_found') {
      return new LearningCoreError('not_found', '试卷批次成员不存在')
    }
    if (error instanceof Error && error.message === 'paper_assessment_batch_version_conflict') {
      return new LearningCoreError('invalid_state', '试卷批次已更新，请重新读取')
    }
    if (error instanceof Error && error.message === 'paper_assessment_batch_terminal') {
      return new LearningCoreError('invalid_state', '试卷批次成员已终结，不能修改')
    }
    return new LearningCoreError('invalid_state', '试卷批次状态迁移无效')
  }

  private unavailable(cause: unknown, message: string) {
    const error = new LearningCoreError('dependency_unavailable', message) as LearningCoreError & { cause?: unknown }
    error.cause = cause
    return error
  }
}
