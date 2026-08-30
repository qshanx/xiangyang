import { LearningCoreError } from '../../public/v1'
import type { PaperAssessmentBatchScope, PaperAssessmentBatchStore, PaperAssessmentBatchCreateResult } from '../../implementation/paper-assessment-batch-store'
import {
  advancePaperAssessmentBatchItem,
  createPaperAssessmentBatch,
  decodePaperAssessmentBatch,
  samePaperAssessmentBatchCreation,
  type PaperAssessmentBatchState,
} from '../../implementation/paper-assessment-batch-state'

/** In-memory private #93 store with the same owner, replay, CAS, and fail-closed semantics as Prisma. */
export class InMemoryPaperAssessmentBatchStore implements PaperAssessmentBatchStore {
  private readonly batches = new Map<string, PaperAssessmentBatchState>()
  private readonly batchRefByBusinessKey = new Map<string, string>()

  async create(input: Parameters<PaperAssessmentBatchStore['create']>[0]): Promise<PaperAssessmentBatchCreateResult> {
    const created = createPaperAssessmentBatch(input)
    const existing = this.batches.get(created.batchRef)
    if (existing) {
      if (!samePaperAssessmentBatchCreation(existing, created)) {
        throw new LearningCoreError('idempotency_conflict', '批次创建引用已被其他请求使用')
      }
      return { batch: this.copy(existing), replayed: true }
    }
    if (this.batchRefByBusinessKey.has(created.businessKey)) {
      throw new LearningCoreError('idempotency_conflict', '批次恢复键已被其他批次使用')
    }
    this.batches.set(created.batchRef, this.copy(created))
    this.batchRefByBusinessKey.set(created.businessKey, created.batchRef)
    return { batch: this.copy(created), replayed: false }
  }

  async find({ batchRef, privacyOwnerRef }: Parameters<PaperAssessmentBatchStore['find']>[0]): Promise<PaperAssessmentBatchState | undefined> {
    const batch = this.batches.get(batchRef)
    return batch && batch.privacyOwnerRef === privacyOwnerRef ? this.copy(batch) : undefined
  }

  async findScope({ batchRef, privacyOwnerRef }: Parameters<PaperAssessmentBatchStore['findScope']>[0]): Promise<PaperAssessmentBatchScope | undefined> {
    const batch = this.batches.get(batchRef)
    if (!batch || batch.privacyOwnerRef !== privacyOwnerRef) return undefined
    const shared = {
      batchRef: batch.batchRef,
      privacyOwnerRef: batch.privacyOwnerRef,
      classRef: batch.classRef,
      teachingScopeRef: batch.teachingScopeRef,
      stateVersion: batch.stateVersion,
    }
    if (batch.assessmentKind === 'micro_3') return { ...shared, assessmentKind: batch.assessmentKind, unitRef: batch.unitRef }
    return { ...shared, assessmentKind: batch.assessmentKind, bindingRef: batch.bindingRef, courseRef: batch.courseRef }
  }

  async advanceItem(input: Parameters<PaperAssessmentBatchStore['advanceItem']>[0]): Promise<PaperAssessmentBatchState> {
    const batch = this.batches.get(input.batchRef)
    if (!batch || batch.privacyOwnerRef !== input.privacyOwnerRef) throw new LearningCoreError('not_found', '试卷批次不存在')
    try {
      const next = advancePaperAssessmentBatchItem(batch, input.itemRef, input.advance)
      this.batches.set(next.batchRef, this.copy(next))
      return this.copy(next)
    } catch (error) {
      throw this.transitionError(error)
    }
  }

  private copy(batch: PaperAssessmentBatchState): PaperAssessmentBatchState {
    return decodePaperAssessmentBatch({
      ...batch,
      ...(batch.expiresAt ? { expiresAt: new Date(batch.expiresAt.getTime()) } : {}),
      items: batch.items.map(item => ({ ...item })),
    })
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
}
