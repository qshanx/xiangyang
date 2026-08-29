import { createHash, randomUUID } from 'node:crypto'
import { LearningCoreError } from '../public/v1'
import type { PaperAssessmentAttemptStore, PaperAssessmentConfirmationReceiptReader } from './ports'

/** Private worker: it finalizes existing micro-assessment receipts but never creates learning facts. */
export class PaperAssessmentRecoveryPump {
  private readonly workerRef: string

  constructor(
    private readonly attempts: PaperAssessmentAttemptStore,
    private readonly receipts: PaperAssessmentConfirmationReceiptReader,
    private readonly clock: () => string = () => new Date().toISOString(),
    workerRef = `paper-assessment-recovery:${process.pid}:${randomUUID()}`,
  ) { this.workerRef = workerRef }

  async recover(limit = 20): Promise<void> {
    const candidates = await this.attempts.listRecoverableReviewedConfirmations({ now: this.clock(), limit })
    for (const candidate of candidates) await this.recoverOne(candidate.attemptRef)
  }

  private async recoverOne(attemptRef: string): Promise<void> {
    const now = this.clock()
    const leaseUntil = new Date(Date.parse(now) + 30_000).toISOString()
    const claimed = await this.attempts.claimReviewedRecoveryLease({
        attemptRef, workerRef: this.workerRef, now, leaseUntil,
      })
    if (!claimed) return
    let heldLeaseUntil = leaseUntil
    try {
      let active = claimed
      if (claimed.reviewedRecovery!.phase === 'validated') {
        const receipt = await this.receipts.findReviewedConfirmation({
          learnerRef: claimed.learnerRef, unitRef: claimed.unitRef, attemptRef: claimed.attemptRef,
          idempotencyKey: `paper-assessment-reviewed:${claimed.attemptRef}`,
        })
        const releasedAt = this.clock()
        if (!receipt) {
          await this.attempts.releaseReviewedPreCommit({ attemptRef, workerRef: this.workerRef, leaseUntil, now: releasedAt })
          return
        }
        const renewedUntil = new Date(Date.parse(releasedAt) + 30_000).toISOString()
        active = await this.attempts.renewReviewedRecoveryLease({ attemptRef, workerRef: this.workerRef, now: releasedAt, leaseUntil, renewedLeaseUntil: renewedUntil })
          || (() => { throw new LearningCoreError('invalid_state', '试卷确认恢复租约已失效') })()
        heldLeaseUntil = renewedUntil
        await this.attempts.commitReviewedMicroAssessment({
          attemptRef, idempotencyKey: active.confirmation!.idempotencyKey, payloadHash: active.confirmation!.payloadHash,
          outcome: receipt.outcome, outcomeHash: this.hash(receipt.outcome), ...(receipt.outcomeRef ? { outcomeRef: receipt.outcomeRef } : {}),
          workerRef: this.workerRef, leaseUntil: renewedUntil, now: this.clock(),
        })
      }
      const currentLeaseUntil = active.reviewedRecovery!.lease!.leaseUntil
      const beforeFinalize = this.clock()
      const renewed = await this.attempts.renewReviewedRecoveryLease({
        attemptRef, workerRef: this.workerRef, now: beforeFinalize, leaseUntil: currentLeaseUntil,
        renewedLeaseUntil: new Date(Date.parse(beforeFinalize) + 30_000).toISOString(),
      })
      if (!renewed) return
      heldLeaseUntil = renewed.reviewedRecovery!.lease!.leaseUntil
      await this.attempts.finalizeReviewedRecovery({
        attemptRef, idempotencyKey: renewed.confirmation!.idempotencyKey, payloadHash: renewed.confirmation!.payloadHash,
        workerRef: this.workerRef, leaseUntil: heldLeaseUntil, now: this.clock(),
      })
    } catch (error) {
      const retryAt = this.clock()
      await this.attempts.retryReviewedRecovery({
        attemptRef, workerRef: this.workerRef, leaseUntil: heldLeaseUntil,
        now: retryAt,
        retryAt: new Date(Date.parse(retryAt) + Math.min(60_000, 5_000 * 2 ** Math.max(0, claimed.reviewedRecovery!.attempts - 1))).toISOString(),
        maxAttempts: 3,
        terminal: error instanceof LearningCoreError && error.code !== 'dependency_unavailable',
      })
    }
  }

  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}
