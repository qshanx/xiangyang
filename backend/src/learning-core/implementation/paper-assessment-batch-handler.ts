import { LearningCoreError } from '../public/v1'
import type { PaperAssessmentBatchScope, PaperAssessmentBatchStore } from './paper-assessment-batch-store'
import type {
  PaperAssessmentBatchCreation,
  PaperAssessmentBatchState,
  PaperAssessmentBatchTeacherRef,
} from './paper-assessment-batch-state'

type TeacherActor = { actorId: string, role: 'teacher' }
type ItemTarget = { batchRef: string, itemRef: string, expectedBatchVersion: number, expectedItemVersion: number }

/**
 * Trusted input emitted by a future permit-recovery owner. It intentionally
 * carries no operator or privacy-owner field: those are always derived here.
 */
export type PaperAssessmentBatchPermitRecovery = Omit<PaperAssessmentBatchCreation, 'operatorRef' | 'privacyOwnerRef'>

/** Private #93 use-case owner. No role HTTP adapter or public interface imports it. */
export class PaperAssessmentBatchHandler {
  constructor(private readonly store: PaperAssessmentBatchStore) {}

  async createFromPermitRecovery(actor: TeacherActor, recovery: PaperAssessmentBatchPermitRecovery): Promise<PaperAssessmentBatchState> {
    const owner = this.owner(actor)
    try {
      const created = await this.store.create({ ...recovery, operatorRef: owner, privacyOwnerRef: owner } as PaperAssessmentBatchCreation)
      return created.batch
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof Error && error.message === 'paper_assessment_batch_state_invalid') {
        throw new LearningCoreError('invalid_command', '试卷批次恢复输入无效')
      }
      throw new LearningCoreError('dependency_unavailable', '试卷批次暂时无法创建')
    }
  }

  async read(actor: TeacherActor, batchRef: string): Promise<PaperAssessmentBatchState> {
    this.assertBatchRef(batchRef)
    const batch = await this.store.find({ batchRef, privacyOwnerRef: this.owner(actor) })
    if (!batch) throw new LearningCoreError('not_found', '试卷批次不存在')
    return batch
  }

  async readScope(actor: TeacherActor, batchRef: string): Promise<PaperAssessmentBatchScope> {
    this.assertBatchRef(batchRef)
    const scope = await this.store.findScope({ batchRef, privacyOwnerRef: this.owner(actor) })
    if (!scope) throw new LearningCoreError('not_found', '试卷批次不存在')
    return scope
  }

  async grantIssued(actor: TeacherActor, input: ItemTarget & { activeGrantRef: string, grantLeaseExpiresAt?: Date }): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'grant_issued', { activeGrantRef: input.activeGrantRef, grantLeaseExpiresAt: input.grantLeaseExpiresAt })
  }

  async assetBound(actor: TeacherActor, input: ItemTarget & { assetRef: string }): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'asset_bound', { assetRef: input.assetRef })
  }

  async attemptLinked(actor: TeacherActor, input: ItemTarget & { attemptRef: string }): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'attempt_linked', { attemptRef: input.attemptRef })
  }

  async wholePaperChildLinked(actor: TeacherActor, input: ItemTarget & { wholePaperChildRef: string }): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'attempt_linked', { wholePaperChildRef: input.wholePaperChildRef })
  }

  async abandonPending(actor: TeacherActor, input: ItemTarget): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'abandon_pending')
  }

  async abandoned(actor: TeacherActor, input: ItemTarget): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'abandoned')
  }

  async expiryPending(actor: TeacherActor, input: ItemTarget): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'expiry_pending')
  }

  async expired(actor: TeacherActor, input: ItemTarget): Promise<PaperAssessmentBatchState> {
    return this.advance(actor, input, 'expired')
  }

  private async advance(
    actor: TeacherActor,
    input: ItemTarget,
    phase: 'grant_issued' | 'asset_bound' | 'attempt_linked' | 'abandon_pending' | 'abandoned' | 'expiry_pending' | 'expired',
    refs: { activeGrantRef?: string, grantLeaseExpiresAt?: Date, assetRef?: string, attemptRef?: string, wholePaperChildRef?: string } = {},
  ): Promise<PaperAssessmentBatchState> {
    this.assertBatchRef(input.batchRef)
    this.assertItemRef(input.itemRef)
    return this.store.advanceItem({
      batchRef: input.batchRef,
      privacyOwnerRef: this.owner(actor),
      itemRef: input.itemRef,
      advance: {
        expectedBatchVersion: input.expectedBatchVersion,
        expectedItemVersion: input.expectedItemVersion,
        phase,
        ...refs,
      },
    })
  }

  private owner(actor: TeacherActor): PaperAssessmentBatchTeacherRef {
    if (!actor || actor.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(actor.actorId)) {
      throw new LearningCoreError('forbidden', '需要有效教师身份')
    }
    return actor.actorId as PaperAssessmentBatchTeacherRef
  }

  private assertBatchRef(value: string): void {
    if (!/^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) {
      throw new LearningCoreError('invalid_command', '试卷批次引用无效')
    }
  }

  private assertItemRef(value: string): void {
    if (!/^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) {
      throw new LearningCoreError('invalid_command', '试卷批次成员引用无效')
    }
  }
}
