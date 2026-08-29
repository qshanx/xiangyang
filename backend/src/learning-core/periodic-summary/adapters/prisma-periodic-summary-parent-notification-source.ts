import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type {
  PeriodicSummaryParentNotificationCandidate,
  PeriodicSummaryParentNotificationSource,
} from '../implementation/periodic-summary-parent-notification-reader'

type Store = {
  periodicLearningSummary: {
    findMany(args: unknown): Promise<any[]>
  }
}

/** Reads immutable summary metadata only; role snapshot payload never crosses this adapter. */
export class PrismaPeriodicSummaryParentNotificationSource implements PeriodicSummaryParentNotificationSource {
  constructor(private readonly store: Store) {}

  async listCandidates(input: { learnerRef: `student:${number}`; asOf: string }): Promise<PeriodicSummaryParentNotificationCandidate[]> {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')
    if (!learnerId) throw new Error('invalid_periodic_summary_notification_learner')
    const rows = await this.store.periodicLearningSummary.findMany({
      where: {
        learnerId,
        generatedAt: { lte: new Date(input.asOf) },
        snapshots: { some: { audience: 'guardian' } },
      },
      select: {
        summaryRef: true,
        revision: true,
        type: true,
        localStart: true,
        localEnd: true,
        timezone: true,
        generatedAt: true,
        snapshots: { where: { audience: 'guardian' }, select: { status: true }, take: 1 },
      },
      orderBy: [{ generatedAt: 'desc' }, { revision: 'desc' }],
    })
    return rows.map(row => ({
      summaryRef: row.summaryRef,
      revision: row.revision,
      type: row.type,
      localStart: row.localStart,
      localEnd: row.localEnd,
      timezone: row.timezone,
      generatedAt: new Date(row.generatedAt).toISOString(),
      hasGuardianSnapshot: row.snapshots?.length === 1,
    }))
  }
}
