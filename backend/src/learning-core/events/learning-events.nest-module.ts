import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { InProcessLearningEvents } from './adapters/in-process/in-process-learning-events'
import { LearningEventOutboxPump } from './adapters/nest/learning-event-outbox-pump'
import { PersistedLearningEvents } from './adapters/nest/persisted-learning-events'
import { TeacherTaskFollowUpLifecycleSubscriber } from './adapters/nest/teacher-task-follow-up-lifecycle-subscriber'
import { PrismaLearningEventOutbox } from './adapters/prisma/prisma-learning-event-outbox'
import { LearningEventOutboxDispatcher } from './implementation/learning-event-outbox-dispatcher'
import { TeacherTaskFollowUpLifecycleReconciler } from './implementation/teacher-task-follow-up-lifecycle-reconciler'
import { LEARNING_EVENTS } from './public/v1'

@Module({
  providers: [
    InProcessLearningEvents,
    {
      provide: PersistedLearningEvents,
      useFactory: (live: InProcessLearningEvents, outbox: PrismaLearningEventOutbox) => new PersistedLearningEvents(live, outbox),
      inject: [InProcessLearningEvents, PrismaLearningEventOutbox],
    },
    {
      provide: LEARNING_EVENTS,
      useExisting: PersistedLearningEvents,
    },
    {
      provide: PrismaLearningEventOutbox,
      useFactory: (prisma: PrismaClient) => new PrismaLearningEventOutbox(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: TeacherTaskFollowUpLifecycleReconciler,
      useFactory: (prisma: PrismaClient) => new TeacherTaskFollowUpLifecycleReconciler(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LearningEventOutboxDispatcher,
      useFactory: (
        outbox: PrismaLearningEventOutbox,
        events: PersistedLearningEvents,
      ) => new LearningEventOutboxDispatcher(outbox, events),
      inject: [PrismaLearningEventOutbox, PersistedLearningEvents],
    },
    {
      provide: LearningEventOutboxPump,
      useFactory: (dispatcher: LearningEventOutboxDispatcher, events: PersistedLearningEvents) => (
        new LearningEventOutboxPump(dispatcher, 5_000, 100, () => events.retryParkedRestores())
      ),
      inject: [LearningEventOutboxDispatcher, PersistedLearningEvents],
    },
    {
      provide: TeacherTaskFollowUpLifecycleSubscriber,
      useFactory: (events: PersistedLearningEvents, reconciler: TeacherTaskFollowUpLifecycleReconciler) => (
        new TeacherTaskFollowUpLifecycleSubscriber(events, reconciler)
      ),
      inject: [PersistedLearningEvents, TeacherTaskFollowUpLifecycleReconciler],
    },
  ],
  exports: [LEARNING_EVENTS],
})
export class LearningEventsNestModule {}
