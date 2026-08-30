import { createHash } from 'node:crypto'
import { LearningCoreError } from '../public/v1'
import { TeacherPaperBatchPermitOwner } from '../access/implementation/teacher-paper-batch-permit-owner'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import type { PaperAssessmentBatchState } from './paper-assessment-batch-state'

type TeacherActor = { actorId: string, activeRole: 'teacher' }
type TrustedScope = {
  classRef: `class:${number}`
  teachingScopeRef: `course-content-binding:${string}`
  learnerRefs: Array<`student:${number}`>
  requestFingerprint: string
  businessKey: string
  assessmentKind?: 'micro_3' | 'reviewed_whole_paper'
  unitRef?: `lesson:${number}`
  bindingRef?: `course-content-binding:${string}`
  courseRef?: `course:${number}`
}

export type PaperAssessmentBatchPermitIntake = TrustedScope & {
  actor: TeacherActor
  permitRef: string
  credential: string
  expectedPermitVersion: number
  batchRef: string
}

/**
 * Module-private #93 bridge. It verifies the caller's permit claim, then uses
 * only claim/recovery output to build the batch aggregate. No roster, content,
 * asset, OCR, child-attempt, HTTP, or public/v1 path is involved here.
 */
export class PaperAssessmentBatchIntakeOrchestrator {
  constructor(
    private readonly permits: TeacherPaperBatchPermitOwner,
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async intake(input: PaperAssessmentBatchPermitIntake): Promise<{ batch: PaperAssessmentBatchState, replayed: boolean }> {
    try {
      const claim = await this.permits.claim({
        actor: input.actor,
        permitRef: input.permitRef,
        credential: input.credential,
        expectedVersion: input.expectedPermitVersion,
        ...this.claimScope(input),
      })
      const batch = await this.createTrustedBatch(input.batchRef, claim.permit)
      const consumed = await this.permits.consume({
        permitRef: claim.permit.permitRef,
        expectedVersion: claim.permit.stateVersion,
        batchRef: batch.batchRef,
      })
      return { batch, replayed: claim.replayed || consumed.replayed }
    } catch (error) {
      if (!(error instanceof LearningCoreError) || !['invalid_state', 'idempotency_conflict'].includes(error.code)) throw error
      return this.replayConsumed(input)
    }
  }

  /** Recovery is intentionally credential-free only after the durable permit reached claimed. */
  async recoverClaimed(permitRef: string, batchRef: string): Promise<PaperAssessmentBatchState> {
    const recovery = await this.permits.recovery(permitRef)
    const batch = await this.createTrustedBatch(batchRef, recovery)
    await this.permits.consume({ permitRef: recovery.permitRef, expectedVersion: recovery.stateVersion, batchRef: batch.batchRef })
    return batch
  }

  private async replayConsumed(input: PaperAssessmentBatchPermitIntake): Promise<{ batch: PaperAssessmentBatchState, replayed: true }> {
    const permit = await this.permits.read(input.actor, input.permitRef)
    if (permit.status !== 'consumed'
      || permit.consumedBatchRef !== input.batchRef
      || input.expectedPermitVersion !== permit.stateVersion - 2
      || !this.sameScope(permit, this.claimScope(input))) {
      throw new LearningCoreError('idempotency_conflict', '批次授权凭证或请求不匹配')
    }
    const batch = await this.batches.read({ actorId: permit.actorRef, role: 'teacher' }, input.batchRef)
    if (!this.sameBatch(batch, permit)) throw new LearningCoreError('dependency_unavailable', '批次授权与批次记录不一致')
    return { batch, replayed: true }
  }

  private async createTrustedBatch(
    batchRef: string,
    permit: TrustedScope & { permitRef: string, actorRef: `teacher:${number}`, expiresAt: Date },
  ): Promise<PaperAssessmentBatchState> {
    if (permit.expiresAt.getTime() <= this.now().getTime()) {
      throw new LearningCoreError('invalid_state', '批次授权已过期')
    }
    return this.batches.createFromPermitRecovery(
      { actorId: permit.actorRef, role: 'teacher' },
      {
        ...this.batchScope(permit),
        batchRef,
        businessKey: permit.businessKey,
        classRef: permit.classRef,
        teachingScopeRef: permit.teachingScopeRef,
        expiresAt: permit.expiresAt,
        items: permit.learnerRefs.map((learnerRef, index) => ({
          itemRef: this.itemRef(permit.permitRef, learnerRef, index + 1),
          learnerRef,
          ordinal: index + 1,
        })),
      },
    )
  }

  private claimScope(input: TrustedScope): TrustedScope {
    return {
      classRef: input.classRef,
      teachingScopeRef: input.teachingScopeRef,
      ...this.batchScope(input),
      learnerRefs: [...input.learnerRefs],
      requestFingerprint: input.requestFingerprint,
      businessKey: input.businessKey,
    }
  }

  private sameScope(left: TrustedScope, right: TrustedScope): boolean {
    return left.classRef === right.classRef
      && left.assessmentKind === right.assessmentKind
      && left.unitRef === right.unitRef
      && left.bindingRef === right.bindingRef
      && left.courseRef === right.courseRef
      && left.teachingScopeRef === right.teachingScopeRef
      && left.requestFingerprint === right.requestFingerprint
      && left.businessKey === right.businessKey
      && left.learnerRefs.length === right.learnerRefs.length
      && left.learnerRefs.every((learnerRef, index) => learnerRef === right.learnerRefs[index])
  }

  private sameBatch(batch: PaperAssessmentBatchState, permit: TrustedScope & { permitRef: string, actorRef: `teacher:${number}`, expiresAt: Date }): boolean {
    return batch.assessmentKind === (permit.assessmentKind ?? 'micro_3')
      && batch.businessKey === permit.businessKey
      && batch.operatorRef === permit.actorRef
      && batch.privacyOwnerRef === permit.actorRef
      && batch.classRef === permit.classRef
      && batch.unitRef === permit.unitRef
      && batch.bindingRef === permit.bindingRef
      && batch.courseRef === permit.courseRef
      && batch.teachingScopeRef === permit.teachingScopeRef
      && batch.expiresAt?.getTime() === permit.expiresAt.getTime()
      && batch.items.length === permit.learnerRefs.length
      && batch.items.every((item, index) => item.learnerRef === permit.learnerRefs[index]
        && item.ordinal === index + 1
        && item.itemRef === this.itemRef(permit.permitRef, item.learnerRef, index + 1))
  }

  private itemRef(permitRef: string, learnerRef: string, ordinal: number): `paper-assessment-batch-item:${string}` {
    const digest = createHash('sha256').update(`${permitRef}:${ordinal}:${learnerRef}`).digest('hex')
    const uuid = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`
    return `paper-assessment-batch-item:${uuid}`
  }

  private batchScope(scope: TrustedScope) {
    return scope.assessmentKind === 'reviewed_whole_paper'
      ? { assessmentKind: 'reviewed_whole_paper' as const, bindingRef: scope.bindingRef, courseRef: scope.courseRef }
      : { assessmentKind: 'micro_3' as const, unitRef: scope.unitRef! }
  }
}
