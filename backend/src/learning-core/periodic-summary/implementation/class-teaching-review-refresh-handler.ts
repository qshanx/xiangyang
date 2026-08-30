import type { ClassTeachingReviewJobHandler } from './class-teaching-review-job'
import { ClassTeachingReviewRefreshIntentOwner, type ClassTeachingReviewInputChange } from './class-teaching-review-refresh-intent'

const LEASE_MS = 30_000

/**
 * Private bridge from durable Evidence delivery to the existing class-review
 * Job owner. It never derives a period or a roster from the event itself.
 */
export class ClassTeachingReviewRefreshHandler {
  constructor(
    private readonly intents: ClassTeachingReviewRefreshIntentOwner,
    private readonly jobs: Pick<ClassTeachingReviewJobHandler, 'dispatchRefresh' | 'process' | 'inspect'>,
  ) {}

  async handleRecordedEvidence(event: { eventId: string; learnerRef: `student:${number}`; occurredAt: string }): Promise<void> {
    await this.intents.requestRecordedEvidence(event)
  }

  async handleTeachingReviewInput(event: ClassTeachingReviewInputChange): Promise<void> {
    await this.intents.requestTeachingReviewInput(event)
  }

  /** Called from the existing PeriodicSummary Pump; claims at most one intent. */
  async refresh(now: string): Promise<void> {
    const claim = await this.intents.claim({ now, leaseUntil: new Date(Date.parse(now) + LEASE_MS).toISOString() })
    if (!claim) return
    try {
      const target = await this.intents.target(claim.rangeId)
      if (!target) {
        await this.intents.complete(claim)
        return
      }
      const job = await this.jobs.dispatchRefresh({
        target,
        generation: claim.claimedGeneration,
        context: {
          requestId: `class-teaching-review-refresh:${target.rangeId}:${claim.claimedGeneration}`,
          correlationId: `class-teaching-review-refresh:${target.rangeId}:${claim.claimedGeneration}`,
          occurredAt: now,
        },
      })
      await this.jobs.process(job.jobRef)
      const current = await this.jobs.inspect(job.jobRef)
      if (current?.status === 'completed') await this.intents.complete(claim)
      else await this.intents.release({ claim })
    } catch {
      await this.intents.release({ claim }).catch(() => undefined)
    }
  }
}
