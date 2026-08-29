import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import { PrismaLearnerActivityIdentityStore } from '../prisma/prisma-learner-activity-identity-store'

/** Evidence remains the fact writer; this subscriber persists only a recoverable index pointer. */
export class LearningEvidenceActivityIndexSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void
  constructor(private readonly events: LearningEvents, private readonly identities: PrismaLearnerActivityIdentityStore) {}
  onModuleInit() {
    this.unsubscribe = this.events.subscribe('learning-evidence.recorded.v1', event => {
      return this.identities.enqueue({
      eventId: event.eventId,
      learnerRef: event.payload.learnerRef as `student:${number}`,
      evidenceRef: event.payload.evidenceRef,
      occurredAt: event.occurredAt,
      })
    })
  }
  onModuleDestroy() { this.unsubscribe?.() }
}
