import { decodeLearningEvidenceSourceVersion, encodeLearningEvidenceSourceVersion } from './learning-evidence-source-version'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

/**
 * Module-private capability used only by PeriodicLearningSummary finalization.
 * It deliberately accepts an existing transaction and never exposes Evidence rows.
 */
export const PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE = Symbol('PERIODIC_SUMMARY_COMMITTED_EVIDENCE_FENCE')

export interface PeriodicSummaryCommittedEvidenceFence {
  read(transaction: unknown, learnerRef: string): Promise<{ sourceVersion: string }>
  isNewer(current: string, candidate: string, learnerRef: string): boolean
}

type Transaction = {
  $executeRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
  learningEvidenceStream: {
    upsert(args: unknown): Promise<unknown>
    findUnique(args: unknown): Promise<{ nextSequence: number } | null>
  }
}

export class PrismaPeriodicSummaryCommittedEvidenceFence implements PeriodicSummaryCommittedEvidenceFence {
  async read(transaction: unknown, learnerRef: string): Promise<{ sourceVersion: string }> {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    const tx = transaction as Transaction
    // The stream lock is always acquired before Summary's range row.
    await tx.learningEvidenceStream.upsert({ where: { learnerId }, create: { learnerId, nextSequence: 1 }, update: {} })
    await tx.$executeRawUnsafe?.(
      'SELECT "next_sequence" FROM "learning_evidence_streams" WHERE "learner_id" = $1 FOR UPDATE',
      learnerId,
    )
    const stream = await tx.learningEvidenceStream.findUnique({ where: { learnerId } })
    if (!stream || !Number.isSafeInteger(stream.nextSequence) || stream.nextSequence < 1) {
      throw new Error('periodic_summary_committed_evidence_fence_unavailable')
    }
    return { sourceVersion: encodeLearningEvidenceSourceVersion(learnerId, stream.nextSequence - 1) }
  }

  isNewer(current: string, candidate: string, learnerRef: string): boolean {
    const learnerId = requireCanonicalNumericLearningRef(learnerRef, 'student')
    return decodeLearningEvidenceSourceVersion(current, learnerId) > decodeLearningEvidenceSourceVersion(candidate, learnerId)
  }
}
