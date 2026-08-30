import type { ReviewedWholePaperStore } from './reviewed-whole-paper-store'

export type ReviewedWholePaperPublicationRecoveryReport = {
  scanned: number
  recovered: number
  failed: number
}

/**
 * Private retry worker for already-reserved whole-paper publication receipts.
 * It never derives a new revision, learner, or publication command.
 */
export class ReviewedWholePaperPublicationRecoveryPump {
  constructor(
    private readonly store: ReviewedWholePaperStore,
    private readonly clock: () => string = () => new Date().toISOString(),
  ) {}

  async recover(limit = 20): Promise<ReviewedWholePaperPublicationRecoveryReport> {
    const candidates = await this.store.listPendingPublicationRecoveries({ limit })
    let recovered = 0
    let failed = 0
    for (const candidate of candidates) {
      try {
        await this.store.finalizePublication({
          attemptRef: candidate.attemptRef, receiptRef: candidate.receiptRef,
          expectedAttemptVersion: candidate.expectedAttemptVersion, privacyOwnerRef: candidate.privacyOwnerRef,
          finalizedByRef: 'system:reviewed_whole_paper_publication',
          occurredAt: this.clock(),
          requestId: `reviewed-whole-paper-recovery:${candidate.receiptRef}`,
          correlationId: `reviewed-whole-paper-recovery:${candidate.attemptRef}`,
        })
        recovered += 1
      } catch {
        failed += 1
      }
    }
    return { scanned: candidates.length, recovered, failed }
  }
}
